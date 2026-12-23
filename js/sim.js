// Host-authoritative battle simulation. No rendering in here, so it can be run headless for balance tests.
// Space is ship-relative: the ship sits at z=0 and flies towards -z; things ahead drift towards +z.
import { SECTOR, ATTACKS, FIELD, inLane, ROLES, computeStats, MODS, PLACES, PART_NAME } from './data.js';

const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const PARTS = ['head', 'chest', 'wingL', 'wingR', 'tail'];
export const ROLL_TIME = .62, COOL_TIME = 3.2, MAX_POW = 4;
const LOOT = ['scrap', 'torp', 'patch', 'cache'];

export function engEff(S) { return sysEff(S, 'eng'); }
export function sysEff(S, k) {
  const base = [.2, .6, 1, 1.4, 1.8][S.pow[k]] ?? 1.8, h = S.sys[k];
  return base * (h > 50 ? 1 : h > 0 ? .65 : .25) * (S.emp > 0 ? .4 : 1);
}
// Shared by the host (bot pilot) and the pilot's own client (local prediction).
export function stepShip(sh, inp, S, dt) {
  const eff = engEff(S), max = (15 + 10 * eff) * S.st.speed, acc = max * 3.4;
  let ix = clamp(inp.x || 0, -1, 1), iy = clamp(inp.y || 0, -1, 1);
  const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
  if (sh.rollT > 0) { sh.rollT -= dt; ix = sh.rollDir * 1.9; }
  sh.vx += clamp(ix * max - sh.vx, -acc * dt * 1.6, acc * dt * 1.6);
  sh.vy += clamp(iy * max - sh.vy, -acc * dt, acc * dt);
  sh.x = clamp(sh.x + sh.vx * dt, -FIELD.x, FIELD.x); sh.y = clamp(sh.y + sh.vy * dt, -FIELD.y, FIELD.y);
  sh.rollE = Math.min(2, sh.rollE + dt * .18 * S.st.roll * eff);
  if (inp.roll && sh.rollT <= 0 && sh.rollE >= 1) { sh.rollE -= 1; sh.rollT = ROLL_TIME; sh.rollDir = (inp.x || sh.vx) < 0 ? -1 : 1; return true; }
  return false;
}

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
    const pow = { eng: 2, shd: 2, wpn: 2, sen: 2 }; let extra = st.pips - 8; for (const k of ['wpn', 'shd', 'eng', 'sen', 'wpn', 'shd']) if (extra-- > 0) pow[k]++;
    this.S = {
      t: 0, it: 0, ft: 0, phase: 'intro', sector: cfg.sector, met: 0, stop: null, nav: null, jump: 0, ask: null, ident: 0, told: 0, lesson: L, st, human: { ...cfg.humans },
      ship: { x: 0, y: 0, vx: 0, vy: 0, rollT: 0, rollDir: 1, rollE: 2 },
      hull: st.hull, shield: st.shield * (this.mod('thin') ? .5 : 1), pol: 'ember', polCd: 0,
      pow, sys: { eng: 100, shd: 100, wpn: 100, sen: 100 }, emp: 0,
      gun: { heat: 0, over: 0 }, torps: Math.min(st.torpMax, 3),
      d: { x: 0, y: 6, z: -260, hp, max: hp, stage: 1, st: 'enter', t: 0, stun: 0, tx: 0, ty: 4, tz: -80, elem: this.sec.elems[0] },
      threat: null, weak: null, scanCd: 0, song: null, resolve: 30, wing: 0,
      sync: 0, lastRole: null, strike: null, struggle: null, relay: {}, ents: [], caches: 0, scrap: 0,
      stats: { dmg: 0, taken: 0, dodges: 0, kills: 0, strikes: 0, relays: 0, scans: 0, repairs: 0, songs: 0, pickups: 0, bestSync: 0 },
    };
    this.next = [7, 5, 3.5, 3][L]; this.lastAtk = null; this.windDmg = 0; this.debrisT = 4; this.pickT = 9; this.boost = {};
    if (cfg.voyage) { this.S.phase = 'voyage'; this.arrive('quiet', 0); } else this.S.met = 1;
  }
  get live() { const p = this.S.phase; return p === 'fight' || p === 'voyage'; }
  setSector(id) { this.sec = SECTOR[id]; if (this.S) this.S.sector = id; this.dmgMul = (1 + .2 * (this.cfg.threat - 1)) * [1.5, 1.55, 1.65, 1.75, 1.85, 1.95][this.secIndex()] * [.6, .75, .9, 1][this.L]; }
  bossHp() { return Math.round((1500 + this.sec.hp * .78) * 3.7 * (1 + .42 * (this.cfg.threat - 1)) * [.35, .5, .75, 1][this.L]); }

  // ----- exploring: a string of stops. The jump drive charges, the Captain picks a course, and sooner or later a dragon turns up -----
  arrive(kind, n) {
    const S = this.S, V = this.cfg.voyage, L = this.L; S.stop = { n, kind, t: 0 }; S.jump = 0; S.ents = []; S.scanCd = 1.5; S.weak = null; S.ident = 0; this.hazT = 3; this.fullT = 0;
    const kinds = Object.keys(PLACES).filter(k => k !== kind && k !== 'quiet' && (k !== 'lair' || n > 0 && L > 0)), opts = [];
    while (opts.length < (L < 2 ? 2 : 3)) { const k = kinds.splice(Math.floor(rnd(kinds.length)), 1)[0]; opts.push({ kind: k, sector: Math.random() < .45 ? pickOf(V.regions) : this.sec.id }); }
    S.nav = { opts, pick: 0 };
    const risk = kind === 'lair' ? 1 : kind === 'haven' && n < 4 ? 0 : (L ? [0, .3, .55, .85, 1] : [0, .7, 1])[Math.min(n, L ? 4 : 2)]; this.dragonAt = Math.random() < risk ? kind === 'lair' ? rnd(7, 11) : rnd(12, 26) : Infinity;
  }
  stepVoyage(dt) {
    const S = this.S, P = S.stop; P.t += dt; const was = S.jump; S.jump = Math.min(100, S.jump + dt * 3.6 * sysEff(S, 'eng')); if (was < 100 && S.jump >= 100) this.emit('charged', {}); if (S.jump >= 100) this.fullT += dt;
    if (P.t > this.dragonAt || P.n > 0 && this.fullT > 45) return this.encounter(); // staying too long attracts attention
    if ((this.hazT -= dt) <= 0) {
      if (P.kind === 'rocks') { this.hazT = [.75, .6, .5, .42][this.L]; this.rock(.5); } else if (P.kind === 'wreck') { this.hazT = 3; this.spawnPickup(pickOf(['scrap', 'scrap', 'patch', 'torp']), rnd(-20, 20), rnd(-10, 10)); }
      else if (P.kind === 'nest') { this.hazT = 15; for (let i = 0; i < 3 + this.L; i++) this.whelp(rnd(-30, 30), rnd(-12, 16), -120, pickOf(this.sec.elems)); this.emit('nest', {}); }
      else if (P.kind === 'storm') { this.hazT = rnd(4, 6); this.breakSystem(rnd(18, 34)); S.shield = Math.max(0, S.shield - 12); this.emit('zap', {}); } else this.hazT = 5;
    }
    if (P.kind === 'haven') { S.hull = Math.min(S.st.hull, S.hull + S.st.hull * .014 * dt); }
  }
  jumpTo(i) { const S = this.S, o = S.nav?.opts[i]; if (S.phase !== 'voyage' || S.jump < 100 || !o) return; const n = S.stop.n + 1; if (o.sector !== S.sector) this.setSector(o.sector); this.arrive(o.kind, n); this.sync('captain', 6); this.emit('jump', { kind: o.kind }); }
  encounter() {
    const S = this.S, d = S.d, hp = this.bossHp(); this.lair = S.stop.kind === 'lair'; S.phase = 'intro'; S.it = 0; S.met = 1; S.nav = null; S.weak = null; S.ident = 0; S.ents = []; this.roared = false;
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
    this.stepSystems(dt); if (S.phase === 'voyage') { this.stepVoyage(dt); if (S.phase !== 'voyage') return; } else { S.ft += dt; this.stepDragon(dt); } this.stepEnts(dt); this.stepCommand(dt); this.stepBots(dt);
  }
  stepIntro(dt) {
    const S = this.S, d = S.d;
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
    if (S.phase === 'fight' && (this.wear = (this.wear ?? 8) - dt) <= 0) { this.wear = rnd(6, 9) + (3 - this.L) * 2; this.breakSystem(rnd(12, 22)); } // hard flying wears the ship out
    if (S.sync < 100 && !S.strike) S.sync = Math.max(0, S.sync - dt * .7); // a full meter stays ready
  }
  breakSystem(n) {
    const k = pickOf(Object.keys(this.S.sys)), was = this.S.sys[k]; this.S.sys[k] = Math.max(0, was - n);
    if (was > 50 && this.S.sys[k] <= 50 || was > 0 && this.S.sys[k] <= 0) this.emit('sysdown', { s: k, off: this.S.sys[k] <= 0 });
  }
  hurt(n, elem, why) {
    const S = this.S; if (!this.live) return;
    if (S.ship.rollT > 0) { if (!this.rollSaved) { this.rollSaved = true; S.stats.dodges++; this.sync('pilot'); this.emit('dodge', {}); } return; }
    n *= this.dmgMul * (1 - S.st.res) * (1 + S.ft / 260); // it hits harder the longer the fight drags on
    const matched = this.L >= 2 && elem && elem === S.pol && S.shield > 0;
    if (matched) { n *= .4; if (S.t - (this.lastMatch || -9) > 2) { this.lastMatch = S.t; this.sync('engineer'); this.emit('match', {}); } }
    S.sinceHit = 0; S.stats.taken += n;
    const pierce = !matched && ['ast', 'charge', 'breath'].includes(why), ab = Math.min(S.shield, n * (pierce ? .6 : 1)); S.shield -= ab; const left = n - ab; S.hull -= left; // a direct hit gets partly through the shields
    if (left > 1 && Math.random() < (why === 'breath' ? .3 : .75)) this.breakSystem(rnd(14, 32));
    if (left > 4 && S.sync < 100) S.sync = Math.max(0, S.sync - 5);
    this.emit('hurt', { n: Math.round(n), hull: left > 0, matched: !!matched, elem, why }); this.checkDead();
  }
  checkDead() { const S = this.S; if (S.hull <= 0 && this.live) { S.hull = 0; S.phase = 'lose'; S.endT = 0; this.emit('lose', {}); } }

  hitDragon(n, src) {
    const S = this.S, d = S.d; if (S.phase !== 'fight') return;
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
      if (!this.wand || this.wand < S.t) { this.wand = S.t + rnd(2, 4); d.tx = rnd(-30, 30); d.ty = rnd(-9, 14); d.tz = rnd(-88, -62); }
      ease(d.tx, d.ty, d.tz, .9);
      this.spit = (this.spit ?? 2) - dt; if (this.spit <= 0) { this.spit = rnd(1, 2) / (1 + .15 * d.stage); this.fireball(pickOf(this.sec.elems)); }
      this.next -= dt * (this.mod('rage') ? 1.45 : 1); if (this.next <= 0) this.startAttack();
    } else if (d.st === 'wind') {
      const th = S.threat, A = ATTACKS[th.a]; ease(th.lane === 'L' ? -14 : th.lane === 'R' ? 14 : 0, th.lane === 'U' ? 10 : th.lane === 'D' ? -6 : 3, th.a === 'charge' ? -110 : -72, 1.6);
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
  toProwl(gap) { const S = this.S; S.d.st = 'prowl'; S.d.t = 0; S.threat = null; S.song = null; S.struggle = null; S.relay = {}; this.next = gap ?? rnd(3.6, 6) - S.d.stage * .5; }
  stun(t) { const S = this.S; this.toProwl(); S.d.st = 'stun'; S.d.stun = t; if (S.weak) S.weak.t += 3; this.emit('stun', {}); }
  startAttack() {
    const S = this.S, d = S.d; let pool = this.L < 3 ? ['breath', 'volley', 'breath', ...(this.L ? ['debris', 'charge'] : []), ...(this.L > 1 ? ['swarm'] : [])] : [...this.sec.attacks]; if (this.L > 2 && d.stage >= 2) pool.push(...this.sec.late.filter(a => a !== 'nova')); if (this.L > 2 && d.stage >= 3) pool.push('nova', 'breath');
    if (this.lastNova && S.t - this.lastNova < 35) pool = pool.filter(a => a !== 'nova');
    if (S.ents.filter(e => e.k === 'min').length > 3) pool = pool.filter(a => a !== 'swarm');
    if (pool.some(a => a !== this.lastAtk)) pool = pool.filter(a => a !== this.lastAtk); const a = pickOf(pool.length ? pool : ['volley']), A = ATTACKS[a]; this.lastAtk = a; if (a === 'nova') this.lastNova = S.t;
    const warn = Math.max(.6, 1 + S.st.warn * .5 - (this.mod('fog') ? 1 : 0)) - 1, wind = (A.wind + warn) * clamp(.72 + .28 * sysEff(S, 'sen'), .75, 1.25) * (1 - .05 * (d.stage - 1));
    d.elem = pickOf(this.sec.elems); this.windDmg = 0; this.rollSaved = false; S.relay = {};
    S.threat = { a, e: d.elem, lane: a === 'breath' ? pickOf(['L', 'R', 'U', 'D', 'C']) : a === 'charge' ? pickOf(['L', 'C', 'R']) : null, t: wind + (this.L ? 0 : 1), max: wind + (this.L ? 0 : 1), live: false, seq: ++this.nid };
    d.st = 'wind'; d.t = 0;
    if (a === 'roar') { const n = clamp(4 + Math.floor(this.cfg.threat / 3) + (d.stage > 1 ? 1 : 0) - S.st.song, 3, 8); S.song = { seq: Array.from({ length: n }, () => Math.floor(rnd(4))), i: 0 }; }
    this.emit('wind', { a });
  }
  fireball(e, spread = 3, sp = 52) {
    const S = this.S, d = S.d, sh = S.ship, T = Math.abs(d.z) / sp, x = d.x, y = d.y;
    const tx = sh.x + sh.vx * T * .6 + rnd(-spread, spread), ty = sh.y + sh.vy * T * .6 + rnd(-spread, spread);
    S.ents.push({ i: this.nid++, k: 'fb', e, x, y, z: d.z + 4, vx: (tx - x) / T, vy: (ty - y) / T, vz: sp, r: 1.5, hp: 1 }); this.emit('spit', {});
  }
  actStart(th) {
    const S = this.S, d = S.d;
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
    if (th.a === 'breath') { ease(d.x, d.y, -70, 1); if (this.sub <= 0) { this.sub = .2; if (th.max - 0 && ATTACKS.breath.act - th.t > .5 && inLane(th.lane, sh.x, sh.y)) { if (sh.rollT <= 0) this.wasHit = true; this.hurt(6.2, th.e, 'breath'); } } }
    else if (th.a === 'volley') { ease(sh.x * .4, 5, -76, 1); if (this.sub <= 0) { this.sub = .3 - .03 * d.stage; this.fireball(th.e, 5, 58); } }
    else if (th.a === 'debris') { ease(d.x, 10, -95, 1); if (this.sub <= 0) { this.sub = .26; this.rock(); } }
    else if (th.a === 'charge') {
      d.x += (th.x - d.x) * Math.min(1, dt * 6); d.y += (th.y - d.y) * Math.min(1, dt * 5); d.z += dt * 125;
      if (!this.hitOnce && d.z > -10 && d.z < 14 && Math.abs(sh.x - d.x) < 9.5) { this.hitOnce = true; this.wasHit = sh.rollT <= 0; this.hurt(42, th.e, 'charge'); }
    } else if (th.a === 'grapple') {
      const g = S.struggle; ease(sh.x, sh.y + 3, -13, 3); g.v -= dt * 9; if (this.sub <= 0) { this.sub = .5; this.hurt(1.6, th.e, 'grapple'); }
      for (const r of ROLES) if (!this.human(r)) this.heave(r, 2.9 * dt);
      if (g.v >= 100) { this.emit('broke', { a: 'grapple' }); S.sync = Math.min(100, S.sync + 15); this.stun(4); return; }
      g.v = Math.max(0, g.v); if (th.t <= 0) { this.hurt(20, th.e, 'grapple'); }
    }
    if (S.phase !== 'fight') return;
    if (th.t <= 0) {
      if ((th.a === 'breath' || th.a === 'charge') && !this.wasHit) { S.stats.dodges++; this.sync('pilot', 11); this.emit('dodge', {}); }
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
      const pick = LOOT.includes(e.k);
      if (pick) { const dx = sh.x - e.x, dy = sh.y - e.y, dist = Math.hypot(dx, dy); if (e.z > -34 && dist < 7 + S.st.salvage * 2) { e.x += dx * dt * 1.6; e.y += dy * dt * 1.6; } }
      const z0 = e.z; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
      if (z0 < 2.5 && e.z >= -2.5 && !e.done) {
        const dist = Math.hypot(e.x - sh.x, e.y - sh.y);
        if (pick) { if (dist < e.r + 2.6 + S.st.salvage) { e.done = e.dead = true; this.collect(e); } }
        else if (dist < e.r + 1.9) { e.done = true; if (sh.rollT <= 0) e.dead = true; this.rollSaved = false; this.hurt(e.k === 'ast' ? 9 + e.r * 4 : e.sm ? 5 : 11, e.e, e.k); if (e.dead) this.emit('boom', { x: e.x, y: e.y, z: e.z, r: e.r }); }
        else if (dist < e.r + 4.2 && e.z > 0) { e.done = true; S.stats.dodges++; this.near = (this.near || 0) + 1; if (this.near % 3 === 0) { this.sync('pilot', 7); this.emit('near', {}); } }
      }
      if (e.z > 24) e.dead = true;
    }
    S.ents = S.ents.filter(e => !e.dead);
  }
  collect(e) {
    const S = this.S; S.stats.pickups++; this.sync('pilot', 5);
    if (e.k === 'scrap') S.scrap += Math.round(rnd(20, 45)); else if (e.k === 'torp') S.torps = Math.min(S.st.torpMax, S.torps + 2);
    else if (e.k === 'patch') S.hull = Math.min(S.st.hull, S.hull + S.st.hull * .07);
    else S.caches++;
    this.emit('pick', { what: e.k, x: e.x, y: e.y });
  }

  stepCommand(dt) {
    const S = this.S; if (!this.live) return;
    if (S.ident > 0) { S.ident -= dt; if (S.ident <= 0) { S.ident = 0; S.weak = { p: pickOf(PARTS), t: 14 + 3 * Math.min(1.8, sysEff(S, 'sen')) }; S.told = 0; this.emit('weak', { p: S.weak.p }); } }
    if (S.ask && (S.ask.t -= dt) <= 0) S.ask = null;
    S.scanCd = Math.max(0, S.scanCd - dt); if (this.L) S.resolve = Math.min(100, S.resolve + dt * 1.3 * S.st.resolve);
    if (S.weak) { S.weak.t -= dt; if (S.weak.t <= 0) S.weak = null; }
    if (S.wing > 0) { S.wing -= dt; this.hitDragon(S.d.max * .0035 * dt, 'wing'); if (S.phase !== 'fight') return; if (Math.random() < dt * 1.6) { const m = S.ents.find(e => e.k === 'min' || e.k === 'fb'); if (m) this.damageEnt(m, 60); } }

    if (S.strike) { S.strike.t -= dt; for (const r of ROLES) if (!this.human(r) && S.strike.t < 2.6) S.strike.by[r] = 1; if (S.strike.t <= 0 || ROLES.every(r => S.strike.by[r])) this.fireStrike(); }
  }
  fireStrike() {
    const S = this.S, n = Object.keys(S.strike.by).length; S.strike = null; S.sync = 0; S.stats.strikes++;
    this.emit('strike', { n }); this.hitDragon(S.d.max * .0105 * n + 48 * n, 'strike'); if (S.phase === 'fight' && !['act', 'loop'].includes(S.d.st)) this.stun(4.5);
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
    g.heat += w.heat; if (g.heat >= 100) { g.over = COOL_TIME; this.emit('overheat', {}); }
    const base = w.dmg * S.st.dmg * (.6 + .4 * sysEff(S, 'wpn'));
    let weak = false, hit = null;
    if (target === 'd' && S.phase === 'fight') { weak = !!S.weak && part === S.weak.p; const n = base * (weak ? 2.6 + S.st.crit : .75); hit = Math.round(n * this.mult()); if (weak) { this.weakHits = (this.weakHits || 0) + n; if (this.weakHits > S.d.max * .02) { this.weakHits = 0; this.sync('gunner', 10); } } this.hitDragon(n, 'gun'); }
    else if (typeof target === 'number') { const e = S.ents.find(x => x.i === target); if (e && ['fb', 'ast', 'min'].includes(e.k)) {
      const n = base * (w.splash || w.chain ? 1.3 : 1); this.damageEnt(e, n); hit = Math.round(n);
      if (w.splash) for (const o of S.ents) if (o !== e && o.hp && Math.hypot(o.x - e.x, o.y - e.y, o.z - e.z) < w.splash) this.damageEnt(o, n * .6);
      if (w.chain) { let c = w.chain; for (const o of S.ents) if (c && o !== e && o.hp && Math.hypot(o.x - e.x, o.y - e.y, o.z - e.z) < 22) { this.damageEnt(o, n * .7); c--; } } } }
    this.emit('shot', { p: pt, hit, weak });
  }

  // ----- player actions. Values come from the network, so everything is checked. -----
  act(role, a, v) {
    const S = this.S, L = this.L; if (!this.live && !(S.phase === 'intro' && ['helm', 'roll', 'pol', 'power', 'fix'].includes(a))) return; // steering, power and repairs keep working while the dragon arrives
    if (a === 'strike') { if (L < 2 || S.phase !== 'fight') return; if (!S.strike && S.sync >= 100) { S.strike = { t: 3.5, by: {} }; this.emit('strikeReady', { role }); } if (S.strike) S.strike.by[role] = 1; return; }
    if (a === 'heave') { this.heave(role, 1); return; }
    if (role === 'pilot') {
      if (a === 'helm' && v) { const sh = S.ship; for (const k of ['x', 'y', 'vx', 'vy', 'rollT', 'rollDir', 'rollE']) if (Number.isFinite(v[k])) sh[k] = v[k]; sh.x = clamp(sh.x, -FIELD.x, FIELD.x); sh.y = clamp(sh.y, -FIELD.y, FIELD.y); sh.rollT = clamp(sh.rollT, 0, ROLL_TIME); sh.rollE = clamp(sh.rollE, 0, 2); }
      if (a === 'roll') { this.rollSaved = false; this.emit('rolled', {}); }
    } else if (role === 'gunner') {
      if (a === 'fire' && v) this.shoot(v.g, String(v.p), Array.isArray(v.pt) ? v.pt.slice(0, 3).map(n => +n || 0) : [0, 0, -80]);
      if (a === 'torp' && L && S.phase === 'fight' && S.torps > 0 && S.t - (this.lastTorp ?? -9) > .8) { this.lastTorp = S.t; S.torps--; const part = PARTS.includes(v?.p) ? v.p : 'chest', weak = S.weak?.p === part; this.emit('torp', { part }); this.pend = this.pend || []; const n = 170 * S.st.torp * (.5 + .5 * sysEff(S, 'wpn')) * (weak ? 1.8 : 1) * Math.max(1, S.st.dmg ** .5); setTimeoutSim(this, .9, () => { this.emit('torphit', { part, weak, n: Math.round(n * this.mult()) }); this.hitDragon(n, 'torp'); }); }
    } else if (role === 'engineer') {
      if (a === 'pol' && L > 1 && ['ember', 'void', 'storm'].includes(v) && S.polCd <= 0 && v !== S.pol) { S.pol = v; S.polCd = .25; this.emit('pol', { e: v }); }
      // Power is one shared pool: a boost to one department is taken from whichever other one has the most.
      if (a === 'power' && Object.hasOwn(S.pow, v) && S.pow[v] < MAX_POW && S.t - (this.lastPow ?? -9) > .12) { const from = Object.keys(S.pow).filter(k => k !== v && S.pow[k] > 0).sort((p, q) => S.pow[q] - S.pow[p] || (this.boost[p] || 0) - (this.boost[q] || 0))[0]; if (from) { this.lastPow = S.t; this.boost[v] = S.t; S.pow[from]--; S.pow[v]++; if (S.ask?.k === v && S.pow[v] >= 3) { S.ask = null; this.sync('engineer', 9); } this.emit('power', { s: v, from }); } }
      if (a === 'fix' && v && Object.hasOwn(S.sys, v.s) && (S.sys[v.s] < 100 || S.hull < S.st.hull) && S.t - (this.lastFix ?? -9) > .45) { this.lastFix = S.t; const was = S.sys[v.s]; S.sys[v.s] = Math.min(100, was + 11 * S.st.repair); S.hull = Math.min(S.st.hull, S.hull + .5 * S.st.repair); S.stats.repairs++; if (was < 100 && S.sys[v.s] >= 100) this.sync('engineer', 8); this.emit('fix', { s: v.s, full: was < 100 && S.sys[v.s] >= 100 }); }
    } else if (role === 'comms') {
      if (a === 'scan' && S.scanCd <= 0 && !S.weak && !S.ident) this.scan();
      if (a === 'tell') this.tell();
      if (a === 'note' && S.song) { if (v === S.song.seq[S.song.i]) { S.song.i++; this.emit('note', { n: v, ok: true }); if (S.song.i >= S.song.seq.length) { S.stats.songs++; S.resolve = Math.min(100, S.resolve + 12); this.sync('comms', 16); this.emit('broke', { a: 'roar' }); this.stun(4.5); } } else { S.song.i = 0; this.emit('note', { n: v, ok: false }); } }
    } else if (role === 'captain') {
      if (a === 'course' && S.nav && S.nav.opts[v]) S.nav.pick = v;
      if (a === 'jump' && S.nav) this.jumpTo(S.nav.pick);
      if (a === 'ask' && Object.hasOwn(S.pow, v)) { S.ask = { k: v, t: 12 }; this.emit('ask', { s: v }); }
      if (a === 'warn' && S.threat && !S.threat.live && !S.relay.lane) { S.relay = { lane: 1, elem: 1 }; S.stats.relays++; if (L) S.resolve = Math.min(100, S.resolve + 6 * S.st.resolve); this.sync('captain', 8); this.emit('relay', {}); }
      if (a === 'call' && L && S.phase === 'fight' && S.resolve >= 100) { S.resolve = 0; S.wing = 9; S.hull = Math.min(S.st.hull, S.hull + S.st.hull * .18); for (const k in S.sys) S.sys[k] = Math.min(100, S.sys[k] + 30); S.torps = Math.min(S.st.torpMax, S.torps + 1); this.sync('captain', 6); this.emit('call', {}); }
    }
  }

  scan() {
    const S = this.S; S.scanCd = 3; S.stats.scans++; if (this.L) S.resolve = Math.min(100, S.resolve + 8 * S.st.resolve); this.sync('comms', 8);
    if (S.phase === 'fight') { S.ident = 1.4; this.emit('ident', {}); if (this.L && S.stats.scans % 4 === 0) this.loot(); return; }
    const o = S.nav.opts.find(x => !x.seen); if (Number.isFinite(this.dragonAt) && !S.stop.beat) { S.stop.beat = 1; this.emit('beat', {}); }
    if (o) { o.seen = 1; this.emit('decode', { i: S.nav.opts.indexOf(o), kind: o.kind }); } else if (!S.stop.loot) { S.stop.loot = 1; this.loot(); } else this.emit('empty', {});
  }
  loot() { this.spawnPickup('cache', rnd(-18, 18), rnd(-9, 9), -120); this.emit('found', {}); }
  // Comms says out loud what only Comms can see.
  tell() {
    const S = this.S; let m = null; if (S.phase === 'fight') { if (S.weak && !S.told) { S.told = 1; m = 'Weak spot on the ' + PART_NAME[S.weak.p] + '!'; } } else { const l = (S.nav?.opts || []).map((o, i) => [o, i]).filter(([o]) => o.seen && !o.told); if (l.length) { m = l.map(([o, i]) => { o.told = 1; return `Course ${i + 1} is a${/^[AEIOU]/.test(PLACES[o.kind].name) ? 'n' : ''} ${PLACES[o.kind].name.toLowerCase()}.`; }).join(' '); } }
    if (m) { this.sync('comms', 9); this.emit('told', { m }); }
  }

  // ----- stand-in crew for empty stations -----
  stepBots(dt) {
    const S = this.S, b = this.bot, sh = S.ship, T = this.timers || [], trip = S.phase === 'voyage'; if (!this.live) return;
    this.timers = []; for (const t of T) { t.t -= dt; if (t.t <= 0) t.f(); else this.timers.push(t); } if (!this.live) return;
    const th = S.threat;
    if (!this.human('pilot')) {
      let ax = -sh.x * .02, ay = -sh.y * .02, roll = false;
      for (const e of S.ents) { if (e.z > 0 || e.z < -62 || e.vz <= 0) continue; const pk = LOOT.includes(e.k); if (!pk && (e.i * 7919 % 100) < 52 - this.sk('pilot') * 100) continue; /* auto-crew misses some threats */ const tt = -e.z / e.vz, dx = e.x + e.vx * tt - sh.x, dy = e.y + e.vy * tt - sh.y, dist = Math.hypot(dx, dy);
        if (pk) { if (dist < 24) { ax += clamp(dx * .12, -.6, .6); ay += clamp(dy * .12, -.6, .6); } }
        else if (dist < e.r + 4.5 && tt < 1.3) { const f = 1.5 / (tt + .3); ax -= Math.sign(dx || rnd(-1, 1)) * f; ay -= Math.sign(dy || rnd(-1, 1)) * f * .7; } }
      if (th?.lane) { if (b.seq !== th.seq) { b.seq = th.seq; b.sees = Math.random() < .12; }
        if (S.relay.lane || b.sees || th.live && ATTACKS[th.a].act - th.t > .9) { const L = th.lane; if (inLane(L, sh.x, sh.y) || L !== 'C' && Math.abs(L === 'L' || L === 'R' ? sh.x : sh.y) < 4) { if (th.a === 'charge') { const tx = L === 'L' ? 10 : L === 'R' ? -10 : sh.x < 0 ? -20 : 20; ax = Math.sign(tx - sh.x) * 2; } else if (L === 'L') ax = 2; else if (L === 'R') ax = -2; else if (L === 'U') ay = -2; else if (L === 'D') ay = 2; else ax = sh.x < 0 ? -2 : 2; } if (th.live && inLane(L, sh.x, sh.y) && sh.rollE >= 1) roll = true; } }
      if (stepShip(sh, { x: clamp(ax, -.85, .85), y: clamp(ay, -.85, .85), roll }, S, dt)) this.act('pilot', 'roll');
    }
    if (!this.human('gunner')) {
      const w = S.st.weapon, g = S.gun; b.g = (b.g ?? 1) - dt;
      if (g.over <= 0 && b.g <= 0 && !b.rest) { b.g = 1 / w.rate; if (g.heat > 86) b.rest = true;
        const near = S.ents.filter(e => ['fb', 'ast', 'min'].includes(e.k) && e.z < -6 && (e.k === 'min' || e.z > -42 && Math.hypot(e.x - sh.x, e.y - sh.y) < 9)).sort((p, q) => q.z - p.z)[0];
        const hit = Math.random() < (near ? .38 : .62) + this.sk('gunner');
        if (near && Math.random() < .7) this.shoot(hit ? near.i : null, null, [near.x + (hit ? 0 : rnd(-3, 3)), near.y, near.z]);
        else if (!trip) { const p = S.weak && S.told && Math.random() < .6 ? S.weak.p : pickOf(['chest', 'wingL', 'head', 'tail']); this.shoot(hit ? 'd' : null, p, [S.d.x + rnd(-5, 5), S.d.y + rnd(-4, 4), S.d.z]); } }
      if (g.heat < 25) b.rest = false;
      if (!this.live) return;
      b.t = (b.t ?? 6) - dt; if (b.t <= 0) { b.t = rnd(7, 11); this.act('gunner', 'torp', { p: S.weak && S.told ? S.weak.p : 'chest' }); if (!this.live) return; }
    }
    if (!this.human('engineer')) {
      b.e = (b.e ?? 2) - dt; if (b.e <= 0) { b.e = 2.1; const worst = Object.keys(S.sys).sort((p, q) => S.sys[p] - S.sys[q])[0]; if (S.sys[worst] < 85) { this.act('engineer', 'fix', { s: worst }); setTimeoutSim(this, .6, () => this.act('engineer', 'fix', { s: worst })); } const want = S.ask ? S.ask.k : trip ? 'eng' : S.gun.over > 0 ? 'wpn' : th?.lane ? 'eng' : S.shield < S.st.shield * .4 ? 'shd' : 'wpn'; if (S.pow[want] < 3) this.act('engineer', 'power', want); }
      if (th && b.pseq !== th.seq && th.max - th.t > 1.4) { b.pseq = th.seq; if (Math.random() < (this.human('captain') ? .2 : .55) + this.sk('engineer')) this.act('engineer', 'pol', th.e); }
      if (th && S.relay.elem && S.pol !== th.e && Math.random() < dt * 1.5) this.act('engineer', 'pol', th.e);
    }
    if (!this.human('comms')) {
      if (th?.a === 'roar' && b.rseq !== th.seq) { b.rseq = th.seq; b.sing = Math.random() < .62 + this.sk('comms'); }
      if (S.song && b.sing) { b.n = (b.n ?? .8) - dt; if (b.n <= 0) { b.n = .72; this.act('comms', 'note', S.song.seq[S.song.i]); } }
      b.s = (b.s ?? 7) - dt; if (b.s <= 0) { b.s = (trip ? rnd(8, 11) : rnd(19, 25)) / (S.st.scan * clamp(sysEff(S, 'sen'), .4, 1.6)); this.act('comms', 'scan'); }
      if (!trip && S.weak && !S.told || trip && S.nav?.opts.some(o => o.seen && !o.told)) { b.tell = (b.tell ?? 1) - dt; if (b.tell <= 0) { b.tell = 1; this.act('comms', 'tell'); } }
    }
    if (!this.human('captain')) {
      if (trip && S.jump >= 100) { b.j = (b.j ?? 4) - dt; if (b.j <= 0) { b.j = 4; const l = S.nav.opts, h = S.hull < S.st.hull * .6 ? l.findIndex(o => o.told && o.kind === 'haven') : -1, safe = l.map((o, i) => i).filter(i => !(l[i].told && l[i].kind === 'lair')); S.nav.pick = h >= 0 ? h : pickOf(safe); this.act('captain', 'jump'); return; } }
      if (th && !th.live && b.cseq !== th.seq && th.max - th.t > 1.3) { b.cseq = th.seq; if (Math.random() < .8 + this.sk('captain')) this.act('captain', 'warn'); }
      if (S.resolve >= 100 && S.hull < S.st.hull * .85) this.act('captain', 'call');
    }
    if (!Object.values(S.human).some(Boolean) && S.sync >= 100) this.act('captain', 'strike');
  }

  // Each station is only sent what it is allowed to know, so the crew has to talk.
  static view(S, ev, r) {
    if (!r) return { S, ev }; const o = { ...S }, C = r === 'comms', P = r === 'captain', th = S.threat;
    if (!C) { o.weak = o.song = null; if (o.stop) o.stop = { ...o.stop, beat: 0 }; } if (r !== 'pilot') o.ents = S.ents.filter(e => !LOOT.includes(e.k)); if (th && !P && !th.live && !S.relay.lane) o.threat = null;
    if (S.nav) o.nav = { pick: S.nav.pick, opts: S.nav.opts.map(x => ({ sector: x.sector, hint: PLACES[x.kind].hint, told: x.told, kind: x.told || C && x.seen ? x.kind : null })) };
    return { S: o, ev: ev.filter(e => !(['weak', 'decode', 'beat', 'empty'].includes(e.k) && !C || e.k === 'found' && !C && r !== 'pilot')).map(e => e.k === 'wind' && !P ? { k: 'wind' } : e) };
  }
  snapshot(role) { return this.frames()(role); }
  frames() {
    const S = this.S, r = n => Math.round(n * 100) / 100, o = { ...S };
    o.ents = S.ents.map(e => { const m = { i: e.i, k: e.k, x: r(e.x), y: r(e.y), z: r(e.z), vx: r(e.vx), vy: r(e.vy), vz: r(e.vz), r: r(e.r) }; if (e.e) m.e = e.e; if (e.sm) m.sm = 1; if (e.mx) m.h = r(e.hp / e.mx); return m; });
    o.d = { ...S.d, x: r(S.d.x), y: r(S.d.y), z: r(S.d.z), hp: Math.round(S.d.hp) };
    const ev = this.ev; this.ev = []; return role => JSON.stringify(Sim.view(o, ev, role));
  }
  // Loot is earned by play only. Losing still pays, so a hard fight is never wasted time.
  rewards() {
    const S = this.S, win = S.phase === 'win', T = this.cfg.threat, f = S.met ? 1 - S.d.hp / S.d.max : 0, stops = S.stop?.n || 0, loot = 1 + (this.cfg.mods || []).reduce((a, m) => a + (MODS[m]?.loot || 0), 0) + (this.cfg.daily ? .5 : 0);
    const h = S.hull / S.st.hull, par = 240 + 25 * T, pts = (win ? 40 : 0) + h * 20 + Math.min(20, S.stats.strikes * 7) + (win ? clamp((par * 1.6 - S.ft) / par, 0, 1) * 20 : 0);
    const grade = !win ? 'D' : pts > 84 ? 'S' : pts > 70 ? 'A' : pts > 56 ? 'B' : 'C';
    return { win, met: S.met, stops, grade, sector: this.sec.id, threat: T, daily: !!this.cfg.daily, scrap: Math.round((S.scrap + stops * 30 + (win ? 260 : 130 * f + 40) * (1 + .3 * (T - 1))) * loot), xp: Math.round((win ? 220 : 60 + 120 * f) * (1 + .2 * (T - 1))),
      caches: S.caches + (win ? 1 + (grade === 'S' ? 1 : 0) + (this.lair ? 1 : 0) : 0), luck: S.st.luck + .05 * (T - 1) + (loot - 1) * .5, hull: h, time: Math.round(S.t), left: 1 - f, stats: S.stats, humans: Object.values(S.human).filter(Boolean).length };
  }
}
function setTimeoutSim(sim, t, f) { (sim.timers = sim.timers || []).push({ t, f }); }
