# Fable round 1 — ten visual directions (shared brief for implementers)

## What this is

The owner has a hand-drawn teaching-figure engine ("Inkpress"). After six sprints he is still unhappy with how
it looks and how well it teaches. We are showing him **ten different visual directions**, three pages each, so he
can pick a taste. All ten draw the **same three lessons** with the same numbers, so only the look and the layout
differ. Direction A (`directions/plate/`) is finished and is your working example and quality bar.

Your job: build the directions assigned to you. For each one write `directions/<id>/theme.js`, `p1.js`, `p2.js`,
`p3.js`, render them, look at the PNGs, and fix until they are clean. Read `API.md` first, then the plate files.

## The three pages (same content in every direction)

1. **Least squares** (`data.fit`): six points; a poor line (slope 0.30) and the best line (slope 0.87); each miss
   drawn as a square whose side is the miss, so its area is the squared error; total area 6.71 versus 0.94; the
   bowl curve (total area for every slope) with both lines marked on it.
2. **Softmax** (`data.softmax`): prompt "the cat sat on the ___"; words mat, sofa, moon with scores 2.0, 1.0, 0.1;
   e^z = 7.39, 2.72, 1.11; sum 11.21; shares 0.66, 0.24, 0.10 (sum 1.00); the e^z ramp curve showing why a small
   lead in score becomes a big lead; one whole bar cut into the three shares. It must contain a real **table**.
3. **Central dogma** (`data.dogma`): DNA ATG GCC TGG TAA -> mRNA AUG GCC UGG UAA -> protein Met, Ala, Trp, Stop.
   Codons must line up with their amino acids. Parts must look like the thing (helix, strand, beads).

You choose the title wording, the composition, which annotations to add, and which part is the hero. Numbers come
from `Fable.data` only.

## Laws (every direction, checked by me on your PNGs)

1. **One page, one question.** A title of at most 6 words that states the takeaway, and one short line that says
   how to read the page. No paragraphs. Notes are at most 2 short lines and point at ink with a leader.
2. **Show, do not assume.** Every number on the page has a drawn twin (a length, an area, a count, a position).
   Every step of a calculation is visible. A reader who knows nothing must be able to follow it.
3. **Big, readable type.** Nothing under 28 px. Labels 30 px or more. A hero number 110 px or more. Text contrast
   4.5:1 or better. Stacked fractions only (`\dfrac`), never a/b.
4. **Nothing behind text, nothing through text.** No pill, card or band behind a label (a thin underline or a
   highlighter swipe under a word, 30 px tall or less, is allowed). No line crossing a label. Never rotate text.
5. **Use the stage.** The drawn content should cover at least 60% of the safe area, balanced around the centre,
   with no dead quadrant and no crammed corner. Figures large; if a thing is the only thing, make it big.
   Align names on shared baselines. Leave air between groups.
6. **Colour is a code.** One meaning per colour across the page (for example pink = the poor line everywhere).
7. **Hand-made, but exact.** Lines wobble, fills have texture, colours overprint; never flat digital fills and
   never plain white paper. Data positions and sizes stay exact.
8. **Detail where it teaches.** Parts look like the real thing. Small careful details keep a learner hooked.

Past complaints from the owner that you must not repeat: crammed layouts; small text; text over lines; plain
circles with a name on top; empty centre; the same grid every time; glows and halos; white cards behind figures;
"looks computer-made"; pretty but does not teach; dull, low-contrast colour.

## How to work

- Work only in `atelier/fable/directions/<your ids>/`. Do not edit `kernel/`, `content/`, `tools/`, `page.html`,
  or any other direction. Put direction-specific helpers inside your `theme.js` (for example on `Fable.<id>Kit`).
  If the kernel is missing something, work around it with `S.raw` or local helpers and tell me in your report.
- Each direction must have its **own layout**, not plate's layout re-coloured. The brief for each direction
  names its layout idea and its signature device. Follow it; improve on it if you see a better way.
- Loop per page: render -> open the PNG and look at it -> fix. Also crop and zoom on dense spots
  (`python3 -c "from PIL import Image; Image.open('out/x.png').crop((x0,y0,x1,y1)).save('out/_crop.png')"`).
  Stop when lint prints `OK`, the laws hold and you would be proud to show it. Typically 4 to 8 render rounds.
- Do not install anything. Do not use the network. Fonts available: 'Space Mono' 700, 'Big Shoulders Display' 900,
  'Bricolage Grotesque' 800, 'Fraunces' 800, 'Inter Tight' 100-900 (variable), 'JetBrains Mono' 600,
  'Shantell Sans' 600 (handwriting), 'Space Grotesk' 600; system: 'Bitstream Charter' (serif, regular/bold/italic),
  'Noto Serif', 'Liberation Serif', 'Courier 10 Pitch' (typewriter), 'DejaVu Sans Mono'; KaTeX fonts by family
  name: 'KaTeX_Main' (classical serif), 'KaTeX_Caligraphic', 'KaTeX_Script', 'KaTeX_Typewriter'.
- No commits, no git commands that change state.

## Report back (caveman style, at most 25 lines)

Per direction: files written, final lint line for each page, sheet path, what you are proud of, what is still
weak, kernel gaps you hit. Say plainly if a page is not clean. Only report what you saw in your own renders.
