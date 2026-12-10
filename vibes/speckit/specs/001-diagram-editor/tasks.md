---

description: "Task list for Diagrammer"
---

# Tasks: Diagrammer

**Input**: Design documents from `specs/001-diagram-editor/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included. Constitution VI and quickstart.md require one e2e file and one looked-at screenshot per story; each story's last task is that check.

**Organization**: One vertical slice per user story. Paths are relative to the project root (`vibes/speckit/`).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: the user story the task belongs to

## Rules for every task

- No color in code: no hex, `rgb(`, `hsl(`, `oklch(` or color name in `server.ts`, `web/src/`, `web/app.css` or `web/index.html`. UI colors are `var(--role)` from `web/theme.css`; fixed diagram colors come from `web/diagram-theme.json` (research.md 16).
- Every command comes from the key table with a key and a visible control showing the key (contracts/keys.md).
- Tests write only under `.tmp/`. No git branch or commit. Never touch ports 3101, 3103, 3121-3123.
- "Look at" a screenshot means open the PNG and fix what looks wrong before the task is done.

---

## Phase 1: Setup

**Purpose**: project files, fonts, the two color files

- [X] T001 Create `package.json` (`"type": "module"`; dev deps `typescript` ~5.9.3, `@types/node`, `playwright-core`), `tsconfig.json` (`strict`, `erasableSyntaxOnly`, `allowImportingTsExtensions`, `noEmit`) and `.gitignore` (`node_modules/`, `.tmp/`, `.run/`); run `npm install` (research.md 2, 12)
- [X] T002 [P] Copy DM Sans 400/700 and JetBrains Mono 400/700 latin woff2 files from `@fontsource/*` (unpacked under `.tmp/`, not kept as a dependency) into `web/fonts/` (research.md 13)
- [X] T003 [P] Write `web/theme.css`: role-named tokens, a dark block lifted so the UI is not much darker than the page, a light block, and `@font-face` for `web/fonts/` (research.md 10, FR-041)
- [X] T004 [P] Write `web/diagram-theme.json`: `page` (off-white), `edge` (white), `label_text_dark`, `label_text_light`, `default_palette` (black, white, gray, red, orange, green, blue, purple, light yellow, light blue), every color in the shape of data-model.md `Palette color.h`, `Palette color.l`, `Palette color.c`, `Palette color.a` (research.md 16)

---

## Phase 2: Foundational (the shell)

**Purpose**: a served, themed, empty page that every story draws on

**⚠️ CRITICAL**: no story starts before this phase is done

- [X] T005 Write `server.ts`: listen on 127.0.0.1 only; folder and optional start file from argv; `GET /`, `GET /web/<path>` (`.ts` type-stripped, cached by mtime), `GET /api/info` (contracts/http-api.md, research.md 1)
- [X] T006 Write `start.sh` and create `diagrams/`: arguments, pid file, single instance, poll, app window, env vars exactly as contracts/cli.md (research.md 9)
- [X] T007 [P] Write the types and `newDiagram(defaultPalette)` in `web/src/model.ts` (data-model.md `Diagram.palette`, `Diagram.snapshots`, `Diagram.next_id`, `Diagram.next_snapshot_index`, `Snapshot.name`, `Snapshot.file`, `Snapshot.elements`) and `oklchToSrgb` in `web/src/geometry.ts` (research.md 5)
- [X] T008 Write `render(snapshot, diagramTheme)` in `web/src/render.ts`: a 1600 × 900 SVG string, page rect in the theme's `page` color, everything clipped to the page; pure, no DOM (research.md 3, 16)
- [X] T009 Write `web/index.html`, `web/app.css`, `web/src/api.ts`, `web/src/main.ts`: strip on top, palette with tools below at the left, page scaled whole to fit, fixed-width edit pane, status bar; fetch `web/diagram-theme.json`, show a new diagram's blank page (FR-001, FR-002)
- [X] T010 Write `test.sh` (steps of contracts/cli.md), `tests/e2e/helpers.ts` (headless Chrome `channel: "chrome"`, open page, pointer and key helpers, screenshot to `.tmp/shots/`) and `tests/unit/colors.test.ts` (fails on any color literal in the files named in the rules above; every `var(--x)` in `web/app.css` is defined in both blocks of `web/theme.css`)
- [X] T011 Write `tests/e2e/shell.test.ts` (five regions present, page whole in view, page color equals `page` of `web/diagram-theme.json` in dark and light); run `./test.sh`; look at `.tmp/shots/shell.png` in both themes and tune `web/theme.css` until the UI is not much darker than the page

**Checkpoint**: `./start.sh -` opens an app window with an empty, themed layout

---

## Phase 3: User Story 1 - Sketch a diagram (Priority: P1) 🎯 MVP

**Goal**: draw boxes, lines and text; select, move, resize, duplicate, delete, by mouse or by key

**Independent Test**: two boxes, a line and a text; move, resize, duplicate, delete; once by controls only, once by keys only

- [X] T012 [P] [US1] Add pure commands to `web/src/model.ts`: add box / line / text with the FR-006 defaults, move, resize box, duplicate, delete, set text; honor data-model.md `Element.id`, `Element.kind`, `Element.color`, `Box.w`, `Box.h`, `Text.text`; a drag under 4 units makes nothing; nothing ends wholly off the page
- [X] T013 [P] [US1] Add to `web/src/geometry.ts`: curve point and hit test, box border hit, text bounds, topmost pick in stacking order (FR-010), marquee rule (a box only by its border, FR-008); cover them and `oklchToSrgb` in `tests/unit/geometry.test.ts`
- [X] T014 [P] [US1] Write the key table in `web/src/keys.ts`: every command of contracts/keys.md with key, section, context and control id; one dispatcher, single keys dead while a text or field has focus (research.md 15)
- [X] T015 [US1] Draw elements in `web/src/render.ts`: box outline, line with rounded start and open-chevron head, bold DM Sans text, stacking of FR-010, a 2-unit edge in the theme's `edge` color (for a line: shaft and head as one solid shape, not across the start, FR-011)
- [X] T016 [US1] Write gestures in `web/src/tools.ts`: draw box and line, place and edit text in place, click / shift-click / marquee select, drag move, `g` grab with confirm and cancel, `S-d` duplicate, box edge and corner handles; selection marks and handles in an overlay group styled by classes (FR-003 to FR-009, FR-036)
- [X] T017 [US1] Write `web/src/ui.ts` and wire `web/src/main.ts`: tool buttons with the active one marked, edit-pane buttons (select all / none, grab, duplicate, delete), key badges, status-bar hints by context, `?` list in titled sections, `S-t` theme toggle (FR-037 to FR-039)
- [X] T018 [US1] Write `tests/e2e/us1_sketch.test.ts` covering US1 scenarios 1-12 (quickstart.md row US1); run `./test.sh`; look at `.tmp/shots/us1.png`

**Checkpoint**: a diagram can be sketched end to end

---

## Phase 4: User Story 2 - Keep work and take it back (Priority: P2)

**Goal**: save, open, new, undo, redo, unsaved prompt, start on a folder or a file

**Independent Test**: draw, save, change, undo to the saved state, redo, reopen and compare

- [X] T019 [P] [US2] Write `web/src/format.ts` (encode, decode, validate, migrate; load rules of data-model.md, including `Diagram.palette`, `Diagram.snapshots`, `Snapshot.name`, `Line.from_box`, `Line.to_box`, `Stroke.points`), `tests/unit/format.test.ts` and the frozen `tests/unit/fixtures/v1.json` (FR-031, FR-032)
- [X] T020 [P] [US2] Write `web/src/history.ts`: stack of `{diagram, shownSnapshot}`, undo, redo, saved reference, unsaved flag; one entry per finished gesture (research.md 6, FR-033)
- [X] T021 [P] [US2] Add to `server.ts`: `GET /api/diagrams`, `GET` and `PUT /api/diagrams/<name>` with the name rule and temp file + rename (contracts/http-api.md)
- [X] T022 [US2] Wire `web/src/api.ts`, `web/src/ui.ts`, `web/src/main.ts`: every command goes through history; header buttons for new, open (list dialog), save, save as, undo, redo; unsaved mark; ask before dropping changes (new, open, window close) and before replacing a name; invalid-file message; `?open=<name>` (FR-029, FR-030, FR-034)
- [X] T023 [US2] Write `tests/e2e/us2_files.test.ts` covering US2 scenarios 1-5 (quickstart.md row US2); run `./test.sh`; look at `.tmp/shots/us2.png`
  - Note: headless Chrome closes a page without showing the browser's own "leave?" prompt, so the window-close check asserts the page's half (it cancels `beforeunload` exactly when there are unsaved changes).

**Checkpoint**: work survives a restart and any change can be taken back

---

## Phase 5: User Story 3 - Arrows that mean something (Priority: P3)

**Goal**: attached ends, curves, kickback, labels, files opened in the editor, from/to in the save file

**Independent Test**: join two boxes, move and resize them, curve and straighten, kickback, label, open a file, read from/to in the file

- [X] T024 [P] [US3] Add to `web/src/geometry.ts` and `tests/unit/geometry.test.ts`: nearest border point within 24 from inside or outside, re-placing an attached end at the same relative spot of a changed box, rotate and scale about the other end (research.md 14, FR-013, FR-014, FR-016)
- [X] T025 [P] [US3] Add to `server.ts` `POST /api/open` (file exists first, 5 s timeout, `{ok:true}` only on exit 0); write `opener.sh` and `tests/e2e/stub-opener.sh` to the opener contract (contracts/cli.md, research.md 7, FR-019)
  - Note: `opener.sh` is written to the contract but was not run (it opens a visible terminal window, which this run was told never to do); the server path is verified with `tests/e2e/stub-opener.sh` for success, missing file and failing opener.
- [X] T026 [US3] Add to `web/src/model.ts`: set a line end (data-model.md `Line.from_box`, `Line.to_box`), box move / resize carries attached ends and their curve handles, deleting a box frees its ends, a line moved alone keeps attached ends, the duplicate rule of the spec's edge cases, straighten, kickback (`Line.kickback`), label (`Line.label`), file (`Line.file`)
- [X] T027 [US3] Add to `web/src/render.ts`: kickback arrow with half-chevron head, label box in the line's color with text in the theme's `label_text_dark` or `label_text_light` (whichever reads better), connector, underline when the line has a file, an attached head seated on the border so its edge cuts into it (FR-011, FR-017, FR-018)
- [X] T028 [US3] Add to `web/src/tools.ts`, `web/src/ui.ts`, `web/src/main.ts`: end and curve handles, attach-target outline while dragging, attached vs free handle look, "from" / "to" tags, Shift mode with its hint, label drag and edit, `k`, `S-s`, `f`, `o`, `S-`click label, edit-pane line fields, open result as a message (FR-012 to FR-019)
- [X] T029 [US3] Write `tests/e2e/us3_lines.test.ts` covering US3 scenarios 1-10 (quickstart.md row US3); run `./test.sh`; look at `.tmp/shots/us3.png`

**Checkpoint**: arrows stay attached and the save file names each connection

---

## Phase 6: User Story 4 - Color, brush and the edit pane (Priority: P4)

**Goal**: palette editing, brush strokes, shared-property edit pane

**Independent Test**: add a color by sliders, paint with it, recolor a box and a text together, change the box's width in the pane

- [X] T030 [US4] Add to `web/src/model.ts`: palette add / edit / remove (not the last; data-model.md `Diagram.palette`, `Palette color.h`, `Palette color.l`, `Palette color.c`, `Palette color.a`), recolor, add stroke (`Stroke.points`, `Stroke.width`), set a property on many elements (`Box.width`, `Line.width`, `Text.size`)
- [X] T031 [US4] Add the brush to `web/src/tools.ts`, `web/src/render.ts`, `web/src/geometry.ts`: one stroke per drag, tool stays active, stroke drawn with its edge under lines and over boxes, stroke hit test (FR-005, FR-010)
- [X] T032 [US4] Add the palette to `web/src/ui.ts`: swatches with number badges, current color marked, slider dialog (hue, luminosity, chroma, alpha) with live preview as one undo step, `c` / `S-c` / `M-c`, `1`-`9` `0`; a swatch recolors the selection (FR-022, FR-023)
- [X] T033 [US4] Add the property fields to the edit pane in `web/src/ui.ts`: exactly the properties every selected element has, "mixed" where values differ, a change applies to all (FR-020, FR-021)
- [X] T034 [US4] Write `tests/e2e/us4_color.test.ts` covering US4 scenarios 1-6 (quickstart.md row US4); run `./test.sh`; look at `.tmp/shots/us4.png`

**Checkpoint**: color, brush and the pane work on any selection

---

## Phase 7: User Story 5 - Snapshots (Priority: P5)

**Goal**: thumbnails, fork the selected snapshot, rename, delete, a file per snapshot

**Independent Test**: three snapshots, fork the first, edit the copy, the others unchanged; rename one, delete one

- [X] T035 [US5] Add to `web/src/model.ts`: new snapshot as a copy of the selected one (`Diagram.next_snapshot_index`), rename (data-model.md `Snapshot.name`), delete (`Diagram.snapshots`), set file (`Snapshot.file`); undo shows the snapshot it changed (FR-025 to FR-028)
- [X] T036 [US5] Add the strip to `web/src/ui.ts` and `web/src/main.ts`: one thumbnail per snapshot from the same `render` string, only the changed one re-rendered, names, selected one marked and scrolled into view, `n`, `[`, `]`, `<f2>` rename in place, `S-x` delete (disabled on the last), file chip with `S-f` / `S-o`; switching clears the selection (FR-024)
- [X] T037 [US5] Write `tests/e2e/us5_snapshots.test.ts` covering US5 scenarios 1-6 (quickstart.md row US5); run `./test.sh`; look at `.tmp/shots/us5.png`

**Checkpoint**: versions sit side by side and edit alone

---

## Phase 8: User Story 6 - Export a picture (Priority: P6)

**Goal**: the shown snapshot as SVG and PNG

**Independent Test**: export both ways, open both files, compare with the page

- [X] T038 [US6] Add to `server.ts` `POST /api/export/<name>.svg|png` writing `<folder>/exports/` (contracts/http-api.md, research.md 8)
- [X] T039 [US6] Add export to `web/src/main.ts`, `web/src/api.ts`, `web/src/ui.ts`: SVG = the `render` string with DM Sans Bold embedded; PNG = that SVG → `Image` → 1600 × 900 canvas; file name `<diagram>__<snapshot>`; `C-e` / `C-S-e`, header buttons, a message with the path (research.md 4, FR-035)
- [X] T040 [US6] Write `tests/e2e/us6_export.test.ts` covering US6 scenarios 1-2 and that the export is the same in dark and light (quickstart.md row US6); run `./test.sh`; look at the exported PNG

**Checkpoint**: all six stories work

---

## Phase 9: Polish

- [X] T041 Add `tests/e2e/all_commands.test.ts`: every key-table command has a visible control with its key badge and appears under `?` (SC-005); a generated 200-element, 30-snapshot diagram draws, drags and switches within 100 ms (SC-007)
- [X] T042 Run `./test.sh` whole, then the "By hand, once" list of quickstart.md; fix what fails; report each story's e2e result and screenshot (constitution, Development Workflow)
  - Note: by-hand list done without windows (`NO_BROWSER=1`, port 3140): `start.sh -` twice leaves one server and one pid file; `start.sh <file>.json` opens that file (`/?open=<name>`); a port held by something else is refused and left alone; ports 3101, 3103, 3121-3123 kept the same listeners and pids. Not done: `o` opening a real emacs terminal through `opener.sh` (visible windows were forbidden for this run) — the stub opener covers success, missing file and failing opener; try it once by hand.

---

## Dependencies & Execution Order

- **Setup → Foundational → US1** in order; US1 is the base of every later story.
- **US2, US3, US4, US5, US6** each need only US1, with three soft links:
  - US3's "from/to in the file" check and US5's "name in the saved file" check use US2's save.
  - US6 names the file after the diagram; without US2 the name is `untitled`.
  - US4's edit-pane fields for lines appear only if US3 is built.
- Recommended order is priority order: US1 → US2 → US3 → US4 → US5 → US6 → Polish.
- Inside a story: [P] tasks first, then tasks in ID order, the e2e task last.
- Stories share `model.ts`, `ui.ts`, `tools.ts`, `render.ts`, `server.ts`; two stories at once need worktrees.

## Parallel Example: User Story 1

```text
Together:  T012 model.ts commands | T013 geometry.ts + unit tests | T014 keys.ts
Then:      T015 render.ts → T016 tools.ts → T017 ui.ts + main.ts → T018 e2e + screenshot
```

Other parallel groups: T002-T004; T019-T021; T024-T025.

## Implementation Strategy

- **MVP**: Phases 1-3 (T001-T018). Stop, run `./start.sh -`, sketch a diagram.
- **Then** one story at a time; each ends with `./test.sh` green and its screenshot looked at, so the tool is usable after every phase.
- A story is not reported done without its e2e result and the screenshot that was looked at.
