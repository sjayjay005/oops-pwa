import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MediaService } from '../core/media.service';
import { SoundService } from '../core/sound.service';
import { SupabaseService } from '../core/supabase.service';
import { PushService } from '../core/push.service';
import { Membership, TeamService } from '../core/team.service';
import { toE164Display } from '../core/phone';
import { ProblemDraft, ReportProblem } from './report-problem/report-problem';
import { Loader } from '../core/loader/loader';

/** Mug shot, name, email and the member's own settings. PR-1 to PR-8. */
@Component({
  selector: 'app-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, ReportProblem, Loader],
  template: `
    <main class="screen">
      <a class="back" routerLink="/home">&larr; Home</a>
      <h1>Your profile</h1>

      @if (loading()) {
        <app-loader />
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

          <p class="field-label">Phone</p>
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
              <p class="line">Notifications</p>
              <p class="sub2">
                {{ pushNote() }}
              </p>
            </div>
            @if (push.supported) {
              <button type="button" (click)="togglePush()" [disabled]="push.busy()">
                {{ push.enabled() ? 'On' : 'Off' }}
              </button>
            }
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

        <!-- FP-2: stepping back is a button, not a conversation. -->
        <section>
          <h2>Taking part</h2>
          <div class="toggle">
            <div>
              <p class="line">{{ paused() ? "You're sitting out" : 'You are in' }}</p>
              <p class="sub2">
                {{ paused()
                  ? 'You cannot be fined and cannot fine. The team sees only that you are out.'
                  : 'Sit out any time. No reason needed, and the team is not told why.' }}
              </p>
            </div>
            <button type="button" (click)="togglePaused()" [disabled]="busy()">
              {{ paused() ? 'Come back' : 'Sit out' }}
            </button>
          </div>
        </section>

        <!-- GDPR Articles 15 and 17, POPIA sections 23 and 24. -->
        <!-- A second team has to be reachable from somewhere once you have a
             first one, or the switcher can never have anything to switch to. -->
        <section>
          <h2>Teams</h2>
          @for (t of teams(); track t.team_id) {
            <div class="toggle">
              <div>
                <p class="line">{{ t.name }}</p>
                <p class="sub2">{{ t.role }}{{ t.is_active ? ' · you are here' : '' }}</p>
              </div>
              @if (!t.is_active) {
                <button type="button" (click)="switchTo(t.team_id)" [disabled]="busy()">Switch</button>
              }
            </div>
          }
          @if (!starting()) {
            <button class="save" type="button" (click)="starting.set(true)">Start another team</button>
          } @else {
            <input name="ntn" placeholder="Team name" [(ngModel)]="newTeamName" [disabled]="busy()" />
            <div class="pair">
              <button type="button" (click)="startAnother()" [disabled]="busy() || !newTeamName.trim()">
                Start it
              </button>
              <button type="button" class="ghostbtn" (click)="starting.set(false)">Cancel</button>
            </div>
            <p class="hint">You will be its admin, with the six fines ready to go.</p>
          }
        </section>

        <section>
          <h2>Your data</h2>
          <div class="toggle">
            <div>
              <p class="line">Download my data</p>
              <p class="sub2">Everything held about you, as a file.</p>
            </div>
            <button type="button" (click)="downloadData()" [disabled]="busy()">Download</button>
          </div>
          <div class="toggle danger">
            <div>
              <p class="line">Leave the team</p>
              <p class="sub2">
                Your name, number, email and photo are removed and your unpaid fines are
                cancelled. Past fines stay as history, without your name.
              </p>
            </div>
            <button type="button" (click)="confirmLeave()" [disabled]="busy()">
              {{ leaving() ? 'Tap again to confirm' : 'Leave' }}
            </button>
            @if (leaving()) {
              <button type="button" class="undo" (click)="leaving.set(false)" [disabled]="busy()">
                Cancel
              </button>
            }
          </div>
          <p class="hint"><a routerLink="/privacy">What we keep, and why</a>.</p>
        </section>

        <section>
          <h2>Awards</h2>
          <p class="empty">
            Nothing yet. Awards are worked out for each period and appear here with their
            certificates.
          </p>
        </section>

        <section>
        <app-report-problem
          [sending]="reporting()"
          [reference]="reportRef()"
          [failure]="reportError()"
          (submitted)="sendReport($event)"
        />
        </section>

        <button class="out" type="button" (click)="signOut()">Sign out</button>
      }

      @if (message()) { <p class="ok" role="status">{{ message() }}</p> }
      @if (error()) { <p class="note" role="alert">{{ error() }}</p> }
    </main>
  `,
  styles: `
    .undo { min-height: 44px; padding: 0 14px; cursor: pointer; background: none;
      color: var(--ink); border: 1.5px solid var(--line);
      font: 700 14px var(--font-display); }
    .field-label { display: block; font-weight: 600; margin: 0 0 6px; }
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
    .file input { position: absolute; width: 1px; height: 1px; overflow: hidden;
      clip-path: inset(50%); white-space: nowrap; }
    .file:focus-within { outline: 3px solid var(--hot); outline-offset: 2px; }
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
    .toggle.danger { border-color: var(--hot); align-items: flex-start; }
    .toggle.danger button { background: none; border: 1.5px solid var(--hot); color: var(--ink); }
    .hint a { color: var(--ink); }
    .pair { display: flex; gap: 8px; flex-wrap: wrap; }
    .pair button { flex: 1 1 10ch; min-height: 48px; cursor: pointer; border: 0;
      background: var(--acc); color: var(--on); font: 600 15px var(--font-display); }
    .ghostbtn { background: none !important; border: 1.5px solid var(--line) !important;
      color: var(--ink) !important; }
    .ok { margin: 0; padding: 12px 14px; border-left: 3px solid var(--acc); font-size: 15px; }
    .note { animation: shake 240ms ease-in-out; margin: 0; padding: 12px 14px;
      border-left: 3px solid var(--hot); font-size: 15px; }
  `,
})
export class Profile {
  private readonly supabase = inject(SupabaseService);
  private readonly teams_ = inject(TeamService);
  private readonly media = inject(MediaService);
  private readonly router = inject(Router);
  readonly sound = inject(SoundService);
  readonly push = inject(PushService);

  readonly mugUrl = signal<string | null>(null);
  readonly phone = signal<string | null>(null);
  readonly mode = signal<'dark' | 'light'>('dark');
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly uploading = signal(false);
  readonly error = signal<string | null>(null);
  protected readonly reporting = signal(false);
  protected readonly reportRef = signal<string | null>(null);
  protected readonly reportError = signal<string | null>(null);

  protected async sendReport(draft: ProblemDraft): Promise<void> {
    this.reporting.set(true);
    this.reportError.set(null);
    try {
      this.reportRef.set(await this.teams_.reportProblem(draft.area, draft.description));
    } catch (e) {
      this.reportError.set(e instanceof Error ? e.message : 'Could not send that report.');
    } finally {
      this.reporting.set(false);
    }
  }
  readonly message = signal<string | null>(null);
  readonly paused = signal(false);
  readonly leaving = signal(false);
  readonly teams = signal<Membership[]>([]);
  readonly starting = signal(false);
  newTeamName = '';

  private memberId: string | null = null;
  private teamId: string | null = null;
  name = '';
  email = '';

  constructor() {
    this.mode.set(this.teams_.mode());
    void this.push.refresh();
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const session = await this.supabase.session();
      const raw = session?.user.phone;
      this.phone.set(toE164Display(raw));

      const { data } = await this.supabase.client
        .from('member')
        .select('id, team_id, display_name, email, mug_shot_path, paused')
        .eq('user_id', session?.user.id ?? '')
        .maybeSingle();
      if (!data) return;

      this.memberId = data.id;
      this.teamId = data.team_id;
      this.name = data.display_name ?? '';
      this.email = data.email ?? '';
      this.paused.set(Boolean(data.paused));
      this.mugUrl.set(await this.media.url('mugshots', data.mug_shot_path));
      this.teams.set(await this.teams_.myTeams());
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

  async pickMug(event: Event): Promise<void> {
    const input = event.target instanceof HTMLInputElement ? event.target : null;
    const file = input?.files?.[0];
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
      if (event.target instanceof HTMLInputElement) event.target.value = '';
    }
  }

  async clearMug(): Promise<void> {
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

  async save(): Promise<void> {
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

  async switchTo(teamId: string): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.teams_.setActiveTeam(teamId);
      // Every screen's data belongs to the other team now, and several are
      // already loaded. A reload is blunter than re-fetching each one, and
      // leaves no chance of one team's fines sitting beside another's tab.
      await this.router.navigate(['/home']);
      location.reload();
    } catch (e) {
      this.error.set(this.msg(e));
      this.busy.set(false);
    }
  }

  async startAnother(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.teams_.createTeam(this.newTeamName, this.name || 'Me');
      this.newTeamName = '';
      this.starting.set(false);
      await this.router.navigate(['/home']);
      location.reload();
    } catch (e) {
      this.error.set(this.msg(e));
      this.busy.set(false);
    }
  }

  async togglePaused(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.media.setPaused(!this.paused());
      this.paused.set(!this.paused());
      this.message.set(this.paused() ? "You're sitting out." : 'Welcome back.');
    } catch (e) {
      this.error.set(this.msg(e));
    } finally {
      this.busy.set(false);
    }
  }

  async downloadData(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const data = await this.media.exportMyData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `oops-my-data-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      this.message.set('Downloaded.');
    } catch (e) {
      this.error.set(this.msg(e));
    } finally {
      this.busy.set(false);
    }
  }

  /** Two taps, because leaving cancels fines and cannot be undone. */
  async confirmLeave(): Promise<void> {
    if (!this.leaving()) {
      // No timer. A window that closes on its own leaves somebody who reads
      // slowly, or who tabbed away, tapping a button that quietly means
      // something else again. It is cancelled deliberately or not at all.
      this.leaving.set(true);
      return;
    }
    this.busy.set(true);
    try {
      await this.media.leaveTeam();
      await this.supabase.signOut();
      await this.router.navigate(['/']);
    } catch (e) {
      this.error.set(this.msg(e));
      this.busy.set(false);
    }
  }

  pushNote(): string {
    if (!this.push.supported) return 'This browser cannot do notifications.';
    if (this.push.denied) return 'Blocked in your browser settings. Allow it there first.';
    return this.push.enabled()
      ? 'You are told when you are fined, and when a fine against you sticks.'
      : 'Only about fines you are involved in. Never the whole team.';
  }

  async togglePush(): Promise<void> {
    this.error.set(null);
    this.message.set(null);
    if (this.push.enabled()) {
      try {
        await this.push.disable();
        this.message.set('Notifications off.');
      } catch (e) {
        this.error.set(e instanceof Error ? e.message : 'Could not turn notifications off.');
      }
      return;
    }
    const how = await this.push.enable();
    if (how === 'on') this.message.set('Notifications on.');
    else if (how === 'denied') this.error.set('Your browser is blocking notifications. Allow them in site settings.');
    else if (how === 'unsupported') this.error.set('This browser cannot do notifications.');
    else this.error.set('Could not turn them on.');
  }

  toggleMode(): void {
    const next = this.mode() === 'dark' ? 'light' : 'dark';
    this.mode.set(next);
    this.teams_.applyMode(next);
  }

  async signOut(): Promise<void> {
    await this.supabase.signOut();
    await this.router.navigate(['/']);
  }

  private msg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e).message);
    return 'Something went wrong.';
  }
}
