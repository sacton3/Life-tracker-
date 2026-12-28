import test from 'node:test';
import assert from 'node:assert/strict';
import { agenda, sync } from '../supabase/functions/gcal-sync/core.js';

const err = (status) => Object.assign(new Error('Google ' + status), { status });
function world() {
  const cals = new Map(['W', 'H', 'D', 'F'].map((k) => [k, new Map()])); let clock = 0; const log = [];
  const calls = [];
  const put = (c, id, ev) => { cals.get(c).set(id, { ...ev, id, n: ++clock }); log.push([c, id]); };
  const norm = (ev) => { const x = structuredClone(ev); for (const k of ['start', 'end']) { for (const f of ['date', 'dateTime']) if (x[k]?.[f] === null) delete x[k][f]; if (x[k]?.dateTime && !/Z|[+-]\d\d:/.test(x[k].dateTime)) x[k].dateTime += '-05:00'; } return x; };
  const google = {
    get: async (c, id) => { const e = cals.get(c).get(id); if (!e || e.status === 'cancelled') throw err(404); return e; },
    insert: async (c, ev) => { calls.push('insert'); if (cals.get(c).has(ev.id)) throw err(409); put(c, ev.id, norm(ev)); },
    patch: async (c, id, ev) => { calls.push('patch'); if (!cals.get(c).has(id)) throw err(404); put(c, id, { ...cals.get(c).get(id), ...norm(ev) }); },
    remove: async (c, id) => { calls.push('remove'); if (!cals.get(c).has(id)) throw err(404); put(c, id, { ...cals.get(c).get(id), status: 'cancelled' }); },
    changes: async (c, t) => ({ items: [...cals.get(c).values()].filter((e) => e.n > Number(t || 0)), token: String(clock) }),
    list: async (c) => [...cals.get(c).values()],
  };
  const calendars = [{ key: 'work', google_id: 'W', access: 'write' }, { key: 'home', google_id: 'H', access: 'write' }, { key: 'dinners', google_id: 'D', access: 'write' }, { key: 'family', google_id: 'F', access: 'read' }];
  const task = { id: 'H-1', title: 'Gutter quote', due_date: '2026-12-28', due_time: '13:00:00', status: 'To Do' };
  const meals = [{ id: 1, name: 'Tacos', date: '2026-12-28', meal: 'dinner', notes: 'Extra rice' }, { id: 2, name: 'Pizza', date: '2026-12-31', meal: 'dinner' }];
  let entries = [{ id: 1, account_id: 'A', task_id: 'H-1', calendar_key: 'home', task }, { id: 2, meal_id: 1, calendar_key: 'dinners', meal: meals[0] }, { id: 3, meal_id: 2, calendar_key: 'dinners', meal: meals[1] }];
  const repo = {
    saveState: async (k, token) => { calendars.find((c) => c.key === k).sync_token = token; },
    saveEntry: async (id, f) => Object.assign(entries.find((e) => e.id === id), f), dropEntry: async (id) => { entries = entries.filter((e) => e.id !== id); },
    updateTask: async (a, id, f) => Object.assign(task, f), updateMeal: async (id, f) => Object.assign(meals.find((m) => m.id === id), f),
    mealAt: async (d, k, not) => meals.some((m) => m.date === d && m.meal === k && m.id !== not),
  };
  const run = async () => { calls.length = 0; return sync({ calendars, entries: entries.map((e) => ({ ...e })), google, repo }); };
  const ev = (c, i) => cals.get(c).get('lt' + String(i).padStart(8, '0'));
  return { cals, calls, calendars, task, meals, run, ev, put, google, entries: () => entries };
}

test('puts things on their calendar, then stays quiet', async () => {
  const w = world(); await w.run();
  assert.equal(w.ev('H', 1).summary, 'Gutter quote'); assert.equal(w.ev('H', 1).start.dateTime, '2026-12-28T13:00:00-05:00');
  assert.equal(w.ev('D', 2).start.date, '2026-12-28'); assert.match(w.ev('D', 2).description, /Extra rice/);
  await w.run(); const r = await w.run(); assert.deepEqual(w.calls, []); assert.equal(r.changed, false);
});
test('dragged in Google: the due date follows, and keeps its length', async () => {
  const w = world(); await w.run(); await w.run();
  w.put('H', w.ev('H', 1).id, { ...w.ev('H', 1), start: { dateTime: '2026-12-30T15:30:00-05:00' }, end: { dateTime: '2026-12-30T17:30:00-05:00' } });
  const r = await w.run(); assert.equal(r.changed, true); assert.equal(w.task.due_date, '2026-12-30'); assert.equal(w.task.due_time, '15:30'); assert.deepEqual(w.calls, []);
  w.task.title = 'Call about gutters'; await w.run(); assert.equal(w.ev('H', 1).summary, 'Call about gutters'); assert.equal(w.ev('H', 1).end.dateTime, '2026-12-30T17:30:00-05:00');
});
test('changed in both places: the app wins', async () => {
  const w = world(); await w.run(); await w.run();
  w.put('H', w.ev('H', 1).id, { ...w.ev('H', 1), start: { date: '2027-01-05' }, end: { date: '2027-01-06' } }); w.task.due_date = '2026-12-29';
  await w.run(); assert.equal(w.task.due_date, '2026-12-29'); assert.equal(w.ev('H', 1).start.dateTime.slice(0, 10), '2026-12-29');
});
test('deleted in Google: the task stays and leaves the calendar', async () => {
  const w = world(); await w.run(); await w.run();
  w.put('H', w.ev('H', 1).id, { ...w.ev('H', 1), status: 'cancelled' }); await w.run();
  assert.equal(w.task.title, 'Gutter quote'); assert.equal(w.entries().some((e) => e.id === 1), false); await w.run(); assert.equal(w.ev('H', 1).status, 'cancelled');
});
test('ticked, taken off, or moved to another calendar here', async () => {
  const w = world(); await w.run(); await w.run();
  w.task.status = 'Done'; await w.run(); assert.equal(w.ev('H', 1).summary, '✓ Gutter quote');
  await w.run(); assert.equal(w.task.title, 'Gutter quote');
  w.entries().find((e) => e.id === 1).calendar_key = 'work'; await w.run(); assert.equal(w.ev('H', 1).status, 'cancelled'); assert.equal(w.ev('W', 1).status, 'confirmed');
  await w.run(); assert.ok(w.entries().some((e) => e.id === 1), 'its own removal is not read back as a delete');
  w.entries().find((e) => e.id === 1).removed = true; await w.run(); assert.equal(w.ev('W', 1).status, 'cancelled'); assert.equal(w.entries().some((e) => e.id === 1), false);
});
test('dinners: a move follows, unless that day is taken', async () => {
  const w = world(); await w.run(); await w.run();
  w.put('D', w.ev('D', 2).id, { ...w.ev('D', 2), start: { date: '2026-12-31' }, end: { date: '2027-01-01' } }); await w.run();
  assert.equal(w.meals[0].date, '2026-12-28'); assert.equal(w.ev('D', 2).start.date, '2026-12-28');
  await w.run(); w.put('D', w.ev('D', 2).id, { ...w.ev('D', 2), summary: 'Fish tacos', start: { date: '2026-12-30' }, end: { date: '2026-12-31' } }); await w.run();
  assert.equal(w.meals[0].date, '2026-12-30'); assert.equal(w.meals[0].name, 'Fish tacos');
});
test('two syncs at the same moment make one event', async () => {
  const w = world(); await Promise.all([w.run(), w.run()]); assert.equal([...w.cals.get('H').values()].length, 1);
});
test('the side panel shows only what the app did not add', async () => {
  const w = world(); await w.run(); w.put('F', 'x', { summary: 'Dentist', start: { dateTime: '2026-12-28T20:30:00Z' }, status: 'confirmed' });
  const a = await agenda({ calendars: w.calendars, google: w.google }); assert.deepEqual(a, [{ key: 'family', title: 'Dentist', date: '2026-12-28', time: '15:30' }]);
});
