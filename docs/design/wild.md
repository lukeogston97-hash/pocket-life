# The wild, clearing land and apple trees

How it works now. The full story (Luke's rethink of trees, rocks, bushes, boulders and grass on 28 Nov 2026) is in docs/history/design-0.2.19/wild.md.

## The one rule: the wild always grows back, your camp is yours
- Using things works anywhere except someone else's camp, and they grow back in the same spot: chop a tree (its stump grows back), pick berries or apples, cut grass, mine a boulder (it refills).
- Clearing only works in your own camp, and what you clear never comes back there: Clear stump (stone axe, 1 log), Clear bush (stone hoe, 1 stick, and a berry bush's berries fall), Clear grass (stone hoe, its twine if grown), Clear boulder (stone pickaxe, 6 stones). Times and what falls: content world "clearing" and chopping.stump; energy: energyCosts.clear.
- Out in the wild those show greyed with "Only in your camp"; in someone else's camp the menu says whose camp it is. The server refuses the same (actions.js clear, chop for stumps).
- Rocks are loose things like sticks and stones: Mine rock anywhere with the pickaxe for 3 stones, and one mined rock comes back somewhere rocky every rockBackHours (not the same spot).
- A stump you leave in your camp still grows back: clear it to keep the land clear.

## The wild tops itself up (server/src/nature.js topUpWild)
- The world keeps the wild as thick as it was laid out, not a fixed total: the wild is everywhere outside camps, so the more land camps take, the less wild there is, and nothing gets squeezed into what's left.
- Something gone from the wild comes back at its own laid-out spot: a mined rock, or something cleared in a camp that has since ended. The admin's removals (world.removed) stay gone.
- One of each kind at a time (content world "wild" everyHours, rockBackHours). The wait starts when something goes and is kept with the world (world.wildAt).
- Never inside a camp, never within awayFromPeople (15 m) of anyone, never on something placed, and only while that kind is under growsBackTo per cent.
- It comes back young: a tree drawn small, growing up in the time a stump takes (Chop tree greyed with "Ready in" until then), a berry bush with no berries yet, grass as stubble; rocks and boulders whole.
- When a camp ends, its land is the wild's again and slowly grows back over.
- Loose sticks and stones never turn up inside a camp or within 8 m of anyone (LOOSE_AWAY in nature.js).

## Apple trees
- 24 of the world's leafy trees you can walk up to are apple trees, 3 near the start, at least 6 m apart (content world appleTrees, its own seed, so the layout never moves). The server learns which from the layout (layout.apples).
- 4 apples each, picked one at a time (Pick apples), one growing back every 6 hours (sources.appleTree: holds 4, regrowHours 24). The server keeps world.apples { tree: [count, from] }, the same maths as berries.
- An apple weighs 2 and is eaten raw for +20 food. Apple seeds: an apple and a sharp stone (kept) on the craft mat.
- Chop an apple tree: a log, 2 sticks and its apples fall. Its stump grows back into an apple tree.
- The apples are one InstancedMesh (world-build.js) on the crown's surface (crownSurface). Tapping one is tapping its tree.

## Apple trees on farm fields (farming.md)
- Apple seeds on a farm field in your camp grow in a day: a sprout, a young tree, then a full tree with 4 apples, the size of a wild one.
- It needs the 8 squares round its field empty (room 1), so its leaves don't cover other fields and taps land where you mean. Planting next to anything placed is refused ("It needs the squares round it empty"), and nothing can go in those squares afterwards ("Too close to the apple tree"). Rule: roomClash in rules.js, shared with the server.
- Picked like a wild one. Chop tree leaves a stump on the field that grows back in a day (tree.stumpBackHours), so clearing and replanting is never quicker. Clear stump gives a log and leaves the field empty. Flatten farm field loses the tree.
- A young or grown tree on a field, and its stump, are in the way like a wild one; a sprout isn't.

## Admin
- Settings, The wild: how often a tree, a bush and tall grass come back, a boulder, a mined rock, and how full the wild grows back to.
- Tap a young tree: Grow up now. Tap a picked apple tree: Fill with apples. A farm field's Grow now grows its tree back too.
- Regrow everything grows young trees up, fills every apple tree and brings back everything gone from the wild at once (never inside a camp or on something placed).
- World tab counts young trees and apple trees (how many picked).

## Checks
- wild.mjs (server, in server_tests): clearing only in your camp with the right tool, what falls, nothing cleared coming back while the camp is there, the wild growing back (its wait, never near anyone or on something placed, how full), loose sticks never in camps, apple trees wild and on fields, away tasks, the admin.
- wild (the game): apple trees picked and chopped, Only in your camp, clearing a bush in a camp (both phones), apple seeds on a field and its squares, Grow now, the stump, a young tree drawn small.

## Later (not decided)
- Other fruit trees, nut trees, other woods. Autopilot and people away picking apples by themselves (a task list already carries on with Pick apples). With the world 100 m square, about 25 camps would cover the land you can walk on; the 1 km world (later.md) fixes that.
