import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SoundService } from '../core/sound.service';
import { SupabaseService } from '../core/supabase.service';
import {
  Season, THEMES, Team, TeamService, Theme, effectiveSeason,
} from '../core/team.service';

/** The six animals and their notes, from docs/design/Themes.dc.html. */
const ANIMALS: { key: Theme; name: string; note: string; a: string; b: string }[] = [
  { key: 'zebra', name: 'Zebra', note: 'Black and white', a: '#FFFFFF', b: '#000000' },
  { key: 'lion', name: 'Lion', note: 'Gold on dusk', a: '#F0B429', b: '#17120A' },
  { key: 'leopard', name: 'Leopard', note: 'Amber rosettes', a: '#F28C38', b: '#15110C' },
  { key: 'elephant', name: 'Elephant', note: 'Slate grey', a: '#9DB7CE', b: '#101417' },
  { key: 'rhino', name: 'Rhino', note: 'Dusty sage', a: '#B9C78F', b: '#121411' },
  { key: 'buffalo', name: 'Buffalo', note: 'Burnt rust', a: '#E07A4F', b: '#160F0D' },
];

/** Team theme: animal, season, sound, dark mode. */
@Component({
  selector: 'app-themes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <main class="screen">
      <a class="back" routerLink="/team">&larr; Team settings</a>
      <h1>Team theme</h1>
      <p class="sub">
        {{ isAdmin() ? 'You set this for the whole team.' : 'The admin sets this for the whole team.' }}
      </p>

      @if (loading()) {
        <p class="quiet">Loading...</p>
      } @else {
        <!-- A live sample, so a choice can be seen before it is kept. -->
        <section class="preview">
          <div class="ticket">
            <div class="stub"><span class="amt">R35</span></div>
            <div class="body">
              <p class="line">{{ season()?.tag ?? 'No season' }}</p>
              <p class="sub2">{{ season()?.note ?? 'The plain animal theme.' }}</p>
            </div>
          </div>
        </section>

        <section>
          <h2>Animal</h2>
          <div class="grid">
            @for (a of animals; track a.key) {
              <button type="button" class="swatch" [class.on]="team()?.theme === a.key"
                      [disabled]="!isAdmin() || busy()" (click)="pickAnimal(a.key)">
                <span class="chips" aria-hidden="true">
                  <span [style.background]="a.b"></span><span [style.background]="a.a"></span>
                </span>
                <span class="name">{{ a.name }}</span>
                <span class="note">{{ a.note }}</span>
              </button>
            }
          </div>
        </section>

        <section>
          <h2>Season</h2>
          <div class="grid">
            <button type="button" class="swatch" [class.on]="!team()?.season_key"
                    [disabled]="!isAdmin() || busy()" (click)="pickSeason(null)">
              <span class="name">None</span>
              <span class="note">The plain animal theme</span>
            </button>
            @for (s of seasons(); track s.key) {
              <button type="button" class="swatch" [class.on]="team()?.season_key === s.key"
                      [disabled]="!isAdmin() || busy()" (click)="pickSeason(s.key)">
                <span class="chips" aria-hidden="true"><span [style.background]="s.accent"></span></span>
                <span class="name">{{ s.name }}</span>
                <span class="note">{{ s.tag }}</span>
              </button>
            }
          </div>

          <div class="toggle">
            <div>
              <p class="line">Switch by date</p>
              <p class="sub2">
                {{ team()?.season_auto
                  ? 'On. A season turns itself on during its dates.'
                  : 'Off. Only the season picked above is used.' }}
              </p>
            </div>
            <button type="button" [disabled]="!isAdmin() || busy()" (click)="toggleAuto()">
              {{ team()?.season_auto ? 'On' : 'Off' }}
            </button>
          </div>
          @if (team()?.season_auto && season() && season()!.key !== team()?.season_key) {
            <p class="hint">
              {{ season()!.name }} is in force today, ahead of the season picked above.
            </p>
          }
        </section>

        <section>
          <h2>Sound effects</h2>
          <div class="toggle">
            <div>
              <p class="line">{{ team()?.sound_on ? 'On for the team' : 'Off for the team' }}</p>
              <p class="sub2">Each member can still mute their own device.</p>
            </div>
            <button type="button" [disabled]="!isAdmin() || busy()" (click)="toggleSound()">
              {{ team()?.sound_on ? 'On' : 'Off' }}
            </button>
          </div>
        </section>

        <section>
          <h2>Dark mode</h2>
          <div class="toggle">
            <div>
              <p class="line">{{ mode() === 'dark' ? 'On' : 'Off' }}</p>
              <p class="sub2">Each member chooses this for themselves.</p>
            </div>
            <button type="button" (click)="toggleMode()">{{ mode() === 'dark' ? 'On' : 'Off' }}</button>
          </div>
        </section>
      }

      @if (error()) { <p class="note" role="alert">{{ error() }}</p> }
    </main>
  `,
  styles: `
    .back { color: var(--mut); text-decoration: none; font-size: 15px; }
    h1 { margin: 0; font: 700 var(--h-screen)/1.05 var(--font-display); letter-spacing: -0.01em; }
    h2 { margin: 0 0 8px; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    section { display: flex; flex-direction: column; gap: 8px; }
    .sub { margin: 0; font-size: 15px; color: var(--mut); }
    .sub2 { margin: 2px 0 0; font-size: 13px; color: var(--mut); }
    .line { margin: 0; font-size: 15px; font-weight: 600; }
    .quiet { margin: 0; color: var(--mut); }
    .hint { margin: 0; font-size: 13px; color: var(--mut); }

    .preview .ticket { display: flex; border: 1.5px solid var(--line); }
    .stub { flex: none; width: 84px; display: grid; place-items: center; padding: 12px 6px;
      background: var(--acc); color: var(--on); border-right: 2px dashed var(--bg); }
    .amt { font: 700 22px/1 var(--font-display); }
    .body { padding: 12px 14px; }

    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 6px; }
    .swatch { display: flex; flex-direction: column; align-items: flex-start; gap: 3px;
      min-height: 72px; padding: 10px 12px; cursor: pointer; text-align: left;
      background: none; border: 1.5px solid var(--line); color: var(--ink); }
    .swatch:disabled { cursor: default; opacity: 0.6; }
    .swatch.on { border-color: var(--acc); border-width: 2.5px; }
    .chips { display: flex; gap: 3px; }
    .chips span { width: 16px; height: 16px; border: 1px solid var(--line); }
    .name { font: 600 16px var(--font-display); }
    .note { font-size: 12px; color: var(--mut); }

    .toggle { display: flex; align-items: center; justify-content: space-between; gap: 12px;
      min-height: 56px; padding: 10px 14px; border: 1.5px solid var(--line); }
    .toggle button { flex: none; min-height: 44px; min-width: 64px; padding: 0 16px;
      cursor: pointer; background: var(--acc); color: var(--on); border: 0;
      font: 600 15px var(--font-display); }
    .toggle button:disabled { opacity: 0.5; cursor: default; }
    .note { animation: shake 240ms ease-in-out; margin: 0; padding: 12px 14px;
      border-left: 3px solid var(--hot); font-size: 15px; }
  `,
})
export class Themes {
  private readonly teams = inject(TeamService);
  private readonly supabase = inject(SupabaseService);
  private readonly sound = inject(SoundService);

  readonly animals = ANIMALS;
  readonly team = signal<Team | null>(null);
  readonly seasons = signal<Season[]>([]);
  readonly isAdmin = signal(false);
  readonly mode = signal<'dark' | 'light'>('dark');
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    this.mode.set(this.teams.mode());
    void this.load();
  }

  private async load() {
    try {
      const [team, seasons, me] = await Promise.all([
        this.teams.team(),
        this.teams.seasons(),
        this.supabase.currentMember(),
      ]);
      this.team.set(team);
      this.seasons.set(seasons);
      this.isAdmin.set(me?.role === 'admin');
    } catch (e) {
      this.error.set(this.msg(e));
    } finally {
      this.loading.set(false);
    }
  }

  /** What is actually in force, which on auto may not be the admin's pick. */
  season(): Season | null {
    return effectiveSeason(this.team(), this.seasons());
  }

  async pickAnimal(theme: Theme) {
    await this.save({ theme }, () => this.teams.applyTheme(theme));
  }

  async pickSeason(key: string | null) {
    await this.save(
      key === null ? { clearSeason: true } : { seasonKey: key },
      () => this.teams.applySeason(this.season()),
    );
  }

  async toggleAuto() {
    await this.save({ seasonAuto: !this.team()?.season_auto });
  }

  async toggleSound() {
    await this.save({ soundOn: !this.team()?.sound_on });
  }

  /** Each member's own, so it never touches the team row. */
  toggleMode() {
    const next = this.mode() === 'dark' ? 'light' : 'dark';
    this.mode.set(next);
    this.teams.applyMode(next);
    this.sound.tap();
  }

  private async save(patch: Parameters<TeamService['setLook']>[0], after?: () => void) {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.teams.setLook(patch);
      // Re-read rather than patch: the database is what the rest of the team sees.
      this.team.set(await this.teams.team());
      this.teams.applySeason(this.season());
      after?.();
      this.sound.tap();
    } catch (e) {
      this.error.set(this.msg(e));
      this.sound.nope();
    } finally {
      this.busy.set(false);
    }
  }

  private msg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
    return 'Something went wrong.';
  }
}
