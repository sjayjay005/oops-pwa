-- Locks down what 0029 created. Separate from the create: the auto-grant on
-- this project re-grants EXECUTE after a migration's DDL (0008, repaired by
-- 0009). create_team and leave_team are replaced rather than created there, and
-- my_team_id and my_member_id are replaced too, so every grant is reasserted.

revoke execute on function public.set_active_team(uuid) from public, anon;
revoke execute on function public.my_teams() from public, anon;
revoke execute on function public.create_team(text, text) from public, anon;
revoke execute on function public.leave_team() from public, anon;
revoke execute on function private.my_team_id() from public;
revoke execute on function private.my_member_id() from public, anon;

grant execute on function public.set_active_team(uuid) to authenticated;
grant execute on function public.my_teams() to authenticated;
grant execute on function public.create_team(text, text) to authenticated;
grant execute on function public.leave_team() to authenticated;
grant execute on function private.my_member_id() to authenticated;

-- my_team_id keeps anon, unlike everything else here. RLS policies call it as
-- the querying role, and anon reads fine_type for the keep-awake job; without
-- the grant that read fails with a permissions error instead of returning no
-- rows, which is what 0003 established and what the job depends on.
grant execute on function private.my_team_id() to anon, authenticated;

revoke select on public.active_team from anon;
grant select on public.active_team to authenticated;
