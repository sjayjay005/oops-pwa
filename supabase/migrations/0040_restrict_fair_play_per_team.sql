-- Locks down what 0039 created and replaced. Separate from the create: the
-- auto-grant on this project re-grants EXECUTE after a migration's DDL (0008,
-- repaired by 0009), and issue_fine is replaced there so its grant has to be
-- reasserted too.

revoke execute on function public.set_fair_play(int, int) from public, anon;
revoke execute on function public.issue_fine(uuid, uuid[], text, split_mode, int, text, text) from public, anon;

grant execute on function public.set_fair_play(int, int) to authenticated;
grant execute on function public.issue_fine(uuid, uuid[], text, split_mode, int, text, text) to authenticated;
