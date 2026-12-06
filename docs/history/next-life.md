# Next Life: what it had, in case something comes over

Luke's realistic game, built with Claude on 5 and 6 Dec 2026 (14 test builds), then closed so Luke works only on Pocket Life. Its code was in the next-life repo, which Luke is deleting, so this is the record. Nothing here is planned for Pocket Life.

## The idea
- A realistic online survival world and social experiment: one shared world, everything stays as players leave it, real time 1:1, one person per player, death is permanent, no stealing or killing.
- TypeScript, Vite, three.js and Preact. The server was a Cloudflare Worker with a SQLite Durable Object per world.

## What it had
- A real sky: the sun and moon where they really are over Darwin (suncalc), the moon's real phase, stars turning with the real time, a blue hour, and the light, haze and exposure following the sun's height (exposure 0.5 by day up to 2.7 at night, like eyes adjusting).
- A forest like Sons of the Forest: tall firs and pines (EZ-Tree), ferns, bushes, young firs, mossy logs, boulders, sticks and pebbles, from seeded layouts so nothing ever moves. In the shade by day the light eased brighter and warmer over a second or two, so the forest never went dark.
- Smooth on phones: what's drawn depended only on what's near you. Trees full near you, simpler further off, then a picture baked when the world loads and turned to face you (2 triangles). Nearest first, only as many as fit a triangle budget. Ferns, sticks and pebbles only drawn within 10 to 26 m. `npm run budget` failed a push if any view went over (Medium: 1 million triangles, 110 draws). The forest went from 4.2 million to under 1 million.
- Realistic people (MakeHuman, CC0): male or female, 18 to 80, height, weight, 3 hair styles, 9 hair colours, 8 skins, eye colour picked by the server. Walking was worked out in code each frame: feet planted without sliding, heel to toe, knees bending to reach (two-bone IK).
- Names over heads within 10 m, fading over the last 2 m.
- Controls like Pocket Life's: tap to walk (A*), a tap menu with Inspect and Walk here, and Inspect only within 2.5 m (walking over first). First person and running were tried and dropped.
- Needs (health, hunger, thirst, energy) worked out exactly from when they last changed, with no tick, and an alarm set for when someone would die, so they died on time with nobody playing. Standing still, thirst ran out in about 2.5 days, hunger 3 weeks, energy 18 hours.
- Online: an anonymous key per device (the server kept only a hash), 8-letter link codes (once, 10 minutes), the newest device takes over.

## Might be worth bringing over (ideas only)
- The real sun, moon and stars (Pocket Life blends a set look for each hour).
- The near and far drawing with a budget check, for the 1 km world in later.md.
- Needs worked out exactly with a death alarm (Pocket Life's server ticks every 20 s).

## Licences
- All free for a commercial game: EZ-Tree (MIT), MakeHuman (CC0), suncalc (BSD-2), three.js's sky (MIT), meshoptimizer (MIT), Jost and Inter (OFL).
