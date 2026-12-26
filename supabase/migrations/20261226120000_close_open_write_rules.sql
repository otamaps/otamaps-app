-- Three rules let people do far more than the app does.
begin;

-- 1. `users_public` runs with its owner's rights, past the row rules on
-- `users`, and everyone had full rights to it, signed in or not. So anyone
-- could read, change and delete every profile. The app only reads it, and only
-- when signed in: to find a person by their code and to show who sent a request.
revoke all on public.users_public from public, anon, authenticated;
grant select on public.users_public to authenticated;

-- 2. Named "insert", but it let every signed-in student delete any room, and
-- the room's beacons with it. Admins have a rule of their own.
drop policy if exists "Enable insert for authenticated users only" on public.rooms;

-- 3. A student could write "friends" without the other person's yes, and
-- friends see each other's place and timetable. Now a row starts as a request
-- or a block, and only the person who got the request can accept it.
drop policy if exists "Enable insert for users based on user_id" on public.relations;
create policy "Students can send requests and block"
  on public.relations for insert to authenticated
  with check (
    (select auth.uid()) = subject
    and status in ('request', 'blocked')
  );

drop policy if exists "Allow update if subject" on public.relations;
drop policy if exists "Allow UPDATE if object" on public.relations;
create policy "The receiver can accept a request"
  on public.relations for update to authenticated
  using ((select auth.uid()) = object and status = 'request')
  with check ((select auth.uid()) = object and status = 'friends');

-- A rule sees the old row or the new one, never both, so it cannot stop someone
-- from accepting a request and naming another person as its sender. Without the
-- right to write the other columns, only the status can change.
revoke update on public.relations from public, anon, authenticated;
grant update (status) on public.relations to authenticated;

commit;
