#!/usr/bin/env python3
# full/specs -> specs: the core cut. Drops files that start with "// +inc", lines marked "// +incN",
# and proto groups under a "/** +incN ... **/" header (up to the next group header or the interface's end).
import os, re, sys
full, core = sys.argv[1], sys.argv[2]
os.makedirs(core, exist_ok=True)
for f in os.listdir(core):
    if f.endswith(".ts"): os.remove(os.path.join(core, f))
for f in sorted(os.listdir(full)):
    if not f.endswith(".ts"): continue
    lines = open(os.path.join(full, f)).read().split("\n")
    if lines[0].startswith("// +inc"): continue
    out, skipping = [], False
    for ln in lines:
        if re.match(r"^\s*/\*\* \+inc", ln): skipping = True; continue
        if skipping and (re.match(r"^\s*/\*\* ", ln) or ln.startswith("}")): skipping = False
        if skipping: continue
        if "// +inc" in ln: continue
        out.append(ln)
    text = re.sub(r"\n{3,}", "\n\n", "\n".join(out))
    text = text.replace("\n\n}", "\n\n}")
    head = text.split("\n")
    # after the frontmatter comment line(s): say what this file is
    i = 0
    while i < len(head) and head[i].startswith("//"): i += 1
    head.insert(i, f"// note: the core cut of full/specs/{f}: the protos of later increments (+inc1..4 there) are left out, and a sentence here that says \"since +incN\" is not for now")
    open(os.path.join(core, f), "w").write("\n".join(head))
    print("core:", f)
