// Signing in to Google, and the calls to its calendar. The admin signs in once from Settings.
// The lasting sign-in is locked with the client secret before it is stored, so the database
// alone can't use it, and it never goes to the app.
export const SCOPES = ['https://www.googleapis.com/auth/calendar.events.owned', 'https://www.googleapis.com/auth/calendar.app.created'];
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u) => btoa(String.fromCharCode(...new Uint8Array(u))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const randomState = () => b64(crypto.getRandomValues(new Uint8Array(32)));
export const hash = async (s) => b64(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const lockKey = async (secret) => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('life-tracker:' + secret)), 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function lock(secret, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return b64(iv) + '.' + b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lockKey(secret), enc.encode(text)));
}
export async function unlock(secret, locked) {
  const [iv, body] = locked.split('.').map(bytes);
  return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await lockKey(secret), body));
}

export function oauth({ id, secret, redirect, fetch: go = fetch }) {
  const ask = async (params) => {
    const r = await go('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: id, client_secret: secret, ...params }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error_description || j.error || 'Google error ' + r.status), { code: j.error });
    return j;
  };
  return {
    url: (state) => 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: id, redirect_uri: redirect, response_type: 'code', scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent', state }),
    exchange: (code) => ask({ code, redirect_uri: redirect, grant_type: 'authorization_code' }),
    refresh: (token) => ask({ refresh_token: token, grant_type: 'refresh_token' }),
    revoke: (token) => go('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token }) }).catch(() => {}),
  };
}

export function googleApi(token, go = fetch) {
  const call = async (method, path, body) => {
    const r = await go('https://www.googleapis.com/calendar/v3/calendars' + path, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = r.status === 204 ? null : await r.json().catch(() => null);
    if (!r.ok) throw Object.assign(new Error(r.status === 404 ? "Google can't find that calendar or event." : j?.error?.message || 'Google error ' + r.status), { status: r.status });
    return j;
  };
  const e = encodeURIComponent;
  const pages = async (cal, q) => {
    let items = [], page = '', next = null;
    do { const j = await call('GET', `/${e(cal)}/events?` + new URLSearchParams({ maxResults: '250', ...q, ...(page ? { pageToken: page } : {}) })); items = items.concat(j.items || []); page = j.nextPageToken || ''; next = j.nextSyncToken || next; } while (page);
    return { items, token: next };
  };
  return {
    create: (summary, timeZone) => call('POST', '', { summary, timeZone }),
    get: (c, id) => call('GET', `/${e(c)}/events/${e(id)}`),
    insert: (c, ev) => call('POST', `/${e(c)}/events`, ev),
    patch: (c, id, ev) => call('PATCH', `/${e(c)}/events/${e(id)}`, ev),
    remove: (c, id) => call('DELETE', `/${e(c)}/events/${e(id)}`),
    changes: async (c, syncToken) => {
      try { return await pages(c, syncToken ? { syncToken } : { showDeleted: 'true' }); }
      catch (x) { if (x.status === 410) return { expired: true, items: [], token: null }; throw x; }
    },
    list: async (c, from, to) => (await pages(c, { timeMin: from, timeMax: to, singleEvents: 'true', orderBy: 'startTime' })).items,
  };
}

// Google sends the browser back here after the admin says yes. Answers one word for Settings to explain.
export const MADE = { home: 'Home tasks', work: 'Work' };
export async function finish({ params, auth, secret, store, timeZone, fetch: go = fetch }) {
  if (params.get('error')) return 'no';
  const state = params.get('state'), code = params.get('code');
  if (!state || !code || !(await store.useState(await hash(state)))) return 'late';
  let t;
  try { t = await auth.exchange(code); } catch { return 'failed'; }
  const got = (t.scope || '').split(' ');
  if (!t.refresh_token || !SCOPES.every((s) => got.includes(s))) { await auth.revoke(t.refresh_token || t.access_token); return 'partial'; }
  // The two calendars that don't exist yet are made once; the others are linked by hand.
  const google = googleApi(t.access_token, go);
  try {
    for (const c of await store.calendars()) if (MADE[c.key] && !c.google_id) await store.link(c.key, (await google.create(MADE[c.key], timeZone)).id);
  } catch (x) { await auth.revoke(t.refresh_token); return x.status === 403 ? 'api' : 'failed'; }
  await store.saveToken(await lock(secret, t.refresh_token));
  return 'ok';
}
