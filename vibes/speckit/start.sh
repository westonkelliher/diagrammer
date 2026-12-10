#!/usr/bin/env bash
# Start Diagrammer on a folder of diagrams or on one diagram file (contracts/cli.md).
set -u
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${PORT:-3140}"

if [ $# -lt 1 ]; then
  printf '\033[1;33musage:\033[0m \033[1mstart.sh\033[0m \033[36m<folder | file.json>\033[0m   ("-" = default: ./diagrams/)\n'
  exit 1
fi

if [ "$1" = "-" ]; then
  mkdir -p "$DIR/diagrams"
  TARGET="$DIR/diagrams"
else
  TARGET="$(realpath -m "$1")"
fi

OPEN=""
case "$TARGET" in
  *.json) OPEN="/?open=$(basename "$TARGET" .json)" ;;
esac

mkdir -p "$DIR/.run"
PIDFILE="$DIR/.run/$PORT.pid"

# 1. Kill the earlier instance: only the pid in our pid file, only if it is this project's server.ts.
if [ -f "$PIDFILE" ]; then
  OLD="$(cat "$PIDFILE")"
  if [ -n "$OLD" ] && [ -r "/proc/$OLD/cmdline" ] && tr '\0' ' ' < "/proc/$OLD/cmdline" | grep -qF "$DIR/server.ts"; then
    kill "$OLD" 2>/dev/null
    for _ in $(seq 1 20); do kill -0 "$OLD" 2>/dev/null || break; sleep 0.1; done
  fi
  rm -f "$PIDFILE"
fi
HOLDER="$(ss -ltnpH "sport = :$PORT" 2>/dev/null)"
if [ -n "$HOLDER" ]; then
  echo "port $PORT is in use by something else:" >&2
  echo "$HOLDER" >&2
  exit 1
fi

# 2. Start the server in the background.
DIAGRAMMER_OPENER="${DIAGRAMMER_OPENER:-$DIR/opener.sh}" PORT="$PORT" \
  nohup node --disable-warning=ExperimentalWarning "$DIR/server.ts" "$TARGET" > "$DIR/.run/$PORT.log" 2>&1 &
echo $! > "$PIDFILE"

# 3. Wait until it answers as diagrammer.
OK=""
for _ in $(seq 1 100); do
  if curl -s "http://127.0.0.1:$PORT/api/info" 2>/dev/null | grep -q '"app":"diagrammer"'; then OK=1; break; fi
  sleep 0.1
done
if [ -z "$OK" ]; then
  echo "server did not start; see $DIR/.run/$PORT.log" >&2
  exit 1
fi
echo "diagrammer: http://localhost:$PORT$OPEN  (pid $(cat "$PIDFILE"))"

# 4. The app window.
if [ "${NO_BROWSER:-}" != "1" ]; then
  google-chrome --app="http://localhost:$PORT$OPEN" > /dev/null 2>&1 &
  disown
fi
