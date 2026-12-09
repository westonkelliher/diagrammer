#!/usr/bin/env bash
# created: 2026-12-09, last_edited: 2026-12-09, author: claude
# note: not reviewed by weston. Runs a browser script of e2e/ against a diagrammer v2 server of its own: built
# bundle, a free port from 42200 to 42299 (never 3121 or 3122), a scratch diagrams directory, headless chrome.
#   run.sh             e2e.mjs: the checks; then the session log of the run is replayed with ceb
#   run.sh --shots     shots.mjs: screenshots into SHOTS_DIR (default: a new temp dir, printed)
# env: DIAGRAMS_DIR  a scratch directory (default: a new temp dir). It is written to, so the repo's own diagrams/
#                    is refused. A copy of the v1 file backend/fixtures/v1_egstagram.json is put in it as
#                    egstagram.json when it has none; e2e_drawing.json in it is removed first.
# Chrome for a png export and the terminal that opens a line's file are the stubs of e2e/stubs (they start nothing
# and write what they were run with to STUB_LOG); REAL_CHROME=1 lets a png export run the real headless chrome.
# Always stops the server it started.
set -u -o pipefail
here=$(cd "$(dirname "$(readlink -f "$0")")" && pwd)
app=$(dirname "$here")
vibes=$(dirname "$app")
repo=$(dirname "$vibes")
work=$(mktemp -d "${TMPDIR:-/tmp}/dg-e2e.XXXXXX")
dir=$(readlink -m "${DIAGRAMS_DIR:-$work/diagrams}")
[ "$dir" != "$(readlink -m "$repo/diagrams")" ] || { echo "run.sh: DIAGRAMS_DIR is the repo's diagrams/ (real data): refused" >&2; exit 2; }
mkdir -p "$dir" "$work/logs"
[ -f "$dir/egstagram.json" ] || cp "$vibes/backend/fixtures/v1_egstagram.json" "$dir/egstagram.json"
rm -f "$dir/e2e_drawing.json"
touch -d "2 hours ago" "$dir/egstagram.json"   # the open dialog lists newest first: the file the test saves comes first

script=$here/e2e.mjs
shots=""
if [ "${1:-}" = "--shots" ]; then
    script=$here/shots.mjs
    shots=${SHOTS_DIR:-$work/shots}
    mkdir -p "$shots"
fi

bash "$app/web/build.sh" || { echo "run.sh: the build failed" >&2; exit 2; }

port=""
for p in $(seq 42200 42299); do
    [ -z "$(ss -Hltn "sport = :$p" 2>/dev/null)" ] && { port=$p; break; }
done
[ -n "$port" ] || { echo "run.sh: no free port from 42200 to 42299" >&2; exit 2; }

export STUB_LOG=$work/stubs.log
export DIAGRAMMER_OPENER=$here/stubs/opener_stub.sh
[ -n "${REAL_CHROME:-}" ] || export DIAGRAMMER_CHROME=$here/stubs/chrome_stub.mjs
PORT=$port DIAGRAMS_DIR=$dir LOG_DIR=$work/logs node "$app/server.ts" > "$work/server.log" 2>&1 &
server=$!
cleanup() {
    kill "$server" 2>/dev/null
    wait "$server" 2>/dev/null
    [ -n "$shots" ] && [ "$shots" = "$work/shots" ] || rm -rf "$work"
}
trap cleanup EXIT
up=""
for _ in $(seq 1 100); do
    curl -sf --max-time 2 "http://127.0.0.1:$port/health" > /dev/null 2>&1 && { up=1; break; }
    sleep 0.1
done
[ -n "$up" ] || { echo "run.sh: the server did not come up:" >&2; cat "$work/server.log" >&2; exit 2; }

node "$script" "http://127.0.0.1:$port" "$dir" "$shots"
code=$?
if [ "$code" -ne 0 ]; then
    echo "--- server.log"; tail -n 15 "$work/server.log"
fi

if [ -z "$shots" ]; then
    # every call of the run is in its session log: it replays on the backend's source, from the starting state
    log=$(ls "$work"/logs/*.ces | head -n 1)
    if (cd "$vibes/backend" && ceb --test . --script "$log" > "$work/replay.out" 2>&1); then
        echo "PASS the session log replays under ceb ($(grep -c '^Gui\.' "$log") calls)"
    else
        echo "FAIL the session log replays under ceb"; grep -v '^ok' "$work/replay.out" | head -n 5
        code=1
    fi
else
    echo "screenshots in $shots"
fi
exit $code
