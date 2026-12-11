import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SupabaseService } from '../core/supabase.service';
import { SoundService } from '../core/sound.service';

/** Countries Africa's Talking routes to, plus the two most common diaspora codes. */
const DIAL_CODES = [
  { code: '+27', flag: '\u{1F1FF}\u{1F1E6}', label: 'South Africa' },
  { code: '+264', flag: '\u{1F1F3}\u{1F1E6}', label: 'Namibia' },
  { code: '+267', flag: '\u{1F1E7}\u{1F1FC}', label: 'Botswana' },
  { code: '+263', flag: '\u{1F1FF}\u{1F1FC}', label: 'Zimbabwe' },
  { code: '+260', flag: '\u{1F1FF}\u{1F1F2}', label: 'Zambia' },
  { code: '+258', flag: '\u{1F1F2}\u{1F1FF}', label: 'Mozambique' },
  { code: '+266', flag: '\u{1F1F1}\u{1F1F8}', label: 'Lesotho' },
  { code: '+268', flag: '\u{1F1F8}\u{1F1FF}', label: 'Eswatini' },
  { code: '+254', flag: '\u{1F1F0}\u{1F1EA}', label: 'Kenya' },
  { code: '+234', flag: '\u{1F1F3}\u{1F1EC}', label: 'Nigeria' },
  { code: '+44', flag: '\u{1F1EC}\u{1F1E7}', label: 'United Kingdom' },
  { code: '+1', flag: '\u{1F1FA}\u{1F1F8}', label: 'United States' },
];

/** Phone number, then the PIN we texted. Two steps, one screen. */
@Component({
  selector: 'app-sign-in',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    <main class="screen signin">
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
                <option [value]="c.code">{{ c.flag }} {{ c.code }} {{ c.label }}</option>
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
    .error { animation: shake 240ms ease-in-out; margin-top: 20px; padding: 12px 14px; border-left: 3px solid var(--hot);
      color: var(--ink); font-size: 15px; }
  `,
})
export class SignIn {
  private readonly supabase = inject(SupabaseService);
  private readonly router = inject(Router);
  private readonly sound = inject(SoundService);

  readonly dialCodes = DIAL_CODES;
  readonly step = signal<'phone' | 'pin'>('phone');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  dial = '+27';
  phone = '';
  pin = '';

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
      this.sound.nope();
      return;
    }
    this.sound.issued();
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
      this.sound.nope();
      return;
    }
    this.sound.seconded();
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

  /**
   * Reading the clipboard needs a user gesture and, on Safari, a second native
   * confirmation. Either can refuse, so a refusal explains the manual route
   * rather than failing quietly.
   */
  async pasteFromClipboard() {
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
