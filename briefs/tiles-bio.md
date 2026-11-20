# Brief: four biology picture tiles (new files only)

You work in the Inkpress kit (this folder): plain browser JS on the global `Ink`, node 24 tools, no npm.
Two other workers are editing this folder at the same time. So:
- Create ONLY these files: `engine/tiles-bio.js`, `test/tiles-bio.test.mjs`, `tiles-bio.html`, and images
  under `out/tiles-review/bio/`. Do not edit or delete any existing file. No installs, no network, no git.
- Do not run the other test suites or any `bin/ink build`: files are mid-change and will fail for reasons
  that are not yours. Run only your own test file and your own preview shots.

Read first: `engine/tiles.js` (the contract; 45 lines), `ENGINE.md` section "S: the drawing API" (the pens),
`engine/parts.js` (how drawn parts are written: staged draw-on with `seg`, palette tokens only), `parts.html`
(a catalogue page you will copy), `tools/shot.sh` or `tools/render.mjs` (how a page becomes a PNG).

## Why

The kit drew "DNA -> RNA -> protein" as three empty circles with names. The owner: "That's bad. We could easily
have a DNA helix, an RNA strand and a protein structure with details like nucleotides or amino acids. Get rid
of such lacking details over the board." These four tiles are that fix. They must be correct biology and
readable by a first-year student with no name beside them.

## Shared helper (in `engine/tiles-bio.js`)

`Ink.genetic = { complement(dna), transcribe(dna), translate(rna) }`:
- `complement`: A-T, G-C. `transcribe`: the coding strand with T replaced by U.
- `translate`: reads codons from the first base with the STANDARD genetic code (all 64 codons), returns
  three-letter codes (`Met`, `Ala`, ...); a stop codon (UAA, UAG, UGA) ends the chain and is not included.
Subject: `ctx.subject` may be `{ dna: 'ATGGCCTGG' }`. A tile with no `seq` of its own takes it from the subject.

## The four tiles (pack `bio`)

T is the tile side given to `draw`. Base colours, the same in every tile: A `c1`, T and U `c2`, G `c3`, C `c4`.
Letters in the label font, never under `ctx.minFont`.

1. `helix` (w 1.6): DNA. Two strands that twist around each other (two sine curves in opposite phase, the front
   strand drawn over the back one at each crossing; about 1.5 turns across the tile), a rung per base pair, each
   rung in two halves coloured by its two bases, the coding strand's letter printed above each rung in one
   straight line over the helix. `seq`: 4 to 9 letters of A C G T (or from the subject). Draw-on: the two
   strands left to right, then rungs and letters one by one.
2. `strand` (w 1.6): RNA. ONE wavy strand, a short tooth per base hanging from it, coloured by base, its letter
   over the tooth in one straight line. `seq`: 4 to 9 letters of A C G U, or transcribed from the subject.
   It must look different from `helix` at a glance: single, loose, no rungs.
3. `chain` (w 1.2): protein. A chain of beads on a path that bends back at least once (a fold, never a straight
   row), neighbours joined by a short thick link; each bead an outlined circle, lightly filled, with the amino
   acid's three-letter code inside. `seq`: 2 to 6 codes, or translated from the subject. Bead colours cycle
   `c1`, `c3`, `c4`, `c2`. Draw-on: bead by bead from the first.
4. `cell` (w 1): a cell in one phase of the cell cycle, drawn large: an outer membrane (round, slightly
   irregular), a nucleus, 2 chromosomes (one `c1`, one `c2`). `phase`:
   - `G1`: each chromosome a single rod inside the nucleus.
   - `S`: one chromosome already doubled (an X: two rods joined at the middle), the other still single.
   - `G2`: both doubled, the cell 15 % larger.
   - `M`: no nucleus outline, the cell pinched in the middle into a figure of eight, one rod of each pair at
     each side, thin spindle lines from the two poles.
   The four phases side by side must read as a story with no words.

Each tile: `pack: 'bio'`, a `use` line (at most 90 characters, plain words), a `schema`, and an `S.issue` naming
the limit when the letters cannot fit at T with `ctx.minFont` (for example "helix: at most 7 bases at this size").

## Proof (your own files only)

- `tiles-bio.html`: copy the pattern of `parts.html`; load `engine/tiles.js` and `engine/tiles-bio.js`. Frame 1:
  `helix`, `strand`, `chain` in a row from the subject `ATGGCCTGG` at T = 300 (it must show ATGGCCTGG, AUGGCCUGG
  and Met, Ala, Trp). Frame 2: the four `cell` phases in a row at T = 300. A `?q=0.5` view at half draw-on.
- Shots in `out/tiles-review/bio/`: `dogma-rose.png`, `dogma-night.png`, `cells-rose.png`, `cells-night.png`,
  `half.png`, and `small.png` (all seven views at T = 170). Look at them yourself; fix what a student could not
  name or what is wrong biology.
- `test/tiles-bio.test.mjs` (node --test): the genetic code (ATG Met, GCC Ala, TGG Trp, TTT Phe, AAA Lys, GGG
  Gly, the three stops; `ATGGCCTGG` gives `AUGGCCUGG` and Met, Ala, Trp; `ATGTAAGCC` gives Met only; all 64
  codons map to one of 20 amino acids or stop); each tile registers with pack, use and schema; draws at T = 170
  and T = 300 without throwing; uses at least 6 drawn primitives; never passes a raw hex colour. Load the kit
  the way the existing tests do, then run `engine/tiles.js` and `engine/tiles-bio.js` in the same context.

## Report

One bold sentence; then: the files, the last lines of your test run, the shot paths, the tile you are least
happy with and why, and anything you could not do.
