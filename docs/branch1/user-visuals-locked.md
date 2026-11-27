<!-- APPROVED_BY_USER: 2026-11-27T05:12:02.831Z sha256=d9e361a5ba9d7f887ef0834d68830109a81e259ed2a2bebe325658aba7e31aba -->
# Branch 1 · Team 2 · User-Locked Visual Rules (Sprint 1, APPROVED 2026-11-26)

> The user approved these in a direct workshop. They are **engine-wide rules**, not fixes for one episode.
> Approved reference frames (probe only, not production): `/tmp/inkpress-sprint1-visuals/frames/v3-{rose,night}-*.png`
> Probe copy of the episode with every rule applied: `/tmp/inkpress-sprint1-visuals/ep-locked/assets.js` (see its `probeLook`, `heroF4C`, `l3Tag`, `greekLabel` and `dkFa` helpers).
> Liked standalone pages: `/tmp/inkpress-sprint1-visuals/final-pages.html` (`?p=rose|night|lesson&pi=0.42`).

## 1. Core principle
**Nothing sits behind text.** Text, numbers and equations go straight onto the textured paper. Focus is shown by the type itself (scale, colour, a second print pass, a crayon underline or band), never by a container.

## 2. Focus → Theme-Keyed Default (Sprint 4 W1 Approved 2026-11-27, Scale 1.0 — Retires Dark Resting Flip & Stadium Ring)
- **Approved Spec & Evidence:** `/tmp/inkpress-sprint4-glow/glow-v2-locked-spec.md` (`approved/rose-lock-H-t3.png`, `night-ring-before-after.png`, `glow-picks-t3.png`, 5 s timing/breathing clips `glow-P1..P4`, `glow-H-primary-secondary.mp4`).
- Authors write only `live: 1` (scale `1.0` — `1.08×` F4-C expansion & `heroPatch` retired; `focusStyle` / `duotone` kept for backwards compat, never required).
- **Rose (light) — Always-on hue-preserving duotone + 4 ranked focus palettes, zero glow/blur:**
  - **Resting (always on, never switched by focus; retired `restPrimary` `mathInk` override):** hue items (`c1`–`c4`, `cat*`, data colours) print **own hue** over `mix(hue, #000000, 0.35)` @ `0.50` multiply; ink-family (`ink`/`mathInk`) prints own ink over `c3 #D4276F` @ `0.55` multiply. Structure stays single-print and never fades (axes, plot box, plate frame, table rules, washes, strikes, knockouts).
  - **Focused (`live: 1`, 4 ranked palettes cycled per notation group inside a scene):** `P1` Hot pink/oxblood (`#FF5FA2` / `#6B0F2E`), `P2` Lavender/magenta (`#D9C2FF` / `#C2187E`), `P3` Lilac/deep violet (`#C9A0FF` / `#3D1E7A`), `P4` Heliotrope/grape (`#DF73FF` / `#4A1670`).
  - **Timing & offsets:** under-print breathes `0.50..1.00` over `2.2 s` (`0.75 - 0.25·cos(2π·t/2.2)`); non-focused siblings slow smoothstep fade to **`0.20`** over `2.1 s` (frame/plotBox/axes never fade); misprint offsets `0.75×` Sprint 3 (`max(3, 0.053·size)` / `max(2.63, 0.045·size)` text, `4.5/3.75` eq@84, `3.75/3` curves/bars, `2.25/1.88` dots<=24px, `5.25/4.5` card outlines).
- **Night (dark) — Glow + `N3b` hero (never duotone), zero container rings:** `N3b` hero keeps scale `1.0`, navy wax band (`#303078`, op `1.0`, `0.07·H` below to `0.72·H` above baseline, `≤ 0.8·H`), `#5059C8` offset pass, `c3` digits, sibling dim `0.42`. Glow recipes behind item: **G4** (numbers, labels, equations; no shimmer on tags), **G2** (curves, arrows, dots, ball), **G3** (bars, table cells/rows, cards, pips). **Ring kill:** `video-stage.js` auto-glow uses only declared geometry (`defObj.glowD` / `defObj.glowPts`, NEVER `pState.box`); `S.focusGlow` rect default radius `min(14, w/2, h/2)` (no stadium default) and `MAX_GLOW_BOX_AREA` (`8%` stage cap) enforced on `'glow'` items too.
- **Lint (`tools/lint.mjs`):** `focusMaxScale: 1.0`, Rose-only `focusNoBlur`, `roseHueKept`, `roseNoFlip`, `focusPaletteOnlyLive`, `noContainerGlow` (Night `>8%` stage area or rounded-rect enclosing `>=2` items). Paper `pi = 0.42` memoized in-memory per theme.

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
- Siblings at rest: **0.20** (Rose, slow smoothstep over `2.1 s`; frame/plotBox/axes never fade) / **0.42** (Night). On a textured background, check that faded text stays legible. If not, raise the fade before strengthening the paper.

## 8. Implementation map (for the Team 2 Orchestrator)
| Rule | Where |
|---|---|
| `pi 0.42`, no calm band; crayon-pen frame | `engine/looks.js` `plate.bg` / `plate.ornament` (`pen: 'crayon'`) |
| Theme-keyed focus (`live: 1`, scale `1.0`: Rose always-on hue-preserving duotone + P1–P4, Night `N3b` + `G4`/`G2`/`G3` + ring kill) replaces F4-C & `heroPatch` | `engine/ink.js`, `engine/riso.js`, `engine/looks.js`, `engine/video-stage.js`, `tools/lint.mjs` |
| L3 replaces the `S.tag` pill and the live-label pill | `engine/ink.js` `S.tag`, `S.label` (`highlightBlock` on live / hero) |
| Greek → KaTeX islands in labels; crayon filter on all text | `engine/ink.js` `S.label` text items; `type.css` |
| No plot-box edges; invisible lint region | `engine/ink.js` `S.plotBox`; `engine/video-stage.js:1446` |
| Night large-fill dimming | `engine/riso.js` `crayonDark` (non-wash bodies) |
| Lint gates | `tools/lint.mjs`: `textBackdrop` (any fill/patch/pill behind text, hero band ≤ 0.8·H exempt), `greekFallback` (Greek outside KaTeX), `nightFillStrength` |
| Docs | `DESIGN.md` §1/§2 (texture rule → "nothing behind text"), `ENGINE.md` tags; skill docs; then pack `dist/` |

Every change must apply to all looks, palettes, forms and patterns that use these primitives, not only the t-basics episode. Re-render the 8 t-basics keyframes in Rose and Night and compare them with the approved `v3` frames.
