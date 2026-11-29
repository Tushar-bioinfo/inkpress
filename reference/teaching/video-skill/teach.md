# How an episode teaches

Read this when you write the spine (`SPINE.md`) and when you run the teaching review. `storyboard.md` says how to write `storyboard.json`, and the scripts check the counts. This file holds what every lesson shares. Each lesson also has a **shape**, the order its scenes follow, and that shape has its own file in `shapes/`. Read this file, then only the one shape file you picked (§2).

An episode is a teacher at a desk of paper sheets, drawing and talking to one person. It answers **one question**. By the end, the viewer should be able to:
1. say what the thing does in one sentence of their own;
2. follow it on screen without having to assume anything: every symbol is named, every number comes from a file, and every change to the data is drawn while it is said;
3. say where it breaks.

Each shape file adds what its viewer should also be able to do. If the episode does not reach them all, it is a summary, not a lesson. Cut scope before you add detail.

## 1. Budget and series
- **Size of an episode.** At most 3 new ideas and 800–1,150 spoken words. Plan at about 185 words per minute (the default voice measures about 177; see `voice.md`), so with think stops and result holds an episode runs about 6–9 minutes. Spend the words on depth: stay on one board state longer and give it more context, the why and what each result means. Do not spend them on extra scenes. An episode never runs over 10 minutes (the 19.8 MB file limit); if it does not fit, cut an idea or split the topic.
- **A short start.** The `hook` takes at most 45 s. It opens on a concrete case or result, says what problem it shows and why that matters, and ends on the episode's question. There is no plan or road-map beat (see `voice.md` §2).
- **A series.** A topic with more than 3 new ideas becomes a series.
  - The default split is What / How / Why: what it is, worked once; how it works in full on the same toy; why it works, where it breaks, and what comes next.
  - A paper usually splits into three: the problem and the idea, then the method, then the results and limits.
  - Write every episode's question before episode 1, as the series plan in `series.json` (`memory.md`, "The series plan"): each episode's question, its part (What, How or Why), its new ideas (at most 3) and what it builds on. Keep one toy example for the whole series (in *follow the data*, keep one input).
  - Example, knowledge distillation: part 1 (What) soft targets and temperature; part 2 (How) the loss, KL divergence and the T² factor; part 3 (Why) one gradient step, and where distillation fails.

## 2. Pick the shape
The shape follows the depth the user asked for (`SKILL.md`, "Start") and the topic.

| Shape | Use it when | File |
|---|---|---|
| *follow the data* (`follow-the-data`) | The user wants the big picture of a system or a paper: what goes in, what each stage does to the data and what it keeps, and what comes out, with one close look at the key trick. | `shapes/follow-the-data.md` |
| *build it by hand* (`build-by-hand`) | The user wants a working understanding of one method: a tiny toy worked by hand, then the formula, where it breaks and where else it applies. | `shapes/build-by-hand.md` |
| *ground up* (`ground-up`) | The user wants the full maths from scratch: a series from level 1 up, with the missing ideas as its first episodes. | `shapes/ground-up.md` |

Big picture usually means *follow the data*, working understanding means *build it by hand*, and full maths means *ground up*. You may mix: a *build it by hand* lesson may follow its data for one stretch with the `input`, `stage`, `close-up` and `output` scenes, and a *follow the data* lesson may work its close-up by hand. The check warns when the depth and the shape disagree, so say why in the spine when you mix on purpose.

Write the choice down in two places. In `SPINE.md`, item 0 (**Start**) gives the user's answers (what they know, depth, effort), the shape and the main story style, each with one line on why. In `storyboard.json`, set `shape`, `style`, `depth` and `effort` (`storyboard.md`). The story styles are in `styles.md`.

## 3. Scene kinds every shape uses (each scene has one `kind`; a scene is made of timed beats)
Each shape file adds its own kinds and gives the order.
| Kind | Job |
|---|---|
| `hook` | Open on a concrete case or result, say why it matters, and end on the question. No road map. |
| `problem` | The need before the method: a guess that fails, or two cases the obvious number cannot tell apart. |
| `need` | The Need-first table, drawn one row per beat, before the first method scene. Skip it only when Need first is empty. |
| `picture` | What the numbers look like (a drop, an area, a path), after they are known. |
| `formula` | Our numbers first; then the symbols in the same places, each term named. |
| `mechanism` | The whole process as a flow, once each part is known. Zoom out, then back in. |
| `what-if` | Change one input and show what moves. |
| `compare` / `misconception` | Two cases side by side; or the wrong idea, shown failing, then the fix. |
| `evidence` | (Papers) what was tested, against which baseline, how big the gain was, and what was not shown. |
| `limits` | Where it breaks, on the toy (or the input) where possible. Never skipped. |
| `recap` / `next` | The rule sentence and 2–3 points; then the tease. |

## 4. Rules for every scene
**Tables for lists.** With 2 or more rows, Where it breaks is drawn as a table in `limits`, after the break is shown on the toy; Do not confuse is drawn as a table in `compare` or `misconception`, or else in the look-alike beat of `transfer`. With one row, use a `compare` or `before-after` picture instead. These scenes use the form `table`; cells are labels of at most five words.

**Name every symbol.** In every scene, not only `formula`, every symbol of a formula on screen is named on screen, including indices and the range of a sum ("j: every class"). The names go in the beat's `labels`.

## 5. Voice and picture (the attention contract)
A viewer cannot re-read speech, and cannot read and listen at once.
- **Plan at about 185 words per minute**; the default voice measures about 177 on the voice alone (`voice.md`). A beat is one new mark on the board and what the voice says about it: usually 20–40 words, never over 50. One new thing per beat still holds. How the voice talks is in `voice.md`.
- **Land the mark with the word.** A mark appears on the word that names it, within half a second.
- **Write, then speak.** Never speak while more than 4 words are being written. Notation is not words: a formula is written term by term on the word that names each term.
- **One thing at a time.** Never talk about one thing while another is drawing.
- **Dim the old.** When a new line starts, dim what is finished.
- **Pause after results.** Hold 2 s of silence after a key result.
- **Think stops are still.** Nothing moves during one. A predict stop lasts 4 s; a compute stop lasts 6 s. Then the answer, with its reason.
- **Say what, then why, then what the result means.** The why is one or two sentences on what the step fixes or what would break without it (`voice.md` §3).
- **Point at the board; do not read it.** Name the row, column or term first, then say only the number the sentence is about, and let the board carry the rest. Never read a vector or column as a list, and never read a table down row by row: point to the one row or cell that matters and say why (`voice.md` §6). Numbers come only from `numbers.json` or `facts.json`, are spoken as written, and are "about" when rounded (`voice.md` §4).
- **Real notation.** Every formula the episode uses is written on the board in real notation (superscripts, fractions, Σ, ≈ for rounded values), built term by term as the voice names each term, and said aloud as in `voice.md` §5. No arrow chains or word equations, on the board or in the voice.
- **Screen holds labels and numbers; the voice holds sentences.** On-screen labels, table cells included, are names of at most five words, in the beat's `labels` (`voice.md` §6). The only full sentences on screen are the question, the rule sentence, and a key definition.
- **Board text: only what the eye needs (the board-text rule).** Board text is what the eye needs to follow while listening: names of things, numbers, the symbol of a quantity, and a short marker of order. It does not restate in words what the narration says, or what a formula on the same row already shows. Step order is a plain `1.` `2.` `3.` (`transformChain` row `n`), never "step 1:". Context comes from the voice and from the one takeaway line; keep a short name beside a symbol only where the symbol alone would be ambiguous to a first-time viewer. From KD v2 s06:
  - good: `1.` left of the row `e^{score}` (the order; the formula says what the step does);
  - good: `temperature` beside `T = 4` (a first-time viewer does not know what `T` is);
  - bad: "step 1: e to the score" left of `e^{score}` (the formula and the voice already say it; write `1.`);
  - bad: "score ÷ T" left of `score/T` (restates the formula on the same row; drop it).
- **Side facts go in a corner tip (the side-fact rule).** A side fact (a constant's value such as `e ≈ 2.72`, a unit, a reminder of a definition, a "remember:" line) is true and useful but is not a step of the worked chain. Draw it with `tip` (`engine/patterns.js`): one per scene at a time, in a free corner of the safe area, at most about six words or one short formula, shown only while the voice uses it. Never squeeze it between rows or beside a label. The main content keeps its 48 / 28 px gaps; the tip keeps 48 px from everything else. A result that points at a value (`too small`, `adds up to 1`, `grew`) is not a side fact: it stays beside its value. From KD v2 s06: `e ≈ 2.72` under the `score` label (bad) became a bottom-right tip during s06.a-b (good).
- **Keys are pictures (the key rule).** A key (legend) that explains a drawing's line styles, colours or marks is drawn as a picture next to that drawing, never as sentences and never as a corner tip (a tip is for a side fact the voice says). One row per entry: a short sample of the mark, then a 1-2 word label. The samples share one column and the labels share one column. Centre the whole key block on the centre x of the drawing's ink, 28 px from the drawing and 48 px from other blocks. From DINOv3 s07: `dashed: Gram teacher / solid: late student` in the top-left corner (bad) became a two-row key under the arrows (good).
- **No hype or filler:** no "amazing", "simply", "just", "as you can see", "let's dive in", and none of the patterns in `voice.md` §7 (colon reveals, chopped fragments, taglines, arrow chains, road maps). No personification: say "the cell's card multiplies A", not "the gene wants".
- **Leads link scenes.** Each scene opens with a spoken lead tied to the last one. Read in order, the leads tell the story alone.

## 6. Visual teaching rules
- **One accent target per beat.** It is the thing the voice names.
- **Colour meaning holds all episode:**
  - blue: a model's prediction;
  - green: measured or correct;
  - red pencil: a problem;
  - terracotta: the one thing not to miss;
  - yellow highlighter: the key phrase.
  - On a data board the classes take the notation colours in `data-visuals.md` §2 instead, and data is never blue.
  - On the board the same pens draw in riso inks, so the meanings hold: terracotta draws orange, red draws riso red, green a riso green, and the highlighter lime. Use the pen names; the engine picks the ink. On the board the highlighter (look H2, the board's default) is an opaque lime felt stroke over the box you give it plus 4 px in each dimension (n+4 × m+4), centred on the text; give it the text's box with 8 px of room on every side, so the text sits free in the middle as in the opaque band so the room is even on all four sides; write the marked phrase in the ink `d.highlight` returns (`color: mark.text`, dark), never chalk on lime. Paper keeps its see-through highlighter.
- **Metaphor drawings map the mechanism.** If removing a part would not change the meaning, it is decoration: cut it.
- **Visual variety.** Every scene names its `visual:` (a metaphor and a layout from the menu in `scene.md`). The script blocks a layout repeated too often. Choose an analogy and drawings the series has not used yet.

## 7. Sourced topics (papers)
- Every number and claim, on screen or spoken, is in `facts.json` with its source and place (section, figure, page).
- A gain without its baseline is never shown.
- Sources appear on the last sheet and on the artifact page.

## 8. Teaching review (gate 6)
Each question is written so that yes is a pass. Answer each with yes, or fix the spine or storyboard. Use the transcript and contact sheets, not the code. Answer these, then the questions in your shape file.
1. Does every symbol appear only after the number or picture it stands for is on screen? (In *build it by hand* the number is worked; in a close-up that uses a picture, the picture is enough.)
2. Does the voice always talk about what is drawing at that moment, and stay quiet while more than 4 words are being written?
3. Is every vector or column pointed at, not read aloud as a list?
4. Is every formula written in notation and said aloud?
5. Does every scene pass the self-check in `voice.md` §9?
6. Does every spoken claim have its own picture, drawn while it is said (`voice.md` §8b)? A label that only repeats the number does not count.
7. Did every Need-first idea appear in the table before it was used?
8. Is every symbol in every formula named on screen?
9. Is every board text something the eye needs (a name, a number, a symbol or a `1.` order marker), with no words that repeat the voice or the formula on the same row, and no "step 1:" (§5, board-text rule)? A chain step is named by its formula; the voice says what it does.
10. When a table is on the board, does the voice point to what matters instead of reading it out?
11. Is the main subject big on the sheet, not small in one part of it?
12. Does every item on every contact sheet have clear air around it, with no label, legend or caption pressed against its neighbour (at least 28 px from a caption to its own subject, 20 px from a matrix to its caption stack and 10 px between its lines, 48 px between two separate blocks)? Is the content block centred in the height it leaves, with the space under it planned for a later beat rather than left empty (`off-centre`)?
