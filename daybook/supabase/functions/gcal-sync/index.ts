// Two-way Google Calendar sync. It signs in to Google as a robot (service) account that Sam's
// calendars are shared with, so nobody signs in to Google inside the app and nothing expires.
// The robot's key is the secret GOOGLE_SERVICE_ACCOUNT and never leaves the server.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { agenda, sync } from './core.js';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
function secretKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) { try { const k = JSON.parse(keys).default; if (k) return k; } catch (_) { /* fall back */ } }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}

const b64 = (s: string | ArrayBuffer) => btoa(typeof s === 'string' ? s : String.fromCharCode(...new Uint8Array(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let cached: { token: string; until: number } | null = null;
async function googleToken(key: { client_email: string; private_key: string }) {
  if (cached && cached.until > Date.now()) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64(JSON.stringify({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/calendar.events', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const der = Uint8Array.from(atob(key.private_key.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const k = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', k, new TextEncoder().encode(head)));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + sig }) });
  const j = await r.json();
  if (!r.ok) throw new Error('Google did not accept the robot account: ' + (j.error_description || j.error));
  cached = { token: j.access_token, until: Date.now() + 50 * 60 * 1000 };
  return cached.token;
}
function googleApi(token: string) {
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await fetch('https://www.googleapis.com/calendar/v3/calendars/' + path, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = r.status === 204 ? null : await r.json().catch(() => null);
    if (!r.ok) throw Object.assign(new Error(r.status === 404 ? "Google can't find that calendar or event. Is the calendar shared with the robot account?" : j?.error?.message || 'Google error ' + r.status), { status: r.status });
    return j;
  };
  const e = encodeURIComponent;
  const pages = async (cal: string, q: Record<string, string>) => {
    let items: unknown[] = [], page = '', token = null;
    do { const j = await call('GET', `${e(cal)}/events?` + new URLSearchParams({ maxResults: '250', ...q, ...(page ? { pageToken: page } : {}) })); items = items.concat(j.items || []); page = j.nextPageToken || ''; token = j.nextSyncToken || token; } while (page);
    return { items, token };
  };
  return {
    get: (c: string, id: string) => call('GET', `${e(c)}/events/${e(id)}`),
    insert: (c: string, ev: unknown) => call('POST', `${e(c)}/events`, ev),
    patch: (c: string, id: string, ev: unknown) => call('PATCH', `${e(c)}/events/${e(id)}`, ev),
    remove: (c: string, id: string) => call('DELETE', `${e(c)}/events/${e(id)}`),
    changes: async (c: string, syncToken: string | null) => {
      try { return await pages(c, syncToken ? { syncToken } : { showDeleted: 'true' }); }
      catch (x) { if ((x as { status?: number }).status === 410) return { expired: true, items: [], token: null }; throw x; }
    },
    list: async (c: string, from: string, to: string) => (await pages(c, { timeMin: from, timeMax: to, singleEvents: 'true', orderBy: 'startTime' })).items,
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), { auth: { persistSession: false, autoRefreshToken: false } });
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: who } = jwt ? await sb.auth.getUser(jwt) : { data: null };
  if (!who?.user) return json({ error: 'Sign in first.' }, 401);
  const { data: me } = await sb.from('members').select('account_id, is_admin').eq('user_id', who.user.id).maybeSingle();
  if (!me) return json({ error: 'No access.' }, 403);
  const { data: house } = await sb.from('house').select('account_id').eq('account_id', me.account_id).maybeSingle();

  const raw = Deno.env.get('GOOGLE_SERVICE_ACCOUNT');
  if (!raw) return json({ state: 'off', events: [], changed: false });
  try {
    const ok = <T>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };
    const calendars = ok(await sb.rpc('gcal_state')) as { key: string; google_id: string | null; access: string }[];
    if (!calendars.some((c) => c.google_id)) return json({ state: 'off', events: [], changed: false });
    const google = googleApi(await googleToken(JSON.parse(raw)));

    const rows = ok(await sb.from('calendar_items').select('*')) as Record<string, unknown>[];
    const taskIds = [...new Set(rows.filter((r) => r.task_id).map((r) => r.task_id as string))], mealIds = rows.filter((r) => r.meal_id).map((r) => r.meal_id as number);
    const tasks = taskIds.length ? ok(await sb.from('tasks').select('account_id, id, title, due_date, due_time, status').in('id', taskIds)) as Record<string, unknown>[] : [];
    const meals = mealIds.length ? ok(await sb.from('meals').select('id, date, meal, name, notes').in('id', mealIds)) as Record<string, unknown>[] : [];
    const entries = rows.map((r) => ({ ...r, task: tasks.find((t) => t.id === r.task_id && t.account_id === r.account_id), meal: meals.find((m) => m.id === r.meal_id) }));
    const repo = {
      saveState: async (k: string, token: string | null, err: string | null) => { ok(await sb.rpc('gcal_save', { k, token, err })); },
      saveEntry: async (id: number, f: unknown) => { ok(await sb.from('calendar_items').update(f).eq('id', id)); },
      dropEntry: async (id: number) => { ok(await sb.from('calendar_items').delete().eq('id', id)); },
      updateTask: async (acct: string, id: string, f: unknown) => { ok(await sb.from('tasks').update(f).eq('account_id', acct).eq('id', id)); },
      updateMeal: async (id: number, f: unknown) => { ok(await sb.from('meals').update(f).eq('id', id)); },
      mealAt: async (date: string, meal: string, not: number) => (ok(await sb.from('meals').select('id').eq('date', date).eq('meal', meal).neq('id', not)) as unknown[]).length > 0,
    };
    const r = await sync({ calendars, entries, google, repo });
    let body = {}; try { body = await req.json(); } catch (_) { /* no body */ }
    const days = Math.min(31, Number((body as { days?: number }).days) || 8);
    // Family and home calendars are for the house, the work one for the admin.
    const seen = calendars.filter((c) => (c.key === 'work' ? me.is_admin : Boolean(house)));
    const start = new Date(Date.now() - 864e5), end = new Date(Date.now() + days * 864e5);
    const events = await agenda({ calendars: seen, google, from: start.toISOString(), to: end.toISOString() });
    return json({ state: r.state, changed: r.changed, events, error: me.is_admin && r.errors.length ? r.errors[0] : undefined });
  } catch (x) {
    return json({ state: 'on', events: [], changed: false, error: me.is_admin ? (x as Error).message : undefined });
  }
});
