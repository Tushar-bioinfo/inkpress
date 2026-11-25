# `ink-catalog.mjs` Verification & Token/Latency Report

Zero-Chrome progressive-disclosure authoring CLI (`gemini-v1/tools-prototype/ink-catalog.mjs`) built to [gemini-v1/research/token-agent-audit.md](../research/token-agent-audit.md) Section 5. Exposes both core repository primitives (`cli/kit.mjs`, `engine/parts.js`, `engine/tiles*.js`, `engine/detail-*.js`, `engine/lmath.js`, `forms/*.js`, `patterns/*.js`, `lessons/*.js`) and the prototype expansions (`library-expansion/parts-ext.js`, `library-expansion/tiles-ext.js`, `motion-lab/effects-ext.js`) in a read-only harness (zero modifications to tracked repo files).

> `--scaffold` defaults `--out` to `gemini-v1/scratch/` when omitted; all verification runs below passed `--out /tmp/ink-catalog-demo-test` so `gemini-v1/` stayed restricted to `{library-expansion,motion-lab,tools-prototype}/`.

---

## 1. Baseline Reference Corpus vs Progressive Discovery

Measured file byte sizes (`~Math.ceil(bytes/4)` token estimate) of the static docs/source corpus an agent would otherwise read without `ink-catalog.mjs`:

| Reference File | Size (Bytes) | Est. Tokens (~bytes/4) |
| --- | ---: | ---: |
| `DESIGN.md` | 10,604 B | ~2,651 tok |
| `ENGINE.md` | 18,508 B | ~4,627 tok |
| `cli/kit.mjs` | 23,470 B | ~5,868 tok |
| `engine/parts.js` | 18,978 B | ~4,745 tok |
| `engine/tiles.js` | 3,427 B | ~857 tok |
| `engine/tiles-core.js` | 44,694 B | ~11,174 tok |
| `engine/lmath.js` | 6,374 B | ~1,594 tok |
| **Total core ref subset** | **126,055 B** | **~31,514 tok** |

By contrast, an `--intent ... --compact` -> `--inspect ... --compact` -> `--scaffold ... --compact` -> `--budget-check ... --compact` authoring pass consumes ~228–317 tokens total (~99% smaller than loading the static ref subset above).

---

## 2. CLI Verification Matrix (36 Executed Commands)

Every measurement below comes directly from running `node gemini-v1/tools-prototype/ink-catalog.mjs ...` via `child_process.spawnSync` (`wallMs` includes cold Node.js ESM startup; internal `elapsedMs` is printed in human mode).

### Mode 1: `--intent`

| Case | Flags | Exit | Output Size | Est. Tokens | Cold `spawnSync` Wall | Internal `elapsedMs` |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `intent-bayes-compact` | `--intent "bayesian prior posterior update" --compact` | `0` | 416 B | ~104 tok | 1254.9 ms* | — |
| `intent-transformer-compact` | `--intent "transformer attention encoder" --compact` | `0` | 383 B | ~96 tok | 173.4 ms | — |
| `intent-eig-compact` | `--intent "eigenvalue shear basis determinant" --compact` | `0` | 411 B | ~103 tok | 194.6 ms | — |
| `intent-gene-compact` | `--intent "gene toggle repressor circuit" --compact` | `0` | 409 B | ~103 tok | 257.6 ms | — |
| `intent-human` | `--intent "bayesian prior posterior update"` | `0` | 279 B | ~70 tok | 168.0 ms | `74.75 ms` (`99.07 ms` in repeat run) |

*\*First cold spawn in sequence before OS page-cache warmup.*

Sample `--intent` compact output (`intent-transformer-compact`):
```json
{"ok":true,"intent":{"op":"sequence","in":"parts","surface":"figure","mode":"standard"},"top":{"rung":1,"kind":"recipe","id":"next-word","form":"blocks","pattern":"build-up","comps":["timed","static"],"use":"Next-word transformer step: token embeddings mix through caus..."},"alts":[{"kind":"ext-tile","id":"attention","inspect":"tile:attention"},{"kind":"pair","inspect":"blocks"}]}
```

Sample `--intent` human output (`intent-human`):
```text
INTENT: op=distribute in=groups surface=figure mode=standard
TOP [rung 1]: recipe bayes-path — Follow one branch of a test tree: the chance of ill and positive is the product along it.
ALT: ext-part bayesSquare (part:bayesSquare)
ALT: ext-cut condCrop (cut:condCrop)
(74.75 ms)
```

### Mode 2: `--list`

| Case | Command Tail | Exit | Output Size | Est. Tokens | Cold `spawnSync` Wall | Internal `elapsedMs` |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `list-parts-compact` | `--list parts --compact` | `0` | 6,602 B | ~1,651 tok | 616.4 ms | — |
| `list-tiles-compact` | `--list tiles --compact` | `0` | 7,537 B | ~1,885 tok | 161.6 ms | — |
| `list-cuts-compact` | `--list cuts --compact` | `0` | 2,173 B | ~544 tok | 112.8 ms | `4.92 ms` (human) |
| `list-fx-compact` | `--list fx --compact` | `0` | 1,766 B | ~442 tok | 102.7 ms | `3.79 ms` (human) |
| `list-forms-compact` | `--list forms --compact` | `0` | 2,726 B | ~682 tok | 141.9 ms | — |
| `list-patterns-compact` | `--list patterns --compact` | `0` | 822 B | ~206 tok | 151.9 ms | — |
| `list-lessons-compact` | `--list lessons --compact` | `0` | 628 B | ~157 tok | 115.8 ms | — |
| `list-all-compact` | `--list all --compact` | `0` | 709 B | ~178 tok | 221.5 ms | `83.45 ms` (human) |

Sample `--list all --compact` output:
```json
{"ok":true,"category":"all","parts":39,"tiles":32,"cuts":14,"fx":15,"forms":["blocks","dist","equation","flow","matrix","plot","scale","table","tree","vectors","whole"],"patterns":["break-it","build-up","compare-two","follow-one","one-driver","worked-calc","tour"],"lessons":["dense-layer","parts-demo","softmax"],"extParts":["bayesSquare","phasePlane","geneCircuit","receptivePatch","urn","rocDial","basisFrame","splitTree"],"extTiles":["dist","attention","conf2x2","gradField","kernel","hist"],"extCutsFx":["Ink.fx.texMorph","Ink.fx.pulseCascade","Ink.fx.basisShear","Ink.fx.residualSquare","Ink.fx.ghostTrail","Ink.fx.bluntArrow","Ink.cuts.dualSync","Ink.cuts.sweep","Ink.cuts.condCrop","Ink.cuts.ponder"]}
```

### Mode 3: `--inspect`

| Case | Command Tail | Exit | Output Size | Est. Tokens | Cold `spawnSync` Wall | Internal `elapsedMs` |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `inspect-part-bayesSquare` | `--inspect part:bayesSquare --compact` | `0` | 292 B | ~73 tok | 199.0 ms | `99.33 ms` (human) |
| `inspect-tile-attention` | `--inspect tile:attention --compact` | `0` | 284 B | ~71 tok | 198.9 ms | — |
| `inspect-cut-dualSync` | `--inspect cut:dualSync --compact` | `0` | 270 B | ~68 tok | 100.5 ms | `6.16 ms`–`7.64 ms` (human) |
| `inspect-fx-texMorph` | `--inspect fx:texMorph --compact` | `0` | 252 B | ~63 tok | 99.2 ms | — |
| `inspect-form-matrix` | `--inspect matrix --compact` | `0` | 494 B | ~124 tok | 235.8 ms | — |
| `inspect-object-tensor` | `--inspect tensor --compact` | `0` | 41 B | ~11 tok | 235.4 ms | — |
| `inspect-pattern-one-driver` | `--inspect one-driver --compact` | `0` | 235 B | ~59 tok | 227.6 ms | — |
| `inspect-detail-net` | `--inspect detail:net --compact` | `0` | 268 B | ~67 tok | 109.4 ms | — |
| `inspect-op-softmax` | `--inspect op:softmax --compact` | `0` | 108 B | ~27 tok | 105.6 ms | — |
| `inspect-op-matvec` | `--inspect op:matvec --compact` | `0` | 78 B | ~20 tok | 107.3 ms | — |
| `inspect-lesson-softmax` | `--inspect lesson:softmax --compact` | `0` | 226 B | ~57 tok | 134.2 ms | — |
| `inspect-slot` | `--inspect slot --compact` | `0` | 556 B | ~139 tok | 102.7 ms | — |
| `inspect-tour` | `--inspect tour --compact` | `0` | 250 B | ~63 tok | 106.0 ms | — |
| `inspect-unknown` | `--inspect no-such-item-xyz --compact` | `1` | 67 B | ~17 tok | 197.1 ms | — |

Note on speed: fast-path lookups (`--list cuts`, `--list fx`, `--inspect cut:*`, `--inspect fx:*`, `--inspect detail:*`, `--inspect op:*`, `--inspect lesson:*`, `--inspect slot|tour`) skip `loadKit()` VM evaluation and execute in **3.8–7.6 ms internally** (~100–134 ms total subprocess spawn including Node ESM startup). Full-kit paths (`--intent`, `--inspect part:*`, `--scaffold slot`, `--budget-check`) run `loadKit()` in **57.7–99.3 ms internally** (~148–258 ms warm subprocess wall time).

### Mode 4: `--scaffold`

| Case | Command Tail | Exit | Output Size | Est. Tokens | Cold `spawnSync` Wall | Internal `elapsedMs` |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `scaffold-slot` | `--scaffold slot --name demo-bayes --pattern one-driver --out /tmp/ink-catalog-demo-test --compact --force` | `0` | 250 B | ~63 tok | 148.1 ms | `61.81 ms` (human repeat) |
| `scaffold-film` | `--scaffold film --name demo-film --ops pick,mul,map --out /tmp/ink-catalog-demo-test/demo-film.js --compact --force` | `0` | 238 B | ~60 tok | 119.2 ms | — |

Scaffolded slot output:
```json
{"ok":true,"scaffold":"slot","id":"demo-bayes","files":["/tmp/ink-catalog-demo-test/demo-bayes.json","/tmp/ink-catalog-demo-test/demo-bayes.slot.js"],"verified":{"resolve":"OK","pattern":"one-driver"},"editTargets":["data","params","compute","draw"]}
```

Scaffolded film output:
```json
{"ok":true,"scaffold":"film","id":"demo-film","files":["/tmp/ink-catalog-demo-test/demo-film.js"],"verified":{"lint":"OK","warns":0,"beats":4,"ops":["pick","pick","mul"]},"editTargets":["data","ops","objects","beats[*].say","beats[*].q"]}
```

### Mode 5: `--budget-check` & Exit Codes / Parser Safety

| Case | Command Tail | Exit | Output Size | Est. Tokens | Cold `spawnSync` Wall | Internal `elapsedMs` |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `budget-ok-slot` | `--budget-check /tmp/ink-catalog-demo-test/demo-bayes.json --compact` | `0` | 110 B | ~28 tok | 183.5 ms | `57.71 ms`–`66.99 ms` (human) |
| `budget-ok-film` | `--budget-check /tmp/ink-catalog-demo-test/demo-film.js --compact` | `0` | 151 B | ~38 tok | 120.9 ms | — |
| `budget-fail-fig` | `--budget-check /tmp/ink-catalog-demo-test/bad-fig.json --compact` | `2` | 1,593 B | ~399 tok | 161.8 ms | — |
| `budget-fail-film` | `--budget-check /tmp/ink-catalog-demo-test/bad-v2-film.js --compact` | `2` | 1,404 B | ~351 tok | 146.8 ms | — |
| `unknown-flag` | `--list cuts --bogus-flag --compact` | `0` | 2,203 B | ~551 tok | 124.2 ms | — |
| `missing-flag-val` | `--inspect` | `1` | 54 B | ~14 tok | 127.3 ms | — |

Failing film check output (`bad-v2-film.js`, exit `2`): catches `LESSON_LINT`, `V2_LEGACY_KEYS` (`objects.m.rows`, `dotUnroll`), and `TENSOR_DIM_CAP` (`data.M` is `5x5`, exceeding `4x4` cap):
```json
{"ok":false,"status":"FAIL","kind":"film","id":"bad-v2","metrics":{"bytes":367,"estTokens":92,"beats":1,"maxMatrix":[5,5],"maxVector":0},"issues":[{"severity":"FAIL","code":"LESSON_LINT","field":"ops[0].out","msg":"op must have a string out key","fix":"set ops[0].out"},{"severity":"FAIL","code":"LESSON_LINT","field":"ops[0].fn","msg":"unknown op fn \"matmul\"","fix":"use one of: matvec, add, sub, mul, div, map, sum, dot, pick"},{"severity":"FAIL","code":"LESSON_LINT","field":"beats[0].do[0][1]","msg":"invalid row index \"m\"","fix":"use an integer row index"},{"severity":"WARN","code":"LESSON_LINT","field":"spine","msg":"missing overview beat","fix":"add an overview beat with an arch block or zoomIn/zoomOut"},{"severity":"WARN","code":"LESSON_LINT","field":"spine","msg":"missing closing question on last beat","fix":"end the last beat with a question containing \"?\""},{"severity":"FAIL","code":"V2_LEGACY_KEYS","field":"objects.m.rows","msg":"deprecated v2 tensor key \"rows\" is ignored in v8 film shots","fix":"replace rows/rowRole/cols/colRole with rowTex / colTex"},{"severity":"FAIL","code":"V2_LEGACY_KEYS","field":"beats[0].do","msg":"retired v2 verb \"dotUnroll\" used in beat","fix":"use v8 shot + [\"calc\", outId]"},{"severity":"FAIL","code":"TENSOR_DIM_CAP","field":"data.M","msg":"matrix M is 5x5 (exceeds 4x4 cap)","fix":"shrink toy matrix data.M to <= 4 rows and <= 4 cols"}]}
```

`unknown-flag` safely treats `--bogus-flag` as a standalone unknown boolean instead of swallowing `--compact`, recording `"unknownFlags":["bogus-flag"]` and exiting `0`. Missing required flag value (`--inspect`) prints `{"ok":false,"error":"flag --inspect requires a value"}` and exits `1`.
