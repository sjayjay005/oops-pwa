import { Injectable, inject, signal } from '@angular/core';
import { SwPush } from '@angular/service-worker';
import { SupabaseService } from './supabase.service';
import { environment } from '../../environments/environment';

/**
 * Web push, for the people involved in a fine.
 *
 * Permission is only ever asked for from a tap. A prompt that appears on load
 * is the one people deny out of reflex, and a denial is close to permanent:
 * the browser will not ask again, and clearing it is buried in site settings.
 */
@Injectable({ providedIn: 'root' })
export class PushService {
  private readonly swPush = inject(SwPush);
  private readonly supabase = inject(SupabaseService);

  readonly enabled = signal(false);
  readonly busy = signal(false);

  /** False where there is no service worker, or on a browser without push. */
  get supported(): boolean {
    return this.swPush.isEnabled && typeof Notification !== 'undefined';
  }

  get denied(): boolean {
    return typeof Notification !== 'undefined' && Notification.permission === 'denied';
  }

  async refresh(): Promise<void> {
    if (!this.supported) return;
    try {
      const sub = await this.currentSubscription();
      this.enabled.set(sub !== null);
    } catch {
      this.enabled.set(false);
    }
  }

  async enable(): Promise<'on' | 'denied' | 'unsupported' | 'failed'> {
    if (!this.supported) return 'unsupported';
    if (this.denied) return 'denied';
    this.busy.set(true);
    try {
      const sub = await this.swPush.requestSubscription({
        serverPublicKey: environment.vapidPublicKey,
      });
      const json = sub.toJSON() as { endpoint?: string; keys?: Record<string, string> };
      if (!json.endpoint || !json.keys?.['p256dh'] || !json.keys?.['auth']) return 'failed';

      const { error } = await this.supabase.client.rpc('save_push_subscription', {
        p_endpoint: json.endpoint,
        p_p256dh: json.keys['p256dh'],
        p_auth: json.keys['auth'],
      });
      if (error) throw error;
      this.enabled.set(true);
      return 'on';
    } catch {
      // A denied prompt arrives here as a rejection, not as a return value.
      return this.denied ? 'denied' : 'failed';
    } finally {
      this.busy.set(false);
    }
  }

  async disable(): Promise<void> {
    this.busy.set(true);
    try {
      const sub = await this.currentSubscription();
      if (sub) {
        // Tell the server first: if unsubscribing succeeds and the delete does
        // not, the row lingers and every later send fails against a dead
        // endpoint until the push service reports it gone.
        await this.supabase.client.rpc('delete_push_subscription', { p_endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
      this.enabled.set(false);
    } finally {
      this.busy.set(false);
    }
  }

  /** Opens the fine a notification was about, rather than just the app. */
  listenForTaps(navigate: (url: string) => void): void {
    if (!this.supported) return;
    this.swPush.notificationClicks.subscribe(({ notification }) => {
      const url = (notification.data as { url?: string } | undefined)?.url;
      if (url) navigate(url);
    });
  }

  private async currentSubscription(): Promise<PushSubscription | null> {
    const reg = await navigator.serviceWorker?.getRegistration();
    return (await reg?.pushManager?.getSubscription()) ?? null;
  }
}
