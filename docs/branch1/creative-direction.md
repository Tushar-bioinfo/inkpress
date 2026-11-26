# `/ink-video` Creative Direction — Branch 1 · Phase 1A

> **Status:** Draft for the Phase 1A design review (mid `$committee`), then the user's taste checkpoint.
> **Author role:** Creative Direction & Visual Craft (Claude Opus 5.5).
> **Scope:** Look, type, attention, camera, composition and the L3+ class page. No code is changed by this
> document. Every engine fact below was read from source this session; file and line are given.
> **Companion docs (same folder):** `master-design-spec.md` (architecture, APIs, waves) and
> `storytelling-research.md` (pedagogy research). Where this document disagrees with the master spec, the
> disagreement is named in §8.2 so the committee can settle it.

---

## 0. The direction in ten lines

1. Every frame is **one warm printed sheet with one pencil pointing at one thing**. Nothing else moves.
2. **Math wears the same ink as the drawing:** KaTeX glyphs in Shantell Sans 600, warm plum `#3A2766` on rose,
   warm cream `#F5EAD3` on night. KaTeX's own fonts keep only the parts placed by font metrics.
3. **Attention is a sequence, not a highlight.** Each named thing appears, lights, and the rest steps back to
   `0.38` (rose) / `0.42` (night). Then the voice pauses `0.6–0.8 s` so the eye can land.
4. **A wrong answer is struck, not lit.** The trap value gets an opposer-hue (`c2`) strike drawn *above* its
   digits. The answer gets `c3`. They never share a hue family.
5. **The camera is a steady hand:** push in `1.18–1.45×` on dense regions, hold, pull back to the exact wide
   frame (A → B → A). The plate frame never moves.
6. **Figures own the plate:** drawn graphics fill `>= 55%` of the safe area. Panels that are no longer needed
   leave the stage; they do not sit there dimmed.
7. **One truth per frame:** a quantity never shows two values at once, and an empty chip never shows.
8. The **class page is a notebook, not a dashboard:** cream paper, pencil rules, folds like margin brackets,
   ledgers ruled like a ledger book.
9. **The same choreography runs in both media.** The clause that lights `x̄` in the video lights the same words
   in the class page while Listen plays.
10. **Six taste calls** need the user (§7). Everything else here has a recommended default.

---

## 1. Aesthetic north star & anti-slop manifesto

### 1.1 North star

> A printmaker who tutors. They sit beside you at a warm table, slide one freshly printed sheet toward you,
> point with a pencil at one thing, say what it is and why it matters, and wait until you have seen it.

The viewer should feel **accompanied**, not presented to. The sheet is physical: ink sits slightly off its
line, wax has tooth, shadows are hard offset prints, and the paper is never white. The tutor is unhurried:
one idea at a time, a pause after every new name, and a return to the whole sheet before moving on.

### 1.2 Five qualities and how each is measured

| Quality | What it looks like | How we check it |
|---|---|---|
| **Warm** | Cream paper, plum and cream inks, pastel washes. No pure black, no pure white, no cold grey. | No `#000`/`#FFF` anywhere; math uses the warm math ink token (§2.3); `rawColour: 0`. |
| **Tactile** | Misregistered offset fills (print register only), wax tooth, 4B pencil edges, one hard 12 px plate shadow. | V4 gate zeros (`flatBodies`, `flatCards`, `unpenciledHand`, `ungroundedPlots`); no blur shadows, no gradients, no CSS/SVG filters on light palettes. |
| **Calm** | One live element. One camera move per beat at most. Pauses after every named quantity. | `glowCount <= 12`; camera + driver never in the same beat (`cue.js:1154` already throws); spoken pace `~115–135 WPM`. |
| **Spacious** | The figure fills the plate; air between groups; at most 3 groups. | `graphicFill >= 0.55` (§5.2); group gap `>= 48 px`; `<= 12` content words on stage. |
| **Honest** | Every number has a geometric twin; what is said is shown; nothing stale stays on screen. | Say-it/show-it map; one-truth-per-frame rule (§3.8); no ghost chips (REVIEW-V2 H3). |

### 1.3 Manifesto: what slop does, what we do instead

| Generic AI-explainer slop | The Inkpress counter-move |
|---|---|
| Gradient and neon backgrounds, lens flares, drifting particles. | Oil-pastel plate, coverage `< 18%`, blooms at the edges, never under the hero. |
| Everything animates all the time ("busy loop"). | One live thing. Context holds still. Stillness during a `[pause]` is the point. |
| Glow on many things to look exciting. | Glow marks the single thing being named, and nothing else (DESIGN §2). |
| Ken Burns drift on every shot. | The camera moves only to answer "look closer here", then returns. |
| Kinetic text slams; words as the visual. | Text only names. The picture explains. `<= 12` content words. |
| Bullet slides with stock icons. | Drawn objects: the 14 people as 14 pips, the table as a real table. |
| Pretty bars that are not real data. | Every number recomputes from the picture (DESIGN C3 recompute test). |
| Subtitles burned into the frame. | Captions live in the player (`captions.vtt`), never on the plate. |
| Black Computer Modern math pasted onto pastel. | Math in the drawing's own hand and ink (§2). |
| Bare symbols: "μ", "s". | Qualified names on screen: "sample SD of individuals (s)". |
| A template title card per scene. | One optional opening title (`hold: 'solo'`, `<= 4` words), then the sheet. |
| SaaS cards with blurred drop shadows. | Hard offset riso shadow, wobbly radii, pencil rules. |
| Hype narration at 160 WPM. | Calm tutor voice, `[pause 0.6–0.8]` after each new name. |
| A highlight that reads as "correct" on a wrong value (V2 H1). | Rejection has its own form (strike above digits) and its own hue (`c2`). |

### 1.4 The five-second frame test

Pause any frame. It passes only if all five are true:

1. **Finger test.** Within 1 s you can point at the thing the voice is naming.
2. **Squint test.** At 25% size you can still tell context, structure and subject apart (DESIGN D1).
3. **Mute test.** With all text hidden you can still say what changes and roughly by how much (DESIGN D3).
4. **Paper test.** It looks printed and drawn, not rendered: no white, no blur, no gradient.
5. **Truth test.** No quantity shows two values; no empty chip or box is visible.

---

## 2. Warm typography & KaTeX pairing (rose + night)

### 2.1 What is vendored today (checked on disk)

All files sit in `engine/vendor/fonts/` and are declared in `engine/vendor/fonts.css`. Every `@font-face` there
uses the same Latin `unicode-range` (`U+0000-00FF`, `U+2000-206F`, `U+2212`, …), so **no vendored face covers
Greek**. Greek falls back to KaTeX fonts, which are vendored at `engine/vendor/katex/fonts/`. The V3 probe measured
this fallback in Chromium (`viz-vid/.../ep-t-demo/DESIGN-BLUEPRINT-V3.md` §1): KaTeX_Main covers `≈ ≤ ≥ √ → ∞ ∈`,
KaTeX_Math covers `μ σ α`.

| File | Face | `fonts.css` group | Used today by | Role in `/ink-video` |
|---|---|---|---|---|
| `big-shoulders-display-900.woff2` | Big Shoulders Display 900 | locked | hero numbers (`looks.js:308`, `:378`) | hero numbers (unchanged) |
| `shantell-sans-600.woff2` | Shantell Sans 600 | locked | hand notes (`looks.js:309`) | hand notes **+ KaTeX glyph runs** |
| `space-grotesk-600.woff2` | Space Grotesk 600 | locked | poster labels (`looks.js:377`) | plate names (decision 2) |
| `space-mono-700.woff2` | Space Mono 700 | locked | plate display and labels (`looks.js:305-306`); shell kicks and slider values | structural chips, kicks, opening title |
| `bricolage-grotesque-800.woff2` | Bricolage Grotesque 800 | parked | class-shell cover and scene titles (`class-shell.css:28`, `:100`) | class-shell headings (unchanged) |
| `inter-tight.woff2` | Inter Tight | parked | class-shell body as `'Inter Read'` 100–900 (`class-shell.css:6`, `:18`) | class-shell reading text (unchanged) |
| `jetbrains-mono-600.woff2` | JetBrains Mono 600 | parked | only `engine/parked.js` | **tabular numerals**: table cells, ledger values, slider outputs |
| `fraunces-800.woff2` | Fraunces 800 | parked | only `engine/parked.js` (+ a comment at `ink.js:2984`) | not needed |

**What needs adding: nothing, for the recommended path.** Notes:

- V3 also used **Kevin Sans Hand** 400/700 for a `script` role. It is not vendored in Inkpress. Do not add it:
  Shantell already carries the hand voice, and V3 rejected Kevin for math because it opens gaps inside numbers
  ("1 4").
- Only one weight ships for Shantell (600), Space Grotesk (600) and JetBrains Mono (600). That is enough. Never ask
  for 700 (faux bold).
- **Not checked:** whether the Shantell file has a `tnum` (tabular digits) feature, and whether `inter-tight.woff2`
  is a variable font. `fontTools` is not installed and I did not install it. JetBrains Mono is monospaced, so its
  digits align without `tnum`; that is why it takes the tabular role.

### 2.2 Font roles on the 1920 × 1080 stage

Sizes are stage pixels at camera scale 1. The floor stays **34 px** (`tokens.js` `type.floor`).

| Role (proposed key) | Face | Size (px) | Case | Ink token | Use |
|---|---|---|---|---|---|
| `num` (hero) | Big Shoulders Display 900 | 140–240 | — | the number's own hue | hero numbers on a dual-plate `dotPatch` |
| `display` (title) | Space Mono 700, tracking `0.08em` | 64–80 | CAPS | `ink` | the one optional opening title, `<= 4` words |
| `math` (standalone) | KaTeX + warm skin (§2.4) | 80–100 | — | `mathInk` | an equation alone on the plate |
| `math` (companion) | KaTeX + warm skin | 60–72 | — | `mathInk` | an equation beside a plot or table |
| `label` (names) | Space Grotesk 600 *(decision 2)* | 40–48 | Sentence case | `mathInk` | qualified names: "sample SD of individuals (s)" |
| `struct` (chips) | Space Mono 700, tracking `0.06em` | 34–36 | CAPS | `ink` or role hue | axis units, row/column roles, `× SE`, `bpm` |
| `tab` (numerals) | JetBrains Mono 600, `font-variant-numeric: tabular-nums` | 44–56 in cells; 36–40 in dense grids | — | `ink` | table cells, value rows, worked results |
| `hand` (notes) | Shantell Sans 600, pencilized | 36–38 | Sentence case | `ink` via `pencilizeHandText` | 2–3 short stacked lines in a `>= 160 px` gutter |

Rules that go with the table:

- **Two inks on rose.** Deep violet `PAL.ink #2B1A4F` stays on frames, axes and pencil strokes, so structure stays
  crisp. Warm plum `#3A2766` carries words and math, so reading text is softer (V3 blueprint §2).
- **Greek in SVG labels** must fall back to `KaTeX_Math`, never a system font. The label stack is
  `'Space Grotesk', KaTeX_Math, KaTeX_Main, sans-serif`.
- **`x̄` in SVG labels** is drawn as an overlined `x` (`<tspan text-decoration="overline">`). These faces have no
  mark anchor for U+0304, so the combining macron lands beside the x (V3 blueprint §1). Hand notes keep the
  combining mark.
- **Minus is U+2212** (in every subset's range), never a hyphen.
- **Fractions stay stacked** (`\dfrac`). The warm skin does not change that rule.

### 2.3 Warm ink tokens and their contrast

Proposed new palette key `mathInk` in `tokens.json` (the master spec calls the CSS variable `--ink-warm`; I keep
that name below). Contrast ratios are computed from the hex values this session (WCAG formula), not from rendered
frames.

| Palette | `mathInk` | On `paper` | On `paper2` | Note |
|---|---|---|---|---|
| rose | `#3A2766` (V3 plum) | 10.76 : 1 | 9.58 : 1 | Softer than `ink #2B1A4F` (13.1 : 1) but far above AA. |
| night | `#F5EAD3` (= `PAL.ink`) | 15.25 : 1 | 13.82 : 1 | Already a warm cream. No new hex needed. |

Night has the opposite problem to rose. Rose math was too **hard** (black Computer Modern). Night math is already
warm, so the risk is that it looks **flat and pasted on**. The fix is a small dark print edge (below), not a new
colour. The master spec gives two different night values (`#F5EAD3` in §1 row P6 and `#F0E2C6` in the Wave 1
table). I recommend the existing token `#F5EAD3` unless the Phase 1B probe sheet shows it reads too cold next to
pencil cream.

### 2.4 The warm KaTeX skin (proposed `engine/type.css`)

This ports `v3-type.css` into the kit, adds night, and fixes one integration trap (see the note after the block).

```css
/* Inkpress warm math skin. Scope: stage math items, class shell, legacy .eq/.lab.
   Glyph runs use Shantell Sans 600 in warm ink. Pieces KaTeX positions by its own font metrics
   (radical surd + vinculum, root index, big delimiters, stretchy arrows/braces, accents, large operators)
   stay on KaTeX fonts. */
:root { --ink-warm: #3A2766; --math-edge: 0.4px 0.4px 0 rgba(58, 39, 102, 0.14); }
.ink-math-item.ink-dark { --ink-warm: #F5EAD3; --math-edge: 0.5px 0.5px 0 rgba(7, 5, 18, 0.55); }

/* Default colour sits on the container, never on .katex, so a token colour set on a math item
   (ink.js node.style.color) or a \textcolor key still wins. Stage math items take mathInk as their
   default colour in ink.js when no token is given. */
:is(.eq, .lab, .icls .eq, .icls .mb) { color: var(--ink-warm); }

:is(.ink-math-item, .icls, .eq, .lab) .katex :is(.mord, .text, .mathrm, .mathit, .mbin, .mrel,
  .mopen, .mclose, .mpunct, .minner, .mop:not(.op-symbol)) {
  font-family: 'Shantell Sans', KaTeX_Main, serif;
  font-weight: 600;
  font-style: normal;
  text-shadow: var(--ink-glow, var(--math-edge));
}
/* Latin variables in Shantell; Greek is not in the subset and falls back to KaTeX_Math (decision 1) */
:is(.ink-math-item, .icls, .eq, .lab) .katex .mathnormal {
  font-family: 'Shantell Sans', KaTeX_Math, KaTeX_Main, serif;
  font-weight: 600; font-style: normal;
  text-shadow: var(--ink-glow, var(--math-edge));
}
/* metric-bound pieces: unchanged from v3-type.css */
:is(.ink-math-item, .icls, .eq, .lab) .katex :is(.sqrt > .root, .sqrt > .root *, .sqrt .hide-tail,
  .accent-body, .accent-body *, .delimcenter, .delimcenter *) {
  font-family: KaTeX_Main, serif; font-weight: 400; text-shadow: var(--ink-glow, none);
}
/* .delimsizing.size1..4 / .mult -> KaTeX_Size1..4 exactly as v3-type.css lines 47-51 */
:is(.ink-math-item, .icls, .eq, .lab) .katex .op-symbol.large-op { font-weight: 400; } /* keeps KaTeX_Size2 */
:is(.ink-math-item, .icls, .eq, .lab) .katex :is(.stretchy, svg) { text-shadow: none; }
:is(.ink-math-item, .icls, .eq, .lab) .katex .frac-line { border-bottom-color: currentColor; }
```

**Integration trap (must fix in Phase 1B).** Today `ink.js:3408` sets the night focus glow as an inline
`text-shadow` on the math item's wrapper node. The skin above sets `text-shadow` on the inner glyph spans, and a
rule on a child beats a value inherited from the parent. So the night glow would vanish. V3 solved this by passing
the glow through a CSS variable (`--v3-glow`). Phase 1B must do the same: write the glow ladder into `--ink-glow`
on the wrapper, and let the glyph rules read it.

**Additions over V3 that need the probe:** `.mop:not(.op-symbol)` (named operators like `\ln`, `\log`) in Shantell,
and large operators (`\sum`) left on KaTeX_Size fonts. I have not rendered these. They go on the probe sheet.

### 2.5 Class-shell type scale (CSS px)

| Element | Face | Size / line | Ink |
|---|---|---|---|
| Body (unchanged) | Inter Read 430 | 19 / 1.65 | `--ink` |
| Inline math | warm skin | 1.1 em | `--ink-warm` (today `.icls .eq` uses `--ink`) |
| Display math card `.mb` | warm skin | 1.28 em | `--ink-warm` |
| Section kick (unchanged) | Space Mono 700, `0.18em` | 13 | `--c3` |
| Section title (unchanged) | Bricolage Grotesque 800 | 28 / 1.2 | `--ink` |
| Fold summary line | Inter Read 650 | 17 | `--ink` |
| Ledger and worked values | JetBrains Mono 600, tabular | 16–17 | `--ink` |
| Slider value output | JetBrains Mono 600 (today Space Mono 700 17, `class-shell.css:77`) | 17 | `--accent` |
| Listen pill | Inter Read 650 | 15 | `--ink` |
| Mobile body floor | Inter Read 430 | 17 / 1.6 | `--ink` |

### 2.6 Probe sheet for Phase 1B (one page, rose and night side by side)

One HTML sheet, rendered once, that the user can also use to answer decisions 1–3:

- KaTeX set: `t = \dfrac{\bar{x}-\mu}{s/\sqrt{n}}`, `\pm 2.160`, `\approx`, `\le`, `\left( \dfrac{a}{b} \right)`,
  `t_{0.025,\,13}`, `\ln \mathrm{RR}`, `\sum_{i=1}^{n} x_i`, `\mathrm{SE} = \dfrac{9.5}{\sqrt{14}}`.
- The same set in the three math-voice options of decision 1.
- A label row in the three label voices of decision 2.
- One text item in each of the three lift strengths of decision 3, over bare paper **and** over an oil-pastel bloom.
- A table cell in each trap style of decision 4.

---

## 3. Sequential attention grammar (glow · fade · sunlit pill · pause sync)

### 3.1 Element states

Every drawn part is in exactly one state at any time.

| State | Meaning | Rose | Night |
|---|---|---|---|
| **hidden** | Not named yet. | `a = 0` | `a = 0` |
| **entering** | Being named now. | `appear` (draw or pop) `0.4 s` `out`, then live | same |
| **live** | The one thing being talked about. | full alpha + class glow (§3.2) | full alpha + class glow + lit glyph |
| **context** | Named earlier, or surrounding. | `a = 0.38` | `a = 0.42` |
| **settled** | All parts named; the set is released. | `a = 1`, no glow | `a = 1`, no glow |
| **unknown** | Exists but cannot be observed (`μ`, `σ`). | `mute` dashed hairline at `0.45` + one `Ink.fx.qMark` | `mute` at `0.50` + `qMark` |
| **rejected** | A candidate that is ruled out. | §3.7 | §3.7 |
| **chosen** | The answer. | `c3` + container keyline + sunlit backing | `c3` + NA rim + lit glyph |

What `context` costs in legibility (computed from hex): rose plum at `0.38` on paper is about **2.1 : 1**;
night cream at `0.42` is about **3.6 : 1**. So rose recedes much harder than night. That is fine for one clause.
For any hold longer than about 8 s, release the set (§3.4 step 6) so nothing the learner needs stays at 2.1 : 1.

**Unknown is not context.** Dimmed context is solid at `0.38`; an unknown is dashed and carries a `?`. The learner
must never mistake "not mentioned right now" for "cannot be known".

### 3.2 Glow per element class (from `riso.js:1120-1200`, unchanged)

| Class | Rose (siblings `0.38`) | Night (siblings `0.42`) |
|---|---|---|
| disc (pips, dots) | 2.5 px stock gap + 3 px spot keyline | NB core 2/5/10 + 10-rung ambient pool |
| text, KaTeX | sunlit paper backing: `mix(#FBF7EE, hue, 0.10)` at `0.95 k`, pad 12 × `max(6, 0.18 h)`, `rx <= 14` | NB rungs + lit glyph `litInk = mix(chalk(hue), ink, 0.5)` |
| container (tags, boxes) | crisp offset keyline: tag 3 px @ 4.5 px, box 3.5 px @ 6 px | NA_RIM × 0.45 + 2 px lit hairline |
| wire (curves, leaders) | 6-rung light ladder | tight 6-rung NA |
| body (bars, crayon fills) | tight 4-rung RA in `mix(hue, CREAM, 0.30)` | NA, filled |

Night lit-glyph colours (computed): `c1 → #B3B7DE` (9.3 : 1), `c2 → #A7D6DE` (11.6 : 1), `c3 → #EF97B4` (8.5 : 1),
`c4 → #D5A7E1` (9.1 : 1). All read clearly.

**A measured weakness on rose.** The sunlit backing is *lighter* than the paper. Against bare rose paper its contrast
is only **1.02–1.07 : 1** for the four hues (computed). On bare paper the lift is a whisper; nearly all the signal
comes from the siblings dimming. V3 added a hue rim and a soft halo to make it read (V3 blueprint §3, "focus lift").
How visible the lift should be is a taste call: **decision 3**.

### 3.3 One clause, end to end

The clause is the unit of attention. `cueTimes` (from `[pause Xs]` splicing) give each clause's start. The author
writes narration so the target's name comes within the first ~1 s of its clause.

```
time ─►  c0-0.12      c0+0.28        c0+0.60                  c1 (clause end)      +0.6..0.8
         │            │              │                          │                    │
voice    ·············"…and their mean pulse, sixty-three point three…"  [pause 0.7]  next clause
target   glow 0→1 (0.4 s, out) ──── live, full ─────────────────────────── holds ───── hand-off
others   dim 1→0.38 (0.6 s, io) ──── context ────────────────────────────────────────── stays
camera   still                                                                        (move only between clauses)
```

- **Lead:** the glow starts `0.12 s` before the clause so the eye arrives as the word lands.
- **Ramps:** glow `0.4 s` `out` (`cue.js` glow default); sibling dim `0.6 s` `io` (`cue.js` focus default). A
  faster dim (the master spec says `0.35 s`) reads as a flicker in a calm lesson; see §8.2.
- **During the pause nothing new enters.** No pulse, no wiggle. The pause is where the eye lands; stillness under
  1 s does not break the "no static 2 s span" rule.
- **Hand-off:** the previous target's glow fades `0.4 s` while the next target's glow starts `0.2 s` later. There is
  never a frame with no live element, and never two at full strength.

### 3.4 Context-first introduction (t-basics scene 1 as the worked case)

The sheet starts with the study, not the formula. Each datum is drawn when it is named.

| Step | Narration clause (meaning, not final script) | What appears and lights | State of the rest |
|---|---|---|---|
| 1 | "Fourteen adults sat quietly; we measured each resting pulse." | A row of 14 pips, each with its bpm tick on a short axis (`body` glow on the row) | nothing else drawn yet |
| 2 | "We want the true mean pulse of all such adults, μ, and their spread, σ — but we can never see them." | A dashed population curve with `μ` and `σ` as **unknown** state + one `qMark` | pips → context |
| 3 | "What we do have: the sample mean of the 14 pulses, x̄ = 63.3 bpm." | `x̄` marker (wire glow) + `63.3` hero number on its patch | pips, curve → context |
| 4 | "And the sample SD of individuals, s = 9.5 bpm." | spread bracket on the pip row (container glow) + qualified label | others → context |
| 5 | `[pause 0.8]` | nothing new | — |
| 6 | Release: "So that is our whole starting point." | glow off; all parts back to `1.0` over `0.8 s` `io`; **2.0 s wide read hold** | settled |

Step 6 matters. Sequential lighting splits the picture into pieces; the release puts it back together so the
learner sees the whole set at once before the next idea.

### 3.5 Worked steps (equation spotlight)

1. The formula enters at full strength, then every term except the current one steps back. The current term is
   lit with `\lv{}`. (Today the `\lv` dim is `0.34`, `ink.js` `.ink-math-dimq`; align it to `0.38` / `0.42`.)
2. The number for that term **travels** from its geometric twin in the figure into its slot (`travel`, `1.4 s`
   `io`) and lands with one settle. The slot's symbol morphs into the number.
3. `[pause 0.6]`.
4. Next term. Repeat.
5. The result arrives once with a single overshoot (`back1`) and holds **3.2 s**.
6. A finished row keeps its prefix (`SE =`, `ME =`) and steps back to the structure plane (`ink` at `0.62`), not to
   `0.38`. Earlier rows are the learner's reference; they must stay readable.

### 3.6 Pause sync rules

| Moment | Pause or hold |
|---|---|
| After naming a new quantity or lighting a mark | `[pause 0.6–0.8]` inline |
| After a camera push lands, before the voice continues | `[pause 0.6]` |
| After a computed result | result hold `3.2 s` |
| Predict stop (`fx.ponder`, rest at `0.30`, one `qMark`) | `5.5 s` |
| End of a scene | `>= 2.0 s` closing hold, wide |

### 3.7 Rejection and trap states (REVIEW-V2 H1 and M3)

**What went wrong in V2.** The red X sat *under* the cream knock-out window of `1.771`, so the cell read as
highlighted, i.e. the answer. The V2 fix pass then used heavy crimson wash, double crimson border and a banner.
That is unmistakable, but on rose crimson is the `c3` family, which is also the answer hue. Wrong and right then
share a colour.

**Recommended grammar** (the style itself is decision 4):

- **Rejected** = form *and* hue differ from chosen.
  - Digits stay readable at `0.70` (rose 4.7 : 1, night 7.9 : 1, computed).
  - One diagonal strike in `c2` (the opposer token), print register, `>= 6 px`, round caps, running 8 px past the
    digit box at both ends.
  - A short `c2` tag outside the cell with a bounded leader: `90%, not 95%`.
  - No hatch behind the digits (DESIGN law 5 bans tone or hatch behind text).
- **Chosen** = `c3` digits + container keyline + sunlit backing (rose) or NA rim + lit glyph (night). One `c3` per
  frame.
- **Z-order, bottom to top:** cell stock → cell tint → knock-out window → digits → **strike** → focus keyline →
  tag and leader. The strike must sit above the knock-out window. A lint check for this order is in the master spec
  (P2).
- **Night:** strike in `c2 #4CC9F0` (9.5 : 1 on paper), answer `c3 #F8348D`. That is two full-saturation hues in one
  frame, the night maximum, so any `c1` on screen drops to `60%` alpha.

### 3.8 One truth per frame (REVIEW-V2 M3 and H3)

- When a value changes state (95% → 90%), every mark that showed the old value is replaced in one transition: the
  old marks fade out over `0.3 s`, the new ones pop in over `0.4 s` starting at `0.2 s`. After `0.5 s` nothing that
  shows the old value is above `0.2` alpha.
- The only exception is a deliberate comparison. Then the old value stays as a **rejected** mark (struck), never as
  a plain ghost.
- A chip, knock-out window or frame exists only on frames where its text or mark is drawn. Never pre-allocate a
  background.
- An answer is never printed before it is found (REVIEW-V2 M2): show `−t*` / `+t*` until the lookup lands.

---

## 4. Cinematic camera choreography & rhythm

### 4.1 Move vocabulary

| Move | Engine verb | Scale | Duration · ease | When to use |
|---|---|---|---|---|
| **Lean** | `focus` / `glow` (no camera) | 1.00 | glow `0.4 s` `out`, dim `0.6 s` `io` | the default; most clauses |
| **Push** | `cam.to(box, s)` / `camera` cue | 1.18–1.30 | `1.3 s` `io` | a dense region inside a readable plate (tail wedge, one table row) |
| **Close** | `cam.to(box, s)` | 1.30–1.45 | `1.5 s` `io` | a small detail that must be read (the `2.160` cell, the padlock card) |
| **Macro cut** | `dive` (+ corner brackets) | 1.6–2.2 | `2.4–2.6 s` (`lesson.js:940` dive `2.6`) | the region becomes a different *kind* of picture (one cell → its arithmetic) |
| **Pull back** | `cam.wide()` / `rise` | → 1.00 | same as the move in, never under `1.1 s` | always, before the next region |

Notes:

- **The dead band 1.46–1.59 is avoided on purpose.** Below it a move feels like leaning closer; above it, with
  brackets, it feels like a deliberate cut. In between it feels like neither.
- The camera **frames the target at 62–70% of the view** (`cue.js:570` default `fit 0.62`), so the target always
  has air around it.
- V3 used 1.38 (tail wedge), 1.22 (df toy) and 1.18 (table hit, pinned to the table's right edge). All sit in this
  band (V3 blueprint §5).
- The tensor lessons may still dive to `3.2×` (`lesson.js` `Ze = 3.2`). That stays a lesson-only move.

### 4.2 The stationary plate

- The plate frame, its registration marks and the oil-pastel background sit **outside** the camera group. Only the
  content inside the clip moves (V3 rig: clip `56, 56, 1808 × 968`; frame unclipped).
- **No vignette.** A gradient vignette is banned (DESIGN §2: no gradients). The plate frame itself is the vignette.
- A macro cut adds the four `c3` corner brackets of `Ink.lessonCutFrame`, but **not** its `cut n / N` text in video:
  those words count against the stage budget and read as UI.

### 4.3 What happens to things near the edge

- A text item at rest must be **fully inside** the view or hidden. Never half a word at the frame.
- Parts that end more than 20% outside the view fade out during the move (`p` from `0.15` to `0.55`; master spec
  §3.3).
- **Graphics may run off the frame.** A curve or axis cut by the plate edge reads as "the sheet continues". That is
  natural and keeps the context.
- **Keep one landmark.** Every push keeps at least one feature of the wide view in sight: an axis, a card edge, a
  column header. V3's table zoom pinned to the table's right edge is the model. The learner should always know where
  on the sheet they are.

### 4.4 What scales and what does not

| Mark | Under a push (≤ 1.45×) | Under a macro cut (1.6–2.2×) |
|---|---|---|
| Instrument strokes (axes, curves, cells) | divide width by `s` (exact screen width; `cue.js:532` `strokeScale`) | same |
| Print strokes (4B pencil, tags) | divide by `√s`, so the pencil feels a little closer | same |
| Text and KaTeX | scale with content (that is the point of zooming) | scale with content |
| Halftone dots and wax tooth | **let them grow**: a loupe over a print shows bigger dots | regenerate at screen pitch so dots do not turn into blobs |
| Hero numbers | do not zoom onto a hero number; it is already big | — |

### 4.5 Easing

- Camera moves: cubic in-out (`cue.js` `io`). It has soft starts and stops, which suits a steady hand.
- Never overshoot the camera. `back1` is only for a result arriving.
- Never combine a camera move with a data-driver change in one beat (`cue.js:1154` already throws).

### 4.6 Dwell and frequency

- **Minimum time at a zoom: 4 s** (arrive → `0.6 s` pause → the clause → `>= 1.8 s` hold → pull back).
- **Maximum time at a zoom: about 25 s.** After that, pull back to re-anchor even if the voice continues on the
  same detail.
- After a pull back, hold wide **`>= 1.2 s`** before anything new lights.
- **At most one camera move per beat**, and about one push every 30–60 s of narration. Two different zoom targets
  are never back to back without a wide in between.

### 4.7 A → B → A spatial memory

```
   A (wide, 1.00)              B (push 1.38 on the right tail)          A (wide, exact same framing)
 ┌──────────────────────┐    ┌──────────────────────┐                ┌──────────────────────┐
 │   ╭──╮               │    │            ╲          │                │   ╭──╮               │
 │  ╱    ╲   ▓ tail     │ ─► │             ╲▓▓  α/2  │  ─►            │  ╱    ╲   ▓ tail     │
 │ ╱      ╲__▓          │    │  axis kept ──╲▓▓▓     │                │ ╱      ╲__▓          │
 └──────────────────────┘    └──────────────────────┘                └──────────────────────┘
  frame never moves            landmark (axis) stays in view            parity with A, then go to C
```

- Going from detail B to detail C: return to A first (A → B → A → C → A).
- One exception: if C's centre is within half a view-width of B's, pan directly B → C at the same scale
  (`1.2–1.6 s` `io`).
- The opening wide frame and the closing wide frame of a scene are identical (DESIGN §8 parity).

### 4.8 Episode rhythm

Visual density should breathe: dense, then open, then dense.

```
density ▲          push                 worked steps        trap     predict
        │   build   ╱╲    gather          ╱╲╱╲╱╲            ╱╲      ┌───┐ reveal
        │  ╱╲╱╲╱╲  ╱  ╲  ┌────┐          ╱      ╲  wide     ╱  ╲     │0.30│ ╱╲    close
        │ ╱       ╲╱    ╲─┘    └─────────╱        ╲───────╱    ╲────┘   └╱  ╲──────────
        └──────────────────────────────────────────────────────────────────────────► time
         wide 2.0 s                                                                wide ≥ 2.0 s
```

- Open wide on the concrete thing (the study), hold `>= 2.0 s`.
- Build by naming (§3.4), then **gather** (release, 2.0 s).
- Push into the first "why" detail; pull back.
- Worked steps (§3.5).
- Break the misconception (the trap, §3.7).
- Predict stop: rest at `0.30`, one `qMark`, `5.5 s`.
- Reveal, then close on the same wide frame as the opening.
- `<= 3` new ideas per episode.

---

## 5. Full-plate composition & figure dominance

### 5.1 The teaching plate

- Canvas `1920 × 1080`. Plate frame inset `36 px`.
- **Proposed teaching safe box for `/ink-video`: `x 84..1836, y 84..996` (`1752 × 912`, 77% of the canvas).**
  V3 used it on every plate with zero text outside `[68..1852, 68..1012]`. The locked token (`safe.plate 110`) gives
  `1700 × 860` (70%), and the old `viz-vid` `drawSafe` gave only 61% (Problem 5).
- Denominator for all fill numbers below: `A = 1752 × 912 = 1,597,824 px²`.

### 5.2 What "figure dominance" means

- **Graphic area** is the union of boxes of non-text marks: plot and specimen cards, drawn apparatus, pips, curves,
  table grids. Free text and free KaTeX do not count. Labels *inside* a figure card count as part of the card.
- **Target: `graphicFill >= 0.55`.** Warn below `0.55`, fail below `0.45` (master spec P2 linter).
- Inside the figure, no empty quadrant may exceed 20% of its box (DESIGN D2).
- Free text and math together stay under about 30% of `A`.

### 5.3 Layout templates (exact boxes)

| Template | Figure box(es) | Other content | Graphic fill |
|---|---|---|---|
| **T1 Solo hero** | `{120, 110, 1680, 800}` | labels inside the card; one readout may dock to a corner | 84% |
| **T2 Hero + equation column** | `{84, 96, 1160, 888}` | KaTeX column `x 1300..1836` (56 px air), optically centred, 72–96 px | 64% |
| **T3 Split (cause → effect)** | L `{84, 144, 792, 796}`, R `{972, 144, 864, 796}` | `96 px` centre channel where something travels | 82% |
| **T4 Hero + worked strip** | `{84, 84, 1752, 620}` | one worked KaTeX row band at `y 744..996` | 68% |
| **T5 Study plate (context first)** | `{84, 86, 1752, 904}` (V3 `studyIntroPlate`) | all labels in the drawing | ~99% |

Avoid repeating a template three scenes in a row (DESIGN D6).

### 5.4 Anti-cramping minimums (stage px at scale 1)

- Any icon or apparatus that carries meaning (padlock, card): **`>= 48 px`** (REVIEW-V2 M4 found a 20 px padlock).
- Table cells: row height `>= 130` standalone, `>= 56` in dense grids (DESIGN §9).
- Two or more curves on one plot differ by **hue and dash**, not hue alone (REVIEW-V2 M4: z and t(10) blurred).
- Tags clear the plot border by `>= 24 px` (REVIEW-V2 M4: the `df 3` tag touched it).
- Label ↔ mark gap `>= 12 px`; arrows stop short of text; braces bulge away (+48 px label).
- Group gap `>= 48 px`; never under `32 px`.
- At most 3 groups on stage.

### 5.5 Panel retirement (when the focus moves on)

REVIEW-V2 H2 and M4 both came from old panels that stayed on stage, dimmed, taking half the plate while the new
figure squeezed into the rest. Rule: **a panel that has done its job leaves.**

Sequence for moving from panel P1 to panel P2:

1. During P1's last clause, P1 is already context (`0.38`).
2. P1 retires: fade out and drift `40 px` toward its nearest plate edge, `0.6 s` `io`.
3. `0.3 s` of empty paper.
4. P2 grows into the freed space at its full template box, `0.9 s` `io`.
5. P2's first part lights (§3.3).

If P1 is still needed for comparison, it docks as a **memory chip** instead: a top corner, `<= 12%` of `A`, showing
one value at `>= 40 px` and a tiny pictogram. A dimmed full-size panel may never stay for more than one beat.

### 5.6 Air

- The figure card keeps `48–72 px` of paper between itself and the nearest free text.
- An equation column sits optically centred between the figure edge and the plate edge (DESIGN golden centring).
- Empty paper after a retirement is part of the rhythm. Do not fill it with decoration.

---

## 6. L3+ InkClassShell: reading & visual craft

### 6.1 Paper, not SaaS

| Never | Instead |
|---|---|
| White or grey cards with blurred shadows | cream `--paper` / `--card`, hard offset riso shadow (`6px 6px 0`) |
| 1 px grey borders around everything | a 4B pencil rule (a repeating SVG stroke) between sections |
| Perfect rounded rectangles | the shell's wobbly radii (`14px 9px 15px 8px / …`) |
| Icon fonts, emoji | hand glyphs only: `▸`, `▶`, `✗`, `?` |
| Accordions with chevrons and hover states | folds that read like a margin bracket (§6.4) |
| Colour bars and badges | one keyed colour per symbol, in text, math and figure |
| Auto-dark mode from the OS | cream by default; night only as an explicit reader choice with night tokens |

### 6.2 Page anatomy (desktop, 70 / 30)

```
┌──────────────────────────────── cream paper ───────────────────────────────────────┐
│ MODULE 3.1 · T-BASICS                                                              │
│ Why the t cutoff sits wider than z                     (Bricolage 800, 46 px)      │
│ one-paragraph lead …   ● x̄ sample mean (of the pulses)   ● s sample SD of individuals │
├────────────────────────────────────────────────────┬───────────────────────────────┤
│ ┌ plate (sticky, same geometry as the video) ────┐ │ 01 · ANSWER          ▶ 0:18   │
│ │                                                │ │ One-sentence answer …         │
│ │   figure 16:9, lit part = current step         │ │ ~~~~~~~ pencil rule ~~~~~~~   │
│ └────────────────────────────────────────────────┘ │ 02 · NEED FIRST               │
│  n   ───────●───────────── 14                      │ ▸ Refresher: what an SE is    │
│  s   ────●──────────────── 9.5                     │ 03 · HOW IT WORKS   ▶ 0:41    │
│  ‹ Back   ▬▬ ▬▬ ▬▬ ▬▬ ▬▬   Next ›                   │ step … step … ▸ Where this    │
│                                                    │   formula comes from          │
└────────────────────────────────────────────────────┴───────────────────────────────┘
```

### 6.3 The nine sections, and how each looks

| # | Section | Visual treatment |
|---|---|---|
| 1 | **Answer** | One or two sentences in body type, the key symbol keyed. A Listen pill on the right. No card. |
| 2 | **Need first** | A list of refresher folds (§6.4), `c4` rule. Open by default when `knows <= 1`, closed at `knows >= 2` (master spec §8.2). |
| 3 | **How it works** | The existing move steps, `2–3` full-voice sentences each, with the figure following. A "where this formula comes from" fold at the formula step. A hand-ruled ASCII-style flow is drawn as a small pencil diagram, not a code block. |
| 4 | **Worked example** | The Worked Calculation Breakdown (§6.6) plus the Symbol Ledger (§6.5). |
| 5 | **Where it breaks** | Prose plus one figure move that shows the break (break-first style). Course errata link here. |
| 6 | **Exam angles** | Think stops (§6.8). |
| 7 | **Do not confuse** | A ruled comparison table (§6.7). |
| 8 | **Read next** | The existing dashed `.nextl` box. |
| 9 | **Claim / evidence / uncertainty / unknown** | A four-row ruled table with Space Mono kicks, then Sources and Errata (§6.9). |

### 6.4 Deep folds (progressive disclosure)

- Built on `<details>`. The summary is a full question in Inter Read 650, 17 px:
  `▸ Why does fixing x̄ lock one value?`
- **Two kinds, two colours:** `refresher` (prerequisite) uses a `c4` wavy left rule and the kick `REFRESHER`;
  `more` (go deeper) uses a `c1` rule and the kick `GO DEEPER`.
- Open state: body indented 20 px, the wavy pencil rule on the left (an SVG background, not a CSS border). Opens with
  a `180 ms` height-and-fade (`--m-hover`); off when `prefers-reduced-motion`.
- Closed by default, except refreshers when the learner's `knows <= 1`.
- A fold never holds the only copy of a fact the main text needs.

### 6.5 Symbol Ledger

A ruled ledger, like a printed log book:

| Column | Content | Type |
|---|---|---|
| Symbol | `x̄`, `s`, `SE`, `t*` in their keyed colour | warm KaTeX, 1.15 em |
| Full name | "sample mean of the 14 pulses", "sample SD of individuals", "standard error of the sample mean" | Inter Read |
| Now | the live value, following the sliders | JetBrains Mono 600, tabular, right aligned |
| Unit | `bpm`, `× SE` | Inter Read, `--soft` |

- Lives at the top of the Worked Example and again in "Keep this".
- Tapping a keyed symbol anywhere in the text opens a small paper chip under the word with its full name and current
  value. Tap elsewhere closes it. (This is a tap, not a hover, so the reading line never jumps.)

### 6.6 Worked Calculation Breakdown

A vertical ladder, one row per move:

```
 STEP        WHAT WE DO                                   RESULT
 ──────────────────────────────────────────────────────────────────
 SE          SE = s / √n = 9.5 / √14   (stacked in KaTeX)   2.539
 ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
 t*          t₀.₀₂₅,₁₃ from the table                       2.160
 ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
 ME          ME = t* × SE = 2.160 × 2.539                   5.48
```

- Step labels in Space Mono 700, 12 px caps; the formula in a warm KaTeX `.mb` card with the numbers plugged in
  (fractions stacked); the result in JetBrains Mono, right aligned so decimals line up.
- Every row keeps its prefix (`SE =`, `ME =`). A result carried into the next row keeps its keyed colour, so the eye
  can follow it down.
- The first row may open a "where this formula comes from" fold: the form the learner knows, plus the one move that
  changes it.

### 6.7 Do Not Confuse

- A ruled two-column table: **this** | **≠** | **that**, the `≠` hand-drawn in `c2` in a narrow centre column.
- Rows: what it measures · of what · formula · typical size here.
- Header text in `--ink`, not pale lavender (REVIEW-V2 L4). No cards.

### 6.8 Exam Angles (Think stops)

- Use the existing think-stop pattern (kick `THINK`, question, `Show answer`, answer block with a `c3` left rule).
- The kick names the angle type: `THINK · REVERSED`, `THINK · EDGE CASE`, `THINK · CONFUSABLE`, `THINK · TRANSFER`.
- The figure holds on the step's state while the question is open, with totals masked as `?` (existing behaviour).
- The mask stays in a no-wrap span (REVIEW-V2 L9).

### 6.9 Sources and Errata

- Sources: a short list in Inter Read 16 px: title, and where in it (slide number, page, section).
- Errata: a ruled table **Course says | Convention | What we use here**, with a pencil asterisk on each row. Example:
  slides use t whenever σ is unknown; the homework allows z once `n >= 30`.

### 6.10 Listen pill and synced reading

- Each step (move) has a small pill at the right of its first line: `▶ 0:24`. Soft Pastel styling like the plate
  tags: `mix(c1, paper, 0.66)` fill, ink edge, hard 3 px shadow.
- While playing: the pill shows `❚❚ 0:07 / 0:24`; the step's left margin bar fills from top to bottom in `c1` as the
  audio runs; the figure shows that move.
- **The same choreography as the video.** Using the same `cueTimes`, the spoken clause gets the existing `.mk`
  highlighter underlay in the text, and the figure lights the same part. The learner who reads and the learner who
  watches see the same order of attention.

### 6.11 Mobile: Expand Figure

The numbers behind M8: the side-by-side layout needs a figure of at least 520 CSS px (`class-shell.js:228`). Stacked
on a 390 px phone, a 34 px stage label renders at about `34 × 358 / 1920 ≈ 6.3 CSS px`. For a 14 CSS px minimum the
figure must render at least `14 × 1920 / 34 ≈ 790 CSS px` wide.

Recommended behaviour:

- Below the stacked breakpoint, an `⤢ Expand figure` pill sits under the plate (master spec §8.3 places it there).
- Tapping it opens a **full-screen cream sheet**: the figure rendered at `>= 820 CSS px` wide inside a pan-and-pinch
  view, a big `‹ Back to reading` button, and nothing else.
- **It opens centred on the current live part**, using the same anchor box the video camera pushes into. The
  zoom targets do double duty, and the phone reader gets the video's close-up.
- Landscape phones get the same sheet, height-limited.

### 6.12 What exists today vs what must be built

Checked in `engine/class-shell.js` (313 lines) and `class-shell.css`:

- **Exists:** 70/30 pinned figure, drag divider, boxless sliders, Back / dots / Next, think stops with masks, equation
  cards `.mb`, terms list, "Keep this" notes table, `.mk` highlighter class, `?still=1` capture mode.
- **Missing (no code found):** folds, Symbol Ledger, Worked Breakdown, Do Not Confuse, Exam Angle kinds, Sources and
  Errata, Listen pill and audio sync, Expand Figure, tap-to-explain symbols, warm math ink in the shell.

---

## 7. User taste / style / UX decisions (approval gate for Phase 1B)

> **Post-`mid $committee` refinement:** Options that would violate acceptance criteria, symbol-case precision (`s` vs `S`), contrast floors, palette $\Delta E_{00} \ge 18$, or static-frame reuse have been pruned so **every option below is 100% technically valid and purely a matter of aesthetic/UX taste.**

Six choices that are a matter of taste. Each changes how the videos and pages look or feel; none is an engineering
optimisation. The probe sheet in §2.6 can show options 1–4 side by side before Phase 1B locks typography.

### Decision 1 — How should math be lettered?

**Why it matters:** math is on screen in almost every beat. Its lettering decides whether equations feel drawn by
the same hand as the figure, or pasted in from a textbook. This is the exact thing the user flagged in V2.

- **(Recommended) A. Hand math, upright (V3 skin as built).** Digits, Latin letters, operators and brackets in
  Shantell Sans 600, warm ink (`#3A2766` rose / `#F5EAD3` night). Greek (`μ σ α`) falls back to KaTeX italic.
  - **For:** proven in V3 frames and the Chromium probe; the warmest match to the plate; no new fonts.
  - **Against:** Latin variables lose the italic convention (`s` the SD looks like `s` seconds); Latin upright next to
    Greek italic is a small mismatch.
- **B. Hand numbers, typeset letters.** Shantell for digits, operators and punctuation; letter variables (`x̄ s n t`)
  stay KaTeX italic in warm ink.
  - **For:** keeps the variable-vs-word distinction; Latin and Greek letters match each other.
  - **Against:** looks more like a textbook and less like a hand print; two letterforms inside one equation.
- **C. Hand math with a slant.** As A, but letter variables get a synthetic `~8°` slant, like a hand italic (guarded by
  the §2.6 probe sheet so subscripts never clip).
  - **For:** one hand voice that still marks variables as variables.
  - **Against:** a synthetic slant can look slightly mechanical; needs probe verification for tight subscripts.

### Decision 2 — Which voice do the qualified names on the plate use?

**Why it matters:** qualified names ("sample SD of individuals (s)") are required on screen and must preserve letter
case (`s` vs `S`, `n` vs `N`). The label voice decides whether those names feel crisp-editorial or hand-drawn.

- **(Recommended) A. Two voices (Space Grotesk + Space Mono chips).** Qualified names in Space Grotesk 600, sentence
  case, 40–48 px. Structural chips (axis units, row/column roles, `× SE`, `bpm`) stay Space Mono 700 caps, 34–36 px.
  - **For:** long names read calmly; preserves `s` vs `S` case cleanly; mono caps keep the print-poster flavour on
    short structural tags.
  - **Against:** introduces a second label face alongside Space Mono on `plate` (requires updating DESIGN §6).
- **B. Sentence-case Space Mono 700 everywhere.** Keep the locked `plate` monospace voice, switching qualified names
  from ALL CAPS to sentence case (`sample SD of individuals (s)`).
  - **For:** one single print-studio label voice across the entire plate; preserves `s` vs `S` case.
  - **Against:** monospace sentence-case names run ~15–20% wider than Space Grotesk on dense plots.
- **C. Hand-lettered names (pencilized Shantell 600).** Qualified names in Shantell 600 pencilized; structural chips
  in Space Mono caps.
  - **For:** the warmest, most unified hand-drawn look; names match the hand math.
  - **Against:** blurs the line between permanent data labels and side hand notes; busier on dense plots.

### Decision 3 — How strong should the "lit" text lift be on rose paper?

**Why it matters:** this is how the viewer's eye locks onto the spoken word or equation on light paper. All three
options clear legibility/attention visibility (the bare V5 `1.02:1` whisper pill was pruned as too faint).

- **(Recommended) A. Sunlit pill + soft hue rim.** V5 cream backing with a soft low-alpha hue rim (`~0.25` spread)
  around the pill, zero halo on the glyphs.
  - **For:** immediately noticeable at 1080p; reads as lit paper rather than neon; keeps letter edges razor-crisp.
  - **Against:** subtly expands the locked V5 rose pill spec (guarded so it never stacks inside a tag pill).
- **B. Sunlit pill + crisp 2 px ink-tinted hairline keyline.** Cream backing framed by a thin, crisp `c3`/`hue`
  offset pencil hairline (`0` blur, `0` glow).
  - **For:** 100% dry print-maker craft (zero soft glow anywhere on light paper); high contrast at 1080p and mobile.
  - **Against:** reads slightly more boxed/structured than a soft rim.
- **C. Full V3 lift (pill + hue rim + soft glyph halo `0 0 8px / 18px`).**
  - **For:** strongest attention pop; already proven in V3 frames.
  - **Against:** softens 60–72 px KaTeX glyph edges slightly; closer to a luminous/glowing look on paper.

### Decision 4 — How should a wrong candidate (the trap) look?

**Why it matters:** V1 and V2 both showed the rejected `1.771` in a way that looked highlighted as the answer. Every
option below guarantees strike-above-digits (`zOcclusion: 0`), readable `70%` digits, and CIEDE2000 $\Delta E_{00} \ge 26$
away from the `c3` answer hue (no crimson/`c3` collision, no ambiguous ghosting).

- **(Recommended) A. Opposer-hue (`c2`) diagonal strike + `c2` tag.** Bold `>= 6 px` `c2` strike drawn above the
  digits (`70%` opacity) + `c2` tag (`90%, not 95%`). (`ΔE00(c2, c3) = 26.9` rose / `68.1` night.)
  - **For:** stays strictly within the locked 4-hue Riso palette; wrong (`c2`) and right (`c3`) differ in both form
    and hue.
  - **Against:** purple (`c2` on rose) / cyan (`c2` on night) relies on the strike shape + tag rather than a universal
    red/orange "stop" reflex.
- **B. Dedicated terracotta/vermilion `err` strike (`#C2410C` rose / `#FB923C` night) + tag.** Warm burnt-orange/rust
  proofreader's cross-out that stays perceptually far from rose pink `c3 #D4276F` (`ΔE00 = 28.1` rose / `41.6` night).
  - **For:** unmistakable "teacher's correction pen" reflex with zero hue collision against the pink `c3` answer.
  - **Against:** introduces a 5th semantic hue token (`err`) into the palette contract.
- **C. Deep-ink proofreader's strike (`ink`) + `c2` callout tag.** Heavy 4B charcoal diagonal strike in `PAL.ink` over
  the digits + a `c2` rejection tag beside the cell.
  - **For:** most restrained editorial print feel; zero new colour tokens.
  - **Against:** slightly quieter visual pop than a coloured strike on crowded tables.

### Decision 5 — How active should the camera zoom cadence be?

**Why it matters:** zooms provide immersion and enlarge dense zones (`AC-3`), while calm wide holds preserve spatial
memory and keep static-frame renders fast. (Continuous documentary creep was pruned because it fights calmness and
breaks static-frame reuse.)

- **(Recommended) A. Steady hand.** Pushes of `1.18–1.45×` (`1.3–1.5 s` `io`), at most one move per beat, roughly one
  push every `30–60 s` (3–5 pushes/episode), plus up to 2 macro cuts (`1.6–2.2×` with corner brackets) when the visual
  changes kind.
  - **For:** immersive on every dense zone (`rightTail`, padlock, `2.160` cell), calm elsewhere; preserves long clean
    static holds for fast renders.
  - **Against:** some build-up sequences stay wide for 45–60 s.
- **B. Minimalist precision.** Strictly 2–3 essential close-ups per episode (`1.18–1.40×`, hitting every required dense
  teaching zone), zero macro cuts; glow and dim carry everything else.
  - **For:** maximum visual calm and lowest render time; zero risk of camera fatigue.
  - **Against:** less dramatic transition when zooming from a whole system into an inner calculation.

### Decision 6 — What texture should the L3+ class page have?

**Why it matters:** the class page is where the learner spends the most time reading. Its texture decides whether
it feels like a tutor's notebook or a stack of study cards. (Every option keeps the 70/30 layout and mobile responsive
contract intact.)

- **(Recommended) A. Notebook.** Pencil rules between sections; folds styled as wavy margin brackets; ledger-ruled
  tables; cream cards only for equations (as today); think stops with a `c3` left rule.
  - **For:** calmest for deep graduate reading; closest to the existing `InkClassShell`; zero SaaS-card drift.
  - **Against:** L3+ sections are visually quieter, relying on Space Mono kicks and pencil rules for scanning.
- **B. Tactile study cards.** Each L3+ reference block (Do Not Confuse, Exam Angle, Worked Breakdown) sits on its own
  subtle cream sheet (`--card`, `±0.4°` tilt on desktop, crisp Riso offset shadow).
  - **For:** easiest to scan visually during exam review; strong physical print-card tactility.
  - **Against:** busier reading column and slightly taller scroll length.
- **C. Hybrid notebook + wide-screen margin annotations.** Main column uses the clean Notebook texture (Option A),
  while short "Formula Origin" and "Errata" side notes pull into an outer margin rail on ultra-wide viewports
  (`>= 1680 px`, collapsing cleanly into inline folds below `1680 px` so the 70/30 split is never squeezed).
  - **For:** strong "tutor's annotated textbook" feel on large monitors without squeezing 1400 px laptops or phones.
  - **Against:** extra responsive breakpoint CSS to maintain.

---

## 8. Evidence, disagreements and gaps

### 8.1 Sources opened this session

- `docs/INK-VIDEO-PROGRAM-CHARTER.md`, `HANDOFF-CASE-STUDY.md` (Problems 1–8, acceptance criteria §5), `DESIGN.md`
  (§1–§12).
- `engine/riso.js:1095-1200` (glow ladders, `focusMark`, `textBacking`, `litInk`), `engine/tokens.js`,
  `engine/vendor/fonts.css`, `engine/class-shell.css`, `engine/class-shell.js` (header, `:228` breakpoint constants),
  `engine/cue.js` (`:10-41` easings and verb defaults, `:429` focus dim, `:532` stroke scale, `:549-588` camera,
  `:1154` camera/driver guard), `engine/ink.js` (`:589-592` focus dims, `:764` `\lv` dim, `:3399-3414` KaTeX glow
  and backing),
  `engine/lesson.js` (`:940` shot durations, `:2142` dive camera, `:2589` cut frame), `engine/looks.js:300-382`.
- `viz-vid/videos/pa1-mod3-1-v3/ep-t-demo/v4/v3-type.css`, `…/DESIGN-BLUEPRINT-V3.md` §1–§6,
  `viz-vid/videos/pa1-mod3-1-v2/ep-t-demo/REVIEW-V2.md`.
- `docs/branch1/master-design-spec.md` and `storytelling-research.md` (searched, not read in full).

### 8.2 Disagreements and inconsistencies for the committee

1. **Four different sibling-dim values exist in source.** `ink.js:591` focus `0.38` / `0.42` (matches DESIGN);
   `cue.js:429` `focus` cue default `0.22` rose / `0.20` night; `\lv` equation dim `0.34` (`ink.js` `.ink-math-dimq`);
   spotlight `0.45`. Recommendation: `focus` cue → `0.38` / `0.42`; `\lv` → same; keep spotlight `0.45` and ponder
   `0.30`. This is an engineering alignment, not a taste call.
2. **Dim ramp speed.** The master spec says siblings dim over `0.35 s`. I recommend `0.6 s` (`cue.js` focus default).
   At `0.35 s` a dim reads as a flicker in a calm lesson.
3. **Night math ink.** The master spec lists both `#F5EAD3` and `#F0E2C6`. I recommend the existing token
   `#F5EAD3`; change it only if the probe shows a problem.
4. **Rose text lift.** The master spec carries the V3 `--v3-glow` text-shadow onto rose. DESIGN V5 says rose text
   gets the backing only, with no glyph halo. That is decision 3.
5. **Night glow on KaTeX will break** once the warm skin sets `text-shadow` on glyph spans, unless the glow moves to
   a CSS variable (§2.4).
6. **Safe box.** `/ink-video` should use the V3 teaching box `84..1836 × 84..996`, not the locked `110` plate margin.

### 8.3 Not checked

- **No frames were rendered** and no prototype was built; Phase 1A scope was this document only. Every visual claim
  above is a design recommendation until the §2.6 probe sheet is rendered.
- Contrast ratios are **computed from hex values**, not measured on rendered frames or over oil-pastel blooms.
- Whether Shantell has `tnum`, and whether `inter-tight.woff2` is variable: **unknown** (`fontTools` not installed).
- KaTeX styling of `.mop` named operators and `.op-symbol` large operators under the warm skin: **not tested**.
- Template fill percentages are box arithmetic on the proposed boxes, not measured from a real scene.
