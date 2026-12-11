# Oops screen designs

Reference designs for every screen, exported from the design canvas. They are mock-ups, not app code: build the real screens in `projects/web` and use these for layout, copy, sizes and colours.

## Files

| File | Screen |
| --- | --- |
| `Main.dc.html` | Home: amount owed, next fines meeting, waiting on you, your fines |
| `Feed.dc.html` | Latest fines, with the link to the Graveyard |
| `Issue.dc.html` | Issue a fine: people (one or more), common fines, fine picker, The WTF, reason, proof |
| `Fine.dc.html` | Fine detail: proof, seconders, comments |
| `Disputes.dc.html` | Open and closed disputes, voting |
| `Stats.dc.html` | Pot, most wanted, personal record |
| `Pay.dc.html` | Pay by EFT, payment reference |
| `Profile.dc.html` | Mug shot, certificate, awards, email |
| `Admin.dc.html` | Team settings: name, members by phone, meeting, settings links |
| `Themes.dc.html` | Team theme: animal, season, sounds, dark mode |
| `Graveyard.dc.html` | Fines that never got two seconds |
| `Logo.dc.html` | Wordmark, app icon and small sizes |
| `canvas.json` | Size of each screen (phone screens are 390 x 844) |

## How to read a `.dc.html` file

- The markup inside `<x-dc>` is ordinary HTML with inline styles. Sizes, spacing, fonts and copy are exact.
- `<helmet><style>` holds the theme tokens and keyframes. The same tokens are already in `projects/web/src/styles.css`; in these files the attributes are `data-t` and `data-m`, in the app they are `data-theme` and `data-mode`.
- `{{name}}` is a value from `renderVals()` in the script at the bottom of the file. `<sc-for>` repeats its children per list item and `<sc-if>` shows them conditionally. Read the script to see the sample data and the interaction (what a tap changes).
- `<script src="./support.js">` is the canvas runtime and is not included; the files will not render if opened directly in a browser.
- `data-picture-slot` marks where a real photo, video or GIF goes.

## Rules the designs follow

- Every fine is a ticket: amount on a stub, a dashed perforation, then the reason. Lists are edge-to-edge bands that alternate filled and open.
- Square corners everywhere except Graveyard headstones and the round logo mark.
- Barlow Condensed (600, 700) for amounts and headings, Barlow (400, 500, 600) for text.
- Zebra is true black and true white. The Mellon's pink (`--hot`) is the only colour.
- Touch targets are at least 44 px. Motion respects `prefers-reduced-motion`.

See the "Visual direction", "Themes" and "Sound effects" parts of `../requirements.md` for the reasoning.
