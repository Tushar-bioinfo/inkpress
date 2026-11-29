# pattern: one-driver
use: turn one number on a dial and watch the figure and its readout answer in the same frame
ops: relate, transform, compare
comps: timed, static | dur: 8s
needs: driver
- driver: {"param": "<name>", "from": <num>, "to": <num>} within form param bounds
spec:
{"id":"fig-id","pattern":"one-driver","form":"<form>","data":{},"driver":{"param":"<p>","from":0,"to":1}}
