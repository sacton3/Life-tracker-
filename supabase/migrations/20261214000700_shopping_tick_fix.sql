-- Ticking a shopping item failed with "tuple to be updated was already modified
-- by an operation triggered by the current command": the BEFORE trigger on
-- shopping_items updated the linked task, whose own trigger then updated the
-- same shopping row while it was still being updated.
-- Now the BEFORE trigger only stamps bought_at, and the AFTER trigger (scoped
-- to the item's own account) closes or reopens the linked task.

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
    update public.tasks set status = 'Done'
     where account_id = new.account_id and id = new.task_id and status <> 'Done';
  else
    update public.tasks set status = 'To Do'
     where account_id = new.account_id and id = new.task_id and status = 'Done';
  end if;
  return null;
end $$;
