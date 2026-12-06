# Basics: look, clock, age, needs, walking, controls

How it works now. The full story is in docs/history/design-0.2.19/basics.md.

## The game
- Soft low-poly 3D like SEED, minimal UI like One Hour One Life. Luke is very particular about the look: don't restyle without asking.
- One person per player. When you die you start as a new person in the same world. Players are 13+. Deaths: hunger, thirst, tiredness (old age, animals and accidents later). No PvP.
- Don't add words players see that Luke hasn't asked for (he had "It runs on Darwin time" taken out): ask first.
- Start-from-nothing world. Every item has a whole-number weight; you carry settings.carryCapacity (60): twine, berries and seeds 1; sticks, stones and small parts 2; medium handles, planks and the tools 4; the long tool handle 6; logs 10; placeables weigh their parts.
- Home storage can't be taken, but if a player is gone too long and upkeep lapses, it goes out to the world.

## Clock and worlds
- One real 24-hour clock and real dates for the whole world: settings.worldTimeZone (Australia/Darwin for Oceania; worldNow() in game/you.js), so day and night are the same for everyone.
- Worlds (content regions): Oceania, Europe, Americas, each its own world on its own time. The world picker is under Play on the main menu: only Oceania is open; tapping another shows this world's view at that region's time of day with "<Region> is coming soon", drawn fresh (every tree standing, bushes full, no items, campfires or people: setFresh in screens.js, freshLook in core.js). Each will be its own Durable Object world later.

## People
- Make your person: male or female (male the default, short hair), age 13 to 90 (looks.age), going up a year per real year. There's no New person: you get a new one when yours dies or leaves the world.
- Names are one of a kind: a new person can't take a name someone in the world has (playing, away or asleep); capitals, spaces and look-alike letters don't count. The names of the dead, people gone, people who left and banned players are free again. "Someone in the world already has that name. Try another one." The server decides (nameTaken in persons.js, the create action); the admin's Rename refuses one too. settings.autoName is off in the real game (the checks switch it on and give each page its own name). Checks: cheats.mjs F, admin_extras.mjs D, menu.

## Needs
- Realistic: hunger lasts about a day, thirst about 16 hours awake; no water for about 3 days or no food for about a week and you die (content rules stats).
- Berries are picked one at a time from berry bushes (a full bush holds 5, growing back one by one, full again after regrowHours) and eaten one at a time (+10 food). A drink at the pond gives +15 water. About 30 berry bushes (berryBushes.extra adds them in the wider world on their own random numbers).

## Walking
- Your person walks round rocks, logs, stumps, tree trunks and the pond. Bushes, berry bushes and farm fields are walked through but still take room (WALK_THROUGH; solidAt skips them unless asked for all). Routes are found on a half-metre grid (A*, findPath in moving.js), cutting corners where the line is clear; stuck for 1.5 s means one new route, then "Can't get there". People strolling while away follow the same routes on screen.
- Working on something, your person stands on the side facing it, or the nearest clear side (standSpot in moving.js). Still out of reach, they say "Can't get close enough" straight away.

## Controls (the same on phone and computer)
- Tap the ground for a small menu with Walk here (a faint ring shows where); a quick double-tap walks straight there. Tap a thing for its tap menu (wording.md, Tap menus); right-click or holding a finger down opens it too.
- A tap goes to the first thing under it that you can see. Small things have a bigger invisible tap area (HIT_MAT: loose items, the campfire), which only counts for a tap that meets the thing itself or nothing else at all; near misses (a finger's width from a stick, a stone or another person, whose body counts as theirs) only count on nothing else. Code: pickTarget and realHit in input.js. Check: tap_accuracy.
- A walk joins the end of the task list, so it never interrupts anything.
- On a computer, W A S D move the camera, Q and E turn it, R and F tilt it. The view stays where you put it: a round locate button under Menu shows while it's off your person, and it (or Space) brings it back. While the view is off them, Q and E turn round the middle of the view. Code: followPlayer in camera.js, backToYou in input.js. Check: camera_back.

## The screen
- Dark glass like SEED, as little on screen as possible, icons only. All pop-ups, sheets, tap menus, labels and Make your person use the same glass (the theme is at the top of style.css). Don't restyle without asking.
- Top left: the info card (name · age, date and time, online dot), with the task list under it at the same width. The task list has a Tasks and Schedule pill (Schedule says Coming soon), shows "Waiting for a command" when empty and Autopilot once autopilot takes over ("Taking a break", "Sleeping"). Folded to one line: Now, its number and +5 for what's after, with an arrow; tap it for the next 2, +3 more and Stop all (all of them 5 at a time, then scrolls); tapping the world folds it. The Now task counts as 1, matching the numbers over things. Each task has an x.
- Top right: the Menu button. Bottom left: needs as rings with icons (tap for names and numbers; a low need pulses red, under 10% it flashes). Bottom right: Say and Inventory (with a weight badge).
- Say opens a chat bar along the bottom (above the keyboard, with the last 6 lines); it stays open after sending and closes when you tap the world or press Escape; the bottom buttons hide while chatting.
- Main menu: the first screen, with Play ("as Name · age" or "Make your person"), What's new, Settings and Feedback over a live view of the world, the camera circling the main pond (menuCamera). It joins the world as a watcher (hello with watch: true; not counted as playing); Play sends a second hello on the same connection.
- Escape or the Menu button opens the pause menu: Back to the game, Exit (to the main menu; your person goes away: server leave()), Camp, What's new, Settings, Feedback, and Admin for the admin. Make your person has a Back button.
- Panels you only look at close with Close at the top right; pop-ups that ask something keep their own buttons (Back to the game, Carry on, Send, Cancel).
- On a computer (wide screen and a mouse) the corner cards and buttons are 1.2 times bigger. With a finger, admin chips and buttons are at least 38 px tall.
- A phone held sideways (under 560 px tall): Make your person puts its sheet down the right with your person on the left, and the inventory gets more of the height (style.css; renderCreator in people.js). Check: sideways.
