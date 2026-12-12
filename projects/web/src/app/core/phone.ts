/**
 * One place for phone numbers, so sign-in and the admin form cannot disagree
 * about what a valid number is or what gets stored.
 *
 * Stored form is E.164: a plus, the country code, then the national number with
 * no leading zero, no spaces. auth.users holds the same digits without the plus,
 * which is why the link triggers in migration 0004 compare on digits alone.
 */

export interface Country {
  /** Dialling code, with the plus. */
  code: string;
  flag: string;
  name: string;
  /** Digits in the national number, after any trunk zero is dropped. */
  nsn: number[];
  /** Shown in the input, in the local habit, zero and all. */
  sample: string;
}

const SOUTH_AFRICA: Country = {
  code: '+27',
  flag: '🇿🇦',
  name: 'South Africa',
  nsn: [9],
  sample: '082 123 4567',
};

export const COUNTRIES: Country[] = [
  SOUTH_AFRICA,
  { code: '+264', flag: '🇳🇦', name: 'Namibia', nsn: [8, 9], sample: '081 123 4567' },
  { code: '+267', flag: '🇧🇼', name: 'Botswana', nsn: [7, 8], sample: '71 123 456' },
  { code: '+263', flag: '🇿🇼', name: 'Zimbabwe', nsn: [9], sample: '71 123 4567' },
  { code: '+260', flag: '🇿🇲', name: 'Zambia', nsn: [9], sample: '95 123 4567' },
  { code: '+258', flag: '🇲🇿', name: 'Mozambique', nsn: [9], sample: '82 123 4567' },
  { code: '+266', flag: '🇱🇸', name: 'Lesotho', nsn: [8], sample: '5012 3456' },
  { code: '+268', flag: '🇸🇿', name: 'Eswatini', nsn: [8], sample: '7612 3456' },
  { code: '+254', flag: '🇰🇪', name: 'Kenya', nsn: [9], sample: '712 123456' },
  { code: '+234', flag: '🇳🇬', name: 'Nigeria', nsn: [8, 10], sample: '802 123 4567' },
  { code: '+44', flag: '🇬🇧', name: 'United Kingdom', nsn: [10], sample: '7400 123456' },
  { code: '+1', flag: '🇺🇸', name: 'United States', nsn: [10], sample: '202 555 0147' },
];

export const DEFAULT_COUNTRY: Country = SOUTH_AFRICA;

function groupsFor(length: number): number[] {
  if (length === 9) return [2, 3, 4];
  if (length === 10) return [3, 3, 4];
  return [3, 4];
}

export function countryFor(code: string): Country {
  return COUNTRIES.find((c) => c.code === code) ?? DEFAULT_COUNTRY;
}

/**
 * The national number, from whatever someone typed. Strips the three things
 * people actually type: a trunk zero (082...), the dialling code typed into the
 * number box (+27 82... or 2782...), and any spacing or punctuation.
 */
export function nationalDigits(dial: string, input: string): string {
  const code = dial.replace(/\D/g, '');
  let digits = (input ?? '').replace(/\D/g, '');
  if (code && digits.startsWith(code) && digits.length > code.length) {
    digits = digits.slice(code.length);
  }
  return digits.replace(/^0+/, '');
}

/** E.164, or an empty string when there is nothing usable to build one from. */
export function toE164(dial: string, input: string): string {
  const national = nationalDigits(dial, input);
  return national ? `${dial}${national}` : '';
}

/** Spaced the way the country writes it, for reading back to someone. */
export function formatE164(e164: string): string {
  const country = COUNTRIES.find((c) => e164.startsWith(c.code));
  if (!country) return e164;
  const national = e164.slice(country.code.length);
  const groups = groupsFor(national.length);
  const out: string[] = [];
  let i = 0;
  for (const g of groups) {
    if (i >= national.length) break;
    out.push(national.slice(i, i + g));
    i += g;
  }
  if (i < national.length) out.push(national.slice(i));
  return `${country.code} ${out.join(' ')}`;
}

/**
 * Why a number is not usable, or null when it is. A message rather than a
 * boolean: every caller needs to say what is wrong, and they should all say it
 * the same way.
 */
export function phoneError(dial: string, input: string): string | null {
  if (!(input ?? '').trim()) return 'Enter a phone number.';
  const country = countryFor(dial);
  const national = nationalDigits(dial, input);
  if (!national) return 'Enter a phone number.';
  if (!/^\d+$/.test(national)) return 'Numbers only.';

  const expected = country.nsn;
  if (!expected.includes(national.length)) {
    const want = expected.join(' or ');
    return `A ${country.name} number has ${want} digits after ${country.code}. That one has ${national.length}.`;
  }
  // E.164 caps the whole thing at 15 digits including the country code.
  if (`${dial}${national}`.replace(/\D/g, '').length > 15) return 'That number is too long.';
  return null;
}

export function isValidPhone(dial: string, input: string): boolean {
  return phoneError(dial, input) === null;
}

export function shareLabelFor(how: string, idle = 'Share this one'): string {
  if (how === 'copied') return 'Link copied';
  if (how === 'failed') return 'Could not share';
  return idle;
}

export function toE164Display(raw: string | null | undefined): string | null {
  if (!raw) return null;
  return raw.startsWith('+') ? raw : `+${raw}`;
}
