#!/usr/bin/env bash
# created: 2026-12-09, last_edited: 2026-12-10, author: claude
# note: not reviewed by weston. Checks the launcher (app/diagrammer): a folder gets a server of its own, the same
# folder again (by a path or by `.`) gets a fresh server on the same port (10-Dec, weston: the old one is killed),
# another folder gets another port and leaves the first alone, a file opens on its folder's server with
# ?open=<name> (a fresh one too), and what it cannot open is refused. Ports from 42500, scratch
# folders, no browser.
set -u
here=$(cd "$(dirname "$(readlink -f "$0")")" && pwd)
work=$(mktemp -d "${TMPDIR:-/tmp}/dg-launch-test.XXXXXX")
export NO_BROWSER=1 PORT_FROM=42500 LOG_DIR=$work/session-logs
n=0; failed=0
check() { n=$((n + 1)); if [ "$2" = "$3" ]; then echo "PASS $1"; else failed=$((failed + 1)); echo "FAIL $1"; echo "  expected $2"; echo "  got      $3"; fi; }
listener() { ss -Hltnp "sport = :$1" 2>/dev/null | grep -o 'pid=[0-9]*' | head -n 1 | cut -d= -f2; }
port_of() { tail -n 1 "$1" | sed -E 's|^http://localhost:([0-9]+)/.*|\1|'; }
ports=""
cleanup() {
    for p in $ports; do
        PORT=$p "$here/start.sh" --stop > /dev/null 2>&1
        rm -f "$here/logs/server-$p.pid" "$here/logs/server-$p.log"
    done
    rm -rf "$work"
}
trap cleanup EXIT
mkdir -p "$work/one" "$work/two"
echo '{}' > "$work/one/my diagram.json"
echo 'x' > "$work/one/notes.txt"
echo '{}' > "$work/one/a+b.json"

"$here/diagrammer" "$work/one" > "$work/out1" 2>&1
check "a folder: exit 0" 0 $?
p1=$(port_of "$work/out1"); ports="$ports $p1"
check "a folder: the url of its server, no ?open" "http://localhost:$p1/" "$(tail -n 1 "$work/out1")"
check "a folder: the server serves it" "yes" "$(curl -s "http://127.0.0.1:$p1/health" | grep -qF "\"diagrams_dir\":\"$work/one\"" && echo yes || echo no)"
pid1=$(listener "$p1")

(cd "$work/one" && "$here/diagrammer" . > "$work/out2" 2>&1)
check "the same folder as \`.\`: exit 0, the same port" "0 $p1" "$? $(port_of "$work/out2")"
pid1b=$(listener "$p1")
check "the same folder: its server is a fresh one (the old one is stopped)" "yes" "$([ -n "$pid1b" ] && [ "$pid1b" != "$pid1" ] && ! kill -0 "$pid1" 2>/dev/null && echo yes || echo no)"
check "the same folder: the fresh server serves it" "yes" "$(curl -s "http://127.0.0.1:$p1/health" | grep -qF "\"diagrams_dir\":\"$work/one\"" && echo yes || echo no)"

"$here/diagrammer" "$work/two" > "$work/out3" 2>&1
check "another folder: exit 0" 0 $?
p2=$(port_of "$work/out3"); ports="$ports $p2"
check "another folder: another port" "yes" "$([ -n "$p2" ] && [ "$p2" != "$p1" ] && echo yes || echo no)"
check "another folder: the first folder's server is left alone" "$pid1b" "$(listener "$p1")"

"$here/diagrammer" "$work/one/my diagram.json" > "$work/out4" 2>&1
check "a file: exit 0, its folder's server, ?open=<name>" "0 http://localhost:$p1/?open=my%20diagram" "$? $(tail -n 1 "$work/out4")"
pid1c=$(listener "$p1")
check "a file: its folder's server is a fresh one" "yes" "$([ -n "$pid1c" ] && [ "$pid1c" != "$pid1b" ] && echo yes || echo no)"
check "a file: the other folder's server is left alone" "yes" "$([ -n "$(listener "$p2")" ] && echo yes || echo no)"

"$here/diagrammer" "$work/nope" > /dev/null 2>&1
check "no such path: exit 2" 2 $?
"$here/diagrammer" "$work/one/notes.txt" > /dev/null 2>&1
check "a file that is not .json: exit 2" 2 $?
"$here/diagrammer" "$work/one/a+b.json" > /dev/null 2>&1
check "a name the server does not take: exit 2" 2 $?
"$here/diagrammer" a b > /dev/null 2>&1
check "two arguments: exit 2" 2 $?

echo
echo "$((n - failed))/$n passed"
[ "$failed" -eq 0 ]
