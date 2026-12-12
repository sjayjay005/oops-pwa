-- Locks down what 0031 created. Separate from the create: the auto-grant on
-- this project re-grants EXECUTE after a migration's DDL (0008, repaired by
-- 0009).

revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
revoke execute on function public.delete_push_subscription(text) from public, anon;

grant execute on function public.save_push_subscription(text, text, text) to authenticated;
grant execute on function public.delete_push_subscription(text) to authenticated;

-- queue_push writes a notification to any member it is given. Only the
-- triggers call it, and they run as the definer, so no API role needs it.
revoke execute on function private.queue_push(uuid, text, text, text) from public, anon, authenticated;

-- A member may see their own devices, to turn one off. Nobody reads the
-- outbox: other people's pending notifications are exactly what FP-10 keeps
-- off the team.
revoke all on public.push_outbox from anon, authenticated;
revoke select on public.push_subscription from anon;
grant select on public.push_subscription to authenticated;
