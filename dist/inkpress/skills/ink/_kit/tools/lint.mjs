import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBrowser } from './chrome.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

export const DEFAULT_LIMITS = Object.freeze({
  minFont: 34,
  maxWords: 12,
  textOverlap: 0,
  textGap: 0.3,
  nameGap: 1.0,
  labelGap: 2,
  outOfSafe: 0,
  safeMargin: 70,
  stageW: 1920,
  stageH: 1080,
  heroCxMin: 0.40,
  heroCxMax: 0.60,
  heroCyMin: 0.36,
  heroCyMax: 0.64,
  heroMinWidth: 0.50,
  heroMinHeight: 0.60,
  motionMin: 0.70,
  motionHoldTail: 1.5,
  boxedText: 0,
  rawColour: 0,
  consoleErrors: 0,
});

function loadTokens() {
  const tokensPath = path.join(ROOT, 'engine', 'tokens.json');
  try {
    if (!fs.existsSync(tokensPath)) return null;
    return JSON.parse(fs.readFileSync(tokensPath, 'utf8'));
  } catch {
    return null;
  }
}

function applyLimitPatch(out, patch) {
  if (!patch || typeof patch !== 'object') return;
  if (patch.minFont != null) out.minFont = Number(patch.minFont);
  if (patch.maxWords != null) out.maxWords = Number(patch.maxWords);
  if (patch.textOverlap != null) out.textOverlap = Number(patch.textOverlap);
  if (patch.textGap != null) out.textGap = Number(patch.textGap);
  if (patch.nameGap != null) out.nameGap = Number(patch.nameGap);
  if (patch.labelGap != null) out.labelGap = Number(patch.labelGap);
  if (patch.outOfSafe != null) out.outOfSafe = Number(patch.outOfSafe);
  if (patch.safeMargin != null) out.safeMargin = Number(patch.safeMargin);
  if (patch.stageW != null) out.stageW = Number(patch.stageW);
  if (patch.stageH != null) out.stageH = Number(patch.stageH);
  if (Array.isArray(patch.heroX) && patch.heroX.length >= 2) {
    out.heroCxMin = Number(patch.heroX[0]);
    out.heroCxMax = Number(patch.heroX[1]);
  }
  if (Array.isArray(patch.heroY) && patch.heroY.length >= 2) {
    out.heroCyMin = Number(patch.heroY[0]);
    out.heroCyMax = Number(patch.heroY[1]);
  }
  if (patch.heroCxMin != null) out.heroCxMin = Number(patch.heroCxMin);
  if (patch.heroCxMax != null) out.heroCxMax = Number(patch.heroCxMax);
  if (patch.heroCyMin != null) out.heroCyMin = Number(patch.heroCyMin);
  if (patch.heroCyMax != null) out.heroCyMax = Number(patch.heroCyMax);
  if (patch.heroMinW != null) out.heroMinWidth = Number(patch.heroMinW);
  if (patch.heroMinWidth != null) out.heroMinWidth = Number(patch.heroMinWidth);
  if (patch.motion != null) out.motionMin = Number(patch.motion);
  if (patch.motionMin != null) out.motionMin = Number(patch.motionMin);
  if (patch.motionHoldTail != null) out.motionHoldTail = Number(patch.motionHoldTail);
  if (patch.boxedText != null) out.boxedText = Number(patch.boxedText);
  if (patch.rawColour != null) out.rawColour = Number(patch.rawColour);
  if (patch.consoleErrors != null) out.consoleErrors = Number(patch.consoleErrors);
}

function resolveConfig({ target, limits, minFont, motion }) {
  const tokens = loadTokens();
  const lim = { ...DEFAULT_LIMITS };

  if (tokens) {
    if (tokens.stage?.w) lim.stageW = Number(tokens.stage.w);
    if (tokens.stage?.h) lim.stageH = Number(tokens.stage.h);
    if (tokens.safe?.margin != null) lim.safeMargin = Number(tokens.safe.margin);
    const motionKey = motion || 'calm';
    if (tokens.motion?.[motionKey]?.end != null) lim.motionHoldTail = Number(tokens.motion[motionKey].end);
    else if (tokens.motion?.calm?.end != null) lim.motionHoldTail = Number(tokens.motion.calm.end);
    if (tokens.type?.floor != null) lim.minFont = Number(tokens.type.floor);
    applyLimitPatch(lim, tokens.limits);
  }
  applyLimitPatch(lim, limits);

  let minFontFloor = lim.minFont;
  if (minFont != null && Number.isFinite(Number(minFont))) {
    minFontFloor = Number(minFont);
  } else if (target && tokens?.targets?.[target] && tokens?.type) {
    const scale = Number(tokens.targets[target]);
    const floor = Number(tokens.type.floor ?? lim.minFont);
    const minPx = Number(tokens.type.minRenderedPx ?? 0);
    if (scale > 0 && minPx > 0) {
      minFontFloor = Math.max(floor, Math.ceil(minPx / scale));
    } else {
      minFontFloor = floor;
    }
  }

  return { lim, minFontFloor };
}

function singleLine(s) {
  return String(s ?? '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function fmtT(t) {
  const n = Number(t);
  return Number.isFinite(n) ? Number(n.toFixed(2)) : 0;
}

function fmtBox(box) {
  if (!box || typeof box !== 'object') return '[0,0,0,0]';
  return `[${Math.round(box.x || 0)},${Math.round(box.y || 0)},${Math.round(box.w || 0)},${Math.round(box.h || 0)}]`;
}

function itemName(item, fallbackIdx) {
  if (!item) return `item#${fallbackIdx}`;
  const raw = item.str ?? item.text ?? item.id;
  if (raw != null && String(raw).trim() !== '') {
    const trimmed = singleLine(raw);
    const short = trimmed.length > 32 ? `${trimmed.slice(0, 29)}...` : trimmed;
    return JSON.stringify(short);
  }
  return item.kind ? `${item.kind}#${fallbackIdx}` : `item#${fallbackIdx}`;
}

function unionBoxes(boxes) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const b of boxes) {
    if (!b || !(b.w > 0 && b.h > 0)) continue;
    if (b.x < x0) x0 = b.x;
    if (b.y < y0) y0 = b.y;
    if (b.x + b.w > x1) x1 = b.x + b.w;
    if (b.y + b.h > y1) y1 = b.y + b.h;
  }
  if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function isStructItem(it) {
  return Boolean(it && (it.struct === true || it.kind === 'struct'));
}

function countStructLabelWords(items) {
  if (!Array.isArray(items)) return 0;
  let words = 0;
  for (const it of items) {
    if (it?.struct !== true) continue;
    const kind = it.kind || 'label';
    if (kind === 'label' || kind === 'tag' || kind === 'note' || kind === 'title') {
      const m = String(it?.str ?? '').match(/[A-Za-z]{2,}/g);
      if (m) words += m.length;
    }
  }
  return words;
}

function countWordsInItems(items, distinctOnly = false) {
  if (!Array.isArray(items)) return 0;
  let words = 0;
  const seen = new Set();
  for (const it of items) {
    if (isStructItem(it)) continue;
    const kind = it?.kind || 'label';
    if (kind === 'label' || kind === 'tag' || kind === 'note' || kind === 'title') {
      const m = String(it?.str ?? '').match(/[A-Za-z]{2,}/g);
      if (m) { words += m.length; for (const w of m) seen.add(w.toLowerCase()); }
    }
  }
  return distinctOnly ? seen.size : words;
}

function normalizeHolds(holds) {
  if (!Array.isArray(holds)) return [];
  const out = [];
  for (const h of holds) {
    let a, b;
    if (Array.isArray(h) && h.length >= 2) { a = Number(h[0]); b = Number(h[1]); }
    else if (h && typeof h === 'object') { a = Number(h.from ?? h.start); b = Number(h.to ?? h.end); }
    if (Number.isFinite(a) && Number.isFinite(b) && b > a) out.push([a, b]);
  }
  return out;
}

function stepInHold(tPrev, tCur, probeCur, holdRanges) {
  if (probeCur?.hold === true) return true;
  return holdRanges.some(([a, b]) => tPrev >= a - 0.05 && tCur <= b + 0.05);
}

function analyzeRawColours(rawSrc) {
  if (!rawSrc) return { rawColour: 0, dataColours: 0, matches: [] };
  const noComments = String(rawSrc)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
  const dataCall = /\b(?:S|Ink)\.data\(\s*['"]#[0-9a-fA-F]{6}['"]\s*\)/g;
  const dataMatches = noComments.match(dataCall) || [];
  const clean = noComments.replace(dataCall, '');
  const hexMatches = clean.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  const fnMatches = clean.match(/\b(?:rgb|rgba|hsl|hsla)\s*\(/gi) || [];
  const fromCharMatches = clean.match(/\bString\.fromCharCode\s*\(\s*(?:35|0x23)\s*(?:,[^)]*)?\)/gi) || [];
  const matches = [...hexMatches, ...fnMatches, ...fromCharMatches];
  return {
    rawColour: matches.length,
    dataColours: dataMatches.length,
    matches,
  };
}

function normalizeSamples(samples) {
  if (!Array.isArray(samples)) return [];
  return samples
    .filter(Boolean)
    .map((entry, idx) => {
      const probe = entry.probe && typeof entry.probe === 'object' ? entry.probe : entry;
      const t = entry.t != null ? Number(entry.t) : (probe.t != null ? Number(probe.t) : idx * 0.5);
      return { t, probe };
    });
}

// Inline slash fractions (a/b, e^z / \\sum e^z) inside math/TeX. V4 locks stacked fractions only:
// \\frac / \\dfrac (or {a \\over b}). URLs, file paths, \\text{...} prose and TeX's italic
// correction \\/ are ignored. Kept in sync with cli/lesson-lint.mjs.
export function findInlineSlashFractions(src) {
  if (typeof src !== 'string' || !src.includes('/')) return [];
  const s = src
    .replace(/\\(?:text|textrm|textsf|texttt|textbf|textit|mbox|url|href)\s*\{[^{}]*\}/g, ' ')
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, ' ')
    .replace(/(?:\.{0,2}\/)?(?:[\w.-]+\/)+[\w.-]+\.[a-z][a-z0-9]{0,4}\b/gi, ' ')
    .replace(/(?:^|\s)\.{1,2}\/\S*/g, ' ');
  const re = /(?:\\[A-Za-z]+|[A-Za-z0-9]+|[}\)\]|'])\s*\/\s*(?:\\[A-Za-z]+|[A-Za-z0-9]+|[({\[|]|[-+]\s*(?:\\[A-Za-z]+|[A-Za-z0-9]+|[({]))/g;
  return [...s.matchAll(re)].map((m) => m[0].replace(/\s+/g, ' ').trim());
}

// Probe boxes are stage-relative (1920x1080). A probe that reports viewport boxes instead must also
// carry stageRect (the stage's viewport rect); map them back so a stacked figure scrolled or scaled
// off screen is never reported as leaving the safe frame. it.stageBox, when given, wins.
function toStageBox(it, probe, lim) {
  if (it?.stageBox && it.stageBox.w > 0 && it.stageBox.h > 0) return it.stageBox;
  const b = it?.box;
  const sr = probe?.stageRect;
  if (!b || !sr || it?.space === 'stage') return b;
  const sx = Number(sr.x ?? sr.left ?? 0), sy = Number(sr.y ?? sr.top ?? 0);
  const sw = Number(sr.w ?? sr.width ?? 0), sh = Number(sr.h ?? sr.height ?? 0);
  if (!(sw > 0 && sh > 0)) return b;
  const kx = lim.stageW / sw, ky = lim.stageH / sh;
  return { x: (b.x - sx) * kx, y: (b.y - sy) * ky, w: b.w * kx, h: b.h * ky };
}

function v4Count(v) {
  if (Array.isArray(v)) return v.length;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function v4Examples(v) {
  return Array.isArray(v) ? v.slice(0, 3).map((x) => singleLine(typeof x === 'string' ? x : JSON.stringify(x))).join('; ') : '';
}

function addFail(fails, check, at, body, fix) {
  const cleanBody = singleLine(body);
  const cleanFix = singleLine(fix);
  const msg = `${cleanBody} | fix: ${cleanFix}`;
  fails.push({ check, at, msg, fix: cleanFix });
}

/**
 * Pure lint evaluator over sampled frames [{t, probe}].
 * @param {Array<object>} samples
 * @param {{comp?: string, target?: string, limits?: object, minFont?: number, rawSrc?: string, dur?: number, errors?: string[], consoleErrors?: number}} [opts]
 * @returns {{pass: boolean, checks: object, fails: Array<{check: string, at: number|null, msg: string, fix: string}>}}
 */
export function evaluate(samples, opts = {}) {
  const comp = opts.comp || 'timed';
  const { lim, minFontFloor } = resolveConfig(opts);
  const norm = normalizeSamples(samples);
  const fails = [];

  // 1. minFont
  let minFontObserved = Infinity;
  const seenSmallFont = new Set();
  for (const { t, probe } of norm) {
    const items = Array.isArray(probe.items) ? probe.items : [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const sz = Number(it?.size);
      if (!(sz > 0)) continue;
      if (sz < minFontObserved) minFontObserved = sz;
      if (sz < minFontFloor) {
        const name = itemName(it, i);
        const key = `${name}:${sz}`;
        if (!seenSmallFont.has(key)) {
          seenSmallFont.add(key);
          const gap = Math.ceil(minFontFloor - sz);
          addFail(
            fails,
            'minFont',
            fmtT(t),
            `minFont at t=${fmtT(t)}: ${name} ${fmtBox(it.box)} is ${sz} px (< ${minFontFloor} px by ${gap} px)`,
            `increase size by ${gap} px to >= ${minFontFloor} px`,
          );
        }
      }
    }
    if (probe.minFont != null && Number(probe.minFont) > 0) {
      const pf = Number(probe.minFont);
      if (pf < minFontObserved) minFontObserved = pf;
      if (pf < minFontFloor && items.length === 0) {
        const key = `probe:${pf}`;
        if (!seenSmallFont.has(key)) {
          seenSmallFont.add(key);
          const gap = Math.ceil(minFontFloor - pf);
          addFail(
            fails,
            'minFont',
            fmtT(t),
            `minFont at t=${fmtT(t)}: text ${fmtBox(probe.inkBox)} is ${pf} px (< ${minFontFloor} px by ${gap} px)`,
            `increase font size by ${gap} px to >= ${minFontFloor} px`,
          );
        }
      }
    }
  }
  const minFontResult = minFontObserved === Infinity ? null : minFontObserved;

  // 2. maxWords (words + mathWords)
  let maxWordsObserved = 0;
  let peakWordsSample = null;
  for (const sample of norm) {
    const { probe } = sample;
    // A name repeated in another panel (three states of one form) is read once, so it counts once.
    const structSub = Array.isArray(probe.items) ? countStructLabelWords(probe.items) : 0;
    const counted = probe.words != null ? Math.max(0, Number(probe.words) - structSub) : countWordsInItems(probe.items);
    const repeats = Array.isArray(probe.items) ? countWordsInItems(probe.items) - countWordsInItems(probe.items, true) : 0;
    const baseWords = Math.max(0, counted - repeats);
    const mathWords = probe.mathWords != null ? Number(probe.mathWords) : 0;
    const total = baseWords + mathWords;
    if (total >= maxWordsObserved) {
      maxWordsObserved = total;
      peakWordsSample = { ...sample, baseWords, mathWords, total };
    }
  }
  if (maxWordsObserved > lim.maxWords && peakWordsSample) {
    const { t, probe, baseWords, mathWords, total } = peakWordsSample;
    const items = Array.isArray(probe.items) ? probe.items : [];
    const wordLabels = items
      .filter((it) => {
        if (isStructItem(it)) return false;
        const k = it?.kind || 'label';
        return (k === 'label' || k === 'tag' || k === 'note' || k === 'title') && /[A-Za-z]{2,}/.test(String(it?.str || ''));
      })
      .slice(0, 4)
      .map((it, idx) => itemName(it, idx));
    const desc = wordLabels.length
      ? wordLabels.join(', ')
      : (items.length ? itemName(items[0], 0) : 'visible text');
    const box = unionBoxes(items.map((it) => it?.box));
    const extra = mathWords > 0 ? ` (${baseWords} label + ${mathWords} mathWords)` : '';
    const gap = total - lim.maxWords;
    addFail(
      fails,
      'maxWords',
      fmtT(t),
      `maxWords at t=${fmtT(t)}: ${desc} ${fmtBox(box)} has ${total} words${extra} (over ${lim.maxWords} by ${gap})`,
      `cut ${gap} word${gap === 1 ? '' : 's'} to <= ${lim.maxWords}`,
    );
  }

  // 3. textOverlap
  let totalTextOverlap = 0;
  const seenOverlaps = new Set();
  for (const { t, probe } of norm) {
    const items = Array.isArray(probe.items) ? probe.items : [];
    let frameOverlaps = 0;
    for (let i = 0; i < items.length; i++) {
      const itA = items[i];
      const a = itA?.box;
      if (!a || !(a.w > 0 && a.h > 0)) continue;
      for (let j = i + 1; j < items.length; j++) {
        const itB = items[j];
        const b = itB?.box;
        if (!b || !(b.w > 0 && b.h > 0)) continue;
        if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y) {
          frameOverlaps += 1;
          const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
          const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
          const gap = Math.max(1, Math.ceil(Math.min(overlapX, overlapY)));
          const nameA = itemName(itA, i);
          const nameB = itemName(itB, j);
          const pairKey = nameA <= nameB ? `${nameA}|${nameB}` : `${nameB}|${nameA}`;
          if (!seenOverlaps.has(pairKey)) {
            seenOverlaps.add(pairKey);
            addFail(
              fails,
              'textOverlap',
              fmtT(t),
              `textOverlap at t=${fmtT(t)}: ${nameA} ${fmtBox(a)} overlaps ${nameB} ${fmtBox(b)} by ${gap} px`,
              `move one ${gap} px apart`,
            );
          }
        }
      }
    }
    if (frameOverlaps === 0 && probe.textOverlap > 0) {
      frameOverlaps = Number(probe.textOverlap);
      if (!seenOverlaps.has('probe:overlap')) {
        seenOverlaps.add('probe:overlap');
        addFail(
          fails,
          'textOverlap',
          fmtT(t),
          `textOverlap at t=${fmtT(t)}: text items ${fmtBox(probe.inkBox)} have ${frameOverlaps} overlap(s)`,
          'separate overlapping labels',
        );
      }
    }
    totalTextOverlap += frameOverlaps;
  }

  // 3b. layout: what a form said it could not place cleanly (S.issue), and labels that are crowded
  //     (side by side with almost no gap) or staggered (neighbours pushed to different heights so they fit).
  let totalLayout = 0;
  const seenLayout = new Set();
  for (const { t, probe } of norm) {
    for (const q of Array.isArray(probe.issues) ? probe.issues : []) {
      totalLayout += 1;
      if (seenLayout.has(q.what)) continue;
      seenLayout.add(q.what);
      addFail(fails, 'layout', fmtT(t), `layout at t=${fmtT(t)}: ${q.what}`, q.fix || 'shorten the text');
    }
    // Word labels only (names, not numbers): numbers sit beside and under names by design.
    const all = Array.isArray(probe.items) ? probe.items : [];
    const isWord = (it) => /[A-Za-z]{2,}/.test(String(it.str || '')) && !/\d/.test(String(it.str || ''));
    const texts = all.map((it, i) => ({ it, i })).filter(({ it }) => it?.box && it.box.w > 0 && it.box.h > 0 && Number(it.size) > 0 && it.kind !== 'cell' && it.kind !== 'math' && isWord(it));
    const need = (A, B) => lim.textGap * Math.min(Number(A.it.size), Number(B.it.size));
    // Upright text: the probe's box is a full line high across, so use the letters' own width (about 0.72 x size).
    const vis = (it) => { const q = it.box, sz = Number(it.size); return q.h > q.w * 1.5 && q.w < sz * 1.8 ? { x: q.x + q.w / 2 - 0.36 * sz, y: q.y, w: 0.72 * sz, h: q.h } : q; };
    const gapX = (a, b) => Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w);   // > 0: apart sideways
    const sameLine = (a, b) => Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) >= 0.5 * Math.min(a.h, b.h);
    const alike = (A, B) => A.it.kind === B.it.kind && Math.abs(Number(A.it.size) - Number(B.it.size)) <= 1;
    const report = (A, B, why, fix) => {
      totalLayout += 1;
      const nameA = itemName(A.it, A.i), nameB = itemName(B.it, B.i);
      const key = nameA <= nameB ? `${nameA}|${nameB}` : `${nameB}|${nameA}`;
      if (seenLayout.has(key)) return;
      seenLayout.add(key);
      addFail(fails, 'layout', fmtT(t), `layout at t=${fmtT(t)}: ${nameA} ${fmtBox(A.it.box)} and ${nameB} ${fmtBox(B.it.box)} are ${why}`, fix);
    };
    for (let m = 0; m < texts.length; m++) {
      for (let k = m + 1; k < texts.length; k++) {
        const A = texts[m], B = texts[k], g = gapX(vis(A.it), vis(B.it));
        if (sameLine(A.it.box, B.it.box) && g >= 0 && g < need(A, B)) report(A, B, `only ${Math.round(g)} px apart on one line (need ${Math.ceil(need(A, B))})`, 'shorten the labels or make them smaller so a clear gap stays between them');
      }
    }
    // Staggered: A and C share a line, and B (same kind and size) sits between them at another height
    // because it would touch them on that line.
    for (const B of texts) {
      const b = B.it.box, bc = b.x + b.w / 2;
      const flank = texts.filter((A) => A !== B && alike(A, B) && !sameLine(A.it.box, b) && Math.abs(A.it.box.y + A.it.box.h / 2 - (b.y + b.h / 2)) <= 1.8 * Number(B.it.size) && gapX(A.it.box, b) < need(A, B));
      const left = flank.find((A) => A.it.box.x + A.it.box.w / 2 < bc - 6), right = flank.find((C) => C.it.box.x + C.it.box.w / 2 > bc + 6 && left && sameLine(C.it.box, left.it.box));
      if (left && right) report(left, B, 'set at different heights to make them fit', 'put neighbouring labels on one line: shorten them or make them all smaller');
    }
  }

  // 3c. textOnLine: a drawn line runs through a label, a number or a math symbol
  let totalOnLine = 0;
  const seenOnLine = new Set();
  for (const { t, probe } of norm) {
    for (const q of Array.isArray(probe.onLine) ? probe.onLine : []) {
      totalOnLine += 1;
      const name = itemName(q, q.i);
      if (seenOnLine.has(name)) continue;
      seenOnLine.add(name);
      addFail(fails, 'textOnLine', fmtT(t), `textOnLine at t=${fmtT(t)}: ${name} ${fmtBox(q.box)} ${q.what === 'shape' ? 'touches a dot or a badge'
        : q.what === 'cut' ? 'sits in a gap cut into a line, so the line reads as running through it' : 'has a drawn line through it'}`,
        q.what === 'shape' ? 'move the label clear of the dot or badge, with a gap of half its height'
          : q.what === 'cut' ? 'move the label beside the line, with a gap of half its height, and draw the line whole'
          : 'move the label off the line: beside the arrow, the axis or the edge it names, with a gap of half its height');
    }
  }

  // 3d. labelFloat: a word label far from any drawn shape, number or math it could name
  let totalFloats = 0;
  const seenFloats = new Set();
  for (const { t, probe } of norm) {
    const items = Array.isArray(probe.items) ? probe.items : [];
    for (const q of Array.isArray(probe.floats) ? probe.floats : []) {
      const sz = Number(q.size || items[q.i]?.size || 0);
      if (sz > 0 && q.gap != null && Number(q.gap) <= lim.labelGap * sz) continue;
      totalFloats += 1;
      const name = itemName(q, q.i);
      if (seenFloats.has(name)) continue;
      seenFloats.add(name);
      addFail(
        fails,
        'labelFloat',
        fmtT(t),
        `labelFloat at t=${fmtT(t)}: ${name} ${fmtBox(q.box)} is ${Math.round(Number(q.gap || 0))} px from the nearest drawn thing`,
        'put the name within one letter height of the thing it names, or delete it',
      );
    }
  }

  // 3e. nameGap: two word labels on one line (at least 30 % vertical overlap) must be >= nameGap x smaller font size apart.
  let totalNameGap = 0;
  const seenNameGap = new Set();
  for (const { t, probe } of norm) {
    const wordLabels = (Array.isArray(probe.items) ? probe.items : [])
      .map((it, i) => ({ it, i }))
      .filter(({ it }) => {
        const k = it?.kind || 'label';
        const txt = String(it?.str ?? it?.text ?? '');
        return it && it.box && it.box.w > 0 && it.box.h > 0
          && !isStructItem(it)
          && (k === 'label' || k === 'tag' || k === 'cell')
          && !it.heroWord
          && /[A-Za-z]{2,}/.test(txt)
          && !/\d/.test(txt);
      });
    for (let m = 0; m < wordLabels.length; m++) {
      for (let k = m + 1; k < wordLabels.length; k++) {
        const A = wordLabels[m], B = wordLabels[k];
        const a = A.it.box, b = B.it.box;
        const vOverlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (vOverlap < 0.30 * Math.min(a.h, b.h)) continue;
        const leftFirst = a.x <= b.x;
        const L = leftFirst ? A : B;
        const R = leftFirst ? B : A;
        const g = R.it.box.x - (L.it.box.x + L.it.box.w);
        if (g < 0) continue;
        const sz = Math.max(1, Math.min(Number(L.it.size) || L.it.box.h, Number(R.it.size) || R.it.box.h));
        if (g < lim.nameGap * sz) {
          totalNameGap += 1;
          const nameL = itemName(L.it, L.i);
          const nameR = itemName(R.it, R.i);
          const key = nameL <= nameR ? `${nameL}|${nameR}` : `${nameR}|${nameL}`;
          if (!seenNameGap.has(key)) {
            seenNameGap.add(key);
            addFail(
              fails,
              'nameGap',
              fmtT(t),
              `nameGap at t=${fmtT(t)}: names read as one phrase: ${nameL} ${nameR} (${Math.round(g)} px apart, need ${Math.ceil(lim.nameGap * sz)})`,
              'give each name its own column: a wider pitch, fewer items or a second figure',
            );
          }
        }
      }
    }
  }

  // 4. outOfSafe
  let totalOutOfSafe = 0;
  const seenOutOfSafe = new Set();
  const margin = lim.safeMargin;
  for (const { t, probe } of norm) {
    const items = Array.isArray(probe.items) ? probe.items : [];
    let frameOut = 0;
    let measured = 0;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const b = toStageBox(it, probe, lim);
      if (!b || !(b.w > 0 && b.h > 0)) continue;
      measured += 1;
      const leftGap = margin - b.x;
      const topGap = margin - b.y;
      const rightGap = (b.x + b.w) - (lim.stageW - margin);
      const bottomGap = (b.y + b.h) - (lim.stageH - margin);
      const gaps = [];
      if (leftGap > 1) gaps.push({ dir: 'right', px: Math.ceil(leftGap) });
      if (topGap > 1) gaps.push({ dir: 'down', px: Math.ceil(topGap) });
      if (rightGap > 1) gaps.push({ dir: 'left', px: Math.ceil(rightGap) });
      if (bottomGap > 1) gaps.push({ dir: 'up', px: Math.ceil(bottomGap) });
      if (gaps.length > 0) {
        frameOut += 1;
        const name = itemName(it, i);
        if (!seenOutOfSafe.has(name)) {
          seenOutOfSafe.add(name);
          const maxGap = gaps.reduce((m, g) => (g.px > m.px ? g : m), gaps[0]);
          addFail(
            fails,
            'outOfSafe',
            fmtT(t),
            `outOfSafe at t=${fmtT(t)}: ${name} ${fmtBox(b)} crosses ${margin} px safe margin by ${maxGap.px} px`,
            `move ${maxGap.dir} ${maxGap.px} px inside [${margin},${margin},${lim.stageW - margin * 2},${lim.stageH - margin * 2}]`,
          );
        }
      }
    }
    // the probe's own count is a fallback only when no item box could be checked in stage space
    if (frameOut === 0 && measured === 0 && probe.outOfSafe > 0) {
      frameOut = Number(probe.outOfSafe);
      if (!seenOutOfSafe.has('probe:outOfSafe')) {
        seenOutOfSafe.add('probe:outOfSafe');
        addFail(
          fails,
          'outOfSafe',
          fmtT(t),
          `outOfSafe at t=${fmtT(t)}: ${frameOut} item(s) in ${fmtBox(probe.inkBox)} outside ${margin} px safe margin`,
          `move inside the ${margin} px safe margin`,
        );
      }
    }
    totalOutOfSafe += frameOut;
  }

  // 4b. textCut: a label drawn inside a clipped panel must sit fully inside it (else words are cut off)
  let totalTextCut = 0;
  const seenCut = new Set();
  for (const { t, probe } of norm) {
    const items = Array.isArray(probe.items) ? probe.items : [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i], b = it?.box, c = it?.clipBox;
      if (!b || !c || !(b.w > 0 && c.w > 0)) continue;
      const over = Math.max(c.x - b.x, (b.x + b.w) - (c.x + c.w), c.y - b.y, (b.y + b.h) - (c.y + c.h), 0);
      if (over <= 6) continue;
      const name = itemName(it, i);
      if (seenCut.has(name)) continue;
      seenCut.add(name);
      totalTextCut++;
      addFail(fails, 'textCut', fmtT(t),
        `textCut at t=${fmtT(t)}: ${name} ${fmtBox(b)} is cut by its panel ${fmtBox(c)} by ${Math.ceil(over)} px`,
        `shorten the label or place it inside the box (anchor it to the box centre, keep it narrower than the box)`);
    }
  }

  // 5. hero (uses heroBox when any sample provides one, else falls back to inkBox)
  const hasHeroBox = norm.some(({ probe }) => probe.heroBox && probe.heroBox.w > 0 && probe.heroBox.h > 0);
  const heroSource = hasHeroBox ? 'heroBox' : 'inkBox';
  let peakHeroArea = -1;
  let peakHero = null;
  for (const { t, probe } of norm) {
    const b = hasHeroBox ? probe.heroBox : probe.inkBox;
    if (!b || !(b.w > 0 && b.h > 0)) continue;
    const area = b.w * b.h;
    if (area > peakHeroArea) {
      peakHeroArea = area;
      peakHero = { t, box: b };
    }
  }
  let heroResult = { cx: 0, cy: 0, width: 0, t: 0, source: heroSource, pass: false };
  if (!peakHero) {
    addFail(
      fails,
      'hero',
      norm[0] ? fmtT(norm[0].t) : 0,
      `hero at t=${norm[0] ? fmtT(norm[0].t) : 0}: ${heroSource} [0,0,0,0] is missing (width gap ${Math.round(lim.heroMinWidth * lim.stageW)} px)`,
      `draw hero in the centre covering >= ${Math.round(lim.heroMinWidth * 100)}% width`,
    );
  } else {
    const b = peakHero.box;
    const cx = (b.x + b.w * 0.5) / lim.stageW;
    const cy = (b.y + b.h * 0.5) / lim.stageH;
    const width = b.w / lim.stageW;
    const cxOk = cx >= lim.heroCxMin && cx <= lim.heroCxMax;
    const cyOk = cy >= lim.heroCyMin && cy <= lim.heroCyMax;
    // Big enough = wide, or (a narrow table, a tall tree) tall: either way it fills the middle of the stage.
    const wOk = width >= lim.heroMinWidth || b.h / lim.stageH >= lim.heroMinHeight;
    const pass = cxOk && cyOk && wOk;
    heroResult = {
      cx: Number(cx.toFixed(3)),
      cy: Number(cy.toFixed(3)),
      width: Number(width.toFixed(3)),
      t: fmtT(peakHero.t),
      source: heroSource,
      pass,
    };
    if (!pass) {
      const reasons = [];
      const fixes = [];
      if (!cxOk) {
        const dx = cx < lim.heroCxMin
          ? Math.ceil((lim.heroCxMin - cx) * lim.stageW)
          : Math.ceil((cx - lim.heroCxMax) * lim.stageW);
        const dir = cx < lim.heroCxMin ? 'right' : 'left';
        reasons.push(`cx ${heroResult.cx} outside ${lim.heroCxMin}-${lim.heroCxMax} by ${dx} px`);
        fixes.push(`shift ${dir} ${dx} px`);
      }
      if (!cyOk) {
        const dy = cy < lim.heroCyMin
          ? Math.ceil((lim.heroCyMin - cy) * lim.stageH)
          : Math.ceil((cy - lim.heroCyMax) * lim.stageH);
        const dir = cy < lim.heroCyMin ? 'down' : 'up';
        reasons.push(`cy ${heroResult.cy} outside ${lim.heroCyMin}-${lim.heroCyMax} by ${dy} px`);
        fixes.push(`shift ${dir} ${dy} px`);
      }
      if (!wOk) {
        const dw = Math.ceil((lim.heroMinWidth - width) * lim.stageW);
        reasons.push(`width ${heroResult.width} < ${lim.heroMinWidth} by ${dw} px`);
        fixes.push(`widen hero by ${dw} px`);
      }
      addFail(
        fails,
        'hero',
        fmtT(peakHero.t),
        `hero at t=${fmtT(peakHero.t)}: ${heroSource} ${fmtBox(b)} fails (${reasons.join('; ')})`,
        fixes.join(' and '),
      );
    }
  }

  // 6. motion (skipped for static scenes)
  let motionResult = null;
  if (comp !== 'static') {
    const maxSampleT = norm.length > 0 ? norm[norm.length - 1].t : 0;
    const effDur = opts.dur != null ? Number(opts.dur) : maxSampleT;
    const cutoff = Math.max(0.5, effDur - lim.motionHoldTail);
    const holdRanges = normalizeHolds(opts.holds);
    let motionSteps = 0;
    let changedSteps = 0;
    let firstStaticAt = null;
    let staticRunStart = null;
    let maxStaticRun = 0;
    let maxStaticRunAt = null;
    for (let i = 1; i < norm.length; i++) {
      if (norm[i].t > cutoff + 1e-6) break;
      if (stepInHold(norm[i - 1].t, norm[i].t, norm[i].probe, holdRanges)) {
        staticRunStart = null;
        continue;
      }
      motionSteps += 1;
      if (norm[i].probe.hash !== norm[i - 1].probe.hash) {
        changedSteps += 1;
        staticRunStart = null;
      } else {
        if (firstStaticAt == null) firstStaticAt = norm[i].t;
        if (staticRunStart == null) staticRunStart = norm[i - 1].t;
        const runDur = norm[i].t - staticRunStart;
        if (runDur > maxStaticRun) {
          maxStaticRun = runDur;
          maxStaticRunAt = staticRunStart;
        }
      }
    }
    motionResult = motionSteps > 0 ? Number((changedSteps / motionSteps).toFixed(3)) : (holdRanges.length > 0 ? 1 : 0);
    if (motionResult < lim.motionMin) {
      const gap = Number((lim.motionMin - motionResult).toFixed(3));
      const box = peakHero ? peakHero.box : norm[0]?.probe?.inkBox;
      const atT = firstStaticAt != null ? fmtT(firstStaticAt) : 0;
      addFail(
        fails,
        'motion',
        atT,
        `motion at t=${atT}: foreground ${fmtBox(box)} changed on ${changedSteps}/${motionSteps} steps (${motionResult} < ${lim.motionMin} by ${gap})`,
        `animate every 0.5 s step up to t=${fmtT(cutoff)} so >= ${lim.motionMin} of steps move`,
      );
    } else if (maxStaticRun >= 2.0 - 1e-6) {
      const box = peakHero ? peakHero.box : norm[0]?.probe?.inkBox;
      const atT = maxStaticRunAt != null ? fmtT(maxStaticRunAt) : 0;
      addFail(
        fails,
        'motion',
        atT,
        `motion at t=${atT}: foreground ${fmtBox(box)} nothing moved for ${fmtT(maxStaticRun)} s`,
        `animate within every 2 s span or declare a hold`,
      );
    }
  }

  // 7. boxedText
  let maxBoxedText = 0;
  let firstBoxedFail = null;
  for (const { t, probe } of norm) {
    const bt = probe.boxedText;
    let count = 0;
    let desc = '';
    let box = probe.inkBox;
    if (Array.isArray(bt)) {
      count = bt.length;
      if (count > 0) {
        desc = bt.slice(0, 3).map((it, idx) => itemName(it, idx)).join(', ');
        box = bt[0]?.box || unionBoxes(bt.map((it) => it?.box)) || probe.inkBox;
      }
    } else if (bt != null) {
      count = Number(bt) || 0;
      if (count > 0) {
        const items = Array.isArray(probe.items) ? probe.items : [];
        desc = items.length ? itemName(items[0], 0) : 'text';
        box = items[0]?.box || probe.inkBox;
      }
    }
    if (count > maxBoxedText) maxBoxedText = count;
    if (count > lim.boxedText && !firstBoxedFail) {
      firstBoxedFail = { t, count, desc, box };
    }
  }
  if (firstBoxedFail) {
    const gap = firstBoxedFail.count - lim.boxedText;
    addFail(
      fails,
      'boxedText',
      fmtT(firstBoxedFail.t),
      `boxedText at t=${fmtT(firstBoxedFail.t)}: ${firstBoxedFail.desc} ${fmtBox(firstBoxedFail.box)} sits in a stroked box (${firstBoxedFail.count} > ${lim.boxedText} by ${gap})`,
      'remove stroked box around text or use S.tag',
    );
  }

  // 8. rawColour
  const { rawColour, dataColours, matches: rawMatches } = analyzeRawColours(opts.rawSrc);
  if (rawColour > lim.rawColour) {
    const gap = rawColour - lim.rawColour;
    const preview = rawMatches.slice(0, 3).join(', ');
    addFail(
      fails,
      'rawColour',
      null,
      `rawColour: source [0,0,${lim.stageW},${lim.stageH}] contains ${preview} (${rawColour} > ${lim.rawColour} by ${gap})`,
      'replace raw hex/rgb/hsl with palette tokens (c1..c4, ink, mute) or S.data()',
    );
  }

  // 9. consoleErrors
  const errorList = Array.isArray(opts.errors) ? opts.errors : [];
  const consoleErrorCount = opts.consoleErrors != null ? Number(opts.consoleErrors) : errorList.length;
  if (consoleErrorCount > lim.consoleErrors) {
    const gap = consoleErrorCount - lim.consoleErrors;
    if (errorList.length > 0) {
      for (const err of errorList.slice(0, 5)) {
        addFail(
          fails,
          'consoleErrors',
          null,
          `consoleErrors: runtime ${fmtBox(peakHero?.box)} logged ${JSON.stringify(singleLine(err).slice(0, 120))} (${consoleErrorCount} > ${lim.consoleErrors} by ${gap})`,
          'fix the console/runtime error on page load or seek',
        );
      }
    } else {
      addFail(
        fails,
        'consoleErrors',
        null,
        `consoleErrors: page ${fmtBox(peakHero?.box)} logged ${consoleErrorCount} error(s) (> ${lim.consoleErrors} by ${gap})`,
        'fix all console/runtime errors',
      );
    }
  }

  // 10. V3 guardrails (trigger only when relevant probe/opts fields are present/exceed thresholds)
  let totalToneBehindText = 0;
  const seenToneBehindText = new Set();
  for (const { t, probe } of norm) {
    if (!Array.isArray(probe.toneBehindText) || probe.toneBehindText.length === 0) continue;
    for (const q of probe.toneBehindText) {
      totalToneBehindText += 1;
      const name = itemName(q, q?.i ?? totalToneBehindText);
      const fillKind = singleLine(q?.fillKind || 'tone');
      const key = `${name}:${fillKind}`;
      if (seenToneBehindText.has(key)) continue;
      seenToneBehindText.add(key);
      addFail(
        fails,
        'toneBehindText',
        fmtT(t),
        `toneBehindText at t=${fmtT(t)}: ${name} ${fmtBox(q?.box)} sits on ${fillKind} pattern`,
        'use Ink.micro.cell or a solid low-alpha tint / paper knockout pill instead of halftone or hatch behind text',
      );
    }
  }

  let firstGlowLeak = null;
  for (const { t, probe } of norm) {
    const gc = probe.glowCount != null ? Number(probe.glowCount) : 0;
    const gaf = probe.glowAreaFrac != null ? Number(probe.glowAreaFrac) : 0;
    if ((Number.isFinite(gc) && gc > 12) || (Number.isFinite(gaf) && gaf > 0.12)) {
      if (!firstGlowLeak) {
        firstGlowLeak = {
          t,
          glowCount: Number.isFinite(gc) ? gc : 0,
          glowAreaFrac: Number.isFinite(gaf) ? Number(gaf.toFixed(3)) : 0,
          box: probe.inkBox,
        };
      }
    }
  }
  if (firstGlowLeak) {
    addFail(
      fails,
      'glowLeak',
      fmtT(firstGlowLeak.t),
      `glowLeak at t=${fmtT(firstGlowLeak.t)}: glowCount=${firstGlowLeak.glowCount} (> 12) or glowAreaFrac=${firstGlowLeak.glowAreaFrac} (> 0.12) in ${fmtBox(firstGlowLeak.box)}`,
      'target glow only on active focal marks/digits (<= 12 elements, <= 12% stage area); never glow frames or containers',
    );
  }

  let firstTitleConflict = null;
  for (const { t, probe } of norm) {
    if (probe.titleConflict === true && !firstTitleConflict) {
      firstTitleConflict = { t, box: probe.inkBox };
    }
  }
  if (firstTitleConflict) {
    addFail(
      fails,
      'titleExclusive',
      fmtT(firstTitleConflict.t),
      `titleExclusive at t=${fmtT(firstTitleConflict.t)}: title is visible alongside non-title foreground items ${fmtBox(firstTitleConflict.box)}`,
      "use hold: 'solo' so the centered opening title exits completely before scene drawing starts",
    );
  }

  let maxTitleWords = 0;
  let firstTitleWordsFail = null;
  for (const { t, probe } of norm) {
    if (probe.titleWords == null) continue;
    const tw = Number(probe.titleWords);
    if (!Number.isFinite(tw)) continue;
    if (tw > maxTitleWords) maxTitleWords = tw;
    if (tw > 4 && !firstTitleWordsFail) {
      firstTitleWordsFail = { t, words: tw, box: probe.inkBox };
    }
  }
  if (firstTitleWordsFail) {
    const gap = firstTitleWordsFail.words - 4;
    addFail(
      fails,
      'titleWords',
      fmtT(firstTitleWordsFail.t),
      `titleWords at t=${fmtT(firstTitleWordsFail.t)}: scene title has ${firstTitleWordsFail.words} words (max 4, over by ${gap})`,
      `shorten title by ${gap} word${gap === 1 ? '' : 's'} to <= 4 words`,
    );
  }

  let totalRegViolations = 0;
  const seenRegViolations = new Set();
  for (const { t, probe } of norm) {
    if (!Array.isArray(probe.regViolations)) continue;
    for (const v of probe.regViolations) {
      if (!v || v.kind !== 'reg-violation') continue;
      totalRegViolations += 1;
      const what = singleLine(v.what || 'instrument-register mark');
      const key = `${what}:${fmtBox(v.box)}`;
      if (seenRegViolations.has(key)) continue;
      seenRegViolations.add(key);
      addFail(
        fails,
        'regViolation',
        fmtT(t),
        `regViolation at t=${fmtT(t)}: ${what} ${fmtBox(v.box)}`,
        'draw instrument-register data/anatomy inside S.g({ reg: true }) with off: false and wobble: 0',
      );
    }
  }

  // 11. V4 riso craft (gemini-v1/v4-pilot/ann-check.js fields; enforced only when present, all must be 0).
  // opts.annCheck (a __annCheck() result) counts as one more probe.
  const V4_CHECKS = [
    ['flatBodies', 'flat digital body (flat fill or hairline stroke on a small shape)', 'draw cells, nuclei, pips, dots and particles with RisoPens.cell() + RisoPens.blobPts() (crayon + soft 4B pencil)'],
    ['flatCards', 'flat white/paper plot card', 'ground the box with shadowBox() + RisoPens.plotFill() Soft Pastel stock + edges(), never a flat PAL.paper rect'],
    ['unpenciledHand', 'unpenciled hand note', 'set hand notes in Shantell Sans 600 and call RisoPens.pencilizeHandText(fg, PAL) inside window.__ink.ready'],
    ['ungroundedPlots', 'ungrounded plot (open axes straight on the oil-pastel plate)', 'every plot/figure box needs shadowBox() + RisoPens.plotFill() Soft Pastel stock + edges()'],
    ['inlineSlashFraction', 'inline slash fraction in math', 'stack the fraction: \\frac{a}{b} or \\dfrac{a}{b}, never a / b'],
  ];
  const v4Samples = norm.slice();
  if (opts.annCheck && typeof opts.annCheck === 'object') v4Samples.push({ t: null, probe: opts.annCheck });
  const v4Totals = {};
  for (const [key, what, fix] of V4_CHECKS) {
    let peak = null;
    let first = null;
    for (const { t, probe } of v4Samples) {
      let v = probe[key] != null ? probe[key] : (key === 'inlineSlashFraction' ? probe.inlineSlashFractions : undefined);
      if (key === 'inlineSlashFraction') {
        // math items carry their raw LaTeX in str; flag inline slashes even when the probe did not count them
        const hits = [];
        for (const it of Array.isArray(probe.items) ? probe.items : []) {
          if (!it || (it.kind !== 'math' && it.kind !== 'tex' && typeof it.tex !== 'string')) continue;
          for (const h of findInlineSlashFractions(typeof it.tex === 'string' ? it.tex : String(it.str ?? ''))) hits.push(h);
        }
        if (hits.length) {
          if (Array.isArray(v)) v = [...v, ...hits];
          else if (hits.length >= v4Count(v)) v = hits;
        }
      }
      if (v == null) continue;
      const n = v4Count(v);
      if (peak == null || n > peak) peak = n;
      if (n > 0 && !first) first = { t, n, v };
    }
    if (peak == null) continue;
    v4Totals[key] = peak;
    if (first) {
      const at = first.t == null ? null : fmtT(first.t);
      const eg = v4Examples(first.v);
      addFail(
        fails,
        key,
        at,
        `${key}${at == null ? '' : ` at t=${at}`}: ${first.n} ${what}${eg ? ` (e.g. ${eg})` : ''}`,
        fix,
      );
    }
  }

  const domTextCutList = Array.isArray(opts.domTextCut) ? opts.domTextCut : [];
  const seenDomCut = new Set();
  for (const d of domTextCutList) {
    const sel = singleLine(d?.selector || d?.id || 'DOM element');
    const over = Math.max(1, Math.ceil(Number(d?.overflowPx ?? ((d?.scrollWidth || 0) - (d?.clientWidth || 0))) || 1));
    const key = `${sel}:${over}`;
    if (seenDomCut.has(key)) continue;
    seenDomCut.add(key);
    addFail(
      fails,
      'domTextCut',
      null,
      `domTextCut: ${sel} overflows horizontally by ${over} px`,
      'allow text wrapping or shorten UI text so scrollWidth <= clientWidth',
    );
  }

  return {
    pass: fails.length === 0,
    checks: {
      minFont: minFontResult,
      maxWords: maxWordsObserved,
      textOverlap: totalTextOverlap,
      layout: totalLayout,
      textOnLine: totalOnLine,
      labelFloat: totalFloats,
      nameGap: totalNameGap,
      outOfSafe: totalOutOfSafe,
      textCut: totalTextCut,
      hero: heroResult,
      motion: motionResult,
      boxedText: maxBoxedText,
      rawColour,
      dataColours,
      consoleErrors: consoleErrorCount,
      toneBehindText: totalToneBehindText,
      glowLeak: Boolean(firstGlowLeak),
      titleExclusive: !firstTitleConflict,
      titleWords: maxTitleWords,
      regViolation: totalRegViolations,
      domTextCut: domTextCutList.length,
      ...v4Totals,
    },
    fails,
  };
}

/**
 * Sample an open Inkpress page in Chrome and run all lint checks.
 * @param {object} page
 * @param {{comp?: string, target?: string, limits?: object, minFont?: number, rawSrc?: string}} [opts]
 * @returns {Promise<{pass: boolean, checks: object, fails: Array<{check: string, at: number|null, msg: string, fix: string}>}>}
 */
export async function runLint(page, opts = {}) {
  const meta = typeof page.meta === 'function' ? await page.meta() : null;
  const isStatic = await page.eval('Boolean(window.__ink && window.__ink.static)');
  const comp = opts.comp || meta?.comp || (isStatic ? 'static' : 'timed');
  const target = opts.target || meta?.target || null;
  const dur = Number(await page.eval('(window.__ink && window.__ink.dur) || 0')) || 0;
  const holds = opts.holds ?? meta?.holds ?? await page.eval('(window.Ink && Ink._holds && window.__ink && window.__ink.meta && Ink._holds[window.__ink.meta.id]) || (window.__ink && window.__ink.holds) || null');
  const motion = opts.motion ?? meta?.motion ?? null;

  const samples = [];
  if (comp === 'static') {
    const probe = await page.probe(0);
    samples.push({ t: probe?.t ?? 0, probe });
  } else {
    for (let t = 0; t <= dur + 1e-6; t += 0.5) {
      const tt = Math.min(dur, Math.round(t * 100) / 100);
      const probe = await page.probe(tt);
      samples.push({ t: probe?.t ?? tt, probe });
    }
  }

  let domTextCut = opts.domTextCut;
  if (domTextCut === undefined && typeof page.eval === 'function') {
    try {
      const found = await page.eval(`(() => {
        if (typeof document === 'undefined' || !document.querySelectorAll) return [];
        const sels = ['#say', '.btn', '.dot', '.knob'];
        const out = [];
        for (const sel of sels) {
          const nodes = document.querySelectorAll(sel);
          for (let idx = 0; idx < nodes.length; idx++) {
            const el = nodes[idx];
            if (!el || el.offsetParent === null) continue;
            const over = el.scrollWidth - el.clientWidth;
            if (over > 1) {
              const label = el.id ? '#' + el.id : sel + (nodes.length > 1 ? '[' + idx + ']' : '');
              out.push({ selector: label, overflowPx: Math.ceil(over), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
            }
          }
        }
        return out;
      })()`);
      domTextCut = Array.isArray(found) ? found : [];
    } catch {
      domTextCut = [];
    }
  }

  return evaluate(samples, {
    ...opts,
    comp,
    target,
    dur,
    holds,
    motion,
    domTextCut,
    errors: page.errors || [],
  });
}

function parseCliArgs(argv) {
  let pagePath = null;
  let scene = null;
  let look = 'plate';
  let pal = null;
  let comp = null;
  let target = null;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--scene') { scene = argv[++i]; }
    else if (a === '--look') { look = argv[++i]; }
    else if (a === '--pal') { pal = argv[++i]; }
    else if (a === '--comp') { comp = argv[++i]; }
    else if (a === '--target') { target = argv[++i]; }
    else if (!a.startsWith('-') && !pagePath) { pagePath = a; }
    else throw new Error(`Unknown or unexpected argument: ${a}`);
  }
  return { pagePath, scene, look, pal, comp, target };
}

async function runCli() {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.pagePath) {
    console.error('Usage: node tools/lint.mjs <page.html> --scene <id> [--look plate] [--pal rose] [--comp timed|static] [--target slide]');
    process.exit(1);
  }

  const absPage = path.resolve(args.pagePath);
  const url = pathToFileURL(absPage);
  if (args.scene) url.searchParams.set('scene', args.scene);
  if (args.look) url.searchParams.set('look', args.look);
  if (args.pal) url.searchParams.set('pal', args.pal);
  url.searchParams.set('ui', '0');
  url.searchParams.set('t', '0');

  let rawSrc = null;
  if (args.scene) {
    const beside = path.join(path.dirname(absPage), 'scenes', `${args.scene}.js`);
    const fromRoot = path.join(ROOT, 'scenes', `${args.scene}.js`);
    const sceneFile = fs.existsSync(beside) ? beside : (fs.existsSync(fromRoot) ? fromRoot : null);
    if (sceneFile) rawSrc = fs.readFileSync(sceneFile, 'utf8');
  }
  if (rawSrc == null && absPage.toLowerCase().endsWith('.html') && fs.existsSync(absPage)) {
    const html = fs.readFileSync(absPage, 'utf8');
    const inlineBodies = [];
    for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (/\bsrc\s*=/i.test(m[1] || '')) continue;
      const body = (m[2] || '').trim();
      if (body) inlineBodies.push(body);
    }
    if (inlineBodies.length > 0) rawSrc = inlineBodies.join('\n');
  }

  const report = await withBrowser(async (browser) => {
    const page = await browser.page(url.toString());
    try {
      return await runLint(page, {
        comp: args.comp || undefined,
        target: args.target || undefined,
        rawSrc,
      });
    } finally {
      await page.close();
    }
  });

  console.log(JSON.stringify(report, null, 2));
  if (!report.pass) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
