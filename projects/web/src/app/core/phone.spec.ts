import {
  COUNTRIES,
  DEFAULT_COUNTRY,
  countryFor,
  formatE164,
  isValidPhone,
  nationalDigits,
  phoneError,
  shareLabelFor,
  toE164,
  toE164Display,
} from './phone';

describe('nationalDigits', () => {
  it('drops the trunk zero people actually type', () => {
    expect(nationalDigits('+27', '082 123 4567')).toBe('821234567');
  });

  it('drops a dialling code typed into the number box', () => {
    expect(nationalDigits('+27', '+27 82 123 4567')).toBe('821234567');
    expect(nationalDigits('+27', '2782 123 4567')).toBe('821234567');
  });

  it('ignores spacing and punctuation', () => {
    expect(nationalDigits('+27', '(082) 123-4567')).toBe('821234567');
  });

  it('leaves a bare national number alone', () => {
    expect(nationalDigits('+27', '821234567')).toBe('821234567');
  });
});

describe('toE164', () => {
  it('builds the stored form', () => {
    expect(toE164('+27', '082 123 4567')).toBe('+27821234567');
  });

  it('is idempotent on its own output', () => {
    const once = toE164('+27', '082 123 4567');
    expect(toE164('+27', once)).toBe(once);
  });

  it('returns empty rather than a lone plus when there is nothing to use', () => {
    expect(toE164('+27', '')).toBe('');
    expect(toE164('+27', '000')).toBe('');
  });
});

describe('phoneError', () => {
  it('accepts a real South African mobile', () => {
    expect(phoneError('+27', '082 123 4567')).toBeNull();
    expect(isValidPhone('+27', '082 123 4567')).toBe(true);
  });

  it('rejects too few digits and says how many were given', () => {
    const err = phoneError('+27', '082 123');
    expect(err).toContain('9 digits');
    expect(err).toContain('5');
  });

  it('rejects too many digits', () => {
    expect(phoneError('+27', '082 123 45678')).not.toBeNull();
  });

  it('asks for something when the box is empty', () => {
    expect(phoneError('+27', '   ')).toBe('Enter a phone number.');
  });

  it('counts against the country that is selected, not South Africa', () => {
    // 10 digits is right for the UK and wrong for South Africa.
    expect(phoneError('+44', '7400 123456')).toBeNull();
    expect(phoneError('+27', '7400 123456')).not.toBeNull();
  });

  it('accepts either length where a country has two', () => {
    expect(phoneError('+267', '71 123 456')).toBeNull();
    expect(phoneError('+267', '7112 3456')).toBeNull();
  });
});

describe('formatE164', () => {
  it('spaces a South African number the way it is written', () => {
    expect(formatE164('+27821234567')).toBe('+27 82 123 4567');
  });

  it('hands back anything it does not recognise unchanged', () => {
    expect(formatE164('+999123')).toBe('+999123');
  });
});

describe('countryFor', () => {
  it('finds a country by its dialling code', () => {
    expect(countryFor('+264').name).toBe('Namibia');
    expect(countryFor('+27').name).toBe('South Africa');
  });

  it('falls back to South Africa rather than returning nothing', () => {
    expect(countryFor('+999')).toBe(DEFAULT_COUNTRY);
    expect(countryFor('')).toBe(DEFAULT_COUNTRY);
  });

  it('does not match on a prefix of a longer code', () => {
    // +26 is not a country; +264 and +267 are. A startsWith match would
    // wrongly return one of them.
    expect(countryFor('+26')).toBe(DEFAULT_COUNTRY);
  });

  it('every listed country is findable by its own code', () => {
    for (const c of COUNTRIES) {
      expect(countryFor(c.code).code).toBe(c.code);
    }
  });
});

describe('shareLabelFor', () => {
  it('names the two outcomes that are not the resting state', () => {
    expect(shareLabelFor('copied')).toBe('Link copied');
    expect(shareLabelFor('failed')).toBe('Could not share');
  });

  it('returns to the caller’s own idle label', () => {
    expect(shareLabelFor('shared')).toBe('Share this one');
    expect(shareLabelFor('shared', 'Invite the team')).toBe('Invite the team');
    expect(shareLabelFor('', 'Invite the team')).toBe('Invite the team');
  });

  it('does not treat an unknown outcome as a failure', () => {
    expect(shareLabelFor('dismissed')).not.toBe('Could not share');
  });
});

describe('toE164Display', () => {
  it('adds the plus that auth.users stores without', () => {
    expect(toE164Display('27615142711')).toBe('+27615142711');
  });

  it('leaves a number that already has one alone', () => {
    expect(toE164Display('+27615142711')).toBe('+27615142711');
  });

  it('has nothing to show for nothing', () => {
    expect(toE164Display(null)).toBeNull();
    expect(toE164Display(undefined)).toBeNull();
    expect(toE164Display('')).toBeNull();
  });
});

describe('the country table itself', () => {
  it('every country accepts its own sample number', () => {
    // The samples are what people are shown in the input. If a country's nsn
    // lengths are wrong, its own example stops validating -- which is exactly
    // the typo nobody notices until someone in that country cannot sign in.
    for (const c of COUNTRIES) {
      expect(phoneError(c.code, c.sample), `${c.name} (${c.code})`).toBeNull();
    }
  });

  it('every sample round-trips to E.164 and back to a readable number', () => {
    for (const c of COUNTRIES) {
      const e164 = toE164(c.code, c.sample);
      expect(e164.startsWith(c.code), `${c.name} keeps its dialling code`).toBe(true);
      expect(c.nsn).toContain(e164.slice(c.code.length).length);
      expect(formatE164(e164)).toContain(c.code);
    }
  });

  it('has no duplicate dialling codes, which would shadow a country', () => {
    const codes = COUNTRIES.map((c) => c.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('gives every country at least one usable length', () => {
    for (const c of COUNTRIES) {
      expect(c.nsn.length, `${c.name} has lengths`).toBeGreaterThan(0);
      for (const n of c.nsn) expect(n).toBeGreaterThan(4);
    }
  });
});
