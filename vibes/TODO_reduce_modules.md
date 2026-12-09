---
created: 2026-12-09
last_edited: 2026-12-09
author: claude
note: not reviewed by weston. proposed after weston softened GUIDE.md rule #1 (no longer "more modules is better")
---
# TODO: reduce the number of modules
The v2 design has excessive modules (core 17, full 22). Target: core 10, full 12.
Keep a module only where it is an independent piece worth testing on its own.

- [ ] `Elements`, `Snapshots`, `Palette` → into `Doc` (elements are keyed by snapshot; `Doc` mostly forwards)
- [ ] `Tools` → into `Gui` (two fields of what is in hand)
- [ ] `Color` → pure helper file (two stateless functions)
- [ ] `TextMetrics` → into `Shapes` (a width table only `Shapes` uses)
- [ ] `Fixture` → pure helper (one read-and-check-hash function)
- [ ] later increments: `Props` → `Doc`, `Clipboard` → `Gui`, `Outline` → `Llm`
- [ ] update `backend/full/specs`, re-cut the core, regenerate tests (`backend/tools/`), redraw `design/`

Stays: `Gui`, `Vsj`, `Diagram`, `Selection`, `History`, `Doc`, `Format`, `Render`, `Shapes`, `Bezier`, plus `Links` and `Llm`.
The `Gui` events and the vsj do not change, so the page is unaffected apart from which draw files it bundles.
