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
    const core = ink.tiles('core');
    const coreSet = new Set(core);
    const allTiles = [...core, ...ink.tiles().filter((t) => !coreSet.has(t))];
    if (allTiles.length) {
      lines.push('tiles:');
      for (const tn of allTiles) {
        const def = ink.tile(tn);
        lines.push(`- ${tn}: ${(def && def.use) || ''}`);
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
    '# slot: custom mechanism (rung 3)',
    'use: when no built-in form fits; requires standard or premium mode (blocked in eco)',
    'file: write <name>.slot.js and reference `"slot": "<name>.slot.js"` in spec JSON (omit "form")',
    'register:',
    '  Ink.slot("<name>", {',
    '    schema: { type: "object", req: { ... } },',
    '    params: { p: { min: 0, max: 10, default: 5, unit: "", dec: 1 } },',
    '    compute(data, params, variant) { return { nums: { out: { value: 1, dec: 1, unit: "", shown: true } }, readout: "out", readoutLabel: "x", steps: [], broken: false, items: ["a"] }; },',
    '    draw(S, box, fig, state) { ... }',
    '  });',
    'rules for draw(S, box, fig, state):',
    '- stay inside box (x, y, w, h); lay out from box, never stage constants',
    '- never draw text smaller than fig.ctx.minFont (>= 34 px); show fewer labels if tight',
    '- draw every shown number via S.val(id, x, y, opts) inside state.computed; never draw readout yourself',
    '- use palette tokens only (c1..c4, ink, mute, paper, paper2); no raw hex/rgb; no boxed text cards',
    '- no Math.random (use S.rnd / Ink.hash01); max 12 words on stage; role==="b" swaps c1 for c2',
  ].join('\n');
}

function buildCardText(name, kit) {
  const forms = kit.Ink.forms();
  const patterns = kit.Ink.patterns();
  if (name === 'slot') return renderSlotCard();
  if (forms.includes(name)) return renderFormCard(kit.Ink.form(name), kit.Ink);
  if (patterns.includes(name)) return renderPatternCard(kit.Ink.pattern(name));
  return null;
}

export function runCard(pos, _flags) {
  const name = pos[0];
  const profile = loadProfile();
  const kit = loadKit({ libraryDir: getLibraryDir(profile) });
  if (!name) {
    console.log(`card: name required; available: ${[...kit.Ink.forms(), ...kit.Ink.patterns(), 'slot', 'tour'].join(', ')}`);
    return 1;
  }
  const existing = path.join(ROOT, 'cards', `${name}.md`);
  if (fs.existsSync(existing)) {
    console.log(fs.readFileSync(existing, 'utf8').trimEnd());
    return 0;
  }
  const text = buildCardText(name, kit);
  if (!text) {
    console.log(`card: unknown ${JSON.stringify(name)}; available: ${[...kit.Ink.forms(), ...kit.Ink.patterns(), 'slot', 'tour'].join(', ')}`);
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
  const kit = loadKit({ libraryDir: getLibraryDir(profile) });
  const outDir = flags.out ? path.resolve(flags.out) : path.join(ROOT, 'cards');
  fs.mkdirSync(outDir, { recursive: true });
  const names = [...kit.Ink.forms(), ...kit.Ink.patterns(), 'slot'];
  for (const name of names) {
    const dst = path.join(outDir, `${name}.md`);
    if (name === 'slot' && fs.existsSync(dst)) continue;   // the slot card is hand-written (it carries a full example)
    const text = buildCardText(name, kit);
    fs.writeFileSync(dst, text + '\n', 'utf8');
  }
  const rel = path.relative(process.cwd(), outDir);
  console.log(`wrote ${names.length} cards to ${rel && !rel.startsWith('..') ? rel : outDir}`);
  return 0;
}
