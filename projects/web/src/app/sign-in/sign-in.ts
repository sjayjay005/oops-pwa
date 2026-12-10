import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SupabaseService } from '../core/supabase.service';

/** Phone number, then the PIN we texted. Two steps, one screen. */
@Component({
  selector: 'app-sign-in',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    <main>
      <h1>Oops</h1>

      @if (step() === 'phone') {
        <p class="lede">Your number, so your mates can fine you.</p>
        <form (ngSubmit)="sendPin()">
          <label for="phone">Phone number</label>
          <input
            id="phone"
            name="phone"
            type="tel"
            inputmode="tel"
            autocomplete="tel"
            placeholder="+27 82 123 4567"
            [(ngModel)]="phone"
            [disabled]="busy()"
            required
          />
          <button type="submit" [disabled]="busy() || !phone">
            {{ busy() ? 'Sending...' : 'Send me a PIN' }}
          </button>
        </form>
      } @else {
        <p class="lede">We sent a PIN to {{ phone }}.</p>
        <form (ngSubmit)="verifyPin()">
          <label for="pin">PIN</label>
          <input
            id="pin"
            name="pin"
            type="text"
            inputmode="numeric"
            autocomplete="one-time-code"
            placeholder="123456"
            [(ngModel)]="pin"
            [disabled]="busy()"
            required
          />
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
    h1 { margin: 0 0 4px; font: 700 72px/1 var(--font-display); letter-spacing: -1px; }
    .lede { margin: 0 0 32px; font-size: 18px; font-weight: 500; color: var(--mut); }
    form { display: flex; flex-direction: column; gap: 8px; }
    label { font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    input { padding: 14px 16px; background: transparent; border: 2px solid var(--line);
      font-size: 18px; }
    input:focus-visible { border-color: var(--acc); }
    button[type='submit'] { margin-top: 16px; padding: 16px; border: none; cursor: pointer;
      background: var(--acc); color: var(--on);
      font: 700 16px/1 var(--font-display); letter-spacing: 0.08em; text-transform: uppercase; }
    button[type='submit']:disabled { opacity: 0.5; cursor: default; }
    .link { margin-top: 20px; padding: 0; background: none; border: none; cursor: pointer;
      color: var(--mut); text-decoration: underline; font-size: 15px; align-self: flex-start; }
    .error { margin-top: 20px; padding: 12px 14px; border-left: 3px solid var(--hot);
      color: var(--ink); font-size: 15px; }
  `,
})
export class SignIn {
  private readonly supabase = inject(SupabaseService);
  private readonly router = inject(Router);

  readonly step = signal<'phone' | 'pin'>('phone');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  phone = '';
  pin = '';

  async sendPin() {
    this.busy.set(true);
    this.error.set(null);
    const { error } = await this.supabase.client.auth.signInWithOtp({
      phone: this.normalised(),
    });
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
      phone: this.normalised(),
      token: this.pin.trim(),
      type: 'sms',
    });
    this.busy.set(false);
    if (error) {
      this.error.set(error.message);
      return;
    }
    await this.router.navigate(['/home']);
  }

  back() {
    this.pin = '';
    this.error.set(null);
    this.step.set('phone');
  }

  /** Supabase wants E.164 with no spaces. Keep a leading +, drop the rest. */
  private normalised() {
    const digits = this.phone.replace(/[^0-9]/g, '');
    return `+${digits}`;
  }
}
