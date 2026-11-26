import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { countSpokenWords, stripPauseTags } from './audio-text.mjs';
import { ROOT } from './kit.mjs';

const require = createRequire(import.meta.url);
const lmath = require('../engine/lmath.js');

// Single key/schema table: sync this table when engine/lesson.js adds fields or verbs.
export const LESSON_KEYS = Object.freeze({
  topLevel: ['id', 'seed', 'title', 'topic', 'concept', 'qStyle', 'data', 'layer', 'ops', 'knobs', 'objects', 'beats', 'series', 'next', 'audio', 'pronounce'],
  layer: ['x', 'W', 'b', 'z', 'h', 'act', 'pad'],
  knob: ['id', 'bind', 'min', 'max', 'step', 'tex', 'label'],
  objectKinds: ['tensor', 'pixels', 'arch', 'neuron', 'plot', 'plane', 'eq', 'input-map', 'table', 'bars'],
  layouts: ['hero', 'pair', 'row', 'calc', 'plot'],
  shots: ['wide', 'dive', 'rise', 'hero', 'dock', 'meet', 'close', 'pull', 'focus', 'stage'],
  calcStyles: ['each', 'chip', 'curve', 'sum', 'dot', 'rows', 'pick'],
  qStyles: ['bubble', 'pause'],
  beatKeys: ['name', 'id', 'title', 'q', 'qStyle', 'say', 'narration', 'audioLead', 'audioHold', 'voice', 'why', 'think', 'shot', 'layout', 'show', 'below', 'side', 'hero', 'row', 'at', 'do', 'knobs', 'hold', 'role', 'kind'],
  layoutSlotKeys: ['items', 'row', 'left', 'right', 'main', 'side', 'below', 'above', 'center', 'top', 'bottom', 'stage', 'show', 'objects'],
  verbs: {
    enter: { idsArg: 0 },
    exit: { idsArg: 0 },
    zoomIn: { archArg: 0, idsArg: 1 },
    zoomOut: { archArg: 0, idsArg: 1 },
    focusRow: { idArg: 0, rowArg: 1 },
    focusCol: { idArg: 0, colArg: 1 },
    focusCell: { idArg: 0, rowArg: 1, colArg: 2 },
    flatten: { idArg: 0 },
    morph: { idArg: 0, idArg2: 1 },
    flyCopy: { idArg: 0, idArg2: 1 },
    compare: { idArg: 0, idArg2: 1 },
    activate: { rowOrIdArg: 0, optObjectKeys: ['plot'] },
    calc: { idArg: 0, optObjectKeys: ['plot'] },
    dotUnroll: { rowIdxArg: 0 },
    addBias: { rowIdxArg: 0 },
    knob: { knobArg: 0 },
    fanOut: { optObjectKeys: ['plot', 'target'] },
    wait: {},
    hold: {},
    think: { thinkTextArg: 0 },
  },
  rowOps: ['+', '-', '−', '=', '\\to', '→', '\\cdot', '·', '×', '\\times', '\\approx', '\\le', '\\ge', ',', '(', ')'],
  limits: {
    qWords: 8,
    sayWords: 14,
    sayChars: 78,
    narrationMinWarn: 20,
    narrationMaxWarn: 75,
    narrationMaxFail: 90,
    thinkWords: 12,
    maxKnobsPerBeat: 2,
    stageMinScale: 0.54,
    maxMatrixRows: 4,
    maxMatrixCols: 4,
    maxVectorCells: 6,
  },
  ordinalNouns: /(?:neuron|pixel|row|col|column|layer|input|output|unit|step|beat|dim|dimension|axis|token|patch|cell|node|feature|vector|point|head|block|stage|part|group|example)/i,
  spine: {
    overviewVerbs: ['zoomIn', 'zoomOut'],
    overviewWords: /overview|arch|layer|whole|big.?picture|map/i,
    byHandVerbs: ['dotUnroll', 'addBias', 'activate', 'workedCalc', 'calc'],
    overviewShots: ['wide'],
    byHandShots: ['close', 'pull'],
    byHandWords: /by.?hand|neuron\s*1|calc|worked|step|dot/i,
  },
});

const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isOperatorToken = (s) => (
  LESSON_KEYS.rowOps.includes(s)
  || /^(\\[a-zA-Z]+|[^a-zA-Z0-9_]+)$/.test(String(s).trim())
);
const STAGE_EXTRA_OPS = ['->', '*', '/', '×', 'x'];
const isStageOperator = (s) => STAGE_EXTRA_OPS.includes(s) || isOperatorToken(s);

// V4 locks stacked fractions only. Inline slash fractions (a/b, e^z / \\sum e^z) in a math/TeX
// field fail; write \\frac{a}{b} or \\dfrac{a}{b}. URLs, file paths, \\text{...} prose and TeX's
// italic correction \\/ are ignored, and stage-shot operator items such as ['e', '/', 's'] are not
// TeX fields, so they are never checked. Kept in sync with tools/lint.mjs.
export const TEX_FIELD_KEYS = Object.freeze(['tex', 'rowTex', 'colTex', 'latex', 'katex', 'math', 'formula', 'eq', 'equation', 'sym']);

export function findInlineSlashFractions(src) {
  if (typeof src !== 'string' || !src.includes('/')) return [];
  const s = src
    .replace(/\\(?:text|textrm|textsf|texttt|textbf|textit|mbox|url|href)\s*\{[^{}]*\}/g, ' ')
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, ' ')
    .replace(/(?:\.{0,2}\/)?(?:[\w.-]+\/)+[\w.-]+\.[a-z][a-z0-9]{0,4}\b/gi, ' ')
    .replace(/(?:^|\s)\.{1,2}\/\S*/g, ' ');
  const re = /(?:\\[A-Za-z]+|[A-Za-z0-9]+|[}\)\]|'])\s*\/\s*(?:\\[A-Za-z]+|[A-Za-z0-9]+|[({\[|]|[-+]\s*(?:\\[A-Za-z]+|[A-Za-z0-9]+|[({]))/g;
  return [...s.matchAll(re)].map((m) => m[0].replace(/\s+/g, ' ').trim());
}

function collectSlashFractionFails(node, at, out, depth = 0) {
  if (depth > 12 || node == null || typeof node !== 'object') return;
  const entries = Array.isArray(node) ? node.map((v, i) => [i, v]) : Object.entries(node);
  for (const [k, v] of entries) {
    const p = Array.isArray(node) ? `${at}[${k}]` : (at ? `${at}.${k}` : String(k));
    if (typeof v === 'string' && !Array.isArray(node) && TEX_FIELD_KEYS.includes(k)) {
      const hits = findInlineSlashFractions(v);
      if (hits.length) {
        out.push({
          field: p,
          msg: `inline slash fraction "${hits[0]}" in math (V4 locks stacked fractions only)`,
          fix: `write ${p} as \\frac{a}{b} or \\dfrac{a}{b}, never a / b`,
        });
      }
    } else if (v && typeof v === 'object') {
      collectSlashFractionFails(v, p, out, depth + 1);
    }
  }
}

export function countWords(text) {
  if (typeof text !== 'string') return 0;
  return text
    .trim()
    .split(/\s+/)
    .filter((w) => w && !/^[—–\-/|.,;:!?]+$/.test(w))
    .length;
}

export function resolveLessonPath(fileArg) {
  if (!fileArg || typeof fileArg !== 'string') return null;
  const direct = path.resolve(fileArg);
  if (fs.existsSync(direct) && fs.statSync(direct).isFile()) return direct;
  const candidates = [
    path.join(ROOT, 'lessons', fileArg),
    path.join(ROOT, 'lessons', `${fileArg}.js`),
    path.join(ROOT, 'lessons', `${fileArg}.json`),
    path.join(ROOT, 'examples', 'lessons', fileArg),
    path.join(ROOT, 'examples', 'lessons', `${fileArg}.js`),
    path.join(ROOT, 'examples', 'lessons', `${fileArg}.json`),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
  }
  return null;
}

export function loadLessonInput(fileArg) {
  const absPath = resolveLessonPath(fileArg);
  if (!absPath) {
    return {
      ok: false,
      field: 'file',
      msg: `lesson file not found: ${fileArg}`,
      fix: 'pass a .js or .json lesson file path (e.g. lessons/dense-layer.js)',
    };
  }
  const raw = fs.readFileSync(absPath, 'utf8');
  if (absPath.toLowerCase().endsWith('.json')) {
    let spec;
    try {
      spec = JSON.parse(raw);
    } catch (err) {
      return {
        ok: false,
        field: 'json',
        msg: `invalid JSON in ${fileArg}: ${err.message}`,
        fix: 'fix the JSON syntax error',
      };
    }
    return {
      ok: true,
      absPath,
      format: 'json',
      spec,
      jsSrc: `Ink.lesson(${JSON.stringify(spec)});\n`,
    };
  }

  let captured = null;
  let calls = 0;
  const sandbox = {
    Ink: {
      lesson(spec) {
        calls += 1;
        captured = spec;
        return spec;
      },
      lmath,
    },
    lmath,
    Math,
    JSON,
    Array,
    Object,
    Number,
    String,
    Boolean,
    console: { log() {}, warn() {}, error() {} },
  };
  try {
    vm.runInNewContext(raw, sandbox, { filename: absPath, timeout: 500 });
  } catch (err) {
    return {
      ok: false,
      field: 'parse',
      msg: `error evaluating ${path.basename(absPath)}: ${err.message}`,
      fix: 'ensure the lesson file calls Ink.lesson({...}) with valid JS',
    };
  }
  if (calls === 0 || !isPlainObject(captured)) {
    return {
      ok: false,
      field: 'spec',
      msg: `${path.basename(absPath)} did not call Ink.lesson({...}) with a spec object`,
      fix: 'wrap the lesson spec in Ink.lesson({ ... })',
    };
  }
  return {
    ok: true,
    absPath,
    format: 'js',
    spec: captured,
    jsSrc: raw,
  };
}

function validateNumericMatrix(val) {
  if (typeof val === 'number') return Number.isFinite(val);
  if (!Array.isArray(val) || val.length === 0) return false;
  if (Array.isArray(val[0])) {
    const cols = val[0].length;
    if (cols === 0) return false;
    return val.every((row) => Array.isArray(row) && row.length === cols && row.every((n) => typeof n === 'number' && Number.isFinite(n)));
  }
  return val.every((n) => typeof n === 'number' && Number.isFinite(n));
}

function to2D(val) {
  if (!Array.isArray(val)) return null;
  if (Array.isArray(val[0])) return val;
  return lmath.col(val);
}

function computeDerivedValues(spec, fails, opsStructOk = true) {
  const derived = [];
  const data = spec.data;
  const lay = isPlainObject(spec.layer) ? spec.layer : null;
  const vals = {};
  for (const [k, v] of Object.entries(data)) {
    const m = to2D(v);
    if (m) vals[k] = m.map((row) => row.slice());
    else if (typeof v === 'number') vals[k] = [[v]];
  }

  let wRows = null;
  let layerValid = true;

  if (lay && (lay.W || lay.x || lay.b)) {
    const W = lay.W ? to2D(data[lay.W]) : null;
    const x = lay.x ? to2D(data[lay.x]) : null;
    const b = lay.b ? to2D(data[lay.b]) : null;

    if (lay.W && !W) {
      fails.push({ field: `data.${lay.W}`, msg: `missing or invalid matrix ${lay.W}`, fix: `add 2D array data.${lay.W}` });
      layerValid = false;
    }
    if (lay.x && !x) {
      fails.push({ field: `data.${lay.x}`, msg: `missing or invalid vector/matrix ${lay.x}`, fix: `add array data.${lay.x}` });
      layerValid = false;
    }
    if (lay.b && !b) {
      fails.push({ field: `data.${lay.b}`, msg: `missing or invalid bias ${lay.b}`, fix: `add array data.${lay.b}` });
      layerValid = false;
    }
    if (lay.act && typeof lmath.act[lay.act] !== 'function') {
      fails.push({ field: 'layer.act', msg: `unknown activation "${lay.act}"`, fix: `use one of: ${Object.keys(lmath.act).join(', ')}` });
      layerValid = false;
    }

    if (W && x) {
      const [rW, cW] = lmath.shape(W);
      const [rX, cX] = lmath.shape(x);
      wRows = rW;
      let matOut = null;
      try {
        matOut = lmath.matmul(W, x);
      } catch {
        layerValid = false;
        fails.push({
          field: `data.${lay.W}`,
          msg: `shape mismatch (${lay.W} is ${rW}×${cW}, ${lay.x} is ${rX}×${cX})`,
          fix: `make ${lay.W} have ${rX} columns (or ${lay.x} have ${cW} rows)`,
        });
      }

      if (b) {
        const [rB, cB] = lmath.shape(b);
        let biasOk = rB === rW && cB === cX;
        if (biasOk && matOut) {
          try {
            lmath.add(matOut, b);
          } catch {
            biasOk = false;
          }
        }
        if (!biasOk) {
          layerValid = false;
          fails.push({
            field: `data.${lay.b}`,
            msg: `bias shape ${rB}×${cB} does not match output ${rW}×${cX}`,
            fix: `give ${lay.b} ${rW} rows and ${cX} col(s)`,
          });
        }
      }

      if (layerValid && matOut) {
        const actFn = lmath.act[lay.act || 'relu'];
        if (cX === 1) {
          const mv = lmath.matvec(W, x);
          const z = b ? lmath.add(mv.y, b) : mv.y;
          const h = lmath.map(z, actFn);
          vals[lay.z || 'z'] = z;
          vals[lay.h || 'h'] = h;
          mv.rows.forEach((row, i) => {
            row.terms.forEach((tv, j) => derived.push({ value: tv, label: `product ${lay.W}[${i}][${j}]*${lay.x}[${j}]` }));
            derived.push({ value: row.sum, label: `dot sum row ${i + 1}` });
          });
          z.forEach((row, i) => derived.push({ value: row[0], label: `${lay.z || 'z'}[${i}]` }));
          h.forEach((row, i) => derived.push({ value: row[0], label: `${lay.h || 'h'}[${i}]` }));
        } else {
          const z = b ? lmath.add(matOut, b) : matOut;
          const h = lmath.map(z, actFn);
          vals[lay.z || 'z'] = z;
          vals[lay.h || 'h'] = h;
          z.forEach((row, i) => row.forEach((v, j) => derived.push({ value: v, label: `${lay.z || 'z'}[${i}][${j}]` })));
          h.forEach((row, i) => row.forEach((v, j) => derived.push({ value: v, label: `${lay.h || 'h'}[${i}][${j}]` })));
        }
      }
    }
  } else if (data.u && data.v) {
    const u2 = to2D(data.u);
    const v2 = to2D(data.v);
    if (u2 && v2) {
      const fu = lmath.flat(u2);
      const fv = lmath.flat(v2);
      try {
        const d = lmath.dot(fu, fv);
        d.terms.forEach((tv, j) => derived.push({ value: tv, label: `u[${j}]*v[${j}]` }));
        derived.push({ value: d.sum, label: 'u·v' });
        derived.push({ value: lmath.norm(fu), label: '|u|' });
        derived.push({ value: lmath.norm(fv), label: '|v|' });
        derived.push({ value: lmath.cosine(fu, fv), label: 'cos(u,v)' });
      } catch (err) {
        fails.push({ field: 'data.v', msg: err.message, fix: 'give data.u and data.v equal lengths' });
      }
    }
  }

  if (Array.isArray(spec.ops) && spec.ops.length > 0 && opsStructOk) {
    try {
      lmath.runOps(vals, spec.ops);
      for (const op of spec.ops) {
        if (op.fn === 'pick' || !op.out || op.out.startsWith('_')) continue;
        const outVal = vals[op.out];
        if (!Array.isArray(outVal) || !Array.isArray(outVal[0])) continue;
        if (outVal[0].length === 1) {
          outVal.forEach((row, i) => {
            if (Number.isFinite(row[0])) derived.push({ value: row[0], label: `${op.out}[${i}]` });
          });
        } else {
          outVal.forEach((row, i) => {
            row.forEach((v, j) => {
              if (Number.isFinite(v)) derived.push({ value: v, label: `${op.out}[${i}][${j}]` });
            });
          });
        }
      }
    } catch (err) {
      fails.push({ field: 'ops', msg: err.message, fix: "fix that op's inputs or shapes" });
    }
  }

  return { derived, wRows, vals };
}

function collectTypedDerivedNumbers(text, derived) {
  if (typeof text !== 'string' || !text.trim() || !derived.length) return [];
  const cleaned = stripPauseTags(text)
    .replace(/\{\{[^}]*\}\}/g, ' ')
    .replace(/\{[a-zA-Z_][\w-]*(?:\.[\w-]+)*\}/g, ' ');
  const hits = [];
  const numRe = /(?<![a-zA-Z0-9_.])([−-]?\d+(?:\.\d+)?)(?![a-zA-Z0-9_])/g;
  for (const m of cleaned.matchAll(numRe)) {
    const raw = m[1];
    const start = m.index;
    const end = start + raw.length;
    const before = cleaned.slice(0, start);
    const after = cleaned.slice(end);
    const beforeTrim = before.replace(/[#\s]+$/, '');
    if (new RegExp(`\\b${LESSON_KEYS.ordinalNouns.source}$`, 'i').test(beforeTrim)) continue;
    if (/^(?:D\b|st\b|nd\b|rd\b|th\b)/i.test(after)) continue;
    if (/^\s*[×x]\s*\d/i.test(after) || /\d\s*[×x]\s*$/i.test(before)) continue;

    const val = parseFloat(raw.replace('−', '-'));
    if (!Number.isFinite(val)) continue;
    if (val === 0 && !raw.includes('.')) continue;

    const hit = derived.find((d) => Math.abs(val - d.value) <= 0.005);
    if (hit) hits.push({ raw, label: hit.label });
  }
  return hits;
}

function extractThinkTexts(beat) {
  if (!isPlainObject(beat)) return [];
  const out = [];
  if (typeof beat.think === 'string') {
    out.push({ text: beat.think, field: 'think' });
  } else if (isPlainObject(beat.think)) {
    const txt = beat.think.q ?? beat.think.question ?? beat.think.prompt ?? beat.think.text;
    if (typeof txt === 'string') out.push({ text: txt, field: 'think' });
  }
  if (Array.isArray(beat.do)) {
    beat.do.forEach((step, idx) => {
      if (Array.isArray(step) && step[0] === 'think' && typeof step[1] === 'string') {
        out.push({ text: step[1], field: `do[${idx}]` });
      }
    });
  }
  return out;
}

const DEPRECATED_V2_TENSOR_KEYS = ['rows', 'rowRole', 'cols', 'colRole'];
const DEPRECATED_V2_BEAT_KEYS = ['layout', 'show', 'below', 'side'];
const DEPRECATED_V2_VERBS = new Set(['dotUnroll', 'addBias', 'fanOut', 'zoomIn', 'zoomOut']);

export function lintLesson(spec, opts = {}) {
  const fails = [];
  const warns = [];
  const strictV8 = Boolean(opts && (opts.strictV8 || opts['strict-v8']));
  const pushCompat = (entry) => (strictV8 ? fails : warns).push(entry);
  const id = (spec && typeof spec.id === 'string' && spec.id) || 'lesson';

  let structFail = false;
  if (!isPlainObject(spec)) {
    fails.push({ field: 'spec', msg: 'lesson spec must be an object', fix: 'pass an Ink.lesson({...}) object' });
    return { ok: false, id, fails, warns };
  }
  if (typeof spec.id !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/i.test(spec.id)) {
    fails.push({ field: 'id', msg: `invalid lesson id ${JSON.stringify(spec.id)}`, fix: 'set id to a slug like "dense-layer"' });
    structFail = true;
  }
  if (!isPlainObject(spec.data)) {
    fails.push({ field: 'data', msg: 'data must be an object of toy tensors', fix: 'add data: { x: [[...]], ... }' });
    structFail = true;
  } else {
    for (const [k, v] of Object.entries(spec.data)) {
      if (!validateNumericMatrix(v)) {
        fails.push({ field: `data.${k}`, msg: `${k} must be a non-empty finite numeric array/matrix`, fix: `fix values in data.${k}` });
        structFail = true;
        continue;
      }
      if (Array.isArray(v)) {
        if (Array.isArray(v[0])) {
          const r = v.length;
          const c = v[0].length;
          if (r === 1 || c === 1) {
            const len = Math.max(r, c);
            if (len > LESSON_KEYS.limits.maxVectorCells) {
              pushCompat({
                field: `data.${k}`,
                msg: `vector ${k} has ${len} cells (max ${LESSON_KEYS.limits.maxVectorCells})`,
                fix: `shrink data.${k} to <= ${LESSON_KEYS.limits.maxVectorCells} cells`,
              });
            }
          } else if (r > LESSON_KEYS.limits.maxMatrixRows || c > LESSON_KEYS.limits.maxMatrixCols) {
            pushCompat({
              field: `data.${k}`,
              msg: `matrix ${k} is ${r}x${c} (exceeds ${LESSON_KEYS.limits.maxMatrixRows}x${LESSON_KEYS.limits.maxMatrixCols} cap)`,
              fix: `shrink toy matrix data.${k} to <= ${LESSON_KEYS.limits.maxMatrixRows} rows and <= ${LESSON_KEYS.limits.maxMatrixCols} cols`,
            });
          }
        } else if (v.length > LESSON_KEYS.limits.maxVectorCells) {
          pushCompat({
            field: `data.${k}`,
            msg: `vector ${k} has ${v.length} cells (max ${LESSON_KEYS.limits.maxVectorCells})`,
            fix: `shrink data.${k} to <= ${LESSON_KEYS.limits.maxVectorCells} cells`,
          });
        }
      }
    }
  }
  if (!isPlainObject(spec.objects)) {
    fails.push({ field: 'objects', msg: 'objects must be a map of named stage objects', fix: 'add objects: { ... }' });
    structFail = true;
  }
  if (!Array.isArray(spec.beats) || spec.beats.length === 0) {
    fails.push({ field: 'beats', msg: 'beats must be a non-empty array', fix: 'add at least one beat in beats: [...]' });
    structFail = true;
  }

  if (structFail) return { ok: false, id, fails, warns };

  const hasShots = spec.beats.some((b) => isPlainObject(b) && b.shot !== undefined);

  if (spec.qStyle !== undefined && (typeof spec.qStyle !== 'string' || !LESSON_KEYS.qStyles.includes(spec.qStyle))) {
    fails.push({
      field: 'qStyle',
      msg: `qStyle ${spec.qStyle} must be 'bubble' or 'pause'`,
      fix: "set qStyle to 'bubble' or 'pause'",
    });
  }

  // Validate ops definitions (unique out not in data, known fn in lmath.OPS).
  const opOuts = new Set();
  const pickOuts = new Set();
  let opsStructOk = true;
  if (spec.ops !== undefined) {
    if (!Array.isArray(spec.ops)) {
      fails.push({ field: 'ops', msg: 'ops must be an array of op objects', fix: 'set ops: [{ out, fn, ... }]' });
      opsStructOk = false;
    } else {
      spec.ops.forEach((op, idx) => {
        const p = `ops[${idx}]`;
        if (!isPlainObject(op)) {
          fails.push({ field: p, msg: 'op entry must be an object', fix: `write ${p} as { out, fn, ... }` });
          opsStructOk = false;
          return;
        }
        if (typeof op.out !== 'string' || !op.out) {
          fails.push({ field: `${p}.out`, msg: 'op must have a string out key', fix: `set ${p}.out` });
          opsStructOk = false;
        } else if (Object.prototype.hasOwnProperty.call(spec.data, op.out)) {
          fails.push({ field: `${p}.out`, msg: `op out "${op.out}" duplicates a data key`, fix: `choose an out key not already in data` });
          opsStructOk = false;
        } else if (opOuts.has(op.out)) {
          fails.push({ field: `${p}.out`, msg: `duplicate op out "${op.out}"`, fix: `make ${p}.out unique` });
          opsStructOk = false;
        } else {
          opOuts.add(op.out);
          if (op.fn === 'pick') pickOuts.add(op.out);
        }
        if (typeof op.fn !== 'string' || !lmath.OPS.includes(op.fn)) {
          fails.push({ field: `${p}.fn`, msg: `unknown op fn "${op.fn}"`, fix: `use one of: ${lmath.OPS.join(', ')}` });
          opsStructOk = false;
        }
      });
    }
  }

  // Validate object definitions minimally.
  const objects = spec.objects;
  for (const [objId, obj] of Object.entries(objects)) {
    if (!isPlainObject(obj) || typeof obj.kind !== 'string') {
      fails.push({ field: `objects.${objId}`, msg: 'object must specify a kind', fix: `set objects.${objId}.kind` });
      continue;
    }
    if (!LESSON_KEYS.objectKinds.includes(obj.kind)) {
      fails.push({ field: `objects.${objId}.kind`, msg: `unknown object kind "${obj.kind}"`, fix: `use one of: ${LESSON_KEYS.objectKinds.join(', ')}` });
    }
    if (obj.of && !Object.prototype.hasOwnProperty.call(spec.data, obj.of) && !opOuts.has(obj.of) && !Object.values(spec.layer || {}).includes(obj.of)) {
      // Allow derived z/h names even without explicit layer entry if standard, otherwise check data/ops/layer.
      if (obj.of !== 'z' && obj.of !== 'h') {
        fails.push({ field: `objects.${objId}.of`, msg: `unknown data/tensor ref "${obj.of}"`, fix: `define data.${obj.of}, an op with out: ${obj.of}, or fix objects.${objId}.of` });
      }
    }
    if (obj.cellTex !== undefined) {
      if (typeof obj.cellTex !== 'string') {
        fails.push({
          field: `objects.${objId}.cellTex`,
          msg: 'cellTex must be a string',
          fix: `set objects.${objId}.cellTex to a TeX string like "W_{#2}"`,
        });
      } else if (obj.kind !== 'tensor' && obj.kind !== 'bars') {
        fails.push({
          field: `objects.${objId}.cellTex`,
          msg: 'cellTex is only allowed on tensor and bars',
          fix: `remove objects.${objId}.cellTex or change objects.${objId}.kind to tensor or bars`,
        });
      }
    }
    if (obj.of && pickOuts.has(obj.of) && obj.blank === true) {
      fails.push({
        field: `objects.${objId}.blank`,
        msg: `pick output ${objId} must not be blank`,
        fix: `remove blank: true from objects.${objId} (pick outputs start empty when calced)`,
      });
    }
    if (hasShots || strictV8) {
      for (const bad of DEPRECATED_V2_TENSOR_KEYS) {
        if (obj[bad] !== undefined) {
          pushCompat({
            field: `objects.${objId}.${bad}`,
            msg: `deprecated v2 tensor key "${bad}" is ignored in v8 film shots`,
            fix: 'replace rows/rowRole/cols/colRole with rowTex / colTex',
          });
        }
      }
    }
    if (obj.kind === 'arch' && Array.isArray(obj.blocks)) {
      const layerVals = new Set(Object.values(spec.layer || {}));
      obj.blocks.forEach((blk, bi) => {
        if (!isPlainObject(blk) || blk.icon !== 'vector') return;
        const ref = blk.of || blk.out || blk.in || blk.id || (spec.layer && spec.layer.h) || 'h';
        if (!Object.prototype.hasOwnProperty.call(spec.data, ref) && !opOuts.has(ref) && !layerVals.has(ref)) {
          fails.push({
            field: `objects.${objId}.blocks[${bi}].of`,
            msg: `arch vector block "${blk.id || bi}" references missing key "${ref}"`,
            fix: `set of: "<data-or-op-key>" on objects.${objId}.blocks[${bi}]`,
          });
        }
      });
    }
  }

  // Shapes & derived values via engine/lmath.js.
  const { derived, wRows, vals } = computeDerivedValues(spec, fails, opsStructOk);

  // Knobs bind to existing cells in spec.data.
  const knobIds = new Set();
  const knobs = Array.isArray(spec.knobs) ? spec.knobs : [];
  knobs.forEach((k, idx) => {
    const p = `knobs[${idx}]`;
    if (!isPlainObject(k) || typeof k.id !== 'string' || !k.id) {
      fails.push({ field: `${p}.id`, msg: 'knob must have a string id', fix: `set ${p}.id` });
      return;
    }
    if (knobIds.has(k.id)) {
      fails.push({ field: `${p}.id`, msg: `duplicate knob id "${k.id}"`, fix: `make ${p}.id unique` });
    }
    knobIds.add(k.id);

    if (typeof k.bind !== 'string') {
      fails.push({ field: `${p}.bind`, msg: 'knob missing bind string', fix: `set ${p}.bind like "x[0]"` });
      return;
    }
    const m = /^(\w+)\[(\d+)\](?:\[(\d+)\])?$/.exec(k.bind);
    if (!m) {
      fails.push({ field: `${p}.bind`, msg: `invalid bind "${k.bind}"`, fix: 'use "name[row]" or "name[row][col]"' });
      return;
    }
    const [, name, rStr, cStr] = m;
    const row = Number(rStr);
    const col = cStr != null ? Number(cStr) : 0;
    const target = Object.hasOwn(spec.data, name) ? spec.data[name] : null;
    if (!target) {
      fails.push({ field: `${p}.bind`, msg: `knob "${k.id}" binds to missing data "${name}"`, fix: `add data.${name} or fix ${p}.bind` });
      return;
    }
    const mat = to2D(target);
    if (!mat || row < 0 || row >= mat.length || col < 0 || col >= mat[row].length) {
      const dims = mat ? `${mat.length}×${mat[0].length}` : 'invalid';
      fails.push({ field: `${p}.bind`, msg: `knob "${k.id}" cell ${k.bind} out of bounds (${dims})`, fix: `bind ${k.id} to an existing cell in data.${name}` });
    }
    if (typeof k.min !== 'number' || typeof k.max !== 'number' || !(k.min < k.max)) {
      fails.push({ field: `${p}.min`, msg: `knob "${k.id}" needs numeric min < max`, fix: `set min < max on knob "${k.id}"` });
    }
  });

  const requireObj = (objId, fieldPath) => {
    if (typeof objId !== 'string' || !objId) {
      fails.push({ field: fieldPath, msg: 'expected object id string', fix: 'pass a defined object id from objects' });
      return false;
    }
    if (!Object.hasOwn(objects, objId)) {
      fails.push({ field: fieldPath, msg: `unknown object "${objId}"`, fix: `add "${objId}" to objects or fix ${fieldPath}` });
      return false;
    }
    return true;
  };

  const checkArchBlock = (rawRef, label, fieldPath, requireBlock = false) => {
    if (typeof rawRef !== 'string' || !rawRef) {
      fails.push({ field: fieldPath, msg: `${label} needs "archId.blockId"`, fix: `pass an arch.block reference to ${label}` });
      return;
    }
    const [archId, blockId] = rawRef.split('.');
    if (!requireObj(archId, fieldPath)) return;
    if (requireBlock && !blockId) {
      fails.push({ field: fieldPath, msg: `${label} needs "archId.blockId"`, fix: `pass an arch.block reference to ${label}` });
      return;
    }
    if (blockId && Array.isArray(objects[archId].blocks)) {
      if (!objects[archId].blocks.some((blk) => blk && blk.id === blockId)) {
        fails.push({ field: fieldPath, msg: `unknown block "${blockId}" in arch "${archId}"`, fix: `use an existing block id on objects.${archId}.blocks` });
      }
    } else if (requireBlock) {
      fails.push({ field: fieldPath, msg: `object "${archId}" is not an arch with blocks`, fix: `reference an arch object with blocks in ${label}` });
    }
  };

  const checkShowEntries = (entries, fieldPath) => {
    if (!Array.isArray(entries)) return;
    entries.forEach((entry, idx) => {
      const ep = `${fieldPath}[${idx}]`;
      if (Array.isArray(entry)) {
        checkShowEntries(entry, ep);
        return;
      }
      if (typeof entry !== 'string') {
        fails.push({ field: ep, msg: 'row/show item must be an object id or operator string', fix: `use an object id or operator string at ${ep}` });
        return;
      }
      if (isOperatorToken(entry)) return;
      if (/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(entry) && !objects[entry]) {
        fails.push({ field: ep, msg: `unknown object "${entry}"`, fix: `define objects.${entry} or remove it from ${ep}` });
      }
    });
  };

  let hasOverview = false;
  let hasByHand = false;

  spec.beats.forEach((b, k) => {
    const bp = `beats[${k}]`;
    if (!isPlainObject(b)) {
      fails.push({ field: bp, msg: 'beat must be an object', fix: `make ${bp} an object` });
      return;
    }

    const labelText = [b.name, b.role, b.kind].filter((x) => typeof x === 'string').join(' ');
    if (LESSON_KEYS.spine.overviewWords.test(labelText)) hasOverview = true;
    if (LESSON_KEYS.spine.byHandWords.test(labelText)) hasByHand = true;

    if (b.shot !== undefined) {
      const shotArr = typeof b.shot === 'string' ? [b.shot] : Array.isArray(b.shot) ? b.shot : null;
      const shotKind = shotArr && (Array.isArray(shotArr[0]) ? shotArr[0][0] : shotArr[0]);
      if (LESSON_KEYS.spine.overviewShots.includes(shotKind)) hasOverview = true;
      if (LESSON_KEYS.spine.byHandShots.includes(shotKind)) hasByHand = true;
      if (!shotArr || shotArr.length === 0) {
        fails.push({ field: `${bp}.shot`, msg: 'shot must be a shot kind string or [kind, ...args]', fix: `use one of: ${LESSON_KEYS.shots.join(', ')}` });
      } else {
        const kind = shotArr[0];
        if (typeof kind !== 'string' || !LESSON_KEYS.shots.includes(kind)) {
          fails.push({ field: `${bp}.shot`, msg: `unknown shot "${kind}"`, fix: `use one of: ${LESSON_KEYS.shots.join(', ')}` });
        } else {
          switch (kind) {
            case 'wide':
            case 'pull':
              break;
            case 'dive':
            case 'rise':
              checkArchBlock(shotArr[1], kind, `${bp}.shot[1]`, true);
              break;
            case 'hero':
            case 'close':
              requireObj(shotArr[1], `${bp}.shot[1]`);
              break;
            case 'dock':
              requireObj(shotArr[1], `${bp}.shot[1]`);
              if (shotArr[2] !== 'left' && shotArr[2] !== 'right') {
                fails.push({ field: `${bp}.shot[2]`, msg: `dock side must be "left" or "right"`, fix: `set ${bp}.shot[2] to "left" or "right"` });
              }
              requireObj(shotArr[3], `${bp}.shot[3]`);
              break;
            case 'meet':
              requireObj(shotArr[1], `${bp}.shot[1]`);
              requireObj(shotArr[2], `${bp}.shot[2]`);
              break;
            case 'focus': {
              const okFocusObj = requireObj(shotArr[1], `${bp}.shot[1]`);
              if (shotArr[2] != null) {
                const part = shotArr[2];
                if (!isPlainObject(part)) {
                  fails.push({ field: `${bp}.shot[2]`, msg: 'focus part must be {row}, {col}, or {cell:[i,j]}', fix: 'pass {row}, {col}, or {cell:[i,j]}' });
                } else if (okFocusObj) {
                  const obj = objects[shotArr[1]];
                  const mat = obj.of ? vals[obj.of] : null;
                  if (part.row === undefined && part.col === undefined && part.cell === undefined) {
                    fails.push({ field: `${bp}.shot[2]`, msg: 'focus part must specify row, col, or cell', fix: 'pass {row}, {col}, or {cell:[i,j]}' });
                  } else if (Array.isArray(mat) && Array.isArray(mat[0])) {
                    const n = mat.length;
                    const m = mat[0].length;
                    if (obj.kind === 'bars') {
                      if (part.col !== undefined || part.cell !== undefined) {
                        fails.push({ field: `${bp}.shot[2]`, msg: `focus part out of range (${n} x ${m}): bars only supports {row}`, fix: 'use { row: i } when focusing a bars object' });
                      }
                      if (part.row !== undefined) {
                        const barLen = n * m;
                        if (typeof part.row !== 'number' || !Number.isInteger(part.row) || part.row < 0 || part.row >= barLen) {
                          fails.push({ field: `${bp}.shot[2]`, msg: `focus part out of range (${n} x ${m})`, fix: `use row in 0..${barLen - 1}` });
                        }
                      }
                    } else {
                      if (part.row !== undefined && (typeof part.row !== 'number' || !Number.isInteger(part.row) || part.row < 0 || part.row >= n)) {
                        fails.push({ field: `${bp}.shot[2]`, msg: `focus part out of range (${n} x ${m})`, fix: `use row in 0..${n - 1}` });
                      }
                      if (part.col !== undefined && (typeof part.col !== 'number' || !Number.isInteger(part.col) || part.col < 0 || part.col >= m)) {
                        fails.push({ field: `${bp}.shot[2]`, msg: `focus part out of range (${n} x ${m})`, fix: `use col in 0..${m - 1}` });
                      }
                      if (part.cell !== undefined) {
                        const okCell = Array.isArray(part.cell) && part.cell.length === 2
                          && Number.isInteger(part.cell[0]) && Number.isInteger(part.cell[1])
                          && part.cell[0] >= 0 && part.cell[0] < n
                          && part.cell[1] >= 0 && part.cell[1] < m;
                        if (!okCell) {
                          fails.push({ field: `${bp}.shot[2]`, msg: `focus part out of range (${n} x ${m})`, fix: `use cell [i, j] inside ${n} x ${m}` });
                        }
                      }
                    }
                  } else if (!obj.of || !opOuts.has(obj.of)) {
                    fails.push({ field: `${bp}.shot[2]`, msg: 'focus part out of range (0 x 0)', fix: 'focus with a part requires a tensor or bars object with data' });
                  }
                }
              }
              break;
            }
            case 'stage': {
              const items = shotArr[1];
              if (!Array.isArray(items)) {
                fails.push({ field: `${bp}.shot[1]`, msg: 'stage shot needs an items array', fix: `pass an array of object ids/operators to ${bp}.shot[1]` });
              } else {
                items.forEach((item, idx) => {
                  const ip = `${bp}.shot[1][${idx}]`;
                  if (typeof item === 'string') {
                    if (item !== '|' && !objects[item] && !isStageOperator(item)) {
                      fails.push({ field: ip, msg: `unknown object or operator ${item}`, fix: `define objects.${item} or use a valid operator` });
                    }
                  } else if (isPlainObject(item)) {
                    requireObj(item.id, `${ip}.id`);
                    if (item.s !== undefined) {
                      if (typeof item.s !== 'number' || !Number.isFinite(item.s)) {
                        fails.push({
                          field: `${ip}.s`,
                          msg: `stage item ${item.id} s must be a finite number`,
                          fix: `set ${ip}.s to a number >= ${LESSON_KEYS.limits.stageMinScale}`,
                        });
                      } else if (item.s < LESSON_KEYS.limits.stageMinScale) {
                        fails.push({
                          field: `${ip}.s`,
                          msg: `stage item ${item.id} s ${item.s} is under the text floor ${LESSON_KEYS.limits.stageMinScale}`,
                          fix: `set ${ip}.s to at least ${LESSON_KEYS.limits.stageMinScale}`,
                        });
                      }
                    }
                  } else {
                    fails.push({ field: ip, msg: 'stage item must be an object id, operator, or {id, ...}', fix: `fix item at ${ip}` });
                  }
                });
              }
              if (isPlainObject(shotArr[2]) && typeof shotArr[2].dock === 'string') {
                requireObj(shotArr[2].dock, `${bp}.shot[2].dock`);
              }
              break;
            }
            default:
          }
        }
      }
    } else if (strictV8) {
      fails.push({
        field: `${bp}.shot`,
        msg: 'missing v8 shot on beat (required under --strict-v8)',
        fix: 'add shot: "wide" | ["hero", id] | ["stage", [...]] | ["focus", ...] | ["dive", ...] | ["rise", ...]',
      });
    }

    // Layout / object placement checks (supports round 1 row/at AND round 2 layout/show/below/side/hero).
    if (typeof b.layout === 'string') {
      if (!LESSON_KEYS.layouts.includes(b.layout)) {
        fails.push({ field: `${bp}.layout`, msg: `unknown layout "${b.layout}"`, fix: `use one of: ${LESSON_KEYS.layouts.join(', ')}` });
      }
    } else if (isPlainObject(b.layout)) {
      for (const slotKey of LESSON_KEYS.layoutSlotKeys) {
        const val = b.layout[slotKey];
        if (typeof val === 'string' && val !== 'none' && !isOperatorToken(val)) {
          requireObj(val, `${bp}.layout.${slotKey}`);
        } else if (Array.isArray(val)) {
          checkShowEntries(val, `${bp}.layout.${slotKey}`);
        }
      }
    }
    if (hasShots || strictV8) {
      for (const bk of DEPRECATED_V2_BEAT_KEYS) {
        if (b[bk] !== undefined) {
          pushCompat({
            field: `${bp}.${bk}`,
            msg: `retired v2 board key "${bk}" used instead of v8 shot`,
            fix: 'use shot: "wide" | ["hero", id] | ["stage", [...]] | ["focus", ...]',
          });
        }
      }
    }

    if (b.show !== undefined) checkShowEntries(b.show, `${bp}.show`);
    if (b.below !== undefined) checkShowEntries(b.below, `${bp}.below`);
    if (typeof b.side === 'string') requireObj(b.side, `${bp}.side`);
    if (typeof b.hero === 'string') requireObj(b.hero, `${bp}.hero`);
    if (b.row && Array.isArray(b.row.items)) checkShowEntries(b.row.items, `${bp}.row.items`);
    if (Array.isArray(b.row)) checkShowEntries(b.row, `${bp}.row`);

    if (isPlainObject(b.at)) {
      for (const objId of Object.keys(b.at)) {
        if (objects[objId]?.kind === 'arch') hasOverview = true;
        requireObj(objId, `${bp}.at.${objId}`);
      }
    }
    if (Array.isArray(b.show)) {
      for (const item of b.show) {
        if (typeof item === 'string' && objects[item]?.kind === 'arch') hasOverview = true;
      }
    }

    // Word caps + typed derived numbers.
    if (typeof b.q === 'string') {
      const wc = countWords(b.q);
      if (wc > LESSON_KEYS.limits.qWords) {
        fails.push({ field: `${bp}.q`, msg: `question has ${wc} words (max ${LESSON_KEYS.limits.qWords})`, fix: `trim ${bp}.q to ${LESSON_KEYS.limits.qWords} words or fewer` });
      }
      for (const hit of collectTypedDerivedNumbers(b.q, derived)) {
        fails.push({ field: `${bp}.q`, msg: `typed derived number ${hit.raw} (computed as ${hit.label})`, fix: `replace ${hit.raw} with a {{placeholder}} or remove the computed number` });
      }
    }

    if (b.qStyle !== undefined && (typeof b.qStyle !== 'string' || !LESSON_KEYS.qStyles.includes(b.qStyle))) {
      fails.push({
        field: `${bp}.qStyle`,
        msg: `qStyle ${b.qStyle} must be 'bubble' or 'pause'`,
        fix: `set ${bp}.qStyle to 'bubble' or 'pause'`,
      });
    }

    const sayText = Array.isArray(b.say) ? b.say.join(' ') : b.say;
    if (typeof sayText === 'string') {
      const wc = countWords(sayText);
      if (wc > LESSON_KEYS.limits.sayWords) {
        fails.push({ field: `${bp}.say`, msg: `say line has ${wc} words (max ${LESSON_KEYS.limits.sayWords})`, fix: `trim ${bp}.say to ${LESSON_KEYS.limits.sayWords} words or fewer` });
      }
      if (sayText.length > LESSON_KEYS.limits.sayChars) {
        warns.push({ field: `${bp}.say`, msg: 'say text is >78 chars and may wrap beyond 2 lines on narrow viewports', fix: `shorten ${bp}.say to <= ${LESSON_KEYS.limits.sayChars} characters` });
      }
      for (const hit of collectTypedDerivedNumbers(sayText, derived)) {
        fails.push({ field: `${bp}.say`, msg: `typed derived number ${hit.raw} (computed as ${hit.label})`, fix: `replace ${hit.raw} with a {{placeholder}} or remove the computed number` });
      }
    }

    const narrationText = Array.isArray(b.narration) ? b.narration.join(' ') : b.narration;
    if (typeof narrationText === 'string') {
      const nwc = countSpokenWords(narrationText);
      if (nwc > LESSON_KEYS.limits.narrationMaxFail) {
        fails.push({
          field: `${bp}.narration`,
          msg: `narration has ${nwc} spoken words (max ${LESSON_KEYS.limits.narrationMaxFail}; target 30–65)`,
          fix: `split or tighten ${bp}.narration to 30–65 spoken words (<= ${LESSON_KEYS.limits.narrationMaxFail})`,
        });
      } else if (nwc > LESSON_KEYS.limits.narrationMaxWarn) {
        warns.push({
          field: `${bp}.narration`,
          msg: `narration has ${nwc} spoken words (target 30–65; over ${LESSON_KEYS.limits.narrationMaxWarn} may drag)`,
          fix: `trim ${bp}.narration toward 30–65 spoken words`,
        });
      } else if (nwc > 0 && nwc < LESSON_KEYS.limits.narrationMinWarn) {
        warns.push({
          field: `${bp}.narration`,
          msg: `narration has ${nwc} spoken words (target 30–65; under ${LESSON_KEYS.limits.narrationMinWarn} may feel rushed)`,
          fix: `expand ${bp}.narration to 30–65 spoken words covering context, what, why, and meaning`,
        });
      }
      for (const hit of collectTypedDerivedNumbers(narrationText, derived)) {
        fails.push({ field: `${bp}.narration`, msg: `typed derived number ${hit.raw} (computed as ${hit.label})`, fix: `replace ${hit.raw} with a {key.path} placeholder or remove the computed number` });
      }
      if (isPlainObject(spec.numbers)) {
        const cleanNarr = stripPauseTags(narrationText);
        const phRe = /\{\{\s*([A-Za-z_][A-Za-z0-9_.-]*)\s*\}\}|\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g;
        for (const m of cleanNarr.matchAll(phRe)) {
          const keyPath = m[1] || m[2];
          if (!m[1]) {
            const before = cleanNarr.slice(0, m.index);
            if (/(?:\\[A-Za-z]+|[_^]|})$/.test(before)) continue;
          }
          let cur = spec.numbers;
          let found = true;
          for (const seg of keyPath.split('.')) {
            if (cur == null || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, seg)) {
              found = false;
              break;
            }
            cur = cur[seg];
          }
          if (!found) {
            fails.push({
              field: `${bp}.narration`,
              msg: `unresolved numbers placeholder {${keyPath}}`,
              fix: `define ${keyPath} in numbers.json or fix the placeholder path`,
            });
          }
        }
      }
    }

    if (isPlainObject(b.think) && b.think.at !== undefined) {
      if (typeof b.think.at !== 'string' || !Object.prototype.hasOwnProperty.call(objects, b.think.at)) {
        fails.push({
          field: `${bp}.think.at`,
          msg: `think.at ${b.think.at} is not an object`,
          fix: `set ${bp}.think.at to an object id from objects`,
        });
      }
    }

    for (const th of extractThinkTexts(b)) {
      const wc = countWords(th.text);
      if (wc > LESSON_KEYS.limits.thinkWords) {
        fails.push({ field: `${bp}.${th.field}`, msg: `think question has ${wc} words (max ${LESSON_KEYS.limits.thinkWords})`, fix: `trim ${bp}.${th.field} to ${LESSON_KEYS.limits.thinkWords} words or fewer` });
      }
      for (const hit of collectTypedDerivedNumbers(th.text, derived)) {
        fails.push({ field: `${bp}.${th.field}`, msg: `typed derived number ${hit.raw} (computed as ${hit.label})`, fix: `replace ${hit.raw} with a {{placeholder}} or remove the computed number` });
      }
    }

    // Beat knobs count + verb validation.
    const usedKnobs = new Set();
    if (Array.isArray(b.knobs)) {
      b.knobs.forEach((kid, idx) => {
        if (typeof kid !== 'string' || !knobIds.has(kid)) {
          fails.push({ field: `${bp}.knobs[${idx}]`, msg: `unknown knob "${kid}"`, fix: `add knob "${kid}" to knobs or fix ${bp}.knobs` });
        } else {
          usedKnobs.add(kid);
        }
      });
    }

    if (b.do !== undefined && !Array.isArray(b.do)) {
      fails.push({
        field: `${bp}.do`,
        msg: 'do must be an array of [verb, ...args] steps',
        fix: `set ${bp}.do to an array of [verb, ...args]`,
      });
    }
    if (Array.isArray(b.do)) {
      b.do.forEach((raw, sIdx) => {
        const sp = `${bp}.do[${sIdx}]`;
        if (!Array.isArray(raw) || typeof raw[0] !== 'string') {
          fails.push({ field: sp, msg: 'step must be [verb, ...args]', fix: `write ${sp} as [verb, ...args]` });
          return;
        }
        const args = raw.slice(1);
        const last = args[args.length - 1];
        const opt = isPlainObject(last) ? args.pop() : {};
        const verb = raw[0];
        const rule = Object.hasOwn(LESSON_KEYS.verbs, verb) ? LESSON_KEYS.verbs[verb] : null;
        if (!rule) {
          fails.push({ field: sp, msg: `unknown verb "${verb}"`, fix: `use a known verb: ${Object.keys(LESSON_KEYS.verbs).join(', ')}` });
          return;
        }

        if (LESSON_KEYS.spine.overviewVerbs.includes(verb)) hasOverview = true;
        if (LESSON_KEYS.spine.byHandVerbs.includes(verb)) hasByHand = true;
        if ((hasShots || strictV8) && DEPRECATED_V2_VERBS.has(verb)) {
          pushCompat({
            field: sp,
            msg: `deprecated v2 verb "${verb}" used instead of v8 shot + calc`,
            fix: 'use v8 shot ("wide" / ["dive", ...] / ["stage", ...]) + ["calc", outId]',
          });
        }

        if (rule.idsArg != null && args[rule.idsArg] !== undefined) {
          const list = Array.isArray(args[rule.idsArg]) ? args[rule.idsArg] : [args[rule.idsArg]];
          list.forEach((idRef, i) => requireObj(idRef, `${sp}[${rule.idsArg + 1}]${Array.isArray(args[rule.idsArg]) ? `[${i}]` : ''}`));
        }
        if (rule.archArg != null) {
          checkArchBlock(args[rule.archArg], verb, `${sp}[1]`, false);
        }
        if (rule.idArg != null) requireObj(args[rule.idArg], `${sp}[${rule.idArg + 1}]`);
        if (rule.idArg2 != null && args[rule.idArg2] !== undefined) requireObj(args[rule.idArg2], `${sp}[${rule.idArg2 + 1}]`);
        if (rule.rowOrIdArg != null) {
          const arg0 = args[rule.rowOrIdArg];
          if (typeof arg0 === 'string') {
            requireObj(arg0, `${sp}[1]`);
          } else if (typeof arg0 === 'number' && wRows != null && (!Number.isInteger(arg0) || arg0 < 0 || arg0 >= wRows)) {
            fails.push({ field: `${sp}[1]`, msg: `row index ${arg0} out of range (0..${wRows - 1})`, fix: `use row index 0..${wRows - 1}` });
          }
        }
        if (rule.rowIdxArg != null) {
          const rowIdx = args[rule.rowIdxArg];
          if (typeof rowIdx !== 'number' || !Number.isInteger(rowIdx) || rowIdx < 0 || (wRows != null && rowIdx >= wRows)) {
            fails.push({ field: `${sp}[1]`, msg: `invalid row index ${JSON.stringify(rowIdx)}`, fix: `use an integer row index${wRows != null ? ` in 0..${wRows - 1}` : ''}` });
          }
        }
        if (rule.knobArg != null) {
          const kid = args[rule.knobArg];
          if (typeof kid !== 'string' || !knobIds.has(kid)) {
            fails.push({ field: `${sp}[1]`, msg: `unknown knob "${kid}"`, fix: `define "${kid}" in knobs or fix ${sp}[1]` });
          } else {
            usedKnobs.add(kid);
          }
        }
        if (Array.isArray(rule.optObjectKeys)) {
          for (const ok of rule.optObjectKeys) {
            if (typeof opt[ok] === 'string') requireObj(opt[ok], `${sp}.${ok}`);
          }
        }
        if (verb === 'calc') {
          const targetId = args[0];
          const targetObj = typeof targetId === 'string' ? objects[targetId] : null;
          if (targetObj && (!targetObj.of || !opOuts.has(targetObj.of))) {
            const ofName = targetObj.of || targetId;
            fails.push({
              field: `${sp}[1]`,
              msg: `calc target ${targetId} is not made by an op`,
              fix: `add an op with out: ${ofName}, or calc another object`,
            });
          }
          if (opt.style !== undefined && (typeof opt.style !== 'string' || !LESSON_KEYS.calcStyles.includes(opt.style))) {
            fails.push({
              field: `${sp}.style`,
              msg: `unknown calc style "${opt.style}"`,
              fix: `use one of: ${LESSON_KEYS.calcStyles.join(', ')}`,
            });
          }
        }
      });
    }

    if (usedKnobs.size > LESSON_KEYS.limits.maxKnobsPerBeat) {
      fails.push({
        field: `${bp}.knobs`,
        msg: `${usedKnobs.size} knobs used in beat "${b.name || k + 1}" (max ${LESSON_KEYS.limits.maxKnobsPerBeat})`,
        fix: `use at most ${LESSON_KEYS.limits.maxKnobsPerBeat} knobs per beat`,
      });
    }
  });

  // V4 stacked-fraction rule on every math/TeX field (objects, knobs, beats, rows, ...).
  collectSlashFractionFails(spec, '', fails);

  // Spine warnings (never fail).
  if (!hasOverview) {
    warns.push({ field: 'spine', msg: 'missing overview beat', fix: 'add an overview beat with shot: "wide" (arch block) or name "overview"' });
  }
  if (!hasByHand) {
    warns.push({ field: 'spine', msg: 'missing by-hand beat', fix: 'add a by-hand beat with ["calc", outId], shot: ["close", ...], or name "by hand"' });
  }
  const lastBeat = spec.beats[spec.beats.length - 1];
  const lastHasQ = (isPlainObject(lastBeat) && typeof lastBeat.q === 'string' && lastBeat.q.includes('?'))
    || (isPlainObject(lastBeat) && extractThinkTexts(lastBeat).some((t) => t.text.includes('?')))
    || (typeof spec.next === 'string' && spec.next.includes('?'));
  if (!lastHasQ) {
    warns.push({ field: 'spine', msg: 'missing closing question on last beat', fix: 'end the last beat with a question containing "?"' });
  }

  return { ok: fails.length === 0, id, fails, warns };
}

export function formatLintLines(res) {
  const lines = [];
  for (const w of res.warns || []) lines.push(`WARN ${w.field} | ${w.msg} | fix: ${w.fix}`);
  for (const f of res.fails || []) lines.push(`FAIL ${f.field} | ${f.msg} | fix: ${f.fix}`);
  if (res.ok) lines.push(`OK ${res.id}`);
  return lines;
}

export function runLessonLint(fileArg, flags = {}) {
  if (!fileArg) {
    console.log('usage: ink lesson lint <lesson.js|lesson.json> [--strict-v8]');
    return 1;
  }
  const loaded = loadLessonInput(fileArg);
  if (!loaded.ok) {
    console.log(`FAIL ${loaded.field} | ${loaded.msg} | fix: ${loaded.fix}`);
    return 1;
  }
  const strictV8 = Boolean(flags && (flags['strict-v8'] || flags.strictV8));
  const res = lintLesson(loaded.spec, { strictV8 });
  for (const line of formatLintLines(res)) console.log(line);
  return res.ok ? 0 : 1;
}
