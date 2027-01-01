-- The list of users on the web dashboard, for helping one student with their
-- account. Admins only.
--
-- Left out on purpose: where someone is or was (students share that with the
-- friends they chose, not with us), who their friends are, what is in a shared
-- timetable, IP addresses, push tokens and stored passwords.
create or replace function public.get_admin_users()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with opens as (
    -- The app renews its sign-in when it is opened, once an hour at most.
    select
      payload ->> 'actor_id' as user_id,
      max(created_at) as last_opened,
      count(distinct (created_at at time zone 'Europe/Helsinki')::date)
        filter (where created_at > now() - interval '30 days') as days30
    from auth.audit_log_entries
    where payload ->> 'action' in ('token_refreshed', 'login', 'user_signedup')
    group by 1
  ),
  phones as (
    select distinct on (user_id) user_id, user_agent
    from auth.sessions
    order by user_id, coalesce(refreshed_at at time zone 'UTC', created_at) desc
  ),
  session_counts as (
    select user_id, count(*) as sessions from auth.sessions group by 1
  ),
  providers as (
    select user_id, jsonb_agg(distinct provider) as providers from auth.identities group by 1
  ),
  friends as (
    select user_id, count(*) as friends from (
      select subject as user_id from public.relations where status = 'friends'
      union all
      select object from public.relations where status = 'friends'
    ) sides group by 1
  ),
  push as (
    select user_id, count(*) filter (where platform = 'ios') as ios,
      count(*) filter (where platform = 'android') as android, max(updated_at) as updated
    from public.push_devices group by 1
  ),
  places as (
    select user_id, max(updated_at) as updated from public.locations group by 1
  ),
  weeks as (
    select user_id, max(week_start) as last_week, max(updated_at) as updated
    from public.shared_weekly_schedules group by 1
  ),
  reported as (
    select user_id, jsonb_agg(jsonb_build_object('at', created_at, 'reason', reason) order by created_at desc) as reports
    from public.reports group by 1
  ),
  deletions as (
    select id, min(created_at) as asked from public.to_be_deleted group by 1
  )
  select jsonb_build_object('generatedAt', now(), 'users', coalesce(jsonb_agg(
    jsonb_build_object(
      'id', a.id,
      'name', u.name,
      'class', u.class,
      'email', a.email,
      'admin', coalesce(u.role = 'admin', false),
      'created', a.created_at,
      'lastOpened', o.last_opened,
      'days30', coalesce(o.days30, 0),
      'sessions', coalesce(s.sessions, 0),
      'platform', case when p.user_agent ilike '%cfnetwork%' then 'ios' when p.user_agent ilike 'okhttp%' then 'android' end,
      'build', case when p.user_agent ilike '%cfnetwork%' then substring(p.user_agent from '^[^/]+/([0-9.]+)') end,
      'darwin', case when p.user_agent ilike '%cfnetwork%' then substring(p.user_agent from 'Darwin/([0-9]+)') end,
      'providers', coalesce(pr.providers, '[]'::jsonb),
      'wilmaLinked', w.created_at,
      'wilmaChecked', w.verified_at,
      'settings', case when f.user_id is not null then jsonb_build_object(
        'onboarded', f.onboarding_completed_at,
        'locationSharing', f.friend_location_enabled,
        'backgroundLocation', f.background_tracking_enabled,
        'scheduleSharing', f.schedule_sharing_enabled,
        'scheduleAhead', f.schedule_sharing_ahead,
        'crowdEstimates', f.anonymous_analytics_enabled,
        'updated', f.updated_at) end,
      'notifications', jsonb_build_object(
        'on', m.user_id is not null,
        'ios', coalesce(d.ios, 0),
        'android', coalesce(d.android, 0),
        'deviceUpdated', d.updated,
        'password', case when c.user_id is null then 'none' when c.sealed_credentials is null then 'refused' else 'saved' end),
      'friends', coalesce(fr.friends, 0),
      'locationUpdated', l.updated,
      'scheduleUpdated', sw.updated,
      'scheduleLastWeek', sw.last_week,
      'queueReports', coalesce(q.contribution_count, 0),
      'reports', coalesce(r.reports, '[]'::jsonb),
      'deletionAsked', x.asked
    ) order by o.last_opened desc nulls last
  ), '[]'::jsonb))
  from auth.users a
  left join public.users u on u.id = a.id
  left join opens o on o.user_id = a.id::text
  left join phones p on p.user_id = a.id
  left join session_counts s on s.user_id = a.id
  left join providers pr on pr.user_id = a.id
  left join lateral (
    select min(created_at) as created_at, max(verified_at) as verified_at
    from public.wilma_identities where user_id = a.id
  ) w on true
  left join public.user_preferences f on f.user_id = a.id
  left join public.wilma_message_watches m on m.user_id = a.id
  left join public.wilma_credentials c on c.user_id = a.id
  left join push d on d.user_id = a.id
  left join friends fr on fr.user_id = a.id
  left join places l on l.user_id = a.id
  left join weeks sw on sw.user_id = a.id
  left join public.canteen_contributor_stats q on q.user_id = a.id
  left join reported r on r.user_id = a.id
  left join deletions x on x.id = a.id
  having auth.uid() is not null and private.is_admin();
$$;

revoke all on function public.get_admin_users() from public, anon, authenticated;
grant execute on function public.get_admin_users() to authenticated, service_role;
