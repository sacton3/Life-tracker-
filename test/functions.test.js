// Runs the two server functions as they are, with a stand-in for the database, and checks
// that the app can always read the answer, failures included.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createClient } from '@supabase/supabase-js';

let sb;
globalThis.__client = () => sb;
registerHooks({ resolve: (s, c, next) => (s.startsWith('npm:') ? { url: 'data:text/javascript,export const createClient = () => globalThis.__client()', shortCircuit: true } : next(s, c)) });
const env = { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'k', GOOGLE_CLIENT_ID: 'I', GOOGLE_CLIENT_SECRET: 'S' };
let handler; globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
await import('../supabase/functions/gcal-sync/index.ts'); const gcal = handler;
await import('../supabase/functions/admin-users/index.ts'); const users = handler;

const table = (row) => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: row, error: null }) }; return q; };
const base = (rpc) => ({ auth: { getUser: async () => ({ data: { user: { id: 'u' } } }), admin: { listUsers: async () => { throw new Error('down'); } } }, from: () => table({ account_id: 'a', is_admin: true }), rpc });
const post = (h, body) => h(new Request('https://db.test/f', { method: 'POST', headers: { Authorization: 'Bearer j' }, body: JSON.stringify(body) }));
const quiet = async (f) => { const e = console.error; console.error = () => {}; try { return await f(); } finally { console.error = e; } };

test('Connect Google answers with the address of the sign-in', async () => {
  sb = base(async () => ({ data: null, error: null }));
  const r = await post(gcal, { action: 'connect' });
  assert.equal(r.status, 200); assert.match((await r.json()).url, /^https:\/\/accounts\.google\.com\//);
});
test('when the database refuses, the app still gets an answer it can read', async () => {
  sb = base(async () => ({ data: null, error: { message: 'UPDATE requires a WHERE clause' } }));
  for (const [h, action] of [[gcal, 'connect'], [gcal, 'disconnect'], [users, 'list']]) {
    const r = await quiet(() => post(h, { action }));
    assert.equal(r.status, 500, action); assert.equal(r.headers.get('Access-Control-Allow-Origin'), '*');
    assert.ok((await r.json()).error);
  }
});
test('every header the app sends is allowed', async () => {
  const sent = new Set();
  const app = createClient('https://db.test', 'sb_publishable_x', { auth: { persistSession: false }, global: { fetch: async (u, o) => { for (const [k] of new Headers(o.headers)) sent.add(k); return new Response('{}', { headers: { 'Content-Type': 'application/json' } }); } } });
  await app.functions.invoke('gcal-sync', { body: { action: 'connect' } });
  assert.ok(sent.has('apikey'));
  for (const h of [gcal, users]) {
    const r = await h(new Request('https://db.test/f', { method: 'OPTIONS' }));
    const ok = r.headers.get('Access-Control-Allow-Headers').split(',').map((x) => x.trim().toLowerCase());
    for (const k of sent) assert.ok(ok.includes(k), k);
  }
});
