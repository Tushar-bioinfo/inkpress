# Reference: the sources Fable was derived from

Everything here is read-only. Fable sessions read these files to learn why the plugin works as it does.
Nothing in this folder is run by the plugin, and nothing here is edited except paths and names in the notes.

`source-engine/` is a copy of the Inkpress engine at the commit in `source-engine/SNAPSHOT_SHA`. That is the
version whose storytelling Fable follows. It is a read-only copy: it is never edited and never run by the plugin.

| Path | What it is | What Fable took from it | What must not come back |
|---|---|---|---|
| `source-engine/` | The Inkpress engine at commit `7237ab3` (VERSION 2.0.0). | The film grammar: center, lean, walk, back, cut. | Engine code inside the plugin. |
| `source-engine-anatomy.md` | How the source engine builds a figure: pipeline, layers, looks, pens, lint, and a proof of 6 builds. | One 1920 x 1080 page shot by headless Chrome. | Pen, fill and lint rules that are tied to the old looks. |
| `baseline/` | Six 1920 x 1080 stills that the source engine built for that proof. | A before picture of the old look. | The heavy plate frame and the dark Night look. The owner did not pick them. |
| `teaching/teaching-style.md` | The teaching method, taken from the sources below. | The order "build it by hand", the moves, the term bridge and the voice. | 20 to 40 words on one board state. |
| `teaching/storytelling.md` | How the source engine moved focus, beat by beat, with counts. | One lit thing per spoken clause; the rest fades to about 0.3. | The one-page timed table and a title card in every room. |
| `teaching/video-skill/teach.md` | Unchanged copy of the owner's video skill file on how an episode teaches. | The six-line brief and the outcomes of a lesson. | The skill's own look and board layout rules. |
| `teaching/video-skill/build-by-hand.md` | Unchanged copy of the owner's shape file "build it by hand". | A tiny toy worked by hand, then the formula, then where it breaks. | The skill's own look and board layout rules. |
| `problems/complaints-docs.md` | The owner's complaints about the Inkpress look, mined from project docs. | The list of faults to avoid, and the fixes that flipped back and forth. | Wrong focus and glow, crowded layouts, text in boxes. |
| `problems/complaints-transcripts.md` | The owner's own words about the look, from 196 session transcripts. | The owner's words, typos kept. | Crammed pages, plain cards and boxes, an approved look lost again. |
| `taste.md` | What the owner picked and said while Fable was made. | Overprint as the main look, minimal text, one centred focus, a moving focus. | A full page of text, title blocks, pencil scribble. |

The two video-skill files were copied from the owner's video skill (`~/.claude/skills/video/`). `teaching-style.md`
names them as its sources.

## Old exploration

Older exploration (ten look samples, first engine prototype) was removed after `fable-v1`. `plugin-fable/` replaced it.
To see it, run `git show fable-v1:atelier/fable/<path>`, or list it with `git ls-tree -r fable-v1 atelier/fable`.

The Inkpress files that sat at the branch root (595 files, a different Inkpress version from `source-engine/`) were removed after `fable-v1` too. List them with `git ls-tree --name-only fable-v1`.
