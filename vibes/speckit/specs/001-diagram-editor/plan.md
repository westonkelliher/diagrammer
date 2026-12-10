# Implementation Plan: Diagrammer

**Branch**: `001-diagram-editor` (directory name only; no git branch) | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-diagram-editor/spec.md`

## Summary

A local, single-user diagram editor: boxes, lines, text and brush strokes on a fixed 1600 × 900 page, with snapshots, a palette, undo, JSON save files and SVG/PNG export.
One zero-dependency Node server serves one plain-TypeScript page. The page holds the whole document in memory and draws it as SVG; the same SVG code makes thumbnails and exports. There is no build step. No color is a constant in code: UI colors come from `web/theme.css`, fixed diagram colors from `web/diagram-theme.json`. Decisions and their reasons are in [research.md](research.md).

## Technical Context

**Language/Version**: TypeScript (erasable syntax only) on Node 22.22 and Chrome 145

**Primary Dependencies**: runtime: none (`node:http`, `node:fs`, `node:child_process`, `node:module`). Dev: `typescript` ~5.9.3, `@types/node`, `playwright-core`

**Storage**: one versioned JSON file per diagram in the diagrams folder; exports in `<folder>/exports/`

**Testing**: `test.sh` = `tsc --noEmit`, then `node --test` unit tests, then `node --test` e2e against the real page in headless Chrome (`channel: "chrome"`)

**Target Platform**: Linux desktop; Chrome app window (`google-chrome --app=`)

**Project Type**: local web app (one server, one page)

**Performance Goals**: draw, drag and snapshot switch within 100 ms at 200 elements × 30 snapshots (SC-007)

**Constraints**: no network at runtime (fonts vendored); server on 127.0.0.1 only; tests write only inside the project (`.tmp/`); never touch ports 3101, 3103, 3121-3123

**Scale/Scope**: 1 user; about 12 source files; 6 user stories, 41 requirements

## Constitution Check

*GATE: passed before Phase 0; re-checked after Phase 1 design: still passes.*

| Principle | Status | How |
|---|---|---|
| I. Simplicity First | PASS | No framework, no bundler, no runtime dependency; 3 dev tools. |
| II. Elements, Not Pixels | PASS | One immutable `Diagram`; page, thumbnails, save and export all come from it through one `render` and one `format` module. |
| III. Readable Save Files | PASS | Pretty-printed JSON with `version`; `decode` runs migrations; a frozen `v1.json` fixture must always load. |
| IV. Themed UI | PASS, 2 notes | All UI colors from `web/theme.css` role tokens, dark-first plus a light block (`S-t`). The spec says a light variant is not required; the constitution wins. Fixed diagram colors (page, edge, label text, a new diagram's palette) come from `web/diagram-theme.json`, which the UI theme never changes. No code file holds a color; a unit test enforces it. Notes below. |
| V. Keyboard-First | PASS | One key table drives handlers, badges, `?` and hints: [contracts/keys.md](contracts/keys.md). |
| VI. Verify By Running It | PASS | One e2e file and one looked-at screenshot per story: [quickstart.md](quickstart.md). Tests stay in `.tmp/`. |
| VII. Move Fast | PASS | Stories build in priority order, each runnable alone; these documents are short. |
| Scope & Boundaries | PASS | Everything is in this directory; no sibling is read; no git branch or commit is made. |

## Project Structure

### Documentation (this feature)

```text
specs/001-diagram-editor/
├── plan.md          # this file
├── research.md      # decisions
├── data-model.md    # entities and save format v1
├── quickstart.md    # run and validate
├── contracts/       # http-api.md, cli.md, keys.md
└── tasks.md         # made by /speckit-tasks
```

### Source Code (this directory)

```text
start.sh  test.sh  opener.sh  package.json  tsconfig.json  .gitignore
server.ts             # static files, type-stripped .ts, diagrams, exports, opener
web/
├── index.html
├── theme.css         # the only file with UI colors (dark + light role tokens)
├── diagram-theme.json # the only file with fixed diagram colors: page, edge, label text, default palette
├── app.css           # layout and components, var(--role) only
├── fonts/            # DM Sans, JetBrains Mono (woff2)
└── src/
    ├── model.ts      # types, defaults, pure document commands
    ├── geometry.ts   # curve, hit tests, marquee, border attach, OKLCH → sRGB
    ├── format.ts     # encode, decode, validate, migrate
    ├── render.ts     # (snapshot, diagram theme) → SVG string (page, thumbnail, export)
    ├── history.ts    # undo / redo stack, unsaved flag
    ├── keys.ts       # the key table: command, key, section, context
    ├── tools.ts      # pointer gestures: draw, select, grab, handles
    ├── ui.ts         # strip, palette, tools, edit pane, status bar, dialogs
    ├── api.ts        # fetch wrappers
    └── main.ts       # state, wiring
tests/
├── unit/             # geometry.test.ts, format.test.ts, colors.test.ts, fixtures/v1.json
└── e2e/              # us1..us6 *.test.ts, helpers.ts, stub-opener.sh
diagrams/             # default folder for "start.sh -"
.tmp/  .run/          # test scratch and pid files (ignored)
```

**Structure Decision**: one flat project. `model`, `geometry`, `format` and `render` are pure (no DOM), so Node unit tests import them directly and the browser loads the same files.

## Build order

Each step is a vertical slice that ends with its e2e file passing and its screenshot looked at.

1. **Shell**: server, `start.sh`, `test.sh`, both theme files, fonts, empty layout, the no-color-in-code test (FR-001, FR-040, FR-041).
2. **US1** sketch: model, render, tools, selection, grab, resize, duplicate, delete, key table, `?`.
3. **US2** keep: format, save / open / new, undo / redo, unsaved prompt, start on a file.
4. **US3** arrows: attach, curve handles, kickback, labels, files and the opener.
5. **US4** color: palette editing, brush, edit pane.
6. **US5** snapshots: strip, thumbnails, fork, rename, delete, snapshot file.
7. **US6** export: SVG, PNG.

## Complexity Tracking

| Item | Why needed | Simpler alternative rejected because |
|---|---|---|
| A second color file, `web/diagram-theme.json` (page off-white, edge white, label text dark / light, default palette), beside `theme.css` | The spec fixes these as the same on screen, in thumbnails and in exports, whatever the UI theme; and no color may be a constant in code (owner's rule) | In `theme.css`: exports would change with the theme, and pure `render.ts` cannot read CSS under Node. In the palette: the user could delete them. Constants in `render.ts` or `model.ts`: rejected by the owner |
| Light theme block and `S-t` toggle, which the spec does not ask for | Constitution IV: the theme MUST include a light variant | Dropping it is a gate violation; an unreachable CSS block could not be verified by running it |
| `stripTypeScriptTypes` is an experimental Node API | It is what removes the build step | esbuild adds a dependency and a build; it stays the documented fallback |
