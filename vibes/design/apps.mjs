// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: the input of draw.mjs for the design page of diagrammer v2. not reviewed by weston (the five answers on it are his, 09-Dec). `node draw.mjs apps.mjs index.html`
const above = `
<div class="notes">
<div class="note"><h5>the 5 questions <span class="tag">decided 09-Dec</span></h5><ol>
<li><span class="q">Arrows follow their boxes: yes.</span> An end that is on a box moves with it; a free end stays free.</li>
<li><span class="q">The page is plain TS, no frontend CE, no fsj: yes.</span> One guiState object, one draw(vsj, guiState), real molten-key. <span>Its draw code is a copy of five stateless backend modules, put into the page's script when it is built; drawing never calls the backend.</span></li>
<li><span class="q">Frontend state = any gesture in progress: yes.</span> Drags, text being typed, an open dialog, the color editor's sliders. The backend hears one event when it ends.</li>
<li><span class="q">Selection kept out of undo: no.</span> Every undo step records the selection, and undo puts it back. Selecting is a step of its own, as in Blender; a click that changes nothing is not. <span>What follows (claude's calls): Selection moved under Diagram; showing another snapshot is a step too, because the selection belongs to the snapshot shown; neither makes the file dirty. Tool, color in hand, clipboard and file path are never undone.</span></li>
<li><span class="q">Explicit Save plus a recovery file: yes.</span> v1's localStorage autosave becomes the recovery file (+1).</li>
</ol></div>
<div class="note"><h5>build order</h5><table>
<tr><td><em class="inc i0">core</em></td><td>17 modules. Draw, select, move, resize and delete the four element kinds; tools; colors in hand; snapshots; <b>undo / redo</b>; new, open (v1 files too), save. To be approved before anything else is built.</td></tr>
<tr><td><em class="inc i1">+1</em></td><td>the rest of v1: edit pane (Props), labels, kickback, nudge, copy / paste / duplicate (Clipboard), palette editing, snapshot rename and delete, the recovery file, molten-key's command pane.</td></tr>
<tr><td><em class="inc i1">+2</em></td><td><b>box-to-box</b>: Links keeps from_box / to_box right on every change.</td></tr>
<tr><td><em class="inc i1">+3</em></td><td><b>image export</b> (SVG, PNG) and <b>lines that point at a file</b> (shift-click the label: emacs). No new module.</td></tr>
<tr><td><em class="inc i1">+4</em></td><td>the <b>Llm surface</b> on ce: Llm, Outline.</td></tr>
</table></div>
</div>`
const below = `
<div class="notes">
<div class="note"><h5>features by category (what decided the modules)</h5><table>
<tr><td>the document</td><td><code>Doc</code> over <code>Elements</code> <code>Snapshots</code> <code>Palette</code>; <code>Props</code> (which properties), <code>Links</code> (line ends and boxes)</td></tr>
<tr><td>geometry, drawing</td><td><code>Shapes</code> <code>Bezier</code> <code>TextMetrics</code> <code>Color</code> <code>Render</code>: stateless; the page is built with a copy</td></tr>
<tr><td>steps and the file</td><td><code>Diagram</code> over <code>Selection</code> <code>History</code> <code>Format</code> <code>Fixture</code></td></tr>
<tr><td>a person's session</td><td><code>Gui</code> over <code>Vsj</code> <code>Tools</code> <code>Clipboard</code></td></tr>
<tr><td>an LLM's session</td><td><code>Llm</code> over <code>Outline</code></td></tr>
<tr><td>the outside world</td><td><code>external.ts</code>: write, list, png, emacs (sender and receiver). Reading is <code>Fixture</code>: path + hash</td></tr>
<tr><td>the page</td><td>keys (molten-key), <code>guiState</code>, <code>draw</code>, glue</td></tr>
</table></div>
<div class="note"><h5>how it runs</h5><ul>
<li><b>An event</b>: the page sends what a finished gesture did (<code>POST /events/move_selection</code>); the server calls <code>Gui.move_selection</code> then <code>Gui.get_pending_diff</code> in its own process and answers the patch. One event that changes the diagram or the selection is one undo step.</li>
<li><b>Open</b> is your fixture pattern: <code>load_diagram(diagram_fixture, hash)</code>. The server (or the LLM, with <code>sha256sum</code>) gives the path and hash; <code>Fixture</code> reads the file and refuses another content. Tests start the same way from <code>backend/fixtures/</code>.</li>
<li><b>The log</b>: the server writes every call to <code>app/logs/&lt;time&gt;.ces</code>; it replays with <code>ceb --test backend --script</code>.</li>
<li><b>An LLM</b> uses a ce instance of the same CE with only <code>Llm</code> callable, never while the window is in use. Both load the file and save it.</li>
<li>Port <b>3122</b>, a Chrome app window; <code>start.sh</code> at the repo root is re-pointed from the prototype when the core is approved.</li>
</ul></div>
</div>
<p>All decisions, one line each: <code>vibes/DESIGN_CALLS.md</code>. Specs: <code>vibes/backend/specs/</code> (core) and <code>vibes/backend/full/specs/</code> (everything).</p>`
export default [{
    name: "diagrammer v2", dir: "diagrammer/vibes",
    note: "A design: nothing here is built. Two surfaces, Gui and Llm, over one Diagram, where every change of the document or the selection is one undo step. The backend holds the document, the selection, the history and the tool; the page holds only a gesture in progress and sends one event when it ends. The web server calls the modules in its own process.",
    left_out: "tests; the page's files beyond its four parts; the copy the LLM's ce instance has of the same modules (drawn once: the two never run together).",
    above, below,
    processes: [[
        { name: "page (Chrome app window)", glue: [
            { id: "main.ts", at: "top", says: "keys and mouse in, events out, holds the vsj" },
            { id: "guiState", at: "top", says: "one object: the gesture in progress" },
            { id: "draw", at: "top", says: "draw(vsj, guiState): svg and panels, with its own copy of the draw modules" },
            { id: "molten-key", at: "top", says: "MoltenKey, Organizer, command pane" },
        ] },
        { name: "web server (node, port 3122)  ·  for an LLM: a ce instance of the same CE", ce: { id: "backend", dir: "backend/full", stack: true,
            order: ["Gui", "Llm", "Diagram", "Doc", "Render", "Shapes", "Vsj", "Tools", "Elements", "Selection", "Fixture", "Bezier", "Color", "Outline"],
            says: {
            Gui: "the page's verbs: one event per finished gesture",
            Llm: "an LLM's verbs: boxes and arrows",
            Vsj: "what the page can draw",
            Selection: "what is selected; recorded with every step",
            Tools: "tool and color in hand",
            Clipboard: "what was copied",
            Diagram: "document + selection: every change is one undo step; knows its file",
            Outline: "a snapshot as boxes and arrows",
            Doc: "the document and its rules",
            History: "undo / redo: a row of whole steps",
            Format: "the file format; reads v1",
            Fixture: "reads a JSON file by path + hash",
            Render: "elements to SVG: thumbnails, export",
            Elements: "the elements of every snapshot",
            Snapshots: "the row of snapshots",
            Palette: "the colors",
            Props: "which properties an element has",
            Links: "line ends on boxes",
            Shapes: "where things are; moving, resizing",
            Color: "hex, alpha, OKLCH",
            Bezier: "curve math",
            TextMetrics: "text widths from a table",
        } }, glue: [
            { id: "server.ts", at: "top", says: "http, calls Gui in-process, logs a .ces, hashes a file to open" },
            { id: "LLM through ce", at: "top", says: "its own instance; never while the window is used" },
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
        ["backend.Llm", "external.ts", "call", ""],
        ["backend.Fixture", "diagrams/*.json", "io", "reads"],
        ["external.ts", "diagrams/*.json", "io", ""],
        ["external.ts", "headless chrome", "io", ""],
        ["external.ts", "emacs", "io", "opens file"],
        ["backend.Vsj", "main.ts", "peer", "vsj copy"],
        ["backend.Render", "draw", "bundle", "copied in at build time"],
    ],
}]
