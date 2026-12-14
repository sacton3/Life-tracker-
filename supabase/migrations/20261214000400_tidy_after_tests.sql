-- The two views were made after anon's access was removed, so remove it there too.
revoke all on public.project_summary, public.shopping_list from anon;

-- Tests used up ID numbers; start the counters fresh before the import.
select private.sync_id_sequences();
alter table public.recurring alter column id restart with 1;
alter table public.shopping_items alter column id restart with 1;
alter table public.history alter column id restart with 1;
