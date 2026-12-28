import { createClient } from '@supabase/supabase-js';

// The publishable key is meant to ship in the app. Row-level security in the
// database decides what each signed-in person can see or change.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://vusemfvqasrkmwucdhsf.supabase.co';
const key = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_ybAUqAsejCYlCyQ6g0I1FA_eOxUakMk';
const sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });

// Every call either returns its rows or throws an Error with a message to show.
async function run(q) {
  const { data, error } = await q;
  if (error) { const e = new Error(error.message); e.code = error.code; throw e; }
  return data;
}
// New tables that aren't in the database yet read as empty.
const MISSING = ['PGRST202', 'PGRST205', '42P01', '42883'];
async function soft(q) {
  try { return await run(q); } catch (e) { if (MISSING.includes(e.code)) { db.extras = false; return []; } throw e; }
}

const EDITABLE = ['space', 'department', 'project_id', 'title', 'status', 'priority', 'owner', 'due_date', 'due_time', 'show_on_screen', 'shopping', 'link', 'notes'];
const PROJECT = ['space', 'department', 'name', 'status_override', 'approval', 'owner', 'start_date', 'target_end', 'summary', 'link', 'show_on_screen', 'archived', 'sort'];
const MEAL = ['date', 'meal', 'name', 'notes', 'prep_title', 'prep_days_before', 'prep_time', 'prep_calendar', 'calendar_key'];
const pick = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => keys.includes(k)));
const one = (t) => sb.from('tasks').update({ status: 'Archived' }).eq('account_id', t.account_id).eq('id', t.id);

async function fn(name, body) {
  const { data, error } = await sb.functions.invoke(name, { body });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); if (j?.error) msg = j.error; } catch { /* keep msg */ }
    throw new Error(msg);
  }
  return data;
}

export const db = {
  demo: false,
  extras: true,

  // ---- signing in
  session: async () => (await sb.auth.getSession()).data.session,
  onAuth: (cb) => { const { data } = sb.auth.onAuthStateChange((_e, s) => cb(s)); return () => data.subscription.unsubscribe(); },
  signIn: (email, password) => run(sb.auth.signInWithPassword({ email, password })),
  sendLink: (email) => run(sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: window.location.origin + window.location.pathname } })),
  verify: (email, token) => run(sb.auth.verifyOtp({ email, token, type: 'email' })),
  setPassword: (password) => run(sb.auth.updateUser({ password })),
  signOut: () => sb.auth.signOut({ scope: 'local' }),
  member: (user) => run(sb.from('members').select('*').eq('user_id', user.id).maybeSingle()),

  // ---- reading
  load: {
    tasks: () => run(sb.from('tasks').select('*').neq('status', 'Archived').order('due_date', { ascending: true, nullsFirst: false }).order('id')),
    projects: () => run(sb.from('project_summary').select('*').eq('archived', false).order('sort', { nullsFirst: false }).order('id')),
    shopping: async () => {
      const rows = await soft(sb.rpc('house_shopping'));
      return db.extras ? rows : run(sb.from('shopping_list').select('*').order('created_at'));
    },
    inbox: () => run(sb.from('inbox').select('*').eq('done', false).order('created_at', { ascending: false })),
    settings: async () => Object.fromEntries((await run(sb.from('settings').select('key, value'))).map((r) => [r.key, r.value])),
    recurring: () => run(sb.from('recurring').select('id, account_id, every, unit, active')),
    rules: () => soft(sb.from('repeat_rules').select('*')),
    accounts: () => soft(sb.rpc('accounts_list')),
    viewers: () => soft(sb.rpc('task_viewers')),
    meals: () => soft(sb.from('meals').select('*').order('date')),
    needs: () => soft(sb.from('meal_needs').select('*').order('id')),
    calendars: () => soft(sb.from('calendars').select('*').order('sort')),
    entries: () => soft(sb.from('calendar_items').select('id, account_id, task_id, meal_id, calendar_key, google_event_id, synced_at').eq('removed', false)),
  },
  // Any change, from any device, calls back with the names of what to load again.
  onChange: (cb) => {
    const map = {
      tasks: ['tasks', 'projects', 'shopping', 'viewers'], projects: ['projects'], project_updates: ['projects'], shopping_items: ['shopping'],
      inbox: ['inbox'], settings: ['settings'], recurring: ['recurring', 'rules'], task_shares: ['viewers', 'tasks'],
      ...(db.extras ? { meals: ['meals', 'needs', 'entries'], meal_needs: ['needs'], calendar_items: ['entries'] } : {}),
    };
    const ch = sb.channel('daybook');
    for (const table of Object.keys(map)) ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => cb(map[table]));
    ch.subscribe();
    return () => sb.removeChannel(ch);
  },

  // ---- tasks
  saveTask: (t) => (t.id
    ? run(sb.from('tasks').update(pick(t, EDITABLE)).eq('account_id', t.account_id).eq('id', t.id).select().single())
    : run(sb.from('tasks').insert(pick(t, EDITABLE)).select().single())),
  archiveTask: (t) => run(one(t)),
  tick: async (t, done) => {
    if (db.extras) return (await run(sb.rpc('task_tick', { acct: t.account_id, tid: t.id, done })))?.[0] || null;
    await run(sb.from('tasks').update({ status: done ? 'Done' : 'To Do' }).eq('account_id', t.account_id).eq('id', t.id));
    return null;
  },
  setVisible: (t, viewer, visible) => run(sb.rpc('task_visible_set', { acct: t.account_id, tid: t.id, viewer, visible })),
  setCalendar: (t, cal) => run(sb.rpc('task_calendar_set', { acct: t.account_id, tid: t.id, cal })),
  setRepeat: (t, r) => run(sb.rpc('repeat_set', { acct: t.account_id, tid: t.id, every: r?.every ?? null, unit: r?.unit ?? null, days: r?.days || [], until: r?.until || null })),
  history: (t) => run(sb.from('history').select('*').eq('table_name', 'tasks').eq('record_id', t.id).order('at', { ascending: false }).limit(50)),
  search: async (q) => (await run(sb.rpc('search_everything', { q }))).filter((d) => d.kind === 'task').map((d) => d.id),
  renameOwner: (account, from, to) => run(sb.from('tasks').update({ owner: to }).eq('account_id', account).eq('owner', from)),

  // ---- projects
  saveProject: (p) => (p.id
    ? run(sb.from('projects').update(pick(p, PROJECT)).eq('id', p.id).select().single())
    : run(sb.from('projects').insert(pick(p, PROJECT)).select().single())),
  updates: (id) => {
    let q = sb.from('project_updates').select('*').order('created_at', { ascending: false });
    if (id) q = q.eq('project_id', id);
    return run(q);
  },
  addUpdate: (p, body, author) => run(sb.from('project_updates').insert({ project_id: p.id, space: p.space, body, status: p.computed_status, author })),

  // ---- inbox and shopping
  addInbox: (body, space) => run(sb.from('inbox').insert({ body, space: space || null })),
  clearInbox: (n) => run(sb.from('inbox').update({ done: true }).eq('id', n.id)),
  addShopping: (item, store, space, by) => run(sb.from('shopping_items').insert({ item, store: store || null, space, added_by: by })),
  tickShopping: (s, got) => run(db.extras ? sb.rpc('house_shopping_tick', { iid: s.id, got }) : sb.from('shopping_items').update({ bought: got }).eq('id', s.id)),
  removeShopping: (s) => run(db.extras ? sb.rpc('house_shopping_remove', { iid: s.id }) : sb.from('shopping_items').delete().eq('id', s.id)),

  // ---- meals
  saveMeal: async (m, needs) => {
    const row = await run(m.id
      ? sb.from('meals').update(pick(m, MEAL)).eq('id', m.id).select().single()
      : sb.from('meals').insert(pick(m, MEAL)).select().single());
    const old = m.id ? await run(sb.from('meal_needs').select('id').eq('meal_id', m.id)) : [];
    const keep = new Set(needs.filter((n) => n.id).map((n) => n.id));
    const gone = old.filter((o) => !keep.has(o.id)).map((o) => o.id);
    if (gone.length) await run(sb.from('meal_needs').delete().in('id', gone));
    for (const n of needs.filter((x) => x.id)) await run(sb.from('meal_needs').update({ item: n.item, have: n.have }).eq('id', n.id));
    const fresh = needs.filter((n) => !n.id).map((n) => ({ meal_id: row.id, item: n.item, have: n.have }));
    if (fresh.length) await run(sb.from('meal_needs').insert(fresh));
    return row;
  },
  deleteMeal: (m) => run(sb.from('meals').delete().eq('id', m.id)),
  tickNeed: (n, have) => run(sb.from('meal_needs').update({ have }).eq('id', n.id)),

  // ---- settings
  saveSetting: (k, value) => run(sb.from('settings').upsert({ key: k, value }, { onConflict: 'account_id,key' })),
  setMyName: (name) => run(sb.rpc('set_my_name', { name })),
  setInHouse: (account, on) => run(on ? sb.from('house').insert({ account_id: account }) : sb.from('house').delete().eq('account_id', account)),
  users: (body) => fn('admin-users', body),
  googleCalendars: () => soft(sb.rpc('google_calendars_get')),
  setGoogleCalendar: (k, gid) => run(sb.rpc('google_calendar_set', { k, gid })),
  sync: (days = 8) => fn('gcal-sync', { days }),
  connectGoogle: () => fn('gcal-sync', { action: 'connect' }),
  disconnectGoogle: () => fn('gcal-sync', { action: 'disconnect' }),
};
