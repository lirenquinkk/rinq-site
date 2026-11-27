# rinq website

The website for rinq, and the place its released apps are downloaded from. The apps' own
source code is private; this repository holds only the site and, in its Releases, the install files.

## Working on it

- `npm test` checks every page: all three languages complete, no placeholder left, every link built.
- `npm run build` writes the site to `dist/`.
- `npm run serve` shows `dist/` at http://localhost:5190, answering `/pro` the way Vercel does.

There are no dependencies: the build is one small script, `scripts/build.mjs`.

## How it is laid out

- `src/layout.html` is the frame every page sits in: header, footer, the EN / RU / UK switch.
- `src/pages/*.html` are the pages, with `{{ key }}` where text goes. `{{ json:st }}` puts every
  string whose key starts with `st` into the page as JSON, for scripts that draw text themselves.
- `src/strings.json` holds every string, in English, Russian and Ukrainian. A string missing from
  any language stops the build.
- `src/static/` is copied as it is: the stylesheet, the fonts and the scripts.
  - `theme.js` runs first and marks that scripts run, so sections can wait to rise into view.
  - `roll.js` makes numbers roll digit by digit, like a counter.
  - `site.js` runs the motion, and on the home page draws the rinq window: November 2026, a plan
    typed into quick add, and the reminder toast.
  - `studio.js` is the Studio page: an example channel with made-up numbers, and signing in to a
    rinq account. `plans.js` switches the plans page between month and year.
  - `reviews.js` runs the reviews page: it shows the reviews of four and five stars and sends new
    reviews and complaints.

## Credits

- Font: [Onest](https://github.com/simpals/onest) (SIL Open Font License 1.1), served from
  `src/static/fonts`, with its license in `fonts/OFL.txt`.
- Icons: [Phosphor Icons](https://phosphoricons.com) (MIT), copied into the pages as inline SVG.

## Releases

The Android app is on Google Play. The Windows installer goes in this repository's Releases as
`rinq-setup.exe`; the address is `releases/latest/download/rinq-setup.exe`, so a new release needs
no change to the site as long as the name stays the same. Until the first release, the home page
shows "Windows: soon" in its place.

## Deploying

Vercel builds `main` with `node scripts/build.mjs` and serves `dist/` (see `vercel.json`).
