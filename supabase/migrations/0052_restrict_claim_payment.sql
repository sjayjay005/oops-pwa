-- Locks down what 0051 created and replaced. Separate from the create: the
-- auto-grant on this project re-grants EXECUTE after a migration's DDL (0008,
-- repaired by 0009).

revoke execute on function public.claim_my_payment(text) from public, anon;
revoke execute on function private.is_my_member(text) from public, anon;
revoke execute on function private.may_read_payment(text, text) from public, anon;

grant execute on function public.claim_my_payment(text) to authenticated;
grant execute on function private.is_my_member(text) to authenticated;
grant execute on function private.may_read_payment(text, text) to authenticated;
