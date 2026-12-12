import { Injectable, signal } from '@angular/core';

interface Note {
  hz: number;
  at: number;
  for: number;
  gain?: number;
  type?: OscillatorType;
  toHz?: number;
}

export const FINE_SOUNDS = ['clown', 'airhorn', 'whistle', 'chime'] as const;
export type FineSound = (typeof FINE_SOUNDS)[number];

export function isFineSound(value: string | null): value is FineSound {
  return value !== null && FINE_SOUNDS.some((s) => s === value);
}

const FINE_VOICES: Record<FineSound, Note[]> = {
  clown: [
    { hz: 392, toHz: 233, at: 0, for: 0.17, type: 'square', gain: 0.07 },
    { hz: 349, toHz: 208, at: 0.19, for: 0.22, type: 'square', gain: 0.07 },
  ],
  airhorn: [
    { hz: 196, at: 0, for: 0.42, type: 'sawtooth', gain: 0.05 },
    { hz: 294, at: 0, for: 0.42, type: 'sawtooth', gain: 0.04 },
    { hz: 392, at: 0, for: 0.42, type: 'square', gain: 0.03 },
  ],
  whistle: [{ hz: 700, toHz: 1900, at: 0, for: 0.3, type: 'sine', gain: 0.05 }],
  chime: [
    { hz: 392, at: 0, for: 0.09 },
    { hz: 587.33, at: 0.07, for: 0.14 },
  ],
};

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

  readonly fineSound = signal<FineSound>('clown');

  setFineSound(sound: FineSound): void {
    this.fineSound.set(sound);
  }

  /** A fine lands. Whatever the team chose is what they hear. */
  issued(): void {
    this.play(FINE_VOICES[this.fineSound()]);
  }

  /** Playing one back while choosing it. */
  preview(sound: FineSound): void {
    this.play(FINE_VOICES[sound]);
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
      const start = ctx.currentTime + n.at;
      osc.frequency.setValueAtTime(n.hz, start);
      // A honk and a slide-whistle are both a pitch moving, which a fixed
      // frequency cannot express.
      if (n.toHz !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(n.toHz, start + n.for);
      }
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
