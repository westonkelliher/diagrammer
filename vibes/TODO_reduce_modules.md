---
created: 2026-12-09
last_edited: 2026-12-09
author: claude
note: not reviewed by weston. proposed after weston softened GUIDE.md rule #1 (no longer "more modules is better")
note: 09-Dec approved by weston; the spec / test / design side and the implementation are done (boxes below); the result awaits his approval
---
# TODO: reduce the number of modules
The v2 design has excessive modules (core 17, full 22). Target: core 10, full 12.
Keep a module only where it is an independent piece worth testing on its own.

- [x] `Elements`, `Snapshots`, `Palette` → into `Doc` (elements are keyed by snapshot; `Doc` mostly forwards)
- [x] `Tools` → into `Gui` (two fields of what is in hand)
- [x] `Color` → pure helper file (two stateless functions)
- [x] `TextMetrics` → into `Shapes` (a width table only `Shapes` uses)
- [x] `Fixture` → pure helper (one read-and-check-hash function)
- [x] later increments: `Props` → `Doc`, `Clipboard` → `Gui`, `Outline` → `Llm`
- [x] update `backend/full/specs`, re-cut the core, regenerate tests (`backend/tools/`), redraw `design/`
- [x] implement it (below)

Stays: `Gui`, `Vsj`, `Diagram`, `Selection`, `History`, `Doc`, `Format`, `Render`, `Shapes`, `Bezier`, plus `Links` and `Llm`.
The `Gui` events and the vsj do not change, so the page is unaffected apart from which draw files it bundles.

## done on the spec side (designer, 09-Dec)
- Specs: full 12, core 10. Types moved: element shapes, `Hex`, `Size` → `shapes.ts`; `SnapshotId`, `Row`, `All`, `DocState` (+1 `PropName`, `Field`) → `doc.ts`; `Tool` → `vsj.ts`; `Path`, `Sha256` → `diagram.ts`.
- New protos: `Shapes.text_width`, `Shapes.text_block` (were `TextMetrics.width`, `block`); +1 `Doc.prop_fits` (exposed by `Diagram`). Every other proto of the 10 keeps its name and arguments.
- Helpers are described in the specs that use them: color at `Hex` in `shapes.ts`, fixture in `diagram.ts`.
- Tests: 45 → 44 scripts, 2065 → 2060 calls, 682 → 668 asserts. Against the old modules 43/44 pass (`shapes_text` needs the new protos).
- Not covered any more: 11 refusals of calls that no longer exist (`Elements` on a snapshot that is not there, `replace`, `copy_snapshot`), and the 3 exact alphas of `Color.split_alpha` (a script cannot read markup).

## left for the implementor (done 09-Dec)
- `modules/`: `_doc.ts` takes in `_elements.ts`, `_snapshots.ts`, `_palette.ts` (state as in `specs/doc.ts`; only child `Shapes`); `_gui.ts` holds `tool` and `color` itself; `_shapes.ts` gets `text_width`, `text_block` and the width table; `_render.ts` and `_diagram.ts` call the helpers.
- New pure helpers, no leading underscore (an `_*.ts` file is a module): `modules/color.ts` (`is_hex`, `split_alpha`), `modules/fixture.ts` (`read(path, hash)`, the three messages as in `specs/diagram.ts`).
- Move to `~/trash/`: `_elements.ts`, `_snapshots.ts`, `_palette.ts`, `_tools.ts`, `_color.ts`, `_text_metrics.ts`, `_fixture.ts`. Fix the type imports (`_vsj.ts`, `_selection.ts`, `_format.ts`, `checks.ts`). Then `ceb --gen .`.
- App: `app/web/src/backend.ts` and `draw.ts` use `TextMetrics` → `Shapes.text_width` / `text_block`; `web/build.sh`'s comment; rebuild. `server.ts` calls only `Gui`: unchanged, and old `app/logs/*.ces` still replay.
- Done when: `ceb --lint .` is silent (16 findings now, all spec against old module), `ceb --test .` is 44/44, `npm run check`, `app/test.sh`. Then `README.md` ("17 modules") and `STATUS.md`.

## done on the implementation side (implementor, 09-Dec)
- As listed, with these calls of the implementor's: `Path`, `Sha256` are exported by `_diagram.ts` and `Tool` by `_vsj.ts` (as their specs have them); `isHex` left `_util.ts` for `color.ts`'s `is_hex`, the one rule of a Hex; the width table stays the generated `dm_sans_widths.ts`, imported only by `_shapes.ts`.
- Checked beyond the tests: the same Gui scene, a batch of `Render` / `Shapes` ylds and every `app/logs/*.ces` replay byte for byte as on the old modules; the page's screenshot is pixel for pixel the same.
- `modules/`: 20 files, 3752 lines → 15 files, 3300 lines (10 modules, `checks.ts`, `color.ts`, `fixture.ts`, `dm_sans_widths.ts`, `_util.ts`).
