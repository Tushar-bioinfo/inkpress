import fs from 'node:fs';
import path from 'node:path';
import {
  loadPairs,
  ROOT,
  applyDefaults,
  checkModeAllowed,
  coerceProfilePatch,
  getLibraryDir,
  loadKit,
  loadLookFontsFast,
  loadProfile,
  loadSpecInput,
  loadTokensFast,
  saveProfile,
  suggestFix,
  validateProfilePatch,
} from './kit.mjs';
import { resolveTour } from './tour.mjs';

const TOUR_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function validateTourId(loaded) {
  const rawId = loaded.spec && loaded.spec.id !== undefined ? loaded.spec.id : loaded.id;
  if (typeof rawId !== 'string' || !TOUR_ID_RE.test(rawId)) {
    return {
      ok: false,
      msg: `id: expected lowercase letters, digits and single dashes, got ${JSON.stringify(rawId)}`,
      fix: 'set id to a lowercase slug [a-z0-9-]+ with no spaces, uppercase, slashes, or ".."',
    };
  }
  return { ok: true, id: rawId };
}

function normalizeTourRefForKeep(ref, baseDir, kit) {
  if (typeof ref !== 'string') return ref;
  const s = ref.trim();
  if (!s) return ref;
  if (path.isAbsolute(s)) return s;
  const looksLikeFile = s.endsWith('.json') || s.includes('/') || s.includes('\\') || s.startsWith('.');
  if (looksLikeFile) {
    const cands = [
      path.resolve(process.cwd(), s),
      ...(baseDir ? [path.resolve(baseDir, s)] : []),
      path.resolve(ROOT, s),
    ];
    return cands.find((p) => fs.existsSync(p) && fs.statSync(p).isFile())
      || (baseDir ? path.resolve(baseDir, s) : path.resolve(s));
  }
  const hasRec = kit && Array.isArray(kit.recipesMeta) && kit.recipesMeta.some((r) => r.id === s);
  if (!hasRec && baseDir) {
    const relJson = path.resolve(baseDir, `${s}.json`);
    if (fs.existsSync(relJson) && fs.statSync(relJson).isFile()) return relJson;
  }
  return s;
}

function resolveForCheck(spec, flags, kit) {
  const opts = {};
  if (flags.comp) opts.comp = flags.comp;
  if (flags.target) opts.target = flags.target;
  if (!flags.comp && !flags.target && spec && spec.pattern) {
    try {
      const p = kit.Ink.pattern(spec.pattern);
      const comps = Array.isArray(p.comps) && p.comps.length ? p.comps : ['timed'];
      if (!comps.includes('static')) {
        opts.comp = comps[0];
        opts.target = 'html';
      }
    } catch {
      // Unknown pattern will be reported by Ink.resolve.
    }
  }
  return kit.Ink.resolve(spec, opts);
}

export function runCheck(pos, flags) {
  if (!pos.length) {
    console.log('usage: ink check <spec.json>... [--mode eco|standard|premium]');
    return 1;
  }
  const profile = loadProfile();
  const mode = flags.mode || profile.mode || 'standard';
  const libraryDir = getLibraryDir(profile);
  const kit = loadKit({ libraryDir });

  let allOk = true;
  for (const arg of pos) {
    const loaded = loadSpecInput(arg, kit);
    if (loaded.kind === 'error') {
      console.log(`FAIL ${loaded.id} | ${loaded.error} | fix: ${loaded.fix}`);
      allOk = false;
      continue;
    }
    const mc = checkModeAllowed(loaded, mode, kit);
    if (!mc.ok) {
      console.log(`FAIL ${loaded.id} | ${mc.msg} | fix: ${mc.fix}`);
      allOk = false;
      continue;
    }
    if (loaded.kind === 'scene') {
      console.log(`OK ${loaded.id}`);
      continue;
    }
    if (loaded.kind === 'tour') {
      const idChk = validateTourId(loaded);
      if (!idChk.ok) {
        console.log(`FAIL ${loaded.id} | ${idChk.msg} | fix: ${idChk.fix}`);
        allOk = false;
        continue;
      }
      const format = flags.format || 'video';
      const tr = resolveTour(loaded, {
        flags,
        profile,
        kit,
        mode,
        format,
        target: flags.target || null,
        comp: flags.comp || null,
        checkDuration: !flags.format || flags.format === 'video',
      });
      if (!tr.ok) {
        console.log(tr.rawFailLine || `FAIL ${loaded.id} | ${tr.msg} | fix: ${tr.fix}`);
        allOk = false;
      } else {
        console.log(`OK ${tr.tour.id}`);
      }
      continue;
    }
    const spec = applyDefaults(loaded.spec, { cliFlags: flags, profile, kit });
    const r = resolveForCheck(spec, flags, kit);
    if (!r.ok) {
      const err = r.errors[0];
      console.log(`FAIL ${loaded.id} | ${err} | fix: ${suggestFix(err)}`);
      allOk = false;
    } else {
      console.log(`OK ${r.fig.id}`);
    }
  }
  return allOk ? 0 : 1;
}

export function runParts(flags = {}) {
  const profile = loadProfile();
  const libraryDir = getLibraryDir(profile);
  const kit = loadKit({ includeParts: true, libraryDir });
  const showAll = Boolean(flags.all);
  const asJson = Boolean(flags.compact || flags.json);

  const coreTiles = showAll && typeof kit.Ink.tiles === 'function' ? kit.Ink.tiles('core') : [];
  const coreTileSet = new Set(coreTiles);
  const allTiles = showAll && typeof kit.Ink.tiles === 'function'
    ? [...coreTiles, ...kit.Ink.tiles().filter((t) => !coreTileSet.has(t))]
    : [];
  const detailNames = showAll && kit.Ink.detail && typeof kit.Ink.detail === 'object'
    ? Object.keys(kit.Ink.detail).sort()
    : [];

  if (asJson) {
    const payload = {
      parts: kit.partsMeta.map((p) => ({ id: p.name, use: p.use || '' })),
      stickers: kit.stickersMeta.map((s) => ({ id: s.name, use: s.use || '' })),
      ...(showAll ? {
        tiles: allTiles.map((id) => {
          const def = kit.Ink.tile(id);
          return { id, pack: def?.pack || 'core', use: def?.use || '' };
        }),
        details: detailNames.map((id) => ({ id, sig: `Ink.detail.${id}(S, box, opts)` })),
      } : {}),
    };
    console.log(flags.compact ? JSON.stringify(payload) : JSON.stringify(payload, null, 2));
    return 0;
  }

  const lines = [];
  for (const p of kit.partsMeta) {
    lines.push(p.use ? `part ${p.name}: ${p.use}` : `part ${p.name}`);
  }
  for (const s of kit.stickersMeta) {
    lines.push(s.use ? `sticker ${s.name}: ${s.use}` : `sticker ${s.name}`);
  }
  if (showAll) {
    for (const tn of allTiles) {
      const def = kit.Ink.tile(tn);
      lines.push(def && def.use ? `tile ${tn}: ${def.use}` : `tile ${tn}`);
    }
    for (const dn of detailNames) {
      lines.push(`detail ${dn}: Ink.detail.${dn}(S, box, opts)`);
    }
  }
  console.log(lines.join('\n'));
  return 0;
}

export function runTokens(flags = {}) {
  const as = flags.as || 'json';
  if (as !== 'json' && as !== 'css') {
    console.log(`as: expected json or css, got ${JSON.stringify(as)}`);
    return 1;
  }
  const tokens = loadTokensFast();
  const fonts = loadLookFontsFast();

  if (as === 'json') {
    const payload = { ...tokens, fonts };
    console.log(flags.compact ? JSON.stringify(payload) : JSON.stringify(payload, null, 2));
    return 0;
  }

  const lines = [':root {'];
  const rose = tokens.palettes?.rose || {};
  for (const k of ['paper', 'paper2', 'ink', 'mute', 'c1', 'c2', 'c3', 'c4', 'cat1', 'cat2', 'cat3', 'cat4']) {
    if (rose[k]) lines.push(`  --ink-${k}: ${rose[k]};`);
  }
  const t = tokens.type || {};
  if (t.floor != null) lines.push(`  --ink-type-floor: ${t.floor}px;`);
  if (t.minRenderedPx != null) lines.push(`  --ink-type-min-rendered: ${t.minRenderedPx}px;`);
  if (Array.isArray(t.label)) {
    lines.push(`  --ink-type-label-min: ${t.label[0]}px;`);
    lines.push(`  --ink-type-label-max: ${t.label[1]}px;`);
  }
  if (Array.isArray(t.equation)) {
    lines.push(`  --ink-type-eq-min: ${t.equation[0]}px;`);
    lines.push(`  --ink-type-eq-max: ${t.equation[1]}px;`);
  }
  if (Array.isArray(t.hero)) {
    lines.push(`  --ink-type-hero-min: ${t.hero[0]}px;`);
    lines.push(`  --ink-type-hero-max: ${t.hero[1]}px;`);
  }
  const plateFonts = fonts.plate || {};
  for (const fk of ['display', 'label', 'num', 'hand', 'mono']) {
    if (plateFonts[fk]) lines.push(`  --ink-font-${fk}: ${plateFonts[fk]};`);
  }
  if (tokens.safe?.margin != null) lines.push(`  --ink-safe-margin: ${tokens.safe.margin}px;`);
  if (tokens.safe?.plate != null) lines.push(`  --ink-safe-plate: ${tokens.safe.plate}px;`);
  lines.push('}');

  for (const [palId, palObj] of Object.entries(tokens.palettes || {})) {
    if (palId === 'rose') continue;
    lines.push(`[data-pal="${palId}"] {`);
    for (const k of ['paper', 'paper2', 'ink', 'mute', 'c1', 'c2', 'c3', 'c4', 'cat1', 'cat2', 'cat3', 'cat4']) {
      if (palObj[k]) lines.push(`  --ink-${k}: ${palObj[k]};`);
    }
    lines.push('}');
  }

  for (const [lookId, fObj] of Object.entries(fonts)) {
    if (lookId === 'plate') continue;
    lines.push(`[data-look="${lookId}"] {`);
    for (const fk of ['display', 'label', 'num', 'hand', 'mono']) {
      if (fObj[fk]) lines.push(`  --ink-font-${fk}: ${fObj[fk]};`);
    }
    lines.push('}');
  }

  console.log(lines.join('\n'));
  return 0;
}

export function runKeep(pos, flags) {
  const arg = pos[0];
  if (!arg) {
    console.log('usage: ink keep <spec.json> [--tags a,b]');
    return 1;
  }
  const profile = loadProfile();
  const libraryDir = getLibraryDir(profile);
  const kit = loadKit({ libraryDir });
  const loaded = loadSpecInput(arg, kit);
  if (loaded.kind === 'error') {
    console.log(`FAIL ${loaded.id} | ${loaded.error} | fix: ${loaded.fix}`);
    return 1;
  }
  if (loaded.kind === 'scene') {
    console.log(`FAIL ${loaded.id} | free scenes cannot be kept as recipes | fix: convert to a rung 2 or rung 3 spec JSON`);
    return 1;
  }
  const mode = flags.mode || profile.mode || 'standard';
  const mc = checkModeAllowed(loaded, mode, kit);
  if (!mc.ok) {
    console.log(`FAIL ${loaded.id} | ${mc.msg} | fix: ${mc.fix}`);
    return 1;
  }

  const extraTags = flags.tags
    ? String(flags.tags).split(',').map((t) => t.trim()).filter(Boolean)
    : [];
  const keptDate = new Date().toISOString().slice(0, 10);
  const destDir = path.join(libraryDir, 'recipes');
  const nextUniqueDest = (baseId) => {
    let destId = baseId;
    let destPath = path.join(destDir, `${destId}.json`);
    let suffix = 2;
    while (fs.existsSync(destPath)) {
      destId = `${baseId}-${suffix}`;
      destPath = path.join(destDir, `${destId}.json`);
      suffix += 1;
    }
    return { destId, destPath };
  };

  if (loaded.kind === 'tour') {
    const idChk = validateTourId(loaded);
    if (!idChk.ok) {
      console.log(`FAIL ${loaded.id} | ${idChk.msg} | fix: ${idChk.fix}`);
      return 1;
    }
    const tr = resolveTour(loaded, { flags, profile, kit, mode, format: 'video', checkDuration: true });
    if (!tr.ok) {
      console.log(tr.rawFailLine || `FAIL ${loaded.id} | ${tr.msg} | fix: ${tr.fix}`);
      return 1;
    }
    const baseDir = loaded.specDir || (loaded.specPath ? path.dirname(loaded.specPath) : process.cwd());
    const ovForm = tr.tour.overview?.staticFig?.form;
    const op = loaded.spec.op || (Array.isArray(ovForm?.ops) && ovForm.ops[0]) || 'sequence';
    const inVal = loaded.spec.in || (Array.isArray(ovForm?.inputs) && ovForm.inputs[0]) || 'steps';
    const use = loaded.spec.use
      || loaded.spec.question
      || tr.tour.payload?.question
      || `kept tour ${tr.tour.id}`;
    const baseTags = Array.isArray(loaded.spec.tags) ? loaded.spec.tags : [];
    const tags = [...new Set([...baseTags, ...extraTags])];
    const { destId, destPath } = nextUniqueDest(tr.tour.id);
    const normTour = {
      ...loaded.spec.tour,
      overview: normalizeTourRefForKeep(loaded.spec.tour.overview, baseDir, kit),
      stops: (loaded.spec.tour.stops || []).map((st) => ({
        ...st,
        fig: normalizeTourRefForKeep(st.fig, baseDir, kit),
      })),
    };
    const keptSpec = {
      ...loaded.spec,
      id: destId,
      tour: normTour,
      op,
      in: inVal,
      use,
      tags,
      kept: keptDate,
    };
    fs.mkdirSync(destDir, { recursive: true });
    fs.writeFileSync(destPath, JSON.stringify(keptSpec, null, 2) + '\n', 'utf8');
    console.log(`KEPT ${destId} ${destPath}`);
    return 0;
  }

  const spec = applyDefaults(loaded.spec, { cliFlags: flags, profile, kit });
  const r = resolveForCheck(spec, flags, kit);
  if (!r.ok) {
    const err = r.errors[0];
    console.log(`FAIL ${loaded.id} | ${err} | fix: ${suggestFix(err)}`);
    return 1;
  }

  const fig = r.fig;
  const form = fig.form;
  let pat = null;
  try { pat = kit.Ink.pattern(fig.spec.pattern); } catch { pat = null; }

  let recOrig = null;
  if (loaded.spec && loaded.spec.recipe) {
    recOrig = kit.recipesMeta.find((x) => x.id === loaded.spec.recipe) || null;
  }

  const fOps = Array.isArray(form.ops) ? form.ops : [];
  const pOps = pat && Array.isArray(pat.ops) ? pat.ops : [];
  const commonOp = fOps.find((o) => pOps.includes(o));
  // The picker's table knows what each form/variant is for; fall back to the form's own lists.
  const pair = loadPairs().find((e) => e.form === form.id && (e.variant === fig.variant || e.variant === '*' || !e.variant)) || null;
  const pairOp = pair && (pair.ops.find((o) => pOps.includes(o)) || pair.ops[0]);
  const op = loaded.spec.op || (recOrig && recOrig.op) || pairOp || commonOp || pOps[0] || fOps[0] || 'relate';
  const inVal = loaded.spec.in || (recOrig && recOrig.in) || (pair && pair.in.length ? pair.in : null) || (Array.isArray(form.inputs) && form.inputs[0]) || 'points';
  const use = loaded.spec.use
    || fig.spec.question
    || (recOrig && recOrig.use)
    || (form.variants && fig.variant && form.variants[fig.variant] && form.variants[fig.variant].use)
    || form.use
    || (pat && pat.use)
    || fig.spec.question
    || `kept figure ${fig.id}`;

  const baseTags = Array.isArray(fig.spec.tags) ? fig.spec.tags : [];
  const tags = [...new Set([...baseTags, ...extraTags])];
  const { destId, destPath } = nextUniqueDest(fig.id);

  const keptSpec = {
    ...fig.spec,
    id: destId,
    op,
    in: inVal,
    use,
    tags,
    kept: keptDate,
  };
  if (keptSpec.form === null) delete keptSpec.form;

  // A custom slot travels with the figure: <library>/slots/<slot id>.slot.js. The spec keeps the bare file name,
  // because the engine takes the slot id from that name; the build finds it in <library>/slots.
  if (loaded.slotPath && typeof fig.spec.slot === 'string') {
    const sid = path.basename(fig.spec.slot).replace(/(\.slot)?\.js$/, '');
    const slotName = `${sid}.slot.js`;
    const slotDest = path.join(libraryDir, 'slots', slotName);
    const src = fs.readFileSync(loaded.slotPath, 'utf8');
    if (fs.existsSync(slotDest) && path.resolve(slotDest) !== path.resolve(loaded.slotPath) && fs.readFileSync(slotDest, 'utf8') !== src) {
      console.log(`FAIL ${loaded.id} | slot: the library already has a different ${slotName} | fix: rename the slot (its file and its Ink.slot id) and keep again`);
      return 1;
    }
    fs.mkdirSync(path.dirname(slotDest), { recursive: true });
    if (path.resolve(slotDest) !== path.resolve(loaded.slotPath)) fs.writeFileSync(slotDest, src, 'utf8');
    keptSpec.slot = slotName;
  }

  fs.mkdirSync(destDir, { recursive: true });
  fs.writeFileSync(destPath, JSON.stringify(keptSpec, null, 2) + '\n', 'utf8');
  console.log(`KEPT ${destId} ${destPath}`);
  return 0;
}

export function runProfile(flags) {
  const current = loadProfile();
  const sets = Array.isArray(flags.set) ? flags.set : (flags.set ? [flags.set] : []);
  if (sets.length === 0) {
    console.log(JSON.stringify(current, null, 2));
    return 0;
  }
  const patch = {};
  for (const item of sets) {
    const eq = String(item).indexOf('=');
    if (eq <= 0) {
      console.log(`set: expected key=value, got ${JSON.stringify(item)}`);
      return 1;
    }
    const k = item.slice(0, eq).trim();
    const v = item.slice(eq + 1).trim();
    patch[k] = v;
  }
  const coerced = coerceProfilePatch(patch);
  const err = validateProfilePatch(coerced);
  if (err) {
    console.log(err);
    return 1;
  }
  const next = { ...current, ...coerced };
  saveProfile(next);
  console.log(JSON.stringify(next, null, 2));
  return 0;
}
