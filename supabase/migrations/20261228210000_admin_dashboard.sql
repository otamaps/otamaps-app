-- Everything the web dashboard for admins shows, in one answer. Totals only:
-- no names, no addresses, and nothing that tells what one student did.
create or replace function public.get_admin_dashboard()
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
  -- the sign-in service writes that down.
  signs as materialized (
    select
      entries.payload ->> 'actor_id' as user_id,
      entries.payload ->> 'action' as action,
      entries.created_at at time zone 'Europe/Helsinki' as at
    from auth.audit_log_entries entries
    where entries.payload ->> 'action' in ('token_refreshed', 'login', 'user_signedup')
  ),
  user_days as materialized (
    select distinct user_id, at::date as day from signs
  ),
  accounts as materialized (
    select
      a.id::text as user_id,
      (a.created_at at time zone 'Europe/Helsinki')::date as created,
      case when u.class ~ '^[0-9]{2}[A-Za-z]' then upper(u.class) end as class
    from auth.users a
    left join public.users u on u.id = a.id
  ),
  last_seen as materialized (
    select user_id, min(day) as first_day, max(day) as last_day, count(*) as day_count
    from user_days group by user_id
  ),
  daily as (
    select day, count(*) as users from user_days group by day
  ),
  rolling as (
    select
      (d.day + n)::date as day,
      count(distinct d.user_id) filter (where n < 7) as week,
      count(distinct d.user_id) as month
    from user_days d
    cross join generate_series(0, 29) as n
    where d.day > (select day from today) - 395
    group by 1
  ),
  calendar as (
    select series::date as day
    from today, generate_series(today.day - 364, today.day, interval '1 day') as series
  ),
  recent as materialized (
    -- The newest sign-in of each account that was used in the last 30 days.
    select distinct on (user_id) user_id, user_agent
    from auth.sessions
    where coalesce(refreshed_at at time zone 'UTC', created_at) > now() - interval '30 days'
    order by user_id, coalesce(refreshed_at at time zone 'UTC', created_at) desc
  ),
  friends as materialized (
    select subject, object, created_at from public.relations where status = 'friends'
  ),
  friend_counts as (
    select user_id, count(*) as friends from (
      select subject as user_id from friends union all select object from friends
    ) sides group by user_id
  )
  select jsonb_build_object(
    'generatedAt', now(),
    'since', (select min(day) from user_days),
    'days', (
      select jsonb_agg(jsonb_build_object(
        'day', c.day,
        'users', coalesce(d.users, 0),
        'week', coalesce(r.week, 0),
        'month', coalesce(r.month, 0),
        'signups', coalesce(s.signups, 0)
      ) order by c.day)
      from calendar c
      left join daily d on d.day = c.day
      left join rolling r on r.day = c.day
      left join (select created, count(*) as signups from accounts group by created) s on s.created = c.day
    ),
    'months', (
      select jsonb_agg(jsonb_build_object('month', to_char(month, 'YYYY-MM'), 'users', users, 'new', new) order by month)
      from (
        select date_trunc('month', d.day) as month, count(distinct d.user_id) as users,
          count(distinct d.user_id) filter (where date_trunc('month', l.first_day) = date_trunc('month', d.day)) as new
        from user_days d join last_seen l using (user_id)
        group by 1
      ) m
    ),
    'hours', (
      select jsonb_agg(jsonb_build_object('weekday', weekday, 'hour', hour, 'opens', opens))
      from (
        select extract(isodow from at)::int as weekday, extract(hour from at)::int as hour,
          count(distinct (user_id, at::date)) as opens
        from signs, today where at::date > today.day - 28 group by 1, 2
      ) h
    ),
    'retention', (
      select jsonb_agg(jsonb_build_object('month', to_char(cohort, 'YYYY-MM'), 'size', size, 'active', active) order by cohort)
      from (
        select cohort, max(users) filter (where months = 0) as size,
          jsonb_object_agg(months, users) as active
        from (
          select date_trunc('month', l.first_day) as cohort,
            (extract(year from age(date_trunc('month', d.day), date_trunc('month', l.first_day))) * 12
              + extract(month from age(date_trunc('month', d.day), date_trunc('month', l.first_day))))::int as months,
            count(distinct d.user_id) as users
          from user_days d join last_seen l using (user_id)
          group by 1, 2
        ) cells
        where cohort > now() - interval '20 months'
        group by cohort
      ) cohorts
    ),
    'frequency', (
      select jsonb_build_object(
        '1', count(*) filter (where n = 1), '2–3', count(*) filter (where n between 2 and 3),
        '4–7', count(*) filter (where n between 4 and 7), '8–14', count(*) filter (where n between 8 and 14),
        '15+', count(*) filter (where n >= 15))
      from (select user_id, count(*) as n from user_days, today where user_days.day > today.day - 30 group by user_id) f
    ),
    'accounts', (
      select jsonb_build_object(
        'total', count(*),
        'new30', count(*) filter (where a.created > t.day - 30),
        'active90', count(*) filter (where l.last_day > t.day - 90),
        'idle180', count(*) filter (where l.last_day is null or l.last_day <= t.day - 180),
        'oneDayOnly', count(*) filter (where l.day_count = 1),
        'wilma', (select count(distinct user_id) from public.wilma_identities),
        'google', (select count(distinct user_id) from auth.identities where provider = 'google'),
        'onboarded', (select count(*) from public.user_preferences where onboarding_completed_at is not null),
        'admins', (select count(*) from public.users where role = 'admin'),
        'noProfile', (select count(*) from auth.users x where not exists (select 1 from public.users u where u.id = x.id)))
      from accounts a cross join today t left join last_seen l using (user_id)
    ),
    'classes', (
      select jsonb_agg(jsonb_build_object('class', class, 'accounts', accounts, 'active', active) order by class nulls last)
      from (
        -- A class of a few would point at one student, so those are "other".
        select case when size >= 5 then a.class end as class, count(*) as accounts,
          count(*) filter (where l.last_day > t.day - 30) as active
        from (select *, count(*) over (partition by class) as size from accounts) a
        cross join today t left join last_seen l using (user_id)
        group by 1
      ) c
    ),
    'apps', (
      select jsonb_build_object(
        'ios', count(*) filter (where user_agent ilike '%cfnetwork%'),
        'android', count(*) filter (where user_agent ilike 'okhttp%'),
        'other', count(*) filter (where user_agent is null or not (user_agent ilike '%cfnetwork%' or user_agent ilike 'okhttp%')),
        'iosBuilds', (
          select jsonb_object_agg(build, users) from (
            select substring(user_agent from '^[^/]+/([0-9.]+)') as build, count(*) as users
            from recent where user_agent ilike '%cfnetwork%' group by 1
          ) b where build is not null),
        'iosDarwin', (
          select jsonb_object_agg(darwin, users) from (
            select substring(user_agent from 'Darwin/([0-9]+)') as darwin, count(*) as users
            from recent where user_agent ilike '%cfnetwork%' group by 1
          ) o where darwin is not null))
      from recent
    ),
    'features', (
      select jsonb_build_object(
        'answered', count(*),
        'locationSharing', count(*) filter (where friend_location_enabled),
        'backgroundLocation', count(*) filter (where background_tracking_enabled),
        'scheduleSharing', count(*) filter (where schedule_sharing_enabled),
        'scheduleAhead', count(*) filter (where schedule_sharing_ahead),
        'crowdEstimates', count(*) filter (where anonymous_analytics_enabled))
      from public.user_preferences
    ),
    'consents', (
      select jsonb_agg(jsonb_build_object('month', month, 'purpose', purpose, 'on', yes, 'off', no) order by month)
      from (
        select to_char(created_at at time zone 'Europe/Helsinki', 'YYYY-MM') as month, purpose,
          count(*) filter (where granted) as yes, count(*) filter (where not granted) as no
        from public.user_consent_events group by 1, 2
      ) e
    ),
    'notifications', jsonb_build_object(
      'students', (select count(*) from public.wilma_message_watches),
      'ios', (select count(*) from public.push_devices where platform = 'ios'),
      'android', (select count(*) from public.push_devices where platform = 'android'),
      'passwords', (select count(*) from public.wilma_credentials where sealed_credentials is not null),
      'refused', (select count(*) from public.wilma_credentials where sealed_credentials is null)
    ),
    'friends', jsonb_build_object(
      'pairs', (select count(*) from friends),
      'users', (select count(*) from friend_counts),
      'average', (select round(avg(friends), 1) from friend_counts),
      'most', (select max(friends) from friend_counts),
      'pending', (select count(*) from public.relations where status = 'request'),
      'blocked', (select count(*) from public.relations where status = 'blocked'),
      'months', (
        select jsonb_object_agg(month, pairs) from (
          select to_char(created_at at time zone 'Europe/Helsinki', 'YYYY-MM') as month, count(*) as pairs
          from friends group by 1) f)
    ),
    'schedules', jsonb_build_object(
      'thisWeek', (select count(distinct user_id) from public.shared_weekly_schedules, today where week_start = date_trunc('week', today.day)::date),
      'ahead', (select count(distinct user_id) from public.shared_weekly_schedules, today where week_start > date_trunc('week', today.day)::date),
      'saved', (select count(*) from public.shared_weekly_schedules),
      'updated', (select max(updated_at) from public.shared_weekly_schedules)
    ),
    'locations', (
      select jsonb_build_object(
        'hour', count(*) filter (where updated_at > now() - interval '1 hour'),
        'day', count(*) filter (where updated_at > now() - interval '1 day'),
        'week', count(*) filter (where updated_at > now() - interval '7 days'),
        'month', count(*) filter (where updated_at > now() - interval '30 days'),
        'updated', max(updated_at))
      from public.locations
    ),
    'canteen', jsonb_build_object(
      'reports', (select count(*) from public.canteen_queue_reports),
      'reports30', (select count(*) from public.canteen_queue_reports where reported_at > now() - interval '30 days'),
      'contributors', (select count(*) from public.canteen_contributor_stats),
      'adminRatings', (select count(*) from public.queue_observations),
      'lastReport', (select max(reported_at) from public.canteen_queue_reports),
      'months', (
        select jsonb_object_agg(month, reports) from (
          select to_char(reported_at at time zone 'Europe/Helsinki', 'YYYY-MM') as month, count(*) as reports
          from public.canteen_queue_reports group by 1) r),
      'slots', (
        select jsonb_agg(jsonb_build_object('time', slot, 'level', level, 'reports', reports) order by slot)
        from (
          select to_char(slot_start at time zone 'Europe/Helsinki', 'HH24:MI') as slot,
            round(avg(level), 1) as level, count(*) as reports
          from public.canteen_queue_reports group by 1) s),
      'crowdSamples', (select count(*) from public.anonymous_crowd_samples),
      'crowdLast', (select max(observed_at) from public.anonymous_crowd_samples),
      'lunchShifts', (select count(*) from public.lunch_shifts),
      'lunchImported', (select max(imported_at) from public.lunch_shifts)
    ),
    'map', jsonb_build_object(
      'rooms', (select count(*) from public.rooms),
      'features', (select count(*) from public.features),
      'beacons', (select count(*) from public.beacons),
      'beaconFloors', (
        select jsonb_object_agg(floor, n) from (
          select coalesce(floor::text, '?') as floor, count(*) as n from public.beacons group by 1) b),
      'roomFloors', (
        select jsonb_object_agg(floor, n) from (
          select coalesce(floor::text, '?') as floor, count(*) as n from public.rooms group by 1) r),
      'beaconsWithoutRoom', (select count(*) from public.beacons where room_id is null)
    ),
    'todo', jsonb_build_object(
      'reports', (select count(*) from public.reports),
      'lastReport', (select max(created_at) from public.reports),
      'deletions', (select count(*) from public.to_be_deleted),
      'oldestDeletion', (select min(created_at) from public.to_be_deleted)
    ),
    'database', (
      select jsonb_build_object(
        'bytes', pg_database_size(d.datid),
        'connections', d.numbackends,
        'maxConnections', current_setting('max_connections')::int,
        'cacheHit', round(100.0 * d.blks_hit / nullif(d.blks_hit + d.blks_read, 0), 1),
        'deadlocks', d.deadlocks,
        'startedAt', pg_postmaster_start_time(),
        'sessions', (select count(*) from auth.sessions),
        'tables', (
          select jsonb_agg(jsonb_build_object('name', name, 'bytes', bytes) order by bytes desc)
          from (
            select c.relnamespace::regnamespace::text || '.' || c.relname as name, pg_total_relation_size(c.oid) as bytes
            from pg_class c
            where c.relkind = 'r' and c.relnamespace::regnamespace::text in ('public', 'auth')
            order by 2 desc limit 8
          ) t))
      from pg_stat_database d where d.datname = current_database()
    )
  )
  where auth.uid() is not null
    and private.is_admin();
$$;

revoke all on function public.get_admin_dashboard() from public, anon, authenticated;
grant execute on function public.get_admin_dashboard() to authenticated, service_role;
