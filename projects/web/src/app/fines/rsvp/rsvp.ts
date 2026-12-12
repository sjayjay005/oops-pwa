import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RollRow, RsvpAnswer } from '../../core/team.service';

@Component({
  selector: 'app-rsvp',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './rsvp.html',
  styleUrl: './rsvp.scss',
})
export class Rsvp {
  readonly roll = input<RollRow[]>([]);
  readonly mine = input<RsvpAnswer | null>(null);
  readonly canMark = input(false);
  readonly busy = input(false);

  readonly answered = output<RsvpAnswer>();
  readonly marked = output<{ memberId: string; attended: boolean }>();

  protected count(answer: RsvpAnswer): number {
    return this.roll().filter((r) => r.answer === answer).length;
  }

  protected get silent(): number {
    return this.roll().filter((r) => r.answer === null).length;
  }

  protected label(row: RollRow): string {
    if (row.answer === 'going') return 'Going';
    if (row.answer === 'maybe') return 'Maybe';
    if (row.answer === 'out') return 'Out';
    return 'No answer';
  }

  /** Said one thing, did another. The most fineable row in the room. */
  protected brokeTheirWord(row: RollRow): boolean {
    return row.answer === 'going' && row.attended === false;
  }
}
