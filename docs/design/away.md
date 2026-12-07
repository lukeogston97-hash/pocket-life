# Away from the game: your person carries on, sleep and death

How it works now. The full story is in docs/history/design-0.2.19/away.md.

## Away (run by the server)
- Your person stays in the world 24/7. Leaving means Exit, closing the game, or the phone hidden or locked for more than away.comeBackSeconds: the game says bye and closes, so they go away at once. It pings every 25 s and the server closes connections quiet for 90 s. The server ticks every 20 s. No offline play: without the server the game shows Joining or Reconnecting, and it doesn't work out needs itself while the connection is down (the server sends them on reconnecting).
- Cloudflare puts the world to sleep between ticks while nobody is sending anything, and it wakes from storage, so a tick plays someone away on from their last save. They're saved at least every hour (the time is in their record, p.savedAt) and every tick while they're still catching up. Check: away.mjs.
- For the first sleepAfterHours (24) they keep themselves going: stroll near the main pond (within wanderMax) or in their camp, eat from their inventory (below eatBelow), pick berries nearby, drink at the pond (below drinkBelow), feed their camp's fire from their bag (claims.md). They can still die if they run out.
- Then they lie down asleep (in their camp's shelter if there's room: shelter.md). Asleep away, hunger and thirst drop at the asleep rates but stop at asleepFloor (10%), so they can't die; they wake hungry and thirsty.
- Gone for good after goneAfterDays more (7 days away in all): their inventory drops where they slept. Welcome back says how long you have. Others see "away" or "away, asleep" under the name; sleepers lie down. A grave marks where someone died for graveHours.
- Night (content night, the world's clock): Rest fills faster asleep at night (rest.whileAsleepAtNight). Away and autopilot people go to sleep when night starts until morning.
- Age goes up 1 each real year on the person's birthday (ageOf in server/src/needs.js; the game shows Happy birthday). No old age death for now.
- Coming back plays the whole time away through to now first (awayToNow in away.js: the away routine as many times as it takes, then the long sleep's floor; anything left over counts as that sleep, never as hours awake with nothing to eat or drink), then shows Welcome back (how long you were away, what got done, what's left).
- Others' actions (bend, pick, kneel to drink) show via 'act' messages; away people's strolls carry 'then' so watchers see them drink or pick on arrival, and ms (time to arrive) so the watcher's game keeps in step (up to 2.5x). Strollers on screen keep to their route (findPath), never start inside a solid (outsideSolid). Check: strolling.

## Autopilot (in the game)
- In the game but no taps for away.idleMinutes and nothing queued: your person eats, drinks, picks berries, strolls near where you left off and goes to bed in your camp's shelter, using the normal task queue. The task list says Autopilot and what they're doing; any tap takes over.

## Your task list carries on
- The Menu, the Camp panel and What's new don't stop your person: they keep going behind it (only taps wait). Maintenance stops everything.
- Leaving: the server carries on with what's left of the list, every kind of task, the way the game does it, with the same rules (camps, tools, weight, reach); something that has gone is skipped.
- Hungry or thirsty: they eat and drink, then carry on. Tired: sleep until rested, then carry on. Night alone doesn't stop the list; once it's done they go to bed. The long sleep after a day away stops it; what's left waits.
- Sitting by the fire holds the rest of the list until the fire goes out. Every 15 minutes (SIT_CHECK in away.js) a sitter checks their needs and gets up for bed (night once the list is done, or Rest under sleepBelow), a drink or berries, then carries on with the usual away routine. Running out of Rest while sitting stands them up as they collapse. Check: tasks.mjs G.
- Coming back: what's left is back on your list where the server has you; Welcome back says how many things got done.
- How: the game sends { t: 'tasks', list } 3 s after the list changes, and straight away when leaving (moving.js sendTasks). The server keeps p.tasks (tasks.js cleanTasks: only real kinds and fields). Away, decide (away.js) calls taskStep after drinking and berries: a walk, then a 'work' plan for the task's seconds, then finishTask runs the same actions.js handler a player's message would (actAs). Placing adds the build next. hello sends what's left back (tasksBack). Autopilot's own little jobs aren't sent. Admin: a person's page shows their task list, with Clear task list. Checks: tasks.mjs and tasks_away.
- A schedule (things at set times) is planned as its own thing, in the Schedule tab beside Tasks (Coming soon). The server's task runner is built so a schedule can hand it tasks too.

## Settings
- content rules "away": wanderMin, wanderMax, strollSpeed, eatBelow, drinkBelow, sleepAfterHours, goneAfterDays, graveHours, idleMinutes, sleepBelow, asleepFloor, comeBackSeconds. Night: content world "night" and settings.worldTimeZone (server needs.js isNight, morningAfter, hourAt).
