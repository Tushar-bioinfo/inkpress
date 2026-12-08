# Proposed Human-Only Patch for `.studio/NORTH-STAR.md` & `.studio/manifest.json` (V4 Teaching)

Per `AGENTS.md` and `V4-FINAL-BLUEPRINT.md` (H2/H3), only a human edits and locks `.studio/NORTH-STAR.md` and `.studio/manifest.json`. Below is the minimal V4 update for owner review before running `studio guard north-star lock`.

## 1. `.studio/NORTH-STAR.md`
- **Lines 7–8 (Goal):**
  - Current: `...with the cuts and pace of the example films in plugin-fable/examples/.`
  - Proposed: `...with the cuts, automatic cognitive-load pauses, and teaching clarity of the reference films in plugin-fable/examples/.`
- **Line 14 (Non-Negotiable Constraints):**
  - Current: `Teaching method comes from reference/teaching/.`
  - Proposed: `Teaching method comes from reference/teaching/v4-style.md (archived v1/v3 notes in reference/archive/ are retired).`
- **Line 25 (Definition of Done):**
  - Current: `- [ ] studio verify refs-build: the four example films build through the plugin, voiced.`
  - Proposed: `- [ ] studio verify refs-build: the example films in plugin-fable/examples/ build through the plugin, voiced.`

## 2. `.studio/manifest.json`
- **`docs.ceilings` (`plugin-fable/AUTHOR.md`):** tighten `maxLines` from `400` to `340` and `maxBytes` from `34500` to `32768` (matching North Star line 38).
- **`docs.retiredTerms`:** add `"the books call"`, `"every middle arithmetic step"`, `"about 7 words"` so `studio guard check-docs` provides a second net alongside `plugin-fable/test/stale.test.mjs`.
