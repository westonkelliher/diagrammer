# Quickstart: Diagrammer

Needs: Node ≥ 22.18, google-chrome; for "open file" also gnome-terminal, tmux, emacs.

```bash
npm install        # dev tools only: typescript, @types/node, playwright-core
./test.sh          # type-check, unit, e2e in headless Chrome
./start.sh -       # default folder ./diagrams, opens the app window on :3140
./start.sh ~/some/folder
./start.sh ~/some/folder/arch.json
```

## Validation, one per user story

Each story is done when its e2e file passes and its screenshot in `.tmp/shots/` has been looked at (Principle VI).

| Story | e2e file | It proves | Screenshot |
|---|---|---|---|
| US1 sketch | `tests/e2e/us1_sketch.test.ts` | draw box, line, text; select (click, shift, marquee rule); grab, resize, duplicate, delete; once by controls, once by keys; `?` list | `us1.png` |
| US2 keep | `us2_files.test.ts` | save → reload → identical; 10 undos / redos; unsaved prompt; invalid file message; `?open=<name>` | `us2.png` |
| US3 arrows | `us3_lines.test.ts` | attach within 24; ends follow box move and resize; curve, straighten, kickback, label drag; stub opener success and failure; `from_box` / `to_box` in the file | `us3.png` |
| US4 color | `us4_color.test.ts` | default palette; add by sliders; recolor by swatch and number key; brush stays active; edit pane shows shared properties, "mixed" | `us4.png` |
| US5 snapshots | `us5_snapshots.test.ts` | fork the selected one; edits stay in one; rename; last one cannot be deleted; strip scrolls | `us5.png` |
| US6 export | `us6_export.test.ts` | SVG and PNG written to `exports/`, 1600 × 900, no selection marks, names carry diagram and snapshot | exported PNG |

Unit (`tests/unit/`): geometry (curve hit test, nearest border point, marquee rule, OKLCH → sRGB), format (round-trip, v1 fixture loads, bad files rejected) and colors (no color literal outside `web/theme.css` and `web/diagram-theme.json`).

Contracts: [http-api](contracts/http-api.md), [cli](contracts/cli.md), [keys](contracts/keys.md). Model: [data-model](data-model.md).

## By hand, once

- `./start.sh -` twice: one server, one pid file, ports 3101 / 3103 / 3121-3123 untouched.
- Set a line's file, press `o`: emacs opens it in a new terminal window; a missing file gives a message.
- SC-007: a 200-element, 30-snapshot diagram still drags and switches smoothly.
