import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SupabaseService } from '../core/supabase.service';
import { Fine, FinesService, rands } from '../core/fines.service';
import { buried, inPlay, needsSecondFrom } from '../core/buckets';
import { SoundService } from '../core/sound.service';
import { TeamService } from '../core/team.service';
import { FormsModule } from '@angular/forms';
import { toE164Display } from '../core/phone';
import { Skeleton } from '../core/skeleton/skeleton';

/** The feed: every fine on the team, newest first. */
@Component({
  selector: 'app-feed',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormsModule, Skeleton],
  template: `
    <main class="screen">
      @if (loading()) {
        <app-skeleton [rows]="4" label="Loading the feed" />
      } @else if (!member()) {
        <p class="eyebrow">Signed in as {{ phone() ?? 'unknown' }}</p>
        <h1>Start a team</h1>
        <p class="sub">
          You're not on a team yet. Start one and you'll be its admin, with the six fines
          ready to go.
        </p>
        <form class="start" (ngSubmit)="startTeam()">
          <label for="tn">Team name</label>
          <input id="tn" name="tn" placeholder="The Thursday Lot" [(ngModel)]="teamName"
                 [disabled]="starting()" required />
          <label for="dn">Your name</label>
          <input id="dn" name="dn" placeholder="What your mates call you" [(ngModel)]="myName"
                 [disabled]="starting()" required />
          <button type="submit" [disabled]="starting() || !teamName.trim() || !myName.trim()">
            {{ starting() ? 'Starting...' : 'Start the team' }}
          </button>
        </form>
        <p class="hint">
          If your team already exists, ask whoever runs it to add this number instead.
        </p>
      } @else {
        <header>
          <div>
            <p class="eyebrow">{{ member()!.role }}</p>
            <h1>{{ member()!.display_name }}</h1>
          </div>
          <a class="cta" routerLink="/issue">Fine someone</a>
        </header>

        <nav class="tabs" aria-label="Which fines to show">
          <button type="button" [class.on]="view() === 'action'" [attr.aria-pressed]="view() === 'action'" (click)="view.set('action')">
            Needs you
            @if (needsMe().length) { <span class="count">{{ needsMe().length }}</span> }
          </button>
          <button type="button" [class.on]="view() === 'live'" [attr.aria-pressed]="view() === 'live'" (click)="view.set('live')">
            In play
            @if (live().length) { <span class="count">{{ live().length }}</span> }
          </button>
          <button type="button" [class.on]="view() === 'graveyard'" [attr.aria-pressed]="view() === 'graveyard'" (click)="view.set('graveyard')">
            Graveyard
            @if (graveyard().length) { <span class="count">{{ graveyard().length }}</span> }
          </button>
        </nav>

        @if (shown().length === 0) {
          <p class="empty">{{ emptyLine() }}</p>
        } @else {
          <ul class="feed">
            @for (f of shown(); track f.id) {
              <li [style.animation-delay.ms]="$index * 40">
                <a [routerLink]="['/fine', f.id]">
                  <div class="top">
                    <span class="type">{{ f.fine_type?.name }}</span>
                    <span class="amount">{{ money(f.amount_cents) }}</span>
                    <span class="pill" [class]="'s-' + f.state">{{ label(f.state) }}</span>
                  </div>
                  <p class="who">{{ offenders(f) }}</p>
                  <p class="reason">{{ f.reason }}</p>
                  <p class="meta">
                    by {{ f.issuer?.display_name }}
                    &middot; {{ f.fine_second.length }}/2 seconded
                    @if (f.state === 'proposed') {
                      &middot; {{ remaining(f.expires_at) }}
                    }
                  </p>
                </a>
              </li>
            }
          </ul>
        }
      }

      @if (error()) {
        <p class="note" role="alert">{{ error() }}</p>
      }

      <button class="out" type="button" (click)="signOut()">Sign out</button>
    </main>
  `,
  styles: `
    header { display: flex; flex-wrap: wrap; align-items: flex-end;
      justify-content: space-between; gap: 12px; }
    .eyebrow { margin: 0; font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    h1 { margin: 2px 0 0; font: 700 var(--h-screen)/1.05 var(--font-display); letter-spacing: -0.01em; }
    .quiet { color: var(--mut); }
    .sub { margin: 0; font-size: 17px; font-weight: 500; color: var(--mut); }
    .actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .mute { padding: 10px 12px; cursor: pointer; background: transparent;
      border: 2px solid var(--line); color: var(--mut);
      font: 600 11px/1 var(--font-display); letter-spacing: 0.08em; text-transform: uppercase; }
    .mute:hover { border-color: var(--ink); color: var(--ink); }
    .ghost { flex: none; padding: 13px 14px; border: 2px solid var(--line); color: var(--ink);
      text-decoration: none; font: 700 12px/1 var(--font-display);
      letter-spacing: 0.08em; text-transform: uppercase; }
    .ghost:hover { border-color: var(--ink); }
    .start { display: flex; flex-direction: column; gap: 8px; }
    .start label { font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    .start input { padding: 14px 16px; background: var(--bg); color: var(--ink);
      border: 2px solid var(--line); font-size: clamp(16px, 4.4vw, 18px); }
    .start button { margin-top: 10px; padding: 16px; border: none; cursor: pointer;
      background: var(--acc); color: var(--on);
      font: 700 16px/1 var(--font-display); letter-spacing: 0.08em; text-transform: uppercase; }
    .start button:disabled { opacity: 0.5; cursor: default; }
    .hint { margin: 0; font-size: 14px; color: var(--mut); }
    .cta { flex: none; padding: 14px 18px; background: var(--acc); color: var(--on);
      text-decoration: none; font: 700 14px/1 var(--font-display);
      letter-spacing: 0.08em; text-transform: uppercase; }
    .empty { margin: 0; padding: 24px; border: 2px dashed var(--line); color: var(--mut);
      font-size: 16px; }
    .tabs { display: flex; flex-wrap: wrap; gap: 2px; }
    .tabs button { display: flex; align-items: center; gap: 6px; padding: 11px 13px;
      cursor: pointer; background: transparent; border: 1px solid var(--line); color: var(--mut);
      font: 700 12px/1 var(--font-display); letter-spacing: 0.08em; text-transform: uppercase; }
    .tabs button:hover { color: var(--ink); border-color: var(--ink); }
    .tabs button.on { background: var(--acc); color: var(--on); border-color: var(--acc); }
    .count { padding: 2px 5px; border: 1px solid currentColor;
      font-size: 10px; font-variant-numeric: tabular-nums; }

    .feed { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
    .feed li { animation: rise 300ms ease-out backwards; }
    .feed a { display: block; transition: border-color 120ms ease; padding: 16px; text-decoration: none; color: inherit;
      border: 1px solid var(--line); }
    .feed a:hover { border-color: var(--ink); }
    .top { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 10px; }
    .type { font: 700 var(--h-card)/1 var(--font-display); }
    .amount { font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums;
      color: var(--mut); margin-right: auto; }
    .pill { flex: none; padding: 4px 8px; border: 1px solid currentColor;
      font: 600 11px/1 var(--font-display); letter-spacing: 0.08em; text-transform: uppercase; }
    .s-proposed { color: var(--mut); }
    .s-valid, .s-upheld { color: var(--acc); }
    .s-buried, .s-withdrawn, .s-overturned { color: var(--mut); opacity: 0.6; }
    .s-disputed { color: var(--hot); }
    .s-paid, .s-payment_pending { color: var(--acc); }
    .who { margin: 10px 0 0; font-size: 14px; color: var(--mut); }
    /* Scanning the feed means reading reasons, not amounts. */
    .reason { margin: 6px 0 0; font: 600 clamp(16px, 4.4vw, 18px)/1.4 var(--font-body);
      color: var(--ink); text-wrap: pretty; }
    .meta { margin: 8px 0 0; font-size: 13px; color: var(--mut); }

    .facts { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 4px 16px;
      align-items: baseline; }
    dt { font: 600 12px/1.4 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    dd { margin: 0; font-size: 16px; font-variant-numeric: tabular-nums; }
    .note { margin: 0; padding: 12px 14px; border-left: 3px solid var(--hot);
      font-size: 15px; line-height: 1.5; }
    .out { margin-top: auto; padding: 14px 20px; align-self: flex-start; cursor: pointer;
      background: transparent; border: 2px solid var(--line); color: var(--ink);
      font: 700 14px/1 var(--font-display); letter-spacing: 0.08em; text-transform: uppercase; }
  `,
})
export class Feed {
  private readonly supabase = inject(SupabaseService);
  private readonly fines_ = inject(FinesService);
  private readonly router = inject(Router);
  readonly sound = inject(SoundService);
  private readonly teams = inject(TeamService);

  readonly member = signal<{ id: string; display_name: string; role: string } | null>(null);
  readonly phone = signal<string | null>(null);
  readonly fines = signal<Fine[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly money = rands;
  readonly starting = signal(false);
  readonly view = signal<'action' | 'live' | 'graveyard'>('action');
  teamName = '';
  myName = '';

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    try {
      const session = await this.supabase.session();
      const raw = session?.user.phone;
      this.phone.set(toE164Display(raw));

      const me = await this.supabase.currentMember();
      this.member.set(me);
      if (me) {
        // Loading the team also applies its palette to <html>.
        const [, feed] = await Promise.all([this.teams.team(), this.fines_.feed()]);
        this.fines.set(feed);
      }
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not load the feed.');
    } finally {
      this.loading.set(false);
    }
  }

  /** The rules live in core/buckets.ts, where they are tested. */
  needsMe(): Fine[] {
    return needsSecondFrom(this.fines(), this.member()?.id ?? null);
  }

  live(): Fine[] {
    return inPlay(this.fines());
  }

  graveyard(): Fine[] {
    return buried(this.fines());
  }

  shown(): Fine[] {
    const v = this.view();
    if (v === 'action') return this.needsMe();
    if (v === 'live') return this.live();
    return this.graveyard();
  }

  emptyLine(): string {
    switch (this.view()) {
      case 'action':
        return this.fines().length === 0
          ? 'Nobody has been fined yet. Someone has to go first.'
          : 'Nothing needs you. Every open fine is yours, against you, or already seconded.';
      case 'live':
        return 'Nothing in play.';
      default:
        return 'The graveyard is empty. Every fine so far has been seconded in time.';
    }
  }

  offenders(f: Fine): string {
    const names = f.fine_offender.map((o) => o.member?.display_name ?? 'someone');
    const [first] = names;
    if (first === undefined) return 'nobody';
    if (names.length === 1) return first;
    const last = names[names.length - 1] ?? first;
    return `${names.slice(0, -1).join(', ')} and ${last}`;
  }

  label(state: string): string {
    return state.replace('_', ' ');
  }

  /** How long the team's seconding window has left on this fine. */
  remaining(expiresAt: string): string {
    const ms = new Date(expiresAt).getTime() - Date.now();
    if (ms <= 0) return 'window closed';
    const hours = Math.floor(ms / 3_600_000);
    if (hours >= 24) {
      const days = Math.floor(hours / 24);
      return `${days} day${days === 1 ? '' : 's'} left`;
    }
    if (hours >= 1) return `${hours} hour${hours === 1 ? '' : 's'} left`;
    return `${Math.max(1, Math.floor(ms / 60_000))} min left`;
  }

  async startTeam(): Promise<void> {
    this.starting.set(true);
    this.error.set(null);
    try {
      await this.teams.createTeam(this.teamName, this.myName);
      this.sound.seconded();
      this.loading.set(true);
      await this.load();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not start the team.');
      this.sound.nope();
    } finally {
      this.starting.set(false);
    }
  }

  async signOut(): Promise<void> {
    await this.supabase.signOut();
    await this.router.navigate(['/']);
  }
}
