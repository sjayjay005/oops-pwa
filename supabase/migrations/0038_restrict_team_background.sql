-- Locks down what 0037 created. Separate from the create: the auto-grant on
-- this project re-grants EXECUTE after a migration's DDL (0008, repaired by
-- 0009).

revoke execute on function public.set_team_background(text, text, text) from public, anon;
grant execute on function public.set_team_background(text, text, text) to authenticated;
