# Wyrmfall

**Play it: https://starwarsbobafett92-afk.github.io/wyrmfall/**

A co-op browser game for one to six players. You crew a single starship across unknown space, fighting other ships room by room, until a galactic dragon finds you. Nobody can win from one chair. The look is early-2000s 3D: chunky models, moody metal rooms, glowing consoles.

## Play with friends

1. Press **Play with friends**.
2. Send the invite link, or the five-character code, to up to five friends.
3. Everyone gathers in the waiting room. When the crew is complete, the host opens seat picking, then sets sail.

Friends can join mid-voyage and take a free seat. Empty seats fly on autopilot. To change seats, open the crew panel: free seats are yours at once, and a crewmate has to agree to a swap. If the host leaves, the next player's browser takes over and the voyage carries on under the same code.

## Play solo

Press **Play solo**. The search turns up computer-played crewmates; invite the ones you like or fill the crew at once. Take their seats at any time with `1` to `6`. The game pauses while the help card or menu is open.

## Learning it

The first four voyages add one idea at a time. During a voyage the game does not tell you what to do: each seat's help card lists its controls, and the rest is up to the crew. Settings can show everything at once, or start the lessons again.

## Controls

Every seat uses the same few buttons.

| | Keyboard and mouse | Controller |
| --- | --- | --- |
| Move or aim | `WASD`, arrows, mouse | Left stick or d-pad |
| Main action | `O`, left click | `A` or right trigger |
| Second action | `P`, right click | `B` or left trigger |
| Crew Strike | `Space` | `Y` |
| Change seat | `1` to `6` | Shoulder buttons |
| Crew panel: swap seats, quick words | `Tab` | `View` |
| Help, menu | `H`, `Esc` | `X`, `Start` |

| Seat | Job | Main action | Second action |
| --- | --- | --- | --- |
| Pilot | Dodge rocks and attacks, collect power-ups | Roll | |
| Gunner | Shoot rocks, missiles, ships and dragons | Shoot | Torpedo, which goes through shields |
| Shields | `A` `D` match the shield colour to the attack | Brace: block everything for a second | |
| Engineer | `A` `D` pick a room, `W` adds power, `S` removes it | Hold to repair, put out fires or seal holes | Open the room to space |
| Comms | Match the scanner wave, then say what you found | Lock in a reading | |
| Captain | `A` `D` choose, `W` `S` turn pages: lookout, star chart, shop | Jump, buy, answer, or sound the horn | Call for help |

Each seat sees something the others cannot: the captain sees attacks coming, comms sees which enemy room is where, the engineer sees the whole ship, the pilot sees salvage. The game does not pass any of it on. Talk to each other, or use the quick words in the crew panel. Touch works too.

Every menu works with a controller, including typing.

## Your ship

Each department has a room: engines, life support, medbay, guns, shields, scanner, command and helm. Hits damage rooms, start fires and tear holes. Enemies can board. Fire and thin air hurt whoever works there, and a crew member who goes down cannot act until the medbay has them back up. The engineer can open a room to space, which puts out fires and removes intruders, but the crew member inside has no air either. Press `Space` to fight an intruder in your own room.

## Ship to ship

Three kinds of enemy ship hunt these lanes, and each fights differently. Their rooms are in a new place every time, so comms has to find them and tell the gunner. Wreck their guns and they shoot less; wreck their shields and shots get through. Some ships run and some surrender. The captain can also jump away once the drive is charged.

## Mistakes cost

A sloppy scan gives a wrong reading that looks just like a right one. Guns that overheat are damaged. Shots at armour anger the dragon. Spare parts are few, and each repair uses one. Some of the calls you answer are not what they seem.

## Your character

Make your own crew member: people, face, hair, build and a past. Every level earns a skill point for flying, gunnery, engineering, signals or command. A skill works in its own seat.

## Voyages

You set sail without knowing what is out there. The engines charge the jump drive, comms scans the nearby stops, and the captain plots a route across the star chart. Every jump burns fuel. Stops can hold enemy ships, trading posts, rocks, wrecks, storms, safe havens or a nest. A dragon waits by the way out, and sometimes finds you sooner. A dragon you beat is gone for good. When all six are dead, you can begin a new, harder chapter.

## Shared power

The ship has a fixed amount of power. The engineer takes bars out of one system and puts them into another. Guns cool faster, engines ready the next roll and jump sooner, shields refill faster, and comms scans faster. Starved departments slow down.

## Crew votes

Every voyage adds scrap to a shared crew fund. After a voyage, or from the Ship tab, anyone can call a vote: three upgrades, one vote each, most votes wins. The captain breaks ties. NPC friends vote too.

## Things to collect

146 items: ship modules in eight slots (each changes the ship's model and its stats, and many change the bridge), six sets of relics, paint, patterns, engine trails, strike colours, headgear, uniforms, bridge themes and trinkets. There are six dragons and optional modifiers. Loot is only ever earned by playing.

Progress is saved in your browser. Settings has a save code for moving it to another device.

## How it works

Plain HTML, CSS and JavaScript modules with no build step. Models, textures, music and sound effects are all generated in code. [three.js](https://threejs.org) and [PeerJS](https://peerjs.com) load from a CDN.

The host's browser runs the simulation and crewmates connect directly to it over WebRTC. PeerJS's free public broker introduces the browsers. The host also keeps the next player's browser up to date so it can take over. Some strict office or school networks block this kind of connection.

| File | What it holds |
| --- | --- |
| `js/data.js` | Every item, room, enemy, sector and stat |
| `js/sim.js` | The voyage and battle rules and auto-crew |
| `js/net.js` | Hosting and joining |
| `js/npc.js` | NPC friends and their lines |
| `js/input.js` | Keyboard, mouse, touch and controllers |
| `js/vote.js` | Crew votes |
| `js/stations.js` | The six consoles and the HUD |
| `js/menus.js`, `js/save.js` | Hangar, loot and progress |
| `js/gfx/` | Ships, enemy ships, dragons, rooms, crew and rendering |

### Run it locally

Any static file server works. On Windows without other tools:

```
powershell -ExecutionPolicy Bypass -File tools/serve.ps1
```

`tools/balance.js` runs fights without graphics and reports win rates, for whole voyages or a single ship duel. Use it after changing numbers.

`tools/check-inputs.js` presses every control on every seat and reports any that do nothing.

All ships, characters and names are original. The game is not affiliated with any film, book or game series.
