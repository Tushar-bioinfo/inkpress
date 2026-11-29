# form: whole
use: 2-6 parts of one whole: how big each share is (whole percents that add to 100)
not: parts that do not add up to a whole, more than 6 parts, or values over time (use plot line)
ops: part-whole, compare | inputs: parts
variants:
- bar: one long stacked bar, each part named above or below its segment
- grid: 100 dots coloured by part: shares as counts out of 100
schema:
- data: { parts: [{ name: string(<=12), value: number(0..) }]{2..6}, focus?: string(<=12) }
params:
- (none)
example: {"form":"whole","variant":"bar","data":{"parts":[{"name":"water","value":62},{"name":"protein","value":16},{"name":"fat","value":16},{"name":"minerals","value":6}]},"params":{}}
