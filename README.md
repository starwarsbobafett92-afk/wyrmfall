# Wyrmfall

**Play it: https://starwarsbobafett92-afk.github.io/wyrmfall/**

A co-op browser game for one to four players. You crew a single starship, a galactic dragon attacks, and nobody can win from one chair. The look is early-2000s 3D: chunky models, moody metal rooms, glowing consoles.

## Play with friends

1. Enter the hangar and press **Open crew channel**.
2. Send the invite link, or the five-character code, to up to three friends.
3. Everyone picks a station. The host picks a hunt and launches.

## Play solo

Press **Play solo: find NPC friends**. The search turns up computer-played crewmates, each with a favourite station; invite the ones you like or fill the crew at once. They work their stations, call out attacks and answer chat. Press `1` to `4` to swap seats with them at any time, and the game pauses while the help card or menu is open. A real friend who joins takes an NPC's place.

Empty stations are run by auto-crew. Friends can join mid-hunt.

## Stations

| Station | Job | Main controls |
| --- | --- | --- |
| Helm | Fly, dodge, collect salvage | `WASD`, `Space` to barrel roll |
| Weapons | Shoot weak points, swarms and fireballs | Mouse, left click to fire, hold right click to lock a torpedo, `R` to vent |
| Power | Split reactor power, match shield polarity, repair | `A` `D` pick, `W` `S` power, `Q` `E` `R` polarity, `Space` weld, `C` overcharge, `B` coolant |
| Command | Read threats, warn the crew, scan, call allies | `Q` `E` relay, `WASD` tune the scan, arrow keys for counter-songs, `Z` `X` `C` orders, `B` `N` `M` allies |

Everyone: `F` for a Crew Strike when sync is full, `V` for the camera, `Enter` for chat, `H` for help. Touch controls work too.

The information is split on purpose. Only Command sees which lane the dragon's breath will hit and which element it is, so talk to each other.

## Things to collect

146 items: ship modules in eight slots (each changes the ship's model and its stats, and many change the bridge), six sets of relics, paint, patterns, engine trails, nova shots, headgear, uniforms, bridge themes and trinkets. There are six dragons, ten threat levels, hunt modifiers and a daily hunt. Loot is only ever earned by playing.

Progress is saved in your browser. Settings has a save code for moving it to another device.

## How it works

Plain HTML, CSS and JavaScript modules with no build step. Models, textures, music and sound effects are all generated in code. [three.js](https://threejs.org) and [PeerJS](https://peerjs.com) load from a CDN.

The host's browser runs the simulation and crewmates connect directly to it over WebRTC. PeerJS's free public broker introduces the browsers. If the host leaves, the hunt ends. Some strict office or school networks block this kind of connection.

| File | What it holds |
| --- | --- |
| `js/data.js` | Every item, dragon, sector and stat |
| `js/sim.js` | The battle rules and auto-crew |
| `js/net.js` | Hosting and joining |
| `js/npc.js` | NPC friends and their lines |
| `js/stations.js` | The four consoles and the HUD |
| `js/menus.js`, `js/save.js` | Hangar, loot and progress |
| `js/gfx/` | Ships, dragons, bridges, crew and rendering |

### Run it locally

Any static file server works. On Windows without other tools:

```
powershell -ExecutionPolicy Bypass -File tools/serve.ps1
```

`tools/balance.js` runs fights without graphics and reports win rates. Use it after changing numbers.

All ships, characters and names are original. The game is not affiliated with any film, book or game series.
