// The self-improvement loop, both halves. Runtime writes go ONLY to <project>/atelier/ or $FABLE_HOME (~/.fable),
// never inside the plugin folder or the viz-os home (tools/safe.mjs checks every destination, links resolved): a
// primitive enters plugin-fable/kit/ only by human review on a fable/<topic> branch, after 2+ unrelated films prove it.
//
// fable harvest <id>: films/<id>.js may tag a reusable, domain-free helper with a block comment right above it:
//     /* @harvest <name>: <one-line generic contract> */
//     function <name>(...) { ... }        (or const / let / var <name> = ...)
//   Each tagged helper is copied to <project>/atelier/harvest/<id>-<name>.js and listed in atelier/harvest/queue.md
//   (one row per <id>:<name>, updated in place: running it twice changes nothing). A variability check flags a helper
//   whose name or contract reads as one domain (a cell, a bat, a stock) instead of geometry, layout, motion or surface.
//
// fable note --kind <kit|lint|doc|motion|build> --ref <rule-or-api> --at <film:shot.beat> --text "<observation & fix>"
//   appends one line to <project>/atelier/FIELD-NOTES.md (--notes <path>, or --global = $FABLE_HOME/field-notes.md):
//     - [xN] <kind> | <ref> | <at> | <text>
//   The same kind | ref again raises N (and adds the new site); at most 80 open lines (the oldest, least-seen line moves
//   to ## Archived when a new one would pass 80).
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { assertWritable, fableHome } from './profile.mjs';

export class UsageError extends Error {}
const usage = (m) => new UsageError(m);
const KINDS = ['kit', 'lint', 'doc', 'motion', 'build'];
export const NOTE_CAP = 80;

function writeText(file, text) {
  assertWritable(file);
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp.${process.pid}`;
  writeFileSync(tmp, text);
  renameSync(tmp, file);
}

/* ------------------------------------------------------------------ harvest */
/* end index (exclusive) of the declaration that starts at i: a function body's closing brace, or the end of a
   const / let / var statement (a ; at depth 0, or a line break at depth 0 that does not continue the expression).
   Strings, template strings and comments are skipped. */
function declEnd(src, i, isFn) {
  let depth = 0, opened = false, k = i, lastSig = '';
  while (k < src.length) {
    const ch = src[k], nx = src[k + 1];
    if (ch === '/' && nx === '/') { const e = src.indexOf('\n', k); k = e < 0 ? src.length : e; continue; }
    if (ch === '/' && nx === '*') { const e = src.indexOf('*/', k + 2); k = e < 0 ? src.length : e + 2; continue; }
    if (ch === '"' || ch === "'" || ch === '`') {
      let j = k + 1;
      while (j < src.length && src[j] !== ch) { if (src[j] === '\\') j++; j++; }
      k = j + 1; lastSig = ch; continue;
    }
    if ('([{'.includes(ch)) { depth++; opened = true; }
    else if (')]}'.includes(ch)) {
      depth--;
      if (isFn && depth === 0 && ch === '}' && opened) return k + 1;
    } else if (!isFn && depth === 0) {
      if (ch === ';') return k + 1;
      if (ch === '\n' && lastSig && !/[=+\-*/,(?:&|.<>!]$/.test(lastSig)) {
        const rest = src.slice(k + 1).match(/^\s*(\S)/);
        if (!rest || !/[.?:+\-*/&|,)]/.test(rest[1])) return k;
      }
    }
    if (!/\s/.test(ch)) lastSig = ch;
    k++;
  }
  return src.length;
}
const lineAt = (src, i) => src.slice(0, i).split('\n').length;

export function findHarvest(src) {
  const out = [], rx = /\/\*\s*@harvest\s+([A-Za-z_$][\w$]*)\s*:\s*([\s\S]*?)\*\//g;
  let m;
  while ((m = rx.exec(src))) {
    const name = m[1], contract = m[2].replace(/\s+/g, ' ').trim(), after = rx.lastIndex;
    const rest = src.slice(after), dm = rest.match(/^(\s*(?:\/\/[^\n]*\n\s*)*)((?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)|(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=)/);
    if (!dm) { out.push({ name, contract, error: `no function or const right after the @harvest ${name} tag`, line: lineAt(src, m.index) }); continue; }
    const start = after + dm[1].length, isFn = !!dm[3], declName = dm[3] || dm[4];
    const end = declEnd(src, start, isFn);
    out.push({ name, contract, declName, code: src.slice(start, end).replace(/\s+$/, ''), line0: lineAt(src, start), line1: lineAt(src, end - 1) });
  }
  return out;
}

/* variability check: generic words (geometry, layout, motion, physics, surface) vs words of one domain */
const GENERIC = new Set(('box boxes grid row rows col cols column columns cell layout align fit pad gap margin stack fan ring orbit arc arcs curve curves path paths ' +
  'point points line lines segment poly polygon shape outline contour circle ellipse rect square tri triangle spiral wave sine zigzag lattice hex mesh ' +
  'ease tween lerp mix spring bounce glide drift fall drop rise hop swing sway jitter wobble shake pulse blink flow stream particle particles field trail ' +
  'gravity collide collision physics friction velocity speed accel force momentum project projection rotate rotation turn spin scale zoom camera view ' +
  'depth perspective shade shadow light hatch grain stipple texture surface tone tint wash ink paper rule stroke dash fill clip mask lens window ' +
  'label labels tag tags tick ticks axis axes scale legend count counter number numbers digits bar bars dot dots marker pin arrow arrows link pointer ' +
  'tile tiles split merge sort swap shuffle queue table matrix vector array list sample samples bin bins histogram distribution random noise seed ' +
  'sweep scan step steps morph blend fade reveal wipe pan route connect between along around inside outside nearest distance angle normal tangent').split(/\s+/));
const DOMAIN = new Set(('cell cells nucleus nuclei gene genes dna rna protein proteins enzyme virus bacteria tissue organ heart lung brain neuron neurons blood ' +
  'patient doctor drug pill hospital stain pathology slide crispr guide guides read reads genome sequencing ' +
  'cricket bat batsman bowler wicket pitch stumps football soccer goal player team match stadium tennis racket golf ' +
  'cat dog bird fish horse cow tree leaf flower apple banana fruit car truck bus train plane ship rocket bike road traffic ' +
  'stock stocks price market bank money dollar coin coins loan tax invoice customer shop store sale ' +
  'planet earth moon sun star galaxy volcano river mountain ocean rain cloud weather ' +
  'king queen castle soldier army war church pizza coffee cake recipe kitchen house door chair desk phone laptop').split(/\s+/));
export function variability(name, contract, code) {
  const words = (s) => String(s || '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const w = [...words(name), ...words(contract)], dom = [...new Set(w.filter((x) => DOMAIN.has(x)))], gen = w.filter((x) => GENERIC.has(x));
  const lits = (String(code || '').match(/'([A-Za-z][A-Za-z ]{3,})'|"([A-Za-z][A-Za-z ]{3,})"/g) || []).map((x) => x.slice(1, -1)).filter((x) => !/^(a1|a2|a1t|a2t|ink|paper|thin|data|round|butt|left|right|center|middle|top|bottom|start|end|none|bold)$/i.test(x));
  const why = [];
  if (dom.length) why.push(`domain words: ${dom.join(', ')}`);
  if (!gen.length) why.push('no geometry, layout, motion or surface word in the name or contract');
  if (lits.length > 2) why.push(`${lits.length} text literals in the body (${lits.slice(0, 3).join(', ')})`);
  return { ok: !why.length, why };
}

const esc = (s) => String(s).replace(/\|/g, '/').replace(/[\r\n]+/g, ' ').trim();
const Q_HEAD = ['# Harvest queue', '',
  'Generic helpers tagged `/* @harvest name: contract */` in films, proposed for the kit. Promotion into `plugin-fable/kit/` is by human review',
  'on a `fable/<topic>` branch only, after 2+ unrelated films (films column) prove the helper lifts craft without making films alike.', '',
  '| key | status | films | source | lines | contract | check |', '|---|---|---|---|---|---|---|'];
export function harvest(dir, id) {
  if (!id || !/^[\w-]+$/.test(id)) throw usage('usage: fable harvest <id> [--dir <project>] | fix: pass a film id (films/<id>.js)');
  const file = join(dir, 'films', `${id}.js`);
  if (!existsSync(file)) throw usage(`no film ${file} | fix: fable harvest <id> in the project folder (or --dir <project>)`);
  const found = findHarvest(readFileSync(file, 'utf8'));
  if (!found.length) { console.log(`harvest ${id}: no @harvest tags | fix: tag a generic helper: /* @harvest name: contract */ right above its function`); return 1; }
  const hdir = join(dir, 'atelier', 'harvest'), qf = join(hdir, 'queue.md');
  assertWritable(qf);   /* before the first helper file: a refusal leaves nothing half written */
  const rows = new Map();
  if (existsSync(qf)) for (const l of readFileSync(qf, 'utf8').split('\n')) {
    const m = l.match(/^\| ([\w-]+:[\w$]+) \|/);
    if (m) rows.set(m[1], l.split(' | ').map((x) => x.replace(/^\| ?| ?\|$/g, '')));
  }
  let bad = 0;
  for (const h of found) {
    if (h.error) { console.log(`  ${id}:${h.name} line ${h.line}: ${h.error} | fix: put the tag right above the function`); bad++; continue; }
    const v = variability(h.name, h.contract, h.code), key = `${id}:${h.name}`, status = v.ok ? 'proposed' : 'flagged';
    const out = join(hdir, `${id}-${h.name}.js`);
    const head = `/* harvested from films/${id}.js lines ${h.line0}-${h.line1} by fable harvest\n   @harvest ${h.name}: ${h.contract}\n   status: ${status}${v.ok ? '' : ' (' + v.why.join('; ') + ')'}${h.declName !== h.name ? `\n   note: the tag names ${h.name}, the code declares ${h.declName}` : ''} */\n`;
    writeText(out, head + h.code + '\n');
    const old = rows.get(key), keepStatus = old && !['proposed', 'flagged'].includes(old[1]) ? old[1] : status;   /* a human's status (promoted, rejected) stays */
    rows.set(key, [key, keepStatus, '1', `films/${id}.js`, `${h.line0}-${h.line1}`, esc(h.contract), v.ok ? 'generic' : esc(v.why.join('; '))]);
    console.log(`  ${key} ${status}${v.ok ? '' : ' (' + v.why.join('; ') + ')'}  ${relative(dir, out)}`);
  }
  /* films column: in how many films a helper of that name was harvested */
  const byName = new Map();
  for (const k of rows.keys()) { const n = k.split(':')[1]; byName.set(n, (byName.get(n) || 0) + 1); }
  for (const [k, r] of rows) r[2] = String(byName.get(k.split(':')[1]));
  const text = [...Q_HEAD, ...[...rows.values()].map((r) => `| ${r.join(' | ')} |`)].join('\n') + '\n';
  if (!existsSync(qf) || readFileSync(qf, 'utf8') !== text) writeText(qf, text);
  console.log(`harvest ${id}: ${found.length - bad} helper${found.length - bad === 1 ? '' : 's'}${bad ? `, ${bad} tag${bad === 1 ? '' : 's'} with no code` : ''}; queue ${relative(dir, qf)} (${rows.size} rows)`);
  return bad ? 1 : 0;
}

/* ------------------------------------------------------------------ field notes */
const N_HEAD = ['# Field notes', '',
  'One line per friction met while making a film: `- [xN] kind | ref | at | text`. The same kind | ref again raises N.',
  'Triage often: fix, then move the line under ## Done (or delete it). At most 80 open lines.', '', '## Open'];
export function notesPath(dir, o = {}) {
  if (typeof o.notes === 'string' && o.notes) return o.notes;
  if (o.global) return join(fableHome(), 'field-notes.md');
  return join(dir, 'atelier', 'FIELD-NOTES.md');
}
const LINE = /^- \[x(\d+)\] (.*?) \| (.*?) \| (.*?) \| (.*)$/;
export function addNote(dir, o = {}) {
  const kind = typeof o.kind === 'string' ? o.kind.trim().toLowerCase() : '';
  if (!KINDS.includes(kind)) throw usage(`fable note needs --kind ${KINDS.join('|')} | fix: --kind lint`);
  if (typeof o.ref !== 'string' || !o.ref.trim()) throw usage('fable note needs --ref <rule or api> | fix: --ref textNearLine (or L.table, fable strip)');
  if (typeof o.text !== 'string' || !o.text.trim()) throw usage('fable note needs --text "<what happened and the fix idea>" | fix: one short sentence');
  const ref = esc(o.ref), at = typeof o.at === 'string' && o.at.trim() ? esc(o.at) : '-', text = esc(o.text);
  const file = notesPath(dir, o);
  const src = existsSync(file) ? readFileSync(file, 'utf8') : N_HEAD.join('\n') + '\n';
  const lines = src.replace(/\n+$/, '').split('\n');
  let k = lines.indexOf('## Open');
  if (k < 0) { lines.push('', '## Open'); k = lines.length - 1; }
  let end = lines.findIndex((l, j) => j > k && /^## /.test(l));
  if (end < 0) end = lines.length;
  const open = [];
  for (let j = k + 1; j < end; j++) { const m = lines[j].match(LINE); if (m) open.push({ j, n: +m[1], kind: m[2], ref: m[3], at: m[4], text: m[5] }); }
  const fp = (a, b) => `${a}|${b}`.toLowerCase().replace(/\s+/g, ' ');
  const hit = open.find((e) => fp(e.kind, e.ref) === fp(kind, ref));
  let msg;
  if (hit) {
    const sites = hit.at.split(', ').filter((x) => x && x !== '-' && x !== '…');
    if (at !== '-' && !sites.includes(at)) sites.push(at);
    const shown = sites.length > 3 ? [...sites.slice(0, 3), '…'] : sites;
    lines[hit.j] = `- [x${hit.n + 1}] ${hit.kind} | ${hit.ref} | ${shown.join(', ') || '-'} | ${hit.text}`;
    msg = `note: ${kind} | ${ref} seen again: [x${hit.n + 1}]`;
  } else {
    let archived = null;
    if (open.length >= NOTE_CAP) {
      const low = open.reduce((a, e) => (e.n < a.n ? e : a), open[0]);   /* the least-seen; the oldest of those (first in file) */
      archived = lines[low.j];
      lines.splice(low.j, 1); end--;
    }
    lines.splice(end, 0, `- [x1] ${kind} | ${ref} | ${at} | ${text}`);
    if (archived) {
      let a = lines.indexOf('## Archived');
      if (a < 0) { lines.push('', '## Archived'); a = lines.length - 1; }
      lines.splice(a + 1, 0, archived);
    }
    msg = `note: added ${kind} | ${ref} (${Math.min(open.length + 1, NOTE_CAP)} open)${archived ? '; the least-seen old line moved to ## Archived (80 open max)' : ''}`;
  }
  writeText(file, lines.join('\n') + '\n');
  console.log(`${msg}  ${file}`);
  return 0;
}
