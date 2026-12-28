-- Google Calendar by signing in with Google, in place of a robot account's key.
-- Additive only. The sign-in is kept in the private schema, which the app can't
-- reach, and is locked with the client secret before it gets here.
create table private.google_sign_in (
  one boolean primary key default true check (one),
  token text,
  connected_at timestamptz,
  state_hash text,
  state_until timestamptz
);
revoke all on private.google_sign_in from public, anon, authenticated;
insert into private.google_sign_in default values;

-- A sign-in someone started: works once, for ten minutes.
create function public.gcal_sign_in_start(h text) returns void
language sql security definer set search_path to '' as $$
  update private.google_sign_in set state_hash = h, state_until = now() + interval '10 minutes';
$$;
create function public.gcal_sign_in_use(h text) returns boolean
language plpgsql security definer set search_path to '' as $$
begin
  update private.google_sign_in set state_hash = null, state_until = null where state_hash = h and state_until > now();
  return found;
end $$;
create function public.gcal_token() returns text
language sql stable security definer set search_path to '' as $$
  select token from private.google_sign_in;
$$;
-- A new sign-in, or none. Either way the next sync reads each calendar from the start.
create function public.gcal_token_save(t text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  update private.google_sign_in set token = t, connected_at = case when t is not null then now() end;
  update private.google_calendars set sync_token = null, error = null where true;
end $$;
create function public.gcal_link(k text, gid text) returns void
language sql security definer set search_path to '' as $$
  update private.google_calendars set google_id = gid, sync_token = null, error = null where key = k;
$$;

-- Only the sync function, with the server's own key, may call these.
do $$
declare f text;
begin
  foreach f in array array['public.gcal_sign_in_start(text)', 'public.gcal_sign_in_use(text)', 'public.gcal_token()',
                           'public.gcal_token_save(text)', 'public.gcal_link(text,text)'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f || ' to service_role';
  end loop;
end $$;
