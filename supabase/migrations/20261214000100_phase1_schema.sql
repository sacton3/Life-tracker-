-- Life Tracker, phase 1 schema: work and home tasks in one database.
-- Every record carries a space ('work' or 'home'). Every change is written to history.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

-- ---------- members and access ----------
create table public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'viewer' check (role in ('owner', 'viewer')),
  spaces text[] not null default '{home}',
  label text,
  created_at timestamptz not null default now()
);
alter table public.members enable row level security;

create or replace function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m where m.user_id = auth.uid() and m.role = 'owner');
$$;

create or replace function private.can_view(sp text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m
                 where m.user_id = auth.uid() and (m.role = 'owner' or sp = any (m.spaces)));
$$;

create or replace function private.actor() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(current_setting('app.actor', true), ''),
                  (select u.email from auth.users u where u.id = auth.uid()),
                  'system');
$$;
revoke all on all functions in schema private from public, anon;
grant execute on function private.is_owner(), private.can_view(text) to authenticated;

create policy "members see own row" on public.members for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_owner()));
create policy "owner manages members" on public.members for all to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));

-- ---------- ID numbers ----------
create sequence public.work_task_seq start 131;     -- T-131 is next as of Dec 13
create sequence public.work_project_seq start 25;   -- P-025
create sequence public.home_task_seq start 1;       -- H-001
create sequence public.home_project_seq start 1;    -- HP-01

-- ---------- projects ----------
create table public.projects (
  id text primary key,
  space text not null check (space in ('work', 'home')),
  department text check (department in ('RMA', 'R&D')),
  name text not null,
  status_override text,
  approval text,
  owner text,
  start_date date,
  target_end date,
  summary text,
  link text,
  show_on_screen boolean not null default false,
  archived boolean not null default false,
  sort int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text
);

-- ---------- recurring ----------
create table public.recurring (
  id bigint generated always as identity primary key,
  space text not null check (space in ('work', 'home')),
  item text not null,
  every int not null default 1 check (every > 0),
  unit text not null default 'week' check (unit in ('day', 'week', 'month', 'year')),
  last_done date,
  next_due date,
  who text,
  project_id text references public.projects (id) on delete set null,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text
);

-- ---------- tasks ----------
create table public.tasks (
  id text primary key,
  space text not null check (space in ('work', 'home')),
  department text check (department in ('RMA', 'R&D')),
  project_id text references public.projects (id) on delete set null,
  parent_id text references public.tasks (id) on delete set null,
  title text not null,
  status text not null default 'To Do' check (status in ('To Do', 'In Progress', 'Blocked', 'Done', 'Archived')),
  priority text check (priority in ('low', 'medium', 'high')),
  owner text,
  due_date date,
  due_time time,
  show_on_screen boolean not null default false,
  shopping boolean,               -- null = detect from title, false = never, true = always
  recurring_id bigint references public.recurring (id) on delete set null,
  link text,
  notes text,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text,
  fts tsvector generated always as (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(notes, ''))) stored
);
create index tasks_fts_idx on public.tasks using gin (fts);
create index tasks_space_status_idx on public.tasks (space, status);
create index tasks_project_idx on public.tasks (project_id);
create index tasks_parent_idx on public.tasks (parent_id);
create index tasks_recurring_idx on public.tasks (recurring_id);
create index tasks_due_idx on public.tasks (due_date);
create index recurring_project_idx on public.recurring (project_id);

-- ---------- the rest ----------
create table public.project_updates (
  id bigint generated always as identity primary key,
  project_id text not null references public.projects (id) on delete cascade,
  space text not null check (space in ('work', 'home')),
  status text,
  body text not null,
  author text,
  created_at timestamptz not null default now()
);
create index project_updates_project_idx on public.project_updates (project_id);

create table public.key_dates (
  id bigint generated always as identity primary key,
  space text not null default 'home' check (space in ('work', 'home')),
  date date not null,
  what text not null,
  who_for text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text
);

create table public.inbox (
  id bigint generated always as identity primary key,
  space text check (space in ('work', 'home')),
  kind text not null default 'text' check (kind in ('text', 'voice', 'photo', 'link')),
  body text not null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.attachments (
  id bigint generated always as identity primary key,
  space text not null check (space in ('work', 'home')),
  task_id text references public.tasks (id) on delete cascade,
  project_id text references public.projects (id) on delete cascade,
  kind text not null check (kind in ('photo', 'voice', 'file')),
  path text not null,
  transcript text,
  length_sec int,
  taken_at timestamptz,
  created_at timestamptz not null default now()
);
create index attachments_task_idx on public.attachments (task_id);
create index attachments_project_idx on public.attachments (project_id);

create table public.canvases (
  id bigint generated always as identity primary key,
  space text not null check (space in ('work', 'home')),
  project_id text references public.projects (id) on delete cascade,
  kind text not null default 'map' check (kind in ('map', 'sketch')),
  title text,
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
create index canvases_project_idx on public.canvases (project_id);

create table public.shopping_items (
  id bigint generated always as identity primary key,
  space text not null default 'home' check (space in ('work', 'home')),
  item text not null,
  qty text,
  store text,
  task_id text references public.tasks (id) on delete set null,
  bought boolean not null default false,
  bought_at timestamptz,
  added_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text
);
create index shopping_items_task_idx on public.shopping_items (task_id);

create table public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.history (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  table_name text not null,
  record_id text not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  field text,
  old_value text,
  new_value text,
  actor text
);
create index history_record_idx on public.history (table_name, record_id, at desc);

-- ---------- triggers ----------
create or replace function private.assign_task_id() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.id is null or new.id = '' then
    if new.space = 'work' then
      new.id := 'T-' || lpad(nextval('public.work_task_seq')::text, 3, '0');
    else
      new.id := 'H-' || lpad(nextval('public.home_task_seq')::text, 3, '0');
    end if;
  end if;
  return new;
end $$;

create or replace function private.assign_project_id() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.id is null or new.id = '' then
    if new.space = 'work' then
      new.id := 'P-' || lpad(nextval('public.work_project_seq')::text, 3, '0');
    else
      new.id := 'HP-' || lpad(nextval('public.home_project_seq')::text, 2, '0');
    end if;
  end if;
  return new;
end $$;

create or replace function private.touch() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  new.updated_by := private.actor();
  return new;
end $$;

create or replace function private.task_status_dates() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'Done' and (tg_op = 'INSERT' or old.status is distinct from 'Done') then
    new.done_at := now();
  elsif new.status <> 'Done' then
    new.done_at := null;
  end if;
  return new;
end $$;

create or replace function private.write_history() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  o jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  n jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  rid text := coalesce(n ->> 'id', o ->> 'id');
  who text := private.actor();
  k text;
begin
  if tg_op = 'INSERT' then
    insert into public.history (table_name, record_id, action, new_value, actor)
    values (tg_table_name, rid, 'insert', coalesce(n ->> 'title', n ->> 'name', n ->> 'item', n ->> 'what'), who);
  elsif tg_op = 'DELETE' then
    insert into public.history (table_name, record_id, action, old_value, actor)
    values (tg_table_name, rid, 'delete', o::text, who);
  else
    for k in select jsonb_object_keys(n) loop
      if k not in ('updated_at', 'updated_by', 'fts', 'done_at') and (o -> k) is distinct from (n -> k) then
        insert into public.history (table_name, record_id, action, field, old_value, new_value, actor)
        values (tg_table_name, rid, 'update', k, o ->> k, n ->> k, who);
      end if;
    end loop;
  end if;
  return null;
end $$;

-- Shopping: a task whose title starts with a buy word puts its item on the list.
create or replace function private.shopping_item_from_title(t text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  words text[] := coalesce((select array(select jsonb_array_elements_text(s.value)) from public.settings s where s.key = 'shopping_words'),
                           array['buy', 'get', 'pick up', 'order', 'grab']);
  w text;
  rest text;
begin
  foreach w in array words loop
    if lower(t) like lower(w) || ' %' then
      rest := btrim(substr(t, length(w) + 2));
      -- "Get Jake's OK" style titles are not shopping: skip a possessive or a name-like second word followed by "about"/"to"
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
    update public.shopping_items set bought = true where task_id = new.id and not bought;
    return null;
  end if;
  if new.shopping is false or new.status in ('Done', 'Archived') then
    return null;
  end if;
  it := private.shopping_item_from_title(new.title);
  if it is null and new.shopping is true then
    it := new.title;
  end if;
  if it is null then
    return null;
  end if;
  if exists (select 1 from public.shopping_items s where s.task_id = new.id and not s.bought) then
    update public.shopping_items set item = it where task_id = new.id and not bought and item is distinct from it;
  elsif tg_op = 'INSERT' or old.title is distinct from new.title or old.shopping is distinct from new.shopping then
    insert into public.shopping_items (space, item, task_id, added_by) values (new.space, it, new.id, private.actor());
  end if;
  return null;
end $$;

-- Ticking an item off finishes its task; unticking reopens it.
create or replace function private.shopping_bought() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.bought and not old.bought then
    new.bought_at := now();
    if new.task_id is not null then
      update public.tasks set status = 'Done' where id = new.task_id and status <> 'Done';
    end if;
  elsif old.bought and not new.bought then
    new.bought_at := null;
    if new.task_id is not null then
      update public.tasks set status = 'To Do' where id = new.task_id and status = 'Done';
    end if;
  end if;
  return new;
end $$;

-- Recurring: finishing a recurring task creates the next one.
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
  select * into r from public.recurring where id = new.recurring_id;
  if not found or not r.active then
    return null;
  end if;
  base := coalesce(new.due_date, current_date);
  nxt := (base + (r.every || ' ' || r.unit)::interval)::date;
  update public.recurring set last_done = current_date, next_due = nxt where id = r.id;
  insert into public.tasks (space, department, project_id, title, owner, due_date, recurring_id, show_on_screen, notes)
  values (new.space, new.department, new.project_id, new.title, new.owner, nxt, r.id, new.show_on_screen, new.notes);
  return null;
end $$;

create trigger tasks_id before insert on public.tasks for each row execute function private.assign_task_id();
create trigger projects_id before insert on public.projects for each row execute function private.assign_project_id();
create trigger tasks_status_dates before insert or update of status on public.tasks for each row execute function private.task_status_dates();
create trigger shopping_bought before update of bought on public.shopping_items for each row execute function private.shopping_bought();

create trigger tasks_touch before insert or update on public.tasks for each row execute function private.touch();
create trigger projects_touch before insert or update on public.projects for each row execute function private.touch();
create trigger recurring_touch before insert or update on public.recurring for each row execute function private.touch();
create trigger key_dates_touch before insert or update on public.key_dates for each row execute function private.touch();
create trigger shopping_touch before insert or update on public.shopping_items for each row execute function private.touch();

create trigger tasks_history after insert or update or delete on public.tasks for each row execute function private.write_history();
create trigger projects_history after insert or update or delete on public.projects for each row execute function private.write_history();
create trigger recurring_history after insert or update or delete on public.recurring for each row execute function private.write_history();
create trigger key_dates_history after insert or update or delete on public.key_dates for each row execute function private.write_history();
create trigger shopping_history after insert or update or delete on public.shopping_items for each row execute function private.write_history();

create trigger tasks_shopping after insert or update of title, shopping, status on public.tasks for each row execute function private.task_shopping_link();
create trigger tasks_recur after update of status on public.tasks for each row execute function private.recur_next();

-- ---------- row level security ----------
do $$
declare t text;
begin
  foreach t in array array['projects', 'tasks', 'recurring', 'project_updates', 'key_dates', 'inbox',
                           'attachments', 'canvases', 'shopping_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "view by space" on public.%I for select to authenticated using (private.can_view(space))', t);
    execute format('create policy "owner inserts" on public.%I for insert to authenticated with check ((select private.is_owner()))', t);
    execute format('create policy "owner updates" on public.%I for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()))', t);
    execute format('create policy "owner deletes" on public.%I for delete to authenticated using ((select private.is_owner()))', t);
  end loop;
end $$;

alter table public.settings enable row level security;
create policy "members read settings" on public.settings for select to authenticated
  using (exists (select 1 from public.members m where m.user_id = (select auth.uid())));
create policy "owner writes settings" on public.settings for all to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));

alter table public.history enable row level security;
create policy "owner reads history" on public.history for select to authenticated using ((select private.is_owner()));

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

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
         when count(t.id) filter (where t.status <> 'Archived') > 0
              and count(t.id) filter (where t.status = 'Done') = count(t.id) filter (where t.status <> 'Archived') then 'Complete'
         when count(t.id) filter (where t.status = 'Blocked') > 0
              or count(t.id) filter (where t.status not in ('Done', 'Archived') and t.due_date < (now() at time zone 'America/New_York')::date) > 0
              or p.target_end < (now() at time zone 'America/New_York')::date then 'Off Task'
         when count(t.id) filter (where t.status in ('In Progress', 'Done')) = 0 then 'Not Started'
         else 'On Task'
       end as computed_status
from public.projects p
left join public.tasks t on t.project_id = p.id
group by p.id;

-- Bought items drop off the list at midnight (Eastern).
create view public.shopping_list with (security_invoker = true) as
select s.*, t.title as task_title
from public.shopping_items s
left join public.tasks t on t.id = s.task_id
where not s.bought
   or (s.bought_at at time zone 'America/New_York')::date = (now() at time zone 'America/New_York')::date;

grant select on public.project_summary, public.shopping_list to authenticated;

-- ---------- search ----------
create or replace function public.search_everything(q text)
returns table (kind text, id text, space text, title text, snippet text)
language sql stable security invoker set search_path = '' as $$
  select 'task', t.id, t.space, t.title, left(coalesce(t.notes, ''), 160)
  from public.tasks t
  where t.fts @@ websearch_to_tsquery('english', q) or t.id ilike q
  union all
  select 'project', p.id, p.space, p.name, left(coalesce(p.summary, ''), 160)
  from public.projects p where p.name ilike '%' || q || '%' or p.id ilike q
  union all
  select 'update', u.project_id, u.space, u.body, ''
  from public.project_updates u where u.body ilike '%' || q || '%'
  union all
  select 'shopping', s.id::text, s.space, s.item, ''
  from public.shopping_items s where s.item ilike '%' || q || '%'
  limit 100;
$$;
revoke execute on function public.search_everything(text) from anon, public;
grant execute on function public.search_everything(text) to authenticated;

-- After importing the sheets, call this so new IDs continue after the highest imported one.
create or replace function private.sync_id_sequences() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform setval('public.work_task_seq', greatest(130, coalesce((select max(substr(id, 3)::int) from public.tasks where id ~ '^T-\d+$'), 0)));
  perform setval('public.work_project_seq', greatest(24, coalesce((select max(substr(id, 3)::int) from public.projects where id ~ '^P-\d+$'), 0)));
  perform setval('public.home_task_seq', greatest(1, coalesce((select max(substr(id, 3)::int) from public.tasks where id ~ '^H-\d+$'), 0)), (select count(*) > 0 from public.tasks where id ~ '^H-\d+$'));
  perform setval('public.home_project_seq', greatest(1, coalesce((select max(substr(id, 4)::int) from public.projects where id ~ '^HP-\d+$'), 0)), (select count(*) > 0 from public.projects where id ~ '^HP-\d+$'));
end $$;

revoke all on all functions in schema private from public, anon;
grant execute on function private.is_owner(), private.can_view(text) to authenticated;

-- ---------- live sync ----------
alter publication supabase_realtime add table public.tasks, public.projects, public.shopping_items,
  public.project_updates, public.inbox, public.settings, public.recurring, public.key_dates;

-- ---------- defaults ----------
insert into public.settings (key, value) values
  ('shopping_words', '["buy", "get", "pick up", "order", "grab"]'),
  ('daily_note', '""'),
  ('room', '{"spaces": ["home"]}');

-- ---------- photo and voice storage (private) ----------
insert into storage.buckets (id, name, public) values ('attachments', 'attachments', false)
on conflict (id) do nothing;
create policy "owner uploads attachments" on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and (select private.is_owner()));
create policy "members read attachments" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and (select private.is_owner()));
create policy "owner deletes attachments" on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and (select private.is_owner()));
