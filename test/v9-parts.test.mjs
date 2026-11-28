// Sprint 5 W3 T2-6: engine/parts.js starter kit (9 upgraded parts + 6 new props + 3 aliases).
// Checks source purity, the Ink.partsMeta registry, staged draw-on, the four focus modes (resting, live,
// local focus, video spot), old call signatures, and renders a Rose + Night contact sheet in Chromium.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadKit } from '../cli/kit.mjs';
import { withBrowser } from '../tools/chrome.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const SHEET_DIR = '/tmp/inkpress-sprint5-t2-6';

const OLD = ['medallion', 'lamp', 'photon', 'atom', 'dial', 'gauge', 'cuvette', 'wheel', 'ladder'];
const NEW = ['rubberBand', 'seesaw', 'fence', 'jar', 'tokenCards', 'peopleGrid'];
const ALIASES = { spring: 'rubberBand', balance: 'seesaw', gate: 'fence' };
const ALL = [...OLD, ...NEW, ...Object.keys(ALIASES)];

// Representative params: every declared sub-piece is drawn at least once.
const PARAMS = {
  medallion: { c: 'c1', sticker: 'fox_anchor' },
  lamp: { on: 1, c: 'c3' },
  photon: { c: 'c3', len: 260, amp: 34 },
  atom: { c: 'c1', er: 105, ea: -40 },
  dial: { v: 0.7, c: 'c4' },
  gauge: { v: 0.6, c: 'c1', threshold: 0.8 },
  cuvette: { c: 'c2', n: 8, beam: true, level: 0.7 },
  wheel: { angle: 20, tread: true },
  ladder: { levels: [0.1, 0.5, 0.9], at: 1, c: 'c1' },
  rubberBand: { stretch: 0.6, tension: 0.7 },
  spring: { stretch: 0.45, tension: 0.5, c: 'c4' },
  seesaw: { leftWeight: 0.8, rightWeight: 0.35 },
  balance: { tilt: -0.6 },
  fence: { cutoff: 0.45, open: 0.6, leftCount: 5, rightCount: 4 },
  gate: { cutoff: 0.55, open: 1, posts: 6 },
  jar: { level: 0.62 },
  tokenCards: { items: ['cat', 'dog', 'fox'], weights: [0.53, 0.27, 0.2], active: 0 },
  peopleGrid: { total: 20, cols: 5, highlighted: 4 },
};
// Concrete focus keys to try per part (pattern keys resolved to index 0 / a named group).
const FOCUS_KEYS = {
  medallion: ['disc', 'ring', 'sticker'],
  lamp: ['base', 'bulb', 'filament', 'rays'],
  photon: ['wave', 'head'],
  atom: ['orbits', 'nucleus', 'electrons'],
  dial: ['ring', 'face', 'ticks', 'arc', 'needle', 'hub'],
  gauge: ['frame', 'fill', 'ticks', 'needle', 'threshold'],
  cuvette: ['vessel', 'liquid', 'particles', 'beam', 'meniscus'],
  wheel: ['rim', 'spokes', 'hub', 'marker'],
  ladder: ['rails', 'rungs', 'active'],
  rubberBand: ['anchorA', 'anchorB', 'band', 'tension'],
  spring: ['anchorA', 'anchorB', 'band', 'tension'],
  seesaw: ['fulcrum', 'beam', 'left', 'right'],
  balance: ['fulcrum', 'beam', 'left', 'right'],
  fence: ['boundary', 'gate', 'left', 'right'],
  gate: ['boundary', 'gate', 'left', 'right'],
  jar: ['vessel', 'rim', 'ticks', 'liquid', 'meniscus'],
  tokenCards: ['card:0', 'bar:1', 'label:2', 'item:1', 'active'],
  peopleGrid: ['highlighted', 'rest', 'person:0'],
};

function loadEngine() {
  const { Ink, vmCtx } = loadKit({ includeLooks: true, includeParts: false });
  for (const rel of ['engine/ink.js', 'engine/parts.js']) vm.runInContext(read(rel), vmCtx, { filename: rel });
  return Ink;
}

// Recorder stage: every pen call is recorded with its style object; S.g runs its callback.
const PENS = ['line', 'path', 'poly', 'circle', 'rect', 'arc', 'wedge', 'dot', 'arrow', 'label', 'math', 'sticker', 'ring', 'strike', 'text', 'tag'];
function makeStage(Ink, dark = false) {
  const calls = [];
  const S = {
    W: 1920, H: 1080, dark, pal: Ink.palette(dark ? 'night' : 'rose'),
    tw: (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a))),
    mix: (a, b, t) => a + (b - a) * t,
    data: () => 'c1',
    g(opts, fn) { calls.push({ m: 'g', st: typeof opts === 'object' ? opts : {} }); return (typeof opts === 'function' ? opts : fn)(); },
  };
  for (const m of PENS) {
    S[m] = (...args) => {
      const st = [...args].reverse().find((x) => x && typeof x === 'object' && !Array.isArray(x)) || {};
      calls.push({ m, st, args });
      if (m === 'label' || m === 'math' || m === 'text') return { x: args[0], y: args[1], w: 60, h: 34 };
      return undefined;
    };
  }
  return { S, calls };
}
const pens = (calls) => calls.filter((c) => c.m !== 'g');
const visible = (c) => (c.st.a == null || c.st.a > 0.002) && (c.st.draw == null || c.st.draw > 0.002);
function run(Ink, name, extra = {}, dark = false) {
  const st = makeStage(Ink, dark);
  Ink.part(name)(st.S, { ...PARAMS[name], ...extra }, 230);
  return pens(st.calls);
}

test('parts.js source purity: no Math.random, no raw colours, no strikes or crosses', () => {
  const src = read('engine/parts.js');
  assert.ok(!/\bMath\.random\s*\(/.test(src), 'no Math.random()');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(src), 'no raw #hex colours');
  assert.ok(!/\b(?:rgba?|hsla?)\s*\(/.test(src), 'no rgb()/hsl() literals');
  assert.ok(!/\bS\.strike\b|\bstrike\s*:/.test(src), 'no S.strike / strike styles');
  assert.ok(!/['"`](?:x|X|×|✕|✗|✘)['"`]/.test(src), 'no X-cross glyph labels');
  assert.ok(!/\bcross(?:es)?\b/i.test(src.replace(/crossing|across/gi, '')), 'no cross marks');
});

test('registry: all 15 parts + 3 aliases in Ink.parts and the read-only Ink.partsMeta', () => {
  const Ink = loadEngine();
  const meta = Ink.partsMeta;
  assert.ok(meta && Object.isFrozen(meta), 'Ink.partsMeta exists and is frozen');
  for (const n of ALL) {
    assert.equal(typeof Ink.part(n), 'function', `Ink.part('${n}') registered`);
    const m = meta[n];
    assert.ok(m && Object.isFrozen(m) && Object.isFrozen(m.subKeys), `${n}: frozen meta entry`);
    assert.ok(m.subKeys.length >= 2 && m.params.length >= 1 && typeof m.use === 'string' && m.use.length > 0, `${n}: subKeys, params, use`);
  }
  for (const [alias, main] of Object.entries(ALIASES)) {
    assert.equal(meta[alias].aliasOf, main, `${alias} -> ${main}`);
    assert.deepEqual([...meta[alias].subKeys], [...meta[main].subKeys], `${alias} shares ${main} sub-keys`);
  }
  assert.equal(meta.spring.defaults.style, 'spring', 'spring alias defaults to the coil');
  assert.deepEqual([...meta.dial.subKeys], ['ring', 'face', 'ticks', 'arc', 'needle', 'hub']);
  assert.deepEqual([...meta.rubberBand.subKeys], ['anchorA', 'anchorB', 'band', 'tension']);
  assert.ok(Array.isArray(Ink.partsCommonParams) && ['live', 'focus', 'spot', 'prefix', 'dim'].every((k) => Ink.partsCommonParams.includes(k)));
  // The CLI catalog kit (its own Ink.part recorder) still lists every part with a use line.
  const kit = loadKit({ includeLooks: true, includeParts: true });
  for (const n of ALL) {
    const e = kit.partsMeta.find((x) => x.name === n);
    assert.ok(e && e.use, `catalog kit lists ${n} with a use line`);
  }
});

test('draw-on: draw 0 shows nothing, 0.5 shows part, 1 shows all; 4B pencil + registered fills by default', () => {
  const Ink = loadEngine();
  for (const n of ALL) {
    const v0 = run(Ink, n, { draw: 0 }).filter(visible).length;
    const v5 = run(Ink, n, { draw: 0.5 }).filter(visible).length;
    const all = run(Ink, n, { draw: 1 });
    const v1 = all.filter(visible).length;
    assert.equal(v0, 0, `${n}: draw 0 draws nothing visible`);
    assert.ok(v5 > 0 && v1 >= v5, `${n}: draw 0.5 (${v5}) <= draw 1 (${v1})`);
    assert.ok(!all.some((c) => c.m === 'strike' || c.m === 'ring'), `${n}: no S.strike / felt S.ring`);
    const st = makeStage(Ink);
    Ink.part(n)(st.S, PARAMS[n], 230);
    assert.deepEqual({ pen: st.calls[0].st.pen, reg: st.calls[0].st.reg }, { pen: '4b', reg: true }, `${n}: wraps in S.g({ pen: '4b', reg: true })`);
    const bodies = all.filter((c) => c.st.fill && c.st.subKey !== 'paper');
    assert.ok(bodies.every((c) => c.st.fill !== 'shade'), `${n}: no legacy shade bodies by default`);
    if (n !== 'tokenCards') assert.ok(bodies.some((c) => c.st.fill === 'crayon'), `${n}: crayon fill bodies`);
    for (const c of all) {
      if (c.st.wobble != null) assert.ok(c.st.wobble <= 0.5, `${n}: wobble ${c.st.wobble} fits reg: true`);
      if (c.m !== 'sticker') assert.ok(c.st.offX == null && c.st.offY == null, `${n}: no print offset inside reg`);
    }
  }
  const pg = run(Ink, 'peopleGrid', { draw: 0.5 }).filter(visible);
  assert.ok(pg.every((c) => c.st.draw == null), 'people icons pop in whole (no half-drawn strokes)');
});

test('focus modes: resting, whole-part live, local focus with dimming, and video spot()', () => {
  const Ink = loadEngine();
  for (const n of ALL) {
    // Resting: no foreground piece carries a live value (it inherits the group, 0 by default), full alpha.
    const rest = run(Ink, n);
    assert.ok(rest.every((c) => c.st.subKey === 'paper' || c.st.live === undefined), `${n}: resting has no live`);
    assert.ok(rest.every((c) => c.st.a == null || c.st.a > 0.99 || c.st.subKey !== undefined), `${n}: resting alpha`);
    // Whole-part live.
    const lit = run(Ink, n, { live: 1 });
    assert.ok(lit.filter((c) => c.st.subKey && c.st.subKey !== 'paper' && !c.st.subQuiet).every((c) => c.st.live === 1), `${n}: live 1 lights every foreground piece`);
    assert.ok(lit.filter((c) => c.st.subQuiet).every((c) => c.st.live === 0), `${n}: quiet highlights never light`);
    assert.ok(lit.filter((c) => c.st.subKey === 'paper').every((c) => c.st.live === 0 && c.st.dim === false), `${n}: paper knockouts never light or dim`);
    // Local focus on each sub-piece key.
    for (const key of FOCUS_KEYS[n]) {
      const fc = run(Ink, n, { focus: key });
      const on = fc.filter((c) => c.st.live === 1);
      const off = fc.filter((c) => c.st.live === 0 && c.st.subKey !== 'paper' && !c.st.subQuiet);
      assert.ok(on.length > 0, `${n}: focus '${key}' lights at least one piece`);
      assert.ok(off.length > 0, `${n}: focus '${key}' leaves other pieces dimmed`);
      assert.ok(fc.filter((c) => c.st.subKey === key && !c.st.subQuiet).every((c) => c.st.live === 1), `${n}: every '${key}' piece is lit`);
      // Single dim: with no explicit `dim` the unlit pieces keep their resting alpha (live 0) and engine/ink.js
      // applies the one canonical theme dim; the part never pre-multiplies (no 0.25 x 0.20 = 0.05 double dim).
      if (rest.length === fc.length) {
        fc.forEach((c, i) => {
          if (c.st.live === 0 && c.st.subKey !== 'paper' && rest[i].m === c.m) {
            const a0 = rest[i].st.a == null ? 1 : rest[i].st.a;
            assert.ok(Math.abs((c.st.a == null ? 1 : c.st.a) - a0) < 1e-9, `${n}: unlit '${c.st.subKey}' keeps alpha ${a0} under focus '${key}' (ink.js dims once)`);
            assert.ok(!c.st.dimExempt && !c.st._spotDimmed, `${n}: unlit '${c.st.subKey}' left to the canonical ink.js dim`);
          }
        });
      }
    }
    // Array focus + explicit dim: applied here once, flagged dimExempt + _spotDimmed so ink.js never dims again.
    const [k0, k1] = FOCUS_KEYS[n];
    const two = run(Ink, n, { focus: [k0, k1], dim: 0.4 });
    assert.ok(two.some((c) => c.st.subKey === k0 && c.st.live === 1) && two.some((c) => c.st.subKey === k1 && c.st.live === 1), `${n}: focus array lights both keys`);
    const restAll = run(Ink, n);
    if (restAll.length === two.length) {
      two.forEach((c, i) => {
        if (c.st.live === 0 && c.st.subKey !== 'paper' && !c.st.subQuiet && restAll[i].m === c.m) {
          const a0 = restAll[i].st.a == null ? 1 : restAll[i].st.a;
          assert.ok(Math.abs(c.st.a - a0 * 0.4) < 1e-9 && c.st.dimExempt === true && c.st._spotDimmed === true, `${n}: explicit dim 0.4 applied once on '${c.st.subKey}'`);
        }
      });
    }
    // Video spot: every piece resolves through spot(key, style), prefixed keys when prefix is set.
    const seen = new Set();
    const target = FOCUS_KEYS[n][0];
    const spot = (key, style) => {
      const keys = Array.isArray(key) ? key : [key];
      keys.forEach((k) => seen.add(k));
      const hit = keys.some((k) => k === 'p9:' + target);
      return { ...style, live: hit ? 1 : 0, _spotDimmed: !hit, _focusGroup: 'p9:' + keys[0] };
    };
    const sp = run(Ink, n, { spot, prefix: 'p9' });
    assert.ok([...seen].every((k) => k === 'p9' || k.startsWith('p9:')), `${n}: spot keys carry the prefix (plus the bare prefix)`);
    for (const k of FOCUS_KEYS[n].filter((x) => !/:/.test(x) && x !== 'active' && x !== 'item')) {
      if (n === 'tokenCards' || n === 'peopleGrid') continue;
      assert.ok(seen.has('p9:' + k), `${n}: spot asked for '${k}'`);
    }
    assert.ok(sp.some((c) => c.st.live === 1 && c.st._focusGroup), `${n}: spot-lit piece carries its focus group`);
    assert.ok(sp.some((c) => c.st._spotDimmed === true), `${n}: spot dims the other pieces`);
  }
});

test('backwards compatibility: old call signatures and overrides still work', () => {
  const Ink = loadEngine();
  const one = (name, p, size = 0) => {
    const st = makeStage(Ink);
    Ink.part(name)(st.S, p, size || 100);
    return pens(st.calls);
  };
  // scenes/cosine.js: shade medallion with a sticker; scenes/density.js: halftone cuvette, lamp, gauge.
  const med = one('medallion', { c: 'c4', fill: 'shade', sticker: 'fox_anchor', id: 'med-a' }, 160);
  assert.ok(med.some((c) => c.st.fill === 'shade' && c.st.id === 'med-a-disc'), 'medallion honours fill + id');
  const cuv = one('cuvette', { w: 420, h: 520, wall: 14, level: 0.88, c: 'c2', tone: 'tone3', n: 12.5, pr: 9, seed: 1105, wave: 2, draw: 0.8 });
  assert.ok(cuv.some((c) => c.st.fill === 'tone3'), 'cuvette keeps the halftone `tone`');
  assert.ok(cuv.filter((c) => c.m === 'dot').length === 13, 'cuvette n = 12.5 pops 13 particles');
  assert.ok(one('lamp', { on: 0.4, c: 'c1', dir: 'up', draw: 0.7 }, 260).length > 5);
  assert.ok(one('gauge', { v: 0.3, c: 'c2', draw: 1 }, 300).length > 8);
  // scenes/excite.js: photon + atom (elive) + ladder with math levels.
  assert.ok(one('photon', { len: 300, amp: 30, lambda: 80, c: 'c3', a: 0.5, phase: 1.2 }).every((c) => c.st.a == null || c.st.a <= 0.5 + 1e-9));
  const at = one('atom', { orbits: [90, 170], er: 130, ea: 20, c: 'c1', cn: 'c2', nr: 26, r: 14, trail: 70, spin: -1, elive: 0.8 });
  assert.ok(at.some((c) => c.st.subKey === 'electrons' && c.st.live === 0.8), 'atom elive still lights the electron');
  const lad = one('ladder', { levels: [{ y: -200, math: 'E_2' }, { y: 0, math: 'E_1' }, { y: 200, math: 'E_0' }], at: 1, c: 'c3', size: 48 });
  assert.equal(lad.filter((c) => c.m === 'math').length, 3, 'ladder math labels');
  // scenes/infonce.js: dial with live; `value` aliases `v`.
  const dv = one('dial', { v: 0.42, c: 'c4', live: 0.7 }, 280);
  assert.ok(dv.filter((c) => c.st.subKey && c.st.subKey !== 'paper').every((c) => c.st.live === 0.7), 'dial live passes through');
  const a1 = JSON.stringify(one('dial', { v: 0.42 }, 280).map((c) => c.args));
  const a2 = JSON.stringify(one('dial', { value: 0.42 }, 280).map((c) => c.args));
  assert.equal(a1, a2, 'dial `value` == `v`');
  // pen / reg overrides reach the wrapping group.
  const st = makeStage(Ink);
  Ink.part('jar')(st.S, { pen: false, reg: false }, 200);
  assert.deepEqual({ pen: st.calls[0].st.pen, reg: st.calls[0].st.reg }, { pen: false, reg: false });
});

test('new props respond to their parameters', () => {
  const Ink = loadEngine();
  const xs = (calls, key) => calls.filter((c) => c.st.subKey === key && c.m === 'rect').map((c) => c.args[0]);
  const bx = (s) => xs(run(Ink, 'rubberBand', { stretch: s }), 'anchorB')[0];
  assert.ok(bx(1) > bx(0.5) && bx(0.5) > bx(0), 'rubberBand: anchor B moves out with stretch');
  // Band: higher tension = thinner and straighter strands; no hair ticks; outward pull arrows from both posts.
  const band = (t) => run(Ink, 'rubberBand', { stretch: 0.6, tension: t }).find((c) => c.st.subKey === 'band' && c.m === 'path');
  assert.ok(band(0.9).st.w < band(0.5).st.w && band(0.5).st.w < band(0.1).st.w, 'rubberBand: thinner with tension');
  const topY = (t) => { const pts = band(t).args[0].slice(0, 32).map((q) => q[1]); return Math.max(...pts) - Math.min(...pts); };
  assert.ok(topY(0.8) < 0.5 && topY(0.7) < 0.5, 'rubberBand: taut straight strands at tension >= 0.7');
  assert.ok(topY(0.1) > 8 && topY(0.2) > 8, 'rubberBand: a gentle sag only when slack (tension <= 0.2)');
  const allBand = run(Ink, 'rubberBand', { tension: 0.6 });
  assert.equal(allBand.filter((c) => c.st.subKey === 'tension' && c.m === 'line').length, 0, 'rubberBand: no hair / stitch ticks');
  const arrows = allBand.filter((c) => c.st.subKey === 'tension' && c.m === 'arrow');
  assert.equal(arrows.length, 2, 'rubberBand: two pull arrows');
  const [aL, aR] = arrows.sort((u, v) => u.args[0] - v.args[0]);
  assert.ok(aL.args[2] < aL.args[0] && aR.args[2] > aR.args[0], 'rubberBand: pull arrows point outward, away from the centre');
  const arrowLen = (t) => { const a = run(Ink, 'rubberBand', { tension: t }).find((c) => c.m === 'arrow'); return Math.abs(a.args[2] - a.args[0]); };
  assert.ok(arrowLen(1) > arrowLen(0.2), 'rubberBand: pull arrows grow with tension');
  assert.ok(run(Ink, 'rubberBand', { showTension: false }).every((c) => c.st.subKey !== 'tension'), 'showTension: false hides them');
  // Spring: clean 4B strokes only (no fill anywhere in the coil, no ticks), gaps opening with stretch.
  const spr = run(Ink, 'spring', {});
  const coil = spr.filter((c) => c.st.subKey === 'band');
  assert.ok(coil.length > 6 && coil.every((c) => !c.st.fill && !c.st.fc && (c.m === 'path' || c.m === 'line')), 'spring: coil is strokes only');
  assert.equal(spr.filter((c) => c.st.subKey === 'tension' && c.m === 'line').length, 0, 'spring: no ticks');
  const fronts = (st) => run(Ink, 'spring', { stretch: st }).filter((c) => c.st.subKey === 'band' && c.m === 'path' && c.st.w === 'mark').map((c) => c.args[0][0][0]);
  const gapOf = (st) => { const f = fronts(st); return f[1] - f[0]; };
  assert.ok(gapOf(1) > gapOf(0.5) * 1.2 && gapOf(0.5) > gapOf(0) * 1.2, 'spring: gaps between coils widen with stretch');
  assert.ok(gapOf(0) > 8, `spring: even compressed, coils keep a visible gap (${gapOf(0).toFixed(1)} px at size 230)`);
  const rot = (p) => { const st = makeStage(Ink); Ink.part('seesaw')(st.S, p, 300); return st.calls.find((c) => c.m === 'g' && c.st.rot != null).st.rot; };
  assert.ok(rot({ tilt: 1 }) === 18 && rot({ tilt: -0.5 }) === -9 && rot({ tilt: 25 }) === 25, 'seesaw: tilt units');
  assert.ok(rot({ leftWeight: 0.9, rightWeight: 0.1 }) < 0, 'seesaw: heavier left goes down when tilt is omitted');
  const blk = (w) => run(Ink, 'seesaw', { leftWeight: w }).find((c) => c.st.subKey === 'left' && c.m === 'rect').args;
  assert.ok(blk(0.8)[2] > blk(0.35)[2] * 1.4 && blk(0.8)[3] > blk(0.35)[3] * 1.4, 'seesaw: 0.8 vs 0.35 block clearly wider and taller');
  assert.ok(blk(0.8)[2] * blk(0.8)[3] > 2.2 * blk(0.35)[2] * blk(0.35)[3], 'seesaw: heavier block has > 2.2x the area');
  const tok = (p) => run(Ink, 'fence', p).filter((c) => /^(left|right)$/.test(c.st.subKey) && c.m === 'circle');
  assert.equal(tok({ leftCount: 3, rightCount: 6 }).length, 9, 'fence: token counts');
  const midX = (cut) => { const l = run(Ink, 'fence', { cutoff: cut }).filter((c) => c.st.subKey === 'boundary' && c.m === 'poly'); return l.reduce((s, c) => s + c.args[0][0][0], 0) / l.length; };
  assert.ok(midX(0.8) > midX(0.2), 'fence: fence follows cutoff');
  const gateX = (o) => run(Ink, 'fence', { open: o }).filter((c) => c.st.subKey === 'gate' && c.m === 'poly').map((c) => c.args[0][0][0]);
  assert.notDeepEqual(gateX(0), gateX(1), 'fence: gate swings with open');
  const lvlY = (l) => run(Ink, 'jar', { level: l }).find((c) => c.st.subKey === 'meniscus').args[0][12][1];
  assert.ok(lvlY(0.9) < lvlY(0.3), 'jar: liquid rises with level');
  const segs = run(Ink, 'jar', { segments: [{ frac: 0.3, c: 'c1', key: 'water' }, { frac: 0.2, c: 'c3', key: 'oil' }] });
  assert.ok(segs.some((c) => c.st.subKey === 'water') && segs.some((c) => c.st.subKey === 'oil'), 'jar: segment keys');
  const jf = run(Ink, 'jar', { segments: [{ frac: 0.3, key: 'water' }, { frac: 0.2, key: 'oil' }], focus: 'oil' });
  assert.ok(jf.some((c) => c.st.subKey === 'oil' && c.st.live === 1) && jf.some((c) => c.st.subKey === 'water' && c.st.live === 0), 'jar: focus one segment');
  const bars = run(Ink, 'tokenCards', {}).filter((c) => c.st.subKey && c.st.subKey.startsWith('bar:') && c.st.fill === 'crayon').map((c) => c.args[2]);
  assert.ok(bars[0] > bars[1] && bars[1] > bars[2], 'tokenCards: bar width follows weights');
  const labels = run(Ink, 'tokenCards', {}).filter((c) => c.m === 'label');
  assert.ok(labels.every((c) => c.st.size >= 34), 'tokenCards: labels respect the 34 px floor');
  const act = run(Ink, 'tokenCards', { focus: 'active' }).filter((c) => c.st.live === 1);
  assert.ok(act.length >= 3 && act.every((c) => /:0$/.test(c.st.subKey)), 'tokenCards: active key lights card 0 only');
  const pg = run(Ink, 'peopleGrid', { total: 12, cols: 4, groups: [{ count: 3, c: 'c3', key: 'sick' }, { count: 2, c: 'c2', key: 'tested' }] });
  assert.equal(pg.filter((c) => c.st.subKey === 'group:sick').length, 6, 'peopleGrid: 3 sick people (head + body)');
  assert.equal(pg.filter((c) => c.st.subKey === 'rest').length, 14, 'peopleGrid: remainder is rest');
  const pf = run(Ink, 'peopleGrid', { focus: 'person:5' }).filter((c) => c.st.live === 1);
  assert.equal(pf.length, 2, 'peopleGrid: person:5 lights one icon');
});

test('L2 perceptual fixes: front-on fence + gate, peopleGrid contrast, tokenCards padding, jar glass, cuvette size', () => {
  const Ink = loadEngine();
  // Fence: every picket is an upright (unsheared) polygon; pickets never overlap; the cutoff line is vertical
  // through the hinge; tokens stay clear of the fence and gate.
  for (const [name, extra] of [['fence', {}], ['gate', {}], ['fence', { cutoff: 0.15 }], ['fence', { cutoff: 0.85, leftCount: 9, rightCount: 9 }]]) {
    const calls = run(Ink, name, extra);
    const pk = calls.filter((c) => c.m === 'poly' && (c.st.subKey === 'boundary' || c.st.subKey === 'gate'));
    for (const c of pk) {
      const q = c.args[0];
      assert.ok(Math.abs(q[0][0] - q[4][0]) < 1e-9 && Math.abs(q[1][0] - q[2][0]) < 1e-9, `${name}: picket sides are vertical (no shear)`);
      assert.ok(Math.abs(q[0][1] - q[1][1]) < 1e-9, `${name}: picket base is level`);
    }
    const spans = pk.filter((c) => c.st.subKey === 'boundary').map((c) => [c.args[0][0][0], c.args[0][1][0]]).sort((u, v) => u[0] - v[0]);
    for (let i = 1; i < spans.length; i++) assert.ok(spans[i][0] > spans[i - 1][1], `${name}: fence pickets do not overlap`);
    const cut = calls.find((c) => c.m === 'line' && c.st.subKey === 'boundary' && c.st.dash);
    assert.ok(cut && Math.abs(cut.args[0] - cut.args[2]) < 1e-9, `${name}: dashed cutoff line is straight up and down`);
    const xh = cut.args[0];
    const hinge = calls.find((c) => c.m === 'rect' && c.st.subKey === 'boundary');
    assert.ok(Math.abs(hinge.args[0] + hinge.args[2] / 2 - xh) < 1e-6, `${name}: cutoff runs through the hinge post`);
    const fenceXs = pk.flatMap((c) => c.args[0].map((q) => q[0]));
    const minF = Math.min(...fenceXs), maxF = Math.max(...fenceXs);
    for (const c of calls.filter((x) => x.m === 'circle' && /^(left|right)$/.test(x.st.subKey))) {
      const [cx, , r] = c.args;
      if (c.st.subKey === 'left') assert.ok(cx + r < minF && cx < xh, `${name}: left token clear of the fence`);
      else assert.ok(cx - r > maxF && cx > xh, `${name}: right token clear of the gate`);
    }
  }
  // Gate: the panel narrows by cos(open * 70 deg); open 0.6 vs 1.0 differ clearly; a dotted swing arc appears.
  const gateW = (o) => { const g = run(Ink, 'fence', { open: o }).filter((c) => c.m === 'line' && c.st.subKey === 'gate'); return g[0].args[2] - g[0].args[0]; };
  const w0 = gateW(0);
  assert.ok(Math.abs(gateW(0.6) / w0 - Math.cos(0.6 * 70 * Math.PI / 180)) < 1e-6 && Math.abs(gateW(1) / w0 - Math.cos(70 * Math.PI / 180)) < 1e-6, 'gate: width x cos(open x 70 deg)');
  assert.ok(gateW(0.6) > gateW(1) * 2, 'gate: open 0.6 vs 1.0 reads clearly');
  const arcOf = (o) => run(Ink, 'fence', { open: o }).find((c) => c.m === 'path' && c.st.subKey === 'gate' && c.st.dash);
  assert.ok(!arcOf(0) && arcOf(0.6) && arcOf(1), 'gate: dotted swing arc only when open');
  assert.ok(arcOf(1).args[0].length > arcOf(0.6).args[0].length - 1, 'gate: arc grows with open');
  // peopleGrid: rest people are outline only (no accent fill), highlighted people are solid crayon.
  for (const dark of [false, true]) {
    const pg = run(Ink, 'peopleGrid', {}, dark);
    const restP = pg.filter((c) => c.st.subKey === 'rest');
    const hiP = pg.filter((c) => c.st.subKey === 'highlighted');
    assert.equal(hiP.length, 8, 'peopleGrid: 4 highlighted (head + body)');
    assert.ok(restP.length === 32 && restP.every((c) => !c.st.fill && !c.st.fc), 'peopleGrid: rest are outline only');
    assert.ok(hiP.every((c) => c.st.fill === 'crayon' && c.st.fc === 'c3'), 'peopleGrid: highlighted are solid crayon c3');
  }
  // tokenCards: >= 12% inner padding per side, active word stays ink, accent on border + bar.
  const tc = run(Ink, 'tokenCards', { items: ['cat', 'dog', 'fox', 'transformer'], weights: [0.5, 0.2, 0.2, 0.1], active: 1 });
  const cards = tc.filter((c) => c.m === 'rect' && /^card:/.test(c.st.subKey));
  for (const lb of tc.filter((c) => c.m === 'label')) {
    const i = Number(lb.st.subKey.split(':')[1]);
    const [x, , w] = cards[i].args;
    const textW = String(lb.args[2]).length * 0.7 * lb.st.size;
    assert.ok(lb.args[0] - textW / 2 >= x + 0.12 * w - 1e-6 && lb.args[0] + textW / 2 <= x + w * 0.88 + 1e-6, `tokenCards: '${lb.args[2]}' keeps 12% padding`);
    assert.ok(lb.st.c === 'ink' && lb.st.duotone === false, 'tokenCards: every word is crisp ink (no Rose double print)');
  }
  assert.ok(cards[1].st.c === 'c3' && cards[1].st.w === 'hero', 'tokenCards: active border carries the accent');
  assert.ok(tc.some((c) => c.st.subKey === 'bar:1' && c.st.fill === 'crayon' && c.st.fc === 'c3'), 'tokenCards: active bar carries the accent');
  // jar: no opaque fill above the liquid (no paper knockout); a highlight stroke and a curved meniscus.
  for (const dark of [false, true]) {
    const jar = run(Ink, 'jar', {}, dark);
    assert.ok(!jar.some((c) => c.st.subKey === 'paper' || (c.st.subKey === 'vessel' && c.st.fill)), 'jar: empty glass stays unfilled');
    const men = jar.find((c) => c.st.subKey === 'meniscus').args[0];
    assert.ok(men[12][1] > men[0][1] + 2, 'jar: meniscus curves (centre lower than the walls)');
    assert.ok(jar.some((c) => c.st.subQuiet && c.st.subKey === 'vessel'), 'jar: highlight stroke');
  }
  // dial: softer rim (bump depth <= 5% of the knob radius); cuvette height in line with the other parts.
  const ring = run(Ink, 'dial', {}).find((c) => c.st.subKey === 'ring').args[0].map((q) => Math.hypot(q[0], q[1]));
  assert.ok((Math.max(...ring) - Math.min(...ring)) / Math.max(...ring) <= 0.05, 'dial: soft rim');
  const cuv = run(Ink, 'cuvette', {}).filter((c) => c.m === 'path' && c.st.subKey === 'vessel').flatMap((c) => c.args[0].map((q) => q[1]));
  assert.ok(Math.max(...cuv) <= 0.42 * 230, 'cuvette: base sits above the label line (height <= 0.84 x size)');
});

test('L1 fixes: explicit empty states, bounded tokenCards, fence post staging, finite geometry for bad input', () => {
  const Ink = loadEngine();
  assert.equal(run(Ink, 'peopleGrid', { total: 0, cols: 0 }).length, 0, 'peopleGrid total 0 draws 0 people');
  assert.equal(run(Ink, 'tokenCards', { items: [] }).length, 0, 'tokenCards items [] draws 0 cards');
  const ej = run(Ink, 'jar', { segments: [] });
  assert.ok(!ej.some((c) => c.st.subKey === 'liquid' || c.st.subKey === 'meniscus' || /^seg:/.test(c.st.subKey || '')), 'jar segments [] is an empty jar');
  // 12 ten-char labels at size 230: bounded by min(size x 3.2, 1600), wrapped onto rows, inside the 1784 px safe width.
  const many = Array.from({ length: 12 }, (_, i) => 'candidate' + String.fromCharCode(65 + i));
  const big = run(Ink, 'tokenCards', { items: many, weights: many.map(() => 0.5) });
  const rects = big.filter((c) => c.m === 'rect' && /^card:/.test(c.st.subKey));
  assert.equal(rects.length, 12, '12 cards drawn');
  const x0 = Math.min(...rects.map((c) => c.args[0])), x1 = Math.max(...rects.map((c) => c.args[0] + c.args[2]));
  assert.ok(x1 - x0 <= Math.min(230 * 3.2, 1600) + 1e-6 && x1 - x0 < 1784, `tokenCards row width ${(x1 - x0).toFixed(0)} px is bounded`);
  assert.ok(new Set(rects.map((c) => Math.round(c.args[1]))).size > 1, 'tokenCards wraps onto more rows');
  assert.ok(big.filter((c) => c.m === 'label').every((c) => c.st.size >= 34), 'tokenCards keeps the 34 px floor when wrapping');
  // Fence: post staging normalised over 0..1 (22 posts all fully drawn at draw 1, none at draw 0).
  const fp = (d) => run(Ink, 'fence', { posts: 22, draw: d }).filter((c) => c.m === 'poly' && c.st.subKey === 'boundary');
  assert.equal(fp(1).length, 22, 'fence: 22 posts');
  assert.ok(fp(1).every((c) => c.st.draw === 1), 'fence: all 22 posts fully drawn at draw 1');
  assert.ok(fp(0).every((c) => c.st.draw === 0), 'fence: none drawn at draw 0');
  // Bad legacy input never emits NaN / Infinity geometry.
  const BAD = {
    photon: [{ lambda: 0 }, { lambda: -5 }, { lambda: NaN }, { lambda: Infinity, len: NaN, amp: 'x' }],
    atom: [{ orbits: [] }, { orbits: [], er: undefined }, { orbits: [NaN, 'a'], level: NaN }, { ea: NaN, r: NaN, nr: NaN }],
    cuvette: [{ level: NaN }, { level: 'abc', n: NaN, wall: NaN }, { w: NaN, h: NaN, wave: NaN }],
    ladder: [{ at: NaN }, { at: 'x', levels: [NaN, 0.5] }, { levels: [{ y: NaN, math: 'E' }], at: 3 }],
    lamp: [{ on: NaN, draw: NaN }],
    wheel: [{ angle: NaN, spokes: NaN }],
    gauge: [{ v: NaN, threshold: NaN }],
    dial: [{ v: NaN, a: NaN }],
    rubberBand: [{ stretch: NaN, tension: NaN, coils: NaN }],
    spring: [{ stretch: NaN, coils: NaN }],
    seesaw: [{ tilt: NaN, leftWeight: NaN }],
    fence: [{ cutoff: NaN, open: NaN, posts: NaN, leftCount: NaN }],
    jar: [{ level: NaN, ticks: NaN }, { segments: [{ frac: NaN }] }],
    tokenCards: [{ items: ['a', null], weights: [NaN], active: NaN }],
    peopleGrid: [{ total: NaN, cols: NaN, highlighted: NaN }],
  };
  const finiteDeep = (v) => (typeof v === 'number' ? Number.isFinite(v) : Array.isArray(v) ? v.every(finiteDeep) : true);
  for (const [n, list] of Object.entries(BAD)) {
    for (const p of list) {
      const st = makeStage(Ink);
      Ink.part(n)(st.S, p, 230);
      for (const c of pens(st.calls)) {
        assert.ok(c.args.every(finiteDeep), `${n} ${JSON.stringify(p)}: finite ${c.m} geometry`);
        for (const k of ['a', 'draw', 'size', 'r']) if (typeof c.st[k] === 'number') assert.ok(Number.isFinite(c.st[k]), `${n}: finite style.${k}`);
      }
    }
  }
});

test('tokenCards keeps sparse item indices and fits narrow cards and wide labels', () => {
  const Ink = loadEngine();
  const sparse = run(Ink, 'tokenCards', { items: ['cat', , 'fox', null], active: 2 });
  assert.deepEqual(sparse.filter((c) => c.m === 'label').map((c) => c.args[2]), ['cat', '', 'fox', '']);
  assert.ok(sparse.some((c) => c.m === 'rect' && c.st.subKey === 'card:2' && c.st.w === 'hero'));

  const wideLabel = 'WWWWWWWW';
  for (const [maxWidth, expected] of [[80, 'W…'], [450, wideLabel]]) {
    const calls = run(Ink, 'tokenCards', { items: [wideLabel], maxWidth });
    const card = calls.find((c) => c.m === 'rect' && c.st.subKey === 'card:0');
    const label = calls.find((c) => c.m === 'label');
    assert.ok(card.args[2] <= maxWidth, `card honors maxWidth=${maxWidth}`);
    assert.equal(label.args[2], expected);
    assert.ok(label.st.size >= 34, 'label honors the engine font floor');
    const width = [...expected].reduce((sum, ch) => sum + (ch === 'W' ? 0.9 : 0.7) * label.st.size, 0);
    assert.ok(width <= 0.76 * card.args[2] + 1e-6, 'wide label fits inside both 12% margins');
  }
});

test('ladder fills missing levels and keeps rider interpolation finite', () => {
  const Ink = loadEngine();
  const calls = run(Ink, 'ladder', { levels: [{ y: 90 }, , null, { y: -90 }], at: 1.5 });
  assert.equal(calls.filter((c) => c.m === 'line').length, 5, 'rail and all four indexed rungs');
  for (const { args } of calls) {
    assert.ok(args.filter((arg) => typeof arg === 'number').every(Number.isFinite));
  }
  const rider = calls.find((c) => c.m === 'circle');
  assert.ok(Math.abs(rider.args[1]) < 1e-9, 'rider is halfway between the two evenly spaced fallback rungs');
  const empty = run(Ink, 'ladder', { levels: [] });
  const fallback = run(Ink, 'ladder', { levels: [0.15, 0.5, 0.85] });
  assert.deepEqual(empty, fallback, 'empty levels use the default ladder');
});

test('lamp falls back to right for non-finite rotations', () => {
  const Ink = loadEngine();
  for (const [dir, expected] of [[Infinity, 0], [-Infinity, 0], [NaN, 0], ['up', -90], [35, 35]]) {
    const { S, calls } = makeStage(Ink);
    Ink.part('lamp')(S, { dir }, 230);
    const transform = calls.find((c) => c.m === 'g' && c.st.rot !== undefined);
    assert.equal(transform.st.rot, expected, `direction ${dir}`);
  }
});

// Real Ink.video fixture: the parts take ctx.spot from Ink.video.register / compileTimeline / evaluateFrame.
function loadVideoEngine() {
  const ctxObj = {
    Ink: {}, Math, Number, String, Array, Object, Boolean, JSON, Set, Map, Promise, Error, RegExp,
    parseFloat, parseInt, isFinite, isNaN,
    console: { log() {}, warn() {}, error() {} },
    requestAnimationFrame: (fn) => { fn(0); return 1; },
    cancelAnimationFrame() {},
  };
  ctxObj.globalThis = ctxObj;
  const ctx = vm.createContext(ctxObj);
  for (const rel of ['engine/tokens.js', 'engine/riso.js', 'engine/ink.js', 'engine/looks.js', 'engine/micro.js', 'engine/fx.js', 'engine/cue.js', 'engine/video-stage.js', 'engine/parts.js']) {
    vm.runInContext(read(rel), ctx, { filename: rel });
  }
  return ctx.Ink;
}
function videoRecorder() {
  const calls = [];
  const rec = (m) => (...args) => {
    const st = [...args].reverse().find((x) => x && typeof x === 'object' && !Array.isArray(x)) || {};
    calls.push({ m, st, args });
    if (m === 'label' || m === 'math' || m === 'text' || m === 'tag' || m === 'plotBox') return { x: 0, y: 0, w: 60, h: 34 };
    return undefined;
  };
  const S = {
    pal: { id: 'rose', dark: false },
    W: 1920, H: 1080,
    tw: (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a))),
    mix: (a, b, t) => a + (b - a) * t,
    g(o, fn) { if (typeof o === 'function') { fn = o; o = {}; } if (fn) fn(S); },
    clip(_b, fn) { if (fn) fn(S); },
    dim(_f, fn) { if (fn) fn(S); },
    focus(cfg) { return cfg; },
    focusGlow() {},
  };
  for (const m of ['rect', 'line', 'arrow', 'wave', 'path', 'poly', 'circle', 'ring', 'dot', 'label', 'tag', 'math', 'pip', 'arc', 'wedge', 'sticker', 'text', 'plotBox']) S[m] = rec(m);
  return { S, calls };
}

test('real Ink.video fixture: ctx.spot lights card, card:1, item:1, active and prefixed keys with one focus group per card', () => {
  const Ink = loadVideoEngine();
  const targets = ['cards:card', 'cards:card:1', 'cards:item:1', 'cards:active', 'meters:left:needle', 'meters:right', 'meters:left:dial'];
  const ep = {
    id: 'v9-parts-spot',
    scenes: [{
      id: 's0',
      initialParts: ['cards', 'meters'],
      beats: targets.map((tg, i) => ({ id: 'b' + i, narration: 'Look here now.', durSec: 4.5, subCues: [{ at: 'start', focus: [tg] }] })),
    }],
  };
  const assets = {
    parts: {
      cards: {
        box: { x: 160, y: 200, w: 900, h: 420 },
        draw(S, _p, ctx) { S.g({ x: 610, y: 410 }, () => Ink.part('tokenCards')(S, { items: ['cat', 'dog', 'fox'], weights: [0.5, 0.3, 0.2], active: 1, spot: ctx.spot }, 300)); },
      },
      meters: {
        box: { x: 1150, y: 200, w: 640, h: 420 },
        draw(S, _p, ctx) {
          S.g({ x: 1310, y: 410 }, () => Ink.part('dial')(S, { v: 0.6, spot: ctx.spot, prefix: 'left' }, 200));
          S.g({ x: 1630, y: 410 }, () => Ink.part('dial')(S, { v: 0.3, spot: ctx.spot, prefix: 'right' }, 200));
        },
      },
    },
    order: ['cards', 'meters'],
  };
  const tl = Ink.video.compileTimeline(ep, null);
  assert.equal(tl.beats.length, targets.length, 'compileTimeline: one beat per focus target');
  const resolved = { anchors: { cards: assets.parts.cards.box, meters: assets.parts.meters.box }, parts: assets.parts, order: assets.order };
  const reg = Ink.video.register(ep, assets, null);
  const at = (i) => Math.min(tl.beats[i].end - 0.05, tl.beats[i].start + 3.4);
  const frameAt = (i) => {
    const fr = Ink.video.evaluateFrame(tl, at(i), resolved, false, {});
    const rec = videoRecorder();
    reg.scene.draw(rec.S, at(i));
    return { fr, calls: rec.calls.filter((c) => c.st.subKey && c.st.subKey !== 'paper') };
  };
  const lit = (c) => Number(c.st.live) > 0.9;
  const cardPieces = (calls, i) => calls.filter((c) => new RegExp(':' + i + '$').test(c.st.subKey) && /^(card|bar|label):/.test(c.st.subKey));
  // 0. bare family 'card': every card outline (and header rule) lights, bars and labels stay dimmed.
  let { fr, calls } = frameAt(0);
  assert.ok(fr.partStates.cards.hasSubFocus, 'evaluateFrame: cards has sub focus');
  assert.ok(fr.partStates.cards.focusWeights.card > 0.9, 'evaluateFrame: weight on bare card');
  const cardsC = calls.filter((c) => /^card:/.test(c.st.subKey));
  assert.ok(cardsC.length === 6 && cardsC.every(lit), "bare 'card' lights all three cards");
  assert.ok(calls.filter((c) => /^(bar|label):/.test(c.st.subKey)).every((c) => !lit(c) && c.st._spotDimmed === true), "bare 'card' leaves bars + labels dimmed");
  // 1. indexed 'card:1': only card 1's outline + header.
  ({ calls } = frameAt(1));
  assert.ok(calls.filter((c) => c.st.subKey === 'card:1').every(lit) && calls.filter(lit).every((c) => c.st.subKey === 'card:1'), "'card:1' lights card 1 only");
  // 2 + 3. 'item:1' and 'active' (card 1 is active): outline, header, bar and label of card 1, ONE focus group.
  for (const i of [2, 3]) {
    ({ calls } = frameAt(i));
    const one = cardPieces(calls, 1);
    assert.ok(one.length >= 5 && one.every(lit), `${targets[i]}: every piece of card 1 lit`);
    assert.ok(calls.filter(lit).every((c) => /:1$/.test(c.st.subKey)), `${targets[i]}: nothing else lit`);
    assert.deepEqual([...new Set(one.map((c) => c.st._focusGroup))], ['cards:item:1'], `${targets[i]}: card 1 is one focus group`);
    assert.equal(new Set(one.map((c) => c.st._focusRank)).size, 1, `${targets[i]}: card 1 has one focus rank`);
  }
  // 4. prefixed sub-piece: left dial needle only.
  ({ calls } = frameAt(4));
  const needles = calls.filter((c) => c.st.subKey === 'needle');
  assert.equal(needles.length, 2);
  assert.ok(needles.filter(lit).length === 1 && calls.filter(lit).length === 1, "'left:needle' lights the left needle only");
  assert.equal(calls.find(lit).st._focusGroup, 'meters:left:needle', 'prefixed focus group');
  // 5. bare prefix: the whole right dial lights, the left dial stays dimmed.
  ({ calls } = frameAt(5));
  const litKeys = calls.filter(lit).map((c) => c.st.subKey);
  assert.ok(['ring', 'face', 'ticks', 'arc', 'needle', 'hub'].every((k) => litKeys.includes(k)), "bare prefix 'right' lights the whole right dial");
  const meterCalls = calls.filter((c) => String(c.st._focusGroup).startsWith('meters:'));
  assert.ok(meterCalls.filter(lit).length === meterCalls.length / 2 && meterCalls.filter(lit).every((c) => c.st._focusGroup.startsWith('meters:right:')), 'only the right dial is lit');
  // 6. a key the part never draws lights nothing (and does not crash).
  ({ calls } = frameAt(6));
  assert.equal(calls.filter(lit).length, 0, 'unknown sub key lights nothing');
});

test('real Ink.video fixture: an asset sharing its prefix supports both focus forms and isolates sibling dials', () => {
  const Ink = loadVideoEngine();
  const targets = ['meters:needle', 'meters:meters:needle', 'meters:right:needle'];
  const ep = {
    id: 'v9-parts-prefix',
    scenes: [{
      id: 's0',
      initialParts: ['meters'],
      beats: targets.map((target, i) => ({
        id: 'b' + i, narration: 'Look at the needle.', durSec: 4.5,
        subCues: [{ at: 'start', focus: [target] }],
      })),
    }],
  };
  const assets = {
    parts: {
      meters: {
        box: { x: 450, y: 300, w: 1020, h: 420 },
        draw(S, _p, ctx) {
          for (const [i, prefix] of ['meters', 'left', 'right'].entries()) {
            S.g({ x: 610 + 350 * i, y: 510 }, () => Ink.part('dial')(S, { v: 0.6, prefix, spot: ctx.spot }, 200));
          }
        },
      },
    },
    order: ['meters'],
  };
  const tl = Ink.video.compileTimeline(ep, null);
  const reg = Ink.video.register(ep, assets, null);
  for (const [i, target] of targets.entries()) {
    const rec = videoRecorder();
    reg.scene.draw(rec.S, tl.beats[i].start + 3.4);
    assert.equal(rec.calls.filter((c) => c.st.subKey === 'needle').length, 3, 'all three needles are drawn');
    const lit = rec.calls.filter((c) => c.st.subKey && c.st.live > 0.9);
    const expected = i === 2 ? 'meters:right:needle' : 'meters:needle';
    assert.deepEqual(lit.map((c) => c.st._focusGroup), [expected], `only the targeted needle lights for ${target}`);
  }
});

test('Chromium contact sheet: all parts render in Rose and Night, 0 page errors, focus lights through S.part', async () => {
  const memLine = fs.readFileSync('/proc/meminfo', 'utf8').match(/^MemAvailable:\s*(\d+)\s*kB/m);
  const availMb = memLine ? Number(memLine[1]) / 1024 : 0;
  assert.ok(availMb >= 2048, `MemAvailable must be >= 2048 MB for Chrome renders, got ${availMb.toFixed(0)} MB`);
  fs.mkdirSync(SHEET_DIR, { recursive: true });
  const u = (rel) => pathToFileURL(path.join(ROOT, rel)).href;
  // Focus proof keys: the sub-piece each cell spotlights in mode=focus (the parts-focus-<pal>.png sheet).
  const SHOW = { dial: 'needle', gauge: 'needle', jar: 'liquid', rubberBand: 'band', spring: 'band', seesaw: 'left', balance: 'right', fence: 'gate', gate: 'gate', tokenCards: 'item:1', peopleGrid: 'highlighted' };
  const cells = ALL.map((n) => [n, PARAMS[n], SHOW[n] || FOCUS_KEYS[n][FOCUS_KEYS[n].length > 2 ? 2 : 0]]);
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<link rel="stylesheet" href="${u('engine/vendor/fonts.css')}">
<link rel="stylesheet" href="${u('engine/vendor/katex/katex.min.css')}">
<link rel="stylesheet" href="${u('engine/type.css')}">
<style>html,body,#stage-root{margin:0;padding:0;width:1920px;height:1080px;overflow:hidden;}</style>
<script src="${u('engine/vendor/katex/katex.min.js')}"></script>
${['engine/tokens.js', 'engine/riso.js', 'engine/ink.js', 'engine/looks.js', 'engine/micro.js', 'engine/fx.js', 'engine/cue.js', 'engine/parts.js', 'stickers/stickers.js'].map((f) => `<script src="${u(f)}"></script>`).join('\n')}
</head><body><div id="stage-root"></div><script>
(function () {
  var q = new URLSearchParams(location.search);
  var PAL = q.get('pal') || 'rose', MODE = q.get('mode') || 'rest', DIM = q.get('dim');
  var CELLS = ${JSON.stringify(cells)};
  Ink.scene({ id: 'v9-parts-sheet', dur: 2, draw: function (S) {
    if (MODE === 'probe') {
      var pp = { v: 0.6, c: 'c4', focus: 'needle' };
      if (DIM) pp.dim = Number(DIM);
      S.part('dial', 960, 540, 420, pp);
      return;
    }
    var cols = 6, cw = (1920 - 160) / cols, rh = (1080 - 140) / 3;
    CELLS.forEach(function (c, i) {
      var x = 80 + (i % cols + 0.5) * cw, y = 70 + (Math.floor(i / cols) + 0.5) * rh - 18;
      var p = Object.assign({}, c[1]);
      if (MODE === 'focus') p.focus = c[2];
      if (MODE === 'live') p.live = 1;
      S.part(c[0], x, y, c[0] === 'tokenCards' ? 280 : 230, p);
      S.label(x, y + rh / 2 - 22, c[0], { size: 34, c: 'mute', preserveCase: true });
    });
  } });
  Ink.mount(document.getElementById('stage-root'), { scene: 'v9-parts-sheet', look: 'plate', pal: PAL, ui: false, t: 1 });
})();
</script></body></html>`;
  const htmlPath = path.join(SHEET_DIR, 'parts-sheet.html');
  fs.writeFileSync(htmlPath, html, 'utf8');
  const roseDim = loadEngine().riso.ROSE_FOCUS.dim;
  assert.equal(roseDim, 0.35, 'locked B-1 ROSE_FOCUS.dim is 0.35');
  await withBrowser(async (browser) => {
    for (const pal of ['rose', 'night']) {
      const lit = {};
      for (const mode of ['rest', 'focus', 'live']) {
        const url = pathToFileURL(htmlPath);
        url.searchParams.set('pal', pal);
        url.searchParams.set('mode', mode);
        const page = await browser.page(url.toString());
        try {
          await page.seek(1);
          const pr = await page.probe(1);
          assert.equal(page.errors.length, 0, `${pal}/${mode}: page errors ${page.errors.join('; ')}`);
          assert.ok(pr.paintedItems.length > 250, `${pal}/${mode}: painted ${pr.paintedItems.length}`);
          assert.equal(pr.regViolations.length, 0, `${pal}/${mode}: reg violations ${JSON.stringify(pr.regViolations).slice(0, 200)}`);
          assert.equal((pr.strikes || []).length, 0, `${pal}/${mode}: zero strikes`);
          lit[mode] = pr.paintedItems.filter((it) => it.live > 0.5).length;
          if (mode === 'rest' || mode === 'focus') {
            const png = await page.png();
            assert.ok(png.length > 100000, `${pal}/${mode}: sheet PNG has content (${png.length} B)`);
            fs.writeFileSync(path.join(SHEET_DIR, mode === 'rest' ? `parts-sheet-${pal}.png` : `parts-focus-${pal}.png`), png);
          }
        } finally {
          await page.close();
        }
      }
      assert.equal(lit.rest, 0, `${pal}: resting sheet has 0 lit items`);
      assert.ok(lit.focus > 18 && lit.focus < lit.live, `${pal}: local focus lights some pieces (${lit.focus}) but fewer than live (${lit.live})`);
      assert.ok(lit.live > 250, `${pal}: whole-part live lights the parts (${lit.live})`);
      // Single dim on a real render: local focus 'needle' -> unfocused dial pieces at the theme dim
      // (0.35 Rose / 0.42 Night), never the old double dim (0.25 x 0.35 = 0.0875); explicit dim 0.5 -> 0.5.
      const themeDim = pal === 'rose' ? roseDim : 0.42;
      for (const [dimQ, want] of [[null, themeDim], ['0.5', 0.5]]) {
        const url = pathToFileURL(htmlPath);
        url.searchParams.set('pal', pal);
        url.searchParams.set('mode', 'probe');
        if (dimQ) url.searchParams.set('dim', dimQ);
        const page = await browser.page(url.toString());
        try {
          await page.seek(1);
          const pr = await page.probe(1);
          assert.equal(page.errors.length, 0, `${pal}/probe: page errors ${page.errors.join('; ')}`);
          const on = pr.paintedItems.filter((it) => it.live > 0.5);
          const off = pr.paintedItems.filter((it) => !(it.live > 0.05));
          assert.ok(on.length >= 1 && off.length >= 5, `${pal}/probe dim=${dimQ}: ${on.length} lit, ${off.length} unlit`);
          for (const it of off) {
            assert.ok(Math.abs(it.effA - want) < 0.03, `${pal}/probe dim=${dimQ}: unfocused ${it.kind} opacity ${it.effA} ~ ${want} (never 0.05)`);
          }
          assert.ok(on.every((it) => it.effA > 0.95), `${pal}/probe: focused needle at full opacity`);
        } finally {
          await page.close();
        }
      }
    }
  }, { maxBrowsers: 3 });
  for (const pal of ['rose', 'night']) {
    for (const f of [`parts-sheet-${pal}.png`, `parts-focus-${pal}.png`]) assert.ok(fs.existsSync(path.join(SHEET_DIR, f)), f);
  }
});
