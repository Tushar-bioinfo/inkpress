# form: vectors
use: up to 4 arrows from the origin: add them, project one on another, or let a 2 x 2 matrix move the plane
not: more than 4 vectors, more than 2 dimensions, or values with no direction
ops: transform, relate, compare | inputs: vectors, matrix
variants:
- plane: just the arrows, named at the tip
- add: the first two tip to tail; their sum lands in c3
- project: the first dropped onto the second; how much of it points the same way (cos)
- transform: a 2 x 2 matrix bends the grid and the arrows; det = how much area it keeps
schema:
- plane: { vectors: [{ name: string(<=8), v: [number(-100..100)]{2..2} }]{1..4} }
- add/project: { vectors: [{ name: string(<=8), v: [number(-100..100)]{2..2} }]{2..4} }
- transform: { vectors: [{ name: string(<=8), v: [number(-100..100)]{2..2} }]{1..4}, m: [[number(-10..10)]{2..2}]{2..2} }
params:
- k: 0..1 (default 1)
example: {"form":"vectors","variant":"add","data":{"vectors":[{"name":"a","v":[3,1]},{"name":"b","v":[1,2]}]},"params":{}}
