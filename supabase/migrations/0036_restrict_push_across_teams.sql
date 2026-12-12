-- Locks down what 0035 created and replaced. Separate from the create: the
-- auto-grant on this project re-grants EXECUTE after a migration's DDL (0008,
-- repaired by 0009), and every function in 0035 is either new or replaced, so
-- every grant has to be reasserted here.

revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
revoke execute on function public.delete_push_subscription(text) from public, anon;
revoke execute on function public.set_discreet_push(boolean) from public, anon;

grant execute on function public.save_push_subscription(text, text, text) to authenticated;
grant execute on function public.delete_push_subscription(text) to authenticated;
grant execute on function public.set_discreet_push(boolean) to authenticated;

-- queue_push writes a notification to any member it is handed. Only the
-- triggers call it, and they run as the definer, so no API role needs it.
revoke execute on function private.queue_push(uuid, text, text, text) from public, anon, authenticated;
