# form: equation
use: a short formula set large: product/sum (2-4 terms), power (2 terms), or ratio as stacked fraction (terms or num/den)
not: a long derivation, more than 4 terms in a row, or when the picture of the quantity matters more than the formula
ops: calc, part-whole | inputs: expr
variants:
- terms: product/sum (2-4 terms), power (2 terms), or ratio (stacked fraction via 2 terms or compound num/den)
schema:
- data: { op: "product"|"sum"|"ratio"|"power", terms?: [{ sym: string(<=24), value: number, name?: string(<=14) }]{2..4}, num?: term | [terms]{1..3} | { terms, op?: "product"|"sum" }, den?: term | [terms]{1..3} | { terms, op?: "product"|"sum" }, result?: { sym: string(<=24) } }
params:
- (none)
example: {"form":"equation","variant":"terms","data":{"terms":[{"sym":"I","value":0.5,"name":"current"},{"sym":"R","value":220,"name":"resistance"}],"op":"product","result":{"sym":"V"}},"params":{}}
