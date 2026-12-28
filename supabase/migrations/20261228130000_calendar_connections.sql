-- One row for each student whose timetable is kept in a Google calendar. Only
-- the Wilma API reads or writes it. The app asks the API instead, as the row
-- holds a permission to the student's Google account, encrypted by the API with
-- a key that the database does not have.
begin;

create table public.calendar_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  google_refresh_token text not null,
  google_calendar_id text not null,
  status text not null default 'active'
    check (status in ('active', 'google_lost', 'calendar_gone')),
  -- A hash of the timetable last written, to tell whether anything changed.
  snapshot text,
  loss_since timestamptz,
  last_synced_at timestamptz,
  last_checked_at timestamptz,
  next_sync_at timestamptz not null default now(),
  failures integer not null default 0 check (failures >= 0),
  created_at timestamptz not null default now()
);

create index calendar_connections_due_idx
  on public.calendar_connections (next_sync_at)
  where status = 'active';

alter table public.calendar_connections enable row level security;

revoke all on table public.calendar_connections from public, anon, authenticated;
grant all on table public.calendar_connections to service_role;

comment on table public.calendar_connections is
  'Server-managed Google Calendar connections. Never readable by the app.';

commit;
