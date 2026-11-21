import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
const USAGE = 'usage: ink lesson series <show|add|loop> <slug> [flags]';

export function getSeriesDir(env = process.env) {
  return env.INKPRESS_SERIES_DIR
    ? path.resolve(env.INKPRESS_SERIES_DIR)
    : path.join(os.homedir(), '.inkpress', 'series');
}

function compareSemverDesc(a, b) {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pb[i] || 0) - (pa[i] || 0);
    if (diff !== 0) return diff;
  }
  return b.localeCompare(a);
}

function findHighestCacheMemoryPy(cacheDir) {
  if (!fs.existsSync(cacheDir)) return null;
  let dirs;
  try {
    dirs = fs.readdirSync(cacheDir).sort(compareSemverDesc);
  } catch {
    return null;
  }
  for (const ver of dirs) {
    const cand = path.join(cacheDir, ver, 'skills', 'class', 'scripts', 'memory.py');
    if (fs.existsSync(cand)) return cand;
  }
  return null;
}

export function findVizOsMemoryPy(env = process.env) {
  if (Object.prototype.hasOwnProperty.call(env, 'VIZOS_MEMORY_PY')) {
    const override = env.VIZOS_MEMORY_PY;
    if (!override) return null;
    return fs.existsSync(override) ? override : null;
  }
  const home = os.homedir();
  const cached = findHighestCacheMemoryPy(path.join(home, '.claude', 'plugins', 'cache', 'viz-learn', 'viz-os'))
    || findHighestCacheMemoryPy(path.join(home, '.codex', 'plugins', 'cache', 'viz-learn', 'viz-os'));
  if (cached) return cached;

  const candidates = [
    path.join(home, '.claude', 'plugins', 'marketplaces', 'viz-learn', 'plugins', 'viz-os', 'skills', 'class', 'scripts', 'memory.py'),
    path.join(home, '.gemini', 'config', 'plugins', 'viz-os', 'skills', 'class', 'scripts', 'memory.py'),
    path.join(home, '.claude', 'skills', 'class', 'scripts', 'memory.py'),
    path.join(home, '.gemini', 'config', 'skills', 'class', 'scripts', 'memory.py'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function seriesPathFor(slug, env = process.env) {
  if (!slug || !SLUG_RE.test(slug)) {
    throw new Error(`series slug ${JSON.stringify(slug || '')} must match [a-z0-9][a-z0-9-]*`);
  }
  return path.join(getSeriesDir(env), `${slug}.json`);
}

function readSeries(slug, env = process.env) {
  const file = seriesPathFor(slug, env);
  if (!fs.existsSync(file)) {
    return {
      file,
      existed: false,
      beforeText: null,
      doc: { series: slug, episodes: [], openLoops: [], blocks: {} },
    };
  }
  const beforeText = fs.readFileSync(file, 'utf8');
  const raw = JSON.parse(beforeText || '{}');
  const doc = {
    series: raw.series || slug,
    episodes: Array.isArray(raw.episodes) ? raw.episodes : [],
    openLoops: Array.isArray(raw.openLoops) ? raw.openLoops : [],
    blocks: raw.blocks && typeof raw.blocks === 'object' && !Array.isArray(raw.blocks) ? raw.blocks : {},
  };
  return { file, existed: true, beforeText, doc };
}

function writeIfChanged(file, beforeText, doc) {
  const nextText = JSON.stringify(doc, null, 2) + '\n';
  if (beforeText !== null && beforeText === nextText) {
    console.log(`series: unchanged ${file}`);
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, nextText, 'utf8');
  console.log(`series: wrote ${file}`);
}

function shellQuote(s) {
  return `'${String(s).replace(/'/g, `'\\''`)}'`;
}

function parseFlags(argv, boolFlags = new Set(), multiFlags = new Set()) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') {
      flags.help = true;
      continue;
    }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 2) {
        const k = a.slice(2, eq);
        const v = a.slice(eq + 1);
        if (multiFlags.has(k)) {
          if (!Array.isArray(flags[k])) flags[k] = [];
          flags[k].push(v);
        } else {
          flags[k] = v;
        }
        continue;
      }
      const k = a.slice(2);
      if (boolFlags.has(k)) {
        flags[k] = true;
        continue;
      }
      if (i + 1 >= argv.length) throw new Error(`flag --${k} requires a value`);
      const v = argv[++i];
      if (multiFlags.has(k)) {
        if (!Array.isArray(flags[k])) flags[k] = [];
        flags[k].push(v);
      } else {
        flags[k] = v;
      }
      continue;
    }
    pos.push(a);
  }
  return { pos, flags };
}

function cmdShow(rest) {
  const { pos, flags } = parseFlags(rest, new Set(['compact', 'json']));
  if (flags.help || !pos.length) {
    console.log('usage: ink lesson series show <slug> [--compact|--json]');
    return flags.help ? 0 : 1;
  }
  const { file, existed, doc } = readSeries(pos[0]);
  if (flags.compact || flags.json) {
    const out = { ok: true, existed, file, ...doc };
    console.log(flags.compact ? JSON.stringify(out) : JSON.stringify(out, null, 2));
    return 0;
  }
  if (!existed) {
    console.log(`series: no series "${pos[0]}" yet (${file})`);
    return 0;
  }
  console.log(`series: ${doc.series} (${doc.episodes.length} episodes, ${doc.openLoops.length} open loops, ${Object.keys(doc.blocks).length} blocks)`);
  for (const ep of doc.episodes) {
    const concepts = Array.isArray(ep.concepts) && ep.concepts.length ? ` [${ep.concepts.join(', ')}]` : '';
    const toy = ep.toy ? ` | toy: ${ep.toy}` : '';
    console.log(`  part ${ep.part}: ${ep.question} -> ${ep.path} (${ep.date})${concepts}${toy}`);
  }
  for (const q of doc.openLoops) console.log(`  open loop: ${q}`);
  for (const [concept, blk] of Object.entries(doc.blocks)) {
    console.log(`  block ${concept}: ${blk.lesson} @ beat "${blk.beat}"`);
  }
  return 0;
}

function sameEpisodeContent(a, b) {
  if (!a || !b) return false;
  return a.part === b.part
    && a.question === b.question
    && a.path === b.path
    && (a.toy || null) === (b.toy || null)
    && JSON.stringify(a.concepts || []) === JSON.stringify(b.concepts || []);
}

function cmdAdd(rest) {
  const { pos, flags } = parseFlags(rest, new Set(), new Set(['block']));
  if (flags.help || !pos.length) {
    console.log('usage: ink lesson series add <slug> --part <N> --question <Q> --path <file> [--concepts a,b] [--toy T] [--block concept=beat] [--date YYYY-MM-DD]');
    return flags.help ? 0 : 1;
  }
  const slug = pos[0];
  const part = Number(flags.part);
  const question = flags.question || flags.title || '';
  const lessonPath = flags.path || flags.lesson || '';
  if (!Number.isInteger(part) || part < 1) throw new Error('--part must be a positive integer');
  if (!question) throw new Error('--question is required');
  if (!lessonPath) throw new Error('--path is required');

  const { file, beforeText, doc } = readSeries(slug);
  const concepts = flags.concepts
    ? String(flags.concepts).split(',').map((s) => s.trim()).filter(Boolean)
    : [];
  const normPath = path.isAbsolute(lessonPath) ? lessonPath : lessonPath;
  const entry = {
    part,
    question,
    path: normPath,
    date: flags.date || new Date().toISOString().slice(0, 10),
    concepts,
    ...(flags.toy ? { toy: flags.toy } : {}),
  };

  const old = doc.episodes.find((ep) => ep.part === part);
  if (old && !flags.date && sameEpisodeContent(old, entry)) {
    entry.date = old.date;
  }
  doc.episodes = [...doc.episodes.filter((ep) => ep.part !== part), entry].sort((a, b) => a.part - b.part);

  const blockPairs = [];
  if (Array.isArray(flags.block)) blockPairs.push(...flags.block);
  if (flags.blocks) blockPairs.push(...String(flags.blocks).split(',').map((s) => s.trim()).filter(Boolean));
  for (const pair of blockPairs) {
    const eq = pair.indexOf('=');
    if (eq <= 0 || eq === pair.length - 1) throw new Error(`--block ${JSON.stringify(pair)} must be concept=beat`);
    const concept = pair.slice(0, eq).trim();
    const beat = pair.slice(eq + 1).trim();
    doc.blocks[concept] = { lesson: normPath, beat, part };
  }

  writeIfChanged(file, beforeText, doc);

  const memPy = findVizOsMemoryPy();
  if (memPy) {
    console.log(`learner note (optional, not run): python3 ${shellQuote(memPy)} learner --topic ${shellQuote(slug)} --note ${shellQuote(question)}`);
  }
  return 0;
}

function cmdLoop(rest) {
  const { pos, flags } = parseFlags(rest, new Set(['close']));
  if (flags.help || pos.length < 2) {
    console.log('usage: ink lesson series loop <slug> "<question>" [--close]');
    return flags.help ? 0 : 1;
  }
  const [slug, question] = pos;
  const { file, beforeText, doc } = readSeries(slug);
  if (flags.close) {
    doc.openLoops = doc.openLoops.filter((q) => q !== question);
  } else if (!doc.openLoops.includes(question)) {
    doc.openLoops = [...doc.openLoops, question];
  }
  writeIfChanged(file, beforeText, doc);
  return 0;
}

export function runSeries(argv = []) {
  const [sub, ...rest] = argv;
  if (!sub || sub === '-h' || sub === '--help') {
    console.log(USAGE);
    return sub ? 0 : 1;
  }
  try {
    if (sub === 'show') return cmdShow(rest);
    if (sub === 'add') return cmdAdd(rest);
    if (sub === 'loop') return cmdLoop(rest);
    console.log(`unknown series command ${JSON.stringify(sub)} | ${USAGE}`);
    return 1;
  } catch (err) {
    console.log(`FAIL series | ${err.message}`);
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = runSeries(process.argv.slice(2));
}
