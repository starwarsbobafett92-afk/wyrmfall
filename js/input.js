// One input layer for keyboard, mouse, touch and controllers. Everything becomes a few named actions:
// up/down/left/right, a (O), b (P), team (Space), menu, help, view, chat, swap (Tab), prev, next, seat1-6.
import { $, h, fill, keyboard } from './ui.js';
const CODES = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyO: 'a', KeyP: 'b', Space: 'team', Tab: 'swap', Escape: 'menu', KeyH: 'help', KeyV: 'view', Enter: 'chat', NumpadEnter: 'chat', Digit1: 'seat1', Digit2: 'seat2', Digit3: 'seat3', Digit4: 'seat4', Digit5: 'seat5', Digit6: 'seat6', Numpad6: 'seat6', Numpad5: 'seat5', Numpad1: 'seat1', Numpad2: 'seat2', Numpad3: 'seat3', Numpad4: 'seat4' };
const BY_KEY = { w: 'up', s: 'down', a: 'left', d: 'right', o: 'a', p: 'b', ' ': 'team', h: 'help', v: 'view' };
const PAD = ['a', 'b', 'help', 'team', 'prev', 'next', 'b', 'a', 'swap', 'menu', null, 'view', 'up', 'down', 'left', 'right'];
const LABEL = {
  key: { swap: 'TAB', move: 'WASD', lr: 'A D', ud: 'W S', a: 'O', b: 'P', team: 'SPACE', help: 'H', menu: 'ESC', view: 'V' },
  pad: { swap: 'VIEW', move: 'STICK', lr: '◀ ▶', ud: '▲ ▼', a: 'A', b: 'B', team: 'Y', help: 'X', menu: 'START', view: 'R3' },
  ps: { swap: 'CREATE', move: 'STICK', lr: '◀ ▶', ud: '▲ ▼', a: '✕', b: '○', team: '△', help: '□', menu: 'OPTIONS', view: 'R3' },
  touch: { swap: 'CREW', move: 'DRAG', lr: 'TAP', ud: 'TAP', a: 'TAP', b: 'TAP', team: 'TAP', help: 'HELP', menu: 'MENU', view: 'VIEW' },
};
const DIRS = ['up', 'down', 'left', 'right'], isText = t => t?.matches?.('input[type=text],textarea'), shown = e => e && !e.hidden;

export class Input {
  constructor(app) {
    this.app = app; this.keys = new Set(); this.holds = new Map(); this.pad = { x: 0, y: 0, rx: 0, ry: 0, on: new Set(), rep: {} }; this.mode = matchMedia('(pointer:coarse)').matches ? 'touch' : 'key'; this.mouse = { x: 0, y: 0, left: false, right: false, used: false };
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false)); addEventListener('blur', () => this.reset());
    addEventListener('gamepadconnected', e => { this.setMode('pad', e.gamepad); app.padNote?.(true); }); addEventListener('gamepaddisconnected', () => { this.pad.on.clear(); this.pad.x = this.pad.y = this.pad.rx = this.pad.ry = 0; this.setMode('key'); app.padNote?.(false); });
    // The browser reports a second mouse button as a move, so read the full button state every time.
    const ptr = e => {
      if (e.pointerType === 'mouse' || !e.pointerType) { const m = this.mouse, on = e.target === this.canvas || e.type !== 'pointerdown' && (m.left || m.right); const L = !!(e.buttons & 1), Rr = !!(e.buttons & 2); if (e.type === 'pointerdown' && !on) return this.aimAt(e); const was = m.right; if (on && L && !m.left) this.from(e); m.left = on && L; m.right = on && Rr; if (m.right && !was) this.app.stations?.mouseRight(); }
      else if (e.type === 'pointerdown') { this.setMode('touch'); if (e.target === this.canvas) { this.finger = e.pointerId; this.from(e); this.mouse.left = true; } else return; } else if (e.pointerId !== this.finger) return; else if (e.type === 'pointerup') { this.finger = null; this.mouse.left = false; }
      this.aimAt(e);
    };
    this.canvas = $('#view'); for (const t of ['pointerdown', 'pointermove', 'pointerup']) addEventListener(t, ptr);
    this.canvas.addEventListener('pointerdown', () => document.activeElement?.blur?.()); this.canvas.addEventListener('contextmenu', e => e.preventDefault());
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { this.holds.delete(e.pointerId); if (t === 'pointercancel') { this.finger = null; this.mouse.left = this.mouse.right = false; } });
  }
  from(e) { this.mouse.sx = e.clientX / innerWidth * 2 - 1; this.mouse.sy = 1 - e.clientY / innerHeight * 2; } // where a drag began
  aimAt(e) { const m = this.mouse; m.x = e.clientX / innerWidth * 2 - 1; m.y = 1 - e.clientY / innerHeight * 2; m.used = true; if (e.pointerType === 'mouse' && this.mode === 'pad' && Math.hypot(e.movementX, e.movementY) > 3) this.setMode('key'); }
  reset() { this.keys.clear(); this.holds.clear(); this.mouse.left = this.mouse.right = false; }
  setMode(m, pad) { if (m === 'pad' && /054c|dualsense|dualshock|playstation|sony/i.test(pad?.id || this.padId || '')) m = 'ps'; if (pad) this.padId = pad.id; if (m === this.mode) return; this.mode = m; document.body.dataset.input = m; this.bar(); for (const k of document.querySelectorAll('kbd[data-k]')) k.textContent = this.label(k.dataset.k); }
  label(k) { return (LABEL[this.mode] || LABEL.key)[k] || LABEL.key[k] || k; }
  hold(name, id) { this.holds.set(id, name); this.press(name); } // on-screen buttons

  key(e, down) {
    const a = CODES[e.code] || BY_KEY[e.key?.toLowerCase?.()] || (e.key === 'Escape' ? 'menu' : e.key === 'Enter' ? 'chat' : e.key?.startsWith('Arrow') ? e.key.slice(5).toLowerCase() : null);
    if (!down) { if (a) this.keys.delete(a + e.code); return; } if (isText(e.target)) { if (e.key === 'Escape') e.target.blur(); return; } if (!a || e.ctrlKey || e.metaKey || e.altKey) return; if (this.mode !== 'key') this.setMode('key'); if (a === 'swap' && (this.layer() || !this.app.inBattle)) return; // Tab walks through menus as usual
    const menus = !!this.layer(), form = e.target.matches?.('input[type=range],select'); if (menus && form && (DIRS.includes(a) && (e.key.startsWith('Arrow') && (e.target.matches('select') || ['left', 'right'].includes(a))))) return; // the slider or list handles its own arrows
    if (menus && (a === 'chat' || a === 'team') && e.target.matches?.('button,summary,input,select')) return; // the browser presses the focused button
    if (a !== 'chat' || !menus) e.preventDefault(); if (!menus && e.target.matches?.('button')) e.target.blur();
    if (e.repeat && !(menus && DIRS.includes(a))) return; this.keys.add(a + e.code); this.press(a);
  }
  down(name) { for (const k of this.keys) if (k.startsWith(name) && CODES[k.slice(name.length)] === name || k === name) return true; for (const k of this.holds.values()) if (k === name) return true; return this.pad.on.has(name); }
  held(name) { return this.app.blocked() ? false : this.down(name) || name === 'a' && this.down('team'); }
  get move() { if (this.app.blocked()) return { x: 0, y: 0 }; const c = v => Math.min(1, Math.max(-1, v)); return { x: c((this.down('right') ? 1 : 0) - (this.down('left') ? 1 : 0) + (this.pad.on.size && (this.pad.on.has('left') || this.pad.on.has('right')) ? 0 : this.pad.x)), y: c((this.down('up') ? 1 : 0) - (this.down('down') ? 1 : 0) + (this.pad.on.has('up') || this.pad.on.has('down') ? 0 : this.pad.y)) }; }

  // ----- controllers -----
  poll(dt) {
    const g = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected && p.buttons.length >= 10); if (!g) return; const P = this.pad, now = new Set(), dz = v => Math.abs(v) < .2 ? 0 : (v - Math.sign(v) * .2) / .8;
    g.buttons.forEach((b, i) => { if (PAD[i] && (b.pressed || b.value > .4)) now.add(PAD[i]); }); P.x = dz(g.axes[0] || 0); P.y = -dz(g.axes[1] || 0); P.rx = dz(g.axes[2] || 0); P.ry = -dz(g.axes[3] || 0);
    if (now.size || P.x || P.y || P.rx || P.ry) this.setMode('pad', g);
    const dirs = new Set(DIRS.filter(d => now.has(d))); if (P.x > .55) dirs.add('right'); if (P.x < -.55) dirs.add('left'); if (P.y > .55) dirs.add('up'); if (P.y < -.55) dirs.add('down');
    const L = this.layer(); if (L) { if (P.ry) { const s = this.scroller(L); if (s) s.scrollTop -= P.ry * dt * 900; } if (this.mode !== 'touch' && this.mode !== 'key') this.settle(L); }
    const was = P.on, wasD = P.dirs || new Set(); P.on = now; P.dirs = dirs; for (const a of now) if (!was.has(a) && !DIRS.includes(a)) this.press(a, 'pad');
    for (const d of DIRS) { if (!dirs.has(d)) { P.rep[d] = 0; continue; } if (!wasD.has(d)) { P.rep[d] = .4; this.press(d, 'pad'); } else if (this.layer() && (P.rep[d] -= dt) <= 0) { P.rep[d] = .13; this.press(d, 'pad'); } }
  }
  rumble(k = .5, ms = 160) { if (this.mode !== 'pad' && this.mode !== 'ps') return; const g = [...(navigator.getGamepads?.() || [])].find(Boolean); g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k * .6 })?.catch?.(() => {}); }

  // ----- menus: move between buttons with the keys or stick -----
  layer() { return [$('#osk'), $('#ask'), $('#vote'), $('#modal'), $('#menu')].find(shown); }
  press(a, src) {
    const app = this.app; const L = this.layer(); if (!L) return app.inBattle && app.stations.press(a);
    if (DIRS.includes(a)) return this.go(L, a, src); if (a === 'a') return this.click(L, src); if (L.id === 'osk' && a === 'help') return L.dispatchEvent(new Event('rub')); if (a === 'menu' && src === 'pad' && L.id === 'menu') return this.focus(this.first(L)); if (a === 'b' || a === 'menu') return this.back(L); if (a === 'team' || a === 'chat') return this.click(L); if (L.id === 'menu' && (a === 'prev' || a === 'next')) app.menus.cycle(a === 'next' ? 1 : -1);
  }
  list(L) { return [...L.querySelectorAll('button,input,select,summary')].filter(e => !e.disabled && e.checkVisibility() && e.getClientRects().length && !e.closest('[data-nopad]')); }
  first(L) { return [...L.querySelectorAll('[data-first],.primary')].find(e => !e.disabled && e.getClientRects().length) || this.list(L)[0]; }
  focus(e) { if (!e) return; e.focus({ focusVisible: true, preventScroll: true }); if (!e.closest('.golaunch,nav')) e.scrollIntoView({ block: 'center', behavior: 'smooth' }); this.bar(); }
  scroller(L) { return [L.querySelector('.body'), L].find(e => e && e.scrollHeight > e.clientHeight + 4); }
  // With a controller something is always selected, whatever has just opened or been redrawn.
  settle(L) { const c = document.activeElement; if (L.contains(c) && c !== L && c.getClientRects().length && !c.disabled) return; this.focus(this.near(L) || this.first(L)); }
  near(L) { const w = this.wasAt; if (!w || w.L !== L.id || performance.now() - w.t > 1500) return null; return this.list(L).find(e => e.textContent === w.s && w.s); }
  // The strip along the bottom that says what the controller buttons do right now.
  bar() {
    const b = $('#padbar'), L = this.layer(), on = !!L && (this.mode === 'pad' || this.mode === 'ps'); if (!b) return; b.hidden = !on; if (!on) return; const c = document.activeElement, K = k => this.label(k), t = L.id === 'osk' ? [[K('a'), 'Type'], [K('help'), 'Delete'], [K('b'), 'Done']] : [[K('a'), isText(c) ? 'Edit' : 'Select'], [K('b'), 'Back'], ...(c?.type === 'range' || c?.tagName === 'SELECT' ? [['◀ ▶', 'Change']] : []), ...(L.id === 'menu' && L.querySelector('nav') ? [[this.mode === 'ps' ? 'L1 R1' : 'LB RB', 'Tabs']] : []), ...(this.scroller(L) ? [['RIGHT STICK', 'Scroll']] : [])];
    const s = t.map(x => x.join()).join(); if (this.barKey === s) return; this.barKey = s; fill(b, t.map(([k, l]) => h('span', {}, h('kbd', {}, k), l)));
  }
  go(L, d, src) {
    const c = document.activeElement; if (!L.contains(c) || c === L) return this.focus(this.first(L));
    this.wasAt = null; if (src === 'pad' && (d === 'left' || d === 'right')) { const s = d === 'right' ? 1 : -1; if (c.type === 'range') { c.value = +c.value + s * (c.step * 2); c.dispatchEvent(new Event('input', { bubbles: true })); return; } if (c.tagName === 'SELECT') { c.selectedIndex = Math.min(c.options.length - 1, Math.max(0, c.selectedIndex + s)); c.dispatchEvent(new Event('change', { bubbles: true })); return; } }
    const box = e => (/^(checkbox|range|select-one)$/.test(e.type) && e.closest('label') || e).getBoundingClientRect(); // a tick box counts as its whole row
    const r = box(c), cx = r.left + r.width / 2, cy = r.top + r.height / 2, H = d === 'left' || d === 'right', sg = d === 'right' || d === 'down' ? 1 : -1; let best = null, bs = 1e9; const stuck = e => !!e.closest('.golaunch,nav');
    for (const e of this.list(L)) { if (e === c) continue; const q = box(e), main = H ? (sg > 0 ? q.left - r.right : r.left - q.right) : (sg > 0 ? q.top - r.bottom : r.top - q.bottom); if (main < -3) continue; const off = H ? Math.max(0, q.top - cy, cy - q.bottom) : Math.max(0, q.left - cx, cx - q.right); if (H && off > r.height * 1.5) continue; const s = Math.max(0, main) + off * 2.2 + (stuck(e) !== stuck(c) ? 5000 : 0); if (s < bs) { bs = s; best = e; } } if (best) this.focus(best); else if (!H) { const s = this.scroller(L); if (s) s.scrollBy({ top: sg * 140, behavior: 'smooth' }); }
  }
  click(L, src) { const c = document.activeElement; if (!L.contains(c) || c === L) return this.focus(this.first(L)); if (c.type === 'range' || c.tagName === 'SELECT') return; if (isText(c)) return src === 'pad' ? keyboard(c) : c.form?.requestSubmit(); this.wasAt = { L: L.id, s: c.textContent, t: performance.now() }; c.click(); }
  back(L) { const b = L.querySelector('[data-back]'); if (b) b.click(); else if (L.id === 'menu') this.app.menus.back(); }
}
