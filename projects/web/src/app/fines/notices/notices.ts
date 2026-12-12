import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AWARD_TITLES, Announcement, SeasonResult } from '../../core/team.service';

@Component({
  selector: 'app-notices',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  templateUrl: './notices.html',
  styleUrl: './notices.scss',
})
export class Notices {
  readonly notices = input<Announcement[]>([]);
  readonly results = input<SeasonResult[]>([]);
  readonly canPost = input(false);
  readonly busy = input(false);

  readonly posted = output<string>();

  protected draft = '';
  protected readonly titles = AWARD_TITLES;

  protected get latestLabel(): string | null {
    return this.results()[0]?.label ?? null;
  }

  protected get latest(): SeasonResult[] {
    const label = this.latestLabel;
    return label === null ? [] : this.results().filter((r) => r.label === label);
  }

  protected send(): void {
    const body = this.draft.trim();
    if (!body) return;
    this.posted.emit(body);
    this.draft = '';
  }

  protected figure(r: SeasonResult): string {
    if (r.award === 'sheriff') return `${r.stat} fines`;
    return `R${Math.round(r.stat / 100)}`;
  }
}
