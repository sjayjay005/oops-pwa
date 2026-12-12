-- Locks down what 0053 created. Separate from the create: the auto-grant on
-- this project re-grants EXECUTE after a migration's DDL (0008, repaired by
-- 0009).

revoke execute on function public.set_rsvp(uuid, text) from public, anon;
revoke execute on function public.mark_attendance(uuid, uuid, boolean) from public, anon;
revoke execute on function public.meeting_roll(uuid) from public, anon;

grant execute on function public.set_rsvp(uuid, text) to authenticated;
grant execute on function public.mark_attendance(uuid, uuid, boolean) to authenticated;
grant execute on function public.meeting_roll(uuid) to authenticated;

revoke all on public.meeting_rsvp from anon;
grant select on public.meeting_rsvp to authenticated;
