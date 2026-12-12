-- Locks down what 0047 created. Separate from the create: the auto-grant on
-- this project re-grants EXECUTE after a migration's DDL (0008, repaired by
-- 0009).

revoke execute on function private.new_join_code() from public, anon, authenticated;

revoke execute on function public.rotate_join_code(int) from public, anon;
revoke execute on function public.revoke_join_code() from public, anon;
revoke execute on function public.team_for_code(text) from public, anon;
revoke execute on function public.join_with_code(text, text) from public, anon;

grant execute on function public.rotate_join_code(int) to authenticated;
grant execute on function public.revoke_join_code() to authenticated;
grant execute on function public.team_for_code(text) to authenticated;
grant execute on function public.join_with_code(text, text) to authenticated;
