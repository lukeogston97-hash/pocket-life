# Shelter: the basic shelter, and sleeping in it

How it works now. The full story (the look, name and recipe Luke picked) is in docs/history/design-0.2.19/shelter.md.

## What players do
- Basic shelter, a lean-to: made on the craft mat (Building) from 3 logs, 8 sticks and 4 twine; weighs its parts (50). An item you carry and place, like the campfire.
- Placed in your own camp only (inCamp): 2 x 2 squares, turned 4 ways, its open front shown by a circle while placing and starting off facing you. Built in 20 s. Solid on all 4 squares.
- Tap menu: Sleep in shelter ("Twice as good as the ground", or greyed "Someone's asleep in it"), Pack up, Take apart, Inspect, Walk here. In someone else's camp: only its name and Walk here.
- Sleep in shelter walks to its front, then your person lies inside along its width, face up. Lying down ends the task list, as Sleep does. Tap yourself for Wake up: back out at its front, facing out. Any task wakes you.
- Twice as good as the ground: Rest and Health fill twice as fast, Hunger and Thirst drop half as fast.
- One sleeper at a time, from your camp; anyone once the camp ends. While someone's in it, its title and Inspect say so, and Pack up and Take apart are greyed ("Get up first" for you, "Someone's asleep in it" for others; the server says the same).
- Everyone sees the sleeper lying inside it, playing or away.
- Away: when your person goes to bed (night, once the list is done, or tired), they walk to your camp's shelter and sleep in it if there's room, else on the ground. The long sleep after a day away is in it too. Sleep in shelter on your task list carries on while you're away. Coming back, you wake up at its front. Autopilot uses it too.
- Tall people's feet poke out of the ends a little (people are about 2 m, the shelter 2 m wide). Luke can say if it should be wider.

## How it's built
- Data: placeables.basic-shelter: bed { sleepers: 1, better: 2, at: [0, -0.05] } (at: where the sleeper's middle lies, z out the way it faces), size [2, 2], front 1.25, solid 1, inCamp, buildSeconds 20. Its look is parts (posts, top beam, roof sticks, cross sticks, twine). Any placeable can be a bed the same way (adding.md).
- Shared rule: rules.js needsStep, where better multiplies what sleep fills and divides what it drains (the server's advanceStats and sleepMs, and the game's needs tick).
- Server (placed.js): bedOf, bedFront, sleepersIn, bedFree, bedBetter, freeBedFor, outOfBed. A sleeper has p.bed; their p.x, p.z stay at its front. The sleep action takes m.bed (built, by its front, your camp, room). Getting up, sitting, collapsing, coming back, the admin's Wake and Move person, and removing the shelter all clear p.bed. Away: decide walks to a free bed (strollTo, then 'bed'); advanceAway walks there for the long sleep. tasks.js has a 'bed' task.
- Game: placeables.js (bed, lieInBed, outOfBed, myFreeBed, the bed task, the tap menu, solidSpotsOf for things bigger than 1 x 1), moving.js setSleeping (YXZ turn order only while in a bed), others.js (o.bed, drawn lying inside; sendMove sends nothing while you're in one), needs.js (better).
- Admin: Move waits while someone's asleep in it; Remove gets the sleeper out (they sleep on, on the ground at its front). The World tab counts shelters and how many are slept in; a player's page says "asleep in a basic shelter".
- Checks: shelter.mjs (server, in server_tests) and shelter (the game).

## Later (not decided)
- A bigger shelter for 2, a bed of dry grass inside, leaves on the roof, shelter from weather or animals at night, sitting in it.
