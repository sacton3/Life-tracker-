-- Ticking a shopping item finishes its task from an AFTER trigger, so the
-- task's own trigger can't touch the row that is still being updated.
create or replace function private.shopping_bought() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.bought and not old.bought then
    new.bought_at := now();
  elsif old.bought and not new.bought then
    new.bought_at := null;
  end if;
  return new;
end $$;

create or replace function private.shopping_task_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.task_id is null or new.bought = old.bought then
    return null;
  end if;
  if new.bought then
    update public.tasks set status = 'Done' where id = new.task_id and status <> 'Done';
  else
    update public.tasks set status = 'To Do' where id = new.task_id and status = 'Done';
  end if;
  return null;
end $$;

create trigger shopping_task_sync after update of bought on public.shopping_items
  for each row execute function private.shopping_task_sync();

revoke all on function private.shopping_task_sync() from public, anon;

-- One permissive SELECT policy per table (performance advisor).
drop policy "owner manages members" on public.members;
create policy "owner inserts members" on public.members for insert to authenticated with check ((select private.is_owner()));
create policy "owner updates members" on public.members for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "owner deletes members" on public.members for delete to authenticated using ((select private.is_owner()));

drop policy "owner writes settings" on public.settings;
create policy "owner inserts settings" on public.settings for insert to authenticated with check ((select private.is_owner()));
create policy "owner updates settings" on public.settings for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));
create policy "owner deletes settings" on public.settings for delete to authenticated using ((select private.is_owner()));
