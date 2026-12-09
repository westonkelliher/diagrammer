#!/usr/bin/env bash
# start.sh — (re)start the diagrammer server and open it in a chrome app window.
#   PORT (3121), DIAGRAMS_DIR (<repo>/diagrams), NO_BROWSER=1 to open nothing.
set -e
HERE="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
export PORT="${PORT:-3121}"
export DIAGRAMS_DIR="${DIAGRAMS_DIR:-$(dirname "$(dirname "$HERE")")/diagrams}"
LOG="${TMPDIR:-/tmp}/diagrammer-$PORT.log"

# stop any running instance (by script path and by port)
pkill -f "node $HERE/server.mjs" 2>/dev/null || true
fuser -k "$PORT"/tcp >/dev/null 2>&1 || true
for _ in $(seq 1 50); do fuser "$PORT"/tcp >/dev/null 2>&1 || break; sleep 0.1; done

nohup node "$HERE/server.mjs" >"$LOG" 2>&1 &
for _ in $(seq 1 50); do curl -sf "http://localhost:$PORT/api/health" >/dev/null && break; sleep 0.1; done
curl -sf "http://localhost:$PORT/api/health" >/dev/null || { echo -e "\e[31mserver did not come up\e[0m (log: $LOG)"; tail -5 "$LOG"; exit 1; }
echo -e "\e[32mdiagrammer\e[0m on http://localhost:$PORT  (diagrams: $DIAGRAMS_DIR, log: $LOG)"

[ -n "${NO_BROWSER:-}" ] || (google-chrome --app="http://localhost:$PORT" >/dev/null 2>&1 &)
