# form: dist
use: how values spread on a number line, where they balance, or how much of a bell lies past a cut
not: two measures per thing (use plot scatter) or more than two groups
ops: distribute, compare | inputs: groups, points
variants:
- dots: up to 60 values (and an optional second group b) as stacked dots; the mean is the balance point
- hist: the same values binned into shaded bars (param bins 4-12)
- curve: the normal curve (params mean, sd): how much lies right of cut
schema:
- dots/hist: { values: [number]{2..60}, b?: [number]{2..60} }
- curve: {  }
params:
- bins: 4..12 (default 8)
- mean: -1000..1000 (default 0)
- sd: 0.2..1000 (default 1)
- cut: -1000..1000 (default 1)
example: {"form":"dist","variant":"dots","data":{"values":[3.1,4.2,4.4,5,5.1,5.3,5.9,6,6.2,6.8,7.4],"b":[5.2,6.1,6.6,7,7.1,7.5,7.9,8.3,8.4,9.6]},"params":{}}
