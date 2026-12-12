import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Photo } from '../../core/team.service';

@Component({
  selector: 'app-background-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  templateUrl: './background-picker.html',
  styleUrl: './background-picker.scss',
})
export class BackgroundPicker {
  readonly photos = input<Photo[]>([]);
  readonly searching = input(false);
  readonly chosen = input<Photo | null>(null);
  readonly searchedFor = input<string | null>(null);
  readonly foundBeforeFiltering = input(0);
  readonly currentCredit = input<string | null>(null);
  readonly currentLink = input<string | null>(null);

  readonly searched = output<string>();
  readonly picked = output<Photo>();
  readonly cleared = output<void>();

  protected query = '';

  protected search(): void {
    const q = this.query.trim();
    if (q) this.searched.emit(q);
  }

  protected isChosen(photo: Photo): boolean {
    return this.chosen()?.id === photo.id;
  }

  protected get allWrongShape(): boolean {
    return (
      this.searchedFor() !== null && this.photos().length === 0 && this.foundBeforeFiltering() > 0
    );
  }

  protected get nothingMatched(): boolean {
    return (
      this.searchedFor() !== null &&
      this.photos().length === 0 &&
      this.foundBeforeFiltering() === 0
    );
  }
}
