// Computer-played friends for solo games: who they are, what they are good at and what they say.
import { cleanProfile } from './data.js';
const F = (name, likes, tag, hello, helm, suit, relic, voice) => ({ name, likes, tag, hello, helm, suit, relic, voice });
export const ROSTER = [
  F('Mika', 'pilot', 'Fearless flyer, terrible parker', 'Give me the stick and hold on to something.', 'h_visor', 's_red', 'r_feather', 'bold'),
  F('Orrin', 'captain', 'Retired officer, very calm', 'Steady hands win fights. Happy to join you.', 'h_crest', 's_navy', 'r_ink', 'calm'),
  F('Pip', 'engineer', 'Talks to the reactor', 'Is it true your reactor hums? Can I hear it?', 'h_dome', 's_white', 'r_nail', 'chirpy'),
  F('Sable', 'gunner', 'Never misses, always mentions it', 'I hit things. You point, I hit.', 'h_horns', 's_red', 'r_coal', 'bold'),
  F('Juniper', 'comms', 'Dragon scholar', 'I have read every book about them. Let me see one!', 'h_tails', 's_violet', 'r_lens', 'chirpy'),
  F('Brakk', 'gunner', 'Big heart, bigger guns', 'Friends? Good. Dragons? Also good.', 'h_dome', 's_green', 'r_fuse', 'bold'),
  F('Wren', 'pilot', 'Quiet, flies like water', 'I will get us through. I always do.', 'h_hood', 's_sand', 'r_feather', 'calm'),
  F('Tobble', 'engineer', 'Fixes it with tape', 'I brought tape. So much tape.', 'h_none', 's_cadet', 'r_mug', 'chirpy'),
  F('Ilsa', 'engineer', 'Checklist enthusiast', 'Pre-flight checks are done. All ninety of them.', 'h_crest', 's_white', 'r_flake', 'calm'),
  F('Nix', 'comms', 'Hears everything twice', 'Shh. I can hear your engine from here. It is worried.', 'h_visor', 's_violet', 'r_lens', 'calm'),
  F('Marlow', 'captain', 'Has a plan for the plan', 'I made a chart. And a spare chart. Shall we?', 'h_crest', 's_sand', 'r_ink', 'chirpy'),
  F('Dax', 'pilot', 'Claims to have raced a comet', 'I raced a comet once. It was close.', 'h_horns', 's_navy', 'r_feather', 'bold'),
];
export const npcProfile = f => ({ ...cleanProfile({ name: f.name, crew: { helm: f.helm, suit: f.suit, relics: [f.relic] } }), npc: true, likes: f.likes, voice: f.voice, tag: f.tag });

const VOICE = {
  hi: { bold: ['Hey! Let\'s fly.'], calm: ['Hello. Ready when you are.'], chirpy: ['Hi hi! This is exciting.'] },
  thanks: { bold: ['Obviously.'], calm: ['Any time.'], chirpy: ['Aw, you too!'] },
  other: { bold: ['Copy that!', 'Less talk, more dragon.'], calm: ['Understood.', 'Acknowledged.'], chirpy: ['Okay!', 'On it, on it!'] },
  win: { bold: ['And that is how it\'s done!'], calm: ['Well flown, everyone.'], chirpy: ['We did it! We actually did it!'] },
  lose: { bold: ['It got lucky. Again!'], calm: ['We learned something. Once more.'], chirpy: ['Ow. Okay. Next time!'] },
};
// Event -> the station that comments on it, and what they say.
const CALLS = {
  begin: ['captain', ['Stations, everyone. Here it comes.', 'Eyes up, crew!']], overheat: ['gunner', ['Guns are too hot! Engineer, more power?']], beat: ['comms', ['I am picking up a heartbeat. A big one.']], zap: ['engineer', ['Lightning in the wiring! On it.']], jump: ['captain', ['Here we go. Eyes open.', 'Jumping. Hold on.']],
  sysdown: ['engineer', ['Something broke. Welding now.', 'I felt that one in the wiring.']], match: ['engineer', ['Colours match! The shields are holding.']], dodge: ['pilot', ['Missed us!', 'Too slow, dragon.']],
  stun: ['gunner', ['It\'s stunned! Unloading everything!']], found: ['comms', ['Loot nearby! Pilot, look for something violet.']], strikeReady: ['engineer', ['Crew Strike charging. Everyone in!']], stage: ['captain', ['It\'s getting angry. Stay sharp.']],
};
const any = a => a[Math.floor(Math.random() * a.length)];
export function reaction(e, players, sim) {
  const npc = players.filter(p => p.npc); if (!npc.length) return null;
  if (e.k === 'win' || e.k === 'lose') { const p = any(npc); return { p, m: any(VOICE[e.k][p.voice]), force: true }; }
  if (e.k === 'relay' && sim.S.threat?.lane) { const p = npc.find(x => x.role === 'captain'), go = { L: 'left! Go right!', R: 'right! Go left!', U: 'high! Go down!', D: 'low! Go up!', C: 'down the middle! Go wide!' }[sim.S.threat.lane]; return p && go && { p, m: (sim.S.threat.a === 'charge' ? 'It\'s charging ' : 'Fire coming ') + go, force: true }; }
  const c = CALLS[e.k], p = c && npc.find(x => x.role === c[0]); return p ? { p, m: any(c[1]) } : null;
}
export function reply(text, players) { const npc = players.filter(p => p.npc); if (!npc.length) return null; const named = npc.find(p => text.toLowerCase().includes(p.name.toLowerCase())), p = named || any(npc), k = /\b(hi|hey|hello|yo)\b/i.test(text) ? 'hi' : /\b(thanks|thank you|ty|nice|good job|gg)\b/i.test(text) ? 'thanks' : 'other'; return { p, m: any(VOICE[k][p.voice]) }; }
