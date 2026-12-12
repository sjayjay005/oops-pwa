import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Dispute, FinesService, rands } from '../core/fines.service';
import { SoundService } from '../core/sound.service';
import { SupabaseService } from '../core/supabase.service';
import { Skeleton } from '../core/skeleton/skeleton';

/** Open votes and settled ones, per docs/requirements.md "Dispute list". */
@Component({
  selector: 'app-disputes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Skeleton],
  template: `
    <main class="screen">
      <a class="back" routerLink="/home">&larr; Feed</a>
      <h1>Disputes</h1>

      @if (loading()) {
        <app-skeleton [rows]="3" label="Loading disputes" />
      } @else if (all().length === 0) {
        <p class="empty">Nobody has argued with a fine yet.</p>
      } @else {
        @if (open().length > 0) {
          <section>
            <h2>Open</h2>
            @for (d of open(); track d.id) {
              <article class="ticket">
                <div class="stub">
                  <span class="amount">{{ money(d.fine.amount_cents) }}</span>
                  <span class="type">{{ d.fine.fine_type?.name }}</span>
                </div>
                <div class="body">
                  <p class="who">{{ d.member?.display_name }} disputes it</p>
                  <p class="reason">{{ d.reason }}</p>
                  <p class="orig">Fined for: {{ d.fine.reason }}</p>
                  <p class="meta">
                    {{ upholds(d) }} uphold &middot; {{ overturns(d) }} overturn &middot;
                    {{ remaining(d.closes_at) }}
                  </p>

                  @if (canVote(d)) {
                    <div class="votes">
                      <button type="button" (click)="vote(d, true)" [disabled]="busy()">Uphold</button>
                      <button type="button" class="against" (click)="vote(d, false)" [disabled]="busy()">
                        Overturn
                      </button>
                    </div>
                  } @else {
                    <p class="hint">{{ whyNot(d) }}</p>
                  }
                </div>
              </article>
            }
          </section>
        }

        @if (closed().length > 0) {
          <section>
            <h2>Settled</h2>
            @for (d of closed(); track d.id) {
              <article class="ticket done">
                <div class="stub">
                  <span class="amount">{{ money(d.fine.amount_cents) }}</span>
                  <span class="type">{{ d.fine.fine_type?.name }}</span>
                </div>
                <div class="body">
                  <p class="who">
                    {{ d.outcome === 'upheld' ? 'Upheld' : 'Overturned' }}
                    &middot; {{ upholds(d) }}&ndash;{{ overturns(d) }}
                  </p>
                  <p class="reason">{{ d.reason }}</p>
                </div>
              </article>
            }
          </section>
        }
      }

      @if (error()) { <p class="note" role="alert">{{ error() }}</p> }
    </main>
  `,
  styles: `
    .back { color: var(--mut); text-decoration: none; font-size: 15px; }
    h1 { margin: 0; font: 700 var(--h-screen)/1.05 var(--font-display); letter-spacing: -0.01em; }
    h2 { margin: 0 0 8px; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    section { display: flex; flex-direction: column; gap: 8px; }
    .quiet { margin: 0; color: var(--mut); font-size: 15px; }
    .empty { margin: 0; padding: 24px; border: 2px dashed var(--line); color: var(--mut); }

    /* Every fine is a ticket: amount on a stub, a dashed perforation, then the
       reason -- docs/design/README.md. */
    .ticket { display: flex; border: 1.5px solid var(--line); }
    .ticket.done { opacity: 0.7; }
    .stub { flex: none; width: 92px; padding: 12px 10px; display: flex; flex-direction: column;
      gap: 2px; background: var(--acc); color: var(--on);
      border-right: 2px dashed var(--bg); }
    .amount { font: 700 22px/1 var(--font-display); font-variant-numeric: tabular-nums; }
    .type { font: 600 13px/1.2 var(--font-display); letter-spacing: 0.06em; text-transform: uppercase; }
    .body { flex: 1; min-width: 0; padding: 12px 14px; display: flex; flex-direction: column; gap: 4px; }
    .who { margin: 0; font-size: 16px; font-weight: 600; }
    .reason { margin: 0; font-size: 15px; }
    .orig { margin: 0; font-size: 13px; color: var(--mut); }
    .meta { margin: 4px 0 0; font-size: 13px; color: var(--mut);
      font-variant-numeric: tabular-nums; }
    .votes { display: flex; gap: 8px; margin-top: 8px; }
    .votes button { flex: 1; min-height: 44px; padding: 0 12px; cursor: pointer;
      border: 0; background: var(--acc); color: var(--on);
      font: 600 15px var(--font-display); }
    .votes .against { background: none; border: 1.5px solid var(--line); color: var(--ink); }
    .hint { margin: 6px 0 0; font-size: 13px; color: var(--mut); }
    .note { animation: shake 240ms ease-in-out; margin: 0; padding: 12px 14px;
      border-left: 3px solid var(--hot); font-size: 15px; }
  `,
})
export class Disputes {
  private readonly fines = inject(FinesService);
  private readonly supabase = inject(SupabaseService);
  private readonly sound = inject(SoundService);

  readonly all = signal<Dispute[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  private readonly myId = signal<string | null>(null);

  readonly money = rands;

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const [me, all] = await Promise.all([this.supabase.currentMember(), this.fines.disputes()]);
      this.myId.set(me?.id ?? null);
      this.all.set(all);
    } catch (e) {
      this.error.set(this.msg(e));
    } finally {
      this.loading.set(false);
    }
  }

  open(): Dispute[] {
    return this.all().filter((d) => d.outcome === null);
  }

  closed(): Dispute[] {
    return this.all().filter((d) => d.outcome !== null);
  }

  upholds(d: Dispute): number {
    return d.dispute_vote.filter((v) => v.uphold).length;
  }

  overturns(d: Dispute): number {
    return d.dispute_vote.filter((v) => !v.uphold).length;
  }

  /** Mirrors cast_dispute_vote, so a button is only offered where it would work. */
  canVote(d: Dispute): boolean {
    const me = this.myId();
    if (!me || d.outcome !== null) return false;
    if (d.fine.issuer?.id === me) return false;
    if (d.member?.id === me) return false;
    return !d.dispute_vote.some((v) => v.member_id === me);
  }

  whyNot(d: Dispute): string {
    const me = this.myId();
    if (!me) return '';
    if (d.member?.id === me) return "You raised this one, so the team decides it.";
    if (d.fine.issuer?.id === me) return "You issued this fine, so you can't vote on it.";
    if (d.dispute_vote.some((v) => v.member_id === me)) return "You've voted.";
    return '';
  }

  remaining(closesAt: string): string {
    const ms = new Date(closesAt).getTime() - Date.now();
    if (ms <= 0) return 'closing';
    const hours = Math.floor(ms / 3_600_000);
    if (hours >= 1) return `${hours} hour${hours === 1 ? '' : 's'} to vote`;
    return `${Math.max(1, Math.floor(ms / 60_000))} min to vote`;
  }

  async vote(d: Dispute, uphold: boolean): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.fines.voteOnDispute(d.fine.id, uphold);
      this.sound.seconded();
      this.all.set(await this.fines.disputes());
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
