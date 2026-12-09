#!/usr/bin/env bash
# created: 2026-12-09, last_edited: 2026-12-09, author: claude
# note: not reviewed by weston. Stands in for the terminal with emacs in the app's tests (DIAGRAMMER_OPENER):
# backend/external.ts runs it with the path of the file a line points at. It opens nothing: it appends the path
# to $STUB_LOG as one JSON line.
[ -n "${STUB_LOG:-}" ] || exit 0
node -e 'require("fs").appendFileSync(process.argv[1], JSON.stringify({ stub: "opener", file: process.argv[2] }) + "\n")' "$STUB_LOG" "$1"
