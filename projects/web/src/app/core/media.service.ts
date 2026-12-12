import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';

/** Both buckets are private (EV-7), so every read is a short-lived signed link. */
const SIGNED_SECONDS = 60 * 10;

export const PROOF_KINDS = ['photo', 'video', 'gif'] as const;

function proofKindOf(mimeType: string): ProofKind {
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType === 'image/gif') return 'gif';
  return 'photo';
}
export type ProofKind = (typeof PROOF_KINDS)[number];

export function isProofKind(value: string | null): value is ProofKind {
  return value !== null && PROOF_KINDS.some((k) => k === value);
}

@Injectable({ providedIn: 'root' })
export class MediaService {
  private readonly supabase = inject(SupabaseService);
  /** Signed links cost a round trip each, and the feed asks for the same faces repeatedly. */
  private readonly signed = new Map<string, { url: string; until: number }>();

  private get storage() {
    return this.supabase.client.storage;
  }

  /**
   * A viewable link for a stored object. Cached until shortly before it
   * expires, so a feed of twenty fines does not make twenty identical calls.
   */
  async url(bucket: 'mugshots' | 'proof', path: string | null): Promise<string | null> {
    if (!path) return null;
    const key = `${bucket}/${path}`;
    const hit = this.signed.get(key);
    if (hit && hit.until > Date.now()) return hit.url;

    const { data, error } = await this.storage.from(bucket).createSignedUrl(path, SIGNED_SECONDS);
    if (error || !data?.signedUrl) return null;
    // Expire our copy a minute early rather than hand out a link about to die.
    this.signed.set(key, { url: data.signedUrl, until: Date.now() + (SIGNED_SECONDS - 60) * 1000 });
    return data.signedUrl;
  }

  /**
   * PR-1. The path is <team>/<member>/<name>, which is exactly what the storage
   * policies match on, so a file can only ever land in the caller's own folder.
   */
  async uploadMugShot(teamId: string, memberId: string, file: File): Promise<string> {
    const ext = this.extensionFor(file, 'jpg');
    const path = `${teamId}/${memberId}/mug.${ext}`;
    const { error } = await this.storage.from('mugshots').upload(path, file, {
      upsert: true,
      contentType: file.type || 'image/jpeg',
    });
    if (error) throw error;
    this.signed.delete(`mugshots/${path}`);
    const { error: saveError } = await this.supabase.client.rpc('set_mug_shot', {
      p_path: path,
    });
    // The file is up, but if the row never pointed at it the photo vanishes on
    // the next load having told the member it was saved.
    if (saveError) throw saveError;
    return path;
  }

  /** EV-1/EV-2: one piece of proof per fine, under the team's folder. */
  async uploadProof(teamId: string, fineId: string, file: File): Promise<{ path: string; kind: ProofKind }> {
    const kind = proofKindOf(file.type);
    const ext = this.extensionFor(file, kind === 'video' ? 'mp4' : 'jpg');
    const path = `${teamId}/${fineId}/proof.${ext}`;
    const { error } = await this.storage.from('proof').upload(path, file, {
      upsert: true,
      contentType: file.type || 'application/octet-stream',
    });
    if (error) throw error;
    this.signed.delete(`proof/${path}`);
    return { path, kind };
  }

  async uploadPaymentProof(teamId: string, memberId: string, file: File): Promise<string> {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? 'jpg';
    const path = `${teamId}/${memberId}/receipt.${ext}`;
    const { error } = await this.storage.from('payments').upload(path, file, { upsert: true });
    if (error) throw error;
    this.signed.delete(`payments/${path}`);
    return path;
  }

  async setFineProof(fineId: string, kind: ProofKind, path: string): Promise<void> {
    const { error } = await this.supabase.client.rpc('set_fine_proof', {
      p_fine_id: fineId,
      p_kind: kind,
      p_ref: path,
    });
    if (error) throw error;
  }

  async removeFineProof(fineId: string): Promise<void> {
    const { error } = await this.supabase.client.rpc('remove_fine_proof', { p_fine_id: fineId });
    if (error) throw error;
  }

  async updateProfile(displayName?: string, email?: string, clearEmail = false): Promise<void> {
    const { error } = await this.supabase.client.rpc('update_my_profile', {
      p_display_name: displayName ?? null,
      p_email: email ?? null,
      p_clear_email: clearEmail,
    });
    if (error) throw error;
  }

  async removeMugShot(memberId: string): Promise<void> {
    const { error } = await this.supabase.client.rpc('remove_mug_shot', { p_member_id: memberId });
    if (error) throw error;
  }

  /** FP-2: sit out. No reason asked for, and none shown to the team. */
  async setPaused(paused: boolean): Promise<void> {
    const { error } = await this.supabase.client.rpc('set_my_paused', { p_paused: paused });
    if (error) throw error;
  }

  /** FP-3 and the right to erasure: identifying data goes, history stays. */
  async leaveTeam(): Promise<void> {
    const { error } = await this.supabase.client.rpc('leave_team');
    if (error) throw error;
  }

  /** GDPR Article 15, POPIA section 23. */
  async exportMyData(): Promise<unknown> {
    const { data, error } = await this.supabase.client.rpc('export_my_data');
    if (error) throw error;
    return data;
  }

  async recordConsent(kind: 'rulebook' | 'privacy', accepted: boolean): Promise<void> {
    const { error } = await this.supabase.client.rpc('record_consent', {
      p_kind: kind, p_accepted: accepted,
    });
    if (error) throw error;
  }

  /** EV-3: a 30 second cap on video, checked before a long upload starts. */
  videoTooLong(file: File): Promise<boolean> {
    if (!file.type.startsWith('video/')) return Promise.resolve(false);
    return new Promise((resolve) => {
      const el = document.createElement('video');
      el.preload = 'metadata';
      el.onloadedmetadata = () => {
        URL.revokeObjectURL(el.src);
        resolve(el.duration > 30.5);
      };
      // A file we cannot read the duration of is let through rather than
      // blocked: the server limit still applies.
      el.onerror = () => resolve(false);
      el.src = URL.createObjectURL(file);
    });
  }

  private extensionFor(file: File, fallback: string): string {
    const fromName = file.name.split('.').pop()?.toLowerCase();
    return fromName && /^[a-z0-9]{2,5}$/.test(fromName) ? fromName : fallback;
  }
}
