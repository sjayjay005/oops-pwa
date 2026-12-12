import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * The shape of what is coming, while it comes.
 *
 * A skeleton is only worth drawing where the real thing has a predictable
 * shape -- a list of people, a stack of fines. Where it does not, a loader
 * says "working" honestly and a skeleton would be a guess that flickers into
 * something else.
 */
@Component({
  selector: 'app-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './skeleton.html',
  styleUrl: './skeleton.scss',
})
export class Skeleton {
  /** How many rows the real list is likely to have. */
  readonly rows = input(3);
  /** A row with a heading line above it, for cards rather than list items. */
  readonly card = input(false);
  readonly label = input('Loading');

  protected get lines(): number[] {
    return Array.from({ length: Math.max(1, Math.min(this.rows(), 12)) }, (_, i) => i);
  }
}
