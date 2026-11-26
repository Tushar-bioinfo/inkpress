<!-- APPROVED_BY_USER: 2026-11-26T19:45:53.513Z sha256=86a06462203afe1d3460dab7ea387cb16cc37b587efb2c12ff156cf50aa1a6d2 -->
# Branch 1 · Team 2 · User-Locked Visual Rules (Sprint 1, APPROVED 2026-11-26)

> The user approved these in a direct workshop. They are **engine-wide rules**, not fixes for one episode.
> Approved reference frames (probe only, not production): `/tmp/inkpress-sprint1-visuals/frames/v3-{rose,night}-*.png`
> Probe copy of the episode with every rule applied: `/tmp/inkpress-sprint1-visuals/ep-locked/assets.js` (see its `probeLook`, `heroF4C`, `l3Tag`, `greekLabel` and `dkFa` helpers).
> Liked standalone pages: `/tmp/inkpress-sprint1-visuals/final-pages.html` (`?p=rose|night|lesson&pi=0.42`).

## 1. Core principle
**Nothing sits behind text.** Text, numbers and equations go straight onto the textured paper. Focus is shown by the type itself (scale, colour, a second print pass, a crayon underline or band), never by a container.

## 2. Focus → Theme-Keyed Default (Sprint 3 Approved, Scale 1.0 — Retires F4-C)
- Authors write only `live: 1` (scale `1.0` — `1.08×` F4-C expansion & `heroPatch` retired; `focusStyle` ignored).
- **Rose (light) — Flipped duotone print, zero glow/blur:** resting items print `mathInk` (`#3A2766`) over `c3` (`#D4276F`) under-pass (`0.55` multiply, sibling dim `0.38`); focused items flip to `c3` over wine shadow `#8A1948` (`0.85` multiply). Native Rose-only `duotone` engine option covers text, KaTeX (incl. `\lv` symbol flips), shapes, bars, cards (outline-only under-pass), and stroke-layer lines.
- **Night (dark) — Glow + `N3b` hero (never duotone):** `N3b` hero keeps scale `1.0`, navy wax band (`#303078`, op `1.0`, `0.07·H` below to `0.72·H` above baseline, `≤ 0.8·H`), `#5059C8` offset pass, `c3` digits, sibling dim `0.42`. Glow recipes behind item: **G4** (numbers, labels, equations; no shimmer on tags), **G2** (curves, arrows, dots, ball), **G3** (bars, table cells/rows, cards, pips).
- Lint: `focusMaxScale: 1.0`; `focusNoBlur` is Rose-only (Rose bans blur/glow; Night allows `G2`/`G3`/`G4`). Paper `pi = 0.42` memoized in-memory per theme.

## 3. Labels → L3 (open type + partial pencil rule)
- Every label or tag is **bare crayon type in its hue**, plus at most one partial 4B underline (about 62% of the text width, 3.4 px).
- Keep a clear zone of about 28 px around each label.
- **Retire the `S.tag` pill/capsule and the live-label focus pill** (the soft pill the engine draws behind a live `S.label`). Live vs rest is shown only by hue, opacity and the underline.

## 4. Writing & symbols → S1
- All plate text uses Space Mono 700 with the `#crayon-c1-0` tooth on **every** SVG text item: labels, ticks, numbers, titles.
- Greek and math symbols in labels (`μ σ x̄ s t* …`) are KaTeX islands:
  - Size k = 1.12 × the host size, on the host baseline, with a heavier stem. A plain KaTeX_Math island looked thin.
  - Never render Greek in a font's fallback glyphs.
  - Labels must keep their spaces (use NBSP at run edges; SVG collapses spaces otherwise).
- Equations keep the locked Math `1B + C1-0` rules.
- ⚠ Open: in the engine render, the islands still look small and upright. The bold math-italic face may be missing; check the vendored KaTeX fonts.

## 5. Page & background
- **Frame = the original plate frame, redrawn with the crayon pen.** That is all of it: the outer line (inset 36, w 6.5), the inner line (inset 50, mute, w 2.6, a 0.65), the double corner hatch ticks, and the two registration targets. Same geometry; only the pen changes.
- **Oil-pastel background at intensity `pi = 0.42`** (was 0.6), Rose and Night, with **no calm band** (`figs: []`). Calm zones behind figures counted as "a background behind text".
- **No plot-box frames.** Do not draw `plotBox` edges, shadows or fills. Keep the box as an invisible layout/lint region so `graphicFill`/`qualifyPlotBox` still work.
- **No tape or crayon patches behind text or equations** (for example the SE/ME equation tapes and the ECG tape). Thin accent bars and underline swooshes (h ≤ ~30 px) stay.
- Real drawn objects stay: cards, table grid and row/cell highlights, blocks, rulers, the beam.

## 6. Night palette fill rule
- On Night, **large solid crayon fills** (bars, blocks, slabs, card shadows: anything that is not a wash) use **0.5× their Rose fill strength at about 0.72 opacity**. Card plate shadows go lower still (about 0.43). The user flagged the beam and SE blocks as "too dark/strong".

## 7. Fade
- Siblings at rest: 0.38 (Rose) / 0.42 (Night), unchanged. On a textured background, check that faded text stays legible. If not, raise the fade before strengthening the paper.

## 8. Implementation map (for the Team 2 Orchestrator)
| Rule | Where |
|---|---|
| `pi 0.42`, no calm band; crayon-pen frame | `engine/looks.js` `plate.bg` / `plate.ornament` (`pen: 'crayon'`) |
| Theme-keyed focus (`live: 1`, scale `1.0`: Rose flipped duotone, Night `N3b` + `G4`/`G2`/`G3`) replaces F4-C & `heroPatch` | `engine/ink.js`, `engine/looks.js`, `tools/lint.mjs` |
| L3 replaces the `S.tag` pill and the live-label pill | `engine/ink.js` `S.tag`, `S.label` (`highlightBlock` on live / hero) |
| Greek → KaTeX islands in labels; crayon filter on all text | `engine/ink.js` `S.label` text items; `type.css` |
| No plot-box edges; invisible lint region | `engine/ink.js` `S.plotBox`; `engine/video-stage.js:1446` |
| Night large-fill dimming | `engine/riso.js` `crayonDark` (non-wash bodies) |
| Lint gates | `tools/lint.mjs`: `textBackdrop` (any fill/patch/pill behind text, hero band ≤ 0.8·H exempt), `greekFallback` (Greek outside KaTeX), `nightFillStrength` |
| Docs | `DESIGN.md` §1/§2 (texture rule → "nothing behind text"), `ENGINE.md` tags; skill docs; then pack `dist/` |

Every change must apply to all looks, palettes, forms and patterns that use these primitives, not only the t-basics episode. Re-render the 8 t-basics keyframes in Rose and Night and compare them with the approved `v3` frames.
