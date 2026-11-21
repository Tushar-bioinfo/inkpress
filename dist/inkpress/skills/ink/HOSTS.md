# Inkpress under another skill

The host (`class`, `deck`, `sketch`, `video`, or HTML page) owns story, prose, and layout; Inkpress owns every figure. Never hand-draw a chart, diagram, or table when Inkpress can render it.

| Host output | Build command | Placement |
|---|---|---|
| slide deck (`.pptx`) | `ink build figs/*.json --format slide --out deck.pptx` | 1 figure/slide; `question` = title, `answer` = speaker notes |
| HTML deck slide | `--format still --target slide` | full-bleed `<img>`; put `question` in slide heading |
| wide lesson figure | `--format html --target page` | `<iframe src="x.html" style="width:100%;aspect-ratio:16/9;border:0">` |
| narrow column figure | `--format still --target column` | `<img>` (type enlarged automatically for column width) |
| scrolling lesson page | `--format page --out lesson.html` | complete scrolling HTML with play/scrub/replay & collapsed answers |
| narrated video | `--format video` | 1 MP4 per figure (or 1 tour MP4); host joins + adds voice |
| overview + closer looks | `ink build figs/<tour>.json --format html\|video\|slide\|page\|still` | camera moves across overview -> stops -> overview (`ink catalog --inspect tour`) |

Host rules:
1. Pass `--target` so the kit sets `minFont` from rendered width; never write host text on top of a figure.
2. Match page colours and fonts via `ink tokens --as css` (`--compact` for JSON); never hand-pick hex colours.
3. Build all figures of a lesson in ONE `ink build` call; split topics with > 6 parts into overview + part figures (or a `tour`).
4. Let `vary` diversify repeated topics automatically (`ink init`); compose from parts and use `ink-motion` for animated step-by-step math.
