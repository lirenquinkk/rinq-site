// Turns one template per page plus one strings file into real HTML for each language. No
// dependencies: the whole templating is one regular expression, because the site is content and a
// framework would be more to maintain than the site itself.
import { readFile, writeFile, mkdir, readdir, rm, cp, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LANGUAGES = ['en', 'ru', 'uk'];
const LABELS = { en: 'EN', ru: 'RU', uk: 'UK' };
const NAMES = { en: 'English', ru: 'Русский', uk: 'Українська' };
const TOKEN = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
// {{ json:st }} becomes every string whose key starts with "st", as a JSON object, for the scripts that
// draw text themselves (the Studio, the app window on the home page). "<" is escaped, so the object can
// sit inside a <script> element.
const JSON_TOKEN = /\{\{\s*json:([a-zA-Z0-9_]+)\s*\}\}/g;

/** Substitutes every {{ key }} and {{ json:prefix }}. An unknown key is a mistake, not an empty string. */
export function render(template, values) {
  return template
    .replace(JSON_TOKEN, (_, prefix) => {
      const picked = Object.fromEntries(Object.entries(values).filter(([key]) => key.startsWith(prefix)));
      if (!Object.keys(picked).length) throw new Error(`no strings start with "${prefix}"`);
      return JSON.stringify(picked).replaceAll('<', '\\u003c');
    })
    .replace(TOKEN, (_, key) => {
      if (!(key in values)) throw new Error(`no string for "${key}"`);
      return values[key];
    });
}

/** Every key of `a` that `b` does not have, and the other way round. */
function missingKeys(a, b) {
  return [...Object.keys(a).filter((k) => !(k in b)), ...Object.keys(b).filter((k) => !(k in a))];
}

const baseOf = (lang) => (lang === 'en' ? '' : `/${lang}`);

export async function buildSite({ srcDir, outDir }) {
  const strings = JSON.parse(await readFile(join(srcDir, 'strings.json'), 'utf8'));
  for (const lang of LANGUAGES) {
    if (!strings[lang]) throw new Error(`strings.json has no "${lang}"`);
  }
  for (const lang of LANGUAGES.slice(1)) {
    const gaps = missingKeys(strings.en, strings[lang]);
    if (gaps.length) throw new Error(`these strings are not in every language (${lang}): ${gaps.join(', ')}`);
  }

  const layout = await readFile(join(srcDir, 'layout.html'), 'utf8');
  const pages = (await readdir(join(srcDir, 'pages'))).filter((name) => name.endsWith('.html'));
  await rm(outDir, { recursive: true, force: true });

  const written = [];
  for (const lang of LANGUAGES) {
    const base = baseOf(lang);
    for (const page of pages) {
      // A page called pro.html takes its title from title_pro and its description from desc_pro,
      // and falls back to the site's own when it has neither.
      const name = page.replace(/\.html$/, '');
      const others = LANGUAGES.filter((other) => other !== lang);
      const values = {
        ...strings[lang],
        base,
        lang,
        page: name,
        pageTitle: strings[lang][`title_${name}`] ?? strings[lang].siteTitle,
        metaDescription: strings[lang][`desc_${name}`] ?? strings[lang].metaDescription,
        // The same page in the other languages, for search engines and for the switch in the header.
        alternates: others.map((other) => `<link rel="alternate" hreflang="${other}" href="${baseOf(other)}/${page}" />`).join('\n    '),
        langLinks: LANGUAGES.map((other) => `<a href="${baseOf(other)}/${page}" hreflang="${other}" lang="${other}" title="${NAMES[other]}"${other === lang ? ' aria-current="true"' : ''}>${LABELS[other]}</a>`).join(''),
      };
      const body = render(await readFile(join(srcDir, 'pages', page), 'utf8'), values);
      const html = render(layout, { ...values, content: body });
      const left = html.match(TOKEN);
      if (left) throw new Error(`${lang}/${page} still has ${left[0]}`);
      const rel = lang === 'en' ? page : `${lang}/${page}`;
      const target = join(outDir, rel);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, html);
      written.push(rel.replaceAll('\\', '/'));
    }
  }

  // Everything in src/static (styles, images, icons) is copied beside the pages, once.
  const staticDir = join(srcDir, 'static');
  if (await stat(staticDir).then(() => true, () => false)) await cp(staticDir, outDir, { recursive: true });

  return { written };
}

// Running the file builds the real site; importing it does not.
if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const { written } = await buildSite({ srcDir: join(root, 'src'), outDir: join(root, 'dist') });
  console.log(`built ${written.length} pages`);
}
