# Data Model: Diagrammer

One in-memory `Diagram` on the page; the save file is its JSON, pretty-printed. Units are page units (page 1600 × 900). Points are `[x, y]`.

## Save file (version 1)

```json
{
  "format": "diagrammer",
  "version": 1,
  "palette": [{ "h": 0, "l": 0, "c": 0, "a": 1 }],
  "next_id": 6,
  "next_snapshot_index": 2,
  "snapshots": [
    {
      "name": "snapshot_1",
      "file": null,
      "elements": [
        { "id": "box_1", "kind": "box", "color": {}, "width": 6, "x": 100, "y": 100, "w": 300, "h": 200 },
        { "id": "box_2", "kind": "box", "color": {}, "width": 6, "x": 700, "y": 100, "w": 300, "h": 200 },
        { "id": "line_3", "kind": "line", "color": {}, "width": 6,
          "from_box": "box_1", "to_box": "box_2",
          "start": [400, 200], "c1": [500, 200], "c2": [600, 200], "end": [700, 200],
          "kickback": false,
          "label": { "text": "calls", "size": 21, "at": [520, 140] },
          "file": "src/api.ts" },
        { "id": "text_4", "kind": "text", "color": {}, "x": 180, "y": 190, "text": "API", "size": 38 },
        { "id": "stroke_5", "kind": "stroke", "color": {}, "width": 6, "points": [[10, 10], [12, 14]] }
      ]
    }
  ]
}
```

## Entities

| Entity | Fields | Rules |
|---|---|---|
| Diagram | `palette`, `snapshots`, `next_id`, `next_snapshot_index` | Name = file name without `.json`. At least one snapshot and one palette color. |
| Palette color | `h` 0-360, `l` 0-1, `c` 0-0.4, `a` 0-1 (OKLCH) | Elements copy the color value, never refer to the palette. |
| Snapshot | `name`, `file` (path or null), `elements` | Name unique, not empty. `elements` is in adding order. |
| Element (all) | `id`, `kind`, `color` | `id` = `<kind>_<n>` from `next_id`, unique in its snapshot; a copied snapshot keeps ids, a duplicate gets new ones. |
| Box | `x`, `y`, `w`, `h`, `width` | `w`, `h` ≥ 8. |
| Line | `start`, `c1`, `c2`, `end`, `width`, `from_box`, `to_box`, `kickback`, `label`, `file` | `from_box` / `to_box` = a box id in the same snapshot, or `null` for a free end. `label` = `{text, size, at}` or null. |
| Text | `x`, `y`, `text`, `size` | `text` not empty. |
| Stroke | `points`, `width` | ≥ 2 points. |

## Derived, never stored

- Stacking: text > line labels > lines > strokes > boxes; inside a kind, array order.
- Selection, tool, current color, shown snapshot, undo history: page state only.
- Page color, edge color, label text colors and a new diagram's palette: read from `web/diagram-theme.json` (same `{h,l,c,a}` shape as a palette color); never in the save file, never in code.
- An attached end's relative place on its box: computed from the box at the moment the box changes.

## Transitions

- Every command returns a new `Diagram` (old one untouched) and pushes one history entry `{diagram, shownSnapshot}`.
- Deleting a box sets matching `from_box` / `to_box` to `null`.
- Dragging a line end sets that end's `*_box` (nearest border within 24, else `null`); nothing else changes it.

## Load rules (Principle III)

- Reject with a message, leaving the screen untouched, when: not JSON, `format` ≠ `"diagrammer"`, `version` newer than known, or a required field is missing or mistyped.
- A `*_box` naming a missing box loads as `null`. Unknown fields are ignored.
- `decode` runs `migrate[v]` steps up to the current version. `tests/unit/fixtures/v1.json` is a frozen v1 file that must always load; each later version adds its own fixture.
