// A series: 2 to 4 connected episodes on one topic (init accepts 1 to 6), sharing one toy, one hero and the terms each episode taught.
// Zero dependencies. One JSON file per series: <project>/series/<slug>.json
//   { series, topic, toy, hero, episodes: [{ part, id, title, question, path, status, termsTaught, durationSec }],
//     openLoops: [{ text, openedBy, closedBy }] }
// Shared toy data and hero drawings live in <project>/series/<slug>-shared.js; a film with series: '<slug>' (or a
// use: [...] list) gets it loaded before the film file (tools/film.mjs useFiles, film.html &use=).
// fable series init <slug> --topic "..." --parts "Q1|Q2|Q3" [--toy "..."] [--hero "..."]
// fable series show <slug>
// fable series record <slug> --part N --id <filmId> [--title "..."] [--terms a,b] [--loop "..."] [--close-loop "..."] [--secs N]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, relative } from 'node:path';
import { writeJson, assertWritable } from './profile.mjs';

export class UsageError extends Error {}
const usage = (m) => new UsageError(m);
const SLUG = /^[\w-]+$/;
const clean = (s) => String(s).replace(/[\r\n]+/g, ' ').trim();

export const seriesPath = (dir, slug) => join(dir, 'series', `${slug}.json`);
export const sharedPath = (dir, slug) => join(dir, 'series', `${slug}-shared.js`);
function needSlug(slug, cmd) {
  if (!slug || !SLUG.test(slug)) throw usage(`usage: fable series ${cmd} <slug> ... | fix: a slug is letters, digits, - or _`);
}
export function loadSeries(dir, slug) {
  const f = seriesPath(dir, slug);
  if (!existsSync(f)) return null;
  try { return JSON.parse(readFileSync(f, 'utf8')); }
  catch (e) { throw usage(`${f} is not valid JSON (${e.message}) | fix: repair it`); }
}
const episode = (slug, part, question) => ({ part, id: `${slug}-${part}`, title: null, question: question || null, path: `films/${slug}-${part}.js`, status: 'planned', termsTaught: [], durationSec: null });

function init(dir, slug, o) {
  needSlug(slug, 'init');
  if (typeof o.topic !== 'string' || !o.topic.trim()) throw usage('fable series init needs --topic "..." | fix: --topic "what the series teaches"');
  if (typeof o.parts !== 'string' || !o.parts.trim()) throw usage('fable series init needs --parts "Q1|Q2|Q3" | fix: one question per episode, split by |');
  const qs = o.parts.split('|').map(clean).filter(Boolean);
  if (qs.length < 1 || qs.length > 6) throw usage(`--parts has ${qs.length} questions | fix: 1 to 6 questions, one per episode (2 to 4 episodes is the advice)`);
  const f = seriesPath(dir, slug);
  if (existsSync(f)) { console.log(`exists, not overwritten: ${f} | fix: fable series show ${slug}, or pick another slug`); return 1; }
  const S = { series: slug, topic: clean(o.topic), toy: typeof o.toy === 'string' ? clean(o.toy) : null, hero: typeof o.hero === 'string' ? clean(o.hero) : null,
    episodes: qs.map((q, k) => episode(slug, k + 1, q)), openLoops: [] };
  const sh = sharedPath(dir, slug);
  assertWritable(f); assertWritable(sh);   /* both checked before the first write: a refusal leaves nothing half made */
  writeJson(f, S);
  if (!existsSync(sh)) {
    writeFileSync(sh, `/* Shared by every episode of the series "${slug}" (${S.topic}).
   Loaded before each film that says Fable.film({ series: '${slug}', part: N, ... }): put the toy data and the hero's
   drawing function here once, so the episodes never drift apart. Keep it plain: data and functions, no film. */
window.SERIES = window.SERIES || {};
window.SERIES['${slug}'] = {
  toy: null,      /* the toy every episode works by hand${S.toy ? ': ' + S.toy.replace(/\*\//g, '* /') : ''} */
  hero: null      /* function (S, x, y, o) { ... } draws the hero${S.hero ? ': ' + S.hero.replace(/\*\//g, '* /') : ''} */
};
`);
  }
  console.log(`series ${slug}: ${S.episodes.length} episodes  ${f}`);
  console.log(`shared: ${sh}`);
  for (const e of S.episodes) console.log(`  next: fable new ${e.id} --title "${(e.question || '').replace(/"/g, "'")}"   then Fable.film({ series: '${slug}', part: ${e.part}, ... })`);
  return 0;
}

function show(dir, slug) {
  needSlug(slug, 'show');
  const S = loadSeries(dir, slug);
  if (!S) { console.log(`no series ${seriesPath(dir, slug)} | fix: fable series init ${slug} --topic "..." --parts "Q1|Q2"`); return 1; }
  console.log(`series ${S.series}: ${S.topic}`);
  if (S.toy) console.log(`  toy: ${S.toy}`);
  if (S.hero) console.log(`  hero: ${S.hero}`);
  const sh = sharedPath(dir, slug);
  console.log(`  shared: ${existsSync(sh) ? relative(dir, sh) : 'none'}`);
  const taught = [];
  for (const e of S.episodes || []) {
    const film = e.path && existsSync(join(dir, e.path)) ? 'film' : 'no film';
    const secs = e.durationSec ? ` ${Math.round(e.durationSec)} s` : '';
    console.log(`  ${e.part}. ${e.id} [${e.status}${secs}, ${film}] ${e.title || e.question || ''}${e.title && e.question ? ' — ' + e.question : ''}`);
    if (e.termsTaught && e.termsTaught.length) { console.log(`     taught: ${e.termsTaught.join(', ')}`); taught.push(...e.termsTaught); }
  }
  const open = (S.openLoops || []).filter((l) => !l.closedBy), closed = (S.openLoops || []).filter((l) => l.closedBy);
  for (const l of open) console.log(`  open loop (from part ${l.openedBy ?? '?'}): ${l.text}`);
  if (closed.length) console.log(`  closed loops: ${closed.length}`);
  console.log(`  terms taught so far: ${[...new Set(taught)].join(', ') || 'none'} (a later episode recalls them in one beat)`);
  return 0;
}

function probeSecs(mp4) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', mp4], { encoding: 'utf8', timeout: 15000 });
  const v = r.status === 0 ? parseFloat(r.stdout) : NaN;
  return Number.isFinite(v) ? +v.toFixed(1) : null;
}
function record(dir, slug, o) {
  needSlug(slug, 'record');
  const S = loadSeries(dir, slug);
  if (!S) { console.log(`no series ${seriesPath(dir, slug)} | fix: fable series init ${slug} --topic "..." --parts "Q1|Q2"`); return 1; }
  const part = Number(o.part);
  if (!Number.isInteger(part) || part < 1 || part > 12) throw usage('fable series record needs --part N (1, 2, 3 ...) | fix: --part 1');
  if (typeof o.id !== 'string' || !SLUG.test(o.id)) throw usage('fable series record needs --id <filmId> | fix: --id <the film id, films/<id>.js>');
  S.episodes = S.episodes || []; S.openLoops = S.openLoops || [];
  let e = S.episodes.find((x) => x.part === part);
  if (!e) { e = episode(slug, part, null); S.episodes.push(e); S.episodes.sort((a, b) => a.part - b.part); console.log(`  part ${part} is new: added to the series`); }
  e.id = o.id; e.path = `films/${o.id}.js`;
  if (typeof o.title === 'string' && o.title.trim()) e.title = clean(o.title);
  if (typeof o.terms === 'string') e.termsTaught = [...new Set([...(e.termsTaught || []), ...o.terms.split(',').map(clean).filter(Boolean)])];
  const mp4 = join(dir, 'out', o.id, `${o.id}.mp4`);
  if (o.secs !== undefined) { const v = Number(o.secs); if (!(v > 0)) throw usage(`--secs "${o.secs}" must be seconds > 0 | fix: --secs 180`); e.durationSec = v; }
  else if (existsSync(mp4)) e.durationSec = probeSecs(mp4) ?? e.durationSec;
  e.status = existsSync(mp4) ? 'built' : existsSync(join(dir, e.path)) ? 'drafted' : 'recorded';
  if (typeof o.loop === 'string' && o.loop.trim()) {
    const t = clean(o.loop);
    if (!S.openLoops.some((l) => l.text === t && !l.closedBy)) S.openLoops.push({ text: t, openedBy: part, closedBy: null });
  }
  if (typeof o['close-loop'] === 'string' && o['close-loop'].trim()) {
    const t = clean(o['close-loop']).toLowerCase(), open = S.openLoops.filter((l) => !l.closedBy);
    const hit = open.find((l) => l.text.toLowerCase() === t) || open.find((l) => l.text.toLowerCase().includes(t));
    if (!hit) throw usage(`no open loop matches "${o['close-loop']}" (open: ${open.map((l) => `"${l.text}"`).join(', ') || 'none'}) | fix: pass words from an open loop`);
    hit.closedBy = part;
  }
  writeJson(seriesPath(dir, slug), S);
  const open = S.openLoops.filter((l) => !l.closedBy).length;
  console.log(`series ${slug}: part ${part} = ${e.id} [${e.status}${e.durationSec ? ', ' + Math.round(e.durationSec) + ' s' : ''}], ${e.termsTaught.length} term${e.termsTaught.length === 1 ? '' : 's'}, ${open} open loop${open === 1 ? '' : 's'}`);
  return 0;
}

export function seriesCmd(dir, sub, slug, o = {}) {
  if (sub === 'init') return init(dir, slug, o);
  if (sub === 'show') return show(dir, slug);
  if (sub === 'record') return record(dir, slug, o);
  throw usage(`unknown series command "${sub || ''}" | fix: fable series init|show|record <slug>`);
}
