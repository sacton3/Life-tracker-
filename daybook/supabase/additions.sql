-- Life Tracker, new version: everything it adds to the database.
--
-- Additive only. No existing table, column, rule, trigger or function is
-- changed, so the current app keeps working exactly as before. Everything here
-- can be taken out again with additions-undo.sql.

-- ---------------------------------------------------------------- the house
-- Accounts that share the meal planner and the home shopping list.
create table public.house (
  account_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
insert into public.house (account_id)
  select distinct account_id from public.members where role = 'owner';

create function private.in_house() returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.house h where h.account_id = private.my_account());
$$;

-- Can the signed-in person see this task? Their own, or one shared with them.
create function private.can_see_task(acct uuid, tid text) returns boolean
language sql stable security definer set search_path to '' as $$
  select acct = private.my_account() or private.shared_with_me(acct, tid);
$$;

create function private.ny_today() returns date
language sql stable set search_path to '' as $$
  select (now() at time zone 'America/New_York')::date;
$$;

-- ---------------------------------------------------------------- calendars
create table public.calendars (
  key text primary key,
  name text not null,
  color text not null,
  access text not null default 'write' check (access in ('write', 'read')),
  sort int not null default 0
);
insert into public.calendars (key, name, color, access, sort) values
  ('work', 'Work', '#2f5597', 'write', 1),
  ('home', 'Home tasks', '#a9561e', 'write', 2),
  ('dinners', 'Dinners', '#6b7a2c', 'write', 3),
  ('family', 'Family', '#7a5195', 'read', 4);

-- Which Google calendar each one is, and where the last sync stopped.
create table private.google_calendars (
  key text primary key references public.calendars (key) on delete cascade,
  google_id text,
  sync_token text,
  synced_at timestamptz,
  error text
);
insert into private.google_calendars (key) select key from public.calendars;

-- ---------------------------------------------------------------- meals
create table public.meals (
  id bigint generated always as identity primary key,
  date date not null,
  meal text not null check (meal in ('breakfast', 'dinner')),
  name text not null default '',
  notes text,
  prep_title text,
  prep_days_before int not null default 1 check (prep_days_before between 0 and 7),
  prep_time time,
  prep_calendar boolean not null default false,
  prep_account uuid,
  prep_task_id text,
  calendar_key text references public.calendars (key),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text,
  unique (date, meal)
);
create table public.meal_needs (
  id bigint generated always as identity primary key,
  meal_id bigint not null references public.meals (id) on delete cascade,
  item text not null check (btrim(item) <> ''),
  have boolean not null default false,
  have_at timestamptz,
  created_at timestamptz not null default now()
);
create index meal_needs_meal on public.meal_needs (meal_id);

-- ---------------------------------------------------------------- calendar entries
-- One row for each task or meal that someone put on a calendar.
create table public.calendar_items (
  id bigint generated always as identity primary key,
  account_id uuid,
  task_id text,
  meal_id bigint references public.meals (id) on delete set null,
  calendar_key text not null references public.calendars (key),
  removed boolean not null default false,
  google_calendar_id text,
  google_event_id text,
  pushed_hash text,
  synced_at timestamptz,
  created_by text default (auth.jwt() ->> 'email'),
  created_at timestamptz not null default now(),
  unique (account_id, task_id),
  unique (meal_id)
);

-- ---------------------------------------------------------------- repeats
-- Extra choices for a repeating task: which weekdays, and when it stops.
create table public.repeat_rules (
  account_id uuid not null,
  recurring_id bigint not null,
  days int[] not null default '{}',
  until date,
  primary key (account_id, recurring_id)
);

-- ---------------------------------------------------------------- who may read and write
alter table public.house enable row level security;
alter table public.calendars enable row level security;
alter table public.meals enable row level security;
alter table public.meal_needs enable row level security;
alter table public.calendar_items enable row level security;
alter table public.repeat_rules enable row level security;
revoke all on private.google_calendars from anon, authenticated;

create policy "house sees the house" on public.house for select to authenticated
  using ((select private.in_house()) or (select private.is_admin()));
create policy "admin adds to the house" on public.house for insert to authenticated
  with check ((select private.is_admin()));
create policy "admin removes from the house" on public.house for delete to authenticated
  using ((select private.is_admin()));

create policy "members see calendars" on public.calendars for select to authenticated
  using ((select private.my_account()) is not null);

create policy "house plans meals" on public.meals for all to authenticated
  using ((select private.in_house())) with check ((select private.in_house()));
create policy "house edits needs" on public.meal_needs for all to authenticated
  using ((select private.in_house())) with check ((select private.in_house()));

create policy "see entries you can see the task or meal of" on public.calendar_items for select to authenticated
  using ((task_id is not null and private.can_see_task(account_id, task_id))
      or (meal_id is not null and (select private.in_house())));

create policy "own repeat rules" on public.repeat_rules for select to authenticated
  using (account_id = (select private.my_account()));

-- Supabase hands out full rights on new tables by default; keep only what is used.
revoke all on public.house, public.calendars, public.calendar_items, public.repeat_rules from authenticated;
grant select, insert, delete on public.house to authenticated;
grant select on public.calendars, public.calendar_items, public.repeat_rules to authenticated;
grant select, insert, update, delete on public.meals, public.meal_needs to authenticated;
revoke all on public.house, public.calendars, public.meals, public.meal_needs, public.calendar_items, public.repeat_rules from anon;

-- ---------------------------------------------------------------- meals: prep step and calendar
create function private.meal_before() returns trigger
language plpgsql security definer set search_path to '' as $$
declare
  due date := new.date - new.prep_days_before;
  gone boolean;
begin
  new.updated_at := now();
  new.updated_by := private.actor();
  new.name := btrim(new.name);
  new.prep_title := nullif(btrim(coalesce(new.prep_title, '')), '');
  -- A planned dinner always goes on Dinners. Breakfast only when asked.
  if new.meal = 'dinner' then
    new.calendar_key := case when new.name <> '' then 'dinners' end;
  end if;

  if new.prep_task_id is not null then
    select not exists (select 1 from public.tasks t where t.account_id = new.prep_account
                       and t.id = new.prep_task_id and t.status <> 'Archived') into gone;
    if gone then new.prep_task_id := null; new.prep_account := null; end if;
  end if;

  if new.prep_title is null then
    if new.prep_task_id is not null then
      update public.tasks set status = 'Archived'
       where account_id = new.prep_account and id = new.prep_task_id and status <> 'Done';
      new.prep_task_id := null; new.prep_account := null;
    end if;
    new.prep_calendar := false;
  elsif new.prep_task_id is null then
    -- The prep step was ticked or removed earlier and nothing about it changed: leave it.
    if tg_op = 'UPDATE' and old.prep_title is not distinct from new.prep_title and old.prep_task_id is null
       and old.date = new.date and old.prep_days_before = new.prep_days_before then
      return new;
    end if;
    new.prep_account := private.my_account();
    if new.prep_account is null then
      select account_id into new.prep_account from public.house order by added_at limit 1;
    end if;
    insert into public.tasks (account_id, space, title, due_date, due_time, shopping)
    values (new.prep_account, 'home', new.prep_title, due, new.prep_time, false)
    returning id into new.prep_task_id;
    insert into public.task_shares (account_id, task_id, shared_with)
      select new.prep_account, new.prep_task_id, h.account_id from public.house h
       where h.account_id <> new.prep_account on conflict do nothing;
  elsif tg_op = 'UPDATE' and (old.prep_title, old.date, old.prep_days_before, old.prep_time)
        is distinct from (new.prep_title, new.date, new.prep_days_before, new.prep_time) then
    update public.tasks set title = new.prep_title, due_date = due, due_time = new.prep_time
     where account_id = new.prep_account and id = new.prep_task_id;
  end if;
  return new;
end $$;
create trigger meals_before before insert or update on public.meals
  for each row execute function private.meal_before();

create function private.meal_after() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if new.calendar_key is not null then
    insert into public.calendar_items (meal_id, calendar_key) values (new.id, new.calendar_key)
    on conflict (meal_id) do update set calendar_key = excluded.calendar_key, removed = false;
  else
    update public.calendar_items set removed = true where meal_id = new.id;
  end if;
  if new.prep_task_id is not null then
    if new.prep_calendar then
      insert into public.calendar_items (account_id, task_id, calendar_key) values (new.prep_account, new.prep_task_id, 'home')
      on conflict (account_id, task_id) do update set removed = false;
    else
      update public.calendar_items set removed = true where account_id = new.prep_account and task_id = new.prep_task_id;
    end if;
  end if;
  return null;
end $$;
create trigger meals_after after insert or update on public.meals
  for each row execute function private.meal_after();

create function private.meal_gone() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if old.prep_task_id is not null then
    update public.tasks set status = 'Archived'
     where account_id = old.prep_account and id = old.prep_task_id and status <> 'Done';
    update public.calendar_items set removed = true where account_id = old.prep_account and task_id = old.prep_task_id;
  end if;
  update public.calendar_items set removed = true where meal_id = old.id;
  return old;
end $$;
create trigger meals_gone before delete on public.meals
  for each row execute function private.meal_gone();

create function private.need_have() returns trigger
language plpgsql set search_path to '' as $$
begin
  if new.have and (tg_op = 'INSERT' or not old.have) then new.have_at := now();
  elsif not new.have then new.have_at := null; end if;
  return new;
end $$;
create trigger meal_needs_have before insert or update on public.meal_needs
  for each row execute function private.need_have();

-- ---------------------------------------------------------------- who can see a task
-- Everyone with an account, so a task can list them all with a check mark.
create function public.accounts_list()
returns table (account_id uuid, label text, email text, is_me boolean, in_house boolean)
language sql stable security definer set search_path to '' as $$
  select m.account_id, coalesce(nullif(m.label, ''), split_part(u.email, '@', 1)), u.email::text,
         m.account_id = private.my_account(),
         exists (select 1 from public.house h where h.account_id = m.account_id)
  from public.members m join auth.users u on u.id = m.user_id
  where m.role = 'owner' and m.user_id = m.account_id and private.my_account() is not null
  order by m.created_at;
$$;

create function public.set_my_name(name text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if btrim(name) = '' or length(name) > 40 then raise exception 'Use a name of 1 to 40 letters.'; end if;
  update public.members set label = btrim(name) where user_id = auth.uid();
end $$;

-- Who can see each task that the signed-in person can see.
create function public.task_viewers()
returns table (account_id uuid, task_id text, viewer uuid)
language sql stable security definer set search_path to '' as $$
  select s.account_id, s.task_id, s.shared_with from public.task_shares s
  where private.can_see_task(s.account_id, s.task_id);
$$;

-- Tick or untick one person on one task. This is the part that works in both
-- directions: it looks people up itself, so it doesn't matter who is an admin.
create function public.task_visible_set(acct uuid, tid text, viewer uuid, visible boolean) returns void
language plpgsql security definer set search_path to '' as $$
declare me uuid := private.my_account();
begin
  if me is null or not private.is_owner() then raise exception 'Sign in first.'; end if;
  if acct <> me and not (viewer = me and not visible and private.shared_with_me(acct, tid)) then
    raise exception 'Only the person who made this task can change who sees it.';
  end if;
  if viewer = acct then raise exception 'The person who made a task always sees it.'; end if;
  if visible then
    if not exists (select 1 from public.members m where m.account_id = viewer and m.role = 'owner') then
      raise exception 'That person has no account.';
    end if;
    insert into public.task_shares (account_id, task_id, shared_with) values (acct, tid, viewer) on conflict do nothing;
  else
    delete from public.task_shares s where s.account_id = acct and s.task_id = tid and s.shared_with = viewer;
  end if;
end $$;

-- ---------------------------------------------------------------- add to calendar
create function public.task_calendar_set(acct uuid, tid text, cal text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if not private.is_owner() or not private.can_see_task(acct, tid) then raise exception 'You can''t change this task.'; end if;
  if cal is null then
    update public.calendar_items set removed = true where account_id = acct and task_id = tid;
    update public.meals set prep_calendar = false where prep_account = acct and prep_task_id = tid and prep_calendar;
    return;
  end if;
  if not exists (select 1 from public.calendars c where c.key = cal and c.access = 'write') then
    raise exception 'That calendar is view only.';
  end if;
  if not exists (select 1 from public.tasks t where t.account_id = acct and t.id = tid and t.due_date is not null) then
    raise exception 'Give the task a date first.';
  end if;
  insert into public.calendar_items (account_id, task_id, calendar_key) values (acct, tid, cal)
  on conflict (account_id, task_id) do update set calendar_key = excluded.calendar_key, removed = false;
end $$;

-- ---------------------------------------------------------------- repeats
create function public.repeat_set(acct uuid, tid text, every int, unit text, days int[] default '{}', until date default null)
returns bigint
language plpgsql security definer set search_path to '' as $$
declare t public.tasks; rid bigint;
begin
  if acct is distinct from private.my_account() or not private.is_owner() then
    raise exception 'Only the person who made this task can make it repeat.';
  end if;
  select * into t from public.tasks x where x.account_id = acct and x.id = tid;
  if not found then raise exception 'No such task.'; end if;
  if every is null then
    if t.recurring_id is not null then
      update public.recurring r set active = false where r.account_id = acct and r.id = t.recurring_id;
      update public.tasks x set recurring_id = null where x.account_id = acct and x.id = tid;
    end if;
    return null;
  end if;
  if t.due_date is null then raise exception 'Give the task a date first.'; end if;
  if exists (select 1 from unnest(days) d where d not between 0 and 6) then raise exception 'Bad weekday.'; end if;
  if t.recurring_id is null then
    insert into public.recurring (account_id, space, item, every, unit, next_due, who, project_id)
    values (acct, t.space, t.title, repeat_set.every, repeat_set.unit, t.due_date, t.owner, t.project_id) returning id into rid;
    update public.tasks x set recurring_id = rid where x.account_id = acct and x.id = tid;
  else
    rid := t.recurring_id;
    update public.recurring r set every = repeat_set.every, unit = repeat_set.unit, item = t.title, who = t.owner, active = true
     where r.account_id = acct and r.id = rid;
  end if;
  insert into public.repeat_rules (account_id, recurring_id, days, until) values (acct, rid, coalesce(repeat_set.days, '{}'), repeat_set.until)
  on conflict (account_id, recurring_id) do update set days = excluded.days, until = excluded.until;
  return rid;
end $$;

-- The next date after `base`. With weekdays picked, the next picked day, then
-- skip ahead `every` weeks (weeks run Sunday to Saturday). Never a past date.
create function private.next_repeat(base date, every int, unit text, days int[]) returns date
language plpgsql stable set search_path to '' as $$
declare d date := base; sunday date; n int := 0;
begin
  loop
    if unit = 'week' and cardinality(days) > 0 then
      sunday := d - extract(dow from d)::int;
      if exists (select 1 from unnest(days) x where x > extract(dow from d)::int) then
        d := sunday + (select min(x) from unnest(days) x where x > extract(dow from d)::int);
      else
        d := sunday + 7 * every + (select min(x) from unnest(days) x);
      end if;
    else
      n := n + 1;
      d := (base + (n * every || ' ' || unit)::interval)::date;
    end if;
    exit when d >= private.ny_today() or d > base + 36500;
  end loop;
  return d;
end $$;

-- Tick or untick a task. For a repeating task the current app's own trigger
-- makes the next one; this then puts it on the right day and carries over who
-- can see it and its calendar.
create function public.task_tick(acct uuid, tid text, done boolean)
returns table (next_id text, next_due date)
language plpgsql security definer set search_path to '' as $$
declare t public.tasks; r public.recurring; rule public.repeat_rules; nxt public.tasks; d date; base date;
begin
  if not private.is_owner() or not private.can_see_task(acct, tid) then raise exception 'You can''t change this task.'; end if;
  select * into t from public.tasks x where x.account_id = acct and x.id = tid;
  if not found then raise exception 'No such task.'; end if;
  if (t.status = 'Done') = done then return; end if;

  if not done then
    update public.tasks x set status = 'To Do' where x.account_id = acct and x.id = tid;
    -- Undo also takes back the next one, if nobody has touched it yet.
    if t.recurring_id is not null then
      update public.tasks x set status = 'Archived'
       where x.account_id = acct and x.recurring_id = t.recurring_id and x.id <> tid and x.status = 'To Do'
         and x.created_at >= t.done_at;
    end if;
    return;
  end if;

  base := coalesce(t.due_date, private.ny_today());
  update public.tasks x set status = 'Done' where x.account_id = acct and x.id = tid;
  if t.recurring_id is null then return; end if;
  select * into r from public.recurring x where x.account_id = acct and x.id = t.recurring_id;
  if not found or not r.active then return; end if;
  select * into nxt from public.tasks x where x.account_id = acct and x.recurring_id = r.id and x.id <> tid
    and x.status = 'To Do' order by x.created_at desc, x.id desc limit 1;
  if not found then return; end if;
  select * into rule from public.repeat_rules x where x.account_id = acct and x.recurring_id = r.id;
  d := private.next_repeat(base, r.every, r.unit, coalesce(rule.days, '{}'));
  if rule.until is not null and d > rule.until then
    update public.tasks x set status = 'Archived' where x.account_id = acct and x.id = nxt.id;
    update public.recurring x set active = false where x.account_id = acct and x.id = r.id;
    return;
  end if;
  update public.tasks x set due_date = d, due_time = t.due_time, priority = t.priority, link = t.link, shopping = t.shopping
   where x.account_id = acct and x.id = nxt.id;
  update public.recurring x set next_due = d where x.account_id = acct and x.id = r.id;
  insert into public.task_shares (account_id, task_id, shared_with)
    select acct, nxt.id, s.shared_with from public.task_shares s where s.account_id = acct and s.task_id = tid on conflict do nothing;
  insert into public.calendar_items (account_id, task_id, calendar_key)
    select acct, nxt.id, c.calendar_key from public.calendar_items c
     where c.account_id = acct and c.task_id = tid and not c.removed on conflict do nothing;
  next_id := nxt.id; next_due := d;
  return next;
end $$;

-- ---------------------------------------------------------------- one shopping list for the house
create function public.house_shopping()
returns table (id bigint, account_id uuid, space text, item text, qty text, store text, task_id text, task_title text, bought boolean, bought_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path to '' as $$
  select s.id, s.account_id, s.space, s.item, s.qty, s.store, s.task_id, t.title, s.bought, s.bought_at, s.created_at
  from public.shopping_items s left join public.tasks t on t.account_id = s.account_id and t.id = s.task_id
  where (s.account_id = private.my_account()
         or (s.space = 'home' and private.in_house() and exists (select 1 from public.house h where h.account_id = s.account_id)))
    and (not s.bought or (s.bought_at at time zone 'America/New_York')::date = private.ny_today());
$$;

create function private.house_item(iid bigint) returns boolean
language sql stable security definer set search_path to '' as $$
  select private.is_owner() and exists (select 1 from public.shopping_items s where s.id = iid
    and (s.account_id = private.my_account()
         or (s.space = 'home' and private.in_house() and exists (select 1 from public.house h where h.account_id = s.account_id))));
$$;

create function public.house_shopping_tick(iid bigint, got boolean) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if not private.house_item(iid) then raise exception 'That item isn''t on your list.'; end if;
  update public.shopping_items set bought = got where id = iid;
end $$;

create function public.house_shopping_remove(iid bigint) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if not private.house_item(iid) then raise exception 'That item isn''t on your list.'; end if;
  delete from public.shopping_items where id = iid and task_id is null;
end $$;

-- ---------------------------------------------------------------- Google setup (admin only)
create function public.google_calendars_get()
returns table (key text, google_id text, synced_at timestamptz, error text)
language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.is_admin() then return; end if;
  return query select g.key, g.google_id, g.synced_at, g.error from private.google_calendars g;
end $$;

create function public.google_calendar_set(k text, gid text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if not private.is_admin() then raise exception 'Only the admin can set this up.'; end if;
  update private.google_calendars g set google_id = nullif(btrim(gid), ''), sync_token = null, error = null where g.key = k;
end $$;

-- For the sync function only (it uses the server's own key).
create function public.gcal_state() returns jsonb
language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(to_jsonb(g) || jsonb_build_object('access', c.access)), '[]')
  from private.google_calendars g join public.calendars c on c.key = g.key;
$$;
create function public.gcal_save(k text, token text, err text) returns void
language sql security definer set search_path to '' as $$
  update private.google_calendars set sync_token = token, error = err, synced_at = now() where key = k;
$$;

-- ---------------------------------------------------------------- who may call what
do $$
declare f text;
begin
  foreach f in array array[
    'public.accounts_list()', 'public.set_my_name(text)', 'public.task_viewers()',
    'public.task_visible_set(uuid,text,uuid,boolean)', 'public.task_calendar_set(uuid,text,text)',
    'public.repeat_set(uuid,text,int,text,int[],date)', 'public.task_tick(uuid,text,boolean)',
    'public.house_shopping()', 'public.house_shopping_tick(bigint,boolean)', 'public.house_shopping_remove(bigint)',
    'public.google_calendars_get()', 'public.google_calendar_set(text,text)',
    'public.gcal_state()', 'public.gcal_save(text,text,text)'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    if f like 'public.gcal\_%' then execute 'grant execute on function ' || f || ' to service_role';
    else execute 'grant execute on function ' || f || ' to authenticated'; end if;
  end loop;
end $$;
grant execute on function private.in_house(), private.can_see_task(uuid, text) to authenticated;
grant all on public.house, public.calendars, public.meals, public.meal_needs, public.calendar_items, public.repeat_rules to service_role;

-- Live updates for the new tables.
alter publication supabase_realtime add table public.meals, public.meal_needs, public.calendar_items;
