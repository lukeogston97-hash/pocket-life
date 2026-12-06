# Storage: the small wooden crate, and planks

How it works now. The full story (the basket Luke put off, how crates side by side were fixed) is in docs/history/design-0.2.19/storage.md.

## What players do
- Planks: 1 log + a stone axe on the tool bar, on the craft mat, makes 2 planks (the axe is kept but takes a use). Listed as Planks under Materials. A workbench may come later (the recipe would get "near").
- Small wooden crate: 4 planks + 4 sticks + 2 twine; weighs its parts (26); built in 10 s. Knee high, one square of the placing grid: two planks high all round, a stick in each corner tied with twine, a lid of two planks with cross pieces and a tie on the front.
- Its front is the side with the tie. While placing, a circle shows it and it starts off facing you; your person stands there to put it down, build, open, pack up or take it apart.
- Only in your own camp (inCamp): "Small wooden crates only go in your camp".
- Open crate (its tap menu shows how full: "Empty", "2 of 5 squares") walks over, and its 5 squares show at the top of the Inventory tab, above the tool bar. The inventory opens taller (80% of the screen) while it's there.
- Moving things: tap a square in your inventory (or a tool on the bar) for Put in all (or Put in 3 when only 3 fit), Put in 1, Drop 1 and Drop all; tap a crate square for Take all (or as many as you can carry) and Take 1. Taking out stops at what you can carry. A tool comes out onto the tool bar if there's room and keeps its wear both ways. Dragging works too, both ways. Dragging onto a crate in the world says "Open the crate to put things in".
- The same squares and stacks as the inventory: up to 10 of a thing in a square (or its own stack), tools and placeables 1 each; a half-full square tops up first. Full: "The crate is full". A crate can't go in a crate.
- Its squares go when you close the inventory, switch to Recipes, walk more than about 3 m away, or the crate is gone.
- Only your camp can open it while the camp lasts (others see only its name and "Only its members can use things here"); anyone can once the camp ends.
- Pack up and Take apart are greyed with "Empty it first" until it's empty (the server says the same).
- Inspect: "Holds 7 sticks and 3 berries" or "Empty". Title: "Small wooden crate · 2 of 5 squares".
- While you're away nothing uses it (Open isn't carried on).
- No grass grows through any placed thing.
- Side by side: every square of a placed thing is skipped in the ground check, so things can sit right next to each other (placeClash decides between placed things). Nothing can go on a crate's front, and a crate can't face into something: "Leave room in front of the small wooden crate", "Turn it so its front is clear" (frontClash in rules.js; farm fields don't count). Check: grass_field.

## How it's built
- Data: placeables.small-crate has inCamp and storage { squares: 5 } (any placeable can hold things that way); items plank and small-crate; recipes plank (keeps the stone axe) and small-crate. tools/worlds.py gives the server inCamp, storage and item plurals.
- Shared rule: rules.js storeRoom (how many more of a kind fit).
- Server: a placed thing keeps th.store { kind: n } and th.wear { kind: [uses left] } (placed.js: storageOf, storedCount, storeWear, storable, storeNoun, storeNo, spillStore). placedView sends store and wear while it holds something. Actions putIn and takeOut (actions.js, LIMITS 5 a second) check it's built, in reach and not someone else's camp. whyNotTakeDown says "Empty it first".
- Game: placeables.js (the Open task, its tap menu, title and Inspect words, storeCheck once a second), inventory.js (the crate's squares, Put in and Take, dragging; shown straight away, the server's answer has the last word).
- Admin: Empty it on a crate's tap menu (what's in it goes on the ground round it, tools keeping their wear; in the Log as Empty storage). Remove puts what's in it on the ground too. The World tab counts crates and how many hold things.
- Checks: storage.mjs (server, in server_tests) and storage (the game).

## Later (not decided)
- The woven basket, a bigger crate (10 squares), a workbench for planks, a put-in task that walks over (or carries on while away), your person using the crate while away, food going off with a drying rack, trading between camps.
