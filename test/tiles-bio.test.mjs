import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function loadKit() {
  const ctx = vm.createContext({ Ink: {} });
  const run = (rel) => vm.runInContext(read(rel), ctx, { filename: rel });
  run('engine/tokens.js');
  run('engine/story.js');
  run('kit.index.js');
  for (const f of ctx.Ink.kitFiles) run(f);
  run('engine/tiles.js');
  run('engine/tiles-bio.js');
  return ctx.Ink;
}

const Ink = loadKit();

const VALID_TOKENS = new Set(['ink', 'mute', 'paper', 'paper2', 'c1', 'c2', 'c3', 'c4', 'cat1', 'cat2', 'cat3', 'cat4']);
const HEX_OR_COLOR_RE = /#[0-9a-fA-F]{3,8}|(?:rgb|hsl)a?\s*\(/i;
const FORBIDDEN_FILLS = new Set(['shade', 'dots', 'dots2', 'hatch', 'tone', 'tone2']);

function makeRecorder(minFont = 34, palId = 'rose') {
  const state = {
    primitives: 0,
    shapes: [],
    labels: [],
    issues: [],
    colors: [],
  };
  let inReg = false;
  let tx = 0;
  let ty = 0;
  let sc = 1;
  let rotDeg = 0;

  const xformPt = (x, y) => {
    const r = (rotDeg * Math.PI) / 180;
    const ca = Math.cos(r);
    const sa = Math.sin(r);
    const rx = (x * ca - y * sa) * sc;
    const ry = (x * sa + y * ca) * sc;
    return [tx + rx, ty + ry];
  };

  function checkColor(tok, where) {
    if (tok == null) return;
    assert.equal(typeof tok, 'string', `${where}: colour token must be string, got ${typeof tok}`);
    assert.ok(!HEX_OR_COLOR_RE.test(tok), `${where}: raw colour banned, got ${tok}`);
    assert.ok(VALID_TOKENS.has(tok), `${where}: unknown colour token ${tok}`);
    state.colors.push(tok);
  }

  function recordShape(kind, args, st, worldArgs) {
    state.primitives += 1;
    const s = st || {};
    if (st) {
      checkColor(s.c, `${kind}.c`);
      checkColor(s.fc, `${kind}.fc`);
    }
    const reg = s.reg != null ? Boolean(s.reg) : inReg;
    if (s.fill) {
      assert.equal(FORBIDDEN_FILLS.has(s.fill), false, `${kind}: forbidden fill kind ${s.fill}`);
      assert.equal(reg, true, `${kind}: filled interior primitive must sit inside S.g({ reg: true })`);
      assert.equal(s.offX, undefined, `${kind}: offset fill forbidden inside detailed frame`);
      assert.equal(s.offY, undefined, `${kind}: offset fill forbidden inside detailed frame`);
    }
    state.shapes.push({ kind, args, worldArgs: worldArgs || args, st: s, reg });
  }

  const S = {
    pal: Ink.tokens.palettes[palId],
    g(opts, fn) {
      let o = opts;
      let cb = fn;
      if (typeof o === 'function') { cb = o; o = {}; }
      const prev = [inReg, tx, ty, sc, rotDeg];
      if (o && o.reg != null) inReg = Boolean(o.reg);
      if (o) {
        const [gx, gy] = xformPt(o.x || 0, o.y || 0);
        tx = gx;
        ty = gy;
        if (o.scale != null) sc *= o.scale;
        if (o.rot != null) rotDeg += o.rot;
      }
      try {
        if (typeof cb === 'function') cb();
      } finally {
        [inReg, tx, ty, sc, rotDeg] = prev;
      }
    },
    hero(fn) { if (typeof fn === 'function') fn(); },
    dim(_flag, fn) { if (typeof fn === 'function') fn(); },
    line(x1, y1, x2, y2, st) {
      const [wx1, wy1] = xformPt(x1, y1);
      const [wx2, wy2] = xformPt(x2, y2);
      recordShape('line', [x1, y1, x2, y2], st, [wx1, wy1, wx2, wy2]);
    },
    arrow(x1, y1, x2, y2, st) { recordShape('arrow', [x1, y1, x2, y2], st); },
    path(pts, st) { recordShape('path', [pts], st, [pts.map(([x, y]) => xformPt(x, y))]); },
    poly(pts, st) { recordShape('poly', [pts], st, [pts.map(([x, y]) => xformPt(x, y))]); },
    circle(cx, cy, r, st) {
      const [wx, wy] = xformPt(cx, cy);
      recordShape('circle', [cx, cy, r], st, [wx, wy, r * sc]);
    },
    ring(cx, cy, r, st) { recordShape('ring', [cx, cy, r], st); },
    rect(x, y, w, h, st) {
      const [wx, wy] = xformPt(x, y);
      recordShape('rect', [x, y, w, h], st, [wx, wy, w * sc, h * sc]);
    },
    wedge(cx, cy, r, a0, a1, st) { recordShape('wedge', [cx, cy, r, a0, a1], st); },
    arc(cx, cy, r, a0, a1, st) { recordShape('arc', [cx, cy, r, a0, a1], st); },
    dot(x, y, r, st) {
      const [wx, wy] = xformPt(x, y);
      recordShape('dot', [x, y, r], st, [wx, wy, r * sc]);
    },
    wave(x1, y1, x2, y2, st) { recordShape('wave', [x1, y1, x2, y2], st); },
    label(x, y, str, opts) {
      const o = opts || {};
      const size = Number(o.size != null ? o.size : 44);
      assert.ok(size >= minFont, `label "${str}" size ${size} < minFont ${minFont}`);
      checkColor(o.c, 'label.c');
      const [wx, wy] = xformPt(x, y);
      state.labels.push({ x: wx, y: wy, str: String(str), size, opts: o });
      return { x: wx, y: wy, w: size * String(str).length * 0.6, h: size };
    },
    issue(what, fix) {
      state.issues.push({ what: String(what), fix: String(fix || '') });
    },
  };

  return { S, state };
}

function drawTile(name, p = {}, T = 300, q = 1, ctx = {}) {
  const minFont = ctx.minFont != null ? ctx.minFont : 34;
  const palId = ctx.pal || 'rose';
  const { S, state } = makeRecorder(minFont, palId);
  const fullCtx = {
    subject: {},
    main: 'c1',
    minFont,
    index: 0,
    val() {},
    ...ctx,
  };
  Ink.tile(name).draw(S, p, T, q, fullCtx);
  return state;
}

function drawDetail(name, box, opts = {}, palId = 'rose') {
  const minFont = opts.minFont != null ? opts.minFont : 34;
  const { S, state } = makeRecorder(minFont, palId);
  const out = Ink.detail[name](S, box, opts);
  return { ...state, out };
}

// CIE L* (0-100) of a hex colour.
function lightness(hex) {
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16)));
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return Y > 0.008856 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y;
}

describe('Ink.genetic', () => {
  it('computes complement and transcription accurately', () => {
    assert.equal(Ink.genetic.complement('ATGGCCTGG'), 'TACCGGACC');
    assert.equal(Ink.genetic.complement('atgc'), 'TACG');
    assert.equal(Ink.genetic.transcribe('ATGGCCTGG'), 'AUGGCCUGG');
    assert.equal(Ink.genetic.transcribe('ttt'), 'UUU');
    assert.throws(() => Ink.genetic.complement('ATGX'));
    assert.throws(() => Ink.genetic.transcribe('AUG'));
  });

  const tr = (s) => [...Ink.genetic.translate(s)];

  it('translates canonical codons, stops, and subject strings', () => {
    assert.deepEqual(tr('AUG'), ['Met']);
    assert.deepEqual(tr('ATG'), ['Met']);
    assert.deepEqual(tr('GCC'), ['Ala']);
    assert.deepEqual(tr('UGG'), ['Trp']);
    assert.deepEqual(tr('TGG'), ['Trp']);
    assert.deepEqual(tr('UUU'), ['Phe']);
    assert.deepEqual(tr('TTT'), ['Phe']);
    assert.deepEqual(tr('AAA'), ['Lys']);
    assert.deepEqual(tr('GGG'), ['Gly']);

    for (const stop of ['UAA', 'UAG', 'UGA', 'TAA', 'TAG', 'TGA']) {
      assert.deepEqual(tr(stop), [], `stop ${stop} must return empty`);
    }

    const rna = Ink.genetic.transcribe('ATGGCCTGG');
    assert.equal(rna, 'AUGGCCUGG');
    assert.deepEqual(tr(rna), ['Met', 'Ala', 'Trp']);
    assert.deepEqual(tr('ATGTAAGCC'), ['Met']);
    assert.deepEqual(tr('AUGUAAGCC'), ['Met']);
  });

  it('maps all 64 codons to one of 20 amino acids or stop', () => {
    const AA20 = new Set([
      'Ala', 'Arg', 'Asn', 'Asp', 'Cys',
      'Gln', 'Glu', 'Gly', 'His', 'Ile',
      'Leu', 'Lys', 'Met', 'Phe', 'Pro',
      'Ser', 'Thr', 'Trp', 'Tyr', 'Val',
    ]);
    const bases = ['U', 'C', 'A', 'G'];
    const seen = new Set();
    let stopCount = 0;

    for (const b1 of bases) {
      for (const b2 of bases) {
        for (const b3 of bases) {
          const codon = b1 + b2 + b3;
          const res = tr(codon);
          if (codon === 'UAA' || codon === 'UAG' || codon === 'UGA') {
            assert.deepEqual(res, [], `stop codon ${codon} should not produce an amino acid`);
            stopCount += 1;
          } else {
            assert.equal(res.length, 1, `sense codon ${codon} must return 1 amino acid`);
            assert.ok(AA20.has(res[0]), `${codon} mapped to unknown code ${res[0]}`);
            seen.add(res[0]);
          }
        }
      }
    }
    assert.equal(stopCount, 3);
    assert.equal(seen.size, 20, 'all 20 standard amino acids must appear');
  });
});

describe('bio tiles registration, schema, and Ink.detail API', () => {
  const expected = [
    { name: 'helix', w: 1.6 },
    { name: 'strand', w: 1.6 },
    { name: 'chain', w: 1.2 },
    { name: 'cell', w: 1 },
  ];

  it('registers all four tiles under pack bio and Ink.detail.<name>', () => {
    const bioTiles = Ink.tiles('bio');
    for (const item of expected) {
      assert.ok(bioTiles.includes(item.name), `${item.name} missing from Ink.tiles('bio')`);
      const t = Ink.tile(item.name);
      assert.equal(t.pack, 'bio');
      assert.equal(t.w, item.w);
      assert.equal(typeof t.use, 'string');
      assert.ok(t.use.length > 0 && t.use.length <= 90, `${item.name}.use length ${t.use.length}`);
      assert.equal(t.schema.type, 'object');
      assert.equal(typeof t.draw, 'function');
      assert.equal(typeof Ink.detail[item.name], 'function', `Ink.detail.${item.name} must exist`);
    }
  });

  it('validates tile params against schema', () => {
    assert.equal(Ink.validate(Ink.tile('helix').schema, { seq: 'ATGGCCTGG' }), null);
    assert.notEqual(Ink.validate(Ink.tile('helix').schema, { seq: 'ATGGCCTGGA' }), null);
    assert.equal(Ink.validate(Ink.tile('strand').schema, { seq: 'AUGGCCUGG' }), null);
    assert.notEqual(Ink.validate(Ink.tile('strand').schema, { seq: 'AUGGCCUGGA' }), null);
    assert.equal(Ink.validate(Ink.tile('chain').schema, { seq: ['Met', 'Ala', 'Trp'] }), null);
    assert.notEqual(Ink.validate(Ink.tile('chain').schema, { seq: ['Met'] }), null);
    assert.equal(Ink.validate(Ink.tile('cell').schema, { phase: 'M' }), null);
    assert.notEqual(Ink.validate(Ink.tile('cell').schema, { phase: 'X' }), null);
  });

  it('contains no raw hex, rgb(), or hsl() colour strings in source', () => {
    const src = read('engine/tiles-bio.js');
    assert.equal(HEX_OR_COLOR_RE.test(src), false, 'engine/tiles-bio.js must not contain raw colours');
  });

  it('is deterministic and returns complete, unique parts inside box', () => {
    const specs = [
      ['helix', { x: 100, y: 80, w: 480, h: 300 }, { seq: 'ATGGCCTGG', seed: 7 }],
      ['strand', { x: 100, y: 80, w: 480, h: 300 }, { seq: 'AUGGCCUGG', seed: 7 }],
      ['chain', { x: 100, y: 80, w: 360, h: 300 }, { seq: ['Met', 'Ala', 'Trp'], seed: 7 }],
      ['cell', { x: 100, y: 80, w: 300, h: 300 }, { phase: 'G1', seed: 7 }],
      ['cell', { x: 100, y: 80, w: 300, h: 300 }, { phase: 'M', seed: 7 }],
    ];
    for (const [name, box, opts] of specs) {
      const a = drawDetail(name, box, opts);
      const b = drawDetail(name, box, opts);
      assert.deepEqual(a.shapes, b.shapes, `${name}: shapes must be deterministic`);
      assert.deepEqual(a.out, b.out, `${name}: returned parts must be deterministic`);
      assert.ok(a.primitives <= 800, `${name}: exceeded 800 shape budget (${a.primitives})`);
      const ids = Object.keys(a.out.parts);
      assert.ok(ids.length >= 4, `${name}: expected >= 4 part ids`);
      for (const id of ids) {
        const pt = a.out.parts[id];
        assert.ok(Number.isFinite(pt.cx) && Number.isFinite(pt.cy), `${name} part ${id} missing cx/cy`);
        assert.ok(pt.cx >= box.x - 5 && pt.cx <= box.x + box.w + 5, `${name} part ${id} cx out of box`);
        assert.ok(pt.cy >= box.y - 5 && pt.cy <= box.y + box.h + 5, `${name} part ${id} cy out of box`);
      }
    }
  });
});

describe('detailed bio tiles geometry, lightness, and motion', () => {
  const subject = { dna: 'ATGGCCTGG' };

  it('draws all four tiles at T = 300 and T = 170 within shape budget and with >= 12 px key features', () => {
    const cases = [
      ['helix', { seq: 'ATGGCC' }],
      ['strand', { seq: 'AUGGCC' }],
      ['chain', { seq: ['Met', 'Ala'] }],
      ['cell', { phase: 'G1' }],
      ['cell', { phase: 'S' }],
      ['cell', { phase: 'G2' }],
      ['cell', { phase: 'M' }],
    ];
    for (const T of [170, 300]) {
      for (const [name, params] of cases) {
        const w = Ink.tile(name).w * T;
        const box = { x: -w / 2, y: -T / 2, w, h: T };
        const res = drawDetail(name, box, { ...params, q: 1 });
        assert.ok(res.primitives >= 10 && res.primitives <= 800, `${name} T=${T} shapes=${res.primitives}`);
        assert.equal(res.issues.length, 0, `${name} T=${T} unexpected issues: ${JSON.stringify(res.issues)}`);

        if (name === 'helix') {
          const pairs = Object.entries(res.out.parts).filter(([id]) => /^pair-\d+$/.test(id));
          assert.equal(pairs.length, 6);
          for (const [id, pt] of pairs) {
            assert.ok(pt.box.h >= 24, `helix ${id} rung span ${pt.box.h} < 24 px`);
          }
          const halves = Object.entries(res.out.parts).filter(([id]) => /\/(coding|template)$/.test(id));
          for (const [id, pt] of halves) {
            assert.ok(pt.box.h >= 12, `helix ${id} half-rung ${pt.box.h.toFixed(1)} < 12 px at T=${T}`);
          }
        }
        if (name === 'strand') {
          const teeth = Object.entries(res.out.parts).filter(([id]) => /^base-\d+$/.test(id));
          for (const [id, pt] of teeth) {
            assert.ok(pt.box.h >= 12, `strand ${id} tooth ${pt.box.h.toFixed(1)} < 12 px at T=${T}`);
          }
        }
        if (name === 'chain') {
          const beads = Object.entries(res.out.parts).filter(([id]) => /^bead-\d+$/.test(id));
          for (const [id, pt] of beads) {
            assert.ok(2 * pt.r >= 12, `chain ${id} diameter ${2 * pt.r} < 12 px at T=${T}`);
          }
        }
        if (name === 'cell') {
          const mitos = Object.entries(res.out.parts).filter(([id]) => /^mito-\d+$/.test(id));
          assert.ok(mitos.length >= 2);
          for (const [id, pt] of mitos) {
            assert.ok(2 * pt.r >= 12, `cell ${id} length ${2 * pt.r} < 12 px at T=${T}`);
          }
          if (params.phase !== 'M') {
            const nl = res.out.parts['nucleus/nucleolus'];
            assert.ok(nl && 2 * nl.r >= 12, `cell nucleolus diameter ${nl && 2 * nl.r} < 12 px at T=${T}`);
          }
        }
      }
    }
  });

  it('derives ATGGCCTGG -> AUGGCCUGG -> Met, Ala, Trp from ctx.subject at T = 300', () => {
    const h = drawTile('helix', {}, 300, 1, { subject });
    assert.equal(h.labels.map((l) => l.str).join(''), 'ATGGCCTGG');
    assert.equal(h.issues.length, 0);
    assert.ok(new Set(h.labels.map((l) => l.y)).size === 1);

    const s = drawTile('strand', {}, 300, 1, { subject });
    assert.equal(s.labels.map((l) => l.str).join(''), 'AUGGCCUGG');
    assert.equal(s.issues.length, 0);
    assert.ok(new Set(s.labels.map((l) => l.y)).size === 1);

    const c = drawTile('chain', {}, 300, 1, { subject });
    assert.deepEqual(c.labels.map((l) => l.str), ['Met', 'Ala', 'Trp']);
    assert.equal(c.issues.length, 0);
    // Registered bead circles with 2.2 px outline cycling the category shades
    const outlinedBeads = c.shapes.filter((sh) => sh.kind === 'circle' && sh.st.c === 'ink' && sh.st.w === 2.2);
    assert.deepEqual(outlinedBeads.map((b) => b.st.fc), ['cat1', 'cat4', 'cat2']);
    const centers = outlinedBeads.map((b) => [b.args[0], b.args[1]]);
    const area2 = Math.abs(
      (centers[1][0] - centers[0][0]) * (centers[2][1] - centers[0][1]) -
      (centers[2][0] - centers[0][0]) * (centers[1][1] - centers[0][1]),
    );
    assert.ok(area2 > 1000, 'chain beads must fold rather than form a straight line');
  });

  it('distinguishes all four bases by lightness in both rose and night, purine/pyrimidine share, H-bonds, and letters below', () => {
    const h = drawDetail('helix', { x: -240, y: -150, w: 480, h: 300 }, { seq: 'ATGC' });
    const backStrands = h.shapes.filter((sh) => sh.kind === 'path' && sh.st.c === 'ink' && sh.st.a === 0.35);
    assert.ok(backStrands.length >= 2, 'helix must draw back strand segments at alpha 0.35');
    const phosBeads = h.shapes.filter((sh) => sh.kind === 'dot' && sh.st.c === 'paper');
    assert.ok(phosBeads.length >= 6, 'helix must draw paper phosphate beads along front strands');

    // Letters sit cleanly below all helix ink strokes
    const strandMaxY = Math.max(...h.shapes.filter((sh) => sh.kind === 'path').flatMap((sh) => sh.args[0].map((p) => p[1])));
    for (const lbl of h.labels) {
      assert.ok(lbl.y - lbl.size * 0.45 > strandMaxY + 12, `letter ${lbl.str} too close to helix`);
    }

    // Purine:pyrimidine ~ 58:42 and H-bond dots (2 for A-T, 3 for G-C)
    const p1 = h.out.parts['pair-01']; // A-T
    const p1c = h.out.parts['pair-01/coding'];
    const p1t = h.out.parts['pair-01/template'];
    const ratio = p1c.box.h / (p1c.box.h + p1t.box.h);
    assert.ok(Math.abs(ratio - 0.58) < 0.02, `expected purine share ~0.58, got ${ratio}`);
    assert.equal(p1.hBonds, 2);
    assert.equal(h.out.parts['pair-03'].hBonds, 3); // G-C
    assert.equal(h.out.parts['pair-04'].hBonds, 3); // C-G
    const hBondDots = h.shapes.filter((sh) => sh.kind === 'dot' && sh.st.c === 'ink');
    assert.equal(hBondDots.length, 2 + 2 + 3 + 3);

    // The 4 bases use the 4 category shades at full strength; in rose they part in lightness (CIE L*) as well
    for (const palId of ['rose', 'night']) {
      const draws = drawDetail('helix', { x: -240, y: -150, w: 480, h: 300 }, { seq: 'ATGC' }, palId);
      const barByX = draws.shapes.filter((sh) => sh.kind === 'rect' && sh.st.fc !== 'paper');
      const toks = {};
      ['A', 'T', 'G', 'C'].forEach((b, i) => {
        const codingPart = draws.out.parts[`pair-0${i + 1}/coding`];
        const rect = barByX.find((r) => Math.abs(r.args[0] + r.args[2] / 2 - codingPart.cx) < 1 && Math.abs(r.args[1] + r.args[3] / 2 - codingPart.cy) < 1);
        assert.ok(rect, `missing coding bar for ${b} in ${palId}`);
        assert.ok(rect.st.fillAlpha >= 0.9, `${b} bar must be full strength in ${palId}`);
        toks[b] = rect.st.fc;
      });
      assert.deepEqual(toks, { A: 'cat1', T: 'cat2', G: 'cat3', C: 'cat4' });
      if (palId === 'rose') {
        const vals = Object.values(toks).map((t) => lightness(Ink.tokens.palettes.rose[t])).sort((a, b) => a - b);
        for (let i = 1; i < vals.length; i++) assert.ok(vals[i] - vals[i - 1] >= 8, `rose base lightness too close: ${vals.join(', ')}`);
      }
    }

    // Unzipping (open > 0) opens strands and leaves free bases with no H-bond dots on open side
    const zOpen = drawDetail('helix', { x: -240, y: -150, w: 480, h: 300 }, { seq: 'ATGCAT', open: 0.45 });
    assert.equal(zOpen.out.parts['pair-01'].open, false);
    assert.equal(zOpen.out.parts['pair-06'].open, true);
    assert.equal(zOpen.out.parts['pair-06'].hBonds, 0);
  });

  it('draws strand with level backbone, paper beads, base teeth and letters below; chain with stubs and 2-bead bend', () => {
    const st = drawDetail('strand', { x: -240, y: -150, w: 480, h: 300 }, { seq: 'AUGGCCUGG' });
    const back = st.shapes.find((sh) => sh.kind === 'path' && sh.st.c === 'ink').args[0];
    assert.ok(Math.abs(back[0][1] - back[back.length - 1][1]) < 1e-6, 'strand backbone must be level');
    assert.ok(st.shapes.filter((sh) => sh.kind === 'dot' && sh.st.c === 'paper').length >= 8, 'strand needs phosphate beads');
    const aTooth = st.out.parts['base-01'].box.h;
    const uTooth = st.out.parts['base-02'].box.h;
    assert.ok(Math.abs(uTooth / aTooth - 42 / 58) < 0.08, `expected purine > pyrimidine tooth, got ${aTooth} vs ${uTooth}`);
    const maxToothBot = Math.max(...Object.values(st.out.parts).filter((pt) => pt.base).map((pt) => pt.box.y + pt.box.h));
    for (const lbl of st.labels) {
      assert.ok(lbl.y - lbl.size * 0.45 > maxToothBot + 12, 'strand letter too close to tooth');
    }

    const c4 = drawTile('chain', { seq: ['Met', 'Ala', 'Trp', 'Phe', 'Lys', 'Gly'] }, 300, 1);
    assert.deepEqual(c4.labels.map((l) => l.str), ['Met', 'Ala', 'Trp', 'Phe', 'Lys', 'Gly']);
    const outlined = c4.shapes.filter((sh) => sh.kind === 'circle' && sh.st.c === 'ink' && sh.st.w === 2.2);
    assert.deepEqual(outlined.map((b) => b.st.fc), ['cat1', 'cat4', 'cat2', 'cat3', 'cat1', 'cat4']);

    const c2 = drawDetail('chain', { x: -180, y: -150, w: 360, h: 300 }, { seq: ['Met', 'Ala'] });
    assert.equal(c2.shapes.filter((sh) => sh.st.c === 'mute').length, 0, 'stray mute hook stubs must not appear');
    assert.ok(c2.out.parts['bead-01/rgroup'] && c2.out.parts['bead-02/rgroup'], 'side-chain stubs missing');
    const beads2 = [c2.out.parts['bead-01'], c2.out.parts['bead-02']];
    const deg = (Math.atan2(beads2[1].cy - beads2[0].cy, beads2[1].cx - beads2[0].cx) * 180) / Math.PI;
    assert.ok(deg > 35 && deg < 45, `2-bead chain bend angle ${deg} should be ~40 deg`);
  });

  it('draws cell organelle detail at large T, minimal set at small T, and clear G1/S/G2/M phases', () => {
    const smallG1 = drawDetail('cell', { x: -85, y: -85, w: 170, h: 170 }, { phase: 'G1' });
    assert.ok(smallG1.out.parts.membrane && smallG1.out.parts.nucleus && smallG1.out.parts['nucleus/nucleolus']);
    assert.ok(smallG1.out.parts['mito-01'] && smallG1.out.parts['mito-02'] && !smallG1.out.parts['mito-03']);
    assert.equal(smallG1.out.parts.er, undefined, 'small T cell must omit ER');
    assert.equal(smallG1.out.parts.golgi, undefined, 'small T cell must omit Golgi');
    assert.equal(smallG1.out.parts['lyso-01'], undefined, 'small T cell must omit lysosomes');

    const g1 = drawDetail('cell', { x: -150, y: -150, w: 300, h: 300 }, { phase: 'G1' });
    const g2 = drawDetail('cell', { x: -150, y: -150, w: 300, h: 300 }, { phase: 'G2' });
    const m = drawDetail('cell', { x: -150, y: -150, w: 300, h: 300 }, { phase: 'M' });
    assert.ok(g1.out.parts.er && g1.out.parts.golgi && g1.out.parts['lyso-01'] && g1.out.parts['mito-03']);
    const radOf = (st) => Math.max(...st.out.parts.membrane.pts.map(([x, y]) => Math.hypot(x, y)));
    assert.ok(Math.abs(radOf(g2) / radOf(g1) - 1.15) < 0.02, 'G2 cell must be ~15% larger than G1');
    assert.equal(m.out.parts.nucleus, undefined, 'M phase must dissolve nucleus');
    assert.ok(m.out.parts['pole-1'] && m.out.parts['pole-2'] && m.out.parts.spindle, 'M phase must draw spindle');
    const mChrs = Object.entries(m.out.parts).filter(([id]) => /^chromosome-\d+$/.test(id));
    assert.ok(mChrs.length >= 2 && mChrs.every(([, pt]) => Math.abs(pt.cx) < 1), 'M chromosomes line up at center');
  });

  it('reports S.issue with limit when letters cannot fit at T = 170 and works without S.issue', () => {
    const h = drawTile('helix', {}, 170, 1, { subject });
    assert.equal(h.issues.length, 1);
    assert.match(h.issues[0].what, /at most 7 bases/i);
    assert.equal(h.labels.length, 0);

    const s = drawTile('strand', {}, 170, 1, { subject });
    assert.equal(s.issues.length, 1);
    assert.match(s.issues[0].what, /at most 7 bases/i);
    assert.equal(s.labels.length, 0);

    const c = drawTile('chain', { seq: ['Met', 'Ala', 'Trp', 'Phe', 'Lys', 'Gly'] }, 170, 1);
    assert.equal(c.issues.length, 1);
    assert.match(c.issues[0].what, /at most 3 amino acids/i);
    assert.equal(c.labels.length, 0);

    const bareS = makeRecorder(34).S;
    delete bareS.issue;
    Ink.tile('helix').draw(bareS, {}, 170, 1, { subject, main: 'c1', minFont: 34, val() {} });
    Ink.tile('strand').draw(bareS, {}, 170, 1, { subject, main: 'c1', minFont: 34, val() {} });
    Ink.tile('chain').draw(bareS, { seq: ['Met', 'Ala', 'Trp', 'Phe', 'Lys', 'Gly'] }, 170, 1, { subject, main: 'c1', minFont: 34, val() {} });
    Ink.tile('cell').draw(bareS, { phase: 'G1' }, 80, 1, { subject, main: 'c1', minFont: 34, val() {} });
  });

  it('handles draw-on q = 0, 0.5, 1 cleanly across all tiles', () => {
    for (const [name, p] of [['helix', {}], ['strand', {}], ['chain', {}], ['cell', { phase: 'G1' }], ['cell', { phase: 'M' }]]) {
      const q0 = drawTile(name, p, 300, 0, { subject });
      const qHalf = drawTile(name, p, 300, 0.5, { subject });
      const q1 = drawTile(name, p, 300, 1, { subject });
      assert.equal(q0.primitives, 0);
      assert.ok(qHalf.primitives > 0 && qHalf.primitives <= q1.primitives, `${name} q=0.5 primitives=${qHalf.primitives}, q=1=${q1.primitives}`);
    }
  });
});
