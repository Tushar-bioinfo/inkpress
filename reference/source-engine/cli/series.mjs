import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
export const ALLOWED_PHASES = Object.freeze(['What', 'How', 'Why']);
export const MAX_NEW_IDEAS_PER_PART = 3;
const USAGE = 'usage: ink series <show|plan|add|loop> [slug] [flags]';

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

function deriveSlugFromFile(filePath) {
  const base = path.basename(String(filePath || 'series')).replace(/\.json$/i, '');
  const clean = base.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  return SLUG_RE.test(clean) ? clean : 'series';
}

export function resolveSeriesFile({ slug = '', file = '', env = process.env } = {}) {
  if (file) {
    const resolved = path.resolve(file);
    let resolvedSlug = slug;
    if (!resolvedSlug && fs.existsSync(resolved)) {
      try {
        const raw = JSON.parse(fs.readFileSync(resolved, 'utf8') || '{}');
        if (raw && typeof raw.series === 'string' && raw.series.trim()) {
          resolvedSlug = raw.series.trim();
        }
      } catch {
        // Defer JSON parse failure to readSeriesDoc.
      }
    }
    if (!resolvedSlug) resolvedSlug = deriveSlugFromFile(resolved);
    if (!SLUG_RE.test(resolvedSlug)) {
      throw new Error(`series slug ${JSON.stringify(resolvedSlug)} must match [a-z0-9][a-z0-9-]*`);
    }
    return { slug: resolvedSlug, file: resolved };
  }
  if (!slug || !SLUG_RE.test(slug)) {
    throw new Error(`series slug ${JSON.stringify(slug || '')} must match [a-z0-9][a-z0-9-]*`);
  }
  return { slug, file: path.join(getSeriesDir(env), `${slug}.json`) };
}

function normalizeHome(rawHome) {
  if (!rawHome || typeof rawHome !== 'object' || Array.isArray(rawHome)) return null;
  const out = {};
  if (rawHome.name != null && String(rawHome.name).trim()) out.name = String(rawHome.name).trim();
  if (rawHome.toyScript != null && String(rawHome.toyScript).trim()) out.toyScript = String(rawHome.toyScript).trim();
  if (rawHome.numbersFile != null && String(rawHome.numbersFile).trim()) out.numbersFile = String(rawHome.numbersFile).trim();
  if (rawHome.orientation != null && String(rawHome.orientation).trim()) out.orientation = String(rawHome.orientation).trim();
  if (rawHome.seed != null && rawHome.seed !== '') {
    const n = Number(rawHome.seed);
    out.seed = Number.isFinite(n) ? n : rawHome.seed;
  }
  for (const [k, v] of Object.entries(rawHome)) {
    if (!Object.prototype.hasOwnProperty.call(out, k) && v !== undefined) out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

export function normalizeSeriesDoc(raw, fallbackSlug = 'series') {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    series: typeof src.series === 'string' && src.series.trim() ? src.series.trim() : fallbackSlug,
    plan: Array.isArray(src.plan) ? src.plan : [],
    home: normalizeHome(src.home),
    episodes: Array.isArray(src.episodes) ? src.episodes : [],
    openLoops: Array.isArray(src.openLoops) ? src.openLoops : [],
    blocks: src.blocks && typeof src.blocks === 'object' && !Array.isArray(src.blocks) ? src.blocks : {},
    ruleSentences: Array.isArray(src.ruleSentences) ? src.ruleSentences : [],
    visualsUsed: Array.isArray(src.visualsUsed) ? src.visualsUsed : [],
  };
}

export function readSeriesDoc({ slug = '', file = '', env = process.env } = {}) {
  const resolved = resolveSeriesFile({ slug, file, env });
  if (!fs.existsSync(resolved.file)) {
    return {
      file: resolved.file,
      existed: false,
      beforeText: null,
      doc: normalizeSeriesDoc({}, resolved.slug),
    };
  }
  const beforeText = fs.readFileSync(resolved.file, 'utf8');
  const raw = JSON.parse(beforeText || '{}');
  return {
    file: resolved.file,
    existed: true,
    beforeText,
    doc: normalizeSeriesDoc(raw, resolved.slug),
  };
}

export function writeSeriesDoc(file, beforeText, doc) {
  const nextText = JSON.stringify(doc, null, 2) + '\n';
  if (beforeText !== null && beforeText === nextText) {
    return { written: false, file, text: nextText };
  }
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.${path.basename(file)}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`);
  try {
    fs.writeFileSync(tmp, nextText, 'utf8');
    fs.renameSync(tmp, file);
  } catch (err) {
    try { fs.unlinkSync(tmp); } catch {}
    throw err;
  }
  return { written: true, file, text: nextText };
}

function writeIfChanged(file, beforeText, doc) {
  const res = writeSeriesDoc(file, beforeText, doc);
  console.log(res.written ? `series: wrote ${file}` : `series: unchanged ${file}`);
  return res;
}

export function validateSeriesPlan(plan) {
  const errors = [];
  const warnings = [];
  if (plan == null) return { ok: true, errors, warnings };
  if (!Array.isArray(plan)) {
    return { ok: false, errors: ['plan must be an array'], warnings };
  }
  const seenParts = new Set();
  for (let i = 0; i < plan.length; i++) {
    const item = plan[i];
    const tag = `plan[${i}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`${tag}: expected an object`);
      continue;
    }
    const part = Number(item.part);
    if (!Number.isInteger(part) || part < 1) {
      errors.push(`${tag}.part: expected positive integer, got ${JSON.stringify(item.part)}`);
    } else if (seenParts.has(part)) {
      errors.push(`${tag}.part: duplicate part ${part}`);
    } else {
      seenParts.add(part);
    }
    if (!ALLOWED_PHASES.includes(item.phase)) {
      errors.push(`${tag}.phase: expected one of ${ALLOWED_PHASES.join('|')}, got ${JSON.stringify(item.phase)}`);
    }
    if (typeof item.question !== 'string' || !item.question.trim()) {
      errors.push(`${tag}.question: required non-empty string`);
    }
    if (!Array.isArray(item.newIdeas)) {
      errors.push(`${tag}.newIdeas: expected an array (<= ${MAX_NEW_IDEAS_PER_PART} ideas)`);
    } else {
      if (item.newIdeas.length > MAX_NEW_IDEAS_PER_PART) {
        errors.push(`${tag}.newIdeas: at most ${MAX_NEW_IDEAS_PER_PART} new ideas allowed per episode (got ${item.newIdeas.length})`);
      }
      if (item.newIdeas.some((x) => typeof x !== 'string' || !x.trim())) {
        errors.push(`${tag}.newIdeas: every idea must be a non-empty string`);
      }
    }
    if (item.buildsOn !== undefined && item.buildsOn !== null) {
      const okBuildsOn = typeof item.buildsOn === 'string'
        || (Array.isArray(item.buildsOn) && item.buildsOn.every((b) => typeof b === 'string' || Number.isInteger(b)));
      if (!okBuildsOn) {
        errors.push(`${tag}.buildsOn: expected string or array of strings/integers`);
      }
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

function isMeaningfulReachBackMeta(rb) {
  if (rb === true) return true;
  if (typeof rb === 'string') {
    const t = rb.trim().toLowerCase();
    return Boolean(t) && t !== 'false' && t !== 'no' && t !== 'none' && t !== 'null';
  }
  if (rb && typeof rb === 'object' && !Array.isArray(rb)) {
    if (rb.enabled === false) return false;
    return Object.entries(rb).some(([k, v]) => {
      if (k === 'enabled') return v === true;
      if (typeof v === 'string') return Boolean(v.trim());
      if (typeof v === 'number') return Number.isFinite(v);
      if (typeof v === 'boolean') return v === true;
      if (Array.isArray(v)) return v.length > 0;
      return Boolean(v);
    });
  }
  return false;
}

function hasEarlyReachBackThinkStop(scenes) {
  if (!Array.isArray(scenes)) return false;
  const firstThree = scenes.slice(0, 3);
  for (const scene of firstThree) {
    if (!scene || typeof scene !== 'object') continue;
    if (scene.think && scene.think.reachBack === true) return true;
    if (scene.reachBack === true && scene.think) return true;
    if (Array.isArray(scene.thinks) && scene.thinks.some((th) => th && th.reachBack === true)) return true;
    if (Array.isArray(scene.beats)) {
      for (const beat of scene.beats) {
        if (!beat || typeof beat !== 'object') continue;
        if (beat.think && beat.think.reachBack === true) return true;
        if (beat.kind === 'think' && beat.reachBack === true) return true;
      }
    }
  }
  return false;
}

export function validateEpisodeReachBack(episodeOrSpec, { part = null } = {}) {
  const errors = [];
  const warnings = [];
  const ep = episodeOrSpec && typeof episodeOrSpec === 'object' ? episodeOrSpec : {};
  const rawPart = part ?? ep.part ?? ep.series?.part ?? 1;
  const epPart = Number(rawPart);
  if (!Number.isInteger(epPart) || epPart < 2) {
    return { ok: true, errors, warnings, hasReachBack: false };
  }

  const hasMeta = isMeaningfulReachBackMeta(ep.reachBack) || isMeaningfulReachBackMeta(ep.series?.reachBack);
  const hasThink = hasEarlyReachBackThinkStop(ep.scenes);
  const hasReachBack = hasMeta || hasThink;

  if (!hasReachBack) {
    errors.push(`part ${epPart} (>= 2) requires reachBack metadata or a reachBack: true think stop in scenes 1-3`);
  }
  return { ok: errors.length === 0, errors, warnings, hasReachBack };
}

function normalizeVisualKey(s) {
  return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function unpackVisualsEntry(entry) {
  const analogies = [];
  const templates = [];
  if (!entry) return { analogies, templates };

  if (typeof entry === 'string') {
    const clean = entry.trim();
    if (/^T\d+\b/i.test(clean) || /^template:/i.test(clean)) {
      templates.push(clean.replace(/^template:\s*/i, '').trim());
    } else if (clean) {
      analogies.push(clean.replace(/^analogy:\s*/i, '').trim());
    }
    return { analogies, templates };
  }

  if (Array.isArray(entry)) {
    for (const item of entry) {
      const sub = unpackVisualsEntry(item);
      analogies.push(...sub.analogies);
      templates.push(...sub.templates);
    }
    return { analogies, templates };
  }

  if (typeof entry === 'object') {
    if (typeof entry.analogy === 'string' && entry.analogy.trim()) analogies.push(entry.analogy.trim());
    if (Array.isArray(entry.analogies)) {
      for (const a of entry.analogies) {
        if (typeof a === 'string' && a.trim()) analogies.push(a.trim());
      }
    }
    if (typeof entry.template === 'string' && entry.template.trim()) templates.push(entry.template.trim());
    if (Array.isArray(entry.templates)) {
      for (const t of entry.templates) {
        if (typeof t === 'string' && t.trim()) templates.push(t.trim());
      }
    }
    if (typeof entry.type === 'string' && typeof entry.value === 'string' && entry.value.trim()) {
      const k = entry.type.toLowerCase();
      if (k === 'analogy') analogies.push(entry.value.trim());
      if (k === 'template') templates.push(entry.value.trim());
    }
  }
  return { analogies, templates };
}

export function validateVisualsRepetition(seriesDoc) {
  const warnings = [];
  const doc = seriesDoc && typeof seriesDoc === 'object' ? seriesDoc : {};
  const episodes = Array.isArray(doc.episodes) ? [...doc.episodes].sort((a, b) => (a.part || 0) - (b.part || 0)) : [];
  const topVisuals = Array.isArray(doc.visualsUsed) ? doc.visualsUsed : [];

  const partRecords = new Map();
  const orphanRecords = [];

  for (const ep of episodes) {
    if (!ep || typeof ep !== 'object') continue;
    const part = Number.isInteger(ep.part) ? ep.part : null;
    const extracted = unpackVisualsEntry(ep.visualsUsed);
    if (part !== null) {
      partRecords.set(part, { part, analogies: [...extracted.analogies], templates: [...extracted.templates], fromEpisode: true });
    } else if (extracted.analogies.length || extracted.templates.length) {
      orphanRecords.push({ part: null, ...extracted });
    }
  }

  for (const item of topVisuals) {
    const extracted = unpackVisualsEntry(item);
    if (!extracted.analogies.length && !extracted.templates.length) continue;
    const part = item && typeof item === 'object' && !Array.isArray(item) && Number.isInteger(item.part) ? item.part : null;
    if (part !== null) {
      const existing = partRecords.get(part);
      if (!existing) {
        partRecords.set(part, { part, analogies: [...extracted.analogies], templates: [...extracted.templates], fromEpisode: false });
      } else {
        // Merge any extras not already tracked on the episode record without duplicating mirrored entries.
        const seenA = new Set(existing.analogies.map(normalizeVisualKey));
        for (const a of extracted.analogies) {
          if (!seenA.has(normalizeVisualKey(a))) {
            existing.analogies.push(a);
            seenA.add(normalizeVisualKey(a));
          }
        }
        if (existing.templates.length === 0) {
          existing.templates.push(...extracted.templates);
        } else {
          const seenT = new Set(existing.templates.map(normalizeVisualKey));
          for (const t of extracted.templates) {
            if (!seenT.has(normalizeVisualKey(t))) {
              existing.templates.push(t);
              seenT.add(normalizeVisualKey(t));
            }
          }
        }
      }
    } else {
      orphanRecords.push({ part: null, ...extracted });
    }
  }

  const ordered = [
    ...[...partRecords.values()].sort((a, b) => a.part - b.part),
    ...orphanRecords,
  ];

  const seenAnalogies = new Map(); // normAnalogy -> firstPartLabel
  const templateSeq = [];

  for (let idx = 0; idx < ordered.length; idx++) {
    const rec = ordered[idx];
    const partLabel = rec.part != null ? `part ${rec.part}` : `entry ${idx + 1}`;
    for (const analogy of rec.analogies) {
      const norm = normalizeVisualKey(analogy);
      if (!norm) continue;
      if (seenAnalogies.has(norm)) {
        const first = seenAnalogies.get(norm);
        if (first !== partLabel) {
          warnings.push(`visualsUsed: analogy ${JSON.stringify(analogy)} repeated (${first} and ${partLabel})`);
        }
      } else {
        seenAnalogies.set(norm, partLabel);
      }
    }
    for (const tpl of rec.templates) {
      const norm = normalizeVisualKey(tpl);
      if (norm) templateSeq.push({ partLabel, raw: tpl, norm });
    }
  }

  let runStart = 0;
  for (let i = 1; i <= templateSeq.length; i++) {
    if (i < templateSeq.length && templateSeq[i].norm === templateSeq[runStart].norm) continue;
    const runLen = i - runStart;
    if (runLen >= 3) {
      const sample = templateSeq[runStart];
      const partsDesc = [...new Set(templateSeq.slice(runStart, i).map((x) => x.partLabel))].join(', ');
      warnings.push(`visualsUsed: layout template ${JSON.stringify(sample.raw)} repeated ${runLen} consecutive times (${partsDesc})`);
    }
    runStart = i;
  }

  return { ok: true, warnings };
}

export function validateSeriesDoc(doc, { episodesByPart = null } = {}) {
  const errors = [];
  const warnings = [];
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    return { ok: false, errors: ['series document must be an object'], warnings };
  }

  const planCheck = validateSeriesPlan(doc.plan);
  errors.push(...planCheck.errors);
  warnings.push(...planCheck.warnings);

  if (doc.home !== undefined && doc.home !== null) {
    if (typeof doc.home !== 'object' || Array.isArray(doc.home)) {
      errors.push('home: expected an object or null');
    } else if (doc.home.seed !== undefined && doc.home.seed !== null && !Number.isFinite(Number(doc.home.seed))) {
      errors.push(`home.seed: expected a number, got ${JSON.stringify(doc.home.seed)}`);
    }
  }

  for (const ep of Array.isArray(doc.episodes) ? doc.episodes : []) {
    const mergedEp = episodesByPart && ep && ep.part != null && episodesByPart[ep.part]
      ? { ...ep, ...episodesByPart[ep.part], part: ep.part }
      : ep;
    const rbCheck = validateEpisodeReachBack(mergedEp);
    errors.push(...rbCheck.errors);
    warnings.push(...rbCheck.warnings);
  }

  const visCheck = validateVisualsRepetition(doc);
  warnings.push(...visCheck.warnings);

  return { ok: errors.length === 0, errors, warnings };
}

function shellQuote(s) {
  return `'${String(s).replace(/'/g, `'\\''`)}'`;
}

function splitCommaList(val) {
  if (!val) return [];
  const arr = Array.isArray(val) ? val : [val];
  const out = [];
  for (const item of arr) {
    for (const part of String(item).split(',')) {
      const clean = part.trim();
      if (clean) out.push(clean);
    }
  }
  return out;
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
  if (flags.help || (!pos.length && !flags.file)) {
    console.log('usage: ink series show <slug> [--file <path>] [--compact|--json]');
    return flags.help ? 0 : 1;
  }
  const { file, existed, doc } = readSeriesDoc({ slug: pos[0] || '', file: flags.file || '' });
  const check = validateSeriesDoc(doc);
  if (flags.compact || flags.json) {
    const out = { ok: check.ok, existed, file, ...doc, validation: check };
    console.log(flags.compact ? JSON.stringify(out) : JSON.stringify(out, null, 2));
    return 0;
  }
  if (!existed) {
    console.log(`series: no series "${pos[0] || doc.series}" yet (${file})`);
    return 0;
  }
  console.log(`series: ${doc.series} (${doc.episodes.length} episodes, ${doc.plan.length} planned, ${doc.openLoops.length} open loops, ${Object.keys(doc.blocks).length} blocks)`);
  if (doc.home) {
    const homeParts = [
      doc.home.name ? `name=${doc.home.name}` : null,
      doc.home.toyScript ? `toy=${doc.home.toyScript}` : null,
      doc.home.numbersFile ? `numbers=${doc.home.numbersFile}` : null,
      doc.home.orientation ? `orientation=${doc.home.orientation}` : null,
      doc.home.seed != null ? `seed=${doc.home.seed}` : null,
    ].filter(Boolean);
    if (homeParts.length) console.log(`  home: ${homeParts.join(', ')}`);
  }
  for (const pl of doc.plan) {
    const ideas = Array.isArray(pl.newIdeas) && pl.newIdeas.length ? ` | ideas: ${pl.newIdeas.join('; ')}` : '';
    const builds = pl.buildsOn ? ` | buildsOn: ${Array.isArray(pl.buildsOn) ? pl.buildsOn.join(', ') : pl.buildsOn}` : '';
    console.log(`  plan part ${pl.part} [${pl.phase}]: ${pl.question}${ideas}${builds}`);
  }
  for (const ep of doc.episodes) {
    const concepts = Array.isArray(ep.concepts) && ep.concepts.length ? ` [${ep.concepts.join(', ')}]` : '';
    const toy = ep.toy ? ` | toy: ${ep.toy}` : '';
    const phase = ep.phase ? ` [${ep.phase}]` : '';
    const rule = ep.ruleSentence ? ` | rule: ${ep.ruleSentence}` : '';
    console.log(`  part ${ep.part}${phase}: ${ep.question} -> ${ep.path} (${ep.date})${concepts}${toy}${rule}`);
  }
  for (const q of doc.openLoops) console.log(`  open loop: ${q}`);
  for (const [concept, blk] of Object.entries(doc.blocks)) {
    console.log(`  block ${concept}: ${blk.lesson} @ beat "${blk.beat}"`);
  }
  for (const w of check.warnings) console.log(`  WARN: ${w}`);
  for (const e of check.errors) console.log(`  ERR: ${e}`);
  return 0;
}

function cmdPlan(rest) {
  const { pos, flags } = parseFlags(
    rest,
    new Set(['compact', 'json']),
    new Set(['new-idea']),
  );
  if (flags.help || (!pos.length && !flags.file)) {
    console.log('usage: ink series plan [slug] [--file <path>] --part <N> --phase <What|How|Why> --question <Q> [--new-ideas a,b,c] [--builds-on "..."] [--home-name ...] [--toy-script ...] [--numbers-file ...] [--orientation ...] [--seed N]');
    return flags.help ? 0 : 1;
  }

  const { file, beforeText, doc } = readSeriesDoc({ slug: pos[0] || '', file: flags.file || '' });
  const hasHomeFlags = Boolean(flags['home-name'] || flags['toy-script'] || flags['numbers-file'] || flags.orientation || flags.seed != null);

  if (flags['plan-json']) {
    let rawPlan;
    const pArg = String(flags['plan-json']);
    if (fs.existsSync(pArg) && fs.statSync(pArg).isFile()) {
      rawPlan = JSON.parse(fs.readFileSync(pArg, 'utf8'));
    } else {
      rawPlan = JSON.parse(pArg);
    }
    if (!Array.isArray(rawPlan)) throw new Error('--plan-json must resolve to a JSON array of plan entries');
    doc.plan = rawPlan.sort((a, b) => (a.part || 0) - (b.part || 0));
  } else if (flags.part != null || flags.phase || flags.question || flags['new-ideas'] || flags['new-idea']) {
    const part = Number(flags.part);
    const phase = flags.phase || '';
    const question = flags.question || flags.title || '';
    const newIdeas = [
      ...splitCommaList(flags['new-ideas']),
      ...(Array.isArray(flags['new-idea']) ? flags['new-idea'].map((x) => String(x).trim()).filter(Boolean) : []),
    ];
    if (!Number.isInteger(part) || part < 1) throw new Error('--part must be a positive integer');
    if (!ALLOWED_PHASES.includes(phase)) throw new Error(`--phase must be one of ${ALLOWED_PHASES.join('|')}`);
    if (!question) throw new Error('--question is required');
    const buildsOn = flags['builds-on'] != null ? String(flags['builds-on']).trim() : undefined;
    const entry = {
      part,
      phase,
      question,
      newIdeas,
      ...(buildsOn ? { buildsOn } : {}),
    };
    doc.plan = [...doc.plan.filter((p) => p.part !== part), entry].sort((a, b) => a.part - b.part);
  } else if (!hasHomeFlags) {
    throw new Error('plan requires --part/--phase/--question, --plan-json, or --home-* flags');
  }

  if (hasHomeFlags) {
    const nextHome = { ...(doc.home || {}) };
    if (flags['home-name']) nextHome.name = String(flags['home-name']).trim();
    if (flags['toy-script']) nextHome.toyScript = String(flags['toy-script']).trim();
    if (flags['numbers-file']) nextHome.numbersFile = String(flags['numbers-file']).trim();
    if (flags.orientation) nextHome.orientation = String(flags.orientation).trim();
    if (flags.seed != null) {
      const seedNum = Number(flags.seed);
      if (!Number.isInteger(seedNum)) throw new Error(`--seed must be an integer, got ${JSON.stringify(flags.seed)}`);
      nextHome.seed = seedNum;
    }
    doc.home = nextHome;
  }

  const planCheck = validateSeriesPlan(doc.plan);
  if (!planCheck.ok) {
    throw new Error(planCheck.errors.join('; '));
  }

  writeIfChanged(file, beforeText, doc);
  return 0;
}

function sameEpisodeContent(a, b) {
  if (!a || !b) return false;
  const cmp = (ep) => ({
    part: ep.part,
    phase: ep.phase || null,
    question: ep.question,
    path: ep.path,
    videoPath: ep.videoPath || null,
    classPath: ep.classPath || null,
    toy: ep.toy || null,
    concepts: ep.concepts || [],
    ruleSentence: ep.ruleSentence || null,
    reachBack: ep.reachBack ?? null,
    visualsUsed: ep.visualsUsed || null,
  });
  return JSON.stringify(cmp(a)) === JSON.stringify(cmp(b));
}

function syncDerivedSeriesArrays(doc) {
  const ruleByPart = new Map();
  for (const r of Array.isArray(doc.ruleSentences) ? doc.ruleSentences : []) {
    if (r && typeof r === 'object' && Number.isInteger(r.part) && r.ruleSentence) {
      ruleByPart.set(r.part, r);
    }
  }
  for (const ep of doc.episodes) {
    if (ep && Number.isInteger(ep.part) && ep.ruleSentence) {
      ruleByPart.set(ep.part, {
        part: ep.part,
        ...(ep.phase ? { phase: ep.phase } : {}),
        ruleSentence: ep.ruleSentence,
      });
    }
  }
  if (ruleByPart.size > 0 || doc.ruleSentences.length > 0) {
    const unkeyed = (Array.isArray(doc.ruleSentences) ? doc.ruleSentences : [])
      .filter((r) => !(r && typeof r === 'object' && Number.isInteger(r.part)));
    doc.ruleSentences = [
      ...[...ruleByPart.values()].sort((a, b) => a.part - b.part),
      ...unkeyed,
    ];
  }

  const visByPart = new Map();
  for (const v of Array.isArray(doc.visualsUsed) ? doc.visualsUsed : []) {
    if (v && typeof v === 'object' && !Array.isArray(v) && Number.isInteger(v.part)) {
      visByPart.set(v.part, v);
    }
  }
  for (const ep of doc.episodes) {
    if (ep && Number.isInteger(ep.part) && ep.visualsUsed) {
      const { analogies, templates } = unpackVisualsEntry(ep.visualsUsed);
      visByPart.set(ep.part, {
        part: ep.part,
        ...(analogies.length ? { analogies } : {}),
        ...(templates.length ? { templates } : {}),
      });
    }
  }
  if (visByPart.size > 0 || doc.visualsUsed.length > 0) {
    const unkeyed = (Array.isArray(doc.visualsUsed) ? doc.visualsUsed : [])
      .filter((v) => !(v && typeof v === 'object' && !Array.isArray(v) && Number.isInteger(v.part)));
    doc.visualsUsed = [
      ...[...visByPart.values()].sort((a, b) => a.part - b.part),
      ...unkeyed,
    ];
  }
}

function cmdAdd(rest) {
  const { pos, flags } = parseFlags(
    rest,
    new Set(),
    new Set(['block', 'analogy', 'template']),
  );
  if (flags.help || (!pos.length && !flags.file)) {
    console.log('usage: ink series add [slug] [--file <path>] --part <N> --question <Q> --path <file> [--phase What|How|Why] [--video-path <mp4>] [--class-path <html>] [--concepts a,b] [--toy T] [--rule-sentence "..."] [--analogy "..."] [--template T1] [--reach-back "..."] [--block concept=beat] [--date YYYY-MM-DD]');
    return flags.help ? 0 : 1;
  }
  const slugArg = pos[0] || '';
  const part = Number(flags.part);
  const question = flags.question || flags.title || '';
  const lessonPath = flags.path || flags.lesson || '';
  if (!Number.isInteger(part) || part < 1) throw new Error('--part must be a positive integer');
  if (!question) throw new Error('--question is required');
  if (!lessonPath) throw new Error('--path is required');
  if (flags.phase && !ALLOWED_PHASES.includes(flags.phase)) {
    throw new Error(`--phase must be one of ${ALLOWED_PHASES.join('|')}`);
  }

  const { file, beforeText, doc } = readSeriesDoc({ slug: slugArg, file: flags.file || '' });
  const concepts = splitCommaList(flags.concepts);

  const analogies = [
    ...splitCommaList(flags.analogy),
    ...splitCommaList(flags.analogies),
  ];
  const templates = [
    ...splitCommaList(flags.template),
    ...splitCommaList(flags.templates),
  ];
  let visualsObj = null;
  if (flags.visuals) {
    const parsedVis = JSON.parse(String(flags.visuals));
    visualsObj = parsedVis;
  } else if (analogies.length || templates.length) {
    visualsObj = {
      ...(analogies.length ? { analogies } : {}),
      ...(templates.length ? { templates } : {}),
    };
  }

  let reachBackVal = undefined;
  if (flags['reach-back'] !== undefined) {
    const rawRb = String(flags['reach-back']).trim();
    if (rawRb.startsWith('{')) {
      reachBackVal = JSON.parse(rawRb);
    } else if (rawRb) {
      reachBackVal = rawRb;
    }
  } else if (flags['reach-back-part'] != null) {
    const rbp = Number(flags['reach-back-part']);
    if (!Number.isInteger(rbp) || rbp < 1) throw new Error('--reach-back-part must be a positive integer');
    reachBackVal = { fromPart: rbp };
  }

  // When --path points to an existing episode JSON file, validate its scenes/reachBack directly too.
  let loadedEpisodeSpec = null;
  const candidatePath = path.resolve(lessonPath);
  if (lessonPath.endsWith('.json') && fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
    try {
      loadedEpisodeSpec = JSON.parse(fs.readFileSync(candidatePath, 'utf8'));
    } catch (err) {
      throw new Error(`failed to parse episode JSON at ${lessonPath}: ${err.message}`);
    }
  }

  if (part >= 2) {
    const combinedForValidation = {
      ...(loadedEpisodeSpec && typeof loadedEpisodeSpec === 'object' ? loadedEpisodeSpec : {}),
      part,
      ...(reachBackVal !== undefined ? { reachBack: reachBackVal } : {}),
    };
    const rbCheck = validateEpisodeReachBack(combinedForValidation, { part });
    if (!rbCheck.ok) {
      throw new Error(rbCheck.errors.join('; '));
    }
  }

  const normPath = path.isAbsolute(lessonPath) ? lessonPath : lessonPath;
  const entry = {
    part,
    ...(flags.phase ? { phase: flags.phase } : {}),
    question,
    path: normPath,
    ...(flags['video-path'] ? { videoPath: String(flags['video-path']) } : {}),
    ...(flags['class-path'] ? { classPath: String(flags['class-path']) } : {}),
    date: flags.date || new Date().toISOString().slice(0, 10),
    concepts,
    ...(flags.toy ? { toy: flags.toy } : {}),
    ...(flags['rule-sentence'] ? { ruleSentence: String(flags['rule-sentence']).trim() } : {}),
    ...(reachBackVal !== undefined ? { reachBack: reachBackVal } : {}),
    ...(visualsObj ? { visualsUsed: visualsObj } : {}),
  };

  const old = doc.episodes.find((ep) => ep.part === part);
  if (old && !flags.date && sameEpisodeContent(old, entry)) {
    entry.date = old.date;
  }
  doc.episodes = [...doc.episodes.filter((ep) => ep.part !== part), entry].sort((a, b) => a.part - b.part);

  const blockPairs = [];
  if (Array.isArray(flags.block)) blockPairs.push(...flags.block);
  if (flags.blocks) blockPairs.push(...splitCommaList(flags.blocks));
  for (const pair of blockPairs) {
    const eq = pair.indexOf('=');
    if (eq <= 0 || eq === pair.length - 1) throw new Error(`--block ${JSON.stringify(pair)} must be concept=beat`);
    const concept = pair.slice(0, eq).trim();
    const beat = pair.slice(eq + 1).trim();
    doc.blocks[concept] = { lesson: normPath, beat, part };
  }

  syncDerivedSeriesArrays(doc);

  const visCheck = validateVisualsRepetition(doc);
  for (const w of visCheck.warnings) {
    console.log(`WARN series | ${w}`);
  }

  writeIfChanged(file, beforeText, doc);

  const memPy = findVizOsMemoryPy();
  if (memPy) {
    console.log(`learner note (optional, not run): python3 ${shellQuote(memPy)} learner --topic ${shellQuote(doc.series)} --note ${shellQuote(question)}`);
  }
  return 0;
}

function cmdLoop(rest) {
  const { pos, flags } = parseFlags(rest, new Set(['close']));
  const minPos = flags.file ? 1 : 2;
  if (flags.help || pos.length < minPos) {
    console.log('usage: ink series loop [slug] "<question>" [--file <path>] [--close]');
    return flags.help ? 0 : 1;
  }
  const slug = pos.length >= 2 ? pos[0] : '';
  const question = pos.length >= 2 ? pos[1] : pos[0];
  const { file, beforeText, doc } = readSeriesDoc({ slug, file: flags.file || '' });
  if (flags.close) {
    doc.openLoops = doc.openLoops.filter((q) => q !== question);
  } else if (!doc.openLoops.includes(question)) {
    doc.openLoops = [...doc.openLoops, question];
  }
  writeIfChanged(file, beforeText, doc);
  return 0;
}

function flagsToArgv(pos, flags) {
  const out = [...(pos || [])];
  for (const [k, v] of Object.entries(flags || {})) {
    if (k === 'help') { out.push('--help'); continue; }
    const vals = Array.isArray(v) ? v : [v];
    for (const one of vals) {
      if (one === true) out.push(`--${k}`);
      else if (one !== false && one != null) out.push(`--${k}`, String(one));
    }
  }
  return out;
}

export function runSeries(argvOrPos = [], maybeFlags = null) {
  const argv = Array.isArray(argvOrPos) && maybeFlags && typeof maybeFlags === 'object'
    ? flagsToArgv(argvOrPos, maybeFlags)
    : (Array.isArray(argvOrPos) ? argvOrPos : []);

  const [sub, ...rest] = argv;
  if (!sub || sub === '-h' || sub === '--help') {
    console.log(USAGE);
    return sub ? 0 : 1;
  }
  try {
    if (sub === 'show') return cmdShow(rest);
    if (sub === 'plan') return cmdPlan(rest);
    if (sub === 'add') return cmdAdd(rest);
    if (sub === 'loop') return cmdLoop(rest);
    console.log(`unknown series command ${JSON.stringify(sub)} | ${USAGE}`);
    return 1;
  } catch (err) {
    console.log(`FAIL series | ${err.message}`);
    return 1;
  }
}

export const runSeriesCmd = runSeries;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = runSeries(process.argv.slice(2));
}
