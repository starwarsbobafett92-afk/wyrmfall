import { $, h, fill, toast, ask, keyboard } from './ui.js';
import { save, store, profile, applyRewards, lesson, fitUpgrade, regions, threat } from './save.js';
import { Input } from './input.js';
import { cleanProfile, ROLES, ROLE_INFO, ELEMENTS, PART_NAME, FOE_AT } from './data.js';
import { Session } from './net.js';
import { World } from './gfx/world.js';
import { Stations } from './stations.js';
import { Menus } from './menus.js';
import { unlock, volumes, setMood, hum, play } from './audio.js';

class App {
  constructor() {
    this.world = new World($('#view'), save.opts); this.input = new Input(this); this.stations = new Stations(this); this.menus = new Menus(this); this.inBattle = false; volumes(save.opts.vol, save.opts.music);
    for (const e of ['pointerdown', 'keydown']) addEventListener(e, unlock); this.dragOrbit(); this.menus.title(); let last = performance.now();
    const loop = now => { requestAnimationFrame(loop); const dt = Math.min(.1, (now - last) / 1000); last = now; this.input.poll(dt); const s = this.session; if (s?.host) s.paused = this.inBattle && (!$('#modal').hidden || !!this.stations.briefBy); const local = this.inBattle ? this.stations.frame(dt, this.world) : null; this.world.frame(dt, local); if (this.inBattle && this.stations.S) hum(true, .3 + this.stations.S.pow.eng * .18); }; requestAnimationFrame(loop);
  }
  dragOrbit() { let d = null; const c = $('#view'), o = this.world.orbit; c.addEventListener('pointerdown', e => { if (!this.inBattle) { d = [e.clientX, e.clientY]; o.auto = false; } }); addEventListener('pointermove', e => { if (d) { o.a -= (e.clientX - d[0]) * .008; o.h = Math.min(1, Math.max(-.12, o.h + (e.clientY - d[1]) * .004)); d = [e.clientX, e.clientY]; } }); addEventListener('pointerup', () => { d = null; }); c.addEventListener('wheel', e => { if (!this.inBattle) o.d = Math.min(12, Math.max(-6, o.d + e.deltaY * .01)); }, { passive: true }); }
  // Is something covering the station, so that keys should not reach it? And is the fight itself on hold?
  blocked() { return !$('#modal').hidden || !$('#vote').hidden || !!this.stations.briefBy; }
  frozen() { return !!this.session?.host && !!this.session.paused && this.session.humans() === 1; }
  begin(then) { if (save.made) then(); else this.menus.create(then); }
  padNote(on) { toast(on ? 'Controller connected' : 'Controller disconnected', on ? 'gold' : 'warn'); }
  meId() { return this.session?.id ?? 0; }
  me() { return this.lobby?.players.find(p => p.id === this.meId()); }
  showHangar() { if (this.inBattle) return; const alone = this.menus.mode === 'create' || this.menus.mode === 'hangar' && this.menus.tab === 'crew', pl = alone ? null : this.lobby?.players, mine = cleanProfile(profile()); this.world.hangar(mine, pl?.length ? pl.map(p => p.id === this.meId() ? { ...mine, role: p.role } : { ...cleanProfile(p), role: p.role }) : [{ ...mine, role: 'captain' }]); }
  enterHangar(online = false) { this.session?.close(); this.lobby = null; this.session = new Session(m => this.on(m)); this.session.fund = save.fund; this.session.lesson = lesson(); this.menus.mode = 'hangar'; this.session.startHost(profile(), online); this.syncHost(); this.menus.open('hunt'); }
  // The host's own story decides where the ship can go and how strong the dragons are. A ship that was handed over keeps the old host's.
  syncHost() { const s = this.session; if (!s?.host || s.inherited && s.regions?.length) return; s.regions = regions(); s.lesson = lesson(); s.setCfg({ threat: threat() }); }
  playSolo() { this.enterHangar(); this.menus.findFriends(); }
  playFriends() { this.enterHangar(true); }
  joinCrew(code) { this.session?.close(); this.lobby = null; this.session = new Session(m => this.on(m)); this.menus.waiting('Hailing ship ' + code + '…'); this.session.join(code, profile()); }
  leave() { this.session?.close(); this.session = null; this.lobby = null; this.endBattle(); $('#modal').hidden = $('#vote').hidden = true; if (location.search) history.replaceState(null, '', location.pathname); this.menus.title(); }
  sendProfile() { this.session?.send({ t: 'prof', p: profile() }); }
  takeSeat(r) { const p = this.lobby?.players.find(x => x.role === r); if (p) { if (p.id !== this.meId() && !p.npc && this.me()?.role) toast('Asked ' + p.name + ' to swap seats'); if (p.id === this.meId()) return; } this.session.send({ t: 'role', r }); play('click'); }
  // Seats, swaps and quick words in one place, so everything a crew needs is reachable from a controller.
  crewPanel() {
    const b = $('#modal'); if (!b.hidden) { b.hidden = true; return; } if (!this.inBattle) return; play('click'); const me = this.meId(), close = () => { b.hidden = true; }, w = this.swapAsk?.until > performance.now() ? this.swapAsk : null, reply = ok => { this.session.send({ t: 'swapok', ok }); this.swapAsk = null; close(); }, say = t => () => { this.session.send({ t: 'chat', m: t }); close(); };
    const words = [['Aim', Object.values(this.stations.S?.foe || this.stations.S?.phase === 'voyage' ? FOE_AT : PART_NAME).map(t => t[0] + t.slice(1).toLowerCase())], ['Danger', ['From the left', 'From the right', 'From above', 'From below', 'Down the middle', 'Brace', 'Shoot it down']], ['Room', ['Fire in here', 'Someone broke in', 'I need air', 'I am hurt']], ['Shield', Object.values(ELEMENTS).map(e => e.name)], ['Power', ['Engines', 'Shields', 'Guns', 'Scanner', 'Life support', 'Medbay'].map(t => 'More power to ' + t.toLowerCase())], ['Talk', ['Yes', 'No', 'Wait', 'Help', 'Sorry']]];
    fill(b, h('div.pause.crewbox', {}, w ? h('section.lesson', {}, h('b', {}, `${w.name} wants to swap seats`), h('span', {}, `You would become the ${ROLE_INFO[w.r].name}.`), h('div.row', {}, h('button.primary', { onclick: () => reply(true) }, 'Swap'), h('button', { onclick: () => reply(false) }, 'Stay here'))) : null,
      h('h3', {}, 'Change seat'), h('div.row.wrap', {}, ROLES.map(r => { const p = this.lobby.players.find(x => x.role === r); return h('button' + (p?.id === me ? '.on' : ''), { disabled: p?.id === me, onclick: () => { close(); this.takeSeat(r); } }, ROLE_INFO[r].name, h('small', {}, ' ' + (!p ? 'empty' : p.id === me ? 'you' : p.npc ? p.name + ', NPC' : 'ask ' + p.name))); })),
      h('h3', {}, 'Say something'), words.map(([l, ts]) => h('div.look', {}, h('span', {}, l), h('div.row.wrap', {}, ts.map(t => h('button', { onclick: say(t) }, t))))), h('div.row', {}, h('button', { onclick: () => { close(); this.openChat(); if (['pad', 'ps'].includes(this.input.mode)) keyboard($('#chat input')); } }, 'Type a message'), h('button' + (w ? '' : '.primary'), { 'data-back': '1', onclick: close }, 'Back')))); b.hidden = false;
  }
  toggleView() { this.world.view = this.world.view === 'bridge' ? 'chase' : 'bridge'; play('click'); }
  rage(n) { setMood(n >= 3 ? 'rage' : 'battle'); }
  endBattle() { this.inBattle = false; this.stations.stop(); hum(false); setMood('hangar'); document.body.classList.remove('battle'); $('#chat').hidden = true; }

  on(m) {
    if (m.t === 'lobby') {
      const old = this.lobby; this.lobby = m; if (this.session?.host && !this.session.inherited && save.fund !== m.fund) { save.fund = m.fund; store(); } if (this.inBattle) { const me = this.me(); if (me) { if (me.role !== this.stations.role) this.world.view = me.role === 'pilot' ? 'chase' : 'bridge'; this.stations.setRole(me.role); this.world.setSeat(m.players, me.role); } } else if (this.menus.mode === 'wait') this.menus.open('hunt'); else if (this.menus.tab === 'hunt' || old?.players.length !== m.players.length) this.menus.refresh();
    } else if (m.t === 'start') {
      const me = this.me(); if (!me) return; $('#menu').hidden = $('#modal').hidden = $('#vote').hidden = true; document.body.classList.add('battle'); m.cfg.ship = cleanProfile({ ship: m.cfg.ship }).ship; this.world.view = me.role === 'pilot' ? 'chase' : 'bridge'; this.world.battle(m.cfg, this.lobby.players, me.role); this.inBattle = true; this.stations.start(m.cfg, me.role); this.lastSector = m.cfg.sector; setMood('hangar');
    } else if (m.t === 'snap') {
      if (!this.inBattle) return; const { S, ev } = JSON.parse(m.d); if (S.sector !== this.world.sec.id) { const c = this.stations.cfg; c.sector = this.lastSector = S.sector; this.world.battle(c, this.lobby.players, this.stations.role); } // jumped into another region
      this.world.snap(S); this.stations.snap(S); for (const e of ev) { if (e.k === 'begin') setMood('battle'); if (e.k === 'foeend' || e.k === 'jump') setMood('hangar'); this.world.event(e); this.stations.event(e); }
    } else if (m.t === 'end') {
      if (!this.inBattle) return; const role = this.stations.role, before = save.beaten[m.r.sector] || 0; this.endBattle(); this.luck = Math.min(1, Math.max(0, +m.r.luck || 0)); const wasL = lesson(), ups = applyRewards(m.r, role); if (this.session.inherited && m.r.win) this.session.regions = this.session.regions.filter(x => x !== m.r.sector); this.syncHost(); this.sendProfile(); this.menus.report(m.r, ups, before, m.fund, wasL);
    } else if (m.t === 'vote') { if (!this.inBattle) this.menus.vote(m); } else if (m.t === 'voted') {
      if (m.owner === this.meId() && m.offer) { fitUpgrade(m.offer); this.sendProfile(); } this.menus.voted(m);
    } else if (m.t === 'abort') { this.endBattle(); this.menus.open('hunt'); }
    else if (m.t === 'chat') { if (this.inBattle) this.stations.say(m.from, String(m.m), m.from ? 'chat' : ''); else toast((m.from ? m.from + ': ' : '') + m.m); }
    else if (m.t === 'swap') { this.swapAsk = { ...m, until: performance.now() + 25000 }; play('relay'); if (this.inBattle) toast(`${m.name} asks to swap seats. Open Crew (${this.input.label('swap')}) to answer.`); else ask({ title: `${m.name} wants to swap seats`, body: `You would become the ${ROLE_INFO[m.r].name}.`, yes: 'Swap', no: 'Stay here' }).then(ok => this.session?.send({ t: 'swapok', ok })); }
    else if (m.t === 'swapno') toast(m.busy ? m.name + ' already has that seat. Pick a free one first.' : m.name + ' would rather stay put.');
    else if (m.t === 'link') { toast(!m.on ? 'The host left. Finding the ship again…' : m.host ? 'The host left. The ship is yours now.' : 'Back aboard.', m.on ? 'gold' : 'warn'); if (m.on && !this.inBattle) this.menus.refresh(); }
    else if (m.t === 'neterr') { toast(m.m, 'warn'); if (m.back) { this.session = null; this.lobby = null; this.endBattle(); this.menus.title(); } else this.menus.refresh(); }
  }
  openChat() { const c = $('#chat'), i = c.querySelector('input'); c.hidden = false; i.value = ''; i.focus(); }
  pauseMenu() {
    const b = $('#modal'); if (!b.hidden) { b.hidden = true; return; } const host = this.session?.host, solo = this.lobby?.players.filter(p => !p.npc).length === 1; play('click');
    fill(b, h('div.pause', {}, h('h2', {}, solo ? 'Paused' : 'Menu'), solo ? null : h('p.dim', {}, 'The voyage continues while this is open.'), h('button.primary.huge', { 'data-back': '1', onclick: () => { b.hidden = true; } }, 'Back to the ship'), h('button', { onclick: () => { b.hidden = true; this.toggleView(); } }, 'Change camera'), h('label.field.inline', {}, 'Effects ', h('input', { type: 'range', min: 0, max: 1, step: .05, value: save.opts.vol, oninput: e => { save.opts.vol = +e.target.value; volumes(save.opts.vol, save.opts.music); store(); } })), h('label.field.inline', {}, 'Music ', h('input', { type: 'range', min: 0, max: 1, step: .05, value: save.opts.music, oninput: e => { save.opts.music = +e.target.value; volumes(save.opts.vol, save.opts.music); store(); } })), host ? h('button.danger', { onclick: () => { b.hidden = true; this.session.abort(); } }, 'Abandon voyage') : null, host && solo ? null : h('button.danger', { onclick: () => this.leave() }, 'Leave crew'))); b.hidden = false;
  }
}
$('#chat').addEventListener('submit', e => { e.preventDefault(); const i = $('#chat input'), t = i.value.trim(); if (t) app.session?.send({ t: 'chat', m: t }); $('#chat').hidden = true; i.blur(); });
$('#chat input').addEventListener('keydown', e => { if (e.key === 'Escape') { $('#chat').hidden = true; e.target.blur(); } e.stopPropagation(); });
let app; try { app = window.wyrmfall = new App(); $('#boot').remove(); } catch (e) { console.error(e); $('#boot').textContent = 'Wyrmfall needs WebGL 2. Turn on hardware acceleration or try another browser.'; }
