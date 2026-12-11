-- Fixes an ineffective revoke in 0006.
--
-- 0006 lines 123-124 did `revoke execute ... from anon`, which changed nothing:
-- Postgres grants EXECUTE to PUBLIC on every newly created function, and anon
-- held its privilege through PUBLIC rather than directly. anon could therefore
-- still call issue_fine and second_fine -- it was turned away by the membership
-- check inside each function, not by permissions, so nothing was ever written.
-- This puts the permission layer back where it was meant to be.
--
-- Revoking from PUBLIC rather than from a named role is the part that matters.

revoke execute on function public.issue_fine(uuid, uuid[], text, split_mode, int, text, text) from public;
revoke execute on function public.second_fine(uuid) from public;

grant execute on function public.issue_fine(uuid, uuid[], text, split_mode, int, text, text) to authenticated;
grant execute on function public.second_fine(uuid) to authenticated;
