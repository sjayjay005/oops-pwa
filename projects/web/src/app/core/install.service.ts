import { Injectable, signal } from '@angular/core';

/**
 * Getting Oops onto a home screen.
 *
 * Two platforms, two mechanisms, and only one of them is an API.
 *
 * Chrome and Edge fire `beforeinstallprompt`. Calling preventDefault on it
 * suppresses the browser's own mini-infobar and hands us the event, which we
 * can replay later from a button of our own. It fires once per page load and
 * the event is single-use: once prompt() has been called it is spent, so it is
 * dropped afterwards rather than kept around looking usable.
 *
 * Safari has no equivalent. Nothing can trigger "Add to Home Screen" on iOS --
 * not a permission, not a gesture, nothing. All that is possible is telling
 * someone where the button is, which is why the iOS path is instructions
 * rather than a prompt.
 *
 * The nagging is deliberately on a backoff. "Until installed" with no let-up
 * trains people to dismiss the banner without reading it, and on iOS, where we
 * cannot install anything for them, an unskippable banner is just a wall. So
 * the first ask is early and each refusal buys a longer quiet period.
 */
@Injectable({ providedIn: 'root' })
export class InstallService {
  /** Already on a home screen. Nothing to ask for. */
  readonly installed = signal(false);
  /** A captured beforeinstallprompt is waiting, so a real prompt is possible. */
  readonly canPrompt = signal(false);
  /** iOS, where the only option is telling them where to tap. */
  readonly needsManual = signal(false);
  /** The banner should be on screen. */
  readonly nagging = signal(false);

  private deferred: BeforeInstallPromptEvent | null = null;

  private static readonly DISMISSED = 'oops.install.dismissedAt';
  private static readonly REFUSALS = 'oops.install.refusals';

  /** How long each successive refusal buys, in days. The last one repeats. */
  private static readonly BACKOFF_DAYS = [2, 5, 14];

  start(): void {
    this.installed.set(InstallService.isStandalone());
    this.needsManual.set(!this.installed() && InstallService.isIos());

    // Fires before the browser would have shown its own infobar. Taking the
    // event means we own the timing; not taking it means no button of ours can
    // ever work.
    addEventListener('beforeinstallprompt', (e: Event) => {
      e.preventDefault();
      if (!isInstallPromptEvent(e)) return;
      this.deferred = e;
      this.canPrompt.set(true);
      this.considerNagging();
    });

    // Fired by Chrome once it is actually on the home screen. Also covers an
    // install started from the browser's own menu rather than our button.
    addEventListener('appinstalled', () => {
      this.installed.set(true);
      this.nagging.set(false);
      this.deferred = null;
      this.canPrompt.set(false);
      InstallService.forget();
    });

    // Launching from the home screen changes display-mode without a reload on
    // some browsers.
    matchMedia('(display-mode: standalone)').addEventListener('change', (e) => {
      if (e.matches) {
        this.installed.set(true);
        this.nagging.set(false);
      }
    });

    this.considerNagging();
  }

  /**
   * Replays the captured prompt. Resolves to what the person chose, or
   * 'unavailable' where there was nothing to replay -- iOS, or a second call
   * after the event was spent.
   */
  async prompt(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    const e = this.deferred;
    if (!e) return 'unavailable';

    // Spent either way: the same event cannot be prompted twice.
    this.deferred = null;
    this.canPrompt.set(false);

    try {
      await e.prompt();
      const { outcome } = await e.userChoice;
      if (outcome === 'accepted') {
        this.nagging.set(false);
        InstallService.forget();
        return 'accepted';
      }
      this.refuse();
      return 'dismissed';
    } catch {
      // Chrome throws if prompt() is called without a user gesture, or twice.
      return 'unavailable';
    }
  }

  /** Hide the banner and start the quiet period. */
  dismiss(): void {
    this.nagging.set(false);
    this.refuse();
  }

  /** Only mobile is nagged: a laptop is not where this app gets used. */
  private considerNagging(): void {
    if (this.installed()) return;
    if (!InstallService.isMobile()) return;
    if (!this.canPrompt() && !this.needsManual()) return;
    if (!this.quietPeriodOver()) return;
    this.nagging.set(true);
  }

  private quietPeriodOver(): boolean {
    const at = Number(InstallService.read(InstallService.DISMISSED) ?? 0);
    if (!at) return true;
    const refusals = Number(InstallService.read(InstallService.REFUSALS) ?? 1);
    const steps = InstallService.BACKOFF_DAYS;
    const days = steps[Math.min(refusals, steps.length) - 1] ?? steps[steps.length - 1] ?? 14;
    return Date.now() - at > days * 86_400_000;
  }

  private refuse(): void {
    const refusals = Number(InstallService.read(InstallService.REFUSALS) ?? 0) + 1;
    InstallService.write(InstallService.REFUSALS, String(refusals));
    InstallService.write(InstallService.DISMISSED, String(Date.now()));
  }

  private static isStandalone(): boolean {
    // `navigator.standalone` is the iOS-only answer and is not in the DOM types.
    const iosStandalone = 'standalone' in navigator && navigator.standalone === true;
    return matchMedia('(display-mode: standalone)').matches || iosStandalone;
  }

  private static isIos(): boolean {
    const ua = navigator.userAgent;
    // iPadOS reports itself as a Mac; the touch points give it away.
    const iPadOS = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
    return /iPad|iPhone|iPod/.test(ua) || iPadOS;
  }

  private static isMobile(): boolean {
    return InstallService.isIos() || /Android/.test(navigator.userAgent);
  }

  /** Private browsing and blocked site data both throw on access. */
  private static read(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private static write(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* nothing to do: the nag comes back next visit instead */
    }
  }

  private static forget(): void {
    try {
      localStorage.removeItem(InstallService.DISMISSED);
      localStorage.removeItem(InstallService.REFUSALS);
    } catch {
      /* as above */
    }
  }
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isInstallPromptEvent(e: Event): e is BeforeInstallPromptEvent {
  return 'prompt' in e && 'userChoice' in e;
}
