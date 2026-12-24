-- Students agreed to share "this week's lessons". Sharing the three weeks
-- after it is a wider thing to agree to, so it has an answer of its own:
-- null = not asked yet, true = yes, false = no. The general consent version
-- cannot stand for it, as changing any other setting stamps that too.
alter table public.user_preferences
add column schedule_sharing_ahead boolean;

-- Update only: the row always exists by the time the question is asked.
grant update (schedule_sharing_ahead)
  on public.user_preferences to authenticated;

alter table public.user_consent_events
drop constraint if exists user_consent_events_purpose_check;

alter table public.user_consent_events
add constraint user_consent_events_purpose_check check (
  purpose in (
    'friend_location',
    'anonymous_crowd_analytics',
    'background_tracking',
    'weekly_schedule',
    'weekly_schedule_ahead'
  )
);

create or replace function private.current_school_week()
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('week', now() at time zone 'Europe/Helsinki')::date;
$$;

create or replace function private.schedule_week_consented(owner_id uuid, shared_week date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    shared_week <= private.current_school_week()
    or (
      shared_week <= private.current_school_week() + 21
      and exists (
        select 1
        from public.user_preferences preferences
        where preferences.user_id = owner_id
          and preferences.schedule_sharing_enabled
          and preferences.schedule_sharing_ahead
      )
    );
$$;

revoke all on function private.current_school_week() from public, anon;
revoke all on function private.schedule_week_consented(uuid, date) from public, anon;
grant execute on function private.current_school_week()
  to authenticated, service_role;
grant execute on function private.schedule_week_consented(uuid, date)
  to authenticated, service_role;

-- Done here rather than in the app, so that it also holds when an older app
-- version turns sharing off, and so that the answer, its record and the
-- removal of the weeks ahead either all happen or none do.
create or replace function private.apply_schedule_ahead_choice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Turning sharing off takes the wider yes with it: turning it back on is
  -- a yes to this week only, and the question is asked again.
  if not new.schedule_sharing_enabled then
    new.schedule_sharing_ahead := null;
  end if;

  if new.schedule_sharing_ahead is distinct from old.schedule_sharing_ahead then
    if new.schedule_sharing_ahead is not null or old.schedule_sharing_ahead then
      insert into public.user_consent_events (user_id, purpose, granted, policy_version)
      values (
        new.user_id,
        'weekly_schedule_ahead',
        coalesce(new.schedule_sharing_ahead, false),
        new.consent_policy_version
      );
    end if;

    if new.schedule_sharing_ahead is not true then
      delete from public.shared_weekly_schedules
      where user_id = new.user_id
        and week_start > private.current_school_week();
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.apply_schedule_ahead_choice()
  from public, anon, authenticated;

create trigger apply_schedule_ahead_choice
before update on public.user_preferences
for each row execute function private.apply_schedule_ahead_choice();

-- Owners keep seeing all of their own rows; friends only the weeks agreed to.
alter policy "Owners and friends can read shared weekly schedules"
  on public.shared_weekly_schedules
  using (
    private.can_view_shared_weekly_schedule(user_id)
    and (
      user_id = (select auth.uid())
      or private.schedule_week_consented(user_id, week_start)
    )
  );

alter policy "Users can create their own shared weekly schedules"
  on public.shared_weekly_schedules
  with check (
    (select auth.uid()) = user_id
    and private.schedule_week_consented(user_id, week_start)
  );

alter policy "Users can update their own shared weekly schedules"
  on public.shared_weekly_schedules
  with check (
    (select auth.uid()) = user_id
    and private.schedule_week_consented(user_id, week_start)
  );

comment on column public.user_preferences.schedule_sharing_ahead is
  'Whether friends may also read the three weeks after the current one. Null until asked.';
