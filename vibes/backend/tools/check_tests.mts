// check_tests.mts <ce root>: static checks of test_scripts/*.ces against specs/*.ts (no implementation needed)
//  - every script parses with the executor's own parser (modules/_ces.ts)
//  - every call names a module and a proto the core specs have, with exactly that proto's argument names
//  - every `>` pattern parses, and stands only on a proto that returns something; every fixture named exists with that sha256
import * as fs from "node:fs"; import * as path from "node:path"; import * as crypto from "node:crypto"
import { _module as Ces } from "/home/weston/dev/grim/vibes/executor/modules/_ces.ts"
const root = process.argv[2], specDir = path.join(root, "specs"), dir = path.join(root, "test_scripts")
type Proto = { params: string[], returns: boolean }
const mods = new Map<string, { protos: Map<string, Proto>, exposes: [string, string][] }>()
for (const f of fs.readdirSync(specDir).filter(f => f.endsWith(".ts"))) {
    const src = fs.readFileSync(path.join(specDir, f), "utf8")
    const name = src.match(/\/\*\*\*\* (\w+) \*\*\*\*\//)![1]
    const protos = new Map<string, Proto>()
    const body = src.slice(src.indexOf("interface _interface"))
    for (const m of body.matchAll(/\n    (\w+)\((.*)\)(: [^;]+)?;\n/g)) {
        const params: string[] = []; let depth = 0, cur = ""
        for (const ch of m[2]) { if ("[{(<".includes(ch)) depth++; if ("]})>".includes(ch)) depth--; if (ch === "," && depth === 0) { params.push(cur); cur = "" } else cur += ch }
        if (cur.trim()) params.push(cur)
        protos.set(m[1], { params: params.map(p => p.split(":")[0].trim()), returns: !!m[3] })
    }
    const exposes = [...src.matchAll(/\/\* @expose (.*?) \*\//g)].flatMap(m => m[1].trim().split(/\s+/).map(x => x.split(".") as [string, string]))
    mods.set(name, { protos, exposes })
}
const find = (mod: string, proto: string): Proto | null => {
    const m = mods.get(mod); if (!m) return null
    if (m.protos.has(proto)) return m.protos.get(proto)!
    const e = m.exposes.find(([, p]) => p === proto); return e ? find(e[0], proto) : null
}
let bad = 0, calls = 0, oks = 0, errs = 0; const per = new Map<string, { calls: number, asserts: number }>(), used = new Map<string, Set<string>>()
const say = (f: string, s: string) => { bad++; console.log(`${f}: ${s}`) }
for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".ces")).sort()) {
    const r = Ces.parse_script({ text: fs.readFileSync(path.join(dir, f), "utf8") }) as any
    if ("err" in r) { say(f, "does not parse: " + r.err); continue }
    for (const st of r.ok) {
        calls++
        const { module, proto, args } = st.call, p = find(module, proto), at = `${module}.${proto}`
        const c = per.get(module) ?? { calls: 0, asserts: 0 }; per.set(module, c); c.calls++
        if (!used.has(module)) used.set(module, new Set()); used.get(module)!.add(proto)
        if (!p) { say(f, `no such proto: ${at}`); continue }
        const given = args === null || args === undefined ? [] : Object.keys(args)
        if (given.slice().sort().join() !== p.params.slice().sort().join()) say(f, `${at}: args (${given}) are not the proto's (${p.params})   ${st.text}`)
        const hasOk = st.expect !== "none", hasErr = st.expect_err !== "none"
        if (hasOk || hasErr) c.asserts++
        if (hasOk) {
            oks++
            if (!p.returns) say(f, `${at}: a > assert on a mut`)
            const v = (Ces.judge({ result: { ok: null }, expect: st.expect, expect_err: "none" }) as any).ok
            if (v.details.some((d: string) => d.startsWith("bad assertion pattern"))) say(f, `${at}: ${v.details[0]}   ${st.expect.some.slice(0, 80)}`)
        }
        if (hasErr) errs++
        const fxp = (args as any)?.diagram_fixture ?? (module === "Fixture" ? (args as any)?.path : undefined), h = (args as any)?.hash
        if (typeof fxp === "string" && typeof h === "string" && !/^0+$/.test(h)) {
            const file = path.join(root, fxp)
            if (!fs.existsSync(file)) { if (!hasErr) say(f, `${at}: no fixture ${fxp}`) }
            else { const real = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex"); if (real !== h && !hasErr) say(f, `${at}: hash of ${fxp} is ${real.slice(0, 12)}, the script has ${h.slice(0, 12)}`) }
        }
    }
}
console.log(`${calls} calls, ${oks} ok-asserts, ${errs} err-asserts, ${bad} problems`)
for (const [m, c] of [...per].sort()) console.log(`  ${m}: ${c.calls} calls, ${c.asserts} asserts`)
for (const [name, m] of mods) { const all = [...m.protos.keys(), ...m.exposes.map(e => e[1])], u = used.get(name) ?? new Set(); const missing = all.filter(p => !u.has(p)); if (missing.length) console.log(`  not called on ${name}: ${missing.join(" ")}`) }
process.exit(bad ? 1 : 0)
