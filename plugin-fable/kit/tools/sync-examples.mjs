#!/usr/bin/env node
// DEV ONLY (not used at run time): re-copy the example films from the studio and make each self-contained.
//   node kit/tools/sync-examples.mjs [<studio dir>]     default <plugin>/../atelier/fable
// The studio films read shared numbers from Fable.data (content/data.js). For each film this copies the blocks of
// data.js the film uses (the code that computes them, not their values) into the top of the film, as a local
// DATA object, and points F.data / Fable.data at it. So the numbers stay computed, and the film needs no other file.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STUDIO = resolve(process.argv[2] || join(PLUGIN, '..', 'atelier', 'fable'));
const FILMS = ['least-squares', 'softmax', 'dogma'];

/* data.js -> [{ key, code }] for each numbered block "(function () { ... D.<key> = ... })();", plus D.fmt */
const data = readFileSync(join(STUDIO, 'content', 'data.js'), 'utf8').split('\n');
const blocks = [];
let cur = null;
for (const line of data) {
  if (/^ {2}\/\* \d+\. /.test(line)) { cur = { lines: [line] }; blocks.push(cur); continue; }
  if (cur) {
    cur.lines.push(line);
    if (/^ {2}\}\)\(\);\s*$/.test(line)) cur = null;
  }
}
for (const b of blocks) {
  const m = b.lines.join('\n').match(/\bD\.(\w+)\s*=\s*\{/);
  if (!m) throw new Error('data.js block without "D.<key> = {": ' + b.lines[0]);
  b.key = m[1]; b.code = b.lines.join('\n');
}
const fmtLine = data.find((l) => /^\s*D\.fmt\s*=/.test(l));
if (!fmtLine) throw new Error('data.js has no D.fmt');

for (const id of FILMS) {
  let src = readFileSync(join(STUDIO, 'films', id + '.js'), 'utf8');
  const used = blocks.filter((b) => new RegExp(`\\b(D|data)\\.${b.key}\\b`).test(src));
  const needFmt = /\bfmt\b|D\.fmt/.test(src);
  if (!used.length) throw new Error(id + ': uses no Fable.data block');
  const pre = [
    '  /* ---------------------------------------------------------------- DATA (inlined from the studio\'s content/data.js',
    '     by kit/tools/sync-examples.mjs: the code that computes the numbers, so nothing is typed in) */',
    '  var DATA = (function () {',
    '    var D = {};',
    ...used.map((b) => b.code.split('\n').map((l) => '  ' + l).join('\n')),
    ...(needFmt ? ['  ' + fmtLine] : []),
    '    return D;',
    '  })();',
    '',
  ].join('\n');
  const open = src.indexOf('(function () {\n');
  if (open < 0) throw new Error(id + ': no "(function () {" wrapper');
  const at = open + '(function () {\n'.length;
  const body = src.slice(at).replace(/\bF\.data\b/g, 'DATA').replace(/\bFable\.data\b/g, 'DATA');
  src = src.slice(0, at).replace(/\bFable\.data\b/g, 'DATA') + pre + body;
  if (/\b(F|Fable)\.(data|figs)\b/.test(src)) throw new Error(id + ': still reads Fable.data or Fable.figs');
  writeFileSync(join(PLUGIN, 'examples', id + '.js'), src);
  console.log(`examples/${id}.js  (${used.map((b) => b.key).join(', ')}${needFmt ? ', fmt' : ''}; ${src.split('\n').length} lines)`);
}
