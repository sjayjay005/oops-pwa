import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CommonFine, FineType, FinesService, Member } from '../core/fines.service';
import { SoundService } from '../core/sound.service';
import { ShareService } from '../core/share.service';
import { Meeting, RollRow, RsvpAnswer, THEMES, Team, TeamService, Theme, AuditRow } from '../core/team.service';
import { HouseStyle, houseStyleOf, presetFor } from '../core/house-style';
import { payLinkError } from '../core/pay-link';
import { Rsvp } from './rsvp/rsvp';
import { SupabaseService } from '../core/supabase.service';
import { PhoneField } from '../core/phone-field';
import { DEFAULT_COUNTRY, isValidPhone, toE164, shareLabelFor } from '../core/phone';
import { Skeleton } from '../core/skeleton/skeleton';

type Row = Member & { active: boolean; paused: boolean; phone: string };

/** Running the team: who's on it, what it's called, how long seconds have. */
@Component({
  selector: 'app-team',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, RouterLink, PhoneField, Rsvp, Skeleton],
  template: `
    <main class="screen">
      <a class="back" routerLink="/home">&larr; Feed</a>
      <h1>{{ team()?.name ?? 'Team' }}</h1>

      @if (loading()) {
        <app-skeleton [rows]="4" label="Loading the team" />
      } @else if (!isAdmin()) {
        <p class="quiet">Only an admin can change the team.</p>
        <section>
          <h2>Members</h2>
          <ul class="people">
            @for (m of members(); track m.id) {
              <li><span>{{ m.display_name }}</span><span class="role">{{ m.role }}</span></li>
            }
          </ul>
        </section>
      } @else {
        <section>
          <h2>Add someone</h2>
          <form class="add" (ngSubmit)="add()">
            <input name="newName" placeholder="Their name" [(ngModel)]="newName" [disabled]="busy()" />
            <!-- The same field as sign-in: one idea of a valid number, everywhere. -->
            <app-phone-field
              inputId="newPhone"
              label="Their number"
              [(dial)]="newDial"
              [(number)]="newPhone"
              [disabled]="busy()"
            />
            <button type="submit" [disabled]="busy() || !newName.trim() || !phoneOk()">Add</button>
          </form>
          <p class="hint">
            They join straight away. Their fines link up the first time they sign in with
            that number.
          </p>
          <button class="save" type="button" (click)="invite()">{{ shareLabel() }}</button>
          <p class="hint">Sends the link and a line about how it works. No numbers, no fines.</p>
        </section>

        <section>
          <h2>Members</h2>
          <ul class="people">
            @for (m of members(); track m.id) {
              <li [class.off]="!m.active">
                <div class="who">
                  <span class="name">{{ m.display_name }}</span>
                  <span class="phone">{{ m.phone }}</span>
                </div>
                <div class="controls">
                  <select [ngModel]="m.role" (ngModelChange)="changeRole(m, $event)"
                          [name]="'role-' + m.id" [disabled]="busy()" aria-label="Role">
                    <option value="member">member</option>
                    <option value="treasurer">treasurer</option>
                    <option value="admin">admin</option>
                  </select>
                  <button type="button" (click)="toggleActive(m)" [disabled]="busy()">
                    {{ m.active ? 'Pause' : 'Restore' }}
                  </button>
                </div>
              </li>
            }
          </ul>
        </section>

        <section>
          <h2>Fines meeting</h2>
          @if (meeting(); as m) {
            <div class="meeting">
              <div>
                <p class="mline">{{ whenText(m) }}</p>
                <p class="hint">{{ m.place || 'No place set' }}{{ m.repeat_rule ? ' · ' + m.repeat_rule : '' }}</p>
              </div>
              <div class="controls">
                <button type="button" (click)="markDone(m)" [disabled]="busy()">Done</button>
                <button type="button" (click)="callOff(m)" [disabled]="busy()">Call off</button>
              </div>
            </div>
          } @else {
            <p class="hint">Nothing scheduled.</p>
          }

          <label for="mwhen">{{ meeting() ? 'Schedule another' : 'When' }}</label>
          <input id="mwhen" name="mwhen" type="datetime-local" [(ngModel)]="when" [disabled]="busy()" />
          <label for="mplace">Where</label>
          <input id="mplace" name="mplace" placeholder="The boardroom" [(ngModel)]="place" [disabled]="busy()" />
          <label for="mrep">Repeat</label>
          <input id="mrep" name="mrep" placeholder="Last Friday of the month" [(ngModel)]="repeat"
                 [disabled]="busy()" />
          <p class="hint">Written in your own words for now; nothing reads it back yet.</p>
          <button class="save" type="button" (click)="schedule()" [disabled]="busy() || !when">
            Schedule it
          </button>
        </section>

        <!-- Payment is by EFT, so these are the details members transfer to. -->
        <section>
          <h2>Banking</h2>
          <input name="bn" placeholder="Bank" [(ngModel)]="bankName" [disabled]="busy()" />
          <input name="an" placeholder="Account name" [(ngModel)]="accountName" [disabled]="busy()" />
          <input name="ac" placeholder="Account number" inputmode="numeric"
                 [(ngModel)]="accountNumber" [disabled]="busy()" />
          <input name="bc" placeholder="Branch code" inputmode="numeric"
                 [(ngModel)]="branchCode" [disabled]="busy()" />
          <input name="rp" placeholder="Reference prefix, e.g. OOPS" [(ngModel)]="refPrefix"
                 [disabled]="busy()" />
          <p class="hint">Each member gets a reference built from this prefix and their name.</p>
          <button class="save" type="button" (click)="saveBank()" [disabled]="busy()">Save banking</button>
        </section>

        <!-- CG-10: the amounts, and the range for The WTF. -->
        <section>
          <h2>What fines cost</h2>
          @for (t of fineTypes(); track t.id) {
            <div class="ft">
              <span class="ftname">{{ t.name }}</span>
              @if (t.amount_cents !== null) {
                <input type="number" min="1" [ngModel]="t.amount_cents / 100"
                       (ngModelChange)="draftAmount[t.id] = $event" [name]="'amt' + t.id"
                       [disabled]="busy()" />
                <button type="button" (click)="saveAmount(t)" [disabled]="busy()">Set</button>
              } @else {
                <input type="number" min="1" [ngModel]="(t.min_cents ?? 0) / 100"
                       (ngModelChange)="draftMin[t.id] = $event" [name]="'min' + t.id"
                       [disabled]="busy()" />
                <input type="number" min="1" [ngModel]="(t.max_cents ?? 0) / 100"
                       (ngModelChange)="draftMax[t.id] = $event" [name]="'max' + t.id"
                       [disabled]="busy()" />
                <button type="button" (click)="saveRange(t)" [disabled]="busy()">Set range</button>
              }
            </div>
          }
        </section>

        <!-- CG-9: add, edit and retire the shortcuts. -->
        <section>
          <h2>Common fines</h2>
          @for (c of commons(); track c.id) {
            <div class="ft">
              <span class="ftname">{{ c.reason }}</span>
              <button type="button" (click)="dropCommon(c.id)" [disabled]="busy()">Remove</button>
            </div>
          }
          <div class="ft">
            <select name="ncft" [(ngModel)]="newCommonType" [disabled]="busy()">
              @for (t of fineTypes(); track t.id) { <option [value]="t.id">{{ t.name }}</option> }
            </select>
            <input name="ncr" placeholder="Reason" [(ngModel)]="newCommonReason" [disabled]="busy()" />
            <button type="button" (click)="addCommon()"
                    [disabled]="busy() || !newCommonReason.trim() || !newCommonType">Add</button>
          </div>
        </section>

        <section>
          <h2>Rulebook</h2>
          <textarea name="rb" rows="6" placeholder="How this team plays"
                    [(ngModel)]="rulebook" [disabled]="busy()"></textarea>
          <p class="hint">Shown to everyone, in your words.</p>
          <button class="save" type="button" (click)="saveRulebook()" [disabled]="busy()">Save rulebook</button>
        </section>

        <section>
          <h2>Settings</h2>
          <label for="tname">Team name</label>
          <input id="tname" name="tname" [(ngModel)]="teamName" [disabled]="busy()" />

          <label for="win">Seconding window, in hours</label>
          <input id="win" name="win" type="number" min="1" max="336"
                 [(ngModel)]="windowHours" [disabled]="busy()" />
          <p class="hint">Unseconded fines are buried once this runs out.</p>

          <fieldset class="fairplay">
            <legend>Invite link</legend>
            @if (team()?.join_code; as code) {
              <p class="joincode">{{ code }}</p>
              <p class="hint">
                Anyone with this code can join as a member until
                {{ team()?.join_code_expires_at | date: 'd MMM' }}. It does not make them an admin.
              </p>
              <div class="pair">
                <button type="button" class="go" (click)="shareJoin()" [disabled]="busy()">{{ joinLabel() }}</button>
                <button type="button" class="quiet" (click)="newCode()" [disabled]="busy()">New code</button>
                <button type="button" class="quiet" (click)="killCode()" [disabled]="busy()">Turn off</button>
              </div>
            } @else {
              <p class="hint">
                Make a code and anyone can let themselves in, instead of you typing
                every number.
              </p>
              <button type="button" class="go" (click)="newCode()" [disabled]="busy()">Make an invite code</button>
            }
          </fieldset>

          <fieldset class="fairplay">
            <legend>House style</legend>

            <div class="switch" role="radiogroup" aria-label="House style">
              <button type="button" role="radio" [attr.aria-checked]="style() === 'workplace'"
                      [class.on]="style() === 'workplace'" (click)="preset('workplace')"
                      [disabled]="busy()">Workplace</button>
              <button type="button" role="radio" [attr.aria-checked]="style() === 'mates'"
                      [class.on]="style() === 'mates'" (click)="preset('mates')"
                      [disabled]="busy()">Mates</button>
            </div>

            <p class="hint">
              @if (style() === 'workplace') {
                Twice a week against the same person, and nobody takes more than
                40% of the month's fines.
              } @else {
                Six a week against the same person, and no share limit.
              }
              Reporting and disputes are not negotiable and stay on either way.
            </p>
          </fieldset>

          <label class="check" for="discreet">
            <input id="discreet" name="discreet" type="checkbox"
                   [(ngModel)]="discreetPush" [disabled]="busy()" />
            <span>Discreet notifications</span>
          </label>
          <p class="hint">
            Notifications name this team and nothing else - no issuer, no fine, no amount.
            For a team whose business has no place on a work lock screen.
          </p>

          @if (meeting(); as m) {
            <app-rsvp
              [roll]="roll()"
              [mine]="myAnswer()"
              [canMark]="isAdmin()"
              [busy]="busy()"
              (answered)="answer($event)"
              (marked)="mark($event)"
            />
          }

          <fieldset class="fairplay">
            <legend>End the season</legend>
            <p class="hint">
              Works out Most Wanted, The Sheriff and the Clean Sheet over the period
              and keeps them. The numbers are frozen at that moment, so voiding a
              fine later does not rewrite who won.
            </p>
            <label for="seasonlabel">What to call it</label>
            <input id="seasonlabel" name="seasonlabel" [(ngModel)]="seasonLabel"
                   placeholder="2026" [disabled]="busy()" />
            <button type="button" class="go" (click)="endSeason()"
                    [disabled]="busy() || !seasonLabel.trim()">Close the season</button>
          </fieldset>

          <fieldset class="fairplay">
            <legend>What moderators did</legend>
            @if (audit().length === 0) {
              <p class="hint">Nothing yet. Voids and restores are recorded here for the team.</p>
            } @else {
              <ul class="auditlist">
                @for (a of audit(); track a.at) {
                  <li>
                    <span class="who">{{ a.actor }}</span>
                    <span class="what">{{ a.action }} a {{ a.targetKind }}</span>
                    <span class="why">{{ a.reason }}</span>
                  </li>
                }
              </ul>
            }
          </fieldset>

          <fieldset class="danger">
            <legend>Close this team</legend>
            @if (blockers().length > 0) {
              <p class="hint">
                {{ blockers().join(', ') }} {{ blockers().length === 1 ? 'is' : 'are' }} still
                active. Pause everyone else before you can close it.
              </p>
            } @else {
              <p class="hint">
                The fines, the ledger and who paid what are kept. The team stops
                appearing for everyone and nobody can be fined on it again. There is
                no undo in the app.
              </p>
              <label for="confirmname">Type <strong>{{ team()?.name }}</strong> to confirm</label>
              <input id="confirmname" name="confirmname" [(ngModel)]="closeTyped"
                     [disabled]="busy()" autocomplete="off" autocapitalize="off"
                     autocorrect="off" spellcheck="false"
                     [attr.aria-describedby]="'closewhy'" />
              <p class="hint" id="closewhy" role="status">{{ closeWhy() }}</p>
              <button type="button" class="wreck" (click)="close()"
                      [disabled]="busy() || !closeReady()">
                Close this team for good
              </button>
            }
          </fieldset>

          <a class="link-row" routerLink="/themes">
            <span>Team theme, season and sounds</span><span aria-hidden="true">&rarr;</span>
          </a>

          <button class="save" type="button" (click)="save()" [disabled]="busy()">
            {{ busy() ? 'Saving...' : 'Save settings' }}
          </button>
        </section>
      }

      @if (message()) { <p class="ok" role="status">{{ message() }}</p> }
      @if (error()) { <p class="note" role="alert">{{ error() }}</p> }
    </main>
  `,
  styles: `
    .back { color: var(--mut); text-decoration: none; font-size: 15px; }
    .fairplay { border: 1.5px solid var(--line); padding: 12px; display: flex;
      flex-direction: column; gap: 10px; }
    .fairplay legend { font: 700 15px var(--font-display); padding: 0 6px; }
    /* The two shapes every control on this screen comes in. A bare <button>
       inherits nothing and lands as the browser's own grey box. */
    .go { min-height: 48px; padding: 0 18px; cursor: pointer; background: var(--acc);
      color: var(--on); border: 0; font: 700 15px/1 var(--font-display);
      letter-spacing: 0.06em; }
    .go:disabled { background: var(--line); color: var(--mut); cursor: default; }
    .quiet { min-height: 48px; padding: 0 14px; cursor: pointer; background: none;
      color: var(--ink); border: 1.5px solid var(--line);
      font: 700 15px/1 var(--font-display); letter-spacing: 0.06em; }
    .quiet:disabled { color: var(--mut); border-color: var(--line); cursor: default; }
    .go:focus-visible, .quiet:focus-visible { outline: 3px solid var(--hot); outline-offset: 2px; }
    .auditlist { list-style: none; margin: 0; padding: 0; display: flex;
      flex-direction: column; gap: 8px; max-height: 240px; overflow-y: auto; }
    .auditlist li { display: flex; flex-direction: column; gap: 2px;
      padding-bottom: 8px; border-bottom: 1px solid var(--line); }
    .auditlist .who { font-weight: 600; }
    .auditlist .what { font-size: 13px; color: var(--mut); text-transform: capitalize; }
    .auditlist .why { font-size: 14px; overflow-wrap: anywhere; }
    .danger { border: 1.5px solid var(--hot); padding: 12px; display: flex;
      flex-direction: column; gap: 10px; }
    .danger legend { font: 700 15px var(--font-display); padding: 0 6px; color: var(--hot); }
    .wreck { min-height: 48px; padding: 0 18px; cursor: pointer; background: var(--hot);
      color: #fff; border: 0; font: 700 15px var(--font-display); }
    .wreck:disabled { background: var(--line); color: var(--mut); cursor: default; }
    .joincode { margin: 0; font: 700 clamp(26px,9vw,36px)/1 var(--font-display);
      letter-spacing: 0.22em; }
    .switch { display: flex; border: 1.5px solid var(--line); }
    .switch button { flex: 1; min-height: 46px; cursor: pointer; border: 0; background: none;
      color: var(--mut); font: 700 15px var(--font-display); letter-spacing: 0.04em; }
    .switch button.on { background: var(--acc); color: var(--on); }
    .switch button:focus-visible { outline: 3px solid var(--hot); outline-offset: -3px; }
    .fairplay .hint { margin: 0; font-size: 13px; line-height: 1.45; color: var(--mut); }
    .check { display: flex; align-items: center; gap: 0.55rem; cursor: pointer; }
    .check input { width: 1.1rem; height: 1.1rem; accent-color: var(--acc); }
    .back:hover { color: var(--ink); }
    h1 { margin: 0; font: 700 var(--h-screen)/1.05 var(--font-display); letter-spacing: -0.01em; }
    h2 { margin: 0 0 10px; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    section { display: flex; flex-direction: column; gap: 8px; }
    label { font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    input, select { padding: 13px 14px; background: var(--bg); color: var(--ink);
      border: 2px solid var(--line); font-size: clamp(15px, 4.2vw, 17px); max-width: 100%; }
    .add { display: flex; flex-direction: column; gap: 10px; }
    .add > input { min-height: 48px; padding: 0 12px; border: 1.5px solid var(--line);
      background: none; font: 600 16px var(--font-body); }
    .add button { min-height: 48px; padding: 0 18px; cursor: pointer; background: var(--acc);
      color: var(--on); border: 0; align-self: flex-start;
      font: 600 17px var(--font-display); }
    .people { list-style: none; margin: 0; padding: 0; display: flex;
      flex-direction: column; gap: 2px; }
    .people li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 8px 12px; padding: 12px 14px; border: 1px solid var(--line); }
    .people li.off { opacity: 0.5; }
    .who { display: flex; flex-direction: column; }
    .name { font-size: 16px; font-weight: 600; }
    .phone { font-size: 13px; color: var(--mut); font-variant-numeric: tabular-nums; }
    .role { font-size: 13px; color: var(--mut); text-transform: uppercase;
      font-family: var(--font-display); letter-spacing: 0.08em; }
    .controls { display: flex; gap: 6px; flex-wrap: wrap; }
    .controls select { padding: 8px 10px; font-size: 14px; }
    .controls button { padding: 8px 12px; cursor: pointer; background: transparent;
      border: 2px solid var(--line); color: var(--ink);
      font: 700 12px/1 var(--font-display); letter-spacing: 0.08em; text-transform: uppercase; }
    .save { margin-top: 8px; padding: 15px; border: none; cursor: pointer;
      background: var(--acc); color: var(--on);
      font: 700 15px/1 var(--font-display); letter-spacing: 0.08em; text-transform: uppercase; }
    .hint { margin: 0; font-size: 14px; color: var(--mut); }
    .link-row { display: flex; align-items: center; justify-content: space-between;
      min-height: 48px; padding: 0 14px; border: 1.5px solid var(--line);
      text-decoration: none; color: inherit; font-size: 15px; font-weight: 600; }
    .link-row:hover { border-color: var(--ink); }
    .meeting { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 8px 12px; padding: 12px 14px; border: 1.5px solid var(--line); margin-bottom: 6px; }
    .mline { margin: 0; font-size: 16px; font-weight: 600; }
    .ft { display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
      padding: 8px 10px; border: 1px solid var(--line); }
    .ftname { flex: 1 1 8ch; min-width: 0; font-size: 15px; font-weight: 600; }
    .ft input, .ft select { width: 7em; min-height: 44px; padding: 0 10px; background: none;
      color: var(--ink); border: 1.5px solid var(--line); font: 600 15px var(--font-body); }
    .ft input[name^='ncr'] { flex: 1 1 10ch; width: auto; }
    .ft button { min-height: 44px; padding: 0 12px; cursor: pointer; background: none;
      border: 1.5px solid var(--line); color: var(--ink); font: 600 13px var(--font-display); }
    textarea { padding: 12px; background: none; color: var(--ink); border: 1.5px solid var(--line);
      font: 400 15px var(--font-body); resize: vertical; }
    .quiet { margin: 0; color: var(--mut); font-size: 15px; }
    .ok { margin: 0; padding: 12px 14px; border-left: 3px solid var(--acc); font-size: 15px; }
    .note { animation: shake 240ms ease-in-out; margin: 0; padding: 12px 14px;
      border-left: 3px solid var(--hot); font-size: 15px; }
  `,
})
export class TeamScreen {
  private readonly teams = inject(TeamService);
  private readonly sound = inject(SoundService);
  private readonly sharer = inject(ShareService);
  private readonly supabase = inject(SupabaseService);
  private readonly fines = inject(FinesService);
  private readonly router = inject(Router);

  readonly themes = THEMES;
  readonly team = signal<Team | null>(null);
  readonly members = signal<Row[]>([]);
  readonly isAdmin = signal(false);
  readonly themeChoice = signal<Theme>('zebra');
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly message = signal<string | null>(null);

  readonly meeting = signal<Meeting | null>(null);
  readonly shareLabel = signal('Invite by WhatsApp');
  when = '';
  place = '';
  repeat = '';
  readonly fineTypes = signal<FineType[]>([]);
  readonly commons = signal<CommonFine[]>([]);
  bankName = ''; accountName = ''; accountNumber = ''; branchCode = ''; refPrefix = '';
  rulebook = '';
  newCommonType = '';
  newCommonReason = '';
  draftAmount: Record<string, number> = {};
  draftMin: Record<string, number> = {};
  draftMax: Record<string, number> = {};
  newName = '';
  readonly newDial = signal(DEFAULT_COUNTRY.code);
  readonly newPhone = signal('');
  teamName = '';
  payLink = '';
  payShap = '';
  closeTyped = '';
  seasonLabel = '';
  windowHours = 48;
  discreetPush = false;
  weeklyLimit: number | null = 2;
  sharePercent: number | null = 40;

  constructor() {
    void this.load();
  }

  protected readonly joinLabel = signal('Share the link');
  protected readonly roll = signal<RollRow[]>([]);
  protected readonly blockers = signal<string[]>([]);
  protected readonly audit = signal<AuditRow[]>([]);

  protected async endSeason(): Promise<void> {
    await this.run(async () => {
      const n = await this.teams.closeSeason(this.seasonLabel.trim());
      this.seasonLabel = '';
      this.message.set(`${n} awards decided. They are on Home.`);
    });
  }

  protected closeReady(): boolean {
    const name = this.team()?.name ?? '';
    return name.length > 0 && this.closeTyped.trim() === name;
  }

  /**
   * Why the button is dead. A confirmation that refuses silently is worse than
   * no confirmation: the person is left wondering whether they typed it wrong
   * or whether the app is broken. The capitals case is called out on its own
   * because a phone keyboard capitalises the first letter for you.
   */
  protected closeWhy(): string {
    const name = this.team()?.name ?? '';
    const typed = this.closeTyped.trim();
    if (!typed) return `Type ${name} above to turn the button on.`;
    if (typed === name) return 'That matches. The button is live.';
    if (typed.toLowerCase() === name.toLowerCase()) {
      return 'Almost — the capitals have to match too.';
    }
    return `That is not the name yet. The team is called ${name}.`;
  }

  protected async close(): Promise<void> {
    await this.run(async () => {
      await this.teams.closeTeam(this.closeTyped.trim());
      await this.router.navigate(['/home']);
    });
  }
  protected readonly myAnswer = signal<RsvpAnswer | null>(null);

  private async loadRoll(): Promise<void> {
    const m = this.meeting();
    if (!m) return;
    const rows = await this.teams.meetingRoll(m.id);
    this.roll.set(rows);
    const me = await this.supabase.currentMember();
    this.myAnswer.set(rows.find((r) => r.member_id === me?.id)?.answer ?? null);
  }

  protected async answer(a: RsvpAnswer): Promise<void> {
    const m = this.meeting();
    if (!m) return;
    await this.run(async () => {
      await this.teams.setRsvp(m.id, a);
      this.myAnswer.set(a);
      await this.loadRoll();
    });
  }

  protected async mark(e: { memberId: string; attended: boolean }): Promise<void> {
    const m = this.meeting();
    if (!m) return;
    await this.run(async () => {
      await this.teams.markAttendance(m.id, e.memberId, e.attended);
      await this.loadRoll();
    });
  }

  protected payLinkProblem(): string | null {
    return payLinkError(this.payLink);
  }

  protected joinLink(): string {
    return `${location.origin}/join/${this.team()?.join_code ?? ''}`;
  }

  protected async newCode(): Promise<void> {
    await this.run(async () => {
      await this.teams.rotateJoinCode();
      this.team.set(await this.teams.team());
      this.message.set('Code ready. Share the link.');
    });
  }

  protected async killCode(): Promise<void> {
    await this.run(async () => {
      await this.teams.revokeJoinCode();
      this.team.set(await this.teams.team());
      this.message.set('That code will not work any more.');
    });
  }

  protected async shareJoin(): Promise<void> {
    const how = await this.sharer.share(
      `Join ${this.team()?.name ?? 'our team'} on Oops: ${this.joinLink()}`,
    );
    this.joinLabel.set(shareLabelFor(how, 'Share the link'));
    if (how === 'copied') setTimeout(() => this.joinLabel.set('Share the link'), 2500);
  }

  protected style(): HouseStyle {
    return houseStyleOf({ weekly: this.weeklyLimit, share: this.sharePercent });
  }

  /**
   * Saves on tap, like every other control on this screen. Staging the change
   * for a Save button further down the page looked like it had worked and then
   * reverted on the next load.
   */
  protected async preset(kind: HouseStyle): Promise<void> {
    const before = { weekly: this.weeklyLimit, share: this.sharePercent };
    const next = presetFor(kind);
    this.weeklyLimit = next.weekly;
    this.sharePercent = next.share;

    try {
      await this.teams.setFairPlay(next.weekly, next.share);
      this.team.set(await this.teams.team());
      this.sound.tap();
    } catch (e) {
      this.weeklyLimit = before.weekly;
      this.sharePercent = before.share;
      this.error.set(this.msg(e));
      this.sound.nope();
    }
  }

  private asLimit(value: number | null): number | null {
    const n = Number(value);
    return value === null || Number.isNaN(n) || n < 1 ? null : n;
  }

  private fillSettings(team: Team | null): void {
    if (!team) return;
    this.teamName = team.name;
    this.rulebook = team.rulebook ?? '';
    this.windowHours = team.second_window_hours;
    this.discreetPush = team.discreet_push ?? false;
    this.weeklyLimit = team.per_target_weekly_limit;
    this.sharePercent = team.max_share_percent;
    this.themeChoice.set(team.theme);
    this.fillBanking(team);
  }

  private fillBanking(team: Team): void {
    this.bankName = team.bank_name ?? '';
    this.accountName = team.account_name ?? '';
    this.accountNumber = team.account_number ?? '';
    this.branchCode = team.branch_code ?? '';
    this.refPrefix = team.pay_reference_prefix ?? '';
    this.payLink = team.pay_link ?? '';
    this.payShap = team.payshap_proxy ?? '';
  }

  private async load(): Promise<void> {
    try {
      const [team, members, me, meeting] = await Promise.all([
        this.teams.team(),
        this.teams.allMembers(),
        this.supabase.currentMember(),
        this.teams.nextMeeting(),
      ]);
      this.meeting.set(meeting);
      const [types, commons] = await Promise.all([this.fines.fineTypes(), this.fines.commonFines()]);
      this.fineTypes.set(types);
      this.commons.set(commons);
      const [firstType] = types;
      if (firstType) this.newCommonType = firstType.id;
      this.team.set(team);
      this.members.set(members);
      this.isAdmin.set(me?.role === 'admin');
      this.fillSettings(team);
      await this.loadRoll();
      this.blockers.set(await this.teams.closeBlockers());
      this.audit.set(await this.teams.audit());
    } catch (e) {
      this.error.set(this.msg(e));
    } finally {
      this.loading.set(false);
    }
  }

  async saveBank(): Promise<void> {
    await this.run(async () => {
      await this.teams.setBankDetails({
        bankName: this.bankName, accountName: this.accountName,
        accountNumber: this.accountNumber, branchCode: this.branchCode,
        referencePrefix: this.refPrefix,
      });
      await this.teams.setPayLink(this.payLink.trim(), this.payShap.trim());
      this.team.set(await this.teams.team());
      this.message.set('Banking saved.');
    });
  }

  async saveRulebook(): Promise<void> {
    await this.run(async () => {
      await this.teams.setRulebook(this.rulebook);
      this.message.set('Rulebook saved.');
    });
  }

  async saveAmount(t: FineType): Promise<void> {
    const rands = this.draftAmount[t.id];
    await this.run(async () => {
      await this.fines.setFineTypeAmounts(t.id, Math.round((rands ?? 0) * 100), null, null);
      this.fineTypes.set(await this.fines.fineTypes());
      this.message.set(`${t.name} updated.`);
    });
  }

  async saveRange(t: FineType): Promise<void> {
    const lo = this.draftMin[t.id] ?? (t.min_cents ?? 0) / 100;
    const hi = this.draftMax[t.id] ?? (t.max_cents ?? 0) / 100;
    await this.run(async () => {
      await this.fines.setFineTypeAmounts(t.id, null, Math.round(lo * 100), Math.round(hi * 100));
      this.fineTypes.set(await this.fines.fineTypes());
      this.message.set(`${t.name} range updated.`);
    });
  }

  async addCommon(): Promise<void> {
    await this.run(async () => {
      await this.fines.upsertCommonFine(null, this.newCommonType, this.newCommonReason);
      this.newCommonReason = '';
      this.commons.set(await this.fines.commonFines());
      this.message.set('Added.');
    });
  }

  async dropCommon(id: string): Promise<void> {
    await this.run(async () => {
      await this.fines.deleteCommonFine(id);
      this.commons.set(await this.fines.commonFines());
      this.message.set('Removed.');
    });
  }

  async invite(): Promise<void> {
    const how = await this.sharer.share(this.sharer.inviteText(this.team()?.name));
    this.shareLabel.set(shareLabelFor(how, 'Invite by WhatsApp'));
    if (how === 'copied') setTimeout(() => this.shareLabel.set('Invite by WhatsApp'), 2500);
  }

  whenText(m: Meeting): string {
    return new Date(m.starts_at).toLocaleString('en-ZA', {
      weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
    });
  }

  async schedule(): Promise<void> {
    await this.run(async () => {
      // datetime-local has no zone; the Date constructor reads it as local time,
      // which is what someone typing 15:30 means.
      await this.teams.scheduleMeeting(
        new Date(this.when).toISOString(),
        this.place,
        this.repeat,
      );
      this.when = '';
      this.place = '';
      this.repeat = '';
      this.meeting.set(await this.teams.nextMeeting());
      this.message.set('Meeting scheduled.');
      this.sound.issued();
    });
  }

  async markDone(m: Meeting): Promise<void> {
    await this.run(async () => {
      await this.teams.completeMeeting(m.id);
      this.meeting.set(await this.teams.nextMeeting());
      this.message.set('Meeting closed.');
    });
  }

  async callOff(m: Meeting): Promise<void> {
    await this.run(async () => {
      await this.teams.cancelMeeting(m.id);
      this.meeting.set(await this.teams.nextMeeting());
      this.message.set('Meeting called off.');
    });
  }

  /** Applied immediately so the choice can be seen before it is saved. */
  previewTheme(theme: Theme): void {
    this.themeChoice.set(theme);
    this.teams.applyTheme(theme);
    this.sound.tap();
  }

  phoneOk(): boolean {
    return isValidPhone(this.newDial(), this.newPhone());
  }

  async add(): Promise<void> {
    await this.run(async () => {
      await this.teams.addMember(this.newName, toE164(this.newDial(), this.newPhone()));
      this.newName = '';
      this.newPhone.set('');
      this.members.set(await this.teams.allMembers());
      this.message.set('Added.');
      this.sound.issued();
    });
  }

  async changeRole(m: Row, role: 'member' | 'treasurer' | 'admin'): Promise<void> {
    await this.run(async () => {
      await this.teams.setRole(m.id, role);
      this.members.set(await this.teams.allMembers());
      this.message.set(`${m.display_name} is now ${role}.`);
    });
  }

  async toggleActive(m: Row): Promise<void> {
    await this.run(async () => {
      await this.teams.setActive(m.id, !m.active);
      this.members.set(await this.teams.allMembers());
      this.message.set(m.active ? `${m.display_name} paused.` : `${m.display_name} restored.`);
    });
  }

  async save(): Promise<void> {
    await this.run(async () => {
      await this.teams.updateTeam({
        name: this.teamName,
        theme: this.themeChoice(),
        windowHours: Number(this.windowHours),
      });
      await this.teams.setDiscreetPush(this.discreetPush);
      await this.teams.setFairPlay(this.asLimit(this.weeklyLimit), this.asLimit(this.sharePercent));
      this.team.set(await this.teams.team());
      this.message.set('Saved.');
      this.sound.seconded();
    });
  }

  private async run(work: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.message.set(null);
    try {
      await work();
    } catch (e) {
      this.error.set(this.msg(e));
      this.sound.nope();
      // The database is the authority, so pull back whatever it actually holds.
      try {
        this.members.set(await this.teams.allMembers());
      } catch {
        /* leave the stale list rather than blanking the screen */
      }
    } finally {
      this.busy.set(false);
    }
  }

  private msg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e).message);
    return 'Something went wrong.';
  }
}
