# State: Integration & Pack (`integration`)

- **Thread:** `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-orchestrators:3`
- **Owned Paths:** `dist/inkpress/**`, `tools/pack.mjs`, `tools/studio-guard.mjs`, `test/studio-guard.test.mjs`, `test/profile-rw.test.mjs`, `test/video-cli.test.mjs`, `test/class-shell-l3.test.mjs`, `docs/branch1/STUDIO-LEDGER.md`, `docs/branch1/STUDIO-STATE.json`, `docs/branch1/state/*.md`.
- **Completed:**
  - Legacy drain complete (`integ-fix` + `team2-v3`, zero `engine/type.css` conflict); `legacyInFlight: []`.
  - Team 1 synced `plugin-video/` (`22/22`); Team 2 fixed `matrix-heat` `textBackdrop` via `DATA_OBJECT_CRAYON_ROLES` (`SCOPE_OK`).
  - `node tools/pack.mjs` clean (`282` files, `5.5 MB`, 5 skills); all **38/38** test files green (`0` failures; post-fix targeted `50/50`).
  - Studio v2 governance upgrade: `check-orchestrator` (`team1`/`team2`/`team3`) + `auditSincePosition`, Rule #3 direct-to-user `create_threads`, `workerRouting`, `computeBudget` (`--test-concurrency=6` Node, `INKPRESS_MAX_BROWSERS=3..4` + `--test-concurrency=3..4` Chrome, `>= 2 GiB` free RAM).
  - Persisted **Standing Plugin Optimal-Writing Standard** (ALL plugin files, old & new: single-source, tight, generalizing, replace/tighten in place, zero quality/signal loss) into `STUDIO-LEDGER.md`, `STUDIO-STATE.json`, and `tools/studio-guard.mjs` (`rotate-payload`).
- **Packed Doc Size Deltas (`dist/inkpress/`, `282` files, `5.4 MB`, 12 plugin docs `187,569 B -> 110,591 B`, `-76,978 B` / `-41.0%`):**
  - `ink-video/SKILL.md`: `14,873 -> 5,382 B` (`-63.8%`) · `ink-video/TEACH-VIDEO.md`: `52,681 -> 20,190 B` (`-61.7%`)
  - `_kit/docs/ENGINE.md`: `41,722 -> 19,757 B` (`-52.6%`) · `_kit/docs/DESIGN.md`: `42,841 -> 29,316 B` (`-31.6%`)
  - `ink/SKILL.md`: `8,474 -> 8,351 B` · `ink/HOSTS.md`: `1,693 B` · `README.md`: `1,117 -> 1,111 B`
  - `ink-audio/SKILL.md`: `5,462 -> 5,494 B` · `ink-audio/AUDIO-GUIDE.md`: `2,627 B`
  - `ink-lesson/SKILL.md`: `5,759 -> 6,167 B` · `ink-lesson/TEACH.md`: `4,923 -> 5,095 B` · `ink-motion/SKILL.md`: `5,397 -> 5,408 B`
- **Verification & Gates:**
  - **38/38** test files green (`0` failures); `LEDGER_OK`, `DELEGATOR_CLEAN`, `ORCHESTRATOR_CLEAN` (`team1`/`team2`/`team3`).
  - **Gate A (`t-basics` `s03.0a1..s03.b2`):** `/tmp/inkpress-gate-a-t-basics/out/clip.mp4` (`184.0 s`, `17.53 MB`, `8/8` beats `135–153` WPM, `0/0` visual lint `graphicFill=0.5903`).
  - **Gate B (cold `antigravity/gemini-4-hydrogen` `high` on unseen *Gradient Descent & Learning Rate η*):** `/tmp/inkpress-gate-b-gd-lr/out/clip.mp4` (`59.3 s`, `6.82 MB`, `4/4` beats `130–162` WPM, `0/0` visual lint `graphicFill=0.7813`, **PASS** across all 4 rubrics).
  - **Direct-to-User Review Thread (Rule #3):** `thread:mcp:d80f328d-c65b-4574-bc4d-1e6c229ea27e:integ-gate-a-user-review-v1:0` (return address: Integration).
- **User Verdict (`2026-11-26`):** **Gate A APPROVED ("loved it")**; **Gate B (cold Hydrogen) FAIL** -> Branch 1 NOT signed off, **Branch 2 GATED**.
  - Root causes spotted: Hydrogen guessed nonexistent `ctx.t`/`pState.prog` props (static ball frames), crammed 3 visual states into 1 beat (`s01.b` rushed formula), and `F4-C` expansion looked bad (user prefers **glow**, iterated directly with user across asset types).
- **Sprint 3 Status:**
  - All Teams 1–3 landed & committed (`d793230` Team 3, `e678204` locked visuals + 40 golden frames, `36875a0` packed `dist/inkpress/`).
  - **Packed Doc Deltas (`14` docs):** `124,591 -> 121,554 B` (**`-3,037 B` / `-2.4%`**; `DESIGN.md -1,016 B`, `ENGINE.md -108 B`, `ink-audio -1,748 B`, `ink-video/TEACH-VIDEO.md -288 B`, `ink/SKILL.md -83 B`).
  - **Full Verification:** **41/41** test suites green (`28/28` pure-Node + `13/13` Chromium), `golden ok: 40/40`, `LEDGER_OK` (`55/120`), `APPROVAL_OK`, `DELEGATOR_CLEAN` (`117/117`), `ORCHESTRATOR_CLEAN` (`team1`/`team2`/`team3`).
  - **Re-Gate B Complete (4/4 cold skill-only runs, `0` static/visual fails, `0` warns):**
    1. Cold Hydrogen `high` — Gradient Descent (Rose): `/tmp/inkpress-regate-b/hydrogen-gd-rose/out/clip.mp4` (`64.47 s`, `8.87 MiB`, `132.9–148.7` WPM, `graphicFill=57.6%`).
    2. Cold Opus 5.5 `high` — Gradient Descent (Rose): `/tmp/inkpress-regate-b/opus-gd-rose/out/clip.mp4` (`65.73 s`, `7.71 MB`, `131–152` WPM, `graphicFill=63.2%`, local VM `--workers 1` after Cloud encode hit `20.6 MB`).
    3. Cold Hydrogen `high` — Bayes Screening (Night): `/tmp/inkpress-regate-b/hydrogen-bayes-night/out/clip.mp4` (`62.70 s`, `18.64 MB`, `129.3–151.1` WPM, `graphicFill=88.9%`, Cloud Run Jobs `--tasks 4`).
    4. Cold Opus 5.5 `high` — Bayes Screening (Night): `/tmp/inkpress-regate-b/opus-bayes-night/out/clip.mp4` (`65.80 s`, `17.48 MB`, `131.8–158.2` WPM, `graphicFill=55.2%`, Cloud Run segments + 3.7s mux).
  - **Rule #3 Direct-to-User Review Verdict (`integ-regate-b-user-review-v1:0`, 2026-11-26):** **REQUEST CHANGES** (Branch 1 NOT signed off; **Branch 2 GATED**). 7 annotated screenshots & 6 Sprint 4 workstreams recorded in `STUDIO-LEDGER.md` §4: (W1) new Team 2 Opus `xhigh` workshop for Rose black-layer flip, Night stadium ring bug, & multi-color duotone; (W2) clause-synced glow+fade+zoom choreography; (W3) canvas space & larger text; (W4) copywriter audit + `$class`-style learner profile/connection map + cold-test doc/lint friction; (W5) `0.92x -> 0.87x` pace + `1.5–2.0 s` pauses + Cloud Run `--target-bytes 19300000` / direct mux; (W6) ~1 hr/min creation-speed optimization (KV caching, batched tools, zero quality loss).
- **Sprint 4 Active (Branch 2 GATED — User Directive: Generalize, Zero One-Offs):**
  - Updated rotation baselines in `docs/branch1/STUDIO-STATE.json` (`team2`: 198/16, `team3`: 156/10, `integration`: 664/31); `studio-guard status` `OK`.
  - **W6 Research Complete & Distributed (`docs/branch1/w6-speed-research.md`):** Forensic breakdown of 4 Re-Gate B runs (44.8m mean -> 6.6–11.3m target, ~5.3× faster, zero quality loss); team dispatch packets sent to Teams 1–3 + receipt to Delegator v2.
  - **Integration W6 CLI/Pack Speedups Landed:** Wired `mid`/`no-mid`/`force-visual`/`video-only` flags in `cli/main.mjs`, memoized `cli/bundle.mjs:buildSharedHead`, added `validatePackedSkillLinks` guard (`--strict-links`) to `tools/pack.mjs`.
  - **Team 3 W5+W6 + Team 1 W3a Synced:** Updated & stamped `docs/branch1/user-audio-locked.md` (`0.87x`, `0.30/1.50/1.70s`, `[112,155]` target `135` WPM, `CLOUD_TARGET_BYTES=19.3M` + `--video-only` direct mux); synced `test/profile-rw.test.mjs` (`8/8`) & `test/video-cli.test.mjs` (`11/11`, incl. `ink video verify --draft --json` mid+end stills + `contact-sheet.png`); rotated `team1` (`271/26`, `ORCHESTRATOR_CLEAN`).
  - **Independent Review Team Baked & Integration W6 APPROVED:** Added `independentReview` (`maxMidRounds: 1`, `sprint4Reviews`) to `STUDIO-STATE.json`, `STUDIO-LEDGER.md` (`59/120`), `state/delegator.md`, and `tools/studio-guard.mjs` (`check-review` + `rotate-payload`, `12/12` green). Integration W6 Review Orchestrator (`$committee eco`, `midRounds: 0`): Round 1 caught 4 blockers + 4 minors -> all 8 fixed -> Round 2 **APPROVE** (`sprint4Reviews.integration` logged).
  - **Sprint 4 Packed & Verified Green:** All 4 teams `ALL_REVIEWS_APPROVED` (`studio-guard check-review --sprint4`); `tools/pack.mjs` strict-links default clean (`282` files, `5.8 MB`, 14 packed docs `120,141 B`, **`-1,413 B`** net vs Sprint 3); **41/41** test suites green (`27/27` pure-Node `167/167` + `14/14` Chromium `100/100`, `0` failures); **`40/40`** golden frames match; `LEDGER_OK` (`59/120`), 3/3 `APPROVAL_OK`, `DELEGATOR_CLEAN` (`152/152`), `ORCHESTRATOR_CLEAN` (`team1`/`team2`/`team3`).
- **Next:** Commit Sprint 4 locally on `version-2` -> run timed 4-way **Sprint 4 Re-Gate B** on 2 brand-new unseen topics (*L2 Regularization* Rose + *Softmax & Temperature* Night; `hydrogen`/`opus` × `2`) -> verify W1–W6 quality + `<= 12 min` SLA -> deliver Rule #3 direct-to-user review + `<=120`-word receipt to Delegator v2. Branch 2 stays **GATED**.
