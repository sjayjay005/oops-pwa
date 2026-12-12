// Giphy proxy, per docs/requirements.md CG-5 and CG-7.
//
// CG-7: "Giphy calls go through the app's API so the key stays on the server."
// The key lives in team_secret, a table with RLS on and no policy, so no API
// role can read it. This function holds the service role, which bypasses RLS,
// and is the only way it is ever read.
//
// The caller's own JWT is used to work out which team they are on, so a member
// can only ever spend their own team's Giphy quota. Passing a team id in would
// let anyone borrow another team's key.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const GIPHY = 'https://api.giphy.com/v1/gifs';

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      // The browser calls this from the app's origin, so the preflight has to
      // allow every header supabase-js actually sends -- not just the obvious
      // two. It always adds apikey and x-client-info, and newer versions add
      // x-supabase-api-version. A preflight that answers 200 while omitting
      // one of them is rejected by the browser, which then never sends the
      // real request: the app reports "failed to send", the function logs
      // nothing, and curl is no help because it ignores CORS entirely.
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers':
        'authorization, content-type, apikey, x-client-info, x-supabase-api-version',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
    },
  });
}

interface Body {
  q?: string;
  limit?: number;
}

/**
 * The real work. Wrapped below in a deadline, because a gateway 504 says only
 * that nothing came back -- not which step never returned, which is the one
 * thing worth knowing.
 */
async function handle(req: Request, stage: (s: string) => void): Promise<Response> {
  stage('entered');

  if (req.method === 'OPTIONS') return json({}, 200);
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return json({ error: 'Sign in first' }, 401);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) {
    console.error('function is missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    return json({ error: 'Not configured' }, 500);
  }

  // One client, holding the service role, and the caller's token validated
  // explicitly. The previous version built a second client from the anon key
  // and leaned on RLS to find the member row, which failed the same way --
  // "you are not on a team" -- whether the token was bad, the anon key was
  // missing, or the person really had no team. Three faults, one message, and
  // no way to tell them apart from the app.
  // No session persistence or token refresh: this client lives for one
  // request, and a background refresh timer keeps the function alive.
  stage('env read');
  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  stage('client made');

  // The gateway verifies the JWT's signature before this function runs -- it
  // is deployed without --no-verify-jwt -- so the claims can be read directly.
  // Calling auth.getUser() here was an extra network round trip on every
  // search, and a request that never came back took the whole function with
  // it: boots and shutdowns in the logs, no error, and a 504 at the browser.
  let userId: string;
  try {
    const payload = JSON.parse(atob(auth.slice('Bearer '.length).split('.')[1]));
    userId = payload.sub;
    if (!userId) throw new Error('no sub');
  } catch {
    return json({ error: 'Your session has expired. Sign in again.' }, 401);
  }

  stage('jwt decoded');
  const { data: me, error: meError } = await admin
    .from('member')
    .select('team_id')
    .eq('user_id', userId)
    .eq('active', true)
    .limit(1)
    .maybeSingle();
  if (meError) {
    console.error('member lookup failed:', meError.message);
    return json({ error: 'Could not work out which team you are on' }, 500);
  }
  stage('member found');
  if (!me) return json({ error: 'You are not on a team' }, 403);

  const [{ data: secret }, { data: team }] = await Promise.all([
    admin.from('team_secret').select('giphy_key').eq('team_id', me.team_id).maybeSingle(),
    admin.from('team').select('giphy_rating').eq('id', me.team_id).maybeSingle(),
  ]);

  stage('secret read');
  const key = secret?.giphy_key;
  if (!key) {
    return json({ error: 'No Giphy key is saved for your team yet. Add one in Team theme.' }, 409);
  }

  let body: Body = {};
  try {
    body = (await req.json()) as Body;
  } catch {
    // An empty body is a request for trending, which is the sensible default.
  }

  const q = (body.q ?? '').trim();
  const limit = Math.min(Math.max(Number(body.limit) || 24, 1), 50);
  const rating = team?.giphy_rating ?? 'pg';

  const endpoint = q
    ? `${GIPHY}/search?api_key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}` +
      `&limit=${limit}&rating=${encodeURIComponent(rating)}&bundle=messaging_non_clips`
    : `${GIPHY}/trending?api_key=${encodeURIComponent(key)}` +
      `&limit=${limit}&rating=${encodeURIComponent(rating)}&bundle=messaging_non_clips`;

  // Bounded, so a slow Giphy cannot hold the function open until the gateway
  // gives up. A timeout the caller can act on beats a 504 that says nothing.
  let res: Response;
  const cancel = new AbortController();
  const timer = setTimeout(() => cancel.abort(), 8000);
  try {
    stage('calling giphy');
    res = await fetch(endpoint, { signal: cancel.signal });
    stage(`giphy answered ${res.status}`);
  } catch (e) {
    const aborted = e instanceof DOMException && e.name === 'AbortError';
    console.error('giphy unreachable:', aborted ? 'timed out' : e);
    return json(
      { error: aborted ? 'Giphy took too long to answer. Try again.' : 'Could not reach Giphy' },
      502,
    );
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    // Never echo Giphy's body: the request carried the key and its errors can
    // quote the request back. The status alone is enough to act on.
    console.error(`giphy HTTP ${res.status}`);
    const why =
      res.status === 401 || res.status === 403
        ? 'Giphy rejected the key. Check it in Team theme.'
        : res.status === 429
          ? 'Giphy is rate limiting this key. Try again shortly.'
          : `Giphy returned ${res.status}.`;
    return json({ error: why }, 502);
  }

  const payload = await res.json();
  // Only what the picker needs. The app stores the URL, not the file (CG-7).
  const gifs = (payload?.data ?? []).map((g: Record<string, never>) => {
    const images = (g as Record<string, Record<string, Record<string, string>>>)['images'];
    return {
      id: (g as unknown as { id: string }).id,
      title: (g as unknown as { title: string }).title,
      preview: images?.['fixed_width_downsampled']?.['url'] ?? images?.['fixed_width']?.['url'],
      url: images?.['fixed_width']?.['url'],
    };
  }).filter((g: { url?: string }) => Boolean(g.url));

  stage(`returning ${gifs.length}`);
  return json({ gifs, rating }, 200);
}

Deno.serve(async (req) => {
  const t0 = Date.now();
  let last = 'start';
  const stage = (s: string) => {
    last = s;
    console.log(`giphy: ${s} +${Date.now() - t0}ms`);
  };

  // Shorter than the gateway's own patience, so the answer comes from here --
  // naming the step -- rather than arriving as a bare 504.
  //
  // The handle must be cleared when the work finishes first. Left running, the
  // timer fires long after the response has gone and logs a timeout that never
  // happened -- which is exactly what sent me chasing a stall that was really a
  // fast 401 -- and it keeps the isolate alive past its work, which the runtime
  // is entitled to kill.
  let timer: number | undefined;
  const deadline = new Promise<Response>((resolve) => {
    timer = setTimeout(() => {
      console.error(`giphy: timed out after ${last}`);
      resolve(json({ error: `Giphy search stalled after: ${last}` }, 504));
    }, 15000);
  });

  try {
    return await Promise.race([handle(req, stage), deadline]);
  } catch (e) {
    console.error(`giphy: threw after ${last}:`, e instanceof Error ? e.message : e);
    return json({ error: `Giphy search failed after: ${last}` }, 500);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
});
