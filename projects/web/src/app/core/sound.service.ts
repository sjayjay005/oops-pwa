import { Injectable, signal } from '@angular/core';

interface Note { hz: number; at: number; for: number; gain?: number; type?: OscillatorType }

const KEY = 'oops.muted';

/**
 * Short tones built with WebAudio rather than shipped as audio files: the whole
 * set costs nothing to download, and nothing to decode on a phone.
 *
 * The context is created on the first sound, which is always inside a tap, so
 * it is never blocked by the autoplay policy.
 */
@Injectable({ providedIn: 'root' })
export class SoundService {
  readonly muted = signal(this.read());
  private ctx: AudioContext | null = null;

  toggleMuted(): void {
    const next = !this.muted();
    this.muted.set(next);
    try {
      localStorage.setItem(KEY, next ? '1' : '0');
    } catch {
      // Private browsing can refuse storage; the preference just won't persist.
    }
  }

  /** A fine lands. */
  issued(): void {
    this.play([
      { hz: 392, at: 0, for: 0.09 },
      { hz: 587.33, at: 0.07, for: 0.14 },
    ]);
  }

  /** Someone backs you up. */
  seconded(): void {
    this.play([
      { hz: 523.25, at: 0, for: 0.1 },
      { hz: 659.25, at: 0.08, for: 0.1 },
      { hz: 783.99, at: 0.16, for: 0.22 },
    ]);
  }

  /** Picking a person, choosing a type. */
  tap(): void {
    this.play([{ hz: 880, at: 0, for: 0.035, gain: 0.05, type: 'triangle' }]);
  }

  /** The database said no. */
  nope(): void {
    this.play([
      { hz: 196, at: 0, for: 0.12, type: 'sawtooth', gain: 0.05 },
      { hz: 147, at: 0.1, for: 0.2, type: 'sawtooth', gain: 0.05 },
    ]);
  }

  private play(notes: Note[]): void {
    if (this.muted()) return;
    const ctx = this.context();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.type ?? 'sine';
      osc.frequency.value = n.hz;

      const start = ctx.currentTime + n.at;
      const peak = n.gain ?? 0.08;
      // Ramped rather than switched: a square-edged gain change clicks.
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + n.for);

      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + n.for + 0.02);
    }
  }

  private context(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      this.ctx = new AudioContext();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private read(): boolean {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  }
}
