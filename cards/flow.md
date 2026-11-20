# form: flow
use: a short process: stages as pictures or values joined by arrows, and how much survives it
not: branching choices (use tree) or more than 7 stages
ops: sequence, transform | inputs: steps
variants:
- row: 2-7 stages left to right; wraps into two aligned rows from 4 up when larger
- snake: 5-7 stages: splits cleanly into two aligned rows past 4
- cycle: a loop that comes back to its start: stages on a wide ellipse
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
- data: { steps: [{ name: string(<=14), value?: number, part?: "lamp"|"photon"|"atom"|"dial"|"gauge"|"cuvette"|"wheel", tile?: { kind, ...fields } }]{2..7}, subject?: { dna?, ... }, unit?: string }
params:
- (none)
example: {"form":"flow","variant":"row","data":{"steps":[{"name":"sample","value":120},{"name":"extract","value":84},{"name":"amplify","value":60},{"name":"read","value":48,"part":"gauge"}]},"params":{}}
