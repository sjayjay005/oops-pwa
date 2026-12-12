import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TeamScreen } from './team';
import { TeamService } from '../core/team.service';
import { SoundService } from '../core/sound.service';
import { ShareService } from '../core/share.service';
import { SupabaseService } from '../core/supabase.service';
import { FinesService } from '../core/fines.service';

/** The screen loads over several awaits; one pass is not enough to see it. */
async function settle(f: ComponentFixture<TeamScreen>): Promise<void> {
  for (let i = 0; i < 10; i += 1) {
    f.detectChanges();
    await f.whenStable();
  }
  f.detectChanges();
}

function team(over: Record<string, unknown> = {}) {
  return {
    id: 't1',
    name: 'Work',
    theme: 'zebra',
    second_window_hours: 48,
    discreet_push: false,
    monthly_cap_cents: 10000,
    per_target_weekly_limit: 2,
    max_share_percent: 40,
    fine_sound: 'clown',
    season_key: null,
    season_auto: false,
    sound_on: true,
    giphy_enabled: false,
    giphy_rating: 'pg',
    background_url: null,
    background_credit: null,
    background_link: null,
    bank_name: null,
    account_name: null,
    account_number: null,
    branch_code: null,
    pay_reference_prefix: null,
    rulebook: null,
    ...over,
  };
}

describe('Team screen: house style', () => {
  let fixture: ComponentFixture<TeamScreen>;
  let setFairPlay: ReturnType<typeof vi.fn>;
  let stored: Record<string, unknown>;
  let blockers: string[];
  let closeTeam: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    stored = team();
    blockers = [];
    closeTeam = vi.fn(() => Promise.resolve());
    setFairPlay = vi.fn((weekly: number | null, share: number | null) => {
      stored = team({ per_target_weekly_limit: weekly, max_share_percent: share });
      return Promise.resolve();
    });

    const teams = {
      team: () => Promise.resolve(stored),
      closeBlockers: () => Promise.resolve(blockers),
      closeTeam,
      meetingRoll: () => Promise.resolve([]),
      setRsvp: () => Promise.resolve(),
      markAttendance: () => Promise.resolve(),
      allMembers: () => Promise.resolve([]),
      nextMeeting: () => Promise.resolve(null),
      setFairPlay,
      setDiscreetPush: () => Promise.resolve(),
      updateTeam: () => Promise.resolve(),
      applyTheme: () => undefined,
      applyBackground: () => undefined,
      seasons: () => Promise.resolve([]),
    };

    await TestBed.configureTestingModule({
      imports: [TeamScreen],
      providers: [
        provideRouter([]),
        { provide: TeamService, useValue: teams },
        { provide: SoundService, useValue: { tap: () => undefined, nope: () => undefined, seconded: () => undefined } },
        { provide: ShareService, useValue: { share: () => Promise.resolve('shared'), inviteText: () => '' } },
        { provide: SupabaseService, useValue: { currentMember: () => Promise.resolve({ id: 'm1', role: 'admin', display_name: 'A', team_id: 't1' }) } },
        { provide: FinesService, useValue: { fineTypes: () => Promise.resolve([]), commonFines: () => Promise.resolve([]) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TeamScreen);
    await settle(fixture);
  });

  function switchButtons(): HTMLButtonElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.switch button'),
    );
  }

  function pressed(): string[] {
    return switchButtons()
      .filter((b) => b.getAttribute('aria-checked') === 'true')
      .map((b) => b.textContent?.trim() ?? '');
  }

  it('starts on whatever the team actually has', () => {
    expect(pressed()).toEqual(['Workplace']);
  });

  it('saves the moment it is tapped, rather than waiting for a Save button', async () => {
    const mates = switchButtons().find((b) => b.textContent?.includes('Mates'));
    mates?.click();
    await settle(fixture);

    expect(setFairPlay).toHaveBeenCalledWith(6, null);
  });

  it('still shows Mates after the screen reloads from the database', async () => {
    switchButtons().find((b) => b.textContent?.includes('Mates'))?.click();
    await settle(fixture);

    // Rebuild from what the service now holds, the way revisiting the screen does.
    const again = TestBed.createComponent(TeamScreen);
    await settle(again);

    const on = Array.from(
      (again.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.switch button'),
    ).filter((b) => b.getAttribute('aria-checked') === 'true');
    expect(on.map((b) => b.textContent?.trim())).toEqual(['Mates']);
  });

  function closeButton(): HTMLButtonElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.wreck');
  }

  function typeName(value: string): void {
    const box = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#confirmname');
    if (!box) throw new Error('no confirm box');
    box.value = value;
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('will not close the team until the name is typed exactly', () => {
    expect(closeButton()?.disabled).toBe(true);

    typeName('wor');
    expect(closeButton()?.disabled).toBe(true);

    typeName('work');
    expect(closeButton()?.disabled, 'wrong case must not pass').toBe(true);

    typeName('Work');
    expect(closeButton()?.disabled).toBe(false);
  });

  function why(): string {
    return (
      (fixture.nativeElement as HTMLElement).querySelector('#closewhy')?.textContent?.trim() ?? ''
    );
  }

  it('says why the button is dead instead of just being dead', () => {
    expect(why()).toContain('Type Work');

    typeName('nonsense');
    expect(why()).toContain('not the name yet');
    expect(why()).toContain('Work');
  });

  it('calls out a capitals-only mismatch on its own', () => {
    // A phone keyboard capitalises the first letter, so this is the mistake
    // people actually make, and the one most infuriating to not be told.
    typeName('work');
    expect(why()).toContain('capitals');

    typeName('WORK');
    expect(why()).toContain('capitals');
  });

  it('confirms when it matches, so the button being live is explained too', () => {
    typeName('Work');
    expect(why()).toContain('matches');
  });

  it('stops the phone keyboard capitalising the confirmation', () => {
    const box = (fixture.nativeElement as HTMLElement).querySelector('#confirmname');
    expect(box?.getAttribute('autocapitalize')).toBe('off');
    expect(box?.getAttribute('autocorrect')).toBe('off');
  });

  it('does not treat an empty box as matching an unnamed team', async () => {
    // team() null plus an empty box must not accidentally compare equal.
    stored = team({ name: '' });
    const again = TestBed.createComponent(TeamScreen);
    await settle(again);
    const btn = (again.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.wreck');
    expect(btn?.disabled).toBe(true);
  });

  it('closes only once the name matches, and not before', async () => {
    typeName('Work');
    closeButton()?.click();
    await settle(fixture);

    expect(closeTeam).toHaveBeenCalledWith('Work');
  });

  it('offers no way to close while anyone else is still active', async () => {
    blockers = ['Thabo', 'Mo'];
    const again = TestBed.createComponent(TeamScreen);
    await settle(again);

    const host = again.nativeElement as HTMLElement;
    expect(host.querySelector('.wreck')).toBeNull();
    expect(host.textContent).toContain('Thabo, Mo');
    expect(host.textContent).toContain('Pause everyone else');
  });

  it('puts the switch back if the save is refused', async () => {
    setFairPlay.mockRejectedValueOnce(new Error('Only an admin can do that'));

    switchButtons().find((b) => b.textContent?.includes('Mates'))?.click();
    await settle(fixture);

    expect(pressed()).toEqual(['Workplace']);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Only an admin');
  });
});
