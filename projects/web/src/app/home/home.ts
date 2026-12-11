import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { SupabaseService } from '../core/supabase.service';

/** Empty for now: it proves sign-in worked and names the member. */
@Component({
  selector: 'app-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main>
      @if (member()) {
        <p class="eyebrow">{{ member()!.role }}</p>
        <h1>{{ member()!.display_name }}</h1>
        <p class="sub">You're on the team. Fines, the feed and the graveyard land here next.</p>
      } @else if (loading()) {
        <h1 class="quiet">Loading...</h1>
      } @else {
        <p class="eyebrow">Signed in</p>
        <h1>No team yet</h1>
        <p class="sub">
          This number is signed in but isn't attached to a member record, so there's nothing to show.
        </p>
        <dl class="facts">
          <dt>Signed in as</dt>
          <dd>{{ phone() ?? 'unknown' }}</dd>
        </dl>
        <p class="note">
          If you're setting Oops up, seed the database with this exact number. If the team already
          exists, whoever runs it needs to add this number as a member.
        </p>
      }

      @if (error()) {
        <p class="note" role="alert">{{ error() }}</p>
      }

      <button type="button" (click)="signOut()">Sign out</button>
    </main>
  `,
  styles: `
    main { min-height: 100dvh; display: flex; flex-direction: column; justify-content: center;
      padding: 0 32px; max-width: 480px; margin: 0 auto; }
    .eyebrow { margin: 0; font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    h1 { margin: 4px 0 0; font: 700 56px/1.05 var(--font-display); letter-spacing: -0.5px; }
    h1.quiet { color: var(--mut); }
    .sub { margin: 12px 0 0; font-size: 17px; font-weight: 500; color: var(--mut); }
    .facts { margin: 28px 0 0; display: grid; grid-template-columns: auto 1fr; gap: 4px 16px;
      align-items: baseline; }
    dt { font: 600 12px/1.4 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    dd { margin: 0; font-size: 16px; font-variant-numeric: tabular-nums; }
    .note { margin: 24px 0 0; padding: 12px 14px; border-left: 3px solid var(--hot);
      font-size: 15px; line-height: 1.5; }
    button { margin-top: 40px; padding: 14px 20px; align-self: flex-start; cursor: pointer;
      background: transparent; border: 2px solid var(--line); color: var(--ink);
      font: 700 14px/1 var(--font-display); letter-spacing: 0.08em; text-transform: uppercase; }
  `,
})
export class Home {
  private readonly supabase = inject(SupabaseService);
  private readonly router = inject(Router);

  readonly member = signal<{ display_name: string; role: string } | null>(null);
  readonly phone = signal<string | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  private async load() {
    try {
      const session = await this.supabase.session();
      // auth.users stores the number without a +; show it the way it was typed.
      const raw = session?.user.phone;
      this.phone.set(raw ? (raw.startsWith('+') ? raw : `+${raw}`) : null);
      this.member.set(await this.supabase.currentMember());
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not load your profile.');
    } finally {
      this.loading.set(false);
    }
  }

  async signOut() {
    await this.supabase.signOut();
    await this.router.navigate(['/']);
  }
}
