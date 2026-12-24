-- One OtaMaps account belongs to one student. The Wilma API checks this before
-- it links an account, but two requests at the same moment can both get past
-- that check, so the database has the last word.
--
-- This fails and changes nothing if an account already has two students. Find
-- them first, and remove the student who does not own the account:
--   select user_id, count(*) from public.wilma_identities
--   group by user_id having count(*) > 1;
begin;

alter table public.wilma_identities
  add constraint wilma_identities_user_key unique (user_id);

-- The constraint has an index of its own on the same column.
drop index if exists public.wilma_identities_user_id_idx;

commit;
