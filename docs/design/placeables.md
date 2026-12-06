# Placeables: campfires, fuel, sitting, the placing grid, flat ground

How it works now. The full story is in docs/history/design-0.2.19/placeables.md.

## Placed things
- A generic system for things you put down and build. Data: content placeables (buildSeconds, buildVerb, solid, size, keepClear, front, inCamp, and optional fire, seats, storage, bed, madeWith); the item that places one has places: <id> and shows a Place button in the Inventory.
- Placing: a ghost with a green or red outline follows taps on the ground, with Turn, Cancel and Place on a bar at the bottom. Your person walks there, puts it down as an unbuilt site, then builds it (pieces move from a pile into place). An unbuilt site can be packed up. Placed things are solid to walk round (addSpot).
- Server: world.placed [{ id, kind, x, z, rot, built, fuel, lit, at, ... }] (placed.js); actions place, build, unplace, apart, fire, sit. Game: placeables.js, which adds its tasks to TASK_KINDS in moving.js.
- How a placed thing looks comes from the data: placedModel(item) picks a builder by the item's look.shape (PLACED_SHAPES). A builder gives { model, R, pieces, fuel, burns }: pieces move into place as it's built, fuel shows how full a fire is, burns go black once burnt. A shape with no builder is drawn as its item, set down whole. Check: placed_kinds (adds a drying rack from data alone, in the check only).
- Dug with a tool (the farm field): a placeable with madeWith has no item. It's dug with that tool on the tool bar (the same ghost, with a Dig button), is ready straight away, can only be flattened again with the tool, and can be kept to your own camp (inCamp). farming.md has the rest.
- Holds things: a placeable with storage { squares } (storage.md). A bed: bed { ... } (shelter.md).
- Pack up (back into your inventory, built or not) and Take apart (back into its parts) are for whoever built it (th.by) or the admin, once it's out (a fire not lit) and nobody is sitting by it or asleep in it (inventory-and-menus.md).
- No grass grows through any placed thing.

## Campfire
- Recipe: 1 log + 2 sticks + 2 stones (weight 18, its parts). Built in 10 s. The recipe's sticks go into building it, so it starts with no fuel.
- Fuel (content placeables.campfire.fire): a stick burns 15 min (secondsEach), a log 12 h (otherFuels.log), at most maxFuel sticks at once, and a fire holds 7 days at most (maxHours). It needs at least 1 stick to light (lightSeconds 3). Fuel only burns while lit, keeps burning while players are away and goes out by itself (lazy: fuel ms as of at, no ticking).
- Tap menu: Light fire / Put out fire, Add fuel (Add 1 stick, Add n sticks, Add log), Sit by the fire (while lit), Cook (cooked fish: needs-and-crafting.md), Pack up, Take apart, Inspect, Walk here. The teepee of sticks shows how much fuel is in it; flames and one warm light (the nearest lit fire) while lit.
- Lighting your first campfire claims the land round it and starts your camp (claims.md, societies.md).

## Sitting by the fire
- 6 seats, 1.7 m from the middle (seats in the data). One tap: your person walks to the nearest free seat and sits until you tap yourself for Stand up, give another task (it stands them up and starts straight away), Stop all, or the fire goes out (the game checks each frame).
- The server keeps p.sit { fire, seat, until } with until a year off (SIT_OPEN), so the person stays sitting while away (away.js plan 'sit', getting up for bed, a drink or berries: away.md) and the game carries on sitting when you come back.
- Sitting never goes into the ground: the hips sit the thighs' thickness above it, each leg rests on the ground out in front (tipped up where it rises, down where it falls; one a little raised), and the tunic is shortened to just above the ground round it. sitPose in placeables.js, for you and everyone else; the sizes come from the person (people.js: each leg's thickness, the tunic's length and hem). Check: campfire (here, and both body shapes all over the world facing 8 ways, none 2 cm under).
- Sitting fills stamina fastest (stats energy whileSitting).

## The placing grid
- Placed things go on an invisible grid of 1 m squares (PLACE_GRID in rules.js; the server snaps every place and admin move itself). A thing's middle is the middle of a square. Each placeable has size in squares ([across, deep], 1 x 1 if left out) and faces one of 4 ways (Turn). The outline is the squares it takes. Things you place start off facing you. The walking grid (findPath) is separate, half a metre.
- While you choose a spot, the grid's squares show faintly round it (fading by 3.5 m, bending with the land: placeGrid), and small circles show each seat round a campfire and a crate's front. They go once it's chosen.
- A front (metres out from its middle the way it faces: frontSpotOf in rules.js, shared): your person walks there to put it down, build, open, pack up or take apart (goNear; nearThing in server tasks.js for people away).
- Side by side: every square of a placed thing is skipped in the ground check, so placeClash and keepClear decide between placed things (campfire keepClear 1.5, room for its seats). Nothing you can't walk over goes on a thing's front, and a thing's front can't be inside something (frontClash). "Too close to the campfire" names what's in the way.
- Spots where the ground rises and falls more than settings.placeMaxRise (0.5 m) say "Too steep here".

## Flat ground
- The ground under each placed thing is levelled (land.js setFlats: flat out to 1.4 m past its edges, blending back by 2.8 m, since the land's triangles are 2 m). Every corner of every land triangle under a square goes all the way to its level and is held there (cornersUnder), and things that share land corners are one group at the oldest one's level (levelPlaced passes the ids, so every game works it out the same, oldest first). The placing ghost shows the level it will get (levelFor). It goes back when the thing is removed. The pond's bank never changes, so things right by the pond can be a little off.
- Loose items and grass move with the ground. Trees, rocks, bushes and tall grass near a placed thing move up or down by the least the ground under them moved, so no edge is in the air (liftNear in world-build.js). Only how they're drawn moves (t.lift; the admin's moves are t.off), never the layout. Check: flat_rows.
