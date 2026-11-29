import {
  ALLOWED_FORMATS,
  ALLOWED_INS,
  ALLOWED_MODES,
  ALLOWED_OPS,
  ROOT,
  getLibraryDir,
  loadKit,
  loadPairs,
  loadProfile,
} from './kit.mjs';

const STOP = new Set(['the', 'and', 'for', 'two', 'with', 'from', 'that', 'this', 'how', 'why', 'what', 'are', 'its', 'into', 'over', 'per', 'show', 'one', 'each', 'between', 'which', 'more', 'than']);

// Request/medium words that carry zero topic evidence.
const STOP_GENERIC = new Set([
  'plot', 'chart', 'graph', 'diagram', 'figure', 'picture', 'bar', 'dot', 'line', 'curve', 'scatter', 'plane', 'grid',
  'formula', 'lookup', 'compare', 'animate', 'animated', 'animation', 'video', 'slide', 'still', 'html',
  'step', 'stage', 'value', 'number', 'data', 'point', 'group', 'part', 'whole',
  'simple', 'basic', 'small', 'short', 'make', 'draw', 'using', 'acting', 'three', 'four', 'five',
]);

// Structural form nouns: never stripped, weighted lower than domain/topic terms.
const FORM_NOUNS = new Set([
  'matrix', 'vector', 'tree', 'table', 'flow', 'equation', 'scale',
]);

const KEEP_S = new Set(['axis', 'basis', 'loss', 'cross', 'class', 'gauss', 'focus', 'bias', 'bayes', 'series']);

const INFLECTIONS = Object.assign(Object.create(null), {
  matrices: 'matrix',
  matrice: 'matrix',
  vectors: 'vector',
  means: 'mean',
  averages: 'average',
  expectations: 'expectation',
  multiplication: 'multiply',
  multiplying: 'multiply',
  multiplies: 'multiply',
  products: 'product',
  embeddings: 'embed',
  embedding: 'embed',
  projections: 'project',
  projection: 'project',
  projecting: 'project',
  transformers: 'transformer',
  attention: 'attention',
  attending: 'attention',
  encoders: 'encoder',
  encode: 'encoder',
  encoding: 'encoder',
  decoders: 'decoder',
  decode: 'decoder',
  decoding: 'decoder',
  architectures: 'architecture',
  arch: 'architecture',
  networks: 'network',
  models: 'model',
  layers: 'layer',
  weights: 'weight',
  biases: 'bias',
  tensors: 'tensor',
  transformations: 'transform',
  transformation: 'transform',
  transforms: 'transform',
  transforming: 'transform',
  rotations: 'rotate',
  rotation: 'rotate',
  rotating: 'rotate',
  shearing: 'shear',
  shears: 'shear',
  eigenvalues: 'eigen',
  eigenvectors: 'eigen',
  eigenvalue: 'eigen',
  eigenvector: 'eigen',
  determinants: 'determinant',
  equations: 'equation',
  formulas: 'formula',
  ratios: 'ratio',
  fractions: 'fraction',
  frac: 'fraction',
  activations: 'activation',
  activate: 'activation',
  activating: 'activation',
  trees: 'tree',
  dendrograms: 'dendrogram',
  dendrogram: 'dendrogram',
  clustering: 'cluster',
  clusters: 'cluster',
  hierarchical: 'hierarchy',
  taxonomy: 'taxonomy',
  taxonomic: 'taxonomy',
  tables: 'table',
  datasets: 'dataset',
  records: 'record',
  distributions: 'distribute',
  distribution: 'distribute',
  distributing: 'distribute',
  histograms: 'histogram',
  histogram: 'histogram',
  gaussian: 'gauss',
  samples: 'sample',
  sampling: 'sample',
  variances: 'variance',
  trends: 'trend',
  curves: 'curve',
  losses: 'loss',
  epochs: 'epoch',
  rates: 'rate',
  regressions: 'regression',
  regress: 'regression',
  correlations: 'correlation',
  correlate: 'correlation',
  residuals: 'residual',
  points: 'point',
  proportions: 'proportion',
  percentages: 'percent',
  percentage: 'percent',
  shares: 'share',
  compositions: 'composition',
  compose: 'composition',
  processes: 'process',
  pipelines: 'pipeline',
  pathways: 'pathway',
  cycles: 'cycle',
  steps: 'step',
  animated: 'animate',
  animation: 'animate',
  groups: 'group',
  parts: 'part',
  values: 'value',
  numbers: 'number',
  dots: 'dot',
  angles: 'angle',
});

const SYNONYMS = Object.assign(Object.create(null), {
  multiply: ['product', 'matvec'],
  matmul: ['multiply', 'product', 'matvec'],
  product: ['multiply', 'matvec'],
  dotproduct: ['dot', 'matvec'],
  average: ['mean'],
  expectation: ['mean'],
});

function normalizeToken(w) {
  const low = String(w || '').toLowerCase();
  if (!low) return '';
  if (Object.hasOwn(INFLECTIONS, low)) return INFLECTIONS[low];
  if (low.length > 3 && low.endsWith('s') && !low.endsWith('ss') && !low.endsWith('us') && !low.endsWith('is') && !KEEP_S.has(low)) {
    const stem = low.slice(0, -1);
    return Object.hasOwn(INFLECTIONS, stem) ? INFLECTIONS[stem] : stem;
  }
  return low;
}

function tokenize(q) {
  if (!q) return [];
  return String(q)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => (w.length >= 3 || w === 'ph' || w === 'ml' || w === 'nn') && !STOP.has(w));
}

function expandWords(rawWords) {
  const out = new Set();
  for (const w of rawWords) {
    out.add(w);
    const norm = normalizeToken(w);
    if (norm) out.add(norm);
    if (Object.hasOwn(SYNONYMS, w)) for (const s of SYNONYMS[w]) out.add(s);
    if (norm && Object.hasOwn(SYNONYMS, norm)) for (const s of SYNONYMS[norm]) out.add(s);
  }
  return [...out];
}

function fieldTokenSet(fields) {
  const set = new Set();
  for (const f of fields.flat()) {
    if (f == null || f === false) continue;
    const parts = String(f).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    for (const p of parts) {
      set.add(p);
      const n = normalizeToken(p);
      if (n) set.add(n);
    }
  }
  return set;
}

function scoreText(words, ...fields) {
  if (!words.length) return 0;
  const tokSet = fieldTokenSet(fields);
  let score = 0;
  for (const w of words) {
    const nw = normalizeToken(w);
    if (tokSet.has(w) || (nw && tokSet.has(nw))) score += 1;
  }
  return score;
}

function recipeMatchesInput(rec, inType) {
  const ins = Array.isArray(rec.in) ? rec.in : [rec.in];
  if (ins.includes(inType)) return true;
  // In a sequence, a chain of parts (a model) and a chain of steps (a process) are one picture: either finds it.
  const chain = (i) => i === 'parts' || i === 'steps';
  return rec.op === 'sequence' && chain(inType) && ins.some(chain);
}

function patternSupportsComp(pat, comp) {
  if (!comp) return true;
  const comps = Array.isArray(pat.comps) && pat.comps.length ? pat.comps : ['timed'];
  return comps.includes(comp);
}

function formatFV(formId, variant) {
  return variant ? `${formId}/${variant}` : formId;
}

function fvKey(formId, variant) {
  return `${formId}/${variant || ''}`;
}

function pickPatternForEntry(entryPatterns, op, needComp, Ink) {
  const installedIds = Ink.patterns();
  const compat = entryPatterns
    .filter((pid) => installedIds.includes(pid))
    .map((pid) => Ink.pattern(pid))
    .filter((pat) => patternSupportsComp(pat, needComp));

  if (compat.length > 0) {
    return compat.find((p) => Array.isArray(p.ops) && p.ops.includes(op)) || compat[0];
  }
  const allCompat = installedIds
    .map((pid) => Ink.pattern(pid))
    .filter((pat) => patternSupportsComp(pat, needComp));
  return allCompat.find((p) => Array.isArray(p.ops) && p.ops.includes(op)) || allCompat[0] || null;
}

// Three separate lines, so no agent pastes a chained command with a pseudo-step into a shell.
function initEditBuild(initArgs, format) {
  return [
    `INIT: ink init ${initArgs} --out figs/NAME.json`,
    'EDIT: data (and question, answer) in that file',
    `BUILD: ink build figs/NAME.json --format ${format} --out ink-out/`,
  ];
}

function printPickHelp() {
  console.log([
    'usage: ink pick --q "<words>" [--op <op>] [--in <in>] [--format <format>] [--mode <mode>] [--compact]',
    `  --op:     ${ALLOWED_OPS.join(', ')}`,
    `  --in:     ${ALLOWED_INS.join(', ')}`,
    `  --format: ${ALLOWED_FORMATS.join(', ')} (optional; neutral when omitted)`,
    `  --mode:   ${ALLOWED_MODES.join(', ')}`,
    '  --q:      topic words (required if --op/--in are omitted)',
  ].join('\n'));
}

function inferOpIn(qWords) {
  const tokSet = new Set();
  for (const w of qWords) {
    tokSet.add(w);
    tokSet.add(normalizeToken(w));
  }
  const hasAny = (list) => list.some((t) => tokSet.has(t));
  // Architecture / NN tokens BEFORE geometric linear-algebra transform so "transformer" never routes to vectors/transform.
  if (hasAny(['transformer', 'vit', 'attention', 'encoder', 'decoder', 'unet', 'autoencoder', 'architecture', 'model', 'network', 'neural', 'layer'])) {
    return { op: 'sequence', inType: 'parts' };
  }
  if (hasAny(['shear', 'eigen', 'rotate', 'determinant', '2x2', 'basis', 'transform'])) return { op: 'transform', inType: 'matrix' };
  if (hasAny(['matrix', 'matmul', 'multiply', 'product', 'matvec', 'weight', 'bias', 'tensor', 'linear'])) return { op: 'calc', inType: 'matrix' };
  if (hasAny(['vector', 'cosine', 'dot', 'angle', 'project', 'embed'])) return { op: 'relate', inType: 'vectors' };
  if (hasAny(['mean', 'average', 'expectation'])) return { op: 'calc', inType: 'table' };
  if (hasAny(['eq', 'equation', 'formula', 'ratio', 'fraction', 'molar', 'molarity', 'relu', 'sigmoid', 'activation', 'softmax'])) return { op: 'calc', inType: 'expr' };
  if (hasAny(['tree', 'dendrogram', 'cluster', 'hierarchy', 'taxonomy'])) return { op: 'hierarchy', inType: 'tree' };
  if (hasAny(['table', 'dataset', 'lookup', 'record'])) return { op: 'lookup', inType: 'table' };
  if (hasAny(['distribute', 'hist', 'histogram', 'normal', 'density', 'gauss', 'sample', 'variance'])) return { op: 'distribute', inType: 'groups' };
  if (hasAny(['trend', 'series', 'curve', 'loss', 'epoch', 'rate'])) return { op: 'relate', inType: 'series' };
  if (hasAny(['scatter', 'regression', 'correlation', 'pca', 'point'])) return { op: 'relate', inType: 'points' };
  if (hasAny(['proportion', 'whole', 'percent', 'share', 'composition'])) return { op: 'part-whole', inType: 'parts' };
  if (hasAny(['flow', 'process', 'pipeline', 'pathway', 'cycle', 'step'])) return { op: 'sequence', inType: 'steps' };
  return { op: 'sequence', inType: 'parts' };
}

export function runPick(flags) {
  if (flags.help) {
    printPickHelp();
    return 0;
  }
  const explicitOp = flags.op || null;
  const explicitIn = flags.in || null;
  const explicitFormat = flags.format || null;
  const profile = loadProfile();
  const mode = flags.mode || profile.mode || 'standard';
  const rawQWords = tokenize(flags.q);
  const qWords = expandWords(rawQWords);

  if (explicitOp && !ALLOWED_OPS.includes(explicitOp)) {
    console.log(`op: expected one of ${ALLOWED_OPS.join(', ')}, got ${JSON.stringify(explicitOp)}`);
    return 1;
  }
  if (explicitIn && !ALLOWED_INS.includes(explicitIn)) {
    console.log(`in: expected one of ${ALLOWED_INS.join(', ')}, got ${JSON.stringify(explicitIn)}`);
    return 1;
  }
  if (!explicitOp && !explicitIn && qWords.length === 0) {
    console.log(`op: expected one of ${ALLOWED_OPS.join(', ')} (or pass --q "<words>"), got ""`);
    return 1;
  }
  const inferred = inferOpIn(qWords);
  const op = explicitOp || inferred.op;
  const inType = explicitIn || inferred.inType;

  if (explicitFormat && !ALLOWED_FORMATS.includes(explicitFormat)) {
    console.log(`format: expected one of ${ALLOWED_FORMATS.join(', ')}, got ${JSON.stringify(explicitFormat)}`);
    return 1;
  }
  if (!ALLOWED_MODES.includes(mode)) {
    console.log(`mode: expected one of ${ALLOWED_MODES.join(', ')}, got ${JSON.stringify(mode)}`);
    return 1;
  }

  const libraryDir = getLibraryDir(profile);
  const kit = loadKit({ libraryDir });
  const Ink = kit.Ink;
  const needComp = explicitFormat ? (['still', 'slide'].includes(explicitFormat) ? 'static' : 'timed') : null;
  const installedForms = Ink.forms();
  const installedPatterns = Ink.patterns().map((id) => Ink.pattern(id));

  // 1. Rung 1: recipes whose facets fit and whose topic/tags match --q.
  const recipeHits = [];
  const recipeMaybe = [];
  const generic = new Set(STOP_GENERIC);
  for (const f of installedForms) {
    const lf = String(f).toLowerCase();
    if (!FORM_NOUNS.has(lf)) generic.add(lf);
  }
  const topicWords = qWords.filter((w) => !generic.has(w) && !generic.has(normalizeToken(w)));
  const domainWords = topicWords.filter((w) => !FORM_NOUNS.has(w) && !FORM_NOUNS.has(normalizeToken(w)));
  const nounWords = topicWords.filter((w) => FORM_NOUNS.has(w) || FORM_NOUNS.has(normalizeToken(w)));

  for (const r of kit.recipesMeta) {
    if (mode === 'eco' && r.slot) continue;   // a kept custom slot is rung 3: eco cannot build it
    let pat = null;
    if (!r.tour) {
      try { pat = Ink.pattern(r.pattern); } catch { pat = null; }
      if (pat && !patternSupportsComp(pat, needComp)) continue;
    }
    const opOk = !explicitOp || r.op === explicitOp;
    const inOk = !explicitIn || recipeMatchesInput(r, explicitIn);
    const fits = opOk && inOk;
    const dHits = scoreText(domainWords, r.id, r.use, r.topic, r.tags, r.question, r.title);
    const dTopicHits = scoreText(domainWords, r.id, r.topic, r.tags);
    const nTopicHits = scoreText(nounWords, r.id, r.topic, r.tags, r.in);
    const nUseHits = scoreText(nounWords, r.use, r.form);
    const exactTopicBonus = domainWords.some((w) => {
      const nw = normalizeToken(w);
      const tLow = String(r.topic || '').toLowerCase();
      const idLow = String(r.id || '').toLowerCase();
      return tLow === w || tLow === nw || normalizeToken(tLow) === nw || idLow === w || idLow === nw;
    }) ? 2.0 : 0;
    const qScore = dHits * 1.5
      + dTopicHits * 2.0
      + nTopicHits * 0.6
      + nUseHits * 0.3
      + exactTopicBonus
      + (r.op === op && recipeMatchesInput(r, inType) ? 0.5 : 0)
      + (r.source === 'library' ? 0.25 : 0)
      + (r.tour ? 0 : 0.1);
    const qualifies = dHits >= 2 || (dTopicHits >= 1 && fits) || (dHits >= 1 && nTopicHits >= 1 && fits);
    if (qualifies) recipeHits.push({ rec: r, pat, qScore });
    else if (r.op === op && recipeMatchesInput(r, inType)) recipeMaybe.push(r);
  }
  recipeHits.sort((a, b) => b.qScore - a.qScore);

  // 2. Rung 2: entries from kit.pairs.json in file order (skip uninstalled forms).
  const pairs = loadPairs(ROOT);
  const exactPairs = [];
  const closestPairs = [];

  for (const entry of pairs) {
    if (!installedForms.includes(entry.form)) continue;
    const form = Ink.form(entry.form);
    const vKeys = form.variants ? Object.keys(form.variants) : [];
    let variant = entry.variant;
    if (variant === '*') {
      variant = (form.example && form.example.variant && vKeys.includes(form.example.variant))
        ? form.example.variant
        : (vKeys[0] || null);
    } else if (vKeys.length > 0 && variant && !vKeys.includes(variant)) {
      continue;
    }

    if (explicitIn && !entry.in.includes(explicitIn)) continue;
    if (!explicitIn && explicitOp && !entry.in.includes(inType)) {
      if (!entry.ops.includes(explicitOp)) continue;
    } else if (!explicitOp && !explicitIn) {
      const vUsePre = (variant && form.variants && form.variants[variant] && form.variants[variant].use) || form.use || '';
      const qPre = scoreText(qWords, form.id, variant, vUsePre, form.use, form.keywords, entry.ops, entry.in);
      if (!entry.in.includes(inType) && !entry.ops.includes(op) && qPre === 0) continue;
    }

    const opsMatch = entry.ops.includes(op) && (!explicitIn || entry.in.includes(explicitIn));
    const pat = pickPatternForEntry(entry.patterns, op, needComp, Ink);
    if (!pat) continue;

    const vUse = (variant && form.variants && form.variants[variant] && form.variants[variant].use) || form.use || '';
    const qScore = scoreText(qWords, form.id, variant, vUse, form.use, form.keywords, pat.id, pat.use, entry.ops, entry.in)
      + (entry.in.includes(inType) ? 0.25 : 0);
    const candidate = { form, variant, use: vUse, pattern: pat, qScore };
    if (opsMatch) exactPairs.push(candidate);
    else closestPairs.push(candidate);
  }

  if (qWords.length) {
    exactPairs.sort((a, b) => b.qScore - a.qScore);
    closestPairs.sort((a, b) => b.qScore - a.qScore);
  }

  const lines = [];
  const seenFV = new Set();
  const cmdFmtForPat = (pat) => {
    if (explicitFormat) return explicitFormat;
    const comps = pat && Array.isArray(pat.comps) && pat.comps.length ? pat.comps : ['timed'];
    return comps.includes('static') ? 'slide' : 'html';
  };

  if (recipeHits.length > 0) {
    const top = recipeHits[0].rec;
    const topFmt = cmdFmtForPat(recipeHits[0].pat);
    seenFV.add(fvKey(top.form || top.slot || (top.tour ? 'tour' : ''), top.variant));
    lines.push('RUNG: 1');
    const recDesc = top.tour
      ? `tour: ${top.tour.overview}`
      : `${top.pattern} + ${formatFV(top.form || top.slot || 'custom', top.variant)}`;
    lines.push(`USE: recipe ${top.id} (${recDesc}) : ${top.use || ''}`);
    lines.push(`RUN: ink build ${top.id} --format ${topFmt} --out ink-out/`);
    if (!top.tour) {
      lines.push('OWN DATA (same picture, your numbers):');
      lines.push(...initEditBuild(`--recipe ${top.id}`, topFmt));
    }

    const alts = [];
    const altObjs = [];
    for (const hit of recipeHits.slice(1)) {
      const r = hit.rec;
      const k = fvKey(r.form || r.slot || (r.tour ? 'tour' : ''), r.variant);
      if (seenFV.has(k)) continue;
      seenFV.add(k);
      const aDesc = r.tour
        ? `tour: ${r.tour.overview}`
        : `${r.pattern} + ${formatFV(r.form || r.slot || 'custom', r.variant)}`;
      alts.push(`ALSO: recipe ${r.id} (${aDesc}) : ${r.use || ''}`);
      altObjs.push({ kind: 'recipe', id: r.id, form: r.form || (r.tour ? 'tour' : 'custom'), variant: r.variant || null, pattern: r.pattern || null });
      if (alts.length >= 2) break;
    }
    for (const fc of exactPairs) {
      if (alts.length >= 2) break;
      const k = fvKey(fc.form.id, fc.variant);
      if (seenFV.has(k)) continue;
      seenFV.add(k);
      alts.push(`ALSO: form ${formatFV(fc.form.id, fc.variant)} + pattern ${fc.pattern.id} : ${fc.use}`);
      altObjs.push({ kind: 'form', form: fc.form.id, variant: fc.variant || null, pattern: fc.pattern.id });
    }
    lines.push(...alts);
    const hasTour = !top.tour && (top.form === 'blocks' || top.form === 'flow');
    if (hasTour) lines.push('TOUR: a part needs a closer look? ink card tour');

    if (flags.compact || flags.json) {
      const topComps = top.tour
        ? ['static', 'timed']
        : (recipeHits[0].pat && Array.isArray(recipeHits[0].pat.comps) ? recipeHits[0].pat.comps : ['timed']);
      const payload = {
        ok: true,
        rung: 1,
        op,
        in: inType,
        format: explicitFormat,
        mode,
        use: {
          kind: 'recipe',
          id: top.id,
          form: top.form || top.slot || (top.tour ? 'tour' : null),
          variant: top.variant || null,
          pattern: top.pattern || (top.tour ? 'tour' : null),
          comps: topComps,
        },
        alts: altObjs,
        ...(hasTour ? { tour: true } : {}),
      };
      console.log(flags.compact ? JSON.stringify(payload) : JSON.stringify(payload, null, 2));
      return 0;
    }
    console.log(lines.slice(0, 20).join('\n'));
    return 0;
  }

  const isClosest = exactPairs.length === 0 && closestPairs.length > 0;
  const pairList = exactPairs.length > 0 ? exactPairs : closestPairs;

  if (pairList.length > 0) {
    const top = pairList[0];
    const topFmt = cmdFmtForPat(top.pattern);
    seenFV.add(fvKey(top.form.id, top.variant));
    const fv = formatFV(top.form.id, top.variant);
    const tag = isClosest ? ' (closest)' : '';
    lines.push('RUNG: 2');
    lines.push(`USE: form ${fv} + pattern ${top.pattern.id}${tag} : ${top.use}`);
    lines.push(`CARD: ink card ${top.form.id}`);
    lines.push(...initEditBuild(`--form ${top.form.id}${top.variant ? ` --variant ${top.variant}` : ''} --pattern ${top.pattern.id}`, topFmt));

    let added = 0;
    const altObjs = [];
    for (const fc of pairList.slice(1)) {
      const k = fvKey(fc.form.id, fc.variant);
      if (seenFV.has(k)) continue;
      seenFV.add(k);
      lines.push(`ALSO: form ${formatFV(fc.form.id, fc.variant)} + pattern ${fc.pattern.id}${tag} : ${fc.use}`);
      altObjs.push({ kind: 'form', form: fc.form.id, variant: fc.variant || null, pattern: fc.pattern.id });
      added += 1;
      if (added >= 2) break;
    }
    if (isClosest && mode !== 'eco') {
      const pref = ['one-driver', 'build-up', 'follow-one', 'compare-two', 'worked-calc', 'break-it'];
      const sp = installedPatterns.filter((p) => patternSupportsComp(p, needComp) && Array.isArray(p.ops) && p.ops.includes(op))
        .sort((a, b) => pref.indexOf(a.id) - pref.indexOf(b.id))[0];
      lines.push(`NO FORM SHOWS IT? rung 3, your own drawing in the same style: ink card slot${sp ? ` (pattern ${sp.id})` : ''}`);
    }
    if (recipeMaybe.length) lines.push(`READY (only if this is your topic): ${recipeMaybe.slice(0, 4).map((r) => `${r.id} [${r.topic || (r.tags || [])[0] || r.form}]`).join(', ')} -> ink build <id> --format ${topFmt} --out ink-out/`);
    const hasTour = top.form.id === 'blocks' || top.form.id === 'flow';
    if (hasTour) lines.push('TOUR: a part needs a closer look? ink card tour');

    if (flags.compact || flags.json) {
      const topComps = Array.isArray(top.pattern.comps) && top.pattern.comps.length ? top.pattern.comps : ['timed'];
      const payload = {
        ok: true,
        rung: 2,
        closest: isClosest,
        op,
        in: inType,
        format: explicitFormat,
        mode,
        use: { kind: 'form', form: top.form.id, variant: top.variant || null, pattern: top.pattern.id, comps: topComps },
        alts: altObjs,
        ...(hasTour ? { tour: true } : {}),
      };
      console.log(flags.compact ? JSON.stringify(payload) : JSON.stringify(payload, null, 2));
      return 0;
    }
    console.log(lines.slice(0, 20).join('\n'));
    return 0;
  }

  // 3. Rung 3: no recipe or pairs entry matched.
  const allPats = installedPatterns.filter((p) => patternSupportsComp(p, needComp));
  const opPats = allPats.filter((p) => Array.isArray(p.ops) && p.ops.includes(op));
  const rankedPats = (opPats.length ? opPats : (allPats.length ? allPats : installedPatterns))
    .map((p) => ({ p, sc: scoreText(qWords, p.id, p.use) }))
    .sort((a, b) => b.sc - a.sc)
    .map((x) => x.p);

  if (mode === 'eco') {
    const formList = installedForms.map((id) => Ink.form(id));
    const nearestForm = formList.find((f) => (f.ops || []).includes(op))
      || formList.find((f) => (f.inputs || []).includes(inType))
      || formList[0];
    const pat = rankedPats[0];
    if (flags.compact || flags.json) {
      const payload = {
        ok: true,
        rung: null,
        blocked: 'eco',
        op,
        in: inType,
        format: explicitFormat,
        mode,
        nearest: nearestForm && pat ? { form: nearestForm.id, pattern: pat.id } : null,
      };
      console.log(flags.compact ? JSON.stringify(payload) : JSON.stringify(payload, null, 2));
      return 0;
    }
    if (nearestForm && pat) {
      const nv = nearestForm.example?.variant || (nearestForm.variants ? Object.keys(nearestForm.variants)[0] : null);
      lines.push('RUNG: none (eco mode blocks rung 3)');
      lines.push(`NEAREST: form ${formatFV(nearestForm.id, nv)} + pattern ${pat.id} : ${nearestForm.use || ''}`);
      lines.push(`FIX: ask the user for standard mode, or use form ${nearestForm.id} (ink card ${nearestForm.id})`);
    } else {
      lines.push('RUNG: none (eco mode blocks rung 3)');
      lines.push('FIX: ask the user for standard mode, or use a form (ink pick with another --op or --in)');
    }
    console.log(lines.slice(0, 20).join('\n'));
    return 0;
  }

  const chosenPat = rankedPats[0];
  const slotFmt = cmdFmtForPat(chosenPat);
  if (flags.compact || flags.json) {
    const payload = {
      ok: true,
      rung: 3,
      op,
      in: inType,
      format: explicitFormat,
      mode,
      use: { kind: 'slot', pattern: chosenPat ? chosenPat.id : 'one-driver', scaffold: `ink init --slot --name NAME --pattern ${chosenPat ? chosenPat.id : 'one-driver'} --out figs/NAME.json` },
      alts: rankedPats.slice(1, 3).map((p) => ({ kind: 'slot', pattern: p.id })),
    };
    console.log(flags.compact ? JSON.stringify(payload) : JSON.stringify(payload, null, 2));
    return 0;
  }
  lines.push('RUNG: 3');
  if (chosenPat) {
    lines.push(`USE: custom slot + pattern ${chosenPat.id} : ${chosenPat.use || ''}`);
    lines.push('CARD: ink card slot');
  } else {
    lines.push('USE: custom slot');
    lines.push('CARD: ink card slot');
  }
  lines.push(`INIT: ink init --slot --name NAME${chosenPat ? ` --pattern ${chosenPat.id}` : ''} --out figs/NAME.json`);
  lines.push(`BUILD: ink build figs/NAME.json --format ${slotFmt} --out ink-out/`);
  for (const p of rankedPats.slice(1, mode === 'premium' ? 2 : 3)) {
    lines.push(`ALSO: custom slot + pattern ${p.id} : ${p.use || ''}`);
  }
  if (mode === 'premium') {
    lines.push('PREMIUM: custom drawing or new parts in a slot: ink card slot');
  }
  console.log(lines.slice(0, 20).join('\n'));
  return 0;
}
