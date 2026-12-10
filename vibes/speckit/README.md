---
created: 2026-12-10
author: claude
note: not reviewed by weston
---
# diagrammer, the spec-kit build

The same tool as `../app` + `../backend`, built from scratch with GitHub Spec Kit (no grim): a zero-dependency Node server (`server.ts`) and a plain TypeScript page that draws SVG (`web/`).

- run: `./start.sh -` (port 3140, a Chrome app window; `./start.sh <folder | file.json>`; `NO_BROWSER=1`, `PORT`, `DIAGRAMMER_OPENER`)
- test: `./test.sh` (type check, 20 unit, 66 e2e in headless Chrome; screenshots in `.tmp/shots/`)
- how it was made: `specs/001-diagram-editor/` (`spec.md` → `plan.md` → `tasks.md`), principles in `.specify/memory/constitution.md`; each step was a headless `claude -p "/speckit-<step> ..."`
- not checked: the real emacs opener (`opener.sh`); only a stub was tested
