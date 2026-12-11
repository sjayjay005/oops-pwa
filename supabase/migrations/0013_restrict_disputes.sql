-- Locks down what 0012 created. Separate on purpose: the auto-grant setting on
-- this project re-grants EXECUTE after a migration's DDL, so a revoke sitting
-- beside a create is undone (0008, repaired by 0009). anon is named as well as
-- PUBLIC, because that auto-grant is a direct grant rather than one inherited.

revoke execute on function public.raise_dispute(uuid, text) from public, anon;
revoke execute on function public.cast_dispute_vote(uuid, boolean) from public, anon;
revoke execute on function public.close_expired_disputes() from public, anon;
revoke execute on function private.eligible_voters(uuid) from public, anon;
revoke execute on function private.close_dispute(uuid) from public, anon;

grant execute on function public.raise_dispute(uuid, text) to authenticated;
grant execute on function public.cast_dispute_vote(uuid, boolean) to authenticated;
grant execute on function private.eligible_voters(uuid) to authenticated;

-- close_expired_disputes is for pg_cron, which runs as postgres. No API role
-- needs it, and letting a member close a vote early would hand them the result.

-- The tables are read through RLS; anon has no business in either.
revoke select on public.fine_dispute from anon;
revoke select on public.dispute_vote from anon;
grant select on public.fine_dispute to authenticated;
grant select on public.dispute_vote to authenticated;
