import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FinesService, rands } from '../core/fines.service';
import { MediaService } from '../core/media.service';
import { SupabaseService } from '../core/supabase.service';
import { Team, TeamService } from '../core/team.service';
import { Loader } from '../core/loader/loader';

/** Pay by EFT, with the reference the treasurer matches you by. */
@Component({
  selector: 'app-pay',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Loader],
  template: `
    <main class="screen">
      <a class="back" routerLink="/tab">&larr; The tab</a>
      <h1>Pay up</h1>

      @if (loading()) {
        <app-loader />
      } @else {
        <section class="owe">
          <p class="label">You owe</p>
          <p class="figure">{{ money(owed()) }}</p>
        </section>

        @if (!team()?.account_number) {
          <p class="empty">
            The team's banking details aren't set yet.
            @if (isAdmin()) { Add them in Team settings. } @else { Ask your admin to add them. }
          </p>
        } @else {
          <section>
            <h2>Transfer to</h2>
            <dl class="bank">
              <dt>Bank</dt><dd>{{ team()!.bank_name || '—' }}</dd>
              <dt>Account name</dt><dd>{{ team()!.account_name || '—' }}</dd>
              <dt>Account number</dt><dd>{{ team()!.account_number }}</dd>
              <dt>Branch code</dt><dd>{{ team()!.branch_code || '—' }}</dd>
            </dl>
          </section>

          <section>
            <h2>Your reference</h2>
            <p class="ref">{{ reference() }}</p>
            <button type="button" (click)="copyRef()">
              {{ copied() ? 'Copied' : 'Copy reference' }}
            </button>
            <p class="hint">
              Use this exactly. The treasurer matches payments by it, and a payment without it
              takes longer to credit.
            </p>
          </section>

          <p class="hint">
            The app does not move money. Once you have paid, the treasurer marks it off on the tab.
          </p>
        }
      }

      @if (error()) { <p class="note" role="alert">{{ error() }}</p> }
    </main>
  `,
  styles: `
    .paybtn { display: block; min-height: 52px; line-height: 52px; text-align: center;
      background: var(--acc); color: var(--on); text-decoration: none;
      font: 700 17px var(--font-display); letter-spacing: 0.03em; }
    .paybtn:focus-visible { outline: 3px solid var(--hot); outline-offset: 2px; }
    .file { display: flex; align-items: center; justify-content: center; min-height: 52px;
      border: 1.5px dashed var(--line); cursor: pointer; padding: 0 14px; text-align: center;
      font-size: 15px; color: var(--mut); }
    .file input { position: absolute; width: 1px; height: 1px; overflow: hidden;
      clip-path: inset(50%); }
    .ok { margin: 0; padding-left: 12px; border-left: 3px solid var(--acc); }

    .back { color: var(--mut); text-decoration: none; font-size: 15px; }
    h1 { margin: 0; font: 700 var(--h-screen)/1.05 var(--font-display); letter-spacing: -0.01em; }
    h2 { margin: 0 0 8px; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    section { display: flex; flex-direction: column; gap: 8px; }
    .quiet { margin: 0; color: var(--mut); }
    .empty { margin: 0; padding: 18px; border: 1.5px dashed var(--line); color: var(--mut); }
    .owe { padding: 16px; border: 1.5px solid var(--acc); gap: 2px; }
    .label { margin: 0; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    .figure { margin: 2px 0 0; font: 700 clamp(38px, 13vw, 56px)/1 var(--font-display);
      font-variant-numeric: tabular-nums; }
    .bank { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 2px 16px; }
    .bank dt { padding: 10px 14px; border: 1px solid var(--line); border-right: 0;
      font-size: 13px; color: var(--mut); }
    .bank dd { margin: 0; padding: 10px 14px; border: 1px solid var(--line); border-left: 0;
      font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .ref { margin: 0; padding: 14px; border: 2px solid var(--acc);
      font: 700 clamp(20px, 6vw, 26px)/1.2 var(--font-display); letter-spacing: 0.04em;
      word-break: break-all; }
    button { min-height: 48px; padding: 0 18px; align-self: flex-start; cursor: pointer;
      border: 0; background: var(--acc); color: var(--on); font: 600 16px var(--font-display); }
    .hint { margin: 0; font-size: 13px; color: var(--mut); line-height: 1.5; }
    .note { margin: 0; padding: 12px 14px; border-left: 3px solid var(--hot); font-size: 15px; }
  `,
})
export class Pay {
  private readonly teams = inject(TeamService);
  private readonly fines = inject(FinesService);
  private readonly media = inject(MediaService);
  private readonly supabase = inject(SupabaseService);

  readonly team = signal<Team | null>(null);
  readonly owed = signal(0);
  protected readonly shapCopied = signal(false);
  protected readonly claiming = signal(false);
  protected readonly claimed = signal(false);
  protected readonly claimName = signal('');
  private receipt: File | null = null;

  protected provider(): string {
    const link = this.team()?.pay_link;
    if (!link) return 'the provider';
    const host = new URL(link).hostname;
    if (host.includes('snapscan')) return 'SnapScan';
    if (host.includes('zap')) return 'Zapper';
    if (host.includes('ozow')) return 'Ozow';
    if (host.includes('yoco')) return 'Yoco';
    if (host.includes('payfast') || host.includes('payf')) return 'PayFast';
    return 'the provider';
  }

  protected async copyShap(value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      this.shapCopied.set(true);
      setTimeout(() => this.shapCopied.set(false), 2000);
    } catch {
      this.error.set('Could not copy. Long-press the ID instead.');
    }
  }

  protected async claim(): Promise<void> {
    this.claiming.set(true);
    this.error.set(null);
    try {
      let path: string | null = null;
      const team = this.team();
      if (this.receipt && team) {
        path = await this.media.uploadPaymentProof(team.id, this.memberId, this.receipt);
      }
      await this.fines.claimMyPayment(path);
      this.claimed.set(true);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not send that.');
    } finally {
      this.claiming.set(false);
    }
  }

  protected pickReceipt(event: Event): void {
    const input = event.target instanceof HTMLInputElement ? event.target : null;
    this.receipt = input?.files?.[0] ?? null;
    this.claimName.set(this.receipt?.name ?? '');
  }
  readonly isAdmin = signal(false);
  readonly copied = signal(false);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  private name = '';
  private memberId = '';

  readonly money = rands;

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const [team, me, tab] = await Promise.all([
        this.teams.team(),
        this.supabase.currentMember(),
        this.fines.tab(),
      ]);
      this.team.set(team);
      this.isAdmin.set(me?.role === 'admin');
      this.name = me?.display_name ?? '';
      this.memberId = me?.id ?? '';
      this.owed.set(tab.find((r) => r.member_id === me?.id)?.owed_cents ?? 0);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not load the details.');
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Built rather than stored: the prefix the admin chose, the member's name
   * with spaces out, and a short tail of their id so two people with the same
   * first name cannot collide. Bank references have no room for a UUID.
   */
  reference(): string {
    const prefix = (this.team()?.pay_reference_prefix || 'OOPS').toUpperCase();
    const who = this.name.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 8) || 'MEMBER';
    const tail = this.memberId.replace(/\D/g, '').slice(-4).padStart(4, '0');
    return `${prefix}-${who}-${tail}`;
  }

  async copyRef(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.reference());
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      this.error.set('Your browser blocked the clipboard. Select the reference and copy it.');
    }
  }
}
