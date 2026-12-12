import { Loader } from '../core/loader/loader';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { SoundService } from '../core/sound.service';
import { FinesService } from '../core/fines.service';
import { BackgroundPicker } from './background-picker/background-picker';
import { FINE_SOUNDS, FineSound } from '../core/sound.service';
import { SupabaseService } from '../core/supabase.service';
import {
  Photo, Season, Team, TeamService, Theme, effectiveSeason,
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
  imports: [RouterLink, FormsModule, BackgroundPicker, Loader],
  template: `
    <main class="screen">
      <a class="back" routerLink="/team">&larr; Team settings</a>
      <h1>Team theme</h1>
      <p class="sub">
        {{ isAdmin() ? 'You set this for the whole team.' : 'The admin sets this for the whole team.' }}
      </p>

      @if (loading()) {
        <app-loader />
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
              <button type="button" class="swatch" [class.on]="team()?.theme === a.key" [attr.aria-pressed]="team()?.theme === a.key"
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
            <button type="button" class="swatch" [class.on]="!team()?.season_key" [attr.aria-pressed]="!team()?.season_key"
                    [disabled]="!isAdmin() || busy()" (click)="pickSeason(null)">
              <span class="name">None</span>
              <span class="note">The plain animal theme</span>
            </button>
            @for (s of seasons(); track s.key) {
              <button type="button" class="swatch" [class.on]="team()?.season_key === s.key" [attr.aria-pressed]="team()?.season_key === s.key"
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

          <p class="sub2">What a fine sounds like. Tap one to hear it.</p>
          <div class="swatches">
            @for (s of fineSounds; track s) {
              <button type="button" class="swatch wide" [class.on]="team()?.fine_sound === s" [attr.aria-pressed]="team()?.fine_sound === s"
                      [disabled]="!isAdmin() || busy()" (click)="pickFineSound(s)">
                {{ s }}
              </button>
            }
          </div>
        </section>

        <!-- CG-6: the key, a test, and the rating. The key is write-only: the
             server never hands it back, so the box always starts empty. -->
        @if (isAdmin()) {
          <section>
            <h2>Background</h2>
            <app-background-picker
              [photos]="photos()"
              [searching]="searchingPhotos()"
              [chosen]="chosenPhoto()"
      [searchedFor]="lastSearch()"
      [foundBeforeFiltering]="photosFound()"
              [currentCredit]="team()?.background_credit ?? null"
              [currentLink]="team()?.background_link ?? null"
              (searched)="findPhotos($event)"
              (picked)="usePhoto($event)"
              (cleared)="usePhoto(null)"
            />
          </section>
        }

        <section>
          <h2>Giphy</h2>
          <div class="toggle">
            <div>
              <p class="line">{{ team()?.giphy_enabled ? 'Connected' : 'Not connected' }}</p>
              <p class="sub2">
                {{ team()?.giphy_enabled
                  ? 'Members can add GIFs to fines and comments.'
                  : 'Add a key to turn on the GIF picker.' }}
              </p>
            </div>
          </div>
          @if (isAdmin()) {
            <input name="gkey" type="password" autocomplete="off" placeholder="Giphy API key"
                   [(ngModel)]="giphyKey" [disabled]="busy()" />
            <label for="grating">Rating</label>
            <select id="grating" name="grating" [ngModel]="team()?.giphy_rating"
                    (ngModelChange)="rating = $event" [disabled]="busy()">
              <option value="g">G</option>
              <option value="pg">PG</option>
              <option value="pg-13">PG-13</option>
              <option value="r">R</option>
            </select>
            <div class="pair">
              <button type="button" (click)="saveGiphy()" [disabled]="busy() || !giphyKey.trim()">
                Save key
              </button>
              <button type="button" (click)="testGiphy()" [disabled]="busy() || !team()?.giphy_enabled">
                {{ testing() ? 'Testing...' : 'Test it' }}
              </button>
            </div>
            @if (testResult()) { <p class="hint">{{ testResult() }}</p> }
            <p class="hint">
              The key is stored where no browser can read it and is never sent back here.
            </p>
          }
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
    .swatch.wide { width: auto; min-width: 88px; padding: 0 14px; height: 46px;
      text-transform: capitalize; font: 700 15px var(--font-display); }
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
    input, select { min-height: 48px; padding: 0 12px; background: none; color: var(--ink);
      border: 1.5px solid var(--line); font: 600 16px var(--font-body); }
    label { font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    .pair { display: flex; gap: 8px; flex-wrap: wrap; }
    .pair button { flex: 1 1 10ch; min-height: 48px; cursor: pointer; border: 0;
      background: var(--acc); color: var(--on); font: 600 15px var(--font-display); }
    .pair button:last-child { background: none; border: 1.5px solid var(--line); color: var(--ink); }
    .note { animation: shake 240ms ease-in-out; margin: 0; padding: 12px 14px;
      border-left: 3px solid var(--hot); font-size: 15px; }
  `,
})
export class Themes {
  private readonly teams = inject(TeamService);
  private readonly supabase = inject(SupabaseService);
  private readonly sound = inject(SoundService);
  private readonly fines = inject(FinesService);

  readonly animals = ANIMALS;
  readonly team = signal<Team | null>(null);
  readonly seasons = signal<Season[]>([]);
  readonly isAdmin = signal(false);
  readonly mode = signal<'dark' | 'light'>('dark');
  readonly loading = signal(true);
  protected readonly fineSounds = FINE_SOUNDS;

  protected async pickFineSound(sound: FineSound): Promise<void> {
    this.sound.preview(sound);
    try {
      await this.teams.setFineSound(sound);
      this.sound.setFineSound(sound);
      this.team.set(await this.teams.team());
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not change the sound.');
    }
  }

  protected readonly photos = signal<Photo[]>([]);
  protected readonly searchingPhotos = signal(false);
  protected readonly lastSearch = signal<string | null>(null);
  protected readonly photosFound = signal(0);
  protected readonly chosenPhoto = signal<Photo | null>(null);

  protected async findPhotos(q: string): Promise<void> {
    this.searchingPhotos.set(true);
    try {
      const results = await this.teams.searchPhotos(q);
      this.photos.set(results.photos);
      this.photosFound.set(results.found);
      this.lastSearch.set(q);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not reach Pexels.');
    } finally {
      this.searchingPhotos.set(false);
    }
  }

  protected async usePhoto(photo: Photo | null): Promise<void> {
    try {
      await this.teams.setBackground(photo);
      this.chosenPhoto.set(photo);
      this.teams.applyBackground(photo?.url ?? null);
      this.team.set(await this.teams.team());
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not set the background.');
    }
  }

  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly testing = signal(false);
  readonly testResult = signal<string | null>(null);
  giphyKey = '';
  rating = '';

  constructor() {
    this.mode.set(this.teams.mode());
    void this.load();
  }

  private async load(): Promise<void> {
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

  async pickAnimal(theme: Theme): Promise<void> {
    await this.save({ theme }, () => this.teams.applyTheme(theme));
  }

  async pickSeason(key: string | null): Promise<void> {
    await this.save(
      key === null ? { clearSeason: true } : { seasonKey: key },
      () => this.teams.applySeason(this.season()),
    );
  }

  async toggleAuto(): Promise<void> {
    await this.save({ seasonAuto: !this.team()?.season_auto });
  }

  async toggleSound(): Promise<void> {
    await this.save({ soundOn: !this.team()?.sound_on });
  }

  async saveGiphy(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    this.testResult.set(null);
    try {
      await this.teams.setGiphyKey(this.giphyKey.trim(), this.rating || undefined);
      // Cleared immediately: it is write-only, and nothing should hold it here.
      this.giphyKey = '';
      this.team.set(await this.teams.team());
      this.sound.issued();
    } catch (e) {
      this.error.set(this.msg(e));
      this.sound.nope();
    } finally {
      this.busy.set(false);
    }
  }

  /** CG-6: prove the key works, by asking the proxy for trending. */
  async testGiphy(): Promise<void> {
    this.testing.set(true);
    this.testResult.set(null);
    this.error.set(null);
    try {
      const gifs = await this.fines.searchGifs('');
      this.testResult.set(
        gifs.length > 0 ? `Working. Giphy returned ${gifs.length} GIFs.` : 'Giphy answered, but sent nothing back.',
      );
    } catch (e) {
      this.error.set(this.msg(e));
      this.sound.nope();
    } finally {
      this.testing.set(false);
    }
  }

  /** Each member's own, so it never touches the team row. */
  toggleMode(): void {
    const next = this.mode() === 'dark' ? 'light' : 'dark';
    this.mode.set(next);
    this.teams.applyMode(next);
    this.sound.tap();
  }

  private async save(patch: Parameters<TeamService['setLook']>[0], after?: () => void): Promise<void> {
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
    if (e && typeof e === 'object' && 'message' in e) return String((e).message);
    return 'Something went wrong.';
  }
}
