#!/usr/bin/env bash
# created: 2026-12-09, last_edited: 2026-12-09, author: claude
# note: not reviewed by weston. Checks dg (dg.ts) on real ce instances of a build with only Llm callable: load,
# describe, save, export, and what each refuses. Everything is under one mktemp directory: the build, CE_HOME, the
# copies of loaded files (DIAGRAMMER_LOADED) and every diagram; nothing in <repo>/diagrams, ~/.ce or ~/.local.
# The chrome that rasters a png is the app's stub (app/e2e/stubs/chrome_stub.mjs); REAL_CHROME=1 adds one png by
# the real headless chrome (no window).
set -u
here=$(cd "$(dirname "$(readlink -f "$0")")" && pwd)
dg=$here/dg
work=$(mktemp -d "${TMPDIR:-/tmp}/dg-test.XXXXXX")
export CE_HOME=$work/ce DIAGRAMMER_LOADED=$work/loaded STUB_LOG=$work/stub.log
export DIAGRAMMER_CHROME=$here/../app/e2e/stubs/chrome_stub.mjs
n=0; failed=0
check() { n=$((n + 1)); if [ "$2" = "$3" ]; then echo "PASS $1"; else failed=$((failed + 1)); echo "FAIL $1"; echo "  expected $2"; echo "  got      $3"; fi; }
has() { n=$((n + 1)); case "$3" in *"$2"*) echo "PASS $1" ;; *) failed=$((failed + 1)); echo "FAIL $1"; echo "  expected to hold $2"; echo "  got      $3" ;; esac; }
sha() { sha256sum < "$1" | cut -d' ' -f1; }
png_size() { node -e 'const b = require("fs").readFileSync(process.argv[1]); console.log(b.toString("ascii", 1, 4), b.readUInt32BE(16), "x", b.readUInt32BE(20))' "$1"; }
cleanup() {
    for inst in a b c n; do ce --close "$inst" > /dev/null 2>&1; done
    rm -rf "$work"
}
trap cleanup EXIT

ceb --build "$here" --expose Llm --name dg --out "$work/dg.mjs" > /dev/null || { echo "test_dg.sh: the build failed" >&2; exit 1; }
for inst in a b c n; do ce --init "$work/dg.mjs" "$inst" > /dev/null || { echo "test_dg.sh: ce --init failed" >&2; exit 1; }; done
ce --close c > /dev/null
cp "$here/fixtures/two_snapshots.json" "$work/two.json"
first=$(sha "$work/two.json")

# -- usage: exit 2, nothing called -- #
$dg > /dev/null 2>&1; check "no command is usage" 2 $?
$dg frobnicate a > /dev/null 2>&1; check "an unknown command is usage" 2 $?
$dg load a > /dev/null 2>&1; check "load without a file is usage" 2 $?
$dg export a "$work/x.gif" > /dev/null 2>&1; check "a picture that is neither png nor svg is usage" 2 $?
$dg export a "$work/x.svg" --snapshot one > /dev/null 2>&1; check "--snapshot that is no id is usage" 2 $?
$dg describe a --force > /dev/null 2>&1; check "--force on describe is usage" 2 $?
$dg --help > /dev/null 2>&1; check "--help" 0 $?

# -- an instance that is not there, and a closed one: ce's own message, exit 1 -- #
out=$($dg describe nosuch 2>&1); check "no such instance: exit 1" 1 $?
has "no such instance: ce's words" "no instance nosuch" "$out"
out=$($dg describe c 2>&1); check "a closed instance: exit 1" 1 $?
has "a closed instance: ce's words" "closed" "$out"

# -- before there is a diagram -- #
out=$($dg describe a 2>&1); check "describe before a diagram: exit 1" 1 $?
has "describe before a diagram says what to run" "dg load" "$out"
out=$($dg save a 2>&1); check "save before a diagram: exit 1" 1 $?
has "save before a diagram says what to run" "Llm.new_diagram" "$out"
out=$($dg export a "$work/x.svg" 2>&1); check "export before a diagram: exit 1" 1 $?
out=$($dg load a "$work/nowhere.json" 2>&1); check "load of no file: exit 1" 1 $?
has "load of no file says so" "no such file" "$out"
has "load of no file says how to start a new diagram" "Llm.new_diagram" "$out"
cp "$here/fixtures/not_a_diagram.json" "$work/not.json"
out=$($dg load a "$work/not.json" 2>&1); check "load of what is no diagram: exit 1" 1 $?
has "load of what is no diagram names the file, not its copy" "$work/not.json" "$out"
check "nothing was loaded" '"started":false' "$(ce a Llm.status | grep -o '"started":[a-z]*')"

# -- load, describe, change, save: the round trip -- #
out=$($dg load a "$work/two.json" 2>&1); check "load" 0 $?
check "load says what it loaded" "loaded $work/two.json" "$out"
check "the copy is kept under the file's sha256" "$first" "$(sha "$work/loaded/$first.json")"
check "the instance's file is the file, not the copy" "\"path\":\"$work/two.json\"" "$(ce a Llm.status | grep -o '"path":"[^"]*"')"
out=$($dg describe a); check "describe" 0 $?
check "describe prints a line to a line" 'snapshots: 0 "snapshot_0", 1 "after" (current)' "$(echo "$out" | head -n 1)"
check "describe: the snapshot's elements" 4 "$(echo "$out" | wc -l)"
out=$($dg save a 2>&1); check "a save with nothing changed: exit 0" 0 $?
has "a save with nothing changed says so" "nothing to save" "$out"
check "and writes nothing" "$first" "$(sha "$work/two.json")"
ce a Llm.add_box '{"text":"Cache","at":null,"size":null}' > /dev/null
ce a Llm.add_box '{"text":"Db","at":{"x":900,"y":500},"size":{"w":240,"h":120}}' > /dev/null
ce a Llm.connect '{"from":7,"to":9,"label":"reads"}' > /dev/null; check "connect by the ids last_added gave" 0 $?
out=$($dg save a 2>&1); check "save" 0 $?
check "save says what it wrote" "saved $work/two.json" "$out"
second=$(sha "$work/two.json")
check "the instance holds the file's hash, and is not dirty" "\"file_hash\":\"$second\",\"dirty\":false" "$(ce a Llm.status | grep -o '"file_hash":"[^"]*","dirty":[a-z]*')"
check "the first copy is as it was" "$first" "$(sha "$work/loaded/$first.json")"
described=$($dg describe a)
has "the arrow is described by its boxes' titles" 'arrow 10 #000000: box 7 "Cache" -> box 9 "Db" label "reads"' "$described"
$dg load b "$work/two.json" > /dev/null 2>&1; check "the saved file loads in another instance" 0 $?
check "and describes the same" "$described" "$($dg describe b)"

# -- rollback after a save: the log still replays (the load read a copy); the save's answer is one of its steps -- #
out=$(ce a --rollback 2 2>&1); check "rollback past a save" 0 $?
check "the arrow is gone" "" "$($dg describe a | grep '^arrow 10')"
has "the boxes are still there" 'box 9 900,500 240x120' "$($dg describe a)"
out=$($dg save a 2>&1); check "a save after a rollback past a save is refused" 1 $?
has "it says the file changed" "changed on disk since this instance loaded or saved it" "$out"
check "and writes nothing" "$second" "$(sha "$work/two.json")"
out=$($dg save a --force 2>&1); check "--force writes over it" 0 $?
third=$(sha "$work/two.json")
check "the file holds the diagram without the arrow" "" "$(grep '"reads"' "$work/two.json")"

# -- the file changed underneath (a window saved it): refused, nothing written, three ways on -- #
ce a Llm.move '{"ids":[7,6],"dx":0,"dy":20}' > /dev/null
echo " " >> "$work/two.json"
under=$(sha "$work/two.json")
out=$($dg save a 2>&1); check "a save over a file that changed is refused" 1 $?
has "it says the file changed" "changed on disk since this instance loaded or saved it" "$out"
has "way 1: another file" "dg save a <other file>" "$out"
has "way 2: load it again" "dg load a $work/two.json" "$out"
has "way 3: --force" "dg save a --force" "$out"
check "nothing was written" "$under" "$(sha "$work/two.json")"
check "the instance is as dirty as it was" '"dirty":true' "$(ce a Llm.status | grep -o '"dirty":[a-z]*')"

# -- another file that is there already: refused; a free name: written, and the diagram's file from then on -- #
echo "{}" > "$work/taken.json"
out=$($dg save a "$work/taken.json" 2>&1); check "a save to another file that is there is refused" 1 $?
has "it says the file is there already" "is there already" "$out"
check "nothing was written" "{}" "$(cat "$work/taken.json")"
out=$($dg save a "$work/other.json" 2>&1); check "a save under a free name" 0 $?
check "the diagram's file is the new one" "\"path\":\"$work/other.json\"" "$(ce a Llm.status | grep -o '"path":"[^"]*"')"
check "the old file is as it was" "$under" "$(sha "$work/two.json")"
out=$($dg save a "$work/taken.json" --force 2>&1); check "--force writes over another file" 0 $?

# -- load over unsaved changes: refused without --force -- #
ce a Llm.move '{"ids":[7,6],"dx":0,"dy":20}' > /dev/null
out=$($dg load a "$work/two.json" 2>&1); check "a load over unsaved changes is refused" 1 $?
has "it says how to save them" "dg save a" "$out"
has "it says how to drop them" "--force" "$out"
check "the instance still has its file" "\"path\":\"$work/taken.json\"" "$(ce a Llm.status | grep -o '"path":"[^"]*"')"
out=$($dg load a "$work/two.json" --force 2>&1); check "--force loads over them" 0 $?
check "the instance is on the loaded file, not dirty" "\"path\":\"$work/two.json\",\"file_hash\":\"$under\",\"dirty\":false" "$(ce a Llm.status | grep -o '"path":"[^"]*","file_hash":"[^"]*","dirty":[a-z]*')"

# -- a new diagram: no file until a save names one -- #
ce n Llm.new_diagram > /dev/null
ce n Llm.add_box '{"text":"One","at":null,"size":null}' > /dev/null
out=$($dg save n 2>&1); check "a save of a new diagram without a file is refused" 1 $?
has "it says what to run" "dg save n <file>" "$out"
out=$($dg save n "$work/sub/new.json" 2>&1); check "a save of a new diagram with a file (its directory is made)" 0 $?
check "the file is a diagram" '"format": "diagrammer",' "$(grep -o '"format": "diagrammer",' "$work/sub/new.json")"
out=$($dg save n 2>&1); has "then there is nothing to save" "nothing to save" "$out"

# -- export: ylds only, the instance and its log are as they were -- #
log_before=$(sha "$work/ce/b/log.ces")
out=$($dg export b "$work/pic/out.svg" 2>&1); check "export svg" 0 $?
check "export says what it wrote" "wrote $work/pic/out.svg" "$out"
check "the svg carries the font" 1 "$(grep -c '@font-face' "$work/pic/out.svg")"
has "the svg is on the theme's paper" 'fill="#f2f2f2"' "$(cat "$work/pic/out.svg")"
has "the svg holds the snapshot shown" ">Cache<" "$(cat "$work/pic/out.svg")"
out=$($dg export b "$work/pic/out.png" 2>&1); check "export png (chrome is the stub)" 0 $?
check "the png is the page's size" "PNG 1600 x 900" "$(png_size "$work/pic/out.png")"
has "chrome was pointed at the svg, in a window higher than the picture" '"w":1600,"h":1156' "$(tail -n 1 "$STUB_LOG")"
out=$($dg export b "$work/pic/paper.svg" --paper '#ff00aa' 2>&1); check "export --paper" 0 $?
has "the svg is on that paper" 'fill="#ff00aa"' "$(cat "$work/pic/paper.svg")"
out=$($dg export b "$work/pic/snap0.svg" --snapshot 0 2>&1); check "export --snapshot" 0 $?
check "another snapshot's picture: not the one shown" 0 "$(grep -c '>Cache<' "$work/pic/snap0.svg")"
out=$($dg export b "$work/pic/none.svg" --snapshot 9 2>&1); check "export of no snapshot: exit 1" 1 $?
has "it says which snapshot" "no snapshot 9" "$out"
out=$($dg export b "$work/pic/none.svg" --paper white 2>&1); check "export on what is no color: exit 1" 1 $?
check "a refused export writes nothing" no "$([ -e "$work/pic/none.svg" ] && echo yes || echo no)"
out=$(STUB_CHROME_FAILS=1 $dg export b "$work/pic/fail.png" 2>&1); check "a chrome that cannot run: exit 1" 1 $?
has "it says an svg needs no chrome" "out.svg" "$out"
check "and no picture is left" no "$([ -e "$work/pic/fail.png" ] && echo yes || echo no)"
check "export changed nothing in the instance's log" "$log_before" "$(sha "$work/ce/b/log.ces")"
check "export left the instance clean" '"dirty":false' "$(ce b Llm.status | grep -o '"dirty":[a-z]*')"
if [ -n "${REAL_CHROME:-}" ]; then
    out=$(DIAGRAMMER_CHROME= $dg export b "$work/pic/real.png" 2>&1); check "export png by the real chrome" 0 $?
    check "the real png is the page's size" "PNG 1600 x 900" "$(png_size "$work/pic/real.png")"
    check "and is not blank (more than 10 KB)" yes "$([ "$(stat -c %s "$work/pic/real.png")" -gt 10000 ] && echo yes || echo no)"
    [ -z "${KEEP_PNG:-}" ] || cp "$work/pic/real.png" "$KEEP_PNG"
fi

echo
if [ "$failed" = 0 ]; then echo -e "\e[32m$n passed\e[0m"; else echo -e "\e[31m$failed of $n failed\e[0m"; exit 1; fi
