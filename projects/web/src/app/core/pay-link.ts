export const PAYMENT_HOSTS = [
  'pos.snapscan.io',
  'www.snapscan.co.za',
  'zap.pe',
  'www.zapper.com',
  'pay.ozow.com',
  'www.ozow.com',
  'pay.yoco.com',
  'c.yoco.com',
  'www.payfast.co.za',
  'payf.st',
] as const;

export const PAYMENT_PROVIDERS = 'SnapScan, Zapper, Ozow, Yoco or PayFast';

/**
 * Mirrors the database's allowlist so a bad link is refused before the round
 * trip. The database is still the authority: this is the message, not the gate.
 */
export function isPaymentLink(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  return PAYMENT_HOSTS.some((h) => h === parsed.hostname) && parsed.pathname.length > 1;
}

export function payLinkError(url: string): string | null {
  if (!url.trim()) return null;
  if (!isPaymentLink(url.trim())) {
    return `That is not a payment provider Oops recognises. Use ${PAYMENT_PROVIDERS}.`;
  }
  return null;
}

export function isPayShapProxy(value: string): boolean {
  return /^[A-Za-z0-9+@._-]{3,40}$/.test(value.trim());
}
