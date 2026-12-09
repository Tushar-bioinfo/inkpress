# Proposed Human-Only Patch for `.studio/NORTH-STAR.md` & `.studio/manifest.json` (V4 Teaching)

Per `AGENTS.md` and `V4-FINAL-BLUEPRINT.md` (H2/H3), only a human edits and locks `.studio/NORTH-STAR.md` and `.studio/manifest.json`. Below is the minimal V4 update for owner review before running `studio guard north-star lock`.

## 1. `.studio/NORTH-STAR.md`
- **Lines 7–8 (Goal):**
  - Current: `...with the cuts and pace of the example films in plugin-fable/examples/.`
  - Proposed: `...with the cuts, automatic cognitive-load pauses, and teaching clarity of the reference films in plugin-fable/examples/.`
- **Line 14 (Non-Negotiable Constraints):**
  - Current: `Teaching method comes from reference/teaching/.`
  - Proposed: `Teaching method comes from reference/teaching/v4-style.md (archived v1/v3 notes in reference/archive/ are retired).`
- **Line 18 (unchanged — still holds):**
  - Current: `- Self-contained folder, no npm packages, local voice; nothing written inside the plugin at run time.`
  - Status: Keep unchanged; V4 stays 100% self-contained with zero npm packages and zero runtime writes into `plugin-fable/`.
- **Line 25 (Definition of Done):**
  - Current: `- [ ] studio verify refs-build: the four example films build through the plugin, voiced. No file-size limit: picture quality comes first.`
  - Proposed: `- [ ] studio verify refs-build: the example films in plugin-fable/examples/ build through the plugin, voiced. No file-size limit: picture quality comes first.`
- **Line 26 (unchanged / pending owner decision after V4 cold bake-off):**
  - Current: `- [ ] Only when the guide or the kit changed: a fresh Opus 5.5 medium agent and a fresh Gemini Hydrogen high agent each make a film on a topic the guide does not mention, voiced, with 0 failed checks, within 30 tool calls and 150k tokens.`
  - Status: Keep unchanged for now; re-evaluate only if V4 cold runs with `fable-critic` + `strip --moving` need a wider budget.

## 2. `.studio/manifest.json`
- **`docs.ceilings` (`plugin-fable/AUTHOR.md`):** tighten `maxLines` from `400` to `340` and `maxBytes` from `34500` to `32768` (matching North Star line 38).
- **`docs.retiredTerms`:** add `"the books call"`, `"every middle arithmetic step"`, `"about 7 words"` so `studio guard check-docs` provides a second net alongside `plugin-fable/test/stale.test.mjs`.
