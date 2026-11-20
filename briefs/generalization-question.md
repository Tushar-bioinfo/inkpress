# Design question: pictured teaching assets that work for ANY topic

You are a design adviser. Do not edit any file. Read, think, answer in at most 600 words. Another worker is
editing this folder right now, so some files are mid-change; that is expected.

## The product

Inkpress (this folder) is a kit that lets an AI agent make a hand-drawn, riso-print teaching figure by choosing
a form, filling in data and running one command. The agent does not draw and does not look at the output; the
kit owns layout, type, colour and motion and fails the build on overlap, small type, off-centre layout and so
on. Goals, in the owner's order: the PICTURE explains and text only names things; cheap in tokens; a weaker
model can reproduce it; no generic AI look.

Read: `plugin/SKILL.md` (what the agent is told), `cards/slot.md` (the escape hatch: one custom drawing),
`engine/parts.js` (today's 9 reusable drawn parts), `forms/flow.js`, and `forms/blocks.js` if it exists (a new
form being built now: a pipeline of pictured blocks with 13 hard-coded kinds: image, map, field, mask, encoder,
decoder, unet, layer, op, vector, bars, tokens, grid). `out/blocks-review/instanseg-night.png` is its first output.

## What went wrong

Asked "show how the InstanSeg architecture works", one agent drew six empty named circles; another drew tiny
abstract glyphs with names floating far away. Both passed every check. The owner's verdict: the assets must be
clear and precise enough to know what they are, and when they change you must see what changed; agents cram
everything into one row or one figure and should split, or use two rows, columns and the centre.

## The new constraint (the reason for this question)

The owner says: deep-learning and biology/bioinformatics assets help me most, BUT the plugin is for a wide
audience and must teach any topic (physics, chemistry, history, economics, maths, computing, medicine...).
The 13 hard-coded kinds above are a deep-learning and cell-segmentation set. That does not generalise.

## What I lean toward (attack it; do not just agree)

1. Separate layout from pictures. `blocks` becomes topic-neutral: columns, forks, one or two rows, arrows,
   names, the split rule, the draw-on motion. A block is any registered part.
2. Parts live in packs with one contract (`name, pack, use, data schema, footprint, draw(S, params, size, progress)`):
   a small `core` pack of topic-neutral pictures of DATA SHAPES (pixel grid, table, list of words, bars, curve,
   bracketed vector, dot matrix, stack of sheets, document), then domain packs (`dl`, `bio`, later others).
   The chooser shows the agent only the packs that match its topic words, to keep the card short.
3. No part fits: the agent writes ONE custom part in one file (same pens, same checks), uses it as a block,
   and `ink keep` saves it to the user's library so it is a ready part next time.
4. More layout archetypes than a row: centre piece with parts around it, before and after, a zoom-in inset.

## Answer these, concretely

A. Is "neutral layout + packs of parts + a custom-part escape" the right cut? If not, what is, and why?
B. Name the smallest set of topic-neutral pictures (10 to 16) that would let an agent picture most school and
   university topics without a domain pack. For each: one line on what it draws and what data it takes.
C. For a topic with no part at all (say "how a bill becomes law" or "the Krebs cycle"), what is the cheapest
   path that still gives a picture that explains? Be honest about where this approach simply fails.
D. The agent never looks at the output. Which automatic checks could catch a meaningless or unrecognisable
   picture? Say which are cheap and reliable and which are wishful.
E. Rules an agent can follow for when to split one figure into several, and which layout to pick.
F. The biggest risk in my lean, and what you would cut.
