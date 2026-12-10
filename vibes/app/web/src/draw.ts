// created: 2026-12-09, last_edited: 2026-12-10, author: claude
// note: not reviewed by weston. draw(vsj, guiState): the whole page from the two things it has. Nothing else
// writes the DOM. Each part builds its markup as a string and touches the DOM only when the string has changed,
// so a draw on every mouse move costs little and a button is never replaced between its press and its click.
// The canvas is Render.page_svg (the page's copy of the backend's module) of the vsj's elements with the gesture
// in progress laid over them (gesture.ts), then the application's overlay: selection boxes, handles, the marquee.
// Layout and looks are v1's (prototype main.js, app.css); a key cap is shown on a control while its key is live.
// +5: the edit pane on the right of the canvas (Shapes.fields of the selected elements), the color dialog's four
// sliders, the dialog that renames a snapshot. 09-Dec (weston): the × that deletes the snapshot shown, and the
// keybind list in titled sections.
// +6 (weston: "I want to be able to associate a file to a snapshot as well (similar to the files on lines rn)"): a
// thumbnail shows the name of the file its snapshot points at (a click opens it), the one shown has "+ file" or a
// pencil (S-f), and the dialog snapshot-file. +7 (weston: "also make shift-d duplicate like the prototype"): a grab
// of copies draws them, selected, where the originals stay; the key hint names S-d.
import { Render, Shapes, TEXT_SIZE, val_of } from "./backend.ts"
import type { Vsj, DgElement, DiagramFileInfo, Field } from "./backend.ts"
import { combos_for, chord_text, get_context, path_of, bindings_of } from "../molten-key/command_pane/keys.ts"
import type { Binding } from "../molten-key/command_pane/keys.ts"
import { MOLTENKEY } from "../molten-key/command_pane/default_bindings.ts"
import type { GuiState, Dialog } from "./gui_state.ts"
import { shown_elements, landing_boxes, marquee_rect, selected_line, is_line_end, link_tags, typed_hex, NEW_ID, SLIDERS, SLIDER_RANGE, slider_value, slider_track, first_ghost_id } from "./gesture.ts"
import { descriptions, keybind_sections } from "./commands.ts"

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
const ICON_PENCIL = `<svg viewBox="0 0 12 12" width="10" height="10"><path d="M8 1.8l2.2 2.2-6 6H2V7.8z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>`

// the last part of a path: what follows its last "/", the whole of it when nothing does
function last_part(file: string): string {
    const parts = file.split("/")
    const last = parts[parts.length - 1]
    if (last === "") return file
    return last
}

// the row under a thumbnail's name (+6): the name of the file its snapshot points at, a link; for the snapshot
// shown also the button of its dialog (S-f): "+ file" while it points at none, a pencil beside the name once it
// does. The row is there for every thumbnail, empty or not, so the strip keeps its height
function snap_file_row(id: number, file: string | null, shown: boolean): string {
    let html = `<div class="snap-file-row">`
    if (file !== null) {
        html += `<span class="snap-file" data-snap-file="${id}" title="${esc(file)} · click to open">${esc(last_part(file))}</span>`
    }
    if (shown) {
        let cls = "snap-file-btn"
        let text = "+ file"
        let title = "point this snapshot at a file"
        if (file !== null) {
            cls += " edit"
            text = ICON_PENCIL
            title = "the file this snapshot points at"
        }
        html += `<button class="${cls}" data-cmd="edit-snapshot-file" title="${title}">${text}</button>${badge("edit-snapshot-file", false)}`
    }
    html += `</div>`
    return html
}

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
        // the snapshot shown can be deleted while it is not the last one: an × with its key cap beside it
        if (i === at && order.length > 1) {
            html += `<button class="snap-del" data-cmd="delete-snapshot" title="delete this snapshot (undo brings it back)">×${badge("delete-snapshot", true)}</button>`
        }
        html += `<svg viewBox="0 0 ${vsj.canvas.w} ${vsj.canvas.h}">${snap.svg}</svg>`
        html += `<div class="snap-name" title="${esc(snap.name)} · double-click to rename">${esc(snap.name)}</div>`
        html += snap_file_row(id, snap.file ?? null, i === at)
        html += `</div>`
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
    // a grab of copies (+7): the copies are what is selected once it is confirmed, so they have the boxes
    let ghost_from: number | null = null
    if (gui.grab !== null && gui.grab.copies) ghost_from = first_ghost_id(vsj)
    for (const el of elements) {
        if (ghost_from !== null) {
            if (el.id >= ghost_from) selected.push(el)
            continue
        }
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
            // the four edges' handles (10-Dec weston: "edge grabbers instead of just corner grabbers"), then the corners.
            // An edge's handle is a bar just outside it, so a press on the box's border still moves the box
            const mx = el.x + el.w / 2
            const my = el.y + el.h / 2
            const out_by = el.width / 2 + 7
            const edges: [string, number, number, number, number][] = [
                ["n", mx, el.y - out_by, 20, 7], ["s", mx, el.y + el.h + out_by, 20, 7], ["w", el.x - out_by, my, 7, 20], ["e", el.x + el.w + out_by, my, 7, 20],
            ]
            for (const [handle, x, y, w, h] of edges) {
                out += `<rect class="handle edge ${handle}" data-id="${el.id}" data-handle="${handle}" x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="2"/>`
            }
            const corners: [string, number, number][] = [["nw", el.x, el.y], ["ne", el.x + el.w, el.y], ["sw", el.x, el.y + el.h], ["se", el.x + el.w, el.y + el.h]]
            for (const [handle, x, y] of corners) {
                out += `<rect class="handle corner ${handle}" data-id="${el.id}" data-handle="${handle}" x="${x - 6}" y="${y - 6}" width="12" height="12" rx="2"/>`
            }
        }
    }
    // a scale (s, +8): a dashed guide from the middle it is about to the mouse, as Blender draws it
    if (gui.grab !== null && gui.grab.scale) {
        const c = gui.grab.center
        out += `<line class="handle-guide" x1="${c.x}" y1="${c.y}" x2="${gui.mouse.x}" y2="${gui.mouse.y}"/>`
        out += `<circle class="handle ctrl" cx="${c.x}" cy="${c.y}" r="4" pointer-events="none"/>`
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


// -- the edit pane (+5) -- //
// the properties every selected element has (Shapes.fields), one control each, in a column on the right of the
// canvas that is always there (so the canvas keeps its size); the panel only while something is selected. What is
// typed into one of its fields is guiState (gui.pane) until it is committed: the input keeps it, draw does not
// write over it
export function selected_fields(vsj: Vsj): Field[] {
    const elements: DgElement[] = []
    for (const id of vsj.canvas.selected) {
        const el = vsj.canvas.elements[id]
        if (el !== undefined) elements.push(el)
    }
    return val_of(Shapes.fields({ elements }))
}

// what a field's input shows of its value: "" when mixed or no file
export function field_text(field: Field): string {
    if (field.mixed || field.value === null) return ""
    return String(field.value)
}

// the key that edits <prop>: kickback k; with one line selected label TAB and file f
const FIELD_KEYS: Record<string, string> = { kickback: "toggle-kickback", label: "edit-label", file: "edit-file" }

function field_control(vsj: Vsj, field: Field): string {
    let html = ""
    if (field.kind === "color") {
        html += `<div class="pane-swatches">`
        let found = false
        for (const color of vsj.palette.colors) {
            let cls = "swatch pane-swatch"
            if (!field.mixed && color === field.value && !found) {
                cls += " cur"
                found = true
            }
            // a swatch's color is document data, as in the palette
            html += `<button class="${cls}" style="--c:${esc(color)}" data-value="${esc(color)}" title="${esc(color)}"></button>`
        }
        html += `</div>`
        if (field.mixed) html += `<span class="pane-note">mixed</span>`
        else if (!found && typeof field.value === "string") html += `<span class="pane-note mono">${esc(field.value)}</span>`
    } else if (field.kind === "number") {
        let minus = "icon-btn step"
        let plus = "icon-btn step"
        const value = field.value
        if (field.mixed || typeof value !== "number" || (field.min !== null && value <= field.min)) minus += " off"
        if (field.mixed || typeof value !== "number" || (field.max !== null && value >= field.max)) plus += " off"
        let placeholder = ""
        if (field.mixed) placeholder = "mixed"
        html += `<div class="pane-number"><button class="${minus}" data-step="-1" title="one less">−</button>`
            + `<input class="input" type="text" inputmode="decimal" data-input="${field.prop}" placeholder="${placeholder}" spellcheck="false">`
            + `<button class="${plus}" data-step="1" title="one more">+</button></div>`
    } else if (field.kind === "enum") {
        html += `<div class="pane-enum">`
        for (const option of field.options) {
            let cls = "pane-option"
            if (!field.mixed && field.value === option) cls += " on"
            html += `<button class="${cls}" data-value="${esc(option)}">${esc(option)}</button>`
        }
        html += `</div>`
    } else if (field.kind === "bool") {
        let cls = "toggle"
        let title = "off"
        if (field.mixed) {
            cls += " mixed"
            title = "mixed"
        } else if (field.value === true) {
            cls += " on"
            title = "on"
        }
        html += `<button class="${cls}" title="${title}"><span class="knob"></span></button>`
    } else {
        let placeholder = "no label"
        let cls = "input"
        if (field.kind === "path") {
            placeholder = "no file"
            cls += " mono"
        }
        if (field.mixed) placeholder = "mixed"
        html += `<input class="${cls}" type="text" data-input="${field.prop}" placeholder="${placeholder}" spellcheck="false">`
    }
    return html
}

function draw_pane(vsj: Vsj, gui: GuiState) {
    const column = part("editpane")
    const count = vsj.canvas.selected.length
    if (count === 0) {
        set_html(column, "")
        return
    }
    const fields = selected_fields(vsj)
    let title = `${count} elements`
    if (count === 1) {
        const el = vsj.canvas.elements[vsj.canvas.selected[0]]
        if (el !== undefined) title = el.type
    }
    // the shell (title and which fields) apart from each field's head and control, so a key cap that comes or goes
    // with the key context (it changes as a field is typed in) does not replace the field
    let html = `<div class="panel pane"><div class="pane-title">${esc(title)}</div>`
    for (const field of fields) {
        html += `<div class="field" data-prop="${field.prop}"><div class="field-head"></div><div class="field-control"></div></div>`
    }
    html += `</div>`
    set_html(column, html)
    for (const field of fields) {
        const el = column.querySelector(`.field[data-prop="${field.prop}"]`)
        if (el === null) continue
        let key = ""
        const command = FIELD_KEYS[field.prop]
        if (command !== undefined) key = badge(command, false)
        set_html(el.children[0], `<span class="label">${field.prop}</span>${key}`)
        set_html(el.children[1], field_control(vsj, field))
    }
    // the fields' text: the vsj's value, except in the one being typed in
    for (const field of fields) {
        const input = column.querySelector(`input[data-input="${field.prop}"]`) as HTMLInputElement | null
        if (input === null) continue
        if (gui.pane !== null && gui.pane.prop === field.prop) {
            if (input.value !== gui.pane.text) input.value = gui.pane.text
            continue
        }
        const text = field_text(field)
        if (input.value !== text) input.value = text
    }
}

// -- dialogs -- //
// <left>: what stands apart from the two, on the left (the color dialog's Remove)
function dialog_buttons(confirm: string, danger: boolean, left: string = ""): string {
    let cls = "btn btn-primary btn-small"
    if (danger) cls = "btn btn-danger btn-small"
    return `<div class="dialog-buttons">${left}<button class="btn btn-secondary btn-small" data-cmd="dlg-cancel">Cancel ${badge("dlg-cancel", false)}</button>`
        + `<button class="${cls}" data-cmd="dlg-confirm">${confirm} ${badge("dlg-confirm", false)}</button></div>`
}

// what a path a line or a snapshot points at that is not absolute is taken from, as markup: the folder of the
// diagram's file, the diagrams' folder before it has one
function pointed_base(vsj: Vsj): string {
    if (vsj.file.path !== null) return `<span class="mono">${esc(vsj.file.path.slice(0, Math.max(1, vsj.file.path.lastIndexOf("/"))))}</span>`
    if (vsj.diagrams.dir !== "") return `<span class="mono">${esc(vsj.diagrams.dir)}</span>`
    return "the diagrams folder"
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
        shell = `<span class="label">file the line points at</span><input id="dialog-input" class="input" placeholder="no file" spellcheck="false">`
            + `<span class="hint">a path: absolute, from ~, or from ${pointed_base(vsj)}. Left empty: no file</span>` + dialog_buttons("Set", false)
    } else if (dialog.kind === "snapshot-file") {
        shell = `<span class="label">file this snapshot points at</span><input id="dialog-input" class="input" placeholder="no file" spellcheck="false">`
            + `<span class="hint">a path: absolute, from ~, or from ${pointed_base(vsj)}. Left empty: no file</span>` + dialog_buttons("Set", false)
    } else if (dialog.kind === "snapshot") {
        shell = `<span class="label">snapshot name</span><input id="dialog-input" class="input" spellcheck="false">`
            + `<span class="hint">a new snapshot is still named snapshot_&lt;n&gt;</span>` + dialog_buttons("Rename", false)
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
            + `<input id="dialog-input" class="input" placeholder="#rrggbb" spellcheck="false"></div>`
        // the brainstorm's four sliders: hue, luminosity, chroma, alpha
        for (const which of SLIDERS) {
            const r = SLIDER_RANGE[which]
            shell += `<label class="color-slider"><span class="label">${which}</span>`
                + `<input id="color-${which}" type="range" min="0" max="${r.max}" step="${r.step}"><span id="color-${which}-value" class="mono"></span></label>`
        }
        shell += `<span id="dialog-hint" class="hint"></span>` + dialog_buttons(confirm, false, remove)
    } else {
        let what = "open another diagram"
        if (dialog.then === "new") what = "start a new diagram"
        if (dialog.then === "file") what = `open ${esc(dialog.name)}`
        shell = `<span class="label">unsaved changes</span><span id="dialog-text">Discard the unsaved changes and ${what}?</span>` + dialog_buttons("Discard", true)
    }
    if (back.hidden) back.hidden = false
    const rebuilt = set_html(box, shell)

    const input = document.getElementById("dialog-input") as HTMLInputElement | null
    if (input !== null) {
        let value = dialog.filter
        if (dialog.kind !== "open") value = dialog.name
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
        // the text is the value: the preview (over the checker, so alpha shows) and the four sliders show it
        const hex = typed_hex(dialog.name)
        const preview = part("color-preview")
        let hint = "what is drawn keeps its color: a swatch is for what is drawn next"
        if (dialog.index === null) hint = "it goes last in the palette, and is the color in hand"
        if (dialog.clipped) hint = "chroma lowered to fit sRGB"
        if (hex === null) {
            box_cls += " invalid"
            hint = "not a color yet: #rrggbb, or #rrggbbaa with alpha"
            if (preview.style.getPropertyValue("--c") !== "transparent") preview.style.setProperty("--c", "transparent")
        } else if (preview.style.getPropertyValue("--c") !== hex) {
            // a color is document data: written into the markup as a swatch's is
            preview.style.setProperty("--c", hex)
        }
        const oklch = dialog.oklch
        for (const which of SLIDERS) {
            const slider = part(`color-${which}`) as HTMLInputElement
            if (oklch !== null) {
                // the browser keeps a range's value on its step: what it shows is that
                const value = String(slider_value(oklch, which))
                if (slider.dataset.set !== value) {
                    slider.value = value
                    slider.dataset.set = value
                }
                const track = slider_track(oklch, which)
                if (slider.dataset.track !== track) {
                    slider.style.background = track
                    slider.dataset.track = track
                }
            }
            let shown = slider.value
            if (which === "alpha") shown += "%"
            else if (which === "hue") shown += "°"
            set_html(part(`color-${which}-value`), esc(shown))
        }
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
// the keys that work now, in titled sections (commands.ts, keybind_sections): file, tools, select, edit, colors,
// snapshots, line, view / help. A section shows its commands' keys in every context from the current one up to the
// top, one row per command with all its keys; a key that a context further down has taken stays, dimmed. What no
// section names is shown under its context's name (grab, a dialog). `moltenkey` itself is left out (as in
// molten-key's own command pane): its one key, C-?, is on the status bar
type KbRow = { command: string, combos: string[], dim: boolean }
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
        // each live context's own keys, in the order bound
        const own: [string, Binding[]][] = path_of(context).filter(ctx => ctx !== MOLTENKEY)
            .map(ctx => [ctx, bindings_of(ctx).filter(b => b.from === ctx)])
        const rows_of = (commands: string[]): KbRow[] => {
            const rows: KbRow[] = []
            for (const command of commands) {
                for (const [ctx, bindings] of own) {
                    for (const b of bindings) {
                        if (b.command !== command) continue
                        let row = rows.find(r => r.command === command)
                        if (row === undefined) {
                            row = { command, combos: [], dim: true }
                            rows.push(row)
                        }
                        row.combos.push(b.key_combo)
                        if (live.some(l => l.key_combo === b.key_combo && l.from === ctx)) row.dim = false
                    }
                }
            }
            return rows
        }
        const sections = keybind_sections.map(section => ({ title: section.title, rows: rows_of(section.commands) }))
        const named = keybind_sections.flatMap(section => section.commands)
        for (const [ctx, bindings] of own) {
            const rest = bindings.map(b => b.command).filter((c, i, all) => !named.includes(c) && all.indexOf(c) === i)
            sections.push({ title: ctx, rows: rows_of(rest) })
        }
        for (const section of sections) {
            if (section.rows.length === 0) continue
            html += `<div class="kb-sec"><span class="label">${esc(section.title)}</span>`
            for (const row of section.rows) {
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
        // a grab of copies (S-d) says so: what it confirms is a duplicate
        let what = "grab"
        if (gui.grab !== null && gui.grab.copies) what = "grab copies"
        if (gui.grab !== null && gui.grab.scale) what = "scale"
        return esc(`${what}${axis} · x/y constrain · click/RET confirm · right-click/ESC cancel`)
    } else if (context === "text-edit") {
        return "RET done · S-RET new line · ESC done"
    } else if (context === "dialog") {
        return ""
    } else if (context === "pane") {
        return "RET set · ESC put back"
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
            keys.push(keyed("grab", "move"), keyed("scale", "scale"), keyed("duplicate", "duplicate"), keyed("delete", "delete"), keyed("edit-label", "edit label"), keyed("edit-file", "set file"))
            if (line !== null && line.file !== null) keys.push(keyed("open-file", "open file"))
            keys.push(keyed("straighten-line", "straighten"), swing)
        }
    } else {
        keys.push(keyed("grab", "move"), keyed("scale", "scale"), keyed("duplicate", "duplicate"), keyed("delete", "delete"))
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
    draw_pane(vsj, gui)
    draw_text_editor(vsj, gui)
    draw_dialog(vsj, gui)
    draw_keybinds(gui)
    draw_status(vsj, gui)
    draw_toasts(gui)
}
