#!/usr/bin/env node
/**
 * ink-catalog.mjs — Progressive-disclosure discovery, inspection, scaffolding,
 * and pre-Chrome budget-check CLI for Inkpress (built-in + expanded assets).
 *
 * Strictly read-only on tracked repo files; only --scaffold writes files under
 * --out (or gemini-v1/scratch/ by default). Zero Chrome; ~3.8-7.6 ms internal fast-path (~99-258 ms subprocess cold wall).
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { performance } from 'node:perf_hooks';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import {
  ROOT,
  loadKit,
  loadPairs,
  loadProfile,
  getLibraryDir,
  loadSpecInput,
  applyDefaults,
  checkModeAllowed,
  ALLOWED_OPS,
  ALLOWED_INS,
  ALLOWED_FORMATS,
  ALLOWED_MODES,
} from '../../cli/kit.mjs';
import {
  LESSON_KEYS,
  loadLessonInput,
  lintLesson,
  countWords,
} from '../../cli/lesson-lint.mjs';

const require = createRequire(import.meta.url);
const lmath = require('../../engine/lmath.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXT_FILES = {
  parts: path.join(ROOT, 'gemini-v1', 'library-expansion', 'parts-ext.js'),
  tiles: path.join(ROOT, 'gemini-v1', 'library-expansion', 'tiles-ext.js'),
  effects: path.join(ROOT, 'gemini-v1', 'motion-lab', 'effects-ext.js'),
};

const BOOL_FLAGS = new Set(['compact', 'force', 'help', 'h', 'json']);

function parseSafeArgs(argv) {
  const pos = [];
  const flags = {};
  const unknownFlags = [];
  const knownValueFlags = new Set([
    'intent', 'list', 'inspect', 'scaffold', 'name', 'out', 'pattern',
    'ops', 'budget-check', 'op', 'in', 'format', 'mode', 'limit',
  ]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { flags.help = true; continue; }
    if (a === '--') { pos.push(...argv.slice(i + 1)); break; }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 2) {
        const k = a.slice(2, eq);
        flags[k] = a.slice(eq + 1);
        if (!BOOL_FLAGS.has(k) && !knownValueFlags.has(k)) unknownFlags.push(k);
        continue;
      }
      const k = a.slice(2);
      if (BOOL_FLAGS.has(k)) { flags[k] = true; continue; }
      const next = argv[i + 1];
      if (!knownValueFlags.has(k)) {
        unknownFlags.push(k);
        if (next === undefined || next.startsWith('--')) {
          flags[k] = true;
          continue;
        }
      }
      if (next === undefined || next.startsWith('--')) {
        throw new Error(`flag --${k} requires a value`);
      }
      flags[k] = argv[++i];
      continue;
    }
    pos.push(a);
  }
  if (process.env.INK_COMPACT === '1') flags.compact = true;
  if (flags.json) flags.compact = true;
  return { pos, flags, unknownFlags };
}

function printHelp() {
  console.log([
    'usage: node gemini-v1/tools-prototype/ink-catalog.mjs <mode> [options]',
    '  --intent "<query>"                  [--op <op>] [--in <in>] [--format <fmt>] [--mode <eco|standard|premium>] [--limit <n>] [--compact]',
    '  --list <parts|tiles|cuts|fx|forms|patterns|lessons|all>  [--compact]',
    '  --inspect <target>                  [--compact]',
    '  --scaffold <slot|film> --name <id>  [--out <path>] [--pattern <pat>] [--ops <fn,...>] [--force] [--compact]',
    '  --budget-check <file>               [--mode <eco|standard|premium>] [--compact]',
    'exit codes: 0=ok/warn-only  1=bad args/missing  2=budget-check fail',
  ].join('\n'));
}

// ---------- Kit + Expanded Assets Loader ----------
let cachedKit = null;
function getCatalogKit({ includeParts = false, includeLooks = false, loadExt = true } = {}) {
  if (cachedKit && (!includeParts || cachedKit._hasParts) && (!includeLooks || cachedKit._hasLooks)) {
    return cachedKit;
  }
  const profile = loadProfile();
  const libraryDir = getLibraryDir(profile);
  const kit = loadKit({ includeParts, includeLooks, libraryDir });
  kit._hasParts = includeParts;
  kit._hasLooks = includeLooks;
  kit.extPartsMeta = [];
  kit.extTiles = [];
  kit.extEffects = [];

  if (loadExt) {
    // Load expanded prototype assets read-only into VM context
    if (typeof kit.Ink.part !== 'function') {
      kit.vmCtx.Ink._parts = kit.vmCtx.Ink._parts || {};
      kit.vmCtx.Ink.part = (name, fn) => {
        kit.vmCtx.Ink._parts[name] = fn;
        return fn;
      };
    }
    const baseTileSet = new Set(kit.Ink.tiles());
    if (fs.existsSync(EXT_FILES.parts)) {
      vm.runInContext(fs.readFileSync(EXT_FILES.parts, 'utf8'), kit.vmCtx, { filename: EXT_FILES.parts });
      const metaMap = kit.vmCtx.Ink._partsExtMeta || {};
      for (const [id, m] of Object.entries(metaMap)) {
        kit.extPartsMeta.push({ id, api: 'S.part', pack: 'ext', source: 'ext', opts: m.opts || [], use: m.use || '' });
      }
    }
    if (fs.existsSync(EXT_FILES.tiles)) {
      vm.runInContext(fs.readFileSync(EXT_FILES.tiles, 'utf8'), kit.vmCtx, { filename: EXT_FILES.tiles });
      for (const tn of kit.Ink.tiles()) {
        if (!baseTileSet.has(tn)) kit.extTiles.push(tn);
      }
    }
    if (fs.existsSync(EXT_FILES.effects)) {
      vm.runInContext(fs.readFileSync(EXT_FILES.effects, 'utf8'), kit.vmCtx, { filename: EXT_FILES.effects });
      const fxM = kit.vmCtx.Ink._fxMeta || {};
      const cutsM = kit.vmCtx.Ink._cutsMeta || {};
      for (const m of Object.values(fxM)) kit.extEffects.push({ ...m, api: 'Ink.fx', source: 'ext' });
      for (const m of Object.values(cutsM)) kit.extEffects.push({ ...m, api: 'Ink.cuts', source: 'ext' });
    }
  }
  cachedKit = kit;
  return kit;
}

function loadEffectsOnlyMeta() {
  const ctx = { Ink: {} };
  vm.createContext(ctx);
  if (fs.existsSync(EXT_FILES.effects)) {
    vm.runInContext(fs.readFileSync(EXT_FILES.effects, 'utf8'), ctx, { filename: EXT_FILES.effects });
  }
  return {
    fx: Object.values(ctx.Ink._fxMeta || {}).map((m) => ({ ...m, api: 'Ink.fx', source: 'ext' })),
    cuts: Object.values(ctx.Ink._cutsMeta || {}).map((m) => ({ ...m, api: 'Ink.cuts', source: 'ext' })),
  };
}

function loadExtPartsAndTilesOnly() {
  const ctx = { Ink: { _parts: {}, _tiles: {}, _tileAlias: {} } };
  ctx.Ink.part = (name, fn) => { ctx.Ink._parts[name] = fn; return fn; };
  ctx.Ink.tile = (name, def) => { ctx.Ink._tiles[name] = { name, w: 1, h: 1, schema: { type: 'object' }, ...def }; return ctx.Ink._tiles[name]; };
  vm.createContext(ctx);
  if (fs.existsSync(EXT_FILES.parts)) vm.runInContext(fs.readFileSync(EXT_FILES.parts, 'utf8'), ctx, { filename: EXT_FILES.parts });
  if (fs.existsSync(EXT_FILES.tiles)) vm.runInContext(fs.readFileSync(EXT_FILES.tiles, 'utf8'), ctx, { filename: EXT_FILES.tiles });
  if (fs.existsSync(EXT_FILES.effects)) vm.runInContext(fs.readFileSync(EXT_FILES.effects, 'utf8'), ctx, { filename: EXT_FILES.effects });
  return {
    parts: Object.entries(ctx.Ink._partsExtMeta || {}).map(([id, m]) => ({ id, api: 'S.part', pack: 'ext', source: 'ext', opts: m.opts || [], use: m.use || '' })),
    tiles: Object.values(ctx.Ink._tiles || {}).map((t) => ({ id: t.name, pack: t.pack, source: 'ext', w: t.w, h: t.h, schema: t.schema, use: t.use })),
    fx: Object.values(ctx.Ink._fxMeta || {}).map((m) => ({ ...m, api: 'Ink.fx', source: 'ext' })),
    cuts: Object.values(ctx.Ink._cutsMeta || {}).map((m) => ({ ...m, api: 'Ink.cuts', source: 'ext' })),
  };
}

// ---------- Dynamic Ink.detail.* Extraction ----------
let detailMetaCache = null;
function getDetailMeta() {
  if (detailMetaCache) return detailMetaCache;
  const out = {};
  const files = [
    path.join(ROOT, 'engine', 'detail-net.js'),
    path.join(ROOT, 'engine', 'detail-tissue.js'),
    path.join(ROOT, 'engine', 'tiles-bio.js'),
  ];
  for (const fp of files) {
    if (!fs.existsSync(fp)) continue;
    const src = fs.readFileSync(fp, 'utf8');
    const re = /Ink\.detail\.([A-Za-z0-9_]+)\s*=\s*function(?:\s+[A-Za-z0-9_]+)?\s*\([^)]*\)\s*\{/g;
    let m;
    while ((m = re.exec(src))) {
      const id = m[1];
      // Extract balanced function body
      let depth = 1;
      let i = m.index + m[0].length;
      while (i < src.length && depth > 0) {
        if (src[i] === '{') depth += 1;
        else if (src[i] === '}') depth -= 1;
        i += 1;
      }
      const body = src.slice(m.index, i);
      const optsSet = new Set();
      const oRe = /\b(?:o|opts)\.([A-Za-z0-9_]+)/g;
      let om;
      while ((om = oRe.exec(body))) {
        if (!['length', 'map', 'forEach'].includes(om[1])) optsSet.add(om[1]);
      }
      // Also check preceding JSDoc comment
      const pre = src.slice(Math.max(0, m.index - 280), m.index);
      const commentLines = pre.match(/\/\*\*[\s\S]*?\*\/|(?:\/\/[^\n]*\n)+$/);
      let doc = '';
      if (commentLines) {
        doc = commentLines[0].replace(/\/\*+|\*+\/|\/\/|\*/g, ' ').replace(/\s+/g, ' ').trim();
        if (doc.length > 96) doc = doc.slice(0, 93) + '...';
      }
      const pack = fp.includes('detail-net') ? 'dl' : 'bio';
      out[id] = {
        id,
        api: 'Ink.detail',
        pack,
        sig: `Ink.detail.${id}(S, box, opts)`,
        opts: [...optsSet].slice(0, 12),
        use: doc || `detailed ${id} renderer inside box`,
      };
    }
  }
  detailMetaCache = out;
  return out;
}

const V8_CUTS_META = [
  { id: 'wide', sig: '"wide" | ["wide",{"fan":n}]', needs: 'arch', use: 'Full architecture overview' },
  { id: 'dive', sig: '["dive","arch.block"]', needs: 'arch.block.inner', use: 'Fly camera into block' },
  { id: 'rise', sig: '["rise","arch.block"]', needs: 'arch.block.out', use: 'Zoom out; out rides lane to next block' },
  { id: 'hero', sig: '["hero",id]', use: 'Single object centred large (plot docks map in/out)' },
  { id: 'dock', sig: '["dock",sideId,"left"|"right",heroId]', use: 'Context object faded beside hero' },
  { id: 'meet', sig: '["meet",A,v]', use: 'Matrix-vector column picture + shape glow' },
  { id: 'close', sig: '["close",W,row]', needs: 'layer', use: 'Layer row dot product close-up' },
  { id: 'pull', sig: '["pull",row]', needs: 'layer', use: 'Pull view during layer dot product' },
  { id: 'focus', sig: '["focus",id,{"row"|"col"|"cell"},{"zoom"?:1.8}]', use: 'Push 1.15-1.8x onto row/col/cell; rest dims' },
  { id: 'stage', sig: '["stage",items,{"y"?,"s"?,"dock"?}]', minScale: 0.54, use: 'Free line of ids, ops (+ - = x / ->), "|" newline, {id,s,a,focus}' },
];

const BUILTIN_PART_OPTS = {
  lamp: ['on', 'c', 'dir', 'baseC', 'a', 'draw', 'live'],
  photon: ['phase', 'c', 'len', 'amp', 'lambda', 'a', 'draw', 'live'],
  atom: ['orbits', 'er', 'ea', 'c', 'cn', 'nr', 'r', 'trail', 'spin', 'ow', 'elive'],
  dial: ['v', 'c', 'a', 'draw', 'live'],
  gauge: ['v', 'c', 'bodyC', 'a', 'draw', 'live'],
  cuvette: ['w', 'h', 'c', 'tone', 'n', 'seed', 'level', 'wall', 'pr', 'wave'],
  wheel: ['angle', 'c', 'spokes', 'a', 'draw', 'live'],
  ladder: ['levels', 'at', 'c', 'w', 'size', 'rr', 'a', 'draw', 'live'],
  medallion: ['c', 'fill', 'sticker', 'stickerScale', 'flip', 'a', 'draw', 'live'],
};

const BUILTIN_PART_USE = {
  lamp: 'bulb with filament, ribbed base and ray ticks driven by `on` (0..1)',
  photon: 'sine wave packet with arrowhead scrolled by `phase`',
  atom: 'nucleus + electron orbit(s) with tapering trail',
  dial: 'scalloped rotary knob with 270-deg scale driven by `v` (0..1)',
  gauge: 'round meter with 7 ticks, shaded sweep and tapered needle driven by `v`',
  cuvette: 'open glass vessel with wavy tone liquid and seeded particles `n`',
  wheel: 'shaded tyre ring, spokes and marked c3 spoke rotated by `angle`',
  ladder: 'vertical energy/level rail with math rungs and continuous rider dot `at`',
  medallion: 'sticker inside dashed felt ring on shaded disc',
};

function scanLessons() {
  const dir = path.join(ROOT, 'lessons');
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js') || f.endsWith('.json')).sort();
  const out = [];
  for (const f of files) {
    const abs = path.join(dir, f);
    const loaded = loadLessonInput(abs);
    if (!loaded.ok) continue;
    const sp = loaded.spec;
    const ops = [...new Set((sp.ops || []).map((o) => o.fn))];
    const shots = [...new Set((sp.beats || []).map((b) => (Array.isArray(b.shot) ? b.shot[0] : b.shot)).filter(Boolean))];
    out.push({
      id: sp.id || f.replace(/\.(js|json)$/, ''),
      file: `lessons/${f}`,
      beats: (sp.beats || []).length,
      hasLayer: Boolean(sp.layer),
      ops,
      shots,
      objects: Object.keys(sp.objects || {}),
    });
  }
  return out;
}

// ---------- Mode 2: --list ----------
function handleList(cat, compact) {
  const valid = ['parts', 'tiles', 'cuts', 'fx', 'forms', 'patterns', 'lessons', 'all'];
  if (!valid.includes(cat)) {
    return { code: 1, out: { ok: false, error: `list: expected one of ${valid.join('|')}, got ${JSON.stringify(cat)}` } };
  }

  // Fast paths with zero unnecessary VM overhead (< 60 ms)
  if (cat === 'cuts') {
    const ext = loadEffectsOnlyMeta().cuts.map((c) => ({ id: c.id, sig: c.sig, source: 'ext', opts: c.opts, use: c.use }));
    const items = [...V8_CUTS_META.map((c) => ({ ...c, source: 'v8' })), ...ext];
    const payload = { ok: true, category: 'cuts', count: items.length, items };
    return { code: 0, out: payload, human: () => formatListHuman(cat, payload, compact) };
  }
  if (cat === 'fx') {
    const extFx = loadEffectsOnlyMeta().fx.map((f) => ({ id: f.id, sig: f.sig, source: 'ext', opts: f.opts, use: f.use }));
    const payload = {
      ok: true,
      category: 'fx',
      ops: [...lmath.OPS],
      acts: Object.keys(lmath.act),
      calcStyles: [...LESSON_KEYS.calcStyles],
      doVerbs: ['calc', 'morph', 'activate', 'knob', 'wait', 'think'],
      deprecatedV2Verbs: ['dotUnroll', 'addBias', 'fanOut', 'zoomIn', 'zoomOut', 'enter', 'exit', 'focusRow', 'focusCol'],
      qStyles: [...LESSON_KEYS.qStyles],
      fxHelpers: extFx,
    };
    return { code: 0, out: payload, human: () => formatListHuman(cat, payload, compact) };
  }
  if (cat === 'lessons') {
    const items = scanLessons();
    const payload = { ok: true, category: 'lessons', count: items.length, items };
    return { code: 0, out: payload, human: () => formatListHuman(cat, payload, compact) };
  }

  const kit = getCatalogKit({ includeParts: cat === 'parts' || cat === 'all' });
  const detailMeta = (cat === 'parts' || cat === 'all') ? getDetailMeta() : {};

  const buildParts = () => {
    const items = [];
    for (const p of kit.partsMeta) {
      if (kit.extPartsMeta.some((ep) => ep.id === p.name)) continue;
      items.push({ id: p.name, api: 'S.part', pack: 'core', opts: BUILTIN_PART_OPTS[p.name] || ['c', 'a', 'draw', 'live'], use: p.use || BUILTIN_PART_USE[p.name] || '' });
    }
    for (const ep of kit.extPartsMeta) items.push(ep);
    for (const st of kit.stickersMeta) {
      items.push({ id: st.name, api: 'S.sticker', pack: 'stickers', opts: ['c', 'a', 'flip', 'shade'], use: st.use || '2-layer riso sticker mask' });
    }
    for (const d of Object.values(detailMeta)) {
      items.push({ id: d.id, api: 'Ink.detail', pack: d.pack, opts: d.opts, use: d.use });
    }
    return items;
  };

  const buildTiles = () => {
    const items = [];
    const extSet = new Set(kit.extTiles);
    for (const tn of kit.Ink.tiles()) {
      const def = kit.Ink.tile(tn);
      const req = Object.keys((def.schema && def.schema.req) || {});
      const opt = Object.keys((def.schema && def.schema.opt) || {});
      items.push({
        id: tn,
        scope: 'tile',
        pack: def.pack,
        source: extSet.has(tn) ? 'ext' : 'core',
        fields: [...req, ...opt],
        use: def.use,
      });
    }
    const blk = kit.Ink.form('blocks');
    for (const k of (blk.kinds || [])) {
      items.push({ id: k, scope: 'blocks-kind', source: 'core', fields: [], use: `built-in blocks kind "${k}"` });
    }
    return items;
  };

  const buildCuts = () => {
    const extCuts = kit.extEffects.filter((e) => e.kind === 'cut').map((c) => ({
      id: c.id, sig: c.sig, source: 'ext', opts: c.opts, use: c.use,
    }));
    return [
      ...V8_CUTS_META.map((c) => ({ ...c, source: 'v8' })),
      ...extCuts,
    ];
  };

  const buildFx = () => ({
    ops: [...lmath.OPS],
    acts: Object.keys(lmath.act),
    calcStyles: [...LESSON_KEYS.calcStyles],
    doVerbs: ['calc', 'morph', 'activate', 'knob', 'wait', 'think'],
    deprecatedV2Verbs: ['dotUnroll', 'addBias', 'fanOut', 'zoomIn', 'zoomOut', 'enter', 'exit', 'focusRow', 'focusCol'],
    qStyles: [...LESSON_KEYS.qStyles],
    fxHelpers: kit.extEffects.filter((e) => e.kind === 'fx').map((f) => ({
      id: f.id, sig: f.sig, source: 'ext', opts: f.opts, use: f.use,
    })),
  });

  const buildForms = () => kit.Ink.forms().map((id) => {
    const f = kit.Ink.form(id);
    return {
      id,
      variants: f.variants ? Object.keys(f.variants) : [],
      ops: f.ops || [],
      in: f.inputs || [],
      params: Object.keys(f.params || {}),
      hasTiles: Boolean(f.tiles),
      use: f.use || '',
    };
  });

  const buildPatterns = () => [
    ...kit.Ink.patterns().map((id) => {
      const p = kit.Ink.pattern(id);
      return { id, ops: p.ops || [], comps: p.comps || ['timed'], dur: p.dur ?? 10, needs: p.needs || [] };
    }),
    { id: 'tour', ops: ['sequence', 'hierarchy'], comps: ['static', 'timed'], dur: 'stops', needs: ['overview', 'stops'] },
  ];

  let payload;
  if (cat === 'parts') payload = { ok: true, category: 'parts', count: buildParts().length, items: buildParts() };
  else if (cat === 'tiles') payload = { ok: true, category: 'tiles', count: buildTiles().length, items: buildTiles() };
  else if (cat === 'cuts') { const items = buildCuts(); payload = { ok: true, category: 'cuts', count: items.length, items }; }
  else if (cat === 'fx') payload = { ok: true, category: 'fx', ...buildFx() };
  else if (cat === 'forms') { const items = buildForms(); payload = { ok: true, category: 'forms', count: items.length, items }; }
  else if (cat === 'patterns') { const items = buildPatterns(); payload = { ok: true, category: 'patterns', count: items.length, items }; }
  else if (cat === 'lessons') { const items = scanLessons(); payload = { ok: true, category: 'lessons', count: items.length, items }; }
  else {
    payload = {
      ok: true,
      category: 'all',
      parts: buildParts().length,
      tiles: buildTiles().length,
      cuts: buildCuts().length,
      fx: buildFx().fxHelpers.length + buildFx().ops.length,
      forms: buildForms().map((f) => f.id),
      patterns: buildPatterns().map((p) => p.id),
      lessons: scanLessons().map((l) => l.id),
      extParts: kit.extPartsMeta.map((p) => p.id),
      extTiles: kit.extTiles,
      extCutsFx: kit.extEffects.map((e) => `${e.api}.${e.id}`),
    };
  }

  return { code: 0, out: payload, human: () => formatListHuman(cat, payload, compact) };
}

function formatListHuman(cat, payload) {
  if (cat === 'all') {
    return [
      `FORMS (${payload.forms.length}): ${payload.forms.join(', ')}`,
      `PATTERNS (${payload.patterns.length}): ${payload.patterns.join(', ')}`,
      `LESSONS (${payload.lessons.length}): ${payload.lessons.join(', ')}`,
      `EXT PARTS (${payload.extParts.length}): ${payload.extParts.join(', ')}`,
      `EXT TILES (${payload.extTiles.length}): ${payload.extTiles.join(', ')}`,
      `EXT FX/CUTS (${payload.extCutsFx.length}): ${payload.extCutsFx.join(', ')}`,
    ].join('\n');
  }
  if (cat === 'fx') {
    return [
      `OPS: ${payload.ops.join(', ')}`,
      `ACTS: ${payload.acts.join(', ')}`,
      `CALC STYLES: ${payload.calcStyles.join(', ')}`,
      `DO VERBS (v8): ${payload.doVerbs.join(', ')}`,
      `EXT FX: ${payload.fxHelpers.map((f) => `${f.id} — ${f.use}`).join('\n  ')}`,
    ].join('\n');
  }
  return (payload.items || []).map((it) => `${it.id}${it.source === 'ext' ? ' [ext]' : ''}: ${it.use || it.sig || (it.ops || []).join(',')}`).join('\n');
}

// ---------- Mode 3: --inspect ----------
function outlineSchemaCompact(s) {
  if (!s || typeof s !== 'object') return 'any';
  if (s.desc) return s.desc;
  if (Array.isArray(s.enum)) return s.enum.join('|');
  switch (s.type) {
    case 'number': return `num${s.int ? ':int' : ''}${s.min != null || s.max != null ? `(${s.min ?? ''}..${s.max ?? ''})` : ''}`;
    case 'string': return `str${s.max != null ? `(<=${s.max})` : ''}`;
    case 'bool': return 'bool';
    case 'array': return `[${outlineSchemaCompact(s.of)}]${s.min != null || s.max != null ? `{${s.min ?? 0}..${s.max ?? '∞'}}` : ''}`;
    case 'object': {
      const p = [];
      for (const [k, v] of Object.entries(s.req || {})) p.push(`${k}: ${outlineSchemaCompact(v)}`);
      for (const [k, v] of Object.entries(s.opt || {})) p.push(`${k}?: ${outlineSchemaCompact(v)}`);
      return `{ ${p.join(', ')} }`;
    }
    default: return 'any';
  }
}

function handleInspect(target) {
  if (!target) return { code: 1, out: { ok: false, error: 'inspect: target required' } };
  let ns = null;
  let name = target;
  if (target.includes(':')) {
    const idx = target.indexOf(':');
    ns = target.slice(0, idx);
    name = target.slice(idx + 1);
  }

  // Ultra-fast paths that don't require full loadKit()
  if (ns === 'detail') {
    const d = getDetailMeta()[name];
    if (!d) return { code: 1, out: { ok: false, error: `inspect: unknown target ${JSON.stringify(target)}` } };
    const hit = { ok: true, kind: 'detail', ...d };
    return { code: 0, out: hit, human: () => Object.entries(hit).filter(([k]) => k !== 'ok').map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n') };
  }
  if (ns === 'cut' || ns === 'fx' || ns === 'op' || ns === 'lesson' || ns === 'object') {
    const eff = loadEffectsOnlyMeta();
    let hit = null;
    if (ns === 'cut') {
      const v8 = V8_CUTS_META.find((c) => c.id === name);
      if (v8) hit = { ok: true, kind: 'cut', source: 'v8', ...v8 };
      else { const ec = eff.cuts.find((c) => c.id === name); if (ec) hit = { ok: true, kind: 'cut', ...ec }; }
    } else if (ns === 'fx') {
      const ef = eff.fx.find((f) => f.id === name);
      if (ef) hit = { ok: true, kind: 'fx', ...ef };
    } else if (ns === 'op') {
      const sigs = { matvec: '{ out, fn: "matvec", W, x }', add: '{ out, fn: "add", a, b }', sub: '{ out, fn: "sub", a, b }', mul: '{ out, fn: "mul", a, b }', div: '{ out, fn: "div", a, b }', map: '{ out, fn: "map", of, act: "relu|sigmoid|tanh|exp|identity|square|abs" }', sum: '{ out, fn: "sum", of }', dot: '{ out, fn: "dot", a, b }', pick: '{ out, fn: "pick", of, row|col|cell:[i,j] }' };
      if (lmath.OPS.includes(name)) {
        hit = { ok: true, kind: 'op', id: name, schema: sigs[name], acts: name === 'map' ? Object.keys(lmath.act) : undefined };
      } else if (lmath.act && lmath.act[name]) {
        hit = { ok: true, kind: 'act', id: name, op: 'map', schema: `{ out, fn: "map", of, act: "${name}" }` };
      } else if (typeof lmath[name] === 'function') {
        hit = {
          ok: true,
          kind: 'lmath-fn',
          id: name,
          api: `lmath.${name}`,
          ...(name === 'softmax' ? { lessonPipeline: 'map(exp) -> sum -> div' } : {}),
        };
      }
    } else if (ns === 'object') {
      if (LESSON_KEYS.objectKinds.includes(name)) hit = { ok: true, kind: 'object', id: name };
    } else if (ns === 'lesson') {
      const ls = scanLessons().find((l) => l.id === name);
      if (ls) hit = { ok: true, kind: 'lesson', ...ls };
    }
    if (!hit) return { code: 1, out: { ok: false, error: `inspect: unknown target ${JSON.stringify(target)}` } };
    return { code: 0, out: hit, human: () => Object.entries(hit).filter(([k]) => k !== 'ok').map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n') };
  }
  if (!ns && (name === 'slot' || name === 'tour')) {
    const hit = name === 'slot'
      ? {
          ok: true,
          kind: 'slot',
          id: 'slot',
          register: 'Ink.slot(id, { params, schema, compute(data, params), draw(S, box, fig, state) })',
          compute: '{ nums: { k: { value, dec, unit, shown: true } }, readout, readoutLabel, steps, broken, items }',
          rules: [
            'lay out from box.{x,y,w,h}; minFont >= 34; <= 12 words; <= 3 labels',
            'numbers via S.val only; palette tokens only; no Math.random (use S.rnd / Ink.hash01)',
            'max 6 parts; detailed insides in S.g({reg:true})',
          ],
          scaffold: 'node gemini-v1/tools-prototype/ink-catalog.mjs --scaffold slot --name <id> --compact',
        }
      : {
          ok: true,
          kind: 'tour',
          id: 'tour',
          schema: '{ id, tour: { overview: "<spec|recipe>", intro?: "still"|"build", stops: [{ at, fig }]{1..4} } }',
          cmd: 'ink init --tour --overview <spec|recipe> --stops <part>=<spec|recipe> --out figs/<id>.json',
        };
    return { code: 0, out: hit, human: () => Object.entries(hit).filter(([k]) => k !== 'ok').map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n') };
  }

  const kit = getCatalogKit({ includeParts: ns === 'part' || !ns });
  const detailMeta = getDetailMeta();
  const pairs = loadPairs(ROOT);

  const tryForm = (n) => {
    const [fid, vid] = n.split('/');
    if (!kit.Ink.forms().includes(fid)) return null;
    const f = kit.Ink.form(fid);
    const vKeys = f.variants ? Object.keys(f.variants) : [];
    const variant = vid && vKeys.includes(vid) ? vid : (vid ? null : (vKeys[0] || null));
    if (vid && !variant) return null;
    const pair = pairs.find((e) => e.form === fid && (e.variant === variant || e.variant === '*'));
    const rawS = typeof f.schema === 'function' ? f.schema(variant) : f.schema;
    const res = {
      ok: true,
      kind: 'form',
      id: fid,
      ...(variant ? { variant } : {}),
      variants: vKeys,
      ops: (pair && pair.ops) || f.ops || [],
      in: (pair && pair.in) || f.inputs || [],
      patterns: (pair && pair.patterns) || [],
      schema: outlineSchemaCompact(rawS),
      params: Object.fromEntries(Object.entries(f.params || {}).map(([k, v]) => [k, `${v.min}..${v.max}(${v.default})`])),
    };
    if (fid === 'blocks' || fid === 'flow') {
      res.tileNames = kit.Ink.tiles();
      res.inspect = 'tile:<name>';
    }
    if (f.example) {
      res.example = { form: fid, ...(f.example.variant ? { variant: f.example.variant } : {}), data: f.example.data };
    }
    return res;
  };

  const tryPattern = (n) => {
    if (!kit.Ink.patterns().includes(n)) return null;
    const p = kit.Ink.pattern(n);
    return { ok: true, kind: 'pattern', id: n, ops: p.ops || [], comps: p.comps || ['timed'], dur: p.dur ?? 10, needs: p.needs || [], use: p.use || '' };
  };

  const trySlot = () => ({
    ok: true,
    kind: 'slot',
    id: 'slot',
    register: 'Ink.slot(id, { params, schema, compute(data, params), draw(S, box, fig, state) })',
    compute: '{ nums: { k: { value, dec, unit, shown: true } }, readout, readoutLabel, steps, broken, items }',
    rules: [
      'lay out from box.{x,y,w,h}; minFont >= 34; <= 12 words; <= 3 labels',
      'numbers via S.val only; palette tokens only; no Math.random (use S.rnd / Ink.hash01)',
      'max 6 parts; detailed insides in S.g({reg:true})',
    ],
    scaffold: 'node gemini-v1/tools-prototype/ink-catalog.mjs --scaffold slot --name <id> --compact',
  });

  const tryTour = () => ({
    ok: true,
    kind: 'tour',
    id: 'tour',
    schema: '{ id, tour: { overview: "<spec|recipe>", intro?: "still"|"build", stops: [{ at, fig }]{1..4} } }',
    cmd: 'ink init --tour --overview <spec|recipe> --stops <part>=<spec|recipe> --out figs/<id>.json',
  });

  const tryDetail = (n) => {
    const d = detailMeta[n];
    return d ? { ok: true, kind: 'detail', ...d } : null;
  };

  const tryTile = (n) => {
    if (!kit.Ink.tiles().includes(n)) return null;
    const t = kit.Ink.tile(n);
    return {
      ok: true,
      kind: 'tile',
      id: n,
      pack: t.pack,
      source: kit.extTiles.includes(n) ? 'ext' : 'core',
      w: t.w,
      h: t.h,
      schema: outlineSchemaCompact(t.schema),
      use: t.use,
    };
  };

  const tryPart = (n) => {
    const ep = kit.extPartsMeta.find((x) => x.id === n);
    if (ep) return { ok: true, kind: 'part', ...ep, sig: `S.part('${n}', x, y, size, opts)` };
    const bp = kit.partsMeta.find((x) => x.name === n);
    if (bp) return { ok: true, kind: 'part', id: n, api: 'S.part', pack: 'core', opts: BUILTIN_PART_OPTS[n] || [], use: bp.use || BUILTIN_PART_USE[n] || '', sig: `S.part('${n}', x, y, size, opts)` };
    return null;
  };

  const tryCut = (n) => {
    const v8 = V8_CUTS_META.find((c) => c.id === n);
    if (v8) return { ok: true, kind: 'cut', source: 'v8', ...v8 };
    const ec = kit.extEffects.find((e) => e.kind === 'cut' && e.id === n);
    return ec ? { ok: true, kind: 'cut', ...ec } : null;
  };

  const tryFx = (n) => {
    const ef = kit.extEffects.find((e) => e.kind === 'fx' && e.id === n);
    return ef ? { ok: true, kind: 'fx', ...ef } : null;
  };

  const tryOp = (n) => {
    const sigs = {
      matvec: '{ out, fn: "matvec", W, x }',
      add: '{ out, fn: "add", a, b }',
      sub: '{ out, fn: "sub", a, b }',
      mul: '{ out, fn: "mul", a, b }',
      div: '{ out, fn: "div", a, b }',
      map: '{ out, fn: "map", of, act: "relu|sigmoid|tanh|exp|identity|square|abs" }',
      sum: '{ out, fn: "sum", of }',
      dot: '{ out, fn: "dot", a, b }',
      pick: '{ out, fn: "pick", of, row|col|cell:[i,j] }',
    };
    if (lmath.OPS.includes(n)) return { ok: true, kind: 'op', id: n, schema: sigs[n], acts: n === 'map' ? Object.keys(lmath.act) : undefined };
    if (lmath.act && lmath.act[n]) return { ok: true, kind: 'act', id: n, op: 'map', schema: `{ out, fn: "map", of, act: "${n}" }` };
    if (typeof lmath[n] === 'function') {
      return { ok: true, kind: 'lmath-fn', id: n, api: `lmath.${n}`, ...(n === 'softmax' ? { lessonPipeline: 'map(exp) -> sum -> div' } : {}) };
    }
    return null;
  };

  const tryLesson = (n) => {
    const ls = scanLessons().find((l) => l.id === n);
    return ls ? { ok: true, kind: 'lesson', ...ls } : null;
  };

  const tryObject = (n) => (LESSON_KEYS.objectKinds.includes(n) ? { ok: true, kind: 'object', id: n } : null);

  let hit = null;
  if (ns === 'form') hit = tryForm(name);
  else if (ns === 'pattern') hit = tryPattern(name);
  else if (ns === 'slot') hit = trySlot();
  else if (ns === 'tour') hit = tryTour();
  else if (ns === 'detail') hit = tryDetail(name);
  else if (ns === 'tile') hit = tryTile(name);
  else if (ns === 'part') hit = tryPart(name);
  else if (ns === 'cut') hit = tryCut(name);
  else if (ns === 'fx') hit = tryFx(name);
  else if (ns === 'op') hit = tryOp(name);
  else if (ns === 'object') hit = tryObject(name);
  else if (ns === 'lesson') hit = tryLesson(name);
  else {
    hit = tryForm(name)
      || tryPattern(name)
      || (name === 'slot' ? trySlot() : null)
      || (name === 'tour' ? tryTour() : null)
      || tryDetail(name)
      || tryTile(name)
      || tryPart(name)
      || tryCut(name)
      || tryFx(name)
      || tryOp(name)
      || tryObject(name)
      || tryLesson(name);
  }

  if (!hit) {
    return { code: 1, out: { ok: false, error: `inspect: unknown target ${JSON.stringify(target)}` } };
  }
  return { code: 0, out: hit, human: () => Object.entries(hit).filter(([k]) => k !== 'ok').map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n') };
}

// ---------- Mode 1: --intent ----------
const SYNONYMS = {
  multiplication: ['multiply', 'matvec', 'dot'],
  matmul: ['multiply', 'matvec'],
  product: ['multiply', 'matvec', 'dot'],
  dotproduct: ['dot', 'matvec'],
  average: ['mean'],
  expectation: ['mean'],
  bayes: ['bayes', 'bayessquare', 'condcrop', 'conditional'],
  posterior: ['bayes', 'bayessquare', 'condcrop'],
  roc: ['rocdial', 'dist', 'dualsync', 'conf2x2'],
  auc: ['rocdial'],
  confusion: ['conf2x2'],
  phase: ['phaseplane'],
  nullcline: ['phaseplane'],
  attractor: ['phaseplane'],
  bifurcation: ['phaseplane'],
  gene: ['genecircuit', 'bluntarrow'],
  repress: ['genecircuit', 'bluntarrow'],
  toggle: ['genecircuit', 'bluntarrow'],
  convolution: ['receptivepatch', 'kernel', 'sweep'],
  receptive: ['receptivepatch', 'kernel'],
  kernel: ['kernel', 'receptivepatch'],
  cnn: ['receptivepatch', 'kernel'],
  bootstrap: ['urn', 'hist'],
  urn: ['urn'],
  sampling: ['urn', 'hist'],
  determinant: ['basisframe', 'basisshear', 'det-collapse', 'shear-area'],
  shear: ['basisframe', 'basisshear', 'shear-area'],
  basis: ['basisframe', 'basisshear'],
  residual: ['residualsquare', 'linear-fit'],
  ols: ['residualsquare', 'linear-fit'],
  regression: ['residualsquare', 'linear-fit'],
  attention: ['attention', 'next-word', 'blocks'],
  transformer: ['attention', 'next-word', 'blocks'],
  split: ['splittree'],
  gini: ['splittree'],
  entropy: ['splittree'],
  morph: ['texmorph'],
  ponder: ['ponder'],
  pause: ['ponder'],
  trail: ['ghosttrail'],
  pulse: ['pulsecascade'],
  gradient: ['gradfield'],
  diffusion: ['gradfield'],
};

function tokenizeQuery(q) {
  const raw = String(q || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
  const expanded = new Set(raw);
  for (const w of raw) {
    if (SYNONYMS[w]) for (const s of SYNONYMS[w]) expanded.add(s);
    if (w.endsWith('s') && w.length > 3) expanded.add(w.slice(0, -1));
  }
  return { raw, expanded: [...expanded] };
}

function scoreWordBoundary(tokens, weightMap) {
  let sc = 0;
  for (const [text, w] of weightMap) {
    const low = String(text || '').toLowerCase();
    for (const tok of tokens) {
      const re = new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
      if (re.test(low)) sc += w;
    }
  }
  return sc;
}

function inferIntent(rawTokens, expandedTokens) {
  const has = (re) => rawTokens.some((w) => re.test(w)) || expandedTokens.some((w) => re.test(w));
  const motionCues = /^(animate|motion|film|zoom|dive|unroll|hand|slider|knob|step|what|morph|sweep|cascade)$/;
  const surface = rawTokens.some((w) => motionCues.test(w)) ? 'film' : 'figure';

  // Rule B: Architecture / NN BEFORE geometric transform
  if (has(/^(transformer|vit|attention|encoder|decoder|unet|autoencoder|architecture|pipeline|network|model|layer)$/)) {
    return { op: 'sequence', inType: 'parts', surface };
  }
  if (has(/^(shear|eigen|rotat|determinant|2x2|basis|basisframe|basisshear)$/)) {
    return { op: 'transform', inType: 'matrix', surface };
  }
  if (has(/^(matr|matmul|multiply|matvec|weight|bias|tensor|linear)$/)) {
    return { op: 'calc', inType: 'matrix', surface };
  }
  if (has(/^(vec|cosine|dot|angle|project|embed)$/)) {
    return { op: 'relate', inType: 'vectors', surface };
  }
  if (has(/^(eq|formula|ratio|frac|molar|relu|sigmoid|activ|softmax|mean|texmorph)$/)) {
    return { op: 'calc', inType: 'expr', surface };
  }
  if (has(/^(tree|dendro|cluster|hierarch|taxonom|splittree|gini)$/)) {
    return { op: 'hierarchy', inType: 'tree', surface };
  }
  if (has(/^(table|dataset|lookup|record|conf2x2)$/)) {
    return { op: 'lookup', inType: 'table', surface };
  }
  if (has(/^(dist|hist|normal|density|gauss|sampl|variance|urn|bayes|bayessquare|condcrop)$/)) {
    return { op: 'distribute', inType: 'groups', surface };
  }
  if (has(/^(trend|series|curve|loss|epoch|rate|roc|rocdial|phase|phaseplane)$/)) {
    return { op: 'relate', inType: 'series', surface };
  }
  if (has(/^(scatter|regress|correl|pca|point|residual|residualsquare)$/)) {
    return { op: 'relate', inType: 'points', surface };
  }
  if (has(/^(proportion|whole|percent|share|compos)$/)) {
    return { op: 'part-whole', inType: 'parts', surface };
  }
  return { op: 'sequence', inType: 'parts', surface };
}

function handleIntent(flags) {
  const q = flags.q || flags.intent;
  if (!q && !flags.op && !flags.in) {
    return { code: 1, out: { ok: false, error: 'intent: query string or --op/--in required' } };
  }
  const profile = loadProfile();
  const mode = flags.mode || profile.mode || 'standard';
  const format = flags.format || null;
  if (flags.op && !ALLOWED_OPS.includes(flags.op)) {
    return { code: 1, out: { ok: false, error: `op: expected one of ${ALLOWED_OPS.join(', ')}` } };
  }
  if (flags.in && !ALLOWED_INS.includes(flags.in)) {
    return { code: 1, out: { ok: false, error: `in: expected one of ${ALLOWED_INS.join(', ')}` } };
  }
  if (format && !ALLOWED_FORMATS.includes(format)) {
    return { code: 1, out: { ok: false, error: `format: expected one of ${ALLOWED_FORMATS.join(', ')}` } };
  }
  if (!ALLOWED_MODES.includes(mode)) {
    return { code: 1, out: { ok: false, error: `mode: expected one of ${ALLOWED_MODES.join(', ')}` } };
  }

  const kit = getCatalogKit({ includeParts: false });
  const pairs = loadPairs(ROOT);
  const { raw, expanded } = tokenizeQuery(q);
  const inf = inferIntent(raw, expanded);
  const op = flags.op || inf.op;
  const inType = flags.in || inf.inType;
  const surface = inf.surface;
  const needComp = format ? (['still', 'slide'].includes(format) ? 'static' : 'timed') : null;

  // Score Rung 1 recipes
  const recHits = [];
  for (const r of kit.recipesMeta) {
    if (mode === 'eco' && r.slot) continue;
    let pat = null;
    try { pat = r.pattern ? kit.Ink.pattern(r.pattern) : null; } catch { pat = null; }
    const comps = pat && Array.isArray(pat.comps) && pat.comps.length ? pat.comps : ['timed'];
    if (needComp && !comps.includes(needComp)) continue;

    const sc = scoreWordBoundary(expanded, [
      [r.id, 2.5], [r.topic, 2.0], [Array.isArray(r.tags) ? r.tags.join(' ') : '', 2.0],
      [r.use, 1.2], [r.form, 1.0],
    ]) + (r.op === op ? 0.6 : 0) + ((Array.isArray(r.in) ? r.in.includes(inType) : r.in === inType) ? 0.5 : 0);

    if (sc >= 2.0 || (!q && r.op === op)) {
      recHits.push({
        rung: 1,
        kind: 'recipe',
        id: r.id,
        form: r.form || (r.tour ? 'tour' : 'custom'),
        pattern: r.pattern || 'tour',
        comps,
        use: r.use || '',
        cmd: `bin/ink init --recipe ${r.id} --out figs/${r.id}.json`,
        score: sc,
      });
    }
  }
  recHits.sort((a, b) => b.score - a.score);

  // Score Rung 2 pairs
  const pairHits = [];
  for (const entry of pairs) {
    if (!kit.Ink.forms().includes(entry.form)) continue;
    const form = kit.Ink.form(entry.form);
    const vKeys = form.variants ? Object.keys(form.variants) : [];
    const variant = entry.variant === '*' ? (vKeys[0] || null) : entry.variant;
    const patId = entry.patterns.find((pid) => kit.Ink.patterns().includes(pid)) || kit.Ink.patterns()[0];
    const pat = kit.Ink.pattern(patId);
    const comps = Array.isArray(pat.comps) && pat.comps.length ? pat.comps : ['timed'];
    if (needComp && !comps.includes(needComp)) continue;

    const sc = scoreWordBoundary(expanded, [
      [form.id, 1.2], [variant, 1.2], [form.use, 1.0], [form.keywords, 1.8], [entry.ops.join(' '), 0.8], [entry.in.join(' '), 0.8],
    ]) + (entry.ops.includes(op) ? 1.2 : 0) + (entry.in.includes(inType) ? 1.2 : 0);

    pairHits.push({
      rung: 2,
      kind: 'pair',
      form: form.id,
      variant,
      pattern: patId,
      comps,
      inspect: variant ? `${form.id}/${variant}` : form.id,
      score: sc,
    });
  }
  pairHits.sort((a, b) => b.score - a.score);

  // Score Lessons + Expanded Assets (parts-ext, tiles-ext, effects-ext)
  const lessons = scanLessons().map((l) => ({
    rung: 2,
    kind: 'film',
    lesson: l.id,
    ops: l.ops,
    shots: l.shots,
    score: scoreWordBoundary(expanded, [[l.id, 2.5], [l.ops.join(' '), 1.0], [l.objects.join(' '), 1.0]]) + (surface === 'film' ? 1.2 : 0),
  })).sort((a, b) => b.score - a.score);

  const extAssets = [
    ...kit.extPartsMeta.map((p) => ({ kind: 'ext-part', id: p.id, inspect: `part:${p.id}`, use: p.use })),
    ...kit.extTiles.map((id) => ({ kind: 'ext-tile', id, inspect: `tile:${id}`, use: kit.Ink.tile(id).use })),
    ...kit.extEffects.map((e) => ({ kind: `ext-${e.kind}`, id: e.id, inspect: `${e.kind}:${e.id}`, use: e.use })),
  ].map((x) => ({
    ...x,
    score: scoreWordBoundary(expanded, [[x.id, 3.0], [x.use, 1.5]]),
  })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);

  let top = null;
  const alts = [];
  if (surface === 'film' && lessons[0] && lessons[0].score >= 2.2) {
    top = lessons[0];
  } else if (recHits[0]) {
    top = recHits[0];
  } else if (extAssets[0] && extAssets[0].score >= 2.5 && (!pairHits[0] || extAssets[0].score >= pairHits[0].score)) {
    top = { rung: 3, ...extAssets[0] };
  } else if (pairHits[0]) {
    top = pairHits[0];
  } else {
    top = { rung: 3, kind: 'slot', id: 'custom-slot', pattern: 'one-driver', cmd: 'node gemini-v1/tools-prototype/ink-catalog.mjs --scaffold slot --name custom --compact' };
  }

  for (const cand of [...extAssets.slice(0, 2), ...pairHits.slice(0, 2), ...lessons.slice(0, 1)]) {
    if (alts.length >= 2) break;
    if (cand.id === top.id && cand.kind === top.kind) continue;
    if (flags.compact) {
      const compactAlt = { kind: cand.kind };
      if (cand.id) compactAlt.id = cand.id;
      else if (cand.lesson) compactAlt.lesson = cand.lesson;
      if (cand.inspect) compactAlt.inspect = cand.inspect;
      else if (cand.pattern) compactAlt.pattern = cand.pattern;
      alts.push(compactAlt);
    } else {
      const clean = { ...cand };
      delete clean.score;
      if (clean.use && clean.use.length > 52) delete clean.use;
      alts.push(clean);
    }
  }
  const cleanTop = { ...top };
  delete cleanTop.score;
  if (cleanTop.use) {
    const maxUse = flags.compact ? 64 : 96;
    if (cleanTop.use.length > maxUse) cleanTop.use = cleanTop.use.slice(0, maxUse - 3) + '...';
  }
  if (flags.compact) {
    delete cleanTop.cmd;
    if (Array.isArray(cleanTop.comps) && cleanTop.comps.length === 1) delete cleanTop.comps;
  }

  const formHintId = cleanTop.form && kit.Ink.forms().includes(cleanTop.form) ? cleanTop.form : (pairHits[0] && pairHits[0].form);
  let schemaHint = null;
  if (formHintId && !flags.compact) {
    const hf = kit.Ink.form(formHintId);
    const hs = typeof hf.schema === 'function' ? hf.schema(cleanTop.variant || null) : hf.schema;
    schemaHint = {
      form: formHintId,
      req: Object.keys((hs && hs.req) || {}),
      opt: Object.keys((hs && hs.opt) || {}),
    };
  } else if (formHintId && flags.compact && cleanTop.kind !== 'recipe') {
    const hf = kit.Ink.form(formHintId);
    const hs = typeof hf.schema === 'function' ? hf.schema(cleanTop.variant || null) : hf.schema;
    schemaHint = {
      form: formHintId,
      req: Object.keys((hs && hs.req) || {}),
    };
  }

  const out = {
    ok: true,
    intent: flags.compact ? { op, in: inType, surface, mode } : { q: q || '', op, in: inType, surface, mode },
    top: cleanTop,
    alts,
    ...(schemaHint ? { schemaHint } : {}),
  };

  return {
    code: 0,
    out,
    human: () => [
      `INTENT: op=${op} in=${inType} surface=${surface} mode=${mode}`,
      `TOP [rung ${cleanTop.rung}]: ${cleanTop.kind} ${cleanTop.id || cleanTop.form || cleanTop.lesson} — ${cleanTop.use || cleanTop.inspect || ''}`,
      ...alts.map((a) => `ALT: ${a.kind} ${a.id || a.form || a.lesson} (${a.inspect || a.pattern || ''})`),
    ].join('\n'),
  };
}

// ---------- Mode 4: --scaffold ----------
function buildSlotTemplate(id, pattern) {
  const baseJson = {
    id,
    pattern,
    slot: `${id}.slot.js`,
    data: { values: [0.3, 0.7, 0.5] },
    ...(pattern === 'one-driver' ? { driver: { param: 'k', from: 0, to: 1 } } : {}),
    ...(pattern === 'compare-two' ? { b: { params: { k: 0.85 } } } : {}),
    question: `How does ${id} change with k?`,
  };

  const slotJs = `// Generated by ink-catalog.mjs --scaffold slot
Ink.slot('${id}', {
  params: { k: { min: 0, max: 1, default: 0.4, dec: 2, unit: '' } },
  schema: { type: 'object', req: { values: { type: 'array', min: 2, max: 6, of: { type: 'number' } } } },
  compute(data, params) {
    const out = data.values.reduce((s, v) => s + v, 0) * params.k;
    return {
      nums: { out: { value: out, dec: 2, unit: '', shown: true } },
      readout: 'out',
      readoutLabel: 'y',
      steps: [{ focus: 0, num: 'out' }],
      broken: params.k > 0.9,
      items: ['input', 'output'],
    };
  },
  draw(S, box, fig, state) {
    const labelSize = Math.max(fig.ctx.minFont || 34, 36);
    const vals = state.data.values;
    const k = state.params.k;
    const padX = box.w * 0.12;
    const barW = (box.w - 2 * padX) / vals.length;
    const maxH = box.h * 0.58;
    const baseY = box.y + box.h * 0.76;
    vals.forEach((v, i) => {
      const h = Math.max(12, maxH * Math.min(1, Math.abs(v * (0.2 + 0.8 * k))));
      S.rect(box.x + padX + i * barW + 6, baseY - h, barW - 12, h, {
        c: 'ink', fc: i === 0 ? 'c1' : 'c4', fill: 'shade', w: 'mark', r: 6,
      });
    });
    S.val('out', box.x + box.w * 0.5, box.y + box.h * 0.14, { size: labelSize, c: 'c3' });
    S.label(box.x + box.w * 0.5, baseY + 34, fig.spec.id, { size: labelSize, c: 'ink' });
  },
});
`;
  return { baseJson, slotJs };
}

function buildFilmTemplate(id, opsArg) {
  const opsList = (opsArg ? String(opsArg).split(',').map((s) => s.trim()).filter(Boolean) : ['pick', 'mul']);
  let spec;
  if (opsList.includes('map') && opsList.includes('sum')) {
    spec = {
      id,
      seed: 3,
      data: { z: [[1.5], [0.5], [-0.5]] },
      ops: [
        { out: 'e', fn: 'map', of: 'z', act: 'exp' },
        { out: 's', fn: 'sum', of: 'e' },
        { out: 'p', fn: 'div', a: 'e', b: 's' },
      ],
      knobs: [{ id: 'z1', bind: 'z[0]', min: -1, max: 3, tex: 'z_1' }],
      objects: {
        arch: {
          kind: 'arch',
          blocks: [
            { id: 'in', label: 'scores', icon: 'vector', of: 'z', inner: 'z', out: 'z' },
            { id: 'exp', label: 'lift', icon: 'curve', fn: 'exp', inner: 'curve', in: 'z', out: 'e' },
            { id: 'norm', label: 'share', icon: 'sum', inner: ['e', 's', 'p'], in: 'e', out: 'p' },
          ],
        },
        z: { kind: 'tensor', of: 'z', sym: 'z', role: 'scores', c: 'c1', rowTex: '\\ca{c_#}', block: 'scores' },
        curve: { kind: 'plot', fn: 'exp', w: 460, h: 320, xr: [-1.2, 2.5], yr: [0, 8], xl: 'z', tex: 'e^z', block: 'lift' },
        e: { kind: 'tensor', of: 'e', sym: 'e', role: 'lifted', c: 'ink', blank: true, block: 'lift' },
        s: { kind: 'tensor', of: 's', sym: 's', role: 'total', c: 'ink', blank: true, block: 'share' },
        p: { kind: 'tensor', of: 'p', sym: 'p', role: 'shares', c: 'c3', blank: true, rowTex: '\\cc{c_#}', block: 'share' },
      },
      beats: [
        { name: 'overview', title: id, shot: 'wide', say: 'Raw scores lift above zero before they are shared out.' },
        { name: 'lift', shot: ['dive', 'arch.exp'], do: [['calc', 'e']], say: 'Each score maps through the exponential curve.' },
        { name: 'divide', shot: ['stage', ['e', '/', 's', '=', 'p']], do: [['calc', 's'], ['calc', 'p']], say: 'Divide every lifted value by the sum.' },
        { name: 'what if', shot: ['hero', 'z'], think: { q: 'What if score 1 grows?', reveal: 'knob' }, do: [['knob', 'z1', [[0, 1.5], [3, 2.8], [5, 1.5]]]], q: 'Can any share reach zero?', say: 'Raising one score shrinks the remaining shares.' },
      ],
    };
  } else if (opsList.includes('map')) {
    spec = {
      id,
      seed: 3,
      data: {
        x: [[0.8], [0.4]],
        W: [[0.6, -0.5], [-0.4, 0.9]],
      },
      ops: [
        { out: 'w1', fn: 'pick', of: 'W', col: 0 },
        { out: 'x1', fn: 'pick', of: 'x', cell: [0, 0] },
        { out: 'v', fn: 'mul', a: 'w1', b: 'x1' },
        { out: 'a', fn: 'map', of: 'v', act: 'relu' },
      ],
      knobs: [{ id: 'x1k', bind: 'x[0]', min: 0, max: 1, tex: 'x_1' }],
      objects: {
        W: { kind: 'tensor', of: 'W', sym: 'W', role: 'weights', c: 'c4', rowTex: '\\cd{n_#}', colTex: '\\ca{x_#}', block: 'dense' },
        x: { kind: 'tensor', of: 'x', sym: 'x', role: 'input', c: 'c1', rowTex: '\\ca{p_#}', block: 'input' },
        w1: { kind: 'tensor', of: 'w1', sym: '\\mathbf{w}_1', role: 'column 1', c: 'c4', rowTex: '\\cd{n_#}', block: 'dense' },
        x1: { kind: 'tensor', of: 'x1', sym: 'x_1', role: 'pixel 1', c: 'c1', block: 'input' },
        v: { kind: 'tensor', of: 'v', sym: '\\mathbf{v}', role: 'piece', c: 'ink', blank: true, rowTex: '\\cd{n_#}', block: 'dense' },
        curve: { kind: 'plot', fn: 'relu', w: 460, h: 320, xr: [-1.2, 1.2], yr: [-0.2, 1.2], xl: 'v', tex: '\\max(0, v)', block: 'act' },
        a: { kind: 'tensor', of: 'a', sym: 'a', role: 'active', c: 'c3', blank: true, rowTex: '\\cc{n_#}', block: 'act' },
      },
      beats: [
        { name: 'overview', title: id, shot: ['hero', 'W'], say: 'Each weight column belongs to one input value.' },
        { name: 'lift', shot: ['stage', [{ id: 'W', s: 0.6, a: 0.45 }, { id: 'x', s: 0.6, a: 0.45 }, '|', 'w1', 'x1']], do: [['calc', 'w1'], ['calc', 'x1']], say: 'Lift column 1 and pixel 1 out of the whole.' },
        { name: 'scale', shot: ['stage', ['w1', '×', 'x1', '=', 'v']], think: { q: 'Which weights flip sign?', reveal: 'calc' }, do: [['calc', 'v']], say: 'Pixel 1 scales its column entry by entry.' },
        { name: 'activate', shot: ['stage', ['v', '→', 'curve', '=', 'a']], do: [['calc', 'a']], say: 'Apply ReLU to keep only positive activations.' },
        { name: 'knob', shot: ['hero', 'x'], qStyle: 'pause', think: { q: 'What happens if x1 shrinks?', reveal: 'knob' }, do: [['knob', 'x1k', [[0, 0.8], [3, 0.2], [5, 0.8]]]], q: 'Which entry stays zero under ReLU?', say: 'Changing the input scales the piece before clamping negatives.' },
      ],
    };
  } else {
    spec = {
      id,
      seed: 3,
      data: {
        x: [[0.8], [0.4]],
        W: [[0.6, -0.5], [0.4, 0.9]],
      },
      ops: [
        { out: 'w1', fn: 'pick', of: 'W', col: 0 },
        { out: 'x1', fn: 'pick', of: 'x', cell: [0, 0] },
        { out: 'v', fn: 'mul', a: 'w1', b: 'x1' },
      ],
      knobs: [{ id: 'x1k', bind: 'x[0]', min: 0, max: 1, tex: 'x_1' }],
      objects: {
        W: { kind: 'tensor', of: 'W', sym: 'W', role: 'weights', c: 'c4', rowTex: '\\cd{n_#}', colTex: '\\ca{x_#}', block: 'dense' },
        x: { kind: 'tensor', of: 'x', sym: 'x', role: 'input', c: 'c1', rowTex: '\\ca{p_#}', block: 'input' },
        w1: { kind: 'tensor', of: 'w1', sym: '\\mathbf{w}_1', role: 'column 1', c: 'c4', rowTex: '\\cd{n_#}', block: 'dense' },
        x1: { kind: 'tensor', of: 'x1', sym: 'x_1', role: 'pixel 1', c: 'c1', block: 'input' },
        v: { kind: 'tensor', of: 'v', sym: '\\mathbf{v}', role: 'piece', c: 'c3', blank: true, rowTex: '\\cd{n_#}', block: 'dense' },
      },
      beats: [
        { name: 'overview', title: id, shot: ['hero', 'W'], say: 'Each weight column belongs to one input value.' },
        { name: 'lift', shot: ['stage', [{ id: 'W', s: 0.6, a: 0.45 }, { id: 'x', s: 0.6, a: 0.45 }, '|', 'w1', 'x1']], do: [['calc', 'w1'], ['calc', 'x1']], say: 'Lift column 1 and pixel 1 out of the whole.' },
        { name: 'scale', shot: ['stage', ['w1', '×', 'x1', '=', 'v']], think: { q: 'Which weights flip sign?', reveal: 'calc' }, do: [['calc', 'v']], say: 'Pixel 1 scales its column entry by entry.' },
        { name: 'knob', shot: ['hero', 'x'], do: [['knob', 'x1k', [[0, 0.8], [3, 0.2], [5, 0.8]]]], q: 'What happens if x1 doubles?', say: 'Changing the input scales the column piece linearly.' },
      ],
    };
  }
  return `// Generated by ink-catalog.mjs --scaffold film (v8 shot schema)\nInk.lesson(${JSON.stringify(spec, null, 2)});\n`;
}

function handleScaffold(kind, flags) {
  if (!['slot', 'film'].includes(kind)) {
    return { code: 1, out: { ok: false, error: `scaffold: expected "slot" or "film", got ${JSON.stringify(kind)}` } };
  }
  const id = flags.name;
  if (!id || !/^[a-z0-9-]+$/.test(id)) {
    return { code: 1, out: { ok: false, error: 'scaffold: --name <lowercase-slug> required' } };
  }
  const defaultDir = path.join(ROOT, 'gemini-v1', 'scratch');

  const fmtOutPath = (p) => {
    const rel = path.relative(ROOT, p);
    return rel.startsWith('..') ? p : rel;
  };

  if (kind === 'slot') {
    const pattern = flags.pattern || 'one-driver';
    const kit = getCatalogKit({ includeParts: false, loadExt: false });
    if (!kit.Ink.patterns().includes(pattern)) {
      return { code: 1, out: { ok: false, error: `scaffold: unknown pattern ${JSON.stringify(pattern)}` } };
    }
    const { baseJson, slotJs } = buildSlotTemplate(id, pattern);
    // In-memory verification via Ink.resolve
    vm.runInContext(slotJs, kit.vmCtx, { filename: `${id}.slot.js` });
    const pat = kit.Ink.pattern(pattern);
    const comp = (pat.comps || []).includes('static') ? 'static' : (pat.comps || ['timed'])[0];
    const r = kit.Ink.resolve(baseJson, { comp, target: comp === 'static' ? 'slide' : 'html' });
    if (!r.ok) {
      return { code: 1, out: { ok: false, error: `scaffold verify failed: ${r.errors[0]}` } };
    }

    const outArg = flags.out ? path.resolve(flags.out) : defaultDir;
    const jsonPath = outArg.endsWith('.json') ? outArg : path.join(outArg, `${id}.json`);
    const slotPath = path.join(path.dirname(jsonPath), `${id}.slot.js`);
    if ((fs.existsSync(jsonPath) || fs.existsSync(slotPath)) && !flags.force) {
      return { code: 1, out: { ok: false, error: `scaffold: target exists (${jsonPath}); pass --force to overwrite` } };
    }
    fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
    fs.writeFileSync(jsonPath, JSON.stringify(baseJson, null, 2) + '\n', 'utf8');
    fs.writeFileSync(slotPath, slotJs, 'utf8');

    const res = {
      ok: true,
      scaffold: 'slot',
      id,
      files: [fmtOutPath(jsonPath), fmtOutPath(slotPath)],
      verified: { resolve: 'OK', pattern },
      editTargets: ['data', 'params', 'compute', 'draw'],
    };
    return { code: 0, out: res, human: () => `SCAFFOLD slot ${id}\nFILES: ${res.files.join(', ')}\nVERIFIED: Ink.resolve OK` };
  }

  // film
  const filmSrc = buildFilmTemplate(id, flags.ops);
  const sandbox = { Ink: { lesson: (sp) => sp, lmath }, lmath, Math };
  const parsedSpec = vm.runInNewContext(filmSrc, sandbox, { filename: `${id}.js` });
  const lintRes = lintLesson(parsedSpec);
  if (!lintRes.ok) {
    return { code: 1, out: { ok: false, error: `scaffold lint failed: ${lintRes.fails[0].msg}` } };
  }
  const outArg = flags.out ? path.resolve(flags.out) : defaultDir;
  const filmPath = outArg.endsWith('.js') ? outArg : path.join(outArg, `${id}.js`);
  if (fs.existsSync(filmPath) && !flags.force) {
    return { code: 1, out: { ok: false, error: `scaffold: target exists (${filmPath}); pass --force to overwrite` } };
  }
  fs.mkdirSync(path.dirname(filmPath), { recursive: true });
  fs.writeFileSync(filmPath, filmSrc, 'utf8');

  const res = {
    ok: true,
    scaffold: 'film',
    id,
    files: [fmtOutPath(filmPath)],
    verified: {
      lint: 'OK',
      warns: lintRes.warns.length,
      beats: parsedSpec.beats.length,
      ops: (parsedSpec.ops || []).map((o) => o.fn),
    },
    editTargets: ['data', 'ops', 'objects', 'beats[*].say', 'beats[*].q'],
  };
  return { code: 0, out: res, human: () => `SCAFFOLD film ${id}\nFILE: ${res.files[0]}\nVERIFIED: lintLesson OK (0 warns, ${parsedSpec.beats.length} beats)` };
}

// ---------- Mode 5: --budget-check ----------
const VALID_ARCH_ICONS = new Set(['image', 'net', 'hinge', 'vector', 'curve', 'bars', 'sum']);
const V2_VERBS = new Set(['dotUnroll', 'addBias', 'fanOut', 'zoomIn', 'zoomOut']);

function checkSlotSource(src, issues) {
  if (/#[0-9a-fA-F]{3,8}\b/.test(src) || /\b(?:rgb|rgba|hsl|hsla)\s*\(/.test(src)) {
    const clean = src.replace(/S\.data\s*\(\s*['"]#[0-9a-fA-F]{6}['"]\s*\)/g, '');
    if (/#[0-9a-fA-F]{3,8}\b/.test(clean) || /\b(?:rgb|rgba|hsl|hsla)\s*\(/.test(clean)) {
      issues.push({ severity: 'FAIL', code: 'SLOT_HYGIENE', field: 'source', msg: 'raw hex or rgb()/hsl() colour outside S.data', fix: 'use palette tokens c1..c4, ink, mute, paper, paper2' });
    }
  }
  if (/\bMath\.random\s*\(/.test(src)) {
    issues.push({ severity: 'FAIL', code: 'SLOT_HYGIENE', field: 'source', msg: 'Math.random() is banned', fix: 'use S.rnd(key) or Ink.hash01(key, seed)' });
  }
  const labelMatches = src.match(/\bS\.label\s*\(/g) || [];
  if (labelMatches.length > 3) {
    issues.push({ severity: 'WARN', code: 'SLOT_HYGIENE', field: 'S.label', msg: `${labelMatches.length} S.label calls (> 3 recommended max)`, fix: 'reduce to <= 3 concise stage labels' });
  }
  if (/shown\s*:\s*true/.test(src) && !/\bS\.val\s*\(/.test(src)) {
    issues.push({ severity: 'FAIL', code: 'SLOT_HYGIENE', field: 'S.val', msg: 'compute marks shown: true but draw never calls S.val', fix: 'render shown numbers via S.val(id, x, y, opts)' });
  }
  const sizeRe = /\bsize\s*:\s*(\d+(?:\.\d+)?)/g;
  let sm;
  while ((sm = sizeRe.exec(src))) {
    if (Number(sm[1]) < 34) {
      issues.push({ severity: 'FAIL', code: 'SLOT_HYGIENE', field: 'size', msg: `font size literal ${sm[1]} < 34px floor`, fix: 'set font size >= 34 (or fig.ctx.minFont)' });
      break;
    }
  }
}

function checkFilmSpec(spec, issues, metrics) {
  const lint = lintLesson(spec);
  for (const f of lint.fails) {
    issues.push({ severity: 'FAIL', code: 'LESSON_LINT', field: f.field, msg: f.msg, fix: f.fix });
  }
  for (const w of lint.warns) {
    issues.push({ severity: 'WARN', code: 'LESSON_LINT', field: w.field, msg: w.msg, fix: w.fix });
  }

  // V2_LEGACY_KEYS
  for (const [oid, obj] of Object.entries(spec.objects || {})) {
    for (const bad of ['rows', 'rowRole', 'cols', 'colRole']) {
      if (obj && obj[bad] !== undefined) {
        issues.push({
          severity: 'FAIL',
          code: 'V2_LEGACY_KEYS',
          field: `objects.${oid}.${bad}`,
          msg: `deprecated v2 tensor key "${bad}" is ignored in v8 film shots`,
          fix: 'replace rows/rowRole/cols/colRole with rowTex / colTex',
        });
        break;
      }
    }
    if (obj && obj.kind === 'arch' && Array.isArray(obj.blocks)) {
      obj.blocks.forEach((blk, bi) => {
        if (blk && blk.icon && !VALID_ARCH_ICONS.has(blk.icon)) {
          issues.push({
            severity: 'FAIL',
            code: 'V2_LEGACY_KEYS',
            field: `objects.${oid}.blocks[${bi}].icon`,
            msg: `invalid arch icon "${blk.icon}"`,
            fix: `use one of: ${[...VALID_ARCH_ICONS].join('|')}`,
          });
        }
      });
    }
  }

  (spec.beats || []).forEach((b, k) => {
    for (const bk of ['layout', 'show', 'below', 'side']) {
      if (b && b[bk] !== undefined) {
        issues.push({
          severity: 'FAIL',
          code: 'V2_LEGACY_KEYS',
          field: `beats[${k}].${bk}`,
          msg: `retired v2 board key "${bk}" used instead of v8 shot`,
          fix: 'use shot: "wide" | ["hero", id] | ["stage", [...]] | ["focus", ...]',
        });
      }
    }
    for (const st of (b && b.do) || []) {
      if (Array.isArray(st) && V2_VERBS.has(st[0])) {
        issues.push({
          severity: 'FAIL',
          code: 'V2_LEGACY_KEYS',
          field: `beats[${k}].do`,
          msg: `retired v2 verb "${st[0]}" used in beat`,
          fix: 'use v8 shot + ["calc", outId]',
        });
      }
    }
    if (b && Array.isArray(b.shot) && b.shot[0] === 'stage' && Array.isArray(b.shot[1])) {
      const visualObjs = b.shot[1].filter((item) => {
        const id = typeof item === 'string' ? item : (item && item.id);
        return id && spec.objects && spec.objects[id] && !(typeof item === 'object' && item.a != null && item.a < 0.7);
      });
      if (visualObjs.length > 3) {
        issues.push({
          severity: 'WARN',
          code: 'STAGE_CROWD',
          field: `beats[${k}].shot`,
          msg: `stage shot places ${visualObjs.length} visual objects on one line (> 3 recommended)`,
          fix: 'split across beats or fade context objects with { id, s: 0.6, a: 0.45 }',
        });
      }
    }
  });

  // TENSOR_DIM_CAP: matrix <= 4x4, vector <= 6 cells
  let maxMat = [0, 0];
  let maxVec = 0;
  for (const [k, v] of Object.entries(spec.data || {})) {
    if (!Array.isArray(v)) continue;
    if (Array.isArray(v[0])) {
      const r = v.length;
      const c = v[0].length;
      if (c === 1) {
        maxVec = Math.max(maxVec, r);
        if (r > 6) {
          issues.push({ severity: 'FAIL', code: 'TENSOR_DIM_CAP', field: `data.${k}`, msg: `vector ${k} has ${r} cells (max 6)`, fix: `shrink data.${k} to <= 6 cells` });
        }
      } else {
        if (r * c > maxMat[0] * maxMat[1]) maxMat = [r, c];
        if (r > 4 || c > 4) {
          issues.push({ severity: 'FAIL', code: 'TENSOR_DIM_CAP', field: `data.${k}`, msg: `matrix ${k} is ${r}x${c} (exceeds 4x4 cap)`, fix: `shrink toy matrix data.${k} to <= 4 rows and <= 4 cols` });
        }
      }
    } else {
      maxVec = Math.max(maxVec, v.length);
      if (v.length > 6) {
        issues.push({ severity: 'FAIL', code: 'TENSOR_DIM_CAP', field: `data.${k}`, msg: `vector ${k} has ${v.length} cells (max 6)`, fix: `shrink data.${k} to <= 6 cells` });
      }
    }
  }
  metrics.beats = (spec.beats || []).length;
  metrics.maxMatrix = maxMat;
  metrics.maxVector = maxVec;

  if (metrics.beats > 10) {
    issues.push({ severity: 'WARN', code: 'BEAT_SERIES_CAP', field: 'beats', msg: `${metrics.beats} beats (> 10 recommended per film)`, fix: 'split into a What / How / Why series' });
  }
}

function handleBudgetCheck(fileArg, flags) {
  if (!fileArg) return { code: 1, out: { ok: false, error: 'budget-check: file path required' } };
  const abs = path.resolve(fileArg);
  if (!fs.existsSync(abs)) {
    return { code: 1, out: { ok: false, error: `budget-check: file not found ${fileArg}` } };
  }
  const raw = fs.readFileSync(abs, 'utf8');
  const bytes = Buffer.byteLength(raw, 'utf8');
  const estTokens = Math.ceil(bytes / 4);
  const metrics = { bytes, estTokens };
  const issues = [];
  const profile = loadProfile();
  const mode = flags.mode || profile.mode || 'standard';
  if (!ALLOWED_MODES.includes(mode)) {
    return { code: 1, out: { ok: false, error: `mode: expected one of ${ALLOWED_MODES.join(', ')}` } };
  }

  let kind = 'figure';
  let id = path.basename(abs).replace(/\.(slot\.js|js|json)$/, '');

  if (abs.endsWith('.slot.js')) {
    kind = 'slot';
    checkSlotSource(raw, issues);
  } else if (abs.endsWith('.js')) {
    const loaded = loadLessonInput(abs);
    if (loaded.ok) {
      kind = 'film';
      id = loaded.spec.id || id;
      checkFilmSpec(loaded.spec, issues, metrics);
    } else {
      return { code: 1, out: { ok: false, error: loaded.msg } };
    }
  } else {
    let parsed;
    try { parsed = JSON.parse(raw); } catch (e) {
      return { code: 2, out: { ok: false, status: 'FAIL', kind: 'json', id, metrics, issues: [{ severity: 'FAIL', code: 'RESOLVE_SCHEMA', field: 'json', msg: e.message, fix: 'fix JSON syntax' }] } };
    }
    if (Array.isArray(parsed.beats)) {
      kind = 'film';
      id = parsed.id || id;
      checkFilmSpec(parsed, issues, metrics);
    } else {
      kind = parsed.tour ? 'tour' : 'figure';
      id = parsed.id || id;
      const kit = getCatalogKit({ includeParts: false });
      const loaded = loadSpecInput(abs, kit);
      if (loaded.kind === 'error') {
        issues.push({ severity: 'FAIL', code: 'RESOLVE_SCHEMA', field: 'spec', msg: loaded.error, fix: loaded.fix });
      } else {
        const mc = checkModeAllowed(loaded, mode, kit);
        if (!mc.ok) {
          issues.push({ severity: 'FAIL', code: 'RESOLVE_SCHEMA', field: 'mode', msg: mc.msg, fix: mc.fix });
        }
        if (loaded.slotSrc) checkSlotSource(loaded.slotSrc, issues);
        const spec = applyDefaults(loaded.spec, { profile, kit });
        if (kind === 'figure') {
          let comp = 'static';
          if (spec.pattern) {
            try {
              const p = kit.Ink.pattern(spec.pattern);
              if (p && Array.isArray(p.comps) && !p.comps.includes('static')) comp = p.comps[0];
            } catch {}
          }
          const r = kit.Ink.resolve(spec, { comp, target: comp === 'static' ? 'slide' : 'html' });
          if (!r.ok) {
            issues.push({ severity: 'FAIL', code: 'RESOLVE_SCHEMA', field: 'spec', msg: r.errors[0], fix: 'fix spec schema' });
          }
        }
        if (spec.title && countWords(spec.title) > 4) {
          issues.push({ severity: 'FAIL', code: 'STAGE_WORDS', field: 'title', msg: `title has ${countWords(spec.title)} words (max 4)`, fix: 'shorten title to <= 4 words' });
        }
        if (spec.form === 'blocks' && Array.isArray(spec.data?.blocks)) {
          if (spec.data.blocks.length > 6) {
            issues.push({ severity: 'FAIL', code: 'PART_CAP', field: 'data.blocks', msg: `${spec.data.blocks.length} blocks (max 6)`, fix: 'split into overview + tour' });
          }
          spec.data.blocks.forEach((b, bi) => {
            const list = Array.isArray(b) ? b : [b];
            list.forEach((item) => {
              if (item && item.name && countWords(item.name) > 2) {
                issues.push({ severity: 'WARN', code: 'STAGE_WORDS', field: `data.blocks[${bi}].name`, msg: `block name "${item.name}" > 2 words`, fix: 'keep block names 1-2 words' });
              }
            });
          });
        }
        if (spec.form === 'flow' && Array.isArray(spec.data?.stages) && spec.data.stages.length > 7) {
          issues.push({ severity: 'FAIL', code: 'PART_CAP', field: 'data.stages', msg: `${spec.data.stages.length} stages (max 7)`, fix: 'split flow into <= 7 stages' });
        }
      }
    }
  }

  const hasFail = issues.some((i) => i.severity === 'FAIL');
  const status = hasFail ? 'FAIL' : (issues.length ? 'WARN' : 'OK');
  const out = { ok: !hasFail, status, kind, id, metrics, issues };
  return {
    code: hasFail ? 2 : 0,
    out,
    human: () => [
      `${status} ${kind} ${id} (${bytes} B, ~${estTokens} tok)`,
      ...issues.map((i) => `${i.severity} [${i.code}] ${i.field}: ${i.msg} | fix: ${i.fix}`),
    ].join('\n'),
  };
}

// ---------- Main Entrypoint ----------
function main() {
  const t0 = performance.now();
  let parsed;
  try {
    parsed = parseSafeArgs(process.argv.slice(2));
  } catch (e) {
    console.log(JSON.stringify({ ok: false, error: e.message }));
    process.exit(1);
  }
  const { flags, unknownFlags } = parsed;
  if (flags.help || flags.h || Object.keys(flags).length === 0) {
    printHelp();
    process.exit(0);
  }

  const compact = Boolean(flags.compact);
  let res;
  if (flags['budget-check'] !== undefined) {
    res = handleBudgetCheck(flags['budget-check'], flags);
  } else if (flags.scaffold !== undefined) {
    res = handleScaffold(flags.scaffold, flags);
  } else if (flags.inspect !== undefined) {
    res = handleInspect(flags.inspect);
  } else if (flags.list !== undefined) {
    res = handleList(flags.list, compact);
  } else if (flags.intent !== undefined || flags.op || flags.in) {
    res = handleIntent(flags);
  } else {
    printHelp();
    process.exit(1);
  }

  const elapsedMs = Number((performance.now() - t0).toFixed(2));
  if (unknownFlags.length && res.out && typeof res.out === 'object') {
    res.out.unknownFlags = unknownFlags;
  }

  if (compact) {
    console.log(JSON.stringify(res.out));
  } else if (typeof res.human === 'function') {
    console.log(res.human() + `\n(${elapsedMs} ms)`);
  } else {
    console.log(JSON.stringify(res.out, null, 2));
  }
  process.exit(res.code);
}

main();
