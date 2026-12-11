-- Locks down what 0014 created. Separate from the create on purpose: the
-- auto-grant on this project re-grants EXECUTE after a migration's DDL, so a
-- revoke beside a create is undone (0008, repaired by 0009). anon is named as
-- well as PUBLIC, since that auto-grant is direct rather than inherited.

revoke execute on function public.schedule_meeting(timestamptz, text, text) from public, anon;
revoke execute on function public.complete_meeting(uuid) from public, anon;
revoke execute on function public.cancel_meeting(uuid) from public, anon;

grant execute on function public.schedule_meeting(timestamptz, text, text) to authenticated;
grant execute on function public.complete_meeting(uuid) to authenticated;
grant execute on function public.cancel_meeting(uuid) to authenticated;

-- When and where a team meets is the team's business.
revoke select on public.meeting from anon;
grant select on public.meeting to authenticated;
