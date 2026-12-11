// Supabase "Send SMS" auth hook -> Africa's Talking.
//
// Supabase calls this with the user and the one-time PIN it generated. We verify
// the request really came from Supabase, then hand the PIN to Africa's Talking.
//
// Required secrets (set with `supabase secrets set`, never committed):
//   SEND_SMS_HOOK_SECRET  the hook secret Supabase shows when you register the
//                         hook, in the form v1,whsec_<base64>
//   AT_API_KEY            Africa's Talking API key
//   AT_USERNAME           Africa's Talking username ("sandbox" for their test env)
// Optional:
//   AT_SENDER_ID          registered alphanumeric sender ID or short code. South
//                         African networks generally require one; without it
//                         Africa's Talking sends from a shared pool and may
//                         reject with status 402 InvalidSenderId.
//   AT_BASE_URL           override the endpoint entirely.

import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0';

const PRODUCTION = 'https://api.africastalking.com/version1/messaging';
const SANDBOX = 'https://api.sandbox.africastalking.com/version1/messaging';

/** Africa's Talking per-recipient statusCode values that mean "on its way". */
const ACCEPTED = new Set([100, 101, 102]);

interface SendSmsPayload {
  user: { id: string; phone?: string | null };
  sms: { otp: string };
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Supabase stores phone numbers as bare digits; Africa's Talking wants E.164. */
function toE164(phone: string) {
  const digits = phone.replace(/[^0-9]/g, '');
  return `+${digits}`;
}

function required(name: string) {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`Missing secret ${name}`);
  return v;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  // Read the raw body: the signature covers the exact bytes, so it must not be
  // re-serialised before verification.
  const raw = await req.text();

  let payload: SendSmsPayload;
  try {
    const secret = required('SEND_SMS_HOOK_SECRET');
    const wh = new Webhook(secret.replace('v1,whsec_', ''));
    const headers = Object.fromEntries(req.headers);
    payload = wh.verify(raw, headers) as SendSmsPayload;
  } catch (e) {
    // Refuse anything we cannot attribute to Supabase. Otherwise this endpoint
    // is a free SMS gateway for whoever finds the URL.
    console.error('hook signature rejected:', e instanceof Error ? e.message : e);
    return json({ error: 'Invalid signature' }, 401);
  }

  const phone = payload.user?.phone;
  const otp = payload.sms?.otp;
  if (!phone || !otp) return json({ error: 'Payload missing phone or otp' }, 400);

  let apiKey: string, username: string;
  try {
    apiKey = required('AT_API_KEY');
    username = required('AT_USERNAME');
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    return json({ error: 'SMS provider is not configured' }, 500);
  }

  const senderId = Deno.env.get('AT_SENDER_ID');
  const endpoint =
    Deno.env.get('AT_BASE_URL') ?? (username === 'sandbox' ? SANDBOX : PRODUCTION);

  const form = new URLSearchParams({
    username,
    to: toE164(phone),
    message: `Your Oops PIN is ${otp}. It expires shortly. Ops, I did it again.`,
  });
  if (senderId) form.set('from', senderId);

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apiKey,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: form,
    });
  } catch (e) {
    console.error('africastalking unreachable:', e instanceof Error ? e.message : e);
    return json({ error: 'Could not reach the SMS provider' }, 502);
  }

  const bodyText = await res.text();
  if (!res.ok) {
    // Never log bodyText at a level that could carry the PIN back out; the
    // provider echoes the recipient but not the message, so status plus the
    // provider's own error text is the useful part.
    console.error(`africastalking HTTP ${res.status}: ${bodyText}`);
    return json({ error: `SMS provider returned ${res.status}` }, 502);
  }

  // A 200 does not mean delivery: Africa's Talking reports per-recipient status
  // inside the body, so a bad sender ID or empty balance arrives as HTTP 200.
  let recipients: Array<{ statusCode?: number; status?: string; number?: string }> = [];
  try {
    recipients = JSON.parse(bodyText)?.SMSMessageData?.Recipients ?? [];
  } catch {
    console.error('africastalking returned non-JSON:', bodyText);
    return json({ error: 'Unreadable response from SMS provider' }, 502);
  }

  const accepted = recipients.filter((r) => ACCEPTED.has(Number(r.statusCode)));
  if (accepted.length === 0) {
    const detail = recipients.map((r) => `${r.statusCode} ${r.status}`).join('; ') || 'no recipients';
    console.error(`africastalking rejected the message: ${detail}`);
    return json({ error: `SMS not accepted: ${detail}` }, 502);
  }

  console.log(`PIN sent, africastalking status ${accepted[0].status}`);
  return json({}, 200);
});
