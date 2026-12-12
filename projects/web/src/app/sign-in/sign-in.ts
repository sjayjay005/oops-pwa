import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SupabaseService } from '../core/supabase.service';
import { SoundService } from '../core/sound.service';
import { PhoneField } from '../core/phone-field';
import { DEFAULT_COUNTRY, isValidPhone, toE164 } from '../core/phone';

/** Phone number, then the PIN we texted. Two steps, one screen. */
@Component({
  selector: 'app-sign-in',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, PhoneField, RouterLink],
  template: `
    <main class="screen signin">
      <h1 aria-label="Oops">
        <span class="eye" aria-hidden="true"><span class="hole"><span class="pupil"></span></span></span>
        <span aria-hidden="true">ops</span>
      </h1>

      @if (step() === 'phone') {
        <p class="lede">Your number, so your mates can fine you.</p>
        <form (ngSubmit)="sendPin()">
          <app-phone-field
            inputId="phone"
            [(dial)]="dial"
            [(number)]="phone"
            [disabled]="busy()"
          />
          <button type="submit" [disabled]="busy() || !valid()">
            {{ busy() ? 'Sending...' : 'Send me a PIN' }}
          </button>
        </form>
      } @else {
        <p class="lede">We sent a PIN to {{ preview() }}.</p>
        <form (ngSubmit)="verifyPin()">
          <label for="pin">PIN</label>
          <div class="row">
            <input
              id="pin"
              name="pin"
              type="text"
              inputmode="numeric"
              autocomplete="one-time-code"
              placeholder="123456"
              [(ngModel)]="pin"
              (paste)="onPaste($event)"
              [disabled]="busy()"
              required
            />
            <button class="paste" type="button" (click)="pasteFromClipboard()" [disabled]="busy()">
              Paste
            </button>
          </div>
          <p class="hint">Paste the whole message if it's easier &mdash; we'll pick out the digits.</p>
          <button type="submit" [disabled]="busy() || !pin">
            {{ busy() ? 'Checking...' : 'Sign in' }}
          </button>
        </form>
        <button class="link" type="button" (click)="back()" [disabled]="busy()">
          Use a different number
        </button>
      }

      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }

      <!-- Said before the number is given, not after: that is the point of a notice. -->
      <p class="legal">
        We text you a PIN to sign you in. No cookies, no tracking.
        <a routerLink="/privacy">What we keep</a>.
      </p>
    </main>
  `,
  styles: `
    .signin { justify-content: center; max-width: 480px; }
    h1 { margin: 0; display: flex; align-items: flex-end; gap: 0.06em;
      font: 700 var(--h-hero)/1 var(--font-display); letter-spacing: -0.02em; }
    /* The mark is sized in em so it tracks the wordmark at every width. */
    .eye { width: 0.75em; height: 0.75em; margin-bottom: 0.07em; flex: none; border-radius: 50%;
      animation: blink 6s ease-in-out infinite;
      display: grid; place-items: center;
      background: repeating-linear-gradient(118deg, var(--ink) 0 0.055em, transparent 0.055em 0.11em); }
    .hole { position: relative; width: 0.35em; height: 0.35em; border-radius: 50%; background: var(--bg); }
    .pupil { position: absolute; right: 0.03em; bottom: 0.04em; width: 0.14em; height: 0.14em;
      border-radius: 50%; background: var(--ink); }
    .lede { margin: 0; font-size: clamp(15px, 4.2vw, 18px); font-weight: 500; color: var(--mut); }
    form { display: flex; flex-direction: column; gap: 8px; }
    label { font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    .row { display: flex; gap: 8px; flex-wrap: wrap; }
    .row input { flex: 1; min-width: 0; }
    select, input { padding: 14px 16px; background: var(--bg); color: var(--ink);
      border: 2px solid var(--line); font-size: clamp(16px, 4.4vw, 18px); }
    select { flex: 0 1 auto; max-width: 100%; }
    .row input { flex: 1 1 11ch; }
    select:focus-visible, input:focus-visible { border-color: var(--acc); }
    .hint { margin: 0; font-size: 14px; color: var(--mut); min-height: 1.3em; }
    .hint b { color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; }
    button[type='submit'] { margin-top: 16px; padding: 16px; border: none; cursor: pointer;
      background: var(--acc); color: var(--on);
      font: 700 16px/1 var(--font-display); letter-spacing: 0.08em; text-transform: uppercase; }
    button[type='submit']:disabled { opacity: 0.5; cursor: default; }
    .paste { flex: none; padding: 0 18px; cursor: pointer; background: transparent;
      border: 2px solid var(--line); color: var(--ink);
      font: 700 13px/1 var(--font-display); letter-spacing: 0.08em; text-transform: uppercase; }
    .paste:hover:not(:disabled) { border-color: var(--ink); }
    .link { margin-top: 20px; padding: 0; background: none; border: none; cursor: pointer;
      color: var(--mut); text-decoration: underline; font-size: 15px; align-self: flex-start; }
    .legal { margin: 24px 0 0; font-size: 13px; color: var(--mut); line-height: 1.5; }
    .legal a { color: var(--ink); }
    .error { animation: shake 240ms ease-in-out; margin-top: 20px; padding: 12px 14px; border-left: 3px solid var(--hot);
      color: var(--ink); font-size: 15px; }
  `,
})
export class SignIn {
  private readonly supabase = inject(SupabaseService);
  private readonly router = inject(Router);
  private readonly sound = inject(SoundService);

  readonly step = signal<'phone' | 'pin'>('phone');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  readonly dial = signal(DEFAULT_COUNTRY.code);
  readonly phone = signal('');
  pin = '';

  /** Exactly what will be dialled, so a wrong country is visible before sending. */
  preview(): string {
    return toE164(this.dial(), this.phone());
  }

  valid(): boolean {
    return isValidPhone(this.dial(), this.phone());
  }

  async sendPin(): Promise<void> {
    const to = this.preview();
    if (!to) {
      this.error.set('That does not look like a phone number.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const { error } = await this.supabase.client.auth.signInWithOtp({ phone: to });
    this.busy.set(false);
    if (error) {
      this.error.set(error.message);
      this.sound.nope();
      return;
    }
    this.sound.issued();
    this.step.set('pin');
  }

  async verifyPin(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    const { error } = await this.supabase.client.auth.verifyOtp({
      phone: this.preview(),
      token: this.pin.replace(/[^0-9]/g, ''),
      type: 'sms',
    });
    this.busy.set(false);
    if (error) {
      this.error.set(error.message);
      this.sound.nope();
      return;
    }
    this.sound.seconded();
    await this.router.navigate(['/home']);
  }

  /** Pasting the whole SMS should work, not just the bare digits. */
  onPaste(event: ClipboardEvent): void {
    const text = event.clipboardData?.getData('text') ?? '';
    const digits = text.replace(/[^0-9]/g, '');
    if (!digits) return;
    event.preventDefault();
    this.pin = digits;
  }

  /**
   * Reading the clipboard needs a user gesture and, on Safari, a second native
   * confirmation. Either can refuse, so a refusal explains the manual route
   * rather than failing quietly.
   */
  async pasteFromClipboard(): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
      this.error.set("This browser won't hand over the clipboard. Long-press the box and choose Paste.");
      return;
    }
    try {
      const digits = (await navigator.clipboard.readText()).replace(/[^0-9]/g, '');
      if (!digits) {
        this.error.set('Nothing with digits on the clipboard.');
        return;
      }
      this.pin = digits.slice(0, 10);
      this.error.set(null);
      this.sound.tap();
    } catch {
      this.error.set("Your browser blocked the clipboard. Long-press the box and choose Paste.");
    }
  }

  back(): void {
    this.pin = '';
    this.error.set(null);
    this.step.set('phone');
  }

}
