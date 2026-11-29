#!/usr/bin/env node
/**
 * cli/catalog.mjs — Progressive-disclosure discovery, inspection, scaffolding,
 * and pre-Chrome budget-check CLI for Inkpress (`ink catalog`).
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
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
} from './kit.mjs';
import {
  LESSON_KEYS,
  loadLessonInput,
  lintLesson,
  countWords,
} from './lesson-lint.mjs';
import { resolveTour } from './tour.mjs';
import { buildSlotScaffold } from './init.mjs';

const require = createRequire(import.meta.url);
const lmath = require('../engine/lmath.js');

const BOOL_FLAGS = new Set(['compact', 'force', 'help', 'h', 'json']);
const KNOWN_VALUE_FLAGS = new Set([
  'intent', 'q', 'list', 'inspect', 'scaffold', 'name', 'out', 'pattern',
  'ops', 'budget-check', 'op', 'in', 'format', 'mode', 'limit',
]);

export function parseCatalogArgs(argv) {
  const pos = [];
  const flags = {};
  const unknownFlags = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { flags.help = true; continue; }
    if (a === '--') { pos.push(...argv.slice(i + 1)); break; }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 2) {
        const k = a.slice(2, eq);
        flags[k] = a.slice(eq + 1);
        if (!BOOL_FLAGS.has(k) && !KNOWN_VALUE_FLAGS.has(k)) unknownFlags.push(k);
        continue;
      }
      const k = a.slice(2);
      if (BOOL_FLAGS.has(k)) { flags[k] = true; continue; }
      const next = argv[i + 1];
      if (!KNOWN_VALUE_FLAGS.has(k)) {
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

function catalogUsage() {
  return [
    'usage: ink catalog <mode> [options]',
    '  --intent "<query>"                  [--op <op>] [--in <in>] [--format <fmt>] [--mode <eco|standard|premium>] [--limit <n>] [--compact]',
    '  --list <parts|tiles|cuts|fx|forms|patterns|lessons|details|comps|cues|all> [--compact]',
    '  --inspect <target>                  [--compact]',
    '  --scaffold <slot|film> --name <id>  [--out <path>] [--pattern <pat>] [--ops <fn,...>] [--force] [--compact]',
    '  --budget-check <file>               [--mode <eco|standard|premium>] [--compact]',
    'exit codes: 0=ok/warn-only  1=bad args/missing  2=budget-check fail',
  ].join('\n');
}

// ---------- Kit Cache (Within Process) ----------
let cachedKit = null;
function getCatalogKit({ includeParts = false, includeLooks = false } = {}) {
  if (cachedKit && (!includeParts || cachedKit._hasParts) && (!includeLooks || cachedKit._hasLooks)) {
    return cachedKit;
  }
  const profile = loadProfile();
  const libraryDir = getLibraryDir(profile);
  const kit = loadKit({ includeParts, includeLooks, libraryDir });
  kit._hasParts = includeParts;
  kit._hasLooks = includeLooks;
  cachedKit = kit;
  return kit;
}

// ---------- Dynamic Ink.detail.* / Ink.asset.* / Ink.cue.* / Ink.fx.* Extraction ----------
let detailMetaCache = null;

function extractBalancedBlock(src, openIdx) {
  let depth = 1;
  let i = openIdx + 1;
  let quote = null;
  let inLineComment = false;
  let inBlockComment = false;
  while (i < src.length && depth > 0) {
    const ch = src[i];
    const next = src[i + 1];
    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
    } else if (inBlockComment) {
      if (ch === '*' && next === '/') { inBlockComment = false; i += 1; }
    } else if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = null;
    } else {
      if (ch === '/' && next === '/') { inLineComment = true; i += 1; }
      else if (ch === '/' && next === '*') { inBlockComment = true; i += 1; }
      else if (ch === '"' || ch === "'" || ch === '`') quote = ch;
      else if (ch === '{') depth += 1;
      else if (ch === '}') depth -= 1;
    }
    i += 1;
  }
  return src.slice(openIdx, i);
}

function parseFxDefsFromSource(src, out) {
  const defRe = /(?:Ink\.fx\.|\b)define\s*\(\s*(['"`])([A-Za-z0-9_.-]+)\1\s*,\s*\{/g;
  let m;
  while ((m = defRe.exec(src))) {
    const id = m[2];
    const openIdx = m.index + m[0].length - 1;
    const block = extractBalancedBlock(src, openIdx);
    const head = block.split(/\bdraw\s*(?::\s*function|\()/)[0] || block;
    const useM = /\buse\s*:\s*(['"])((?:\\.|(?!\1).)*)\1/.exec(head);
    const needsArrM = /\bneeds\s*:\s*\[([^\]]*)\]/.exec(head);
    const needsStrM = !needsArrM && /\bneeds\s*:\s*(['"])((?:\\.|(?!\1).)*)\1/.exec(head);
    const durM = /\bdur\s*:\s*(\d+(?:\.\d+)?)/.exec(head);
    const movingM = /\bmoving\s*:\s*(true|false)/.exec(head);
    const focusM = /\bfocus\s*:\s*(true|false)/.exec(head);
    const aliasArrM = /\baliases?\s*:\s*\[([^\]]*)\]/.exec(head);
    const aliasStrM = !aliasArrM && /\baliases?\s*:\s*(['"])((?:\\.|(?!\1).)*)\1/.exec(head);

    let needs;
    if (needsArrM) {
      needs = [...needsArrM[1].matchAll(/(['"])((?:\\.|(?!\1).)*)\1/g)].map((x) => x[2]);
    } else if (needsStrM) {
      needs = [needsStrM[2]];
    }
    const entry = {
      id,
      api: 'Ink.fx',
      sig: `Ink.fx.run(S,'${id}',A,p,o)`,
      ...(needs && needs.length ? { needs } : {}),
      ...(durM ? { dur: Number(durM[1]) } : {}),
      ...(movingM ? { moving: movingM[1] === 'true' } : {}),
      ...(focusM ? { focus: focusM[1] === 'true' } : {}),
      use: useM ? useM[2] : `anchor-bound ${id} effect`,
    };
    out[`fx:${id}`] = entry;

    const aliases = aliasArrM
      ? [...aliasArrM[1].matchAll(/(['"])((?:\\.|(?!\1).)*)\1/g)].map((x) => x[2])
      : (aliasStrM ? [aliasStrM[2]] : []);
    for (const al of aliases) {
      if (al && !out[`fx:${al}`]) {
        out[`fx:${al}`] = { ...entry, id: al, sig: `Ink.fx.run(S,'${al}',A,p,o)`, aliasOf: id };
      }
    }
  }
  const aliasRe = /(?:Ink\.fx\.|\b)alias\s*\(\s*(['"`])([A-Za-z0-9_.-]+)\1\s*,\s*(['"`])([A-Za-z0-9_.-]+)\3/g;
  while ((m = aliasRe.exec(src))) {
    const [, , al, , tgt] = m;
    if (al && !out[`fx:${al}`] && out[`fx:${tgt}`]) {
      out[`fx:${al}`] = { ...out[`fx:${tgt}`], id: al, sig: `Ink.fx.run(S,'${al}',A,p,o)`, aliasOf: tgt };
    }
  }
}

function scanDynamicEngineMeta(kit = null) {
  if (detailMetaCache && !kit) return detailMetaCache;
  const out = Object.create(null);
  if (detailMetaCache) Object.assign(out, detailMetaCache);
  const engineDir = path.join(ROOT, 'engine');
  let engineFiles = [];
  try {
    engineFiles = fs.readdirSync(engineDir)
      .filter((f) => /^(?:detail-|tiles-|asset|cue|fx(?:\.js|-)).*\.js$|^fx\.js$/.test(f))
      .sort()
      .map((f) => path.join(engineDir, f));
  } catch {
    engineFiles = [
      path.join(engineDir, 'detail-net.js'),
      path.join(engineDir, 'detail-tissue.js'),
      path.join(engineDir, 'tiles-bio.js'),
      path.join(engineDir, 'fx.js'),
    ];
  }

  for (const fp of engineFiles) {
    if (!fs.existsSync(fp)) continue;
    const src = fs.readFileSync(fp, 'utf8');
    const base = path.basename(fp);
    if (/^fx(?:\.js|-.*\.js)$/.test(base)) {
      parseFxDefsFromSource(src, out);
    }
    const re = /Ink\.(detail|asset|cue)\.([A-Za-z0-9_]+)\s*=\s*function(?:\s+[A-Za-z0-9_]+)?\s*\([^)]*\)\s*\{/g;
    let m;
    while ((m = re.exec(src))) {
      const ns = m[1];
      const id = m[2];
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
      const pre = src.slice(Math.max(0, m.index - 280), m.index);
      const commentLines = pre.match(/\/\*\*[\s\S]*?\*\/|(?:\/\/[^\n]*\n)+$/);
      let doc = '';
      if (commentLines) {
        doc = commentLines[0].replace(/\/\*+|\*+\/|\/\/|\*/g, ' ').replace(/\s+/g, ' ').trim();
        if (doc.length > 96) doc = doc.slice(0, 93) + '...';
      }
      const pack = base.includes('net') ? 'dl' : base.includes('tissue') || base.includes('bio') ? 'bio' : 'core';
      const key = ns === 'detail' ? id : `${ns}:${id}`;
      out[key] = {
        id,
        api: `Ink.${ns}`,
        pack,
        sig: `Ink.${ns}.${id}(S, box, opts)`,
        opts: [...optsSet].slice(0, 12),
        use: doc || `detailed ${id} ${ns} helper`,
      };
    }
  }

  if (kit && kit.Ink) {
    for (const ns of ['detail', 'asset', 'cue']) {
      const reg = kit.Ink[ns];
      if (!reg || typeof reg !== 'object') continue;
      for (const id of Object.keys(reg)) {
        const key = ns === 'detail' ? id : `${ns}:${id}`;
        if (!out[key]) {
          const val = reg[id];
          out[key] = {
            id,
            api: `Ink.${ns}`,
            pack: 'core',
            sig: `Ink.${ns}.${id}(S, box, opts)`,
            opts: Array.isArray(val?.opts) ? val.opts : [],
            use: (val && val.use) || `registered ${ns} helper`,
          };
        }
      }
    }
    if (kit.Ink.fx && typeof kit.Ink.fx.list === 'function') {
      for (const item of kit.Ink.fx.list()) {
        const id = typeof item === 'string' ? item : item?.id;
        if (!id || out[`fx:${id}`]) continue;
        const spec = typeof item === 'object' ? item : (typeof kit.Ink.fx.get === 'function' ? kit.Ink.fx.get(id) : null);
        out[`fx:${id}`] = {
          id,
          api: 'Ink.fx',
          sig: `Ink.fx.run(S,'${id}',A,p,o)`,
          ...(spec?.needs ? { needs: spec.needs } : {}),
          ...(spec?.dur != null ? { dur: spec.dur } : {}),
          ...(spec?.moving != null ? { moving: Boolean(spec.moving) } : {}),
          ...(spec?.focus != null ? { focus: Boolean(spec.focus) } : {}),
          use: (spec && spec.use) || `registered fx ${id}`,
        };
      }
    }
  } else {
    detailMetaCache = out;
  }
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

const BUILTIN_PART_OPTS = Object.assign(Object.create(null), {
  lamp: ['on', 'c', 'dir', 'baseC', 'a', 'draw', 'live'],
  photon: ['phase', 'c', 'len', 'amp', 'lambda', 'a', 'draw', 'live'],
  atom: ['orbits', 'er', 'ea', 'c', 'cn', 'nr', 'r', 'trail', 'spin', 'ow', 'elive'],
  dial: ['v', 'c', 'a', 'draw', 'live'],
  gauge: ['v', 'c', 'bodyC', 'a', 'draw', 'live'],
  cuvette: ['w', 'h', 'c', 'tone', 'n', 'seed', 'level', 'wall', 'pr', 'wave'],
  wheel: ['angle', 'c', 'spokes', 'a', 'draw', 'live'],
  ladder: ['levels', 'at', 'c', 'w', 'size', 'rr', 'a', 'draw', 'live'],
  medallion: ['c', 'fill', 'sticker', 'stickerScale', 'flip', 'a', 'draw', 'live'],
});

const BUILTIN_PART_USE = Object.assign(Object.create(null), {
  lamp: 'bulb with filament, ribbed base and ray ticks driven by `on` (0..1)',
  photon: 'sine wave packet with arrowhead scrolled by `phase`',
  atom: 'nucleus + electron orbit(s) with tapering trail',
  dial: 'scalloped rotary knob with 270-deg scale driven by `v` (0..1)',
  gauge: 'round meter with 7 ticks, shaded sweep and tapered needle driven by `v`',
  cuvette: 'open glass vessel with wavy tone liquid and seeded particles `n`',
  wheel: 'shaded tyre ring, spokes and marked c3 spoke rotated by `angle`',
  ladder: 'vertical energy/level rail with math rungs and continuous rider dot `at`',
  medallion: 'sticker inside dashed felt ring on shaded disc',
});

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
  const valid = ['parts', 'tiles', 'cuts', 'fx', 'forms', 'patterns', 'lessons', 'details', 'comps', 'cues', 'all'];
  if (!valid.includes(cat)) {
    return { code: 1, out: { ok: false, error: `list: expected one of ${valid.join('|')}, got ${JSON.stringify(cat)}` } };
  }

  if (cat === 'cuts') {
    const items = V8_CUTS_META.map((c) => ({ ...c, source: 'v8' }));
    const payload = { ok: true, category: 'cuts', count: items.length, items };
    return { code: 0, out: payload, human: () => formatListHuman(cat, payload, compact) };
  }
  if (cat === 'details') {
    const meta = Object.values(scanDynamicEngineMeta());
    const items = meta.filter((d) => d.api === 'Ink.detail' || d.api === 'Ink.asset');
    const payload = { ok: true, category: 'details', count: items.length, items };
    return { code: 0, out: payload, human: () => formatListHuman(cat, payload, compact) };
  }
  if (cat === 'comps') {
    const kit = getCatalogKit();
    const list = kit.Ink.comp && typeof kit.Ink.comp.list === 'function' ? kit.Ink.comp.list() : [];
    const items = list.map((c) => ({
      id: c.id,
      api: 'Ink.comp',
      domain: c.domain,
      tags: c.tags || [],
      parts: c.parts || [],
      states: c.states || [],
      use: c.summary || `3-LOD ${c.domain} component`,
      sig: `Ink.comp.render(S, '${c.id}', box, { size, state, focus })`,
    }));
    const payload = { ok: true, category: 'comps', count: items.length, items };
    return { code: 0, out: payload, human: () => formatListHuman(cat, payload, compact) };
  }
  if (cat === 'cues') {
    const kit = getCatalogKit();
    const verbsObj = kit.Ink.cue && typeof kit.Ink.cue.verbs === 'function' ? kit.Ink.cue.verbs() : {};
    const items = Object.entries(verbsObj).map(([id, v]) => ({
      id,
      api: 'Ink.cue',
      dur: v.dur,
      ease: v.ease,
      focus: Boolean(v.focus),
      moving: Boolean(v.moving),
      overlay: Boolean(v.overlay),
      ...(v.kinds ? { kinds: v.kinds } : {}),
      sig: `['${id}', target, opts]`,
      use: `${v.overlay ? 'overlay' : 'channel'} cue (${v.dur}s, ease:${v.ease}${v.kinds ? `, kinds:${v.kinds.join('|')}` : ''})`,
    }));
    const payload = { ok: true, category: 'cues', count: items.length, items };
    return { code: 0, out: payload, human: () => formatListHuman(cat, payload, compact) };
  }
  if (cat === 'fx') {
    const dm = Object.values(scanDynamicEngineMeta());
    const fxItems = dm.filter((d) => d.api === 'Ink.fx');
    const cues = dm.filter((d) => d.api === 'Ink.cue');
    const payload = {
      ok: true,
      category: 'fx',
      ...(fxItems.length ? { fx: compact ? fxItems.map((f) => f.id) : fxItems } : {}),
      ops: [...lmath.OPS],
      acts: Object.keys(lmath.act),
      calcStyles: [...LESSON_KEYS.calcStyles],
      doVerbs: ['calc', 'morph', 'activate', 'knob', 'wait', 'think'],
      deprecatedV2Verbs: ['dotUnroll', 'addBias', 'fanOut', 'zoomIn', 'zoomOut', 'enter', 'exit', 'focusRow', 'focusCol'],
      qStyles: [...LESSON_KEYS.qStyles],
      ...(cues.length ? { cues } : {}),
    };
    return { code: 0, out: payload, human: () => formatListHuman(cat, payload, compact) };
  }
  if (cat === 'lessons') {
    const items = scanLessons();
    const payload = { ok: true, category: 'lessons', count: items.length, items };
    return { code: 0, out: payload, human: () => formatListHuman(cat, payload, compact) };
  }

  const needParts = cat === 'parts' || cat === 'all';
  const kit = getCatalogKit({ includeParts: needParts });
  const dynamicMeta = needParts ? scanDynamicEngineMeta(kit) : {};

  const buildParts = () => {
    const items = [];
    for (const p of kit.partsMeta) {
      items.push({ id: p.name, api: 'S.part', pack: 'core', opts: BUILTIN_PART_OPTS[p.name] || ['c', 'a', 'draw', 'live'], use: p.use || BUILTIN_PART_USE[p.name] || '' });
    }
    for (const st of kit.stickersMeta) {
      items.push({ id: st.name, api: 'S.sticker', pack: 'stickers', opts: ['c', 'a', 'flip', 'shade'], use: st.use || '2-layer riso sticker mask' });
    }
    for (const d of Object.values(dynamicMeta)) {
      if (d.api === 'Ink.detail' || d.api === 'Ink.asset') {
        items.push({ id: d.id, api: d.api, pack: d.pack, opts: d.opts, use: d.use });
      }
    }
    return items;
  };

  const buildTiles = () => {
    const items = [];
    const core = kit.Ink.tiles('core');
    const coreSet = new Set(core);
    const ordered = [...core, ...kit.Ink.tiles().filter((t) => !coreSet.has(t))];
    for (const tn of ordered) {
      const def = kit.Ink.tile(tn);
      const req = Object.keys((def.schema && def.schema.req) || {});
      const opt = Object.keys((def.schema && def.schema.opt) || {});
      items.push({
        id: tn,
        scope: 'tile',
        pack: def.pack,
        fields: [...req, ...opt],
        use: def.use,
      });
    }
    const blk = kit.Ink.form('blocks');
    for (const k of (blk.kinds || [])) {
      items.push({ id: k, scope: 'blocks-kind', pack: 'core', fields: [], use: `built-in blocks kind "${k}"` });
    }
    return items;
  };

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
  if (cat === 'parts') {
    const items = buildParts();
    payload = { ok: true, category: 'parts', count: items.length, items };
  } else if (cat === 'tiles') {
    const items = buildTiles();
    payload = { ok: true, category: 'tiles', count: items.length, items };
  } else if (cat === 'forms') {
    const items = buildForms();
    payload = { ok: true, category: 'forms', count: items.length, items };
  } else if (cat === 'patterns') {
    const items = buildPatterns();
    payload = { ok: true, category: 'patterns', count: items.length, items };
  } else {
    const partsList = buildParts();
    const tilesList = buildTiles();
    const detailsList = Object.values(dynamicMeta).filter((d) => d.api === 'Ink.detail' || d.api === 'Ink.asset');
    const compsList = kit.Ink.comp && typeof kit.Ink.comp.list === 'function' ? kit.Ink.comp.list() : [];
    const cuesList = kit.Ink.cue && typeof kit.Ink.cue.verbs === 'function' ? Object.keys(kit.Ink.cue.verbs()) : [];
    payload = {
      ok: true,
      category: 'all',
      parts: partsList.length,
      tiles: tilesList.length,
      details: detailsList.length,
      comps: compsList.length,
      cues: cuesList.length,
      cuts: V8_CUTS_META.length,
      fx: lmath.OPS.length,
      forms: buildForms().map((f) => f.id),
      patterns: buildPatterns().map((p) => p.id),
      lessons: scanLessons().map((l) => l.id),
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
      `PARTS: ${payload.parts} | TILES: ${payload.tiles} | DETAILS: ${payload.details} | COMPS: ${payload.comps || 0} | CUES: ${payload.cues || 0} | CUTS: ${payload.cuts} | OPS: ${payload.fx}`,
    ].join('\n');
  }
  if (cat === 'fx') {
    return [
      ...(Array.isArray(payload.fx) && payload.fx.length
        ? [`FX (${payload.fx.length}): ${payload.fx.map((f) => (typeof f === 'string' ? f : `${f.id} (${f.use})`)).join(', ')}`]
        : []),
      `OPS: ${payload.ops.join(', ')}`,
      `ACTS: ${payload.acts.join(', ')}`,
      `CALC STYLES: ${payload.calcStyles.join(', ')}`,
      `DO VERBS (v8): ${payload.doVerbs.join(', ')}`,
      `Q STYLES: ${payload.qStyles.join(', ')}`,
    ].join('\n');
  }
  return (payload.items || []).map((it) => `${it.id}${it.api ? ` [${it.api}]` : ''}: ${it.use || it.sig || (it.ops || []).join(',')}`).join('\n');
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

const OP_SCHEMAS = Object.assign(Object.create(null), {
  matvec: '{ out, fn: "matvec", W, x }',
  add: '{ out, fn: "add", a, b }',
  sub: '{ out, fn: "sub", a, b }',
  mul: '{ out, fn: "mul", a, b }',
  div: '{ out, fn: "div", a, b }',
  map: '{ out, fn: "map", of, act: "relu|sigmoid|tanh|exp|identity|square|abs" }',
  sum: '{ out, fn: "sum", of }',
  dot: '{ out, fn: "dot", a, b }',
  pick: '{ out, fn: "pick", of, row|col|cell:[i,j] }',
});

function handleInspect(target) {
  if (!target) return { code: 1, out: { ok: false, error: 'inspect: target required' } };
  let ns = null;
  let name = target;
  if (target.includes(':')) {
    const idx = target.indexOf(':');
    ns = target.slice(0, idx);
    name = target.slice(idx + 1);
  }

  const slotPayload = () => ({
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
    scaffold: 'ink catalog --scaffold slot --name <id> --compact',
  });

  const tourPayload = () => ({
    ok: true,
    kind: 'tour',
    id: 'tour',
    schema: '{ id, tour: { overview: "<spec|recipe>", intro?: "still"|"build", stops: [{ at, fig }]{1..4} } }',
    cmd: 'ink init --tour --overview <spec|recipe> --stops <part>=<spec|recipe> --out figs/<id>.json',
  });

  // Fast paths that avoid full loadKit()
  if (ns === 'detail' || ns === 'asset') {
    const dm = scanDynamicEngineMeta();
    const key = ns === 'detail' ? name : `asset:${name}`;
    const d = Object.hasOwn(dm, key) ? dm[key] : null;
    if (!d) return { code: 1, out: { ok: false, error: `inspect: unknown target ${JSON.stringify(target)}` } };
    const hit = { ok: true, kind: ns, ...d };
    return { code: 0, out: hit, human: () => Object.entries(hit).filter(([k]) => k !== 'ok').map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n') };
  }
  if (ns === 'cut' || ns === 'op' || ns === 'lesson' || ns === 'object' || ns === 'fx') {
    let hit = null;
    if (ns === 'cut') {
      const v8 = V8_CUTS_META.find((c) => c.id === name);
      if (v8) hit = { ok: true, kind: 'cut', source: 'v8', ...v8 };
    } else if (ns === 'fx') {
      const dm = scanDynamicEngineMeta();
      const fx = Object.hasOwn(dm, `fx:${name}`) ? dm[`fx:${name}`] : null;
      if (fx) {
        hit = { ok: true, kind: 'fx', ...fx };
      } else {
        const c = Object.hasOwn(dm, `cue:${name}`) ? dm[`cue:${name}`] : null;
        if (c) hit = { ok: true, kind: 'cue', ...c };
      }
    } else if (ns === 'op') {
      if (lmath.OPS.includes(name) && Object.hasOwn(OP_SCHEMAS, name)) {
        hit = { ok: true, kind: 'op', id: name, schema: OP_SCHEMAS[name], acts: name === 'map' ? Object.keys(lmath.act) : undefined };
      } else if (lmath.act && Object.hasOwn(lmath.act, name)) {
        hit = { ok: true, kind: 'act', id: name, op: 'map', schema: `{ out, fn: "map", of, act: "${name}" }` };
      } else if (Object.hasOwn(lmath, name) && typeof lmath[name] === 'function') {
        hit = { ok: true, kind: 'lmath-fn', id: name, api: `lmath.${name}`, ...(name === 'softmax' ? { lessonPipeline: 'map(exp) -> sum -> div' } : {}) };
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
    const hit = name === 'slot' ? slotPayload() : tourPayload();
    return { code: 0, out: hit, human: () => Object.entries(hit).filter(([k]) => k !== 'ok').map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n') };
  }

  const kit = getCatalogKit({ includeParts: ns === 'part' || !ns });
  const detailMeta = scanDynamicEngineMeta(kit);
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

  const tryDetail = (n) => (Object.hasOwn(detailMeta, n) ? { ok: true, kind: 'detail', ...detailMeta[n] } : null);

  const tryTile = (n) => {
    if (!kit.Ink.tiles().includes(n)) return null;
    const t = kit.Ink.tile(n);
    return {
      ok: true,
      kind: 'tile',
      id: n,
      pack: t.pack,
      w: t.w,
      h: t.h,
      schema: outlineSchemaCompact(t.schema),
      use: t.use,
    };
  };

  const tryPart = (n) => {
    const bp = kit.partsMeta.find((x) => x.name === n);
    if (bp) return { ok: true, kind: 'part', id: n, api: 'S.part', pack: 'core', opts: BUILTIN_PART_OPTS[n] || [], use: bp.use || BUILTIN_PART_USE[n] || '', sig: `S.part('${n}', x, y, size, opts)` };
    const st = kit.stickersMeta.find((x) => x.name === n);
    if (st) return { ok: true, kind: 'sticker', id: n, api: 'S.sticker', pack: 'stickers', opts: ['c', 'a', 'flip', 'shade'], use: st.use || '2-layer riso sticker mask', sig: `S.sticker('${n}', x, y, size, opts)` };
    return null;
  };

  const tryCut = (n) => {
    const v8 = V8_CUTS_META.find((c) => c.id === n);
    return v8 ? { ok: true, kind: 'cut', source: 'v8', ...v8 } : null;
  };

  const tryOp = (n) => {
    if (lmath.OPS.includes(n) && Object.hasOwn(OP_SCHEMAS, n)) return { ok: true, kind: 'op', id: n, schema: OP_SCHEMAS[n], acts: n === 'map' ? Object.keys(lmath.act) : undefined };
    if (lmath.act && Object.hasOwn(lmath.act, n)) return { ok: true, kind: 'act', id: n, op: 'map', schema: `{ out, fn: "map", of, act: "${n}" }` };
    if (Object.hasOwn(lmath, n) && typeof lmath[n] === 'function') {
      return { ok: true, kind: 'lmath-fn', id: n, api: `lmath.${n}`, ...(n === 'softmax' ? { lessonPipeline: 'map(exp) -> sum -> div' } : {}) };
    }
    return null;
  };

  const tryLesson = (n) => {
    const ls = scanLessons().find((l) => l.id === n);
    return ls ? { ok: true, kind: 'lesson', ...ls } : null;
  };

  const tryObject = (n) => (LESSON_KEYS.objectKinds.includes(n) ? { ok: true, kind: 'object', id: n } : null);

  const tryComp = (n) => {
    if (!kit.Ink.comp || !kit.Ink._comps || !Object.hasOwn(kit.Ink._comps, n)) return null;
    const c = kit.Ink.comp.get(n);
    const kebab = n.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
    const cardRel = `engine/comps/${c.domain}/${kebab}.card.md`;
    const cardPath = path.join(ROOT, cardRel);
    const card = fs.existsSync(cardPath) ? fs.readFileSync(cardPath, 'utf8').trim() : null;
    return {
      ok: true,
      kind: 'comp',
      id: c.id,
      api: 'Ink.comp',
      domain: c.domain,
      tags: c.tags || [],
      summary: c.summary || '',
      params: c.params || {},
      defaults: c.defaults || {},
      states: Object.keys(c.states || {}),
      parts: c.parts || [],
      lod: c.lod || { s: 200, m: 560, l: 900 },
      sig: `Ink.comp.render(S, '${c.id}', box, { size, state, focus })`,
      ...(card ? { cardPath: cardRel, card } : {}),
    };
  };

  const tryCue = (n) => {
    if (!kit.Ink.cue || typeof kit.Ink.cue.verbs !== 'function') return null;
    const verbs = kit.Ink.cue.verbs();
    if (!Object.hasOwn(verbs, n)) return null;
    const v = verbs[n];
    return {
      ok: true,
      kind: 'cue',
      id: n,
      api: 'Ink.cue',
      ...v,
      sig: `['${n}', target, opts]`,
    };
  };

  const tryMicro = (n) => {
    if (!kit.Ink.micro || !Object.hasOwn(kit.Ink.micro, n) || typeof kit.Ink.micro[n] !== 'function') return null;
    return {
      ok: true,
      kind: 'micro',
      id: n,
      api: 'Ink.micro',
      sig: `Ink.micro.${n}(S, ...)`,
    };
  };

  const tryFx = (n) => (Object.hasOwn(detailMeta, `fx:${n}`) ? { ok: true, kind: 'fx', ...detailMeta[`fx:${n}`] } : null);

  let hit = null;
  if (ns === 'form') hit = tryForm(name);
  else if (ns === 'pattern') hit = tryPattern(name);
  else if (ns === 'slot') hit = slotPayload();
  else if (ns === 'tour') hit = tourPayload();
  else if (ns === 'tile') hit = tryTile(name);
  else if (ns === 'part') hit = tryPart(name);
  else if (ns === 'comp') hit = tryComp(name);
  else if (ns === 'cue') hit = tryCue(name);
  else if (ns === 'micro') hit = tryMicro(name);
  else {
    hit = tryForm(name)
      || tryPattern(name)
      || (name === 'slot' ? slotPayload() : null)
      || (name === 'tour' ? tourPayload() : null)
      || tryComp(name)
      || tryCue(name)
      || tryFx(name)
      || tryMicro(name)
      || tryDetail(name)
      || tryTile(name)
      || tryPart(name)
      || tryCut(name)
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
const KEEP_S = new Set(['axis', 'basis', 'loss', 'cross', 'class', 'gauss', 'focus', 'bias', 'bayes', 'series']);
const INFLECTIONS = Object.assign(Object.create(null), {
  matrices: 'matrix',
  matrice: 'matrix',
  vectors: 'vector',
  means: 'mean',
  averages: 'average',
  expectations: 'expectation',
  multiplication: 'multiply',
  multiplying: 'multiply',
  multiplies: 'multiply',
  products: 'product',
  embeddings: 'embed',
  embedding: 'embed',
  projections: 'project',
  projection: 'project',
  projecting: 'project',
  transformers: 'transformer',
  attending: 'attention',
  encoders: 'encoder',
  encode: 'encoder',
  encoding: 'encoder',
  decoders: 'decoder',
  decode: 'decoder',
  decoding: 'decoder',
  architectures: 'architecture',
  arch: 'architecture',
  networks: 'network',
  models: 'model',
  layers: 'layer',
  weights: 'weight',
  biases: 'bias',
  tensors: 'tensor',
  transformations: 'transform',
  transformation: 'transform',
  transforms: 'transform',
  transforming: 'transform',
  rotations: 'rotate',
  rotation: 'rotate',
  rotating: 'rotate',
  shearing: 'shear',
  shears: 'shear',
  eigenvalues: 'eigen',
  eigenvectors: 'eigen',
  eigenvalue: 'eigen',
  eigenvector: 'eigen',
  determinants: 'determinant',
  equations: 'equation',
  formulas: 'formula',
  ratios: 'ratio',
  fractions: 'fraction',
  frac: 'fraction',
  activations: 'activation',
  activate: 'activation',
  activating: 'activation',
  trees: 'tree',
  dendrograms: 'dendrogram',
  clustering: 'cluster',
  clusters: 'cluster',
  hierarchical: 'hierarchy',
  taxonomic: 'taxonomy',
  tables: 'table',
  datasets: 'dataset',
  records: 'record',
  distributions: 'distribute',
  distribution: 'distribute',
  distributing: 'distribute',
  histograms: 'histogram',
  gaussian: 'gauss',
  samples: 'sample',
  sampling: 'sample',
  variances: 'variance',
  trends: 'trend',
  curves: 'curve',
  losses: 'loss',
  epochs: 'epoch',
  rates: 'rate',
  regressions: 'regression',
  regress: 'regression',
  correlations: 'correlation',
  correlate: 'correlation',
  residuals: 'residual',
  points: 'point',
  proportions: 'proportion',
  percentages: 'percent',
  percentage: 'percent',
  shares: 'share',
  compositions: 'composition',
  compose: 'composition',
  processes: 'process',
  pipelines: 'pipeline',
  pathways: 'pathway',
  cycles: 'cycle',
  steps: 'step',
  animated: 'animate',
  animation: 'animate',
  groups: 'group',
  parts: 'part',
  values: 'value',
  numbers: 'number',
  dots: 'dot',
  angles: 'angle',
});

const SYNONYMS = Object.assign(Object.create(null), {
  multiply: ['product', 'matvec'],
  matmul: ['multiply', 'product', 'matvec'],
  product: ['multiply', 'matvec', 'dot'],
  dotproduct: ['dot', 'matvec'],
  average: ['mean'],
  expectation: ['mean'],
  attention: ['next-word', 'blocks'],
  transformer: ['attention', 'next-word', 'blocks'],
  convolution: ['kernel', 'image', 'unet'],
  regression: ['linear-fit', 'scatter'],
  classification: ['softmax', 'bars'],
});

const STOP_WORDS = new Set(['the', 'and', 'for', 'two', 'with', 'from', 'that', 'this', 'how', 'why', 'what', 'are', 'its', 'into', 'over', 'per', 'show', 'one', 'each', 'between', 'which', 'more', 'than']);
const FORM_NOUNS = new Set(['matrix', 'vector', 'tree', 'table', 'flow', 'equation', 'scale']);

function normalizeToken(w) {
  const low = String(w || '').toLowerCase();
  if (!low) return '';
  if (Object.hasOwn(INFLECTIONS, low)) return INFLECTIONS[low];
  if (low.length > 3 && low.endsWith('s') && !low.endsWith('ss') && !low.endsWith('us') && !low.endsWith('is') && !KEEP_S.has(low)) {
    const stem = low.slice(0, -1);
    return Object.hasOwn(INFLECTIONS, stem) ? INFLECTIONS[stem] : stem;
  }
  return low;
}

function tokenizeQuery(q) {
  const raw = String(q || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => (w.length >= 2) && !STOP_WORDS.has(w));
  const expanded = new Set();
  for (const w of raw) {
    expanded.add(w);
    const norm = normalizeToken(w);
    if (norm) expanded.add(norm);
    if (Object.hasOwn(SYNONYMS, w)) for (const s of SYNONYMS[w]) expanded.add(s);
    if (norm && Object.hasOwn(SYNONYMS, norm)) for (const s of SYNONYMS[norm]) expanded.add(s);
  }
  return { raw, expanded: [...expanded] };
}

function fieldTokenSet(fields) {
  const set = new Set();
  for (const f of fields.flat()) {
    if (f == null || f === false) continue;
    const parts = String(f).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    for (const p of parts) {
      set.add(p);
      const n = normalizeToken(p);
      if (n) set.add(n);
    }
  }
  return set;
}

function scoreWordBoundary(tokens, weightMap) {
  let sc = 0;
  for (const [text, w] of weightMap) {
    if (text == null || text === '') continue;
    const tokSet = fieldTokenSet([text]);
    for (const tok of tokens) {
      const nt = normalizeToken(tok);
      if (tokSet.has(tok) || (nt && tokSet.has(nt))) sc += w;
    }
  }
  return sc;
}

function inferIntent(rawTokens, expandedTokens) {
  const tokSet = new Set();
  for (const w of [...rawTokens, ...expandedTokens]) {
    tokSet.add(w);
    tokSet.add(normalizeToken(w));
  }
  const hasAny = (list) => list.some((t) => tokSet.has(t));
  const motionCues = new Set(['animate', 'motion', 'film', 'zoom', 'dive', 'unroll', 'hand', 'slider', 'knob', 'step', 'what', 'morph', 'sweep', 'cascade', 'how', 'work', 'explain', 'why', 'mechanism', 'absorb', 'light', 'sensor']);
  const surface = rawTokens.some((w) => motionCues.has(w) || motionCues.has(normalizeToken(w))) ? 'film' : 'figure';

  // Architecture / NN tokens BEFORE 2D linear-algebra transform
  if (hasAny(['transformer', 'vit', 'attention', 'encoder', 'decoder', 'unet', 'autoencoder', 'architecture', 'pipeline', 'network', 'model', 'neural', 'layer'])) {
    return { op: 'sequence', inType: 'parts', surface };
  }
  if (hasAny(['shear', 'eigen', 'rotate', 'determinant', '2x2', 'basis', 'transform'])) {
    return { op: 'transform', inType: 'matrix', surface };
  }
  if (hasAny(['matrix', 'matmul', 'multiply', 'product', 'matvec', 'weight', 'bias', 'tensor', 'linear'])) {
    return { op: 'calc', inType: 'matrix', surface };
  }
  if (hasAny(['vector', 'cosine', 'dot', 'angle', 'project', 'embed'])) {
    return { op: 'relate', inType: 'vectors', surface };
  }
  if (hasAny(['mean', 'average', 'expectation'])) {
    return { op: 'calc', inType: 'table', surface };
  }
  if (hasAny(['eq', 'equation', 'formula', 'ratio', 'fraction', 'molar', 'molarity', 'relu', 'sigmoid', 'activation', 'softmax'])) {
    return { op: 'calc', inType: 'expr', surface };
  }
  if (hasAny(['tree', 'dendrogram', 'cluster', 'hierarchy', 'taxonomy', 'gini'])) {
    return { op: 'hierarchy', inType: 'tree', surface };
  }
  if (hasAny(['table', 'dataset', 'lookup', 'record'])) {
    return { op: 'lookup', inType: 'table', surface };
  }
  if (hasAny(['absorb', 'light', 'sensor', 'mechanism', 'optical'])) {
    return { op: 'sequence', inType: 'steps', surface: 'film' };
  }
  if (hasAny(['distribute', 'hist', 'histogram', 'normal', 'density', 'gauss', 'sample', 'variance', 'bayes'])) {
    return { op: 'distribute', inType: 'groups', surface };
  }
  if (hasAny(['trend', 'series', 'curve', 'loss', 'epoch', 'rate', 'roc', 'phase'])) {
    return { op: 'relate', inType: 'series', surface };
  }
  if (hasAny(['scatter', 'regression', 'correlation', 'pca', 'point', 'residual'])) {
    return { op: 'relate', inType: 'points', surface };
  }
  if (hasAny(['proportion', 'whole', 'percent', 'share', 'composition'])) {
    return { op: 'part-whole', inType: 'parts', surface };
  }
  if (hasAny(['flow', 'process', 'pathway', 'cycle', 'step'])) {
    return { op: 'sequence', inType: 'steps', surface };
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
  const limit = flags.limit != null ? Math.max(1, Number(flags.limit) || 2) : 2;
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

  const domainTokens = expanded.filter((w) => !FORM_NOUNS.has(w) && !FORM_NOUNS.has(normalizeToken(w)));
  const nounTokens = expanded.filter((w) => FORM_NOUNS.has(w) || FORM_NOUNS.has(normalizeToken(w)));

  // Score Rung 1 recipes
  const recHits = [];
  for (const r of kit.recipesMeta) {
    if (mode === 'eco' && r.slot) continue;
    let pat = null;
    try { pat = r.pattern ? kit.Ink.pattern(r.pattern) : null; } catch { pat = null; }
    const comps = r.tour ? ['static', 'timed'] : (pat && Array.isArray(pat.comps) && pat.comps.length ? pat.comps : ['timed']);
    if (needComp && !comps.includes(needComp)) continue;

    const dSc = scoreWordBoundary(domainTokens, [
      [r.id, 2.5], [r.topic, 2.2], [Array.isArray(r.tags) ? r.tags.join(' ') : '', 2.0], [r.use, 1.2],
    ]);
    const nSc = scoreWordBoundary(nounTokens, [[r.id, 0.8], [r.topic, 0.8], [r.in, 0.6], [r.form, 0.5], [r.use, 0.3]]);
    const exactBonus = domainTokens.some((w) => String(r.topic || '').toLowerCase() === w || String(r.id || '').toLowerCase() === w) ? 1.5 : 0;
    const opMatch = r.op === op;
    const inMatch = Array.isArray(r.in) ? r.in.includes(inType) : r.in === inType;
    const sc = dSc + nSc + exactBonus + (opMatch ? 0.6 : 0) + (inMatch ? 0.5 : 0);

    if (dSc >= 2.0 || (dSc >= 1.2 && nSc > 0) || (!q && opMatch)) {
      recHits.push({
        rung: 1,
        kind: 'recipe',
        id: r.id,
        form: r.form || (r.tour ? 'tour' : 'custom'),
        ...(r.variant ? { variant: r.variant } : {}),
        pattern: r.pattern || 'tour',
        comps,
        use: r.use || '',
        cmd: `ink init --recipe ${r.id} --out figs/${r.id}.json`,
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
    const compatPats = entry.patterns
      .filter((pid) => kit.Ink.patterns().includes(pid))
      .map((pid) => kit.Ink.pattern(pid))
      .filter((pat) => !needComp || (Array.isArray(pat.comps) ? pat.comps : ['timed']).includes(needComp));
    const pat = compatPats[0];
    if (!pat) continue;
    const comps = Array.isArray(pat.comps) && pat.comps.length ? pat.comps : ['timed'];

    const sc = scoreWordBoundary(expanded, [
      [form.id, 1.2], [variant, 1.2], [form.use, 1.0], [form.keywords, 1.8], [entry.ops.join(' '), 0.8], [entry.in.join(' '), 0.8],
    ]) + (entry.ops.includes(op) ? 1.2 : 0) + (entry.in.includes(inType) ? 1.2 : 0);

    pairHits.push({
      rung: 2,
      kind: 'pair',
      form: form.id,
      variant,
      pattern: pat.id,
      comps,
      inspect: variant ? `${form.id}/${variant}` : form.id,
      score: sc,
    });
  }
  pairHits.sort((a, b) => b.score - a.score);

  // Score Lessons + Core Detail/Tile Assets
  const lessons = scanLessons().map((l) => ({
    rung: 2,
    kind: 'film',
    lesson: l.id,
    ops: l.ops,
    shots: l.shots,
    score: scoreWordBoundary(expanded, [[l.id, 2.5], [l.ops.join(' '), 1.0], [l.objects.join(' '), 1.0]]) + (surface === 'film' ? 1.2 : 0),
  })).sort((a, b) => b.score - a.score);

  const detailMeta = scanDynamicEngineMeta(kit);
  const coreAssets = [
    ...Object.values(detailMeta).map((d) => ({ kind: 'detail', id: d.id, inspect: `detail:${d.id}`, use: d.use })),
    ...kit.Ink.tiles().map((id) => ({ kind: 'tile', id, inspect: `tile:${id}`, use: kit.Ink.tile(id).use })),
  ].map((x) => ({
    ...x,
    score: scoreWordBoundary(domainTokens, [[x.id, 2.8], [x.use, 1.4]]),
  })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);

  let top = null;
  if (surface === 'film' && lessons[0] && lessons[0].score >= 2.2) {
    top = lessons[0];
  } else if (recHits[0]) {
    top = recHits[0];
  } else if (pairHits[0]) {
    top = pairHits[0];
  } else {
    top = { rung: 3, kind: 'slot', id: 'custom-slot', pattern: 'one-driver', cmd: 'ink init --slot --name custom --out figs/custom.json' };
  }

  const alts = [];
  for (const cand of [...recHits.slice(1, 2), ...pairHits.slice(0, 2), ...lessons.slice(0, 1), ...coreAssets.slice(0, 2)]) {
    if (alts.length >= limit) break;
    if ((cand.id && cand.id === top.id && cand.kind === top.kind) || (cand.lesson && cand.lesson === top.lesson)) continue;
    if (cand.kind === 'pair' && top.kind === 'pair' && cand.form === top.form && cand.variant === top.variant) continue;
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
    intent: flags.compact ? { op, in: inType, surface, format, mode } : { q: q || '', op, in: inType, surface, format, mode },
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
const ACCEPTED_OPS_COMBOS = [
  'pick,mul', 'pick,mul,map', 'map,sum,div', 'matvec', 'matvec,add',
  'matvec,map', 'matvec,add,map', 'dot', 'map', 'sum,div',
];

const SUPPORTED_FILM_TEMPLATES = Object.assign(Object.create(null), {
  'mul,pick': 'pick,mul',
  'map,mul,pick': 'pick,mul,map',
  'div,map,sum': 'map,sum,div',
  'matvec': 'matvec',
  'add,matvec': 'matvec,add',
  'map,matvec': 'matvec,map',
  'add,map,matvec': 'matvec,add,map',
  'dot': 'dot',
  'map': 'map',
  'div,sum': 'sum,div',
});

function resolveFilmTemplateKey(opsArg) {
  if (opsArg === undefined) return { ok: true, key: 'pick,mul' };
  const raw = String(opsArg).split(',').map((s) => s.trim());
  if (!raw.length || raw.some((s) => !s)) {
    return { ok: false, error: `scaffold: invalid --ops ${JSON.stringify(opsArg)}; accepted: ${ACCEPTED_OPS_COMBOS.join(' | ')}` };
  }
  const bad = raw.filter((fn) => !lmath.OPS.includes(fn));
  if (bad.length) {
    return { ok: false, error: `scaffold: unknown op(s) ${bad.join(', ')}; accepted combinations: ${ACCEPTED_OPS_COMBOS.join(' | ')}` };
  }
  const canonical = [...new Set(raw)].sort().join(',');
  if (!Object.hasOwn(SUPPORTED_FILM_TEMPLATES, canonical)) {
    return { ok: false, error: `scaffold: unsupported --ops ${JSON.stringify(opsArg)}; accepted combinations: ${ACCEPTED_OPS_COMBOS.join(' | ')}` };
  }
  return { ok: true, key: SUPPORTED_FILM_TEMPLATES[canonical] };
}

function buildFilmTemplate(id, templateKey) {
  let spec;

  if (templateKey === 'map,sum,div') {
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
  } else if (templateKey.startsWith('matvec')) {
    const withAdd = templateKey.includes('add');
    const withMap = templateKey.includes('map');
    const ops = [{ out: 'wx', fn: 'matvec', W: 'W', x: 'x' }];
    if (withAdd) ops.push({ out: 'z', fn: 'add', a: 'wx', b: 'b' });
    const sumKey = withAdd ? 'z' : 'wx';
    if (withMap) ops.push({ out: 'h', fn: 'map', of: sumKey, act: 'relu' });
    const objects = {
      arch: {
        kind: 'arch',
        blocks: [
          { id: 'in', label: 'input', icon: 'vector', of: 'x', inner: 'x', out: 'x' },
          { id: 'dense', label: 'layer', icon: 'net', inner: withAdd ? ['W', 'b', 'z'] : ['W', 'wx'], in: 'x', out: withMap ? 'h' : sumKey },
        ],
      },
      W: { kind: 'tensor', of: 'W', sym: 'W', role: 'weights', c: 'c4', rowTex: '\\cd{n_#}', colTex: '\\ca{x_#}', block: 'layer' },
      x: { kind: 'tensor', of: 'x', sym: 'x', role: 'input', c: 'c1', rowTex: '\\ca{p_#}', block: 'input' },
      wx: { kind: 'tensor', of: 'wx', sym: 'Wx', role: 'product', c: (withAdd || withMap) ? 'ink' : 'c3', blank: true, rowTex: '\\cd{n_#}', block: 'layer' },
    };
    const beats = [
      { name: 'overview', title: id, shot: 'wide', say: 'Input values pass through weights to produce outputs.' },
      { name: 'meet', shot: ['meet', 'W', 'x'], say: 'Each input scales one column of weights.' },
      { name: 'by hand', shot: ['stage', ['W', 'x', '=', 'wx']], do: [['calc', 'wx']], say: 'Compute each row dot product in turn.' },
    ];
    if (withAdd) {
      objects.b = { kind: 'tensor', of: 'b', sym: 'b', role: 'bias', c: 'c2', rowTex: '\\cd{n_#}', block: 'layer' };
      objects.z = { kind: 'tensor', of: 'z', sym: 'z', role: 'sum', c: withMap ? 'ink' : 'c3', blank: true, rowTex: '\\cd{n_#}', block: 'layer' };
      beats.push({ name: 'bias', shot: ['stage', ['wx', '+', 'b', '=', 'z']], do: [['calc', 'z']], say: 'Add the bias offset to each row product.' });
    }
    if (withMap) {
      objects.curve = { kind: 'plot', fn: 'relu', w: 460, h: 320, xr: [-1.2, 1.2], yr: [-0.2, 1.2], xl: sumKey, tex: `\\max(0, ${sumKey})`, block: 'layer' };
      objects.h = { kind: 'tensor', of: 'h', sym: 'h', role: 'active', c: 'c3', blank: true, rowTex: '\\cc{n_#}', block: 'layer' };
      beats.push({ name: 'activate', shot: ['stage', [sumKey, '→', 'curve', '=', 'h']], do: [['calc', 'h']], say: 'Apply ReLU to keep only positive values.' });
    }
    beats.push({ name: 'what if', shot: ['hero', 'x'], think: { q: 'What happens if x1 grows?', reveal: 'knob' }, do: [['knob', 'x1k', [[0, 0.8], [3, 0.2], [5, 0.8]]]], q: 'Which output turns negative?', say: 'Changing input one shifts every weighted sum.' });
    spec = {
      id,
      seed: 3,
      data: {
        x: [[0.8], [0.4]],
        W: [[0.6, -0.5], [-0.4, 0.9]],
        ...(withAdd ? { b: [[-0.1], [0.2]] } : {}),
      },
      ops,
      knobs: [{ id: 'x1k', bind: 'x[0]', min: 0, max: 1, tex: 'x_1' }],
      objects,
      beats,
    };
  } else if (templateKey === 'dot') {
    spec = {
      id,
      seed: 3,
      data: { q: [[0.8], [0.5], [-0.4]], k: [[0.6], [0.9], [0.2]] },
      ops: [{ out: 'sc', fn: 'dot', a: 'q', b: 'k' }],
      knobs: [{ id: 'q1', bind: 'q[0]', min: -1, max: 1, tex: 'q_1' }],
      objects: {
        q: { kind: 'tensor', of: 'q', sym: 'q', role: 'query', c: 'c1', rowTex: '\\ca{d_#}' },
        k: { kind: 'tensor', of: 'k', sym: 'k', role: 'key', c: 'c4', rowTex: '\\cd{d_#}' },
        sc: { kind: 'tensor', of: 'sc', sym: 's', role: 'score', c: 'c3', blank: true },
      },
      beats: [
        { name: 'overview', title: id, shot: ['stage', ['q', 'k']], say: 'Compare two vectors entry by entry.' },
        { name: 'by hand', shot: ['stage', ['q', '*', 'k', '=', 'sc']], do: [['calc', 'sc']], say: 'Multiply matching entries, then add them up.' },
        { name: 'what if', shot: ['hero', 'q'], think: { q: 'What if query 1 flips sign?', reveal: 'knob' }, do: [['knob', 'q1', [[0, 0.8], [3, -0.6], [5, 0.8]]]], q: 'Can the score turn negative?', say: 'Opposing entries pull the dot product down.' },
      ],
    };
  } else if (templateKey === 'sum,div') {
    spec = {
      id,
      seed: 3,
      data: { x: [[2.0], [4.0], [1.0], [5.0]] },
      ops: [
        { out: 's', fn: 'sum', of: 'x' },
        { out: 'm', fn: 'div', a: 's', b: 4 },
      ],
      knobs: [{ id: 'x1k', bind: 'x[0]', min: 0, max: 8, tex: 'x_1' }],
      objects: {
        x: { kind: 'tensor', of: 'x', sym: 'x', role: 'samples', c: 'c1', rowTex: '\\ca{i_#}' },
        s: { kind: 'tensor', of: 's', sym: 's', role: 'total', c: 'ink', blank: true },
        m: { kind: 'tensor', of: 'm', sym: '\\bar{x}', role: 'mean', c: 'c3', blank: true },
      },
      beats: [
        { name: 'overview', title: id, shot: ['hero', 'x'], say: 'Four sample values combine into one arithmetic mean.' },
        { name: 'by hand', shot: ['stage', ['x', '->', 's', '->', 'm']], do: [['calc', 's'], ['calc', 'm']], say: 'Add all four values, then divide by four.' },
        { name: 'what if', shot: ['hero', 'x'], think: { q: 'What happens if sample 1 grows?', reveal: 'knob' }, do: [['knob', 'x1k', [[0, 2.0], [3, 6.0], [5, 2.0]]]], q: 'How much does the mean shift?', say: 'Adding four to one item lifts the mean by one.' },
      ],
    };
  } else if (templateKey === 'map') {
    spec = {
      id,
      seed: 3,
      data: { z: [[0.8], [-0.4], [0.3]] },
      ops: [{ out: 'h', fn: 'map', of: 'z', act: 'relu' }],
      knobs: [{ id: 'z2', bind: 'z[1]', min: -1, max: 1, tex: 'z_2' }],
      objects: {
        z: { kind: 'tensor', of: 'z', sym: 'z', role: 'input', c: 'c1', rowTex: '\\ca{c_#}' },
        curve: { kind: 'plot', fn: 'relu', w: 460, h: 320, xr: [-1.2, 1.2], yr: [-0.2, 1.2], xl: 'z', tex: '\\max(0, z)' },
        h: { kind: 'tensor', of: 'h', sym: 'h', role: 'active', c: 'c3', blank: true, rowTex: '\\cc{c_#}' },
      },
      beats: [
        { name: 'overview', title: id, shot: ['hero', 'z'], say: 'Three input values enter the activation step.' },
        { name: 'by hand', shot: ['stage', ['z', '→', 'curve', '=', 'h']], do: [['calc', 'h']], say: 'Negative entries clip to zero on the curve.' },
        { name: 'what if', shot: ['hero', 'z'], think: { q: 'What if z2 turns positive?', reveal: 'knob' }, do: [['knob', 'z2', [[0, -0.4], [3, 0.7], [5, -0.4]]]], q: 'When does output h2 wake up?', say: 'Crossing zero lets the second signal pass.' },
      ],
    };
  } else if (templateKey === 'pick,mul,map') {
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
  return `// Generated by ink catalog --scaffold film (v8 shot schema; build narrated video via --format video --audio)\nInk.lesson(${JSON.stringify(spec, null, 2)});\n`;
}

function handleScaffold(kind, flags) {
  if (!['slot', 'film'].includes(kind)) {
    return { code: 1, out: { ok: false, error: `scaffold: expected "slot" or "film", got ${JSON.stringify(kind)}` } };
  }
  const id = flags.name;
  if (!id || !/^[a-z0-9-]+$/.test(id)) {
    return { code: 1, out: { ok: false, error: 'scaffold: --name <lowercase-slug> required' } };
  }

  const fmtOutPath = (p) => {
    const rel = path.relative(process.cwd(), p);
    return rel && !rel.startsWith('..') ? rel : p;
  };

  if (kind === 'slot') {
    const pattern = flags.pattern || 'one-driver';
    const kit = getCatalogKit({ includeParts: false });
    if (!kit.Ink.patterns().includes(pattern)) {
      return { code: 1, out: { ok: false, error: `scaffold: unknown pattern ${JSON.stringify(pattern)}` } };
    }
    const outArg = flags.out ? path.resolve(flags.out) : path.resolve(process.cwd(), 'figs');
    const jsonPath = outArg.endsWith('.json') ? outArg : path.join(outArg, `${id}.json`);
    const slotPath = path.join(path.dirname(jsonPath), `${id}.slot.js`);
    if ((fs.existsSync(jsonPath) || fs.existsSync(slotPath)) && !flags.force) {
      return { code: 1, out: { ok: false, error: `scaffold: target exists (${jsonPath}); pass --force to overwrite` } };
    }
    const specId = path.basename(jsonPath, '.json').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || id;
    const { baseJson, slotJs } = buildSlotScaffold({ id, pattern, specId });
    vm.runInContext(slotJs, kit.vmCtx, { filename: `${id}.slot.js` });
    const pat = kit.Ink.pattern(pattern);
    const comps = Array.isArray(pat.comps) && pat.comps.length ? pat.comps : ['timed'];
    const comp = comps.includes('static') ? 'static' : comps[0];
    const r = kit.Ink.resolve(baseJson, { comp, target: comp === 'static' ? 'slide' : 'html' });
    if (!r.ok) {
      return { code: 1, out: { ok: false, error: `scaffold verify failed: ${r.errors[0]}` } };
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
  const opsRes = resolveFilmTemplateKey(flags.ops);
  if (!opsRes.ok) {
    return { code: 1, out: { ok: false, error: opsRes.error, accepted: ACCEPTED_OPS_COMBOS } };
  }
  const filmSrc = buildFilmTemplate(id, opsRes.key);
  const sandbox = { Ink: { lesson: (sp) => sp, lmath }, lmath, Math };
  const parsedSpec = vm.runInNewContext(filmSrc, sandbox, { filename: `${id}.js` });
  const lintRes = lintLesson(parsedSpec, { strictV8: true });
  if (!lintRes.ok) {
    return { code: 1, out: { ok: false, error: `scaffold lint failed: ${lintRes.fails[0].msg}` } };
  }
  const outArg = flags.out ? path.resolve(flags.out) : path.resolve(process.cwd(), 'lessons');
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
  return { code: 0, out: res, human: () => `SCAFFOLD film ${id}\nFILE: ${res.files[0]}\nVERIFIED: lintLesson OK (${lintRes.warns.length} warns, ${parsedSpec.beats.length} beats)` };
}

// ---------- Mode 5: --budget-check ----------
const VALID_ARCH_ICONS = new Set(['image', 'net', 'hinge', 'vector', 'curve', 'bars', 'sum']);
const V2_VERBS = new Set(['dotUnroll', 'addBias', 'fanOut', 'zoomIn', 'zoomOut']);

function stripJsComments(src) {
  return String(src || '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

function checkV3SceneHygiene(src, issues) {
  const noComments = stripJsComments(src);
  if (/\ballowOverlap\s*:\s*true\b/.test(noComments)) {
    issues.push({
      severity: 'FAIL',
      code: 'V3_SCENE_HYGIENE',
      field: 'allowOverlap',
      msg: 'allowOverlap: true is banned (cannot bypass label collision checks)',
      fix: 'remove allowOverlap: true and place labels with clean clearance or knockoutPill',
    });
  }
  if (/\bString\.fromCharCode\s*\(\s*(?:35|0x23)\s*(?:,[^)]*)?\)/i.test(noComments)) {
    issues.push({
      severity: 'FAIL',
      code: 'SLOT_HYGIENE',
      field: 'source',
      msg: 'String.fromCharCode(35/0x23) hex colour construction is banned',
      fix: 'use palette tokens c1..c4, ink, mute, paper, paper2 or S.data()',
    });
  }
  if (/\bhold\s*:\s*['"]stay['"]/.test(noComments) && !/\bstatic\s*:\s*true\b/.test(noComments)) {
    issues.push({
      severity: 'FAIL',
      code: 'V3_SCENE_HYGIENE',
      field: 'title.hold',
      msg: "title hold: 'stay' is banned on timed scenes (allowed only when static: true)",
      fix: "use hold: 'solo' for exclusive centered opening title, or omit title",
    });
  }
  const titleRe = /\btitle\s*:\s*\{[^}]*\btext\s*:\s*(['"`])((?:\\.|(?!\1).)*)\1/g;
  let tm;
  while ((tm = titleRe.exec(noComments))) {
    const wc = countWords(tm[2]);
    if (wc > 4) {
      issues.push({
        severity: 'FAIL',
        code: 'STAGE_WORDS',
        field: 'title',
        msg: `title "${tm[2]}" has ${wc} words (max 4)`,
        fix: 'shorten title text to <= 4 words',
      });
    }
  }
}

function checkSlotSource(src, issues) {
  const noComments = stripJsComments(src);
  const clean = noComments.replace(/\b(?:S|Ink)\.data\s*\(\s*['"]#[0-9a-fA-F]{6}['"]\s*\)/g, '');
  if (/#[0-9a-fA-F]{3,8}\b/.test(clean) || /\b(?:rgb|rgba|hsl|hsla)\s*\(/.test(clean)) {
    issues.push({ severity: 'FAIL', code: 'SLOT_HYGIENE', field: 'source', msg: 'raw hex or rgb()/hsl() colour outside S.data', fix: 'use palette tokens c1..c4, ink, mute, paper, paper2' });
  }
  if (/\bMath\.random\s*\(/.test(noComments)) {
    issues.push({ severity: 'FAIL', code: 'SLOT_HYGIENE', field: 'source', msg: 'Math.random() is banned', fix: 'use S.rnd(key) or Ink.hash01(key, seed)' });
  }
  const labelMatches = noComments.match(/\bS\.label\s*\(/g) || [];
  if (labelMatches.length > 3) {
    issues.push({ severity: 'WARN', code: 'SLOT_HYGIENE', field: 'S.label', msg: `${labelMatches.length} S.label calls (> 3 recommended max)`, fix: 'reduce to <= 3 concise stage labels' });
  }
  if (/shown\s*:\s*true/.test(noComments) && !/\bS\.val\s*\(/.test(noComments)) {
    issues.push({ severity: 'FAIL', code: 'SLOT_HYGIENE', field: 'S.val', msg: 'compute marks shown: true but draw never calls S.val', fix: 'render shown numbers via S.val(id, x, y, opts)' });
  }
  const sizeRe = /\bsize\s*:\s*(\d+(?:\.\d+)?)/g;
  let sm;
  while ((sm = sizeRe.exec(noComments))) {
    if (Number(sm[1]) < 34) {
      issues.push({ severity: 'FAIL', code: 'SLOT_HYGIENE', field: 'size', msg: `font size literal ${sm[1]} < 34px floor`, fix: 'set font size >= 34 (or fig.ctx.minFont)' });
      break;
    }
  }
  checkV3SceneHygiene(src, issues);
}

function extractInlineHtmlScripts(html) {
  const bodies = [];
  for (const m of String(html || '').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=/i.test(m[1] || '')) continue;
    const body = (m[2] || '').trim();
    if (body) bodies.push(body);
  }
  return bodies.join('\n');
}

function camSignature(cam) {
  if (cam === 'wide') return 'wide';
  if (cam && typeof cam === 'object') {
    return JSON.stringify({ to: cam.to ?? null, fit: cam.fit ?? null, maxScale: cam.maxScale ?? null });
  }
  return String(cam ?? '');
}

function checkBeatPlan(parsed, issues, metrics) {
  const beats = Array.isArray(parsed.beats) ? parsed.beats : [];
  metrics.beats = beats.length;
  if (beats.length < 3) {
    issues.push({
      severity: 'FAIL',
      code: 'BEAT_PLAN',
      field: 'beats',
      msg: `story beat plan has ${beats.length} beat(s) (minimum 3)`,
      fix: 'include opening wide beat, at least one focal middle beat, and closing wide beat',
    });
  }
  const titleText = typeof parsed.title === 'string' ? parsed.title : parsed.title?.text;
  if (typeof titleText === 'string' && countWords(titleText) > 4) {
    issues.push({
      severity: 'FAIL',
      code: 'STAGE_WORDS',
      field: 'title',
      msg: `title has ${countWords(titleText)} words (max 4)`,
      fix: 'shorten title to <= 4 words',
    });
  }
  beats.forEach((b, k) => {
    const bp = `beats[${k}]`;
    if (!b || typeof b !== 'object' || Array.isArray(b)) {
      issues.push({ severity: 'FAIL', code: 'BEAT_PLAN', field: bp, msg: 'beat must be an object', fix: `write ${bp} as { id, q, focus, show, cam, change, hold }` });
      return;
    }
    if (typeof b.q !== 'string' || !b.q.trim()) {
      issues.push({ severity: 'FAIL', code: 'BEAT_PLAN', field: `${bp}.q`, msg: 'beat missing focal question q', fix: 'add a concise 5-year-old question (<= 8 words)' });
    } else {
      const wc = countWords(b.q);
      if (wc > 8) {
        issues.push({ severity: 'FAIL', code: 'BEAT_PLAN', field: `${bp}.q`, msg: `beat question has ${wc} words (max 8)`, fix: 'trim q to <= 8 words' });
      }
    }
    if (typeof b.focus !== 'string' || !b.focus.trim()) {
      issues.push({ severity: 'FAIL', code: 'BEAT_PLAN', field: `${bp}.focus`, msg: 'beat missing focus target', fix: "set focus to '*' (wide) or a single partId" });
    } else if (b.focus !== '*' && Array.isArray(b.show) && b.show.length > 3) {
      issues.push({ severity: 'FAIL', code: 'BEAT_PLAN', field: `${bp}.show`, msg: `focused beat shows ${b.show.length} groups (max 3 when focus !== '*')`, fix: 'limit show to <= 3 full-alpha groups when focused' });
    }
    if (k === 0 && b.cam !== 'wide') {
      issues.push({ severity: 'FAIL', code: 'BEAT_PLAN', field: `${bp}.cam`, msg: `first beat must use cam: 'wide'`, fix: "set beats[0].cam to 'wide'" });
    }
    if (beats.length > 0 && k === beats.length - 1 && b.cam !== 'wide') {
      issues.push({ severity: 'FAIL', code: 'BEAT_PLAN', field: `${bp}.cam`, msg: `last beat must use cam: 'wide' for A->B->A parity`, fix: "set last beat cam to 'wide'" });
    }
    if (typeof b.hold !== 'number' || !Number.isFinite(b.hold) || b.hold < 1.2) {
      issues.push({ severity: 'FAIL', code: 'BEAT_PLAN', field: `${bp}.hold`, msg: `beat hold ${JSON.stringify(b.hold)} must be >= 1.2 s`, fix: 'set hold >= 1.2' });
    }
    const hasDriverChange = typeof b.change === 'string' && b.change.trim() !== '' && b.change.trim().toLowerCase() !== 'none';
    const prevCam = k > 0 && beats[k - 1] && typeof beats[k - 1] === 'object' ? beats[k - 1].cam : undefined;
    const camMoves = k === 0
      ? Boolean(b.cam && b.cam !== 'wide')
      : (b.cam !== undefined && prevCam !== undefined && camSignature(b.cam) !== camSignature(prevCam));
    if (hasDriverChange && camMoves) {
      issues.push({
        severity: 'FAIL',
        code: 'BEAT_PLAN',
        field: `${bp}.change`,
        msg: `beat changes both driver "${b.change}" and camera in the same beat`,
        fix: 'split camera move and driver change into separate beats',
      });
    }
  });
}

function checkFilmSpec(spec, issues, metrics) {
  const lint = lintLesson(spec, { strictV8: false });
  for (const f of lint.fails) {
    issues.push({ severity: 'FAIL', code: 'LESSON_LINT', field: f.field, msg: f.msg, fix: f.fix });
  }
  for (const w of lint.warns) {
    if (w.msg.startsWith('deprecated v2') || w.msg.startsWith('retired v2') || /exceeds 4x4 cap|max 6/.test(w.msg)) continue;
    issues.push({ severity: 'WARN', code: 'LESSON_LINT', field: w.field, msg: w.msg, fix: w.fix });
  }

  const isPlain = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  if (!isPlain(spec.data) || !isPlain(spec.objects) || !Array.isArray(spec.beats) || spec.beats.length === 0) {
    metrics.beats = Array.isArray(spec.beats) ? spec.beats.length : 0;
    return;
  }

  for (const [oid, obj] of Object.entries(spec.objects)) {
    if (!isPlain(obj)) continue;
    for (const bad of ['rows', 'rowRole', 'cols', 'colRole']) {
      if (obj[bad] !== undefined) {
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
    if (obj.kind === 'arch' && Array.isArray(obj.blocks)) {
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

  spec.beats.forEach((b, k) => {
    if (!isPlain(b)) return;
    for (const bk of ['layout', 'show', 'below', 'side']) {
      if (b[bk] !== undefined) {
        issues.push({
          severity: 'FAIL',
          code: 'V2_LEGACY_KEYS',
          field: `beats[${k}].${bk}`,
          msg: `retired v2 board key "${bk}" used instead of v8 shot`,
          fix: 'use shot: "wide" | ["hero", id] | ["stage", [...]] | ["focus", ...]',
        });
      }
    }
    if (Array.isArray(b.do)) {
      for (const st of b.do) {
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
    }
    if (Array.isArray(b.shot) && b.shot[0] === 'stage' && Array.isArray(b.shot[1])) {
      const visualObjs = b.shot[1].filter((item) => {
        const itemId = typeof item === 'string' ? item : (item && item.id);
        return itemId && Object.hasOwn(spec.objects, itemId) && !(typeof item === 'object' && item.a != null && item.a < 0.7);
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

  let maxMat = [0, 0];
  let maxVec = 0;
  for (const [k, v] of Object.entries(spec.data)) {
    if (!Array.isArray(v) || v.length === 0) continue;
    if (Array.isArray(v[0])) {
      const r = v.length;
      const c = v[0].length;
      if (r === 1 || c === 1) {
        const len = Math.max(r, c);
        maxVec = Math.max(maxVec, len);
        if (len > 6) {
          issues.push({ severity: 'FAIL', code: 'TENSOR_DIM_CAP', field: `data.${k}`, msg: `vector ${k} has ${len} cells (max 6)`, fix: `shrink data.${k} to <= 6 cells` });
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
  metrics.beats = spec.beats.length;
  metrics.maxMatrix = maxMat;
  metrics.maxVector = maxVec;

  if (metrics.beats > 10) {
    issues.push({ severity: 'WARN', code: 'BEAT_SERIES_CAP', field: 'beats', msg: `${metrics.beats} beats (> 10 recommended per film)`, fix: 'split into a What / How / Why series' });
  }
}

const BUDGET_TOUR_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function handleBudgetCheck(fileArg, flags) {
  if (!fileArg) return { code: 1, out: { ok: false, error: 'budget-check: file path required' } };
  const abs = path.resolve(fileArg);
  if (!fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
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
  let id = path.basename(abs).replace(/\.(slot\.js|beats\.json|js|json|html)$/i, '');

  if (abs.endsWith('.slot.js')) {
    kind = 'slot';
    checkSlotSource(raw, issues);
  } else if (abs.toLowerCase().endsWith('.html')) {
    kind = 'html';
    const inlineSrc = extractInlineHtmlScripts(raw);
    if (inlineSrc) {
      checkSlotSource(inlineSrc, issues);
    }
  } else if (abs.endsWith('.js')) {
    kind = 'film';
    const loaded = loadLessonInput(abs);
    if (loaded.ok) {
      id = loaded.spec.id || id;
      checkFilmSpec(loaded.spec, issues, metrics);
    } else {
      issues.push({
        severity: 'FAIL',
        code: 'LESSON_LINT',
        field: loaded.field || 'parse',
        msg: loaded.msg,
        fix: loaded.fix || 'fix JS syntax and wrap spec in Ink.lesson({...})',
      });
    }
  } else {
    let parsed;
    let parseOk = true;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      parseOk = false;
      kind = abs.endsWith('.beats.json') ? 'beats' : 'json';
      issues.push({ severity: 'FAIL', code: 'RESOLVE_SCHEMA', field: 'json', msg: e.message, fix: 'fix JSON syntax' });
    }
    if (parseOk && (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))) {
      kind = abs.endsWith('.beats.json') ? 'beats' : 'json';
      const got = parsed === null ? 'null' : Array.isArray(parsed) ? 'array' : typeof parsed;
      issues.push({ severity: 'FAIL', code: 'RESOLVE_SCHEMA', field: 'json', msg: `expected a JSON object spec, got ${got}`, fix: 'write a JSON object spec' });
    } else if (parseOk && (abs.endsWith('.beats.json') || (Array.isArray(parsed.beats) && !parsed.objects))) {
      kind = 'beats';
      id = (typeof parsed.id === 'string' && parsed.id) || id;
      checkBeatPlan(parsed, issues, metrics);
    } else if (parseOk && parsed.beats !== undefined) {
      kind = 'film';
      id = (typeof parsed.id === 'string' && parsed.id) || id;
      checkFilmSpec(parsed, issues, metrics);
    } else if (parseOk) {
      kind = parsed.tour != null ? 'tour' : 'figure';
      id = (typeof parsed.id === 'string' && parsed.id) || id;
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
        if (kind === 'tour') {
          const rawTourId = spec && spec.id !== undefined ? spec.id : loaded.id;
          if (typeof rawTourId !== 'string' || !BUDGET_TOUR_ID_RE.test(rawTourId)) {
            issues.push({ severity: 'FAIL', code: 'RESOLVE_SCHEMA', field: 'id', msg: `invalid tour id ${JSON.stringify(rawTourId)}`, fix: 'set id to lowercase slug [a-z0-9-]+' });
          } else {
            const tr = resolveTour(loaded, { profile, kit, mode, format: 'video', checkDuration: true });
            if (!tr.ok) {
              issues.push({ severity: 'FAIL', code: 'RESOLVE_SCHEMA', field: 'tour', msg: tr.msg, fix: tr.fix });
            } else {
              metrics.stops = tr.tour.stops.length;
              metrics.dur = Number(tr.tour.timeline.dur.toFixed(1));
            }
          }
        } else {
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
        if (spec.form === 'flow' && Array.isArray(spec.data?.steps) && spec.data.steps.length > 7) {
          issues.push({ severity: 'FAIL', code: 'PART_CAP', field: 'data.steps', msg: `${spec.data.steps.length} steps (max 7)`, fix: 'split flow into <= 7 steps' });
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

// ---------- Entrypoint ----------
export function runCatalog(argv = []) {
  let parsed;
  try {
    parsed = parseCatalogArgs(argv);
  } catch (e) {
    console.log(JSON.stringify({ ok: false, error: e.message }));
    return 1;
  }
  const { flags, unknownFlags } = parsed;
  if (flags.help || flags.h || Object.keys(flags).length === 0) {
    console.log(catalogUsage());
    return 0;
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
  } else if (flags.intent !== undefined || flags.q || flags.op || flags.in) {
    res = handleIntent(flags);
  } else {
    console.log(catalogUsage());
    return 1;
  }

  if (unknownFlags.length && res.out && typeof res.out === 'object') {
    res.out.unknownFlags = unknownFlags;
  }

  if (compact) {
    console.log(JSON.stringify(res.out));
  } else if (typeof res.human === 'function') {
    console.log(res.human());
  } else {
    console.log(JSON.stringify(res.out, null, 2));
  }
  return res.code;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(runCatalog(process.argv.slice(2)));
}
