import { formatE164, isValidPhone, nationalDigits, phoneError, toE164 } from './phone';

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
