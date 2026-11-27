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
  textBackdrop: 0,
  nightFillStrength: 0,
  nightFillMaxScale: 0.55,
  nightFillMaxOp: 0.78,
  focusNoContainer: 0,
  focusNoBlur: 0,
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
  roseHueKept: 0,
  roseNoFlip: 0,
  focusPaletteOnlyLive: 0,
  noContainerGlow: 0,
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
  if (patch.focusNoBlur != null) out.focusNoBlur = Number(patch.focusNoBlur);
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
    'motionLivenessMinSpeechSec',
  ]) {
    if (patch[k] != null) out[k] = Number(patch[k]);
  }
  if (patch.motionLiveness != null) {
    out.motionLiveness = patch.motionLiveness === false ? false : Number(patch.motionLiveness);
  }
  for (const k of ['roseHueKept', 'roseNoFlip', 'focusPaletteOnlyLive', 'noContainerGlow']) {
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

export function isAllowedLightFilter(entry) {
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

export function isAllowedNightGlowFilter(entry) {
  if (!entry) return true;
  if (isAllowedLightFilter(entry)) return true;
  if (typeof entry === 'string') {
    const s = entry.trim();
    if (/drop-shadow|feDropShadow/i.test(s)) return false;
    return /^url\(\s*['"]?(?:[^'")#]*)?#ink-glow-b\d+(?:_\d+)?['"]?\s*\)$/i.test(s);
  }
  const kind = String(entry.kind || '');
  const id = String(entry.id || '').trim();
  const val = String(entry.value || '').trim();
  if (/drop-shadow|feDropShadow/i.test(val)) return false;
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
  const disallowed = [];
  const allowed = [];
  for (const entry of list) {
    if (isAllowedLightFilter(entry)) allowed.push(entry);
    else disallowed.push(entry);
  }
  return { pass: disallowed.length === 0, disallowed, allowed };
}

// ---------- Visual-Lock Gates (Scale 1.0, Rose Duotone, Night Glow, L3, S1, Night Band Contrast) ----------

const GREEK_OUTSIDE_KATEX_RE = /[\u00b5\u0370-\u03FF\u1F00-\u1FFF\u0304]/;
const BLUR_FILTER_RE = /blur\s*\(|drop-shadow\s*\(|feGaussianBlur|feDropShadow/i;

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
 * and keep zero blur on Rose while allowing only engine Night blur glow layers on Night.
 */
export function checkFocusRules(probe, opts = {}) {
  const maxScale = opts.focusMaxScale != null ? Number(opts.focusMaxScale) : DEFAULT_LIMITS.focusMaxScale;
  const isDark = Boolean(opts && opts.dark != null ? opts.dark : (probe && probe.palette && probe.palette.dark));
  const containers = [];
  const blurs = [];
  const scaleViolations = [];
  if (!probe || typeof probe !== 'object') {
    return { pass: true, containers, blurs, scaleViolations };
  }
  if (Array.isArray(probe.focusContainers)) {
    for (const fc of probe.focusContainers) if (fc) containers.push(fc);
  }
  if (Array.isArray(probe.focusBlurs)) {
    for (const fb of probe.focusBlurs) {
      if (!fb) continue;
      if (isDark && isAllowedNightGlowFilter(fb)) continue;
      blurs.push(fb);
    }
  }
  if (Array.isArray(probe.filters)) {
    for (const fl of probe.filters) {
      if (!fl) continue;
      const val = typeof fl === 'string' ? fl : String(fl.value || '');
      if ((typeof fl === 'object' && fl.hasBlur) || BLUR_FILTER_RE.test(val)) {
        if (isDark && isAllowedNightGlowFilter(fl)) continue;
        blurs.push(typeof fl === 'string' ? { kind: 'filter', value: fl } : fl);
      }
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
        parsed.push({ t: Math.min(maxDur, Math.max(0, Math.round(kf * 1000) / 1000)), kind: null, beatId: null, settled: false });
      } else if (kf && typeof kf === 'object' && kf.t != null && Number.isFinite(Number(kf.t))) {
        const t = Math.min(maxDur, Math.max(0, Math.round(Number(kf.t) * 1000) / 1000));
        const kind = kf.kind || null;
        const settled = Boolean(kf.settled === true || kind === 'beat-end' || kind === 'settled');
        parsed.push({ t, kind, beatId: kf.beatId || null, settled });
      }
    }
    if (parsed.length > 0) {
      parsed.sort((a, b) => a.t - b.t);
      const dedup = [];
      for (const cur of parsed) {
        const prev = dedup[dedup.length - 1];
        if (prev && Math.abs(prev.t - cur.t) < 0.02) {
          if (cur.settled && !prev.settled) {
            prev.settled = true;
            prev.kind = cur.kind;
          }
          continue;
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
    probe && typeof probe === 'object' && !isSoloTitleFrame(probe) && !probe.transition && !(Number(probe.cam?.scale) > 1.35)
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

function strikeSegments(st) {
  if (!st || typeof st !== 'object') return null;
  const toFin = (vals) => {
    const out = [];
    for (const v of vals) {
      if ((typeof v !== 'number' && typeof v !== 'string') || (typeof v === 'string' && v.trim() === '')) return null;
      const n = Number(v);
      if (!Number.isFinite(n)) return null;
      out.push(n);
    }
    return out;
  };
  if (Array.isArray(st.segs) && st.segs.length) {
    const out = [];
    for (const seg of st.segs) {
      if (Array.isArray(seg) && seg.length >= 4) {
        const nums = toFin(seg.slice(0, 4));
        if (nums) out.push(nums);
      } else if (seg && typeof seg === 'object') {
        const nums = toFin([seg.x1, seg.y1, seg.x2, seg.y2]);
        if (nums) out.push(nums);
      }
    }
    if (out.length) return out;
  }
  const nums = toFin([st.x1, st.y1, st.x2, st.y2]);
  if (nums) return [nums];
  return null;
}

function isStruckDimItem(it, effA, strikes) {
  if (!it || (Number(it.live) || 0) > 0.05 || !(effA < 0.85)) return false;
  const b = it.box;
  if (!b || !(b.w > 0 && b.h > 0) || !Array.isArray(strikes) || !strikes.length) return false;
  return strikes.some((st) => {
    if (!st || typeof st !== 'object') return false;
    if (st.effA != null && !(Number(st.effA) >= 0.35)) return false;
    const pad = Math.max(2, Number(st.sw || 3) * 0.5);
    const rx = b.x - pad;
    const ry = b.y - pad;
    const rw = b.w + pad * 2;
    const rh = b.h + pad * 2;
    const segs = strikeSegments(st);
    if (segs) {
      return segs.some(([x1, y1, x2, y2]) => segIntersectsRect(x1, y1, x2, y2, rx, ry, rw, rh));
    }
    if (!(st.w > 0 && st.h > 0)) return false;
    if (Math.min(st.w, st.h) > Math.max(24, b.h * 0.6)) return false;
    return st.x < b.x + b.w && st.x + st.w > b.x
      && st.y < b.y + b.h && st.y + st.h > b.y;
  });
}

/**
 * W3 Resting Label Contrast: measure composited foreground-vs-paper WCAG contrast on
 * all visible non-spotlight-dimmed resting text/labels/tags/KaTeX items.
 * Exempts spotlight-dimmed siblings (spotDimmed), rejected/unknown states, struck-out dimmed items,
 * and brief entrance/exit fade ramps whose adjacent samples reach full readable opacity.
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
    if (!palObj.dark && (Number(it.live) || 0) > 0.05 && it.underColor) {
      const underHex = resolvePaletteColorHex(it.underColor, palObj);
      if (underHex) {
        const underComp = clampedA >= 0.999 ? underHex : mixHexLinear(paperHex, underHex, clampedA);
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
      if (Math.abs(other.t - cur.t) > 0.8) continue;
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
    const strikes = Array.isArray(probe.strikes) ? probe.strikes : [];
    const beatId = sampleBeatId(s);
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      if (!it || it.spotDimmed === true || it.rejected === true || it.unknown === true) continue;
      const ev = evalItemContrast(it, palObj);
      if (!ev || !(ev.ratio < ev.reqRatio - 1e-4)) continue;
      if (isStruckDimItem(it, ev.effA, strikes)) continue;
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

let _cachedRoseFocusHexes = null;
function loadRoseFocusHexes() {
  if (_cachedRoseFocusHexes) return _cachedRoseFocusHexes;
  const out = new Set();
  const risoPath = path.join(ROOT, 'engine', 'riso.js');
  if (fs.existsSync(risoPath)) {
    const Ink = {};
    const ctx = vm.createContext({
      globalThis: null,
      window: null,
      Ink,
      console,
      Math,
      Number,
      String,
      Array,
      Object,
      Set,
      Map,
    });
    ctx.globalThis = ctx;
    ctx.window = ctx;
    try {
      vm.runInContext(fs.readFileSync(risoPath, 'utf8'), ctx);
      const pal = ctx.Ink?.riso?.ROSE_FOCUS?.pals;
      if (Array.isArray(pal)) {
        for (const p of pal) {
          if (p?.top) out.add(String(p.top).toLowerCase());
          if (p?.under) out.add(String(p.under).toLowerCase());
        }
      }
    } catch {
      // ignore if riso cannot be evaluated standalone
    }
  }
  _cachedRoseFocusHexes = out;
  return out;
}

function getRoseFocusHexes(probe) {
  const base = loadRoseFocusHexes();
  const extra = probe && Array.isArray(probe.roseFocusPals) ? probe.roseFocusPals : null;
  if (!extra || !extra.length) return base;
  const merged = new Set(base);
  for (const p of extra) {
    if (p?.top) merged.add(String(p.top).toLowerCase());
    if (p?.under) merged.add(String(p.under).toLowerCase());
  }
  return merged;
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

function ensureLightTextContrastHex(hex, pal, size) {
  if (!pal || pal.dark || !hex || !pal.paper || !pal.ink) return hex;
  const pHex = normalizeColorHex(pal.paper, pal);
  const iHex = normalizeColorHex(pal.ink, pal);
  const isSmall = size != null && Number.isFinite(Number(size)) && Number(size) < 36;
  const skipMin = isSmall ? 3.50 : 3.05;
  const target = isSmall ? 3.55 : 3.15;
  const c0 = wcagContrast(hex, pHex);
  if (!Number.isFinite(c0) || c0 >= skipMin) return hex;
  for (let p = 0.02; p <= 1.0001; p += 0.02) {
    const cand = mixHexLinear(hex, iHex, Math.min(1, p));
    if (cand && wcagContrast(cand, pHex) >= target) return cand;
  }
  return iHex || hex;
}

function toSampleList(input) {
  if (!input) return [];
  if (Array.isArray(input)) return normalizeSamples(input);
  return normalizeSamples([{ t: input.t ?? 0, probe: input }]);
}

function mergeWithDefaultRose(rawPal) {
  if (!rawPal) return DEFAULT_ROSE_PAL;
  const out = { ...DEFAULT_ROSE_PAL, ...rawPal };
  const isRoseId = !rawPal.id || rawPal.id === DEFAULT_ROSE_PAL.id;
  const isSwappedC12 = eqHex(rawPal.c1, DEFAULT_ROSE_PAL.c2) && eqHex(rawPal.c2, DEFAULT_ROSE_PAL.c1);
  const c1MatchesRose = rawPal.c1 == null || eqHex(rawPal.c1, DEFAULT_ROSE_PAL.c1) || isSwappedC12;
  const c2MatchesRose = rawPal.c2 == null || eqHex(rawPal.c2, DEFAULT_ROSE_PAL.c2) || isSwappedC12;
  const c3MatchesRose = rawPal.c3 == null || eqHex(rawPal.c3, DEFAULT_ROSE_PAL.c3);
  const c4MatchesRose = rawPal.c4 == null || eqHex(rawPal.c4, DEFAULT_ROSE_PAL.c4);
  const isRosePal = Boolean(isRoseId && c1MatchesRose && c2MatchesRose && c3MatchesRose && c4MatchesRose);
  if (!isRosePal) {
    for (let k = 1; k <= 4; k++) {
      const catKey = `cat${k}`;
      if (rawPal[catKey] == null) delete out[catKey];
    }
  }
  return out;
}

function isHueTokenSpec(tok) {
  if (typeof tok !== 'string') return false;
  const s = tok.trim();
  return /^(?:c[1-4]|cat[1-4])$/.test(s) || /^data:#[0-9a-fA-F]{3,8}$/i.test(s);
}

/**
 * Focus Look v2: On Rose (light palette), resting hue items (c1..c4, cat*, data:)
 * must preserve their own hue (accounting for W3 resting contrast lift on text/math),
 * never overwritten by mathInk / ink.
 */
export function checkRoseHueKept(probeOrSamples, opts = {}) {
  const norm = toSampleList(probeOrSamples);
  const fallbackPal = opts.palette && typeof opts.palette === 'object' ? opts.palette : null;
  const violations = [];
  const seen = new Set();

  for (const s of norm) {
    const probe = s.probe;
    if (!probe || typeof probe !== 'object') continue;
    const rawPal = resolveDrawPalette(probe, fallbackPal);
    if (rawPal && rawPal.dark) continue;
    const pal = mergeWithDefaultRose(rawPal);
    const inkHex = normalizeColorHex(pal.ink, pal);
    const mathInkHex = normalizeColorHex(pal.mathInk || pal.ink, pal);
    const inkRgbs = [inkHex, mathInkHex].filter(Boolean).map((h) => parseHexRgb(h)).filter(Boolean);

    const checkList = (arr, isTextArr) => {
      if (!Array.isArray(arr)) return;
      for (let idx = 0; idx < arr.length; idx++) {
        const it = arr[idx];
        if (!it || it.rejected === true || it.unknown === true || it.isAxis === true) continue;
        const effA = it.effA != null ? Number(it.effA) : (it.a != null ? Number(it.a) : 1);
        if (!(effA > 0.05)) continue;
        if ((Number(it.live) || 0) > 0.05) continue;

        const tok = String(it.c || '').trim();
        if (!isHueTokenSpec(tok)) continue;
        const tokHex = normalizeColorHex(tok, pal);
        const rendHex = normalizeColorHex(it.color, pal);
        if (!tokHex || !rendHex) continue;

        const tokIsInk = inkRgbs.some((ir) => rgbMaxChannelDiff(ir, parseHexRgb(tokHex)) <= 3);
        if (tokIsInk) continue;

        const isTextLike = isTextArr || it.str != null || it.kind === 'label' || it.kind === 'tag' || it.kind === 'note' || it.kind === 'math' || it.kind === 'num' || it.kind === 'title' || it.kind === 'cell';
        const allowedHexes = [tokHex];
        if (isTextLike) {
          const lifted = ensureLightTextContrastHex(tokHex, pal, it.size);
          if (lifted && !allowedHexes.includes(lifted)) allowedHexes.push(lifted);
          if (it.contrastLifted && it.rawColor) {
            const rawH = normalizeColorHex(it.rawColor, pal);
            if (rawH) {
              const rawLifted = ensureLightTextContrastHex(rawH, pal, it.size);
              if (rawLifted && !allowedHexes.includes(rawLifted)) allowedHexes.push(rawLifted);
            }
          }
        }
        const rendRgb = parseHexRgb(rendHex);
        const ok = allowedHexes.some((ah) => rgbMaxChannelDiff(rendRgb, parseHexRgb(ah)) <= 3);
        if (!ok) {
          const name = itemName(it, idx);
          const key = `${name}:${tok}:${rendHex}`;
          if (seen.has(key)) continue;
          seen.add(key);
          violations.push({
            t: s.t,
            name,
            c: tok,
            expectedHex: allowedHexes[allowedHexes.length - 1],
            actualHex: rendHex,
            box: it.box || null,
          });
        }
      }
    };
    checkList(probe.items, true);
    checkList(probe.paintedItems, false);
  }
  return { pass: violations.length === 0, violations };
}

/**
 * Focus Look v2: On Rose (light palette), enabling focus on one item must NEVER flip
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
    const inkHex = normalizeColorHex(pal.ink, pal);
    const mathInkHex = normalizeColorHex(pal.mathInk || pal.ink, pal);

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
 * Focus Look v2: On Rose, the locked focus palette colors (P1..P4 tops and under-prints)
 * may only appear on live > 0.05 items, never on resting items.
 */
export function checkFocusPaletteOnlyLive(probeOrSamples, opts = {}) {
  const norm = toSampleList(probeOrSamples);
  const fallbackPal = opts.palette && typeof opts.palette === 'object' ? opts.palette : null;
  const violations = [];
  const seen = new Set();

  for (const s of norm) {
    const probe = s.probe;
    if (!probe || typeof probe !== 'object') continue;
    const rawPal = resolveDrawPalette(probe, fallbackPal);
    if (rawPal && rawPal.dark) continue;
    const pal = mergeWithDefaultRose(rawPal);

    const scanList = (arr) => {
      if (!Array.isArray(arr)) return;
      const focusHexSet = getRoseFocusHexes(probe);
      for (let i = 0; i < arr.length; i++) {
        const it = arr[i];
        if (!it) continue;
        const effA = it.effA != null ? Number(it.effA) : (it.a != null ? Number(it.a) : 1);
        if (!(effA > 0.05)) continue;
        if ((Number(it.live) || 0) > 0.05) continue;
        const tok = String(it.c || '').trim();
        const explicitDataHex = /^data:/i.test(tok) ? normalizeColorHex(tok.slice(5), pal) : null;
        const cHex = normalizeColorHex(it.color, pal);
        const uHex = normalizeColorHex(it.underColor, pal);
        const explicitDataShade = explicitDataHex ? mixHexLinear(explicitDataHex, '#000000', 0.35) : null;
        const liftedDataShade = (explicitDataHex && cHex && cHex !== explicitDataHex)
          ? mixHexLinear(cHex, '#000000', 0.35)
          : null;
        let badHex = null;
        if (cHex && focusHexSet.has(cHex) && cHex !== explicitDataHex) badHex = cHex;
        else if (uHex && focusHexSet.has(uHex) && uHex !== explicitDataShade && uHex !== liftedDataShade) badHex = uHex;
        if (badHex) {
          const name = itemName(it, i);
          const key = `${name}:${badHex}`;
          if (seen.has(key)) continue;
          seen.add(key);
          violations.push({ t: s.t, name, c: tok || null, hex: badHex, box: it.box || null });
        }
      }
    };
    scanList(probe.items);
    scanList(probe.paintedItems);
  }
  return { pass: violations.length === 0, violations };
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

  // 12. P2 graphicFill (32x18 occupancy grid) & quadrantWaste (enforced when graphicBoxes is present)
  let graphicFillResult = null;
  let quadrantWasteCount = 0;
  const nonTitleGraphicSamples = norm.filter(({ probe }) => Array.isArray(probe.graphicBoxes) && !isSoloTitleFrame(probe));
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

  // 13. P2 ghostChips (non-opt-in: visible paper/pastel knockout pills with zero intersecting content)
  let ghostChipsCount = 0;
  const seenGhostChips = new Set();
  for (const { t, probe } of norm) {
    const rects = Array.isArray(probe.knockoutRects) ? probe.knockoutRects : [];
    for (const kr of rects) {
      if (!kr || kr.hasContent !== false) continue;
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

  // 16. P2 lightFilter (#crayon-c1-0 allowlist on light palettes; blur/drop-shadow/unknown filters fail)
  let lightFilterFailCount = 0;
  const seenDisallowedFilters = new Set();
  const filterChecks = [];
  if (Array.isArray(opts.filters)) {
    filterChecks.push({
      t: null,
      filters: opts.filters,
      dark: Boolean(opts.dark ?? opts.palette?.dark),
    });
  }
  for (const { t, probe } of norm) {
    if (!Array.isArray(probe.filters)) continue;
    filterChecks.push({
      t,
      filters: probe.filters,
      dark: Boolean(opts.dark ?? probe.palette?.dark ?? opts.palette?.dark),
    });
  }
  for (const fc of filterChecks) {
    const res = checkLightPaletteFilters(fc.filters, { dark: fc.dark });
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
        `lightFilter${at == null ? '' : ` at t=${at}`}: disallowed light-palette filter ${JSON.stringify(singleLine(desc))} (only #crayon-c1-0 / #crayon-c1-sm are allowlisted)`,
        'remove blur/drop-shadow/unknown filters on light palettes; only #crayon-c1-0 and #crayon-c1-sm wax tooth are allowed',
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

  // 19. focusNoContainer & focusNoBlur (scale <= 1.0, zero pill/box behind focused text; Rose strict zero blur, Night allows only engine ink-glow-b* blur)
  let focusContainerCount = 0;
  let focusBlurCount = 0;
  const seenFocusContainer = new Set();
  const seenFocusBlur = new Set();
  for (const { t, probe } of norm) {
    const fr = checkFocusRules(probe, { focusMaxScale: lim.focusMaxScale, dark: Boolean(probe?.palette?.dark) });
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
        'use flipped duotone (Rose) or G4 glow + wax band <= 0.8*H (Night) at scale 1.0, never a pill or stroked box',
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
    for (const fb of fr.blurs) {
      focusBlurCount += 1;
      const desc = singleLine(fb.value || fb.kind || 'blur');
      if (seenFocusBlur.has(desc)) continue;
      seenFocusBlur.add(desc);
      addFail(
        fails,
        'focusNoBlur',
        fmtT(t),
        `focusNoBlur at t=${fmtT(t)}: blur/drop-shadow filter ${JSON.stringify(desc)} is disallowed on focus`,
        'use zero blur on Rose (flipped duotone) and only engine ink-glow-b* blur layers on Night',
      );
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

  // 31-34. Sprint 4 W1 Focus Look v2 (Rose resting hue kept, no flip on focus, P1..P4 only on live, Night no container glow)
  let roseHueKeptCount = 0;
  if (lim.roseHueKept !== false) {
    const rhk = checkRoseHueKept(norm, { palette: opts.palette });
    roseHueKeptCount = rhk.violations.length;
    for (const v of rhk.violations) {
      addFail(
        fails,
        'roseHueKept',
        fmtT(v.t),
        `roseHueKept at t=${fmtT(v.t)}: resting item ${v.name} (${v.c}) rendered ${v.actualHex} instead of ${v.expectedHex}`,
        'preserve each Rose resting item’s own hue (over mix(hue, #000, 0.35) @ 0.50 multiply), never overwriting with mathInk',
      );
    }
  }
  let roseNoFlipCount = 0;
  if (lim.roseNoFlip !== false) {
    const rnf = checkRoseNoFlip(norm, { palette: opts.palette });
    roseNoFlipCount = rnf.violations.length;
    for (const v of rnf.violations) {
      addFail(
        fails,
        'roseNoFlip',
        fmtT(v.t),
        `roseNoFlip at t=${fmtT(v.t)}: resting item ${v.name} flipped color (${v.expectedHex} -> ${v.actualHex}) while another item focused`,
        'keep Rose duotone always on so focusing one item never flips resting colors',
      );
    }
  }
  let focusPaletteOnlyLiveCount = 0;
  if (lim.focusPaletteOnlyLive !== false) {
    const fpol = checkFocusPaletteOnlyLive(norm, { palette: opts.palette });
    focusPaletteOnlyLiveCount = fpol.violations.length;
    for (const v of fpol.violations) {
      addFail(
        fails,
        'focusPaletteOnlyLive',
        fmtT(v.t),
        `focusPaletteOnlyLive at t=${fmtT(v.t)}: Rose focus palette color ${v.hex} appeared on resting item ${v.name}`,
        'restrict Rose focus palettes P1..P4 exclusively to live > 0.05 items',
      );
    }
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
      focusNoBlur: focusBlurCount,
      waxBandHeight: waxBandHeightFailCount,
      labelContainer: labelContainerCount,
      greekOutsideKatex: greekFallbackCount,
      greekFallback: greekFallbackCount,
      nightBandContrast: nightBandContrastFailCount,
      textBackdrop: textBackdropCount,
      nightFillStrength: nightFillStrengthCount,
      attentionChoreography: attentionFailCount,
      canvasUtilization: cuRes.violations.length,
      textScaleToSpace: tsRes.violations.length,
      restingContrast: restingContrastCount,
      motionLiveness: mlRes.count,
      roseHueKept: roseHueKeptCount,
      roseNoFlip: roseNoFlipCount,
      focusPaletteOnlyLive: focusPaletteOnlyLiveCount,
      noContainerGlow: noContainerGlowCount,
      ...v4Totals,
    },
    fails,
    warns,
  };
}

export const lintSamples = evaluate;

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
    ? await page.eval('(window.Ink && Ink._activeCtrl && typeof Ink._activeCtrl.t === "number") ? Ink._activeCtrl.t : null').catch(() => null)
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
  let domTextCut = opts.domTextCut;
  try {
    if (comp === 'static') {
      const probe = await page.probe(0);
      samples.push({ t: probe?.t ?? 0, probe });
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
  } finally {
    if (typeof savedT === 'number' && Number.isFinite(savedT)) {
      if (typeof page.seek === 'function') await page.seek(savedT).catch(() => {});
      else if (typeof page.eval === 'function') await page.eval(`window.Ink && Ink._activeCtrl && Ink._activeCtrl.seek(${savedT})`).catch(() => {});
    }
    if (typeof page.eval === 'function') {
      await page.eval('if ("__inkRenderPrevParts" in window) window.__inkRenderPrevParts = null; true;').catch(() => {});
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
