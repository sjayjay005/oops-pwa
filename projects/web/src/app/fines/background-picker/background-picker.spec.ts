import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { BackgroundPicker } from './background-picker';
import { Photo } from '../../core/team.service';

function photo(id: string, credit = 'Thabo M'): Photo {
  return {
    id,
    alt: 'A dry riverbed',
    url: `https://images.pexels.com/photos/${id}/large.jpg`,
    preview: `https://images.pexels.com/photos/${id}/medium.jpg`,
    credit,
    link: 'https://www.pexels.com/@thabo',
    width: 1280,
    height: 2276,
  };
}

describe('BackgroundPicker', () => {
  let fixture: ComponentFixture<BackgroundPicker>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [BackgroundPicker] }).compileComponents();
    fixture = TestBed.createComponent(BackgroundPicker);
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function query<T extends HTMLElement>(selector: string): T | null {
    return (fixture.nativeElement as HTMLElement).querySelector<T>(selector);
  }

  it('renders a tile per photo with the photographer named', () => {
    fixture.componentRef.setInput('photos', [photo('1', 'Thabo M'), photo('2', 'Lerato K')]);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.shot')).toHaveLength(2);
    expect(text()).toContain('Thabo M');
    expect(text()).toContain('Lerato K');
  });

  it('credits Pexels whenever results are shown, as the licence requires', () => {
    fixture.componentRef.setInput('photos', [photo('1')]);
    fixture.detectChanges();

    expect(text()).toContain('Photos provided by Pexels');
  });

  it('emits the photo that was tapped rather than acting on it', () => {
    const chosen: Photo[] = [];
    fixture.componentRef.setInput('photos', [photo('7')]);
    fixture.componentInstance.picked.subscribe((p: Photo) => chosen.push(p));
    fixture.detectChanges();

    query<HTMLButtonElement>('.shot')?.click();

    expect(chosen).toHaveLength(1);
    expect(chosen[0]?.id).toBe('7');
  });

  it('marks only the chosen photo as pressed', () => {
    fixture.componentRef.setInput('photos', [photo('1'), photo('2')]);
    fixture.componentRef.setInput('chosen', photo('2'));
    fixture.detectChanges();

    const shots = (fixture.nativeElement as HTMLElement).querySelectorAll('.shot');
    expect(shots[0]?.getAttribute('aria-pressed')).toBe('false');
    expect(shots[1]?.getAttribute('aria-pressed')).toBe('true');
  });

  it('does not search on an empty box', () => {
    const asked: string[] = [];
    fixture.componentInstance.searched.subscribe((q: string) => asked.push(q));
    fixture.detectChanges();

    query<HTMLButtonElement>('.search button')?.click();

    expect(asked).toHaveLength(0);
  });

  it('shows each photo its dimensions, since the shape is the point', () => {
    fixture.componentRef.setInput('photos', [photo('1')]);
    fixture.detectChanges();

    expect(text()).toContain('1280');
    expect(text()).toContain('2276');
  });

  it('separates nothing matched from nothing the right shape', () => {
    fixture.componentRef.setInput('photos', []);
    fixture.componentRef.setInput('searchedFor', 'boardroom');
    fixture.componentRef.setInput('foundBeforeFiltering', 0);
    fixture.detectChanges();
    expect(text()).toContain('Nothing matched that');

    fixture.componentRef.setInput('foundBeforeFiltering', 63);
    fixture.detectChanges();
    expect(text()).toContain('63');
    expect(text()).toContain('none tall enough');
  });

  it('says nothing about results before a search has happened', () => {
    fixture.componentRef.setInput('photos', []);
    fixture.detectChanges();

    expect(text()).toContain('Search for something');
    expect(text()).not.toContain('Nothing matched');
  });

  it('shows the current photographer and offers a way back to the pattern', () => {
    const cleared: number[] = [];
    fixture.componentRef.setInput('currentCredit', 'Naledi P');
    fixture.componentRef.setInput('currentLink', 'https://www.pexels.com/@naledi');
    fixture.componentInstance.cleared.subscribe(() => cleared.push(1));
    fixture.detectChanges();

    expect(text()).toContain('Naledi P');
    query<HTMLButtonElement>('.clear')?.click();

    expect(cleared).toHaveLength(1);
  });
});
