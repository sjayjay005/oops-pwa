import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * GDPR Articles 13 and 14, and POPIA section 18, both require that a person is
 * told what is held, why, on what basis and for how long, before it is
 * collected. This is that notice, in the plainest words it can be put in.
 */
@Component({
  selector: 'app-privacy',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <main>
      <a class="back" routerLink="/">&larr; Oops</a>
      <h1>Privacy</h1>
      <p class="lede">
        Oops is a team fines app. It holds as little about you as it can, and nothing about
        you is public.
      </p>

      <h2>What is held, and why</h2>
      <table>
        <thead><tr><th>What</th><th>Why</th></tr></thead>
        <tbody>
          <tr><td>Your phone number</td><td>It is how you sign in. We text you a PIN</td></tr>
          <tr><td>Your display name</td><td>So your team knows who issued or received a fine</td></tr>
          <tr><td>Your email, if you add one</td><td>Optional. Certificates and payment confirmations</td></tr>
          <tr><td>Your mug shot, if you add one</td><td>Optional. Shown to your team only</td></tr>
          <tr><td>Fines, seconds, comments, votes</td><td>They are the app</td></tr>
          <tr><td>Photos or video attached to a fine</td><td>Proof, visible to your team only</td></tr>
        </tbody>
      </table>

      <h2>Who can see it</h2>
      <p>
        Only your own team. Every table is protected by row-level security in the database,
        so a member of another team cannot read your rows even if they try. Photos and proof
        are in private storage and are served through links that expire after ten minutes.
        Nothing is public, nothing is sold, and there is no advertising.
      </p>

      <h2>Cookies and storage</h2>
      <p>
        <strong>Oops sets no cookies and no tracking of any kind.</strong> There is no
        analytics, no advertising pixel and no third-party script following you.
      </p>
      <p>
        The app does keep three things in your browser's local storage, on your device, which
        it needs to work at all:
      </p>
      <ul>
        <li><strong>Your sign-in session</strong>, so you are not asked for a PIN on every visit.</li>
        <li><strong>Dark or light mode</strong>, which is your own choice.</li>
        <li><strong>Whether sound is muted</strong> on this device.</li>
      </ul>
      <p>
        Under the ePrivacy Directive and POPIA, storage that is strictly necessary to provide
        a service the person asked for does not need consent. These three are. Clearing your
        browser data removes all of them, and signs you out.
      </p>

      <h2>Where it is kept</h2>
      <p>
        In a Supabase database hosted in Ireland (EU). Your phone number also passes through
        Africa's Talking, our SMS provider, so that the PIN can reach you. If your team turns
        on GIFs, searches go to Giphy through our own server, and Giphy never receives
        anything that identifies you.
      </p>

      <h2>How long</h2>
      <p>
        For as long as you are on a team. When you leave, your name, number, email and photo
        are removed immediately and your unpaid fines are cancelled. Past fines stay as
        history with your name replaced, because they are also other people's records.
      </p>

      <h2>Your rights</h2>
      <p>
        Under the GDPR and POPIA you may see what is held about you, correct it, and have it
        deleted. All three are buttons in the app, not requests you have to send to anyone:
      </p>
      <ul>
        <li><strong>See it</strong> &mdash; Profile, Download my data. It comes as a file.</li>
        <li><strong>Correct it</strong> &mdash; Profile. Your name and email are yours to edit.</li>
        <li><strong>Delete it</strong> &mdash; Profile, Leave the team.</li>
        <li><strong>Step back without leaving</strong> &mdash; Profile, Sit out. You cannot be fined while you are out.</li>
      </ul>
      <p>
        You can also complain to a regulator: the Information Regulator in South Africa, or
        your data protection authority in the EU.
      </p>

      <h2>Fines are not an HR record</h2>
      <p>
        Fines in Oops are a game between colleagues. They are never linked to payroll, to a
        performance review, or to any employment record, and they must never be used for one.
      </p>

      <footer>
        <p>Last updated 11 December 2026. <a routerLink="/">Back to Oops</a>.</p>
      </footer>
    </main>
  `,
  styles: `
    main { max-width: 620px; margin: 0 auto; padding:
      max(var(--pad), env(safe-area-inset-top)) max(var(--pad), env(safe-area-inset-right))
      calc(40px + env(safe-area-inset-bottom)) max(var(--pad), env(safe-area-inset-left));
      display: flex; flex-direction: column; gap: 14px; }
    .back { color: var(--mut); text-decoration: none; font-size: 15px; }
    h1 { margin: 0; font: 700 var(--h-screen)/1.05 var(--font-display); letter-spacing: -0.01em; }
    .lede { margin: 0 0 8px; font-size: 17px; color: var(--mut); line-height: 1.5; }
    h2 { margin: 18px 0 0; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.1em;
      text-transform: uppercase; color: var(--mut); }
    p { margin: 0; font-size: 15px; line-height: 1.6; }
    ul { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 6px;
      font-size: 15px; line-height: 1.5; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th { text-align: left; padding: 8px 10px; border-bottom: 1.5px solid var(--line);
      font: 600 11px var(--font-display); letter-spacing: 0.08em; text-transform: uppercase;
      color: var(--mut); }
    td { padding: 8px 10px; border-bottom: 1px solid var(--line); vertical-align: top; }
    td:first-child { font-weight: 600; }
    footer { margin-top: 18px; padding-top: 12px; border-top: 1px solid var(--line);
      font-size: 13px; color: var(--mut); }
    footer a { color: var(--ink); }
  `,
})
export class Privacy {}
