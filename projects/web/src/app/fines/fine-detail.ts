import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Fine, FinesService, rands } from '../core/fines.service';
import { SupabaseService } from '../core/supabase.service';
import { SoundService } from '../core/sound.service';

/** One fine, and the button that makes it count. */
@Component({
  selector: 'app-fine-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormsModule],
  template: `
    <main class="screen">
      <a class="back" routerLink="/home">&larr; Feed</a>

      @if (loading()) {
        <p class="quiet">Loading...</p>
      } @else if (!fine()) {
        <h1>Not found</h1>
        <p class="quiet">That fine isn't on your team, or it never existed.</p>
      } @else {
        <header>
          <p class="eyebrow" [class.flash]="justSeconded()">{{ label(fine()!.state) }}</p>
          <h1>{{ fine()!.fine_type?.name }}</h1>
          <p class="amount">
            {{ money(fine()!.amount_cents) }}
            @if (fine()!.fine_offender.length > 1) {
              <span class="split">{{ fine()!.split === 'each' ? 'each' : 'split between them' }}</span>
            }
          </p>
        </header>

        <p class="reason">{{ fine()!.reason }}</p>

        <dl class="facts">
          <dt>Issued by</dt>
          <dd>{{ fine()!.issuer?.display_name }}</dd>
          <dt>Seconds</dt>
          <dd>{{ fine()!.fine_second.length }} of 2</dd>
          @if (fine()!.state === 'proposed') {
            <dt>Window</dt>
            <dd>{{ remaining(fine()!.expires_at) }}</dd>
          }
        </dl>

        <section>
          <h2>Who's paying</h2>
          <ul class="people">
            @for (o of fine()!.fine_offender; track o.member?.id) {
              <li>
                <span>{{ o.member?.display_name }}</span>
                <span class="share">{{ money(o.share_cents) }}</span>
              </li>
            }
          </ul>
        </section>

        @if (canSecond()) {
          <button type="button" (click)="second()" [disabled]="busy()">
            {{ busy() ? 'Seconding...' : 'Second this fine' }}
          </button>
          <p class="hint">
            Two seconds make it valid. The issuer and anyone being fined can't second it.
          </p>
        } @else {
          <p class="hint">{{ whyNot() }}</p>
        }
      }

      @if (canDispute()) {
        @if (!disputing()) {
          <button class="ghost" type="button" (click)="disputing.set(true)">Dispute this</button>
        } @else {
          <form class="dispute" (ngSubmit)="dispute()">
            <label for="why">Why is it unfair?</label>
            <textarea id="why" name="why" rows="3" [(ngModel)]="why" [disabled]="busy()"></textarea>
            <p class="hint">
              It goes to a team vote for 48 hours. The issuer, anyone fined and the seconders
              can't vote. A tie, or fewer than three votes, goes your way.
            </p>
            <div class="pair">
              <button type="submit" [disabled]="busy() || !why.trim()">Send it to a vote</button>
              <button class="ghost" type="button" (click)="disputing.set(false)" [disabled]="busy()">
                Cancel
              </button>
            </div>
          </form>
        }
      }

      @if (error()) {
        <p class="note" role="alert">{{ error() }}</p>
      }
    </main>
  `,
  styles: `

    .back { color: var(--mut); text-decoration: none; font-size: 15px; }
    .back:hover { color: var(--ink); }
    .eyebrow { margin: 0; font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    h1 { margin: 2px 0 0; font: 700 var(--h-screen)/1.05 var(--font-display); letter-spacing: -0.01em; }
    .amount { margin: 6px 0 0; font-size: 20px; font-weight: 600;
      font-variant-numeric: tabular-nums; }
    .split { margin-left: 8px; font-size: 14px; font-weight: 500; color: var(--mut); }
    .reason { margin: 0; padding: 16px; border-left: 3px solid var(--line);
      font-size: 17px; line-height: 1.5; }
    .facts { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 6px 16px;
      align-items: baseline; }
    dt { font: 600 12px/1.4 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    dd { margin: 0; font-size: 16px; }
    h2 { margin: 0 0 8px; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    .people { list-style: none; margin: 0; padding: 0; display: flex;
      flex-direction: column; gap: 2px; }
    .people li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px;
      padding: 12px 14px; border: 1px solid var(--line); font-size: 16px; }
    .share { font-variant-numeric: tabular-nums; color: var(--mut); }
    button { padding: 16px; border: none; cursor: pointer; background: var(--acc);
      color: var(--on); font: 700 16px/1 var(--font-display);
      letter-spacing: 0.08em; text-transform: uppercase; }
    button:disabled { opacity: 0.5; cursor: default; }
    .quiet { margin: 0; color: var(--mut); font-size: 15px; }
    .dispute { display: flex; flex-direction: column; gap: 8px; }
    .dispute label { font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    textarea { padding: 12px; background: none; color: var(--ink);
      border: 1.5px solid var(--line); font: 400 16px var(--font-body); resize: vertical; }
    .pair { display: flex; gap: 8px; flex-wrap: wrap; }
    .pair button { flex: 1 1 12ch; }
    .ghost { min-height: 48px; padding: 0 18px; cursor: pointer; background: none;
      border: 1.5px solid var(--line); color: var(--ink);
      font: 600 15px var(--font-display); }
    .hint { margin: 0; font-size: 14px; color: var(--mut); line-height: 1.5; }
    .flash { animation: pop 420ms ease-out; color: var(--acc); }
    .note { animation: shake 240ms ease-in-out; margin: 0; padding: 12px 14px; border-left: 3px solid var(--hot);
      font-size: 15px; line-height: 1.5; }
  `,
})
export class FineDetail implements OnInit {
  private readonly fines = inject(FinesService);
  private readonly supabase = inject(SupabaseService);
  private readonly sound = inject(SoundService);

  /** Bound from the route by withComponentInputBinding. */
  readonly id = input.required<string>();

  readonly fine = signal<Fine | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly justSeconded = signal(false);
  readonly disputing = signal(false);
  why = '';
  private readonly myId = signal<string | null>(null);

  readonly money = rands;

  /**
   * Not the constructor: route inputs are bound after construction, so reading
   * a required input there throws NG0950 -- which it did on every single fine,
   * because issuing one navigates straight here.
   */
  ngOnInit() {
    void this.load();
  }

  private async load() {
    try {
      const [me, f] = await Promise.all([this.supabase.currentMember(), this.fines.fine(this.id())]);
      this.myId.set(me?.id ?? null);
      this.fine.set(f);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not load the fine.');
    } finally {
      this.loading.set(false);
    }
  }

  /** Mirrors check_second, so the button is not offered where it would be refused. */
  canSecond(): boolean {
    const f = this.fine();
    const me = this.myId();
    if (!f || !me) return false;
    if (f.state !== 'proposed' && f.state !== 'valid') return false;
    if (f.issuer?.id === me) return false;
    if (f.fine_offender.some((o) => o.member?.id === me)) return false;
    return !f.fine_second.some((s) => s.member_id === me);
  }

  whyNot(): string {
    const f = this.fine();
    const me = this.myId();
    if (!f || !me) return '';
    if (f.issuer?.id === me) return "You issued this one, so you can't second it.";
    if (f.fine_offender.some((o) => o.member?.id === me)) return "You're being fined, so you can't second it.";
    if (f.fine_second.some((s) => s.member_id === me)) return "You've already seconded this.";
    if (f.state !== 'proposed' && f.state !== 'valid') return 'This fine can no longer be seconded.';
    return '';
  }

  /**
   * Mirrors raise_dispute: only someone being fined, only while valid, and only
   * inside the 48 hours from validation.
   */
  canDispute(): boolean {
    const f = this.fine();
    const me = this.myId();
    if (!f || !me || f.state !== 'valid') return false;
    if (!f.fine_offender.some((o) => o.member?.id === me)) return false;
    const validated = f.validated_at ? new Date(f.validated_at).getTime() : null;
    if (!validated) return false;
    return Date.now() - validated < 48 * 3_600_000;
  }

  async dispute() {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.fines.raiseDispute(this.id(), this.why);
      this.sound.seconded();
      this.disputing.set(false);
      this.why = '';
      this.fine.set(await this.fines.fine(this.id()));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not raise the dispute.');
      this.sound.nope();
    } finally {
      this.busy.set(false);
    }
  }

  label(state: string): string {
    return state.replace('_', ' ');
  }

  remaining(expiresAt: string): string {
    const ms = new Date(expiresAt).getTime() - Date.now();
    if (ms <= 0) return 'closed';
    const hours = Math.floor(ms / 3_600_000);
    if (hours >= 24) {
      const days = Math.floor(hours / 24);
      return `${days} day${days === 1 ? '' : 's'} left`;
    }
    if (hours >= 1) return `${hours} hour${hours === 1 ? '' : 's'} left`;
    return `${Math.max(1, Math.floor(ms / 60_000))} min left`;
  }

  async second() {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.fines.second(this.id());
      this.fine.set(await this.fines.fine(this.id()));
      this.sound.seconded();
      this.justSeconded.set(true);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not second the fine.');
      this.sound.nope();
    } finally {
      this.busy.set(false);
    }
  }
}
