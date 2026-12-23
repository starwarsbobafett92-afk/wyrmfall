// Peer-to-peer crew link. The host's browser runs the simulation; crewmates connect straight to it over WebRTC.
// PeerJS's free public broker only introduces the browsers to each other.
import { Sim } from './sim.js';
import { ROLES, SECTOR, MODS, cleanProfile } from './data.js';
const PREFIX = 'wyrmfall-v1-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => ABC[b % ABC.length]).join('');
export const validCode = c => /^[A-Z0-9]{5}$/.test(c);

export class Session {
  constructor(on) { this.on = on; this.host = false; this.id = 0; this.players = new Map(); this.sim = null; this.closed = false; }

  // ----- hosting -----
  startHost(prof, online) {
    this.host = true; this.cfg = { sector: 'cinder', threat: 1, mods: [], daily: false, shipOf: 0 };
    this.players.set(0, { id: 0, ...cleanProfile(prof), role: 'pilot' }); this.nid = 1;
    if (online) this.openLine(0); this.lobby();
  }
  openLine(tries) {
    if (!window.Peer) { this.on({ t: 'neterr', m: 'The crew link library did not load. You can still fly solo.' }); return; }
    const code = newCode(), peer = this.peer = new window.Peer(PREFIX + code);
    peer.on('open', () => { this.code = code; this.lobby(); });
    peer.on('connection', c => this.accept(c));
    peer.on('disconnected', () => { if (!this.closed) setTimeout(() => { try { if (!this.closed && !peer.destroyed) peer.reconnect(); } catch { /* broker unreachable; live links keep working */ } }, 2000); });
    peer.on('error', e => { if (this.closed) return; if (e.type === 'unavailable-id' && tries < 4) { peer.destroy(); this.openLine(tries + 1); } else if (!this.code) this.on({ t: 'neterr', m: 'Could not open a crew channel (' + e.type + '). You can still fly solo.' }); });
  }
  accept(conn) {
    let p = null;
    conn.on('data', m => {
      if (!m || typeof m !== 'object' || this.closed) return;
      if (m.t === 'hello' && !p) {
        if (this.players.size >= 4) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 500); return; }
        const used = [...this.players.values()].map(x => x.role); p = { id: this.nid++, ...cleanProfile(m.p), role: ROLES.find(r => !used.includes(r)), conn }; this.players.set(p.id, p);
        conn.send({ t: 'you', id: p.id }); this.lobby(); this.say(null, p.name + ' came aboard');
        if (this.sim) { this.sim.S.human[p.role] = true; conn.send({ t: 'start', cfg: this.runCfg, late: true }); }
      } else if (p) this.recv(p, m);
    });
    const gone = () => { if (!p || !this.players.has(p.id)) return; this.players.delete(p.id); if (this.sim) this.sim.S.human[p.role] = false; if (this.cfg.shipOf === p.id) this.cfg.shipOf = 0; this.say(null, p.name + ' left. Auto-crew has the station.'); this.lobby(); };
    conn.on('close', gone); conn.on('error', gone);
    conn.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') gone(); });
  }
  recv(p, m) {
    if (m.t === 'act') { this.sim?.act(p.role, String(m.a), m.v); }
    else if (m.t === 'role') { if (ROLES.includes(m.r) && ![...this.players.values()].some(x => x !== p && x.role === m.r)) { if (this.sim) { this.sim.S.human[p.role] = false; this.sim.S.human[m.r] = true; } p.role = m.r; this.lobby(); } }
    else if (m.t === 'prof') { if (!this.sim) { Object.assign(p, cleanProfile(m.p)); this.lobby(); } }
    else if (m.t === 'chat') { const now = Date.now(); if (now - (p.said || 0) < 400) return; p.said = now; const s = String(m.m ?? '').slice(0, 120).trim(); if (s) this.say(p, s); }
  }
  say(p, m) { this.all({ t: 'chat', from: p ? p.name : null, role: p?.role, m }); }
  setCfg(o) { if (!this.host || this.sim) return; Object.assign(this.cfg, o); if (!SECTOR[this.cfg.sector]) this.cfg.sector = 'cinder'; this.cfg.mods = this.cfg.mods.filter(m => MODS[m]); this.lobby(); }
  lobby() { this.all({ t: 'lobby', code: this.code || null, cfg: this.cfg, players: [...this.players.values()].map(({ conn, said, ...x }) => x) }); }
  launch() {
    if (!this.host || this.sim) return; const pl = [...this.players.values()], owner = this.players.get(this.cfg.shipOf) || pl[0], humans = {}; for (const x of pl) humans[x.role] = true;
    this.runCfg = { sector: this.cfg.sector, threat: this.cfg.threat, mods: this.cfg.mods, daily: this.cfg.daily, ship: owner.ship, captain: owner.name };
    this.sim = new Sim({ ...this.runCfg, crews: pl.map(x => ({ relics: x.crew.relics, sets: x.sets })), humans });
    this.all({ t: 'start', cfg: this.runCfg }); this.clock();
  }
  // A worker timer keeps the battle running when the host's tab is in the background.
  clock() {
    this.worker ||= new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' })));
    let last = performance.now(), acc = 0, n = 0;
    this.worker.onmessage = () => {
      const sim = this.sim; if (!sim) return; const now = performance.now(); acc = Math.min(.25, acc + (now - last) / 1000); last = now;
      if (this.paused && this.players.size === 1) { acc = 0; return; }
      while (acc >= 1 / 30) { sim.step(1 / 30); acc -= 1 / 30; }
      if (n++ % 2 === 0) this.all({ t: 'snap', d: sim.snapshot() });
      if (sim.S.endT > (sim.S.phase === 'win' ? 7 : 5)) { const rewards = sim.rewards(); this.sim = null; this.worker.onmessage = null; this.all({ t: 'end', r: rewards }); this.lobby(); }
    };
  }
  abort() { if (this.host && this.sim) { this.sim.S.hull = 0; this.sim.checkDead(); this.paused = false; if (this.sim.S.phase === 'intro') { this.sim = null; this.all({ t: 'abort' }); } } }
  all(m) { for (const p of this.players.values()) if (p.conn?.open) p.conn.send(m); this.on(m); }

  // ----- joining -----
  join(code, prof) {
    if (!window.Peer) { this.on({ t: 'neterr', m: 'The crew link library did not load. Check your connection and reload.' }); return; }
    const peer = this.peer = new window.Peer(); let ok = false;
    const fail = m => { if (!this.closed) { this.close(); this.on({ t: 'neterr', m, back: true }); } };
    const timer = setTimeout(() => { if (!ok) fail('No answer on that channel. Check the code, or try another network.'); }, 20000);
    peer.on('open', () => {
      const c = this.conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      c.on('open', () => c.send({ t: 'hello', p: prof }));
      c.on('data', m => { if (!m || typeof m !== 'object') return; ok = true; clearTimeout(timer); if (m.t === 'you') { this.id = m.id; this.code = code; } else if (m.t === 'full') fail('That ship already has a crew of four.'); else this.on(m); });
      c.on('close', () => fail('Lost the link to the host ship.'));
      c.on('iceStateChanged', s => { if (s === 'failed') fail('Lost the link to the host ship.'); });
    });
    peer.on('error', e => { if (!ok) { clearTimeout(timer); fail(e.type === 'peer-unavailable' ? 'No ship is using that code.' : 'Could not connect (' + e.type + ').'); } });
  }
  send(m) { if (this.host) { const p = this.players.get(0); if (p) this.recv(p, m); } else if (this.conn?.open) this.conn.send(m); }
  act(a, v) { this.send({ t: 'act', a, v }); }
  close() { this.closed = true; this.worker?.terminate(); this.sim = null; try { this.peer?.destroy(); } catch { /* already gone */ } }
}
