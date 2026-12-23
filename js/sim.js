// Host-authoritative battle simulation. No rendering in here, so it can be run headless for balance tests.
// Space is ship-relative: the ship sits at z=0 and flies towards -z; things ahead drift towards +z.
import { SECTOR, ATTACKS, FIELD, inLane, ROLES, computeStats, MODS } from './data.js';

const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pickOf = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const PARTS = ['head', 'chest', 'wingL', 'wingR', 'tail'];
export const ROLL_TIME = .62;

export function engEff(S) { return sysEff(S, 'eng'); }
export function sysEff(S, k) {
  const base = [.25, .62, 1, 1.28, 1.5][S.pow[k]] ?? 1.5, h = S.sys[k];
  return base * (h > 50 ? 1 : h > 0 ? .65 : .25) * (S.over?.k === k ? 1.5 : 1) * (S.emp > 0 ? .4 : 1);
}
// Shared by the host (bot pilot) and the pilot's own client (local prediction).
export function stepShip(sh, inp, S, dt) {
  const eff = engEff(S), max = (15 + 10 * eff) * S.st.speed * (S.order?.k === 'evade' ? 1.3 : 1), acc = max * 4.2;
  let ix = clamp(inp.x || 0, -1, 1), iy = clamp(inp.y || 0, -1, 1);
  const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
  if (sh.rollT > 0) { sh.rollT -= dt; ix = sh.rollDir * 1.9; }
  sh.vx += clamp(ix * max - sh.vx, -acc * dt * 1.6, acc * dt * 1.6);
  sh.vy += clamp(iy * max - sh.vy, -acc * dt, acc * dt);
  sh.x = clamp(sh.x + sh.vx * dt, -FIELD.x, FIELD.x); sh.y = clamp(sh.y + sh.vy * dt, -FIELD.y, FIELD.y);
  sh.rollE = Math.min(2, sh.rollE + dt * .28 * S.st.roll * (.4 + .6 * eff));
  if (inp.roll && sh.rollT <= 0 && sh.rollE >= 1) { sh.rollE -= 1; sh.rollT = ROLL_TIME; sh.rollDir = (inp.x || sh.vx) < 0 ? -1 : 1; return true; }
  return false;
}

export class Sim {
  // cfg: { ship, crews:[...], sector, threat, mods:[], humans:{role:bool} }
  constructor(cfg) {
    this.cfg = cfg; this.sec = SECTOR[cfg.sector]; this.ev = []; this.nid = 1; this.bot = {}; this.skill = {}; // skill: extra ability per station from NPC friends
     this.heaves = 0;
    const st = computeStats(cfg.ship, cfg.crews), T = cfg.threat, mods = cfg.mods || [];
    this.mod = k => mods.includes(k);
    this.dmgMul = (1 + .27 * (T - 1)) * [1.25, 1.75, 2.3, 2.8, 3.1, 3.5][this.secIndex()];
    const hp = Math.round(this.sec.hp * 3.1 * (1 + .42 * (T - 1)));
    const pow = { eng: 2, shd: 2, wpn: 2, sen: 2 }; let extra = st.pips - 8; for (const k of ['wpn', 'shd', 'eng', 'sen', 'wpn', 'shd']) if (extra-- > 0) pow[k]++;
    this.S = {
      t: 0, phase: 'intro', st, human: { ...cfg.humans },
      ship: { x: 0, y: 0, vx: 0, vy: 0, rollT: 0, rollDir: 1, rollE: 2 },
      hull: st.hull, shield: st.shield * (this.mod('thin') ? .5 : 1), pol: 'ember', polCd: 0,
      pow, sys: { eng: 100, shd: 100, wpn: 100, sen: 100 }, over: null, overCd: 0, temp: 0, coolant: 3, emp: 0,
      gun: { heat: 0, over: 0, ventTry: false, boost: 0 }, torps: Math.min(st.torpMax, 3),
      d: { x: 0, y: 6, z: -260, hp, max: hp, stage: 1, st: 'enter', t: 0, stun: 0, tx: 0, ty: 4, tz: -80, elem: this.sec.elems[0] },
      threat: null, weak: null, scanCd: 0, song: null, order: null, orderCd: 0, resolve: 30, wing: 0, anom: null, anomCd: 14,
      sync: 0, lastRole: null, strike: null, struggle: null, relay: {}, ents: [], caches: 0, scrap: 0,
      stats: { dmg: 0, taken: 0, dodges: 0, kills: 0, strikes: 0, relays: 0, scans: 0, repairs: 0, songs: 0, pickups: 0, bestSync: 0 },
    };
    this.next = 3; this.lastAtk = null; this.windDmg = 0; this.debrisT = 6; this.pickT = 12;
  }
  secIndex() { return ['cinder', 'umbral', 'rime', 'tempest', 'ossuary', 'solar'].indexOf(this.sec.id); }
  sk(r) { return this.skill[r] || 0; }
  emit(k, o) { this.ev.push({ k, ...o }); }
  human(r) { return !!this.S.human[r]; }

  step(dt) {
    const S = this.S; S.t += dt;
    if (S.phase === 'intro') { this.stepIntro(dt); return; }
    if (S.phase !== 'fight') { S.endT = (S.endT || 0) + dt; if (S.phase === 'win') S.d.t += dt; return; }
    this.stepSystems(dt); this.stepDragon(dt); this.stepEnts(dt); this.stepCommand(dt); this.stepBots(dt);
  }
  stepIntro(dt) {
    const S = this.S, d = S.d;
    if (S.t > 6.5) { d.z += (d.tz - d.z) * dt * 1.4; d.x = Math.sin(S.t * 1.7) * 12; }
    if (S.t > 6.5 && !this.roared) { this.roared = true; this.emit('roar', {}); }
    if (S.t > 9.5) { S.phase = 'fight'; d.st = 'prowl'; d.t = 0; this.emit('begin', {}); }
  }

  // ----- cooperation meter -----
  sync(role, base = 9) {
    const S = this.S, diff = role !== S.lastRole;
    S.sync = Math.min(100, S.sync + (diff ? base : base * .35) * .7 * S.st.sync); S.lastRole = role;
    S.stats.bestSync = Math.max(S.stats.bestSync, this.tier());
    if (diff) this.emit('sync', { role });
  }
  tier() { return Math.floor(this.S.sync / 25); }
  mult() { return 1 + .12 * this.tier(); }

  stepSystems(dt) {
    const S = this.S, g = S.gun;
    S.emp = Math.max(0, S.emp - dt); S.polCd = Math.max(0, S.polCd - dt); S.overCd = Math.max(0, S.overCd - dt);
    if (S.over) { S.over.t -= dt; S.temp += dt * 4; if (S.over.t <= 0) S.over = null; }
    S.temp = Math.max(0, S.temp - dt * 2.2 * S.st.cool);
    if (S.temp >= 100) { S.temp = 55; S.over = null; this.breakSystem(45); this.breakSystem(45); S.hull -= S.st.hull * .06; this.emit('melt', {}); this.checkDead(); }
    S.sinceHit = (S.sinceHit || 0) + dt;
    S.shield = clamp(S.shield + S.st.regen * sysEff(S, 'shd') * (S.sinceHit > 3 ? 1.5 : .5) * dt, 0, S.st.shield);
    // guns
    g.boost = Math.max(0, g.boost - dt);
    if (g.over > 0) { g.over -= dt; g.heat = clamp(g.over / 3.2 * 100, 0, 100); if (g.over <= 0) { g.over = 0; g.heat = 0; g.ventTry = false; } }
    else g.heat = Math.max(0, g.heat - dt * 17 * S.st.cool * (.5 + .5 * sysEff(S, 'wpn')));
    if (S.sync < 100 && !S.strike) S.sync = Math.max(0, S.sync - dt * .7); // a full meter stays ready
  }
  breakSystem(n) {
    const k = pickOf(Object.keys(this.S.sys)), was = this.S.sys[k]; this.S.sys[k] = Math.max(0, was - n);
    if (was > 50 && this.S.sys[k] <= 50 || was > 0 && this.S.sys[k] <= 0) this.emit('sysdown', { s: k, off: this.S.sys[k] <= 0 });
  }
  hurt(n, elem, why) {
    const S = this.S; if (S.phase !== 'fight') return;
    if (S.ship.rollT > 0) { if (!this.rollSaved) { this.rollSaved = true; S.stats.dodges++; this.sync('pilot'); this.emit('dodge', {}); } return; }
    n *= this.dmgMul * (1 - S.st.res) * (S.order?.k === 'brace' ? .65 : 1);
    const matched = elem && elem === S.pol && S.shield > 0;
    if (matched) { n *= .4; if (S.t - (this.lastMatch || -9) > 2) { this.lastMatch = S.t; this.sync('engineer'); this.emit('match', {}); } }
    S.sinceHit = 0; S.stats.taken += n;
    const ab = Math.min(S.shield, n); S.shield -= ab; const left = n - ab; S.hull -= left;
    if (left > 2 && Math.random() < .5) this.breakSystem(rnd(10, 26));
    if (left > 4 && S.sync < 100) S.sync = Math.max(0, S.sync - 5);
    this.emit('hurt', { n: Math.round(n), hull: left > 0, matched: !!matched, elem, why }); this.checkDead();
  }
  checkDead() { const S = this.S; if (S.hull <= 0 && S.phase === 'fight') { S.hull = 0; S.phase = 'lose'; S.endT = 0; this.emit('lose', {}); } }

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
  }
  toProwl(gap) { const S = this.S; S.d.st = 'prowl'; S.d.t = 0; S.threat = null; S.song = null; S.struggle = null; S.relay = {}; this.next = gap ?? rnd(3.6, 6) - S.d.stage * .5; }
  stun(t) { const S = this.S; this.toProwl(); S.d.st = 'stun'; S.d.stun = t; if (!S.weak) S.weak = { p: pickOf(PARTS), t: t + 2 }; else S.weak.t += 3; this.emit('stun', {}); }
  startAttack() {
    const S = this.S, d = S.d; let pool = [...this.sec.attacks]; if (d.stage >= 2) pool.push(...this.sec.late.filter(a => a !== 'nova')); if (d.stage >= 3) pool.push('nova', 'breath');
    if (this.lastNova && S.t - this.lastNova < 35) pool = pool.filter(a => a !== 'nova');
    if (S.ents.filter(e => e.k === 'min').length > 3) pool = pool.filter(a => a !== 'swarm');
    if (pool.some(a => a !== this.lastAtk)) pool = pool.filter(a => a !== this.lastAtk); const a = pickOf(pool.length ? pool : ['volley']), A = ATTACKS[a]; this.lastAtk = a; if (a === 'nova') this.lastNova = S.t;
    const warn = Math.max(.6, 1 + S.st.warn * .5 - (this.mod('fog') ? 1 : 0)) - 1, wind = (A.wind + warn) * (sysEff(S, 'sen') < .5 ? .85 : 1) * (1 - .05 * (d.stage - 1));
    d.elem = pickOf(this.sec.elems); this.windDmg = 0; this.rollSaved = false; S.relay = {};
    S.threat = { a, e: d.elem, lane: a === 'breath' ? pickOf(['L', 'R', 'U', 'D', 'C']) : a === 'charge' ? pickOf(['L', 'C', 'R']) : null, t: wind, max: wind, live: false, seq: ++this.nid };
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
      for (let i = 0; i < Math.min(12, n); i++) S.ents.push({ i: this.nid++, k: 'min', e: th.e, x: d.x + rnd(-6, 6), y: d.y + rnd(-6, 6), z: d.z + 8, vx: 0, vy: 0, vz: 0, r: 1.7, hp: 34 + 8 * this.cfg.threat, mx: 34 + 8 * this.cfg.threat, tx: rnd(-22, 22), ty: rnd(-10, 12), tz: rnd(-52, -34), cd: rnd(2, 5), life: 26 }); }
    if (th.a === 'roar') { S.song = null; S.emp = 5; this.breakSystem(38); this.breakSystem(38); S.shield *= .5; this.emit('emp', {}); }
    if (th.a === 'grapple') { S.struggle = { v: 30, by: {} }; }
    if (th.a === 'nova') this.hurt(52, th.e, 'nova');
    if (th.a === 'charge') { th.x = th.lane === 'L' ? -14 : th.lane === 'R' ? 14 : 0; th.y = S.ship.y; }
    this.sub = 0; this.hitOnce = false; this.wasHit = false;
  }
  actStep(th, dt, ease) {
    const S = this.S, d = S.d, sh = S.ship; th.t -= dt; this.sub -= dt;
    if (th.a === 'breath') { ease(d.x, d.y, -70, 1); if (this.sub <= 0) { this.sub = .2; if (th.max - 0 && ATTACKS.breath.act - th.t > .5 && inLane(th.lane, sh.x, sh.y)) { if (sh.rollT <= 0) this.wasHit = true; this.hurt(4.4, th.e, 'breath'); } } }
    else if (th.a === 'volley') { ease(sh.x * .4, 5, -76, 1); if (this.sub <= 0) { this.sub = .3 - .03 * d.stage; this.fireball(th.e, 5, 58); } }
    else if (th.a === 'debris') { ease(d.x, 10, -95, 1); if (this.sub <= 0) { this.sub = .26; this.rock(); } }
    else if (th.a === 'charge') {
      d.x += (th.x - d.x) * Math.min(1, dt * 6); d.y += (th.y - d.y) * Math.min(1, dt * 5); d.z += dt * 125;
      if (!this.hitOnce && d.z > -10 && d.z < 14 && Math.abs(sh.x - d.x) < 9.5) { this.hitOnce = true; this.wasHit = sh.rollT <= 0; this.hurt(30, th.e, 'charge'); }
    } else if (th.a === 'grapple') {
      const g = S.struggle; ease(sh.x, sh.y + 3, -13, 3); g.v -= dt * 9; if (this.sub <= 0) { this.sub = .5; this.hurt(1.6, th.e, 'grapple'); }
      for (const r of ROLES) if (!this.human(r)) this.heave(r, 3.6 * dt);
      if (g.v >= 100) { this.emit('broke', { a: 'grapple' }); S.sync = Math.min(100, S.sync + 15); this.stun(4); return; }
      g.v = Math.max(0, g.v); if (th.t <= 0) { this.hurt(20, th.e, 'grapple'); }
    }
    if (S.phase !== 'fight') return;
    if (th.t <= 0) {
      if ((th.a === 'breath' || th.a === 'charge') && !this.wasHit) { S.stats.dodges++; this.sync('pilot', 11); this.emit('dodge', {}); }
      if (th.a === 'charge') { d.z = -190; d.x = rnd(-20, 20); d.y = 14; }
      this.toProwl();
    }
  }
  heave(r, n) { const g = this.S.struggle; if (g) { g.v += n; g.by[r] = this.S.t; } }
  rock() { const S = this.S, near = Math.random() < .45, r = rnd(1.3, 3.2); S.ents.push({ i: this.nid++, k: 'ast', x: near ? S.ship.x + rnd(-4, 4) : rnd(-30, 30), y: near ? S.ship.y + rnd(-4, 4) : rnd(-17, 17), z: -130, vx: rnd(-1.5, 1.5), vy: rnd(-1.5, 1.5), vz: rnd(40, 58), r, hp: 18 * r }); }
  spawnPickup(k, x, y, z = -110) { this.S.ents.push({ i: this.nid++, k, x: clamp(x, -23, 23), y: clamp(y, -12, 12), z, vx: 0, vy: 0, vz: 21, r: k === 'cache' ? 2.6 : 2 }); }

  stepEnts(dt) {
    const S = this.S, sh = S.ship;
    if (this.mod('dense')) { this.debrisT -= dt; if (this.debrisT <= 0) { this.debrisT = rnd(.9, 1.7); this.rock(); } }
    this.pickT -= dt; if (this.pickT <= 0) { this.pickT = rnd(6.5, 10); this.spawnPickup(pickOf(['scrap', 'scrap', 'scrap', 'torp', 'cool', 'patch']), rnd(-20, 20), rnd(-10, 10)); }
    for (const e of S.ents) {
      if (e.k === 'min') {
        e.life -= dt; e.cd -= dt; if (e.life < 0) { e.tz = 30; }
        if (Math.random() < dt * .4 && e.life > 0) { e.tx = rnd(-22, 22); e.ty = rnd(-10, 12); }
        e.vx += ((e.tx - e.x) * .8 - e.vx) * dt * 2; e.vy += ((e.ty - e.y) * .8 - e.vy) * dt * 2; e.vz += ((e.tz - e.z) * .8 - e.vz) * dt * 2;
        if (e.cd <= 0 && e.z < -15) { e.cd = rnd(3.2, 5.5); const T = -e.z / 45; S.ents.push({ i: this.nid++, k: 'fb', e: e.e, sm: 1, x: e.x, y: e.y, z: e.z, vx: (sh.x + rnd(-2.5, 2.5) - e.x) / T, vy: (sh.y + rnd(-2.5, 2.5) - e.y) / T, vz: 45, r: .9, hp: 1 }); }
      }
      const pick = ['scrap', 'torp', 'cool', 'patch', 'cache'].includes(e.k);
      if (pick) { const dx = sh.x - e.x, dy = sh.y - e.y, dist = Math.hypot(dx, dy); if (e.z > -34 && dist < 7 + S.st.salvage * 2) { e.x += dx * dt * 1.6; e.y += dy * dt * 1.6; } }
      const z0 = e.z; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
      if (z0 < 2.5 && e.z >= -2.5 && !e.done) {
        const dist = Math.hypot(e.x - sh.x, e.y - sh.y);
        if (pick) { if (dist < e.r + 2.6 + S.st.salvage) { e.done = e.dead = true; this.collect(e); } }
        else if (dist < e.r + 1.9) { e.done = true; if (sh.rollT <= 0) e.dead = true; this.rollSaved = false; this.hurt(e.k === 'ast' ? 5 + e.r * 3 : e.sm ? 4 : 9, e.e, e.k); if (e.dead) this.emit('boom', { x: e.x, y: e.y, z: e.z, r: e.r }); }
        else if (dist < e.r + 4.2 && e.z > 0) { e.done = true; S.stats.dodges++; this.near = (this.near || 0) + 1; if (this.near % 3 === 0) { this.sync('pilot', 7); this.emit('near', {}); } }
      }
      if (e.z > 24) e.dead = true;
    }
    S.ents = S.ents.filter(e => !e.dead);
  }
  collect(e) {
    const S = this.S; S.stats.pickups++; this.sync('pilot', 5);
    if (e.k === 'scrap') S.scrap += Math.round(rnd(20, 45)); else if (e.k === 'torp') S.torps = Math.min(S.st.torpMax, S.torps + 2);
    else if (e.k === 'cool') { S.coolant = Math.min(4, S.coolant + 1); S.temp *= .5; } else if (e.k === 'patch') S.hull = Math.min(S.st.hull, S.hull + S.st.hull * .07);
    else S.caches++;
    this.emit('pick', { what: e.k, x: e.x, y: e.y });
  }

  stepCommand(dt) {
    const S = this.S; if (S.phase !== 'fight') return;
    S.scanCd = Math.max(0, S.scanCd - dt); S.orderCd = Math.max(0, S.orderCd - dt); S.resolve = Math.min(100, S.resolve + dt * .9 * S.st.resolve);
    if (S.weak) { S.weak.t -= dt; if (S.weak.t <= 0) S.weak = null; }
    if (S.order) { S.order.t -= dt; if (S.order.t <= 0) S.order = null; }
    if (S.wing > 0) { S.wing -= dt; this.hitDragon(S.d.max * .0035 * dt, 'wing'); if (S.phase !== 'fight') return; if (Math.random() < dt * 1.6) { const m = S.ents.find(e => e.k === 'min' || e.k === 'fb'); if (m) this.damageEnt(m, 60); } }
    if (S.anom) { S.anom.t -= dt; S.anom.a += S.anom.w * dt; if (S.anom.t <= 0) S.anom = null; }
    else { S.anomCd -= dt; if (S.anomCd <= 0) { S.anomCd = rnd(16, 26); S.anom = { a: rnd(6.28), r: rnd(.35, .9), w: pickOf([-1, 1]) * rnd(.4, .9), n: 0, t: 14 }; this.emit('anom', {}); } }
    if (S.strike) { S.strike.t -= dt; for (const r of ROLES) if (!this.human(r) && S.strike.t < 2.6) S.strike.by[r] = 1; if (S.strike.t <= 0 || ROLES.every(r => S.strike.by[r])) this.fireStrike(); }
  }
  fireStrike() {
    const S = this.S, n = Object.keys(S.strike.by).length; S.strike = null; S.sync = 0; S.stats.strikes++;
    this.emit('strike', { n }); this.hitDragon(S.d.max * .013 * n + 60 * n, 'strike'); if (S.phase === 'fight' && S.d.st !== 'act') this.stun(4.5);
  }
  damageEnt(e, n) {
    if (e.dead) return; e.hp -= n; if (e.hp > 0) return; e.dead = true; this.emit('boom', { x: e.x, y: e.y, z: e.z, r: e.r, e: e.e });
    const S = this.S; if (e.k === 'min') { S.stats.kills++; this.sync('gunner', 8); if (Math.random() < .3) this.spawnPickup(pickOf(['scrap', 'torp']), e.x, e.y, e.z); }
    else if (e.k === 'ast' && e.r > 2.3 && Math.random() < .25) this.spawnPickup('scrap', e.x, e.y, e.z);
    else if (e.k === 'fb') { this.shotDown = (this.shotDown || 0) + 1; if (this.shotDown % 3 === 0) this.sync('gunner', 7); }
  }
  shoot(target, part, pt) {
    const S = this.S, g = S.gun, w = S.st.weapon; if (g.over > 0 || S.phase !== 'fight') return;
    const gap = 1 / w.rate; if (S.t - (this.lastShot ?? -9) < gap * .55) return; this.lastShot = S.t;
    g.heat += w.heat * (g.boost > 0 ? .5 : 1); if (g.heat >= 100) { g.over = 3.2; g.ventTry = false; this.emit('overheat', {}); }
    const base = w.dmg * S.st.dmg * (.4 + .6 * sysEff(S, 'wpn')) * (g.boost > 0 ? 1.35 : 1) * (S.order?.k === 'focus' ? 1.3 : 1);
    let weak = false, hit = null;
    if (target === 'd' && S.d.st !== 'enter') { weak = !!S.weak && part === S.weak.p; const n = base * (weak ? 2.6 + S.st.crit : part === 'head' || part === 'chest' ? 1.1 : .8); hit = Math.round(n * this.mult()); if (weak) { this.weakHits = (this.weakHits || 0) + n; if (this.weakHits > S.d.max * .02) { this.weakHits = 0; this.sync('gunner', 10); } } this.hitDragon(n, 'gun'); }
    else if (typeof target === 'number') { const e = S.ents.find(x => x.i === target); if (e && ['fb', 'ast', 'min'].includes(e.k)) {
      const n = base * (w.splash || w.chain ? 1.3 : 1); this.damageEnt(e, n); hit = Math.round(n);
      if (w.splash) for (const o of S.ents) if (o !== e && o.hp && Math.hypot(o.x - e.x, o.y - e.y, o.z - e.z) < w.splash) this.damageEnt(o, n * .6);
      if (w.chain) { let c = w.chain; for (const o of S.ents) if (c && o !== e && o.hp && Math.hypot(o.x - e.x, o.y - e.y, o.z - e.z) < 22) { this.damageEnt(o, n * .7); c--; } } } }
    this.emit('shot', { p: pt, hit, weak });
  }

  // ----- player actions. Values come from the network, so everything is checked. -----
  act(role, a, v) {
    const S = this.S; if (S.phase !== 'fight') return;
    if (a === 'strike') { if (!S.strike && S.sync >= 100) { S.strike = { t: 3.5, by: {} }; this.emit('strikeReady', { role }); } if (S.strike) S.strike.by[role] = 1; return; }
    if (a === 'heave') { this.heave(role, 1); return; }
    if (role === 'pilot') {
      if (a === 'helm' && v) { const sh = S.ship; for (const k of ['x', 'y', 'vx', 'vy', 'rollT', 'rollDir', 'rollE']) if (Number.isFinite(v[k])) sh[k] = v[k]; sh.x = clamp(sh.x, -FIELD.x, FIELD.x); sh.y = clamp(sh.y, -FIELD.y, FIELD.y); sh.rollT = clamp(sh.rollT, 0, ROLL_TIME); sh.rollE = clamp(sh.rollE, 0, 2); }
      if (a === 'roll') { this.rollSaved = false; this.emit('rolled', {}); }
    } else if (role === 'gunner') {
      if (a === 'fire' && v) this.shoot(v.g, String(v.p), Array.isArray(v.pt) ? v.pt.slice(0, 3).map(n => +n || 0) : [0, 0, -80]);
      if (a === 'torp' && S.torps > 0 && S.t - (this.lastTorp ?? -9) > .8) { this.lastTorp = S.t; S.torps--; const part = PARTS.includes(v?.p) ? v.p : 'chest', weak = S.weak?.p === part; this.emit('torp', { part }); this.pend = this.pend || []; const n = 170 * S.st.torp * (.5 + .5 * sysEff(S, 'wpn')) * (weak ? 1.8 : 1) * Math.max(1, S.st.dmg ** .5); setTimeoutSim(this, .9, () => { this.emit('torphit', { part, weak, n: Math.round(n * this.mult()) }); this.hitDragon(n, 'torp'); }); }
      if (a === 'vent') { const g = S.gun; if (g.over > 0 && !g.ventTry) { g.ventTry = true; const p = g.over / 3.2; if (p > .38 && p < .6) { g.over = 0; g.heat = 0; g.boost = 5; this.sync('gunner', 9); this.emit('vent', { ok: true }); } else { g.over = Math.min(3.2, g.over + .8); this.emit('vent', { ok: false }); } } else if (g.over <= 0 && g.heat > 35) { g.over = 3.2 * g.heat / 100 * .55; g.ventTry = true; } }
    } else if (role === 'engineer') {
      if (a === 'pow' && v && Object.hasOwn(S.pow, v.s)) { const used = Object.values(S.pow).reduce((x, y) => x + y, 0), d = v.d > 0 ? 1 : -1; if (d > 0 && S.pow[v.s] < 4) { if (used >= S.st.pips) { const o = Object.keys(S.pow).filter(k => k !== v.s && S.pow[k] > 0).sort((p, q) => S.pow[q] - S.pow[p])[0]; if (o) S.pow[o]--; else return; } S.pow[v.s]++; } else if (d < 0 && S.pow[v.s] > 0) S.pow[v.s]--; }
      if (a === 'pol' && ['ember', 'void', 'storm'].includes(v) && S.polCd <= 0 && v !== S.pol) { S.pol = v; S.polCd = .8; this.emit('pol', { e: v }); }
      if (a === 'over' && Object.hasOwn(S.sys, v) && S.overCd <= 0 && !S.over) { S.over = { k: v, t: 8 }; S.overCd = 14; S.temp += 22; this.sync('engineer', 6); this.emit('over', { s: v }); }
      if (a === 'cool' && S.coolant > 0 && S.temp > 5) { S.coolant--; S.temp = Math.max(0, S.temp - 55); this.emit('cool', {}); }
      if (a === 'fix' && v && Object.hasOwn(S.sys, v.s) && S.sys[v.s] < 100 && S.t - (this.lastFix ?? -9) > .3) { this.lastFix = S.t; const n = (v.q === 2 ? 26 : 13) * S.st.repair, was = S.sys[v.s]; S.sys[v.s] = Math.min(100, was + n); S.hull = Math.min(S.st.hull, S.hull + (v.q === 2 ? 1.6 : .6) * S.st.repair); S.stats.repairs++; if (S.sys[v.s] >= 100 || v.q === 2) this.sync('engineer', 6); this.emit('fix', { s: v.s, q: v.q }); }
    } else if (role === 'captain') {
      if (a === 'relay' && S.threat && ['lane', 'elem', 'target'].includes(v) && !S.relay[v]) {
        if (v === 'lane' && !S.threat.lane || v === 'target' && !S.weak) return; S.relay[v] = 1; if (S.threat.live) return;
        S.stats.relays++; S.resolve = Math.min(100, S.resolve + 5 * S.st.resolve); this.sync('captain', 7); this.emit('relay', { v }); }
      if (a === 'scan' && S.scanCd <= 0) { S.scanCd = 5; S.weak = { p: pickOf(PARTS), t: 11 + 3 * Math.min(1.5, sysEff(S, 'sen')) }; S.stats.scans++; S.resolve = Math.min(100, S.resolve + 9 * S.st.resolve); this.sync('captain', 10); this.emit('weak', { p: S.weak.p }); }
      if (a === 'note' && S.song) { if (v === S.song.seq[S.song.i]) { S.song.i++; this.emit('note', { n: v, ok: true }); if (S.song.i >= S.song.seq.length) { S.stats.songs++; S.resolve = Math.min(100, S.resolve + 12); this.sync('captain', 16); this.emit('broke', { a: 'roar' }); this.stun(4.5); } } else { S.song.i = 0; this.emit('note', { n: v, ok: false }); } }
      if (a === 'order' && ['evade', 'focus', 'brace'].includes(v) && S.orderCd <= 0) { S.order = { k: v, t: 9 }; S.orderCd = 20; this.emit('order', { v }); }
      if (a === 'call') { const cost = { wing: 40, drones: 45, supply: 30 }[v]; if (cost && S.resolve >= cost) { S.resolve -= cost; if (v === 'wing') S.wing = 9; if (v === 'drones') { S.hull = Math.min(S.st.hull, S.hull + S.st.hull * .2); for (const k in S.sys) S.sys[k] = Math.min(100, S.sys[k] + 30); } if (v === 'supply') { this.spawnPickup('torp', S.ship.x - 6, S.ship.y); this.spawnPickup('cool', S.ship.x, S.ship.y + 2); this.spawnPickup('torp', S.ship.x + 6, S.ship.y); } this.sync('captain', 6); this.emit('call', { v }); } }
      if (a === 'ping' && S.anom && S.t - (this.lastPing ?? -9) > .25) { this.lastPing = S.t; if (++S.anom.n >= 3) { this.spawnPickup('cache', Math.cos(S.anom.a) * 18, Math.sin(S.anom.a) * 9, -120); S.anom = null; S.anomCd = rnd(18, 30); this.sync('captain', 8); this.emit('found', {}); } else { S.anom.w *= -1.35; S.anom.a += rnd(.8, 2.2); } }
    }
  }

  // ----- stand-in crew for empty stations -----
  stepBots(dt) {
    const S = this.S, b = this.bot, sh = S.ship, T = this.timers || []; if (S.phase !== 'fight') return;
    this.timers = []; for (const t of T) { t.t -= dt; if (t.t <= 0) t.f(); else this.timers.push(t); } if (S.phase !== 'fight') return;
    const th = S.threat;
    if (!this.human('pilot')) {
      let ax = -sh.x * .02, ay = -sh.y * .02, roll = false;
      for (const e of S.ents) { if (e.z > 0 || e.z < -62 || e.vz <= 0) continue; const pk = !["fb", "ast", "min"].includes(e.k); if (!pk && (e.i * 7919 % 100) < 55 - this.sk('pilot') * 100) continue; /* auto-crew misses some threats */ const tt = -e.z / e.vz, dx = e.x + e.vx * tt - sh.x, dy = e.y + e.vy * tt - sh.y, dist = Math.hypot(dx, dy);
        if (['scrap', 'torp', 'cool', 'patch', 'cache'].includes(e.k)) { if (dist < 24) { ax += clamp(dx * .12, -.6, .6); ay += clamp(dy * .12, -.6, .6); } }
        else if (dist < e.r + 4.5 && tt < 1.3) { const f = 1.5 / (tt + .3); ax -= Math.sign(dx || rnd(-1, 1)) * f; ay -= Math.sign(dy || rnd(-1, 1)) * f * .7; } }
      if (th?.lane) { if (b.seq !== th.seq) { b.seq = th.seq; b.sees = Math.random() < (this.human('captain') ? .15 : .72); }
        if (S.relay.lane || b.sees || th.live) { const L = th.lane; if (inLane(L, sh.x, sh.y) || L !== 'C' && Math.abs(L === 'L' || L === 'R' ? sh.x : sh.y) < 4) { if (th.a === 'charge') { const tx = L === 'L' ? 10 : L === 'R' ? -10 : sh.x < 0 ? -20 : 20; ax = Math.sign(tx - sh.x) * 2; } else if (L === 'L') ax = 2; else if (L === 'R') ax = -2; else if (L === 'U') ay = -2; else if (L === 'D') ay = 2; else ax = sh.x < 0 ? -2 : 2; } if (th.live && inLane(L, sh.x, sh.y) && sh.rollE >= 1) roll = true; } }
      if (stepShip(sh, { x: clamp(ax, -.85, .85), y: clamp(ay, -.85, .85), roll }, S, dt)) this.act('pilot', 'roll');
    }
    if (!this.human('gunner')) {
      const w = S.st.weapon, g = S.gun; b.g = (b.g ?? 1) - dt;
      if (g.over > 0) { if (!g.ventTry && g.over / 3.2 < .5) { if (Math.random() < .3) this.act('gunner', 'vent'); else g.ventTry = true; } }
      else if (b.g <= 0 && !b.rest) { b.g = 1 / w.rate; if (g.heat > 86) b.rest = true;
        const near = S.ents.filter(e => ['fb', 'ast', 'min'].includes(e.k) && e.z < -6 && (e.k === 'min' || e.z > -42 && Math.hypot(e.x - sh.x, e.y - sh.y) < 9)).sort((p, q) => q.z - p.z)[0];
        const hit = Math.random() < (near ? .38 : .62) + this.sk('gunner');
        if (near && Math.random() < .7) this.shoot(hit ? near.i : null, null, [near.x + (hit ? 0 : rnd(-3, 3)), near.y, near.z]);
        else { const p = S.weak && Math.random() < .5 ? S.weak.p : pickOf(['chest', 'wingL', 'head', 'tail']); this.shoot(hit ? 'd' : null, p, [S.d.x + rnd(-5, 5), S.d.y + rnd(-4, 4), S.d.z]); } }
      if (g.heat < 25) b.rest = false;
      if (S.phase !== 'fight') return;
      b.t = (b.t ?? 6) - dt; if (b.t <= 0) { b.t = rnd(7, 11); this.act('gunner', 'torp', { p: S.weak?.p || 'chest' }); }
    }
    if (!this.human('engineer')) {
      b.e = (b.e ?? 2) - dt; if (b.e <= 0) { b.e = 2.1; const worst = Object.keys(S.sys).sort((p, q) => S.sys[p] - S.sys[q])[0]; if (S.sys[worst] < 85) this.act('engineer', 'fix', { s: worst, q: Math.random() < .35 ? 2 : 1 }); if (S.temp > 65) this.act('engineer', 'cool'); if (S.d.stun > 1 && S.temp < 40) this.act('engineer', 'over', 'wpn'); }
      if (th && b.pseq !== th.seq && th.max - th.t > 1.4) { b.pseq = th.seq; if (Math.random() < (this.human('captain') ? .2 : .55) + this.sk('engineer')) this.act('engineer', 'pol', th.e); }
      if (th && S.relay.elem && S.pol !== th.e && Math.random() < dt * 1.5) this.act('engineer', 'pol', th.e);
    }
    if (!this.human('captain')) {
      if (th && !th.live && b.cseq !== th.seq && th.max - th.t > 1.3) { b.cseq = th.seq; b.sing = Math.random() < .62; if (Math.random() < .8 + this.sk('captain')) this.act('captain', 'relay', 'lane'); setTimeoutSim(this, .8, () => Math.random() < .75 && this.act('captain', 'relay', 'elem')); }
      if (S.song && b.sing) { b.n = (b.n ?? .8) - dt; if (b.n <= 0) { b.n = .72; this.act('captain', 'note', S.song.seq[S.song.i]); } }
      b.s = (b.s ?? 8) - dt; if (b.s <= 0) { b.s = rnd(17, 24) / S.st.scan; this.act('captain', 'scan'); }
      b.c = (b.c ?? 5) - dt; if (b.c <= 0) { b.c = 4; if (S.hull < S.st.hull * .55) this.act('captain', 'call', 'drones'); else if (S.resolve > 85) this.act('captain', 'call', pickOf(['wing', 'supply'])); if (S.orderCd <= 0) this.act('captain', 'order', th && !th.live ? 'brace' : 'focus'); }
      if (S.anom && !b.an) { b.an = 1; if (Math.random() < .4) for (let i = 0; i < 3; i++) setTimeoutSim(this, 2 + i, () => this.act('captain', 'ping')); } if (!S.anom) b.an = 0;
    }
    if (!Object.values(S.human).some(Boolean) && S.sync >= 100) this.act('captain', 'strike');
  }

  snapshot() {
    const S = this.S, r = n => Math.round(n * 100) / 100, o = { ...S };
    o.ents = S.ents.map(e => { const m = { i: e.i, k: e.k, x: r(e.x), y: r(e.y), z: r(e.z), vx: r(e.vx), vy: r(e.vy), vz: r(e.vz), r: r(e.r) }; if (e.e) m.e = e.e; if (e.sm) m.sm = 1; if (e.mx) m.h = r(e.hp / e.mx); return m; });
    o.d = { ...S.d, x: r(S.d.x), y: r(S.d.y), z: r(S.d.z), hp: Math.round(S.d.hp) };
    const ev = this.ev; this.ev = []; return JSON.stringify({ S: o, ev });
  }
  // Loot is earned by play only. Losing still pays, so a hard fight is never wasted time.
  rewards() {
    const S = this.S, win = S.phase === 'win', T = this.cfg.threat, f = 1 - S.d.hp / S.d.max, loot = 1 + (this.cfg.mods || []).reduce((a, m) => a + (MODS[m]?.loot || 0), 0) + (this.cfg.daily ? .5 : 0);
    const h = S.hull / S.st.hull, par = 240 + 25 * T, pts = (win ? 40 : 0) + h * 20 + Math.min(20, S.stats.strikes * 7) + (win ? clamp((par * 1.6 - S.t) / par, 0, 1) * 20 : 0);
    const grade = !win ? 'D' : pts > 84 ? 'S' : pts > 70 ? 'A' : pts > 56 ? 'B' : 'C';
    return { win, grade, sector: this.sec.id, threat: T, daily: !!this.cfg.daily, scrap: Math.round((S.scrap + (win ? 260 : 130 * f + 40) * (1 + .3 * (T - 1))) * loot), xp: Math.round((win ? 220 : 60 + 120 * f) * (1 + .2 * (T - 1))),
      caches: S.caches + (win ? 1 + (grade === 'S' ? 1 : 0) : 0), luck: S.st.luck + .05 * (T - 1) + (loot - 1) * .5, hull: h, time: Math.round(S.t), left: 1 - f, stats: S.stats, humans: Object.values(S.human).filter(Boolean).length };
  }
}
function setTimeoutSim(sim, t, f) { (sim.timers = sim.timers || []).push({ t, f }); }
