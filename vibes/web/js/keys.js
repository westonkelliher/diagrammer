// keys.js — a small imitation of molten-key: contexts form a tree, chords are written the
// emacs way (C-s, M-a, S-n, <f2>, RET, ESC), a key is looked up from the active context up to the root.

const contexts = new Map();   // name -> { parent, binds: Map(chord -> command), order: [] }
const commands = new Map();   // name -> { run, desc }
let active = 'global';
const listeners = new Set();
export let lastKey = { chord: '', command: '' };

export function context(name, parent = null) { contexts.set(name, { parent, binds: new Map(), order: [] }); }
export function command(name, desc, run) { commands.set(name, { desc, run }); }
export function bind(ctx, chord, cmd) {
  const c = contexts.get(ctx);
  if (!c) throw new Error(`no context ${ctx}`);
  if (!commands.has(cmd)) throw new Error(`no command ${cmd}`);
  c.binds.set(chord, cmd);
  c.order.push(chord);
}
export function run(cmd, ...args) { const c = commands.get(cmd); if (c) c.run(...args); }

export function setContext(name) {
  if (name === active) return;
  active = name;
  listeners.forEach(f => f());
}
export const getContext = () => active;
export const onChange = f => listeners.add(f);

export function chain(ctx = active) {
  const out = [];
  for (let c = ctx; c; c = contexts.get(c).parent) out.push(c);
  return out;
}

/** the chord that fires `cmd` from the active context, or null (for hotkey badges) */
export function chordFor(cmd) {
  const seen = new Set();
  for (const ctx of chain()) {
    for (const [chord, c] of contexts.get(ctx).binds) {
      if (seen.has(chord)) continue;
      seen.add(chord);
      if (c === cmd) return chord;
    }
  }
  return null;
}

const NAMED = {
  Escape: 'ESC', Enter: 'RET', Tab: 'TAB', ' ': 'SPC', Backspace: 'DEL', Delete: '<delete>',
  ArrowLeft: '<left>', ArrowRight: '<right>', ArrowUp: '<up>', ArrowDown: '<down>',
  Home: '<home>', End: '<end>', PageUp: '<prior>', PageDown: '<next>',
};

export function chordOf(e) {
  let k = e.key;
  if (['Shift', 'Control', 'Alt', 'Meta'].includes(k)) return null;
  let shift = e.shiftKey;
  if (NAMED[k]) k = NAMED[k];
  else if (/^F\d+$/.test(k)) k = `<${k.toLowerCase()}>`;
  else if (k.length === 1) {
    if (/[a-zA-Z]/.test(k)) k = k.toLowerCase();
    else if (e.altKey && e.code.startsWith('Digit')) { k = e.code.slice(5); }
    else shift = false; // shifted symbols are their own key: ? not S-/
  }
  return (e.ctrlKey ? 'C-' : '') + (e.altKey ? 'M-' : '') + (shift ? 'S-' : '') + k;
}

export function lookup(chord) {
  for (const ctx of chain()) {
    const cmd = contexts.get(ctx).binds.get(chord);
    if (cmd !== undefined) return cmd;
  }
  return null;
}

/** returns true if handled */
export function dispatch(e) {
  const chord = chordOf(e);
  if (!chord) return false;
  const cmd = lookup(chord);
  lastKey = { chord, command: cmd || '' };
  listeners.forEach(f => f());
  if (!cmd) return false;
  e.preventDefault();
  commands.get(cmd).run(e);
  return true;
}

/** bindings visible from the active context, grouped by context (for the command pane) */
export function visibleBindings() {
  const shadowed = new Set();
  return chain().map(ctx => {
    const c = contexts.get(ctx);
    const rows = [];
    const byCmd = new Map();
    for (const chord of c.order) {
      const cmd = c.binds.get(chord);
      const hidden = shadowed.has(chord);
      if (!byCmd.has(cmd)) { byCmd.set(cmd, { cmd, desc: commands.get(cmd).desc, chords: [], hidden: true }); rows.push(byCmd.get(cmd)); }
      const row = byCmd.get(cmd);
      row.chords.push(chord);
      if (!hidden) row.hidden = false;
    }
    for (const chord of c.order) shadowed.add(chord);
    return { ctx, rows };
  });
}
