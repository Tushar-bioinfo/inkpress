#!/usr/bin/env node
// triage: one board of what the agents and the owner have found, for /fable-evolve (atelier/EVOLVE.md).
// Read-only. It scans ONLY this repository: every FIELD-NOTES.md and every harvest/queue.md under atelier/, the open
// items of .studio/backlog.md, and atelier/TRIAGE-LOG.md (decisions already taken). It never reads ~/.fable, the
// plugin's kit, or anything outside the repository, and it does not follow symbolic links.
//
//   node atelier/triage.mjs            Markdown board, most frequent first
//   node atelier/triage.mjs --json     the same data as JSON
//   node atelier/triage.mjs --all      also list the items TRIAGE-LOG.md already settled
//   --root <repo>                      another repository root (tests); default: the folder above atelier/
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKIP_DIRS = new Set(['out', 'node_modules', '.git', 'vendor']);
const NOTE = /^- \[x(\d+)\] (.*?) \| (.*?) \| (.*?) \| (.*)$/;
const LOG = /^- (note|helper) \| (.*)$/;

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') o.json = true;
    else if (a === '--all') o.all = true;
    else if (a === '--root') o.root = argv[++i];
    else if (a === '--help' || a === '-h') o.help = true;
    else throw new Error(`unknown option ${a} | usage: node atelier/triage.mjs [--json] [--all] [--root <repo>]`);
  }
  return o;
}

/* every file under dir whose path passes keep(); no symbolic links, no build output */
function walk(dir, keep, out = []) {
  let names;
  try { names = readdirSync(dir).sort(); } catch { return out; }
  for (const n of names) {
    const p = join(dir, n), st = lstatSync(p);
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory()) { if (!SKIP_DIRS.has(n) && !n.startsWith('.')) walk(p, keep, out); }
    else if (keep(p)) out.push(p);
  }
  return out;
}

/* the run a file belongs to: atelier/cold-v3/E2/atelier/FIELD-NOTES.md -> cold-v3/E2; atelier/FIELD-NOTES.md -> (project) */
function runOf(atelier, file) {
  const r = relative(atelier, file).split('/');
  const k = r.lastIndexOf('atelier');
  const head = k >= 0 ? r.slice(0, k) : r.slice(0, r.indexOf(basename(file)) - (r.includes('harvest') ? 1 : 0));
  return head.filter((x) => x !== 'harvest' && x !== basename(file)).join('/') || '(project)';
}
const filmOf = (site) => (site.match(/^([\w-]+):/) || [])[1] || null;
const fp = (...xs) => xs.join('|').toLowerCase().replace(/\s+/g, ' ').trim();
const esc = (s) => String(s).replace(/\|/g, '/').replace(/[\r\n]+/g, ' ');
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

function readLog(root) {
  const file = join(root, 'atelier', 'TRIAGE-LOG.md'), notes = new Map(), helpers = new Map();
  if (!existsSync(file)) return { file: null, notes, helpers };
  for (const l of readFileSync(file, 'utf8').split('\n')) {
    const m = l.match(LOG);
    if (!m) continue;
    const f = m[2].split(' | ').map((x) => x.trim());
    if (m[1] === 'note' && f.length >= 4) notes.set(fp(f[0], f[1]), { decision: f[2], seen: +(String(f[3]).match(/\d+/) || [0])[0], where: f[4] || '', date: f[5] || '' });
    if (m[1] === 'helper' && f.length >= 3) helpers.set(f[0].toLowerCase(), { decision: f[1], seen: +(String(f[2]).match(/\d+/) || [0])[0], where: f[3] || '', date: f[4] || '' });
  }
  return { file: relative(root, file), notes, helpers };
}

function readNotes(root, atelier, files) {
  const byKey = new Map();
  for (const file of files) {
    const lines = readFileSync(file, 'utf8').split('\n');
    let open = false;
    for (const l of lines) {
      if (/^## /.test(l)) { open = l.trim() === '## Open'; continue; }
      const m = open && l.match(NOTE);
      if (!m) continue;
      const [, n, kind, ref, at, text] = m, key = fp(kind, ref), run = runOf(atelier, file);
      const e = byKey.get(key) || { kind, ref, count: 0, sites: [], films: [], domains: [], sources: [], texts: [] };
      e.count += +n;
      const sites = at.split(', ').filter((x) => x && x !== '-' && x !== '…');
      for (const s of sites) if (!e.sites.includes(`${run}:${s}`)) e.sites.push(`${run}:${s}`);
      for (const f of sites.map(filmOf).filter(Boolean)) {
        if (!e.films.includes(`${run}/${f}`)) e.films.push(`${run}/${f}`);
        if (!e.domains.includes(f)) e.domains.push(f);
      }
      const src = relative(root, file);
      if (!e.sources.includes(src)) e.sources.push(src);
      e.texts.push({ run, n: +n, text });
      byKey.set(key, e);
    }
  }
  return [...byKey.values()];
}

/* notes whose text names another note's ref form one cluster (say, an L.axes label that also trips cutText and noLean) */
function clusters(notes) {
  const parent = notes.map((_, i) => i), find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const rx = notes.map((e) => new RegExp(`(?<![\\w.])${e.ref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w])`));
  notes.forEach((e) => { e.touches = []; });
  notes.forEach((a, i) => notes.forEach((b, j) => {
    if (i === j || !a.texts.some((t) => rx[j].test(t.text))) return;
    if (b.ref !== a.ref && !a.touches.includes(b.ref)) a.touches.push(b.ref);
    parent[find(i)] = find(j);
  }));
  const groups = new Map();
  notes.forEach((e, i) => { const r = find(i); groups.set(r, [...(groups.get(r) || []), e]); });
  return [...groups.values()].filter((g) => g.length > 1).map((g) => ({
    refs: g.map((e) => ({ kind: e.kind, ref: e.ref, count: e.count })), count: g.reduce((s, e) => s + e.count, 0),
    films: [...new Set(g.flatMap((e) => e.films))], domains: [...new Set(g.flatMap((e) => e.domains))],
  })).sort((a, b) => b.count - a.count || b.films.length - a.films.length);
}

function readQueues(root, atelier, files) {
  const byName = new Map();
  for (const file of files) {
    const run = runOf(atelier, file), hdir = dirname(file);
    for (const l of readFileSync(file, 'utf8').split('\n')) {
      if (!/^\| [\w-]+:[\w$]+ \|/.test(l)) continue;
      const c = l.replace(/^\| ?| ?\|$/g, '').split(' | ').map((x) => x.trim());
      const [key, status, , source, lines, contract, check] = c, [film, name] = key.split(':');
      const g = byName.get(name) || { name, rows: [] };
      const copy = join(hdir, `${film}-${name}.js`);
      g.rows.push({ run, film, status, source: relative(root, join(hdir, '..', '..', source)), lines, contract, check,
        copy: existsSync(copy) ? relative(root, copy) : null, queue: relative(root, file) });
      byName.set(name, g);
    }
  }
  return [...byName.values()].map((g) => {
    const open = g.rows.filter((r) => ['proposed', 'flagged'].includes(r.status));
    const films = [...new Set(g.rows.map((r) => `${r.run}/${r.film}`))], domains = [...new Set(g.rows.map((r) => r.film))];
    const flagged = g.rows.filter((r) => r.check !== 'generic');
    return { name: g.name, variability: flagged.length ? 'flagged' : 'generic', why: [...new Set(flagged.map((r) => r.check))],
      films, domains, open: open.length > 0, statuses: [...new Set(g.rows.map((r) => r.status))],
      readiness: flagged.length ? 'keep in film (domain-shaped)' : domains.length >= 2 ? 'ready for review (2+ unrelated films)' : 'wait: needs 2+ unrelated films',
      contract: g.rows[0].contract, rows: g.rows };
  });
}

function readBacklog(root) {
  const file = join(root, '.studio', 'backlog.md');
  if (!existsSync(file)) return { file: null, items: [] };
  const items = [];
  let cur = null, done = false;
  for (const l of readFileSync(file, 'utf8').split('\n')) {
    const h = l.match(/^## (.*)$/);
    if (h) {
      if (/^done\b/i.test(h[1].trim())) { done = true; cur = null; continue; }
      const m = h[1].match(/^(\d+)\.\s*(.*)$/);
      cur = m && !done && !/~~|\(done\)/i.test(h[1]) ? { n: +m[1], title: m[2].trim(), wrong: '', proof: '' } : null;
      if (cur) items.push(cur);
      continue;
    }
    if (!cur) continue;
    const w = l.match(/^- What is wrong:\s*(.*)$/), p = l.match(/^- Proof to show:\s*(.*)$/);
    if (w) cur.wrong = w[1].trim();
    if (p) cur.proof = p[1].trim();
  }
  return { file: relative(root, file), items };
}

export function triage(root) {
  root = resolve(root);
  const atelier = join(root, 'atelier');
  if (!existsSync(atelier)) throw new Error(`no atelier/ folder in ${root} | fix: run from the Fable repository or pass --root <repo>`);
  const noteFiles = walk(atelier, (p) => basename(p) === 'FIELD-NOTES.md');
  const queueFiles = walk(atelier, (p) => basename(p) === 'queue.md' && basename(dirname(p)) === 'harvest');
  const log = readLog(root);
  const notes = readNotes(root, atelier, noteFiles);
  const groups = clusters(notes);
  for (const e of notes) {
    const d = log.notes.get(fp(e.kind, e.ref));
    e.triage = d ? (e.count > d.seen ? { ...d, state: 'back' } : { ...d, state: 'settled' }) : { state: 'open' };
  }
  const helpers = readQueues(root, atelier, queueFiles);
  for (const h of helpers) {
    const d = log.helpers.get(h.name.toLowerCase());
    h.triage = d ? (h.films.length > d.seen ? { ...d, state: 'back' } : { ...d, state: 'settled' }) : { state: h.open ? 'open' : 'settled' };
  }
  notes.sort((a, b) => b.count - a.count || b.films.length - a.films.length || a.ref.localeCompare(b.ref));
  helpers.sort((a, b) => b.domains.length - a.domains.length || b.films.length - a.films.length
    || (a.variability === b.variability ? 0 : a.variability === 'generic' ? -1 : 1) || a.name.localeCompare(b.name));
  const backlog = readBacklog(root);
  return {
    root,
    scanned: { fieldNotes: noteFiles.map((f) => relative(root, f)), harvestQueues: queueFiles.map((f) => relative(root, f)), backlog: backlog.file, triageLog: log.file },
    notes, clusters: groups, helpers, backlog: backlog.items,
  };
}

function board(t, all) {
  const live = (x) => all || x.triage.state !== 'settled';
  const notes = t.notes.filter(live), helpers = t.helpers.filter(live);
  const hidden = t.notes.length - notes.length + t.helpers.length - helpers.length;
  const mark = (x) => (x.triage.state === 'back' ? ` ↺ back (was ${x.triage.decision}, ${x.triage.where})` : x.triage.state === 'settled' ? ` ✓ ${x.triage.decision}` : '');
  const L = [];
  L.push('# Fable triage board', '');
  L.push(`Scanned inside this repo only: ${t.scanned.fieldNotes.length} FIELD-NOTES.md, ${t.scanned.harvestQueues.length} harvest queues, ${t.scanned.backlog || 'no backlog'}${t.scanned.triageLog ? `, ${t.scanned.triageLog}` : ''}.`);
  const raw = t.notes.reduce((s, e) => s + e.texts.length, 0);
  L.push(`Notes: ${raw} open lines -> ${t.notes.length} distinct kind | ref. Helpers: ${t.helpers.length}. Backlog: ${t.backlog.length} open.${hidden ? ` ${hidden} settled in TRIAGE-LOG.md hidden (--all shows them).` : ''}`, '');

  L.push('## Bucket A — Repeated agent field notes (most frequent first)', '');
  L.push('Friction the agents met while making films; not visible in the MP4s.', '');
  if (!notes.length) L.push('_none open_');
  else {
    L.push('| # | xN | kind | ref | films (domains) | sites | what the agent saw (first line) |', '|---|---|---|---|---|---|---|');
    notes.forEach((e, i) => L.push(`| A${i + 1} | x${e.count} | ${e.kind} | \`${esc(e.ref)}\`${mark(e)} | ${e.films.length} (${e.domains.join(', ') || '-'}) | ${esc(cut(e.sites.join(', '), 90))} | ${esc(cut(e.texts[0].text, 170))}${e.texts.length > 1 ? ` (+${e.texts.length - 1} more)` : ''}${e.touches.length ? ` — names: ${e.touches.map((x) => '`' + esc(x) + '`').join(', ')}` : ''} |`));
  }
  if (t.clusters.length) {
    L.push('', '**Linked clusters** (a note names another note\'s ref; likely one root cause):', '');
    for (const c of t.clusters) L.push(`- ${c.refs.map((r) => `\`${esc(r.ref)}\` (${r.kind}) x${r.count}`).join(' + ')} = **x${c.count}** across ${c.films.length} films (${c.domains.join(', ')})`);
  }

  L.push('', '## Bucket B — Harvested helpers (variability check protects films from looking alike)', '');
  L.push('`generic` = geometry, layout, motion or math words only; `flagged` = reads as one domain, stays in its film. Kit promotion needs 2+ unrelated films.', '');
  if (!helpers.length) L.push('_none open_');
  else {
    L.push('| # | helper | variability | films | domains | readiness | contract | source |', '|---|---|---|---|---|---|---|---|');
    helpers.forEach((h, i) => L.push(`| B${i + 1} | \`${h.name}\`${mark(h)} | ${h.variability}${h.why.length ? ` (${esc(h.why.join('; '))})` : ''} | ${h.films.length} | ${h.domains.join(', ')} | ${h.readiness} | ${esc(cut(h.contract, 120))} | ${h.rows.map((r) => esc(r.copy || `${r.source}:${r.lines}`)).join(', ')} |`));
  }

  L.push('', '## Bucket C — Owner observations and open backlog', '');
  L.push('Add what the owner saw or heard in the films (story, pace, look) as new rows before deciding.', '');
  if (!t.backlog.length) L.push('_backlog empty_');
  else {
    L.push('| # | backlog item | what is wrong |', '|---|---|---|');
    for (const b of t.backlog) L.push(`| C${b.n} | ${esc(b.title)} | ${esc(cut(b.wrong || '-', 170))} |`);
  }
  L.push('', 'Next: for each row decide kit (engine) / doc (`plugin-fable/*.md`) / defer / archive; log each decision in `atelier/TRIAGE-LOG.md`.');
  return L.join('\n');
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const o = args(process.argv.slice(2));
    if (o.help) { console.log('usage: node atelier/triage.mjs [--json] [--all] [--root <repo>]'); process.exit(0); }
    const t = triage(o.root ?? join(dirname(fileURLToPath(import.meta.url)), '..'));
    console.log(o.json ? JSON.stringify(t, null, 2) : board(t, o.all));
  } catch (e) { console.error(`triage: ${e.message}`); process.exit(2); }
}
