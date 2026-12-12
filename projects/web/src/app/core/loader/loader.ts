import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Waiting, in the app's own mark rather than a generic spinner.
 *
 * Transparent on purpose: it sits inside whatever is already on screen, so a
 * screen that is partly loaded does not get covered by a box. Everything is
 * drawn from the theme tokens, so it is right in all twelve theme and mode
 * combinations without a second thought.
 */
@Component({
  selector: 'app-loader',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './loader.html',
  styleUrl: './loader.scss',
})
export class Loader {
  /** What is being waited for, announced rather than only drawn. */
  readonly label = input('Loading');
}
