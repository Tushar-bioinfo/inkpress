// Static verifier, referential/theme/profile linter, and prose.md emitter (< 1s, pure Node, zero Chrome).
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import vm from 'node:vm';
import { STALE_PHRASES } from './lingo.mjs';
import { readProfile, extractProfile, profileHint } from './profile.mjs';
import { assertSafeTree, assertSafeWritePath } from './safe.mjs';
import {
  needLecture, parseLectureSource, evalDataSandbox, DataError,
  decodeEntities, stripHtmlComments, stripJsComments, logRun, resolveTheme
} from './source.mjs';

function htmlToText(h) {
  return decodeEntities(
    String(h || '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/(?:p|div|li|h[1-6]|tr|figcaption|aside|blockquote)>/gi, ' ')
      .replace(/<\/?[a-zA-Z][a-zA-Z0-9:-]*(?:\s[^<>]*?)?\/?>/g, ' ')
  ).replace(/\s+/g, ' ').trim();
}

function addIssue(list, rule, msg, fix, extra = {}) {
  list.push({ rule, msg, fix, ...extra });
}

/* Mock-DOM evaluation of <script data-fable="page"> to extract static numbers, symbols, and figure declarations. */
function evalPageMeta(parsed, dataObj) {
  if (!parsed.pageCode) return { numbers: {}, symbols: {}, figures: {}, macros: {}, bootError: null };
  const dummyEl = () => ({
    style: { setProperty() {}, removeProperty() {} },
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute() {}, removeAttribute() {}, getAttribute() { return ''; },
    hasAttribute() { return false; },
    appendChild() {}, insertBefore() {}, removeChild() {},
    addEventListener() {}, querySelector() { return dummyEl(); }, querySelectorAll() { return []; },
    closest() { return null; }, getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; },
    innerHTML: '', textContent: '', value: '1', min: '0', max: '1', step: '0.1', children: [], childNodes: []
  });

  const captured = { numbers: {}, symbols: {}, figures: {}, macros: {}, bootError: null };
  const figHandles = {};

  function fmt(v, d) {
    if (v == null || !isFinite(+v)) return '—';
    let s = (+v).toFixed(d == null ? 2 : d);
    if (/^-0(?:\.0+)?$/.test(s)) s = s.slice(1);
    return s.replace('-', '−');
  }

  const B = {
    figs: figHandles,
    fmt,
    PAPERS: [], GLOWS: [],
    inks() { return { paper: '#EFE4CC', ink: '#3D2DA8', accent: '#FF4F8B', night: false }; },
    init() {},
    macros(m) { if (m && typeof m === 'object') Object.assign(captured.macros, m); },
    symbols(s) { if (s && typeof s === 'object') Object.assign(captured.symbols, s); return captured.symbols; },
    figure(host, opts) {
      const spec = Object.assign({ host }, opts || {});
      const id = spec.id || String(host).replace(/^#fig-/, '');
      captured.figures[id] = spec;
      const h = { id, state: Object.assign({}, spec.state || {}), update(p) { if (typeof p === 'object') Object.assign(h.state, p); }, redraw() {}, light() {}, hover() {}, cam() { return { yaw: 0, pitch: 0, roll: 0 }; }, setView() {} };
      figHandles[id] = h;
      return h;
    },
    fill() {}, fillTex(m) { if (m && typeof m === 'object') Object.assign(captured.numbers, m); }, fillNumbers(m) { if (m && typeof m === 'object') Object.assign(captured.numbers, m); },
    math() {}, fitMath() {}, bind() {}, spread() { return {}; }, checkin() { return {}; },
    card: { refresh() {}, show() {}, hide() {} },
    boot(cfg) {
      cfg = cfg || {};
      const D = cfg.data !== undefined ? cfg.data : dataObj;
      if (cfg.macros) Object.assign(captured.macros, cfg.macros);
      const ctx = { data: D, B, report: null, scope: dummyEl(), figs: figHandles, spreads: {}, numbers: {}, symbols: captured.symbols, checkin: null, state: Object.assign({}, cfg.state || {}) };
      if (typeof cfg.numbers === 'function') captured.numbers = cfg.numbers(D, B, ctx) || {};
      else if (cfg.numbers && typeof cfg.numbers === 'object') captured.numbers = Object.assign({}, cfg.numbers);
      ctx.numbers = captured.numbers;
      if (typeof cfg.figures === 'function') {
        const fs = cfg.figures(D, B, ctx) || {};
        for (const [k, sp] of Object.entries(fs)) {
          const spec = Object.assign({}, sp);
          if (!spec.id) spec.id = k;
          B.figure(spec.host || (`#fig-${k}`), spec);
        }
      } else if (cfg.figures && typeof cfg.figures === 'object') {
        for (const [k, sp] of Object.entries(cfg.figures)) B.figure((sp && sp.host) || `#fig-${k}`, Object.assign({ id: k }, sp));
      }
      if (typeof cfg.symbols === 'function') {
        const sm = cfg.symbols(D, B, ctx) || {};
        Object.assign(captured.symbols, sm);
      } else if (cfg.symbols && typeof cfg.symbols === 'object') {
        Object.assign(captured.symbols, cfg.symbols);
      }
      return ctx;
    }
  };

  const sandbox = {
    Math, JSON, Array, Object, Number, String, Boolean, Date, RegExp, Error, TypeError, RangeError, Map, Set,
    isFinite, isNaN, parseFloat, parseInt, encodeURIComponent, decodeURIComponent,
    console: { log() {}, warn() {}, error() {} },
    Booster: B,
    DATA: dataObj,
    document: {
      documentElement: dummyEl(), body: dummyEl(),
      getElementById() { return dummyEl(); },
      querySelector() { return dummyEl(); },
      querySelectorAll() { return []; },
      createElement() { return dummyEl(); }
    },
    requestAnimationFrame(fn) { return 0; },
    cancelAnimationFrame() {}
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);

  try {
    if (parsed.dataCode) {
      vm.runInContext(`;(function(){ 'use strict'; var __r=(function(){\n${parsed.dataCode}\n})(); if(__r!==undefined && window.DATA===undefined) window.DATA=__r; })();`, ctx, { timeout: 2000 });
    }
    vm.runInContext(parsed.pageCode, ctx, { filename: 'page.js', timeout: 2000 });
  } catch (e) {
    captured.bootError = e.message;
  }
  return captured;
}

/* Extract declared S.part(...) tokens & dynamic prefix patterns per figure and globally. */
function analyzePartCalls(code) {
  const tokens = new Set();
  const prefixes = new Set();
  const suffixes = new Set();
  let hasComputed = false;
  const clean = stripJsComments(code || '');
  const rx = /S\.part\s*\(([^,)]+)/g;
  let m;
  while ((m = rx.exec(clean))) {
    const arg = m[1].trim();
    const lit = arg.match(/^(['"])([^'"]+)\1$/);
    if (lit) {
      for (const tok of lit[2].trim().split(/\s+/)) if (tok) tokens.add(tok);
    } else {
      hasComputed = true;
      const pre = arg.match(/^(['"])([^'"]+)\1\s*\+/);
      if (pre) prefixes.add(pre[2]);
      const suf = arg.match(/\+\s*(['"])([^'"]+)\1$/);
      if (suf) for (const tok of suf[2].trim().split(/\s+/)) if (tok) suffixes.add(tok);
      // Also capture literal string tokens mentioned inside the same function scope (e.g., [['vec-y', ...], ['vec-yh', ...]])
      const arrLits = [...clean.matchAll(/(['"])([a-zA-Z0-9:_-]+)\1/g)].map((x) => x[2]);
      for (const t of arrLits) tokens.add(t);
    }
  }
  return { tokens, prefixes, suffixes, hasComputed };
}

function partMatches(partAttr, info) {
  const req = String(partAttr || '').trim().split(/\s+/).filter(Boolean);
  if (!req.length) return true;
  for (const tok of req) {
    if (info.tokens.has(tok) || info.suffixes.has(tok)) return true;
    for (const pre of info.prefixes) if (tok.startsWith(pre)) return true;
  }
  return false;
}

function parseRungs(rungsStr) {
  if (!rungsStr) return [];
  return String(rungsStr).split(',').map((s) => s.trim()).filter(Boolean).map((item) => {
    const m = item.match(/^([^(]+)\((\d+)\)$/);
    return m ? { id: m[1].trim(), level: +m[2] } : { id: item, level: null };
  });
}

function resolvePlaceholders(text, numbers) {
  return String(text || '').replace(/@([A-Z][A-Z0-9_]*)@/g, (m, k) => (numbers && numbers[k] != null ? String(numbers[k]) : m));
}

/* Linearize source HTML into a compact Markdown digest for lecture-critic (~2-4k tokens). */
function buildProseMd(fp, parsed, brief, numbers, symbols, dataReport, profileSummary) {
  const lines = [`# ${parsed.title || fp.id}`, ''];
  lines.push('## Brief');
  for (const k of ['question', 'answer', 'theme', 'rungs', 'toy', 'breaks', 'matters', 'pivots', 'holds']) {
    if (brief[k]) lines.push(`- **${k}:** ${brief[k]}`);
  }
  if (profileSummary) {
    lines.push('', '## Learner Profile');
    for (const l of profileSummary.split('\n')) lines.push(`- ${l}`);
  }
  if (dataReport) {
    lines.push('', '## Data Verification');
    lines.push(`- **verify():** ${dataReport.checks ?? '?'} checks passed, ${dataReport.errors ?? 0} errors`);
  }

  const bodyClean = stripHtmlComments(parsed.bodyHtml);
  lines.push('', '## Narrative & Steps');

  if (parsed.articleAttrs['data-deck']) {
    lines.push(`> *${resolvePlaceholders(parsed.articleAttrs['data-deck'], numbers)}*`, '');
  }

  // Extract ordered blocks: sec-head, p, aside.doubt, .refresh, .bk-strip, .bk-formula, figure, .bk-table, .bk-step, .ci-row
  const tokens = [];
  const blockRe = /<div\b[^>]*class="[^"]*\bsec-head\b[^"]*"[^>]*>[\s\S]*?<\/div>\s*<\/div>|<h[12][^>]*>[\s\S]*?<\/h[12]>|<aside\b[^>]*class="[^"]*\bdoubt\b[^"]*"[^>]*>[\s\S]*?<\/aside>|<div\b[^>]*class="[^"]*\brefresh-tag\b[^"]*"[^>]*>[\s\S]*?<\/div>|<div\b[^>]*class="[^"]*\bbk-step\b[^"]*"[^>]*>[\s\S]*?(?=<div\b[^>]*class="[^"]*\bbk-step\b|<\/section>|$)|<[a-z]+\b[^>]*\bdata-tex\s*=\s*["'][^"']+["'][^>]*>|<table\b[^>]*class="[^"]*\bbk-table\b[^"]*"[^>]*>[\s\S]*?<\/table>|<figcaption\b[^>]*>[\s\S]*?<\/figcaption>|<li\b[^>]*class="[^"]*\bci-row\b[^"]*"[^>]*>[\s\S]*?<\/li>|<p\b[^>]*>[\s\S]*?<\/p>/gi;
  let m;
  while ((m = blockRe.exec(bodyClean))) {
    const raw = m[0];
    const resolved = resolvePlaceholders(raw, numbers);
    if (/class="[^"]*\bsec-head\b/i.test(raw) || /^<h[12]/i.test(raw)) {
      const h = htmlToText(resolved);
      if (h) tokens.push(`\n### ${h}`);
    } else if (/^<aside/i.test(raw)) {
      tokens.push(`> **Reader doubt:** ${htmlToText(resolved)}`);
    } else if (/class="[^"]*\brefresh-tag\b/i.test(raw)) {
      tokens.push(`*Refresher:* ${htmlToText(resolved)}`);
    } else if (/\bdata-tex\s*=/i.test(raw) && !/class="[^"]*\bbk-step\b/i.test(raw)) {
      const texM = resolved.match(/\bdata-tex\s*=\s*["']([^"']+)["']/i);
      if (texM) tokens.push(`$$\n${texM[1]}\n$$`);
    } else if (/^<table/i.test(raw)) {
      const cap = raw.match(/<caption[^>]*>([\s\S]*?)<\/caption>/i);
      const ths = [...raw.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map((x) => htmlToText(resolvePlaceholders(x[1], numbers)));
      tokens.push(`**Table${cap ? ' — ' + htmlToText(resolvePlaceholders(cap[1], numbers)) : ''}:** cols = [${ths.join(' | ')}]`);
    } else if (/^<figcaption/i.test(raw)) {
      tokens.push(`*Caption:* ${htmlToText(resolved)}`);
    } else if (/class="[^"]*\bci-row\b/i.test(raw)) {
      const concept = (raw.match(/\bdata-concept\s*=\s*["']([^"']+)["']/i) || [])[1] || '';
      tokens.push(`- Check-in (${concept}): ${htmlToText(resolved)}`);
    } else if (/class="[^"]*\bbk-step\b/i.test(raw)) {
      const fr = (raw.match(/\bdata-frame\s*=\s*["']([^"']+)["']/i) || [])[1] || '?';
      const pt = (raw.match(/\bdata-part\s*=\s*["']([^"']*)["']/i) || [])[1] || '';
      const no = (raw.match(/class="bk-step-no"[^>]*>([\s\S]*?)<\/span>/i) || [])[1] || `Frame ${fr}`;
      const ps = [...resolved.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((x) => htmlToText(x[1])).filter(Boolean);
      const eqs = [...resolved.matchAll(/data-tex\s*=\s*["']([^"']+)["']/gi)].map((x) => `  $$ ${x[1]} $$`);
      tokens.push(`\n#### ${htmlToText(no)} [frame:${fr}${pt ? ', part:' + pt : ''}]`);
      for (const p of ps) tokens.push(p);
      for (const e of eqs) tokens.push(e);
    } else if (/^<p/i.test(raw)) {
      const cls = (raw.match(/\bclass\s*=\s*["']([^"']+)["']/i) || [])[1] || '';
      const txt = htmlToText(resolved);
      if (!txt) continue;
      if (/\bhold-note\b/.test(cls)) tokens.push(`- **[HOLD]** ${txt}`);
      else if (/\btrap-note\b/.test(cls)) tokens.push(`- **[TRAP]** ${txt}`);
      else if (/\bremember\b/.test(cls)) tokens.push(`> **Remember:** ${txt}`);
      else tokens.push(txt);
    }
  }
  lines.push(...tokens);

  const symEntries = Object.entries(symbols || {});
  if (symEntries.length) {
    lines.push('', '## Symbols', '| id | tex | name | value | role |', '|---|---|---|---|---|');
    for (const [id, e] of symEntries) {
      let val = '';
      try {
        const rawV = typeof e.value === 'function' ? e.value() : e.value;
        val = rawV && typeof rawV === 'object' ? (rawV.text || '') : String(rawV ?? '');
      } catch { val = '(dynamic)'; }
      lines.push(`| ${id} | \`${e.tex || id}\` | ${e.name || ''} | ${val} | ${e.role || ''} |`);
    }
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n') + '\n';
}

export async function planLecture(fp, o = {}) {
  const t0 = Date.now();
  needLecture(fp);
  assertSafeTree(fp.out);
  assertSafeWritePath(fp.prose);

  const rawHtml = readFileSync(fp.file, 'utf8');
  const parsed = parseLectureSource(rawHtml, fp.file);
  const brief = parsed.brief;
  const theme = resolveTheme(o.theme, brief.theme);

  const fails = [];
  const warns = [];

  // 1. Sandbox data + verify()
  let dataObj = null;
  let dataReport = null;
  try {
    const res = evalDataSandbox(parsed.dataCode, parsed.dataFile || fp.file, parsed.extraScripts);
    dataObj = res.data;
    dataReport = res.report;
  } catch (e) {
    const code = e instanceof DataError ? e.code : 'dataVerify';
    addIssue(fails, code, e.message, 'fix DATA computation or verify(d) inside <script data-fable="data">');
  }

  // 2. Evaluate page metadata (numbers, symbols, figures)
  const pageMeta = evalPageMeta(parsed, dataObj);
  if (pageMeta.bootError) {
    addIssue(fails, 'bootError', `page script failed in static check: ${pageMeta.bootError}`, 'fix Booster.boot(...) configuration in <script data-fable="page">');
  }

  // 3. Static checks on numbers / @KEY@ / [data-n]
  const bodyNoScripts = stripHtmlComments(parsed.bodyHtml).replace(/<script\b[\s\S]*?<\/script>/gi, '');
  const placeholderKeys = new Set();
  for (const m of bodyNoScripts.matchAll(/@([A-Z][A-Z0-9_]*)@/g)) placeholderKeys.add(m[1]);
  for (const m of bodyNoScripts.matchAll(/\bdata-n\s*=\s*["']([^"']+)["']/gi)) placeholderKeys.add(m[1]);
  if (!pageMeta.bootError && dataObj) {
    for (const k of placeholderKeys) {
      const v = pageMeta.numbers[k];
      if (v === undefined || v === null || v === '') {
        addIssue(fails, 'unresolvedKey', `@${k}@ has no value in numbers()`, `return ${k} in Booster.boot({ numbers })`);
      } else if (/^(?:NaN|Infinity|-Infinity|undefined)$/.test(String(v))) {
        addIssue(fails, 'nanNumber', `numbers.${k} evaluated to ${v}`, `fix computation of ${k} in numbers()`);
      }
    }
  }

  // 4. Symbol registry check (\s{id}, \sym{id}, [data-sym="id"], S.part(..., { sym }))
  const symRefs = new Set();
  for (const m of bodyNoScripts.matchAll(/\\s\{([A-Za-z0-9_]+)\}/g)) symRefs.add(m[1]);
  for (const m of bodyNoScripts.matchAll(/\\sym\{([A-Za-z0-9_]+)\}/g)) symRefs.add(m[1]);
  for (const m of bodyNoScripts.matchAll(/\bdata-sym\s*=\s*["']([^"']+)["']/gi)) symRefs.add(m[1]);
  for (const m of parsed.pageCode.matchAll(/\bsym\s*:\s*['"]([A-Za-z0-9_]+)['"]/g)) symRefs.add(m[1]);
  if (!pageMeta.bootError && dataObj) {
    for (const id of symRefs) {
      if (!Object.prototype.hasOwnProperty.call(pageMeta.symbols, id)) {
        addIssue(fails, 'brokenSym', `symbol "${id}" referenced in math/figure but missing from symbols()`, `add ${id}: { tex, name, value, role } to symbols()`);
      }
    }
  }

  // 5. Figure & part referential integrity
  const figPartMap = {};
  for (const [fid, spec] of Object.entries(pageMeta.figures)) {
    const fnSrc = `${spec && spec.draw ? spec.draw.toString() : ''}\n${spec && spec.live ? spec.live.toString() : ''}`;
    // Also allow helper functions referenced in pageCode
    figPartMap[fid] = analyzePartCalls(fnSrc.includes('S.part') ? fnSrc : parsed.pageCode);
  }
  const globalParts = analyzePartCalls(parsed.pageCode);

  const figPartRefs = [];
  const tagRe = /<(button|tr|div|span)\b([^>]*)>/gi;
  let tm;
  while ((tm = tagRe.exec(bodyNoScripts))) {
    const attrs = tm[2];
    const figM = attrs.match(/\bdata-fig\s*=\s*["']([^"']+)["']/i);
    const partM = attrs.match(/\bdata-part\s*=\s*["']([^"']*)["']/i);
    if (figM) figPartRefs.push({ fig: figM[1], part: partM ? partM[1] : null });
  }
  for (const [sid, sym] of Object.entries(pageMeta.symbols || {})) {
    if (sym && typeof sym.fig === 'string') {
      figPartRefs.push({ fig: sym.fig, part: typeof sym.part === 'string' ? sym.part : null, fromSym: sid });
    }
  }
  if (!pageMeta.bootError && dataObj) {
    for (const ref of figPartRefs) {
      if (!Object.prototype.hasOwnProperty.call(pageMeta.figures, ref.fig)) {
        addIssue(fails, 'brokenFig', `data-fig="${ref.fig}"${ref.fromSym ? ` (symbol ${ref.fromSym})` : ''} not declared in figures()`, `register ${ref.fig} in figures() or fix data-fig`);
        continue;
      }
      if (ref.part) {
        const info = figPartMap[ref.fig] || globalParts;
        if (!partMatches(ref.part, info) && !partMatches(ref.part, globalParts)) {
          addIssue(fails, 'brokenPart', `data-part="${ref.part}" on figure "${ref.fig}" matches no S.part() call`, `wrap marks in S.part('${ref.part}', ...) inside figures.${ref.fig}`);
        }
      }
    }
  }

  // 6. Single-theme lock + external URL + quiz-in-figure + hold/recall checks
  if (/\bswitch-strip\b|\bdata-set-paper\b|\bdata-set-eq\b/i.test(parsed.raw)) {
    addIssue(fails, 'themeLeak', 'review switcher (.switch-strip, data-set-paper, or data-set-eq) is forbidden', 'remove switchers; theme is selected via brief theme or --theme day|night');
  }
  if (parsed.externalUrls.length) {
    addIssue(fails, 'externalUrl', `external URL forbidden (${parsed.externalUrls[0]})`, 'remove external URLs; Booster bundles local vendored assets offline');
  }
  // Check quiz/button/input inside figure host markup
  const figHostRe = /<div\b[^>]*\b(?:id\s*=\s*["']fig-[^"']+["']|class\s*=\s*["'][^"']*\bbk-fig\b[^"']*["'])[^>]*>([\s\S]*?)<\/div>/gi;
  let fhm;
  while ((fhm = figHostRe.exec(bodyNoScripts))) {
    const inner = fhm[1].replace(/<div\b[^>]*class="[^"]*\bbk-cam-bar\b[^"]*"[^>]*>[\s\S]*?<\/div>/gi, '');
    if (/<(?:button|input|select|textarea)\b/i.test(inner)) {
      addIssue(fails, 'quizInFigure', 'interactive <button>/<input> placed inside figure host', 'remove quiz/input from inside figure; use calm outside knobs or .link-word prose');
    }
  }
  const holds = new Set([...bodyNoScripts.matchAll(/\bdata-hold\s*=\s*["']([^"']+)["']/gi)].map((x) => x[1]));
  const recalls = new Set([...bodyNoScripts.matchAll(/\bdata-recall\s*=\s*["']([^"']+)["']/gi)].map((x) => x[1]));
  for (const r of recalls) {
    if (!holds.has(r)) addIssue(fails, 'holdRecallMismatch', `data-recall="${r}" has no matching data-hold="${r}"`, `add data-hold="${r}" where the idea is anchored`);
  }

  // 7. Pedagogy & Editorial WARNs (never blocks)
  for (const k of ['question', 'answer', 'rungs', 'toy', 'breaks', 'matters']) {
    if (!brief[k]) addIssue(warns, 'briefMissing', `brief missing "${k}:"`, `add ${k}: to the top <!-- brief: ... --> comment`);
  }
  const plainProse = htmlToText(bodyNoScripts);
  if (!brief.breaks && !/where\b[^.]{0,40}\bbreaks|\btrap-note\b/i.test(bodyNoScripts)) {
    addIssue(warns, 'missingBreaks', 'no explicit "where it breaks" failure mode detected', 'show where the method breaks on the same toy');
  }
  if (!brief.matters && !/why it matters/i.test(plainProse)) {
    addIssue(warns, 'missingMatters', 'no explicit "why it matters" grounding detected', 'explain the real job that depends on this choice');
  }
  const tables = [...bodyNoScripts.matchAll(/<table\b[^>]*class="[^"]*\bbk-table\b[^"]*"[^>]*>([\s\S]*?)<\/table>/gi)];
  for (const tb of tables) {
    const thead = (tb[1].match(/<thead[^>]*>([\s\S]*?)<\/thead>/i) || [])[1] || '';
    const cols = (thead.match(/<th\b/gi) || []).length;
    if (cols > 4) addIssue(warns, 'tableWide', `.bk-table has ${cols} columns (> 4); verify horizontal fit on 1024px & 390px`, 'keep tables <= 4 columns or wrap in .table-wrap');
  }
  for (const pm of bodyNoScripts.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const lw = (pm[1].match(/\bclass\s*=\s*["'][^"']*\blink-word\b/gi) || []).length;
    if (lw > 2) addIssue(warns, 'underlineHeavy', `paragraph has ${lw} .link-word underlines (> 2)`, 'keep <= 2 underlined .link-word triggers per paragraph');
  }
  const staleMatch = plainProse.match(STALE_PHRASES);
  if (staleMatch) {
    addIssue(warns, 'staleLingo', `stale AI phrase "${staleMatch[0]}"`, 'replace with concrete, direct prose');
  }

  // 8. Profile alignment WARNs (--profile <path>, supports v1 + v2)
  let profileSummary = null;
  if (o.profile) {
    profileSummary = profileHint(o.profile);
    const prof = readProfile(o.profile);
    if (prof) {
      const ex = extractProfile(prof);
      const rungs = parseRungs(brief.rungs);
      const steps = [...bodyNoScripts.matchAll(/<div\b[^>]*class="[^"]*\bbk-step\b[^"]*"[^>]*>([\s\S]*?)<\/div>\s*(?=<div\b[^>]*class="[^"]*\bbk-step\b|<\/div>)/gi)].map((x) => htmlToText(x[1]));
      const hasTerseStep = steps.some((s) => s.split(/\s+/).filter(Boolean).length < 25);
      const firstRefreshIdx = bodyNoScripts.search(/class\s*=\s*["'][^"']*\brefresh\b/i);
      const firstFormulaIdx = bodyNoScripts.search(/class\s*=\s*["'][^"']*(?:bk-strip|bk-formula)\b|data-display="true"/i);

      for (const r of rungs) {
        const lv = r.level != null ? r.level : ex.levels[r.id];
        if (lv === 0 && hasTerseStep) {
          addIssue(warns, 'profileLevel0Terse', `level-0 rung "${r.id}" paired with terse (< 25-word) step`, `expand "${r.id}" from everyday intuition with connected prose`);
        }
        if (lv === 1 && (firstRefreshIdx < 0 || (firstFormulaIdx >= 0 && firstRefreshIdx > firstFormulaIdx))) {
          addIssue(warns, 'missingRefresher', `level-1 rusty concept "${r.id}" lacks a .refresh micro-section before first formula`, `add <div class="refresh sub"> before first use of "${r.id}"`);
        }
      }
      const stop = new Set(['what', 'when', 'where', 'which', 'that', 'this', 'with', 'from', 'does', 'have', 'into', 'they', 'them', 'about', 'there']);
      const lowerProse = plainProse.toLowerCase();
      for (const c of ex.confusions) {
        const words = c.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !stop.has(w));
        const hits = words.filter((w) => lowerProse.includes(w)).length;
        const need = words.length ? Math.max(1, Math.ceil(words.length * 0.5)) : 0;
        if (hits < need) {
          addIssue(warns, 'unansweredConfusion', `profile confusion "${c.slice(0, 60)}" not addressed in prose/.doubt`, 'address this confusion visibly in prose or margin .doubt');
        }
      }
    }
  }

  // 9. Write out/<id>/prose.md atomically
  mkdirSync(fp.out, { recursive: true });
  const proseMd = buildProseMd(fp, parsed, brief, pageMeta.numbers, pageMeta.symbols, dataReport, profileSummary);
  const proseTmp = `${fp.prose}.tmp-${process.pid}`;
  writeFileSync(proseTmp, proseMd, 'utf8');
  renameSync(proseTmp, fp.prose);

  const ms = Date.now() - t0;
  logRun(fp.out, { cmd: 'plan', theme, ok: fails.length === 0, fails: fails.length, warns: warns.length, checks: dataReport ? dataReport.checks : 0, ms });

  // 10. Concise stdout (<= 40 lines unless --verbose)
  const outLines = [];
  const statusTag = fails.length ? `FAIL (${fails.length} fail, ${warns.length} warn)` : warns.length ? `OK (${warns.length} warn)` : 'PASS';
  outLines.push(`plan ${fp.id} [theme: ${theme}] :: ${statusTag} (${ms} ms) | prose: ${fp.prose}`);
  if (dataReport) outLines.push(`  data.verify: ${dataReport.checks} checks passed, ${dataReport.errors} errors`);
  if (profileSummary) for (const pl of profileSummary.split('\n')) outLines.push(`  ${pl}`);
  for (const f of fails) outLines.push(`  FAIL [${f.rule}] ${f.msg} | fix: ${f.fix}`);
  for (const w of warns) outLines.push(`  WARN [${w.rule}] ${w.msg} | fix: ${w.fix}`);

  const maxLines = o.verbose ? outLines.length : 40;
  for (const line of outLines.slice(0, maxLines)) console.log(line);
  if (outLines.length > maxLines) console.log(`  ... +${outLines.length - maxLines} more (pass --verbose to show all)`);

  return {
    ok: fails.length === 0,
    theme,
    fails,
    warns,
    dataReport,
    numbers: pageMeta.numbers,
    symbols: pageMeta.symbols,
    figures: pageMeta.figures,
    macros: pageMeta.macros,
    prosePath: fp.prose,
    ms
  };
}
