import { describe, expect, it } from 'vitest';
import { PAYMENT_HOSTS, isPayShapProxy, isPaymentLink, payLinkError } from './pay-link';

describe('isPaymentLink', () => {
  it('accepts every host on the list, with a path', () => {
    for (const host of PAYMENT_HOSTS) {
      expect(isPaymentLink(`https://${host}/abc123`), host).toBe(true);
    }
  });

  it('refuses anything not on the list', () => {
    expect(isPaymentLink('https://evil.example/pay')).toBe(false);
    expect(isPaymentLink('https://paypal.com/x')).toBe(false);
  });

  it('refuses a lookalike host that merely contains an allowed one', () => {
    // The whole point of the allowlist: snapscan.io.evil.com must not pass.
    expect(isPaymentLink('https://pos.snapscan.io.evil.com/x')).toBe(false);
    expect(isPaymentLink('https://evil.com/pos.snapscan.io/x')).toBe(false);
    expect(isPaymentLink('https://notpos.snapscan.io/x')).toBe(false);
  });

  it('refuses plain http, because a payment page is not for sniffing', () => {
    expect(isPaymentLink('http://pos.snapscan.io/abc')).toBe(false);
  });

  it('refuses a bare host with nothing to pay', () => {
    expect(isPaymentLink('https://pos.snapscan.io')).toBe(false);
    expect(isPaymentLink('https://pos.snapscan.io/')).toBe(false);
  });

  it('refuses javascript and data urls outright', () => {
    expect(isPaymentLink('javascript:alert(1)')).toBe(false);
    expect(isPaymentLink('data:text/html,<script>')).toBe(false);
  });

  it('is quiet about an empty box but explains a wrong one', () => {
    expect(payLinkError('')).toBeNull();
    expect(payLinkError('   ')).toBeNull();
    expect(payLinkError('https://evil.example/pay')).toContain('SnapScan');
  });
});

describe('isPayShapProxy', () => {
  it('takes a phone number or a ShapID', () => {
    expect(isPayShapProxy('+27615142711')).toBe(true);
    expect(isPayShapProxy('thabo@shap')).toBe(true);
  });

  it('refuses something too short, or with spaces and punctuation', () => {
    expect(isPayShapProxy('ab')).toBe(false);
    expect(isPayShapProxy('pay me now')).toBe(false);
    expect(isPayShapProxy('<script>')).toBe(false);
  });
});
