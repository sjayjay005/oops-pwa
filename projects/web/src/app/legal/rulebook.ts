import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MediaService } from '../core/media.service';
import { SupabaseService } from '../core/supabase.service';
import { Team, TeamService } from '../core/team.service';
import { Loader } from '../core/loader/loader';

/**
 * FP-1: nobody is in the game until they accept. Declining has no consequence
 * and is never shown to the team.
 *
 * issue_fine refuses until this is accepted, so without this screen every
 * member an admin adds hits a wall they cannot get past.
 */
@Component({
  selector: 'app-rulebook',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Loader],
  template: `
    <main class="screen">
      <a class="back" routerLink="/home">&larr; Home</a>
      <h1>The rulebook</h1>

      @if (loading()) {
        <app-loader />
      } @else {
        @if (accepted()) {
          <p class="ok">You accepted this on {{ acceptedOn() }}.</p>
        }

        @if (team()?.rulebook) {
          <section>
            <h2>{{ team()!.name }}</h2>
            <p class="own">{{ team()!.rulebook }}</p>
          </section>
        }

        <!-- These hold whatever a team writes above, and are not the admin's
             to switch off. -->
        <section>
          <h2>What can never be fined</h2>
          <ul>
            <li>
              Appearance, body, health, disability, age, race, ethnicity, religion, gender,
              sexuality, accent or language, family and personal life.
            </li>
            <li>Work performance, pay, or anything that belongs in a conversation with a manager.</li>
            <li>Anything that happened outside work.</li>
          </ul>
        </section>

        <section>
          <h2>How it stays fair</h2>
          <ul>
            <li>A fine counts only once two other people second it. Not you, not whoever you fined.</li>
            <li>You can dispute a fine within 48 hours. A tie goes to you.</li>
            <li>There is a cap on what you can be fined in a month, and a limit on how often one person can fine you.</li>
            <li>You can sit out at any time, without giving a reason. The team is not told why.</li>
            <li>You can report anything, privately. Only moderators see who reported it.</li>
            <li>Fines are a game between colleagues. They are never linked to payroll, a performance review, or any HR record.</li>
          </ul>
        </section>

        @if (!accepted()) {
          <section class="decide">
            <p class="body2">
              Accepting puts you in the game: you can fine, be fined, and second. Declining
              costs you nothing and is not shown to anyone.
            </p>
            <div class="pair">
              <button type="button" (click)="decide(true)" [disabled]="busy()">I'm in</button>
              <button class="ghost" type="button" (click)="decide(false)" [disabled]="busy()">
                Not for me
              </button>
            </div>
          </section>
        } @else {
          <button class="ghost" type="button" (click)="decide(false)" [disabled]="busy()">
            Withdraw from the game
          </button>
        }

        <p class="hint"><a routerLink="/privacy">What we keep, and why</a>.</p>
      }

      @if (error()) { <p class="note" role="alert">{{ error() }}</p> }
    </main>
  `,
  styles: `
    .back { color: var(--mut); text-decoration: none; font-size: 15px; }
    h1 { margin: 0; font: 700 var(--h-screen)/1.05 var(--font-display); letter-spacing: -0.01em; }
    h2 { margin: 0 0 8px; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.1em;
      text-transform: uppercase; color: var(--mut); }
    section { display: flex; flex-direction: column; gap: 6px; }
    .quiet { margin: 0; color: var(--mut); }
    .own { margin: 0; padding: 14px; border-left: 3px solid var(--acc); font-size: 16px;
      line-height: 1.6; white-space: pre-wrap; }
    ul { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 6px;
      font-size: 15px; line-height: 1.5; }
    .body2 { margin: 0; font-size: 15px; line-height: 1.55; }
    .decide { padding: 16px; border: 1.5px solid var(--acc); gap: 12px; }
    .pair { display: flex; gap: 8px; flex-wrap: wrap; }
    .pair button { flex: 1 1 12ch; min-height: 52px; cursor: pointer; border: 0;
      background: var(--acc); color: var(--on); font: 600 17px var(--font-display); }
    .ghost { min-height: 48px; padding: 0 18px; cursor: pointer; background: none;
      border: 1.5px solid var(--line); color: var(--ink); align-self: flex-start;
      font: 600 15px var(--font-display); }
    .ok { margin: 0; padding: 12px 14px; border-left: 3px solid var(--acc); font-size: 15px; }
    .hint { margin: 0; font-size: 13px; color: var(--mut); }
    .hint a { color: var(--ink); }
    .note { margin: 0; padding: 12px 14px; border-left: 3px solid var(--hot); font-size: 15px; }
  `,
})
export class Rulebook {
  private readonly teams = inject(TeamService);
  private readonly supabase = inject(SupabaseService);
  private readonly media = inject(MediaService);
  private readonly router = inject(Router);

  readonly team = signal<Team | null>(null);
  readonly acceptedAt = signal<string | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const session = await this.supabase.session();
      const [team, { data }] = await Promise.all([
        this.teams.team(),
        this.supabase.client
          .from('member')
          .select('rulebook_accepted_at')
          .eq('user_id', session?.user.id ?? '')
          .limit(1)
          .maybeSingle(),
      ]);
      this.team.set(team);
      this.acceptedAt.set(data?.rulebook_accepted_at ?? null);
    } catch (e) {
      this.error.set(this.msg(e));
    } finally {
      this.loading.set(false);
    }
  }

  accepted(): boolean {
    return this.acceptedAt() !== null;
  }

  acceptedOn(): string {
    const at = this.acceptedAt();
    return at ? new Date(at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  }

  async decide(accept: boolean): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.media.recordConsent('rulebook', accept);
      this.acceptedAt.set(accept ? new Date().toISOString() : null);
      if (accept) await this.router.navigate(['/home']);
    } catch (e) {
      this.error.set(this.msg(e));
    } finally {
      this.busy.set(false);
    }
  }

  private msg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e).message);
    return 'Something went wrong.';
  }
}
