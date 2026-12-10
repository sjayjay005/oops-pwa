import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { SupabaseService } from '../core/supabase.service';

/** Empty for now: it proves sign-in worked and names the member. */
@Component({
  selector: 'app-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main>
      <header>
        <p class="eyebrow">Signed in</p>
        <h1>{{ name() ?? '...' }}</h1>
      </header>

      @if (unlinked()) {
        <p class="note">
          No member record is linked to this number yet. An admin needs to add you to
          the team, then sign in again.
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
    .note { margin: 24px 0 0; padding: 12px 14px; border-left: 3px solid var(--hot);
      font-size: 15px; }
    button { margin-top: 40px; padding: 14px 20px; align-self: flex-start; cursor: pointer;
      background: transparent; border: 2px solid var(--line); color: var(--ink);
      font: 700 14px/1 var(--font-display); letter-spacing: 0.08em; text-transform: uppercase; }
  `,
})
export class Home {
  private readonly supabase = inject(SupabaseService);
  private readonly router = inject(Router);

  readonly name = signal<string | null>(null);
  readonly unlinked = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  private async load() {
    try {
      const member = await this.supabase.currentMember();
      if (member) {
        this.name.set(member.display_name);
      } else {
        this.unlinked.set(true);
        this.name.set('Welcome');
      }
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not load your profile.');
      this.name.set('Welcome');
    }
  }

  async signOut() {
    await this.supabase.signOut();
    await this.router.navigate(['/']);
  }
}
