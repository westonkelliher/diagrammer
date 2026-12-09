// created: 2026-12-09, last_edited: 2026-12-09, author: claude
// note: a copy of ~/dev/vibes/module-hierarchy/draw.mjs (its prompt: ~/prompts/module-hierarchy.md), changed for a design that is not built:
//   a module whose spec starts with "// +incN" is of a later increment (a badge on its card); app.above and app.below are html put round the diagram; no warning for a missing implementation
// node draw.mjs apps.mjs index.html   the input's format: the top of ~/dev/vibes/module-hierarchy/examples.mjs
// Writes cards in rows; page.html routes the arrows between them in the browser.
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"

const [input, output] = process.argv.slice(2)
if (!input || !output) { console.error("usage: node draw.mjs <apps.mjs> <out.html>"); process.exit(2) }
const apps = (await import(pathToFileURL(path.resolve(input)).href)).default

const here = import.meta.dirname
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])
const pascal = f => f.replace(/^_/, "").replace(/\.ts$/, "").split("_").map(w => w[0].toUpperCase() + w.slice(1)).join("")
const same = (a, b) => a.length === b.length && a.every(x => b.includes(x))

// a CE's modules, keyed by PascalCased file stem, as ce does
function readCe(label, dir, modules = "modules") {
    const mods = new Map()
    for (const f of fs.readdirSync(path.join(dir, "specs")).filter(f => f.endsWith(".ts")).sort()) {
        const src = fs.readFileSync(path.join(dir, "specs", f), "utf8")
        const id = pascal(f)
        const named = [...src.matchAll(/^\s*\/\* @child (\S+) (\S+) \*\//gm)].map(m => [m[1], pascal(path.basename(m[2]))])
        const children = named.map(n => n[1])
        // `@expose Child.proto ...`: the protos it passes up, by child
        const exposes = new Map()
        for (const [, list] of src.matchAll(/^\s*\/\* @expose ([^*]+?)\s*\*\//gm)) for (const x of list.split(/\s+/)) {
            const [c, proto] = x.split("."), child = named.find(n => n[0] === c)?.[1]
            if (!child || !proto) { console.warn(`${label}: ${id} has @expose ${x}, which names no child's proto`); continue }
            exposes.set(child, [...(exposes.get(child) ?? []), proto])
        }
        mods.set(id, { id, file: f, children, exposes, parents: [], inc: +(src.match(/^\/\/ \+inc(\d)/)?.[1] ?? 0),
            name: src.match(/^\/\*{4} (.+?) \*{4}\//m)?.[1] ?? id,
            desc: src.match(/\/\* \.description: ([\s\S]*?)\*\//)?.[1].trim() ?? "" })
        const impl = path.join(dir, modules, "_" + f)
        if (!fs.existsSync(impl)) continue   // a design: nothing is built
        // a set: `ceb --gen` imports a child once more for its pass-throughs
        const imports = [...new Set([...fs.readFileSync(impl, "utf8").matchAll(/import\s*\{[^}]*\b_module\b[^}]*\}\s*from\s*["']([^"']+)/g)].map(m => pascal(path.basename(m[1]).replace(/\.js$/, ".ts"))))]
        if (!same(children, imports)) console.warn(`${label}: ${id} spec [${children}] impl [${imports}]`)
    }
    // db state (grim DB_STATE.md): the tables a module owns
    for (const m of mods.values()) {
        const impl = path.join(dir, modules, "_" + m.file), src = fs.existsSync(impl) ? fs.readFileSync(impl, "utf8").replace(/\/\/.*$/gm, "").replace(/"(\\.|[^"\\])*"|`[^`]*`/g, '""') : ""
        m.tables = [...(src.match(/export const _tables[^=]*=\s*\{([^}]*)\}/)?.[1] ?? "").matchAll(/(\w+)\s*:/g)].map(t => t[1])
    }
    for (const m of mods.values()) for (const c of m.children) {
        if (!mods.has(c)) throw new Error(`${label}: ${m.id} has unknown child ${c}`)
        mods.get(c).parents.push(m.id)
    }
    return mods
}

const nodes = {}, edges = {}   // id -> what the page shows about it
const sections = apps.map((app, a) => {
    const root = path.join(os.homedir(), "dev", app.dir)
    const ids = new Map()      // a module: "<ce id>.<Module>"; glue and outside: their id
    const linked = new Set(app.links.flatMap(l => l.slice(0, 2)))
    let count = 0
    const edge = (from, to, kind, label, extra = {}) => {
        for (const r of [from, to]) if (!ids.has(r)) throw new Error(`${app.name}: no node ${r}`)
        edges[`e${a}_${count++}`] = { app: a, from: ids.get(from), to: ids.get(to), kind, label, ...extra }
    }
    // parts: [{name, says}], one unless the card is a stack of leaves
    const card = (ref, cls, parts, desc, also = [], exposed = []) => {
        if (ids.has(ref)) throw new Error(`${app.name}: two nodes named ${ref}`)
        const id = `n${a}_${ids.size}`
        ids.set(ref, id); nodes[id] = { name: parts.map(p => p.name).join(", "), desc }
        return `<div class="card ${cls}" id="${id}">${parts.map(p => `<b>${esc(p.name)}${p.inc === undefined ? "" : `<em class="inc i${p.inc}">${p.inc ? "+" + p.inc : "core"}</em>`}</b>${p.says ? `<span>${esc(p.says)}</span>` : ""}`).join("")}${exposed.length ? `<i>exposed from ${exposed.map(esc).join(", ")}</i>` : ""}${also.length ? `<i>also ${also.map(esc).join(", ")}</i>` : ""}</div>`
    }
    const row = cards => cards.length ? `<div class="row">${cards.join("")}</div>` : ""
    const later = []
    const ces = new Map()      // every CE's modules, by the CE's id
    const readAll = ps => ps.forEach(p => Array.isArray(p) ? readAll(p) : p.ce && ces.set(p.ce.id, readCe(`${app.name} ${p.ce.id}`, path.join(root, p.ce.dir), p.ce.modules)))
    readAll(app.processes)
    // non-grim code that calls a CE's top modules and some below them: an arrow to the top ones, the rest named on its card
    const topOf = r => { const [c, m] = r.split("."); const x = ces.get(c)?.get(m); return x && { ce: c, top: x.parents.length === 0, name: x.name } }
    const deep = ([from, to, kind]) => (kind === "ce" || kind === "call") && !topOf(from) && topOf(to) && !topOf(to).top
        && app.links.some(l => l[0] === from && (l[2] === "ce" || l[2] === "call") && topOf(l[1])?.ce === topOf(to).ce && topOf(l[1]).top)
    const below = l => deep(l) && app.links.filter(x => x[0] === l[0] && deep(x)).length > 1     // a single one keeps its arrow

    function drawCe(ce) {
        const mods = ces.get(ce.id)
        const ref = m => `${ce.id}.${m}`, says = ce.says ?? {}
        for (const k of Object.keys(says)) if (!mods.has(k)) throw new Error(`${app.name}: says names ${k}, which is no module of ${ce.id}`)
        const leaf = m => m.children.length === 0 && m.parents.length > 0
        // what m reaches through a child already (a lint error since @expose): no arrow of its own, named on the card instead
        const under = new Map()
        const reach = id => { if (!under.has(id)) under.set(id, new Set(mods.get(id).children.flatMap(c => [c, ...reach(c)]))); return under.get(id) }
        const direct = m => m.children.filter(c => !m.children.some(o => o !== c && reach(o).has(c)))
        // a box is a card: a module, or (stack) a parent's own leaves with no link of their own
        const boxOf = new Map()
        for (const m of mods.values()) {
            const own = ce.stack ? m.children.filter(c => leaf(mods.get(c)) && mods.get(c).parents.length === 1 && !linked.has(ref(c))) : []
            if (own.length > 1) { const b = { id: `${m.id}/leaves`, mods: own }; own.forEach(c => boxOf.set(c, b)) }
        }
        for (const m of mods.values()) if (!boxOf.has(m.id)) boxOf.set(m.id, { id: m.id, mods: [m.id] })
        const boxes = [...new Set(boxOf.values())]
        for (const b of boxes) {
            b.kids = b.mods.length > 1 ? [] : [...new Set(direct(mods.get(b.id)).map(c => boxOf.get(c)))]
            b.also = b.mods.length > 1 ? [] : mods.get(b.id).children.filter(c => !direct(mods.get(b.id)).includes(c))
            b.ups = []
            if (b.also.length) console.warn(`${app.name} ${ce.id}: ${b.id} has a @child it reaches through another: ${b.also} (ceb --lint)`)
        }
        for (const b of boxes) for (const k of b.kids) k.ups.push(b)
        // rows: roots first, then by the longest way down from a root, leaves last
        const depth = b => b.depth ??= b.ups.length ? 1 + Math.max(...b.ups.map(depth)) : 0
        boxes.forEach(depth)
        const last = Math.max(...boxes.map(b => b.depth))
        const rows = Array.from({ length: last + 1 }, () => [])
        for (const b of boxes) rows[b.ups.length && !b.kids.length ? last : b.depth].push(b)
        // order in a row: near what it connects to; ce.order wins
        const place = () => rows.forEach(r => r.forEach((b, i) => { b.x = (i + 1) / (r.length + 1) }))
        const rank = b => { const i = (ce.order ?? []).indexOf(b.mods[0]); return i < 0 ? null : i }
        place()
        for (let k = 0; k < 24; k++) for (const r of k % 2 ? [...rows].reverse() : rows) {
            for (const b of r) { const n = k % 2 ? b.kids : b.ups; b.want = n.length ? n.reduce((s, x) => s + x.x, 0) / n.length : b.x }
            r.sort((p, q) => rank(p) !== null && rank(q) !== null ? rank(p) - rank(q) : p.want - q.want)
            place()
        }
        const owners = [...mods.values()].filter(m => m.tables.length), dbId = ce.db ?? `${ce.id === "ce" ? "" : ce.id + " "}db`
        const html = rows.map(r => row(r.map(b => {
            const ms = b.mods.map(x => mods.get(x))
            return card(ref(b.id), ms[0].parents.length > 1 ? "shared" : "module", ms.map(m => ({ name: m.name, says: says[m.id], inc: m.inc })),
                ms.map(m => (ms.length > 1 ? m.name + ": " : "") + [...m.exposes].map(([c, ps]) => `exposed from ${mods.get(c).name}: ${ps.join(", ")}\n`).join("") + m.desc).join("\n"),
                b.also.map(c => mods.get(c).name), ms.flatMap(m => [...m.exposes.keys()]).map(c => mods.get(c).name))
        }))).join("")
        later.push(() => {
            for (const b of boxes) {
                for (const k of b.kids) edge(ref(b.id), ref(k.id), "child", "")
                for (const x of b.mods) if (mods.get(x).tables.length) edge(ref(b.id), dbId, "db", mods.get(x).tables.join(", "))
                for (const c of b.also) edge(ref(b.id), ref(boxOf.get(c).id), "child", "", { also: true })
            }
        })
        const db = owners.length ? row([card(dbId, "db", [{ name: dbId, says: `${owners.flatMap(m => m.tables).length} tables` }], owners.map(m => `${m.name} owns ${m.tables.join(", ")}`).join("\n"))]) : ""
        return { html: `<div class="ce"><h4>CE${ce.id === "ce" ? "" : " · " + esc(ce.id)}</h4>${html}</div>${db}`, width: Math.max(...rows.map(r => r.length)) }
    }
    function drawProcess(p) {
        const glue = at => (p.glue ?? []).filter(g => g.at === at).map(g => card(g.id, "glue", [{ name: g.id, says: g.says }], `non-grim code, in: ${p.name}`, app.links.filter(l => l[0] === g.id && below(l)).map(l => topOf(l[1]).name)))
        const top = glue("top"), ce = p.ce ? drawCe(p.ce) : { html: "", width: 1 }, bottom = glue("bottom")
        const width = Math.max(ce.width, top.length, bottom.length)
        return { html: `<div class="process" style="flex-grow: ${width}"><h3>${esc(p.name)}</h3>${row(top)}${ce.html}${row(bottom)}</div>`, width }
    }
    // an array is a row of parts, an array in it a column, one in that a row, ...
    function drawParts(parts, dir) {
        const drawn = parts.map(p => Array.isArray(p) ? drawParts(p, dir === "across" ? "down" : "across") : drawProcess(p))
        const width = dir === "across" ? drawn.reduce((s, d) => s + d.width, 0) : Math.max(...drawn.map(d => d.width))
        return { html: `<div class="${dir}" style="flex-grow: ${width}">${drawn.map(d => d.html).join("")}</div>`, width }
    }
    const outside = at => row((app.outside ?? []).filter(o => o.at === at).map(o => card(o.id, o.db ? "db" : "outside", [{ name: o.id, says: o.says }], "outside the app's code")))
    const body = outside("top") + drawParts(app.processes, "across").html + outside("bottom")
    later.forEach(f => f())
    for (const [from, to, kind, label, ...evidence] of app.links) {
        for (let k = 0; k < evidence.length; k += 2) {
            const [file, text] = evidence.slice(k)
            if (!fs.readFileSync(path.join(root, file), "utf8").includes(text)) throw new Error(`${app.name}: ${from} -> ${to}: ${file} no longer has ${text}`)
        }
        edge(from, to, kind, label, { both: evidence.length > 2, also: below([from, to, kind]) || undefined })
    }
    console.log(`${app.name}: ${ids.size} cards, ${count} relations`)
    return `<section id="s${a}"><h2>${esc(app.name)} <span class="path">~/dev/${esc(app.dir)}</span></h2><p>${esc(app.note)}</p>${app.left_out ? `<p>Left out: ${esc(app.left_out)}</p>` : ""}${app.above ?? ""}<div class="scroll"><div class="graph" data-app="${a}">${body}</div></div>${app.below ?? ""}</section>`
})

const html = fs.readFileSync(path.join(here, "page.html"), "utf8")
    // the legend keeps the kinds that are drawn
    .replace(/<span class="chip k-(\w+)">.*?<\/span>/g, (all, k) => Object.values(edges).some(e => e.kind === k) ? all : "")
    .replace("/*THEME*/", () => fs.readFileSync(path.join(here, "theme.css"), "utf8"))
    .replace("<!--NAV-->", () => apps.map((c, i) => `<a href="#s${i}">${esc(c.name)}</a>`).join(" "))
    .replace("<!--SECTIONS-->", () => sections.join("\n"))
    .replace("/*DATA*/", () => JSON.stringify({ nodes, edges }).replace(/</g, "\\u003c"))
fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true })
fs.writeFileSync(output, html)
