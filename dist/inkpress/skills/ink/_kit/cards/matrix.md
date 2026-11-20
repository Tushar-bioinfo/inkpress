# form: matrix
use: a small matrix (up to 4 x 4) in brackets: find an entry, multiply row by column, or see its values as tone
not: bigger than 4 x 4, or when the rows are records with named columns (use table)
ops: transform, calc, lookup | inputs: matrix
variants:
- grid: one matrix; one row and one column light up and their crossing is read out
- multiply: a times b (or a times a column x): each result cell is one row times one column
- heat: cells shaded by value so the pattern shows; figures only where they fit
schema:
- grid/heat: { a: [[number]{1..4}]{1..4} }
- multiply: { a: [[number]{1..4}]{1..4}, b?: [[number]{1..4}]{1..4}, x?: [number]{1..4} }
params:
- row: 0..3 (default 0)
- col: 0..3 (default 0)
example: {"form":"matrix","variant":"multiply","data":{"a":[[1,2],[3,4]],"b":[[2,0],[1,3]]},"params":{}}
