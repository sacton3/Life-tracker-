import { addDays, sunday, today } from './dates.js';
import { nextRepeat } from './repeat.js';

// A stand-in for the database, filled with made-up tasks, people and meals.
// It follows the same rules as the real one. Nothing is saved: a reload starts over.
const ME = 'acct-sam', BETH = 'acct-beth', DANA = 'acct-dana';
const T = today();
const on = (n) => addDays(T, n);
const D = {};
let seq = 500;
const uid = () => ++seq;
const nowIso = () => new Date().toISOString();
const wait = (v) => new Promise((r) => setTimeout(() => r(v), 60));
const clone = (v) => JSON.parse(JSON.stringify(v));
let listeners = [];
const fire = (...names) => listeners.forEach((l) => l(names));

function reset() {
  const wd = new Date(T + 'T12:00:00Z').getUTCDay();
  const task = (id, title, o = {}) => ({ id, title, account_id: ME, space: id[0] === 'T' ? 'work' : 'home', department: null, status: 'To Do', priority: null, owner: null,
    due_date: null, due_time: null, project_id: null, notes: null, link: null, shopping: null, show_on_screen: false, recurring_id: null, done_at: null, created_at: nowIso(), ...o });
  D.tasks = [
    task('T-212', 'Bench-test returned power supplies', { department: 'RMA', due_date: on(-3), owner: 'Marcus', priority: 'high', project_id: 'P-001' }),
    task('T-218', 'Log serials for the modem return', { department: 'RMA', due_date: T, due_time: '10:00', owner: 'Marcus', project_id: 'P-001' }),
    task('T-219', 'Approve the shipping quote', { department: 'RMA', due_date: T, owner: 'Sam' }),
    task('T-204', 'Weekly parts count', { department: 'RMA', due_date: T, due_time: '16:00', owner: 'Marcus', recurring_id: 1, notes: 'Count bins A to F, note anything under 5' }),
    task('T-198', 'Write the card swap guide', { department: 'RMA', status: 'In Progress', owner: 'Sam', project_id: 'P-001' }),
    task('T-223', 'Order replacement fans', { department: 'RMA', due_date: on(2), owner: 'Marcus' }),
    task('T-228', 'Relabel the return shelves', { department: 'RMA', owner: 'Riley' }),
    task('T-221', 'Review enclosure drawing, rev C', { department: 'R&D', due_date: T, due_time: '14:00', owner: 'Dana', project_id: 'P-002' }),
    task('T-207', '72-hour soak test', { department: 'R&D', status: 'In Progress', owner: 'Priya', project_id: 'P-002' }),
    task('T-225', 'Send sample panel to the test lab', { department: 'R&D', due_date: on(3), owner: 'Dana', project_id: 'P-002' }),
    task('T-226', 'Plan the January project review', { department: 'R&D', due_date: on(7), owner: 'Sam' }),
    task('T-229', 'Compare the two power boards', { department: 'R&D', status: 'Blocked', owner: 'Priya', project_id: 'P-003' }),
    task('T-190', 'Pack the November returns', { department: 'RMA', status: 'Done', owner: 'Marcus', project_id: 'P-001', done_at: nowIso() }),
    task('H-061', 'Replace the furnace filter', { due_date: on(-1), owner: 'Sam', recurring_id: 2 }),
    task('H-064', 'Take out the recycling', { due_date: T, owner: 'Riley', recurring_id: 3 }),
    task('H-066', 'Call about the gutter quote', { due_date: T, due_time: '13:00', owner: 'Sam', project_id: 'HP-01' }),
    task('H-070', 'Thaw chicken', { due_date: T, due_time: '20:00', owner: 'Sam' }),
    task('H-071', 'Mix the overnight oats', { account_id: BETH, due_date: on(1), due_time: '20:00', owner: 'Beth' }),
    task('H-012', 'Get a price on the fence repair', { account_id: BETH, due_date: on(5), owner: 'Beth' }),
    task('H-068', 'Get light bulbs', { due_date: on(4), owner: 'Sam' }),
    task('H-069', 'Sort the garage shelves', { project_id: 'HP-01' }),
  ];
  D.projects = [
    { id: 'P-001', space: 'work', department: 'RMA', name: 'Returns bench', summary: 'One bench, one path from the box to the shelf.', target_end: on(24), owner: 'Sam' },
    { id: 'P-002', space: 'work', department: 'R&D', name: 'New enclosure', target_end: on(40), owner: 'Dana' },
    { id: 'P-003', space: 'work', department: 'R&D', name: 'Power board trial', approval: 'Pending' },
    { id: 'HP-01', space: 'home', department: null, name: 'Fix up the outside', target_end: on(60) },
  ].map((p) => ({ account_id: ME, archived: false, updated_at: nowIso(), ...p }));
  D.shopping = [
    { id: 1, item: 'Light bulbs', store: 'Hardware store', space: 'home', task_id: 'H-068', task_title: 'Get light bulbs' },
    { id: 2, item: 'Dish soap', store: null, space: 'home', account_id: BETH },
    { id: 3, item: 'Replacement fans', store: null, space: 'work', task_id: 'T-223', task_title: 'Order replacement fans' },
  ].map((s) => ({ account_id: ME, bought: false, qty: null, ...s }));
  D.inbox = [
    { id: 1, body: 'Ask about the spare bench light', space: 'work', created_at: nowIso() },
    { id: 2, body: 'Birthday card for the neighbor', space: 'home', created_at: nowIso() },
  ];
  D.settings = {
    people: [{ name: 'Marcus', group: 'RMA' }, { name: 'Riley', group: 'RMA' }, { name: 'Priya', group: 'R&D' }, { name: 'Theo', group: 'RMA' }, { name: 'Dana', group: 'R&D', account: DANA }],
    shopping_words: ['buy', 'get', 'pick up', 'order', 'grab'], daily_note: '', room: { spaces: ['home'] },
  };
  D.recurring = [{ id: 1, account_id: ME, every: 1, unit: 'week', active: true }, { id: 2, account_id: ME, every: 3, unit: 'month', active: true }, { id: 3, account_id: ME, every: 1, unit: 'week', active: true }];
  D.rules = [{ account_id: ME, recurring_id: 1, days: [wd], until: null }, { account_id: ME, recurring_id: 3, days: [wd], until: null }];
  D.accounts = [
    { account_id: ME, label: 'Sam', email: 'sam@example.com', is_me: true, in_house: true },
    { account_id: BETH, label: 'Beth', email: 'beth@example.com', is_me: false, in_house: true },
    { account_id: DANA, label: 'Dana', email: 'dana@example.com', is_me: false, in_house: false },
  ];
  D.viewers = [['T-219', ME, DANA], ['T-223', ME, DANA], ['H-064', ME, BETH], ['H-066', ME, BETH], ['H-070', ME, BETH], ['H-071', BETH, ME], ['H-012', BETH, ME]]
    .map(([task_id, account_id, viewer]) => ({ task_id, account_id, viewer }));
  D.meals = []; D.needs = [];
  const s = sunday(T);
  const meal = (i, m, name, needs = [], more = {}) => {
    const id = uid();
    D.meals.push({ id, date: addDays(s, i), meal: m, name, notes: null, prep_title: null, prep_days_before: 1, prep_time: null, prep_calendar: false, prep_account: null, prep_task_id: null, calendar_key: m === 'dinner' ? 'dinners' : null, ...more });
    needs.forEach((n) => D.needs.push({ id: uid(), meal_id: id, item: n.replace('*', ''), have: n.endsWith('*'), have_at: null }));
  };
  const D2 = [
    ['Pot roast', []], ['Tacos', ['Tortillas', 'Cilantro', 'Sour cream*'], { notes: 'Riley is over, so make extra rice' }],
    ['Sheet-pan chicken', ['Chicken thighs*', 'Broccoli'], { notes: 'Use the big pan. 425 for 35 minutes' }], ['Leftovers', []],
    ['Homemade pizza', ['Mozzarella', 'Pepperoni'], { prep_title: 'Make the dough', prep_days_before: 0, prep_time: '09:00' }],
    ['Black-eyed peas and ham', ['Dried black-eyed peas', 'Ham hock'], { prep_title: 'Soak the peas', prep_time: '21:00', notes: 'Beth has the recipe card' }], ['Burgers', ['Ground beef', 'Buns*']]];
  const B2 = [['Pancakes', []], ['Yogurt and granola', []], ['Egg muffins', ['Eggs']], ['Overnight oats', ['Rolled oats', 'Milk*'], { prep_title: 'Mix the oats', prep_time: '20:00' }], ['Eggs and toast', []], ['Cinnamon toast', []], ['Waffles', ['Blueberries']]];
  D2.forEach((x, i) => meal(i, 'dinner', ...x)); B2.forEach((x, i) => meal(i, 'breakfast', ...x));
  // Tie the two sample prep tasks to tomorrow's dinner and the day after's breakfast.
  const tie = (date, m, name, title, acct, tid) => {
    const x = D.meals.find((y) => y.date === date && y.meal === m), y = D.meals.find((z) => z.meal === m && z.name === name);
    if (!x || !y) { D.tasks = D.tasks.filter((t) => t.id !== tid); return; }
    if (x !== y) [x.date, y.date] = [y.date, x.date];
    Object.assign(y, { prep_title: title, prep_days_before: 1, prep_time: '20:00', prep_account: acct, prep_task_id: tid });
  };
  tie(on(1), 'dinner', 'Sheet-pan chicken', 'Thaw chicken', ME, 'H-070'); tie(on(2), 'breakfast', 'Overnight oats', 'Mix the overnight oats', BETH, 'H-071');
  D.calendars = [['work', 'Work', '#2f5597', 'write'], ['home', 'Home tasks', '#a9561e', 'write'], ['dinners', 'Dinners', '#6b7a2c', 'write'], ['family', 'Family', '#7a5195', 'read']].map(([key, name, color, access]) => ({ key, name, color, access }));
  D.entries = [['T-221', 'work'], ['T-204', 'work'], ['T-226', 'work'], ['H-066', 'home'], ['H-070', 'home']].map(([task_id, calendar_key]) => ({ id: uid(), account_id: ME, task_id, meal_id: null, calendar_key }))
    .concat(D.meals.filter((m) => m.calendar_key).map((m) => ({ id: uid(), meal_id: m.id, task_id: null, calendar_key: 'dinners' })));
  D.updates = [{ id: 1, project_id: 'P-001', space: 'work', body: 'Bench is wired. Shelves come next.', status: 'On Task', author: 'sam@example.com', created_at: new Date(Date.now() - 864e5).toISOString() }];
  D.history = [{ id: 1, record_id: 'H-066', at: new Date(Date.now() - 1728e5).toISOString(), actor: 'sam@example.com', action: 'insert' }];
  D.google = [{ key: 'work' }, { key: 'home' }, { key: 'dinners' }, { key: 'family' }];
}
reset();

const find = (t) => D.tasks.find((x) => x.id === t.id && x.account_id === t.account_id);
const log = (t, field, a, b) => D.history.unshift({ id: uid(), record_id: t.id, at: nowIso(), actor: 'sam@example.com', action: 'update', field, old_value: a, new_value: b });
function summary(p) {
  const ts = D.tasks.filter((t) => t.project_id === p.id && t.account_id === p.account_id && t.status !== 'Archived');
  const n = (s) => ts.filter((t) => t.status === s).length;
  const overdue = ts.filter((t) => t.status !== 'Done' && t.due_date && t.due_date < T).length;
  const computed_status = p.status_override || (p.approval === 'Pending' ? 'Not Approved' : ts.length && n('Done') === ts.length ? 'Complete'
    : n('Blocked') || overdue || (p.target_end && p.target_end < T) ? 'Off Task' : n('In Progress') + n('Done') === 0 ? 'Not Started' : 'On Task');
  return { ...p, total: ts.length, done: n('Done'), started: n('In Progress'), blocked: n('Blocked'), overdue, computed_status, last_activity: p.updated_at };
}
function shopLine(t) {
  const words = D.settings.shopping_words || [];
  const w = words.find((x) => t.title.toLowerCase().startsWith(x + ' '));
  const item = w ? t.title.slice(w.length + 1) : t.title;
  const row = D.shopping.find((s) => s.task_id === t.id && s.account_id === t.account_id);
  if (t.shopping === false || (!w && t.shopping !== true)) { if (row) D.shopping.splice(D.shopping.indexOf(row), 1); return; }
  const name = item[0].toUpperCase() + item.slice(1);
  if (row) row.item = name; else D.shopping.push({ id: uid(), account_id: t.account_id, item: name, store: null, space: t.space, task_id: t.id, task_title: t.title, bought: false });
}
function entry(match, calendar_key) {
  D.entries = D.entries.filter((e) => !match(e));
  return calendar_key;
}
const ok = (names, v = null) => { fire(...names); return wait(clone(v)); };

export const db = {
  demo: true, extras: true,
  session: () => wait({ user: { id: ME, email: 'sam@example.com' } }),
  onAuth: () => () => {},
  signIn: () => wait(null), sendLink: () => wait(null), verify: () => wait(null), setPassword: () => wait(null), signOut: () => wait(null),
  member: () => wait({ user_id: ME, account_id: ME, role: 'owner', is_admin: true, label: 'Sam' }),
  load: Object.fromEntries(['tasks', 'projects', 'shopping', 'inbox', 'settings', 'recurring', 'rules', 'accounts', 'viewers', 'meals', 'needs', 'calendars', 'entries'].map((k) => [k, () => {
    if (k === 'tasks') return wait(clone(D.tasks.filter((t) => t.status !== 'Archived').sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || (a.due_time || '99').localeCompare(b.due_time || '99') || a.id.localeCompare(b.id))));
    if (k === 'projects') return wait(clone(D.projects.filter((p) => !p.archived).map(summary)));
    return wait(clone(D[k]));
  }])),
  onChange: (cb) => { listeners.push(cb); return () => { listeners = listeners.filter((l) => l !== cb); }; },

  saveTask: (t) => {
    let row;
    if (t.id) {
      row = find(t);
      for (const k of ['title', 'status', 'owner', 'due_date', 'due_time', 'priority', 'department', 'project_id', 'notes', 'link']) if (k in t && (t[k] ?? null) !== (row[k] ?? null)) log(row, k, row[k], t[k]);
      Object.assign(row, t);
    } else {
      row = { account_id: ME, department: null, status: 'To Do', priority: null, owner: null, due_date: null, due_time: null, project_id: null, notes: null, link: null, shopping: null, show_on_screen: false, recurring_id: null, done_at: null, created_at: nowIso(), ...t, id: (t.space === 'work' ? 'T-' : 'H-') + uid() };
      D.tasks.push(row);
      D.history.unshift({ id: uid(), record_id: row.id, at: nowIso(), actor: 'sam@example.com', action: 'insert' });
    }
    shopLine(row);
    return ok(['tasks', 'projects', 'shopping'], row);
  },
  archiveTask: (t) => { find(t).status = 'Archived'; return ok(['tasks', 'projects']); },
  tick: (t, done) => {
    const row = find(t); let next = null;
    row.status = done ? 'Done' : 'To Do'; row.done_at = done ? nowIso() : null; log(row, 'status', done ? 'To Do' : 'Done', row.status);
    D.shopping.filter((s) => s.task_id === row.id && s.account_id === row.account_id).forEach((s) => { s.bought = done; });
    const r = D.recurring.find((x) => x.id === row.recurring_id && x.active);
    if (r && done) {
      const rule = D.rules.find((x) => x.recurring_id === r.id) || {};
      const d = nextRepeat(row.due_date || T, r.every, r.unit, rule.days || []);
      if (!(rule.until && d > rule.until)) {
        const n = { ...clone(row), id: (row.space === 'work' ? 'T-' : 'H-') + uid(), status: 'To Do', done_at: null, due_date: d, created_at: nowIso() };
        D.tasks.push(n);
        D.viewers.filter((v) => v.task_id === row.id && v.account_id === row.account_id).forEach((v) => D.viewers.push({ ...v, task_id: n.id }));
        D.entries.filter((e) => e.task_id === row.id && e.account_id === row.account_id).forEach((e) => D.entries.push({ ...e, id: uid(), task_id: n.id }));
        next = { next_id: n.id, next_due: d };
      }
    } else if (r) D.tasks = D.tasks.filter((x) => !(x.recurring_id === r.id && x.id !== row.id && x.status === 'To Do'));
    return ok(['tasks', 'projects', 'shopping', 'viewers', 'entries'], next);
  },
  setVisible: (t, viewer, visible) => {
    D.viewers = D.viewers.filter((v) => !(v.task_id === t.id && v.account_id === t.account_id && v.viewer === viewer));
    if (visible) D.viewers.push({ task_id: t.id, account_id: t.account_id, viewer });
    return ok(['viewers']);
  },
  setCalendar: (t, cal) => {
    if (cal && !find(t).due_date) return Promise.reject(new Error('Give the task a date first.'));
    entry((e) => e.task_id === t.id && e.account_id === t.account_id);
    if (cal) D.entries.push({ id: uid(), account_id: t.account_id, task_id: t.id, meal_id: null, calendar_key: cal });
    return ok(['entries']);
  },
  setRepeat: (t, r) => {
    const row = find(t);
    if (!r) row.recurring_id = null;
    else {
      if (!row.due_date) return Promise.reject(new Error('Give the task a date first.'));
      let rec = D.recurring.find((x) => x.id === row.recurring_id);
      if (!rec) { rec = { id: uid(), account_id: t.account_id, active: true }; D.recurring.push(rec); row.recurring_id = rec.id; }
      Object.assign(rec, { every: r.every, unit: r.unit });
      D.rules = D.rules.filter((x) => x.recurring_id !== rec.id);
      D.rules.push({ account_id: t.account_id, recurring_id: rec.id, days: r.days || [], until: r.until || null });
    }
    return ok(['tasks', 'recurring', 'rules']);
  },
  history: (t) => wait(clone(D.history.filter((h) => h.record_id === t.id))),
  search: (q) => wait(D.tasks.filter((t) => (t.title + ' ' + (t.notes || '') + ' ' + t.id).toLowerCase().includes(q.toLowerCase())).map((t) => t.id)),
  renameOwner: (account, from, to) => { D.tasks.forEach((t) => { if (t.owner === from) t.owner = to; }); return ok(['tasks']); },

  saveProject: (p) => {
    let row = D.projects.find((x) => x.id === p.id);
    if (row) Object.assign(row, p, { updated_at: nowIso() }); else { row = { account_id: ME, archived: false, updated_at: nowIso(), ...p, id: (p.space === 'work' ? 'P-' : 'HP-') + uid() }; D.projects.push(row); }
    return ok(['projects'], row);
  },
  updates: (id) => wait(clone(D.updates.filter((u) => !id || u.project_id === id))),
  addUpdate: (p, body, author) => { D.updates.unshift({ id: uid(), project_id: p.id, space: p.space, body, author, status: p.computed_status, created_at: nowIso() }); return ok(['projects']); },

  addInbox: (body, space) => { D.inbox.unshift({ id: uid(), body, space, created_at: nowIso() }); return ok(['inbox']); },
  clearInbox: (n) => { D.inbox = D.inbox.filter((x) => x.id !== n.id); return ok(['inbox']); },
  addShopping: (item, store, space) => { D.shopping.push({ id: uid(), account_id: ME, item, store: store || null, space, bought: false }); return ok(['shopping']); },
  tickShopping: (s, got) => {
    D.shopping.find((x) => x.id === s.id).bought = got;
    const t = D.tasks.find((x) => x.id === s.task_id && x.account_id === s.account_id);
    if (t) { t.status = got ? 'Done' : 'To Do'; t.done_at = got ? nowIso() : null; }
    return ok(['shopping', 'tasks']);
  },
  removeShopping: (s) => { D.shopping = D.shopping.filter((x) => x.id !== s.id); return ok(['shopping']); },

  saveMeal: (m, needs) => {
    if (D.meals.some((x) => x.date === m.date && x.meal === m.meal && x.id !== m.id)) return Promise.reject(new Error('duplicate key value: that day already has one'));
    let row = D.meals.find((x) => x.id === m.id);
    if (!row) { row = { id: uid(), prep_task_id: null, prep_account: null }; D.meals.push(row); }
    Object.assign(row, m, { id: row.id, prep_title: m.prep_title?.trim() || null });
    if (row.meal === 'dinner') row.calendar_key = row.name ? 'dinners' : null;
    D.needs = D.needs.filter((n) => n.meal_id !== row.id);
    needs.forEach((n) => D.needs.push({ id: n.id || uid(), meal_id: row.id, item: n.item, have: n.have }));
    entry((e) => e.meal_id === row.id);
    if (row.calendar_key) D.entries.push({ id: uid(), meal_id: row.id, task_id: null, calendar_key: row.calendar_key });
    let t = D.tasks.find((x) => x.id === row.prep_task_id && x.account_id === row.prep_account && x.status !== 'Archived');
    if (!row.prep_title) { if (t && t.status !== 'Done') t.status = 'Archived'; row.prep_task_id = null; } else {
      const due = addDays(row.date, -row.prep_days_before);
      if (!t) {
        t = { id: 'H-' + uid(), account_id: ME, space: 'home', department: null, status: 'To Do', owner: null, project_id: null, notes: null, shopping: false, recurring_id: null, created_at: nowIso() };
        D.tasks.push(t); D.viewers.push({ task_id: t.id, account_id: ME, viewer: BETH }); row.prep_task_id = t.id; row.prep_account = ME;
      }
      Object.assign(t, { title: row.prep_title, due_date: due, due_time: row.prep_time || null });
      entry((e) => e.task_id === t.id && e.account_id === t.account_id);
      if (row.prep_calendar) D.entries.push({ id: uid(), account_id: t.account_id, task_id: t.id, meal_id: null, calendar_key: 'home' });
    }
    return ok(['meals', 'needs', 'tasks', 'entries', 'viewers'], row);
  },
  deleteMeal: (m) => {
    const t = D.tasks.find((x) => x.id === m.prep_task_id && x.account_id === m.prep_account); if (t && t.status !== 'Done') t.status = 'Archived';
    D.meals = D.meals.filter((x) => x.id !== m.id); D.needs = D.needs.filter((n) => n.meal_id !== m.id); D.entries = D.entries.filter((e) => e.meal_id !== m.id);
    return ok(['meals', 'needs', 'tasks', 'entries']);
  },
  tickNeed: (n, have) => { const x = D.needs.find((y) => y.id === n.id); x.have = have; x.have_at = have ? nowIso() : null; return ok(['needs']); },

  saveSetting: (k, v) => { D.settings[k] = clone(v); return ok(['settings']); },
  setMyName: (name) => { D.accounts[0].label = name; return ok(['accounts']); },
  setInHouse: (account, yes) => { D.accounts.find((a) => a.account_id === account).in_house = yes; return ok(['accounts']); },
  users: ({ action }) => (action === 'list' ? wait({ users: D.accounts.map((a) => ({ id: a.account_id, email: a.email, confirmed: true, is_admin: a.is_me, is_me: a.is_me, last_sign_in_at: nowIso() })) }) : Promise.reject(new Error("This is a sample, so users can't be added or removed here."))),
  googleCalendars: () => wait(clone(D.google)),
  setGoogleCalendar: (k, gid) => { Object.assign(D.google.find((g) => g.key === k), { google_id: gid }); return wait(null); },
  connectGoogle: () => Promise.reject(new Error('This is only a sample, so there’s nothing to connect.')),
  disconnectGoogle: () => wait(null),
  sync: () => wait({ state: 'off', ready: true, events: [{ key: 'family', title: 'Dentist, Riley', date: T, time: '15:30' }, { key: 'family', title: 'Grandparents visit', date: on(3), time: null }] }),
};
