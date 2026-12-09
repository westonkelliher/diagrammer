#!/usr/bin/env bash
# created: 2026-12-09, last_edited: 2026-12-09, author: claude
# note: not reviewed by weston. (Re)starts diagrammer v2: builds the page's bundle, stops the v2 server that runs
# (found by its pidfile and by who listens on the port; never by a name pattern), starts server.ts, waits until it
# answers, and opens it in a chrome app window.
#   start.sh          PORT (3122)   DIAGRAMS_DIR (<repo>/diagrams)   NO_BROWSER=1 opens nothing
#   start.sh --stop   only stops the v2 server on PORT
# It never touches port 3121 (the prototype, v1) and never stops a process that is not a diagrammer v2 server.
# Unsaved work is the server's: a restart drops it (the recovery file comes with increment +1). Save first.
set -euo pipefail
HERE="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
REPO="$(dirname "$(dirname "$HERE")")"
export PORT="${PORT:-3122}"
export DIAGRAMS_DIR="${DIAGRAMS_DIR:-$REPO/diagrams}"
mkdir -p "$HERE/logs"
PIDFILE="$HERE/logs/server-$PORT.pid"
LOG="$HERE/logs/server-$PORT.log"
URL="http://127.0.0.1:$PORT"
red() { echo -e "\e[31m$*\e[0m" >&2; }

case "$PORT" in ''|*[!0-9]*) red "PORT must be a number: $PORT"; exit 2 ;; esac
[ "$PORT" != 3121 ] || { red "port 3121 is the prototype's (v1): start.sh of v2 does not touch it"; exit 2; }

case "${1:-}" in
    '') ;;
    --stop) ;;
    *) echo -e "usage: \e[32mstart.sh\e[0m [--stop]   env: PORT (3122), DIAGRAMS_DIR (<repo>/diagrams), NO_BROWSER=1"; exit 2 ;;
esac

# -- the bundle first: a build that fails stops here, with the old server still up -- #
[ "${1:-}" = "--stop" ] || bash "$HERE/web/build.sh"

# -- stop the v2 server that runs -- #
# whether <pid> is a diagrammer v2 server: its command line names this server.ts, or it is the one that answers
# /health on the port as diagrammer-v2 (a v2 started from another checkout)
is_v2() {
    local pid=$1
    [ -r "/proc/$pid/cmdline" ] || return 1
    if tr '\0' ' ' < "/proc/$pid/cmdline" | grep -qF -- "$HERE/server.ts"; then return 0; fi
    local health
    health=$(curl -s --max-time 2 "$URL/health" 2>/dev/null) || return 1
    case "$health" in *'"app":"diagrammer-v2"'*'"pid":'"$pid"','*) return 0 ;; esac
    return 1
}
stop_pid() {
    local pid=$1
    kill "$pid" 2>/dev/null || true
    for _ in $(seq 1 50); do kill -0 "$pid" 2>/dev/null || return 0; sleep 0.1; done
    kill -9 "$pid" 2>/dev/null || true
}
listener() { ss -Hltnp "sport = :$PORT" 2>/dev/null | grep -o 'pid=[0-9]*' | head -n 1 | cut -d= -f2 || true; }

if [ -f "$PIDFILE" ]; then
    old=$(cat "$PIDFILE" 2>/dev/null || true)
    case "$old" in ''|*[!0-9]*) ;; *) if is_v2 "$old"; then stop_pid "$old"; fi ;; esac
    rm -f "$PIDFILE"
fi
held=$(listener)
if [ -n "$held" ]; then
    if is_v2 "$held"; then
        stop_pid "$held"
    else
        red "port $PORT is held by pid $held, which is not a diagrammer v2 server: left alone. Free the port, or set PORT"
        exit 1
    fi
fi
for _ in $(seq 1 50); do [ -z "$(listener)" ] && break; sleep 0.1; done
if [ -n "$(listener)" ] || ss -Hltn "sport = :$PORT" 2>/dev/null | grep -q .; then
    red "port $PORT is still in use (by a process this user cannot see, or one that does not stop): nothing started"
    exit 1
fi

if [ "${1:-}" = "--stop" ]; then
    echo "diagrammer v2 on port $PORT is stopped"
    exit 0
fi

# -- the server, and the window once it answers -- #
nohup node "$HERE/server.ts" > "$LOG" 2>&1 &
pid=$!
echo "$pid" > "$PIDFILE"
up=""
for _ in $(seq 1 100); do
    case "$(curl -s --max-time 2 "$URL/health" 2>/dev/null || true)" in *'"pid":'"$pid"','*) up=1; break ;; esac
    kill -0 "$pid" 2>/dev/null || break
    sleep 0.1
done
if [ -z "$up" ]; then
    red "the server did not come up (log: $LOG)"
    tail -n 5 "$LOG" >&2 || true
    rm -f "$PIDFILE"
    exit 1
fi
echo -e "\e[32mdiagrammer v2\e[0m on http://localhost:$PORT  (diagrams: $DIAGRAMS_DIR, log: $LOG)"

[ -n "${NO_BROWSER:-}" ] || (google-chrome --app="http://localhost:$PORT" >/dev/null 2>&1 &)
