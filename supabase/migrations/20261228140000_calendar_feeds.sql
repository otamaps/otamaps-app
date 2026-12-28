-- One row for each student whose Apple calendar subscribes to their timetable.
-- Only the Wilma API reads or writes it. The address the phone asks is a secret,
-- so it is kept as a hash to find the row by and encrypted to show it again. The
-- events are encrypted too, by the API with a key that the database does not have.
begin;

create table public.calendar_feeds (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token_hash text not null unique,
  sealed_token text not null,
  sealed_events text,
  changed_at timestamptz,
  -- A hash of the timetable last saved, to tell whether anything changed.
  snapshot text,
  loss_since timestamptz,
  last_synced_at timestamptz,
  -- When a phone last asked. A feed nobody asks for is deleted by the API.
  fetched_at timestamptz,
  next_sync_at timestamptz not null default now(),
  failures integer not null default 0 check (failures >= 0),
  created_at timestamptz not null default now()
);

create index calendar_feeds_due_idx on public.calendar_feeds (next_sync_at);

alter table public.calendar_feeds enable row level security;

revoke all on table public.calendar_feeds from public, anon, authenticated;
grant all on table public.calendar_feeds to service_role;

comment on table public.calendar_feeds is
  'Server-managed Apple Calendar feeds. Never readable by the app.';

commit;
