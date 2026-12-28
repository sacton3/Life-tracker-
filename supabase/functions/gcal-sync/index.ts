// Two-way Google Calendar sync. The admin signs in to Google once from Settings, and this
// keeps the sign-in on the server. The secrets GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET
// say which Google app it is.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { agenda, sync, TZ } from './core.js';
import { finish, googleApi, hash, oauth, randomState, unlock } from './google.js';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
function secretKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) { try { const k = JSON.parse(keys).default; if (k) return k; } catch (_) { /* fall back */ } }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}

const APP = 'https://sacton3.github.io/Life-tracker-/';
const env = (k: string) => (Deno.env.get(k) || '').trim();
const setup = () => {
  const id = env('GOOGLE_CLIENT_ID'), secret = env('GOOGLE_CLIENT_SECRET');
  return id && secret ? { secret, auth: oauth({ id, secret, redirect: Deno.env.get('SUPABASE_URL') + '/functions/v1/gcal-sync' }) } : null;
};
const ok = <T>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };
type Cal = { key: string; google_id: string | null; access: string };
let cached: { locked: string; token: string; until: number } | null = null;

// Whatever goes wrong, the app gets an answer it can read.
Deno.serve((req) => handle(req).catch((x) => { console.error((x as Error).message); return json({ error: 'Something went wrong on the server. Try again in a minute.' }, 500); }));

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), { auth: { persistSession: false, autoRefreshToken: false } });
  const g = setup();

  // Google sends the admin's browser back here. The state is the proof that an admin started it.
  if (req.method === 'GET') {
    let said = 'failed';
    try {
      if (g) said = await finish({
        params: new URL(req.url).searchParams, auth: g.auth, secret: g.secret, timeZone: TZ,
        store: {
          useState: async (h: string) => ok(await sb.rpc('gcal_sign_in_use', { h })),
          calendars: async () => ok(await sb.rpc('gcal_state')),
          link: async (k: string, gid: string) => { ok(await sb.rpc('gcal_link', { k, gid })); },
          saveToken: async (t: string) => { ok(await sb.rpc('gcal_token_save', { t })); },
        },
      });
    } catch (x) { console.error('Google sign-in:', (x as Error).message); }
    return new Response(null, { status: 303, headers: { Location: APP + '#/settings/google-' + said, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
  }
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: who } = jwt ? await sb.auth.getUser(jwt) : { data: null };
  if (!who?.user) return json({ error: 'Sign in first.' }, 401);
  const { data: me } = await sb.from('members').select('account_id, is_admin').eq('user_id', who.user.id).maybeSingle();
  if (!me) return json({ error: 'No access.' }, 403);
  const { data: house } = await sb.from('house').select('account_id').eq('account_id', me.account_id).maybeSingle();
  let body: { days?: number; action?: string } = {}; try { body = (await req.json()) || {}; } catch (_) { /* no body */ }

  if (body.action) {
    if (!me.is_admin) return json({ error: 'Only the admin can set this up.' }, 403);
    if (body.action === 'connect') {
      if (!g) return json({ error: 'Add the two codes from Google in Supabase first.' }, 400);
      const state = randomState();
      ok(await sb.rpc('gcal_sign_in_start', { h: await hash(state) }));
      return json({ url: g.auth.url(state) });
    }
    if (body.action === 'disconnect') {
      const locked = ok(await sb.rpc('gcal_token')) as string | null;
      if (locked && g) try { await g.auth.revoke(await unlock(g.secret, locked)); } catch (_) { /* it no longer works anyway */ }
      ok(await sb.rpc('gcal_token_save', { t: null })); cached = null;
      return json({ state: 'off', ready: Boolean(g) });
    }
    return json({ error: 'Unknown action.' }, 400);
  }

  const off = { state: 'off', ready: Boolean(g), events: [], changed: false };
  try {
    const locked = ok(await sb.rpc('gcal_token')) as string | null;
    if (!g || !locked) return json(off);
    if (cached?.locked !== locked || cached.until < Date.now()) {
      let t: { access_token: string; expires_in: number };
      try { t = await g.auth.refresh(await unlock(g.secret, locked)); }
      catch (x) {
        const e = x as Error & { code?: string };
        if (e.code === 'invalid_grant' || e.code === 'invalid_client' || e.name === 'OperationError') return json({ ...off, state: 'lost' });
        throw x;
      }
      cached = { locked, token: t.access_token, until: Date.now() + (t.expires_in - 300) * 1000 };
    }
    const calendars = ok(await sb.rpc('gcal_state')) as Cal[];
    if (!calendars.some((c) => c.google_id)) return json({ ...off, state: 'on' });
    const google = googleApi(cached.token);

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
    const days = Math.min(31, Number(body.days) || 8);
    // Family and home calendars are for the house, the work one for the admin.
    const seen = calendars.filter((c) => (c.key === 'work' ? me.is_admin : Boolean(house)));
    const start = new Date(Date.now() - 864e5), end = new Date(Date.now() + days * 864e5);
    const events = await agenda({ calendars: seen, google, from: start.toISOString(), to: end.toISOString() });
    return json({ state: r.state, changed: r.changed, events, error: me.is_admin && r.errors.length ? r.errors[0] : undefined });
  } catch (x) {
    return json({ state: 'on', events: [], changed: false, error: me.is_admin ? (x as Error).message : undefined });
  }
}
