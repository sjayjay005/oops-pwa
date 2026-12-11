import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SupabaseService } from '../core/supabase.service';

/** Countries Africa's Talking routes to, plus the two most common diaspora codes. */
const DIAL_CODES = [
  { code: '+27', label: 'South Africa' },
  { code: '+264', label: 'Namibia' },
  { code: '+267', label: 'Botswana' },
  { code: '+263', label: 'Zimbabwe' },
  { code: '+260', label: 'Zambia' },
  { code: '+258', label: 'Mozambique' },
  { code: '+266', label: 'Lesotho' },
  { code: '+268', label: 'Eswatini' },
  { code: '+254', label: 'Kenya' },
  { code: '+234', label: 'Nigeria' },
  { code: '+44', label: 'United Kingdom' },
  { code: '+1', label: 'United States' },
];

/** Phone number, then the PIN we texted. Two steps, one screen. */
@Component({
  selector: 'app-sign-in',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    <main>
      <h1 aria-label="Oops">
        <span class="eye" aria-hidden="true"><span class="hole"><span class="pupil"></span></span></span>
        <span aria-hidden="true">ops</span>
      </h1>

      @if (step() === 'phone') {
        <p class="lede">Your number, so your mates can fine you.</p>
        <form (ngSubmit)="sendPin()">
          <label for="phone">Phone number</label>
          <div class="row">
            <select
              id="dial"
              name="dial"
              aria-label="Country dialling code"
              [(ngModel)]="dial"
              [disabled]="busy()"
            >
              @for (c of dialCodes; track c.code) {
                <option [value]="c.code">{{ c.code }} &nbsp;{{ c.label }}</option>
              }
            </select>
            <input
              id="phone"
              name="phone"
              type="tel"
              inputmode="tel"
              autocomplete="tel"
              placeholder="082 123 4567"
              [(ngModel)]="phone"
              [disabled]="busy()"
              required
            />
          </div>
          <p class="hint">
            @if (preview()) {
              Sending to <b>{{ preview() }}</b>
            } @else {
              A leading zero is dropped for you.
            }
          </p>
          <button type="submit" [disabled]="busy() || !phone">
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
            @if (canReadClipboard) {
              <button class="paste" type="button" (click)="pasteFromClipboard()" [disabled]="busy()">
                Paste
              </button>
            }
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
    </main>
  `,
  styles: `
    main { min-height: 100dvh; display: flex; flex-direction: column; justify-content: center;
      padding: 0 32px; max-width: 480px; margin: 0 auto; }
    h1 { margin: 0 0 4px; display: flex; align-items: flex-end; gap: 4px;
      font: 700 72px/1 var(--font-display); letter-spacing: -1px; }
    .eye { width: 54px; height: 54px; margin-bottom: 5px; flex: none; border-radius: 50%;
      display: grid; place-items: center;
      background: repeating-linear-gradient(118deg, var(--ink) 0 4px, transparent 4px 8px); }
    .hole { position: relative; width: 25px; height: 25px; border-radius: 50%; background: var(--bg); }
    .pupil { position: absolute; right: 2px; bottom: 3px; width: 10px; height: 10px;
      border-radius: 50%; background: var(--ink); }
    .lede { margin: 0 0 32px; font-size: 18px; font-weight: 500; color: var(--mut); }
    form { display: flex; flex-direction: column; gap: 8px; }
    label { font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    .row { display: flex; gap: 8px; }
    .row input { flex: 1; min-width: 0; }
    select, input { padding: 14px 16px; background: transparent; border: 2px solid var(--line);
      font-size: 18px; }
    select { flex: none; max-width: 7.5em; }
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
    .error { margin-top: 20px; padding: 12px 14px; border-left: 3px solid var(--hot);
      color: var(--ink); font-size: 15px; }
  `,
})
export class SignIn {
  private readonly supabase = inject(SupabaseService);
  private readonly router = inject(Router);

  readonly dialCodes = DIAL_CODES;
  readonly step = signal<'phone' | 'pin'>('phone');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  dial = '+27';
  phone = '';
  pin = '';

  /** The clipboard read API is absent on older Safari, so the button is conditional. */
  readonly canReadClipboard =
    typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function';

  /** Shows the caller exactly what will be sent, so a wrong country is obvious. */
  preview() {
    const local = this.localDigits();
    return local ? `${this.dial}${local}` : '';
  }

  async sendPin() {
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
      return;
    }
    this.step.set('pin');
  }

  async verifyPin() {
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
      return;
    }
    await this.router.navigate(['/home']);
  }

  /** Pasting the whole SMS should work, not just the bare digits. */
  onPaste(event: ClipboardEvent) {
    const text = event.clipboardData?.getData('text') ?? '';
    const digits = text.replace(/[^0-9]/g, '');
    if (!digits) return;
    event.preventDefault();
    this.pin = digits;
  }

  async pasteFromClipboard() {
    try {
      const digits = (await navigator.clipboard.readText()).replace(/[^0-9]/g, '');
      if (digits) this.pin = digits;
      else this.error.set('No digits on the clipboard.');
    } catch {
      this.error.set('Could not read the clipboard. Long-press the box and paste instead.');
    }
  }

  back() {
    this.pin = '';
    this.error.set(null);
    this.step.set('phone');
  }

  /**
   * Local subscriber digits, with the two things people actually type stripped:
   * a leading zero (082...) and a dialling code typed into the number box
   * (+27 82... or 2782...).
   */
  private localDigits() {
    const dial = this.dial.replace('+', '');
    let digits = this.phone.replace(/[^0-9]/g, '');
    if (digits.startsWith(dial) && digits.length > dial.length) digits = digits.slice(dial.length);
    return digits.replace(/^0+/, '');
  }
}
