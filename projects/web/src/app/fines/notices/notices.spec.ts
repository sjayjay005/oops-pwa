import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Notices } from './notices';
import { Announcement, SeasonResult } from '../../core/team.service';

function notice(id: string, body = 'Meeting moved'): Announcement {
  return { id, body, created_at: '2026-12-12T10:00:00Z', author: 'Thabo' };
}

function result(over: Partial<SeasonResult> = {}): SeasonResult {
  return {
    id: 'r1',
    label: '2026',
    award: 'most_wanted',
    who: 'Mo',
    stat: 4500,
    decidedAt: '2026-12-12T10:00:00Z',
    ...over,
  };
}

describe('Notices', () => {
  let fixture: ComponentFixture<Notices>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Notices] }).compileComponents();
    fixture = TestBed.createComponent(Notices);
  });

  function el(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('shows only the most recent season, not every season at once', () => {
    fixture.componentRef.setInput('results', [
      result({ id: 'a', label: '2026', who: 'Mo' }),
      result({ id: 'b', label: '2025', who: 'Naledi' }),
    ]);
    fixture.detectChanges();

    expect(el().textContent).toContain('Mo');
    expect(el().textContent).not.toContain('Naledi');
  });

  it('shows money for the money awards and a count for the sheriff', () => {
    fixture.componentRef.setInput('results', [
      result({ id: 'a', award: 'most_wanted', stat: 4500 }),
      result({ id: 'b', award: 'sheriff', stat: 12 }),
    ]);
    fixture.detectChanges();

    expect(el().textContent).toContain('R45');
    expect(el().textContent).toContain('12 fines');
  });

  it('offers the box only to someone who may post', () => {
    fixture.detectChanges();
    expect(el().querySelector('#notice')).toBeNull();

    fixture.componentRef.setInput('canPost', true);
    fixture.detectChanges();
    expect(el().querySelector('#notice')).not.toBeNull();
  });

  it('emits the notice and clears the box, rather than sending it itself', async () => {
    const sent: string[] = [];
    fixture.componentRef.setInput('canPost', true);
    fixture.componentInstance.posted.subscribe((b: string) => sent.push(b));
    fixture.detectChanges();

    const box = el().querySelector<HTMLTextAreaElement>('#notice');
    if (!box) throw new Error('no box');
    box.value = '  Meeting moved to Thursday  ';
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    el().querySelector<HTMLButtonElement>('.go')?.click();
    // ngModel writes the cleared value back in a microtask, not synchronously.
    await fixture.whenStable();
    fixture.detectChanges();

    expect(sent).toEqual(['Meeting moved to Thursday']);
    expect(el().querySelector<HTMLTextAreaElement>('#notice')?.value).toBe('');
  });

  it('will not send an empty notice', () => {
    const sent: string[] = [];
    fixture.componentRef.setInput('canPost', true);
    fixture.componentInstance.posted.subscribe((b: string) => sent.push(b));
    fixture.detectChanges();

    el().querySelector<HTMLButtonElement>('.go')?.click();
    expect(sent).toHaveLength(0);
  });

  it('says that a notice notifies everyone, which fines never do', () => {
    fixture.componentRef.setInput('canPost', true);
    fixture.detectChanges();
    expect(el().textContent).toContain('Everyone gets a notification');
  });

  it('lists the notices with who said them', () => {
    fixture.componentRef.setInput('notices', [
      notice('n1', 'Meeting moved to Thursday'),
      notice('n2', 'Bring the braai tongs'),
    ]);
    fixture.detectChanges();

    expect(el().querySelectorAll('.list li')).toHaveLength(2);
    expect(el().textContent).toContain('Meeting moved to Thursday');
    expect(el().textContent).toContain('Thabo');
  });

  it('says so plainly when there is nothing', () => {
    fixture.detectChanges();
    expect(el().textContent).toContain('Nothing yet');
  });
});
