// Host-authoritative battle simulation. No rendering in here, so it can be run headless for balance tests.
// Space is ship-relative: the ship sits at z=0 and flies towards -z; things ahead drift towards +z.
import { SECTOR, ATTACKS, FIELD, inLane, ROLES, computeStats, MODS, PLACES, PART_NAME, TALES, ranks, SKILLS, ROOMS, ROOM_OF, FOES, FOE_ROOM, FOE_AT, GOODS, SYSTEMS } from './data.js';

const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const PARTS = ['head', 'chest', 'wingL', 'wingR', 'tail'];
export const ROLL_TIME = .62, COOL_TIME = 3.2, MAX_POW = 4, MAX_PARTS = 9, FIX_TIME = 1.4;
export const LOOT = ['scrap', 'torp', 'patch', 'cache', 'fuel'], HOSTILE = ['fb', 'ast', 'min', 'mis', 'pod', 'ion'], BRACE_TIME = 1.1, YIELD = TALES.findIndex(t => t.id === 'yield');
const ROOM_KEYS = Object.keys(ROOMS), COST = { hull: 40, fuel: 25, parts: 30, torps: 25 };
export const price = (S, k) => Math.round(COST[k] * (1 + .15 * (S.stop?.bought || 0)));

export function engEff(S) { return sysEff(S, 'eng'); }
export function sysEff(S, k) {
  const base = [.2, .6, 1, 1.4, 1.8][S.pow[k]] ?? 1.8, h = S.sys[k];
  return base * (h > 50 ? 1 : h > 0 ? .65 : .25) * (S.emp > 0 ? .4 : 1);
}
// Shared by the host (bot pilot) and the pilot's own client (local prediction).
export function stepShip(sh, inp, S, dt) {
  const eff = engEff(S), rk = S.rank?.pilot || 0, hh = S.sys.helm, max = (15 + 10 * eff) * S.st.speed * (1 + .03 * rk) * (hh > 50 ? 1 : hh > 0 ? .75 : .5), acc = max * 3.4;
  let ix = clamp(inp.x || 0, -1, 1), iy = clamp(inp.y || 0, -1, 1);
  const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
  if (sh.rollT > 0) { sh.rollT -= dt; ix = sh.rollDir * 1.9; }
  sh.vx += clamp(ix * max - sh.vx, -acc * dt * 1.6, acc * dt * 1.6);
  sh.vy += clamp(iy * max - sh.vy, -acc * dt, acc * dt);
  sh.x = clamp(sh.x + sh.vx * dt, -FIELD.x, FIELD.x); sh.y = clamp(sh.y + sh.vy * dt, -FIELD.y, FIELD.y);
  sh.rollE = Math.min(2, sh.rollE + dt * .18 * S.st.roll * eff * (1 + .06 * rk));
  if (inp.roll && sh.rollT <= 0 && sh.rollE >= 1) { sh.rollE -= 1; sh.rollT = ROLL_TIME; sh.rollDir = (inp.x || sh.vx) < 0 ? -1 : 1; return true; }
  return false;
}

// News that only reaches some seats. Anything not listed can be seen or heard by the whole ship.
const KNOWS = { ident: ['comms'], weak: ['comms'], decode: ['comms'], beat: ['comms'], empty: ['comms'], found: ['comms'], nest: ['comms'], note: ['comms'], roomdown: ['comms'], running: ['comms'], tale: ['comms', 'captain'], taleend: ['comms', 'captain'], wind: ['captain'], bought: ['captain'], charged: ['captain', 'engineer'], sysdown: ['engineer'], power: ['engineer'], vent: ['engineer'], fix: ['engineer'], pol: ['shields'], match: ['shields'], blocked: ['shields'], overheat: ['gunner'], pick: ['pilot'], dodge: ['pilot'], near: ['pilot'], told: [] };

export class Sim {
  // cfg: { ship, crews:[...], sector, threat, mods:[], humans:{role:bool}, lesson, voyage:{regions:[...]} }
  // With a voyage the crew explores first and a dragon finds them; without one the fight starts straight away.
  // lesson 0-3 introduces the game a piece at a time: gentler dragon, fewer attacks, fewer controls. 3 is everything.
  constructor(cfg) {
    this.cfg = cfg; this.ev = []; this.nid = 1; this.bot = {}; this.skill = {}; // skill: extra ability per station from NPC friends
    const L = this.L = clamp(cfg.lesson ?? 3, 0, 3);
    const st = computeStats(cfg.ship, cfg.crews), T = cfg.threat, mods = cfg.mods || [];
    this.mod = k => mods.includes(k);
    this.setSector(cfg.sector); const hp = this.bossHp();
    const pow = { eng: 2, shd: 2, wpn: 2, sen: 2, oxy: 1, med: 1 }; this.best = {}; for (const c of cfg.crews || []) { const r = ranks(c); for (const k in SKILLS) this.best[k] = Math.max(this.best[k] || 0, r[k]); }
    this.S = {
      t: 0, it: 0, ft: 0, phase: 'intro', sector: cfg.sector, met: 0, stop: null, nav: null, jump: 0, ident: 0, told: 0, read: null, tale: null, free: Math.max(0, st.pips - 10), parts: [7, 7, 6, 6][L], fuel: 4, foe: null, map: null, brace: 0, braceCd: 0,
      rooms: Object.fromEntries(ROOM_KEYS.map(k => [k, { fire: 0, breach: 0, air: 100, foe: 0, open: 0 }])), crew: Object.fromEntries(ROLES.map(r => [r, { hp: 100, down: 0 }])), rank: {}, lesson: L, st, human: { ...cfg.humans },
      ship: { x: 0, y: 0, vx: 0, vy: 0, rollT: 0, rollDir: 1, rollE: 2 },
      hull: st.hull, shield: st.shield * (this.mod('thin') ? .5 : 1), pol: 'ember', polCd: 0,
      pow, sys: Object.fromEntries(ROOM_KEYS.map(k => [k, 100])), emp: 0,
      gun: { heat: 0, over: 0 }, torps: Math.min(st.torpMax, 3),
      d: { x: 0, y: 6, z: -260, hp, max: hp, stage: 1, st: 'enter', t: 0, stun: 0, tx: 0, ty: 4, tz: -80, elem: this.sec.elems[0] },
      threat: null, weak: null, scanCd: 0, song: null, resolve: 30, wing: 0,
      sync: 0, lastRole: null, strike: null, struggle: null, relay: {}, ents: [], caches: 0, scrap: 0,
      stats: { dmg: 0, taken: 0, dodges: 0, kills: 0, strikes: 0, relays: 0, scans: 0, repairs: 0, ships: 0, blocks: 0, songs: 0, pickups: 0, bestSync: 0 },
    };
    this.next = [7, 5, 3.5, 3][L]; this.lastAtk = null; this.windDmg = 0; this.debrisT = 4; this.pickT = 9; this.boost = {};
    if (cfg.voyage) { this.S.phase = 'voyage'; this.S.map = this.chart(); this.arrive(0); } else this.S.met = 1;
  }
  get live() { const p = this.S.phase; return p === 'fight' || p === 'voyage'; }
  setSector(id) { this.sec = SECTOR[id]; if (this.S) this.S.sector = id; this.dmgMul = (1 + .2 * (this.cfg.threat - 1)) * [1.5, 1.55, 1.65, 1.75, 1.85, 1.95][this.secIndex()] * [.48, .66, .78, .8][this.L]; }
  bossHp() { return Math.round((1500 + this.sec.hp * .78) * 2.4 * (1 + .42 * (this.cfg.threat - 1)) * [.35, .55, .8, 1][this.L]); }

  // ----- the star chart: columns of stops from the way in to the way out. Each jump burns fuel; an empty tank still jumps, just very slowly -----
  chart() {
    const cols = [4, 5, 6, 7][this.L], n = [], pool = this.L ? ['ship', 'ship', 'ship', 'ship', 'rocks', 'wreck', 'nest', 'storm', 'haven', 'quiet', 'shop'] : ['ship', 'ship', 'rocks', 'wreck', 'haven'], rows = [];
    for (let c = 0; c < cols; c++) { const k = c === 0 || c === cols - 1 ? 1 : c === 1 ? 2 : 2 + (Math.random() < .6 ? 1 : 0), row = []; let bag = []; for (let i = 0; i < k; i++) { if (!bag.length) bag = [...new Set(pool)].filter(x => x !== 'ship'); const kind = c === 0 ? 'quiet' : c === cols - 1 ? 'lair' : i === 0 && c !== 2 ? 'ship' : Math.random() < .55 ? 'ship' : bag.splice(Math.floor(rnd(bag.length)), 1)[0]; row.push(n.length); n.push({ c, y: k < 2 ? .5 : i / (k - 1), kind, to: [], sector: this.sec.id }); } if (c && c < cols - 1) { const ks = row.map(i => n[i].kind).sort(() => Math.random() - .5); row.forEach((i, j) => n[i].kind = ks[j]); } rows.push(row); }
    n[pickOf(rows[2] || rows[1])].kind = 'shop';
    for (let c = 0; c < cols - 1; c++) for (const i of rows[c]) for (const j of rows[c + 1]) if (Math.abs(n[i].y - n[j].y) <= .5) n[i].to.push(j);
    if (this.L) for (let c = 1; c < cols - 1; c++) for (let q = 1; q < rows[c].length; q++) if (Math.random() < .5) { n[rows[c][q]].to.push(rows[c][q - 1]); n[rows[c][q - 1]].to.push(rows[c][q]); }
    n[0].been = 1; return { n, at: 0 };
  }
  opts() { const S = this.S; return S.nav ? S.nav.to.map(i => S.map.n[i]) : []; }
  arrive(i) {
    const S = this.S, L = this.L, o = S.map.n[i], old = o.been && i, kind = old ? 'quiet' : o.kind, n = S.stop ? S.stop.n + 1 : 0; S.map.at = i; o.been = 1; S.stop = { n, kind, t: 0, bought: 0 }; S.jump = 0; S.ents = []; S.scanCd = 1.5; S.weak = null; S.ident = 0; S.foe = null; this.hazT = 3; this.fullT = 0;
    S.nav = { to: o.to, pick: Math.floor((o.to.length - 1) / 2) }; S.read = S.tale = null; this.taleAt = n > 0 && !old && !['lair', 'ship'].includes(kind) && Math.random() < .75 ? rnd(3, 7) : Infinity;
    // Dragons are rare on the way and certain at the end. Everything else out here is people.
    this.dragonAt = kind === 'lair' ? rnd(7, 11) : L && !old && o.c > 2 && !['shop', 'haven'].includes(kind) && Math.random() < .08 ? rnd(14, 24) : Infinity;
    this.foeAt = kind === 'ship' ? rnd(4, 7) : L && !old && n > 0 && ['rocks', 'wreck', 'storm', 'quiet'].includes(kind) && Math.random() < .2 ? rnd(12, 22) : Infinity;
  }
  charge(dt, k = 1) { const S = this.S, was = S.jump; S.jump = Math.min(100, S.jump + dt * 4.2 * k * sysEff(S, 'eng') * (S.fuel > 0 ? 1 : .35)); if (was < 100 && S.jump >= 100) this.emit('charged', {}); if (S.tale && (S.tale.t -= dt) <= 0) { S.tale = null; this.emit('taleend', { m: 'The channel closed before anyone answered.' }); } }
  stepVoyage(dt) {
    const S = this.S, P = S.stop; P.t += dt; this.charge(dt); if (S.jump >= 100) this.fullT += dt;
    if (!S.tale && P.t > this.taleAt) { this.taleAt = Infinity; const l = TALES.map((_, i) => i).filter(i => i !== YIELD && !(this.told ||= []).includes(i)); if (l.length) { const i = pickOf(l); this.told.push(i); S.tale = { i, pick: 0, t: 30 }; this.dragonAt += 10; this.foeAt += 10; this.emit('tale', {}); } }
    if (P.t > this.dragonAt) return this.encounter();
    // Staying too long attracts attention.
    if (!S.tale && (P.t > this.foeAt || P.n > 0 && this.fullT > (['shop', 'haven'].includes(P.kind) ? 80 : 45))) return this.meet();
    if ((this.hazT -= dt) <= 0) {
      if (P.kind === 'rocks') { this.hazT = [.75, .6, .5, .42][this.L]; this.rock(.5); } else if (P.kind === 'wreck') { this.hazT = 3; this.spawnPickup(pickOf(['scrap', 'scrap', 'patch', 'torp', 'fuel']), rnd(-20, 20), rnd(-10, 10)); }
      else if (P.kind === 'nest' && P.t < 34) { this.hazT = 15; for (let i = 0; i < 3 + this.L; i++) this.whelp(rnd(-30, 30), rnd(-12, 16), -120, pickOf(this.sec.elems)); this.emit('nest', {}); }
      else if (P.kind === 'storm') { this.hazT = rnd(4, 6); this.breakSystem(rnd(18, 34)); S.shield = Math.max(0, S.shield - 12); this.emit('zap', {}); } else this.hazT = 5;
    }
    if (P.kind === 'haven') { S.hull = Math.min(S.st.hull, S.hull + S.st.hull * .014 * dt); }
  }
  jumpTo(i) { const S = this.S, to = S.nav?.to[i], o = S.map?.n[to]; if (!o || S.jump < 100 || !(S.phase === 'voyage' || S.phase === 'fight' && S.foe)) return; if (S.phase === 'fight') { this.leaveFight(); this.foe = null; } S.fuel = Math.max(0, S.fuel - 1); this.arrive(to); this.sync('captain', 6); this.emit('jump', { kind: o.kind }); }
  buy(k) {
    const S = this.S; if (S.phase !== 'voyage' || S.stop?.kind !== 'shop' || !Object.hasOwn(GOODS, k)) return; const c = price(S, k); if (S.scrap < c || k === 'hull' && S.hull >= S.st.hull || k === 'parts' && S.parts >= MAX_PARTS || k === 'torps' && S.torps >= S.st.torpMax) return;
    S.scrap -= c; S.stop.bought++; if (k === 'hull') S.hull = Math.min(S.st.hull, S.hull + S.st.hull * .2); else if (k === 'fuel') S.fuel++; else if (k === 'parts') S.parts = Math.min(MAX_PARTS, S.parts + 2); else S.torps = Math.min(S.st.torpMax, S.torps + 2); this.emit('bought', { g: k });
  }

  // ----- other ships. Every one hides its rooms in different places; losing a room costs it that job until it is patched -----
  meet(kind) {
    const S = this.S, d = S.d, k = kind || (this.L ? pickOf(Object.keys(FOES)) : 'reaver'), F = FOES[k], rooms = Object.keys(FOE_ROOM), lay = {}, col = S.map ? S.map.n[S.map.at].c : 2; for (const p of PARTS) lay[p] = rooms.splice(Math.floor(rnd(rooms.length)), 1)[0];
    const base = this.bossHp() * [.2, .24, .24, .22][this.L] * (.8 + .1 * col), hp = Math.round(base * F.hull), sh = Math.round(base * .3 * F.shield); S.phase = 'intro'; S.it = 0; S.ft = 0; S.tale = S.read = S.weak = null; S.ident = 0; S.told = 0; S.ents = S.ents.filter(e => LOOT.includes(e.k)); this.foeAt = Infinity; this.fullT = 0; this.asked = 0; this.next = [5, 4, 3, 3][this.L];
    S.foe = { k, lay, sys: { wpn: 100, shd: 100, eng: 100, helm: 100, cargo: 100 }, down: {}, seen: {}, sh, shMax: sh, run: 0, hitT: 9 }; Object.assign(d, { x: 60, y: 14, z: -230, hp, max: hp, stage: 1, st: 'enter', t: 0, stun: 0, elem: pickOf(this.sec.elems), tx: 0, ty: 4, tz: -74 }); this.emit('contact', {});
  }
  foeUp(r) { const F = this.S.foe; return !!F && !(F.down[r] > 0); }
  stepFoe(dt) {
    const S = this.S, F = S.foe, d = S.d; F.hitT += dt; for (const r in F.down) if ((F.down[r] -= dt) <= 0) { delete F.down[r]; F.sys[r] = 65; }
    if (this.foeUp('shd') && F.hitT > 2.5) F.sh = Math.min(F.shMax, F.sh + F.shMax * .055 * dt);
    if (this.L && d.hp < d.max * .3 && !this.asked && !S.tale) { this.asked = 1; if (Math.random() < .5) { S.tale = { i: YIELD, pick: 0, t: 20 }; this.toProwl(99); this.emit('tale', {}); } }
    if (this.asked && !S.tale && this.next > 20) this.next = 3;
    // A beaten ship runs for it unless somebody has put its engines out.
    if (this.L && d.hp < d.max * .45 && !S.tale && F.k !== 'toll' && this.foeUp('eng')) { const was = F.run; F.run += dt / 26; if (was < .2 && F.run >= .2) this.emit('running', {}); if (F.run >= 1) this.endFoe('fled'); }
  }
  hitFoe(n, src, part) {
    const S = this.S, F = S.foe, d = S.d; if (S.phase !== 'fight' || !F) return; n *= this.mult() * (this.foeUp('helm') ? 1 : 1.3); F.hitT = 0;
    if (src === 'gun' && F.sh > 0) { F.sh -= n; if (F.sh <= 0) { F.sh = 0; this.emit('shdown', {}); } S.stats.dmg += n; return; }
    d.hp -= n; S.stats.dmg += n; const r = F.lay[part]; if (d.st === 'wind') this.windDmg += n;
    if (r && this.foeUp(r)) { F.sys[r] -= n / d.max * (src === 'torp' ? 330 : 400); if (F.sys[r] <= 0) { F.sys[r] = 0; F.down[r] = 12; this.emit('roomdown', { r }); this.sync('gunner', 10); if (r === 'wpn' && d.st === 'wind') { this.emit('broke', { a: S.threat?.a }); this.stun(2.5); } } }
    if (d.hp <= 0) this.endFoe('dead');
  }
  leaveFight() { const S = this.S, d = S.d; S.phase = 'voyage'; S.foe = null; S.threat = S.song = S.struggle = S.strike = S.tale = S.read = S.weak = null; S.relay = {}; S.wing = 0; S.ident = 0; d.st = 'gone'; d.stun = 0; d.hp = d.max; this.timers = []; }
  endFoe(how) {
    const S = this.S, d = S.d, p = { x: d.x, y: d.y, z: d.z }, cargo = this.foeUp('cargo'), k = S.foe?.k; if (!S.foe) return; this.leaveFight(); S.ents = S.ents.filter(e => LOOT.includes(e.k) || e.k === 'ast'); this.foeAt = Infinity; this.fullT = 0; if (S.stop) S.stop.won = 1; this.emit('foeend', { how, foe: k, ...p }); if (how === 'fled') return;
    S.stats.ships++; S.scrap += Math.round(rnd(25, 40)); const drop = how === 'yield' ? [] : ['scrap', 'fuel', pickOf(['patch', 'torp']), ...(cargo ? ['patch', 'scrap', ...(Math.random() < .35 ? ['cache'] : [])] : [])]; drop.forEach(q => this.spawnPickup(q, p.x + rnd(-14, 14), p.y + rnd(-8, 8), p.z - rnd(0, 26)));
  }

  // ----- our own rooms: fire, holes, air and boarders, and the people inside -----
  damageRoom(k, n) { const s = this.S.sys, was = s[k]; s[k] = Math.max(0, was - n); if (was > 50 && s[k] <= 50 || was > 0 && s[k] <= 0) this.emit('sysdown', { s: k, off: s[k] <= 0 }); }
  hitRoom(why, big) {
    const S = this.S, L = this.L, k = pickOf(ROOM_KEYS), R = S.rooms[k], hot = { breath: .3, beam: .35, fb: .4, mis: .75, ast: .22, charge: .4, nova: .9 }[why] ?? .15, hole = { ast: .3, mis: .6, charge: .5 }[why] ?? .06; this.damageRoom(k, rnd(6, 13) * (big ? 1.5 : 1));
    if (Math.random() < hot * [.6, .8, 1, 1][L] && R.air > 20) { R.fire = Math.max(R.fire, 30); this.emit('fire', { r: k }); } if (L && Math.random() < hole && !R.breach) { R.breach = 1; this.emit('breach', { r: k }); }
    for (const r of ROLES) if (ROOM_OF[r] === k) this.hurtCrew(r, big ? 40 : 20);
  }
  hurtCrew(r, n) { const c = this.S.crew[r]; if (c.down) return; c.hp -= n; if (c.hp <= 0) { c.hp = 0; c.down = 1; this.emit('down', { r }); } }
  up(r) { return !this.S.crew[r].down; }
  stepRooms(dt) {
    const S = this.S, make = 6 * sysEff(S, 'oxy') - 2.4, med = sysEff(S, 'med');
    for (const k of ROOM_KEYS) {
      const R = S.rooms[k], who = ROLES.find(r => ROOM_OF[r] === k); R.air = clamp(R.air + (R.open ? -34 : R.breach ? -9 : make - (R.fire > 0 ? 3 : 0)) * dt, 0, 100);
      if (R.fire > 0) { R.fire = R.air < 12 ? Math.max(0, R.fire - 45 * dt) : Math.min(100, R.fire + 3.2 * dt); this.damageRoom(k, R.fire * .022 * dt); if (who) this.hurtCrew(who, R.fire * .07 * dt); if (R.fire > 65 && Math.random() < .045 * dt) { const q = pickOf(ROOMS[k].by); if (!S.rooms[q].fire && S.rooms[q].air > 20) { S.rooms[q].fire = 25; this.emit('fire', { r: q }); } } }
      if (R.air < 25 && who) this.hurtCrew(who, 5 * dt);
      if (R.foe > 0) {
        if (R.air < 15) R.foe -= 20 * dt; const c = who && this.up(who); if (c) { this.hurtCrew(who, 8 * dt); R.foe -= (this.human(who) ? 3 : 8) * dt; } else this.damageRoom(k, 7 * dt);
        if (R.foe <= 0) { R.foe = 0; this.emit('repelled', { r: k }); } else if (!c && S.sys[k] <= 0 && Math.random() < dt * .25) { const q = ROOMS[k].by.find(x => !S.rooms[x].foe); if (q) { S.rooms[q].foe = R.foe; R.foe = 0; this.emit('intruder', { r: q }); } }
      }
    }
    for (const r of ROLES) { const c = S.crew[r], R = S.rooms[ROOM_OF[r]], safe = !R.foe && !R.fire && R.air >= 25; if (c.down) { c.hp += (1.5 + 5.5 * med) * dt; if (c.hp >= 45) { c.down = 0; this.emit('back', { r }); } } else if (safe) c.hp = Math.min(100, c.hp + 1.8 * med * dt); }
  }
  // Fast rolls and a well-timed brace both beat anything that is about to land.
  evade() { const S = this.S; if (S.ship.rollT > 0) { if (!this.rollSaved) { this.rollSaved = true; S.stats.dodges++; this.sync('pilot'); this.emit('dodge', {}); } return true; } if (S.brace > 0) { if (!this.braced) { this.braced = 1; S.stats.blocks++; S.braceCd *= .55; this.sync('shields', 11); this.emit('blocked', {}); } return true; } return false; }
  // The Captain's answer to a message. A good character for the job helps, luck does the rest.
  answer(i) {
    const S = this.S, t = S.tale && TALES[S.tale.i], a = t?.a[i]; if (!a) return; S.tale = null; const [, sk, dc, good, bad] = a, ok = rnd(20) + 2 * (this.best[sk] || 0) >= dc, [m, f] = ok ? good : bad; this.emit('taleend', { m, ok });
    if (f.parts) S.parts = clamp(S.parts + f.parts, 0, MAX_PARTS); if (f.scrap) S.scrap = Math.max(0, S.scrap + f.scrap); if (f.torps) S.torps = Math.min(S.st.torpMax, S.torps + f.torps); if (f.jump) S.jump = Math.min(100, S.jump + f.jump); if (f.sync) S.sync = clamp(S.sync + f.sync, 0, 100);
    if (f.heal) for (const k in S.sys) S.sys[k] = Math.min(100, S.sys[k] + f.heal); if (f.sys) S.sys[f.sys] = Math.max(0, S.sys[f.sys] - f.dmg); if (f.cache) this.loot(); if (f.whelps) { for (let n = 0; n < f.whelps; n++) this.whelp(rnd(-30, 30), rnd(-12, 16), -120, pickOf(this.sec.elems)); }
    if (f.hull) { S.hull = clamp(S.hull + f.hull * S.st.hull, 0, S.st.hull); if (f.hull < 0) this.emit('hurt', { n: 20, hull: true, why: 'tale' }); this.checkDead(); } if (f.ambush && this.live && !S.foe) this.foeAt = S.stop.t + 6;
    if (f.end && S.foe) this.endFoe('yield'); if (f.rally && S.foe) { S.d.hp = Math.min(S.d.max, S.d.hp + S.d.max * .25); S.foe.sh = S.foe.shMax; S.foe.run = 0; this.next = .5; }
  }
  encounter() {
    const S = this.S, d = S.d, hp = this.bossHp(); this.lair = S.stop.kind === 'lair'; S.phase = 'intro'; S.it = 0; S.ft = 0; S.met = 1; S.foe = null; S.nav = null; S.tale = S.read = null; S.weak = null; S.ident = 0; S.told = 0; S.ents = []; this.roared = false; this.next = [7, 5, 3.5, 3][this.L];
    Object.assign(d, { x: 0, y: 6, z: -260, hp, max: hp, stage: 1, st: 'enter', t: 0, stun: 0, elem: this.sec.elems[0] }); this.emit('contact', {});
  }
  secIndex() { return ['cinder', 'umbral', 'rime', 'tempest', 'ossuary', 'solar'].indexOf(this.sec.id); }
  sk(r) { return this.skill[r] || 0; }
  emit(k, o) { this.ev.push({ k, ...o }); }
  human(r) { return !!this.S.human[r]; }

  step(dt) {
    const S = this.S; S.t += dt;
    if (S.phase === 'intro') { S.it += dt; this.stepIntro(dt); return; }
    if (!this.live) { S.endT = (S.endT || 0) + dt; if (S.phase === 'win') S.d.t += dt; return; }
    this.stepSystems(dt); this.stepRooms(dt); if (S.phase === 'voyage') { this.stepVoyage(dt); if (S.phase !== 'voyage') return; } else { S.ft += dt; if (S.foe) { this.charge(dt, .6); this.stepFoe(dt); } if (S.phase === 'fight') this.stepDragon(dt); } this.stepEnts(dt); this.stepCommand(dt); this.stepBots(dt);
  }
  stepIntro(dt) {
    const S = this.S, d = S.d;
    if (S.foe) { const k = Math.min(1, dt * 1.5); d.x += (d.tx - d.x) * k; d.y += (d.ty - d.y) * k; d.z += (d.tz - d.z) * k; if (S.it > 4) { S.phase = 'fight'; d.st = 'prowl'; d.t = 0; this.emit('begin', {}); } return; }
    if (S.it > 6.5) { d.z += (d.tz - d.z) * dt * 1.4; d.x = Math.sin(S.it * 1.7) * 12; }
    if (S.it > 6.5 && !this.roared) { this.roared = true; this.emit('roar', {}); }
    if (S.it > 9.5) { S.phase = 'fight'; d.st = 'prowl'; d.t = 0; this.emit('begin', {}); }
  }
  // ----- cooperation meter -----
  sync(role, base = 9) {
    const S = this.S, diff = role !== S.lastRole; if (this.L < 2) return;
    S.sync = Math.min(100, S.sync + (diff ? base : base * .35) * .7 * S.st.sync); S.lastRole = role;
    S.stats.bestSync = Math.max(S.stats.bestSync, this.tier());
    if (diff) this.emit('sync', { role });
  }
  tier() { return Math.floor(this.S.sync / 25); }
  mult() { return 1 + .12 * this.tier(); }

  stepSystems(dt) {
    const S = this.S, g = S.gun;
    S.emp = Math.max(0, S.emp - dt); S.polCd = Math.max(0, S.polCd - dt);
    S.sinceHit = (S.sinceHit || 0) + dt;
    S.shield = clamp(S.shield + S.st.regen * sysEff(S, 'shd') * (S.sinceHit > 3 ? 1.5 : .5) * dt, 0, S.st.shield);
    // guns
    const cool = Math.max(.35, sysEff(S, 'wpn')); // power to the guns is what cools them
    if (g.over > 0) { g.over -= dt * cool; g.heat = clamp(g.over / COOL_TIME * 100, 0, 100); if (g.over <= 0) { g.over = 0; g.heat = 0; } }
    else g.heat = Math.max(0, g.heat - dt * 16 * S.st.cool * cool);
    if (S.phase === 'fight' && (this.wear = (this.wear ?? 8) - dt) <= 0) { this.wear = rnd(12, 17) + (3 - this.L) * 3; this.breakSystem(rnd(14, 24)); } // hard flying wears the ship out
    for (const k in S.pow) if (S.pow[k] >= MAX_POW && S.sys[k] > 0) S.sys[k] = Math.max(0, S.sys[k] - dt * 1.5); // so does running a system flat out
    if (S.sync < 100 && !S.strike) S.sync = Math.max(0, S.sync - dt * .7); // a full meter stays ready
  }
  breakSystem(n) { this.damageRoom(pickOf(ROOM_KEYS), n * .42); }
  hurt(n, elem, why) {
    const S = this.S; if (!this.live || this.evade()) return; const hard = why === 'mis';
    n *= this.dmgMul * (S.foe ? .8 : 1) * (1 - S.st.res) * (1 + S.ft / 260); // it hits harder the longer the fight drags on
    const matched = this.L >= 1 && elem && elem === S.pol && S.shield > 0 && !hard;
    if (matched) { n *= .4; if (S.t - (this.lastMatch || -9) > 2) { this.lastMatch = S.t; this.sync('shields'); this.emit('match', {}); } }
    S.sinceHit = 0; S.stats.taken += n;
    // A direct hit gets partly through the shields. Missiles ignore them.
    const pierce = !matched && ['ast', 'charge', 'breath', 'beam'].includes(why), ab = Math.min(S.shield, n * (hard ? 0 : pierce ? .6 : 1)); S.shield -= ab; const left = n - ab; S.hull -= left;
    if (left > 1 && Math.random() < (['breath', 'beam'].includes(why) ? .3 : .75)) this.hitRoom(why, hard || why === 'charge' || why === 'nova');
    if (left > 4 && S.sync < 100) S.sync = Math.max(0, S.sync - 5);
    this.emit('hurt', { n: Math.round(n), hull: left > 0, matched: !!matched, elem, why }); this.checkDead();
  }
  checkDead() { const S = this.S; if (S.hull <= 0 && this.live) { S.hull = 0; S.phase = 'lose'; S.endT = 0; this.emit('lose', {}); } }

  hitDragon(n, src, part) {
    const S = this.S, d = S.d; if (S.phase !== 'fight') return; if (S.foe) return this.hitFoe(n, src, part);
    n *= this.mult() * (d.stun > 0 ? 1.25 : 1); d.hp -= n; S.stats.dmg += n; if (d.st === 'wind') this.windDmg += n;
    const f = d.hp / d.max, stage = f > .66 ? 1 : f > .33 ? 2 : 3;
    if (stage > d.stage) { d.stage = stage; this.spawnPickup('cache', rnd(-16, 16), rnd(-8, 8), -80); this.emit('stage', { n: stage }); }
    if (d.hp <= 0) { d.hp = 0; S.phase = 'win'; S.endT = 0; d.st = 'dead'; d.t = 0; S.threat = S.song = S.struggle = S.strike = null; S.ents = S.ents.filter(e => e.k === 'cache'); S.caches += S.ents.length; S.ents = []; this.emit('win', {}); }
  }
  // ----- dragon brain -----
  stepDragon(dt) {
    const S = this.S, d = S.d, sh = S.ship; d.t += dt;
    if (S.phase !== 'fight') return;
    if (d.stun > 0) { d.stun -= dt; if (d.stun <= 0 && d.st === 'stun') this.toProwl(1.5); }
    const ease = (tx, ty, tz, k) => { d.x += (tx - d.x) * Math.min(1, k * dt); d.y += (ty - d.y) * Math.min(1, k * dt); d.z += (tz - d.z) * Math.min(1, k * dt); };
    if (d.st === 'prowl') {
      if (!this.wand || this.wand < S.t) { const w = S.foe ? this.foeUp('eng') ? .8 : .25 : 1; this.wand = S.t + rnd(2, 4); d.tx = rnd(-30, 30) * w; d.ty = rnd(-9, 14) * w; d.tz = S.foe ? rnd(-78, -58) : rnd(-88, -62); }
      ease(d.tx, d.ty, d.tz, S.foe ? .6 : .9); if (S.foe && (S.tale || !this.foeUp('wpn'))) return; // no guns, no trouble
      this.spit = (this.spit ?? 2) - dt * (S.foe ? 1.4 : 1); if (this.spit <= 0) { this.spit = rnd(1, 2) / (1 + .15 * d.stage); this.fireball(pickOf(this.sec.elems)); }
      this.next -= dt * (this.mod('rage') ? 1.45 : 1); if (this.next <= 0) this.startAttack();
    } else if (d.st === 'wind') {
      const th = S.threat, A = ATTACKS[th.a]; if (S.foe) ease(d.tx * .5, d.ty * .5, -66, .8); else ease(th.lane === 'L' ? -14 : th.lane === 'R' ? 14 : 0, th.lane === 'U' ? 10 : th.lane === 'D' ? -6 : 3, th.a === 'charge' ? -110 : -72, 1.6);
      th.t -= dt;
      const need = d.max * (th.a === 'nova' ? .05 : th.a === 'charge' ? .035 : 9);
      if (th.a === 'nova' || th.a === 'charge') th.brk = clamp(this.windDmg / need, 0, 1);
      if (this.windDmg > need) { this.sync('gunner', 14); this.emit('broke', { a: th.a }); this.stun(4.5); return; }
      if (th.t <= 0) { d.st = 'act'; d.t = 0; th.live = true; th.t = A.act; this.actStart(th); this.emit('act', { a: th.a, lane: th.lane, e: th.e }); }
    } else if (d.st === 'act') { this.actStep(S.threat, dt, ease); }
    else if (d.st === 'stun') ease(d.x, d.y - 2, -58, .5);
    else if (d.st === 'loop') { // after a charge it climbs over the ship and flies back out in front, always in one smooth path
      const f = Math.min(1, d.t / 3), a = (1 - f) ** 3, b = 3 * f * (1 - f) ** 2, c = 3 * f * f * (1 - f), e = f ** 3, P = this.from; d.x = a * P.x + b * P.x * 1.4 + c * P.x * .6; d.y = a * P.y + b * 62 + c * 48 + e * 6; d.z = a * P.z + b * P.z + c * -70 + e * -84; if (f >= 1) { d.tx = d.x; d.ty = d.y; d.tz = d.z; d.st = 'prowl'; d.t = 0; }
    }
  }
  toProwl(gap) { const S = this.S; S.d.st = 'prowl'; S.d.t = 0; S.threat = null; S.song = null; S.struggle = null; S.relay = {}; this.next = gap ?? (S.foe ? rnd(2, 3.6) + (this.L ? 0 : 2) : rnd(3.6, 6) - S.d.stage * .5); }
  stun(t) { const S = this.S; this.toProwl(); S.d.st = 'stun'; S.d.stun = t; if (S.weak) S.weak.t += 3; if (S.read) S.read.t += 3; this.emit('stun', {}); }
  startAttack() {
    const S = this.S, d = S.d, F = S.foe && FOES[S.foe.k]; let pool = F ? F.atk.filter(a => a === 'volley' || this.L > ({ missile: 0, board: 1 }[a] ?? 2) ) : this.L < 3 ? ['breath', 'volley', 'breath', ...(this.L ? ['debris', 'charge'] : []), ...(this.L > 1 ? ['swarm'] : [])] : [...this.sec.attacks]; if (!F && this.L > 2 && d.stage >= 2) pool.push(...this.sec.late.filter(a => a !== 'nova')); if (!F && this.L > 2 && d.stage >= 3) pool.push('nova', 'breath');
    if (this.lastNova && S.t - this.lastNova < 35) pool = pool.filter(a => a !== 'nova');
    if (S.ents.filter(e => e.k === 'min').length > 3) pool = pool.filter(a => a !== 'swarm');
    if (pool.some(a => a !== this.lastAtk)) pool = pool.filter(a => a !== this.lastAtk); const a = pickOf(pool.length ? pool : ['volley']), A = ATTACKS[a]; this.lastAtk = a; if (a === 'nova') this.lastNova = S.t;
    const warn = Math.max(.6, 1 + S.st.warn * .5 - (this.mod('fog') ? 1 : 0)) - 1, wind = (A.wind + warn) * clamp(.72 + .28 * sysEff(S, 'sen'), .75, 1.25) * (1 - .05 * (d.stage - 1)) * (S.sys.cmd > 50 ? 1 : S.sys.cmd > 0 ? .85 : .7) + .12 * (S.rank.captain || 0);
    d.elem = pickOf(this.sec.elems); this.windDmg = 0; this.rollSaved = false; S.relay = {};
    S.threat = { a, e: d.elem, lane: a === 'breath' || a === 'beam' ? pickOf(['L', 'R', 'U', 'D', 'C']) : a === 'charge' ? pickOf(['L', 'C', 'R']) : null, t: wind + (this.L ? 0 : 1), max: wind + (this.L ? 0 : 1), live: false, seq: ++this.nid };
    d.st = 'wind'; d.t = 0;
    if (a === 'roar') { const n = clamp(4 + Math.floor(this.cfg.threat / 3) + (d.stage > 1 ? 1 : 0) - S.st.song, 3, 8); S.song = { seq: Array.from({ length: n }, () => Math.floor(rnd(4))), i: 0 }; }
    this.emit('wind', { a });
  }
  fireball(e, spread = 3, sp = 52) {
    const S = this.S, d = S.d, sh = S.ship, T = Math.abs(d.z) / sp, x = d.x, y = d.y;
    const tx = sh.x + sh.vx * T * .6 + rnd(-spread, spread), ty = sh.y + sh.vy * T * .6 + rnd(-spread, spread);
    S.ents.push({ i: this.nid++, k: 'fb', e, x, y, z: d.z + 4, vx: (tx - x) / T, vy: (ty - y) / T, vz: sp, r: 1.5, hp: 1 }); this.emit('spit', {});
  }
  shell(k, vz, r, hp, e) { const S = this.S, d = S.d, T = Math.abs(d.z) / vz; S.ents.push({ i: this.nid++, k, e, x: d.x, y: d.y, z: d.z + 5, vx: (S.ship.x - d.x) / T, vy: (S.ship.y - d.y) / T, vz, r, hp, mx: hp }); this.emit('launch', { a: k }); }
  actStart(th) {
    const S = this.S, d = S.d;
    if (th.a === 'missile') { this.shell('mis', 30, 1.5, 34 + 8 * this.cfg.threat, th.e); if (this.L > 1) this.shell('mis', 24, 1.5, 34 + 8 * this.cfg.threat, th.e); } if (th.a === 'board') this.shell('pod', 21, 2, 60 + 12 * this.cfg.threat, th.e); if (th.a === 'ion') this.shell('ion', 40, 2, 1e9, 'storm');
    if (th.a === 'swarm') { const n = 3 + d.stage + Math.floor(this.cfg.threat / 2) + (this.mod('brood') ? 3 : 0);
      for (let i = 0; i < Math.min(12, n); i++) this.whelp(d.x + rnd(-6, 6), d.y + rnd(-6, 6), d.z + 8, th.e); }
    if (th.a === 'roar') { S.song = null; S.emp = 5; this.breakSystem(38); this.breakSystem(38); S.shield *= .5; this.emit('emp', {}); }
    if (th.a === 'grapple') { S.struggle = { v: 30, by: {} }; }
    if (th.a === 'nova') this.hurt(52, th.e, 'nova');
    if (th.a === 'charge') { th.x = th.lane === 'L' ? -14 : th.lane === 'R' ? 14 : 0; th.y = S.ship.y; }
    this.sub = 0; this.hitOnce = false; this.wasHit = false;
  }
  actStep(th, dt, ease) {
    const S = this.S, d = S.d, sh = S.ship; th.t -= dt; this.sub -= dt;
    if (th.a === 'beam') { ease(d.x, d.y, -66, 1); if (this.sub <= 0) { this.sub = .2; if (ATTACKS.beam.act - th.t > .5 && inLane(th.lane, sh.x, sh.y)) { if (sh.rollT <= 0) this.wasHit = true; this.hurt(5, th.e, 'beam'); } } }
    else if (th.a === 'breath') { ease(d.x, d.y, -70, 1); if (this.sub <= 0) { this.sub = .2; if (th.max - 0 && ATTACKS.breath.act - th.t > .5 && inLane(th.lane, sh.x, sh.y)) { if (sh.rollT <= 0) this.wasHit = true; this.hurt(6.2, th.e, 'breath'); } } }
    else if (th.a === 'volley') { ease(sh.x * .4, 5, -76, 1); if (this.sub <= 0) { this.sub = .3 - .03 * d.stage; this.fireball(th.e, 5, 58); } }
    else if (th.a === 'debris') { ease(d.x, 10, -95, 1); if (this.sub <= 0) { this.sub = .26; this.rock(); } }
    else if (th.a === 'charge') {
      d.x += (th.x - d.x) * Math.min(1, dt * 6); d.y += (th.y - d.y) * Math.min(1, dt * 5); d.z += dt * 125;
      if (!this.hitOnce && d.z > -10 && d.z < 14 && Math.abs(sh.x - d.x) < 9.5) { this.hitOnce = true; this.wasHit = sh.rollT <= 0; this.hurt(42, th.e, 'charge'); }
    } else if (th.a === 'grapple') {
      const g = S.struggle; ease(sh.x, sh.y + 3, -13, 3); g.v -= dt * 9; if (this.sub <= 0) { this.sub = .5; this.hurt(1.6, th.e, 'grapple'); }
      for (const r of ROLES) if (!this.human(r)) this.heave(r, 2.4 * dt);
      if (g.v >= 100) { this.emit('broke', { a: 'grapple' }); S.sync = Math.min(100, S.sync + 15); this.stun(4); return; }
      g.v = Math.max(0, g.v); if (th.t <= 0) { this.hurt(20, th.e, 'grapple'); }
    }
    if (S.phase !== 'fight') return;
    if (th.t <= 0) {
      if (['breath', 'charge', 'beam'].includes(th.a) && !this.wasHit) { S.stats.dodges++; this.sync('pilot', 11); this.emit('dodge', {}); }
      this.toProwl(); if (th.a === 'charge') { d.st = 'loop'; this.from = { x: d.x, y: d.y, z: d.z }; }
    }
  }
  heave(r, n) { const g = this.S.struggle; if (g) { g.v += n; g.by[r] = this.S.t; } }
  whelp(x, y, z, e) { const hp = 34 + 8 * this.cfg.threat; this.S.ents.push({ i: this.nid++, k: 'min', e, x, y, z, vx: 0, vy: 0, vz: 0, r: 1.7, hp, mx: hp, tx: rnd(-22, 22), ty: rnd(-10, 12), tz: rnd(-52, -34), cd: rnd(2, 5), life: 26 }); }
  rock(aim = .55) { const S = this.S, near = Math.random() < aim, r = rnd(1.3, 3.2); S.ents.push({ i: this.nid++, k: 'ast', x: near ? S.ship.x + rnd(-2.5, 2.5) : rnd(-30, 30), y: near ? S.ship.y + rnd(-2.5, 2.5) : rnd(-17, 17), z: -130, vx: near ? rnd(-.5, .5) : rnd(-1.5, 1.5), vy: near ? rnd(-.5, .5) : rnd(-1.5, 1.5), vz: rnd(42, 62), r, hp: 18 * r }); }
  spawnPickup(k, x, y, z = -110) { this.S.ents.push({ i: this.nid++, k, x: clamp(x, -23, 23), y: clamp(y, -12, 12), z, vx: 0, vy: 0, vz: 21, r: k === 'cache' ? 2.6 : 2 }); }

  stepEnts(dt) {
    const S = this.S, sh = S.ship;
    // rocks never stop coming, so somebody always has to fly
    this.debrisT -= dt; if (this.debrisT <= 0) { this.debrisT = rnd(.8, 1.3) * [2.6, 2.1, 1.8, 1.5][this.L] * (this.mod('dense') ? .5 : 1); this.rock(); }
    this.pickT -= dt; if (this.pickT <= 0) { this.pickT = rnd(6.5, 10); this.spawnPickup(pickOf(this.L ? ['scrap', 'scrap', 'torp', 'patch'] : ['scrap', 'patch']), rnd(-20, 20), rnd(-10, 10)); }
    for (const e of S.ents) {
      if (e.k === 'min') {
        e.life -= dt; e.cd -= dt; if (e.life < 0) { e.tz = 30; }
        if (Math.random() < dt * .4 && e.life > 0) { e.tx = rnd(-22, 22); e.ty = rnd(-10, 12); }
        e.vx += ((e.tx - e.x) * .8 - e.vx) * dt * 2; e.vy += ((e.ty - e.y) * .8 - e.vy) * dt * 2; e.vz += ((e.tz - e.z) * .8 - e.vz) * dt * 2;
        if (e.cd <= 0 && e.z < -15) { e.cd = rnd(3.2, 5.5); const T = -e.z / 45; S.ents.push({ i: this.nid++, k: 'fb', e: e.e, sm: 1, x: e.x, y: e.y, z: e.z, vx: (sh.x + rnd(-2.5, 2.5) - e.x) / T, vy: (sh.y + rnd(-2.5, 2.5) - e.y) / T, vz: 45, r: .9, hp: 1 }); }
      }
      if ((e.k === 'mis' || e.k === 'pod') && e.z < -4) { const T = -e.z / e.vz, k = Math.min(1, dt * 3); e.vx += ((sh.x - e.x) / T - e.vx) * k; e.vy += ((sh.y - e.y) / T - e.vy) * k; } // these ones follow the ship
      const pick = LOOT.includes(e.k);
      if (pick) { const dx = sh.x - e.x, dy = sh.y - e.y, dist = Math.hypot(dx, dy); if (e.z > -34 && dist < 7 + S.st.salvage * 2) { e.x += dx * dt * 1.6; e.y += dy * dt * 1.6; } }
      const z0 = e.z; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
      if (z0 < 2.5 && e.z >= -2.5 && !e.done) {
        const dist = Math.hypot(e.x - sh.x, e.y - sh.y);
        if (pick) { if (dist < e.r + 2.6 + S.st.salvage) { e.done = e.dead = true; this.collect(e); } }
        else if (dist < e.r + 1.9) { e.done = true; if (sh.rollT <= 0) e.dead = true; this.rollSaved = false;
          if (e.k === 'pod') { if (!this.evade()) { const k = pickOf(ROOM_KEYS); S.rooms[k].foe = Math.min(100, S.rooms[k].foe + 80); this.emit('intruder', { r: k }); this.emit('hurt', { n: 12, hull: true, why: 'pod' }); } }
          else if (e.k === 'ion') { if (!this.evade()) { S.emp = 3.5; S.shield *= .55; this.breakSystem(24); this.emit('emp', {}); } }
          else if (e.k === 'mis') this.hurt(17, e.e, 'mis'); else this.hurt(e.k === 'ast' ? 9 + e.r * 4 : e.sm ? 5 : 11, e.e, e.k); if (e.dead) this.emit('boom', { x: e.x, y: e.y, z: e.z, r: e.r }); }
        else if (dist < e.r + 4.2 && e.z > 0) { e.done = true; S.stats.dodges++; this.near = (this.near || 0) + 1; if (this.near % 3 === 0) { this.sync('pilot', 7); this.emit('near', {}); } }
      }
      if (e.z > 24) e.dead = true;
    }
    S.ents = S.ents.filter(e => !e.dead);
  }
  collect(e) {
    const S = this.S; S.stats.pickups++; this.sync('pilot', 5);
    if (e.k === 'scrap') S.scrap += Math.round(rnd(20, 45)); else if (e.k === 'torp') S.torps = Math.min(S.st.torpMax, S.torps + 2);
    else if (e.k === 'patch') S.parts = Math.min(MAX_PARTS, S.parts + 1);
    else if (e.k === 'fuel') S.fuel++; else S.caches++;
    this.emit('pick', { what: e.k, x: e.x, y: e.y });
  }

  stepCommand(dt) {
    const S = this.S; if (!this.live) return;
    if (S.ident > 0) { S.ident -= dt; if (S.ident <= 0) { S.ident = 0; if (S.foe) return this.sweep(); S.read = { p: pickOf(PARTS), t: 14 + 3 * Math.min(1.8, sysEff(S, 'sen')) }; S.weak = this.badScan ? null : { ...S.read }; S.told = this.human('comms') ? 1 : 0; this.emit('weak', {}); } }
    if (S.read && (S.read.t -= dt) <= 0) S.read = null;
    S.scanCd = Math.max(0, S.scanCd - dt); if (this.L) S.resolve = Math.min(100, S.resolve + dt * 1.3 * S.st.resolve * (1 + .08 * (S.rank.captain || 0))); S.brace = Math.max(0, S.brace - dt); S.braceCd = Math.max(0, S.braceCd - dt * Math.max(.3, sysEff(S, 'shd')));
    if (S.weak) { S.weak.t -= dt; if (S.weak.t <= 0) S.weak = null; }
    if (S.wing > 0) { S.wing -= dt; this.hitDragon(S.d.max * (S.foe ? .025 : .0035) * dt, 'wing'); if (S.phase !== 'fight') return; if (Math.random() < dt * 1.6) { const m = S.ents.find(e => e.k === 'min' || e.k === 'fb'); if (m) this.damageEnt(m, 60); } }

    if (S.strike) { S.strike.t -= dt; for (const r of ROLES) if (!this.human(r) && S.strike.t < 2.6) S.strike.by[r] = 1; if (S.strike.t <= 0 || ROLES.every(r => S.strike.by[r])) this.fireStrike(); }
  }
  // One reading of a ship finds one room. A sloppy one names the wrong room, and nothing says so.
  sweep() {
    const S = this.S, F = S.foe, left = PARTS.filter(p => !F.seen[p]); if (!left.length) return; const want = left.find(p => F.lay[p] === 'wpn'), p = want && Math.random() < .4 ? want : pickOf(left);
    F.seen[p] = this.badScan ? pickOf(Object.keys(FOE_ROOM).filter(r => r !== F.lay[p])) : F.lay[p]; F.fresh = p; S.told = this.human('comms') ? 1 : 0; this.emit('weak', {});
  }
  fireStrike() {
    const S = this.S, n = Object.keys(S.strike.by).length; S.strike = null; S.sync = 0; S.stats.strikes++;
    this.emit('strike', { n }); if (S.foe) S.foe.sh = 0; this.hitDragon(S.foe ? S.d.max * .075 * n : S.d.max * .009 * n + 40 * n, 'strike'); if (S.phase === 'fight' && !['act', 'loop'].includes(S.d.st)) this.stun(4.5);
  }
  damageEnt(e, n) {
    if (e.dead) return; e.hp -= n; if (e.hp > 0) return; e.dead = true; this.emit('boom', { x: e.x, y: e.y, z: e.z, r: e.r, e: e.e });
    const S = this.S; if (e.k === 'min') { S.stats.kills++; this.sync('gunner', 8); if (Math.random() < .3) this.spawnPickup(pickOf(['scrap', 'torp']), e.x, e.y, e.z); }
    else if (e.k === 'ast' && e.r > 2.3 && Math.random() < .25) this.spawnPickup('scrap', e.x, e.y, e.z);
    else if (e.k === 'fb') { this.shotDown = (this.shotDown || 0) + 1; if (this.shotDown % 3 === 0) this.sync('gunner', 7); }
  }
  shoot(target, part, pt) {
    const S = this.S, g = S.gun, w = S.st.weapon; if (g.over > 0 || !this.live) return;
    const gap = 1 / w.rate; if (S.t - (this.lastShot ?? -9) < gap * .55) return; this.lastShot = S.t;
    g.heat += w.heat * (1 - .05 * (S.rank.gunner || 0)); if (g.heat >= 100) { g.over = COOL_TIME; S.sys.wpn = Math.max(0, S.sys.wpn - 14); this.emit('overheat', {}); } // running the guns until they jam damages them
    const base = w.dmg * S.st.dmg * (.6 + .4 * sysEff(S, 'wpn'));
    // Plinking at armour only makes the dragon angry.
    let weak = false, hit = null;
    if (target === 'd' && S.phase === 'fight' && S.foe) { const F = S.foe, r = F.lay[part]; weak = !!r && F.sh <= 0 && this.foeUp(r) && F.seen[part] === r; hit = Math.round(base * this.mult()); this.hitDragon(base, 'gun', part); }
    else if (target === 'd' && S.phase === 'fight') { weak = !!S.weak && part === S.weak.p; const n = base * (weak ? 2.6 + S.st.crit : .55); if (!weak && (this.anger = (this.anger || 0) + n) > S.d.max * .02) { this.anger = 0; this.next -= .6; } hit = Math.round(n * this.mult()); if (weak) { this.weakHits = (this.weakHits || 0) + n; if (this.weakHits > S.d.max * .02) { this.weakHits = 0; this.sync('gunner', 10); } } this.hitDragon(n, 'gun'); }
    else if (typeof target === 'number') { const e = S.ents.find(x => x.i === target); if (e && HOSTILE.includes(e.k)) {
      const n = base * (w.splash || w.chain ? 1.3 : 1); this.damageEnt(e, n); hit = Math.round(n);
      if (w.splash) for (const o of S.ents) if (o !== e && o.hp && Math.hypot(o.x - e.x, o.y - e.y, o.z - e.z) < w.splash) this.damageEnt(o, n * .6);
      if (w.chain) { let c = w.chain; for (const o of S.ents) if (c && o !== e && o.hp && Math.hypot(o.x - e.x, o.y - e.y, o.z - e.z) < 22) { this.damageEnt(o, n * .7); c--; } } } }
    this.emit('shot', { p: pt, hit, weak });
  }

  // ----- player actions. Values come from the network, so everything is checked. -----
  act(role, a, v) {
    const S = this.S, L = this.L; if (!this.live && !(S.phase === 'intro' && ['helm', 'roll', 'pol', 'power', 'fix'].includes(a))) return; // steering, power and repairs keep working while the dragon arrives
    if (a === 'strike') { if (L < 2 || S.phase !== 'fight') return; if (!S.strike && S.sync >= 100) { S.strike = { t: 3.5, by: {} }; this.emit('strikeReady', { role }); } if (S.strike) S.strike.by[role] = 1; return; }
    if (!this.up(role) && a !== 'strike') return; // in the medbay, not at the controls
    if (a === 'heave') { this.heave(role, .85); return; }
    if (a === 'punch') { const R = S.rooms[ROOM_OF[role]]; if (R.foe > 0 && S.t - (this.hitAt?.[role] ?? -9) > .1) { (this.hitAt ||= {})[role] = S.t; R.foe -= 6; if (R.foe <= 0) { R.foe = 0; this.emit('repelled', { r: ROOM_OF[role] }); } } return; }
    if (role === 'pilot') {
      if (a === 'helm' && v) { const sh = S.ship; for (const k of ['x', 'y', 'vx', 'vy', 'rollT', 'rollDir', 'rollE']) if (Number.isFinite(v[k])) sh[k] = v[k]; sh.x = clamp(sh.x, -FIELD.x, FIELD.x); sh.y = clamp(sh.y, -FIELD.y, FIELD.y); sh.rollT = clamp(sh.rollT, 0, ROLL_TIME); sh.rollE = clamp(sh.rollE, 0, 2); }
      if (a === 'roll') { this.rollSaved = false; this.emit('rolled', {}); }
    } else if (role === 'gunner') {
      if (a === 'fire' && v) this.shoot(v.g, String(v.p), Array.isArray(v.pt) ? v.pt.slice(0, 3).map(n => +n || 0) : [0, 0, -80]);
      if (a === 'torp' && L && S.phase === 'fight' && S.torps > 0 && S.t - (this.lastTorp ?? -9) > .8) { this.lastTorp = S.t; S.torps--; const part = PARTS.includes(v?.p) ? v.p : 'chest', weak = S.foe ? S.foe.seen[part] === S.foe.lay[part] : S.weak?.p === part; this.emit('torp', { part }); this.pend = this.pend || []; const n = 170 * S.st.torp * (.5 + .5 * sysEff(S, 'wpn')) * (S.foe ? .9 : weak ? 1.8 : .6) * Math.max(1, S.st.dmg ** .5); setTimeoutSim(this, .9, () => { this.emit('torphit', { part, weak, n: Math.round(n * this.mult()) }); this.hitDragon(n, 'torp', part); }); }
    } else if (role === 'shields') {
      if (a === 'brace' && S.braceCd <= 0 && S.sys.shd > 0) { S.brace = BRACE_TIME * (1 + .08 * (S.rank.shields || 0)); S.braceCd = 7; this.braced = 0; this.emit('brace', {}); }
      if (a === 'pol' && L > 0 && ['ember', 'void', 'storm'].includes(v) && S.polCd <= 0 && v !== S.pol) { S.pol = v; S.polCd = .25; this.emit('pol', { e: v }); }
    } else if (role === 'engineer') {
      if (a === 'vent' && L && Object.hasOwn(S.rooms, v?.s)) { const R = S.rooms[v.s]; R.open = R.open ? 0 : 1; this.emit('vent', { r: v.s, on: R.open }); }
      if (a === 'fix' && S.rooms[v?.s]?.fire > 0) { if (S.t - (this.lastFix ?? -9) > FIX_TIME * .7) { this.lastFix = S.t; const R = S.rooms[v.s]; R.fire = Math.max(0, R.fire - 60 * S.st.repair); this.sync('engineer', 6); this.emit('fix', { s: v.s, out: R.fire <= 0 }); } return; }
      if (a === 'fix' && S.rooms[v?.s]?.breach) { if (S.parts > 0 && S.t - (this.lastFix ?? -9) > FIX_TIME * .7) { this.lastFix = S.t; S.parts--; S.rooms[v.s].breach = 0; S.sys[v.s] = Math.min(100, S.sys[v.s] + 15); S.stats.repairs++; this.sync('engineer', 8); this.emit('fix', { s: v.s }); } return; }
      // Power is one shared pool. Bars taken out of one system wait in reserve until they go into another.
      if (a === 'power' && v && Object.hasOwn(S.pow, v.k) && (v.d === 1 && S.free > 0 && S.pow[v.k] < MAX_POW || v.d === -1 && S.pow[v.k] > 0)) { S.pow[v.k] += v.d; S.free -= v.d; this.emit('power', { s: v.k, d: v.d }); }
      if (a === 'fix' && v?.s === 'hull' && S.parts > 0 && S.hull < S.st.hull && S.t - (this.lastFix ?? -9) > FIX_TIME * .7) { this.lastFix = S.t; S.parts--; S.hull = Math.min(S.st.hull, S.hull + S.st.hull * .12 * S.st.repair * (1 + .06 * (S.rank.engineer || 0))); S.stats.repairs++; this.emit('fix', { s: 'hull' }); }
      if (a === 'fix' && v && Object.hasOwn(S.sys, v.s) && S.parts > 0 && S.sys[v.s] < 100 && S.t - (this.lastFix ?? -9) > FIX_TIME * .7) { this.lastFix = S.t; S.parts--; const was = S.sys[v.s]; S.sys[v.s] = Math.min(100, was + 45 * S.st.repair * (1 + .06 * (S.rank.engineer || 0))); S.stats.repairs++; this.sync('engineer', was < 55 ? 12 : 4); this.emit('fix', { s: v.s }); }
    } else if (role === 'comms') {
      if (a === 'scan' && S.scanCd <= 0 && !S.ident) this.scan(Number.isFinite(v?.q) ? v.q : 9);
      if (a === 'note' && S.song) { if (v === S.song.seq[S.song.i]) { S.song.i++; this.emit('note', { n: v, ok: true }); if (S.song.i >= S.song.seq.length) { S.stats.songs++; S.resolve = Math.min(100, S.resolve + 12); this.sync('comms', 16); this.emit('broke', { a: 'roar' }); this.stun(4.5); } } else { S.song.i = 0; this.emit('note', { n: v, ok: false }); } }
    } else if (role === 'captain') {
      if (a === 'course' && S.nav && S.nav.to[v] != null) S.nav.pick = v;
      if (a === 'jump' && S.nav) this.jumpTo(S.nav.pick);
      if (a === 'buy') this.buy(v);
      if (a === 'reply' && S.tale && (v === 0 || v === 1)) S.tale.pick = v;
      if (a === 'answer' && S.tale) this.answer(S.tale.pick);
      if (a === 'warn' && S.threat && !S.threat.live && !S.relay.lane) { S.relay = { lane: 1, elem: 1 }; S.stats.relays++; if (L) S.resolve = Math.min(100, S.resolve + 6 * S.st.resolve); this.sync('captain', 8); this.emit('relay', {}); }
      if (a === 'call' && L && S.phase === 'fight' && S.resolve >= 100) { S.resolve = 0; S.wing = 9; S.hull = Math.min(S.st.hull, S.hull + S.st.hull * .18); for (const k in S.sys) S.sys[k] = Math.min(100, S.sys[k] + 30); S.torps = Math.min(S.st.torpMax, S.torps + 1); this.sync('captain', 6); this.emit('call', {}); }
    }
  }

  // q: how far off the match was. Up to 1 is a true reading, up to 3 looks just as sure but is wrong, beyond that is static.
  scan(q) {
    const S = this.S; S.scanCd = 4; S.stats.scans++; const bad = this.badScan = q > 1; if (q > 3) { this.emit('empty', {}); return; } if (this.L) S.resolve = Math.min(100, S.resolve + 8 * S.st.resolve); this.sync('comms', 8);
    if (S.phase === 'fight') { S.ident = 1.4; this.emit('ident', {}); if (this.L && S.stats.scans % 4 === 0) this.loot(); return; }
    const o = this.opts().find(x => !x.seen && !x.been && x.kind !== 'lair'); if (Number.isFinite(this.dragonAt) && !S.stop.beat) { S.stop.beat = 1; this.emit('beat', {}); }
    if (o) { o.seen = 1; o.read = bad ? pickOf(Object.keys(PLACES).filter(k => k !== o.kind && k !== 'lair')) : o.kind; this.emit('decode', {}); } else if (!S.stop.loot) { S.stop.loot = 1; this.loot(); } else this.emit('empty', {});
  }
  loot() { this.spawnPickup('cache', rnd(-18, 18), rnd(-9, 9), -120); this.emit('found', {}); }
  // Auto-crew at Comms says what it found, but only to the person who needs it.
  tell() {
    const S = this.S, F = S.foe; let m = null; if (F) { if (F.fresh && !S.told) { S.told = 1; m = `Their ${FOE_ROOM[F.seen[F.fresh]].toLowerCase()}: ${FOE_AT[F.fresh].toLowerCase()}.`; } } else if (S.phase === 'fight') { if (S.read && !S.told) { S.told = 1; m = 'Weak spot, ' + PART_NAME[S.read.p].toLowerCase() + '.'; } } else { const l = this.opts().map((o, i) => [o, i]).filter(([o]) => o.seen && !o.told); if (l.length) { m = l.map(([o, i]) => { o.told = 1; return `Course ${i + 1} is a${/^[AEIOU]/.test(PLACES[o.read].name) ? 'n' : ''} ${PLACES[o.read].name.toLowerCase()}, I think.`; }).join(' '); } }
    if (m) this.emit('told', { m, to: S.phase === 'fight' ? 'gunner' : 'captain' });
  }

  // ----- stand-in crew for empty stations -----
  stepBots(dt) {
    const S = this.S, b = this.bot, sh = S.ship, T = this.timers || [], trip = S.phase === 'voyage'; if (!this.live) return;
    this.timers = []; for (const t of T) { t.t -= dt; if (t.t <= 0) t.f(); else this.timers.push(t); } if (!this.live) return;
    const th = S.threat;
    if (!this.up('pilot')) { stepShip(sh, {}, S, dt); } else if (!this.human('pilot')) {
      let ax = -sh.x * .02, ay = -sh.y * .02, roll = false;
      for (const e of S.ents) { if (e.z > 0 || e.z < -62 || e.vz <= 0) continue; const pk = LOOT.includes(e.k); if (!pk && (e.i * 7919 % 100) < 52 - this.sk('pilot') * 100) continue; /* auto-crew misses some threats */ const tt = -e.z / e.vz, dx = e.x + e.vx * tt - sh.x, dy = e.y + e.vy * tt - sh.y, dist = Math.hypot(dx, dy);
        if (pk) { if (dist < 24) { ax += clamp(dx * .12, -.6, .6); ay += clamp(dy * .12, -.6, .6); } }
        else if (dist < e.r + 4.5 && tt < 1.3) { const f = 1.5 / (tt + .3); ax -= Math.sign(dx || rnd(-1, 1)) * f; ay -= Math.sign(dy || rnd(-1, 1)) * f * .7; } }
      if (th?.lane) { if (b.seq !== th.seq) { b.seq = th.seq; b.sees = Math.random() < .12; }
        if (S.relay.lane || b.sees || th.live && ATTACKS[th.a].act - th.t > .9) { const L = th.lane; if (inLane(L, sh.x, sh.y) || L !== 'C' && Math.abs(L === 'L' || L === 'R' ? sh.x : sh.y) < 4) { if (th.a === 'charge') { const tx = L === 'L' ? 10 : L === 'R' ? -10 : sh.x < 0 ? -20 : 20; ax = Math.sign(tx - sh.x) * 2; } else if (L === 'L') ax = 2; else if (L === 'R') ax = -2; else if (L === 'U') ay = -2; else if (L === 'D') ay = 2; else ax = sh.x < 0 ? -2 : 2; } if (th.live && inLane(L, sh.x, sh.y) && sh.rollE >= 1) roll = true; } }
      if (stepShip(sh, { x: clamp(ax, -.85, .85), y: clamp(ay, -.85, .85), roll }, S, dt)) this.act('pilot', 'roll');
    }
    if (this.free('gunner')) {
      const w = S.st.weapon, g = S.gun; b.g = (b.g ?? 1) - dt;
      if (g.over <= 0 && b.g <= 0 && !b.rest) { b.g = 1 / w.rate; if (g.heat > 86) b.rest = true;
        const near = S.ents.filter(e => HOSTILE.includes(e.k) && e.k !== 'ion' && e.z < -6 && (['min', 'mis', 'pod'].includes(e.k) || e.z > -42 && Math.hypot(e.x - sh.x, e.y - sh.y) < 9)).sort((p, q) => q.z - p.z)[0];
        const hit = Math.random() < (near ? .38 : .62) + this.sk('gunner'), F = S.foe;
        if (near && Math.random() < .7) this.shoot(hit ? near.i : null, null, [near.x + (hit ? 0 : rnd(-3, 3)), near.y, near.z]);
        else if (F) { const know = PARTS.find(q => F.seen[q] === 'wpn' && this.foeUp('wpn')) || PARTS.find(q => F.seen[q] === 'eng' && F.run > 0 && this.foeUp('eng')) || PARTS.find(q => F.seen[q] === 'shd' && this.foeUp('shd')), p = know && Math.random() < .7 ? know : pickOf(PARTS); this.shoot(hit ? 'd' : null, p, [S.d.x + rnd(-6, 6), S.d.y + rnd(-3, 3), S.d.z]); }
        else if (!trip) { const p = S.read && S.told && Math.random() < .6 ? S.read.p : pickOf(['chest', 'wingL', 'head', 'tail']); this.shoot(hit ? 'd' : null, p, [S.d.x + rnd(-5, 5), S.d.y + rnd(-4, 4), S.d.z]); } }
      if (g.heat < 25) b.rest = false;
      if (!this.live) return;
      b.t = (b.t ?? 6) - dt; if (b.t <= 0) { b.t = rnd(7, 11); this.act('gunner', 'torp', { p: S.foe ? PARTS.find(q => S.foe.seen[q] === 'wpn') || 'chest' : S.read && S.told ? S.read.p : 'chest' }); if (!this.live) return; }
    }
    if (this.free('engineer')) {
      b.e = (b.e ?? 2) - dt; if (b.e <= 0) {
        b.e = 2.1; const burn = ROOM_KEYS.filter(k => S.rooms[k].fire > 0).sort((p, q) => S.rooms[q].fire - S.rooms[p].fire)[0], hole = ROOM_KEYS.find(k => S.rooms[k].breach); for (const k of ROOM_KEYS) { const R = S.rooms[k], want = R.foe > 0 && !ROLES.some(r => ROOM_OF[r] === k && this.up(r)); if (!!R.open !== want) this.act('engineer', 'vent', { s: k }); } if (burn) { this.act('engineer', 'fix', { s: burn }); } else if (hole && S.parts > 0) this.act('engineer', 'fix', { s: hole }); const worst = Object.keys(S.sys).sort((p, q) => S.sys[p] - S.sys[q])[0]; if (S.parts > 0 && S.sys[worst] < 50) this.act('engineer', 'fix', { s: worst }); else if (S.parts > 1 && S.hull < S.st.hull * .45) this.act('engineer', 'fix', { s: 'hull' });
        const want = trip ? 'eng' : S.gun.over > 0 ? 'wpn' : S.shield < S.st.shield * .4 ? 'shd' : 'wpn', move = (k, d) => this.act('engineer', 'power', { k, d });
        if (S.pow[want] < 3) { if (!S.free) { const from = Object.keys(S.pow).filter(k => k !== want && S.pow[k] > (k === 'oxy' && Math.min(...ROOM_KEYS.map(q => S.rooms[q].air)) > 60 ? 0 : 1)).sort((p, q) => S.pow[q] - S.pow[p])[0]; if (from) move(from, -1); } move(want, 1); } else if (S.free) { const k = Object.keys(S.pow).sort((p, q) => S.pow[p] - S.pow[q])[0]; if (S.pow[k] < 3) move(k, 1); }
      }
    }
    if (this.free('shields')) {
      if (th && b.pseq !== th.seq && th.max - th.t > 1.4) { b.pseq = th.seq; if (Math.random() < (this.human('captain') ? .2 : .55) + this.sk('shields')) this.act('shields', 'pol', th.e); }
      if (th && S.relay.elem && S.pol !== th.e && Math.random() < dt * 1.5) this.act('shields', 'pol', th.e);
      const soon = S.ents.find(e => ['mis', 'pod', 'ion', 'ast'].includes(e.k) && e.z < 0 && e.z > -e.vz * .55 && Math.hypot(e.x + e.vx * .4 - sh.x, e.y + e.vy * .4 - sh.y) < 4); if (soon && b.br !== soon.i) { b.br = soon.i; if (Math.random() < (soon.k === 'ast' ? .15 : .5) + this.sk('shields')) this.act('shields', 'brace'); }
    }
    if (this.free('comms')) {
      if (th?.a === 'roar' && b.rseq !== th.seq) { b.rseq = th.seq; b.sing = Math.random() < .62 + this.sk('comms'); }
      if (S.song && b.sing) { b.n = (b.n ?? .8) - dt; if (b.n <= 0) { b.n = .72; this.act('comms', 'note', S.song.seq[S.song.i]); } }
      b.s = (b.s ?? 7) - dt; if (b.s <= 0) { b.s = (trip ? rnd(6, 9) : S.foe ? rnd(9, 13) : rnd(19, 25)) / (S.st.scan * clamp(sysEff(S, 'sen'), .4, 1.6)); this.act('comms', 'scan', { q: Math.random() < .72 + this.sk('comms') ? .5 : 2 }); }
      if (S.tale && b.heard !== S.tale.i) { b.heard = S.tale.i; this.emit('told', { m: TALES[S.tale.i].heard, to: 'captain' }); }
      if (!trip && (S.read || S.foe?.fresh) && !S.told || trip && this.opts().some(o => o.seen && !o.told)) { b.tell = (b.tell ?? 1) - dt; if (b.tell <= 0) { b.tell = 1; this.act('comms', 'tell'); } }
    }
    if (this.free('captain')) {
      if (S.tale && S.tale.t < 18) { S.tale.pick = Math.random() < .5 ? 0 : 1; this.act('captain', 'answer'); if (!this.live) return; }
      if (trip && S.stop.kind === 'shop' && (b.b = (b.b ?? 2) - dt) <= 0) { b.b = 2; const k = S.fuel < 3 ? 'fuel' : S.hull < S.st.hull * .8 ? 'hull' : S.parts < 6 ? 'parts' : S.torps < 2 && this.L ? 'torps' : null; if (k) this.act('captain', 'buy', k); }
      if (trip && S.jump >= 100 || S.foe && S.jump >= 100 && S.hull < S.st.hull * .3) { b.j = (b.j ?? 4) - dt; if (b.j <= 0) { b.j = 4; const l = this.opts(), low = S.hull < S.st.hull * .6, h = low ? l.findIndex(o => o.read === 'haven' && !o.been || o.read === 'shop') : -1, on = l.map((o, i) => i).filter(i => l[i].c > S.map.n[S.map.at].c), safe = on.filter(i => !(low && l[i].read === 'ship')); S.nav.pick = h >= 0 ? h : pickOf(safe.length ? safe : on); this.act('captain', 'jump'); return; } }
      if (th && !th.live && b.cseq !== th.seq && th.max - th.t > 1.3) { b.cseq = th.seq; if (Math.random() < .8 + this.sk('captain')) this.act('captain', 'warn'); }
      if (S.resolve >= 100 && S.hull < S.st.hull * .85) this.act('captain', 'call');
    }
    if (!Object.values(S.human).some(Boolean) && S.sync >= 100) this.act('captain', 'strike');
  }

  free(r) { return !this.human(r) && this.up(r); }
  // Each station is only sent what it is allowed to know, so the crew has to talk.
  static view(S, ev, r) {
    if (!r) return { S, ev }; const o = { ...S }, C = r === 'comms', P = r === 'captain', th = S.threat;
    o.weak = C ? S.read : null; delete o.read; delete o.told; if (!P) o.relay = {}; if (!C) { o.song = null; o.ident = 0; if (o.stop) o.stop = { ...o.stop, beat: 0 }; }
    if (S.tale) o.tale = C ? { heard: TALES[S.tale.i].heard, t: S.tale.t } : P ? { a: TALES[S.tale.i].a.map(x => x[0]), pick: S.tale.pick, t: S.tale.t } : null; if (r !== 'pilot') o.ents = S.ents.filter(e => !LOOT.includes(e.k)); if (th && !P && !th.live) o.threat = null;
    const M = S.map, F = S.foe, mine = ROOM_OF[r], E = r === 'engineer';
    if (S.nav) o.nav = { pick: S.nav.pick, opts: S.nav.to.map(i => { const x = M.n[i]; return { i, been: x.been ? 1 : 0, hint: x.been ? 'Been there' : PLACES[x.kind].hint, kind: x.kind === 'lair' ? 'lair' : C && x.seen ? x.read : null }; }) };
    o.map = M && P ? { at: M.at, n: M.n.map(x => ({ c: x.c, y: x.y, to: x.to, been: x.been ? 1 : 0, end: x.kind === 'lair' ? 1 : 0, kind: x.been ? x.kind : null })) } : null;
    if (F) o.foe = { k: F.k, sh: F.sh / F.shMax, ...(C ? { seen: F.seen, down: Object.keys(F.down), run: F.run, hp: 1 } : {}) };
    // The Engineer watches the whole ship, the Captain watches the people, and everyone else sees their own four walls.
    if (!E) o.rooms = { [mine]: S.rooms[mine] }; if (!E && !P) o.crew = { [r]: S.crew[r] }; if (!P) delete o.scrap; if (!P && !E) { delete o.fuel; delete o.parts; } if (r !== 'shields') o.braceCd = 0;
    // Only Comms learns whether a shot found the weak spot.
    return { S: o, ev: ev.filter(e => ['fire', 'breach', 'intruder', 'repelled'].includes(e.k) ? E || e.r === mine : ['down', 'back'].includes(e.k) ? P || e.r === r : !KNOWS[e.k] || KNOWS[e.k].includes(r)).map(e => C ? e : e.k === 'shot' || e.k === 'torphit' ? { ...e, weak: undefined, hit: e.hit ? 1 : e.hit, n: undefined } : e.k === 'act' ? { k: 'act', a: e.a } : e) };
  }
  snapshot(role) { return this.frames()(role); }
  frames() {
    const S = this.S, r = n => Math.round(n * 100) / 100, o = { ...S };
    o.ents = S.ents.map(e => { const m = { i: e.i, k: e.k, x: r(e.x), y: r(e.y), z: r(e.z), vx: r(e.vx), vy: r(e.vy), vz: r(e.vz), r: r(e.r) }; if (e.e) m.e = e.e; if (e.sm) m.sm = 1; if (e.mx) m.h = r(e.hp / e.mx); return m; });
    o.rooms = Object.fromEntries(Object.entries(S.rooms).map(([k, R]) => [k, { fire: Math.round(R.fire), breach: R.breach, air: Math.round(R.air), foe: Math.ceil(R.foe), open: R.open }])); o.crew = Object.fromEntries(Object.entries(S.crew).map(([k, c]) => [k, { hp: Math.round(c.hp), down: c.down }]));
    o.d = { ...S.d, x: r(S.d.x), y: r(S.d.y), z: r(S.d.z), hp: Math.round(S.d.hp) };
    const ev = this.ev; this.ev = []; return role => JSON.stringify(Sim.view(o, ev, role));
  }
  // Everything another browser needs to carry on from this exact moment.
  dump() { const { ev, timers, mod, sec, cfg, ...o } = this; return JSON.stringify({ cfg, o }, (k, v) => v === Infinity ? '__inf' : v); }
  static load(s) { const { cfg, o } = JSON.parse(s, (k, v) => v === '__inf' ? Infinity : v), sim = new Sim(cfg); Object.assign(sim, o); sim.setSector(o.S.sector); return sim; }
  // Loot is earned by play only. Losing still pays, so a hard fight is never wasted time.
  rewards() {
    const S = this.S, win = S.phase === 'win', T = this.cfg.threat, f = S.met ? 1 - S.d.hp / S.d.max : 0, stops = S.stop?.n || 0, loot = 1 + (this.cfg.mods || []).reduce((a, m) => a + (MODS[m]?.loot || 0), 0);
    const h = S.hull / S.st.hull, par = 240 + 25 * T, pts = (win ? 40 : 0) + h * 20 + Math.min(20, S.stats.strikes * 7) + (win ? clamp((par * 1.6 - S.ft) / par, 0, 1) * 20 : 0);
    const grade = !win ? 'D' : pts > 84 ? 'S' : pts > 70 ? 'A' : pts > 56 ? 'B' : 'C';
    return { win, met: S.met, stops, grade, sector: this.sec.id, threat: T, scrap: Math.round((S.scrap + stops * 30 + S.stats.ships * 40 + (win ? 260 : 130 * f + 40) * (1 + .3 * (T - 1))) * loot), xp: Math.round((win ? 220 : 60 + 120 * f) * (1 + .2 * (T - 1))),
      caches: S.caches + (win ? 1 + (grade === 'S' ? 1 : 0) + (this.lair ? 1 : 0) : 0), luck: S.st.luck + .05 * (T - 1) + (loot - 1) * .5, hull: h, time: Math.round(S.t), left: 1 - f, stats: S.stats, humans: Object.values(S.human).filter(Boolean).length };
  }
}
function setTimeoutSim(sim, t, f) { (sim.timers = sim.timers || []).push({ t, f }); }
