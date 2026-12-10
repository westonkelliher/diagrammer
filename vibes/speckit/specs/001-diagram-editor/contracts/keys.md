# Contract: commands and keys

The complete command list. Each command has one key and one visible control that shows the key as a badge. Keys are written emacs-style (`C-` ctrl, `S-` shift, `M-` alt) everywhere they are shown. Single keys are dead while a text or field has focus. The sections are the `?` list's sections (FR-038).

| Section | Command | Key | Control |
|---|---|---|---|
| File | new diagram | `M-n` | header button |
| | open | `C-o` | header button → list dialog |
| | save / save as | `C-s` / `C-S-s` | header buttons |
| | export SVG / PNG | `C-e` / `C-S-e` | header buttons |
| Tools | box / text / line / brush / move | `b` / `t` / `l` / `p` / `v` | tool buttons |
| Select | all / none | `a` / `M-a` | edit-pane buttons |
| | pick, toggle, marquee | click, `S-`click, drag | (pointer) |
| Edit | grab | `g` (click or `RET` confirms, `ESC` or right click cancels) | edit-pane button |
| | duplicate | `S-d` | edit-pane button |
| | delete | `x`, `DEL` | edit-pane button |
| | edit text | `RET`, double click | edit-pane text field |
| | undo / redo | `C-z` / `C-S-z` | header buttons |
| Colors | pick swatch 1-10 | `1`-`9`, `0` | swatches |
| | add / edit current / remove current | `c` / `S-c` / `M-c` | palette buttons |
| Snapshots | new (copy of selected) | `n` | strip button |
| | previous / next | `[` / `]` | thumbnails |
| | rename | `<f2>` | name under thumbnail |
| | delete | `S-x` | thumbnail button (disabled on the last one) |
| | set file / open file | `S-f` / `S-o` | file chip at thumbnail |
| Line | kickback | `k` | edit-pane toggle |
| | straighten | `S-s` | edit-pane button |
| | edit label | `RET` | edit-pane label field |
| | set file / open file | `f` / `o`, `S-`click label | edit-pane file field + button |
| | rotate and scale | `S-`drag an end handle | hint in status bar |
| View / Help | key list | `?` | status-bar button |
| | theme dark / light | `S-t` | status-bar button |
| | close dialog, cancel gesture | `ESC` | dialog close button |

Edit-pane fields and sliders (width, size, color sliders) are pointer/Tab controls with no key of their own (spec: gestures need no key twin).

Status-bar hints by context: nothing selected → tool keys; selection → `g` `S-d` `x`; one line → adds `k` `S-s` `f` `o` and "`S-`drag end: rotate + scale"; grab active → `RET` / `ESC`.
