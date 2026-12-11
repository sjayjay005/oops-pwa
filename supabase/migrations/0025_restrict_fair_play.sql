-- Locks down what 0024 created. Separate from the create: the auto-grant on
-- this project re-grants EXECUTE after a migration's DDL (0008, repaired by
-- 0009). issue_fine and add_comment are replaced rather than created there, so
-- their grants are reasserted here too.

revoke execute on function public.record_consent(text, boolean) from public, anon;
revoke execute on function public.set_my_paused(boolean) from public, anon;
revoke execute on function public.leave_team() from public, anon;
revoke execute on function public.set_comments_closed(uuid, boolean) from public, anon;
revoke execute on function public.report_content(text, uuid, text) from public, anon;
revoke execute on function public.open_reports() from public, anon;
revoke execute on function public.resolve_report(uuid, text) from public, anon;
revoke execute on function public.set_can_issue(uuid, boolean) from public, anon;
revoke execute on function public.export_my_data() from public, anon;
revoke execute on function public.issue_fine(uuid, uuid[], text, split_mode, int, text, text) from public, anon;
revoke execute on function public.add_comment(uuid, text, text) from public, anon;

grant execute on function public.record_consent(text, boolean) to authenticated;
grant execute on function public.set_my_paused(boolean) to authenticated;
grant execute on function public.leave_team() to authenticated;
grant execute on function public.set_comments_closed(uuid, boolean) to authenticated;
grant execute on function public.report_content(text, uuid, text) to authenticated;
grant execute on function public.open_reports() to authenticated;
grant execute on function public.resolve_report(uuid, text) to authenticated;
grant execute on function public.set_can_issue(uuid, boolean) to authenticated;
grant execute on function public.export_my_data() to authenticated;
grant execute on function public.issue_fine(uuid, uuid[], text, split_mode, int, text, text) to authenticated;
grant execute on function public.add_comment(uuid, text, text) to authenticated;

-- A member reads their own consent record; nobody reads reports through the
-- API at all, which is what keeps a reporter's name from the team.
revoke all on public.content_report from anon, authenticated;
revoke select on public.consent_log from anon;
grant select on public.consent_log to authenticated;
