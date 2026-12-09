# pattern: worked-calc
use: work a number out step by step (terms, sum, optional bias); set "motion":"teach" for teach pace (duration follows steps)
ops: calc, sequence
comps: timed, static | dur: 12s
needs: items
- items: form.compute(...) must return non-empty items array in reveal order
spec:
{"id":"fig-id","pattern":"worked-calc","form":"<form>","data":{}}
