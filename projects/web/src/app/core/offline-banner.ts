import { ChangeDetectionStrategy, Component, OnDestroy, signal } from '@angular/core';

@Component({
  selector: 'app-offline-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './offline-banner.html',
  styleUrl: './offline-banner.scss',
})
export class OfflineBanner implements OnDestroy {
  protected readonly offline = signal(!navigator.onLine);

  private readonly went = (): void => this.offline.set(true);
  private readonly came = (): void => this.offline.set(false);

  constructor() {
    addEventListener('offline', this.went);
    addEventListener('online', this.came);
  }

  ngOnDestroy(): void {
    removeEventListener('offline', this.went);
    removeEventListener('online', this.came);
  }
}
