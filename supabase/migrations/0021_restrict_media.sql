-- Locks down what 0020 created. Separate from the create: the auto-grant on
-- this project re-grants EXECUTE after a migration's DDL, so a revoke beside a
-- create is undone (0008, repaired by 0009).

revoke execute on function public.set_mug_shot(text) from public, anon;
revoke execute on function public.remove_mug_shot(uuid) from public, anon;
revoke execute on function public.update_my_profile(text, text, boolean) from public, anon;
revoke execute on function public.set_fine_proof(uuid, text, text) from public, anon;
revoke execute on function public.remove_fine_proof(uuid) from public, anon;

grant execute on function public.set_mug_shot(text) to authenticated;
grant execute on function public.remove_mug_shot(uuid) to authenticated;
grant execute on function public.update_my_profile(text, text, boolean) to authenticated;
grant execute on function public.set_fine_proof(uuid, text, text) to authenticated;
grant execute on function public.remove_fine_proof(uuid) to authenticated;
