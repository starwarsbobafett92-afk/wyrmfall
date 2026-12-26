// The six stations. Every one uses the same controls (move + O + P) and shows only what that seat can know.
import { h, $, fill } from './ui.js';
import { ROLES, ROLE_INFO, CONTROLS, LESSONS, ELEMENTS, SYSTEMS, ATTACKS, LANES, SECTOR, FIELD, PLACES, PART_NAME, ROOMS, ROOM_OF, FOES, FOE_ROOM, FOE_AT, GOODS } from './data.js';
import { stepShip, sysEff, price, MAX_POW, FIX_TIME, HOSTILE, BRACE_TIME } from './sim.js';
import { play } from './audio.js';
import { save, store } from './save.js';
const PICKS = [...Object.keys(ROOMS), 'hull'], SVG = (t, a = {}, ...k) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const n in a) e.setAttribute(n, a[n]); e.append(...k); return e; }, helpKey = (r, L) => r + L + 'b', cl = (v, a, b) => Math.min(b, Math.max(a, v)), ARROW = { left: '←', up: '↑', down: '↓', right: '→' }, NOTE = ['left', 'up', 'down', 'right'], COL = Object.keys(ELEMENTS);
const RED = '#ff5a4a', GOLD = '#ffd86a';
export const key = (app, k) => h('kbd', { 'data-k': k }, app.input.label(k));

export class Stations {
  constructor(app) { this.app = app; this.root = $('#hud'); this.local = null; this.aimP = { x: 0, y: 0 }; }
  get in() { return this.app.input; }
  act(a, v) { this.app.session?.act(a, v); }
  start(cfg, role) { this.cfg = cfg; this.role = null; this.local = null; this.S = null; this.sel = 'eng'; this.sentAt = 0; this.shotT = 0; this.fixT = 0; this.flown = 0; this.saidIntro = 0; this.page = 0; this.ck = null; this.aimP = { x: 0, y: .1 }; this.build(); this.setRole(role); this.root.hidden = false; }
  stop() { this.root.hidden = true; this.S = null; this.in.reset(); this.briefBy = 0; document.body.classList.remove('gunner'); }
  get L() { return this.cfg?.lesson ?? 3; }

  build() {
    const sec = SECTOR[this.cfg.sector], e = this.e = {}, tap = k => ({ onpointerdown: ev => { ev.preventDefault(); this.in.hold(k, ev.pointerId); } });
    fill(this.root,
      h('div.boss', {}, e.trip = h('div.trip', { hidden: true }, h('div.boss-name', {}, e.place = h('b', {}, ''), e.region = h('span', {}, '')), h('div.bar.bossbar', {}, e.jump = h('i.jump')), h('small', {}, 'JUMP DRIVE')),
        e.boss = h('div', { hidden: true }, h('div.boss-name', {}, e.bossN = h('b', {}, sec.dragon), e.bossT = h('span', {}, ' ' + sec.title)), h('div.bar.bossbar', {}, e.hp = h('i.hp')), e.bossS = h('div.bar.foesh', { hidden: true }, e.fsh = h('i'))), e.syncBox = h('div.sync', { hidden: true }, h('span', {}, 'CREW STRIKE'), h('div.bar', {}, e.sync = h('i')))),
      e.crew = h('div.crewlist'), e.logEl = h('div.log', { role: 'log' }),
      e.now = h('button.now', { hidden: true, onpointerdown: ev => { ev.preventDefault(); if (this.nowKey) this.in.hold(this.nowKey, ev.pointerId); } }, e.nowK = h('kbd'), e.nowT = h('b'), e.nowS = h('span'), e.nowB = h('div.bar', { hidden: true }, e.nowF = h('i'))),
      e.mini = h('div.plan.mini', { 'aria-label': 'Your room on the ship' }), e.downBox = h('div.downbox', { hidden: true }, h('b', {}, 'You are hurt'), h('span', {}, 'The medbay is working on you'), h('div.bar', {}, e.downF = h('i'))),
      e.health = h('div.health', { hidden: true }, h('div', {}, h('span', {}, 'HULL'), h('div.bar', {}, e.hullB = h('i.hull')), e.hull = h('b', {}, '')), h('div', {}, h('span', {}, 'SHIELD'), h('div.bar', {}, e.shdB = h('i')), e.shd = h('b', {}, ''))),
      e.panel = h('div.station'), e.brief = h('div.brief', { hidden: true }), e.ret = h('div.reticle', { hidden: true }), e.flash = h('div.jumpflash'), e.vig = h('div.vignette'),
      h('div.corner', {}, h('button', { onclick: () => this.app.crewPanel() }, key(this.app, 'swap'), 'CREW'), h('button', { onclick: () => this.brief(true) }, key(this.app, 'help'), 'HELP'), h('button', { onclick: () => this.app.pauseMenu() }, key(this.app, 'menu'), 'MENU')));
    this.tap = tap;
  }
  crewList() { const L = this.app.lobby?.players || [], me = this.app.meId(); this.life = {}; fill(this.e.crew, ROLES.map(r => { const p = L.find(x => x.role === r), I = ROLE_INFO[r]; return h('button.seat' + (p ? p.id === me ? '.me' : '.human' : ''), { style: { '--c': I.color }, title: !p ? 'Take this seat' : p.npc ? 'Swap seats with ' + p.name : '', onclick: () => this.app.takeSeat(r) }, h('kbd', {}, I.key), h('span', {}, I.name), h('small', {}, p ? p.id === me ? 'You' : p.name + (p.npc ? ' (NPC)' : '') : 'Autopilot'), this.life[r] = h('i.life')); })); }
  setRole(r) {
    if (r === this.role) { this.crewList(); return; } this.role = r; this.local = null; this.in.reset(); this.ck = null; const p = this.e.panel; document.body.classList.toggle('gunner', r === 'gunner'); this.e.ret.hidden = r !== 'gunner'; p.className = 'station ' + r; p.style.setProperty('--c', ROLE_INFO[r].color); this.do = {}; this['ui_' + r](p); this.crewList(); this.miniPlan(); this.closeBrief(); if (!save.seenHelp[helpKey(r, this.L)]) this.brief(true);
  }
  // The one-card briefing: your job, your buttons, and what is new this voyage.
  brief(on) {
    const b = this.e.brief; if (!on || !b.hidden) return this.closeBrief(); this.briefBy = 1; b.hidden = false; const I = ROLE_INFO[this.role], L = this.L, rows = CONTROLS[this.role].filter(c => c[2] <= L), fresh = !save.seenHelp[helpKey(this.role, L)] && L > 0; if (L >= 2) rows.push(['team', 'Crew Strike: everyone presses together when the bar is full', 2]); b.style.setProperty('--c', I.color);
    fill(b, h('h3', {}, 'Your seat: ' + I.name), h('p', {}, I.blurb), rows.map(([k, t, n]) => h('div.ctl' + (fresh && n === L ? '.new' : ''), {}, key(this.app, k), h('span', {}, t), fresh && n === L ? h('em', {}, 'NEW') : null)), L < 3 && fresh ? h('p.dim', {}, LESSONS[L].text) : null, h('button.primary.huge', { onclick: () => this.closeBrief() }, 'Got it ', key(this.app, 'a')));
  }
  closeBrief() { const b = this.e?.brief; if (!b || b.hidden) return; b.hidden = true; this.briefBy = 0; save.seenHelp[helpKey(this.role, this.L)] = 1; store(); }
  // ---------- the ship from above ----------
  room(k, big, kids, on) { const R = ROOMS[k], [x, y, w, d] = R.at; return h((big ? 'button' : 'div') + '.room', { style: { left: x * 10 + '%', top: y * 20 + '%', width: w * 10 + '%', height: d * 20 + '%' }, ...on }, kids); }
  miniPlan() { const e = this.e, mine = ROOM_OF[this.role]; e.mini.hidden = this.role === 'engineer'; this.my = null; fill(e.mini, Object.keys(ROOMS).map(k => { const o = this.room(k, false, k === mine ? h('b', {}, ROOMS[k].name) : null, {}); if (k === mine) { this.my = o; o.classList.add('mine'); } return o; })); }
  // Fire glows, thin air goes dark blue, a hole and an intruder each get a mark.
  tint(el, R) { el.style.setProperty('--fire', Math.min(1, R.fire / 70)); el.style.setProperty('--gas', 1 - R.air / 100); el.classList.toggle('burn', R.fire > 0); el.classList.toggle('hole', !!R.breach); el.classList.toggle('foe', R.foe > 0); el.classList.toggle('open', !!R.open); }

  // ---------- station layouts: a picture or two, and one or two big buttons ----------
  btn(k, label, small = '') { const o = this.do[k] = {}; return o.el = h('button.do', this.tap(k), key(this.app, k), h('b', {}, label), o.s = h('small', {}, small)); }
  ui_pilot(p) { this.plot = h('canvas', { width: 300, height: 162, 'aria-label': 'Map of where the ship can fly. Red is danger.' }); fill(p, h('div.con', {}, h('div.lbl', {}, 'MAP'), this.plot), this.btn('a', 'Roll')); }
  ui_gunner(p) { const e = this.e; fill(e.ret, h('div.r-ring'), h('div.r-dot'), h('div.r-heat', {}, e.rh = h('i'))); fill(p, h('div.con.gun', {}, h('div.lbl', {}, 'GUN HEAT'), h('div.bar.heat', {}, e.heat = h('i'))), this.btn('a', 'Shoot'), this.L ? this.btn('b', 'Torpedo') : null); }
  ui_engineer(p) {
    const e = this.e; e.sys = {}; this.held = 0; const go = f => ({ onpointerdown: ev => { ev.preventDefault(); ev.stopPropagation(); f(); } });
    const pips = (k, o) => h('div.pips', {}, o.pips = Array.from({ length: MAX_POW }, () => h('i'))), rooms = Object.keys(ROOMS).map(k => { const o = e.sys[k] = {}; return o.el = this.room(k, true, [h('b', {}, ROOMS[k].name), h('div.bar', {}, o.fill = h('i')), SYSTEMS[k] ? pips(k, o) : null, o.who = h('u', {}, ROOMS[k].role ? ROLE_INFO[ROOMS[k].role].icon : '')], go(() => this.pick(k))); }), H = e.sys.hull = {};
    fill(p, h('div.con.eng', {}, h('div.stock', {}, h('span', {}, 'SPARE POWER ', e.free = h('b')), h('span', {}, 'SPARE PARTS ', e.parts = h('b')), h('span.sp'), H.el = h('button.hullpick', go(() => this.pick('hull')), 'HULL ', H.hp = h('em'))), h('div.plan.big', {}, rooms),
      h('div.picked', {}, e.pkN = h('b'), e.pkT = h('span'), h('span.sp'), e.pkP = h('div.row', {}, h('button', { 'aria-label': 'Less power', ...go(() => this.power(this.sel, -1)) }, '−'), h('small', {}, 'POWER'), h('button', { 'aria-label': 'More power', ...go(() => this.power(this.sel, 1)) }, '+')))), this.btn('a', 'Repair'), this.L ? this.btn('b', 'Open to space') : null); e.engA = this.do.a.el.querySelector('b'); e.engB = this.do.b?.el.querySelector('b');
  }
  ui_shields(p) { this.ring = h('canvas', { width: 300, height: 170, 'aria-label': 'Shield ring. Dots are things about to hit the ship.' }); fill(p, h('div.con.scan', {}, h('div.lbl', {}, 'SHIELD RING'), this.ring), this.btn('a', 'Brace'), this.L ? h('div.con.cols3', {}, h('div.lbl', {}, 'COLOUR ', key(this.app, 'lr')), this.colB = COL.map(k => h('button.pol', { style: { '--c': ELEMENTS[k].color }, onpointerdown: ev => { ev.preventDefault(); play('click'); this.act('pol', k); } }, ELEMENTS[k].name))) : null); }
  do_shields(a, S) { if (a === 'a') { if (S.sys.shd <= 0) return this.no('a', 'Room wrecked'); if (S.braceCd > 0) return this.no('a', 'Recharging'); this.act('brace'); } if (this.L && (a === 'left' || a === 'right')) { play('click'); this.act('pol', COL[(COL.indexOf(S.pol) + (a === 'left' ? 2 : 1)) % 3]); } }
  shdFrame(S) {
    const g = this.ring.getContext('2d'), W = 300, H = 170, x = W / 2, y = H / 2, c = this.L ? ELEMENTS[S.pol].color : '#58e6c0', f = S.shield / S.st.shield, sh = S.ship, up = S.brace > 0; g.clearRect(0, 0, W, H); g.strokeStyle = 'rgba(120,200,220,.16)'; g.lineWidth = 1; for (const r of [40, 60, 80]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); }
    g.strokeStyle = '#24465a'; g.lineWidth = 7; g.beginPath(); g.arc(x, y, 26, 0, 7); g.stroke(); g.strokeStyle = up ? '#fff' : c; g.lineWidth = up ? 12 : 7; g.beginPath(); g.arc(x, y, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (up ? 1 : f)); g.stroke(); g.fillStyle = '#dff3ff'; g.beginPath(); g.moveTo(x, y - 11); g.lineTo(x + 9, y + 9); g.lineTo(x - 9, y + 9); g.fill();
    // How long until something lands: the closer a dot is to the ring, the less time is left.
    for (const e of S.ents) { if (!HOSTILE.includes(e.k) || e.z > 2 || e.vz <= 0) continue; const t = -e.z / e.vz; if (t > 1.8) continue; const dx = e.x + e.vx * t - sh.x, dy = e.y + e.vy * t - sh.y; if (Math.hypot(dx, dy) > 5) continue; const a = Math.atan2(-(e.y - sh.y), e.x - sh.x), r = 30 + t / 1.8 * 52, big = ['mis', 'pod', 'ion'].includes(e.k); g.fillStyle = big ? '#ff4a3a' : e.e ? ELEMENTS[e.e].color : '#c9b8a0'; g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, big ? 7 : 4, 0, 7); g.fill(); }
    this.say2('a', S.sys.shd <= 0 ? 'Room wrecked' : up ? 'Holding' : S.braceCd > 0 ? 'Recharging' : 'Ready', S.braceCd <= 0); this.do.a.el.style.setProperty('--fill', cl(1 - S.braceCd / 7, 0, 1) * 100 + '%'); this.colB?.forEach((b, i) => b.classList.toggle('on', COL[i] === S.pol));
  }
  ui_comms(p) {
    const e = this.e; this.tune = { f: .3, a: .5, tf: .6, ta: .7 }; this.ik = null; const drag = ev => { if (ev.type === 'pointerdown') this.scopeId = ev.pointerId; if (this.scopeId !== ev.pointerId || !(ev.buttons || ev.pointerType !== 'mouse')) return; const r = e.scope.getBoundingClientRect(); this.tune.f = cl((ev.clientX - r.left) / r.width, 0, 1); this.tune.a = cl(1 - (ev.clientY - r.top) / r.height, 0, 1); };
    e.scope = h('canvas', { width: 300, height: 170, 'aria-label': 'Scanner: match the blue wave to the gold wave', onpointerdown: drag, onpointermove: drag, onpointerup: () => this.scopeId = null });
    fill(p, h('div.con.next', {}, h('div.lbl', {}, 'LAST READING'), e.intel = h('div.threat', {})), h('div.con.scan', {}, h('div.lbl', {}, e.scanL = h('span', {}, 'SCANNER'), h('span.sp'), e.scanS = h('span', {}, '')), e.scope, e.song = h('div.seq', { hidden: true })), this.btn('a', 'Lock in'));
  }
  ui_captain(p) {
    const e = this.e; this.thr = this.nk = null; this.page = 0; this.good = 0;
    fill(p, h('div.con.cap', {}, h('div.lbl', {}, e.tabs = h('span.tabs'), h('span.sp'), e.stockC = h('span')), e.capBody = h('div.capbody')), this.btn('a', 'Sound horn'), this.L ? this.btn('b', 'Call help') : null); e.capA = this.do.a.el.querySelector('b');
  }
  power(k, d) { const S = this.S; if (!S || !Object.hasOwn(S.pow, k)) return play('deny'); if (d > 0 ? S.free < 1 || S.pow[k] >= MAX_POW : S.pow[k] < 1) return play('deny'); play(d > 0 ? 'over' : 'click'); this.act('power', { k, d }); }
  // ---------- input: named actions from any device ----------
  press(a) {
    const S = this.S, r = this.role; if (!S) return a === 'menu' ? this.app.pauseMenu() : 0;
    if (this.briefBy) { if (['a', 'b', 'team', 'chat', 'menu', 'help'].includes(a)) { this.in.reset(); this.closeBrief(); play('click'); } return; }
    if (a.startsWith('seat')) return this.app.takeSeat(ROLES[a[4] - 1]); if (a === 'menu') return this.app.pauseMenu(); if (a === 'help') return this.brief(true); if (a === 'view') return this.app.toggleView(); if (a === 'chat') return this.app.openChat(); if (a === 'swap') return this.app.crewPanel();
    if (a === 'prev' || a === 'next') { const i = ROLES.indexOf(r), N = ROLES.length, free = [1, 2, 3, 4, 5].map(n => ROLES[(i + (a === 'next' ? n : N - n)) % N]).find(q => { const p = this.app.lobby?.players.find(x => x.role === q); return !p || p.npc; }); return free ? this.app.takeSeat(free) : this.app.crewPanel(); }
    if (S.struggle && (a === 'team' || a === 'a')) { this.act('heave'); this.app.world.shake(.08); play('small'); return; }
    if (S.crew?.[r]?.down) return play('deny');
    if (a === 'team' && S.rooms?.[ROOM_OF[r]]?.foe > 0) { this.act('punch'); this.app.world.shake(.06); play('small'); return; }
    if (a === 'team') { if (this.L > 1 && S.phase === 'fight' && (S.sync >= 100 || S.strike)) return this.act('strike'); a = 'a'; }
    this['do_' + r](a, S);
  }
  no(k, why) { play('deny'); const o = this.do[k]; if (!o) return; o.why = why; o.until = performance.now() + 1600; o.el.classList.remove('no'); void o.el.offsetWidth; o.el.classList.add('no'); }
  do_pilot(a) { if (a !== 'a') return; if ((this.local?.rollE ?? 1) >= 1 && !(this.local?.rollT > 0)) { this.wantRoll = true; } else if (!(this.local?.rollT > 0)) this.no('a', 'Refilling'); }
  do_gunner(a, S) { if (a === 'a' && S.gun.over > 0) this.no('a', 'Too hot'); if (a === 'b' && this.L) { if (S.phase !== 'fight') return this.no('b', 'Not yet'); if (S.torps <= 0) return this.no('b', 'Empty: needs pickups'); this.act('torp', { p: this.aimed?.g === 'd' && this.aimed.p !== 'body' ? this.aimed.p : 'chest' }); } }
  mouseRight() { if (this.app.inBattle && this.role === 'gunner' && !this.app.blocked()) this.press('b'); }
  pick(k) { this.sel = k; play('click'); }
  do_engineer(a, S) {
    const i = PICKS.indexOf(this.sel), N = PICKS.length; if (a === 'left') this.pick(PICKS[(i + N - 1) % N]); if (a === 'right') this.pick(PICKS[(i + 1) % N]); if (a === 'a' && !this.canFix(S)) this.no('a', S.parts < 1 ? 'No parts left' : 'Not damaged');
    if (a === 'up' || a === 'down') this.power(this.sel, a === 'up' ? 1 : -1); if (a === 'b' && this.L) { if (this.sel === 'hull') return this.no('b', 'Pick a room'); play('vent'); this.act('vent', { s: this.sel }); }
  }
  canFix(S) { const R = S.rooms[this.sel]; if (!['fight', 'voyage'].includes(S.phase)) return false; return R?.fire > 0 || S.parts > 0 && (R?.breach || this.sel === 'hull' ? S.hull < S.st.hull - .5 : S.sys[this.sel] < 100); }
  do_comms(a, S) {
    if (S.song && NOTE.includes(a)) return this.act('note', NOTE.indexOf(a)); if (a !== 'a') return;
    if (S.scanCd > 0 || S.ident || !['fight', 'voyage'].includes(S.phase)) return this.no('a', 'Not ready');
    // Nothing on screen says how good the match was. The wrong answer looks just like the right one.
    const T = this.tune, tol = .035 + .025 * this.gain(S); this.act('scan', { q: Math.max(Math.abs(T.f - T.tf) / tol, Math.abs(T.a - T.ta) / (tol * 1.7)) }); play('relay'); const o = T.tf; do { T.tf = .08 + Math.random() * .84; } while (Math.abs(T.tf - o) < .22); T.ta = .2 + Math.random() * .75;
  }
  gain(S) { return sysEff(S, 'sen') * S.st.scan * (1 + .08 * (S.rank?.comms || 0)); }
  // The Captain's console has pages: the lookout, the star chart and, at a trading post, the shop.
  pages(S) { return S.tale ? ['tale'] : S.phase === 'voyage' ? S.stop?.kind === 'shop' ? ['chart', 'shop'] : ['chart'] : S.foe && S.nav ? ['look', 'chart'] : ['look']; }
  pageOf(S) { const l = this.pages(S), k = l.join(); if (k !== this.pk) { this.pk = k; this.page = 0; } return l[this.page % l.length]; }
  turn(i) { const l = this.pages(this.S); if (l.length < 2) return play('deny'); this.page = (i + l.length) % l.length; play('click'); }
  do_captain(a, S) {
    const pg = this.pageOf(S), T = S.tale, lr = a === 'left' ? -1 : a === 'right' ? 1 : 0; if (a === 'up' || a === 'down') return this.turn(this.page + (a === 'up' ? -1 : 1));
    if (lr) { if (pg === 'look') return; play('click'); if (pg === 'tale') this.act('reply', 1 - T.pick); else if (pg === 'chart') { const n = S.nav.opts.length; this.act('course', (S.nav.pick + lr + n) % n); } else this.good = (this.good + lr + 4) % 4; return; }
    if (a === 'a') { if (pg === 'tale') this.act('answer'); else if (pg === 'chart') { if (S.jump < 100) this.no('a', 'Drive charging'); else this.act('jump'); } else if (pg === 'shop') this.buy(S); else if (!S.threat || S.threat.live || S.relay.lane) this.no('a', 'Not now'); else this.act('warn'); }
    if (a === 'b' && this.L) { if (S.phase !== 'fight') this.no('b', 'Only in a fight'); else if (S.resolve < 100) this.no('b', 'Bar not full'); else this.act('call'); }
  }
  cant(S, k) { return k === 'hull' && S.hull >= S.st.hull ? 'Hull is fine' : k === 'parts' && S.parts >= 9 || k === 'torps' && S.torps >= S.st.torpMax ? 'No room' : S.scrap < price(S, k) ? 'Too expensive' : ''; }
  buy(S) { const k = Object.keys(GOODS)[this.good], no = this.cant(S, k); if (no) this.no('a', no); else this.act('buy', k); }
  // The game only speaks up when the ship is grabbed, because then every seat uses a different button. Everything else is up to the crew.
  now(S) { const R = S.rooms?.[ROOM_OF[this.role]]; return S.struggle ? ['team', 'Push it off!', '', RED, S.struggle.v] : R?.foe > 0 && !S.crew[this.role].down ? ['team', 'Someone is in here!', '', RED, R.foe] : null; }
  showNow(n) {
    const e = this.e, k = n ? [n[0], n[1], n[2], n[3]].join('|') : ''; if (k !== this.ck) { this.ck = k; e.now.hidden = !n; this.nowKey = n?.[0]; if (n) { e.now.style.setProperty('--c', n[3]); e.nowK.hidden = !n[0]; if (n[0]) { e.nowK.dataset.k = n[0]; e.nowK.textContent = this.in.label(n[0]); } e.nowT.textContent = n[1]; e.nowS.textContent = n[2] || ''; } } if (n) { e.nowB.hidden = n[4] == null; if (n[4] != null) e.nowF.style.width = cl(n[4], 0, 100) + '%'; }
  }

  // ---------- per-frame ----------
  frame(dt, world) {
    const S = this.S; if (!S) return null; const live = S.phase === 'fight' || S.phase === 'voyage', I = this.in, mv = I.move, m = this.role === 'gunner' ? this.aimP : I.mouse; world.look.x += ((m.x || 0) - world.look.x) * Math.min(1, dt * 6); world.look.y += ((m.y || 0) - world.look.y) * Math.min(1, dt * 6);
    const down = !!S.crew?.[this.role]?.down; if (down !== this.wasDown) { this.wasDown = down; this.e.downBox.hidden = !down; this.e.panel.classList.toggle('out', down); } if (down) { this.e.downF.style.width = S.crew[this.role].hp / 45 * 100 + '%'; this.local = null; this.showNow(null); return null; }
    if (this.role === 'pilot') {
      this.local ||= { ...S.ship }; const d = this.dragMove(), inp = { x: cl(mv.x + d.x, -1, 1), y: cl(mv.y + d.y, -1, 1), roll: this.wantRoll }; this.wantRoll = false; if (save.opts.invert) inp.y = -inp.y; if (inp.x || inp.y) { this.flown += dt; }
      if (!this.app.frozen()) { if (stepShip(this.local, inp, S, dt)) { this.act('roll'); play('roll'); } this.sentAt -= dt; if (this.sentAt <= 0) { this.sentAt = .05; const L = this.local; this.act('helm', { x: L.x, y: L.y, vx: L.vx, vy: L.vy, rollT: L.rollT, rollDir: L.rollDir, rollE: L.rollE }); } } this.drawPlot(S); const n = Math.floor(this.local.rollE); this.say2('a', n ? n + ' ready' : 'Refilling', n > 0);
    } else if (this.role === 'gunner') this.gunFrame(dt, S, world, live, mv); else if (this.role === 'engineer') this.engFrame(dt, S); else if (this.role === 'shields') this.shdFrame(S); else if (this.role === 'comms') this.comFrame(dt, S, live, mv); else this.capFrame(S);
    this.showNow(this.briefBy ? null : this.now(S)); return this.role === 'pilot' ? this.local : null;
  }
  // Drag anywhere to steer with a finger or the mouse.
  dragMove() { const m = this.in.mouse; if (!m.left || this.app.blocked()) return { x: 0, y: 0 }; return { x: cl((m.x - m.sx) * innerWidth / 120, -1, 1), y: cl((m.y - m.sy) * innerHeight / 120, -1, 1) }; }
  say2(k, t, ready = true) { const o = this.do[k]; if (!o) return; if (o.until > performance.now()) t = o.why; if (o.s.textContent !== t) o.s.textContent = t; o.el.classList.toggle('off', !ready); }
  gunFrame(dt, S, world, live, mv) {
    const I = this.in, m = I.mouse, w = S.st.weapon, e = this.e, A = this.aimP, sx = cl(mv.x + I.pad.rx, -1, 1), sy = cl(mv.y + I.pad.ry, -1, 1), stick = !this.app.blocked() && (sx || sy); if (stick) { const slow = this.aimed?.g ? .55 : 1; A.x = cl(A.x + sx * dt * 1.15 * slow, -.97, .97); A.y = cl(A.y + sy * dt * 1.5 * slow, -.95, .95); this.keyAim = true; m.used = false; } else if (m.used) { A.x = m.x; A.y = m.y; this.keyAim = false; }
    const a = world.aim(A.x, A.y, w.assist * (this.keyAim ? 1.9 : 1.15)); this.aimed = a; const px = (A.x + 1) / 2 * innerWidth, py = (1 - A.y) / 2 * innerHeight; this.px = px; this.py = py; e.ret.style.transform = `translate(${px}px,${py}px)`; e.ret.classList.toggle('on', !!a?.g); this.shotT -= dt; if (live && a?.g === 'd') { this.onD = (this.onD || 0) + dt; }
    if (live && !this.app.blocked() && (I.held('a') || m.left) && S.gun.over <= 0 && this.shotT <= 0 && !S.struggle && a) { this.shotT = 1 / w.rate; this.act('fire', { g: a.g, p: a.p, pt: a.pt.map(v => Math.round((v + (Math.random() - .5) * .3) * 10) / 10) }); }
    e.rh.style.height = e.heat.style.width = S.gun.heat + '%'; e.heat.parentNode.classList.toggle('hot', S.gun.over > 0); this.say2('a', S.gun.over > 0 ? 'Too hot' : S.gun.heat > 75 ? 'Getting hot' : 'hold', S.gun.over <= 0); this.say2('b', S.torps + ' of ' + S.st.torpMax, S.torps > 0);
  }
  engFrame(dt, S) {
    const e = this.e, k = this.sel, R = S.rooms[k], set = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
    for (const q of PICKS) { const o = e.sys[q], hp = q === 'hull' ? S.hull / S.st.hull * 100 : S.sys[q]; o.el.classList.toggle('sel', k === q); o.el.classList.toggle('bad', hp <= 50); o.el.classList.toggle('dead', hp <= 0); o.pips?.forEach((p, i) => p.classList.toggle('on', i < S.pow[q])); if (o.hp) set(o.hp, Math.ceil(hp) + '%'); else { o.fill.style.width = hp + '%'; this.tint(o.el, S.rooms[q]); const c = S.crew[ROOMS[q].role]; if (c) o.who.classList.toggle('down', !!c.down); } }
    const what = R ? [Math.ceil(S.sys[k]) + '%', R.fire > 0 && 'fire', R.breach && 'hull breach', R.foe > 0 && 'intruder', R.open ? 'open to space' : R.air < 60 && 'thin air'].filter(Boolean).join(', ') : 'Patch the plating'; set(e.pkN, k === 'hull' ? 'Hull' : ROOMS[k].name); set(e.pkT, what); e.pkP.style.visibility = SYSTEMS[k] ? '' : 'hidden';
    set(e.free, '' + S.free); set(e.parts, '' + S.parts); const ok = this.canFix(S), on = ok && this.in.held('a'); if (on && !this.fixWait) { this.held += dt; if (Math.floor(this.held / .35) !== Math.floor((this.held - dt) / .35)) play('fix'); if (this.held >= FIX_TIME) { this.held = 0; this.fixWait = .3; this.act('fix', { s: k }); play('perfect'); } } else if (!on) this.held = 0; this.fixWait = Math.max(0, (this.fixWait || 0) - dt);
    set(e.engA, R?.fire > 0 ? 'Put out fire' : R?.breach ? 'Seal hole' : 'Repair'); set(e.engB, R?.open ? 'Close up' : 'Open to space'); this.do.a.el.style.setProperty('--fill', this.held / FIX_TIME * 100 + '%'); this.say2('a', R?.fire > 0 ? 'hold' : ok ? 'hold, uses 1 part' : S.parts < 1 ? 'No parts left' : 'Not damaged', ok); if (this.do.b) this.say2('b', k === 'hull' ? 'Pick a room' : '', k !== 'hull');
  }
  capFrame(S) {
    const e = this.e, pg = this.pageOf(S), T = S.tale, N = S.nav, th = S.threat, la = { tale: 'Answer', chart: 'Jump', shop: 'Buy', look: 'Sound horn' }[pg], L = this.pages(S); if (e.capA.textContent !== la) e.capA.textContent = la;
    const st = `FUEL ${S.fuel}   SCRAP ${S.scrap}`; if (e.stockC.textContent !== st) e.stockC.textContent = st;
    const A = th && ATTACKS[th.a], c = th && this.L > 0 ? ELEMENTS[th.e].color : '#ff8a5a', key = pg + JSON.stringify(pg === 'tale' ? [T.a, T.pick] : pg === 'chart' ? [N, S.map.at] : pg === 'shop' ? [this.good, S.scrap, S.stop.bought, S.parts, S.torps, S.hull >= S.st.hull] : [th?.seq, th?.live]) + L.length;
    if (key !== this.nk) {
      this.nk = key; fill(e.tabs, L.map((q, i) => h('button' + (q === pg ? '.on' : ''), { onpointerdown: ev => { ev.preventDefault(); if (q !== pg) this.turn(i); } }, { tale: 'SOMEONE IS CALLING', chart: 'STAR CHART', shop: 'SHOP', look: 'LOOKOUT' }[q])));
      const card = (on, f, ...kids) => h('button.course' + (on ? '.on' : ''), { onpointerdown: ev => { ev.preventDefault(); play('click'); f(); } }, kids);
      fill(e.capBody, pg === 'tale' ? h('div.courses', {}, T.a.map((t, i) => card(i === T.pick, () => this.act('reply', i), h('b', {}, t)))) : pg === 'chart' ? this.chart(S) : pg === 'shop' ? h('div.courses', {}, Object.entries(GOODS).map(([k, g], i) => card(i === this.good, () => { this.good = i; }, h('b', {}, g.name), h('small', {}, g.text), h('strong' + (this.cant(S, k) ? '.no' : ''), {}, price(S, k) + ' scrap')))) :
        h('div.threat', {}, th ? [h('b', { style: { color: c } }, A.name), h('span', {}, [th.lane ? LANES[th.lane] : ['missile', 'board', 'ion'].includes(th.a) ? 'Straight at us' : 'Everywhere', this.L > 0 && !['missile', 'board', 'ion'].includes(th.a) && ELEMENTS[th.e].name].filter(Boolean).join(', ')), h('div.bar', {}, this.thB = h('i', { style: { background: c } }))] : h('b', {}, 'All clear')));
    }
    if (pg === 'look' && th) this.thB.style.width = cl(th.t / (th.live ? A.act : th.max), 0, 1) * 100 + '%';
    if (pg === 'tale') this.say2('a', Math.ceil(T.t) + 's'); else if (pg === 'chart') this.say2('a', S.jump >= 100 ? 'Ready' : Math.floor(S.jump) + '%', S.jump >= 100); else if (pg === 'shop') { const no = this.cant(S, Object.keys(GOODS)[this.good]); this.say2('a', no, !no); } else this.say2('a', '', !!(th && !th.live && !S.relay.lane));
    if (this.do.b) { const f = S.phase === 'fight'; this.say2('b', f ? Math.floor(S.resolve) + '%' : 'Only in a fight', f && S.resolve >= 100); this.do.b.el.style.setProperty('--fill', S.resolve + '%'); }
  }
  // Stops we can reach are numbered. The Captain only gets a rough idea of each; Comms can find out more.
  chart(S) {
    const M = S.map, N = S.nav, C = Math.max(...M.n.map(n => n.c)), X = n => 24 + n.c / C * 452, Y = n => 22 + n.y * 86, g = SVG('svg', { viewBox: '0 0 500 130', class: 'chart' }), opt = new Map(N.opts.map((o, i) => [o.i, i])); const line = (a, b, on) => g.append(SVG('line', { x1: X(a), y1: Y(a), x2: X(b), y2: Y(b), class: on ? 'on' : '' }));
    M.n.forEach((n, i) => n.to.forEach(j => { if (n.c < M.n[j].c || i < j) line(n, M.n[j], false); })); N.opts.forEach((o, i) => line(M.n[M.at], M.n[o.i], i === N.pick));
    M.n.forEach((n, i) => { const o = opt.get(i), t = SVG('text', { x: X(n), y: Y(n) + 5 }), q = SVG('g', { class: ['node', i === M.at && 'at', n.been && 'been', o != null && 'can', o === N.pick && 'on', n.end && 'end'].filter(Boolean).join(' ') }, SVG('circle', { cx: X(n), cy: Y(n), r: o != null ? 13 : i === M.at ? 11 : 7 }), t); t.textContent = i === M.at ? '▲' : o != null ? o + 1 : ''; if (o != null) q.addEventListener('pointerdown', ev => { ev.preventDefault(); play('click'); this.act('course', o); }); g.append(q); });
    const o = N.opts[N.pick]; return [g, h('div.hint', {}, o ? `Course ${N.pick + 1}: ` : '', h('b', {}, o ? o.kind === 'lair' ? 'The way out' : o.hint : ''))];
  }
  comFrame(dt, S, live, mv) {
    const e = this.e, T = this.tune, trip = S.phase === 'voyage', ready = S.scanCd <= 0 && !S.ident && live && !S.song; this.say2('a', S.song ? '' : ready ? '' : 'Not ready', ready); this.hitT = Math.max(0, (this.hitT || 0) - dt);
    const ik = S.tale ? 't' + S.tale.heard : S.foe && !S.ident ? 'f' + JSON.stringify([S.foe.seen, S.foe.down, S.foe.run >= .2 && Math.round(S.foe.run * 20)]) + (this.hitT > 0) : S.weak ? 'w' + S.weak.p + Math.ceil(S.weak.t) + (this.hitT > 0) : S.ident ? 'i' : trip ? JSON.stringify([S.nav.opts, S.stop.beat]) : ''; if (ik !== this.ik) { this.ik = ik; fill(e.intel, S.tale ? [h('span.heard', {}, S.tale.heard)] : S.foe && !S.ident ? this.foeIntel(S.foe) : S.weak ? [h('b', { style: { color: GOLD } }, PART_NAME[S.weak.p]), h('span', {}, 'Looks thin there'), h('small', {}, Math.ceil(S.weak.t) + 's'), this.hitT > 0 ? h('strong', {}, 'Direct hit') : null] : S.ident ? [h('b', { style: { color: GOLD } }, 'READING…')] : trip ? [S.nav.opts.map((o, i) => h('span', {}, `${i + 1}: `, o.been ? 'Been there' : o.kind ? h('strong', {}, PLACES[o.kind].name) : '…')), S.stop.beat ? h('small.beat', {}, 'A heartbeat, very close') : null] : [h('b', {}, '…')]); }
    e.song.hidden = !S.song; e.scope.hidden = !!S.song; e.scanL.textContent = S.song ? 'COPY THE TUNE' : 'SCANNER'; if (S.song) { const k = S.song.seq.join() + S.song.i; if (this.sk !== k) { this.sk = k; fill(e.song, h('div', {}, S.song.seq.map((n, i) => h('i' + (i < S.song.i ? '.done' : i === S.song.i ? '.now2' : ''), {}, ARROW[NOTE[n]]))), h('div', {}, NOTE.map((d, i) => h('button', { 'aria-label': d, onpointerdown: ev => { ev.preventDefault(); this.act('note', i); } }, ARROW[d])))); } e.scanS.textContent = ''; return; } this.sk = null;
    // Left and right change the pitch, up and down the height. Starving the scanner of power makes the gold wave shake.
    const sp = dt * .42; T.f = cl(T.f + mv.x * sp, 0, 1); T.a = cl(T.a + mv.y * sp, 0, 1); e.scanS.textContent = ready ? '' : 'WAIT'; const fuzz = Math.max(0, 1.1 - this.gain(S)) * 16;
    const g = e.scope.getContext('2d'), W = 300, H = 170, t = performance.now() / 420; g.clearRect(0, 0, W, H); g.strokeStyle = 'rgba(110,220,140,.2)'; g.lineWidth = 1; for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(i * 50, 0); g.lineTo(i * 50, H); g.stroke(); } for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(0, i * 42); g.lineTo(W, i * 42); g.stroke(); }
    const wave = (f, a, c, l, z) => { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); for (let x = 0; x <= W; x += 3) g.lineTo(x, H / 2 + Math.sin(x / W * (6 + f * 34) + t) * a * (H / 2 - 8) + (z ? (Math.random() - .5) * z : 0)); g.stroke(); }; g.globalAlpha = ready ? 1 : .3; wave(T.tf, T.ta, '#ffd05a', 5, fuzz); wave(T.f, T.a, '#66e0ff', 3); g.globalAlpha = 1;
  }
  foeIntel(F) { const l = Object.entries(F.seen); return [...Object.entries(FOE_AT).map(([p, n]) => h('span' + (F.seen[p] && F.down.includes(F.seen[p]) ? '.gone' : ''), {}, n + ': ', F.seen[p] ? h('strong', {}, FOE_ROOM[F.seen[p]]) : '…')), F.run >= .2 ? h('small.beat', {}, 'Their engines are charging: ' + Math.floor(F.run * 100) + '%') : null, this.hitT > 0 ? h('strong', {}, 'Direct hit') : null]; }
  drawPlot(S) {
    const g = this.plot.getContext('2d'), W = 300, H = 162, X = x => (x / FIELD.x + 1) / 2 * (W - 24) + 12, Y = y => (1 - (y / FIELD.y + 1) / 2) * (H - 24) + 12, L = this.local; g.clearRect(0, 0, W, H);
    for (const e of S.ents) { if (e.z > 4 || e.z < -130) continue; const near = cl(1 + e.z / 130, .15, 1), bad = HOSTILE.includes(e.k), tt = e.vz > 0 ? -e.z / e.vz : 0; g.globalAlpha = near; g.fillStyle = e.k === 'mis' || e.k === 'pod' ? '#ff3030' : bad ? '#ff7a4a' : e.k === 'cache' ? '#d58bff' : '#7dffb0'; g.beginPath(); g.arc(X(e.x + e.vx * tt), Y(e.y + e.vy * tt), 2 + near * 5, 0, 7); g.fill(); } g.globalAlpha = 1; g.fillStyle = L.rollT > 0 ? GOLD : '#fff'; const x = X(L.x), y = Y(L.y); g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 8, y + 7); g.lineTo(x, y + 3); g.lineTo(x - 8, y + 7); g.fill();
  }
  // ---------- snapshot-rate updates ----------
  snap(S) {
    this.S = S; const e = this.e, st = S.st, trip = S.phase === 'voyage', r = this.role, cap = r === 'captain', eng = r === 'engineer'; e.trip.hidden = !trip || !(cap || eng); e.boss.hidden = r !== 'comms' || trip || S.phase === 'intro' && !S.foe && S.it < 6.6; e.health.hidden = !(cap || eng); e.syncBox.hidden = this.L < 2 || S.phase !== 'fight'; e.syncBox.classList.toggle('full', S.sync >= 100);
    if (trip) { const p = PLACES[S.stop.kind].name; if (e.place.textContent !== p) { e.place.textContent = p; e.region.textContent = ' ' + SECTOR[S.sector].name; } e.jump.style.width = S.jump + '%'; }
    const nm = S.foe ? FOES[S.foe.k].name : SECTOR[S.sector].dragon; if (e.bossN.textContent !== nm) { e.bossN.textContent = nm; e.bossT.textContent = S.foe ? '' : ' ' + SECTOR[S.sector].title; } e.bossS.hidden = !S.foe; if (S.foe) e.fsh.style.width = S.foe.sh * 100 + '%';
    for (const q in this.life) { const c = S.crew?.[q], o = this.life[q]; o.hidden = !c; if (c) { o.style.width = c.hp + '%'; o.classList.toggle('bad', c.hp < 45); } } if (this.my) this.tint(this.my, S.rooms[ROOM_OF[r]]); e.hp.style.width = S.d.hp / S.d.max * 100 + '%'; e.sync.style.width = S.sync + '%'; e.hullB.style.width = S.hull / st.hull * 100 + '%'; e.hull.textContent = Math.ceil(S.hull); e.shdB.style.width = S.shield / st.shield * 100 + '%'; e.shd.textContent = Math.round(S.shield); e.shdB.style.background = this.L > 0 ? ELEMENTS[S.pol].color : ''; e.vig.classList.toggle('low', S.hull < st.hull * .3 && (S.phase === 'fight' || trip)); e.vig.classList.toggle('emp', S.emp > 0);
  }
  say(who, text, cls = '') { const l = this.e?.logEl; if (!l) return; l.append(h('p' + (cls ? '.' + cls : ''), {}, who ? h('b', {}, who + ': ') : null, text)); while (l.children.length > 4) l.firstChild.remove(); const el = l.lastChild; setTimeout(() => el.classList.add('old'), 7000); }
  // Mostly sound. What a sound means, and what to do about it, is for the crew to work out.
  event(e) {
    const me = this.role, S = this.S, P = play; switch (e.k) {
      case 'begin': P('alarm'); break; case 'roar': P('roar'); break; case 'contact': P('wind'); break; case 'stage': P('roar'); this.app.rage(e.n); break;
      case 'shot': P('shot', S.st.weapon); if (me === 'gunner' && e.hit) { P('hit'); this.e.ret.classList.remove('hit'); void this.e.ret.offsetWidth; this.e.ret.classList.add('hit'); } if (e.weak) { this.hitT = 1.5; P('crit'); } break;
      case 'overheat': P('jam'); break; case 'torp': P('torp'); break; case 'torphit': P('boom'); if (e.weak) this.hitT = 1.5; break; case 'boom': P('small'); break; case 'spit': case 'dodge': P('near'); break;
      case 'hurt': P(e.hull ? 'hurt' : 'shield'); this.in.rumble(e.hull ? .8 : .3, e.hull ? 220 : 90); if (e.hull) { this.e.vig.classList.remove('hit'); void this.e.vig.offsetWidth; this.e.vig.classList.add('hit'); } break;
      case 'match': P('perfect'); break; case 'rolled': if (me !== 'pilot') P('roll'); break; case 'sync': P('sync'); break; case 'sysdown': P('jam'); break; case 'wind': P('wind'); break;
      case 'act': if (e.a === 'breath') P('breath'); else if (e.a === 'nova') P('boom'); else if (e.a !== 'roar') P('roar'); break; case 'broke': P('ready'); break; case 'emp': case 'zap': P('emp'); break; case 'ident': P('relay'); break; case 'weak': case 'decode': P('weak'); break; case 'beat': P('anom'); break; case 'empty': P('jam'); this.say(null, 'Only static.'); break;
      case 'jump': P('strike'); this.e.flash.classList.remove('go'); void this.e.flash.offsetWidth; this.e.flash.classList.add('go'); break; case 'charged': P('ready'); break; case 'nest': P('wind'); this.say(null, 'Several small things are waking up.'); break; case 'relay': P('alarm'); break; case 'pol': P('pol'); break;
      case 'launch': P('torp'); break; case 'shdown': P('emp'); break; case 'roomdown': P('crit'); break; case 'running': P('alarm'); break; case 'foeend': P(e.how === 'dead' ? 'boom' : 'wind'); break; case 'brace': P('over'); break; case 'blocked': P('perfect'); break; case 'fire': P('breath'); break; case 'breach': P('vent'); break; case 'intruder': P('alarm'); break; case 'repelled': case 'back': P('ready'); break; case 'down': P('jam'); this.in.rumble(1, 400); break; case 'bought': P('pick'); break;
      case 'tale': P('relay'); break; case 'taleend': P('click'); this.say(null, e.m); break; case 'pick': P(e.what === 'cache' ? 'cache' : 'pick'); this.say(null, { scrap: 'Scrap', torp: 'Two torpedoes', patch: 'A spare part', cache: 'Something valuable', fuel: 'Fuel' }[e.what] + ' aboard.'); break;
      case 'note': P(e.ok ? 'note' : 'jam', e.n); break; case 'call': P('ready'); break; case 'found': P('cache'); break; case 'strikeReady': P('ready'); break; case 'strike': P('strike'); this.in.rumble(1, 400); break; case 'win': P('win'); break; case 'lose': P('lose'); break;
    }
  }
}
