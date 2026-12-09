// main.js — app state, UI panes, mouse interaction, commands and their keybindings.
import * as K from './keys.js';
import * as M from './model.js';
import { renderPage, bbox, labelBox, measure, LABEL_SIZE } from './render.js';
import { oklchToHex, hexToOklch, sliderGradient, MAX_C } from './color.js';

const $ = id => document.getElementById(id);
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const badge = (cmd, cls = '') => `<span class="badge ${cls}" data-badge="${cmd}"></span>`;

const S = {
  doc: null, fileName: null, dirty: false,
  tool: 'move', color: null, sel: new Set(),
  op: null,            // mouse drag in progress
  grab: null,          // blender-style G grab in progress
  boxSelectNext: false,
  editing: null,       // { id, part: 'text' | 'label' }
  ce: null,            // color editor
  dlg: null,           // open / save-as dialog
  renaming: null,      // snapshot index being renamed
  clipboard: null,
  mouse: { x: M.PAGE_W / 2, y: M.PAGE_H / 2 },
  prevCtx: 'canvas',
};
const svg = $('canvas'), stage = $('stage'), ta = $('text-editor');
const elements = () => M.cur(S.doc).elements;
const byId = id => M.byId(S.doc, id);
const selected = () => elements().filter(e => S.sel.has(e.id));
const defaultPalette = () => [css('--defaultBlack'), css('--defaultWhite')];

// ================= persistence ================= //
let autosaveT = null;
function markDirty() {
  S.dirty = true;
  scheduleThumb();
  scheduleAutosave();
}
function scheduleAutosave() {
  clearTimeout(autosaveT);
  autosaveT = setTimeout(() => localStorage.setItem('diagrammer', JSON.stringify({ doc: S.doc, fileName: S.fileName, dirty: S.dirty })), 300);
}
function loadDoc(doc, fileName, dirty) {
  if (doc?.format !== 'diagrammer' || !doc.snapshots?.length) throw new Error('not a diagrammer file');
  doc.current = Math.min(doc.current || 0, doc.snapshots.length - 1);
  doc.nextId ??= 1 + Math.max(0, ...doc.snapshots.flatMap(s => s.elements.map(e => e.id)));
  doc.snapCounter ??= doc.snapshots.length;
  doc.palette ??= defaultPalette();
  for (const s of doc.snapshots) for (const e of s.elements) if (e.type === 'line') M.upgradeLine(e);
  Object.assign(S, { doc, fileName, dirty, sel: new Set(), op: null, grab: null, editing: null });
  S.color = doc.palette.includes(S.color) ? S.color : doc.palette[0];
  renderStrip();
  refresh();
  scheduleAutosave();
}
/** lines carry from_box / to_box (the box under each endpoint) so the file reads well to an LLM */
function annotateLines(doc) {
  for (const s of doc.snapshots) {
    const boxes = M.zSorted(s.elements).filter(e => e.type === 'box').reverse();
    const under = p => boxes.find(b => p.x >= b.x - 12 && p.x <= b.x + b.w + 12 && p.y >= b.y - 12 && p.y <= b.y + b.h + 12)?.id ?? null;
    for (const l of s.elements) if (l.type === 'line') { l.from_box = under(l.p0); l.to_box = under(l.p3); }
  }
}
async function saveTo(name) {
  annotateLines(S.doc);
  const r = await fetch(`/api/diagrams/${encodeURIComponent(name)}`, { method: 'PUT', body: JSON.stringify(S.doc, null, 1) });
  const j = await r.json();
  if (!r.ok) return toast(`save failed: ${j.error}`, 'danger');
  S.fileName = j.name; S.dirty = false;
  scheduleAutosave(); refresh();
  toast(`saved ${j.path}`, 'done');
}
async function openFile(name) {
  const r = await fetch(`/api/diagrams/${encodeURIComponent(name)}`);
  if (!r.ok) return toast(`could not open ${name}`, 'danger');
  try { loadDoc(await r.json(), name, false); toast(`opened ${name}`); } catch (e) { toast(e.message, 'danger'); }
}
const okToDiscard = () => !S.dirty || confirm('Discard unsaved changes?');

// ================= rendering ================= //
svg.setAttribute('viewBox', `0 0 ${M.PAGE_W} ${M.PAGE_H}`);

function refresh() {
  renderCanvas(); renderPalette(); renderTools(); renderEditPane(); renderHeader(); renderStatus();
  scheduleThumb(); updateBadges();
}

function renderCanvas() {
  const ed = S.editing;
  svg.innerHTML = `<rect class="page-shadow" x="0" y="3" width="${M.PAGE_W}" height="${M.PAGE_H}"/>`
    + `<g>${renderPage(elements(), { hide: ed?.part === 'text' ? ed.id : null, hideLabel: ed?.part === 'label' ? ed.id : null })}</g>`
    + `<g>${overlay()}</g>`;
  stage.className = `stage inset tool-${S.tool}${S.grab ? ' grabbing' : ''}`;
}

function overlay() {
  let o = '';
  const sel = selected();
  for (const el of sel) {
    const b = bbox(el), pad = 6 + (el.width || 0) / 2;
    o += `<rect class="sel-box" x="${b.x - pad}" y="${b.y - pad}" width="${b.w + pad * 2}" height="${b.h + pad * 2}" rx="4"/>`;
    if (el.type === 'line' && el.label) { const l = labelBox(el); o += `<rect class="sel-box" x="${l.x - 4}" y="${l.y - 4}" width="${l.w + 8}" height="${l.h + 8}" rx="4"/>`; }
  }
  if (sel.length === 1 && !S.grab && !S.editing && S.tool === 'move') {
    const el = sel[0];
    if (el.type === 'line') {
      for (const [a, b] of [['p0', 'c1'], ['p3', 'c2']])
        o += `<line class="handle-guide" x1="${el[a].x}" y1="${el[a].y}" x2="${el[b].x}" y2="${el[b].y}"/>`;
      for (const h of ['c1', 'c2']) o += `<circle class="handle ctrl" data-id="${el.id}" data-handle="${h}" cx="${el[h].x}" cy="${el[h].y}" r="6"/>`;
      for (const h of ['p0', 'p3']) o += `<circle class="handle" data-id="${el.id}" data-handle="${h}" cx="${el[h].x}" cy="${el[h].y}" r="7"/>`;
    } else if (el.type === 'box') {
      for (const [h, x, y] of [['nw', el.x, el.y], ['ne', el.x + el.w, el.y], ['sw', el.x, el.y + el.h], ['se', el.x + el.w, el.y + el.h]])
        o += `<rect class="handle" data-id="${el.id}" data-handle="${h}" x="${x - 6}" y="${y - 6}" width="12" height="12" rx="2"/>`;
    }
  }
  if (S.op?.kind === 'marquee' && S.op.moved) {
    const r = rectOf(S.op.start, S.op.cur);
    o += `<rect class="marquee" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`;
  }
  return o;
}
// a box only counts if the marquee touches its edge (not if it lies wholly inside), so its contents can be selected alone
function marqueeHits(el, r) {
  const b = bbox(el);
  if (!(b.x <= r.x + r.w && b.x + b.w >= r.x && b.y <= r.y + r.h && b.y + b.h >= r.y)) return false;
  if (el.type !== 'box') return true;
  const k = el.width / 2;
  return !(r.x > b.x + k && r.y > b.y + k && r.x + r.w < b.x + b.w - k && r.y + r.h < b.y + b.h - k);
}
const rectOf = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });

// ---- header / status ---- //
function renderHeader() {
  $('file-name').textContent = S.fileName ? `${S.fileName}.json` : 'untitled';
  $('dirty').className = 'dot' + (S.dirty ? ' dirty' : '');
  document.title = `${S.dirty ? '• ' : ''}${S.fileName || 'untitled'} — diagrammer`;
}
function renderStatus() {
  const ctx = K.getContext();
  const lk = K.lastKey;
  const hint = {
    grab: `grab${S.grab?.axis ? ` (${S.grab.axis} axis)` : ''} · x/y constrain · click/RET confirm · right-click/ESC cancel`,
    'text-edit': 'RET done · S-RET new line · ESC done',
    'edit-pane': 'digit = field · ESC back to canvas',
    'color-editor': '1-4 slider · arrows adjust · RET confirm · ESC cancel',
  }[ctx] || (S.boxSelectNext ? 'drag to box-select' : '');
  $('status').innerHTML = `<span class="chip ctx-${ctx}">${ctx}</span><span>tool: ${S.tool}</span><span>${S.sel.size} selected</span>`
    + `<span>${lk.chord ? `<span class="badge">${esc(lk.chord)}</span> → ${lk.command ? esc(lk.command) : '<span class="chip na">NA</span>'}` : '(no input)'}</span>`
    + `<span class="spacer"></span><span>${esc(hint)}</span><span>${badge('toggle-keybinds')} keybinds</span>`;
  updateBadges($('status'));
}

/** every [data-badge] shows the chord its command has from the active context, or hides */
function updateBadges(root = document) {
  for (const b of root.querySelectorAll('[data-badge]')) {
    const chord = b.dataset.badge ? K.chordFor(b.dataset.badge) : null;
    b.textContent = chord || '';
    b.hidden = !chord;
  }
}

// ---- sidebar ---- //
function renderPalette() {
  $('palette').innerHTML = S.doc.palette.map((c, i) =>
    `<button class="swatch ${c === S.color ? 'cur' : ''}" style="--c:${c}" data-ci="${i}" title="${c} · double-click to edit">${i < 10 ? badge(`color-${i + 1}`, 'corner') : ''}</button>`).join('')
    + `<button class="swatch swatch-add" data-cmd="add-color" title="add color">+${badge('add-color', 'corner')}</button>`;
  updateBadges($('palette'));
}
const ICONS = {
  move: '<path d="M6 3l13 8-6 1.5L10 19z" fill="currentColor"/>',
  box: '<rect x="3.5" y="6" width="17" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>',
  text: '<path d="M5 7V5h14v2M12 5v14M9 19h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  line: '<path d="M4 20L19 5M11 5h8v8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  brush: '<path d="M3 17c3-1 3-6 6-6s2 6 5 6 4-8 7-10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};
function renderTools() {
  $('tools').innerHTML = Object.keys(ICONS).map(t =>
    `<button class="tool ${S.tool === t ? 'on' : ''}" data-cmd="tool-${t}" title="${t}"><svg viewBox="0 0 24 24">${ICONS[t]}</svg>${badge(`tool-${t}`, 'corner')}</button>`).join('');
  updateBadges($('tools'));
}

// ---- snapshots ---- //
function renderStrip() {
  const d = S.doc;
  const prevNext = i => (i === d.current - 1 ? 'prev-snapshot' : i === d.current + 1 ? 'next-snapshot' : '');
  $('snapstrip').innerHTML = d.snapshots.map((s, i) => `<div class="snap ${i === d.current ? 'sel' : ''}" data-si="${i}">
      ${badge(prevNext(i), 'corner')}
      <svg viewBox="0 0 ${M.PAGE_W} ${M.PAGE_H}">${renderPage(s.elements)}</svg>
      <div class="snap-name">${S.renaming === i ? `<input class="input mono" value="${esc(s.name)}">` : `<span>${esc(s.name)}</span>${i === d.current ? badge('rename-snapshot') : ''}`}</div>
    </div>`).join('') + `<button class="snap-new" data-cmd="new-snapshot" title="copy the selected snapshot">+${badge('new-snapshot', 'corner')}</button>`;
  updateBadges($('snapstrip'));
  $('snapstrip').querySelector('.snap.sel')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
}
let thumbT = null;
function scheduleThumb() {
  clearTimeout(thumbT);
  thumbT = setTimeout(() => {
    const t = $('snapstrip').querySelector(`.snap[data-si="${S.doc.current}"] svg`);
    if (t) t.innerHTML = renderPage(elements());
  }, 150);
}
function selectSnapshot(i) {
  if (i < 0 || i >= S.doc.snapshots.length || i === S.doc.current) return;
  commitEdit(); cancelGrab(); cancelOp();
  S.doc.current = i; S.sel.clear();
  renderStrip(); refresh(); scheduleAutosave();
}

// ---- edit pane ---- //
function fieldEls() { return [...$('editpane').querySelectorAll('.field')]; }
function renderEditPane(force = false) {
  const pane = $('editpane');
  pane.classList.toggle('focused', K.getContext() === 'edit-pane');
  if (!force && pane.contains(document.activeElement)) return; // never clobber a field being typed in
  const sel = selected();
  if (!sel.length) {
    pane.innerHTML = `<span class="label">nothing selected</span><span class="hint">click or box-drag to select<br>${esc(K.chordFor('select-all') || '')} all · ${esc(K.chordFor('grab') || '')} grab<br>${esc(K.chordFor('toggle-keybinds') || '')} all keybinds</span>`;
    return;
  }
  const props = M.mutualProps(sel);
  pane.innerHTML = `<span class="label pane-title">${sel.length === 1 ? sel[0].type : `${sel.length} elements`}</span>` + props.map((k, i) => fieldHtml(k, i, sel)).join('');
  updateBadges(pane);
}
function fieldHtml(k, i, sel) {
  const P = M.PROPS[k];
  const vals = sel.map(e => e[k]);
  const same = vals.every(v => v === vals[0]);
  const v = same ? vals[0] : null;
  const direct = { kickback: 'toggle-kickback', text: 'edit-text', label: 'edit-text', width: 'width-up', size: 'width-up' }[k];
  let ctl;
  if (P.kind === 'color') {
    ctl = `<div class="swatches">${S.doc.palette.map(c => `<button class="swatch ${v === c ? 'cur' : ''}" style="--c:${c}" data-prop="color" data-val="${c}"></button>`).join('')}</div>`
      + (v && !S.doc.palette.includes(v) ? `<span class="mono hint">${v}</span>` : '');
  } else if (P.kind === 'number') {
    ctl = `<input class="input" type="number" min="${P.min}" max="${P.max}" data-prop="${k}" value="${v ?? ''}" placeholder="mixed">`;
  } else if (P.kind === 'enum') {
    ctl = `<div class="seg">${P.options.map(o => `<button class="${v === o ? 'on' : ''}" data-prop="${k}" data-val="${o}">${o}</button>`).join('')}</div>`;
  } else if (P.kind === 'bool') {
    ctl = `<button class="toggle ${v === true ? 'on' : v === null ? 'mixed' : ''}" data-prop="${k}" data-toggle></button>`;
  } else if (P.kind === 'text') {
    ctl = `<textarea class="input" data-prop="${k}" placeholder="${same ? '' : 'mixed'}">${esc(v ?? '')}</textarea>`;
  } else {
    ctl = `<input class="input wide" data-prop="${k}" value="${esc(v ?? '')}" placeholder="${same ? '' : 'mixed'}">`;
  }
  return `<div class="field" data-field="${k}"><div class="field-head">${i < 9 ? badge(`field-${i + 1}`) : ''}<span class="label">${P.label}</span>${direct ? badge(direct) : ''}</div>${ctl}</div>`;
}
function applyProp(k, v, rerenderPane = true) {
  const P = M.PROPS[k];
  if (P.kind === 'number') { v = Number(v); if (!Number.isFinite(v)) return; v = Math.min(P.max, Math.max(P.min, v)); }
  for (const el of selected()) if (P.types.includes(el.type)) el[k] = v;
  markDirty();
  renderCanvas();
  if (rerenderPane) renderEditPane(true);
  if (k === 'color') renderPalette();
}
$('editpane').addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.prop) applyProp(t.dataset.prop, t.value, false);
});
$('editpane').addEventListener('click', e => {
  const t = e.target.closest('[data-prop]');
  if (!t || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return;
  const k = t.dataset.prop;
  if ('toggle' in t.dataset) applyProp(k, !selected().filter(el => M.PROPS[k].types.includes(el.type)).every(el => el[k]));
  else { applyProp(k, t.dataset.val); if (k === 'color') S.color = t.dataset.val; }
  renderPalette();
});
function activateField(n) {
  const f = fieldEls()[n - 1];
  if (!f) return;
  const k = f.dataset.field, P = M.PROPS[k];
  const input = f.querySelector('input, textarea');
  if (input) { input.focus(); input.select?.(); return; }
  const sel = selected();
  if (P.kind === 'bool') f.querySelector('[data-toggle]').click();
  else if (P.kind === 'enum' || P.kind === 'color') {
    const opts = P.kind === 'enum' ? P.options : S.doc.palette;
    const v = sel[0][k];
    applyProp(k, opts[(opts.indexOf(v) + 1) % opts.length]);
  }
}

// ---- color editor ---- //
const CH = { H: { label: 'hue', max: 360, step: 1, scale: 1 }, L: { label: 'luminosity', max: 100, step: 0.5, scale: 100 }, C: { label: 'chroma', max: 100, step: 0.5, scale: 100 / MAX_C }, A: { label: 'alpha', max: 100, step: 1, scale: 100 } };
function openColorEditor(mode, index) {
  if (!S.doc) return;
  commitEdit();
  const base = mode === 'edit' ? S.doc.palette[index] : S.color;
  let { L, C, H, A } = hexToOklch(base);
  if (mode === 'add' && C < 0.03) { L = 0.62; C = 0.17; H = 255; }
  if (mode === 'add') A = 1;
  S.ce = { mode, index, L, C, H, A };
  const ed = $('color-editor');
  ed.innerHTML = `<div class="ce-preview"><div class="ce-swatch"></div><div><div class="label">${mode === 'add' ? 'add color' : 'edit color'}</div><div class="mono ce-hex"></div><div class="hint ce-gamut"></div></div></div>`
    + Object.entries(CH).map(([ch, c], i) => `<div class="ce-row">${badge(`ce-${ch.toLowerCase()}`)}<span class="label">${c.label}</span><input type="range" min="0" max="${c.max}" step="${c.step}" data-ch="${ch}"><span class="val"></span></div>`).join('')
    + `<div class="ce-buttons">${mode === 'edit' ? `<button class="btn btn-danger btn-small" data-cmd="ce-delete">Delete ${badge('ce-delete')}</button><span class="spacer"></span>` : ''}`
    + `<button class="btn btn-secondary btn-small" data-cmd="ce-cancel">Cancel ${badge('ce-cancel')}</button><button class="btn btn-primary btn-small" data-cmd="ce-confirm">${mode === 'add' ? 'Add' : 'Update'} ${badge('ce-confirm')}</button></div>`;
  const pr = $('palette').getBoundingClientRect();
  ed.style.left = `${pr.right + 14}px`; ed.style.top = `${pr.top}px`;
  ed.hidden = false;
  K.setContext('color-editor');
  updateColorEditor(true);
  ed.querySelector('input[data-ch="H"]').focus();
}
function updateColorEditor(setInputs = false) {
  const { L, C, H, A } = S.ce, ed = $('color-editor');
  const { hex, clipped } = oklchToHex(L, C, H, A);
  ed.querySelector('.ce-swatch').style.setProperty('--c', hex);
  ed.querySelector('.ce-hex').textContent = hex;
  ed.querySelector('.ce-gamut').textContent = clipped ? 'chroma reduced to fit sRGB' : '';
  for (const inp of ed.querySelectorAll('input[data-ch]')) {
    const ch = inp.dataset.ch, v = S.ce[ch] * CH[ch].scale;
    if (setInputs) inp.value = v;
    inp.style.background = sliderGradient(ch, L, C, H);
    inp.nextElementSibling.textContent = v.toFixed(ch === 'H' || ch === 'A' ? 0 : 1);
  }
  updateBadges(ed);
}
$('color-editor').addEventListener('input', e => {
  const ch = e.target.dataset.ch;
  if (!ch) return;
  S.ce[ch] = Number(e.target.value) / CH[ch].scale;
  updateColorEditor();
});
function closeColorEditor() { S.ce = null; $('color-editor').hidden = true; K.setContext('canvas'); refresh(); }
function confirmColor() {
  const hex = oklchToHex(S.ce.L, S.ce.C, S.ce.H, S.ce.A).hex, pal = S.doc.palette;
  if (S.ce.mode === 'add') { pal.push(hex); S.color = hex; }
  else { if (S.color === pal[S.ce.index]) S.color = hex; pal[S.ce.index] = hex; }
  markDirty(); closeColorEditor();
}
function deleteColor() {
  const pal = S.doc.palette;
  if (pal.length <= 1) return toast('the palette needs at least one color', 'danger');
  const [gone] = pal.splice(S.ce.index, 1);
  if (S.color === gone) S.color = pal[0];
  markDirty(); closeColorEditor();
}

// ---- dialogs (open, save as) ---- //
async function openDialog() {
  if (!okToDiscard()) return;
  let data;
  try { data = await (await fetch('/api/diagrams')).json(); } catch { return toast('server not reachable', 'danger'); }
  S.dlg = { kind: 'open', files: data.files, dir: data.dir, filter: '', idx: 0 };
  showDialog();
}
function saveAsDialog() { S.dlg = { kind: 'save' }; showDialog(); }
function showDialog() {
  const d = S.dlg, box = $('dialog');
  if (d.kind === 'save') {
    box.innerHTML = `<span class="label">save as</span><input class="input" value="${esc(S.fileName || 'untitled')}">`
      + `<div class="ce-buttons"><button class="btn btn-secondary btn-small" data-cmd="dlg-cancel">Cancel ${badge('dlg-cancel')}</button><button class="btn btn-primary btn-small" data-cmd="dlg-confirm">Save ${badge('dlg-confirm')}</button></div>`;
  } else {
    box.innerHTML = `<span class="label">open diagram</span><input class="input" placeholder="filter">`
      + `<div class="dlist inset"></div><span class="hint mono">${esc(d.dir)}</span>`
      + `<div class="ce-buttons"><button class="btn btn-secondary btn-small" data-cmd="dlg-cancel">Cancel ${badge('dlg-cancel')}</button><button class="btn btn-primary btn-small" data-cmd="dlg-confirm">Open ${badge('dlg-confirm')}</button></div>`;
    box.querySelector('input').addEventListener('input', e => { d.filter = e.target.value; d.idx = 0; renderDialogList(); });
    renderDialogList();
  }
  $('dialog-back').hidden = false;
  K.setContext('dialog');
  updateBadges(box);
  const inp = box.querySelector('input'); inp.focus(); inp.select();
}
const dlgFiles = () => S.dlg.files.filter(f => f.name.toLowerCase().includes(S.dlg.filter.toLowerCase()));
function renderDialogList() {
  const list = dlgFiles();
  $('dialog').querySelector('.dlist').innerHTML = list.length
    ? list.map((f, i) => `<div class="drow ${i === S.dlg.idx ? 'cur' : ''}" data-name="${esc(f.name)}"><span>${esc(f.name)}</span><span class="when">${new Date(f.mtime).toLocaleString()}</span></div>`).join('')
    : '<span class="hint">no diagrams</span>';
  $('dialog').querySelector('.drow.cur')?.scrollIntoView({ block: 'nearest' });
}
function closeDialog() { S.dlg = null; $('dialog-back').hidden = true; K.setContext('canvas'); refresh(); }
function confirmDialog() {
  const d = S.dlg;
  if (d.kind === 'save') {
    const name = $('dialog').querySelector('input').value.trim();
    if (!/^[\w.\- ]{1,100}$/.test(name) || name.startsWith('.')) return toast('use letters, digits, space, . _ -', 'danger');
    closeDialog(); saveTo(name);
  } else {
    const f = dlgFiles()[d.idx];
    if (!f) return;
    closeDialog(); openFile(f.name);
  }
}
$('dialog').addEventListener('click', e => {
  const row = e.target.closest('.drow');
  if (row) { S.dlg.idx = dlgFiles().findIndex(f => f.name === row.dataset.name); confirmDialog(); }
});
$('dialog-back').addEventListener('pointerdown', e => { if (e.target.id === 'dialog-back') closeDialog(); });

// ---- keybinds pane, toasts ---- //
function renderKeybinds() {
  const pane = $('keybinds');
  if (pane.hidden) return;
  pane.innerHTML = K.visibleBindings().map(({ ctx, rows }) => `<div class="kb-col"><span class="label">${ctx}</span>`
    + rows.map(r => `<div class="kb-row ${r.hidden ? 'hidden' : ''}"><span class="badge">${esc(r.chords.join(' '))}</span><span>${esc(r.desc)}</span></div>`).join('') + '</div>').join('');
}
function toast(msg, kind = '') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`; t.textContent = msg;
  $('toasts').append(t);
  setTimeout(() => t.remove(), 2600);
}

// ================= text editing (overlay textarea) ================= //
function startEdit(id, part) {
  const el = byId(id);
  if (!el) return;
  S.editing = { id, part };
  ta.value = part === 'text' ? el.text : el.label;
  ta.classList.toggle('label-edit', part === 'label');
  ta.hidden = false;
  K.setContext('text-edit');
  positionEditor();
  renderCanvas(); renderStatus();
  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);
}
function positionEditor() {
  if (!S.editing) return;
  const el = byId(S.editing.id);
  const m = svg.getScreenCTM(), sr = stage.getBoundingClientRect(), sc = m.a;
  const sx = x => m.e + x * sc - sr.left, sy = y => m.f + y * sc - sr.top;
  const text = ta.value || ' ', lines = text.split('\n');
  let x, y, size, w, weight = 400;
  if (S.editing.part === 'text') {
    size = el.size; weight = el.bold ? 700 : 400;
    w = Math.max(...lines.map(l => measure(l || ' ', size, el.bold))) + size;
    x = el.x; y = el.y;
  } else {
    size = LABEL_SIZE;
    const b = labelBox({ ...el, label: text });
    w = Math.max(b.w, 80); x = b.cx - w / 2; y = b.cy - (size * 1.25 * lines.length) / 2;
  }
  Object.assign(ta.style, {
    left: `${sx(x)}px`, top: `${sy(y)}px`, width: `${w * sc}px`, height: `${lines.length * size * 1.25 * sc}px`,
    fontSize: `${size * sc}px`, fontWeight: weight, color: el.color,
  });
}
ta.addEventListener('input', () => {
  const el = byId(S.editing?.id);
  if (!el) return;
  if (S.editing.part === 'label' && ta.value.includes('\n')) ta.value = ta.value.replace(/\n/g, ' ');
  el[S.editing.part] = ta.value;
  positionEditor(); renderCanvas(); markDirty();
});
ta.addEventListener('blur', () => commitEdit());
function commitEdit() {
  if (!S.editing) return;
  const { id, part } = S.editing;
  S.editing = null;
  ta.hidden = true;
  ta.blur();
  const el = byId(id);
  if (el && part === 'text' && !el.text.trim()) { removeIds([id]); }
  if (K.getContext() === 'text-edit') K.setContext('canvas');
  refresh();
}

// ================= element ops ================= //
function removeIds(ids) {
  const s = M.cur(S.doc);
  s.elements = s.elements.filter(e => !ids.includes(e.id));
  ids.forEach(id => S.sel.delete(id));
  markDirty();
}
function restore(origs) { for (const o of origs) { const el = byId(o.id); if (el) Object.assign(el, M.clone(o)); } }
function addCopies(els, dx = 0, dy = 0) {
  const ids = els.map(e => { const c = M.addElement(S.doc, M.clone({ ...e, id: undefined })); M.translate(c, dx, dy); return c.id; });
  S.sel = new Set(ids);
  markDirty();
}

// ---- grab (G) ---- //
function startGrab() {
  if (!S.sel.size || S.editing) return;
  S.grab = { start: { ...S.mouse }, orig: selected().map(M.clone), axis: null };
  K.setContext('grab'); refresh();
}
function applyGrab() {
  const g = S.grab;
  let dx = S.mouse.x - g.start.x, dy = S.mouse.y - g.start.y;
  if (g.axis === 'x') dy = 0;
  if (g.axis === 'y') dx = 0;
  restore(g.orig);
  for (const o of g.orig) M.translate(byId(o.id), dx, dy);
  renderCanvas();
}
function confirmGrab() { if (!S.grab) return; S.grab = null; K.setContext('canvas'); markDirty(); refresh(); }
function cancelGrab() { if (!S.grab) return; restore(S.grab.orig); S.grab = null; K.setContext('canvas'); refresh(); }

// ================= mouse ================= //
const toPage = e => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return { x: p.x, y: p.y }; };

function cancelOp() {
  const op = S.op;
  if (!op) return;
  S.op = null;
  if (op.orig) restore(op.orig);
  if (op.created) removeIds([op.id]);
  refresh();
}

svg.addEventListener('contextmenu', e => e.preventDefault());
let lastDown = { t: 0, id: null };
function dblDown(id) { // the canvas re-renders on every click, so double-clicks are detected by hand
  const now = performance.now(), dbl = id !== null && lastDown.id === id && now - lastDown.t < 400;
  lastDown = { t: dbl ? 0 : now, id };
  return dbl;
}
svg.addEventListener('pointerdown', e => {
  e.preventDefault(); // keep focus where it is (the text editor, mostly)
  const p = toPage(e);
  S.mouse = p;
  if (S.grab) { e.button === 2 ? cancelGrab() : confirmGrab(); return; }
  if (e.button === 2) { cancelOp(); return; }
  if (e.button !== 0 || S.op) return;
  if (S.editing) { commitEdit(); if (S.tool === 'text') return; }
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  if (['edit-pane', 'input'].includes(K.getContext())) K.setContext('canvas');
  svg.setPointerCapture(e.pointerId);

  const handle = e.target.closest('[data-handle]');
  const g = e.target.closest('.el');
  const id = g ? +g.dataset.id : null;
  const marquee = () => { S.op = { kind: 'marquee', start: p, cur: p, moved: false, mode: e.shiftKey ? 'add' : e.ctrlKey ? 'sub' : 'set' }; };

  if (S.boxSelectNext) { S.boxSelectNext = false; marquee(); return renderStatus(); }
  if (S.tool === 'move') {
    if (handle) { const el = byId(+handle.dataset.id); S.op = { kind: 'handle', id: el.id, h: handle.dataset.handle, start: p, orig: [M.clone(el)] }; return; }
    if (id && e.button === 0 && dblDown(id)) {
      const el = byId(id);
      S.sel = new Set([id]);
      if (el.type === 'text' || el.type === 'line') return startEdit(id, el.type === 'text' ? 'text' : 'label');
    }
    if (id) {
      if (e.shiftKey) { S.sel.has(id) ? S.sel.delete(id) : S.sel.add(id); return refresh(); }
      const wasSel = S.sel.has(id);
      if (!wasSel) S.sel = new Set([id]);
      if (g.dataset.part === 'label') S.op = { kind: 'label', id, start: p, orig: [M.clone(byId(id))], moved: false };
      else S.op = { kind: 'move', start: p, orig: selected().map(M.clone), moved: false, clickId: wasSel ? id : null };
      return refresh();
    }
    dblDown(null);
    marquee();
    return;
  }
  if (S.tool === 'box' || S.tool === 'line') { S.op = { kind: S.tool, start: p, id: null }; return; }
  if (S.tool === 'brush') {
    const el = M.addElement(S.doc, M.makeBrush([[p.x, p.y]], S.color));
    S.op = { kind: 'brush', id: el.id, created: true };
    markDirty(); return renderCanvas();
  }
  if (S.tool === 'text') {
    if (id && byId(id).type === 'text') { S.sel = new Set([id]); return startEdit(id, 'text'); }
    const el = M.addElement(S.doc, M.makeText(p.x, p.y - M.TEXT_SIZE * 0.6, S.color));
    S.sel = new Set([el.id]);
    startEdit(el.id, 'text');
  }
});

window.addEventListener('pointermove', e => {
  if (!svg.getScreenCTM()) return;
  const p = toPage(e);
  S.mouse = p;
  if (S.grab) return applyGrab();
  const op = S.op;
  if (!op) return;
  const dx = p.x - (op.start?.x ?? 0), dy = p.y - (op.start?.y ?? 0);
  const far = Math.hypot(dx, dy) > 3;
  if (op.kind === 'move') {
    if (!op.moved && !far) return;
    op.moved = true;
    restore(op.orig);
    for (const o of op.orig) M.translate(byId(o.id), dx, dy);
  } else if (op.kind === 'label') {
    op.moved = true;
    const el = byId(op.id), o = op.orig[0];
    const p0 = M.labelPos(o), a = M.labelAnchor(el);
    el.labelOff = { x: p0.x + dx - a.x, y: p0.y + dy - a.y };
  } else if (op.kind === 'handle') {
    const el = byId(op.id), o = op.orig[0];
    if (el.type === 'line') {
      el[op.h] = { ...p };
      // anchors carry their control points
      const k = { p0: 'c1', p3: 'c2' }[op.h];
      if (k) el[k] = { x: o[k].x + dx, y: o[k].y + dy };
    } else {
      let L = o.x, T = o.y, R = o.x + o.w, B = o.y + o.h;
      if (op.h.includes('w')) L = p.x; if (op.h.includes('e')) R = p.x;
      if (op.h.includes('n')) T = p.y; if (op.h.includes('s')) B = p.y;
      Object.assign(el, { x: Math.min(L, R), y: Math.min(T, B), w: Math.abs(R - L), h: Math.abs(B - T) });
    }
  } else if (op.kind === 'marquee') {
    op.cur = p; op.moved ||= far;
  } else if (op.kind === 'box') {
    if (!op.id && !far) return;
    if (!op.id) { op.id = M.addElement(S.doc, M.makeBox(op.start.x, op.start.y, 0, 0, S.color)).id; op.created = true; S.sel = new Set([op.id]); }
    let w = dx, h = dy;
    if (e.shiftKey) { const s = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * s; h = Math.sign(h || 1) * s; }
    Object.assign(byId(op.id), rectOf(op.start, { x: op.start.x + w, y: op.start.y + h }));
  } else if (op.kind === 'line') {
    if (!op.id && !far) return;
    if (!op.id) { op.id = M.addElement(S.doc, M.makeLine({ ...op.start }, { ...p }, S.color)).id; op.created = true; S.sel = new Set([op.id]); }
    const el = byId(op.id);
    Object.assign(el, M.makeLine({ ...op.start }, { ...p }, el.color), { id: el.id });
  } else if (op.kind === 'brush') {
    byId(op.id).points.push([p.x, p.y]);
  }
  renderCanvas();
});

window.addEventListener('pointerup', e => {
  const op = S.op;
  if (!op || e.button !== 0) return;
  S.op = null;
  if (op.kind === 'move') {
    if (op.moved) markDirty();
    else if (op.clickId) S.sel = new Set([op.clickId]); // plain click on a selected element selects only it
  } else if (op.kind === 'marquee') {
    if (op.moved) {
      const r = rectOf(op.start, op.cur);
      const hits = elements().filter(el => marqueeHits(el, r)).map(el => el.id);
      if (op.mode === 'set') S.sel = new Set(hits);
      else if (op.mode === 'add') hits.forEach(id => S.sel.add(id));
      else hits.forEach(id => S.sel.delete(id));
    } else if (op.mode === 'set') S.sel.clear();
  } else if (op.kind === 'brush') {
    const el = byId(op.id);
    el.points = M.simplify(el.points);
    markDirty();
  } else if ((op.kind === 'box' || op.kind === 'line') && op.id) {
    S.sel = new Set([op.id]); S.tool = 'move'; markDirty(); // the new element is selected, handles live
  } else if (op.id || op.moved || op.kind === 'handle') markDirty();
  refresh();
});
window.addEventListener('resize', positionEditor);

// sidebar / header / strip clicks
let lastSwatch = { i: -1, t: 0 };
document.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); }); // buttons never take focus from keys
document.addEventListener('click', e => {
  const c = e.target.closest('[data-cmd]');
  if (c) return K.run(c.dataset.cmd);
  const sw = e.target.closest('#palette [data-ci]');
  if (sw) {
    const i = +sw.dataset.ci, now = performance.now();
    if (lastSwatch.i === i && now - lastSwatch.t < 400) { lastSwatch.t = 0; return openColorEditor('edit', i); }
    lastSwatch = { i, t: now };
    return K.run(`color-${i + 1}`);
  }
  const snap = e.target.closest('.snap');
  if (snap && !e.target.closest('input')) selectSnapshot(+snap.dataset.si);
});
$('snapstrip').addEventListener('dblclick', e => { if (e.target.closest('.snap-name')) K.run('rename-snapshot'); });
document.addEventListener('pointerdown', e => {
  if (S.ce && !e.target.closest('#color-editor, #palette')) closeColorEditor();
});

// generic text fields: while one has focus, keys go to it (context "input")
document.addEventListener('focusin', e => {
  const t = e.target;
  if (t === ta || !t.matches('input:not([type=range]), textarea')) return;
  if (['canvas', 'edit-pane'].includes(K.getContext())) { S.prevCtx = K.getContext(); K.setContext('input'); }
});
document.addEventListener('focusout', () => { if (K.getContext() === 'input') K.setContext(S.prevCtx); });

// ================= commands & bindings ================= //
const cmd = K.command;
const nudge = (dx, dy) => () => { for (const el of selected()) M.translate(el, dx, dy); if (S.sel.size) { markDirty(); refresh(); } };
const setTool = t => () => { commitEdit(); cancelOp(); S.tool = t; S.boxSelectNext = false; S.sel.clear(); refresh(); };

cmd('save', 'save diagram', () => (S.fileName ? saveTo(S.fileName) : saveAsDialog()));
cmd('save-as', 'save diagram as…', saveAsDialog);
cmd('open', 'open diagram…', openDialog);
cmd('new-diagram', 'new diagram', () => { if (okToDiscard()) loadDoc(M.newDoc(defaultPalette()), null, false); });
cmd('toggle-keybinds', 'show / hide keybinds', () => { const p = $('keybinds'); p.hidden = !p.hidden; renderKeybinds(); });
cmd('toggle-theme', 'dark / light theme', () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t; localStorage.setItem('diagrammer.theme', t);
});

for (const t of Object.keys(ICONS)) cmd(`tool-${t}`, `${t} tool`, setTool(t));
cmd('grab', 'grab / move selection', startGrab);
cmd('select-all', 'select all', () => { S.sel = new Set(elements().map(e => e.id)); refresh(); });
cmd('deselect-all', 'deselect all', () => { S.sel.clear(); refresh(); });
cmd('select-invert', 'invert selection', () => { S.sel = new Set(elements().filter(e => !S.sel.has(e.id)).map(e => e.id)); refresh(); });
cmd('box-select', 'box select (next drag)', () => { S.boxSelectNext = true; renderStatus(); });
cmd('delete', 'delete selection', () => { if (S.sel.size) { removeIds([...S.sel]); refresh(); } });
cmd('duplicate', 'duplicate and grab', () => { if (!S.sel.size) return; addCopies(selected()); startGrab(); });
cmd('copy', 'copy selection', () => { if (S.sel.size) { S.clipboard = { els: selected().map(M.clone), snap: S.doc.current }; toast(`copied ${S.sel.size}`); } });
cmd('paste', 'paste', () => {
  if (!S.clipboard) return;
  const off = S.clipboard.snap === S.doc.current ? 20 : 0;
  addCopies(S.clipboard.els, off, off); refresh();
});
cmd('edit-text', 'edit text / line label', () => {
  const sel = selected();
  if (sel.length !== 1) return;
  if (sel[0].type === 'text') startEdit(sel[0].id, 'text');
  else if (sel[0].type === 'line') startEdit(sel[0].id, 'label');
});
cmd('toggle-kickback', 'toggle kickback on lines', () => {
  const lines = selected().filter(e => e.type === 'line');
  if (!lines.length) return;
  const v = !lines.every(l => l.kickback);
  lines.forEach(l => (l.kickback = v));
  markDirty(); refresh();
});
const resize = d => () => {
  for (const el of selected()) {
    if ('width' in el) el.width = Math.min(24, Math.max(1, el.width + d));
    if (el.type === 'text') el.size = Math.min(120, Math.max(8, el.size + d * 2));
  }
  if (S.sel.size) { markDirty(); refresh(); }
};
cmd('width-down', 'thinner / smaller', resize(-1));
cmd('width-up', 'thicker / bigger', resize(1));
for (let i = 1; i <= 10; i++) cmd(`color-${i}`, `palette color ${i}`, () => {
  const c = S.doc.palette[i - 1];
  if (!c) return;
  S.color = c;
  if (S.sel.size) applyProp('color', c);
  refresh();
});
cmd('add-color', 'add palette color', () => openColorEditor('add'));
cmd('edit-color', 'edit current palette color', () => openColorEditor('edit', S.doc.palette.indexOf(S.color)));
cmd('focus-edit-pane', 'go to edit pane', () => { if (S.sel.size) { K.setContext('edit-pane'); refresh(); } });
cmd('leave-edit-pane', 'back to canvas', () => { K.setContext('canvas'); refresh(); });
for (let i = 1; i <= 9; i++) cmd(`field-${i}`, `edit field ${i}`, () => activateField(i));
cmd('new-snapshot', 'new snapshot (copy of selected)', () => {
  commitEdit(); cancelGrab();
  const d = S.doc;
  d.snapshots.push(M.newSnapshot(d, M.clone(M.cur(d).elements)));
  d.current = d.snapshots.length - 1; S.sel.clear();
  markDirty(); renderStrip(); refresh();
});
cmd('prev-snapshot', 'previous snapshot', () => selectSnapshot(S.doc.current - 1));
cmd('next-snapshot', 'next snapshot', () => selectSnapshot(S.doc.current + 1));
cmd('rename-snapshot', 'rename snapshot', () => {
  S.renaming = S.doc.current; renderStrip();
  const inp = $('snapstrip').querySelector('.snap-name input');
  K.setContext('rename');
  inp.focus(); inp.select();
  inp.addEventListener('blur', () => K.run('rename-commit'));
});
cmd('rename-commit', 'finish rename', () => {
  if (S.renaming === null) return;
  const v = $('snapstrip').querySelector('.snap-name input')?.value.trim();
  const s = S.doc.snapshots[S.renaming];
  S.renaming = null;
  if (v && v !== s.name) { s.name = v; markDirty(); }
  K.setContext('canvas'); renderStrip(); refresh();
});
cmd('rename-cancel', 'cancel rename', () => { S.renaming = null; K.setContext('canvas'); renderStrip(); refresh(); });
cmd('delete-snapshot', 'delete snapshot', () => {
  const d = S.doc;
  if (d.snapshots.length <= 1) return toast('the last snapshot cannot be deleted', 'danger');
  if (!confirm(`Delete ${M.cur(d).name}?`)) return;
  d.snapshots.splice(d.current, 1);
  d.current = Math.min(d.current, d.snapshots.length - 1); S.sel.clear();
  markDirty(); renderStrip(); refresh();
});
cmd('escape', 'cancel / move tool / deselect', () => {
  if (S.op) return cancelOp();
  if (S.boxSelectNext) { S.boxSelectNext = false; return renderStatus(); }
  if (!$('keybinds').hidden) return K.run('toggle-keybinds');
  if (S.tool !== 'move') return setTool('move')();
  S.sel.clear(); refresh();
});
for (const [n, dx, dy] of [['left', -1, 0], ['right', 1, 0], ['up', 0, -1], ['down', 0, 1]]) {
  cmd(`nudge-${n}`, `nudge ${n}`, nudge(dx, dy));
  cmd(`nudge-${n}-10`, `nudge ${n} ×10`, nudge(dx * 10, dy * 10));
}
cmd('grab-x', 'constrain to x', () => { S.grab.axis = S.grab.axis === 'x' ? null : 'x'; applyGrab(); renderStatus(); });
cmd('grab-y', 'constrain to y', () => { S.grab.axis = S.grab.axis === 'y' ? null : 'y'; applyGrab(); renderStatus(); });
cmd('grab-confirm', 'confirm move', confirmGrab);
cmd('grab-cancel', 'cancel move', cancelGrab);
cmd('text-commit', 'finish editing', commitEdit);
cmd('input-blur', 'leave field', () => document.activeElement?.blur());
cmd('input-commit', 'leave field / new line', () => {
  const a = document.activeElement;
  if (a?.tagName === 'TEXTAREA') { a.setRangeText('\n', a.selectionStart, a.selectionEnd, 'end'); a.dispatchEvent(new Event('input', { bubbles: true })); }
  else a?.blur();
});
cmd('ce-h', 'hue slider', () => $('color-editor').querySelector('[data-ch="H"]').focus());
cmd('ce-l', 'luminosity slider', () => $('color-editor').querySelector('[data-ch="L"]').focus());
cmd('ce-c', 'chroma slider', () => $('color-editor').querySelector('[data-ch="C"]').focus());
cmd('ce-a', 'alpha slider', () => $('color-editor').querySelector('[data-ch="A"]').focus());
cmd('ce-confirm', 'add / update color', confirmColor);
cmd('ce-cancel', 'cancel', closeColorEditor);
cmd('ce-delete', 'delete color', () => S.ce?.mode === 'edit' && deleteColor());
cmd('dlg-confirm', 'confirm', confirmDialog);
cmd('dlg-cancel', 'cancel', closeDialog);
cmd('dlg-up', 'previous file', () => { if (S.dlg?.kind === 'open') { S.dlg.idx = Math.max(0, S.dlg.idx - 1); renderDialogList(); } });
cmd('dlg-down', 'next file', () => { if (S.dlg?.kind === 'open') { S.dlg.idx = Math.min(dlgFiles().length - 1, S.dlg.idx + 1); renderDialogList(); } });

K.context('global');
K.context('canvas', 'global');
K.context('edit-pane', 'canvas');
K.context('color-editor', 'global');
for (const c of ['grab', 'text-edit', 'input', 'dialog', 'rename']) K.context(c);

const B = (ctx, pairs) => pairs.forEach(([chord, c]) => K.bind(ctx, chord, c));
B('global', [['C-s', 'save'], ['C-S-s', 'save-as'], ['C-o', 'open'], ['M-n', 'new-diagram'], ['C-?', 'toggle-keybinds'], ['M-t', 'toggle-theme']]);
B('canvas', [
  ['v', 'tool-move'], ['r', 'tool-box'], ['t', 'tool-text'], ['l', 'tool-line'], ['p', 'tool-brush'],
  ['g', 'grab'], ['a', 'select-all'], ['M-a', 'deselect-all'], ['C-i', 'select-invert'], ['b', 'box-select'],
  ['x', 'delete'], ['<delete>', 'delete'], ['S-d', 'duplicate'], ['C-c', 'copy'], ['C-v', 'paste'],
  ['TAB', 'edit-text'], ['k', 'toggle-kickback'], ['[', 'width-down'], [']', 'width-up'],
  ...Array.from({ length: 10 }, (_, i) => [String((i + 1) % 10), `color-${i + 1}`]),
  ['S-c', 'add-color'], ['M-c', 'edit-color'], ['e', 'focus-edit-pane'],
  ['S-n', 'new-snapshot'], [',', 'prev-snapshot'], ['.', 'next-snapshot'], ['<f2>', 'rename-snapshot'], ['S-<delete>', 'delete-snapshot'],
  ['<left>', 'nudge-left'], ['<right>', 'nudge-right'], ['<up>', 'nudge-up'], ['<down>', 'nudge-down'],
  ['S-<left>', 'nudge-left-10'], ['S-<right>', 'nudge-right-10'], ['S-<up>', 'nudge-up-10'], ['S-<down>', 'nudge-down-10'],
  ['?', 'toggle-keybinds'], ['ESC', 'escape'],
]);
B('edit-pane', [...Array.from({ length: 9 }, (_, i) => [String(i + 1), `field-${i + 1}`]), ['ESC', 'leave-edit-pane']]);
B('grab', [['x', 'grab-x'], ['y', 'grab-y'], ['RET', 'grab-confirm'], ['SPC', 'grab-confirm'], ['ESC', 'grab-cancel']]);
B('text-edit', [['RET', 'text-commit'], ['ESC', 'text-commit']]);
B('input', [['ESC', 'input-blur'], ['RET', 'input-commit']]);
B('color-editor', [['1', 'ce-h'], ['2', 'ce-l'], ['3', 'ce-c'], ['4', 'ce-a'], ['RET', 'ce-confirm'], ['ESC', 'ce-cancel'], ['S-<delete>', 'ce-delete']]);
B('dialog', [['RET', 'dlg-confirm'], ['ESC', 'dlg-cancel'], ['<up>', 'dlg-up'], ['<down>', 'dlg-down']]);
B('rename', [['RET', 'rename-commit'], ['ESC', 'rename-cancel']]);

window.addEventListener('keydown', e => { if (!e.isComposing) K.dispatch(e); }, true);
K.onChange(() => { if (!S.doc) return; renderStatus(); renderEditPane(); updateBadges(); renderKeybinds(); });

// ================= boot ================= //
document.documentElement.dataset.theme = localStorage.getItem('diagrammer.theme') || 'dark';
for (const b of document.querySelectorAll('.header [data-cmd]')) b.insertAdjacentHTML('beforeend', badge(b.dataset.cmd, 'corner'));
try {
  const saved = JSON.parse(localStorage.getItem('diagrammer'));
  loadDoc(saved.doc, saved.fileName, saved.dirty);
} catch {
  loadDoc(M.newDoc(defaultPalette()), null, false);
}
K.setContext('canvas');
document.fonts.ready.then(() => { renderStrip(); refresh(); });
window.addEventListener('beforeunload', e => { if (S.dirty) { localStorage.setItem('diagrammer', JSON.stringify({ doc: S.doc, fileName: S.fileName, dirty: S.dirty })); } });
window.__diagrammer = S; // for debugging
