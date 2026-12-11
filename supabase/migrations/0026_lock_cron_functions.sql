-- Closes two holes found by auditing the grants rather than trusting them.
--
-- bury_expired_fines() has been callable by anon since 0001. It was created
-- there and never granted or revoked, so the project's auto-grant handed it to
-- anon and authenticated. Verified against the live database: an anonymous
-- caller holding only the publishable key got 200 and a row count back. The
-- function is idempotent and only moves fines already past their window, so
-- nothing could be destroyed with it -- but it is an unauthenticated write,
-- and it should never have been reachable.
--
-- close_expired_disputes() was revoked in 0013 from public and anon, but not
-- from authenticated, which the auto-grant had also given it. A member could
-- therefore close a dispute early and so choose the moment the votes were
-- counted. That is the outcome of a vote, decided by whoever calls first.
--
-- Both run under pg_cron as postgres, which owns them and needs no grant.
-- No API role has any business calling either.

revoke execute on function public.bury_expired_fines() from public, anon, authenticated;
revoke execute on function public.close_expired_disputes() from public, anon, authenticated;

-- private.close_dispute is the one that actually decides an outcome, so it is
-- pinned shut as well; only close_expired_disputes and cast_dispute_vote call
-- it, and both run as the definer.
revoke execute on function private.close_dispute(uuid) from public, anon, authenticated;
