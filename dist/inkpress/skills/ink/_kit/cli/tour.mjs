import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT,
  applyDefaults,
  checkModeAllowed,
  loadSpecInput,
  suggestFix,
} from './kit.mjs';

function resolveTourChildArg(ref, baseDir, kit) {
  const s = String(ref || '').trim();
  if (!s) return s;
  if (path.isAbsolute(s)) return s;
  if (s.endsWith('.json') || s.includes('/') || s.includes('\\') || s.startsWith('.')) {
    const cands = [
      path.resolve(process.cwd(), s),
      ...(baseDir ? [path.resolve(baseDir, s)] : []),
      path.resolve(ROOT, s),
    ];
    return cands.find((p) => fs.existsSync(p) && fs.statSync(p).isFile()) || cands[0];
  }
  const hasRec = kit && Array.isArray(kit.recipesMeta) && kit.recipesMeta.some((r) => r.id === s);
  if (!hasRec && baseDir) {
    const relJson = path.resolve(baseDir, `${s}.json`);
    if (fs.existsSync(relJson) && fs.statSync(relJson).isFile()) return relJson;
  }
  return s;
}

function matchPartIndex(at, parts) {
  if (typeof at === 'number') {
    if (!Number.isInteger(at)) return -1;
    const idx = at - 1;
    return idx >= 0 && idx < parts.length ? idx : -1;
  }
  if (typeof at === 'string') {
    const trimmed = at.trim();
    if (!trimmed) return -1;
    const exact = parts.findIndex((p) => p.name === trimmed);
    if (exact >= 0) return exact;
    const lower = trimmed.toLowerCase();
    const ci = parts.findIndex((p) => String(p.name).toLowerCase() === lower);
    if (ci >= 0) return ci;
    if (/^\d+$/.test(trimmed)) {
      const idx = Number(trimmed) - 1;
      return idx >= 0 && idx < parts.length ? idx : -1;
    }
  }
  return -1;
}

export function resolveTour(loaded, { flags = {}, profile = {}, kit, mode = 'standard', format = 'html', target = null, comp = null, checkDuration = false } = {}) {
  const id = loaded.id;
  const spec = loaded.spec;
  const tour = spec && spec.tour;
  const baseDir = loaded.specDir || process.cwd();
  const fail = (check, msg, fix, rawFailLine = null) => ({ ok: false, check, msg, fix, rawFailLine });

  if (!tour || typeof tour !== 'object' || Array.isArray(tour)) {
    return fail('tour', 'tour: expected { overview, intro?, stops }', 'set "tour" to an object with "overview" and "stops"');
  }
  if (spec.form || spec.pattern || spec.slot) {
    return fail('tour', 'tour: tour specs cannot also set form, pattern, or slot', 'remove form/pattern/slot from the tour spec');
  }
  if (!tour.overview || typeof tour.overview !== 'string') {
    return fail('tour', 'tour.overview: required string (spec path or recipe id)', 'set "overview" to a blocks or flow figure');
  }
  const intro = tour.intro != null ? tour.intro : 'still';
  if (!['still', 'build'].includes(intro)) {
    return fail('tour', `tour.intro: expected "still" or "build", got ${JSON.stringify(intro)}`, 'set "intro" to "still" or "build"');
  }
  if (!Array.isArray(tour.stops) || tour.stops.length === 0) {
    return fail('tour', 'tour.stops: expected at least 1 stop', 'add 1 to 4 stops [{ at, fig }]');
  }
  if (tour.stops.length > 4) {
    return fail('tour', `tour.stops: got ${tour.stops.length} stops`, '4 stops at most; make a second tour for the rest');
  }

  // 1. Load overview figure.
  const ovArg = resolveTourChildArg(tour.overview, baseDir, kit);
  const ovLoaded = loadSpecInput(ovArg, kit);
  if (ovLoaded.kind === 'error') {
    return fail('tour', `tour.overview: ${ovLoaded.error}`, ovLoaded.fix);
  }
  if (ovLoaded.kind === 'tour') {
    return fail('tour', `tour.overview (${tour.overview}) cannot itself be a tour`, 'point "overview" at an ordinary blocks or flow figure');
  }
  if (ovLoaded.kind === 'scene') {
    return fail('tour', `tour.overview (${tour.overview}) is a bare scene (no named parts)`, 'use a blocks or flow figure for "overview"');
  }
  const ovMc = checkModeAllowed(ovLoaded, mode, kit);
  if (!ovMc.ok) {
    return fail(ovMc.check, `tour.overview: ${ovMc.msg}`, ovMc.fix);
  }

  // Inherit look/pal/motion from overview (with CLI overrides winning), then force on every stop.
  let ovSpec = applyDefaults(ovLoaded.spec, { cliFlags: flags, profile, kit });
  const ovHasLook = ovLoaded.spec.look != null || (ovLoaded.recipeMeta && ovLoaded.recipeMeta.look != null);
  const ovHasPal = ovLoaded.spec.pal != null || (ovLoaded.recipeMeta && ovLoaded.recipeMeta.pal != null);
  const ovHasMotion = ovLoaded.spec.motion != null || (ovLoaded.recipeMeta && ovLoaded.recipeMeta.motion != null);
  if (flags.look == null && !ovHasLook && spec.look != null) ovSpec.look = spec.look;
  if (flags.pal == null && !ovHasPal && spec.pal != null) ovSpec.pal = spec.pal;
  if (flags.motion == null && !ovHasMotion && spec.motion != null) ovSpec.motion = spec.motion;

  const tourLook = ovSpec.look;
  const tourPal = ovSpec.pal;
  const tourMotion = ovSpec.motion;

  const ovLintComp = ['still', 'slide'].includes(format) ? 'static' : (intro === 'build' ? 'timed' : 'static');
  const ovLintTarget = target || format || 'html';
  const ovCheckSpec = { ...ovSpec, ...(intro === 'build' && ovLintComp === 'timed' ? { pattern: 'build-up' } : {}) };
  const ovRes = kit.Ink.resolve(ovCheckSpec, { comp: ovLintComp, target: ovLintTarget });
  if (!ovRes.ok) {
    const err = ovRes.errors[0];
    return fail('tour', `tour.overview (${ovLoaded.id}): ${err}`, suggestFix(err));
  }
  const ovStaticRes = ovLintComp === 'static'
    ? ovRes
    : kit.Ink.resolve(ovSpec, { comp: 'static', target: ovLintTarget });
  if (!ovStaticRes.ok) {
    const err = ovStaticRes.errors[0];
    return fail('tour', `tour.overview (${ovLoaded.id}): ${err}`, suggestFix(err));
  }
  const ovFigStatic = ovStaticRes.fig;
  if (!['blocks', 'flow'].includes(ovFigStatic.form.id)) {
    return fail('tour', `tour: overview "${ovLoaded.id}" uses form "${ovFigStatic.form.id}" (tours support blocks or flow)`, 'use a blocks or flow figure as the overview');
  }

  const ovLayout = ovFigStatic.computed.readout ? 'hero+read' : (ovFigStatic.form.stage === 'wide' ? 'wide' : 'solo');
  const ovHeroBox = kit.Ink.slots(ovLayout, ovFigStatic.ctx).hero;
  const parts = kit.Ink.partBoxes(ovFigStatic, ovHeroBox);
  const partNamesStr = parts.map((p) => p.name).join(', ');

  let introTimedDur = 0;
  if (intro === 'build') {
    const ovTimedRes = kit.Ink.resolve({ ...ovSpec, pattern: 'build-up' }, { comp: 'timed', target: 'video' });
    if (!ovTimedRes.ok) {
      return fail('tour', `tour.overview (${ovLoaded.id}): ${ovTimedRes.errors[0]}`, suggestFix(ovTimedRes.errors[0]));
    }
    introTimedDur = kit.Ink.pattern('build-up').build(ovTimedRes.fig).dur;
  }

  // 2. Resolve & validate every stop.
  const stopStaticComp = comp || (['still', 'slide'].includes(format) ? 'static' : 'timed');
  const stopTarget = target || format || 'html';
  const resolvedStops = [];
  const slotSrcSet = new Set();
  if (ovLoaded.slotSrc) slotSrcSet.add(ovLoaded.slotSrc);

  for (let k = 0; k < tour.stops.length; k++) {
    const rawStop = tour.stops[k];
    if (!rawStop || typeof rawStop !== 'object' || Array.isArray(rawStop)) {
      return fail('tour', `tour.stops[${k}]: expected { at, fig }`, 'give { "at": "<part>", "fig": "<spec|recipe>" }');
    }
    if (rawStop.at === undefined || rawStop.at === null || rawStop.at === '') {
      return fail('tour', `tour.stops[${k}].at: required (parts: ${partNamesStr})`, 'set "at" to one of the overview parts');
    }
    const partIndex = matchPartIndex(rawStop.at, parts);
    if (partIndex < 0) {
      const ovLabel = ovLoaded.isRecipeRef ? ovLoaded.id : path.basename(String(tour.overview));
      return fail('tour', `tour: no part named ${JSON.stringify(String(rawStop.at))} in ${ovLabel} (parts: ${partNamesStr})`, 'use one of those');
    }
    const part = parts[partIndex];
    if (!rawStop.fig || typeof rawStop.fig !== 'string') {
      return fail('tour', `tour.stops[${k}].fig: required string`, 'set "fig" to a figure file or recipe id');
    }

    const stopArg = resolveTourChildArg(rawStop.fig, baseDir, kit);
    const stopLoaded = loadSpecInput(stopArg, kit);
    if (stopLoaded.kind === 'error') {
      const line = `${part.name}: FAIL ${stopLoaded.id} | ${stopLoaded.error} | fix: ${stopLoaded.fix}`;
      return fail('tour', stopLoaded.error, stopLoaded.fix, line);
    }
    if (stopLoaded.kind === 'tour') {
      return fail('tour', `tour: stop "${part.name}" (${rawStop.fig}) is itself a tour (nested tours are not allowed in this round)`, 'use an ordinary figure for each stop');
    }
    if (stopLoaded.kind === 'scene') {
      return fail('tour', `tour: stop "${part.name}" (${rawStop.fig}) is a bare scene`, 'use a figure spec or recipe for each stop');
    }
    const stMc = checkModeAllowed(stopLoaded, mode, kit);
    if (!stMc.ok) {
      const line = `${part.name}: FAIL ${stopLoaded.id} | ${stMc.msg} | fix: ${stMc.fix}`;
      return fail(stMc.check, stMc.msg, stMc.fix, line);
    }
    if (stopLoaded.slotSrc) slotSrcSet.add(stopLoaded.slotSrc);

    const stopSpec = {
      ...applyDefaults(stopLoaded.spec, { cliFlags: flags, profile, kit }),
      look: tourLook,
      pal: tourPal,
    };
    const buildRes = kit.Ink.resolve(stopSpec, { comp: stopStaticComp, target: stopTarget });
    if (!buildRes.ok) {
      const err = buildRes.errors[0];
      const fix = suggestFix(err);
      const line = `${part.name}: FAIL ${stopLoaded.id} | ${err} | fix: ${fix}`;
      return fail('validate', err, fix, line);
    }
    const timedRes = stopStaticComp === 'timed'
      ? buildRes
      : kit.Ink.resolve(stopSpec, { comp: 'timed', target: 'video' });
    let timedDur = 1;
    if (timedRes.ok) {
      timedDur = kit.Ink.pattern(timedRes.fig.spec.pattern).build(timedRes.fig).dur;
    } else if (format === 'video' || checkDuration) {
      const err = timedRes.errors[0];
      const fix = suggestFix(err);
      const line = `${part.name}: FAIL ${stopLoaded.id} | ${err} | fix: ${fix}`;
      return fail('validate', err, fix, line);
    }

    resolvedStops.push({
      at: rawStop.at,
      partIndex,
      partName: part.name,
      figRef: rawStop.fig,
      fig: buildRes.fig,
      spec: buildRes.fig.spec,
      slotSrc: stopLoaded.slotSrc || null,
      timedDur,
    });
  }

  const timeline = kit.Ink.tourTimeline({
    introDur: introTimedDur,
    stops: resolvedStops.map((s) => ({ dur: s.timedDur })),
  });
  const maxDur = kit.Ink.TOUR_TIMING.maxVideoDur;
  if ((format === 'video' || checkDuration) && timeline.dur > maxDur) {
    return fail(
      'tour',
      `tour: video length is ${timeline.dur.toFixed(1)} s (limit ${maxDur} s)`,
      'use fewer stops (or shorter stop figures) so the video stays at or under 90 s',
    );
  }

  const payload = {
    id,
    title: spec.title || null,
    question: spec.question || ovFigStatic.spec.question || null,
    answer: spec.answer || ovFigStatic.spec.answer || null,
    intro,
    look: tourLook,
    pal: tourPal,
    motion: tourMotion,
    target: stopTarget,
    overview: ovFigStatic.spec,
    stops: resolvedStops.map((s) => ({
      at: s.at,
      partIndex: s.partIndex,
      partName: s.partName,
      spec: s.fig.spec,
    })),
  };

  const frames = kit.Ink.tourFrames(payload);
  const assertionsTotal = ovRes.fig.assertions.length + resolvedStops.reduce((s, st) => s + st.fig.assertions.length, 0);

  return {
    ok: true,
    tour: {
      id,
      look: tourLook,
      pal: tourPal,
      motion: tourMotion,
      intro,
      overview: {
        id: ovLoaded.id,
        fig: ovRes.fig,
        staticFig: ovFigStatic,
        spec: ovSpec,
        slotSrc: ovLoaded.slotSrc || null,
        lintComp: ovLintComp,
      },
      stops: resolvedStops,
      slotSrcs: [...slotSrcSet],
      parts,
      timeline,
      frames,
      payload,
      assertionsTotal,
    },
  };
}
