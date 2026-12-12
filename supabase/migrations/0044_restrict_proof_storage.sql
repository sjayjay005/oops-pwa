-- Locks down what 0043 created. Separate from the create: the auto-grant on
-- this project re-grants EXECUTE after a migration's DDL (0008, repaired by
-- 0009).
--
-- The storage policies call this as the querying role, so authenticated keeps
-- EXECUTE; anon never reaches the proof bucket at all.

revoke execute on function private.can_manage_fine_proof(text) from public, anon;
grant execute on function private.can_manage_fine_proof(text) to authenticated;
