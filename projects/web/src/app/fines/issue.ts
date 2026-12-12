import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CommonFine, FineType, FinesService, Member, rands } from '../core/fines.service';
import { SupabaseService } from '../core/supabase.service';
import { SoundService } from '../core/sound.service';
import { MediaService } from '../core/media.service';
import { TeamService } from '../core/team.service';
import { Loader } from '../core/loader/loader';

/** Who, what, why. The database decides whether it is allowed. */
@Component({
  selector: 'app-issue',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, Loader],
  template: `
    <main class="screen">
      <a class="back" routerLink="/home">&larr; Home</a>
      <h1>Fine someone</h1>
      <!-- The team is named here because this is the one screen where getting
           it wrong cannot be taken back quietly: the fine lands, and everyone
           on the other team sees it. -->
      @if (teamName()) {
        <p class="whose">
          in <strong>{{ teamName() }}</strong>
          @if (teamCount() > 1) {
            <a routerLink="/home">switch</a>
          }
        </p>
      }

      @if (loading()) {
        <app-loader />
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

          <!-- EV-1/EV-2: proof is optional; the reason stays mandatory. -->
          <p class="field-label">Proof</p>
          <div class="proof">
            <label class="file">
              {{ proofFile ? 'Change' : 'Add a photo or video' }}
              <input type="file" accept="image/*,video/*" capture="environment"
                     (change)="pickProof($event)" [disabled]="busy()" />
            </label>
            @if (proofFile) {
              <span class="pname">{{ proofFile.name }}</span>
              <button type="button" (click)="clearProof()" [disabled]="busy()">Remove</button>
            }
          </div>
          <p class="hint">Optional. Video is capped at 30 seconds.</p>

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
    .field-label { display: block; font-weight: 600; margin: 0 0 6px; }

    .back { color: var(--mut); text-decoration: none; font-size: 15px; }
    .back:hover { color: var(--ink); }
    h1 { margin: 0; font: 700 var(--h-screen)/1.05 var(--font-display); letter-spacing: -0.01em; }
    .whose { margin: -6px 0 0; font-size: 16px; color: var(--mut); }
    .whose strong { color: var(--ink); font-weight: 600; }
    .whose a { margin-left: 10px; font-size: 14px; color: var(--mut); }
    .quiet { margin: 0; color: var(--mut); font-size: 15px; }
    form { display: flex; flex-direction: column; gap: 8px; }
    fieldset { margin: 0 0 12px; padding: 0; border: 0; }
    legend, label { padding: 0; font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    legend { margin-bottom: 8px; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip { padding: 10px 14px; cursor: pointer; background: transparent; max-width: 100%;
      transition: border-color 120ms ease, background 120ms ease;
      border: 2px solid var(--line); color: var(--ink); font-size: 15px; text-align: left; }
    .chip:hover { border-color: var(--ink); }
    .chip.on { background: var(--acc); color: var(--on); border-color: var(--acc);
      animation: pop 180ms ease-out; }
    select, input, textarea { padding: 14px 16px; background: var(--bg); color: var(--ink);
      border: 2px solid var(--line); font-size: clamp(16px, 4.4vw, 17px); max-width: 100%; }
    textarea { resize: vertical; }
    select:focus-visible, input:focus-visible, textarea:focus-visible { border-color: var(--acc); }
    .hint { margin: 0; font-size: 14px; color: var(--mut); }
    .proof { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .proof .file { min-height: 44px; padding: 0 14px; display: inline-flex; align-items: center;
      cursor: pointer; background: none; border: 1.5px solid var(--line); color: var(--ink);
      font: 600 14px var(--font-display); text-transform: none; letter-spacing: 0; }
    .proof .file input { position: absolute; width: 1px; height: 1px; overflow: hidden;
      clip-path: inset(50%); white-space: nowrap; }
    .proof .file:focus-within { outline: 3px solid var(--hot); outline-offset: 2px; }
    .pname { font-size: 13px; color: var(--mut); max-width: 16ch; overflow: hidden;
      text-overflow: ellipsis; white-space: nowrap; }
    .proof button { min-height: 44px; padding: 0 12px; cursor: pointer; background: none;
      border: 1.5px solid var(--line); color: var(--ink); font: 600 13px var(--font-display); }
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
  private readonly media = inject(MediaService);
  private readonly teams = inject(TeamService);

  readonly members = signal<Member[]>([]);
  readonly types = signal<FineType[]>([]);
  readonly commons = signal<CommonFine[]>([]);
  readonly picked = signal<Set<string>>(new Set());
  readonly teamName = signal<string | null>(null);
  readonly teamCount = signal(0);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  private readonly myId = signal<string | null>(null);

  typeId = '';
  reason = '';
  split: 'each' | 'split' = 'each';
  amountRands: number | null = null;
  proofFile: File | null = null;

  readonly money = rands;

  /** You cannot be fined by yourself, so you are not in the list. */
  readonly others = computed(() => this.members().filter((m) => m.id !== this.myId()));

  constructor() {
    void this.load();
  }

  /**
   * Returns whether the proof made it. The caller navigates away immediately
   * after, so setting an error signal here would show a message on a component
   * about to be destroyed -- the person would land on the fine, see no proof,
   * and have been told nothing.
   */
  private async attachProof(fineId: string): Promise<boolean> {
    if (!this.proofFile) return true;
    try {
      const team = await this.teams.team();
      if (!team) return false;
      const { path, kind } = await this.media.uploadProof(team.id, fineId, this.proofFile);
      await this.media.setFineProof(fineId, kind, path);
      return true;
    } catch {
      return false;
    }
  }

  private async load(): Promise<void> {
    try {
      const [me, members, types, commons, team, memberships] = await Promise.all([
        this.supabase.currentMember(),
        this.fines.members(),
        this.fines.fineTypes(),
        this.fines.commonFines(),
        this.teams.team(),
        this.teams.myTeams(),
      ]);
      this.teamName.set(team?.name ?? null);
      this.teamCount.set(memberships.length);
      this.myId.set(me?.id ?? null);
      this.members.set(members);
      this.types.set(types);
      this.commons.set(commons);
      const [firstType] = types;
      if (firstType) this.typeId = firstType.id;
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

  async pickProof(event: Event): Promise<void> {
    const input = event.target instanceof HTMLInputElement ? event.target : null;
    const file = input?.files?.[0] ?? null;
    if (file && (await this.media.videoTooLong(file))) {
      this.error.set('That video is longer than 30 seconds.');
      if (event.target instanceof HTMLInputElement) event.target.value = '';
      return;
    }
    this.error.set(null);
    this.proofFile = file;
  }

  clearProof(): void {
    this.proofFile = null;
  }

  toggle(id: string): void {
    const next = new Set(this.picked());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.picked.set(next);
    this.sound.tap();
  }

  useCommon(c: CommonFine): void {
    this.typeId = c.fine_type_id;
    this.reason = c.reason;
    this.sound.tap();
  }

  async submit(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const id = await this.fines.issue({
        fineTypeId: this.typeId,
        memberIds: [...this.picked()],
        reason: this.reason,
        split: this.picked().size > 1 ? this.split : 'each',
        amountCents: this.customAmount() && this.amountRands !== null && this.amountRands !== undefined
          ? Math.round(this.amountRands * 100)
          : null,
      });
      // Proof is uploaded after the fine exists: its id is part of the path,
      // and a fine without proof is still a fine, so a failure here must not
      // lose the fine itself.
      const proofLanded = await this.attachProof(id);
      this.sound.issued();
      await this.router.navigate(['/fine', id], {
        state: proofLanded ? {} : { proofFailed: true },
      });
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not issue the fine.');
      this.sound.nope();
    } finally {
      this.busy.set(false);
    }
  }
}
