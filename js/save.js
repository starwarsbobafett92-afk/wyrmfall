// Progress lives in this browser's localStorage. Export/import codes move it between devices.
import { ITEMS, BY_ID, STARTERS, SLOTS, SETS, RARITY, RAR_ORDER, SECTORS, SECTOR, DEFAULT_SHIP, DEFAULT_CREW, FEATS, xpFor, cleanText, ROLES } from './data.js';
const KEY = 'wyrmfall.save.v1';
const fresh = () => ({ v: 1, name: 'Cadet ' + (100 + Math.floor(Math.random() * 900)), scrap: 300, dust: 0, caches: 1, xp: 0, level: 0, items: Object.fromEntries(STARTERS.map(i => [i, 1])), fresh: [],
  ship: DEFAULT_SHIP(), crew: DEFAULT_CREW(), beaten: {}, met: {}, feats: {}, roles: {}, pity: 0, runs: 0, wins: 0, best: {}, daily: '', opts: { full: false, vol: .7, music: .5, bloom: true, shake: true, quality: 1 }, seenHelp: {}, lesson: 0, fund: 300, seenIntro: 0 });
const num = (v, d = 0) => Number.isFinite(+v) ? Math.max(0, +v) : d;
function normalise(o) {
  const s = Object.assign(fresh(), o && typeof o === 'object' ? o : {}), f = fresh();
  s.name = cleanText(s.name, 16, f.name); for (const k of ['scrap', 'dust', 'caches', 'xp', 'level', 'pity', 'runs', 'wins', 'lesson', 'fund', 'seenIntro']) s[k] = Math.floor(num(s[k]));
  s.items = Object.fromEntries(Object.entries(s.items || {}).filter(([k]) => Object.hasOwn(BY_ID, k)).map(([k, v]) => [k, Math.min(3, Math.max(1, Math.floor(num(v, 1))))]));
  for (const i of STARTERS) s.items[i] ||= 1;
  s.ship = Object.assign(f.ship, s.ship); if (s.ship.ram) { s.ship.strike = s.ship.ram; delete s.ship.ram; } // older saves
  s.crew = Object.assign(f.crew, s.crew); delete s.crew.blade; s.opts = Object.assign(f.opts, s.opts);
  for (const k of ['beaten', 'met', 'feats', 'roles', 'best', 'seenHelp']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
  for (const k in s.beaten) s.met[k] = 1; s.fresh = Array.isArray(s.fresh) ? s.fresh.filter(i => s.items[i]) : [];
  for (const slot in SLOTS) if (!s.items[s.ship[slot]]) s.ship[slot] = f.ship[slot];
  return s;
}
let data; try { data = normalise(JSON.parse(localStorage.getItem(KEY))); } catch { data = fresh(); }
export const save = data;
export function store() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode: play on without saving */ } }
export const owns = id => !!save.items[id];
export const level = id => save.items[id] || 0;
export const ownedCount = () => Object.keys(save.items).length;
export const setsDone = () => Object.keys(SETS).filter(s => ITEMS.filter(i => i.set === s).every(i => owns(i.id)));
export function profile() {
  const lv = {}; for (const slot in SLOTS) lv[save.ship[slot]] = level(save.ship[slot]) || 1;
  return { name: save.name, level: save.level, ship: { ...save.ship, lv, trophies: Object.keys(save.beaten) }, crew: save.crew, sets: setsDone(), owned: Object.fromEntries(Object.entries(save.items).filter(([k]) => BY_ID[k].cat === 'module')) };
}
export function exportCode() { return btoa(unescape(encodeURIComponent(JSON.stringify(save)))); }
export function importCode(c) { const o = JSON.parse(decodeURIComponent(escape(atob(c.trim())))); if (o?.v !== 1) throw new Error('bad'); const n = normalise(o); for (const k in save) delete save[k]; Object.assign(save, n); store(); }
export function wipe() { const n = fresh(); for (const k in save) delete save[k]; Object.assign(save, n); store(); }

export function grant(id) {
  const it = BY_ID[id]; if (owns(id)) { const d = RARITY[it.rar].dust; save.dust += d; return { it, dupe: d }; }
  save.items[id] = 1; save.fresh.push(id); return { it, dupe: 0 };
}
// One salvage cache: luck shifts weight to better tiers, and a rare-or-better is guaranteed at least every 6th cache.
export function openCache(luck = 0, sector = null) {
  if (save.caches < 1) return null; save.caches--;
  const w = RAR_ORDER.map((r, i) => RARITY[r].w * (1 + luck * i * .8)); let pick;
  if (save.pity >= 5) { w[0] = w[1] = 0; }
  let x = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) { pick = RAR_ORDER[i]; break; } }
  pick ||= 'common'; save.pity = RAR_ORDER.indexOf(pick) >= 2 ? 0 : save.pity + 1;
  let pool = ITEMS.filter(i => i.rar === pick && !STARTERS.includes(i.id));
  if (sector) { const local = pool.filter(i => i.set === SECTOR[sector].set); if (local.length && Math.random() < .35) pool = local; }
  const missing = pool.filter(i => !owns(i.id)); if (missing.length && Math.random() < .65) pool = missing;
  const got = grant(pool[Math.floor(Math.random() * pool.length)].id); checkFeats(); store(); return got;
}
export function craft(id) { const c = RARITY[BY_ID[id].rar].craft; if (owns(id) || save.dust < c) return false; save.dust -= c; grant(id); checkFeats(); store(); return true; }


// New players meet the game in four steps, one per finished voyage. A setting shows everything at once.
export const lesson = () => save.opts.full ? 3 : Math.min(3, save.lesson);
export function fitUpgrade(o) { if (BY_ID[o?.id]?.cat !== 'module') return; save.items[o.id] = Math.max(level(o.id), Math.min(3, Math.max(1, o.lv | 0))); save.ship[BY_ID[o.id].slot] = o.id; checkFeats(); store(); }

export const today = () => new Date().toISOString().slice(0, 10);
export function dailyHunt() {
  let h = 7; for (const c of today()) h = (h * 31 + c.charCodeAt(0)) >>> 0; const open = SECTORS.filter((_, i) => unlocked(i)); const mods = ['dense', 'rage', 'thin', 'brood', 'fog'];
  return { sector: open[h % open.length].id, threat: Math.min(3, maxThreat(open[h % open.length].id)), mods: [mods[(h >> 3) % 5], mods[(h >> 6) % 5]].filter((m, i, a) => a.indexOf(m) === i), done: save.daily === today() };
}
// Shop stock changes daily and is the same all day.
export function shopStock() {
  let h = 99; for (const c of today()) h = (h * 33 + c.charCodeAt(0)) >>> 0; const pool = ITEMS.filter(i => !STARTERS.includes(i.id) && i.cat !== 'module' && i.rar !== 'legendary'), out = [];
  while (out.length < 6) { h = (h * 1103515245 + 12345) >>> 0; const it = pool[(h >> 8) % pool.length]; if (!out.includes(it)) out.push(it); } return out;
}
export function buy(id) { const p = RARITY[BY_ID[id].rar].price; if (owns(id) || save.scrap < p || !shopStock().some(i => i.id === id)) return false; save.scrap -= p; grant(id); checkFeats(); store(); return true; }
export const unlocked = i => i === 0 || !!save.beaten[SECTORS[i - 1].id];
export const topThreat = () => Math.min(10, Math.max(0, ...Object.values(save.beaten).map(Number)) + 1);
export const maxThreat = id => Math.min(10, (save.beaten[id] || 0) + 1);

export let newFeats = [];
function feat(id, ok = true) { if (ok && !save.feats[id]) { save.feats[id] = 1; const f = FEATS.find(x => x.id === id); save.scrap += f.scrap; newFeats.push(f); } }
export function checkFeats() { feat('collector', ownedCount() - STARTERS.length >= 40); feat('hoarder', ownedCount() - STARTERS.length >= 90); feat('set', setsDone().length > 0); }
export function takeFeats() { const f = newFeats; newFeats = []; return f; }
export function applyRewards(r, role) {
  save.runs++; if (r.met) save.met[r.sector] = 1; save.lesson = Math.min(3, save.lesson + 1); save.scrap += r.scrap; save.caches += r.caches; save.xp += r.xp; let ups = 0;
  while (save.xp >= xpFor(save.level)) { save.xp -= xpFor(save.level); save.level++; save.caches++; ups++; }
  save.roles[role] ||= { runs: 0, wins: 0 }; save.roles[role].runs++;
  if (r.win) {
    save.wins++; save.roles[role].wins++; save.beaten[r.sector] = Math.max(save.beaten[r.sector] || 0, r.threat);
    const b = save.best[r.sector]; if (!b || r.time < b) save.best[r.sector] = r.time;
    if (r.daily && save.daily !== today()) { save.daily = today(); save.caches += 2; r.dailyBonus = 2; }
    feat('slayer'); feat('crew', r.humans > 1); feat('full', r.humans > 3); feat('untouched', r.hull > .9); feat('close', r.hull < .15); feat('threat5', r.threat >= 5);
    feat('all6', SECTORS.every(s => save.beaten[s.id])); feat('allroles', ROLES.every(x => save.roles[x]?.wins));
  }
  feat('first'); feat('strike3', r.stats.strikes >= 3); checkFeats(); store(); return ups;
}
