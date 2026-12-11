import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MediaService } from '../core/media.service';
import { SoundService } from '../core/sound.service';
import { SupabaseService } from '../core/supabase.service';
import { TeamService } from '../core/team.service';

/** Mug shot, name, email and the member's own settings. PR-1 to PR-8. */
@Component({
  selector: 'app-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink],
  template: `
    <main class="screen">
      <a class="back" routerLink="/home">&larr; Home</a>
      <h1>Your profile</h1>

      @if (loading()) {
        <p class="quiet">Loading...</p>
      } @else {
        <!-- PR-1: a mug shot frame with height lines and a placard. -->
        <section class="shot">
          <div class="frame">
            <div class="lines" aria-hidden="true"></div>
            @if (mugUrl()) {
              <img [src]="mugUrl()!" [alt]="'Mug shot of ' + name" />
            } @else {
              <div class="silhouette" aria-hidden="true">?</div>
            }
            <p class="placard">
              <span class="pname">{{ name || 'No name' }}</span>
              <span class="pnum">{{ offenderNumber() }}</span>
            </p>
          </div>

          <div class="shotacts">
            <label class="file">
              {{ uploading() ? 'Uploading...' : mugUrl() ? 'Replace photo' : 'Add a photo' }}
              <input type="file" accept="image/*" capture="user" (change)="pickMug($event)"
                     [disabled]="uploading()" />
            </label>
            @if (mugUrl()) {
              <button type="button" (click)="clearMug()" [disabled]="uploading()">Remove</button>
            }
          </div>
          @if (!mugUrl()) {
            <p class="hint">Without one you get a silhouette everywhere your face would be.</p>
          }
        </section>

        <section>
          <h2>Details</h2>
          <label for="nm">Display name</label>
          <input id="nm" name="nm" [(ngModel)]="name" [disabled]="busy()" />

          <label for="em">Email</label>
          <input id="em" name="em" type="email" inputmode="email" placeholder="Optional"
                 [(ngModel)]="email" [disabled]="busy()" />
          <p class="hint">Optional. Used for certificates and payment confirmations.</p>

          <label>Phone</label>
          <p class="fixed">{{ phone() ?? 'unknown' }}</p>
          <p class="hint">This is how you sign in. An admin changes it.</p>

          <button class="save" type="button" (click)="save()" [disabled]="busy() || !name.trim()">
            {{ busy() ? 'Saving...' : 'Save' }}
          </button>
        </section>

        <section>
          <h2>Your settings</h2>
          <div class="toggle">
            <div>
              <p class="line">Dark mode</p>
              <p class="sub2">Yours alone; it does not change anyone else's.</p>
            </div>
            <button type="button" (click)="toggleMode()">{{ mode() === 'dark' ? 'On' : 'Off' }}</button>
          </div>
          <div class="toggle">
            <div>
              <p class="line">Sound on this device</p>
              <p class="sub2">The team setting still has to allow it.</p>
            </div>
            <button type="button" (click)="sound.toggleMuted()">
              {{ sound.muted() ? 'Off' : 'On' }}
            </button>
          </div>
        </section>

        <section>
          <h2>Awards</h2>
          <p class="empty">
            Nothing yet. Awards are worked out for each period and appear here with their
            certificates.
          </p>
        </section>

        <button class="out" type="button" (click)="signOut()">Sign out</button>
      }

      @if (message()) { <p class="ok">{{ message() }}</p> }
      @if (error()) { <p class="note" role="alert">{{ error() }}</p> }
    </main>
  `,
  styles: `
    .back { color: var(--mut); text-decoration: none; font-size: 15px; }
    h1 { margin: 0; font: 700 var(--h-screen)/1.05 var(--font-display); letter-spacing: -0.01em; }
    h2 { margin: 0 0 8px; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    section { display: flex; flex-direction: column; gap: 8px; }
    .quiet { margin: 0; color: var(--mut); }
    .hint { margin: 0; font-size: 13px; color: var(--mut); }
    .sub2 { margin: 2px 0 0; font-size: 13px; color: var(--mut); }
    .line { margin: 0; font-size: 15px; font-weight: 600; }
    .empty { margin: 0; padding: 18px; border: 1.5px dashed var(--line); color: var(--mut);
      font-size: 15px; }

    /* The frame, with height lines behind and a placard under the chin. */
    .shot { align-items: center; }
    .frame { position: relative; width: 100%; max-width: 260px; aspect-ratio: 1;
      border: 2px solid var(--ink); overflow: hidden; background: var(--bg); }
    .lines { position: absolute; inset: 0;
      background: repeating-linear-gradient(to bottom, transparent 0 23px,
        color-mix(in srgb, var(--mut) 40%, transparent) 23px 24px); }
    .frame img { position: relative; width: 100%; height: 100%; object-fit: cover;
      filter: grayscale(1) contrast(1.1); }
    .silhouette { position: relative; width: 100%; height: 100%; display: grid; place-items: center;
      font: 700 96px var(--font-display); color: var(--line); }
    .placard { position: absolute; left: 0; right: 0; bottom: 0; margin: 0;
      display: flex; align-items: baseline; justify-content: space-between; gap: 10px;
      padding: 6px 10px; background: var(--ink); color: var(--bg);
      font: 700 15px var(--font-display); letter-spacing: 0.06em; text-transform: uppercase; }
    .pnum { font-variant-numeric: tabular-nums; opacity: 0.8; }
    .shotacts { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
    .file { min-height: 44px; padding: 0 16px; display: inline-flex; align-items: center;
      cursor: pointer; background: var(--acc); color: var(--on);
      font: 600 15px var(--font-display); }
    .file input { display: none; }
    .shotacts button { min-height: 44px; padding: 0 16px; cursor: pointer; background: none;
      border: 1.5px solid var(--line); color: var(--ink); font: 600 15px var(--font-display); }

    label { font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    input { min-height: 48px; padding: 0 12px; background: none; color: var(--ink);
      border: 1.5px solid var(--line); font: 600 16px var(--font-body); }
    .fixed { margin: 0; font: 600 16px var(--font-body); font-variant-numeric: tabular-nums; }
    .save, .out { min-height: 48px; padding: 0 18px; cursor: pointer; align-self: flex-start; }
    .save { margin-top: 6px; border: 0; background: var(--acc); color: var(--on);
      font: 600 16px var(--font-display); }
    .out { margin-top: 8px; background: none; border: 1.5px solid var(--line); color: var(--ink);
      font: 600 14px var(--font-display); }
    .toggle { display: flex; align-items: center; justify-content: space-between; gap: 12px;
      min-height: 56px; padding: 10px 14px; border: 1.5px solid var(--line); }
    .toggle button { flex: none; min-height: 44px; min-width: 64px; cursor: pointer;
      background: var(--acc); color: var(--on); border: 0; font: 600 15px var(--font-display); }
    .ok { margin: 0; padding: 12px 14px; border-left: 3px solid var(--acc); font-size: 15px; }
    .note { animation: shake 240ms ease-in-out; margin: 0; padding: 12px 14px;
      border-left: 3px solid var(--hot); font-size: 15px; }
  `,
})
export class Profile {
  private readonly supabase = inject(SupabaseService);
  private readonly teams = inject(TeamService);
  private readonly media = inject(MediaService);
  private readonly router = inject(Router);
  readonly sound = inject(SoundService);

  readonly mugUrl = signal<string | null>(null);
  readonly phone = signal<string | null>(null);
  readonly mode = signal<'dark' | 'light'>('dark');
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly uploading = signal(false);
  readonly error = signal<string | null>(null);
  readonly message = signal<string | null>(null);

  private memberId: string | null = null;
  private teamId: string | null = null;
  name = '';
  email = '';

  constructor() {
    this.mode.set(this.teams.mode());
    void this.load();
  }

  private async load() {
    try {
      const session = await this.supabase.session();
      const raw = session?.user.phone;
      this.phone.set(raw ? (raw.startsWith('+') ? raw : `+${raw}`) : null);

      const { data } = await this.supabase.client
        .from('member')
        .select('id, team_id, display_name, email, mug_shot_path')
        .eq('user_id', session?.user.id ?? '')
        .maybeSingle();
      if (!data) return;

      this.memberId = data.id;
      this.teamId = data.team_id;
      this.name = data.display_name ?? '';
      this.email = data.email ?? '';
      this.mugUrl.set(await this.media.url('mugshots', data.mug_shot_path));
    } catch (e) {
      this.error.set(this.msg(e));
    } finally {
      this.loading.set(false);
    }
  }

  /** PR-1: a placard number, derived so it is stable without storing one. */
  offenderNumber(): string {
    if (!this.memberId) return '—';
    const digits = this.memberId.replace(/\D/g, '').slice(-6).padStart(6, '0');
    return `No. ${digits}`;
  }

  async pickMug(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file || !this.teamId || !this.memberId) return;
    this.uploading.set(true);
    this.error.set(null);
    this.message.set(null);
    try {
      const path = await this.media.uploadMugShot(this.teamId, this.memberId, file);
      this.mugUrl.set(await this.media.url('mugshots', path));
      this.message.set('Mug shot taken.');
      this.sound.issued();
    } catch (e) {
      this.error.set(this.msg(e));
      this.sound.nope();
    } finally {
      this.uploading.set(false);
      (event.target as HTMLInputElement).value = '';
    }
  }

  async clearMug() {
    if (!this.memberId) return;
    this.uploading.set(true);
    try {
      await this.media.removeMugShot(this.memberId);
      this.mugUrl.set(null);
      this.message.set('Removed.');
    } catch (e) {
      this.error.set(this.msg(e));
    } finally {
      this.uploading.set(false);
    }
  }

  async save() {
    this.busy.set(true);
    this.error.set(null);
    this.message.set(null);
    try {
      await this.media.updateProfile(this.name.trim(), this.email.trim() || undefined, !this.email.trim());
      this.message.set('Saved.');
      this.sound.tap();
    } catch (e) {
      this.error.set(this.msg(e));
      this.sound.nope();
    } finally {
      this.busy.set(false);
    }
  }

  toggleMode() {
    const next = this.mode() === 'dark' ? 'light' : 'dark';
    this.mode.set(next);
    this.teams.applyMode(next);
  }

  async signOut() {
    await this.supabase.signOut();
    await this.router.navigate(['/']);
  }

  private msg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
    return 'Something went wrong.';
  }
}
