export const HOUSE_STYLES = ['workplace', 'mates'] as const;
export type HouseStyle = (typeof HOUSE_STYLES)[number];

export interface FairPlay {
  weekly: number | null;
  share: number | null;
}

const PRESETS: Record<HouseStyle, FairPlay> = {
  workplace: { weekly: 2, share: 40 },
  mates: { weekly: 6, share: null },
};

export function presetFor(style: HouseStyle): FairPlay {
  return { ...PRESETS[style] };
}

/**
 * Which switch position a team's numbers correspond to. A team whose numbers
 * match neither preset -- set by hand, or by a future screen -- reads as the
 * stricter one, because showing "mates" for settings that are not the mates
 * preset would tell an admin their limits are looser than they are.
 */
export function houseStyleOf(fair: FairPlay): HouseStyle {
  const mates = PRESETS.mates;
  return fair.weekly === mates.weekly && fair.share === mates.share ? 'mates' : 'workplace';
}
