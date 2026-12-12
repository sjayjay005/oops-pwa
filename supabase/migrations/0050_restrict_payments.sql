-- Locks down what 0049 created. Separate from the create: the auto-grant on
-- this project re-grants EXECUTE after a migration's DDL (0008, repaired by
-- 0009).
--
-- The two storage helpers keep EXECUTE for authenticated because the storage
-- policies call them as the querying role.

revoke execute on function public.set_pay_link(text, text) from public, anon;
revoke execute on function public.claim_share_paid(uuid, text) from public, anon;
revoke execute on function private.is_payment_host(text) from public, anon;
revoke execute on function private.owes_this_share(text, text) from public, anon;
revoke execute on function private.may_read_payment(text, text) from public, anon;

grant execute on function public.set_pay_link(text, text) to authenticated;
grant execute on function public.claim_share_paid(uuid, text) to authenticated;
grant execute on function private.owes_this_share(text, text) to authenticated;
grant execute on function private.may_read_payment(text, text) to authenticated;
