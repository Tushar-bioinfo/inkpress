# Inkpress

One hand-drawn riso-print look for every teaching visual. The picture explains; text only names things.
An agent picks a ready form, fills in data, and runs one command. The kit draws the figure, checks it
(type size, overlap, centre, motion, every number) and exports it.

| You want | Command |
|---|---|
| a picture (PNG) | `ink build figs/x.json --format still` |
| a slide deck (.pptx) | `ink build figs/*.json --format slide --out deck.pptx` |
| a live figure (one HTML file) | `ink build figs/x.json --format html` |
| a scrolling page of figures | `ink build figs/*.json --format page --out lesson.html` |
| a short video (MP4, needs ffmpeg) | `ink build figs/x.json --format video` |

`ink` is `skills/ink/bin/ink`. It needs node 22 or newer and Google Chrome; nothing is installed from npm.

- **Looks:** `plate` (paper sheet) and `poster` (full bleed), each in `rose` (light) and `night` (dark).
- **Forms:** plot, tree, flow, dist, table, matrix, vectors, equation, scale, whole, blocks. `ink card <form>` shows one.
- **Recipes:** ready figures for common topics. `ink pick --q "<words>"` finds one.
- **Modes:** `eco` (ready parts only), `standard`, `premium` (new parts allowed). Set a default with
  `ink profile --set mode=eco`; also `look`, `pal`, `motion`, `library`.
- **Library:** `ink keep figs/x.json` saves a figure you liked; later picks offer it again, and the kit varies
  the arrangement so the same topic does not always look the same.

Use it alone ("draw me ... in my style") or under the class, deck, sketch and video skills: see
`skills/ink/HOSTS.md`.
