// Crew votes: the crew shares one fund and decides together what to bolt onto the ship.
import { ITEMS, BY_ID, RARITY, RAR_ORDER, SLOTS, upgradeCost } from './data.js';
export const VOTE_TIME = 30, SAVE = -1;
const LIKES = { pilot: ['engine', 'frame'], gunner: ['weapon', 'heavy'], shields: ['shield', 'frame'], engineer: ['reactor', 'frame'], comms: ['sensor'], captain: ['core', 'frame'] };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Everything the fund could buy for this ship: better marks of fitted parts, or new parts not owned yet.
function options(ship, owned) {
  const out = []; for (const slot in SLOTS) {
    const id = ship[slot], lv = ship.lv?.[id] || 1, now = RAR_ORDER.indexOf(BY_ID[id].rar); if (lv < 3) out.push({ id, slot, lv: lv + 1, from: lv, cost: upgradeCost(id, lv) });
    for (const i of ITEMS) if (i.slot === slot && !owned[i.id] && i.id !== id && RAR_ORDER.indexOf(i.rar) > now) out.push({ id: i.id, slot, lv: 1, from: 0, cost: RARITY[i.rar].price });
  } return out;
}
export const cheapest = (ship, owned = {}) => Math.min(...options(ship, owned).map(o => o.cost));
export function makeOffers(ship, owned, fund) { const out = []; for (const o of shuffle(options(ship, owned).filter(o => o.cost <= fund))) if (out.length < 3 && !out.some(x => x.slot === o.slot)) out.push(o); return out; }
export function npcPick(role, offers) { const i = offers.findIndex(o => LIKES[role].includes(o.slot)); return i >= 0 ? i : Math.floor(Math.random() * offers.length); }
// Most votes wins. A tie goes to the captain's choice, then to chance.
export function tally(votes, n, captain) {
  const c = {}; for (const v of Object.values(votes)) c[v] = (c[v] || 0) + 1; const top = Math.max(0, ...Object.values(c)); if (!top) return SAVE; const tied = Object.keys(c).filter(k => c[k] === top).map(Number).filter(k => k >= SAVE && k < n);
  return tied.length === 1 ? tied[0] : tied.includes(votes[captain]) ? votes[captain] : tied[Math.floor(Math.random() * tied.length)];
}
