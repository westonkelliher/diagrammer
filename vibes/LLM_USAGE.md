---
created: 2026-12-09
last_edited: 2026-12-10
author: claude
note: not reviewed by weston. For an LLM with a shell: reading and changing a diagram file through `ce` (increment +4, designed and built 09-Dec: TODO_plus4_llm.md; the block below was run as written). `ce` itself: ~/dev/grim/vibes/executor/CE.md
note: 09-Dec delete_snapshot and can_delete_snapshot exposed (weston: "make sure we can delete a snapshot")
note: 10-Dec set_snapshot_file exposed; describe says a snapshot's file (weston: "associate a file to a snapshot as well")
note: 09-Dec the implementor corrected what `--rollback` counts (every logged call: a refused one and a save's answer too), and added `--force` after a rollback past a save, `dg load --force`, `CE_HOME` / `DIAGRAMMER_LOADED`
---
# diagrams, for an LLM
A diagram is one JSON file (`<repo>/diagrams/*.json`). Work on it through a `ce` instance of the backend with only `Llm` callable, and `dg`, which does what touches the disk. **Never on a file a diagrammer window has open**: neither hears of the other.

```
B=~/dev/diagrammer/vibes/backend; dg=$B/dg
ceb --build $B --expose Llm --name dg           # after a backend change: writes $B/build/dg.mjs
ce --init $B/build/dg.mjs d1                    # an instance named d1
$dg load d1 ~/dev/diagrammer/diagrams/x.json    # or a new diagram: ce d1 Llm.new_diagram
$dg describe d1                                 # snapshots, boxes, arrows, texts, with their ids
ce d1 Llm.add_box '{"text":"Cache","at":null,"size":null}'      # null: a free place, a size that fits
ce d1 Llm.add_box '{"text":"Db","at":{"x":900,"y":300},"size":{"w":240,"h":120}}'
ce d1 Llm.last_added                            # [the box's id]; its text is the id before it
ce d1 Llm.connect '{"from":9,"to":11,"label":"reads"}'          # an arrow, box to box, by id
ce d1 Llm.set_prop '{"ids":[12],"prop":"file","value":"src/db.ts"}'
$dg export d1 /tmp/x.png                        # then Read the png: look before you save
$dg save d1                                     # or under another name: $dg save d1 <file>
ce d1 --rollback 2                              # takes back the last 2 logged calls: a refused call and a save each count as one
ce --close d1
```

- `ce d1 --protos` lists every verb; `backend/specs/llm.ts` says what each does. The others: `add_text`, `move`, `resize_box`, `set_text`, `remove`, `set_line_point`, `new_snapshot`, `select_snapshot`, `delete_snapshot`, `place_for`, `can_connect`, `status`, `elements`.
- Every argument is named, `null` for none. A mut answers `ok true`; an `err` says what to do, and changed nothing.
- `set_prop`: `color` (`"#rrggbb"`), `width`, `dashed`; a box's `fill` (`none`, `tint`, `solid`), `radius`; a text's `size`, `bold`; a line's `label`, `file`, `kickback`.
- A box's text is an element of its own: describe lists it with its box while its middle is in the box. Move both: `Llm.move {"ids":[box, text],"dx":0,"dy":80}`.
- An arrow stays on its boxes when they move. `set_line_point` puts an end (`p0`, `p3`) or a bend (`c1`, `c2`) at a point; an end within 24px of a box's border is on that box.
- The verbs work on the snapshot shown: `Llm.select_snapshot {"id":1}`. `dg export --snapshot <id>` pictures another. `Llm.delete_snapshot {"id":1}` takes one out (never the last: `Llm.can_delete_snapshot`); when it was shown, its neighbour is.
- A snapshot can point at a file, as a line can: `Llm.set_snapshot_file {"id":1,"file":"docs/detail.md"}` (`null` takes it away). `describe`'s first line shows it: `1 "the detail" file "docs/detail.md"`.
- `dg save` writes nothing when the file changed since you loaded it (a window saved it), and says what you can do. `--rollback` does not unwrite a file: rolled back past a save, the instance is older than its file, and the next save needs `dg save d1 --force`. `dg load` over unsaved changes needs `--force` too.
- Check with `dg describe` after a `--rollback`: after a refused call (`err`), `--rollback 1` takes back only that call, which changed nothing.
- `CE_HOME` (default `~/.ce`) is where `ce` keeps instances; `dg load` keeps a copy of each file it loads in `DIAGRAMMER_LOADED` (default `~/.local/state/diagrammer/loaded`), so `--rollback` still works after a save.
- The page is 1600 x 900, x to the right, y down. A picture is the whole page.
