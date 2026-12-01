// Opt-in learner profile: what the learner knows, the anchors and the forms they like, what confused them before.
// Zero dependencies. One JSON file: --profile <path>, else $FABLE_HOME/learner.json, else ~/.fable/learner.json.
//   { knows: { concept: 0..3 }, anchors: [], prefers: [], confusions: [], history: [{ date, topic, note }], voice: null, theme: null }
// fable profile show | knows <concept> <0..3> | note --topic t --note n | import-vizos [--from <learner.yaml>]
// Read-only towards viz-os: ~/.viz-os/learner.yaml is only ever read (show previews it, import-vizos copies from it).
// Cold-run hygiene: plan / check / strip / build never call this module unless --profile names a file.
// Nothing here writes inside the plugin folder or the viz-os home: every write asks tools/safe.mjs first.
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { PLUGIN, assertSafeWritePath } from './safe.mjs';

export { PLUGIN };
export class UsageError extends Error {}   /* bin/fable prints it and exits 2 */
const usage = (m) => new UsageError(m);
const LEVELS = ['new', 'heard of it', 'can use it', 'can teach it'];

export function fableHome() { return process.env.FABLE_HOME ? resolve(process.env.FABLE_HOME) : join(homedir(), '.fable'); }
export function profilePath(o = {}) { return typeof o.profile === 'string' && o.profile ? resolve(o.profile) : join(fableHome(), 'learner.json'); }
export function vizosPath(o = {}) { return typeof o.from === 'string' && o.from ? resolve(o.from) : join(homedir(), '.viz-os', 'learner.yaml'); }
export const blank = () => ({ knows: {}, anchors: [], prefers: [], confusions: [], history: [], voice: null, theme: null });

/* a runtime write must land outside the plugin folder and the viz-os home, also when a symbolic link leads there */
export const assertWritable = (file) => assertSafeWritePath(file);
export function writeJson(file, obj) {
  assertWritable(file);
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp.${process.pid}`;
  writeFileSync(tmp, JSON.stringify(obj, null, 2) + '\n');
  renameSync(tmp, file);
}
export function readProfile(file) {
  if (!existsSync(file)) return null;
  let p;
  try { p = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { throw usage(`${file} is not valid JSON (${e.message}) | fix: repair it, or move it away and start again`); }
  const b = blank();
  for (const k of Object.keys(b)) if (p[k] === undefined) p[k] = b[k];
  return p;
}

/* ------------------------------------------------------------------ a small YAML reader (the subset learner.yaml uses)
   top-level `key: scalar`, `key:` + an indented map (`  k: v`) or list (`- item`, items may run on over indented lines),
   'single' / "double" quoted scalars, [a, b] flow lists, # comments. A list item that is a {flow map} is kept as text. */
function unquote(v) {
  v = v.trim();
  if (v.length >= 2 && v[0] === "'" && v[v.length - 1] === "'") return v.slice(1, -1).replace(/''/g, "'");
  if (v.length >= 2 && v[0] === '"' && v[v.length - 1] === '"') return v.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  return v;
}
function scalar(v) {
  v = v.replace(/\s+#.*$/, '').trim();
  if (v === '' || v === '~' || v === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(v)) return +v;
  if (v === 'true' || v === 'false') return v === 'true';
  if (v[0] === '[' && v[v.length - 1] === ']') return v.slice(1, -1).split(',').map((x) => unquote(x)).filter((x) => x !== '');
  return unquote(v);
}
export function parseYaml(text) {
  const out = {}, lines = String(text).replace(/\r/g, '').split('\n');
  let key = null, kind = null, item = null;
  const flush = () => { if (item != null && key) { out[key].push(scalar(item)); } item = null; };
  for (const raw of lines) {
    if (!raw.trim() || /^\s*#/.test(raw)) continue;
    const ind = raw.match(/^ */)[0].length, line = raw.trim();
    if (ind === 0 && !line.startsWith('- ')) {
      flush();
      const m = line.match(/^([^:]+):\s*(.*)$/);
      if (!m) { key = null; continue; }
      key = m[1].trim(); kind = null;
      if (m[2].trim() !== '') { out[key] = scalar(m[2]); key = null; }
      continue;
    }
    if (!key) continue;
    if (line.startsWith('- ') || line === '-') {
      if (kind === null) { kind = 'list'; out[key] = []; }
      if (kind !== 'list') continue;
      flush();
      item = line.slice(1).trim();
      continue;
    }
    if (kind === 'list' && item != null) { item += ' ' + line; continue; }
    const m = line.match(/^([^:]+):\s*(.*)$/);
    if (m && (kind === null || kind === 'map')) {
      if (kind === null) { kind = 'map'; out[key] = {}; }
      out[key][unquote(m[1])] = scalar(m[2]);
    }
  }
  flush();
  return out;
}
/* the fields fable takes from a viz-os learner.yaml */
export function fromVizos(y) {
  const p = blank(), list = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]).filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim());
  if (y.knows && typeof y.knows === 'object') for (const [k, v] of Object.entries(y.knows)) if (Number.isFinite(+v)) p.knows[normConcept(k)] = Math.max(0, Math.min(3, Math.round(+v)));
  p.anchors = list(y.anchors); p.prefers = list(y.prefers); p.confusions = list(y.confusions);
  if (typeof y.voice === 'string' && y.voice.trim()) p.voice = y.voice.trim();
  return p;
}
const normConcept = (c) => String(c).trim().toLowerCase().replace(/\s+/g, '_');
const uniq = (a) => [...new Set(a)];

/* ------------------------------------------------------------------ printing */
function summary(p, where) {
  const lines = [`profile: ${where}`];
  const ks = Object.entries(p.knows || {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (ks.length) for (let lv = 3; lv >= 0; lv--) {
    const at = ks.filter(([, v]) => v === lv).map(([k]) => k);
    if (at.length) lines.push(`  knows ${lv} (${LEVELS[lv]}): ${at.join(', ')}`);
  } else lines.push('  knows: nothing yet');
  const lst = (name, a, n = 4) => { if (a && a.length) lines.push(`  ${name}: ${a.slice(0, n).map((x) => (x.length > 70 ? x.slice(0, 69) + '…' : x)).join(' · ')}${a.length > n ? ` (+${a.length - n} more)` : ''}`); };
  lst('anchors', p.anchors); lst('prefers', p.prefers); lst('confusions', p.confusions);
  if (p.history && p.history.length) lines.push(`  history: ${p.history.length} notes, last: ${p.history.slice(-1).map((h) => `${h.date || '?'} ${h.topic || ''}`).join('')}`);
  if (p.voice) lines.push(`  voice: ${p.voice}`);
  if (p.theme) lines.push(`  theme: ${p.theme}`);
  return lines;
}
/* lines for `fable plan --profile <path>` (joined by \n): what to recall in one beat, what not to assume, what to
   rebuild in 2–3 beats, and the learner's past confusions to answer on the picture */
const clip70 = (x) => {   /* <= 70 chars, cut at a word end when one is near, with … */
  const t = String(x).replace(/\s+/g, ' ').trim();
  if (t.length <= 70) return t;
  const cut = t.slice(0, 69), sp = cut.lastIndexOf(' ');
  return (sp >= 40 ? cut.slice(0, sp) : cut).replace(/[\s,;:.-]+$/, '') + '…';
};
export function profileHint(path) {
  const file = resolve(path), p = readProfile(file);
  if (!p) return `profile: none at ${file} | fix: fable profile knows <concept> <0..3> --profile ${file}`;
  /* a hand-edited profile may hold odd values: a level rounds to 0..3 (1.5 -> 2), a non-number level is skipped,
     a non-list confusions / anchors counts as none, blank items are dropped */
  const knows = p.knows && typeof p.knows === 'object' && !Array.isArray(p.knows) ? p.knows : {};
  const lv = Object.entries(knows).map(([k, v]) => [k, v === null || v === '' || typeof v === 'boolean' ? NaN : Math.round(+v)])
    .filter(([, v]) => Number.isFinite(v)).map(([k, v]) => [k, Math.max(0, Math.min(3, v))]);
  const texts = (a) => (Array.isArray(a) ? a.map((x) => String(x == null ? '' : x).trim()).filter(Boolean) : []);
  const recall = lv.filter(([, v]) => v >= 2).map(([k]) => k), fresh = lv.filter(([, v]) => v <= 0).map(([k]) => k);
  const rebuild = lv.filter(([, v]) => v === 1).map(([k]) => k), conf = texts(p.confusions), anchors = texts(p.anchors);
  const lines = [`profile: recall in 1 beat (knows >= 2): ${recall.slice(0, 8).join(', ') || 'none'}${recall.length > 8 ? ' …' : ''}; build from zero: ${fresh.slice(0, 6).join(', ') || 'none'}; ${conf.length} past confusions, ${anchors.length} anchors`];
  if (rebuild.length) lines.push(`profile: rebuild in 2–3 beats (knows 1): ${rebuild.slice(0, 8).join(', ')}${rebuild.length > 8 ? ' …' : ''}`);
  if (conf.length) lines.push(`profile: answer on the picture: ${conf.slice(0, 3).map((x) => `"${clip70(x)}"`).join(' · ')}${conf.length > 3 ? ` (+${conf.length - 3} more)` : ''}`);
  return lines.join('\n');
}

/* ------------------------------------------------------------------ commands */
export function profileCmd(sub, args, o = {}) {
  const file = profilePath(o);
  if (!sub || sub === 'show') {
    const p = readProfile(file);
    if (p) { for (const l of summary(p, file)) console.log(l); return 0; }
    const y = vizosPath(o);
    if (existsSync(y)) {
      const prev = fromVizos(parseYaml(readFileSync(y, 'utf8')));
      for (const l of summary(prev, `none at ${file}; preview of ${y} (read-only)`)) console.log(l);
      console.log(`import it: fable profile import-vizos${o.profile ? ' --profile ' + file : ''}   (copies into ${file}; the YAML is never written)`);
      return 0;
    }
    console.log(`profile: none at ${file} | fix: fable profile knows <concept> <0..3>, or fable profile import-vizos --from <learner.yaml>`);
    return 0;
  }
  if (sub === 'knows') {
    const [concept, lv] = args;
    if (!concept || lv === undefined || !/^[0-3]$/.test(String(lv))) throw usage('usage: fable profile knows <concept> <0|1|2|3> | fix: 0 new, 1 heard of it, 2 can use it, 3 can teach it');
    const p = readProfile(file) || blank(), k = normConcept(concept), was = p.knows[k];
    p.knows[k] = +lv;
    writeJson(file, p);
    console.log(`profile: knows ${k} = ${lv} (${LEVELS[+lv]})${was !== undefined && was !== +lv ? `, was ${was}` : ''}  ${file}`);
    return 0;
  }
  if (sub === 'note') {
    if (typeof o.topic !== 'string' || !o.topic.trim() || typeof o.note !== 'string' || !o.note.trim()) throw usage('usage: fable profile note --topic <t> --note <n> | fix: pass both');
    const p = readProfile(file) || blank();
    p.history.push({ date: new Date().toISOString().slice(0, 10), topic: o.topic.trim(), note: o.note.trim() });
    writeJson(file, p);
    console.log(`profile: note added (${p.history.length} notes)  ${file}`);
    return 0;
  }
  if (sub === 'import-vizos') {
    const y = vizosPath(o);
    if (!existsSync(y)) throw usage(`no viz-os profile at ${y} | fix: pass --from <path to learner.yaml>`);
    if (resolve(y) === file) throw usage('--from and --profile are the same file | fix: pick another --profile');
    const src = fromVizos(parseYaml(readFileSync(y, 'utf8')));
    const p = readProfile(file) || blank(), before = Object.keys(p.knows).length;
    Object.assign(p.knows, src.knows);
    p.anchors = uniq([...p.anchors, ...src.anchors]); p.prefers = uniq([...p.prefers, ...src.prefers]); p.confusions = uniq([...p.confusions, ...src.confusions]);
    if (src.voice && !p.voice) p.voice = src.voice;
    p.history.push({ date: new Date().toISOString().slice(0, 10), topic: 'import-vizos', note: `imported from ${y}` });
    writeJson(file, p);
    console.log(`profile: imported ${Object.keys(src.knows).length} knows (${Object.keys(p.knows).length - before} new), ${src.anchors.length} anchors, ${src.prefers.length} prefers, ${src.confusions.length} confusions${src.voice ? ', voice ' + src.voice : ''} from ${y} (read only) into ${file}`);
    return 0;
  }
  throw usage(`unknown profile command "${sub}" | fix: fable profile show | knows <concept> <0..3> | note --topic t --note n | import-vizos`);
}
