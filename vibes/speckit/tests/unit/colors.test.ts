// No color is a constant in code: colors live in web/theme.css and web/diagram-theme.json only.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), "utf8");

const NAMES = (
  "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood " +
  "cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray " +
  "darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen " +
  "darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue " +
  "firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew " +
  "hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan " +
  "lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray " +
  "lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue " +
  "mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred " +
  "midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid " +
  "palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple " +
  "rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue " +
  "slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white " +
  "whitesmoke yellow yellowgreen"
).split(" ");
const NAME_RE = new RegExp(`(?<![\\w-])(${NAMES.join("|")})(?![\\w-])`, "i");
const HEX_RE = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![0-9a-z_-])/i;
const FUNC_RE = /(?<![\w-])(rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(/i;

/** Splits TypeScript into its code without comments and the contents of its string literals. */
function scanTs(src: string): { code: string; strings: string[] } {
  let code = "";
  const strings: string[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    const two = src.slice(i, i + 2);
    if (two === "//") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (two === "/*") { i = src.indexOf("*/", i + 2); i = i < 0 ? src.length : i + 2; continue; }
    if (ch === '"' || ch === "'" || ch === "`") {
      let j = i + 1;
      while (j < src.length && src[j] !== ch) j += src[j] === "\\" ? 2 : 1;
      strings.push(src.slice(i + 1, j));
      code += src.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    code += ch;
    i++;
  }
  return { code, strings };
}

function lineOf(text: string, index: number): number {
  return text.slice(0, index).split("\n").length;
}

function check(file: string, text: string, re: RegExp, what: string, problems: string[]): void {
  const m = re.exec(text);
  if (m) problems.push(`${file}: ${what} "${m[0]}" (near line ${lineOf(text, m.index)} of the scanned text)`);
}

function tsFiles(): string[] {
  const src = fs.readdirSync(path.join(ROOT, "web/src")).filter((f) => f.endsWith(".ts")).map((f) => "web/src/" + f);
  return ["server.ts", ...src];
}

test("no color literal in server.ts or web/src", () => {
  const problems: string[] = [];
  for (const file of tsFiles()) {
    const { code, strings } = scanTs(read(file));
    check(file, code, HEX_RE, "hex color", problems);
    check(file, code, FUNC_RE, "color function", problems);
    for (const s of strings) check(file, s, NAME_RE, "color name", problems);
  }
  assert.deepEqual(problems, []);
});

test("no color literal in web/app.css", () => {
  const problems: string[] = [];
  const css = read("web/app.css").replace(/\/\*[\s\S]*?\*\//g, "");
  check("web/app.css", css, HEX_RE, "hex color", problems);
  check("web/app.css", css, FUNC_RE, "color function", problems);
  // Color names are looked for in declaration values only ("white-space" is a property).
  for (const m of css.matchAll(/:([^;{}]+)[;}]/g)) check("web/app.css", m[1], NAME_RE, "color name", problems);
  assert.deepEqual(problems, []);
});

test("no color literal in web/index.html", () => {
  const problems: string[] = [];
  const html = read("web/index.html").replace(/<!--[\s\S]*?-->/g, "");
  check("web/index.html", html, HEX_RE, "hex color", problems);
  check("web/index.html", html, FUNC_RE, "color function", problems);
  check("web/index.html", html, NAME_RE, "color name", problems);
  assert.deepEqual(problems, []);
});

test("the checks do catch colors", () => {
  assert.ok(HEX_RE.test("fill: #fff;"));
  assert.ok(HEX_RE.test('"#1b1f26"'));
  assert.ok(!HEX_RE.test("#strip"));
  assert.ok(!HEX_RE.test('"#" + hex'));
  assert.ok(FUNC_RE.test("rgb(0 0 0)"));
  assert.ok(FUNC_RE.test("oklch(1 0 0)"));
  assert.ok(!FUNC_RE.test("oklchToSrgb(c)"));
  assert.ok(NAME_RE.test("stroke: white"));
  assert.ok(!NAME_RE.test("white-space"));
  assert.ok(!NAME_RE.test("rendered"));
});

test("every var(--x) of app.css is defined in both theme blocks", () => {
  const theme = read("web/theme.css");
  const block = (selector: string): Set<string> => {
    const at = theme.indexOf(selector);
    assert.ok(at >= 0, `theme.css has no block ${selector}`);
    const body = theme.slice(theme.indexOf("{", at), theme.indexOf("}", at));
    return new Set([...body.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  };
  const dark = block(':root[data-theme="dark"]');
  const light = block(':root[data-theme="light"]');
  const used = new Set([...read("web/app.css").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
  assert.ok(used.size > 10);
  for (const name of used) {
    assert.ok(dark.has(name), `${name} is not in the dark block`);
    assert.ok(light.has(name), `${name} is not in the light block`);
  }
});
