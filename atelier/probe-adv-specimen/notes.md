# adv style specimen: notes and recommendation

> **Update, 2026-11-30.** The owner chose Poster (register A) for all three topics, Canvas Grain (register C) for
> colour deconvolution and Layered (register B) for people, then turned down a lighter second pass of register B.
> Register B was redesigned: stills 02, 05 and 08 are now "cut paper in light" (no dot screens, no plate offset,
> painted light printed as grain). The first pass is kept in `stills/before/`, the second pass in
> `stills/rejected-pass2/`, and `before-after-layered.png` shows all three. A motion probe was added
> (`films/motion-probe.js`, `strip-motion-probe.png`). The current advice is in `mentorship-motion.md`; it replaces
> the "Recommendation" and "What the kit needs next" sections below, which describe the first pass.

A probe for the opt-in `adv` style. Nothing in `plugin-fable/` was changed. Every still is drawn by
`atelier/probe-adv-specimen/films/specimen.js` on the real 1920 x 1080 stage and rendered with `fable still`.
Rebuild everything with `node atelier/probe-adv-specimen/render.mjs`.

## What was made

| File | What it shows |
|---|---|
| `stills/01-he-A-editorial.png` | H&E as three cut-paper discs: eosin plate, both plates, hematoxylin plate |
| `stills/02-he-B-layered.png` | A loupe over a glass slide, two filter lenses that pull the stains apart |
| `stills/03-he-C-hybrid.png` | A synthetic micrograph printed as two grain plates, wiped into H&E, H and E |
| `stills/04-instanseg-A-editorial.png` | Nine touching nuclei as a paper mosaic, each with darts that point at its seed |
| `stills/05-instanseg-B-layered.png` | Shaded nuclei under a loupe; inside the glass, pixels with arrows to three seeds |
| `stills/06-instanseg-C-hybrid.png` | A synthetic nuclei micrograph; one cell lit with crisp arrows to its seed |
| `stills/07-people-A-editorial.png` | A queue of six cut-paper profiles; three have heard (pink), the count is computed |
| `stills/08-people-B-layered.png` | A bus stop with seven full figures, a dog, a shelter; the whisper is at the third person |
| `stills/09-people-C-hybrid.png` | A synthetic street photo as a coarse halftone; a crisp pair and a pink route on top |
| `stills/10-palette-compare.png` | One subject inked three ways: 2 inks, 3 inks, a palette made for the topic |
| `stills/11-transition-compare.png` | Two rows of three beats: hard cut to a clean stage, and a match cut |
| `board-matrix.png` | All nine topic stills, rows = topic, columns = register |
| `strip-he.png`, `strip-instanseg.png`, `strip-people.png` | One topic each, the three registers side by side |

The three registers: A = editorial poster (cut paper, flat plates). B = layered motion graphic (props, a loupe,
halftone shading, cast shadows). C = hybrid (a picture made on a `<canvas>`, printed as ink plates, with crisp
vector marks on top).

## Recommendation

**Register: a mix, with B as the working register.**
- B for the shots that explain. It carries the most teaching per frame: the loupe in still 05 shows the real
  mechanism (each pixel points at its seed), and still 08 is a scene a viewer reads in one look.
- A for openers, counts and chapter cards. It is the calmest register and the closest to the owner's "one
  centred focus" taste. Stills 04 and 07 hold a count and one name, nothing else.
- C at most once per film, as the "this is what the real thing looks like" plate. It works where the subject is
  itself an image: stills 03 and 06. It is the weakest for people: still 09 is the busiest plate in the set.
- A caution on B: it is the easiest register to overfill. Still 08 holds seven people, a shelter, a lamp, a dog
  and two pigeons. It reads, but it is at the limit of "too much on a single page".

**Palette: stay with two inks.**
- Still 10, left panel: a third role reads well as a screen of pink. No new ink was needed.
- A third spot ink (middle panel, teal) is clear and still looks like Overprint. It would change the North Star
  line "Overprint only" (`.studio/NORTH-STAR.md`, line 12), so it is the owner's decision. My advice: not now.
- A palette for each topic (right panel) looks good alone, but each film would then look like a different
  product. My advice: no.

**Transitions: match cut inside a topic, hard cut between topics.**
- Still 11, lower row: the nine nuclei stay on the stage and reshape. The eye never loses the subject.
- Still 11, upper row: the clean stage is right when the subject really changes, because it tells the viewer
  "new idea".
- A match cut needs the two scenes to share a shape count. That is an authoring rule the guide must state.

## What the kit needs next (the `adv` primitives)

Each one exists as a working sketch in `films/specimen.js` under the name given.

1. **Plate layer with a cut** (`layer`, `clipDef`): draw many shapes as one ink plate, clipped to a shape. This
   is what makes a lens, a disc or a frame possible without the blend breaking.
2. **Knockout ink** (`ko`, `halo`, ink `'k'`): paper-coloured shapes and gaps. `KO = #EAE4D6` is the paper as it
   prints, measured from a rendered still.
3. **Tone screen** (`dots`): a halftone whose dot size follows a function. Used for shading, glows and soft
   shadows. `castShadow` and `groundShadow` are built on it.
4. **Shapes with holes and unions** (`ringShape`, `many`, `uni`): a ring as one shape; several outlines printed
   once, so violet does not darken where parts overlap.
5. **Tapered stroke** (`ln` with `ribbon`): one call for clean lines, brush fibres and knockout lines.
6. **Organic outlines** (`blob`, `cutCircle`, `capsule`, `bez`, `dense`): hand-cut circles, limbs, curves, and a
   smooth outline that can be cut straight.
7. **Loupe and lens** (`lensRing`, `lensTissue`, the loupe code in stills 02 and 05): the prop that register B
   leans on most.
8. **Callout** (the leader-plus-label code in stills 03, 06, 09): one grammar for a name above a plate.
9. **Figure rig** (`figure`, `person`, `paperBust`, `faceMarks`, `tellHand`, `HEADP`, `HAIR`): a profile head, a
   posed body from a few angles with feet kept on the ground, seven hair and hat shapes, four eye states.
10. **Canvas plates** (`canvasOnce`, `soft`, `coverOf`, `printPlates`, `screenPlate`, `image`): a seeded canvas
    picture, turned into ink coverage and printed as riso grain or as round halftone dots.
11. **Spot ink** (`mkInk`, `withPal`): only if the owner chooses a third ink. The engine already accepts it.

## Limits of this probe

- Stills only, no voice. Motion is ten mid-motion frames (`strip-motion-probe.png`), not a video. The transition
  plate is a storyboard, not a moving cut.
- Day theme only. The night theme was not tried.
- All 11 stills exit 0 from `fable still`, but the film sets `allow` for six taste warnings (`noLean`,
  `filmSize`, `firstCard`, `offCentre`, `tooSmall`, `noFocus`). An `adv` style needs its own answer for these.
- The canvas plates were only run through `fable still`. A full `fable build` with them was not run.
- A canvas blur per mark timed out at 60 s in still 03. Batching the marks through one blur (`soft`) fixed it.
  Render time of the other stills was not measured.
