#!/usr/bin/env node
// Developer tool: resolve one figure spec in node vm and write the page script for fig.html.
//   node tools/fig.mjs <spec.json | recipe-id> [--comp static|timed] [--target slide|still|html|page|column|video]
// Prints the first resolve error and exits 1, or writes out/.ink/<id>.fig.js and prints its path.
// Render it: tools/shot.sh <id> plate rose out.png --t 0 --page fig.html
import path from 'node:path';
import { loadKit, loadSpecInput, writeFigScript } from '../cli/kit.mjs';

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf('--' + name); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const comp = opt('comp'), target = opt('target');
const src = args[0];
if (!src) { console.error('usage: node tools/fig.mjs <spec.json | recipe-id> [--comp static|timed] [--target slide]'); process.exit(1); }

const kit = loadKit();
const loaded = loadSpecInput(src, kit);
if (loaded.kind === 'error') { console.error(loaded.error); process.exit(1); }
if (loaded.kind === 'scene') { console.error(`${src}: expected a figure spec or recipe id`); process.exit(1); }

const r = kit.Ink.resolve(loaded.spec, { comp, target });
if (!r.ok) { console.error(r.errors[0]); process.exit(1); }
const out = writeFigScript(r.fig, { slotSrc: loaded.slotSrc, sourceLabel: `tools/fig.mjs from ${path.basename(src)}` });
console.log(path.relative(process.cwd(), out));
