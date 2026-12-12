import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { InstallService } from './install.service';

/**
 * The nag. Two faces, because the two platforms allow different things.
 *
 * Chrome gets a button that opens the real install dialog. Safari gets the
 * instructions, because iOS has no API to open anything -- the honest version
 * of "install" there is pointing at the Share button, so that is what it does.
 */
@Component({
  selector: 'app-install-prompt',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (install.nagging()) {
      <div class="nag" [class.above-nav]="aboveNav()" role="region" aria-label="Install Oops">
        <div class="word">
          <strong>Put Oops on your home screen.</strong>
          @if (install.needsManual()) {
            <span class="how">
              Tap <span class="key" aria-hidden="true">&#x2191;</span
              ><span class="sr">Share</span> in Safari's toolbar, then <b>Add to Home Screen</b>.
            </span>
          } @else {
            <span class="how"
              >Opens full screen, and notifications only work once it is installed.</span
            >
          }
        </div>

        <div class="act">
          @if (install.canPrompt()) {
            <button class="go" type="button" (click)="go()" [disabled]="busy()">
              {{ busy() ? 'Hold on...' : 'Install' }}
            </button>
          }
          <button class="not" type="button" (click)="install.dismiss()">Not now</button>
        </div>
      </div>
    }
  `,
  styles: `
    .nag {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 40;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--gap);
      padding: var(--pad);
      padding-bottom: calc(var(--pad) + env(safe-area-inset-bottom));
      background: var(--panel);
      border-top: 2px solid var(--ink);
      color: var(--ink);
    }

    /* The tab bar is fixed to the bottom as well. Covering it would take the
       navigation away, so when it is on screen the nag sits on top of it and
       the phone's own inset belongs to the bar, not to us. */
    .nag.above-nav {
      bottom: calc(60px + env(safe-area-inset-bottom));
      padding-bottom: var(--pad);
    }

    .word {
      flex: 1 1 14rem;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
    }

    strong {
      font-family: var(--font-display);
      font-weight: 700;
      font-size: var(--h-card);
      line-height: 1.1;
    }

    .how {
      font-size: 0.85rem;
      color: var(--mut);
      line-height: 1.35;
    }

    /* The glyph stands in for Safari's Share icon; the label behind it is what
       a screen reader gets, since an arrow on its own names nothing. */
    .key {
      display: inline-block;
      border: 1px solid var(--line);
      padding: 0 0.3rem;
      margin: 0 0.1rem;
    }

    .sr {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    .act {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex: 0 0 auto;
    }

    button {
      font-family: var(--font-display);
      font-weight: 700;
      font-size: 1rem;
      padding: 0.55rem 0.9rem;
      border: 2px solid var(--ink);
      background: transparent;
      color: var(--ink);
      cursor: pointer;
    }

    .go {
      background: var(--ink);
      color: var(--bg);
    }

    .go:disabled {
      opacity: 0.6;
      cursor: default;
    }

    .not {
      border-color: transparent;
      color: var(--mut);
      padding-inline: 0.4rem;
    }

    button:focus-visible {
      outline: 3px solid var(--hot);
      outline-offset: 2px;
    }
  `,
})
export class InstallPrompt {
  /** Whether the tab bar is on screen, which the nag has to clear. */
  readonly aboveNav = input(false);

  protected readonly install = inject(InstallService);
  protected readonly busy = signal(false);

  protected async go(): Promise<void> {
    this.busy.set(true);
    try {
      // 'unavailable' means the event was already spent. Leave the banner up:
      // the browser's own menu still has an install entry, and the
      // instructions are better than a button that silently does nothing.
      await this.install.prompt();
    } finally {
      this.busy.set(false);
    }
  }
}
