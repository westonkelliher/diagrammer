#!/usr/bin/env python3
# gen_tests.py: writes backend/fixtures/* and backend/test_scripts/*.ces for diagrammer v2: the core, +2 (lines know their boxes) and +3 (export, lines that point at files).
# 10-Dec +6, a snapshot points at a file (weston, 09-Dec: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)"): its scripts are at the end
# ("+6" below), with fixtures/snapshot_files.json and snapshot_files_odd.json. Older scripts changed only in that a whole row has files (every Row here: "files": {}), Vsj.show_snapshots
# takes files, and vsj_plus5 lists the strip's two new events.
# 10-Dec +8 (weston: "snapping on start point for lines", "scaling (also blender-like)"): a line's start put on a box snaps onto its outline (Links.seated_tail): the expectations of
# lines drawn or dragged from a box changed (EL, L5S, L6S, doc_links_follow, doc_swing); shapes_scaled, doc_scale, gui_scale at the end, the canvas's event lists name scale_selection.
# 10-Dec +7, S-d duplicates (weston: "also make shift-d duplicate like the prototype"): doc_, diagram_, gui_duplicate and vsj_plus7 at the end; vsj_plus3 and vsj_plus5 list the canvas's new event. Every older fixture is byte for byte what it was: a snapshot that points at no file has no "file" key (snap_of).
# 09-Dec +5, a snapshot deleted (weston: "make sure we can delete a snapshot"): doc_, diagram_, gui_, llm_delete_snapshot at the end; vsj_plus3 and vsj_plus5 changed (delete_snapshot is an event now).
# 09-Dec arrow seat (vibes/DESIGN_CALLS.md, arrow seat, weston: "i want arrow endpoint to look more like this in terms of the white around it"): an arrow's head put on a box
# is seated on its border (Links.seated, new script links_seated), so every line drawn, dragged or connected onto a box ends 6 into it (D12, LS, arrow()); an end in
# a box's border keeps its depth when the box is resized (links_followed, doc_links_follow); the head's edge is one filled shape (head_edge) and the kickback's head
# half a chevron (shapes_line_geom, render).
# 09-Dec +5 (vibes/TODO_plus5_brainstorm.md, weston's brainstorm): its scripts are at the end ("+5" below). vsj_plus3 changed: set_prop, move_label and rename_snapshot are events now.
# 09-Dec follow-up (vibes/TODO_followup_attach_hotkeys.md): an end is on the box whose border is nearest, within 24px (it was: the topmost box whose rect,
# grown by 12px, holds it). links_box_at is rewritten; links_linked, links_followed, doc_links_attach, doc_links_follow, doc_swing, gui_links, diagram_links_load,
# diagram_load_v1 changed where that rule shows (a point deep inside a box is on no box now). New: fixtures/kept_links.json, and the scripts at the end
# ("follow-up" below): a line made straight, the palette changed. Every older fixture is byte for byte what it was.
# 09-Dec +3 (vibes/TODO_plus3_export.md): its scripts are at the end ("+3" below). 20 older scripts changed only in that a whole line has file (whole()); shapes_line_geom, render and
# diagram_links_load changed where the spec did (a line's edge, label_text; linked.json written back has the new key). fixtures/linked.json and stale_links.json are kept byte for byte as +2 wrote them.
# 09-Dec +2 (vibes/TODO_plus2_links.md): the scripts of +2 are at the end ("+2" below). Of the core's 44 scripts 11 changed, and only where the
# spec did: a line that is an argument is a whole line now (whole(): from_box, to_box), and where a line was on a box it follows it.
# fixtures/two_snapshots.json is kept byte for byte as the core wrote it (no from_box, to_box): it is the old file that must still open.
# 09-Dec fewer modules (vibes/TODO_reduce_modules.md): the cases of Elements, Snapshots and Palette are under Doc, Tools' under Gui,
# TextMetrics' under Shapes, Fixture's under Diagram, Color's under Doc (what a Hex is) and Render (alpha). A script that took their place says which.
# The hashes and the exact file texts in the scripts come from the fixtures written here, so they cannot drift apart.
import json, hashlib, os, shutil, sys

B = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # vibes/backend, wherever the checkout is (a worktree too)
FX, TS = B + "/fixtures", B + "/test_scripts"
os.makedirs(FX, exist_ok=True); os.makedirs(TS, exist_ok=True)

def c(v): return json.dumps(v, separators=(", ", ": "))          # compact JSON for a script line
def text_of(file_value): return json.dumps(file_value, indent=1) + "\n"   # = JSON.stringify(v, null, 1) + "\n"
def sha(path): return hashlib.sha256(open(path, "rb").read()).hexdigest()
def write(path, text):
    with open(path, "w") as f: f.write(text)

# ---------------------------------------------------------------- element makers (the order of keys is specs/shapes.ts)
def box(id, x, y, w, h, color="#000000", width=6, fill="none", radius=6, dashed=False):
    return {"id": id, "type": "box", "x": x, "y": y, "w": w, "h": h, "color": color, "width": width, "fill": fill, "radius": radius, "dashed": dashed}
def text(id, x, y, t, color="#000000", size=38, bold=True):
    return {"id": id, "type": "text", "x": x, "y": y, "text": t, "color": color, "size": size, "bold": bold}
def P(x, y): return {"x": x, "y": y}
def line(id, p0, c1, c2, p3, color="#000000", width=6, kickback=False, dashed=False, label="", label_off=None):
    return {"id": id, "type": "line", "p0": P(*p0), "c1": P(*c1), "c2": P(*c2), "p3": P(*p3), "color": color, "width": width, "kickback": kickback, "dashed": dashed, "label": label, "label_off": label_off}
def whole(l, from_box=None, to_box=None, file=None):   # a whole line: the box each end is on, or None for a free end (+2), and the file it points at (+3).
    return dict(l, from_box=from_box, to_box=to_box, file=file)   # line() alone is a line as the core had it: a pattern that says neither, or a line of a file the core wrote
def as_plus2(v):   # +3: a state or a file as +2 wrote it: its lines have from_box and to_box and no file. For the fixtures that must stay byte for byte what they were
    if isinstance(v, list): return [as_plus2(x) for x in v]
    if isinstance(v, dict): return {k: as_plus2(x) for k, x in v.items() if not (k == "file" and v.get("type") == "line")}
    return v
def brush(id, points, color="#000000", width=6):
    return {"id": id, "type": "brush", "points": points, "color": color, "width": width}
def R(x, y, w, h): return {"x": x, "y": y, "w": w, "h": h}

def file_of(state):   # DocState -> the value of a version 2 file
    row, els = state["snapshots"], state["elements"]
    return {"format": "diagrammer", "version": 2, "page": state["page"], "palette": state["palette"], "current": row["current"],
            "snap_counter": row["counter"], "next_id": els["next_id"],
            "snapshots": [snap_of(row, els, i) for i in row["order"]]}
def snap_of(row, els, i):   # +6: a snapshot's "file" key, after name, and only for a snapshot that points at one: every file without one is byte for byte what it was
    s = {"id": i, "name": row["names"][str(i)]}
    if str(i) in row.get("files", {}): s["file"] = row["files"][str(i)]
    s["elements"] = els["by_snapshot"][str(i)]
    return s

PAGE = {"w": 1600, "h": 900}
# the starting palette (09-Dec, weston: "add some more colors to the default set"; it was black and white): what a new diagram has. A file has its own
START_PALETTE = ["#000000", "#ffffff", "#6b7280", "#d93a2b", "#c8640a", "#18914a", "#2f7cf6", "#7c4ddb", "#fde9a8", "#cfe0fc"]
NEW_STATE = {"page": PAGE, "palette": START_PALETTE, "snapshots": {"order": [0], "names": {"0": "snapshot_0"}, "current": 0, "counter": 1, "files": {}},
             "elements": {"by_snapshot": {"0": []}, "next_id": 1}}
# an empty diagram saved before 09-Dec, black and white: fixtures/empty_v2.json, which stays byte for byte what it was. It opens with its two colors
BW_STATE = dict(NEW_STATE, palette=["#000000", "#ffffff"])

# ---------------------------------------------------------------- fixtures
# two_snapshots: one of each element type, a labelled line, a color with alpha; the second snapshot is shown
B1 = box(1, 100, 100, 200, 100)
B2 = box(2, 500, 100, 200, 100, color="#11223380", width=4, fill="tint", radius=0, dashed=True)
L3 = line(3, (300, 150), (360, 150), (440, 150), (500, 150), kickback=True, label="calls", label_off=P(0, -30))
T4 = text(4, 120, 300, "hello\nworld")
S5 = brush(5, [[800, 400], [820, 410], [840, 400]], color="#ffffff")
B1b = box(1, 100, 400, 200, 100)
TWO_STATE = {"page": PAGE, "palette": ["#000000", "#ffffff", "#11223380"],
             "snapshots": {"order": [0, 1], "names": {"0": "snapshot_0", "1": "after"}, "current": 1, "counter": 2, "files": {}},
             "elements": {"by_snapshot": {"0": [B1, B2, L3, T4, S5], "1": [B1b, T4]}, "next_id": 6}}
TWO_TEXT = text_of(file_of(TWO_STATE))   # the file as the core wrote it: its line has no from_box, to_box
def two(l3):
    st = json.loads(json.dumps(TWO_STATE)); st["elements"]["by_snapshot"]["0"][2] = l3; return st
TWO_FREE = two(whole(L3))           # +2: what Format.decode makes of that file: both ends free. Format looks nothing up
TWO_LINKED = two(whole(L3, 1, 2))   # +2: what loading it gives: the line runs from the first box's right edge to the second's left edge
TWO_LINKED_TEXT = text_of(file_of(TWO_LINKED))
NEW_TEXT = text_of(file_of(BW_STATE))
write(FX + "/two_snapshots.json", TWO_TEXT)
write(FX + "/empty_v2.json", NEW_TEXT)

# v1_minimal: version 1 by hand: no palette, no snapCounter, no nextId, fields missing, a line in two curves, stale from_box / to_box
V1_MIN = {"format": "diagrammer", "version": 1, "current": 1, "snapshots": [
    {"name": "first", "elements": [
        {"type": "box", "id": 1, "x": 10, "y": 20, "w": 100, "h": 50, "color": "#112233"},
        {"type": "line", "id": 2, "p0": P(0, 0), "c1": P(10, 5), "c2": P(30, 10), "m": P(50, 25), "c3": P(70, 35), "c4": P(90, 40), "p3": P(100, 50),
         "color": "#000000", "width": 4, "label": "calls", "labelOff": P(5, -7), "from_box": 1, "to_box": None}]},
    {"name": "second", "elements": [
        {"type": "box", "id": 1, "x": 10, "y": 220, "w": 100, "h": 50, "color": "#112233"},
        {"type": "text", "id": 3, "x": 5, "y": 6, "text": "hi", "color": "#000000"}]}]}
write(FX + "/v1_minimal.json", text_of(V1_MIN))
V1_MIN_STATE = {"page": PAGE, "palette": ["#000000", "#ffffff"],
                "snapshots": {"order": [0, 1], "names": {"0": "first", "1": "second"}, "current": 1, "counter": 2, "files": {}},
                "elements": {"by_snapshot": {
                    "0": [box(1, 10, 20, 100, 50, color="#112233"), line(2, (0, 0), (20, 10), (80, 30), (100, 50), width=4, label="calls", label_off=P(5, -7))],
                    "1": [box(1, 10, 220, 100, 50, color="#112233"), text(3, 5, 6, "hi")]}, "next_id": 4}}
# +2: loaded, its line is looked up, and the file's own from_box 1, to_box null are not read. 09-Dec: p0 (0, 0) is 22.4 from the box's corner (10 left of it, 20 above), p3 (100, 50) is 10 inside its right side: both on box 1 (under the rule before, p0 was on none)
V1_MIN_LINKED = json.loads(json.dumps(V1_MIN_STATE)); V1_MIN_LINKED["elements"]["by_snapshot"]["0"][1] = whole(V1_MIN_STATE["elements"]["by_snapshot"]["0"][1], 1, 1)
V1_MIN_AS_V2 = text_of(file_of(V1_MIN_LINKED))

# weston's real version 1 file, copied byte for byte once. The fixture is committed and kept: the file in diagrams/ is v2 since weston saved it with v2 (09-Dec)
if not os.path.exists(FX + "/v1_egstagram.json"): shutil.copyfile("/home/weston/dev/diagrammer/diagrams/egstagram.json", FX + "/v1_egstagram.json")
EG = json.load(open(FX + "/v1_egstagram.json"))

write(FX + "/not_a_diagram.json", text_of({"hello": 1}))
V3 = {"format": "diagrammer", "version": 3, "snapshots": []}
write(FX + "/version_3.json", text_of(V3))
BROKEN = file_of(TWO_STATE); BROKEN = json.loads(json.dumps(BROKEN))
BROKEN["snapshots"][1]["elements"] = [B1b, T4, {k: v for k, v in box(6, 1, 2, 3, 4).items() if k != "w"}]
BROKEN["next_id"] = 7
write(FX + "/broken_element.json", text_of(BROKEN))
write(FX + "/not_json.txt", "this is not JSON\n")

H = {n: sha(FX + "/" + n) for n in os.listdir(FX)}
def fx(name): return c({"diagram_fixture": "fixtures/" + name, "hash": H[name]})
ZERO = "0" * 64

scripts = {}
def script(name, body): scripts[name] = body.strip("\n") + "\n"

# ================================================================ Bezier
C = c({"p0": P(0, 0), "c1": P(100, 50), "c2": P(200, 100), "p3": P(300, 150)})       # straight, control points at the thirds
BENT = c({"p0": P(0, 0), "c1": P(0, 80), "c2": P(160, 80), "p3": P(160, 0)})         # an arch
HOR = c({"p0": P(0, 0), "c1": P(100, 0), "c2": P(200, 0), "p3": P(300, 0)})
BACK = c({"p0": P(300, 0), "c1": P(200, 0), "c2": P(100, 0), "p3": P(0, 0)})
DOWN = c({"p0": P(0, 0), "c1": P(0, 0), "c2": P(0, 100), "p3": P(0, 100)})           # c1 on p0: the derivative vanishes at t 0
DOT = c({"p0": P(7, 7), "c1": P(7, 7), "c2": P(7, 7), "p3": P(7, 7)})
script("bezier", f'''
# Bezier: the math of one cubic curve. Every number here is exact in binary, so the answers are too.
# (the length of a real curve is a sum of 128 square roots: a script cannot pin it, only that it answers)

# t 0 is p0 and t 1 is p3
Bezier.point_at {{"curve": {C}, "t": 0}}
> {{"x": 0, "y": 0}}
Bezier.point_at {{"curve": {C}, "t": 1}}
> {{"x": 300, "y": 150}}

# the middle of a straight curve is the middle of its ends; the middle of an arch is below its control points
Bezier.point_at {{"curve": {C}, "t": 0.5}}
> {{"x": 150, "y": 75}}
Bezier.point_at {{"curve": {BENT}, "t": 0.5}}
> {{"x": 80, "y": 60}}

# the tangent is a unit direction
Bezier.tangent_at {{"curve": {HOR}, "t": 0.5}}
> {{"x": 1, "y": 0}}
Bezier.tangent_at {{"curve": {BACK}, "t": 0.5}}
> {{"x": -1, "y": 0}}

# where the derivative vanishes the direction is from p0 to p3; where that vanishes too it is (1, 0)
Bezier.tangent_at {{"curve": {DOWN}, "t": 0}}
> {{"x": 0, "y": 1}}
Bezier.tangent_at {{"curve": {DOT}, "t": 0.5}}
> {{"x": 1, "y": 0}}

# a curve that is one point has no length; any other answers with a number
Bezier.length {{"curve": {DOT}}}
> 0
Bezier.length {{"curve": {BENT}}}

# t_at_length: 0 at or below 0, 1 at or beyond the whole length
Bezier.t_at_length {{"curve": {BENT}, "s": 0}}
> 0
Bezier.t_at_length {{"curve": {BENT}, "s": -5}}
> 0
Bezier.t_at_length {{"curve": {BENT}, "s": 1000000}}
> 1

# bounds holds the points of the curve, not its control points: the arch is 60 high, its control points are at 80
Bezier.bounds {{"curve": {C}}}
> {{"x": 0, "y": 0, "w": 300, "h": 150}}
Bezier.bounds {{"curve": {BENT}}}
> {{"x": 0, "y": 0, "w": 160, "h": 60}}
''')

# ================================================================ Selection
script("selection", '''
# Selection: a set of ids kept in the order they were selected

# nothing is selected at the start
Selection.selected
> []

# set: in the order given, an id given twice counted once at its first place
Selection.set {"ids": [3, 1, 3]}
Selection.selected
> [3, 1]

# add: only those not yet selected, put last in the order given
Selection.add {"ids": [2, 1, 7]}
Selection.selected
> [3, 1, 2, 7]

# subtract: those that are selected; an id that is not selected is no error
Selection.subtract {"ids": [1, 9]}
Selection.selected
> [3, 2, 7]

# toggle: off when it was on, on (last) when it was off
Selection.toggle {"id": 2}
Selection.selected
> [3, 7]
Selection.toggle {"id": 5}
Selection.selected
> [3, 7, 5]

# set replaces everything; set [] deselects
Selection.set {"ids": [8]}
Selection.selected
> [8]
Selection.set {"ids": []}
Selection.selected
> []
''')

# ================================================================ History
script("history", '''
# History: a row of whole states and a place in it. The states here are numbers: History never looks inside.

# before the first reset there is nothing to do and nothing to read
History.can_undo
> false
History.can_redo
> false
History.undo_label
> ""
History.redo_label
> ""
History.present
! *
History.record {"state": 1, "label": "one"}
! *
History.back
! *
History.forward
! *

# reset: one entry, the present, with nothing to undo into
History.reset {"state": 0}
History.present
> 0
History.can_undo
> false
History.can_redo
> false
History.undo_label
> ""

# record: the new state is the present, and its label is what undo would take back
History.record {"state": 1, "label": "one"}
History.record {"state": 2, "label": "two"}
History.present
> 2
History.can_undo
> true
History.can_redo
> false
History.undo_label
> "two"
History.redo_label
> ""

# back: the present is the state before; the label of the step taken back is what redo would make again
History.back
History.present
> 1
History.undo_label
> "one"
History.redo_label
> "two"
History.can_redo
> true

# forward: back where it was
History.forward
History.present
> 2
History.redo_label
> ""
History.forward
! *

# back to the first entry, and no further
History.back
History.back
History.present
> 0
History.can_undo
> false
History.undo_label
> ""
History.redo_label
> "one"
History.back
! *

# record forgets the entries after the place
History.record {"state": 7, "label": "seven"}
History.present
> 7
History.can_redo
> false
History.forward
! *
History.back
History.present
> 0

# a state can be any JSON
History.record {"state": {"doc": [1, 2], "selection": []}, "label": "shape"}
History.present
> {"doc": [1, 2], "selection": []}

# reset forgets everything
History.reset {"state": 9}
History.present
> 9
History.can_undo
> false
History.can_redo
> false
''')
cap = ['# History keeps 200 entries, the one a reset began with counted. (the 800 lines of calls were written by a loop)', '',
       '# a reset and 199 records are 200 entries: all 199 can be undone, back to the reset\'s state', 'History.reset {"state": 0}']
cap += [f'History.record {{"state": {i}, "label": "s{i}"}}' for i in range(1, 200)]
cap += ['History.back'] * 199
cap += ['History.present', '> 0', 'History.can_undo', '> false', '', '# forward again to the newest']
cap += ['History.forward'] * 199
cap += ['History.present', '> 199', '', '# one more record is the 201st entry: the oldest, the reset\'s, is dropped',
        'History.record {"state": 200, "label": "s200"}', 'History.present', '> 200']
cap += ['History.back'] * 199
cap += ['History.present', '> 1', 'History.undo_label', '> ""', 'History.can_undo', '> false', 'History.back', '! *',
        '', '# nothing else was lost: the newest is still there', ]
cap += ['History.forward'] * 199
cap += ['History.present', '> 200', 'History.undo_label', '> "s200"', 'History.can_redo', '> false']
script("history_cap", "\n".join(cap))

# ================================================================ Shapes
LN = whole(line(1, (0, 0), (100, 50), (200, 100), (300, 150), label="calls", label_off=P(5, -7)))
LN_moved = whole(line(1, (10, 20), (110, 70), (210, 120), (310, 170), label="calls", label_off=P(5, -7)))
script("shapes_move", f'''
# Shapes: straight, moved, with_point, rect_of

# a straight curve has its control points a third and two thirds of the way
Shapes.straight {{"p0": {c(P(0, 0))}, "p3": {c(P(300, 150))}}}
> {{"p0": {c(P(0, 0))}, "c1": {c(P(100, 50))}, "c2": {c(P(200, 100))}, "p3": {c(P(300, 150))}}}

# moved shifts a box and a text by their corner, and leaves everything else of them alone
Shapes.moved {{"element": {c(box(1, 10, 20, 100, 50, color="#112233", fill="tint"))}, "dx": 5, "dy": -3}}
> {c(box(1, 15, 17, 100, 50, color="#112233", fill="tint"))}
Shapes.moved {{"element": {c(text(2, 5, 6, "hi"))}, "dx": 5, "dy": -3}}
> {c(text(2, 10, 3, "hi"))}
# every point of a brush stroke
Shapes.moved {{"element": {c(brush(3, [[1, 2], [3, 4]]))}, "dx": 10, "dy": 20}}
> {c(brush(3, [[11, 22], [13, 24]]))}
# all four points of a line; its label keeps its offset from the line
Shapes.moved {{"element": {c(LN)}, "dx": 10, "dy": 20}}
> {c(LN_moved)}

# with_point: an end takes its control point along by the same shift
Shapes.with_point {{"line": {c(LN)}, "point": "p0", "to": {c(P(30, 60))}}}
> {{"p0": {c(P(30, 60))}, "c1": {c(P(130, 110))}, "c2": {c(P(200, 100))}, "p3": {c(P(300, 150))}, "id": 1, "label": "calls"}}
Shapes.with_point {{"line": {c(LN)}, "point": "p3", "to": {c(P(310, 140))}}}
> {{"p0": {c(P(0, 0))}, "c1": {c(P(100, 50))}, "c2": {c(P(210, 90))}, "p3": {c(P(310, 140))}}}
# a control point moves alone
Shapes.with_point {{"line": {c(LN)}, "point": "c1", "to": {c(P(5, 5))}}}
> {{"p0": {c(P(0, 0))}, "c1": {c(P(5, 5))}, "c2": {c(P(200, 100))}, "p3": {c(P(300, 150))}}}
Shapes.with_point {{"line": {c(LN)}, "point": "c2", "to": {c(P(5, 5))}}}
> {{"p0": {c(P(0, 0))}, "c1": {c(P(100, 50))}, "c2": {c(P(5, 5))}, "p3": {c(P(300, 150))}}}

# rect_of: any two opposite corners, never a negative size
Shapes.rect_of {{"a": {c(P(10, 50))}, "b": {c(P(4, 60))}}}
> {c(R(4, 50, 6, 10))}
Shapes.rect_of {{"a": {c(P(4, 60))}, "b": {c(P(10, 50))}}}
> {c(R(4, 50, 6, 10))}
Shapes.rect_of {{"a": {c(P(3, 3))}, "b": {c(P(3, 3))}}}
> {c(R(3, 3, 0, 0))}
''')
BX = box(1, 100, 100, 200, 100)
BR = brush(2, [[800, 400], [820, 410], [840, 400]])
LS = whole(line(3, (0, 0), (100, 50), (200, 100), (300, 150)))
TX = text(4, 120, 300, "hello")
def touch(el, r, want, why):
    return f'# {why}\nShapes.touches {{"element": {c(el)}, "rect": {c(R(*r))}}}\n> {"true" if want else "false"}'
script("shapes_touches", "\n".join([
    "# Shapes: bbox, simplified, and what a marquee selects (touches)", "",
    "# a box's bbox is its own rect; a brush stroke's holds its points; a line's holds its curve",
    f'Shapes.bbox {{"element": {c(BX)}}}', f'> {c(R(100, 100, 200, 100))}',
    f'Shapes.bbox {{"element": {c(brush(2, [[1, 2], [5, 9], [3, 4]]))}}}', f'> {c(R(1, 2, 4, 7))}',
    "# a line: its curve and its head (09-Dec: the head is a chevron, and what is selected is what is drawn). A level line 300 long: the barbs reach 16.5 up and down",
    f'Shapes.bbox {{"element": {c(whole(line(3, (0, 0), (100, 0), (200, 0), (300, 0))))}}}', f'> {c(R(0, -16.5, 300, 33))}',
    f'Shapes.bbox {{"element": {c(LS)}}}', '> {"x": 0, "y": 0, "w": 300, "h": *}',
    "# a line not longer than 1px has no head: its curve alone",
    f'Shapes.bbox {{"element": {c(whole(line(3, (9, 9), (9, 9), (9, 9), (9, 9))))}}}', f'> {c(R(9, 9, 0, 0))}',
    "# a text's bbox starts at its top left and is lines x size x 1.25 high (its width is the font's)",
    f'Shapes.bbox {{"element": {c(TX)}}}', '> {"x": 120, "y": 300, "w": *, "h": 47.5}',
    f'Shapes.bbox {{"element": {c(text(4, 120, 300, "hello\nworld"))}}}', '> {"x": 120, "y": 300, "w": *, "h": 95}', "",
    "# simplified: a point closer than 1.5 to the one kept before it goes; the first and the last stay",
    'Shapes.simplified {"points": [[0, 0], [1, 0], [2, 0], [10, 0]]}', '> [[0, 0], [2, 0], [10, 0]]',
    "# the last stays even when it is close",
    'Shapes.simplified {"points": [[0, 0], [5, 0], [5.5, 0]]}', '> [[0, 0], [5, 0], [5.5, 0]]',
    "# one point is a stroke",
    'Shapes.simplified {"points": [[3, 3]]}', '> [[3, 3]]',
    "# coordinates are rounded to one decimal",
    'Shapes.simplified {"points": [[0.04, 0.06], [10.26, 3.14]]}', '> [[0, 0.1], [10.3, 3.1]]', "",
    touch(BX, (90, 90, 50, 50), True, "a marquee across a box's edge selects it"),
    touch(BX, (50, 50, 400, 300), True, "so does one all round it"),
    touch(BX, (150, 120, 20, 20), False, "one wholly inside the box does not: what is in a box can be selected without the box"),
    touch(BX, (400, 400, 10, 10), False, "nor does one away from it"),
    touch(BR, (810, 402, 5, 5), True, "for anything but a box, overlapping its bbox is enough: inside a stroke's bbox"),
    touch(BR, (700, 300, 50, 50), False, "away from a stroke"),
    touch(LS, (250, 10, 20, 20), True, "a line counts by the bbox of its curve, even where the curve itself is not"),
    touch(LS, (400, 0, 20, 20), False, "away from a line"),
    touch(TX, (121, 301, 2, 2), True, "a text counts by its block"),
    touch(TX, (120, 200, 50, 50), False, "above a text"),
]))
def geom(head_len, shaft, dash, dash_offset, edge, head="[*, *, *]", kickback="[]", kickback_head="[]", label_text='""', head_edge="*"):
    return ('{"d": *, "length": *, "head": %s, "head_len": %s, "shaft": %s, "dash": %s, "dash_offset": %s, "kickback": %s, "kickback_head": %s, "edge": %s, "head_edge": %s, "label_text": %s, '
            '"label_anchor": {"x": *, "y": *}, "label_box": {"x": *, "y": *, "w": *, "h": 31}}') % (head, head_len, shaft, dash, dash_offset, kickback, kickback_head, edge, head_edge, label_text)
def half(tip, d, width, reach):   # 09-Dec: the kickback's half chevron: the vertex and the barb away from the line (the chevron's last two points)
    return c(json.loads(chevron(tip, d, width, reach))[1:])
def chevron(tip, d, width, reach):   # the three points of a head, as specs/shapes.ts gives them. d: the direction, a unit vector along an axis
    n = (-d[1], d[0])
    v = (tip[0] - d[0] * width / 2, tip[1] - d[1] * width / 2)
    return c([P(v[0] - (d[0] + n[0]) * reach + 0, v[1] - (d[1] + n[1]) * reach + 0), P(v[0] + 0, v[1] + 0), P(v[0] - (d[0] - n[0]) * reach + 0, v[1] - (d[1] - n[1]) * reach + 0)])
def edge(a, b): return '{"from": %s, "to": %s}' % (a, b)
def hline(length, **kw): return whole(line(1, (0, 0), (length / 3, 0), (length * 2 / 3, 0), (length, 0), **{k: v for k, v in kw.items() if k != "file"}), file=kw.get("file"))
def xline(length, **kw): return whole(line(1, (0, 0), (10, 0), (length - 10, 0), (length, 0), **kw))
def gl(l): return f'Shapes.line_geom {{"line": {c(l)}}}'
H300 = whole(line(1, (0, 0), (100, 0), (200, 0), (300, 0)))
script("shapes_line_geom", f"""
# Shapes.line_geom: everything needed to draw a line. 09-Dec: the head is an open chevron, as the line tool's icon has
# (it was v1's filled triangle), and where the stroke, its dashes and the edge in the paper's color run is given here,
# so Render works none of it out. +3: what the label shows.
# The lines here run along an axis, so lengths along them and the points of a head are exact.

# a plain line 300 long, width 6. Its head: the vertex 3 (half the width) before p3, so the round tip is at p3;
# each barb reaches 6 + 6 x 1.75 = 16.5 back and 16.5 out. The stroke runs to the vertex (297), and so does the edge, from 8
{gl(H300)}
> {geom(24, 297, "[297, 310]", 0, edge(8, 297), chevron((300, 0), (1, 0), 6, 16.5))}
{gl(H300)}
> {{"head": [{c(P(280.5, -16.5))}, {c(P(297, 0))}, {c(P(280.5, 16.5))}]}}
# 09-Dec (weston's mark): the edge under the head is one closed shape: barb's end, vertex, barb's end, then a quadratic to S and one
# back, both with control B. B is the axis level with the barbs' ends (297 - 16.5 = 280.5), S 16.5 x 0.75 = 12.375 further back (268.13)
{gl(H300)}
> {{"head_edge": "M280.5 -16.5L297 0L280.5 16.5Q280.5 0 268.13 0Q280.5 0 280.5 -16.5Z"}}
# downwards; and width 12 (reach 27: B at 294 - 27 = 267, S 20.25 further back)
{gl(whole(line(1, (0, 0), (0, 100), (0, 200), (0, 300))))}
> {{"head_edge": "M16.5 280.5L0 297L-16.5 280.5Q0 280.5 0 268.13Q0 280.5 16.5 280.5Z"}}
{gl(whole(line(1, (0, 0), (100, 0), (200, 0), (300, 0), width=12)))}
> {{"head_edge": "M267 -27L294 0L267 27Q267 0 246.75 0Q267 0 267 -27Z"}}
# width 2: the vertex 1 back, the barbs 9.5; width 12: 6 back, 27. head_len (the size of the head: 9 + width x 2.5) is 14 and 39
{gl(whole(line(1, (0, 0), (100, 0), (200, 0), (300, 0), width=2)))}
> {geom(14, 299, "[299, 310]", 0, edge(8, 299), chevron((300, 0), (1, 0), 2, 9.5))}
{gl(whole(line(1, (0, 0), (100, 0), (200, 0), (300, 0), width=12)))}
> {geom(39, 294, "[294, 310]", 0, edge(8, 294), chevron((300, 0), (1, 0), 12, 27))}
# downwards, and to the left: the same, turned
{gl(whole(line(1, (0, 0), (0, 100), (0, 200), (0, 300))))}
> {geom(24, 297, "[297, 310]", 0, edge(8, 297), chevron((0, 300), (0, 1), 6, 16.5))}
{gl(whole(line(1, (300, 0), (200, 0), (100, 0), (0, 0))))}
> {geom(24, 297, "[297, 310]", 0, edge(8, 297), chevron((0, 0), (-1, 0), 6, 16.5))}

# dashed: dashes of 4 widths, gaps of 3, shifted so that a dash ends at the vertex: (24 - 297) modulo 42 is 21,
# and the dashes are 21 - 42 .. 3, 21 .. 45, ..., 273 .. 297. The gap after it covers the last 3: no stub of a dash in the head
{gl(whole(line(1, (0, 0), (100, 0), (200, 0), (300, 0), dashed=True)))}
> {geom(24, 297, "[24, 18]", 21, edge(8, 297))}
# 30 long: one whole dash, 3 .. 27
{gl(xline(30, dashed=True))}
> {geom(24, 27, "[24, 18]", 39, edge(8, 27))}
# 45 long: (24 - 42) modulo 42 is 24: a dash 18 .. 42. 69 long: the vertex (66) is at a dash's end with no shift: 0 .. 24, 42 .. 66
{gl(xline(45, dashed=True))}
> {geom(24, 42, "[24, 18]", 24, edge(8, 42))}
{gl(xline(69, dashed=True))}
> {geom(24, 66, "[24, 18]", 0, edge(8, 66))}
# width 2, dashed: 8 and 6; (8 - 299) modulo 14 is 3
{gl(whole(line(1, (0, 0), (100, 0), (200, 0), (300, 0), width=2, dashed=True)))}
> {geom(14, 299, "[8, 6]", 3, edge(8, 299))}

# kickback on a long line: a small arrow of two points, tail then tip, 7 + 6 x 1.5 = 16 to the side, from 300 - 24 - 2 - 6 = 268
# (clear of the head's barb) back by 34. Its head is half a chevron (09-Dec, weston: "only have one side of the chevron (the side that is
# outside the main line)"): stroke 4.5, vertex 2.25 before its tip, reach 3 + 4.5 x 1.5 = 9.75, and only the barb away from the line
{gl(whole(line(1, (0, 0), (100, 0), (200, 0), (300, 0), kickback=True)))}
> {geom(24, 297, "[297, 310]", 0, edge(8, 297), kickback='[{"x": 268, "y": -16}, {"x": 234, "y": -16}]', kickback_head=half((234, -16), (-1, 0), 4.5, 9.75))}
# the vertex, then the barb's end at y -25.75, further from the line (y 0) than the kickback (y -16); the one at y -6.25 is gone
{gl(whole(line(1, (0, 0), (100, 0), (200, 0), (300, 0), kickback=True)))}
> {{"kickback_head": [{c(P(236.25, -16))}, {c(P(246, -25.75))}]}}
# kickback on a line shorter than head_len + 30 + width (60): none, and no head for it
{gl(xline(40, kickback=True))}
> {geom(24, 37, "[37, 50]", 0, edge(8, 37))}
{gl(xline(59, kickback=True))}
> {geom(24, 56, "[56, 69]", 0, edge(8, 56))}
# 60 long: there is one, from 28 back by the smallest of 34, 60 x 0.4 and 28
{gl(xline(60, kickback=True))}
> {geom(24, 57, "[57, 70]", 0, edge(8, 57), kickback="[*, *]", kickback_head="[*, *]")}

# the edge along a short line: from 8 to the vertex (before 09-Dec a line under 38 had none, and no line had one under its head)
{gl(xline(34))}
> {geom(24, 31, "[31, 44]", 0, edge(8, 31))}
{gl(whole(line(1, (0, 0), (4, 0), (8, 0), (12, 0))))}
> {geom(24, 9, "[9, 22]", 0, edge(8, 9))}
# the vertex not past 8: no edge along the line. The head still has its own (it is under the head's three points)
{gl(whole(line(1, (0, 0), (4, 0), (7, 0), (11, 0))))}
> {geom(24, 8, "[8, 21]", 0, "null")}
# shorter than half its width: the stroke has no length (never under 0)
{gl(whole(line(1, (0, 0), (0.5, 0), (1.5, 0), (2, 0))))}
> {geom(24, 0, "[0, 12]", 0, "null")}

# a labelled line, with and without an offset of its own, answers too; the label shows the line's label
{gl(whole(line(1, (0, 0), (100, 50), (200, 100), (300, 150), label="calls")))}
> {geom(24, "*", "[*, *]", 0, "*", label_text='"calls"')}
{gl(LN)}
> {geom(24, "*", "[*, *]", 0, "*", label_text='"calls"')}

# a line of no length still answers: no stroke, no edge, no kickback
{gl(whole(line(1, (9, 9), (9, 9), (9, 9), (9, 9), kickback=True)))}
> {geom(24, 0, "[0, 10]", 0, "null")}

# --- +3: what the label shows. A line that points at a file and has no label shows the file's name: what follows the last "/"
{gl(dict(H300, file="/home/weston/dev/app/src/main.ts"))}
> {{"label_text": "main.ts"}}
{gl(dict(H300, file="~/notes.md"))}
> {{"label_text": "notes.md"}}
# a path without "/" is the name; a path that ends in "/" is shown whole
{gl(dict(H300, file="main.ts"))}
> {{"label_text": "main.ts"}}
{gl(dict(H300, file="src/app/"))}
> {{"label_text": "src/app/"}}
# a label of its own is what shows, file or not
{gl(dict(H300, label="calls", file="/home/weston/dev/app/src/main.ts"))}
> {{"label_text": "calls"}}
# neither: nothing to show, and the label box is its padding alone
{gl(H300)}
> {{"label_text": "", "label_box": {{"w": 16, "h": 31}}}}
# a file that is blank, or no string, is not a whole line
{gl(dict(H300, file=""))}
! *
{gl(dict(H300, file="  "))}
! *
{gl(dict(H300, file=5))}
! *
{gl(line(1, (0, 0), (100, 0), (200, 0), (300, 0)))}
! *
""")

script("shapes_text", '''
# Shapes: text widths (was the module TextMetrics). They come from a table the implementor generates from the font,
# so a script cannot know them. What it can pin: no text is no width, the height of a block, and what is refused.

# no characters, no width
Shapes.text_width {"text": "", "size": 38, "bold": true}
> 0
# a width is for one line
Shapes.text_width {"text": "a\\nb", "size": 38, "bold": true}
! *
# every character answers, in both weights, one the table cannot have included
Shapes.text_width {"text": "hello world", "size": 38, "bold": true}
Shapes.text_width {"text": "hello world", "size": 21, "bold": false}
Shapes.text_width {"text": "\\u4e2d", "size": 38, "bold": false}

# a block is lines x size x 1.25 high
Shapes.text_block {"text": "hello", "size": 38, "bold": true}
> {"w": *, "h": 47.5}
Shapes.text_block {"text": "a\\nb", "size": 20, "bold": false}
> {"w": *, "h": 50}
# an empty line is still a line
Shapes.text_block {"text": "a\\n\\nb", "size": 20, "bold": false}
> {"w": *, "h": 75}
Shapes.text_block {"text": "", "size": 20, "bold": false}
> {"w": *, "h": 25}
''')

# ================================================================ Render
ALL_EL = [B1, B2, whole(L3), T4, S5]
EDGY = [whole(line(1, (0, 0), (10, 0), (20, 0), (30, 0))), whole(line(2, (0, 50), (10, 50), (24, 50), (34, 50))),
        whole(line(3, (0, 100), (100, 100), (200, 100), (300, 100), dashed=True)), whole(line(4, (0, 200), (100, 260), (200, 260), (300, 200), kickback=True, color="#11223380"))]
POINTING = [whole(line(1, (0, 0), (100, 0), (200, 0), (300, 0), label="calls"), file="/home/weston/dev/app/src/main.ts"),
            whole(line(2, (0, 100), (100, 100), (200, 100), (300, 100)), file="~/notes & <drafts>.md"),
            whole(line(3, (0, 200), (100, 200), (200, 200), (300, 200), label="plain"))]
def head_svg(edge, fill, paper):   # 09-Dec: page_svg of one plain line 300 long along x, width 6: its edge, the head's filled edge, its stroke, its start, its head
    head = "M280.5 -16.5L297 0L280.5 16.5"
    return (paper + '<g><path ' + edge + ' d="M0 0C100 0 200 0 300 0" stroke-width="12" stroke-dasharray="0 8 289 310"/>'
            '<path ' + fill + ' d="' + head + 'Q280.5 0 268.13 0Q280.5 0 280.5 -16.5Z" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>'
            '<path d="M0 0C100 0 200 0 300 0" fill="none" stroke="#000000" stroke-width="6" stroke-dasharray="297 310" stroke-dashoffset="0"/>'
            '<circle cx="0" cy="0" r="3" fill="#000000"/>'
            '<path d="' + head + '" fill="none" stroke="#000000" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></g>')
def doc_svg(w, h, paper, inside=""):   # +3: Render.document_svg, as specs/render.ts gives it; <inside> is what page_svg adds after the paper
    n = lambda v: json.dumps(v)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n(w)} {n(h)}" width="{n(w)}" height="{n(h)}"><style>.dg-text{{font-family:"DM Sans",sans-serif;white-space:pre}}</style>'
            f'<rect x="0" y="0" width="100%" height="100%" fill="{paper}"/>{inside}</svg>')
EMPTY_SVG = doc_svg(1600, 900, "#ffffff")
script("render", f'''
# Render: elements to SVG markup. A script can compare a string only whole, and the markup is a port of v1
# that the spec does not give character by character: so these prove only that every kind of element and
# every option draws without a bug. The structure (layers, data-id groups) needs a test that can read markup.
# 09-Dec: a line's head (a chevron), its dashes and where its edge runs are pinned in shapes_line_geom (Render takes them from there); that Render draws them,
# and the underline of a label with a file, is checked in the page's own tests (app/e2e), and seen from here only
# where a thumbnail changes (gui_pointers). What the spec gives character by character is pinned at the end: the document of an export.

# an empty page, with and without click targets, paper from css and written in
Render.page_svg {{"elements": [], "targets": false, "paper": null, "hide": null, "hide_label": null}}
Render.page_svg {{"elements": [], "targets": true, "paper": "#ffffff", "hide": null, "hide_label": null}}

# every element type at once: a dashed tinted box with alpha, a labelled line with kickback, a text of two lines, a stroke
Render.page_svg {{"elements": {c(ALL_EL)}, "targets": false, "paper": null, "hide": null, "hide_label": null}}
Render.page_svg {{"elements": {c(ALL_EL)}, "targets": true, "paper": null, "hide": null, "hide_label": null}}
Render.page_svg {{"elements": {c(ALL_EL)}, "targets": false, "paper": "#101010", "hide": null, "hide_label": null}}

# an element left out, a label left out
Render.page_svg {{"elements": {c(ALL_EL)}, "targets": true, "paper": null, "hide": 4, "hide_label": null}}
Render.page_svg {{"elements": {c(ALL_EL)}, "targets": true, "paper": null, "hide": null, "hide_label": 3}}

# a color's alpha (was Color.split_alpha): no alpha byte, ff, 00 and one in between all draw. The opacity is in the markup, which a script cannot read
Render.page_svg {{"elements": {c([box(1, 0, 0, 50, 50, color="#112233"), box(2, 60, 0, 50, 50, color="#112233ff"), box(3, 120, 0, 50, 50, color="#11223300"), box(4, 180, 0, 50, 50, color="#11223380")])}, "targets": false, "paper": null, "hide": null, "hide_label": null}}
# what is not a Hex is refused, not painted
Render.page_svg {{"elements": {c([box(1, 0, 0, 50, 50, color="red")])}, "targets": false, "paper": null, "hide": null, "hide_label": null}}
! *

# boxes of every fill; a box of no size; a line of no length
Render.page_svg {{"elements": {c([box(1, 0, 0, 50, 50, fill="solid"), box(2, 60, 0, 50, 50, fill="tint", radius=60), box(3, 7, 7, 0, 0), whole(line(4, (9, 9), (9, 9), (9, 9), (9, 9), kickback=True, label="x"))])}, "targets": true, "paper": null, "hide": null, "hide_label": null}}

# a line's head and edge (09-Dec): a short line (30), another (34), a dashed one, one with a kickback arrow,
# with the paper from css and written in
Render.page_svg {{"elements": {c(EDGY)}, "targets": false, "paper": null, "hide": null, "hide_label": null}}
Render.page_svg {{"elements": {c(EDGY)}, "targets": true, "paper": "#ffffff", "hide": null, "hide_label": null}}
# 09-Dec (weston's mark): the edge under the head is line_geom's head_edge, filled as well as stroked: in the paper written in, or
# with the classes "halo halo-fill" (the page's css fills it). Given character by character
Render.page_svg {{"elements": {c([whole(line(1, (0, 0), (100, 0), (200, 0), (300, 0)))])}, "targets": false, "paper": "#101010", "hide": null, "hide_label": null}}
> {json.dumps(head_svg('fill="none" stroke="#101010"', 'fill="#101010" stroke="#101010"', '<rect x="0" y="0" width="100%" height="100%" fill="#101010"/>'))}
Render.page_svg {{"elements": {c([whole(line(1, (0, 0), (100, 0), (200, 0), (300, 0)))])}, "targets": false, "paper": null, "hide": null, "hide_label": null}}
> {json.dumps(head_svg('class="halo"', 'class="halo halo-fill"', '<rect class="page" x="0" y="0" width="100%" height="100%"/>'))}

# +3: lines that point at a file: with a label of its own, with none (the label is the file's name), and its label left out
Render.page_svg {{"elements": {c(POINTING)}, "targets": false, "paper": null, "hide": null, "hide_label": null}}
Render.page_svg {{"elements": {c(POINTING)}, "targets": true, "paper": null, "hide": null, "hide_label": null}}
Render.page_svg {{"elements": {c(POINTING)}, "targets": true, "paper": "#ffffff", "hide": null, "hide_label": 2}}
# a line without file is not a whole line
Render.page_svg {{"elements": {c([line(1, (0, 0), (100, 0), (200, 0), (300, 0))])}, "targets": false, "paper": null, "hide": null, "hide_label": null}}
! *

# +3: document_svg, the whole SVG document of an export. An empty page is given character by character
Render.document_svg {{"elements": [], "w": 1600, "h": 900, "paper": "#ffffff"}}
> {json.dumps(doc_svg(1600, 900, "#ffffff"))}
Render.document_svg {{"elements": [], "w": 800, "h": 450.5, "paper": "#10101080"}}
> {json.dumps(doc_svg(800, 450.5, "#10101080"))}
# with elements it answers (it is page_svg inside)
Render.document_svg {{"elements": {c(ALL_EL + [dict(POINTING[0], id=6), dict(POINTING[1], id=7)])}, "w": 1600, "h": 900, "paper": "#ffffff"}}
# refused: an element that is not whole, a page of no size, a paper that is not a Hex (an export has no css to take it from)
Render.document_svg {{"elements": {c([box(1, 0, 0, 50, 50, color="red")])}, "w": 1600, "h": 900, "paper": "#ffffff"}}
! *
Render.document_svg {{"elements": [], "w": 0, "h": 900, "paper": "#ffffff"}}
! *
Render.document_svg {{"elements": [], "w": 1600, "h": -1, "paper": "#ffffff"}}
! *
Render.document_svg {{"elements": [], "w": 1600, "h": 900, "paper": null}}
! *
Render.document_svg {{"elements": [], "w": 1600, "h": 900, "paper": "white"}}
! *
''')

# ================================================================ Format
EMPTY_FILE = file_of(BW_STATE)
script("format_problem", f'''
# Format.problem: why a value is not a diagram, in words for the user; null when it is one

# a new diagram as this version writes it, and a version 1 file
Format.problem {{"file": {c(EMPTY_FILE)}}}
> null
Format.problem {{"file": {c(file_of(TWO_STATE))}}}
> null
Format.problem {{"file": {c(V1_MIN)}}}
> null

# not a diagrammer file: not an object, no format, another format, no version, a version that is no number from 1 up
Format.problem {{"file": {c({"hello": 1})}}}
> "not a diagrammer file"
Format.problem {{"file": [1, 2, 3]}}
> "not a diagrammer file"
Format.problem {{"file": 7}}
> "not a diagrammer file"
Format.problem {{"file": "diagrammer"}}
> "not a diagrammer file"
Format.problem {{"file": null}}
> "not a diagrammer file"
Format.problem {{"file": {c(dict(EMPTY_FILE, format="sketch"))}}}
> "not a diagrammer file"
Format.problem {{"file": {c({k: v for k, v in EMPTY_FILE.items() if k != "version"})}}}
> "not a diagrammer file"
Format.problem {{"file": {c(dict(EMPTY_FILE, version=0))}}}
> "not a diagrammer file"
Format.problem {{"file": {c(dict(EMPTY_FILE, version="2"))}}}
> "not a diagrammer file"

# a newer version says which; that comes before a look at its snapshots
Format.problem {{"file": {c(V3)}}}
> "version 3 is newer than this diagrammer"
Format.problem {{"file": {c(dict(EMPTY_FILE, version=12))}}}
> "version 12 is newer than this diagrammer"

# no snapshots: missing, not a list, empty
Format.problem {{"file": {c(dict(EMPTY_FILE, snapshots=[]))}}}
> "no snapshots"
Format.problem {{"file": {c({k: v for k, v in EMPTY_FILE.items() if k != "snapshots"})}}}
> "no snapshots"
Format.problem {{"file": {c(dict(EMPTY_FILE, snapshots={"0": []}))}}}
> "no snapshots"
Format.problem {{"file": {c({"format": "diagrammer", "version": 1, "snapshots": []})}}}
> "no snapshots"

# an element without something it must have: which snapshot, which element (places from 0), which type, which field
Format.problem {{"file": {c(BROKEN)}}}
> "snapshot 1, element 2: a box without w"
Format.problem {{"file": {c({"format": "diagrammer", "version": 1, "snapshots": [{"name": "a", "elements": [{"type": "line", "id": 1, "p0": P(0, 0), "c1": P(1, 1), "c2": P(2, 2), "color": "#000000"}]}]})}}}
> "snapshot 0, element 0: a line without p3"
Format.problem {{"file": {c({"format": "diagrammer", "version": 1, "snapshots": [{"name": "a", "elements": [{"type": "text", "id": 1, "x": 0, "y": 0, "text": "a"}, {"type": "text", "id": 2, "x": 0, "y": 0}]}]})}}}
> "snapshot 0, element 1: a text without text"
Format.problem {{"file": {c({"format": "diagrammer", "version": 1, "snapshots": [{"name": "a", "elements": [{"type": "brush", "id": 1, "color": "#000000"}]}]})}}}
> "snapshot 0, element 0: a brush without points"
# the id comes first
Format.problem {{"file": {c({"format": "diagrammer", "version": 1, "snapshots": [{"name": "a", "elements": [{"type": "box", "y": 0, "h": 5}]}]})}}}
> "snapshot 0, element 0: a box without id"
# the first element that is wrong is the one named
Format.problem {{"file": {c({"format": "diagrammer", "version": 1, "snapshots": [{"name": "a", "elements": []}, {"name": "b", "elements": [{"type": "box", "id": 1, "x": 0, "y": 0, "w": 1}, {"type": "box", "id": 2}]}]})}}}
> "snapshot 1, element 0: a box without h"
''')
V1_COUNT = {"format": "diagrammer", "version": 1, "snapCounter": 7, "nextId": 40, "palette": ["#437162"], "current": 5, "snapshots": [
    {"name": "only", "elements": [{"type": "brush", "id": 12, "points": [[1, 2]], "color": "#437162", "width": 3}]}]}
script("format_decode", f'''
# Format.decode: a file's value to a document

# version 2 is read as it is
Format.decode {{"file": {c(EMPTY_FILE)}}}
> {c(BW_STATE)}
Format.decode {{"file": {c(file_of(TWO_STATE))}}}
> {c(TWO_STATE)}

# version 1 (fixtures/v1_minimal.json, here in line). What it proves, in order:
#   ids of snapshots are their places and current is that place; the page is 1600 x 900;
#   a missing palette is black and white; a missing snapCounter is the number of snapshots;
#   a missing nextId is one more than the largest id (3);
#   a box without width, fill, radius, dashed gets 6, "none", 6, false; a text without size, bold gets 38, true;
#   a line without kickback, dashed gets false, false; labelOff is label_off;
#   a line in two curves is one: c1 = p0 + 2 x (c1 - p0) = (20, 10), c2 = p3 + 2 x (c4 - p3) = (80, 30)
Format.decode {{"file": {c(V1_MIN)}}}
> {c(V1_MIN_STATE)}

# version 1 that has its counters and palette keeps them; a current past the last snapshot is the last
Format.decode {{"file": {c(V1_COUNT)}}}
> {{"palette": ["#437162"], "snapshots": {{"order": [0], "names": {{"0": "only"}}, "current": 0, "counter": 7}},
> "elements": {{"by_snapshot": {{"0": [{c(brush(12, [[1, 2]], color="#437162", width=3))}]}}, "next_id": 40}}}}
# no elements at all: ids start at 1; no current: the first
Format.decode {{"file": {c({"format": "diagrammer", "version": 1, "snapshots": [{"name": "a", "elements": []}, {"name": "b", "elements": []}]})}}}
> {{"snapshots": {{"order": [0, 1], "current": 0, "counter": 2}}, "elements": {{"by_snapshot": {{"0": [], "1": []}}, "next_id": 1}}}}

# what is not a diagram is refused
Format.decode {{"file": {c({"hello": 1})}}}
! *
Format.decode {{"file": {c(V3)}}}
! *
Format.decode {{"file": {c(BROKEN)}}}
! *
''')
script("format_encode", f'''
# Format.encode: the exact text of a version 2 file: JSON indented by one space, the keys in their order, a line break at the end

# an empty diagram (this text is fixtures/empty_v2.json)
Format.encode {{"state": {c(BW_STATE)}}}
> {json.dumps(NEW_TEXT)}

# snapshots in row order with their ids and names, elements in the order added with the keys of their type,
# current, snap_counter and next_id from the document (fixtures/two_snapshots.json is this text as the core wrote it:
# without the from_box and to_box of its line, which are null here)
Format.encode {{"state": {c(TWO_FREE)}}}
> {json.dumps(text_of(file_of(TWO_FREE)))}

# the row order decides, not the ids: a row of 4 then 1
Format.encode {{"state": {c({"page": PAGE, "palette": ["#000000"], "snapshots": {"order": [4, 1], "names": {"1": "before", "4": "after"}, "current": 1, "counter": 5, "files": {}}, "elements": {"by_snapshot": {"1": [], "4": []}, "next_id": 1}})}}}
> {json.dumps(text_of({"format": "diagrammer", "version": 2, "page": PAGE, "palette": ["#000000"], "current": 1, "snap_counter": 5, "next_id": 1, "snapshots": [{"id": 4, "name": "after", "elements": []}, {"id": 1, "name": "before", "elements": []}]}))}
''')

# ================================================================ Doc
DL = whole(line(2, (0, 0), (98.2, 49.1), (196.4, 98.2), (294.6, 147.3)), None, 1)
script("doc_elements", f'''
# Doc: the verbs on the elements of the current snapshot

# add_box, with what a new box starts with
Doc.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#000000"}}
Doc.elements
> [{c(box(1, 100, 100, 200, 100))}]
Doc.last_added
> [1]

# add_line is straight: its control points at the thirds. 09-Dec: p3, put on the box's right edge, is on the box and is seated:
# the line crosses the box and leaves it there, so p3 goes 6 back inside along the line, (-5.4, -2.7) to one decimal
Doc.add_line {{"p0": {c(P(0, 0))}, "p3": {c(P(300, 150))}, "color": "#000000"}}
Doc.elements
> [{{"id": 1}}, {c(DL)}]

# add_text; add_brush simplifies the stroke
Doc.add_text {{"at": {c(P(120, 300))}, "text": "hello", "color": "#437162"}}
Doc.add_brush {{"points": [[0, 0], [1, 0], [2, 0], [10, 0]], "color": "#ffffff"}}
Doc.elements
> [{{"id": 1}}, {{"id": 2}}, {c(text(3, 120, 300, "hello", color="#437162"))}, {c(brush(4, [[0, 0], [2, 0], [10, 0]], color="#ffffff"))}]
Doc.last_added
> [4]
Doc.type_of {{"id": 1}}
> "box"
Doc.type_of {{"id": 2}}
> "line"
Doc.type_of {{"id": 3}}
> "text"
Doc.type_of {{"id": 4}}
> "brush"
Doc.has_element {{"id": 4}}
> true
Doc.has_element {{"id": 5}}
> false

# move shifts every one named, and only those
Doc.move {{"ids": [1, 2], "dx": 10, "dy": -5}}
Doc.elements
> [{c(box(1, 110, 95, 200, 100))}, {c(line(2, (10, -5), (108.2, 44.1), (206.4, 93.2), (304.6, 142.3)))}, {{"id": 3, "x": 120, "y": 300}}, {{"id": 4, "points": [[0, 0], [2, 0], [10, 0]]}}]

# resize_box gives the box a rect (+2: the line's p3 was 5.4 inside the box's right edge, near half way down: it is 5.4 inside it still,
# and as far down in proportion, at 44.6, 28.4)
Doc.resize_box {{"id": 1, "rect": {c(R(0, 0, 50, 60))}}}
Doc.elements
> [{c(box(1, 0, 0, 50, 60))}, ...]

# set_line_point: an end carries its control point, a control point moves alone
Doc.set_line_point {{"id": 2, "point": "p0", "to": {c(P(0, 0))}}}
Doc.set_line_point {{"id": 2, "point": "c2", "to": {c(P(7, 8))}}}
Doc.elements
> [*, {c(whole(line(2, (0, 0), (98.2, 49.1), (7, 8), (44.6, 28.4)), 1, 1))}, ...]

# set_text changes the text
Doc.set_text {{"id": 3, "text": "world"}}
Doc.elements
> [*, *, {{"id": 3, "type": "text", "text": "world", "x": 120, "y": 300}}, *]

# remove takes them out; the others keep their order
Doc.remove {{"ids": [1, 4]}}
Doc.elements
> [{{"id": 2}}, {{"id": 3}}]

# set_text with nothing in it removes the text
Doc.set_text {{"id": 3, "text": "  "}}
Doc.elements
> [{{"id": 2}}]
Doc.has_element {{"id": 3}}
> false
''')
script("doc_refusals", f'''
# Doc: what the verbs refuse

Doc.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#000000"}}
Doc.add_line {{"p0": {c(P(0, 0))}, "p3": {c(P(300, 150))}, "color": "#000000"}}
Doc.add_text {{"at": {c(P(120, 300))}, "text": "hello", "color": "#000000"}}

# adding: a negative size, no text, no points
Doc.add_box {{"rect": {c(R(0, 0, -5, 5))}, "color": "#000000"}}
! *
Doc.add_text {{"at": {c(P(0, 0))}, "text": " ", "color": "#000000"}}
! *
Doc.add_brush {{"points": [], "color": "#000000"}}
! *

# move and remove: an id that is not in the current snapshot, and no ids at all
Doc.move {{"ids": [1, 9], "dx": 1, "dy": 1}}
! *
Doc.move {{"ids": [], "dx": 1, "dy": 1}}
! *
Doc.remove {{"ids": [9]}}
! *
Doc.remove {{"ids": []}}
! *

# each verb for one type refuses the others
Doc.resize_box {{"id": 2, "rect": {c(R(0, 0, 5, 5))}}}
! *
Doc.resize_box {{"id": 9, "rect": {c(R(0, 0, 5, 5))}}}
! *
Doc.resize_box {{"id": 1, "rect": {c(R(0, 0, -5, 5))}}}
! *
Doc.set_line_point {{"id": 1, "point": "p0", "to": {c(P(0, 0))}}}
! *
Doc.set_line_point {{"id": 9, "point": "p0", "to": {c(P(0, 0))}}}
! *
Doc.set_text {{"id": 1, "text": "x"}}
! *
Doc.set_text {{"id": 9, "text": "x"}}
! *
Doc.type_of {{"id": 9}}
! *
Doc.select_snapshot {{"id": 9}}
! *
Doc.elements_of {{"snapshot": 9}}
! *

# a box may be resized to no size
Doc.resize_box {{"id": 1, "rect": {c(R(5, 5, 0, 0))}}}
Doc.elements
> [{c(box(1, 5, 5, 0, 0))}, {{"id": 2}}, {{"id": 3}}]
''')
script("doc_snapshots", f'''
# Doc: snapshots hold their own elements

Doc.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#000000"}}
Doc.add_text {{"at": {c(P(120, 300))}, "text": "hello", "color": "#000000"}}
Doc.snapshots
> [{{"id": 0, "name": "snapshot_0"}}]
Doc.current_snapshot
> 0

# new_snapshot: last in the row, current, with a copy of the elements, ids kept
Doc.new_snapshot
Doc.snapshots
> [{{"id": 0, "name": "snapshot_0"}}, {{"id": 1, "name": "snapshot_1"}}]
Doc.current_snapshot
> 1
Doc.has_snapshot {{"id": 1}}
> true
Doc.has_snapshot {{"id": 2}}
> false
Doc.elements
> [{c(box(1, 100, 100, 200, 100))}, {c(text(2, 120, 300, "hello"))}]

# a verb works on the current snapshot only
Doc.move {{"ids": [1], "dx": 0, "dy": 300}}
Doc.remove {{"ids": [2]}}
Doc.add_box {{"rect": {c(R(0, 0, 10, 10))}, "color": "#000000"}}
Doc.elements
> [{c(box(1, 100, 400, 200, 100))}, {c(box(3, 0, 0, 10, 10))}]
Doc.elements_of {{"snapshot": 0}}
> [{c(box(1, 100, 100, 200, 100))}, {c(text(2, 120, 300, "hello"))}]

# select_snapshot: the other one is the current one, as it was left
Doc.select_snapshot {{"id": 0}}
Doc.current_snapshot
> 0
Doc.elements
> [{c(box(1, 100, 100, 200, 100))}, {c(text(2, 120, 300, "hello"))}]
Doc.has_element {{"id": 3}}
> false
Doc.elements_of {{"snapshot": 1}}
> [{{"id": 1, "y": 400}}, {{"id": 3}}]

# a snapshot made from this one copies this one, and ids go on from the diagram's counter
Doc.new_snapshot
Doc.current_snapshot
> 2
Doc.elements
> [{{"id": 1, "y": 100}}, {{"id": 2}}]
Doc.add_box {{"rect": {c(R(0, 0, 10, 10))}, "color": "#000000"}}
Doc.last_added
> [4]
''')
BAD_STATE = json.loads(json.dumps(TWO_FREE)); BAD_STATE["elements"]["by_snapshot"]["2"] = []
BAD_STATE2 = json.loads(json.dumps(TWO_FREE)); del BAD_STATE2["elements"]["by_snapshot"]["1"]
script("doc_state", f'''
# Doc: the whole document as one value, which is what undo restores and a file holds

# a new document: one empty snapshot, the starting palette, a 1600 x 900 page, ids from 1
Doc.get_state
> {c(NEW_STATE)}
Doc.page
> {c(PAGE)}
Doc.palette
> {c(START_PALETTE)}

# set_state: the document is exactly that, and get_state gives it back
Doc.set_state {{"state": {c(TWO_FREE)}}}
Doc.get_state
> {c(TWO_FREE)}
Doc.current_snapshot
> 1
Doc.snapshots
> [{{"id": 0, "name": "snapshot_0"}}, {{"id": 1, "name": "after"}}]
Doc.palette
> ["#000000", "#ffffff", "#11223380"]
Doc.elements
> [{c(B1b)}, {c(T4)}]
Doc.elements_of {{"snapshot": 0}}
> [{c(B1)}, {c(B2)}, {c(L3)}, {c(T4)}, {c(S5)}]

# what is added next takes the document's counters
Doc.add_box {{"rect": {c(R(0, 0, 10, 10))}, "color": "#000000"}}
Doc.last_added
> [6]
Doc.new_snapshot
Doc.snapshots
> [*, *, {{"id": 2, "name": "snapshot_2"}}]

# set_state refuses elements for a snapshot the row does not have, and a row's snapshot without elements
Doc.set_state {{"state": {c(BAD_STATE)}}}
! *
Doc.set_state {{"state": {c(BAD_STATE2)}}}
! *

# reset: a new document again
Doc.reset
Doc.get_state
> {c(NEW_STATE)}
Doc.add_box {{"rect": {c(R(0, 0, 10, 10))}, "color": "#000000"}}
Doc.last_added
> [1]
''')
script("doc_marquee", f'''
# Doc.ids_touching: what a marquee selects in the current snapshot, in the order added

Doc.set_state {{"state": {c(dict(TWO_FREE, snapshots=dict(TWO_FREE["snapshots"], current=0)))}}}

# all round everything
Doc.ids_touching {{"rect": {c(R(0, 0, 1600, 900))}}}
> [1, 2, 3, 4, 5]
# across the edge of the first box only
Doc.ids_touching {{"rect": {c(R(90, 90, 50, 50))}}}
> [1]
# wholly inside the first box: not the box
Doc.ids_touching {{"rect": {c(R(150, 120, 20, 20))}}}
> []
# over the line between the boxes and into the second box's edge
Doc.ids_touching {{"rect": {c(R(400, 140, 110, 20))}}}
> [2, 3]
# on empty paper
Doc.ids_touching {{"rect": {c(R(1000, 700, 50, 50))}}}
> []
# only the current snapshot counts: the other one has the first box lower down
Doc.select_snapshot {{"id": 1}}
Doc.ids_touching {{"rect": {c(R(90, 90, 50, 50))}}}
> []
Doc.ids_touching {{"rect": {c(R(90, 420, 30, 30))}}}
> [1]
# the text of two lines above it is 95 high: a marquee over the gap between them takes both
Doc.ids_touching {{"rect": {c(R(90, 390, 50, 50))}}}
> [1, 4]
''')


# ---- what the modules under Doc tested before they were Doc's own (Elements, Snapshots, Palette; Color.is_hex)
EB = box(1, 10, 20, 100, 50, color="#112233")
ET = text(2, 5, 6, "hi", color="#437162")
EL = line(3, (10, 20), (16.7, 22), (23.3, 24), (30, 26))   # 10-Dec: p0 snapped onto the box (doc_add)
ES = brush(4, [[1, 2], [3, 4]], color="#ffffff")
script("doc_add", f'''
# Doc: adding, and what a new element starts with (was Elements: add_*, of, get, has, last_added)

# a new diagram has one snapshot, 0, with nothing in it
Doc.elements
> []
Doc.last_added
> []
Doc.get_state
> {{"elements": {{"by_snapshot": {{"0": []}}, "next_id": 1}}}}

# a box: width 6, radius 6, no fill, not dashed; ids start at 1
Doc.add_box {{"rect": {c(R(10, 20, 100, 50))}, "color": "#112233"}}
Doc.last_added
> [1]
Doc.elements
> [{c(EB)}]

# a text: size 38, bold, its top left where it was put
Doc.add_text {{"at": {c(P(5, 6))}, "text": "hi", "color": "#437162"}}
Doc.elements
> [*, {c(ET)}]

# a line: width 6, no kickback, not dashed, no label (and straight: its control points at the thirds). 09-Dec: its p3 is 20 above
# the box, in reach, so it is seated on the box's top side: square down into it (the line runs past the box), 6 in, and straight to there.
# 10-Dec (snapping on start point): p0, 22.4 from the box's corner, is on it too and snaps onto its outline: the corner (10, 20)
Doc.add_line {{"p0": {c(P(0, 0))}, "p3": {c(P(30, 0))}, "color": "#000000"}}
Doc.elements
> [*, *, {c(EL)}]

# a brush stroke: width 6, its points as given (these are more than 1.5 apart)
Doc.add_brush {{"points": [[1, 2], [3, 4]], "color": "#ffffff"}}
Doc.last_added
> [4]

# they are kept in the order added, and the counter is one past the last id
Doc.elements
> [{c(EB)}, {c(ET)}, {c(EL)}, {c(ES)}]
Doc.get_state
> {{"elements": {{"next_id": 5}}}}
Doc.has_element {{"id": 4}}
> true
Doc.has_element {{"id": 5}}
> false
Doc.has_snapshot {{"id": 9}}
> false

# a box of no size and a line of no length are taken (the page does not send them). The line's p3 is in reach of the box of no size,
# and seated on it: on its point
Doc.add_box {{"rect": {c(R(7, 7, 0, 0))}, "color": "#000000"}}
Doc.add_line {{"p0": {c(P(9, 9))}, "p3": {c(P(9, 9))}, "color": "#000000"}}
Doc.last_added
> [6]
Doc.elements
> [*, *, *, *, {c(box(5, 7, 7, 0, 0))}, {c(line(6, (9, 9), (8.3, 8.3), (7.7, 7.7), (7, 7)))}]
''')
script("doc_add_refusals", f'''
# Doc: what adding and reading refuse (was Elements). Nothing refused uses up an id.
# (Elements also refused a snapshot that is not there: Doc's verbs name none, they work on the current one)

Doc.add_box {{"rect": {c(R(0, 0, -1, 5))}, "color": "#000000"}}
! *
Doc.add_box {{"rect": {c(R(0, 0, 5, -1))}, "color": "#000000"}}
! *
Doc.add_text {{"at": {c(P(0, 0))}, "text": "", "color": "#000000"}}
! *
Doc.add_text {{"at": {c(P(0, 0))}, "text": "  \\n ", "color": "#000000"}}
! *
Doc.add_brush {{"points": [], "color": "#000000"}}
! *
Doc.elements_of {{"snapshot": 9}}
! *
Doc.type_of {{"id": 1}}
! *

# after all that the first element still gets id 1
Doc.add_box {{"rect": {c(R(0, 0, 1, 1))}, "color": "#000000"}}
Doc.last_added
> [1]
''')
EB_moved = dict(EB, x=11)
script("doc_change", f'''
# Doc: a changed element keeps its place, a new snapshot is a copy, remove is of one snapshot (was Elements: replace, copy_snapshot, remove)

Doc.add_box {{"rect": {c(R(10, 20, 100, 50))}, "color": "#112233"}}
Doc.add_text {{"at": {c(P(5, 6))}, "text": "hi", "color": "#437162"}}
Doc.add_brush {{"points": [[1, 2], [3, 4]], "color": "#ffffff"}}

# a change: the element with that id is the new one, and it keeps its place in the order
Doc.move {{"ids": [1], "dx": 1, "dy": 0}}
Doc.elements
> [{c(EB_moved)}, {{"id": 2, "type": "text"}}, {{"id": 3, "type": "brush"}}]

# new_snapshot: every element, ids and order kept
Doc.new_snapshot
Doc.elements
> [{c(EB_moved)}, {{"id": 2, "type": "text"}}, {{"id": 3, "type": "brush"}}]
# it is a copy: a change of one is not a change of the other
Doc.move {{"ids": [1], "dx": -1, "dy": 0}}
Doc.elements_of {{"snapshot": 0}}
> [{c(EB_moved)}, *, *]
Doc.elements
> [{c(EB)}, *, *]

# remove: only from the current snapshot; an id is never used again
Doc.remove {{"ids": [1, 3]}}
Doc.elements
> [{{"id": 2, "type": "text"}}]
Doc.elements_of {{"snapshot": 0}}
> [{{"id": 1}}, {{"id": 2}}, {{"id": 3}}]
Doc.add_box {{"rect": {c(R(0, 0, 1, 1))}, "color": "#000000"}}
Doc.last_added
> [4]
# remove refuses an id that is not in the current snapshot, though the other one still has it
Doc.remove {{"ids": [1]}}
! *
Doc.elements_of {{"snapshot": 0}}
> [{{"id": 1}}, {{"id": 2}}, {{"id": 3}}]
''')
def state_of(row, els, palette=("#000000", "#ffffff")):
    return {"page": PAGE, "palette": list(palette), "snapshots": row, "elements": els}
ROW1 = {"order": [0], "names": {"0": "a"}, "current": 0, "counter": 1, "files": {}}
ALL_OK = {"by_snapshot": {"0": [EB, ET], "3": [EB, ES]}, "next_id": 9}
ROW_03 = {"order": [0, 3], "names": {"0": "a", "3": "b"}, "current": 3, "counter": 4, "files": {}}
def bad_els(els, next_id): return c(state_of(ROW1, {"by_snapshot": {"0": els}, "next_id": next_id}))
script("doc_set_state_elements", f'''
# Doc.set_state: the elements of every snapshot at once, checked (was Elements.set_all)

Doc.add_box {{"rect": {c(R(0, 0, 1, 1))}, "color": "#000000"}}

# a good value is taken as it is; last_added is forgotten
Doc.set_state {{"state": {c(state_of(ROW_03, ALL_OK))}}}
Doc.get_state
> {{"elements": {c(ALL_OK)}}}
Doc.last_added
> []
Doc.elements
> [{c(EB)}, {c(ES)}]
# the next id is the one given
Doc.add_box {{"rect": {c(R(0, 0, 1, 1))}, "color": "#000000"}}
Doc.last_added
> [9]

# refused: an id twice in one snapshot (the same id in two snapshots is how a copied snapshot is)
Doc.set_state {{"state": {bad_els([EB, dict(ET, id=1)], 9)}}}
! *
# refused: an id that is not below next_id
Doc.set_state {{"state": {bad_els([EB, ET], 2)}}}
! *
# refused: half an element, and an unknown type
Doc.set_state {{"state": {bad_els([{"id": 1, "type": "box", "x": 0, "y": 0}], 2)}}}
! *
Doc.set_state {{"state": {bad_els([{"id": 1, "type": "circle", "x": 0, "y": 0}], 2)}}}
! *
# the same row with good elements is taken: only the elements were wrong
Doc.set_state {{"state": {bad_els([EB, ET], 9)}}}
Doc.elements
> [{c(EB)}, {c(ET)}]
''')
script("doc_snapshot_row", '''
# Doc: the row of snapshots, the names, and which one is current (was Snapshots: add, select, list, current, has, get_all)

# a new diagram has one snapshot, and it is current
Doc.snapshots
> [{"id": 0, "name": "snapshot_0"}]
Doc.current_snapshot
> 0
Doc.has_snapshot {"id": 0}
> true
Doc.has_snapshot {"id": 1}
> false
Doc.get_state
> {"snapshots": {"order": [0], "names": {"0": "snapshot_0"}, "current": 0, "counter": 1}}

# new_snapshot: last in the row, named by the counter, and current
Doc.new_snapshot
Doc.new_snapshot
Doc.snapshots
> [{"id": 0, "name": "snapshot_0"}, {"id": 1, "name": "snapshot_1"}, {"id": 2, "name": "snapshot_2"}]
Doc.current_snapshot
> 2
Doc.get_state
> {"snapshots": {"order": [0, 1, 2], "current": 2, "counter": 3}}

# select_snapshot: another becomes current; one that is not there is refused
Doc.select_snapshot {"id": 0}
Doc.current_snapshot
> 0
Doc.select_snapshot {"id": 7}
! *
Doc.current_snapshot
> 0
''')
ROW_41 = {"order": [4, 1], "names": {"1": "before", "4": "after"}, "current": 1, "counter": 5, "files": {}}
def bad_row(order, names, current, counter):   # elements for exactly the ids of the order: only the row is wrong
    return c(state_of({"order": order, "names": names, "current": current, "counter": counter, "files": {}}, {"by_snapshot": {str(i): [] for i in order}, "next_id": 1}))
script("doc_set_state_row", f'''
# Doc.set_state: a whole row of snapshots, checked (was Snapshots.set_all)

# a good row is taken as it is: any order, any names, ids need not be 0..n
Doc.set_state {{"state": {c(state_of(ROW_41, {"by_snapshot": {"1": [], "4": []}, "next_id": 1}))}}}
Doc.get_state
> {{"snapshots": {c(ROW_41)}}}
Doc.snapshots
> [{{"id": 4, "name": "after"}}, {{"id": 1, "name": "before"}}]
Doc.current_snapshot
> 1

# the next one added takes the counter's id
Doc.new_snapshot
Doc.snapshots
> [{{"id": 4, "name": "after"}}, {{"id": 1, "name": "before"}}, {{"id": 5, "name": "snapshot_5"}}]

# refused: no snapshot at all
Doc.set_state {{"state": {bad_row([], {}, 0, 1)}}}
! *
# refused: an id twice
Doc.set_state {{"state": {bad_row([0, 0], {"0": "a"}, 0, 1)}}}
! *
# refused: a name too few, a name too many
Doc.set_state {{"state": {bad_row([0, 1], {"0": "a"}, 0, 2)}}}
! *
Doc.set_state {{"state": {bad_row([0], {"0": "a", "1": "b"}, 0, 2)}}}
! *
# refused: a current that is not in the row
Doc.set_state {{"state": {bad_row([0, 1], {"0": "a", "1": "b"}, 2, 3)}}}
! *
# refused: an id that is not below the counter
Doc.set_state {{"state": {bad_row([0, 1], {"0": "a", "1": "b"}, 0, 1)}}}
! *
# nothing changed when it was refused
Doc.snapshots
> [{{"id": 4, "name": "after"}}, {{"id": 1, "name": "before"}}, {{"id": 5, "name": "snapshot_5"}}]
''')
def pal(colors): return c(dict(NEW_STATE, palette=colors))
script("doc_palette", f'''
# Doc: the palette: its colors in order, never empty (was Palette), and what a Hex is (was Color.is_hex)

# the starting palette: black and white first, as they were, then gray, five hues and two light ones for filling; ten, one for each color key
Doc.palette
> {c(START_PALETTE)}
# every one of them is a Hex (set_state takes them)
Doc.set_state {{"state": {pal(START_PALETTE)}}}
Doc.palette
> {c(START_PALETTE)}

# set_state replaces them, order kept, alpha allowed
Doc.set_state {{"state": {pal(["#437162", "#00193999", "#000000"])}}}
Doc.palette
> ["#437162", "#00193999", "#000000"]

# an empty palette is refused
Doc.set_state {{"state": {pal([])}}}
! *
# and so is anything that is not a Hex: "#" and 6 or 8 lowercase hex digits
Doc.set_state {{"state": {pal(["#437162", "green"])}}}
! *
Doc.set_state {{"state": {pal(["#FFFFFF"])}}}
! *
Doc.set_state {{"state": {pal(["#AABBCC"])}}}
! *
Doc.set_state {{"state": {pal(["#abc"])}}}
! *
Doc.set_state {{"state": {pal(["#aabbccd"])}}}
! *
Doc.set_state {{"state": {pal(["aabbcc"])}}}
! *
Doc.set_state {{"state": {pal(["#aabbcg"])}}}
! *
Doc.set_state {{"state": {pal([""])}}}
! *
Doc.palette
> ["#437162", "#00193999", "#000000"]

# 6 digits and 8 digits are each a Hex
Doc.set_state {{"state": {pal(["#aabbcc"])}}}
Doc.set_state {{"state": {pal(["#aabbcc80"])}}}
Doc.palette
> ["#aabbcc80"]
''')

# ================================================================ Vsj
VB = box(1, 100, 100, 200, 100)
script("vsj_standard", f'''
# Vsj: the standard protos: a base and a working copy, and the patch between them

# nothing has changed yet
Vsj.get_diff
> []
Vsj.get_full_vsj
> {{"file": {{"name": null, "path": null, "dirty": false}}, "history": {{"can_undo": false, "can_redo": false, "undo_label": "", "redo_label": ""}},
> "snapshots": {{"order": [], "current": 0, "by_id": {{}}}}, "palette": {{"colors": [], "current": "#000000"}}, "tools": {{"tool": "move"}},
> "canvas": {{"w": 1600, "h": 900, "order": [], "elements": {{}}, "selected": []}}, "diagrams": {{"dir": "", "files": []}}, "notif": {{"n": 0, "text": "", "kind": "info"}}}}

# is_event_allowed: an event that is in an _events array, and one that is in none.
# (no event of the core is ever switched off, so this is the only place the proto can be seen to say no)
Vsj.is_event_allowed {{"event_name": "undo"}}
> true
Vsj.is_event_allowed {{"event_name": "add_box"}}
> true
Vsj.is_event_allowed {{"event_name": "load_diagram"}}
> true
Vsj.is_event_allowed {{"event_name": "select_snapshot"}}
> true
Vsj.is_event_allowed {{"event_name": "take_tool"}}
> true
Vsj.is_event_allowed {{"event_name": "pick_color"}}
> true
Vsj.is_event_allowed {{"event_name": "launch_rocket"}}
> false
Vsj.is_event_allowed {{"event_name": ""}}
> false
Vsj.is_event_allowed {{"event_name": "_events"}}
> false

# a change shows in the working copy and in the diff, until it is settled
Vsj.show_tool {{"tool": "box"}}
Vsj.get_full_vsj
> {{"tools": {{"tool": "box"}}}}
Vsj.get_diff
> [{{"op": "replace", "path": "/tools/tool", "value": "box"}}]
Vsj.get_diff
> [{{"op": "replace", "path": "/tools/tool", "value": "box"}}]
Vsj.settle_diff
Vsj.get_diff
> []
Vsj.get_full_vsj
> {{"tools": {{"tool": "box"}}}}

# discard_diff: the working copy is the base again
Vsj.show_tool {{"tool": "line"}}
Vsj.notify {{"text": "gone", "kind": "danger"}}
Vsj.discard_diff
Vsj.get_diff
> []
Vsj.get_full_vsj
> {{"tools": {{"tool": "box"}}, "notif": {{"n": 0, "text": "", "kind": "info"}}}}

# a change back to what the base has is no change
Vsj.show_tool {{"tool": "line"}}
Vsj.show_tool {{"tool": "box"}}
Vsj.get_diff
> []
''')
script("vsj_show", f'''
# Vsj: what each show_* sets, and the patch it makes (settled after each block)

# show_file: the name is the last part of the path without ".json"
Vsj.show_file {{"path": "/home/me/diagrams/my diagram.json", "dirty": true}}
Vsj.get_diff
> [{{"op": "replace", "path": "/file/name", "value": "my diagram"}}, {{"op": "replace", "path": "/file/path", "value": "/home/me/diagrams/my diagram.json"}}, {{"op": "replace", "path": "/file/dirty", "value": true}}]
Vsj.settle_diff
Vsj.show_file {{"path": null, "dirty": false}}
Vsj.get_full_vsj
> {{"file": {{"name": null, "path": null, "dirty": false}}}}
Vsj.settle_diff

# show_history: its four members
Vsj.show_history {{"can_undo": true, "can_redo": false, "undo_label": "add box", "redo_label": ""}}
Vsj.get_diff
> [{{"op": "replace", "path": "/history/can_undo", "value": true}}, {{"op": "replace", "path": "/history/undo_label", "value": "add box"}}]
Vsj.settle_diff

# show_snapshots: order, current, and name and picture of each by its id
Vsj.show_snapshots {{"order": [0, 1], "current": 1, "names": {{"0": "a", "1": "b"}}, "svgs": {{"0": "<g/>", "1": "<path/>"}}, "files": {{}}}}
Vsj.get_diff
> [{{"op": "replace", "path": "/snapshots/order", "value": [0, 1]}}, {{"op": "replace", "path": "/snapshots/current", "value": 1}},
> {{"op": "add", "path": "/snapshots/by_id/0", "value": {{"name": "a", "svg": "<g/>"}}}}, {{"op": "add", "path": "/snapshots/by_id/1", "value": {{"name": "b", "svg": "<path/>"}}}}]
Vsj.settle_diff
# one picture changes: one small patch
Vsj.show_snapshots {{"order": [0, 1], "current": 1, "names": {{"0": "a", "1": "b"}}, "svgs": {{"0": "<g/>", "1": "<rect/>"}}, "files": {{}}}}
Vsj.get_diff
> [{{"op": "replace", "path": "/snapshots/by_id/1/svg", "value": "<rect/>"}}]
Vsj.settle_diff
# only the ids of the order are kept
Vsj.show_snapshots {{"order": [1], "current": 1, "names": {{"0": "a", "1": "b"}}, "svgs": {{"0": "<g/>", "1": "<rect/>"}}, "files": {{}}}}
Vsj.get_diff
> [{{"op": "replace", "path": "/snapshots/order", "value": [1]}}, {{"op": "remove", "path": "/snapshots/by_id/0"}}]
Vsj.settle_diff
# a name or a picture that is missing for an id of the order is refused
Vsj.show_snapshots {{"order": [1, 2], "current": 1, "names": {{"1": "b"}}, "svgs": {{"1": "<g/>", "2": "<g/>"}}, "files": {{}}}}
! *
Vsj.show_snapshots {{"order": [1, 2], "current": 1, "names": {{"1": "b", "2": "c"}}, "svgs": {{"1": "<g/>"}}, "files": {{}}}}
! *
Vsj.discard_diff

# show_palette
Vsj.show_palette {{"colors": ["#000000", "#ffffff"], "current": "#ffffff"}}
Vsj.get_diff
> [{{"op": "replace", "path": "/palette/colors", "value": ["#000000", "#ffffff"]}}, {{"op": "replace", "path": "/palette/current", "value": "#ffffff"}}]
Vsj.settle_diff

# show_canvas: the order as ids, the elements by id, the selection
Vsj.show_canvas {{"w": 1600, "h": 900, "elements": [{c(VB)}, {c(text(2, 5, 6, "hi"))}], "selected": [2]}}
Vsj.get_diff
> [{{"op": "replace", "path": "/canvas/order", "value": [1, 2]}}, {{"op": "add", "path": "/canvas/elements/1", "value": {c(VB)}}},
> {{"op": "add", "path": "/canvas/elements/2", "value": {c(text(2, 5, 6, "hi"))}}}, {{"op": "replace", "path": "/canvas/selected", "value": [2]}}]
Vsj.settle_diff
# one element moved: a patch of one number. An array (the selection) is replaced whole
Vsj.show_canvas {{"w": 1600, "h": 900, "elements": [{c(dict(VB, x=130))}, {c(text(2, 5, 6, "hi"))}], "selected": [2, 1]}}
Vsj.get_diff
> [{{"op": "replace", "path": "/canvas/elements/1/x", "value": 130}}, {{"op": "replace", "path": "/canvas/selected", "value": [2, 1]}}]
Vsj.settle_diff
# an element gone, and the page another size
Vsj.show_canvas {{"w": 800, "h": 600, "elements": [{c(text(2, 5, 6, "hi"))}], "selected": []}}
Vsj.get_diff
> [{{"op": "replace", "path": "/canvas/w", "value": 800}}, {{"op": "replace", "path": "/canvas/h", "value": 600}}, {{"op": "replace", "path": "/canvas/order", "value": [2]}},
> {{"op": "remove", "path": "/canvas/elements/1"}}, {{"op": "replace", "path": "/canvas/selected", "value": []}}]
Vsj.settle_diff

# show_diagrams
Vsj.show_diagrams {{"dir": "/home/me/diagrams", "files": [{{"name": "b", "mtime": 2000}}, {{"name": "a", "mtime": 1000}}]}}
Vsj.get_full_vsj
> {{"diagrams": {{"dir": "/home/me/diagrams", "files": [{{"name": "b", "mtime": 2000}}, {{"name": "a", "mtime": 1000}}]}}}}
Vsj.settle_diff

# notify: the count goes up each time, so the same text twice is still a change
Vsj.notify {{"text": "saved", "kind": "done"}}
Vsj.get_diff
> [{{"op": "replace", "path": "/notif/n", "value": 1}}, {{"op": "replace", "path": "/notif/text", "value": "saved"}}, {{"op": "replace", "path": "/notif/kind", "value": "done"}}]
Vsj.settle_diff
Vsj.notify {{"text": "saved", "kind": "done"}}
Vsj.get_diff
> [{{"op": "replace", "path": "/notif/n", "value": 2}}]
Vsj.get_full_vsj
> {{"notif": {{"n": 2, "text": "saved", "kind": "done"}}}}
''')

# ================================================================ Diagram
DB1 = box(1, 100, 100, 200, 100)
DB2 = box(2, 500, 100, 200, 100)
ADD1 = f'Diagram.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#000000"}}'
ADD2 = f'Diagram.add_box {{"rect": {c(R(500, 100, 200, 100))}, "color": "#000000"}}'
script("diagram_start", f'''
# Diagram: before there is a diagram, and what a new one is

# nothing can be done before new_diagram or load_diagram
Diagram.is_started
> false
{ADD1}
! *no diagram yet*
Diagram.select {{"ids": [], "mode": "set"}}
! *no diagram yet*
Diagram.new_snapshot
! *no diagram yet*
Diagram.undo
! *
Diagram.redo
! *

# a new diagram: started, clean, no file, nothing to undo, nothing selected, one empty snapshot
Diagram.new_diagram
Diagram.is_started
> true
Diagram.is_dirty
> false
Diagram.file_path
> null
Diagram.can_undo
> false
Diagram.can_redo
> false
Diagram.undo_label
> ""
Diagram.selected
> []
Diagram.elements
> []
Diagram.snapshots
> [{{"id": 0, "name": "snapshot_0"}}]
Diagram.current_snapshot
> 0
Diagram.palette
> {c(START_PALETTE)}
Diagram.page
> {c(PAGE)}

# its file text is that of an empty version 2 file
Diagram.file_text
> {json.dumps(text_of(file_of(NEW_STATE)))}

# a picture of a snapshot answers; of one that is not there, not
Diagram.snapshot_svg {{"id": 0}}
Diagram.snapshot_svg {{"id": 9}}
! *

# new_diagram over work: everything is new again, the history too
{ADD1}
Diagram.mark_saved {{"path": "/tmp/some.json"}}
{ADD2}
Diagram.new_diagram
Diagram.elements
> []
Diagram.selected
> []
Diagram.can_undo
> false
Diagram.is_dirty
> false
Diagram.file_path
> null
# ids start again
{ADD1}
Diagram.last_added
> [1]
''')
script("diagram_steps", f'''
# Diagram: every verb that changes the document is exactly one undo step, with its label

Diagram.new_diagram

# add_box: one step; undo takes exactly it back, redo makes it again
{ADD1}
Diagram.elements
> [{c(DB1)}]
Diagram.can_undo
> true
Diagram.undo_label
> "add box"
Diagram.is_dirty
> true
Diagram.undo
Diagram.elements
> []
Diagram.can_undo
> false
Diagram.can_redo
> true
Diagram.redo_label
> "add box"
Diagram.redo
Diagram.elements
> [{c(DB1)}]
Diagram.can_redo
> false
Diagram.undo_label
> "add box"

# each of the other verbs: its label, and one undo for one verb
Diagram.add_text {{"at": {c(P(120, 300))}, "text": "hello", "color": "#000000"}}
Diagram.undo_label
> "add text"
Diagram.add_line {{"p0": {c(P(0, 0))}, "p3": {c(P(300, 150))}, "color": "#000000"}}
# (09-Dec: p3, on box 1's right edge where the line leaves the box, is seated 6 back inside it along the line: 294.6, 147.3)
Diagram.undo_label
> "add line"
Diagram.add_brush {{"points": [[0, 0], [10, 0], [20, 5]], "color": "#000000"}}
Diagram.undo_label
> "brush stroke"
Diagram.resize_box {{"id": 1, "rect": {c(R(100, 100, 300, 150))}}}
Diagram.undo_label
> "resize box"
Diagram.set_line_point {{"id": 3, "point": "c1", "to": {c(P(50, 80))}}}
Diagram.undo_label
> "bend line"
Diagram.set_text {{"id": 2, "text": "world"}}
Diagram.undo_label
> "edit text"
Diagram.elements
> [{c(box(1, 100, 100, 300, 150))}, {{"id": 2, "text": "world"}}, {{"id": 3, "c1": {c(P(50, 80))}}}, {{"id": 4, "type": "brush"}}]

# undo goes back through them one at a time, newest first
Diagram.undo
Diagram.elements
> [*, {{"id": 2, "text": "hello"}}, *, *]
Diagram.redo_label
> "edit text"
Diagram.undo_label
> "bend line"
# (+2: the line's p3 is on the box, so the resize took it along: the bend undone, it is where the resize left it)
Diagram.undo
Diagram.elements
> [*, *, {c(whole(line(3, (0, 0), (98.2, 49.1), (296.4, 121.9), (394.6, 171)), None, 1))}, *]
# the resize undone: the box and the line are back in the one step
Diagram.undo
Diagram.elements
> [{c(DB1)}, *, {c(whole(line(3, (0, 0), (98.2, 49.1), (196.4, 98.2), (294.6, 147.3)), None, 1))}, *]
Diagram.undo
Diagram.elements
> [{{"id": 1}}, {{"id": 2}}, {{"id": 3}}]
Diagram.undo
Diagram.undo
Diagram.elements
> [{c(DB1)}]
Diagram.undo_label
> "add box"

# a new step forgets what could be redone
Diagram.can_redo
> true
{ADD2}
Diagram.can_redo
> false
Diagram.redo
! *
# the id counter is part of the document, so undo brought it back: the new box gets the id of the text that was undone
Diagram.last_added
> [2]

# a label counts what it names
Diagram.move {{"ids": [1], "dx": 10, "dy": 0}}
Diagram.undo_label
> "move 1 element"
Diagram.move {{"ids": [1, 2], "dx": 0, "dy": 10}}
Diagram.undo_label
> "move 2 elements"
Diagram.elements
> [{c(box(1, 110, 110, 200, 100))}, {c(box(2, 500, 110, 200, 100))}]
Diagram.remove {{"ids": [2]}}
Diagram.undo_label
> "delete 1 element"
Diagram.undo
Diagram.remove {{"ids": [1, 2]}}
Diagram.undo_label
> "delete 2 elements"
Diagram.elements
> []
Diagram.undo
Diagram.elements
> [{c(box(1, 110, 110, 200, 100))}, {c(box(2, 500, 110, 200, 100))}]

# a verb that changes nothing is no step: a move by nothing, a resize to the same rect
Diagram.move {{"ids": [1], "dx": 0, "dy": 0}}
Diagram.resize_box {{"id": 1, "rect": {c(R(110, 110, 200, 100))}}}
Diagram.undo_label
> "move 2 elements"
Diagram.can_redo
> true

# what Doc refuses is refused here, and is no step
Diagram.move {{"ids": [9], "dx": 1, "dy": 1}}
! *
Diagram.remove {{"ids": []}}
! *
Diagram.resize_box {{"id": 9, "rect": {c(R(0, 0, 1, 1))}}}
! *
Diagram.set_text {{"id": 1, "text": "x"}}
! *
Diagram.add_brush {{"points": [], "color": "#000000"}}
! *
Diagram.undo_label
> "move 2 elements"
''')
script("diagram_selection", f'''
# Diagram: the selection is recorded with every step, and selecting is a step of its own

Diagram.new_diagram

# what a verb does to the selection: an added box, line or text is selected alone
{ADD1}
Diagram.selected
> [1]
{ADD2}
Diagram.selected
> [2]
Diagram.add_line {{"p0": {c(P(0, 0))}, "p3": {c(P(300, 150))}, "color": "#000000"}}
Diagram.selected
> [3]
Diagram.add_text {{"at": {c(P(120, 300))}, "text": "hello", "color": "#000000"}}
Diagram.selected
> [4]
# a brush stroke is not selected, and nothing else stays selected
Diagram.add_brush {{"points": [[0, 0], [10, 0], [20, 5]], "color": "#000000"}}
Diagram.selected
> []
# undoing the stroke brings the selection back with the document
Diagram.undo
Diagram.selected
> [4]
Diagram.redo
Diagram.selected
> []

# select by each mode
Diagram.select {{"ids": [1, 2], "mode": "set"}}
Diagram.selected
> [1, 2]
Diagram.select {{"ids": [3], "mode": "add"}}
Diagram.selected
> [1, 2, 3]
Diagram.select {{"ids": [1], "mode": "subtract"}}
Diagram.selected
> [2, 3]
Diagram.select {{"ids": [2, 4], "mode": "toggle"}}
Diagram.selected
> [3, 4]
Diagram.undo_label
> "select"

# each of those was one step: undo walks the selection back, and changes no element
Diagram.undo
Diagram.selected
> [2, 3]
Diagram.undo
Diagram.selected
> [1, 2, 3]
Diagram.undo
Diagram.selected
> [1, 2]
Diagram.undo
Diagram.selected
> []
Diagram.undo_label
> "brush stroke"
Diagram.elements
> [{{"id": 1}}, {{"id": 2}}, {{"id": 3}}, {{"id": 4}}, {{"id": 5}}]
Diagram.redo
Diagram.redo
Diagram.selected
> [1, 2, 3]
Diagram.redo_label
> "select"

# move, resize and the like leave the selection as it is
Diagram.move {{"ids": [1], "dx": 5, "dy": 5}}
Diagram.selected
> [1, 2, 3]
Diagram.set_text {{"id": 4, "text": "world"}}
Diagram.selected
> [1, 2, 3]

# remove: what is removed is no longer selected; undo brings back both the elements and the selection
Diagram.remove {{"ids": [2, 5]}}
Diagram.selected
> [1, 3]
Diagram.undo
Diagram.selected
> [1, 2, 3]
Diagram.elements
> [{{"id": 1}}, {{"id": 2}}, {{"id": 3}}, {{"id": 4}}, {{"id": 5}}]

# a text emptied is removed, and deselected
Diagram.select {{"ids": [4, 1], "mode": "set"}}
Diagram.set_text {{"id": 4, "text": ""}}
Diagram.has_element {{"id": 4}}
> false
Diagram.selected
> [1]
Diagram.undo_label
> "edit text"
Diagram.undo
Diagram.selected
> [4, 1]

# refused: an id that is not in the current snapshot, a mode that is none
Diagram.select {{"ids": [1, 99], "mode": "set"}}
! *
Diagram.select {{"ids": [1], "mode": "invert"}}
! *
Diagram.selected
> [4, 1]
''')
script("diagram_select_no_change", f'''
# Diagram.select: a select that leaves the same set selected is no step

Diagram.new_diagram
{ADD1}
{ADD2}
# selected: [2]. One real step:
Diagram.select {{"ids": [1], "mode": "set"}}

# the same again, adding what is selected, subtracting what is not, deselecting nothing: no step each
Diagram.select {{"ids": [1], "mode": "set"}}
Diagram.select {{"ids": [1], "mode": "add"}}
Diagram.select {{"ids": [2], "mode": "subtract"}}
Diagram.select {{"ids": [], "mode": "add"}}
Diagram.select {{"ids": [], "mode": "toggle"}}
Diagram.selected
> [1]
# so one undo is back before the real one
Diagram.undo
Diagram.selected
> [2]
Diagram.undo_label
> "add box"
Diagram.redo

# the same set in another order is no change either
Diagram.select {{"ids": [1, 2], "mode": "set"}}
Diagram.select {{"ids": [2, 1], "mode": "set"}}
Diagram.undo
Diagram.selected
> [1]

# deselecting when nothing is selected is no step
Diagram.select {{"ids": [], "mode": "set"}}
Diagram.undo_label
> "select"
Diagram.select {{"ids": [], "mode": "set"}}
Diagram.undo
Diagram.selected
> [1]

# a no-step select keeps what could be redone
Diagram.can_redo
> true
Diagram.select {{"ids": [1], "mode": "set"}}
Diagram.can_redo
> true
# a real one forgets it
Diagram.select {{"ids": [2], "mode": "set"}}
Diagram.can_redo
> false
''')
script("diagram_snapshots", f'''
# Diagram: snapshots. A new one is a step; showing another is a step; the selection belongs to the one shown

Diagram.new_diagram
{ADD1}

# new_snapshot: a copy, shown, nothing selected, one step
Diagram.new_snapshot
Diagram.snapshots
> [{{"id": 0, "name": "snapshot_0"}}, {{"id": 1, "name": "snapshot_1"}}]
Diagram.current_snapshot
> 1
Diagram.has_snapshot {{"id": 1}}
> true
Diagram.elements
> [{c(DB1)}]
Diagram.selected
> []
Diagram.undo_label
> "new snapshot"

# undo: the snapshot is gone, the first is shown, and its selection is back
Diagram.undo
Diagram.snapshots
> [{{"id": 0, "name": "snapshot_0"}}]
Diagram.current_snapshot
> 0
Diagram.selected
> [1]
Diagram.redo
Diagram.current_snapshot
> 1
Diagram.selected
> []

# a change in the second snapshot is not a change of the first
Diagram.move {{"ids": [1], "dx": 0, "dy": 300}}
Diagram.select {{"ids": [1], "mode": "set"}}

# select_snapshot: shown, nothing selected, a step called "show snapshot"
Diagram.select_snapshot {{"id": 0}}
Diagram.current_snapshot
> 0
Diagram.elements
> [{c(DB1)}]
Diagram.selected
> []
Diagram.undo_label
> "show snapshot"

# showing the one that is shown is no step
Diagram.select_snapshot {{"id": 0}}
# undo: the second is shown again, with what was selected in it
Diagram.undo
Diagram.current_snapshot
> 1
Diagram.selected
> [1]
Diagram.elements
> [{c(box(1, 100, 400, 200, 100))}]
Diagram.undo_label
> "select"
Diagram.redo
Diagram.current_snapshot
> 0
Diagram.selected
> []

# a snapshot that is not there is refused
Diagram.select_snapshot {{"id": 9}}
! *
Diagram.current_snapshot
> 0

# ids_touching and has_element are of the snapshot shown
Diagram.ids_touching {{"rect": {c(R(90, 90, 50, 50))}}}
> [1]
Diagram.ids_touching {{"rect": {c(R(90, 390, 50, 50))}}}
> []
Diagram.type_of {{"id": 1}}
> "box"
''')
script("diagram_dirty", f'''
# Diagram: dirty means the document is not the one saved. Selecting and showing never make it dirty.

Diagram.new_diagram
Diagram.is_dirty
> false

# a change of the document makes it dirty; undoing it makes it clean again
{ADD1}
Diagram.is_dirty
> true
Diagram.undo
Diagram.is_dirty
> false
Diagram.redo
Diagram.is_dirty
> true

# mark_saved: the present is the saved state, and the path is the file's
Diagram.mark_saved {{"path": "/tmp/diagrams/mine.json"}}
Diagram.is_dirty
> false
Diagram.file_path
> "/tmp/diagrams/mine.json"
# saving is no step and leaves the history
Diagram.undo_label
> "add box"

# selecting is a step but not a change of the document
Diagram.select {{"ids": [], "mode": "set"}}
Diagram.undo_label
> "select"
Diagram.is_dirty
> false
# undoing and redoing it neither
Diagram.undo
Diagram.is_dirty
> false
Diagram.redo
Diagram.is_dirty
> false

# undoing past the saved state is dirty (the file holds the box), and redoing back to it is clean
Diagram.undo
Diagram.undo
Diagram.elements
> []
Diagram.is_dirty
> true
Diagram.redo
Diagram.is_dirty
> false

# a new step is a new revision even when the document looks the same as the saved one
Diagram.undo
{ADD1}
Diagram.elements
> [{c(DB1)}]
Diagram.is_dirty
> true
Diagram.mark_saved {{"path": "/tmp/diagrams/mine.json"}}
Diagram.is_dirty
> false

# a new snapshot changes the document; showing another one does not
Diagram.new_snapshot
Diagram.is_dirty
> true
Diagram.mark_saved {{"path": "/tmp/diagrams/other.json"}}
Diagram.file_path
> "/tmp/diagrams/other.json"
Diagram.select_snapshot {{"id": 0}}
Diagram.is_dirty
> false
Diagram.undo
Diagram.is_dirty
> false
''')
script("diagram_load", f'''
# Diagram.load_diagram: the fixture pattern. The file's JSON is the argument; the hash pins its content.
# Run from backend/.

# is it a diagram? null when it is, else why not
Diagram.fixture_problem {fx("two_snapshots.json")}
> null
Diagram.fixture_problem {fx("not_a_diagram.json")}
> "not a diagrammer file"
Diagram.fixture_problem {fx("version_3.json")}
> "version 3 is newer than this diagrammer"
Diagram.fixture_problem {fx("broken_element.json")}
> "snapshot 1, element 2: a box without w"
# the wrong hash or no file is the wrong fixture: a bug, not a problem to tell the user
Diagram.fixture_problem {c({"diagram_fixture": "fixtures/two_snapshots.json", "hash": ZERO})}
! *fixture fixtures/two_snapshots.json: hash is {H["two_snapshots.json"][:12]}, expected 000000000000*
Diagram.fixture_problem {c({"diagram_fixture": "fixtures/nothing_here.json", "hash": ZERO})}
! *no such file*

# loading what is not a diagram is refused, and so is the wrong hash; there is still no diagram
Diagram.load_diagram {fx("not_a_diagram.json")}
! *
Diagram.load_diagram {c({"diagram_fixture": "fixtures/two_snapshots.json", "hash": ZERO})}
! *hash is*
Diagram.load_diagram {c({"diagram_fixture": "fixtures/not_json.txt", "hash": H["not_json.txt"]})}
! *not JSON*
Diagram.is_started
> false

# load: the document is the file's; its second snapshot is the one shown, as the file says
Diagram.load_diagram {fx("two_snapshots.json")}
Diagram.is_started
> true
Diagram.snapshots
> [{{"id": 0, "name": "snapshot_0"}}, {{"id": 1, "name": "after"}}]
Diagram.current_snapshot
> 1
Diagram.elements
> [{c(B1b)}, {c(T4)}]
Diagram.palette
> ["#000000", "#ffffff", "#11223380"]
# the path is the fixture's, it is clean, nothing is selected, and there is nothing to undo
Diagram.file_path
> "fixtures/two_snapshots.json"
Diagram.is_dirty
> false
Diagram.selected
> []
Diagram.can_undo
> false
# written back it is the same document (+2: with the from_box and to_box the core's file did not have: the line of its first snapshot is on its two boxes)
Diagram.file_text
> {json.dumps(TWO_LINKED_TEXT)}

# work goes on from the file's counters
{ADD1}
Diagram.last_added
> [6]
Diagram.is_dirty
> true
Diagram.new_snapshot
Diagram.snapshots
> [*, *, {{"id": 2, "name": "snapshot_2"}}]

# undo stops at the loaded state: there is no undo into what was before
Diagram.undo
Diagram.undo
Diagram.can_undo
> false
Diagram.is_dirty
> false
Diagram.elements
> [{c(B1b)}, {c(T4)}]

# loading over work: the other file's document, a new history, nothing selected, clean
{ADD1}
Diagram.load_diagram {fx("empty_v2.json")}
Diagram.elements
> []
Diagram.snapshots
> [{{"id": 0, "name": "snapshot_0"}}]
Diagram.file_path
> "fixtures/empty_v2.json"
Diagram.can_undo
> false
Diagram.can_redo
> false
Diagram.selected
> []
Diagram.is_dirty
> false
Diagram.file_text
> {json.dumps(NEW_TEXT)}
''')
eg_s0 = EG["snapshots"][0]["elements"]; eg_s1 = EG["snapshots"][1]["elements"]
def eg_pat(e):
    if e["type"] == "box": return c({k: e[k] for k in ("id", "type", "x", "y", "w", "h", "color", "width", "fill", "radius", "dashed")})
    if e["type"] == "text": return c({k: e[k] for k in ("id", "type", "x", "y", "text", "color", "size", "bold")})
    if e["type"] == "line":   # c1 and c2 are computed from floats: any value; the rest is the file's
        d = {"id": e["id"], "type": "line", "p0": e["p0"], "p3": e["p3"], "color": e["color"], "width": e["width"], "kickback": e["kickback"], "dashed": e["dashed"], "label": e["label"], "label_off": e["labelOff"]}
        return c(d)[:-1] + ', "c1": {"x": *, "y": *}, "c2": {"x": *, "y": *}}'
    raise SystemExit("unexpected type in egstagram: " + e["type"])
EG0 = ",\n> ".join(eg_pat(e) for e in eg_s0); EG1 = ",\n> ".join(eg_pat(e) for e in eg_s1)
script("diagram_load_v1", f'''
# Diagram.load_diagram of version 1 files: upgraded on the way in, written as version 2.
# Run from backend/.

# --- fixtures/v1_minimal.json: a hand-made version 1 file with everything missing that can be
Diagram.fixture_problem {fx("v1_minimal.json")}
> null
Diagram.load_diagram {fx("v1_minimal.json")}
# its second snapshot is shown (current 1 was a place in the list, and is an id now)
Diagram.snapshots
> [{{"id": 0, "name": "first"}}, {{"id": 1, "name": "second"}}]
Diagram.current_snapshot
> 1
# defaults filled in
Diagram.elements
> [{c(box(1, 10, 220, 100, 50, color="#112233"))}, {c(text(3, 5, 6, "hi"))}]
Diagram.palette
> ["#000000", "#ffffff"]
Diagram.page
> {c(PAGE)}
# the two-curve line of the first snapshot is one curve
Diagram.select_snapshot {{"id": 0}}
Diagram.elements
> [{c(box(1, 10, 20, 100, 50, color="#112233"))}, {c(line(2, (0, 0), (20, 10), (80, 30), (100, 50), width=4, label="calls", label_off=P(5, -7)))}]
Diagram.undo
# loading does not make it dirty, though the file on disk is still version 1
Diagram.is_dirty
> false
# written back it is version 2, with nothing left of m, c3, c4, labelOff, snapCounter, nextId (+2: nor of the file's own from_box 1, to_box null: looked up, both ends are on box 1)
Diagram.file_text
> {json.dumps(V1_MIN_AS_V2)}
# the next ids come after what the file had
{ADD1}
Diagram.last_added
> [4]
Diagram.new_snapshot
Diagram.snapshots
> [*, *, {{"id": 2, "name": "snapshot_2"}}]

# --- fixtures/v1_egstagram.json: weston's real diagram, as the prototype saved it
Diagram.fixture_problem {fx("v1_egstagram.json")}
> null
Diagram.load_diagram {fx("v1_egstagram.json")}
Diagram.snapshots
> {c([{"id": i, "name": s["name"]} for i, s in enumerate(EG["snapshots"])])}
Diagram.current_snapshot
> {EG["current"]}
Diagram.palette
> {c(EG["palette"])}
Diagram.can_undo
> false
Diagram.is_dirty
> false
# every element of its first snapshot, in the file's order; its two lines were two curves each
Diagram.elements
> [{EG0}]
Diagram.select_snapshot {{"id": 1}}
Diagram.elements
> [{EG1}]
# the counters are the file's
{ADD1}
Diagram.last_added
> [{EG["nextId"]}]
Diagram.new_snapshot
Diagram.snapshots
> [*, *, {{"id": {EG["snapCounter"]}, "name": "snapshot_{EG["snapCounter"]}"}}]
''')

script("diagram_fixture", f'''
# Diagram: the fixture helper: a JSON file read as though it were an argument, pinned by the hash of its content
# (was the module Fixture; fixture_problem is the yld that reads a fixture and changes nothing). Run from backend/.

# the right hash: the value in the file reaches Format, and the same again
Diagram.fixture_problem {fx("not_a_diagram.json")}
> "not a diagrammer file"
Diagram.fixture_problem {fx("not_a_diagram.json")}
> "not a diagrammer file"
Diagram.fixture_problem {fx("empty_v2.json")}
> null

# the hash of another content: the wrong fixture, and the message shows the first 12 characters of both
Diagram.fixture_problem {c({"diagram_fixture": "fixtures/not_a_diagram.json", "hash": ZERO})}
! *fixture fixtures/not_a_diagram.json: hash is {H["not_a_diagram.json"][:12]}, expected 000000000000*
Diagram.fixture_problem {c({"diagram_fixture": "fixtures/not_a_diagram.json", "hash": H["empty_v2.json"]})}
! *fixture fixtures/not_a_diagram.json: hash is {H["not_a_diagram.json"][:12]}, expected {H["empty_v2.json"][:12]}*

# no such file
Diagram.fixture_problem {c({"diagram_fixture": "fixtures/no_such_file.json", "hash": ZERO})}
! *fixture fixtures/no_such_file.json: no such file*

# the right hash of a file that is not JSON
Diagram.fixture_problem {c({"diagram_fixture": "fixtures/not_json.txt", "hash": H["not_json.txt"]})}
! *fixture fixtures/not_json.txt: not JSON*

# "~" is not expanded: this is a path that does not exist
Diagram.fixture_problem {c({"diagram_fixture": "~/fixtures/not_a_diagram.json", "hash": H["not_a_diagram.json"]})}
! *no such file*
''')

# ================================================================ Gui
START = 'Gui.startup {"dir": "/tmp/diagrammer-test-dir"}\nGui.page_load'
GB1 = 'Gui.add_box {"x": 100, "y": 100, "w": 200, "h": 100}'
GB2 = 'Gui.add_box {"x": 500, "y": 100, "w": 200, "h": 100}'
script("gui_start", f'''
# Gui: startup, page_load, and the vsj of a new diagram

# startup starts a new diagram; page_load brings the vsj up to it without a diff to send
{START}
Gui.get_pending_diff
> []
Gui.get_full_vsj
> {{"file": {{"name": null, "path": null, "dirty": false}},
> "history": {{"can_undo": false, "can_redo": false, "undo_label": "", "redo_label": ""}},
> "snapshots": {{"order": [0], "current": 0, "by_id": {{"0": {{"name": "snapshot_0", "svg": *}}}}}},
> "palette": {{"colors": {c(START_PALETTE)}, "current": "#000000"}},
> "tools": {{"tool": "move"}},
> "canvas": {{"w": 1600, "h": 900, "order": [], "selected": []}},
> "notif": {{"n": 0}}}}

# a reload of the page loses nothing: after some work, page_load shows it all and again stashes no diff
{GB1}
Gui.take_tool {{"tool": "brush"}}
Gui.get_pending_diff
> [...]
Gui.page_load
Gui.get_full_vsj
> {{"file": {{"dirty": true}}, "history": {{"can_undo": true}}, "tools": {{"tool": "brush"}}, "canvas": {{"order": [1], "selected": []}}}}
''')
script("gui_diffs", f'''
# Gui: every event ends with one patch for the page: exactly what changed, in the vsj's order

{START}

# add_box: the file is dirty, there is something to undo, the thumbnail is new, the box is on the canvas and selected
{GB1}
Gui.get_pending_diff
> [{{"op": "replace", "path": "/file/dirty", "value": true}},
> {{"op": "replace", "path": "/history/can_undo", "value": true}},
> {{"op": "replace", "path": "/history/undo_label", "value": "add box"}},
> {{"op": "replace", "path": "/snapshots/by_id/0/svg", "value": *}},
> {{"op": "replace", "path": "/canvas/order", "value": [1]}},
> {{"op": "add", "path": "/canvas/elements/1", "value": {c(DB1)}}},
> {{"op": "replace", "path": "/canvas/selected", "value": [1]}}]
# the diff stays until the next event
Gui.get_pending_diff
> [{{"op": "replace", "path": "/file/dirty", "value": true}}, ...]

# deselect: a step, but no change of the document: no thumbnail, no dirty
Gui.select {{"ids": [], "mode": "set"}}
Gui.get_pending_diff
> [{{"op": "replace", "path": "/history/undo_label", "value": "select"}}, {{"op": "replace", "path": "/canvas/selected", "value": []}}]

# a click on nothing again: nothing changed, an empty patch
Gui.select {{"ids": [], "mode": "set"}}
Gui.get_pending_diff
> []

# undo the deselect
Gui.undo
Gui.get_pending_diff
> [{{"op": "replace", "path": "/history/can_redo", "value": true}}, {{"op": "replace", "path": "/history/undo_label", "value": "add box"}},
> {{"op": "replace", "path": "/history/redo_label", "value": "select"}}, {{"op": "replace", "path": "/canvas/selected", "value": [1]}}]

# move: two numbers of one element, and the thumbnail
Gui.move_selection {{"dx": 10, "dy": 20}}
Gui.get_pending_diff
> [{{"op": "replace", "path": "/history/can_redo", "value": false}}, {{"op": "replace", "path": "/history/undo_label", "value": "move 1 element"}},
> {{"op": "replace", "path": "/history/redo_label", "value": ""}}, {{"op": "replace", "path": "/snapshots/by_id/0/svg", "value": *}},
> {{"op": "replace", "path": "/canvas/elements/1/x", "value": 110}}, {{"op": "replace", "path": "/canvas/elements/1/y", "value": 120}}]

# the tool: one value
Gui.take_tool {{"tool": "brush"}}
Gui.get_pending_diff
> [{{"op": "replace", "path": "/history/undo_label", "value": "select"}}, {{"op": "replace", "path": "/tools/tool", "value": "brush"}}, {{"op": "replace", "path": "/canvas/selected", "value": []}}]
Gui.take_tool {{"tool": "move"}}
Gui.get_pending_diff
> [{{"op": "replace", "path": "/tools/tool", "value": "move"}}]

# the color in hand: one value
Gui.pick_color {{"index": 1}}
Gui.get_pending_diff
> [{{"op": "replace", "path": "/palette/current", "value": "#ffffff"}}]

# delete: the element is gone from the canvas
Gui.select_all
Gui.delete_selection
Gui.get_pending_diff
> [{{"op": "replace", "path": "/history/undo_label", "value": "delete 1 element"}}, {{"op": "replace", "path": "/snapshots/by_id/0/svg", "value": *}},
> {{"op": "replace", "path": "/canvas/order", "value": []}}, {{"op": "remove", "path": "/canvas/elements/1"}}, {{"op": "replace", "path": "/canvas/selected", "value": []}}]

# a new snapshot: the row, the one shown, its name and picture
Gui.new_snapshot
Gui.get_pending_diff
> [{{"op": "replace", "path": "/history/undo_label", "value": "new snapshot"}}, {{"op": "replace", "path": "/snapshots/order", "value": [0, 1]}},
> {{"op": "replace", "path": "/snapshots/current", "value": 1}}, {{"op": "add", "path": "/snapshots/by_id/1", "value": {{"name": "snapshot_1", "svg": *}}}}]
''')
script("gui_draw", f'''
# Gui: drawing. Each event is what a finished gesture did, and one undo step.

{START}

# a box drag let go: the box in the color in hand, selected alone, and the move tool in hand
Gui.take_tool {{"tool": "box"}}
{GB1}
Gui.get_full_vsj
> {{"tools": {{"tool": "move"}}, "canvas": {{"order": [1], "elements": {{"1": {c(DB1)}}}, "selected": [1]}}, "history": {{"can_undo": true, "undo_label": "add box"}}, "file": {{"dirty": true}}}}

# a line drag let go: a straight line, selected alone, the move tool in hand
Gui.take_tool {{"tool": "line"}}
Gui.add_line {{"p0": {c(P(0, 0))}, "p3": {c(P(300, 150))}}}
Gui.get_full_vsj
> {{"tools": {{"tool": "move"}}, "canvas": {{"order": [1, 2], "elements": {{"2": {c(whole(line(2, (0, 0), (98.2, 49.1), (196.4, 98.2), (294.6, 147.3)), None, 1))}}}, "selected": [2]}}, "history": {{"undo_label": "add line"}}}}

# a brush stroke: simplified, not selected, and the brush stays in hand for the next one
Gui.take_tool {{"tool": "brush"}}
Gui.add_brush {{"points": [[0, 0], [1, 0], [2, 0], [10, 0]]}}
Gui.add_brush {{"points": [[0, 50], [10, 50]]}}
Gui.get_full_vsj
> {{"tools": {{"tool": "brush"}}, "canvas": {{"order": [1, 2, 3, 4], "elements": {{"3": {c(brush(3, [[0, 0], [2, 0], [10, 0]]))}, "4": {{"type": "brush"}}}}, "selected": []}}, "history": {{"undo_label": "brush stroke"}}}}

# text typed at a click: a text with its top left there, selected alone
Gui.take_tool {{"tool": "text"}}
Gui.add_text {{"x": 120, "y": 300, "text": "hello"}}
Gui.get_full_vsj
> {{"canvas": {{"order": [1, 2, 3, 4, 5], "elements": {{"5": {c(text(5, 120, 300, "hello"))}}}, "selected": [5]}}, "history": {{"undo_label": "add text"}}}}

# typing nothing adds nothing: no element, no step, an empty patch
Gui.add_text {{"x": 500, "y": 500, "text": "   "}}
Gui.get_pending_diff
> []
Gui.add_text {{"x": 500, "y": 500, "text": ""}}
Gui.get_pending_diff
> []
Gui.get_full_vsj
> {{"canvas": {{"order": [1, 2, 3, 4, 5]}}, "history": {{"undo_label": "add text"}}}}

# new elements are drawn in the color in hand
Gui.pick_color {{"index": 1}}
Gui.get_full_vsj
> {{"palette": {{"colors": {c(START_PALETTE)}, "current": "#ffffff"}}}}
{GB2}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"6": {c(box(6, 500, 100, 200, 100, color="#ffffff"))}}}, "selected": [6]}}}}
# picking a color is no step
Gui.get_full_vsj
> {{"history": {{"undo_label": "add box"}}}}

# refused: a stroke with no points, a color the palette does not have, a tool that is none
Gui.add_brush {{"points": []}}
! *
Gui.pick_color {{"index": 10}}
! *
Gui.pick_color {{"index": -1}}
! *
Gui.take_tool {{"tool": "lasso"}}
! *

# taking a tool deselected (one step); undo brings the selection back, and the next undo takes the last box away
Gui.take_tool {{"tool": "move"}}
Gui.select {{"ids": [], "mode": "set"}}
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"selected": [6]}}}}
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"order": [1, 2, 3, 4, 5], "selected": [5]}}}}
''')
script("gui_select", f'''
# Gui: selecting. One undo step when the selection changes, none when it does not.

{START}
{GB1}
{GB2}
Gui.add_text {{"x": 120, "y": 300, "text": "hello"}}

# a click on an element: only it; a shift click: it flips; a click on the paper: nothing
Gui.select {{"ids": [1], "mode": "set"}}
Gui.get_full_vsj
> {{"canvas": {{"selected": [1]}}, "history": {{"undo_label": "select"}}}}
Gui.select {{"ids": [2], "mode": "toggle"}}
Gui.get_full_vsj
> {{"canvas": {{"selected": [1, 2]}}}}
Gui.select {{"ids": [1], "mode": "toggle"}}
Gui.get_full_vsj
> {{"canvas": {{"selected": [2]}}}}
Gui.select {{"ids": [3], "mode": "add"}}
Gui.select {{"ids": [2], "mode": "subtract"}}
Gui.get_full_vsj
> {{"canvas": {{"selected": [3]}}}}
Gui.select {{"ids": [], "mode": "set"}}
Gui.get_full_vsj
> {{"canvas": {{"selected": []}}}}

# select_all
Gui.select_all
Gui.get_full_vsj
> {{"canvas": {{"selected": [1, 2, 3]}}}}
# again: nothing changed, no step, an empty patch
Gui.select_all
Gui.get_pending_diff
> []

# a marquee: across the first box's edge
Gui.select_touching {{"x": 90, "y": 90, "w": 50, "h": 50, "mode": "set"}}
Gui.get_full_vsj
> {{"canvas": {{"selected": [1]}}}}
# shift marquee adds; wholly inside a box it does not take the box
Gui.select_touching {{"x": 490, "y": 90, "w": 50, "h": 50, "mode": "add"}}
Gui.get_full_vsj
> {{"canvas": {{"selected": [1, 2]}}}}
Gui.select_touching {{"x": 150, "y": 120, "w": 20, "h": 20, "mode": "set"}}
Gui.get_full_vsj
> {{"canvas": {{"selected": []}}}}
Gui.select_touching {{"x": 0, "y": 0, "w": 1600, "h": 900, "mode": "set"}}
Gui.select_touching {{"x": 490, "y": 90, "w": 50, "h": 50, "mode": "subtract"}}
Gui.get_full_vsj
> {{"canvas": {{"selected": [1, 3]}}}}

# undo walks back through the selections, and the elements stay
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"selected": [1, 2, 3], "order": [1, 2, 3]}}}}
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"selected": []}}}}
Gui.redo
Gui.redo
Gui.get_full_vsj
> {{"canvas": {{"selected": [1, 3]}}, "history": {{"can_redo": false}}}}

# taking a tool deselects, as one step; undo brings the selection back but not the tool
Gui.take_tool {{"tool": "box"}}
Gui.get_full_vsj
> {{"canvas": {{"selected": []}}, "tools": {{"tool": "box"}}, "history": {{"undo_label": "select"}}}}
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"selected": [1, 3]}}, "tools": {{"tool": "box"}}}}

# selecting does not make the file dirty: mark it saved by the outside world's answer, then select
Gui.saved {{"path": "/tmp/diagrammer-test-dir/x.json", "error": null}}
Gui.select {{"ids": [2], "mode": "set"}}
Gui.get_full_vsj
> {{"file": {{"dirty": false}}, "canvas": {{"selected": [2]}}}}

# refused: an element that is not there, a marquee that toggles
Gui.select {{"ids": [99], "mode": "set"}}
! *
Gui.select_touching {{"x": 0, "y": 0, "w": 10, "h": 10, "mode": "toggle"}}
! *
''')
script("gui_change", f'''
# Gui: moving, resizing, bending, editing, deleting. Each is one undo step.

{START}
{GB1}
{GB2}
Gui.add_line {{"p0": {c(P(0, 0))}, "p3": {c(P(300, 150))}}}
Gui.add_text {{"x": 120, "y": 300, "text": "hello"}}

# a drag of the selection let go: everything selected shifts
Gui.select {{"ids": [1, 2], "mode": "set"}}
Gui.move_selection {{"dx": 10, "dy": 20}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"1": {{"x": 110, "y": 120}}, "2": {{"x": 510, "y": 120}}, "4": {{"x": 120, "y": 300}}}}, "selected": [1, 2]}}, "history": {{"undo_label": "move 2 elements"}}}}
# a drag that went nowhere, and a drag with nothing selected: nothing changes
Gui.move_selection {{"dx": 0, "dy": 0}}
Gui.get_pending_diff
> []
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"1": {{"x": 100, "y": 100}}, "2": {{"x": 500, "y": 100}}}}, "selected": [1, 2]}}, "history": {{"undo_label": "select", "redo_label": "move 2 elements"}}}}
Gui.select {{"ids": [], "mode": "set"}}
Gui.move_selection {{"dx": 50, "dy": 50}}
Gui.get_pending_diff
> []

# a corner handle let go
Gui.resize_box {{"id": 1, "x": 90, "y": 80, "w": 300, "h": 200}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"1": {c(box(1, 90, 80, 300, 200))}}}}}, "history": {{"undo_label": "resize box"}}}}

# a line handle let go: an end takes its control point along (the line was drawn onto box 1's right edge, so its head was seated 6
# back inside along the line, 09-Dec: 294.6, 147.3; let go here, 60 inside the grown box, it is free)
Gui.set_line_point {{"id": 3, "point": "p3", "x": 310, "y": 140}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {c(line(3, (0, 0), (98.2, 49.1), (211.8, 90.9), (310, 140)))}}}}}, "history": {{"undo_label": "bend line"}}}}
Gui.set_line_point {{"id": 3, "point": "c1", "x": 50, "y": 80}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {c(line(3, (0, 0), (50, 80), (211.8, 90.9), (310, 140)))}}}}}}}

# text edited
Gui.set_text {{"id": 4, "text": "world"}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"4": {{"text": "world"}}}}}}, "history": {{"undo_label": "edit text"}}}}
# text emptied: the element is gone, and no longer selected
Gui.select {{"ids": [4, 1], "mode": "set"}}
Gui.set_text {{"id": 4, "text": ""}}
Gui.get_full_vsj
> {{"canvas": {{"order": [1, 2, 3], "selected": [1]}}}}
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"order": [1, 2, 3, 4], "selected": [4, 1], "elements": {{"4": {{"text": "world"}}}}}}}}

# delete: the selected elements are gone and nothing is selected; undo brings back both
Gui.delete_selection
Gui.get_full_vsj
> {{"canvas": {{"order": [2, 3], "selected": []}}, "history": {{"undo_label": "delete 2 elements"}}}}
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"order": [1, 2, 3, 4], "selected": [4, 1]}}}}
# delete with nothing selected: nothing changes
Gui.select {{"ids": [], "mode": "set"}}
Gui.delete_selection
Gui.get_pending_diff
> []

# refused: a resize of what is no box, a bend of what is no line, an edit of what is no text
Gui.resize_box {{"id": 3, "x": 0, "y": 0, "w": 5, "h": 5}}
! *
Gui.set_line_point {{"id": 1, "point": "p0", "x": 0, "y": 0}}
! *
Gui.set_text {{"id": 1, "text": "x"}}
! *
Gui.resize_box {{"id": 1, "x": 0, "y": 0, "w": -5, "h": 5}}
! *
''')
script("gui_history", f'''
# Gui: undo and redo, and what is never undone

{START}

# nothing to undo or redo is told, not an error; the count of notifs goes up each time
Gui.undo
Gui.get_pending_diff
> [{{"op": "replace", "path": "/notif/n", "value": 1}}, {{"op": "replace", "path": "/notif/text", "value": "nothing to undo"}}]
Gui.redo
Gui.get_pending_diff
> [{{"op": "replace", "path": "/notif/n", "value": 2}}, {{"op": "replace", "path": "/notif/text", "value": "nothing to redo"}}]
Gui.get_full_vsj
> {{"notif": {{"n": 2, "text": "nothing to redo", "kind": "info"}}}}

# one event, one step: undo takes back the box, its selection and the dirt
{GB1}
{GB2}
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"order": [1], "selected": [1]}}, "history": {{"can_undo": true, "can_redo": true, "undo_label": "add box", "redo_label": "add box"}}, "file": {{"dirty": true}}}}
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"order": [], "selected": []}}, "history": {{"can_undo": false, "can_redo": true, "undo_label": "", "redo_label": "add box"}}, "file": {{"dirty": false}}}}
Gui.undo
Gui.get_full_vsj
> {{"notif": {{"n": 3, "text": "nothing to undo"}}, "canvas": {{"order": []}}}}

# redo makes them again, with their selection
Gui.redo
Gui.redo
Gui.get_full_vsj
> {{"canvas": {{"order": [1, 2], "selected": [2]}}, "history": {{"can_redo": false, "undo_label": "add box", "redo_label": ""}}}}
Gui.redo
Gui.get_full_vsj
> {{"notif": {{"n": 4, "text": "nothing to redo"}}}}

# a new step after an undo forgets the redo
Gui.undo
Gui.add_text {{"x": 5, "y": 5, "text": "hi"}}
Gui.get_full_vsj
> {{"canvas": {{"order": [1, 2], "elements": {{"2": {{"type": "text"}}}}}}, "history": {{"can_redo": false}}}}

# the tool and the color in hand are never undone
Gui.take_tool {{"tool": "brush"}}
Gui.pick_color {{"index": 1}}
Gui.undo
Gui.undo
Gui.get_full_vsj
> {{"tools": {{"tool": "brush"}}, "palette": {{"current": "#ffffff"}}, "canvas": {{"order": [1]}}}}
''')
script("gui_snapshots", f'''
# Gui: snapshots

{START}
{GB1}

# a new snapshot: a copy, last in the row and shown, nothing selected; one step
Gui.new_snapshot
Gui.get_full_vsj
> {{"snapshots": {{"order": [0, 1], "current": 1, "by_id": {{"0": {{"name": "snapshot_0", "svg": *}}, "1": {{"name": "snapshot_1", "svg": *}}}}}},
> "canvas": {{"order": [1], "elements": {{"1": {c(DB1)}}}, "selected": []}}, "history": {{"undo_label": "new snapshot"}}}}

# work in it is not work in the first
Gui.select_all
Gui.move_selection {{"dx": 0, "dy": 300}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"1": {{"y": 400}}}}, "selected": [1]}}}}

# showing the first: its elements, nothing selected, a step that does not touch the file's dirt
Gui.saved {{"path": "/tmp/diagrammer-test-dir/x.json", "error": null}}
Gui.select_snapshot {{"id": 0}}
Gui.get_full_vsj
> {{"snapshots": {{"current": 0}}, "canvas": {{"elements": {{"1": {{"y": 100}}}}, "selected": []}}, "history": {{"undo_label": "show snapshot"}}, "file": {{"dirty": false}}}}
# showing it again: nothing changes
Gui.select_snapshot {{"id": 0}}
Gui.get_pending_diff
> []

# undo: the second is shown again, with its selection
Gui.undo
Gui.get_full_vsj
> {{"snapshots": {{"current": 1}}, "canvas": {{"elements": {{"1": {{"y": 400}}}}, "selected": [1]}}, "file": {{"dirty": false}}}}

# undo back through the move, the select and the new snapshot: one snapshot again
Gui.undo
Gui.undo
Gui.undo
Gui.get_full_vsj
> {{"snapshots": {{"order": [0], "current": 0}}, "canvas": {{"selected": [1]}}, "history": {{"undo_label": "add box", "redo_label": "new snapshot"}}}}
Gui.get_pending_diff
> [..., {{"op": "remove", "path": "/snapshots/by_id/1"}}, ...]

# refused: a snapshot that is not there
Gui.select_snapshot {{"id": 9}}
! *
''')
script("gui_files", f'''
# Gui: new, open (the fixture pattern), and the answers of the outside world.
# Run from backend/. Nothing here sends to external.ts: save with a path, save_as with a good name and
# list_diagrams would write or read the disk, so only what they are answered with is played (as the web server would).

{START}
{GB1}
Gui.take_tool {{"tool": "brush"}}
Gui.pick_color {{"index": 1}}

# open: the web server has put the path and the hash of the file's content in the event
Gui.load_diagram {fx("two_snapshots.json")}
Gui.get_full_vsj
> {{"file": {{"name": "two_snapshots", "path": "fixtures/two_snapshots.json", "dirty": false}},
> "history": {{"can_undo": false, "can_redo": false}},
> "snapshots": {{"order": [0, 1], "current": 1, "by_id": {{"0": {{"name": "snapshot_0", "svg": *}}, "1": {{"name": "after", "svg": *}}}}}},
> "palette": {{"colors": ["#000000", "#ffffff", "#11223380"], "current": "#ffffff"}},
> "tools": {{"tool": "move"}},
> "canvas": {{"order": [1, 4], "elements": {{"1": {c(B1b)}, "4": {c(T4)}}}, "selected": []}}}}

# a color in hand that the new palette does not have gives way to its first
Gui.pick_color {{"index": 2}}
Gui.get_full_vsj
> {{"palette": {{"current": "#11223380"}}}}
Gui.load_diagram {fx("empty_v2.json")}
Gui.get_full_vsj
> {{"file": {{"name": "empty_v2", "dirty": false}}, "palette": {{"colors": ["#000000", "#ffffff"], "current": "#000000"}}, "canvas": {{"order": []}}}}

# a file that is not a diagram: told, and nothing else changes
{GB1}
Gui.load_diagram {fx("not_a_diagram.json")}
Gui.get_pending_diff
> [{{"op": "replace", "path": "/notif/n", "value": 1}}, {{"op": "replace", "path": "/notif/text", "value": "cannot open not_a_diagram: not a diagrammer file"}}, {{"op": "replace", "path": "/notif/kind", "value": "danger"}}]
Gui.load_diagram {fx("version_3.json")}
Gui.get_full_vsj
> {{"notif": {{"n": 2, "text": "cannot open version_3: version 3 is newer than this diagrammer", "kind": "danger"}},
> "file": {{"name": "empty_v2", "dirty": true}}, "canvas": {{"order": [1], "selected": [1]}}, "history": {{"can_undo": true}}}}
# the wrong hash is a bug of the caller, not something to tell the user
Gui.load_diagram {c({"diagram_fixture": "fixtures/two_snapshots.json", "hash": ZERO})}
! *hash is*

# a version 1 file opens like any other
Gui.load_diagram {fx("v1_minimal.json")}
Gui.get_full_vsj
> {{"file": {{"name": "v1_minimal", "dirty": false}}, "snapshots": {{"order": [0, 1], "current": 1, "by_id": {{"0": {{"name": "first"}}, "1": {{"name": "second"}}}}}}, "canvas": {{"order": [1, 3]}}}}

# new: an empty diagram without a file, the move tool and the palette's first color in hand
Gui.take_tool {{"tool": "line"}}
Gui.new_diagram
Gui.get_full_vsj
> {{"file": {{"name": null, "path": null, "dirty": false}}, "history": {{"can_undo": false}}, "snapshots": {{"order": [0], "current": 0}},
> "palette": {{"colors": {c(START_PALETTE)}, "current": "#000000"}}, "tools": {{"tool": "move"}}, "canvas": {{"order": [], "selected": []}}}}

# save without a file yet: told, nothing is sent
Gui.save
Gui.get_full_vsj
> {{"notif": {{"n": 3, "text": "no file yet: save as", "kind": "info"}}, "file": {{"path": null}}}}

# save as with a name that cannot be a file: told, nothing is sent
Gui.save_as {{"name": ".hidden"}}
Gui.get_full_vsj
> {{"notif": {{"n": 4, "text": "not a file name: .hidden", "kind": "danger"}}, "file": {{"path": null}}}}
Gui.save_as {{"name": ""}}
Gui.get_full_vsj
> {{"notif": {{"n": 5, "text": "not a file name: ", "kind": "danger"}}}}
Gui.save_as {{"name": "a/b"}}
Gui.get_full_vsj
> {{"notif": {{"n": 6, "text": "not a file name: a/b", "kind": "danger"}}}}

# the outside world answers that the file is written: the diagram has that path and is clean
{GB1}
Gui.saved {{"path": "/tmp/diagrammer-test-dir/my diagram.json", "error": null}}
Gui.get_pending_diff
> [{{"op": "replace", "path": "/file/name", "value": "my diagram"}}, {{"op": "replace", "path": "/file/path", "value": "/tmp/diagrammer-test-dir/my diagram.json"}},
> {{"op": "replace", "path": "/file/dirty", "value": false}},
> {{"op": "replace", "path": "/notif/n", "value": 7}}, {{"op": "replace", "path": "/notif/text", "value": "saved /tmp/diagrammer-test-dir/my diagram.json"}}, {{"op": "replace", "path": "/notif/kind", "value": "done"}}]
# saving is no step: the box can still be undone, and that is dirty again
Gui.undo
Gui.get_full_vsj
> {{"file": {{"name": "my diagram", "dirty": true}}, "canvas": {{"order": []}}}}

# it answers that it could not: told, and nothing else changes
Gui.saved {{"path": "/tmp/diagrammer-test-dir/other.json", "error": "disk full"}}
Gui.get_full_vsj
> {{"notif": {{"n": 8, "text": "disk full", "kind": "danger"}}, "file": {{"name": "my diagram", "path": "/tmp/diagrammer-test-dir/my diagram.json", "dirty": true}}}}

# the list of diagrams, as external.ts gives it (newest first), with the directory of startup
Gui.diagrams_listed {{"files": [{{"name": "b", "mtime": 2000}}, {{"name": "a", "mtime": 1000}}], "error": null}}
Gui.get_full_vsj
> {{"diagrams": {{"dir": "/tmp/diagrammer-test-dir", "files": [{{"name": "b", "mtime": 2000}}, {{"name": "a", "mtime": 1000}}]}}}}
# the directory could not be read: told, and the list stays
Gui.diagrams_listed {{"files": [], "error": "no such directory"}}
Gui.get_full_vsj
> {{"notif": {{"n": 9, "text": "no such directory", "kind": "danger"}}, "diagrams": {{"files": [{{"name": "b"}}, {{"name": "a"}}]}}}}
''')

script("gui_tools", f'''
# Gui: the tool and the color in hand (was the module Tools). The page reads them in the vsj.

{START}

# it starts with the move tool and black
Gui.get_full_vsj
> {{"tools": {{"tool": "move"}}, "palette": {{"current": "#000000"}}}}

# every tool can be taken
Gui.take_tool {{"tool": "box"}}
Gui.get_full_vsj
> {{"tools": {{"tool": "box"}}}}
Gui.take_tool {{"tool": "text"}}
Gui.take_tool {{"tool": "line"}}
Gui.take_tool {{"tool": "brush"}}
Gui.get_full_vsj
> {{"tools": {{"tool": "brush"}}}}
Gui.take_tool {{"tool": "move"}}
Gui.get_full_vsj
> {{"tools": {{"tool": "move"}}}}

# what is not a Tool is refused, and the tool in hand stays
Gui.take_tool {{"tool": "line"}}
Gui.take_tool {{"tool": "lasso"}}
! *
Gui.page_load
Gui.get_full_vsj
> {{"tools": {{"tool": "line"}}}}

# the color in hand does not change the tool, and the tool does not change the color
Gui.pick_color {{"index": 1}}
Gui.get_full_vsj
> {{"palette": {{"current": "#ffffff"}}, "tools": {{"tool": "line"}}}}
Gui.take_tool {{"tool": "box"}}
Gui.get_full_vsj
> {{"palette": {{"current": "#ffffff"}}, "tools": {{"tool": "box"}}}}
''')

# ================================================================ +2: lines know their boxes (specs/links.ts)
# The scene of most of these: two boxes side by side and a line from the right edge of the first to the left edge of the second.
# Every number is whole and every proportion a half or a quarter, so the answers are exact.
LA = box(1, 100, 100, 200, 100)          # x 100..300, y 100..200
LB = box(2, 600, 100, 200, 100)          # x 600..800
LL = line(3, (300, 150), (400, 150), (500, 150), (600, 150))
LS = line(3, (300, 150), (400, 150), (506, 150), (606, 150))   # 09-Dec (seated): LL with its head seated on the second box: p3 6 into it, c2 along
LSD = line(3, (300, 150), (402, 150), (504, 150), (606, 150))  # the same line as Doc.add_line makes it: straight to the seated p3
L12 = whole(LL, 1, 2)
D12 = whole(LSD, 1, 2)   # 09-Dec: the line Doc.add_line (Diagram's, Gui's) makes from (300, 150) to (600, 150): its head seated, 6 into the second box
D12C = whole(line(3, (300, 150), (400, 150), (504, 150), (606, 150)), 1, 2)   # D12 after c1 is put back to (400, 150)
LTOP = box(4, 280, 120, 60, 60)          # a box over the line's p0, added later. Before 09-Dec the topmost there; now its border is 20 from p0 and the first box's 0. It is in fixtures/linked.json
LTIE = box(4, 300, 120, 60, 60)          # 09-Dec: a later box whose left side runs through the line's p0: as near as the first box's border, and on top
LIN = line(5, (120, 120), (150, 140), (180, 160), (210, 180))   # a line inside the first box, each end 20 from its border
FRAME = box(5, 0, 0, 1000, 800)          # a big frame round everything
SMALL = box(4, 30, 30, 50, 50)           # a small box inside the frame, 30 from its left and top sides
def at(x, y, boxes): return f'Links.box_at {{"point": {c(P(x, y))}, "boxes": {c(boxes)}}}'
def py_box_at(x, y, boxes):   # box_at as specs/links.ts gives it, for the expectations of weston's real file (EG_LINKS). The scripts' own cases are worked out by hand
    found, best = None, None
    for b in boxes:
        l, r, t, m = x - b["x"], b["x"] + b["w"] - x, y - b["y"], b["y"] + b["h"] - y
        if min(l, r, t, m) >= 0: d = min(l, r, t, m)
        else: d = (max(-l, 0, -r) ** 2 + max(-t, 0, -m) ** 2) ** 0.5
        if d <= 24 and (best is None or d <= best): found, best = b["id"], d
    return found
script("links_box_at", f"""
# Links.box_at: the box a point is on: the one whose border is nearest, when that is no further than 24px.
# 09-Dec weston: being in a box is irrelevant; arrows touch the edge of the box they point to, or are very near it.
# The first box is x 100..300, y 100..200; the second x 600..800, y 100..200.

# on the border: a side, a corner
{at(300, 150, [LA, LB])}
> 1
{at(100, 100, [LA, LB])}
> 1
# outside it: up to 24px from the border, and no further
{at(312, 150, [LA, LB])}
> 1
{at(324, 150, [LA, LB])}
> 1
{at(325, 150, [LA, LB])}
> null
{at(200, 76, [LA, LB])}
> 1
{at(200, 75, [LA, LB])}
> null
# inside it, the same measure: up to 24px from the nearest side, and no further
{at(124, 150, [LA, LB])}
> 1
{at(125, 150, [LA, LB])}
> null
{at(200, 176, [LA, LB])}
> 1
{at(200, 175, [LA, LB])}
> null
# the middle of the box is 50 from its border: on no box. Being inside counts for nothing
{at(200, 150, [LA, LB])}
> null
# off a corner the distance is the straight one: 12 right and 16 down is 20; 15 and 20 is 25; 7 and 24 is 25.
# 24 right and 24 down (a corner the old grown rect held, had it grown by 24) is 33.9
{at(312, 216, [LA, LB])}
> 1
{at(315, 220, [LA, LB])}
> null
{at(307, 224, [LA, LB])}
> null
{at(324, 224, [LA, LB])}
> null
{at(88, 84, [LA, LB])}
> 1
# the other box; between the two; no boxes at all
{at(650, 90, [LA, LB])}
> 2
{at(450, 150, [LA, LB])}
> null
{at(300, 150, [])}
> null

# a frame round everything: a point deep inside it is far from its border, and not on it, whichever was added first
{at(450, 400, [LA, LB, FRAME])}
> null
{at(450, 400, [FRAME, LA, LB])}
> null
# a box inside the frame has the point that is on its border, though the frame was added later and lies over it
{at(300, 150, [LA, LB, FRAME])}
> 1
# and the frame has what is near its own border
{at(10, 400, [LA, LB, FRAME])}
> 5
{at(1000, 400, [LA, LB, FRAME])}
> 5
# both borders in reach: the nearer has it, in either order. (20, 50) is 20 from the frame's left side and 10 from the small box's;
# (12, 50) is 12 from the frame's and 18 from the small box's
{at(20, 50, [FRAME, SMALL])}
> 4
{at(20, 50, [SMALL, FRAME])}
> 4
{at(12, 50, [FRAME, SMALL])}
> 5
{at(12, 50, [SMALL, FRAME])}
> 5
# equally near (15 from each): the last of the list, the latest added, the topmost
{at(15, 50, [FRAME, SMALL])}
> 4
{at(15, 50, [SMALL, FRAME])}
> 5
# two borders through one point: the same
{at(300, 150, [LA, LTIE])}
> 4
{at(300, 150, [LTIE, LA])}
> 1
# a point inside one box and outside another: only the distances count. (290, 150) is 10 inside the first box and 10 left of the later one: equally near, the later;
# (290, 110) is 10 inside the first and 14.1 off the later one's corner: the first
{at(290, 150, [LA, LTIE])}
> 4
{at(290, 110, [LA, LTIE])}
> 1

# a box of no size is a point, and has what is within 24px of it
{at(7, 31, [box(6, 7, 7, 0, 0)])}
> 6
{at(7, 32, [box(6, 7, 7, 0, 0)])}
> null
{at(19, 23, [box(6, 7, 7, 0, 0)])}
> 6
{at(22, 27, [box(6, 7, 7, 0, 0)])}
> null
# what is refused: no point; what is no list of whole boxes
Links.box_at {{"point": {{"x": 1}}, "boxes": []}}
! *
Links.box_at {{"point": {c(P(1, 1))}, "boxes": [{c(text(9, 0, 0, "hi"))}]}}
! *
""")

def linked(l, afresh, boxes): return f'Links.linked {{"line": {c(l)}, "afresh": {c(afresh)}, "boxes": {c(boxes)}}}'
LFAR = line(3, (0, 0), (100, 0), (200, 0), (300, 0))
LTOP3 = box(6, 540, 120, 60, 60)         # a later box whose right side runs through the line's p3
LDRESSED = line(3, (300, 150), (360, 90), (440, 210), (600, 150), color="#11223380", width=2, kickback=True, dashed=True, label="calls", label_off=P(0, -30))
script("links_linked", f"""
# Links.linked: a line with from_box and to_box as they are among the boxes of its snapshot.
# An end is looked up when it is free, when it is named afresh, or when its box is gone. An end on a box stays on it.

# a free line across two boxes: p0 is on the first, p3 on the second
{linked(whole(LL), [], [LA, LB])}
> {c(L12)}
# both ends on one box (each 20 inside its border); on none
{linked(whole(LIN), [], [LA, LB])}
> {c(whole(LIN, 1, 1))}
{linked(whole(LL), [], [])}
> {c(whole(LL))}
# nothing else of the line changes
{linked(whole(LDRESSED), [], [LA, LB])}
> {c(whole(LDRESSED, 1, 2))}

# an end that is on a box stays on it, though the border of a later box is as near (and on top): only the free end is looked up
{linked(whole(LL, 1, None), [], [LA, LB, LTIE])}
> {c(whole(LL, 1, 2))}
# afresh: the end the user has just put there is looked up, and the topmost box has it
{linked(whole(LL, 1, None), ["p0"], [LA, LB, LTIE])}
> {c(whole(LL, 4, 2))}
# afresh p3, where there is no box: free. p0 is not looked up
{linked(whole(LL, 1, 2), ["p3"], [LA, LTIE])}
> {c(whole(LL, 1, None))}
# both afresh: p3, put on the second box's border, is seated there (09-Dec, seated): 6 into it (its stroke's half and the line's), c2 along
{linked(whole(LL, 1, 2), ["p0", "p3"], [LA, LB, LTIE])}
> {c(whole(LS, 4, 2))}
# seated already: afresh again, it stays where it is
{linked(whole(LS, 4, 2), ["p3"], [LA, LB, LTIE])}
> {c(whole(LS, 4, 2))}
# p3 the same: it stays on its box under a later one, until it is named afresh; and p0 afresh leaves p3 alone
{linked(whole(LL, 1, 2), [], [LA, LB, LTIE, LTOP3])}
> {c(whole(LL, 1, 2))}
{linked(whole(LL, 1, 2), ["p0"], [LA, LB, LTIE, LTOP3])}
> {c(whole(LL, 4, 2))}
# afresh, the later box has it, and seats it: the line runs through that box to its right side, so p3 is pushed back
# into it, 6 before that side (where the line leaves the box is nearer to p3 than where it enters)
{linked(whole(LL, 1, 2), ["p3"], [LA, LB, LTIE, LTOP3])}
> {c(whole(line(3, (300, 150), (400, 150), (494, 150), (594, 150)), 1, 6))}
# p0 is never seated, though it is put afresh on a border
{linked(whole(LL), ["p0"], [LA, LB])}
> {c(whole(LL, 1, 2))}

# a box that is gone: that end is looked up, and is on a box still under it, or free
{linked(whole(LL, 4, 2), [], [LA, LB])}
> {c(whole(LL, 1, 2))}
{linked(whole(LL, 1, 2), [], [LB])}
> {c(whole(LL, None, 2))}
{linked(whole(LL, 1, 2), [], [])}
> {c(whole(LL))}

# a line from the middle of one box to the middle of the other (as the build before 09-Dec linked them): looked up, both ends are free;
# on their boxes already, they stay on them
{linked(whole(line(3, (200, 150), (350, 150), (550, 150), (700, 150))), [], [LA, LB])}
> {c(whole(line(3, (200, 150), (350, 150), (550, 150), (700, 150))))}
{linked(whole(line(3, (200, 150), (350, 150), (550, 150), (700, 150)), 1, 2), [], [LA, LB])}
> {c(whole(line(3, (200, 150), (350, 150), (550, 150), (700, 150)), 1, 2))}

# linked does not ask where an end that is on a box lies: it stays on its box (that it lies there is Doc's doing, with followed)
{linked(whole(LFAR, 2, None), [], [LA, LB])}
> {c(whole(LFAR, 2, None))}
""")

def chg(b, after): return {"id": b["id"], "before": R(b["x"], b["y"], b["w"], b["h"]), "after": R(*after)}
def followed(lines, changes): return f'Links.followed {{"lines": {c(lines)}, "changes": {c(changes)}}}'
LFREE = whole(line(4, (300, 400), (400, 400), (500, 400), (600, 400)))
def ray(x, y, on=1): return whole(line(7, (x, y), (x + 30, y + 30), (870, 770), (900, 800)), on, None)   # p0 on the box, p3 far away and free
def rays(points, after, before=LA):   # where each p0 on the box goes when the box becomes <after>: c1 goes along
    return "\n".join(f"# {why}\n{followed([ray(*a)], [chg(before, after)])}\n> [{c(ray(*b))}]" for a, b, why in points)
script("links_followed", f"""
# Links.followed: where the ends on a box go when the box moves or is resized. The control point of an end goes along
# (p0 takes c1, p3 takes c2); no from_box or to_box changes.

# a box that moved takes its end by the same move; the other end stays
{followed([L12], [chg(LA, (110, 95, 200, 100))])}
> [{c(whole(line(3, (310, 145), (410, 145), (500, 150), (600, 150)), 1, 2))}]
# both boxes moved, each end with its own
{followed([L12], [chg(LA, (110, 95, 200, 100)), chg(LB, (600, 160, 200, 100))])}
> [{c(whole(line(3, (310, 145), (410, 145), (500, 210), (600, 210)), 1, 2))}]
# both ends on the one box: the whole line
{followed([whole(LIN, 1, 1)], [chg(LA, (110, 95, 200, 100))])}
> [{c(whole(line(5, (130, 115), (160, 135), (190, 155), (220, 175)), 1, 1))}]
# every line comes back, in its order: a free one and one on another box as they were
{followed([LFREE, L12, whole(LIN, 1, 1)], [chg(LB, (600, 160, 200, 100))])}
> [{c(LFREE)}, {c(whole(line(3, (300, 150), (400, 150), (500, 210), (600, 210)), 1, 2))}, {c(whole(LIN, 1, 1))}]
# no change, no lines
{followed([L12], [])}
> [{c(L12)}]
{followed([], [chg(LA, (110, 95, 200, 100))])}
> []

# --- a resize: the box (100, 100, 200, 100) becomes twice as wide and twice as high
{rays([((300, 150), (500, 200), "on the right edge, half way down: still on the right edge, half way down"),
       ((100, 100), (100, 100), "the top left corner stays the corner"),
       ((150, 125), (200, 150), "a quarter in from the left and from the top: still a quarter in"),
       ((312, 150), (512, 200), "12px right of the box: still 12px right of it"),
       ((324, 150), (524, 200), "24px right of it, at the end of the reach: still 24px right of it"),
       ((88, 212), (88, 312), "12px left of it and 12px below it: the same distances from the new edges"),
       ((120, 150), (120, 200), "20 inside its left side, in the border (within the reach, 24): 20 inside it still (09-Dec), half way down"),
       ((106, 150), (106, 200), "a head seated 6 into the left side stays 6 into it"),
       ((130, 150), (160, 200), "30 inside its left side, deeper than the reach: 60 inside now. followed does not ask: the end is on its box"),
       ((294, 190), (494, 280), "6 inside the right side and 10 above the bottom: the right side is nearer, so 6 inside it, and in proportion down it"),
       ((200, 150), (300, 200), "the middle of the box (an end the build before 09-Dec put there) is the middle still")], (100, 100, 400, 200))}

# --- resized from its top left corner: the left and top edges move too
{rays([((300, 150), (450, 160), "on the right edge, half way down"),
       ((88, 150), (38, 160), "12px left of the box"),
       ((100, 100), (50, 60), "the top left corner")], (50, 60, 400, 200))}

# --- only higher: the width did not change, so x is as it was; y keeps its place
{rays([((150, 200), (150, 400), "on the bottom edge"),
       ((300, 150), (300, 250), "on the right edge, half way down"),
       ((312, 88), (312, 88), "12px above the box, 12px right of it")], (100, 100, 200, 300))}

# --- shrunk to nothing: what was within is on the point, what was outside keeps its distance
{rays([((300, 150), (100, 100), "on the edge"),
       ((150, 125), (100, 100), "inside"),
       ((312, 212), (112, 112), "12px right of it and below it"),
       ((88, 88), (88, 88), "12px left of it and above it")], (100, 100, 0, 0))}

# --- a box that had no width gets one
{rays([((100, 150), (100, 150), "an end that was on it goes to the left edge"),
       ((112, 150), (162, 150), "one right of it stays as far right of it"),
       ((90, 150), (90, 150), "one left of it as far left")], (100, 100, 50, 100), before=box(1, 100, 100, 0, 100))}

# p3 the same way, with c2
{followed([whole(line(7, (900, 800), (870, 770), (330, 180), (300, 150)), None, 1)], [chg(LA, (100, 100, 400, 200))])}
> [{c(whole(line(7, (900, 800), (870, 770), (530, 230), (500, 200)), None, 1))}]
# a head seated in the second box's left side, the box twice as wide and twice as high: 6 in still, half way down
{followed([whole(LS, 1, 2)], [chg(LB, (600, 100, 400, 200))])}
> [{c(whole(line(3, (300, 150), (400, 150), (506, 200), (606, 200)), 1, 2))}]
""")

def seated(l, b): return f'Links.seated {{"line": {c(l)}, "box": {c(b)}}}'
script("links_seated", f"""
# Links.seated (09-Dec, weston: "i want arrow endpoint to look more like this in terms of the white around it"): an arrow's
# head put on a box sits on its border. p3 goes where the line, along its direction at p3, crosses the box's outline,
# then box.width / 2 + line.width / 2 into the box; c2 goes along, so the direction at p3 is kept. p0 and c1 never move.
# The second box is x 600..800, y 100..200, its stroke 6 wide; the line is 6 wide: 6 in.

# on the left side: 6 in
{seated(whole(LL, 1, 2), LB)}
> {c(whole(LS, 1, 2))}
# short of the border, and past it: slid along the line to the same place
{seated(whole(line(3, (300, 150), (400, 150), (490, 150), (590, 150)), 1, 2), LB)}
> {c(whole(line(3, (300, 150), (400, 150), (506, 150), (606, 150)), 1, 2))}
{seated(whole(line(3, (300, 150), (400, 150), (520, 150), (620, 150)), 1, 2), LB)}
> {c(whole(line(3, (300, 150), (400, 150), (506, 150), (606, 150)), 1, 2))}
# the depth is the box's stroke's half and the line's: a 12 wide box and a 2 wide line, 7 in
{seated(whole(line(3, (300, 150), (400, 150), (500, 150), (600, 150), width=2), 1, 2), dict(LB, width=12))}
> {c(whole(line(3, (300, 150), (400, 150), (507, 150), (607, 150), width=2), 1, 2))}
# nothing else of the line changes. This one is 2 wide (4 in) and comes in from above, along (160, -60) made a unit
{seated(whole(LDRESSED, 1, 2), LB)}
> {c(whole(dict(LDRESSED, c2=P(443.7, 208.6), p3=P(603.7, 148.6)), 1, 2))}

# at a slant (3, 4, 5): the line comes in along (0.8, 0.6) and goes 6 on along it, (4.8, 3.6)
{seated(whole(line(3, (360, -30), (440, 30), (520, 90), (600, 150)), None, 2), LB)}
> {c(whole(line(3, (360, -30), (440, 30), (524.8, 93.6), (604.8, 153.6)), None, 2))}
# a curve: its direction at p3 (from c2) is what counts, not the way from p0. Here 45 degrees down: 6 x 0.7071 each way, to one decimal
{seated(whole(line(3, (300, 150), (400, 150), (560, 110), (600, 150)), 1, 2), LB)}
> {c(whole(line(3, (300, 150), (400, 150), (564.2, 114.2), (604.2, 154.2)), 1, 2))}

# an arrow out of the box towards its right side: where it leaves the box is nearer, so p3 is 6 back inside, before that side
{seated(whole(line(3, (700, 150), (740, 150), (770, 150), (810, 150)), 2, 2), LB)}
> {c(whole(line(3, (700, 150), (740, 150), (754, 150), (794, 150)), 2, 2))}

# coming in along a side (straight down the left side): the crossing is 50 away, more than 48: p3 goes square into the
# nearest side instead, and c2 by as much
{seated(whole(line(3, (600, 0), (600, 20), (600, 50), (600, 150)), None, 2), LB)}
> {c(whole(line(3, (600, 0), (600, 20), (606, 50), (606, 150)), None, 2))}
# outside by a corner, the line passing it by: the side it is beyond (left, as far as above), then square in
{seated(whole(line(3, (590, 0), (590, 20), (590, 50), (590, 90)), None, 2), LB)}
> {c(whole(line(3, (590, 0), (590, 20), (606, 60), (606, 100)), None, 2))}
# a box of no size is a point: p3 goes to it
{seated(whole(line(3, (300, 150), (400, 150), (500, 150), (590, 150)), 1, 9), box(9, 600, 150, 0, 0))}
> {c(whole(line(3, (300, 150), (400, 150), (510, 150), (600, 150)), 1, 9))}

# what is refused: a line that is not whole (no from_box, to_box, file); what is no box
Links.seated {{"line": {c(LL)}, "box": {c(LB)}}}
! *
{seated(whole(LL, 1, 2), text(9, 0, 0, "hi"))}
! *
""")

def tailed(l, b): return f'Links.seated_tail {{"line": {c(l)}, "box": {c(b)}}}'
def lt(p0, c1, c2, p3): return whole(line(3, p0, c1, c2, p3), 1, None)
script("links_seated_tail", f"""
# Links.seated_tail (10-Dec, weston: "snapping on start point for lines"): a line's start put on a box snaps onto its outline,
# where the line leaves it, at no depth; c1 goes along. The first box is x 100..300, y 100..200.

# 10 right of the right side, the line running right: back onto it
{tailed(lt((310, 150), (410, 150), (510, 150), (610, 150)), LA)}
> {c(lt((300, 150), (400, 150), (510, 150), (610, 150)))}
# 20 inside the right side, the line leaving through it: out onto it
{tailed(lt((280, 150), (380, 150), (480, 150), (580, 150)), LA)}
> {c(lt((300, 150), (400, 150), (480, 150), (580, 150)))}
# on the outline already: where it is
{tailed(lt((300, 150), (400, 150), (500, 150), (600, 150)), LA)}
> {c(lt((300, 150), (400, 150), (500, 150), (600, 150)))}
# slanted, 20 right of the box: along the line to the right side
{tailed(lt((320, 140), (420, 190), (520, 240), (620, 290)), LA)}
> {c(lt((300, 130), (400, 180), (520, 240), (620, 290)))}
# 10 inside the top side, the line running down into the box (where it leaves is 90 away): up onto the top side
{tailed(lt((200, 110), (200, 140), (200, 170), (200, 200)), LA)}
> {c(lt((200, 100), (200, 130), (200, 170), (200, 200)))}

# refused: what is no box, what is no line
{tailed(lt((310, 150), (410, 150), (510, 150), (610, 150)), text(9, 0, 0, "hi"))}
! *
Links.seated_tail {{"line": {c(LL)}, "box": {c(LA)}}}
! *
""")

# ---------------------------------------------------------------- Doc
DADD = f'Doc.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#000000"}}\nDoc.add_box {{"rect": {c(R(600, 100, 200, 100))}, "color": "#000000"}}'
def dline(p0, p3): return f'Doc.add_line {{"p0": {c(P(*p0))}, "p3": {c(P(*p3))}, "color": "#000000"}}'
def dpoint(id, point, to): return f'Doc.set_line_point {{"id": {id}, "point": "{point}", "to": {c(P(*to))}}}'
def dmove(ids, dx, dy): return f'Doc.move {{"ids": {c(ids)}, "dx": {dx}, "dy": {dy}}}'
def dresize(id, r): return f'Doc.resize_box {{"id": {id}, "rect": {c(R(*r))}}}'
L4 = line(4, (300, 400), (400, 400), (500, 400), (600, 400))
L5 = line(5, (120, 120), (150, 140), (180, 160), (210, 180))
L5S = line(5, (100, 106.7), (145, 136.7), (190, 166.7), (235, 196.7))   # 09-Dec: L5 as Doc.add_line makes it: p3 seated 6 before the bottom side, straight to it. 10-Dec: p0 snapped back along the line onto the left side
L6 = line(6, (201, 224), (409, 200), (617, 176), (825, 152))
L6S = line(6, (201, 200), (409, 184), (617, 168), (825, 152))   # 10-Dec: L6 as Doc.add_line makes it: p0 snapped up onto the first box's bottom side
B7 = box(7, 250, 380, 100, 100)
B8 = box(8, 300, 120, 60, 60)
B9 = box(9, 400, 300, 400, 300)
B10 = box(10, 590, 380, 40, 40)
script("doc_links_attach", f"""
# Doc, +2: an end is on a box from the moment it is put there, or a box is put under it

{DADD}

# a line drawn from box to box: p0 on the first, p3 on the second, and seated on its border (09-Dec): 6 in, the line straight to it
{dline((300, 150), (600, 150))}
Doc.elements
> [{c(LA)}, {c(LB)}, {c(D12)}]
# drawn on empty paper: both ends free
{dline((300, 400), (600, 400))}
# drawn inside one box, each end 20 from its border: both ends on it. p3 is seated where the line leaves the box (the bottom side,
# 36 on along it; the left side, where it came in, is 132 back), 6 before that side
{dline((120, 120), (210, 180))}
# 24px outside a box (here below the first) is on it; 25px outside (right of the second) is not
{dline((201, 224), (825, 152))}
Doc.elements
> [*, *, *, {c(whole(L4))}, {c(whole(L5S, 1, 1))}, {c(whole(L6S, 1, None))}]

# set_line_point: an end let go on a box is on it; the other end is not touched. Here 5 below the bottom side, the line running along
# it: seated square into that side, 6 in (09-Dec), c2 along
{dpoint(4, "p3", (650, 205))}
Doc.elements
> [*, *, *, {c(whole(line(4, (300, 400), (400, 400), (550, 194), (650, 194)), None, 2))}, *, *]
# let go elsewhere near its border, here 10 inside the bottom side: still on it
{dpoint(4, "p3", (700, 190))}
Doc.elements
> [*, *, *, {{"id": 4, "from_box": null, "to_box": 2}}, *, *]
# let go in the middle of the box, 50 from its border: free. Being inside a box counts for nothing
{dpoint(4, "p3", (700, 150))}
Doc.elements
> [*, *, *, {{"id": 4, "p3": {c(P(700, 150))}, "from_box": null, "to_box": null}}, *, *]
# let go off it: free
{dpoint(4, "p3", (600, 400))}
Doc.elements
> [*, *, *, {c(whole(L4))}, *, *]
# from one box to the other; it snaps onto the outline (10-Dec): 20 inside the top side, the line running along it, so square up to it
{dpoint(3, "p0", (700, 120))}
Doc.elements
> [*, *, {c(whole(line(3, (700, 100), (802, 100), (504, 150), (606, 150)), 2, 2))}, ...]
{dpoint(3, "p0", (300, 150))}
# a control point moves no end: nothing is looked up
{dpoint(3, "c1", (400, 50))}
Doc.elements
> [*, *, {c(whole(line(3, (300, 150), (400, 50), (504, 150), (606, 150)), 1, 2))}, ...]
{dpoint(3, "c1", (400, 150))}

# add_box: a box drawn with its border in reach of a free end takes it (the end is 20 inside its top side)
Doc.add_box {{"rect": {c(R(250, 380, 100, 100))}, "color": "#000000"}}
Doc.elements
> [*, *, *, {c(whole(L4, 7, None))}, *, *, {c(B7)}]
# a box drawn with its border through an end that is on a box does not: the line stays on the first box, though the new one is as near and on top
Doc.add_box {{"rect": {c(R(300, 120, 60, 60))}, "color": "#000000"}}
Doc.elements
> [*, *, {c(D12C)}, *, *, *, *, {c(B8)}]
# nor when the line's other end is let go somewhere: only the end that was put is looked up (and seated: back to 606)
{dpoint(3, "p3", (610, 150))}
Doc.elements
> [*, *, {c(D12C)}, ...]
{dpoint(3, "p3", (600, 150))}
# until the user lets that end go there again: now, of two borders as near, the topmost box has it
{dpoint(3, "p0", (300, 150))}
Doc.elements
> [*, *, {c(dict(D12C, from_box=8))}, ...]

# remove: the box on top is gone, and the end is on the box it is still in reach of. The line stays where it is
Doc.remove {{"ids": [8]}}
Doc.elements
> [*, *, {c(D12C)}, *, *, *, *]
# no box in reach: free
Doc.remove {{"ids": [2]}}
Doc.elements
> [{c(LA)}, {c(dict(D12C, to_box=None))}, {c(whole(L4, 7, None))}, {c(whole(L5S, 1, 1))}, {c(whole(L6S, 1, None))}, {c(B7)}]
# a box removed together with a line on it: the other lines that were on it are free
Doc.remove {{"ids": [1, 5]}}
Doc.elements
> [{c(dict(D12C, from_box=None, to_box=None))}, {c(whole(L4, 7, None))}, {c(whole(L6S))}, {c(B7)}]

# a frame drawn round a free end takes nothing: the end of line 4 at (600, 400) is 100 inside its top side
Doc.add_box {{"rect": {c(R(400, 300, 400, 300))}, "color": "#000000"}}
Doc.elements
> [{c(dict(D12C, from_box=None, to_box=None))}, {c(whole(L4, 7, None))}, {c(whole(L6S))}, {c(B7)}, {c(B9)}]
# a small box drawn inside the frame, its left side 10 from that end, takes it
Doc.add_box {{"rect": {c(R(590, 380, 40, 40))}, "color": "#000000"}}
Doc.elements
> [*, {c(whole(L4, 7, 10))}, *, *, {c(B9)}, {c(B10)}]
# the small box removed: the end is free again, in the middle of the frame
Doc.remove {{"ids": [10]}}
Doc.elements
> [*, {c(whole(L4, 7, None))}, *, *, {c(B9)}]
""")

script("doc_links_follow", f"""
# Doc, +2: an end on a box follows it when it moves or is resized; a free end stays, unless a box comes to lie under it

{DADD}
{dline((300, 150), (600, 150))}
{dline((300, 400), (600, 400))}

# (09-Dec: the first line's head is seated 6 into the second box, at 606, and the line straight to it: c1 402, c2 504)
# a box moved alone takes the end that is on it, with its control point; the other end stays
{dmove([1], 0, 60)}
Doc.elements
> [{c(box(1, 100, 160, 200, 100))}, {c(LB)}, {c(whole(line(3, (300, 210), (402, 210), (504, 150), (606, 150)), 1, 2))}, {c(whole(L4))}]
# both boxes moved: both ends follow, so the whole line goes along
{dmove([1, 2], 10, 0)}
Doc.elements
> [{c(box(1, 110, 160, 200, 100))}, {c(box(2, 610, 100, 200, 100))}, {c(whole(line(3, (310, 210), (412, 210), (514, 150), (616, 150)), 1, 2))}, {c(whole(L4))}]
# the boxes and the line moved together: the line shifts once, not twice, and stays on them
{dmove([1, 2, 3], -10, 0)}
Doc.elements
> [{c(box(1, 100, 160, 200, 100))}, {c(LB)}, {c(whole(line(3, (300, 210), (402, 210), (504, 150), (606, 150)), 1, 2))}, {c(whole(L4))}]

# the line moved alone: its ends are looked up where they land. A little: still on the boxes, and the head, put down afresh, is
# seated again: back to 606, c2 with it; the tail snaps back onto the first box's right side (10-Dec): back to 300, c1 with it
{dmove([3], 5, 0)}
Doc.elements
> [*, *, {c(whole(line(3, (300, 210), (402, 210), (504, 150), (606, 150)), 1, 2))}, *]
# away: both free
{dmove([3], 0, 300)}
Doc.elements
> [*, *, {c(whole(line(3, (300, 510), (402, 510), (504, 450), (606, 450))))}, *]
# back onto them: on them again
{dmove([3], -5, -300)}
Doc.elements
> [*, *, {c(whole(line(3, (300, 210), (402, 210), (504, 150), (606, 150)), 1, 2))}, *]
# the line moved with one of its boxes: that end stays on it, the other is looked up where it lands (here: off its box)
{dmove([1, 3], 0, 100)}
Doc.elements
> [{c(box(1, 100, 260, 200, 100))}, {c(LB)}, {c(whole(line(3, (300, 310), (402, 310), (504, 250), (606, 250)), 1, None))}, {c(whole(L4))}]

# a box moved to where a free end is on its border takes it
{dmove([2], 0, 100)}
Doc.elements
> [*, {c(box(2, 600, 200, 200, 100))}, {c(whole(line(3, (300, 310), (402, 310), (504, 250), (606, 250)), 1, 2))}, {c(whole(L4))}]
# and takes it along from then on
{dmove([2], 50, 0)}
Doc.elements
> [*, {c(box(2, 650, 200, 200, 100))}, {c(whole(line(3, (300, 310), (402, 310), (554, 250), (656, 250)), 1, 2))}, {c(whole(L4))}]

# a box moved to where its border runs through an end that is on another box does not take it, and does not move it when it goes
Doc.add_box {{"rect": {c(R(0, 0, 40, 40))}, "color": "#000000"}}
{dmove([5], 300, 290)}
Doc.elements
> [*, *, {c(whole(line(3, (300, 310), (402, 310), (554, 250), (656, 250)), 1, 2))}, *, {c(box(5, 300, 290, 40, 40))}]
# the line moved together with its boxes stays on them, though the borders of other boxes are in reach of both its ends where they land
Doc.add_box {{"rect": {c(R(630, 240, 40, 40))}, "color": "#000000"}}
{dmove([1, 2, 3], 0, 10)}
Doc.elements
> [{c(box(1, 100, 270, 200, 100))}, {c(box(2, 650, 210, 200, 100))}, {c(whole(line(3, (300, 320), (402, 320), (554, 260), (656, 260)), 1, 2))}, *, *, *]
{dmove([1, 2, 3], 0, -10)}
{dmove([5], 0, -200)}
Doc.elements
> [*, *, {c(whole(line(3, (300, 310), (402, 310), (554, 250), (656, 250)), 1, 2))}, *, {c(box(5, 300, 90, 40, 40))}, {c(box(6, 630, 240, 40, 40))}]

# resize_box: the end on the right edge, half way down, is there still when the box is bigger.
# And the bigger box's bottom side is now 20 below the free line's p0 (300, 400), and the box takes it
{dresize(1, (100, 260, 400, 160))}
Doc.elements
> [{c(box(1, 100, 260, 400, 160))}, *, {c(whole(line(3, (500, 340), (602, 340), (554, 250), (656, 250)), 1, 2))}, {c(whole(L4, 1, None))}, *, *]
# resized back: the first line's end is back, and the line the box took follows it too: its p0, 20 above the bottom side (in the
# border, within the reach), keeps that depth (09-Dec), and its place in proportion along the side
{dresize(1, (100, 260, 200, 100))}
Doc.elements
> [{c(box(1, 100, 260, 200, 100))}, *, {c(whole(line(3, (300, 310), (402, 310), (554, 250), (656, 250)), 1, 2))}, {c(whole(line(4, (200, 340), (300, 340), (500, 400), (600, 400)), 1, None))}, *, *]

# what is refused changes no line
{dmove([1, 99], 5, 5)}
! *
{dresize(3, (0, 0, 10, 10))}
! *
Doc.elements
> [*, *, {c(whole(line(3, (300, 310), (402, 310), (554, 250), (656, 250)), 1, 2))}, {c(whole(line(4, (200, 340), (300, 340), (500, 400), (600, 400)), 1, None))}, *, *]

# a box that grows keeps an end in its border as deep (09-Dec; before, line 4's p0 went 80 up here, out of the reach): 20 above
# the bottom side still when the box is four times as high. It goes along when the box moves
{dresize(1, (100, 260, 200, 400))}
Doc.elements
> [{c(box(1, 100, 260, 200, 400))}, *, {c(whole(line(3, (300, 460), (402, 460), (554, 250), (656, 250)), 1, 2))}, {c(whole(line(4, (200, 640), (300, 640), (500, 400), (600, 400)), 1, None))}, *, *]
{dmove([1], 10, 0)}
Doc.elements
> [*, *, {{"id": 3, "p0": {c(P(310, 460))}, "from_box": 1}}, {c(whole(line(4, (210, 640), (310, 640), (500, 400), (600, 400)), 1, None))}, *, *]
# the user lets that end go 50 above the bottom side, deeper than the reach: it is looked up, and is free
{dpoint(4, "p0", (210, 610))}
Doc.elements
> [*, *, *, {c(whole(line(4, (210, 610), (310, 610), (500, 400), (600, 400))))}, *, *]
""")

# set_state: a document with what only a history or a file can hold
SX = {"page": PAGE, "palette": ["#000000", "#ffffff"], "snapshots": {"order": [0, 1], "names": {"0": "snapshot_0", "1": "snapshot_1"}, "current": 0, "counter": 2, "files": {}},
      "elements": {"by_snapshot": {"0": [LA, LB, L12, LTOP, whole(L5)], "1": [LA, whole(L5)]}, "next_id": 6}}
SX_LINKED = json.loads(json.dumps(SX)); SX_LINKED["elements"]["by_snapshot"]["0"][4] = whole(L5, 1, 1); SX_LINKED["elements"]["by_snapshot"]["1"][1] = whole(L5, 1, 1)
def sx(els0, els1=None):
    st = json.loads(json.dumps(SX)); st["elements"]["by_snapshot"]["0"] = els0
    if els1 is not None: st["elements"]["by_snapshot"]["1"] = els1
    return f'Doc.set_state {{"state": {c(st)}}}'
TX9 = text(4, 120, 300, "hello")
script("doc_links_snapshots", f"""
# Doc, +2: a line and its boxes are of one snapshot; set_state takes the lines as they are; link_free_ends

{DADD}
{dline((300, 150), (600, 150))}
# (09-Dec: its head seated on the second box: D12)

# new_snapshot: the copied line is on the copies of its boxes (the ids are kept)
Doc.new_snapshot
Doc.elements
> [{c(LA)}, {c(LB)}, {c(D12)}]
# a box moved here takes this snapshot's line along, and not the other snapshot's
{dmove([1], 0, 60)}
Doc.elements
> [{c(box(1, 100, 160, 200, 100))}, {c(LB)}, {c(whole(line(3, (300, 210), (402, 210), (504, 150), (606, 150)), 1, 2))}]
Doc.elements_of {{"snapshot": 0}}
> [{c(LA)}, {c(LB)}, {c(D12)}]
# a box removed here frees this snapshot's line only
Doc.remove {{"ids": [2]}}
Doc.elements
> [*, {c(whole(line(3, (300, 210), (402, 210), (504, 150), (606, 150)), 1, None))}]
Doc.elements_of {{"snapshot": 0}}
> [{c(LA)}, {c(LB)}, {c(D12)}]
# and the other way round
Doc.select_snapshot {{"id": 0}}
{dmove([2], 0, 60)}
Doc.elements
> [{c(LA)}, {c(box(2, 600, 160, 200, 100))}, {c(whole(line(3, (300, 150), (402, 150), (504, 210), (606, 210)), 1, 2))}]
Doc.elements_of {{"snapshot": 1}}
> [{c(box(1, 100, 160, 200, 100))}, {c(whole(line(3, (300, 210), (402, 210), (504, 150), (606, 150)), 1, None))}]

# set_state takes the lines as they are: line 3 stays on box 1 though box 4 lies over its p0,
# and line 5, free in both snapshots though it lies inside box 1, is not looked up
Doc.set_state {{"state": {c(SX)}}}
Doc.get_state
> {c(SX)}
# link_free_ends: the free ends are looked up, in every snapshot; an end that is on a box stays on it
Doc.link_free_ends
Doc.get_state
> {c(SX_LINKED)}
# again: nothing is free any more, nothing changes
Doc.link_free_ends
Doc.get_state
> {c(SX_LINKED)}
# new_snapshot copies a line as it is, and looks nothing up: in the copy too line 3 is on box 1, under box 4
Doc.new_snapshot
Doc.current_snapshot
> 2
Doc.elements
> {c(SX_LINKED["elements"]["by_snapshot"]["0"])}
# a document with no lines, and a new one
Doc.reset
Doc.link_free_ends
Doc.get_state
> {c(NEW_STATE)}

# set_state refuses a line on what is not a box of its own snapshot. First the same documents with a good line: taken
{sx([LA, TX9, whole(LL, 1, 1)])}
{sx([LA, TX9, whole(LL, 1, None)], [LA, LB, whole(LL, 2, 2)])}
Doc.get_state
> {{"elements": {{"by_snapshot": {{"0": [*, *, {{"from_box": 1, "to_box": null}}], "1": [*, *, {{"from_box": 2, "to_box": 2}}]}}}}}}
# on a text; on an id that is not there; on itself; on a box that only the other snapshot has
{sx([LA, TX9, whole(LL, 4, 1)])}
! *
{sx([LA, TX9, whole(LL, 1, 9)])}
! *
{sx([LA, TX9, whole(LL, 3, None)])}
! *
{sx([LA, TX9, whole(LL, 2, None)], [LA, LB, whole(LL, 2, 2)])}
! *
# what is no id: a string, a negative number, a fraction; and a line without the two is not a whole line
{sx([LA, TX9, whole(LL, "1", None)])}
! *
{sx([LA, TX9, whole(LL, -1, None)])}
! *
{sx([LA, TX9, whole(LL, 1.5, None)])}
! *
{sx([LA, TX9, LL])}
! *
{sx([LA, TX9, dict(LL, from_box=1)])}
! *
# nothing changed when it was refused
Doc.get_state
> {{"elements": {{"by_snapshot": {{"0": [*, *, {{"from_box": 1, "to_box": null}}], "1": [*, *, {{"from_box": 2, "to_box": 2}}]}}}}}}
""")

# ---------------------------------------------------------------- Format
SMALL = {"page": PAGE, "palette": ["#000000"], "snapshots": {"order": [0], "names": {"0": "a"}, "current": 0, "counter": 1, "files": {}},
         "elements": {"by_snapshot": {"0": [box(1, 0, 0, 10, 10), whole(line(2, (0, 0), (1, 1), (2, 2), (3, 3)), 1, None)]}, "next_id": 3}}
def v2file(els0, els1): return {"format": "diagrammer", "version": 2, "page": PAGE, "palette": ["#000000"], "current": 0, "snap_counter": 2, "next_id": 9,
                                "snapshots": [{"id": 0, "name": "a", "elements": els0}, {"id": 1, "name": "b", "elements": els1}]}
def links_of(a0, b0, a1, b1): return f'> {{"elements": {{"by_snapshot": {{"0": [*, *, {{"id": 3, "from_box": {c(a0)}, "to_box": {c(b0)}}}], "1": [*, {{"id": 3, "from_box": {c(a1)}, "to_box": {c(b1)}}}]}}}}}}'
def fdecode(a0, b0, a1, b1): return f'Format.decode {{"file": {c(v2file([LA, TX9, whole(LL, a0, b0)], [LB, whole(LL, a1, b1)]))}}}'
V1_LINKS = {"format": "diagrammer", "version": 1, "snapshots": [{"name": "a", "elements": [LA, dict(LL, id=3, from_box=1, to_box=None)]}]}
script("format_links", f"""
# Format, +2: a line's from_box and to_box in the file. Still version 2: two more keys on a line. Format looks nothing up

# encode: they are written after label_off, null for a free end
Format.encode {{"state": {c(SMALL)}}}
> {json.dumps(text_of(file_of(SMALL)))}

# decode: kept as they are when they name a box of the line's own snapshot (here box 1 in the first snapshot, box 2 in the second)
{fdecode(1, 1, 2, None)}
{links_of(1, 1, 2, None)}
# a file the core wrote has neither: null for both
Format.decode {{"file": {c(file_of(TWO_STATE))}}}
> {c(TWO_FREE)}
Format.decode {{"file": {c(v2file([LA, TX9, LL], [LB, dict(LL, to_box=2)]))}}}
{links_of(None, None, None, 2)}
# what names no box of the line's own snapshot is read as null, and the other end is kept:
# a text's id; an id that is not there; the line's own id; a box that only the other snapshot has
{fdecode(4, 1, 2, 9)}
{links_of(None, 1, 2, None)}
{fdecode(3, 2, 1, 2)}
{links_of(None, None, None, 2)}
# what is no id at all
{fdecode("1", -1, 1.5, True)}
{links_of(None, None, None, None)}

# such a file is still a diagram
Format.problem {{"file": {c(v2file([LA, TX9, whole(LL, 4, "x")], [LB, LL]))}}}
> null

# version 1: dropped, also where they were right (Doc.link_free_ends looks every end up after the load)
Format.decode {{"file": {c(V1_LINKS)}}}
> {{"elements": {{"by_snapshot": {{"0": [*, {{"id": 3, "from_box": null, "to_box": null}}]}}}}}}
""")

# ---------------------------------------------------------------- fixtures of +2
# linked.json: a file written since +2, exactly as Format.encode writes it. Its first snapshot holds what only the stored link can say:
# line 3 is on box 1 though box 4, added later, lies over its p0. In the second snapshot box 1 was moved down, and its lines went along.
LK6 = whole(line(6, (300, 400), (400, 400), (500, 400), (600, 400)))   # a free line on empty paper
LK0 = [LA, LB, L12, LTOP, whole(L5, 1, 1), LK6]
LK1 = [box(1, 100, 160, 200, 100), LB, whole(line(3, (300, 210), (400, 210), (500, 150), (600, 150)), 1, 2), LTOP,
       whole(line(5, (120, 180), (150, 200), (180, 220), (210, 240)), 1, 1), LK6]
LINKED_STATE = {"page": PAGE, "palette": ["#000000", "#ffffff"], "snapshots": {"order": [0, 1], "names": {"0": "before", "1": "after"}, "current": 1, "counter": 2, "files": {}},
                "elements": {"by_snapshot": {"0": LK0, "1": LK1}, "next_id": 7}}
LINKED_TEXT = text_of(file_of(LINKED_STATE))                    # +3: what loading that file and writing it again gives: every line has file null
LINKED_TEXT_PLUS2 = text_of(file_of(as_plus2(LINKED_STATE)))    # the file as +2 wrote it: no file key. Kept byte for byte: an old file that must still open
write(FX + "/linked.json", LINKED_TEXT_PLUS2)
# kept_links.json (09-Dec): a file as the build before the follow-up wrote it, with links the nearest-border rule would not give: line 3 runs from the middle
# of box 1 to the middle of box 2 (50 from either border: looked up, both ends would be free), line 4 says it is on box 2 though its p0 is on box 1's border.
# A stored link is not looked up again: the file opens as it was saved
KL3 = whole(line(3, (200, 150), (350, 150), (550, 150), (700, 150)), 1, 2)
KL4 = whole(line(4, (300, 150), (350, 250), (400, 300), (450, 400)), 2, None)
KEPT_STATE = {"page": PAGE, "palette": ["#000000", "#ffffff"], "snapshots": {"order": [0], "names": {"0": "snapshot_0"}, "current": 0, "counter": 1, "files": {}},
              "elements": {"by_snapshot": {"0": [LA, LB, KL3, KL4]}, "next_id": 5}}
KEPT_TEXT = text_of(file_of(KEPT_STATE))
write(FX + "/kept_links.json", KEPT_TEXT)
# stale_links.json: a version 2 file changed by hand: its line says it is on a text and on a box that is not there. Both ends lie on box 1
STALE = file_of({"page": PAGE, "palette": ["#000000", "#ffffff"], "snapshots": {"order": [0], "names": {"0": "snapshot_0"}, "current": 0, "counter": 1, "files": {}},
                 "elements": {"by_snapshot": {"0": [LA, text(2, 120, 300, "hello"), whole(line(3, (120, 120), (150, 140), (180, 160), (210, 180)), 2, 9)]}, "next_id": 4}})
write(FX + "/stale_links.json", text_of(as_plus2(STALE)))
for n in ("linked.json", "stale_links.json", "kept_links.json"): H[n] = sha(FX + "/" + n)

# ---------------------------------------------------------------- Diagram
GADD = f'Diagram.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#000000"}}\nDiagram.add_box {{"rect": {c(R(600, 100, 200, 100))}, "color": "#000000"}}'
L3_DOWN = whole(line(3, (300, 210), (402, 210), (504, 150), (606, 150)), 1, 2)   # 09-Dec: D12 after box 1 moved down 60
NEW3 = {"page": PAGE, "palette": START_PALETTE, "snapshots": {"order": [0], "names": {"0": "snapshot_0"}, "current": 0, "counter": 1, "files": {}},
        "elements": {"by_snapshot": {"0": [LA, LB, D12]}, "next_id": 4}}
script("diagram_links", f"""
# Diagram, +2: a line that follows its box changes in the same step as the box, so one undo takes both back

Diagram.new_diagram
{GADD}
Diagram.add_line {{"p0": {c(P(300, 150))}, "p3": {c(P(600, 150))}, "color": "#000000"}}
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(D12)}]
# the file says which boxes the line is on
Diagram.file_text
> {json.dumps(text_of(file_of(NEW3)))}

# the box moved: the line's end went along. One step, labelled by what was named; the selection is as it was (the line just drawn)
Diagram.move {{"ids": [1], "dx": 0, "dy": 60}}
Diagram.elements
> [{c(box(1, 100, 160, 200, 100))}, {c(LB)}, {c(L3_DOWN)}]
Diagram.undo_label
> "move 1 element"
Diagram.selected
> [3]
# one undo: the box and the line are back; one redo: both are moved again
Diagram.undo
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(D12)}]
Diagram.undo_label
> "add line"
Diagram.redo
Diagram.elements
> [{c(box(1, 100, 160, 200, 100))}, {c(LB)}, {c(L3_DOWN)}]
Diagram.undo

# resize: the same
Diagram.resize_box {{"id": 1, "rect": {c(R(100, 100, 400, 200))}}}
Diagram.elements
> [{c(box(1, 100, 100, 400, 200))}, *, {c(whole(line(3, (500, 200), (602, 200), (504, 150), (606, 150)), 1, 2))}]
Diagram.undo_label
> "resize box"
Diagram.undo
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(D12)}]

# the box deleted: the line stays and its end is free. Undone, the box is back and the line is on it again
Diagram.remove {{"ids": [1]}}
Diagram.elements
> [{c(LB)}, {c(whole(LSD, None, 2))}]
Diagram.undo_label
> "delete 1 element"
Diagram.undo
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(D12)}]

# an end dragged off its box and undone: on it again
Diagram.set_line_point {{"id": 3, "point": "p3", "to": {c(P(600, 400))}}}
Diagram.elements
> [*, *, {c(whole(line(3, (300, 150), (402, 150), (498, 400), (600, 400)), 1, None))}]
# a box drawn under the free end takes it, in the step that adds the box
Diagram.add_box {{"rect": {c(R(550, 380, 100, 100))}, "color": "#000000"}}
Diagram.elements
> [*, *, {c(whole(line(3, (300, 150), (402, 150), (498, 400), (600, 400)), 1, 4))}, {c(box(4, 550, 380, 100, 100))}]
Diagram.undo_label
> "add box"
Diagram.undo
Diagram.elements
> [*, *, {c(whole(line(3, (300, 150), (402, 150), (498, 400), (600, 400)), 1, None))}]
Diagram.undo
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(D12)}]
Diagram.undo_label
> "add line"

# dirty goes by the document: a line that followed is part of the step that made it dirty, and of the undo that makes it clean
Diagram.mark_saved {{"path": "/tmp/diagrammer-test-dir/links.json"}}
Diagram.is_dirty
> false
Diagram.move {{"ids": [2], "dx": 0, "dy": 60}}
Diagram.is_dirty
> true
Diagram.undo
Diagram.is_dirty
> false
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(D12)}]

# a new snapshot has its own boxes and lines: moving a box in it leaves the first snapshot's line alone
Diagram.new_snapshot
Diagram.move {{"ids": [1], "dx": 0, "dy": 60}}
Diagram.elements
> [{c(box(1, 100, 160, 200, 100))}, {c(LB)}, {c(L3_DOWN)}]
Diagram.select_snapshot {{"id": 0}}
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(D12)}]
""")

eg_lines = [e for e in eg_s0 if e["type"] == "line"]
EG_BOXES = [e for e in eg_s0 if e["type"] == "box"]
EG_LINKS = ", ".join(c({"id": e["id"], "from_box": py_box_at(e["p0"]["x"], e["p0"]["y"], EG_BOXES), "to_box": py_box_at(e["p3"]["x"], e["p3"]["y"], EG_BOXES)}) if e["type"] == "line" else "*" for e in eg_s0)
EG_CHANGED = sum(1 for e in eg_s0 if e["type"] == "line" and (e["from_box"], e["to_box"]) != (py_box_at(e["p0"]["x"], e["p0"]["y"], EG_BOXES), py_box_at(e["p3"]["x"], e["p3"]["y"], EG_BOXES)))
EG_NOTE = "every line gets what v1 wrote: each of its ends is on a border or near one, or far from any" if EG_CHANGED == 0 else f"{EG_CHANGED} of its lines come out otherwise than v1 wrote them"
script("diagram_links_load", f"""
# Diagram.load_diagram, +2: every kind of file opens with its lines on their boxes.
# Run from backend/.

# --- a file the core wrote (fixtures/two_snapshots.json: its line has no from_box, no to_box): looked up on the way in
Diagram.load_diagram {fx("two_snapshots.json")}
Diagram.is_dirty
> false
Diagram.can_undo
> false
Diagram.select_snapshot {{"id": 0}}
Diagram.elements
> [{c(B1)}, {c(B2)}, {c(whole(L3, 1, 2))}, {c(T4)}, {c(S5)}]
# and the line follows from the first move on
Diagram.move {{"ids": [2], "dx": 0, "dy": 60}}
Diagram.elements
> [*, {{"id": 2, "y": 160}}, {{"id": 3, "p0": {c(P(300, 150))}, "c1": {c(P(360, 150))}, "c2": {c(P(440, 210))}, "p3": {c(P(500, 210))}, "from_box": 1, "to_box": 2}}, *, *]

# --- a file written since +2 (fixtures/linked.json): it opens as it was saved. Written back it is the same but for the key +3 adds: every line has file null
Diagram.load_diagram {fx("linked.json")}
Diagram.file_text
> {json.dumps(LINKED_TEXT)}
Diagram.is_dirty
> false
Diagram.elements
> {c(LK1)}
# the stored links are kept, and a free line stays free. (Under the rule before 09-Dec a look-up put line 3 on box 4, which lies over its p0; now box 1's border is the nearer anyway: fixtures/kept_links.json, below, has links that a look-up would not give)
Diagram.select_snapshot {{"id": 0}}
Diagram.elements
> {c(LK0)}
# so box 4 moved leaves the line alone, and box 1 moved takes it (and the line inside it) along
Diagram.move {{"ids": [4], "dx": 0, "dy": 400}}
Diagram.elements
> [*, *, {c(L12)}, {c(box(4, 280, 520, 60, 60))}, *, *]
Diagram.move {{"ids": [1], "dx": 0, "dy": 60}}
Diagram.elements
> [*, *, {c(whole(line(3, (300, 210), (400, 210), (500, 150), (600, 150)), 1, 2))}, *, {c(whole(line(5, (120, 180), (150, 200), (180, 220), (210, 240)), 1, 1))}, {c(LK6)}]

# --- a version 2 file changed by hand (fixtures/stale_links.json): its line says it is on a text and on a box that is not there.
# It opens, and both ends are looked up: each is 20 inside box 1's border, and on it
Diagram.fixture_problem {fx("stale_links.json")}
> null
Diagram.load_diagram {fx("stale_links.json")}
Diagram.elements
> [*, *, {{"id": 3, "from_box": 1, "to_box": 1}}]

# --- a file whose stored links a look-up would not give (fixtures/kept_links.json: a line from the middle of one box to the middle of the other,
# as the build before 09-Dec linked it; a line that says it is on box 2 with its end on box 1's border): it opens as it was saved
Diagram.load_diagram {fx("kept_links.json")}
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(KL3)}, {c(KL4)}]
Diagram.file_text
> {json.dumps(KEPT_TEXT)}
Diagram.is_dirty
> false
# and the links hold: box 1 moved takes line 3's end along, 50 inside it as it was, and leaves line 4, which is on box 2
Diagram.move {{"ids": [1], "dx": 0, "dy": 60}}
Diagram.elements
> [*, *, {c(whole(line(3, (200, 210), (350, 210), (550, 150), (700, 150)), 1, 2))}, {c(KL4)}]
# only when the user lets such an end go again is it looked up: let go where it is, in the middle of the box, it is free
Diagram.set_line_point {{"id": 3, "point": "p0", "to": {c(P(200, 210))}}}
Diagram.elements
> [*, *, {c(whole(line(3, (200, 210), (350, 210), (550, 150), (700, 150)), None, 2))}, {c(KL4)}]

# --- version 1 (fixtures/v1_minimal.json): the file's own from_box 1, to_box null are not read: both ends are looked up. p0 is 22.4 from the box's corner, p3 is 10 inside its right side
Diagram.load_diagram {fx("v1_minimal.json")}
Diagram.select_snapshot {{"id": 0}}
Diagram.elements
> [*, {{"id": 2, "from_box": 1, "to_box": 1}}]

# --- weston's real version 1 diagram: v1 wrote from_box and to_box when it saved, by the rule before 09-Dec, and they are not read.
# Looked up here by the nearest border, {EG_NOTE}
Diagram.load_diagram {fx("v1_egstagram.json")}
Diagram.elements
> [{EG_LINKS}]
Diagram.is_dirty
> false
""")

# ---------------------------------------------------------------- Gui
GLB = 'Gui.add_box {"x": 600, "y": 100, "w": 200, "h": 100}'
script("gui_links", f"""
# Gui, +2: no new event. The events there are put a line on its boxes and take it along, one undo step each.
# Run from backend/.

{START}
{GB1}
{GLB}
Gui.take_tool {{"tool": "line"}}
# a line drawn from box to box: the vsj's line says which
Gui.add_line {{"p0": {c(P(300, 150))}, "p3": {c(P(600, 150))}}}
Gui.get_full_vsj
> {{"tools": {{"tool": "move"}}, "canvas": {{"order": [1, 2, 3], "elements": {{"3": {c(D12)}}}, "selected": [3]}}}}

# the box dragged and let go: one event, and its patch holds the box and the end of the line that went along
Gui.select {{"ids": [1], "mode": "set"}}
Gui.move_selection {{"dx": 0, "dy": 60}}
Gui.get_pending_diff
> [{{"op": "replace", "path": "/history/undo_label", "value": "move 1 element"}}, {{"op": "replace", "path": "/snapshots/by_id/0/svg", "value": *}},
> {{"op": "replace", "path": "/canvas/elements/1/y", "value": 160}},
> {{"op": "replace", "path": "/canvas/elements/3/p0/y", "value": 210}}, {{"op": "replace", "path": "/canvas/elements/3/c1/y", "value": 210}}]
# one undo: both back, and the box is still the one selected
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"1": {c(LA)}, "3": {c(D12)}}}, "selected": [1]}}, "history": {{"undo_label": "select", "redo_label": "move 1 element"}}}}
Gui.redo
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"1": {{"y": 160}}, "3": {c(L3_DOWN)}}}}}}}

# a corner handle let go: the end keeps its place on the box's edge
Gui.resize_box {{"id": 1, "x": 100, "y": 160, "w": 400, "h": 200}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {c(whole(line(3, (500, 260), (602, 260), (504, 150), (606, 150)), 1, 2))}}}}}, "history": {{"undo_label": "resize box"}}}}

# an end handle let go off its box, and on it again
Gui.set_line_point {{"id": 3, "point": "p3", "x": 900, "y": 500}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"p3": {c(P(900, 500))}, "from_box": 1, "to_box": null}}}}}}}}
Gui.get_pending_diff
> [*, *, {{"op": "replace", "path": "/canvas/elements/3/c2/x", "value": 798}}, {{"op": "replace", "path": "/canvas/elements/3/c2/y", "value": 500}},
> {{"op": "replace", "path": "/canvas/elements/3/p3/x", "value": 900}}, {{"op": "replace", "path": "/canvas/elements/3/p3/y", "value": 500}}, {{"op": "replace", "path": "/canvas/elements/3/to_box", "value": null}}]
Gui.set_line_point {{"id": 3, "point": "p3", "x": 600, "y": 150}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {c(whole(line(3, (500, 260), (602, 260), (504, 150), (606, 150)), 1, 2))}}}}}}}

# the box deleted: the line stays, its end free; undone, it is on the box again
Gui.delete_selection
Gui.get_full_vsj
> {{"canvas": {{"order": [2, 3], "elements": {{"3": {c(whole(line(3, (500, 260), (602, 260), (504, 150), (606, 150)), None, 2))}}}, "selected": []}}, "history": {{"undo_label": "delete 1 element"}}}}
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"order": [1, 2, 3], "elements": {{"3": {{"from_box": 1, "to_box": 2}}}}, "selected": [1]}}}}

# a box drawn with its border in reach of a free end (its left side 10 from it) takes it, in the one step of the box
Gui.set_line_point {{"id": 3, "point": "p3", "x": 900, "y": 500}}
Gui.take_tool {{"tool": "box"}}
Gui.add_box {{"x": 890, "y": 450, "w": 100, "h": 100}}
Gui.get_full_vsj
> {{"canvas": {{"order": [1, 2, 3, 4], "elements": {{"3": {{"from_box": 1, "to_box": 4}}}}, "selected": [4]}}, "history": {{"undo_label": "add box"}}}}
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"order": [1, 2, 3], "elements": {{"3": {{"from_box": 1, "to_box": null}}}}}}}}

# a file the core wrote opens with its line on its boxes, and is not dirty for it
Gui.load_diagram {fx("two_snapshots.json")}
Gui.select_snapshot {{"id": 0}}
Gui.get_full_vsj
> {{"file": {{"name": "two_snapshots", "dirty": false}}, "canvas": {{"elements": {{"3": {c(whole(L3, 1, 2))}}}}}}}
""")


# ================================================================ +3: export, lines that point at files; and the two fixes of 09-Dec
# ---------------------------------------------------------------- fixtures of +3
# pointed.json: a file written since +3, exactly as Format.encode writes it: lines with a file (and a label, or none), a snapshot whose name is no file name
PT3 = whole(line(3, (300, 150), (400, 150), (500, 150), (600, 150), label="calls"), 1, 2, file="src/api.ts")
PT4 = whole(line(4, (300, 400), (400, 400), (500, 400), (600, 400)), file="~/dev/app/README.md")
PT5 = whole(line(5, (300, 500), (400, 500), (500, 500), (600, 500)))
POINTED_STATE = {"page": PAGE, "palette": ["#000000", "#ffffff"], "snapshots": {"order": [0, 1], "names": {"0": "auth flow/v2", "1": "notes"}, "current": 0, "counter": 2, "files": {}},
                 "elements": {"by_snapshot": {"0": [LA, LB, PT3, PT4, PT5], "1": [LA, PT4]}, "next_id": 6}}
POINTED_TEXT = text_of(file_of(POINTED_STATE))
write(FX + "/pointed.json", POINTED_TEXT)
H["pointed.json"] = sha(FX + "/pointed.json")

# ---------------------------------------------------------------- coordinates are kept to one decimal (09-Dec)
def r1(v): return __import__("math").floor(v * 10 + 0.5) / 10   # Math.round(v * 10) / 10
WIDE = box(1, 100, 100, 300, 90)            # becomes (100, 100, 200, 100): x in it shrinks to two thirds, y grows by a ninth
def ray2(p0, c1, on=1): return whole(line(7, p0, c1, (870, 770), (900, 800)), on, None)
def moved(el, dx, dy): return f'Shapes.moved {{"element": {c(el)}, "dx": {dx}, "dy": {dy}}}'
script("one_decimal", f"""
# Coordinates are kept to one decimal (09-Dec): what Shapes and Links work out is rounded, Math.round(v x 10) / 10, so no long
# fraction gets into the document or its file. Before: a drawn line's control points were thirds as they came (762.8333333333334),
# a moved element had what adding two decimals leaves (100.30000000000001), an end that followed a resize 163.33333333333331.

# --- Shapes.straight: the control points are rounded; the ends are as given
Shapes.straight {{"p0": {c(P(632.5, 509.7))}, "p3": {c(P(1023.5, 566.9))}}}
> {c({"p0": P(632.5, 509.7), "c1": P(762.8, 528.8), "c2": P(893.2, 547.8), "p3": P(1023.5, 566.9)})}
Shapes.straight {{"p0": {c(P(0, 0))}, "p3": {c(P(100, 50))}}}
> {c({"p0": P(0, 0), "c1": P(33.3, 16.7), "c2": P(66.7, 33.3), "p3": P(100, 50)})}
Shapes.straight {{"p0": {c(P(0, 0))}, "p3": {c(P(-100, -50))}}}
> {c({"p0": P(0, 0), "c1": P(-33.3, -16.7), "c2": P(-66.7, -33.3), "p3": P(-100, -50)})}

# --- Shapes.moved: every coordinate it shifts. 100.1 + 0.2 is 100.3
{moved(box(1, 100.1, 150.2, 200, 100), 0.2, 0.1)}
> {c(box(1, 100.3, 150.3, 200, 100))}
{moved(text(2, 100.1, 150.2, "hi"), 0.2, 0.1)}
> {c(text(2, 100.3, 150.3, "hi"))}
{moved(whole(line(3, (100.1, 150.2), (130.1, 180.2), (0.1, 0.2), (0.7, 0.7), label="calls", label_off=P(0.123, 5))), 0.2, 0.1)}
> {c(whole(line(3, (100.3, 150.3), (130.3, 180.3), (0.3, 0.3), (0.9, 0.8), label="calls", label_off=P(0.123, 5))))}
{moved(brush(4, [[100.1, 150.2], [0.7, 0.7]]), 0.2, 0.1)}
> {c(brush(4, [[100.3, 150.3], [0.9, 0.8]]))}
# an element of a version 1 file has long fractions everywhere: moved, it has none (its size is not a coordinate that was shifted)
{moved(box(1, 160.45046732264393, 76.94303934856754, 247.77, 100), 10, 0)}
> {c(box(1, 170.5, 76.9, 247.77, 100))}

# --- Shapes.with_point: the end goes where it is put, as given; the control point it takes along is rounded
Shapes.with_point {{"line": {c(whole(line(3, (100.1, 150.2), (130.1, 180.2), (870, 770), (900, 800))))}, "point": "p0", "to": {c(P(100.3, 150.3))}}}
> {c(whole(line(3, (100.3, 150.3), (130.3, 180.3), (870, 770), (900, 800))))}
Shapes.with_point {{"line": {c(whole(line(3, (900, 800), (870, 770), (130.1, 180.2), (100.1, 150.2))))}, "point": "p3", "to": {c(P(100.3, 150.3))}}}
> {c(whole(line(3, (900, 800), (870, 770), (130.3, 180.3), (100.3, 150.3))))}

# --- Links.followed: an end that follows its box, and its control point.
# A box 300 x 90 becomes 200 x 100: an end 50 in and 30 down goes to 100 + 33.33.., 100 + 33.33..: 133.3, 133.3.
# Its control point shifts by what the end moved after the rounding (-16.7, 3.3)
{followed([ray2((150, 130), (180, 160))], [chg(WIDE, (100, 100, 200, 100))])}
> [{c(ray2((133.3, 133.3), (163.3, 163.3)))}]
# 100 in and 60 down: 166.66.. is 166.7, the same for y
{followed([ray2((200, 160), (230, 190))], [chg(WIDE, (100, 100, 200, 100))])}
> [{c(ray2((166.7, 166.7), (196.7, 196.7)))}]
# p3 the same way, with c2; the other end, which is free, is not touched, long fraction or not
{followed([whole(line(7, (900.123456, 800), (870, 770), (180, 160), (150, 130)), None, 1)], [chg(WIDE, (100, 100, 200, 100))])}
> [{c(whole(line(7, (900.123456, 800), (870, 770), (163.3, 163.3), (133.3, 133.3)), None, 1))}]
# an end outside the box keeps its distance from the edge, rounded: 10.04 right of the right edge is 310
{followed([ray2((410.04, 150), (440, 180))], [chg(WIDE, (100, 100, 200, 100))])}
> [{c(ray2((310, 155.6), (340, 185.6)))}]
# a move: 100.1 + 0.2 is 100.3 here too
{followed([ray2((100.1, 150.2), (130.1, 180.2))], [chg(WIDE, (100.2, 100.1, 300, 90))])}
> [{c(ray2((100.3, 150.3), (130.3, 180.3)))}]
# an end on a changed box is rounded also where it does not move: a line from a version 1 file, whose box moved down by 60
{followed([ray2((160.45046732264393, 150), (190.45046732264393, 180))], [chg(WIDE, (100, 160, 300, 90))])}
> [{c(ray2((160.5, 210), (190.5, 240)))}]
# a line with no end on a changed box is as it was, long fractions and all
{followed([whole(line(8, (160.45046732264393, 500.123456), (190, 530), (870, 770), (900, 800)))], [chg(WIDE, (100, 100, 200, 100))])}
> [{c(whole(line(8, (160.45046732264393, 500.123456), (190, 530), (870, 770), (900, 800))))}]
# whole numbers and one decimal come back as they are
{followed([ray2((150.5, 130), (180.5, 160))], [chg(WIDE, (100, 100, 300, 180))])}
> [{c(ray2((150.5, 160), (180.5, 190)))}]

# --- in Doc: a line drawn from a third of the way along a box's top edge. Its control points are rounded as it is drawn
Doc.add_box {{"rect": {c(R(100, 100, 300, 90))}, "color": "#000000"}}
{dline((200, 100), (900, 800))}
Doc.elements
> [*, {c(whole(line(2, (200, 100), (433.3, 333.3), (666.7, 566.7), (900, 800)), 1, None))}]
# the box resized to 200 wide: the end is at 166.7, not 166.66666666666669, and its control point went 33.3 along
{dresize(1, (100, 100, 200, 90))}
Doc.elements
> [{c(box(1, 100, 100, 200, 90))}, {c(whole(line(2, (166.7, 100), (400, 333.3), (666.7, 566.7), (900, 800)), 1, None))}]
# moved by two decimals: the box, and the end on it
{dmove([1], 0.2, 0.1)}
Doc.elements
> [{c(box(1, 100.2, 100.1, 200, 90))}, {c(whole(line(2, (166.9, 100.1), (400.2, 333.4), (666.7, 566.7), (900, 800)), 1, None))}]
# and the file has what the document has
Doc.get_state
> {{"elements": {{"by_snapshot": {{"0": [{{"x": 100.2, "y": 100.1}}, {{"p0": {c(P(166.9, 100.1))}, "c1": {c(P(400.2, 333.4))}}}]}}}}}}
""")

# ---------------------------------------------------------------- a whole line dragged by one end (09-Dec weston: Shift)
SW = whole(line(3, (100, 100), (200, 50), (300, 150), (400, 100)))
def sw(p0, c1, c2, p3, base=SW): return dict(base, p0=P(*p0), c1=P(*c1), c2=P(*c2), p3=P(*p3))
def swung(l, end, to): return f'Shapes.swung {{"line": {c(l)}, "end": "{end}", "to": {c(P(*to))}}}'
SWL = dict(sw((100, 100), (200, 50), (300, 150), (400, 100), whole(line(3, (0, 0), (0, 0), (0, 0), (0, 0), color="#11223380", width=4, kickback=True, dashed=True, label="calls", label_off=P(0, -30)), 1, 2, file="src/api.ts")))
script("shapes_swung", f"""
# Shapes.swung (+3, 09-Dec weston): a line dragged by one end with Shift held. The other end stays, and the curve between them
# keeps its shape: its control points are turned and scaled about the end that stays, by the one turn and scale that take
# the dragged end from where it was to where it is put. The line here: from (100, 100) to (400, 100), bent up then down.

# pulled out to twice its length: every point twice as far from p0
{swung(SW, "p3", (700, 100))}
> {c(sw((100, 100), (300, 0), (500, 200), (700, 100)))}
# swung a quarter turn about p0, the length kept
{swung(SW, "p3", (100, 400))}
> {c(sw((100, 100), (150, 200), (50, 300), (100, 400)))}
# both at once: a quarter turn and twice the length
{swung(SW, "p3", (100, 700))}
> {c(sw((100, 100), (200, 300), (0, 500), (100, 700)))}
# pushed in to a third: the control points are rounded to one decimal
{swung(SW, "p3", (200, 100))}
> {c(sw((100, 100), (133.3, 83.3), (166.7, 116.7), (200, 100)))}
# the end goes where it is put, as given: it is the page that rounds what it sends
{swung(SW, "p3", (700.04, 100))}
> {c(sw((100, 100), (300, 0), (500, 200), (700.04, 100)))}

# the other end dragged: p3 stays, and everything turns about it. p0 from left of p3 to below it
{swung(SW, "p0", (400, 400))}
> {c(sw((400, 400), (350, 300), (450, 200), (400, 100)))}
# and back out to twice the length, the other way round
{swung(SW, "p0", (1000, 100))}
> {c(sw((1000, 100), (800, 200), (600, 0), (400, 100)))}

# nothing else of the line changes: its color, width, dashes, kickback, label and the label's offset, the boxes its ends
# are on (Doc looks the dragged end up afresh, not Shapes), the file it points at
{swung(SWL, "p3", (100, 400))}
> {c(sw((100, 100), (150, 200), (50, 300), (100, 400), SWL))}

# put nearer than 1px to the end that stays: the line as it was (let go there it would be a point, and its shape gone)
{swung(SW, "p3", (100, 100))}
> {c(SW)}
{swung(SW, "p3", (100.5, 100.5))}
> {c(SW)}
{swung(SW, "p0", (400.9, 100))}
> {c(SW)}
# 1px away is far enough: a line 1 long, the shape it was
{swung(SW, "p3", (101, 100))}
> {c(sw((100, 100), (100.3, 99.8), (100.7, 100.2), (101, 100)))}
# a line whose ends are at one place has no turn or scale to take: the end takes its control point along, as with_point does
{swung(sw((100, 100), (130, 100), (100, 130), (100, 100)), "p3", (200, 150))}
> {c(sw((100, 100), (130, 100), (200, 180), (200, 150)))}
{swung(sw((100, 100), (130, 100), (100, 130), (100, 100)), "p0", (200, 150))}
> {c(sw((200, 150), (230, 150), (100, 130), (100, 100)))}

# refused: a control point is no end, a line that is not whole, a place that is no point
{swung(SW, "c1", (700, 100))}
! *
{swung(SW, "", (700, 100))}
! *
{swung(line(3, (100, 100), (200, 50), (300, 150), (400, 100)), "p3", (700, 100))}
! *
Shapes.swung {{"line": {c(SW)}, "end": "p3", "to": {{"x": 700}}}}
! *
Shapes.swung {{"line": {c(LA)}, "end": "p3", "to": {c(P(700, 100))}}}
! *
""")

def dswing(id, end, to): return f'Doc.swing_line {{"id": {id}, "end": "{end}", "to": {c(P(*to))}}}'
def l3(p0, c1, c2, p3, a, b): return whole(line(3, p0, c1, c2, p3), a, b)
script("doc_swing", f"""
# Doc.swing_line (+3): the whole line by one end. The dragged end is looked up afresh where it is put, as set_line_point
# does; the other end stays where it is and on its box.

Doc.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#000000"}}
Doc.add_box {{"rect": {c(R(600, 100, 200, 100))}, "color": "#000000"}}
{dline((300, 150), (600, 150))}
Doc.elements
> [*, *, {c(D12)}]

# p3 swung a quarter turn about p0, off its box: it is free; p0 is where it was, on its box
{dswing(3, "p3", (300, 450))}
Doc.elements
> [{c(LA)}, {c(LB)}, {c(l3((300, 150), (300, 250), (300, 350), (300, 450), 1, None))}]
# let go on the other box, 20 inside its left side (a turn back and a stretch, 300 to 320): it is on it, and seated (09-Dec): 14
# back along the line to 606, c2 with it
{dswing(3, "p3", (620, 150))}
Doc.elements
> [*, *, {c(l3((300, 150), (406.7, 150), (499.3, 150), (606, 150), 1, 2))}]
# the end on the first box dragged away: free, and the other end stays on the second
{dswing(3, "p0", (620, 500))}
Doc.elements
> [*, *, {c(l3((620, 500), (615.1, 378), (610.9, 272), (606, 150), None, 2))}]
# within reach of a box's border (24px) it lands on it, and snaps onto its outline (10-Dec): 300
{dswing(3, "p0", (310, 150))}
Doc.elements
> [*, *, {{"id": 3, "p0": {c(P(300, 150))}, "p3": {c(P(606, 150))}, "from_box": 1, "to_box": 2}}]
# put on its other end: nothing changes
Doc.get_state
{dswing(3, "p0", (606, 150.5))}
Doc.elements
> [*, *, {{"id": 3, "p0": {c(P(300, 150))}, "p3": {c(P(606, 150))}, "from_box": 1, "to_box": 2}}]
# let go in the middle of the first box, 50 from its border: free
{dswing(3, "p0", (200, 150))}
Doc.elements
> [*, *, {{"id": 3, "p0": {c(P(200, 150))}, "p3": {c(P(606, 150))}, "from_box": null, "to_box": 2}}]
{dswing(3, "p0", (310, 150))}
# the boxes did not move for any of it
Doc.elements
> [{c(LA)}, {c(LB)}, *]

# refused: what is no line, no element, no end; a line of another snapshot
{dswing(1, "p3", (300, 450))}
! *
{dswing(9, "p3", (300, 450))}
! *
{dswing(3, "c2", (300, 450))}
! *
Doc.swing_line {{"id": 3, "end": "p3", "to": {{"x": 1}}}}
! *
Doc.new_snapshot
Doc.remove {{"ids": [3]}}
{dswing(3, "p3", (300, 450))}
! *
Doc.select_snapshot {{"id": 0}}
{dswing(3, "p3", (300, 450))}
""")

def gswing(id, end, to): return f'Diagram.swing_line {{"id": {id}, "end": "{end}", "to": {c(P(*to))}}}'
SWUNG3 = l3((300, 150), (300, 250), (300, 350), (300, 450), 1, None)
script("diagram_swing", f"""
# Diagram.swing_line (+3): the whole line by one end is one undo step, "swing line", whatever of the line changed
# (three points and the box an end is on). Run from backend/.

{gswing(3, "p3", (300, 450))}
! *no diagram yet*

Diagram.new_diagram
{GADD}
Diagram.add_line {{"p0": {c(P(300, 150))}, "p3": {c(P(600, 150))}, "color": "#000000"}}
Diagram.select {{"ids": [1], "mode": "set"}}
Diagram.mark_saved {{"path": "/tmp/diagrammer-test-dir/swing.json"}}

{gswing(3, "p3", (300, 450))}
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(SWUNG3)}]
Diagram.undo_label
> "swing line"
Diagram.is_dirty
> true
# the selection is as it was: the line need not be selected
Diagram.selected
> [1]
# one undo takes all of it back: the two control points, the end, the box it was on
Diagram.undo
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(D12)}]
Diagram.undo_label
> "select"
Diagram.redo_label
> "swing line"
Diagram.is_dirty
> false
Diagram.redo
Diagram.elements
> [*, *, {c(SWUNG3)}]

# put on its other end: the line is as it was, and nothing is recorded
Diagram.mark_saved {{"path": "/tmp/diagrammer-test-dir/swing.json"}}
{gswing(3, "p3", (300.4, 150))}
Diagram.is_dirty
> false
Diagram.elements
> [*, *, {c(SWUNG3)}]
# put where it is: the same
{gswing(3, "p3", (300, 450))}
Diagram.is_dirty
> false
Diagram.can_redo
> false

# refused, and nothing recorded
{gswing(1, "p3", (300, 450))}
! *
{gswing(3, "c1", (300, 450))}
! *
Diagram.undo_label
> "swing line"
""")

GSLINE = 'Gui.add_line {"p0": {"x": 300, "y": 150}, "p3": {"x": 600, "y": 150}}'
script("gui_swing", f"""
# Gui.swing_line (+3, 09-Dec weston): the end of a drag of a line's end with Shift held. Run from backend/.

{START}
{GB1}
{GLB}
Gui.take_tool {{"tool": "line"}}
{GSLINE}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {c(D12)}}}, "selected": [3]}}}}

# the end on the second box swung down off it: the whole line turned about its other end, in one step
Gui.swing_line {{"id": 3, "end": "p3", "x": 300, "y": 450}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {c(SWUNG3)}}}, "selected": [3]}}, "history": {{"undo_label": "swing line", "can_redo": false}}, "file": {{"dirty": true}}}}
# swung back onto the second box: on both boxes again, the head seated 6 in (09-Dec), c2 along with it; the boxes are as they were
Gui.swing_line {{"id": 3, "end": "p3", "x": 600, "y": 150}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"1": {c(LA)}, "2": {c(LB)}, "3": {c(whole(LS, 1, 2))}}}}}}}
# one undo takes one drag back
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {c(SWUNG3)}}}}}, "history": {{"undo_label": "swing line", "redo_label": "swing line"}}}}
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {c(D12)}}}}}, "history": {{"undo_label": "add line"}}}}
Gui.redo

# let go on the end that stays: nothing changes, nothing to patch
Gui.swing_line {{"id": 3, "end": "p3", "x": 300, "y": 150.3}}
Gui.get_pending_diff
> []

# the other end: p0 off its box, p3 stays where it is
Gui.swing_line {{"id": 3, "end": "p0", "x": 300, "y": 750}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {c(l3((300, 750), (300, 650), (300, 550), (300, 450), None, None))}}}}}}}

# a bug of the page: no end, no line, no number
Gui.swing_line {{"id": 3, "end": "c1", "x": 300, "y": 450}}
! *
Gui.swing_line {{"id": 1, "end": "p3", "x": 300, "y": 450}}
! *
Gui.swing_line {{"id": 3, "end": "p3", "x": "300", "y": 450}}
! *
""")

# ---------------------------------------------------------------- Doc: properties
PADD = f'''Doc.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#000000"}}
Doc.add_text {{"at": {c(P(120, 300))}, "text": "hello", "color": "#000000"}}
{dline((300, 150), (600, 150))}
Doc.add_brush {{"points": [[800, 400], [820, 410], [840, 400]], "color": "#000000"}}'''
PB, PT, PS = box(1, 100, 100, 200, 100), text(2, 120, 300, "hello"), brush(4, [[800, 400], [820, 410], [840, 400]])
PL = whole(line(3, (300, 150), (400, 150), (500, 150), (600, 150)), 1, None)
def dset(ids, prop, value): return f'Doc.set_prop {{"ids": {c(ids)}, "prop": "{prop}", "value": {c(value)}}}'
def fits(prop, value, want): return f'Doc.prop_fits {{"prop": "{prop}", "value": {c(value)}}}\n> {c(want)}'
FITS = [("color", "#112233", True), ("color", "#11223380", True), ("color", "red", False), ("color", "#AABBCC", False), ("color", 5, False), ("color", None, False),
        ("width", 6, True), ("width", 0, True), ("width", 2.5, True), ("width", 1000, True), ("width", "6", False), ("width", None, False), ("width", True, False),
        ("fill", "none", True), ("fill", "tint", True), ("fill", "solid", True), ("fill", "striped", False), ("fill", True, False),
        ("radius", 0, True), ("radius", 100, True), ("radius", "6", False),
        ("dashed", True, True), ("dashed", False, True), ("dashed", 1, False), ("dashed", "true", False),
        ("size", 38, True), ("size", "38", False), ("bold", False, True), ("bold", 0, False),
        ("label", "calls", True), ("label", "", True), ("label", "two\nlines", True), ("label", None, False), ("label", 5, False),
        ("kickback", True, True), ("kickback", "yes", False),
        ("file", "/home/weston/dev/app/src/main.ts", True), ("file", "~/notes.md", True), ("file", "src/main.ts", True), ("file", None, True),
        ("file", "", False), ("file", "   ", False), ("file", 5, False), ("file", True, False)]
script("doc_props", f"""
# Doc.set_prop, prop_fits (+3): the one way to change a property of an element once it is drawn.
# The table (specs/doc.ts): which types have a property, and what fits it. A text's text is not in it (set_text).

# --- prop_fits: whether a value is of the kind of a property. A number of any size fits: set_prop keeps it in range
{chr(10).join(fits(*f) for f in FITS)}
# what is no property
Doc.prop_fits {{"prop": "text", "value": "hello"}}
! *
Doc.prop_fits {{"prop": "x", "value": 5}}
! *

{PADD}
Doc.elements
> [{c(PB)}, {c(PT)}, {c(PL)}, {c(PS)}]

# --- a line's label and file (what the page sets: Gui.set_label, set_file). Nothing else of the line changes
{dset([3], "label", "calls")}
Doc.elements
> [*, *, {c(dict(PL, label="calls"))}, *]
{dset([3], "file", "src/api.ts")}
Doc.elements
> [*, *, {c(dict(PL, label="calls", file="src/api.ts"))}, *]
# a label is stored as given, line breaks and spaces too; "" is no label; null is no file
{dset([3], "label", " two\nlines ")}
Doc.elements
> [*, *, {{"id": 3, "label": " two\\nlines ", "file": "src/api.ts"}}, *]
{dset([3], "label", "")}
{dset([3], "file", None)}
Doc.elements
> [{c(PB)}, {c(PT)}, {c(PL)}, {c(PS)}]

# --- a property is set on those of the ids whose type has it; the others are left as they are
# color: all four types
{dset([1, 2, 3, 4], "color", "#11223380")}
Doc.elements
> [{c(dict(PB, color="#11223380"))}, {c(dict(PT, color="#11223380"))}, {c(dict(PL, color="#11223380"))}, {c(dict(PS, color="#11223380"))}]
{dset([1, 2, 3, 4], "color", "#000000")}
# width: box, line, brush; not a text. A number is kept within 1 to 24
{dset([1, 2, 3, 4], "width", 30)}
Doc.elements
> [{c(dict(PB, width=24))}, {c(PT)}, {c(dict(PL, width=24))}, {c(dict(PS, width=24))}]
{dset([1, 3, 4], "width", 0)}
Doc.elements
> [{{"width": 1}}, {c(PT)}, {{"width": 1}}, {{"width": 1}}]
{dset([1, 3, 4], "width", 2.5)}
Doc.elements
> [{{"width": 2.5}}, *, {{"width": 2.5}}, {{"width": 2.5}}]
{dset([1, 3, 4], "width", 6)}
# fill and radius (0 to 60): a box
{dset([1, 2, 3, 4], "fill", "tint")}
{dset([1, 2, 3, 4], "radius", 100)}
Doc.elements
> [{c(dict(PB, fill="tint", radius=60))}, {c(PT)}, {c(PL)}, {c(PS)}]
{dset([1], "radius", -5)}
{dset([1], "fill", "solid")}
Doc.elements
> [{c(dict(PB, fill="solid", radius=0))}, *, *, *]
{dset([1], "fill", "none")}
{dset([1], "radius", 6)}
# dashed: box, line
{dset([1, 2, 3, 4], "dashed", True)}
Doc.elements
> [{c(dict(PB, dashed=True))}, {c(PT)}, {c(dict(PL, dashed=True))}, {c(PS)}]
{dset([1, 3], "dashed", False)}
# size (8 to 120) and bold: a text
{dset([1, 2, 3, 4], "size", 500)}
{dset([1, 2, 3, 4], "bold", False)}
Doc.elements
> [{c(PB)}, {c(dict(PT, size=120, bold=False))}, {c(PL)}, {c(PS)}]
{dset([2], "size", 1)}
Doc.elements
> [*, {{"size": 8}}, *, *]
{dset([2], "size", 38)}
{dset([2], "bold", True)}
# kickback, label, file: a line
{dset([1, 2, 3, 4], "kickback", True)}
{dset([1, 2, 3, 4], "label", "calls")}
{dset([1, 2, 3, 4], "file", "~/notes.md")}
Doc.elements
> [{c(PB)}, {c(PT)}, {c(dict(PL, kickback=True, label="calls", file="~/notes.md"))}, {c(PS)}]

# --- refused, and nothing changes: no ids; an id that is not there; none of them has the property; a value that does not fit; no such property
{dset([], "color", "#112233")}
! *
{dset([3, 99], "label", "x")}
! *
{dset([2], "width", 6)}
! *
{dset([1, 2, 4], "label", "x")}
! *
{dset([3], "color", "red")}
! *
{dset([3], "width", "6")}
! *
{dset([3], "file", "")}
! *
{dset([3], "file", "  ")}
! *
{dset([3], "label", None)}
! *
{dset([2], "text", "bye")}
! *
Doc.elements
> [{c(PB)}, {c(PT)}, {c(dict(PL, kickback=True, label="calls", file="~/notes.md"))}, {c(PS)}]

# --- a new snapshot keeps the label and the file; set there, the first snapshot's line keeps its own
Doc.new_snapshot
Doc.elements
> [*, *, {{"id": 3, "label": "calls", "file": "~/notes.md"}}, *]
{dset([3], "file", "src/other.ts")}
Doc.select_snapshot {{"id": 0}}
Doc.elements
> [*, *, {{"id": 3, "file": "~/notes.md"}}, *]
# a moved line keeps both, and so does one that follows its box
{dmove([3], 0, 300)}
{dmove([1], 5, 5)}
Doc.elements
> [*, *, {{"id": 3, "label": "calls", "file": "~/notes.md", "kickback": true}}, *]

# --- the file is part of the document: get_state has it, set_state takes it, and refuses a line whose file is blank, no string, or missing
Doc.get_state
> {{"elements": {{"by_snapshot": {{"0": [*, *, {{"id": 3, "file": "~/notes.md"}}, *], "1": [*, *, {{"id": 3, "file": "src/other.ts"}}, *]}}}}}}
Doc.set_state {{"state": {c(POINTED_STATE)}}}
Doc.get_state
> {c(POINTED_STATE)}
Doc.set_state {{"state": {c(dict(NEW_STATE, elements={"by_snapshot": {"0": [dict(PL, from_box=None, file="")]}, "next_id": 4}))}}}
! *
Doc.set_state {{"state": {c(dict(NEW_STATE, elements={"by_snapshot": {"0": [dict(PL, from_box=None, file=5)]}, "next_id": 4}))}}}
! *
Doc.set_state {{"state": {c(dict(NEW_STATE, elements={"by_snapshot": {"0": [as_plus2(dict(PL, from_box=None))]}, "next_id": 4}))}}}
! *
Doc.get_state
> {c(POINTED_STATE)}
# a line just drawn points at no file
{dline((0, 800), (50, 850))}
Doc.elements
> [*, *, *, *, *, {{"id": 6, "label": "", "file": null}}]
""")

# ---------------------------------------------------------------- Format: the file key
def pfile(l): return {"format": "diagrammer", "version": 2, "page": PAGE, "palette": ["#000000"], "current": 0, "snap_counter": 1, "next_id": 9,
                      "snapshots": [{"id": 0, "name": "a", "elements": [LA, l]}]}
def file_is(v): return f'> {{"elements": {{"by_snapshot": {{"0": [*, {{"id": 3, "file": {c(v)}}}]}}}}}}'
script("format_pointers", f"""
# Format, +3: the file a line points at. Still version 2: one more key on a line, after to_box

# encode: null for a line that points at none, else the path as it is (this text is fixtures/pointed.json)
Format.encode {{"state": {c(POINTED_STATE)}}}
> {json.dumps(POINTED_TEXT)}
# and decoded it is the same document
Format.decode {{"file": {c(file_of(POINTED_STATE))}}}
> {c(POINTED_STATE)}

# decode: a path is kept as it is, null is null
Format.decode {{"file": {c(pfile(whole(LL, 1, None, file="~/dev/app/README.md")))}}}
{file_is("~/dev/app/README.md")}
Format.decode {{"file": {c(pfile(whole(LL, 1, None)))}}}
{file_is(None)}
# a file written before +3 has no such key (fixtures/linked.json; the core's two_snapshots.json has not from_box either): null
Format.decode {{"file": {c(pfile(as_plus2(whole(LL, 1, None))))}}}
{file_is(None)}
Format.decode {{"file": {c(file_of(as_plus2(LINKED_STATE)))}}}
> {c(LINKED_STATE)}
Format.decode {{"file": {c(file_of(TWO_STATE))}}}
> {c(TWO_FREE)}
# what is no path is read as null: a blank string, a number, a list. Such a file is still a diagram
Format.decode {{"file": {c(pfile(whole(LL, 1, None, file="")))}}}
{file_is(None)}
Format.decode {{"file": {c(pfile(whole(LL, 1, None, file="   ")))}}}
{file_is(None)}
Format.decode {{"file": {c(pfile(whole(LL, 1, None, file=5)))}}}
{file_is(None)}
Format.decode {{"file": {c(pfile(whole(LL, 1, None, file=["a"])))}}}
{file_is(None)}
Format.problem {{"file": {c(pfile(whole(LL, 1, None, file=5)))}}}
> null

# version 1 had no such thing: null (and a v1 line that has the key keeps a path, as any field it has)
Format.decode {{"file": {c(V1_LINKS)}}}
> {{"elements": {{"by_snapshot": {{"0": [*, {{"id": 3, "file": null}}]}}}}}}
Format.decode {{"file": {c({"format": "diagrammer", "version": 1, "snapshots": [{"name": "a", "elements": [LA, dict(LL, file="src/api.ts")]}]})}}}
> {{"elements": {{"by_snapshot": {{"0": [*, {{"id": 3, "file": "src/api.ts", "from_box": null}}]}}}}}}
""")

# ---------------------------------------------------------------- Diagram: properties are steps; export is none
PNEW = {"page": PAGE, "palette": START_PALETTE, "snapshots": {"order": [0], "names": {"0": "snapshot_0"}, "current": 0, "counter": 1, "files": {}},
        "elements": {"by_snapshot": {"0": [LA, LB, whole(LSD, 1, 2, file="src/api.ts")]}, "next_id": 4}}
def gset(ids, prop, value): return f'Diagram.set_prop {{"ids": {c(ids)}, "prop": "{prop}", "value": {c(value)}}}'
script("diagram_props", f"""
# Diagram.set_prop (+3): setting a property is one undo step, "set <prop>"; setting what is there already is none.
# Run from backend/.

# before there is a diagram: refused, as every step
{gset([1], "color", "#112233")}
! *no diagram yet*

Diagram.new_diagram
{GADD}
Diagram.add_line {{"p0": {c(P(300, 150))}, "p3": {c(P(600, 150))}, "color": "#000000"}}
Diagram.mark_saved {{"path": "/tmp/diagrammer-test-dir/props.json"}}

# a label: one step, the selection as it was (the line just drawn), dirty
{gset([3], "label", "calls")}
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(dict(D12, label="calls"))}]
Diagram.undo_label
> "set label"
Diagram.selected
> [3]
Diagram.is_dirty
> true
# the same label again: nothing changed, nothing recorded
{gset([3], "label", "calls")}
Diagram.undo
Diagram.undo_label
> "add line"
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(D12)}]
Diagram.is_dirty
> false
Diagram.redo_label
> "set label"
Diagram.redo
Diagram.elements
> [*, *, {{"id": 3, "label": "calls"}}]
Diagram.undo

# a file: "set file". The file's text has it after to_box
{gset([3], "file", "src/api.ts")}
Diagram.undo_label
> "set file"
Diagram.file_text
> {json.dumps(text_of(file_of(PNEW)))}
# set to what it is: no step, and after a save not dirty for it
Diagram.mark_saved {{"path": "/tmp/diagrammer-test-dir/props.json"}}
{gset([3], "file", "src/api.ts")}
Diagram.is_dirty
> false
Diagram.undo_label
> "set file"
# taken away again
{gset([3], "file", None)}
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(D12)}]
Diagram.is_dirty
> true
Diagram.undo
Diagram.is_dirty
> false

# several elements, one step; a number kept in range. Selecting something else first: the selection is not touched by the step
Diagram.select {{"ids": [1], "mode": "set"}}
{gset([1, 2, 3], "width", 99)}
Diagram.elements
> [{{"id": 1, "width": 24}}, {{"id": 2, "width": 24}}, {{"id": 3, "width": 24}}]
Diagram.undo_label
> "set width"
Diagram.selected
> [1]
Diagram.undo
Diagram.elements
> [{{"id": 1, "width": 6}}, {{"id": 2, "width": 6}}, {{"id": 3, "width": 6, "file": "src/api.ts"}}]

# prop_fits is Doc's, passed up: what a surface asks before it sets
Diagram.prop_fits {{"prop": "file", "value": ""}}
> false
Diagram.prop_fits {{"prop": "file", "value": "~/notes.md"}}
> true

# refused: what Doc.set_prop refuses, and no step
{gset([3], "file", "")}
! *
{gset([1], "label", "x")}
! *
{gset([99], "color", "#112233")}
! *
Diagram.undo_label
> "select"

# a box moved takes the line along; the line keeps its file
Diagram.move {{"ids": [1], "dx": 0, "dy": 60}}
Diagram.elements
> [*, *, {c(whole(line(3, (300, 210), (402, 210), (504, 150), (606, 150)), 1, 2, file="src/api.ts"))}]
""")

script("diagram_export", f"""
# Diagram.export_svg (+3): a snapshot as a whole SVG document: the whole page on the paper it is given (the page sends the
# one it shows, from its theme file). A yld: exporting is no step.
# Run from backend/.

# a new diagram: the empty page, character by character (Render.document_svg)
Diagram.new_diagram
Diagram.export_svg {{"snapshot": 0, "paper": "#ffffff"}}
> {json.dumps(EMPTY_SVG)}

# the paper is written in: another paper, another document
Diagram.export_svg {{"snapshot": 0, "paper": "#f4f1ea"}}
> {json.dumps(doc_svg(1600, 900, "#f4f1ea"))}
# what is no Hex is refused, and so is none at all
Diagram.export_svg {{"snapshot": 0, "paper": "white"}}
! *
Diagram.export_svg {{"snapshot": 0, "paper": null}}
! *

# with elements it answers, and nothing has changed for it: no step, not dirty, nothing selected that was not
{GADD}
Diagram.add_line {{"p0": {c(P(300, 150))}, "p3": {c(P(600, 150))}, "color": "#000000"}}
{gset([3], "file", "src/api.ts")}
Diagram.add_text {{"at": {c(P(120, 300))}, "text": "hello\\nworld", "color": "#000000"}}
Diagram.mark_saved {{"path": "/tmp/diagrammer-test-dir/export.json"}}
Diagram.export_svg {{"snapshot": 0, "paper": "#ffffff"}}
Diagram.is_dirty
> false
Diagram.undo_label
> "add text"
Diagram.selected
> [4]

# any snapshot can be exported, shown or not: a copy that was emptied is the empty page; the first is not
Diagram.new_snapshot
Diagram.remove {{"ids": [1, 2, 3, 4]}}
Diagram.export_svg {{"snapshot": 1, "paper": "#ffffff"}}
> {json.dumps(EMPTY_SVG)}
Diagram.export_svg {{"snapshot": 0, "paper": "#ffffff"}}
Diagram.current_snapshot
> 1
# no such snapshot
Diagram.export_svg {{"snapshot": 7, "paper": "#ffffff"}}
! *

# a loaded diagram exports too: every kind of element, lines with files and labels
Diagram.load_diagram {fx("two_snapshots.json")}
Diagram.export_svg {{"snapshot": 0, "paper": "#ffffff"}}
Diagram.export_svg {{"snapshot": 1, "paper": "#ffffff"}}
Diagram.load_diagram {fx("pointed.json")}
Diagram.export_svg {{"snapshot": 0, "paper": "#ffffff"}}
Diagram.is_dirty
> false
""")

script("diagram_pointers_load", f"""
# Diagram.load_diagram, +3: a file with lines that point at files. Run from backend/.

# a file written since +3 (fixtures/pointed.json) opens as it was saved, and written back it is the same text, byte for byte
Diagram.load_diagram {fx("pointed.json")}
Diagram.file_text
> {json.dumps(POINTED_TEXT)}
Diagram.is_dirty
> false
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(PT3)}, {c(PT4)}, {c(PT5)}]
# the line follows its box and keeps its label and file
Diagram.move {{"ids": [1], "dx": 0, "dy": 60}}
Diagram.elements
> [*, *, {c(whole(line(3, (300, 210), (400, 210), (500, 150), (600, 150), label="calls"), 1, 2, file="src/api.ts"))}, *, *]
# a file from before +3 (fixtures/linked.json, two_snapshots.json, a version 1 file): every line points at no file, and it is not dirty for the new key
Diagram.load_diagram {fx("linked.json")}
Diagram.elements
> [*, *, {{"id": 3, "file": null}}, *, {{"id": 5, "file": null}}, {{"id": 6, "file": null}}]
Diagram.is_dirty
> false
Diagram.load_diagram {fx("v1_minimal.json")}
Diagram.select_snapshot {{"id": 0}}
Diagram.elements
> [*, {{"id": 2, "label": "calls", "file": null}}]
""")

# ---------------------------------------------------------------- Vsj, Gui
script("vsj_plus3", f"""
# Vsj, +3: the new events are allowed; a line of the canvas carries its file

Vsj.is_event_allowed {{"event_name": "export"}}
> true
Vsj.is_event_allowed {{"event_name": "swing_line"}}
> true
Vsj.is_event_allowed {{"event_name": "set_label"}}
> true
Vsj.is_event_allowed {{"event_name": "set_file"}}
> true
Vsj.is_event_allowed {{"event_name": "open_pointed_file"}}
> true
# 09-Dec, the follow-up: a line made straight, the palette changed
Vsj.is_event_allowed {{"event_name": "straighten_line"}}
> true
Vsj.is_event_allowed {{"event_name": "add_color"}}
> true
Vsj.is_event_allowed {{"event_name": "change_color"}}
> true
Vsj.is_event_allowed {{"event_name": "remove_color"}}
> true
# the answers of the outside world and the reads are no events of the page; what was +1's is not there
Vsj.is_event_allowed {{"event_name": "exported"}}
> false
Vsj.is_event_allowed {{"event_name": "pointed_file_opened"}}
> false
Vsj.is_event_allowed {{"event_name": "export_path"}}
> false
# (+5 brings back set_prop, move_label, rename_snapshot and delete_snapshot of the dropped +1: vsj_plus5; nudge and paste stay out)
Vsj.is_event_allowed {{"event_name": "nudge"}}
> false
Vsj.is_event_allowed {{"event_name": "paste"}}
> false
Vsj.is_event_allowed {{"event_name": "can_remove_color"}}
> false
Vsj.get_full_vsj
> {{"file": {{"_events": ["new_diagram", "list_diagrams", "load_diagram", "save", "save_as", "export"]}},
> "canvas": {{"_events": ["select", "select_touching", "select_all", "add_box", "add_text", "add_line", "add_brush", "move_selection", "resize_box", "set_line_point", "set_text", "delete_selection", "swing_line", "straighten_line", "set_label", "set_file", "open_pointed_file", "set_prop", "toggle_kickback", "move_label", "duplicate_selection", "scale_selection"]}},
> "palette": {{"_events": ["pick_color", "add_color", "change_color", "remove_color"]}}}}

Vsj.show_canvas {{"w": 1600, "h": 900, "elements": {c([LA, PT4])}, "selected": []}}
Vsj.get_full_vsj
> {{"canvas": {{"order": [1, 4], "elements": {{"4": {c(PT4)}}}}}}}
Vsj.settle_diff
Vsj.show_canvas {{"w": 1600, "h": 900, "elements": {c([LA, dict(PT4, file=None)])}, "selected": []}}
Vsj.get_diff
> [{{"op": "replace", "path": "/canvas/elements/4/file", "value": null}}]
""")

GLINE = 'Gui.add_line {"p0": {"x": 300, "y": 150}, "p3": {"x": 600, "y": 150}}'
def op(path, value): return '{"op": "replace", "path": "%s", "value": %s}' % (path, c(value))
def notif(n, text_, kind): return f'[{{"op": "replace", "path": "/notif/n", "value": {n}}}, {{"op": "replace", "path": "/notif/text", "value": {c(text_)}}}, {{"op": "replace", "path": "/notif/kind", "value": "{kind}"}}]'
script("gui_export", f"""
# Gui, +3: export. Run from backend/. Nothing here sends to external.ts: export would write a picture, so what it
# would send is read (export_path, and Diagram.export_svg in diagram_export), and only what it is answered with is played.

{START}
# a diagram never saved is "untitled"; the snapshot shown gives the rest; one file per format, under exports/ of the diagrams' directory
Gui.export_path {{"format": "png"}}
> "/tmp/diagrammer-test-dir/exports/untitled.snapshot_0.png"
Gui.export_path {{"format": "svg"}}
> "/tmp/diagrammer-test-dir/exports/untitled.snapshot_0.svg"
# reading it changes nothing
Gui.get_pending_diff
> []

# the snapshot shown is the one exported
{GB1}
Gui.new_snapshot
Gui.export_path {{"format": "png"}}
> "/tmp/diagrammer-test-dir/exports/untitled.snapshot_1.png"
Gui.select_snapshot {{"id": 0}}
Gui.export_path {{"format": "png"}}
> "/tmp/diagrammer-test-dir/exports/untitled.snapshot_0.png"

# a saved diagram gives its name, without ".json", wherever its file is: the pictures go beside the diagrams' directory, not beside the file
Gui.saved {{"path": "/tmp/elsewhere/my diagram.json", "error": null}}
Gui.export_path {{"format": "svg"}}
> "/tmp/diagrammer-test-dir/exports/my diagram.snapshot_0.svg"

# the outside world answers that the picture is written: told, and nothing else changes (no step, not dirty)
Gui.exported {{"path": "/tmp/diagrammer-test-dir/exports/my diagram.snapshot_0.png", "error": null}}
Gui.get_pending_diff
> [{op("/notif/n", 2)}, {op("/notif/text", "exported /tmp/diagrammer-test-dir/exports/my diagram.snapshot_0.png")}]
Gui.get_full_vsj
> {{"file": {{"name": "my diagram", "dirty": false}}, "history": {{"undo_label": "show snapshot"}}}}
# it answers that it could not: told
Gui.exported {{"path": "/tmp/diagrammer-test-dir/exports/my diagram.snapshot_0.png", "error": "could not export: no chrome"}}
Gui.get_pending_diff
> [{{"op": "replace", "path": "/notif/n", "value": 3}}, {{"op": "replace", "path": "/notif/text", "value": "could not export: no chrome"}}, {{"op": "replace", "path": "/notif/kind", "value": "danger"}}]
Gui.get_full_vsj
> {{"file": {{"dirty": false}}}}

# a snapshot's name that could not be a file name: what save_as would not take is written as "_"
Gui.load_diagram {fx("pointed.json")}
Gui.export_path {{"format": "png"}}
> "/tmp/diagrammer-test-dir/exports/pointed.auth flow_v2.png"
Gui.select_snapshot {{"id": 1}}
Gui.export_path {{"format": "svg"}}
> "/tmp/diagrammer-test-dir/exports/pointed.notes.svg"

# what is no format is a bug of the page
Gui.export_path {{"format": "jpg"}}
! *
Gui.export {{"format": "jpg", "paper": "#ffffff"}}
! *
Gui.export {{"format": "", "paper": "#ffffff"}}
! *
# and a paper that is no Hex (the page sends the one of its theme file)
Gui.export {{"format": "png", "paper": "white"}}
! *
Gui.export {{"format": "svg", "paper": null}}
! *
""")

G3 = D12
def gdiff(label, *ops): return "[" + ", ".join((['{"op": "replace", "path": "/history/undo_label", "value": "%s"}' % label] if label else []) + ['{"op": "replace", "path": "/snapshots/by_id/0/svg", "value": *}'] + list(ops)) + "]"
script("gui_pointers", f"""
# Gui, +3: a line's label and the file it points at. Run from backend/. Nothing here sends to external.ts: opening would start
# emacs, so what open_pointed_file would send is read (pointed_file), and only what it is answered with is played.

{START}
{GB1}
{GLB}
Gui.take_tool {{"tool": "line"}}
{GLINE}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {c(G3)}}}, "selected": [3]}}}}

# --- set_label: one undo step. Line breaks are spaces, the space at either end is dropped. The thumbnail is drawn anew: it shows the label
Gui.set_label {{"id": 3, "text": "  calls\\nthe api "}}
Gui.get_pending_diff
> {gdiff("set label", op("/canvas/elements/3/label", "calls the api"))}
# the label it has: no step, nothing to patch
Gui.set_label {{"id": 3, "text": "calls the api"}}
Gui.get_pending_diff
> []
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {c(G3)}}}, "selected": [3]}}, "history": {{"undo_label": "add line", "redo_label": "set label"}}}}
Gui.redo
# "" takes it away
Gui.set_label {{"id": 3, "text": " \\n "}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {c(G3)}}}}}, "history": {{"undo_label": "set label"}}}}

# --- set_file: one undo step. The path is kept as typed, without the space at either end. With no label of its own the
# line now shows the file's name: the thumbnail changes with it
Gui.set_file {{"id": 3, "path": " ~/dev/app/src/api.ts "}}
Gui.get_pending_diff
> {gdiff("set file", op("/canvas/elements/3/file", "~/dev/app/src/api.ts"))}
Gui.set_file {{"id": 3, "path": "~/dev/app/src/api.ts"}}
Gui.get_pending_diff
> []
# a label of its own on a line that points at a file: the label shows, underlined
Gui.set_label {{"id": 3, "text": "calls"}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {c(dict(G3, label="calls", file="~/dev/app/src/api.ts"))}}}}}}}
# the file changed under a label that stays: a step, and the picture is the same (no thumbnail in the patch)
Gui.set_file {{"id": 3, "path": "src/api.ts"}}
Gui.get_pending_diff
> [{op("/history/undo_label", "set file")}, {op("/canvas/elements/3/file", "src/api.ts")}]
# the file taken away from a labelled line: the underline goes, so the thumbnail is drawn anew
Gui.set_file {{"id": 3, "path": "   "}}
Gui.get_pending_diff
> {gdiff("", op("/canvas/elements/3/file", None))}
Gui.set_file {{"id": 3, "path": ""}}
Gui.get_pending_diff
> []
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"label": "calls", "file": "src/api.ts"}}}}}}, "history": {{"undo_label": "set file", "redo_label": "set file"}}}}

# the line need not be the one selected, and the selection stays
Gui.select {{"ids": [1], "mode": "set"}}
Gui.set_label {{"id": 3, "text": "posts"}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"label": "posts", "file": "src/api.ts"}}}}, "selected": [1]}}}}

# what is no line of the snapshot shown is a bug of the page
Gui.set_label {{"id": 1, "text": "x"}}
! *
Gui.set_file {{"id": 1, "path": "x"}}
! *
Gui.set_label {{"id": 99, "text": "x"}}
! *
Gui.set_file {{"id": 99, "path": "x"}}
! *
Gui.open_pointed_file {{"id": 1}}
! *
Gui.pointed_file {{"id": 99}}
! *

# --- what open_pointed_file sends: the file as it is stored, and the directory a path that is not absolute is taken from.
# A diagram never saved: the diagrams' directory
Gui.pointed_file {{"id": 3}}
> {{"file": "src/api.ts", "base": "/tmp/diagrammer-test-dir"}}
# a saved one: the directory of its file
Gui.saved {{"path": "/tmp/elsewhere/d/my diagram.json", "error": null}}
Gui.pointed_file {{"id": 3}}
> {{"file": "src/api.ts", "base": "/tmp/elsewhere/d"}}
Gui.saved {{"path": "here.json", "error": null}}
Gui.pointed_file {{"id": 3}}
> {{"file": "src/api.ts", "base": "."}}
# a line that points at no file: null, and opening it only tells so
Gui.take_tool {{"tool": "line"}}
Gui.add_line {{"p0": {c(P(300, 400))}, "p3": {c(P(600, 400))}}}
Gui.pointed_file {{"id": 4}}
> null
Gui.open_pointed_file {{"id": 4}}
Gui.get_pending_diff
> {notif(3, "this line points at no file", "info")}

# --- the outside world answers: opened, or why not
Gui.pointed_file_opened {{"path": "/tmp/elsewhere/d/src/api.ts", "error": null}}
Gui.get_pending_diff
> [{op("/notif/n", 4)}, {op("/notif/text", "opened /tmp/elsewhere/d/src/api.ts")}]
Gui.pointed_file_opened {{"path": "/tmp/elsewhere/d/src/api.ts", "error": "no such file: /tmp/elsewhere/d/src/api.ts"}}
Gui.get_pending_diff
> {notif(5, "no such file: /tmp/elsewhere/d/src/api.ts", "danger")}

# --- a file with pointing lines opens with them; its directory is where their paths are taken from
Gui.load_diagram {fx("pointed.json")}
Gui.get_full_vsj
> {{"canvas": {{"order": [1, 2, 3, 4, 5], "elements": {{"3": {c(PT3)}, "4": {c(PT4)}, "5": {c(PT5)}}}}}}}
Gui.pointed_file {{"id": 3}}
> {{"file": "src/api.ts", "base": "fixtures"}}
Gui.pointed_file {{"id": 4}}
> {{"file": "~/dev/app/README.md", "base": "fixtures"}}
Gui.pointed_file {{"id": 5}}
> null
""")

# ================================================================ follow-up of 09-Dec (vibes/TODO_followup_attach_hotkeys.md): a line made straight, the palette changed
# (the nearest-border rule is in the scripts of +2 above, where the old rule was)
# ---------------------------------------------------------------- a line made straight (weston: Shift+S)
DRESSED3 = dict(line(3, (300, 150), (360, 90), (440, 210), (600, 150), color="#11223380", width=2, kickback=True, dashed=True, label="calls", label_off=P(0, -30)))
def st_state(els): return {"page": PAGE, "palette": ["#000000", "#ffffff"], "snapshots": {"order": [0], "names": {"0": "snapshot_0"}, "current": 0, "counter": 1, "files": {}},
                           "elements": {"by_snapshot": {"0": els}, "next_id": 7}}
ST3 = whole(DRESSED3, 1, 2, file="src/main.ts")                                    # bent, with everything a line can have, on both boxes
ST4 = whole(line(4, (10, 500), (90, 400), (20, 650), (110, 550)))                  # free, and its thirds are no whole numbers
ST5 = whole(line(5, (0, 700), (100, 800), (200, 100), (300, 150)), 2, None)        # its p0 says box 2, far from it; its p3 is free on box 1's border
ST6 = whole(line(6, (700, 700), (650, 600), (750, 800), (700, 700)))               # both ends at one place
def straight3(l):
    r = lambda v: __import__("math").floor(v * 10 + 0.5) / 10
    f = lambda t: P(*(r(l["p0"][k] + (l["p3"][k] - l["p0"][k]) * t) for k in ("x", "y")))
    return dict(l, c1=f(1 / 3), c2=f(2 / 3))
def clean(v): return json.loads(json.dumps(v).replace(".0,", ",").replace(".0}", "}"))   # 400.0 is 400 in a script
ST3S = whole(dict(DRESSED3, c1=P(400, 150), c2=P(500, 150)), 1, 2, file="src/main.ts")
ST4S = dict(ST4, c1=P(43.3, 516.7), c2=P(76.7, 533.3))
ST5S = dict(ST5, c1=P(100, 516.7), c2=P(200, 333.3))
ST6S = dict(ST6, c1=P(700, 700), c2=P(700, 700))
assert clean(straight3(ST4)) == ST4S and clean(straight3(ST5)) == ST5S and clean(straight3(ST3)) == ST3S, (straight3(ST4), straight3(ST5))
def dstr(id): return f'Doc.straighten_line {{"id": {id}}}'
script("doc_straighten", f"""
# Doc.straighten_line (09-Dec weston: Shift+S on a line): the line becomes the straight line between its two ends,
# its control points as a line just drawn has them (Shapes.straight: a third and two thirds of the way, to one decimal).
# Nothing else of it changes, and nothing is looked up: no end moved.

Doc.set_state {{"state": {c(st_state([LA, LB, ST3, ST4, ST5, ST6]))}}}

# a bent line with everything a line can have: only c1 and c2 change. It keeps its ends, the boxes they are on, its label,
# where the label sits, its file, color, width, dashes and kickback
{dstr(3)}
Doc.elements
> [{c(LA)}, {c(LB)}, {c(ST3S)}, {c(ST4)}, {c(ST5)}, {c(ST6)}]
# thirds that are no whole numbers are rounded to one decimal: from (10, 500) to (110, 550)
{dstr(4)}
Doc.elements
> [*, *, *, {c(ST4S)}, *, *]
# nothing is looked up: an end that says it is on a far box stays on it, and a free end on a box's border stays free
{dstr(5)}
Doc.elements
> [*, *, *, *, {c(ST5S)}, *]
# both ends at one place: the control points are there too
{dstr(6)}
Doc.elements
> [*, *, *, *, *, {c(ST6S)}]
# a line that is straight already is left as it is
{dstr(3)}
{dstr(4)}
Doc.elements
> [{c(LA)}, {c(LB)}, {c(ST3S)}, {c(ST4S)}, {c(ST5S)}, {c(ST6S)}]

# only the current snapshot's line: the copy in another snapshot stays bent
{dpoint(3, "c1", (400, 50))}
Doc.new_snapshot
{dstr(3)}
Doc.elements
> [*, *, {{"id": 3, "c1": {c(P(400, 150))}}}, ...]
Doc.elements_of {{"snapshot": 0}}
> [*, *, {{"id": 3, "c1": {c(P(400, 50))}}}, ...]

# refused, and nothing changes: a box; no such element; no id; a line only another snapshot has
{dstr(1)}
! *
{dstr(99)}
! *
Doc.straighten_line {{"id": "3"}}
! *
Doc.remove {{"ids": [4]}}
Doc.select_snapshot {{"id": 0}}
Doc.remove {{"ids": [3]}}
{dstr(3)}
! *
# (the removes linked the lines again, as every remove does: line 5's free end on box 1's border is on that box now)
Doc.elements
> [{c(LA)}, {c(LB)}, {c(ST4S)}, {c(dict(ST5S, to_box=1))}, {c(ST6S)}]

# a line made straight has the control points of a line just drawn between the same two ends
Doc.add_line {{"p0": {c(P(10, 500))}, "p3": {c(P(110, 550))}, "color": "#000000"}}
Doc.elements
> [*, *, {{"id": 4, "c1": {c(ST4S["c1"])}, "c2": {c(ST4S["c2"])}}}, *, *, {{"id": 7, "c1": {c(ST4S["c1"])}, "c2": {c(ST4S["c2"])}}}]
""")

def gstr(id): return f'Diagram.straighten_line {{"id": {id}}}'
BENT3 = whole(line(3, (300, 150), (400, 50), (504, 150), (606, 150)), 1, 2)
script("diagram_straighten", f"""
# Diagram.straighten_line (09-Dec): one undo step, "straighten line"; a line that is straight already is no step.
# Run from backend/.

{gstr(3)}
! *no diagram yet*

Diagram.new_diagram
{GADD}
Diagram.add_line {{"p0": {c(P(300, 150))}, "p3": {c(P(600, 150))}, "color": "#000000"}}
Diagram.set_line_point {{"id": 3, "point": "c1", "to": {c(P(400, 50))}}}
Diagram.select {{"ids": [1], "mode": "set"}}
Diagram.mark_saved {{"path": "/tmp/diagrammer-test-dir/straight.json"}}
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(BENT3)}]

{gstr(3)}
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(D12)}]
Diagram.undo_label
> "straighten line"
Diagram.is_dirty
> true
# the selection is as it was: the line need not be selected
Diagram.selected
> [1]
# one undo: bent again
Diagram.undo
Diagram.elements
> [*, *, {c(BENT3)}]
Diagram.undo_label
> "select"
Diagram.redo_label
> "straighten line"
Diagram.is_dirty
> false
Diagram.redo
Diagram.elements
> [*, *, {c(D12)}]

# straight already: nothing is recorded, and the diagram is no dirtier
Diagram.mark_saved {{"path": "/tmp/diagrammer-test-dir/straight.json"}}
Diagram.undo
Diagram.redo
{gstr(3)}
Diagram.is_dirty
> false
Diagram.undo_label
> "straighten line"
Diagram.undo
Diagram.undo_label
> "select"
# it did not cut off what could be redone, either
Diagram.can_redo
> true
Diagram.redo

# refused, and nothing recorded: a box; no such element
{gstr(1)}
! *
{gstr(9)}
! *
Diagram.undo_label
> "straighten line"
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(D12)}]
""")

GSTR_LINE = whole(dict(LSD, label="calls"), 1, 2, file="src/main.ts")
script("gui_straighten", f"""
# Gui.straighten_line (09-Dec weston): Shift+S with one line selected. Run from backend/.

{START}
{GB1}
{GLB}
Gui.take_tool {{"tool": "line"}}
{GSLINE}
Gui.set_label {{"id": 3, "text": "calls"}}
Gui.set_file {{"id": 3, "path": "src/main.ts"}}
Gui.set_line_point {{"id": 3, "point": "c1", "x": 400, "y": 50}}
Gui.set_line_point {{"id": 3, "point": "c2", "x": 520, "y": 260}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {c(dict(GSTR_LINE, c1=P(400, 50), c2=P(520, 260)))}}}, "selected": [3]}}}}

# one event, one step: both control points are back where a line just drawn has them. Ends, boxes, label and file are as they were
Gui.straighten_line {{"id": 3}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"1": {c(LA)}, "2": {c(LB)}, "3": {c(GSTR_LINE)}}}, "selected": [3]}}, "history": {{"undo_label": "straighten line", "can_redo": false}}, "file": {{"dirty": true}}}}
Gui.get_pending_diff
> [{op("/history/undo_label", "straighten line")}, {{"op": "replace", "path": "/snapshots/by_id/0/svg", "value": *}},
> {op("/canvas/elements/3/c1/x", 402)}, {op("/canvas/elements/3/c1/y", 150)}, {op("/canvas/elements/3/c2/x", 504)}, {op("/canvas/elements/3/c2/y", 150)}]
# again: it is straight, so nothing changes and there is nothing to patch
Gui.straighten_line {{"id": 3}}
Gui.get_pending_diff
> []
# one undo takes it back, bent as it was
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"c1": {c(P(400, 50))}, "c2": {c(P(520, 260))}}}}}}}, "history": {{"undo_label": "bend line", "redo_label": "straighten line"}}}}
Gui.redo

# a bug of the page: what is no line; no such element
Gui.straighten_line {{"id": 1}}
! *
Gui.straighten_line {{"id": 9}}
! *
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {c(GSTR_LINE)}}}}}, "history": {{"undo_label": "straighten line"}}}}
""")

# ---------------------------------------------------------------- the palette changed (weston: "i cant edit the palette anymore?"; from the dropped +1: add_color, change_color, remove_color)
def pal(*changes):   # the starting palette with (index, hex) changed, then appended (None, hex)
    out = list(START_PALETTE)
    for i, h in changes:
        if i is None: out.append(h)
        else: out[i] = h
    return out
PA = pal((None, "#ff8800"), (None, "#11223380"), (None, "#000000"))
PB = pal((None, "#ff8800"), (None, "#11223380"), (None, "#000000"), (0, "#101010"), (12, "#abcdef"))
RED_BOX = box(1, 100, 100, 200, 100, color="#d93a2b")
PC = [h for i, h in enumerate(pal((None, "#ff8800"), (None, "#11223380"), (None, "#000000"), (0, "#101010"), (12, "#abcdef"), (3, "#00aa00"))) if i != 3]
TWO_COLORS = dict(NEW_STATE, palette=["#000000", "#ffffff"])
script("doc_palette_edit", f"""
# Doc, 09-Dec: the palette is changed with add_color, change_color, remove_color (they were the dropped +1's).
# It is never empty, has no upper size, and no element changes with it: an element has its own copy of its color.

Doc.palette
> {c(START_PALETTE)}
Doc.can_remove_color
> true

# add_color: the color goes last. One with alpha; one the palette has already (it may hold a color twice)
Doc.add_color {{"hex": "#ff8800"}}
Doc.palette
> {c(pal((None, "#ff8800")))}
Doc.add_color {{"hex": "#11223380"}}
Doc.add_color {{"hex": "#000000"}}
Doc.palette
> {c(PA)}

# change_color: the color at that place; the others and the order are as they were. The first and the last
Doc.change_color {{"index": 0, "hex": "#101010"}}
Doc.change_color {{"index": 12, "hex": "#abcdef"}}
Doc.palette
> {c(PB)}

# an element keeps the color it was drawn in when its swatch is changed, and when it is removed
Doc.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#d93a2b"}}
Doc.change_color {{"index": 3, "hex": "#00aa00"}}
Doc.elements
> [{c(RED_BOX)}]
# remove_color: those after it move up one place
Doc.remove_color {{"index": 3}}
Doc.palette
> {c(PC)}
Doc.elements
> [{c(RED_BOX)}]
# the palette is part of the document's state, and a new snapshot leaves it alone
Doc.new_snapshot
Doc.get_state
> {{"palette": {c(PC)}}}

# refused, and nothing changes. What is no Hex: capitals, a name, too short, a number, nothing
Doc.add_color {{"hex": "#AABBCC"}}
! *
Doc.add_color {{"hex": "red"}}
! *
Doc.add_color {{"hex": "#12345"}}
! *
Doc.add_color {{"hex": 7}}
! *
Doc.change_color {{"index": 0, "hex": "#AABBCC"}}
! *
# no color at that place: past the end (there are 12), negative, a fraction, a string
Doc.change_color {{"index": 12, "hex": "#aabbcc"}}
! *
Doc.change_color {{"index": -1, "hex": "#aabbcc"}}
! *
Doc.change_color {{"index": 1.5, "hex": "#aabbcc"}}
! *
Doc.change_color {{"index": "0", "hex": "#aabbcc"}}
! *
Doc.remove_color {{"index": 12}}
! *
Doc.remove_color {{"index": -1}}
! *
Doc.palette
> {c(PC)}

# never empty: the last color cannot be removed
Doc.set_state {{"state": {c(TWO_COLORS)}}}
Doc.remove_color {{"index": 0}}
Doc.palette
> ["#ffffff"]
Doc.can_remove_color
> false
Doc.remove_color {{"index": 0}}
! *
Doc.palette
> ["#ffffff"]
# it can still be changed, and another added
Doc.change_color {{"index": 0, "hex": "#fefefe"}}
Doc.add_color {{"hex": "#010101"}}
Doc.palette
> ["#fefefe", "#010101"]
Doc.can_remove_color
> true
# a new diagram has the starting palette again
Doc.reset
Doc.palette
> {c(START_PALETTE)}
""")

script("diagram_palette_edit", f"""
# Diagram, 09-Dec: a change of the palette is a step like any other: one undo, a new revision (the diagram is dirty),
# and the selection stays. Run from backend/.

Diagram.add_color {{"hex": "#ff8800"}}
! *no diagram yet*

Diagram.new_diagram
Diagram.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#d93a2b"}}
Diagram.mark_saved {{"path": "/tmp/diagrammer-test-dir/colors.json"}}
Diagram.can_remove_color
> true

Diagram.add_color {{"hex": "#ff8800"}}
Diagram.palette
> {c(pal((None, "#ff8800")))}
Diagram.undo_label
> "add color"
Diagram.is_dirty
> true
Diagram.selected
> [1]
Diagram.undo
Diagram.palette
> {c(START_PALETTE)}
Diagram.is_dirty
> false
Diagram.redo_label
> "add color"
Diagram.redo

Diagram.change_color {{"index": 3, "hex": "#00aa00"}}
Diagram.palette
> {c(pal((None, "#ff8800"), (3, "#00aa00")))}
Diagram.undo_label
> "change color"
# the box drawn in the color that was there keeps it
Diagram.elements
> [{c(RED_BOX)}]
# changed to what it is: no step
Diagram.mark_saved {{"path": "/tmp/diagrammer-test-dir/colors.json"}}
Diagram.change_color {{"index": 3, "hex": "#00aa00"}}
Diagram.is_dirty
> false
Diagram.undo_label
> "change color"

Diagram.remove_color {{"index": 0}}
Diagram.palette
> {c(pal((None, "#ff8800"), (3, "#00aa00"))[1:])}
Diagram.undo_label
> "remove color"
Diagram.is_dirty
> true
Diagram.selected
> [1]
# the steps come back one by one
Diagram.undo
Diagram.undo
Diagram.palette
> {c(pal((None, "#ff8800")))}
Diagram.undo
Diagram.palette
> {c(START_PALETTE)}
Diagram.redo
Diagram.redo
Diagram.redo
Diagram.palette
> {c(pal((None, "#ff8800"), (3, "#00aa00"))[1:])}

# refused, and nothing recorded
Diagram.add_color {{"hex": "#AABBCC"}}
! *
Diagram.change_color {{"index": 99, "hex": "#aabbcc"}}
! *
Diagram.remove_color {{"index": 99}}
! *
Diagram.undo_label
> "remove color"

# the palette is in the file: saved with one color more, the file text has it (11 colors here, the last the new one)
Diagram.new_diagram
Diagram.add_color {{"hex": "#ff8800"}}
Diagram.file_text
> {json.dumps(text_of(file_of(dict(NEW_STATE, palette=pal((None, "#ff8800"))))))}

# a file with two colors: down to one, and no further
Diagram.load_diagram {fx("empty_v2.json")}
Diagram.remove_color {{"index": 1}}
Diagram.palette
> ["#000000"]
Diagram.can_remove_color
> false
Diagram.remove_color {{"index": 0}}
! *
Diagram.undo_label
> "remove color"
Diagram.undo
Diagram.palette
> ["#000000", "#ffffff"]
Diagram.is_dirty
> false
""")

GP1 = pal((None, "#ff8800"))
GP2 = pal((None, "#00ff8880"))
GP3 = pal((None, "#00ff8880"), (0, "#101010"))
GP4 = [h for i, h in enumerate(GP3) if i != 1]
GP5 = GP4[:-1]
script("gui_palette_edit", f"""
# Gui, 09-Dec (weston: "i cant edit the palette anymore?"): add_color, change_color, remove_color: what the color dialog
# of the page ends in. One undo step each; the color in hand follows the swatch it is of, and is itself never undone.
# Run from backend/.

{START}
Gui.get_full_vsj
> {{"palette": {{"colors": {c(START_PALETTE)}, "current": "#000000"}}}}

# add_color: the new color is the last swatch, and in hand
Gui.add_color {{"hex": "#ff8800"}}
Gui.get_full_vsj
> {{"palette": {{"colors": {c(GP1)}, "current": "#ff8800"}}, "history": {{"undo_label": "add color"}}, "file": {{"dirty": true}}}}
Gui.get_pending_diff
> [{op("/file/dirty", True)}, {op("/history/can_undo", True)}, {op("/history/undo_label", "add color")}, {op("/palette/colors", GP1)}, {op("/palette/current", "#ff8800")}]
# what is drawn next is in it
Gui.take_tool {{"tool": "box"}}
{GB1}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"1": {{"color": "#ff8800"}}}}}}}}

# change_color of the swatch in hand (here with alpha): the new color is in hand. What was drawn keeps its color
Gui.change_color {{"index": 10, "hex": "#00ff8880"}}
Gui.get_full_vsj
> {{"palette": {{"colors": {c(GP2)}, "current": "#00ff8880"}}, "canvas": {{"elements": {{"1": {{"color": "#ff8800"}}}}, "selected": [1]}}, "history": {{"undo_label": "change color"}}}}
# of another swatch: the color in hand stays
Gui.change_color {{"index": 0, "hex": "#101010"}}
Gui.get_full_vsj
> {{"palette": {{"colors": {c(GP3)}, "current": "#00ff8880"}}}}
# to the color it is: no step, nothing to patch
Gui.change_color {{"index": 0, "hex": "#101010"}}
Gui.get_pending_diff
> []

# remove_color of a swatch that is not in hand: those after it move up, the color in hand stays
Gui.remove_color {{"index": 1}}
Gui.get_full_vsj
> {{"palette": {{"colors": {c(GP4)}, "current": "#00ff8880"}}, "history": {{"undo_label": "remove color"}}}}
# of the swatch in hand (it is the tenth now): the first color is in hand
Gui.remove_color {{"index": 9}}
Gui.get_full_vsj
> {{"palette": {{"colors": {c(GP5)}, "current": "#101010"}}}}
# the keys take swatches by their place: the second is gray now
Gui.pick_color {{"index": 1}}
Gui.get_full_vsj
> {{"palette": {{"current": "#6b7280"}}}}
# and there is no tenth any more
Gui.pick_color {{"index": 9}}
! *

# undo takes the palette back, one step at a time. The color in hand is not undone
Gui.undo
Gui.get_full_vsj
> {{"palette": {{"colors": {c(GP4)}, "current": "#6b7280"}}, "history": {{"undo_label": "remove color", "redo_label": "remove color"}}}}
Gui.undo
Gui.undo
Gui.undo
Gui.get_full_vsj
> {{"palette": {{"colors": {c(GP1)}, "current": "#6b7280"}}, "history": {{"undo_label": "add box", "redo_label": "change color"}}}}

# an undo that takes away the swatch of the color in hand leaves that color in hand: no swatch has it until another is taken
Gui.new_diagram
Gui.add_color {{"hex": "#ff8800"}}
Gui.undo
Gui.get_full_vsj
> {{"palette": {{"colors": {c(START_PALETTE)}, "current": "#ff8800"}}}}
Gui.pick_color {{"index": 0}}

# the palette's only color is not removed: a notif, and nothing else changes
Gui.load_diagram {fx("empty_v2.json")}
Gui.remove_color {{"index": 0}}
Gui.get_full_vsj
> {{"palette": {{"colors": ["#ffffff"], "current": "#ffffff"}}, "history": {{"undo_label": "remove color"}}, "file": {{"dirty": true}}}}
Gui.remove_color {{"index": 0}}
Gui.get_full_vsj
> {{"palette": {{"colors": ["#ffffff"], "current": "#ffffff"}}, "history": {{"undo_label": "remove color"}}, "notif": {{"text": "the palette needs at least one color", "kind": "danger"}}}}
Gui.get_pending_diff
> [{{"op": "replace", "path": "/notif/n", "value": *}}, {op("/notif/text", "the palette needs at least one color")}, {op("/notif/kind", "danger")}]

# a bug of the page: no swatch there; what is no Hex
Gui.remove_color {{"index": 5}}
! *
Gui.change_color {{"index": 5, "hex": "#aabbcc"}}
! *
Gui.change_color {{"index": 0, "hex": "#AABBCC"}}
! *
Gui.add_color {{"hex": "orange"}}
! *
Gui.get_full_vsj
> {{"palette": {{"colors": ["#ffffff"], "current": "#ffffff"}}}}
""")

# ================================================================ +4: the Llm surface (vibes/TODO_plus4_llm.md)
# An LLM's verbs, on a ce instance of its own. Three protos under it are new (Links.route, Doc.connect and can_connect, Diagram.connect), and
# Shapes.bbox and text_block are passed up (Doc, Diagram) so Llm reaches them through its one child. No script here writes a file: Llm sends nothing
# (what is written, `dg save` and `dg export` write, outside the instance), so a save is played by its answer, Llm.saved, as the Gui scripts play theirs.
# Text widths: Llm puts a text in the middle of its box, so an expectation needs the width of a text. They are read from the table the font gave
# (modules/dm_sans_widths.ts, generated from vibes/fonts/dm-sans): a new table means this script is run again.
import re as _re, math as _math
_BOLD = {int(k): v for k, v in json.loads(_re.search(r"export const BOLD: Record<number, number> = (\{[^}]*\})", open(B + "/modules/dm_sans_widths.ts").read()).group(1)).items()}
def tblock(t, size=38):   # Shapes.text_block(t, size, bold): (w, h)
    def lw(s): return sum(_BOLD.get(ord(ch), _BOLD[0x6e]) for ch in s) * size / 1000
    lines = t.split("\n")
    return max(lw(s if s != "" else " ") for s in lines), len(lines) * size * 1.25
def mid(x, y, w, h, t):   # the top left of the text <t> put in the middle of the rect: each coordinate rounded to one decimal
    tw, th = tblock(t)
    return r1(x + (w - tw) / 2), r1(y + (h - th) / 2)
def fit(t):               # the size of a box made for the text <t>: its block + 48, up to a whole 20, never under 200 x 100
    tw, th = tblock(t)
    return max(200, _math.ceil((tw + 48) / 20) * 20), max(100, _math.ceil((th + 48) / 20) * 20)
def js(v):                # a number as JSON.stringify writes it
    return str(int(v)) if float(v).is_integer() else repr(float(v))
def py_route(a, b):       # Links.route as specs/links.ts gives it; None: refused
    cx, cy, ex, ey = a["x"] + a["w"] / 2, a["y"] + a["h"] / 2, b["x"] + b["w"] / 2, b["y"] + b["h"] / 2
    L = _math.sqrt((ex - cx) ** 2 + (ey - cy) ** 2)
    if L == 0: return None
    dx, dy = (ex - cx) / L, (ey - cy) / L
    def leave(k):
        ts = ([(k["w"] / 2) / abs(dx)] if dx != 0 else []) + ([(k["h"] / 2) / abs(dy)] if dy != 0 else [])
        return min(ts)
    ta, tb = leave(a), leave(b)
    if not L > ta + tb + 8: return None
    return [P(r1(cx + dx * (ta + 4)), r1(cy + dy * (ta + 4))), P(r1(ex - dx * (tb + 4)), r1(ey - dy * (tb + 4)))]
def py_seat(p3, c2, b, depth):   # Links.seated as specs/links.ts gives it, for a line whose crossing is near: where p3 goes on box <b>
    dx, dy = p3["x"] - c2["x"], p3["y"] - c2["y"]
    n = _math.hypot(dx, dy); dx, dy = dx / n, dy / n
    lo, hi = -_math.inf, _math.inf
    for o, d, st, sz in ((p3["x"], dx, b["x"], b["w"]), (p3["y"], dy, b["y"], b["h"])):
        if abs(d) < 1e-9: continue
        u, v = (st - o) / d, (st + sz - o) / d
        lo, hi = max(lo, min(u, v)), min(hi, max(u, v))
    at = lo + depth if abs(lo) <= abs(hi) else hi - depth
    assert lo < hi and min(abs(lo), abs(hi)) <= 48
    return P(r1(p3["x"] + dx * at), r1(p3["y"] + dy * at))
def arrow(id, a, b, **kw):   # the line Doc.connect adds from box <a> to box <b>: Links.route's ends, the head seated on <b> (09-Dec), straight
    p0, p3 = py_route(a, b)
    third = lambda u, v, k: r1(u + (v - u) * k / 3)
    c2 = P(third(p0["x"], p3["x"], 2), third(p0["y"], p3["y"], 2))
    p3 = py_seat(p3, c2, b, b["width"] / 2 + 3)
    return whole(line(id, (p0["x"], p0["y"]), (third(p0["x"], p3["x"], 1), third(p0["y"], p3["y"], 1)), (third(p0["x"], p3["x"], 2), third(p0["y"], p3["y"], 2)), (p3["x"], p3["y"]), **kw), a["id"], b["id"])
def L(proto, **args): return f"Llm.{proto}" + (" " + c(args) if args else "")
def OKV(v): return "> " + c(v)
NONE_YET = "! *no diagram yet*Llm.new_diagram*dg load*"

# ---------------------------------------------------------------- Links.route
def route(a, b): return f'Links.route {{"from": {c(a)}, "to": {c(b)}}}'
RA, RB, RC = box(1, 100, 100, 200, 100), box(2, 500, 100, 200, 100), box(3, 100, 400, 200, 100)
RSQ1, RSQ2 = box(1, 0, 0, 100, 100), box(2, 300, 300, 100, 100)
RTALL = box(2, 500, 300, 100, 400)       # middle (550, 500)
RDOT = box(1, 0, 0, 0, 0)
assert py_route(RA, RB) == [P(304, 150), P(496, 150)] and py_route(RA, RC) == [P(200, 204), P(200, 396)]
assert py_route(RC, RB) == [P(269.9, 397.6), P(530.1, 202.4)] and py_route(RSQ1, RSQ2) == [P(102.8, 102.8), P(297.2, 297.2)]
assert py_route(RA, RTALL) == [P(252.8, 202.8), P(497.2, 447.2)]
assert py_route(box(1, 0, 0, 100, 100), box(2, 108, 0, 100, 100)) is None and py_route(box(1, 0, 0, 100, 100), box(2, 109, 0, 100, 100)) == [P(104, 50), P(105, 50)]
script("links_route", f"""
# Links.route (+4): the two ends of a straight arrow from one box to another, for a caller that names boxes and no coordinates.
# Both ends are on the line through the middles of the two rects, each 4px outside its own box's outline, rounded to one decimal.

# --- side by side: (100, 100, 200, 100) and (500, 100, 200, 100). The line through the middles is y 150; it leaves the first at x 300, enters the second at 500
{route(RA, RB)}
> [{c(P(304, 150))}, {c(P(496, 150))}]
# the other way round: p0 is always the end at <from>
{route(RB, RA)}
> [{c(P(496, 150))}, {c(P(304, 150))}]
# one above the other: out through the bottom, in through the top
{route(RA, RC)}
> [{c(P(200, 204))}, {c(P(200, 396))}]

# --- at a slant: from (100, 400, 200, 100), middle (200, 450), to (500, 100, 200, 100), middle (600, 150). d = (0.8, -0.6).
# A 200 x 100 rect is left after the smaller of 100 / 0.8 = 125 and 50 / 0.6 = 83.33: through its top, at 83.33. 4 further is 87.33: (200 + 69.87, 450 - 52.4)
{route(RC, RB)}
> [{c(P(269.9, 397.6))}, {c(P(530.1, 202.4))}]
# two squares on a diagonal leave through their corners: 70.71 along it, and 4 more
{route(RSQ1, RSQ2)}
> [{c(P(102.8, 102.8))}, {c(P(297.2, 297.2))}]
# a wide box to a tall one: (100, 100, 200, 100), middle (200, 150), to (500, 300, 100, 400), middle (550, 500). The first is left through its bottom, the second entered through its left side
{route(RA, RTALL)}
> [{c(P(252.8, 202.8))}, {c(P(497.2, 447.2))}]
# a box of no size is a point: the arrow starts 4 from it
{route(RDOT, box(2, 100, -50, 100, 100))}
> [{c(P(4, 0))}, {c(P(96, 0))}]

# --- the ends are within the reach of their own boxes: looked up, each is on its box (4 from the border)
Links.box_at {{"point": {c(P(304, 150))}, "boxes": {c([RA, RB])}}}
> 1
Links.box_at {{"point": {c(P(530.1, 202.4))}, "boxes": {c([RC, RB])}}}
> 2

# --- no room for an arrow. Two 100 x 100 boxes 8 apart: the ends would meet (L 108 is not more than 50 + 50 + 8)
{route(box(1, 0, 0, 100, 100), box(2, 108, 0, 100, 100))}
! *
# 9 apart: an arrow 1px long
{route(box(1, 0, 0, 100, 100), box(2, 109, 0, 100, 100))}
> [{c(P(104, 50))}, {c(P(105, 50))}]
# touching, overlapping, one inside the other, one middle for both, one box given twice
{route(box(1, 0, 0, 100, 100), box(2, 100, 0, 100, 100))}
! *
{route(box(1, 0, 0, 100, 100), box(2, 50, 20, 100, 100))}
! *
{route(box(1, 0, 0, 400, 400), box(2, 100, 120, 50, 50))}
! *
{route(box(1, 0, 0, 400, 400), box(2, 150, 150, 100, 100))}
! *
{route(RA, RA)}
! *
# what is no whole box
{route(RA, text(2, 500, 100, "hello"))}
! *
{route({"x": 0, "y": 0, "w": 10, "h": 10}, RA)}
! *
""")

# ---------------------------------------------------------------- Doc.connect, can_connect; Shapes.bbox and text_block passed up
CN = box(3, 305, 100, 20, 100)             # a sliver whose left side (x 305) is 1px from where the arrow leaves box 1 (304, 150): nearer than box 1's own border
A12 = arrow(4, RA, RB)
assert A12 == whole(line(4, (304, 150), (371.3, 150), (438.7, 150), (506, 150)), 1, 2)   # 09-Dec: the head seated 6 into box 2 (route's p3 was 496, 4 outside it)
DADD3 = f'Doc.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#000000"}}\nDoc.add_box {{"rect": {c(R(500, 100, 200, 100))}, "color": "#000000"}}\nDoc.add_box {{"rect": {c(R(305, 100, 20, 100))}, "color": "#000000"}}'
script("doc_connect", f"""
# Doc.connect (+4): an arrow from one box to another, by their ids. Its ends are Links.route's, it is straight, and it is on the two boxes from the start.

Doc.reset
{DADD3}
Doc.can_connect {{"from": 1, "to": 2}}
> true
Doc.connect {{"from": 1, "to": 2, "color": "#d93a2b"}}
Doc.last_added
> [4]
# a whole line, as add_line makes one, with the ends of Links.route, p3 then seated 6 into box 2 (09-Dec), and the control points at the thirds.
# from_box is 1 though box 3's border is nearer to p0 (1px, box 1's is 4): the caller named the box, nothing is looked up
Doc.elements
> [*, *, *, {c(dict(A12, color="#d93a2b"))}]
Links.box_at {{"point": {c(P(304, 150))}, "boxes": {c([RA, RB, CN])}}}
> 3

# from then on it is a line like any other: it follows its boxes
Doc.move {{"ids": [2], "dx": 0, "dy": 60}}
Doc.elements
> [*, *, *, {{"id": 4, "p0": {c(P(304, 150))}, "p3": {c(P(506, 210))}, "from_box": 1, "to_box": 2}}]
# and an end put elsewhere is looked up: p0, put where it was, is on the sliver now
Doc.set_line_point {{"id": 4, "point": "p0", "to": {c(P(304, 150))}}}
Doc.elements
> [*, *, *, {{"id": 4, "from_box": 3, "to_box": 2}}]

# the other way, at a slant, in another color: a second line between the same boxes is fine
Doc.connect {{"from": 2, "to": 1, "color": "#000000"}}
Doc.last_added
> [5]
Doc.elements
> [*, *, *, *, {{"id": 5, "type": "line", "from_box": 2, "to_box": 1, "color": "#000000", "width": 6, "kickback": false, "dashed": false, "label": "", "label_off": null, "file": null}}]

# --- can_connect: two boxes of the current snapshot with room between them. It answers false, it does not refuse
Doc.add_text {{"at": {c(P(120, 300))}, "text": "hello", "color": "#000000"}}
Doc.can_connect {{"from": 1, "to": 6}}
> false
Doc.can_connect {{"from": 6, "to": 1}}
> false
Doc.can_connect {{"from": 4, "to": 2}}
> false
Doc.can_connect {{"from": 1, "to": 99}}
> false
Doc.can_connect {{"from": 1, "to": 1}}
> false
# box 3 touches the reach of box 1 but not box 1: 5 apart along the line through their middles is no room (8 is not enough either)
Doc.can_connect {{"from": 1, "to": 3}}
> false
Doc.can_connect {{"from": 3, "to": 2}}
> true

# --- refused, and nothing is added: what can_connect says no to; a color that is none
Doc.connect {{"from": 1, "to": 6, "color": "#000000"}}
! *
Doc.connect {{"from": 99, "to": 1, "color": "#000000"}}
! *
Doc.connect {{"from": 1, "to": 1, "color": "#000000"}}
! *
Doc.connect {{"from": 1, "to": 3, "color": "#000000"}}
! *
Doc.connect {{"from": 1, "to": 2, "color": "red"}}
! *
Doc.last_added
> [6]
Doc.elements
> [*, *, *, *, *, *]

# --- the boxes are those of the current snapshot: in a new one without box 2 there is nothing to connect to
Doc.new_snapshot
Doc.remove {{"ids": [5, 4, 2]}}
Doc.can_connect {{"from": 3, "to": 2}}
> false
Doc.select_snapshot {{"id": 0}}
Doc.can_connect {{"from": 3, "to": 2}}
> true

# --- Shapes.bbox and Shapes.text_block, passed up for Llm (which has one child, Diagram): the same answers
Doc.bbox {{"element": {c(RB)}}}
> {c(R(500, 100, 200, 100))}
Doc.text_block {{"text": "a\\nb", "size": 20, "bold": false}}
> {{"w": *, "h": 50}}
""")

GADD2 = f'Diagram.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#000000"}}\nDiagram.add_box {{"rect": {c(R(500, 100, 200, 100))}, "color": "#000000"}}'
A12_3 = arrow(3, RA, RB)
script("diagram_connect", f"""
# Diagram.connect (+4): Doc.connect as one step.

# before there is a diagram
Diagram.connect {{"from": 1, "to": 2, "color": "#000000"}}
! *no diagram yet*

Diagram.new_diagram
{GADD2}
Diagram.mark_saved {{"path": "/tmp/diagrammer-test-dir/x.json"}}
Diagram.can_connect {{"from": 1, "to": 2}}
> true
Diagram.connect {{"from": 1, "to": 2, "color": "#000000"}}
Diagram.elements
> [*, *, {c(A12_3)}]
# one step, "connect"; the new line alone is selected, as after add_line; the diagram is dirty
Diagram.undo_label
> "connect"
Diagram.selected
> [3]
Diagram.last_added
> [3]
Diagram.is_dirty
> true

# one undo takes the arrow away and puts the selection back; redo brings both
Diagram.undo
Diagram.elements
> [*, *]
Diagram.selected
> [2]
Diagram.is_dirty
> false
Diagram.redo
Diagram.elements
> [*, *, {{"id": 3, "from_box": 1, "to_box": 2}}]
Diagram.selected
> [3]

# refused: no step is recorded and nothing changes
Diagram.connect {{"from": 1, "to": 1, "color": "#000000"}}
! *
Diagram.connect {{"from": 1, "to": 3, "color": "#000000"}}
! *
Diagram.connect {{"from": 1, "to": 2, "color": "black"}}
! *
Diagram.can_connect {{"from": 1, "to": 3}}
> false
Diagram.undo_label
> "connect"
Diagram.elements
> [*, *, *]

# Shapes.bbox and text_block, passed up through Doc
Diagram.bbox {{"element": {c(RA)}}}
> {c(R(100, 100, 200, 100))}
Diagram.text_block {{"text": "hello", "size": 38, "bold": true}}
> {{"w": *, "h": 47.5}}
""")

# ---------------------------------------------------------------- fixture of +4
# described.json: a file written since +3, exactly as Format.encode writes it, with everything describe tells apart: a frame with boxes in it, a box with
# one text, with two, with none, a text in no box, arrows box to box (with a label and a file), box to nowhere, nowhere to nowhere, nowhere to a box,
# a brush stroke; a second snapshot where two boxes are one rect. Its first color is not black: what an LLM adds is drawn in it.
INK = "#1b1e23"
DB1 = box(1, 60, 60, 700, 400, color="#6b7280", dashed=True)                 # the frame
DB2 = box(2, 100, 160, 200, 100, color=INK)
DB3 = box(3, 460, 160, 200, 100, color="#2f7cf6", fill="tint")
DT4 = text(4, 80, 70, "Backend", color=INK)                                  # in the frame, above the two boxes
DT5 = text(5, 160, 186, "API", color=INK)
DT6 = text(6, 480, 165, "Db", color=INK)
DT7 = text(7, 480, 208, "replica", color=INK, size=30, bold=False)
DB8 = box(8, 1000, 160, 200, 100, color=INK, fill="solid")
DT9 = text(9, 1000, 500, 'a "note"\nhere', color=INK)
DL10 = whole(line(10, (304, 210), (354.7, 210), (405.3, 210), (456, 210), color=INK, label="reads"), 2, 3, file="src/db.ts")
DL11 = whole(line(11, (560, 264), (673.5, 376), (787, 488), (900.5, 600), color=INK, dashed=True), 3, None)
DL12 = whole(line(12, (1300, 700), (1366.7, 733.3), (1433.3, 766.7), (1500, 800), color="#d93a2b", kickback=True))
DL13 = whole(line(13, (1100, 400), (1100, 354.7), (1100, 309.3), (1100, 264), color=INK), None, 8)
DS14 = brush(14, [[800, 700], [820, 740], [860, 720]], color="#18914a")
DB2b = box(2, 100, 100, 200, 100, color=INK)
DT5b = text(5, 160, 126, "API", color=INK)
DB16 = box(16, 100, 100, 200, 100, color=INK)                                # the same rect as box 2, added after it
DL17 = whole(line(17, (304, 120), (360, 130), (360, 170), (304, 180), color=INK), 16, 16)
DESC_STATE = {"page": PAGE, "palette": [INK, "#ffffff", "#2f7cf6"],
              "snapshots": {"order": [0, 1], "names": {"0": "overview", "1": "the detail"}, "current": 0, "counter": 2, "files": {}},
              "elements": {"by_snapshot": {"0": [DB1, DB2, DB3, DT4, DT5, DT6, DT7, DB8, DT9, DL10, DL11, DL12, DL13, DS14], "1": [DB2b, DT5b, DB16, DL17]}, "next_id": 18}}
DESC_TEXT = text_of(file_of(DESC_STATE))
write(FX + "/described.json", DESC_TEXT)
H["described.json"] = sha(FX + "/described.json")
def middle(t):   # the middle of a text's block
    tw, th = tblock(t["text"], t["size"]) if t["bold"] else (None, None)
    return t["x"] + tw / 2, t["y"] + th / 2
def within(b, p): return b["x"] <= p[0] <= b["x"] + b["w"] and b["y"] <= p[1] <= b["y"] + b["h"]
# the fixture is what the comments say it is, whatever the font's table says (a regular text is narrower than a bold one: 7 is checked as if bold)
assert within(DB1, middle(DT4)) and not within(DB2, middle(DT4)) and not within(DB3, middle(DT4))
assert within(DB2, middle(DT5)) and within(DB3, middle(DT6)) and within(DB3, middle(dict(DT7, bold=True))) and DT7["x"] + 0 >= DB3["x"]
assert not any(within(b, middle(DT9)) for b in (DB1, DB2, DB3, DB8)) and within(DB2b, middle(DT5b))
def lfx(name, path): return c({"diagram_fixture": "fixtures/" + name, "hash": H[name], "path": path})
DESC_0 = ['snapshots: 0 "overview" (current), 1 "the detail"',
          f"page 1600x900; palette {INK} #ffffff #2f7cf6",
          'box 1 60,60 700x400 #6b7280 dashed: text 4 "Backend"',
          f'box 2 100,160 200x100 {INK} in box 1: text 5 "API"',
          'box 3 460,160 200x100 #2f7cf6 fill tint in box 1: text 6 "Db", text 7 "replica"',
          f"box 8 1000,160 200x100 {INK} fill solid: no text",
          f'arrow 10 {INK}: box 2 "API" -> box 3 "Db" label "reads" file "src/db.ts"',
          f'arrow 11 {INK} dashed: box 3 "Db" -> free end at 900.5,600',
          "arrow 12 #d93a2b kickback: free end at 1300,700 -> free end at 1500,800",
          f"arrow 13 {INK}: free end at 1100,400 -> box 8",
          f'text 9 1000,500 {INK} "a \\"note\\"\\nhere"',
          "brush 14 #18914a 800,700 60x40"]
DESC_1 = ['snapshots: 0 "overview", 1 "the detail" (current)',
          f"page 1600x900; palette {INK} #ffffff #2f7cf6",
          f"box 2 100,100 200x100 {INK}: no text",
          f'box 16 100,100 200x100 {INK}: text 5 "API"',
          f'arrow 17 {INK}: box 16 "API" -> box 16 "API"']

# ---------------------------------------------------------------- Llm
NEW_FILE = text_of(file_of(NEW_STATE))
def hash_of(text): return hashlib.sha256(text.encode()).hexdigest()
def state_with(els, next_id): return dict(NEW_STATE, elements={"by_snapshot": {"0": els}, "next_id": next_id})
ONE_BOX = text_of(file_of(state_with([box(1, 100, 100, 200, 100)], 2)))
def status(**kw): return OKV(dict({"started": True, "path": None, "file_hash": None, "dirty": False, "snapshot": 0, "page": PAGE}, **kw))
BOX_AT_100 = L("add_box", text=None, at=P(100, 100), size={"w": 200, "h": 100})
script("llm_start", f"""
# Llm (+4): the file. An instance loads a diagram or starts a new one, and is told when it was saved.
# Nothing here writes: Llm sends nothing. `dg save` reads file_text, writes it and answers with saved; a script plays the answer.
# Run from backend/ (the fixtures' paths).

# --- before there is a diagram: status answers, everything else says what to do first
{L("status")}
{status(started=False)}
{L("describe")}
{NONE_YET}
{L("place_for", w=200, h=100)}
{NONE_YET}
{L("add_box", text=None, at=None, size=None)}
{NONE_YET}
{L("add_text", text="hello", at=None, in_box=None)}
{NONE_YET}
{L("connect", **{"from": 1, "to": 2, "label": None})}
{NONE_YET}
{L("saved", path="/tmp/diagrammer-test-dir/x.json", hash=hash_of(NEW_FILE))}
{NONE_YET}
{L("status")}
{status(started=False)}

# --- a new diagram: no file, nothing to save
{L("new_diagram")}
{L("status")}
{status()}
{L("file_text")}
> {c(NEW_FILE)}
{L("describe")}
> ["snapshots: 0 \\"snapshot_0\\" (current)", "page 1600x900; palette {" ".join(START_PALETTE)}"]

# --- saved: the answer of dg save, with the hash of what the file holds now. The diagram has a file, and is not dirty
{BOX_AT_100}
{L("status")}
{status(dirty=True)}
{L("saved", path="/tmp/diagrammer-test-dir/x.json", hash=hash_of(ONE_BOX))}
{L("status")}
{status(path="/tmp/diagrammer-test-dir/x.json", file_hash=hash_of(ONE_BOX))}
# a change makes it dirty; the hash stays what the file holds
{L("move", ids=[1], dx=10, dy=0)}
{L("status")}
{status(path="/tmp/diagrammer-test-dir/x.json", file_hash=hash_of(ONE_BOX), dirty=True)}
# an answer whose hash is not that of the diagram as it is now is no save (here: the hash of what was saved before). It says what to run
{L("saved", path="/tmp/diagrammer-test-dir/x.json", hash=hash_of(ONE_BOX))}
! *dg save*
{L("saved", path="/tmp/diagrammer-test-dir/x.json", hash=ZERO)}
! *dg save*
{L("saved", path="", hash=hash_of(ONE_BOX))}
! *
{L("status")}
{status(path="/tmp/diagrammer-test-dir/x.json", file_hash=hash_of(ONE_BOX), dirty=True)}
# saved under another name: that is its file from now on
{L("move", ids=[1], dx=-10, dy=0)}
{L("saved", path="/tmp/diagrammer-test-dir/y.json", hash=hash_of(ONE_BOX))}
{L("status")}
{status(path="/tmp/diagrammer-test-dir/y.json", file_hash=hash_of(ONE_BOX))}

# --- load_diagram: the fixture is what is read, the path is the diagram's file (dg load gives a copy that is never written again, and the file itself)
Llm.load_diagram {lfx("two_snapshots.json", "/home/someone/diagrams/two.json")}
{L("status")}
{status(path="/home/someone/diagrams/two.json", file_hash=H["two_snapshots.json"], snapshot=1)}
{L("describe")}
> ["snapshots: 0 \\"snapshot_0\\", 1 \\"after\\" (current)", "page 1600x900; palette #000000 #ffffff #11223380", "box 1 100,400 200x100 #000000: no text", "text 4 120,300 #000000 \\"hello\\\\nworld\\""]
# a version 1 file loads too, and is not dirty; saved, it is written as version 2 (the hash is another from then on)
Llm.load_diagram {lfx("v1_minimal.json", "fixtures/v1_minimal.json")}
{L("status")}
{status(path="fixtures/v1_minimal.json", file_hash=H["v1_minimal.json"], snapshot=1)}
{L("saved", path="fixtures/v1_minimal.json", hash=hash_of(V1_MIN_AS_V2))}
{L("status")}
{status(path="fixtures/v1_minimal.json", file_hash=hash_of(V1_MIN_AS_V2), snapshot=1)}

# refused, in Diagram's words, and nothing changes: another hash, no such file, not a diagram, no path
Llm.load_diagram {c({"diagram_fixture": "fixtures/two_snapshots.json", "hash": ZERO, "path": "/x.json"})}
! *hash is*
Llm.load_diagram {c({"diagram_fixture": "fixtures/nowhere.json", "hash": ZERO, "path": "/x.json"})}
! *no such file*
Llm.load_diagram {lfx("not_a_diagram.json", "/x.json")}
! *not a diagram*
Llm.load_diagram {lfx("two_snapshots.json", "")}
! *
{L("status")}
{status(path="fixtures/v1_minimal.json", file_hash=hash_of(V1_MIN_AS_V2), snapshot=1)}

# --- a new diagram has no file and no hash again
{L("new_diagram")}
{L("status")}
{status()}
""")

script("llm_describe", f"""
# Llm.describe (+4): the snapshot shown, as lines an LLM reads. fixtures/described.json has one of everything a line can say.
# Run from backend/.

Llm.load_diagram {lfx("described.json", "/home/someone/diagrams/described.json")}
# the snapshots and which is shown; the page and the palette; then boxes, arrows, the texts that belong to no box, brush strokes, each in the order added.
# A text belongs to the box the middle of its block is in, the smallest of them: "API" is box 2's, not the frame's; "Backend" is the frame's.
# A box says which box it is in. An arrow names its boxes by id and title (the first of a box's texts); a free end says where it is.
# Strings are written as JSON writes them: the note's quotes and its line break do not break the line.
{L("describe")}
{OKV(DESC_0)}

# the other snapshot. Two boxes with one rect: the text is the one's that was added last, and neither is in the other
{L("select_snapshot", id=1)}
{L("describe")}
{OKV(DESC_1)}
# showing another snapshot is no change to save
{L("status")}
> {{"dirty": false, "snapshot": 1}}

# --- a text is a box's by where it is, and by nothing else: moved out of its box it is a text of no box, and the arrows lose the title
{L("select_snapshot", id=0)}
{L("move", ids=[5], dx=0, dy=400)}
{L("describe")}
> [*, *, *, "box 2 100,160 200x100 {INK} in box 1: no text", *, *, "arrow 10 {INK}: box 2 -> box 3 \\"Db\\" label \\"reads\\" file \\"src/db.ts\\"", *, *, *, "text 5 160,586 {INK} \\"API\\"", *, *]
# a box moved without its text leaves the text behind: it is the frame's now. A move names both ids
{L("move", ids=[3], dx=0, dy=200)}
{L("describe")}
> [*, *, "box 1 60,60 700x400 #6b7280 dashed: text 4 \\"Backend\\", text 6 \\"Db\\", text 7 \\"replica\\"", *, "box 3 460,360 200x100 #2f7cf6 fill tint in box 1: no text", ...]
{L("move", ids=[6, 7], dx=0, dy=200)}
{L("describe")}
> [*, *, "box 1 60,60 700x400 #6b7280 dashed: text 4 \\"Backend\\"", *, "box 3 460,360 200x100 #2f7cf6 fill tint in box 1: text 6 \\"Db\\", text 7 \\"replica\\"", ...]
# a box that no longer lies wholly in the frame is in no box
{L("move", ids=[2], dx=-60, dy=0)}
{L("describe")}
> [*, *, *, "box 2 40,160 200x100 {INK}: no text", ...]

# --- what the lines leave out, elements gives: every element of the snapshot shown, whole
{L("elements")}
> [{{"id": 1, "width": 6, "radius": 6}}, *, *, *, *, *, {{"id": 7, "size": 30, "bold": false}}, *, *, {{"id": 10, "c1": *, "label_off": null}}, *, *, *, *]

# --- it is the middle of a text that counts, not its corner. Box 1 is (100, 100, 200, 100). Text 2 starts 10 left of it and its middle is inside: the box's.
# Text 3 starts inside, 10 from the box's right edge, and its middle is outside: a text of no box
{L("new_diagram")}
{L("add_box", text=None, at=P(100, 100), size={"w": 200, "h": 100})}
{L("add_text", text="hello", at=P(90, 120), in_box=None)}
{L("add_text", text="hello", at=P(290, 140), in_box=None)}
{L("describe")}
> [*, *, "box 1 100,100 200x100 #000000: text 2 \\"hello\\"", "text 3 290,140 #000000 \\"hello\\""]
# --- an arrow that is both: dashed is said before kickback
{L("add_box", text=None, at=P(500, 100), size={"w": 200, "h": 100})}
{L("connect", **{"from": 1, "to": 4, "label": None})}
{L("set_prop", ids=[5], prop="dashed", value=True)}
{L("set_prop", ids=[5], prop="kickback", value=True)}
{L("describe")}
> [*, *, *, "box 4 500,100 200x100 #000000: no text", "arrow 5 #000000 dashed kickback: box 1 \\"hello\\" -> box 4", *]
""")

# place_for: the first free place, row by row. A rect is free when, grown by 80, it overlaps no element's bbox
def at_auto(text=None, size=None): return L("add_box", text=text, at=None, size=size)
HELLO_W = tblock("hello")[0]
HELLO_FREE_X = 40 + 20 * _math.ceil((HELLO_W + 80) / 20)   # the first x of 40, 60, 80 ... that is 80 right of the text's right edge
assert 2 < (HELLO_W + 80) % 20 < 18 and HELLO_W / 2 > 10, "the hello cases sit too near an edge for this font table"
script("llm_place", f"""
# Llm.place_for (+4): where add_box and add_text put what is given no place. The places are x = 40, 60, 80 ... and y = 40, 60, 80 ...,
# 40 inside the page (1600 x 900), tried row by row from the top; one is free when the rect, grown by 80 on every side, overlaps the bbox of no element.

{L("new_diagram")}
# an empty page: the top left place
{L("place_for", w=200, h=100)}
> {c(P(40, 40))}
{L("place_for", w=0, h=0)}
> {c(P(40, 40))}
# what does not fit 40 inside the page has no place: the widest is 1520, the highest 820
{L("place_for", w=1520, h=820)}
> {c(P(40, 40))}
{L("place_for", w=1521, h=100)}
> null
{L("place_for", w=200, h=821)}
> null
# refused: what is no size
{L("place_for", w=-1, h=100)}
! *
{L("place_for", w="200", h=100)}
! *

# --- a box at (40, 40, 200, 100). The next 200 x 100 place in its row is 80 clear of it: x 320 (grown by 80 it starts at 240, where the box ends: touching is free)
{at_auto()}
{L("elements")}
> [{c(box(1, 40, 40, 200, 100))}]
{L("place_for", w=200, h=100)}
> {c(P(320, 40))}
# a rect too wide for what is left of the row goes below: 80 under the box's bottom edge (140) is y 220
{L("place_for", w=1300, h=100)}
> {c(P(40, 220))}
# it asks, it changes nothing
{L("status")}
> {{"dirty": true}}
{L("elements")}
> [*]

# --- a row fills from the left: x 40, 320, 600, 880, 1160; a sixth would end at 1640, outside, and starts the next row
{at_auto()}
{at_auto()}
{at_auto()}
{at_auto()}
{L("elements")}
> [*, {{"x": 320, "y": 40}}, {{"x": 600, "y": 40}}, {{"x": 880, "y": 40}}, {{"x": 1160, "y": 40}}]
{at_auto()}
{L("last_added")}
> [6]
{L("elements")}
> [*, *, *, *, *, {c(box(6, 40, 220, 200, 100))}]
# a gap is taken first: without the third box, x 600 is the first free place again
{L("remove", ids=[3])}
{L("place_for", w=200, h=100)}
> {c(P(600, 40))}
# but not by what does not fit it: between the boxes at 320 and 880 there are 360, and a 201 wide rect needs 361
{L("place_for", w=201, h=100)}
> {c(P(320, 220))}

# --- every element counts, by its bbox: an arrow's is its curve and its head. From box 1 (40, 40) to box 6 (40, 220) it runs down x 140, from y 144 to 216
{L("connect", **{"from": 1, "to": 6, "label": None})}
{L("place_for", w=20, h=20)}
> {c(P(600, 40))}
{L("remove", ids=[2])}
# with the box at 320 gone, the first place right of box 1 is still x 320 (80 clear of box 1's right edge, 240): the arrow is narrower than its boxes
{L("place_for", w=20, h=20)}
> {c(P(320, 40))}

# --- not only boxes: a text alone on the page ("hello" at (40, 40), {js(r1(HELLO_W))} wide) keeps its row clear for 80 beyond its right edge
{L("new_diagram")}
{L("add_text", text="hello", at=P(40, 40), in_box=None)}
{L("place_for", w=200, h=100)}
> {c(P(HELLO_FREE_X, 40))}
# an arrow alone: its two boxes removed, it lies from x 244 to 606 at y 90 (its head was seated 6 into the second box, 09-Dec), both
# ends free. The first place in its row is 80 right of its head (a whole 20)
{L("new_diagram")}
{L("add_box", text=None, at=P(40, 40), size={"w": 200, "h": 100})}
{L("add_box", text=None, at=P(600, 40), size={"w": 200, "h": 100})}
{L("connect", **{"from": 1, "to": 2, "label": None})}
{L("remove", ids=[1, 2])}
{L("describe")}
> [*, *, "arrow 3 #000000: free end at 244,90 -> free end at 606,90"]
{L("place_for", w=200, h=100)}
> {c(P(700, 40))}

# --- a page with no free place: null, and add_box and add_text say what to give
{L("new_diagram")}
{L("add_box", text=None, at=P(0, 0), size={"w": 1600, "h": 900})}
{L("place_for", w=200, h=100)}
> null
{at_auto()}
! *no free place*give at*
{L("add_text", text="hello", at=None, in_box=None)}
! *no free place*give at*
{L("elements")}
> [*]
""")

# add_box, add_text
T_DB = mid(500, 100, 200, 100, "Db")
W_LONG, H_LONG = fit("A much longer title")
assert fit("Db") == (200, 100) and W_LONG > 200 and H_LONG == 100 and fit("a\nb\nc")[1] == 200 and fit("a\nb\nc")[0] == 200 and T_DB[1] == 126.3
T_LONG = mid(40, 40, W_LONG, H_LONG, "A much longer title")
ABC = "a\nb\nc"
BLANK_LINES = " \n "
T_IN = mid(100, 100, 300, 150, "Server")
TW_NOTE, TH_NOTE = tblock("note")
script("llm_add", f"""
# Llm.add_box, add_text (+4): boxes and texts, placed by the caller or not. Everything is drawn in the palette's first color.
# The numbers of a text's place come from the font's table (modules/dm_sans_widths.ts): its block is put in the middle of its box.

{L("new_diagram")}
# --- a box where and as large as the caller says. last_added is its id
{L("add_box", text=None, at=P(100, 100), size={"w": 300, "h": 150})}
{L("last_added")}
> [1]
{L("elements")}
> [{c(box(1, 100, 100, 300, 150))}]

# --- with a text: a text element in the middle of the box (its block's middle is the box's; 100 high, a 47.5 high line starts 26.25 down: 26.3),
# size 38 and bold as every new text. The text is added first: last_added is the box, its text is the id before
{L("add_box", text="Db", at=P(500, 100), size={"w": 200, "h": 100})}
{L("last_added")}
> [3]
{L("elements")}
> [*, {c(text(2, T_DB[0], T_DB[1], "Db"))}, {c(box(3, 500, 100, 200, 100))}]
{L("describe")}
> [*, *, "box 1 100,100 300x150 #000000: no text", "box 3 500,100 200x100 #000000: text 2 \\"Db\\""]

# --- no size: 200 x 100, or what the text needs: its block and 48, up to a whole 20. No place: place_for.
# The first free place is in the top row (y 40), right of both boxes: 80 clear of box 3's right edge (700) is x 780. Left of that every place is within 80 of box 1 or box 3
{L("add_box", text="A much longer title", at=None, size=None)}
{L("elements")}
> [*, *, *, {c(text(4, mid(780, 40, W_LONG, H_LONG, "A much longer title")[0], mid(780, 40, W_LONG, H_LONG, "A much longer title")[1], "A much longer title"))}, {c(box(5, 780, 40, W_LONG, H_LONG))}]
# three lines are 142.5 high: with 48 that is 190.5, so 200. A short text keeps the box at 200 wide
{L("add_box", text=ABC, at=P(40, 420), size=None)}
{L("elements")}
> [*, *, *, *, *, {c(text(6, mid(40, 420, 200, 200, ABC)[0], mid(40, 420, 200, 200, ABC)[1], ABC))}, {c(box(7, 40, 420, 200, 200))}]
# a box of no size is a box (the page's own would not be sent, but Doc takes it)
{L("add_box", text=None, at=P(900, 700), size={"w": 0, "h": 0})}
{L("last_added")}
> [8]

# --- add_text: where the caller says (its top left)
{L("add_text", text="a note", at=P(1000, 600), in_box=None)}
{L("last_added")}
> [9]
{L("elements")}
> [*, *, *, *, *, *, *, *, {c(text(9, 1000, 600, "a note"))}]
# in a box: in its middle, as add_box puts one. It is that box's text from now on
{L("add_text", text="Server", at=None, in_box=1)}
{L("elements")}
> [*, *, *, *, *, *, *, *, *, {c(text(10, T_IN[0], T_IN[1], "Server"))}]
{L("describe")}
> [*, *, "box 1 100,100 300x150 #000000: text 10 \\"Server\\"", ...]
# neither: a free place for its block
{L("add_text", text="note", at=None, in_box=None)}
{L("last_added")}
> [11]
{L("place_for", w=TW_NOTE, h=TH_NOTE)}
> {{"x": *, "y": *}}

# --- refused, each saying what is wrong, and nothing is added: a blank text; a size or a place that is none; both a place and a box; what is no box
{L("add_box", text="  ", at=P(0, 0), size=None)}
! *blank*null*
{L("add_box", text="", at=P(0, 0), size=None)}
! *blank*null*
{L("add_box", text=None, at=P(0, 0), size={"w": -10, "h": 50})}
! *size*
{L("add_box", text=None, at=P(0, 0), size={"w": 10})}
! *size*
{L("add_box", text=None, at={"x": 5}, size=None)}
! *at*
{L("add_box", text=5, at=None, size=None)}
! *
{L("add_text", text=BLANK_LINES, at=P(0, 0), in_box=None)}
! *blank*
{L("add_text", text="hello", at=P(0, 0), in_box=1)}
! *at or in_box*
{L("add_text", text="hello", at=None, in_box=10)}
! *not a box*Llm.describe*
{L("add_text", text="hello", at=None, in_box=99)}
! *not a box*Llm.describe*
{L("add_text", text="hello", at="here", in_box=None)}
! *
{L("last_added")}
> [11]
{L("elements")}
> [*, *, *, *, *, *, *, *, *, *, *]

# --- the palette's first color is what an LLM draws in: fixtures/described.json has another than black
Llm.load_diagram {lfx("described.json", "/home/someone/diagrams/described.json")}
{L("add_box", text="Queue", at=P(1000, 600), size=None)}
{L("elements")}
> [*, *, *, *, *, *, *, *, *, *, *, *, *, *, {{"id": 18, "type": "text", "color": "{INK}"}}, {{"id": 19, "type": "box", "color": "{INK}", "x": 1000, "y": 600, "w": 200, "h": 100}}]
{L("status")}
> {{"dirty": true, "path": "/home/someone/diagrams/described.json", "file_hash": "{H["described.json"]}"}}
""")

LA1, LB2, LC3 = RA, RB, RC
LL4 = arrow(4, LA1, LB2, label="calls")
LL5 = arrow(5, LA1, LC3)
LL6 = arrow(6, LC3, LB2)
THREE = "\n".join(L("add_box", text=None, at=P(b["x"], b["y"]), size={"w": b["w"], "h": b["h"]}) for b in (LA1, LB2, LC3))
script("llm_connect", f"""
# Llm.connect (+4): an arrow from a box to a box, by their ids, with a label or without. It is on the two boxes from the start.

{L("new_diagram")}
{THREE}
{L("can_connect", **{"from": 1, "to": 2})}
> true
{L("connect", **{"from": 1, "to": 2, "label": "calls"})}
{L("last_added")}
> [4]
# straight, from 4 outside the one box to 6 into the other (09-Dec: the head seated on its border), in the palette's first color, with its label
{L("elements")}
> [*, *, *, {c(LL4)}]
# no label: null or ""
{L("connect", **{"from": 1, "to": 3, "label": None})}
{L("connect", **{"from": 3, "to": 2, "label": ""})}
{L("elements")}
> [*, *, *, *, {c(LL5)}, {c(LL6)}]
{L("describe")}
> [*, *, *, *, *, "arrow 4 #000000: box 1 -> box 2 label \\"calls\\"", "arrow 5 #000000: box 1 -> box 3", "arrow 6 #000000: box 3 -> box 2"]

# --- it follows its boxes: box 2 moved down by 100 takes the ends on it along
{L("move", ids=[2], dx=0, dy=100)}
{L("elements")}
> [*, *, *, {{"id": 4, "p0": {c(P(304, 150))}, "p3": {c(P(506, 250))}, "from_box": 1, "to_box": 2}}, *, {{"id": 6, "p3": {c(P(538.1, 296.4))}, "to_box": 2}}]

# --- an end put elsewhere (set_line_point) is looked up as the window does it: within 24px of a border it is on that box, further it is free
{L("set_line_point", id=4, point="p3", to=P(400, 600))}
{L("describe")}
> [*, *, *, *, *, "arrow 4 #000000: box 1 -> free end at 400,600 label \\"calls\\"", *, *]
{L("set_line_point", id=4, point="p3", to=P(200, 380))}
{L("describe")}
> [*, *, *, *, *, "arrow 4 #000000: box 1 -> box 3 label \\"calls\\"", *, *]
# a control point bends it; nothing is looked up
{L("set_line_point", id=4, point="c1", to=P(400, 300))}
{L("elements")}
> [*, *, *, {{"id": 4, "c1": {c(P(400, 300))}, "from_box": 1, "to_box": 3}}, *, *]

# --- a label, a file and a color are set with set_prop (Doc's table); prop_fits asks first
{L("prop_fits", prop="file", value="")}
> false
{L("set_prop", ids=[5], prop="label", value="reads")}
{L("set_prop", ids=[5], prop="file", value="src/db.ts")}
{L("set_prop", ids=[5, 1], prop="color", value="#d93a2b")}
{L("set_prop", ids=[5], prop="dashed", value=True)}
{L("describe")}
> [*, *, "box 1 100,100 200x100 #d93a2b: no text", *, *, *, "arrow 5 #d93a2b dashed: box 1 -> box 3 label \\"reads\\" file \\"src/db.ts\\"", *]

# --- refused, each saying what to do, and nothing is added: what is no box; one box; boxes with no room between them; a label that is none
{L("add_text", text="hello", at=P(1000, 700), in_box=None)}
{L("connect", **{"from": 1, "to": 7, "label": None})}
! *7 is not a box*Llm.describe*
{L("connect", **{"from": 99, "to": 1, "label": None})}
! *99 is not a box*Llm.describe*
{L("connect", **{"from": 4, "to": 1, "label": None})}
! *4 is not a box*Llm.describe*
{L("connect", **{"from": 1, "to": 1, "label": None})}
! *one box*
{L("add_box", text=None, at=P(250, 150), size={"w": 200, "h": 100})}
{L("can_connect", **{"from": 1, "to": 8})}
> false
{L("connect", **{"from": 1, "to": 8, "label": None})}
! *1 and 8*Llm.move*
{L("connect", **{"from": 1, "to": 2, "label": 5})}
! *label*
{L("last_added")}
> [8]
{L("elements")}
> [*, *, *, *, *, *, *, *]
# moved apart, they connect
{L("move", ids=[8], dx=600, dy=500)}
{L("connect", **{"from": 1, "to": 8, "label": None})}
{L("last_added")}
> [9]
""")

TWO_PATH = "/home/someone/diagrams/two.json"
script("llm_edit", f"""
# Llm (+4): the verbs it passes up from Diagram, as an LLM's session on a file: move, resize, set a text, set a property, remove, snapshots, and what dg reads to write.
# Run from backend/.

Llm.load_diagram {lfx("two_snapshots.json", TWO_PATH)}
{L("select_snapshot", id=0)}
{L("describe")}
> ["snapshots: 0 \\"snapshot_0\\" (current), 1 \\"after\\"", "page 1600x900; palette #000000 #ffffff #11223380", "box 1 100,100 200x100 #000000: no text", "box 2 500,100 200x100 #11223380 fill tint dashed: no text",
> "arrow 3 #000000 kickback: box 1 -> box 2 label \\"calls\\"", "text 4 120,300 #000000 \\"hello\\\\nworld\\"", "brush 5 #ffffff 800,400 40x10"]
# showing a snapshot is no change: nothing to save
{L("status")}
{status(path=TWO_PATH, file_hash=H["two_snapshots.json"])}

# --- move: the text into box 1 (it is the box's text then, and the arrow names the box by it); a box and its text together
{L("move", ids=[4], dx=20, dy=-195)}
{L("describe")}
> [*, *, "box 1 100,100 200x100 #000000: text 4 \\"hello\\\\nworld\\"", *, "arrow 3 #000000 kickback: box 1 \\"hello\\\\nworld\\" -> box 2 label \\"calls\\"", *]
{L("move", ids=[1, 4], dx=0, dy=300)}
{L("describe")}
> [*, *, "box 1 100,400 200x100 #000000: text 4 \\"hello\\\\nworld\\"", ...]
{L("status")}
> {{"dirty": true}}
# resize_box, set_text, set_prop, remove
{L("resize_box", id=2, rect=R(500, 100, 300, 200))}
{L("set_text", id=4, text="Server")}
{L("set_prop", ids=[2], prop="fill", value="none")}
{L("set_prop", ids=[2], prop="dashed", value=False)}
{L("remove", ids=[5])}
{L("describe")}
> [*, *, "box 1 100,400 200x100 #000000: text 4 \\"Server\\"", "box 2 500,100 300x200 #11223380: no text", "arrow 3 #000000 kickback: box 1 \\"Server\\" -> box 2 label \\"calls\\""]

# --- snapshots: a new one is a copy and is shown; the verbs work on the one shown
{L("new_snapshot")}
{L("status")}
> {{"snapshot": 2}}
{L("remove", ids=[3])}
{L("describe")}
> ["snapshots: 0 \\"snapshot_0\\", 1 \\"after\\", 2 \\"snapshot_2\\" (current)", *, *, *]
{L("select_snapshot", id=0)}
{L("describe")}
> ["snapshots: 0 \\"snapshot_0\\" (current), 1 \\"after\\", 2 \\"snapshot_2\\"", *, *, *, *]
{L("select_snapshot", id=7)}
! *

# --- what dg reads: the file's text, and a snapshot's picture on a paper (any snapshot, not only the one shown). Neither changes anything
{L("file_text")}
{L("export_svg", snapshot=2, paper="#f2f2f2")}
{L("export_svg", snapshot=7, paper="#f2f2f2")}
! *
{L("export_svg", snapshot=0, paper="white")}
! *
{L("status")}
{status(path=TWO_PATH, file_hash=H["two_snapshots.json"], dirty=True)}

# --- refused, in Diagram's words: an id that is not in the snapshot shown
{L("move", ids=[99], dx=1, dy=1)}
! *
{L("set_prop", ids=[1], prop="label", value="x")}
! *
{L("remove", ids=[])}
! *
""")


# ================================================================ +5: weston's brainstorm (vibes/TODO_plus5_brainstorm.md): the edit pane's fields, the four color sliders,
# a label moved, a snapshot renamed, the kickback toggle. 09-Dec weston: "following initial_brainstorm.txt is a requirement"
import math as _m
def _r(v, n): return _m.floor(v * 10 ** n + 0.5) / 10 ** n   # Math.round(v x 10^n) / 10^n
# ---------------------------------------------------------------- Shapes.fields
def F(prop, kind, value, mixed=False, mn=None, mx=None, options=()):
    return {"prop": prop, "kind": kind, "min": mn, "max": mx, "options": list(options), "value": None if mixed else value, "mixed": mixed}
FILLS = ["none", "tint", "solid"]
def f_color(v, mixed=False): return F("color", "color", v, mixed)
def f_width(v, mixed=False): return F("width", "number", v, mixed, 1, 24)
def f_fill(v, mixed=False): return F("fill", "enum", v, mixed, options=FILLS)
def f_radius(v, mixed=False): return F("radius", "number", v, mixed, 0, 60)
def f_dashed(v, mixed=False): return F("dashed", "bool", v, mixed)
def f_size(v, mixed=False): return F("size", "number", v, mixed, 8, 120)
def f_bold(v, mixed=False): return F("bold", "bool", v, mixed)
def f_label(v, mixed=False): return F("label", "string", v, mixed)
def f_kick(v, mixed=False): return F("kickback", "bool", v, mixed)
def f_file(v, mixed=False): return F("file", "path", v, mixed)
FB = box(1, 100, 100, 200, 100, color="#11223380", width=4, fill="tint", radius=0, dashed=True)
FB2 = box(2, 500, 100, 200, 100)
FT = text(3, 120, 300, "hello", color="#d93a2b", size=50, bold=False)
FL = whole(line(4, (300, 150), (360, 150), (440, 150), (500, 150), width=4, kickback=True, label="calls"), 1, 2, file="src/api.ts")
FL2 = whole(line(5, (0, 0), (10, 0), (20, 0), (30, 0)))
FS = brush(6, [[800, 400], [820, 410]], color="#000000ff")
def fields(els): return f'Shapes.fields {{"elements": {c(els)}}}'
script("shapes_fields", f"""
# Shapes.fields (+5, weston's brainstorm): the edit pane "has only properties mutual between all selected elements, so for example color is always there".
# One Field per property every one of the elements has, in the order of the table: color, width, fill, radius, dashed, size, bold, label, kickback, file

# none: no field
{fields([])}
> []
# one of each type: its own properties, with its values and the ranges a number is kept within
{fields([FB])}
> {c([f_color("#11223380"), f_width(4), f_fill("tint"), f_radius(0), f_dashed(True)])}
{fields([FT])}
> {c([f_color("#d93a2b"), f_size(50), f_bold(False)])}
{fields([FL])}
> {c([f_color("#000000"), f_width(4), f_dashed(False), f_label("calls"), f_kick(True), f_file("src/api.ts")])}
{fields([FS])}
> {c([f_color("#000000ff"), f_width(6)])}
# a line that points at no file: its file is null, and that is no mix
{fields([FL2])}
> [*, *, *, {c(f_label(""))}, {c(f_kick(False))}, {c(f_file(None))}]

# two boxes: their five properties; where they differ the field is mixed and has no value
{fields([FB, FB2])}
> {c([f_color(None, True), f_width(None, True), f_fill(None, True), f_radius(None, True), f_dashed(None, True)])}
# the same box twice is no mix
{fields([FB2, dict(FB2, id=7)])}
> {c([f_color("#000000"), f_width(6), f_fill("none"), f_radius(6), f_dashed(False)])}
# a box and a line: what both have, color, width, dashed
{fields([FB2, FL])}
> {c([f_color("#000000"), f_width(None, True), f_dashed(False)])}
# a box and a brush stroke, a line and a brush stroke: color and width. "#000000" and "#000000ff" are two values
{fields([FB2, FS])}
> {c([f_color(None, True), f_width(6)])}
{fields([FS, FL])}
> {c([f_color(None, True), f_width(None, True)])}
# a text with anything else: color alone; all four types: color alone
{fields([FT, FB2])}
> {c([f_color(None, True)])}
{fields([dict(FT, color="#000000"), FB2, FL, dict(FS, color="#000000")])}
> {c([f_color("#000000")])}
# two lines: one points at a file, one at none: mixed. Neither: null and not mixed
{fields([FL, FL2])}
> {c([f_color("#000000"), f_width(None, True), f_dashed(False), f_label(None, True), f_kick(None, True), f_file(None, True)])}
{fields([FL2, dict(FL2, id=8, label="x")])}
> [*, *, *, {c(f_label(None, True))}, *, {c(f_file(None))}]
# the order the elements come in does not matter
{fields([FL, FB2])}
> {c([f_color("#000000"), f_width(None, True), f_dashed(False)])}

# refused: what is not a whole element
{fields([{k: v for k, v in FB2.items() if k != "radius"}])}
! *
{fields([dict(FB2, type="circle")])}
! *
""")

# ---------------------------------------------------------------- Shapes.from_oklch, to_oklch (v1's color.js)
def _lin(v): return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
def _gam(v): return 12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055
def _linear(l, cc, h):
    a, b = cc * _m.cos(h * _m.pi / 180), cc * _m.sin(h * _m.pi / 180)
    L_, M_, S_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, (l - 0.0894841775 * a - 1.291485548 * b) ** 3
    return [4.0767416621 * L_ - 3.3077115913 * M_ + 0.2309699292 * S_, -1.2684380046 * L_ + 2.6097574011 * M_ - 0.3413193965 * S_, -0.0041960863 * L_ - 0.7034186147 * M_ + 1.707614701 * S_]
def _in(rgb): return all(-0.0001 <= v <= 1.0001 for v in rgb)
def py_from_oklch(l, cc, h, a):   # specs/shapes.ts, from_oklch; asserts that no byte is near a rounding edge, so the page's float math gives the same
    rgb, clipped = _linear(l, cc, h), False
    if not _in(rgb):
        clipped, lo, hi = True, 0.0, cc
        for _ in range(24):
            mid = (lo + hi) / 2
            if _in(_linear(l, mid, h)): lo = mid
            else: hi = mid
        rgb = _linear(l, lo, h)
    out = "#"
    for v in rgb:
        x = min(1, max(0, _gam(min(1, max(0, v))))) * 255
        assert abs(x % 1 - 0.5) > 1e-6, (l, cc, h, x)
        out += "%02x" % _m.floor(x + 0.5)
    if a < 1: out += "%02x" % _m.floor(a * 255 + 0.5)
    return {"hex": out, "clipped": clipped}
def py_to_oklch(hx):
    n = int(hx[1:7], 16)
    r, g, b = (_lin(((n >> s) & 255) / 255) for s in (16, 8, 0))
    l_, m_, s_ = (_m.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), _m.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
                  _m.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b))
    L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_
    A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_
    B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_
    cc = _m.hypot(A, B)
    h = _m.degrees(_m.atan2(B, A))
    if h < 0: h += 360
    if cc < 0.0001: h = 0
    a = int(hx[7:9], 16) / 255 if len(hx) == 9 else 1
    for v, k in ((L, 5), (cc, 5), (h, 3), (a, 5)):
        assert abs((v * 10 ** k) % 1 - 0.5) > 1e-6, (hx, v)   # not near a rounding edge
    return {"l": _r(L, 5), "c": _r(cc, 5), "h": _r(h, 3), "a": _r(a, 5)}
def js(v): return json.dumps(int(v) if isinstance(v, float) and v.is_integer() else v)
def oklch_c(o): return "{" + ", ".join(f'"{k}": {js(o[k])}' for k in "lcha") + "}"
def to_ok(hx): return f'Shapes.to_oklch {{"hex": "{hx}"}}'
def from_ok(l, cc, h, a): return f'Shapes.from_oklch {{"color": {oklch_c({"l": l, "c": cc, "h": h, "a": a})}}}'
OK_COLORS = START_PALETTE + ["#ff0000", "#00ff00", "#0000ff", "#11223380", "#ff880000", "#0bd7f9"]
ok_lines = []
for hx in OK_COLORS:
    o = py_to_oklch(hx)
    back = py_from_oklch(o["l"], o["c"], o["h"], o["a"])
    assert back == {"hex": hx, "clipped": False}, (hx, o, back)
    ok_lines.append(f"{to_ok(hx)}\n> {oklch_c(o)}\n{from_ok(o['l'], o['c'], o['h'], o['a'])}\n> {c(back)}")
CLIP = py_from_oklch(0.7, 0.37, 150, 1)
assert CLIP["clipped"]
HALF = py_from_oklch(0.62, 0.17, 255, 0.5)
script("shapes_oklch", f"""
# Shapes.from_oklch, to_oklch (+5): the brainstorm's "4 sliders for hue, luminosity, chroma, and alpha" (v1's color.js).
# to_oklch gives l, c, a to 5 decimals and h to 3; from_oklch of that is the same color again (the starting palette, the primaries, alpha)

{chr(10).join(ok_lines)}

# the ends: black, white; a gray has hue 0
{from_ok(0, 0, 0, 1)}
> {{"hex": "#000000", "clipped": false}}
{from_ok(1, 0, 0, 1)}
> {{"hex": "#ffffff", "clipped": false}}
{from_ok(1, 0, 200, 1)}
> {{"hex": "#ffffff", "clipped": false}}
# alpha: a byte only below 1 (Math.round(a x 255)); 0 is "00"
{from_ok(0.62, 0.17, 255, 0.5)}
> {c(HALF)}
{from_ok(0.62, 0.17, 255, 0)}
> {{"hex": "{HALF["hex"][:7]}00", "clipped": false}}
{from_ok(0.62, 0.17, 255, 1)}
> {{"hex": "{HALF["hex"][:7]}", "clipped": false}}
# more chroma than sRGB has at that hue and luminosity: lowered until it fits, and said so
{from_ok(0.7, 0.37, 150, 1)}
> {c(CLIP)}

# refused: luminosity out of 0..1, chroma below 0, alpha out of 0..1, what is no number; what is no Hex
Shapes.from_oklch {{"color": {{"l": 1.2, "c": 0, "h": 0, "a": 1}}}}
! *
Shapes.from_oklch {{"color": {{"l": 0.5, "c": -0.1, "h": 0, "a": 1}}}}
! *
Shapes.from_oklch {{"color": {{"l": 0.5, "c": 0.1, "h": 0, "a": 2}}}}
! *
Shapes.from_oklch {{"color": {{"l": 0.5, "c": 0.1, "h": "red", "a": 1}}}}
! *
Shapes.from_oklch {{"color": {{"l": 0.5, "c": 0.1, "h": 10}}}}
! *
{to_ok("#FF0000")}
! *
{to_ok("#f00")}
! *
""")

# ---------------------------------------------------------------- Doc.move_label, rename_snapshot
LBL3 = whole(dict(LL, label="calls"), 1, 2)
def lb_state(els): return {"page": PAGE, "palette": ["#000000", "#ffffff"], "snapshots": {"order": [0], "names": {"0": "snapshot_0"}, "current": 0, "counter": 1, "files": {}},
                           "elements": {"by_snapshot": {"0": els}, "next_id": 5}}
LBL4 = whole(line(4, (100, 400), (200, 400), (300, 400), (400, 400)))
def dlab(id, x, y): return f'Doc.move_label {{"id": {id}, "off": {c(P(x, y))}}}'
BLANK_NAME = "  \n\t"
def dren(id, name): return f'Doc.rename_snapshot {{"id": {id}, "name": {c(name)}}}'
script("doc_label_rename", f"""
# Doc.move_label and rename_snapshot (+5, weston's brainstorm; both were +1's): "can reposition the label anywhere without moving the line";
# snapshots "are named snapshot_<index> by default but can rename"

Doc.set_state {{"state": {c(lb_state([LA, LB, LBL3, LBL4]))}}}
# the label's middle is put <off> from its anchor; nothing else of the line changes: it does not move and stays on its boxes
{dlab(3, 10, -40)}
Doc.elements
> [{c(LA)}, {c(LB)}, {c(dict(LBL3, label_off=P(10, -40)))}, {c(LBL4)}]
{dlab(3, -250.5, 80)}
Doc.elements
> [*, *, {c(dict(LBL3, label_off=P(-250.5, 80)))}, *]
# a line that shows no label takes it all the same
{dlab(4, 0, 30)}
Doc.elements
> [*, *, *, {c(dict(LBL4, label_off=P(0, 30)))}]
# the label keeps its offset as its box moves the line
Doc.move {{"ids": [1], "dx": 0, "dy": 50}}
Doc.elements
> [*, *, {{"id": 3, "p0": {c(P(300, 200))}, "label_off": {c(P(-250.5, 80))}}}, *]

# refused, and nothing changes: a box; no such element; an offset that is no point; a line that only another snapshot has
{dlab(1, 0, 0)}
! *
{dlab(9, 0, 0)}
! *
Doc.move_label {{"id": 3, "off": {{"x": "a", "y": 0}}}}
! *
Doc.move_label {{"id": 3, "off": null}}
! *
Doc.new_snapshot
Doc.remove {{"ids": [4]}}
Doc.select_snapshot {{"id": 0}}
Doc.remove {{"ids": [4]}}
Doc.select_snapshot {{"id": 1}}
{dlab(4, 0, 0)}
! *
Doc.select_snapshot {{"id": 0}}
Doc.elements
> [*, *, {{"id": 3, "label_off": {c(P(-250.5, 80))}}}]

# rename: any snapshot, not only the one shown; the one shown stays shown, the elements stay
{dren(0, "auth flow")}
Doc.snapshots
> [{{"id": 0, "name": "auth flow"}}, {{"id": 1, "name": "snapshot_1"}}]
{dren(1, "after login")}
Doc.current_snapshot
> 0
Doc.snapshots
> [{{"id": 0, "name": "auth flow"}}, {{"id": 1, "name": "after login"}}]
# the name as given (Gui trims it); two snapshots may share a name
{dren(1, " auth flow ")}
{dren(0, " auth flow ")}
Doc.snapshots
> [{{"id": 0, "name": " auth flow "}}, {{"id": 1, "name": " auth flow "}}]
# a new snapshot is named by the counter, whatever the others are called
Doc.new_snapshot
Doc.snapshots
> [*, *, {{"id": 2, "name": "snapshot_2"}}]
# it is part of the document
Doc.get_state
> {{"snapshots": {{"names": {{"0": " auth flow ", "1": " auth flow ", "2": "snapshot_2"}}, "current": 2}}}}

# refused, and nothing changes: no such snapshot; an empty name; only whitespace; no name
{dren(7, "x")}
! *
{dren(0, "")}
! *
{dren(0, BLANK_NAME)}
! *
Doc.rename_snapshot {{"id": 0, "name": null}}
! *
Doc.snapshots
> [{{"id": 0, "name": " auth flow "}}, *, *]
""")

# ---------------------------------------------------------------- Diagram.move_label, rename_snapshot: one step each
GL3 = D12
script("diagram_label_rename", f"""
# Diagram.move_label ("move label") and rename_snapshot ("rename snapshot"), +5: one undo step each; the same again is no step. Run from backend/.

Diagram.move_label {{"id": 3, "off": {c(P(0, -50))}}}
! *no diagram yet*
Diagram.rename_snapshot {{"id": 0, "name": "x"}}
! *no diagram yet*

Diagram.new_diagram
{GADD}
Diagram.add_line {{"p0": {c(P(300, 150))}, "p3": {c(P(600, 150))}, "color": "#000000"}}
Diagram.select {{"ids": [1], "mode": "set"}}
Diagram.mark_saved {{"path": "/tmp/diagrammer-test-dir/labels.json"}}

# the label is moved; the line is not; the selection stays; the diagram is dirty
Diagram.move_label {{"id": 3, "off": {c(P(0, -50))}}}
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(dict(GL3, label_off=P(0, -50)))}]
Diagram.undo_label
> "move label"
Diagram.selected
> [1]
Diagram.is_dirty
> true
Diagram.undo
Diagram.elements
> [*, *, {c(GL3)}]
Diagram.is_dirty
> false
Diagram.redo
# put where it is: no step, and not dirtier
Diagram.mark_saved {{"path": "/tmp/diagrammer-test-dir/labels.json"}}
Diagram.move_label {{"id": 3, "off": {c(P(0, -50))}}}
Diagram.is_dirty
> false
Diagram.undo
Diagram.undo_label
> "select"
Diagram.redo

# rename: the snapshot shown and the selection stay; dirty; one undo
Diagram.rename_snapshot {{"id": 0, "name": "overview"}}
Diagram.snapshots
> [{{"id": 0, "name": "overview"}}]
Diagram.undo_label
> "rename snapshot"
Diagram.selected
> [1]
Diagram.is_dirty
> true
# another snapshot shown: the first can still be renamed, and the one shown stays
Diagram.new_snapshot
Diagram.rename_snapshot {{"id": 0, "name": "first"}}
Diagram.current_snapshot
> 1
Diagram.snapshots
> [{{"id": 0, "name": "first"}}, {{"id": 1, "name": "snapshot_1"}}]
Diagram.undo
Diagram.snapshots
> [{{"id": 0, "name": "overview"}}, {{"id": 1, "name": "snapshot_1"}}]
Diagram.undo_label
> "new snapshot"
Diagram.redo
# the name it has: no step
Diagram.rename_snapshot {{"id": 0, "name": "first"}}
Diagram.undo_label
> "rename snapshot"
Diagram.undo
Diagram.undo_label
> "new snapshot"
Diagram.redo

# refused, and nothing recorded: a box's label; no such snapshot; a blank name
Diagram.move_label {{"id": 1, "off": {c(P(0, 0))}}}
! *
Diagram.rename_snapshot {{"id": 9, "name": "x"}}
! *
Diagram.rename_snapshot {{"id": 0, "name": " "}}
! *
Diagram.undo_label
> "rename snapshot"
""")

# ---------------------------------------------------------------- Gui: the edit pane (set_prop), the kickback toggle
GLINE3 = D12
script("gui_edit_pane", f"""
# Gui.set_prop and toggle_kickback (+5): the edit pane on the right sets a property of what is selected, one undo step;
# k turns the kickback arrow of the selected lines on or off. Run from backend/.

{START}
{GB1}
{GLB}
Gui.take_tool {{"tool": "line"}}
{GSLINE}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {c(GLINE3)}}}, "selected": [3]}}, "tools": {{"tool": "move"}}}}

# one line selected: each control committed is one step named after its property
Gui.set_prop {{"prop": "kickback", "value": true}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"kickback": true}}}}, "selected": [3]}}, "history": {{"undo_label": "set kickback"}}, "file": {{"dirty": true}}}}
Gui.get_pending_diff
> [{op("/history/undo_label", "set kickback")}, {{"op": "replace", "path": "/snapshots/by_id/0/svg", "value": *}}, {op("/canvas/elements/3/kickback", True)}]
# the same value again: nothing changes, nothing to patch
Gui.set_prop {{"prop": "kickback", "value": true}}
Gui.get_pending_diff
> []
# a label as set_label takes it: line breaks are spaces, no space at either end
Gui.set_prop {{"prop": "label", "value": "  reads\\nfrom  "}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"label": "reads from"}}}}}}, "history": {{"undo_label": "set label"}}}}
# a file as set_file takes it; blank is no file
Gui.set_prop {{"prop": "file", "value": " src/api.ts "}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"file": "src/api.ts"}}}}}}, "history": {{"undo_label": "set file"}}}}
Gui.set_prop {{"prop": "file", "value": "   "}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"file": null}}}}}}}}
# a number is kept within its range
Gui.set_prop {{"prop": "width", "value": 30}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"width": 24}}}}}}, "history": {{"undo_label": "set width"}}}}
# a color: the line's, and the color in hand
Gui.set_prop {{"prop": "color", "value": "#d93a2b"}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"color": "#d93a2b"}}}}}}, "palette": {{"current": "#d93a2b"}}, "history": {{"undo_label": "set color"}}}}
# what cannot be one: a notif, nothing else
Gui.set_prop {{"prop": "color", "value": "red"}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"color": "#d93a2b"}}}}}}, "palette": {{"current": "#d93a2b"}}, "history": {{"undo_label": "set color"}}, "notif": {{"text": "cannot set color to \\"red\\"", "kind": "danger"}}}}
Gui.set_prop {{"prop": "width", "value": "wide"}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"width": 24}}}}}}, "notif": {{"text": "cannot set width to \\"wide\\"", "kind": "danger"}}}}
Gui.set_prop {{"prop": "label", "value": 5}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"label": "reads from"}}}}}}, "notif": {{"text": "cannot set label to 5", "kind": "danger"}}}}
# one undo takes back one control
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"color": "#000000", "width": 24}}}}}}, "history": {{"undo_label": "set width", "redo_label": "set color"}}, "palette": {{"current": "#d93a2b"}}}}
Gui.redo

# everything selected (two boxes and the line): what they all have is set on all, one step; one undo takes all of it back
Gui.select_all
Gui.set_prop {{"prop": "dashed", "value": true}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"1": {{"dashed": true}}, "2": {{"dashed": true}}, "3": {{"dashed": true}}}}, "selected": [1, 2, 3]}}, "history": {{"undo_label": "set dashed"}}}}
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"1": {{"dashed": false}}, "2": {{"dashed": false}}, "3": {{"dashed": false}}}}, "selected": [1, 2, 3]}}}}
Gui.redo
# a property only some of them have is set on those (the pane does not offer it, but it is no bug)
Gui.set_prop {{"prop": "fill", "value": "solid"}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"1": {{"fill": "solid"}}, "2": {{"fill": "solid"}}}}}}, "history": {{"undo_label": "set fill"}}}}

# bugs of the page: a property none of them has; no such property; nothing selected
Gui.set_prop {{"prop": "size", "value": 50}}
! *
Gui.set_prop {{"prop": "shape", "value": 1}}
! *
Gui.select {{"ids": [], "mode": "set"}}
Gui.set_prop {{"prop": "color", "value": "#000000"}}
! *
Gui.get_full_vsj
> {{"history": {{"undo_label": "select"}}}}

# k: the selected lines get kickback, or lose it when every one has it
Gui.select {{"ids": [3], "mode": "set"}}
Gui.toggle_kickback
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"kickback": false}}}}}}, "history": {{"undo_label": "set kickback"}}}}
Gui.toggle_kickback
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"kickback": true}}}}}}, "history": {{"undo_label": "set kickback"}}}}
Gui.take_tool {{"tool": "line"}}
Gui.add_line {{"p0": {{"x": 300, "y": 400}}, "p3": {{"x": 600, "y": 400}}}}
Gui.select {{"ids": [3, 4], "mode": "set"}}
# one has it, one not: both get it, one step
Gui.toggle_kickback
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"kickback": true}}, "4": {{"kickback": true}}}}}}, "history": {{"undo_label": "set kickback"}}}}
Gui.toggle_kickback
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"kickback": false}}, "4": {{"kickback": false}}}}}}}}
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"kickback": true}}, "4": {{"kickback": true}}}}}}}}
# with boxes selected too: only the lines
Gui.select_all
Gui.toggle_kickback
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"1": {{"type": "box"}}, "3": {{"kickback": false}}, "4": {{"kickback": false}}}}, "selected": [1, 2, 3, 4]}}}}
# no line selected: nothing changes
Gui.select {{"ids": [1], "mode": "set"}}
Gui.toggle_kickback
Gui.get_pending_diff
> []
Gui.select {{"ids": [], "mode": "set"}}
Gui.toggle_kickback
Gui.get_pending_diff
> []
""")

# ---------------------------------------------------------------- Gui: a label moved, a snapshot renamed
script("gui_label_rename", f"""
# Gui.move_label (the end of a drag of a line's label) and rename_snapshot (+5): one undo step each. Run from backend/.

{START}
{GB1}
{GLB}
Gui.take_tool {{"tool": "line"}}
{GSLINE}
Gui.set_label {{"id": 3, "text": "calls"}}

# the label moves, the line does not
Gui.move_label {{"id": 3, "x": 0, "y": -60}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {c(dict(GLINE3, label="calls", label_off=P(0, -60)))}}}, "selected": [3]}}, "history": {{"undo_label": "move label"}}}}
Gui.move_label {{"id": 3, "x": 20.5, "y": -60}}
Gui.get_pending_diff
> [{{"op": "replace", "path": "/snapshots/by_id/0/svg", "value": *}}, {op("/canvas/elements/3/label_off/x", 20.5)}]
# where it is already: nothing
Gui.move_label {{"id": 3, "x": 20.5, "y": -60}}
Gui.get_pending_diff
> []
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"label_off": {c(P(0, -60))}}}}}}}, "history": {{"undo_label": "move label", "redo_label": "move label"}}}}
Gui.redo
# its box moved: the line follows, the label keeps its offset
Gui.select {{"ids": [1], "mode": "set"}}
Gui.move_selection {{"dx": 0, "dy": 60}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"3": {{"p0": {c(P(300, 210))}, "label_off": {c(P(20.5, -60))}}}}}}}}}
# bugs of the page: a box has no label; no such element
Gui.move_label {{"id": 1, "x": 0, "y": 0}}
! *
Gui.move_label {{"id": 9, "x": 0, "y": 0}}
! *

# rename: line breaks are spaces, no space at either end; one step; the export's name has it
Gui.rename_snapshot {{"id": 0, "name": "  auth flow/v2 \\n"}}
Gui.get_pending_diff
> [{op("/history/undo_label", "rename snapshot")}, {op("/snapshots/by_id/0/name", "auth flow/v2")}]
Gui.export_path {{"format": "png"}}
> "/tmp/diagrammer-test-dir/exports/untitled.auth flow_v2.png"
Gui.rename_snapshot {{"id": 0, "name": "auth flow/v2"}}
Gui.get_pending_diff
> []
# blank: a notif, nothing else
Gui.rename_snapshot {{"id": 0, "name": " \\n "}}
Gui.get_full_vsj
> {{"snapshots": {{"by_id": {{"0": {{"name": "auth flow/v2"}}}}}}, "history": {{"undo_label": "rename snapshot"}}, "notif": {{"text": "a snapshot needs a name", "kind": "danger"}}}}
# a snapshot that is not shown: renamed, and the one shown stays
Gui.new_snapshot
Gui.rename_snapshot {{"id": 0, "name": "first"}}
Gui.get_full_vsj
> {{"snapshots": {{"order": [0, 1], "current": 1, "by_id": {{"0": {{"name": "first"}}, "1": {{"name": "snapshot_1"}}}}}}, "file": {{"dirty": true}}}}
Gui.undo
Gui.get_full_vsj
> {{"snapshots": {{"current": 1, "by_id": {{"0": {{"name": "auth flow/v2"}}}}}}, "history": {{"undo_label": "new snapshot", "redo_label": "rename snapshot"}}}}
# a bug of the page: no such snapshot
Gui.rename_snapshot {{"id": 9, "name": "x"}}
! *
""")

# ---------------------------------------------------------------- +5, a snapshot deleted (09-Dec weston: "make sure we can delete a snapshot"; +1's, v1's)
script("doc_delete_snapshot", f"""
# Doc.delete_snapshot and can_delete_snapshot (+5; were +1's): the row loses one; the last is never deleted

# a new diagram has one snapshot: it cannot be deleted
Doc.reset
Doc.can_delete_snapshot
> false
Doc.delete_snapshot {{"id": 0}}
! *
Doc.snapshots
> [{{"id": 0, "name": "snapshot_0"}}]

Doc.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#000000"}}
Doc.new_snapshot
Doc.new_snapshot
Doc.rename_snapshot {{"id": 1, "name": "middle"}}
Doc.can_delete_snapshot
> true
# the current one, in the middle: the one after it takes its place and is current
Doc.select_snapshot {{"id": 1}}
Doc.delete_snapshot {{"id": 1}}
Doc.snapshots
> [{{"id": 0, "name": "snapshot_0"}}, {{"id": 2, "name": "snapshot_2"}}]
Doc.current_snapshot
> 2
# its elements are gone with it
Doc.has_snapshot {{"id": 1}}
> false
Doc.elements_of {{"snapshot": 1}}
! *
# the current one, the last: the one before it is current
Doc.new_snapshot
Doc.current_snapshot
> 3
Doc.delete_snapshot {{"id": 3}}
Doc.current_snapshot
> 2
# another than the current one: current stays
Doc.delete_snapshot {{"id": 0}}
Doc.current_snapshot
> 2
Doc.snapshots
> [{{"id": 2, "name": "snapshot_2"}}]
Doc.can_delete_snapshot
> false
# the ids are never used again: the counters stay
Doc.get_state
> {{"snapshots": {{"order": [2], "current": 2, "counter": 4}}, "elements": {{"next_id": 2}}}}
Doc.new_snapshot
Doc.snapshots
> [*, {{"id": 4, "name": "snapshot_4"}}]

# refused, and nothing changes: no such snapshot; one already deleted; no id; the last one
Doc.delete_snapshot {{"id": 9}}
! *
Doc.delete_snapshot {{"id": 0}}
! *
Doc.delete_snapshot {{"id": null}}
! *
Doc.delete_snapshot {{"id": 4}}
Doc.delete_snapshot {{"id": 2}}
! *
Doc.snapshots
> [{{"id": 2, "name": "snapshot_2"}}]
""")

script("diagram_delete_snapshot", f"""
# Diagram.delete_snapshot ("delete snapshot", +5): one undo step; dirty; the neighbour is shown. Run from backend/.

Diagram.delete_snapshot {{"id": 0}}
! *no diagram yet*

Diagram.new_diagram
Diagram.can_delete_snapshot
> false
# the last snapshot: refused, nothing recorded
Diagram.delete_snapshot {{"id": 0}}
! *
Diagram.can_undo
> false

Diagram.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#000000"}}
Diagram.new_snapshot
Diagram.select {{"ids": [1], "mode": "set"}}
Diagram.mark_saved {{"path": "/tmp/diagrammer-test-dir/del.json"}}
Diagram.can_delete_snapshot
> true

# another than the one shown: the one shown and the selection stay; one step; dirty
Diagram.delete_snapshot {{"id": 0}}
Diagram.snapshots
> [{{"id": 1, "name": "snapshot_1"}}]
Diagram.current_snapshot
> 1
Diagram.selected
> [1]
Diagram.undo_label
> "delete snapshot"
Diagram.is_dirty
> true
# one undo: it is back, in its place, with its name; clean again
Diagram.undo
Diagram.snapshots
> [{{"id": 0, "name": "snapshot_0"}}, {{"id": 1, "name": "snapshot_1"}}]
Diagram.current_snapshot
> 1
Diagram.is_dirty
> false
Diagram.redo_label
> "delete snapshot"

# the one shown, the last of the row: the one before it is shown, nothing selected
Diagram.delete_snapshot {{"id": 1}}
Diagram.snapshots
> [{{"id": 0, "name": "snapshot_0"}}]
Diagram.current_snapshot
> 0
Diagram.selected
> []
Diagram.can_delete_snapshot
> false
Diagram.undo
Diagram.current_snapshot
> 1
Diagram.selected
> [1]
Diagram.redo

# refused, and nothing recorded: the last one; no such snapshot
Diagram.delete_snapshot {{"id": 0}}
! *
Diagram.delete_snapshot {{"id": 9}}
! *
Diagram.undo_label
> "delete snapshot"
""")

script("gui_delete_snapshot", f"""
# Gui.delete_snapshot (+5; 09-Dec weston: "make sure we can delete a snapshot"): one undo step, dirty; the neighbour is shown;
# the last one stays, with a notif. The page: the × on the thumbnail shown, or S-<delete>. Run from backend/.

{START}
{GB1}
# the only snapshot: not deleted, a notif
Gui.delete_snapshot {{"id": 0}}
Gui.get_full_vsj
> {{"snapshots": {{"order": [0], "current": 0}}, "history": {{"undo_label": "add box"}}, "notif": {{"text": "the last snapshot cannot be deleted", "kind": "danger"}}}}

Gui.new_snapshot
Gui.select_all
Gui.move_selection {{"dx": 0, "dy": 300}}
Gui.new_snapshot
Gui.rename_snapshot {{"id": 2, "name": "last"}}
Gui.select_snapshot {{"id": 1}}
Gui.select_all
Gui.saved {{"path": "/tmp/diagrammer-test-dir/x.json", "error": null}}

# the one shown, in the middle: the one after it is shown, nothing selected; one step; dirty
Gui.delete_snapshot {{"id": 1}}
Gui.get_full_vsj
> {{"snapshots": {{"order": [0, 2], "current": 2, "by_id": {{"2": {{"name": "last"}}}}}}, "canvas": {{"selected": []}}, "history": {{"undo_label": "delete snapshot"}}, "file": {{"dirty": true}}}}
Gui.get_pending_diff
> [..., {{"op": "remove", "path": "/snapshots/by_id/1"}}, ...]
# one undo: back in its place and shown, with its selection; clean again
Gui.undo
Gui.get_full_vsj
> {{"snapshots": {{"order": [0, 1, 2], "current": 1}}, "canvas": {{"elements": {{"1": {{"y": 400}}}}, "selected": [1]}}, "history": {{"redo_label": "delete snapshot"}}, "file": {{"dirty": false}}}}
Gui.redo

# the one shown, the last of the row: the one before it is shown
Gui.delete_snapshot {{"id": 2}}
Gui.get_full_vsj
> {{"snapshots": {{"order": [0], "current": 0}}, "canvas": {{"elements": {{"1": {{"y": 100}}}}}}}}

# another than the one shown: the one shown and the selection stay
Gui.new_snapshot
Gui.select_all
Gui.delete_snapshot {{"id": 0}}
Gui.get_full_vsj
> {{"snapshots": {{"order": [3], "current": 3}}, "canvas": {{"selected": [1]}}, "history": {{"undo_label": "delete snapshot"}}}}
# the last one again: a notif, nothing else
Gui.delete_snapshot {{"id": 3}}
Gui.get_full_vsj
> {{"snapshots": {{"order": [3]}}, "history": {{"undo_label": "delete snapshot"}}, "notif": {{"text": "the last snapshot cannot be deleted", "kind": "danger"}}}}

# a bug of the page: no such snapshot
Gui.delete_snapshot {{"id": 9}}
! *
""")

script("llm_delete_snapshot", f"""
# Llm (+5): delete_snapshot and can_delete_snapshot, passed up from Diagram as new_snapshot and select_snapshot are. Run from backend/.

Llm.new_diagram
Llm.can_delete_snapshot
> false
Llm.delete_snapshot {{"id": 0}}
! *
Llm.new_snapshot
Llm.new_snapshot
Llm.can_delete_snapshot
> true
# the one shown, the last: the one before it is shown
Llm.delete_snapshot {{"id": 2}}
Llm.describe
> ["snapshots: 0 \\"snapshot_0\\", 1 \\"snapshot_1\\" (current)", *]
# another one: the one shown stays
Llm.delete_snapshot {{"id": 0}}
Llm.describe
> ["snapshots: 1 \\"snapshot_1\\" (current)", *]
Llm.status
> {{"dirty": true, "snapshot": 1}}
Llm.delete_snapshot {{"id": 1}}
! *
""")

script("vsj_plus5", f"""
# Vsj, +5: the four events of the brainstorm are allowed (the edit pane's set_prop, toggle_kickback, move_label on the canvas; rename_snapshot on the strip),
# and delete_snapshot on the strip (09-Dec weston: "make sure we can delete a snapshot"). +6: the strip's list has set_snapshot_file and open_snapshot_file after them (vsj_plus6)

Vsj.is_event_allowed {{"event_name": "set_prop"}}
> true
Vsj.is_event_allowed {{"event_name": "toggle_kickback"}}
> true
Vsj.is_event_allowed {{"event_name": "move_label"}}
> true
Vsj.is_event_allowed {{"event_name": "rename_snapshot"}}
> true
Vsj.is_event_allowed {{"event_name": "delete_snapshot"}}
> true
# what else was +1's is not
Vsj.is_event_allowed {{"event_name": "step_width"}}
> false
Vsj.is_event_allowed {{"event_name": "paste"}}
> false
Vsj.get_full_vsj
> {{"snapshots": {{"_events": ["new_snapshot", "select_snapshot", "rename_snapshot", "delete_snapshot", "set_snapshot_file", "open_snapshot_file"]}},
> "canvas": {{"_events": ["select", "select_touching", "select_all", "add_box", "add_text", "add_line", "add_brush", "move_selection", "resize_box", "set_line_point", "set_text", "delete_selection", "swing_line", "straighten_line", "set_label", "set_file", "open_pointed_file", "set_prop", "toggle_kickback", "move_label", "duplicate_selection", "scale_selection"]}}}}
""")


# ================================================================ +6: a snapshot points at a file (weston, 09-Dec: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)")
SFB = box(1, 100, 100, 200, 100)
SF_STATE = {"page": PAGE, "palette": ["#000000", "#ffffff"],
            "snapshots": {"order": [0, 1, 2], "names": {"0": "overview", "1": "the detail", "2": "notes"}, "current": 0, "counter": 3,
                          "files": {"0": "docs/overview.md", "2": "~/notes/to do.md"}},
            "elements": {"by_snapshot": {"0": [SFB], "1": [SFB], "2": []}, "next_id": 2}}
SF_TEXT = text_of(file_of(SF_STATE))
write(FX + "/snapshot_files.json", SF_TEXT)
# changed by hand: what is no path is read as no file (a number, a blank string, null, a list); the one good path is kept. Still a diagram
SF_ODD = file_of(dict(SF_STATE, snapshots=dict(SF_STATE["snapshots"], order=[0, 1, 2, 3], names=dict(SF_STATE["snapshots"]["names"], **{"3": "more"}), counter=4, files={"1": "src/detail.ts"}),
                      elements={"by_snapshot": {"0": [SFB], "1": [SFB], "2": [], "3": []}, "next_id": 2}))
SF_ODD = json.loads(json.dumps(SF_ODD))
def with_file(snap, value): return {"id": snap["id"], "name": snap["name"], "file": value, "elements": snap["elements"]}
SF_ODD["snapshots"][0] = with_file(SF_ODD["snapshots"][0], 7)
SF_ODD["snapshots"][2] = with_file(SF_ODD["snapshots"][2], " \t")
SF_ODD["snapshots"][3] = with_file(SF_ODD["snapshots"][3], None)
write(FX + "/snapshot_files_odd.json", text_of(SF_ODD))
SF_ODD_STATE = {"page": PAGE, "palette": ["#000000", "#ffffff"],
                "snapshots": {"order": [0, 1, 2, 3], "names": {"0": "overview", "1": "the detail", "2": "notes", "3": "more"}, "current": 0, "counter": 4, "files": {"1": "src/detail.ts"}},
                "elements": {"by_snapshot": {"0": [SFB], "1": [SFB], "2": [], "3": []}, "next_id": 2}}
for n in ("snapshot_files.json", "snapshot_files_odd.json"): H[n] = sha(FX + "/" + n)
def snaps(*rows): return "> " + c([{"id": i, "name": n, "file": f} for i, n, f in rows])
def dsf(id, file): return "Doc.set_snapshot_file " + c({"id": id, "file": file})
def gsf(id, file): return "Diagram.set_snapshot_file " + c({"id": id, "file": file})
def usf(id, path): return "Gui.set_snapshot_file " + c({"id": id, "path": path})
SF_ROW = {"order": [4, 1], "names": {"1": "before", "4": "after"}, "current": 1, "counter": 5, "files": {"4": "docs/after.md"}}
def sf_row(files): return c(state_of(dict(SF_ROW, files=files), {"by_snapshot": {"1": [], "4": []}, "next_id": 1}))
NO_FILES = c(state_of({k: v for k, v in SF_ROW.items() if k != "files"}, {"by_snapshot": {"1": [], "4": []}, "next_id": 1}))

# ---------------------------------------------------------------- Doc.set_snapshot_file
script("doc_snapshot_file", f"""
# Doc.set_snapshot_file (+6): a snapshot points at a file, as a line does. The row holds it (files); snapshots() tells it, null for none.

# a new diagram: its snapshot points at no file
Doc.snapshots
{snaps((0, "snapshot_0", None))}
Doc.get_state
> {{"snapshots": {{"order": [0], "files": {{}}}}}}

# set: kept as given; it is part of the document
{dsf(0, "docs/overview.md")}
Doc.snapshots
{snaps((0, "snapshot_0", "docs/overview.md"))}
Doc.get_state
> {{"snapshots": {{"order": [0], "names": {{"0": "snapshot_0"}}, "current": 0, "counter": 1, "files": {{"0": "docs/overview.md"}}}}}}

# a new snapshot copies the elements of the current one, not its file: the file is a snapshot's own, as its name is
Doc.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#000000"}}
Doc.new_snapshot
Doc.snapshots
{snaps((0, "snapshot_0", "docs/overview.md"), (1, "snapshot_1", None))}
Doc.elements
> [{{"id": 1, "type": "box"}}]

# any snapshot, not only the current one, and the current one stays. The path as given (Gui takes the space off)
{dsf(0, " ~/notes/to do.md ")}
Doc.current_snapshot
> 1
Doc.snapshots
{snaps((0, "snapshot_0", " ~/notes/to do.md "), (1, "snapshot_1", None))}
# two snapshots may point at one file
{dsf(0, "/abs/api.ts")}
{dsf(1, "/abs/api.ts")}
Doc.snapshots
{snaps((0, "snapshot_0", "/abs/api.ts"), (1, "snapshot_1", "/abs/api.ts"))}
# null: it points at none; and again, of one that points at none already
{dsf(1, None)}
{dsf(1, None)}
Doc.snapshots
{snaps((0, "snapshot_0", "/abs/api.ts"), (1, "snapshot_1", None))}
# nothing else of the snapshot changed: its name, its elements, its place
Doc.elements_of {{"snapshot": 0}}
> [{{"id": 1, "type": "box"}}]
# a rename keeps the file
Doc.rename_snapshot {{"id": 0, "name": "overview"}}
Doc.snapshots
{snaps((0, "overview", "/abs/api.ts"), (1, "snapshot_1", None))}

# refused, and nothing changes: no such snapshot; an empty path; only whitespace; what is no string
{dsf(7, "a.md")}
! *
{dsf(0, "")}
! *
{dsf(0, " \t\n")}
! *
{dsf(0, 5)}
! *
{dsf(0, ["a.md"])}
! *
Doc.snapshots
{snaps((0, "overview", "/abs/api.ts"), (1, "snapshot_1", None))}

# a deleted snapshot's file goes with it; the one that is left keeps its own
{dsf(1, "b.md")}
Doc.delete_snapshot {{"id": 0}}
Doc.snapshots
{snaps((1, "snapshot_1", "b.md"))}
# a new diagram: no snapshot points at a file
Doc.reset
Doc.snapshots
{snaps((0, "snapshot_0", None))}
""")

script("doc_set_state_files", f"""
# Doc.set_state, +6: the row's files, checked. files has the file of each snapshot that points at one, by its id.

# a good row is taken as it is: one snapshot points at a file, the other at none
Doc.set_state {{"state": {sf_row({"4": "docs/after.md"})}}}
Doc.snapshots
{snaps((4, "after", "docs/after.md"), (1, "before", None))}
Doc.get_state
> {{"snapshots": {c(SF_ROW)}}}
# no snapshot points at a file: {{}}
Doc.set_state {{"state": {sf_row({})}}}
Doc.snapshots
{snaps((4, "after", None), (1, "before", None))}
Doc.set_state {{"state": {sf_row({"1": "~/a.md", "4": "~/a.md"})}}}
Doc.snapshots
{snaps((4, "after", "~/a.md"), (1, "before", "~/a.md"))}

# refused: a row without files is not a whole row; files that is no object
Doc.set_state {{"state": {NO_FILES}}}
! *
Doc.set_state {{"state": {sf_row(None)}}}
! *
Doc.set_state {{"state": {sf_row("docs/after.md")}}}
! *
# refused: the file of a snapshot that is not in the row
Doc.set_state {{"state": {sf_row({"7": "a.md"})}}}
! *
# refused: a file that is blank, or no string
Doc.set_state {{"state": {sf_row({"1": ""})}}}
! *
Doc.set_state {{"state": {sf_row({"1": "  "})}}}
! *
Doc.set_state {{"state": {sf_row({"1": 5})}}}
! *
Doc.set_state {{"state": {sf_row({"1": None})}}}
! *
# nothing changed when it was refused
Doc.snapshots
{snaps((4, "after", "~/a.md"), (1, "before", "~/a.md"))}
""")

# ---------------------------------------------------------------- Format: the "file" key of a snapshot
script("format_snapshot_file", f"""
# Format, +6: a snapshot that points at a file has the key "file" after its name; one that points at none has no such key.
# So a diagram in which no snapshot points at a file is written byte for byte as before (format_encode, and every older fixture).

# written: the key is there for snapshots 0 and 2, and not for 1
Format.encode {{"state": {c(SF_STATE)}}}
> {json.dumps(SF_TEXT)}
# read back: the same document
Format.problem {{"file": {c(file_of(SF_STATE))}}}
> null
Format.decode {{"file": {c(file_of(SF_STATE))}}}
> {c(SF_STATE)}
# a file from before has no such key: its state has files all the same, and it is empty
Format.decode {{"file": {c(file_of(TWO_STATE))}}}
> {{"snapshots": {{"order": [0, 1], "files": {{}}}}}}

# a file changed by hand: what is no path (a number, a blank string, null) is read as no file, and it is still a diagram
Format.problem {{"file": {c(SF_ODD)}}}
> null
Format.decode {{"file": {c(SF_ODD)}}}
> {c(SF_ODD_STATE)}
""")

# ---------------------------------------------------------------- Diagram.set_snapshot_file: one step
script("diagram_snapshot_file", f"""
# Diagram.set_snapshot_file ("set snapshot file", +6): one undo step, dirty; the same again is no step; it is in the file. Run from backend/.

{gsf(0, "a.md")}
! *no diagram yet*

Diagram.new_diagram
Diagram.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#000000"}}
Diagram.mark_saved {{"path": "/tmp/diagrammer-test-dir/sf.json"}}
Diagram.snapshots
{snaps((0, "snapshot_0", None))}

# one step: the snapshot points at the file; the selection stays; the diagram is dirty
{gsf(0, "docs/overview.md")}
Diagram.snapshots
{snaps((0, "snapshot_0", "docs/overview.md"))}
Diagram.selected
> [1]
Diagram.undo_label
> "set snapshot file"
Diagram.is_dirty
> true
# where it points already: no step
{gsf(0, "docs/overview.md")}
Diagram.undo
Diagram.snapshots
{snaps((0, "snapshot_0", None))}
Diagram.undo_label
> "add box"
Diagram.redo_label
> "set snapshot file"
Diagram.is_dirty
> false
# at none already: null is no step, and nothing to redo is lost
{gsf(0, None)}
Diagram.redo_label
> "set snapshot file"
Diagram.redo
Diagram.snapshots
{snaps((0, "snapshot_0", "docs/overview.md"))}

# it is in the file: the key "file" after the snapshot's name
Diagram.file_text
> {json.dumps(text_of(file_of(dict(NEW_STATE, snapshots=dict(NEW_STATE["snapshots"], files={"0": "docs/overview.md"}), elements={"by_snapshot": {"0": [SFB]}, "next_id": 2}))))}

# a new snapshot points at none; a snapshot that is not shown is given a file, and the one shown and the selection stay
Diagram.new_snapshot
Diagram.select {{"ids": [1], "mode": "set"}}
Diagram.snapshots
{snaps((0, "snapshot_0", "docs/overview.md"), (1, "snapshot_1", None))}
{gsf(0, "~/notes/to do.md")}
Diagram.current_snapshot
> 1
Diagram.selected
> [1]
Diagram.snapshots
{snaps((0, "snapshot_0", "~/notes/to do.md"), (1, "snapshot_1", None))}

# a deleted snapshot comes back with its file; the delete is made again (what the delete left is a whole document: no file of a snapshot that is gone)
Diagram.delete_snapshot {{"id": 0}}
Diagram.snapshots
{snaps((1, "snapshot_1", None))}
Diagram.undo
Diagram.snapshots
{snaps((0, "snapshot_0", "~/notes/to do.md"), (1, "snapshot_1", None))}
Diagram.redo
Diagram.snapshots
{snaps((1, "snapshot_1", None))}
Diagram.undo

# null takes it away: one step
{gsf(0, None)}
Diagram.snapshots
{snaps((0, "snapshot_0", None), (1, "snapshot_1", None))}
Diagram.undo_label
> "set snapshot file"
Diagram.undo
Diagram.snapshots
{snaps((0, "snapshot_0", "~/notes/to do.md"), (1, "snapshot_1", None))}

# refused, and nothing recorded: no such snapshot; a blank path
{gsf(9, "a.md")}
! *
{gsf(0, "  ")}
! *
Diagram.undo_label
> "set snapshot file"
Diagram.redo_label
> "set snapshot file"

# --- a file whose snapshots point at files opens with them, and is written back byte for byte
Diagram.load_diagram {fx("snapshot_files.json")}
Diagram.snapshots
{snaps((0, "overview", "docs/overview.md"), (1, "the detail", None), (2, "notes", "~/notes/to do.md"))}
Diagram.is_dirty
> false
Diagram.can_undo
> false
Diagram.file_text
> {json.dumps(SF_TEXT)}
# a file changed by hand: what is no path is no file; written back, those keys are gone
Diagram.fixture_problem {fx("snapshot_files_odd.json")}
> null
Diagram.load_diagram {fx("snapshot_files_odd.json")}
Diagram.snapshots
{snaps((0, "overview", None), (1, "the detail", "src/detail.ts"), (2, "notes", None), (3, "more", None))}
Diagram.file_text
> {json.dumps(text_of(file_of(SF_ODD_STATE)))}
# files from before, of either version: no snapshot points at a file
Diagram.load_diagram {fx("two_snapshots.json")}
Diagram.snapshots
{snaps((0, "snapshot_0", None), (1, "after", None))}
Diagram.load_diagram {fx("v1_minimal.json")}
Diagram.snapshots
{snaps((0, "first", None), (1, "second", None))}
""")

# ---------------------------------------------------------------- Gui.set_snapshot_file, open_snapshot_file, snapshot_file
script("gui_snapshot_file", f"""
# Gui, +6: the file a snapshot points at. Run from backend/. Nothing here sends to external.ts: opening would start emacs,
# so what open_snapshot_file would send is read (snapshot_file); what it is answered with is pointed_file_opened (gui_pointers).

{START}
{GB1}
Gui.get_full_vsj
> {{"snapshots": {{"order": [0], "by_id": {{"0": {{"name": "snapshot_0", "file": null}}}}}}}}

# --- set_snapshot_file: one undo step. The path is kept as typed, without the space at either end. The thumbnail's picture is as it was
{usf(0, "  docs/overview.md ")}
Gui.get_pending_diff
> [{op("/history/undo_label", "set snapshot file")}, {op("/snapshots/by_id/0/file", "docs/overview.md")}]
# where it points already: no step, nothing to patch
{usf(0, "docs/overview.md")}
Gui.get_pending_diff
> []
Gui.get_full_vsj
> {{"file": {{"dirty": true}}, "snapshots": {{"by_id": {{"0": {{"name": "snapshot_0", "file": "docs/overview.md"}}}}}}, "canvas": {{"selected": [1]}}}}
# a blank path: it points at no file; again: nothing
{usf(0, "  ")}
Gui.get_pending_diff
> [{op("/snapshots/by_id/0/file", None)}]
{usf(0, "")}
Gui.get_pending_diff
> []
Gui.undo
Gui.get_full_vsj
> {{"snapshots": {{"by_id": {{"0": {{"file": "docs/overview.md"}}}}}}, "history": {{"undo_label": "set snapshot file", "redo_label": "set snapshot file"}}}}

# a snapshot that is not shown: it is given the file, and the one shown stays. The new snapshot points at none
Gui.new_snapshot
{usf(0, "~/notes/to do.md")}
Gui.get_full_vsj
> {{"snapshots": {{"order": [0, 1], "current": 1, "by_id": {{"0": {{"file": "~/notes/to do.md"}}, "1": {{"name": "snapshot_1", "file": null}}}}}}, "history": {{"undo_label": "set snapshot file"}}}}

# --- what open_snapshot_file sends: the file as it is stored, and the directory a path that is not absolute is taken from.
# A diagram never saved: the diagrams' directory
Gui.snapshot_file {{"id": 0}}
> {{"file": "~/notes/to do.md", "base": "/tmp/diagrammer-test-dir"}}
# a saved one: the directory of its file
Gui.saved {{"path": "/tmp/elsewhere/d/my diagram.json", "error": null}}
Gui.snapshot_file {{"id": 0}}
> {{"file": "~/notes/to do.md", "base": "/tmp/elsewhere/d"}}
Gui.saved {{"path": "here.json", "error": null}}
Gui.snapshot_file {{"id": 0}}
> {{"file": "~/notes/to do.md", "base": "."}}
# a snapshot that points at no file: null, and opening it only tells so: no step, nothing else changes
Gui.snapshot_file {{"id": 1}}
> null
Gui.open_snapshot_file {{"id": 1}}
Gui.get_full_vsj
> {{"notif": {{"text": "this snapshot points at no file", "kind": "info"}}, "history": {{"undo_label": "set snapshot file", "can_redo": false}}, "snapshots": {{"current": 1}}}}

# what is no snapshot is a bug of the page
{usf(9, "a.md")}
! *
Gui.open_snapshot_file {{"id": 9}}
! *
Gui.snapshot_file {{"id": 9}}
! *

# --- a file whose snapshots point at files opens with them; its directory is where their paths are taken from
Gui.load_diagram {fx("snapshot_files.json")}
Gui.get_full_vsj
> {{"snapshots": {{"order": [0, 1, 2], "current": 0, "by_id": {{"0": {{"name": "overview", "file": "docs/overview.md"}}, "1": {{"name": "the detail", "file": null}}, "2": {{"name": "notes", "file": "~/notes/to do.md"}}}}}}, "file": {{"dirty": false}}}}
Gui.snapshot_file {{"id": 0}}
> {{"file": "docs/overview.md", "base": "fixtures"}}
Gui.snapshot_file {{"id": 1}}
> null
# a deleted snapshot's thumbnail goes, file and all; undo brings both back
Gui.delete_snapshot {{"id": 0}}
Gui.get_full_vsj
> {{"snapshots": {{"order": [1, 2], "by_id": {{"1": {{"file": null}}, "2": {{"file": "~/notes/to do.md"}}}}}}}}
Gui.undo
Gui.get_full_vsj
> {{"snapshots": {{"order": [0, 1, 2], "by_id": {{"0": {{"name": "overview", "file": "docs/overview.md"}}}}}}}}
""")

# ---------------------------------------------------------------- Vsj: a thumbnail's file, the strip's two events
script("vsj_plus6", f"""
# Vsj, +6: a thumbnail carries the file its snapshot points at (null: none), and the strip allows set_snapshot_file and open_snapshot_file

Vsj.is_event_allowed {{"event_name": "set_snapshot_file"}}
> true
Vsj.is_event_allowed {{"event_name": "open_snapshot_file"}}
> true
# what the outside world answers with is no event of the page, and neither is a read
Vsj.is_event_allowed {{"event_name": "pointed_file_opened"}}
> false
Vsj.is_event_allowed {{"event_name": "snapshot_file"}}
> false

# show_snapshots: files has the file of each snapshot that points at one; an id it lacks gets null
Vsj.show_snapshots {{"order": [0, 1], "current": 1, "names": {{"0": "a", "1": "b"}}, "svgs": {{"0": "<g/>", "1": "<path/>"}}, "files": {{"1": "docs/b.md"}}}}
Vsj.get_diff
> [{{"op": "replace", "path": "/snapshots/order", "value": [0, 1]}}, {{"op": "replace", "path": "/snapshots/current", "value": 1}},
> {{"op": "add", "path": "/snapshots/by_id/0", "value": {{"name": "a", "svg": "<g/>", "file": null}}}}, {{"op": "add", "path": "/snapshots/by_id/1", "value": {{"name": "b", "svg": "<path/>", "file": "docs/b.md"}}}}]
Vsj.settle_diff
# only a file changed: a small patch
Vsj.show_snapshots {{"order": [0, 1], "current": 1, "names": {{"0": "a", "1": "b"}}, "svgs": {{"0": "<g/>", "1": "<path/>"}}, "files": {{"0": "~/a.md", "1": "docs/b.md"}}}}
Vsj.get_diff
> [{{"op": "replace", "path": "/snapshots/by_id/0/file", "value": "~/a.md"}}]
Vsj.settle_diff
# none points at a file any more
Vsj.show_snapshots {{"order": [0, 1], "current": 1, "names": {{"0": "a", "1": "b"}}, "svgs": {{"0": "<g/>", "1": "<path/>"}}, "files": {{}}}}
Vsj.get_diff
> [{{"op": "replace", "path": "/snapshots/by_id/0/file", "value": null}}, {{"op": "replace", "path": "/snapshots/by_id/1/file", "value": null}}]
Vsj.get_full_vsj
> {{"snapshots": {{"order": [0, 1], "current": 1, "by_id": {{"0": {{"name": "a", "svg": "<g/>", "file": null}}, "1": {{"name": "b", "svg": "<path/>", "file": null}}}},
> "_events": ["new_snapshot", "select_snapshot", "rename_snapshot", "delete_snapshot", "set_snapshot_file", "open_snapshot_file"]}}}}
""")

# ---------------------------------------------------------------- Llm: set_snapshot_file passed up, describe says it
script("llm_snapshot_file", f"""
# Llm (+6): set_snapshot_file, passed up from Diagram as delete_snapshot is; describe's first line says which snapshots point at a file. Run from backend/.

{L("set_snapshot_file", id=0, file="a.md")}
! *no diagram yet*
Llm.new_diagram
{L("describe")}
> ["snapshots: 0 \\"snapshot_0\\" (current)", *]
{L("set_snapshot_file", id=0, file="docs/overview.md")}
{L("describe")}
> ["snapshots: 0 \\"snapshot_0\\" file \\"docs/overview.md\\" (current)", *]
{L("status")}
> {{"dirty": true, "snapshot": 0}}
# a new snapshot points at none; a file is written as JSON writes a string
Llm.new_snapshot
{L("set_snapshot_file", id=1, file='my "notes".md')}
{L("describe")}
> ["snapshots: 0 \\"snapshot_0\\" file \\"docs/overview.md\\", 1 \\"snapshot_1\\" file \\"my \\\\\\"notes\\\\\\".md\\" (current)", *]
# null takes it away
{L("set_snapshot_file", id=0, file=None)}
{L("describe")}
> ["snapshots: 0 \\"snapshot_0\\", 1 \\"snapshot_1\\" file \\"my \\\\\\"notes\\\\\\".md\\" (current)", *]
# refused: no such snapshot; a blank path
{L("set_snapshot_file", id=9, file="a.md")}
! *
{L("set_snapshot_file", id=0, file=" ")}
! *
# a file whose snapshots point at files
Llm.load_diagram {lfx("snapshot_files.json", "/home/someone/diagrams/snapshot_files.json")}
{L("describe")}
> ["snapshots: 0 \\"overview\\" file \\"docs/overview.md\\" (current), 1 \\"the detail\\", 2 \\"notes\\" file \\"~/notes/to do.md\\"", *, *]
""")


# ================================================================ +7: elements duplicated (weston, 10-Dec: "also make shift-d duplicate like the prototype"; v1's S-d)
def dup(mod, ids, dx, dy): return f"{mod}.duplicate " + c({"ids": ids, "dx": dx, "dy": dy})
DUP_SETUP = lambda m: "\n".join([
    f'{m}.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#000000"}}',
    f'{m}.add_box {{"rect": {c(R(600, 100, 200, 100))}, "color": "#000000"}}',
    f'{m}.add_line {{"p0": {c(P(300, 150))}, "p3": {c(P(600, 150))}, "color": "#000000"}}'])
DUL = dict(D12, label="calls", file="src/api.ts")          # the line between the two boxes, with a label and a file
DUB2 = dict(LB, fill="tint", dashed=True)
DUT = text(4, 120, 300, "hello")
DUS = brush(5, [[800, 400], [820, 410], [840, 400]])
DU6 = box(6, 100, 400, 200, 100)
DU7 = dict(box(7, 650, 400, 200, 100), fill="tint", dashed=True)
DU8, DU9 = box(8, 100, 600, 200, 100), dict(box(9, 600, 600, 200, 100), fill="tint", dashed=True)
DU10 = dict(whole(line(10, (300, 650), (402, 650), (504, 650), (606, 650)), 8, 9), label="calls", file="src/api.ts")
DU11 = dict(whole(line(11, (300, 50), (402, 50), (504, 50), (606, 50))), label="calls", file="src/api.ts")
script("doc_duplicate", f"""
# Doc.duplicate (+7; v1's S-d): a copy of each element named, shifted, with a new id, on top. A copied line is on the copies of its boxes.

{DUP_SETUP("Doc")}
Doc.set_prop {{"ids": [3], "prop": "label", "value": "calls"}}
Doc.set_prop {{"ids": [3], "prop": "file", "value": "src/api.ts"}}
Doc.set_prop {{"ids": [2], "prop": "fill", "value": "tint"}}
Doc.set_prop {{"ids": [2], "prop": "dashed", "value": true}}
Doc.add_text {{"at": {c(P(120, 300))}, "text": "hello", "color": "#000000"}}
Doc.add_brush {{"points": [[800, 400], [820, 410], [840, 400]], "color": "#000000"}}
Doc.elements
> [{c(LA)}, {c(DUB2)}, {c(DUL)}, {c(DUT)}, {c(DUS)}]

# one box: its copy has the next id, is shifted, and goes after everything that is there; the originals are as they were
{dup("Doc", [1], 0, 300)}
Doc.last_added
> [6]
Doc.elements
> [{c(LA)}, {c(DUB2)}, {c(DUL)}, {c(DUT)}, {c(DUS)}, {c(DU6)}]
# a copy is its original in everything but its id and its place
{dup("Doc", [2], 50, 300)}
Doc.elements
> [*, *, *, *, *, *, {c(DU7)}]

# two boxes and the line between them: the copies in the order the originals were added, not the order named.
# The copied line is on the copies of its boxes, shifted as a whole, with its label and its file
{dup("Doc", [3, 2, 1], 0, 500)}
Doc.last_added
> [8, 9, 10]
Doc.elements
> [*, *, {c(DUL)}, *, *, *, *, {c(DU8)}, {c(DU9)}, {c(DU10)}]

# the line without its boxes: its ends are looked up where the copy lands. Far from every box: both free
{dup("Doc", [3], 0, -100)}
Doc.elements
> [..., {c(DU11)}]
# and in place: both ends are within reach of the boxes the original is on, and are on them
{dup("Doc", [3], 0, 0)}
Doc.last_added
> [12]
Doc.elements
> [..., {{"id": 12, "type": "line", "from_box": 1, "to_box": 2, "label": "calls", "file": "src/api.ts"}}]

# the lines are linked again: a free end that the copy of a box lands on is on that copy, where it is
Doc.add_line {{"p0": {c(P(1000, 300))}, "p3": {c(P(1300, 300))}, "color": "#000000"}}
Doc.elements
> [..., {{"id": 13, "from_box": null, "to_box": null}}]
{dup("Doc", [2], 400, 180)}
Doc.elements
> [..., {{"id": 13, "p0": {c(P(1000, 300))}, "p3": {c(P(1300, 300))}, "from_box": 14, "to_box": null}}, {c(dict(box(14, 1000, 280, 200, 100), fill="tint", dashed=True))}]

# a text and a brush stroke; an id named twice is copied once; coordinates are kept to one decimal
{dup("Doc", [5, 4], 10, 20)}
Doc.elements
> [..., {c(text(15, 130, 320, "hello"))}, {c(brush(16, [[810, 420], [830, 430], [850, 420]]))}]
{dup("Doc", [4, 4], 0.26, 0.04)}
Doc.last_added
> [17]
Doc.elements
> [..., {c(text(17, 120.3, 300, "hello"))}]

# refused, and nothing is added: no id; an element that is not there; a shift that is no number
{dup("Doc", [], 0, 0)}
! *
{dup("Doc", [1, 99], 0, 0)}
! *
{dup("Doc", [1], None, 0)}
! *
{dup("Doc", [1], 0, "far")}
! *
Doc.last_added
> [17]
# and no id was used up
{dup("Doc", [1], 0, 0)}
Doc.last_added
> [18]

# only the current snapshot gets the copy
Doc.new_snapshot
{dup("Doc", [4], 0, 40)}
Doc.last_added
> [19]
Doc.elements
> [..., {c(text(19, 120, 340, "hello"))}]
Doc.elements_of {{"snapshot": 0}}
> [..., {{"id": 18, "type": "box"}}]
""")

script("diagram_duplicate", f"""
# Diagram.duplicate ("duplicate <n> elements", +7): one undo step; the copies alone are selected. Run from backend/.

{dup("Diagram", [1], 0, 0)}
! *no diagram yet*

Diagram.new_diagram
{DUP_SETUP("Diagram")}
Diagram.mark_saved {{"path": "/tmp/diagrammer-test-dir/dup.json"}}
Diagram.selected
> [3]

# two boxes and their line: one step; the copies are selected; dirty
{dup("Diagram", [1, 2, 3], 0, 300)}
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(D12)}, {c(box(4, 100, 400, 200, 100))}, {c(box(5, 600, 400, 200, 100))}, {c(whole(line(6, (300, 450), (402, 450), (504, 450), (606, 450)), 4, 5))}]
Diagram.selected
> [4, 5, 6]
Diagram.undo_label
> "duplicate 3 elements"
Diagram.is_dirty
> true
# one undo takes every copy away and puts the selection back
Diagram.undo
Diagram.elements
> [{c(LA)}, {c(LB)}, {c(D12)}]
Diagram.selected
> [3]
Diagram.is_dirty
> false
Diagram.redo_label
> "duplicate 3 elements"
Diagram.redo
Diagram.selected
> [4, 5, 6]

# one element; an id named twice is one copy
{dup("Diagram", [4], 20, 20)}
Diagram.undo_label
> "duplicate 1 element"
Diagram.selected
> [7]
{dup("Diagram", [1, 1], 0, 0)}
Diagram.undo_label
> "duplicate 1 element"
Diagram.selected
> [8]

# refused, and nothing recorded
{dup("Diagram", [], 0, 0)}
! *
{dup("Diagram", [99], 0, 0)}
! *
Diagram.selected
> [8]
Diagram.elements
> [*, *, *, *, *, *, *, *]
""")

script("gui_duplicate", f"""
# Gui.duplicate_selection (+7; weston: "also make shift-d duplicate like the prototype"): the end of a grab of ghost copies (S-d).
# One undo step; the copies alone are selected; nothing selected: nothing. Run from backend/.

{START}
{GB1}
{GLB}
Gui.take_tool {{"tool": "line"}}
{GLINE}
Gui.get_full_vsj
> {{"canvas": {{"order": [1, 2, 3], "selected": [3]}}, "tools": {{"tool": "move"}}}}

# the line alone, taken 300 down: its copy is selected, its ends free; the tool stays
Gui.duplicate_selection {{"dx": 0, "dy": 300}}
Gui.get_full_vsj
> {{"canvas": {{"order": [1, 2, 3, 4], "elements": {{"3": {c(D12)}, "4": {c(whole(line(4, (300, 450), (402, 450), (504, 450), (606, 450))))}}}, "selected": [4]}},
> "history": {{"undo_label": "duplicate 1 element"}}, "tools": {{"tool": "move"}}, "file": {{"dirty": true}}}}

# the boxes and their line: the copied line is on the copied boxes
Gui.select {{"ids": [1, 2, 3], "mode": "set"}}
Gui.duplicate_selection {{"dx": 0, "dy": 500}}
Gui.get_full_vsj
> {{"canvas": {{"order": [1, 2, 3, 4, 5, 6, 7], "elements": {{"5": {c(box(5, 100, 600, 200, 100))}, "6": {c(box(6, 600, 600, 200, 100))}, "7": {{"from_box": 5, "to_box": 6}}}}, "selected": [5, 6, 7]}},
> "history": {{"undo_label": "duplicate 3 elements"}}}}
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"order": [1, 2, 3, 4], "selected": [1, 2, 3]}}, "history": {{"undo_label": "select", "redo_label": "duplicate 3 elements"}}}}

# confirmed where it began: the copy lies on its original, selected
Gui.select {{"ids": [1], "mode": "set"}}
Gui.duplicate_selection {{"dx": 0, "dy": 0}}
Gui.get_full_vsj
> {{"canvas": {{"order": [1, 2, 3, 4, 5], "elements": {{"1": {c(LA)}, "5": {c(box(5, 100, 100, 200, 100))}}}, "selected": [5]}}}}

# nothing selected: nothing changes, no step
Gui.select {{"ids": [], "mode": "set"}}
Gui.get_pending_diff
Gui.duplicate_selection {{"dx": 10, "dy": 10}}
Gui.get_pending_diff
> []
# a bug of the page: a shift that is no number
Gui.select {{"ids": [1], "mode": "set"}}
Gui.duplicate_selection {{"dx": null, "dy": 0}}
! *
""")

script("vsj_plus7", f"""
# Vsj, +7: duplicate_selection is an event of the canvas (S-d). What else was +1's (the clipboard) is not

Vsj.is_event_allowed {{"event_name": "duplicate_selection"}}
> true
Vsj.is_event_allowed {{"event_name": "copy_selection"}}
> false
Vsj.is_event_allowed {{"event_name": "paste"}}
> false
Vsj.is_event_allowed {{"event_name": "nudge"}}
> false
Vsj.get_full_vsj
> {{"canvas": {{"_events": ["select", "select_touching", "select_all", "add_box", "add_text", "add_line", "add_brush", "move_selection", "resize_box", "set_line_point", "set_text", "delete_selection", "swing_line", "straighten_line", "set_label", "set_file", "open_pointed_file", "set_prop", "toggle_kickback", "move_label", "duplicate_selection", "scale_selection"]}}}}
""")


# ================================================================ +8 (10-Dec weston: "snapping on start point for lines", "scaling (also blender-like)")
# links_seated_tail is with links_seated above. Here: Shapes.scaled, Doc.scale, Diagram.scale (through Gui), Gui.scale_selection; vsj_plus3,
# vsj_plus5 and vsj_plus7 list the canvas's new event scale_selection.
def sc(el, center, sx, sy): return f'Shapes.scaled {{"element": {c(el)}, "center": {c(P(*center))}, "sx": {sx}, "sy": {sy}}}'
script("shapes_scaled", f"""
# Shapes.scaled (+8): every point goes away from (or towards) the center by sx across and sy down; no stroke width changes

# a box, twice its size about its middle
{sc(box(1, 100, 100, 200, 100), (200, 150), 2, 2)}
> {c(box(1, 0, 50, 400, 200))}
# twice as wide only
{sc(box(1, 100, 100, 200, 100), (200, 150), 2, 1)}
> {c(box(1, 0, 100, 400, 100))}
# a text: its top left goes, and its size with a scale the same both ways
{sc(text(2, 100, 100, "hi"), (0, 0), 2, 2)}
> {c(text(2, 200, 200, "hi", size=76))}
# not the same both ways: the size stays
{sc(text(2, 100, 100, "hi"), (0, 0), 2, 1)}
> {c(text(2, 200, 100, "hi"))}
# a line: its four points
{sc(whole(line(3, (0, 0), (100, 0), (200, 0), (300, 0))), (0, 0), 0.5, 0.5)}
> {c(whole(line(3, (0, 0), (50, 0), (100, 0), (150, 0))))}
# a brush stroke: each point, rounded to one decimal
{sc(brush(4, [[10, 10], [20, 30]]), (0, 0), 2, 3)}
> {c(brush(4, [[20, 30], [40, 90]]))}
{sc(brush(4, [[10, 10]]), (0, 0), 1 / 3, 1)}
> {c(brush(4, [[3.3, 10]]))}

# refused: a factor of 0 or under, a center that is no point
{sc(box(1, 100, 100, 200, 100), (0, 0), 0, 1)}
! *
{sc(box(1, 100, 100, 200, 100), (0, 0), 1, -2)}
! *
Shapes.scaled {{"element": {c(box(1, 100, 100, 200, 100))}, "center": null, "sx": 1, "sy": 1}}
! *
""")

def dscale(ids, center, sx, sy): return f'Doc.scale {{"ids": {c(ids)}, "center": {c(P(*center))}, "sx": {sx}, "sy": {sy}}}'
script("doc_scale", f"""
# Doc.scale (+8): the elements named, about a center. Lines follow as in move: a line not scaled follows its boxes, a line scaled with
# its boxes stays on them, snapped to their borders again; its other ends are looked up afresh

Doc.add_box {{"rect": {c(R(100, 100, 200, 100))}, "color": "#000000"}}
Doc.add_box {{"rect": {c(R(600, 100, 200, 100))}, "color": "#000000"}}
{dline((300, 150), (600, 150))}
Doc.elements
> [*, *, {c(D12)}]

# the first box to half its size about its middle: the line's start, on its right side, stays on that side (Links.followed)
{dscale([1], (200, 150), 0.5, 0.5)}
Doc.elements
> [{c(box(1, 150, 125, 100, 50))}, {c(LB)}, {c(whole(line(3, (250, 150), (352, 150), (504, 150), (606, 150)), 1, 2))}]

# all three twice as big about (450, 150): the line stays on both boxes, its head seated 6 into the second again
{dscale([1, 2, 3], (450, 150), 2, 2)}
Doc.elements
> [{c(box(1, -150, 100, 200, 100))}, {c(box(2, 750, 50, 400, 200))}, {c(whole(line(3, (50, 150), (254, 150), (552, 150), (756, 150)), 1, 2))}]

# the line alone, half as wide: its ends land far from both boxes, free
{dscale([3], (450, 150), 0.5, 1)}
Doc.elements
> [*, *, {c(whole(line(3, (250, 150), (352, 150), (501, 150), (603, 150))))}]

# refused, and nothing changes
Doc.get_state
{dscale([], (0, 0), 2, 2)}
! *
{dscale([1], (0, 0), 0, 2)}
! *
{dscale([9], (0, 0), 2, 2)}
! *
Doc.scale {{"ids": [1], "center": "here", "sx": 2, "sy": 2}}
! *
Doc.elements
> [{c(box(1, -150, 100, 200, 100))}, *, *]
""")

script("gui_scale", f"""
# Gui.scale_selection (+8; weston: "scaling (also blender-like)"): the end of a scale (s) confirmed. One undo step; nothing selected,
# or a factor of 1 both ways: nothing. Run from backend/.

{START}
{GB1}
{GLB}
Gui.take_tool {{"tool": "line"}}
{GLINE}
Gui.select {{"ids": [1, 2, 3], "mode": "set"}}

# twice as big about (450, 150)
Gui.scale_selection {{"x": 450, "y": 150, "sx": 2, "sy": 2}}
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"1": {c(box(1, -250, 50, 400, 200))}, "2": {c(box(2, 750, 50, 400, 200))}, "3": {c(whole(line(3, (150, 150), (354, 150), (552, 150), (756, 150)), 1, 2))}}}, "selected": [1, 2, 3]}},
> "history": {{"undo_label": "scale 3 elements"}}, "file": {{"dirty": true}}}}
Gui.undo
Gui.get_full_vsj
> {{"canvas": {{"elements": {{"1": {c(LA)}, "2": {c(LB)}, "3": {c(D12)}}}, "selected": [1, 2, 3]}}, "history": {{"redo_label": "scale 3 elements"}}}}

# 1 both ways: nothing changes, no step
Gui.get_pending_diff
Gui.scale_selection {{"x": 450, "y": 150, "sx": 1, "sy": 1}}
Gui.get_pending_diff
> []
# nothing selected: nothing
Gui.select {{"ids": [], "mode": "set"}}
Gui.get_pending_diff
Gui.scale_selection {{"x": 450, "y": 150, "sx": 2, "sy": 2}}
Gui.get_pending_diff
> []
# a bug of the page: a factor of 0
Gui.select {{"ids": [1], "mode": "set"}}
Gui.scale_selection {{"x": 450, "y": 150, "sx": 0, "sy": 2}}
! *
""")

for stale in os.listdir(TS):
    if stale.endswith(".ces") and stale[:-4] not in scripts: sys.exit("a script here was not generated: " + stale)
for name, body in scripts.items(): write(f"{TS}/{name}.ces", body)
print(len(scripts), "scripts;", len(H), "fixtures")
for n in sorted(H): print(" ", H[n][:12], n)
