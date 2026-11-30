# v3 art pass: surfaces and tables (not committed)

The redo of the two looks the owner rejected in `atelier/probe-v3/`: the material surfaces
(`L.texture`, `L.shine`, `L.shade`) and the data table (`L.table`). `atelier/probe-v3/` is the untouched "before".

| Look at | File | What to watch |
|---|---|---|
| Surfaces, before and after | `before-after-surfaces.png` | Do the five materials now read as one engraved print, not as five cartoon icons? Are they still calm when dimmed? |
| All eight surfaces lit | `surfaces-after.png` | Do the cell, the leaf and the tissue use the same marks as wood and steel without looking decorated? |
| Table, before and after | `before-after-table.png` | Open header and rules instead of the slab; key tags, NaN and washed totals stay quiet; decimals line up. |
| Table in motion | `table-strip-after.png` | The pink band slides, the Rome row leaves a dashed slot and lands as a washed row. |
| Night theme | `table-night-after.png`, `surfaces-night-after.png` | Nothing breaks on the dark paper. |

Rebuild: `plugin-fable/bin/fable check v3art --dir atelier/probe-v3-art`, then
`plugin-fable/bin/fable strip v3art --moving --dir atelier/probe-v3-art`, then `bash atelier/probe-v3-art/board.sh`.
The two night stills come from `fable still v3art table.1 --theme night` and `fable still v3art stuff.3 --theme night`.
