#!/usr/bin/env python3
# cut_core.py <full/specs> <specs> [--with 2[,3,4,5,6]]: full/specs -> specs, the cut that is built: the core, and the increments named by --with.
#   python3 tools/cut_core.py full/specs specs --with 2,3,4,5,6,7,8  (what specs/ holds since +6 was designed, 10-Dec: core + 2 + 3 + 4 + 5 + 6, a snapshot points at a file; `--with 2,3,4,5` was the cut before, and still gives what it gave)
# What is of an increment, in full/specs:
#   a file whose first line is "// +incN"
#   a line with "// +incN" in it (at its end, or "// +incN: ..." before a remark)
#   a line with "// -incN" in it: what was there before increment N, which N replaces: kept only when N is NOT named (+5, 09-Dec: a remark that +5 makes wrong)
#   a line may have several marks ("// +inc3 // -inc5": +3's, until +5): it is kept when every one of them holds
#   the protos under a group header "/** +incN: ... **/", up to the next group header or the interface's end
# An increment that is not named is left out. One that is named is kept and reads as plain spec: the mark is taken off.
# Increment 1 (v1 parity) was dropped by weston on 09-Dec: it stays in full/specs, marked, and is never cut in.
import os, re, sys
DROPPED = {1}
args = sys.argv[1:]
keep = set()
if "--with" in args:
    i = args.index("--with")
    keep = {int(n) for n in args[i + 1].split(",")}
    del args[i:i + 2]
if len(args) != 2: sys.exit("usage: cut_core.py <full/specs> <specs> [--with 2[,3,4,5,6]]")
if keep & DROPPED: sys.exit(f"increment {sorted(keep & DROPPED)} was dropped: it is not cut in")
full, core = args
os.makedirs(core, exist_ok=True)
for f in os.listdir(core):
    if f.endswith(".ts"): os.remove(os.path.join(core, f))
inc_of = lambda s: int(re.search(r"\+inc(\d)", s).group(1))
built = "the core" + "".join(f" and +inc{n}" for n in sorted(keep))
for f in sorted(os.listdir(full)):
    if not f.endswith(".ts"): continue
    lines = open(os.path.join(full, f)).read().split("\n")
    if lines[0].startswith("// +inc"):
        if inc_of(lines[0]) not in keep: continue
        lines = lines[1:]
    out, skipping = [], False
    for ln in lines:
        if re.match(r"^\s*/\*\* \+inc\d", ln):                       # a group header of an increment
            skipping = inc_of(ln) not in keep
            if not skipping: out.append(re.sub(r"/\*\* \+inc\d[^:*]*: ", "/** ", ln))
            continue
        if skipping and (re.match(r"^\s*/\*\* ", ln) or ln.startswith("}")): skipping = False
        if skipping: continue
        marks = re.findall(r"// ([+-])inc(\d)", ln)
        if marks:
            if any((sign == "+") != (int(n) in keep) for sign, n in marks): continue
            ln = re.sub(r"(\s*// [+-]inc\d)+\s*$", "", ln)            # the marks at the end of the line
            ln = re.sub(r"// [+-]inc\d: ", "// ", ln)                 # a mark before a remark
        out.append(ln)
    text = re.sub(r"\n{3,}", "\n\n", "\n".join(out))
    head = text.split("\n")
    # after the frontmatter comment line(s): say what this file is
    i = 0
    while i < len(head) and head[i].startswith("//"): i += 1
    head.insert(i, f"// note: cut from full/specs/{f} by tools/cut_core.py: {built}. What is of another increment (marked +incN there) is left out")
    open(os.path.join(core, f), "w").write("\n".join(head))
    print("cut:", f)
