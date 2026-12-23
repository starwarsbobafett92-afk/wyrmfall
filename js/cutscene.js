// The opening film: played with the real ship, dragon and bridge, one short shot per idea. Any button skips.
import { h, $, fill } from './ui.js';
import { ROLE_INFO, cleanProfile } from './data.js';
import { Sim } from './sim.js';
import { ROSTER, npcProfile } from './npc.js';
import { play, setMood } from './audio.js';
const V = (x, y, z) => ({ x, y, z });
// [seconds, station, title, words]
export const SHOTS = [
  [5, null, 'The Lantern', 'One small ship. Five seats. A lot of empty space.'],
  [5.5, null, 'Then a dragon found it', 'Nobody can beat it alone. Everyone has one job.'],
  [7, 'pilot', 'The Pilot flies', 'Stay out of the red zone. Roll when it gets close.'],
  [7, 'gunner', 'The Gunner shoots', 'Hit the weak spot for triple damage. Someone has to tell you where.'],
  [6.5, 'engineer', 'The Engineer shares the power', 'Boost one department and the others lose some. Fix what breaks.'],
  [6.5, 'comms', 'Comms finds the weak spot', 'Only Comms can see it. Say it out loud.'],
  [6.5, 'captain', 'The Captain sees it coming', 'Choose the course, and warn the crew before each attack.'],
  [6.5, null, 'Then strike together', 'Five stations at once make one giant blast.'],
  [4, null, 'Your ship is waiting', 'You will learn one thing at a time.'],
];
export class Cutscene {
  constructor(app, done) {
    this.app = app; this.done = done; this.i = -1; this.t = 0; this.T = 0; const mine = cleanProfile({}), roles = Object.keys(ROLE_INFO);
    this.crew = roles.map((r, i) => ({ ...npcProfile(ROSTER.find(f => f.likes === r)), name: '', id: i, role: r })); this.cfg = { sector: 'cinder', threat: 1, ship: mine.ship, mods: [] }; this.sim = new Sim({ ...this.cfg, crews: [], humans: {}, lesson: 3 }); const S = this.S = this.sim.S; S.phase = 'fight'; S.d.st = 'prowl'; S.t = 10;
    $('#menu').hidden = true; $('#modal').hidden = true; app.world.battle(this.cfg, this.crew, null); app.world.view = 'chase';
    this.el = $('#film'); fill(this.el, h('div.bars'), this.cap = h('div.cap', { 'aria-live': 'polite' }), h('button.skip', { onclick: () => this.end() }, 'Skip')); this.el.onclick = e => { if (e.target.closest('.skip')) return; this.next(); }; this.el.hidden = false; setMood('hangar'); this.next();
  }
  press(a) { if (['a', 'team', 'chat', 'right', 'next'].includes(a)) this.next(); else if (['b', 'menu'].includes(a)) this.end(); }
  next() {
    if (++this.i >= SHOTS.length) return this.end(); this.t = 0; this.once = {}; const [, r, title, text] = SHOTS[this.i], c = r ? ROLE_INFO[r].color : '#ffdca0', S = this.S, w = this.app.world;
    fill(this.cap, h('div', { style: { '--c': c } }, r ? h('span.ic', {}, ROLE_INFO[r].icon) : null, h('b', {}, title), h('p', {}, text))); S.threat = S.weak = null; S.pow = { eng: 2, shd: 2, wpn: 2, sen: 2 }; S.relay = {}; S.ents = []; S.ship.rollT = 0; w.film = null; w.view = ['engineer', 'comms', 'captain'].includes(r) ? 'bridge' : 'chase'; if (this.i > 0) play('relay');
    if (this.i === 1) { setMood('battle'); play('roar'); w.dpos.set(50, 26, -240); } if (this.i === 0) Object.assign(S.d, { x: 0, y: 40, z: -900 });
  }
  at(k, t, f) { if (this.t >= t && !this.once[k]) { this.once[k] = 1; f(); } }
  ev(e) { this.app.world.event(e); }
  frame(dt) {
    const S = this.S, w = this.app.world, d = S.d, sh = S.ship; this.t += dt; this.T += dt; S.t += dt; d.t += dt; if (this.t >= SHOTS[this.i][0]) { this.next(); if (this.over) return; } const t = this.t, k = Math.min(1, dt * 2), go = (x, y) => { sh.vx = (x - sh.x) * 2.2; sh.vy = (y - sh.y) * 2.2; sh.x += sh.vx * dt; sh.y += sh.vy * dt; };
    const dr = (x, y, z, s = k) => { d.x += (x - d.x) * s; d.y += (y - d.y) * s; d.z += (z - d.z) * s; };
    switch (this.i) {
      case 0: go(Math.sin(t * .8) * 3, 0); w.film = { eye: V(14 - t * 1.2, 3, 12 - t * 5), look: V(0, 0, -4) }; break;
      case 1: dr(0, 5, -52, dt * 1.1); go(0, 0); w.film = { eye: V(-4 + t * .5, 3.4, 13), look: V(0, 4, -40) }; this.at('r', 1.6, () => { play('roar'); this.ev({ k: 'roar' }); }); break;
      case 2: dr(12, 5, -72); if (t < 2.4) S.threat = { a: 'breath', e: 'ember', lane: 'R', t: 2.4 - t, max: 2.4, live: false }; else if (t < 5) { S.threat = { a: 'breath', e: 'ember', lane: 'R', t: 5 - t, max: 2.4, live: true }; this.at('b', 2.4, () => play('breath')); } else S.threat = null; S.relay = { lane: 1 }; go(t < 1.2 ? 8 : -13, t > 4.8 ? 3 : 0); if (t > 1.3 && t < 1.92) { this.at('roll', 1.3, () => play('roll')); sh.rollT = 1.92 - t; sh.rollDir = -1; } else sh.rollT = 0; break;
      case 3: dr(6, 4, -58); go(-3, 0); if (t > 1.8 && t < 6.2 && (this.g = (this.g || 0) - dt) <= 0) { this.g = .15; const p = w.dragon.userData.parts.chest.p; play('shot', S.st.weapon); this.ev({ k: 'shot', p: [p.x + Math.random() - .5, p.y + Math.random() - .5, p.z], hit: 20, weak: true }); } this.at('t', 4, () => { play('torp'); this.ev({ k: 'torp', part: 'chest' }); }); this.at('h', 4.9, () => { play('boom'); this.ev({ k: 'torphit', part: 'chest', weak: true }); }); w.film = { eye: V(-9 + t * .6, 4, 13), look: V(2, 3, -40) }; break;
      case 4: dr(-8, 5, -70); this.at('h', .8, () => { play('hurt'); this.ev({ k: 'hurt', n: 12, hull: true }); }); this.at('f', 2.4, () => play('fix')); this.at('f2', 3.1, () => play('fix')); this.at('o', 4.4, () => { play('over'); S.pow = { eng: 1, shd: 4, wpn: 1, sen: 2 }; }); w.film = { in: 1, eye: V(-.1 + t * .06, 1.9, -1.8), look: V(-2.9, 1.05, .3) }; break;
      case 5: dr(-4, 4, -62); this.at('i', 1.2, () => play('relay')); if (t > 2.2) { this.at('w', 2.2, () => play('weak')); S.weak = { p: 'wingL', t: 5 }; } w.film = t < 2.8 ? { in: 1, eye: V(.1 - t * .06, 1.9, -1.8), look: V(2.9, 1.05, .3) } : { eye: V(4, 4, 8), look: V(-4, 4, -50) }; w.view = t < 2.8 ? 'bridge' : 'chase'; break;
      case 6: dr(0, 4, -74); if (t > 2) { S.threat = { a: 'breath', e: 'ember', lane: 'L', t: 3, max: 4, live: false }; this.at('w', 3.4, () => { S.relay = { lane: 1 }; play('relay'); }); } w.film = { in: 1, eye: V(1.7 - t * .08, 2.2, -.9), look: V(-.1, 1.5, 1.9) }; break;
      case 7: dr(0, 5, -60); go(0, 0); this.at('s', 1.2, () => { play('strike'); this.ev({ k: 'strike', n: 4 }); }); w.film = { eye: V(7, 4, 14), look: V(0, 3, -40) }; break;
      default: dr(60, 30, -260, dt * .8); go(0, 0); w.film = { eye: V(8 - t, 3, 14 + t * 3), look: V(0, 1, -10) };
    }
    w.snap({ ...S, ship: { ...sh }, d: { ...d }, ents: [] });
  }
  end() { if (this.over) return; this.over = true; this.app.cut = null; this.app.world.film = null; this.el.hidden = true; this.el.onclick = null; setMood('hangar'); this.done(); }
}
