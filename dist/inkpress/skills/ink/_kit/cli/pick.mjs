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

function tokenize(q) {
  if (!q) return [];
  return String(q)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOP.has(w));
}
const STOP = new Set(['the', 'and', 'for', 'two', 'with', 'from', 'that', 'this', 'how', 'why', 'what', 'are', 'its', 'into', 'over', 'per', 'show', 'one', 'each', 'between', 'which', 'more', 'than']);

// Picture-kind and request words: never evidence that a recipe is about the user's topic.
const GENERIC = ['tree', 'matrix', 'matrice', 'vector', 'table', 'plot', 'chart', 'graph', 'diagram', 'figure', 'picture', 'flow',
  'bar', 'dot', 'line', 'curve', 'scatter', 'plane', 'grid', 'scale', 'equation', 'formula', 'lookup', 'compare', 'animate',
  'animated', 'animation', 'video', 'slide', 'still', 'html', 'step', 'stage', 'value', 'number', 'data', 'point', 'group',
  'part', 'whole', 'mean', 'simple', 'basic', 'small', 'short', 'make', 'draw', 'using', 'acting', 'three', 'four', 'five'];

function scoreText(words, ...fields) {
  if (!words.length) return 0;
  const hay = fields
    .flat()
    .filter(Boolean)
    .map((x) => String(x).toLowerCase())
    .join(' ');
  let score = 0;
  for (const w of words) {
    if (hay.includes(w)) score += 1;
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

export function runPick(flags) {
  const op = flags.op;
  const inType = flags.in;
  const format = flags.format || 'slide';
  const profile = loadProfile();
  const mode = flags.mode || profile.mode || 'standard';
  const qWords = tokenize(flags.q);

  if (!op || !ALLOWED_OPS.includes(op)) {
    console.log(`op: expected one of ${ALLOWED_OPS.join(', ')}, got ${JSON.stringify(op || '')}`);
    return 1;
  }
  if (!inType || !ALLOWED_INS.includes(inType)) {
    console.log(`in: expected one of ${ALLOWED_INS.join(', ')}, got ${JSON.stringify(inType || '')}`);
    return 1;
  }
  if (!ALLOWED_FORMATS.includes(format)) {
    console.log(`format: expected one of ${ALLOWED_FORMATS.join(', ')}, got ${JSON.stringify(format)}`);
    return 1;
  }
  if (!ALLOWED_MODES.includes(mode)) {
    console.log(`mode: expected one of ${ALLOWED_MODES.join(', ')}, got ${JSON.stringify(mode)}`);
    return 1;
  }

  const libraryDir = getLibraryDir(profile);
  const kit = loadKit({ libraryDir });
  const Ink = kit.Ink;
  const needComp = ['still', 'slide'].includes(format) ? 'static' : 'timed';
  const installedForms = Ink.forms();
  const installedPatterns = Ink.patterns().map((id) => Ink.pattern(id));

  // 1. Rung 1: recipes whose op and in both match.
  const recipeHits = [];
  // A recipe is one specific topic, so it leads only when the --q words name it: a word of its id, topic or
  // tags with a matching op and in, or two matching words anywhere in it. Without that it is at most an ALSO line under the form.
  const recipeMaybe = [];
  const generic = new Set(GENERIC);
  for (const f of installedForms) generic.add(String(f).toLowerCase());
  const topicWords = qWords.filter((w) => !generic.has(w) && !generic.has(w.replace(/s$/, '')));
  for (const r of kit.recipesMeta) {
    if (mode === 'eco' && r.slot) continue;   // a kept custom slot is rung 3: eco cannot build it
    if (!r.tour) {
      let pat = null;
      try { pat = Ink.pattern(r.pattern); } catch { pat = null; }
      if (pat && !patternSupportsComp(pat, needComp)) continue;
    }
    const fits = r.op === op && recipeMatchesInput(r, inType);
    // hits = --q words found anywhere in the recipe (decides whether it may lead); a word that names the recipe's
    // topic (id, topic, tags) counts once more for the order, so "shear" beats a generic word like "matrix".
    // Words that name a kind of picture ("tree", "matrix", "chart") say nothing about the topic: they never count.
    const hits = scoreText(topicWords, r.id, r.use, r.topic, r.tags, r.question, r.title);
    const topicHits = scoreText(topicWords, r.id, r.topic, r.tags);
    if (hits >= 2 || (topicHits >= 1 && fits)) recipeHits.push({ rec: r, qScore: hits + topicHits + (fits ? 0.5 : 0) + (r.source === 'library' ? 0.25 : 0) + (r.tour ? 0 : 0.1) });
    else if (fits) recipeMaybe.push(r);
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

    const opsMatch = entry.ops.includes(op);
    const inMatch = entry.in.includes(inType);
    if (!inMatch) continue;

    const pat = pickPatternForEntry(entry.patterns, op, needComp, Ink);
    if (!pat) continue;

    const vUse = (variant && form.variants && form.variants[variant] && form.variants[variant].use) || form.use || '';
    const qScore = scoreText(qWords, form.id, variant, vUse, form.use, form.keywords, pat.id, pat.use);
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

  if (recipeHits.length > 0) {
    const top = recipeHits[0].rec;
    seenFV.add(fvKey(top.form || top.slot || (top.tour ? 'tour' : ''), top.variant));
    lines.push('RUNG: 1');
    const recDesc = top.tour
      ? `tour: ${top.tour.overview}`
      : `${top.pattern} + ${formatFV(top.form || top.slot || 'custom', top.variant)}`;
    lines.push(`USE: recipe ${top.id} (${recDesc}) : ${top.use || ''}`);
    lines.push(`RUN: ink build ${top.id} --format ${format} --out ink-out/`);
    if (!top.tour) {
      lines.push('OWN DATA (same picture, your numbers):');
      lines.push(...initEditBuild(`--recipe ${top.id}`, format));
    }

    const alts = [];
    for (const hit of recipeHits.slice(1)) {
      const r = hit.rec;
      const k = fvKey(r.form || r.slot || (r.tour ? 'tour' : ''), r.variant);
      if (seenFV.has(k)) continue;
      seenFV.add(k);
      const aDesc = r.tour
        ? `tour: ${r.tour.overview}`
        : `${r.pattern} + ${formatFV(r.form || r.slot || 'custom', r.variant)}`;
      alts.push(`ALSO: recipe ${r.id} (${aDesc}) : ${r.use || ''}`);
      if (alts.length >= 2) break;
    }
    for (const fc of exactPairs) {
      if (alts.length >= 2) break;
      const k = fvKey(fc.form.id, fc.variant);
      if (seenFV.has(k)) continue;
      seenFV.add(k);
      alts.push(`ALSO: form ${formatFV(fc.form.id, fc.variant)} + pattern ${fc.pattern.id} : ${fc.use}`);
    }
    lines.push(...alts);
    if (!top.tour && (top.form === 'blocks' || top.form === 'flow')) {
      lines.push('TOUR: a part needs a closer look? ink card tour');
    }
    console.log(lines.slice(0, 20).join('\n'));
    return 0;
  }

  const isClosest = exactPairs.length === 0 && closestPairs.length > 0;
  const pairList = exactPairs.length > 0 ? exactPairs : closestPairs;

  if (pairList.length > 0) {
    const top = pairList[0];
    seenFV.add(fvKey(top.form.id, top.variant));
    const fv = formatFV(top.form.id, top.variant);
    const tag = isClosest ? ' (closest)' : '';
    lines.push('RUNG: 2');
    lines.push(`USE: form ${fv} + pattern ${top.pattern.id}${tag} : ${top.use}`);
    lines.push(`CARD: ink card ${top.form.id}`);
    lines.push(...initEditBuild(`--form ${top.form.id}${top.variant ? ` --variant ${top.variant}` : ''} --pattern ${top.pattern.id}`, format));

    let added = 0;
    for (const fc of pairList.slice(1)) {
      const k = fvKey(fc.form.id, fc.variant);
      if (seenFV.has(k)) continue;
      seenFV.add(k);
      lines.push(`ALSO: form ${formatFV(fc.form.id, fc.variant)} + pattern ${fc.pattern.id}${tag} : ${fc.use}`);
      added += 1;
      if (added >= 2) break;
    }
    if (isClosest && mode !== 'eco') {
      // Nothing matched both op and in: say how to draw the idea itself instead of bending it into a chart.
      const pref = ['one-driver', 'build-up', 'follow-one', 'compare-two', 'worked-calc', 'break-it'];
      const sp = installedPatterns.filter((p) => patternSupportsComp(p, needComp) && Array.isArray(p.ops) && p.ops.includes(op))
        .sort((a, b) => pref.indexOf(a.id) - pref.indexOf(b.id))[0];
      lines.push(`NO FORM SHOWS IT? rung 3, your own drawing in the same style: ink card slot${sp ? ` (pattern ${sp.id})` : ''}`);
    }
    if (recipeMaybe.length) lines.push(`READY (only if this is your topic): ${recipeMaybe.slice(0, 4).map((r) => `${r.id} [${r.topic || (r.tags || [])[0] || r.form}]`).join(', ')} -> ink build <id> --format ${format} --out ink-out/`);
    if (top.form.id === 'blocks' || top.form.id === 'flow') {
      lines.push('TOUR: a part needs a closer look? ink card tour');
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
  lines.push('RUNG: 3');
  if (chosenPat) {
    lines.push(`USE: custom slot + pattern ${chosenPat.id} : ${chosenPat.use || ''}`);
    lines.push(`CARD: ink card slot`);
  } else {
    lines.push('USE: custom slot');
    lines.push('CARD: ink card slot');
  }
  lines.push('EDIT: copy the card\'s example to figs/NAME.slot.js and figs/NAME.json, then change them');
  lines.push(`BUILD: ink build figs/NAME.json --format ${format} --out ink-out/`);
  for (const p of rankedPats.slice(1, mode === 'premium' ? 2 : 3)) {
    lines.push(`ALSO: custom slot + pattern ${p.id} : ${p.use || ''}`);
  }
  if (mode === 'premium') {
    lines.push('ALSO: RUNG 4 (premium): write scenes/NAME.js calling Ink.scene(...)');
  }
  console.log(lines.slice(0, 20).join('\n'));
  return 0;
}
