-- Postgres regex uses \y (not \b) for a word boundary. Also skip common
-- non-shopping phrases like "get back to", "get in touch", "order it".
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
      if rest ~ '^[A-Z][a-z]+''s ' or
         rest ~* '^(back|with|to|in|on|out|up|it|him|her|them|rid|ready|started|done|approval|feedback|paid|together|going|home|a hold|in touch)\y' then
        return null;
      end if;
      return upper(left(rest, 1)) || substr(rest, 2);
    end if;
  end loop;
  return null;
end $$;
revoke all on function private.shopping_item_from_title(text) from public, anon;

-- Test runs used up a few ID numbers; start the counters fresh.
select private.sync_id_sequences();
alter table public.recurring alter column id restart with 1;
alter table public.shopping_items alter column id restart with 1;
alter table public.history alter column id restart with 1;
