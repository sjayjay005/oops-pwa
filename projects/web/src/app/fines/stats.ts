import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Fine, FinesService, TabRow, rands } from '../core/fines.service';
import { PotEntry, TeamService } from '../core/team.service';
import { countsAgainstYou, DEAD } from '../core/buckets';
import { SupabaseService } from '../core/supabase.service';
import { Skeleton } from '../core/skeleton/skeleton';

/** The pot, the most wanted, and your own record. */
@Component({
  selector: 'app-stats',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Skeleton],
  template: `
    <main class="screen">
      <a class="back" routerLink="/home">&larr; Home</a>
      <h1>Stats</h1>

      @if (loading()) {
        <app-skeleton [rows]="3" label="Loading stats" />
      } @else {
        <section class="pot">
          <p class="label">In the pot</p>
          <p class="figure">{{ money(balance()) }}</p>
          <p class="sub2">
            {{ money(collected()) }} collected &middot; {{ money(spent()) }} spent &middot;
            {{ money(outstanding()) }} still owed
          </p>
          <a class="cta" routerLink="/ledger">See the ledger</a>
        </section>

        <section>
          <h2>Most wanted</h2>
          @if (wanted().length === 0) {
            <p class="empty">Nobody has a valid fine yet.</p>
          }
          @for (r of wanted(); track r.member_id; let i = $index) {
            <div class="row">
              <span class="rank">{{ i + 1 }}</span>
              <span class="who">{{ r.display_name }}</span>
              <span class="amt">{{ money(r.owed_cents + r.paid_cents) }}</span>
            </div>
          }
        </section>

        <section>
          <h2>The sheriffs</h2>
          @if (sheriffs().length === 0) {
            <p class="empty">Nobody has issued a fine that stuck yet.</p>
          }
          @for (r of sheriffs(); track r.name; let i = $index) {
            <div class="row">
              <span class="rank">{{ i + 1 }}</span>
              <span class="who">{{ r.name }}</span>
              <span class="amt">{{ r.count }}</span>
            </div>
          }
        </section>

        <section>
          <h2>Longest clean runs</h2>
          <p class="hint">Days since each person was last fined.</p>
          @for (r of cleanRuns(); track r.name; let i = $index) {
            <div class="row">
              <span class="rank">{{ i + 1 }}</span>
              <span class="who">{{ r.name }}</span>
              <span class="amt">{{ r.days === null ? 'never' : r.days + 'd' }}</span>
            </div>
          }
        </section>

        <section>
          <h2>Your record</h2>
          <dl class="record">
            <dt>Fines against you</dt><dd>{{ mine().length }}</dd>
            <dt>Still owed</dt><dd>{{ money(myOwed()) }}</dd>
            <dt>Settled</dt><dd>{{ money(myPaid()) }}</dd>
            <dt>Fines you issued</dt><dd>{{ issued() }}</dd>
            <dt>Seconds given</dt><dd>{{ seconded() }}</dd>
            <dt>Days since your last</dt><dd>{{ cleanDays() }}</dd>
          </dl>
        </section>
      }

      @if (error()) { <p class="note" role="alert">{{ error() }}</p> }
    </main>
  `,
  styles: `
    .back { color: var(--mut); text-decoration: none; font-size: 15px; }
    h1 { margin: 0; font: 700 var(--h-screen)/1.05 var(--font-display); letter-spacing: -0.01em; }
    h2 { margin: 0 0 8px; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    section { display: flex; flex-direction: column; gap: 2px; }
    .quiet { margin: 0; color: var(--mut); }
    .empty { margin: 0; padding: 18px; border: 1.5px dashed var(--line); color: var(--mut); }
    .pot { padding: 16px; border: 1.5px solid var(--acc); gap: 2px; }
    .label { margin: 0; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    .figure { margin: 2px 0 0; font: 700 clamp(38px, 13vw, 56px)/1 var(--font-display);
      font-variant-numeric: tabular-nums; }
    .sub2 { margin: 4px 0 0; font-size: 13px; color: var(--mut); }
    .cta { margin-top: 10px; align-self: flex-start; min-height: 44px; padding: 0 16px;
      display: inline-flex; align-items: center; background: var(--acc); color: var(--on);
      text-decoration: none; font: 600 15px var(--font-display); }
    .row { display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 8px 14px;
      border: 1px solid var(--line); }
    .rank { flex: none; width: 24px; font: 700 18px var(--font-display); color: var(--mut); }
    .who { flex: 1; min-width: 0; font-size: 16px; font-weight: 600; }
    .amt { font-variant-numeric: tabular-nums; }
    .record { margin: 0; display: grid; grid-template-columns: 1fr auto; gap: 2px 16px; }
    .record dt { padding: 10px 14px; border: 1px solid var(--line); border-right: 0;
      font-size: 14px; color: var(--mut); }
    .record dd { margin: 0; padding: 10px 14px; border: 1px solid var(--line); border-left: 0;
      font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; text-align: right; }
    .note { margin: 0; padding: 12px 14px; border-left: 3px solid var(--hot); font-size: 15px; }
  `,
})
export class Stats {
  private readonly fines = inject(FinesService);
  private readonly teams = inject(TeamService);
  private readonly supabase = inject(SupabaseService);

  readonly tab = signal<TabRow[]>([]);
  readonly feed = signal<Fine[]>([]);
  readonly entries = signal<PotEntry[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  private readonly myId = signal<string | null>(null);

  readonly money = rands;

  constructor() {
    void this.load();
  }

  /** Who issues the fines that stick. The other half of Most Wanted. */
  sheriffs(): { name: string; count: number }[] {
    const tally = new Map<string, number>();
    for (const f of this.feed()) {
      if (DEAD.includes(f.state)) continue;
      const who = f.issuer?.display_name ?? 'Someone';
      tally.set(who, (tally.get(who) ?? 0) + 1);
    }
    return [...tally.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 5);
  }

  /** Days since each person was last fined. Null means never, which wins. */
  cleanRuns(): { name: string; days: number | null }[] {
    const last = new Map<string, number>();
    const names = new Set<string>();
    for (const r of this.tab()) names.add(r.display_name);
    for (const f of this.feed()) {
      if (DEAD.includes(f.state)) continue;
      for (const o of f.fine_offender) {
        const who = o.member?.display_name;
        if (!who) continue;
        names.add(who);
        const when = new Date(f.created_at).getTime();
        last.set(who, Math.max(last.get(who) ?? 0, when));
      }
    }
    const now = Date.now();
    return [...names]
      .map((name) => {
        const at = last.get(name);
        return {
          name,
          days: at === undefined ? null : Math.floor((now - at) / 86_400_000),
        };
      })
      .sort((a, b) => {
        if (a.days === null && b.days === null) return a.name.localeCompare(b.name);
        if (a.days === null) return -1;
        if (b.days === null) return 1;
        return b.days - a.days;
      })
      .slice(0, 5);
  }

  private async load(): Promise<void> {
    try {
      const [me, tab, feed, entries] = await Promise.all([
        this.supabase.currentMember(),
        this.fines.tab(),
        this.fines.feed(),
        this.teams.ledger(),
      ]);
      this.myId.set(me?.id ?? null);
      this.tab.set(tab);
      this.feed.set(feed);
      this.entries.set(entries);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not load the stats.');
    } finally {
      this.loading.set(false);
    }
  }

  collected(): number {
    return this.entries().filter((e) => e.direction === 'in').reduce((n, e) => n + e.amount_cents, 0);
  }

  spent(): number {
    return this.entries().filter((e) => e.direction === 'out').reduce((n, e) => n + e.amount_cents, 0);
  }

  /** What the ledger says is actually there, not what people owe. */
  balance(): number {
    return this.collected() - this.spent();
  }

  outstanding(): number {
    return this.tab().reduce((n, r) => n + r.owed_cents, 0);
  }

  /** Highest total of valid fines, settled or not -- the Most Wanted award. */
  wanted(): TabRow[] {
    return [...this.tab()]
      .sort((a, b) => b.owed_cents + b.paid_cents - (a.owed_cents + a.paid_cents))
      .filter((r) => r.owed_cents + r.paid_cents > 0)
      .slice(0, 5);
  }

  /**
   * Fines that actually counted. A voided or buried one is not a fine against
   * anybody, so it does not belong in their record.
   */
  mine(): Fine[] {
    const me = this.myId();
    return this.feed().filter(
      (f) => f.fine_offender.some((o) => o.member?.id === me) && countsAgainstYou(f),
    );
  }

  myOwed(): number {
    return this.tab().find((r) => r.member_id === this.myId())?.owed_cents ?? 0;
  }

  myPaid(): number {
    return this.tab().find((r) => r.member_id === this.myId())?.paid_cents ?? 0;
  }

  issued(): number {
    return this.feed().filter((f) => f.issuer?.id === this.myId()).length;
  }

  seconded(): number {
    const me = this.myId();
    return this.feed().filter((f) => f.fine_second.some((s) => s.member_id === me)).length;
  }

  /** A halo streak, in the plainest form: days since your last valid fine. */
  cleanDays(): string {
    const me = this.myId();
    const last = this.mine()
      .filter((f) => ['valid', 'upheld', 'payment_pending', 'paid'].includes(f.state))
      .map((f) => new Date(f.validated_at ?? f.created_at).getTime())
      .sort((a, b) => b - a)[0];
    void me;
    if (!last) return 'never fined';
    return String(Math.floor((Date.now() - last) / 86_400_000));
  }
}
