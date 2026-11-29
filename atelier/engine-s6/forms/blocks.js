(function (global) { // blocks: pictured architecture blocks (built-in diagrams or registered Ink tiles), in 1 row, 2-row loop, or hub.
  'use strict';
  const Ink = global.Ink;
  const BUILTIN_KINDS = ['image', 'map', 'field', 'mask', 'encoder', 'decoder', 'unet', 'layer', 'op', 'vector', 'bars', 'tokens', 'grid'];
  const PIXEL_KINDS = new Set(['image', 'map', 'field', 'mask']);
  const FRAMED_KINDS = new Set(['image', 'map', 'field', 'mask', 'grid', 'doc']);
  const OBJ_COLS = ['cat1', 'cat4', 'cat2', 'cat3'];   // category shades: instances part by lightness too
  const SPLIT_MSG = 'split it: one overview figure of at most 6 blocks, then one figure per part';

  // Three touching round cells on a 14 x 14 grid (radii 3.25, 3.6, 2.85), each with an off-centre 2 x 2 nucleus.
  function makeCellsScene() {
    const N = 14;
    const defs = [
      { id: 1, r: 4.1, c: 3.9, R: 3.25, nuc: [[3, 2], [3, 3], [4, 2], [4, 3]] },
      { id: 2, r: 4.9, c: 9.4, R: 3.60, nuc: [[4, 10], [4, 11], [5, 10], [5, 11]] },
      { id: 3, r: 9.7, c: 5.5, R: 2.85, nuc: [[9, 4], [9, 5], [10, 4], [10, 5]] },
    ];
    const labels = Array.from({ length: N }, (_, r) => Array.from({ length: N }, (_, c) => {
      let best = 0, bestD = 1;
      for (const k of defs) {
        const d = Math.hypot(r - k.r, c - k.c) / k.R;
        if (d <= 1 && d < bestD) { bestD = d; best = k.id; }
      }
      return best;
    }));
    const nucSet = new Set(defs.flatMap((k) => k.nuc.map(([r, c]) => r + ',' + c)));
    return { labels, nucSet };
  }
  const CELLS_DATA = makeCellsScene();
  const DIGIT = [
    [0,1,1,1,1,1,0], [0,1,0,0,0,0,0], [0,1,1,1,1,0,0], [0,0,0,0,0,1,0], [0,0,0,0,0,1,0], [0,1,0,0,0,1,0], [0,0,1,1,1,0,0],
  ];

  const NUM = { type: 'number' }, UNIT = { type: 'number', min: 0, max: 1 }, STR10 = { type: 'string', max: 10 }, NAME_STR = { type: 'string', max: 12 }, BOOL = { type: 'bool' };
  const NOTE_STR = { type: 'string', max: 18 };   // optional one-line caption under a block (caller text)
  const BAR_CATS = ['cat1', 'cat2', 'cat3', 'cat4', 'c4'];   // one class colour per bar name, the same in every bars block
  const SIZES = { type: 'array', min: 2, max: 3, of: NUM };
  const KIND_SCHEMA = {
    image: { opt: { soft: BOOL, stain: { enum: ['he', 'dab', 'fluo'] } } },
    map: { opt: { peaks: BOOL } },
    field: {}, mask: {}, unet: {},
    encoder: { opt: { sizes: SIZES } },
    decoder: { opt: { sizes: SIZES } },
    layer: { opt: { size: NUM } },
    op: { opt: { text: { type: 'string', max: 7 } } },
    vector: { req: { values: { type: 'array', min: 2, max: 5, of: NUM } } },
    bars: { req: { names: { type: 'array', min: 2, max: 5, of: STR10 }, values: { type: 'array', min: 2, max: 5, of: UNIT, sameLen: 'names' } },
      opt: { style: { enum: ['auto', 'rows', 'whole'] }, showSum: BOOL } },
    tokens: { req: { names: { type: 'array', min: 2, max: 6, of: STR10 } } },
    grid: {
      req: { values: { type: 'array', min: 2, max: 6, of: { type: 'array', min: 2, max: 6, of: UNIT } } },
      opt: { rows: { type: 'array', min: 2, max: 6, of: STR10 }, cols: { type: 'array', min: 2, max: 6, of: STR10 } },
    },
  };
  const SCHEMA = {
    type: 'object',
    req: { blocks: { type: 'array', min: 2, of: { desc: 'Block|[Block,Block]|[Block,Block,Block]' }, desc: '[Block|[Block,...]]{2..6} (<=8 total; Block={kind, name?(<=12,1-2 words), ...})' } },
    opt: {
      scene: { desc: '"cells"|"digit"|"tissue"|{tissue:"colon",stain?:"he"|"dab"|"fluo",seed?:int}|{labels:[[int]]}|object' },
      subject: { desc: '"cells"|"digit"|"tissue"|{tissue:"colon",stain?:"he"|"dab"|"fluo",seed?:int}|{labels:[[int]]}|{dna:str}|object' },
      arrange: { enum: ['auto', 'row', 'loop', 'hub'] },
      flow: { enum: ['out', 'in'] },
    },
  };
  const decOf = (vs) => Math.min(2, Math.max(0, ...vs.map((v) => (String(v).split('.')[1] || '').length)));
  const decFit = (v, max) => { for (let d = 0; d < max; d++) if (Math.abs(+v.toFixed(d) - v) < 1e-9 * Math.max(1, Math.abs(v))) return d; return max; };
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  function getTile(kind) {
    if (typeof Ink.tile !== 'function') return null;
    try { return Ink.tile(kind); } catch { return null; }
  }
  function allKinds() {
    const tNames = typeof Ink.tiles === 'function' ? Ink.tiles() : [];
    const aliases = Ink._tileAlias ? Object.keys(Ink._tileAlias) : [];
    return [...new Set([...BUILTIN_KINDS, ...tNames, ...aliases])];
  }
  function tileProps(b, tile) {
    const out = { ...(tile.preset || {}) };
    for (const k of Object.keys(b)) {
      if (k !== 'kind' && k !== 'name' && k !== 'note' && b[k] !== undefined) out[k] = b[k];
    }
    return out;
  }

  function validateBlock(b, p) {
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw new Error(`${p}: expected a block object`);
    if (b.kind === undefined || b.kind === null) throw new Error(`${p}.kind: required`);
    const isBuiltin = BUILTIN_KINDS.includes(b.kind);
    const tile = isBuiltin ? null : getTile(b.kind);
    if (!isBuiltin && !tile) {
      throw new Error(`${p}.kind: expected one of ${allKinds().join(', ')}, got ${JSON.stringify(b.kind)}`);
    }
    if (isBuiltin) {
      const ks = KIND_SCHEMA[b.kind];
      const req = { kind: { enum: BUILTIN_KINDS }, ...(b.kind === 'op' ? {} : { name: NAME_STR }), ...(ks.req || {}) };
      const opt = { ...(b.kind === 'op' ? { name: NAME_STR } : {}), note: NOTE_STR, ...(ks.opt || {}) };
      const err = Ink.validate({ type: 'object', req, opt }, b, p);
      if (err) throw new Error(err);
    } else {
      const ts = tile.schema || { type: 'object' };
      const req = { kind: { type: 'string' }, name: NAME_STR, ...(ts.req || {}) };
      const opt = { note: NOTE_STR, ...(ts.opt || {}) };
      for (const k of Object.keys(tile.preset || {})) {
        if (k in req && !(k in opt)) { opt[k] = req[k]; delete req[k]; }
      }
      if (b.kind === 'net' && opt.layers) {
        req.layers = opt.layers;
        delete opt.layers;
      }
      const err = Ink.validate({ type: 'object', req, opt }, b, p);
      if (err) throw new Error(err);
    }
    if (b.name != null) {
      if (!b.name.trim()) throw new Error(`${p}.name: must not be empty`);
      if (b.name.trim().split(/\s+/).length > 2) throw new Error(`${p}.name: expected 1 or 2 words, got ${JSON.stringify(b.name)}`);
    }
    if (b.kind === 'op' && b.text != null && !b.text.trim()) throw new Error(`${p}.text: must not be empty`);
    if (b.note != null && !b.note.trim()) throw new Error(`${p}.note: must not be empty`);
    if (b.kind === 'grid') {
      const n = b.values.length;
      b.values.forEach((r, ri) => { if (r.length !== n) throw new Error(`${p}.values[${ri}]: expected ${n} numbers (square grid), got ${r.length}`); });
      if (b.rows && b.rows.length !== n) throw new Error(`${p}.rows: expected ${n} strings (matching grid), got ${b.rows.length}`);
      if (b.cols && b.cols.length !== n) throw new Error(`${p}.cols: expected ${n} strings (matching grid), got ${b.cols.length}`);
    }
    return b;
  }

  function resolveScene(sc, pathLabel) {
    const lbl = pathLabel || 'data.scene';
    if (sc == null || sc === 'cells') return { labels: CELLS_DATA.labels, nucSet: CELLS_DATA.nucSet };
    if (sc === 'digit') return { labels: DIGIT, nucSet: null };
    if (!sc || typeof sc !== 'object' || Array.isArray(sc)) throw new Error(`${lbl}: expected "cells", "digit", or { labels: [[int]] }`);
    const err = Ink.validate({ type: 'object', req: { labels: { type: 'array', min: 4, max: 12, of: { type: 'array', min: 4, max: 12, of: { type: 'number', int: true, min: 0 } } } } }, sc, lbl);
    if (err) throw new Error(err);
    const n = sc.labels.length;
    sc.labels.forEach((r, i) => { if (r.length !== n) throw new Error(`${lbl}.labels[${i}]: expected ${n} ints (square grid), got ${r.length}`); });
    return { labels: sc.labels, nucSet: null };
  }

  function traceContours(labels, ids) {
    const N = labels.length;
    return ids.map((k, oi) => {
      const out = new Map();
      const addEdge = (x0, y0, x1, y1) => {
        const key = x0 + ',' + y0;
        if (!out.has(key)) out.set(key, []);
        out.get(key).push({ x0, y0, x1, y1, dx: x1 - x0, dy: y1 - y0, used: false });
      };
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        if (labels[r][c] !== k) continue;
        if (r === 0 || labels[r - 1][c] !== k) addEdge(c, r, c + 1, r);
        if (c === N - 1 || labels[r][c + 1] !== k) addEdge(c + 1, r, c + 1, r + 1);
        if (r === N - 1 || labels[r + 1][c] !== k) addEdge(c + 1, r + 1, c, r + 1);
        if (c === 0 || labels[r][c - 1] !== k) addEdge(c, r + 1, c, r);
      }
      const loops = [];
      for (const list of out.values()) for (const e0 of list) {
        if (e0.used) continue;
        const pts = []; let e = e0;
        while (e && !e.used) {
          e.used = true;
          pts.push([e.x0, e.y0]);
          const cand = (out.get(e.x1 + ',' + e.y1) || []).filter((x) => !x.used);
          if (!cand.length) break;
          if (cand.length === 1) { e = cand[0]; continue; }
          const right = [-e.dy, e.dx];
          e = cand.find((x) => x.dx === right[0] && x.dy === right[1]) || cand.find((x) => x.dx === e.dx && x.dy === e.dy) || cand[0];
        }
        if (pts.length < 3) continue;
        const simp = pts.filter((p, i) => {
          const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
          return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]);
        });
        if (simp.length >= 3) loops.push(simp);
      }
      return { id: k, col: OBJ_COLS[oi % OBJ_COLS.length], loops };
    });
  }

  function deriveScene(labels) {
    const N = labels.length, ids = [...new Set(labels.flat().filter((v) => v > 0))].sort((a, b) => a - b);
    const dist = Array.from({ length: N }, (_, r) => Array.from({ length: N }, (_, c) => {
      const k = labels[r][c];
      if (k === 0) return 0;
      let best = Infinity;
      for (let r2 = -1; r2 <= N; r2++) for (let c2 = -1; c2 <= N; c2++) {
        const v = r2 >= 0 && r2 < N && c2 >= 0 && c2 < N ? labels[r2][c2] : 0;
        if (v !== k) best = Math.min(best, Math.hypot(r - r2, c - c2));
      }
      return best;
    }));
    const peaks = {}, peakD = {}, colOf = {}, maxR = {};
    ids.forEach((k, oi) => {
      colOf[k] = OBJ_COLS[oi % OBJ_COLS.length];
      let sr = 0, sc = 0, cnt = 0, md = 0;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (labels[r][c] === k) {
        sr += r; sc += c; cnt++; md = Math.max(md, dist[r][c]);
      }
      const cr = sr / cnt, cc = sc / cnt;
      let best = null, bestScore = Infinity;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (labels[r][c] === k && Math.abs(dist[r][c] - md) < 1e-9) {
        const s = (r - cr) ** 2 + (c - cc) ** 2;
        if (s < bestScore) { bestScore = s; best = [r, c]; }
      }
      peaks[k] = best; peakD[k] = md || 1;
      let mr = 0;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (labels[r][c] === k) mr = Math.max(mr, Math.hypot(r - best[0], c - best[1]));
      maxR[k] = mr || 1;
    });
    const map = labels.map((row, r) => row.map((k, c) => (k > 0 ? dist[r][c] / peakD[k] : 0)));
    // Each cell is brightest at its centre and dimmer toward its rim (A.8), while 1-pixel strokes (digit) stay bright.
    const grey = labels.map((row, r) => row.map((k, c) => {
      if (k === 0) return 0.04;
      if (peakD[k] <= 1.1) return 0.92;
      const u = clamp((dist[r][c] - 0.85) / Math.max(0.5, peakD[k] - 0.85), 0, 1);
      return 0.14 + 0.80 * Math.pow(u, 1.55);
    }));
    const soft = grey.map((row, r) => row.map((v, c) => {
      let s = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const rr = r + dr, cc = c + dc;
        s += rr >= 0 && rr < N && cc >= 0 && cc < N ? grey[rr][cc] : 0.04;
      }
      return 0.85 * (0.7 * v + 0.3 * (s / 8));
    }));
    const field = labels.map((row, r) => row.map((k, c) => {
      if (k === 0) return null;
      const [pr, pc] = peaks[k], dr = pr - r, dc = pc - c, d = Math.hypot(dc, dr);
      if (d < 1e-6) return { v: [0, 0], col: colOf[k] };
      const len = Math.min(0.8, 0.35 + 0.45 * (d / maxR[k]));
      return { v: [(dc / d) * len, (dr / d) * len], col: colOf[k] };
    }));
    return { N, labels, ids, dist, map, grey, soft, peaks, colOf, field, contours: traceContours(labels, ids) };
  }

  function compute(data) {
    const arrangeMode = data.arrange || 'auto';
    const flow = data.flow || 'out';
    if (data.blocks.length > 6) throw new Error(`data.blocks: more than 6 columns; ${SPLIT_MSG}`);
    const cols = [], blocks = [];
    data.blocks.forEach((entry, ci) => {
      if (arrangeMode === 'hub' && Array.isArray(entry)) {
        throw new Error(`data.blocks[${ci}]: a hub cannot contain a fork`);
      }
      const list = Array.isArray(entry) ? entry : [entry];
      if (Array.isArray(entry) && (entry.length < 2 || entry.length > 3)) {
        throw new Error(`data.blocks[${ci}]: a fork must have 2 or 3 blocks, got ${entry.length}`);
      }
      const cIdx = [];
      list.forEach((raw, mi) => {
        const b = validateBlock(raw, Array.isArray(entry) ? `data.blocks[${ci}][${mi}]` : `data.blocks[${ci}]`);
        cIdx.push(blocks.length);
        blocks.push(b);
      });
      cols.push(cIdx);
    });
    if (blocks.length > 8) throw new Error(`data.blocks: more than 8 blocks; ${SPLIT_MSG}`);
    if (arrangeMode === 'hub' && (blocks.length < 3 || blocks.length > 6)) {
      throw new Error(`data.blocks: a hub needs 3 to 6 blocks (1 centre and 2 to 5 outer), got ${blocks.length}`);
    }

    const subjKey = data.subject !== undefined ? 'data.subject' : 'data.scene';
    const rawSubj = data.subject !== undefined ? data.subject : data.scene;
    const hasPixelTile = blocks.some((b) => PIXEL_KINDS.has(b.kind));
    let scene = null, subject = null;
    if (rawSubj == null) {
      scene = hasPixelTile ? deriveScene(CELLS_DATA.labels) : null;
    } else if (rawSubj === 'cells' || rawSubj === 'digit') {
      const sc = resolveScene(rawSubj, subjKey);
      scene = deriveScene(sc.labels);
      subject = rawSubj;
    } else if (rawSubj === 'tissue') {
      subject = 'tissue';
      scene = hasPixelTile ? deriveScene(CELLS_DATA.labels) : null;
    } else if (rawSubj && typeof rawSubj === 'object' && !Array.isArray(rawSubj)) {
      if ('labels' in rawSubj) {
        const sc = resolveScene(rawSubj, subjKey);
        scene = deriveScene(sc.labels);
        subject = rawSubj;
      } else if ('tissue' in rawSubj) {
        const err = Ink.validate({
          type: 'object',
          req: { tissue: { enum: ['colon'] } },
          opt: { stain: { enum: ['he', 'dab', 'fluo'] }, seed: { type: 'number', int: true } },
        }, rawSubj, subjKey);
        if (err) throw new Error(err);
        subject = rawSubj;
        scene = hasPixelTile ? deriveScene(CELLS_DATA.labels) : null;
      } else {
        subject = rawSubj;
        scene = hasPixelTile ? deriveScene(CELLS_DATA.labels) : null;
      }
    } else {
      throw new Error(`${subjKey}: expected "cells", "digit", "tissue", or an object`);
    }

    // bars: 'whole' = one stacked bar of shares (values add up to 1); 'auto' picks it for a bars block whose values
    // add up to 1 (+- 0.02) right after a bars block with the same names (the rows it normalises), else rows.
    // A rows block feeding a whole (or showSum: true) prints its sum under it, so the two sums can be compared.
    const sumOf = (vs) => vs.reduce((a, v) => a + v, 0);
    const sameNames = (a, b) => a && b && a.kind === 'bars' && a.names.length === b.names.length && a.names.every((nm, j) => nm === b.names[j]);
    const barsStyle = blocks.map((b, bi) => {
      if (b.kind !== 'bars') return null;
      const st = b.style || 'auto';
      if (st !== 'auto') return st;
      return Math.abs(sumOf(b.values) - 1) <= 0.02 && sameNames(blocks[bi - 1], b) ? 'whole' : 'rows';
    });
    blocks.forEach((b, bi) => {
      if (b.kind !== 'bars') return;
      const paired = barsStyle[bi] === 'whole' || (barsStyle[bi + 1] === 'whole' && sameNames(b, blocks[bi + 1]));
      const showSum = b.showSum != null ? b.showSum : paired;
      blocks[bi] = Object.assign({}, b, { _style: barsStyle[bi], _sum: Boolean(showSum) });
    });
    const nums = {};
    blocks.forEach((b, bi) => {
      if ((b.kind === 'encoder' || b.kind === 'decoder') && b.sizes) {
        b.sizes.forEach((v, j) => { nums[`b${bi}_s${j}`] = { value: v, dec: decFit(v, 2), shown: true }; });
      } else if (b.kind === 'layer' && b.size != null) {
        nums[`b${bi}_s`] = { value: b.size, dec: decFit(b.size, 2), shown: true };
      } else if (b.kind === 'vector') {
        const dec = decOf(b.values);
        b.values.forEach((v, j) => { nums[`b${bi}_v${j}`] = { value: v, dec, shown: true }; });
      } else if (b.kind === 'bars') {
        const dec = decOf(b.values);
        b.values.forEach((v, j) => { nums[`b${bi}_b${j}`] = { value: v, dec, shown: true }; });
        if (b._sum) nums[`b${bi}_sum`] = { value: +sumOf(b.values).toFixed(dec), dec, shown: true };
      } else if (!BUILTIN_KINDS.includes(b.kind)) {
        const tile = getTile(b.kind);
        if (tile && typeof tile.nums === 'function') {
          const tNums = tile.nums(tileProps(b, tile), subject) || {};
          for (const [k, def] of Object.entries(tNums)) {
            if (!def || !Number.isFinite(Number(def.value))) continue;
            nums[`b${bi}_t_${k}`] = {
              value: Number(def.value),
              dec: def.dec != null ? def.dec : decFit(Number(def.value), 2),
              unit: def.unit || '',
              shown: true,
            };
          }
        }
      }
    });
    const items = blocks.map((_, i) => 'b' + i);
    return {
      nums, readout: null, readoutLabel: null,
      steps: items.map((id) => ({ focus: id, num: null })),
      broken: false, items,
      geom: { cols, blocks, scene, subject, arrange: arrangeMode, flow },
    };
  }

  // An op whose symbol has a pictogram: the picture sits in the disc and the symbol is set under it.
  const OP_PICT = { '+': 'add', x: 'mul', X: 'mul', '\u00d7': 'mul', '*': 'mul', relu: 'relu', softmax: 'softmax' };
  const opPict = (t) => (t == null ? null : OP_PICT[t] || OP_PICT[String(t).trim().toLowerCase()] || null);
  const OP_TEX = { add: '+', mul: '\\times', relu: '\\mathrm{ReLU}', softmax: '\\mathrm{softmax}' };
  const OP_HUE = { add: 'c1', mul: 'c2', relu: 'c4', softmax: 'cat3' };

  // A block's caption line (blocks[i].note) sits under its picture (and under any sizes / symbol / sum line).
  function blockGeom(b, T, mf, nums, bi, L) {
    const g0 = blockGeomBase(b, T, mf, nums, bi, L);
    if (!b.note) return g0;
    const effL = L != null ? L : Math.max(mf, Math.min(56, Math.round(0.22 * T)));
    const ns = Math.max(mf, 36, Math.round(0.78 * effL));
    return { ...g0, noteTop: g0.botOver || 0, ns, botOver: (g0.botOver || 0) + 0.30 * effL + ns * 1.05 };
  }

  // Size floor >= 37 for labels inside dense tiles keeps Chrome rendered glyph height >= 34 px.
  function blockGeomBase(b, T, mf, nums, bi, L) {
    const k = b.kind;
    const effL = L != null ? L : Math.max(mf, Math.min(56, Math.round(0.22 * T)));
    const sizeGap = 0.40 * effL;
    const KD = Ink.kindDraw && Ink.kindDraw(k);
    if (KD && KD.geom) { const gg = KD.geom(b, T, mf, { L: effL, sizeGap }); if (gg) return gg; }
    if (PIXEL_KINDS.has(k)) return { w: T, h: T, inX: 0, outX: T, topOver: 0, botOver: 0, tileT: T };
    if (k === 'unet') return { w: 1.4 * T, h: T, inX: 0.02 * T, outX: 1.38 * T, topOver: 0, botOver: 0, tileT: T };
    if (k === 'encoder' || k === 'decoder') {
      const vs = Math.max(mf, 36, Math.min(42, Math.round(0.16 * T)));
      return { w: 1.25 * T, h: T, inX: 0, outX: 1.25 * T, vs, sizeGap, topOver: 0, botOver: b.sizes ? (sizeGap + vs + 4) : 0, tileT: T };
    }
    if (k === 'layer') {
      const vs = Math.max(mf, 36, Math.min(40, Math.round(0.16 * T))), bh = 0.80 * T, bw = 0.30 * T;
      return { w: bw, h: bh, inX: 0, outX: bw, bw, nCells: 7, vs, sizeGap, topOver: 0, botOver: b.size != null ? (sizeGap + vs + 4) : 0, tileT: T };
    }
    if (k === 'op') {
      const ts = Math.max(mf, 37, Math.min(40, Math.round(0.18 * T))), pict = opPict(b.text);
      if (pict) {   // pictogram disc; the symbol line under it
        const r = Math.max(0.21 * T, 40), symW = 0.6 * ts * (pict === 'softmax' ? 7 : pict === 'relu' ? 4 : 1);
        const w = Math.max(0.42 * T, 2 * r + 0.04 * T, symW + 8), h = 2 * r;
        return { w, h, inX: w / 2 - r, outX: w / 2 + r, r, ts, pict, symGap: 0.30 * ts + 6, topOver: 0, botOver: 0.30 * ts + 6 + ts * 1.1, tileT: T };
      }
      const tw = b.text ? 0.68 * ts * b.text.length : 0;
      const r = Math.max(0.16 * T, b.text ? Math.hypot(tw * 0.5 + 10, ts * 0.5 + 6) : 0);
      const w = Math.max(0.36 * T, 2 * r + 0.04 * T), h = Math.max(0.36 * T, 2 * r);
      return { w, h, inX: w / 2 - r, outX: w / 2 + r, r, ts, topOver: 0, botOver: 0, tileT: T };
    }
    if (k === 'vector') {
      const vs = Math.max(mf, 36, Math.min(42, Math.round(0.16 * T)));
      const ch = Math.max(...b.values.map((_, j) => { const n = nums[`b${bi}_v${j}`]; return n.value.toFixed(n.dec).length; }));
      const w = Math.max(0.45 * T, ch * 0.54 * vs + 28), h = Math.max(T, b.values.length * (vs * 1.18) + 28);
      return { w, h, inX: 0, outX: w, vs, topOver: 0, botOver: 0, tileT: T };
    }
    if (k === 'bars' && b._style === 'whole') {   // one stacked bar of shares, names + values to its right
      // V5 W5 proportions: fonts may reach 52 px on a big tile; the card gets real padding (0.10 T across, 0.16 T
      // above / below the stacked bar) so the bar never fills the card edge to edge.
      const bs = Math.max(mf, 37, Math.min(52, Math.round(0.15 * T))), pad = Math.max(18, Math.round(0.10 * T)), n = b.names.length;
      const nameColW = Math.max(...b.names.map((s) => s.length)) * 0.74 * bs;
      const numColW = Math.max(...b.values.map((_, j) => { const nv = nums[`b${bi}_b${j}`]; return nv.value.toFixed(nv.dec).length; })) * 0.56 * bs;
      const barW = Math.max(64, 0.20 * T), leadW = 30, gapNV = Math.max(18, 0.5 * bs);
      const w = pad + barW + leadW + nameColW + gapNV + numColW + pad;
      const padY = Math.max(pad, Math.round(0.16 * T)), h = Math.max(T, n * bs * 1.32 + 2 * padY);
      const sumH = b._sum ? 0.40 * bs + bs * 1.15 : 0;
      return { w, h, inX: 0, outX: w, bs, pad, padY, barW, leadW, nameColW, gapNV, numColW, whole: true, topOver: 0, botOver: sumH, tileT: T };
    }
    if (k === 'bars') {
      const bs = Math.max(mf, 37, Math.min(52, Math.round(0.15 * T)));
      const padL = 24, padR = 24, padT = Math.max(14, Math.round(0.06 * T)), padB = padT;   // V5 W5: padded card
      const nameColW = Math.max(...b.names.map((s) => s.length)) * 0.74 * bs;
      const numColW = Math.max(...b.values.map((_, j) => { const n = nums[`b${bi}_b${j}`]; return n.value.toFixed(n.dec).length; })) * 0.56 * bs;
      const gap1 = Math.max(18, 0.48 * bs), gap2 = Math.max(16, 0.46 * bs);
      const otherW = padL + nameColW + gap1 + gap2 + numColW + padR;
      const w = Math.max(1.45 * T, otherW / 0.55);
      const trackX = padL + nameColW + gap1, trackW = w - otherW;
      const h = Math.max(T, b.names.length * Math.max(0.14 * T, bs) * 1.38 + padT + padB);
      const sumH = b._sum ? 0.40 * bs + bs * 1.15 : 0;
      return { w, h, inX: 0, outX: w, bs, padL, padR, padT, padB, trackX, trackW, topOver: 0, botOver: sumH, tileT: T };
    }
    if (k === 'tokens') {
      const ts = Math.max(mf, 37, Math.min(40, Math.round(0.16 * T)));
      const w = Math.max(0.85 * T, Math.max(...b.names.map((s) => s.length)) * 0.68 * ts + 84);
      const h = Math.max(0.84 * T, b.names.length * (ts * 1.48) + 18);
      return { w, h, inX: 0, outX: w, ts, topOver: 0, botOver: 0, tileT: T };
    }
    if (k === 'grid') {
      const gn = b.values.length, gs = Math.max(mf, 37, Math.min(40, Math.round(0.15 * T)));
      const rowW = b.rows ? Math.max(...b.rows.map((s) => s.length)) * 0.68 * gs + 20 : 0;
      const colH = b.cols ? gs + 16 : 0;
      const minCellW = b.cols ? Math.max(...b.cols.map((s) => s.length)) * 0.72 * gs + 1.15 * gs : 0;
      const minCellH = b.rows ? gs * 1.40 : 0;
      const w = Math.max(T, rowW + gn * minCellW + 16), h = Math.max(T, colH + gn * minCellH + 40);
      return { w, h, inX: 0, outX: w, gs, rowW, colH, padB: 30, topOver: 0, botOver: 0, tileT: T };
    }
    const tile = getTile(k);
    if (!tile) return { w: T, h: T, inX: 0, outX: T, topOver: 0, botOver: 0, tileT: T };
    const w = (tile.w || 1) * T, h = (tile.h || 1) * T;
    let inX = 0, outX = w;
    if ((k === 'net' || k === 'graph') && Array.isArray(b.layers) && b.layers.length >= 2) {
      const padX = clamp(w * 0.11, 16, 36);
      const L = b.layers.length, maxCol = Math.max(...b.layers);
      const iw = w - 2 * padX, ih = h - 2 * clamp(h * 0.11, 16, 36);
      const nr = clamp(Math.min(ih / (maxCol * 2.7), iw / (L * 3.4)), 7, 20);
      inX = padX - nr; outX = w - padX + nr;
    } else if (k === 'doc') {
      inX = 0.09 * w; outX = 0.91 * w;
    } else if (k === 'cell') {
      const R = b.phase === 'G2' ? 0.46 * T : b.phase === 'M' ? 0.50 * T : 0.40 * T;
      inX = w / 2 - R; outX = w / 2 + R;
    }
    return { w, h, inX, outX, topOver: 0, botOver: 0, tile, tileT: T };
  }

  function badgeRadius(mf) { return Math.max(40, mf) * 0.72 + 2; }

  // Framed blocks keep their badge on the lower-left frame corner; frameless blocks keep it OUTSIDE their ink box (>= 8 px air).
  function markOffset(col, m, mi, mf) {
    const k = m.b.kind, g = m.g, T = g.tileT || g.h, BR = badgeRadius(mf);
    const last = !col || mi === col.ms.length - 1;
    if (!last && FRAMED_KINDS.has(k)) return { dx: g.inX + 6, dy: g.h - 6 };
    if (PIXEL_KINDS.has(k)) return { dx: 12, dy: g.h };
    if (k === 'decoder') {
      const dx = Math.min(18, g.w * 0.12);
      const xRight = Math.min(g.w, dx + BR);
      const edgeY = g.h * (0.725 + 0.275 * (xRight / g.w));
      return { dx, dy: edgeY + BR + 18 };
    }
    if (k === 'encoder') {
      return { dx: Math.min(18, g.w * 0.12), dy: g.h + BR + 18 };
    }
    if (k === 'unet') return { dx: 0.07 * T, dy: 0.90 * g.h + BR + 18 };
    if (k === 'layer') return { dx: Math.min(14, g.bw / 2), dy: g.h + BR + 14 };
    if (k === 'op') return { dx: g.w / 2 - g.r * 0.45, dy: g.h / 2 + g.r + BR + 18 };
    if (k === 'bars') return { dx: 16, dy: g.h + BR + 14 };
    if (k === 'grid') return { dx: 6, dy: g.h };
    if (k === 'doc') return { dx: 0.09 * g.w, dy: 0.94 * g.h };
    if (k === 'vector') return { dx: 14, dy: g.h + BR + 14 };
    if (k === 'tokens') {
      const lastNm = m.b.names[m.b.names.length - 1] || '';
      const tagLeft = g.w / 2 - (0.34 * g.ts * lastNm.length + 34);
      const ry = m.b.names.length === 1 ? g.h / 2 : (g.h - g.ts * 0.58);
      return { dx: tagLeft - BR - 14, dy: Math.min(g.h, ry + 4) };
    }
    if (k === 'tally') {
      const total = clamp(Math.round(m.b.total || 1), 1, 40);
      const numSize = Math.max(34, mf || 34, Math.min(48, Math.round(T * 0.165)));
      if (total === 1) {
        const r = Math.max(2, m.b.unit === 'person' ? (0.60 * T) / 1.70 : 0.30 * T);
        const uw = clamp(r * 0.18, 2, 5), uOff = Math.min(3.5, r * 0.18);
        const yFirstRow = m.b.unit === 'person' ? -0.03 * r : 0;
        const halfX = (m.b.unit === 'person' ? 0.86 * r : r) + Math.max(uw / 2, uOff);
        const halfY = (m.b.unit === 'person' ? 0.88 * r : r) + Math.max(uw / 2, uOff);
        const widestLeft = g.w / 2 - halfX;
        const unitsBot = g.h / 2 + yFirstRow + halfY;
        return { dx: Math.max(widestLeft + 14, g.w * 0.24), dy: unitsBot + BR + 14 };
      }
      const yNum = T / 2 - numSize * 0.48, pad = Math.max(6, T * 0.04), gap = clamp(T * 0.05, 8, 16);
      const yTop = -T / 2 + pad, yBot = yNum - numSize * 0.54 - gap;
      const gridW = T - 2 * pad, gridH = yBot - yTop, maxCols = Math.min(8, total);
      let bestCols = 1, bestCell = 0;
      for (let c = 1; c <= maxCols; c++) {
        const cell = Math.min(gridW / c, gridH / Math.ceil(total / c));
        if (cell > bestCell + 0.01) { bestCell = cell; bestCols = c; }
      }
      const rowsN = Math.ceil(total / bestCols), cell = Math.max(8, bestCell);
      const r = total <= 4
        ? (m.b.unit === 'person' ? Math.min(cell * 0.42, (gridH * 0.88) / 1.70) : Math.min(cell * 0.39, gridH * 0.44))
        : (m.b.unit === 'person' ? Math.min(cell * 0.40, gridH * 0.38) : Math.min(cell * 0.38, gridH * 0.35));
      const uw = clamp(r * 0.18, 2, 5), uOff = Math.min(3.5, r * 0.18);
      const halfX = (m.b.unit === 'person' ? 0.86 * r : r) + Math.max(uw / 2, uOff);
      const halfY = (m.b.unit === 'person' ? 0.88 * r : r) + Math.max(uw / 2, uOff);
      const widestLeft = g.w / 2 - (bestCols * cell) / 2 + 0.5 * cell - halfX;
      const unitsBot = g.h / 2 + yTop + Math.max(0, (gridH - rowsN * cell) / 2) + (rowsN - 0.5) * cell + halfY;
      const totalLeft = g.w / 2 - (String(total).length * 0.56 * numSize) / 2;
      const dx = Math.min(widestLeft + 8, totalLeft - BR - 16);
      const dy = Math.max(unitsBot + BR + 12, T - numSize * 0.48);
      return { dx, dy };
    }
    if ((k === 'net' || k === 'graph') && Array.isArray(m.b.layers) && m.b.layers.length >= 2) {
      const layers = m.b.layers, Lc = layers.length, maxCol = Math.max(...layers);
      const padX = clamp(g.w * 0.11, 16, 36), padY = clamp(g.h * 0.11, 16, 36);
      const iw = g.w - 2 * padX, ih = g.h - 2 * padY;
      const nr = clamp(Math.min(ih / (maxCol * 2.7), iw / (Lc * 3.4)), 7, 20);
      const nodeW = clamp(T * 0.02, 3.2, 6), nodeOff = 8;
      const lowBot = g.h / 2 + ih / 2 + nr + Math.max(nodeW / 2, nodeOff);
      return { dx: padX, dy: lowBot + BR + 12 };
    }
    if (k === 'graph') {
      const nodes = Array.isArray(m.b.nodes) && m.b.nodes.length >= 2 ? m.b.nodes : [{}, {}, {}];
      const N = nodes.length, padX = clamp(g.w * 0.13, 18, 40), padY = clamp(g.h * 0.13, 18, 40);
      const iw = g.w - 2 * padX, ih = g.h - 2 * padY;
      const nr = clamp(Math.min(g.w, g.h) * (N <= 4 ? 0.088 : 0.072), 8, 22);
      const nodeW = clamp(T * 0.02, 3.2, 6), nodeOff = 8;
      const coords = nodes.map((nd, i) => {
        if (nd && Array.isArray(nd.at) && nd.at.length === 2) {
          return [(clamp(nd.at[0], 0, 1) - 0.5) * iw, (clamp(nd.at[1], 0, 1) - 0.5) * ih];
        }
        const ang = (-90 + (360 * i) / N) * (Math.PI / 180);
        return [iw * 0.44 * Math.cos(ang), ih * 0.44 * Math.sin(ang)];
      });
      const minX = Math.min(...coords.map((c) => c[0])) - nr - nodeW / 2;
      const maxY = Math.max(...coords.map((c) => c[1])) + nr + Math.max(nodeW / 2, nodeOff);
      return { dx: g.w / 2 + minX, dy: g.h / 2 + maxY + BR + 12 };
    }
    if (k === 'line') {
      const H = g.h, numSize = Math.max(34, mf || 34, Math.min(44, Math.round(T * 0.145)));
      return { dx: Math.max(8, T * 0.045) - BR - 12, dy: H - numSize * 0.46 };
    }
    if (k === 'table') return { dx: 12, dy: g.h + BR + 12 };
    if (k === 'curve') return { dx: 0.10 * T, dy: g.h - 0.11 * T + 14 + BR + 10 };
    if (k === 'vessel') {
      const lip = clamp(g.w * 0.085, 7, 16), padY = clamp(g.h * 0.07, 10, 20);
      return { dx: lip - BR - 12, dy: g.h - padY - BR * 0.35 };
    }
    if (k === 'cell') {
      const R = m.b.phase === 'G2' ? 0.46 * T : m.b.phase === 'M' ? 0.30 * T : 0.40 * T;
      return { dx: g.w / 2 - R * 0.7, dy: g.h / 2 + R * 1.05 + BR + 12 };
    }
    return { dx: 14, dy: g.h + BR + 12 };
  }

  function nameYOf(topEdge, L) { return topEdge - L * 0.90; }

  function measureRow(rowCols, blocks, nums, T, mf, L, dir, isOrdered) {
    const pad = 0.06 * T, BR = badgeRadius(mf);
    const cols = rowCols.map((cIdx) => {
      const ms = cIdx.map((bi) => ({ bi, b: blocks[bi], g: blockGeom(blocks[bi], T, mf, nums, bi, L) }));
      const w = Math.max(...ms.map((m) => m.g.w));
      const offY = [0];
      for (let i = 1; i < ms.length; i++) {
        const prev = ms[i - 1], cur = ms[i];
        const prevMark = markOffset({ ms }, prev, i - 1, mf);
        const prevMarkBot = isOrdered ? 0 : Math.max(0, (prevMark.dy - prev.g.h) + BR + 0.35 * L);
        const prevSizeBot = prev.g.botOver ? (prev.g.botOver + 0.35 * L) : 0;
        const clearUnderPrev = Math.max(0.9 * L, prevMarkBot, prevSizeBot);
        const nameSpace = cur.b.name ? (clearUnderPrev + L + 0.45 * L) : Math.max(0.5 * T, prevMarkBot, prevSizeBot);
        const gapY = Math.max(0.5 * T, nameSpace + cur.g.topOver);
        offY.push(offY[i - 1] + prev.g.h / 2 + gapY + cur.g.h / 2);
      }
      const mid = offY[ms.length - 1] / 2;
      ms.forEach((m, k) => { m.dy = offY[k] - mid; });
      const topExtent = ms[0].g.h / 2 - ms[0].dy + ms[0].g.topOver + (ms[0].b.name ? L * 1.40 : 0);
      const lastK = ms.length - 1, lm = ms[lastK];
      const { dy: ldy } = markOffset({ ms }, lm, lastK, mf);
      const lmBot = lm.dy + lm.g.h / 2 + lm.g.botOver;
      const botExtent = isOrdered ? lmBot : Math.max(lmBot, lm.dy - lm.g.h / 2 + ldy + BR);
      const maxAbsDy = Math.max(...ms.map((m) => Math.abs(m.dy)));
      return { cIdx, ms, w, h: topExtent + botExtent, topExtent, botExtent, dir, maxAbsDy };
    });
    const ordered = dir > 0 ? cols : [...cols].reverse();
    const singles = cols.filter((c) => c.ms.length === 1);
    const singleTop = singles.length ? Math.max(...singles.map((c) => c.ms[0].g.h / 2 + c.ms[0].g.topOver)) : 0;
    const hasSingleName = singles.some((c) => c.ms[0].b.name);
    const topOver = Math.max(
      hasSingleName ? singleTop + L * 1.40 : singleTop,
      ...cols.filter((c) => c.ms.length > 1).map((c) => c.topExtent),
    );
    const botOver = Math.max(...cols.map((c) => c.botExtent));
    const markLeftOf = (c) => (isOrdered ? 0 : c.ms.reduce((mx, m, mi) => {
      const { dx } = markOffset(c, m, mi, mf), xOff = (c.w - m.g.w) / 2 + dx;
      return Math.max(mx, BR - xOff);
    }, 0));
    const minGaps = [];
    for (let i = 1; i < ordered.length; i++) {
      const a = ordered[i - 1], b = ordered[i], isFork = a.ms.length > 1 || b.ms.length > 1;
      let g = isFork ? 0.85 * T : 0.60 * T;
      if (isFork) g = Math.max(g, Math.max(a.maxAbsDy, b.maxAbsDy) + 2 * pad + 2);
      g = Math.max(g, markLeftOf(b) + 0.30 * L);
      minGaps.push(g);
    }
    const minBodyW = ordered.reduce((s, c) => s + c.w, 0) + minGaps.reduce((s, g) => s + g, 0);
    const nw = (c) => (c.ms[0].b.name ? 0.68 * L * c.ms[0].b.name.length : 0);
    const first = ordered[0], last = ordered[ordered.length - 1];
    const padL = Math.max(markLeftOf(first), (nw(first) - first.w) / 2);
    const padR = Math.max(0, (nw(last) - last.w) / 2);
    return { cols, ordered, singleTop, minGaps, minBodyW, padL, padR, totalW: minBodyW + padL + padR, topOver, botOver, h: topOver + botOver, markLeftOf };
  }

  function twoRowSlots(r0, r1) {
    const K = r0.ordered.length;
    const s0 = r0.ordered.map((_, j) => j);
    const s1 = r1.ordered.length === K ? r1.ordered.map((_, j) => j) : r1.ordered.length === 1 ? [0] : [0, K - 1];
    return { K, s0, s1 };
  }

  function twoRowPitchBounds(r0, r1, T, L) {
    const { K, s0, s1 } = twoRowSlots(r0, r1);
    const nw = (c) => (c.ms[0].b.name ? 0.68 * L * c.ms[0].b.name.length : 0);
    let minPitch = 0;
    const checkRow = (row, slots) => {
      for (let i = 1; i < row.ordered.length; i++) {
        const a = row.ordered[i - 1], b = row.ordered[i], dSlots = slots[i] - slots[i - 1];
        const minGap = row.dir > 0 ? row.minGaps[i - 1] : row.minGaps[i - 1];
        const byBody = (a.w / 2 + b.w / 2 + minGap) / dSlots;
        const byName = a.ms.length === 1 && b.ms.length === 1 && a.ms[0].b.name && b.ms[0].b.name
          ? (0.5 * (nw(a) + nw(b)) + 1.05 * L) / dSlots : 0;
        minPitch = Math.max(minPitch, byBody, byName);
      }
    };
    checkRow(r0, s0); checkRow(r1, s1);
    const first0 = r0.ordered[0], first1 = r1.ordered[0];
    const last0 = r0.ordered[r0.ordered.length - 1], last1 = r1.ordered[r1.ordered.length - 1];
    const leftExt = Math.max(
      first0.w / 2 + r0.markLeftOf(first0), nw(first0) / 2,
      first1.w / 2 + r1.markLeftOf(first1), nw(first1) / 2,
    );
    const rightExt = Math.max(
      last0.w / 2 + 0.56 * T, nw(last0) / 2,
      last1.w / 2 + 0.56 * T, nw(last1) / 2,
    );
    return { K, s0, s1, minPitch, leftExt, rightExt };
  }

  function arrange(cols, blocks, nums, box, mf, mode, isOrdered) {
    const inner = { x: box.x + 12, y: box.y + 12, w: Math.max(10, box.w - 24), h: Math.max(10, box.h - 24) };
    const rowGapOf = (L) => 1.25 * L;
    const solveFor = (twoRows) => {
      const fits = (T) => {
        const L = Math.max(mf, Math.min(56, Math.round(0.22 * T)));
        if (!twoRows) {
          const r = measureRow(cols, blocks, nums, T, mf, L, 1, isOrdered);
          return r.totalW <= inner.w && r.h <= inner.h;
        }
        const sp = Math.ceil(cols.length / 2);
        const r0 = measureRow(cols.slice(0, sp), blocks, nums, T, mf, L, 1, isOrdered);
        const r1 = measureRow(cols.slice(sp), blocks, nums, T, mf, L, -1, isOrdered);
        const bnd = twoRowPitchBounds(r0, r1, T, L);
        const minW = bnd.leftExt + Math.max(0, bnd.K - 1) * bnd.minPitch + bnd.rightExt;
        return minW <= inner.w && (r0.h + rowGapOf(L) + r1.h) <= inner.h;
      };
      // V5 W5 proportions: alone on the stage (1-2 columns) the tile may grow to 460 px; otherwise 330 px.
      const cap = cols.length <= 2 ? 460 : 330;
      let lo = 60, hi = cap;
      if (!fits(lo)) return 0;
      for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
      return Math.min(cap, lo);
    };
    const T1 = mode === 'loop' ? 0 : solveFor(false);
    const T2 = mode === 'row' || cols.length < 4 ? 0 : solveFor(true);
    // Two rows when they make the blocks clearly bigger, or, from 5 blocks, when they keep them as big: the drawing
    // then uses the box's height as well as its width instead of one thin row (cards/slot.md, rule 5).
    const twoRows = mode === 'loop' ? cols.length >= 4
      : (mode === 'row' ? false : (T2 >= 1.15 * T1 || (cols.length >= 5 && T2 >= 0.95 * T1)));
    const T = twoRows ? T2 : T1;
    return { inner, T1, T2, twoRows, T };
  }

  function placeRow(row, xStart, cy, gaps, L) {
    let x = xStart;
    row.cy = cy;
    row.nameY = nameYOf(cy - row.singleTop, L);
    row.ordered.forEach((col, ci) => {
      if (ci > 0) x += gaps[ci - 1];
      col.x = x; col.cx = x + col.w / 2;
      col.ms.forEach((m) => { m.x = col.cx - m.g.w / 2; m.cy = cy + m.dy; m.y = m.cy - m.g.h / 2; m.flip = col.dir < 0; });
      x += col.w;
    });
  }

  function placeRowSlots(row, slots, cx0, pitch, cy, L) {
    row.cy = cy;
    row.nameY = nameYOf(cy - row.singleTop, L);
    row.ordered.forEach((col, ci) => {
      col.cx = cx0 + slots[ci] * pitch;
      col.x = col.cx - col.w / 2;
      col.ms.forEach((m) => { m.x = col.cx - m.g.w / 2; m.cy = cy + m.dy; m.y = m.cy - m.g.h / 2; m.flip = col.dir < 0; });
    });
  }

  // ---------- hub arrangement ----------
  function rectDist(a, b) {
    const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
    const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
    return Math.hypot(dx, dy);
  }
  function rayExit(cx, cy, ux, uy, box) {
    const tx = ux > 1e-9 ? (box.x + box.w - cx) / ux : ux < -1e-9 ? (box.x - cx) / ux : Infinity;
    const ty = uy > 1e-9 ? (box.y + box.h - cy) / uy : uy < -1e-9 ? (box.y - cy) / uy : Infinity;
    return Math.min(tx, ty);
  }
  function segHitsRect(x0, y0, x1, y1, r) {
    let t0 = 0, t1 = 1;
    const dx = x1 - x0, dy = y1 - y0;
    for (const [p, q] of [[-dx, x0 - r.x], [dx, r.x + r.w - x0], [-dy, y0 - r.y], [dy, r.y + r.h - y0]]) {
      if (p === 0) { if (q < 0) return false; } else {
        const t = q / p;
        if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
        else { if (t < t0) return false; if (t < t1) t1 = t; }
      }
    }
    return t0 <= t1;
  }

  function solveHub(blocks, nums, box, mf, isOrdered) {
    const inner = { x: box.x + 12, y: box.y + 12, w: Math.max(10, box.w - 24), h: Math.max(10, box.h - 24) };
    const CX = box.x + box.w / 2, CY = box.y + box.h / 2, BR = badgeRadius(mf);
    const M = blocks.length - 1, nL = Math.ceil(M / 2);
    const leftIdx = Array.from({ length: nL }, (_, j) => 1 + j);
    const rightIdx = Array.from({ length: M - nL }, (_, j) => 1 + nL + j);

    const evalAt = (T) => {
      const L = Math.max(mf, Math.min(56, Math.round(0.22 * T)));
      const cg = blockGeom(blocks[0], 1.3 * T, mf, nums, 0, L);
      const cnw = blocks[0].name ? 0.68 * L * blocks[0].name.length : 0;
      const cBody = { x: CX - cg.w / 2, y: CY - cg.h / 2, w: cg.w, h: cg.h };
      const cName = blocks[0].name ? { x: CX - cnw / 2, y: CY - cg.h / 2 - cg.topOver - L * 1.36, w: cnw, h: L * 0.92 } : null;
      const cFull = {
        x: Math.min(cBody.x, cName ? cName.x : CX),
        y: cName ? cName.y : cBody.y - cg.topOver,
        w: Math.max(cg.w, cnw),
        h: cBody.y + cBody.h + cg.botOver - (cName ? cName.y : cBody.y - cg.topOver),
      };
      if (cFull.y < inner.y || cFull.y + cFull.h > inner.y + inner.h) return null;

      const oMeta = blocks.slice(1).map((b, k) => {
        const bi = k + 1, g = blockGeom(b, T, mf, nums, bi, L);
        const mo = markOffset(null, { b, g }, bi, mf);
        const nw = b.name ? 0.68 * L * b.name.length : 0;
        return { bi, b, g, mo, nw };
      });
      const colYs = (idxs) => {
        if (idxs.length === 1) return [CY];
        const first = oMeta[idxs[0] - 1], last = oMeta[idxs[idxs.length - 1] - 1];
        const topNeed = first.g.h / 2 + first.g.topOver + (first.b.name ? L * 1.40 : 0);
        const botNeed = Math.max(last.g.h / 2 + last.g.botOver, isOrdered ? 0 : (last.mo.dy - last.g.h / 2 + BR));
        const y0 = inner.y + topNeed + 0.5, y1 = inner.y + inner.h - botNeed - 0.5;
        if (y1 <= y0) return null;
        return idxs.map((_, j) => y0 + (j / (idxs.length - 1)) * (y1 - y0));
      };
      const lYs = colYs(leftIdx), rYs = colYs(rightIdx);
      if (!lYs || !rYs) return null;

      const maxHalfL = Math.max(...leftIdx.map((bi) => {
        const o = oMeta[bi - 1];
        return Math.max(o.g.w / 2, o.nw / 2, isOrdered ? 0 : (o.g.w / 2 + BR - o.mo.dx));
      }));
      const maxHalfR = Math.max(...rightIdx.map((bi) => {
        const o = oMeta[bi - 1];
        return Math.max(o.g.w / 2, o.nw / 2, isOrdered ? 0 : (o.mo.dx + BR - o.g.w / 2));
      }));
      const maxD = Math.min(CX - inner.x - maxHalfL, inner.x + inner.w - CX - maxHalfR) - 0.5;
      if (maxD <= 0) return null;

      const checkD = (D) => {
        const pos = new Array(blocks.length);
        const cMo = markOffset(null, { b: blocks[0], g: cg }, 0, mf);
        pos[0] = {
          bi: 0, b: blocks[0], g: cg, cx: CX, cy: CY, x: cBody.x, y: cBody.y,
          body: cBody, name: cName, full: cFull,
          mark: { x: cBody.x + cMo.dx - BR, y: cBody.y + cMo.dy - BR, w: 2 * BR, h: 2 * BR, cx: cBody.x + cMo.dx, cy: cBody.y + cMo.dy },
        };
        const addCol = (idxs, xs, ys) => idxs.forEach((bi, j) => {
          const o = oMeta[bi - 1], ox = xs, oy = ys[j];
          const body = { x: ox - o.g.w / 2, y: oy - o.g.h / 2, w: o.g.w, h: o.g.h };
          const name = o.b.name ? { x: ox - o.nw / 2, y: oy - o.g.h / 2 - o.g.topOver - L * 1.36, w: o.nw, h: L * 0.92 } : null;
          const full = {
            x: Math.min(body.x, name ? name.x : ox),
            y: name ? name.y : body.y - o.g.topOver,
            w: Math.max(o.g.w, o.nw),
            h: body.y + body.h + o.g.botOver - (name ? name.y : body.y - o.g.topOver),
          };
          const mx = body.x + o.mo.dx, my = body.y + o.mo.dy;
          const mark = { x: mx - BR, y: my - BR, w: 2 * BR, h: 2 * BR, cx: mx, cy: my };
          pos[bi] = { bi, b: o.b, g: o.g, cx: ox, cy: oy, x: body.x, y: body.y, body, name, full, mark };
        });
        addCol(leftIdx, CX - D, lYs);
        addCol(rightIdx, CX + D, rYs);

        for (const it of pos) {
          if (it.full.x < inner.x - 0.5 || it.full.x + it.full.w > inner.x + inner.w + 0.5 || it.full.y < inner.y - 0.5 || it.full.y + it.full.h > inner.y + inner.h + 0.5) {
            return { ok: false, reason: 'bounds' };
          }
          if (!isOrdered && (it.mark.x < inner.x - 0.5 || it.mark.x + it.mark.w > inner.x + inner.w + 0.5 || it.mark.y < inner.y - 0.5 || it.mark.y + it.mark.h > inner.y + inner.h + 0.5)) {
            return { ok: false, reason: 'bounds' };
          }
        }
        for (let i = 0; i < pos.length; i++) {
          for (let j = i + 1; j < pos.length; j++) {
            if (rectDist(pos[i].full, pos[j].full) < 0.60 * T) return { ok: false, reason: 'close' };
            if (!isOrdered && Math.max(0, Math.hypot(
              Math.max(0, pos[j].full.x - pos[i].mark.cx, pos[i].mark.cx - (pos[j].full.x + pos[j].full.w)),
              Math.max(0, pos[j].full.y - pos[i].mark.cy, pos[i].mark.cy - (pos[j].full.y + pos[j].full.h))
            ) - BR) < 0.30 * L - 1) return { ok: false, reason: 'markClear' };
            if (!isOrdered && Math.max(0, Math.hypot(
              Math.max(0, pos[i].full.x - pos[j].mark.cx, pos[j].mark.cx - (pos[i].full.x + pos[i].full.w)),
              Math.max(0, pos[i].full.y - pos[j].mark.cy, pos[j].mark.cy - (pos[i].full.y + pos[i].full.h))
            ) - BR) < 0.30 * L - 1) return { ok: false, reason: 'markClear' };
          }
        }

        const segPtDist = (ax, ay, bx, by, px, py) => {
          const dx = bx - ax, dy = by - ay, d2 = dx * dx + dy * dy;
          const u = d2 > 1e-9 ? clamp(((px - ax) * dx + (py - ay) * dy) / d2, 0, 1) : 0;
          return Math.hypot(px - (ax + u * dx), py - (ay + u * dy));
        };
        const pad = 0.06 * T, links = [];
        for (let k = 1; k < pos.length; k++) {
          const o = pos[k], dx = o.cx - CX, dy = o.cy - CY, dist = Math.hypot(dx, dy) || 1, ux = dx / dist, uy = dy / dist;
          const d0 = rayExit(CX, CY, ux, uy, cBody) + pad;
          const d1 = rayExit(o.cx, o.cy, -ux, -uy, o.body) + pad;
          const alen = dist - d0 - d1;
          if (alen < 0.50 * T) return { ok: false, reason: 'tooShort' };
          if (alen > 1.60 * T) return { ok: false, reason: 'tooLong' };
          const cPt = [CX + ux * d0, CY + uy * d0], oPt = [o.cx - ux * d1, o.cy - uy * d1];
          for (const it of pos) {
            if (it.name) {
              const exp = { x: it.name.x - 8, y: it.name.y - 8, w: it.name.w + 16, h: it.name.h + 16 };
              if (segHitsRect(cPt[0], cPt[1], oPt[0], oPt[1], exp)) return { ok: false, reason: 'hitName' };
            }
            if (segPtDist(cPt[0], cPt[1], oPt[0], oPt[1], it.mark.cx, it.mark.cy) < BR + 4) {
              return { ok: false, reason: 'hitMark' };
            }
          }
          links.push({ bi: o.bi, cPt, oPt });
        }
        return { ok: true, T, L, D, items: pos, links };
      };

      const atMax = checkD(maxD);
      if (atMax.ok) return atMax;
      if (atMax.reason === 'tooLong' || atMax.reason === 'hitMark' || atMax.reason === 'hitName') {
        let loD = 0.5 * T, hiD = maxD, bestSol = null;
        for (let s = 0; s <= 40; s++) {
          const candD = maxD - (s / 40) * (maxD - 0.5 * T);
          const r = checkD(candD);
          if (r.ok) { bestSol = r; loD = candD; hiD = Math.min(maxD, candD + (maxD - 0.5 * T) / 40); break; }
        }
        if (bestSol) {
          for (let it = 0; it < 16; it++) {
            const mD = (loD + hiD) / 2;
            const r = checkD(mD);
            if (r.ok) { loD = mD; bestSol = r; } else hiD = mD;
          }
          return bestSol;
        }
      }
      return null;
    };

    const STEPS = [330, 300, 270, 240, 215, 195, 180, 170, 155, 140, 120, 90, 60];
    let lo = 0, hi = 330;
    for (let si = 0; si < STEPS.length; si++) {
      if (evalAt(STEPS[si])) { lo = STEPS[si]; hi = si > 0 ? STEPS[si - 1] : 330; break; }
    }
    if (!lo) return null;
    for (let i = 0; i < 20; i++) {
      const m = (lo + hi) / 2;
      if (evalAt(m)) lo = m; else hi = m;
    }
    return evalAt(lo);
  }

  function drawPixels(S, bx, by, T, N, vals, colFn, p) {
    const cell = T / N, cols = Math.ceil(p * N);
    for (let c = 0; c < cols; c++) {
      const cp = clamp(p * N - c, 0, 1);
      for (let r = 0; r < N; r++) {
        const info = colFn(vals[r][c], r, c);
        if (!info || info.a <= 0.005) continue;
        const x = bx + c * cell, y = by + r * cell;
        S.poly([[x - 0.3, y - 0.3], [x + cell + 0.3, y - 0.3], [x + cell + 0.3, y + cell + 0.3], [x - 0.3, y + cell + 0.3]],
          { c: info.c, fc: info.c, fill: 'solid', w: 0, off: false, wobble: 0, sharp: true, fillAlpha: info.a * cp });
      }
    }
  }

  function drawTile(S, m, scene, main, qb, qin, focused, lp) {
    const { b, g, x, y } = m, T = g.w, N = scene.N, cell = T / N;
    const inner = () => {
      if (b.kind === 'image') {
        drawPixels(S, x, y, T, N, b.soft ? scene.soft : scene.grey, (v) => ({ c: 'ink', a: v }), qin);
      } else if (b.kind === 'map') {
        drawPixels(S, x, y, T, N, scene.map, (v) => (v > 0 ? { c: 'c4', a: 0.14 + 0.72 * v } : null), qin);
        if (b.peaks && qin > 0.72) {
          const pp = clamp((qin - 0.72) / 0.28, 0, 1);
          scene.ids.forEach((id) => {
            const [pr, pc] = scene.peaks[id];
            const px = x + (pc + 0.5) * cell, py = y + (pr + 0.5) * cell, prd = Math.max(4, cell * 0.35 * pp);
            if (typeof S.pip === 'function') S.pip(px, py, prd, { c: 'c3', seed: 240 + pr * 17 + pc });
            else S.circle(px, py, prd, { c: 'ink', fc: 'c3', fill: 'crayon', w: 2, off: false });
          });
        }
      } else if (b.kind === 'field') {
        if (qin > 0.02) {
          for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
            const f = scene.field[r][c];
            if (!f) continue;
            const cx = x + (c + 0.5) * cell, cy = y + (r + 0.5) * cell, [vx, vy] = f.v, mag = Math.hypot(vx, vy);
            if (mag < 1e-4) {
              const fr = Math.max(3, cell * 0.16 * qin);
              if (typeof S.pip === 'function') S.pip(cx, cy, fr, { c: f.col, seed: 280 + r * 17 + c });
              else S.circle(cx, cy, fr, { c: f.col, fc: f.col, fill: 'crayon', w: 0, off: false });
              continue;
            }
            const len = mag * cell * qin, ux = vx / mag, uy = vy / mag;
            const x0 = cx - ux * len * 0.45, y0 = cy - uy * len * 0.45, x1 = cx + ux * len * 0.55, y1 = cy + uy * len * 0.55;
            const sw = Math.max(2, cell * 0.14), hl = Math.min(len * 0.45, cell * 0.28), hs = hl * 0.65;
            S.line(x0, y0, x1, y1, { c: f.col, w: sw, wobble: 0 });
            if (hl > 1.5) {
              S.line(x1 - ux * hl - uy * hs, y1 - uy * hl + ux * hs, x1, y1, { c: f.col, w: sw, wobble: 0 });
              S.line(x1 - ux * hl + uy * hs, y1 - uy * hl - ux * hs, x1, y1, { c: f.col, w: sw, wobble: 0 });
            }
          }
        }
      } else {
        const k = scene.contours.length, prog = qin * k;
        scene.contours.forEach((obj, oi) => {
          const op = clamp(prog - oi, 0, 1);
          if (op <= 0.01) return;
          for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (scene.labels[r][c] === obj.id) {
            const px = x + c * cell, py = y + r * cell;
            S.poly([[px - 0.3, py - 0.3], [px + cell + 0.3, py - 0.3], [px + cell + 0.3, py + cell + 0.3], [px - 0.3, py + cell + 0.3]],
              { c: obj.col, fc: obj.col, fill: 'solid', w: 0, off: false, wobble: 0, sharp: true, fillAlpha: 0.88 * Math.min(1, op * 1.4) });
          }
          if (op > 0.35) {
            const oa = clamp((op - 0.35) / 0.5, 0, 1);
            obj.loops.forEach((lpPts) => S.poly(lpPts.map(([u, v]) => [x + u * cell, y + v * cell]), { c: 'ink', fill: null, w: 'mark', sharp: true, wobble: 0.35, a: oa }));
          }
        });
      }
    };
    if (focused) S.dim(false, inner); else inner();
    S.g({ live: lp }, () => S.rect(x, y, T, T, { c: 'ink', fill: null, w: 'mark', draw: qb }));
  }

  // A framed data card (bars, grid): the Soft Pastel plot stock when the engine has it, else the faint felt card.
  function card(S, x, y, w, h, qb, lp, bi) {
    if (typeof S.plotBox === 'function') {
      if (qb > 0.002) S.plotBox(x, y, w, h, { a: Math.min(1, qb * 1.4), seed: 40 + bi });
      return;
    }
    S.g({ live: lp }, () => S.rect(x, y, w, h, { c: 'ink', fc: 'ink', fill: 'solid', fillAlpha: 0.035, off: false, w: 'mark', draw: qb }));
  }

  // The op pictogram in 4B pencil: + and x as two strokes, ReLU as its hinge, softmax as three small wax bars.
  function drawOpGlyph(S, pict, cx, cy, r, a) {
    const k = r * 0.46, w = Math.max(5, r * 0.08);
    S.g({ pen: '4b' }, () => {
      if (pict === 'add') {
        S.line(cx - k, cy, cx + k, cy, { c: 'ink', w, a });
        S.line(cx, cy - k, cx, cy + k, { c: 'ink', w, a });
      } else if (pict === 'mul') {
        const d = k * 0.78;
        S.line(cx - d, cy - d, cx + d, cy + d, { c: 'ink', w, a });
        S.line(cx - d, cy + d, cx + d, cy - d, { c: 'ink', w, a });
      } else if (pict === 'relu') {
        S.path([[cx - k * 1.1, cy + k * 0.5], [cx - k * 0.05, cy + k * 0.5], [cx + k * 1.05, cy - k * 0.75]], { c: 'ink', w, a, sharp: true });
        S.line(cx - k * 1.1, cy + k * 0.78, cx + k * 1.1, cy + k * 0.78, { c: 'mute', w: Math.max(2.5, w * 0.5), a });
      } else if (pict === 'softmax') {
        const bw = k * 0.5, base = cy + k * 0.72, hs = [0.55, 1.35, 0.85];
        hs.forEach((hh, j) => {
          const bx = cx + (j - 1) * bw * 1.45 - bw / 2, top = base - hh * k;
          const pts = [[bx, top], [bx + bw, top], [bx + bw, base], [bx, base]];
          if (typeof S.crayon === 'function') S.crayon(pts, { c: j === 1 ? 'c3' : 'ink', a, seed: 950 + j });
          S.rect(bx, top, bw, base - top, { c: 'ink', fill: null, w: Math.max(3, w * 0.6), a });
        });
        S.line(cx - k * 1.15, base, cx + k * 1.15, base, { c: 'ink', w: Math.max(3, w * 0.6), a });
      }
    });
  }

  // bars: rows (name, wax bar, value) or one stacked whole; both on a card, both in the class colours BAR_CATS.
  function drawBars(S, b, bi, g, x, y, T, qb, qin, focused, lp) {
    const k = b.names.length, maxV = Math.max(...b.values, 1e-9), maxIdx = b.values.indexOf(Math.max(...b.values));
    const keep = (fn) => (focused ? S.dim(false, fn) : fn());
    card(S, x, y, g.w, g.h, qb, lp, bi);
    const sumLine = (cx, top) => {   // "sum = 1.00" under the card: math sign, the number through S.val
      if (!b._sum || qin < 0.9) return;
      const a = clamp((qin - 0.9) / 0.1, 0, 1), sy = top + 0.40 * g.bs + g.bs * 0.55;
      const nv = 0.56 * g.bs * 4, sw = 1.6 * g.bs, x0 = cx - (sw + 10 + nv) / 2;
      if (typeof S.math === 'function') S.math(x0 + sw, sy, '\\textstyle\\sum =', { size: g.bs, c: 'ink', anchor: 'end', a, live: lp });
      else S.label(x0 + sw, sy, 'sum =', { size: g.bs, c: 'ink', anchor: 'end', preserveCase: true, a, live: lp });
      S.val(`b${bi}_sum`, x0 + sw + 10, sy, { size: g.bs, c: g.whole ? 'c3' : 'ink', anchor: 'start', a, live: lp });
    };
    if (g.whole) {
      const bx = x + g.pad, top = y + g.padY, H = g.h - 2 * g.padY, sum = b.values.reduce((s, v) => s + v, 0) || 1;
      const lx = bx + g.barW + g.leadW, vx = lx + g.nameColW + g.gapNV;
      // Slices bottom-up in name order (the first name at the foot of the bar), heights by share of the sum.
      let acc = 0;
      const sl = b.values.map((v, j) => { const h = (H * v) / sum, s = { y1: top + H - acc, y0: top + H - acc - h, mid: top + H - acc - h / 2 }; acc += h; return s; });
      const step = g.bs * 1.28, ly = sl.map((s) => s.mid);
      // label lines: keep >= step apart, inside the bar's height (push up from the foot, then down from the top)
      for (let j = 1; j < k; j++) ly[j] = Math.min(ly[j], ly[j - 1] - step);
      if (ly[k - 1] < top + g.bs * 0.6) { ly[k - 1] = top + g.bs * 0.6; for (let j = k - 2; j >= 0; j--) ly[j] = Math.max(ly[j], ly[j + 1] + step); }
      const grow = Math.max(qb * 0.3, qin);
      const body = () => {
        sl.forEach((s, j) => {
          const bp = clamp(grow * k - j, 0, 1);
          if (bp <= 0.01) return;
          const y0 = s.y1 - (s.y1 - s.y0) * bp, pts = [[bx, y0], [bx + g.barW, y0], [bx + g.barW, s.y1], [bx, s.y1]];
          if (typeof S.crayon === 'function') S.crayon(pts, { c: BAR_CATS[j % BAR_CATS.length], seed: 600 + bi * 11 + j });
          else S.rect(bx, y0, g.barW, s.y1 - y0, { c: 'ink', fc: BAR_CATS[j % BAR_CATS.length], fill: 'crayon', w: 0, off: false });
          if (j > 0 && bp > 0.98) S.line(bx, s.y1, bx + g.barW, s.y1, { c: 'ink', w: 3 });
          const a = clamp((bp - 0.5) / 0.5, 0, 1);
          if (a <= 0.01) return;
          const best = j === maxIdx;
          S.path([[bx + g.barW + 6, s.mid], [bx + g.barW + 14, s.mid], [lx - 10, ly[j]]], { c: best ? 'c3' : 'mute', w: 'guide', a, sharp: true });
          S.label(lx, ly[j], b.names[j], { size: g.bs, c: 'ink', anchor: 'start', _kind: 'cell', a });
          S.val(`b${bi}_b${j}`, vx, ly[j], { size: g.bs, c: best ? 'c3' : 'ink', anchor: 'start', a });
        });
        if (grow > 0.02) S.g({ pen: '4b' }, () => S.rect(bx, top, g.barW, H, { c: 'ink', fill: null, w: 'mark', a: Math.min(1, qb * 1.6) }));
        sumLine(x + g.w / 2, y + g.h);   // the sum line centres under the whole card
      };
      if (lp) S.g({ live: lp }, () => keep(body)); else keep(body);
      return;
    }
    const trackX0 = x + g.trackX, bh = Math.max(24, 0.11 * T), wax = typeof S.bar === 'function';
    const rowsFn = () => {
      b.names.forEach((nm, j) => {
        const bp = clamp(Math.max(qb * 0.3, qin) * k - j, 0, 1);
        if (bp <= 0.01) return;
        const ry = y + g.padT + ((j + 0.5) / k) * (g.h - g.padT - g.padB), best = j === maxIdx;
        S.label(x + g.padL, ry, nm, { size: g.bs, c: 'ink', anchor: 'start', _kind: 'cell', a: Math.min(1, bp * 1.6) });
        if (wax) {
          S.bar(trackX0, ry - bh / 2, g.trackW, bh, (b.values[j] / maxV) * bp, { c: BAR_CATS[j % BAR_CATS.length], ticks: false, live: lp, a: Math.min(1, bp * 1.6) });
        } else {
          const bw = Math.max(8, g.trackW * (b.values[j] / maxV) * bp);
          S.rect(trackX0, ry - bh / 2, g.trackW, bh, { c: 'mute', fc: 'mute', fill: 'solid', fillAlpha: 0.09 * Math.min(1, bp * 1.4), w: 0, off: false, r: 2 });
          S.rect(trackX0, ry - bh / 2, bw, bh, { c: 'ink', fc: BAR_CATS[j % BAR_CATS.length], fill: 'crayon', w: 'mark', r: 2, off: false });
        }
        if (bp > 0.65) {
          S.val(`b${bi}_b${j}`, x + g.w - g.padR, ry, { size: g.bs, c: best ? 'c3' : 'ink', anchor: 'end', a: clamp((bp - 0.65) / 0.35, 0, 1) });
        }
      });
      sumLine(x + g.w / 2, y + g.h);
    };
    keep(rowsFn);
  }

  function drawBlock(S, m, bi, T, main, scene, subject, mf, focused, lp, p, qb, qin) {
    const { b, g, x, y, cy } = m, cx = x + g.w / 2;
    if (g.tile) {
      const qTile = bi === 0 ? clamp(p, 0, 1) : clamp((p - 0.22) / 0.78, 0, 1);
      if (qTile <= 0.002) return;
      const ctx = {
        subject, main, minFont: mf, index: bi,
        val: (id, vx, vy, opts) => S.val(`b${bi}_t_${id}`, vx, vy, opts),
      };
      const bt = m.flip && Array.isArray(b.layers) ? { ...b, layers: [...b.layers].reverse() } : b;   // input end faces the incoming arrow
      const render = () => S.g({ x: cx, y: cy, live: lp }, () => g.tile.draw(S, tileProps(bt, g.tile), g.tileT, qTile, ctx));
      if (focused) S.dim(false, render); else render();
      return;
    }
    const KD = Ink.kindDraw && Ink.kindDraw(b.kind);
    if (KD) {   // a detailed drawing registered for this kind (engine/detail-*.js)
      const keep = (fn) => (focused ? S.dim(false, fn) : fn());
      return KD.draw(S, { b, bi, g, x, y, cx, cy, T, main, scene, subject, minFont: mf, p, qb, qin, focused, lp, keep, flip: Boolean(m.flip) });
    }
    if (PIXEL_KINDS.has(b.kind)) return drawTile(S, m, scene, main, qb, qin, focused, lp);
    if (b.kind === 'encoder' || b.kind === 'decoder') {
      // In a right-to-left row an encoder is drawn as the decoder's mirror picture (and back), sizes reversed.
      const enc = (b.kind === 'encoder') !== Boolean(m.flip), hL = enc ? T : 0.45 * T, hR = enc ? 0.45 * T : T;
      const pts = [[x, cy - hL / 2], [x + g.w, cy - hR / 2], [x + g.w, cy + hR / 2], [x, cy + hL / 2]];
      S.g({ live: lp }, () => S.poly(pts, { c: 'ink', fc: main, fill: 'crayon', wash: true, w: 'mark', sharp: true, wobble: 0.9, draw: qb }));
      const nb = b.sizes ? b.sizes.length : 3;
      const us = nb === 2 ? (enc ? [0.25, 0.72] : [0.28, 0.75]) : [0.20, 0.50, 0.80];
      const hs = nb === 2 ? (enc ? [0.80, 0.35] : [0.35, 0.80]) : (enc ? [0.80, 0.575, 0.35] : [0.35, 0.575, 0.80]);
      const sizeY = cy + T / 2 + g.sizeGap + g.vs * 0.50;
      const bars = () => us.forEach((u, j) => {
        const bp = clamp(qin * nb - j, 0, 1);
        if (bp <= 0.01) return;
        const bx = x + u * g.w - 0.05 * T, bh = hs[j] * T * bp;
        S.rect(bx, cy - bh / 2, 0.1 * T, bh, { c: 'ink', fc: main, fill: 'crayon', w: 'mark' });
        if (b.sizes) S.val(`b${bi}_s${m.flip ? nb - 1 - j : j}`, bx + 0.05 * T, sizeY, { size: g.vs, c: 'ink', a: bp });
      });
      if (focused) S.dim(false, bars); else bars();
      return;
    }
    if (b.kind === 'unet') {
      const hs = [0.80, 0.55, 0.30, 0.55, 0.80], xs = hs.map((_, j) => x + (0.07 + j * 0.315) * T);
      const drawSkip = (i0, i1, peakY, dp) => {
        const x0 = xs[i0], x1 = xs[i1], y0 = cy - (hs[i0] * T) / 2 - 8, y1 = cy - (hs[i1] * T) / 2 - 8;
        const ap = Array.from({ length: 13 }, (_, k) => {
          const u = k / 12;
          return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u - Math.sin(Math.PI * u) * (y0 - peakY)];
        });
        S.path(ap, { c: 'c4', w: 3.5, dash: '10 8', draw: dp });
        if (dp > 0.85) {
          const [px, py] = ap[ap.length - 2], [qx, qy] = ap[ap.length - 1], ag = Math.atan2(qy - py, qx - px), hl = 12;
          S.line(qx - hl * Math.cos(ag - 0.6), qy - hl * Math.sin(ag - 0.6), qx, qy, { c: 'c4', w: 3.5, wobble: 0 });
          S.line(qx - hl * Math.cos(ag + 0.6), qy - hl * Math.sin(ag + 0.6), qx, qy, { c: 'c4', w: 3.5, wobble: 0 });
        }
      };
      const inner = () => {
        hs.forEach((_, j) => {
          const bp = clamp(qin * 5 - j, 0, 1);
          if (bp > 0.01 && j > 0) S.arrow(xs[j - 1] + 0.055 * T, cy, xs[j] - 0.055 * T, cy, { c: 'ink', w: 3.2, draw: Math.min(1, bp * 1.5) });
        });
        if (qin > 0.55) drawSkip(1, 3, cy - 0.39 * T, clamp((qin - 0.55) / 0.25, 0, 1));
        if (qin > 0.72) drawSkip(0, 4, y + 2, clamp((qin - 0.72) / 0.28, 0, 1));
      };
      S.g({ live: lp }, () => hs.forEach((h, j) => {
        const bp = j === 0 ? Math.max(qb, clamp(qin * 5, 0, 1)) : clamp(qin * 5 - j, 0, 1);
        if (bp <= 0.01) return;
        const bh = h * T * (j === 0 ? Math.max(0.25 * qb, bp) : bp);
        S.rect(xs[j] - 0.05 * T, cy - bh / 2, 0.10 * T, bh, { c: 'ink', fc: main, fill: 'crayon', w: 'mark' });
      }));
      if (focused) S.dim(false, inner); else inner();
      return;
    }
    if (b.kind === 'layer') {
      const bx0 = x, ch = g.h / g.nCells, curH = g.h * Math.max(0.2 * qb, qin), by0 = cy - curH / 2;
      const cells = () => {
        if (qin <= 0.02) return;
        for (let j = 0; j < g.nCells; j++) {
          const cp = clamp(qin * g.nCells - j, 0, 1);
          if (cp <= 0.01) continue;
          const ry = y + j * ch, rv = S.rnd ? S.rnd(`blk-layer:${bi}:${j}`) : 0.5;
          S.poly([[bx0 + 1, ry], [bx0 + g.bw - 1, ry], [bx0 + g.bw - 1, ry + ch], [bx0 + 1, ry + ch]],
            { c: main, fc: main, fill: 'solid', w: 0, off: false, wobble: 0, sharp: true, fillAlpha: (0.16 + 0.72 * rv) * cp });
          if (j > 0) S.line(bx0 + 1, ry, bx0 + g.bw - 1, ry, { c: 'ink', w: 1.5, wobble: 0.2, a: 0.4 * cp });
        }
      };
      if (focused) S.dim(false, cells); else cells();
      S.g({ live: lp }, () => S.rect(bx0, by0, g.bw, curH, { c: 'ink', fill: null, w: 'mark', draw: qb }));
      if (b.size != null && qin > 0.2) {
        const fn = () => S.val(`b${bi}_s`, cx, y + g.h + g.sizeGap + g.vs * 0.50, { size: g.vs, c: 'ink', a: clamp((qin - 0.2) / 0.5, 0, 1) });
        if (focused) S.dim(false, fn); else fn();
      }
      return;
    }
    if (b.kind === 'op') {
      const hue = g.pict ? OP_HUE[g.pict] : 'c4';
      // A crayon disc with a soft 4B rim (riso cell); without engine/riso.js the felt disc as before.
      if (typeof S.cell === 'function' && qb > 0.002) {
        const disc = Array.from({ length: 36 }, (_, k) => [cx + g.r * Math.cos((k / 36) * 2 * Math.PI), cy + g.r * Math.sin((k / 36) * 2 * Math.PI)]);
        S.g({ live: lp }, () => S.cell(disc, { c: hue, a: Math.min(1, qb * 1.6), seed: 900 + bi }));
      } else {
        S.g({ live: lp }, () => S.circle(cx, cy, g.r, { c: 'ink', fc: hue, fill: 'crayon', w: 'mark', draw: qb }));
      }
      if (b.text && qb > 0.35) {
        const a = clamp((qb - 0.35) / 0.5, 0, 1);
        const fn = () => {
          if (!g.pict) return S.label(cx, cy, b.text, { size: g.ts, c: 'ink', preserveCase: true, a });
          drawOpGlyph(S, g.pict, cx, cy, g.r, a);
          const sy = cy + g.r + g.symGap + g.ts * 0.5;
          if (typeof S.math === 'function') S.math(cx, sy, OP_TEX[g.pict], { size: g.ts, c: 'ink', a });
          else S.label(cx, sy, b.text, { size: g.ts, c: 'ink', preserveCase: true, a });
        };
        if (focused) S.dim(false, fn); else fn();
      }
      return;
    }
    if (b.kind === 'vector') {
      const k = b.values.length, lip = Math.min(20, g.w * 0.20), top = y + 8, bot = y + g.h - 8;
      S.g({ live: lp }, () => {
        S.path([[x + lip, top], [x, top], [x, bot], [x + lip, bot]], { w: 'hero', sharp: true, draw: qb });
        S.path([[x + g.w - lip, top], [x + g.w, top], [x + g.w, bot], [x + g.w - lip, bot]], { w: 'hero', sharp: true, draw: qb });
      });
      const vals = () => b.values.forEach((_, j) => {
        const vp = clamp(qin * k - j, 0, 1);
        if (vp <= 0.01) return;
        S.val(`b${bi}_v${j}`, cx, y + 12 + ((j + 0.5) / k) * (g.h - 40), { size: g.vs, c: 'ink', a: vp });
      });
      if (focused) S.dim(false, vals); else vals();
      return;
    }
    if (b.kind === 'bars') return drawBars(S, b, bi, g, x, y, T, qb, qin, focused, lp);
    if (b.kind === 'tokens') {
      const k = b.names.length, padY = g.ts * 0.58;
      const drawTags = () => b.names.forEach((nm, j) => {
        const tp = clamp(Math.max(qb * 0.3, qin) * k - j, 0, 1);
        if (tp <= 0.01) return;
        const ry = k === 1 ? cy : (y + padY + (j / (k - 1)) * (g.h - 2 * padY));
        S.tag(cx, ry, nm, { c: j % 2 ? 'c4' : main, size: g.ts, rot: 0, a: tp, live: lp });
      });
      if (focused) S.dim(false, drawTags); else drawTags();
      return;
    }
    // grid
    const gn = b.values.length, padL = b.rows ? g.rowW + 4 : 6, padT = b.cols ? g.colH + 4 : 6, padB = g.padB || 8;
    const dx0 = x + padL, dy0 = y + padT, cw = (g.w - padL - 8) / gn, ch = (g.h - padT - padB) / gn, rMax = 0.42 * Math.min(cw, ch);
    card(S, x, y, g.w, g.h, qb, lp, bi);
    const innerG = () => {
      if (b.cols) b.cols.forEach((lbl, c) => S.label(dx0 + (c + 0.5) * cw, y + 10 + g.gs * 0.45, lbl, { size: g.gs, c: 'ink', _kind: 'cell', a: Math.min(1, qb * 1.5) }));
      if (b.rows) b.rows.forEach((lbl, r) => S.label(x + 12, dy0 + (r + 0.5) * ch, lbl, { size: g.gs, c: 'ink', anchor: 'start', _kind: 'cell', a: Math.min(1, qb * 1.5) }));
      for (let r = 0; r < gn; r++) for (let c = 0; c < gn; c++) {
        const rad = clamp(qin * gn - r, 0, 1) * b.values[r][c] * rMax;
        if (rad > 1) {
          if (typeof S.pip === 'function') S.pip(dx0 + (c + 0.5) * cw, dy0 + (r + 0.5) * ch, rad, { c: main, seed: 300 + bi * 41 + r * 7 + c });
          else S.circle(dx0 + (c + 0.5) * cw, dy0 + (r + 0.5) * ch, rad, { c: main, fc: main, fill: 'crayon', w: 0, off: false });
        }
      }
    };
    if (focused) S.dim(false, innerG); else innerG();
  }

  // The caller's one-line note under a block, in the hand, mute: what this block hands on.
  function drawNote(S, m, L, a, lp) {
    const g = m.g, y = m.y + g.h + (g.noteTop || 0) + 0.30 * L + g.ns * 0.5;
    S.label(m.x + g.w / 2, y, m.b.note, { size: g.ns, font: 'hand', c: 'mute', preserveCase: true, a, live: lp });
  }

  function drawLink(S, prevCol, curCol, T, reveal, n) {
    const pad = 0.06 * T;
    const pFor = (bi) => clamp(Ink.itemP(reveal, bi, n) / 0.38, 0, 1);
    if (prevCol.dir === curCol.dir) {
      const d = Math.sign(curCol.cx - prevCol.cx);
      const ax = (m) => m.x + (d > 0 ? m.g.outX : m.g.inX) + d * pad;
      const bx = (m) => m.x + (d > 0 ? m.g.inX : m.g.outX) - d * pad;
      if (prevCol.ms.length === 1) {
        const a0 = prevCol.ms[0];
        curCol.ms.forEach((bm) => {
          const p = pFor(bm.bi);
          if (p > 0.005) S.arrow(ax(a0), a0.cy, bx(bm), bm.cy, { c: 'ink', w: 'mark', draw: p });
        });
      } else if (curCol.ms.length === 1) {
        const b0 = curCol.ms[0], p = pFor(b0.bi), nm = prevCol.ms.length;
        if (p > 0.005) prevCol.ms.forEach((am, k) => {
          const dy = (k - (nm - 1) / 2) * Math.min(10, b0.g.h * 0.12);
          S.arrow(ax(am), am.cy, bx(b0), b0.cy + dy, { c: 'ink', w: 'mark', draw: p });
        });
      } else {
        prevCol.ms.forEach((am, k) => {
          const bm = curCol.ms[Math.min(k, curCol.ms.length - 1)], p = pFor(bm.bi);
          if (p > 0.005) S.arrow(ax(am), am.cy, bx(bm), bm.cy, { c: 'ink', w: 'mark', draw: p });
        });
      }
      return;
    }
    const p = pFor(curCol.ms[0].bi);
    if (p <= 0.01) return;
    const a0 = prevCol.ms[prevCol.ms.length - 1], b0 = curCol.ms[0];
    const x0 = a0.x + a0.g.outX + pad, x1 = b0.x + b0.g.outX + pad;
    const xTurn = Math.max(prevCol.x + prevCol.w, curCol.x + curCol.w) + 0.50 * T + 6;
    const rad = Math.min(48, Math.abs(b0.cy - a0.cy) * 0.25, Math.max(12, xTurn - Math.max(x0, x1)));
    const pts = [[x0, a0.cy], [xTurn - rad, a0.cy]];
    for (let k = 1; k <= 5; k++) { const a = -Math.PI / 2 + (k / 5) * (Math.PI / 2); pts.push([xTurn - rad + rad * Math.cos(a), a0.cy + rad + rad * Math.sin(a)]); }
    pts.push([xTurn, b0.cy - rad]);
    for (let k = 1; k <= 5; k++) { const a = (k / 5) * (Math.PI / 2); pts.push([xTurn - rad + rad * Math.cos(a), b0.cy - rad + rad * Math.sin(a)]); }
    pts.push([x1, b0.cy]);
    const nSeg = pts.length - 1, segP = p * nSeg, full = Math.min(nSeg - 1, Math.floor(segP));
    const shown = pts.slice(0, full + 1), f = segP - full;
    if (full < nSeg - 1) {
      const [px, py] = pts[full], [qx, qy] = pts[full + 1];
      shown.push([px + (qx - px) * f, py + (qy - py) * f]);
      if (shown.length >= 2) S.path(shown, { c: 'ink', w: 'mark' });
    } else {
      if (pts.length > 2) S.path(pts.slice(0, -1), { c: 'ink', w: 'mark' });
      S.arrow(...pts[pts.length - 2], ...pts[pts.length - 1], { c: 'ink', w: 'mark', draw: f });
    }
  }

  Ink.form('blocks', {
    ops: ['sequence', 'transform'],
    inputs: ['steps', 'parts'],
    stage: 'wide',
    ordered: (data) => Boolean(data && Array.isArray(data.blocks) && data.blocks.length >= 2),
    tiles: true,
    use: 'how a model or a system works: real pictures or tiles of data and stages, in a row, loop, or hub',
    not: 'a process with no pictures to show (use flow) or more than 6 blocks in a row',
    keywords: ['architecture', 'network', 'model', 'encoder', 'decoder', 'autoencoder', 'unet', 'layer', 'embedding', 'segmentation', 'transformer', 'attention', 'pipeline', 'hub'],
    kinds: [
      'image: { kind: "image", name, soft?: bool } — pixel grid shaded by intensity (soft = blurry reconstruction)',
      'map: { kind: "map", name, peaks?: bool } — distance-to-edge heatmap with optional c3 peak dots',
      'field: { kind: "field", name } — short arrow in each object pixel pointing to its peak',
      'mask: { kind: "mask", name } — each object filled in c1/c3/c4/c2 with an ink outline',
      'encoder: { kind: "encoder", name, sizes?: [int]{2..3} } — narrowing trapezoid with bars and optional sizes',
      'decoder: { kind: "decoder", name, sizes?: [int]{2..3} } — widening trapezoid (mirror of encoder)',
      'unet: { kind: "unet", name } — 5 U-shaped bars with arrows and 2 dashed skip-connection arcs',
      'net: { kind: "net", name, layers: [int]{2..4, 1..5}, lit?: [int] } — neural-net tile (alias of graph)',
      'layer: { kind: "layer", name, size?: num } — column of shaded cells with optional size',
      'op: { kind: "op", name?, text?: str(<=7) } — small connector circle (+, x, ReLU, softmax)',
      'vector: { kind: "vector", name, values: [num]{2..5} } — column of numbers in tall brackets',
      'bars: { kind: "bars", name, names: [str]{2..5}, values: [0..1]{2..5} } — framed horizontal bars with values',
      'tokens: { kind: "tokens", name, names: [str]{2..6} } — column of words on highlighter blocks',
      'grid: { kind: "grid", name, values: [[0..1]]{2..6 square}, rows?, cols? } — matrix of dots sized by value',
      'any registered tile (Ink.tiles(): table, tally, curve, vessel, graph, doc, line, helix, strand, chain, cell)',
    ],
    schema: SCHEMA,
    params: {},
    example: {
      data: {
        scene: 'cells',
        blocks: [
          { kind: 'image', name: 'image' },
          { kind: 'unet', name: 'U-Net' },
          [{ kind: 'map', name: 'seeds', peaks: true }, { kind: 'field', name: 'embed' }],
          { kind: 'mask', name: 'mask' },
        ],
      },
      params: {},
    },
    compute,
    draw(S, box, fig, state) {
      const c = state.computed, { cols, blocks, scene, subject, arrange: arrangeMode, flow } = c.geom;
      const n = blocks.length, mf = fig.ctx.minFont, isOrdered = Ink.ordered(fig);
      const main = state.role === 'b' ? 'c2' : 'c1', dark = Ink.tokens.palettes[fig.ctx.pal]?.dark;
      const fi = state.focus == null ? -1 : typeof state.focus === 'number' ? state.focus : c.items.indexOf(state.focus);

      if (arrangeMode === 'hub') {
        const hub = solveHub(blocks, c.nums, box, mf, isOrdered);
        if (!hub || hub.T < 170) {
          S.issue('blocks: too many blocks to draw each one clearly', `use at most ${Math.max(3, blocks.length - 1)} blocks in a hub, or move the rest to a second figure`);
          return;
        }
        const { T, L, items, links } = hub;
        links.forEach((lk) => {
          const pArr = clamp(Ink.itemP(state.reveal, lk.bi, n) / 0.38, 0, 1);
          if (pArr <= 0.005) return;
          const [a, b] = flow === 'in' ? [lk.oPt, lk.cPt] : [lk.cPt, lk.oPt];
          S.arrow(a[0], a[1], b[0], b[1], { c: 'ink', w: 'mark', draw: pArr });
        });
        items.forEach((it) => {
          const bi = it.bi, p = Ink.itemP(state.reveal, bi, n);
          if (p <= 0) return;
          const qb = bi === 0 ? clamp(p / 0.45, 0, 1) : clamp((p - 0.28) / 0.38, 0, 1);
          const qin = bi === 0 ? clamp((p - 0.25) / 0.75, 0, 1) : clamp((p - 0.45) / 0.55, 0, 1);
          const na = bi === 0 ? clamp((p - 0.18) / 0.35, 0, 1) : clamp((p - 0.40) / 0.35, 0, 1);
          const focused = fi === bi, lp = focused ? (state.liveP != null ? state.liveP : 1) : undefined;
          drawBlock(S, it, bi, bi === 0 ? 1.3 * T : T, main, scene, subject, mf, focused, lp, p, qb, qin);
          if (it.b.name && na > 0.002) {
            S.label(it.cx, nameYOf(it.y - it.g.topOver, L), it.b.name, { size: L, c: 'ink', a: na, live: lp });
          }
          if (it.b.note && na > 0.002) drawNote(S, it, L, na, lp);
          if (state.mark && !isOrdered) {
            const { dx, dy } = markOffset(null, it, bi, mf);
            state.mark(bi, it.x + dx, it.y + dy);
          }
        });
        return;
      }

      const { inner, twoRows, T } = arrange(cols, blocks, c.nums, box, mf, arrangeMode, isOrdered);
      if (T < 170) {
        let maxN = 2;
        for (let k = cols.length - 1; k >= 1; k--) {
          const cnt = cols.slice(0, k).reduce((s, col) => s + col.length, 0);
          if (arrange(cols.slice(0, k), blocks, c.nums, box, mf, arrangeMode, isOrdered).T >= 170 && cnt >= 2) { maxN = cnt; break; }
        }
        S.issue('blocks: too many blocks to draw each one clearly', `use at most ${maxN} blocks in this figure and move the rest to a second figure`);
        return;
      }

      const placeAndLayout = (L) => {
        if (!twoRows) {
          const r0 = measureRow(cols, blocks, c.nums, T, mf, L, 1, isOrdered);
          const extra = Math.max(0, inner.w - r0.totalW), ng = r0.minGaps.length;
          // V5 W5 proportions: two blocks keep a crisp 150-200 px link instead of spreading across the stage
          // (never below the measured minimum gap, never past the free width).
          const gaps = blocks.length === 2
            ? r0.minGaps.map((g) => Math.max(g, Math.min(Math.max(150, Math.min(200, g)), g + (ng ? extra / ng : 0))))
            : r0.minGaps.map((g) => Math.min(Math.max(g, 1.3 * T), g + (ng ? extra / ng : 0)));
          const bodyW = r0.ordered.reduce((s, col) => s + col.w, 0) + gaps.reduce((s, g) => s + g, 0);
          const x0 = inner.x + (inner.w - bodyW - r0.padL - r0.padR) / 2 + r0.padL;
          const cy = inner.y + (inner.h - r0.h) / 2 + r0.topOver;
          placeRow(r0, x0, cy, gaps, L);
          return [r0];
        }
        const sp = Math.ceil(cols.length / 2);
        const r0 = measureRow(cols.slice(0, sp), blocks, c.nums, T, mf, L, 1, isOrdered);
        const r1 = measureRow(cols.slice(sp), blocks, c.nums, T, mf, L, -1, isOrdered);
        const rowGap = 1.25 * L;
        const { K, s0, s1, minPitch, leftExt, rightExt } = twoRowPitchBounds(r0, r1, T, L);
        const maxPitch = K > 1 ? (inner.w - leftExt - rightExt) / (K - 1) : 0;
        const wantPitch = K > 1 ? (0.92 * box.w - leftExt - rightExt) / (K - 1) : 0;
        const pitch = K > 1 ? Math.min(maxPitch, Math.max(minPitch, wantPitch)) : 0;
        const totW = leftExt + Math.max(0, K - 1) * pitch + rightExt;
        const cx0 = inner.x + (inner.w - totW) / 2 + leftExt;
        const top = inner.y + (inner.h - r0.h - rowGap - r1.h) / 2;
        placeRowSlots(r0, s0, cx0, pitch, top + r0.topOver, L);
        placeRowSlots(r1, s1, cx0, pitch, top + r0.h + rowGap + r1.topOver, L);
        return [r0, r1];
      };

      const namesFit = (rows, l) => rows.every((row) => {
        for (let ci = 1; ci < row.ordered.length; ci++) {
          const a = row.ordered[ci - 1], b = row.ordered[ci];
          if (a.ms.length !== 1 || b.ms.length !== 1 || !a.ms[0].b.name || !b.ms[0].b.name) continue;
          const dist = b.cx - a.cx, need = 0.68 * l * (a.ms[0].b.name.length + b.ms[0].b.name.length) / 2 + 1.05 * l;
          if (need > dist) return false;
          const na = a.ms[0].b.note, nb = b.ms[0].b.note, ns = Math.max(mf, 36, Math.round(0.78 * l));
          if (na && nb && 0.52 * ns * (na.length + nb.length) / 2 + 0.8 * ns > dist) return false;
        }
        return true;
      });

      let L = Math.max(mf, Math.min(56, Math.round(0.22 * T)));
      let rows = placeAndLayout(L);
      while (L > mf && !namesFit(rows, L)) { L -= 1; rows = placeAndLayout(L); }
      if (!namesFit(rows, L)) {
        let minDist = Infinity;
        rows.forEach((row) => { for (let i = 1; i < row.ordered.length; i++) minDist = Math.min(minDist, row.ordered[i].cx - row.ordered[i - 1].cx); });
        const maxLet = Math.max(1, Math.floor((minDist / mf - 1.05) / 0.68));
        S.issue('blocks: block names do not fit on one line', `shorten every block name to <= ${maxLet} letters, or use fewer blocks`);
      }

      const colObjs = rows.flatMap((row) => row.cols);
      rows.forEach((row) => {
        row.cols.forEach((col) => {
          const ci = colObjs.indexOf(col);
          if (ci > 0) drawLink(S, colObjs[ci - 1], col, T, state.reveal, n);
          const single = col.ms.length === 1;
          col.ms.forEach((m, mi) => {
            const bi = m.bi, p = Ink.itemP(state.reveal, bi, n);
            if (p <= 0) return;
            const qb = bi === 0 ? clamp(p / 0.45, 0, 1) : clamp((p - 0.30) / 0.35, 0, 1);
            const qin = bi === 0 ? clamp((p - 0.25) / 0.75, 0, 1) : clamp((p - 0.50) / 0.50, 0, 1);
            const na = bi === 0 ? clamp((p - 0.25) / 0.40, 0, 1) : clamp((p - 0.45) / 0.35, 0, 1);
            const focused = fi === bi, lp = focused ? (state.liveP != null ? state.liveP : 1) : undefined;
            drawBlock(S, m, bi, T, main, scene, subject, mf, focused, lp, p, qb, qin);
            if (m.b.name && na > 0.002) {
              const ny = single ? row.nameY : nameYOf(m.y - m.g.topOver, L);
              S.label(m.x + m.g.w / 2, ny, m.b.name, { size: L, c: 'ink', a: na, live: lp });
            }
            if (m.b.note && na > 0.002) drawNote(S, m, L, na, lp);
            if (state.mark && !isOrdered) {
              const { dx, dy } = markOffset(col, m, mi, mf);
              state.mark(bi, m.x + dx, m.y + dy);
            }
          });
        });
      });
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
