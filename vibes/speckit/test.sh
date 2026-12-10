#!/usr/bin/env bash
# Type-check, unit tests, then e2e against the real page in headless Chrome (contracts/cli.md).
set -u
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"
export NODE_OPTIONS="--disable-warning=ExperimentalWarning"
PORT=3141
FAIL=0

echo "== 1. tsc --noEmit"
node_modules/.bin/tsc --noEmit || exit 1

echo "== 2. unit"
node --test "tests/unit/*.test.ts" || FAIL=1

echo "== 3. server on :$PORT"
if [ -n "$(ss -ltnH "sport = :$PORT" 2>/dev/null)" ]; then
  echo "port $PORT is in use; not starting" >&2
  exit 1
fi
mkdir -p .tmp/shots
FOLDER=".tmp/diagrams-$$"
rm -rf "$FOLDER"; mkdir -p "$FOLDER"
export TMPDIR="$DIR/.tmp"
PORT=$PORT NO_BROWSER=1 DIAGRAMMER_OPENER="$DIR/tests/e2e/stub-opener.sh" \
  node "$DIR/server.ts" "$FOLDER" > .tmp/server.log 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null' EXIT
for _ in $(seq 1 100); do
  curl -s "http://127.0.0.1:$PORT/api/info" 2>/dev/null | grep -q '"app":"diagrammer"' && break
  sleep 0.1
done

echo "== 4. e2e"
DIAGRAMMER_URL="http://127.0.0.1:$PORT" DIAGRAMMER_FOLDER="$DIR/$FOLDER" \
  node --test --test-concurrency=1 --test-timeout=120000 "tests/e2e/*.test.ts" || FAIL=1

echo "== 5. stop server"
kill $SERVER_PID 2>/dev/null
trap - EXIT
[ $FAIL -eq 0 ] && echo "ALL PASS" || echo "FAILED"
exit $FAIL
