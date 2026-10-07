# rinq website

The website for rinq, and the place its released apps are downloaded from. The apps' own
source code is private; this repository holds only the site and, in its Releases, the install files.

## Working on it

- `npm test` checks every page: both languages complete, no placeholder left, every link built.
- `npm run build` writes the site to `dist/`.
- `npm run serve` shows `dist/` at http://localhost:5190, answering `/pro` the way Vercel does.

There are no dependencies: the build is one small script, `scripts/build.mjs`.

## How it is laid out

- `src/layout.html` is the frame every page sits in: header, footer, language switch.
- `src/pages/*.html` are the pages, with `{{ key }}` where text goes.
- `src/strings.json` holds every string, in English and Russian. A string missing from either
  language stops the build.
- `src/static/` is copied as it is: the stylesheet, the scripts and the screenshots.
  - `theme.js` runs first and sets the light or dark theme before the page is drawn.
  - `site.js` runs the theme switch and the motion.
  - `waitlist.js` sends the waiting-list form, and `reviews.js` the reviews page: it shows the
    reviews of four and five stars and sends new reviews and complaints.
- Both themes' screenshots are listed in each `<picture>`. The dark ones carry `data-dark`, so they
  follow the switch as well as the device's setting.

## Credits

- Font: [Manrope](https://github.com/sharanda/manrope) (SIL Open Font License 1.1), served from
  `src/static/fonts`, with its license in `fonts/OFL.txt`.
- Icons: [Phosphor Icons](https://phosphoricons.com) (MIT), copied into the pages as inline SVG.

## Releases

Each release carries exactly two files, always under these names:

- `rinq-setup.exe`, the Windows installer
- `rinq-android.apk`, the Android app

The download buttons link to `releases/latest/download/<name>`, so a new release needs no change to
the site as long as the names stay the same. While the install files are being rebuilt for the
version with accounts, the home page shows a short note in their place; the addresses stay in
`src/strings.json`.

## Deploying

Vercel builds `main` with `node scripts/build.mjs` and serves `dist/` (see `vercel.json`).
