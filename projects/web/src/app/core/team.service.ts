import { Injectable, inject } from '@angular/core';
import { functionError } from './fines.service';
import { FineSound, SoundService, isFineSound } from './sound.service';
import { SupabaseService } from './supabase.service';
import { Member } from './fines.service';

export const PROBLEM_AREAS = [
  'fines',
  'payments',
  'notifications',
  'signing in',
  'something else',
] as const;
export type ProblemArea = (typeof PROBLEM_AREAS)[number];

const APP_VERSION = 'web';

export const RSVP_ANSWERS = ['going', 'maybe', 'out'] as const;
export type RsvpAnswer = (typeof RSVP_ANSWERS)[number];

export function isRsvpAnswer(value: string | null): value is RsvpAnswer {
  return value !== null && RSVP_ANSWERS.some((a) => a === value);
}

export interface RollRow {
  member_id: string;
  display_name: string;
  answer: RsvpAnswer | null;
  attended: boolean | null;
}

export const AWARDS = ['most_wanted', 'sheriff', 'clean_sheet'] as const;
export type Award = (typeof AWARDS)[number];

export function isAward(value: string): value is Award {
  return AWARDS.some((a) => a === value);
}

export const AWARD_TITLES: Record<Award, string> = {
  most_wanted: 'Most Wanted',
  sheriff: 'The Sheriff',
  clean_sheet: 'Clean Sheet',
};

export interface SeasonResult {
  id: string;
  label: string;
  award: Award;
  who: string;
  stat: number;
  decidedAt: string;
}

export interface Announcement {
  id: string;
  body: string;
  created_at: string;
  author: string;
}

export interface AuditRow {
  at: string;
  actor: string;
  action: string;
  targetKind: string;
  reason: string;
}

export interface JoinCode {
  code: string;
  expiresAt: string;
}

export interface CodeLookup {
  teamName: string;
  alreadyMember: boolean;
}

export interface Photo {
  id: string;
  alt: string;
  url: string;
  preview: string;
  credit: string;
  link: string;
  width: number;
  height: number;
}

export interface PhotoResults {
  photos: Photo[];
  found: number;
}

const PHOTO_TEXT_FIELDS = ['id', 'alt', 'url', 'preview', 'credit', 'link'] as const;
const PHOTO_SIZE_FIELDS = ['width', 'height'] as const;

function isPhoto(value: unknown): value is Photo {
  if (typeof value !== 'object' || value === null) return false;
  const text = PHOTO_TEXT_FIELDS.every(
    (f) => f in value && typeof Reflect.get(value, f) === 'string',
  );
  const sizes = PHOTO_SIZE_FIELDS.every(
    (f) => f in value && typeof Reflect.get(value, f) === 'number',
  );
  return text && sizes;
}

function photosFrom(payload: unknown): PhotoResults {
  if (typeof payload !== 'object' || payload === null || !('photos' in payload)) {
    return { photos: [], found: 0 };
  }
  const raw: unknown = payload.photos;
  const photos = Array.isArray(raw) ? raw.filter(isPhoto) : [];
  const found =
    'found' in payload && typeof payload.found === 'number' ? payload.found : photos.length;
  return { photos, found };
}

export const THEMES = ['zebra', 'lion', 'leopard', 'elephant', 'rhino', 'buffalo'] as const;

export const DEFAULT_THEME: Theme = 'zebra';

export const GIPHY_RATINGS = ['g', 'pg', 'pg-13', 'r'] as const;
export type GiphyRating = (typeof GIPHY_RATINGS)[number];

export function isGiphyRating(value: string | null): value is GiphyRating {
  return value !== null && GIPHY_RATINGS.some((r) => r === value);
}

export function isTheme(value: string): value is Theme {
  return THEMES.some((t) => t === value);
}
export type Theme = (typeof THEMES)[number];

export interface Team {
  id: string;
  name: string;
  theme: Theme;
  second_window_hours: number;
  discreet_push: boolean;
  monthly_cap_cents: number;
  season_key: string | null;
  season_auto: boolean;
  sound_on: boolean;
  /** Whether a Giphy key exists, without revealing it (CG-5). */
  giphy_enabled: boolean;
  giphy_rating: 'g' | 'pg' | 'pg-13' | 'r';
  fine_sound: FineSound;
  pay_link: string | null;
  payshap_proxy: string | null;
  join_code: string | null;
  join_code_expires_at: string | null;
  per_target_weekly_limit: number | null;
  max_share_percent: number | null;
  background_url: string | null;
  background_credit: string | null;
  background_link: string | null;
  bank_name: string | null;
  account_name: string | null;
  account_number: string | null;
  branch_code: string | null;
  pay_reference_prefix: string | null;
  rulebook: string | null;
}

export interface Membership {
  team_id: string;
  name: string;
  role: 'member' | 'treasurer' | 'admin';
  theme: Theme;
  is_active: boolean;
}

export interface PotEntry {
  id: string;
  direction: 'in' | 'out';
  amount_cents: number;
  description: string;
  occurred_on: string;
  receipt_path: string | null;
  recorder: { display_name: string } | null;
  approver: { display_name: string } | null;
}

export interface Season {
  key: string;
  name: string;
  tag: string;
  note: string;
  accent: string | null;
  starts_month: number | null;
  starts_day: number | null;
  ends_month: number | null;
  ends_day: number | null;
  sort: number;
}

const MODE_KEY = 'oops.mode';

/**
 * Whether a season covers a given day. Month-and-day rather than dates,
 * because a season recurs; a range that wraps the new year (none yet, but
 * nothing stops one) is handled by comparing month-day as a number.
 */
export function seasonCovers(s: Season, on: Date): boolean {
  if (s.starts_month === null || s.ends_month === null) return false;
  const md = (m: number, d: number) => m * 100 + d;
  const today = md(on.getMonth() + 1, on.getDate());
  const from = md(s.starts_month, s.starts_day ?? 1);
  const to = md(s.ends_month, s.ends_day ?? 31);
  return from <= to ? today >= from && today <= to : today >= from || today <= to;
}

/** The season actually in force: the admin's pick, or today's if set to auto. */
export function effectiveSeason(team: Team | null, seasons: Season[], on = new Date()): Season | null {
  if (!team) return null;
  if (team.season_auto) {
    const dated = seasons.find((s) => seasonCovers(s, on));
    if (dated) return dated;
  }
  return seasons.find((s) => s.key === team.season_key) ?? null;
}

export interface Meeting {
  id: string;
  starts_at: string;
  place: string | null;
  repeat_rule: string | null;
  done_at: string | null;
}

@Injectable({ providedIn: 'root' })
export class TeamService {
  private readonly supabase = inject(SupabaseService);
  private readonly sounds = inject(SoundService);
  private get db() {
    return this.supabase.client;
  }

  /** RLS limits this to the caller's own team, so no filter is needed. */
  async team(): Promise<Team | null> {
    const { data, error } = await this.db
      .from('team')
      .select(
        'id, name, theme, second_window_hours, discreet_push, monthly_cap_cents, season_key, season_auto, sound_on, giphy_enabled, giphy_rating, fine_sound, pay_link, payshap_proxy, join_code, join_code_expires_at, per_target_weekly_limit, max_share_percent, background_url, background_credit, background_link, bank_name, account_name, account_number, branch_code, pay_reference_prefix, rulebook',
      )
      .maybeSingle();
    if (error) throw error;
    const team =
      data === null
        ? null
        : {
            ...data,
            theme: isTheme(data.theme) ? data.theme : DEFAULT_THEME,
            giphy_rating: isGiphyRating(data.giphy_rating) ? data.giphy_rating : 'pg',
            fine_sound: isFineSound(data.fine_sound) ? data.fine_sound : 'clown',
          };
    if (team) {
      this.applyTheme(team.theme);
      this.applyBackground(team.background_url);
      this.sounds.setFineSound(team.fine_sound);
      this.applyMode(this.mode());
      // The season in force may be today's rather than the admin's pick.
      try {
        this.applySeason(effectiveSeason(team, await this.seasons()));
      } catch {
        this.applySeason(null);
      }
    }
    return team;
  }

  /** The six animal palettes live in styles.css, keyed off data-theme. */
  applyTheme(theme: Theme): void {
    document.documentElement.dataset['theme'] = theme;
  }

  applyBackground(url: string | null): void {
    const root = document.documentElement;
    if (url) {
      root.style.setProperty('--photo', `url("${encodeURI(url)}")`);
      root.dataset['photo'] = 'on';
    } else {
      root.style.removeProperty('--photo');
      delete root.dataset['photo'];
    }
  }

  /**
   * A season only ever overrides the accent. The requirement is explicit that a
   * theme changes colours and nothing else, so layout and type stay put.
   */
  applySeason(season: Season | null): void {
    const root = document.documentElement;
    if (season?.accent) {
      root.style.setProperty('--acc', season.accent);
      root.dataset['season'] = season.key;
    } else {
      root.style.removeProperty('--acc');
      delete root.dataset['season'];
    }
  }

  /** Dark or light is each member's own choice, so it lives on the device. */
  mode(): 'dark' | 'light' {
    try {
      return localStorage.getItem(MODE_KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  }

  applyMode(mode: 'dark' | 'light'): void {
    document.documentElement.dataset['mode'] = mode;
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      // Private browsing can refuse storage; the choice just will not persist.
    }
  }

  async seasons(): Promise<Season[]> {
    const { data, error } = await this.db.from('season').select('*').order('sort');
    if (error) throw error;
    return (data ?? []);
  }

  /** The key itself is never returned anywhere; only whether one is set. */
  async setGiphyKey(key: string, rating?: string): Promise<void> {
    const { error } = await this.db.rpc('set_giphy_key', {
      p_key: key,
      p_rating: rating ?? null,
    });
    if (error) throw error;
  }

  /** PL-1: newest first, with a running balance worked out on the way in. */
  async ledger(): Promise<PotEntry[]> {
    const { data, error } = await this.db
      .from('pot_entry')
      .select(
        'id, direction, amount_cents, description, occurred_on, receipt_path, recorder:member!pot_entry_recorded_by_fkey(display_name), approver:member!pot_entry_approved_by_fkey(display_name)',
      )
      .order('occurred_on', { ascending: false })
      .limit(100);
    if (error) throw error;
    return (data ?? []).map((r) => ({ ...r, direction: r.direction === 'out' ? 'out' : 'in' }));
  }

  async addPotEntry(direction: 'in' | 'out', amountCents: number, description: string): Promise<string> {
    const { data, error } = await this.db.rpc('add_pot_entry', {
      p_direction: direction,
      p_amount_cents: amountCents,
      p_description: description,
      p_occurred_on: null,
      p_receipt_path: null,
    });
    if (error) throw error;
    return data;
  }

  async approvePotEntry(id: string): Promise<void> {
    const { error } = await this.db.rpc('approve_pot_entry', { p_entry_id: id });
    if (error) throw error;
  }

  async setBankDetails(p: {
    bankName?: string; accountName?: string; accountNumber?: string;
    branchCode?: string; referencePrefix?: string;
  }): Promise<void> {
    const { error } = await this.db.rpc('set_bank_details', {
      p_bank_name: p.bankName ?? null,
      p_account_name: p.accountName ?? null,
      p_account_number: p.accountNumber ?? null,
      p_branch_code: p.branchCode ?? null,
      p_reference_prefix: p.referencePrefix ?? null,
    });
    if (error) throw error;
  }

  async setRulebook(text: string): Promise<void> {
    const { error } = await this.db.rpc('set_rulebook', { p_text: text });
    if (error) throw error;
  }

  async setLook(patch: {
    theme?: Theme;
    seasonKey?: string | null;
    clearSeason?: boolean;
    seasonAuto?: boolean;
    soundOn?: boolean;
  }): Promise<void> {
    const { error } = await this.db.rpc('set_team_look', {
      p_theme: patch.theme ?? null,
      p_season_key: patch.seasonKey ?? null,
      p_clear_season: patch.clearSeason ?? false,
      p_season_auto: patch.seasonAuto ?? null,
      p_sound_on: patch.soundOn ?? null,
    });
    if (error) throw error;
  }

  /** The next meeting still to happen. RLS keeps it to the caller's team. */
  async nextMeeting(): Promise<Meeting | null> {
    const { data, error } = await this.db
      .from('meeting')
      .select('id, starts_at, place, repeat_rule, done_at')
      .is('done_at', null)
      .order('starts_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return (data) ?? null;
  }

  async scheduleMeeting(startsAt: string, place?: string, repeatRule?: string): Promise<string> {
    const { data, error } = await this.db.rpc('schedule_meeting', {
      p_starts_at: startsAt,
      p_place: place ?? null,
      p_repeat_rule: repeatRule ?? null,
    });
    if (error) throw error;
    return data;
  }

  async completeMeeting(id: string): Promise<void> {
    const { error } = await this.db.rpc('complete_meeting', { p_meeting_id: id });
    if (error) throw error;
  }

  async cancelMeeting(id: string): Promise<void> {
    const { error } = await this.db.rpc('cancel_meeting', { p_meeting_id: id });
    if (error) throw error;
  }

  /** Every team this number belongs to, and which one is being looked at. */
  async myTeams(): Promise<Membership[]> {
    const { data, error } = await this.db.rpc('my_teams');
    if (error) throw error;
    return (data ?? []).map((r) => ({
      ...r,
      theme: isTheme(r.theme) ? r.theme : DEFAULT_THEME,
    }));
  }

  /**
   * Switching changes what every policy in the database returns, so the app
   * reloads rather than trying to patch each screen's data in place.
   */
  async setActiveTeam(teamId: string): Promise<void> {
    const { error } = await this.db.rpc('set_active_team', { p_team_id: teamId });
    if (error) throw error;
  }

  async createTeam(teamName: string, displayName: string): Promise<string> {
    const { data, error } = await this.db.rpc('create_team', {
      p_team_name: teamName,
      p_display_name: displayName,
    });
    if (error) throw error;
    return data;
  }

  async addMember(displayName: string, phone: string): Promise<string> {
    const { data, error } = await this.db.rpc('add_member', {
      p_display_name: displayName,
      p_phone: phone,
    });
    if (error) throw error;
    return data;
  }

  async setRole(memberId: string, role: 'member' | 'treasurer' | 'admin'): Promise<void> {
    const { error } = await this.db.rpc('set_member_role', { p_member_id: memberId, p_role: role });
    if (error) throw error;
  }

  async setActive(memberId: string, active: boolean): Promise<void> {
    const { error } = await this.db.rpc('set_member_active', {
      p_member_id: memberId,
      p_active: active,
    });
    if (error) throw error;
  }

  async updateTeam(patch: { name?: string; theme?: Theme; windowHours?: number }): Promise<void> {
    const { error } = await this.db.rpc('update_team', {
      p_name: patch.name ?? null,
      p_theme: patch.theme ?? null,
      p_second_window_hours: patch.windowHours ?? null,
    });
    if (error) throw error;
  }

  /**
   * How much of this team's business shows on a lock screen. Its own RPC
   * rather than a field on update_team: it is admin-gated separately, and a
   * team can want it without touching anything else.
   */
  async searchPhotos(q: string): Promise<PhotoResults> {
    const response = await this.supabase.client.functions.invoke<unknown>('pexels', {
      body: { q },
    });
    const error: unknown = response.error;
    if (error) throw new Error(await functionError(error));
    return photosFrom(response.data);
  }

  async setBackground(photo: Photo | null): Promise<void> {
    const { error } = await this.db.rpc('set_team_background', {
      p_url: photo?.url ?? '',
      p_credit: photo?.credit ?? '',
      p_link: photo?.link ?? '',
    });
    if (error) throw error;
  }

  async announcements(limit = 20): Promise<Announcement[]> {
    const { data, error } = await this.db
      .from('announcement')
      .select('id, body, created_at, author:member(display_name)')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []).map((a) => ({
      id: a.id,
      body: a.body,
      created_at: a.created_at,
      author: a.author?.display_name ?? 'An admin',
    }));
  }

  async postAnnouncement(body: string): Promise<string> {
    const { data, error } = await this.db.rpc('post_announcement', { p_body: body });
    if (error) throw error;
    return data;
  }

  async audit(limit = 50): Promise<AuditRow[]> {
    const { data, error } = await this.db.rpc('team_audit', { p_limit: limit });
    if (error) throw error;
    return (data ?? []).map((r) => ({
      at: r.at,
      actor: r.actor,
      action: r.action,
      targetKind: r.target_kind,
      reason: r.reason,
    }));
  }

  async seasonResults(): Promise<SeasonResult[]> {
    const { data, error } = await this.db
      .from('season_result')
      .select('id, label, award, display_name, stat, decided_at')
      .order('decided_at', { ascending: false })
      .limit(30);
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: r.id,
      label: r.label,
      award: isAward(r.award) ? r.award : 'most_wanted',
      who: r.display_name,
      stat: r.stat,
      decidedAt: r.decided_at,
    }));
  }

  async closeSeason(label: string): Promise<number> {
    const { data, error } = await this.db.rpc('close_season', { p_label: label });
    if (error) throw error;
    return data;
  }

  async closeBlockers(): Promise<string[]> {
    const { data, error } = await this.db.rpc('team_close_blockers');
    if (error) throw error;
    return (data ?? []).map((r) => r.display_name);
  }

  async closeTeam(typedName: string): Promise<void> {
    const { error } = await this.db.rpc('close_team', { p_typed_name: typedName });
    if (error) throw error;
  }

  async setRsvp(meetingId: string, answer: RsvpAnswer): Promise<void> {
    const { error } = await this.db.rpc('set_rsvp', {
      p_meeting_id: meetingId,
      p_answer: answer,
    });
    if (error) throw error;
  }

  async markAttendance(meetingId: string, memberId: string, attended: boolean): Promise<void> {
    const { error } = await this.db.rpc('mark_attendance', {
      p_meeting_id: meetingId,
      p_member_id: memberId,
      p_attended: attended,
    });
    if (error) throw error;
  }

  async meetingRoll(meetingId: string): Promise<RollRow[]> {
    const { data, error } = await this.db.rpc('meeting_roll', { p_meeting_id: meetingId });
    if (error) throw error;
    return (data ?? []).map((r) => ({
      member_id: r.member_id,
      display_name: r.display_name,
      answer: isRsvpAnswer(r.answer) ? r.answer : null,
      attended: r.attended,
    }));
  }

  async setPayLink(url: string, proxy: string): Promise<void> {
    const { error } = await this.db.rpc('set_pay_link', { p_url: url, p_proxy: proxy });
    if (error) throw error;
  }

  async rotateJoinCode(days = 14): Promise<JoinCode> {
    const { data, error } = await this.db.rpc('rotate_join_code', { p_days: days });
    if (error) throw error;
    const row = data?.[0];
    if (!row) throw new Error('No code came back.');
    return { code: row.code, expiresAt: row.expires_at };
  }

  async revokeJoinCode(): Promise<void> {
    const { error } = await this.db.rpc('revoke_join_code');
    if (error) throw error;
  }

  async teamForCode(code: string): Promise<CodeLookup> {
    const { data, error } = await this.db.rpc('team_for_code', { p_code: code });
    if (error) throw error;
    const row = data?.[0];
    if (!row) throw new Error('That code is not valid any more');
    return { teamName: row.team_name, alreadyMember: row.already_member };
  }

  async joinWithCode(code: string, displayName: string): Promise<string> {
    const { data, error } = await this.db.rpc('join_with_code', {
      p_code: code,
      p_display_name: displayName,
    });
    if (error) throw error;
    return data;
  }

  async setFineSound(sound: FineSound): Promise<void> {
    const { error } = await this.db.rpc('set_fine_sound', { p_sound: sound });
    if (error) throw error;
  }

  async setFairPlay(weekly: number | null, sharePercent: number | null): Promise<void> {
    const { error } = await this.db.rpc('set_fair_play', {
      p_weekly: weekly,
      p_share: sharePercent,
    });
    if (error) throw error;
  }

  async reportProblem(area: ProblemArea, description: string): Promise<string> {
    const { data, error } = await this.db.rpc('report_problem', {
      p_area: area,
      p_description: description,
      p_app_version: APP_VERSION,
      p_user_agent: navigator.userAgent,
    });
    if (error) throw error;
    return data;
  }

  async setDiscreetPush(on: boolean): Promise<void> {
    const { error } = await this.db.rpc('set_discreet_push', { p_on: on });
    if (error) throw error;
  }

  /** Paused and retired members are hidden from the issue form but shown here. */
  async allMembers(): Promise<(Member & { active: boolean; paused: boolean; phone: string })[]> {
    const { data, error } = await this.db
      .from('member')
      .select('id, display_name, role, active, paused, phone')
      .order('display_name');
    if (error) throw error;
    return (data ?? []);
  }
}
