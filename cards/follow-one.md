# pattern: follow-one
use: walk the figure one stop at a time while a token travels; the readout follows the stop
ops: sequence, transform, lookup
comps: timed, static | dur: 10s
needs: items
- items: form.compute(...) must return non-empty items array in reveal order
spec:
{"id":"fig-id","pattern":"follow-one","form":"<form>","data":{}}
