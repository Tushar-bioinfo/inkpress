import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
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
  graphicFillFail: 0.45,
  graphicFillWarn: 0.55,
  paletteMinDeltaE: 18,
  maxActivePanels: 2,
  labelContainer: 0,
  greekOutsideKatex: 0,
  greekFallback: 0,
  rawLatexInText: 0,
  textBackdrop: 0,
  nightFillStrength: 0,
  nightFillMaxScale: 0.55,
  nightFillMaxOp: 0.78,
  focusNoContainer: 0,
  focusBlurOnlyDimmed: 0,
  waxBandMaxFrac: 0.8,
  nightBandMinContrast: 3.0,
  focusMaxScale: 1.0,
  attentionChoreography: 0,
  canvasUtilMinAreaFail: 0.42,
  canvasUtilMinAreaWarn: 0.55,
  canvasUtilMinWFail: 0.58,
  canvasUtilMinHFail: 0.55,
  canvasUtilMaxTopFrac: 0.22,
  canvasUtilMaxBottomFrac: 0.24,
  canvasUtilMaxSideFrac: 0.22,
  textScaleLabelFail: 38,
  textScaleLabelWarn: 42,
  textScaleMathFail: 56,
  textScaleMathWarn: 60,
  restingContrastRegular: 3.5,
  restingContrastLarge: 3.0,
  restingContrastLargePx: 36,
  motionLiveness: 0,
  motionLivenessMinSpeechSec: 2.0,
  rosePensOnly: 0,
  noBreathe: 0,
  focusNoJump: 0,
  focusNoJumpMaxDelta: 0.06,
  focusNoDip: 0,
  spotOnePlace: 0,
  nightNoShimmer: 0,
  nightNoBreathe: 0,
  noCrossOrStrike: 0,
  rejectBracketClear: 0,
  rejectOveruseMax: 1,
  rejectClearZone: 28,
  multiLitFrame: 0,
  noContainerGlow: 0,
  eqAccentTable: 0,
  thinkCardUnfocused: 0,
});

export const QUALIFIED_SYMBOL_RE = /(?:pop\.|population|sample|true)\s+(?:mean|SD|std|variance|SE|standard error)\s+of\s+/i;

export const SAFE_BOX_TEACHING = Object.freeze({
  x: 84,
  y: 84,
  w: 1752,
  h: 912,
  cols: 32,
  rows: 18,
});

export const CONTRASTING_PALETTE_PAIRS = Object.freeze([
  ['ink', 'paper'],
  ['mathInk', 'paper'],
  ['c1', 'c2'],
  ['c2', 'c3'],
]);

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
  if (patch.graphicFillFail != null) out.graphicFillFail = Number(patch.graphicFillFail);
  if (patch.graphicFillWarn != null) out.graphicFillWarn = Number(patch.graphicFillWarn);
  if (patch.paletteMinDeltaE != null) out.paletteMinDeltaE = Number(patch.paletteMinDeltaE);
  if (patch.maxActivePanels != null) out.maxActivePanels = Number(patch.maxActivePanels);
  if (patch.labelContainer != null) out.labelContainer = Number(patch.labelContainer);
  if (patch.greekOutsideKatex != null) out.greekOutsideKatex = Number(patch.greekOutsideKatex);
  if (patch.greekFallback != null) out.greekFallback = Number(patch.greekFallback);
  if (patch.textBackdrop != null) out.textBackdrop = Number(patch.textBackdrop);
  if (patch.nightFillStrength != null) out.nightFillStrength = Number(patch.nightFillStrength);
  if (patch.nightFillMaxScale != null) out.nightFillMaxScale = Number(patch.nightFillMaxScale);
  if (patch.nightFillMaxOp != null) out.nightFillMaxOp = Number(patch.nightFillMaxOp);
  if (patch.focusNoContainer != null) out.focusNoContainer = Number(patch.focusNoContainer);
  if (patch.focusBlurOnlyDimmed != null) out.focusBlurOnlyDimmed = Number(patch.focusBlurOnlyDimmed);
  else if (patch.focusNoBlur != null) out.focusBlurOnlyDimmed = Number(patch.focusNoBlur);
  if (patch.waxBandMaxFrac != null) out.waxBandMaxFrac = Number(patch.waxBandMaxFrac);
  if (patch.nightBandMinContrast != null) out.nightBandMinContrast = Number(patch.nightBandMinContrast);
  if (patch.focusMaxScale != null) out.focusMaxScale = Number(patch.focusMaxScale);
  if (patch.attentionChoreography != null) {
    out.attentionChoreography = patch.attentionChoreography === false ? false : Number(patch.attentionChoreography);
  }
  for (const k of [
    'canvasUtilMinAreaFail', 'canvasUtilMinAreaWarn', 'canvasUtilMinWFail', 'canvasUtilMinHFail',
    'canvasUtilMaxTopFrac', 'canvasUtilMaxBottomFrac', 'canvasUtilMaxSideFrac',
    'textScaleLabelFail', 'textScaleLabelWarn', 'textScaleMathFail', 'textScaleMathWarn',
    'restingContrastRegular', 'restingContrastLarge', 'restingContrastLargePx',
    'motionLivenessMinSpeechSec', 'focusNoJumpMaxDelta', 'rejectOveruseMax', 'rejectClearZone',
  ]) {
    if (patch[k] != null) out[k] = Number(patch[k]);
  }
  if (patch.motionLiveness != null) {
    out.motionLiveness = patch.motionLiveness === false ? false : Number(patch.motionLiveness);
  }
  for (const k of [
    'rosePensOnly', 'noBreathe', 'focusNoJump', 'focusNoDip', 'spotOnePlace',
    'nightNoShimmer', 'nightNoBreathe', 'noCrossOrStrike', 'rejectBracketClear',
    'multiLitFrame', 'noContainerGlow', 'rawLatexInText', 'eqAccentTable', 'thinkCardUnfocused',
  ]) {
    if (patch[k] != null) out[k] = patch[k] === false ? false : Number(patch[k]);
  }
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

function isWordCountableKind(kind) {
  const k = kind || 'label';
  return k === 'label' || k === 'tag' || k === 'note' || k === 'title';
}

function countActualWords(str) {
  const tokens = String(str ?? '').trim().split(/\s+/).filter(Boolean);
  let count = 0;
  for (const tok of tokens) {
    if (/[A-Za-z]/.test(tok)) count += 1;
  }
  return count;
}

export function isQualifiedSymbolItem(it) {
  if (!it || isStructItem(it) || !isWordCountableKind(it.kind)) return false;
  const str = String(it.str ?? '');
  if (!(it.qual === true || QUALIFIED_SYMBOL_RE.test(str))) return false;
  const actualWords = countActualWords(str);
  return actualWords > 0 && actualWords <= 7;
}

function countStructLabelWords(items) {
  if (!Array.isArray(items)) return 0;
  let words = 0;
  for (const it of items) {
    if (it?.struct !== true) continue;
    if (isWordCountableKind(it.kind)) {
      const m = String(it?.str ?? '').match(/[A-Za-z]{2,}/g);
      if (m) words += m.length;
    }
  }
  return words;
}

function countQualifiedWordReduction(items) {
  if (!Array.isArray(items)) return 0;
  let reduction = 0;
  for (const it of items) {
    if (!isQualifiedSymbolItem(it)) continue;
    const m = String(it?.str ?? '').match(/[A-Za-z]{2,}/g);
    const rawCount = m ? m.length : 0;
    if (rawCount > 1) reduction += rawCount - 1;
  }
  return reduction;
}

function countWordsInItems(items, distinctOnly = false) {
  if (!Array.isArray(items)) return 0;
  let words = 0;
  const seen = new Set();
  for (const it of items) {
    if (isStructItem(it)) continue;
    if (isWordCountableKind(it?.kind)) {
      if (isQualifiedSymbolItem(it)) {
        words += 1;
        seen.add(`qual:${String(it?.str ?? '').trim().toLowerCase()}`);
      } else {
        const m = String(it?.str ?? '').match(/[A-Za-z]{2,}/g);
        if (m) { words += m.length; for (const w of m) seen.add(w.toLowerCase()); }
      }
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

function mergeHoldRanges(ranges) {
  if (!ranges.length) return [];
  const sorted = ranges.slice().sort((a, b) => a[0] - b[0]);
  const merged = [sorted[0].slice()];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    const last = merged[merged.length - 1];
    if (cur[0] <= last[1] + 0.02) last[1] = Math.max(last[1], cur[1]);
    else merged.push(cur.slice());
  }
  return merged;
}

function nonHoldSpan(a, b, holdRanges) {
  if (b <= a) return 0;
  let covered = 0;
  for (const [ha, hb] of mergeHoldRanges(holdRanges)) {
    const lo = Math.max(a, ha - 0.05);
    const hi = Math.min(b, hb + 0.05);
    if (hi > lo) covered += hi - lo;
  }
  return Math.max(0, (b - a) - covered);
}

function stepInHold(tPrev, tCur, probeCur, holdRanges) {
  if (probeCur?.hold === true) return true;
  if (holdRanges.some(([a, b]) => tPrev >= a - 0.05 && tCur <= b + 0.05)) return true;
  return holdRanges.length > 0 && nonHoldSpan(tPrev, tCur, holdRanges) <= 0.02;
}

function segIntersectsRect(x0, y0, x1, y1, rx, ry, rw, rh) {
  let t0 = 0;
  let t1 = 1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const checks = [
    [-dx, x0 - rx],
    [dx, (rx + rw) - x0],
    [-dy, y0 - ry],
    [dy, (ry + rh) - y0],
  ];
  for (let i = 0; i < 4; i++) {
    const p = checks[i][0];
    const q = checks[i][1];
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t1 >= t0;
}

/**
 * Partition the teaching safe box [84..1836, 84..996] into a 32x18 occupancy grid (576 tiles)
 * and compute graphicFill and 2x2 quadrant coverage from drawn non-text graphic primitives.
 */
export function computeGraphicGrid(graphicBoxes, opts = {}) {
  const safe = opts.safeBox || SAFE_BOX_TEACHING;
  const cols = Number(opts.cols ?? safe.cols ?? 32);
  const rows = Number(opts.rows ?? safe.rows ?? 18);
  const totalTiles = cols * rows;
  const tileW = safe.w / cols;
  const tileH = safe.h / rows;
  const list = Array.isArray(graphicBoxes) ? graphicBoxes : [];

  const boxes = [];
  for (const g of list) {
    if (!g || typeof g !== 'object') continue;
    const x = Number(g.x);
    const y = Number(g.y);
    const w = Number(g.w);
    const h = Number(g.h);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const pts = Array.isArray(g.pts) && g.pts.length >= 2 ? g.pts : null;
    const pad = pts ? Math.max(0, Number(g.sw || 2) * 0.5) : 0;
    const effW = Math.max(Number.isFinite(w) ? w : 0, 1e-3);
    const effH = Math.max(Number.isFinite(h) ? h : 0, 1e-3);
    boxes.push({ x, y, w: effW, h: effH, pts, pad });
  }

  let occupiedTiles = 0;
  const quadrants = [0, 0, 0, 0];
  const halfCols = cols / 2;
  const halfRows = rows / 2;

  for (let r = 0; r < rows; r++) {
    const ry = safe.y + r * tileH;
    for (let c = 0; c < cols; c++) {
      const rx = safe.x + c * tileW;
      let hit = false;
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        if (b.pts) {
          const px = rx - b.pad;
          const py = ry - b.pad;
          const pw = tileW + b.pad * 2;
          const ph = tileH + b.pad * 2;
          if (b.x + b.w < px || b.x > px + pw || b.y + b.h < py || b.y > py + ph) continue;
          for (let k = 1; k < b.pts.length; k++) {
            const p0 = b.pts[k - 1];
            const p1 = b.pts[k];
            if (segIntersectsRect(p0[0], p0[1], p1[0], p1[1], px, py, pw, ph)) {
              hit = true;
              break;
            }
          }
          if (hit) break;
        } else if (b.x < rx + tileW && b.x + b.w > rx && b.y < ry + tileH && b.y + b.h > ry) {
          hit = true;
          break;
        }
      }
      if (hit) {
        occupiedTiles += 1;
        const qi = (r >= halfRows ? 2 : 0) + (c >= halfCols ? 1 : 0);
        quadrants[qi] += 1;
      }
    }
  }

  const graphicFill = totalTiles > 0 ? Number((occupiedTiles / totalTiles).toFixed(4)) : 0;
  let maxQuadrantTiles = 0;
  let maxQuadrantIndex = 0;
  for (let qi = 0; qi < 4; qi++) {
    if (quadrants[qi] > maxQuadrantTiles) {
      maxQuadrantTiles = quadrants[qi];
      maxQuadrantIndex = qi;
    }
  }
  const maxQuadrantShare = occupiedTiles > 0 ? Number((maxQuadrantTiles / occupiedTiles).toFixed(4)) : 0;
  const quadrantWaste = Boolean(occupiedTiles > 0 && (maxQuadrantTiles / occupiedTiles) > 0.70 && (occupiedTiles / totalTiles) < 0.35);

  return {
    cols,
    rows,
    totalTiles,
    occupiedTiles,
    graphicFill,
    quadrants,
    maxQuadrantTiles,
    maxQuadrantIndex,
    maxQuadrantShare,
    quadrantWaste,
  };
}

function parseHexRgb(hex) {
  if (typeof hex !== 'string') return null;
  let h = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(h)) {
    h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  } else if (/^[0-9a-fA-F]{8}$/.test(h)) {
    h = h.slice(0, 6);
  }
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToLab(rgb) {
  const lin = (v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const r = lin(rgb[0]);
  const g = lin(rgb[1]);
  const b = lin(rgb[2]);
  const X = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  const Y = (0.2126729 * r + 0.7151522 * g + 0.0721750 * b) / 1.00000;
  const Z = (0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / 1.08883;
  const eps = 216 / 24389;
  const kap = 24389 / 27;
  const f = (t) => (t > eps ? Math.cbrt(t) : (kap * t + 16) / 116);
  const fx = f(X);
  const fy = f(Y);
  const fz = f(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/**
 * Exact standard CIEDE2000 (Delta E 00) perceptual color difference between two hex colors.
 */
export function ciede2000(hexA, hexB) {
  const rgbA = parseHexRgb(hexA);
  const rgbB = parseHexRgb(hexB);
  if (!rgbA || !rgbB) return NaN;
  const [L1, a1, b1] = rgbToLab(rgbA);
  const [L2, a2, b2] = rgbToLab(rgbB);
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cbar = (C1 + C2) * 0.5;
  const Cbar7 = Math.pow(Cbar, 7);
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + Math.pow(25, 7))));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);
  const h1p = C1p === 0 ? 0 : ((Math.atan2(b1, a1p) / rad) + 360) % 360;
  const h2p = C2p === 0 ? 0 : ((Math.atan2(b2, a2p) / rad) + 360) % 360;

  const dLp = L2 - L1;
  const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    const dh = h2p - h1p;
    if (Math.abs(dh) <= 180) dhp = dh;
    else dhp = dh > 180 ? dh - 360 : dh + 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp * 0.5) * rad);

  const Lbarp = (L1 + L2) * 0.5;
  const Cbarp = (C1p + C2p) * 0.5;
  let Hbarp;
  if (C1p * C2p === 0) Hbarp = h1p + h2p;
  else if (Math.abs(h1p - h2p) <= 180) Hbarp = (h1p + h2p) * 0.5;
  else Hbarp = (h1p + h2p < 360) ? (h1p + h2p + 360) * 0.5 : (h1p + h2p - 360) * 0.5;

  const T = 1
    - 0.17 * Math.cos((Hbarp - 30) * rad)
    + 0.24 * Math.cos((2 * Hbarp) * rad)
    + 0.32 * Math.cos((3 * Hbarp + 6) * rad)
    - 0.20 * Math.cos((4 * Hbarp - 63) * rad);
  const dTheta = 30 * Math.exp(-Math.pow((Hbarp - 275) / 25, 2));
  const Cbarp7 = Math.pow(Cbarp, 7);
  const RC = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + Math.pow(25, 7)));
  const L50sq = Math.pow(Lbarp - 50, 2);
  const SL = 1 + (0.015 * L50sq) / Math.sqrt(20 + L50sq);
  const SC = 1 + 0.045 * Cbarp;
  const SH = 1 + 0.015 * Cbarp * T;
  const RT = -Math.sin(2 * dTheta * rad) * RC;

  return Math.sqrt(
    Math.pow(dLp / SL, 2)
    + Math.pow(dCp / SC, 2)
    + Math.pow(dHp / SH, 2)
    + RT * (dCp / SC) * (dHp / SH),
  );
}

function resolvePaletteColorHex(val, palette) {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  if (parseHexRgb(trimmed)) return trimmed.toLowerCase();
  if (palette && typeof palette[trimmed] === 'string' && parseHexRgb(palette[trimmed])) {
    return palette[trimmed].toLowerCase();
  }
  const catM = /^cat([1-4])$/.exec(trimmed);
  if (catM && palette) {
    const fbKey = `c${catM[1]}`;
    if (typeof palette[fbKey] === 'string' && parseHexRgb(palette[fbKey])) {
      return palette[fbKey].toLowerCase();
    }
  }
  return null;
}

function normalizeSemanticPairs(semanticPairs) {
  if (!semanticPairs) return [];
  const rawList = Array.isArray(semanticPairs) ? semanticPairs : [semanticPairs];
  const out = [];
  for (const entry of rawList) {
    if (!entry) continue;
    if (Array.isArray(entry) && entry.length >= 2) {
      out.push({ aName: String(entry[0]), aVal: entry[0], bName: String(entry[1]), bVal: entry[1], name: `${entry[0]}-${entry[1]}` });
    } else if (typeof entry === 'object') {
      if (Array.isArray(entry.pair) && entry.pair.length >= 2) {
        out.push({
          aName: String(entry.pair[0]),
          aVal: entry.pair[0],
          bName: String(entry.pair[1]),
          bVal: entry.pair[1],
          name: entry.name || `${entry.pair[0]}-${entry.pair[1]}`,
        });
      } else if (entry.a != null && entry.b != null) {
        out.push({
          aName: String(entry.aName || entry.a),
          aVal: entry.a,
          bName: String(entry.bName || entry.b),
          bVal: entry.b,
          name: entry.name || `${entry.aName || entry.a}-${entry.bName || entry.b}`,
        });
      } else {
        const keys = Object.keys(entry).filter((k) => entry[k] != null && typeof entry[k] === 'string');
        if (keys.length >= 2) {
          out.push({
            aName: keys[0],
            aVal: entry[keys[0]],
            bName: keys[1],
            bVal: entry[keys[1]],
            name: `${keys[0]}-${keys[1]}`,
          });
        }
      }
    }
  }
  return out;
}

/**
 * Check perceptual separation (CIEDE2000 >= minDeltaE) on contrasting semantic palette pairs ONLY
 * (ink/paper, mathInk/paper, c1/c2, c2/c3, plus any scene-declared custom semanticPairs).
 * Never fails intentional same-family rose c1-c3 (9.4), c2-c4 (6.7), or night ink === mathInk.
 */
export function checkPaletteCollision(palette, semanticPairs = [], opts = {}) {
  const minDeltaE = opts.minDeltaE != null ? Number(opts.minDeltaE) : DEFAULT_LIMITS.paletteMinDeltaE;
  const pal = palette && typeof palette === 'object' ? palette : {};
  const checked = [];
  const collisions = [];

  const testPair = (pairName, aRef, bRef) => {
    const hexA = resolvePaletteColorHex(aRef, pal);
    const hexB = resolvePaletteColorHex(bRef, pal);
    if (!hexA || !hexB) return;
    const sameHex = hexA === hexB;
    const deltaE = sameHex ? 0 : ciede2000(hexA, hexB);
    const rec = { pair: pairName, hexA, hexB, deltaE: Number(deltaE.toFixed(2)), sameHex };
    checked.push(rec);
    if (sameHex || !(deltaE >= minDeltaE)) {
      collisions.push(rec);
    }
  };

  for (const [kA, kB] of CONTRASTING_PALETTE_PAIRS) {
    if (pal[kA] != null && pal[kB] != null) {
      testPair(`${kA}-${kB}`, pal[kA], pal[kB]);
    }
  }
  for (const sp of normalizeSemanticPairs(semanticPairs)) {
    testPair(sp.name, sp.aVal, sp.bVal);
  }

  return {
    pass: collisions.length === 0,
    minDeltaE,
    checked,
    collisions,
  };
}

function isCrayonToothFilter(entry) {
  if (!entry) return true;
  if (typeof entry === 'string') {
    const s = entry.trim();
    if (!s || s.toLowerCase() === 'none') return true;
    return /^url\(\s*['"]?(?:[^'")#]*)?#crayon-c1-(?:0|sm)['"]?\s*\)$/i.test(s);
  }
  const kind = String(entry.kind || '');
  const id = String(entry.id || '').trim();
  const val = String(entry.value || '').trim();
  if (kind === 'svg-filter') {
    if ((id !== 'crayon-c1-0' && id !== 'crayon-c1-sm') || entry.hasBlur) return false;
    return !/feGaussianBlur|feDropShadow/i.test(val);
  }
  if (!val || val.toLowerCase() === 'none') return true;
  return /^url\(\s*['"]?(?:[^'")#]*)?#crayon-c1-(?:0|sm)['"]?\s*\)$/i.test(val);
}

function extractS2BlurId(entry) {
  if (!entry) return '';
  if (typeof entry === 'string') {
    const m = /#(ink-s2-blur-\d+)/i.exec(entry);
    return m ? m[1] : '';
  }
  const id = String(entry.id || '').trim();
  if (/^ink-s2-blur-\d+$/i.test(id)) return id;
  const m = /#(ink-s2-blur-\d+)/i.exec(String(entry.value || ''));
  return m ? m[1] : '';
}

function isValidS2BlurFilter(entry, blurPx = loadRoseLockedSpec().blurPx) {
  if (!entry) return false;
  if (typeof entry === 'string') {
    const s = entry.trim();
    if (!s || /drop-shadow|feDropShadow/i.test(s) || !/#ink-s2-blur-\d+/i.test(s)) return false;
    const leftover = s.replace(/url\(\s*['"]?(?:[^'")#]*)?#(?:crayon-c1-(?:0|sm)|ink-s2-blur-\d+)['"]?\s*\)/gi, '').trim();
    return leftover === '';
  }
  if (entry.onFocused === true || entry.onStructure === true || entry.onUnlitInFocusedEq === true || entry.inFocusedEquation === true || entry.dimmed === false) {
    return false;
  }
  if (entry.stdDeviation != null && Math.abs(Number(entry.stdDeviation) - blurPx) >= 1e-3) return false;
  if (entry.s2Blur === false) return false;
  const kind = String(entry.kind || '');
  const id = String(entry.id || '').trim();
  const val = String(entry.value || '').trim();
  if (/drop-shadow|feDropShadow/i.test(val)) return false;
  if (kind === 'svg-filter') {
    if (!/^ink-s2-blur-\d+$/i.test(id)) return false;
    if (/<feGaussianBlur/i.test(val)) {
      const sdM = /stdDeviation\s*=\s*["']([^"']+)["']/i.exec(val);
      const sd = sdM ? Number(sdM[1].trim().split(/[\s,]+/)[0]) : NaN;
      if (!Number.isFinite(sd) || Math.abs(sd - blurPx) >= 1e-3) return false;
      if (/<feComposite/i.test(val) && !/<feComposite\b[^>]*\boperator\s*=\s*["']arithmetic["']/i.test(val)) return false;
    }
    return true;
  }
  if (entry.s2Blur === true && (!val || /#ink-s2-blur-\d+/i.test(val))) {
    if (!val) return /^ink-s2-blur-\d+$/i.test(id);
    const leftover = val.replace(/url\(\s*['"]?(?:[^'")#]*)?#(?:crayon-c1-(?:0|sm)|ink-s2-blur-\d+)['"]?\s*\)/gi, '').trim();
    return leftover === '';
  }
  if (!/#ink-s2-blur-\d+/i.test(val)) return false;
  const leftover = val.replace(/url\(\s*['"]?(?:[^'")#]*)?#(?:crayon-c1-(?:0|sm)|ink-s2-blur-\d+)['"]?\s*\)/gi, '').trim();
  return leftover === '';
}

function isValidS2Usage(u, blurPx = loadRoseLockedSpec().blurPx) {
  if (!u || typeof u !== 'object') return false;
  const v = String(u.value || '');
  if (/drop-shadow|feDropShadow/i.test(v)) return false;
  if (!/^ink-s2-blur-\d+$/i.test(String(u.id || '').trim()) && !isValidS2BlurFilter(v, blurPx)) return false;
  const sd = u.stdDeviation != null ? Number(u.stdDeviation) : NaN;
  if (!Number.isFinite(sd) || Math.abs(sd - blurPx) >= 1e-3) return false;
  return Boolean(u.dimmed === true && !u.onFocused && !u.onStructure && !u.onUnlitInFocusedEq && !u.inFocusedEquation);
}

export function isAllowedLightFilter(entry, opts = null) {
  return isCrayonToothFilter(entry) || isValidS2BlurFilter(entry, expectedS2BlurPx(opts));
}

export function isAllowedNightGlowFilter(entry) {
  if (!entry) return true;
  if (isCrayonToothFilter(entry)) return true;
  if (typeof entry === 'string') {
    const s = entry.trim();
    if (/drop-shadow|feDropShadow|ink-s2-blur-/i.test(s)) return false;
    return /^url\(\s*['"]?(?:[^'")#]*)?#ink-glow-b\d+(?:_\d+)?['"]?\s*\)$/i.test(s);
  }
  const kind = String(entry.kind || '');
  const id = String(entry.id || '').trim();
  const val = String(entry.value || '').trim();
  if (/drop-shadow|feDropShadow|ink-s2-blur-/i.test(val) || /^ink-s2-blur-/i.test(id)) return false;
  if (kind === 'svg-filter') {
    return (/^ink-glow-b\d+(?:_\d+)?$/.test(id) || /^url\(\s*['"]?(?:[^'")#]*)?#ink-glow-b\d+(?:_\d+)?['"]?\s*\)$/i.test(val)) && !/feDropShadow/i.test(val);
  }
  if (/^url\(\s*['"]?(?:[^'")#]*)?#ink-glow-b\d+(?:_\d+)?['"]?\s*\)$/i.test(val)) return true;
  return Boolean(entry.engineGlow && /^(?:blur\s*\([^)]+\)|url\(\s*['"]?#ink-glow-b\d+(?:_\d+)?['"]?\s*\))$/i.test(val));
}

export function checkLightPaletteFilters(filters, opts = {}) {
  if (opts.dark === true) {
    return { pass: true, disallowed: [], allowed: Array.isArray(filters) ? filters.slice() : [] };
  }
  const list = Array.isArray(filters) ? filters : [];
  const usageMap = new Map();
  if (Array.isArray(opts.blurFilters)) {
    for (const u of opts.blurFilters) {
      const fid = extractS2BlurId(u);
      if (!fid) continue;
      if (!usageMap.has(fid)) usageMap.set(fid, []);
      usageMap.get(fid).push(u);
    }
  }
  const s2BlurPx = expectedS2BlurPx(opts);
  const disallowed = [];
  const allowed = [];
  for (const entry of list) {
    let ok = isAllowedLightFilter(entry, opts);
    if (ok && !isCrayonToothFilter(entry)) {
      const fid = extractS2BlurId(entry);
      const usages = fid ? usageMap.get(fid) : null;
      if (usages && usages.length > 0 && !usages.every((u) => isValidS2Usage(u, s2BlurPx))) ok = false;
    }
    if (ok) allowed.push(entry);
    else disallowed.push(entry);
  }
  return { pass: disallowed.length === 0, disallowed, allowed };
}

// ---------- Visual-Lock Gates (Scale 1.0, Rose Duotone, Night Glow, L3, S1, Night Band Contrast) ----------

const GREEK_OUTSIDE_KATEX_RE = /[\u00b5\u0370-\u03FF\u1F00-\u1FFF\u0304]/;
const RAW_LATEX_CMD_RE = /\\[A-Za-z]{2,}\b/;
const RAW_LATEX_BRACE_RE = /[_^]\{[^}]+\}/;
const WINDOWS_PATH_RE = /(?:[A-Za-z]:\\[^\s"'<>|{}()]+|(?<=^|[\s"'(])\\\\[A-Za-z0-9._-]+(?:\\[^\s"'<>|{}()]+)+|\b[A-Za-z0-9_.-]+(?:\\[A-Za-z0-9_.-]+)+\.[A-Za-z0-9]{1,6}\b)/g;
const BLUR_FILTER_RE = /blur\s*\(|drop-shadow\s*\(|feGaussianBlur|feDropShadow/i;

function maskFilePaths(str) {
  const raw = String(str || '');
  if (raw.indexOf('\\') === -1) return raw;
  return raw.replace(WINDOWS_PATH_RE, (m) => ' '.repeat(m.length));
}

function hasRawLatexText(str) {
  const masked = maskFilePaths(str);
  return RAW_LATEX_CMD_RE.test(masked) || RAW_LATEX_BRACE_RE.test(masked);
}

function relLumHex(hex) {
  const rgb = parseHexRgb(hex);
  if (!rgb) return NaN;
  const lin = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function mixHexLinear(hexA, hexB, t) {
  const a = parseHexRgb(hexA);
  const b = parseHexRgb(hexB);
  if (!a || !b) return null;
  const p = Math.max(0, Math.min(1, Number(t) || 0));
  return '#' + [0, 1, 2].map((i) => Math.round(a[i] * (1 - p) + b[i] * p).toString(16).padStart(2, '0')).join('');
}

export function wcagContrast(hexA, hexB) {
  const la = relLumHex(hexA);
  const lb = relLumHex(hexB);
  if (!Number.isFinite(la) || !Number.isFinite(lb)) return NaN;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * Focus must keep scale <= focusMaxScale (1.0), use zero closed/rounded container behind text,
 * and on Rose allow fixed stdDeviation=ROSE_FOCUS.blurPx S2 blur ONLY on dimmed siblings (never focused items,
 * structure, unlit symbols inside a focused equation, non-ROSE_FOCUS.blurPx sigma, or Night elements).
 */
export function checkFocusRules(probe, opts = {}) {
  const maxScale = opts.focusMaxScale != null ? Number(opts.focusMaxScale) : DEFAULT_LIMITS.focusMaxScale;
  const isDark = Boolean(opts && opts.dark != null ? opts.dark : (probe && probe.palette && probe.palette.dark));
  const s2BlurPx = expectedS2BlurPx(opts?.roseFocusSpec || opts?.blurPx != null ? opts : probe);
  const containers = [];
  const blurs = [];
  const scaleViolations = [];
  if (!probe || typeof probe !== 'object') {
    return { pass: true, containers, blurs, scaleViolations };
  }
  if (Array.isArray(probe.focusContainers)) {
    for (const fc of probe.focusContainers) if (fc) containers.push(fc);
  }

  const seenBlur = new Set();
  const pushBlur = (rec, reason) => {
    const obj = typeof rec === 'string' ? { kind: 'filter', value: rec } : { ...rec };
    if (reason && !obj.reason) obj.reason = reason;
    const key = `${obj.id || ''}:${obj.value || obj.kind || 'blur'}:${obj.reason || ''}`;
    if (seenBlur.has(key)) return;
    seenBlur.add(key);
    blurs.push(obj);
  };
  const s2Reason = (u) => {
    if (!u || typeof u !== 'object') return 'disallowed blur';
    if (u.onFocused) return 'blur applied to focused item';
    if (u.onStructure) return 'blur applied to structure (frame/axes/plotBox/washes)';
    if (u.onUnlitInFocusedEq || u.inFocusedEquation) return 'blur applied to unlit symbol inside focused equation';
    if (u.stdDeviation != null && Math.abs(Number(u.stdDeviation) - s2BlurPx) >= 1e-3) {
      return `non-${s2BlurPx}px stdDeviation=${u.stdDeviation}`;
    }
    if (u.dimmed === false) return 'blur applied to non-dimmed item';
    return `disallowed blur on Rose (only fixed ${s2BlurPx}px #ink-s2-blur-* on dimmed siblings allowed)`;
  };

  const blurFilters = Array.isArray(probe.blurFilters) ? probe.blurFilters : [];
  const s2UsagesById = new Map();
  for (const bf of blurFilters) {
    if (!bf || typeof bf !== 'object') continue;
    const fid = extractS2BlurId(bf);
    if (!fid) continue;
    if (!s2UsagesById.has(fid)) s2UsagesById.set(fid, []);
    s2UsagesById.get(fid).push(bf);
  }

  for (const bf of blurFilters) {
    if (!bf) continue;
    if (typeof bf === 'object' && (bf.inFocusedEquation === true || bf.onUnlitInFocusedEq === true)) {
      pushBlur(bf, 'blur applied to unlit symbol inside focused equation');
      continue;
    }
    if (isDark) {
      if (!isAllowedNightGlowFilter(bf)) pushBlur(bf, 'blur is disallowed on Night');
    } else if (!isValidS2Usage(bf, s2BlurPx)) {
      pushBlur(bf, s2Reason(bf));
    }
  }

  if (Array.isArray(probe.focusBlurs)) {
    for (const fb of probe.focusBlurs) {
      if (!fb) continue;
      if (typeof fb === 'object' && (fb.inFocusedEquation === true || fb.onUnlitInFocusedEq === true)) {
        pushBlur(fb, 'blur applied to unlit symbol inside focused equation');
        continue;
      }
      if (isDark) {
        if (isAllowedNightGlowFilter(fb)) continue;
        pushBlur(fb, 'disallowed Night blur/drop-shadow');
        continue;
      }
      if (isValidS2BlurFilter(fb, s2BlurPx)) {
        const fid = extractS2BlurId(fb);
        const usages = fid ? s2UsagesById.get(fid) : null;
        if (usages && usages.length > 0) {
          if (usages.every((u) => isValidS2Usage(u, s2BlurPx))) continue;
          // Bad usage already recorded in blurFilters loop above
          continue;
        }
      }
      pushBlur(fb, s2Reason(typeof fb === 'object' ? fb : null));
    }
  }

  if (Array.isArray(probe.filters)) {
    for (const fl of probe.filters) {
      if (!fl) continue;
      const val = typeof fl === 'string' ? fl : String(fl.value || '');
      const hasAnyBlur = Boolean((typeof fl === 'object' && (fl.hasBlur || fl.s2Blur)) || BLUR_FILTER_RE.test(val) || /#ink-s2-blur-\d+/i.test(val));
      if (!hasAnyBlur) continue;
      if (typeof fl === 'object' && (fl.inFocusedEquation === true || fl.onUnlitInFocusedEq === true)) {
        pushBlur(fl, 'blur applied to unlit symbol inside focused equation');
        continue;
      }
      if (isDark) {
        if (isAllowedNightGlowFilter(fl)) continue;
        pushBlur(fl, 'disallowed Night blur/drop-shadow');
        continue;
      }
      if (isValidS2BlurFilter(fl, s2BlurPx)) {
        const fid = extractS2BlurId(fl);
        const usages = fid ? s2UsagesById.get(fid) : null;
        if (usages && usages.length > 0) {
          if (usages.every((u) => isValidS2Usage(u, s2BlurPx))) continue;
          // Bad usage already recorded in blurFilters loop above
          continue;
        }
        if (blurFilters.length === 0 || !fid) continue;
      }
      pushBlur(fl, s2Reason(typeof fl === 'object' ? fl : null));
    }
  }

  if (Array.isArray(probe.focusItems)) {
    for (const fi of probe.focusItems) {
      if (!fi) continue;
      const sc = Number(fi.scale);
      if (Number.isFinite(sc) && sc > maxScale + 1e-3) {
        scaleViolations.push({ ...fi, maxScale });
      }
    }
  }
  return {
    pass: containers.length === 0 && blurs.length === 0 && scaleViolations.length === 0,
    containers,
    blurs,
    scaleViolations,
  };
}

/**
 * V6 F4-C: Wax band behind text must cover <= 0.80*H above baseline.
 * Full-height bands (>= 0.90*H) also count as boxedText / wireframeTextBox.
 */
export function checkWaxBandHeight(waxBands, opts = {}) {
  const maxFrac = opts.waxBandMaxFrac != null ? Number(opts.waxBandMaxFrac) : DEFAULT_LIMITS.waxBandMaxFrac;
  const list = Array.isArray(waxBands) ? waxBands : [];
  const violations = [];
  const fullHeightBoxes = [];
  for (const wb of list) {
    if (!wb || typeof wb !== 'object') continue;
    let frac = wb.heightFrac != null ? Number(wb.heightFrac) : NaN;
    if (!Number.isFinite(frac) && wb.aboveBaselineH != null && wb.digitH > 0) {
      frac = Number(wb.aboveBaselineH) / Number(wb.digitH);
    }
    if (!Number.isFinite(frac)) continue;
    if (frac > maxFrac + 1e-6) {
      const rec = { ...wb, heightFrac: Number(frac.toFixed(3)), maxFrac };
      violations.push(rec);
      if (frac >= 0.9 - 1e-6) fullHeightBoxes.push(rec);
    }
  }
  return {
    pass: violations.length === 0,
    violations,
    fullHeightBoxes,
  };
}

/**
 * V6 L3: Retire capsule S.tag — flag any stroked or filled shape enclosing label/tag text.
 */
export function checkLabelContainers(probe) {
  const violations = [];
  if (!probe || typeof probe !== 'object') return { pass: true, violations };
  if (Array.isArray(probe.labelContainers)) {
    for (const lc of probe.labelContainers) if (lc) violations.push(lc);
  }
  return { pass: violations.length === 0, violations };
}

/**
 * V6 S1: Flag raw Greek Unicode (U+0370..03FF, U+1F00..1FFF, U+00B5) or combining macron (U+0304)
 * rendered outside KaTeX islands.
 */
export function findGreekOutsideKatex(probe) {
  const violations = [];
  if (!probe || typeof probe !== 'object') return { pass: true, violations };
  const seen = new Set();
  const pushHit = (rec) => {
    const key = `${rec.kind || ''}:${rec.str || ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    violations.push(rec);
  };
  if (Array.isArray(probe.greekOutsideKatex)) {
    for (const g of probe.greekOutsideKatex) if (g) pushHit(g);
  }
  if (Array.isArray(probe.items)) {
    for (const it of probe.items) {
      if (!it || it.kind === 'math' || it.hasKatexIslands === true) continue;
      const str = String(it.str ?? '');
      if (GREEK_OUTSIDE_KATEX_RE.test(str)) {
        pushHit({ kind: it.kind || 'label', str: str.slice(0, 60), box: it.box });
      }
    }
  }
  return { pass: violations.length === 0, violations };
}

/**
 * Sprint 6 D1: Flag unrendered LaTeX commands/brace-scripts in non-math text or .katex-error nodes.
 */
export function findRawLatexInText(probe) {
  const violations = [];
  if (!probe || typeof probe !== 'object') return { pass: true, violations };
  const seen = new Set();
  const pushHit = (rec) => {
    const snip = String(rec.str || '').slice(0, 80);
    const key = `${rec.kind || ''}:${rec.reason || ''}:${snip}`;
    if (seen.has(key)) return;
    seen.add(key);
    violations.push({ ...rec, str: snip });
  };
  if (Array.isArray(probe.rawLatexInText)) {
    for (const entry of probe.rawLatexInText) {
      if (entry) pushHit(entry);
    }
  }
  if (Array.isArray(probe.items)) {
    for (const it of probe.items) {
      if (!it) continue;
      const effA = it.effA != null ? Number(it.effA) : (it.a != null ? Number(it.a) : 1);
      if (!(effA > 0.05)) continue;
      const str = String(it.str ?? '');
      const html = typeof it.html === 'string' ? it.html : '';
      if (
        it.katexError === true
        || /(?:class\s*=\s*["'][^"']*\bkatex-error\b|data-ink-katex-error\s*=\s*["']1["']|color\s*:\s*(?:#cc0000|#c00\b|rgb\(\s*204\s*,\s*0\s*,\s*0\s*\)))/i.test(html)
      ) {
        pushHit({ kind: it.kind || 'katex-error', reason: 'katex-error', str: str || 'katex-error', box: it.box });
      }
      if (
        it.katexFallback === true
        || /data-ink-katex-fallback\s*=\s*["']1["']/i.test(html)
      ) {
        pushHit({ kind: it.kind || 'math', reason: 'katex-fallback', str: str || 'katex-fallback', box: it.box });
      }
      if (it.kind === 'math' || it.kind === 'tex' || it.hasKatexIslands === true) continue;
      if (hasRawLatexText(str)) {
        pushHit({ kind: it.kind || 'label', reason: 'raw-latex-text', str, box: it.box });
      }
    }
  }
  if (typeof probe.svgHtml === 'string' && probe.svgHtml) {
    if (/(?:class\s*=\s*["'][^"']*\bkatex-error\b|data-ink-katex-error\s*=\s*["']1["'])/i.test(probe.svgHtml)) {
      pushHit({ kind: 'katex-error', reason: 'katex-error', str: 'katex-error' });
    }
    if (/data-ink-katex-fallback\s*=\s*["']1["']/i.test(probe.svgHtml)) {
      pushHit({ kind: 'math', reason: 'katex-fallback', str: 'katex-fallback' });
    }
  }
  return { pass: violations.length === 0, violations };
}

/**
 * V6 F4-C Night Band Contrast: when a wax band sits under digits on a dark (Night) palette,
 * especially under same-family hue digits (Delta E00 < 45, e.g. magenta on violet), verify
 * composited digit/band WCAG contrast >= nightBandMinContrast (3.0 for large hero digits).
 */
export function checkNightBandContrast(waxBands, palette, opts = {}) {
  const minContrast = opts.nightBandMinContrast != null ? Number(opts.nightBandMinContrast) : DEFAULT_LIMITS.nightBandMinContrast;
  const list = Array.isArray(waxBands) ? waxBands : [];
  const pal = palette && typeof palette === 'object' ? palette : {};
  const violations = [];
  const checked = [];
  for (const wb of list) {
    if (!wb || typeof wb !== 'object') continue;
    const isDarkBand = wb.dark != null ? Boolean(wb.dark) : Boolean(pal.dark);
    if (!isDarkBand) continue;
    const fgHex = resolvePaletteColorHex(wb.fgHex || pal.c3, pal);
    const bandHex = resolvePaletteColorHex(wb.bandHex || pal.c4, pal);
    const paperHex = resolvePaletteColorHex(wb.paperHex || pal.paper, pal);
    if (!fgHex || !bandHex || !paperHex) continue;
    const bandOp = wb.bandOp != null ? Number(wb.bandOp) : 1.0;
    const coverage = wb.coverage != null ? Number(wb.coverage) : 0.68;
    const blended = mixHexLinear(paperHex, bandHex, bandOp * coverage);
    const contrast = wcagContrast(fgHex, blended);
    const hueDeltaE = ciede2000(fgHex, bandHex);
    const sameFamily = Number.isFinite(hueDeltaE) && hueDeltaE < 45;
    const rec = {
      fgHex,
      bandHex,
      paperHex,
      bandOp: Number(bandOp.toFixed(3)),
      blended,
      contrast: Number(contrast.toFixed(2)),
      hueDeltaE: Number.isFinite(hueDeltaE) ? Number(hueDeltaE.toFixed(2)) : null,
      sameFamily,
      minContrast,
      str: wb.str || '',
      box: wb.box || null,
    };
    checked.push(rec);
    if (Number.isFinite(contrast) && contrast < minContrast) {
      violations.push(rec);
    }
  }
  return { pass: violations.length === 0, checked, violations };
}

/**
 * V6 v3: "Nothing behind text" gate — flag any fill, patch, pill, tape, or container behind text/numbers/equations.
 * Exempt: F4-C hero wax bands <= 0.80*H above baseline, thin accent bars / underline swooshes (h <= 30 px),
 * and real drawn data objects (data-cell, cell-highlight, row-highlight, col-highlight, swatch, tables/cells/bars/outlined blocks;
 * docs/branch1/user-visuals-locked.md §5).
 */
export function checkTextBackdrop(probe, opts = {}) {
  const maxFrac = opts.waxBandMaxFrac != null ? Number(opts.waxBandMaxFrac) : DEFAULT_LIMITS.waxBandMaxFrac;
  const maxAccentH = opts.maxAccentH != null ? Number(opts.maxAccentH) : 30;
  const violations = [];
  if (!probe || typeof probe !== 'object') return { pass: true, violations };
  const seen = new Set();
  const pushHit = (rec) => {
    if (!rec) return;
    if (rec.box && Number.isFinite(Number(rec.box.h)) && Number(rec.box.h) <= maxAccentH && rec.kind !== 'heroPatch' && rec.kind !== 'waxBand-tall') {
      return;
    }
    const key = `${rec.kind || ''}:${rec.str || ''}:${rec.box ? `${Math.round(rec.box.x)},${Math.round(rec.box.y)},${Math.round(rec.box.w)},${Math.round(rec.box.h)}` : ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    violations.push(rec);
  };
  if (Array.isArray(probe.textBackdrops)) {
    for (const tb of probe.textBackdrops) pushHit(tb);
  }
  if (Array.isArray(probe.labelContainers)) {
    for (const lc of probe.labelContainers) {
      if (lc && (!lc.box || Number(lc.box.h) > maxAccentH)) {
        pushHit({ kind: lc.kind || 'labelContainer', str: lc.str || '', box: lc.box || null });
      }
    }
  }
  if (Array.isArray(probe.focusContainers)) {
    for (const fc of probe.focusContainers) {
      if (fc) pushHit({ kind: fc.kind || 'focusContainer', str: fc.str || fc.what || '', box: fc.box || null });
    }
  }
  if (Array.isArray(probe.waxBands)) {
    for (const wb of probe.waxBands) {
      if (!wb || typeof wb !== 'object') continue;
      let frac = wb.heightFrac != null ? Number(wb.heightFrac) : NaN;
      if (!Number.isFinite(frac) && wb.aboveBaselineH != null && wb.digitH > 0) {
        frac = Number(wb.aboveBaselineH) / Number(wb.digitH);
      }
      if (Number.isFinite(frac) && frac > maxFrac + 1e-6) {
        pushHit({ kind: 'waxBand-tall', str: wb.str || '', heightFrac: Number(frac.toFixed(3)), box: wb.box || null });
      }
    }
  }
  return { pass: violations.length === 0, violations };
}

/**
 * V6 v3: Named alias for Greek-outside-KaTeX fallback detection.
 */
export function checkGreekFallback(probe) {
  return findGreekOutsideKatex(probe);
}

/**
 * V6 v3: Night palette fill rule — large non-wash solid Night crayon fills (bars, blocks, slabs, card shadows)
 * must use <= 0.55x Rose fill strength and <= 0.78 opacity (default engine: 0.5x at 0.72, shadows ~0.43).
 */
export function checkNightFillStrength(probe, opts = {}) {
  const maxScale = opts.nightFillMaxScale != null ? Number(opts.nightFillMaxScale) : DEFAULT_LIMITS.nightFillMaxScale;
  const maxOp = opts.nightFillMaxOp != null ? Number(opts.nightFillMaxOp) : DEFAULT_LIMITS.nightFillMaxOp;
  const violations = [];
  const checked = [];
  if (!probe || typeof probe !== 'object') return { pass: true, checked, violations };
  const palDark = Boolean(probe.palette && probe.palette.dark);
  const list = Array.isArray(probe.nightCrayonFills) ? probe.nightCrayonFills : [];
  for (const nf of list) {
    if (!nf || typeof nf !== 'object') continue;
    const isDark = nf.dark != null ? Boolean(nf.dark) : palDark;
    if (!isDark) continue;
    const w = nf.box ? Number(nf.box.w) : 0;
    const h = nf.box ? Number(nf.box.h) : 0;
    const area = nf.area != null ? Number(nf.area) : w * h;
    if (area < 2400 || (w > 0 && h > 0 && Math.min(w, h) <= 30)) continue;
    const scale = nf.fillStrengthScale != null ? Number(nf.fillStrengthScale) : 1.0;
    const op = nf.groupOp != null ? Number(nf.groupOp) : 1.0;
    const effAlpha = nf.effFillAlpha != null ? Number(nf.effFillAlpha) : null;
    const rec = {
      c: nf.c || 'c1',
      box: nf.box || null,
      area: Math.round(area),
      fillStrengthScale: Number(scale.toFixed(3)),
      groupOp: Number(op.toFixed(3)),
      effFillAlpha: effAlpha != null ? Number(effAlpha.toFixed(3)) : null,
      maxScale,
      maxOp,
    };
    checked.push(rec);
    const badScale = scale > maxScale + 1e-6;
    const badOp = op > maxOp + 1e-6;
    const badRaw = Boolean(nf.rawA) && effAlpha != null && effAlpha > 0.45;
    if (badScale || badOp || badRaw) {
      violations.push(rec);
    }
  }
  return { pass: violations.length === 0, checked, violations };
}

export function resolveKeyframes(rawKeyframes, dur) {
  const maxDur = Math.max(0, Number(dur) || 0);
  if (Array.isArray(rawKeyframes) && rawKeyframes.length > 0) {
    const parsed = [];
    for (const kf of rawKeyframes) {
      if (typeof kf === 'number' && Number.isFinite(kf)) {
        parsed.push({ t: Math.min(maxDur, Math.max(0, Math.round(kf * 10000) / 10000)), kind: null, beatId: null, settled: false });
      } else if (kf && typeof kf === 'object' && kf.t != null && Number.isFinite(Number(kf.t))) {
        const t = Math.min(maxDur, Math.max(0, Math.round(Number(kf.t) * 10000) / 10000));
        const kind = kf.kind || null;
        const settled = Boolean(kf.settled === true || kind === 'beat-end' || kind === 'settled');
        const t0 = kf.t0 != null && Number.isFinite(Number(kf.t0)) ? Math.min(maxDur, Math.max(0, Math.round(Number(kf.t0) * 10000) / 10000)) : null;
        const t1 = kf.t1 != null && Number.isFinite(Number(kf.t1)) ? Math.min(maxDur, Math.max(0, Math.round(Number(kf.t1) * 10000) / 10000)) : null;
        parsed.push({ t, kind, beatId: kf.beatId || null, settled, ...(t0 != null ? { t0 } : {}), ...(t1 != null ? { t1 } : {}) });
      }
    }
    if (parsed.length > 0) {
      parsed.sort((a, b) => a.t - b.t);
      const dedup = [];
      for (const cur of parsed) {
        const prev = dedup[dedup.length - 1];
        if (prev && Math.abs(prev.t - cur.t) < 0.02) {
          const bothProv = prev.kind === 'provenance-mid' && cur.kind === 'provenance-mid';
          const distinctProvPair = bothProv && (
            (prev.t0 == null || cur.t0 == null || prev.t1 == null || cur.t1 == null)
              ? cur.t > prev.t + 1e-6
              : (Math.abs(prev.t0 - cur.t0) > 1e-6 || Math.abs(prev.t1 - cur.t1) > 1e-6)
          );
          const isSpecialMid = (k) => k === 'provenance-mid' || k === 'think-mid';
          const isMidBoundary = (
            (isSpecialMid(prev.kind) || isSpecialMid(cur.kind))
            && prev.kind !== cur.kind
            && cur.t > prev.t + 1e-6
          );
          if (!isMidBoundary && !distinctProvPair) {
            if (cur.settled && !prev.settled) {
              prev.settled = true;
              prev.kind = cur.kind;
            }
            if (isSpecialMid(cur.kind) && !prev.kind) {
              prev.kind = cur.kind;
              if (cur.t0 != null) prev.t0 = cur.t0;
              if (cur.t1 != null) prev.t1 = cur.t1;
            }
            continue;
          }
        }
        dedup.push(cur);
      }
      return dedup;
    }
  }
  const fallback = [];
  for (let t = 0; t <= maxDur + 1e-6; t += 0.5) {
    const tt = Math.min(maxDur, Math.round(t * 100) / 100);
    fallback.push({ t: tt, kind: null, beatId: null, settled: false });
  }
  if (fallback.length === 0) fallback.push({ t: 0, kind: null, beatId: null, settled: false });
  return fallback;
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
      return {
        t,
        probe,
        kind: entry.kind ?? probe.keyframeKind ?? null,
        beatId: entry.beatId ?? probe.beatId ?? null,
        settled: Boolean(entry.settled === true || entry.kind === 'beat-end' || entry.kind === 'settled' || probe.settled === true),
        ...(entry.speechWindow ? { speechWindow: entry.speechWindow } : {}),
        ...(entry.livenessFrac != null ? { livenessFrac: entry.livenessFrac } : {}),
        ...(entry.activeSpeechDur != null ? { activeSpeechDur: entry.activeSpeechDur } : {}),
        ...(entry.speechLiveness ? { speechLiveness: entry.speechLiveness } : {}),
      };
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

function addWarn(warns, check, at, body, fix) {
  const cleanBody = singleLine(body);
  const cleanFix = singleLine(fix);
  const msg = `${cleanBody} | fix: ${cleanFix}`;
  warns.push({ check, at, msg, fix: cleanFix });
}

function isSoloTitleFrame(probe) {
  if (!probe || typeof probe !== 'object') return false;
  if (probe.hasSoloTitle === true || probe.titleExclusive === false || probe.soloTitle === true) return true;
  if (probe.titleConflict === false && probe.titleWords > 0) {
    const items = Array.isArray(probe.items) ? probe.items : [];
    const gBoxes = Array.isArray(probe.graphicBoxes) ? probe.graphicBoxes : [];
    if (items.length > 0 && items.every((it) => it?.kind === 'title') && gBoxes.length === 0) return true;
  }
  return false;
}

/**
 * Verify that multi-clause video beats with formulas or multi-element visuals use
 * clause-synced attention choreography (glow/focus on active terms + twins while dimming siblings)
 * rather than leaving all elements evenly lit across clauses.
 * Stills, solo title cards, single-clause beats, and legacy probes without `attention` telemetry are exempt.
 */
export function checkAttentionChoreography(samples, opts = {}) {
  const norm = normalizeSamples(samples);
  const comp = opts.comp || 'timed';
  const target = opts.target || null;
  const kind = opts.kind || null;
  if (opts.enforceAttention === false) return { count: 0, violations: [], warnings: [] };
  if (comp === 'static' || kind === 'still' || target === 'still') {
    return { count: 0, violations: [], warnings: [] };
  }
  const hasAnyAttn = norm.some(({ probe }) => probe && probe.attention && typeof probe.attention === 'object');
  if (!hasAnyAttn) {
    return { count: 0, violations: [], warnings: [] };
  }

  const groups = new Map();
  for (const { t, probe } of norm) {
    if (!probe || !probe.attention || isSoloTitleFrame(probe) || probe.static === true) continue;
    const a = probe.attention;
    const isVideoBeat = a.beatId != null || a.clauseCount != null || opts.enforceAttention === true;
    if (!isVideoBeat) continue;
    const key = a.beatId != null ? String(a.beatId) : '_scene';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ t, a, probe });
  }

  const violations = [];
  const warnings = [];
  for (const [beatKey, list] of groups.entries()) {
    let maxClauses = 0;
    let hasFormulaTwin = false;
    let hasMultiElement = false;
    let maxContent = 0;
    let maxParts = 0;
    let nonLvContrast = false;
    let lvBacked = false;
    let sawLv = false;
    let sawNonLv = false;
    const lvSigs = new Set();
    let anySpotlight = false;
    let anyZoom = false;
    const focusSigs = new Set();
    const focusedClauses = new Set();

    for (const { a } of list) {
      const cc = Number(a.clauseCount != null ? a.clauseCount : 1);
      if (cc > maxClauses) maxClauses = cc;
      const fCnt = Number(a.formulaCount || 0);
      const cCnt = Number(a.contentItemCount || 0);
      const pCnt = Number(a.partCount || 0);
      const semGrpCnt = Number(a.semanticGroupCount || 0);
      if (cCnt > maxContent) maxContent = cCnt;
      if (pCnt > maxParts) maxParts = pCnt;
      if (fCnt >= 1 && cCnt >= 2) hasFormulaTwin = true;
      if ((pCnt >= 2 && cCnt >= 2) || (pCnt < 2 && semGrpCnt >= 2 && cCnt >= 2) || (a.partCount == null && a.semanticGroupCount == null && cCnt >= 3)) {
        hasMultiElement = true;
      }

      const lit = Number(a.litCount || 0);
      const dim = Number(a.dimCount || 0);
      const hasLv = Boolean(a.hasLvMath);
      const zActive = Boolean(a.zoomActive);
      const spot = Boolean(a.spotlightActive);
      const hasActiveFocus = spot || (Array.isArray(a.focusTargets) && a.focusTargets.length > 0) || Boolean(a.focusSignature);
      if (spot) anySpotlight = true;
      if (zActive) anyZoom = true;

      if (hasLv) {
        sawLv = true;
        if (a.lvSignature) lvSigs.add(a.lvSignature);
      } else {
        sawNonLv = true;
      }

      if ((lit >= 1 && dim >= 1) || (spot && lit >= 1 && cCnt <= 1)) {
        nonLvContrast = true;
      }
      if (hasLv && hasActiveFocus) {
        lvBacked = true;
      }
      if (spot && (lit >= 1 || hasLv || (Array.isArray(a.focusTargets) && a.focusTargets.length > 0))) {
        const sig = a.focusSignature || (Array.isArray(a.focusTargets) ? a.focusTargets.slice().sort().join(',') : '');
        if (sig) focusSigs.add(sig);
        if (a.clauseIdx != null) focusedClauses.add(a.clauseIdx);
      }
    }

    const hasContrast = nonLvContrast || (lvBacked && (sawNonLv || lvSigs.size >= 2));

    if (maxClauses < 2) continue;
    if (!hasFormulaTwin && !hasMultiElement) continue;

    if (!hasContrast) {
      violations.push({
        beatId: beatKey,
        t: list[0].t,
        clauses: maxClauses,
        contentItems: maxContent,
        parts: maxParts,
        hasFormulaTwin,
        spotlightWithoutDim: anySpotlight,
        reason: anySpotlight ? 'whole-part-flat' : 'no-clause-spotlight',
      });
    } else if (maxClauses >= 3 && focusedClauses.size >= 2 && focusSigs.size === 1 && !anyZoom) {
      warnings.push({
        beatId: beatKey,
        t: list[0].t,
        clauses: maxClauses,
        sig: Array.from(focusSigs)[0],
        reason: 'stuck-focus',
      });
    }
  }

  return { count: violations.length, violations, warnings };
}

function resolveEvalTargets(samples, comp, scoreFn, opts = {}) {
  const candidates = opts.allowZoom
    ? samples
    : samples.filter(({ probe }) => !isSoloTitleFrame(probe) && !probe?.transition && !(Number(probe?.cam?.scale) > 1.35));
  if (!candidates.length) return [];
  const settled = candidates.filter((s) => s.settled);
  if (settled.length > 0) return settled;
  if (comp === 'static' || samples.length === 1) return candidates;
  let best = candidates[0];
  let bestScore = -Infinity;
  for (const s of candidates) {
    const sc = Number(scoreFn(s));
    if (sc >= bestScore) {
      bestScore = sc;
      best = s;
    }
  }
  return [best];
}

function sampleBeatId(s) {
  return s?.beatId || s?.probe?.attention?.beatId || s?.probe?.beatId || null;
}

function isSoloOrZoomedVideoFrame(probe, lim = DEFAULT_LIMITS) {
  const attn = probe && probe.attention && typeof probe.attention === 'object' ? probe.attention : null;
  if (!attn) return false;
  if (attn.zoomActive === true || Number(attn.camScale) > 1.05 || Number(probe.cam?.scale) > 1.05) {
    return true;
  }
  if (attn.partCount != null && Number(attn.partCount) <= 1) {
    const b = (probe.heroBox && probe.heroBox.w > 0 && probe.heroBox.h > 0)
      ? probe.heroBox
      : ((probe.inkBox && probe.inkBox.w > 0 && probe.inkBox.h > 0) ? probe.inkBox : null);
    if (!b) return true;
    const cx = (b.x + b.w * 0.5) / Number(lim.stageW || 1920);
    const cy = (b.y + b.h * 0.5) / Number(lim.stageH || 1080);
    return cx >= 0.30 && cx <= 0.70 && cy >= 0.28 && cy <= 0.72;
  }
  return false;
}

/**
 * W3 Canvas Utilization: detect under-filled safe frame, huge outer dead margins,
 * and empty outer bands on multi-element non-title settled content frames.
 */
export function checkCanvasUtilization(samples, opts = {}) {
  const norm = normalizeSamples(samples);
  const comp = opts.comp || 'timed';
  const lim = opts.lim || resolveConfig(opts).lim;
  const safe = opts.safeBox || SAFE_BOX_TEACHING;
  const nonTitle = norm.filter(({ probe }) => (
    probe && typeof probe === 'object' && !isSoloTitleFrame(probe) && !probe.transition
    && !(Number(probe.cam?.scale) > 1.35) && !isSoloOrZoomedVideoFrame(probe, lim)
  ));

  const frameBoxInfo = (probe) => {
    const items = Array.isArray(probe.items) ? probe.items : [];
    const realGraphics = (Array.isArray(probe.graphicBoxes) ? probe.graphicBoxes : [])
      .filter((g) => g && g.kind !== 'plotBox' && (Number(g.w) > 0 || Number(g.h) > 0));
    const itemBoxes = items
      .filter((it) => it && it.box && it.box.w > 0 && it.box.h > 0)
      .map((it) => it.box);
    const visCount = itemBoxes.length + realGraphics.length;
    if (realGraphics.length === 0 && itemBoxes.length === 0 && !(probe.inkBox && probe.inkBox.w > 0 && probe.inkBox.h > 0)) {
      return null;
    }
    const contentBox = realGraphics.length > 0
      ? unionBoxes([...itemBoxes, ...realGraphics])
      : ((probe.inkBox && probe.inkBox.w > 0 && probe.inkBox.h > 0) ? probe.inkBox : unionBoxes(itemBoxes));
    if (!(contentBox && contentBox.w > 0 && contentBox.h > 0)) return null;
    return { items, realGraphics, visCount, contentBox };
  };

  const targets = resolveEvalTargets(nonTitle, comp, (s) => {
    const info = frameBoxInfo(s.probe);
    return info ? info.contentBox.w * info.contentBox.h : 0;
  });

  const violations = [];
  const warnings = [];
  let minAreaFrac = Infinity;

  for (const s of targets) {
    const info = frameBoxInfo(s.probe);
    if (!info) continue;
    const { items, realGraphics, visCount, contentBox } = info;
    if (visCount < 2 && !(realGraphics.length > 0 && itemBoxesCount(items) >= 1)) continue;

    const sx0 = safe.x;
    const sy0 = safe.y;
    const sx1 = safe.x + safe.w;
    const sy1 = safe.y + safe.h;
    const cx0 = Math.max(sx0, contentBox.x);
    const cy0 = Math.max(sy0, contentBox.y);
    const cx1 = Math.min(sx1, contentBox.x + contentBox.w);
    const cy1 = Math.min(sy1, contentBox.y + contentBox.h);
    const wFrac = Math.max(0, cx1 - cx0) / safe.w;
    const hFrac = Math.max(0, cy1 - cy0) / safe.h;
    const areaFrac = wFrac * hFrac;
    if (areaFrac < minAreaFrac) minAreaFrac = areaFrac;

    const topGap = Math.max(0, cy0 - sy0);
    const bottomGap = Math.max(0, sy1 - cy1);
    const leftGap = Math.max(0, cx0 - sx0);
    const rightGap = Math.max(0, sx1 - cx1);
    const topFrac = topGap / safe.h;
    const bottomFrac = bottomGap / safe.h;
    const leftFrac = leftGap / safe.w;
    const rightFrac = rightGap / safe.w;

    const reasons = [];
    const fixes = [];

    if (areaFrac < lim.canvasUtilMinAreaFail || wFrac < lim.canvasUtilMinWFail || hFrac < lim.canvasUtilMinHFail) {
      reasons.push(`content fills ${(areaFrac * 100).toFixed(0)}% area (${Math.round(wFrac * 100)}%W x ${Math.round(hFrac * 100)}%H of safe box)`);
      fixes.push(`expand figure and labels across safe frame (>= ${Math.round(lim.canvasUtilMinAreaWarn * 100)}% area, >= ${Math.round(lim.canvasUtilMinWFail * 100)}%W x ${Math.round(lim.canvasUtilMinHFail * 100)}%H)`);
    }

    const bigMargins = [];
    if (topFrac > lim.canvasUtilMaxTopFrac) bigMargins.push(`top ${Math.round(topGap)} px`);
    if (bottomFrac > lim.canvasUtilMaxBottomFrac) bigMargins.push(`bottom ${Math.round(bottomGap)} px`);
    if (leftFrac > lim.canvasUtilMaxSideFrac) bigMargins.push(`left ${Math.round(leftGap)} px`);
    if (rightFrac > lim.canvasUtilMaxSideFrac) bigMargins.push(`right ${Math.round(rightGap)} px`);
    if (bigMargins.length > 0) {
      reasons.push(`unused outer margin(s): ${bigMargins.join(', ')}`);
      fixes.push(`use empty ${bigMargins.join('/')} region`);
    }

    if (topGap >= 150 && (rightGap >= 165 || leftGap >= 165) && areaFrac < 0.72) {
      const side = rightGap >= leftGap ? `right ${Math.round(rightGap)} px` : `left ${Math.round(leftGap)} px`;
      reasons.push(`content shifted with empty top (${Math.round(topGap)} px) + ${side} margins`);
      fixes.push('re-center and scale up into empty top/side margins');
    }

    if (realGraphics.length > 0) {
      const gBox = unionBoxes(realGraphics);
      const gx0 = Math.max(sx0, gBox.x);
      const gy0 = Math.max(sy0, gBox.y);
      const gx1 = Math.min(sx1, gBox.x + gBox.w);
      const gy1 = Math.min(sy1, gBox.y + gBox.h);
      const gTop = Math.max(0, gy0 - sy0);
      const gBottom = Math.max(0, sy1 - gy1);
      const gLeft = Math.max(0, gx0 - sx0);
      const gRight = Math.max(0, sx1 - gx1);
      const hasDisplayType = (pred) => items.some((it) => it && Number(it.size) >= 60 && it.box && pred(it.box));
      const emptyBands = [];
      if (gTop >= 235 && topGap >= 150 && !hasDisplayType((b) => b.y < sy0 + gTop - 8)) emptyBands.push(`top ${Math.round(gTop)} px graphic-empty band`);
      if (gBottom >= 235 && bottomGap >= 150 && !hasDisplayType((b) => b.y + b.h > sy1 - gBottom + 8)) emptyBands.push(`bottom ${Math.round(gBottom)} px graphic-empty band`);
      if (gRight >= 420 && rightGap >= 150 && !hasDisplayType((b) => b.x + b.w > sx1 - gRight + 8)) emptyBands.push(`right ${Math.round(gRight)} px sparse column`);
      if (gLeft >= 420 && leftGap >= 150 && !hasDisplayType((b) => b.x < sx0 + gLeft - 8)) emptyBands.push(`left ${Math.round(gLeft)} px sparse column`);
      if (emptyBands.length > 0) {
        reasons.push(emptyBands.join(' + '));
        fixes.push(`grow visual/math/labels to fill ${emptyBands.join(' and ')}`);
      }
    }

    const beatId = sampleBeatId(s);
    const rec = {
      t: s.t,
      beatId,
      areaFrac: Number(areaFrac.toFixed(3)),
      wFrac: Number(wFrac.toFixed(3)),
      hFrac: Number(hFrac.toFixed(3)),
      margins: { top: Math.round(topGap), bottom: Math.round(bottomGap), left: Math.round(leftGap), right: Math.round(rightGap) },
      reason: reasons.join('; '),
      fix: [...new Set(fixes)].join('; ') || 'scale figure and typography to fill safe frame balancedly',
    };
    if (reasons.length > 0) {
      violations.push(rec);
    } else if (areaFrac < lim.canvasUtilMinAreaWarn || ((topFrac > 0.18 || bottomFrac > 0.20 || leftFrac > 0.18 || rightFrac > 0.18) && areaFrac < 0.72)) {
      warnings.push({
        ...rec,
        reason: `low canvas utilization (${(areaFrac * 100).toFixed(0)}% safe area, margins t=${rec.margins.top}/b=${rec.margins.bottom}/l=${rec.margins.left}/r=${rec.margins.right} px)`,
        fix: `grow layout toward >= ${Math.round(lim.canvasUtilMinAreaWarn * 100)}% safe-area span`,
      });
    }
  }

  return {
    pass: violations.length === 0,
    minAreaFrac: Number.isFinite(minAreaFrac) ? Number(minAreaFrac.toFixed(3)) : null,
    violations,
    warnings,
  };
}

function itemBoxesCount(items) {
  let n = 0;
  for (const it of items) if (it && it.box && it.box.w > 0 && it.box.h > 0) n += 1;
  return n;
}

function segSpanInOrthoBand(pts, lo, hi, horizontal) {
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const a0 = horizontal ? p0[1] : p0[0];
    const a1 = horizontal ? p1[1] : p1[0];
    const b0 = horizontal ? p0[0] : p0[1];
    const b1 = horizontal ? p1[0] : p1[1];
    if (Math.max(a0, a1) < lo || Math.min(a0, a1) > hi) continue;
    let t0 = 0;
    let t1 = 1;
    const da = a1 - a0;
    if (Math.abs(da) > 1e-6) {
      const r0 = (lo - a0) / da;
      const r1 = (hi - a0) / da;
      t0 = Math.max(0, Math.min(r0, r1));
      t1 = Math.min(1, Math.max(r0, r1));
    }
    if (t1 < t0) continue;
    const v0 = b0 + (b1 - b0) * t0;
    const v1 = b0 + (b1 - b0) * t1;
    minV = Math.min(minV, v0, v1);
    maxV = Math.max(maxV, v0, v1);
  }
  return minV <= maxV ? [minV, maxV] : null;
}

/**
 * W3 Typography-to-Space: flag undersized content labels/tags (< 38px fail, < 42px warn)
 * or companion math (< 56px fail, < 60px warn) sitting inside wide-open whitespace.
 * Exempts axis ticks/labels, dense table cells, structural chips, hero nums, titles, and hand notes.
 */
export function checkTextScaleToSpace(samples, opts = {}) {
  const norm = normalizeSamples(samples);
  const comp = opts.comp || 'timed';
  const lim = opts.lim || resolveConfig(opts).lim;
  const safe = opts.safeBox || SAFE_BOX_TEACHING;
  const nonTitle = norm.filter(({ probe }) => (
    probe && typeof probe === 'object' && !isSoloTitleFrame(probe) && !probe.transition && !(Number(probe.cam?.scale) > 1.35)
  ));
  const targets = resolveEvalTargets(nonTitle, comp, (s) => {
    const b = s.probe.inkBox;
    return b && b.w > 0 && b.h > 0 ? b.w * b.h : 0;
  });

  const violations = [];
  const warnings = [];
  const seenFail = new Set();
  const seenWarn = new Set();

  for (const s of targets) {
    const probe = s.probe;
    const items = Array.isArray(probe.items) ? probe.items : [];
    const realGraphics = (Array.isArray(probe.graphicBoxes) ? probe.graphicBoxes : [])
      .filter((g) => g && g.kind !== 'plotBox' && (Number(g.w) > 0 || Number(g.h) > 0));
    const sx0 = safe.x;
    const sy0 = safe.y;
    const sx1 = safe.x + safe.w;
    const sy1 = safe.y + safe.h;
    const beatId = sampleBeatId(s);

    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      if (!it || !it.box || !(it.box.w > 0 && it.box.h > 0)) continue;
      const sz = Number(it.size);
      if (!(sz > 0)) continue;
      if (isStructItem(it) || it.isCell === true || it.kind === 'cell'
        || it.kind === 'num' || it.kind === 'title' || it.isTitle === true
        || it.fontKey === 'hand' || it.kind === 'note' || it.isAxis === true) {
        continue;
      }
      const b = it.box;
      const sTrim = String(it.str || '').trim();
      const looksLikeTickNum = /^[−\-+]?\d+(?:[.,]\d+)?%?$/.test(sTrim);
      if (looksLikeTickNum && realGraphics.some((g) => (
        (g.kind === 'axis' || (g.kind === 'line' && Math.max(g.w || 0, g.h || 0) >= 120))
        && b.x <= g.x + g.w + 72 && b.x + b.w + 72 >= g.x
        && b.y <= g.y + g.h + 72 && b.y + b.h + 72 >= g.y
      ))) {
        continue;
      }

      const isMath = it.kind === 'math' && !it.hasKatexIslands;
      const failFloor = isMath ? lim.textScaleMathFail : lim.textScaleLabelFail;
      const warnFloor = isMath ? lim.textScaleMathWarn : lim.textScaleLabelWarn;
      if (sz >= warnFloor) continue;

      let clearLeft = Math.max(0, b.x - sx0);
      let clearRight = Math.max(0, sx1 - (b.x + b.w));
      let clearTop = Math.max(0, b.y - sy0);
      let clearBottom = Math.max(0, sy1 - (b.y + b.h));

      const applyObstacle = (ox0, oy0, ox1, oy1) => {
        if (oy0 < b.y + b.h + 12 && oy1 > b.y - 12) {
          if (ox1 <= b.x + 2) clearLeft = Math.min(clearLeft, Math.max(0, b.x - ox1));
          if (ox0 >= b.x + b.w - 2) clearRight = Math.min(clearRight, Math.max(0, ox0 - (b.x + b.w)));
        }
        if (ox0 < b.x + b.w + 12 && ox1 > b.x - 12) {
          if (oy1 <= b.y + 2) clearTop = Math.min(clearTop, Math.max(0, b.y - oy1));
          if (oy0 >= b.y + b.h - 2) clearBottom = Math.min(clearBottom, Math.max(0, oy0 - (b.y + b.h)));
        }
      };

      for (let j = 0; j < items.length; j++) {
        if (j === idx || !items[j]?.box || !(items[j].box.w > 0 && items[j].box.h > 0)) continue;
        const ob = items[j].box;
        applyObstacle(ob.x, ob.y, ob.x + ob.w, ob.y + ob.h);
      }
      for (const g of realGraphics) {
        if (Array.isArray(g.pts) && g.pts.length >= 2) {
          const pad = Math.max(2, Number(g.sw || 3) * 0.5);
          const hSpan = segSpanInOrthoBand(g.pts, b.y - 12, b.y + b.h + 12, true);
          if (hSpan) {
            if (hSpan[1] + pad <= b.x + 2) clearLeft = Math.min(clearLeft, Math.max(0, b.x - (hSpan[1] + pad)));
            if (hSpan[0] - pad >= b.x + b.w - 2) clearRight = Math.min(clearRight, Math.max(0, (hSpan[0] - pad) - (b.x + b.w)));
          }
          const vSpan = segSpanInOrthoBand(g.pts, b.x - 12, b.x + b.w + 12, false);
          if (vSpan) {
            if (vSpan[1] + pad <= b.y + 2) clearTop = Math.min(clearTop, Math.max(0, b.y - (vSpan[1] + pad)));
            if (vSpan[0] - pad >= b.y + b.h - 2) clearBottom = Math.min(clearBottom, Math.max(0, (vSpan[0] - pad) - (b.y + b.h)));
          }
        } else {
          applyObstacle(g.x, g.y, g.x + g.w, g.y + g.h);
        }
      }

      const openHoriz = (clearLeft + clearRight) >= 160 && Math.max(clearLeft, clearRight) >= 90;
      const openVert = (clearTop + clearBottom) >= 110 && Math.max(clearTop, clearBottom) >= 60;
      const inOpenSpace = openHoriz && openVert;
      const inWideOpen = inOpenSpace
        && (clearLeft + clearRight) >= 240
        && (clearTop + clearBottom) >= 150
        && Math.max(clearTop, clearBottom) >= 125
        && Math.min(clearTop, clearBottom) >= 32;
      if (!inOpenSpace) continue;

      const label = itemName(it, idx);
      const recSize = isMath ? 64 : 48;
      const clearDesc = `${Math.round(clearLeft + clearRight)}x${Math.round(clearTop + clearBottom)} px clear`;
      if (sz < failFloor) {
        const key = `f:${label}:${sz}`;
        if (!seenFail.has(key)) {
          seenFail.add(key);
          violations.push({
            t: s.t,
            beatId,
            kind: it.kind || 'label',
            str: it.str,
            size: sz,
            minSize: failFloor,
            recommendedSize: recSize,
            clearDesc,
            box: b,
            label,
          });
        }
      } else if (sz < warnFloor && inWideOpen) {
        const key = `w:${label}:${sz}`;
        if (!seenWarn.has(key)) {
          seenWarn.add(key);
          warnings.push({
            t: s.t,
            beatId,
            kind: it.kind || 'label',
            str: it.str,
            size: sz,
            targetSize: warnFloor,
            recommendedSize: recSize,
            clearDesc,
            box: b,
            label,
          });
        }
      }
    }
  }

  return { pass: violations.length === 0, violations, warnings };
}

function assignDefined(dst, src) {
  if (!src || typeof src !== 'object') return dst;
  for (const [k, v] of Object.entries(src)) {
    if (v !== undefined) dst[k] = v;
  }
  return dst;
}

function eqHex(a, b) {
  return a != null && b != null && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
}

function resolveDrawPalette(probe, fallbackPal) {
  const fb = fallbackPal && typeof fallbackPal === 'object' ? fallbackPal : null;
  const pp = probe && probe.palette && typeof probe.palette === 'object' ? probe.palette : null;
  const dp = probe && probe.drawPalette && typeof probe.drawPalette === 'object' ? probe.drawPalette : null;
  if (!fb && !pp && !dp) return null;
  const probeDark = dp && dp.dark != null ? Boolean(dp.dark) : (pp && pp.dark != null ? Boolean(pp.dark) : null);
  const probeId = (dp && dp.id) || (pp && pp.id) || null;
  const fbId = (fb && fb.id) || null;
  const sameId = !probeId || !fbId || probeId === fbId;
  const refPal = dp || pp;
  let samePaletteColors = true;
  if (fb && refPal && (!probeId || !fbId)) {
    const refSwapped = eqHex(refPal.c1, fb.c2) && eqHex(refPal.c2, fb.c1);
    for (let k = 1; k <= 4; k++) {
      const ck = `c${k}`;
      if (refPal[ck] == null || fb[ck] == null) continue;
      if (eqHex(refPal[ck], fb[ck])) continue;
      if ((k === 1 || k === 2) && refSwapped) continue;
      samePaletteColors = false;
      break;
    }
  }
  const useFb = Boolean(
    fb
    && sameId
    && samePaletteColors
    && (probeDark == null || fb.dark == null || Boolean(fb.dark) === probeDark),
  );
  const merged = {};
  if (useFb) assignDefined(merged, fb);
  if (pp) assignDefined(merged, pp);
  if (dp) assignDefined(merged, dp);
  if (!dp && probe && probe.swap && merged.c1 && merged.c2) {
    const tmp = merged.c1;
    merged.c1 = merged.c2;
    merged.c2 = tmp;
  }
  return merged;
}

function isRejectedDimItem(it, effA, rejectedItems) {
  if (!it || (Number(it.live) || 0) > 0.05 || !(effA < 0.85)) return false;
  if (it.rejected === true) return true;
  const b = it.box;
  if (!b || !(b.w > 0 && b.h > 0) || !Array.isArray(rejectedItems) || !rejectedItems.length) return false;
  return rejectedItems.some((rj) => {
    if (!rj || typeof rj !== 'object') return false;
    if (rj.p != null && !(Number(rj.p) > 0.02)) return false;
    if (it.id && rj.id && String(it.id) === String(rj.id)) return true;
    const ib = rj.itemBox;
    if (!ib || !(ib.w > 0 && ib.h > 0)) return false;
    return ib.x < b.x + b.w + 2 && ib.x + ib.w + 2 > b.x
      && ib.y < b.y + b.h + 2 && ib.y + ib.h + 2 > b.y;
  });
}

/**
 * W3 Resting Label Contrast: measure composited foreground-vs-paper WCAG contrast on
 * all visible non-spotlight-dimmed resting text/labels/tags/KaTeX items.
 * Counts Rose 0.85 under-print contrast; exempts spotlight-dimmed siblings (spotDimmed),
 * rejected/unknown items (re-keyed onto R3 rejectedItems), and R3 Slow fades (<= 2.5 s).
 */
export function checkRestingContrast(samples, opts = {}) {
  const norm = normalizeSamples(samples);
  const lim = opts.lim || resolveConfig(opts).lim;
  const fallbackPal = opts.palette && typeof opts.palette === 'object' ? opts.palette : null;

  const evalItemContrast = (it, palObj) => {
    if (!it || !palObj) return null;
    const effA = it.effA != null ? Number(it.effA) : (it.a != null ? Number(it.a) : 1);
    if (!(effA > 0.05)) return null;
    const paperHex = resolvePaletteColorHex(palObj.paper, palObj);
    const fgHex = resolvePaletteColorHex(it.color, palObj) || resolvePaletteColorHex(it.c, palObj);
    if (!paperHex || !fgHex) return null;
    const clampedA = Math.min(1, Math.max(0, effA));
    const compHex = clampedA >= 0.999 ? fgHex : mixHexLinear(paperHex, fgHex, clampedA);
    let ratio = wcagContrast(compHex, paperHex);
    if (!palObj.dark && it.underColor) {
      const underHex = resolvePaletteColorHex(it.underColor, palObj);
      if (underHex) {
        const underOp = it.underOp != null && Number.isFinite(Number(it.underOp))
          ? Math.min(1, Math.max(0, Number(it.underOp)))
          : ((Number(it.live) || 0) > 0.05 ? 1.0 : 0.85);
        const effUnderA = clampedA * underOp;
        const underComp = effUnderA >= 0.999 ? underHex : mixHexLinear(paperHex, underHex, effUnderA);
        ratio = Math.max(ratio, wcagContrast(underComp, paperHex));
      }
    }
    const sz = Number(it.size || 44);
    const reqRatio = sz < lim.restingContrastLargePx ? lim.restingContrastRegular : lim.restingContrastLarge;
    return { effA: clampedA, paperHex, fgHex, compHex, ratio, reqRatio, sz };
  };

  const isTransientRamp = (sampleIdx, item) => {
    const cur = norm[sampleIdx];
    const effA = item.effA != null ? Number(item.effA) : 1;
    if (norm.length <= 1 || cur.settled || !(effA < 0.99)) return false;
    for (let k = 0; k < norm.length; k++) {
      if (k === sampleIdx) continue;
      const other = norm[k];
      if (Math.abs(other.t - cur.t) > 2.5) continue;
      const palO = resolveDrawPalette(other.probe, fallbackPal);
      for (const oit of (Array.isArray(other.probe?.items) ? other.probe.items : [])) {
        if (!oit || oit.kind !== item.kind) continue;
        const sameStr = String(oit.str || '').trim() === String(item.str || '').trim();
        const closeBox = oit.box && item.box
          && Math.abs((oit.box.x + oit.box.w * 0.5) - (item.box.x + item.box.w * 0.5)) <= 40
          && Math.abs((oit.box.y + oit.box.h * 0.5) - (item.box.y + item.box.h * 0.5)) <= 40;
        if (!sameStr && !closeBox) continue;
        const ev = evalItemContrast(oit, palO);
        if (ev && ev.effA >= 0.99 && ev.ratio >= ev.reqRatio - 1e-4) return true;
      }
    }
    return false;
  };

  const violations = [];
  const seen = new Set();
  for (let si = 0; si < norm.length; si++) {
    const s = norm[si];
    const probe = s.probe;
    if (!probe || typeof probe !== 'object') continue;
    const palObj = resolveDrawPalette(probe, fallbackPal);
    if (!palObj) continue;
    const items = Array.isArray(probe.items) ? probe.items : [];
    const rejectedItems = Array.isArray(probe.rejectedItems) ? probe.rejectedItems : [];
    const beatId = sampleBeatId(s);
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      if (!it || it.spotDimmed === true || it.unknown === true) continue;
      const ev = evalItemContrast(it, palObj);
      if (!ev || !(ev.ratio < ev.reqRatio - 1e-4)) continue;
      if (it.transientFade && ev.effA < 0.99) continue;
      if (isRejectedDimItem(it, ev.effA, rejectedItems)) continue;
      if (isTransientRamp(si, it)) continue;
      const name = itemName(it, idx);
      const key = `${name}:${ev.fgHex}:${ev.effA.toFixed(2)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      violations.push({
        t: s.t,
        beatId,
        name,
        str: it.str,
        c: it.c || ev.fgHex,
        fgHex: ev.fgHex,
        paperHex: ev.paperHex,
        effA: Number(ev.effA.toFixed(2)),
        contrast: Number(ev.ratio.toFixed(2)),
        required: ev.reqRatio,
        size: ev.sz,
      });
    }
  }

  return { pass: violations.length === 0, violations };
}

const _tokRose = loadTokens()?.palettes?.rose;
if (!_tokRose || typeof _tokRose !== 'object' || !_tokRose.paper || !_tokRose.ink || !_tokRose.c1) {
  throw new Error('tools/lint.mjs: engine/tokens.json missing palettes.rose');
}
const DEFAULT_ROSE_PAL = Object.freeze({
  dark: false,
  ..._tokRose,
});

const FALLBACK_ROSE_PENS = Object.freeze([
  Object.freeze({ name: 'oldpurple-indigo', top: '#6A4BA8', under: '#2B1A4F' }),
  Object.freeze({ name: 'hotpink-oxblood', top: '#FF5FA2', under: '#6B0F2E' }),
  Object.freeze({ name: 'lilac-deepviolet', top: '#C9A0FF', under: '#3D1E7A' }),
  Object.freeze({ name: 'lavender-magenta', top: '#D9C2FF', under: '#C2187E' }),
]);

const FALLBACK_ROSE_EQ_ACCENTS = Object.freeze({
  c1: '#6A4BA8',
  c2: '#C2187E',
  c3: '#6A4BA8',
  c4: '#C2187E',
  none: '#6A4BA8',
});

let _cachedRoseLockedSpec = null;
function loadRoseLockedSpec() {
  if (_cachedRoseLockedSpec) return _cachedRoseLockedSpec;
  let pens = FALLBACK_ROSE_PENS.map((p) => ({ name: p.name, top: p.top.toLowerCase(), under: p.under.toLowerCase() }));
  let eqAccents = { ...FALLBACK_ROSE_EQ_ACCENTS };
  let blurPx = 1.2;
  let dim = 0.35;
  const risoPath = path.join(ROOT, 'engine', 'riso.js');
  if (fs.existsSync(risoPath)) {
    const Ink = {};
    const ctx = vm.createContext({
      globalThis: null, window: null, Ink, console, Math, Number, String, Array, Object, Set, Map,
    });
    ctx.globalThis = ctx;
    ctx.window = ctx;
    try {
      vm.runInContext(fs.readFileSync(risoPath, 'utf8'), ctx);
      const loaded = ctx.Ink?.riso?.ROSE_FOCUS?.pens || ctx.Ink?.riso?.ROSE_FOCUS?.pals;
      if (Array.isArray(loaded) && loaded.length === 4) {
        pens = loaded.map((p) => ({
          name: p.name || '',
          top: String(p.top || '').toLowerCase(),
          under: String(p.under || '').toLowerCase(),
        }));
      }
      const loadedEq = ctx.Ink?.riso?.ROSE_EQ_ACCENTS || ctx.Ink?.riso?.ROSE_FOCUS?.eqAccents;
      if (loadedEq && typeof loadedEq === 'object') {
        eqAccents = { ...loadedEq };
      }
      const loadedBlur = Number(ctx.Ink?.riso?.ROSE_FOCUS?.blurPx);
      if (Number.isFinite(loadedBlur) && loadedBlur > 0) blurPx = loadedBlur;
      const loadedDim = Number(ctx.Ink?.riso?.ROSE_FOCUS?.dim);
      if (Number.isFinite(loadedDim) && loadedDim > 0 && loadedDim < 1) dim = loadedDim;
    } catch {
      // fall back to FALLBACK_ROSE_PENS / FALLBACK_ROSE_EQ_ACCENTS / B-1 defaults
    }
  }
  const baseHexes = new Set();
  for (const p of pens) {
    if (p.top) baseHexes.add(p.top);
    if (p.under) baseHexes.add(p.under);
  }
  const muteHex = String(_tokRose.mute || '#7B6E88').toLowerCase();
  const paperHex = String(_tokRose.paper || '#F4ECDD').toLowerCase();
  const paper2Hex = String(_tokRose.paper2 || '#EADFCB').toLowerCase();
  baseHexes.add(muteHex);
  const paperHexes = [paperHex, paper2Hex, '#fbf7ee'].filter((h) => /^#[0-9a-f]{6}$/.test(h));
  const baseRgbs = [...baseHexes].map((h) => parseHexRgb(h)).filter(Boolean);
  const paperRgbs = paperHexes.map((h) => parseHexRgb(h)).filter(Boolean);
  _cachedRoseLockedSpec = { pens, eqAccents, blurPx, dim, baseHexes, paperHexes, muteHex, baseRgbs, paperRgbs };
  return _cachedRoseLockedSpec;
}

function expectedS2BlurPx(src) {
  const cand = Number(src?.roseFocusSpec?.blurPx ?? src?.blurPx);
  return (Number.isFinite(cand) && cand > 0) ? cand : loadRoseLockedSpec().blurPx;
}

export function getRoseFocusSpec() {
  const s = loadRoseLockedSpec();
  return { blurPx: s.blurPx, dim: s.dim };
}

export const ROSE_LOCKED_PENS = FALLBACK_ROSE_PENS;

/**
 * Sprint 6 §2.3 E-B2: Verify every palette defining an `eqAccents` table has every entry
 * (a) in that palette's allowed hexes, (b) >= 3.0:1 WCAG contrast on paper, and
 * (c) >= 2.0:1 WCAG contrast against mathInk.
 */
export function checkEqAccentTable(palettes = null, opts = {}) {
  const minPaperContrast = opts.minPaperContrast != null ? Number(opts.minPaperContrast) : 3.0;
  const minMathInkContrast = opts.minMathInkContrast != null ? Number(opts.minMathInkContrast) : 2.0;
  const spec = loadRoseLockedSpec();
  const entries = [];
  if (palettes == null) {
    const rawPals = loadTokens()?.palettes || {};
    for (const [palId, palObj] of Object.entries(rawPals)) {
      if (!palObj || typeof palObj !== 'object') continue;
      const copy = { id: palId, ...palObj };
      if (!copy.dark && (palId === 'rose' || palId.startsWith('rose')) && !copy.eqAccents) {
        copy.eqAccents = spec.eqAccents;
      }
      entries.push([palId, copy]);
    }
  } else if (Array.isArray(palettes)) {
    palettes.forEach((p, idx) => {
      if (p && typeof p === 'object') entries.push([String(p.id || `pal#${idx}`), p]);
    });
  } else if (typeof palettes === 'object') {
    if (palettes.eqAccents || palettes.paper || palettes.mathInk || palettes.ink) {
      entries.push([String(palettes.id || 'palette'), palettes]);
    } else {
      for (const [palId, palObj] of Object.entries(palettes)) {
        if (palObj && typeof palObj === 'object') entries.push([String(palObj.id || palId), palObj]);
      }
    }
  }

  const checked = [];
  const violations = [];
  const OPAQUE_CSS_HEX_RE = /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/;
  const normHex = (val) => {
    const rgb = parseHexRgb(val);
    if (!rgb) return null;
    return '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
  };
  const normStrictCssHex = (val) => {
    if (typeof val !== 'string') return null;
    const s = val.trim();
    if (!OPAQUE_CSS_HEX_RE.test(s)) return null;
    const h = s.length === 4 ? `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}` : s;
    return h.toLowerCase();
  };

  for (const [palId, pal] of entries) {
    if (!pal.eqAccents || typeof pal.eqAccents !== 'object' || Array.isArray(pal.eqAccents)) continue;
    const allowedHexes = new Set();
    for (const k of ['paper', 'paper2', 'ink', 'mathInk', 'mute', 'c1', 'c2', 'c3', 'c4', 'cat1', 'cat2', 'cat3', 'cat4']) {
      const h = normHex(pal[k]);
      if (h) allowedHexes.add(h);
    }
    const penList = Array.isArray(pal.pens) ? pal.pens : (Array.isArray(pal.pals) ? pal.pals : null);
    if (penList) {
      for (const pen of penList) {
        if (!pen || typeof pen !== 'object') continue;
        const t = normHex(pen.top);
        const u = normHex(pen.under);
        if (t) allowedHexes.add(t);
        if (u) allowedHexes.add(u);
      }
    }
    if (Array.isArray(pal.allowedHexes)) {
      for (const ah of pal.allowedHexes) {
        const h = normHex(ah);
        if (h) allowedHexes.add(h);
      }
    }
    const isRoseLike = !pal.dark && (
      palId === 'rose'
      || palId.startsWith('rose')
      || (normHex(pal.paper) === spec.paperHexes[0] && normHex(pal.c1) === spec.pens[0]?.top)
    );
    if (isRoseLike) {
      for (const h of spec.baseHexes) allowedHexes.add(h);
    }

    const paperHex = normHex(pal.paper);
    const mathInkHex = normHex(pal.mathInk || pal.ink);
    for (const [tok, rawVal] of Object.entries(pal.eqAccents)) {
      const hex = normStrictCssHex(rawVal);
      const inPalette = Boolean(hex && allowedHexes.has(hex));
      const paperContrast = (hex && paperHex) ? wcagContrast(hex, paperHex) : 0;
      const mathInkContrast = (hex && mathInkHex) ? wcagContrast(hex, mathInkHex) : 0;
      const reasons = [];
      if (!hex) reasons.push(`invalid opaque CSS hex "${String(rawVal)}"`);
      if (!inPalette) reasons.push(`hex ${hex || String(rawVal)} is not in palette allowed hexes`);
      if (!(paperContrast >= minPaperContrast - 1e-4)) {
        reasons.push(`paper contrast ${paperContrast.toFixed(2)}:1 < ${minPaperContrast.toFixed(1)}:1`);
      }
      if (!(mathInkContrast >= minMathInkContrast - 1e-4)) {
        reasons.push(`mathInk contrast ${mathInkContrast.toFixed(2)}:1 < ${minMathInkContrast.toFixed(1)}:1`);
      }
      const rec = {
        palette: palId,
        token: tok,
        hex: hex || String(rawVal),
        paperHex,
        mathInkHex,
        inPalette,
        paperContrast: Number(paperContrast.toFixed(2)),
        mathInkContrast: Number(mathInkContrast.toFixed(2)),
      };
      checked.push(rec);
      if (reasons.length > 0) {
        violations.push({ ...rec, reasons });
      }
    }
  }

  return {
    pass: violations.length === 0,
    minPaperContrast,
    minMathInkContrast,
    checked,
    violations,
  };
}

function parseAnyRgb(val, palette) {
  if (typeof val !== 'string') return null;
  const s = val.trim();
  if (!s) return null;
  const rgbM = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(s);
  if (rgbM) {
    return [
      Math.max(0, Math.min(255, Math.round(Number(rgbM[1])))),
      Math.max(0, Math.min(255, Math.round(Number(rgbM[2])))),
      Math.max(0, Math.min(255, Math.round(Number(rgbM[3])))),
    ];
  }
  const direct = parseHexRgb(s);
  if (direct) return direct;
  const tokHex = resolvePaletteColorHex(s, palette);
  return tokHex ? parseHexRgb(tokHex) : null;
}

function rgbArrayToHex(rgb) {
  if (!rgb) return null;
  return '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

function normalizeColorHex(val, palette) {
  if (typeof val !== 'string') return null;
  const s = val.trim();
  if (!s) return null;
  if (/^data:/i.test(s)) return normalizeColorHex(s.slice(5), palette);
  const rgb = parseAnyRgb(s, palette);
  return rgb ? rgbArrayToHex(rgb) : null;
}

function rgbMaxChannelDiff(a, b) {
  if (!a || !b) return Infinity;
  return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
}

function isAllowedRosePenHex(hex, spec = loadRoseLockedSpec()) {
  const rgb = parseHexRgb(hex);
  if (!rgb) return false;
  for (const pr of spec.paperRgbs) {
    if (rgbMaxChannelDiff(rgb, pr) <= 3) return true;
  }
  for (const br of spec.baseRgbs) {
    if (rgbMaxChannelDiff(rgb, br) <= 3) return true;
    for (const pr of spec.paperRgbs) {
      const dx = pr[0] - br[0];
      const dy = pr[1] - br[1];
      const dz = pr[2] - br[2];
      const lenSq = dx * dx + dy * dy + dz * dz;
      let t = lenSq > 0 ? ((rgb[0] - br[0]) * dx + (rgb[1] - br[1]) * dy + (rgb[2] - br[2]) * dz) / lenSq : 0;
      t = Math.max(0, Math.min(1, t));
      const proj = [Math.round(br[0] + dx * t), Math.round(br[1] + dy * t), Math.round(br[2] + dz * t)];
      if (rgbMaxChannelDiff(rgb, proj) <= 3) return true;
    }
  }
  return false;
}

function toSampleList(input) {
  if (!input) return [];
  if (Array.isArray(input)) return normalizeSamples(input);
  return normalizeSamples([{ t: input.t ?? 0, probe: input }]);
}

function mergeWithDefaultRose(rawPal) {
  if (!rawPal) return DEFAULT_ROSE_PAL;
  return { ...DEFAULT_ROSE_PAL, ...rawPal };
}

function isHueTokenSpec(tok) {
  if (typeof tok !== 'string') return false;
  const s = tok.trim();
  return /^(?:c[1-4]|cat[1-4])$/.test(s) || /^data:#[0-9a-fA-F]{3,8}$/i.test(s);
}

function isNeutralSvgHex(hex) {
  const rgb = parseHexRgb(hex);
  if (!rgb) return false;
  if ((rgb[0] === 255 && rgb[1] === 255 && rgb[2] === 255) || (rgb[0] === 0 && rgb[1] === 0 && rgb[2] === 0)) {
    return true;
  }
  return Math.max(rgb[0], rgb[1], rgb[2]) - Math.min(rgb[0], rgb[1], rgb[2]) <= 6;
}

const SVG_NONVISIBLE_TAGS_RE = /^(?:defs|clippath|mask|filter|pattern|lineargradient|radialgradient)$/i;
const SVG_CONTAINER_TAGS_RE = /^(?:g|svg|symbol|a)$/i;
const SVG_EXCLUDED_ATTR_RE = /\bdata-riso\s*=\s*["'](?:shadow|plate|stock|edge)["']|\bdata-ink-unknown\s*=\s*["']1["']|\bdata-(?:fleck|sheen)\s*=|\bdisplay\s*=\s*["']none["']|\bvisibility\s*=\s*["'](?:hidden|collapse)["']|\bstyle\s*=\s*["'][^"']*(?:\bdisplay\s*:\s*none\b|\bvisibility\s*:\s*(?:hidden|collapse)\b)/i;

function readSvgTagEnd(src, start) {
  let quote = '';
  for (let i = start + 1; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      return i;
    }
  }
  return -1;
}

function findBalancedSvgTagClose(src, tagName, afterOpen) {
  const lowerTag = tagName.toLowerCase();
  const re = new RegExp(`<(\\/)?${lowerTag}(?=[\\s/>])`, 'gi');
  re.lastIndex = afterOpen;
  let depth = 1;
  let m;
  while ((m = re.exec(src))) {
    const endIdx = readSvgTagEnd(src, m.index);
    if (endIdx < 0) return src.length;
    if (m[1]) {
      depth -= 1;
      if (depth === 0) return endIdx + 1;
    } else {
      const tagText = src.slice(m.index, endIdx + 1);
      if (!/\/\s*>$/.test(tagText)) depth += 1;
    }
    re.lastIndex = endIdx + 1;
  }
  return src.length;
}

function indexSvgDefsById(src, outMap = new Map()) {
  if (typeof src !== 'string' || !src) return outMap;
  let pos = 0;
  while (pos < src.length) {
    const lt = src.indexOf('<', pos);
    if (lt < 0) break;
    const tagMatch = /^<([A-Za-z][A-Za-z0-9:_-]*)\b/.exec(src.slice(lt));
    if (!tagMatch) { pos = lt + 1; continue; }
    const tagName = tagMatch[1];
    const gt = readSvgTagEnd(src, lt);
    if (gt < 0) break;
    const rawOpen = src.slice(lt, gt + 1);
    const selfClosed = /\/\s*>$/.test(rawOpen);
    const attrs = src.slice(lt + 1 + tagName.length, selfClosed ? gt - 1 : gt);
    const lower = tagName.toLowerCase();
    if (lower !== 'defs' && SVG_NONVISIBLE_TAGS_RE.test(lower)) {
      pos = selfClosed ? gt + 1 : findBalancedSvgTagClose(src, tagName, gt + 1);
      continue;
    }
    const elemEnd = selfClosed ? gt + 1 : findBalancedSvgTagClose(src, tagName, gt + 1);
    const idMatch = /\bid\s*=\s*["']([^"']+)["']/i.exec(attrs);
    if (idMatch && idMatch[1] && !outMap.has(idMatch[1])) {
      outMap.set(idMatch[1], src.slice(lt, elemEnd));
    }
    pos = gt + 1;
  }
  return outMap;
}

function stripNonVisibleSvgContainers(src, keepRootSymbol = false) {
  if (typeof src !== 'string' || !src) return '';
  let out = '';
  let pos = 0;
  let atRoot = keepRootSymbol;
  while (pos < src.length) {
    const lt = src.indexOf('<', pos);
    if (lt < 0) { out += src.slice(pos); break; }
    out += src.slice(pos, lt);
    if (src[lt + 1] === '/' || src[lt + 1] === '!' || src[lt + 1] === '?') {
      const gt = readSvgTagEnd(src, lt);
      if (gt < 0) { out += src.slice(lt); break; }
      out += src.slice(lt, gt + 1);
      pos = gt + 1;
      continue;
    }
    const tagMatch = /^<([A-Za-z][A-Za-z0-9:_-]*)\b/.exec(src.slice(lt));
    if (!tagMatch) { out += '<'; pos = lt + 1; continue; }
    const tagName = tagMatch[1];
    const gt = readSvgTagEnd(src, lt);
    if (gt < 0) { out += src.slice(lt); break; }
    const rawOpen = src.slice(lt, gt + 1);
    const selfClosed = /\/\s*>$/.test(rawOpen);
    const attrs = src.slice(lt + 1 + tagName.length, selfClosed ? gt - 1 : gt);
    const lower = tagName.toLowerCase();
    const allowThisRootSymbol = atRoot && pos === 0 && lower === 'symbol' && !SVG_EXCLUDED_ATTR_RE.test(attrs);
    atRoot = false;
    if (SVG_NONVISIBLE_TAGS_RE.test(lower) || (lower === 'symbol' && !allowThisRootSymbol)) {
      pos = selfClosed ? gt + 1 : findBalancedSvgTagClose(src, tagName, gt + 1);
      continue;
    }
    if (SVG_CONTAINER_TAGS_RE.test(lower) && SVG_EXCLUDED_ATTR_RE.test(attrs)) {
      pos = selfClosed ? gt + 1 : findBalancedSvgTagClose(src, tagName, gt + 1);
      continue;
    }
    out += rawOpen;
    pos = gt + 1;
  }
  return out;
}

function expandVisibleSvgUses(markup, idMap, depth = 0, visiting = new Set()) {
  if (!markup || depth > 8 || idMap.size === 0 || markup.indexOf('<use') === -1) return markup;
  let out = '';
  let pos = 0;
  const useRe = /<use\b/gi;
  while (pos < markup.length) {
    useRe.lastIndex = pos;
    const m = useRe.exec(markup);
    if (!m) { out += markup.slice(pos); break; }
    out += markup.slice(pos, m.index);
    const gt = readSvgTagEnd(markup, m.index);
    if (gt < 0) { out += markup.slice(m.index); break; }
    const openTag = markup.slice(m.index, gt + 1);
    const selfClosed = /\/\s*>$/.test(openTag);
    const useEnd = selfClosed ? gt + 1 : findBalancedSvgTagClose(markup, 'use', gt + 1);
    const attrs = markup.slice(m.index + 4, selfClosed ? gt - 1 : gt);
    pos = useEnd;
    if (SVG_EXCLUDED_ATTR_RE.test(attrs)) continue;
    const hrefMatch = /\b(?:xlink:)?href\s*=\s*["']#([^"'\s]+)["']/i.exec(attrs);
    let expanded = `<use_attrs${attrs}/>`;
    if (hrefMatch && hrefMatch[1] && !visiting.has(hrefMatch[1]) && idMap.has(hrefMatch[1])) {
      const nextVisiting = new Set(visiting);
      nextVisiting.add(hrefMatch[1]);
      const targetStripped = stripNonVisibleSvgContainers(idMap.get(hrefMatch[1]), true);
      expanded += expandVisibleSvgUses(targetStripped, idMap, depth + 1, nextVisiting);
    }
    out += expanded;
  }
  return out;
}

function stripExcludedSvgBlocks(svgHtml, externalDefsHtml = '') {
  if (typeof svgHtml !== 'string' || !svgHtml) return '';
  const idMap = indexSvgDefsById(externalDefsHtml);
  indexSvgDefsById(svgHtml, idMap);
  const visible = stripNonVisibleSvgContainers(svgHtml, false);
  return expandVisibleSvgUses(visible, idMap, 0, new Set());
}

function extractSvgTagColorAttrs(attrs) {
  const found = [];
  for (const am of attrs.matchAll(/\b(stroke|fill)\s*=\s*["']([^"']+)["']/gi)) {
    found.push({ field: `svg-${am[1].toLowerCase()}`, rawVal: String(am[2] || '').trim() });
  }
  const styleMatch = /\bstyle\s*=\s*["']([^"']*)["']/i.exec(attrs);
  if (styleMatch && styleMatch[1]) {
    for (const sm of styleMatch[1].matchAll(/(?:^|;)\s*(stroke|fill)\s*:\s*([^;]+)/gi)) {
      found.push({ field: `svg-${sm[1].toLowerCase()}`, rawVal: String(sm[2] || '').trim() });
    }
  }
  return found;
}

/**
 * W1 §3 & §8: On Rose, every item's rendered top/under color must be one of the 4 locked pen
 * colors (P1–P4), mute #7B6E88, paper/paper2, or a mix of a locked pen toward paper.
 */
export function checkRosePensOnly(probeOrSamples, opts = {}) {
  const norm = toSampleList(probeOrSamples);
  const fallbackPal = opts.palette && typeof opts.palette === 'object' ? opts.palette : null;
  const spec = loadRoseLockedSpec();
  const violations = [];
  const seen = new Set();

  for (const s of norm) {
    const probe = s.probe;
    if (!probe || typeof probe !== 'object') continue;
    const rawPal = resolveDrawPalette(probe, fallbackPal);
    if (rawPal && (rawPal.dark || (rawPal.id && rawPal.id !== 'rose'))) continue;
    const pal = mergeWithDefaultRose(rawPal);

    const recordHexViolation = (name, field, hex, box = null, c = null) => {
      const key = `${name}:${field}:${hex}`;
      if (seen.has(key)) return;
      seen.add(key);
      violations.push({
        t: s.t,
        name,
        field,
        c,
        hex,
        box,
      });
    };

    const scanList = (arr, isPainted) => {
      if (!Array.isArray(arr)) return;
      for (let i = 0; i < arr.length; i++) {
        const it = arr[i];
        if (!it || it.unknown === true) continue;
        const effA = it.effA != null ? Number(it.effA) : (it.a != null ? Number(it.a) : 1);
        if (!(effA > 0.05)) continue;

        const checks = [
          ['color', it.color],
          ['underColor', it.underColor],
        ];
        if (isPainted) {
          checks.push(['fillColor', it.fillColor], ['strokeColor', it.strokeColor]);
        }
        for (const [field, rawVal] of checks) {
          if (typeof rawVal !== 'string' || !rawVal.trim()) continue;
          const trimmed = rawVal.trim();
          if (/^url\(/i.test(trimmed) || trimmed.toLowerCase() === 'none') continue;
          const hex = normalizeColorHex(trimmed, pal);
          if (!hex || isAllowedRosePenHex(hex, spec)) continue;
          recordHexViolation(itemName(it, i), field, hex, it.box || null, it.c || null);
        }
      }
    };
    scanList(probe.items, false);
    scanList(probe.paintedItems, true);

    if (typeof probe.svgHtml === 'string' && probe.svgHtml) {
      const stripped = stripExcludedSvgBlocks(probe.svgHtml, typeof probe.svgDefsHtml === 'string' ? probe.svgDefsHtml : '');
      const tagRe = /<(path|text|rect|circle|ellipse|polygon|polyline|line|g|symbol|svg|a|tspan|textPath|use_attrs)\b([^>]*)>/gi;
      let tgm;
      while ((tgm = tagRe.exec(stripped))) {
        const tag = tgm[1].toLowerCase() === 'use_attrs' ? 'use' : tgm[1].toLowerCase();
        const attrs = tgm[2] || '';
        if (SVG_EXCLUDED_ATTR_RE.test(attrs)) continue;
        for (const { field, rawVal } of extractSvgTagColorAttrs(attrs)) {
          if (!/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(rawVal)) continue;
          const expanded = rawVal.length === 4
            ? `#${rawVal[1]}${rawVal[1]}${rawVal[2]}${rawVal[2]}${rawVal[3]}${rawVal[3]}`.toLowerCase()
            : rawVal.toLowerCase();
          if (isNeutralSvgHex(expanded) || isAllowedRosePenHex(expanded, spec)) continue;
          recordHexViolation(`svg:${tag}`, field, expanded);
        }
      }
    }
    if (Array.isArray(probe.svgColors)) {
      for (const rawHex of probe.svgColors) {
        if (typeof rawHex !== 'string') continue;
        const hex = normalizeColorHex(rawHex, pal);
        if (!hex || isNeutralSvgHex(hex) || isAllowedRosePenHex(hex, spec)) continue;
        recordHexViolation('svg:paint', 'svg-color', hex);
      }
    }
  }
  return { pass: violations.length === 0, violations };
}

/**
 * Deprecated Sprint 4 alias retained for external callers; delegates to W1 checkRosePensOnly on Rose.
 */
export function checkRoseHueKept(probeOrSamples, opts = {}) {
  return checkRosePensOnly(probeOrSamples, opts);
}

/**
 * Focus Look: On Rose (light palette), enabling focus on one item must NEVER flip
 * the color of resting non-focused siblings/items compared to resting frames.
 */
export function checkRoseNoFlip(samples, opts = {}) {
  const norm = toSampleList(samples);
  const fallbackPal = opts.palette && typeof opts.palette === 'object' ? opts.palette : null;
  const baselineByKey = new Map();
  const violations = [];
  const seen = new Set();

  const frameMaxLive = (probe) => {
    let ml = Number(probe?.attention?.maxLive || 0);
    for (const it of (Array.isArray(probe?.items) ? probe.items : [])) {
      if (it && Number(it.live) > ml) ml = Number(it.live);
    }
    for (const it of (Array.isArray(probe?.paintedItems) ? probe.paintedItems : [])) {
      if (it && Number(it.live) > ml) ml = Number(it.live);
    }
    return ml;
  };
  const itemIdentityKey = (it, listTag, idx) => {
    if (it.id) return `${listTag}:id:${it.id}`;
    if (it.str != null && String(it.str).trim() !== '') {
      const posPart = it.box ? `@${Math.round((it.box.x || 0) / 8)},${Math.round((it.box.y || 0) / 8)}` : '';
      return `${listTag}:${it.kind || ''}:${singleLine(it.str)}${posPart}:${it.c || ''}`;
    }
    if (it.box) return `${listTag}:${it.kind || ''}:${Math.round((it.box.x || 0) / 8)},${Math.round((it.box.y || 0) / 8)}:${it.c || ''}`;
    return `${listTag}:${it.kind || ''}:ord:${idx}:${it.c || ''}`;
  };
  const frameScopedKey = (it, listTag, idx, seenInFrame) => {
    const baseKey = itemIdentityKey(it, listTag, idx);
    if (it.id) return baseKey;
    const occ = seenInFrame.get(baseKey) || 0;
    seenInFrame.set(baseKey, occ + 1);
    return occ === 0 ? baseKey : `${baseKey}#${occ}`;
  };

  for (const s of norm) {
    const probe = s.probe;
    if (!probe || typeof probe !== 'object') continue;
    const rawPal = resolveDrawPalette(probe, fallbackPal);
    if (rawPal && rawPal.dark) continue;
    const pal = mergeWithDefaultRose(rawPal);
    const ml = frameMaxLive(probe);

    const recordBaseline = (arr, listTag) => {
      if (!Array.isArray(arr)) return;
      const seenInFrame = new Map();
      for (let i = 0; i < arr.length; i++) {
        const it = arr[i];
        if (!it || it.isAxis === true) continue;
        const key = frameScopedKey(it, listTag, i, seenInFrame);
        const effA = it.effA != null ? Number(it.effA) : (it.a != null ? Number(it.a) : 1);
        if (!(effA > 0.05)) continue;
        if ((Number(it.live) || 0) > 0.05) continue;
        const hex = normalizeColorHex(it.color, pal);
        if (!hex) continue;
        if (!baselineByKey.has(key)) baselineByKey.set(key, { hex, c: it.c || '' });
      }
    };

    if (ml <= 0.05) {
      recordBaseline(probe.items, 'txt');
      recordBaseline(probe.paintedItems, 'svg');
    }
  }

  for (const s of norm) {
    const probe = s.probe;
    if (!probe || typeof probe !== 'object') continue;
    const rawPal = resolveDrawPalette(probe, fallbackPal);
    if (rawPal && rawPal.dark) continue;
    const pal = mergeWithDefaultRose(rawPal);
    const ml = frameMaxLive(probe);
    if (ml <= 0.05) continue;
    const inkHex = normalizeColorHex(pal.ink, pal);
    const mathInkHex = normalizeColorHex(pal.mathInk || pal.ink, pal);

    const verifyRest = (arr, listTag) => {
      if (!Array.isArray(arr)) return;
      const seenInFrame = new Map();
      for (let i = 0; i < arr.length; i++) {
        const it = arr[i];
        if (!it || it.isAxis === true) continue;
        const key = frameScopedKey(it, listTag, i, seenInFrame);
        const effA = it.effA != null ? Number(it.effA) : (it.a != null ? Number(it.a) : 1);
        if (!(effA > 0.05)) continue;
        if (it.rejected === true || it.unknown === true) continue;
        if ((Number(it.live) || 0) > 0.05) continue;
        const curHex = normalizeColorHex(it.color, pal);
        if (!curHex) continue;
        const tok = String(it.c || '').trim();
        const base = baselineByKey.get(key);
        let flipped = false;
        let expectedHex = null;
        if (base && (!tok || !base.c || tok === base.c)) {
          const d = rgbMaxChannelDiff(parseHexRgb(curHex), parseHexRgb(base.hex));
          if (d > 6) {
            flipped = true;
            expectedHex = base.hex;
          }
        }
        if (!flipped && isHueTokenSpec(tok)) {
          const tokHex = normalizeColorHex(tok, pal);
          const tokIsInk = tokHex && (tokHex === inkHex || tokHex === mathInkHex);
          if (!tokIsInk && (curHex === inkHex || curHex === mathInkHex)) {
            flipped = true;
            expectedHex = tokHex;
          }
        }
        if (flipped) {
          const name = itemName(it, i);
          const dKey = `${key}:${expectedHex}:${curHex}`;
          if (seen.has(dKey)) continue;
          seen.add(dKey);
          violations.push({
            t: s.t,
            name,
            c: tok || null,
            expectedHex,
            actualHex: curHex,
          });
        }
      }
    };
    verifyRest(probe.items, 'txt');
    verifyRest(probe.paintedItems, 'svg');
  }
  return { pass: violations.length === 0, violations };
}

/**
 * Deprecated Sprint 4 alias retained for external callers; delegates to W1 checkRosePensOnly on Rose.
 */
export function checkFocusPaletteOnlyLive(probeOrSamples, opts = {}) {
  return checkRosePensOnly(probeOrSamples, opts);
}

/**
 * W1 §3 & W2 §1: Zero breathing on both Rose and Night.
 */
export function checkNoBreathe(probeOrSamples, _opts = {}) {
  const norm = toSampleList(probeOrSamples);
  const violations = [];
  const seen = new Set();

  for (const s of norm) {
    const p = s.probe;
    if (!p || typeof p !== 'object') continue;
    const rc = Number(p.roseBreatheCount || 0);
    const nc = Number(p.nightBreatheCount || 0);
    const bc = Number(p.breatheCount || 0);
    const hasSvg = typeof p.svgHtml === 'string' && /data-ink-breathe/i.test(p.svgHtml);
    const itemHit = [...(Array.isArray(p.items) ? p.items : []), ...(Array.isArray(p.paintedItems) ? p.paintedItems : [])]
      .find((it) => it && (it.breathe === true || it.breathing === true));
    if (rc > 0 || nc > 0 || bc > 0 || p.hasBreathe === true || hasSvg || itemHit) {
      const dark = Boolean(p.palette?.dark);
      const count = Math.max(rc, nc, bc, (p.hasBreathe || hasSvg || itemHit) ? 1 : 0);
      const key = `${dark ? 'night' : 'rose'}:${fmtT(s.t)}:${count}`;
      if (seen.has(key)) continue;
      seen.add(key);
      violations.push({
        t: s.t,
        dark,
        roseBreatheCount: rc,
        nightBreatheCount: nc,
        count,
      });
    }
  }
  return { pass: violations.length === 0, violations };
}

/**
 * W1 §4: Sample focusWeights at ~25 fps (dt <= 0.06 s); fail if any item's weight jumps > 0.06 in one frame.
 */
export function checkFocusNoJump(samples, opts = {}) {
  const norm = normalizeSamples(samples)
    .filter((s) => s.kind !== 'speech-liveness' && s.probe && typeof s.probe === 'object')
    .sort((a, b) => a.t - b.t);
  const maxDelta = opts.focusNoJumpMaxDelta != null
    ? Number(opts.focusNoJumpMaxDelta)
    : Number(opts.lim?.focusNoJumpMaxDelta ?? DEFAULT_LIMITS.focusNoJumpMaxDelta);
  const maxStepDt = opts.maxStepDt != null ? Number(opts.maxStepDt) : 0.06;
  const violations = [];
  const seen = new Set();

  const weightsOf = (probe) => {
    const fw = probe.focusWeights && typeof probe.focusWeights === 'object'
      ? probe.focusWeights
      : (probe.attention?.focusWeights && typeof probe.attention.focusWeights === 'object' ? probe.attention.focusWeights : null);
    return fw;
  };

  for (let i = 1; i < norm.length; i++) {
    const prev = norm[i - 1];
    const cur = norm[i];
    const dt = cur.t - prev.t;
    if (!(dt > 1e-4 && dt <= maxStepDt + 1e-6)) continue;
    const pw = weightsOf(prev.probe);
    const cw = weightsOf(cur.probe);
    if (!pw || !cw) continue;
    const keys = new Set([...Object.keys(pw), ...Object.keys(cw)]);
    for (const k of keys) {
      const v0 = Number(pw[k] ?? 0);
      const v1 = Number(cw[k] ?? 0);
      if (!Number.isFinite(v0) || !Number.isFinite(v1)) continue;
      const delta = Math.abs(v1 - v0);
      if (delta > maxDelta + 1e-6) {
        const dKey = `${k}:${fmtT(cur.t)}`;
        if (seen.has(dKey)) continue;
        seen.add(dKey);
        violations.push({
          t: cur.t,
          prevT: prev.t,
          dt: Number(dt.toFixed(4)),
          key: k,
          prevW: Number(v0.toFixed(4)),
          curW: Number(v1.toFixed(4)),
          delta: Number(delta.toFixed(4)),
          maxDelta,
        });
      }
    }
  }
  return { pass: violations.length === 0, violations };
}

/**
 * W1 §4: While spotlight remains active across a hand-off (neither frame releasing),
 * the dimmed siblings' dim level (dimOthers) must not rise (dip back up) between targets.
 */
export function checkFocusNoDip(samples, opts = {}) {
  const norm = normalizeSamples(samples)
    .filter((s) => s.kind !== 'speech-liveness' && s.probe && typeof s.probe === 'object')
    .sort((a, b) => a.t - b.t);
  const eps = opts.eps != null ? Number(opts.eps) : 0.015;
  const violations = [];
  const seen = new Set();

  const attnDim = (probe) => {
    const a = probe.attention && typeof probe.attention === 'object' ? probe.attention : probe;
    const spot = a.spotlightActive === true;
    const rel = a.releasing === true;
    const dim = a.dimOthers != null ? Number(a.dimOthers) : NaN;
    return { spot, rel, dim };
  };

  for (let i = 1; i < norm.length; i++) {
    const prev = norm[i - 1];
    const cur = norm[i];
    if (!(cur.t > prev.t + 1e-4)) continue;
    const a0 = attnDim(prev.probe);
    const a1 = attnDim(cur.probe);
    if (!a0.spot || !a1.spot || a0.rel || a1.rel) continue;
    if (!Number.isFinite(a0.dim) || !Number.isFinite(a1.dim)) continue;
    if (a1.dim > a0.dim + eps) {
      const key = `${fmtT(prev.t)}->${fmtT(cur.t)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      violations.push({
        t: cur.t,
        prevT: prev.t,
        prevDim: Number(a0.dim.toFixed(3)),
        curDim: Number(a1.dim.toFixed(3)),
        rise: Number((a1.dim - a0.dim).toFixed(3)),
      });
    }
  }
  return { pass: violations.length === 0, violations };
}

function clusterBoxDist(a, b) {
  return Math.hypot(
    Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w)),
    Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h)),
  );
}

/**
 * W1 §6: One spot key must light one place (one contiguous cluster within 160 px).
 * Fails if one spot key lights disjoint clusters separated across the plate.
 */
export function checkSpotOnePlace(probeOrSamples, opts = {}) {
  const norm = toSampleList(probeOrSamples);
  const maxGapPx = opts.maxGapPx != null ? Number(opts.maxGapPx) : 160;
  const violations = [];
  const seen = new Set();

  for (const s of norm) {
    const probe = s.probe;
    if (!probe || typeof probe !== 'object') continue;
    const focusTargets = new Set(Array.isArray(probe.attention?.focusTargets) ? probe.attention.focusTargets.map(String) : []);
    const clusters = Array.isArray(probe.spotClusters) && probe.spotClusters.length > 0
      ? probe.spotClusters
      : (() => {
        const byKey = new Map();
        const all = [...(Array.isArray(probe.items) ? probe.items : []), ...(Array.isArray(probe.paintedItems) ? probe.paintedItems : [])];
        for (const it of all) {
          if (!it || !it.box || !(it.box.w > 0 || it.box.h > 0)) continue;
          const effA = it.effA != null ? Number(it.effA) : (it.a != null ? Number(it.a) : 1);
          if (!(effA > 0.02)) continue;
          const k = it.focusKey || it._focusGroup;
          if (!k) continue;
          if (!byKey.has(k)) byKey.set(k, { key: k, live: Number(it.live || 0), boxes: [] });
          const g = byKey.get(k);
          if (Number(it.live || 0) > g.live) g.live = Number(it.live || 0);
          g.boxes.push(it.box);
        }
        const out = [];
        for (const g of byKey.values()) {
          const bs = g.boxes;
          const vis = new Uint8Array(bs.length);
          let clusterCount = 0;
          let maxGap = 0;
          for (let i = 0; i < bs.length; i++) {
            for (let j = i + 1; j < bs.length; j++) {
              maxGap = Math.max(maxGap, clusterBoxDist(bs[i], bs[j]));
            }
            if (vis[i]) continue;
            clusterCount += 1;
            const q = [i];
            vis[i] = 1;
            while (q.length) {
              const ci = q.shift();
              for (let j = 0; j < bs.length; j++) {
                if (!vis[j] && clusterBoxDist(bs[ci], bs[j]) <= maxGapPx) {
                  vis[j] = 1;
                  q.push(j);
                }
              }
            }
          }
          out.push({ key: g.key, live: g.live, clusterCount, maxGapPx: Number(maxGap.toFixed(1)), bbox: unionBoxes(bs) });
        }
        return out;
      })();

    for (const cl of clusters) {
      if (!cl || !cl.key) continue;
      const kStr = String(cl.key);
      if (/^(?:id:|(?:arr|num|tag|note|bar|tbl)#)/.test(kStr) && !focusTargets.has(kStr)) continue;
      if (cl.live != null && Number(cl.live) <= 0.05) continue;
      const cc = cl.clusterCount != null ? Number(cl.clusterCount) : (Array.isArray(cl.clusters) ? cl.clusters.length : 1);
      const gap = cl.maxGapPx != null ? Number(cl.maxGapPx) : Infinity;
      if (cc >= 2 && gap > maxGapPx) {
        if (seen.has(kStr)) continue;
        seen.add(kStr);
        violations.push({
          t: s.t,
          key: kStr,
          clusterCount: cc,
          maxGapPx: Number.isFinite(gap) ? Math.round(gap) : null,
          bbox: cl.bbox || null,
        });
      }
    }
  }
  return { pass: violations.length === 0, violations };
}

/**
 * W2 §1 N1: On Night, fail if any shimmer/underline focus layer is present.
 */
export function checkNightNoShimmer(probeOrSamples, opts = {}) {
  const norm = toSampleList(probeOrSamples);
  const fallbackPal = opts.palette && typeof opts.palette === 'object' ? opts.palette : null;
  const violations = [];
  const seen = new Set();

  for (const s of norm) {
    const p = s.probe;
    if (!p || typeof p !== 'object') continue;
    const pal = resolveDrawPalette(p, fallbackPal);
    const isDark = Boolean(opts.dark ?? pal?.dark);
    if (!isDark) continue;
    const sc = Number(p.nightShimmerCount || 0);
    const glHit = (Array.isArray(p.glowLayers) ? p.glowLayers : []).some((g) => g && (g.kind === 'shimmer' || g.cls === 'shimmer' || g.shimmer === true));
    const arrHit = Array.isArray(p.nightShimmers) && p.nightShimmers.length > 0;
    const svgHit = typeof p.svgHtml === 'string' && /data-riso="shimmer"/i.test(p.svgHtml);
    if (sc > 0 || p.hasNightShimmer === true || glHit || arrHit || svgHit) {
      const count = Math.max(sc, (glHit || arrHit || svgHit || p.hasNightShimmer) ? 1 : 0);
      const key = `${fmtT(s.t)}:${count}`;
      if (seen.has(key)) continue;
      seen.add(key);
      violations.push({ t: s.t, count });
    }
  }
  return { pass: violations.length === 0, violations };
}

/**
 * W2 §1 N1: On Night, fail on data-ink-breathe or when Night glow opacity varies over time while live is constant.
 */
export function checkNightNoBreathe(probeOrSamples, opts = {}) {
  const norm = toSampleList(probeOrSamples).filter((s) => s.kind !== 'speech-liveness').sort((a, b) => a.t - b.t);
  const fallbackPal = opts.palette && typeof opts.palette === 'object' ? opts.palette : null;
  const violations = [];
  const seen = new Set();
  const darkWithOps = [];

  const liveSigOf = (p) => {
    const fw = p.focusWeights && typeof p.focusWeights === 'object'
      ? p.focusWeights
      : (p.attention?.focusWeights && typeof p.attention.focusWeights === 'object' ? p.attention.focusWeights : null);
    if (fw) {
      const pairs = Object.entries(fw)
        .filter(([, v]) => Number(v) > 0.01)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}:${Number(v).toFixed(3)}`);
      if (pairs.length > 0) return { active: true, sig: pairs.join('|') };
    }
    const items = [...(Array.isArray(p.items) ? p.items : []), ...(Array.isArray(p.paintedItems) ? p.paintedItems : [])];
    const lives = items.filter((it) => it && Number(it.live) > 0.01).map((it) => Number(it.live).toFixed(3));
    const maxL = Number(p.attention?.maxLive || (lives.length ? Math.max(...lives.map(Number)) : 0));
    return { active: maxL > 0.05 || lives.length > 0, sig: `${maxL.toFixed(3)}:${lives.join(',')}` };
  };

  for (const s of norm) {
    const p = s.probe;
    if (!p || typeof p !== 'object') continue;
    const pal = resolveDrawPalette(p, fallbackPal);
    const isDark = Boolean(opts.dark ?? pal?.dark);
    if (!isDark) continue;
    const nb = Number(p.nightBreatheCount || 0);
    const svgHit = typeof p.svgHtml === 'string' && /data-ink-breathe/i.test(p.svgHtml);
    if (nb > 0 || p.hasNightBreathe === true || svgHit) {
      const key = `attr:${fmtT(s.t)}`;
      if (!seen.has(key)) {
        seen.add(key);
        violations.push({ t: s.t, reason: 'data-ink-breathe node present on Night', count: Math.max(nb, 1) });
      }
    }
    if (Array.isArray(p.nightGlowOps) && p.nightGlowOps.length > 0) {
      darkWithOps.push({ t: s.t, ops: p.nightGlowOps.map(Number), ...liveSigOf(p) });
    }
  }

  for (let i = 1; i < darkWithOps.length; i++) {
    const a = darkWithOps[i - 1];
    const b = darkWithOps[i];
    if (!(b.t > a.t + 1e-4)) continue;
    if (!a.active || !b.active || a.sig !== b.sig || a.ops.length !== b.ops.length) continue;
    let maxDiff = 0;
    let pair = null;
    for (let k = 0; k < a.ops.length; k++) {
      const d = Math.abs(b.ops[k] - a.ops[k]);
      if (d > maxDiff) { maxDiff = d; pair = [a.ops[k], b.ops[k]]; }
    }
    if (maxDiff > 0.015) {
      const key = `ops:${fmtT(a.t)}->${fmtT(b.t)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      violations.push({
        t: b.t,
        prevT: a.t,
        reason: 'Night glow opacity varied while live stayed constant',
        prevOp: pair[0],
        curOp: pair[1],
        diff: Number(maxDiff.toFixed(3)),
      });
    }
  }
  return { pass: violations.length === 0, violations };
}

const CROSS_STRIKE_EXEMPT_KINDS = new Set([
  'axis', 'plotBox', 'table', 'table-ground', 'table-rule', 'grid', 'arrow',
  'brace', 'wave', 'arc', 'circle', 'wedge', 'rect', 'poly', 'bar', 'crayon', 'pip', 'cell', 'dot', 'sticker',
]);

function straightSegFromPts(pts) {
  if (!Array.isArray(pts) || pts.length < 2) return null;
  const p0 = pts[0];
  const p1 = pts[pts.length - 1];
  const x1 = Number(p0[0]), y1 = Number(p0[1]);
  const x2 = Number(p1[0]), y2 = Number(p1[1]);
  if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) return null;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (!(len >= 24)) return null;
  const ux = dx / len;
  const uy = dy / len;
  const tol = Math.max(6, len * 0.04);
  let lastProj = -1;
  for (let i = 0; i < pts.length; i++) {
    const px = Number(pts[i][0]), py = Number(pts[i][1]);
    if (!Number.isFinite(px) || !Number.isFinite(py)) return null;
    const vx = px - x1;
    const vy = py - y1;
    const proj = vx * ux + vy * uy;
    const perp = Math.abs(vx * uy - vy * ux);
    if (perp > tol || proj < lastProj - 4 || proj > len + 4) return null;
    lastProj = proj;
  }
  return { x1, y1, x2, y2, dx, dy, len, ux, uy };
}

function segCrossInterior(A, B) {
  const den = A.dx * B.dy - A.dy * B.dx;
  if (Math.abs(den) < 1e-6) return null;
  const rx = B.x1 - A.x1;
  const ry = B.y1 - A.y1;
  const u = (rx * B.dy - ry * B.dx) / den;
  const v = (rx * A.dy - ry * A.dx) / den;
  if (u < 0.15 || u > 0.85 || v < 0.15 || v > 0.85) return null;
  const dot = Math.abs(A.ux * B.ux + A.uy * B.uy);
  const angleDeg = (Math.acos(Math.max(0, Math.min(1, dot))) * 180) / Math.PI;
  if (angleDeg < 35) return null;
  return { ix: A.x1 + u * A.dx, iy: A.y1 + u * A.dy, tA: u, tB: v, angleDeg: Number(angleDeg.toFixed(1)) };
}

/**
 * W2 §3: Fail on any strike/cross residue, rawSrc S.strike/cross, hand-drawn X over a drawn item,
 * or hand-drawn strikethrough running through the 30%–70% middle height band of a text/math box.
 */
export function checkNoCrossOrStrike(probeOrSamples, opts = {}) {
  const norm = toSampleList(probeOrSamples);
  const violations = [];
  const seen = new Set();

  if (opts.rawSrc) {
    const cleanSrc = String(opts.rawSrc).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    const srcChecks = [
      [/\bS\.strike\s*\(/, 'S.strike() call'],
      [/\bInk\.cue\.drawStrike\b/, 'Ink.cue.drawStrike reference'],
      [/\[\s*['"]cross['"]\s*,/, 'cue verb "cross"'],
      [/\bstrike\s*:\s*true\b/, 'strike: true option'],
      [/data-role\s*=\s*["']strike["']/, 'data-role="strike"'],
      [/\bink-math-strike\b/, '.ink-math-strike'],
    ];
    for (const [re, label] of srcChecks) {
      if (re.test(cleanSrc)) {
        const key = `src:${label}`;
        if (!seen.has(key)) {
          seen.add(key);
          violations.push({ t: null, kind: 'source', what: label });
        }
      }
    }
  }

  for (const s of norm) {
    const p = s.probe;
    if (!p || typeof p !== 'object') continue;
    const allItems = [...(Array.isArray(p.items) ? p.items : []), ...(Array.isArray(p.paintedItems) ? p.paintedItems : [])];
    const itemStrike = allItems.find((it) => it && (it.strike === true || it.role === 'strike' || it.kind === 'strike'));
    const svgStrike = typeof p.svgHtml === 'string' && /data-role="strike"|data-riso="strike"|ink-math-strike/i.test(p.svgHtml);
    if (p.hasStrikeOrCross === true || (Array.isArray(p.strikes) && p.strikes.length > 0) || itemStrike || svgStrike) {
      const key = `flag:${fmtT(s.t)}`;
      if (!seen.has(key)) {
        seen.add(key);
        violations.push({
          t: s.t,
          kind: 'strike-flag',
          what: (Array.isArray(p.strikes) && p.strikes.length > 0) ? 'probe.strikes present' : 'strike/cross residue present',
        });
      }
    }

    const segs = [];
    const collectSeg = (entry) => {
      if (!entry || typeof entry !== 'object') return;
      if (
        entry.isAxis || entry.isGrid || entry.isTableRule || entry.isBeam || entry.noCut
        || entry.dash
        || (entry.a != null && Number(entry.a) < 0.45)
        || entry.role === 'reject-bracket'
        || entry.role === 'guide' || entry.role === 'axis' || entry.role === 'grid'
        || entry.role === 'projection' || entry.role === 'bio-anatomy'
      ) return;
      if (entry.kind && entry.kind !== 'line' && entry.kind !== 'path' && CROSS_STRIKE_EXEMPT_KINDS.has(entry.kind)) return;
      if (entry.kind && entry.kind !== 'line' && entry.kind !== 'path') return;
      const seg = straightSegFromPts(entry.pts);
      if (seg) segs.push({ ...seg, role: entry.role || null, isThinkCard: Boolean(entry.isThinkCard) });
    };
    for (const g of (Array.isArray(p.graphicBoxes) ? p.graphicBoxes : [])) collectSeg(g);
    for (const ln of (Array.isArray(p.drawnLines) ? p.drawnLines : [])) collectSeg(ln);
    for (const ln of (Array.isArray(p.lines) ? p.lines : [])) collectSeg(ln);

    if (!segs.length) continue;

    // Candidate target boxes for hand-drawn X
    const targetBoxes = [];
    for (const it of (Array.isArray(p.items) ? p.items : [])) {
      if (!it || it.isAxis || it.isTitle || !it.box || !(it.box.w > 0 && it.box.h > 0)) continue;
      const effA = it.effA != null ? Number(it.effA) : (it.a != null ? Number(it.a) : 1);
      if (effA <= 0.05) continue;
      targetBoxes.push({ name: itemName(it, targetBoxes.length), box: it.box, isThinkCard: Boolean(it.isThinkCard) });
    }
    for (const g of (Array.isArray(p.graphicBoxes) ? p.graphicBoxes : [])) {
      if (!g || g.kind === 'plotBox' || g.kind === 'axis' || g.kind === 'line') continue;
      if (!(g.w > 0 && g.h > 0 && g.w < 900 && g.h < 600)) continue;
      targetBoxes.push({ name: g.kind || 'shape', box: { x: g.x, y: g.y, w: g.w, h: g.h }, isThinkCard: Boolean(g.isThinkCard) });
    }
    for (const sh of (Array.isArray(p.shapes) ? p.shapes : [])) {
      if (!sh || !(sh.w > 0 && sh.h > 0 && sh.w < 900 && sh.h < 600)) continue;
      targetBoxes.push({ name: 'shape', box: sh, isThinkCard: Boolean(sh.isThinkCard) });
    }

    // 1) Hand-drawn X: two straight segments >= 40 px crossing in interiors at 35..145 deg over a drawn item
    const longSegs = segs.filter((seg) => seg.len >= 40);
    for (let i = 0; i < longSegs.length; i++) {
      for (let j = i + 1; j < longSegs.length; j++) {
        const A = longSegs[i];
        const B = longSegs[j];
        if (Boolean(A.isThinkCard) !== Boolean(B.isThinkCard)) continue;
        const hit = segCrossInterior(A, B);
        if (!hit) continue;
        if (hit.tA < 0.18 || hit.tA > 0.82 || hit.tB < 0.18 || hit.tB > 0.82) continue;
        const aHoriz = Math.abs(A.dy) <= 2, aVert = Math.abs(A.dx) <= 2;
        const bHoriz = Math.abs(B.dy) <= 2, bVert = Math.abs(B.dx) <= 2;
        const isOrthoCross = (aHoriz && bVert) || (aVert && bHoriz);
        const tbHit = targetBoxes.find(({ box: tb, isThinkCard: tbThink }) => {
          if (Boolean(tbThink) !== Boolean(A.isThinkCard)) return false;
          if (hit.ix < tb.x - 8 || hit.ix > tb.x + tb.w + 8 || hit.iy < tb.y - 8 || hit.iy > tb.y + tb.h + 8) return false;
          const maxSide = Math.max(tb.w, tb.h);
          if (Math.max(A.len, B.len) > maxSide * 3.5) return false;
          if (isOrthoCross) {
            const diag = Math.hypot(tb.w, tb.h);
            return A.len <= diag * 1.8 && B.len <= diag * 1.8;
          }
          return true;
        });
        if (tbHit) {
          const key = `x:${Math.round(hit.ix / 8)},${Math.round(hit.iy / 8)}:${tbHit.name}`;
          if (seen.has(key)) continue;
          seen.add(key);
          violations.push({
            t: s.t,
            kind: 'hand-drawn-x',
            what: `crossing segments (${hit.angleDeg} deg) over ${tbHit.name}`,
            box: tbHit.box,
          });
        }
      }
    }

    // 2) Hand-drawn strikethrough: straight segment running through 30%-70% height band of a text/math box
    const items = Array.isArray(p.items) ? p.items : [];
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      if (!it || it.isAxis || it.isTitle || !it.box || !(it.box.w >= 16 && it.box.h >= 16)) continue;
      const effA = it.effA != null ? Number(it.effA) : (it.a != null ? Number(it.a) : 1);
      if (effA <= 0.05) continue;
      const itThink = Boolean(it.isThinkCard);
      const b = it.box;
      const bandY0 = b.y + b.h * 0.30;
      const bandY1 = b.y + b.h * 0.70;
      for (const seg of segs) {
        if (Boolean(seg.isThinkCard) !== itThink) continue;
        if (seg.len < Math.max(24, b.w * 0.40) || Math.abs(seg.dx) < Math.max(16, Math.abs(seg.dy) * 0.7)) continue;
        const tA = (b.x - seg.x1) / seg.dx;
        const tB = (b.x + b.w - seg.x1) / seg.dx;
        const tMin = Math.max(0, Math.min(tA, tB));
        const tMax = Math.min(1, Math.max(tA, tB));
        if (tMax <= tMin) continue;
        const xSpan = Math.abs((tMax - tMin) * seg.dx);
        if (xSpan < b.w * 0.40) continue;
        const yMid = seg.y1 + ((tMin + tMax) * 0.5) * seg.dy;
        if (yMid >= bandY0 && yMid <= bandY1) {
          const name = itemName(it, idx);
          const key = `strike-line:${name}:${fmtBox(b)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          violations.push({
            t: s.t,
            kind: 'hand-drawn-strike',
            what: `straight line across middle band of ${name}`,
            box: b,
          });
        }
      }
    }

    // 2b) Hand-drawn strike across discrete data/object glyphs (circle/dot/pip/cell)
    const SHAPE_STRIKE_KINDS = new Set(['circle', 'dot', 'pip', 'cell']);
    const SHAPE_STRIKE_EXEMPT_ROLES = new Set(['curve', 'guide', 'projection', 'connector', 'bio-anatomy']);
    const glyphBoxes = Array.isArray(p.graphicBoxes) ? p.graphicBoxes : [];
    for (const g of glyphBoxes) {
      if (!g || !SHAPE_STRIKE_KINDS.has(g.kind)) continue;
      if (!(g.w >= 32 && g.h >= 32 && g.w <= 140 && g.h <= 140)) continue;
      if (g.a != null && Number(g.a) <= 0.05) continue;
      const gThink = Boolean(g.isThinkCard);
      const b = { x: g.x, y: g.y, w: g.w, h: g.h };
      const cx = b.x + b.w * 0.5;
      const cy = b.y + b.h * 0.5;
      const r = Math.min(b.w, b.h) * 0.5;
      const bandY0 = b.y + b.h * 0.25;
      const bandY1 = b.y + b.h * 0.75;
      for (const seg of segs) {
        if (Boolean(seg.isThinkCard) !== gThink) continue;
        if (seg.role && SHAPE_STRIKE_EXEMPT_ROLES.has(seg.role)) continue;
        if (Math.abs(seg.dx) < 16 || Math.abs(seg.dy) > Math.max(10, Math.abs(seg.dx) * 0.25)) continue;
        const tA = (b.x - seg.x1) / seg.dx;
        const tB = (b.x + b.w - seg.x1) / seg.dx;
        const tMin = Math.max(0, Math.min(tA, tB));
        const tMax = Math.min(1, Math.max(tA, tB));
        if (tMax <= tMin) continue;
        const xSpan = Math.abs((tMax - tMin) * seg.dx);
        if (xSpan < b.w * 0.60) continue;
        const yMid = seg.y1 + ((tMin + tMax) * 0.5) * seg.dy;
        if (yMid < bandY0 || yMid > bandY1) continue;
        const exitsEdge = Math.min(seg.x1, seg.x2) <= b.x - 10 || Math.max(seg.x1, seg.x2) >= b.x + b.w + 10;
        if (!exitsEdge) continue;
        const endsNearCenter = Math.hypot(seg.x1 - cx, seg.y1 - cy) < 0.25 * r
          || Math.hypot(seg.x2 - cx, seg.y2 - cy) < 0.25 * r;
        if (endsNearCenter) continue;
        const key = `strike-shape:${g.kind}:${fmtBox(b)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        violations.push({
          t: s.t,
          kind: 'hand-drawn-strike-shape',
          what: `straight line bisecting ${g.kind} ${fmtBox(b)}`,
          box: b,
        });
      }
    }
  }
  return { pass: violations.length === 0, violations };
}

function boxGap(a, b) {
  if (!a || !b) return Infinity;
  const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
  if (dx === 0 && dy === 0) return -1;
  return Math.hypot(dx, dy);
}

function boxesCloseApprox(a, b, tol = 6) {
  return Boolean(
    a && b
    && Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol
    && Math.abs(a.w - b.w) <= tol * 2 && Math.abs(a.h - b.h) <= tol * 2,
  );
}

function normalizeRejectedEntries(probe) {
  const list = Array.isArray(probe.rejectedItems) && probe.rejectedItems.length > 0
    ? probe.rejectedItems
    : (Array.isArray(probe.rejectBrackets) ? probe.rejectBrackets.map((rb) => ({ ...rb, bracketBox: rb.bracketBox || rb.box || null })) : []);
  return list.filter((rj) => rj && (rj.p == null || Number(rj.p) > 0.02));
}

/**
 * W2 §3b: For R3 Margin brackets, fail if bracketBox or noteBox overlaps other ink,
 * exits the safe area [68, 68, stageW - 68, stageH - 68], or breaks the 28 px label clear zone.
 */
export function checkRejectBracketClear(probeOrSamples, opts = {}) {
  const norm = toSampleList(probeOrSamples);
  const lim = opts.lim || resolveConfig(opts).lim;
  const safeX0 = 68;
  const safeY0 = 68;
  const safeX1 = Number(lim.stageW || 1920) - 68;
  const safeY1 = Number(lim.stageH || 1080) - 68;
  const clearPx = opts.rejectClearZone != null ? Number(opts.rejectClearZone) : Number(lim.rejectClearZone ?? 28);
  const violations = [];
  const seen = new Set();

  const outOfSafeMsg = (b) => {
    const dirs = [];
    if (b.x < safeX0 - 1) dirs.push(`left ${Math.ceil(safeX0 - b.x)} px`);
    if (b.y < safeY0 - 1) dirs.push(`top ${Math.ceil(safeY0 - b.y)} px`);
    if (b.x + b.w > safeX1 + 1) dirs.push(`right ${Math.ceil((b.x + b.w) - safeX1)} px`);
    if (b.y + b.h > safeY1 + 1) dirs.push(`bottom ${Math.ceil((b.y + b.h) - safeY1)} px`);
    return dirs.length ? dirs.join(', ') : null;
  };

  for (const s of norm) {
    const p = s.probe;
    if (!p || typeof p !== 'object') continue;
    const entries = normalizeRejectedEntries(p);
    if (!entries.length) continue;

    const items = Array.isArray(p.items) ? p.items : [];
    const graphics = Array.isArray(p.graphicBoxes) ? p.graphicBoxes : [];

    for (let idx = 0; idx < entries.length; idx++) {
      const rj = entries[idx];
      const label = rj.id || `reject#${idx}`;
      const ib = rj.itemBox;
      const bb = rj.bracketBox;
      const nb = rj.noteBox;

      const otherTexts = items.filter((it) => {
        if (!it || it.isThinkCard === true || !it.box || !(it.box.w > 0 && it.box.h > 0)) return false;
        const effA = it.effA != null ? Number(it.effA) : (it.a != null ? Number(it.a) : 1);
        if (effA <= 0.05) return false;
        if (it.kind === 'reject-note' && ((rj.id && it.id === `${rj.id}:reject-note`) || (nb && boxesCloseApprox(it.box, nb)))) {
          return false;
        }
        if (rj.id && it.id && String(it.id) === String(rj.id)) return false;
        if (ib && boxGap(it.box, ib) < 0) return false;
        return true;
      });

      const otherGraphics = graphics.filter((g) => {
        if (!g || g.isThinkCard === true || g.kind === 'plotBox' || !(g.w > 0 && g.h > 0)) return false;
        if (g.w >= 1700 && g.h >= 900) return false;
        if (bb && boxesCloseApprox(g, bb)) return false;
        if (ib && g.x >= ib.x - 4 && g.y >= ib.y - 4 && g.x + g.w <= ib.x + ib.w + 4 && g.y + g.h <= ib.y + ib.h + 4) return false;
        return true;
      });

      const record = (part, why, box) => {
        const key = `${label}:${part}:${why}:${fmtBox(box)}`;
        if (seen.has(key)) return;
        seen.add(key);
        violations.push({ t: s.t, id: label, part, why, box: box || null });
      };

      if (bb && bb.w > 0 && bb.h > 0) {
        if ((rj.p == null || Number(rj.p) >= 0.95) && rj.kind !== 'dot' && rj.kind !== 'table-row') {
          const minH = rj.kind != null ? 84 : 72;
          const aspect = bb.h / Math.max(1, bb.w);
          if (bb.h < minH) {
            record('bracketBox', `height ${Math.round(bb.h)} px (< ${minH} px) collapsed to inline glyph`, bb);
          } else if (aspect < 4.5) {
            record('bracketBox', `aspect ratio ${aspect.toFixed(2)} (< 4.5) reads as inline [ glyph`, bb);
          }
          const isTextLabel = rj.kind === 'label' || rj.kind === 'text';
          const isLeftNote = rj.placement === 'left' || (rj.placement == null && nb && nb.x + nb.w <= bb.x + 2);
          if (isTextLabel && ib && ib.h < 84 && nb && isLeftNote && Math.abs((nb.y + nb.h * 0.5) - (ib.y + ib.h * 0.5)) < 18 && bb.h < 96) {
            record('noteBox', `baseline-aligned left note with short (${Math.round(bb.h)} px) bracket reads inline as "note [ label"`, nb);
          }
        }
        const safeErr = outOfSafeMsg(bb);
        if (safeErr) record('bracketBox', `exits safe area (${safeErr})`, bb);
        if (ib && boxGap(bb, ib) < 0) record('bracketBox', `overlaps its rejected item ${fmtBox(ib)}`, bb);
        for (const ot of otherTexts) {
          if (nb && boxesCloseApprox(ot.box, nb)) continue;
          const gap = boxGap(bb, ot.box);
          if (gap < 0) record('bracketBox', `overlaps label ${itemName(ot, 0)}`, bb);
          else if (gap < clearPx - 1) record('bracketBox', `within ${Math.round(gap)} px (< ${clearPx} px) of label ${itemName(ot, 0)}`, bb);
        }
        for (const og of otherGraphics) {
          if (boxGap(bb, og) < 0) record('bracketBox', `overlaps graphic ${fmtBox(og)}`, bb);
        }
      }

      if (nb && nb.w > 0 && nb.h > 0) {
        const safeErr = outOfSafeMsg(nb);
        if (safeErr) record('noteBox', `exits safe area (${safeErr})`, nb);
        if (ib) {
          const gItem = boxGap(nb, ib);
          if (gItem < 0) record('noteBox', `overlaps its rejected item ${fmtBox(ib)}`, nb);
          else if (gItem < clearPx - 1) record('noteBox', `within ${Math.round(gItem)} px (< ${clearPx} px) of rejected item`, nb);
        }
        if (bb) {
          const gBr = boxGap(nb, bb);
          if (gBr < 0) record('noteBox', `overlaps bracket ${fmtBox(bb)}`, nb);
          else if (gBr < clearPx - 1) record('noteBox', `within ${Math.round(gBr)} px (< ${clearPx} px) of bracket`, nb);
        }
        for (const ot of otherTexts) {
          const gap = boxGap(nb, ot.box);
          if (gap < 0) record('noteBox', `overlaps label ${itemName(ot, 0)}`, nb);
          else if (gap < clearPx - 1) record('noteBox', `within ${Math.round(gap)} px (< ${clearPx} px) of label ${itemName(ot, 0)}`, nb);
        }
        for (const og of otherGraphics) {
          if (boxGap(nb, og) < 0) record('noteBox', `overlaps graphic ${fmtBox(og)}`, nb);
        }
      }

      for (let j = idx + 1; j < entries.length; j++) {
        const other = entries[j];
        if (bb && other.bracketBox && boxGap(bb, other.bracketBox) < 0) record('bracketBox', 'overlaps another reject bracket', bb);
        if (nb && other.noteBox && boxGap(nb, other.noteBox) < 0) record('noteBox', 'overlaps another reject note', nb);
        if (nb && other.bracketBox && boxGap(nb, other.bracketBox) < 0) record('noteBox', 'overlaps another reject bracket', nb);
      }
    }
  }
  return { pass: violations.length === 0, violations };
}

function sampleSceneKey(s) {
  const p = s && s.probe;
  const a = p && p.attention && typeof p.attention === 'object' ? p.attention : null;
  if (a && a.sceneId != null && String(a.sceneId).trim() !== '') return String(a.sceneId).trim();
  if (p && p.sceneId != null && String(p.sceneId).trim() !== '') return String(p.sceneId).trim();
  if (s && s.sceneId != null && String(s.sceneId).trim() !== '') return String(s.sceneId).trim();
  const beatId = (a && a.beatId != null) ? String(a.beatId) : sampleBeatId(s);
  if (beatId && beatId.includes('.')) return beatId.split('.')[0];
  return '_scene';
}

function rejectItemKey(rj, idx) {
  if (rj && rj.id != null && String(rj.id).trim() !== '') return `id:${String(rj.id).trim()}`;
  const b = (rj && (rj.itemBox || rj.bracketBox || rj.box)) || null;
  if (b && b.w > 0 && b.h > 0) {
    const q = (v) => Math.round(Number(v || 0) / 8) * 8;
    return `box:${q(b.x)},${q(b.y)},${q(b.w)},${q(b.h)}`;
  }
  if (rj && rj.note != null && String(rj.note).trim() !== '') return `note:${String(rj.note).trim()}`;
  return `anon:${idx}`;
}

/**
 * W2 §3b: Warn when more than 1 distinct rejected item appears in a frame or across sequential beats of one scene.
 */
export function checkRejectOveruse(probeOrSamples, opts = {}) {
  const norm = toSampleList(probeOrSamples).slice().sort((a, b) => a.t - b.t);
  const maxRejected = opts.rejectOveruseMax != null ? Number(opts.rejectOveruseMax) : DEFAULT_LIMITS.rejectOveruseMax;
  const warnings = [];
  const seen = new Set();
  const byScene = new Map();

  for (const s of norm) {
    const p = s.probe;
    if (!p || typeof p !== 'object') continue;
    const entries = normalizeRejectedEntries(p);
    if (entries.length === 0) continue;
    const beatId = sampleBeatId(s);
    const sceneKey = sampleSceneKey(s);
    if (!byScene.has(sceneKey)) {
      byScene.set(sceneKey, { items: new Set(), firstOverT: null, firstOverBeatId: null, frameWarned: false });
    }
    const st = byScene.get(sceneKey);
    for (let idx = 0; idx < entries.length; idx++) {
      st.items.add(rejectItemKey(entries[idx], idx));
      if (st.items.size > maxRejected && st.firstOverT === null) {
        st.firstOverT = s.t;
        st.firstOverBeatId = beatId;
      }
    }
    if (entries.length > maxRejected) {
      st.frameWarned = true;
      const key = `${sceneKey}:${beatId || fmtT(s.t)}:${entries.length}`;
      if (seen.has(key)) continue;
      seen.add(key);
      warnings.push({
        t: s.t,
        beatId,
        sceneId: sceneKey !== '_scene' ? sceneKey : null,
        scope: 'frame',
        count: entries.length,
        maxRejected,
      });
    }
  }

  for (const [sceneKey, st] of byScene.entries()) {
    if (st.items.size > maxRejected && !st.frameWarned) {
      warnings.push({
        t: st.firstOverT,
        beatId: st.firstOverBeatId,
        sceneId: sceneKey !== '_scene' ? sceneKey : null,
        scope: 'scene',
        count: st.items.size,
        maxRejected,
        items: [...st.items],
      });
    }
  }

  return { pass: warnings.length === 0, count: warnings.length, warnings };
}

/**
 * W3 T2-9: Flag (warning) sampled frames with > 1 undeclared lit focus group on one sentence,
 * exempting explicitly declared twins and W1's allKnown comparison exception.
 */
export function checkMultiLitFrame(samples, opts = {}) {
  const norm = normalizeSamples(samples).filter((s) => s.kind !== 'speech-liveness').sort((a, b) => a.t - b.t);
  const comp = opts.comp || 'timed';
  if (comp === 'static' || opts.kind === 'still' || opts.target === 'still') {
    return { pass: true, count: 0, warnings: [] };
  }
  const soloSeenByScene = new Map();
  const warnings = [];
  const seen = new Set();

  for (const s of norm) {
    const p = s.probe;
    if (!p || typeof p !== 'object' || !p.attention || isSoloTitleFrame(p) || p.static === true) continue;
    const a = p.attention;
    const beatId = a.beatId != null ? String(a.beatId) : sampleBeatId(s);
    const sceneKey = sampleSceneKey(s);
    if (!soloSeenByScene.has(sceneKey)) soloSeenByScene.set(sceneKey, new Set());
    const knownSet = soloSeenByScene.get(sceneKey);

    const targets = Array.isArray(a.focusTargets) ? [...new Set(a.focusTargets.filter(Boolean).map(String))] : [];
    const hasTwins = Boolean((Array.isArray(a.twins) && a.twins.length > 0) || a.hasTwins === true);
    const isComparison = Boolean(a.allKnown === true || a.comparison === true);

    if (targets.length === 1) {
      knownSet.add(targets[0]);
      continue;
    }

    let litGroups = null;
    if (targets.length > 1) {
      const allPriorKnown = targets.every((tk) => knownSet.has(tk));
      if (!hasTwins && !isComparison && !allPriorKnown) {
        litGroups = targets;
      } else {
        for (const tk of targets) knownSet.add(tk);
      }
    } else if (targets.length === 0 && !hasTwins && !isComparison) {
      const steadyKeys = [];
      if (Array.isArray(p.spotClusters) && p.spotClusters.length > 0) {
        for (const cl of p.spotClusters) {
          if (!cl || !cl.key) continue;
          if (/^(?:id:|(?:arr|num|tag|note|bar|tbl)#)/.test(String(cl.key))) continue;
          if (Number(cl.live || 0) >= 0.85) steadyKeys.push(String(cl.key));
        }
      } else if (a.focusWeights && typeof a.focusWeights === 'object') {
        for (const [k, w] of Object.entries(a.focusWeights)) {
          if (Number(w) >= 0.85) steadyKeys.push(k);
        }
      }
      const uniq = [...new Set(steadyKeys)];
      if (uniq.length > 1 && !uniq.every((tk) => knownSet.has(tk))) {
        litGroups = uniq;
      }
    }

    if (litGroups && litGroups.length > 1) {
      const cIdx = a.clauseIdx != null ? a.clauseIdx : null;
      const key = `${sceneKey}:${beatId || '_beat'}:${cIdx ?? 'none'}`;
      if (seen.has(key)) continue;
      seen.add(key);
      warnings.push({
        t: s.t,
        beatId,
        sceneId: sceneKey !== '_scene' ? sceneKey : null,
        clauseIdx: cIdx,
        groups: litGroups,
      });
    }
  }
  return { pass: warnings.length === 0, count: warnings.length, warnings };
}

/**
 * Focus Look v2: On Night (dark palette), glow marks may never become large stadium containers:
 * fail if any glowLayer exceeds 0.08 * STAGE_AREA OR is a rect/container enclosing >= 2 items.
 */
export function checkNoContainerGlow(probeOrSamples, opts = {}) {
  const norm = toSampleList(probeOrSamples);
  const lim = opts.lim || resolveConfig(opts).lim;
  const fallbackPal = opts.palette && typeof opts.palette === 'object' ? opts.palette : null;
  const maxGlowArea = 0.08 * Number(lim.stageW || 1920) * Number(lim.stageH || 1080);
  const violations = [];
  const seen = new Set();

  const countEnclosedFallback = (gb, probe) => {
    if (!gb || !(gb.w > 0 && gb.h > 0)) return 0;
    const boxes = [];
    const addBox = (b) => {
      if (!b || !(b.w > 0 && b.h > 0)) return;
      const cx = b.x + b.w * 0.5;
      const cy = b.y + b.h * 0.5;
      for (const ex of boxes) {
        if (Math.abs(cx - (ex.x + ex.w * 0.5)) <= 8 && Math.abs(cy - (ex.y + ex.h * 0.5)) <= 8
          && Math.abs(b.w - ex.w) <= 12 && Math.abs(b.h - ex.h) <= 12) return;
      }
      boxes.push(b);
    };
    for (const it of (Array.isArray(probe?.items) ? probe.items : [])) {
      if (it && !it.isAxis && (it.effA == null || Number(it.effA) > 0.05) && it.box) addBox(it.box);
    }
    for (const it of (Array.isArray(probe?.paintedItems) ? probe.paintedItems : [])) {
      if (it && (it.effA == null || Number(it.effA) > 0.05) && it.box) addBox(it.box);
    }
    let n = 0;
    for (const b of boxes) {
      if (Math.abs(b.x - gb.x) <= 6 && Math.abs(b.y - gb.y) <= 6 && Math.abs(b.w - gb.w) <= 12 && Math.abs(b.h - gb.h) <= 12) continue;
      const cx = b.x + b.w * 0.5;
      const cy = b.y + b.h * 0.5;
      if (cx >= gb.x - 4 && cx <= gb.x + gb.w + 4 && cy >= gb.y - 4 && cy <= gb.y + gb.h + 4
        && b.w <= gb.w * 1.15 && b.h <= gb.h * 1.15) n += 1;
    }
    return n;
  };

  for (const s of norm) {
    const probe = s.probe;
    if (!probe || typeof probe !== 'object') continue;
    const pal = probe.palette || fallbackPal;
    if (pal && !pal.dark) continue;
    const layers = Array.isArray(probe.glowLayers) ? probe.glowLayers : [];
    for (let i = 0; i < layers.length; i++) {
      const gl = layers[i];
      if (!gl || typeof gl !== 'object') continue;
      const isRectContainer = Boolean(gl.shape === 'rect' || gl.cls === 'container');
      const hasValidBox = Boolean(gl.box && Number.isFinite(Number(gl.box.w)) && Number.isFinite(Number(gl.box.h)) && Number(gl.box.w) >= 0 && Number(gl.box.h) >= 0);
      const area = gl.area != null ? Number(gl.area) : (hasValidBox ? Number(gl.box.w || 0) * Number(gl.box.h || 0) : 0);
      const enclosed = gl.enclosedItems != null ? Number(gl.enclosedItems) : countEnclosedFallback(gl.box, probe);
      const missingBoxFail = isRectContainer && !hasValidBox && gl.area == null;
      const areaFail = area > maxGlowArea + 1e-6;
      const encloseFail = isRectContainer && enclosed >= 2;
      if (missingBoxFail || areaFail || encloseFail) {
        const key = `${gl.kind || ''}:${gl.shape || ''}:${gl.box ? fmtBox(gl.box) : Math.round(area)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        violations.push({
          t: s.t,
          kind: gl.kind || 'glow',
          shape: gl.shape || null,
          cls: gl.cls || null,
          area: Math.round(area),
          maxGlowArea: Math.round(maxGlowArea),
          enclosedItems: enclosed,
          box: gl.box || null,
        });
      }
    }
  }
  return { pass: violations.length === 0, violations };
}

function livenessStateSig(probe) {
  if (!probe || typeof probe !== 'object') return '';
  const gb = (Array.isArray(probe.graphicBoxes) ? probe.graphicBoxes : []).map((g) => (
    g ? `${g.kind || ''}:${Math.round(g.x || 0)},${Math.round(g.y || 0)},${Math.round(g.w || 0)},${Math.round(g.h || 0)}` : ''
  ));
  const its = (Array.isArray(probe.items) ? probe.items : []).map((it) => (
    it ? `${it.kind || ''}:${String(it.str || '').slice(0, 20)}:${it.effA != null ? Number(it.effA).toFixed(2) : 1}:${it.live || 0}:${Math.round(it.box?.x || 0)},${Math.round(it.box?.y || 0)}` : ''
  ));
  const cam = probe.cam ? `${Number(probe.cam.scale || 1).toFixed(3)}@${Math.round(probe.cam.cx ?? probe.cam.x ?? 0)},${Math.round(probe.cam.cy ?? probe.cam.y ?? 0)}` : '';
  const att = probe.attention ? `${probe.attention.focusSignature || ''}:${probe.attention.litCount || 0}:${probe.attention.dimCount || 0}` : '';
  return `${probe.contentHash || probe.hash || ''}|${cam}|${att}|${gb.join(';')}|${its.join(';')}`;
}

function computeActiveSpeechIntervals(beat) {
  if (!beat || beat.voiceStart == null || beat.voiceEnd == null) return [];
  const vs = Number(beat.voiceStart);
  const ve = Number(beat.voiceEnd);
  if (!(ve > vs)) return [];
  const pauses = Array.isArray(beat.pauses) ? beat.pauses : [];
  let segs = [[vs, ve]];
  for (const p of pauses) {
    const p0 = Number(p?.start);
    const p1 = Number(p?.end);
    if (!Number.isFinite(p0) || !Number.isFinite(p1) || p1 <= p0) continue;
    const next = [];
    for (const [a, b] of segs) {
      if (p1 <= a || p0 >= b) next.push([a, b]);
      else {
        if (p0 > a) next.push([a, p0]);
        if (p1 < b) next.push([p1, b]);
      }
    }
    segs = next;
  }
  return segs.filter(([a, b]) => b - a > 0.01);
}

/**
 * W6 Mid-Speech Motion-Liveness: check 25%/50%/75% of each narrated beat's active speech
 * window (when >= 2.0 s). Flags frozen beats with 0 visual change before rendering.
 * Exempts stills, solo title beats, short beats (< 2.0 s speech), and pause-only holds.
 */
export function checkMotionLiveness(samples, opts = {}) {
  const norm = normalizeSamples(samples);
  const comp = opts.comp || 'timed';
  const target = opts.target || null;
  const kind = opts.kind || null;
  const lim = opts.lim || resolveConfig(opts).lim;
  if (opts.enforceMotionLiveness === false || lim.motionLiveness === false
    || comp === 'static' || kind === 'still' || target === 'still') {
    return { pass: true, count: 0, violations: [] };
  }

  const beatsById = new Map();
  if (Array.isArray(opts.beats)) {
    for (const bt of opts.beats) if (bt && bt.id) beatsById.set(String(bt.id), bt);
  }

  const groups = new Map();
  for (const s of norm) {
    const sl = s.speechLiveness || null;
    if (s.kind !== 'speech-liveness' && !sl) continue;
    const beatId = String((sl && sl.beatId) || s.beatId || s.probe?.attention?.beatId || '');
    if (!beatId) continue;
    if (!groups.has(beatId)) groups.set(beatId, []);
    groups.get(beatId).push({
      t: s.t,
      probe: s.probe,
      speechWindow: (sl && sl.speechWindow) || s.speechWindow || null,
      activeSpeechDur: (sl && sl.activeSpeechDur) ?? s.activeSpeechDur ?? null,
    });
  }

  const violations = [];
  const minSpeech = lim.motionLivenessMinSpeechSec;
  for (const [beatId, list] of groups.entries()) {
    if (list.length < 2) continue;
    if (list.every((x) => isSoloTitleFrame(x.probe))) continue;
    const btMeta = beatsById.get(beatId) || null;
    if (btMeta && (btMeta.isSoloTitle || btMeta.kind === 'title')) continue;
    list.sort((a, b) => a.t - b.t);
    const win = list[0].speechWindow || (btMeta ? [btMeta.voiceStart, btMeta.voiceEnd] : [list[0].t, list[list.length - 1].t]);
    const durFromMeta = btMeta ? computeActiveSpeechIntervals(btMeta).reduce((acc, [a, b]) => acc + (b - a), 0) : null;
    const activeSpeechDur = list[0].activeSpeechDur != null
      ? Number(list[0].activeSpeechDur)
      : (durFromMeta != null ? durFromMeta : Math.max(0, Number(win[1]) - Number(win[0])));
    if (!(activeSpeechDur >= minSpeech - 1e-4)) continue;

    const sigs = new Set(list.map((x) => livenessStateSig(x.probe)));
    if (sigs.size <= 1) {
      violations.push({
        beatId,
        t: list[0].t,
        speechWindow: [fmtT(win[0]), fmtT(win[1])],
        activeSpeechDur: Number(activeSpeechDur.toFixed(2)),
        sampleCount: list.length,
      });
    }
  }

  return { pass: violations.length === 0, count: violations.length, violations };
}

/**
 * Sprint 6 Q-B exclusive focus: when a peak Q-B think/predict/compute card is active (A >= 0.95),
 * every visible non-card, non-plate-frame/paper/wash/shadow background item must dim to theme focus dim
 * (Rose <= 0.35 + 0.08, Night <= 0.42 + 0.08) and on Rose carry the S2 blur.
 */
export function checkThinkCardUnfocused(probeOrSamples, opts = {}) {
  const norm = toSampleList(probeOrSamples);
  const violations = [];

  for (const s of norm) {
    const probe = s.probe;
    if (!probe || typeof probe !== 'object') continue;
    const tc = probe.thinkCard;
    if (!tc || tc.active !== true || !(Number(tc.A) >= 0.95)) continue;

    const pal = resolveDrawPalette(probe, opts.palette) || probe.palette || opts.palette || null;
    const isDark = Boolean(opts.dark != null ? opts.dark : (pal && pal.dark));
    const roseDim = Number(probe?.roseFocusSpec?.dim ?? opts?.roseFocusSpec?.dim ?? loadRoseLockedSpec().dim);
    const expectedBgDim = isDark ? 0.42 : (Number.isFinite(roseDim) && roseDim > 0 && roseDim < 1 ? roseDim : 0.35);
    const maxAllowedEffA = expectedBgDim + 0.08;
    const seen = new Set();

    const scanList = (arr, source, isPainted) => {
      if (!Array.isArray(arr)) return;
      for (let i = 0; i < arr.length; i++) {
        const it = arr[i];
        if (!it || it.isThinkCard === true) continue;
        const effA = Number(it.effA ?? it.a ?? 1);
        if (!Number.isFinite(effA) || !(effA > 0.05)) continue;
        if (
          it.kind === 'plotBox'
          || it.kind === 'table-ground'
          || it.wash === true
          || it.isShadow === true
          || it.isPaper === true
          || it.isPlateFrame === true
          || (it.frameRect === true && it.box && it.box.w >= 1700 && it.box.h >= 900)
          || (isPainted && (it.fc === 'paper' || it.fc === 'paper2') && !it.strokeColor && (it.strokeColor === null || !it.strokeC || it.strokeC === 'paper' || it.strokeC === 'paper2' || (it.box && it.box.w >= 1700 && it.box.h >= 900)))
        ) {
          continue;
        }
        const tooBright = effA > maxAllowedEffA + 1e-6;
        const missingBlur = !isDark && it.s2Blurred !== true;
        if (!tooBright && !missingBlur) continue;

        const reasons = [];
        if (tooBright) reasons.push(`effA=${Number(effA.toFixed(3))} > ${Number(maxAllowedEffA.toFixed(2))}`);
        if (missingBlur) reasons.push('missing Rose S2 blur');
        const name = itemName(it, i);
        const key = `${source}:${name}:${reasons.join('|')}`;
        if (seen.has(key)) continue;
        seen.add(key);
        violations.push({
          t: s.t,
          source,
          name,
          kind: it.kind || null,
          id: it.id || null,
          effA: Number(effA.toFixed(3)),
          expectedBgDim: Number(expectedBgDim.toFixed(3)),
          maxAllowedEffA: Number(maxAllowedEffA.toFixed(3)),
          s2Blurred: Boolean(it.s2Blurred),
          dark: isDark,
          reasons,
          box: it.box || null,
        });
      }
    };

    scanList(probe.items, 'item', false);
    scanList(probe.paintedItems, 'paintedItem', true);
  }

  return { pass: violations.length === 0, count: violations.length, violations };
}

/**
 * Pure lint evaluator over sampled frames [{t, probe}].
 * @param {Array<object>} samples
 * @param {{comp?: string, target?: string, limits?: object, minFont?: number, rawSrc?: string, dur?: number, errors?: string[], consoleErrors?: number}} [opts]
 * @returns {{pass: boolean, checks: object, fails: Array<{check: string, at: number|null, msg: string, fix: string}>, warns: Array<{check: string, at: number|null, msg: string, fix: string}>}}
 */
export function evaluate(samples, opts = {}) {
  const comp = opts.comp || 'timed';
  const { lim, minFontFloor } = resolveConfig(opts);
  const norm = normalizeSamples(samples);
  const fails = [];
  const warns = [];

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

  // 2. maxWords (words + mathWords; qualified symbols count as 1 semantic unit)
  let maxWordsObserved = 0;
  let peakWordsSample = null;
  for (const sample of norm) {
    const { probe } = sample;
    // A name repeated in another panel (three states of one form) is read once, so it counts once.
    const structSub = Array.isArray(probe.items) ? countStructLabelWords(probe.items) : 0;
    const qualSub = Array.isArray(probe.items) ? countQualifiedWordReduction(probe.items) : 0;
    const counted = probe.words != null ? Math.max(0, Number(probe.words) - structSub - qualSub) : countWordsInItems(probe.items);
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
        if (Boolean(itA?.isThinkCard) !== Boolean(itB?.isThinkCard)) continue;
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
        if (Boolean(A.it.isThinkCard) !== Boolean(B.it.isThinkCard)) continue;
        if (sameLine(A.it.box, B.it.box) && g >= 0 && g < need(A, B)) report(A, B, `only ${Math.round(g)} px apart on one line (need ${Math.ceil(need(A, B))})`, 'shorten the labels or make them smaller so a clear gap stays between them');
      }
    }
    // Staggered: A and C share a line, and B (same kind and size) sits between them at another height
    // because it would touch them on that line.
    for (const B of texts) {
      const b = B.it.box, bc = b.x + b.w / 2;
      const flank = texts.filter((A) => A !== B && Boolean(A.it.isThinkCard) === Boolean(B.it.isThinkCard) && alike(A, B) && !sameLine(A.it.box, b) && Math.abs(A.it.box.y + A.it.box.h / 2 - (b.y + b.h / 2)) <= 1.8 * Number(B.it.size) && gapX(A.it.box, b) < need(A, B));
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
        if (Boolean(A.it.isThinkCard) !== Boolean(B.it.isThinkCard)) continue;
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

  // 6. motion (skipped for static scenes; exclude injected mid-speech liveness probes)
  let motionResult = null;
  if (comp !== 'static') {
    const motionNorm = norm.filter((s) => s.kind !== 'speech-liveness');
    const maxSampleT = motionNorm.length > 0 ? motionNorm[motionNorm.length - 1].t : 0;
    const effDur = opts.dur != null ? Number(opts.dur) : maxSampleT;
    const cutoff = Math.max(0.5, effDur - lim.motionHoldTail);
    const combinedHolds = [];
    if (Array.isArray(opts.holds)) combinedHolds.push(...opts.holds);
    for (const { probe } of motionNorm) {
      if (Array.isArray(probe.holds)) combinedHolds.push(...probe.holds);
    }
    const holdRanges = normalizeHolds(combinedHolds);
    let motionSteps = 0;
    let changedSteps = 0;
    let firstStaticAt = null;
    let staticRunStart = null;
    let maxStaticRun = 0;
    let maxStaticRunAt = null;
    for (let i = 1; i < motionNorm.length; i++) {
      if (motionNorm[i].t > cutoff + 1e-6) break;
      if (stepInHold(motionNorm[i - 1].t, motionNorm[i].t, motionNorm[i].probe, holdRanges)) {
        staticRunStart = null;
        continue;
      }
      motionSteps += 1;
      const hCur = motionNorm[i].probe.contentHash ?? motionNorm[i].probe.hash;
      const hPrev = motionNorm[i - 1].probe.contentHash ?? motionNorm[i - 1].probe.hash;
      if (hCur !== hPrev) {
        changedSteps += 1;
        staticRunStart = null;
      } else {
        if (firstStaticAt == null) firstStaticAt = motionNorm[i].t;
        if (staticRunStart == null) staticRunStart = motionNorm[i - 1].t;
        const runDur = nonHoldSpan(staticRunStart, motionNorm[i].t, holdRanges);
        if (runDur > maxStaticRun) {
          maxStaticRun = runDur;
          maxStaticRunAt = staticRunStart;
        }
      }
    }
    motionResult = motionSteps > 0 ? Number((changedSteps / motionSteps).toFixed(3)) : (holdRanges.length > 0 ? 1 : 0);
    if (motionResult < lim.motionMin) {
      const gap = Number((lim.motionMin - motionResult).toFixed(3));
      const box = peakHero ? peakHero.box : motionNorm[0]?.probe?.inkBox;
      const atT = firstStaticAt != null ? fmtT(firstStaticAt) : 0;
      addFail(
        fails,
        'motion',
        atT,
        `motion at t=${atT}: foreground ${fmtBox(box)} changed on ${changedSteps}/${motionSteps} steps (${motionResult} < ${lim.motionMin} by ${gap})`,
        `animate every 0.5 s step up to t=${fmtT(cutoff)} so >= ${lim.motionMin} of steps move`,
      );
    } else if (maxStaticRun >= 2.0 - 1e-6) {
      const box = peakHero ? peakHero.box : motionNorm[0]?.probe?.inkBox;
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
        'place text straight on textured paper (Nothing Behind Text) or use Ink.micro.cell for numeric/matrix cells; never place halftone or hatch behind text',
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
    ['flatCards', 'flat white/paper card rect', 'remove flat PAL.paper rects behind text/plots; place text straight on oil-pastel paper or draw real Riso objects (cards/tables/blocks)'],
    ['unpenciledHand', 'unpenciled hand note', 'set hand notes in Shantell Sans 600 and call RisoPens.pencilizeHandText(fg, PAL) inside window.__ink.ready'],
    ['ungroundedPlots', 'ungrounded plot (axes missing an S.plotBox layout region)', 'register plot axes inside an invisible S.plotBox(x, y, w, h) region (no visible plot frame/edges)'],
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

  let flatAreaPeak = null;
  let firstFlatArea = null;
  for (const { t, probe } of v4Samples) {
    if (probe.flatAreas == null) continue;
    const n = v4Count(probe.flatAreas);
    if (flatAreaPeak == null || n > flatAreaPeak) flatAreaPeak = n;
    if (n > 0 && !firstFlatArea) firstFlatArea = { t, n, v: probe.flatAreas };
  }
  if (flatAreaPeak != null) v4Totals.flatAreas = flatAreaPeak;
  if (firstFlatArea) {
    const at = firstFlatArea.t == null ? null : fmtT(firstFlatArea.t);
    const eg = v4Examples(firstFlatArea.v);
    addWarn(
      warns,
      'flatArea',
      at,
      `flatArea${at == null ? '' : ` at t=${at}`}: ${firstFlatArea.n} flat solid colored area(s)/wedge(s)${eg ? ` (e.g. ${eg})` : ''}`,
      'use fill: "crayon" (or S.crayon / S.pip / S.bar) instead of flat fill: "solid" on colored data areas/wedges',
    );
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

  // 12. P2 graphicFill (32x18 occupancy grid) & quadrantWaste (enforced when graphicBoxes is present; exempt solo/zoomed frames)
  let graphicFillResult = null;
  let quadrantWasteCount = 0;
  const nonTitleGraphicSamples = norm.filter(({ probe }) => (
    Array.isArray(probe.graphicBoxes) && !isSoloTitleFrame(probe) && !isSoloOrZoomedVideoFrame(probe, lim)
  ));
  if (nonTitleGraphicSamples.length > 0) {
    const enforceGraphicFill = opts.enforceGraphicFill !== false;
    const evalTargets = resolveEvalTargets(
      nonTitleGraphicSamples,
      comp,
      (s) => computeGraphicGrid(s.probe.graphicBoxes).graphicFill,
      { allowZoom: true },
    );

    let minFillObserved = Infinity;
    const failByBeat = new Map();
    const warnByBeat = new Map();
    let firstQuadWaste = null;
    for (const s of evalTargets) {
      const grid = computeGraphicGrid(s.probe.graphicBoxes);
      const beatId = sampleBeatId(s);
      const bKey = beatId || `@t=${fmtT(s.t)}`;
      if (grid.graphicFill < minFillObserved) minFillObserved = grid.graphicFill;
      if (grid.graphicFill < lim.graphicFillFail) {
        const cur = failByBeat.get(bKey);
        if (!cur || grid.graphicFill < cur.grid.graphicFill) {
          failByBeat.set(bKey, { t: s.t, beatId, grid });
        }
      } else if (grid.graphicFill < lim.graphicFillWarn) {
        const cur = warnByBeat.get(bKey);
        if (!cur || grid.graphicFill < cur.grid.graphicFill) {
          warnByBeat.set(bKey, { t: s.t, beatId, grid });
        }
      }
      if (grid.quadrantWaste) {
        quadrantWasteCount += 1;
        if (!firstQuadWaste) firstQuadWaste = { t: s.t, beatId, grid };
      }
    }
    graphicFillResult = Number.isFinite(minFillObserved) ? minFillObserved : 0;

    const formatExtraBeats = (entries) => {
      if (entries.length <= 1) return '';
      const rest = entries.slice(1, 4).map((e) => `${e.beatId ? JSON.stringify(e.beatId) + '@' : ''}t=${fmtT(e.t)} (${(e.grid.graphicFill * 100).toFixed(1)}%)`);
      const more = entries.length > 4 ? ` +${entries.length - 4} more` : '';
      return `; also below threshold: ${rest.join(', ')}${more}`;
    };

    if (failByBeat.size > 0) {
      const sortedFails = Array.from(failByBeat.values()).sort((a, b) => a.grid.graphicFill - b.grid.graphicFill);
      const worst = sortedFails[0];
      const pct = (worst.grid.graphicFill * 100).toFixed(1);
      const reqPct = Math.round(lim.graphicFillFail * 100);
      const reportFn = enforceGraphicFill ? addFail : addWarn;
      const beatDesc = worst.beatId ? `on beat ${JSON.stringify(worst.beatId)} ` : '';
      reportFn(
        enforceGraphicFill ? fails : warns,
        'graphicFill',
        fmtT(worst.t),
        `graphicFill ${beatDesc}at t=${fmtT(worst.t)}: non-text graphic grid coverage is ${pct}% (${worst.grid.occupiedTiles}/${worst.grid.totalTiles} tiles, < ${reqPct}%)${formatExtraBeats(sortedFails)}`,
        `enlarge drawn plot/figure elements to occupy >= ${Math.round(lim.graphicFillWarn * 100)}% of the safe 32x18 grid`,
      );
    } else if (warnByBeat.size > 0) {
      const sortedWarns = Array.from(warnByBeat.values()).sort((a, b) => a.grid.graphicFill - b.grid.graphicFill);
      const worst = sortedWarns[0];
      const pct = (worst.grid.graphicFill * 100).toFixed(1);
      const tgtPct = Math.round(lim.graphicFillWarn * 100);
      const beatDesc = worst.beatId ? `on beat ${JSON.stringify(worst.beatId)} ` : '';
      addWarn(
        warns,
        'graphicFill',
        fmtT(worst.t),
        `graphicFill ${beatDesc}at t=${fmtT(worst.t)}: non-text graphic coverage is ${pct}% (below ${tgtPct}% target)${formatExtraBeats(sortedWarns)}`,
        `grow hero visual elements slightly so graphicFill >= ${tgtPct}%`,
      );
    }

    if (firstQuadWaste) {
      const sharePct = Math.round(firstQuadWaste.grid.maxQuadrantShare * 100);
      const fillPct = (firstQuadWaste.grid.graphicFill * 100).toFixed(1);
      const reportFn = enforceGraphicFill ? addFail : addWarn;
      const beatDesc = firstQuadWaste.beatId ? `on beat ${JSON.stringify(firstQuadWaste.beatId)} ` : '';
      reportFn(
        enforceGraphicFill ? fails : warns,
        'quadrantWaste',
        fmtT(firstQuadWaste.t),
        `quadrantWaste ${beatDesc}at t=${fmtT(firstQuadWaste.t)}: ${sharePct}% of occupied tiles sit in quadrant ${firstQuadWaste.grid.maxQuadrantIndex} while graphicFill is ${fillPct}% (< 35%)`,
        'expand and balance the figure across the 1920x1080 plate instead of cramping into one quadrant',
      );
    }
  }

  // 13. P2 ghostChips (non-opt-in: visible paper/pastel knockout pills with zero intersecting content;
  // structural prop glass/dial knockouts enclosing bounded prop glyphs are populated)
  let ghostChipsCount = 0;
  const seenGhostChips = new Set();
  for (const { t, probe } of norm) {
    const rects = Array.isArray(probe.knockoutRects) ? probe.knockoutRects : [];
    const gfx = Array.isArray(probe.graphicBoxes) ? probe.graphicBoxes : [];
    for (const kr of rects) {
      if (!kr || kr.hasContent !== false) continue;
      const hasBoundedPropGlyph = gfx.some((g) => (
        g && g.kind !== 'plotBox' && g.kind !== 'axis'
        && g.x >= kr.x - 12 && g.y >= kr.y - 12
        && g.x + g.w <= kr.x + kr.w + 12 && g.y + g.h <= kr.y + kr.h + 12
        && g.w <= kr.w + 24 && g.h <= kr.h + 24
      ));
      if (hasBoundedPropGlyph) continue;
      ghostChipsCount += 1;
      const boxStr = fmtBox(kr);
      if (seenGhostChips.has(boxStr)) continue;
      seenGhostChips.add(boxStr);
      addFail(
        fails,
        'ghostChips',
        fmtT(t),
        `ghostChips at t=${fmtT(t)}: empty knockout pill ${boxStr} has zero visible text, KaTeX, or glyph content`,
        'remove the orphan knockout/tagBody chip or synchronize its reveal with its label/icon',
      );
    }
  }

  // 14. P2 zOcclusion (non-opt-in: opaque cover painting AFTER strike and overlapping > 15% of strike area)
  let zOcclusionCount = 0;
  const seenOcclusion = new Set();
  for (const { t, probe } of norm) {
    const strikes = Array.isArray(probe.strikes) ? probe.strikes : [];
    const covers = Array.isArray(probe.coverRects) ? probe.coverRects : [];
    if (!strikes.length || !covers.length) continue;
    for (let si = 0; si < strikes.length; si++) {
      const st = strikes[si];
      if (!st || !(st.w > 0 && st.h > 0)) continue;
      const stLayer = st.layer || 'svg';
      const stArea = Math.max(1e-6, st.w * st.h);
      for (let ci = 0; ci < covers.length; ci++) {
        const cv = covers[ci];
        if (!cv || !(cv.w > 0 && cv.h > 0)) continue;
        const cvLayer = cv.layer || 'svg';
        const paintsAfter = (cvLayer === stLayer && Number(cv.ord) > Number(st.ord))
          || (cvLayer === 'math' && stLayer === 'svg');
        if (!paintsAfter) continue;
        const ix0 = Math.max(st.x, cv.x);
        const iy0 = Math.max(st.y, cv.y);
        const ix1 = Math.min(st.x + st.w, cv.x + cv.w);
        const iy1 = Math.min(st.y + st.h, cv.y + cv.h);
        if (ix1 <= ix0 || iy1 <= iy0) continue;
        const overlapFrac = ((ix1 - ix0) * (iy1 - iy0)) / stArea;
        if (overlapFrac > 0.15) {
          zOcclusionCount += 1;
          const key = `${fmtBox(st)}|${fmtBox(cv)}`;
          if (seenOcclusion.has(key)) continue;
          seenOcclusion.add(key);
          addFail(
            fails,
            'zOcclusion',
            fmtT(t),
            `zOcclusion at t=${fmtT(t)}: cover ${fmtBox(cv)} (${cvLayer}, ord=${cv.ord}) paints after and occludes ${Math.round(overlapFrac * 100)}% of strike ${fmtBox(st)} (${stLayer}, ord=${st.ord})`,
            'paint rejection strikes in the top reject layer strictly after knockout rects and digits',
          );
        }
      }
    }
  }

  // 15. P2 paletteCollision (exact CIEDE2000 on contrasting semantic pairs ONLY)
  let paletteCollisionCount = 0;
  const seenPalCollisions = new Set();
  const palCandidates = [];
  if (opts.palette && typeof opts.palette === 'object') {
    palCandidates.push({ t: null, palette: opts.palette, semanticPairs: opts.semanticPairs });
  }
  for (const { t, probe } of norm) {
    const pObj = probe.palette && typeof probe.palette === 'object' ? probe.palette : null;
    const sp = probe.semanticPairs ?? opts.semanticPairs;
    if (pObj || sp) {
      palCandidates.push({ t, palette: pObj || opts.palette || {}, semanticPairs: sp });
    }
  }
  if (!palCandidates.length && opts.semanticPairs) {
    palCandidates.push({ t: null, palette: {}, semanticPairs: opts.semanticPairs });
  }
  for (const cand of palCandidates) {
    const res = checkPaletteCollision(cand.palette, cand.semanticPairs, { minDeltaE: lim.paletteMinDeltaE });
    for (const col of res.collisions) {
      paletteCollisionCount += 1;
      const key = `${col.pair}:${col.hexA}:${col.hexB}`;
      if (seenPalCollisions.has(key)) continue;
      seenPalCollisions.add(key);
      const at = cand.t == null ? null : fmtT(cand.t);
      addFail(
        fails,
        'paletteCollision',
        at,
        `paletteCollision${at == null ? '' : ` at t=${at}`}: contrasting pair ${col.pair} (${col.hexA} vs ${col.hexB}) has CIEDE2000 ΔE00=${col.deltaE} (< ${res.minDeltaE})`,
        `separate contrasting colors ${col.pair} so CIEDE2000 ΔE00 >= ${res.minDeltaE}`,
      );
    }
  }

  // 16. P2 lightFilter (#crayon-c1-0/-sm and valid S2 #ink-s2-blur-* on dimmed Rose items allowlist; other blur/drop-shadow/unknown filters fail)
  let lightFilterFailCount = 0;
  const seenDisallowedFilters = new Set();
  const filterChecks = [];
  if (Array.isArray(opts.filters)) {
    filterChecks.push({
      t: null,
      filters: opts.filters,
      blurFilters: opts.blurFilters || null,
      dark: Boolean(opts.dark ?? opts.palette?.dark),
      roseFocusSpec: opts.roseFocusSpec || null,
    });
  }
  for (const { t, probe } of norm) {
    if (!Array.isArray(probe.filters)) continue;
    filterChecks.push({
      t,
      filters: probe.filters,
      blurFilters: probe.blurFilters || null,
      dark: Boolean(opts.dark ?? probe.palette?.dark ?? opts.palette?.dark),
      roseFocusSpec: probe.roseFocusSpec || opts.roseFocusSpec || null,
    });
  }
  for (const fc of filterChecks) {
    const res = checkLightPaletteFilters(fc.filters, { dark: fc.dark, blurFilters: fc.blurFilters, roseFocusSpec: fc.roseFocusSpec });
    for (const bad of res.disallowed) {
      lightFilterFailCount += 1;
      const desc = typeof bad === 'string' ? bad : (bad.value || bad.id || bad.kind || 'filter');
      if (seenDisallowedFilters.has(desc)) continue;
      seenDisallowedFilters.add(desc);
      const at = fc.t == null ? null : fmtT(fc.t);
      addFail(
        fails,
        'lightFilter',
        at,
        `lightFilter${at == null ? '' : ` at t=${at}`}: disallowed light-palette filter ${JSON.stringify(singleLine(desc))} (only #crayon-c1-0/-sm and dimmed Rose #ink-s2-blur-* allowed)`,
        'remove disallowed blur/drop-shadow/unknown filters on light palettes; only #crayon-c1-0/-sm wax tooth and dimmed Rose #ink-s2-blur-* are allowed',
      );
    }
  }

  // 17. P2 antiCollage (detect >= 3 simultaneous boxed cards/sub-figures; 1 solo hero or 2 split panels pass)
  let maxActivePanels = 0;
  let antiCollageCount = 0;
  let firstCollage = null;
  for (const { t, probe } of norm) {
    const panels = probe.activePanelCount != null
      ? Number(probe.activePanelCount)
      : (Array.isArray(probe.boxedCards) ? probe.boxedCards.length : 0);
    if (!Number.isFinite(panels)) continue;
    if (panels > maxActivePanels) maxActivePanels = panels;
    if (panels > lim.maxActivePanels) {
      antiCollageCount += 1;
      if (!firstCollage) firstCollage = { t, panels };
    }
  }
  if (firstCollage) {
    const enforceAntiCollage = opts.enforceAntiCollage !== false;
    const reportFn = enforceAntiCollage ? addFail : addWarn;
    reportFn(
      enforceAntiCollage ? fails : warns,
      'antiCollage',
      fmtT(firstCollage.t),
      `antiCollage at t=${fmtT(firstCollage.t)}: ${firstCollage.panels} simultaneous boxed panels (> ${lim.maxActivePanels}) create a multi-card collage`,
      'sequence figures across beats with retire/replace transitions instead of showing >= 3 boxed cards at once',
    );
  }

  // 18. Taste Lock §4 wireframeTextBox (thin-bordered rounded/rect text boxes with zero interior visual graphics)
  let maxWireframeTextBox = 0;
  let firstWireframe = null;
  for (const { t, probe } of norm) {
    const wf = probe.wireframeTextBoxes;
    const count = Array.isArray(wf) ? wf.length : (wf != null ? (Number(wf) || 0) : 0);
    if (count > maxWireframeTextBox) maxWireframeTextBox = count;
    if (count > 0 && !firstWireframe) {
      const box = Array.isArray(wf) && wf[0] ? wf[0] : probe.inkBox;
      firstWireframe = { t, count, box };
    }
  }
  if (firstWireframe) {
    addFail(
      fails,
      'wireframeTextBox',
      fmtT(firstWireframe.t),
      `wireframeTextBox at t=${fmtT(firstWireframe.t)}: ${firstWireframe.count} thin-bordered wireframe text box(es) detected (e.g. ${fmtBox(firstWireframe.box)})`,
      'replace thin-bordered rounded text box with bare 1B+C1-0 math/text, L3 S.tag (no capsule), an invisible S.plotBox region around a drawn plot, or a drawn geometric visual',
    );
  }

  // 19. focusNoContainer & focusBlurOnlyDimmed (scale <= 1.0, zero pill/box behind focused text; S2 ROSE_FOCUS.blurPx only on dimmed Rose siblings)
  let focusContainerCount = 0;
  let focusBlurCount = 0;
  const seenFocusContainer = new Set();
  const seenFocusBlur = new Set();
  for (const { t, probe } of norm) {
    const fr = checkFocusRules(probe, { focusMaxScale: lim.focusMaxScale, dark: Boolean(probe?.palette?.dark) });
    const s2BlurPx = expectedS2BlurPx(probe);
    for (const fc of fr.containers) {
      focusContainerCount += 1;
      const desc = singleLine(fc.what || fc.str || fc.kind || 'focus container');
      if (seenFocusContainer.has(desc)) continue;
      seenFocusContainer.add(desc);
      addFail(
        fails,
        'focusNoContainer',
        fmtT(t),
        `focusNoContainer at t=${fmtT(t)}: focused text has container ${JSON.stringify(desc)}`,
        'use Rose 4-pen duotone (0.85->1.00) or Night N1 quiet halo + wax band <= 0.8*H at scale 1.0, never a pill or stroked box',
      );
    }
    for (const sv of fr.scaleViolations) {
      focusContainerCount += 1;
      const desc = `scale:${sv.str || sv.kind}:${sv.scale}`;
      if (seenFocusContainer.has(desc)) continue;
      seenFocusContainer.add(desc);
      addFail(
        fails,
        'focusNoContainer',
        fmtT(t),
        `focusNoContainer at t=${fmtT(t)}: focused ${sv.kind || 'item'} ${JSON.stringify(sv.str || '')} scaled to ${sv.scale}x (> ${sv.maxScale}x)`,
        `cap focus scale at <= ${sv.maxScale}x`,
      );
    }
    if (lim.focusBlurOnlyDimmed !== false) {
      for (const fb of fr.blurs) {
        focusBlurCount += 1;
        const desc = singleLine(fb.value || fb.kind || 'blur');
        const why = fb.reason ? ` (${fb.reason})` : '';
        const key = `${desc}${why}`;
        if (seenFocusBlur.has(key)) continue;
        seenFocusBlur.add(key);
        addFail(
          fails,
          'focusBlurOnlyDimmed',
          fmtT(t),
          `focusBlurOnlyDimmed at t=${fmtT(t)}: filter ${JSON.stringify(desc)}${why}`,
          `allow fixed stdDeviation=${s2BlurPx} #ink-s2-blur-* arithmetic blur only on dimmed Rose siblings; never blur focused items, structure, unlit equation symbols, or Night elements`,
        );
      }
    }
  }

  // 20. V6 F4-C waxBandHeight (<= 0.8*H above baseline; full-height >= 0.9*H also fails boxedText/wireframeTextBox)
  let waxBandHeightFailCount = 0;
  const seenWaxBandFail = new Set();
  for (const { t, probe } of norm) {
    if (!Array.isArray(probe.waxBands) || !probe.waxBands.length) continue;
    const wbRes = checkWaxBandHeight(probe.waxBands, { waxBandMaxFrac: lim.waxBandMaxFrac });
    for (const v of wbRes.violations) {
      waxBandHeightFailCount += 1;
      const key = `${v.str || ''}:${v.heightFrac}`;
      if (!seenWaxBandFail.has(key)) {
        seenWaxBandFail.add(key);
        addFail(
          fails,
          'waxBandHeight',
          fmtT(t),
          `waxBandHeight at t=${fmtT(t)}: wax band behind ${JSON.stringify(v.str || 'text')} covers ${(v.heightFrac * 100).toFixed(0)}% of digit height (> ${Math.round(v.maxFrac * 100)}% cap)`,
          `cap ragged wax band height to <= ${Math.round(v.maxFrac * 100)}% of H above baseline (F4-C default 0.72*H)`,
        );
      }
    }
    if (wbRes.fullHeightBoxes.length > 0) {
      const fh = wbRes.fullHeightBoxes[0];
      maxBoxedText = Math.max(maxBoxedText, wbRes.fullHeightBoxes.length);
      maxWireframeTextBox = Math.max(maxWireframeTextBox, wbRes.fullHeightBoxes.length);
      if (!firstBoxedFail) {
        firstBoxedFail = { t, count: wbRes.fullHeightBoxes.length, desc: JSON.stringify(fh.str || 'full-height wax band'), box: fh.box || probe.inkBox };
        addFail(
          fails,
          'boxedText',
          fmtT(t),
          `boxedText at t=${fmtT(t)}: full-height wax fill (${(fh.heightFrac * 100).toFixed(0)}%*H) behind ${JSON.stringify(fh.str || 'text')} reads as a box`,
          'keep wax band partial-height (<= 0.8*H above baseline, F4-C default 0.72*H)',
        );
      }
      if (!firstWireframe) {
        firstWireframe = { t, count: wbRes.fullHeightBoxes.length, box: fh.box || probe.inkBox };
        addFail(
          fails,
          'wireframeTextBox',
          fmtT(t),
          `wireframeTextBox at t=${fmtT(t)}: full-height wax fill (${(fh.heightFrac * 100).toFixed(0)}%*H) behind text counts as a text box`,
          'keep wax band partial-height (<= 0.8*H above baseline, F4-C default 0.72*H)',
        );
      }
    }
  }

  // 21. V6 L3 labelContainer (capsule S.tag retirement gate: zero filled/stroked shape enclosing label text)
  let labelContainerCount = 0;
  const seenLabelContainer = new Set();
  for (const { t, probe } of norm) {
    const lcRes = checkLabelContainers(probe);
    for (const lc of lcRes.violations) {
      labelContainerCount += 1;
      const key = `${lc.str || ''}:${fmtBox(lc.box)}`;
      if (seenLabelContainer.has(key)) continue;
      seenLabelContainer.add(key);
      addFail(
        fails,
        'labelContainer',
        fmtT(t),
        `labelContainer at t=${fmtT(t)}: label ${JSON.stringify(singleLine(lc.str || 'label'))} ${fmtBox(lc.box)} is enclosed in a capsule/container (${lc.kind || 'shape'})`,
        'use L3 open editorial label: bare #crayon-c1-0 type in its hue + optional partial 4B underline or leader, 28 px clear zone, zero box/capsule',
      );
    }
  }

  // 22. V6 v3 S1 greekFallback / greekOutsideKatex (zero raw Greek Unicode or combining macron outside KaTeX islands)
  let greekFallbackCount = 0;
  const seenGreekOutside = new Set();
  for (const { t, probe } of norm) {
    const gkRes = checkGreekFallback(probe);
    for (const g of gkRes.violations) {
      greekFallbackCount += 1;
      const key = `${g.kind || ''}:${g.str || ''}`;
      if (seenGreekOutside.has(key)) continue;
      seenGreekOutside.add(key);
      addFail(
        fails,
        'greekFallback',
        fmtT(t),
        `greekFallback at t=${fmtT(t)}: raw Greek/macron symbol in ${g.kind || 'text'} ${JSON.stringify(singleLine(g.str || ''))} rendered outside KaTeX`,
        'route Greek/math symbols through S.label/S.tag/S.text bold math-italic KaTeX islands (KaTeX_Math-BoldItalic, k=1.12) or S.math',
      );
    }
  }

  // 22b. Sprint 6 D1 rawLatexInText (zero unrendered TeX commands/brace-scripts or .katex-error nodes)
  let rawLatexInTextCount = 0;
  if (lim.rawLatexInText !== false) {
    const seenRawLatex = new Set();
    for (const { t, probe } of norm) {
      const rlRes = findRawLatexInText(probe);
      for (const rl of rlRes.violations) {
        rawLatexInTextCount += 1;
        const key = `${rl.kind || ''}:${rl.reason || ''}:${rl.str || ''}`;
        if (seenRawLatex.has(key)) continue;
        seenRawLatex.add(key);
        addFail(
          fails,
          'rawLatexInText',
          fmtT(t),
          `rawLatexInText at t=${fmtT(t)}: unrendered LaTeX (${rl.reason || 'raw-latex-text'}) in ${rl.kind || 'text'} ${JSON.stringify(singleLine(rl.str || ''))}`,
          'route LaTeX tokens through S.math or S.label KaTeX islands (never literal backslash TeX in SVG text)',
        );
      }
    }
  }

  // 23. V6 F4-C nightBandContrast (contrast check when a Night wax band sits under digits, esp. same-family hue)
  let nightBandContrastFailCount = 0;
  const seenNightBandFail = new Set();
  for (const { t, probe } of norm) {
    if (!Array.isArray(probe.waxBands) || !probe.waxBands.length) continue;
    const palRef = probe.palette || opts.palette || {};
    const nbRes = checkNightBandContrast(probe.waxBands, palRef, { nightBandMinContrast: lim.nightBandMinContrast });
    for (const v of nbRes.violations) {
      nightBandContrastFailCount += 1;
      const key = `${v.fgHex}:${v.bandHex}:${v.bandOp}`;
      if (seenNightBandFail.has(key)) continue;
      seenNightBandFail.add(key);
      addFail(
        fails,
        'nightBandContrast',
        fmtT(t),
        `nightBandContrast at t=${fmtT(t)}: Night band (${v.bandHex} op=${v.bandOp}) under ${v.sameFamily ? 'same-family ' : ''}digits (${v.fgHex}) has contrast ${v.contrast}:1 (< ${v.minContrast}:1)`,
        'lower Night wax band group opacity to <= 0.50 (default F4-C Night violet op=0.50) so digit/band contrast >= 3.0:1',
      );
    }
  }

  // 24. V6 v3 textBackdrop ("Nothing behind text": hero wax band <= 0.8*H and thin accent bar <= 30 px exempt)
  let textBackdropCount = 0;
  const seenTextBackdrop = new Set();
  for (const { t, probe } of norm) {
    const tbRes = checkTextBackdrop(probe, { waxBandMaxFrac: lim.waxBandMaxFrac });
    for (const v of tbRes.violations) {
      textBackdropCount += 1;
      const key = `${v.kind || ''}:${v.str || ''}:${fmtBox(v.box)}`;
      if (seenTextBackdrop.has(key)) continue;
      seenTextBackdrop.add(key);
      addFail(
        fails,
        'textBackdrop',
        fmtT(t),
        `textBackdrop at t=${fmtT(t)}: ${v.kind || 'backdrop'} behind ${JSON.stringify(singleLine(v.str || 'text'))} ${fmtBox(v.box)} violates the "nothing behind text" rule`,
        'remove fills, patches, pills, and tape strips behind text/numbers/equations; only F4-C hero wax bands (<= 0.8*H) and thin accent bars (h <= 30 px) are allowed',
      );
    }
  }

  // 25. V6 v3 nightFillStrength (large non-wash Night crayon fills <= 0.55x Rose strength & <= 0.78 opacity)
  let nightFillStrengthCount = 0;
  const seenNightFill = new Set();
  for (const { t, probe } of norm) {
    const nfRes = checkNightFillStrength(probe, {
      nightFillMaxScale: lim.nightFillMaxScale,
      nightFillMaxOp: lim.nightFillMaxOp,
    });
    for (const v of nfRes.violations) {
      nightFillStrengthCount += 1;
      const key = `${v.c}:${fmtBox(v.box)}:${v.fillStrengthScale}:${v.groupOp}`;
      if (seenNightFill.has(key)) continue;
      seenNightFill.add(key);
      addFail(
        fails,
        'nightFillStrength',
        fmtT(t),
        `nightFillStrength at t=${fmtT(t)}: large non-wash Night crayon fill (${v.c}, ${fmtBox(v.box)}) exceeds Night dimming rule (scale=${v.fillStrengthScale}x > ${v.maxScale}x or op=${v.groupOp} > ${v.maxOp})`,
        'let engine/riso.js crayonDark apply 0.5x Rose fill strength at ~0.72 opacity (card plate shadows ~0.43) without bypassing via rawA/noNightDim',
      );
    }
  }

  // 26. Sprint 4 W2 attentionChoreography (clause-synced spotlight + dim on multi-clause formula/compound video beats)
  let attentionFailCount = 0;
  if (lim.attentionChoreography !== false) {
    const acRes = checkAttentionChoreography(norm, opts);
    attentionFailCount = acRes.count;
    if (acRes.count > lim.attentionChoreography) {
      for (const v of acRes.violations) {
        addFail(
          fails,
          'attentionChoreography',
          fmtT(v.t),
          v.spotlightWithoutDim
            ? `attentionChoreography on beat ${JSON.stringify(v.beatId)} at t=${fmtT(v.t)}: ${v.clauses} clauses focused only whole container (${v.contentItems} content items, 0 dimmed)`
            : `attentionChoreography on beat ${JSON.stringify(v.beatId)} at t=${fmtT(v.t)}: flat ${v.clauses}-clause beat (${v.contentItems} content items, ${v.parts} parts) has no clause-synced focus+dim`,
          'use scoped targets/tags in subCues (focus: [\'eq:num\', \'@tp\'] or spotlight: ...), \\focus{key}{expr} inside S.math, and ...ctx.spot(\'key\') on visual twins so inactive items dim automatically',
        );
      }
    }
    for (const w of acRes.warnings) {
      addWarn(
        warns,
        'attentionChoreography',
        fmtT(w.t),
        `attentionChoreography on beat ${JSON.stringify(w.beatId)} at t=${fmtT(w.t)}: ${w.clauses}-clause beat stayed on one focus (${w.sig}) without shifting or zooming`,
        'advance focus/spotlight targets or zoom across spoken clauses so viewer attention moves with narration',
      );
    }
  }

  // 27. Sprint 4 W3 canvasUtilization (unused space & empty outer bands)
  const cuRes = checkCanvasUtilization(norm, { ...opts, comp, lim });
  const enforceUtil = opts.enforceCanvasUtilization ?? opts.enforceGraphicFill ?? true;
  if (cuRes.violations.length > 0) {
    for (const v of cuRes.violations.slice(0, 3)) {
      const reportFn = enforceUtil ? addFail : addWarn;
      const beatDesc = v.beatId ? `on beat ${JSON.stringify(v.beatId)} ` : '';
      reportFn(
        enforceUtil ? fails : warns,
        'canvasUtilization',
        fmtT(v.t),
        `canvasUtilization ${beatDesc}at t=${fmtT(v.t)}: ${v.reason}`,
        v.fix,
      );
    }
  } else if (cuRes.warnings.length > 0) {
    const w = cuRes.warnings[0];
    const beatDesc = w.beatId ? `on beat ${JSON.stringify(w.beatId)} ` : '';
    addWarn(warns, 'canvasUtilization', fmtT(w.t), `canvasUtilization ${beatDesc}at t=${fmtT(w.t)}: ${w.reason}`, w.fix);
  }

  // 28. Sprint 4 W3 textScaleToSpace (small labels/math in open whitespace)
  const tsRes = checkTextScaleToSpace(norm, { ...opts, comp, lim });
  const enforceTextScale = opts.enforceTextScale ?? opts.enforceGraphicFill ?? true;
  for (const v of tsRes.violations.slice(0, 4)) {
    const reportFn = enforceTextScale ? addFail : addWarn;
    const beatDesc = v.beatId ? `on beat ${JSON.stringify(v.beatId)} ` : '';
    reportFn(
      enforceTextScale ? fails : warns,
      'textScaleToSpace',
      fmtT(v.t),
      `textScaleToSpace ${beatDesc}at t=${fmtT(v.t)}: ${v.kind} ${v.label} is ${v.size} px (< ${v.minSize} px) inside open space (${v.clearDesc})`,
      `increase ${v.kind} size from ${v.size} px to >= ${v.recommendedSize} px and expand layout into unused region`,
    );
  }
  for (const w of tsRes.warnings.slice(0, 4)) {
    const beatDesc = w.beatId ? `on beat ${JSON.stringify(w.beatId)} ` : '';
    addWarn(
      warns,
      'textScaleToSpace',
      fmtT(w.t),
      `textScaleToSpace ${beatDesc}at t=${fmtT(w.t)}: ${w.kind} ${w.label} is ${w.size} px (< ${w.targetSize} px) in wide open space (${w.clearDesc})`,
      `increase ${w.kind} size from ${w.size} px to >= ${w.recommendedSize} px`,
    );
  }

  // 29. Sprint 4 W3 restingContrast (composited fg vs paper WCAG contrast for visible resting labels/math)
  let restingContrastCount = 0;
  if (opts.enforceRestingContrast !== false) {
    const rcRes = checkRestingContrast(norm, { ...opts, lim });
    restingContrastCount = rcRes.violations.length;
    for (const v of rcRes.violations) {
      const beatDesc = v.beatId ? `on beat ${JSON.stringify(v.beatId)} ` : '';
      addFail(
        fails,
        'restingContrast',
        fmtT(v.t),
        `restingContrast ${beatDesc}at t=${fmtT(v.t)}: resting ${v.name} (${v.c} @ a=${v.effA}, ${v.size} px) has ${v.contrast}:1 contrast on ${v.paperHex} (< ${v.required}:1)`,
        `raise opacity to 1.0 or use a higher-contrast token (ink/mathInk/c2/c3) so resting contrast >= ${v.required}:1`,
      );
    }
  }

  // 30. Sprint 4 W6 motionLiveness (0 visual change across 25%/50%/75% of >= 2.0 s narrated beat speech)
  const mlRes = checkMotionLiveness(norm, { ...opts, comp, lim });
  for (const v of mlRes.violations) {
    addFail(
      fails,
      'motionLiveness',
      fmtT(v.t),
      `motionLiveness on beat ${JSON.stringify(v.beatId)} (${v.speechWindow[0]}..${v.speechWindow[1]} s, ${v.activeSpeechDur} s speech): 0 visual change across ${v.sampleCount} mid-speech probes`,
      'animate elements progressively across speech with pState.prog / ctx.speechP, Ink.motion primitives, or clause subCues',
    );
  }

  // 31-42. Sprint 5 W1/W2/W3 (Rose 4 pens only, no breathe, no jump, no dip, spot one place, Night N1, R3 Margin bracket, T2-9 multiLitFrame)
  let rosePensOnlyCount = 0;
  if (lim.rosePensOnly !== false) {
    const rpo = checkRosePensOnly(norm, { palette: opts.palette });
    rosePensOnlyCount = rpo.violations.length;
    for (const v of rpo.violations) {
      addFail(
        fails,
        'rosePensOnly',
        fmtT(v.t),
        `rosePensOnly at t=${fmtT(v.t)}: item ${v.name} ${v.field} ${v.hex} is outside the 4 locked Rose pens (or mixes toward paper)`,
        'use only the 4 locked Rose duotone pens (P1 #6A4BA8/#2B1A4F, P2 #FF5FA2/#6B0F2E, P3 #C9A0FF/#3D1E7A, P4 #D9C2FF/#C2187E), mute #7B6E88, or paper mixes',
      );
    }
  }
  let eqAccentTableCount = 0;
  if (lim.eqAccentTable !== false) {
    const eqSources = [null];
    for (const cand of palCandidates) {
      if (cand?.palette && typeof cand.palette === 'object' && cand.palette.eqAccents) {
        eqSources.push(cand.palette);
      }
    }
    const seenEqViol = new Set();
    for (const src of eqSources) {
      const eqRes = checkEqAccentTable(src, opts);
      for (const v of eqRes.violations) {
        const key = `${v.palette}:${v.token}:${v.hex}`;
        if (seenEqViol.has(key)) continue;
        seenEqViol.add(key);
        eqAccentTableCount += 1;
        addFail(
          fails,
          'eqAccentTable',
          null,
          `eqAccentTable (${v.palette}.${v.token}=${v.hex}): ${v.reasons.join('; ')}`,
          'use palette-valid eqAccent hexes with >= 3.0:1 contrast on paper and >= 2.0:1 against mathInk',
        );
      }
    }
  }
  let noBreatheCount = 0;
  if (lim.noBreathe !== false) {
    const nb = checkNoBreathe(norm, opts);
    noBreatheCount = nb.violations.length;
    for (const v of nb.violations) {
      addFail(
        fails,
        'noBreathe',
        fmtT(v.t),
        `noBreathe at t=${fmtT(v.t)}: ${v.count} breathing node(s) detected on ${v.dark ? 'Night' : 'Rose'}`,
        'remove focus breathing / data-ink-breathe from Rose and Night; use steady R3 Slow smootherstep envelopes',
      );
    }
  }
  const focusSeries = Array.isArray(opts.focusSamples) && opts.focusSamples.length >= 2 ? opts.focusSamples : norm;
  let focusNoJumpCount = 0;
  if (lim.focusNoJump !== false) {
    const fnj = checkFocusNoJump(focusSeries, { lim, focusNoJumpMaxDelta: opts.focusNoJumpMaxDelta });
    focusNoJumpCount = fnj.violations.length;
    for (const v of fnj.violations) {
      addFail(
        fails,
        'focusNoJump',
        fmtT(v.t),
        `focusNoJump at t=${fmtT(v.t)}: focus weight "${v.key}" jumped by ${v.delta} (${v.prevW} -> ${v.curW} in ${v.dt} s, > ${v.maxDelta})`,
        `seed envelope v0 from on-screen value and use R3 Slow smootherstep (1.8/2.4/1.4 s) so 25 fps delta <= ${v.maxDelta}`,
      );
    }
  }
  let focusNoDipCount = 0;
  if (lim.focusNoDip !== false) {
    const fnd = checkFocusNoDip(focusSeries, opts);
    focusNoDipCount = fnd.violations.length;
    for (const v of fnd.violations) {
      addFail(
        fails,
        'focusNoDip',
        fmtT(v.t),
        `focusNoDip at t=${fmtT(v.t)}: dimmed sibling floor rose from ${v.prevDim} to ${v.curDim} (+${v.rise}) during spotlight hand-off`,
        'keep dimmed siblings at the dim floor throughout hand-offs without dipping back up',
      );
    }
  }
  let spotOnePlaceCount = 0;
  if (lim.spotOnePlace !== false) {
    const sop = checkSpotOnePlace(norm, opts);
    spotOnePlaceCount = sop.violations.length;
    for (const v of sop.violations) {
      addFail(
        fails,
        'spotOnePlace',
        fmtT(v.t),
        `spotOnePlace at t=${fmtT(v.t)}: spot key ${JSON.stringify(v.key)} lights ${v.clusterCount} disjoint clusters (maxGap=${v.maxGapPx} px)`,
        `split spot key ${JSON.stringify(v.key)} into separate keys (one key = one place on the plate) and list targets in speech order`,
      );
    }
  }
  let nightNoShimmerCount = 0;
  if (lim.nightNoShimmer !== false) {
    const nns = checkNightNoShimmer(norm, { palette: opts.palette, dark: opts.dark });
    nightNoShimmerCount = nns.violations.length;
    for (const v of nns.violations) {
      addFail(
        fails,
        'nightNoShimmer',
        fmtT(v.t),
        `nightNoShimmer at t=${fmtT(v.t)}: ${v.count} Night shimmer/underline element(s) detected`,
        'use N1 Quiet Halo (single-layer G4 own-hue halo + own-hue core) with zero shimmer or focus underline',
      );
    }
  }
  let nightNoBreatheCount = 0;
  if (lim.nightNoBreathe !== false) {
    const nnb = checkNightNoBreathe(norm, { palette: opts.palette, dark: opts.dark });
    nightNoBreatheCount = nnb.violations.length;
    for (const v of nnb.violations) {
      addFail(
        fails,
        'nightNoBreathe',
        fmtT(v.t),
        `nightNoBreathe at t=${fmtT(v.t)}: ${v.reason}`,
        'keep Night glow opacity strictly equal to live with zero time-varying breathing',
      );
    }
  }
  let noCrossOrStrikeCount = 0;
  if (lim.noCrossOrStrike !== false) {
    const ncs = checkNoCrossOrStrike(norm, { rawSrc: opts.rawSrc });
    noCrossOrStrikeCount = ncs.violations.length;
    for (const v of ncs.violations) {
      addFail(
        fails,
        'noCrossOrStrike',
        v.t == null ? null : fmtT(v.t),
        `noCrossOrStrike${v.t == null ? '' : ` at t=${fmtT(v.t)}`}: ${v.what}`,
        'replace X crosses and strikethroughs with rejected: 1 (+ optional rejectNote) for the R3 Margin bracket',
      );
    }
  }
  let rejectBracketClearCount = 0;
  if (lim.rejectBracketClear !== false) {
    const rbc = checkRejectBracketClear(norm, { lim, rejectClearZone: opts.rejectClearZone });
    rejectBracketClearCount = rbc.violations.length;
    for (const v of rbc.violations) {
      addFail(
        fails,
        'rejectBracketClear',
        fmtT(v.t),
        `rejectBracketClear at t=${fmtT(v.t)}: ${v.id} ${v.part} ${v.why}`,
        'give the rejected item left margin inside [68,68,1852,1012] or let rejectNote fall back below/right with >= 28 px clearance',
      );
    }
  }
  let rejectOveruseCount = 0;
  const rou = checkRejectOveruse(norm, { lim, rejectOveruseMax: opts.rejectOveruseMax });
  rejectOveruseCount = rou.count;
  for (const w of rou.warnings) {
    const sceneDesc = w.sceneId ? `in scene ${JSON.stringify(w.sceneId)} ` : '';
    const beatDesc = w.beatId ? `on beat ${JSON.stringify(w.beatId)} ` : '';
    const msg = w.scope === 'scene'
      ? `rejectOveruse ${sceneDesc}${beatDesc}at t=${fmtT(w.t)}: ${w.count} distinct rejected items (> ${w.maxRejected}) across scene`
      : `rejectOveruse ${sceneDesc}${beatDesc}at t=${fmtT(w.t)}: ${w.count} rejected items (> ${w.maxRejected}) on screen`;
    addWarn(
      warns,
      'rejectOveruse',
      fmtT(w.t),
      msg,
      'limit each scene to at most 1 rejected item',
    );
  }
  let noContainerGlowCount = 0;
  if (lim.noContainerGlow !== false) {
    const ncg = checkNoContainerGlow(norm, { lim, palette: opts.palette });
    noContainerGlowCount = ncg.violations.length;
    for (const v of ncg.violations) {
      addFail(
        fails,
        'noContainerGlow',
        fmtT(v.t),
        `noContainerGlow at t=${fmtT(v.t)}: Night glow ${v.kind} (${v.shape || 'shape'}, area=${v.area} px^2, enclosed=${v.enclosedItems}) acts as a container ring`,
        'glow only individual strokes/paths via explicit glowD/glowPts with area <= 0.08 * stageArea, never rounded-rect pState.box containers',
      );
    }
  }
  let multiLitFrameCount = 0;
  if (lim.multiLitFrame !== false) {
    const mlf = checkMultiLitFrame(norm, opts);
    multiLitFrameCount = mlf.count;
    for (const w of mlf.warnings) {
      const beatDesc = w.beatId ? `on beat ${JSON.stringify(w.beatId)}` : 'in frame';
      const clDesc = w.clauseIdx != null ? ` clause:${w.clauseIdx}` : '';
      addWarn(
        warns,
        'multiLitFrame',
        fmtT(w.t),
        `multiLitFrame ${beatDesc}${clDesc} at t=${fmtT(w.t)}: > 1 undeclared lit group (${w.groups.join(', ')})`,
        'light one item per sentence, declare twins explicitly, or introduce each target alone before comparing together',
      );
    }
  }

  let thinkCardUnfocusedCount = 0;
  if (lim.thinkCardUnfocused !== false) {
    const tcu = checkThinkCardUnfocused(norm, { palette: opts.palette, dark: opts.dark });
    thinkCardUnfocusedCount = tcu.violations.length;
    if (thinkCardUnfocusedCount > lim.thinkCardUnfocused) {
      for (const v of tcu.violations) {
        addFail(
          fails,
          'think-card-unfocused',
          fmtT(v.t),
          `think-card-unfocused at t=${fmtT(v.t)}: background ${v.source} ${v.name} behind peak Q-B card failed exclusive focus (${v.reasons.join('; ')})`,
          v.dark
            ? 'dim all non-card background items to Night focus dim (<= 0.42) behind a peak Q-B card'
            : 'dim all non-card background items to Rose focus dim (<= 0.35) and apply 1.2 px S2 blur behind a peak Q-B card',
        );
      }
    }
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
      graphicFill: graphicFillResult,
      quadrantWaste: quadrantWasteCount,
      ghostChips: ghostChipsCount,
      zOcclusion: zOcclusionCount,
      paletteCollision: paletteCollisionCount,
      lightFilter: lightFilterFailCount,
      antiCollage: antiCollageCount,
      activePanelCount: maxActivePanels,
      wireframeTextBox: maxWireframeTextBox,
      focusNoContainer: focusContainerCount,
      focusBlurOnlyDimmed: focusBlurCount,
      focusNoBlur: focusBlurCount,
      waxBandHeight: waxBandHeightFailCount,
      labelContainer: labelContainerCount,
      greekOutsideKatex: greekFallbackCount,
      greekFallback: greekFallbackCount,
      rawLatexInText: rawLatexInTextCount,
      nightBandContrast: nightBandContrastFailCount,
      textBackdrop: textBackdropCount,
      nightFillStrength: nightFillStrengthCount,
      attentionChoreography: attentionFailCount,
      canvasUtilization: cuRes.violations.length,
      textScaleToSpace: tsRes.violations.length,
      restingContrast: restingContrastCount,
      motionLiveness: mlRes.count,
      rosePensOnly: rosePensOnlyCount,
      eqAccentTable: eqAccentTableCount,
      noBreathe: noBreatheCount,
      focusNoJump: focusNoJumpCount,
      focusNoDip: focusNoDipCount,
      spotOnePlace: spotOnePlaceCount,
      nightNoShimmer: nightNoShimmerCount,
      nightNoBreathe: nightNoBreatheCount,
      noCrossOrStrike: noCrossOrStrikeCount,
      rejectBracketClear: rejectBracketClearCount,
      rejectOveruse: rejectOveruseCount,
      noContainerGlow: noContainerGlowCount,
      multiLitFrame: multiLitFrameCount,
      thinkCardUnfocused: thinkCardUnfocusedCount,
      ...v4Totals,
    },
    fails,
    warns,
  };
}

export const lintSamples = evaluate;

function toCoarseFocusEntry(s) {
  const p = (s && s.probe && typeof s.probe === 'object') ? s.probe : {};
  const a = p.attention && typeof p.attention === 'object' ? p.attention : {};
  const fw = (p.focusWeights && typeof p.focusWeights === 'object')
    ? p.focusWeights
    : (a.focusWeights && typeof a.focusWeights === 'object' ? a.focusWeights : {});
  return {
    t: Number(s.t),
    sceneId: a.sceneId ?? p.sceneId ?? null,
    focusWeights: fw,
    dimOthers: a.dimOthers != null ? Number(a.dimOthers) : 1,
    spotlightActive: Boolean(a.spotlightActive),
    releasing: Boolean(a.releasing),
  };
}

function mergeFocusIntervals(ivs, dur) {
  if (!ivs.length) return [];
  const padded = ivs
    .map(([a, b]) => [Math.max(0, Math.min(dur, Number(a) - 0.04)), Math.max(0, Math.min(dur, Number(b) + 0.04))])
    .filter(([a, b]) => b > a + 1e-4)
    .sort((x, y) => x[0] - y[0]);
  if (!padded.length) return [];
  const out = [padded[0]];
  for (let i = 1; i < padded.length; i++) {
    const prev = out[out.length - 1];
    const cur = padded[i];
    if (cur[0] <= prev[1] + 0.08) prev[1] = Math.max(prev[1], cur[1]);
    else out.push(cur);
  }
  return out;
}

function detectFocusChangeIntervals(list, excludeKeys, checkDimAndSpot) {
  const ivs = [];
  for (let i = 1; i < list.length; i++) {
    const prev = list[i - 1];
    const cur = list[i];
    let changed = false;
    const pw = prev.focusWeights || {};
    const cw = cur.focusWeights || {};
    const keys = new Set([...Object.keys(pw), ...Object.keys(cw)]);
    for (const k of keys) {
      if (excludeKeys && excludeKeys.has(k)) continue;
      const v0 = Number(pw[k] ?? 0);
      const v1 = Number(cw[k] ?? 0);
      if (Number.isFinite(v0) && Number.isFinite(v1) && Math.abs(v1 - v0) > 1e-4) {
        changed = true;
        break;
      }
    }
    if (!changed && checkDimAndSpot) {
      if (Math.abs((cur.dimOthers ?? 1) - (prev.dimOthers ?? 1)) > 1e-4
        || cur.spotlightActive || prev.spotlightActive) {
        changed = true;
      }
    }
    if (changed) ivs.push([prev.t, cur.t]);
  }
  return ivs;
}

/**
 * True for errors that mean the Chrome page / CDP session is gone or wedged (timeout, detach, closed socket),
 * as opposed to a JS error inside the page. Those must propagate: swallowing them turns a dead session into
 * silently missing lint data and the next CDP call fails with a less useful message.
 * @param {unknown} err
 * @returns {boolean}
 */
const FATAL_CDP_ERROR_RE = /CDP timeout|CDP command "[^"]*" timed out|CDP session closed|CDP WebSocket|Chrome connection closed|Target\.detachedFromTarget|Inspector\.detached|WebSocket|Page closed|Session closed|Target closed|Session with given id not found/i;
export function isFatalCdpError(err) {
  if (err == null) return false;
  const msg = typeof err === 'string' ? err : String(err && err.message != null ? err.message : err);
  if (/^Page JS error:/.test(msg)) return false;   // a script error in the page, reported over a live session
  return FATAL_CDP_ERROR_RE.test(msg);
}

function nullUnlessFatal(err) {
  if (isFatalCdpError(err)) throw err;
  return null;
}

/** Timestamps probed per Runtime.evaluate in sampleInPageFocusMicro (each probe can take ~0.3 s on dense frames). */
export const FOCUS_MICRO_CHUNK = 12;
const FOCUS_MICRO_SESSION = '__inkFocusMicroSess';

/**
 * Fine focus-weight samples (0.04 s steps) around the intervals where focus changes, read through the
 * page's own Ink._activeCtrl.probe(t). Same plan as one in-page pass (coarse 0.5 s scan when no intervals
 * are given, 0.5 s refinement of intervals longer than 2.5 s, at most 250 fine steps), but the probes run
 * FOCUS_MICRO_CHUNK at a time in separate Runtime.evaluate calls so no single call nears the CDP timeout.
 * All planning and timestamps stay in the page; only counts cross CDP until the final result.
 * @returns {Promise<Array<{t: number, sceneId: any, focusWeights: object, dimOthers: number, spotlightActive: boolean, releasing: boolean}>|null>}
 */
export async function sampleInPageFocusMicro(page, intervals, dur, excludeKeys = null, checkDimAndSpot = true, opts = {}) {
  const chunk = Math.max(1, Math.min(16, Math.floor(Number(opts.chunk) || FOCUS_MICRO_CHUNK)));
  const payload = JSON.stringify({
    intervals,
    dur,
    excludeKeys: excludeKeys ? [...excludeKeys] : [],
    checkDimAndSpot: Boolean(checkDimAndSpot),
  });
  const sess = `window[${JSON.stringify(FOCUS_MICRO_SESSION)}]`;
  const initExpr = `((cfg) => {
    if (!window.Ink || !Ink._activeCtrl || typeof Ink._activeCtrl.probe !== 'function') return null;
    if (typeof Ink._activeCtrl.pause === 'function') Ink._activeCtrl.pause();
    const ctrl = Ink._activeCtrl;
    const dur = Number(cfg.dur) || 0;
    const excl = new Set(cfg.excludeKeys || []);
    const checkDS = Boolean(cfg.checkDimAndSpot);
    const round4 = (v) => Math.round(v * 10000) / 10000;
    const extract = (p, tt) => {
      const a = (p && p.attention && typeof p.attention === 'object') ? p.attention : {};
      const srcFw = (p && p.focusWeights && typeof p.focusWeights === 'object')
        ? p.focusWeights
        : (a.focusWeights && typeof a.focusWeights === 'object' ? a.focusWeights : {});
      const fw = {};
      for (const k of Object.keys(srcFw)) {
        if (!excl.has(k)) fw[k] = Number(srcFw[k]);
      }
      return {
        t: tt,
        sceneId: a.sceneId != null ? a.sceneId : (p && p.sceneId != null ? p.sceneId : null),
        focusWeights: fw,
        dimOthers: a.dimOthers != null ? Number(a.dimOthers) : 1,
        spotlightActive: Boolean(a.spotlightActive),
        releasing: Boolean(a.releasing),
      };
    };
    const hasDiff = (e0, e1) => {
      const pw = e0.focusWeights || {};
      const cw = e1.focusWeights || {};
      const keys = new Set([...Object.keys(pw), ...Object.keys(cw)]);
      for (const k of keys) {
        if (Math.abs(Number(cw[k] ?? 0) - Number(pw[k] ?? 0)) > 1e-4) return true;
      }
      if (checkDS && (Math.abs((e1.dimOthers ?? 1) - (e0.dimOthers ?? 1)) > 1e-4 || e0.spotlightActive || e1.spotlightActive)) {
        return true;
      }
      return false;
    };
    const S = { plans: {}, pts: {} };
    // Probe plans[key][from, to) in order, appending to pts[key]; returns how many pts[key] now holds.
    S.run = (key, from, to) => {
      const plan = S.plans[key] || [];
      const pts = S.pts[key] || (S.pts[key] = []);
      for (let i = from; i < Math.min(to, plan.length); i++) pts.push(extract(ctrl.probe(plan[i]), plan[i]));
      return pts.length;
    };
    // After the coarse scan (if any): the intervals to refine, and a 0.5 s grid for each one longer than 2.5 s.
    S.planRefine = () => {
      let ivs = Array.isArray(cfg.intervals) ? cfg.intervals : [];
      if (!ivs.length && dur > 0) {
        const pts = S.pts.coarse || [];
        const detected = [];
        for (let i = 1; i < pts.length; i++) {
          if (hasDiff(pts[i - 1], pts[i])) {
            const sa = Math.max(0, pts[i - 1].t - 0.04);
            const sb = Math.min(dur, pts[i].t + 0.04);
            if (detected.length && sa <= detected[detected.length - 1][1] + 0.08) detected[detected.length - 1][1] = Math.max(detected[detected.length - 1][1], sb);
            else detected.push([sa, sb]);
          }
        }
        if (!detected.length) return null;
        ivs = detected;
      }
      S.ivs = ivs.map((pair) => [Number(pair[0]), Number(pair[1])]);
      const keys = [];
      S.ivs.forEach(([a, b], i) => {
        if (b - a <= 2.5) return;
        const grid = [];
        for (let t = a; t < b - 1e-4; t += 0.5) grid.push(round4(t));
        grid.push(round4(b));
        S.plans['r' + i] = grid;
        keys.push(['r' + i, grid.length]);
      });
      return keys;
    };
    // After the refinement probes: merged fine intervals, then the 0.04 s timestamps (deduped, <= 250).
    S.planFine = () => {
      const refineInterval = (a, b, i) => {
        if (b - a <= 2.5) return [[a, b]];
        const pts = S.pts['r' + i] || [];
        const sub = [];
        for (let k = 1; k < pts.length; k++) {
          if (hasDiff(pts[k - 1], pts[k])) {
            const sa = Math.max(a, pts[k - 1].t - 0.04);
            const sb = Math.min(b, pts[k].t + 0.04);
            if (sub.length && sa <= sub[sub.length - 1][1] + 0.08) sub[sub.length - 1][1] = Math.max(sub[sub.length - 1][1], sb);
            else sub.push([sa, sb]);
          }
        }
        return sub.length ? sub : [[a, Math.min(b, a + 2.5)]];
      };
      const fineIvs = [];
      S.ivs.forEach(([a, b], i) => {
        for (const r of refineInterval(a, b, i)) {
          if (fineIvs.length && r[0] <= fineIvs[fineIvs.length - 1][1] + 0.08) {
            fineIvs[fineIvs.length - 1][1] = Math.max(fineIvs[fineIvs.length - 1][1], r[1]);
          } else {
            fineIvs.push([r[0], r[1]]);
          }
        }
      });
      const plan = [];
      const seenT = new Set();
      const MAX_STEPS = 250;
      for (const [a, b] of fineIvs) {
        for (let rawT = a; rawT <= b + 1e-6; rawT += 0.04) {
          if (plan.length >= MAX_STEPS) break;
          const tt = rawT >= b - 1e-6 ? round4(Math.min(dur, b)) : round4(Math.min(dur, rawT));
          const keyT = Math.round(tt * 10000);
          if (seenT.has(keyT)) {
            if (rawT >= b - 1e-6) break;
            continue;
          }
          seenT.add(keyT);
          plan.push(tt);
          if (rawT >= b - 1e-6) break;
        }
        if (plan.length >= MAX_STEPS) break;
      }
      S.plans.fine = plan;
      return plan.length;
    };
    window[${JSON.stringify(FOCUS_MICRO_SESSION)}] = S;
    let coarse = 0;
    if (!(Array.isArray(cfg.intervals) && cfg.intervals.length) && dur > 0) {
      const scanEnd = Math.min(dur, 20);
      const grid = [];
      for (let t = 0; t < scanEnd - 1e-4; t += 0.5) grid.push(round4(t));
      if (!grid.length || Math.abs(grid[grid.length - 1] - scanEnd) > 1e-4) grid.push(round4(scanEnd));
      S.plans.coarse = grid;
      coarse = grid.length;
    }
    return { coarse };
  })(${payload})`;
  const evalOrNull = (expr) => page.eval(expr).then((v) => ({ v }), (err) => (nullUnlessFatal(err), null));
  const runPlan = async (key, n) => {
    for (let from = 0; from < n; from += chunk) {
      const r = await evalOrNull(`${sess}.run(${JSON.stringify(key)}, ${from}, ${from + chunk})`);
      if (!r) return false;
    }
    return true;
  };
  let res = null;
  let open = false;   // the page holds a session object to drop if we stop early
  let threw = false;
  try {
    const init = await evalOrNull(initExpr);
    if (!init || !init.v || typeof init.v !== 'object' || !Number.isFinite(init.v.coarse)) return null;
    open = true;
    if (init.v.coarse > 0 && !(await runPlan('coarse', init.v.coarse))) return null;
    const refine = await evalOrNull(`${sess}.planRefine()`);
    if (!refine || !Array.isArray(refine.v)) return null;
    for (const [key, n] of refine.v) {
      if (!(await runPlan(key, n))) return null;
    }
    const fine = await evalOrNull(`${sess}.planFine()`);
    if (!fine || typeof fine.v !== 'number') return null;
    if (!(await runPlan('fine', fine.v))) return null;
    const out = await evalOrNull(`(() => { const S = ${sess}; delete ${sess}; return S.pts.fine || []; })()`);
    if (out) open = false;
    res = out ? out.v : null;
  } catch (err) {
    threw = true;   // fatal CDP error: the session is gone, so no cleanup call either
    throw err;
  } finally {
    if (open && !threw) {
      // Best-effort cleanup after a non-fatal stop; a fatal error here is rethrown (nothing else threw).
      await page.eval(`(() => { try { delete ${sess}; } catch {} return true; })()`).catch(nullUnlessFatal);
    }
  }
  if (!Array.isArray(res) || !res.length) return null;
  if (!res.every((r) => r && typeof r.t === 'number' && Number.isFinite(r.t) && r.focusWeights && typeof r.focusWeights === 'object')) {
    return null;
  }
  return res;
}

async function collectFocusTimelineSamples(page, samples, dur) {
  const coarseFocus = samples
    .filter((s) => s && s.kind !== 'speech-liveness' && s.probe && typeof s.probe === 'object')
    .sort((a, b) => a.t - b.t)
    .map(toCoarseFocusEntry);

  const rawTl = await page.eval('(() => (window.__ink && typeof window.__ink.evalFocusTimeline === "function") ? window.__ink.evalFocusTimeline(0.04) : null)()').catch(nullUnlessFatal);
  const hasValidTl = Array.isArray(rawTl)
    && rawTl.length >= 2
    && rawTl.every((r) => r && typeof r.t === 'number' && Number.isFinite(r.t) && r.focusWeights && typeof r.focusWeights === 'object');

  if (hasValidTl) {
    const tlKeys = new Set();
    for (const r of rawTl) {
      for (const k of Object.keys(r.focusWeights)) tlKeys.add(k);
    }
    const untrackedIvs = mergeFocusIntervals(detectFocusChangeIntervals(coarseFocus, tlKeys, false), dur);
    if (!untrackedIvs.length) return rawTl;

    const extraMicro = await sampleInPageFocusMicro(page, untrackedIvs, dur, tlKeys, false);
    if (!extraMicro || !extraMicro.length) return rawTl;

    const merged = rawTl.map((r) => ({ ...r, focusWeights: { ...r.focusWeights } }));
    for (const ms of extraMicro) {
      if (!ms.focusWeights || !Object.keys(ms.focusWeights).length) continue;
      let best = null;
      let bestDist = Infinity;
      for (const e of merged) {
        const d = Math.abs(e.t - ms.t);
        if (d < bestDist) {
          bestDist = d;
          best = e;
        }
      }
      if (best && bestDist <= 0.025) {
        Object.assign(best.focusWeights, ms.focusWeights);
      } else {
        merged.push({
          t: ms.t,
          sceneId: ms.sceneId ?? best?.sceneId ?? null,
          focusWeights: { ...ms.focusWeights },
          dimOthers: best?.dimOthers ?? ms.dimOthers ?? 1,
          spotlightActive: best?.spotlightActive ?? ms.spotlightActive ?? false,
          releasing: best?.releasing ?? ms.releasing ?? false,
        });
      }
    }
    merged.sort((a, b) => a.t - b.t);
    return merged;
  }

  const ivs = mergeFocusIntervals(detectFocusChangeIntervals(coarseFocus, null, true), dur);
  const hasSparseGaps = coarseFocus.length < 2 || coarseFocus.some((c, i) => i > 0 && (c.t - coarseFocus[i - 1].t) > 0.55);
  if (!ivs.length && !hasSparseGaps) return undefined;

  const micro = await sampleInPageFocusMicro(page, ivs, dur, null, true);
  if (!micro || !micro.length) return undefined;

  const merged = micro.slice();
  for (const ce of coarseFocus) {
    if (!merged.some((m) => Math.abs(m.t - ce.t) <= 1e-4)) merged.push(ce);
  }
  merged.sort((a, b) => a.t - b.t);
  return merged;
}

/**
 * Sample an open Inkpress page in Chrome and run all lint checks.
 * Non-destructive and idempotent on live window.LL / Ink._activeCtrl state.
 * @param {object} page
 * @param {{comp?: string, target?: string, limits?: object, minFont?: number, rawSrc?: string, sample?: string}} [opts]
 * @returns {Promise<{pass: boolean, checks: object, fails: Array<{check: string, at: number|null, msg: string, fix: string}>, warns: Array<{check: string, at: number|null, msg: string, fix: string}>}>}
 */
export async function runLint(page, opts = {}) {
  const { lim } = resolveConfig(opts);
  const meta = typeof page.meta === 'function' ? await page.meta() : null;
  const savedT = typeof page.eval === 'function'
    ? await page.eval('(window.Ink && Ink._activeCtrl && typeof Ink._activeCtrl.t === "number") ? Ink._activeCtrl.t : null').catch(nullUnlessFatal)
    : null;
  const isStatic = await page.eval('Boolean(window.__ink && window.__ink.static)');
  const comp = opts.comp || meta?.comp || (isStatic ? 'static' : 'timed');
  const target = opts.target || meta?.target || null;
  const dur = Number(await page.eval('(window.__ink && window.__ink.dur) || 0')) || 0;
  const holds = opts.holds ?? meta?.holds ?? await page.eval('(window.__ink && window.__ink.holds) || (window.Ink && Ink._holds && window.__ink && window.__ink.meta && Ink._holds[window.__ink.meta.id]) || null');
  const keyframes = opts.keyframes ?? meta?.keyframes ?? await page.eval('(window.__ink && window.__ink.keyframes) || (window.Ink && Ink._keyframes && window.__ink && window.__ink.meta && Ink._keyframes[window.__ink.meta.id]) || null');
  const beats = opts.beats ?? meta?.beats ?? await page.eval('(window.__ink && window.__ink.beats) || (window.__inkVideo && window.__inkVideo.timeline && window.__inkVideo.timeline.beats) || (window.Ink && Ink._beats && window.__ink && window.__ink.meta && Ink._beats[window.__ink.meta.id]) || null');
  const motion = opts.motion ?? meta?.motion ?? null;

  const samples = [];
  let focusSamples = opts.focusSamples;
  let domTextCut = opts.domTextCut;
  let sampleThrew = false;
  try {
    if (comp === 'static') {
      const sampleT = (opts.t != null && Number.isFinite(Number(opts.t))) ? Number(opts.t) : 0;
      const probe = await page.probe(sampleT);
      samples.push({ t: probe?.t ?? sampleT, probe });
    } else if (opts.sample === 'keyframes') {
      const kfs = resolveKeyframes(keyframes, dur);
      for (const kf of kfs) {
        const probe = await page.probe(kf.t);
        samples.push({
          t: probe?.t ?? kf.t,
          probe,
          kind: kf.kind,
          beatId: kf.beatId,
          settled: kf.settled,
        });
      }
      if (Array.isArray(beats) && beats.length > 0) {
        const minSpeech = lim.motionLivenessMinSpeechSec;
        for (const bt of beats) {
          if (!bt || bt.isSoloTitle || bt.kind === 'title') continue;
          const ivs = computeActiveSpeechIntervals(bt);
          const activeSpeechDur = ivs.reduce((acc, [a, b]) => acc + (b - a), 0);
          if (!(activeSpeechDur >= minSpeech - 1e-4)) continue;
          const swWin = [Number(bt.voiceStart), Number(bt.voiceEnd)];
          for (const frac of [0.25, 0.50, 0.75]) {
            let rem = activeSpeechDur * frac;
            let tLive = ivs[0][0];
            for (const [a, b] of ivs) {
              const spanLen = b - a;
              if (rem <= spanLen + 1e-6) {
                tLive = Math.min(dur, Math.max(0, Math.round((a + rem) * 1000) / 1000));
                break;
              }
              rem -= spanLen;
            }
            const reuse = samples.find((s) => Math.abs(s.t - tLive) < 0.02);
            const liveMeta = { beatId: bt.id, speechWindow: swWin, activeSpeechDur: Number(activeSpeechDur.toFixed(3)), livenessFrac: frac };
            if (reuse) {
              if (!reuse.speechLiveness) reuse.speechLiveness = liveMeta;
            } else {
              const probe = await page.probe(tLive);
              samples.push({
                t: probe?.t ?? tLive,
                probe,
                kind: 'speech-liveness',
                beatId: bt.id,
                settled: false,
                speechWindow: swWin,
                livenessFrac: frac,
                activeSpeechDur: Number(activeSpeechDur.toFixed(3)),
                speechLiveness: liveMeta,
              });
            }
          }
        }
        samples.sort((a, b) => a.t - b.t);
      }
    } else {
      for (let t = 0; t <= dur + 1e-6; t += 0.5) {
        const tt = Math.min(dur, Math.round(t * 100) / 100);
        const probe = await page.probe(tt);
        samples.push({ t: probe?.t ?? tt, probe });
      }
    }

    if (
      opts.focusSamples === undefined
      && comp !== 'static'
      && dur > 0
      && (lim.focusNoJump !== false || lim.focusNoDip !== false)
      && typeof page.eval === 'function'
    ) {
      focusSamples = await collectFocusTimelineSamples(page, samples, dur);
    }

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
      } catch (err) {
        if (isFatalCdpError(err)) throw err;
        domTextCut = [];
      }
    }
  } catch (err) {
    sampleThrew = true;
    throw err;
  } finally {
    // Restore the page. Non-fatal failures are ignored; a fatal CDP error is raised only when sampling
    // itself succeeded, so it never masks the error that stopped sampling.
    const cleanupFail = (err) => {
      if (!sampleThrew && isFatalCdpError(err)) throw err;
    };
    if (typeof savedT === 'number' && Number.isFinite(savedT)) {
      if (typeof page.seek === 'function') await page.seek(savedT).catch(cleanupFail);
      else if (typeof page.eval === 'function') await page.eval(`window.Ink && Ink._activeCtrl && Ink._activeCtrl.seek(${savedT})`).catch(cleanupFail);
    }
    if (typeof page.eval === 'function') {
      await page.eval('if ("__inkRenderPrevParts" in window) window.__inkRenderPrevParts = null; true;').catch(cleanupFail);
    }
  }

  const isVideoPage = Boolean(
    opts.kind === 'video'
    || meta?.kind === 'video'
    || opts.sample === 'keyframes'
    || (Array.isArray(keyframes) && keyframes.length > 0),
  );

  return evaluate(samples, {
    ...opts,
    comp,
    target,
    kind: opts.kind || (meta && meta.kind) || undefined,
    dur,
    holds,
    beats,
    motion,
    domTextCut,
    ...(Array.isArray(focusSamples) ? { focusSamples } : {}),
    enforceGraphicFill: opts.enforceGraphicFill ?? isVideoPage,
    enforceCanvasUtilization: opts.enforceCanvasUtilization ?? opts.enforceGraphicFill ?? isVideoPage,
    enforceTextScale: opts.enforceTextScale ?? opts.enforceGraphicFill ?? isVideoPage,
    enforceMotionLiveness: opts.enforceMotionLiveness ?? isVideoPage,
    enforceAntiCollage: opts.enforceAntiCollage ?? isVideoPage,
    enforceAttention: opts.enforceAttention ?? isVideoPage,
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
  let sample = null;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--scene') { scene = argv[++i]; }
    else if (a === '--look') { look = argv[++i]; }
    else if (a === '--pal') { pal = argv[++i]; }
    else if (a === '--comp') { comp = argv[++i]; }
    else if (a === '--target') { target = argv[++i]; }
    else if (a === '--sample') { sample = argv[++i]; }
    else if (!a.startsWith('-') && !pagePath) { pagePath = a; }
    else throw new Error(`Unknown or unexpected argument: ${a}`);
  }
  return { pagePath, scene, look, pal, comp, target, sample };
}

async function runCli() {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.pagePath) {
    console.error('Usage: node tools/lint.mjs <page.html> --scene <id> [--look plate] [--pal rose] [--comp timed|static] [--target slide] [--sample uniform|keyframes]');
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
        sample: args.sample || undefined,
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
