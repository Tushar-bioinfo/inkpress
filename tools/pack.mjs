#!/usr/bin/env node
// Assemble the installable plugin in dist/inkpress/ from the sources.
//   node tools/pack.mjs            write dist/inkpress
//   node tools/pack.mjs --out DIR  write somewhere else
// Layout: .claude-plugin/plugin.json, gemini-extension.json, README.md,
//         skills/ink/{SKILL.md, HOSTS.md, bin/ink, _kit/<everything the command needs>}
//         skills/ink-lesson/{SKILL.md, TEACH.md, lesson/README.md, bin/ink} (shares ../ink/_kit)
//         skills/ink-motion/{SKILL.md, lesson/README.md, bin/ink} (shares ../ink/_kit)
//         skills/ink-audio/{SKILL.md, AUDIO-GUIDE.md, bin/ink} (shares ../ink/_kit)
//         skills/ink-video/{SKILL.md, TEACH-VIDEO.md, bin/ink} (shares ../ink/_kit)
// The target gets a marker file (.packed-by-inkpress). When the target already has it, files this run did not
// write (left over from an older pack, or state some build put there) are removed. A folder without the marker
// is never pruned. No out/ folder is ever copied.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCards } from '../cli/cards.mjs';

const __packFile = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__packFile), '..');

export const RUNTIME_SIGNATURES_HEADING = '## Runtime Signatures';
export const RUNTIME_SIGNATURES_TARGETS = Object.freeze([
  'skills/ink-video/TEACH-VIDEO.md',
  'skills/ink-lesson/SKILL.md',
  'skills/ink/SKILL.md',
]);
export const RUNTIME_SIGNATURES_NAMES = Object.freeze([
  'drawMarker',
  'strikeBox',
  'autoGlow',
  'ctx.beat',
]);

// Per-file byte ceilings for every packed skill doc (.md under dist/inkpress/skills, outside _kit).
// Formula: post-merge packed size rounded up to the next 1,000 B + 1,000 B headroom.
export const PACKED_DOC_BYTE_CEILINGS = Object.freeze({
  'skills/ink/SKILL.md': 10000,
  'skills/ink/HOSTS.md': 3000,
  'skills/ink-lesson/SKILL.md': 8000,
  'skills/ink-lesson/TEACH.md': 7000,
  'skills/ink-lesson/lesson/README.md': 9000,
  'skills/ink-motion/SKILL.md': 8000,
  'skills/ink-motion/lesson/README.md': 9000,
  'skills/ink-audio/SKILL.md': 6000,
  'skills/ink-audio/AUDIO-GUIDE.md': 4000,
  'skills/ink-video/SKILL.md': 6000,
  'skills/ink-video/TEACH-VIDEO.md': 27000,
});

function collectPackedSkillMdFiles(distRoot) {
  const skillsRoot = path.join(distRoot, 'skills');
  const out = [];
  if (!fs.existsSync(skillsRoot)) return out;

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '_kit' || entry.name === 'bin' || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.md')) out.push(full);
    }
  }

  for (const skillEntry of fs.readdirSync(skillsRoot, { withFileTypes: true })) {
    if (!skillEntry.isDirectory()) continue;
    walk(path.join(skillsRoot, skillEntry.name));
  }
  return out.sort();
}

/** Verify packed target docs each contain one `## Runtime Signatures` section naming the 4 runtime symbols. */
export function validatePackedDocsFloor(distDir) {
  const distRoot = path.resolve(distDir);
  const errors = [];

  for (const rel of RUNTIME_SIGNATURES_TARGETS) {
    const filePath = path.join(distRoot, rel);
    if (!fs.existsSync(filePath)) {
      errors.push(`${rel}: missing required packed doc`);
      continue;
    }
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    const headingIndices = [];
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trimEnd() === RUNTIME_SIGNATURES_HEADING) headingIndices.push(i);
    }
    if (headingIndices.length === 0) {
      errors.push(`${rel}: missing heading "${RUNTIME_SIGNATURES_HEADING}"`);
      continue;
    }
    if (headingIndices.length > 1) {
      errors.push(`${rel}: duplicate heading "${RUNTIME_SIGNATURES_HEADING}" (found ${headingIndices.length}, expected 1)`);
      continue;
    }
    const start = headingIndices[0] + 1;
    let end = lines.length;
    for (let i = start; i < lines.length; i++) {
      if (/^#{1,2}\s/.test(lines[i])) {
        end = i;
        break;
      }
    }
    const sectionText = lines.slice(start, end).join('\n');
    for (const name of RUNTIME_SIGNATURES_NAMES) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const prefix = name.includes('.') ? '(?<![A-Za-z0-9_.$])' : '(?<![A-Za-z0-9_$])';
      const re = new RegExp(`${prefix}${escaped}(?![A-Za-z0-9_$])`);
      if (!re.test(sectionText)) {
        errors.push(`${rel}: missing "${name}" inside "${RUNTIME_SIGNATURES_HEADING}"`);
      }
    }
  }

  return errors;
}

/** Verify every packed skill `.md` file has an explicit byte ceiling entry and does not exceed it. */
export function validatePackedDocCeilings(distDir, ceilings = PACKED_DOC_BYTE_CEILINGS) {
  const distRoot = path.resolve(distDir);
  const errors = [];

  for (const mdPath of collectPackedSkillMdFiles(distRoot)) {
    const relMd = path.relative(distRoot, mdPath).split(path.sep).join('/');
    const size = fs.statSync(mdPath).size;
    if (!Object.prototype.hasOwnProperty.call(ceilings, relMd)) {
      errors.push(`${relMd}: unknown packed doc (${size} B) has no entry in PACKED_DOC_BYTE_CEILINGS`);
      continue;
    }
    const ceiling = ceilings[relMd];
    if (size > ceiling) {
      errors.push(`${relMd}: ${size} B exceeds ceiling ${ceiling} B (+${size - ceiling} B)`);
    }
  }

  return errors;
}

// Validate packed skill markdown links (catch leaked repo paths like plugin-motion/SKILL.md or broken/escaping relative links).
export function validatePackedSkillLinks(distDir) {
  const distRoot = path.resolve(distDir);
  const broken = [];

  for (const mdPath of collectPackedSkillMdFiles(distRoot)) {
    const relMd = path.relative(distRoot, mdPath);
    const mdDir = path.dirname(mdPath);
    const rawText = fs.readFileSync(mdPath, 'utf8');
    const textNoUrls = rawText.replace(/https?:\/\/[^\s)>\]"']+/gi, '');

    const repoLeakRe = /\b(plugin(?:-[a-z]+)?\/[\w./-]+\.md)\b/g;
    for (const m of textNoUrls.matchAll(repoLeakRe)) {
      broken.push(`${relMd}: leaked repo path "${m[1]}" (use relative packed path under skills/)`);
    }

    const seenTargets = new Set();
    const mdLinkRe = /\[[^\]]+\]\(([^)\s]+)\)/g;
    for (const m of rawText.matchAll(mdLinkRe)) {
      const rawTarget = m[1];
      if (/^(?:https?:\/\/|mailto:|#)/i.test(rawTarget)) continue;
      const target = rawTarget.split(/[?#]/)[0];
      if (!target || !target.endsWith('.md')) continue;
      seenTargets.add(rawTarget);
      const resolved = path.resolve(mdDir, target);
      if (!resolved.startsWith(distRoot + path.sep)) {
        broken.push(`${relMd}: markdown link escapes dist root "${rawTarget}"`);
      } else if (!fs.existsSync(resolved)) {
        broken.push(`${relMd}: broken markdown link "${rawTarget}"`);
      }
    }

    const relPathRe = /(?<![A-Za-z0-9_.:/-])(\.\.?\/[\w./-]+\.md(?:[?#][^\s`'")\]]*)?)/g;
    for (const m of textNoUrls.matchAll(relPathRe)) {
      const rawTarget = m[1];
      if (seenTargets.has(rawTarget)) continue;
      const target = rawTarget.split(/[?#]/)[0];
      const resolved = path.resolve(mdDir, target);
      if (!resolved.startsWith(distRoot + path.sep)) {
        broken.push(`${relMd}: relative path escapes dist root "${rawTarget}"`);
      } else if (!fs.existsSync(resolved)) {
        broken.push(`${relMd}: broken relative path "${rawTarget}"`);
      }
    }
  }
  return [...new Set(broken)];
}

export function runPack(args = process.argv.slice(2)) {
const rootIdx = args.indexOf('--root');
const srcRoot = rootIdx !== -1 && args[rootIdx + 1] ? path.resolve(args[rootIdx + 1]) : ROOT;
const outIdx = args.indexOf('--out');
const hasOut = outIdx !== -1 && Boolean(args[outIdx + 1]);
const DIST = hasOut ? path.resolve(args[outIdx + 1]) : path.join(srcRoot, 'dist', 'inkpress');
const SKILL = path.join(DIST, 'skills', 'ink'), KIT = path.join(SKILL, '_kit');
const MARKER = path.join(DIST, '.packed-by-inkpress');
const version = fs.readFileSync(path.join(srcRoot, 'VERSION'), 'utf8').trim();
const DESC = 'Inkpress: one hand-drawn riso-print look for every teaching visual. Agents pick a form, fill in data and run one command; the kit draws, checks and exports a still, deck, live page or video.';

const canPrune = fs.existsSync(MARKER);
// Mark only a target that is ours: already marked, new or empty, or the default dist/inkpress. A foreign folder
// with other files in it is never marked, so a later pack can never prune it.
const foreign = hasOut && !canPrune && fs.existsSync(DIST) && fs.readdirSync(DIST).length > 0;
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
if (!args.includes('--skip-cards')) {
  const log = console.log;
  console.log = () => {};
  try { runCards({ write: true }); } finally { console.log = log; }
}

// The kit: only what `ink` reads at run time.
for (const d of ['cli', 'engine', 'forms', 'patterns', 'recipes', 'examples', 'lessons', 'cards', 'stickers']) copy(path.join(srcRoot, d), path.join(KIT, d));
for (const f of ['chrome', 'lint', 'numbers', 'zip', 'pptx', 'index']) copy(path.join(srcRoot, 'tools', f + '.mjs'), path.join(KIT, 'tools', f + '.mjs'));
if (fs.existsSync(path.join(srcRoot, 'tools', 'kokoro_synth.py'))) {
  copy(path.join(srcRoot, 'tools', 'kokoro_synth.py'), path.join(KIT, 'tools', 'kokoro_synth.py'));
}
for (const f of ['fig.html', 'lesson.html', 'video-stage.html', 'kit.index.js', 'kit.pairs.json', 'VERSION']) copy(path.join(srcRoot, f), path.join(KIT, f));
copy(path.join(srcRoot, 'lesson', 'shots.mjs'), path.join(KIT, 'lesson', 'shots.mjs'));
for (const f of ['ENGINE.md', 'DESIGN.md']) copy(path.join(srcRoot, f), path.join(KIT, 'docs', f));   // rung 4 (premium) only

// The agent-facing files and the launcher.
for (const f of ['SKILL.md', 'HOSTS.md']) copy(path.join(srcRoot, 'plugin', f), path.join(SKILL, f));
copy(path.join(srcRoot, 'plugin', 'README.md'), path.join(DIST, 'README.md'));
const launcher = fs.readFileSync(path.join(srcRoot, 'bin', 'ink'), 'utf8').replace(/'\.\.\/cli\//g, "'../_kit/cli/");
if (!launcher.includes("'../_kit/cli/main.mjs'")) throw new Error('launcher rewrite failed: bin/ink no longer imports ../cli/main.mjs');
write(path.join(SKILL, 'bin', 'ink'), launcher, 0o755);

// Second skill: ink-lesson shares ../ink/_kit via relative launcher import (zero duplicate engine copy).
const LESSON_SKILL = path.join(DIST, 'skills', 'ink-lesson');
for (const f of ['SKILL.md', 'TEACH.md']) copy(path.join(srcRoot, 'plugin-lesson', f), path.join(LESSON_SKILL, f));
if (fs.existsSync(path.join(srcRoot, 'lesson', 'README.md'))) {
  copy(path.join(srcRoot, 'lesson', 'README.md'), path.join(LESSON_SKILL, 'lesson', 'README.md'));
}
const lessonLauncher = fs.readFileSync(path.join(srcRoot, 'bin', 'ink'), 'utf8').replace(/'\.\.\/cli\//g, "'../../ink/_kit/cli/");
if (!lessonLauncher.includes("'../../ink/_kit/cli/main.mjs'")) {
  throw new Error('launcher rewrite failed: ink-lesson bin/ink no longer imports ../../ink/_kit/cli/main.mjs');
}
write(path.join(LESSON_SKILL, 'bin', 'ink'), lessonLauncher, 0o755);

// Third skill: ink-motion shares ../ink/_kit via relative launcher import (zero duplicate engine copy).
const MOTION_SKILL = path.join(DIST, 'skills', 'ink-motion');
const motionDir = path.join(srcRoot, 'plugin-motion');
for (const f of fs.readdirSync(motionDir)) {
  if (f.endsWith('.md')) copy(path.join(motionDir, f), path.join(MOTION_SKILL, f));
}
if (fs.existsSync(path.join(srcRoot, 'lesson', 'README.md'))) {
  copy(path.join(srcRoot, 'lesson', 'README.md'), path.join(MOTION_SKILL, 'lesson', 'README.md'));
}
const motionLauncher = fs.readFileSync(path.join(srcRoot, 'bin', 'ink'), 'utf8').replace(/'\.\.\/cli\//g, "'../../ink/_kit/cli/");
if (!motionLauncher.includes("'../../ink/_kit/cli/main.mjs'")) {
  throw new Error('launcher rewrite failed: ink-motion bin/ink no longer imports ../../ink/_kit/cli/main.mjs');
}
write(path.join(MOTION_SKILL, 'bin', 'ink'), motionLauncher, 0o755);

// Fourth skill: ink-audio shares ../ink/_kit via relative launcher import (zero duplicate engine copy).
const AUDIO_SKILL = path.join(DIST, 'skills', 'ink-audio');
const audioDir = path.join(srcRoot, 'plugin-audio');
for (const f of fs.readdirSync(audioDir)) {
  if (f.endsWith('.md')) copy(path.join(audioDir, f), path.join(AUDIO_SKILL, f));
}
const audioLauncher = fs.readFileSync(path.join(srcRoot, 'bin', 'ink'), 'utf8').replace(/'\.\.\/cli\//g, "'../../ink/_kit/cli/");
if (!audioLauncher.includes("'../../ink/_kit/cli/main.mjs'")) {
  throw new Error('launcher rewrite failed: ink-audio bin/ink no longer imports ../../ink/_kit/cli/main.mjs');
}
write(path.join(AUDIO_SKILL, 'bin', 'ink'), audioLauncher, 0o755);

// Fifth skill: ink-video shares ../ink/_kit via relative launcher import (zero duplicate engine copy).
const VIDEO_SKILL = path.join(DIST, 'skills', 'ink-video');
const videoDir = path.join(srcRoot, 'plugin-video');
for (const f of fs.readdirSync(videoDir)) {
  if (f.endsWith('.md')) copy(path.join(videoDir, f), path.join(VIDEO_SKILL, f));
}
const videoLauncher = fs.readFileSync(path.join(srcRoot, 'bin', 'ink'), 'utf8').replace(/'\.\.\/cli\//g, "'../../ink/_kit/cli/");
if (!videoLauncher.includes("'../../ink/_kit/cli/main.mjs'")) {
  throw new Error('launcher rewrite failed: ink-video bin/ink no longer imports ../../ink/_kit/cli/main.mjs');
}
write(path.join(VIDEO_SKILL, 'bin', 'ink'), videoLauncher, 0o755);

// Manifests.
write(path.join(DIST, '.claude-plugin', 'plugin.json'), JSON.stringify({
  name: 'inkpress', version, description: DESC, author: { name: 'Tushar Singh' },
  keywords: ['design-system', 'teaching', 'figures', 'slides', 'video', 'audio', 'riso'],
}, null, 2) + '\n');
write(path.join(DIST, 'gemini-extension.json'), JSON.stringify({ name: 'inkpress', version, description: DESC }, null, 2) + '\n');

const skill = fs.readFileSync(path.join(SKILL, 'SKILL.md'), 'utf8');
const desc = (skill.match(/^description: (.*)$/m) || [])[1] || '';
if (!/^name: ink$/m.test(skill) || !desc || desc.length >= 350) throw new Error(`SKILL.md frontmatter: name must be ink and description under 350 characters (now ${desc.length})`);

const lessonSkill = fs.readFileSync(path.join(LESSON_SKILL, 'SKILL.md'), 'utf8');
const lessonDesc = (lessonSkill.match(/^description: (.*)$/m) || [])[1] || '';
if (!/^name: ink-lesson$/m.test(lessonSkill) || !lessonDesc || lessonDesc.length >= 350) {
  throw new Error(`plugin-lesson/SKILL.md frontmatter: name must be ink-lesson and description under 350 characters (now ${lessonDesc.length})`);
}

const motionSkill = fs.readFileSync(path.join(MOTION_SKILL, 'SKILL.md'), 'utf8');
const motionDesc = (motionSkill.match(/^description: (.*)$/m) || [])[1] || '';
if (!/^name: ink-motion$/m.test(motionSkill) || !motionDesc || motionDesc.length >= 350) {
  throw new Error(`plugin-motion/SKILL.md frontmatter: name must be ink-motion and description under 350 characters (now ${motionDesc.length})`);
}

const audioSkill = fs.readFileSync(path.join(AUDIO_SKILL, 'SKILL.md'), 'utf8');
const audioDesc = (audioSkill.match(/^description: (.*)$/m) || [])[1] || '';
if (!/^name: ink-audio$/m.test(audioSkill) || !audioDesc || audioDesc.length >= 350) {
  throw new Error(`plugin-audio/SKILL.md frontmatter: name must be ink-audio and description under 350 characters (now ${audioDesc.length})`);
}

const videoSkill = fs.readFileSync(path.join(VIDEO_SKILL, 'SKILL.md'), 'utf8');
const videoDesc = (videoSkill.match(/^description: (.*)$/m) || [])[1] || '';
if (!/^name: ink-video$/m.test(videoSkill) || !videoDesc || videoDesc.length >= 350) {
  throw new Error(`plugin-video/SKILL.md frontmatter: name must be ink-video and description under 350 characters (now ${videoDesc.length})`);
}

if (!foreign) fs.writeFileSync(MARKER, `packed by tools/pack.mjs, inkpress ${version}. Files here that a pack did not write are removed by the next pack.\n`);
const removed = canPrune ? prune(DIST) : 0;

const floorErrors = validatePackedDocsFloor(DIST);
if (floorErrors.length > 0) {
  throw new Error(`packed docs floor check failed (${floorErrors.length}):\n  - ${floorErrors.join('\n  - ')}`);
}

const ceilingErrors = validatePackedDocCeilings(DIST);
if (ceilingErrors.length > 0) {
  throw new Error(`packed docs byte ceiling check failed (${ceilingErrors.length}):\n  - ${ceilingErrors.join('\n  - ')}`);
}

const brokenSkillLinks = validatePackedSkillLinks(DIST);
if (brokenSkillLinks.length > 0) {
  const detail = `packed skill doc link check found ${brokenSkillLinks.length} broken ref(s):\n  - ${brokenSkillLinks.join('\n  - ')}`;
  if (!args.includes('--no-strict-links')) {
    throw new Error(detail);
  }
  console.warn(`WARN ${detail}`);
}
const rel = path.relative(srcRoot, DIST);
console.log(`packed inkpress ${version}: ${files} files, ${(bytes / 1e6).toFixed(1)} MB -> ${rel && !rel.startsWith('..') ? rel : DIST}`
  + (canPrune ? ` (removed ${removed} stale)` : foreign ? ' (folder had other files: not marked, never pruned)' : ' (first pack with a marker: nothing pruned)'));
console.log(`skill folder (link this): ${SKILL}`);
console.log(`lesson skill folder (link this): ${LESSON_SKILL}`);
console.log(`motion skill folder (link this): ${MOTION_SKILL}`);
console.log(`audio skill folder (link this): ${AUDIO_SKILL}`);
console.log(`video skill folder (link this): ${VIDEO_SKILL}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __packFile) {
  runPack();
}
