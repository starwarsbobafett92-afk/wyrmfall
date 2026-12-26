// All game content lives here: ship modules, relics, cosmetics, dragons, sectors.
// Stats are additive bonuses on top of BASE (see computeStats at the bottom).

export const ROLES = ['pilot', 'gunner', 'shields', 'engineer', 'comms', 'captain'];
export const ROLE_INFO = {
  pilot:    { name: 'Pilot',       key: '1', icon: '◈', color: '#5ad1ff', blurb: 'Fly the ship. Only you can see the salvage drifting past.' },
  gunner:   { name: 'Gunner',      key: '2', icon: '✛', color: '#ff7a5a', blurb: 'Work the guns. Every enemy hides its rooms in different places, so ask where to aim.' },
  shields:  { name: 'Shields',     key: '3', icon: '◎', color: '#58e6c0', blurb: 'Run the shield room. Brace stops anything, but only for a second.' },
  engineer: { name: 'Engineer',    key: '4', icon: '⌁', color: '#ffd05a', blurb: 'Keep every room alive. Power and spare parts will not stretch to all of them.' },
  comms:    { name: 'Comms',       key: '5', icon: '≋', color: '#d59bff', blurb: 'Work the scanner. What you learn stays with you until you say it.' },
  captain:  { name: 'Captain',     key: '6', icon: '✦', color: '#9dff8a', blurb: 'Read the star chart and give the orders. Only you see attacks coming.' },
};
// What each station does with the shared controls: [control, what it does, the lesson that adds it].
export const CONTROLS = {
  pilot:    [['move', 'Fly the ship', 0], ['a', 'Roll. Nothing can hit you while rolling', 0]],
  gunner:   [['move', 'Aim, or use the mouse', 0], ['a', 'Shoot, or left click', 0], ['b', 'Torpedo, or right click. Big damage', 1]],
  shields:  [['a', 'Brace: nothing gets through for a second', 0], ['lr', 'Change the shield colour to match the attack', 1]],
  engineer: [['lr', 'Pick a room', 0], ['ud', 'Add or remove its power. Four bars wears it out', 0], ['a', 'Hold to put out a fire, or fix the room with a spare part', 0], ['b', 'Open the room to space. Fires and boarders die, and so does the air', 1]],
  comms:    [['move', 'Match your wave to the gold wave', 0], ['a', 'Lock in the reading. A sloppy match gives a wrong answer', 0], ['move', 'Copy the dragon’s tune to stop its roar', 3]],
  captain:  [['lr', 'Pick a course, a purchase or an answer', 0], ['a', 'Confirm. On the lookout page, sound the horn', 0], ['ud', 'Turn the page: lookout, star chart, shop', 0], ['b', 'Call for help when the bar is full', 1]],
};
export const LESSONS = [
  { title: 'First voyage', text: 'Cross a short stretch of space. Other ships want your cargo, and rooms that are hit can catch fire.' },
  { title: 'Further out', text: 'Torpedoes go through shields. So do theirs. Hull breaches let the air out, and shield colours now matter.' },
  { title: 'Working together', text: 'Enemies can board you. A full Crew Strike bar fires a giant blast.' },
  { title: 'Deep space', text: 'Longer charts, ion guns and beams. Dragons can roar, grab the ship and charge up a nova.' },
];
// Places a voyage can stop at. The Captain only gets the hint; Comms can scan for the truth.
export const PLACES = {
  quiet: { name: 'Quiet space',    hint: 'A warm glow',      text: 'Rocks drift past' },
  ship:  { name: 'Hostile ship',   hint: 'Engine lights',    text: 'Somebody is waiting here' },
  shop:  { name: 'Trading post',   hint: 'Engine lights',    text: 'Fuel, parts and repairs' },
  rocks: { name: 'Asteroid field', hint: 'Drifting shapes',  text: 'Dodge the rocks' },
  wreck: { name: 'Old wreck',      hint: 'Drifting shapes',  text: 'Salvage everywhere' },
  nest:  { name: 'Whelp nest',     hint: 'Strange noises',   text: 'Small dragons attack' },
  storm: { name: 'Ion storm',      hint: 'Strange noises',   text: 'Lightning breaks ship parts' },
  haven: { name: 'Safe harbour',   hint: 'A warm glow',      text: 'The hull repairs itself' },
  lair:  { name: 'The way out',    hint: 'The way out',      text: 'Something huge is waiting here' },
};
// The ship from above, nose to the right: [x, y, width, height] on a 10 by 5 grid, which seat works there, and the rooms next door.
export const ROOMS = {
  eng:  { name: 'Engines',      at: [0, 1.5, 2, 2],  role: 'engineer', by: ['oxy', 'med'] },
  oxy:  { name: 'Life support', at: [2, .5, 2, 1.5], role: null,       by: ['eng', 'wpn'] },
  med:  { name: 'Medbay',       at: [2, 3, 2, 1.5],  role: null,       by: ['eng', 'shd'] },
  wpn:  { name: 'Guns',         at: [4, 0, 2, 2],    role: 'gunner',   by: ['oxy', 'sen'] },
  shd:  { name: 'Shields',      at: [4, 3, 2, 2],    role: 'shields',  by: ['med', 'cmd'] },
  sen:  { name: 'Scanner',      at: [6, .5, 2, 1.5], role: 'comms',    by: ['wpn', 'helm'] },
  cmd:  { name: 'Command',      at: [6, 3, 2, 1.5],  role: 'captain',  by: ['shd', 'helm'] },
  helm: { name: 'Helm',         at: [8, 1.5, 2, 2],  role: 'pilot',    by: ['sen', 'cmd'] },
};
export const ROOM_OF = Object.fromEntries(Object.entries(ROOMS).filter(([, r]) => r.role).map(([k, r]) => [r.role, k]));
// Enemy ships. hull and shield are multiples of the usual size; atk is what they do besides shooting.
export const FOES = {
  reaver: { name: 'Reaver cutter', hull: .9,  shield: .5,  atk: ['volley', 'board', 'volley'],  frame: 'fr_sparrow', paint: ['#5a2420', '#2a2326', '#ff7a3a'], weapon: 'wp_flak', glow: '#ff7a3a' },
  toll:   { name: 'Toll barge',    hull: 1.35, shield: .7, atk: ['missile', 'volley', 'missile'], frame: 'fr_halberd', paint: ['#59603a', '#33352a', '#ffd05a'], weapon: 'wp_rail', glow: '#ffd05a' },
  choir:  { name: 'Choir spire',   hull: .85, shield: 1.3, atk: ['beam', 'ion', 'volley'],       frame: 'fr_mantle', paint: ['#3c3560', '#251f3d', '#9fd8ff'], weapon: 'wp_arc', glow: '#9fd8ff' },
};
export const FOE_ROOM = { wpn: 'Guns', shd: 'Shields', eng: 'Engines', helm: 'Helm', cargo: 'Cargo' };
export const FOE_AT = { head: 'Bow', chest: 'Middle', wingL: 'Top', wingR: 'Underside', tail: 'Stern' };
export const GOODS = { hull: { name: 'Hull repair', text: '+20% hull' }, fuel: { name: 'Fuel', text: '+1 jump' }, parts: { name: 'Spare parts', text: '+2 parts' }, torps: { name: 'Torpedoes', text: '+2 torpedoes' } };
// Who a character was before joining: a head start in one skill and a knack that helps with some decisions.
export const SKILLS = {
  fly:     { name: 'Flying',      role: 'pilot',    text: 'Faster ship, quicker rolls' },
  guns:    { name: 'Gunnery',     role: 'gunner',   text: 'Guns heat up more slowly' },
  ward:    { name: 'Shielding',   role: 'shields',  text: 'Brace holds longer' },
  tech:    { name: 'Engineering', role: 'engineer', text: 'Each spare part repairs more' },
  signals: { name: 'Signals',     role: 'comms',    text: 'The scanner forgives more' },
  command: { name: 'Command',     role: 'captain',  text: 'Sees attacks sooner' },
};
export const ORIGINS = {
  smuggler: { name: 'Smuggler',        skill: 'fly',     text: 'You know every quiet route and most of the bribes.' },
  hunter:   { name: 'Whelp hunter',    skill: 'guns',    text: 'You grew up shooting things that breathe fire.' },
  warden:   { name: 'Gate warden',     skill: 'ward',    text: 'You held a door once. Nobody else was left to.' },
  salvager: { name: 'Salvager',        skill: 'tech',    text: 'You can take a wreck apart with one spanner.' },
  listener: { name: 'Deep listener',   skill: 'signals', text: 'You spent ten years alone with a radio.' },
  exile:    { name: 'Exiled officer',  skill: 'command', text: 'You gave one bad order. You remember all of it.' },
};
export const MAX_RANK = 5;
export const skillPoints = level => level + 2;
export const ranks = c => Object.fromEntries(Object.keys(SKILLS).map(k => [k, Math.min(MAX_RANK, (c?.skills?.[k] || 0) + (ORIGINS[c?.origin]?.skill === k ? 1 : 0))]));
// How a character looks. Every option is free.
export const LOOKS = {
  kind:  { name: 'People', opts: [['human', 'Human'], ['tusk', 'Tusker'], ['fin', 'Finfolk'], ['droid', 'Android']] },
  skin:  { name: 'Skin', colors: ['#f0c9a4', '#d9a57c', '#c49a78', '#9a6a48', '#6b452e', '#46301f', '#6fa58b', '#7f86c9', '#b9c3cc'] },
  hair:  { name: 'Hair', opts: [['short', 'Short'], ['none', 'Shaved'], ['long', 'Long'], ['bun', 'Bun'], ['mohawk', 'Mohawk'], ['curls', 'Curls']] },
  hairc: { name: 'Hair colour', colors: ['#3a2a20', '#15131a', '#8a5a2c', '#d8b25a', '#b8432a', '#c9ccd2', '#3f7fb8', '#8d4fb0', '#4f9a5a'] },
  face:  { name: 'Face', opts: [['plain', 'Plain'], ['beard', 'Beard'], ['scar', 'Scar'], ['paint', 'War paint'], ['patch', 'Eye patch'], ['goggles', 'Goggles']] },
  build: { name: 'Build', opts: [['slim', 'Slim'], ['mid', 'Average'], ['broad', 'Broad'], ['small', 'Small']] },
};
export const DEFAULT_LOOK = () => ({ kind: 'human', skin: '#c49a78', hair: 'short', hairc: '#3a2a20', face: 'plain', build: 'mid' });
// Choices that come up while exploring. Comms hears the message, the Captain only sees the answers.
// Each answer: [label, skill that helps, how hard, what happens if it works, what happens if it does not].
const T = (id, heard, ...a) => ({ id, heard, a });
export const TALES = [
  T('distress', 'A child’s voice: “Our engine is dead. Please hurry.” The signal repeats every nine seconds exactly.', ['Go and help', 'signals', 11, ['The family is real. They give you their spare parts.', { parts: 3 }], ['It was a recording. Whelps pour out of the hull.', { whelps: 5 }]], ['Keep flying', 'command', 5, ['You will never know.', {}], ['You will never know. The crew is quiet for a while.', { sync: -40 }]]),
  T('toll', 'A rough voice: “Nice ship. Leaving costs scrap. Staying costs more.” You hear three engines.', ['Pay them', 'command', 6, ['They let you pass, and sell you a tip.', { scrap: -40, jump: 40 }], ['They take the money and shoot anyway.', { scrap: -60, hull: -.12 }]], ['Run for it', 'fly', 13, ['You lose them in the dust.', { jump: 50 }], ['They hit the engines on the way out.', { sys: 'eng', dmg: 55 }]]),
  T('trader', 'A cheerful voice: “Fresh torpedoes, slightly used!” Something is ticking behind him.', ['Buy some', 'guns', 9, ['Good stock at a fair price.', { scrap: -30, torps: 3 }], ['One goes off in the loading bay.', { sys: 'wpn', dmg: 60 }]], ['Say no', 'command', 3, ['He shrugs and drifts off.', {}], ['He curses your ship at length.', {}]]),
  T('beacon', 'An old Watch beacon: “Do not wake it. Do not wake it.” Under the words, very slow breathing.', ['Search the beacon', 'tech', 12, ['There is a sealed crate inside.', { cache: 1 }], ['The breathing stops. Then engines start.', { ambush: 1 }]], ['Leave it alone', 'command', 2, ['You drift away with the lights off.', {}], ['You drift away with the lights off.', {}]]),
  T('mutiny', 'A tired voice: “We locked our captain in the hold. Take her or she goes out of the door.” Someone is laughing.', ['Take her aboard', 'command', 10, ['She knows these ships. She fixes yours.', { heal: 45 }], ['She was right to be locked up.', { sys: 'sen', dmg: 60, parts: -1 }]], ['Not our problem', 'signals', 4, ['The channel goes dead.', {}], ['They sell your position to a gunship.', { ambush: 1 }]]),
  T('choir', 'Dozens of voices singing one note. Your instruments all lean towards it.', ['Follow the song', 'signals', 13, ['It leads to a quiet place where the hull mends itself.', { hull: .25 }], ['It was a lure. A ship decloaks.', { ambush: 1 }]], ['Turn the radio off', 'tech', 6, ['Silence. Then the stars look normal again.', {}], ['The song has already burned out the scanner.', { sys: 'sen', dmg: 50 }]]),
  T('derelict', 'No voice, only a door opening and closing. The ship’s name matches yours.', ['Strip it for parts', 'tech', 10, ['Everything fits perfectly. Nobody likes that.', { parts: 3 }], ['The door closes behind the salvage arm.', { parts: -2, sys: 'shd', dmg: 40 }]], ['Fire on it', 'guns', 8, ['It burns for a long time.', { scrap: 60 }], ['The blast catches you too.', { hull: -.15 }]]),
  T('yield', 'Their captain, breathing hard: “Enough! Take the hold and let us go.” Behind the voice, tools are hammering.', ['Accept', 'command', 8, ['They dump their cargo and limp away.', { scrap: 45, parts: 1, end: 1 }], ['They were only buying time to repair.', { rally: 1 }]], ['Finish them', 'guns', 1, ['The channel closes.', {}], ['The channel closes.', {}]]),
  T('refugees', 'Many voices at once. One says: “It is behind us. Can you slow it down?”', ['Stand and wait for it', 'guns', 9, ['They hand over all their torpedoes before they go.', { torps: 4, ambush: 1 }], ['They were not exaggerating. A warship is right behind them.', { ambush: 1 }]], ['Escort them out', 'fly', 11, ['They share what they have.', { parts: 2, scrap: 40 }], ['You take the hits meant for them.', { hull: -.18 }]]),
];
export const PART_NAME = { head: 'HEAD', chest: 'CHEST', wingL: 'LEFT WING', wingR: 'RIGHT WING', tail: 'TAIL' };

export const RARITY = {
  common:    { name: 'Common',    color: '#a9b8c6', w: 46, dust: 5,   craft: 40,  price: 250 },
  uncommon:  { name: 'Uncommon',  color: '#62d98b', w: 29, dust: 12,  craft: 90,  price: 600 },
  rare:      { name: 'Rare',      color: '#55a8ff', w: 16, dust: 30,  craft: 200, price: 1400 },
  epic:      { name: 'Epic',      color: '#c47bff', w: 7,  dust: 75,  craft: 450, price: 3200 },
  legendary: { name: 'Legendary', color: '#ffb23e', w: 2,  dust: 200, craft: 1000, price: 7500 },
};
export const RAR_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

export const ELEMENTS = {
  ember: { name: 'Orange', color: '#ff6a2a', glyph: '▲' },
  void:  { name: 'Purple', color: '#b05cff', glyph: '●' },
  storm: { name: 'Blue',  color: '#4fe3ff', glyph: '◆' },
};
export const SYSTEMS = {
  eng: { name: 'Engines', hint: 'Rolls and jumps recharge faster' },
  shd: { name: 'Shields', hint: 'Shields refill faster' },
  wpn: { name: 'Guns', hint: 'Cool faster, hit harder' },
  sen: { name: 'Scanner', hint: 'Easier scans, earlier warnings' },
  oxy: { name: 'Life support', hint: 'Makes the air' },
  med: { name: 'Medbay', hint: 'Heals the crew' },
};

const ITEMS_LIST = [];
const add = (cat, rows) => rows.forEach(r => ITEMS_LIST.push({ cat, ...r }));

// ---------- SHIP MODULES: each changes stats AND the 3D model / bridge ----------
export const SLOTS = {
  frame:   'Hull', engine: 'Engines', weapon: 'Guns', heavy: 'Torpedoes',
  shield:  'Shields', sensor: 'Scanner', core: 'Captain’s seat', reactor: 'Reactor',
};
export const SLOT_HELP = {
  frame: 'How much damage the ship can take', engine: 'How fast the ship flies and rolls', weapon: 'How hard the guns hit', heavy: 'How big the torpedo blasts are',
  shield: 'How much the shields can soak up', sensor: 'How clear the scanner is', core: 'How soon the captain can call for help', reactor: 'How much power there is to share',
};
const mod = (slot, rows) => rows.forEach(r => ITEMS_LIST.push({ cat: 'module', slot, ...r }));
mod('frame', [
  { id: 'fr_lantern', name: 'Lantern Corvette',   rar: 'common',   s: { hull: 0 }, desc: 'Academy patrol hull. Balanced and forgiving.' },
  { id: 'fr_halberd', name: 'Halberd Wedge',      rar: 'uncommon', s: { hull: 35, speed: -.06, dmg: .06 }, desc: 'Armoured arrowhead. Slower, much tougher.' },
  { id: 'fr_sparrow', name: 'Sparrow Interceptor',rar: 'rare',     s: { hull: -12, speed: .24, roll: .25 }, desc: 'Split-wing racer that dodges like a rumour.' },
  { id: 'fr_mantle',  name: 'Mantle Cruiser',     rar: 'epic',     s: { hull: 30, shield: 30, pips: 1 }, desc: 'Ring-hulled cruiser with room for a bigger reactor.' },
  { id: 'fr_wyrmbone',name: 'Wyrmbone Reliquary', rar: 'legendary',s: { hull: 45, shield: 20, dmg: .14, sync: .15 }, desc: 'Grown from a dead dragon. It still flinches at roars.' },
]);
mod('engine', [
  { id: 'en_twin',   name: 'Twin Ion Drive',   rar: 'common',   s: { speed: 0 }, desc: 'Two honest nozzles.' },
  { id: 'en_quad',   name: 'Quad Burners',     rar: 'uncommon', s: { speed: .12 }, desc: 'Four engines, four times the paperwork.' },
  { id: 'en_vector', name: 'Vector Vanes',     rar: 'rare',     s: { speed: .1, roll: .45 }, desc: 'Gimballed fins recharge the barrel roll quickly.' },
  { id: 'en_plasma', name: 'Plasma Torch',     rar: 'epic',     s: { speed: .26, roll: .1 }, desc: 'One enormous flame.' },
  { id: 'en_comet',  name: 'Comet Heart',      rar: 'legendary',s: { speed: .3, roll: .4, salvage: 1.5 }, desc: 'A captured comet pulls salvage along in its wake.' },
]);
mod('weapon', [
  { id: 'wp_pulse',  name: 'Pulse Cannons',  rar: 'common',   w: { rate: 6,   dmg: 10, heat: 4.2, assist: 1 }, s: {}, desc: 'Reliable bolts. Easy to keep cool.' },
  { id: 'wp_flak',   name: 'Flak Battery',   rar: 'uncommon', w: { rate: 2.6, dmg: 25, heat: 9,  assist: 2.4, splash: 9 }, s: {}, desc: 'Huge bursts that shred swarms and fireballs.' },
  { id: 'wp_lance',  name: 'Beam Lance',     rar: 'rare',     w: { rate: 12,  dmg: 6.6, heat: 2.9, assist: 1.1, beam: 1 }, s: {}, desc: 'A continuous cutting beam.' },
  { id: 'wp_rail',   name: 'Rail Driver',    rar: 'rare',     w: { rate: 1.3, dmg: 62, heat: 17, assist: .9 }, s: { crit: .3 }, desc: 'Slow and brutal. Made for weak points.' },
  { id: 'wp_arc',    name: 'Arc Caster',     rar: 'epic',     w: { rate: 5,   dmg: 15, heat: 5, assist: 1.6, chain: 3 }, s: {}, desc: 'Lightning that jumps between targets.' },
  { id: 'wp_sun',    name: 'Sunforge Array', rar: 'legendary',w: { rate: 8,   dmg: 12.5, heat: 3.4, assist: 1.5, splash: 5 }, s: { crit: .2 }, desc: 'Fires small, angry suns.' },
]);
mod('heavy', [
  { id: 'hv_std',    name: 'Javelin Torpedoes', rar: 'common',   s: { torp: 0 }, desc: 'Lock, launch, look away.' },
  { id: 'hv_cluster',name: 'Cluster Racks',     rar: 'uncommon', s: { torpMax: 2, torp: -.1 }, desc: 'More tubes, slightly smaller bangs.' },
  { id: 'hv_grav',   name: 'Gravity Mauls',     rar: 'rare',     s: { torp: .35 }, desc: 'Collapses a little space around the target.' },
  { id: 'hv_nova',   name: 'Nova Spears',       rar: 'legendary',s: { torp: .7, torpMax: 1 }, desc: 'Strictly banned in eleven systems.' },
]);
mod('shield', [
  { id: 'sh_basic', name: 'Bubble Emitter', rar: 'common',   s: { shield: 0 }, desc: 'Standard Academy shielding.' },
  { id: 'sh_plate', name: 'Layered Plates', rar: 'uncommon', s: { shield: 28 }, desc: 'Hexagonal plates orbit the hull.' },
  { id: 'sh_flux',  name: 'Flux Weave',     rar: 'rare',     s: { shield: 12, regen: 2.4 }, desc: 'Regenerates fast between hits.' },
  { id: 'sh_mirror',name: 'Mirror Aegis',   rar: 'epic',     s: { shield: 34, res: .1 }, desc: 'Sheds a share of every blow.' },
]);
mod('sensor', [
  { id: 'sn_dish',  name: 'Dish Array',     rar: 'common',   s: { scan: 0 }, desc: 'It turns. That is most of what it does.' },
  { id: 'sn_mast',  name: 'Whisper Mast',   rar: 'uncommon', s: { scan: .15, warn: .5 }, desc: 'Hears a dragon breathe in.' },
  { id: 'sn_orb',   name: 'Oracle Orb',     rar: 'rare',     s: { scan: .35, warn: .7 }, desc: 'Floating lens with uncanny timing.' },
  { id: 'sn_halo',  name: 'Halo Spire',     rar: 'epic',     s: { scan: .4, warn: 1, luck: .12 }, desc: 'Finds secrets as well as threats.' },
]);
mod('core', [
  { id: 'co_basic', name: 'Officer\'s Seat',  rar: 'common',   s: {}, desc: 'One chair and a lot of responsibility.' },
  { id: 'co_tac',   name: 'Tactical Table',   rar: 'uncommon', s: { warn: .8, resolve: .1 }, desc: 'Adds a holo-table to the bridge. Longer warnings.' },
  { id: 'co_choir', name: 'Choir Resonator',  rar: 'rare',     s: { song: 1, resolve: .15 }, desc: 'Crystal pipes. Roar tunes are one note shorter.' },
  { id: 'co_link',  name: 'Crewlink Nexus',   rar: 'epic',     s: { sync: .3, resolve: .15 }, desc: 'Light threads join every station. The Crew Strike bar fills faster.' },
]);
mod('reactor', [
  { id: 'rx_core',  name: 'Fusion Core',      rar: 'common',   s: {}, desc: 'Steady and simple.' },
  { id: 'rx_twin',  name: 'Twin Core',        rar: 'uncommon', s: { pips: 1 }, desc: 'A second core gives the crew more power to share.' },
  { id: 'rx_cryo',  name: 'Cryo Stack',       rar: 'rare',     s: { pips: 1, cool: .3 }, desc: 'Frosted pipes keep guns and reactor cold.' },
  { id: 'rx_star',  name: 'Bottled Star',     rar: 'legendary',s: { pips: 3 }, desc: 'Do not shake.' },
]);

// ---------- RELICS: six sets of six, one per sector ----------
export const SETS = {
  cinder: { name: 'Cinder Covenant', bonus: { dmg: .08 },   text: '+8% gun damage' },
  umbral: { name: 'Umbral Archive',  bonus: { scan: .15, warn: .5 }, text: 'Scans 15% faster, attacks spotted earlier' },
  rime:   { name: 'Rimeguard',       bonus: { shield: 20 }, text: '+20 shields' },
  tempest:{ name: 'Tempest Choir',   bonus: { speed: .1 },  text: '+10% ship speed' },
  ossuary:{ name: 'Ossuary Rite',    bonus: { hull: 25 },   text: '+25 hull' },
  solar:  { name: 'Solar Throne',    bonus: { sync: .2, luck: .15 }, text: 'Crew Strike fills 20% faster, better loot' },
};
const relic = (set, rows) => rows.forEach(([id, name, rar, s, desc]) => ITEMS_LIST.push({ cat: 'relic', set, id, name, rar, s, desc }));
relic('cinder', [
  ['r_coal','Everburning Coal','common',{dmg:.04},'Warm enough to toast bread on.'],
  ['r_fuse','Gunner\'s Last Fuse','common',{torp:.1},'It was never lit. Nobody says why.'],
  ['r_ashmap','Map Drawn in Ash','uncommon',{salvage:.7},'The route changes when nobody looks.'],
  ['r_brand','Brand of the First Hunt','rare',{crit:.25},'The mark points toward soft scales.'],
  ['r_furnace','Pocket Furnace','rare',{cool:.18},'Eats heat. Purrs.'],
  ['r_heartember','Vhorrax\'s Heart-Ember','legendary',{dmg:.14,crit:.25},'Still beating, very slowly.'],
]);
relic('umbral', [
  ['r_lens','Smoked Lens','common',{scan:.08},'See less, notice more.'],
  ['r_ink','Bottle of Living Ink','common',{resolve:.08},'Writes your orders before you give them.'],
  ['r_bell','Bell Without a Clapper','uncommon',{warn:.5},'Rings a moment before danger.'],
  ['r_key','Key to No Door','rare',{luck:.12},'Somewhere a lock is waiting.'],
  ['r_mask','Mask of Nine Silences','epic',{scan:.2,warn:.6},'Each silence has a different meaning.'],
  ['r_eye','Nyxaroth\'s Third Eye','legendary',{warn:1.2,luck:.15},'It blinks when you lie.'],
]);
relic('rime', [
  ['r_flake','Unmelting Snowflake','common',{shield:8},'Exactly the same as one other flake.'],
  ['r_mug','Frostbitten Mug','common',{cool:.08},'Cocoa goes in. Ice comes out.'],
  ['r_shard','Glacier Shard','uncommon',{shield:14},'Contains a very old footprint.'],
  ['r_compass','Frozen Compass','rare',{regen:1.4},'Always points to shelter.'],
  ['r_mantle','Warden\'s Mantle Clasp','epic',{shield:20,res:.05},'Held the line at Pale Station.'],
  ['r_tear','Skaldrith\'s Tear','legendary',{shield:26,regen:2},'Shed for someone, once.'],
]);
relic('tempest', [
  ['r_feather','Static Feather','common',{speed:.04},'Clings to everything.'],
  ['r_fork','Tuning Fork','common',{sync:.07},'Hums the note the crew shares.'],
  ['r_jar','Lightning Jar','uncommon',{dmg:.05,cool:.05},'Label reads: OPEN LATER.'],
  ['r_vane','Weathervane of Hollow Sky','rare',{roll:.25},'Spins before you do.'],
  ['r_drum','Thunder Drum','epic',{sync:.18},'One beat per crew member.'],
  ['r_wing','Zephyrax\'s Wing Membrane','legendary',{speed:.14,roll:.3},'Folds to the size of a coin.'],
]);
relic('ossuary', [
  ['r_knuckle','Lucky Knucklebone','common',{luck:.05},'Whose luck is unclear.'],
  ['r_nail','Hull Nail, Third Age','common',{hull:7},'Outlived nine ships.'],
  ['r_lamp','Gravekeeper\'s Lamp','uncommon',{repair:.14},'Light that mends.'],
  ['r_rib','Carved Rib','rare',{hull:16},'The carving continues inside.'],
  ['r_crown','Crown of Teeth','epic',{dmg:.09,hull:10},'Fits everyone, uncomfortably.'],
  ['r_marrow','Ossuarch\'s Marrow','legendary',{hull:28,repair:.2},'It wants to be whole again.'],
]);
relic('solar', [
  ['r_dial','Broken Sundial','common',{resolve:.08},'Right once per century.'],
  ['r_glass','Heliograph Mirror','uncommon',{crit:.18},'Signals to someone who still replies.'],
  ['r_seed','Seed of a Star','rare',{cool:.12,dmg:.05},'Water with hydrogen.'],
  ['r_scroll','Edict of the Throne','epic',{resolve:.25,sync:.1},'The ink is sunlight.'],
  ['r_prism','Dawn Prism','epic',{res:.07,luck:.08},'Splits danger into harmless colours.'],
  ['r_corona','Solmaranth\'s Corona','legendary',{dmg:.1,shield:15,sync:.15},'A ring that burned around a god.'],
]);

// ---------- COSMETICS ----------
add('paint', [
  { id:'p_academy',name:'Academy Slate',rar:'common',c:['#8794a3','#2f5f8f','#d9e2ea'] },
  { id:'p_rust',name:'Dockyard Rust',rar:'common',c:['#7a5a45','#b0522b','#d8b890'] },
  { id:'p_moss',name:'Moss Patrol',rar:'common',c:['#5c6b4e','#38492f','#c7d08a'] },
  { id:'p_bone',name:'Pale Bone',rar:'uncommon',c:['#d6cdb8','#6d5b49','#8c2f2f'] },
  { id:'p_cobalt',name:'Cobalt Guard',rar:'uncommon',c:['#29489c','#e6ebf5','#f0b429'] },
  { id:'p_crimson',name:'Crimson Oath',rar:'uncommon',c:['#8e1f27','#26262c','#e9d8c0'] },
  { id:'p_teal',name:'Reef Runner',rar:'uncommon',c:['#1f7f7c','#f2efe2','#ff8b5e'] },
  { id:'p_night',name:'Night Watch',rar:'rare',c:['#20242d','#3a4354','#65e0ff'] },
  { id:'p_orchid',name:'Orchid Nebula',rar:'rare',c:['#7b3f98','#2a1d42','#ffb3e6'] },
  { id:'p_hazard',name:'Hazard Pay',rar:'rare',c:['#e0a50f','#1d1d1d','#fff1c2'] },
  { id:'p_ice',name:'Glacier Glass',rar:'epic',c:['#bfe6f2','#3b7fa3','#ffffff'] },
  { id:'p_magma',name:'Cooling Magma',rar:'epic',c:['#2a1512','#ff5a1f','#ffc04d'] },
  { id:'p_void',name:'Void Silk',rar:'epic',c:['#0e0a18','#5a2cc7','#c9a6ff'] },
  { id:'p_gold',name:'Throneworld Gold',rar:'legendary',c:['#d9a02b','#5a1420','#fff3c9'] },
]);
add('pattern', [
  { id:'pt_none',name:'Plain Panels',rar:'common' },{ id:'pt_stripe',name:'Racing Stripe',rar:'common' },
  { id:'pt_chevron',name:'Chevrons',rar:'uncommon' },{ id:'pt_check',name:'Checkerwork',rar:'uncommon' },
  { id:'pt_claw',name:'Claw Marks',rar:'rare' },{ id:'pt_circuit',name:'Circuit Trace',rar:'rare' },
  { id:'pt_scale',name:'Dragonscale',rar:'epic' },{ id:'pt_star',name:'Star Chart',rar:'epic' },
]);
add('trail', [
  { id:'t_blue',name:'Ion Blue',rar:'common',c:'#4fa8ff' },{ id:'t_amber',name:'Amber Burn',rar:'common',c:'#ffa63d' },
  { id:'t_green',name:'Copper Flame',rar:'uncommon',c:'#4dffa0' },{ id:'t_red',name:'Red Shift',rar:'uncommon',c:'#ff4a4a' },
  { id:'t_violet',name:'Violet Wake',rar:'rare',c:'#a65cff' },{ id:'t_white',name:'White Dwarf',rar:'rare',c:'#e9f3ff' },
  { id:'t_rose',name:'Rose Comet',rar:'epic',c:'#ff6fb5' },{ id:'t_prism',name:'Prism Stream',rar:'legendary',c:'prism' },
]);
add('strike', [
  { id:'b_azure',name:'Azure Nova',rar:'common',c:'#3a8bff' },{ id:'b_verdant',name:'Verdant Nova',rar:'common',c:'#38ff5c' },
  { id:'b_amber',name:'Amber Nova',rar:'uncommon',c:'#ffae2b' },{ id:'b_cyan',name:'Tidal Nova',rar:'uncommon',c:'#2be8ff' },
  { id:'b_violet',name:'Dusk Nova',rar:'rare',c:'#a044ff' },{ id:'b_scarlet',name:'Scarlet Nova',rar:'rare',c:'#ff2b2b' },
  { id:'b_rose',name:'Rosefire Nova',rar:'epic',c:'#ff5fae' },{ id:'b_white',name:'Dawn Nova',rar:'epic',c:'#f4f7ff' },
  { id:'b_prism',name:'Prismatic Nova',rar:'legendary',c:'prism' },
]);
add('helm', [
  { id:'h_none',name:'Regulation Haircut',rar:'common' },{ id:'h_visor',name:'Flight Visor',rar:'common' },
  { id:'h_hood',name:'Pilgrim Hood',rar:'uncommon' },{ id:'h_dome',name:'Dome Helmet',rar:'uncommon' },
  { id:'h_crest',name:'Crested Helm',rar:'rare' },{ id:'h_horns',name:'Wyrmhorn Helm',rar:'epic' },
  { id:'h_tails',name:'Twin Braids',rar:'rare' },{ id:'h_halo',name:'Solar Halo',rar:'legendary' },
]);
add('suit', [
  { id:'s_cadet',name:'Cadet Greys',rar:'common',c:['#6f7b88','#30475e'] },{ id:'s_sand',name:'Sand Robes',rar:'common',c:['#b59b74','#5a4330'] },
  { id:'s_navy',name:'Navy Dress',rar:'uncommon',c:['#26345e','#d6b45a'] },{ id:'s_green',name:'Ranger Coat',rar:'uncommon',c:['#466043','#2b2a22'] },
  { id:'s_red',name:'Vanguard Red',rar:'rare',c:['#8f2525','#1f1f24'] },{ id:'s_white',name:'Medic Whites',rar:'rare',c:['#d8dde0','#3d8f8a'] },
  { id:'s_violet',name:'Starweaver Robes',rar:'epic',c:['#5b3691','#e2c8ff'] },{ id:'s_gold',name:'Dragonscale Mail',rar:'legendary',c:['#c98d22','#4a1111'] },
]);
add('theme', [
  { id:'th_steel',name:'Academy Steel',rar:'common',c:{wall:'#66727f',trim:'#2f5f8f',glow:'#5ab8ff',floor:'#4b545e'} },
  { id:'th_brass',name:'Brass Observatory',rar:'uncommon',c:{wall:'#7b6142',trim:'#b8862f',glow:'#ffc65a',floor:'#4a3524'} },
  { id:'th_jungle',name:'Overgrown Temple',rar:'rare',c:{wall:'#6d705c',trim:'#3f6b3c',glow:'#9dff7a',floor:'#565344'} },
  { id:'th_crimson',name:'War Room',rar:'rare',c:{wall:'#3a3a42',trim:'#8c1f27',glow:'#ff5548',floor:'#25252b'} },
  { id:'th_ice',name:'Ice Palace',rar:'epic',c:{wall:'#9fc0cf',trim:'#4b89ad',glow:'#c9f4ff',floor:'#6a93a8'} },
  { id:'th_void',name:'Void Chapel',rar:'epic',c:{wall:'#2c2440',trim:'#5a2cc7',glow:'#c48bff',floor:'#1b1628'} },
  { id:'th_throne',name:'Throne of Suns',rar:'legendary',c:{wall:'#8a6a2c',trim:'#e0b040',glow:'#ffe9a0',floor:'#5a1420'} },
]);
add('trinket', [
  { id:'k_none',name:'Empty Mount',rar:'common' },{ id:'k_plant',name:'Potted Fern',rar:'common' },
  { id:'k_dice',name:'Hanging Dice',rar:'common' },{ id:'k_mug',name:'Captain\'s Mug',rar:'common' },
  { id:'k_globe',name:'Holo Globe',rar:'uncommon' },{ id:'k_duck',name:'Debug Duck',rar:'uncommon' },
  { id:'k_crystal',name:'Crystal Cluster',rar:'uncommon' },{ id:'k_droid',name:'Pocket Droid',rar:'rare' },
  { id:'k_egg',name:'Dragon Egg',rar:'epic' },{ id:'k_lantern',name:'Spirit Lantern',rar:'rare' },
  { id:'k_orrery',name:'Tiny Orrery',rar:'epic' },{ id:'k_whelp',name:'Sleeping Whelp',rar:'legendary' },
]);

export const ITEMS = ITEMS_LIST;
export const BY_ID = Object.fromEntries(ITEMS.map(i => [i.id, i]));
export const CAT_NAMES = { module:'Ship modules', relic:'Relics', paint:'Hull paint', pattern:'Hull patterns', trail:'Engine trails',
  strike:'Nova shots', helm:'Headgear', suit:'Uniforms', theme:'Bridge themes', trinket:'Bridge trinkets' };
export const STARTERS = ['fr_lantern','en_twin','wp_pulse','hv_std','sh_basic','sn_dish','co_basic','rx_core','p_academy','pt_none','pt_stripe',
  't_blue','b_azure','b_verdant','h_none','h_visor','s_cadet','s_sand','th_steel','k_none','k_mug'];

// ---------- DRAGONS AND SECTORS ----------
export const SECTORS = [
  { id:'cinder', name:'Cinder Reach', dragon:'Vhorrax', title:'the Ember Wyrm', hp:5200, elems:['ember','ember','void'], set:'cinder',
    sky:['#1a0805','#6e2312','#ffb070'], body:'#5a1c14', belly:'#c0602a', glow:'#ff6a2a', horns:4,
    attacks:['breath','volley','debris','charge'], late:['swarm','roar','nova'],
    intro:['Quiet patrol. Nothing on the scope but dust.','Wait. That dust just turned around.','It has wings. ALL HANDS TO STATIONS!'] },
  { id:'umbral', name:'Umbral Veil', dragon:'Nyxaroth', title:'the Unlit', hp:6400, elems:['void','void','storm'], set:'umbral',
    sky:['#07040f','#3a1c66','#c9a6ff'], body:'#241a3a', belly:'#6b3fa8', glow:'#b05cff', horns:6,
    attacks:['breath','swarm','roar','volley'], late:['charge','grapple','nova'],
    intro:['The stars ahead are going out, one by one.','Something is swimming in front of them.','It sees us. Raise shields!'] },
  { id:'rime', name:'Glacier Belt', dragon:'Skaldrith', title:'the Pale Tide', hp:7600, elems:['storm','storm','void'], set:'rime',
    sky:['#04101a','#1b5470','#d5f6ff'], body:'#7fa9ba', belly:'#d8eef5', glow:'#8ff0ff', horns:5,
    attacks:['debris','breath','charge','volley'], late:['roar','grapple','swarm','nova'],
    intro:['Ice field ahead. Slow and steady, helm.','That one is not ice.','BRAKE. Brake brake brake!'] },
  { id:'tempest', name:'Hollow Sky Nebula', dragon:'Zephyrax', title:'the Living Storm', hp:8800, elems:['storm','ember','storm'], set:'tempest',
    sky:['#0a120a','#3c5a1c','#eaff8a'], body:'#3c4a2a', belly:'#b9b04a', glow:'#e6ff4a', horns:3,
    attacks:['volley','charge','swarm','breath'], late:['roar','grapple','nova','debris'],
    intro:['Lightning in vacuum. That should not be possible.','The storm has a heartbeat, Captain.','Contact! It IS the storm!'] },
  { id:'ossuary', name:'The Ossuary', dragon:'Ossuarch', title:'the Twice-Dead', hp:10200, elems:['void','ember','void'], set:'ossuary',
    sky:['#0b0d0c','#36463c','#c9ffd9'], body:'#b8b09a', belly:'#5c5848', glow:'#6dffa0', horns:7,
    attacks:['swarm','breath','grapple','debris'], late:['charge','roar','volley','nova'],
    intro:['A graveyard of dragons. Keep the lights low.','One of the skeletons is following us.','It is standing up. Battle stations!'] },
  { id:'solar', name:'Throne of Suns', dragon:'Solmaranth', title:'the Star-Eater', hp:12500, elems:['ember','void','storm'], set:'solar',
    sky:['#120b04','#6a3f12','#fff0b8'], body:'#a8741c', belly:'#fff0c0', glow:'#ffd86a', horns:8,
    attacks:['breath','charge','volley','swarm','roar'], late:['nova','grapple','debris'],
    intro:['Is it me, or is that sun getting closer?','That is not a sun. That is an eye.','This is what we trained for. Together!'] },
];
export const SECTOR = Object.fromEntries(SECTORS.map(s => [s.id, s]));
export const MAX_THREAT = 10;

export const MODS = {
  dense:  { name:'More rocks',     text:'Rocks drift in constantly', loot:.15 },
  rage:   { name:'Faster attacks', text:'Attacks come faster',       loot:.25 },
  thin:   { name:'Weak shields',   text:'Shields start at half strength', loot:.2 },
  brood:  { name:'Bigger swarms',  text:'Every swarm is larger',     loot:.2 },
  fog:    { name:'Late warnings',  text:'Warnings arrive one second later', loot:.25 },
};

export const ATTACKS = {
  breath:  { name:'FIRE BREATH',   wind:4.2, act:2.6 },
  volley:  { name:'FIREBALLS', wind:2.4, act:3.2 },
  debris:  { name:'ROCKS', wind:2.6, act:4.2 },
  charge:  { name:'CHARGE',   wind:3.8, act:1.5 },
  swarm:   { name:'SWARM', wind:2.2, act:.6 },
  roar:    { name:'ROAR', wind:7, act:.8 },
  grapple: { name:'GRAB',  wind:3, act:10 },
  nova:    { name:'NOVA BLAST',     wind:10, act:1 },
  beam:    { name:'CUTTING BEAM', wind:4, act:2.2 },
  missile: { name:'MISSILE', wind:3, act:.6 },
  board:   { name:'BOARDING POD', wind:3.2, act:.6 },
  ion:     { name:'ION SHOT', wind:2.8, act:.6 },
};
export const LANES = { L:'LEFT', R:'RIGHT', U:'TOP', D:'BOTTOM', C:'MIDDLE' };
export const FIELD = { x: 26, y: 14 };
// Is a ship at (x,y) inside the area an attack covers?
export const inLane = (lane, x, y) => lane === 'L' ? x < 2 : lane === 'R' ? x > -2 : lane === 'U' ? y > -1 : lane === 'D' ? y < 1 : Math.abs(x) < 10;

export const RANKS = ['Cadet','Ensign','Junior Lieutenant','Lieutenant','Commander','Wing Captain','Fleet Captain','Wyrmwatcher','Wyrmhunter','Wyrmslayer','Star Warden','Legend of the Watch'];
export const xpFor = lvl => 300 + lvl * 220;
export const rankName = lvl => RANKS[Math.min(RANKS.length - 1, Math.floor(lvl / 3))];

export const FEATS = [
  { id:'first',   name:'First Contact',     text:'Finish a voyage, win or lose', scrap:150 },
  { id:'slayer',  name:'Dragonfall',        text:'Defeat any dragon', scrap:300 },
  { id:'crew',    name:'Not Alone',         text:'Win with another human aboard', scrap:400 },
  { id:'full',    name:'Full Complement',   text:'Win with four humans aboard', scrap:1000 },
  { id:'strike3', name:'One Mind',          text:'Land 3 Crew Strikes in one voyage', scrap:400 },
  { id:'untouched',name:'Not a Scratch',    text:'Win with hull above 90%', scrap:600 },
  { id:'close',   name:'Held Together by Tape', text:'Win with hull below 15%', scrap:500 },
  { id:'collector',name:'Curator',          text:'Own 40 collectibles', scrap:600 },
  { id:'hoarder', name:'Dragon-Sized Hoard',text:'Own 90 collectibles', scrap:2000 },
  { id:'all6',    name:'Wyrmfall',          text:'Defeat all six dragons', scrap:2500 },
  { id:'threat5', name:'Asking for Trouble',text:'Win in chapter three or later', scrap:1200 },
  { id:'set',     name:'The Whole Story',   text:'Complete a relic set', scrap:1000 },
  { id:'allroles',name:'Any Chair Will Do', text:'Win from every station', scrap:800 },
];

export const DEFAULT_SHIP = () => ({ name:'Lantern', frame:'fr_lantern', engine:'en_twin', weapon:'wp_pulse', heavy:'hv_std', shield:'sh_basic',
  sensor:'sn_dish', core:'co_basic', reactor:'rx_core', paint:'p_academy', pattern:'pt_stripe', trail:'t_blue', theme:'th_steel', strike:'b_azure',
  trinkets:['k_mug','k_none','k_none'], lv:{}, trophies:[] });
export const DEFAULT_CREW = () => ({ helm:'h_visor', suit:'s_cadet', relics:[null,null,null], look: DEFAULT_LOOK(), origin:'salvager', skills:{} });

const BASE = { hull:100, shield:60, regen:2, speed:1, dmg:1, cool:1, torp:1, torpMax:4, pips:10, repair:1, scan:1, warn:0, luck:0, sync:1,
  crit:0, res:0, resolve:1, salvage:0, roll:1, song:0 };
export const STAT_TEXT = {
  hull:v=>`${sg(v)} hull`, shield:v=>`${sg(v)} shields`, regen:v=>`shields refill faster`, speed:v=>`${pc(v)} speed`, dmg:v=>`${pc(v)} gun damage`,
  cool:v=>`guns cool ${pc(v)} faster`, torp:v=>`${pc(v)} torpedo damage`, torpMax:v=>`${sg(v)} torpedoes`, pips:v=>`${sg(v)} power to share`, repair:v=>`${pc(v)} repair speed`,
  scan:v=>`${pc(v)} scan speed`, warn:v=>`attacks spotted ${v.toFixed(1)}s earlier`, luck:v=>`${pc(v)} better loot`, sync:v=>`Crew Strike fills ${pc(v)} faster`, crit:v=>`${pc(v)} weak-point damage`,
  res:v=>`${pc(v)} damage resisted`, resolve:v=>`help arrives ${pc(v)} sooner`, salvage:v=>`pull in pickups from further away`, roll:v=>`${pc(v)} roll recharge`, song:v=>`roar tunes ${v} note${v>1?'s':''} shorter`,
};
function sg(v, d = 0) { return (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(d).replace(/\.0$/, ''); }
function pc(v) { return (v >= 0 ? '+' : '−') + Math.round(Math.abs(v) * 100) + '%'; }

// A module's stats at a given mark (1-3). Drawbacks do not grow; whole-number stats step up at Mk III.
export function modStats(id, lv = 1) {
  const it = BY_ID[id], out = {}; if (!it) return out;
  for (const [k, v] of Object.entries(it.s || {})) {
    if (['pips', 'torpMax', 'song'].includes(k)) out[k] = v > 0 ? v + (lv >= 3 ? 1 : 0) : v;
    else out[k] = v > 0 ? v * (1 + .35 * (lv - 1)) : v;
  }
  // Every upgrade also gives a flat, slot-specific gain so starter parts are worth upgrading.
  const flat = { frame:{hull:12}, engine:{speed:.05}, weapon:{dmg:.12}, heavy:{torp:.12}, shield:{shield:10}, sensor:{scan:.08,warn:.2}, core:{resolve:.1,sync:.05}, reactor:{cool:.08,repair:.08} }[it.slot] || {};
  for (const [k, v] of Object.entries(flat)) if (lv > 1) out[k] = (out[k] || 0) + v * (lv - 1);
  return out;
}
export const upgradeCost = (id, lv) => Math.round(RARITY[BY_ID[id].rar].price * (lv === 1 ? .9 : 2.2) / 10) * 10 + 100;

// ship: loadout. crews: [{relics:[ids], sets:[setIds]}] for each human aboard.
export function computeStats(ship, crews = []) {
  const st = { ...BASE };
  const put = o => { for (const k in o) st[k] = (st[k] || 0) + o[k]; };
  for (const slot of Object.keys(SLOTS)) put(modStats(ship[slot], ship.lv?.[ship[slot]] || 1));
  const seen = new Set();
  for (const c of crews) {
    for (const r of c.relics || []) if (BY_ID[r]?.cat === 'relic') put(BY_ID[r].s);
    for (const s of c.sets || []) if (SETS[s] && !seen.has(s)) { seen.add(s); put(SETS[s].bonus); }
  }
  st.res = Math.min(.5, st.res); st.pips = Math.min(16, Math.round(st.pips)); st.torpMax = Math.round(st.torpMax);
  st.weapon = BY_ID[ship.weapon].w;
  return st;
}

// Anything arriving from another player is rebuilt from known ids, never trusted as-is.
const pick = (id, test, def) => (typeof id === 'string' && Object.hasOwn(BY_ID, id) && test(BY_ID[id])) ? id : def;
export const cleanText = (s, n, def) => { s = String(s ?? '').replace(/[^\p{L}\p{N} '\-_.!]/gu, '').trim().slice(0, n); return s || def; };
export function cleanProfile(p = {}) {
  p = p || {}; const d = DEFAULT_SHIP(), s = p.ship || {}, c = p.crew || {}, dc = DEFAULT_CREW(), ship = { name: cleanText(s.name, 18, d.name), lv: {} };
  for (const slot of Object.keys(SLOTS)) { ship[slot] = pick(s[slot], i => i.slot === slot, d[slot]); ship.lv[ship[slot]] = Math.min(3, Math.max(1, Math.floor(Number(s.lv?.[ship[slot]])) || 1)); }
  for (const k of ['paint', 'pattern', 'trail', 'theme']) ship[k] = pick(s[k], i => i.cat === k, d[k]);
  ship.strike = pick(s.strike ?? s.ram, i => i.cat === 'strike', d.strike);
  ship.trinkets = [0, 1, 2].map(i => pick(s.trinkets?.[i], x => x.cat === 'trinket', 'k_none'));
  ship.trophies = SECTORS.map(x => x.id).filter(id => Array.isArray(s.trophies) && s.trophies.includes(id));
  const crew = {}; for (const k of ['helm', 'suit']) crew[k] = pick(c[k], i => i.cat === k, dc[k]);
  crew.relics = [...new Set([0, 1, 2].map(i => pick(c.relics?.[i], x => x.cat === 'relic', null)).filter(Boolean))];
  crew.look = DEFAULT_LOOK(); for (const [k, L] of Object.entries(LOOKS)) { const v = c.look?.[k]; if (L.colors ? L.colors.includes(v) : L.opts.some(o => o[0] === v)) crew.look[k] = v; }
  crew.origin = Object.hasOwn(ORIGINS, c.origin) ? c.origin : 'salvager'; crew.skills = {}; let left = skillPoints(Math.min(999, Math.max(0, Math.floor(Number(p.level)) || 0)));
  for (const k in SKILLS) { const v = Math.min(MAX_RANK, left, Math.max(0, Math.floor(Number(c.skills?.[k])) || 0)); if (v) { crew.skills[k] = v; left -= v; } }
  const sets = Object.keys(SETS).filter(k => Array.isArray(p.sets) && p.sets.includes(k));
  const owned = {}; for (const i of ITEMS) if (i.cat === 'module' && p.owned && Object.hasOwn(p.owned, i.id)) owned[i.id] = Math.min(3, Math.max(1, Math.floor(Number(p.owned[i.id])) || 1));
  return { owned, name: cleanText(p.name, 16, 'Cadet'), level: Math.min(999, Math.max(0, Math.floor(Number(p.level)) || 0)), ship, crew, sets };
}
