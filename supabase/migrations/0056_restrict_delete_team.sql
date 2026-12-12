-- Locks down what 0055 created and replaced. Separate from the create: the
-- auto-grant on this project re-grants EXECUTE after a migration's DDL (0008,
-- repaired by 0009). my_team_id and my_teams are replaced there, so their
-- grants have to be reasserted too.

revoke execute on function public.close_team(text) from public, anon;
revoke execute on function public.team_close_blockers() from public, anon;
revoke execute on function public.my_teams() from public, anon;
revoke execute on function private.my_team_id() from public;

grant execute on function public.close_team(text) to authenticated;
grant execute on function public.team_close_blockers() to authenticated;
grant execute on function public.my_teams() to authenticated;

-- my_team_id keeps anon, as 0030 established: RLS policies call it as the
-- querying role and the keep-awake job reads fine_type as anon.
grant execute on function private.my_team_id() to anon, authenticated;
