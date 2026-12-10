// A lecture series: 1 to 6 connected lectures on one topic, tracking lectures/<id>.html and shared data.
// Zero dependencies. One JSON file per series: <project>/series/<slug>.json
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { writeJson, assertWritable } from './profile.mjs';

export class UsageError extends Error {}
const usage = (m) => new UsageError(m);
const SLUG = /^[\w-]+$/;
const clean = (s) => String(s).replace(/[\r\n]+/g, ' ').trim();

export const seriesPath = (dir, slug) => join(dir, 'series', `${slug}.json`);
export const sharedPath = (dir, slug) => join(dir, 'series', `${slug}-shared.js`);
function needSlug(slug, cmd) {
  if (!slug || !SLUG.test(slug)) throw usage(`usage: fable-lecture series ${cmd} <slug> ... | fix: a slug is letters, digits, - or _`);
}
export function loadSeries(dir, slug) {
  const f = seriesPath(dir, slug);
  if (!existsSync(f)) return null;
  try { return JSON.parse(readFileSync(f, 'utf8')); }
  catch (e) { throw usage(`${f} is not valid JSON (${e.message}) | fix: repair it`); }
}
const partItem = (slug, part, question) => ({
  part, id: `${slug}-${part}`, title: null, question: question || null,
  path: `lectures/${slug}-${part}.html`, status: 'planned', termsTaught: []
});

function init(dir, slug, o) {
  needSlug(slug, 'init');
  if (typeof o.topic !== 'string' || !o.topic.trim()) throw usage('fable-lecture series init needs --topic "..." | fix: --topic "what the series teaches"');
  if (typeof o.parts !== 'string' || !o.parts.trim()) throw usage('fable-lecture series init needs --parts "Q1|Q2|Q3" | fix: one question per part, split by |');
  const qs = o.parts.split('|').map(clean).filter(Boolean);
  if (qs.length < 1 || qs.length > 6) throw usage(`--parts has ${qs.length} questions | fix: 1 to 6 questions`);
  const f = seriesPath(dir, slug);
  if (existsSync(f)) { console.log(`exists, not overwritten: ${f} | fix: fable-lecture series show ${slug}`); return 1; }
  const S = {
    series: slug, topic: clean(o.topic),
    toy: typeof o.toy === 'string' ? clean(o.toy) : null,
    hero: typeof o.hero === 'string' ? clean(o.hero) : null,
    episodes: qs.map((q, k) => partItem(slug, k + 1, q)),
    openLoops: []
  };
  const sh = sharedPath(dir, slug);
  assertWritable(f); assertWritable(sh);
  writeJson(f, S);
  if (!existsSync(sh)) {
    writeFileSync(sh, `/* Shared by every lecture in series "${slug}" (${S.topic}).
   Put shared toy data and helper drawing functions here once so parts never drift. */
window.SERIES = window.SERIES || {};
window.SERIES['${slug}'] = {
  toy: null,
  hero: null
};
`);
  }
  console.log(`series ${slug}: ${S.episodes.length} parts  ${f}`);
  console.log(`shared: ${sh}`);
  for (const e of S.episodes) console.log(`  next: fable-lecture new ${e.id} --title "${(e.question || '').replace(/"/g, "'")}"`);
  return 0;
}

function show(dir, slug) {
  needSlug(slug, 'show');
  const S = loadSeries(dir, slug);
  if (!S) { console.log(`no series ${seriesPath(dir, slug)} | fix: fable-lecture series init ${slug} --topic "..." --parts "Q1|Q2"`); return 1; }
  console.log(`series ${S.series}: ${S.topic}`);
  if (S.toy) console.log(`  toy: ${S.toy}`);
  if (S.hero) console.log(`  hero: ${S.hero}`);
  const sh = sharedPath(dir, slug);
  console.log(`  shared: ${existsSync(sh) ? relative(dir, sh) : 'none'}`);
  const taught = [];
  for (const e of S.episodes || []) {
    const src = e.path && existsSync(join(dir, e.path)) ? 'lecture' : 'no file';
    console.log(`  ${e.part}. ${e.id} [${e.status}, ${src}] ${e.title || e.question || ''}${e.title && e.question ? ' — ' + e.question : ''}`);
    if (e.termsTaught && e.termsTaught.length) { console.log(`     taught: ${e.termsTaught.join(', ')}`); taught.push(...e.termsTaught); }
  }
  const open = (S.openLoops || []).filter((l) => !l.closedBy), closed = (S.openLoops || []).filter((l) => l.closedBy);
  for (const l of open) console.log(`  open loop (from part ${l.openedBy ?? '?'}): ${l.text}`);
  if (closed.length) console.log(`  closed loops: ${closed.length}`);
  console.log(`  terms taught so far: ${[...new Set(taught)].join(', ') || 'none'}`);
  return 0;
}

function record(dir, slug, o) {
  needSlug(slug, 'record');
  const S = loadSeries(dir, slug);
  if (!S) { console.log(`no series ${seriesPath(dir, slug)} | fix: fable-lecture series init ${slug} --topic "..." --parts "Q1|Q2"`); return 1; }
  const part = Number(o.part);
  if (!Number.isInteger(part) || part < 1 || part > 12) throw usage('fable-lecture series record needs --part N (1, 2, 3 ...) | fix: --part 1');
  if (typeof o.id !== 'string' || !SLUG.test(o.id)) throw usage('fable-lecture series record needs --id <lectureId> | fix: --id <id in lectures/<id>.html>');
  S.episodes = S.episodes || []; S.openLoops = S.openLoops || [];
  let e = S.episodes.find((x) => x.part === part);
  if (!e) { e = partItem(slug, part, null); S.episodes.push(e); S.episodes.sort((a, b) => a.part - b.part); }
  e.id = o.id; e.path = `lectures/${o.id}.html`;
  if (typeof o.title === 'string' && o.title.trim()) e.title = clean(o.title);
  if (typeof o.terms === 'string') e.termsTaught = [...new Set([...(e.termsTaught || []), ...o.terms.split(',').map(clean).filter(Boolean)])];
  const built = join(dir, 'out', o.id, `${o.id}.html`);
  e.status = existsSync(built) ? 'built' : existsSync(join(dir, e.path)) ? 'drafted' : 'recorded';
  if (typeof o.loop === 'string' && o.loop.trim()) {
    const t = clean(o.loop);
    if (!S.openLoops.some((l) => l.text === t && !l.closedBy)) S.openLoops.push({ text: t, openedBy: part, closedBy: null });
  }
  if (typeof o['close-loop'] === 'string' && o['close-loop'].trim()) {
    const t = clean(o['close-loop']).toLowerCase(), open = S.openLoops.filter((l) => !l.closedBy);
    const hit = open.find((l) => l.text.toLowerCase() === t) || open.find((l) => l.text.toLowerCase().includes(t));
    if (!hit) throw usage(`no open loop matches "${o['close-loop']}" | fix: pass words from an open loop`);
    hit.closedBy = part;
  }
  writeJson(seriesPath(dir, slug), S);
  const open = S.openLoops.filter((l) => !l.closedBy).length;
  console.log(`series ${slug}: part ${part} = ${e.id} [${e.status}], ${e.termsTaught.length} terms, ${open} open loops`);
  return 0;
}

export function seriesCmd(dir, sub, slug, o = {}) {
  if (sub === 'init') return init(dir, slug, o);
  if (sub === 'show') return show(dir, slug);
  if (sub === 'record') return record(dir, slug, o);
  throw usage(`unknown series command "${sub || ''}" | fix: fable-lecture series init|show|record <slug>`);
}
