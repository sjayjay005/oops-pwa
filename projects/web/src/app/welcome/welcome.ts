import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Placeholder landing screen: the Oops wordmark. Replaced by sign-in in phase 1. */
@Component({
  selector: 'app-welcome',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main>
      <h1 aria-label="Oops">
        <span class="eye" aria-hidden="true"><span class="hole"><span class="pupil"></span></span></span>
        <span aria-hidden="true">ops</span>
      </h1>
      <p>Ops, I did it again.</p>
    </main>
  `,
  styles: `
    main { min-height: 100dvh; display: flex; flex-direction: column; justify-content: center; padding: 0 32px; }
    h1 { margin: 0; display: flex; align-items: flex-end; gap: 6px; font: 700 128px/1 var(--font-display); letter-spacing: -1px; }
    .eye { width: 96px; height: 96px; margin-bottom: 9px; flex: none; border-radius: 50%; display: grid; place-items: center;
      background: repeating-linear-gradient(118deg, var(--ink) 0 7px, transparent 7px 14px); }
    .hole { position: relative; width: 45px; height: 45px; border-radius: 50%; background: var(--bg); }
    .pupil { position: absolute; right: 4px; bottom: 6px; width: 18px; height: 18px; border-radius: 50%; background: var(--ink); }
    p { margin: 4px 0 0; font-size: 18px; font-weight: 500; color: var(--mut); }
  `,
})
export class Welcome {}
