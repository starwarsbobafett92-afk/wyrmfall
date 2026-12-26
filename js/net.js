// Peer-to-peer crew link. The host's browser runs the simulation; crewmates connect straight to it over WebRTC.
// PeerJS's free public broker only introduces the browsers to each other.
import { Sim } from './sim.js';
import { ROLES, SECTOR, MODS, LANES, ELEMENTS, SKILLS, cleanProfile, ranks } from './data.js';
import { npcProfile, reaction, reply } from './npc.js';
import { VOTE_TIME, SAVE, makeOffers, npcPick, tally } from './vote.js';
const MAX = ROLES.length, PREFIX = 'wyrmfall-v5-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => ABC[b % ABC.length]).join('');
const peerId = (code, gen) => PREFIX + code + (gen ? '-' + gen : ''), secret = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
// If the host goes quiet for this long, the next person in line takes over.
const QUIET = 9000, GENS = 5;
export const validCode = c => /^[A-Z0-9]{5}$/.test(c);

export class Session {
  constructor(on) { this.on = on; this.host = false; this.id = 0; this.players = new Map(); this.sim = null; this.closed = false; this.fund = 0; this.lesson = 3; this.vote = null; this.stage = 'seats'; this.gen = 0; this.swaps = new Map(); addEventListener('pagehide', () => this.close(true)); this.beat = setInterval(() => this.pulse(), 2000); } // closing the tab says goodbye at once
  // Every two seconds: the host says it is still there and hands its notes to the next in line; everyone else checks that it did.
  pulse() {
    if (this.closed) return; const now = performance.now();
    if (this.host) { for (const p of [...this.players.values()]) if (p.conn) { if (p.seen && now - p.seen > QUIET) { this.goners.get(p.conn)?.(); p.conn.close(); } else if (p.conn.open) p.conn.send({ t: 'hb' }); } this.backup(); }
    else if (this.conn?.open && this.heard) { this.conn.send({ t: 'hb' }); if (now - this.heard > QUIET) this.lostHost(); }
  }
  heir() { return [...this.players.values()].find(p => p.conn?.open); }
  backup() { const p = this.heir(); if (!p || this.vote) return; p.conn.send({ t: 'notes', d: { players: [...this.players.values()].map(({ conn, said, seen, ...x }) => x), cfg: this.cfg, runCfg: this.runCfg, fund: this.fund, stage: this.stage, nid: this.nid, lesson: this.lesson, regions: this.regions, gen: this.gen, me: this.id, sim: this.sim?.dump() || null } }); }

  // ----- hosting -----
  startHost(prof, online) {
    this.host = true; this.cfg = { sector: 'cinder', threat: 1, mods: [], daily: false, shipOf: 0 };
    this.players.set(0, { id: 0, ...cleanProfile(prof), role: online ? null : 'pilot' }); this.nid = 1; this.stage = online ? 'wait' : 'seats';
    if (online) this.openLine(0); this.lobby();
  }
  setStage(s) { if (!this.host || this.sim) return; this.stage = s; if (s === 'wait') for (const p of this.players.values()) if (!p.npc) p.role = null; this.lobby(); }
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
        const old = m.tok && [...this.players.values()].find(x => x.tok === m.tok); // somebody we already know, back after the ship changed hands
        if (old) { p = old; p.conn = conn; p.away = false; p.seen = performance.now(); if (this.sim && p.role) this.sim.S.human[p.role] = true; conn.send({ t: 'you', id: p.id, tok: p.tok }); this.seatRanks(); this.lobby(); if (this.sim && m.idle) conn.send({ t: 'start', cfg: this.runCfg, late: true }); return; }
        if (this.players.size >= MAX) this.removeNpc([...this.players.values()].reverse().find(x => x.npc)?.id); // a real friend takes an NPC's place
        if (this.players.size >= MAX) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 500); return; }
        p = { id: this.nid++, ...cleanProfile(m.p), role: null, conn, tok: secret(), seen: performance.now() }; this.players.set(p.id, p);
        conn.send({ t: 'you', id: p.id, tok: p.tok }); this.lobby(); this.say(null, p.name + ' came aboard'); this.backup();
        if (!this.sim && this.vote) this.sendVote();
      } else if (p) { if (m.t === 'hb') p.seen = performance.now(); else this.recv(p, m); }
    });
    const gone = () => { if (!p || this.players.get(p.id) !== p || p.conn !== conn) return; this.swaps.delete(p.id); this.players.delete(p.id); if (this.vote) { delete this.vote.by[p.id]; this.checkVote(); } if (this.sim && p.role) this.sim.S.human[p.role] = false; if (this.cfg.shipOf === p.id) this.cfg.shipOf = this.id; this.say(null, p.name + ' left the ship.'); this.seatRanks(); this.lobby(); };
    this.goners ||= new Map(); this.goners.set(conn, gone); conn.on('close', gone); conn.on('error', gone);
    conn.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') gone(); });
  }
  recv(p, m) {
    if (m.t === 'act') { if (p.role) this.sim?.act(p.role, String(m.a), m.v); }
    else if (m.t === 'role') { const at = [...this.players.values()].find(x => x !== p && x.role === m.r); if (!ROLES.includes(m.r) || p.role === m.r || this.stage === 'wait' && !this.sim) return; if (!at || at.npc) this.sit(p, m.r, at); else if (!p.role) this.tell(p, { t: 'swapno', name: at.name, busy: true }); else if (this.swaps.get(p.id)?.from === at.id) this.trade(p, at); else { this.swaps.set(at.id, { from: p.id, until: performance.now() + 25000 }); this.tell(at, { t: 'swap', from: p.id, name: p.name, r: p.role }); } }
    else if (m.t === 'swapok') { const w = this.swaps.get(p.id), o = w && this.players.get(w.from); this.swaps.delete(p.id); if (!o || !o.role || !p.role || performance.now() > w.until) return; if (m.ok) this.trade(p, o); else this.tell(o, { t: 'swapno', name: p.name }); }
    else if (m.t === 'callvote') this.startVote();
    else if (m.t === 'vote') { const V = this.vote, i = Math.floor(Number(m.i)); if (V && i >= SAVE && i < V.offers.length) { V.by[p.id] = i; this.sendVote(); this.checkVote(); } }
    else if (m.t === 'prof') { if (!this.sim) { Object.assign(p, cleanProfile(m.p)); this.lobby(); } }
    else if (m.t === 'chat') { const now = Date.now(); if (now - (p.said || 0) < 400) return; p.said = now; const s = String(m.m ?? '').slice(0, 120).trim(); if (s) { this.say(p, s); if (this.humans() === 1) { const r = reply(s, [...this.players.values()]); if (r) setTimeout(() => { if (!this.closed && this.players.has(r.p.id)) this.say(r.p, r.m); }, 1100); } } }
  }
  tell(p, m) { if (p.conn?.open) p.conn.send(m); else if (p.id === this.id) this.on(m); }
  sit(p, r, at) { const was = p.role; if (at) at.role = was; const H = this.sim?.S.human; if (H) { if (was) H[was] = false; H[r] = true; } p.role = r; if (at && !was) { const free = ROLES.find(q => ![...this.players.values()].some(x => x.role === q)); if (free) at.role = free; else this.players.delete(at.id); } this.seated(p, !was); }
  trade(a, b) { this.swaps.delete(a.id); this.swaps.delete(b.id); [a.role, b.role] = [b.role, a.role]; this.seated(); }
  seated(p, first) { this.seatRanks(); this.lobby(); if (this.sim && first && p) this.tell(p, { t: 'start', cfg: this.runCfg, late: true }); }
  // ----- crew votes: everyone aboard gets one vote on how to spend the shared fund -----
  startVote() {
    if (!this.host || this.sim || this.vote) return; const owner = this.players.get(this.cfg.shipOf) || this.players.get(this.id), offers = makeOffers(owner.ship, { ...owner.owned }, this.fund);
    if (!offers.length) { this.say(null, 'The crew fund is too small for an upgrade. Finish a voyage to fill it.'); return; }
    const V = this.vote = { offers, by: {}, owner: owner.id, ends: performance.now() + VOTE_TIME * 1000 }; this.sendVote(); V.timer = setTimeout(() => this.endVote(V), VOTE_TIME * 1000);
    [...this.players.values()].filter(p => p.npc).forEach((p, i) => setTimeout(() => { if (this.vote === V && this.players.has(p.id)) { V.by[p.id] = npcPick(p.role || p.likes, offers); this.sendVote(); this.checkVote(); } }, 1200 + i * 900 + Math.random() * 500));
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
  removeNpc(id) { if (this.players.get(id)?.npc) { this.players.delete(id); this.seatRanks(); this.lobby(); } }
  // Whoever sits in a seat brings their own skill to it.
  seatRanks() { const s = this.sim; if (!s) return; const all = [...this.players.values()].filter(p => p.role); s.skill = Object.fromEntries(all.filter(p => p.npc).map(p => [p.role, p.likes === p.role ? .15 : .03])); s.S.rank = Object.fromEntries(all.map(p => [p.role, ranks(p.crew)[Object.keys(SKILLS).find(k => SKILLS[k].role === p.role)] || 0])); }
  // Computer crew tell only the person who needs to know, the way a friend would.
  whisper(role, m, to) { const p = [...this.players.values()].find(x => x.role === role), o = [...this.players.values()].find(x => x.role === to && !x.npc); if (o && !(p && !p.npc)) this.tell(o, { t: 'chat', from: p ? p.name : { comms: 'Comms', captain: 'Captain' }[role], role, m }); }
  chatter() { const now = performance.now(); for (const e of this.sim.ev) { if (e.k === 'told') { this.whisper('comms', e.m, e.to); continue; } if (e.k === 'found') this.whisper('comms', 'Something violet drifting past. Worth grabbing.', 'pilot');
      if (e.k === 'relay') { const th = this.sim.S.threat; if (th) { if (th.lane) this.whisper('captain', (th.a === 'charge' ? 'It is charging, ' : 'Fire, ') + LANES[th.lane].toLowerCase() + '!', 'pilot'); if (this.sim.L > 0) this.whisper('captain', (th.a === 'missile' ? 'Missile' : th.a === 'board' ? 'Boarding pod' : th.a === 'ion' ? 'Ion shot' : ELEMENTS[th.e].name) + ' coming.', 'shields'); if (th.a === 'missile' || th.a === 'board') this.whisper('captain', 'Shoot that thing down!', 'gunner'); } continue; } const r = reaction(e, [...this.players.values()]); if (r && (r.force || now - (this.talked || 0) > 6500)) { this.talked = now; this.say(r.p, r.m); } } }
  say(p, m) { this.all({ t: 'chat', from: p ? p.name : null, role: p?.role, m }); }
  setCfg(o) { if (!this.host || this.sim) return; Object.assign(this.cfg, o); if (!SECTOR[this.cfg.sector]) this.cfg.sector = 'cinder'; this.cfg.mods = this.cfg.mods.filter(m => MODS[m]); this.lobby(); }
  lobby() { this.all({ t: 'lobby', code: this.code || null, cfg: this.cfg, fund: this.fund, lesson: this.lesson, stage: this.stage, running: !!this.sim, hostId: this.id, heir: this.heir()?.id ?? null, players: [...this.players.values()].map(({ conn, said, seen, tok, ...x }) => x) }); }
  unseated() { return [...this.players.values()].filter(p => !p.role); }
  launch() {
    if (!this.host || this.sim || this.unseated().length || !this.regions?.length) return; if (this.vote) this.endVote(this.vote); const pl = [...this.players.values()], owner = this.players.get(this.cfg.shipOf) || pl[0], humans = {}; for (const x of pl) { delete x.seen; if (!x.npc) humans[x.role] = true; }
    // Nobody picks a dragon. The voyage starts in one known region, usually the newest, and what lives there finds the ship.
    const regions = this.regions, start = regions[Math.floor(Math.random() * regions.length)];
    this.runCfg = { sector: start, voyage: { regions }, threat: this.cfg.threat, mods: this.cfg.mods, lesson: this.lesson, ship: owner.ship, captain: owner.name };
    this.sim = new Sim({ ...this.runCfg, crews: pl.map(x => ({ relics: x.crew.relics, sets: x.sets, origin: x.crew.origin, skills: x.crew.skills })), humans });
    this.seatRanks(); this.lobby(); this.all({ t: 'start', cfg: { ...this.runCfg } }); this.clock();
  }
  // Each player's picture is made for their seat, so nobody receives another station's secrets.
  sendSnaps() { const f = this.sim.frames(); for (const p of this.players.values()) if (p.conn?.open && p.role) p.conn.send({ t: 'snap', d: f(p.role) }); const me = this.players.get(this.id); if (me?.role) this.on({ t: 'snap', d: f(me.role) }); }
  // A worker timer keeps the battle running when the host's tab is in the background.
  clock() {
    this.worker ||= new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' })));
    let last = performance.now(), acc = 0, n = 0;
    this.worker.onmessage = () => {
      const sim = this.sim; if (!sim) return; const now = performance.now(); acc = Math.min(.25, acc + (now - last) / 1000); last = now;
      if (this.paused && this.humans() === 1) { acc = 0; if (n++ % 6 === 0) this.sendSnaps(); return; } // paused, but the picture and prompts stay live
      while (acc >= 1 / 30) { sim.step(1 / 30); acc -= 1 / 30; }

      if (n++ % 2 === 0) { this.chatter(); this.sendSnaps(); }
      if (sim.S.endT > (sim.S.phase === 'win' ? 7 : 5)) { const rewards = sim.rewards(); this.sim = null; this.worker.onmessage = null; this.fund += rewards.scrap; this.all({ t: 'end', r: rewards, fund: this.fund }); this.lobby(); }
    };
  }
  // ----- taking over: the host left, and this browser was next in line -----
  lostHost() {
    if (this.closed || this.host || this.moving) return; this.moving = true; this.heard = 0; const old = this.peer, L = this.last; this.conn = null; try { old?.destroy(); } catch { /* already gone */ }
    if (this.notes && L?.heir === this.id) return this.takeOver(this.notes);
    if (!L || L.heir == null) { this.close(); this.on({ t: 'neterr', m: 'Lost the link to the host ship.', back: true }); return; }
    this.on({ t: 'link', on: false }); const me = L.players.find(p => p.id === this.id); this.dial((L.gen || this.gen) + 1, me, performance.now() + 30000);
  }
  takeOver(d) {
    this.host = true; this.moving = false; this.inherited = true; this.gen = d.gen + 1; Object.assign(this, { cfg: d.cfg, runCfg: d.runCfg, fund: d.fund, stage: d.stage, nid: d.nid, lesson: d.lesson, regions: d.regions });
    this.players = new Map(d.players.filter(p => p.id !== d.me).map(p => [p.id, p])); if (!this.players.has(this.id)) { this.close(); this.on({ t: 'neterr', m: 'Lost the link to the host ship.', back: true }); return; } if (this.cfg.shipOf === d.me) this.cfg.shipOf = this.id;
    if (d.sim) { this.sim = Sim.load(d.sim); const gone = d.players.find(p => p.id === d.me)?.role; if (gone) this.sim.S.human[gone] = false; } this.notes = null; const code = this.code;
    // Real crew get half a minute to find the ship again. Until then the auto-crew minds their seats.
    for (const p of this.players.values()) if (!p.npc && p.id !== this.id) { p.away = true; if (this.sim && p.role) this.sim.S.human[p.role] = false; setTimeout(() => { if (p.away && this.players.get(p.id) === p && !this.closed) { this.players.delete(p.id); this.seatRanks(); this.lobby(); } }, 30000); }
    const open = n => { const peer = this.peer = new window.Peer(peerId(code, this.gen)); peer.on('connection', c => this.accept(c)); peer.on('disconnected', () => { if (!this.closed) setTimeout(() => { try { if (!this.closed && !peer.destroyed) peer.reconnect(); } catch { /* live links keep working */ } }, 2000); }); peer.on('error', e => { if (!this.closed && e.type !== 'peer-unavailable' && n < 6 && !peer.open) { peer.destroy(); setTimeout(() => open(n + 1), 1500); } }); };
    if (code) open(0); this.seatRanks(); this.lobby(); this.on({ t: 'link', on: true, host: true }); if (this.sim) this.clock();
  }
  // Find the ship again under its new host.
  dial(gen, me, until) {
    if (this.closed) return; if (performance.now() > until) { this.close(); this.on({ t: 'neterr', m: 'Could not find the ship again.', back: true }); return; } const peer = this.peer = new window.Peer(); let done = false; const again = () => { if (done || this.closed) return; done = true; try { peer.destroy(); } catch { /* gone */ } setTimeout(() => this.dial(gen, me, until), 1200); }; const t = setTimeout(again, 7000);
    peer.on('error', again); peer.on('open', () => { const c = peer.connect(peerId(this.code, gen), { reliable: true, serialization: 'json' }); c.on('open', () => { if (done) return; done = true; clearTimeout(t); this.gen = gen; this.moving = false; this.wire(c); c.send({ t: 'hello', p: this.prof, tok: this.tok }); this.on({ t: 'link', on: true }); }); });
  }
  wire(c) {
    this.conn = c; this.heard = performance.now(); const lost = () => { if (this.conn === c) this.lostHost(); };
    c.on('data', m => { if (!m || typeof m !== 'object' || this.conn !== c) return; this.heard = performance.now(); if (m.t === 'hb') return; if (m.t === 'you') { this.id = m.id; this.tok = m.tok; } else if (m.t === 'notes') this.notes = m.d; else if (m.t === 'bye') lost(); else { if (m.t === 'lobby') this.last = m; this.on(m); } });
    c.on('close', lost); c.on('iceStateChanged', s => { if (s === 'failed') lost(); });
  }
  abort() { if (this.host && this.sim) { this.sim.S.hull = 0; this.sim.checkDead(); this.paused = false; if (this.sim.S.phase === 'intro') { this.sim = null; this.all({ t: 'abort' }); } } }
  all(m) { for (const p of this.players.values()) if (p.conn?.open) p.conn.send(m); this.on(m); }

  // ----- joining -----
  join(code, prof, gen = 0) {
    if (!window.Peer) { this.on({ t: 'neterr', m: 'The crew link library did not load. Check your connection and reload.' }); return; }
    const peer = this.peer = new window.Peer(); let ok = false; this.prof = prof; this.code = code; this.gen = gen; const next = why => { if (ok || this.closed) return; clearTimeout(timer); ok = true; peer.destroy(); if (gen + 1 < GENS) this.join(code, prof, gen + 1); else { this.close(); this.on({ t: 'neterr', m: why, back: true }); } }; // a ship that changed hands answers on a later channel
    const fail = m => { if (!this.closed) { this.close(); this.on({ t: 'neterr', m, back: true }); } };
    const timer = setTimeout(() => { if (!ok) next('No answer on that channel. Check the code, or try another network.'); }, gen ? 7000 : 12000);
    peer.on('open', () => {
      const c = peer.connect(peerId(code, gen), { reliable: true, serialization: 'json' });
      c.on('open', () => { if (ok || this.closed) return; ok = true; clearTimeout(timer); this.wire(c); c.on('data', m => { if (m?.t === 'full') fail('That ship already has a full crew of six.'); }); c.send({ t: 'hello', p: prof }); });
    });
    peer.on('error', e => { if (!ok) { if (e.type === 'peer-unavailable') next('No ship is using that code.'); else { clearTimeout(timer); fail('Could not connect (' + e.type + ').'); } } });
  }
  send(m) { if (this.host) { const p = this.players.get(this.id); if (p) this.recv(p, m); } else if (this.conn?.open) this.conn.send(m); }
  act(a, v) { this.send({ t: 'act', a, v }); }
  close(now) {
    if (this.closed) return; this.backup2(); this.closed = true; clearInterval(this.beat); this.worker?.terminate(); this.sim = null; clearTimeout(this.vote?.timer); this.vote = null; const p = this.peer, end = () => { try { p?.destroy(); } catch { /* already gone */ } }; if (now || !this.host) end(); else setTimeout(end, 400); }
  // A host who leaves on purpose passes the ship on first.
  backup2() { if (!this.host) return; this.vote = null; this.backup(); for (const p of this.players.values()) if (p.conn?.open) p.conn.send({ t: 'bye' }); }
}
