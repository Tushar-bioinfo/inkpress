#!/usr/bin/env node
// Bundle one lesson and its player into ONE self-contained HTML file (no network, works from file:// and
// inside a sandboxed iframe). All scripts are inlined; KaTeX css and kernel/fonts.css are inlined with every
// font as a base64 woff2 data: URI (woff/ttf fallbacks are dropped).
//   node tools/bundle.mjs <lesson> [--themes press,pressnight]   -> dist/<lesson>.html
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const lesson = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--themes');
if (!lesson || !/^[\w-]+$/.test(lesson)) { console.error('usage: node tools/bundle.mjs <lesson> [--themes press,pressnight]'); process.exit(2); }
const ti = argv.indexOf('--themes');
let themes = (ti >= 0 ? argv[ti + 1] : 'press,pressnight').split(',').filter(Boolean);
const lessonFile = join(ROOT, 'lessons', lesson + '.js');
if (!existsSync(lessonFile)) { console.error('no file lessons/' + lesson + '.js'); process.exit(2); }

/* themes: keep those that exist; pressnight needs press loaded first; fall back to plate */
const themeFile = (t) => join(ROOT, 'directions', t, 'theme.js');
if (themes.includes('pressnight') && !themes.includes('press')) themes.unshift('press');
themes.sort((a, b) => (a === 'press' ? -1 : b === 'press' ? 1 : 0));
const missing = themes.filter((t) => !existsSync(themeFile(t)));
themes = themes.filter((t) => existsSync(themeFile(t)));
if (missing.length) console.log('note: no theme file for ' + missing.join(', ') + ' (skipped)');
if (!themes.length) { themes = ['plate']; console.log('note: falling back to theme plate'); }

const inlineJs = (src) => {
  if (/<!--/.test(src)) throw new Error('a script contains "<!--"; inlining it could break the page');
  return src.replace(/<\/script/gi, '<\\/script');
};
const script = (code, note) => `<script>/* ${note} */\n${inlineJs(code)}\n</script>`;

/* css: every url(...) inside @font-face becomes a woff2 data URI; non-woff2 fallbacks are dropped */
function inlineCss(file) {
  const dir = dirname(file);
  let css = readFileSync(file, 'utf8');
  css = css.replace(/src\s*:\s*([^;}]+)/g, (all, list) => {
    const urls = [...list.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map((m) => m[1]);
    if (!urls.length) return all;
    const w2 = urls.find((u) => /\.woff2(\?|#|$)/.test(u));
    if (!w2) throw new Error('no woff2 in ' + file + ': ' + list);
    const path = resolve(dir, w2.replace(/[?#].*$/, ''));
    const b64 = readFileSync(path).toString('base64');
    return `src:url(data:font/woff2;base64,${b64}) format("woff2")`;
  });
  const left = [...css.matchAll(/url\(\s*['"]?(?!data:)([^'")]+)/g)].map((m) => m[1]);
  if (left.length) throw new Error('external url() left in ' + file + ': ' + left.slice(0, 3).join(', '));
  return css;
}

let html = readFileSync(join(ROOT, 'lesson.html'), 'utf8');
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, href) => `<style>/* ${href.split('/').pop()} */\n${inlineCss(join(ROOT, href))}\n</style>`);
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) => script(readFileSync(join(ROOT, src), 'utf8'), src.split('/').pop()));
const payload = [
  script(`window.FABLE_BUNDLE = ${JSON.stringify({ lesson, themes, built: new Date().toISOString() })};`, 'bundle info'),
  ...themes.map((t) => script(readFileSync(themeFile(t), 'utf8'), 'directions/' + t + '/theme.js')),
  script(readFileSync(lessonFile, 'utf8'), 'lessons/' + lesson + '.js')
].join('\n');
if (!html.includes('<!--fable:bundle-->')) throw new Error('lesson.html has no <!--fable:bundle--> marker');
html = html.replace('<!--fable:bundle-->', () => payload);
html = html.replace('<title>Fable lesson</title>', () => `<title>${lesson} · Fable lesson</title>`);

mkdirSync(join(ROOT, 'dist'), { recursive: true });
const out = join(ROOT, 'dist', lesson + '.html');
writeFileSync(out, html);

/* checks: no src/href to files, no non-data url(), list every http string (namespaces are not requests) */
const srcs = [...html.matchAll(/\s(?:src|href)=["'](?!data:|#)([^"']+)["']/g)].map((m) => m[1]);
const urls = [...html.matchAll(/url\(\s*['"]?(?!data:)([^'")]*)/g)].map((m) => m[1]).filter((u) => u && !u.startsWith('#'));
const https = [...new Set([...html.matchAll(/https?:\/\/[^\s"'`)<>\\]+/g)].map((m) => m[0]))];
const mb = statSync(out).size / 1048576;
console.log(`wrote dist/${lesson}.html  ${mb.toFixed(2)} MB  themes: ${themes.join(', ')}`);
console.log(`src/href attributes to files: ${srcs.length}${srcs.length ? '  ' + srcs.slice(0, 5).join(' ') : ''}`);
console.log(`url() not data: : ${urls.length}${urls.length ? '  ' + urls.slice(0, 5).join(' ') : ''}`);
console.log(`http strings (${https.length}): ${https.join('  ')}`);
if (mb >= 4) console.log('WARNING: over the 4 MB target');
