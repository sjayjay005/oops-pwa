// Drains the push outbox.
//
// Web Push needs the message encrypted to the subscription's own keys and the
// request signed with VAPID. Postgres has no business doing either, so the
// database writes rows and this sends them.
//
// Called on a schedule, and by no API role: a member able to trigger a drain
// could time other people's notifications. Secrets:
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY   the pair
//   VAPID_SUBJECT                          a mailto: or https: for the sender
//   PUSH_CRON_SECRET                       what the caller must present

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import webpush from 'https://esm.sh/web-push@3.6.7';

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// A shared secret compared with !== leaks its prefix through timing. The
// window is tiny behind HTTPS on the public internet, but a constant-time
// compare costs nothing and removes the argument.
async function sameSecret(given: string | null, expected: string): Promise<boolean> {
  if (!given) return false;
  const digest = async (s: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  // Not the anon key and not a user's token: this is a scheduled job, so it
  // carries its own shared secret and nothing else can run it.
  const expected = Deno.env.get('PUSH_CRON_SECRET');
  if (!expected || !(await sameSecret(req.headers.get('x-cron-secret'), expected))) {
    return json({ error: 'Not for you' }, 401);
  }

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const pub = Deno.env.get('VAPID_PUBLIC_KEY');
  const priv = Deno.env.get('VAPID_PRIVATE_KEY');
  const subject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:oops@example.com';
  if (!url || !serviceKey || !pub || !priv) {
    console.error('send-push is missing one of its secrets');
    return json({ error: 'Not configured' }, 500);
  }

  webpush.setVapidDetails(subject, pub, priv);
  const admin = createClient(url, serviceKey);

  // A bounded batch: a backlog should drain over several runs rather than hold
  // one invocation open until it times out.
  const { data: rows, error } = await admin
    .from('push_outbox')
    .select('id, member_id, user_id, title, body, url')
    .is('sent_at', null)
    // A day old is no longer news, and bounding the window means a row left
    // unsent for a real reason stops being retried rather than looping.
    .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
    .order('created_at')
    .limit(50);
  if (error) {
    console.error('outbox read failed:', error.message);
    return json({ error: 'Could not read the outbox' }, 500);
  }
  if (!rows?.length) return json({ sent: 0, gone: 0 }, 200);

  let sent = 0;
  let gone = 0;

  for (const row of rows) {
    // Every device belonging to the person, not to the membership. Someone on
    // two teams has one phone, and a notification from either team has to
    // reach it (0035).
    const { data: subs, error: subsError } = await admin
      .from('push_subscription')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', row.user_id);

    // A failed read is not the same as "this person has no phone". Leaving
    // sent_at null lets the next run try again; marking it done would lose the
    // notification for good on a momentary blip.
    if (subsError) {
      console.error('subscription read failed:', subsError.message);
      await admin
        .from('push_outbox')
        .update({ error: `could not read subscriptions: ${subsError.message}` })
        .eq('id', row.id);
      continue;
    }

    if (!subs?.length) {
      // Nothing to send to. Mark it done rather than retry it forever.
      await admin
        .from('push_outbox')
        .update({ sent_at: new Date().toISOString(), error: 'no subscription' })
        .eq('id', row.id);
      continue;
    }

    const payload = JSON.stringify({
      notification: {
        title: row.title,
        body: row.body,
        icon: 'icons/icon-192x192.png',
        badge: 'icons/icon-96x96.png',
        data: { url: row.url ?? '/home' },
      },
    });

    let delivered = false;
    let refused = false;
    for (const s of subs) {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
        );
        delivered = true;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        // 404 and 410 mean the browser threw the subscription away. Keeping it
        // would make every later send fail against a device that is gone.
        if (status === 404 || status === 410) {
          await admin.from('push_subscription').delete().eq('id', s.id);
          gone += 1;
        } else {
          console.error(`push failed (${status ?? 'no status'})`);
          refused = true;
        }
      }
    }

    // Done only when it actually went, or when every device refused it
    // permanently. A transient refusal stays unsent so the next run retries.
    if (!delivered && refused) {
      await admin
        .from('push_outbox')
        .update({ error: 'a device refused it; will try again' })
        .eq('id', row.id);
      continue;
    }

    const { error: doneError } = await admin
      .from('push_outbox')
      .update({
        sent_at: new Date().toISOString(),
        error: delivered ? null : 'no device accepted it',
      })
      .eq('id', row.id);
    // The notification already went out. Failing to record that risks sending
    // it twice on the next run, which is worth a loud log.
    if (doneError) console.error(`could not mark ${row.id} sent:`, doneError.message);
    if (delivered) sent += 1;
  }

  return json({ sent, gone, considered: rows.length }, 200);
});
