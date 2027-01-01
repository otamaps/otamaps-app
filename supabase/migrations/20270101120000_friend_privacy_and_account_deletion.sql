-- What friends can read, and a way for students to delete their own account.
begin;

-- 1. Friends could read the whole row in `users`, email address and role too.
-- Now only the student reads that row (the policy "Enable users to view their
-- own data only" is there already), and friends read this view. It runs with
-- its owner's rights, so it must pick the friends and the columns itself. The
-- columns are the ones that every released app asks for.
drop policy if exists "Users can read accepted friend profiles" on public.users;

-- Without `cascade`: this stops if something else was built on the view.
drop view public.users_ff;
create view public.users_ff
  with (security_invoker = false, security_barrier = true) as
  select friend.id, friend.name, friend.class, friend.code, friend.color
  from public.users friend
  where exists (
    select 1
    from public.relations relation
    where relation.status = 'friends'
      and (
        (relation.subject = (select auth.uid()) and relation.object = friend.id)
        or (relation.object = (select auth.uid()) and relation.subject = friend.id)
      )
  );
revoke all on public.users_ff from public, anon, authenticated;
grant select on public.users_ff to authenticated;

-- 2. The app deletes the last place after the student stops sharing, and when
-- that failed, friends still saw it. Now it goes in the same step as the yes.
create or replace function private.delete_location_without_consent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.locations where user_id = new.user_id;
  return null;
end;
$$;
revoke all on function private.delete_location_without_consent()
  from public, anon, authenticated;

drop trigger if exists delete_location_without_consent on public.user_preferences;
create trigger delete_location_without_consent
after insert or update of friend_location_enabled on public.user_preferences
for each row when (not new.friend_location_enabled)
execute function private.delete_location_without_consent();

-- A place written at the same moment could still slip in after that, so the
-- rule asks for the yes as well. Friends cannot read each other's preferences,
-- which is why this is a function.
create or replace function private.shares_location(owner_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_preferences preferences
    where preferences.user_id = owner_id and preferences.friend_location_enabled
  );
$$;
revoke all on function private.shares_location(uuid) from public, anon, authenticated;
grant execute on function private.shares_location(uuid) to authenticated, service_role;

drop policy if exists "Users and friends can read shared locations" on public.locations;
create policy "Users and friends can read shared locations"
  on public.locations for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      exists (
        select 1
        from public.relations relation
        where relation.status = 'friends'
          and (
            (relation.subject = (select auth.uid()) and relation.object = locations.user_id)
            or (relation.object = (select auth.uid()) and relation.subject = locations.user_id)
          )
      )
      and private.shares_location(locations.user_id)
    )
  );

-- Places left behind by students who do not share theirs.
delete from public.locations where not private.shares_location(user_id);

-- 3. Deletes the account of whoever calls it, and no other. Everything with a
-- link to the account goes with it; the rest is named here. All or nothing.
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  account uuid := auth.uid();
begin
  if account is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  delete from public.locations where user_id = account;
  delete from public.relations where subject = account or object = account;
  delete from public.queue_observations where admin_user_id = account;
  delete from public.groups where sharere = account;
  delete from public.fl_users where user_id = account;
  delete from public.to_be_deleted where id = account;
  delete from public.users where id = account;
  delete from auth.users where id = account;
  -- The sign-in log has no link to the account, and it holds the email address.
  delete from auth.audit_log_entries where payload ->> 'actor_id' = account::text;
end;
$$;
revoke all on function public.delete_own_account() from public, anon, authenticated;
grant execute on function public.delete_own_account() to authenticated;

commit;
