# form: scale
use: up to 6 named values on one number line (log10 if they span powers of ten), a pointer reads one off
not: two measures per thing (use plot scatter), or many values (use dist)
ops: compare, lookup, distribute | inputs: points, groups
variants:
- line: a thick number line with named pins, thresholds that split it into zones, a c4 pointer at param value (with log:true, value is the power of ten)
schema:
- data: { min: number, max: number, marks: [{ name: string(<=12), value: number }]{1..6}, thresholds?: [{ name: string(<=12), value: number }]{1..3}, log?: bool, sym?: string(<=32) }
params:
- value: -1000..1000 (default 0)
example: {"form":"scale","variant":"line","data":{"min":32,"max":43,"marks":[{"name":"cold","value":34},{"name":"normal","value":37},{"name":"flu","value":39.5}],"thresholds":[{"name":"fever","value":38},{"name":"danger","value":41}],"sym":"T"},"params":{"value":37}}
