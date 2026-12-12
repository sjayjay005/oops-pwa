// Searches Pexels for a team background.
//
// The API key stays here. Pexels bills per key and a key in the bundle is a
// key anyone can lift, so the browser never sees it -- the same reasoning as
// the giphy function (CG-7).
//
// Unlike giphy, the team is resolved the way private.my_team_id() resolves it:
// the chosen team first, falling back to the oldest membership. A bare
// "first active membership" lookup picks an arbitrary team for anyone on two,
// which is the fault 0033 fixed across thirteen SQL functions.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const PEXELS = 'https://api.pexels.com/v1/search';

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers':
        'authorization, content-type, apikey, x-client-info, x-supabase-api-version',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
    },
  });
}

interface PexelsPhoto {
  id: number;
  alt: string;
  width: number;
  height: number;
  photographer: string;
  photographer_url: string;
  src: { large2x: string; medium: string };
}

// A background is drawn with `cover`, so anything far off a phone's shape has
// most of itself cropped away, the photographer's subject included. Pexels has
// no aspect-ratio filter, only orientation, and "portrait" there spans
// everything from 3:4 to 9:21. So the shape is decided here.
//
// 1.4 is a little taller than 3:4; 2.4 is a little taller than a modern phone.
// Below MIN_WIDTH a photo is visibly soft once it covers a large screen.
const MIN_RATIO = 1.4;
const MAX_RATIO = 2.4;
const MIN_WIDTH = 1080;

function fitsAPhone(photo: PexelsPhoto): boolean {
  if (photo.width < MIN_WIDTH) return false;
  const ratio = photo.height / photo.width;
  return ratio >= MIN_RATIO && ratio <= MAX_RATIO;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return json({}, 200);
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return json({ error: 'Sign in first' }, 401);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const pexelsKey = Deno.env.get('PEXELS_API_KEY');
  if (!url || !serviceKey) {
    console.error('pexels is missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    return json({ error: 'Not configured' }, 500);
  }
  if (!pexelsKey) {
    return json({ error: 'No Pexels key is set up yet. Ask whoever runs Oops.' }, 503);
  }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // The gateway has already verified the signature, so the claims can be read
  // without a round trip back to auth.
  let userId: string;
  try {
    const segment = auth.slice('Bearer '.length).split('.')[1];
    const payload = JSON.parse(atob(segment)) as { sub?: string };
    if (!payload.sub) throw new Error('no sub');
    userId = payload.sub;
  } catch {
    return json({ error: 'Your session has expired. Sign in again.' }, 401);
  }

  const teamId = await activeTeamOf(admin, userId);
  if (!teamId) return json({ error: 'You are not on a team' }, 403);

  const body = (await req.json().catch(() => ({}))) as { q?: string };
  const q = (body.q ?? '').trim();
  if (!q) return json({ photos: [] }, 200);

  // 80 is the most Pexels returns in one page. Asking for the maximum and
  // keeping what fits beats asking for 24 and showing six.
  const query = new URLSearchParams({
    query: q,
    per_page: '80',
    orientation: 'portrait',
    size: 'large',
  });

  const response = await fetch(`${PEXELS}?${query.toString()}`, {
    headers: { Authorization: pexelsKey },
  });

  if (!response.ok) {
    console.error(`pexels returned ${response.status}`);
    if (response.status === 429) {
      return json({ error: 'Pexels is rate limiting us. Try again shortly.' }, 429);
    }
    return json({ error: 'Could not reach Pexels' }, 502);
  }

  const payload = (await response.json()) as { photos?: PexelsPhoto[] };
  const found = payload.photos ?? [];
  const photos = found
    .filter(fitsAPhone)
    .slice(0, 24)
    .map((p) => ({
      id: String(p.id),
      alt: p.alt || 'Photograph',
      url: p.src.large2x,
      preview: p.src.medium,
      credit: p.photographer,
      link: p.photographer_url,
      width: p.width,
      height: p.height,
    }));

  // The counts let the app tell "nothing matched that word" apart from
  // "plenty matched, none the right shape", which are different things to a
  // person staring at an empty grid.
  return json({ photos, found: found.length, kept: photos.length }, 200);
});

async function activeTeamOf(
  admin: ReturnType<typeof createClient>,
  userId: string,
): Promise<string | null> {
  const { data: chosen } = await admin
    .from('active_team')
    .select('team_id')
    .eq('user_id', userId)
    .maybeSingle();

  if (chosen?.team_id) {
    const { data: stillOn } = await admin
      .from('member')
      .select('team_id')
      .eq('user_id', userId)
      .eq('team_id', chosen.team_id)
      .eq('active', true)
      .maybeSingle();
    if (stillOn) return stillOn.team_id as string;
  }

  const { data: oldest } = await admin
    .from('member')
    .select('team_id')
    .eq('user_id', userId)
    .eq('active', true)
    .order('created_at')
    .limit(1)
    .maybeSingle();

  return (oldest?.team_id as string | undefined) ?? null;
}
