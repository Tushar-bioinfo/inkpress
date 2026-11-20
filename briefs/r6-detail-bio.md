# Biology tiles, drawn detailed; bigger DNA copies in PCR

Read `briefs/r6-detail-common.md` first: the owner's words, the samples, the rules and the engine API are there.

YOUR files: `engine/tiles-bio.js`, `test/tiles-bio.test.mjs`, `test/forms1.test.mjs`, `forms/flow.js` (item 5 only), NEW
`out/detail-review/bio/`. Others at work: the net worker in `engine/detail-net.js`, `engine/tiles-core.js`,
`test/detail-net.test.mjs`; the tissue worker in `engine/detail-tissue.js`, `forms/blocks.js`, `cards/blocks.md`,
`test/detail-tissue.test.mjs`. I own `engine/ink.js`, `engine/tiles.js`, `plugin/`, `cards/slot.md`. Do not touch
theirs.

Shared tests: `test/forms1.test.mjs` belongs to the bio worker; `test/forms3.test.mjs`, `test/badges.test.mjs`,
`test/tour.test.mjs` to the tissue worker. If a check in a test that is not yours fails because a picture of yours
changed shape, do not edit that test: change your drawing if the check is right, else name the check and why it
is outdated in your report.

The four tiles keep their names, fields and footprints; only the drawing changes. Also expose each as
`Ink.detail.<name>(S, box, opts)` so a slot can call it. Tiles keep their `parts` ids (rule 7).

## What to build

1. **helix.** The DNA of the dna view in detail2.slot.js: the back strand segments at alpha 0.35, each rung split
   in two at the pair's centre, hydrogen-bond dots between the halves (3 for G-C, 2 for A-T), the front backbones
   heavier with paper phosphate beads, the coding letters below in their base colours. The four bases must be told
   apart at a glance in both palettes and in greyscale: today A and G look alike in rose, and so do T and C. Use the
   textbook cue (a purine rung, A or G, is longer than its pyrimidine partner, about 58 : 42 of the gap) and four
   base colours that differ in lightness as well as hue. Check by converting a still to greyscale. Unzipping (the
   tile's open state, if any) shows the free bases.
2. **strand.** RNA: one backbone with beads, bases as short teeth in the same four-colour code (U in T's place),
   letters below.
3. **chain.** The folded protein chain: amino-acid beads as registered circles with a 2.2 px outline, peptide
   bonds as short links, a side-chain stub on each bead, the 3-letter codes as today.
4. **cell.** The cell of the cell view in detail2.slot.js: membrane as two lines, nucleus with its envelope, pores,
   chromatin and nucleolus, rough ER with ribosomes, Golgi with vesicles, mitochondria with cristae, lysosomes. At
   small T keep only the membrane, the nucleus with its nucleolus and 2 mitochondria. The phases (G1, S, G2, M)
   must still read: chromosomes drawn as sister chromatids joined at a centromere, condensed and lined up in M.
5. **PCR copies.** In `out/room-review/after5/pcr-doubling.png` the DNA copies are separate but about 50 px tall.
   Make each copy at least 70 px tall in that figure: a bigger stage picture in flow when a tally of tall units
   asks for it, or a tighter helix unit. The room checks keep passing.

## Stills (out/detail-review/bio/, rose and night)

The recipes `pcr-doubling`, `cell-cycle`, `central-dogma`, `rna-codons`, `codon-lookup`, and `dogma-tour` at the
first overview and the first stop. Each tile alone at the largest and the smallest T. `out/detail-samples/now-more.json`
(helix and cell in a blocks row) for before and after. A greyscale copy of the helix still.
