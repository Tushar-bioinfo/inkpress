// W4-A Stage 2 Node smoke: the 3 bio flagships through the exact mock recorder of test/v2-visual-engine.test.mjs
// (s/m/l x rose/night x mute, seed + transform invariance, numeric invariants, source guards).
// Run from the repo root: node gemini-v1/v5-redesign/reviews/w4-a/stage2-smoke.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const testSrc = fs.readFileSync(path.join(ROOT, 'test/v2-visual-engine.test.mjs'), 'utf8');
const recSrc = testSrc.slice(testSrc.indexOf('const VALID_TOKENS'), testSrc.indexOf('const FLAGSHIPS')) +
  testSrc.slice(testSrc.indexOf('function makeRecorder'), testSrc.indexOf('function loadV2Engine'));
const makeRecorder = new Function('assert', recSrc + '\nreturn makeRecorder;')(assert);
const HEX_RE = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\s*\(/;
const { loadKit } = await import(path.join(ROOT, 'cli/kit.mjs'));
const { Ink, vmCtx } = loadKit({ includeLooks: true, includeParts: false });
const BIO = [['tissueSpecimen', 'tissue-specimen'], ['phasePortrait', 'phase-portrait'], ['toggleSwitch', 'toggle-switch']];
for (const rel of ['engine/ink.js', 'engine/parts.js', 'engine/micro.js', 'engine/cue.js', 'engine/comp.js', ...BIO.map((b) => `engine/comps/bio/${b[1]}.js`)]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), vmCtx, { filename: rel });
}
const out = { checks: 0, notes: [] };
const ok = (c, msg) => { assert.ok(c, msg); out.checks++; };
for (const [, f] of BIO) {
  const src = fs.readFileSync(path.join(ROOT, `engine/comps/bio/${f}.js`), 'utf8');
  ok(!HEX_RE.test(src), `${f}.js raw colour`); ok(!/\bMath\.random\b/.test(src), `${f}.js Math.random`);
  const n = fs.readFileSync(path.join(ROOT, `engine/comps/bio/${f}.card.md`), 'utf8').trimEnd().split('\n').length;
  ok(n <= 15, `${f}.card.md has ${n} lines`);
}
const boxes = { s: { x: 40, y: 40, w: 180, h: 180 }, m: { x: 100, y: 100, w: 460, h: 420 }, l: { x: 200, y: 120, w: 920, h: 740 } };
const states = { tissueSpecimen: [undefined, 'histo', 'tight', { stain: 'dab' }, { stain: 'fluo' }, { unit: 'mm', labels: { tcell: 'CD8' } }],
  phasePortrait: [undefined, 'rest', 'spiking', 'toggle', { labels: { x: 'V_m', y: 'n' } }],
  toggleSwitch: [undefined, 'hysteresisHigh', 'resetLow', { genes: ['cI', 'cro'], inducerLabel: 'aTc' }] };
for (const [id] of BIO) {
  for (const state of states[id]) for (const lod of ['s', 'm', 'l']) for (const dark of [false, true]) {
    const tag = `${id}/${JSON.stringify(state)}/${lod}/${dark ? 'night' : 'rose'}`;
    const rec = makeRecorder({ dark, seed: 1 });
    Ink.micro.beginFrame(rec.S);
    const res = Ink.comp.render(rec.S, id, boxes[lod], { size: lod, state, instanceId: 't' });
    ok(rec.issues.length === 0, `${tag} issues ${JSON.stringify(rec.issues)}`);
    ok(Ink.micro.checkOverlaps(rec.S).length === 0, `${tag} overlaps`);
    ok(rec.shapes.length > 0, `${tag} shapes`);
    if (lod === 's') ok(rec.textCalls.length === 0, `${tag} s text ${rec.textCalls.map((t) => t.str || t.latex)}`);
    if (lod === 'm' && id !== 'tissueSpecimen') ok(rec.textCalls.length <= 3, `${tag} m texts ${rec.textCalls.length}: ${rec.textCalls.map((t) => t.str || t.latex)}`);
    ok(Object.keys(res.parts).length >= 2, `${tag} parts`);
    const rm = makeRecorder({ dark, seed: 1 });
    Ink.micro.beginFrame(rm.S);
    Ink.comp.render(rm.S, id, boxes[lod], { size: lod, state, mute: true });
    ok(rm.textCalls.length === 0 && rm.shapes.length > 0, `${tag} mute text ${rm.textCalls.length}`);
  }
  const r1 = Ink.comp.render(makeRecorder({ seed: 1 }).S, id, boxes.l, { size: 'l', seed: 1 });
  const r2 = Ink.comp.render(makeRecorder({ seed: 2 }).S, id, boxes.l, { size: 'l', seed: 2 });
  assert.deepEqual(Object.keys(r1.parts).sort(), Object.keys(r2.parts).sort(), `${id} parts keys seed-variant`); out.checks++;
  const tx = Ink.comp.render(makeRecorder().S, id, boxes.m, { size: 'm', transform: { x: 100, y: 50, scale: 1 }, instanceId: 's1' });
  const base = Ink.comp.render(makeRecorder().S, id, boxes.m, { size: 'm', instanceId: 's1' });
  const k = Object.keys(base.parts)[0];
  ok(Math.abs(tx.parts[k].cx - base.parts[k].cx - 100) < 1e-6, `${id} transform`);
}
const ch48 = Ink.comp.tissueChannels({ gridSize: 48, seed: 7 });
ok(ch48.hGrid.length === 48 && ch48.eGrid.length === 48 && ch48.hGrid[0].length === 48, 'raster 48x48');
const crop = Ink.comp.findNucleusCrop(ch48, 12);
ok(crop.crop.length === 12 && crop.crop[0].length === 12, 'crop 12x12');
ok(ch48.hGrid[24][24] < Math.max(...ch48.hGrid.flat()) * 0.25, 'lumen centre H');
const nT = ['s', 'm', 'l'].map((l) => Ink.comp.render(makeRecorder().S, 'tissueSpecimen', boxes[l], { size: l, state: { radiusUm: 105, seed: 7 } }).readouts.nT);
ok(nT[0] === 31 && nT[1] === 31 && nT[2] === 31, `nT LOD ${nT}`);
const tis = Ink.comp.render(makeRecorder().S, 'tissueSpecimen', boxes.l, {});
ok(tis.readouts.spots.lumen.region === 'lumen' && tis.readouts.spots.cyto.region === 'epithelium' && tis.readouts.spots.nucleus.region === 'nucleus', 'spots regions');
const tf = Ink.comp.tissueFrame(boxes.m, { lod: 'm' });
const tm = Ink.comp.render(makeRecorder().S, 'tissueSpecimen', boxes.m, { size: 'm', state: 'histo' });
ok(Math.abs(tf.tBox.x - tm.parts.specimen.x) < 1e-6 && Math.abs(tf.patch.w - tm.parts.patch.w) < 1e-6, 'tissueFrame matches draw');
const togUp = Ink.comp.render(makeRecorder().S, 'toggleSwitch', boxes.l, { state: { u: 1.0, dir: 'up' } });
const togDn = Ink.comp.render(makeRecorder().S, 'toggleSwitch', boxes.l, { state: { u: 1.0, dir: 'down' } });
ok(togUp.readouts.branch === 'low' && togDn.readouts.branch === 'high', 'hysteresis branches');
ok(togDn.readouts.tetR > togUp.readouts.tetR + 1.5 && togUp.readouts.highMaxU >= 2.15, 'hysteresis levels');
const phR = Ink.comp.render(makeRecorder().S, 'phasePortrait', boxes.l, { state: 'rest' });
const phS = Ink.comp.render(makeRecorder({ dark: true }).S, 'phasePortrait', boxes.l, { state: 'spiking' });
ok(phR.readouts.fixedPoint.kind === 'stable' && Math.abs(phR.readouts.fixedPoint.v + 1.124) < 0.02, 'fhn rest');
ok(phS.readouts.fixedPoint.kind === 'unstable' && Math.abs(phS.readouts.fixedPoint.v + 0.746) < 0.02, 'fhn spiking');
const phT = Ink.comp.render(makeRecorder().S, 'phasePortrait', boxes.m, { state: 'toggle' });
ok(phT.readouts.mode === 'toggle' && phT.readouts.equilibria.length === 3, 'toggle mode equilibria');
out.nT = nT; out.fhn = { rest: phR.readouts.fixedPoint.v, spiking: phS.readouts.fixedPoint.v };
out.toggle = { up: togUp.readouts.branch, down: togDn.readouts.branch, highMaxU: togUp.readouts.highMaxU };
console.log(JSON.stringify(out));
