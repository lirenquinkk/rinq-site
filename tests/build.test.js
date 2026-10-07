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

const BOTH = { en: { lang: 'en', hi: 'Hello' }, ru: { lang: 'ru', hi: 'Привет' } };

test('render substitutes known keys', () => {
  assert.equal(render('a {{ hi }} b', { hi: 'X' }), 'a X b');
});

test('render throws on an unknown key', () => {
  assert.throws(() => render('{{ nope }}', { hi: 'X' }), /nope/);
});

test('writes one file per page per language', async () => {
  const { src, out } = await fixture(BOTH, { 'index.html': '<p>{{ hi }}</p>' });
  const { written } = await buildSite({ srcDir: src, outDir: out });
  assert.deepEqual(written.sort(), ['index.html', 'ru/index.html']);
});

test('each language gets its own strings', async () => {
  const { src, out } = await fixture(BOTH, { 'index.html': '<p>{{ hi }}</p>' });
  await buildSite({ srcDir: src, outDir: out });
  assert.match(await readFile(join(out, 'index.html'), 'utf8'), /Hello/);
  assert.match(await readFile(join(out, 'ru', 'index.html'), 'utf8'), /Привет/);
});

test('base is empty for English and /ru for Russian', async () => {
  const { src, out } = await fixture(BOTH, { 'index.html': '<a href="{{ base }}/pro">p</a>' });
  await buildSite({ srcDir: src, outDir: out });
  assert.match(await readFile(join(out, 'index.html'), 'utf8'), /href="\/pro"/);
  assert.match(await readFile(join(out, 'ru', 'index.html'), 'utf8'), /href="\/ru\/pro"/);
});

test('a key missing from one language fails the build', async () => {
  const { src, out } = await fixture({ en: { lang: 'en', hi: 'Hello', only: 'x' }, ru: { lang: 'ru', hi: 'Привет' } }, { 'index.html': '<p>{{ hi }}</p>' });
  await assert.rejects(buildSite({ srcDir: src, outDir: out }), /only/);
});

test('LANGUAGES is english then russian', () => {
  assert.deepEqual(LANGUAGES, ['en', 'ru']);
});

// The real site, built once for the checks below.
async function realBuild() {
  const root = join(import.meta.dirname, '..');
  const result = await buildSite({ srcDir: join(root, 'src'), outDir: join(root, 'dist') });
  return { root, ...result };
}

test('each page points at its twin in the other language', async () => {
  const { root } = await realBuild();
  const en = await readFile(join(root, 'dist', 'index.html'), 'utf8');
  const ru = await readFile(join(root, 'dist', 'ru', 'index.html'), 'utf8');
  assert.match(en, /<link rel="alternate" hreflang="ru" href="\/ru\/index.html"/);
  assert.match(ru, /<link rel="alternate" hreflang="en" href="\/index.html"/);
});

test('every internal link resolves to a file that was built', async () => {
  const { root, written } = await realBuild();
  const built = new Set(written.map((p) => p.replace(/\.html$/, '')));
  for (const rel of written) {
    const html = await readFile(join(root, 'dist', rel), 'utf8');
    // The page part of every root-relative link, including ones that end in #anchor.
    for (const [, href] of html.matchAll(/href="(\/[^"#]*)(?:#[^"]*)?"/g)) {
      if (href.endsWith('.css') || href.endsWith('.png') || href.endsWith('.svg')) continue;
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

test('the waitlist script carries the publishable key, never a secret one', async () => {
  const js = await readFile(join(import.meta.dirname, '..', 'src', 'static', 'waitlist.js'), 'utf8');
  const key = js.match(/PUBLISHABLE_KEY = '([^']+)'/)?.[1];
  assert.ok(key && key !== 'PASTE_PUBLISHABLE_KEY', 'the key was never filled in');
  assert.doesNotMatch(js, /sb_secret_/);
  if (key.split('.').length === 3) {
    // An older-style key is a JWT; its payload names the role it grants.
    const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString());
    assert.equal(payload.role, 'anon', 'this JWT is not the anon key');
  } else {
    assert.match(key, /^sb_publishable_/);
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

// The buttons use releases/latest/download/<name>, so the names must match what every release carries.
test('the download buttons point at the latest release, by the names each release uses', async () => {
  const strings = JSON.parse(await readFile(join(import.meta.dirname, '..', 'src', 'strings.json'), 'utf8'));
  const base = 'https://github.com/lirenquinkk/rinq-site/releases/latest/download/';
  for (const lang of LANGUAGES) {
    assert.equal(strings[lang].downloadWindowsHref, `${base}rinq-setup.exe`, `${lang} Windows`);
    assert.equal(strings[lang].downloadAndroidHref, `${base}rinq-android.apk`, `${lang} Android`);
  }
});
