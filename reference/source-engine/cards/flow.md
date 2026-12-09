# form: flow
use: a short process: stages as pictures or values joined by arrows, and how much survives it
not: branching choices (use tree) or more than 7 stages
ops: sequence, transform | inputs: steps
variants:
- row: 2-7 stages left to right; wraps into two aligned rows from 4 up when larger
- snake: 5-7 stages: splits cleanly into two aligned rows past 4
- cycle: a loop that comes back to its start: stages on a wide ellipse
tiles:
- table: cols, rows, lit, cut (schema: ink catalog --inspect tile:table)
- tally: total, of, lit, cut (schema: ink catalog --inspect tile:tally)
- curve: y, y2, mark (schema: ink catalog --inspect tile:curve)
- vessel: level, count (schema: ink catalog --inspect tile:vessel)
- graph: nodes, edges, directed, lit (schema: ink catalog --inspect tile:graph)
- doc: lines, lit, cut, add (schema: ink catalog --inspect tile:doc)
- line: min, max, ticks, marks (schema: ink catalog --inspect tile:line)
- helix: seq (schema: ink catalog --inspect tile:helix)
- strand: seq (schema: ink catalog --inspect tile:strand)
- chain: seq (schema: ink catalog --inspect tile:chain)
- cell: phase (schema: ink catalog --inspect tile:cell)
schema:
- data: { steps: [{ name: string(<=14), value?: number, part?: "lamp"|"photon"|"atom"|"dial"|"gauge"|"cuvette"|"wheel", tile?: { kind, ...fields }, via?: string(<=14), result?: string(<=16) }]{2..7}, subject?: { dna?, ... }, unit?: string, showSteps?: bool, showResults?: bool }
params:
- (none)
example: {"form":"flow","variant":"row","data":{"steps":[{"name":"sample","value":120},{"name":"extract","value":84},{"name":"amplify","value":60},{"name":"read","value":48,"part":"gauge"}]},"params":{}}
