-- Supabase's API roles refuse an update with no where, so starting a sign-in failed.
create or replace function public.gcal_sign_in_start(h text) returns void
language sql security definer set search_path to '' as $$
  update private.google_sign_in set state_hash = h, state_until = now() + interval '10 minutes' where one;
$$;
create or replace function public.gcal_token_save(t text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  update private.google_sign_in set token = t, connected_at = case when t is not null then now() end where one;
  update private.google_calendars set sync_token = null, error = null where key is not null;
end $$;
