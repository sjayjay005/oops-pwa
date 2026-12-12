-- Locks down what 0060 created. Separate from the create: the auto-grant on
-- this project re-grants EXECUTE after a migration's DDL (0008, repaired by
-- 0009).
--
-- private.drain reads secrets out of the Vault and can call any edge function.
-- pg_cron runs it as postgres, so no API role needs it at all -- the same
-- reasoning as bury_expired_fines in 0026.

revoke execute on function private.drain(text, text) from public, anon, authenticated;
