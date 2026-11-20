#!/bin/bash
# usage: run_worker.sh <brief.md> <session-id> <result.json>
K="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -P)"
D=$HOME/.claude/skills/agent-delegate/scripts/delegate.py
python3 "$D" --to agy --model orchestrator --role worker --workspace "$K" --session "$2" --timeout 3600 < "$K/$1" > "$K/$3"
echo "exit $?"
python3 - "$K/$3" <<'PY'
import json,sys
d=json.load(open(sys.argv[1]))
print({k:d.get(k) for k in ['status','cli','model','actual_model','effort','duration_seconds','error_message','session_id']})
print(d.get('response',''))
PY
