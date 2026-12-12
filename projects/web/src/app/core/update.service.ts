import { Injectable, inject } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';

/**
 * Takes a new version when one is ready.
 *
 * Without this the service worker downloads an update and then keeps serving
 * the old one until every tab is closed. On an installed PWA that can be days,
 * so a deployed fix looks like no fix at all -- which is exactly how a repaired
 * error message kept arriving in its broken form.
 *
 * Reloading mid-use would be rude, so the swap happens on a navigation: the
 * screen is changing anyway, and nothing half-typed is lost.
 */
@Injectable({ providedIn: 'root' })
export class UpdateService {
  private readonly updates = inject(SwUpdate);
  private ready = false;

  start(): void {
    if (!this.updates.isEnabled) return;

    this.updates.versionUpdates
      .pipe(filter((e): e is VersionReadyEvent => e.type === 'VERSION_READY'))
      .subscribe(() => {
        this.ready = true;
      });

    // The built-in check runs once, 30 seconds after the app settles. An app
    // left open for a day would never look again.
    setInterval(() => void this.updates.checkForUpdate().catch(() => undefined), 60 * 60 * 1000);
  }

  /** Called on navigation: swaps to the new version if one is waiting. */
  async applyIfReady(): Promise<boolean> {
    if (!this.ready) return false;
    this.ready = false;
    try {
      await this.updates.activateUpdate();
      location.reload();
      return true;
    } catch {
      return false;
    }
  }
}
