[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Leo-siri/ember-banner/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Leo-siri/ember-banner/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Ember Banner

A complete turn-based tactics campaign in the browser: lead Serah's company of
seven across three chapters — the river ford, the pinewood ambush, and the
Warlord's gate. Rout every enemy force; if Serah the Banneret falls, the
campaign is lost.

## How to play

- **Select & move:** click a blue unit, then a blue-highlighted tile. The red
  ring shows where it can strike from the hovered destination, with a dotted
  path preview. Movement costs vary by terrain.
- **Attack / heal:** after moving, click a red-ringed enemy to attack (or a
  green-ringed ally to mend, for the Mender). Click the unit again to wait.
  You may also attack without moving. The side panel forecasts damage, hit
  chance, crit chance, and whether the enemy can counterattack.
- **Terrain matters:** forests give +1 DEF and 20% avoid but cost 2 movement;
  highlands give +15% accuracy; the gatehouse gives +2 DEF and mends 4 HP per
  turn; rivers and peaks are impassable. Embermage and Hexer magic ignores
  terrain defence.
- **Company:** Banneret (lord), two Blades, a Longbow (range 2–3, no counter
  at range 3), an Outrider (MOV 8), an Embermage (range 1–2 magic), and a
  Mender (heals). Enemies field Brutes, Raiders, Bowmen, Hexers, and finally
  Varg the Warlord. Enemy AI picks targets by expected damage, kills, wounded
  focus, and exposure, and prefers cover.
- **Campaign:** three chapters with escalating enemy forces. Between chapters
  the company rests (fallen allies return at half health) and you choose one
  boon: +2 Attack, +6 Max HP, or +1 Movement for everyone. The victory screen
  rates your campaign S/A/B/C by turns taken and survivors.

## Controls

| Input | Action |
|---|---|
| Mouse click | Select unit / move / attack / heal / buttons |
| Arrow keys or WASD | Move the cursor |
| Enter or Space | Confirm at the cursor |
| Esc | Cancel selection (after moving: wait) |
| E | End your phase |
| Tab | Cycle to the next ready unit |
| 1 / 2 / 3 | Choose a boon between chapters |
| R | Restart the campaign |

## Running

Static files, no build step, no network requests. Serve the folder with any
static HTTP server and open `game/index.html`, e.g.:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000/game/
```

Add `?seed=N` for a different battle seed. `?shot=start|play|deep|end`
stages the screenshot scenes by playing the real rules with the built-in AI.

## Structure

```
game/index.html        page shell (canvas + status line)
game/src/config.js     terrain, unit classes, chapters, boons, balance data
game/src/world.js      pure game rules: movement, combat, AI, win/lose
game/src/render.js     all canvas drawing (board, units, HUD, screens)
game/src/main.js       UI state machine, animation pacing, event wiring
game/src/input.js      DOM mouse/keyboard → logical coordinates
game/src/audio.js      WebAudio-synthesised sound effects
game/src/random.js     seeded RNG + per-tile decoration hash
game/src/shots.js      screenshot staging via real AI-played states
tests/logic.test.mjs   headless rules test (node tests/logic.test.mjs)
screenshots/           1-start / 2-play / 3-deep / 4-end (1280×800)
main.ts, serve.ts, vendor/   make.fun kit harness (unmodified)
```

`world.js` has no DOM dependencies, so the exact rules that run in the
browser are verified headlessly:

```sh
node tests/logic.test.mjs
for f in game/src/*.js; do node --check "$f"; done
```
