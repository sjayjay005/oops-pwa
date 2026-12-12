-- Locks down what 0045 created. Separate from the create: the auto-grant on
-- this project re-grants EXECUTE after a migration's DDL (0008, repaired by
-- 0009).

revoke execute on function public.set_fine_sound(text) from public, anon;
grant execute on function public.set_fine_sound(text) to authenticated;
