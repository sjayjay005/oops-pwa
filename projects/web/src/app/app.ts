import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { SupabaseService } from './core/supabase.service';
import { PushService } from './core/push.service';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  private readonly router = inject(Router);
  private readonly supabase = inject(SupabaseService);
  private readonly push = inject(PushService);

  readonly showNav = signal(false);
  /** Team is an admin's screen, so only an admin is offered the way in. */
  readonly isAdmin = signal(false);

  constructor() {
    void this.check(this.router.url);
    // A notification names a fine; tapping it should land there, not on Home.
    this.push.listenForTaps((url) => void this.router.navigateByUrl(url));
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => void this.check(e.urlAfterRedirects));
  }

  /**
   * The bar is for getting between the screens of a team you belong to, so it
   * stays hidden on sign-in and for anyone not yet on a team -- where every
   * destination it offers would turn them away anyway.
   */
  private async check(url: string) {
    if (url === '/' || url.startsWith('/?') || url.startsWith('/signin')) {
      this.showNav.set(false);
      this.isAdmin.set(false);
      return;
    }
    try {
      const me = await this.supabase.currentMember();
      this.showNav.set(me !== null);
      this.isAdmin.set(me?.role === 'admin');
    } catch {
      this.showNav.set(false);
      this.isAdmin.set(false);
    }
  }
}
