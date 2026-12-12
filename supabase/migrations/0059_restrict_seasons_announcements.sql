-- Locks down what 0058 created. Separate from the create: the auto-grant on
-- this project re-grants EXECUTE after a migration's DDL (0008, repaired by
-- 0009).

revoke execute on function public.post_announcement(text) from public, anon;
revoke execute on function public.team_audit(int) from public, anon;
revoke execute on function public.close_season(text, timestamptz) from public, anon;

grant execute on function public.post_announcement(text) to authenticated;
grant execute on function public.team_audit(int) to authenticated;
grant execute on function public.close_season(text, timestamptz) to authenticated;

revoke all on public.season_result from anon;
revoke all on public.announcement from anon;
grant select on public.season_result to authenticated;
grant select on public.announcement to authenticated;
