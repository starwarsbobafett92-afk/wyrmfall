// Peer-to-peer crew link. The host's browser runs the simulation; crewmates connect straight to it over WebRTC.
// PeerJS's free public broker only introduces the browsers to each other.
import { Sim } from './sim.js';
import { ROLES, SECTOR, MODS, cleanProfile } from './data.js';
import { npcProfile, reaction, reply } from './npc.js';
import { VOTE_TIME, SAVE, makeOffers, npcPick, tally } from './vote.js';
const MAX = ROLES.length, PREFIX = 'wyrmfall-v3-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => ABC[b % ABC.length]).join('');
export const validCode = c => /^[A-Z0-9]{5}$/.test(c);

export class Session {
  constructor(on) { this.on = on; this.host = false; this.id = 0; this.players = new Map(); this.sim = null; this.closed = false; this.fund = 0; this.lesson = 3; this.vote = null; addEventListener('pagehide', () => this.close()); } // closing the tab says goodbye at once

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
        if (this.players.size >= MAX) this.removeNpc([...this.players.values()].reverse().find(x => x.npc)?.id); // a real friend takes an NPC's place
        if (this.players.size >= MAX) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 500); return; }
        p = { id: this.nid++, ...cleanProfile(m.p), role: ROLES.find(r => ![...this.players.values()].some(x => x.role === r)), conn }; this.players.set(p.id, p); this.npcSkills();
        conn.send({ t: 'you', id: p.id }); this.lobby(); this.say(null, p.name + ' came aboard');
        if (this.sim) { this.sim.S.human[p.role] = true; conn.send({ t: 'start', cfg: this.runCfg, late: true }); } else if (this.vote) this.sendVote();
      } else if (p) { if (m.t === 'hb') p.seen = performance.now(); else this.recv(p, m); }
    });
    const gone = () => { if (!p || !this.players.has(p.id)) return; this.players.delete(p.id); if (this.vote) { delete this.vote.by[p.id]; this.checkVote(); } if (this.sim) this.sim.S.human[p.role] = false; if (this.cfg.shipOf === p.id) this.cfg.shipOf = 0; this.say(null, p.name + ' left. Auto-crew has the station.'); this.lobby(); };
    this.goners ||= new Map(); this.goners.set(conn, gone); conn.on('close', gone); conn.on('error', gone);
    conn.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') gone(); });
  }
  recv(p, m) {
    if (m.t === 'act') { this.sim?.act(p.role, String(m.a), m.v); }
    else if (m.t === 'role') { const at = [...this.players.values()].find(x => x !== p && x.role === m.r); if (ROLES.includes(m.r) && (!at || at.npc)) { if (at) at.role = p.role; if (this.sim) { this.sim.S.human[p.role] = false; this.sim.S.human[m.r] = true; } p.role = m.r; this.npcSkills(); this.lobby(); } }
    else if (m.t === 'callvote') this.startVote();
    else if (m.t === 'vote') { const V = this.vote, i = Math.floor(Number(m.i)); if (V && i >= SAVE && i < V.offers.length) { V.by[p.id] = i; this.sendVote(); this.checkVote(); } }
    else if (m.t === 'prof') { if (!this.sim) { Object.assign(p, cleanProfile(m.p)); this.lobby(); } }
    else if (m.t === 'chat') { const now = Date.now(); if (now - (p.said || 0) < 400) return; p.said = now; const s = String(m.m ?? '').slice(0, 120).trim(); if (s) { this.say(p, s); if (this.humans() === 1) { const r = reply(s, [...this.players.values()]); if (r) setTimeout(() => { if (!this.closed && this.players.has(r.p.id)) this.say(r.p, r.m); }, 1100); } } }
  }
  // ----- crew votes: everyone aboard gets one vote on how to spend the shared fund -----
  startVote() {
    if (!this.host || this.sim || this.vote) return; const owner = this.players.get(this.cfg.shipOf) || this.players.get(0), offers = makeOffers(owner.ship, { ...owner.owned }, this.fund);
    if (!offers.length) { this.say(null, 'The crew fund is too small for an upgrade. Finish a voyage to fill it.'); return; }
    const V = this.vote = { offers, by: {}, owner: owner.id, ends: performance.now() + VOTE_TIME * 1000 }; this.sendVote(); V.timer = setTimeout(() => this.endVote(V), VOTE_TIME * 1000);
    [...this.players.values()].filter(p => p.npc).forEach((p, i) => setTimeout(() => { if (this.vote === V && this.players.has(p.id)) { V.by[p.id] = npcPick(p.role, offers); this.sendVote(); this.checkVote(); } }, 1200 + i * 900 + Math.random() * 500));
  }
  sendVote() { const V = this.vote; this.all({ t: 'vote', offers: V.offers, by: V.by, fund: this.fund, left: Math.max(0, (V.ends - performance.now()) / 1000) }); }
  checkVote() { const V = this.vote; if (V && !V.over && [...this.players.keys()].every(id => id in V.by)) { V.over = true; setTimeout(() => this.endVote(V), 900); } }
  endVote(V) {
    if (this.closed || this.vote !== V) return; clearTimeout(V.timer); this.vote = null; const cap = [...this.players.values()].find(p => p.role === 'captain'), w = tally(V.by, V.offers.length, cap?.id), offer = V.offers[w] || null, o = this.players.get(V.owner);
    if (offer && o) { this.fund -= offer.cost; o.ship[offer.slot] = offer.id; o.ship.lv[offer.id] = offer.lv; o.owned = { ...o.owned, [offer.id]: offer.lv }; }
    this.all({ t: 'voted', w, offer: o ? offer : null, owner: V.owner, ship: o?.ship.name, by: V.by, offers: V.offers, fund: this.fund }); this.lobby();
  }
  humans() { return [...this.players.values()].filter(p => !p.npc).length; }
  // ----- NPC friends: they fill a seat and talk, and the auto-crew logic in the simulation does the work -----
  addNpc(f) {
    if (!this.host || this.sim || this.players.size >= MAX || [...this.players.values()].some(p => p.npc && p.name === f.name)) return false;
    const free = ROLES.filter(r => ![...this.players.values()].some(p => p.role === r)), p = { id: this.nid++, ...npcProfile(f), role: free.includes(f.likes) ? f.likes : free[0] }; this.players.set(p.id, p); this.lobby(); return true;
  }
  removeNpc(id) { if (this.players.get(id)?.npc) { this.players.delete(id); this.npcSkills(); this.lobby(); } }
  npcSkills() { if (this.sim) this.sim.skill = Object.fromEntries([...this.players.values()].filter(p => p.npc).map(p => [p.role, p.likes === p.role ? .15 : .03])); }
  chatter() { const now = performance.now(); for (const e of this.sim.ev) { if (e.k === 'told') { const c = [...this.players.values()].find(p => p.role === 'comms'); this.say(c || { name: 'Comms', role: 'comms' }, e.m); continue; } const r = reaction(e, [...this.players.values()], this.sim); if (r && (r.force || now - (this.talked || 0) > 6500)) { this.talked = now; this.say(r.p, r.m); } } }
  say(p, m) { this.all({ t: 'chat', from: p ? p.name : null, role: p?.role, m }); }
  setCfg(o) { if (!this.host || this.sim) return; Object.assign(this.cfg, o); if (!SECTOR[this.cfg.sector]) this.cfg.sector = 'cinder'; this.cfg.mods = this.cfg.mods.filter(m => MODS[m]); this.lobby(); }
  lobby() { this.all({ t: 'lobby', code: this.code || null, cfg: this.cfg, fund: this.fund, lesson: this.lesson, players: [...this.players.values()].map(({ conn, said, seen, ...x }) => x) }); }
  launch() {
    if (!this.host || this.sim) return; if (this.vote) this.endVote(this.vote); const pl = [...this.players.values()], owner = this.players.get(this.cfg.shipOf) || pl[0], humans = {}; for (const x of pl) { delete x.seen; if (!x.npc) humans[x.role] = true; }
    // Nobody picks a dragon. The voyage starts in one known region, usually the newest, and what lives there finds the ship.
    const open = this.regions?.length ? this.regions : ['cinder'], regions = this.cfg.daily ? [this.cfg.sector] : open, start = this.cfg.daily || Math.random() < .5 ? regions[regions.length - 1] : regions[Math.floor(Math.random() * regions.length)];
    this.runCfg = { sector: start, voyage: { regions }, threat: this.cfg.threat, mods: this.cfg.mods, daily: this.cfg.daily, lesson: this.lesson, ship: owner.ship, captain: owner.name };
    this.sim = new Sim({ ...this.runCfg, crews: pl.map(x => ({ relics: x.crew.relics, sets: x.sets })), humans });
    this.npcSkills(); this.all({ t: 'start', cfg: { ...this.runCfg } }); this.clock();
  }
  // Each player's picture is made for their seat, so nobody receives another station's secrets.
  sendSnaps() { const f = this.sim.frames(); for (const p of this.players.values()) if (p.conn?.open) p.conn.send({ t: 'snap', d: f(p.role) }); this.on({ t: 'snap', d: f(this.players.get(0).role) }); }
  // A worker timer keeps the battle running when the host's tab is in the background.
  clock() {
    this.worker ||= new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' })));
    let last = performance.now(), acc = 0, n = 0;
    this.worker.onmessage = () => {
      const sim = this.sim; if (!sim) return; const now = performance.now(); acc = Math.min(.25, acc + (now - last) / 1000); last = now;
      if (this.paused && this.humans() === 1) { acc = 0; if (n++ % 6 === 0) this.sendSnaps(); return; } // paused, but the picture and prompts stay live
      while (acc >= 1 / 30) { sim.step(1 / 30); acc -= 1 / 30; }
      if (n % 30 === 0) for (const p of [...this.players.values()]) if (p.seen && now - p.seen > 8000) { this.goners.get(p.conn)?.(); p.conn.close(); } // crashed or lost its connection
      if (n++ % 2 === 0) { this.chatter(); this.sendSnaps(); }
      if (sim.S.endT > (sim.S.phase === 'win' ? 7 : 5)) { const rewards = sim.rewards(); this.sim = null; this.worker.onmessage = null; this.fund += rewards.scrap; this.all({ t: 'end', r: rewards, fund: this.fund }); this.lobby(); }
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
      c.on('data', m => { if (!m || typeof m !== 'object') return; ok = true; clearTimeout(timer); if (m.t === 'you') { this.id = m.id; this.code = code; } else if (m.t === 'full') fail('That ship already has a full crew of five.'); else { if (m.t === 'snap' && performance.now() - (this.beat || 0) > 1500) { this.beat = performance.now(); c.send({ t: 'hb' }); } this.on(m); } });
      c.on('close', () => fail('Lost the link to the host ship.'));
      c.on('iceStateChanged', s => { if (s === 'failed') fail('Lost the link to the host ship.'); });
    });
    peer.on('error', e => { if (!ok) { clearTimeout(timer); fail(e.type === 'peer-unavailable' ? 'No ship is using that code.' : 'Could not connect (' + e.type + ').'); } });
  }
  send(m) { if (this.host) { const p = this.players.get(0); if (p) this.recv(p, m); } else if (this.conn?.open) this.conn.send(m); }
  act(a, v) { this.send({ t: 'act', a, v }); }
  close() { this.closed = true; this.worker?.terminate(); this.sim = null; clearTimeout(this.vote?.timer); this.vote = null; try { this.peer?.destroy(); } catch { /* already gone */ } }
}
