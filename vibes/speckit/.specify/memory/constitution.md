<!--
Sync Impact Report (scratch; remove before commit)
- Version change: (unfilled template) → 1.0.0
- Modified principles: none (initial ratification)
- Added sections: Core Principles I–VII, Scope & Boundaries, Development Workflow, Governance
- Removed sections: none
- Template note: scaffold had 5 principle slots; 7 were supplied and all 7 are kept
- Follow-up TODOs: none
-->

# Diagrammer Constitution

Diagrammer is a small, single-user, local-only, desktop-style web tool for drawing system
architecture diagrams.

## Core Principles

### I. Simplicity First
- The design MUST use the fewest moving parts that work.
- Dependencies MUST be minimal; a framework is allowed only when it clearly pays for itself,
  and the plan MUST say how.
- No speculative abstraction: code is written for a current user story, not a possible one.

Rationale: one person maintains this; every extra part is a cost with no team to absorb it.

### II. Elements, Not Pixels
- The document MUST be a list of typed elements (boxes, lines, text, brush strokes).
- Rendering, selection, save files, and export MUST all derive from that one model.
- No feature may keep its own parallel copy of document state.

Rationale: a single model keeps every view of the diagram consistent and keeps files meaningful.

### III. Readable Save Files
- Diagrams MUST be stored on disk as plain JSON that a human or an LLM can read and edit.
- A file written by any earlier version MUST keep loading in every later version.
- A format change MUST ship with a load path for the old format and a check that proves it.

Rationale: the save file is the durable artifact; the app is replaceable, the diagrams are not.

### IV. Themed UI
- Every UI color MUST come from a single theme file of role-named tokens.
- The theme MUST be dark-first and MUST include a light variant.
- A component MUST NOT hard-code a color.
- Diagram content colors MUST come from the diagram's own palette, not from the theme.

Rationale: one source of color makes restyling a one-file change and keeps content portable.

### V. Keyboard-First With Real Affordances
- Every action MUST have a hotkey AND a visible, discoverable control.
- Select and move MUST follow Blender conventions.
- `?` MUST list every key.

Rationale: hotkeys make the tool fast; visible controls make it learnable without the docs.

### VI. Verify By Running It
- A user story is done only after it is checked in a real headless browser: automated
  end-to-end checks pass AND a screenshot has been looked at.
- Tests MUST NOT write outside this project directory.

Rationale: a UI tool is only correct when seen working; passing unit tests do not show that.

### VII. Move Fast
- A working vertical slice MUST be preferred over thoroughness.
- Documents (specs, plans, task lists) MUST be short.

Rationale: a running slice exposes wrong decisions sooner than a complete plan does.

## Scope & Boundaries

- The project lives entirely in this directory (`vibes/speckit` inside a larger repo).
- Nothing in sibling directories of the parent repo may be read, copied from, or modified.
- Agents MUST NOT create git branches or commits; the human handles git.
- The tool is single-user and local-only: no accounts, no network services, no telemetry.

## Development Workflow

- Each feature is built as user stories, each a vertical slice that runs on its own.
- Every plan MUST include a Constitution Check against principles I–VII before work starts.
- A story is reported done only with its Principle VI evidence: the end-to-end run result and
  the screenshot that was looked at.
- When principles conflict, lower numbers win, except that III (old files keep loading) and VI
  (verify by running) are never traded away for VII (speed).

## Governance

- This constitution supersedes other practices in this project.
- Amendments are made by the human owner, by editing this file with a version bump and date.
- Versioning is semantic: MAJOR removes or redefines a principle, MINOR adds a principle or
  section or materially expands one, PATCH clarifies wording.
- Compliance is reviewed at each plan's Constitution Check and again before a story is called
  done; a violation MUST be fixed or justified in writing in the plan.

**Version**: 1.0.0 | **Ratified**: 2026-12-10 | **Last Amended**: 2026-12-10
