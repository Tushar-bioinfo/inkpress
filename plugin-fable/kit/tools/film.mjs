// Fable plugin engine: plan, check (beat stills + lint + sheets), still, strip (mid-motion frames, one or many shots on one
// warm Chrome), build (voice -> mp4 -> proof). A film's `series` / `use` helper scripts load before the film (useFiles).
// Project layout: <dir>/films/<id>.js in, <dir>/out/<id>/ out. Nothing is written inside the plugin folder: every command
// asks tools/safe.mjs before its first write (a project inside the plugin, or an out/ link that leads there, exits 2).
// Every command appends one line to out/<id>/run.jsonl (the run journal: what ran, how long, which rules fired).
// One look only: riso (Overprint). Speed: persistent warm Chrome workers, cached backs, identical frames linked.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync, linkSync, statSync, readdirSync, rmSync, copyFileSync, renameSync, cpSync, realpathSync, openSync, writeSync, closeSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { cpus, homedir } from 'node:os';
import { join, dirname, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch, tempDir, dropTemp, killAll, trackProc, onCleanup, EnvError, TMP, temps } from './chrome.mjs';
import { planLint, LEAN, RANGE } from './plan.mjs';
import { speak, freshDurations, voiceMissing, resolveVoiceProvider } from './voice.mjs';
import { proofImage, pickMoments } from './proof.mjs';
import { assertSafeTree, assertSafeWritePath } from './safe.mjs';

export const KIT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const LOOK = 'riso';
const FPS = 30, SHEET_PAGE = 24, MAX_LINES = 40, CRF = 18;   /* quality first: no size limit unless --max-mb asks for one */

export class FilmError extends Error {}
export class UsageError extends Error {}
const pad2 = (n) => String(n).padStart(2, '0');
const asList = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const defaultWorkers = () => Math.max(1, Math.min(4, cpus().length - 2));
export const show = (p) => { const r = relative(process.cwd(), p); return r && !r.startsWith('..') && !isAbsolute(r) ? r : p; };

/* --cloud: where the Cloud Run frame renderer lives (the viz-vid tool render-cloud.mjs). Not part of this plugin. */
function cloudTool() {
  const env = process.env.FABLE_CLOUD_RENDER;
  if (env) { if (existsSync(env)) return env; throw new EnvError(`FABLE_CLOUD_RENDER points to no file (${env}) | fix: set it to render-cloud.mjs, or drop --cloud`); }
  try {
    const p = join(dirname(realpathSync(join(homedir(), '.claude', 'skills', 'cloud-render', 'SKILL.md'))), '..', '..', 'tools', 'render-cloud.mjs');
    if (existsSync(p)) return p;
  } catch {}
  throw new EnvError('--cloud needs the cloud render tool (render-cloud.mjs) | fix: set FABLE_CLOUD_RENDER=<path to render-cloud.mjs>, or drop --cloud');
}
function runLive(cmd, args, onLine) {
  return new Promise((res, rej) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    trackProc(p);
    let tail = '';
    const take = (d) => { tail = (tail + d).slice(-6000); String(d).split('\n').forEach((l) => l.trim() && onLine && onLine(l.trim())); };
    p.stdout.on('data', take); p.stderr.on('data', take);
    p.on('error', (e) => rej(new EnvError(`${cmd}: ${e.message}`)));
    p.on('close', (code) => (code === 0 ? res(tail) : rej(Object.assign(new Error(`${cmd} failed (${code}): ${tail.trim().split('\n').slice(-3).join(' / ')}`), { code }))));
  });
}

function rejectLook(o) {
  if (o && o.look != null) throw new UsageError('--look is not supported: one look only (Overprint) | fix: remove --look');
}
function numOpt(v, name, min, max, intOnly) {
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || (intOnly && !Number.isInteger(n)) || n < min || n > max) {
    throw new UsageError(`--${name} "${v}" must be ${intOnly ? 'an integer' : 'a number'} ${min}..${max} | fix: pass --${name} within ${min}..${max}`);
  }
  return n;
}

/* ------------------------------------------------------------------ run journal: out/<id>/run.jsonl
   One JSON line per command, appended in one write (O_APPEND), so parallel commands never mix lines. Fields:
   ts, cmd, film, wallSec, filmSha256, exitCode, planFail, planWarn, checkOk, checkAllow, checkFail, checkWarn,
   rulesFired [{ at, sev, rule }], images [paths from the project folder], only (when the command took a part of the film).
   No line when the film file does not exist (there is no project to log into). A journal that cannot be written never fails a command. */
let JR = null;
const note = (o) => { if (JR) Object.assign(JR, o); };
function noteRules(list) {
  if (!JR) return;
  for (const p of list) if (!JR.rulesFired.some((r) => r.at === p.at && r.sev === p.sev && r.rule === p.rule)) JR.rulesFired.push({ at: p.at, sev: p.sev, rule: p.rule });
}
const noteImage = (fp, png) => { if (JR) JR.images.push(relative(fp.dir, png)); };
function noteTally(byBeat, keys) {
  const t = tally(byBeat, keys);
  note({ checkOk: t.ok, checkAllow: t.allow, checkFail: t.fail, checkWarn: t.warn });
  return t;
}
function journaled(cmd, fn) {
  return async function (fp, ...rest) {
    /* before any write or mkdir: out/<id>/ (and every link already in it) and the journal must land outside the plugin
       folder and the viz-os home. A refusal exits 2 and writes nothing, not even the journal line. */
    assertSafeTree(fp.out);
    assertSafeWritePath(join(fp.out, 'run.jsonl'));
    const T0 = Date.now();
    let sha = null;
    try { sha = createHash('sha256').update(readFileSync(fp.file)).digest('hex'); } catch {}
    const jr = (JR = { planFail: null, planWarn: null, checkOk: null, checkAllow: null, checkFail: null, checkWarn: null, rulesFired: [], images: [], only: undefined });
    let code = 1;
    try { code = (await fn(fp, ...rest)) || 0; return code; }
    catch (e) { code = ['UsageError', 'EnvError', 'Usage'].includes(e && e.constructor && e.constructor.name) ? 2 : 1; throw e; }
    finally {
      JR = null;
      if (sha) try {
        mkdirSync(fp.out, { recursive: true });
        const line = JSON.stringify({ ts: new Date(T0).toISOString(), cmd, film: fp.id, wallSec: +((Date.now() - T0) / 1000).toFixed(2), filmSha256: sha, exitCode: code, ...jr }) + '\n';
        const fd = openSync(join(fp.out, 'run.jsonl'), 'a');
        try { writeSync(fd, line); } finally { closeSync(fd); }
      } catch {}
    }
  };
}

/* ------------------------------------------------------------------ hints */
export const FIX = {
  smallText: 'make it >= 40 px as seen (font size x camera zoom): bigger size or lean closer',
  tooManyWords: 'light <= 6 words (card 5): fade labels with focus, or cut words; numbers, math and the cells of an L.table are free (a table: <= 30 word cells lit, else draw its rows as parts and light a few)',
  crowded: '<= 5 top-level parts visible, <= 2 lit: hide old parts, or group names (dot:0..dot:5 = one)',
  offCentre: 'centre the lit parts, or lean on them: cam { on: <lit part>, fit: 0.6 }',
  tooSmall: 'lean on it (cam fit 0.6), or draw it 96+ px, or light it together with its neighbour',
  offStage: 'lit text must sit inside the safe margin: move it in, or zoom less',
  textOverlap: 'move one text, or hide the older part in this beat',
  textOnLine: 'a line runs through this text: move the text (or the line) clear, or hide that part in this beat. lint: false on the stroke only when the crossing is meant (a strike-through, a figure outline)',
  textNearLine: 'a line sits too close to this text: leave a clear gap of a quarter of the text height (10 to 30 px) around every name, number and formula, or move it to an empty region. A pointer that ends at the text and aims at it is fine',
  textSpill: 'the word is wider than its plate (a chip, a block or a table cell) | fix: drop w (a chip fits itself), widen the box or colW, cut the text, or size the plate from the same call with { measure: true }',
  textOnFigure: "a name or a formula sits on a drawn thing: move it to clear paper beside the thing and tie it with L.link. A mark that belongs on the thing (a maker's stamp, a number on a shirt) is drawn inside its L.figure function",
  saidNotShown: 'the voice names an action and the picture does not change during this beat: show it happen here (set the number that moves it, reveal the part that does it, or run the medium on c.now), or say what the still picture does show',
  lowContrast: "use a text role (ink, a1t) or pass on: '<role behind it>'",
  empty: 'draw at least one c.part; check the show / focus names',
  cutText: 'text cut by the frame edge: move it in, zoom less, or hide its part in this beat',
  edgeSliver: 'a faded part peeks in at the frame edge: hide it, or frame it fully',
  stackedParts: 'two parts with text sit on top of each other: hide the old one or move one',
  noFocus: '3+ parts visible and all lit: add focus',
  focusMissing: 'focus names no drawn part: check the name (prefix rule: "dot" names dot:0..)',
  camMissing: 'cam.on names no drawn part: check the name',
  noLean: "lean once in the scene: cam { on: '<part>', fit: 0.6 } (zoom >= 1.3), then cam: 'wide'",
  furnitureError: 'the look furniture threw: report it',
  sayLength: `keep each beat within ${RANGE.say} spoken words: split a longer thought across beats so the light keeps moving`,
  staticBeat: `more than ${RANGE.staticSec} s since the picture last changed: give the beat a show, hide, set, focus or cam so the light moves, or split the beat`,
  telegraphicRun: 'link sentences naturally out of the beat before instead of isolated short commands',
  unbridgedScene: 'open each new scene by linking back to what was just shown and stating the next question',
  staleLingo: 'use everyday global English plus real taught terms; avoid stock hype phrases, label-colon openers, or nicknames',
  sayRecital: 'show the arithmetic on screen and explain what the operation does instead of reciting raw calculations',
  termWithNew: 'show the visual element first in its own beat, then name its real term in the next beat',
  heavyReveal: 'reveal at most 5 new labels/numbers in one beat: split into atomic steps',
  opposingReveal: 'isolate Group A alone, then Group B alone, then combine both',
  eqDump: 'reveal the operation setup and its result in separate beats (at most one new "=" step per beat)',
  legacyPace: 'omit pace (or use pace: "adaptive") for automatic cognitive-load pauses',
  manyDrivers: 'one cause in a beat: set the 1 to 3 numbers the clause names and compute the rest from them, or split the beat',
  sayDigit: 'write numbers as spoken words: build it with Fable.kit.words(fmt(v, d))',
  camWords: 'avoid camera and presenter words ("here we see", "as shown", "on screen", "zoom in", "pan to", "cut to"); guide the eye to the thing instead ("look at the ...")',
  manyNew: 'bring at most 2 new top-level parts per beat: split the beat',
  filmSize: `a full film runs ${RANGE.secs[0]}..${RANGE.secs[1]} s (over that, make a series: fable series), a mode: 'quick' film ${RANGE.quick[0]}..${RANGE.quick[1]} s; never cut steps`,
  allowMany: 'allow is for one deliberate exception: fix the layout instead',
  firstCard: "open with a card: { id: 'card', card: true, say, draw: (S) => Fable.look.card(S, ['Title']) }",
  error: 'the draw threw: fix the line named in the message',
};
const AXIS_FIX = "axis text past the edge: narrow the box, pass x.at: 'under', or put the axes in their own c.part and focus elsewhere";
const fixOf = (x) => (typeof x.fix === 'string' ? x.fix : x.axis && (x.rule === 'cutText' || x.rule === 'offStage') ? AXIS_FIX : undefined);
const short = (s, n = 34) => { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
function detail(x) {
  return Object.keys(x).filter((k) => !['rule', 'b', 'mid', 'note', 'axis', 'fix'].includes(k)).map((k) => {
    const v = x[k];
    if (k === 'text' || k === 'other') return `"${short(v)}"`;
    if (Array.isArray(v)) return `${k}=${v.map((e) => (typeof e === 'string' ? short(e, 20) : e)).join(',')}`;
    if (typeof v === 'string' && k === 'list') return `"${short(v, 40)}"`;
    if (k === 'parts' && typeof v === 'string') return `${k}=${short(v, 90)}`;
    return `${k}=${typeof v === 'string' ? short(v, 40) : v}`;
  }).join(' ') + (x.mid ? ` (mid-beat${typeof x.mid === 'string' ? ', ' + x.mid : ''})` : '');
}

/* group problems of one block: same shot, rule and message -> one line with every beat label; fails first */
function groupProblems(list, verbose) {
  const groups = [];
  for (const p of list) {
    if (p.sev === 'allow' && !verbose) continue;
    const [lab, sh = lab] = p.at.split(' '), g = groups.find((x) => x.sh === sh && x.rule === p.rule && x.msg === p.msg && x.sev === p.sev && x.fix === p.fix);
    if (g) g.at.push(lab); else groups.push({ sh, rule: p.rule, msg: p.msg, sev: p.sev, fix: p.fix, at: [lab], one: p.at });
  }
  const rank = { fail: 0, warn: 1, allow: 2 };
  return groups.sort((a, b) => rank[a.sev] - rank[b.sev]);
}
function groupLine(g) {
  const at = g.at.length === 1 ? g.one : `${g.at.length > 4 ? g.at[0] + '..' + g.at[g.at.length - 1] + ' (' + g.at.length + ' beats)' : g.at.join(',')} ${g.sh}`;
  return `  ${at} ${g.sev.toUpperCase()} ${g.rule} ${g.msg} | fix: ${g.fix || FIX[g.rule] || 'see AUTHOR.md lint table'}`;
}

/* shared 40-line output budget per command */
class Out {
  constructor(max = MAX_LINES, verbose = false) { this.max = verbose ? Infinity : max; this.used = 0; this.verbose = !!verbose; }
  line(s) { console.log(s); this.used++; }
  blocks(blocks, reserve = 0) {
    const G = blocks.map((b) => ({ groups: groupProblems(b.list, this.verbose), keep: new Set(), tail: b.tail || [] }));
    const tailLines = G.reduce((a, g) => a + g.tail.length, 0);
    const needDrop = G.map((g) => g.groups.length > 0);
    let left = this.max === Infinity ? Infinity : Math.max(0, this.max - this.used - reserve - tailLines - needDrop.filter(Boolean).length);
    for (const sev of ['fail', 'warn', 'allow']) {
      const qs = G.map((g) => g.groups.filter((x) => x.sev === sev));
      for (let more = true; more && left >= 0;) {
        more = false;
        for (let k = 0; k < qs.length; k++) {
          if (!qs[k].length) continue;
          const g = G[k], rem = g.groups.length - (g.keep.size + 1);
          const cost = rem === 0 ? 0 : 1;
          if (left >= cost) {
            g.keep.add(qs[k].shift());
            needDrop[k] = rem > 0;
            left -= cost;
            more = true;
          }
        }
        if (left === 0 && !more) break;
      }
    }
    for (const g of G) {
      const drop = g.groups.length - g.keep.size;
      for (const x of g.groups) if (g.keep.has(x)) this.line(groupLine(x));
      if (drop > 0) this.line(`  +${drop} more problem lines (--verbose shows all)`);
      for (const t of g.tail) this.line(t);
    }
  }
}

/* ------------------------------------------------------------------ project + film page */
export function filmPaths(dir, id) {
  if (!/^[\w-]+$/.test(id || '')) throw new UsageError(`film id "${id}" must be letters, digits, - or _ | fix: use valid characters`);
  const file = join(dir, 'films', id + '.js');
  return { dir, id, file, out: join(dir, 'out', id) };
}
export function needFilm(fp) {
  if (!existsSync(fp.file)) throw new UsageError(`no film ${show(fp.file)} | fix: fable new ${fp.id}, or cp "$(fable example <name>)" films/ (project = cwd or --dir)`);
}
/* the source with every comment blanked to spaces (same length, line breaks kept); strings and template strings stay */
export function stripComments(src) {
  let out = '', i = 0;
  const n = src.length, blank = (s) => s.replace(/[^\n]/g, ' ');
  while (i < n) {
    const ch = src[i], nx = src[i + 1];
    if (ch === '/' && nx === '/') { let e = src.indexOf('\n', i); if (e < 0) e = n; out += blank(src.slice(i, e)); i = e; continue; }
    if (ch === '/' && nx === '*') { let e = src.indexOf('*/', i + 2); e = e < 0 ? n : e + 2; out += blank(src.slice(i, e)); i = e; continue; }
    if (ch === "'" || ch === '"' || ch === '`') {
      let j = i + 1;
      while (j < n && src[j] !== ch && (ch === '`' || src[j] !== '\n')) { if (src[j] === '\\') j++; j++; }
      j = Math.min(n, j + 1); out += src.slice(i, j); i = j; continue;
    }
    out += ch; i++;
  }
  return out;
}
/* the film's own `series` and `use`, read from the source (the film is not run yet): only the keys of the object
   given to Fable.film({ ... }) itself count. A comment (the brief on top of the file often quotes film keys), a string
   and a nested object (a shot, a beat) never do. A film built another way (Fable.film(obj)) falls back to the first
   `series:` / `use:` in the source with its comments removed. -> { series: '<slug>' | null, use: [paths] } */
export function filmMeta(src) {
  const s = stripComments(String(src)), meta = { series: null, use: [] };
  const STR = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/y, strs = (t) => (t.match(/'[^']*'|"[^"]*"/g) || []).map((q) => q.slice(1, -1).trim()).filter(Boolean);
  const take = (key, at) => {   /* the value that starts at `at`: a string, or (use) a list of strings */
    STR.lastIndex = at;
    const m = STR.exec(s);
    if (m) { const v = (m[1] ?? m[2]).trim(); if (key === 'series') { if (/^[\w-]+$/.test(v) && meta.series == null) meta.series = v; } else if (v) meta.use.push(v); return; }
    if (key === 'use' && s[at] === '[') { const e = s.indexOf(']', at); if (e > 0) meta.use.push(...strs(s.slice(at, e))); }
  };
  const open = /\bFable\s*\.\s*film\s*\(\s*\{/.exec(s);
  if (!open) {
    const sm = s.match(/\bseries\s*:\s*['"]([\w-]+)['"]/), um = s.match(/\buse\s*:\s*(\[[^\]]*\]|'[^']*'|"[^"]*")/);
    if (sm) meta.series = sm[1];
    if (um) meta.use.push(...strs(um[1]));
    return meta;
  }
  const KEY = /(['"]?)(series|use)\1\s*:\s*/y;
  let depth = 1, keyPos = true;   /* keyPos: the next token at depth 1 is a key (right after { or ,) */
  for (let i = open.index + open[0].length; i < s.length && depth > 0; i++) {
    const ch = s[i];
    if (depth === 1 && keyPos && /\S/.test(ch)) {
      KEY.lastIndex = i;
      const k = KEY.exec(s);
      if (k) { take(k[2], KEY.lastIndex); i = KEY.lastIndex - 1; keyPos = false; continue; }
      keyPos = false;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      let j = i + 1;
      while (j < s.length && s[j] !== ch) { if (s[j] === '\\') j++; j++; }
      i = j; continue;
    }
    if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) depth--;
    else if (ch === ',' && depth === 1) keyPos = true;
  }
  return meta;
}
/* helper scripts a film loads first (project paths): <dir>/series/<slug>-shared.js when the film says series: '<slug>' and
   that file exists, then each path in the film's use: [...] (filmMeta: the film's own keys, never a comment). */
export function useFiles(fp) {
  if (fp._use) return fp._use;
  let src = '';
  try { src = readFileSync(fp.file, 'utf8'); } catch { return (fp._use = []); }
  const out = [], meta = filmMeta(src);
  if (meta.series) { const f = join(fp.dir, 'series', `${meta.series}-shared.js`); if (existsSync(f)) out.push(f); }
  for (const rel of meta.use) {
    const f = isAbsolute(rel) ? rel : join(fp.dir, rel);
    if (!existsSync(f)) throw new FilmError(`the film's use names ${rel}, not found at ${show(f)} | fix: use takes project paths (series/<slug>-shared.js), or remove it`);
    if (!out.includes(f)) out.push(f);
  }
  return (fp._use = out);
}
const useParam = (urls) => (urls.length ? { use: urls.map((u) => u.replace(/,/g, '%2C')).join(',') } : {});
function filmUrl(fp, q = {}) {
  const use = useParam(useFiles(fp).map((f) => pathToFileURL(f).href));
  return pathToFileURL(join(KIT, 'film.html')).href + '?' + new URLSearchParams({ film: pathToFileURL(fp.file).href, f: fp.id, ...(process.env.FABLE_THEME ? { t: process.env.FABLE_THEME } : {}), shot: '1', ...use, ...q }).toString();
}
export async function openPage(b, fp, q = {}) {
  const pg = b.pg || (b.pg = await b.page());
  const res = await pg.goto(filmUrl(fp, { i: '0', p: '1', lint: '0', info: '1', ...q }));
  if (!res || res.error || !res.ok) throw new FilmError((res && res.error ? String(res.error).split('\n')[0] : 'film page gave no result').replace(/^Error: /, ''));
  return { pg, res };
}
/* film info with fresh audio durations set on the page (skips shot 0 draw via info=1) */
export async function loadFilm(b, fp, { silent = false, voiceProvider = null } = {}) {
  const { pg, res } = await openPage(b, fp, { info: '1' });
  const info0 = await pg.eval('__film.info()');
  const fr = silent ? { durations: {}, files: {}, stale: [], missing: [] } : freshDurations(fp.out, info0, voiceProvider);
  await pg.eval(`__film.setDurations(${JSON.stringify(fr.durations)})`);
  const info = await pg.eval('__film.info()');
  return { pg, res, info, fr, filmAllow: info.allow || [], look: res.theme };
}

export function pickShots(arg, shots) {
  if (arg == null) return shots.map((s) => s.i);
  const tokens = String(arg).split(',').map((x) => x.trim()).filter(Boolean);
  const valid = shots.map((s) => s.id).join(', ');
  if (!tokens.length) throw new UsageError(`--only: empty shot list (valid: ${valid}) | fix: pass shot numbers or ids`);
  const want = new Set();
  for (const w of tokens) {
    const s = /^\d+$/.test(w) ? shots[+w - 1] : shots.find((x) => x.id === w);
    if (!s) throw new UsageError(`--only: no shot "${w}" (1..${shots.length}; valid: ${valid}) | fix: pick from valid shot ids`);
    want.add(s.i);
  }
  return [...want].sort((a, b) => a - b);
}

/* ------------------------------------------------------------------ plan */
async function planRun(fp, o = {}) {
  rejectLook(o);
  needFilm(fp);
  const voiceProvider = resolveVoiceProvider(o);
  const out = new Out(MAX_LINES, o.verbose);
  const b = await launch();
  try {
    const { info, filmAllow } = await loadFilm(b, fp, { voiceProvider });
    const r = planLint(info, filmAllow);
    const showTable = !!o.table || (!o.brief && info.nbeats <= 30);
    if (showTable) for (const row of r.rows) out.line(row);
    const fails = r.problems.filter((p) => p.sev === 'fail').length, warns = r.problems.filter((p) => p.sev === 'warn').length;
    note({ planFail: fails, planWarn: warns }); noteRules(r.problems);
    const shortPrompt = !showTable && !o.brief;
    /* the learner profile is read only when --profile names it (cold runs stay clean) */
    let profLine = null;
    if (typeof o.profile === 'string') {
      const { profileHint } = await import('./profile.mjs');
      profLine = profileHint(o.profile);
    }
    const teach0 = r.problems.filter((p) => p.sev === 'warn' && TEACH_HINTS.includes(p.rule));
    const foldTeach = !o.verbose && teach0.length > TEACH_FOLD_AT;
    const listedPlan = foldTeach ? r.problems.filter((p) => !(p.sev === 'warn' && TEACH_HINTS.includes(p.rule))) : r.problems;
    const pauseSpan = r.stats.pauseMin != null ? `${r.stats.pauseMin.toFixed(2)}..${r.stats.pauseMax.toFixed(2)}s (${r.stats.thinkCount} think)` : 'none';
    const teachLine = `teach: words/beat median ${r.stats.medianWords} · flow ${r.stats.flowPct}% · pauses ${pauseSpan}${foldTeach ? '; ' + teachSummary(teach0) : ''}`;
    const tail = [
      ...(shortPrompt ? [`table: fable plan ${fp.id} --table`] : []),
      ...(profLine ? profLine.split('\n') : []),
      ...(r.stats.said ? [`shown: ${r.stats.shown} of ${r.stats.said} beats that name an action change the picture in that beat (show, hide or set)` +
        (r.stats.still.length ? `; decide what moves in: ${r.stats.still.slice(0, 12).join(' ')}${r.stats.still.length > 12 ? ' …' : ''}` : '')] : []),
      ...(r.stats.series ? [`series ${r.stats.series}${r.stats.part != null ? ' part ' + r.stats.part : ''}: fable series show ${r.stats.series} (terms taught before, open loops)`] : []),
      teachLine,
      `plan ${fp.id}: ${r.stats.shots} shots, ${r.stats.beats} beats, est ${r.stats.secs.toFixed(1)} s (voice ${r.stats.voiced}/${r.stats.beats}, breath ${r.stats.breathPct}%) | ${fails} fail, ${warns} warn`,
    ];
    out.blocks([{ list: listedPlan, tail }]);
    return fails ? 1 : 0;
  } finally { await b.close(); }
}
export const plan = journaled('plan', planRun);

/* ------------------------------------------------------------------ frame lint -> problems */
function lintProblems(l, shots) {
  const s = shots[l.i], at = `${pad2(l.i + 1)}.${l.m + 1} ${s.id}`, out = [];
  if (l.error) out.push({ at, sev: 'fail', rule: 'error', msg: short(String(l.error).split('\n')[0], 120) });
  for (const x of l.issues || []) out.push({ at, sev: 'fail', rule: x.rule, msg: detail(x), fix: fixOf(x) });
  for (const x of l.allowed || []) out.push({ at, sev: 'allow', rule: x.rule, msg: detail(x), fix: fixOf(x) });
  for (const x of l.warnings || []) if (x.rule !== 'sayLength') out.push({ at, sev: 'warn', rule: x.rule, msg: detail(x), fix: fixOf(x) });
  return out;
}
/* measured noLean: a fully picked scene with 3+ top-level parts and no beat at zoom >= 1.3 (plan noLean not already said) */
function leanProblems(lints, shots, picked, plannedRuns, filmAllow = []) {
  const runs = new Map();
  for (const l of lints) {
    if (!l || l.error || l.run == null) continue;
    const r = runs.get(l.run) || { top: new Set(), z: 1, scene: l.scene || l.id, last: l };
    (l.top || []).forEach((t) => r.top.add(t)); r.z = Math.max(r.z, l.camZ || 1); r.last = l;
    runs.set(l.run, r);
  }
  const out = [];
  for (const [k, r] of runs) {
    const runShots = shots.filter((s) => s.run === k);
    const all = runShots.every((s) => picked.includes(s.i));
    if (all && r.top.size >= 3 && r.z < LEAN && !plannedRuns.has(k) && !runShots.every((s) => s.card)) {
      const lastBeat = runShots[runShots.length - 1]?.beats[r.last.m];
      const allow = [...asList(filmAllow), ...runShots.flatMap((s) => asList(s.allow)), ...asList(lastBeat && lastBeat.allow)];
      out.push({
        at: `${pad2(r.last.i + 1)}.${r.last.m + 1} ${shots[r.last.i].id}`,
        sev: allow.includes('noLean') ? 'allow' : 'warn',
        rule: 'noLean',
        msg: `scene ${r.scene}: max zoom ${r.z.toFixed(2)} < ${LEAN}`,
      });
    }
  }
  return out;
}
function tally(problemsByBeat, keys) {
  const t = { ok: 0, allow: 0, fail: 0, warn: 0 };
  for (const k of keys) {
    const ps = problemsByBeat.get(k) || [];
    t[ps.some((p) => p.sev === 'fail') ? 'fail' : ps.some((p) => p.sev === 'warn') ? 'warn' : ps.some((p) => p.sev === 'allow') ? 'allow' : 'ok']++;
  }
  return t;
}
const FRAMING = ['offCentre', 'tooSmall'], FOLD_AT = 4;
const TEACH_HINTS = ['telegraphicRun', 'unbridgedScene', 'staleLingo', 'sayRecital', 'termWithNew', 'sayLength', 'heavyReveal', 'opposingReveal', 'eqDump'];
const TEACH_FOLD_AT = 3;
function teachSummary(list) {
  if (!list.length) return '';
  const parts = TEACH_HINTS.map((rule) => {
    const labs = [...new Set(list.filter((p) => p.rule === rule).map((p) => p.at.split(' ')[0]))];
    return labs.length ? `${rule} ${labs.length} (${labs.slice(0, 3).join(' ')}${labs.length > 3 ? ' …' : ''})` : '';
  }).filter(Boolean);
  return `hints: ${parts.join(', ')} (--verbose lists them)`;
}
function framingSummary(list, verbose) {
  if (!list.length) return '';
  const parts = FRAMING.map((rule) => {
    const labs = [...new Set(list.filter((p) => p.rule === rule).map((p) => p.at.split(' ')[0]))];
    return labs.length ? `${rule} ${labs.length} beat${labs.length > 1 ? 's' : ''} (${labs.slice(0, 4).join(' ')}${labs.length > 4 ? ' …' : ''})` : '';
  }).filter(Boolean);
  return `framing hints: ${parts.join(', ')}${verbose ? '' : ' (--verbose lists them)'} | fix: lean on the lit part (cam { on: <part>, fit: 0.6 }), centre it, or draw it 96+ px`;
}
function allowSummaryLine(list) {
  const seen = new Set(), items = [];
  for (const p of list) {
    if (p.sev !== 'allow') continue;
    const lab = p.at === 'film' ? 'film' : p.at.split(' ')[0];
    const tag = `${lab} ${p.rule}`;
    if (seen.has(tag)) continue;
    seen.add(tag); items.push(tag);
  }
  if (!items.length) return null;
  let line = 'allow: ';
  for (let i = 0; i < items.length; i++) {
    const next = (i ? ', ' : '') + items[i];
    if (line.length + next.length > 130) { line += ` ... +${items.length - i} more`; break; }
    line += next;
  }
  return line;
}

/* ------------------------------------------------------------------ storyboard sheet / tiles (drawn by Chrome) */
const escH = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export async function tiles(pg, items, outPng, title, o = {}) {
  const cols = Math.min(o.cols || 4, items.length), tw = o.tw || 480, gap = 14, W = cols * tw + (cols + 1) * gap;
  const html = `<!doctype html><meta charset="utf-8"><title>sheet</title><style>
    html,body{margin:0;background:#18141e;color:#f2eee8;font:20px/1.3 system-ui,"DejaVu Sans",sans-serif}
    body{width:${W}px} h1{font-size:20px;font-weight:600;margin:0;padding:${gap}px ${gap}px 0;opacity:.8}
    .g{display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:${gap}px;padding:${gap}px}
    img{width:${tw}px;height:${Math.round(tw * 9 / 16)}px;display:block}
    .h{display:flex;justify-content:space-between;gap:8px;font-size:18px;font-weight:700;margin-top:6px}
    .ok{color:#8fe3a0}.bad{color:#ff8f8f}.allow,.warn{color:#ffd479}.s{font-size:20px;margin-top:2px}.w{font-size:16px;color:#ffd479;opacity:.9}
    </style><h1>${escH(title)}</h1><div class="g">${items.map((it) => `<div><img src="${pathToFileURL(it.png).href}">
    <div class="h"><span>${escH(it.head)}</span><span class="${it.tag === 'OK' ? 'ok' : it.tag === 'FAIL' ? 'bad' : 'warn'}">${escH(it.tag || '')}</span></div>
    ${it.say != null ? `<div class="s">${escH(it.say || '(no voice)')}</div>` : ''}${it.warn ? `<div class="w">${escH(it.warn)}</div>` : ''}</div>`).join('')}</div>
    <script>Promise.all([...document.images].map((i) => i.decode().catch(() => 0))).then(() => { document.title = 'READY'; });</script>`;
  const d = tempDir('fable_sheet-'), hf = join(d, 'sheet.html');
  writeFileSync(hf, html);
  try {
    await pg.size(W, 200);
    await pg.goto(pathToFileURL(hf).href);
    const H = await pg.eval('Math.ceil(document.body.getBoundingClientRect().bottom)');
    await pg.size(W, H);
    const r = await pg.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: W, height: H, scale: 1 } });
    writeFileSync(outPng, Buffer.from(r.data, 'base64'));
    return [W, H];
  } finally { await pg.size(1920, 1080); dropTemp(d); }
}

/* ------------------------------------------------------------------ check */
async function checkRun(fp, o = {}) {
  rejectLook(o);
  needFilm(fp);
  const voiceProvider = resolveVoiceProvider(o);
  if (o.only != null) note({ only: String(o.only) });
  const W = numOpt(o.workers, 'workers', 1, 16, true) ?? defaultWorkers();
  const T0 = Date.now(), full = !o.only;
  const b0 = await launch(), bs = [b0];
  try {
    const { info, fr, filmAllow } = await loadFilm(b0, fp, { voiceProvider });
    const shots = info.shots, pick = pickShots(o.only, shots), stillsDir = join(fp.out, 'stills');
    mkdirSync(fp.out, { recursive: true });
    mkdirSync(stillsDir, { recursive: true });
    if (full) for (const f of readdirSync(stillsDir)) if (/^shot-\d+(-b\d+)?\.png$/.test(f)) rmSync(join(stillsDir, f));
    const jobs = [];
    for (const i of pick) for (const bt of shots[i].beats) jobs.push({ i, bt });
    const n = Math.max(1, Math.min(W, Math.ceil(jobs.length / 8))), per = Math.ceil(jobs.length / n);
    for (let k = 1; k < n; k++) bs.push(await launch());
    const res = new Array(jobs.length);
    await Promise.all(bs.map(async (b, k) => {
      if (k > 0) await loadFilm(b, fp, { voiceProvider });
      const pg = b.pg;
      for (let j = k * per; j < Math.min(jobs.length, (k + 1) * per); j++) {
        const { i, bt } = jobs[j], s = shots[i], png = join(stillsDir, `shot-${pad2(i + 1)}-b${bt.m + 1}.png`);
        let l;
        try {
          const bk = await pg.eval(`__film.backKey(${i})`);
          if (!bk.have) {
            const key = await pg.eval(`__film.showBack(${i})`), bpng = await pg.shot('png');
            await pg.eval(`__film.setBack(${JSON.stringify(key)}, "data:image/png;base64,${bpng.toString('base64')}")`);
          }
          await pg.eval(`__film.frame(${i}, null, { beat: ${bt.m} })`);
          writeFileSync(png, await pg.shot('png'));
          l = await pg.eval(`__film.lintBeat(${i}, ${bt.m})`);
        } catch (e) {
          if (e instanceof EnvError) throw e;
          l = { i, id: s.id, m: bt.m, nb: s.nb, error: e.message, issues: [], allowed: [], warnings: [] };
        }
        res[j] = { l, png };
      }
    }));
    for (let k = 1; k < bs.length; k++) await bs[k].close();

    const lints = [], items = [], rawProbs = [], keys = [];
    jobs.forEach(({ i, bt }, j) => {
      const { l, png } = res[j], s = shots[i], ps = lintProblems(l, shots), key = `${i}.${bt.m}`;
      lints.push(l); keys.push(key); rawProbs.push(...ps.map((p) => ({ ...p, key })));
      const tag = ps.some((p) => p.sev === 'fail') ? 'FAIL' : ps.some((p) => p.sev === 'warn') ? 'WARN' : ps.length ? 'ALLOW' : 'OK';
      items.push({ png, head: `${pad2(i + 1)}.${bt.m + 1} ${s.id}`, say: bt.say, tag, warn: [...new Set(ps.filter((p) => p.sev !== 'allow').map((p) => p.rule))].join(' ') });
    });

    const pr = planLint(info, filmAllow);
    const pickSet = new Set(pick), planProbs = pr.problems.filter((p) => p.at === 'film' || pickSet.has(parseInt(p.at, 10) - 1));
    const pf = planProbs.filter((p) => p.sev === 'fail').length, pw = planProbs.filter((p) => p.sev === 'warn').length;
    const planNoFocus = new Set(planProbs.filter((p) => p.rule === 'noFocus').map((p) => p.at));
    const plannedRuns = new Set(planProbs.filter((p) => p.rule === 'noLean' && p.run != null).map((p) => p.run));
    const leanProbs = leanProblems(lints, shots, pick, plannedRuns, filmAllow).map((p) => ({
      ...p,
      key: (() => { const [a, m] = p.at.split(' ')[0].split('.'); return `${+a - 1}.${+m - 1}`; })(),
    }));
    const probs = [...rawProbs.filter((p) => !(p.rule === 'noFocus' && planNoFocus.has(p.at))), ...leanProbs];
    const byBeat = new Map();
    for (const p of probs) { if (!byBeat.has(p.key)) byBeat.set(p.key, []); byBeat.get(p.key).push(p); }
    const t = noteTally(byBeat, keys);
    note({ planFail: pf, planWarn: pw }); noteRules(planProbs); noteRules(probs);

    const pages = Math.ceil(items.length / SHEET_PAGE), sheetOut = [];
    const sheetRx = full ? /^sheet-\d+\.png$/ : /^sheet-only-\d+\.png$/;
    for (const f of readdirSync(fp.out)) if (sheetRx.test(f)) rmSync(join(fp.out, f));
    for (let p = 0; p < pages; p++) {
      const png = join(fp.out, full ? `sheet-${p + 1}.png` : `sheet-only-${p + 1}.png`);
      await tiles(b0.pg, items.slice(p * SHEET_PAGE, (p + 1) * SHEET_PAGE), png, `${info.name} · page ${p + 1}/${pages} · ${items.length} stills`);
      sheetOut.push(show(png)); noteImage(fp, png);
    }

    const allowLine = allowSummaryLine([...planProbs, ...probs]);
    /* framing hints (offCentre, tooSmall) on more than FOLD_AT beats fold into the one scale line, so real problems
       (edgeSliver, saidNotShown, fails) are never pushed out of the 40-line budget; --verbose lists them one by one */
    const framing0 = probs.filter((p) => p.sev === 'warn' && FRAMING.includes(p.rule));
    const fold = !o.verbose && new Set(framing0.map((p) => p.key)).size > FOLD_AT, framing = fold ? framing0 : [];
    const teachAll = [...planProbs, ...probs].filter((p) => p.sev === 'warn' && TEACH_HINTS.includes(p.rule));
    const foldTeach = !o.verbose && teachAll.length > TEACH_FOLD_AT;
    const listedPlan = foldTeach ? planProbs.filter((p) => !(p.sev === 'warn' && TEACH_HINTS.includes(p.rule))) : planProbs;
    const listed = probs.filter((p) => !(fold && p.sev === 'warn' && FRAMING.includes(p.rule)) && !(foldTeach && p.sev === 'warn' && TEACH_HINTS.includes(p.rule)));
    const maxEqSteps = lints.reduce((mx, l) => Math.max(mx, (l && l.newEqSteps) || 0), 0);
    const pauseSpan = pr.stats.pauseMin != null ? `${pr.stats.pauseMin.toFixed(2)}..${pr.stats.pauseMax.toFixed(2)}s (${pr.stats.thinkCount} think)` : 'none';
    const teachLine = `teach: words/beat median ${pr.stats.medianWords} · flow ${pr.stats.flowPct}% · pauses ${pauseSpan} · eq steps max ${maxEqSteps}${foldTeach ? '; ' + teachSummary(teachAll) : ''}`;
    const out = new Out(MAX_LINES, o.verbose);
    out.blocks([
      { list: listedPlan, tail: [`plan: ${pf} fail, ${pw} warn`] },
      { list: listed, tail: [`check: ${t.ok} ok, ${t.allow} allow, ${t.fail} fail, ${t.warn} warn`] },
    ], 4 + (allowLine ? 1 : 0));
    if (allowLine) out.line(allowLine);
    out.line(teachLine);
    /* how big the lit thing is drawn, as a share of the frame (the larger of width and height): a feel for boldness */
    const spans = jobs.map(({ i }, j) => (shots[i].card || !lints[j] || !lints[j].box ? null : Math.min(1, Math.max(lints[j].box[2] / 1920, lints[j].box[3] / 1080)))).filter((v) => v != null).sort((x, y) => x - y);
    const fr0 = framingSummary(framing, o.verbose);
    if (spans.length >= 4) out.line(`scale: lit thing spans ${Math.round(spans[Math.floor(spans.length / 2)] * 100)} % of the frame at the median, ${spans.filter((v) => v < 0.25).length} of ${spans.length} beats under 25 % (examples: 53 to 72 %, 0 to 6 beats)${fr0 ? '; ' + fr0 : ''}`);
    else if (fr0) out.line(`scale: ${fr0}`);
    if (full) writeScript(fp, info, lints, info.shots.flatMap((s) => s.beats.map((bt) => ({ s, bt, at: bt.abs }))), info.total, 'fable check');
    const voiced = Object.keys(fr.durations).length;
    out.line(`sheets: ${sheetOut.join(' ')}${full ? '  script: ' + show(join(fp.out, 'script.md')) : ''}`);
    out.line(`stills: ${show(stillsDir)}/  (${items.length} beats, voice ${voiced}/${keys.length}${fr.stale.length ? ', ' + fr.stale.length + ' stale: run fable voice' : ''}) wall ${((Date.now() - T0) / 1000).toFixed(1)} s`);
    return pf + t.fail ? 1 : 0;
  } finally { await Promise.all(bs.map((b) => b.close())); }
}
export const check = journaled('check', checkRun);

/* ------------------------------------------------------------------ still */
/* '<shot>' or '<shot>.<beat>' -> [shot word, beat word or undefined] */
function shotSpec(spec, cmd, extra) {
  if (!spec) throw new UsageError(`usage: fable ${cmd} <id> <shot>[.<beat>] ${extra} | fix: pass shot id or number`);
  const parts = String(spec).split('.');
  if (parts.length > 2 || !parts[0]) throw new UsageError(`invalid shot spec "${spec}" (want <shot> or <shot>.<beat>) | fix: pass shot or shot.beat`);
  note({ only: String(spec) });
  return parts;
}
function pickBeat(sw, bw, shots) {
  const i = pickShots(sw, shots)[0], s = shots[i];
  if (bw !== undefined && (!/^\d+$/.test(bw) || +bw < 1 || +bw > s.nb)) {
    throw new UsageError(`shot ${s.id} has beats 1..${s.nb} | fix: pass ${s.id}.1..${s.id}.${s.nb}`);
  }
  return [i, s];
}
async function stillRun(fp, spec, o = {}) {
  rejectLook(o);
  needFilm(fp);
  const voiceProvider = resolveVoiceProvider(o);
  const pVal = numOpt(o.p, 'p', 0, 1, false);
  const [sw, bw] = shotSpec(spec, 'still', '[--p 0.5]');
  const b = await launch();
  try {
    const { pg, info } = await loadFilm(b, fp, { voiceProvider });
    const [i, s] = pickBeat(sw, bw, info.shots);
    const dir = join(fp.out, 'stills');
    mkdirSync(dir, { recursive: true });
    if (pVal !== undefined) {
      let png;
      if (bw !== undefined) {
        const m = +bw - 1, bt = s.beats[m], t = Math.min(s.dur, bt.start + pVal * bt.dur);
        png = join(dir, `still-${pad2(i + 1)}-b${m + 1}-p${pVal}.png`);
        await pg.eval(`__film.frame(${i}, null, { t: ${t} })`);
      } else {
        png = join(dir, `still-${pad2(i + 1)}-p${pVal}.png`);
        await pg.eval(`__film.frame(${i}, ${pVal})`);
      }
      writeFileSync(png, await pg.shot('png'));
      noteImage(fp, png);
      console.log(show(png));
      return 0;
    }
    const m = bw !== undefined ? +bw - 1 : s.nb - 1;
    const png = join(dir, `still-${pad2(i + 1)}-b${m + 1}.png`);
    await pg.eval(`__film.frame(${i}, null, { beat: ${m} })`);
    writeFileSync(png, await pg.shot('png'));
    const l = await pg.eval(`__film.lintBeat(${i}, ${m})`);
    const ps = lintProblems(l, info.shots);
    noteImage(fp, png); noteRules(ps); noteTally(new Map([['k', ps]]), ['k']);
    const out = new Out(MAX_LINES, o.verbose);
    out.blocks([{ list: ps }], 1);
    out.line(show(png));
    return ps.some((p) => p.sev === 'fail') ? 1 : 0;
  } finally { await b.close(); }
}
export const still = journaled('still', stillRun);

/* ------------------------------------------------------------------ strip: N mid-motion frames of a shot or a beat in ONE png
   fable strip <id> <shot>[.<beat>]         one strip (unchanged)
   fable strip <id> a,b.2,c                 one strip per spec, all on one warm Chrome, plus strip-multi.png (one row each)
   fable strip <id> --moving                every shot with a moving number (set), a thing that glides in (c.carry) or a
                                            picture that changes on the scene clock (c.now) inside a beat: one strip
                                            each plus strip-moving.png. A shot that only carries: its strip is the glide. */
async function stripFrames(pg, d, s, i, bt, n, tag, win) {
  const t0 = win ? win.t0 : bt ? bt.start : 0, span = win ? win.span : bt ? Math.min(bt.dur, s.dur - bt.start) : s.dur, items = [];
  for (let k = 0; k < n; k++) {
    const t = Math.min(s.dur, t0 + span * (k + 0.5) / n), png = join(d, `${tag}-f${k}.png`);
    await pg.eval(`__film.frame(${i}, null, { t: ${t} })`);
    writeFileSync(png, await pg.shot('png'));
    const at = [...s.beats].reverse().find((x) => x.start <= t + 1e-6) || s.beats[0];
    items.push({ png, head: `${pad2(i + 1)}.${at.m + 1} ${s.id} · frame ${k + 1}/${n}`, tag: `${t.toFixed(2)} s` });
  }
  return { items, span, what: win ? (win.beat ? `beat ${win.beat} of shot ${s.id}` : `the c.carry glide of shot ${s.id}`) : bt ? `beat ${bt.m + 1} of shot ${s.id}` : `shot ${s.id}` };
}
/* a shot moves when
   - a beat sets a number (set);
   - a thing glides in with c.carry: asked of the kernel right after the start of the shot and of each beat (0.05 s and
     0.15 s in), because the default glide is the first 1.2 s of the shot and has landed before any later sample;
   - its picture differs at two late moments of one beat (after the reveal fades and the camera settle): a medium or a
     motion on c.now.
   A shot whose only motion is a carry gets `win`: its strip is the glide itself, not the still seconds after it. */
const CARRY_AT = [0.05, 0.15], CARRY_S = 1.2;   /* CARRY_S = the kernel's EASE.cam, the length of a default c.carry */
async function movingShots(pg, shots) {
  const out = [];
  for (const s of shots) {
    if (s.card) continue;
    let why = s.beats.some((b) => (b.set || []).length) ? 'set' : null, win = null;
    if (!why) {
      let glide = null;
      for (const b of s.beats) {
        for (const dt of CARRY_AT) {
          const t = Math.min(s.dur, b.start + dt);
          if ((await pg.eval(`__film.carry(${s.i}, ${t})`)) > 0) { glide = b.start; break; }
        }
        if (glide != null) break;
      }
      let longNow = false, shortWin = null;
      for (const b of s.beats) {
        const end = Math.min(s.dur, b.start + b.dur), a = Math.max(b.start + 1.3, b.start + 0.55 * b.dur), z = end - 0.05;
        if (z - a < 0.2) {
          const t = Math.min(s.dur, b.start + b.dur / 2);
          const m0 = await pg.eval(`__film.mark(${s.i}, ${t})`);
          if (m0 !== (await pg.eval(`__film.mark(${s.i}, ${t}, 0.11)`)) || m0 !== (await pg.eval(`__film.mark(${s.i}, ${t}, 0.37)`))) {
            why = 'c.now';
            if (!shortWin) shortWin = { t0: b.start, span: Math.max(0.2, Math.min(b.dur, s.dur - b.start)), beat: b.m + 1 };
          }
          continue;
        }
        if ((await pg.eval(`__film.mark(${s.i}, ${a})`)) !== (await pg.eval(`__film.mark(${s.i}, ${z})`))) { why = 'c.now'; longNow = true; break; }
      }
      if (glide != null) {
        if (why) why = 'c.carry, c.now';
        else { why = 'c.carry'; win = { t0: glide, span: Math.max(0.2, Math.min(CARRY_S, s.dur - glide)) }; }
      } else if (why === 'c.now' && !longNow && shortWin) {
        win = shortWin;
      }
    }
    if (why) out.push({ s, why, win });
  }
  return out;
}
async function stripRun(fp, spec, o = {}) {
  rejectLook(o);
  needFilm(fp);
  const voiceProvider = resolveVoiceProvider(o);
  const n = numOpt(o.n, 'n', 2, 9, true) ?? 5;
  const many = !!o.moving || String(spec || '').includes(',');
  if (o.moving && spec) throw new UsageError('fable strip --moving finds the shots itself | fix: drop the shot spec, or drop --moving');
  if (!many) {
    const [sw, bw] = shotSpec(spec, 'strip', '[--n 5]  (or a,b.2,c  or --moving)');
    const b = await launch();
    const d = tempDir('fable_strip-');
    try {
      const { pg, info } = await loadFilm(b, fp, { voiceProvider });
      const [i, s] = pickBeat(sw, bw, info.shots);
      const bt = bw !== undefined ? s.beats[+bw - 1] : null;
      const { items, span, what } = await stripFrames(pg, d, s, i, bt, n, 'one');
      mkdirSync(fp.out, { recursive: true });
      const outPng = join(fp.out, `strip-${s.id}${bt ? '-b' + (bt.m + 1) : ''}.png`), tmp = join(d, 'strip.png');
      await tiles(pg, items, tmp, `${info.name} · ${what} · ${n} mid-motion frames, ${(span / n).toFixed(2)} s apart`, { cols: n <= 3 ? n : Math.ceil(n / 2), tw: 640 });
      moveFile(tmp, outPng);
      noteImage(fp, outPng);
      console.log(`${show(outPng)}  (${n} frames of ${what}, ${(span / n).toFixed(2)} s apart over ${span.toFixed(1)} s)`);
      return 0;
    } finally { await b.close(); dropTemp(d); }
  }
  /* many strips, one Chrome */
  const specs = o.moving ? null : String(spec).split(',').map((x) => x.trim()).filter(Boolean);
  if (specs) {
    if (!specs.length) throw new UsageError('fable strip: empty shot list | fix: pass a,b.2,c');
    for (const sp of specs) { const ps = sp.split('.'); if (ps.length > 2 || !ps[0]) throw new UsageError(`invalid shot spec "${sp}" (want <shot> or <shot>.<beat>) | fix: pass shot or shot.beat`); }
    note({ only: specs.join(',') });
  } else note({ only: '--moving' });
  const T0 = Date.now(), b = await launch(), d = tempDir('fable_strip-');
  try {
    const { pg, info } = await loadFilm(b, fp, { voiceProvider });
    let picks;
    if (specs) picks = specs.map((sp) => { const [sw, bw] = sp.split('.'); const [i, s] = pickBeat(sw, bw, info.shots); return { i, s, bt: bw !== undefined ? s.beats[+bw - 1] : null, why: null }; });
    else picks = (await movingShots(pg, info.shots)).map(({ s, why, win }) => ({ i: s.i, s, bt: null, why, win }));
    if (!picks.length) { console.log(`strip: no moving shots in ${fp.id} (no set, no c.carry glide, nothing changes on c.now inside a beat)`); return 0; }
    mkdirSync(fp.out, { recursive: true });
    const rows = [], lines = [], frs = [];
    for (let k = 0; k < picks.length; k++) frs.push(await stripFrames(pg, d, picks[k].s, picks[k].i, picks[k].bt, n, `r${k}`, picks[k].win));   /* every frame first: tiles() leaves the film page */
    for (let k = 0; k < picks.length; k++) {
      const { s, bt, why } = picks[k], fr = frs[k];
      const outPng = join(fp.out, `strip-${s.id}${bt ? '-b' + (bt.m + 1) : ''}.png`), tmp = join(d, `strip-${k}.png`);
      await tiles(pg, fr.items, tmp, `${info.name} · ${fr.what} · ${n} mid-motion frames, ${(fr.span / n).toFixed(2)} s apart`, { cols: n <= 3 ? n : Math.ceil(n / 2), tw: 640 });
      moveFile(tmp, outPng);
      noteImage(fp, outPng);
      rows.push(...fr.items.map((it, j) => (j === 0 ? { ...it, head: `${it.head}${why ? ' · ' + why : ''}` } : it)));
      lines.push(`${show(outPng)}  (${n} frames of ${fr.what}${why ? ', moves by ' + why : ''})`);
    }
    const sheet = join(fp.out, specs ? 'strip-multi.png' : 'strip-moving.png'), tmp = join(d, 'sheet.png');
    await tiles(pg, rows, tmp, `${info.name} · ${specs ? picks.length + ' strips' : picks.length + ' moving shots'} · ${n} frames each, one row per ${specs ? 'strip' : 'shot'}`, { cols: n, tw: n <= 5 ? 384 : 288 });
    moveFile(tmp, sheet);
    noteImage(fp, sheet);
    const keep = MAX_LINES - 2;
    for (const l of lines.slice(0, keep)) console.log(l);
    if (lines.length > keep) console.log(`  +${lines.length - keep} more strips in ${show(fp.out)}`);
    console.log(`${specs ? 'strips' : 'moving'}: ${show(sheet)}  (${picks.length} ${specs ? 'strip' : 'shot'}${picks.length === 1 ? '' : 's'} x ${n} frames, one Chrome, wall ${((Date.now() - T0) / 1000).toFixed(1)} s)`);
    return 0;
  } finally { await b.close(); dropTemp(d); }
}
export const strip = journaled('strip', stripRun);

/* ------------------------------------------------------------------ voice */
async function voiceRun(fp, o = {}) {
  rejectLook(o);
  needFilm(fp);
  const voiceProvider = resolveVoiceProvider(o);
  if (voiceProvider.kind === 'kokoro') {
    const miss = voiceMissing();
    if (miss.length) { console.log(`voice: missing ${miss.map((m) => m.what + (m.env ? ' (' + m.env + ')' : '')).join(', ')} | fix: fable doctor`); return 2; }
  }
  const b = await launch();
  let info;
  try { info = (await loadFilm(b, fp, { voiceProvider })).info; } finally { await b.close(); }
  const T0 = Date.now(), r = await speak(fp.out, info, voiceProvider);
  const tag = r.provider === 'command' ? `${r.profile} (${r.voice})` : `${r.voice} ${r.speed}`;
  console.log(`voice ${tag}: ${r.beats} beats, ${r.spoken} spoken, ${r.cached} cached, ${r.pruned} removed; ${r.seconds.toFixed(1)} s of voice; wall ${((Date.now() - T0) / 1000).toFixed(1)} s`);
  return 0;
}
export const voice = journaled('voice', voiceRun);

/* ------------------------------------------------------------------ script.md (the critic reads it) */
function writeScript(fp, info, lints, rows, total, by) {
  const esc = (x) => String(x == null ? '' : x).replace(/\|/g, '\\|');
  const camTxt = (c) => !c ? '' : c.wide ? 'wide' : c.point ? `[${c.point.join(', ')}]${c.z != null ? ' z ' + c.z : ''}` : `on ${c.keys.join('+')}${c.fit != null ? ' fit ' + c.fit : ''}${c.z != null ? ' z ' + c.z : ''}`;
  const lintOf = (i, m) => lints.find((l) => l && l.i === i && l.m === m) || {};
  const lookName = `Overprint (${info.theme === 'night' || info.theme === 'riso-night' ? 'night' : 'day'})`;
  const md = [`# ${info.name} — script`, '', `Look ${lookName}, ${info.mode === 'quick' ? 'mode quick, ' : ''}${info.shots.length} shots, ${rows.length} beats, ${total.toFixed(1)} s. Written by ${by}.`, '',
    '| shot | beat | at s | say | show | focus | cam | on screen |', '|---|---|---|---|---|---|---|---|',
    ...rows.map((c) => `| ${c.bt.m === 0 ? `${c.s.i + 1} ${esc(c.s.id)}${c.s.scene ? ' (' + esc(c.s.scene) + ')' : ''}` : ''} | ${c.bt.m + 1} | ${c.at.toFixed(1)} | ${esc(c.bt.say)} | ${esc((c.bt.show || []).join(', '))}${c.bt.hide && c.bt.hide.length ? ' −' + esc(c.bt.hide.join(', ')) : ''} | ${c.bt.focus === undefined ? '' : c.bt.focus === null ? 'all' : esc(c.bt.focus.join(', '))} | ${esc(camTxt(c.bt.cam))} | ${esc((lintOf(c.s.i, c.bt.m).screen || []).join(' · ')) || '—'} |`)].join('\n') + '\n';
  writeFileSync(join(fp.out, 'script.md'), md);
}

/* ------------------------------------------------------------------ build helpers */
function acquireLock(outDir, id) {
  mkdirSync(outDir, { recursive: true });
  const lockFile = join(outDir, '.lock');
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      writeFileSync(lockFile, String(process.pid) + '\n', { flag: 'wx' });
      const release = () => {
        try { if (readFileSync(lockFile, 'utf8').trim() === String(process.pid)) rmSync(lockFile, { force: true }); } catch {}
      };
      const dropClean = onCleanup(release);
      return () => { dropClean(); release(); };
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let pid = 0;
      try { pid = parseInt(readFileSync(lockFile, 'utf8').trim(), 10); } catch {}
      let alive = false;
      if (pid > 0 && pid !== process.pid) {
        try { process.kill(pid, 0); alive = true; } catch (ke) { if (ke.code === 'EPERM') alive = true; }
      } else if (!pid) {
        try { if (Date.now() - statSync(lockFile).mtimeMs < 2000) alive = true; } catch {}
      }
      if (alive) throw new EnvError(`another fable run is building ${id} (pid ${pid || 'starting'}) | fix: wait for it or remove ${show(lockFile)} if stale`);
      try { rmSync(lockFile, { force: true }); } catch {}
    }
  }
  throw new EnvError(`another fable run is building ${id} | fix: remove ${show(lockFile)}`);
}

function linkOrCopy(src, dst) {
  try { linkSync(src, dst); } catch { copyFileSync(src, dst); }
}

function moveFile(src, dst) {
  try { renameSync(src, dst); }
  catch (e) {
    if (e.code !== 'EXDEV') throw e;
    const tmp = `${dst}.tmp.${process.pid}`;
    copyFileSync(src, tmp);
    renameSync(tmp, dst);
    rmSync(src, { force: true });
  }
}

async function runCmd(cmd, args, o = {}) {
  return new Promise((res, rej) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    trackProc(p);
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err = (err + d).slice(-8000); });
    p.on('error', (e) => rej(new EnvError(`${cmd}: ${e.message} | fix: install ${cmd}`)));
    p.on('close', (code) => {
      if (code === 0) res(o.stderr ? err : out);
      else rej(new Error(`${cmd} failed (${code}): ${err.trim().split('\n').slice(-3).join(' / ')}`));
    });
  });
}

/* one static gain per build: lift the voice mix so its peak sits near -1.5 dBFS, never more than +4.5 dB */
export function staticGainDb(maxVolumeDb) {
  if (!Number.isFinite(maxVolumeDb)) return 0;
  return Math.round(Math.min(4.5, -1.5 - maxVolumeDb) * 10) / 10;
}

/* mix the beat wavs over silence into the wav out; with voice, measure the peak once and apply one static gain in a
   second clean pass (no limiter, no loudnorm). The raw beat wavs are never changed. */
export async function mixAudio(ins, fc, out, hasVoice) {
  if (!hasVoice) {
    await runCmd('ffmpeg', ['-y', '-v', 'error', ...ins, '-filter_complex', fc, '-map', '[out]', '-ar', '48000', '-ac', '1', out]);
    return { gainDb: 0, peakDb: null };
  }
  const raw = /\.wav$/i.test(out) ? out.replace(/\.wav$/i, '.raw.wav') : out + '.raw.wav';
  try {
    await runCmd('ffmpeg', ['-y', '-v', 'error', ...ins, '-filter_complex', fc, '-map', '[out]', '-ar', '48000', '-ac', '1', raw]);
    const log = await runCmd('ffmpeg', ['-v', 'info', '-nostats', '-i', raw, '-af', 'volumedetect', '-f', 'null', '-'], { stderr: true });
    const m = log.match(/max_volume:\s*(-?[0-9.]+|-inf) dB/);
    const peakDb = m && m[1] !== '-inf' ? +m[1] : null;
    const gainDb = staticGainDb(peakDb == null ? NaN : peakDb);
    if (gainDb === 0) renameSync(raw, out);
    else await runCmd('ffmpeg', ['-y', '-v', 'error', '-i', raw, '-af', `volume=${gainDb}dB`, '-ar', '48000', '-ac', '1', out]);
    return { gainDb, peakDb };
  } finally {
    rmSync(raw, { force: true });
  }
}

/* ------------------------------------------------------------------ build */
async function buildRun(fp, o = {}) {
  rejectLook(o);
  needFilm(fp);
  const voiceProvider = resolveVoiceProvider(o);
  if (o.only != null) note({ only: String(o.only) });
  const wOpt = numOpt(o.workers, 'workers', 1, 16, true);
  const crfOpt = numOpt(o.crf, 'crf', 0, 51, true);
  const maxMb = numOpt(o['max-mb'], 'max-mb', 1, 4000, false);
  const T0 = Date.now(), out = new Out(MAX_LINES, o.verbose);
  const releaseLock = acquireLock(fp.out, fp.id);
  let fdir = null, tmpMp4 = null;
  const ws = [];
  try {
    /* 1. plan lint (text) */
    const tPlan0 = Date.now();
    let info, filmAllow;
    const bPlan = await launch();
    try { ({ info, filmAllow } = await loadFilm(bPlan, fp, { voiceProvider })); } finally { await bPlan.close(); }
    const pick = pickShots(o.only, info.shots), pr = planLint(info, filmAllow);
    const planProbs = pr.problems.filter((p) => p.at === 'film' || pick.includes(parseInt(p.at, 10) - 1));
    const pf = planProbs.filter((p) => p.sev === 'fail');
    note({ planFail: pf.length, planWarn: planProbs.filter((p) => p.sev === 'warn').length }); noteRules(planProbs);
    const planLintS = (Date.now() - tPlan0) / 1000;
    if (pf.length) {
      out.blocks([{ list: pf, tail: [`build stopped: plan has ${pf.length} fail | fix: run fable plan ${fp.id}`] }]);
      return 1;
    }

    /* 2. voice (Kokoro default; external command only on explicit --voice-provider) */
    const tVoice0 = Date.now();
    let silent = false, voiceCached = 0;
    const miss = voiceProvider.kind === 'kokoro' ? voiceMissing() : [];
    if (miss.length) {
      silent = true;
      out.line(`voice: missing ${miss.map((m) => m.what).join(', ')}: silent mp4, estimated timing | fix: run fable doctor`);
    } else {
      try {
        const v = await speak(fp.out, info, voiceProvider);
        voiceCached = v.cached;
        const pTag = v.provider === 'command' ? ` (${v.profile})` : '';
        out.line(`voice${pTag}: ${v.beats} beats, ${v.spoken} spoken, ${v.cached} cached, ${v.seconds.toFixed(1)} s`);
      } catch (e) {
        if (e.constructor.name === 'UsageError') throw e;
        /* a film without its voice is not a result: stop here (finished beats stay cached) */
        throw new FilmError(`voice failed (${short(e.message, 120)}) | fix: run fable voice ${fp.id} again (finished beats are cached), then fable build ${fp.id}`);
      }
    }
    const voiceS = (Date.now() - tVoice0) / 1000;

    /* 3 + 4. launch warm workers once -> parallel beat lint -> frame render -> proof */
    const tFrameLint0 = Date.now();
    const b0 = await launch(); ws.push(b0);
    const loaded = await loadFilm(b0, fp, { silent, voiceProvider });
    info = loaded.info;
    const fr = loaded.fr, shots = info.shots;
    if (!silent && fr.stale.length) out.line(`${fr.stale.length} beats changed since voice ran: silent there | fix: run fable voice ${fp.id}`);

    const clip = !!o.only, P = pick.map((i) => shots[i]), nf = P.map((s) => Math.max(1, Math.round(s.dur * FPS))), start = [];
    nf.reduce((a, k, j) => ((start[j] = a), a + k), 0);
    const NF = nf.reduce((a, x) => a + x, 0);
    const W = Math.max(1, Math.min(wOpt ?? defaultWorkers(), Math.max(1, Math.ceil(NF / 90))));
    const jobs = [];
    for (const i of pick) for (const bt of shots[i].beats) jobs.push({ i, bt });
    const nLintW = Math.min(W, Math.max(1, jobs.length));
    for (let k = 1; k < W; k++) ws.push(await launch());
    await Promise.all(ws.slice(1).map((b) => loadFilm(b, fp, { silent, voiceProvider })));

    const lints = new Array(jobs.length), lintPer = Math.ceil(jobs.length / nLintW);
    await Promise.all(ws.slice(0, nLintW).map(async (b, k) => {
      for (let j = k * lintPer; j < Math.min(jobs.length, (k + 1) * lintPer); j++) {
        const { i, bt } = jobs[j];
        try { lints[j] = await b.pg.eval(`__film.lintBeat(${i}, ${bt.m})`); }
        catch (e) {
          if (e instanceof EnvError) throw e;
          lints[j] = { i, id: shots[i].id, m: bt.m, nb: shots[i].nb, error: e.message, issues: [], allowed: [], warnings: [] };
        }
      }
    }));
    const frameLintS = (Date.now() - tFrameLint0) / 1000;
    const lintS = planLintS + frameLintS;
    const byBeat = new Map(lints.map((l, j) => [j, lintProblems(l, shots)]));
    noteTally(byBeat, [...byBeat.keys()]);
    for (const ps of byBeat.values()) noteRules(ps);
    const fails = [...byBeat.values()].flat().filter((p) => p.sev === 'fail');
    if (fails.length) {
      out.blocks([{ list: fails, tail: [`build stopped: ${fails.length} fail | fix: run fable check ${fp.id}`] }]);
      return 1;
    }

    const ranges = Array.from({ length: W }, (_, w) => [Math.round(NF * w / W), Math.round(NF * (w + 1) / W)]).filter(([a, z]) => z > a);
    const shotOf = (g) => { let j = 0; while (j + 1 < P.length && start[j + 1] <= g) j++; return j; };
    fdir = tempDir(`fable_frames_${fp.id}_`);
    const stat = { rendered: 0, reused: 0, backs: 0 };
    const file = (g) => join(fdir, `f${String(g).padStart(6, '0')}.jpg`);
    const tR = Date.now(), errs = [];
    let cloudVideo = null;
    if (o.cloud) {
      /* frames in Cloud Run: a self-contained bundle (kit + film + durations) rendered by the outside tool through
         window.LL (film.html &ll=1), back as one silent mp4 (x264 CRF 18 from lossless frames). Voice, mix and mux stay here. */
      const tool = cloudTool(), bundle = join(fdir, 'bundle');
      cpSync(KIT, join(bundle, 'kit'), { recursive: true, filter: (src) => !/[\\/]kit[\\/](tools|template)([\\/]|$)/.test(src) });
      mkdirSync(join(bundle, 'films'), { recursive: true });
      copyFileSync(fp.file, join(bundle, 'films', `${fp.id}.js`));
      writeFileSync(join(bundle, 'cloud.js'), `window.FABLE_CLOUD = ${JSON.stringify({ fps: FPS, pick, durations: silent ? {} : fr.durations })};\n`);
      const uses = useFiles(fp).map((f, k) => { const rel = `use/${k}-${f.split(/[\\/]/).pop()}`; mkdirSync(join(bundle, 'use'), { recursive: true }); copyFileSync(f, join(bundle, rel)); return `../${rel}`; });
      const q = new URLSearchParams({ film: `../films/${fp.id}.js`, f: fp.id, shot: '1', info: '1', ll: '1', cloud: '../cloud.js', ...useParam(uses), ...(process.env.FABLE_THEME ? { t: process.env.FABLE_THEME } : {}) }).toString();
      await Promise.all(ws.slice(1).map((b) => b.close())); ws.length = 1;
      out.line(`cloud: ${NF} frames to Cloud Run (${o.tasks || 'auto'} tasks)`);
      try {
        await runLive('node', [tool, '--project', bundle, '--stage', 'kit/film.html', '--stage-query', q, '--video-only', '--out', 'out/video.mp4',
          '--fps', String(FPS), '--from', '0', '--to', String(NF / FPS), ...(o.tasks ? ['--tasks', String(o.tasks)] : []), ...(o['task-timeout'] ? ['--task-timeout', String(o['task-timeout'])] : [])],
          (l) => { if (o.verbose || /error|fail|FATAL/i.test(l)) out.line(`cloud: ${l.slice(0, 200)}`); });
      } catch (e) {
        if (e instanceof EnvError) throw e;
        out.line(`cloud render failed: ${String(e.message).slice(0, 300)} | fix: run fable build ${fp.id} without --cloud, or check the cloud tool with --check`);
        return e.code === 2 ? 2 : 1;
      }
      cloudVideo = join(bundle, 'out', 'video.mp4');
      const got = +JSON.parse(await runCmd('ffprobe', ['-v', 'error', '-count_packets', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_packets', '-of', 'json', cloudVideo])).streams[0].nb_read_packets;
      if (got !== NF) { out.line(`cloud render gave ${got} frames, wanted ${NF} | fix: run fable build ${fp.id} without --cloud`); return 1; }
      stat.rendered = NF;
    } else
    await Promise.all(ranges.map(async ([a, z], k) => {
      const pg = ws[k].pg;
      try {
        let prev = null, pendingWrite = null;
        for (let g = a; g < z; g++) {
          const j = shotOf(g), k0 = g - start[j], i = P[j].i;
          if (k0 === 0 || g === a) {
            const bk = await pg.eval(`__film.backKey(${i})`);
            if (!bk.have) {
              const key = await pg.eval(`__film.showBack(${i})`), png = await pg.shot('png');
              await pg.eval(`__film.setBack(${JSON.stringify(key)}, "data:image/png;base64,${png.toString('base64')}")`);
              stat.backs++; prev = null;
            }
          }
          const t = Math.min(P[j].dur, k0 / FPS);
          const r = await pg.eval(`__film.frame(${i}, null, { t: ${t} })`);
          if (r.same && prev) {
            if (pendingWrite) { await pendingWrite; pendingWrite = null; }
            linkOrCopy(prev, file(g));
            stat.reused++;
          } else {
            const buf = await pg.shot('jpeg', 95);
            if (pendingWrite) await pendingWrite;
            pendingWrite = writeFile(file(g), buf);
            stat.rendered++;
          }
          prev = file(g);
        }
        if (pendingWrite) await pendingWrite;
      } catch (e) {
        if (e instanceof EnvError) throw e;
        errs.push(`frames ${a}-${z - 1}: ${String(e.message).split('\n')[0]}`);
      }
    }));
    if (errs.length) {
      for (const m of errs) out.line(`render failed: ${m} | fix: check the shot draw function`);
      return 1;
    }
    const framesS = (Date.now() - tR) / 1000;

    /* proof built on warm worker 0 before closing workers */
    const moments = pickMoments(P, nf, start, 8);
    const tmpProof = join(fdir, 'proof.png');
    if (cloudVideo) for (const mo of moments) await runCmd('ffmpeg', ['-y', '-v', 'error', '-ss', (mo.g / FPS).toFixed(4), '-i', cloudVideo, '-frames:v', '1', '-q:v', '2', file(mo.g)]);
    await proofImage(ws[0].pg, moments.map((mo) => ({ ...mo, png: file(mo.g) })), tmpProof, `${info.name}${clip ? ' · clip' : ''}`, tiles);
    await Promise.all(ws.splice(0).map((b) => b.close()));

    /* 5. audio: each beat's wav starts bt.lead after the beat's first frame; mixed over silence, then one static gain */
    const tE = Date.now();
    const TOT = (NF / FPS).toFixed(6), track = join(fdir, 'track.wav'), ins = [], chains = [], cues = [];
    P.forEach((s, j) => s.beats.forEach((bt, m) => {
      const g0 = start[j] + Math.min(nf[j] - 1, Math.ceil(bt.start * FPS - 1e-6));
      const g1 = m + 1 < s.beats.length ? start[j] + Math.ceil(s.beats[m + 1].start * FPS - 1e-6) : start[j] + nf[j];
      const lead = bt.lead || 0;
      cues.push({ s, bt, a: g0 / FPS + lead, b: g1 / FPS, g0, g1 });
      if (silent || fr.durations[bt.key] == null) return;
      ins.push('-i', fr.files[bt.key]);
      const n = ins.length / 2 - 1;
      chains.push(`[${n}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono,adelay=${Math.round((g0 / FPS + lead) * 1000)}:all=1[a${n}]`);
    }));
    const nA = ins.length / 2;
    const fc = [`anullsrc=r=48000:cl=mono,atrim=0:${TOT},aformat=sample_fmts=fltp:channel_layouts=mono[base]`, ...chains,
      `[base]${Array.from({ length: nA }, (_, n) => `[a${n}]`).join('')}amix=inputs=${nA + 1}:normalize=0:duration=first:dropout_transition=0,atrim=0:${TOT},asetpts=N/SR/TB[out]`].join(';');
    const lvl = await mixAudio(ins, fc, track, nA > 0);

    /* 6. one CRF encode (preset fast), uncapped; with --max-mb a bit-rate cap keeps it under that size. Atomic move. */
    const mp4f = join(fp.out, clip ? `${fp.id}-clip.mp4` : `${fp.id}.mp4`);
    tmpMp4 = join(fp.out, `.${clip ? `${fp.id}-clip` : fp.id}.tmp.${process.pid}.mp4`);
    temps.add(tmpMp4);
    const crf = crfOpt ?? CRF, dur = NF / FPS, audioBytes = dur * (160000 / 8), MAX_BYTES = maxMb != null ? maxMb * 1e6 : Infinity;
    let maxKbps = maxMb != null ? Math.max(150, Math.floor(((MAX_BYTES * 0.96 - audioBytes) * 8) / dur / 1000)) : null;
    const encodeOnce = async (kbps) => {
      /* a cloud video is already x264 CRF 18 from lossless frames: copy it, unless a size cap asks for a re-encode */
      if (cloudVideo && !kbps) {
        await runCmd('ffmpeg', ['-y', '-v', 'error', '-i', cloudVideo, '-i', track, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-f', 'mp4', tmpMp4]);
        return statSync(tmpMp4).size;
      }
      await runCmd('ffmpeg', ['-y', '-v', 'error', ...(cloudVideo ? ['-i', cloudVideo] : ['-framerate', String(FPS), '-i', join(fdir, 'f%06d.jpg')]), '-i', track, '-map', '0:v', '-map', '1:a',
        '-c:v', 'libx264', '-preset', process.env.FABLE_X264_PRESET || 'fast', '-crf', String(crf), ...(kbps ? ['-maxrate', `${kbps}k`, '-bufsize', `${kbps * 2}k`] : []),
        '-pix_fmt', 'yuv420p', '-r', String(FPS), '-threads', '0', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-f', 'mp4', tmpMp4]);
      return statSync(tmpMp4).size;
    };
    let encodes = 1, size = await encodeOnce(maxKbps);
    if (size > MAX_BYTES) {
      const overBytes = size - MAX_BYTES * 0.96;
      maxKbps = Math.max(100, Math.floor(maxKbps - (overBytes * 8) / dur / 1000));
      encodes = 2;
      size = await encodeOnce(maxKbps);
    }
    const encodeS = (Date.now() - tE) / 1000;
    if (size > MAX_BYTES) {
      try { rmSync(tmpMp4, { force: true }); } catch {}
      temps.delete(tmpMp4);
      out.line(`over --max-mb ${maxMb} (${(size / 1e6).toFixed(2)} MB after ${encodes} encodes) | fix: raise --max-mb, or drop it for no size limit`);
      return 1;
    }

    const proofPng = join(fp.out, clip ? 'proof-clip.png' : 'proof.png');
    moveFile(tmpMp4, mp4f);
    temps.delete(tmpMp4);
    tmpMp4 = null;
    moveFile(tmpProof, proofPng);
    noteImage(fp, proofPng);

    /* 7. captions (one cue per beat) and script */
    const ts = (s) => { const ms = Math.round(s * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, ss = Math.floor(ms / 1000) % 60; return `${pad2(h)}:${pad2(m)}:${pad2(ss)},${String(ms % 1000).padStart(3, '0')}`; };
    const srt = cues.filter((c) => c.bt.say).map((c, k) => `${k + 1}\n${ts(c.a)} --> ${ts(c.b)}\n${c.bt.say}\n`).join('\n');
    writeFileSync(join(fp.out, clip ? `${fp.id}-clip.srt` : `${fp.id}.srt`), srt);
    if (!clip) writeScript(fp, info, lints, cues.map((c) => ({ s: c.s, bt: c.bt, at: c.a })), NF / FPS, 'fable build');

    const probe = JSON.parse(await runCmd('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,codec_name', '-of', 'json', mp4f]));
    const v = probe.streams.find((s) => s.codec_type === 'video') || {}, a = probe.streams.find((s) => s.codec_type === 'audio');
    const totalS = (Date.now() - T0) / 1000;
    const fmtTot = (s) => { const r = Math.round(s); return r >= 60 ? `${Math.floor(r / 60)} m ${r % 60} s` : `${r} s`; };
    const vStr = silent ? `${Math.round(voiceS)} s (silent)` : `${Math.round(voiceS)} s (${voiceCached} cached)`;
    out.line(`mp4: ${show(mp4f)} ${(size / 1e6).toFixed(2)} MB ${(+probe.format.duration).toFixed(1)} s crf ${crf}${maxKbps ? ` cap ${maxKbps}k` : ''} (${encodes} encode) ${v.codec_name}+${a ? a.codec_name : 'NO AUDIO'}, voice ${nA}/${cues.length} beats${lvl.peakDb != null ? `, gain ${lvl.gainDb > 0 ? '+' : ''}${lvl.gainDb.toFixed(1)} dB, peak ${lvl.peakDb.toFixed(1)} dB` : ''}`);
    out.line(`proof: ${show(proofPng)}`);
    out.line(`time: lint ${Math.round(lintS)} s, voice ${vStr}, frames ${Math.round(framesS)} s (${cloudVideo ? `${NF} in the cloud` : `${stat.rendered} drawn, ${stat.reused} reused`}), encode ${Math.round(encodeS)} s, total ${fmtTot(totalS)}`);
    return 0;
  } finally {
    await Promise.all(ws.map((b) => b.close()));
    if (tmpMp4) dropTemp(tmpMp4);
    if (fdir) dropTemp(fdir);
    releaseLock();
  }
}
export const build = journaled('build', buildRun);

export { killAll, TMP, temps };
