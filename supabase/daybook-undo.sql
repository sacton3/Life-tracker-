-- Takes out everything the daybook_additions migration put in. Tasks, projects, shopping and
-- sharing are not touched. Planned meals and calendar links are deleted.
drop table if exists public.calendar_items, public.meal_needs, public.meals, public.repeat_rules cascade;
drop table if exists private.google_calendars, private.google_sign_in cascade;
drop function if exists public.gcal_sign_in_start(text), public.gcal_sign_in_use(text), public.gcal_token(), public.gcal_token_save(text), public.gcal_link(text, text);
drop table if exists public.calendars, public.house cascade;
drop function if exists public.accounts_list(), public.set_my_name(text), public.task_viewers(),
  public.task_visible_set(uuid, text, uuid, boolean), public.task_calendar_set(uuid, text, text),
  public.repeat_set(uuid, text, int, text, int[], date), public.task_tick(uuid, text, boolean),
  public.house_shopping(), public.house_shopping_tick(bigint, boolean), public.house_shopping_remove(bigint),
  public.google_calendars_get(), public.google_calendar_set(text, text), public.gcal_state(), public.gcal_save(text, text, text);
drop function if exists private.in_house(), private.can_see_task(uuid, text), private.ny_today(), private.meal_before(),
  private.meal_after(), private.meal_gone(), private.need_have(), private.next_repeat(date, int, text, int[]), private.house_item(bigint);
