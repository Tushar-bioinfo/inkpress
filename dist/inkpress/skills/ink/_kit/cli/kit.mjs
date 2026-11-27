import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const ALLOWED_OPS = Object.freeze([
  'compare', 'relate', 'distribute', 'sequence', 'hierarchy',
  'part-whole', 'transform', 'calc', 'lookup',
]);

export const ALLOWED_INS = Object.freeze([
  'points', 'series', 'groups', 'tree', 'steps',
  'table', 'matrix', 'vectors', 'expr', 'parts',
]);

export const ALLOWED_FORMATS = Object.freeze(['still', 'html', 'slide', 'page', 'video']);
export const ALLOWED_MODES = Object.freeze(['eco', 'standard', 'premium']);
export const ALLOWED_LOOKS = Object.freeze(['plate', 'poster']);
export const ALLOWED_PALS = Object.freeze(['rose', 'night']);
export const ALLOWED_MOTIONS = Object.freeze(['calm', 'step', 'teach']);
export const ALLOWED_VOICE_DEPTHS = Object.freeze(['short', 'full', 'L3+']);
export const ALLOWED_AUDIO_PRESETS = Object.freeze(['calm-tutor', 'standard-clip']);

export const DEFAULT_LIBRARY = path.join(os.homedir(), '.inkpress', 'library');
export const DEFAULT_PROFILE = Object.freeze({
  mode: 'standard',
  look: 'plate',
  pal: 'rose',
  darkPal: 'night',
  motion: 'calm',
  voiceDepth: 'L3+',
  audioPreset: 'calm-tutor',
  audioRate: 0.87,
  wpmTarget: 135,
  inlinePauses: true,
  mathFont: '1B+C1-0',
});

export function getProfilePath() {
  return process.env.INKPRESS_PROFILE || path.join(os.homedir(), '.inkpress', 'profile.json');
}

// Cache, run log and per-build figure scripts. Never inside the kit: the installed kit is shared and may be
// read-only or synced. $INKPRESS_STATE_DIR wins; else ~/.inkpress/state; else a folder in the temp dir.
let stateDirMemo = null;
export function getStateDir() {
  if (process.env.INKPRESS_STATE_DIR) return path.resolve(process.env.INKPRESS_STATE_DIR);
  if (stateDirMemo) return stateDirMemo;
  const home = path.join(os.homedir(), '.inkpress', 'state');
  try {
    fs.mkdirSync(home, { recursive: true });
    fs.accessSync(home, fs.constants.W_OK);
    stateDirMemo = home;
  } catch {
    stateDirMemo = path.join(os.tmpdir(), 'inkpress-state');
  }
  return stateDirMemo;
}

export function coerceProfilePatch(patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return {};
  const out = {};
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'audioRate' || k === 'wpmTarget') {
      if (typeof v === 'string') {
        const trimmed = v.trim();
        if (trimmed !== '' && Number.isFinite(Number(trimmed))) {
          out[k] = Number(trimmed);
          continue;
        }
      }
      out[k] = v;
      continue;
    }
    if (k === 'inlinePauses') {
      if (typeof v === 'string') {
        const lower = v.trim().toLowerCase();
        if (lower === 'true') { out[k] = true; continue; }
        if (lower === 'false') { out[k] = false; continue; }
      }
      out[k] = v;
      continue;
    }
    if (typeof v === 'string') {
      out[k] = v.trim();
      continue;
    }
    out[k] = v;
  }
  return out;
}

export function loadProfile() {
  const p = getProfilePath();
  if (!fs.existsSync(p)) return { ...DEFAULT_PROFILE };
  try {
    const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...DEFAULT_PROFILE };
    return { ...DEFAULT_PROFILE, ...coerceProfilePatch(raw) };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export const ALLOWED_AUDIO_ENGINES = Object.freeze(['auto', 'kokoro', 'edge', 'piper', 'say', 'gemini', 'openai', 'elevenlabs', 'espeak']);
export const ALLOWED_AUDIO_SFX = Object.freeze(['off', 'subtle']);

export function validateProfilePatch(patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return 'profile: expected a JSON object';
  }
  const checks = {
    mode: ALLOWED_MODES,
    look: ALLOWED_LOOKS,
    pal: ALLOWED_PALS,
    darkPal: ALLOWED_PALS,
    motion: ALLOWED_MOTIONS,
    audioEngine: ALLOWED_AUDIO_ENGINES,
    audioSfx: ALLOWED_AUDIO_SFX,
    voiceDepth: ALLOWED_VOICE_DEPTHS,
    audioPreset: ALLOWED_AUDIO_PRESETS,
  };
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'library') {
      if (typeof v !== 'string' || !v.trim()) return 'profile.library: expected a non-empty folder path';
      continue;
    }
    if (k === 'audioVoice') {
      if (typeof v !== 'string' || !v.trim()) return 'profile.audioVoice: expected a non-empty voice preset or ID';
      continue;
    }
    if (k === 'audioRate') {
      if (typeof v === 'boolean' || v === null || (typeof v === 'string' && !v.trim())) {
        return 'profile.audioRate: expected a number between 0.5 and 2.0';
      }
      const r = Number(v);
      if (!Number.isFinite(r) || r < 0.5 || r > 2.0) return 'profile.audioRate: expected a number between 0.5 and 2.0';
      continue;
    }
    if (k === 'wpmTarget') {
      if (typeof v === 'boolean' || v === null || (typeof v === 'string' && !v.trim())) {
        return 'profile.wpmTarget: expected a number between 60 and 220';
      }
      const w = Number(v);
      if (!Number.isFinite(w) || w < 60 || w > 220) return 'profile.wpmTarget: expected a number between 60 and 220';
      continue;
    }
    if (k === 'inlinePauses') {
      if (typeof v !== 'boolean' && v !== 'true' && v !== 'false') {
        return 'profile.inlinePauses: expected true or false';
      }
      continue;
    }
    if (k === 'mathFont') {
      if (typeof v !== 'string' || !v.trim()) {
        return 'profile.mathFont: expected a non-empty font preset or family string';
      }
      continue;
    }
    if (!checks[k]) {
      return `profile.${k}: unknown key; allowed: mode, look, pal, darkPal, motion, library, audioEngine, audioVoice, audioRate, audioSfx, voiceDepth, audioPreset, wpmTarget, inlinePauses, mathFont`;
    }
    if (!checks[k].includes(v)) {
      return `profile.${k}: expected one of ${checks[k].join(', ')}, got ${JSON.stringify(v)}`;
    }
  }
  return null;
}

export function saveProfile(next) {
  const coerced = coerceProfilePatch(next);
  const err = validateProfilePatch(coerced);
  if (err) throw new Error(err);
  const p = getProfilePath();
  const dir = path.dirname(p);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.profile.json.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`);
  try {
    fs.writeFileSync(tmp, JSON.stringify(coerced, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, p);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch {}
    throw e;
  }
  return p;
}

export function getLibraryDir(profile) {
  let raw = process.env.INKPRESS_LIBRARY || (profile && profile.library) || DEFAULT_LIBRARY;
  if (typeof raw === 'string') {
    if (raw === '~') raw = os.homedir();
    else if (raw.startsWith('~/') || raw.startsWith('~\\')) raw = path.join(os.homedir(), raw.slice(2));
    if (process.platform === 'linux' && !fs.existsSync(raw)) {
      const m = raw.match(/\/Library\/CloudStorage\/Box-Box\/(.+)$/);
      if (m) {
        const boxRoot = process.env.BOX_ROOT || path.join(os.homedir(), 'Box');
        return path.join(boxRoot, m[1]);
      }
    }
  }
  return raw;
}

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function loadRecipesFromDir(dir, source, ctx, seenIds, recipesMeta) {
  if (!dir || !fs.existsSync(dir)) return;
  let files;
  try {
    files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  } catch {
    return;
  }
  for (const f of files) {
    const abs = path.join(dir, f);
    const obj = readJsonSafe(abs);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj) || typeof obj.id !== 'string') continue;
    const { kept, ...clean } = obj;
    if (!seenIds.has(obj.id)) {
      try {
        ctx.Ink.recipe(clean);
        seenIds.add(obj.id);
      } catch {
        // Ignore malformed recipe file when scanning directory.
      }
    }
    recipesMeta.push({ ...obj, source, file: abs });
  }
}

let tokensFastMemo = null;
export function loadTokensFast(root = ROOT) {
  if (root === ROOT && tokensFastMemo) return tokensFastMemo;
  const parsed = JSON.parse(fs.readFileSync(path.join(root, 'engine', 'tokens.json'), 'utf8'));
  if (root === ROOT) tokensFastMemo = parsed;
  return parsed;
}

let lookFontsFastMemo = null;
export function loadLookFontsFast(root = ROOT) {
  if (root === ROOT && lookFontsFastMemo) return lookFontsFastMemo;
  const tokens = loadTokensFast(root);
  const ctx = vm.createContext({
    Ink: { tokens },
    console: { warn() {}, log() {}, error() {} },
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'engine', 'looks.js'), 'utf8'), ctx, { filename: 'engine/looks.js' });
  const fonts = {};
  if (typeof ctx.Ink.looks === 'function') {
    for (const lid of ctx.Ink.looks()) {
      const lk = ctx.Ink.look(lid);
      if (lk && lk.fonts) fonts[lid] = lk.fonts;
    }
  }
  if (root === ROOT) lookFontsFastMemo = fonts;
  return fonts;
}

export function loadKit({ root = ROOT, libraryDir = null, includeParts = false, includeLooks = false } = {}) {
  const ctx = vm.createContext({
    Ink: {},
    console: { warn() {}, log() {}, error() {} },
  });
  const run = (rel) => {
    const abs = path.isAbsolute(rel) ? rel : path.join(root, rel);
    vm.runInContext(fs.readFileSync(abs, 'utf8'), ctx, { filename: rel });
  };

  const partsMeta = [];
  const stickersMeta = [];

  run('engine/tokens.js');
  run('engine/riso.js');   // V4 riso core: Ink.riso (canvas parts are skipped in the vm)
  run('engine/story.js');
  run('engine/tour.js');
  run('kit.index.js');

  const kitFiles = Array.isArray(ctx.Ink.kitFiles) ? [...ctx.Ink.kitFiles] : [];
  for (const f of kitFiles) run(f);

  // Picture tiles: the registry first, then the packs (core = any subject, bio = biology), plus any extra tiles-/detail- modules.
  const baseEngineFiles = ['tiles.js', 'tiles-core.js', 'tiles-bio.js', 'detail-net.js', 'detail-tissue.js'];
  const seenEngineFiles = new Set(baseEngineFiles);
  for (const f of baseEngineFiles) {
    const tf = path.join(root, 'engine', f);
    if (fs.existsSync(tf)) run(path.join('engine', f));
  }
  try {
    const extraEngine = fs.readdirSync(path.join(root, 'engine'))
      .filter((f) => /^(?:tiles|detail)-.*\.js$/.test(f) && !seenEngineFiles.has(f))
      .sort();
    for (const f of extraEngine) run(path.join('engine', f));
  } catch {
    // Ignore unreadable engine folder.
  }

  // Inkpress V2 precision micro-kit, declarative cue engine, and 3-LOD reusable component registry.
  // fx.js after comp.js (same order as fig.html) so Ink.fx / Ink.motion exist in kit calls; it only registers, never draws here.
  for (const f of ['micro.js', 'cue.js', 'comp.js', 'fx.js']) {
    const vf = path.join(root, 'engine', f);
    if (fs.existsSync(vf)) run(path.join('engine', f));
  }
  const compsRoot = path.join(root, 'engine', 'comps');
  if (fs.existsSync(compsRoot)) {
    try {
      const domains = fs.readdirSync(compsRoot).sort();
      for (const dom of domains) {
        const domDir = path.join(compsRoot, dom);
        if (!fs.statSync(domDir).isDirectory()) continue;
        for (const f of fs.readdirSync(domDir).filter((x) => x.endsWith('.js')).sort()) {
          run(path.join('engine', 'comps', dom, f));
        }
      }
    } catch {
      // Ignore unreadable engine/comps folder.
    }
  }

  if (includeLooks) {
    run('engine/looks.js');
  }

  if (includeParts) {
    ctx.Ink.part = function (name, fn, meta) {
      const use = (meta && meta.use) || (fn && fn.use) || null;
      const entry = { name, kind: 'part', use };
      const idx = partsMeta.findIndex((p) => p.name === name);
      if (idx >= 0) partsMeta[idx] = entry;
      else partsMeta.push(entry);
      return fn;
    };
    ctx.Ink.sticker = function (name, def) {
      if (def === undefined) return stickersMeta.find((s) => s.name === name) || null;
      const use = (def && def.use) || null;
      const entry = { name, kind: 'sticker', use };
      const idx = stickersMeta.findIndex((s) => s.name === name);
      if (idx >= 0) stickersMeta[idx] = entry;
      else stickersMeta.push(entry);
      return entry;
    };
    const partsFile = path.join(root, 'engine', 'parts.js');
    if (fs.existsSync(partsFile)) run(partsFile);
    const stickersFile = path.join(root, 'stickers', 'stickers.js');
    if (fs.existsSync(stickersFile)) run(stickersFile);
    if (libraryDir) {
      const libPartsDir = path.join(libraryDir, 'parts');
      if (fs.existsSync(libPartsDir)) {
        for (const f of fs.readdirSync(libPartsDir).filter((x) => x.endsWith('.js')).sort()) {
          run(path.join(libPartsDir, f));
        }
      }
      const libStickers = path.join(libraryDir, 'stickers', 'stickers.js');
      if (fs.existsSync(libStickers)) run(libStickers);
    }
  }

  const recipesMeta = [];
  const seenIds = new Set();
  loadRecipesFromDir(path.join(root, 'recipes'), 'shipped', ctx, seenIds, recipesMeta);
  if (libraryDir) {
    loadRecipesFromDir(path.join(libraryDir, 'recipes'), 'library', ctx, seenIds, recipesMeta);
  }

  return { Ink: ctx.Ink, vmCtx: ctx, kitFiles, recipesMeta, partsMeta, stickersMeta, libraryDir };
}

export function deriveIdFromPath(arg) {
  const base = path.basename(String(arg || 'fig')).replace(/\.(json|js)$/i, '');
  const clean = base.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  return clean || 'fig';
}

// A slot file is looked for next to the spec, in the working folder, in <library>/slots (kept figures), in the kit.
function resolveSlotPath(slotRef, specDir, libraryDir) {
  const candidates = [];
  if (path.isAbsolute(slotRef)) {
    candidates.push(slotRef);
  } else {
    if (specDir) candidates.push(path.resolve(specDir, slotRef));
    candidates.push(path.resolve(process.cwd(), slotRef));
    if (libraryDir) candidates.push(path.join(libraryDir, 'slots', path.basename(slotRef)));
    candidates.push(path.resolve(ROOT, slotRef));
  }
  return candidates.find((p) => fs.existsSync(p) && fs.statSync(p).isFile()) || null;
}

// The slot a spec uses: its own, or the one of the recipe it points to.
export function specSlotRef(spec, kit) {
  if (!spec || typeof spec !== 'object') return null;
  if (typeof spec.slot === 'string' && spec.slot.trim()) return spec.slot.trim();
  if (spec.slot) return spec.slot;
  if (typeof spec.recipe === 'string' && kit) {
    const rec = kit.recipesMeta.find((r) => r.id === spec.recipe);
    if (rec && typeof rec.slot === 'string' && rec.slot.trim()) return rec.slot.trim();
  }
  return null;
}

// Load the slot file into the kit's vm. Returns null or {error, fix}; sets out.slotPath / out.slotSrc.
function attachSlot(out, slotRef, specDir, kit) {
  out.slotPath = resolveSlotPath(slotRef, specDir, kit.libraryDir);
  if (!out.slotPath) {
    return { error: `slot: file not found ${JSON.stringify(slotRef)}`, fix: `put ${slotRef} next to the spec (it calls Ink.slot(...)) or fix "slot"` };
  }
  out.slotSrc = fs.readFileSync(out.slotPath, 'utf8');
  try {
    vm.runInContext(out.slotSrc, kit.vmCtx, { filename: out.slotPath });
  } catch (e) {
    return { error: `slot: ${e.message}`, fix: `fix the error in ${slotRef}` };
  }
  return null;
}

export function loadSpecInput(arg, kit) {
  const s = String(arg || '');
  if (s.endsWith('.js') && fs.existsSync(s)) {
    const scenePath = path.resolve(s);
    const sceneSrc = fs.readFileSync(scenePath, 'utf8');
    const m = sceneSrc.match(/Ink\.scene\s*\(\s*\{[\s\S]*?\bid\s*:\s*['"]([a-z0-9_-]+)['"]/);
    const id = m ? m[1] : deriveIdFromPath(s);
    return {
      kind: 'scene',
      id,
      arg: s,
      scenePath,
      sceneSrc,
      rawText: sceneSrc,
      spec: { id },
    };
  }

  if (fs.existsSync(s) && fs.statSync(s).isFile()) {
    const specPath = path.resolve(s);
    const specDir = path.dirname(specPath);
    const rawText = fs.readFileSync(specPath, 'utf8');
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (e) {
      return {
        kind: 'error',
        id: deriveIdFromPath(s),
        arg: s,
        specPath,
        rawText,
        error: `${s}: not valid JSON (${e.message})`,
        fix: `fix JSON syntax in ${s}`,
      };
    }

    let spec = parsed;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && 'kept' in parsed) {
      const { kept, ...rest } = parsed;
      spec = rest;
    }
    const id = (spec && typeof spec.id === 'string' && spec.id) ? spec.id : deriveIdFromPath(s);

    const out = { kind: 'spec', id, arg: s, specPath, specDir, rawText, spec, slotPath: null, slotSrc: null, isRecipeRef: false };
    if (spec && typeof spec === 'object' && !Array.isArray(spec) && spec.tour != null) {
      return { ...out, kind: 'tour' };
    }
    const slotRef = specSlotRef(spec, kit);
    if (typeof slotRef === 'string') {
      const err = attachSlot(out, slotRef, specDir, kit);
      if (err) return { ...out, kind: 'error', ...err };
    }
    return out;
  }

  if (s.endsWith('.json') || s.includes('/') || s.includes(path.sep)) {
    return {
      kind: 'error',
      id: deriveIdFromPath(s),
      arg: s,
      error: `${s}: file not found`,
      fix: `check the file path or run ink init`,
    };
  }

  const recipeMeta = kit.recipesMeta.find((r) => r.id === s) || null;
  if (recipeMeta && recipeMeta.tour != null) {
    const cleanRec = { ...recipeMeta };
    for (const k of ['kept', 'source', 'file']) delete cleanRec[k];
    return {
      kind: 'tour',
      id: s,
      arg: s,
      isRecipeRef: true,
      recipeMeta,
      specDir: recipeMeta.file ? path.dirname(recipeMeta.file) : ROOT,
      rawText: JSON.stringify(cleanRec),
      spec: cleanRec,
      slotPath: null,
      slotSrc: null,
    };
  }
  const spec = { id: s, recipe: s };
  const out = {
    kind: 'spec',
    id: s,
    arg: s,
    isRecipeRef: true,
    recipeMeta,
    rawText: JSON.stringify(spec),
    spec,
    slotPath: null,
    slotSrc: null,
  };
  const slotRef = specSlotRef(spec, kit);
  if (slotRef) {
    const err = attachSlot(out, slotRef, recipeMeta && path.dirname(recipeMeta.file), kit);
    if (err) return { ...out, kind: 'error', ...err };
  }
  return out;
}

export function checkModeAllowed(loaded, mode, kit) {
  if (!ALLOWED_MODES.includes(mode)) {
    return {
      ok: false,
      check: 'mode',
      msg: `mode: unknown mode ${JSON.stringify(mode)}`,
      fix: `use one of ${ALLOWED_MODES.join(', ')}`,
    };
  }
  if (loaded.kind === 'scene' || (loaded.spec && loaded.spec.scene)) {
    if (mode !== 'premium') {
      return {
        ok: false,
        check: 'mode',
        msg: `rung 4 free scene is not allowed in ${mode} mode (allowed in premium)`,
        fix: 'ask the user for premium mode, or use a form (ink pick ...)',
      };
    }
  }
  // Never tell the agent to pass --mode: only the user raises the mode.
  if (mode === 'eco' && (loaded.slotPath || specSlotRef(loaded.spec, kit))) {
    return {
      ok: false,
      check: 'mode',
      msg: 'rung 3 custom slot is not allowed in eco mode (allowed in standard or premium)',
      fix: 'ask the user for standard mode, or use a form (ink pick ...)',
    };
  }
  return { ok: true };
}

export function applyDefaults(spec, { cliFlags = {}, profile = DEFAULT_PROFILE, kit = null } = {}) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return spec;
  const out = { ...spec };
  let rec = null;
  if (out.recipe && kit) {
    try {
      rec = kit.Ink.recipe(out.recipe);
    } catch {
      rec = null;
    }
  }
  for (const k of ['look', 'pal', 'motion']) {
    if (cliFlags[k] !== undefined && cliFlags[k] !== null) {
      out[k] = cliFlags[k];
    } else if (out[k] === undefined || out[k] === null) {
      if (rec && rec[k] != null) out[k] = rec[k];
      else if (profile && profile[k] != null) out[k] = profile[k];
    }
  }
  if (cliFlags.vary !== undefined && cliFlags.vary !== null) {
    out.vary = /^\d+$/.test(String(cliFlags.vary)) ? Number(cliFlags.vary) : cliFlags.vary;   // flags arrive as text
  }
  return out;
}

// dir: the build's own run folder (under the state dir). Without it (tools/fig.mjs, development) the script
// goes to <kit>/out/.ink, where fig.html looks when it gets no dir= parameter.
export function writeFigScript(fig, { slotSrc = null, sourceLabel = 'ink', dir = null } = {}) {
  const outPath = path.join(dir || path.join(ROOT, 'out', '.ink'), `${fig.id}.fig.js`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const header = `// GENERATED by ${sourceLabel}\n`;
  const slotPart = slotSrc ? `${slotSrc.trimEnd()}\n` : '';
  const body = `Ink.story(${JSON.stringify(fig.spec)}, ${JSON.stringify({ comp: fig.comp, target: fig.target })});\n`;
  fs.writeFileSync(outPath, header + slotPart + body, 'utf8');
  return outPath;
}

export function sha256(textOrBuf) {
  return crypto.createHash('sha256').update(textOrBuf).digest('hex');
}

// The kit fingerprint: every file the command or the page can run. Any change makes old cache entries and
// old failures (the STOP rule) count for nothing.
const FINGERPRINT_DIRS = ['cli', 'tools', 'engine', 'forms', 'patterns', 'stickers'];
const FINGERPRINT_FILES = ['fig.html', 'kit.index.js', 'kit.pairs.json', 'VERSION'];
let kitHashMemo = null;
export function computeKitHash() {
  if (kitHashMemo) return kitHashMemo;
  const rels = [...FINGERPRINT_FILES];
  const walk = (rel) => {
    let names;
    try { names = fs.readdirSync(path.join(ROOT, rel)); } catch { return; }
    for (const n of names.sort()) {
      if (n === '.DS_Store') continue;
      const r = `${rel}/${n}`;
      if (fs.statSync(path.join(ROOT, r)).isDirectory()) walk(r);
      else rels.push(r);
    }
  };
  for (const d of FINGERPRINT_DIRS) walk(d);
  const h = crypto.createHash('sha256');
  for (const rel of rels) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    h.update(rel + '\n');
    h.update(fs.readFileSync(abs));
  }
  kitHashMemo = h.digest('hex');
  return kitHashMemo;
}

export function suggestFix(errMsg) {
  const msg = String(errMsg || '');
  const field = msg.split(':')[0] || 'spec';
  if (/expected a number, got/.test(msg)) return `set ${field} to a finite number`;
  if (/expected a whole number/.test(msg)) return `set ${field} to an integer`;
  if (/expected a number >= ([^\s,]+)/.test(msg)) return `raise ${field} to >= ${RegExp.$1}`;
  if (/expected a number <= ([^\s,]+)/.test(msg)) return `lower ${field} to <= ${RegExp.$1}`;
  if (/expected a string/.test(msg)) return `set ${field} to a string`;
  if (/expected at most (\d+) characters/.test(msg)) return `shorten ${field} to <= ${RegExp.$1} characters`;
  if (/expected true or false/.test(msg)) return `set ${field} to true or false`;
  if (/expected an array/.test(msg)) return `set ${field} to an array`;
  if (/expected at least (\d+) items/.test(msg)) return `add items to ${field} (need >= ${RegExp.$1})`;
  if (/expected at most (\d+) items/.test(msg)) return `trim ${field} to <= ${RegExp.$1} items`;
  if (/tour\.stops: expected at most 4 items/.test(msg)) return '4 stops at most; make a second tour for the rest';
  if (/expected (\d+) items \(one per ([^)]+)\)/.test(msg)) return `match ${field} length (${RegExp.$1}) to ${RegExp.$2}`;
  if (/unknown key; allowed: (.+)$/.test(msg)) return `remove ${field}; allowed keys: ${RegExp.$1}`;
  if (/: required$/.test(msg)) return `add required field ${field}`;
  if (/expected one of (.+), got/.test(msg)) return `set ${field} to one of ${RegExp.$1}`;
  if (/at most 4 words/.test(msg)) return `shorten title to 4 words or fewer`;
  if (/expected lowercase letters, digits and dashes/.test(msg)) return `use [a-z0-9-]+ characters for id`;
  if (/unknown recipe/.test(msg)) return `pick a known recipe id or pass a form + data spec`;
  if (/unknown form/.test(msg)) return `run ink pick to choose an installed form`;
  if (/unknown pattern/.test(msg)) return `run ink pick to choose an installed pattern`;
  if (/does not use b/.test(msg)) return `remove b or switch pattern to compare-two`;
  if (/does not use a driver/.test(msg)) return `remove driver or switch pattern to one-driver / break-it`;
  if (/needs items/.test(msg)) return `switch pattern or use a form that emits items`;
  if (/needs steps/.test(msg)) return `switch pattern or use a form that emits steps`;
  if (/slot: no Ink\.slot/.test(msg)) return `ensure the slot file calls Ink.slot(...) with matching id`;
  if (/supports (.+), got/.test(msg)) return `pass --comp matching ${RegExp.$1}`;
  return `update ${field} to match the form card schema`;
}

function scanJsonFilesInDir(dir, excludePath) {
  if (!dir || !fs.existsSync(dir)) return [];
  let files;
  try {
    files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  } catch {
    return [];
  }
  const out = [];
  const absExclude = excludePath ? path.resolve(excludePath) : null;
  for (const f of files) {
    const abs = path.join(dir, f);
    if (absExclude && path.resolve(abs) === absExclude) continue;
    const obj = readJsonSafe(abs);
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      out.push({ file: abs, spec: obj });
    }
  }
  return out;
}

export function pickNextVary({ recipe = null, form = null, variant = null, topic = null, outDir = null, libraryDir = null, excludePath = null } = {}) {
  const dirs = [];
  if (libraryDir) dirs.push(path.join(libraryDir, 'recipes'));
  if (outDir) dirs.push(outDir);

  const used = new Set();
  const matches = [];
  for (const dir of dirs) {
    for (const { file, spec } of scanJsonFilesInDir(dir, excludePath)) {
      const sameRecipe = Boolean(recipe && (spec.recipe === recipe || spec.id === recipe));
      const sameGroup = Boolean(
        form
        && spec.form === form
        && ((variant || null) === (spec.variant || null))
        && ((topic || null) === (spec.topic || null)),
      );
      if (sameRecipe || sameGroup) {
        const v = Number.isInteger(spec.vary) && spec.vary >= 0 ? spec.vary : 0;
        used.add(v);
        matches.push({ file, id: spec.id, vary: v });
      }
    }
  }

  let vary = 0;
  while (used.has(vary)) vary += 1;
  return { vary, used: [...used].sort((a, b) => a - b), matches };
}

export function loadPairs(root = ROOT) {
  const pairsPath = path.join(root, 'kit.pairs.json');
  const raw = readJsonSafe(pairsPath);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
  const out = [];
  for (const [key, entry] of Object.entries(raw)) {
    if (key.startsWith('_') || !entry || typeof entry !== 'object') continue;
    const slash = key.indexOf('/');
    const form = slash >= 0 ? key.slice(0, slash) : key;
    const variant = slash >= 0 ? key.slice(slash + 1) : null;
    out.push({
      key,
      form,
      variant,
      ops: Array.isArray(entry.ops) ? entry.ops : [],
      in: Array.isArray(entry.in) ? entry.in : [],
      patterns: Array.isArray(entry.patterns) ? entry.patterns : [],
    });
  }
  return out;
}

export function loadExampleSpec(formId, variant, root = ROOT) {
  const candidates = [];
  if (variant) candidates.push(path.join(root, 'examples', `${formId}-${variant}.json`));
  candidates.push(path.join(root, 'examples', `${formId}.json`));
  for (const p of candidates) {
    if (!fs.existsSync(p)) continue;
    const obj = readJsonSafe(p);
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      return structuredClone(obj);
    }
  }
  return null;
}

export function getFormSample(form, variant, root = ROOT) {
  const exSpec = loadExampleSpec(form.id, variant, root);
  if (exSpec) {
    return {
      data: structuredClone(exSpec.data),
      params: structuredClone(exSpec.params || {}),
    };
  }
  if (form.variants && variant && form.variants[variant] && form.variants[variant].example) {
    return form.variants[variant].example;
  }
  if (form.examples && variant && form.examples[variant]) {
    return form.examples[variant];
  }
  if (form.example && (!variant || !form.variants || form.example.variant === variant)) {
    return {
      data: structuredClone(form.example.data),
      params: structuredClone(form.example.params || {}),
    };
  }
  return null;
}

export function checkFormPatternCompat(form, variant, pattern, sampleData = null, sampleParams = null) {
  const needs = Array.isArray(pattern.needs) ? pattern.needs : [];
  if (needs.includes('driver') && Object.keys(form.params || {}).length === 0) {
    return false;
  }
  if (needs.includes('items') || needs.includes('steps')) {
    const sample = sampleData ? { data: sampleData, params: sampleParams || {} } : getFormSample(form, variant);
    if (!sample) return true;
    try {
      const c = form.compute(sample.data, sample.params || {}, variant);
      if (needs.includes('items') && !(c && Array.isArray(c.items) && c.items.length > 0)) return false;
      if (needs.includes('steps') && !(c && Array.isArray(c.steps) && c.steps.length > 0)) return false;
    } catch {
      return false;
    }
  }
  return true;
}
