# Inkpress under another skill

The host (class, deck, sketch, video, or any page you write) owns the story, the words and the page.
Inkpress owns every figure. The host never draws its own chart, diagram or table when Inkpress can.

| Host output | Build with | Place it |
|---|---|---|
| slide deck (.pptx) | `ink build figs/*.json --format slide --out deck.pptx` | one figure per slide; `question` = slide title, `answer` = notes |
| slide in an HTML deck | `--format still --target slide` | `<img>` full-bleed; put `question` in the slide's own heading |
| lesson page, wide figure | `--format html --target page` | `<iframe src="x.html" style="width:100%;aspect-ratio:16/9;border:0">` |
| lesson page, column figure | `--format still --target column` | `<img>`; the kit already enlarged the type for a narrow column |
| a whole page of figures | `--format page --out lesson.html` | done: one scrolling file; plays on scroll into view with quiet play/pause, scrub, replay controls and collapsed answer disclosure |
| narrated video | `--format video` | one MP4 per figure; the host adds voice and joins them |
| overview + closer looks (a tour) | `ink build figs/<tour>.json --format html\|video\|slide\|page\|still` | one live view, MP4, deck, page or stills in tour order: overview, each stop, overview again |

Rules for the host:
1. Tell `--target` where the figure will be shown; the kit sets the smallest type from it.
2. Write no text on top of a figure. Captions, questions and answers go beside it in the host's own type.
3. Host colours and fonts: `ink tokens --as css` gives the palette and font names as CSS variables, so the
   page around a figure matches it. Do not hand-pick colours.
4. One `ink build` call for all figures of a lesson, not one per figure.
5. A topic with more than 6 parts is an overview figure plus one figure per part, in that order (a page stacks
   them; a deck gives each its own slide; a video shows the overview first). Never one figure with everything.
   When the part figures are closer looks at parts of that ONE overview, join them as a tour (`ink card tour`):
   the kit moves the camera into each part and back, so the learner never loses the whole.
6. The same topic drawn again gets a different arrangement by itself (`vary`); never change meaning, sizes
   or colours to make it look new.
7. Pick and compose parts rather than copying whole figures or scenes; for anything that moves, use `ink-motion`.
