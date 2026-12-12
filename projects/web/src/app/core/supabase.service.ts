import { Injectable } from '@angular/core';
import { AuthError, Session, SupabaseClient, createClient } from '@supabase/supabase-js';
import { Database } from './types/db';
import { environment } from '../../environments/environment';

/**
 * One client for the whole app. Creating a second one means two sets of auth
 * listeners racing over the same stored session, so everything goes through here.
 */
export interface CurrentMember {
  id: string;
  display_name: string;
  role: 'member' | 'treasurer' | 'admin';
  team_id: string;
}

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  readonly client: SupabaseClient<Database> = createClient<Database>(
    environment.supabaseUrl,
    environment.supabaseAnonKey,
    { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } },
  );

  async session(): Promise<Session | null> {
    const { data } = await this.client.auth.getSession();
    return data.session;
  }

  /**
   * The member row for the signed-in user, or null if no member row is linked
   * to them yet. Filtered on user_id deliberately: the member_read policy
   * exposes the whole team, so an unfiltered limit(1) would hand back whichever
   * teammate the planner happened to return first.
   */
  async currentMember(): Promise<CurrentMember | null> {
    const session = await this.session();
    if (!session) return null;
    const { data, error } = await this.client
      .from('member')
      .select('id, display_name, role, team_id')
      .eq('user_id', session.user.id)
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  async signOut(): Promise<{ error: AuthError | null }> {
    const result = await this.client.auth.signOut();
    await SupabaseService.forgetCachedData();
    return result;
  }

  /**
   * The service worker caches read responses so the app still shows the tab
   * and the feed with no signal. Those responses carry names, amounts and the
   * reasons people were fined, and a shared phone outlives a session, so
   * signing out has to take them with it.
   */
  private static async forgetCachedData(): Promise<void> {
    if (!('caches' in globalThis)) return;
    try {
      const names = await caches.keys();
      await Promise.all(
        names.filter((n) => n.includes('ngsw') && n.includes('data')).map((n) => caches.delete(n)),
      );
    } catch {
      // Storage can be unavailable; the session is gone either way.
    }
  }
}
