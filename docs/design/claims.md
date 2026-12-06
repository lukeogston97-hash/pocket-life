# Claims: your campfire claims the land round it

How it works now. The full story of how it got here is in docs/history/design-0.2.19/claims.md.

- Players call a claim a camp (wording.md); the code, the server and the admin say claim. Rules: content "claims" (radius 10, spawnRadius 16, ringShowsWithin 25). The server decides (server/src/claims.js); the game shows it (the end of game/placeables.js). The shared rule for where one can go is claimProblem in game/rules.js.
- Your first campfire becomes your claim when you light it: radius m round the fire. It's yours only while the fire burns, with no grace period. Once it's out (fuel ran out, or put out), the land is free and the cold fire is anyone's to pack up or take apart. Lighting it again claims again if the spot is still free.
- One claim each (your own camp's, or the one you're in). Any other fire you light is just a fire.
- A claim can't overlap another (fires under 2 x radius apart) or reach into the free area round the main pond and the start (spawnRadius from the pond's middle). A fire lit there is just a fire; anyone can still place and build there.
- Inside someone else's claim you can only walk through. The server stops placing, building, picking up, chopping, mining, picking, cutting grass and any use of their fire, with "This belongs to <camp name>". Tap menus there say "<camp name> · Only its members can use things here" with Walk here only. Autopilot and people away leave other camps' bushes alone. The admin can do anything anywhere.
- Fuel: a stick burns 15 min, a log 12 h, and a fire holds 7 days at most (content placeables.campfire.fire), the same as the away timer.
- Players see: a faint ring at the edge (green yours, white others, within ringShowsWithin m), a tag when walking in ("Your camp" or its name), the fire's tap menu title (whose, fuel left), and while placing a campfire, the claim it would make and why it can't, if it can't.
- While you're away your person strolls in their claim, puts sticks and logs from their bag on the fire when there's room (logs first, waiting for half an hour of room), and walks to the pond to drink.
- Your claim is your camp (societies.md): lighting your first fire starts both, only the leader can put the fire out, and the fire going out ends both.
- Crates (storage.md) and shelters (shelter.md) only go in your own camp, only your camp can use them, and anyone can once the camp ends.
- Not built yet: a claim marker other than the fire, more water for a bigger world (later.md).
