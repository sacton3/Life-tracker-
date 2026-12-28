import test from 'node:test';
import assert from 'node:assert/strict';
import { SCOPES, finish, googleApi, hash, lock, oauth, randomState, unlock } from '../supabase/functions/gcal-sync/google.js';

const answer = (body, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status });
function world(over = {}) {
  const cals = [{ key: 'work', google_id: null }, { key: 'home', google_id: null }, { key: 'dinners', google_id: 'D' }, { key: 'family', google_id: null }];
  const seen = [], made = []; let state = null, saved = null;
  const go = async (url, o) => {
    seen.push(url);
    if (url.endsWith('/token')) { const b = Object.fromEntries(o.body); assert.equal(b.client_secret, 'S'); return b.code === 'bad' ? answer({ error: 'invalid_grant' }, 400) : answer({ access_token: 'at', refresh_token: 'rt', scope: SCOPES.join(' '), expires_in: 3599, ...over.token }); }
    if (url.endsWith('/revoke')) return answer({});
    if (url.endsWith('/calendars')) { if (over.off) return answer({ error: { message: 'off' } }, 403); const b = JSON.parse(o.body); made.push(b.summary); return answer({ id: 'made-' + b.summary }); }
    throw new Error('unexpected ' + url);
  };
  const auth = oauth({ id: 'I', secret: 'S', redirect: 'https://x/back', fetch: go });
  const store = { useState: async (h) => { const k = h === state; if (k) state = null; return k; }, calendars: async () => cals, link: async (k, id) => { cals.find((c) => c.key === k).google_id = id; }, saveToken: async (t) => { saved = t; } };
  return { cals, seen, made, auth, saved: () => saved, start: async () => { const s = randomState(); state = await hash(s); return s; },
    back: (q) => finish({ params: new URLSearchParams(q), auth, secret: 'S', store, timeZone: 'America/New_York', fetch: go }) };
}

test('a sign-in is kept locked, and the missing calendars are made once', async () => {
  const w = world(), state = await w.start();
  const u = new URL(w.auth.url(state));
  assert.equal(u.searchParams.get('access_type'), 'offline');
  assert.equal(u.searchParams.get('scope'), SCOPES.join(' '));
  assert.ok(!u.href.includes('secret'));
  assert.equal(await w.back({ state, code: 'c' }), 'ok');
  assert.deepEqual(w.made.sort(), ['Home tasks', 'Work']);
  assert.equal(w.cals.find((c) => c.key === 'dinners').google_id, 'D');
  assert.equal(w.cals.find((c) => c.key === 'family').google_id, null);
  assert.ok(!w.saved().includes('rt'));
  assert.equal(await unlock('S', w.saved()), 'rt');
  await assert.rejects(unlock('other', w.saved()));
  assert.equal(await w.back({ state: await w.start(), code: 'c' }), 'ok');
  assert.equal(w.made.length, 2);
});

test('a sign-in nobody here started does nothing', async () => {
  const w = world(); await w.start();
  assert.equal(await w.back({ state: 'guess', code: 'c' }), 'late');
  assert.equal(await w.back({ code: 'c' }), 'late');
  assert.equal(await w.back({ error: 'access_denied' }), 'no');
  const s = await w.start(); assert.equal(await w.back({ state: s, code: 'c' }), 'ok');
  assert.equal(await w.back({ state: s, code: 'c' }), 'late', 'works once');
});

test('a half-ticked or broken sign-in is given back and not kept', async () => {
  let w = world({ token: { scope: SCOPES[0] } });
  assert.equal(await w.back({ state: await w.start(), code: 'c' }), 'partial');
  assert.ok(w.seen.some((u) => u.endsWith('/revoke'))); assert.equal(w.saved(), null);
  w = world({ off: true });
  assert.equal(await w.back({ state: await w.start(), code: 'c' }), 'api'); assert.equal(w.saved(), null);
  w = world();
  assert.equal(await w.back({ state: await w.start(), code: 'bad' }), 'failed'); assert.equal(w.saved(), null);
});

test('reading a calendar follows every page and starts over when Google says so', async () => {
  const urls = [];
  const go = async (u) => { urls.push(u); const q = new URL(u).searchParams; if (q.get('syncToken') === 'old') return answer({}, 410); return q.get('pageToken') ? answer({ items: [2], nextSyncToken: 'n' }) : answer({ items: [1], nextPageToken: 'p' }); };
  const g = googleApi('t', go);
  assert.deepEqual(await g.changes('a@b', null), { items: [1, 2], token: 'n' });
  assert.ok(urls[0].includes('/calendars/a%40b/events?'));
  assert.equal((await g.changes('a@b', 'old')).expired, true);
});

test('unlock survives a round trip of odd text', async () => assert.equal(await unlock('k', await lock('k', '1//0é+/=')), '1//0é+/='));
