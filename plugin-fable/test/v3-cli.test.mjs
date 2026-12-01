// v3 command line: fable series, fable profile (with import-vizos from a YAML fixture, read only), fable harvest
// (idempotent, never writes inside the plugin), fable note (dedup [x2], cap 80), the write guard (no command writes
// inside the plugin folder or the viz-os home, by a direct path or through a symbolic link; tried on a throw-away
// copy of the tools), cold-run hygiene (plan never reads ~/.fable unless --profile) and the series / use helper
// scripts loaded before a film (read from the film's own keys, never from a comment).   node test/v3-cli.test.mjs
// Part 1 needs Node only. Part 2 needs Chrome (as smoke.sh does) and is skipped without it. Every file is written
// under a throw-away folder in $FABLE_TMP or the system temp folder (HOME and FABLE_HOME point there too).
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, existsSync, statSync, readdirSync, cpSync, symlinkSync, lstatSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..'), FABLE = join(PLUGIN, 'bin', 'fable');
let bad = 0, n = 0;
function ok(cond, name, got) { n++; if (!cond) { bad++; console.log(`FAIL ${name}${got !== undefined ? ': got ' + JSON.stringify(got) : ''}`); } }
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const BASE = process.env.FABLE_TMP || process.env.TMPDIR || tmpdir();
mkdirSync(BASE, { recursive: true });
const ROOT = mkdtempSync(join(BASE, 'fable-v3cli-'));
const HOME = join(ROOT, 'home'), PROJ = join(ROOT, 'proj');
mkdirSync(HOME, { recursive: true }); mkdirSync(join(PROJ, 'films'), { recursive: true });
/* every file in the plugin, with its mtime: nothing may change there */
function snapshot(dir, out = new Map()) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const f = join(dir, e.name);
    if (e.isDirectory()) snapshot(f, out); else out.set(f, statSync(f).mtimeMs);
  }
  return out;
}
const before = snapshot(PLUGIN);
const ENV = { ...process.env, HOME, FABLE_HOME: '' };
delete ENV.FABLE_HOME;
const fable = (args, env = {}) => {
  const r = spawnSync(FABLE, args, { encoding: 'utf8', cwd: PROJ, env: { ...ENV, ...env } });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
};
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));

/* ------------------------------------------------------------------ series */
let r = fable(['series', 'init', 'pois', '--topic', 'Poisson from rain', '--parts', 'What is a rate?|Why e to the minus lambda?|When does it break?', '--toy', 'rain on six tiles', '--hero', 'a patio tile']);
const SJ = join(PROJ, 'series', 'pois.json');
ok(r.code === 0 && existsSync(SJ) && existsSync(join(PROJ, 'series', 'pois-shared.js')), 'series init writes series/<slug>.json and the shared helper file', r.out);
let S = existsSync(SJ) ? json(SJ) : {};
ok(S.series === 'pois' && S.topic === 'Poisson from rain' && S.toy === 'rain on six tiles' && S.hero === 'a patio tile' && Array.isArray(S.openLoops) && S.openLoops.length === 0, 'series schema: series, topic, toy, hero, openLoops', S);
ok((S.episodes || []).length === 3 && S.episodes.every((e, k) => e.part === k + 1 && e.id === `pois-${k + 1}` && e.path === `films/pois-${k + 1}.js` && e.status === 'planned' && Array.isArray(e.termsTaught) && 'durationSec' in e && 'title' in e)
  && S.episodes[1].question === 'Why e to the minus lambda?', 'series schema: episodes with part, id, title, question, path, status, termsTaught, durationSec', S.episodes);
r = fable(['series', 'init', 'pois', '--topic', 'x', '--parts', 'a|b']);
ok(r.code === 1 && /exists, not overwritten/.test(r.out), 'series init never overwrites', r.out);
r = fable(['series', 'init', 'pois2', '--topic', 'x']);
ok(r.code === 2 && /--parts/.test(r.out), 'series init without --parts exits 2', r.out);
r = fable(['series', 'init', 'bad slug', '--topic', 'x', '--parts', 'a']);
ok(r.code === 2, 'series init with a bad slug exits 2', r.out);
writeFileSync(join(PROJ, 'films', 'pois-1.js'), '/* stub */\n');
r = fable(['series', 'record', 'pois', '--part', '1', '--id', 'pois-1', '--title', 'Rate', '--terms', 'rate,window', '--loop', 'why zero hits follow e to the minus lambda']);
S = json(SJ);
ok(r.code === 0 && S.episodes[0].title === 'Rate' && JSON.stringify(S.episodes[0].termsTaught) === '["rate","window"]' && S.episodes[0].status === 'drafted', 'series record: title, terms, status from the film file', S.episodes[0]);
ok(S.openLoops.length === 1 && S.openLoops[0].openedBy === 1 && S.openLoops[0].closedBy === null, 'series record --loop opens a loop', S.openLoops);
r = fable(['series', 'record', 'pois', '--part', '1', '--id', 'pois-1', '--terms', 'window,rate', '--loop', 'why zero hits follow e to the minus lambda']);
S = json(SJ);
ok(r.code === 0 && S.episodes[0].termsTaught.length === 2 && S.openLoops.length === 1, 'series record again: terms and loops are not doubled', S);
r = fable(['series', 'record', 'pois', '--part', '2', '--id', 'pois-2', '--terms', 'lambda', '--close-loop', 'zero hits', '--secs', '182']);
S = json(SJ);
ok(r.code === 0 && S.openLoops[0].closedBy === 2 && S.episodes[1].durationSec === 182 && S.episodes[1].status === 'recorded', 'series record --close-loop closes the loop it names; --secs', S);
r = fable(['series', 'record', 'pois', '--part', '2', '--id', 'pois-2', '--close-loop', 'no such loop']);
ok(r.code === 2 && /no open loop matches/.test(r.out) && json(SJ).openLoops[0].closedBy === 2, 'series record: an unknown loop exits 2 and writes nothing', r.out);
r = fable(['series', 'record', 'pois', '--part', '4', '--id', 'pois-4']);
ok(r.code === 0 && json(SJ).episodes.length === 4 && /part 4 is new/.test(r.out), 'series record: a new part is added', r.out);
r = fable(['series', 'record', 'pois', '--id', 'pois-1']);
ok(r.code === 2 && /--part N/.test(r.out), 'series record without --part exits 2', r.out);
r = fable(['series', 'show', 'pois']);
ok(r.code === 0 && /series pois: Poisson from rain/.test(r.out) && /toy: rain on six tiles/.test(r.out) && /1\. pois-1 \[drafted, film\] Rate/.test(r.out) && /taught: rate, window/.test(r.out)
  && /2\. pois-2 \[recorded 182 s, no film\]/.test(r.out) && /closed loops: 1/.test(r.out) && /terms taught so far: rate, window, lambda/.test(r.out), 'series show', r.out);
r = fable(['series', 'show', 'nope']);
ok(r.code === 1 && /no series/.test(r.out), 'series show of a missing series exits 1', r.out);
r = fable(['series', 'frob', 'pois']);
ok(r.code === 2 && /unknown series command/.test(r.out), 'unknown series command exits 2', r.out);

/* ------------------------------------------------------------------ profile */
const VZ = join(HOME, '.viz-os'), VY = join(VZ, 'learner.yaml');
mkdirSync(VZ, { recursive: true });
writeFileSync(VY, `style: simple English
prefers:
- show where each formula comes from (a form I know and the move that changes it),
  not the full derivation
- tables worked one step at a time
goal: intuition+hand
anchors:
- raindrops on patio tiles
- 'lab work: counting'
knows:
  mean: 3
  poisson: 2
  rate: 1
  dot product: 2
  rate: 0
connections:
  - "rate x window = lambda"
confusions:
  - did not know what a rate is
  - "symbols used before they are explained"
history:
  - {date: '2026-10-26', topic: poisson, note: 'deck'}
  - date: '2026-10-25'
    topic: vectors
voice: full
`);
const ysha = sha(VY), ymt = statSync(VY).mtimeMs, PJ = join(HOME, '.fable', 'learner.json');
r = fable(['profile', 'show']);
ok(r.code === 0 && /preview of .*learner\.yaml \(read-only\)/.test(r.out) && /knows 3 \(can teach it\): mean/.test(r.out) && /import-vizos/.test(r.out) && !existsSync(PJ), 'profile show: no learner.json, previews the viz-os YAML read only and writes nothing', r.out);
r = fable(['profile', 'import-vizos']);
const P = existsSync(PJ) ? json(PJ) : {};
ok(r.code === 0 && existsSync(PJ), 'profile import-vizos writes ~/.fable/learner.json', r.out);
ok(JSON.stringify(P.knows) === '{"mean":3,"poisson":2,"rate":0,"dot_product":2}', 'import: knows (a repeated key: the last wins; spaces become _)', P.knows);
ok(P.anchors && P.anchors.length === 2 && P.anchors[1] === 'lab work: counting' && P.prefers.length === 2 && P.prefers[0].endsWith('changes it), not the full derivation'), 'import: anchors (quoted), prefers (a list item over two lines)', [P.anchors, P.prefers]);
ok(JSON.stringify(P.confusions) === '["did not know what a rate is","symbols used before they are explained"]' && P.voice === 'full', 'import: confusions, voice', [P.confusions, P.voice]);
ok(['knows', 'anchors', 'prefers', 'confusions', 'history', 'voice', 'theme'].every((k) => k in P) && P.theme === null && P.history.length === 1, 'profile schema', Object.keys(P));
ok(sha(VY) === ysha && statSync(VY).mtimeMs === ymt && readdirSync(VZ).length === 1, 'import never writes to ~/.viz-os (same bytes, same mtime, no new file)');
r = fable(['profile', 'import-vizos']);
ok(r.code === 0 && json(PJ).anchors.length === 2 && json(PJ).confusions.length === 2, 'import again: lists are not doubled', json(PJ));
r = fable(['profile', 'knows', 'Rate', '2']);
ok(r.code === 0 && json(PJ).knows.rate === 2 && /was 0/.test(r.out), 'profile knows <concept> <level>', r.out);
for (const badLv of ['4', 'x', '-1']) { r = fable(['profile', 'knows', 'rate', badLv]); ok(r.code === 2, `profile knows rate ${badLv} exits 2`, r.out); }
r = fable(['profile', 'note', '--topic', 'poisson', '--note', 'rain clicked']);
const H = json(PJ).history;
ok(r.code === 0 && H.length === 3 && H[2].topic === 'poisson' && H[2].note === 'rain clicked' && /^\d{4}-\d\d-\d\d$/.test(H[2].date) && H[0].topic === 'import-vizos', 'profile note (after two imports, each logged once)', H);
r = fable(['profile', 'note', '--topic', 'x']);
ok(r.code === 2, 'profile note without --note exits 2', r.out);
r = fable(['profile', 'show']);
ok(r.code === 0 && new RegExp(`profile: ${PJ.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(r.out) && /knows 2 \(can use it\): dot_product, poisson, rate/.test(r.out), 'profile show reads learner.json', r.out);
const FH = join(ROOT, 'fhome');
r = fable(['profile', 'knows', 'vector', '1'], { FABLE_HOME: FH });
ok(r.code === 0 && existsSync(join(FH, 'learner.json')) && json(join(FH, 'learner.json')).knows.vector === 1 && !('vector' in json(PJ).knows), '$FABLE_HOME moves the profile', r.out);
const PP = join(ROOT, 'other', 'me.json');
r = fable(['profile', 'knows', 'softmax', '3', '--profile', PP]);
ok(r.code === 0 && json(PP).knows.softmax === 3, '--profile <path> names the file', r.out);
r = fable(['profile', 'import-vizos', '--from', join(ROOT, 'none.yaml')]);
ok(r.code === 2 && /no viz-os profile/.test(r.out), 'import-vizos from a missing file exits 2', r.out);
r = fable(['profile', 'knows', 'x', '1', '--profile', join(VZ, 'learner.json')]);
ok(r.code === 2 && /read-only/.test(r.out) && !existsSync(join(VZ, 'learner.json')), 'a profile path inside ~/.viz-os is refused', r.out);
r = fable(['profile', 'knows', 'x', '1', '--profile', join(PLUGIN, 'learner.json')]);
ok(r.code === 2 && /inside the plugin/.test(r.out) && !existsSync(join(PLUGIN, 'learner.json')), 'a profile path inside the plugin is refused', r.out);
r = fable(['profile', 'frob']);
ok(r.code === 2 && /unknown profile command/.test(r.out), 'unknown profile command exits 2', r.out);
ok(sha(VY) === ysha && statSync(VY).mtimeMs === ymt, 'the viz-os YAML is untouched after every profile command');
/* profileHint on a hand-edited profile: odd confusions, blank items and a fractional level never throw */
{
  const { profileHint } = await import(pathToFileURL(join(PLUGIN, 'kit', 'tools', 'profile.mjs')).href);
  const PH = join(ROOT, 'hand-edited.json'), PH2 = join(ROOT, 'hand-edited-2.json');
  writeFileSync(PH, JSON.stringify({ knows: { mid: 1.5, low: 0, one: 1, odd: 'x' }, confusions: 'bad', anchors: 'also bad' }));
  writeFileSync(PH2, JSON.stringify({ knows: {}, confusions: ['  ', null, 'why does the curve bend', ''], anchors: ['', ' rain '] }));
  let h = null, h2 = null, err = null;
  try { h = profileHint(PH); h2 = profileHint(PH2); } catch (e) { err = e; }
  ok(!err, 'profileHint does not throw on a string confusions / anchors', err && err.message);
  ok(h && /recall in 1 beat \(knows >= 2\): mid;/.test(h) && /build from zero: low;/.test(h) && /0 past confusions, 0 anchors/.test(h)
    && /rebuild in 2–3 beats \(knows 1\): one$/m.test(h) && !/odd/.test(h) && !/answer on the picture/.test(h), 'profileHint: 1.5 rounds to 2, a non-number level is skipped, string lists count 0', h);
  ok(h2 && /1 past confusions, 1 anchors/.test(h2) && /answer on the picture: "why does the curve bend"$/m.test(h2) && !/null/.test(h2), 'profileHint: blank and null items dropped, count matches the list shown', h2);
}

/* ------------------------------------------------------------------ harvest */
const HF = `/* a film with three tagged helpers */
var TOY = [1, 2, 3];
/* @harvest fanOut: spread n boxes on an arc around a centre point, evenly by angle */
function fanOut(cx, cy, r, n, a0, a1) {
  var out = [], s = "}{";   // a brace inside a string does not end the body
  for (var k = 0; k < n; k++) { var a = a0 + (a1 - a0) * (n > 1 ? k / (n - 1) : 0.5); out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }); }
  return out;
}
/* @harvest drawCricketBat: the bat that the batsman swings */
const drawCricketBat = (S, x, y) => {
  Fable.look.label(S, 'Willow', x, y); Fable.look.label(S, 'Grip tape', x, y + 40); Fable.look.label(S, 'Sweet spot', x, y + 80);
};
/* @harvest lonely: a tag with no code after it */

Fable.film({ id: 'harv', name: 'Harvest', shots: [{ id: 'a', draw: function () {}, say: 'x' }] });
`;
writeFileSync(join(PROJ, 'films', 'harv.js'), HF);
r = fable(['harvest', 'harv']);
const HD = join(PROJ, 'atelier', 'harvest'), QF = join(HD, 'queue.md');
ok(r.code === 1 && /harv:fanOut proposed/.test(r.out) && /harv:drawCricketBat flagged \(domain words: cricket, bat/.test(r.out) && /lonely line \d+: no function or const/.test(r.out), 'harvest: a generic helper is proposed, a domain one flagged, an empty tag reported', r.out);
const fo = existsSync(join(HD, 'harv-fanOut.js')) ? readFileSync(join(HD, 'harv-fanOut.js'), 'utf8') : '';
ok(/lines 4-8/.test(fo) && /function fanOut\(cx, cy, r, n, a0, a1\) \{[\s\S]*return out;\n\}\n$/.test(fo) && /status: proposed/.test(fo), 'harvest: the whole function (a brace in a string does not end it)', fo);
const cb = existsSync(join(HD, 'harv-drawCricketBat.js')) ? readFileSync(join(HD, 'harv-drawCricketBat.js'), 'utf8') : '';
ok(/const drawCricketBat = \(S, x, y\) => \{[\s\S]*\};\n$/.test(cb) && /status: flagged/.test(cb) && /3 text literals/.test(cb), 'harvest: an arrow const to its ;, flagged with the reasons', cb);
const q1 = existsSync(QF) ? readFileSync(QF, 'utf8') : '';
ok(/\| harv:fanOut \| proposed \| 1 \| films\/harv\.js \| 4-8 \| spread n boxes on an arc/.test(q1) && /\| harv:drawCricketBat \| flagged \|/.test(q1) && (q1.match(/^\| harv:/gm) || []).length === 2, 'harvest: queue.md has one row per helper', q1);
const m1 = statSync(QF).mtimeMs;
r = fable(['harvest', 'harv']);
ok(readFileSync(QF, 'utf8') === q1 && statSync(QF).mtimeMs === m1, 'harvest is idempotent: the same queue, not rewritten', readFileSync(QF, 'utf8'));
writeFileSync(join(PROJ, 'films', 'harv2.js'), '/* @harvest fanOut: arc layout of n points around a centre */\nfunction fanOut(cx, cy, r, n) { return []; }\n');
r = fable(['harvest', 'harv2']);
const q2 = readFileSync(QF, 'utf8');
ok(r.code === 0 && /\| harv:fanOut \| proposed \| 2 \|/.test(q2) && /\| harv2:fanOut \| proposed \| 2 \|/.test(q2) && (q2.match(/^\| harv/gm) || []).length === 3, 'harvest: the films column counts films that harvested the same name', q2);
writeFileSync(QF, q2.replace('| harv:fanOut | proposed |', '| harv:fanOut | promoted |'));
r = fable(['harvest', 'harv']);
ok(/\| harv:fanOut \| promoted \|/.test(readFileSync(QF, 'utf8')), 'harvest keeps a status a human set', readFileSync(QF, 'utf8'));
writeFileSync(join(PROJ, 'films', 'plain.js'), 'var x = 1;\n');
r = fable(['harvest', 'plain']);
ok(r.code === 1 && /no @harvest tags/.test(r.out), 'harvest on a film with no tags exits 1', r.out);
r = fable(['harvest', 'missing']);
ok(r.code === 2 && /no film/.test(r.out), 'harvest of a missing film exits 2', r.out);

/* ------------------------------------------------------------------ note */
const NF = join(PROJ, 'atelier', 'FIELD-NOTES.md');
r = fable(['note', '--kind', 'lint', '--ref', 'textNearLine', '--at', 'groupby:3.2', '--text', 'tick label 12 px from the axis | moved it']);
ok(r.code === 0 && existsSync(NF) && /^- \[x1\] lint \| textNearLine \| groupby:3\.2 \| tick label 12 px from the axis \/ moved it$/m.test(readFileSync(NF, 'utf8')), 'note: one fingerprinted line (a | in the text is made safe)', existsSync(NF) && readFileSync(NF, 'utf8'));
r = fable(['note', '--kind', 'lint', '--ref', 'TextNearLine', '--at', 'chi:2.1', '--text', 'same again']);
let nt = readFileSync(NF, 'utf8');
ok(r.code === 0 && /\[x2\]/.test(r.out) && /^- \[x2\] lint \| textNearLine \| groupby:3\.2, chi:2\.1 \| tick label/m.test(nt) && (nt.match(/^- \[x/gm) || []).length === 1, 'note: the same kind | ref raises the count to [x2] and adds the site', nt);
r = fable(['note', '--kind', 'kit', '--ref', 'textNearLine', '--text', 'another kind']);
nt = readFileSync(NF, 'utf8');
ok((nt.match(/^- \[x/gm) || []).length === 2 && /^- \[x1\] kit \| textNearLine \| - \| another kind$/m.test(nt), 'note: another kind is another line; --at is optional', nt);
for (let k = 0; k < 80; k++) fable(['note', '--kind', 'doc', '--ref', `api${k}`, '--text', `t${k}`]);
nt = readFileSync(NF, 'utf8');
const openPart = nt.split('## Archived')[0], arch = nt.split('## Archived')[1] || '';
ok((openPart.match(/^- \[x/gm) || []).length === 80 && /\[x2\] lint \| textNearLine/.test(openPart) && (arch.match(/^- \[x1\]/gm) || []).length === 2 && /another kind/.test(arch), 'note: at most 80 open lines; the least-seen oldest move to ## Archived', [(openPart.match(/^- \[x/gm) || []).length, arch.slice(0, 200)]);
r = fable(['note', '--kind', 'bogus', '--ref', 'x', '--text', 'y']);
ok(r.code === 2 && /--kind kit\|lint\|doc\|motion\|build/.test(r.out), 'note: a bad --kind exits 2', r.out);
r = fable(['note', '--kind', 'kit', '--ref', 'x']);
ok(r.code === 2 && /--text/.test(r.out), 'note without --text exits 2', r.out);
r = fable(['note', '--kind', 'build', '--ref', 'strip', '--text', 'global one', '--global'], { FABLE_HOME: FH });
ok(r.code === 0 && /\[x1\] build \| strip \| - \| global one/.test(readFileSync(join(FH, 'field-notes.md'), 'utf8')), 'note --global writes $FABLE_HOME/field-notes.md', r.out);
const NP = join(ROOT, 'notes', 'n.md');
r = fable(['note', '--kind', 'motion', '--ref', 'c.carry', '--text', 'custom path', '--notes', NP]);
ok(r.code === 0 && /custom path/.test(readFileSync(NP, 'utf8')), 'note --notes <path>', r.out);
r = fable(['note', '--kind', 'kit', '--ref', 'x', '--text', 'y', '--notes', join(PLUGIN, 'NOTES.md')]);
ok(r.code === 2 && !existsSync(join(PLUGIN, 'NOTES.md')), 'note into the plugin folder is refused', r.out);

/* ------------------------------------------------------------------ the write guard
   A throw-away copy of the command-line tools stands in for an installed plugin (INST): if the guard failed, the
   stray file would land in that copy, never in the real plugin. Every case must exit 2 and leave the copy as it was. */
const INST = join(ROOT, 'install', 'plugin-fable'), IFABLE = join(INST, 'bin', 'fable');
cpSync(join(PLUGIN, 'bin'), join(INST, 'bin'), { recursive: true });
cpSync(join(PLUGIN, 'kit', 'tools'), join(INST, 'kit', 'tools'), { recursive: true });
mkdirSync(join(INST, 'kit', 'template'), { recursive: true });
cpSync(join(PLUGIN, 'kit', 'template', 'film.js'), join(INST, 'kit', 'template', 'film.js'));
writeFileSync(join(INST, 'README.md'), 'the plugin readme\n');
mkdirSync(join(INST, 'sink'), { recursive: true });
const STUB = `Fable.film({ id: 'probe', name: 'Probe', shots: [{ id: 'a', card: true, say: 'One two three.', draw: function (S) { Fable.look.card(S, ['Probe']); } }] });\n`;
const inst = (args, cwd, env = {}) => { const q = spawnSync(IFABLE, args, { encoding: 'utf8', cwd, env: { ...ENV, ...env } }); return { code: q.status, out: (q.stdout || '') + (q.stderr || '') }; };
const tree = (dir, out = []) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const f = join(dir, e.name); out.push(f); if (e.isDirectory()) tree(f, out); } return out; };
const refused = (q) => q.code === 2 && /refusing to write inside the plugin folder/.test(q.out) && /\| fix:/.test(q.out);
/* 1. the project IS the plugin folder (cwd inside it): no film, no out/, no journal */
let instBefore = tree(INST).join('\n');
r = inst(['new', 'probe'], INST);
ok(refused(r) && !existsSync(join(INST, 'films')), 'guard: fable new inside the plugin folder exits 2 and writes no film', r.out);
mkdirSync(join(INST, 'films'), { recursive: true }); writeFileSync(join(INST, 'films', 'probe.js'), STUB);   /* a film someone put there by hand */
instBefore = tree(INST).join('\n');
for (const cmd of [['plan', 'probe'], ['check', 'probe'], ['still', 'probe', 'a'], ['strip', 'probe', 'a'], ['strip', 'probe', '--moving'], ['voice', 'probe'], ['build', 'probe']]) {
  r = inst(cmd, INST);
  ok(refused(r) && !existsSync(join(INST, 'out')), `guard: fable ${cmd.join(' ')} with the project inside the plugin exits 2 and writes no out/ (no run.jsonl)`, r.out);
}
r = inst(['plan', 'probe', '--dir', join(INST, 'kit', '..')], PROJ);
ok(refused(r) && !existsSync(join(INST, 'out')), 'guard: --dir <plugin> from another folder is refused too', r.out);
r = inst(['series', 'init', 'in', '--topic', 't', '--parts', 'a|b'], INST);
ok(refused(r) && !existsSync(join(INST, 'series')), 'guard: series init inside the plugin exits 2', r.out);
r = inst(['harvest', 'probe'], INST);
ok(r.code !== 0 && !existsSync(join(INST, 'atelier')), 'guard: harvest inside the plugin writes nothing', r.out);
r = inst(['note', '--kind', 'kit', '--ref', 'x', '--text', 'y'], INST);
ok(refused(r) && !existsSync(join(INST, 'atelier')), 'guard: note inside the plugin exits 2', r.out);
/* 2. a real project whose folders are symbolic links into the plugin */
const P2 = join(ROOT, 'proj2');
mkdirSync(join(P2, 'films'), { recursive: true }); writeFileSync(join(P2, 'films', 'probe.js'), STUB);
writeFileSync(join(P2, 'films', 'harv.js'), '/* @harvest fanOut: arc layout of n points around a centre */\nfunction fanOut(cx, cy, r, n) { return []; }\n');
symlinkSync(join(INST, 'sink'), join(P2, 'series'));
r = inst(['series', 'init', 'lnk', '--topic', 't', '--parts', 'a|b'], P2);
ok(refused(r) && readdirSync(join(INST, 'sink')).length === 0, 'guard: series init through a series/ link into the plugin exits 2 and writes neither file', [r.out, readdirSync(join(INST, 'sink'))]);
symlinkSync(join(INST, 'sink'), join(P2, 'out'));
for (const cmd of [['plan', 'probe'], ['check', 'probe'], ['strip', 'probe', '--moving'], ['build', 'probe']]) {
  r = inst(cmd, P2);
  ok(refused(r) && readdirSync(join(INST, 'sink')).length === 0, `guard: fable ${cmd.join(' ')} through an out/ link into the plugin exits 2 (no journal there)`, [r.out, readdirSync(join(INST, 'sink'))]);
}
symlinkSync(join(INST, 'sink'), join(P2, 'atelier'));
r = inst(['harvest', 'harv'], P2);
ok(refused(r) && readdirSync(join(INST, 'sink')).length === 0, 'guard: harvest through an atelier/ link into the plugin exits 2', [r.out, readdirSync(join(INST, 'sink'))]);
r = inst(['note', '--kind', 'kit', '--ref', 'x', '--text', 'y'], P2);
ok(refused(r) && readdirSync(join(INST, 'sink')).length === 0, 'guard: note through an atelier/ link into the plugin exits 2', r.out);
r = inst(['profile', 'knows', 'x', '1', '--profile', join(P2, 'atelier', 'learner.json')], P2);
ok(refused(r) && readdirSync(join(INST, 'sink')).length === 0, 'guard: a --profile path through a link into the plugin exits 2', r.out);
symlinkSync(join(INST, 'sink'), join(P2, 'films2'));
r = inst(['new', 'viaLink', '--dir', join(ROOT, 'proj-new')], P2);
ok(r.code === 0 && existsSync(join(ROOT, 'proj-new', 'films', 'viaLink.js')), 'guard: fable new in a plain project still works', r.out);
/* 3. one file is the link: the journal of a real out/<id>/ points at a plugin file; a link to a file that does not exist yet */
const P3 = join(ROOT, 'proj3'), readme = sha(join(INST, 'README.md'));
mkdirSync(join(P3, 'films'), { recursive: true }); writeFileSync(join(P3, 'films', 'probe.js'), STUB);
mkdirSync(join(P3, 'out', 'probe'), { recursive: true }); symlinkSync(join(INST, 'README.md'), join(P3, 'out', 'probe', 'run.jsonl'));
r = inst(['plan', 'probe'], P3);
ok(refused(r) && sha(join(INST, 'README.md')) === readme, 'guard: a run.jsonl that is a link to a plugin file is not appended to', r.out);
rmSync(join(P3, 'out'), { recursive: true, force: true });
mkdirSync(join(P3, 'out', 'probe', 'stills'), { recursive: true }); symlinkSync(join(INST, 'README.md'), join(P3, 'out', 'probe', 'stills', 'shot-01-b1.png'));
r = inst(['check', 'probe'], P3);
ok(refused(r) && sha(join(INST, 'README.md')) === readme, 'guard: a still that is a link to a plugin file is not written over', r.out);
mkdirSync(join(P3, 'series'), { recursive: true }); symlinkSync(join(INST, 'planted.js'), join(P3, 'series', 'dang-shared.js'));
r = inst(['series', 'init', 'dang', '--topic', 't', '--parts', 'a|b'], P3);
ok(refused(r) && !existsSync(join(INST, 'planted.js')) && !existsSync(join(P3, 'series', 'dang.json')), 'guard: a link to a plugin file that does not exist yet is not created through (and nothing is half made)', r.out);
ok(tree(INST).join('\n') === instBefore, 'guard: the plugin copy has the same files after every refused command', tree(INST).filter((f) => !instBefore.includes(f)));
/* 4. the viz-os home: a direct path, a link into it, and $VIZOS_HOME */
const vzRefused = (q) => q.code === 2 && /refusing to write inside the viz-os home/.test(q.out) && /read-only/.test(q.out);
r = inst(['note', '--kind', 'kit', '--ref', 'x', '--text', 'y', '--notes', VY], P3);
ok(vzRefused(r) && sha(VY) === ysha, 'guard: note --notes ~/.viz-os/learner.yaml is refused; the YAML keeps its bytes', r.out);
symlinkSync(VZ, join(ROOT, 'vzlink'));
r = inst(['note', '--kind', 'kit', '--ref', 'x', '--text', 'y', '--notes', join(ROOT, 'vzlink', 'learner.yaml')], P3);
ok(vzRefused(r) && sha(VY) === ysha && statSync(VY).mtimeMs === ymt, 'guard: note --notes through a link into ~/.viz-os is refused; the YAML is untouched', r.out);
symlinkSync(VY, join(ROOT, 'notes-link.md'));
r = inst(['note', '--kind', 'kit', '--ref', 'x', '--text', 'y', '--notes', join(ROOT, 'notes-link.md')], P3);
ok(vzRefused(r) && sha(VY) === ysha, 'guard: a notes file that is itself a link to the YAML is refused', r.out);
r = inst(['profile', 'knows', 'x', '1', '--profile', join(ROOT, 'vzlink', 'learner.json')], P3);
ok(vzRefused(r) && readdirSync(VZ).length === 1, 'guard: a --profile path through a link into ~/.viz-os is refused', r.out);
symlinkSync(VZ, join(P3, 'atelier'));
r = inst(['note', '--kind', 'kit', '--ref', 'x', '--text', 'y'], P3);
ok(vzRefused(r) && readdirSync(VZ).length === 1, 'guard: note through an atelier/ link into ~/.viz-os is refused', r.out);
const VH = join(ROOT, 'vizhome'); mkdirSync(VH, { recursive: true });
r = inst(['note', '--kind', 'kit', '--ref', 'x', '--text', 'y', '--notes', join(VH, 'n.md')], P3, { VIZOS_HOME: VH });
ok(vzRefused(r) && readdirSync(VH).length === 0, 'guard: $VIZOS_HOME is protected too', r.out);
r = inst(['note', '--kind', 'kit', '--ref', 'x', '--text', 'y', '--notes', join(VH, 'n.md')], P3);
ok(r.code === 0 && existsSync(join(VH, 'n.md')), 'guard: the same path is a plain folder when $VIZOS_HOME does not name it', r.out);
ok(sha(VY) === ysha && statSync(VY).mtimeMs === ymt && readdirSync(VZ).length === 1, 'guard: ~/.viz-os is byte for byte the same after every command');
/* 5. the helper itself */
const SAFE = await import(pathToFileURL(join(PLUGIN, 'kit', 'tools', 'safe.mjs')).href);
const throwsSafe = (f, root) => { try { SAFE.assertSafeWritePath(f, root); } catch (e) { return e.constructor.name === 'UsageError' ? e.message : 'other: ' + e.message; } return null; };
ok(throwsSafe(join(P3, 'out', 'x', 'run.jsonl'), INST) === null && SAFE.realTarget(join(P3, 'no', 'such', 'f.txt')).endsWith(join('proj3', 'no', 'such', 'f.txt')), 'assertSafeWritePath: a plain project path passes; missing parts are kept');
ok(/inside the plugin folder/.test(throwsSafe(join(INST, 'out', 'x', 'run.jsonl'), INST) || '') && /inside the plugin folder/.test(throwsSafe(INST, INST) || ''), 'assertSafeWritePath: a path inside the plugin root, and the root itself, are refused');
ok(/inside the plugin folder/.test(throwsSafe(join(P2, 'out', 'deep', 'new', 'run.jsonl'), INST) || '') && SAFE.realTarget(join(P2, 'out', 'deep', 'f')) === join(SAFE.realTarget(INST), 'sink', 'deep', 'f'), 'assertSafeWritePath: the deepest existing folder is resolved, the rest is put back', SAFE.realTarget(join(P2, 'out', 'deep', 'f')));
symlinkSync(join(ROOT, 'loop-b'), join(ROOT, 'loop-a')); symlinkSync(join(ROOT, 'loop-a'), join(ROOT, 'loop-b'));
ok(/do not resolve/.test(throwsSafe(join(ROOT, 'loop-a', 'f.txt'), INST) || ''), 'assertSafeWritePath: a link loop is refused, not followed for ever');
ok(lstatSync(join(P2, 'series')).isSymbolicLink() && throwsSafe(join(PLUGIN, 'kit', 'x.js')) !== null, 'assertSafeWritePath: the default root is this plugin');

/* ------------------------------------------------------------------ helper discovery reads the film's own keys only */
const FM = await import(pathToFileURL(join(PLUGIN, 'kit', 'tools', 'film.mjs')).href);
const meta = (s) => JSON.stringify(FM.filmMeta(s));
ok(meta(`/* Brief. Palette: use: ['pink','violet']. series: 'ghost' */\n// use: ['nope.js']\nFable.film({ id: 'a', name: 'A', shots: [] });`) === '{"series":null,"use":[]}', 'filmMeta: use and series inside comments are not film keys', meta(`/* use: ['pink'] */ Fable.film({ id: 'a' });`));
ok(meta(`/* use: ['pink'] */\nFable.film({ id: 'a', series: 'pois', part: 1, use: ['lib/hero.js', "b.js"], shots: [{ id: 's', use: ['no.js'], series: 'inner', say: "use: ['str.js']" }] });`) === '{"series":"pois","use":["lib/hero.js","b.js"]}', 'filmMeta: the film keys count; a shot key, a string and a comment do not');
ok(meta(`Fable.film({ id: 'a', shots: [{ draw: function () { return { use: ['deep.js'] }; } }], 'use': 'one.js' /* use: ['c.js'] */ });`) === '{"series":null,"use":["one.js"]}', 'filmMeta: a quoted key, a single string, a key after nested code');
ok(meta(`var FILM = { id: 'a', series: 'solo', use: ['z.js'] }; /* use: ['pink'] */\nFable.film(FILM);`) === '{"series":"solo","use":["z.js"]}', 'filmMeta: a film passed as a variable falls back to the source without its comments');
const SC0 = `a = 'http://x' + "/* no */"; // gone\nb /* gone\n too */ c`, SC1 = FM.stripComments(SC0);
ok(SC1.length === SC0.length && SC1.split('\n').length === 3 && SC1.startsWith(`a = 'http://x' + "/* no */"; `) && !/gone|too/.test(SC1) && /^b\s+$/.test(SC1.split('\n')[1]) && /^\s+c$/.test(SC1.split('\n')[2]), 'stripComments: comments become spaces (same length), strings and line breaks stay', SC1);
writeFileSync(join(PROJ, 'films', 'cmt.js'), `/* Brief: two inks, use: ['pink','violet']; series: 'ghost' */\n// use: ['lib/nope.js']\nFable.film({ id: 'cmt', name: 'Comment', shots: [] });\n`);
ok(JSON.stringify(FM.useFiles(FM.filmPaths(PROJ, 'cmt'))) === '[]', 'useFiles: a brief comment with use: [...] asks for no helper file', (() => { try { return FM.useFiles(FM.filmPaths(PROJ, 'cmt')); } catch (e) { return e.message; } })());

/* ------------------------------------------------------------------ hygiene, part 1: plan / check / strip / build never load the profile module */
const filmSrc = readFileSync(join(PLUGIN, 'kit', 'tools', 'film.mjs'), 'utf8');
ok(!/^import .*profile\.mjs/m.test(filmSrc) && /typeof o\.profile === 'string'[\s\S]{0,200}import\('\.\/profile\.mjs'\)/.test(filmSrc) && !/\.fable|learner\.json|FABLE_HOME/.test(filmSrc), 'film.mjs loads the profile only behind --profile');
console.log(`v3 cli: ${n - bad}/${n} ok`);
const n1 = n;

/* ------------------------------------------------------------------ part 2 (Chrome): hygiene, plan --profile, series / use helpers */
const { launch } = await import(pathToFileURL(join(PLUGIN, 'kit', 'tools', 'chrome.mjs')).href);
let chrome = true;
try { const b = await launch(); await b.close(); }
catch (e) { if (e && e.constructor && e.constructor.name === 'EnvError') { chrome = false; console.log(`v3 cli chrome part: skipped, no Chrome (${String(e.message).split('|')[0].trim()})`); } else throw e; }
if (chrome) {
  /* a broken ~/.fable/learner.json and $FABLE_HOME: plan must not read them */
  mkdirSync(join(HOME, '.fable'), { recursive: true });
  const good = readFileSync(PJ, 'utf8');
  writeFileSync(PJ, '{ broken json');
  mkdirSync(join(ROOT, 'broken'), { recursive: true }); writeFileSync(join(ROOT, 'broken', 'learner.json'), '{ broken');
  writeFileSync(join(PROJ, 'series', 'pois-shared.js'), "window.SERIES = { pois: { toy: [4, 1, 3], word: 'TILES' } };\n");
  mkdirSync(join(PROJ, 'lib'), { recursive: true });
  writeFileSync(join(PROJ, 'lib', 'hero.js'), "window.HERO = function (S, x, y) { Fable.look.block(S, x - 150, y - 150, 300, 300, { color: 'a2', seed: 'hero' }); };\n");
  writeFileSync(join(PROJ, 'films', 'ep1.js'), `Fable.film({ id: 'ep1', name: 'Episode one', series: 'pois', part: 1, use: ['lib/hero.js'], allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre'], shots: [{ id: 'a',
  draw: function (S, c) {
    c.part('hero', function () { window.HERO(S, 960, 480); });
    c.part('name', function () { Fable.look.label(S, window.SERIES.pois.word + ' ' + window.SERIES.pois.toy.length, 960, 760, { size: 60 }); });
  },
  beats: [{ say: 'The tiles from the series sit here.', show: ['hero', 'name'], focus: 'hero' }] }] });`);
  r = fable(['plan', 'ep1'], { FABLE_HOME: join(ROOT, 'broken') });
  ok(r.code === 0 && /plan ep1: 1 shots, 1 beats/.test(r.out) && !/profile/.test(r.out), 'plan never reads ~/.fable or $FABLE_HOME without --profile (both broken here)', r.out);
  r = fable(['check', 'ep1'], { FABLE_HOME: join(ROOT, 'broken') });
  ok(r.code === 0 && /check: \d+ ok, \d+ allow, 0 fail/.test(r.out), 'check runs a series film: the shared file and the use helper load before the film', r.out);
  writeFileSync(PJ, good);
  r = fable(['plan', 'ep1', '--profile', PJ]);
  ok(r.code === 0 && /profile: recall in 1 beat \(knows >= 2\): .*poisson/.test(r.out) && /build from zero: none/.test(r.out), 'plan --profile prints what to recall', r.out);
  const PJ1 = join(ROOT, 'learner-k1.json'), longConf = 'mixed up the rate of events with the count of events seen in one fixed window of time';
  writeFileSync(PJ1, JSON.stringify({ ...JSON.parse(good), knows: { rate: 1, window: 1, poisson: 2 }, confusions: [longConf, 'symbols used before they are explained', 'third one', 'fourth one'] }));
  r = fable(['plan', 'ep1', '--profile', PJ1]);
  ok(r.code === 0 && /profile: rebuild in 2–3 beats \(knows 1\): rate, window/.test(r.out), 'plan --profile lists knows 1 concepts to rebuild in 2–3 beats', r.out);
  const confLine = (r.out.match(/profile: answer on the picture: .*/) || [''])[0];
  ok(confLine.includes('"mixed up the rate of events with the count of events seen in one…"') && confLine.includes('"symbols used before they are explained"') && confLine.includes('"third one"') && !confLine.includes('fourth one') && /\(\+1 more\)/.test(confLine), 'plan --profile prints the first 3 confusions, each cut to 70 chars', confLine);
  writeFileSync(join(PROJ, 'films', 'ep2.js'), `Fable.film({ id: 'ep2', name: 'Two', use: ['lib/missing.js'], shots: [{ id: 'a', draw: function () {}, say: 'x y z' }] });`);
  r = fable(['plan', 'ep2']);
  ok(r.code === 1 && /use names lib\/missing\.js, not found/.test(r.out), 'a missing use file fails with a fix', r.out);
  writeFileSync(join(PROJ, 'films', 'ep4.js'), `/* Brief. Two inks: use: ['pink','violet'].  series: 'ghost' */
// use: ['lib/nope.js']
Fable.film({ id: 'ep4', name: 'Four', shots: [{ id: 'a', draw: function (S, c) { c.part('p', function () { Fable.look.label(S, 'FOUR', 960, 540, { size: 80 }); }); }, say: 'One word here.' }] });`);
  r = fable(['plan', 'ep4']);
  ok(r.code === 0 && /plan ep4: 1 shots, 1 beats/.test(r.out) && !/use names|not found/.test(r.out), 'plan: use: [...] inside a brief comment loads no helper (no "use names pink, not found")', r.out);
  writeFileSync(join(PROJ, 'films', 'ep3.js'), `Fable.film({ id: 'ep3', name: 'Three', series: 'solo', shots: [{ id: 'a', draw: function (S, c) { c.part('p', function () { Fable.look.label(S, 'SOLO', 960, 540, { size: 80 }); }); }, say: 'One word here.' }] });`);
  r = fable(['plan', 'ep3']);
  ok(r.code === 0, 'a series with no shared file still plans', r.out);
  console.log(`v3 cli chrome part: ${n - n1} checks`);
}

/* nothing written inside the plugin folder */
const after = snapshot(PLUGIN), changed = [...after].filter(([f, m]) => before.get(f) !== m).map(([f]) => f).concat([...before.keys()].filter((f) => !after.has(f)));
/* source files other people may be editing while this runs (kernel, looks, tests, docs) are left out; the rest must not change */
const mine = changed.filter((f) => !/[\\/]kit[\\/](looks|kernel)[\\/]|[\\/]test[\\/]|[\\/]agents[\\/]|[\\/]plugin-fable[\\/][^\\/]+\.md$/.test(f.replace(PLUGIN, '/plugin-fable')));
ok(!mine.length, 'nothing written, changed or removed inside the plugin folder', mine.slice(0, 5));
rmSync(ROOT, { recursive: true, force: true });
console.log(`v3 cli: ${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
