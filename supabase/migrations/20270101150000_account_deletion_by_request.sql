-- "Poista tili" sends a request that an admin handles, so nobody may run the
-- deletion themself. The app adds a row to `to_be_deleted`, as the website does,
-- and the admin page lists it.
begin;
revoke all on function public.delete_own_account() from public, anon, authenticated;
commit;
