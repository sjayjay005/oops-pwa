import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ShareService } from '../core/share.service';
import { RouterLink } from '@angular/router';

/**
 * The public face. Everything else in the app is behind a phone number, so this
 * is the only screen a stranger ever sees: it has to say what Oops is, show the
 * rule that makes it fair, and get out of the way.
 */
@Component({
  selector: 'app-landing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <main>
      <header class="hero">
        <h1 aria-label="Oops">
          <span class="eye" aria-hidden="true"><span class="hole"><span class="pupil"></span></span></span>
          <span aria-hidden="true">ops</span>
        </h1>
        <p class="tag">Ops, I did it again.</p>
        <p class="lede">
          Team fines, seconded by your mates. Anyone can fine anyone &mdash; but it only
          counts once two other people agree.
        </p>
        <div class="acts">
          <a class="cta" routerLink="/signin">Get started</a>
          <a class="ghost" href="#how">How it works</a>
          <button class="ghost" type="button" (click)="invite()">{{ shareLabel() }}</button>
        </div>
        <p class="note">Free, open source, and built to run on free tiers.</p>
      </header>

      <!-- The rule that makes it fair, stated before anything else. -->
      <section class="rule">
        <div class="ticket">
          <div class="stub"><span>R10</span></div>
          <div class="body">
            <p class="line">Camera off in retro</p>
            <p class="sub">An Aikona, from Thabo. 2 of 2 seconds.</p>
          </div>
          <span class="state">Valid</span>
        </div>
        <p class="caption">
          One fine. One reason. Two seconds from people who were neither the issuer nor
          the accused.
        </p>
      </section>

      <section id="how">
        <h2>How it works</h2>
        <ol class="steps">
          <li>
            <span class="num">1</span>
            <div>
              <p class="line">Someone slips up</p>
              <p class="sub">Pick the person, pick a fine, say what they did. Under fifteen seconds.</p>
            </div>
          </li>
          <li>
            <span class="num">2</span>
            <div>
              <p class="line">Two people second it</p>
              <p class="sub">
                Not you, and not whoever you fined. Nobody seconds it in time and the fine is
                buried.
              </p>
            </div>
          </li>
          <li>
            <span class="num">3</span>
            <div>
              <p class="line">It goes on the tab</p>
              <p class="sub">Pay the pot by EFT. The treasurer ticks it off. Everyone sees the balance.</p>
            </div>
          </li>
        </ol>
      </section>

      <section>
        <h2>The six</h2>
        <div class="fines">
          @for (f of fines; track f.name) {
            <div class="fine">
              <span class="amt">{{ f.amount }}</span>
              <span class="fname">{{ f.name }}</span>
              <span class="fnote">{{ f.note }}</span>
            </div>
          }
        </div>
      </section>

      <section>
        <h2>Think it's unfair?</h2>
        <p class="body2">
          Dispute it. The fine pauses, the team votes for 48 hours, and a tie goes to you.
          Nobody can vote on a fine they issued, received or seconded.
        </p>
      </section>

      <section class="install">
        <h2>Put it on your phone</h2>
        <p class="body2">
          Oops is a web app &mdash; nothing to download from a store. Open it in
          <strong>Safari</strong> on iPhone and tap Share, then Add to Home Screen. On Android,
          open it in <strong>Chrome</strong> and tap Install app.
        </p>
        <a class="cta" routerLink="/signin">Sign in with your number</a>
        <p class="note">
          We text you a PIN. No password to forget. Your number is only ever visible to your
          own team.
        </p>
      </section>

      <footer>
        <p>
          Open source under the MIT licence.
          <a href="https://github.com/sjayjay005/oops-pwa" rel="noopener">Read the code</a>.
          <a routerLink="/privacy">Privacy</a>.
        </p>
        <p class="nocookie">
          No cookies, no tracking, no analytics. Your sign-in is kept on your own device.
        </p>
      </footer>
    </main>
  `,
  styles: `
    main { max-width: 680px; margin: 0 auto; padding:
      max(var(--pad), env(safe-area-inset-top))
      max(var(--pad), env(safe-area-inset-right))
      calc(40px + env(safe-area-inset-bottom))
      max(var(--pad), env(safe-area-inset-left));
      display: flex; flex-direction: column; gap: clamp(36px, 9vw, 64px); }

    .hero { display: flex; flex-direction: column; gap: 10px; padding-top: clamp(24px, 8vw, 56px);
      animation: rise 300ms ease-out; }
    h1 { margin: 0; display: flex; align-items: flex-end; gap: 0.06em;
      font: 700 var(--h-hero)/1 var(--font-display); letter-spacing: -0.02em; }
    .eye { width: 0.75em; height: 0.75em; margin-bottom: 0.07em; flex: none; border-radius: 50%;
      display: grid; place-items: center; animation: blink 6s ease-in-out infinite;
      background: repeating-linear-gradient(118deg, var(--ink) 0 0.055em, transparent 0.055em 0.11em); }
    .hole { position: relative; width: 0.35em; height: 0.35em; border-radius: 50%; background: var(--bg); }
    .pupil { position: absolute; right: 0.03em; bottom: 0.04em; width: 0.14em; height: 0.14em;
      border-radius: 50%; background: var(--ink); }
    .tag { margin: 0; font: 600 clamp(17px, 5vw, 21px)/1.2 var(--font-display); color: var(--hot); }
    .lede { margin: 6px 0 0; font-size: clamp(16px, 4.4vw, 19px); line-height: 1.5;
      color: var(--mut); max-width: 38ch; }
    .acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
    .cta { min-height: 52px; padding: 0 22px; display: inline-flex; align-items: center;
      background: var(--acc); color: var(--on); text-decoration: none;
      font: 600 17px var(--font-display); letter-spacing: 0.02em; }
    .ghost { min-height: 52px; padding: 0 20px; display: inline-flex; align-items: center;
      border: 1.5px solid var(--line); color: var(--ink); text-decoration: none;
      background: none; cursor: pointer; font: 600 17px var(--font-display); }
    .ghost:hover { border-color: var(--ink); }
    .note { margin: 4px 0 0; font-size: 13px; color: var(--mut); }

    h2 { margin: 0 0 14px; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.1em;
      text-transform: uppercase; color: var(--mut); }
    .body2 { margin: 0; font-size: clamp(15px, 4.2vw, 17px); line-height: 1.55; max-width: 48ch; }

    /* The same ticket the app draws, so the first thing a stranger sees is the
       thing they will actually use. */
    .rule { display: flex; flex-direction: column; gap: 10px; }
    .ticket { display: flex; align-items: stretch; border: 1.5px solid var(--line); }
    .stub { flex: none; width: 92px; display: grid; place-items: center; padding: 14px 8px;
      background: var(--acc); color: var(--on); border-right: 2px dashed var(--bg);
      font: 700 24px var(--font-display); font-variant-numeric: tabular-nums; }
    .ticket .body { flex: 1; min-width: 0; padding: 12px 14px; }
    .line { margin: 0; font-size: 16px; font-weight: 600; }
    .sub { margin: 2px 0 0; font-size: 13px; color: var(--mut); }
    .state { flex: none; align-self: center; padding: 0 14px; font: 600 11px var(--font-display);
      letter-spacing: 0.08em; text-transform: uppercase; color: var(--acc); }
    .caption { margin: 0; font-size: 14px; color: var(--mut); line-height: 1.5; }

    .steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
    .steps li { display: flex; gap: 14px; align-items: flex-start; padding: 14px;
      border: 1px solid var(--line); }
    .num { flex: none; width: 32px; height: 32px; display: grid; place-items: center;
      background: var(--ink); color: var(--bg); font: 700 17px var(--font-display); }

    .fines { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 2px; }
    .fine { display: flex; flex-direction: column; gap: 2px; padding: 12px 14px;
      border: 1px solid var(--line); }
    .amt { font: 700 22px/1 var(--font-display); font-variant-numeric: tabular-nums; }
    .fname { font: 600 15px var(--font-display); letter-spacing: 0.06em; text-transform: uppercase; }
    .fnote { font-size: 13px; color: var(--mut); }

    .install { padding: clamp(18px, 5vw, 28px); border: 1.5px solid var(--acc);
      display: flex; flex-direction: column; gap: 12px; align-items: flex-start; }

    footer { padding-top: 8px; border-top: 1px solid var(--line); font-size: 13px; color: var(--mut); }
    footer a { color: var(--ink); }
    .nocookie { margin-top: 6px; font-size: 13px; color: var(--mut); }
  `,
})
export class Landing {
  private readonly sharer = inject(ShareService);
  readonly shareLabel = signal('Invite your team');

  async invite() {
    const how = await this.sharer.share(this.sharer.inviteText());
    this.shareLabel.set(
      how === 'copied' ? 'Link copied' : how === 'failed' ? 'Could not share' : 'Invite your team',
    );
    if (how === 'copied') setTimeout(() => this.shareLabel.set('Invite your team'), 2500);
  }

  /** The default six. A team can change the amounts once it is running. */
  readonly fines = signal([
    { name: 'Eish', amount: 'R5', note: 'A small slip' },
    { name: 'Aikona', amount: 'R10', note: 'Really, now' },
    { name: 'Haibo', amount: 'R15', note: 'You knew better' },
    { name: 'Yoh', amount: 'R20', note: 'That is a big one' },
    { name: 'Mellon', amount: 'R50', note: 'The heavy one' },
    { name: 'The WTF', amount: 'R5–R100', note: 'You name the price' },
  ])();
}
