# Needs, crafting, tools, chopping, mining, fishing and cooking

How it works now. The full story (recipes as chains, the timing pass, the balance pass, what Luke picked each time) is in docs/history/design-0.2.19/needs-and-crafting.md. Every number here lives in content/*.json; the numbers below are only to show how they fit together.

## Needs
- Rings: Health, Rest, Hunger, Thirst, Stamina (content rules stats).
- Hunger empties in about a day and no food kills in about a week (Luke: keep it, it brings people back daily). Thirst lasts about 16 hours awake; no water for about 3 days kills. Asleep, hunger and thirst drop slower (whileAsleep).
- Rest: drops awake, fills asleep (faster at night). Tap yourself for Sleep / Wake up; any task wakes you. Running out of Rest doesn't kill: you collapse asleep where you stand (p.collapsed) and can't wake until Rest is back to wakeAt; others just see sleeping. Away and autopilot people sleep when Rest is under away.sleepBelow, until full.
- Health heals 4 an hour (8 asleep) when nothing is empty.
- Stamina (id energy) is short term: full in about 10 minutes (perHour 600; faster asleep, fastest sitting by a fire). Every task and walking spends it (energyCosts, used by the game and the server). Below slowBelow (20) you're out of breath: walking and tasks take slowBy (1.5) times as long (slowness() in needs.js; walks send sp so others see it). It never stops you and isn't deadly.

## Crafting
- On the craft mat (inventory-and-menus.md); Make is checked by the server ('craft'). A recipe's keeps are tools it needs on the mat but doesn't use up (recipeWants in rules.js; the server takes only needs, and a kept tool on the tool bar takes a use).
- Rules for new recipes: 2 or 3 things, at most 2 of each, and no two recipes wanting the same things on the mat (the mat finds a recipe by exactly what's on it; worlds.py checks).
- Every tool is a blade, a handle and twine. Three handles: short (1 stick + 1 twine: the stone knife), medium (2 sticks + 1 twine: the stone axe and pickaxe), long (3 sticks + 2 twine: the fishing spear and stone hoe). Heads: stone axe head (sharp stone + twine), stone pick head (2 sharp stones + twine), stone hoe head (a plain stone + twine). Sharp stone: 2 stones.
- Materials: sticks from a log with the stone knife kept (5), planks from a log with the stone axe kept (2). Seeds: a berry or an apple with a sharp stone kept.
- Food is only made at stations: the mat never makes a recipe with near; it says to cook it on a lit campfire.
- Removed items: content items "retired" says what one becomes; the server turns any left about into it when the world starts (retireOld in persons.js; check retire.mjs).

## Tools
- Items with tool.uses: a wear bar, the server keeps wear per person (p.wear); each use wears one and it breaks with a message. Tools only work from the tool bar.
- Hands are empty unless a tool is being used right now (startAction({ tool }) sets you.using, resetPose clears it): the axe shows while chopping, the knife while cutting grass or picking with it.
- Looks: every handle is drawn the axe's way (toolHandle in items.js: smooth, six-sided, a flare at the end you hold), with twine where it's tied (look.grip on the short one, look.join / joins on the medium and long ones), and the tools show the same. The hoe head is broad and square-edged, leaning back a little on the hoe. The spear's point is the sharp stone's flake. The axe uses hold 'axe' (head-down along the arm, blade forward; drawHeld).
- Picking up a worn tool: the server sends your person straight after, so its wear shows at once.

## Chopping
- With a stone axe, Chop tree: 1 log + 2 sticks fall and a stump is left, which grows back into a tree after chopping.regrowDays ([1, 2]: each stump its own time, stumpBackMs in rules.js, so the game and the server agree; check regrow.mjs). Clear stump only in your own camp (wild.md).
- Trees are numbered in the order they're laid out (trees[] in nature.js); the server keeps world.trees {index: [stump|young|gone, since]}. Taps find the exact tree from the instanced copy hit (copyOwner). Logs weigh 10 and aren't drawn in your hand.
- The old stumps and fallen logs from the first layout are worked out but not used (skipPut, then noLongerHere in start.js), so nothing else moved.

## Tall grass
- Plants in content world (tallGrass: count, nearStart, its own seed). Cut grass: 1 twine, slower by hand, quicker with the stone knife on the tool bar (a use); a cut clump is stubble and grows back at a random time in regrowHours. Gather seeds: grass seeds (farming.md). The server keeps world.plants {kind: {i: readyAt}}; messages 'cut', replies 'plant' and 'cutNo'.

## Stone and mining
- Loose stones are picked up by hand and still top up as a safety net. Rocks need the stone pickaxe: Mine rock gives 3 stones and the rock is gone; one mined rock comes back every mining.rockBackHours somewhere rocky in the wild (wild.md). Mine boulder gives 5 stones; it stays, looks worn down and can be mined again after mining.regrowDays. Clear boulder (your camp) gives 6 and it's gone for good. About 2 s of mining per stone. Which rocks are boulders comes from the layout (code.md, Guards).

## Fishing and cooking
- Tap the pond for Fish, with a fishing spear on the tool bar (a use each try). A try catches a fish fish.chance of the time. An empty pond or no room for a catch takes no try (no use, no stamina). The pond holds fish.holds for everyone (w.pond { fish, at }; one comes back every regrowMinutes; Regrow everything refills it). The server answers 'fished' (caught, Nothing bites, No fish left, Too heavy to carry). People away don't fish.
- Raw fish can't be eaten. Cooked fish: a recipe with near campfire and seconds, done at a lit fire (Cook fish), using its things up when it finishes. Cooked fish is the best food for its weight (a berry 10, an apple 20, cooked fish 50).
- The walk to the pond's edge always ends on dry ground (pondShape at least 0.9), so drinking and fishing never get stuck.
- The berry is deep red with no cap or stem; berries on bushes and crops take the item's colour.

## Timing and balance
- Luke set the time of every task himself (gathering, mining, chopping, fishing, cooking, placing, building) for a pocket game you pick up every couple of hours: a little grindy but fun. Bigger things take longer and give more. Don't change a time or an amount without asking.
- Supply is far above what 20 players need, and once everything is made, a day's upkeep is about a minute (later.md has what to keep an eye on).
- Ideas Luke hasn't taken up (yet): cooking that runs on the fire while you do other things, fishing as a wait for a bite, one Pick berries picking the whole bush, jobs that keep going while away until the bag is full.
- No families or babies: everyone starts as an adult person they make.
