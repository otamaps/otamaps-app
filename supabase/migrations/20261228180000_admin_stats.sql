-- How many use the app, for the admins' screen in it. Totals only: no names,
-- and nothing that tells who was here when.
create or replace function public.get_admin_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with today as (
    select (now() at time zone 'Europe/Helsinki')::date as day
  ),
  -- The app renews its sign-in when it is opened, once an hour at most, and
  -- the sign-in service writes that down. So the past is known as well.
  active as (
    select distinct
      (entries.created_at at time zone 'Europe/Helsinki')::date as day,
      entries.payload ->> 'actor_id' as user_id
    from auth.audit_log_entries entries
    where entries.created_at >= now() - interval '31 days'
      and entries.payload ->> 'action' in ('token_refreshed', 'login', 'user_signedup')
  ),
  days as (
    select series.day::date as day, count(active.user_id)::integer as users
    from today
    cross join generate_series(today.day - 29, today.day, interval '1 day') as series(day)
    left join active on active.day = series.day::date
    group by series.day
  )
  select jsonb_build_object(
    'days', (select jsonb_agg(jsonb_build_object('day', day, 'users', users) order by day) from days),
    'activeWeek', (select count(distinct user_id) from active, today where active.day > today.day - 7),
    'activeMonth', (select count(distinct user_id) from active, today where active.day > today.day - 30),
    'accounts', (select count(*) from auth.users),
    'newAccountsMonth', (select count(*) from auth.users where created_at >= now() - interval '30 days'),
    'messageNotifications', (select count(*) from public.wilma_message_watches),
    'pushPhones', (select count(*) from public.push_devices),
    'locationSharing', (select count(*) from public.user_preferences where friend_location_enabled),
    'backgroundLocation', (select count(*) from public.user_preferences where background_tracking_enabled)
  )
  where auth.uid() is not null
    and private.is_admin();
$$;

revoke all on function public.get_admin_stats() from public, anon, authenticated;
grant execute on function public.get_admin_stats() to authenticated, service_role;
