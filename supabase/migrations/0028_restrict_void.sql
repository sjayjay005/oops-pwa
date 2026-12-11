-- Locks down what 0027 created. Separate from the create: the auto-grant on
-- this project re-grants EXECUTE after a migration's DDL (0008, repaired by
-- 0009).

revoke execute on function public.void_fine(uuid, text) from public, anon;
revoke execute on function public.restore_fine(uuid) from public, anon;

grant execute on function public.void_fine(uuid, text) to authenticated;
grant execute on function public.restore_fine(uuid) to authenticated;

-- The team reads its own moderation log; both functions check for admin
-- themselves, so the grant to authenticated is not the thing holding the door.
revoke select on public.moderation_log from anon;
grant select on public.moderation_log to authenticated;
