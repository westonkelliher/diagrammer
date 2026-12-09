// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: the input of draw.mjs for the design page of diagrammer v2. not reviewed by weston (the five answers on it are his, 09-Dec). `node draw.mjs apps.mjs index.html`
// note: 09-Dec redrawn for vibes/TODO_reduce_modules.md: core 17 -> 10 modules, full 22 -> 12
// note: 09-Dec +1 dropped by weston; +2 (box-to-box lines) designed: vibes/TODO_plus2_links.md
// note: 09-Dec +2 built; +3 (export, lines pointing at files, and weston's asks of that day) designed: vibes/TODO_plus3_export.md
// note: 09-Dec +3 built; a follow-up of five asks designed (nearest border, from / to shown, key hint, Shift+S, palette editing): vibes/TODO_followup_attach_hotkeys.md. No module added
// note: 09-Dec the follow-up built; +4 (the Llm surface, and dg) designed: vibes/TODO_plus4_llm.md
// note: 09-Dec +4 built; +5 (weston's brainstorm as a requirement: edit pane, kickback toggle, label moved, snapshot renamed, four OKLCH sliders) designed: vibes/TODO_plus5_brainstorm.md. No module added
const above = `
<div class="notes">
<div class="note"><h5>the 5 questions <span class="tag">decided 09-Dec</span></h5><ol>
<li><span class="q">Arrows follow their boxes: yes.</span> An end that is on a box moves with it; a free end stays free. <span>This is +2, in the note beside.</span></li>
<li><span class="q">The page is plain TS, no frontend CE, no fsj: yes.</span> One guiState object, one draw(vsj, guiState), real molten-key. <span>Its draw code is a copy of the backend's stateless draw code (Render, Shapes, Bezier, the color helper), put into the page's script when it is built; drawing never calls the backend.</span></li>
<li><span class="q">Frontend state = any gesture in progress: yes.</span> Drags, text being typed, an open dialog, the color editor's sliders. The backend hears one event when it ends.</li>
<li><span class="q">Selection kept out of undo: no.</span> Every undo step records the selection, and undo puts it back. Selecting is a step of its own, as in Blender; a click that changes nothing is not. <span>What follows (claude's calls): Selection moved under Diagram; showing another snapshot is a step too, because the selection belongs to the snapshot shown; neither makes the file dirty. Tool, color in hand, clipboard and file path are never undone.</span></li>
<li><span class="q">Explicit Save plus a recovery file: yes.</span> <span>The recovery file was part of +1, which is dropped: unsaved work lives in the server's memory until it is saved.</span></li>
</ol></div>
<div class="note"><h5>build order</h5><table>
<tr><td><em class="inc i0">core</em></td><td><b>Built, approved 09-Dec.</b> 10 modules. Draw, select, move, resize and delete the four element kinds; tools; colors in hand; snapshots; <b>undo / redo</b>; new, open (v1 files too), save.</td></tr>
<tr><td><em class="inc ix">+1</em></td><td><b>Dropped 09-Dec</b> ("we don't need v1 parity"): edit pane, labels, kickback, nudge, copy / paste, snapshot rename and delete, the recovery file. It stays in <code>full/specs</code>, marked, and is never built. <span>Palette editing was here too: the follow-up pulls it back in.</span></td></tr>
<tr><td><em class="inc i0">+2</em></td><td><b>box-to-box. Built 09-Dec</b>, to be approved. One new module, <code>Links</code>.</td></tr>
<tr><td><em class="inc i0">+3</em></td><td><b>image export</b>, <b>lines that point at a file</b>, chevron head, Shift whole-line drag, ten colors. <b>Built 09-Dec</b>, to be approved. No new module.</td></tr>
<tr><td><em class="inc i0">follow-up</em></td><td>Five asks of 09-Dec (the note below). <b>Built 09-Dec</b>, to be approved. No new module.</td></tr>
<tr><td><em class="inc i0">+4</em></td><td>the <b>Llm surface</b> on ce (the note below). <b>Built 09-Dec</b>, to be approved; the root <code>start.sh</code> points at v2.</td></tr>
<tr><td><em class="inc i1">+5</em></td><td><b>weston's brainstorm</b> as a requirement (the note below): the edit pane, the kickback toggle, a label moved, a snapshot renamed, the four color sliders. Designed and tested 09-Dec; not built. No new module.</td></tr>
</table></div>
<div class="note"><h5>+2 box-to-box <span class="tag">built 09-Dec</span></h5>
<svg class="sketch" viewBox="0 0 660 120" role="img" aria-label="a line on two boxes; the first box moved and the line's end went along; the first box deleted and the end is free">
<g><rect class="sb" x="10" y="20" width="60" height="34"/><rect class="sb" x="140" y="20" width="60" height="34"/><path class="sl" d="M70 37 L134 37"/><path class="sh" d="M140 37 l-9 -5 v10 z"/><circle class="son" cx="70" cy="37" r="4"/><circle class="son" cx="140" cy="37" r="4"/><text x="10" y="108">on two boxes</text></g>
<g transform="translate(225 0)"><rect class="sg" x="10" y="20" width="60" height="34"/><rect class="sb" x="10" y="56" width="60" height="34"/><rect class="sb" x="140" y="20" width="60" height="34"/><path class="sl" d="M70 73 C100 73 110 37 134 37"/><path class="sh" d="M140 37 l-9 -5 v10 z"/><circle class="son" cx="70" cy="73" r="4"/><circle class="son" cx="140" cy="37" r="4"/><text x="10" y="108">the box moved: its end went along</text></g>
<g transform="translate(450 0)"><rect class="sg" x="10" y="20" width="60" height="34"/><rect class="sb" x="140" y="20" width="60" height="34"/><path class="sl" d="M70 37 L134 37"/><path class="sh" d="M140 37 l-9 -5 v10 z"/><circle class="soff" cx="70" cy="37" r="4"/><circle class="son" cx="140" cy="37" r="4"/><text x="10" y="108">the box deleted: the end is free</text></g>
</svg>
<table>
<tr><td>on a box</td><td>An end is on the box whose <b>border is nearest</b>, within 24px, measured the same from inside and outside (the follow-up; it was the topmost box whose rect, grown by 12px, holds it). It is looked up when the user puts it somewhere: the line drawn, the end let go, the line moved without that box.</td></tr>
<tr><td>follows</td><td>The box moved: the end and its control point shift with it. The box resized: the end keeps its place along the edge. The lines that followed are part of the box's step: <b>one undo</b> takes both back.</td></tr>
<tr><td>stays</td><td>An end on a box stays on it when another box's border comes nearer, until the user moves that end or the box is deleted.</td></tr>
<tr><td>free ends</td><td>A free end is never in reach of a box: a box drawn, moved or resized to within 24px of it takes it. The box deleted: the line stays where it is, on the box that end is still in reach of, or free.</td></tr>
<tr><td>snapshots</td><td>A snapshot's lines are on that snapshot's boxes; a copied snapshot keeps them.</td></tr>
<tr><td>the file</td><td><code>from_box</code>, <code>to_box</code> on the line, after <code>label_off</code>. <b>Still version 2.</b> A v1 file and a file the core saved open as before and get them on the way in; saved again, they have them.</td></tr>
<tr><td>the shape</td><td><code>Links</code> (stateless: <code>box_at</code>, <code>linked</code>, <code>followed</code>) under <code>Doc</code>, which keeps the lines right inside its verbs; <code>Doc.link_free_ends</code> for a load. <b>No new Gui event, no change of the vsj's shape.</b> The page bundles <code>Links</code> to draw a drag.</td></tr>
</table></div>
<div class="note"><h5>+3 export, files, and five asks <span class="tag">built 09-Dec</span></h5>
<svg class="sketch" viewBox="0 0 660 120" role="img" aria-label="the arrow head as it was, a filled triangle, and as it is, an open chevron; a line whose underlined label is the file it points at; a line swung by one end with Shift held">
<g><path class="sl" d="M10 30 L62 30"/><path class="sh" d="M72 30 l-14 -7 v14 z"/><path class="sl" d="M110 30 L170 30 M158 18 L170 30 L158 42" stroke-linecap="round" stroke-linejoin="round"/><text x="10" y="62">was</text><text x="110" y="62">the head now: as the line tool's icon</text><text x="10" y="108">its edge in the paper's color runs under all of it</text></g>
<g transform="translate(300 0)"><rect class="sb" x="10" y="14" width="44" height="34"/><path class="sl" d="M54 31 L150 31 M140 21 L150 31 L140 41" stroke-linecap="round" stroke-linejoin="round"/><rect class="sg" x="74" y="50" width="62" height="18"/><text x="82" y="63" text-decoration="underline">api.ts</text><text x="10" y="108">points at a file: shift-click opens it</text></g>
<g transform="translate(490 0)"><path class="sg" d="M14 78 C50 40 90 90 130 60"/><path class="sl" d="M14 78 C18 30 78 50 70 6"/><circle class="son" cx="14" cy="78" r="4"/><circle class="soff" cx="70" cy="6" r="4"/><text x="10" y="108">Shift: the whole line by one end</text></g>
</svg>
<table>
<tr><td>export</td><td><b>PNG</b> and <b>SVG</b> buttons beside Save (C-e, C-S-e): the snapshot shown, the <b>whole page</b> (1600 x 900, so every snapshot is in the same frame), on the paper the canvas shows. Written to <code>diagrams/exports/&lt;diagram&gt;.&lt;snapshot&gt;.png</code>, replaced on the next export; a toast says where. The SVG keeps text as text with DM Sans inside it; the PNG is that SVG through headless chrome. No new dependency.</td></tr>
<tr><td>a line's file</td><td><code>file</code> on the line, after <code>to_box</code>. <b>Still version 2</b>; older files read as before. The label is underlined, and is the file's name when the line has no label. Shift-click it, or <code>o</code>: emacs in a new terminal. Paths: absolute, <code>~</code>, or from the diagram's directory.</td></tr>
<tr><td>setting them</td><td>Keys and a one-field dialog, no pane: <code>TAB</code> or a double click on a line for its label, <code>f</code> for its file. Each is one undo step.</td></tr>
<tr><td>from +1</td><td>Only <code>set_prop</code> / <code>prop_fits</code> (the table of what a property takes). No edit pane, no <code>Field</code>, no label dragging (+5 brings those back). +4 passes the same <code>set_prop</code> up to an LLM.</td></tr>
<tr><td>arrow head</td><td>An <b>open chevron</b>, two barbs 45 degrees off the line with round ends, stroke as wide as the line; the tip is the line's end. The kickback arrow the same. Everywhere a line is drawn, exports too. No file change.</td></tr>
<tr><td>its edge</td><td>The edge in the paper's color runs to the head and under all of it (it stopped short, and the head had none). A dashed line ends in a whole dash at the head.</td></tr>
<tr><td>Shift</td><td>One line selected and Shift down: only its two end handles. Dragging one stretches and swings the whole line about the other end: <b>one undo step</b>. The status bar says so while a line is selected.</td></tr>
<tr><td>colors</td><td>A new diagram starts with <b>ten</b> (it was black and white), one per color key. A saved file keeps its own.</td></tr>
<tr><td>one decimal</td><td>Every coordinate the backend works out is rounded to 0.1: no <code>762.8333333333334</code> in a file.</td></tr>
<tr><td>the shape</td><td>No new module. <code>Shapes.line_geom</code> gives all of a line's drawing (head, stroke, dashes, edge), <code>Shapes.swung</code> the Shift drag; <code>Render.document_svg</code>; <code>Diagram.set_prop</code>, <code>swing_line</code>, <code>export_svg</code>; six Gui events, two sends (<code>export_picture</code>, <code>open_file</code>).</td></tr>
</table></div>
<div class="note"><h5>follow-up: five asks <span class="tag">built 09-Dec</span></h5>
<svg class="sketch" viewBox="0 0 660 120" role="img" aria-label="an end deep inside a frame is free; an end near a small box's border inside the frame is on the small box; a selected line with its from and to boxes outlined and tagged">
<g><rect class="sb" x="10" y="10" width="180" height="76"/><path class="sl" d="M214 48 L106 48 M116 38 L106 48 L116 58" stroke-linecap="round" stroke-linejoin="round"/><circle class="soff" cx="100" cy="48" r="4"/><text x="10" y="108">deep inside a frame: free</text></g>
<g transform="translate(225 0)"><rect class="sb" x="10" y="10" width="180" height="76"/><rect class="sb" x="40" y="30" width="56" height="36"/><path class="sl" d="M214 48 L104 48 M114 38 L104 48 L114 58" stroke-linecap="round" stroke-linejoin="round"/><circle class="son" cx="98" cy="48" r="4"/><text x="10" y="108">nearest border wins: the small box</text></g>
<g transform="translate(450 0)"><rect class="sb" x="10" y="30" width="50" height="34"/><rect class="sb" x="140" y="30" width="50" height="34"/><rect class="sg" x="5" y="25" width="60" height="44"/><rect class="sg" x="135" y="25" width="60" height="44"/><path class="sl" d="M60 47 L134 47 M124 37 L134 47 L124 57" stroke-linecap="round" stroke-linejoin="round"/><text x="5" y="20">from</text><text x="135" y="20">to</text><text x="10" y="108">selected: its two boxes are shown</text></g>
</svg>
<table>
<tr><td>attach</td><td>weston: being <i>in</i> a box is irrelevant. <code>Links.box_at</code> alone changed: the <b>nearest border within 24px</b> (straight distance; equally near: the topmost). Deep inside a frame an end is free. When an end is looked up, that it sticks, following, snapshots, loading: all as they were. A stored link is still trusted: old files open as saved.</td></tr>
<tr><td>resize</td><td>Unchanged. An end on the border stays on it, one outside keeps its distance; one inside keeps its place in proportion, so a box that grows can leave it deeper than 24px: it is on its box all the same.</td></tr>
<tr><td>from / to</td><td>One line selected: the box of each end is outlined as a landing box is and tagged "from" / "to". The page's, from <code>from_box</code> / <code>to_box</code>: no new state.</td></tr>
<tr><td>key hint</td><td>First in the status bar, beside the context chip, bigger (13px in a 32px bar): every key a badge and a plain verb. Anything selected: <code>g</code> move, <code>x</code> delete; then a line's or a text's own keys.</td></tr>
<tr><td>Shift+S</td><td>Straightens the selected line: its control points as a line just drawn has them. Ends, boxes, label, file kept. <b>One undo step</b>, none when it is straight already. <code>Doc</code> / <code>Diagram</code> / <code>Gui.straighten_line</code>.</td></tr>
<tr><td>palette</td><td>From the dropped +1, only <code>add_color</code>, <code>change_color</code>, <code>remove_color</code> (<code>Doc</code>, <code>Diagram</code>, <code>Gui</code>): one undo step each, dirty. Never empty, no upper size. Elements keep the color they were drawn in. A "+" tile and a double click on a swatch open a color dialog (text, the browser's color well, alpha); Remove is in it. The rail shows a scrollbar when it overflows.</td></tr>
</table></div>
<div class="note"><h5>+4 the Llm surface <span class="tag">designed 09-Dec</span></h5>
<svg class="sketch" viewBox="0 0 660 120" role="img" aria-label="an LLM calls its ce instance for every verb; the command dg stands between the instance and the disk: it loads a copy of the file, writes the file, writes the picture">
<g><rect class="sb" x="10" y="20" width="70" height="34"/><text x="24" y="42">LLM</text><path class="sl" d="M80 30 L196 30 M186 22 L196 30 L186 38" stroke-linecap="round" stroke-linejoin="round"/><text x="92" y="22">ce d1 Llm.*</text><rect class="sb" x="200" y="20" width="110" height="34"/><text x="212" y="42">ce instance</text>
<path class="sl" d="M45 54 L45 84 L196 84 M186 76 L196 84 L186 92" stroke-linecap="round" stroke-linejoin="round"/><rect class="sb" x="200" y="68" width="110" height="34"/><text x="244" y="90">dg</text><path class="sg" d="M255 68 L255 54"/><text x="56" y="78">load, save, export</text></g>
<g transform="translate(330 0)"><path class="sl" d="M-20 84 L36 84 M26 76 L36 84 L26 92" stroke-linecap="round" stroke-linejoin="round"/><rect class="sb" x="40" y="68" width="120" height="34"/><text x="52" y="90">x.json, x.png</text><text x="40" y="42">the instance writes nothing:</text><text x="40" y="58">a rollback replays no write</text></g>
<g transform="translate(520 0)"><rect class="sb" x="10" y="20" width="110" height="60"/><text x="38" y="56">Server</text><text x="10" y="108">a box's text: its middle is in it</text></g>
</svg>
<table>
<tr><td>the rule</td><td>weston: <b>file-only</b>. An LLM has its own ce instance (built with <code>--expose Llm</code>), loads a file, changes it, saves it; never while a window has that file open. No live channel to the page (v3).</td></tr>
<tr><td>reading</td><td><code>describe</code>: lines of text. The snapshots and which is shown, the page and the palette, then a line per box (<code>box 3 ... in box 1: text 6 "Db"</code>), per arrow (<code>arrow 10: box 2 "API" -&gt; box 3 "Db"</code> with its label and file, or <code>-&gt; free end at 900,600</code>), per text in no box, per brush stroke. <code>elements</code> gives the whole JSON.</td></tr>
<tr><td>a box's text</td><td>A text element whose middle is in the box (of several boxes, the smallest). By place only: the model has no link between them, and a text does not move with its box, so a move names both ids.</td></tr>
<tr><td>changing</td><td><code>add_box(text, at, size)</code>: no size fits the text, no place takes the first free one (80 clear of everything); the text is centred. <code>add_text(text, at, in_box)</code>. <code>connect(from, to, label)</code>: box to box by id, straight, each end 4px off its box, on the boxes from the start. Passed up from <code>Diagram</code>: <code>move</code>, <code>resize_box</code>, <code>set_text</code>, <code>set_prop</code> (label, file, color ...), <code>set_line_point</code>, <code>remove</code>, <code>new_snapshot</code>, <code>select_snapshot</code>.</td></tr>
<tr><td>undo</td><td>None of its own: <code>ce d1 --rollback</code>. It replays the instance's log, so nothing in the log may write.</td></tr>
<tr><td><code>dg</code></td><td>The instance's outside world, a small command beside ce: <code>dg load</code> (a copy of the file that is never written again, so the log replays after a save), <code>dg describe</code>, <code>dg save</code>, <code>dg export x.png</code>. It reads <code>file_text</code> / <code>export_svg</code>, writes with <code>external.ts</code> as it is, and answers a save with <code>Llm.saved</code>, through ce, so the answer is in the log.</td></tr>
<tr><td>the window</td><td><code>Llm</code> keeps the hash its file should have; <code>dg save</code> writes nothing when the file holds something else (a window saved it) and says what to do. The other way round is not noticed: a window saves over an LLM's save.</td></tr>
<tr><td>errors</td><td>Say the next step: "no diagram yet: call Llm.new_diagram, or run dg load", "7 is not a box: Llm.describe lists the boxes", "no free place: give at".</td></tr>
<tr><td>the shape</td><td>One new module, <code>Llm</code> (12 in all), with one piece of state, the file's hash. Under it: <code>Links.route</code>, <code>Doc.connect</code> / <code>can_connect</code>, <code>Diagram.connect</code>. <b>Gui, the vsj, the server and the page do not change.</b> <code>load_element</code> is dropped.</td></tr>
</table></div>
<div class="note"><h5>+5 the brainstorm <span class="tag">designed 09-Dec</span></h5>
<svg class="sketch" viewBox="0 0 660 120" role="img" aria-label="the edit pane right of the canvas with the fields a box and a line share; a label dragged away from its line; the color dialog's four sliders">
<g><rect class="sb" x="10" y="10" width="150" height="90"/><rect class="sg" x="164" y="10" width="56" height="90"/><text x="170" y="28">color</text><text x="170" y="48">width</text><text x="170" y="68">dashed</text><text x="10" y="114">box + line: what both have</text></g>
<g transform="translate(240 0)"><path class="sl" d="M10 70 L150 70 M140 60 L150 70 L140 80" stroke-linecap="round" stroke-linejoin="round"/><rect class="sb" x="60" y="14" width="62" height="20"/><text x="68" y="29">calls</text><path class="sg" d="M110 70 L92 34"/><text x="10" y="114">the label dragged, the line not</text></g>
<g transform="translate(440 0)"><text x="10" y="22">hue</text><path class="sg" d="M90 18 H200"/><text x="10" y="44">luminosity</text><path class="sg" d="M90 40 H200"/><text x="10" y="66">chroma</text><path class="sg" d="M90 62 H200"/><text x="10" y="88">alpha</text><path class="sg" d="M90 84 H200"/><text x="10" y="114">the color dialog</text></g>
</svg>
<table>
<tr><td>the rule</td><td>weston: following <code>initial_brainstorm.txt</code> is a requirement, and so are his asks of the v1 sessions. Audit: <code>vibes/TODO_plus5_brainstorm.md</code>. Where a later call of his differs (box-to-box lines, ten colors, the off-white paper, the edge under the head), the later call stands.</td></tr>
<tr><td>edit pane</td><td>A column right of the canvas, 240px, always there (the canvas does not jump); its panel only while something is selected. One control per property that <b>every</b> selected element has (<code>Shapes.fields</code>): color always. Each control committed is <b>one undo step</b> (<code>Gui.set_prop</code>); a swatch there also takes the color in hand. The page's, drawn from the vsj's canvas: no event's answer changes.</td></tr>
<tr><td>kickback</td><td>A toggle in the pane, and <code>k</code> (v1's) for the selected lines: on, or off when all have it. <code>Gui.toggle_kickback</code>.</td></tr>
<tr><td>label</td><td>Drag a label: it moves, the line does not (<code>move_label</code>: <code>label_off</code>). One step. Shift-click and double click on it as before.</td></tr>
<tr><td>snapshots</td><td>Double click a thumbnail's name, or <code>F2</code>: a one-field dialog renames it. One step; the export's file name follows.</td></tr>
<tr><td>colors</td><td>The color dialog gets the brainstorm's <b>four sliders</b>, hue, luminosity, chroma, alpha (v1's OKLCH); the hex field stays, the browser's color well goes. The math is <code>Shapes.from_oklch</code> / <code>to_oklch</code>, so it is tested.</td></tr>
<tr><td>the shape</td><td>No new module. <code>Shapes.fields</code>, <code>from_oklch</code>, <code>to_oklch</code>; <code>Doc</code> / <code>Diagram.move_label</code>, <code>rename_snapshot</code>; four Gui events (<code>set_prop</code>, <code>toggle_kickback</code>, <code>move_label</code>, <code>rename_snapshot</code>). Not designed, to weston: pan / zoom, layers, snapping, rotate / scale.</td></tr>
</table></div>
<div class="note"><h5>fewer modules <span class="tag">09-Dec</span></h5><table>
<tr><td>rule</td><td>A module only where it is an independent piece worth testing on its own (grim GUIDE.md rule #1, softened). Core 17 → 10, full 22 → 12. No Gui event and nothing of the vsj changed.</td></tr>
<tr><td><code>Doc</code></td><td>took in <code>Elements</code>, <code>Snapshots</code>, <code>Palette</code> (it mostly forwarded to them) and <code>Props</code> (+1)</td></tr>
<tr><td><code>Gui</code></td><td>took in <code>Tools</code> (two fields) and <code>Clipboard</code> (+1)</td></tr>
<tr><td><code>Shapes</code></td><td>took in <code>TextMetrics</code> (a width table only it uses) and holds the element shapes</td></tr>
<tr><td><code>Llm</code></td><td>took in <code>Outline</code> (+4): it is <code>Llm.describe</code></td></tr>
<tr><td>helpers</td><td><code>Color</code> and <code>Fixture</code> are pure helper files (<code>modules/color.ts</code>, <code>modules/fixture.ts</code>): no state, no protos, tested through the modules that use them</td></tr>
</table></div>
</div>`
const below = `
<div class="notes">
<div class="note"><h5>features by category (what decided the modules)</h5><table>
<tr><td>the document</td><td><code>Doc</code>: page, palette, snapshots, their elements; <code>Links</code> (which box a line's end is on, +2)</td></tr>
<tr><td>geometry, drawing</td><td><code>Shapes</code> (element shapes, text widths, the edit pane's fields and the OKLCH sliders, +5) <code>Bezier</code> <code>Render</code>, the color helper: stateless; the page is built with a copy</td></tr>
<tr><td>steps and the file</td><td><code>Diagram</code> over <code>Selection</code> <code>History</code> <code>Format</code>, the fixture helper</td></tr>
<tr><td>a person's session</td><td><code>Gui</code> (tool and color in hand) over <code>Vsj</code></td></tr>
<tr><td>an LLM's session</td><td><code>Llm</code> (reads a snapshot as boxes and arrows)</td></tr>
<tr><td>the outside world</td><td><code>external.ts</code>: write, list, png, emacs (sender and receiver). Reading is the fixture helper: path + hash. For an LLM's instance: <code>dg</code>, over the same <code>external.ts</code></td></tr>
<tr><td>the page</td><td>keys (molten-key), <code>guiState</code>, <code>draw</code>, glue</td></tr>
</table></div>
<div class="note"><h5>how it runs</h5><ul>
<li><b>An event</b>: the page sends what a finished gesture did (<code>POST /events/move_selection</code>); the server calls <code>Gui.move_selection</code> then <code>Gui.get_pending_diff</code> in its own process and answers the patch. One event that changes the diagram or the selection is one undo step.</li>
<li><b>Open</b> is your fixture pattern: <code>load_diagram(diagram_fixture, hash)</code>. The server (or <code>dg load</code>, for an LLM) gives the path and hash; the fixture helper (<code>modules/fixture.ts</code>) reads the file and refuses another content. Tests start the same way from <code>backend/fixtures/</code>.</li>
<li><b>The log</b>: the server writes every call to <code>app/logs/&lt;time&gt;.ces</code>; it replays with <code>ceb --test backend --script</code>.</li>
<li><b>An LLM</b> uses a ce instance of the same CE with only <code>Llm</code> callable, never while a window has the file open. Both load the file and save it; the instance's disk work is <code>dg</code>'s (<code>vibes/LLM_USAGE.md</code>).</li>
<li>Port <b>3122</b>, a Chrome app window; <code>start.sh</code> at the repo root is re-pointed from the prototype at the cutover, after +4.</li>
</ul></div>
</div>
<p>All decisions, one line each: <code>vibes/DESIGN_CALLS.md</code>. Specs: <code>vibes/backend/specs/</code> (what is built or being built: core + 2 + 3 + 4 + 5) and <code>vibes/backend/full/specs/</code> (everything).</p>`
export default [{
    name: "diagrammer v2", dir: "diagrammer/vibes",
    note: "The core is built and approved; +2, +3, the follow-up of five asks and +4 (Llm, for an LLM on ce) are built, to be approved; +5 (weston's brainstorm as a requirement: edit pane, kickback toggle, labels moved, snapshots renamed, four color sliders) is designed and tested, not built. Two surfaces, Gui and Llm, over one Diagram, where every change of the document or the selection is one undo step. The backend holds the document, the selection, the history and the tool; the page holds only a gesture in progress and sends one event when it ends. The web server calls the modules in its own process.",
    left_out: "tests; the page's files beyond its four parts; the copy the LLM's ce instance has of the same modules (drawn once: the two never run together).",
    above, below,
    processes: [[
        { name: "page (Chrome app window)", glue: [
            { id: "main.ts", at: "top", says: "keys and mouse in, events out, holds the vsj" },
            { id: "guiState", at: "top", says: "one object: the gesture in progress" },
            { id: "draw", at: "top", says: "draw(vsj, guiState): svg and panels, with its own copy of the draw modules" },
            { id: "molten-key", at: "top", says: "MoltenKey, Organizer, command pane" },
        ] },
        { name: "web server (node, port 3122)  ·  for an LLM: a ce instance of the same CE", ce: { id: "backend", dir: "backend/full",
            order: ["Gui", "Llm", "Vsj", "Diagram", "Doc", "Selection", "History", "Format", "Render", "Links", "Shapes", "Bezier"],
            says: {
            Gui: "the page's verbs: one event per finished gesture; tool and color in hand",
            Llm: "an LLM's verbs: boxes and arrows",
            Vsj: "what the page can draw",
            Diagram: "document + selection: every change is one undo step; knows its file",
            Selection: "what is selected; recorded with every step",
            History: "undo / redo: a row of whole steps",
            Format: "the file format; reads v1",
            Doc: "the document: page, palette, snapshots, their elements",
            Render: "elements to SVG: thumbnails, export",
            Links: "which box a line's end is on; where it follows to",
            Shapes: "what an element is and where; moving, resizing; text widths; the edit pane's fields, OKLCH (+5)",
            Bezier: "curve math",
        } }, glue: [
            { id: "server.ts", at: "top", says: "http, calls Gui in-process, logs a .ces, hashes a file to open" },
            { id: "LLM through ce", at: "top", says: "its own instance; never while a window has the file open" },
            { id: "dg", at: "bottom", says: "an LLM's instance and the disk: load a copy, save, export" },
            { id: "fixture.ts", at: "bottom", says: "pure helper: reads a JSON file by path + hash" },
            { id: "color.ts", at: "bottom", says: "pure helper: hex, alpha. Used by Doc, Render and the page (no arrows drawn)" },
            { id: "external.ts", at: "bottom", says: "writes, lists, png, emacs" },
        ] },
    ]],
    outside: [{ id: "diagrams/*.json", at: "bottom" }, { id: "headless chrome", at: "bottom", says: "svg to png" }, { id: "emacs", at: "bottom", says: "gnome-terminal, tmux" }],
    links: [
        ["main.ts", "guiState", "call", ""],
        ["main.ts", "draw", "call", ""],
        ["main.ts", "molten-key", "call", "key to command"],
        ["main.ts", "server.ts", "rpc", "POST /events/*, patch back"],
        ["server.ts", "backend.Gui", "call", "events"],
        ["LLM through ce", "backend.Llm", "ce", "Llm.*"],
        ["backend.Gui", "external.ts", "call", "sends, receives"],
        ["dg", "backend.Llm", "ce", "file_text, export_svg, saved"],
        ["dg", "external.ts", "call", "write, png"],
        ["backend.Diagram", "fixture.ts", "call", "read(path, hash)"],
        ["fixture.ts", "diagrams/*.json", "io", "reads"],
        ["external.ts", "diagrams/*.json", "io", ""],
        ["external.ts", "headless chrome", "io", ""],
        ["external.ts", "emacs", "io", "opens file"],
        ["backend.Vsj", "main.ts", "peer", "vsj copy"],
        ["backend.Render", "draw", "bundle", "copied in at build time"],
        ["backend.Links", "guiState", "bundle", "copied in: a drag takes its arrows along"],
        ["backend.Shapes", "draw", "bundle", "copied in: the edit pane's fields, the color sliders (+5)"],
    ],
}]
