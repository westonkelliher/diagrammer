// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: not reviewed by weston. draw(vsj, guiState): the whole page from the two things it has. Nothing else
// writes the DOM. Each part builds its markup as a string and touches the DOM only when the string has changed,
// so a draw on every mouse move costs little and a button is never replaced between its press and its click.
// The canvas is Render.page_svg (the page's copy of the backend's module) of the vsj's elements with the gesture
// in progress laid over them (gesture.ts), then the application's overlay: selection boxes, handles, the marquee.
// Layout and looks are v1's (prototype main.js, app.css); a key cap is shown on a control while its key is live.
import { Render, Shapes, TEXT_SIZE, val_of } from "./backend.ts"
import type { Vsj, DgElement, DiagramFileInfo } from "./backend.ts"
import { combos_for, chord_text, get_context, path_of, groups_of, bindings_of } from "../molten-key/command_pane/keys.ts"
import { MOLTENKEY } from "../molten-key/command_pane/default_bindings.ts"
import type { GuiState, Dialog } from "./gui_state.ts"
import { shown_elements, landing_boxes, marquee_rect, selected_line, is_line_end, link_tags, typed_hex, alpha_percent, NEW_ID } from "./gesture.ts"
import { descriptions } from "./commands.ts"

function part(id: string): HTMLElement {
    const el = document.getElementById(id)
    if (el === null) throw new Error(`index.html has no #${id}`)
    return el
}

// the markup each part was last given
const last_html = new WeakMap<Element, string>()

// true when the markup changed and the DOM was written
function set_html(el: Element, html: string): boolean {
    if (last_html.get(el) === html) return false
    el.innerHTML = html
    last_html.set(el, html)
    return true
}

function esc(text: string): string {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

// the key cap of <command>: its first key in the current context, nothing when no key fires it there
function badge(command: string, corner: boolean): string {
    const combos = combos_for(command)
    if (combos.length === 0) return ""
    let cls = "badge"
    if (corner) cls += " corner"
    return `<span class="${cls}">${esc(chord_text(combos[0]))}</span>`
}

// the files of the open dialog that its filter leaves, in the vsj's order (newest first)
export function dialog_files(vsj: Vsj, dialog: Dialog): DiagramFileInfo[] {
    const want = dialog.filter.toLowerCase()
    return vsj.diagrams.files.filter(f => f.name.toLowerCase().includes(want))
}

// -- header -- //
const ICON_UNDO = `<svg viewBox="0 0 16 16" width="14" height="14"><path d="M5.5 3L2 6.5 5.5 10M2.5 6.5H10a3.5 3.5 0 0 1 0 7H7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const ICON_REDO = `<svg viewBox="0 0 16 16" width="14" height="14"><path d="M10.5 3L14 6.5 10.5 10M13.5 6.5H6a3.5 3.5 0 0 0 0 7h3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const ICON_THEME = `<svg viewBox="0 0 16 16" width="14" height="14"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 1.5a6.5 6.5 0 0 1 0 13z" fill="currentColor"/></svg>`

function draw_header(vsj: Vsj) {
    let name = "untitled"
    if (vsj.file.name !== null) name = `${vsj.file.name}.json`
    let path = "not saved yet"
    if (vsj.file.path !== null) path = vsj.file.path
    let dot = "dot"
    if (vsj.file.dirty) dot = "dot dirty"
    let undo_cls = "icon-btn"
    let undo_title = "nothing to undo"
    if (vsj.history.can_undo) undo_title = `undo: ${vsj.history.undo_label}`
    else undo_cls += " off"
    let redo_cls = "icon-btn"
    let redo_title = "nothing to redo"
    if (vsj.history.can_redo) redo_title = `redo: ${vsj.history.redo_label}`
    else redo_cls += " off"

    let html = `<span class="wordmark">diagrammer</span>`
    html += `<span class="file" title="${esc(path)}"><span id="file-name" class="mono">${esc(name)}</span><span id="dirty" class="${dot}"></span></span>`
    html += `<span class="history">`
    html += `<button id="undo" class="${undo_cls}" data-cmd="undo" title="${esc(undo_title)}">${ICON_UNDO}</button>${badge("undo", false)}`
    html += `<button id="redo" class="${redo_cls}" data-cmd="redo" title="${esc(redo_title)}">${ICON_REDO}</button>${badge("redo", false)}`
    html += `</span>`
    html += `<span class="spacer"></span>`
    html += `<button class="btn btn-secondary btn-small" data-cmd="new-diagram">New${badge("new-diagram", true)}</button>`
    html += `<button class="btn btn-secondary btn-small" data-cmd="open">Open${badge("open", true)}</button>`
    html += `<button class="btn btn-secondary btn-small" data-cmd="save-as">Save as${badge("save-as", true)}</button>`
    html += `<button class="btn btn-primary btn-small" data-cmd="save">Save${badge("save", true)}</button>`
    // the snapshot shown as a picture: the whole page, as the canvas shows it
    html += `<span class="export"><span class="label">export</span>`
    html += `<button class="btn btn-secondary btn-small" data-cmd="export-png" title="the snapshot shown, as a png picture">PNG${badge("export-png", true)}</button>`
    html += `<button class="btn btn-secondary btn-small" data-cmd="export-svg" title="the snapshot shown, as an svg picture">SVG${badge("export-svg", true)}</button>`
    html += `</span>`
    html += `<button class="icon-btn" data-cmd="toggle-theme" title="theme">${ICON_THEME}${badge("toggle-theme", true)}</button>`
    html += `<button class="icon-btn" data-cmd="toggle-keybinds" title="keybinds">?${badge("toggle-keybinds", true)}</button>`
    set_html(part("header"), html)

    let title = ""
    if (vsj.file.dirty) title = "• "
    if (vsj.file.name !== null) title += vsj.file.name
    else title += "untitled"
    document.title = `${title} — diagrammer`
}

// -- snapshots -- //
function draw_strip(vsj: Vsj) {
    const order = vsj.snapshots.order
    const at = order.indexOf(vsj.snapshots.current)
    let html = ""
    for (let i = 0; i < order.length; i++) {
        const id = order[i]
        const snap = vsj.snapshots.by_id[id]
        let cls = "snap"
        if (id === vsj.snapshots.current) cls += " sel"
        let key = ""
        if (i === at - 1) key = badge("prev-snapshot", true)
        else if (i === at + 1) key = badge("next-snapshot", true)
        html += `<div class="${cls}" data-snap="${id}">${key}`
        html += `<svg viewBox="0 0 ${vsj.canvas.w} ${vsj.canvas.h}">${snap.svg}</svg>`
        html += `<div class="snap-name">${esc(snap.name)}</div></div>`
    }
    html += `<button class="snap-new" data-cmd="new-snapshot" title="copy the snapshot shown">+${badge("new-snapshot", true)}</button>`
    const strip = part("snapstrip")
    if (set_html(strip, html)) {
        const current = strip.querySelector(".snap.sel")
        if (current !== null) current.scrollIntoView({ inline: "nearest", block: "nearest" })
    }
}

// -- sidebar -- //
// the keys 1 to 9 and 0 take the first ten swatches: only those carry a key cap
function draw_palette(vsj: Vsj) {
    let html = ""
    for (let i = 0; i < vsj.palette.colors.length; i++) {
        const color = vsj.palette.colors[i]
        let cls = "swatch"
        if (color === vsj.palette.current) cls += " cur"
        let key = ""
        if (i < 10) key = badge(`color-${i + 1}`, true)
        // an element's color is document data: it is the one place a color is written into the markup
        html += `<button class="${cls}" style="--c:${esc(color)}" data-color="${i}" title="${esc(color)} · double-click to edit">${key}</button>`
    }
    // the palette is edited here: a new color after the last swatch, a double click on a swatch for that one
    html += `<button class="swatch-add" data-cmd="add-color" title="add a color">${ICON_PLUS}${badge("add-color", true)}</button>`
    set_html(part("palette"), html)
}

const ICON_PLUS = `<svg viewBox="0 0 12 12"><path d="M6 1.5v9M1.5 6h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`

const TOOL_ICONS: [string, string][] = [
    ["move", `<path d="M6 3l13 8-6 1.5L10 19z" fill="currentColor"/>`],
    ["box", `<rect x="3.5" y="6" width="17" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>`],
    ["text", `<path d="M5 7V5h14v2M12 5v14M9 19h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`],
    ["line", `<path d="M4 20L19 5M11 5h8v8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`],
    ["brush", `<path d="M3 17c3-1 3-6 6-6s2 6 5 6 4-8 7-10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`],
]

function draw_tools(vsj: Vsj) {
    let html = ""
    for (const [tool, icon] of TOOL_ICONS) {
        let cls = "tool"
        if (vsj.tools.tool === tool) cls += " on"
        html += `<button class="${cls}" data-cmd="tool-${tool}" title="${tool}"><svg viewBox="0 0 24 24">${icon}</svg>${badge(`tool-${tool}`, true)}</button>`
    }
    set_html(part("tools"), html)
}

// -- canvas -- //
// what the application lays over the diagram: an outline round the box an end that is being placed would land
// on, a dashed box round each selected element, the handles of one selected box or line (the handle of an end
// that is on a box is filled: class on), the marquee. <elements> are the shown ones, so all of it follows a drag.
// the tag of a box a selected line is on ("from", "to"): its text size and its height, in page units
const TAG_SIZE = 18
const TAG_H = 26

// With Shift held a line shows only the handles of its two ends: a drag of one takes the whole line (swing_line).
// While one line has its handles, the box each of its ends is on is outlined the same way and tagged "from" / "to"
// (from the shown line's from_box and to_box: during a drag of an end that is the box it would land on)
function overlay(vsj: Vsj, gui: GuiState, elements: DgElement[]): string {
    let out = ""
    const selected: DgElement[] = []
    for (const el of elements) {
        if (!vsj.canvas.selected.includes(el.id)) continue
        if (gui.typing !== null && gui.typing.id === el.id) continue   // the editor has its own outline
        selected.push(el)
    }
    const with_handles = selected.length === 1 && vsj.canvas.selected.length === 1 && vsj.tools.tool === "move" && gui.grab === null && gui.typing === null
    // the boxes to outline, each once, and the tag of each ("": none)
    const outlined = new Map<number, string>()
    for (const id of landing_boxes(vsj, gui)) outlined.set(id, "")
    if (with_handles && selected[0].type === "line") {
        for (const link of link_tags(selected[0])) outlined.set(link.id, link.tag)
    }
    for (const el of elements) {
        if (el.type !== "box") continue
        const tag = outlined.get(el.id)
        if (tag === undefined) continue
        const pad = el.width / 2 + 5
        out += `<rect class="link-target" data-id="${el.id}" x="${el.x - pad}" y="${el.y - pad}" width="${el.w + pad * 2}" height="${el.h + pad * 2}" rx="${el.radius + pad}"/>`
        if (tag === "") continue
        // a small tag above the outline's top left corner; under its bottom left one when the box is at the top of the page
        const w = Math.round(val_of(Shapes.text_block({ text: tag, size: TAG_SIZE, bold: true })).w) + 16
        const x = el.x - pad
        let y = el.y - pad - TAG_H - 4
        if (y < 2) y = el.y + el.h + pad + 4
        out += `<g class="link-tag" data-id="${el.id}"><rect x="${x}" y="${y}" width="${w}" height="${TAG_H}" rx="6"/>`
            + `<text x="${x + 8}" y="${y + TAG_H - 7.5}" font-size="${TAG_SIZE}">${esc(tag)}</text></g>`
    }
    for (const el of selected) {
        const b = val_of(Shapes.bbox({ element: el }))
        let pad = 6
        if (el.type !== "text") pad += el.width / 2
        out += `<rect class="sel-box" x="${b.x - pad}" y="${b.y - pad}" width="${b.w + pad * 2}" height="${b.h + pad * 2}" rx="4"/>`
        if (el.type === "line") {
            // its label, when one is drawn: the line's own, or the name of the file it points at
            const geom = val_of(Shapes.line_geom({ line: el }))
            if (geom.label_text !== "") {
                const l = geom.label_box
                out += `<rect class="sel-box" x="${l.x - 4}" y="${l.y - 4}" width="${l.w + 8}" height="${l.h + 8}" rx="4"/>`
            }
        }
    }
    if (with_handles) {
        const el = selected[0]
        if (el.type === "line") {
            // shift: only the ends can be taken (a control point that is being dragged already stays)
            const bending = gui.drag !== null && gui.drag.kind === "handle" && !is_line_end(gui.drag.handle)
            if (!gui.shift || bending) {
                out += `<line class="handle-guide" x1="${el.p0.x}" y1="${el.p0.y}" x2="${el.c1.x}" y2="${el.c1.y}"/>`
                out += `<line class="handle-guide" x1="${el.p3.x}" y1="${el.p3.y}" x2="${el.c2.x}" y2="${el.c2.y}"/>`
                out += `<circle class="handle ctrl" data-id="${el.id}" data-handle="c1" cx="${el.c1.x}" cy="${el.c1.y}" r="6"/>`
                out += `<circle class="handle ctrl" data-id="${el.id}" data-handle="c2" cx="${el.c2.x}" cy="${el.c2.y}" r="6"/>`
            }
            let p0_cls = "handle"
            if (el.from_box !== null) p0_cls += " on"
            let p3_cls = "handle"
            if (el.to_box !== null) p3_cls += " on"
            out += `<circle class="${p0_cls}" data-id="${el.id}" data-handle="p0" cx="${el.p0.x}" cy="${el.p0.y}" r="7"/>`
            out += `<circle class="${p3_cls}" data-id="${el.id}" data-handle="p3" cx="${el.p3.x}" cy="${el.p3.y}" r="7"/>`
        } else if (el.type === "box") {
            const corners: [string, number, number][] = [["nw", el.x, el.y], ["ne", el.x + el.w, el.y], ["sw", el.x, el.y + el.h], ["se", el.x + el.w, el.y + el.h]]
            for (const [handle, x, y] of corners) {
                out += `<rect class="handle" data-id="${el.id}" data-handle="${handle}" x="${x - 6}" y="${y - 6}" width="12" height="12" rx="2"/>`
            }
        }
    }
    if (gui.drag !== null && gui.drag.kind === "marquee" && gui.drag.moved) {
        const r = marquee_rect(gui.drag)
        out += `<rect class="marquee" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`
    }
    return out
}

function draw_canvas(vsj: Vsj, gui: GuiState) {
    const svg = part("canvas")
    const view = `0 0 ${vsj.canvas.w} ${vsj.canvas.h}`
    if (svg.getAttribute("viewBox") !== view) svg.setAttribute("viewBox", view)

    const elements = shown_elements(vsj, gui)
    // the text whose editor is open is left out: the editor is drawn in its place
    let hide: number | null = null
    if (gui.typing !== null && gui.typing.id !== null) hide = gui.typing.id
    const diagram = val_of(Render.page_svg({ elements, targets: true, paper: null, hide, hide_label: null }))
    let html = `<rect class="page-shadow" x="0" y="3" width="${vsj.canvas.w}" height="${vsj.canvas.h}"/>`
    html += `<g id="diagram">${diagram}</g>`
    html += `<g id="overlay">${overlay(vsj, gui, elements.filter(el => el.id !== NEW_ID))}</g>`
    set_html(svg, html)

    let cls = `stage inset tool-${vsj.tools.tool}`
    if (gui.grab !== null) cls += " grabbing"
    if (gui.box_select_next) cls += " box-select"
    const stage = part("stage")
    if (stage.className !== cls) stage.className = cls
}

// the editor over the canvas: a textarea placed where the text is (or will be), in its size, weight and color
function draw_text_editor(vsj: Vsj, gui: GuiState) {
    const editor = part("text-editor") as HTMLTextAreaElement
    const typing = gui.typing
    if (typing === null) {
        if (!editor.hidden) editor.hidden = true
        return
    }
    let size = TEXT_SIZE
    let bold = true
    let color = vsj.palette.current
    if (typing.id !== null) {
        const el = vsj.canvas.elements[typing.id]
        if (el !== undefined && el.type === "text") {
            size = el.size
            bold = el.bold
            color = el.color
        }
    }
    const matrix = (part("canvas") as unknown as SVGSVGElement).getScreenCTM()
    if (matrix === null) return
    const stage = part("stage").getBoundingClientRect()
    const scale = matrix.a
    let text = typing.text
    if (text === "") text = " "
    const block = val_of(Shapes.text_block({ text, size, bold }))
    if (editor.hidden) editor.hidden = false
    if (editor.value !== typing.text) editor.value = typing.text
    editor.style.left = `${matrix.e + typing.x * scale - stage.left}px`
    editor.style.top = `${matrix.f + typing.y * scale - stage.top}px`
    editor.style.width = `${(block.w + size) * scale}px`
    editor.style.height = `${block.h * scale}px`
    editor.style.fontSize = `${size * scale}px`
    if (bold) editor.style.fontWeight = "700"
    else editor.style.fontWeight = "400"
    editor.style.color = color   // the text's own color: document data
}

// -- dialogs -- //
// <left>: what stands apart from the two, on the left (the color dialog's Remove)
function dialog_buttons(confirm: string, danger: boolean, left: string = ""): string {
    let cls = "btn btn-primary btn-small"
    if (danger) cls = "btn btn-danger btn-small"
    return `<div class="dialog-buttons">${left}<button class="btn btn-secondary btn-small" data-cmd="dlg-cancel">Cancel ${badge("dlg-cancel", false)}</button>`
        + `<button class="${cls}" data-cmd="dlg-confirm">${confirm} ${badge("dlg-confirm", false)}</button></div>`
}

function draw_dialog(vsj: Vsj, gui: GuiState) {
    const back = part("dialog-back")
    const box = part("dialog")
    const dialog = gui.dialog
    if (dialog === null) {
        if (!back.hidden) back.hidden = true
        set_html(box, "")
        return
    }
    // the shell depends only on the kind, so typing in its input does not replace the input
    let shell = ""
    if (dialog.kind === "save") {
        shell = `<span class="label">save as</span><input id="dialog-input" class="input" spellcheck="false">`
            + `<span id="dialog-hint" class="hint mono"></span>` + dialog_buttons("Save", false)
    } else if (dialog.kind === "open") {
        shell = `<span class="label">open diagram</span><input id="dialog-input" class="input" placeholder="filter" spellcheck="false">`
            + `<div id="dialog-list" class="dlist inset"></div><span class="hint mono">${esc(vsj.diagrams.dir)}</span>` + dialog_buttons("Open", false)
    } else if (dialog.kind === "label") {
        shell = `<span class="label">line label</span><input id="dialog-input" class="input" placeholder="no label" spellcheck="false">`
            + `<span class="hint">left empty, the line has no label of its own</span>` + dialog_buttons("Set", false)
    } else if (dialog.kind === "file") {
        // what a path that is not absolute is taken from: the folder of the diagram's file, the diagrams' folder before it has one
        let base = "the diagrams folder"
        if (vsj.file.path !== null) base = `<span class="mono">${esc(vsj.file.path.slice(0, Math.max(1, vsj.file.path.lastIndexOf("/"))))}</span>`
        else if (vsj.diagrams.dir !== "") base = `<span class="mono">${esc(vsj.diagrams.dir)}</span>`
        shell = `<span class="label">file the line points at</span><input id="dialog-input" class="input" placeholder="no file" spellcheck="false">`
            + `<span class="hint">a path: absolute, from ~, or from ${base}. Left empty: no file</span>` + dialog_buttons("Set", false)
    } else if (dialog.kind === "color") {
        // a new color (index null), or the palette's swatch <index>: that one can also be removed, unless it is the only color
        let title = "add color"
        let confirm = "Add"
        let remove = ""
        if (dialog.index !== null) {
            title = `edit color ${dialog.index + 1}`
            confirm = "Set"
            if (vsj.palette.colors.length > 1) remove = `<button id="color-remove" class="btn btn-danger btn-small" data-cmd="dlg-remove" title="take this color out of the palette">Remove</button><span class="spacer"></span>`
        }
        shell = `<span class="label">${title}</span>`
            + `<div class="color-row"><span id="color-preview" class="swatch color-preview"></span>`
            + `<input id="dialog-input" class="input" placeholder="#rrggbb" spellcheck="false">`
            + `<input id="color-well" class="color-well" type="color" title="pick the color"></div>`
            + `<label class="color-alpha"><span class="label">alpha</span><input id="color-alpha" type="range" min="0" max="100" step="1"><span id="color-alpha-value" class="mono"></span></label>`
            + `<span id="dialog-hint" class="hint"></span>` + dialog_buttons(confirm, false, remove)
    } else {
        let what = "open another diagram"
        if (dialog.then === "new") what = "start a new diagram"
        shell = `<span class="label">unsaved changes</span><span id="dialog-text">Discard the unsaved changes and ${what}?</span>` + dialog_buttons("Discard", true)
    }
    if (back.hidden) back.hidden = false
    const rebuilt = set_html(box, shell)

    const input = document.getElementById("dialog-input") as HTMLInputElement | null
    if (input !== null) {
        let value = dialog.filter
        if (dialog.kind === "save" || dialog.kind === "label" || dialog.kind === "file" || dialog.kind === "color") value = dialog.name
        if (input.value !== value) input.value = value
        if (rebuilt) {
            input.focus()
            input.select()
        }
    }
    if (dialog.kind === "save") {
        // saving onto a name that is there replaces that file (as v1 did): say so before it happens
        let hint = vsj.diagrams.dir
        const name = dialog.name.trim()
        if (vsj.diagrams.files.some(f => f.name === name) && name !== vsj.file.name) hint = `replaces ${name}.json in ${vsj.diagrams.dir}`
        set_html(part("dialog-hint"), esc(hint))
    }
    // what cannot be sent is said, and the button shows it
    let box_cls = "panel dialog"
    if (dialog.kind === "color") {
        // the text is the value: the preview (over the checker, so alpha shows), the color well and the slider show it
        const hex = typed_hex(dialog.name)
        const preview = part("color-preview")
        const well = part("color-well") as HTMLInputElement
        const slider = part("color-alpha") as HTMLInputElement
        let hint = "what is drawn keeps its color: a swatch is for what is drawn next"
        if (dialog.index === null) hint = "it goes last in the palette, and is the color in hand"
        if (hex === null) {
            box_cls += " invalid"
            hint = "not a color yet: #rrggbb, or #rrggbbaa with alpha"
            if (preview.style.getPropertyValue("--c") !== "transparent") preview.style.setProperty("--c", "transparent")
        } else {
            // a color is document data: written into the markup as a swatch's is
            if (preview.style.getPropertyValue("--c") !== hex) preview.style.setProperty("--c", hex)
            if (well.value !== hex.slice(0, 7)) well.value = hex.slice(0, 7)
            const percent = String(alpha_percent(hex))
            if (slider.value !== percent) slider.value = percent
        }
        set_html(part("color-alpha-value"), `${esc(slider.value)}%`)
        set_html(part("dialog-hint"), esc(hint))
    }
    if (box.className !== box_cls) box.className = box_cls
    if (dialog.kind === "open") {
        const files = dialog_files(vsj, dialog)
        let rows = ""
        for (let i = 0; i < files.length; i++) {
            let cls = "drow"
            if (i === dialog.cursor) cls += " cur"
            rows += `<div class="${cls}" data-file="${i}"><span>${esc(files[i].name)}</span><span class="when">${esc(new Date(files[i].mtime).toLocaleString())}</span></div>`
        }
        if (files.length === 0) rows = `<span class="hint">no diagrams</span>`
        const list = part("dialog-list")
        if (set_html(list, rows)) {
            const current = list.querySelector(".drow.cur")
            if (current !== null) current.scrollIntoView({ block: "nearest" })
        }
    }
}

// -- keybinds, status, toasts -- //
// the keys that work now: a column per context from the current one up to the top, as v1's pane. A key that a
// context further down has taken or unbound stays in its column, dimmed. `moltenkey` itself gets no column (as in
// molten-key's own command pane): its one key, C-?, is on the status bar
function draw_keybinds(gui: GuiState) {
    const pane = part("keybinds")
    if (!gui.keybinds_open) {
        if (!pane.hidden) pane.hidden = true
        return
    }
    const context = get_context()
    let html = ""
    if (context !== null) {
        const live = bindings_of(context)
        for (const ctx of path_of(context)) {
            if (ctx === MOLTENKEY) continue
            // one row per command, with all its keys
            const rows: { command: string, combos: string[], dim: boolean }[] = []
            for (const group of groups_of(ctx)) {
                for (const b of group) {
                    let row = rows.find(r => r.command === b.command)
                    if (row === undefined) {
                        row = { command: b.command, combos: [], dim: true }
                        rows.push(row)
                    }
                    row.combos.push(b.key_combo)
                    if (live.some(l => l.key_combo === b.key_combo && l.from === ctx)) row.dim = false
                }
            }
            if (rows.length === 0) continue
            html += `<div class="kb-col"><span class="label">${esc(ctx)}</span>`
            for (const row of rows) {
                let cls = "kb-row"
                if (row.dim) cls += " dim"
                const keys = row.combos.map(chord_text).join(" ")
                html += `<div class="${cls}"><span class="badge">${esc(keys)}</span><span>${esc(descriptions[row.command] ?? row.command)}</span></div>`
            }
            html += `</div>`
        }
    }
    set_html(pane, html)
    if (pane.hidden) pane.hidden = false
}

// a key of the hint: the key cap of <command> as the page's badges show it, then a plain verb; "" when no key fires it here
function keyed(command: string, verb: string): string {
    const cap = badge(command, false)
    if (cap === "") return ""
    return `${cap} ${esc(verb)}`
}

// the key hint: the keys of what is selected or going on, so they are not forgotten (specs/gui.ts, move_selection).
// One place, the first thing after the context chip
function key_hint(vsj: Vsj, gui: GuiState, context: string): string {
    if (context === "grab") {
        let axis = ""
        if (gui.grab !== null && gui.grab.axis !== null) axis = ` (${gui.grab.axis} axis)`
        return esc(`grab${axis} · x/y constrain · click/RET confirm · right-click/ESC cancel`)
    } else if (context === "text-edit") {
        return "RET done · S-RET new line · ESC done"
    } else if (context === "dialog") {
        return ""
    } else if (gui.box_select_next) {
        return "drag to box-select"
    }
    if (vsj.tools.tool !== "move" || vsj.canvas.selected.length === 0) return ""
    const keys: string[] = []
    if (context === "line") {
        // Shift is held, not pressed, so no button can carry its cap: it is lit while it is down
        let shift_cls = "badge"
        if (gui.shift) shift_cls += " on"
        const swing = `<span class="${shift_cls}">Shift</span> swing: drag an end`
        if (gui.shift) {
            keys.push(swing, keyed("straighten-line", "straighten"))
        } else {
            const line = selected_line(vsj)
            keys.push(keyed("grab", "move"), keyed("delete", "delete"), keyed("edit-label", "edit label"), keyed("edit-file", "set file"))
            if (line !== null && line.file !== null) keys.push(keyed("open-file", "open file"))
            keys.push(keyed("straighten-line", "straighten"), swing)
        }
    } else {
        keys.push(keyed("grab", "move"), keyed("delete", "delete"))
        if (vsj.canvas.selected.length === 1) {
            const el = vsj.canvas.elements[vsj.canvas.selected[0]]
            if (el !== undefined && el.type === "text") keys.push(keyed("edit-text", "edit text"))
        }
    }
    return keys.filter(k => k !== "").join(` <span class="sep">·</span> `)
}

// the status bar: the key context, the key hint, then tool, count selected, last key. Narrow, the hint gives way last
function draw_status(vsj: Vsj, gui: GuiState) {
    const context = get_context() ?? ""
    let key = "(no input)"
    if (gui.last_key !== null) {
        let command = `<span class="chip na">NA</span>`
        if (gui.last_key.command !== null) command = esc(gui.last_key.command)
        key = `<span class="badge">${esc(chord_text(gui.last_key.combo))}</span> → ${command}`
    }
    let html = `<span id="status-context" class="chip ctx-${esc(context)}">${esc(context)}</span>`
    html += `<span id="status-hint">${key_hint(vsj, gui, context)}</span>`
    html += `<span id="status-tool" class="status-rest">tool: ${esc(vsj.tools.tool)}</span>`
    html += `<span id="status-selected" class="status-rest">${vsj.canvas.selected.length} selected</span>`
    html += `<span id="status-key" class="status-rest">${key}</span>`
    html += `<span class="spacer"></span>`
    html += `<span class="status-rest">${badge("molten-toggle-pane", false)} keybinds</span>`
    set_html(part("status"), html)
}

function draw_toasts(gui: GuiState) {
    let html = ""
    for (const toast of gui.toasts) {
        let cls = "toast"
        if (toast.kind === "done") cls += " done"
        else if (toast.kind === "danger") cls += " danger"
        html += `<div class="${cls}" data-toast="${toast.key}">${esc(toast.text)}</div>`
    }
    set_html(part("toasts"), html)
}

// the whole page. The molten-key context must be set (from guiState) before this: the key caps are read from it
export function draw(vsj: Vsj, gui: GuiState) {
    const root = document.documentElement
    if (root.dataset.theme !== gui.theme) root.dataset.theme = gui.theme
    draw_header(vsj)
    draw_strip(vsj)
    draw_palette(vsj)
    draw_tools(vsj)
    draw_canvas(vsj, gui)
    draw_text_editor(vsj, gui)
    draw_dialog(vsj, gui)
    draw_keybinds(gui)
    draw_status(vsj, gui)
    draw_toasts(gui)
}
