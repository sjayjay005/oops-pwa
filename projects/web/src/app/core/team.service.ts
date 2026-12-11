import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Member } from './fines.service';

export const THEMES = ['zebra', 'lion', 'leopard', 'elephant', 'rhino', 'buffalo'] as const;
export type Theme = (typeof THEMES)[number];

export interface Team {
  id: string;
  name: string;
  theme: Theme;
  second_window_hours: number;
  monthly_cap_cents: number;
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
  private get db() {
    return this.supabase.client;
  }

  /** RLS limits this to the caller's own team, so no filter is needed. */
  async team(): Promise<Team | null> {
    const { data, error } = await this.db
      .from('team')
      .select('id, name, theme, second_window_hours, monthly_cap_cents')
      .maybeSingle();
    if (error) throw error;
    const team = (data as Team) ?? null;
    if (team) this.applyTheme(team.theme);
    return team;
  }

  /** The six animal palettes live in styles.css, keyed off data-theme. */
  applyTheme(theme: Theme) {
    document.documentElement.dataset['theme'] = theme;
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
    return (data as Meeting) ?? null;
  }

  async scheduleMeeting(startsAt: string, place?: string, repeatRule?: string): Promise<string> {
    const { data, error } = await this.db.rpc('schedule_meeting', {
      p_starts_at: startsAt,
      p_place: place ?? null,
      p_repeat_rule: repeatRule ?? null,
    });
    if (error) throw error;
    return data as unknown as string;
  }

  async completeMeeting(id: string): Promise<void> {
    const { error } = await this.db.rpc('complete_meeting', { p_meeting_id: id });
    if (error) throw error;
  }

  async cancelMeeting(id: string): Promise<void> {
    const { error } = await this.db.rpc('cancel_meeting', { p_meeting_id: id });
    if (error) throw error;
  }

  async createTeam(teamName: string, displayName: string): Promise<string> {
    const { data, error } = await this.db.rpc('create_team', {
      p_team_name: teamName,
      p_display_name: displayName,
    });
    if (error) throw error;
    return data as unknown as string;
  }

  async addMember(displayName: string, phone: string): Promise<string> {
    const { data, error } = await this.db.rpc('add_member', {
      p_display_name: displayName,
      p_phone: phone,
    });
    if (error) throw error;
    return data as unknown as string;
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

  /** Paused and retired members are hidden from the issue form but shown here. */
  async allMembers(): Promise<(Member & { active: boolean; paused: boolean; phone: string })[]> {
    const { data, error } = await this.db
      .from('member')
      .select('id, display_name, role, active, paused, phone')
      .order('display_name');
    if (error) throw error;
    return (data ?? []) as (Member & { active: boolean; paused: boolean; phone: string })[];
  }
}
