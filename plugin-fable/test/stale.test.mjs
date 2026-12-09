#!/usr/bin/env node
// Zero-stale regression gate (V4-FINAL-BLUEPRINT.md section 4).
// Pure Node, text + VM planLint only, under 1 s. Registered in test/smoke.sh.
//   node test/stale.test.mjs [<plugin dir>]      default: plugin-fable
// Exit 0 = no stale wording & all structural checks S1-S7 pass; exit 1 = failures.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';

const HERE = dirname(fileURLToPath(import.meta.url));
const PLUGIN = resolve(process.argv[2] || join(HERE, '..'));
const list = (dir, re) => (existsSync(join(PLUGIN, dir)) ? readdirSync(join(PLUGIN, dir)).filter((f) => re.test(f)).map((f) => join(dir, f)) : []);

/* A: files an agent reads as guidance or copies from (including README.md). G: A minus README.md (for bare "gemini" harness mention).
   B: tool files whose strings reach the agent as output. V: voice provider & player files scanned for vendor names.
   C: in-repo teaching references (absent when the plugin is installed alone: then skipped). */
const A = ['SKILL.md', 'AUTHOR.md', 'ADV.md', 'README.md', ...list('agents', /\.md$/), 'kit/template/film.js', ...list('examples', /\.(js|md)$/)];
const G = ['SKILL.md', 'AUTHOR.md', 'ADV.md', ...list('agents', /\.md$/), 'kit/template/film.js', ...list('examples', /\.(js|md)$/)];
const B = ['bin/fable', 'kit/tools/film.mjs', 'kit/tools/plan.mjs', 'kit/kernel/film.js'];
const V = ['kit/tools/voice.mjs', ...list('kit/tools/providers', /\.(mjs|md)$/), 'kit/film.html'];
const C = ['../reference/README.md', ...list('../reference/teaching', /\.md$/)];

/* 20 phrase rules (no ban-line exemptions). */
const RULES = [
  ['booksCall', /the books call/i, 'ABC', 'v1 term bridge'],
  ['middleStep', /middle (arithmetic )?(or logic )?step|spoken aloud|every middle step/i, 'ABC', 'v1 arithmetic recital rule'],
  ['v1Cadence', /about 7 words|about 3 s\b|1\s*(–|-|to)\s*2 short|3\.\.28 words|<= 22 words/i, 'ABC', 'v1/v3 beat length'],
  ['v1Story', /most people guess|concrete paradox|wrong guess|here is the trick/i, 'ABC', 'v1 opener / riddle framing'],
  ['recital', /eight times three|divided by six is two|shared across/i, 'A', 'digit recital sample'],
  ['nickname', /gap from the average|helper spark|bottom crowd|packedness/i, 'ABC', 'v1 nickname sample'],
  ['legacyPause', /pause:\s*'(short|breath)'|\((0\.7|1\.3|1\.7) s\)|short\|land\|breath/, 'AB', 'v1 pause names and seconds'],
  ['numPause', /pause:\s*\d/, 'A', 'numeric pause in a guide, template or example'],
  ['legacyThink', /think:\s*2(\.\d+)?(?!\d)|2\.0\.\.2\.5|2\.27\.\.2\.77/, 'AB', 'v1/v3 think length'],
  ['legacyGap', /0\.55 s|0\.82 s|2\.77 s|2\.5 s`? max gap|capped at `2\.5 s`/, 'AB', 'v1/v3 gap constants'],
  ['legacySize', /30\.\.95|12\.\.32|20 ?% silence/, 'AB', 'v1/v3 film size and silence quota'],
  ['lookId', /\briso\b/i, 'A', 'internal look id in agent-facing text (say Overprint / day)'],
  ['lookIdOut', /Look \$\{LOOK\}|one look only \(riso\)/, 'B', 'internal look id printed to the agent'],
  ['briefKey', /hook, wrong,/, 'A', 'v1 brief key'],
  ['model', /teaching model/i, 'A', 'v1 example named as the model'],
  ['version', /\bin v[1-3]\b|\bv[1-3] (cadence|style|examples?)\b/i, 'A', 'version history in a guide'],
  ['vendorVoice', /\b(gemini|gem-audio)\b/i, 'GBCV', 'vendor TTS name inside agent guide, tool, provider, player, or film'],
  ['vendorVoiceDoc', /\bgem-audio\b|\bgemini[\w.-]*tts\b/i, 'A', 'vendor TTS name in plugin README'],
  ['providerFlag', /\b(voice-provider|voice-cmd)\b/i, 'A', 'opt-in voice flag in agent guide, README, or film'],
  ['advOptIn', /opt-in (page for )?`adv`|`ADV\.md` only (when|if)|only (when|if) asked for `adv`|only if `adv`|if `adv` was asked|\badv mode\b|standard mode/i, 'A', 'ADV.md as an opt-in page or mode: it is the default craft for real things'],
];

let hits = 0;
const perFile = new Map();
const fail = (where, rule, msg) => {
  hits++;
  perFile.set(where, (perFile.get(where) || 0) + 1);
  console.log(`${where}  [${rule}]  ${msg}`);
};

for (const [set, files] of [['A', A], ['G', G], ['B', B], ['C', C], ['V', V]]) {
  for (const rel of files) {
    const abs = join(PLUGIN, rel);
    if (!existsSync(abs)) continue;
    readFileSync(abs, 'utf8').split('\n').forEach((line, i) => {
      for (const [rule, re, sets] of RULES) {
        if (!sets.includes(set) || !re.test(line)) continue;
        const m = line.match(re);
        fail(`${rel}:${i + 1}`, rule, m[0]);
      }
    });
  }
}

/* ------------------------------------------------------------------ Structural checks S1-S7 */
function loadKernel() {
  const ctx = { window: { Fable: { geo: { box: (x, y, w, h) => ({ x, y, w, h }) }, hash: (s) => s.length } } };
  ctx.Fable = ctx.window.Fable;
  for (const f of ['kit.js', 'film.js']) runInNewContext(readFileSync(join(PLUGIN, 'kit', 'kernel', f), 'utf8'), ctx);
  return { ctx, F: ctx.window.Fable };
}

const { planLint, RANGE } = await import(pathToFileURL(join(PLUGIN, 'kit', 'tools', 'plan.mjs')).href);
const { DEFAULT_VOICE, DEFAULT_SPEED, VOICE_VER } = await import(pathToFileURL(join(PLUGIN, 'kit', 'tools', 'voice.mjs')).href);
const { F: FK } = loadKernel();
const authorSrc = readFileSync(join(PLUGIN, 'AUTHOR.md'), 'utf8');
const templateSrc = readFileSync(join(PLUGIN, 'kit', 'template', 'film.js'), 'utf8');

/* S1: AUTHOR.md pause sentences match ADAPTIVE_PAUSES / think clamp; plan.mjs & film.mjs FIX carry no bare RANGE copy */
{
  const pauseVals = new Set([...Object.values(FK.filmAdaptivePauses), FK.filmTiming.thinkMin, FK.filmTiming.thinkMax].map((v) => v.toFixed(2)));
  const pauseLine = authorSrc.split('\n').find((l) => l.startsWith('**Voice settings'));
  if (!pauseLine) fail('AUTHOR.md', 'S1', 'missing "**Voice settings" pause paragraph');
  else {
    const matches = pauseLine.match(/\b\d+\.\d{2}\s*s\b/g) || [];
    if (!matches.length) fail('AUTHOR.md', 'S1', 'no N.NN s pause numbers found in pause paragraph');
    for (const m of matches) {
      const num = parseFloat(m).toFixed(2);
      if (!pauseVals.has(num)) fail('AUTHOR.md', 'S1', `pause value "${m}" not in ADAPTIVE_PAUSES or think clamp (${[...pauseVals].join(', ')})`);
    }
  }
  const planSrc = readFileSync(join(PLUGIN, 'kit', 'tools', 'plan.mjs'), 'utf8');
  const barePlan = planSrc.split('\n').filter((l) => /\badd\(/.test(l) && /(?:\b24\b|\b13\b|\b75\b|\b600\b)/.test(l));
  for (const l of barePlan) fail('kit/tools/plan.mjs', 'S1', `bare RANGE number in hint: ${l.trim()}`);
  const filmToolSrc = readFileSync(join(PLUGIN, 'kit', 'tools', 'film.mjs'), 'utf8');
  for (const key of ['sayLength', 'staticBeat', 'filmSize']) {
    const line = filmToolSrc.split('\n').find((l) => new RegExp(`^\\s*${key}:`).test(l));
    if (!line || !line.includes('RANGE.')) fail('kit/tools/film.mjs', 'S1', `FIX.${key} must interpolate RANGE.*`);
  }
}

/* S2: brief keys in kit/template/film.js equal brief keys in AUTHOR.md (pins matters) */
{
  const mAuth = authorSrc.match(/\*\*The brief\*\*[\s\S]*?```\n([\s\S]*?)\n```/);
  const authKeys = mAuth ? mAuth[1].split('\n').map((l) => (l.match(/^([a-z]+):/) || [])[1]).filter(Boolean) : [];
  const mTpl = templateSrc.match(/BRIEF \(AUTHOR\.md section 2\):\s*([^:]+):/);
  const tplKeys = mTpl ? mTpl[1].split(',').map((s) => s.trim()).filter(Boolean) : [];
  if (!authKeys.includes('matters')) fail('AUTHOR.md', 'S2', 'brief keys missing "matters"');
  if (authKeys.join(',') !== tplKeys.join(',')) {
    fail('kit/template/film.js', 'S2', `template brief keys [${tplKeys.join(', ')}] != AUTHOR.md [${authKeys.join(', ')}]`);
  }
}

/* S3: planLint on kit/template/film.js (filmSize exempt) and every examples/*.js -> 0 fail, 0 warn */
{
  const checkFilm = (rel, src, id, exemptFilmSize) => {
    const { ctx, F } = loadKernel();
    runInNewContext(src, ctx);
    const info = F.filmInfo(id, {});
    const res = planLint(info, info.allow || []);
    for (const p of res.problems) {
      if (p.sev === 'allow') continue;
      if (exemptFilmSize && p.rule === 'filmSize') continue;
      fail(rel, `S3:${p.rule}`, `${p.at} ${p.sev.toUpperCase()} ${p.msg}`);
    }
  };
  checkFilm('kit/template/film.js', templateSrc.replaceAll('__ID__', 'tpl').replaceAll('__TITLE__', 'Template'), 'tpl', true);
  for (const rel of list('examples', /\.js$/)) {
    const id = rel.split('/').pop().slice(0, -3);
    checkFilm(rel, readFileSync(join(PLUGIN, rel), 'utf8'), id, false);
  }
}

/* S4: kit/film.html defaults match voice.mjs DEFAULT_VOICE, DEFAULT_SPEED, VOICE_VER */
{
  const html = readFileSync(join(PLUGIN, 'kit', 'film.html'), 'utf8');
  const hVoice = (html.match(/L\.voice \|\| '([^']+)'/) || [])[1];
  const hSpeed = +(html.match(/L\.speed != null \? L\.speed : ([\d.]+)/) || [])[1];
  const hVer = +(html.match(/wantVer = (\d+)/) || [])[1];
  if (hVoice !== DEFAULT_VOICE) fail('kit/film.html', 'S4', `default voice ${hVoice} != ${DEFAULT_VOICE}`);
  if (hSpeed !== DEFAULT_SPEED) fail('kit/film.html', 'S4', `default speed ${hSpeed} != ${DEFAULT_SPEED}`);
  if (hVer !== VOICE_VER) fail('kit/film.html', 'S4', `wantVer ${hVer} != ${VOICE_VER}`);
}

/* S5: doc line & byte ceilings */
{
  const checkCap = (rel, maxLines, maxBytes) => {
    const buf = readFileSync(join(PLUGIN, rel));
    const lines = buf.toString('utf8').split('\n').length - (buf.toString('utf8').endsWith('\n') ? 1 : 0);
    if (lines > maxLines) fail(rel, 'S5', `${lines} lines > ${maxLines}`);
    if (maxBytes != null && buf.length > maxBytes) fail(rel, 'S5', `${buf.length} bytes > ${maxBytes}`);
  };
  checkCap('SKILL.md', 69, 4700);
  checkCap('AUTHOR.md', 340, 32768);
  checkCap('ADV.md', 150, 9500);
  checkCap('agents/fable-critic.md', 60, null);
}

/* S6: sync-examples.mjs deleted; legacy teaching-style.md archived when repo reference/ present */
{
  if (existsSync(join(PLUGIN, 'kit', 'tools', 'sync-examples.mjs'))) {
    fail('kit/tools/sync-examples.mjs', 'S6', 'retired dev tool must be deleted');
  }
  if (existsSync(join(PLUGIN, '..', 'reference', 'teaching', 'teaching-style.md'))) {
    fail('../reference/teaching/teaching-style.md', 'S6', 'retired teaching-style.md must be archived out of reference/teaching/');
  }
}

/* S7: modes. Film lengths in the guides equal RANGE.secs or RANGE.quick; SKILL.md carries the default ADV.md read rule and the quick key */
{
  const full = `${RANGE.secs.join('..')} s`, quick = `${(RANGE.quick || []).join('..')} s`;
  for (const rel of ['SKILL.md', 'AUTHOR.md', 'README.md']) {
    const src = readFileSync(join(PLUGIN, rel), 'utf8');
    for (const m of src.match(/\b\d{2,3}\.\.\d{2,4} s\b/g) || []) if (m !== full && m !== quick) fail(rel, 'S7', `film length "${m}" is neither ${full} nor ${quick}`);
  }
  if (!authorSrc.includes(quick) || !authorSrc.includes("mode: 'quick'")) fail('AUTHOR.md', 'S7', `missing the Quick contract (mode: 'quick', ${quick})`);
  const skill = readFileSync(join(PLUGIN, 'SKILL.md'), 'utf8');
  const readLine = skill.split('\n').find((l) => l.startsWith('**Read once')) || '';
  if (!/`ADV\.md`/.test(readLine) || !/real thing/.test(readLine) || !/`adv`/.test(readLine)) fail('SKILL.md', 'S7', 'the Read once line must give the default ADV.md rule (a real thing) and the `adv` alias');
  if (!skill.includes("mode: 'quick'")) fail('SKILL.md', 'S7', "missing mode: 'quick'");
  if (/^Read this only/m.test(readFileSync(join(PLUGIN, 'ADV.md'), 'utf8'))) fail('ADV.md', 'S7', 'ADV.md opens as an opt-in page');
}

console.log('---');
for (const [f, n] of perFile) console.log(`${String(n).padStart(4)}  ${f}`);
console.log(hits === 0 ? 'stale: PASS (0 hits, S1-S7 ok)' : `stale: FAIL (${hits} hits in ${perFile.size} files)`);
process.exit(hits === 0 ? 0 : 1);
