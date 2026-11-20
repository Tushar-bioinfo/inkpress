# form: plot
use: points, lines or bars on felt axes, the numbers taken from the data
not: more than 3 lines, more than 8 bars, or when the table itself is the point
ops: relate, compare, distribute, sequence | inputs: points, series, groups
variants:
- scatter: two measures per thing: is there a trend (r)
- line: up to 3 values changing along x; names sit at the line ends
- bar: up to 8 named amounts; length is the quantity
- projections: points dropped onto a candidate axis: how much spread it keeps
schema:
- scatter: { points: [[number]{2..2}]{3..200}, xl?: string(<=18), yl?: string(<=18), groups?: [0|1]{len=points} }
- line: { series: [{ name: string(<=18), y: [number]{2..200} }]{1..3}, x?: [number]{2..200}, xl?: string(<=18), yl?: string(<=18) }
- bar: { bars: [{ name: string(<=18), value: number(0..) }]{1..8} }
- projections: { points: [[number]{2..2}]{3..60} }
params:
- angle: -90..90 (default 0, unit °)
example: {"form":"plot","variant":"projections","data":{"points":[[-2.1,-1.6],[-1.4,-1.5],[-1.1,-0.4],[-0.5,-0.8],[-0.2,0.3],[0.3,0.1],[0.6,1],[1.1,0.6],[1.5,1.6],[2,1.4]]},"params":{"angle":45}}
