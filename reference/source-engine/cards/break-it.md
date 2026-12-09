# pattern: break-it
use: push one number on a dial until the method fails, and mark the frame where it breaks
ops: relate, transform
comps: timed, static | dur: 9s
needs: driver
- driver: {"param": "<name>", "from": <num>, "to": <num>} within form param bounds
spec:
{"id":"fig-id","pattern":"break-it","form":"<form>","data":{},"driver":{"param":"<p>","from":0,"to":1}}
