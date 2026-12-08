# Reference: the sources Fable was derived from

Everything here is read-only. Fable sessions read these files to learn why the plugin works as it does.
Nothing in this folder is run by the plugin, and nothing here is edited except paths and names in the notes.

`source-engine/` is a copy of the Inkpress engine at commit `7237ab3` (VERSION 2.0.0). It is a frozen snapshot, never edited, never run by the plugin, and **not** a narration style source.

| Path | What it is | What Fable took from it | What must not come back |
|---|---|---|---|
| `source-engine/` | Frozen Inkpress engine snapshot at `7237ab3`. | Film grammar: center, lean, walk, back, cut. | Engine code inside the plugin; old narration rules. |
| `source-engine-anatomy.md` | Pipeline, layers, looks, pens, lint, and 6-build proof. | One 1920 x 1080 page shot by headless Chrome. | Pen, fill and lint rules tied to old looks. |
| `baseline/` | Six 1920 x 1080 stills from the source engine proof. | Before picture of the old look. | Heavy plate frame; unapproved looks. |
| `teaching/v4-style.md` | Locked V4 teaching style (12 principles, `matters:`, K1–K7). | Atomic beats, Zero-Assumption, isolated contrasts, Smart Adaptive pauses. | Telegraphic commands, digit recitals, nicknames. |
| `archive/v1-v3/teaching/` | Retired v1/v3 teaching notes (`teaching-style.md`, `storytelling.md`, `video-skill/`). | Historical lineage only (never copy into new films). | Fixed pause tables, stock term bridges, short captions. |
| `archive/examples-v1/` | Retired v1 example films (`spread`, `least-squares`, `softmax`, `dogma`). | Historical archive only (replaced by `plugin-fable/examples/eigenvectors.js`). | Numeric pauses, nicknames, telegraphic cadence. |
| `problems/complaints-docs.md` | Owner complaints mined from project docs. | Faults to avoid and fixes that flipped back and forth. | Wrong focus/glow, crowded layouts, text in boxes. |
| `problems/complaints-transcripts.md` | Owner's own words from 196 session transcripts. | Owner's taste constraints, typos kept. | Crammed pages, plain cards, lost look. |
| `taste.md` | What the owner picked while Fable was made. | Overprint look, minimal text, centred moving focus. | Full page of text, title blocks, pencil scribble. |

## Old exploration

Older exploration (ten look samples, first engine prototype) was removed after `fable-v1`. `plugin-fable/` replaced it.
To see it, run `git show fable-v1:atelier/fable/<path>`, or list it with `git ls-tree -r fable-v1 atelier/fable`.
