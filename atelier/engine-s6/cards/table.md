# form: table
use: up to 6 rows and 5 typed columns where the table itself is the point; each cell drawn by its type
not: more than 6 rows or 5 columns, or a trend you could show as a line
ops: lookup, calc, compare | inputs: table
variants:
- typed: the plain table: numbers with their bars, chips, ticks, little lines
- lookup: find one cell: its row and column light up, the crossing is the answer
- calc: one number from a column (sum, mean, max, min), walked row by row
schema:
- typed/lookup: { cols: [{ name: string(<=14), type: "number"|"category"|"bool"|"text"|"series" }]{1..5}, rows: [[any]{1..5}]{1..6} }
- calc: { cols: [{ name: string(<=14), type: "number"|"category"|"bool"|"text"|"series" }]{1..5}, rows: [[any]{1..5}]{1..6}, calc: { col: number(0..4,int), op: "sum"|"mean"|"max"|"min" } }
params:
- row: 0..5 (default 0)
- col: 0..4 (default 1)
example: {"form":"table","variant":"calc","data":{"cols":[{"name":"fruit","type":"category"},{"name":"kcal","type":"number"},{"name":"ripe","type":"bool"}],"rows":[["apple",52,true],["banana",89,true],["cherry",50,false],["apple",61,true]],"calc":{"col":1,"op":"mean"}},"params":{}}
