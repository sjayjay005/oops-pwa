import { Fine } from './fines.service';
import { buried, countsAgainstYou, inPlay, needsSecondFrom } from './buckets';

const ME = 'me';

function fine(over: Partial<Fine> = {}): Fine {
  return {
    id: Math.random().toString(36).slice(2),
    amount_cents: 500,
    split: 'each',
    reason: 'because',
    state: 'proposed',
    created_at: '2026-12-01T00:00:00Z',
    expires_at: '2026-12-03T00:00:00Z',
    fine_type: { name: 'Eish' },
    issuer: { id: 'someone', display_name: 'Someone' },
    fine_offender: [],
    fine_second: [],
    ...over,
  } as Fine;
}

describe('needsSecondFrom', () => {
  it('offers a fine issued by someone else against someone else', () => {
    expect(needsSecondFrom([fine()], ME).length).toBe(1);
  });

  it('never asks you to second your own fine', () => {
    const own = fine({ issuer: { id: ME, display_name: 'Me' } });
    expect(needsSecondFrom([own], ME)).toEqual([]);
  });

  it('never asks someone being fined to second it', () => {
    const against = fine({ fine_offender: [{ share_cents: 500, state: 'proposed', member: { id: ME, display_name: 'Me' } }] });
    expect(needsSecondFrom([against], ME)).toEqual([]);
  });

  it('drops a fine you have already seconded', () => {
    const done = fine({ fine_second: [{ member_id: ME }] });
    expect(needsSecondFrom([done], ME)).toEqual([]);
  });

  it('still offers a fine seconded by somebody else', () => {
    const one = fine({ fine_second: [{ member_id: 'other' }] });
    expect(needsSecondFrom([one], ME).length).toBe(1);
  });

  it('ignores fines that are no longer proposed', () => {
    expect(needsSecondFrom([fine({ state: 'valid' }), fine({ state: 'buried' })], ME)).toEqual([]);
  });

  it('returns nothing when the viewer has no member record', () => {
    expect(needsSecondFrom([fine()], null)).toEqual([]);
  });
});

describe('a voided fine', () => {
  const voided = fine({ state: 'withdrawn' });

  it('is out of play', () => {
    expect(inPlay([voided])).toEqual([]);
  });

  it('is in the Graveyard instead', () => {
    expect(buried([voided]).length).toBe(1);
  });

  it('is never offered for seconding', () => {
    expect(needsSecondFrom([voided], ME)).toEqual([]);
  });

  it('counts against nobody', () => {
    expect(countsAgainstYou(voided)).toBe(false);
  });

  it('leaves a live fine alone', () => {
    expect(countsAgainstYou(fine({ state: 'valid' }))).toBe(true);
    expect(inPlay([fine({ state: 'valid' })]).length).toBe(1);
  });

  it('treats buried and overturned the same way', () => {
    expect(countsAgainstYou(fine({ state: 'buried' }))).toBe(false);
    expect(countsAgainstYou(fine({ state: 'overturned' }))).toBe(false);
  });
});

describe('inPlay and buried', () => {
  it('splits open fines from dead ones, and loses none', () => {
    const all = [
      fine({ state: 'proposed' }),
      fine({ state: 'valid' }),
      fine({ state: 'buried' }),
      fine({ state: 'withdrawn' }),
    ];
    expect(inPlay(all).length).toBe(2);
    expect(buried(all).length).toBe(2);
  });

  it('keeps paid fines out of both, since they are done but not dead', () => {
    const paid = [fine({ state: 'paid' })];
    expect(inPlay(paid)).toEqual([]);
    expect(buried(paid)).toEqual([]);
  });
});
