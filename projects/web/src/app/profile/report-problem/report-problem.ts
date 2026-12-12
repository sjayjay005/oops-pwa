import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PROBLEM_AREAS, ProblemArea } from '../../core/team.service';

export interface ProblemDraft {
  area: ProblemArea;
  description: string;
}

@Component({
  selector: 'app-report-problem',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  templateUrl: './report-problem.html',
  styleUrl: './report-problem.scss',
})
export class ReportProblem {
  readonly sending = input(false);
  readonly reference = input<string | null>(null);
  readonly failure = input<string | null>(null);

  readonly submitted = output<ProblemDraft>();

  protected readonly areas = PROBLEM_AREAS;
  protected area: ProblemArea = 'something else';
  protected description = '';

  protected get tooShort(): boolean {
    return this.description.trim().length < 10;
  }

  protected send(): void {
    if (this.tooShort) return;
    this.submitted.emit({ area: this.area, description: this.description.trim() });
  }
}
