import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { COUNTRIES, DEFAULT_COUNTRY, countryFor, phoneError } from './phone';

/**
 * The one phone input. Sign-in and the admin form both use it, so they cannot
 * drift on what is accepted or on how it looks.
 *
 * Closed, the picker shows the flag and the dialling code -- the two things
 * worth seeing at a glance. The country's name belongs in the list, where
 * there is room for it. That is done by laying a transparent native <select>
 * over a styled face: a native control still opens the platform's own picker
 * and stays reachable by keyboard and screen reader, which a div-and-popup
 * version has to reimplement badly.
 */
@Component({
  selector: 'app-phone-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    <div class="field">
      <label [attr.for]="inputId()">{{ label() }}</label>
      <div class="row">
        <div class="dial" [class.disabled]="disabled()">
          <span class="flag" aria-hidden="true">{{ country().flag }}</span>
          <span class="code">{{ country().code }}</span>
          <span class="chev" aria-hidden="true">▾</span>
          <select
            [attr.aria-label]="'Country, currently ' + country().name"
            [ngModel]="dial()"
            (ngModelChange)="dial.set($event)"
            [disabled]="disabled()"
            [name]="inputId() + '-dial'"
          >
            @for (c of countries; track c.code) {
              <option [value]="c.code">{{ c.flag }} &nbsp;{{ c.code }} &nbsp;{{ c.name }}</option>
            }
          </select>
        </div>

        <input
          [id]="inputId()"
          [name]="inputId()"
          type="tel"
          inputmode="tel"
          autocomplete="tel"
          [placeholder]="country().sample"
          [ngModel]="number()"
          (ngModelChange)="number.set($event)"
          (blur)="touched.set(true)"
          [disabled]="disabled()"
          [attr.aria-invalid]="showError() ? 'true' : null"
          [attr.aria-describedby]="showError() ? inputId() + '-err' : null"
        />
      </div>

      @if (showError()) {
        <p class="err" [id]="inputId() + '-err'" role="alert">{{ error() }}</p>
      } @else {
        <p class="hint">{{ hint() }}</p>
      }
    </div>
  `,
  styles: `
    .field { display: flex; flex-direction: column; gap: 8px; }
    label { font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    .row { display: flex; gap: 8px; }

    /* 48px minimum and 1.5px rules, per docs/design/Admin.dc.html. */
    .dial { position: relative; flex: none; display: flex; align-items: center; gap: 6px;
      min-height: 48px; padding: 0 12px; border: 1.5px solid var(--line); background: none; }
    .dial.disabled { opacity: 0.5; }
    .flag { font-size: 20px; line-height: 1; }
    .code { font: 600 16px var(--font-body); font-variant-numeric: tabular-nums; }
    .chev { font-size: 11px; color: var(--mut); }
    /* The real control, laid over the face: invisible, still the thing you tap. */
    .dial select { position: absolute; inset: 0; width: 100%; height: 100%;
      opacity: 0; border: 0; padding: 0; cursor: pointer; }
    .dial:focus-within { border-color: var(--acc); }

    input { flex: 1 1 10ch; min-width: 0; min-height: 48px; padding: 0 12px; background: none;
      color: var(--ink); border: 1.5px solid var(--line);
      font: 600 16px var(--font-body); }
    input:focus-visible { border-color: var(--acc); }
    input[aria-invalid='true'] { border-color: var(--hot); }

    .hint, .err { margin: 0; font-size: 14px; min-height: 1.3em; }
    .hint { color: var(--mut); }
    .err { color: var(--ink); border-left: 3px solid var(--hot); padding-left: 10px; }
  `,
})
export class PhoneField {
  readonly countries = COUNTRIES;

  readonly dial = model(DEFAULT_COUNTRY.code);
  readonly number = model('');
  readonly label = input('Phone number');
  readonly disabled = input(false);
  readonly inputId = input('phone');

  /** Held back until they leave the box, so it does not scold mid-typing. */
  readonly touched = signal(false);

  readonly country = computed(() => countryFor(this.dial()));
  readonly error = computed(() => phoneError(this.dial(), this.number()));
  readonly showError = computed(() => this.touched() && this.error() !== null);
  readonly hint = computed(() => `${this.country().name} · a leading zero is dropped for you`);

  /** Lets a parent force the message out when a submit is attempted. */
  markTouched(): void {
    this.touched.set(true);
  }
}
