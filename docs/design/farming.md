# Farming: the stone hoe, farm fields, seeds and crops

How it works now. The full story is in docs/history/design-0.2.19/farming.md.

## What players do
- Stone hoe: a hoe head (1 plain stone and 1 twine: a hoe scrapes, it doesn't cut), then the hoe (the head, a long tool handle and twine). 30 uses. A tool: it only works from the tool bar.
- Dig farm field: on the ground's tap menu only in your own camp, while you carry a hoe (greyed "Equip your stone hoe" if it's only in your inventory; not on the menu outside your camp). Choosing the spot is like placing a campfire (ghost, green or red square, Turn, Cancel) with a Dig button. Tap more spots to dig several (up to 20, "Dig 3"); a tap on a chosen one takes it off; Turn turns them all. Each takes a use of the hoe and energy (energyCosts.dig), 8 s of digging with the field taking shape.
- A field is 1 m square (one grid square), side by side with others, a low bed of soil with rows; no grass grows through it. People walk over fields and the bushes on them. Every field sits flush on slopes (placeables.md, Flush on slopes; check flat_rows).
- Flatten farm field (the hoe on the tool bar, 4 s): back to grass, and whatever grew is lost (the menu says so: "The berry bush is lost"). A field can't be packed up or taken apart ("Flatten it with a stone hoe").
- Seeds (their own Seeds heading in Recipes):
  - Berry seeds: 1 berry + a sharp stone (kept) on the craft mat. A berry bush grows in about a day.
  - Apple seeds: 1 apple + a sharp stone (kept). An apple tree grows in about a day and needs the squares round it empty (wild.md).
  - Grass seeds: Gather seeds on any grown tall grass, wild or on a field (3 s, 1 grass seeds, leaves it cut). Tall grass grows in about 6 hours.
- Plant (tap the field, 3 s kneeling): one packet, one crop per field, one field at a time. It grows by itself (crops.<kind>.growHours): a sprout for the first third, then young and getting bigger, then grown. No watering for now.
- A grown berry bush is picked like a wild one (one at a time, 2 with the knife on the tool bar, growing back one by one). Grown tall grass is cut like a wild clump (1 twine, stubble till it grows back), and Gather seeds works on it too.
- Tap menu notes: "5 left", "Ready in 40 min" (greyed); while growing, the crop's action greyed with "Ready in 5 h". Inspect: "Dug and ready for seeds", "Berry bush sprout · ready in 18 h", "Berry bush · 3 berries", "Tall grass · ready to cut".
- Camps: others can't dig, plant, pick or flatten in your camp. If the camp's fire goes out, its fields stay and anyone can use them.
- Away: dig, flatten, plant and harvest carry on from the task list (server/src/tasks.js).

## How it's built
- Data: items hoe-head, stone-hoe, berry-seeds, apple-seeds, grass-seeds; their recipes; placeables.field with madeWith (the tool that digs it, no item), makeSeconds, makeVerb, flattenSeconds, inCamp, size and look; crops (seed, on, growHours, plantSeconds, like: the source or plant whose picking rules it follows; room for the apple tree); energyCosts dig and plant.
- Server: a field is a placed thing, built from the start; its crop is th.crop = { kind, at, berries }. How grown comes from `at` (rules.js cropGrowth and cropStage, shared), so nothing ticks or saves while it grows. Actions dig, flatten, plant and harvest (actions.js), each with a LIMITS entry, the time guard (worked) and the camp check. Views send ages, not times, so phone clocks don't matter.
- Tall grass on a field: the crop's like is a plant (tallGrass); rules.js plantAsSource turns it into a source that holds 1 (so picking, growing back, Grow now, Regrow everything and away tasks work as for berries), plantCut sets when it grows back, and its numbers are the wild plant's. harvest and cut take do: 'seeds'; cutNo says do: 'seeds' so the game takes back the seeds.
- Game: placeables.js. Fields come from PLACEABLES (a placeable with madeWith has no item); fieldModel draws the bed (shared shapes), drawCrop the stages (checked once a second), grassPatch the grass. Each step shows straight away and the server puts it right if it said no. Grass under a field is hidden (levelPlaced, refillDetail).
- Grown berry bushes on a 1 m field keep the wild size on average, just less spread out sideways (cropParts).

## Admin
- A field's tap menu: Move, Grow now (grown and full), Remove. Regrow everything grows every crop too.
- Settings, Farming: Planted crops grow in (h), one number for every crop while set (cropGrowHours); not set, each crop keeps its own time (live.js CROP_OWN, the game's c.ownMs).
- World tab counts fields and how many are planted.

## Checks
- farming.mjs (server, in server_tests): digging only in your camp, on the grid, the hoe and its wear, no packing up, flattening, planting, growing, picking (2 with the knife), someone else's camp, away tasks, Grow now, Regrow everything, the live grow time; G: grass seeds. wild.mjs Z.
- farming (the game): Dig farm field in and out of the camp, digging, no grass through, planting, the stages, Grow now, picking with the knife, the other phone, Flatten farm field. grass_field: grass on fields.

## Later (not decided)
- Watering, more crops (each a crops entry with its own seed and like), scarecrows or fences, crops that die if left, autopilot picking your own bushes. Farming is the most generous thing in the game (later.md).
