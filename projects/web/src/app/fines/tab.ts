import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FinesService, Share, TabRow, rands } from '../core/fines.service';
import { SoundService } from '../core/sound.service';
import { SupabaseService } from '../core/supabase.service';
import { Skeleton } from '../core/skeleton/skeleton';

/** Who owes what, and the treasurer ticking it off. */
@Component({
  selector: 'app-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Skeleton],
  template: `
    <main class="screen">
      <a class="back" routerLink="/home">&larr; Feed</a>
      <h1>The tab</h1>

      @if (loading()) {
        <app-skeleton [rows]="5" label="Loading the tab" />
      } @else if (rows().length === 0) {
        <p class="empty">Nothing owed. Either everyone has paid or nobody has been caught yet.</p>
      } @else {
        <p class="total">
          <span class="label">Outstanding</span>
          <span class="figure">{{ money(outstanding()) }}</span>
        </p>

        <ul class="people">
          @for (r of rows(); track r.member_id) {
            <li [class.settled]="r.owed_cents === 0">
              <button class="row" type="button" (click)="toggle(r)" [attr.aria-expanded]="open() === r.member_id">
                <span class="name">
                  {{ r.display_name }}
                  @if (r.member_id === myId()) { <span class="you">you</span> }
                </span>
                <span class="owed">{{ r.owed_cents === 0 ? 'settled' : money(r.owed_cents) }}</span>
              </button>

              @if (open() === r.member_id) {
                <div class="shares">
                  @if (shares().length === 0) {
                    <p class="quiet">Nothing outstanding.</p>
                  }
                  @for (s of shares(); track s.fine_id) {
                    <div class="share">
                      <div>
                        <span class="type">{{ s.fine.fine_type?.name }}</span>
                        <span class="reason">{{ s.fine.reason }}</span>
                      </div>
                      <span class="amount">{{ money(s.share_cents) }}</span>
                      @if (canSettle()) {
                        <button type="button" (click)="settle(s)" [disabled]="busy()">Paid</button>
                      }
                    </div>
                  }
                </div>
              }
            </li>
          }
        </ul>

        @if (!canSettle()) {
          <p class="hint">Only the treasurer or an admin can mark a fine paid.</p>
        }
      }

      @if (error()) { <p class="note" role="alert">{{ error() }}</p> }
    </main>
  `,
  styles: `
    .back { color: var(--mut); text-decoration: none; font-size: 15px; }
    .back:hover { color: var(--ink); }
    h1 { margin: 0; font: 700 var(--h-screen)/1.05 var(--font-display); letter-spacing: -0.01em; }
    .quiet { margin: 0; color: var(--mut); font-size: 15px; }
    .empty { margin: 0; padding: 24px; border: 2px dashed var(--line); color: var(--mut); font-size: 16px; }
    .total { margin: 0; padding: 18px; border: 2px solid var(--acc);
      display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px; }
    .label { font: 600 12px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    .figure { font: 700 clamp(28px, 9vw, 40px)/1 var(--font-display);
      font-variant-numeric: tabular-nums; }
    .people { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
    .people li { border: 1px solid var(--line); }
    .people li.settled { opacity: 0.6; }
    .row { width: 100%; display: flex; flex-wrap: wrap; align-items: baseline;
      justify-content: space-between; gap: 8px; padding: 14px 16px; cursor: pointer;
      background: transparent; border: none; color: inherit; text-align: left; }
    .name { font-size: 16px; font-weight: 600; }
    .you { margin-left: 6px; font: 600 10px/1 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--on); background: var(--acc); padding: 3px 5px; }
    .owed { font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--mut); }
    .shares { padding: 0 16px 14px; display: flex; flex-direction: column; gap: 8px; }
    .share { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px;
      padding-top: 10px; border-top: 1px solid var(--line); }
    .share > div { flex: 1 1 12ch; display: flex; flex-direction: column; }
    .type { font: 700 15px/1.2 var(--font-display); }
    .reason { font-size: 13px; color: var(--mut); }
    .amount { font-size: 15px; font-variant-numeric: tabular-nums; }
    .share button { flex: none; padding: 8px 14px; cursor: pointer; background: transparent;
      border: 2px solid var(--line); color: var(--ink);
      font: 700 12px/1 var(--font-display); letter-spacing: 0.08em; text-transform: uppercase; }
    .share button:hover:not(:disabled) { border-color: var(--acc); color: var(--acc); }
    .hint { margin: 0; font-size: 14px; color: var(--mut); }
    .note { animation: shake 240ms ease-in-out; margin: 0; padding: 12px 14px;
      border-left: 3px solid var(--hot); font-size: 15px; }
  `,
})
export class TabScreen {
  private readonly fines = inject(FinesService);
  private readonly supabase = inject(SupabaseService);
  private readonly sound = inject(SoundService);

  readonly rows = signal<TabRow[]>([]);
  readonly shares = signal<Share[]>([]);
  readonly open = signal<string | null>(null);
  readonly myId = signal<string | null>(null);
  readonly canSettle = signal(false);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  readonly money = rands;

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const [me, rows] = await Promise.all([this.supabase.currentMember(), this.fines.tab()]);
      this.myId.set(me?.id ?? null);
      this.canSettle.set(me?.role === 'treasurer' || me?.role === 'admin');
      this.rows.set(rows);
    } catch (e) {
      this.error.set(this.msg(e));
    } finally {
      this.loading.set(false);
    }
  }

  outstanding(): number {
    return this.rows().reduce((sum, r) => sum + r.owed_cents, 0);
  }

  async toggle(r: TabRow): Promise<void> {
    if (this.open() === r.member_id) {
      this.open.set(null);
      return;
    }
    this.open.set(r.member_id);
    this.shares.set([]);
    try {
      this.shares.set(await this.fines.unpaidShares(r.member_id));
    } catch (e) {
      this.error.set(this.msg(e));
    }
  }

  async settle(s: Share): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.fines.setSharePaid(s.fine_id, s.member_id, true);
      this.sound.seconded();
      // Both the totals and the open list move, so re-read rather than patch.
      const [rows, shares] = await Promise.all([
        this.fines.tab(),
        this.fines.unpaidShares(s.member_id),
      ]);
      this.rows.set(rows);
      this.shares.set(shares);
    } catch (e) {
      this.error.set(this.msg(e));
      this.sound.nope();
    } finally {
      this.busy.set(false);
    }
  }

  private msg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e).message);
    return 'Something went wrong.';
  }
}
