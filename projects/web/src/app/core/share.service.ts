import { Injectable } from '@angular/core';

/**
 * Sharing, by whatever the device actually has.
 *
 * The Web Share API opens the real share sheet -- WhatsApp included -- on
 * phones, which is where this app lives. Desktop browsers mostly do not have
 * it, so the fallback is a wa.me link, and if that is blocked, the clipboard.
 *
 * RM-5 governs what may leave the app: a share never carries proof, what an
 * individual owes, or a dispute in progress. Every caller here passes a line
 * about a team or a fine that is already valid, and nothing else.
 */
@Injectable({ providedIn: 'root' })
export class ShareService {
  readonly canShareNatively =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  /** The public address of the app, whatever host it is served from. */
  appUrl(): string {
    const base = document.querySelector('base')?.getAttribute('href') ?? '/';
    return new URL(base, location.origin).toString();
  }

  async share(text: string, url = this.appUrl()): Promise<'shared' | 'whatsapp' | 'copied' | 'failed'> {
    if (this.canShareNatively) {
      try {
        await navigator.share({ text, url });
        return 'shared';
      } catch (e) {
        // A cancelled sheet is not a failure, and must not fall through to
        // opening WhatsApp behind the person's back.
        if (e instanceof DOMException && e.name === 'AbortError') return 'shared';
      }
    }

    const wa = `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
    const opened = window.open(wa, '_blank', 'noopener');
    if (opened) return 'whatsapp';

    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      return 'copied';
    } catch {
      return 'failed';
    }
  }

  /** The invite a team sends round. Names the team, explains the rule, nothing else. */
  inviteText(teamName?: string | null): string {
    return teamName
      ? `Join ${teamName} on Oops — team fines, seconded by your mates. Sign in with your phone number:`
      : `We're using Oops for team fines — anyone can fine anyone, but it only counts once two other people second it. Have a look:`;
  }
}
