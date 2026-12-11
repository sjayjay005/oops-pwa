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
      // The browser calls this directly from the app's origin.
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'authorization, content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
    },
  });
}

interface Body {
  q?: string;
  limit?: number;
}

Deno.serve(async (req) => {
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

  // Two clients on purpose. The caller's token identifies them and nothing
  // more; the service role reads the key and is never given their input.
  const asCaller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: auth } },
  });
  const { data: me, error: meError } = await asCaller
    .from('member')
    .select('team_id')
    .limit(1)
    .maybeSingle();
  if (meError || !me) return json({ error: 'You are not on a team' }, 403);

  const admin = createClient(url, serviceKey);
  const [{ data: secret }, { data: team }] = await Promise.all([
    admin.from('team_secret').select('giphy_key').eq('team_id', me.team_id).maybeSingle(),
    admin.from('team').select('giphy_rating').eq('id', me.team_id).maybeSingle(),
  ]);

  const key = secret?.giphy_key;
  if (!key) return json({ error: 'Giphy is not set up for your team' }, 409);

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

  let res: Response;
  try {
    res = await fetch(endpoint);
  } catch (e) {
    console.error('giphy unreachable:', e instanceof Error ? e.message : e);
    return json({ error: 'Could not reach Giphy' }, 502);
  }

  if (!res.ok) {
    // Never echo the body: the request carried the key, and Giphy's errors
    // sometimes quote the request back.
    console.error(`giphy HTTP ${res.status}`);
    return json({ error: `Giphy returned ${res.status}` }, 502);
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

  return json({ gifs, rating }, 200);
});
