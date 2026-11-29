import fs from 'node:fs';
import path from 'node:path';
import { ROOT, getLibraryDir, loadKit, loadProfile } from './kit.mjs';

function outlineSchema(s) {
  if (!s || typeof s !== 'object') return 'any';
  if (s.desc) return s.desc;
  if (Array.isArray(s.enum)) {
    return s.enum.map((v) => JSON.stringify(v)).join('|');
  }
  switch (s.type) {
    case 'number': {
      const bounds = [];
      if (s.min != null || s.max != null) bounds.push(`${s.min ?? ''}..${s.max ?? ''}`);
      if (s.int) bounds.push('int');
      return bounds.length ? `number(${bounds.join(',')})` : 'number';
    }
    case 'string':
      return s.max != null ? `string(<=${s.max})` : 'string';
    case 'bool':
      return 'bool';
    case 'array': {
      const inner = outlineSchema(s.of);
      const tags = [];
      if (s.min != null || s.max != null) tags.push(`${s.min ?? 0}..${s.max ?? '∞'}`);
      if (s.sameLen) tags.push(`len=${s.sameLen}`);
      return `[${inner}]${tags.length ? `{${tags.join(',')}}` : ''}`;
    }
    case 'object': {
      const parts = [];
      for (const [k, v] of Object.entries(s.req || {})) {
        parts.push(`${k}: ${outlineSchema(v)}`);
      }
      for (const [k, v] of Object.entries(s.opt || {})) {
        parts.push(`${k}?: ${outlineSchema(v)}`);
      }
      return `{ ${parts.join(', ')} }`;
    }
    default:
      return 'any';
  }
}

export function renderFormCard(form, ink = null) {
  const lines = [
    `# form: ${form.id}`,
    `use: ${form.use || ''}`,
    `not: ${form.not || ''}`,
    `ops: ${(form.ops || []).join(', ')} | inputs: ${(form.inputs || []).join(', ')}`,
  ];

  const vKeys = form.variants ? Object.keys(form.variants) : [];
  if (vKeys.length) {
    lines.push('variants:');
    for (const v of vKeys) {
      lines.push(`- ${v}: ${(form.variants[v] && form.variants[v].use) || ''}`);
    }
  }
  if (Array.isArray(form.kinds) && form.kinds.length) {
    lines.push('kinds:');
    for (const k of form.kinds) lines.push(`- ${k}`);
  }
  if (form.tiles && ink && typeof ink.tiles === 'function') {
    if (form.id === 'blocks') {
      lines.push('tiles: see `ink catalog --list tiles` or `ink catalog --inspect tile:<name>` for tile schemas (names in cards/index.md)');
    } else {
      const core = ink.tiles('core');
      const coreSet = new Set(core);
      const allTiles = [...core, ...ink.tiles().filter((t) => !coreSet.has(t))];
      if (allTiles.length) {
        lines.push('tiles:');
        for (const tn of allTiles) {
          const def = ink.tile(tn);
          const fields = [
            ...Object.keys((def?.schema?.req) || {}),
            ...Object.keys((def?.schema?.opt) || {}),
          ];
          const brief = fields.length ? `${fields.slice(0, 4).join(', ')} (schema: ink catalog --inspect tile:${tn})` : ((def && def.use) || '');
          lines.push(`- ${tn}: ${brief}`);
        }
      }
    }
  }

  lines.push('schema:');
  if (typeof form.schema === 'function' && vKeys.length) {
    const seen = new Map();
    for (const v of vKeys) {
      const txt = outlineSchema(form.schema(v));
      if (!seen.has(txt)) seen.set(txt, []);
      seen.get(txt).push(v);
    }
    for (const [txt, names] of seen.entries()) {
      lines.push(`- ${names.join('/')}: ${txt}`);
    }
  } else {
    const s = typeof form.schema === 'function' ? form.schema(null) : form.schema;
    lines.push(`- data: ${outlineSchema(s)}`);
  }

  const paramEntries = Object.entries(form.params || {});
  lines.push('params:');
  if (paramEntries.length === 0) {
    lines.push('- (none)');
  } else {
    for (const [k, p] of paramEntries) {
      const u = p.unit ? `, unit ${p.unit}` : '';
      lines.push(`- ${k}: ${p.min}..${p.max} (default ${p.default}${u})`);
    }
  }

  const rawExamples = Array.isArray(form.examples) && form.examples.length
    ? form.examples
    : (form.example ? [form.example] : []);
  if (rawExamples.length) {
    const formatEx = (src) => {
      const ex = {
        form: form.id,
        ...(src.variant ? { variant: src.variant } : {}),
        data: src.data,
        params: src.params || {},
      };
      let json = JSON.stringify(ex);
      if (json.length > 220 && Array.isArray(ex.data?.points) && ex.data.points.length > 4) {
        json = JSON.stringify({ ...ex, data: { ...ex.data, points: [...ex.data.points.slice(0, 3), '...'] } });
      }
      return json;
    };
    const kept = rawExamples.map(formatEx);
    const asLines = () => (kept.length === 1 ? [`example: ${kept[0]}`] : ['examples:', ...kept.map((j) => `- ${j}`)]);
    while (kept.length > 1 && lines.length + asLines().length > 40) {
      let maxIdx = 0;
      for (let i = 1; i < kept.length; i++) {
        if (kept[i].length > kept[maxIdx].length) maxIdx = i;
      }
      kept.splice(maxIdx, 1);
    }
    lines.push(...asLines());
  }

  return lines.slice(0, 40).join('\n');
}

export function renderPatternCard(pattern) {
  const needs = Array.isArray(pattern.needs) ? pattern.needs : [];
  const comps = Array.isArray(pattern.comps) && pattern.comps.length ? pattern.comps : ['timed'];
  const lines = [
    `# pattern: ${pattern.id}`,
    `use: ${pattern.use || ''}`,
    `ops: ${(pattern.ops || []).join(', ')}`,
    `comps: ${comps.join(', ')} | dur: ${pattern.dur ?? 10}s`,
    `needs: ${needs.length ? needs.join(', ') : 'none'}`,
  ];
  if (needs.includes('b')) lines.push('- b: second state {"params": {...}} or {"data": {...}} (missing keys inherit from A)');
  if (needs.includes('driver')) lines.push('- driver: {"param": "<name>", "from": <num>, "to": <num>} within form param bounds');
  if (needs.includes('items')) lines.push('- items: form.compute(...) must return non-empty items array in reveal order');
  if (needs.includes('steps')) lines.push('- steps: form.compute(...) must return non-empty steps array [{focus, num}]');
  lines.push('spec:');
  const snippet = {
    id: 'fig-id',
    pattern: pattern.id,
    form: '<form>',
    data: {},
    ...(needs.includes('b') ? { b: { params: {} } } : {}),
    ...(needs.includes('driver') ? { driver: { param: '<p>', from: 0, to: 1 } } : {}),
  };
  lines.push(JSON.stringify(snippet));
  return lines.slice(0, 40).join('\n');
}

export function renderSlotCard() {
  return [
    '# slot: custom drawing inside a pattern (rung 3)',
    'use: only when `ink pick`/`ink catalog --intent` says rung 3; requires standard or premium mode (blocked in eco)',
    'scaffold: `ink init --slot --name <id> [--pattern one-driver|...] --out figs/<id>.json` (or `ink catalog --scaffold slot --name <id>`)',
    'spec: `{"id", "pattern", "slot": "<id>.slot.js", "data", "driver"|"b", "question"}` (omit "form"; `.slot.js` sits beside `.json`)',
    'register: `Ink.slot(id, { params, schema, compute(data, params, variant), draw(S, box, fig, state) })`',
    'compute returns: `{ nums: { k: { value, dec, unit, shown: true } }, readout: "k"|null, readoutLabel, steps: [{focus,num}], broken: bool, items: [str] }`',
    '- if no number adds clarity, set `nums: {}, readout: null, params: {}`, fill `items`, and use `build-up` or `follow-one`',
    '- every displayed number MUST be computed in `compute` and drawn with `S.val(id, x, y, opts)` inside `state.computed` (never draw readout yourself)',
    'draw(S, box, fig, state):',
    '- layout strictly from `box = {x, y, w, h}`; never hardcoded stage constants; `state.reveal` (0..1), `state.focus`, `state.role === "b"` swaps `c1`->`c2`',
    '- text floor `>= Math.max(fig.ctx.minFont || 34, 34)`; <= 12 words total; no `Math.random` (use `S.rnd("key")` or `Ink.hash01`)',
    '- palette tokens only: `ink`, `mute`, `paper`, `paper2`, `c1..c4` (identity), `cat1..cat4` (3-4 distinct items), `true:he.*` (stained specimens only); zero raw hex/rgb',
    '- pens: `S.line`, `S.arrow`, `S.path`, `S.circle`, `S.rect`, `S.dot`, `S.label`, `S.tag`, `S.val`, `S.math`, `S.axes`, `S.brace`, `S.table`, `S.part`, `S.sticker`, `S.g`',
    '- widths `w`: `hero`, `mark`, `guide`; fills: `solid`, `shade`, `tone1..tone4` (data only), `hatch` (broken); <= 6 parts (split via `S.issue`)',
    '- detailed insides: wrap in `S.g({ reg: true }, () => ...)` (lines 1-3 px, wobble <= 0.3, feature >= 12 px); frames/dots/counts keep offset',
    '- `Ink.detail.*(S, box, opts)`: `image`, `overlay`, `mask`, `map`, `encoder`, `decoder`, `unet`, `vector`, `tokens`, `grid`, `net`, `layer`, `field`, `attention`, `helix`, `strand`, `chain`, `cell`',
    '- inspect helper opts: `ink catalog --inspect detail:<name>` (or `ink parts --all`); clear label spots: `Ink.spot({ at, w, h, dirs, lines, within: box })`',
    '- focus: `S.focus({ style: "neon", dim: 0.45 })` / `S.g({ live, dim })` / `S.focusGlow(target)` (soft glow + dim fade; never circle); drafting marks: `Ink.micro.{cell, label, leader, marker, dimLine, scaleBar, bluntArrow}`; flagship comps: `Ink.comp.render(S, id, box, { size, state, focus })` (`ink catalog --list comps`)',
    '- labels: <= 3, 1-2 short words, aligned on one baseline, >= 1/3 height gap, within 1 height of target; never touch lines/dots (`textOnLine`)',
    'check & build: `ink check figs/<id>.json && ink catalog --budget-check figs/<id>.json && ink build figs/<id>.json --format <f> --out <dir>`',
  ].join('\n');
}

export function renderTourCard() {
  return [
    '# tour: zoom into a part, teach it, zoom back out',
    'use: the topic has parts and one or more of them needs a closer look: an architecture, a pipeline, a cycle',
    'json:',
    '{ "id": "ae-tour", "tour": {',
    '    "overview": "figs/autoencoder.json",',
    '    "intro": "build",',
    '    "stops": [ { "at": "encoder", "fig": "figs/encoder-calc.json" },',
    '               { "at": "latent",  "fig": "figs/latent.json" } ] } }',
    'fields:',
    '- overview: blocks or flow spec file or recipe id (its look and palette are forced on every stop)',
    '- intro: "still" (default, appears whole) or "build" (builds part by part before holding)',
    '- stops: 1 to 4 entries { "at": <part name or 1-based index>, "fig": <spec file or recipe id> }',
    'commands:',
    '- ink init --tour --overview <spec|recipe> --stops <part>=<spec|recipe>,... [--intro still|build] --out figs/<id>.json',
    '- ink build figs/<id>.json --format html|video|slide|page|still',
  ].join('\n');
}

export function renderIndexCard(kit) {
  const forms = kit.Ink.forms();
  const patterns = [...kit.Ink.patterns(), 'tour'];
  const coreTiles = typeof kit.Ink.tiles === 'function' ? kit.Ink.tiles('core') : [];
  const coreSet = new Set(coreTiles);
  const allTiles = typeof kit.Ink.tiles === 'function'
    ? [...coreTiles, ...kit.Ink.tiles().filter((t) => !coreSet.has(t))]
    : [];
  const parts = (kit.partsMeta || []).map((p) => p.name);
  const stickers = (kit.stickersMeta || []).map((s) => s.name);
  const details = kit.Ink.detail && typeof kit.Ink.detail === 'object' ? Object.keys(kit.Ink.detail).sort() : [];
  const comps = kit.Ink.comp && typeof kit.Ink.comp.list === 'function'
    ? kit.Ink.comp.list().map((c) => (typeof c === 'string' ? c : c && c.id)).filter(Boolean).sort()
    : [];
  const lines = [
    '# inkpress catalog index',
    'cli: `ink catalog --intent "<q>" [--compact]` | `--list <parts|tiles|cuts|fx|forms|patterns|lessons|details|comps|cues|all>` | `--inspect <target>` | `--scaffold <slot|film> --name <id>` | `--budget-check <file>`',
    `patterns (${patterns.length}): ${patterns.join(', ')}`,
    'forms:',
  ];
  for (const fid of forms) {
    const f = kit.Ink.form(fid);
    const vKeys = f.variants ? Object.keys(f.variants) : [];
    const vs = vKeys.length ? ` [${vKeys.join('|')}]` : '';
    const ops = (f.ops || []).join('/');
    const ins = (f.inputs || []).join('/');
    lines.push(`- ${fid}${vs}: ops(${ops}) in(${ins})`);
  }
  lines.push(`tiles (${allTiles.length}): core[${coreTiles.join(', ')}] bio[${allTiles.filter((t) => !coreSet.has(t)).join(', ')}]`);
  if (parts.length) lines.push(`parts (${parts.length}): ${parts.join(', ')}`);
  if (stickers.length) lines.push(`stickers (${stickers.length}): ${stickers.join(', ')}`);
  if (details.length) lines.push(`details (${details.length}): ${details.join(', ')}`);
  if (comps.length) lines.push(`comps (${comps.length}): ${comps.join(', ')} — \`Ink.comp.render(S, id, box, { size, state, focus })\`, \`--inspect comp:<id>\``);
  lines.push('special: `slot` (rung 3 custom draw inside box), `tour` (overview + 1..4 stops <= 90s)');
  lines.push('film cuts (v8): wide, dive, rise, hero, dock, meet, close, pull, focus, stage');
  lines.push('film ops (lmath): matvec, add, sub, mul, div, map, sum, dot, pick');
  return lines.slice(0, 40).join('\n');
}

function buildCardText(name, kit) {
  const forms = kit.Ink.forms();
  const patterns = kit.Ink.patterns();
  if (name === 'slot') return renderSlotCard();
  if (name === 'tour') return renderTourCard();
  if (name === 'index') return renderIndexCard(kit);
  if (forms.includes(name)) return renderFormCard(kit.Ink.form(name), kit.Ink);
  if (patterns.includes(name)) return renderPatternCard(kit.Ink.pattern(name));
  return null;
}

export function runCard(pos, _flags) {
  const name = pos[0];
  const profile = loadProfile();
  const kit = loadKit({ includeParts: name === 'index', libraryDir: getLibraryDir(profile) });
  const avail = [...kit.Ink.forms(), ...kit.Ink.patterns(), 'slot', 'tour', 'index'];
  if (!name) {
    console.log(`card: name required; available: ${avail.join(', ')}`);
    return 1;
  }
  const existing = path.join(ROOT, 'cards', `${name}.md`);
  if (fs.existsSync(existing)) {
    console.log(fs.readFileSync(existing, 'utf8').trimEnd());
    return 0;
  }
  const text = buildCardText(name, kit);
  if (!text) {
    console.log(`card: unknown ${JSON.stringify(name)}; available: ${avail.join(', ')}`);
    return 1;
  }
  console.log(text);
  return 0;
}

export function runCards(flags) {
  if (!flags.write) {
    console.log('usage: ink cards --write [--out <dir>]');
    return 1;
  }
  const profile = loadProfile();
  const kit = loadKit({ includeParts: true, libraryDir: getLibraryDir(profile) });
  const outDir = flags.out ? path.resolve(flags.out) : path.join(ROOT, 'cards');
  fs.mkdirSync(outDir, { recursive: true });
  const names = [...kit.Ink.forms(), ...kit.Ink.patterns(), 'slot', 'tour', 'index'];
  for (const name of names) {
    const dst = path.join(outDir, `${name}.md`);
    const text = buildCardText(name, kit);
    fs.writeFileSync(dst, text + '\n', 'utf8');
  }
  const rel = path.relative(process.cwd(), outDir);
  console.log(`wrote ${names.length} cards to ${rel && !rel.startsWith('..') ? rel : outDir}`);
  return 0;
}
