import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ProblemDraft, ReportProblem } from './report-problem';

describe('ReportProblem', () => {
  let fixture: ComponentFixture<ReportProblem>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ReportProblem] }).compileComponents();
    fixture = TestBed.createComponent(ReportProblem);
    fixture.detectChanges();
  });

  function el(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function type(value: string): void {
    const box = el().querySelector<HTMLTextAreaElement>('#what');
    if (!box) throw new Error('no textarea');
    box.value = value;
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('will not send until there is enough to act on', () => {
    const sent: ProblemDraft[] = [];
    fixture.componentInstance.submitted.subscribe((d: ProblemDraft) => sent.push(d));

    type('broke');
    el().querySelector<HTMLButtonElement>('button')?.click();

    expect(sent).toHaveLength(0);
    expect(el().querySelector<HTMLButtonElement>('button')?.disabled).toBe(true);
  });

  it('emits the draft rather than sending it itself', () => {
    const sent: ProblemDraft[] = [];
    fixture.componentInstance.submitted.subscribe((d: ProblemDraft) => sent.push(d));

    type('Seconding a fine says I am not on a team');
    el().querySelector<HTMLButtonElement>('button')?.click();

    expect(sent).toHaveLength(1);
    expect(sent[0]?.description).toBe('Seconding a fine says I am not on a team');
    expect(sent[0]?.area).toBe('something else');
  });

  it('shows the reference once there is one, and stops asking', () => {
    fixture.componentRef.setInput('reference', 'A1B2C3');
    fixture.detectChanges();

    expect(el().textContent).toContain('A1B2C3');
    expect(el().querySelector('#what')).toBeNull();
  });

  it('warns that the words stay in the app rather than on the ticket', () => {
    expect(el().textContent).toContain("database");
  });

  it('shows a failure without losing what was typed', () => {
    type('Payments screen is blank every time');
    fixture.componentRef.setInput('failure', 'That is five reports in an hour.');
    fixture.detectChanges();

    expect(el().textContent).toContain('five reports in an hour');
    expect(el().querySelector<HTMLTextAreaElement>('#what')?.value).toBe(
      'Payments screen is blank every time',
    );
  });
});
