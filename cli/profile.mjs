import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'how',
  'in', 'into', 'is', 'it', 'of', 'on', 'or', 'the', 'to', 'what', 'why', 'with',
]);

const SINGULAR_MAP = {
  matrices: 'matrix',
  vectors: 'vector',
  layers: 'layer',
  neurons: 'neuron',
  networks: 'network',
  weights: 'weight',
  biases: 'bias',
  pixels: 'pixel',
  tokens: 'token',
  embeddings: 'embedding',
  distributions: 'distribution',
  rates: 'rate',
  samples: 'sample',
  guides: 'guide',
  columns: 'column',
  rows: 'row',
};

const TOPIC_PREREQS = [
  {
    triggers: ['neural', 'network', 'dense', 'layer', 'mlp', 'perceptron', 'neuron', 'linear', 'attention', 'transformer', 'embedding', 'deep', 'relu', 'activation', 'backprop', 'loss'],
    prereqs: ['vector', 'dot', 'matrix', 'cosine', 'unit', 'length', 'row', 'column', 'weight', 'bias', 'softmax', 'logit'],
  },
  {
    triggers: ['pca', 'svd', 'eigen', 'deconvolution', 'stain', 'least', 'square', 'projection', 'colour', 'color'],
    prereqs: ['vector', 'dot', 'matrix', 'variance', 'mean', 'unit', 'cosine', 'row', 'column'],
  },
  {
    triggers: ['poisson', 'binomial', 'glm', 'regression', 'logistic', 'likelihood', 'mle', 'ttest', 'hypothesis', 'stat', 'statistic', 'distribution', 'odds'],
    prereqs: ['mean', 'variance', 'rate', 'binomial', 'poisson', 'likelihood', 'exponential', 'design', 'overdispersion', 'equidispersion'],
  },
  {
    triggers: ['crispr', 'mageck', 'rnaseq', 'deseq', 'genomic', 'sequencing', 'guide'],
    prereqs: ['design', 'matrix', 'rate', 'poisson', 'overdispersion', 'likelihood', 'control', 'drug', 'sample', 'guide'],
  },
  {
    triggers: ['contrastive', 'ssl', 'similarity', 'cosine'],
    prereqs: ['vector', 'dot', 'unit', 'length', 'cosine', 'matrix'],
  },
];

const UNIVERSAL_CONFUSIONS = ['symbol', 'formula', 'table', 'knob', 'explained', 'nowhere'];

export function getLearnerPath(env = process.env) {
  const home = env.VIZOS_HOME ? path.resolve(env.VIZOS_HOME) : path.join(os.homedir(), '.viz-os');
  return path.join(home, 'learner.yaml');
}

function stripComment(str) {
  let quote = null;
  let depth = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (quote === "'") {
      if (ch === "'" && str[i + 1] === "'") { i++; continue; }
      if (ch === "'") quote = null;
      continue;
    }
    if (quote === '"') {
      if (ch === '\\') { i++; continue; }
      if (ch === '"') quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') { quote = ch; continue; }
    if (ch === '{' || ch === '[') { depth++; continue; }
    if (ch === '}' || ch === ']') { depth = Math.max(0, depth - 1); continue; }
    if (ch === '#' && depth === 0 && (i === 0 || /\s/.test(str[i - 1]))) {
      return str.slice(0, i).trimEnd();
    }
  }
  return str.trimEnd();
}

function unquoteScalar(raw) {
  const s = raw.trim();
  if (!s || s === '~' || s === 'null') return null;
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    return s.slice(1, -1)
      .replace(/\\n/g, '\n')
      .replace(/\\t/g, '\t')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }
  if (/^-?\d+(?:\.\d+)?$/.test(s)) return Number(s);
  return s;
}

function splitKeyVal(line) {
  let quote = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote === "'") {
      if (ch === "'" && line[i + 1] === "'") { i++; continue; }
      if (ch === "'") quote = null;
      continue;
    }
    if (quote === '"') {
      if (ch === '\\') { i++; continue; }
      if (ch === '"') quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') { quote = ch; continue; }
    if (ch === ':' && (i + 1 === line.length || /\s/.test(line[i + 1]))) {
      const key = unquoteScalar(line.slice(0, i).trim());
      if (key == null || key === '') return null;
      return { key: String(key), val: line.slice(i + 1).trim() };
    }
  }
  return null;
}

function splitFlowItems(inner) {
  const parts = [];
  let start = 0;
  let quote = null;
  let depth = 0;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (quote === "'") {
      if (ch === "'" && inner[i + 1] === "'") { i++; continue; }
      if (ch === "'") quote = null;
      continue;
    }
    if (quote === '"') {
      if (ch === '\\') { i++; continue; }
      if (ch === '"') quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') { quote = ch; continue; }
    if (ch === '{' || ch === '[') { depth++; continue; }
    if (ch === '}' || ch === ']') { depth = Math.max(0, depth - 1); continue; }
    if (ch === ',' && depth === 0) {
      parts.push(inner.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(inner.slice(start));
  return parts.map((p) => p.trim()).filter(Boolean);
}

function parseFlowMap(text) {
  const inner = text.trim().slice(1, -1);
  const obj = {};
  for (const part of splitFlowItems(inner)) {
    const kv = splitKeyVal(part);
    if (kv) obj[kv.key] = unquoteScalar(kv.val);
  }
  return obj;
}

export function parseLearnerYaml(text) {
  const root = {};
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  let section = null;
  let mode = null; // 'map' | 'list' | null
  let listItemIndent = -1;
  let currentItem = null; // { kind: 'scalar'|'map'|'flow', index?, obj?, indent?, keyIndent?, lastKey? }

  function appendListItem(afterDash, indent) {
    if (!Array.isArray(root[section])) root[section] = [];
    const arr = root[section];
    const trimmed = afterDash.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      arr.push(parseFlowMap(trimmed));
      currentItem = { kind: 'flow' };
      return;
    }
    const kv = splitKeyVal(trimmed);
    if (kv) {
      const obj = { [kv.key]: unquoteScalar(kv.val) };
      arr.push(obj);
      currentItem = { kind: 'map', obj, indent, keyIndent: null, lastKey: kv.key };
      return;
    }
    arr.push(unquoteScalar(trimmed));
    currentItem = { kind: 'scalar', index: arr.length - 1 };
  }

  for (const rawLine of lines) {
    const clean = stripComment(rawLine);
    if (!clean.trim()) continue;
    const indent = clean.match(/^ */)[0].length;
    const trimmed = clean.trim();

    if (indent === 0) {
      if ((trimmed === '-' || trimmed.startsWith('- ')) && section) {
        if (mode !== 'list') {
          mode = 'list';
          if (!Array.isArray(root[section])) root[section] = [];
        }
        listItemIndent = 0;
        appendListItem(trimmed.slice(1), 0);
        continue;
      }
      const kv = splitKeyVal(trimmed);
      if (!kv) continue;
      currentItem = null;
      listItemIndent = -1;
      if (kv.val === '[]') {
        root[kv.key] = [];
        section = kv.key;
        mode = 'list';
      } else if (kv.val === '{}') {
        root[kv.key] = {};
        section = kv.key;
        mode = 'map';
      } else if (kv.val === '') {
        root[kv.key] = null;
        section = kv.key;
        mode = null;
      } else {
        root[kv.key] = unquoteScalar(kv.val);
        section = null;
        mode = null;
      }
      continue;
    }

    if (!section) continue;
    if (mode === null) {
      if (trimmed === '-' || trimmed.startsWith('- ')) {
        mode = 'list';
        root[section] = [];
        listItemIndent = indent;
      } else if (splitKeyVal(trimmed)) {
        mode = 'map';
        root[section] = {};
      }
    }

    if (mode === 'list') {
      const isDash = trimmed === '-' || trimmed.startsWith('- ');
      if (isDash && (listItemIndent === -1 || indent <= listItemIndent)) {
        listItemIndent = indent;
        appendListItem(trimmed.slice(1), indent);
      } else if (currentItem && currentItem.kind === 'map') {
        if (currentItem.keyIndent === null && indent > currentItem.indent && splitKeyVal(trimmed)) {
          currentItem.keyIndent = indent;
        }
        const kv = (currentItem.keyIndent !== null && indent === currentItem.keyIndent) ? splitKeyVal(trimmed) : null;
        if (kv) {
          currentItem.obj[kv.key] = unquoteScalar(kv.val);
          currentItem.lastKey = kv.key;
        } else if (currentItem.lastKey) {
          const prev = currentItem.obj[currentItem.lastKey];
          const add = String(unquoteScalar(trimmed) ?? trimmed);
          currentItem.obj[currentItem.lastKey] = prev == null || prev === '' ? add : `${prev} ${add}`;
        }
      } else if (currentItem && currentItem.kind === 'scalar') {
        const arr = root[section];
        const prev = arr[currentItem.index];
        const add = String(unquoteScalar(trimmed) ?? trimmed);
        arr[currentItem.index] = prev == null || prev === '' ? add : `${prev} ${add}`;
      }
      continue;
    }

    if (mode === 'map') {
      const kv = splitKeyVal(trimmed);
      if (kv) {
        if (!root[section] || typeof root[section] !== 'object' || Array.isArray(root[section])) {
          root[section] = {};
        }
        root[section][kv.key] = unquoteScalar(kv.val);
      }
    }
  }
  return root;
}

export function readLearnerProfile(filePath = getLearnerPath()) {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    return { exists: false, path: resolved, data: null };
  }
  const text = fs.readFileSync(resolved, 'utf8');
  return { exists: true, path: resolved, data: parseLearnerYaml(text) };
}

function normalizeToken(w) {
  let t = w.toLowerCase();
  if (SINGULAR_MAP[t]) return SINGULAR_MAP[t];
  if (t.length > 4 && t.endsWith('s') && !t.endsWith('ss')) t = t.slice(0, -1);
  return SINGULAR_MAP[t] || t;
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map(normalizeToken)
    .filter((w) => w && !STOPWORDS.has(w));
}

function expandTopicTokens(topic) {
  const direct = new Set(tokenize(topic));
  const expanded = new Set(direct);
  for (const group of TOPIC_PREREQS) {
    if (group.triggers.some((trig) => direct.has(trig))) {
      for (const p of group.prereqs) expanded.add(p);
    }
  }
  return { direct, expanded };
}

function displayPath(filePath) {
  const home = os.homedir();
  return filePath.startsWith(home + path.sep) ? '~/' + filePath.slice(home.length + 1) : filePath;
}

function clip(str, max = 115) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  return s.length <= max ? s : s.slice(0, max - 3).trimEnd() + '...';
}

function inferDepthSummary(length, goal) {
  const l = String(length || '').toLowerCase();
  const g = String(goal || '').toLowerCase();
  if (!l && !g) return 'ask';
  let mapped = 'working';
  if (l === 'short' || l === 'brief' || l === 'overview') mapped = 'big-picture';
  else if (l === 'deep' && g.includes('hand')) mapped = 'working or full-maths';
  else if (l === 'deep' || g.includes('math')) mapped = 'full-maths';
  const tag = [length || '?', goal || '?'].join('/');
  return `answered (${tag} -> ${mapped})`;
}

export function summarizeProfile(result, topic = '') {
  if (!result || !result.exists || !result.data) {
    return [
      `profile: missing (${displayPath((result && result.path) || getLearnerPath())})`,
      'goal: unknown | length: unknown | voice: unknown',
      'prefers: none',
      'anchors: none',
      'knows: none',
      'connections: none',
      'confusions: none',
      'probe: ask all (prereqs, depth, output)',
    ].join('\n');
  }

  const d = result.data;
  const { direct, expanded } = expandTopicTokens(topic);
  const hasTopic = direct.size > 0;

  const prefers = (Array.isArray(d.prefers) ? d.prefers : []).slice(0, 3).map((x) => clip(x, 110));
  const anchors = (Array.isArray(d.anchors) ? d.anchors : []).map((x) => String(x).trim()).filter(Boolean);
  const knowsEntries = d.knows && typeof d.knows === 'object' && !Array.isArray(d.knows)
    ? Object.entries(d.knows)
    : [];
  const connections = Array.isArray(d.connections) ? d.connections.map((x) => String(x).trim()).filter(Boolean) : [];
  const confusions = Array.isArray(d.confusions) ? d.confusions.map((x) => String(x).trim()).filter(Boolean) : [];

  let matchedKnows = [];
  if (hasTopic) {
    matchedKnows = knowsEntries
      .map(([k, v]) => {
        const toks = tokenize(k.replace(/_/g, ' '));
        const directHits = toks.filter((t) => direct.has(t)).length;
        const expHits = toks.filter((t) => expanded.has(t)).length;
        return { k, v: Number(v), directHits, expHits };
      })
      .filter((x) => x.expHits > 0)
      .sort((a, b) => b.directHits - a.directHits || b.v - a.v || a.k.localeCompare(b.k));
  } else {
    matchedKnows = knowsEntries.map(([k, v]) => ({ k, v: Number(v), directHits: 0, expHits: 1 }));
  }

  let matchedConns = connections;
  if (hasTopic) {
    matchedConns = connections
      .map((c) => {
        const toks = tokenize(c);
        const hits = toks.filter((t) => expanded.has(t)).length;
        return { c, hits };
      })
      .filter((x) => x.hits > 0)
      .sort((a, b) => b.hits - a.hits)
      .map((x) => x.c);
  }

  const rankedConfs = confusions
    .map((c) => {
      const toks = tokenize(c);
      const topicHits = hasTopic ? toks.filter((t) => expanded.has(t)).length : 0;
      const univHits = toks.filter((t) => UNIVERSAL_CONFUSIONS.includes(t)).length;
      return { c, score: topicHits * 10 + univHits };
    })
    .filter((x) => !hasTopic || x.score > 0)
    .sort((a, b) => b.score - a.score);
  const shownConfs = (rankedConfs.length ? rankedConfs : confusions.map((c) => ({ c }))).slice(0, 3).map((x) => clip(x.c, 75));

  const skipNames = matchedKnows.filter((x) => x.v >= 2).map((x) => x.k);
  const gapNames = matchedKnows.filter((x) => x.v <= 1).map((x) => x.k);
  let prereqProbe = 'ask';
  if (hasTopic && matchedKnows.length) {
    const parts = [];
    if (skipNames.length) parts.push(`skip knows>=2: ${skipNames.slice(0, 4).join(', ')}`);
    if (gapNames.length) parts.push(`slow/ask: ${gapNames.slice(0, 4).join(', ')}`);
    prereqProbe = `partial (${parts.join('; ')})`;
  } else if (!hasTopic && knowsEntries.length) {
    prereqProbe = 'ask for target topic';
  }
  const depthProbe = inferDepthSummary(d.length, d.goal);
  const probeLine = `probe: prereqs=${prereqProbe} | depth=${depthProbe} | output=ask (default: stepper)`;

  const lines = [
    `profile: ${displayPath(result.path)}${topic ? ` | topic: ${topic}` : ''}`,
    `goal: ${d.goal || 'unknown'} | length: ${d.length || 'unknown'} | voice: ${d.voice || 'unknown'}`,
  ];

  if (prefers.length) {
    prefers.forEach((p, idx) => lines.push(`prefers (${idx + 1}/${prefers.length}): ${p}`));
  } else {
    lines.push('prefers: none');
  }

  lines.push(`anchors: ${anchors.length ? clip(anchors.join('; '), 130) : 'none'}`);

  if (hasTopic) {
    lines.push(
      matchedKnows.length
        ? `knows (match): ${matchedKnows.slice(0, 10).map((x) => `${x.k}=${x.v}`).join(', ')}`
        : `knows (match): none matched (${knowsEntries.length} in profile)`,
    );
  } else {
    lines.push(
      knowsEntries.length
        ? `knows (${knowsEntries.length}): ${knowsEntries.slice(0, 10).map(([k, v]) => `${k}=${v}`).join(', ')}${knowsEntries.length > 10 ? ', ...' : ''}`
        : 'knows: none',
    );
  }

  const connList = matchedConns.slice(0, 2).map((c) => clip(c, 120));
  if (connList.length) {
    for (const c of connList) lines.push(`connections: ${c}`);
  } else {
    lines.push(`connections: ${hasTopic ? 'none matched' : 'none'}`);
  }

  lines.push(`confusions: ${shownConfs.length ? shownConfs.join('; ') : 'none'}`);
  lines.push(probeLine);

  if (lines.length > 15) {
    const trimmed = lines.slice(0, 14);
    trimmed.push(probeLine);
    return trimmed.join('\n');
  }
  return lines.join('\n');
}

function parseProfileArgs(argv) {
  let topic = '';
  let file = '';
  let help = false;
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') {
      help = true;
    } else if (a.startsWith('--topic=')) {
      topic = a.slice(8);
    } else if (a === '--topic') {
      if (i + 1 >= argv.length) throw new Error('flag --topic requires a value');
      topic = argv[++i];
    } else if (a.startsWith('--file=')) {
      file = a.slice(7);
    } else if (a === '--file') {
      if (i + 1 >= argv.length) throw new Error('flag --file requires a value');
      file = argv[++i];
    } else if (!a.startsWith('-')) {
      pos.push(a);
    }
  }
  if (!topic && pos.length) topic = pos.join(' ');
  return { topic, file, help };
}

export function runProfile(argv = []) {
  let parsed;
  try {
    parsed = parseProfileArgs(argv);
  } catch (err) {
    console.log(`${err.message} | usage: ink lesson profile [--topic "<words>"] [--file <path>]`);
    return 1;
  }
  if (parsed.help) {
    console.log('usage: ink lesson profile [--topic "<words>"] [--file <path>]');
    return 0;
  }
  const filePath = parsed.file ? path.resolve(parsed.file) : getLearnerPath();
  const res = readLearnerProfile(filePath);
  console.log(summarizeProfile(res, parsed.topic));
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = runProfile(process.argv.slice(2));
}
