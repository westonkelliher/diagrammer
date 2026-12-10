#!/usr/bin/env bash
# Test opener: obeys the opener contract without opening any window.
# Exit 0 = "the file is open"; a path containing "fail" stands for an editor that did not start.
case "$1" in
  *fail*) exit 3 ;;
esac
mkdir -p "${TMPDIR:-.tmp}"
echo "$1" >> "${TMPDIR:-.tmp}/opened.log"
exit 0
