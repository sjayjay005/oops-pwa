import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SupabaseService } from '../core/supabase.service';
import { Fine, FinesService, rands } from '../core/fines.service';
import { SoundService } from '../core/sound.service';

/** The feed: every fine on the team, newest first. */
@Component({
  selector: 'app-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <main>
      @if (loading()) {
        <p class="quiet">Loading...</p>
      } @else if (!member()) {
        <p class="eyebrow">Signed in</p>
        <h1>No team yet</h1>
        <p class="sub">
          This number is signed in but isn't attached to a member record, so there's nothing
          to show.
        </p>
        <dl class="facts">
          <dt>Signed in as</dt>
          <dd>{{ phone() ?? 'unknown' }}</dd>
        </dl>
        <p class="note">
          If you're setting Oops up, seed the database with this exact number. If the team
          already exists, whoever runs it needs to add this number as a member.
        </p>
      } @else {
        <header>
          <div>
            <p class="eyebrow">{{ member()!.role }}</p>
            <h1>{{ member()!.display_name }}</h1>
          </div>
          <a class="cta" routerLink="/issue">Fine someone</a>
        </header>

        @if (fines().length === 0) {
          <p class="empty">
            Nobody has been fined yet. Someone has to go first.
          </p>
        } @else {
          <ul class="feed">
            @for (f of fines(); track f.id) {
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
    main { min-height: 100dvh; padding: 32px; max-width: 560px; margin: 0 auto;
      display: flex; flex-direction: column; gap: 24px; animation: rise 260ms ease-out; }
    header { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; }
    .eyebrow { margin: 0; font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    h1 { margin: 2px 0 0; font: 700 44px/1.05 var(--font-display); letter-spacing: -0.5px; }
    .quiet { color: var(--mut); }
    .sub { margin: 0; font-size: 17px; font-weight: 500; color: var(--mut); }
    .actions { display: flex; align-items: center; gap: 10px; }
    .mute { padding: 10px 12px; cursor: pointer; background: transparent;
      border: 2px solid var(--line); color: var(--mut);
      font: 600 11px/1 var(--font-display); letter-spacing: 0.08em; text-transform: uppercase; }
    .mute:hover { border-color: var(--ink); color: var(--ink); }
    .cta { flex: none; padding: 14px 18px; background: var(--acc); color: var(--on);
      text-decoration: none; font: 700 14px/1 var(--font-display);
      letter-spacing: 0.08em; text-transform: uppercase; }
    .empty { margin: 0; padding: 24px; border: 2px dashed var(--line); color: var(--mut);
      font-size: 16px; }

    .feed { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
    .feed li { animation: rise 300ms ease-out backwards; }
    .feed a { display: block; transition: border-color 120ms ease; padding: 16px; text-decoration: none; color: inherit;
      border: 1px solid var(--line); }
    .feed a:hover { border-color: var(--ink); }
    .top { display: flex; align-items: baseline; gap: 10px; }
    .type { font: 700 22px/1 var(--font-display); }
    .amount { font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums;
      color: var(--mut); margin-right: auto; }
    .pill { flex: none; padding: 4px 8px; border: 1px solid currentColor;
      font: 600 11px/1 var(--font-display); letter-spacing: 0.08em; text-transform: uppercase; }
    .s-proposed { color: var(--mut); }
    .s-valid, .s-upheld { color: var(--acc); }
    .s-buried, .s-withdrawn, .s-overturned { color: var(--mut); opacity: 0.6; }
    .s-disputed { color: var(--hot); }
    .s-paid, .s-payment_pending { color: var(--acc); }
    .who { margin: 10px 0 0; font-size: 16px; font-weight: 600; }
    .reason { margin: 4px 0 0; font-size: 15px; color: var(--mut); }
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
export class Home {
  private readonly supabase = inject(SupabaseService);
  private readonly fines_ = inject(FinesService);
  private readonly router = inject(Router);
  readonly sound = inject(SoundService);

  readonly member = signal<{ display_name: string; role: string } | null>(null);
  readonly phone = signal<string | null>(null);
  readonly fines = signal<Fine[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly money = rands;

  constructor() {
    void this.load();
  }

  private async load() {
    try {
      const session = await this.supabase.session();
      const raw = session?.user.phone;
      this.phone.set(raw ? (raw.startsWith('+') ? raw : `+${raw}`) : null);

      const me = await this.supabase.currentMember();
      this.member.set(me);
      if (me) this.fines.set(await this.fines_.feed());
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not load the feed.');
    } finally {
      this.loading.set(false);
    }
  }

  offenders(f: Fine): string {
    const names = f.fine_offender.map((o) => o.member?.display_name ?? 'someone');
    if (names.length === 0) return 'nobody';
    if (names.length === 1) return names[0];
    const last = names[names.length - 1];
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

  async signOut() {
    await this.supabase.signOut();
    await this.router.navigate(['/']);
  }
}
