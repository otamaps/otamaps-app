-- Lets the Wilma API sign in to Wilma for a student who is not using the app,
-- for features that need it: first, notifications about new messages.
begin;

-- One password per student, whatever number of features use it. Only a student
-- who turned one of them on has a row.
create table public.wilma_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  -- Encrypted by the Wilma API with a key that is not in this database, so a
  -- copy of the database alone does not open anyone's Wilma. Null once Wilma
  -- has refused the password, until the student signs in to Wilma again.
  sealed_credentials text,
  updated_at timestamptz not null default now()
);

-- What the student has said yes to. The password is deleted with the last one.
create table public.wilma_credential_uses (
  user_id uuid not null references public.wilma_credentials(user_id) on delete cascade,
  purpose text not null check (purpose ~ '^[a-z][a-z-]{1,30}$'),
  granted_at timestamptz not null default now(),
  primary key (user_id, purpose)
);

create table public.wilma_message_watches (
  user_id uuid primary key references public.wilma_credentials(user_id) on delete cascade,
  -- The unread messages already told about, as "id:time:replies". No content.
  known_unread text[] not null default '{}',
  updated_at timestamptz not null default now()
);

-- A phone has one token whoever is signed in, so it belongs to one account.
create table public.push_devices (
  push_token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);

create index push_devices_user_id_idx on public.push_devices (user_id);

-- No rules on purpose: only the server reads or writes these.
alter table public.wilma_credentials enable row level security;
alter table public.wilma_credential_uses enable row level security;
alter table public.wilma_message_watches enable row level security;
alter table public.push_devices enable row level security;
revoke all on table public.wilma_credentials, public.wilma_credential_uses,
  public.wilma_message_watches, public.push_devices from public, anon, authenticated;
grant all on table public.wilma_credentials, public.wilma_credential_uses,
  public.wilma_message_watches, public.push_devices to service_role;

commit;
