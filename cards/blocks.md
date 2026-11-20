# form: blocks
use: how a model or a system works: real pictures or tiles of data and stages, in a row, loop, or hub
not: a process with no pictures to show (use flow) or more than 6 blocks in a row
ops: sequence, transform | inputs: steps, parts
kinds:
- image: { kind: "image", name, soft?: bool } — pixel grid shaded by intensity (soft = blurry reconstruction)
- map: { kind: "map", name, peaks?: bool } — distance-to-edge heatmap with optional c3 peak dots
- field: { kind: "field", name } — short arrow in each object pixel pointing to its peak
- mask: { kind: "mask", name } — each object filled in c1/c3/c4/c2 with an ink outline
- encoder: { kind: "encoder", name, sizes?: [int]{2..3} } — narrowing trapezoid with bars and optional sizes
- decoder: { kind: "decoder", name, sizes?: [int]{2..3} } — widening trapezoid (mirror of encoder)
- unet: { kind: "unet", name } — 5 U-shaped bars with arrows and 2 dashed skip-connection arcs
- net: { kind: "net", name, layers: [int]{2..4, 1..5}, lit?: [int] } — neural-net tile (alias of graph)
- layer: { kind: "layer", name, size?: num } — column of shaded cells with optional size
- op: { kind: "op", name?, text?: str(<=7) } — small connector circle (+, x, ReLU, softmax)
- vector: { kind: "vector", name, values: [num]{2..5} } — column of numbers in tall brackets
- bars: { kind: "bars", name, names: [str]{2..5}, values: [0..1]{2..5} } — framed horizontal bars with values
- tokens: { kind: "tokens", name, names: [str]{2..6} } — column of words on highlighter blocks
- grid: { kind: "grid", name, values: [[0..1]]{2..6 square}, rows?, cols? } — matrix of dots sized by value
- any registered tile (Ink.tiles(): table, tally, curve, vessel, graph, doc, line, helix, strand, chain, cell)
tiles:
- table: small data table with header rule, lit row and cut rows (cols, rows, lit, cut)
- tally: counted units (dot, person, coin, dna, cell) with lit, cut, total and of
- curve: small line plot with axes, optional second line and marked point (y, y2, mark)
- vessel: open vessel with liquid level and optional floating dots (level, count)
- graph: nodes and links (nodes, edges, directed, lit), or layered net (layers)
- doc: folded-corner page with text strokes, lit, cut and added lines (lines, lit, cut, add)
- line: number line with end values, lollipop marks and shaded span (min, max, marks, span)
- helix: DNA double helix with split base-pair rungs, H-bonds and coding letters
- strand: single-stranded RNA backbone with beads, coloured base teeth and letters
- chain: folded protein chain of registered amino-acid beads, side chains and codes
- cell: cell in G1, S, G2, or M with double membrane, organelles and chromosomes
schema:
- data: { blocks: [Block|[Block,...]]{2..6} (<=8 total; Block={kind, name?(<=12,1-2 words), ...}), scene?: "cells"|"digit"|"tissue"|{tissue:"colon",stain?:"he"|"dab"|"fluo",seed?:int}|{labels:[[int]]}|object, subject?: "cells"|"digit"|"tissue"|{tissue:"colon",stain?:"he"|"dab"|"fluo",seed?:int}|{labels:[[int]]}|{dna:str}|object, arrange?: "auto"|"row"|"loop"|"hub", flow?: "out"|"in" }
params:
- (none)
example: {"form":"blocks","data":{"scene":"cells","blocks":[{"kind":"image","name":"image"},{"kind":"unet","name":"U-Net"},[{"kind":"map","name":"seeds","peaks":true},{"kind":"field","name":"embed"}],{"kind":"mask","name":"mask"}]},"params":{}}
