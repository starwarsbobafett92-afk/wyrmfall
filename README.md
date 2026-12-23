# Wyrmfall

**Play it: https://starwarsbobafett92-afk.github.io/wyrmfall/**

A co-op browser game for one to four players. You crew a single starship, a galactic dragon attacks, and nobody can win from one chair. The look is early-2000s 3D: chunky models, moody metal rooms, glowing consoles.

## Play with friends

1. Press **Play with friends**.
2. Send the invite link, or the five-character code, to up to three friends.
3. Everyone picks a seat. The host starts the hunt.

Friends can join mid-hunt. Empty seats fly on autopilot.

## Play solo

Press **Play solo**. The search turns up computer-played crewmates; invite the ones you like or fill the crew at once. Take their seats at any time with `1` to `4`. The game pauses while the help card or menu is open.

## Learning it

A short film introduces the four jobs, then the first four hunts add one idea at a time. A prompt at the top of the screen always says the most useful thing to do next. Settings can show everything at once, or start the lessons again.

## Controls

Every seat uses the same few buttons.

| | Keyboard and mouse | Controller |
| --- | --- | --- |
| Move or aim | `WASD`, arrows, mouse | Left stick or d-pad |
| Main action | `O`, left click | `A` or right trigger |
| Second action | `P`, right click | `B` or left trigger |
| Crew Strike | `Space` | `Y` |
| Change seat | `1` to `4` | Shoulder buttons |
| Help, menu | `H`, `Esc` | `X`, `Start` |

| Seat | Job | Main action | Second action |
| --- | --- | --- | --- |
| Pilot | Fly and dodge | Roll | |
| Gunner | Shoot the dragon | Shoot | Torpedo |
| Engineer | Repair and power the ship. `W` `S` change the shield colour | Repair | Send extra power |
| Captain | Find weak points | Warn the crew | Call for help |

Only the captain sees an attack before it lands, so talk to each other. Touch works too.

## Crew votes

Every hunt adds scrap to a shared crew fund. After a hunt, or from the Ship tab, anyone can call a vote: three upgrades, one vote each, most votes wins. The captain breaks ties. NPC friends vote too.

## Things to collect

146 items: ship modules in eight slots (each changes the ship's model and its stats, and many change the bridge), six sets of relics, paint, patterns, engine trails, strike colours, headgear, uniforms, bridge themes and trinkets. There are six dragons, ten difficulty levels, hunt modifiers and a daily hunt. Loot is only ever earned by playing.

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
| `js/input.js` | Keyboard, mouse, touch and controllers |
| `js/vote.js` | Crew votes |
| `js/cutscene.js` | The opening film |
| `js/stations.js` | The four consoles and the HUD |
| `js/menus.js`, `js/save.js` | Hangar, loot and progress |
| `js/gfx/` | Ships, dragons, bridges, crew and rendering |

### Run it locally

Any static file server works. On Windows without other tools:

```
powershell -ExecutionPolicy Bypass -File tools/serve.ps1
```

`tools/balance.js` runs fights without graphics and reports win rates. Use it after changing numbers.

`tools/check-inputs.js` presses every control on every seat and reports any that do nothing.

All ships, characters and names are original. The game is not affiliated with any film, book or game series.
