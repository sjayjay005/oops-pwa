-- Locks down what 0041 created. Separate from the create: the auto-grant on
-- this project re-grants EXECUTE after a migration's DDL (0008, repaired by
-- 0009).

revoke execute on function public.report_problem(text, text, text, text) from public, anon;
grant execute on function public.report_problem(text, text, text, text) to authenticated;

-- The table is read by the sender with the service role and by nobody else.
revoke all on public.problem_report from anon, authenticated;
