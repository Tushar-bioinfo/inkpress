// Shared lecture source parser, VM data verifier, theme resolver, and JS minifier.
// Zero dependencies. Used by plan.mjs, check.mjs, and build.mjs.
import { existsSync, mkdirSync, readFileSync, appendFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import vm from 'node:vm';
import { PLUGIN, UsageError, assertSafeWritePath } from './safe.mjs';

export const KIT = join(PLUGIN, 'kit');

export function lecturePaths(dir, id) {
  if (!id || !/^[\w-]+$/.test(id)) {
    throw new UsageError(`lecture id "${id || ''}" must be letters, digits, - or _ | fix: pass a valid lecture id`);
  }
  const out = join(dir, 'out', id);
  return {
    dir,
    id,
    file: join(dir, 'lectures', `${id}.html`),
    out,
    built: join(out, `${id}.html`),
    preview: join(out, '.preview.html'),
    prose: join(out, 'prose.md'),
    meta: join(out, '.check-meta.json'),
    runLog: join(out, 'run.jsonl')
  };
}

export function needLecture(fp) {
  if (!existsSync(fp.file)) {
    throw new UsageError(`no lecture ${fp.file} | fix: run fable-lecture new ${fp.id}, or cp "$(fable-lecture example visium-corr)" lectures/`);
  }
}

/* Strip JS comments (// and /* * /) while keeping string and template literals intact. */
export function stripJsComments(src) {
  let out = '', i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i], nx = src[i + 1];
    if (ch === '/' && nx === '/') {
      const e = src.indexOf('\n', i);
      if (e < 0) { i = n; break; }
      out += '\n';
      i = e + 1;
      continue;
    }
    if (ch === '/' && nx === '*') {
      const e = src.indexOf('*/', i + 2);
      const block = e < 0 ? src.slice(i) : src.slice(i, e + 2);
      const newlines = (block.match(/\n/g) || []).length;
      out += '\n'.repeat(newlines);
      i = e < 0 ? n : e + 2;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      let j = i + 1;
      while (j < n && src[j] !== ch) {
        if (src[j] === '\\') j++;
        else if (ch !== '`' && src[j] === '\n') break;
        j++;
      }
      j = Math.min(n, j + 1);
      out += src.slice(i, j);
      i = j;
      continue;
    }
    out += ch;
    i++;
  }
  return out.replace(/^[ \t]+/gm, '').replace(/\n{2,}/g, '\n');
}

export function stripHtmlComments(src) {
  return String(src).replace(/<!--[\s\S]*?-->/g, '');
}

export function parseBrief(html) {
  const brief = {};
  const comments = [...String(html).matchAll(/<!--([\s\S]*?)-->/g)];
  for (const m of comments) {
    const raw = m[1];
    if (!/\bbrief\s*:/i.test(raw)) continue;
    const lines = raw.replace(/\r/g, '').split('\n');
    let active = false;
    let curKey = null;
    for (const line of lines) {
      const t = line.trim();
      if (!active) {
        if (/^brief\s*:/i.test(t)) active = true;
        continue;
      }
      if (!t) continue;
      const kv = t.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*)$/);
      if (kv) {
        curKey = kv[1].trim().toLowerCase();
        brief[curKey] = kv[2].trim();
      } else if (curKey) {
        brief[curKey] = `${brief[curKey]} ${t}`.trim();
      }
    }
    break;
  }
  return brief;
}

export function decodeEntities(s) {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function parseAttrs(str) {
  const out = {};
  const rx = /([\w:-]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m;
  while ((m = rx.exec(str))) {
    out[m[1].toLowerCase()] = m[2] != null ? decodeEntities(m[2]) : (m[3] != null ? decodeEntities(m[3]) : (m[4] != null ? decodeEntities(m[4]) : ''));
  }
  return out;
}

export function resolveTheme(cliTheme, briefTheme) {
  const raw = cliTheme || process.env.FABLE_LECTURE_THEME || briefTheme || 'day';
  const t = String(raw).trim().toLowerCase();
  if (t !== 'day' && t !== 'night') {
    throw new UsageError(`invalid theme "${raw}" (expected day or night) | fix: pass --theme day or --theme night`);
  }
  return t;
}

const KIT_ASSET_RE = /(?:katex\.min\.(?:css|js)|tokens(?:-(?:day|night))?\.css|booster\.(?:css|js)|kernel\/(?:fable|kit|bio|svg-lint)\.js|looks\/riso\/theme\.js)/i;

export function parseLectureSource(html, filePath) {
  const src = String(html);
  const srcDir = dirname(resolve(filePath));
  const brief = parseBrief(src);
  const isFullDoc = /<!doctype\b|<html\b|<body\b/i.test(src);

  const scriptTags = [];
  const styleTags = [];
  const linkTags = [];
  const externalTags = [];

  let work = src;
  // Extract <link ...>
  work = work.replace(/<link\b([^>]*)>/gi, (full, attrsRaw) => {
    const attrs = parseAttrs(attrsRaw);
    linkTags.push({ full, attrs });
    if (attrs.href && /^(https?:)?\/\//i.test(attrs.href)) {
      externalTags.push(full);
      return '';
    }
    if (isFullDoc) return '';
    return full;
  });
  // Extract <style ...>...</style>
  work = work.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, (full, attrsRaw, content) => {
    styleTags.push({ full, attrs: parseAttrs(attrsRaw), content });
    return '';
  });
  // Extract <script ...>...</script>
  work = work.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (full, attrsRaw, content) => {
    scriptTags.push({ full, attrs: parseAttrs(attrsRaw), content });
    return '';
  });

  // Extract body fragment
  let bodyHtml = work;
  const titleMatch = work.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (isFullDoc) {
    const bm = work.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    bodyHtml = bm ? bm[1] : work.replace(/<!doctype[^>]*>/i, '').replace(/<\/?(?:html|head|body)[^>]*>/gi, '').replace(/<meta\b[^>]*>/gi, '').replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, '');
  }
  // Remove brief comment from bodyHtml so it is not shipped into built HTML
  bodyHtml = bodyHtml.replace(/<!--[\s\S]*?\bbrief\s*:[\s\S]*?-->\s*/gi, '').trim();

  // Separate data script, page script, and extra scripts
  let dataCode = '';
  let dataFile = null;
  let pageCode = '';
  const extraScripts = [];
  const externalUrls = [];

  for (const s of scriptTags) {
    const kind = (s.attrs['data-fable'] || '').toLowerCase();
    const srcRef = s.attrs.src;
    if (srcRef && /^(https?:)?\/\//i.test(srcRef)) {
      externalUrls.push(srcRef);
      externalTags.push(s.full);
    }
    if (kind === 'data') {
      if (srcRef && !/^(https?:)?\/\//i.test(srcRef)) {
        dataFile = resolve(srcDir, srcRef.split(/[?#]/)[0]);
        if (!existsSync(dataFile)) throw new UsageError(`missing data script ${dataFile} | fix: check <script data-fable="data" src="...">`);
        dataCode = readFileSync(dataFile, 'utf8');
      } else {
        dataCode = s.content;
      }
    } else if (kind === 'page') {
      pageCode = s.content;
    } else if (srcRef) {
      if (!KIT_ASSET_RE.test(srcRef) && !/^(https?:)?\/\//i.test(srcRef)) {
        const p = resolve(srcDir, srcRef.split(/[?#]/)[0]);
        if (existsSync(p)) extraScripts.push({ file: p, code: readFileSync(p, 'utf8') });
      }
    } else if (s.content && s.content.trim()) {
      extraScripts.push({ file: null, code: s.content });
    }
  }

  for (const l of linkTags) {
    const href = l.attrs.href || '';
    if (/^(https?:)?\/\//i.test(href)) externalUrls.push(href);
  }
  const imgMatches = [...src.matchAll(/<(?:img|source|video|audio|iframe)\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)];
  for (const m of imgMatches) {
    if (/^(https?:)?\/\//i.test(m[1])) externalUrls.push(m[1]);
  }
  for (const st of styleTags) {
    for (const um of st.content.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)|@import\s+(?:url\()?\s*["']?([^"';)]+)/gi)) {
      const u = um[1] || um[2];
      if (u && /^(https?:)?\/\//i.test(u)) externalUrls.push(u);
    }
  }

  // Also check brief `series:` / `use:`
  const useFiles = [];
  if (brief.series && /^[\w-]+$/.test(brief.series)) {
    const sh = resolve(srcDir, '..', 'series', `${brief.series}-shared.js`);
    if (existsSync(sh)) useFiles.push(sh);
  }
  if (brief.use) {
    for (const u of brief.use.split(',').map((x) => x.trim()).filter(Boolean)) {
      const p = resolve(srcDir, u);
      if (existsSync(p)) useFiles.push(p);
    }
  }
  for (const uf of useFiles) {
    extraScripts.unshift({ file: uf, code: readFileSync(uf, 'utf8') });
  }

  // Fallback for legacy un-tagged page scripts
  if (!pageCode && extraScripts.length) {
    const idx = extraScripts.findIndex((s) => /\bBooster\s*\.\s*(?:boot|init)\b/.test(s.code));
    if (idx >= 0) {
      pageCode = extraScripts.splice(idx, 1)[0].code;
    }
  }

  // Extract <article ...> attributes
  const artMatch = bodyHtml.match(/<article\b([^>]*)>/i) || bodyHtml.match(/<main\b([^>]*)>/i);
  const articleAttrs = artMatch ? parseAttrs(artMatch[1]) : {};
  const title = articleAttrs['data-title'] || (titleMatch ? decodeEntities(titleMatch[1]).trim() : '') || brief.question || fpTitleFallback(filePath);

  return {
    raw: src,
    filePath: resolve(filePath),
    srcDir,
    brief,
    isFullDoc,
    title,
    articleAttrs,
    bodyHtml,
    dataCode: dataCode.trim(),
    dataFile,
    pageCode: pageCode.trim(),
    extraStyles: styleTags.map((s) => s.content),
    extraScripts,
    externalUrls: [...new Set(externalUrls)],
    externalTags
  };
}

function fpTitleFallback(filePath) {
  return String(filePath || 'Lecture').replace(/^.*\//, '').replace(/\.html$/i, '');
}

export function wrapDataScript(code) {
  const c = String(code || '').trim();
  if (!c) return '';
  return `;(function () {\n'use strict';\nvar __ret = (function () {\n${c}\n})();\nif (__ret !== undefined && window.DATA === undefined) window.DATA = __ret;\n})();`;
}

export class DataError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function evalDataSandbox(code, filename = 'lecture-data.js', extraScripts = []) {
  if (!code || !String(code).trim()) {
    throw new DataError('missingData', 'missing <script data-fable="data"> block | fix: add <script data-fable="data"> returning { ..., verify(d) { ... } }</script>');
  }
  const safeMath = Object.create(Math);
  Object.defineProperty(safeMath, 'random', {
    value: () => { throw new DataError('randomData', 'Math.random() is forbidden in <script data-fable="data"> | fix: use deterministic numbers or Fable.rng(seed)'); },
    enumerable: false
  });
  const sandbox = {
    Math: safeMath,
    JSON, Array, Object, Number, String, Boolean, Date, RegExp, Error, TypeError, RangeError, Map, Set,
    isFinite, isNaN, parseFloat, parseInt, encodeURIComponent, decodeURIComponent,
    console: { log() {}, warn() {}, error() {} }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);

  for (const s of extraScripts) {
    if (!s || !s.code) continue;
    try {
      vm.runInContext(s.code, ctx, { filename: s.file || 'shared.js', timeout: 2000 });
    } catch (e) {
      if (e instanceof DataError) throw e;
      throw new DataError('dataVerify', `shared script threw: ${e.message}`);
    }
  }

  try {
    vm.runInContext(wrapDataScript(code), ctx, { filename, timeout: 2000 });
  } catch (e) {
    if (e instanceof DataError) throw e;
    if (/Math\.random\(\) is forbidden/.test(e.message)) throw new DataError('randomData', e.message);
    throw new DataError('dataVerify', `data script threw: ${e.message}`);
  }

  let data = sandbox.window.DATA;
  if (!data) {
    // Fallback: look for UMD named export with .verify on window
    const builtinKeys = new Set(['Math', 'JSON', 'Array', 'Object', 'Number', 'String', 'Boolean', 'Date', 'RegExp', 'Error', 'TypeError', 'RangeError', 'Map', 'Set', 'isFinite', 'isNaN', 'parseFloat', 'parseInt', 'encodeURIComponent', 'decodeURIComponent', 'console', 'window', 'self', 'globalThis']);
    for (const k of Object.keys(sandbox)) {
      if (!builtinKeys.has(k) && sandbox[k] && typeof sandbox[k] === 'object' && typeof sandbox[k].verify === 'function') {
        data = sandbox[k];
        break;
      }
    }
  }
  if (!data || typeof data !== 'object') {
    throw new DataError('missingData', 'data script did not return an object or set window.DATA | fix: return { ..., verify(d) { ... } } from <script data-fable="data">');
  }
  if (typeof data.verify !== 'function') {
    throw new DataError('missingVerify', 'DATA.verify(d) is missing | fix: export a verify(d) function inside <script data-fable="data">');
  }

  let report;
  try {
    report = data.verify(data);
  } catch (e) {
    if (e instanceof DataError) throw e;
    throw new DataError('dataVerify', `DATA.verify() threw: ${e.message}`);
  }
  if (report && typeof report === 'object' && report.errors > 0) {
    throw new DataError('dataVerify', `DATA.verify() reported ${report.errors} errors`);
  }
  return { data, report: report || { checks: 1, errors: 0 } };
}

export function logRun(outDir, entry) {
  const file = join(outDir, 'run.jsonl');
  assertSafeWritePath(file);
  mkdirSync(outDir, { recursive: true });
  appendFileSync(file, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');
}
