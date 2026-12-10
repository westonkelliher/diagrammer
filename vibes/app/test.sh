#!/usr/bin/env bash
# created: 2026-12-09, last_edited: 2026-12-09, author: claude
# note: not reviewed by weston. Every test of the app layer, each on a server and a scratch directory of its own
# (never port 3121 or 3122, never the repo's diagrams/, never a visible window):
#   the types of the page (tsc), the server's routes (test_server.mjs), start.sh (test_start.sh), the launcher (test_diagrammer.sh),
#   the page end to end in headless chrome (e2e/run.sh).   The backend's own: cd ../backend && ceb --test .
set -u
here=$(cd "$(dirname "$(readlink -f "$0")")" && pwd)
cd "$here"
bash web/build.sh || { echo "test.sh: the build failed" >&2; exit 1; }
failed=""
run() {
    echo "==== $1"
    shift
    "$@" || failed=1
}
run "types (tsc)" node_modules/.bin/tsc --noEmit -p web
run "server routes" node test_server.mjs
run "start.sh" bash test_start.sh
run "launcher (diagrammer)" bash test_diagrammer.sh
run "end to end" bash e2e/run.sh
echo
if [ -z "$failed" ]; then echo -e "\e[32mall passed\e[0m"; else echo -e "\e[31ma test failed\e[0m"; exit 1; fi
