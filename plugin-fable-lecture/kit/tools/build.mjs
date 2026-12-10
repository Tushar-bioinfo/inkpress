// Single-theme offline single-file HTML builder with KaTeX font auto-subsetting and __TEX_CACHE__.
// Refuses to write final HTML if plan or check reports any FAIL. Atomic rename (.tmp-<pid>).
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { planLecture } from './plan.mjs';
import { checkLecture } from './check.mjs';
import { assertSafeTree, assertSafeWritePath } from './safe.mjs';
import {
  KIT, needLecture, parseLectureSource, resolveTheme,
  wrapDataScript, stripJsComments, stripHtmlComments, logRun
} from './source.mjs';

const read = (p) => readFileSync(p, 'utf8');
const woff2Url = (p) => `data:font/woff2;base64,${readFileSync(p).toString('base64')}`;
const escapeScriptBody = (s) => String(s).replace(/<\/script/gi, '<\\/script');
const escHtml = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function buildDisplayFontCss() {
  const faces = [
    ['Big Shoulders Display', 900, 'big-shoulders-display-900.woff2'],
    ['Space Grotesk', 600, 'space-grotesk-600.woff2']
  ];
  return faces.map(([fam, wt, file]) =>
    `@font-face{font-family:'${fam}';font-style:normal;font-weight:${wt};font-display:swap;src:url("${woff2Url(join(KIT, 'vendor', 'fonts', file))}") format("woff2");}`
  ).join('\n');
}

/* Determine which KaTeX .woff2 font faces are required by the rendered KaTeX HTML + Chrome document.fonts */
function detectRequiredKatexFiles(texCache, usedKatexFonts = []) {
  const htmlAll = Object.values(texCache || {}).join('\n');
  if (!htmlAll.trim() && (!usedKatexFonts || !usedKatexFonts.length)) {
    return new Set();
  }
  const files = new Set(['KaTeX_Main-Regular.woff2', 'KaTeX_Math-Italic.woff2']);
  const add = (f) => files.add(f);

  // Match KaTeX class tokens against KaTeX CSS font rules
  if (/\b(?:mathit|textit)\b/.test(htmlAll)) add('KaTeX_Main-Italic.woff2');
  if (/\b(?:mathbf|textbf)\b/.test(htmlAll)) add('KaTeX_Main-Bold.woff2');
  if (/\bboldsymbol\b/.test(htmlAll)) { add('KaTeX_Math-BoldItalic.woff2'); add('KaTeX_Main-Bold.woff2'); }
  if (/\b(?:amsrm|mathbb|textbb)\b/.test(htmlAll)) add('KaTeX_AMS-Regular.woff2');
  if (/\bmathcal\b/.test(htmlAll)) add('KaTeX_Caligraphic-Regular.woff2');
  if (/\b(?:mathfrak|textfrak)\b/.test(htmlAll)) add('KaTeX_Fraktur-Regular.woff2');
  if (/\b(?:mathboldfrak|textboldfrak)\b/.test(htmlAll)) add('KaTeX_Fraktur-Bold.woff2');
  if (/\b(?:mathtt|texttt)\b/.test(htmlAll)) add('KaTeX_Typewriter-Regular.woff2');
  if (/\b(?:mathscr|textscr)\b/.test(htmlAll)) add('KaTeX_Script-Regular.woff2');
  if (/\b(?:mathsf|textsf)\b/.test(htmlAll)) add('KaTeX_SansSerif-Regular.woff2');
  if (/\b(?:mathboldsf|textboldsf)\b/.test(htmlAll)) add('KaTeX_SansSerif-Bold.woff2');
  if (/\b(?:mathitsf|textitsf)\b/.test(htmlAll)) add('KaTeX_SansSerif-Italic.woff2');
  if (/\b(?:size1|small-op|delim-size1)\b/.test(htmlAll)) add('KaTeX_Size1-Regular.woff2');
  if (/\b(?:size2|large-op)\b/.test(htmlAll)) add('KaTeX_Size2-Regular.woff2');
  if (/\bsize3\b/.test(htmlAll)) add('KaTeX_Size3-Regular.woff2');
  if (/\b(?:size4|delim-size4)\b/.test(htmlAll)) add('KaTeX_Size4-Regular.woff2');

  for (const uf of usedKatexFonts || []) {
    const [fam, st, wt] = String(uf).split(':');
    const isBold = wt === '700' || wt === 'bold';
    const isIt = st === 'italic';
    if (fam === 'KaTeX_Main') add(`KaTeX_Main-${isBold && isIt ? 'BoldItalic' : isBold ? 'Bold' : isIt ? 'Italic' : 'Regular'}.woff2`);
    else if (fam === 'KaTeX_Math') add(`KaTeX_Math-${isBold ? 'BoldItalic' : 'Italic'}.woff2`);
    else if (fam === 'KaTeX_AMS') add('KaTeX_AMS-Regular.woff2');
    else if (fam === 'KaTeX_Caligraphic') add(`KaTeX_Caligraphic-${isBold ? 'Bold' : 'Regular'}.woff2`);
    else if (fam === 'KaTeX_Fraktur') add(`KaTeX_Fraktur-${isBold ? 'Bold' : 'Regular'}.woff2`);
    else if (fam === 'KaTeX_SansSerif') add(`KaTeX_SansSerif-${isBold ? 'Bold' : isIt ? 'Italic' : 'Regular'}.woff2`);
    else if (fam === 'KaTeX_Script') add('KaTeX_Script-Regular.woff2');
    else if (fam === 'KaTeX_Typewriter') add('KaTeX_Typewriter-Regular.woff2');
    else if (/^KaTeX_Size[1-4]$/.test(fam)) add(`${fam}-Regular.woff2`);
  }
  return files;
}

function buildKatexCss(subsetFiles) {
  let css = read(join(KIT, 'vendor', 'katex', 'katex.min.css'));
  let fontCount = 0;
  css = css.replace(/@font-face\{[^}]*\}/g, (block) => {
    const m = block.match(/url\(fonts\/([^)]+\.woff2)\)/);
    const file = m && m[1];
    if (!file || (subsetFiles && !subsetFiles.has(file))) return '';
    fontCount++;
    return block.replace(/src:url\(fonts\/([^)]+\.woff2)\)\s*format\("woff2"\)(?:,url\(fonts\/[^)]+\)\s*format\("[^"]+"\))*/g,
      (_, f) => `src:url("${woff2Url(join(KIT, 'vendor', 'katex', 'fonts', f))}") format("woff2")`);
  });
  if (/url\(fonts\//i.test(css)) throw new Error('katex.min.css still contains relative fonts/ URLs');
  return { css, fontCount };
}

function stripCss(css) {
  return String(css || '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]+/gm, '').replace(/\n{2,}/g, '\n').trim();
}

function buildThemeCss(theme) {
  const tokenCss = read(join(KIT, 'booster', theme === 'night' ? 'tokens-night.css' : 'tokens-day.css'));
  let boosterCss = read(join(KIT, 'booster', 'booster.css'));
  if (theme === 'day') {
    boosterCss = boosterCss.replace(/\[data-theme="night"\][^{]*\{[^}]*\}\s*/g, '');
  }
  return { tokenCss, boosterCss };
}

/* Pre-render static TeX in pure Node VM when --skip-check was passed. */
function staticPreRenderTex(parsed, planRes) {
  const katexSrc = read(join(KIT, 'vendor', 'katex', 'katex.min.js'));
  const sandbox = { Math, JSON, Array, Object, Number, String, Boolean, RegExp, Error, console, isFinite, isNaN, parseFloat, parseInt };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(katexSrc, ctx, { filename: 'katex.min.js', timeout: 3000 });
  const katex = sandbox.katex;
  const symReg = (planRes && planRes.symbols) || {};
  const numbers = (planRes && planRes.numbers) || {};
  const localMacros = (planRes && planRes.macros) || {};
  const MACROS = {
    '\\sym': '\\htmlData{sym=#1}{#2}',
    '\\s': function (c) {
      const arg = c.consumeArgs(1)[0];
      let id = '';
      for (let i = arg.length - 1; i >= 0; i--) id += arg[i].text;
      return symReg[id] ? `\\htmlData{sym=${id}}{${symReg[id].tex || id}}` : id;
    },
    '\\yh': '\\hat{y}',
    '\\yc': '\\tilde{y}',
    '\\yhc': '\\tilde{\\hat{y}}',
    '\\norm': '\\lVert #1 \\rVert_2',
    '\\MSE': '\\mathrm{MSE}',
    ...localMacros
  };

  const cache = {};
  const repNum = (s) => String(s || '').replace(/@([A-Z][A-Z0-9_]*)@/g, (m, k) => (numbers[k] != null ? String(numbers[k]) : m));
  const addB = (src, disp) => {
    if (!src || !src.trim()) return;
    const key = `B:${disp ? 'D:' : 'I:'}${src}`;
    if (cache[key]) return;
    cache[key] = katex.renderToString(src, { displayMode: !!disp, throwOnError: false, output: 'html', trust: true, strict: 'ignore', macros: { ...MACROS } });
  };

  const body = stripHtmlComments(parsed.bodyHtml).replace(/<script\b[\s\S]*?<\/script>/gi, '');
  for (const m of body.matchAll(/\bdata-tex\s*=\s*["']([^"']+)["']/gi)) {
    const around = body.slice(Math.max(0, m.index - 80), m.index + m[0].length + 80);
    const disp = /\bdata-display\s*=\s*["']true["']/i.test(around);
    addB(repNum(m[1]), disp);
  }
  const plainChunks = body.replace(/<[^>]+>/g, '\n');
  for (const m of plainChunks.matchAll(/\$\$([\s\S]+?)\$\$|\$([^\n$]+?)\$/g)) {
    const disp = m[1] != null;
    addB(repNum(disp ? m[1] : m[2]), disp);
  }
  for (const e of Object.values(symReg)) {
    if (e && e.tex) addB(e.tex, false);
    for (const field of [e && e.name, e && e.role, e && e.foot]) {
      if (typeof field === 'string') {
        for (const dm of field.matchAll(/\$([^$]+)\$/g)) addB(dm[1], false);
      }
    }
  }
  // Check whether pageCode likely generates dynamic TeX inside live() or input handlers
  const pageClean = stripJsComments(parsed.pageCode || '');
  const hasDynamicTex = /(?:live\s*[:(]|addEventListener\s*\(\s*['"]input|onInput)/.test(pageClean) &&
    /(?:L\.eq\s*\(|B\.tex\s*\(|Booster\.tex\s*\(|katex\.render)/.test(pageClean);

  return { texCache: cache, hasDynamicTex };
}

/* Ephemeral preview bundle for check.mjs: keeps raw defects unstripped so Chrome audit catches them. */
export function buildPreviewHtml(fp, opts = {}) {
  const parsed = opts.parsed || parseLectureSource(read(fp.file), fp.file);
  const theme = opts.theme || resolveTheme(opts.theme, parsed.brief.theme);
  const paper = theme === 'night' ? 'pitch' : 'soft-cream';
  const { tokenCss, boosterCss } = buildThemeCss(theme);
  const katexCssRes = buildKatexCss(null);

  const extLinks = (parsed.externalTags || []).filter((t) => /^<link\b/i.test(t));
  const extOther = (parsed.externalTags || []).filter((t) => !/^<link\b/i.test(t));

  const styles = [
    `<style data-inlined="fonts">\n${buildDisplayFontCss()}\n</style>`,
    `<style data-inlined="katex.min.css">\n${katexCssRes.css}\n</style>`,
    `<style data-inlined="tokens-${theme}.css">\n${tokenCss}\n</style>`,
    `<style data-inlined="booster.css">\n${boosterCss}\n</style>`,
    ...parsed.extraStyles.map((s, i) => `<style data-inlined="extra-${i}">\n${s}\n</style>`),
    ...extLinks
  ].join('\n');

  const runtime = [
    'katex/katex.min.js',
    'kernel/fable.js',
    'kernel/kit.js',
    'kernel/bio.js',
    'looks/riso/theme.js',
    'booster/booster.js'
  ].map((rel) => {
    const p = rel.startsWith('katex/') ? join(KIT, 'vendor', rel) : join(KIT, rel);
    return `<script data-inlined="${rel}">\n${escapeScriptBody(read(p))}\n</script>`;
  }).join('\n');

  const dataBlock = parsed.dataCode
    ? `<script data-inlined="data">\n${escapeScriptBody(wrapDataScript(parsed.dataCode))}\n</script>`
    : '';
  const extraBlocks = parsed.extraScripts.map((s, i) =>
    `<script data-inlined="extra-${i}">\n${escapeScriptBody(s.code)}\n</script>`
  ).join('\n');
  const pageBlock = parsed.pageCode
    ? `<script data-inlined="page">\n${escapeScriptBody(parsed.pageCode)}\n</script>`
    : '';

  return read(join(KIT, 'shell.html'))
    .replaceAll('__PAPER__', () => paper)
    .replaceAll('__THEME__', () => theme)
    .replaceAll('__TITLE__', () => escHtml(parsed.title))
    .replaceAll('__STYLES__', () => styles)
    .replaceAll('__BODY__', () => parsed.bodyHtml)
    .replaceAll('__RUNTIME__', () => runtime + (extraBlocks ? '\n' + extraBlocks : '') + (extOther.length ? '\n' + extOther.join('\n') : ''))
    .replaceAll('__DATA__', () => dataBlock)
    .replaceAll('__PAGE__', () => pageBlock);
}

const KATEX_SHIM = `window.katex={renderToString:function(s,o){var c=window.__TEX_CACHE__||{};var k='K:'+(o&&o.displayMode?'D:':'I:')+s;if(Object.prototype.hasOwnProperty.call(c,k))return c[k];return '<span class="tex-fallback">'+String(s).replace(/[&<>"]/g,function(m){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]);})+'</span>';}};`;

export async function buildLecture(fp, o = {}) {
  const t0 = Date.now();
  needLecture(fp);
  assertSafeTree(fp.out);
  assertSafeWritePath(fp.built);

  const parsed = parseLectureSource(read(fp.file), fp.file);
  const theme = resolveTheme(o.theme, parsed.brief.theme);

  // 1. Always run plan first
  const planRes = await planLecture(fp, { ...o, theme });
  if (!planRes.ok) {
    throw new Error(`plan failed with ${planRes.fails.length} error(s) — refusing to write ${fp.built} | fix: resolve plan errors first`);
  }

  // 2. Run check unless --skip-check
  let checkRes = null;
  if (!o.skipCheck) {
    checkRes = await checkLecture(fp, { ...o, theme });
    if (!checkRes.ok) {
      throw new Error(`check failed with ${checkRes.fails.length} error(s) — refusing to write ${fp.built} | fix: resolve check errors first`);
    }
  }

  // 3. Determine TeX cache, font subsetting, and katex.min.js omission
  let texCache = {}, usedKatexFonts = [], hasDynamicTex = true;
  if (checkRes) {
    texCache = checkRes.texCache || {};
    usedKatexFonts = checkRes.usedKatexFonts || [];
    hasDynamicTex = !!checkRes.hasDynamicTex;
  } else {
    const st = staticPreRenderTex(parsed, planRes);
    texCache = st.texCache;
    hasDynamicTex = st.hasDynamicTex;
  }

  const keepKatex = !!o.keepKatex || hasDynamicTex;
  const subsetFiles = detectRequiredKatexFiles(texCache, usedKatexFonts);
  const katexCssRes = buildKatexCss(subsetFiles);
  const { tokenCss, boosterCss } = buildThemeCss(theme);
  const paper = theme === 'night' ? 'pitch' : 'soft-cream';

  const styles = [
    `<style data-inlined="fonts">\n${buildDisplayFontCss()}\n</style>`,
    katexCssRes.fontCount > 0 ? `<style data-inlined="katex.min.css">\n${katexCssRes.css}\n</style>` : '',
    `<style data-inlined="tokens-${theme}.css">\n${stripCss(tokenCss)}\n</style>`,
    `<style data-inlined="booster.css">\n${stripCss(boosterCss)}\n</style>`,
    ...parsed.extraStyles.map((s, i) => `<style data-inlined="extra-${i}">\n${s}\n</style>`)
  ].filter(Boolean).join('\n');

  const needBio = /\bFable\.bio\b|\bX\.B\b/.test(parsed.pageCode);
  const kernelFiles = ['kernel/fable.js', 'kernel/kit.js', ...(needBio ? ['kernel/bio.js'] : []), 'looks/riso/theme.js', 'booster/booster.js'];

  const runtimeParts = [
    `<script data-inlined="tex-cache">\nwindow.__TEX_CACHE__=${escapeScriptBody(JSON.stringify(texCache))};\n${keepKatex ? '' : KATEX_SHIM}\n</script>`,
    ...(keepKatex ? [`<script data-inlined="katex.min.js">\n${escapeScriptBody(read(join(KIT, 'vendor', 'katex', 'katex.min.js')))}\n</script>`] : []),
    ...kernelFiles.map((rel) => `<script data-inlined="${rel}">\n${escapeScriptBody(stripJsComments(read(join(KIT, rel))))}\n</script>`)
  ];

  const extraBlocks = parsed.extraScripts.map((s, i) =>
    `<script data-inlined="extra-${i}">\n${escapeScriptBody(stripJsComments(s.code))}\n</script>`
  ).join('\n');
  const dataBlock = parsed.dataCode
    ? `<script data-inlined="data">\n${escapeScriptBody(wrapDataScript(parsed.dataCode))}\n</script>`
    : '';
  const pageBlock = parsed.pageCode
    ? `<script data-inlined="page">\n${escapeScriptBody(parsed.pageCode)}\n</script>`
    : '';

  const html = read(join(KIT, 'shell.html'))
    .replaceAll('__PAPER__', () => paper)
    .replaceAll('__THEME__', () => theme)
    .replaceAll('__TITLE__', () => escHtml(parsed.title))
    .replaceAll('__STYLES__', () => styles)
    .replaceAll('__BODY__', () => parsed.bodyHtml)
    .replaceAll('__RUNTIME__', () => runtimeParts.join('\n') + (extraBlocks ? '\n' + extraBlocks : ''))
    .replaceAll('__DATA__', () => dataBlock)
    .replaceAll('__PAGE__', () => pageBlock);

  // 4. Final offline & single-theme integrity assertions before atomic write
  const guards = [
    ['external <link>', /<link\b[^>]*\bhref\s*=\s*["']\s*https?:/i],
    ['external <script>', /<script\b[^>]*\bsrc\s*=\s*["']\s*https?:/i],
    ['external <img>', /<img\b[^>]*\bsrc\s*=\s*["']\s*https?:/i],
    ['external CSS url()', /url\(\s*["']?\s*https?:/i],
    ['external @import', /@import\s+(?:url\()?\s*["']?\s*https?:/i],
    ['un-inlined stylesheet', /<link\b[^>]*\brel\s*=\s*["']stylesheet["']/i],
    ['un-inlined <script src>', /<script\b[^>]*\bsrc\s*=/i],
    ['switch-strip leaked', /\bswitch-strip\b/],
    ['data-set-paper leaked', /\bdata-set-paper\s*=/i],
    ['data-set-eq leaked', /\bdata-set-eq\s*=/i],
    ['relative KaTeX url(fonts/)', /url\(fonts\//i],
    ['unused theme CSS leaked', theme === 'day' ? /\[data-paper="pitch"\]/ : /\[data-paper="soft-cream"\]/]
  ];
  for (const [name, re] of guards) {
    if (re.test(html)) throw new Error(`Build verification failed: ${name}`);
  }
  if (!/--eq-bump:\s*4px\b/.test(html)) throw new Error('Build verification failed: --eq-bump: 4px not locked');

  mkdirSync(fp.out, { recursive: true });
  const tmp = `${fp.built}.tmp-${process.pid}`;
  writeFileSync(tmp, html, 'utf8');
  renameSync(tmp, fp.built);

  const bytes = Buffer.byteLength(html, 'utf8');
  const kb = +(bytes / 1024).toFixed(1);
  const ms = Date.now() - t0;

  logRun(fp.out, {
    cmd: 'build', theme, ok: true, kb, katexJs: keepKatex, katexFonts: katexCssRes.fontCount,
    texCached: Object.keys(texCache).length, ms
  });

  console.log(`Built ${fp.built} (theme: ${theme}, ${ms} ms)`);
  console.log(`  ${kb} KB | katex.min.js: ${keepKatex ? 'bundled' : 'omitted (__TEX_CACHE__)'} | katex fonts: ${katexCssRes.fontCount}/20 | display fonts: 2 | external refs: 0`);

  return {
    ok: true,
    out: fp.built,
    theme,
    bytes,
    kb,
    keepKatex,
    katexFonts: katexCssRes.fontCount,
    texCached: Object.keys(texCache).length,
    ms
  };
}
