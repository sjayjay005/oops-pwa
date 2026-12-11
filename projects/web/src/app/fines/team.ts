import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Member } from '../core/fines.service';
import { SoundService } from '../core/sound.service';
import { Meeting, THEMES, Team, TeamService, Theme } from '../core/team.service';
import { SupabaseService } from '../core/supabase.service';
import { PhoneField } from '../core/phone-field';
import { DEFAULT_COUNTRY, isValidPhone, toE164 } from '../core/phone';

type Row = Member & { active: boolean; paused: boolean; phone: string };

/** Running the team: who's on it, what it's called, how long seconds have. */
@Component({
  selector: 'app-team',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, PhoneField],
  template: `
    <main class="screen">
      <a class="back" routerLink="/home">&larr; Feed</a>
      <h1>{{ team()?.name ?? 'Team' }}</h1>

      @if (loading()) {
        <p class="quiet">Loading...</p>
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

        <section>
          <h2>Settings</h2>
          <label for="tname">Team name</label>
          <input id="tname" name="tname" [(ngModel)]="teamName" [disabled]="busy()" />

          <label for="win">Seconding window, in hours</label>
          <input id="win" name="win" type="number" min="1" max="336"
                 [(ngModel)]="windowHours" [disabled]="busy()" />
          <p class="hint">Unseconded fines are buried once this runs out.</p>

          <a class="link-row" routerLink="/themes">
            <span>Team theme, season and sounds</span><span aria-hidden="true">&rarr;</span>
          </a>

          <button class="save" type="button" (click)="save()" [disabled]="busy()">
            {{ busy() ? 'Saving...' : 'Save settings' }}
          </button>
        </section>
      }

      @if (message()) { <p class="ok">{{ message() }}</p> }
      @if (error()) { <p class="note" role="alert">{{ error() }}</p> }
    </main>
  `,
  styles: `
    .back { color: var(--mut); text-decoration: none; font-size: 15px; }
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
    .quiet { margin: 0; color: var(--mut); font-size: 15px; }
    .ok { margin: 0; padding: 12px 14px; border-left: 3px solid var(--acc); font-size: 15px; }
    .note { animation: shake 240ms ease-in-out; margin: 0; padding: 12px 14px;
      border-left: 3px solid var(--hot); font-size: 15px; }
  `,
})
export class TeamScreen {
  private readonly teams = inject(TeamService);
  private readonly sound = inject(SoundService);
  private readonly supabase = inject(SupabaseService);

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
  when = '';
  place = '';
  repeat = '';
  newName = '';
  readonly newDial = signal(DEFAULT_COUNTRY.code);
  readonly newPhone = signal('');
  teamName = '';
  windowHours = 48;

  constructor() {
    void this.load();
  }

  private async load() {
    try {
      const [team, members, me, meeting] = await Promise.all([
        this.teams.team(),
        this.teams.allMembers(),
        this.supabase.currentMember(),
        this.teams.nextMeeting(),
      ]);
      this.meeting.set(meeting);
      this.team.set(team);
      this.members.set(members);
      this.isAdmin.set(me?.role === 'admin');
      if (team) {
        this.teamName = team.name;
        this.windowHours = team.second_window_hours;
        this.themeChoice.set(team.theme);
      }
    } catch (e) {
      this.error.set(this.msg(e));
    } finally {
      this.loading.set(false);
    }
  }

  whenText(m: Meeting) {
    return new Date(m.starts_at).toLocaleString('en-ZA', {
      weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
    });
  }

  async schedule() {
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

  async markDone(m: Meeting) {
    await this.run(async () => {
      await this.teams.completeMeeting(m.id);
      this.meeting.set(await this.teams.nextMeeting());
      this.message.set('Meeting closed.');
    });
  }

  async callOff(m: Meeting) {
    await this.run(async () => {
      await this.teams.cancelMeeting(m.id);
      this.meeting.set(await this.teams.nextMeeting());
      this.message.set('Meeting called off.');
    });
  }

  /** Applied immediately so the choice can be seen before it is saved. */
  previewTheme(theme: Theme) {
    this.themeChoice.set(theme);
    this.teams.applyTheme(theme);
    this.sound.tap();
  }

  phoneOk() {
    return isValidPhone(this.newDial(), this.newPhone());
  }

  async add() {
    await this.run(async () => {
      await this.teams.addMember(this.newName, toE164(this.newDial(), this.newPhone()));
      this.newName = '';
      this.newPhone.set('');
      this.members.set(await this.teams.allMembers());
      this.message.set('Added.');
      this.sound.issued();
    });
  }

  async changeRole(m: Row, role: 'member' | 'treasurer' | 'admin') {
    await this.run(async () => {
      await this.teams.setRole(m.id, role);
      this.members.set(await this.teams.allMembers());
      this.message.set(`${m.display_name} is now ${role}.`);
    });
  }

  async toggleActive(m: Row) {
    await this.run(async () => {
      await this.teams.setActive(m.id, !m.active);
      this.members.set(await this.teams.allMembers());
      this.message.set(m.active ? `${m.display_name} paused.` : `${m.display_name} restored.`);
    });
  }

  async save() {
    await this.run(async () => {
      await this.teams.updateTeam({
        name: this.teamName,
        theme: this.themeChoice(),
        windowHours: Number(this.windowHours),
      });
      this.team.set(await this.teams.team());
      this.message.set('Saved.');
      this.sound.seconded();
    });
  }

  private async run(work: () => Promise<void>) {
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
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
    return 'Something went wrong.';
  }
}
