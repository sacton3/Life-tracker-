-- Task sharing (H-045). The task's owner shares one task with another account.
-- The other person sees the task and can update it (tick it off, change the due
-- date, add notes). Everything else in each account stays private.

create table public.task_shares (
  account_id uuid not null,            -- the account that owns the task
  task_id text not null,
  shared_with uuid not null,           -- the account it is shared with
  created_at timestamptz not null default now(),
  created_by text default private.actor(),
  primary key (account_id, task_id, shared_with),
  foreign key (account_id, task_id) references public.tasks (account_id, id) on delete cascade on update cascade,
  check (shared_with <> account_id)
);
create index task_shares_with on public.task_shares (shared_with);
alter table public.task_shares enable row level security;
grant select, insert, delete on public.task_shares to authenticated;

-- Is this task shared with the signed-in account?
create or replace function private.shared_with_me(acct uuid, tid text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.task_shares s
                 where s.account_id = acct and s.task_id = tid and s.shared_with = private.my_account());
$$;

create policy "owner manages shares" on public.task_shares for all
  using (account_id = (select private.my_account()) and (select private.is_owner()))
  with check (account_id = (select private.my_account()) and (select private.is_owner())
              and exists (select 1 from public.members m where m.account_id = shared_with and m.role = 'owner'));
create policy "recipient sees shares" on public.task_shares for select
  using (shared_with = (select private.my_account()));

create policy "shared with me" on public.tasks for select
  using (private.shared_with_me(account_id, id));
create policy "shared with me updates" on public.tasks for update
  using (private.shared_with_me(account_id, id))
  with check (private.shared_with_me(account_id, id));

-- Someone a task is shared with can't move it to another account, renumber it or
-- move it to a project they can't see.
create or replace function private.guard_shared_edit()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and new.account_id is distinct from private.my_account() then
    new.account_id := old.account_id;
    new.id := old.id;
    new.space := old.space;
    new.project_id := old.project_id;
    new.department := old.department;
  end if;
  return new;
end $$;
create trigger tasks_guard_shared before update on public.tasks
  for each row execute function private.guard_shared_edit();

-- People this account can share with: the other owner accounts in the app.
create or replace function public.share_targets()
returns table (account_id uuid, email text) language sql stable security definer set search_path = '' as $$
  select m.account_id, u.email::text
  from public.members m join auth.users u on u.id = m.user_id
  where m.role = 'owner' and m.account_id <> private.my_account()
    and (select private.is_owner())
  order by u.email;
$$;
revoke all on function public.share_targets() from public, anon;
grant execute on function public.share_targets() to authenticated;

alter publication supabase_realtime add table public.task_shares;

-- Applied right after (task_shares_created_by, guard_shared_edit_fix):
alter table public.task_shares alter column created_by set default (auth.jwt() ->> 'email');
create or replace function private.guard_shared_edit()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and old.account_id is distinct from private.my_account() then
    new.account_id := old.account_id;
    new.id := old.id;
    new.space := old.space;
    new.project_id := old.project_id;
    new.department := old.department;
  end if;
  return new;
end $$;
