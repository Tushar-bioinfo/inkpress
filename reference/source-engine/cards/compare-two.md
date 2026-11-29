# pattern: compare-two
use: one form in two states side by side; the centre says how many times more
ops: compare
comps: timed, static | dur: 10s
needs: b
- b: second state {"params": {...}} or {"data": {...}} (missing keys inherit from A)
spec:
{"id":"fig-id","pattern":"compare-two","form":"<form>","data":{},"b":{"params":{}}}
