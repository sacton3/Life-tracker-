-- Separate accounts: every row belongs to one account (account_id). Each person who signs in
-- sees only their own account's Work and Home. Task and project numbers (T-001, H-001, P-001,
-- HP-01) count separately per account. An admin (Sam) can add and remove accounts from the app.

-- ---------- members ----------
-- Views depend on the keys below, so drop them first and recreate them at the end.
drop view public.project_summary;
drop view public.shopping_list;

alter table public.members add column account_id uuid references auth.users (id) on delete cascade;
alter table public.members add column is_admin boolean not null default false;
update public.members set account_id = user_id where account_id is null;
alter table public.members alter column account_id set not null;
-- The first owner (Sam) is the admin.
update public.members set is_admin = true
 where user_id = (select user_id from public.members where role = 'owner' order by created_at limit 1);

-- Whose data the signed-in person works in. A room-screen viewer can point at someone else's account.
create or replace function private.my_account() returns uuid
language sql stable security definer set search_path = '' as $$
  select m.account_id from public.members m where m.user_id = auth.uid();
$$;
create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select m.is_admin from public.members m where m.user_id = auth.uid()), false);
$$;
revoke all on function private.my_account(), private.is_admin() from public, anon;
grant execute on function private.my_account(), private.is_admin() to authenticated;

-- ---------- account_id on every table ----------
do $$
declare t text;
  first_owner uuid := (select user_id from public.members where is_admin order by created_at limit 1);
begin
  foreach t in array array['projects', 'recurring', 'tasks', 'project_updates', 'key_dates', 'inbox',
                           'attachments', 'canvases', 'shopping_items', 'settings', 'history'] loop
    execute format('alter table public.%I add column account_id uuid references auth.users (id) on delete cascade', t);
    execute format('update public.%I set account_id = %L where account_id is null', t, first_owner);
    execute format('alter table public.%I alter column account_id set not null', t);
    execute format('alter table public.%I alter column account_id set default private.my_account()', t);
    execute format('create index %I on public.%I (account_id)', t || '_account_idx', t);
  end loop;
end $$;

-- ---------- keys: ids are unique within an account ----------
-- Drop the old single-column foreign keys to projects, tasks and recurring.
do $$
declare r record;
begin
  for r in select c.conname, c.conrelid::regclass as tbl from pg_constraint c
           where c.contype = 'f' and c.confrelid in ('public.projects'::regclass, 'public.tasks'::regclass, 'public.recurring'::regclass) loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $$;

alter table public.projects drop constraint projects_pkey, add primary key (account_id, id);
alter table public.tasks drop constraint tasks_pkey, add primary key (account_id, id);
alter table public.settings drop constraint settings_pkey, add primary key (account_id, key);
alter table public.recurring add constraint recurring_account_id_id_key unique (account_id, id);

alter table public.recurring add foreign key (account_id, project_id) references public.projects (account_id, id) on delete set null (project_id);
alter table public.tasks add foreign key (account_id, project_id) references public.projects (account_id, id) on delete set null (project_id);
alter table public.tasks add foreign key (account_id, parent_id) references public.tasks (account_id, id) on delete set null (parent_id);
alter table public.tasks add foreign key (account_id, recurring_id) references public.recurring (account_id, id) on delete set null (recurring_id);
alter table public.project_updates add foreign key (account_id, project_id) references public.projects (account_id, id) on delete cascade;
alter table public.attachments add foreign key (account_id, task_id) references public.tasks (account_id, id) on delete cascade;
alter table public.attachments add foreign key (account_id, project_id) references public.projects (account_id, id) on delete cascade;
alter table public.canvases add foreign key (account_id, project_id) references public.projects (account_id, id) on delete cascade;
alter table public.shopping_items add foreign key (account_id, task_id) references public.tasks (account_id, id) on delete set null (task_id);

-- ---------- numbering per account ----------
create table private.id_counters (
  account_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('work_task', 'work_project', 'home_task', 'home_project')),
  last int not null default 0,
  primary key (account_id, kind)
);
revoke all on private.id_counters from public, anon, authenticated;

-- Counters continue after the highest number in use (and never below the old sheet's start).
create or replace function private.sync_id_counters(acct uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.id_counters (account_id, kind, last) values
    (acct, 'work_task', coalesce((select max(substr(id, 3)::int) from public.tasks where account_id = acct and id ~ '^T-\d+$'), 0)),
    (acct, 'work_project', coalesce((select max(substr(id, 3)::int) from public.projects where account_id = acct and id ~ '^P-\d+$'), 0)),
    (acct, 'home_task', coalesce((select max(substr(id, 3)::int) from public.tasks where account_id = acct and id ~ '^H-\d+$'), 0)),
    (acct, 'home_project', coalesce((select max(substr(id, 4)::int) from public.projects where account_id = acct and id ~ '^HP-\d+$'), 0))
  on conflict (account_id, kind) do update set last = greatest(private.id_counters.last, excluded.last);
end $$;

-- Keep Sam's numbering exactly where the old sequences were.
insert into private.id_counters (account_id, kind, last)
select m.account_id, k.kind, k.last from public.members m,
  (values ('work_task', (select last_value from public.work_task_seq)),
          ('work_project', (select last_value from public.work_project_seq)),
          ('home_task', (select case when is_called then last_value else last_value - 1 end from public.home_task_seq)),
          ('home_project', (select case when is_called then last_value else last_value - 1 end from public.home_project_seq))) as k(kind, last)
where m.is_admin;
select private.sync_id_counters(account_id) from public.members where is_admin;

create or replace function private.next_number(acct uuid, k text) returns int
language sql security definer set search_path = '' as $$
  insert into private.id_counters as c (account_id, kind, last) values (acct, k, 1)
  on conflict (account_id, kind) do update set last = c.last + 1
  returning last;
$$;

create or replace function private.assign_task_id() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.account_id is null then raise exception 'account_id is required'; end if;
  if new.id is null or new.id = '' then
    if new.space = 'work' then
      new.id := 'T-' || lpad(private.next_number(new.account_id, 'work_task')::text, 3, '0');
    else
      new.id := 'H-' || lpad(private.next_number(new.account_id, 'home_task')::text, 3, '0');
    end if;
  end if;
  return new;
end $$;

create or replace function private.assign_project_id() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.account_id is null then raise exception 'account_id is required'; end if;
  if new.id is null or new.id = '' then
    if new.space = 'work' then
      new.id := 'P-' || lpad(private.next_number(new.account_id, 'work_project')::text, 3, '0');
    else
      new.id := 'HP-' || lpad(private.next_number(new.account_id, 'home_project')::text, 2, '0');
    end if;
  end if;
  return new;
end $$;

drop function if exists private.sync_id_sequences();
drop sequence public.work_task_seq, public.work_project_seq, public.home_task_seq, public.home_project_seq;

-- ---------- triggers that touch other rows stay inside the account ----------
create or replace function private.write_history() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  o jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  n jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  rid text := coalesce(n ->> 'id', o ->> 'id');
  acct uuid := coalesce(n ->> 'account_id', o ->> 'account_id')::uuid;
  who text := private.actor();
  k text;
begin
  if tg_op = 'INSERT' then
    insert into public.history (account_id, table_name, record_id, action, new_value, actor)
    values (acct, tg_table_name, rid, 'insert', coalesce(n ->> 'title', n ->> 'name', n ->> 'item', n ->> 'what'), who);
  elsif tg_op = 'DELETE' then
    -- When a whole account is removed its history goes with it, so skip rows for a vanishing account.
    if exists (select 1 from auth.users u where u.id = acct) then
      insert into public.history (account_id, table_name, record_id, action, old_value, actor)
      values (acct, tg_table_name, rid, 'delete', o::text, who);
    end if;
  else
    for k in select jsonb_object_keys(n) loop
      if k not in ('updated_at', 'updated_by', 'fts', 'done_at') and (o -> k) is distinct from (n -> k) then
        insert into public.history (account_id, table_name, record_id, action, field, old_value, new_value, actor)
        values (acct, tg_table_name, rid, 'update', k, o ->> k, n ->> k, who);
      end if;
    end loop;
  end if;
  return null;
end $$;

create or replace function private.shopping_item_from_title(t text, acct uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  words text[] := coalesce((select array(select jsonb_array_elements_text(s.value)) from public.settings s
                            where s.key = 'shopping_words' and s.account_id = acct),
                           array['buy', 'get', 'pick up', 'order', 'grab']);
  w text;
  rest text;
begin
  foreach w in array words loop
    if lower(t) like lower(w) || ' %' then
      rest := btrim(substr(t, length(w) + 2));
      if rest ~* '^[A-Z][a-z]+''s ' or rest ~* '^(back|with|ready|started|done|approval)\b' then
        return null;
      end if;
      return upper(left(rest, 1)) || substr(rest, 2);
    end if;
  end loop;
  return null;
end $$;

create or replace function private.task_shopping_link() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  it text;
begin
  if new.status = 'Done' and tg_op = 'UPDATE' and old.status <> 'Done' then
    update public.shopping_items set bought = true where account_id = new.account_id and task_id = new.id and not bought;
    return null;
  end if;
  if new.shopping is false or new.status in ('Done', 'Archived') then
    return null;
  end if;
  it := private.shopping_item_from_title(new.title, new.account_id);
  if it is null and new.shopping is true then
    it := new.title;
  end if;
  if it is null then
    return null;
  end if;
  if exists (select 1 from public.shopping_items s where s.account_id = new.account_id and s.task_id = new.id and not s.bought) then
    update public.shopping_items set item = it
     where account_id = new.account_id and task_id = new.id and not bought and item is distinct from it;
  elsif tg_op = 'INSERT' or old.title is distinct from new.title or old.shopping is distinct from new.shopping then
    insert into public.shopping_items (account_id, space, item, task_id, added_by)
    values (new.account_id, new.space, it, new.id, private.actor());
  end if;
  return null;
end $$;
drop function if exists private.shopping_item_from_title(text);

create or replace function private.shopping_bought() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.bought and not old.bought then
    new.bought_at := now();
    if new.task_id is not null then
      update public.tasks set status = 'Done' where account_id = new.account_id and id = new.task_id and status <> 'Done';
    end if;
  elsif old.bought and not new.bought then
    new.bought_at := null;
    if new.task_id is not null then
      update public.tasks set status = 'To Do' where account_id = new.account_id and id = new.task_id and status = 'Done';
    end if;
  end if;
  return new;
end $$;

create or replace function private.recur_next() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.recurring;
  base date;
  nxt date;
begin
  if new.recurring_id is null or new.status <> 'Done' or old.status = 'Done' then
    return null;
  end if;
  select * into r from public.recurring where account_id = new.account_id and id = new.recurring_id;
  if not found or not r.active then
    return null;
  end if;
  base := coalesce(new.due_date, current_date);
  nxt := (base + (r.every || ' ' || r.unit)::interval)::date;
  update public.recurring set last_done = current_date, next_due = nxt where id = r.id;
  insert into public.tasks (account_id, space, department, project_id, title, owner, due_date, recurring_id, show_on_screen, notes)
  values (new.account_id, new.space, new.department, new.project_id, new.title, new.owner, nxt, r.id, new.show_on_screen, new.notes);
  return null;
end $$;

-- ---------- row level security: your own account only ----------
do $$
declare t text; r record;
begin
  foreach t in array array['projects', 'tasks', 'recurring', 'project_updates', 'key_dates', 'inbox',
                           'attachments', 'canvases', 'shopping_items', 'settings', 'history', 'members'] loop
    for r in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', r.policyname, t);
    end loop;
  end loop;
  foreach t in array array['projects', 'tasks', 'recurring', 'project_updates', 'key_dates', 'inbox',
                           'attachments', 'canvases', 'shopping_items'] loop
    execute format('create policy "own account, by space" on public.%I for select to authenticated using (account_id = (select private.my_account()) and private.can_view(space))', t);
    execute format('create policy "owner inserts" on public.%I for insert to authenticated with check (account_id = (select private.my_account()) and (select private.is_owner()))', t);
    execute format('create policy "owner updates" on public.%I for update to authenticated using (account_id = (select private.my_account()) and (select private.is_owner())) with check (account_id = (select private.my_account()) and (select private.is_owner()))', t);
    execute format('create policy "owner deletes" on public.%I for delete to authenticated using (account_id = (select private.my_account()) and (select private.is_owner()))', t);
  end loop;
end $$;

create policy "own account reads settings" on public.settings for select to authenticated
  using (account_id = (select private.my_account()));
create policy "owner writes settings" on public.settings for all to authenticated
  using (account_id = (select private.my_account()) and (select private.is_owner()))
  with check (account_id = (select private.my_account()) and (select private.is_owner()));

create policy "owner reads history" on public.history for select to authenticated
  using (account_id = (select private.my_account()) and (select private.is_owner()));

-- Members are managed by the admin page (server side). People can read their own row; the admin reads all.
create policy "members see own row" on public.members for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

-- ---------- views ----------
create view public.project_summary with (security_invoker = true) as
select p.*,
       count(t.id) filter (where t.status <> 'Archived') as total,
       count(t.id) filter (where t.status = 'Done') as done,
       count(t.id) filter (where t.status = 'In Progress') as started,
       count(t.id) filter (where t.status = 'Blocked') as blocked,
       count(t.id) filter (where t.status not in ('Done', 'Archived') and t.due_date < (now() at time zone 'America/New_York')::date) as overdue,
       greatest(p.updated_at, max(t.updated_at)) as last_activity,
       case
         when nullif(p.status_override, '') is not null then p.status_override
         when p.approval = 'Pending' then 'Not Approved'
         when count(t.id) filter (where t.status <> 'Archived') > 0
              and count(t.id) filter (where t.status = 'Done') = count(t.id) filter (where t.status <> 'Archived') then 'Complete'
         when count(t.id) filter (where t.status = 'Blocked') > 0
              or count(t.id) filter (where t.status not in ('Done', 'Archived') and t.due_date < (now() at time zone 'America/New_York')::date) > 0
              or p.target_end < (now() at time zone 'America/New_York')::date then 'Off Task'
         when count(t.id) filter (where t.status in ('In Progress', 'Done')) = 0 then 'Not Started'
         else 'On Task'
       end as computed_status
from public.projects p
left join public.tasks t on t.account_id = p.account_id and t.project_id = p.id
group by p.account_id, p.id;

create view public.shopping_list with (security_invoker = true) as
select s.*, t.title as task_title
from public.shopping_items s
left join public.tasks t on t.account_id = s.account_id and t.id = s.task_id
where not s.bought
   or (s.bought_at at time zone 'America/New_York')::date = (now() at time zone 'America/New_York')::date;

grant select on public.project_summary, public.shopping_list to authenticated;
revoke all on public.project_summary, public.shopping_list from anon;

-- ---------- photo and voice storage: files live under a folder named for the account ----------
drop policy if exists "owner uploads attachments" on storage.objects;
drop policy if exists "members read attachments" on storage.objects;
drop policy if exists "owner deletes attachments" on storage.objects;
create policy "owner uploads attachments" on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select private.my_account())::text and (select private.is_owner()));
create policy "members read attachments" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select private.my_account())::text);
create policy "owner deletes attachments" on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select private.my_account())::text and (select private.is_owner()));

-- ---------- every new sign-in account gets its own empty Work and Home ----------
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.members (user_id, account_id, role, spaces, label)
  values (new.id, new.id, 'owner', '{home,work}', split_part(coalesce(new.email, ''), '@', 1))
  on conflict (user_id) do nothing;
  insert into public.settings (account_id, key, value) values
    (new.id, 'shopping_words', '["buy", "get", "pick up", "order", "grab"]'),
    (new.id, 'daily_note', '""'),
    (new.id, 'room', '{"spaces": ["home"]}')
  on conflict do nothing;
  return new;
end $$;
revoke all on function private.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

revoke all on all functions in schema private from public, anon;
grant execute on function private.is_owner(), private.can_view(text), private.my_account(), private.is_admin() to authenticated;
