-- Locks down what 0022 created. Separate from the create: the auto-grant on
-- this project re-grants EXECUTE after a migration's DDL, so a revoke beside a
-- create is undone (0008, repaired by 0009).

revoke execute on function public.add_pot_entry(text, int, text, date, text) from public, anon;
revoke execute on function public.approve_pot_entry(uuid) from public, anon;
revoke execute on function public.set_bank_details(text, text, text, text, text) from public, anon;
revoke execute on function public.set_rulebook(text) from public, anon;
revoke execute on function public.upsert_common_fine(uuid, uuid, text, int) from public, anon;
revoke execute on function public.delete_common_fine(uuid) from public, anon;
revoke execute on function public.set_fine_type_amounts(uuid, int, int, int) from public, anon;

grant execute on function public.add_pot_entry(text, int, text, date, text) to authenticated;
grant execute on function public.approve_pot_entry(uuid) to authenticated;
grant execute on function public.set_bank_details(text, text, text, text, text) to authenticated;
grant execute on function public.set_rulebook(text) to authenticated;
grant execute on function public.upsert_common_fine(uuid, uuid, text, int) to authenticated;
grant execute on function public.delete_common_fine(uuid) to authenticated;
grant execute on function public.set_fine_type_amounts(uuid, int, int, int) to authenticated;

-- The ledger is the team's own money. anon has no business in it.
revoke select on public.pot_entry from anon;
grant select on public.pot_entry to authenticated;
