import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CommonFine, FineType, FinesService, Member, rands } from '../core/fines.service';
import { SupabaseService } from '../core/supabase.service';
import { SoundService } from '../core/sound.service';

/** Who, what, why. The database decides whether it is allowed. */
@Component({
  selector: 'app-issue',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink],
  template: `
    <main>
      <a class="back" routerLink="/home">&larr; Feed</a>
      <h1>Fine someone</h1>

      @if (loading()) {
        <p class="quiet">Loading...</p>
      } @else {
        <form (ngSubmit)="submit()">
          <fieldset>
            <legend>Who</legend>
            <div class="chips">
              @for (m of others(); track m.id) {
                <button
                  type="button"
                  class="chip"
                  [class.on]="picked().has(m.id)"
                  [attr.aria-pressed]="picked().has(m.id)"
                  (click)="toggle(m.id)"
                >{{ m.display_name }}</button>
              }
            </div>
            @if (others().length === 0) {
              <p class="quiet">There's nobody else on the team yet.</p>
            }
          </fieldset>

          @if (commons().length > 0) {
            <fieldset>
              <legend>Common ones</legend>
              <div class="chips">
                @for (c of commons(); track c.id) {
                  <button type="button" class="chip" (click)="useCommon(c)">{{ c.reason }}</button>
                }
              </div>
            </fieldset>
          }

          <label for="type">Fine</label>
          <select id="type" name="type" [(ngModel)]="typeId">
            @for (t of types(); track t.id) {
              <option [value]="t.id">
                {{ t.name }}@if (t.amount_cents !== null) { &nbsp;&mdash;&nbsp;{{ money(t.amount_cents) }} }
              </option>
            }
          </select>

          @if (customAmount()) {
            <label for="amount">Amount in rands</label>
            <input
              id="amount"
              name="amount"
              type="number"
              inputmode="decimal"
              [min]="minRands()"
              [max]="maxRands()"
              [step]="1"
              [(ngModel)]="amountRands"
            />
            <p class="hint">Between R{{ minRands() }} and R{{ maxRands() }}.</p>
          }

          @if (picked().size > 1) {
            <label for="split">For {{ picked().size }} people</label>
            <select id="split" name="split" [(ngModel)]="split">
              <option value="each">Each pays the full amount</option>
              <option value="split">Split the amount between them</option>
            </select>
          }

          <label for="reason">Reason</label>
          <textarea
            id="reason"
            name="reason"
            rows="3"
            placeholder="What did they do?"
            [(ngModel)]="reason"
          ></textarea>

          <button type="submit" [disabled]="busy() || picked().size === 0 || !reason.trim()">
            {{ busy() ? 'Issuing...' : 'Issue the fine' }}
          </button>
          <p class="hint">It needs two other people to second it before it counts.</p>
        </form>
      }

      @if (error()) {
        <p class="note" role="alert">{{ error() }}</p>
      }
    </main>
  `,
  styles: `
    main { min-height: 100dvh; padding: 32px; max-width: 560px; margin: 0 auto;
      display: flex; flex-direction: column; gap: 20px; animation: rise 260ms ease-out; }
    .back { color: var(--mut); text-decoration: none; font-size: 15px; }
    .back:hover { color: var(--ink); }
    h1 { margin: 0; font: 700 44px/1.05 var(--font-display); letter-spacing: -0.5px; }
    .quiet { margin: 0; color: var(--mut); font-size: 15px; }
    form { display: flex; flex-direction: column; gap: 8px; }
    fieldset { margin: 0 0 12px; padding: 0; border: 0; }
    legend, label { padding: 0; font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    legend { margin-bottom: 8px; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip { padding: 10px 14px; cursor: pointer; background: transparent;
      transition: border-color 120ms ease, background 120ms ease;
      border: 2px solid var(--line); color: var(--ink); font-size: 15px; text-align: left; }
    .chip:hover { border-color: var(--ink); }
    .chip.on { background: var(--acc); color: var(--on); border-color: var(--acc);
      animation: pop 180ms ease-out; }
    select, input, textarea { padding: 14px 16px; background: transparent;
      border: 2px solid var(--line); font-size: 17px; }
    textarea { resize: vertical; }
    select:focus-visible, input:focus-visible, textarea:focus-visible { border-color: var(--acc); }
    .hint { margin: 0; font-size: 14px; color: var(--mut); }
    button[type='submit'] { margin-top: 12px; padding: 16px; border: none; cursor: pointer;
      background: var(--acc); color: var(--on);
      font: 700 16px/1 var(--font-display); letter-spacing: 0.08em; text-transform: uppercase; }
    button[type='submit']:disabled { opacity: 0.5; cursor: default; }
    .note { animation: shake 240ms ease-in-out; margin: 0; padding: 12px 14px; border-left: 3px solid var(--hot);
      font-size: 15px; line-height: 1.5; }
  `,
})
export class Issue {
  private readonly fines = inject(FinesService);
  private readonly supabase = inject(SupabaseService);
  private readonly router = inject(Router);
  private readonly sound = inject(SoundService);

  readonly members = signal<Member[]>([]);
  readonly types = signal<FineType[]>([]);
  readonly commons = signal<CommonFine[]>([]);
  readonly picked = signal<Set<string>>(new Set());
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  private readonly myId = signal<string | null>(null);

  typeId = '';
  reason = '';
  split: 'each' | 'split' = 'each';
  amountRands: number | null = null;

  readonly money = rands;

  /** You cannot be fined by yourself, so you are not in the list. */
  readonly others = computed(() => this.members().filter((m) => m.id !== this.myId()));

  constructor() {
    void this.load();
  }

  private async load() {
    try {
      const [me, members, types, commons] = await Promise.all([
        this.supabase.currentMember(),
        this.fines.members(),
        this.fines.fineTypes(),
        this.fines.commonFines(),
      ]);
      this.myId.set(me?.id ?? null);
      this.members.set(members);
      this.types.set(types);
      this.commons.set(commons);
      if (types.length > 0) this.typeId = types[0].id;
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not load the form.');
    } finally {
      this.loading.set(false);
    }
  }

  private selectedType(): FineType | undefined {
    return this.types().find((t) => t.id === this.typeId);
  }

  /** Types with no fixed amount -- the WTF -- let the issuer name a figure. */
  customAmount(): boolean {
    return this.selectedType()?.amount_cents === null;
  }

  minRands(): number {
    return Math.ceil((this.selectedType()?.min_cents ?? 0) / 100);
  }

  maxRands(): number {
    return Math.floor((this.selectedType()?.max_cents ?? 0) / 100);
  }

  toggle(id: string) {
    const next = new Set(this.picked());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.picked.set(next);
    this.sound.tap();
  }

  useCommon(c: CommonFine) {
    this.typeId = c.fine_type_id;
    this.reason = c.reason;
    this.sound.tap();
  }

  async submit() {
    this.busy.set(true);
    this.error.set(null);
    try {
      const id = await this.fines.issue({
        fineTypeId: this.typeId,
        memberIds: [...this.picked()],
        reason: this.reason,
        split: this.picked().size > 1 ? this.split : 'each',
        amountCents: this.customAmount() && this.amountRands != null
          ? Math.round(this.amountRands * 100)
          : null,
      });
      this.sound.issued();
      await this.router.navigate(['/fine', id]);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not issue the fine.');
      this.sound.nope();
    } finally {
      this.busy.set(false);
    }
  }
}
