import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { SupabaseService } from './core/supabase.service';
import { InstallPrompt } from './core/install-prompt';
import { OfflineBanner } from './core/offline-banner';
import { InstallService } from './core/install.service';
import { PushService } from './core/push.service';
import { UpdateService } from './core/update.service';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive, InstallPrompt, OfflineBanner],
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  private readonly router = inject(Router);
  private readonly supabase = inject(SupabaseService);
  private readonly push = inject(PushService);
  private readonly updates = inject(UpdateService);
  private readonly install = inject(InstallService);

  readonly showNav = signal(false);
  /** Team is an admin's screen, so only an admin is offered the way in. */
  readonly isAdmin = signal(false);

  constructor() {
    this.updates.start();
    this.install.start();
    void this.check(this.router.url);
    // A notification names a fine; tapping it should land there, not on Home.
    this.push.listenForTaps((url) => void this.router.navigateByUrl(url));
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        // A waiting update is taken here rather than mid-screen: the view is
        // changing anyway, so nothing half-typed is thrown away.
        void this.updates.applyIfReady();
        void this.check(e.urlAfterRedirects);
      });
  }

  /**
   * The bar is for getting between the screens of a team you belong to, so it
   * stays hidden on sign-in and for anyone not yet on a team -- where every
   * destination it offers would turn them away anyway.
   */
  private async check(url: string): Promise<void> {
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
