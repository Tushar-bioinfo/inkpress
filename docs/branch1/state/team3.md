# State: Team 3 — Audio Cadence & Video CLI (`team3`)

- **Thread:** `thread:mcp:95d74835-308d-4fa6-b5d9-4448f2d43e2c:inkpress-studio-v2-orchestrators:2`
- **Approved Spec:** `docs/branch1/user-audio-locked.md` (provisional Branch 1 lock, SHA-256 locked).
- **Owned Paths:** `plugin-audio/**`, `cli/audio*.mjs`, `cli/kit.mjs`, `cli/video.mjs`, `test/audio*.test.mjs`, `docs/branch1/state/team3.md`.
- **Done:**
  - Sprint 2 `calm-tutor` (`0.92x`, `0.70s` inline, `0.30/1.20/1.60s` holds, `[120, 162]` WPM) complete (`11/11` `audio-pacing`, `17/17` `audio`).
  - Pre-Gate A parallel renderer (`2211cef`, `cli/video.mjs`): 3–4 Chrome workers, dynamic work-stealing + bounded ordered muxing, exact-DOM dedup, `>= 2048 MB` `MemAvailable` guard; `2.86×` speedup at `w=3` (`222.5s -> 77.9s` on `150` frames `t-basics` `s03.a`, `0/150` video & `0/235` audio `framemd5` diffs vs `w=1`, min `MemAvailable` `3955 MB`); `29/29` audio + `10/10` video-cli tests pass.
  - Plugin-wide audit (`9b53e64`, `plugin-audio/SKILL.md`): `5.46 -> 5.49 KB`, synced stale `calm-tutor` cadence + single-sourced profile defaults; `plugin-audio/AUDIO-GUIDE.md` (`2.63 KB`) lean/unchanged.
  - **Sprint 3 (Gate B fixes, delegated `gemini-pro-orchestrator-neon` `high`):**
    1. **Dedup & frame timing (`cli/video.mjs`):** Shared exact-DOM fingerprint (`vp.style.cssText`, `.ink-layer-orn`, per-pane `pe.style.cssText`, `defs.innerHTML`, `fg.innerHTML`, `ml.innerHTML`, `canvas<=1`, `pendingAssets==0`), `Math.ceil(dur*fps-1e-6)` frame count, non-contiguous parallel batch cache reset, `--no-dedup`, `dedupStats`; synced `replace`/`cutaway` dwell bounds with Team 1.
    2. **Ops (`cloud-render` in `cli/video.mjs`):** Exposed `window.LL` (`ready`, `duration`, `fps`, `chapters`, `renderAt(t,{reuse})`) in `buildVideoStageHtml`; wired `--cloud`, `--render local|cloud|colab|auto` (default `local`), `--tasks`, `--task-timeout`, `--cloud-format`, `--cloud-workers`, `--dry-run`, temp `<stageDir>/stage.html` + non-draft `timings.json` + WAV staging, clean exit-2 local fallback (Integration note: add `cloud`/`dry-run`/`no-dedup` to `cli/main.mjs` `BOOL_FLAGS`).
    3. **Zero-bloat (`plugin-audio/`):** Pruned in place `8,121 -> 6,373 B` (`-21.5%`: `SKILL.md` `5,494 -> 4,331 B`, `AUDIO-GUIDE.md` `2,627 -> 2,042 B`), zero signal loss.
    4. **Tests:** `17/17` `audio.test.mjs`, `12/12` `audio-pacing.test.mjs`, `9/9` `audio-video-render.test.mjs`, `10/10` `video-cli.test.mjs` (`48/48` green); real `render-cloud.mjs --dry-run` verified.
- **Pending:** Integration `cli/main.mjs` `BOOL_FLAGS` + `pack.mjs` + Re-Gate B multi-topic cloud renders; Branch 2 remains GATED.
