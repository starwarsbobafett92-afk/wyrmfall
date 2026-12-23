// Battle HUD and the four stations. Every station uses the same controls (move + O + P), and one
// prompt in the middle of the screen always says the single most useful thing to do next.
import { h, $, fill } from './ui.js';
import { ROLES, ROLE_INFO, CONTROLS, LESSONS, ELEMENTS, SYSTEMS, ATTACKS, LANES, SECTOR, FIELD, inLane } from './data.js';
import { stepShip, sysEff } from './sim.js';
import { play } from './audio.js';
import { save, store } from './save.js';
const cl = (v, a, b) => Math.min(b, Math.max(a, v)), ARROW = { left: '←', up: '↑', down: '↓', right: '→' }, NOTE = ['left', 'up', 'down', 'right'], SYS = Object.keys(SYSTEMS), COL = Object.keys(ELEMENTS), GO = { L: 'Fly RIGHT →', R: '← Fly LEFT', U: 'Fly DOWN ↓', D: 'Fly UP ↑', C: '← Fly to a side →' };
const PART = { head: 'HEAD', chest: 'CHEST', wingL: 'WING', wingR: 'WING', tail: 'TAIL' }, RED = '#ff5a4a', GOLD = '#ffd86a', GREEN = '#7dffb0';
export const key = (app, k) => h('kbd', { 'data-k': k }, app.input.label(k));
// First-time practice, one step at a time: [id, lesson, key, words, when it makes sense, words after]
const STEPS = {
  pilot: [['fly', 0, 'move', 'Fly the ship around'], ['roll', 0, 'a', 'Press to roll. Nothing hurts you mid-roll'], ['grab', 0, 'move', 'Fly into the glowing pickups', S => S.ents.some(e => ['scrap', 'patch', 'torp', 'cache'].includes(e.k) && e.z < -8)]],
  gunner: [['aim', 0, 'move', 'Aim at the dragon', S => S.phase === 'fight'], ['fire', 0, 'a', 'Hold to shoot it', S => S.phase === 'fight'], ['torp', 1, 'b', 'Fire a torpedo for big damage', S => S.phase === 'fight' && S.torps > 0]],
  engineer: [['pick', 0, 'lr', 'Pick a ship part'], ['power', 1, 'b', 'Send extra power to that part'], ['colour', 2, 'ud', 'Change the shield colour']],
  captain: [['scan', 0, 'move', 'Put the ring on the gold dot and hold it there', S => S.phase === 'fight' && S.scanCd <= 0 && !S.weak]],
};

export class Stations {
  constructor(app) { this.app = app; this.root = $('#hud'); this.local = null; this.aimP = { x: 0, y: 0 }; }
  get in() { return this.app.input; }
  act(a, v) { this.app.session?.act(a, v); }
  start(cfg, role) { this.cfg = cfg; this.role = null; this.local = null; this.S = null; this.sel = 'eng'; this.sentAt = 0; this.shotT = 0; this.fixT = 0; this.flown = 0; this.saidIntro = 0; this.ck = null; this.aimP = { x: 0, y: .1 }; this.build(); this.setRole(role); this.root.hidden = false; }
  stop() { this.root.hidden = true; this.S = null; this.in.reset(); this.briefBy = 0; document.body.classList.remove('gunner'); }
  get L() { return this.cfg?.lesson ?? 3; }

  build() {
    const sec = SECTOR[this.cfg.sector], e = this.e = {}, tap = k => ({ onpointerdown: ev => { ev.preventDefault(); this.in.hold(k, ev.pointerId); } });
    fill(this.root,
      h('div.boss', {}, h('div.boss-name', {}, h('b', {}, sec.dragon), ' ' + sec.title), h('div.bar.bossbar', {}, e.hpLag = h('i.lag'), e.hp = h('i.hp')), e.syncBox = h('div.sync', { hidden: this.L < 2 }, h('span', {}, 'CREW STRIKE'), h('div.bar', {}, e.sync = h('i')))),
      e.crew = h('div.crewlist'), e.logEl = h('div.log', { role: 'log' }), e.alert = h('div.alert', { 'aria-live': 'polite' }),
      e.now = h('button.now', { hidden: true, onpointerdown: ev => { ev.preventDefault(); if (this.nowKey && !['move', 'lr', 'ud'].includes(this.nowKey)) this.in.hold(this.nowKey, ev.pointerId); } }, e.nowK = h('kbd'), e.nowT = h('b'), e.nowS = h('span'), e.nowB = h('div.bar', { hidden: true }, e.nowF = h('i'))),
      h('div.health', {}, h('div', {}, h('span', {}, 'HULL'), h('div.bar', {}, e.hullB = h('i.hull')), e.hull = h('b', {}, '')), h('div', {}, h('span', {}, 'SHIELD'), h('div.bar', {}, e.shdB = h('i')), e.shd = h('b', {}, ''))),
      e.panel = h('div.station'), e.brief = h('div.brief', { hidden: true }), e.ret = h('div.reticle', { hidden: true }), e.nums = h('div.nums'), e.vig = h('div.vignette'),
      h('div.corner', {}, h('button', { onclick: () => this.brief(true) }, key(this.app, 'help'), 'HELP'), h('button', { onclick: () => this.app.pauseMenu() }, key(this.app, 'menu'), 'MENU')));
    this.tap = tap;
  }
  crewList() { const L = this.app.lobby?.players || [], me = this.app.meId(); fill(this.e.crew, ROLES.map(r => { const p = L.find(x => x.role === r), I = ROLE_INFO[r]; return h('button.seat' + (p ? p.id === me ? '.me' : '.human' : ''), { style: { '--c': I.color }, title: !p ? 'Take this seat' : p.npc ? 'Swap seats with ' + p.name : '', onclick: () => this.app.takeSeat(r) }, h('kbd', {}, I.key), h('span', {}, I.name), h('small', {}, p ? p.id === me ? 'You' : p.name + (p.npc ? ' (NPC)' : '') : 'Autopilot')); })); }
  setRole(r) {
    if (r === this.role) { this.crewList(); return; } this.role = r; this.local = null; this.in.reset(); this.ck = null; const p = this.e.panel; document.body.classList.toggle('gunner', r === 'gunner'); this.e.ret.hidden = r !== 'gunner'; p.className = 'station ' + r; p.style.setProperty('--c', ROLE_INFO[r].color); this.do = {}; this['ui_' + r](p); this.crewList(); this.closeBrief(); if (!save.seenHelp[r + this.L]) this.brief(true);
  }
  // The one-card briefing: your job, your buttons, and what is new this hunt.
  brief(on) {
    const b = this.e.brief; if (!on || !b.hidden) return this.closeBrief(); this.briefBy = 1; b.hidden = false; const I = ROLE_INFO[this.role], L = this.L, rows = CONTROLS[this.role].filter(c => c[2] <= L), fresh = !save.seenHelp[this.role + L] && L > 0; if (L >= 2) rows.push(['team', 'Crew Strike: everyone presses together when the bar is full', 2]); b.style.setProperty('--c', I.color);
    fill(b, h('h3', {}, 'You are the ' + I.name), h('p', {}, I.blurb), rows.map(([k, t, n]) => h('div.ctl' + (fresh && n === L ? '.new' : ''), {}, key(this.app, k), h('span', {}, t), fresh && n === L ? h('em', {}, 'NEW') : null)), L < 3 && fresh ? h('p.dim', {}, LESSONS[L].text) : null, h('button.primary.huge', { onclick: () => this.closeBrief() }, 'Got it ', key(this.app, 'a')));
  }
  closeBrief() { const b = this.e?.brief; if (!b || b.hidden) return; b.hidden = true; this.briefBy = 0; save.seenHelp[this.role + this.L] = 1; store(); }

  // ---------- station layouts: a picture or two, and one or two big buttons ----------
  btn(k, label, small = '') { const o = this.do[k] = {}; return o.el = h('button.do', this.tap(k), key(this.app, k), h('b', {}, label), o.s = h('small', {}, small)); }
  ui_pilot(p) { this.plot = h('canvas', { width: 300, height: 162, 'aria-label': 'Map of where the ship can fly. Red is danger.' }); fill(p, h('div.con', {}, h('div.lbl', {}, 'MAP'), this.plot), this.btn('a', 'Roll')); }
  ui_gunner(p) { const e = this.e; fill(e.ret, h('div.r-ring'), h('div.r-dot'), h('div.r-heat', {}, e.rh = h('i'))); fill(p, h('div.con.gun', {}, h('div.lbl', {}, e.gunLbl = h('span', {}, 'GUN HEAT')), h('div.bar.heat', {}, e.heat = h('i'))), this.btn('a', 'Shoot'), this.L ? this.btn('b', 'Torpedo') : null); }
  ui_engineer(p) {
    const e = this.e; e.sys = {}; const cols = SYS.map(k => { const I = SYSTEMS[k], o = e.sys[k] = {}; return o.el = h('button.sys', { onpointerdown: ev => { ev.preventDefault(); this.pick(k); } }, h('b', {}, I.name), o.hp = h('em', {}, 'OK'), h('div.bar', {}, o.fill = h('i')), h('small', {}, I.hint), o.pw = h('u', {}, 'EXTRA POWER')); });
    fill(p, h('div.con.eng', {}, h('div.syses', {}, cols), this.L > 1 ? h('div.cols', {}, h('span', {}, 'SHIELD COLOUR'), e.pols = COL.map(k => h('button.pol', { style: { '--c': ELEMENTS[k].color }, 'data-k': k, onpointerdown: ev => { ev.preventDefault(); this.act('pol', k); this.learn('colour'); } }, ELEMENTS[k].glyph + ' ' + ELEMENTS[k].name))) : null), this.btn('a', 'Repair', 'hold'), this.L ? this.btn('b', 'Power up') : null);
  }
  ui_captain(p) {
    const e = this.e; this.tune = { x: .3, y: .5, tx: .62, ty: .6, lock: 0 }; const drag = ev => { if (ev.type === 'pointerdown') this.scopeId = ev.pointerId; if (this.scopeId !== ev.pointerId || !(ev.buttons || ev.pointerType !== 'mouse')) return; const r = e.scope.getBoundingClientRect(); this.tune.x = cl((ev.clientX - r.left) / r.width, 0, 1); this.tune.y = cl(1 - (ev.clientY - r.top) / r.height, 0, 1); };
    e.scope = h('canvas', { width: 300, height: 170, 'aria-label': 'Scanner', onpointerdown: drag, onpointermove: drag, onpointerup: () => this.scopeId = null });
    fill(p, h('div.con.next', {}, h('div.lbl', {}, 'NEXT ATTACK'), e.thr = h('div.threat', {})), h('div.con.scan', {}, h('div.lbl', {}, e.scanL = h('span', {}, 'SCANNER'), h('span.sp'), e.scanS = h('span', {}, '')), e.scope, e.song = h('div.seq', { hidden: true })), this.btn('a', 'Warn crew'), this.L ? this.btn('b', 'Call help') : null);
  }

  // ---------- input: named actions from any device ----------
  press(a) {
    const S = this.S, r = this.role; if (!S) return a === 'menu' ? this.app.pauseMenu() : 0;
    if (this.briefBy) { if (['a', 'b', 'team', 'chat', 'menu', 'help'].includes(a)) { this.in.reset(); this.closeBrief(); play('click'); } return; }
    if (a.startsWith('seat')) return this.app.takeSeat(ROLES[a[4] - 1]); if (a === 'menu') return this.app.pauseMenu(); if (a === 'help') return this.brief(true); if (a === 'view') return this.app.toggleView(); if (a === 'chat') return this.app.openChat();
    if (a === 'prev' || a === 'next') { const i = ROLES.indexOf(r), free = [1, 2, 3].map(n => ROLES[(i + (a === 'next' ? n : 4 - n)) % 4]).find(q => { const p = this.app.lobby?.players.find(x => x.role === q); return !p || p.npc; }); return free ? this.app.takeSeat(free) : play('deny'); }
    if (S.struggle && (a === 'team' || a === 'a')) { this.act('heave'); this.app.world.shake(.08); play('small'); return; }
    if (a === 'team') { if (this.L > 1 && S.phase === 'fight' && (S.sync >= 100 || S.strike)) return this.act('strike'); a = 'a'; }
    this['do_' + r](a, S);
  }
  no(k, why) { play('deny'); const o = this.do[k]; if (!o) return; o.why = why; o.until = performance.now() + 1600; o.el.classList.remove('no'); void o.el.offsetWidth; o.el.classList.add('no'); }
  do_pilot(a) { if (a !== 'a') return; if ((this.local?.rollE ?? 1) >= 1 && !(this.local?.rollT > 0)) { this.wantRoll = true; this.learn('roll'); } else if (!(this.local?.rollT > 0)) this.no('a', 'Refilling'); }
  do_gunner(a, S) { if (a === 'a' && S.gun.over > 0) this.no('a', 'Too hot'); if (a === 'b' && this.L) { if (S.phase !== 'fight') return this.no('b', 'Not yet'); if (S.torps <= 0) return this.no('b', 'Empty: needs pickups'); this.act('torp', { p: this.aimed?.g === 'd' && this.aimed.p !== 'body' ? this.aimed.p : S.weak?.p || 'chest' }); this.learn('torp'); } }
  mouseRight() { if (this.app.inBattle && this.role === 'gunner' && !this.app.blocked()) this.press('b'); }
  pick(k) { this.sel = k; play('click'); this.learn('pick'); }
  do_engineer(a, S) {
    const i = SYS.indexOf(this.sel); if (a === 'left') this.pick(SYS[(i + 3) % 4]); if (a === 'right') this.pick(SYS[(i + 1) % 4]); if (a === 'a' && !this.canFix(S)) this.no('a', 'Nothing broken');
    if (a === 'b' && this.L) { if (S.over?.k === this.sel) this.no('b', 'Already on'); else { this.act('over', this.sel); this.learn('power'); } }
    if (this.L > 1 && (a === 'up' || a === 'down')) { const n = COL.indexOf(S.pol); this.act('pol', COL[(n + (a === 'up' ? 2 : 1)) % 3]); this.learn('colour'); }
  }
  canFix(S) { return S.phase === 'fight' && (S.sys[this.sel] < 100 || S.hull < S.st.hull - .5); }
  do_captain(a, S) {
    if (S.song && NOTE.includes(a)) return this.act('note', NOTE.indexOf(a));
    if (a === 'a') { if (!S.threat) this.no('a', 'No attack yet'); else if (S.relay.lane || S.threat.live) this.no('a', 'Crew knows'); else { this.act('warn'); this.learn('warn'); } }
    if (a === 'b' && this.L) { if (S.resolve < 100) this.no('b', 'Bar not full'); else this.act('call'); }
  }
  learn(id) { const k = this.role + ':' + id; if (save.seenHelp[k] || !STEPS[this.role].some(s => s[0] === id)) return; save.seenHelp[k] = 1; store(); play('perfect'); this.alert('Nice!', GREEN); }

  // ---------- what should I do right now? Returns [key, words, small words, colour, bar] ----------
  now(S) {
    const r = this.role, L = this.L, th = S.threat; if (S.phase !== 'fight' && S.phase !== 'intro') return null;
    if (S.struggle) return ['team', 'It grabbed us! Press fast!', 'Everyone', RED, S.struggle.v];
    if (S.phase === 'fight' && L > 1) { if (S.strike) return S.strike.by[r] ? [null, 'Crew Strike charging…', ROLES.filter(q => S.strike.by[q]).length + ' of 4', GOLD] : ['team', 'Join the Crew Strike!', '', GOLD]; }
    if (r === 'pilot' && th?.lane && (S.relay.lane || th.live) && ['breath', 'charge'].includes(th.a)) { const sh = this.local || S.ship, c = { L: -14, C: 0, R: 14 }[th.lane], bad = th.a === 'charge' ? Math.abs(sh.x - c) < 10.5 : inLane(th.lane, sh.x, sh.y); return bad ? ['move', GO[th.lane], ATTACKS[th.a].name + ' on the ' + LANES[th.lane].toLowerCase(), RED] : [null, 'Safe here. Stay put', '', GREEN]; }
    if (r === 'captain') { if (S.song) return ['move', 'Copy the tune to stop the roar', S.song.seq.map((n, i) => i < S.song.i ? '✓' : ARROW[NOTE[n]]).join(' '), GOLD]; if (th && !th.live && !S.relay.lane) return ['a', 'Attack coming. Warn the crew!', '', RED]; }
    if (r === 'engineer') { if (L > 1 && th && S.relay.elem && S.pol !== th.e) return ['ud', `Make the shield ${ELEMENTS[th.e].name.toUpperCase()}`, 'It blocks the next attack', ELEMENTS[th.e].color]; const w = SYS.slice().sort((a, b) => S.sys[a] - S.sys[b])[0]; if (S.sys[w] < 70) return this.sel === w ? ['a', `Hold to repair the ${SYSTEMS[w].name}`, '', RED] : ['lr', `${SYSTEMS[w].name} are damaged. Pick them`.replace('Scanner are damaged. Pick them', 'Scanner is damaged. Pick it'), '', RED]; }
    if (r === 'gunner') { if (S.gun.over > 0) return [null, 'Guns too hot. Wait a moment', '', RED]; if (th?.brk != null && !th.live) return ['a', th.a === 'nova' ? 'Shoot to stop the NOVA!' : 'Shoot to stop its CHARGE!', '', RED, th.brk * 100]; if (S.weak) return ['a', `Shoot the gold gem on its ${PART[S.weak.p]}`, 'Triple damage', GOLD]; }
    if (S.phase === 'fight' && L > 1 && S.sync >= 100) return ['team', 'Crew Strike ready!', '', GOLD];
    const st = STEPS[r].find(s => s[1] <= L && !save.seenHelp[r + ':' + s[0]] && (!s[4] || s[4](S))); if (st) return [st[2], st[3], 'Try it', '#5ab8ff'];
    if (r === 'captain' && L && S.resolve >= 100) return ['b', 'Help is ready. Call it in', '', GREEN]; if (r === 'captain' && S.phase === 'fight' && !S.weak && S.scanCd <= 0) return ['move', 'Find a weak point', 'Ring on the gold dot', '#ffd05a']; if (r === 'engineer' && S.phase === 'fight' && S.hull < S.st.hull * .9) return ['a', 'Hold to patch the hull', '', GREEN]; return null;
  }
  showNow(n) {
    const e = this.e, k = n ? [n[0], n[1], n[2], n[3]].join('|') : ''; if (k !== this.ck) { this.ck = k; e.now.hidden = !n; this.nowKey = n?.[0]; if (n) { e.now.style.setProperty('--c', n[3]); e.nowK.hidden = !n[0]; if (n[0]) { e.nowK.dataset.k = n[0]; e.nowK.textContent = this.in.label(n[0]); } e.nowT.textContent = n[1]; e.nowS.textContent = n[2] || ''; } } if (n) { e.nowB.hidden = n[4] == null; if (n[4] != null) e.nowF.style.width = cl(n[4], 0, 100) + '%'; }
  }

  // ---------- per-frame ----------
  frame(dt, world) {
    const S = this.S; if (!S) return null; const live = S.phase === 'fight', I = this.in, mv = I.move, m = this.role === 'gunner' ? this.aimP : I.mouse; world.look.x += ((m.x || 0) - world.look.x) * Math.min(1, dt * 6); world.look.y += ((m.y || 0) - world.look.y) * Math.min(1, dt * 6);
    if (this.role === 'pilot') {
      this.local ||= { ...S.ship }; const d = this.dragMove(), inp = { x: cl(mv.x + d.x, -1, 1), y: cl(mv.y + d.y, -1, 1), roll: this.wantRoll }; this.wantRoll = false; if (save.opts.invert) inp.y = -inp.y; if (inp.x || inp.y) { this.flown += dt; if (this.flown > 1.2) this.learn('fly'); }
      if (!this.app.frozen()) { if (stepShip(this.local, inp, S, dt)) { this.act('roll'); play('roll'); } this.sentAt -= dt; if (this.sentAt <= 0) { this.sentAt = .05; const L = this.local; this.act('helm', { x: L.x, y: L.y, vx: L.vx, vy: L.vy, rollT: L.rollT, rollDir: L.rollDir, rollE: L.rollE }); } } this.drawPlot(S); const n = Math.floor(this.local.rollE); this.say2('a', n ? n + ' ready' : 'Refilling', n > 0);
    } else if (this.role === 'gunner') this.gunFrame(dt, S, world, live, mv); else if (this.role === 'engineer') this.engFrame(dt, S); else this.capFrame(dt, S, live, mv);
    this.showNow(this.briefBy ? null : this.now(S)); return this.role === 'pilot' ? this.local : null;
  }
  // Drag anywhere to steer with a finger or the mouse.
  dragMove() { const m = this.in.mouse; if (!m.left || this.app.blocked()) return { x: 0, y: 0 }; return { x: cl((m.x - m.sx) * innerWidth / 120, -1, 1), y: cl((m.y - m.sy) * innerHeight / 120, -1, 1) }; }
  say2(k, t, ready = true) { const o = this.do[k]; if (!o) return; if (o.until > performance.now()) t = o.why; if (o.s.textContent !== t) o.s.textContent = t; o.el.classList.toggle('off', !ready); }
  gunFrame(dt, S, world, live, mv) {
    const I = this.in, m = I.mouse, w = S.st.weapon, e = this.e, A = this.aimP, sx = cl(mv.x + I.pad.rx, -1, 1), sy = cl(mv.y + I.pad.ry, -1, 1), stick = !this.app.blocked() && (sx || sy); if (stick) { const slow = this.aimed?.g ? .55 : 1; A.x = cl(A.x + sx * dt * 1.15 * slow, -.97, .97); A.y = cl(A.y + sy * dt * 1.5 * slow, -.95, .95); this.keyAim = true; m.used = false; } else if (m.used) { A.x = m.x; A.y = m.y; this.keyAim = false; }
    const a = world.aim(A.x, A.y, w.assist * (this.keyAim ? 1.9 : 1.15)); this.aimed = a; const px = (A.x + 1) / 2 * innerWidth, py = (1 - A.y) / 2 * innerHeight; this.px = px; this.py = py; e.ret.style.transform = `translate(${px}px,${py}px)`; e.ret.classList.toggle('on', !!a?.g); e.ret.classList.toggle('weak', a?.g === 'd' && a.p === S.weak?.p && !!S.weak); this.shotT -= dt; if (live && a?.g === 'd') { this.onD = (this.onD || 0) + dt; if (this.onD > .4) this.learn('aim'); }
    if (live && !this.app.blocked() && (I.held('a') || m.left) && S.gun.over <= 0 && this.shotT <= 0 && !S.struggle && a) { this.shotT = 1 / w.rate; this.act('fire', { g: a.g, p: a.p, pt: a.pt.map(v => Math.round((v + (Math.random() - .5) * .3) * 10) / 10) }); }
    e.rh.style.height = e.heat.style.width = S.gun.heat + '%'; e.heat.parentNode.classList.toggle('hot', S.gun.over > 0); this.say2('a', S.gun.over > 0 ? 'Too hot' : S.gun.heat > 75 ? 'Getting hot' : 'hold', S.gun.over <= 0); this.say2('b', S.torps + ' of ' + S.st.torpMax, S.torps > 0);
  }
  engFrame(dt, S) {
    const e = this.e; for (const k of SYS) { const o = e.sys[k], hp = S.sys[k]; o.el.classList.toggle('sel', this.sel === k); o.el.classList.toggle('bad', hp <= 50); o.el.classList.toggle('dead', hp <= 0); o.pw.hidden = S.over?.k !== k; const t = hp >= 100 ? 'OK' : hp <= 0 ? 'BROKEN' : Math.round(hp) + '%'; if (o.hp.textContent !== t) o.hp.textContent = t; o.fill.style.width = hp + '%'; }
    if (e.pols && this.L > 1) for (const b of e.pols) { b.classList.toggle('on', b.dataset.k === S.pol); b.classList.toggle('want', !!S.relay.elem && S.threat?.e === b.dataset.k && S.pol !== b.dataset.k); }
    this.fixT -= dt; const ok = this.canFix(S); if (ok && this.in.held('a') && this.fixT <= 0) { this.fixT = .5; this.act('fix', { s: this.sel }); play('fix'); this.num(S.sys[this.sel] < 100 ? '+' + Math.round(11 * S.st.repair) + '%' : '+ hull', GREEN, e.sys[this.sel].el); }
    this.say2('a', ok ? 'hold' : 'Nothing broken', ok); this.say2('b', S.over?.k === this.sel ? 'On' : SYSTEMS[this.sel].name, S.over?.k !== this.sel);
  }
  capFrame(dt, S, live, mv) {
    const e = this.e, T = this.tune, th = S.threat;
    if (th) { const A = ATTACKS[th.a], c = this.L > 1 ? ELEMENTS[th.e].color : '#ff8a5a'; fill(e.thr, h('b', { style: { color: c } }, A.name), h('span', {}, [th.lane ? LANES[th.lane] : null, this.L > 1 ? ELEMENTS[th.e].name : null].filter(Boolean).join(' · ') || 'Everywhere'), h('div.bar', {}, h('i', { style: { width: cl(th.t / (th.live ? A.act : th.max), 0, 1) * 100 + '%', background: c } })), h('small', {}, th.live ? 'Happening now' : 'In ' + Math.ceil(th.t) + 's')); this.thr = 1; } else if (this.thr !== 0) { this.thr = 0; fill(e.thr, h('b', {}, 'All clear'), h('span.dim', {}, 'Scan for a weak point')); }
    const can = th && !th.live && !S.relay.lane; this.say2('a', can ? 'Press now!' : !th ? 'No attack yet' : 'Crew knows', !!can); this.do.a.el.classList.toggle('want', !!can); this.say2('b', S.resolve >= 100 ? 'Ready' : Math.floor(S.resolve) + '%', S.resolve >= 100); if (this.do.b) this.do.b.el.style.setProperty('--fill', S.resolve + '%');
    e.song.hidden = !S.song; e.scope.hidden = !!S.song; e.scanL.textContent = S.song ? 'COPY THE TUNE' : 'SCANNER'; if (S.song) { const k = S.song.seq.join() + S.song.i; if (this.sk !== k) { this.sk = k; fill(e.song, h('div', {}, S.song.seq.map((n, i) => h('i' + (i < S.song.i ? '.done' : i === S.song.i ? '.now2' : ''), {}, ARROW[NOTE[n]]))), h('div', {}, NOTE.map((d, i) => h('button', { 'aria-label': d, onpointerdown: ev => { ev.preventDefault(); this.act('note', i); } }, ARROW[d])))); } e.scanS.textContent = ''; return; } this.sk = null;
    const sp = dt * .6; T.x = cl(T.x + mv.x * sp, 0, 1); T.y = cl(T.y + mv.y * sp * 1.4, 0, 1); const ready = S.scanCd <= 0 && !S.weak && live && !this.app.frozen(), eff = sysEff(S, 'sen') * S.st.scan, near = Math.hypot((T.x - T.tx) * 1.76, T.y - T.ty) < .17, ok = ready && near;
    T.lock = cl(T.lock + (ok ? dt * .8 * eff : -dt * .5), 0, 1); if (T.lock >= 1) { this.act('scan'); this.learn('scan'); T.lock = 0; const ox = T.tx; do { T.tx = .1 + Math.random() * .8; } while (Math.abs(T.tx - ox) < .3); T.ty = .15 + Math.random() * .7; } e.scanS.textContent = S.weak ? 'FOUND: ' + PART[S.weak.p] : S.scanCd > 0 || !live ? 'WAIT' : ok ? 'HOLD IT' : '';
    const g = e.scope.getContext('2d'), W = 300, H = 170, t = performance.now() / 1000, X = v => v * (W - 40) + 20, Y = v => (1 - v) * (H - 40) + 20; g.clearRect(0, 0, W, H); g.strokeStyle = 'rgba(110,220,140,.2)'; g.lineWidth = 1; for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(i * 50, 0); g.lineTo(i * 50, H); g.stroke(); } for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(0, i * 42); g.lineTo(W, i * 42); g.stroke(); }
    g.globalAlpha = ready ? 1 : .2; g.fillStyle = '#ffd05a'; g.beginPath(); g.arc(X(T.tx), Y(T.ty), 7 + Math.sin(t * 6) * 2, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = ok ? '#fff' : '#66e0ff'; g.beginPath(); g.arc(X(T.x), Y(T.y), 22, 0, 7); g.stroke(); if (T.lock > 0) { g.lineWidth = 7; g.strokeStyle = GOLD; g.beginPath(); g.arc(X(T.x), Y(T.y), 29, -1.57, -1.57 + T.lock * 6.283); g.stroke(); } g.globalAlpha = 1;
  }
  drawPlot(S) {
    const g = this.plot.getContext('2d'), W = 300, H = 162, X = x => (x / FIELD.x + 1) / 2 * (W - 24) + 12, Y = y => (1 - (y / FIELD.y + 1) / 2) * (H - 24) + 12, L = this.local, th = S.threat; g.clearRect(0, 0, W, H);
    if (th?.lane && (S.relay.lane || th.live)) { g.fillStyle = `rgba(255,60,50,${.35 + .16 * Math.sin(performance.now() / 80)})`; if (th.a === 'charge') { const c = { L: -14, C: 0, R: 14 }[th.lane]; g.fillRect(X(c - 9.5), 0, X(9.5) - X(-9.5), H); } else for (let x = 0; x < W; x += 6) for (let y = 0; y < H; y += 6) if (inLane(th.lane, ((x - 12) / (W - 24) * 2 - 1) * FIELD.x, (1 - (y - 12) / (H - 24) * 2) * FIELD.y)) g.fillRect(x, y, 6, 6); }
    for (const e of S.ents) { if (e.z > 4 || e.z < -130) continue; const near = cl(1 + e.z / 130, .15, 1), bad = ['fb', 'ast', 'min'].includes(e.k), tt = e.vz > 0 ? -e.z / e.vz : 0; g.globalAlpha = near; g.fillStyle = bad ? '#ff7a4a' : e.k === 'cache' ? '#d58bff' : '#7dffb0'; g.beginPath(); g.arc(X(e.x + e.vx * tt), Y(e.y + e.vy * tt), 2 + near * 5, 0, 7); g.fill(); } g.globalAlpha = 1; g.fillStyle = L.rollT > 0 ? GOLD : '#fff'; const x = X(L.x), y = Y(L.y); g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 8, y + 7); g.lineTo(x, y + 3); g.lineTo(x - 8, y + 7); g.fill();
  }
  // ---------- snapshot-rate updates ----------
  snap(S) {
    this.S = S; const e = this.e, st = S.st; e.hp.style.width = e.hpLag.style.width = S.d.hp / S.d.max * 100 + '%'; e.sync.style.width = S.sync + '%'; e.hullB.style.width = S.hull / st.hull * 100 + '%'; e.hull.textContent = Math.ceil(S.hull); e.shdB.style.width = S.shield / st.shield * 100 + '%'; e.shd.textContent = Math.round(S.shield); e.shdB.style.background = this.L > 1 ? ELEMENTS[S.pol].color : ''; e.vig.classList.toggle('low', S.hull < st.hull * .3 && S.phase === 'fight'); e.vig.classList.toggle('emp', S.emp > 0);
    if (S.phase === 'intro') { const L = SECTOR[this.cfg.sector].intro, n = S.t > 6.2 ? 3 : S.t > 3.8 ? 2 : S.t > 1 ? 1 : 0; while (this.saidIntro < n) this.say(this.saidIntro === 1 ? 'Scanner' : 'Bridge', L[this.saidIntro++], this.saidIntro === 3 ? 'warn' : ''); }
  }
  alert(t, c = '#fff', big) { const a = this.e.alert, el = h('div' + (big ? '.big' : ''), { style: { '--c': c } }, t); a.append(el); while (a.children.length > 2) a.firstChild.remove(); setTimeout(() => el.remove(), big ? 2400 : 1500); }
  say(who, text, cls = '') { const l = this.e?.logEl; if (!l) return; l.append(h('p' + (cls ? '.' + cls : ''), {}, who ? h('b', {}, who + ': ') : null, text)); while (l.children.length > 4) l.firstChild.remove(); const el = l.lastChild; setTimeout(() => el.classList.add('old'), 7000); }
  num(t, c, el, x, y) { if (el) { const r = el.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top; } const n = h('span', { style: { left: x + (Math.random() - .5) * 46 + 'px', top: y - 18 + 'px', color: c } }, t); this.e.nums.append(n); setTimeout(() => n.remove(), 750); }
  event(e) {
    const me = this.role, S = this.S, P = play; switch (e.k) {
      case 'begin': this.alert('BATTLE STATIONS', RED, 1); P('alarm'); break; case 'roar': P('roar'); break;
      case 'shot': P('shot', S.st.weapon); if (me === 'gunner' && e.hit) { P(e.weak ? 'crit' : 'hit'); this.num(e.hit, e.weak ? GOLD : '#fff', null, this.px, this.py); this.e.ret.classList.remove('hit'); void this.e.ret.offsetWidth; this.e.ret.classList.add('hit'); if ((this.hits = (this.hits || 0) + 1) > 7) this.learn('fire'); } break;
      case 'overheat': if (me === 'gunner') P('jam'); break; case 'torp': P('torp'); break; case 'torphit': P('boom'); if (me === 'gunner') this.alert('TORPEDO HIT ' + e.n, GOLD); break;
      case 'boom': P('small'); break; case 'spit': P('near'); break; case 'hurt': P(e.hull ? 'hurt' : 'shield'); this.in.rumble(e.hull ? .8 : .3, e.hull ? 220 : 90); if (e.hull) { this.e.vig.classList.remove('hit'); void this.e.vig.offsetWidth; this.e.vig.classList.add('hit'); } break;
      case 'match': if (me === 'engineer') this.alert('COLOUR MATCHED: BLOCKED', GREEN); break; case 'dodge': if (me === 'pilot') this.alert('DODGED!', '#5ad1ff'); P('near'); break; case 'rolled': if (me !== 'pilot') P('roll'); break;
      case 'sync': P('sync'); break; case 'sysdown': if (me === 'engineer') P('alarm'); else this.say('Engineer', SYSTEMS[e.s].name + ' damaged', 'warn'); break;
      case 'wind': P('wind'); if (e.a === 'nova') this.alert('NOVA BLAST CHARGING', RED, 1); if (e.a === 'roar') this.alert('IT IS ABOUT TO ROAR', '#c48bff', 1); break;
      case 'act': if (e.a === 'breath') P('breath'); else if (e.a === 'nova') P('boom'); else if (e.a !== 'roar') P('roar'); break; case 'broke': this.alert({ roar: 'ROAR STOPPED', grapple: 'BROKE FREE', nova: 'NOVA STOPPED', charge: 'CHARGE STOPPED' }[e.a], GREEN, 1); P('ready'); break; case 'stun': this.say('Gunner', 'It is stunned! Shoot it!'); break; case 'emp': P('emp'); this.alert('SHIP SYSTEMS SCRAMBLED', '#c48bff', 1); break;
      case 'stage': this.alert(e.n === 2 ? SECTOR[this.cfg.sector].dragon + ' IS ANGRY' : 'NEARLY BEATEN', '#ff7a4a', 1); P('roar'); this.app.rage(e.n); break; case 'weak': P('weak'); if (me === 'captain') this.alert('WEAK POINT FOUND', GOLD); break; case 'relay': P('relay'); if (me === 'captain') this.alert('CREW WARNED', GREEN); break; case 'pol': P('pol'); break; case 'over': P('over'); break; case 'fix': if (me !== 'engineer') P('fix'); else if (e.full) { P('perfect'); this.alert(SYSTEMS[e.s].name.toUpperCase() + ' FIXED', GREEN); } break;
      case 'pick': P(e.what === 'cache' ? 'cache' : 'pick'); this.alert({ scrap: '+ SCRAP', torp: '+2 TORPEDOES', patch: '+ HULL', cache: 'LOOT FOUND' }[e.what], { scrap: '#ffc65a', torp: '#ff8a4a', patch: '#6dff8a', cache: '#d58bff' }[e.what]); if (me === 'pilot') this.learn('grab'); break;
      case 'note': if (e.ok) P('note', e.n); else { P('jam'); if (me === 'captain') this.alert('Wrong one. Start again', '#ff7a5a'); } break; case 'call': P('ready'); this.say('Allies', 'Fighters attacking, repairs on the way!'); break;
      case 'found': P('cache'); this.say('Scanner', 'Loot ahead! Pilot, grab the violet crystal.'); break; case 'strikeReady': P('ready'); break; case 'strike': P('strike'); this.in.rumble(1, 400); this.alert('CREW STRIKE!', GOLD, 1); break;
      case 'win': P('win'); this.alert(SECTOR[this.cfg.sector].dragon.toUpperCase() + ' IS BEATEN', GOLD, 1); break; case 'lose': P('lose'); this.alert('ABANDON SHIP', RED, 1); break;
    }
  }
}
