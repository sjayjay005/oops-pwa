import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Rsvp } from './rsvp';
import { RollRow, RsvpAnswer } from '../../core/team.service';

function row(over: Partial<RollRow> = {}): RollRow {
  return { member_id: 'm1', display_name: 'Thabo', answer: null, attended: null, ...over };
}

describe('Rsvp', () => {
  let fixture: ComponentFixture<Rsvp>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Rsvp] }).compileComponents();
    fixture = TestBed.createComponent(Rsvp);
  });

  function el(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('counts each answer, and counts the silence too', () => {
    fixture.componentRef.setInput('roll', [
      row({ member_id: '1', answer: 'going' }),
      row({ member_id: '2', answer: 'going' }),
      row({ member_id: '3', answer: 'out' }),
      row({ member_id: '4', answer: null }),
    ]);
    fixture.detectChanges();

    const said = el().querySelector('.tally')?.textContent ?? '';
    expect(said).toContain('2 going');
    expect(said).toContain('1 out');
    expect(said).toContain('1 not said');
  });

  it('emits the answer rather than saving it', () => {
    const answers: RsvpAnswer[] = [];
    fixture.componentInstance.answered.subscribe((a: RsvpAnswer) => answers.push(a));
    fixture.detectChanges();

    Array.from(el().querySelectorAll<HTMLButtonElement>('.pick button'))
      .find((b) => b.textContent?.includes('going'))
      ?.click();

    expect(answers).toEqual(['going']);
  });

  it('shows which answer is yours', () => {
    fixture.componentRef.setInput('mine', 'maybe');
    fixture.detectChanges();

    const on = Array.from(el().querySelectorAll<HTMLButtonElement>('.pick button')).filter(
      (b) => b.getAttribute('aria-pressed') === 'true',
    );
    expect(on).toHaveLength(1);
    expect(on[0]?.textContent?.trim()).toBe('Maybe');
  });

  it('marks out the person who said going and did not come', () => {
    fixture.componentRef.setInput('roll', [
      row({ member_id: '1', display_name: 'Thabo', answer: 'going', attended: false }),
      row({ member_id: '2', display_name: 'Mo', answer: 'out', attended: false }),
    ]);
    fixture.detectChanges();

    const broke = el().querySelectorAll('li.broke');
    expect(broke).toHaveLength(1);
    expect(broke[0]?.textContent).toContain('Thabo');
  });

  it('offers attendance marking only to someone who may mark it', () => {
    fixture.componentRef.setInput('roll', [row()]);
    fixture.detectChanges();
    expect(el().querySelector('.mark')).toBeNull();

    fixture.componentRef.setInput('canMark', true);
    fixture.detectChanges();
    expect(el().querySelector('.mark')).not.toBeNull();
  });

  it('says plainly that marking someone absent does not fine them', () => {
    fixture.componentRef.setInput('roll', [row()]);
    fixture.componentRef.setInput('canMark', true);
    fixture.detectChanges();

    expect(el().textContent).toContain('does not fine them');
  });

  it('toggles attendance rather than only ever setting it true', () => {
    const marks: { memberId: string; attended: boolean }[] = [];
    fixture.componentRef.setInput('roll', [row({ member_id: 'm9', attended: true })]);
    fixture.componentRef.setInput('canMark', true);
    fixture.componentInstance.marked.subscribe((m: { memberId: string; attended: boolean }) =>
      marks.push(m),
    );
    fixture.detectChanges();

    el().querySelector<HTMLButtonElement>('.mark')?.click();

    expect(marks).toEqual([{ memberId: 'm9', attended: false }]);
  });
});
