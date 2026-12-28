import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runAct } from '../src/lib/act.js';

// The same reload the app uses, with its list of names.
const ALL = ['tasks', 'meals'];
function app() {
  const loaded = [], said = [], synced = [];
  return { loaded, said, synced, o: { extras: true, sync: () => synced.push(1), say: (t, bad = false) => said.push([t, bad]),
    reload: (names = ALL) => { for (const n of names) loaded.push(n); } } };
}

test('a change that refreshes nothing still gives back its answer', async () => {
  const a = app();
  assert.deepEqual(await runAct(a.o, async () => ({ url: 'https://x' }), null), { url: 'https://x' });
  assert.equal(await runAct(a.o, async () => null, null, 'Saved.'), true);
  assert.deepEqual(a.said, [['Saved.', false]]); assert.deepEqual(a.loaded, []); assert.deepEqual(a.synced, []);
});
test('names given refresh just those, and none given refreshes everything', async () => {
  const a = app();
  await runAct(a.o, async () => 1, ['meals']); assert.deepEqual(a.loaded, ['meals']); assert.equal(a.synced.length, 1);
  await runAct(a.o, async () => 1); assert.deepEqual(a.loaded, ['meals', ...ALL]);
});
test('a failure shows its reason', async () => {
  const a = app();
  assert.equal(await runAct(a.o, async () => { throw new Error('No'); }, null), false);
  assert.deepEqual(a.said, [['No', true]]);
});
test('the app really uses it', () => assert.match(readFileSync(new URL('../src/lib/store.js', import.meta.url), 'utf8'), /runAct\(\{ reload, say, sync/));
