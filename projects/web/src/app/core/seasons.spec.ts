import { Season, Team, effectiveSeason, seasonCovers } from './team.service';

function season(over: Partial<Season>): Season {
  return {
    key: 's', name: 'S', tag: 't', note: 'n', accent: '#fff',
    starts_month: null, starts_day: null, ends_month: null, ends_day: null, sort: 0,
    ...over,
  };
}

const xmas = season({ key: 'xmas', starts_month: 12, starts_day: 1, ends_month: 12, ends_day: 26 });
const heritage = season({ key: 'heritage', starts_month: 9, starts_day: 24, ends_month: 9, ends_day: 24 });
const easter = season({ key: 'easter' }); // moves, so no range

function team(over: Partial<Team> = {}): Team {
  return {
    id: 't', name: 'Team', theme: 'zebra', second_window_hours: 48, monthly_cap_cents: 10000,
    season_key: null, season_auto: true, sound_on: true,
    giphy_enabled: false, giphy_rating: 'pg',
    ...over,
  } as Team;
}

describe('seasonCovers', () => {
  it('covers the first and last day of its range', () => {
    expect(seasonCovers(xmas, new Date('2026-12-01T12:00:00'))).toBe(true);
    expect(seasonCovers(xmas, new Date('2026-12-26T12:00:00'))).toBe(true);
  });

  it('stops the day after', () => {
    expect(seasonCovers(xmas, new Date('2026-12-27T12:00:00'))).toBe(false);
    expect(seasonCovers(xmas, new Date('2026-11-30T12:00:00'))).toBe(false);
  });

  it('handles a single-day season', () => {
    expect(seasonCovers(heritage, new Date('2026-09-24T08:00:00'))).toBe(true);
    expect(seasonCovers(heritage, new Date('2026-09-25T08:00:00'))).toBe(false);
  });

  it('never covers a season with no range, however it is asked', () => {
    expect(seasonCovers(easter, new Date('2026-04-05T12:00:00'))).toBe(false);
  });

  it('handles a range that wraps the new year', () => {
    const newYear = season({ starts_month: 12, starts_day: 28, ends_month: 1, ends_day: 2 });
    expect(seasonCovers(newYear, new Date('2026-12-31T12:00:00'))).toBe(true);
    expect(seasonCovers(newYear, new Date('2027-01-01T12:00:00'))).toBe(true);
    expect(seasonCovers(newYear, new Date('2026-07-01T12:00:00'))).toBe(false);
  });
});

describe('effectiveSeason', () => {
  const all = [xmas, easter, heritage];

  it('uses today on auto', () => {
    expect(effectiveSeason(team(), all, new Date('2026-12-10T12:00:00'))?.key).toBe('xmas');
  });

  it('falls back to the admin pick on auto when no season covers today', () => {
    const t = team({ season_auto: true, season_key: 'easter' });
    expect(effectiveSeason(t, all, new Date('2026-07-01T12:00:00'))?.key).toBe('easter');
  });

  it('ignores the calendar when auto is off', () => {
    const t = team({ season_auto: false, season_key: null });
    expect(effectiveSeason(t, all, new Date('2026-12-10T12:00:00'))).toBeNull();
  });

  it('honours the admin pick when auto is off, even out of its date', () => {
    const t = team({ season_auto: false, season_key: 'xmas' });
    expect(effectiveSeason(t, all, new Date('2026-07-01T12:00:00'))?.key).toBe('xmas');
  });

  it('is null with no team', () => {
    expect(effectiveSeason(null, all)).toBeNull();
  });
});
