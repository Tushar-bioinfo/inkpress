# W3-B Stage 1 decisions (locked picks)

| Atlas item | Pick | Source | Notes from the user |
|---|---|---|---|
| form-whole-grid + form-tree-topdown | **A · plain labels** | round 1 `proto.js` `wholeTreeScene('A')` | picked as is |
| form-flow-snake | **A · verb on the arrow** | round 2 `proto-r2.js` `flowScene('A')` | remove the question line; rows shifted down 24 px into the freed band |
| form-blocks (pipeline) | **A · pictures + names** | round 2 `pipeScene('A')` | remove the question line; whole pipeline centred in the stage |
| blocks kind "op" | **C · pictogram disc** | round 2 `opScene('C')` | read from "w3b - C" (not annotated separately) |
| blocks kind "bars" | **C · rows → one whole** | round 2 `barsScene('C')` | read from "w3b - C" (not annotated separately) |

Confirmation render: `w3b-picked-1.png` (flow A, pipeline A, whole + tree A), `w3b-picked-2.png` (op C, bars C),
gates in `gates-picked.json` (10 frames, all zero, no glow on the round-2 picks).
Round 1 flow / blocks (`w3b-g1-*.png`, `w3b-g2-*.png`) were rejected: too much per scene, poor glows, unclear teaching point.

Stage 2 carry-overs:
- tally + line stage pictures are redrawn in the prototype; the engine tiles (engine/tiles-core.js, not W3-B's file)
  emit 11 small-shape-offset reg violations per frame and need their own fix, or flow.js needs a guarded override.
- flow `steps[i].via` (verb on the hop) is new optional caller data; results under stages are derived from tile fields.
- op pictograms are keyed by symbol (+, x, ReLU, softmax) with a text fallback for any other symbol.
- bars C draws the stacked whole directly (S.bar cannot be rotated).
