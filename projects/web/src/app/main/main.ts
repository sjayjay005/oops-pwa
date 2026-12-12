import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Dispute, Fine, FinesService, TabRow, rands } from '../core/fines.service';
import { needsSecondFrom } from '../core/buckets';
import { Meeting, Membership, TeamService, Announcement, SeasonResult } from '../core/team.service';
import { SoundService } from '../core/sound.service';
import { Notices } from '../fines/notices/notices';
import { SupabaseService } from '../core/supabase.service';
import { toE164Display } from '../core/phone';
import { Loader } from '../core/loader/loader';

/**
 * Home, per docs/design/Main.dc.html: what you owe, when the team next meets,
 * what is waiting on you, and your own fines.
 *
 * It answers "what do I have to do?" before it shows anything else, which is
 * what separates it from the Feed.
 */
@Component({
  selector: 'app-main',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormsModule, Notices, Loader],
  template: `
    <main class="screen">
      @if (loading()) {
        <app-loader />
      } @else if (!member()) {
        <p class="eyebrow">Signed in as {{ phone() ?? 'unknown' }}</p>
        <h1>Start a team</h1>
        <p class="sub">
          You're not on a team yet. Start one and you'll be its admin, with the six fines
          ready to go.
        </p>
        <form class="start" (ngSubmit)="startTeam()">
          <label for="tn">Team name</label>
          <input id="tn" name="tn" placeholder="The Thursday Lot" [(ngModel)]="teamName"
                 [disabled]="starting()" required />
          <label for="dn">Your name</label>
          <input id="dn" name="dn" placeholder="What your mates call you" [(ngModel)]="myName"
                 [disabled]="starting()" required />
          <button type="submit" [disabled]="starting() || !teamName.trim() || !myName.trim()">
            {{ starting() ? 'Starting...' : 'Start the team' }}
          </button>
        </form>
        <p class="hint">
          If your team already exists, ask whoever runs it to add this number instead.
        </p>
      } @else {
        <header>
          <p class="today">{{ today() }}</p>
          <h1>Howzit, {{ firstName() }}</h1>
          <!-- Only worth showing when there is actually a choice to make. -->
          @if (teams_().length > 1) {
            <div class="switch">
              <label for="tm">Team</label>
              <select id="tm" name="tm" [ngModel]="activeTeamId()" (ngModelChange)="switchTeam($event)"
                      [disabled]="switching()">
                @for (t of teams_(); track t.team_id) {
                  <option [value]="t.team_id">{{ t.name }}{{ t.role === 'admin' ? ' · admin' : '' }}</option>
                }
              </select>
            </div>
          }
        </header>

        <!-- FP-1: until this is accepted, issue_fine refuses. Said here
             because this is where an added member lands. -->
        @if (!rulebookAccepted()) {
          <a class="rulebook" routerLink="/rulebook">
            <div>
              <p class="line">Read the rulebook first</p>
              <p class="sub2">You cannot fine or be fined until you have agreed to it.</p>
            </div>
            <span class="act">Read it</span>
          </a>
        }

        <!-- What you owe. The one number worth opening the app for. -->
        <section class="owe" [class.clear]="owed() === 0">
          <p class="label">{{ owed() === 0 ? "You're square with the pot" : 'You owe the pot' }}</p>
          <p class="figure">{{ money(owed()) }}</p>
          @if (owed() > 0) {
            <a class="cta" routerLink="/pay">Pay up</a>
          }
        </section>

        <!-- FM-2: date, place and days remaining. -->
        <section class="meeting">
          @if (meeting(); as m) {
            <div class="date">
              <span class="day">{{ meetingDay(m) }}</span>
              <span class="mon">{{ meetingMonth(m) }}</span>
            </div>
            <div>
              <p class="line">Fines meeting {{ countdown(m) }}</p>
              <p class="sub2">{{ meetingWhen(m) }}{{ m.place ? ', ' + m.place : '' }}.</p>
            </div>
          } @else {
            <p class="sub2">
              No meeting scheduled.
              @if (isAdmin()) { <a routerLink="/team">Set one in Team</a>. }
            </p>
          }
        </section>

        <section>
          <h2>Waiting on you</h2>
          @if (waiting().length === 0 && votable().length === 0) {
            <p class="empty">Nothing needs you right now.</p>
          }
          @for (f of waiting(); track f.id) {
            <a class="row" [routerLink]="['/fine', f.id]">
              <div>
                <p class="line">{{ f.issuer?.display_name }} fined {{ offenders(f) }} {{ article(f) }}</p>
                <p class="sub2">
                  {{ money(f.amount_cents) }} for {{ f.reason }}. {{ f.fine_second.length }} of 2 seconds.
                </p>
              </div>
              <span class="act">Second it</span>
            </a>
          }
          @for (d of votable(); track d.id) {
            <a class="row" routerLink="/disputes">
              <div>
                <p class="line">{{ d.member?.display_name }} disputes {{ articleOf(d.fine.fine_type?.name) }}</p>
                <p class="sub2">{{ money(d.fine.amount_cents) }}. The vote closes {{ closes(d) }}.</p>
              </div>
              <span class="act">Vote</span>
            </a>
          }
        </section>

        <section>
          <h2>Your fines</h2>
          @if (mine().length === 0) {
            <p class="empty">Nothing against you. Keep it that way.</p>
          }
          @for (f of mine(); track f.id) {
            <a class="ticket" [routerLink]="['/fine', f.id]">
              <div class="stub">
                <span class="amt">{{ money(myShare(f)) }}</span>
              </div>
              <div class="body">
                <p class="line">{{ f.reason }}</p>
                <p class="sub2">The {{ f.fine_type?.name }}, from {{ f.issuer?.display_name }}.</p>
              </div>
              <span class="state">{{ f.state }}</span>
            </a>
          }
        </section>
      }

      @if (error()) { <p class="note" role="alert">{{ error() }}</p> }
      <app-notices
        [notices]="notices()"
        [results]="results()"
        [canPost]="isAdmin()"
        [busy]="posting()"
        (posted)="postNotice($event)"
      />
    </main>
  `,
  styles: `
    .today { margin: 0; font-size: 14px; color: var(--mut); }
    .switch { margin-top: 10px; display: flex; align-items: center; gap: 8px; }
    .switch label { font: 600 11px var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    .switch select { min-height: 44px; padding: 0 10px; background: var(--bg); color: var(--ink);
      border: 1.5px solid var(--line); font: 600 15px var(--font-body); max-width: 100%; }
    h1 { margin: 2px 0 0; font: 700 var(--h-screen)/1.05 var(--font-display); letter-spacing: -0.01em; }
    h2 { margin: 0 0 8px; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    section { display: flex; flex-direction: column; gap: 2px; }
    .quiet { margin: 0; color: var(--mut); font-size: 15px; }
    .sub { margin: 0; font-size: 17px; font-weight: 500; color: var(--mut); }
    .sub2 { margin: 2px 0 0; font-size: 13px; color: var(--mut); }
    .line { margin: 0; font-size: 15px; font-weight: 600; }
    .eyebrow { margin: 0; font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    .empty { margin: 0; padding: 18px; border: 1.5px dashed var(--line); color: var(--mut);
      font-size: 15px; }

    .owe { padding: 16px; border: 1.5px solid var(--acc); gap: 2px; }
    .owe.clear { border-color: var(--line); }
    .owe .label { margin: 0; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    .figure { margin: 2px 0 0; font: 700 clamp(38px, 13vw, 56px)/1 var(--font-display);
      font-variant-numeric: tabular-nums; }
    .cta { margin-top: 10px; align-self: flex-start; min-height: 44px; padding: 0 18px;
      display: inline-flex; align-items: center; background: var(--acc); color: var(--on);
      text-decoration: none; font: 600 16px var(--font-display); }

    .meeting { flex-direction: row; align-items: center; gap: 14px; padding: 14px;
      border: 1.5px solid var(--line); }
    .date { flex: none; width: 54px; padding: 6px 0; text-align: center;
      background: var(--acc); color: var(--on); }
    .day { display: block; font: 700 24px/1 var(--font-display); }
    .mon { display: block; font: 600 12px/1.3 var(--font-display); text-transform: uppercase; }

    .rulebook { display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 14px; border: 1.5px solid var(--hot); text-decoration: none; color: inherit; }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 12px;
      min-height: 56px; padding: 12px 14px; border: 1px solid var(--line);
      text-decoration: none; color: inherit; }
    .row:hover { border-color: var(--ink); }
    .act { flex: none; padding: 8px 12px; background: var(--acc); color: var(--on);
      font: 600 14px var(--font-display); }

    /* Every fine is a ticket: amount on a stub, dashed perforation, the reason. */
    .ticket { display: flex; align-items: stretch; border: 1.5px solid var(--line);
      text-decoration: none; color: inherit; }
    .ticket:hover { border-color: var(--ink); }
    /* The reason, not the type, is what tells you which fine this is. */
    .ticket .body .line { font: 600 clamp(15px, 4.2vw, 17px)/1.35 var(--font-body);
      text-wrap: pretty; }
    .stub { flex: none; width: 80px; display: grid; place-items: center; padding: 10px 6px;
      background: var(--acc); color: var(--on); border-right: 2px dashed var(--bg); }
    .amt { font: 700 20px/1 var(--font-display); font-variant-numeric: tabular-nums; }
    .body { flex: 1; min-width: 0; padding: 10px 12px; }
    .state { flex: none; align-self: center; padding: 0 12px; font: 600 11px var(--font-display);
      letter-spacing: 0.08em; text-transform: uppercase; color: var(--mut); }

    .start { display: flex; flex-direction: column; gap: 8px; }
    .start label { font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    .start input { min-height: 48px; padding: 0 12px; background: none; color: var(--ink);
      border: 1.5px solid var(--line); font: 600 16px var(--font-body); }
    .start button { margin-top: 10px; min-height: 48px; border: 0; cursor: pointer;
      background: var(--acc); color: var(--on); font: 600 17px var(--font-display); }
    .start button:disabled { opacity: 0.5; cursor: default; }
    .hint { margin: 0; font-size: 14px; color: var(--mut); }
    .note { animation: shake 240ms ease-in-out; margin: 0; padding: 12px 14px;
      border-left: 3px solid var(--hot); font-size: 15px; }
  `,
})
export class Main {
  private readonly supabase = inject(SupabaseService);
  private readonly fines = inject(FinesService);
  private readonly teams = inject(TeamService);
  private readonly sound = inject(SoundService);
  private readonly router = inject(Router);

  readonly member = signal<{ id: string; display_name: string; role: string } | null>(null);
  readonly phone = signal<string | null>(null);
  readonly meeting = signal<Meeting | null>(null);
  readonly feed = signal<Fine[]>([]);
  readonly tab = signal<TabRow[]>([]);
  readonly disputes = signal<Dispute[]>([]);
  readonly loading = signal(true);
  readonly starting = signal(false);
  readonly teams_ = signal<Membership[]>([]);
  readonly switching = signal(false);
  readonly rulebookAccepted = signal(true);
  readonly error = signal<string | null>(null);
  protected readonly notices = signal<Announcement[]>([]);
  protected readonly results = signal<SeasonResult[]>([]);
  protected readonly posting = signal(false);

  protected async postNotice(body: string): Promise<void> {
    this.posting.set(true);
    try {
      await this.teams.postAnnouncement(body);
      this.notices.set(await this.teams.announcements());
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not send that.');
    } finally {
      this.posting.set(false);
    }
  }

  private async loadNotices(): Promise<void> {
    try {
      const [notices, results] = await Promise.all([
        this.teams.announcements(),
        this.teams.seasonResults(),
      ]);
      this.notices.set(notices);
      this.results.set(results);
    } catch {
      // The rest of Home is more important than the notice board.
    }
  }

  readonly money = rands;
  teamName = '';
  myName = '';

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    try {
      const session = await this.supabase.session();
      const raw = session?.user.phone;
      this.phone.set(toE164Display(raw));

      const me = await this.supabase.currentMember();
      this.member.set(me);
      if (!me) return;

      const { data: consent } = await this.supabase.client
        .from('member')
        .select('rulebook_accepted_at')
        .eq('id', me.id)
        .maybeSingle();
      this.rulebookAccepted.set(Boolean(consent?.rulebook_accepted_at));

      // Loading the team also applies its palette to <html>.
      const [, meeting, feed, tab, disputes, memberships] = await Promise.all([
        this.teams.team(),
        this.teams.nextMeeting(),
        this.fines.feed(),
        this.fines.tab(),
        this.fines.disputes(),
        this.teams.myTeams(),
      ]);
      this.teams_.set(memberships);
      this.meeting.set(meeting);
      this.feed.set(feed);
      this.tab.set(tab);
      this.disputes.set(disputes);
      await this.loadNotices();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not load your home screen.');
    } finally {
      this.loading.set(false);
    }
  }

  activeTeamId(): string | null {
    return this.teams_().find((t) => t.is_active)?.team_id ?? null;
  }

  /**
   * Switching changes what every policy returns, so everything on screen is
   * reloaded rather than patched: a half-switched screen showing one team's
   * fines beside another's tab would be worse than a moment's wait.
   */
  async switchTeam(teamId: string): Promise<void> {
    if (!teamId || teamId === this.activeTeamId()) return;
    this.switching.set(true);
    this.error.set(null);
    try {
      await this.teams.setActiveTeam(teamId);
      this.loading.set(true);
      await this.load();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not switch team.');
    } finally {
      this.switching.set(false);
    }
  }

  isAdmin(): boolean {
    return this.member()?.role === 'admin';
  }

  firstName(): string | undefined {
    return (this.member()?.display_name ?? '').split(' ')[0];
  }

  today(): string {
    return new Date().toLocaleDateString('en-ZA', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  }

  owed(): number {
    const me = this.member()?.id;
    return this.tab().find((r) => r.member_id === me)?.owed_cents ?? 0;
  }

  waiting(): Fine[] {
    return needsSecondFrom(this.feed(), this.member()?.id ?? null).slice(0, 5);
  }

  /** Open disputes this person may actually vote on. */
  votable(): Dispute[] {
    const me = this.member()?.id;
    if (!me) return [];
    return this.disputes().filter(
      (d) =>
        d.outcome === null &&
        d.member?.id !== me &&
        d.fine.issuer?.id !== me &&
        !d.dispute_vote.some((v) => v.member_id === me),
    );
  }

  /** Fines against this person that are still live. */
  mine(): Fine[] {
    const me = this.member()?.id;
    if (!me) return [];
    return this.feed().filter(
      (f) =>
        f.fine_offender.some((o) => o.member?.id === me) &&
        ['proposed', 'valid', 'disputed', 'upheld', 'payment_pending'].includes(f.state),
    );
  }

  myShare(f: Fine): number {
    const me = this.member()?.id;
    return f.fine_offender.find((o) => o.member?.id === me)?.share_cents ?? f.amount_cents;
  }

  offenders(f: Fine): string {
    const names = f.fine_offender.map((o) => o.member?.display_name ?? 'someone');
    return names.length <= 1 ? (names[0] ?? 'someone') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  }

  /** "an Aikona", "a Yoh" -- the design writes fines this way. */
  article(f: Fine): string {
    return this.articleOf(f.fine_type?.name);
  }

  articleOf(name: string | undefined): string {
    if (!name) return 'a fine';
    return /^[AEIOU]/i.test(name) ? `an ${name}` : `a ${name}`;
  }

  meetingDay(m: Meeting): number {
    return new Date(m.starts_at).getDate();
  }

  meetingMonth(m: Meeting): string {
    return new Date(m.starts_at).toLocaleDateString('en-ZA', { month: 'short' });
  }

  meetingWhen(m: Meeting): string {
    return new Date(m.starts_at).toLocaleDateString('en-ZA', {
      weekday: 'long',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  countdown(m: Meeting): string {
    const days = Math.ceil((new Date(m.starts_at).getTime() - Date.now()) / 86_400_000);
    if (days < 0) return 'overdue';
    if (days === 0) return 'today';
    if (days === 1) return 'tomorrow';
    return `in ${days} days`;
  }

  closes(d: Dispute): string {
    const hours = Math.floor((new Date(d.closes_at).getTime() - Date.now()) / 3_600_000);
    return hours <= 0 ? 'any moment' : `in ${hours} hours`;
  }

  async startTeam(): Promise<void> {
    this.starting.set(true);
    this.error.set(null);
    try {
      await this.teams.createTeam(this.teamName, this.myName);
      this.sound.seconded();
      this.loading.set(true);
      await this.load();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not start the team.');
      this.sound.nope();
    } finally {
      this.starting.set(false);
    }
  }

  async signOut(): Promise<void> {
    await this.supabase.signOut();
    await this.router.navigate(['/']);
  }
}
