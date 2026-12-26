// Headless balance check. In the browser console on the running game:
//   (await import('/tools/balance.js')).run({ sector: 'cinder', threat: 1, n: 20 })
import { Sim } from '../js/sim.js';
import { DEFAULT_SHIP } from '../js/data.js';
export function run({ sector = 'cinder', threat = 1, n = 20, ship = {}, crews = [], mods = [], cap = 900, humans = {}, skill = {}, lesson = 3, voyage = null, mute = false } = {}) {
  const out = { win: 0, time: 0, left: 0, hull: 0, strikes: 0, dodges: 0, taken: 0, stuck: 0, met: 0, ships: 0, stops: 0, fuel: 0, downs: 0 };
  for (let i = 0; i < n; i++) { const s = new Sim({ ship: { ...DEFAULT_SHIP(), ...ship }, crews, sector, threat, mods, humans: { ...humans }, lesson, voyage }); s.skill = skill; if (mute) s.tell = () => {}; while (!['win', 'lose'].includes(s.S.phase) && s.S.t < cap) { s.step(1 / 30); for (const e of s.ev) if (e.k === 'down') out.downs += 1 / n; s.ev.length = 0; } const S = s.S; if (!['win', 'lose'].includes(S.phase)) out.stuck++; if (S.phase === 'win') out.win++; if (S.met) out.met++; out.ships += S.stats.ships / n; out.stops += (S.stop?.n || 0) / n; out.fuel += S.fuel / n; if (!Number.isFinite(S.hull + S.shield + S.d.hp + S.ship.x)) throw new Error('NaN in state'); out.time += S.t / n; out.left += S.d.hp / S.d.max / n; out.hull += S.hull / S.st.hull / n; out.strikes += S.stats.strikes / n; out.dodges += S.stats.dodges / n; out.taken += S.stats.taken / n; }
  for (const k in out) out[k] = Math.round(out[k] * 100) / 100; return out;
}
const kit = (parts, lv) => ({ ...parts, lv: Object.fromEntries(Object.values(parts).map(k => [k, lv])) });
export const MID = kit({ frame: 'fr_halberd', engine: 'en_quad', weapon: 'wp_lance', heavy: 'hv_cluster', shield: 'sh_plate', sensor: 'sn_mast', core: 'co_tac', reactor: 'rx_twin' }, 2);
export const TOP = kit({ frame: 'fr_wyrmbone', engine: 'en_comet', weapon: 'wp_sun', heavy: 'hv_nova', shield: 'sh_mirror', sensor: 'sn_halo', core: 'co_link', reactor: 'rx_star' }, 3);
// Win rates for an all-bot crew with a starter, middling and best ship.
export function table(n = 20) {
  const rows = [], f = (name, o) => { const r = run({ n, ...o }); rows.push(`${name}: win ${Math.round(r.win / n * 100)}% time ${Math.round(r.time)}s left ${r.left} hull ${r.hull} taken ${r.taken} strikes ${r.strikes} stuck ${r.stuck}`); };
  for (const sector of ['cinder', 'umbral', 'rime', 'tempest', 'ossuary', 'solar']) f('starter ' + sector, { sector }); f('starter cinder T3', { threat: 3 });
  for (const sector of ['rime', 'ossuary', 'solar']) f('mid ' + sector, { sector, ship: MID }); for (const threat of [1, 5, 10]) f('top solar T' + threat, { sector: 'solar', threat, ship: TOP }); return rows.join('\n');
}
// How single ship fights go for an all-bot crew.
export function duel(kind, { n = 20, lesson = 3, threat = 1, humans = {}, ship = {}, mute = false } = {}) {
  const o = { win: 0, fled: 0, dead: 0, time: 0, hull: 0, fires: 0, holes: 0, board: 0, downs: 0, roomdown: 0, hits: {} };
  for (let i = 0; i < n; i++) { const s = new Sim({ ship: { ...DEFAULT_SHIP(), ...ship }, crews: [], sector: 'cinder', threat, humans: { ...humans }, lesson, voyage: { regions: ['cinder'] } }); if (mute) s.tell = () => {}; s.meet(kind); while (s.S.foe && s.S.phase !== 'lose' && s.S.t < 400) { s.step(1 / 30); for (const e of s.ev) { if (e.k === 'foeend') o[e.how === 'dead' ? 'win' : 'fled']++; if (e.k === 'fire') o.fires += 1 / n; if (e.k === 'breach') o.holes += 1 / n; if (e.k === 'intruder') o.board += 1 / n; if (e.k === 'down') o.downs += 1 / n; if (e.k === 'roomdown') o.roomdown += 1 / n; if (e.k === 'hurt') o.hits[e.why] = (o.hits[e.why] || 0) + 1 / n; } s.ev.length = 0; } if (s.S.phase === 'lose') o.dead++; o.time += s.S.t / n; o.hull += s.S.hull / s.S.st.hull / n; }
  return JSON.stringify(o, (k, v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v);
}
