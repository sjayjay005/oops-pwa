import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FineDetail } from './fine-detail';
import { FinesService } from '../core/fines.service';
import { SupabaseService } from '../core/supabase.service';
import { TeamService } from '../core/team.service';

describe('FineDetail', () => {
  let requested: string[];

  beforeEach(async () => {
    requested = [];
    await TestBed.configureTestingModule({
      imports: [FineDetail],
      providers: [
        provideRouter([]),
        {
          provide: FinesService,
          useValue: {
            fine: async (id: string) => {
              requested.push(id);
              return null;
            },
            second: async () => undefined,
            comments: async () => [],
            addComment: async () => 'c1',
            deleteComment: async () => undefined,
            searchGifs: async () => [],
          },
        },
        { provide: SupabaseService, useValue: { currentMember: async () => null } },
        { provide: TeamService, useValue: { team: async () => null } },
      ],
    }).compileComponents();
  });

  /**
   * The guard against NG0950. Route inputs are bound after construction, so
   * loading from the constructor read a required input too early -- and because
   * issuing a fine navigates straight here, that broke every single fine.
   *
   * Asserting on the fetch rather than on a thrown error is deliberate: load()
   * is async, so the failure surfaced as a rejected promise its own try/catch
   * swallowed into this.error, never as a synchronous throw. A not.toThrow()
   * test passes just as happily with the bug in place.
   */
  it('fetches the fine named by the bound route input', async () => {
    const fixture = TestBed.createComponent(FineDetail);
    fixture.componentRef.setInput('id', 'fine-1');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(requested).toEqual(['fine-1']);
    expect(fixture.componentInstance.error()).toBeNull();
  });
});
