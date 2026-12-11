-- Locks down what 0010 created.
--
-- Deliberately a separate migration. "Grant API access to new tables
-- automatically" is on for this project, and it re-grants after the DDL in a
-- migration has run, so a revoke sitting beside a create is undone moments
-- later -- which is exactly what happened in 0008 and had to be repaired by
-- 0009. anon is named as well as PUBLIC because the auto-grant is a direct
-- grant to anon, not one inherited through PUBLIC.

revoke execute on function public.set_share_paid(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_share_paid(uuid, uuid, boolean) to authenticated;

-- The tab is a team's business. The view is security_invoker, so RLS on
-- fine_offender already hides other teams, but anon has no reason to query it
-- at all -- and the keep-awake workflow reads fine_type, not this.
revoke select on public.member_tab from anon;
grant select on public.member_tab to authenticated;
