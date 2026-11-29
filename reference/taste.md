# Owner's taste — what he picked and said (keep this current)

## 2026-11-29, after seeing round 1 (ten looks) and round 2 (Fable Press lessons)

**Looks he likes: B · Overprint (most) and H · Lab Notebook.** He wants each one improved and polished,
not merged into one. (A first reading of his picker answer said "A · Plate Reborn"; he corrected it:
"B · Overprint".) Not picked: A Plate Reborn, C 4B Sketchbook, D Oil Pastel, E Night Inks, F Blueprint,
G Naturalist, I Cut Paper, J Monograph.

His words, in order:

> "There is too much text in each page, check and remember that it's for a vid. Which will have audio doing
> that job - text needs to be minimal, centered focus on a scene, equation, or whatever is preferred instead of
> having too much going on a page, dividing that into multiple diff to tell the whole story is what I want"

> "I like the overprint the most and the lab notebook, but need something to improve them, polish em"

> "U r doing too much on a single page, get info & idea abt how the story was told in sprint 6 of ink press -
> notice how focus moves from one to another thing. All the things u have put in one page can be divided into
> 3-4 separate ones"

What that means for the work (my reading):

1. **The output is a video.** A voice explains. The picture does not repeat the voice.
2. **Minimal text on screen.** Names and numbers only. No sentences, no title plus how-to-read line, no
   written-out notes.
3. **One centred focus.** One scene, one equation or one figure, in the middle, large.
4. **Each of my old pages is 3 to 4 shots.** Split the story further than feels necessary.
5. **The focus moves.** As in the source engine (`reference/source-engine/`): the picture stays put and the light walks from one part to the next,
   one part per spoken clause; the camera leans in on a part, walks along, then pulls back. The rest stays
   visible but faded. See `reference/teaching/storytelling.md` and `ROUND3.md` section 1 (removed after `fable-v1`).
6. **Two looks, each polished:** Overprint first (two inks, no outlines, big printed numerals), Lab Notebook
   second (graph paper, navy fineliner, highlighters, count the squares). Same film, either look.
7. What he did **not** pick tells as much: no pencil-scribble handwriting all over the page, no dark themes for
   now, no heavy frames or title blocks.

Three rounds of misses so far had one cause: I filled the page. When in doubt, take something off the screen
and give it its own shot.

## 2026-11-29, after round 3 (three narrated films, two looks)

- Asked which look to take further as the main one: **"Overprint"**. Lab Notebook stays as the second look.
- Asked how the storytelling pace feels: "Not watched yet" (no verdict on pace so far).
- On the films and looks as a whole, his words:

> "It looks good , I want to bake all of that into a reproducible plugin as our current plugin is but in ur
> style - do it on a fable/ branch - it should be able to make vids with any topic with new agents like the
> quality of urs - but while being efficient abt token spend , tool calls etc"

My reading: the form (beats, one lit thing, moving focus) and the Overprint look are accepted. The next
measure is not one more film from me, it is whether a new agent with only the plugin's docs makes a film
of the same quality, in few tool calls. The plugin lives in `plugin-fable/` on branch `fable/plugin`.

Earlier taste evidence (six sprints of feedback) is summarised in `reference/problems/complaints-docs.md` and
`reference/problems/complaints-transcripts.md`.

## Probe film verdict (owner, 2026-11-29 evening)

On `atelier/probe-spread/spread.mp4` ("How spread out?"): "the visuals , cuts/editing , focus all like dream, even the
explanation was neat. just a few minor improvements." The number-line scenes I had doubted: "they are perfect , well
centered, sized. no issue on that."
Asked for: a smart way to bring in the technical terms beside the plain intuition, tied to the maths, so nothing is
assumed when the viewer later reads a book. Asked to see it on another topic.
On models: do not make the plugin heavy or noisy with rules to carry weaker models; try cheap (Gemini Hydrogen high)
and strong (Opus 5.5) and see. "Its all your work, i m just here for taste, so own it."
My reading: keep one short guide written for strong models; measure what a weak model does with it; never add rules
for the weak one that cost the strong one.
