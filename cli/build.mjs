import cp from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { withBrowser } from '../tools/chrome.mjs';
import { runLint } from '../tools/lint.mjs';
import { checkNumbers, formatNum } from '../tools/numbers.mjs';
import { writePptx } from '../tools/pptx.mjs';
import { buildHtmlBundle, buildPageBundle } from './bundle.mjs';
import { resolveTour } from './tour.mjs';
import { muxVideoWithAudio, sidecarPath, synthesizeSpeechToFile } from './audio.mjs';
import {
  ALLOWED_FORMATS,
  ALLOWED_MODES,
  ROOT,
  applyDefaults,
  checkModeAllowed,
  computeKitHash,
  getLibraryDir,
  getStateDir,
  loadKit,
  loadProfile,
  loadSpecInput,
  pickNextVary,
  sha256,
  suggestFix,
  writeFigScript,
} from './kit.mjs';

function readJsonOr(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function readRuns(runsPath) {
  if (!fs.existsSync(runsPath)) return [];
  const lines = fs.readFileSync(runsPath, 'utf8').split(/\r?\n/).filter(Boolean);
  const out = [];
  for (const line of lines) {
    try {
      out.push(JSON.parse(line));
    } catch {
      // Ignore malformed trailing line.
    }
  }
  return out;
}

export const MAX_RUNS_LINES = 500;
const DEFAULT_RUNS_LOCK_TIMEOUT_MS = 5000;

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.max(1, ms));
}

function isSqliteBusy(err) {
  return Boolean(
    err
    && (err.errcode === 5
      || err.errcode === 6
      || /database is locked|database table is locked|SQLITE_BUSY|SQLITE_LOCKED/i.test(String(err.message || ''))),
  );
}

export function appendRuns(runsPath, entries, maxLines = MAX_RUNS_LINES, opts = {}) {
  if (!entries.length) return;
  fs.mkdirSync(path.dirname(runsPath), { recursive: true });
  const payload = entries.map((e) => JSON.stringify(e)).join('\n') + '\n';
  const lockPath = `${runsPath}.lock.sqlite`;
  const timeoutMs = opts && Number.isFinite(Number(opts.timeoutMs)) && Number(opts.timeoutMs) > 0
    ? Number(opts.timeoutMs)
    : DEFAULT_RUNS_LOCK_TIMEOUT_MS;
  const cap = Number.isFinite(Number(maxLines)) && Number(maxLines) > 0 ? Math.floor(Number(maxLines)) : 0;

  const db = new DatabaseSync(lockPath);
  let locked = false;
  try {
    const deadline = Date.now() + timeoutMs;
    while (true) {
      const remaining = Math.max(1, Math.min(Math.floor(timeoutMs), Math.floor(deadline - Date.now())));
      db.exec(`PRAGMA busy_timeout = ${remaining}`);
      try {
        db.exec('BEGIN EXCLUSIVE');
        locked = true;
        break;
      } catch (err) {
        if (!isSqliteBusy(err)) throw err;
        if (Date.now() >= deadline) {
          throw new Error(`Timed out waiting for runs.jsonl lock (${timeoutMs} ms)`);
        }
        sleepSync(5);
      }
    }

    fs.appendFileSync(runsPath, payload, 'utf8');
    if (cap > 0) {
      const lines = fs.readFileSync(runsPath, 'utf8').split(/\r?\n/).filter(Boolean);
      if (lines.length > cap) {
        const trimmed = lines.slice(-cap).join('\n') + '\n';
        const tmpPath = `${runsPath}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
        try {
          fs.writeFileSync(tmpPath, trimmed, 'utf8');
          fs.renameSync(tmpPath, runsPath);
        } finally {
          if (fs.existsSync(tmpPath)) {
            try { fs.unlinkSync(tmpPath); } catch {}
          }
        }
      }
    }
  } finally {
    if (locked) {
      try { db.exec('ROLLBACK'); } catch {}
    }
    try { db.close(); } catch {}
  }
}

// STOP rule: a failure right after a failure of the SAME spec (same file, or same recipe id), with the same kit,
// less than 30 minutes ago, is a STOP. Any OK of that spec resets it. Building the SAME content again (a second
// format of one spec) is the same try, not a new one: tries are counted by distinct content.
// A custom slot (hand-written drawing code) gets one more try: STOP on its third failure in a row.
const STOP_WINDOW_MS = 30 * 60 * 1000;
function runKey(loaded) {
  if (loaded.isRecipeRef) return `recipe:${loaded.id}`;
  return path.resolve(loaded.specPath || loaded.scenePath || loaded.arg || loaded.id);
}
function specSig(loaded) {
  return crypto.createHash('sha1').update(JSON.stringify(loaded.spec || null) + '\n' + String(loaded.slotSrc || '')).digest('hex').slice(0, 16);
}
function failsInARow(runs, key, kitHash, sig) {
  const tried = new Set();
  for (let i = runs.length - 1; i >= 0; i--) {
    const r = runs[i];
    if (!r || r.key !== key) continue;
    const age = Date.now() - Date.parse(r.when);
    if (r.ok || r.kit !== kitHash || !Number.isFinite(age) || age >= STOP_WINDOW_MS) break;
    if (r.sig !== sig) tried.add(r.sig || `old${i}`);
  }
  return tried.size;
}

function relDisplay(absPath) {
  const rel = path.relative(process.cwd(), absPath);
  return rel && !rel.startsWith('..') ? rel : absPath;
}

// No --out: inside the kit's own folder (development) write to out/, anywhere else to ./ink-out.
function defaultOutDir() {
  return path.resolve(process.cwd()) === ROOT ? path.join(ROOT, 'out') : path.join(process.cwd(), 'ink-out');
}

const EXT = { still: 'png', html: 'html', video: 'mp4', slide: 'pptx', page: 'html' };

// What --out means: {dir} (one file per figure inside it) or {file}, or {err} (one line naming --out and the fix).
// A name with an extension is a file; any other name, a trailing slash or an existing folder is a folder.
function resolveOut(outFlag, format, count) {
  if (!outFlag) return { dir: defaultOutDir() };
  const abs = path.resolve(outFlag);
  if (outFlag.endsWith('/') || outFlag.endsWith(path.sep) || (fs.existsSync(abs) && fs.statSync(abs).isDirectory())) return { dir: abs };
  const m = path.basename(outFlag).match(/\.([a-z0-9]+)$/i);
  if (!m) return { dir: abs };
  const ext = EXT[format];
  if (m[1].toLowerCase() !== ext) {
    return { err: `out: ${outFlag} is not a .${ext} file (--format ${format}) | fix: give a folder (--out figs-out/) or a .${ext} file name` };
  }
  if (count > 1 && !['slide', 'page'].includes(format)) {
    return { err: `out: ${outFlag} is one file but there are ${count} figures | fix: give a folder (--out figs-out/)` };
  }
  return { file: abs };
}

function itemOutPath(out, id, format) {
  return out.file || path.join(out.dir, `${id}.${EXT[format]}`);
}

function sharedOutPath(out, firstId, format, count) {
  if (out.file) return out.file;
  const defName = count === 1 ? `${firstId}.${EXT[format]}` : (format === 'slide' ? 'deck.pptx' : 'page.html');
  return path.join(out.dir, defName);
}

function fillAnswerPlaceholders(answer, fig) {
  if (!answer) return '';
  const numMap = new Map();
  if (fig) {
    for (const a of fig.assertions || []) {
      numMap.set(a.id, formatNum(a.value, a.dec, a.unit));
    }
    for (const set of [fig.computed, fig.computedB, fig.computedLink]) {
      if (!set || !set.nums) continue;
      for (const [k, n] of Object.entries(set.nums)) {
        const key = set.ns ? `${set.ns}.${k}` : k;
        if (!numMap.has(key)) {
          numMap.set(key, formatNum(n.value, n.dec != null ? n.dec : 2, n.unit || ''));
        }
      }
    }
  }
  return String(answer).replace(/\{num:([a-zA-Z0-9_.-]+)\}/g, (full, key) => (
    numMap.has(key) ? numMap.get(key) : full
  ));
}

function figCachePayload(fig) {
  if (!fig) return null;
  return {
    id: fig.id,
    spec: fig.spec,
    comp: fig.comp,
    target: fig.target,
    assertions: fig.assertions,
  };
}

function formatFailLine(id, msg, fix) {
  const s = String(msg || '');
  if (s.includes(' | fix: ')) {
    return `FAIL ${id} | ${s}`;
  }
  return `FAIL ${id} | ${s} | fix: ${fix || 'inspect spec and retry'}`;
}

function tourFrameTitle(tour, fr) {
  if (fr.kind === 'overview') return tour.overview.staticFig?.spec?.question || tour.payload.question || tour.id;
  if (fr.kind === 'focus') return `Stop ${fr.stopIndex + 1}: ${fr.partName}`;
  if (fr.kind === 'stop') {
    const st = tour.stops[fr.stopIndex];
    return st?.spec?.question || st?.spec?.title || fr.partName;
  }
  return tour.payload.question || `${tour.id} summary`;
}

function tourFrameNotes(tour, fr) {
  if (fr.kind === 'stop') {
    const st = tour.stops[fr.stopIndex];
    if (st?.spec?.answer != null && String(st.spec.answer).trim() !== '') {
      return fillAnswerPlaceholders(st.spec.answer, st.fig);
    }
    return st?.spec?.question || fr.partName;
  }
  if (fr.kind === 'overview') {
    const ov = tour.overview.staticFig;
    if (ov?.spec?.answer) return fillAnswerPlaceholders(ov.spec.answer, ov);
    return ov?.spec?.question || '';
  }
  if (fr.kind === 'final') return tour.payload.answer || tour.payload.question || '';
  return `Zoom into ${fr.partName}`;
}

function buildTourPageItems(tour, target) {
  return tour.frames.map((fr, idx) => {
    const sceneId = `${tour.id}-${String(idx).padStart(2, '0')}`;
    const isBuildOv = fr.kind === 'overview' && tour.intro === 'build';
    const frameComp = (fr.kind === 'stop' || isBuildOv) ? 'timed' : 'static';
    const q = tourFrameTitle(tour, fr);
    return {
      id: sceneId,
      look: tour.look,
      pal: tour.pal,
      spec: { id: sceneId, question: q, title: null },
      tourSlotSrcs: tour.slotSrcs,
      tourFrame: {
        sceneId,
        payload: tour.payload,
        frameDef: fr,
        comp: frameComp,
        target,
      },
    };
  });
}

function tourScriptPreamble(slotSrcs) {
  return slotSrcs && slotSrcs.length ? slotSrcs.map((s) => s.trimEnd()).join('\n') + '\n' : '';
}

function formatOkLine(id, format, outPath, numOk, numTotal, timing) {
  return `OK   ${id} ${format} ${relDisplay(outPath)} | hero ok | numbers ${numOk}/${numTotal} | ${timing}`;
}

async function encodeVideo({ page, dur, fps, outPath }) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const totalFrames = Math.max(1, Math.round((dur || 1) * fps));
  const ff = cp.spawn('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-vcodec', 'mjpeg', '-r', String(fps),
    '-i', 'pipe:0',
    '-c:v', 'libx264',
    '-profile:v', 'high',
    '-crf', '18',
    '-preset', 'fast',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    outPath,
  ], { stdio: ['pipe', 'ignore', 'pipe'] });

  let ffErr = '';
  ff.stderr.on('data', (d) => { ffErr += d.toString(); });
  const ffDone = new Promise((res, rej) => {
    ff.once('error', (err) => rej(err));
    ff.once('exit', (code) => (code === 0 ? res() : rej(new Error(`ffmpeg exited ${code}: ${ffErr.trim()}`))));
  });

  let ffEnded = false;
  const finishFf = async () => {
    if (ffEnded) return;
    ffEnded = true;
    try { ff.stdin.end(); } catch {}
    await ffDone.catch(() => {});
  };

  try {
    let lastProgressAt = Date.now();
    for (let f = 0; f < totalFrames; f++) {
      await page.seek(f / fps);
      const jpeg = await page.jpeg({ skipRaf: true, quality: 92, timeoutMs: 120000 });
      if (!ff.stdin.write(jpeg)) {
        await new Promise((r) => ff.stdin.once('drain', r));
      }
      const now = Date.now();
      if (now - lastProgressAt >= 10000 && f + 1 < totalFrames) {
        lastProgressAt = now;
        const pct = Math.round(((f + 1) / totalFrames) * 100);
        process.stderr.write(`render ${path.basename(outPath)}: frame ${f + 1}/${totalFrames} (${pct}%)\n`);
      }
    }
  } catch (err) {
    await finishFf();
    throw err;
  }
  ffEnded = true;
  ff.stdin.end();
  await ffDone;
}

export async function runBuild(pos, flags) {
  const format = flags.format;
  if (!pos.length || !format) {
    console.log('usage: ink build <spec.json | recipe-id>... --format still|html|slide|page|video [--target ...] [--comp ...] [--look ...] [--pal ...] [--out ...] [--mode ...]');
    return 1;
  }
  if (!ALLOWED_FORMATS.includes(format)) {
    console.log(`format: expected one of ${ALLOWED_FORMATS.join(', ')}, got ${JSON.stringify(format)}`);
    return 1;
  }

  const profile = loadProfile();
  const mode = flags.mode || profile.mode || 'standard';
  if (!ALLOWED_MODES.includes(mode)) {
    console.log(`mode: expected one of ${ALLOWED_MODES.join(', ')}, got ${JSON.stringify(mode)}`);
    return 1;
  }

  const libraryDir = getLibraryDir(profile);
  const stateDir = getStateDir();
  const cacheDir = path.join(stateDir, 'cache');
  const cachePath = path.join(stateDir, 'cache.json');
  const runsPath = path.join(stateDir, 'runs.jsonl');

  const out = resolveOut(flags.out, format, pos.length);
  if (out.err) {
    const [what, fix] = out.err.split(' | fix: ');
    console.log(`FAIL --out | ${what.replace(/^out: /, '')} | fix: ${fix}`);
    return 1;
  }

  const kit = loadKit({ libraryDir });
  const tokens = kit.Ink.tokens || JSON.parse(fs.readFileSync(path.join(ROOT, 'engine', 'tokens.json'), 'utf8'));
  const kitHash = computeKitHash();
  const cache = readJsonOr(cachePath, {});
  const runs = readRuns(runsPath);

  const target = flags.target || format;
  const comp = flags.comp || (['still', 'slide'].includes(format) ? 'static' : 'timed');
  const fps = Math.max(1, Number(flags.fps) || 24);
  const varyOutDir = out.dir || path.dirname(out.file);

  const items = [];
  const newRuns = [];
  const record = (item, ok, check) => newRuns.push({
    id: item.id, key: item.key, sig: item.sig, kit: kitHash, ok, check, ms: Date.now() - item.tStart, when: new Date().toISOString(),
  });
  const failItem = (item, check, msg, fix) => {
    Object.assign(item, { status: 'FAIL', check, msg, fix });
    record(item, false, check);
  };
  const seenIds = new Map();

  // Stage 1: Resolve + validate all inputs in node vm before starting Chrome.
  for (const arg of pos) {
    const t0 = Date.now();
    const loaded = loadSpecInput(arg, kit);
    const key = runKey(loaded);
    const slotTries = Boolean(loaded.slotSrc || (loaded.spec && loaded.spec.slot));
    const sig = specSig(loaded);
    const base = { id: loaded.id, key, sig, tStart: t0, slotTries, prevFailed: failsInARow(runs, key, kitHash, sig) >= (slotTries ? 2 : 1) };

    if (seenIds.has(loaded.id)) {
      const item = { ...base };
      items.push(item);
      failItem(item, 'id', `id: duplicate of ${seenIds.get(loaded.id)}`, 'rename the file or set "id"');
      continue;
    }
    seenIds.set(loaded.id, arg);

    if (loaded.kind === 'error') {
      const item = { ...base };
      items.push(item);
      failItem(item, 'parse', loaded.error, loaded.fix);
      continue;
    }

    let workingSpec = loaded.spec;
    if (loaded.isRecipeRef && flags.vary === undefined && loaded.recipeMeta) {
      const rec = loaded.recipeMeta;
      const vInfo = pickNextVary({
        recipe: rec.id,
        form: rec.form,
        variant: rec.variant,
        topic: rec.topic || null,
        outDir: varyOutDir,
        libraryDir,
      });
      workingSpec = { ...workingSpec, vary: vInfo.vary };
    }

    workingSpec = applyDefaults(workingSpec, { cliFlags: flags, profile, kit });

    const mc = checkModeAllowed(loaded, mode, kit);
    if (!mc.ok) {
      const item = { ...base };
      items.push(item);
      failItem(item, mc.check, mc.msg, mc.fix);
      continue;
    }

    if (loaded.kind === 'tour') {
      const tr = resolveTour(loaded, { flags, profile, kit, mode, format, target, comp });
      if (!tr.ok) {
        const item = { ...base };
        items.push(item);
        failItem(item, tr.check, tr.msg, tr.fix);
        if (tr.rawFailLine) item.rawFailLine = tr.rawFailLine;
        continue;
      }
      const tour = tr.tour;
      const look = tour.look;
      const pal = tour.pal;
      const tourComp = ['still', 'slide'].includes(format) ? 'static' : 'timed';
      const tourTarget = flags.target || format;
      const tourOut = ['still', 'slide', 'page'].includes(format)
        ? null
        : itemOutPath(out, tour.id, format);
      const cacheKey = sha256(JSON.stringify({
        tourPayload: tour.payload,
        slotSrcs: tour.slotSrcs,
        kitHash,
        format,
        look,
        pal,
        comp: tourComp,
        target: tourTarget,
        fps: format === 'video' ? fps : null,
      }));
      const cached = cache[cacheKey];
      if (format === 'still' && cached && Array.isArray(cached.cacheFiles) && cached.cacheFiles.every((f) => fs.existsSync(f))) {
        const outDir = out.dir || path.dirname(out.file || '');
        fs.mkdirSync(outDir, { recursive: true });
        cached.cacheFiles.forEach((cf, idx) => {
          fs.copyFileSync(cf, path.join(outDir, `${tour.id}-${String(idx).padStart(2, '0')}.png`));
        });
        const item = {
          ...base,
          id: tour.id,
          kind: 'tour',
          status: 'CACHED',
          tour,
          look,
          pal,
          comp: tourComp,
          target: tourTarget,
          outPath: path.join(outDir, `${tour.id}-00.png`),
          numOk: cached.numbersOk ?? tour.assertionsTotal,
          numTotal: cached.numbersTotal ?? tour.assertionsTotal,
        };
        items.push(item);
        record(item, true, 'cached');
        continue;
      }
      if (format === 'slide' && cached && Array.isArray(cached.cacheFiles) && cached.cacheFiles.every((f) => fs.existsSync(f))) {
        const entries = cached.cacheFiles.map((cf, idx) => ({
          png: fs.readFileSync(cf),
          title: tourFrameTitle(tour, tour.frames[idx]),
          notes: tourFrameNotes(tour, tour.frames[idx]),
          alt: tourFrameTitle(tour, tour.frames[idx]),
        }));
        const item = {
          ...base,
          id: tour.id,
          kind: 'tour',
          status: 'CACHED',
          tour,
          look,
          pal,
          comp: tourComp,
          target: tourTarget,
          outPath: null,
          tourSlideEntries: entries,
          numOk: cached.numbersOk ?? tour.assertionsTotal,
          numTotal: cached.numbersTotal ?? tour.assertionsTotal,
        };
        items.push(item);
        record(item, true, 'cached');
        continue;
      }
      if (format === 'page' && cached && cached.pageOk) {
        const item = {
          ...base,
          id: tour.id,
          kind: 'tour',
          status: 'CACHED',
          tour,
          look,
          pal,
          comp: tourComp,
          target: tourTarget,
          outPath: null,
          tourPageItems: buildTourPageItems(tour, tourTarget),
          numOk: cached.numbersOk ?? tour.assertionsTotal,
          numTotal: cached.numbersTotal ?? tour.assertionsTotal,
        };
        items.push(item);
        record(item, true, 'cached');
        continue;
      }
      if (['html', 'video'].includes(format) && cached && cached.cacheFile && fs.existsSync(cached.cacheFile) && tourOut) {
        fs.mkdirSync(path.dirname(tourOut), { recursive: true });
        fs.copyFileSync(cached.cacheFile, tourOut);
        const item = {
          ...base,
          id: tour.id,
          kind: 'tour',
          status: 'CACHED',
          tour,
          look,
          pal,
          comp: tourComp,
          target: tourTarget,
          outPath: tourOut,
          numOk: cached.numbersOk ?? tour.assertionsTotal,
          numTotal: cached.numbersTotal ?? tour.assertionsTotal,
        };
        items.push(item);
        record(item, true, 'cached');
        continue;
      }

      items.push({
        ...base,
        id: tour.id,
        status: 'PENDING',
        kind: 'tour',
        tour,
        spec: { id: tour.id, look, pal, question: tour.payload.question, answer: tour.payload.answer },
        look,
        pal,
        comp: tourComp,
        target: tourTarget,
        cacheKey,
        outPath: tourOut,
        outDir: out.dir || path.dirname(out.file || ''),
      });
      continue;
    }

    if (loaded.kind === 'scene') {
      const look = flags.look || profile.look || 'plate';
      const pal = flags.pal || profile.pal || 'rose';
      const cacheKey = sha256(JSON.stringify({
        sceneSrc: loaded.sceneSrc,
        kitHash,
        format,
        look,
        pal,
        comp,
        target,
        fps: format === 'video' ? fps : null,
      }));
      const cached = cache[cacheKey];
      const itemOut = ['slide', 'page'].includes(format)
        ? null
        : itemOutPath(out, loaded.id, format);

      if (cached && cached.cacheFile && fs.existsSync(cached.cacheFile)) {
        let pngBuf = null;
        if (format === 'slide') {
          pngBuf = fs.readFileSync(cached.cacheFile);
        } else if (format !== 'page' && itemOut) {
          fs.mkdirSync(path.dirname(itemOut), { recursive: true });
          fs.copyFileSync(cached.cacheFile, itemOut);
        }
        const item = {
          ...base,
          status: 'CACHED',
          fig: null,
          spec: { id: loaded.id, look, pal },
          look,
          pal,
          comp,
          target,
          sceneSrc: loaded.sceneSrc,
          outPath: itemOut,
          pngBuf,
          numOk: cached.numbersOk ?? 0,
          numTotal: cached.numbersTotal ?? 0,
        };
        items.push(item);
        record(item, true, 'cached');
        continue;
      }

      items.push({
        ...base,
        status: 'PENDING',
        kind: 'scene',
        fig: null,
        spec: { id: loaded.id, look, pal },
        look,
        pal,
        comp,
        target,
        sceneSrc: loaded.sceneSrc,
        rawSrc: loaded.sceneSrc,
        cacheKey,
        outPath: itemOut,
      });
      continue;
    }

    const r = kit.Ink.resolve(workingSpec, { comp, target });
    if (!r.ok) {
      const err = r.errors[0];
      const item = { ...base };
      items.push(item);
      failItem(item, 'validate', err, suggestFix(err));
      continue;
    }

    const fig = r.fig;
    const look = fig.ctx.look;
    const pal = fig.ctx.pal;
    const cacheKey = sha256(JSON.stringify({
      fig: figCachePayload(fig),
      slotSrc: loaded.slotSrc || null,
      kitHash,
      format,
      look,
      pal,
      comp: fig.comp,
      target: fig.target,
      fps: format === 'video' ? fps : null,
    }));

    const itemOut = ['slide', 'page'].includes(format)
      ? null
      : itemOutPath(out, fig.id, format);

    const cached = cache[cacheKey];
    if (cached && cached.cacheFile && fs.existsSync(cached.cacheFile)) {
      let pngBuf = null;
      if (format === 'slide') {
        pngBuf = fs.readFileSync(cached.cacheFile);
      } else if (format !== 'page' && itemOut) {
        fs.mkdirSync(path.dirname(itemOut), { recursive: true });
        fs.copyFileSync(cached.cacheFile, itemOut);
      }
      const item = {
        ...base,
        id: fig.id,
        status: 'CACHED',
        fig,
        spec: fig.spec,
        look,
        pal,
        comp: fig.comp,
        target: fig.target,
        slotSrc: loaded.slotSrc,
        outPath: itemOut,
        pngBuf,
        numOk: cached.numbersOk ?? fig.assertions.length,
        numTotal: cached.numbersTotal ?? fig.assertions.length,
      };
      items.push(item);
      record(item, true, 'cached');
      continue;
    }

    items.push({
      ...base,
      id: fig.id,
      status: 'PENDING',
      kind: 'fig',
      fig,
      spec: fig.spec,
      look,
      pal,
      comp: fig.comp,
      target: fig.target,
      slotSrc: loaded.slotSrc || null,
      rawSrc: loaded.slotSrc || null,
      cacheKey,
      outPath: itemOut,
    });
  }

  if (format === 'still' && out.file && items.some((it) => it.kind === 'tour')) {
    console.log(`FAIL --out | ${out.file} is one file but a tour still writes multiple frame PNGs | fix: give a folder (--out figs-out/)`);
    return 1;
  }

  // Stage 2: Start Chrome ONCE only if at least one figure needs rendering/linting.
  const pending = items.filter((it) => it.status === 'PENDING');
  if (pending.length > 0) {
    // This build's own script folder, under the state dir (never inside the kit): two agents building at once
    // (even the same figure id) never collide. fig.html gets it as an absolute file:// URL (dir=).
    const runDir = path.join(stateDir, 'run', `r${process.pid}${Date.now().toString(36)}`);
    const runUrl = pathToFileURL(runDir + path.sep).href;
    for (const item of pending) {
      if (item.kind === 'tour') continue;
      if (item.kind === 'scene') {
        const figJs = path.join(runDir, `${item.id}.fig.js`);
        fs.mkdirSync(path.dirname(figJs), { recursive: true });
        fs.writeFileSync(figJs, item.sceneSrc, 'utf8');
      } else {
        writeFigScript(item.fig, { slotSrc: item.slotSrc, sourceLabel: 'ink build', dir: runDir });
      }
    }

    let tourChkSeq = 0;
    const lintFigInChrome = async (browser, fig, { slotSrc, look, pal, comp: fComp, target: fTarget }) => {
      const chkDir = path.join(runDir, `chk-${++tourChkSeq}`);
      const chkUrl = pathToFileURL(chkDir + path.sep).href;
      writeFigScript({ ...fig, spec: { ...fig.spec, look, pal } }, { slotSrc, sourceLabel: 'ink build', dir: chkDir });
      const pageUrl = pathToFileURL(path.join(ROOT, 'fig.html'));
      pageUrl.searchParams.set('scene', fig.id);
      pageUrl.searchParams.set('dir', chkUrl);
      pageUrl.searchParams.set('look', look);
      pageUrl.searchParams.set('pal', pal);
      pageUrl.searchParams.set('comp', fComp);
      pageUrl.searchParams.set('target', fTarget);
      pageUrl.searchParams.set('ui', '0');
      pageUrl.searchParams.set('t', '0');
      const page = await browser.page(pageUrl.toString());
      try {
        const lint = await runLint(page, { comp: fComp, target: fTarget, rawSrc: slotSrc || null });
        const dur = Number(await page.eval('(window.__ink && window.__ink.dur) || 0')) || 0;
        const finalT = fComp === 'static' ? 0 : dur;
        await page.seek(finalT);
        const finalProbe = await page.probe(finalT);
        const numRes = checkNumbers(finalProbe, fig.assertions || []);
        return { lint, numRes };
      } finally {
        await page.close();
      }
    };

    try {
    await withBrowser(async (browser) => {
      for (const item of pending) {
        if (item.kind === 'tour') {
          const tRender0 = Date.now();
          const tour = item.tour;
          const ov = tour.overview;
          const ovCheck = await lintFigInChrome(browser, ov.fig, {
            slotSrc: ov.slotSrc, look: tour.look, pal: tour.pal, comp: ov.lintComp, target: item.target,
          });
          if (!ovCheck.lint.pass) {
            const first = ovCheck.lint.fails[0];
            if (process.env.INK_ALL_FAILS) for (const f of ovCheck.lint.fails) console.error(`  also ${item.id}:${ov.id} | ${f.msg}`);
            failItem(item, first.check, first.msg, first.fix);
            continue;
          }
          if (!ovCheck.numRes.pass) {
            failItem(item, 'numbers', ovCheck.numRes.fails[0], 'draw every shown number with S.val(id, ...)');
            continue;
          }
          let okNums = ovCheck.numRes.ok;
          let totalNums = ovCheck.numRes.total;

          let stopFailed = false;
          for (const st of tour.stops) {
            const stCheck = await lintFigInChrome(browser, st.fig, {
              slotSrc: st.slotSrc, look: tour.look, pal: tour.pal, comp: st.fig.comp, target: st.fig.target,
            });
            if (!stCheck.lint.pass || !stCheck.numRes.pass) {
              if (!stCheck.lint.pass && process.env.INK_ALL_FAILS) {
                for (const f of stCheck.lint.fails) console.error(`  also ${st.partName}:${st.fig.id} | ${f.msg}`);
              }
              const check = !stCheck.lint.pass ? stCheck.lint.fails[0].check : 'numbers';
              const msg = !stCheck.lint.pass ? stCheck.lint.fails[0].msg : stCheck.numRes.fails[0];
              const fix = !stCheck.lint.pass ? stCheck.lint.fails[0].fix : 'draw every shown number with S.val(id, ...)';
              failItem(item, check, msg, fix);
              item.rawFailLine = `${st.partName}: FAIL ${st.fig.id} | ${msg} | fix: ${fix}`;
              stopFailed = true;
              break;
            }
            okNums += stCheck.numRes.ok;
            totalNums += stCheck.numRes.total;
          }
          if (stopFailed) continue;

          fs.mkdirSync(cacheDir, { recursive: true });
          const pre = tourScriptPreamble(tour.slotSrcs);
          if (format === 'html') {
            const html = buildHtmlBundle({
              id: item.id,
              look: tour.look,
              pal: tour.pal,
              tourPayload: tour.payload,
              tourSlotSrcs: tour.slotSrcs,
              kitFiles: kit.kitFiles,
            });
            const cacheFile = path.join(cacheDir, `${item.cacheKey}.html`);
            fs.writeFileSync(cacheFile, html, 'utf8');
            fs.mkdirSync(path.dirname(item.outPath), { recursive: true });
            fs.writeFileSync(item.outPath, html, 'utf8');
            cache[item.cacheKey] = {
              id: item.id, format, look: tour.look, pal: tour.pal, comp: item.comp, target: item.target,
              numbersOk: okNums, numbersTotal: totalNums, cacheFile, when: new Date().toISOString(),
            };
          } else if (format === 'video') {
            const figJs = path.join(runDir, `${item.id}.fig.js`);
            fs.mkdirSync(path.dirname(figJs), { recursive: true });
            fs.writeFileSync(figJs, `${pre}Ink.tour(${JSON.stringify(tour.payload)});\n`, 'utf8');
            const pageUrl = pathToFileURL(path.join(ROOT, 'fig.html'));
            pageUrl.searchParams.set('scene', item.id);
            pageUrl.searchParams.set('dir', runUrl);
            pageUrl.searchParams.set('look', tour.look);
            pageUrl.searchParams.set('pal', tour.pal);
            pageUrl.searchParams.set('comp', 'timed');
            pageUrl.searchParams.set('target', 'video');
            pageUrl.searchParams.set('ui', '0');
            pageUrl.searchParams.set('t', '0');
            const page = await browser.page(pageUrl.toString());
            try {
              const cacheFile = path.join(cacheDir, `${item.cacheKey}.mp4`);
              await encodeVideo({ page, dur: tour.timeline.dur, fps, outPath: item.outPath });
              fs.copyFileSync(item.outPath, cacheFile);
              cache[item.cacheKey] = {
                id: item.id, format, look: tour.look, pal: tour.pal, comp: 'timed', target: 'video',
                numbersOk: okNums, numbersTotal: totalNums, cacheFile, when: new Date().toISOString(),
              };
            } finally {
              await page.close();
            }
          } else if (format === 'still' || format === 'slide') {
            const cacheFiles = [];
            const entries = [];
            if (format === 'still') fs.mkdirSync(item.outDir, { recursive: true });
            for (let idx = 0; idx < tour.frames.length; idx++) {
              const fr = tour.frames[idx];
              const frameId = `${item.id}-f${String(idx).padStart(2, '0')}`;
              const frameJs = path.join(runDir, `${frameId}.fig.js`);
              fs.mkdirSync(path.dirname(frameJs), { recursive: true });
              fs.writeFileSync(
                frameJs,
                `${pre}Ink.tourFrameScene(${JSON.stringify(frameId)}, ${JSON.stringify(tour.payload)}, ${JSON.stringify(fr)}, ${JSON.stringify({ comp: 'static', target: item.target })});\n`,
                'utf8',
              );
              const pageUrl = pathToFileURL(path.join(ROOT, 'fig.html'));
              pageUrl.searchParams.set('scene', frameId);
              pageUrl.searchParams.set('dir', runUrl);
              pageUrl.searchParams.set('look', tour.look);
              pageUrl.searchParams.set('pal', tour.pal);
              pageUrl.searchParams.set('comp', 'static');
              pageUrl.searchParams.set('target', item.target);
              pageUrl.searchParams.set('ui', '0');
              pageUrl.searchParams.set('t', '0');
              const page = await browser.page(pageUrl.toString());
              try {
                await page.seek(0);
                const pngBuf = await page.png();
                const cf = path.join(cacheDir, `${item.cacheKey}-${String(idx).padStart(2, '0')}.png`);
                fs.writeFileSync(cf, pngBuf);
                cacheFiles.push(cf);
                if (format === 'still') {
                  fs.writeFileSync(path.join(item.outDir, `${item.id}-${String(idx).padStart(2, '0')}.png`), pngBuf);
                } else {
                  entries.push({
                    png: pngBuf,
                    title: tourFrameTitle(tour, fr),
                    notes: tourFrameNotes(tour, fr),
                    alt: tourFrameTitle(tour, fr),
                  });
                }
              } finally {
                await page.close();
              }
            }
            if (format === 'still') item.outPath = path.join(item.outDir, `${item.id}-00.png`);
            else item.tourSlideEntries = entries;
            cache[item.cacheKey] = {
              id: item.id, format, look: tour.look, pal: tour.pal, comp: 'static', target: item.target,
              numbersOk: okNums, numbersTotal: totalNums, cacheFiles, when: new Date().toISOString(),
            };
          } else if (format === 'page') {
            item.tourPageItems = buildTourPageItems(tour, item.target);
            const cacheFile = path.join(cacheDir, `${item.cacheKey}.page.json`);
            fs.writeFileSync(cacheFile, JSON.stringify({ id: item.id, ok: true }), 'utf8');
            cache[item.cacheKey] = {
              id: item.id, format, look: tour.look, pal: tour.pal, comp: item.comp, target: item.target,
              numbersOk: okNums, numbersTotal: totalNums, pageOk: true, cacheFile, when: new Date().toISOString(),
            };
          }

          item.status = 'OK';
          item.ms = Date.now() - tRender0;
          item.numOk = okNums;
          item.numTotal = totalNums;
          record(item, true, 'ok');
          continue;
        }

        const tRender0 = Date.now();
        const pageUrl = pathToFileURL(path.join(ROOT, 'fig.html'));
        pageUrl.searchParams.set('scene', item.id);
        pageUrl.searchParams.set('dir', runUrl);
        pageUrl.searchParams.set('look', item.look);
        pageUrl.searchParams.set('pal', item.pal);
        pageUrl.searchParams.set('comp', item.comp);
        pageUrl.searchParams.set('target', item.target);
        pageUrl.searchParams.set('ui', '0');
        pageUrl.searchParams.set('t', '0');

        const page = await browser.page(pageUrl.toString());
        try {
          const lint = await runLint(page, {
            comp: item.comp,
            target: item.target,
            rawSrc: item.rawSrc,
          });
          const dur = Number(await page.eval('(window.__ink && window.__ink.dur) || 0')) || 0;
          const finalT = item.comp === 'static' ? 0 : dur;
          await page.seek(finalT);
          const finalProbe = await page.probe(finalT);
          const assertions = item.fig ? item.fig.assertions : [];
          const numRes = checkNumbers(finalProbe, assertions);

          if (!lint.pass) {
            const first = lint.fails[0];
            if (process.env.INK_ALL_FAILS) for (const f of lint.fails) console.error(`  also ${item.id} | ${f.msg}`);   // kit developers: every failure, not only the first
            failItem(item, first.check, first.msg, first.fix);
            continue;
          }
          if (!numRes.pass) {
            failItem(item, 'numbers', numRes.fails[0], 'draw every shown number with S.val(id, ...)');
            continue;
          }

          fs.mkdirSync(cacheDir, { recursive: true });
          let cacheFile;
          if (format === 'still' || format === 'slide') {
            await page.seek(finalT);
            const pngBuf = await page.png();
            cacheFile = path.join(cacheDir, `${item.cacheKey}.png`);
            fs.writeFileSync(cacheFile, pngBuf);
            item.pngBuf = pngBuf;
            if (format === 'still') {
              fs.mkdirSync(path.dirname(item.outPath), { recursive: true });
              fs.writeFileSync(item.outPath, pngBuf);
            }
          } else if (format === 'html') {
            const html = buildHtmlBundle({
              id: item.id,
              look: item.look,
              pal: item.pal,
              fig: item.fig,
              slotSrc: item.slotSrc,
              sceneSrc: item.sceneSrc,
              kitFiles: kit.kitFiles,
            });
            cacheFile = path.join(cacheDir, `${item.cacheKey}.html`);
            fs.writeFileSync(cacheFile, html, 'utf8');
            fs.mkdirSync(path.dirname(item.outPath), { recursive: true });
            fs.writeFileSync(item.outPath, html, 'utf8');
          } else if (format === 'page') {
            cacheFile = path.join(cacheDir, `${item.cacheKey}.page.json`);
            fs.writeFileSync(cacheFile, JSON.stringify({ id: item.id, ok: true }), 'utf8');
          } else if (format === 'video') {
            cacheFile = path.join(cacheDir, `${item.cacheKey}.mp4`);
            await encodeVideo({ page, dur, fps, outPath: item.outPath });
            fs.copyFileSync(item.outPath, cacheFile);
          }

          const ms = Date.now() - tRender0;
          item.status = 'OK';
          item.ms = ms;
          item.numOk = numRes.ok;
          item.numTotal = numRes.total;
          cache[item.cacheKey] = {
            id: item.id,
            format,
            look: item.look,
            pal: item.pal,
            comp: item.comp,
            target: item.target,
            numbersOk: numRes.ok,
            numbersTotal: numRes.total,
            cacheFile,
            when: new Date().toISOString(),
          };
          record(item, true, 'ok');
        } finally {
          await page.close();
        }
      }
    }, format === 'video' ? { cdpTimeoutMs: 120000 } : {});
    } finally {
      fs.rmSync(runDir, { recursive: true, force: true });   // only this build's own generated scripts
    }
  }

  // Stage 3: Assemble multi-figure outputs (slide / page), persist cache & runs.
  const okItems = items.filter((it) => it.status === 'OK' || it.status === 'CACHED');
  let sharedOut = null;
  if (okItems.length > 0 && format === 'slide') {
    sharedOut = sharedOutPath(out, okItems[0].id, 'slide', items.length);
    const firstPal = okItems[0].pal || 'rose';
    const paper = (tokens.palettes && tokens.palettes[firstPal] && tokens.palettes[firstPal].paper) || '#F4ECDD';
    const slides = [];
    for (const it of okItems) {
      if (it.kind === 'tour') {
        slides.push(...(it.tourSlideEntries || []));
      } else {
        slides.push({
          png: it.pngBuf,
          title: it.spec?.question || it.spec?.title || it.id,
          notes: (it.spec?.answer != null && String(it.spec.answer).trim() !== '')
            ? fillAnswerPlaceholders(it.spec.answer, it.fig)
            : (it.spec?.question || ''),
          alt: it.spec?.question || it.spec?.title || it.id,
        });
      }
    }
    writePptx({ slides, outPath: sharedOut, paper });
    for (const it of okItems) it.outPath = sharedOut;
  } else if (okItems.length > 0 && format === 'page') {
    sharedOut = sharedOutPath(out, okItems[0].id, 'page', items.length);
    const pageItems = [];
    for (const it of okItems) {
      if (it.kind === 'tour') pageItems.push(...(it.tourPageItems || []));
      else pageItems.push(it);
    }
    const html = buildPageBundle({
      items: pageItems,
      look: okItems[0].look,
      pal: okItems[0].pal,
      tokens,
      kitFiles: kit.kitFiles,
    });
    fs.mkdirSync(path.dirname(sharedOut), { recursive: true });
    fs.writeFileSync(sharedOut, html, 'utf8');
    for (const it of okItems) it.outPath = sharedOut;
  } else if (okItems.length > 0 && format === 'video' && (flags.audio || flags.narration)) {
    const tmpAudioDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ink-build-audio-'));
    try {
      for (const it of okItems) {
        if (!it.outPath || !fs.existsSync(it.outPath)) continue;
        const rawAns = it.spec?.answer != null && String(it.spec.answer).trim() !== ''
          ? fillAnswerPlaceholders(it.spec.answer, it.fig)
          : '';
        const text = String(flags.narration || it.spec?.narration || rawAns || it.spec?.question || it.spec?.title || it.id).trim();
        if (!text) continue;
        const wavPath = path.join(tmpAudioDir, `${it.id}.wav`);
        const synth = await synthesizeSpeechToFile({
          text,
          pronounce: it.spec?.pronounce || {},
          engine: flags.engine || profile.audioEngine || 'auto',
          voice: flags.voice || profile.audioVoice || 'tutor',
          rate: Number(flags.rate || profile.audioRate || 1.0) || 1.0,
          sfx: flags.sfx,
          offline: Boolean(flags.offline),
          format: 'wav',
          normalize: true,
          outPath: wavPath,
          captions: Boolean(flags.captions),
          captionOutPath: sidecarPath(it.outPath, '.vtt'),
          profile,
        });
        if (synth.fallbackWarn) console.log(`WARN audio | ${synth.fallbackWarn}`);
        muxVideoWithAudio({ videoPath: it.outPath, audioPath: wavPath, outPath: it.outPath, fit: 'pad' });
      }
    } finally {
      fs.rmSync(tmpAudioDir, { recursive: true, force: true });
    }
  }

  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(cachePath, JSON.stringify(cache, null, 2) + '\n', 'utf8');
  appendRuns(runsPath, newRuns);

  let hasFail = false;
  let hasStop = false;
  for (const it of items) {
    if (it.status === 'FAIL' && it.prevFailed) {
      hasStop = true;
      const what = String(it.msg || '').split(' | fix: ')[0];
      console.log(`STOP ${it.id} | failed ${it.slotTries ? '3 times' : 'twice'}: ${what} | hand back: give this line to the user; do not try a third way`);
    } else if (it.status === 'FAIL') {
      hasFail = true;
      console.log(it.rawFailLine || formatFailLine(it.id, it.msg, it.fix));
    } else if (it.status === 'CACHED') {
      console.log(formatOkLine(it.id, format, it.outPath, it.numOk, it.numTotal, 'cached'));
    } else {
      const secs = `${(it.ms / 1000).toFixed(1)} s`;
      console.log(formatOkLine(it.id, format, it.outPath, it.numOk, it.numTotal, secs));
    }
  }

  if (hasStop) return 3;
  if (hasFail) return 1;
  return 0;
}
