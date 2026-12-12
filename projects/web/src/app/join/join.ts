import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CodeLookup, TeamService } from '../core/team.service';
import { SupabaseService } from '../core/supabase.service';

@Component({
  selector: 'app-join',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  templateUrl: './join.html',
  styleUrl: './join.scss',
})
export class Join implements OnInit {
  readonly code = input('');

  private readonly teams = inject(TeamService);
  private readonly supabase = inject(SupabaseService);
  private readonly router = inject(Router);

  protected readonly checking = signal(false);
  protected readonly joining = signal(false);
  protected readonly found = signal<CodeLookup | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly signedIn = signal(false);

  protected typed = '';
  protected displayName = '';

  ngOnInit(): void {
    void this.start();
  }

  private async start(): Promise<void> {
    this.signedIn.set((await this.supabase.session()) !== null);
    const fromLink = this.code().trim();
    if (!fromLink) return;
    this.typed = fromLink.toUpperCase();
    if (this.signedIn()) await this.check();
  }

  protected async check(): Promise<void> {
    const code = this.typed.trim().toUpperCase();
    if (!code) return;
    this.checking.set(true);
    this.error.set(null);
    try {
      this.found.set(await this.teams.teamForCode(code));
    } catch (e) {
      this.found.set(null);
      this.error.set(e instanceof Error ? e.message : 'That code did not work.');
    } finally {
      this.checking.set(false);
    }
  }

  protected async join(): Promise<void> {
    const name = this.displayName.trim();
    if (!name && !this.found()?.alreadyMember) return;
    this.joining.set(true);
    this.error.set(null);
    try {
      await this.teams.joinWithCode(this.typed.trim().toUpperCase(), name || 'Member');
      await this.router.navigate(['/home']);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not join that team.');
    } finally {
      this.joining.set(false);
    }
  }

  protected async signIn(): Promise<void> {
    await this.router.navigate(['/sign-in'], { queryParams: { join: this.typed.trim() } });
  }
}
