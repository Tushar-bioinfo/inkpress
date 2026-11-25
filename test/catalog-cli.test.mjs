#!/usr/bin/env node
import assert from 'node:assert/strict';
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin', 'ink');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-catalog-cli-'));

function runInk(args, extraEnv = {}) {
  return cp.spawnSync(BIN, args, {
    cwd: ROOT,
    encoding: 'utf8',
    env: {
      ...process.env,
      INKPRESS_STATE_DIR: path.join(TMP, 'state'),
      INKPRESS_PROFILE: path.join(TMP, 'profile.json'),
      INKPRESS_LIBRARY: path.join(TMP, 'library'),
      INKPRESS_SERIES_DIR: path.join(TMP, 'series'),
      ...extraEnv,
    },
  });
}

test.after(() => {
  fs.rmSync(TMP, { recursive: true, force: true });
});

test('main.mjs flags: --close, multi --block, --compact, --json, --strict-v8', () => {
  const addRes = runInk([
    'lesson', 'series', 'add', 'demo-series',
    '--part', '1',
    '--question', 'How does softmax work?',
    '--path', 'lessons/softmax.js',
    '--block', 'exp=lift',
    '--block', 'norm=divide',
  ]);
  assert.equal(addRes.status, 0, addRes.stdout + addRes.stderr);

  const showJson = runInk(['lesson', 'series', 'show', 'demo-series', '--compact']);
  assert.equal(showJson.status, 0, showJson.stdout);
  const parsedSeries = JSON.parse(showJson.stdout.trim());
  assert.equal(Object.keys(parsedSeries.blocks).length, 2);
  assert.equal(parsedSeries.blocks.exp.beat, 'lift');
  assert.equal(parsedSeries.blocks.norm.beat, 'divide');

  const loopAdd = runInk(['lesson', 'series', 'loop', 'demo-series', 'How do gradients flow?']);
  assert.equal(loopAdd.status, 0);
  const loopClose = runInk(['lesson', 'series', 'loop', 'demo-series', 'How do gradients flow?', '--close']);
  assert.equal(loopClose.status, 0, loopClose.stdout + loopClose.stderr);
  const afterClose = JSON.parse(runInk(['lesson', 'series', 'show', 'demo-series', '--json']).stdout);
  assert.deepEqual(afterClose.openLoops, []);
});

test('meta.mjs: ink check & ink keep on tours, ink tokens fast/compact, ink parts --all', () => {
  const okTour = runInk(['check', 'dogma-tour']);
  assert.equal(okTour.status, 0, okTour.stdout);
  assert.equal(okTour.stdout.trim(), 'OK dogma-tour');

  const badTourPath = path.join(TMP, 'bad-tour.json');
  fs.writeFileSync(badTourPath, JSON.stringify({
    id: 'bad-tour',
    tour: { overview: 'autoencoder', stops: [{ at: 'nonexistent', fig: 'latent-code' }] },
  }));
  const badTour = runInk(['check', badTourPath]);
  assert.equal(badTour.status, 1);
  assert.match(badTour.stdout, /^FAIL bad-tour \|/);

  const keptTour = runInk(['keep', 'dogma-tour', '--tags', 'bio,tour']);
  assert.equal(keptTour.status, 0, keptTour.stdout + keptTour.stderr);
  assert.match(keptTour.stdout.trim(), /^KEPT dogma-tour /);
  const keptPath = keptTour.stdout.trim().split(' ').slice(2).join(' ');
  const keptJson = JSON.parse(fs.readFileSync(keptPath, 'utf8'));
  assert.equal(keptJson.op, 'sequence');
  assert.ok(keptJson.tags.includes('bio') && keptJson.tags.includes('tour'));

  const tokFull = runInk(['tokens']);
  assert.equal(tokFull.status, 0);
  const tokObj = JSON.parse(tokFull.stdout);
  assert.equal(tokObj.palettes.rose.paper, '#F4ECDD');
  assert.ok(tokObj.fonts && tokObj.fonts.plate && tokObj.fonts.poster, 'tokens must keep look fonts');

  const tokCompact = runInk(['tokens', '--compact']);
  assert.equal(tokCompact.status, 0);
  assert.equal(tokCompact.stdout.trim().split('\n').length, 1);
  assert.deepEqual(JSON.parse(tokCompact.stdout), tokObj);

  const tokCss = runInk(['tokens', '--as', 'css']);
  assert.equal(tokCss.status, 0);
  assert.match(tokCss.stdout, /--ink-paper: #F4ECDD/);

  const partsDefault = runInk(['parts']);
  assert.equal(partsDefault.status, 0);
  assert.ok(partsDefault.stdout.includes('part dial'));
  assert.ok(!partsDefault.stdout.includes('detail attention'));

  const partsAll = runInk(['parts', '--all']);
  assert.equal(partsAll.status, 0);
  assert.ok(partsAll.stdout.includes('tile helix'));
  assert.ok(partsAll.stdout.includes('detail attention'));
});

test('pick.mjs: regex order, domain scoring, word boundaries, format neutrality, --compact', () => {
  const tfAtt = JSON.parse(runInk(['pick', '--q', 'transformer attention', '--compact']).stdout);
  assert.equal(tfAtt.rung, 1);
  assert.equal(tfAtt.use.id, 'next-word');
  assert.equal(tfAtt.format, null);

  const tfEnc = JSON.parse(runInk(['pick', '--q', 'transformer encoder', '--compact']).stdout);
  assert.notEqual(tfEnc.use.form, 'vectors');
  assert.notEqual(tfEnc.use.variant, 'transform');

  const matMul = JSON.parse(runInk(['pick', '--q', 'matrix multiplication', '--compact']).stdout);
  assert.equal(matMul.rung, 1);
  assert.equal(matMul.use.id, 'matrix-vector');

  const smpMean = JSON.parse(runInk(['pick', '--q', 'sample mean', '--compact']).stdout);
  assert.equal(smpMean.rung, 1);
  assert.equal(smpMean.use.id, 'mean-by-hand');

  const claw = JSON.parse(runInk(['pick', '--q', 'claw', '--compact']).stdout);
  assert.notEqual(claw.use.id, 'law');

  const shear = runInk([
    'pick', '--op', 'transform', '--in', 'matrix', '--format', 'slide',
    '--q', 'matrix [[1, 1], [0, 1]] plane shear animate',
  ]);
  assert.equal(shear.status, 0);
  assert.match(shear.stdout, /USE: recipe shear-area/);

  const neutral = JSON.parse(runInk(['pick', '--op', 'sequence', '--in', 'steps', '--compact']).stdout);
  assert.equal(neutral.format, null);
  assert.ok(Array.isArray(neutral.use.comps));
});

test('cards.mjs & cards/: tour, index, synced slot, concise flow/blocks', () => {
  const tourCard = runInk(['card', 'tour']);
  assert.equal(tourCard.status, 0);
  assert.ok(tourCard.stdout.trim().split('\n').length <= 25);

  const indexCard = runInk(['card', 'index']);
  assert.equal(indexCard.status, 0);
  assert.ok(indexCard.stdout.trim().split('\n').length <= 40);
  assert.match(indexCard.stdout, /details \(23\):/);

  const flowCard = runInk(['card', 'flow']);
  assert.equal(flowCard.status, 0);
  const flowLines = flowCard.stdout.trim().split('\n');
  assert.ok(flowLines.includes('tiles:'));
  assert.ok(flowLines.findIndex((l) => l.startsWith('- table:')) < flowLines.findIndex((l) => l.startsWith('- helix:')));

  const blocksCard = runInk(['card', 'blocks']);
  assert.equal(blocksCard.status, 0);
  assert.ok(!blocksCard.stdout.includes('\n- table:'));
  assert.match(blocksCard.stdout, /cards\/index\.md/);

  const slotCard = runInk(['card', 'slot']);
  assert.equal(slotCard.status, 0);
  assert.ok(slotCard.stdout.trim().split('\n').length <= 40);
  for (const tok of ['Ink.detail', 'Ink.spot', 'S.g({ reg: true', 'state.reveal', 'cat1..cat4', 'true:he']) {
    assert.ok(slotCard.stdout.includes(tok), `slot card missing ${tok}`);
  }

  const outCards = path.join(TMP, 'cards-out');
  const writeRes = runInk(['cards', '--write', '--out', outCards]);
  assert.equal(writeRes.status, 0, writeRes.stdout);
  const files = fs.readdirSync(outCards);
  assert.ok(files.includes('tour.md') && files.includes('index.md') && files.includes('slot.md'));
  for (const f of files) {
    const lines = fs.readFileSync(path.join(outCards, f), 'utf8').trimEnd().split('\n').length;
    assert.ok(lines <= 40, `${f} has ${lines} lines > 40`);
  }
});

test('V5 comps in catalog & cards: 10 flagships incl. attentionScores + attentionMap, inspect with .card.md, index lists comps', () => {
  const FLAGSHIPS = ['attentionGeometry', 'attentionMap', 'attentionScores', 'basisWarp', 'bayesPopulation', 'convWindow',
    'phasePortrait', 'rocLinked', 'tissueSpecimen', 'toggleSwitch'];
  const list = runInk(['catalog', '--list', 'comps', '--compact']);
  assert.equal(list.status, 0, list.stdout + list.stderr);
  const listed = JSON.parse(list.stdout);
  assert.equal(listed.ok, true);
  assert.equal(listed.count, 10);
  assert.deepEqual(listed.items.map((c) => c.id).sort(), FLAGSHIPS);

  for (const id of ['attentionScores', 'attentionMap']) {
    const res = runInk(['catalog', '--inspect', `comp:${id}`, '--compact']);
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const info = JSON.parse(res.stdout);
    assert.equal(info.ok, true);
    assert.equal(info.kind, 'comp');
    assert.equal(info.id, id);
    assert.ok(Array.isArray(info.parts) && info.parts.length > 0, `${id} lists parts`);
    assert.match(info.cardPath, new RegExp(`engine/comps/dl/attention-${id === 'attentionMap' ? 'map' : 'scores'}\\.card\\.md$`));
    assert.match(info.card, new RegExp(`^# ${id} \\(\`dl\`\\)`));
  }

  const outCards = path.join(TMP, 'cards-v5');
  const writeRes = runInk(['cards', '--write', '--out', outCards]);
  assert.equal(writeRes.status, 0, writeRes.stdout);
  const index = fs.readFileSync(path.join(outCards, 'index.md'), 'utf8').trimEnd();
  assert.ok(index.split('\n').length <= 40, 'index.md <= 40 lines');
  assert.match(index, /details \(23\):/);
  assert.match(index, /--list <[^>]*\|comps\|cues\|all>/);
  const compsLine = index.split('\n').find((l) => l.startsWith('comps (10): '));
  assert.ok(compsLine, 'index.md lists comps (10):');
  for (const id of FLAGSHIPS) assert.ok(compsLine.includes(id), `comps line missing ${id}`);
  const slot = fs.readFileSync(path.join(outCards, 'slot.md'), 'utf8').trimEnd();
  assert.ok(slot.split('\n').length <= 40);
  for (const tok of ['Ink.detail', 'Ink.spot', 'S.g({ reg: true', 'state.reveal', 'cat1..cat4', 'true:he', 'S.focus(', 'Ink.micro.', 'Ink.comp.render']) {
    assert.ok(slot.includes(tok), `generated slot card missing ${tok}`);
  }
});

test('init.mjs --slot: scaffolds verified .json + .slot.js across patterns', () => {
  for (const pat of ['one-driver', 'break-it', 'build-up']) {
    const outJson = path.join(TMP, `slot-${pat}`, `demo-${pat}.json`);
    const res = runInk(['init', '--slot', '--name', `demo-${pat}`, '--pattern', pat, '--out', outJson, '--compact']);
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const slotJsPath = path.join(TMP, `slot-${pat}`, `demo-${pat}.slot.js`);
    assert.ok(fs.existsSync(outJson) && fs.existsSync(slotJsPath));
    const slotSrc = fs.readFileSync(slotJsPath, 'utf8');
    assert.ok(slotSrc.includes('box.x') && slotSrc.includes('S.val(') && slotSrc.includes('S.rnd('));
    assert.ok(slotSrc.includes('state.reveal') && slotSrc.includes('34'));
    assert.ok(!/Math\.random/.test(slotSrc));
    assert.equal(runInk(['check', outJson]).status, 0);
    assert.equal(runInk(['catalog', '--budget-check', outJson, '--compact']).status, 0);
  }
});

test('lesson-lint.mjs: default WARN vs --strict-v8 FAIL, cosine compat, v8 spine hints', () => {
  const cos = runInk(['lesson', 'lint', 'examples/lessons/cosine.js']);
  assert.equal(cos.status, 0, cos.stdout);
  assert.match(cos.stdout, /^OK cosine/m);

  const mixedV2 = path.join(TMP, 'mixed-v2.json');
  fs.writeFileSync(mixedV2, JSON.stringify({
    id: 'mixed-v2',
    data: { M: [[1, 2, 3, 4, 5], [6, 7, 8, 9, 10]], v: [[1], [2], [3], [4], [5], [6], [7]] },
    objects: {
      M: { kind: 'tensor', of: 'M', sym: 'M', role: 'matrix', c: 'c4', rows: 'r_#', rowRole: 'row' },
    },
    beats: [
      { name: 'intro', shot: ['hero', 'M'], do: [['dotUnroll', 0]], q: 'Why?', say: 'Check v2 warnings.' },
    ],
  }));

  const warnRes = runInk(['lesson', 'lint', mixedV2]);
  assert.equal(warnRes.status, 0, warnRes.stdout);
  assert.match(warnRes.stdout, /WARN objects\.M\.rows/);
  assert.match(warnRes.stdout, /WARN data\.M/);
  assert.match(warnRes.stdout, /WARN data\.v/);
  assert.match(warnRes.stdout, /WARN beats\[0\]\.do\[0\]/);

  const strictRes = runInk(['lesson', 'lint', mixedV2, '--strict-v8']);
  assert.equal(strictRes.status, 1, strictRes.stdout);
  assert.match(strictRes.stdout, /FAIL objects\.M\.rows/);
  assert.match(strictRes.stdout, /FAIL data\.M/);

  const minPath = path.join(TMP, 'min-spine.json');
  fs.writeFileSync(minPath, JSON.stringify({
    id: 'min-spine',
    data: { x: [[0.5]] },
    objects: { x: { kind: 'tensor', of: 'x', sym: 'x', role: 'val', c: 'c1' } },
    beats: [{ name: 'only', shot: ['hero', 'x'], say: 'One beat.' }],
  }));
  const spineRes = runInk(['lesson', 'lint', minPath]);
  assert.match(spineRes.stdout, /shot: "wide"/);
  assert.match(spineRes.stdout, /\["calc", outId\]/);
  assert.ok(!spineRes.stdout.includes('dotUnroll') && !spineRes.stdout.includes('zoomIn'));
});

test('catalog.mjs: zero gemini-v1 refs, all 5 modes, scaffold --ops pick,mul,map, exit codes 0/1/2', () => {
  const catSrc = fs.readFileSync(path.join(ROOT, 'cli', 'catalog.mjs'), 'utf8');
  assert.ok(!catSrc.includes('gemini-v1'), 'cli/catalog.mjs must not reference gemini-v1');

  const intentTf = JSON.parse(runInk(['catalog', '--intent', 'transformer attention', '--compact']).stdout);
  assert.equal(intentTf.ok, true);
  assert.equal(intentTf.top.id, 'next-word');

  const intentMat = JSON.parse(runInk(['catalog', '--intent', 'matrix multiplication', '--compact']).stdout);
  assert.equal(intentMat.top.id, 'matrix-vector');

  const intentMean = JSON.parse(runInk(['catalog', '--intent', 'sample mean', '--compact']).stdout);
  assert.equal(intentMean.top.id, 'mean-by-hand');

  const intentOpt = JSON.parse(runInk(['catalog', '--intent', 'how does optical density absorption work', '--compact']).stdout);
  assert.equal(intentOpt.ok, true);
  assert.equal(intentOpt.intent.surface, 'film');
  assert.equal(intentOpt.intent.op, 'sequence');

  for (const cat of ['parts', 'tiles', 'cuts', 'fx', 'forms', 'patterns', 'lessons', 'details', 'all']) {
    const r = runInk(['catalog', '--list', cat, '--compact']);
    assert.equal(r.status, 0, `--list ${cat}: ${r.stdout}`);
    const obj = JSON.parse(r.stdout);
    assert.equal(obj.ok, true);
    assert.equal(obj.category, cat);
  }

  for (const tgt of ['matrix/multiply', 'blocks', 'build-up', 'slot', 'tour', 'tile:helix', 'detail:attention', 'part:dial', 'cut:stage', 'op:matvec', 'lesson:softmax']) {
    const r = runInk(['catalog', '--inspect', tgt, '--compact']);
    assert.equal(r.status, 0, `--inspect ${tgt}: ${r.stdout}`);
    assert.equal(JSON.parse(r.stdout).ok, true);
  }
  const blocksInsp = JSON.parse(runInk(['catalog', '--inspect', 'blocks', '--compact']).stdout);
  assert.ok(Array.isArray(blocksInsp.tileNames) && blocksInsp.inspect === 'tile:<name>');

  const scSlotDir = path.join(TMP, 'cat-slot');
  const scSlot = runInk(['catalog', '--scaffold', 'slot', '--name', 'cat-demo', '--pattern', 'one-driver', '--out', scSlotDir, '--compact']);
  assert.equal(scSlot.status, 0, scSlot.stdout);
  assert.equal(JSON.parse(scSlot.stdout).verified.resolve, 'OK');
  assert.equal(runInk(['catalog', '--budget-check', path.join(scSlotDir, 'cat-demo.json'), '--compact']).status, 0);

  const scFilmPath = path.join(TMP, 'cat-film.js');
  const scFilm = runInk(['catalog', '--scaffold', 'film', '--name', 'cat-film', '--ops', 'pick,mul,map', '--out', scFilmPath, '--compact']);
  assert.equal(scFilm.status, 0, scFilm.stdout);
  const scFilmObj = JSON.parse(scFilm.stdout);
  assert.deepEqual(scFilmObj.verified.ops, ['pick', 'pick', 'mul', 'map']);
  assert.equal(scFilmObj.verified.warns, 0);
  const lintStrict = runInk(['lesson', 'lint', scFilmPath, '--strict-v8']);
  assert.equal(lintStrict.status, 0, lintStrict.stdout);
  assert.equal(runInk(['catalog', '--budget-check', scFilmPath, '--compact']).status, 0);

  // Budget-check exit codes: 0 ok/warn, 1 missing/bad args, 2 fail
  assert.equal(runInk(['catalog', '--budget-check', 'lessons/softmax.js', '--compact']).status, 0);
  assert.equal(runInk(['catalog', '--budget-check', 'dogma-tour', '--compact']).status, 1); // path not found
  const tourFile = path.join(TMP, 'ok-tour.json');
  fs.writeFileSync(tourFile, JSON.stringify({ id: 'ok-tour', tour: { overview: 'autoencoder', stops: [{ at: 'encoder', fig: 'encoder-layer' }] } }));
  assert.equal(runInk(['catalog', '--budget-check', tourFile, '--compact']).status, 0);

  assert.equal(runInk(['catalog', '--budget-check', path.join(TMP, 'missing.json')]).status, 1);

  const badSlotJs = path.join(TMP, 'bad.slot.js');
  fs.writeFileSync(badSlotJs, 'Ink.slot("bad", { compute(){ return { nums:{a:{shown:true}} }; }, draw(S){ S.rect(0,0,10,10,{fc:"#ff0000"}); Math.random(); } });');
  const bcFail = runInk(['catalog', '--budget-check', badSlotJs, '--compact']);
  assert.equal(bcFail.status, 2);
  const bcObj = JSON.parse(bcFail.stdout);
  assert.equal(bcObj.status, 'FAIL');
  assert.ok(bcObj.issues.some((i) => i.code === 'SLOT_HYGIENE'));
});

test('skill docs: zero v2 contradictions in TEACH.md, Golden Rule & pack frontmatter valid', () => {
  const teach = fs.readFileSync(path.join(ROOT, 'plugin-lesson', 'TEACH.md'), 'utf8');
  for (const banned of ['dotUnroll', 'addBias', 'fanOut', 'rowRole', 'colRole']) {
    assert.ok(!teach.includes(banned), `TEACH.md must not reference retired ${banned}`);
  }
  for (const rel of ['plugin/SKILL.md', 'plugin-lesson/TEACH.md', 'plugin-motion/SKILL.md']) {
    const txt = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(txt.includes('S.g({ reg: true })'), `${rel} missing Golden Rule`);
  }
  for (const [rel, expectedName] of [
    ['plugin/SKILL.md', 'ink'],
    ['plugin-lesson/SKILL.md', 'ink-lesson'],
    ['plugin-motion/SKILL.md', 'ink-motion'],
  ]) {
    const txt = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(new RegExp(`^name: ${expectedName}$`, 'm').test(txt), `${rel} wrong frontmatter name`);
    const desc = (txt.match(/^description: (.*)$/m) || [])[1] || '';
    assert.ok(desc.length > 0 && desc.length < 350, `${rel} description length ${desc.length} must be < 350`);
  }
});

test('Sol P1/P2 review regressions: all 8 fixes verified', () => {
  // P1 #1: Kept tour with relative JSON file refs stores absolute paths while preserving bare recipe IDs
  const relDir = path.join(TMP, 'rel-tour-sub');
  fs.mkdirSync(relDir, { recursive: true });
  const baseAe = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes', 'autoencoder.json'), 'utf8'));
  const ovPath = path.join(relDir, 'ov.json');
  const stopPath = path.join(relDir, 'stop-a.json');
  const relTourPath = path.join(relDir, 'rel-tour.json');
  fs.writeFileSync(ovPath, JSON.stringify({ ...baseAe, id: 'rel-ov' }));
  fs.writeFileSync(stopPath, JSON.stringify({ ...baseAe, id: 'rel-stop' }));
  fs.writeFileSync(relTourPath, JSON.stringify({
    id: 'rel-tour',
    tour: {
      overview: './ov.json',
      stops: [
        { at: 'encoder', fig: './stop-a.json' },
        { at: 'latent', fig: 'latent-code' },
      ],
    },
  }));
  const relChk = runInk(['check', relTourPath]);
  assert.equal(relChk.status, 0, relChk.stdout + relChk.stderr);
  const relKeep = runInk(['keep', relTourPath, '--tags', 'rel,tour']);
  assert.equal(relKeep.status, 0, relKeep.stdout + relKeep.stderr);
  const keptRelPath = relKeep.stdout.trim().split(' ').slice(2).join(' ');
  const keptRelJson = JSON.parse(fs.readFileSync(keptRelPath, 'utf8'));
  assert.equal(keptRelJson.tour.overview, ovPath);
  assert.equal(keptRelJson.tour.stops[0].fig, stopPath);
  assert.equal(keptRelJson.tour.stops[1].fig, 'latent-code');
  assert.equal(runInk(['check', keptRelPath]).status, 0);
  assert.equal(runInk(['check', 'rel-tour']).status, 0);

  // P1 #2: Tour id strict slug validation in check, keep, and catalog --budget-check
  for (const [slugName, badId] of [
    ['upper', 'Bad_ID'],
    ['spaces', 'has spaces'],
    ['traversal', '../escape'],
    ['slash', 'slash/id'],
  ]) {
    const badIdPath = path.join(TMP, `bad-id-${slugName}.json`);
    fs.writeFileSync(badIdPath, JSON.stringify({
      id: badId,
      tour: { overview: 'autoencoder', stops: [{ at: 'encoder', fig: 'encoder-layer' }] },
    }));
    const chkBad = runInk(['check', badIdPath]);
    assert.equal(chkBad.status, 1, `check must reject ${badId}`);
    assert.match(chkBad.stdout + chkBad.stderr, /FAIL|ERR/);

    const keepBad = runInk(['keep', badIdPath]);
    assert.equal(keepBad.status, 1, `keep must reject ${badId}`);
    assert.ok(!fs.existsSync(path.join(TMP, 'library', 'escape.json')), 'path traversal write blocked');

    const bcBadId = runInk(['catalog', '--budget-check', badIdPath, '--compact']);
    assert.equal(bcBadId.status, 2, `budget-check must return exit 2 for invalid tour id ${badId}: ${bcBadId.stdout}`);
    const bcBadIdObj = JSON.parse(bcBadId.stdout);
    assert.equal(bcBadIdObj.status, 'FAIL');
  }

  // P1 #3: --budget-check malformed existing files return structured FAIL + exit 2 (never crash / exit 1)
  const malformedFixtures = [
    ['null.json', 'null'],
    ['arr.json', '[]'],
    ['bad-film.json', JSON.stringify({ id: 'bad-film', do: {}, beats: [null] })],
    ['bad-syntax.js', 'const broken = {'],
  ];
  for (const [fname, content] of malformedFixtures) {
    const fpath = path.join(TMP, fname);
    fs.writeFileSync(fpath, content);
    const res = runInk(['catalog', '--budget-check', fpath, '--compact']);
    assert.equal(res.status, 2, `${fname} budget-check should exit 2, got ${res.status}: ${res.stdout} ${res.stderr}`);
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.status, 'FAIL', `${fname} expected FAIL status`);
    assert.ok(Array.isArray(parsed.issues) && parsed.issues.length > 0, `${fname} expected structured issues`);
  }

  // P1 #4: --scaffold film --ops validation rejects unsupported combos and accepts expanded combos
  for (const badOps of ['pick,map', 'bogus', 'pick,bogus']) {
    const outBad = path.join(TMP, `bad-film-${badOps.replace(/[^a-z]/g, '_')}.js`);
    const badRes = runInk(['catalog', '--scaffold', 'film', '--name', 'bad-ops', '--ops', badOps, '--out', outBad, '--compact']);
    assert.equal(badRes.status, 1, `--ops ${badOps} should fail with exit 1: ${badRes.stdout}`);
    const errObj = JSON.parse(badRes.stdout);
    assert.equal(errObj.ok, false);
    assert.match(errObj.error, /pick,mul|matvec,add|Accepted|Unsupported/i);
  }
  for (const goodOps of ['matvec,add', 'matvec,add,map', 'sum,div']) {
    const tag = goodOps.replace(/,/g, '-');
    const outGood = path.join(TMP, `good-film-${tag}.js`);
    const goodRes = runInk(['catalog', '--scaffold', 'film', '--name', `good-${tag}`, '--ops', goodOps, '--out', outGood, '--compact']);
    assert.equal(goodRes.status, 0, `--ops ${goodOps}: ${goodRes.stdout} ${goodRes.stderr}`);
    assert.equal(JSON.parse(goodRes.stdout).ok, true);
    const strictLint = runInk(['lesson', 'lint', outGood, '--strict-v8']);
    assert.equal(strictLint.status, 0, `--ops ${goodOps} strict lint: ${strictLint.stdout}`);
  }

  // P1 #5: Prototype key "constructor" does not crash pick or catalog
  const pickCtor = runInk(['pick', '--q', 'constructor', '--compact']);
  assert.equal(pickCtor.status, 0, pickCtor.stderr);
  assert.ok(JSON.parse(pickCtor.stdout).rung >= 1);

  const intentCtor = runInk(['catalog', '--intent', 'constructor', '--compact']);
  assert.equal(intentCtor.status, 0, intentCtor.stderr);
  assert.equal(JSON.parse(intentCtor.stdout).ok, true);

  const inspectCtor = runInk(['catalog', '--inspect', 'constructor', '--compact']);
  assert.equal(inspectCtor.status, 1, inspectCtor.stderr);
  assert.equal(JSON.parse(inspectCtor.stdout).ok, false);

  // P1 #6: False prefix matching ("meaning of gravity" must NOT match mean / mean-by-hand)
  const pickMeaning = JSON.parse(runInk(['pick', '--q', 'meaning of gravity', '--compact']).stdout);
  assert.notEqual(pickMeaning.use && pickMeaning.use.id, 'mean');
  assert.notEqual(pickMeaning.use && pickMeaning.use.id, 'mean-by-hand');

  const intentMeaning = JSON.parse(runInk(['catalog', '--intent', 'meaning of gravity', '--compact']).stdout);
  assert.notEqual(intentMeaning.top && intentMeaning.top.id, 'mean');
  assert.notEqual(intentMeaning.top && intentMeaning.top.id, 'mean-by-hand');

  // P2 #7: --strict-v8 fails missing shot on beats while keeping cosine.js compatible by default
  const noShotPath = path.join(TMP, 'no-shot.json');
  fs.writeFileSync(noShotPath, JSON.stringify({
    id: 'no-shot',
    data: { x: [[1]] },
    objects: { x: { kind: 'tensor', of: 'x', sym: 'x', role: 'val', c: 'c1' } },
    beats: [{ name: 'b0', do: [], say: 'No shot specified.' }],
  }));
  const defaultNoShot = runInk(['lesson', 'lint', noShotPath]);
  assert.equal(defaultNoShot.status, 0, defaultNoShot.stdout);
  const strictNoShot = runInk(['lesson', 'lint', noShotPath, '--strict-v8']);
  assert.equal(strictNoShot.status, 1, strictNoShot.stdout);
  assert.match(strictNoShot.stdout, /FAIL beats\[0\]\.shot/);
  assert.equal(runInk(['lesson', 'lint', 'examples/lessons/cosine.js']).status, 0);

  // P2 #8: cards/blocks.md and cards/flow.md point to ink catalog --inspect tile:<name>
  const blocksMd = fs.readFileSync(path.join(ROOT, 'cards', 'blocks.md'), 'utf8');
  const flowMd = fs.readFileSync(path.join(ROOT, 'cards', 'flow.md'), 'utf8');
  assert.match(blocksMd, /ink catalog --inspect tile:<name>/);
  assert.match(flowMd, /ink catalog --inspect tile:/);
});
