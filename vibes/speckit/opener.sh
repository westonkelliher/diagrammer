#!/usr/bin/env bash
# Opens one file in emacs, in a new terminal window (opener contract, contracts/cli.md).
# Called as: opener.sh <absolute file path>. Exits 0 only once that emacs process exists (waits up to 3 s).
set -u
FILE="${1:?usage: opener.sh <absolute file path>}"
[ -f "$FILE" ] || exit 2
QUOTED="$(printf '%q' "$FILE")"
# emacs processes (by process name, so the terminal and tmux command lines do not count) that have this file
running() { pgrep -a '^emacs' | grep -F -- " -nw $FILE" | cut -d' ' -f1 | sort; }
BEFORE="$(running)"
gnome-terminal -- bash -c "tmux new-session 'emacs -nw $QUOTED'" > /dev/null 2>&1 || exit 3
for _ in $(seq 1 30); do
  NOW="$(running)"
  # a new emacs on this file, beyond any that were already open
  if [ -n "$(comm -13 <(echo "$BEFORE") <(echo "$NOW"))" ]; then exit 0; fi
  sleep 0.1
done
exit 4
