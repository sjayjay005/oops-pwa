import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Join } from './join';
import { TeamService } from '../core/team.service';
import { SupabaseService } from '../core/supabase.service';

describe('Join', () => {
  let fixture: ComponentFixture<Join>;
  let teamForCode: ReturnType<typeof vi.fn>;
  let joinWithCode: ReturnType<typeof vi.fn>;
  let session: unknown;

  async function build(code = ''): Promise<void> {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [Join],
      providers: [
        provideRouter([]),
        {
          provide: TeamService,
          useValue: { teamForCode, joinWithCode },
        },
        { provide: SupabaseService, useValue: { session: () => Promise.resolve(session) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Join);
    fixture.componentRef.setInput('code', code);
    for (let i = 0; i < 3; i += 1) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  beforeEach(() => {
    session = { user: { id: 'u1' } };
    teamForCode = vi.fn(() => Promise.resolve({ teamName: 'The Gents', alreadyMember: false }));
    joinWithCode = vi.fn(() => Promise.resolve('t1'));
  });

  it('looks the team up straight from the link, without asking again', async () => {
    await build('ABCD2345');
    expect(teamForCode).toHaveBeenCalledWith('ABCD2345');
    expect(text()).toContain('The Gents');
  });

  it('tells a signed-out visitor to sign in first rather than failing', async () => {
    session = null;
    await build('ABCD2345');
    expect(teamForCode).not.toHaveBeenCalled();
    expect(text()).toContain('Sign in');
  });

  it('will not join without a name to show the team', async () => {
    await build('ABCD2345');
    const join = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((b) => b.textContent?.includes('Join'));
    expect(join?.disabled).toBe(true);
    expect(joinWithCode).not.toHaveBeenCalled();
  });

  it('says plainly when a code has expired', async () => {
    teamForCode = vi.fn(() => Promise.reject(new Error('That code is not valid any more')));
    await build('OLDCODE1');
    expect(text()).toContain('not valid any more');
  });

  it('offers to switch, not to join twice, when already a member', async () => {
    teamForCode = vi.fn(() => Promise.resolve({ teamName: 'Work', alreadyMember: true }));
    await build('ABCD2345');
    expect(text()).toContain('already on');
    expect(text()).toContain('Switch to Work');
  });

  it('upper-cases what someone types, since the code is read aloud', async () => {
    await build('abcd2345');
    expect(teamForCode).toHaveBeenCalledWith('ABCD2345');
  });
});
