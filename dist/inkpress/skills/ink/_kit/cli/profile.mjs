import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ALLOWED_LEARNER_VOICES = Object.freeze(['short', 'full']);
const DISALLOWED_LEARNER_KEYS = new Set(['ink_media', 'inkMedia']);

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'how',
  'in', 'into', 'is', 'it', 'of', 'on', 'or', 'the', 'to', 'what', 'why', 'with',
]);

const GENERIC_QUALIFIERS = new Set([
  'unknown', 'known', 'true', 'basic', 'basics', 'simple', 'intro', 'introduction',
  'concept', 'idea', 'topic', 'value', 'values', 'number', 'numbers', 'level',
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
  degrees: 'degree',
  values: 'value',
  errors: 'error',
  deviations: 'deviation',
  intervals: 'interval',
  means: 'mean',
  variances: 'variance',
  symbols: 'symbol',
  formulas: 'formula',
  counts: 'count',
  probabilities: 'probability',
  hypotheses: 'hypothesis',
  derivatives: 'derivative',
  gradients: 'gradient',
  eigenvectors: 'eigenvector',
  eigenvalues: 'eigenvalue',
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

// Canonical synonym clusters kept domain-agnostic and careful NOT to conflate distinct symbols
// (e.g. population sigma vs sample sd stay in separate groups).
const CONCEPT_SYNONYM_GROUPS = [
  ['df', 'dof', 'degrees of freedom', 'degree of freedom'],
  ['sigma', 'population sigma', 'unknown sigma', 'population sd', 'population standard deviation', 'pop sd', 'pop sigma', 'true sd', 'true sigma'],
  ['mu', 'population mean', 'true mean', 'pop mean'],
  ['xbar', 'x bar', 'sample mean'],
  ['se', 'sem', 'standard error', 'std error', 'standard error of mean', 'standard error of the mean'],
  ['sd', 'std', 'stdev', 'standard deviation', 'std dev', 'sample sd', 'sample standard deviation'],
  ['var', 'variance', 'sample variance', 's squared'],
  ['ci', 'confidence interval', 'interval estimate', 'confidence bound', 't interval'],
  ['me', 'moe', 'margin of error'],
  ['critical value', 'crit value', 'tstar', 'zstar', 't star', 'z star', 'cutoff', 't cutoff', 'z cutoff', 't critical', 'z critical', 'quantile'],
  ['t distribution', 'student t', 't dist', 't curve', 't table', 't basics'],
  ['z score', 'z distribution', 'normal distribution', 'gaussian', 'standard normal', 'z table'],
  ['p value', 'pval', 'significance level', 'alpha', 'tail area', 'tail probability'],
  ['hypothesis test', 't test', 'ttest', 'null hypothesis', 'h0'],
  ['glm', 'generalized linear model', 'regression', 'linear regression', 'logistic regression'],
  ['mle', 'maximum likelihood', 'likelihood', 'log likelihood'],
  ['kl', 'kl divergence', 'kullback leibler', 'cross entropy', 'entropy'],
  ['pca', 'principal component', 'svd', 'singular value', 'eigenvalue', 'eigenvector'],
  ['dot product', 'inner product', 'scalar product'],
  ['matrix multiplication', 'matmul', 'matrix product', 'linear map'],
  ['vector', 'column vector', 'row vector'],
  ['bayes', 'bayesian', 'posterior', 'prior', 'conditional probability'],
  ['derivative', 'gradient', 'partial derivative', 'chain rule', 'backprop', 'backpropagation'],
  ['odds ratio', 'log odds', 'logit', 'relative risk', 'rr'],
  ['overdispersion', 'negative binomial', 'quasipoisson', 'equidispersion'],
  ['rnaseq', 'rna seq', 'deseq', 'deseq2', 'differential expression', 'count data'],
];

const PHRASE_TO_GROUP = new Map();
const GROUP_PHRASES = [];

function normalizeMathText(text) {
  return String(text || '')
    .replace(/x\u0304/gi, ' xbar ')
    .replace(/x̄/gi, ' xbar ')
    .replace(/t[*∗]/gi, ' tstar ')
    .replace(/z[*∗]/gi, ' zstar ')
    .replace(/σ/g, ' sigma ')
    .replace(/μ/g, ' mu ')
    .replace(/α/g, ' alpha ')
    .replace(/β/g, ' beta ')
    .replace(/χ/g, ' chi ')
    .replace(/λ/g, ' lambda ')
    .replace(/π/g, ' pi ')
    .replace(/[_-]+/g, ' ');
}

function normalizeToken(w) {
  let t = w.toLowerCase();
  if (SINGULAR_MAP[t]) return SINGULAR_MAP[t];
  if (t.length > 4 && t.endsWith('s') && !t.endsWith('ss')) t = t.slice(0, -1);
  return SINGULAR_MAP[t] || t;
}

function tokenize(text) {
  return normalizeMathText(text)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map(normalizeToken)
    .filter((w) => w && !STOPWORDS.has(w));
}

function canonicalPhrase(text) {
  return tokenize(text).join(' ');
}

CONCEPT_SYNONYM_GROUPS.forEach((group, idx) => {
  const normalizedList = [];
  for (const raw of group) {
    const norm = canonicalPhrase(raw);
    if (norm) {
      normalizedList.push(norm);
      if (!PHRASE_TO_GROUP.has(norm)) PHRASE_TO_GROUP.set(norm, idx);
    }
  }
  GROUP_PHRASES.push([...new Set(normalizedList)]);
});

const UNIVERSAL_CONFUSIONS = ['symbol', 'formula', 'table', 'knob', 'explained', 'nowhere'];

export function getLearnerPath(env = process.env) {
  const home = env.VIZOS_HOME ? path.resolve(env.VIZOS_HOME) : path.join(os.homedir(), '.viz-os');
  return path.join(home, 'learner.yaml');
}

function canStartQuote(str, i) {
  return i === 0 || /[\s:,\[{]/.test(str[i - 1]);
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
    if ((ch === "'" || ch === '"') && canStartQuote(str, i)) { quote = ch; continue; }
    if (ch === '{' || ch === '[') { depth++; continue; }
    if (ch === '}' || ch === ']') { depth = Math.max(0, depth - 1); continue; }
    if (ch === '#' && depth === 0 && (i === 0 || /\s/.test(str[i - 1]))) {
      return str.slice(0, i).trimEnd();
    }
  }
  return str.trimEnd();
}

function splitValueAndComment(raw) {
  const str = String(raw || '');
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
    if ((ch === "'" || ch === '"') && canStartQuote(str, i)) { quote = ch; continue; }
    if (ch === '{' || ch === '[') { depth++; continue; }
    if (ch === '}' || ch === ']') { depth = Math.max(0, depth - 1); continue; }
    if (ch === '#' && depth === 0 && (i === 0 || /\s/.test(str[i - 1]))) {
      return { value: str.slice(0, i).trimEnd(), comment: str.slice(i).trimEnd() };
    }
  }
  return { value: str.trimEnd(), comment: '' };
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
    if ((ch === "'" || ch === '"') && canStartQuote(line, i)) { quote = ch; continue; }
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
    if ((ch === "'" || ch === '"') && canStartQuote(inner, i)) { quote = ch; continue; }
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
    if (indent === 0 && (trimmed === '---' || trimmed === '...')) continue;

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

function validateYamlSyntaxJs(text) {
  const src = String(text ?? '');
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  let quote = null;
  let quoteLine = 0;
  const stack = [];
  let inTopListSection = false;
  let expectingCommentOrDelimAfterQuote = false;

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const rawLine = lines[lineIdx];
    const lineNo = lineIdx + 1;

    if (!quote && /^ *\t/.test(rawLine) && rawLine.trim()) {
      return { ok: false, error: `line ${lineNo}: tab indentation is not allowed in YAML` };
    }

    if (!quote && stack.length === 0) {
      const trimmedOnly = rawLine.trim();
      if (!trimmedOnly || trimmedOnly.startsWith('#') || trimmedOnly === '---' || trimmedOnly === '...') {
        continue;
      }
      const indent = rawLine.match(/^ */)[0].length;
      if (indent === 0) {
        const isDash = trimmedOnly === '-' || trimmedOnly.startsWith('- ');
        if (isDash) {
          if (!inTopListSection) {
            return { ok: false, error: `line ${lineNo}: unexpected top-level list item outside a list section` };
          }
        } else {
          const clean = stripComment(rawLine).trim();
          const kv = splitKeyVal(clean);
          if (!kv) {
            return { ok: false, error: `line ${lineNo}: invalid top-level YAML entry ${JSON.stringify(trimmedOnly)}` };
          }
          inTopListSection = kv.val === '' || kv.val === '[]';
        }
      }
    } else if (!quote && stack.length > 0) {
      const indent = rawLine.match(/^ */)[0].length;
      const clean = stripComment(rawLine).trim();
      if (indent === 0 && clean && splitKeyVal(clean) && !clean.startsWith('-')) {
        return {
          ok: false,
          error: `line ${lineNo}: unclosed '${stack[stack.length - 1].ch}' opened at line ${stack[stack.length - 1].line}`,
        };
      }
    }

    for (let i = 0; i < rawLine.length; i++) {
      const ch = rawLine[i];
      if (expectingCommentOrDelimAfterQuote) {
        if (ch === ' ' || ch === '\t') continue;
        if (ch === '#' && (i === 0 || /\s/.test(rawLine[i - 1]))) {
          expectingCommentOrDelimAfterQuote = false;
          break;
        }
        if (stack.length > 0 && (ch === ',' || ch === ']' || ch === '}')) {
          expectingCommentOrDelimAfterQuote = false;
        } else if (ch === ':') {
          expectingCommentOrDelimAfterQuote = false;
        } else {
          return { ok: false, error: `line ${lineNo}: unexpected trailing characters after closing quote` };
        }
      }

      if (quote === "'") {
        if (ch === "'" && rawLine[i + 1] === "'") { i++; continue; }
        if (ch === "'") {
          quote = null;
          expectingCommentOrDelimAfterQuote = true;
        }
        continue;
      }
      if (quote === '"') {
        if (ch === '\\') {
          if (i + 1 >= rawLine.length) {
            return { ok: false, error: `line ${lineNo}: trailing backslash inside double-quoted string` };
          }
          i++;
          continue;
        }
        if (ch === '"') {
          quote = null;
          expectingCommentOrDelimAfterQuote = true;
        }
        continue;
      }

      if (ch === '#' && stack.length === 0 && (i === 0 || /\s/.test(rawLine[i - 1]))) {
        break;
      }
      if ((ch === "'" || ch === '"') && canStartQuote(rawLine, i)) {
        quote = ch;
        quoteLine = lineNo;
        continue;
      }
      if (ch === '[' || ch === '{') {
        stack.push({ ch, line: lineNo });
        continue;
      }
      if (ch === ']' || ch === '}') {
        const expected = ch === ']' ? '[' : '{';
        const top = stack.pop();
        if (!top || top.ch !== expected) {
          return { ok: false, error: `line ${lineNo}: unmatched closing '${ch}'` };
        }
      }
    }
    expectingCommentOrDelimAfterQuote = false;
  }

  if (quote) {
    return { ok: false, error: `line ${quoteLine}: unclosed ${quote === "'" ? 'single' : 'double'} quote` };
  }
  if (stack.length > 0) {
    const unclosed = stack[stack.length - 1];
    return { ok: false, error: `line ${unclosed.line}: unclosed '${unclosed.ch}'` };
  }
  return { ok: true };
}

export function validateLearnerYaml(text, { usePython = true } = {}) {
  const jsSyntax = validateYamlSyntaxJs(text);
  if (!jsSyntax.ok) {
    return { ok: false, error: jsSyntax.error, pyyamlChecked: false };
  }
  const jsData = parseLearnerYaml(text);

  if (usePython) {
    const pyScript = [
      'import json, sys, yaml',
      'data = yaml.safe_load(sys.stdin.read())',
      'if data is not None and not isinstance(data, dict):',
      '  raise ValueError("top-level learner.yaml document must be a mapping")',
      'print(json.dumps(data or {}, sort_keys=True, default=str))',
    ].join('\n');
    const res = cp.spawnSync('python3', ['-c', pyScript], {
      input: String(text ?? ''),
      encoding: 'utf8',
    });
    if (!res.error) {
      if (res.status === 0) {
        try {
          const pyData = JSON.parse(res.stdout || '{}');
          return { ok: true, data: pyData, jsData, pyyamlChecked: true };
        } catch (err) {
          return { ok: false, error: `PyYAML JSON decode error: ${err.message}`, pyyamlChecked: true };
        }
      }
      const errOut = String(res.stderr || res.stdout || '').trim();
      const missingYaml = /No module named ['"]yaml['"]/i.test(errOut);
      if (!missingYaml) {
        const firstLine = errOut.split('\n').filter(Boolean).pop() || 'PyYAML rejected YAML document';
        return { ok: false, error: firstLine, pyyamlChecked: true };
      }
    }
  }

  return { ok: true, data: jsData, jsData, pyyamlChecked: false };
}

export function readLearnerProfile(filePath = getLearnerPath()) {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    return { exists: false, path: resolved, data: null };
  }
  const text = fs.readFileSync(resolved, 'utf8');
  return { exists: true, path: resolved, data: parseLearnerYaml(text) };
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

function resolveConceptDescriptor(rawConcept) {
  const raw = String(rawConcept || '').trim();
  const phrase = canonicalPhrase(raw);
  const allTokens = tokenize(raw);
  const significantTokens = allTokens.filter((t) => !GENERIC_QUALIFIERS.has(t));
  const groupIds = new Set();
  if (phrase && PHRASE_TO_GROUP.has(phrase)) {
    groupIds.add(PHRASE_TO_GROUP.get(phrase));
  }
  // Check multi-word phrase inclusion only when no full phrase group matched.
  if (groupIds.size === 0 && phrase) {
    for (let gIdx = 0; gIdx < GROUP_PHRASES.length; gIdx++) {
      const phrases = GROUP_PHRASES[gIdx];
      if (phrases.some((gp) => gp.includes(' ') && new RegExp(`(?:^| )${gp}(?:$| )`).test(phrase))) {
        groupIds.add(gIdx);
      }
    }
  }
  if (groupIds.size === 0 && allTokens.length === 1 && PHRASE_TO_GROUP.has(allTokens[0])) {
    groupIds.add(PHRASE_TO_GROUP.get(allTokens[0]));
  }
  const expandedPhrases = new Set(phrase ? [phrase] : []);
  for (const gId of groupIds) {
    for (const gp of GROUP_PHRASES[gId]) expandedPhrases.add(gp);
  }
  return {
    raw,
    phrase,
    allTokens,
    significantTokens: significantTokens.length ? significantTokens : allTokens,
    groupIds,
    expandedPhrases,
  };
}

function scoreConceptMatch(prereqDesc, knowsDesc) {
  if (!prereqDesc.phrase || !knowsDesc.phrase) return { score: 0, matchType: 'none' };
  if (prereqDesc.phrase === knowsDesc.phrase) {
    return { score: 100, matchType: 'exact' };
  }
  for (const gId of prereqDesc.groupIds) {
    if (knowsDesc.groupIds.has(gId)) {
      return { score: 90, matchType: 'synonym' };
    }
  }
  if (prereqDesc.groupIds.size > 0 && knowsDesc.groupIds.size > 0) {
    // Both belong to explicit, non-overlapping synonym clusters (e.g., sigma vs sd).
    return { score: 0, matchType: 'none' };
  }
  const pSig = prereqDesc.significantTokens;
  const kSig = knowsDesc.significantTokens;
  if (!pSig.length || !kSig.length) return { score: 0, matchType: 'none' };

  const kSet = new Set(kSig);
  const pSet = new Set(pSig);
  const pInK = pSig.filter((t) => kSet.has(t));
  const kInP = kSig.filter((t) => pSet.has(t));

  if (pInK.length === pSig.length && kInP.length === kSig.length) {
    return { score: 85, matchType: 'token-exact' };
  }
  if (pInK.length === pSig.length || kInP.length === kSig.length) {
    // Only allow subset match when the smaller side has >= 1 specific token and isn't a conflicting cluster.
    const ratio = Math.max(pInK.length / kSig.length, kInP.length / pSig.length);
    if (ratio >= 0.5) return { score: 70 + Math.round(ratio * 10), matchType: 'token-subset' };
  }
  const overlap = pInK.length;
  if (overlap > 0 && overlap / Math.max(pSig.length, kSig.length) >= 0.5) {
    return { score: 55, matchType: 'token-overlap' };
  }
  return { score: 0, matchType: 'none' };
}

function textMatchesQueryDescs(text, queryDescs, fallbackExpandedTokens = null) {
  const normText = canonicalPhrase(text);
  const textTokens = new Set(tokenize(text));
  let hits = 0;

  for (const q of queryDescs) {
    if (q.phrase && normText && new RegExp(`(?:^| )${q.phrase}(?:$| )`).test(normText)) {
      hits += 10;
      continue;
    }
    let matchedGroup = false;
    for (const gp of q.expandedPhrases) {
      if (!gp) continue;
      if (gp.includes(' ')) {
        if (new RegExp(`(?:^| )${gp}(?:$| )`).test(normText)) {
          hits += 8;
          matchedGroup = true;
          break;
        }
      } else if (textTokens.has(gp)) {
        hits += 6;
        matchedGroup = true;
        break;
      }
    }
    if (matchedGroup) continue;
    if (q.significantTokens.length > 0 && q.significantTokens.every((t) => textTokens.has(t))) {
      hits += 5;
    } else if (q.significantTokens.some((t) => t.length >= 3 && textTokens.has(t))) {
      hits += 2;
    }
  }

  if (hits === 0 && fallbackExpandedTokens && fallbackExpandedTokens.size > 0) {
    for (const t of textTokens) {
      if (fallbackExpandedTokens.has(t)) hits += 1;
    }
  }
  return hits;
}

export function parsePrereqsInput(prereqs) {
  if (!prereqs) return [];
  const rawList = Array.isArray(prereqs) ? prereqs : [prereqs];
  const out = [];
  const seen = new Set();
  for (const item of rawList) {
    for (const piece of String(item || '').split(',')) {
      const clean = piece.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    }
  }
  return out;
}

export function partitionPrereqs(data = {}, { topic = '', prereqs = [] } = {}) {
  const d = data && typeof data === 'object' ? data : {};
  const prereqList = parsePrereqsInput(prereqs);
  const knowsEntries = d.knows && typeof d.knows === 'object' && !Array.isArray(d.knows)
    ? Object.entries(d.knows)
    : [];
  const knowsDescs = knowsEntries.map(([k, v]) => ({
    key: k,
    level: Number.isFinite(Number(v)) ? Number(v) : 0,
    desc: resolveConceptDescriptor(k),
  }));

  const skip = [];
  const refresh = [];
  const teachFromZero = [];

  if (prereqList.length > 0) {
    for (const pRaw of prereqList) {
      const pDesc = resolveConceptDescriptor(pRaw);
      let best = null;
      for (const kEntry of knowsDescs) {
        const res = scoreConceptMatch(pDesc, kEntry.desc);
        if (res.score > 0 && (!best || res.score > best.score || (res.score === best.score && kEntry.level > best.level))) {
          best = { ...res, key: kEntry.key, level: kEntry.level };
        }
      }
      const item = best
        ? { prereq: pRaw, matchedKey: best.key, level: best.level, matchType: best.matchType, score: best.score }
        : { prereq: pRaw, matchedKey: null, level: null, matchType: 'none', score: 0 };
      if (best && best.level >= 2) skip.push(item);
      else if (best && best.level === 1) refresh.push(item);
      else teachFromZero.push(item);
    }
  } else {
    const { direct, expanded } = expandTopicTokens(topic);
    const topicDesc = topic ? resolveConceptDescriptor(topic) : null;
    for (const kEntry of knowsDescs) {
      let matched = !topic;
      let matchType = topic ? 'none' : 'all';
      let score = topic ? 0 : 10;
      if (topic) {
        const sc = scoreConceptMatch(topicDesc, kEntry.desc);
        if (sc.score > 0) {
          matched = true;
          matchType = sc.matchType;
          score = sc.score;
        } else {
          const toks = kEntry.desc.allTokens;
          const directHits = toks.filter((t) => direct.has(t)).length;
          const expHits = toks.filter((t) => expanded.has(t)).length;
          if (expHits > 0) {
            matched = true;
            matchType = directHits > 0 ? 'topic-direct' : 'topic-expanded';
            score = directHits * 10 + expHits;
          }
        }
      }
      if (!matched) continue;
      const item = { prereq: kEntry.key, matchedKey: kEntry.key, level: kEntry.level, matchType, score };
      if (kEntry.level >= 2) skip.push(item);
      else if (kEntry.level === 1) refresh.push(item);
      else teachFromZero.push(item);
    }
  }

  const queryStrings = [...prereqList, ...(topic ? [topic] : [])];
  const queryDescs = queryStrings.map(resolveConceptDescriptor);
  const { expanded } = expandTopicTokens(queryStrings.join(' '));
  const hasQuery = queryDescs.length > 0;

  const confusions = Array.isArray(d.confusions) ? d.confusions.map((x) => String(x).trim()).filter(Boolean) : [];
  const confusionGuards = confusions
    .map((c) => {
      const textHits = hasQuery ? textMatchesQueryDescs(c, queryDescs, expanded) : 1;
      const toks = tokenize(c);
      const univHits = toks.filter((t) => UNIVERSAL_CONFUSIONS.includes(t)).length;
      return { text: c, score: textHits * 10 + univHits };
    })
    .filter((x) => !hasQuery || x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.text);

  const connections = Array.isArray(d.connections) ? d.connections.map((x) => String(x).trim()).filter(Boolean) : [];
  const matchedConnections = connections
    .map((c) => ({ text: c, score: hasQuery ? textMatchesQueryDescs(c, queryDescs, expanded) : 1 }))
    .filter((x) => !hasQuery || x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.text);

  const history = Array.isArray(d.history) ? d.history.filter((h) => h && typeof h === 'object') : [];
  const matchedHistory = history
    .map((h) => {
      const combined = `${h.topic || ''} ${h.note || ''} ${h.skill || ''}`;
      return { entry: h, score: hasQuery ? textMatchesQueryDescs(combined, queryDescs, expanded) : 1 };
    })
    .filter((x) => !hasQuery || x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.entry);

  return {
    skip,
    refresh,
    teachFromZero,
    confusionGuards,
    matchedConnections,
    matchedHistory,
  };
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

export function summarizeProfile(result, topic = '', prereqs = []) {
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
  const prereqList = parsePrereqsInput(prereqs);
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

  let prereqProbe = 'ask';
  if (prereqList.length > 0) {
    const part = partitionPrereqs(d, { topic, prereqs: prereqList });
    const parts = [];
    if (part.skip.length) parts.push(`skip: ${part.skip.map((x) => x.prereq).slice(0, 4).join(', ')}`);
    if (part.refresh.length) parts.push(`refresh: ${part.refresh.map((x) => x.prereq).slice(0, 4).join(', ')}`);
    if (part.teachFromZero.length) parts.push(`teach-from-zero: ${part.teachFromZero.map((x) => x.prereq).slice(0, 4).join(', ')}`);
    prereqProbe = `partition (${parts.join('; ')})`;
  } else if (hasTopic && matchedKnows.length) {
    const skipNames = matchedKnows.filter((x) => x.v >= 2).map((x) => x.k);
    const gapNames = matchedKnows.filter((x) => x.v <= 1).map((x) => x.k);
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

export function showLearner({ topic = '', prereqs = [], file = '', env = process.env } = {}) {
  const filePath = file ? path.resolve(file) : getLearnerPath(env);
  const res = readLearnerProfile(filePath);
  const prereqList = parsePrereqsInput(prereqs);
  const partition = partitionPrereqs(res.data || {}, { topic, prereqs: prereqList });
  return {
    ok: true,
    exists: res.exists,
    path: res.path,
    data: res.data,
    topic,
    prereqs: prereqList,
    partition,
  };
}

export function formatLearnerShow(showRes) {
  if (!showRes.exists || !showRes.data) {
    const base = summarizeProfile(showRes, showRes.topic, showRes.prereqs);
    if (!showRes.prereqs.length) return base;
    return [
      base,
      `skip: none`,
      `refresh: none`,
      `teach-from-zero: ${showRes.prereqs.join(', ')}`,
      `confusion-guards: none`,
    ].join('\n');
  }

  const d = showRes.data;
  const p = showRes.partition;
  const fmtItem = (x) => (x.matchedKey && x.matchedKey !== x.prereq
    ? `${x.prereq} (${x.matchedKey}=${x.level})`
    : `${x.prereq}${x.level != null ? `=${x.level}` : ''}`);
  const lines = [
    `learner: ${displayPath(showRes.path)}${showRes.topic ? ` | topic: ${showRes.topic}` : ''}`,
    `goal: ${d.goal || 'unknown'} | length: ${d.length || 'unknown'} | voice: ${d.voice || 'unknown'} | home: ${d.home || 'none'}`,
  ];
  const prefers = (Array.isArray(d.prefers) ? d.prefers : []).slice(0, 3).map((x) => clip(x, 110));
  if (prefers.length) lines.push(`prefers: ${prefers.join(' | ')}`);
  const anchors = (Array.isArray(d.anchors) ? d.anchors : []).map((x) => String(x).trim()).filter(Boolean);
  lines.push(`anchors: ${anchors.length ? clip(anchors.join('; '), 130) : 'none'}`);
  lines.push(`skip (knows>=2): ${p.skip.length ? p.skip.map(fmtItem).join(', ') : 'none'}`);
  lines.push(`refresh (knows==1): ${p.refresh.length ? p.refresh.map(fmtItem).join(', ') : 'none'}`);
  lines.push(`teach-from-zero (knows==0/unknown): ${p.teachFromZero.length ? p.teachFromZero.map(fmtItem).join(', ') : 'none'}`);
  lines.push(`confusion-guards: ${p.confusionGuards.length ? p.confusionGuards.slice(0, 4).map((x) => clip(x, 90)).join('; ') : 'none'}`);
  lines.push(`connections: ${p.matchedConnections.length ? p.matchedConnections.slice(0, 3).map((x) => clip(x, 100)).join('; ') : 'none'}`);
  if (p.matchedHistory.length) {
    lines.push(`history (match): ${p.matchedHistory.slice(0, 3).map((h) => `${h.date || '?'} ${h.topic || ''}`).join('; ')}`);
  }
  return lines.join('\n');
}

function formatYamlScalar(value, { alwaysQuote = false } = {}) {
  const s = String(value ?? '');
  if (/[\n\r\t\x00-\x1f\x7f]/.test(s)) {
    return `"${s
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      .replace(/\t/g, '\\t')}"`;
  }
  const needsQuote = alwaysQuote
    || s === ''
    || /^(?:true|false|null|yes|no|on|off|~)$/i.test(s)
    || /^-?\d+(?:\.\d+)?$/.test(s)
    || /^[-?:,\[\]{}#&*!|>'"%@`]/.test(s)
    || /:\s|\s#|#|,|\[|\]|\{|\}|['"]|\s/.test(s);
  if (!needsQuote) return s;
  return `'${s.replace(/'/g, "''")}'`;
}

function findTopLevelSectionRange(lines, sectionName) {
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    const clean = stripComment(lines[i]);
    if (!clean.trim()) continue;
    const indent = clean.match(/^ */)[0].length;
    if (indent !== 0) continue;
    const kv = splitKeyVal(clean.trim());
    if (kv && kv.key === sectionName) {
      start = i;
      break;
    }
  }
  if (start === -1) return null;

  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim() || raw.trimStart().startsWith('#')) continue;
    const indent = raw.match(/^ */)[0].length;
    if (indent === 0) {
      end = i;
      break;
    }
  }

  let lastContentIdx = start;
  for (let i = start + 1; i < end; i++) {
    const clean = stripComment(lines[i]);
    if (clean.trim()) lastContentIdx = i;
  }

  return { start, end, lastContentIdx };
}

function appendTopLevelBlock(lines, blockLines) {
  const out = [...lines];
  while (out.length > 0 && out[out.length - 1] === '') out.pop();
  if (out.length > 0) out.push('');
  out.push(...blockLines);
  out.push('');
  return out;
}

function insertHistoryEntry(text, entry) {
  const flowItem = `  - {date: ${formatYamlScalar(entry.date, { alwaysQuote: true })}, topic: ${formatYamlScalar(entry.topic)}, note: ${formatYamlScalar(entry.note || '', { alwaysQuote: true })}, skill: ${formatYamlScalar(entry.skill, { alwaysQuote: true })}}`;
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const sec = findTopLevelSectionRange(lines, 'history');
  if (!sec) {
    return appendTopLevelBlock(lines, ['history:', flowItem]).join('\n');
  }
  const { value, comment } = splitValueAndComment(lines[sec.start]);
  const kv = splitKeyVal(value.trim());
  const restVal = kv ? kv.val.trim() : '';

  if (restVal === '[]') {
    lines[sec.start] = `history:${comment ? ` ${comment}` : ''}`;
    lines.splice(sec.start + 1, 0, flowItem);
    return lines.join('\n');
  }
  if (restVal !== '') {
    throw new Error(`cannot add to inline \`history: ${restVal.slice(0, 40)}\`; write it as a block list`);
  }

  let itemIndent = '  ';
  for (let i = sec.start + 1; i < sec.end; i++) {
    const m = lines[i].match(/^( *)- /);
    if (m) {
      itemIndent = m[1];
      break;
    }
  }
  const formatted = itemIndent + flowItem.trimStart();
  lines.splice(sec.lastContentIdx + 1, 0, formatted);
  return lines.join('\n');
}

function upsertTopLevelScalar(text, key, value, { alwaysQuote = false } = {}) {
  const formattedVal = formatYamlScalar(value, { alwaysQuote });
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const sec = findTopLevelSectionRange(lines, key);
  if (!sec) {
    return appendTopLevelBlock(lines, [`${key}: ${formattedVal}`]).join('\n');
  }
  const { comment } = splitValueAndComment(lines[sec.start]);
  lines[sec.start] = `${key}: ${formattedVal}${comment ? ` ${comment}` : ''}`;
  return lines.join('\n');
}

function upsertKnowsEntry(text, concept, level) {
  const keyText = /^[A-Za-z0-9_.-]+$/.test(concept)
    ? concept
    : formatYamlScalar(concept, { alwaysQuote: true });
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const sec = findTopLevelSectionRange(lines, 'knows');
  if (!sec) {
    return appendTopLevelBlock(lines, ['knows:', `  ${keyText}: ${level}`]).join('\n');
  }

  const { value, comment } = splitValueAndComment(lines[sec.start]);
  const kv = splitKeyVal(value.trim());
  const restVal = kv ? kv.val.trim() : '';
  if (restVal === '{}') {
    lines[sec.start] = `knows:${comment ? ` ${comment}` : ''}`;
    lines.splice(sec.start + 1, 0, `  ${keyText}: ${level}`);
    return lines.join('\n');
  }
  if (restVal !== '') {
    throw new Error(`cannot update inline \`knows: ${restVal.slice(0, 40)}\`; write it as a block mapping`);
  }

  let mapIndent = '  ';
  let lastMatchIdx = -1;
  let lastMatchIndent = '  ';
  let lastMatchComment = '';
  for (let i = sec.start + 1; i < sec.end; i++) {
    const clean = stripComment(lines[i]);
    if (!clean.trim()) continue;
    const m = clean.match(/^( +)(.*)$/);
    if (!m) continue;
    if (mapIndent === '  ') mapIndent = m[1];
    const subKv = splitKeyVal(m[2].trim());
    if (subKv && subKv.key === concept) {
      lastMatchIdx = i;
      lastMatchIndent = m[1];
      lastMatchComment = splitValueAndComment(lines[i]).comment;
    }
  }

  if (lastMatchIdx >= 0) {
    lines[lastMatchIdx] = `${lastMatchIndent}${keyText}: ${level}${lastMatchComment ? ` ${lastMatchComment}` : ''}`;
    return lines.join('\n');
  }
  lines.splice(sec.lastContentIdx + 1, 0, `${mapIndent}${keyText}: ${level}`);
  return lines.join('\n');
}

function appendConfusionEntry(text, confusionText) {
  const itemText = formatYamlScalar(confusionText);
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const sec = findTopLevelSectionRange(lines, 'confusions');
  if (!sec) {
    return appendTopLevelBlock(lines, ['confusions:', `  - ${itemText}`]).join('\n');
  }
  const { value, comment } = splitValueAndComment(lines[sec.start]);
  const kv = splitKeyVal(value.trim());
  const restVal = kv ? kv.val.trim() : '';
  if (restVal === '[]') {
    lines[sec.start] = `confusions:${comment ? ` ${comment}` : ''}`;
    lines.splice(sec.start + 1, 0, `  - ${itemText}`);
    return lines.join('\n');
  }
  if (restVal !== '') {
    throw new Error(`cannot append to inline \`confusions: ${restVal.slice(0, 40)}\`; write it as a block list`);
  }

  let itemIndent = '  ';
  for (let i = sec.start + 1; i < sec.end; i++) {
    const m = lines[i].match(/^( *)- /);
    if (m) {
      itemIndent = m[1];
      break;
    }
  }
  lines.splice(sec.lastContentIdx + 1, 0, `${itemIndent}- ${itemText}`);
  return lines.join('\n');
}

function stableNormalize(val) {
  if (Array.isArray(val)) return val.map(stableNormalize);
  if (val && typeof val === 'object') {
    const out = {};
    for (const k of Object.keys(val).sort()) {
      out[k] = stableNormalize(val[k]);
    }
    return out;
  }
  return val;
}

function deepEqual(a, b) {
  return JSON.stringify(stableNormalize(a)) === JSON.stringify(stableNormalize(b));
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function withLearnerLock(targetPath, { lockTimeoutMs = 5000, staleLockMs = 30000 } = {}, fn) {
  const dir = path.dirname(targetPath);
  const base = path.basename(targetPath);
  const lockPath = path.join(dir, `.${base}.lock`);
  fs.mkdirSync(dir, { recursive: true });
  const deadline = Date.now() + lockTimeoutMs;

  while (true) {
    try {
      const fd = fs.openSync(lockPath, 'wx');
      try {
        fs.writeSync(fd, JSON.stringify({ pid: process.pid, createdAt: Date.now() }) + '\n');
      } finally {
        fs.closeSync(fd);
      }
      break;
    } catch (err) {
      if (err && err.code === 'EEXIST') {
        try {
          const st = fs.statSync(lockPath);
          if (Date.now() - st.mtimeMs > staleLockMs) {
            try { fs.unlinkSync(lockPath); } catch {}
            continue;
          }
        } catch (statErr) {
          if (statErr && statErr.code === 'ENOENT') continue;
        }
        if (Date.now() >= deadline) {
          throw new Error(`learner.yaml lock timeout (${lockTimeoutMs}ms) at ${lockPath}`);
        }
        sleepSync(25);
        continue;
      }
      throw err;
    }
  }

  try {
    return fn();
  } finally {
    try { fs.unlinkSync(lockPath); } catch {}
  }
}

function parseConfirmKnowsList(raw) {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : [raw];
  const out = [];
  for (const item of items) {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const concept = String(item.concept || '').trim();
      const level = Number(item.level);
      if (!concept || /[\r\n]/.test(concept)) throw new Error('confirm-knows concept must be a single-line non-empty string');
      if (!Number.isInteger(level) || level < 0 || level > 3) throw new Error(`confirm-knows level for ${concept} must be an integer 0..3`);
      out.push({ concept, level });
      continue;
    }
    const s = String(item || '');
    const eq = s.indexOf('=');
    if (eq <= 0 || eq === s.length - 1) {
      throw new Error(`--confirm-knows ${JSON.stringify(s)} must be concept=level (0..3)`);
    }
    const concept = s.slice(0, eq).trim();
    const rawLevel = s.slice(eq + 1).trim();
    if (!concept || /[\r\n]/.test(concept)) throw new Error(`invalid --confirm-knows concept in ${JSON.stringify(s)}`);
    if (!/^[0-3]$/.test(rawLevel)) {
      throw new Error(`--confirm-knows level for ${JSON.stringify(concept)} must be an integer 0..3, got ${JSON.stringify(rawLevel)}`);
    }
    out.push({ concept, level: Number(rawLevel) });
  }
  return out;
}

function parseAddConfusionList(raw) {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : [raw];
  const out = [];
  for (const item of items) {
    const s = String(item || '').trim();
    if (!s || /[\r\n]/.test(s)) {
      throw new Error('--add-confusion must be a non-empty single-line string');
    }
    out.push(s);
  }
  return out;
}

export function recordLearner(options = {}) {
  const {
    topic = '',
    note = '',
    skill = 'ink-video',
    date = '',
    home = '',
    voice = '',
    confirmKnows = [],
    addConfusion = [],
    file = '',
    env = process.env,
    lockTimeoutMs = 5000,
    staleLockMs = 30000,
    usePython = true,
  } = options || {};

  for (const badKey of DISALLOWED_LEARNER_KEYS) {
    if (Object.prototype.hasOwnProperty.call(options, badKey)) {
      throw new Error(`learner.yaml refuses custom field "${badKey}"; Inkpress media prefs belong in ~/.inkpress/profile.json`);
    }
  }

  const cleanTopic = String(topic || '').trim();
  const cleanNote = String(note || '').trim();
  const cleanSkill = String(skill || 'ink-video').trim() || 'ink-video';
  const cleanHome = String(home || '').trim();
  const cleanVoice = voice === undefined || voice === null ? '' : String(voice).trim();
  const cleanDate = date ? String(date).trim() : new Date().toISOString().slice(0, 10);

  if (cleanTopic && /[\r\n]/.test(cleanTopic)) throw new Error('--topic must be single-line');
  if (cleanNote && /[\r\n]/.test(cleanNote)) throw new Error('--note must be single-line');
  if (cleanSkill && /[\r\n]/.test(cleanSkill)) throw new Error('--skill must be single-line');
  if (cleanHome && /[\r\n]/.test(cleanHome)) throw new Error('--home must be single-line');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    throw new Error(`--date must be YYYY-MM-DD, got ${JSON.stringify(cleanDate)}`);
  }
  if (cleanVoice && !ALLOWED_LEARNER_VOICES.includes(cleanVoice)) {
    throw new Error(
      `learner.yaml voice must strictly be 'short' or 'full' (got ${JSON.stringify(cleanVoice)}; store 'L3+' in ~/.inkpress/profile.json voiceDepth)`,
    );
  }
  if (cleanNote && !cleanTopic) {
    throw new Error('--topic is required when --note is provided');
  }

  const parsedKnows = parseConfirmKnowsList(confirmKnows);
  const parsedConfusions = parseAddConfusionList(addConfusion);

  if (!cleanTopic && !cleanHome && !cleanVoice && parsedKnows.length === 0 && parsedConfusions.length === 0) {
    throw new Error('recordLearner requires at least one update (--topic, --home, --voice, --confirm-knows, or --add-confusion)');
  }

  const targetPath = file ? path.resolve(file) : getLearnerPath(env);

  return withLearnerLock(targetPath, { lockTimeoutMs, staleLockMs }, () => {
    const existed = fs.existsSync(targetPath);
    const beforeText = existed ? fs.readFileSync(targetPath, 'utf8') : 'history: []\n';
    const preCheck = validateLearnerYaml(beforeText, { usePython });
    if (!preCheck.ok) {
      throw new Error(`refusing to edit invalid YAML in ${targetPath}: ${preCheck.error}`);
    }
    const beforeDoc = preCheck.data || {};
    const jsBefore = parseLearnerYaml(beforeText);

    let nextText = beforeText;
    const allowedChanged = new Set();
    const updatedFields = [];
    let addedHistory = false;

    if (cleanTopic) {
      allowedChanged.add('history');
      const hist = Array.isArray(jsBefore.history) ? jsBefore.history : [];
      const alreadyExists = hist.some((h) => h
        && typeof h === 'object'
        && String(h.date || '') === cleanDate
        && String(h.topic || '') === cleanTopic
        && String(h.skill || '') === cleanSkill);
      if (!alreadyExists) {
        nextText = insertHistoryEntry(nextText, {
          date: cleanDate,
          topic: cleanTopic,
          note: cleanNote,
          skill: cleanSkill,
        });
        addedHistory = true;
        updatedFields.push('history');
      }
    }

    if (cleanHome) {
      allowedChanged.add('home');
      if (String(jsBefore.home || '') !== cleanHome) {
        nextText = upsertTopLevelScalar(nextText, 'home', cleanHome);
        updatedFields.push('home');
      }
    }

    if (cleanVoice) {
      allowedChanged.add('voice');
      if (String(jsBefore.voice || '') !== cleanVoice) {
        nextText = upsertTopLevelScalar(nextText, 'voice', cleanVoice);
        updatedFields.push('voice');
      }
    }

    if (parsedKnows.length > 0) {
      allowedChanged.add('knows');
      const knowsMap = jsBefore.knows && typeof jsBefore.knows === 'object' && !Array.isArray(jsBefore.knows)
        ? { ...jsBefore.knows }
        : {};
      let knowsUpdated = false;
      for (const { concept, level } of parsedKnows) {
        if (Number(knowsMap[concept]) === level && Object.prototype.hasOwnProperty.call(knowsMap, concept)) {
          continue;
        }
        nextText = upsertKnowsEntry(nextText, concept, level);
        knowsMap[concept] = level;
        knowsUpdated = true;
      }
      if (knowsUpdated) updatedFields.push('knows');
    }

    if (parsedConfusions.length > 0) {
      allowedChanged.add('confusions');
      const existingConfs = new Set(
        (Array.isArray(jsBefore.confusions) ? jsBefore.confusions : [])
          .map((c) => String(c || '').trim()),
      );
      let confUpdated = false;
      for (const cText of parsedConfusions) {
        if (existingConfs.has(cText)) continue;
        nextText = appendConfusionEntry(nextText, cText);
        existingConfs.add(cText);
        confUpdated = true;
      }
      if (confUpdated) updatedFields.push('confusions');
    }

    if (existed && nextText === beforeText) {
      return {
        ok: true,
        changed: false,
        path: targetPath,
        addedHistory: false,
        updatedFields: [],
        pyyamlChecked: preCheck.pyyamlChecked,
      };
    }

    const postCheck = validateLearnerYaml(nextText, { usePython });
    if (!postCheck.ok) {
      throw new Error(`refusing to write invalid YAML to ${targetPath}: ${postCheck.error}`);
    }
    const afterDoc = postCheck.data || {};

    for (const key of new Set([...Object.keys(beforeDoc), ...Object.keys(afterDoc)])) {
      if (DISALLOWED_LEARNER_KEYS.has(key)) {
        throw new Error(`refusing to write disallowed key "${key}" into ${targetPath}`);
      }
      if (allowedChanged.has(key)) continue;
      if (!deepEqual(beforeDoc[key], afterDoc[key])) {
        throw new Error(`refusing to write ${targetPath}: untouched top-level key "${key}" changed`);
      }
    }
    if (afterDoc.voice !== undefined && afterDoc.voice !== null && !ALLOWED_LEARNER_VOICES.includes(String(afterDoc.voice))) {
      throw new Error(`refusing to write ${targetPath}: invalid voice ${JSON.stringify(afterDoc.voice)}`);
    }

    const dir = path.dirname(targetPath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = path.join(dir, `.${path.basename(targetPath)}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`);
    try {
      fs.writeFileSync(tmpPath, nextText, 'utf8');
      fs.renameSync(tmpPath, targetPath);
    } catch (err) {
      try { fs.unlinkSync(tmpPath); } catch {}
      throw err;
    }

    return {
      ok: true,
      changed: true,
      path: targetPath,
      addedHistory,
      updatedFields,
      pyyamlChecked: postCheck.pyyamlChecked,
    };
  });
}

function parseProfileArgs(argv) {
  let topic = '';
  let file = '';
  let help = false;
  const prereqs = [];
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
    } else if (a.startsWith('--prereqs=')) {
      prereqs.push(a.slice(10));
    } else if (a === '--prereqs') {
      if (i + 1 >= argv.length) throw new Error('flag --prereqs requires a value');
      prereqs.push(argv[++i]);
    } else if (!a.startsWith('-')) {
      pos.push(a);
    }
  }
  if (!topic && pos.length) topic = pos.join(' ');
  return { topic, file, prereqs, help };
}

export function runProfile(argv = []) {
  let parsed;
  try {
    parsed = parseProfileArgs(argv);
  } catch (err) {
    console.log(`${err.message} | usage: ink lesson profile [--topic "<words>"] [--prereqs "a,b,c"] [--file <path>]`);
    return 1;
  }
  if (parsed.help) {
    console.log('usage: ink lesson profile [--topic "<words>"] [--prereqs "a,b,c"] [--file <path>]');
    return 0;
  }
  const filePath = parsed.file ? path.resolve(parsed.file) : getLearnerPath();
  const res = readLearnerProfile(filePath);
  console.log(summarizeProfile(res, parsed.topic, parsed.prereqs));
  return 0;
}

const LEARNER_BOOL_FLAGS = new Set(['help', 'json', 'compact', 'no-python']);
const LEARNER_MULTI_FLAGS = new Set(['confirm-knows', 'add-confusion', 'prereqs']);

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

function parseLearnerCmdArgs(argv) {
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
        if (LEARNER_MULTI_FLAGS.has(k)) {
          if (!Array.isArray(flags[k])) flags[k] = [];
          flags[k].push(v);
        } else {
          flags[k] = v;
        }
        continue;
      }
      const k = a.slice(2);
      if (LEARNER_BOOL_FLAGS.has(k)) {
        flags[k] = true;
        continue;
      }
      if (i + 1 >= argv.length) throw new Error(`flag --${k} requires a value`);
      const v = argv[++i];
      if (LEARNER_MULTI_FLAGS.has(k)) {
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

const LEARNER_USAGE = [
  'usage: ink learner <show|record> [flags]',
  '  ink learner show [--topic "<words>"] [--prereqs "a,b,c"] [--file <path>] [--json|--compact]',
  '  ink learner record --topic "<slug>" --note "<summary>" [--skill ink-video] [--date YYYY-MM-DD] [--home <path>] [--voice short|full] [--confirm-knows concept=2] [--add-confusion "..."] [--file <path>]',
].join('\n');

export function runLearnerCmd(argvOrPos = [], maybeFlags = null) {
  const argv = Array.isArray(argvOrPos) && maybeFlags && typeof maybeFlags === 'object'
    ? flagsToArgv(argvOrPos, maybeFlags)
    : (Array.isArray(argvOrPos) ? argvOrPos : []);

  const [sub, ...rest] = argv;
  if (!sub || sub === '-h' || sub === '--help') {
    console.log(LEARNER_USAGE);
    return sub ? 0 : 1;
  }

  let parsed;
  try {
    parsed = parseLearnerCmdArgs(rest);
  } catch (err) {
    console.log(`FAIL learner | ${err.message}`);
    return 1;
  }
  const { pos, flags } = parsed;
  if (flags.help) {
    console.log(LEARNER_USAGE);
    return 0;
  }

  try {
    if (sub === 'show') {
      const topic = flags.topic || (pos.length ? pos.join(' ') : '');
      const res = showLearner({
        topic,
        prereqs: flags.prereqs || [],
        file: flags.file || '',
      });
      if (flags.json || flags.compact) {
        const out = {
          ok: true,
          exists: res.exists,
          path: res.path,
          topic: res.topic,
          prereqs: res.prereqs,
          partition: res.partition,
          data: res.data,
        };
        console.log(flags.compact ? JSON.stringify(out) : JSON.stringify(out, null, 2));
      } else {
        console.log(formatLearnerShow(res));
      }
      return 0;
    }

    if (sub === 'record') {
      const res = recordLearner({
        topic: flags.topic || '',
        note: flags.note || '',
        skill: flags.skill || 'ink-video',
        date: flags.date || '',
        home: flags.home || '',
        voice: flags.voice || '',
        confirmKnows: flags['confirm-knows'] || [],
        addConfusion: flags['add-confusion'] || [],
        file: flags.file || '',
        usePython: !flags['no-python'],
      });
      if (flags.json || flags.compact) {
        console.log(flags.compact ? JSON.stringify(res) : JSON.stringify(res, null, 2));
      } else if (!res.changed) {
        console.log(`learner: unchanged ${res.path}`);
      } else {
        console.log(`learner: wrote ${res.path} (${res.updatedFields.join(', ')})`);
      }
      return 0;
    }

    console.log(`unknown learner command ${JSON.stringify(sub)} | ${LEARNER_USAGE.split('\n')[0]}`);
    return 1;
  } catch (err) {
    console.log(`FAIL learner | ${err.message}`);
    return 1;
  }
}

export const runLearner = runLearnerCmd;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args[0] === 'show' || args[0] === 'record') {
    process.exitCode = runLearnerCmd(args);
  } else {
    process.exitCode = runProfile(args);
  }
}
