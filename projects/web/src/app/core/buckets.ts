import { Fine } from './fines.service';

/** States where a fine is still in play. */
const OPEN: readonly string[] = ['proposed', 'valid', 'payment_pending', 'disputed', 'upheld'];

/** Where a fine ends up when it never got its seconds, or was called off. */
const DEAD: readonly string[] = ['buried', 'withdrawn', 'overturned'];

/**
 * Fines waiting on one person specifically: still open, not theirs, not against
 * them, and not already seconded by them.
 *
 * These are the same conditions the check_second trigger enforces. They are
 * repeated here so the feed can show what is actionable without a round trip,
 * which means the two can drift -- hence the tests in buckets.spec.ts.
 */
export function needsSecondFrom(fines: Fine[], memberId: string | null): Fine[] {
  if (!memberId) return [];
  return fines.filter(
    (f) =>
      f.state === 'proposed' &&
      f.issuer?.id !== memberId &&
      !f.fine_offender.some((o) => o.member?.id === memberId) &&
      !f.fine_second.some((s) => s.member_id === memberId),
  );
}

export function inPlay(fines: Fine[]): Fine[] {
  return fines.filter((f) => OPEN.includes(f.state));
}

export function buried(fines: Fine[]): Fine[] {
  return fines.filter((f) => DEAD.includes(f.state));
}
