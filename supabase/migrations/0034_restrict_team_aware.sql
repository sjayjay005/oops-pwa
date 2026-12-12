-- Reasserts the grants for everything 0033 replaced. The auto-grant on this
-- project re-grants EXECUTE after a migration's DDL (0008, repaired by 0009),
-- and a replaced function is new DDL as far as that is concerned.

revoke execute on function private.require_admin() from public, anon;
revoke execute on function public.issue_fine(uuid, uuid[], text, split_mode, int, text, text) from public, anon;
revoke execute on function public.second_fine(uuid) from public, anon;
revoke execute on function public.set_share_paid(uuid, uuid, boolean) from public, anon;
revoke execute on function public.raise_dispute(uuid, text) from public, anon;
revoke execute on function public.cast_dispute_vote(uuid, boolean) from public, anon;
revoke execute on function public.add_comment(uuid, text, text) from public, anon;
revoke execute on function public.delete_comment(uuid) from public, anon;
revoke execute on function public.remove_fine_proof(uuid) from public, anon;
revoke execute on function public.add_pot_entry(text, int, text, date, text) from public, anon;
revoke execute on function public.approve_pot_entry(uuid) from public, anon;
revoke execute on function public.report_content(text, uuid, text) from public, anon;
revoke execute on function public.set_comments_closed(uuid, boolean) from public, anon;

grant execute on function private.require_admin() to authenticated;
grant execute on function public.issue_fine(uuid, uuid[], text, split_mode, int, text, text) to authenticated;
grant execute on function public.second_fine(uuid) to authenticated;
grant execute on function public.set_share_paid(uuid, uuid, boolean) to authenticated;
grant execute on function public.raise_dispute(uuid, text) to authenticated;
grant execute on function public.cast_dispute_vote(uuid, boolean) to authenticated;
grant execute on function public.add_comment(uuid, text, text) to authenticated;
grant execute on function public.delete_comment(uuid) to authenticated;
grant execute on function public.remove_fine_proof(uuid) to authenticated;
grant execute on function public.add_pot_entry(text, int, text, date, text) to authenticated;
grant execute on function public.approve_pot_entry(uuid) to authenticated;
grant execute on function public.report_content(text, uuid, text) to authenticated;
grant execute on function public.set_comments_closed(uuid, boolean) to authenticated;
