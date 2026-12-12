import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { rands } from '../core/fines.service';
import { PotEntry, TeamService } from '../core/team.service';
import { SupabaseService } from '../core/supabase.service';
import { downloadCsv, toCsv } from '../core/csv';
import { Skeleton } from '../core/skeleton/skeleton';

/** PL-1: every rand in and out, with a running balance. */
@Component({
  selector: 'app-ledger',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, Skeleton],
  template: `
    <main class="screen">
      <a class="back" routerLink="/stats">&larr; Stats</a>
      <h1>Pot ledger</h1>

      @if (loading()) {
        <app-skeleton [rows]="4" label="Loading the ledger" />
      } @else {
        <section class="bal">
          <p class="label">Balance</p>
          <p class="figure">{{ money(balance()) }}</p>
        </section>

        @if (canKeep()) {
          <section>
            <h2>Record</h2>
            <form class="add" (ngSubmit)="add()">
              <select name="dir" [(ngModel)]="direction" [disabled]="busy()">
                <option value="in">Money in</option>
                <option value="out">Money out</option>
              </select>
              <input name="amt" type="number" min="1" step="1" placeholder="Rands"
                     [(ngModel)]="rand" [disabled]="busy()" />
              <input name="desc" placeholder="What for?" [(ngModel)]="description" [disabled]="busy()" />
              <button type="submit" [disabled]="busy() || !rand || !description.trim()">Add</button>
            </form>
            <p class="hint">Spending needs a second person to approve it.</p>
          </section>
        }

        <section>
          <h2>{{ entries().length }} entries</h2>
          @if (entries().length > 0) {
            <button type="button" class="export" (click)="exportCsv()">
              Download as a spreadsheet
            </button>
          }
          @if (entries().length === 0) {
            <p class="empty">Nothing in or out yet.</p>
          }
          @for (row of withBalance(); track row.e.id) {
            <div class="row" [class.out]="row.e.direction === 'out'">
              <div class="what">
                <p class="line">{{ row.e.description }}</p>
                <p class="sub2">
                  {{ row.e.occurred_on }} &middot; {{ row.e.recorder?.display_name }}
                  @if (row.e.direction === 'out') {
                    &middot;
                    {{ row.e.approver ? 'approved by ' + row.e.approver.display_name : 'awaiting approval' }}
                  }
                </p>
              </div>
              <div class="figures">
                <span class="amt">{{ row.e.direction === 'in' ? '+' : '−' }}{{ money(row.e.amount_cents) }}</span>
                <span class="run">{{ money(row.balance) }}</span>
              </div>
              @if (canKeep() && row.e.direction === 'out' && !row.e.approver) {
                <button type="button" (click)="approve(row.e)" [disabled]="busy()">Approve</button>
              }
            </div>
          }
        </section>
      }

      @if (error()) { <p class="note" role="alert">{{ error() }}</p> }
    </main>
  `,
  styles: `
    .export { align-self: flex-start; min-height: 44px; padding: 0 14px; cursor: pointer;
      background: none; color: var(--ink); border: 1.5px solid var(--line);
      font: 700 14px var(--font-display); }
    .export:focus-visible { outline: 3px solid var(--hot); outline-offset: 2px; }
    .back { color: var(--mut); text-decoration: none; font-size: 15px; }
    h1 { margin: 0; font: 700 var(--h-screen)/1.05 var(--font-display); letter-spacing: -0.01em; }
    h2 { margin: 0 0 8px; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    section { display: flex; flex-direction: column; gap: 2px; }
    .quiet { margin: 0; color: var(--mut); }
    .empty { margin: 0; padding: 18px; border: 1.5px dashed var(--line); color: var(--mut); }
    .bal { padding: 16px; border: 1.5px solid var(--acc); gap: 2px; }
    .label { margin: 0; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    .figure { margin: 2px 0 0; font: 700 clamp(34px, 11vw, 48px)/1 var(--font-display);
      font-variant-numeric: tabular-nums; }
    .add { display: flex; flex-wrap: wrap; gap: 6px; }
    .add select, .add input { min-height: 48px; padding: 0 12px; background: none; color: var(--ink);
      border: 1.5px solid var(--line); font: 600 15px var(--font-body); }
    .add input[name='amt'] { width: 7em; }
    .add input[name='desc'] { flex: 1 1 12ch; min-width: 0; }
    .add button { min-height: 48px; padding: 0 18px; cursor: pointer; border: 0;
      background: var(--acc); color: var(--on); font: 600 15px var(--font-display); }
    .row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
      padding: 10px 14px; border: 1px solid var(--line); }
    .row.out { border-left: 3px solid var(--hot); }
    .what { flex: 1; min-width: 0; }
    .line { margin: 0; font-size: 15px; font-weight: 600; }
    .sub2 { margin: 2px 0 0; font-size: 12px; color: var(--mut); }
    .figures { display: flex; flex-direction: column; align-items: flex-end; }
    .amt { font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .run { font-size: 12px; color: var(--mut); font-variant-numeric: tabular-nums; }
    .row button { min-height: 40px; padding: 0 12px; cursor: pointer; background: none;
      border: 1.5px solid var(--line); color: var(--ink); font: 600 12px var(--font-display); }
    .hint { margin: 0; font-size: 13px; color: var(--mut); }
    .note { margin: 0; padding: 12px 14px; border-left: 3px solid var(--hot); font-size: 15px; }
  `,
})
export class Ledger {

  protected exportCsv(): void {
    const rows = [...this.entries()]
      .reverse()
      .map((e) => [
        e.occurred_on,
        e.direction === 'in' ? 'In' : 'Out',
        (e.amount_cents / 100).toFixed(2),
        e.description,
        e.recorder?.display_name ?? '',
        e.approver?.display_name ?? '',
      ]);
    const csv = toCsv(
      ['Date', 'Direction', 'Amount (R)', 'What for', 'Recorded by', 'Approved by'],
      rows,
    );
    downloadCsv(`oops-ledger-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  }
  private readonly teams = inject(TeamService);
  private readonly supabase = inject(SupabaseService);

  readonly entries = signal<PotEntry[]>([]);
  readonly canKeep = signal(false);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  direction: 'in' | 'out' = 'in';
  rand: number | null = null;
  description = '';

  readonly money = rands;

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const [entries, me] = await Promise.all([this.teams.ledger(), this.supabase.currentMember()]);
      this.entries.set(entries);
      this.canKeep.set(me?.role === 'treasurer' || me?.role === 'admin');
    } catch (e) {
      this.error.set(this.msg(e));
    } finally {
      this.loading.set(false);
    }
  }

  balance(): number {
    return this.entries().reduce(
      (n, e) => n + (e.direction === 'in' ? e.amount_cents : -e.amount_cents),
      0,
    );
  }

  /**
   * The running balance belongs with each row, but the list is newest first,
   * so it is worked out oldest first and then turned back round.
   */
  withBalance(): { e: PotEntry; balance: number }[] {
    const oldestFirst = [...this.entries()].reverse();
    let running = 0;
    const rows = oldestFirst.map((e) => {
      running += e.direction === 'in' ? e.amount_cents : -e.amount_cents;
      return { e, balance: running };
    });
    return rows.reverse();
  }

  async add(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.teams.addPotEntry(this.direction, Math.round((this.rand ?? 0) * 100), this.description);
      this.rand = null;
      this.description = '';
      this.entries.set(await this.teams.ledger());
    } catch (e) {
      this.error.set(this.msg(e));
    } finally {
      this.busy.set(false);
    }
  }

  async approve(e: PotEntry): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.teams.approvePotEntry(e.id);
      this.entries.set(await this.teams.ledger());
    } catch (err) {
      this.error.set(this.msg(err));
    } finally {
      this.busy.set(false);
    }
  }

  private msg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e).message);
    return 'Something went wrong.';
  }
}
