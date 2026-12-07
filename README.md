# MONSOON DERBY — Night Match in the Rain

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/phothan26/makefun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/phothan26/makefun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A 2D top-down night derby for the [make.fun soccer game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600). Meridian Harbour (deep teal) host Cinder Rovers (burnt ember) at the coastal Stadion Senja for a five-minute match played in a monsoon downpour under four floodlight towers.

Rain is not decoration — it is the twist. The downpour shifts through the match (drizzle → steady rain → monsoon downpour → easing), and the wet grass changes how the ball behaves: passes skid faster and further on a soaked pitch, shots stay low and skip off the wet grass, players can slip if they sprint too long on a flooded patch, and puddles slow a rolling ball and spray water. Lightning flashes light the whole stadium at every phase change while the crowd under their umbrellas roars, waves and surges when a goal goes in.

Everything is drawn procedurally on canvas (no image assets, no network, no libraries): deep blue-green wet grass with shining mowing stripes, glowing chalk lines, live rain streaks and splashes, puddle reflections, long soft floodlight shadows, a grandstand ringed with tiny crowd dots and coloured umbrellas, and advertising boards in teal and ember. All sounds are synthesised with WebAudio: rain patter that follows the phase, kick thuds, referee whistles, crowd roars and distant thunder.

## How to play

- **Win the derby**: score more than Cinder Rovers in 5 minutes of match time (a 90-minute clock, accelerated). Half-time at 45:00, teams swap ends. If it is level at full time, golden goal — next goal wins.
- **Move** with Arrow keys / WASD. You steer the highlighted player (the ring marker), always the Meridian player nearest the ball.
- **Pass** with X or K: the ball goes to the best-placed teammate in your facing direction, with a lead so the pass travels. Chain completed passes to build the **FLOW** meter — at a full ×5 chain your next shot gets extra power and accuracy and the crowd chants.
- **Shoot** with C or L: hold to charge power. A charged shot rises and dips; a low shot skids off the wet grass. Aim away from the keeper.
- **Sprint** with Z or J: drains stamina. An exhausted player is slow and cannot sprint. Sprinting across a flooded patch in heavy rain risks a slip.
- **Switch player / call for the ball** with Space. **P** pauses, **M** mutes, **R** restarts.
- **Tackle** by walking into the ball carrier — a well-timed challenge wins the ball cleanly.
- The Rovers press your carrier, cut passing lanes and shoot when they get in range; their keeper dives, parries shots wide and catches weak ones, and a parried ball can fall for a rebound.
- The scoreboard shows both teams, the score, the match clock, the half and the rain phase. The HUD also carries the FLOW meter, a team stamina readout, the shot-power bar while charging, a rain gauge and a pitch minimap.

## Run it

Serve `game/` with any static server — for example `node serve.ts`, then open http://localhost:8080 — and play in a desktop browser. No build step, no network requests, no external files.

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` into `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with the vendored make.fun library.
