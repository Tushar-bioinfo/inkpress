#!/usr/bin/env node
// Every shipped recipe in node vm, no Chrome: it resolves in both compositions for targets slide and column; it has
// op, in, use, topic, tags (subject first), question (at most 8 words) and answer; its id equals its file name; every
// {num:id} in the answer names a computed number; data names are at most 12 characters. Prints `PASS recipes (n/n)`.
//   node test/recipes.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const ctx = vm.createContext({ Ink: {} });
const run = (rel) => vm.runInContext(read(rel), ctx, { filename: rel });
run('engine/tokens.js');
run('engine/story.js');
run('kit.index.js');
for (const f of ctx.Ink.kitFiles) run(f);
for (const f of ['engine/tiles.js', 'engine/tiles-core.js', 'engine/tiles-bio.js', 'engine/detail-net.js', 'engine/detail-tissue.js']) run(f);   // picture tiles, as cli/kit.mjs loads them
const Ink = ctx.Ink;

const results = [];
function check(name, fn) {
  try { const msg = fn(); results.push([name, msg === true || msg === undefined ? null : msg]); } catch (e) { results.push([name, 'threw: ' + e.message]); }
}
const OPS = ['compare', 'relate', 'distribute', 'sequence', 'hierarchy', 'part-whole', 'transform', 'calc', 'lookup'];
const INS = ['points', 'series', 'groups', 'tree', 'steps', 'table', 'matrix', 'vectors', 'expr', 'parts'];
// The kit teaches any topic: the first tag names the subject, and the list is open on purpose.
const SUBJECTS = ['biology', 'statistics', 'linear-algebra', 'ml', 'civics', 'physics', 'chemistry', 'economics', 'history', 'general'];
function longNames(v, at, out) {
  if (Array.isArray(v)) v.forEach((x, i) => longNames(x, `${at}[${i}]`, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
    if (k === 'name' && typeof x === 'string' && x.length > 12) out.push(`${at}.name "${x}"`);
    else if (k === 'leaves') x.forEach((s, i) => { if (String(s).length > 12) out.push(`${at}.leaves[${i}] "${s}"`); });
    else longNames(x, `${at}.${k}`, out);
  }
  return out;
}

const files = fs.readdirSync(path.join(ROOT, 'recipes')).filter((f) => f.endsWith('.json')).sort();
check('at least 20 recipes', () => (files.length >= 20 ? true : `only ${files.length}`));
for (const f of files) {
  const id = f.replace(/\.json$/, '');
  let r;
  try { r = JSON.parse(read('recipes/' + f)); } catch (e) { results.push([`${id} parses`, e.message]); continue; }
  check(`${id}: id equals file name`, () => (r.id === id ? true : `id is ${JSON.stringify(r.id)}`));
  check(`${id}: facets and host text`, () => {
    const miss = ['op', 'in', 'use', 'topic', 'tags', 'question', 'answer'].filter((k) => r[k] == null || r[k] === '');
    if (miss.length) return 'missing ' + miss.join(', ');
    if (!OPS.includes(r.op)) return `op ${JSON.stringify(r.op)} is not one of ${OPS.join(' ')}`;
    if (!INS.includes(r.in)) return `in ${JSON.stringify(r.in)} is not one of ${INS.join(' ')}`;
    if (!Array.isArray(r.tags) || !SUBJECTS.includes(r.tags[0])) return `tags must start with one of ${SUBJECTS.join(', ')}`;
    if (r.question.trim().split(/\s+/).length > 8) return `question has ${r.question.trim().split(/\s+/).length} words (at most 8)`;
    if (/\n/.test(r.use)) return 'use is more than one line';
    const long = longNames(r.data, 'data', []);
    return long.length ? 'names over 12 characters: ' + long.join(', ') : true;
  });
  for (const target of ['slide', 'column']) for (const comp of ['static', 'timed']) {
    check(`${id}: resolves (${comp}, ${target})`, () => {
      const res = Ink.resolve(r, { comp, target });
      if (!res.ok) return res.errors[0];
      if (comp !== 'static' || target !== 'slide') return true;
      const have = new Set();
      for (const c of [res.fig.computed, res.fig.computedB, res.fig.computedLink]) if (c) for (const k of Object.keys(c.nums)) have.add((c.ns ? c.ns + '.' : '') + k);
      // cli/build.mjs fills only ids made of [a-zA-Z0-9_.-]; any other id would print raw.
      const bad = [...String(r.answer).matchAll(/\{num:([^}]+)\}/g)].map((m) => m[1]).filter((k) => !have.has(k) || !/^[a-zA-Z0-9_.-]+$/.test(k));
      return bad.length ? `answer names unknown numbers: ${bad.join(', ')} (known: ${[...have].join(', ')})` : true;
    });
  }
}

const failed = results.filter((x) => x[1]);
for (const [name, msg] of failed) console.log(`FAIL ${name}: ${msg}`);
console.log(`${failed.length ? 'FAIL' : 'PASS'} recipes (${results.length - failed.length}/${results.length})`);
process.exit(failed.length ? 1 : 0);
