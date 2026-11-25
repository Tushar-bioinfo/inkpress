# form: matrix
use: a small matrix (up to 4 x 4) in brackets with names, roles, shape chips, row/col labels, and optional +b bias
not: bigger than 4 x 4, or when the rows are records with named columns (use table)
ops: transform, calc, lookup | inputs: matrix
variants:
- grid: one matrix; one row and one column light up and their crossing is read out
- multiply: a times b (or a times column vector x, plus optional bias b): each result cell is one row times one column
- heat: cells shaded by value so the pattern shows; figures only where they fit
schema:
- grid/heat: { a: array or { values, name?, role?, rows?, cols? }, name?: string(<=12), role?: string(<=20), rows?: role string or [names] or { role?, names? }, cols?: role string or [names] or { role?, names? }, rowRole?: role of every row / column, e.g. "feature" (alias of rows.role / cols.role), colRole?: role of every row / column, e.g. "feature" (alias of rows.role / cols.role), readout?: heat only: 'det' docks det A (2 x 2 or 3 x 3); default no readout }
- multiply: { a: array or { values, name?, role?, rows?, cols? }, b?: array or { values, name?, role?, rows?, cols? }, x?: array or { values, name?, role?, rows?, cols? }, bias?: array or { values, name?, role?, rows?, cols? }, out?: { name?, role?, rows?, cols? } (output is computed) }
params:
- row: 0..3 (default 0)
- col: 0..3 (default 0)
example: {"form":"matrix","variant":"multiply","data":{"a":[[1,2],[3,4]],"b":[[2,0],[1,3]]},"params":{}}
