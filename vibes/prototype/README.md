---
created: 2026-12-08
author: claude
note: not reviewed by weston
---
# diagrammer (v1)

This is the v1 prototype, superseded by v2 in `vibes/`.

Element-based diagram editor per `../../initial_brainstorm.txt`. Run `./start.sh` (chrome app window, port 3121).

- `server.mjs`: static files + `/api/diagrams` (one JSON per diagram in `DIAGRAMS_DIR`, default `../../diagrams/`)
- `web/js/keys.js`: molten-key imitation (context tree, emacs chords, hotkey badges); `C-?` lists live keybinds
- `web/js/model.js` / `render.js`: document + snapshots, SVG rendering with white halos
- `web/js/main.js`: UI, mouse (blender-style select / `g` grab / `x` delete), commands and bindings
- Saved lines carry `from_box` / `to_box` (box under each endpoint) for LLM readability
- Unsaved work autosaves to localStorage
