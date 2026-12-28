// Runs the earlier migrations and then the daybook one in a throwaway
// Postgres (PGlite), and checks the new parts as two different people.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const root = new URL('../supabase/migrations/', import.meta.url);
const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b', C = '00000000-0000-0000-0000-00000000000c';
let db, snapshot;

const catalog = `select 'f'||p.oid::regprocedure::text k, md5(pg_get_functiondef(p.oid)) v from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and p.prokind='f'
 union all select 'p'||tablename||policyname, md5(coalesce(qual,'')||coalesce(with_check,'')||cmd||roles::text) from pg_policies
 union all select 't'||t.tgrelid::regclass::text||t.tgname, md5(pg_get_triggerdef(t.oid)) from pg_trigger t where not tgisinternal
 union all select 'c'||table_schema||table_name||column_name, md5(data_type||coalesce(column_default,'')||is_nullable) from information_schema.columns where table_schema in ('public','private')
 union all select 'g'||table_name||grantee||privilege_type, '' from information_schema.role_table_grants where table_schema='public'`;

async function as(user, sql, params) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: user, email: user.at(-1) + '@test.invalid', role: 'authenticated' })]);
    await tx.exec('set local role authenticated');
    return (await tx.query(sql, params)).rows;
  });
}
const root1 = async (sql, p) => (await db.query(sql, p)).rows;

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage; create schema extensions;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid, bucket_id text, name text);
    alter table storage.objects enable row level security;
    create function storage.foldername(text) returns text[] language sql as $$ select string_to_array($1, '/') $$;
    create publication supabase_realtime;
    grant usage on schema auth, public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  `);
  for (const f of readdirSync(root).sort().filter((x) => !/daybook|google/.test(x))) {
    if (f.includes('per_account')) await db.exec(`insert into auth.users values ('${A}', 'a@test.invalid'); insert into public.members (user_id, role) values ('${A}', 'owner') on conflict do nothing;`);
    try { await db.exec(readFileSync(new URL(f, root), 'utf8')); } catch (e) { throw new Error(f + ': ' + e.message); }
  }
  await db.exec(`insert into auth.users values ('${B}', 'b@test.invalid')`);
  await db.exec(`update public.members set is_admin = (user_id = '${A}')`);
  snapshot = new Map((await root1(catalog)).map((r) => [r.k, r.v]));
  for (const f of readdirSync(root).sort().filter((x) => /daybook|google/.test(x))) await db.exec(readFileSync(new URL(f, root), 'utf8'));
  await db.exec(`insert into auth.users values ('${C}', 'c@test.invalid')`); // a coworker, added later
});

test('nothing that was there before was changed', async () => {
  const now = new Map((await root1(catalog)).map((r) => [r.k, r.v]));
  for (const [k, v] of snapshot) assert.equal(now.get(k), v, k);
});

test('sharing works in both directions', async () => {
  const [a] = await as(A, `insert into tasks (space, title) values ('home', 'from A') returning id`);
  const [b] = await as(B, `insert into tasks (space, title) values ('home', 'from B') returning id`);
  await assert.rejects(as(B, `insert into task_shares (account_id, task_id, shared_with) values ($1, $2, $3)`, [B, b.id, A]), /row-level security/, 'the old way fails for B');
  await as(A, `select task_visible_set($1, $2, $3, true)`, [A, a.id, B]);
  await as(B, `select task_visible_set($1, $2, $3, true)`, [B, b.id, A]);
  assert.equal((await as(A, `select title from tasks where account_id = $1`, [B]))[0].title, 'from B');
  assert.equal((await as(B, `select title from tasks where account_id = $1`, [A]))[0].title, 'from A');
  assert.equal((await as(A, `select * from task_viewers() where account_id = $1`, [B])).length, 1);
  assert.equal((await as(C, `select * from tasks`)).length, 0);
  assert.equal((await as(C, `select * from task_viewers()`)).length, 0);
  await assert.rejects(as(C, `select task_visible_set($1, $2, $3, true)`, [A, a.id, C]), /Only the person/);
  await assert.rejects(as(A, `select task_visible_set($1, $2, $3, true)`, [B, b.id, C]), /Only the person/);
  await as(B, `select task_visible_set($1, $2, $3, false)`, [A, a.id, B]);
  assert.equal((await as(B, `select title from tasks where account_id = $1`, [A])).length, 0);
});

test('everyone with an account is listed', async () => {
  const rows = await as(B, `select * from accounts_list()`);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.filter((r) => r.is_me).map((r) => r.account_id), [B]);
  assert.equal(rows.find((r) => r.account_id === C).in_house, false);
  await as(B, `select set_my_name('Bee')`);
  assert.equal((await as(A, `select label from accounts_list() where account_id = $1`, [B]))[0].label, 'Bee');
});

const iso = (d) => new Date(d).toISOString().slice(0, 10);
test('repeats: plain, weekdays, end date, undo', async () => {
  await db.exec(`create or replace function private.ny_today() returns date language sql stable set search_path to '' as $$ select date '2026-12-28' $$`);
  const next = async (...x) => iso((await root1(`select private.next_repeat($1::date, $2::int, $3, $4::int[]) d`, x))[0].d);
  assert.equal(await next('2026-12-28', 1, 'week', [1]), '2027-01-04');
  assert.equal(await next('2026-12-28', 1, 'week', [1, 4]), '2026-12-31');
  assert.equal(await next('2026-12-31', 1, 'week', [1, 4]), '2027-01-04');
  assert.equal(await next('2026-12-31', 2, 'week', [1, 4]), '2027-01-11');
  assert.equal(await next('2026-11-02', 1, 'week', [1]), '2026-12-28');
  assert.equal(await next('2026-10-31', 1, 'month', []), '2026-12-31');
  assert.equal(await next('2026-12-28', 3, 'month', []), '2027-03-28');
  const [t] = await as(A, `insert into tasks (space, title, department, due_date, due_time, owner) values ('work', 'Count', 'RMA', '2026-12-28', '16:00', 'Pat') returning id`);
  await as(A, `select task_calendar_set($1, $2, 'work')`, [A, t.id]);
  await as(A, `select task_visible_set($1, $2, $3, true)`, [A, t.id, B]);
  await as(A, `select repeat_set($1, $2, 1, 'week', '{1,4}', '2027-01-02')`, [A, t.id]);
  const [n] = await as(B, `select * from task_tick($1, $2, true)`, [A, t.id]);
  assert.equal(iso(n.next_due), '2026-12-31');
  const [made] = await as(B, `select * from tasks where id = $1`, [n.next_id]);
  assert.equal(made.due_time, '16:00:00'); assert.equal(made.owner, 'Pat'); assert.equal(made.department, 'RMA');
  assert.equal((await as(A, `select * from calendar_items where task_id = $1 and not removed`, [n.next_id])).length, 1);
  await as(A, `select task_tick($1, $2, false)`, [A, t.id]);
  assert.equal((await as(A, `select status from tasks where id = $1`, [n.next_id]))[0].status, 'Archived');
  const [n2] = await as(A, `select * from task_tick($1, $2, true)`, [A, t.id]);
  assert.equal((await as(A, `select * from task_tick($1, $2, true)`, [A, n2.next_id])).length, 0, 'stops at the end date');
  await assert.rejects(as(B, `select repeat_set($1, $2, 1, 'week')`, [A, t.id]), /Only the person/);
});

test('calendar: only by asking, never on a view-only one', async () => {
  const [t] = await as(B, `insert into tasks (space, title, due_date) values ('home', 'Fence', '2027-01-02') returning id`);
  assert.equal((await as(B, `select * from calendar_items where task_id = $1 and account_id = $2`, [t.id, B])).length, 0);
  await assert.rejects(as(B, `select task_calendar_set($1, $2, 'family')`, [B, t.id]), /view only/);
  await assert.rejects(as(C, `select task_calendar_set($1, $2, 'home')`, [B, t.id]), /can't change/);
  await as(B, `select task_calendar_set($1, $2, 'home')`, [B, t.id]);
  await as(B, `select task_calendar_set($1, $2, null)`, [B, t.id]);
  assert.equal((await as(B, `select removed from calendar_items where task_id = $1 and account_id = $2`, [t.id, B]))[0].removed, true);
  await assert.rejects(as(B, `insert into calendar_items (calendar_key) values ('home')`), /permission denied/);
});

test('meals: one plan for the house, prep step, notes, calendar', async () => {
  const [m] = await as(B, `insert into meals (date, meal, name, notes, prep_title, prep_days_before, prep_time, prep_calendar) values ('2026-12-29', 'dinner', 'Chicken', 'Use the big pan', 'Thaw chicken', 1, '20:00', true) returning *`);
  assert.equal(m.calendar_key, 'dinners');
  const [seen] = await as(A, `select * from meals where id = $1`, [m.id]);
  assert.equal(seen.notes, 'Use the big pan');
  assert.equal((await as(C, `select * from meals`)).length, 0);
  await assert.rejects(as(C, `insert into meals (date, meal, name) values ('2027-01-09', 'dinner', 'x')`), /row-level security/);
  const [prep] = await as(A, `select * from tasks where id = $1 and account_id = $2`, [m.prep_task_id, m.prep_account]);
  assert.equal(iso(prep.due_date), '2026-12-28'); assert.equal(prep.due_time, '20:00:00');
  assert.equal((await as(A, `select calendar_key from calendar_items where meal_id is not null or task_id = $1 order by 1`, [prep.id])).map((r) => r.calendar_key).join(), 'dinners,home');
  await as(A, `update meals set date = '2026-12-30' where id = $1`, [m.id]);
  assert.equal(iso((await as(A, `select due_date from tasks where id = $1 and account_id = $2`, [prep.id, B]))[0].due_date), '2026-12-29');
  await as(A, `insert into meal_needs (meal_id, item) values ($1, 'Broccoli')`, [m.id]);
  const [need] = await as(B, `update meal_needs set have = true where meal_id = $1 returning *`, [m.id]);
  assert.ok(need.have_at);
  await as(A, `update meals set prep_title = null where id = $1`, [m.id]);
  assert.equal((await root1(`select status from tasks where id = $1 and account_id = $2`, [prep.id, B]))[0].status, 'Archived');
  const [b] = await as(A, `insert into meals (date, meal, name) values ('2026-12-30', 'breakfast', 'Oats') returning *`);
  assert.equal(b.calendar_key, null);
  assert.equal((await as(A, `select * from calendar_items where meal_id = $1`, [b.id])).length, 0);
  await as(A, `delete from meals where id = $1`, [m.id]);
  assert.equal((await root1(`select removed from calendar_items where calendar_key = 'dinners'`))[0].removed, true);
});

test('one shopping list for the house', async () => {
  const [i] = await as(B, `insert into shopping_items (item, space) values ('Milk', 'home') returning id`);
  await as(B, `insert into shopping_items (item, space) values ('Secret', 'work')`);
  const list = await as(A, `select * from house_shopping()`);
  assert.ok(list.some((x) => x.item === 'Milk')); assert.ok(!list.some((x) => x.item === 'Secret'));
  assert.equal((await as(C, `select * from house_shopping()`)).length, 0);
  await as(A, `select house_shopping_tick($1, true)`, [i.id]);
  assert.equal((await as(B, `select bought from shopping_items where id = $1`, [i.id]))[0].bought, true);
  await assert.rejects(as(C, `select house_shopping_tick($1, false)`, [i.id]), /isn't on your list/);
});

test('Google setup is for the admin and the server only', async () => {
  await assert.rejects(as(B, `select google_calendar_set('work', 'x')`), /Only the admin/);
  await as(A, `select google_calendar_set('work', 'x@group')`);
  assert.equal((await as(A, `select * from google_calendars_get()`)).length, 4);
  assert.equal((await as(B, `select * from google_calendars_get()`)).length, 0);
  await assert.rejects(as(A, `select gcal_state()`), /permission denied/);
});

test('nobody but the server can reach the Google sign-in', async () => {
  for (const who of [A, B]) {
    for (const q of [`gcal_token()`, `gcal_token_save('x')`, `gcal_link('home', 'x')`, `gcal_sign_in_start('x')`, `gcal_sign_in_use('x')`])
      await assert.rejects(as(who, `select ${q}`), /permission denied/);
    await assert.rejects(as(who, `select token from private.google_sign_in`), /permission denied/);
  }
  const server = (q, p) => db.transaction(async (tx) => { await tx.exec('set local role service_role'); return (await tx.query(q, p)).rows; });
  await server(`select gcal_sign_in_start('h1')`);
  assert.equal((await server(`select gcal_sign_in_use('other') v`))[0].v, false);
  assert.equal((await server(`select gcal_sign_in_use('h1') v`))[0].v, true);
  assert.equal((await server(`select gcal_sign_in_use('h1') v`))[0].v, false, 'works once');
  await server(`select gcal_sign_in_start('h2')`);
  await db.exec(`update private.google_sign_in set state_until = now() - interval '1 second'`);
  assert.equal((await server(`select gcal_sign_in_use('h2') v`))[0].v, false, 'runs out');
  await server(`select gcal_save('work', 'pos', 'old error')`);
  await server(`select gcal_token_save('locked')`);
  assert.equal((await server(`select gcal_token() v`))[0].v, 'locked');
  assert.equal((await root1(`select count(*)::int n from private.google_calendars where sync_token is not null or error is not null`))[0].n, 0);
  await server(`select gcal_token_save(null)`);
  assert.equal((await server(`select gcal_token() v`))[0].v, null);
});

// Supabase's API roles refuse a bare update or delete, though a trial as the database owner lets it pass.
test('no function changes a whole table without a where', async () => {
  const bad = [];
  for (const { f, src } of await root1(`select p.oid::regprocedure::text f, p.prosrc src from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.prokind = 'f'`)) {
    for (const s of src.replace(/--.*$/gm, '').split(';')) if (/\b(update\s+(public|private)\.\w+(\s+\w+)?\s+set|delete\s+from)\b/i.test(s) && !/\bwhere\b/i.test(s)) bad.push(f);
  }
  assert.deepEqual(bad, []);
});

test('every call the app and the sync make fits the database', async () => {
  const code = ['src/lib/live.js', 'supabase/functions/gcal-sync/index.ts'].map((f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8')).join('\n');
  const fns = new Map((await root1(`select p.proname n, p.proargnames[1:p.pronargs] a, p.pronargs - p.pronargdefaults need from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`)).map((r) => [r.n, r]));
  const calls = [...code.matchAll(/\.rpc\('(\w+)'(?:, \{([^}]*)\})?/g)];
  assert.ok(calls.length > 15);
  for (const [, name, body = ''] of calls) {
    const f = fns.get(name); assert.ok(f, name + ' is in the database');
    const sent = body.split(/,(?![^(\[]*[)\]])/).map((x) => x.split(':')[0].trim()).filter(Boolean);
    for (const k of sent) assert.ok(f.a?.includes(k), `${name} takes ${k}`);
    assert.ok(sent.length >= f.need, name + ' gets all it needs');
  }
  const cols = new Map(); for (const r of await root1(`select table_name t, column_name c from information_schema.columns where table_schema = 'public'`)) cols.set(r.t, (cols.get(r.t) || new Set()).add(r.c));
  for (const [, t] of code.matchAll(/\.from\('(\w+)'\)/g)) assert.ok(cols.has(t), t + ' is a table');
  for (const [, t, list] of code.matchAll(/\.from\('(\w+)'\)\.select\('([^'*]+)'\)/g)) for (const c of list.split(',')) assert.ok(cols.get(t).has(c.trim()), `${t}.${c.trim()}`);
  for (const [name, t] of [['EDITABLE', 'tasks'], ['PROJECT', 'projects'], ['MEAL', 'meals']]) for (const [, c] of code.match(new RegExp(`const ${name} = \\[([^\\]]*)`))[1].matchAll(/'(\w+)'/g)) assert.ok(cols.get(t).has(c), `${t}.${c}`);
});

test('undo takes it all out and leaves the rest', async () => {
  const before = await root1(`select count(*)::int n from tasks`);
  await db.exec(readFileSync(new URL('../supabase/daybook-undo.sql', import.meta.url), 'utf8'));
  const now = new Map((await root1(catalog)).map((r) => [r.k, r.v]));
  assert.deepEqual([...now.keys()].sort(), [...snapshot.keys()].sort());
  assert.deepEqual(await root1(`select count(*)::int n from tasks`), before);
});
