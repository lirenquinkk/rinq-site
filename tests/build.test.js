import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSite, render, LANGUAGES } from '../scripts/build.mjs';

async function fixture(strings, pages, layout = '<html lang="{{ lang }}">{{ content }}</html>') {
  const src = await mkdtemp(join(tmpdir(), 'site-src-'));
  const out = await mkdtemp(join(tmpdir(), 'site-out-'));
  await mkdir(join(src, 'pages'), { recursive: true });
  await writeFile(join(src, 'strings.json'), JSON.stringify(strings));
  await writeFile(join(src, 'layout.html'), layout);
  for (const [name, html] of Object.entries(pages)) await writeFile(join(src, 'pages', name), html);
  return { src, out };
}

const BOTH = { en: { lang: 'en', hi: 'Hello' }, ru: { lang: 'ru', hi: 'Привет' }, uk: { lang: 'uk', hi: 'Привіт' } };

test('render substitutes known keys', () => {
  assert.equal(render('a {{ hi }} b', { hi: 'X' }), 'a X b');
});

test('render throws on an unknown key', () => {
  assert.throws(() => render('{{ nope }}', { hi: 'X' }), /nope/);
});

test('writes one file per page per language', async () => {
  const { src, out } = await fixture(BOTH, { 'index.html': '<p>{{ hi }}</p>' });
  const { written } = await buildSite({ srcDir: src, outDir: out });
  assert.deepEqual(written.sort(), ['index.html', 'ru/index.html', 'uk/index.html']);
});

test('each language gets its own strings', async () => {
  const { src, out } = await fixture(BOTH, { 'index.html': '<p>{{ hi }}</p>' });
  await buildSite({ srcDir: src, outDir: out });
  assert.match(await readFile(join(out, 'index.html'), 'utf8'), /Hello/);
  assert.match(await readFile(join(out, 'ru', 'index.html'), 'utf8'), /Привет/);
  assert.match(await readFile(join(out, 'uk', 'index.html'), 'utf8'), /Привіт/);
});

test('base is empty for English, /ru for Russian and /uk for Ukrainian', async () => {
  const { src, out } = await fixture(BOTH, { 'index.html': '<a href="{{ base }}/pro">p</a>' });
  await buildSite({ srcDir: src, outDir: out });
  assert.match(await readFile(join(out, 'index.html'), 'utf8'), /href="\/pro"/);
  assert.match(await readFile(join(out, 'ru', 'index.html'), 'utf8'), /href="\/ru\/pro"/);
  assert.match(await readFile(join(out, 'uk', 'index.html'), 'utf8'), /href="\/uk\/pro"/);
});

test('a key missing from one language fails the build', async () => {
  const { src, out } = await fixture({ ...BOTH, uk: { lang: 'uk' } }, { 'index.html': '<p>{{ hi }}</p>' });
  await assert.rejects(buildSite({ srcDir: src, outDir: out }), /hi/);
});

test('LANGUAGES is english, russian and ukrainian', () => {
  assert.deepEqual(LANGUAGES, ['en', 'ru', 'uk']);
});

test('json: puts every string with a prefix into the page as JSON, with < escaped', () => {
  const html = render('<script>{{ json:st }}</script>', { stA: 'a<b', stB: 'b', other: 'x' });
  assert.equal(html, '<script>{"stA":"a\\u003cb","stB":"b"}</script>');
  assert.deepEqual(JSON.parse(html.slice(8, -9)), { stA: 'a<b', stB: 'b' });
});

test('json: with no matching string fails the build', () => {
  assert.throws(() => render('{{ json:zz }}', { hi: 'x' }), /zz/);
});

// The real site, built once for the checks below.
async function realBuild() {
  const root = join(import.meta.dirname, '..');
  const result = await buildSite({ srcDir: join(root, 'src'), outDir: join(root, 'dist') });
  return { root, ...result };
}

test('each page points at its twins in the other languages', async () => {
  const { root } = await realBuild();
  const en = await readFile(join(root, 'dist', 'index.html'), 'utf8');
  const ru = await readFile(join(root, 'dist', 'ru', 'index.html'), 'utf8');
  const uk = await readFile(join(root, 'dist', 'uk', 'studio.html'), 'utf8');
  assert.match(en, /<link rel="alternate" hreflang="ru" href="\/ru\/index.html"/);
  assert.match(en, /<link rel="alternate" hreflang="uk" href="\/uk\/index.html"/);
  assert.match(ru, /<link rel="alternate" hreflang="en" href="\/index.html"/);
  assert.match(uk, /<link rel="alternate" hreflang="en" href="\/studio.html"/);
  // The switch in the header names all three and marks the page's own.
  assert.match(uk, /<a href="\/ru\/studio.html" hreflang="ru"[^>]*>RU<\/a>/);
  assert.match(uk, /<a href="\/uk\/studio.html" hreflang="uk"[^>]*aria-current="true">UK<\/a>/);
});

test('the Studio and the home window get their strings as JSON that parses', async () => {
  const { root } = await realBuild();
  for (const [rel, id] of [['ru/studio.html', 'st-strings'], ['uk/index.html', 'grid-strings'], ['studio.html', 'st-strings']]) {
    const html = await readFile(join(root, 'dist', rel), 'utf8');
    const json = new RegExp(`<script type="application/json" id="${id}">([^<]*)</script>`).exec(html)?.[1];
    assert.ok(json, `${rel} has no ${id}`);
    assert.ok(Object.keys(JSON.parse(json)).length > 10, `${rel} ${id} is nearly empty`);
  }
});

test('every internal link resolves to a file that was built', async () => {
  const { root, written } = await realBuild();
  const built = new Set(written.map((p) => p.replace(/\.html$/, '')));
  for (const rel of written) {
    const html = await readFile(join(root, 'dist', rel), 'utf8');
    // The page part of every root-relative link, including ones that end in #anchor.
    for (const [, href] of html.matchAll(/href="(\/[^"#]*)(?:#[^"]*)?"/g)) {
      // A file such as a stylesheet, font or picture must be in dist as it is.
      if (/\.(css|png|svg|woff2|js)$/.test(href)) {
        await readFile(join(root, 'dist', href)).catch(() => assert.fail(`${rel} links to ${href}, which is not in dist`));
        continue;
      }
      const target = href.replace(/^\//, '').replace(/\/$/, '').replace(/\.html$/, '') || 'index';
      assert.ok(built.has(target), `${rel} links to ${href}, which is not built`);
    }
  }
});

test('every page has a description for search results', async () => {
  const { root, written } = await realBuild();
  for (const rel of written) {
    const html = await readFile(join(root, 'dist', rel), 'utf8');
    assert.match(html, /<meta name="description" content="[^"]{20,}"/, `${rel} has no description`);
  }
});

test('the scripts that talk to Supabase carry the publishable key, never a secret one', async () => {
  for (const name of ['reviews.js', 'studio.js']) {
    const js = await readFile(join(import.meta.dirname, '..', 'src', 'static', name), 'utf8');
    const key = js.match(/PUBLISHABLE_KEY = '([^']+)'/)?.[1];
    assert.ok(key && key !== 'PASTE_PUBLISHABLE_KEY', `${name}: the key was never filled in`);
    assert.doesNotMatch(js, /sb_secret_|service_role/);
    assert.match(key, /^sb_publishable_/, name);
  }
});

// Strings are placed into HTML as they are, some inside attributes, so markup never belongs in them.
test('no string carries markup or a straight double quote', async () => {
  const strings = JSON.parse(await readFile(join(import.meta.dirname, '..', 'src', 'strings.json'), 'utf8'));
  for (const lang of LANGUAGES) {
    for (const [key, value] of Object.entries(strings[lang])) {
      assert.doesNotMatch(value, /[<>"]/, `${lang}.${key} contains < > or "`);
    }
  }
});

// Windows uses releases/latest/download/<name>, so the name must match what every release carries.
// Android is on Google Play, and the bot sells the plans.
test('the download and purchase links point where the apps and the bot live', async () => {
  const strings = JSON.parse(await readFile(join(import.meta.dirname, '..', 'src', 'strings.json'), 'utf8'));
  for (const lang of LANGUAGES) {
    assert.equal(strings[lang].downloadWindowsHref, 'https://github.com/lirenquinkk/rinq-site/releases/latest/download/rinq-setup.exe', `${lang} Windows`);
    assert.equal(strings[lang].playHref, 'https://play.google.com/store/apps/details?id=com.lirenquinkk.smartcalendar', `${lang} Google Play`);
    assert.equal(strings[lang].prBotHref, 'https://t.me/lirencalendarbot?start=pro', `${lang} buying Pro`);
  }
});

test('the prices on the plans page: Pro 150, Studio 200, Mix 300 Stars a month, a year is ten months', async () => {
  const html = await readFile(join(import.meta.dirname, '..', 'src', 'pages', 'pro.html'), 'utf8');
  assert.deepEqual([...html.matchAll(/data-month="(\d+)"/g)].map((m) => Number(m[1])), [150, 200, 300]);
  const js = await readFile(join(import.meta.dirname, '..', 'src', 'static', 'plans.js'), 'utf8');
  assert.match(js, /month \* 10/);
});
