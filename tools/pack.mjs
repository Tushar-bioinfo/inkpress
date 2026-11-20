#!/usr/bin/env node
// Assemble the installable plugin in dist/inkpress/ from the sources.
//   node tools/pack.mjs            write dist/inkpress
//   node tools/pack.mjs --out DIR  write somewhere else
// Layout: .claude-plugin/plugin.json, gemini-extension.json, README.md,
//         skills/ink/{SKILL.md, HOSTS.md, bin/ink, _kit/<everything the command needs>}
// The target gets a marker file (.packed-by-inkpress). When the target already has it, files this run did not
// write (left over from an older pack, or state some build put there) are removed. A folder without the marker
// is never pruned. No out/ folder is ever copied.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCards } from '../cli/cards.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const DIST = args[0] === '--out' ? path.resolve(args[1]) : path.join(ROOT, 'dist', 'inkpress');
const SKILL = path.join(DIST, 'skills', 'ink'), KIT = path.join(SKILL, '_kit');
const MARKER = path.join(DIST, '.packed-by-inkpress');
const version = fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim();
const DESC = 'Inkpress: one hand-drawn riso-print look for every teaching visual. Agents pick a form, fill in data and run one command; the kit draws, checks and exports a still, deck, live page or video.';

const canPrune = fs.existsSync(MARKER);
// Mark only a target that is ours: already marked, new or empty, or the default dist/inkpress. A foreign folder
// with other files in it is never marked, so a later pack can never prune it.
const foreign = args[0] === '--out' && !canPrune && fs.existsSync(DIST) && fs.readdirSync(DIST).length > 0;
const written = new Set([MARKER]);
let files = 0, bytes = 0;
const skip = (name) => name === '.DS_Store' || name === 'parked.js' || name === 'out';
function copy(src, dst) {
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const n of fs.readdirSync(src)) if (!skip(n)) copy(path.join(src, n), path.join(dst, n));
  } else {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst); files++; bytes += st.size;
    written.add(dst);
  }
}
function write(dst, text, mode) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, text, mode ? { mode } : undefined); if (mode) fs.chmodSync(dst, mode);
  files++; bytes += Buffer.byteLength(text);
  written.add(dst);
}
// Remove every file under dir that this run did not write, then empty folders. Returns the count removed.
function prune(dir) {
  let removed = 0;
  for (const n of fs.readdirSync(dir)) {
    const p = path.join(dir, n);
    const st = fs.lstatSync(p);
    if (st.isDirectory()) {
      removed += prune(p);
      if (fs.readdirSync(p).length === 0) fs.rmdirSync(p);
    } else if (!written.has(p)) {
      fs.rmSync(p, { force: true });
      removed++;
    }
  }
  return removed;
}

// Fresh cards from the current forms and patterns (the hand-written cards/slot.md is kept as it is).
const log = console.log;
console.log = () => {};
try { runCards({ write: true }); } finally { console.log = log; }

// The kit: only what `ink` reads at run time.
for (const d of ['cli', 'engine', 'forms', 'patterns', 'recipes', 'examples', 'cards', 'stickers']) copy(path.join(ROOT, d), path.join(KIT, d));
for (const f of ['chrome', 'lint', 'numbers', 'zip', 'pptx', 'index']) copy(path.join(ROOT, 'tools', f + '.mjs'), path.join(KIT, 'tools', f + '.mjs'));
for (const f of ['fig.html', 'kit.index.js', 'kit.pairs.json', 'VERSION']) copy(path.join(ROOT, f), path.join(KIT, f));
for (const f of ['ENGINE.md', 'DESIGN.md']) copy(path.join(ROOT, f), path.join(KIT, 'docs', f));   // rung 4 (premium) only

// The agent-facing files and the launcher.
for (const f of ['SKILL.md', 'HOSTS.md']) copy(path.join(ROOT, 'plugin', f), path.join(SKILL, f));
copy(path.join(ROOT, 'plugin', 'README.md'), path.join(DIST, 'README.md'));
const launcher = fs.readFileSync(path.join(ROOT, 'bin', 'ink'), 'utf8').replace(/'\.\.\/cli\//g, "'../_kit/cli/");
if (!launcher.includes("'../_kit/cli/main.mjs'")) throw new Error('launcher rewrite failed: bin/ink no longer imports ../cli/main.mjs');
write(path.join(SKILL, 'bin', 'ink'), launcher, 0o755);

// Manifests.
write(path.join(DIST, '.claude-plugin', 'plugin.json'), JSON.stringify({
  name: 'inkpress', version, description: DESC, author: { name: 'Tushar Singh' },
  keywords: ['design-system', 'teaching', 'figures', 'slides', 'video', 'riso'],
}, null, 2) + '\n');
write(path.join(DIST, 'gemini-extension.json'), JSON.stringify({ name: 'inkpress', version, description: DESC }, null, 2) + '\n');

const skill = fs.readFileSync(path.join(SKILL, 'SKILL.md'), 'utf8');
const desc = (skill.match(/^description: (.*)$/m) || [])[1] || '';
if (!/^name: ink$/m.test(skill) || !desc || desc.length >= 350) throw new Error(`SKILL.md frontmatter: name must be ink and description under 350 characters (now ${desc.length})`);

if (!foreign) fs.writeFileSync(MARKER, `packed by tools/pack.mjs, inkpress ${version}. Files here that a pack did not write are removed by the next pack.\n`);
const removed = canPrune ? prune(DIST) : 0;
const rel = path.relative(ROOT, DIST);
console.log(`packed inkpress ${version}: ${files} files, ${(bytes / 1e6).toFixed(1)} MB -> ${rel && !rel.startsWith('..') ? rel : DIST}`
  + (canPrune ? ` (removed ${removed} stale)` : foreign ? ' (folder had other files: not marked, never pruned)' : ' (first pack with a marker: nothing pruned)'));
console.log(`skill folder (link this): ${SKILL}`);
