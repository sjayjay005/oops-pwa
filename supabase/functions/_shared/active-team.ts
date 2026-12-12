// Which team a person is looking at.
//
// This mirrors private.my_team_id(): the team they chose, while that is still
// a real membership, otherwise their oldest. A bare "first active membership"
// returns whichever row Postgres hands back, which for anyone on two teams is
// a coin toss -- the fault 0033 fixed across thirteen SQL functions, and which
// lived on in the edge functions until a team's Giphy key kept going missing.

import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

export async function activeTeamOf(
  admin: SupabaseClient,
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
    if (stillOn?.team_id) return String(stillOn.team_id);
  }

  const { data: oldest } = await admin
    .from('member')
    .select('team_id')
    .eq('user_id', userId)
    .eq('active', true)
    .order('created_at')
    .limit(1)
    .maybeSingle();

  return oldest?.team_id ? String(oldest.team_id) : null;
}
