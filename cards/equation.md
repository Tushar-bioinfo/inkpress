# form: equation
use: a short formula (2-4 terms) set large: each value under its symbol, the result computed
not: a long derivation, more than 4 terms, or when the picture of the quantity matters more than the formula
ops: calc, part-whole | inputs: expr
variants:
- terms: product, sum, ratio or power of 2-4 named terms; one term lit at a time
schema:
- data: { terms: [{ sym: string(<=24), value: number, name?: string(<=12) }]{2..4}, op: "product"|"sum"|"ratio"|"power", result?: { sym: string(<=24) } }
params:
- (none)
example: {"form":"equation","variant":"terms","data":{"terms":[{"sym":"I","value":0.5,"name":"current"},{"sym":"R","value":220,"name":"resistance"}],"op":"product","result":{"sym":"V"}},"params":{}}
