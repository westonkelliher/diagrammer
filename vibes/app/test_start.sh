#!/usr/bin/env bash
# created: 2026-12-09, last_edited: 2026-12-09, author: claude
# note: not reviewed by weston. Checks start.sh: it starts a server, a second start replaces the first (never two),
# it leaves alone a process that is not a v2 server (a stale pidfile's pid, a stranger on the port), it refuses
# port 3121, and --stop stops. Uses free ports from 42400, a scratch diagrams directory, and no browser.
set -u
here=$(cd "$(dirname "$(readlink -f "$0")")" && pwd)
work=$(mktemp -d "${TMPDIR:-/tmp}/dg-start-test.XXXXXX")
export NO_BROWSER=1 DIAGRAMS_DIR=$work/diagrams LOG_DIR=$work/session-logs
n=0; failed=0
check() { n=$((n + 1)); if [ "$2" = "$3" ]; then echo "PASS $1"; else failed=$((failed + 1)); echo "FAIL $1"; echo "  expected $2"; echo "  got      $3"; fi; }
free_port() { for p in $(seq "$1" $(($1 + 49))); do [ -z "$(ss -Hltn "sport = :$p" 2>/dev/null)" ] && { echo "$p"; return; }; done; }
listener() { ss -Hltnp "sport = :$1" 2>/dev/null | grep -o 'pid=[0-9]*' | head -n 1 | cut -d= -f2; }
alive() { kill -0 "$1" 2>/dev/null && echo yes || echo no; }

port=$(free_port 42400)
other=$(free_port 42450)
stranger=""; sleeper=""
cleanup() {
    PORT=$port "$here/start.sh" --stop > /dev/null 2>&1
    [ -z "$stranger" ] || kill "$stranger" 2>/dev/null
    [ -z "$sleeper" ] || kill "$sleeper" 2>/dev/null
    rm -f "$here/logs/server-$port.pid" "$here/logs/server-$port.log" "$here/logs/server-$other.pid" "$here/logs/server-$other.log"
    rm -rf "$work"
}
trap cleanup EXIT

# port 3121 is the prototype's
v1_before=$(listener 3121)
PORT=3121 "$here/start.sh" > /dev/null 2>&1
check "PORT=3121 is refused" 2 $?
check "whoever listens on 3121 is as before" "$v1_before" "$(listener 3121)"

# a start, then another: the second replaces the first
PORT=$port "$here/start.sh" > "$work/out1" 2>&1
check "start: exit 0" 0 $?
first=$(listener "$port")
check "start: the server answers as diagrammer-v2 with the listener's pid" "yes" "$(curl -s "http://127.0.0.1:$port/health" | grep -q "\"app\":\"diagrammer-v2\",\"pid\":$first," && echo yes || echo no)"
check "start: the pidfile names it" "$first" "$(cat "$here/logs/server-$port.pid")"
check "start: it serves the scratch directory" "yes" "$(curl -s "http://127.0.0.1:$port/health" | grep -qF "\"diagrams_dir\":\"$work/diagrams\"" && echo yes || echo no)"
PORT=$port "$here/start.sh" > "$work/out2" 2>&1
check "start again: exit 0" 0 $?
second=$(listener "$port")
check "start again: the first server is gone" "no" "$(alive "$first")"
check "start again: another one listens" "yes" "$([ -n "$second" ] && [ "$second" != "$first" ] && echo yes || echo no)"
check "start again: one listener on the port" 1 "$(ss -Hltn "sport = :$port" | wc -l)"

# a pidfile that names a process which is not a v2 server: that process is left alone
sleep 300 &
sleeper=$!
echo "$sleeper" > "$here/logs/server-$port.pid"
PORT=$port "$here/start.sh" > "$work/out3" 2>&1
check "a stale pidfile: exit 0" 0 $?
check "a stale pidfile: the process it named still runs" "yes" "$(alive "$sleeper")"
third=$(listener "$port")
check "a stale pidfile: the server found by the port was replaced" "no yes" "$(alive "$second") $(alive "$third")"

# a stranger on the port: nothing is stopped, nothing is started
python3 -m http.server "$other" --bind 127.0.0.1 > /dev/null 2>&1 &
stranger=$!
for _ in $(seq 1 50); do [ -n "$(listener "$other")" ] && break; sleep 0.1; done
PORT=$other "$here/start.sh" > "$work/out4" 2>&1
check "a stranger on the port: exit 1" 1 $?
check "a stranger on the port: it still runs and still has the port" "yes $stranger" "$(alive "$stranger") $(listener "$other")"

# a bad argument
"$here/start.sh" nonsense > /dev/null 2>&1
check "an argument it does not know: usage, exit 2" 2 $?

# --stop
PORT=$port "$here/start.sh" --stop > /dev/null 2>&1
check "--stop: exit 0" 0 $?
check "--stop: the server is gone and the port is free" "no 0" "$(alive "$third") $(ss -Hltn "sport = :$port" | wc -l)"
check "whoever listens on 3121 is still as before" "$v1_before" "$(listener 3121)"

echo
echo "$((n - failed))/$n passed"
[ "$failed" -eq 0 ]
