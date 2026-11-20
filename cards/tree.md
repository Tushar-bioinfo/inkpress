# form: tree
use: a hierarchy grown from its root: branch probabilities multiplied along a path, or a dendrogram cut into clusters
not: more than 4 levels or 12 leaves, or a plain sequence with no branching (use flow)
ops: hierarchy, sequence | inputs: tree
variants:
- topdown: root at top; with p on the branches each leaf gets the product along its path
- dendrogram: leaves joined at their merge heights; the cut line sets the clusters
schema:
- topdown: { root: { name: string(<=14), p?: number(0..1), children?: [{ name: string(<=14), p?: number(0..1), children?: [{ name: string(<=14), p?: number(0..1), children?: [{ name: string(<=14), p?: number(0..1), children?: any }]{1..12} }]{1..12} }]{1..12} }, path?: [string(<=14)]{2..4} }
- dendrogram: { leaves: [string(<=14)]{2..12}, merges: [[number(0..)]{3..3}]{1..11} }
params:
- cut: 0..1000 (default 1)
example: {"form":"tree","variant":"topdown","data":{"root":{"name":"people","children":[{"name":"ill","p":0.1,"children":[{"name":"hit","p":0.9},{"name":"miss","p":0.1}]},{"name":"well","p":0.9,"children":[{"name":"alarm","p":0.2},{"name":"clear","p":0.8}]}]},"path":["people","ill","hit"]},"params":{}}
