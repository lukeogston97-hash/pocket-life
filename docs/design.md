# Pocket Life: design notes

Luke's mobile "life in your pocket" game: SEED meets One Hour One Life. Built step by step with Claude.

Every decision, split by area so an update only reads the file it needs. Each file says how things are now: when something is decided or changed, change its line to say the new rule (or add one), and don't add a line about what it used to be. The story goes in the commit message (docs/design/working.md, Notes). A new area gets a new file, listed here.

Since 0.2.0 the game's content is in content/*.json (one file per kind; test/game-data.json is made from them by `python3 tools/worlds.py test-build`). Where a note names a section (items, recipes, placeables, sources, plants, chopping, mining, clearing, wild, claims, societies, away, stats, energyCosts, settings, liveSettings), it's in content/.

- docs/adding.md: how to add items, recipes, placeables, live settings, actions and admin tools (start here)
- docs/design/basics.md: look, clock, age, needs, walking, controls
- docs/design/online.md: one shared world, chat, safety, playing on other devices (link codes), leaving for good
- docs/design/away.md: what your person does while you're away; timing, sleep and death
- docs/design/needs-and-crafting.md: crafting, chopping, rest, stamina, tall grass, held tools, the timing pass, stone and mining, fishing and cooking
- docs/design/placeables.md: campfires, fuel, sitting, the placing grid, flat ground (and trees, rocks and bushes moving with it)
- docs/design/farming.md: the stone hoe, farm fields (dig in your camp, flatten), berry seeds, crops growing, the admin's Grow now
- docs/design/wild.md: the wild growing back by itself, clearing land only in your own camp, apple trees (wild and on farm fields) (0.2.9)
- docs/design/storage.md: planks, the small wooden crate (only in your camp, 5 squares, Open, Put in and Take), the admin's Empty it
- docs/design/shelter.md: the basic shelter (a lean-to in your camp), Sleep in shelter (twice as good as the ground), away people sleeping in it
- docs/design/claims.md: campfire claims (who can do what where, fuel, away people)
- docs/design/societies.md: societies (your claim is your society: lighting starts it, invites, leader, leaving, the admin's list)
- docs/design/inventory-and-menus.md: inventory grid, Recipes tab and craft mat, tap menus, stations, pack up
- docs/design/admin.md: admin mode (the way in, tapping things), the dashboard's tabs (Server, Players, Inbox, World, Settings, Items, Log), Reset and Restore, changing numbers live
- docs/design/wording.md: the words players see (camp, +10 food, capitals, times, the same words in tap menus and the task list)
- docs/design/later.md: only what isn't built yet, known limits, and what only Luke can do or decide
- docs/design/code.md: how the code works now: the page and loading, shared rules, drawing, the server, Cloudflare's free plan, the server's guards, privacy page and tips
- docs/design/working.md: versions, What's new, keeping these notes slim, test then release, checks
- docs/history/, only for looking back: design-0.2.19/ (every design file as it was on 6 Dec 2026, with the full story of each decision); code.md, later.md and admin.md as they were on 26 Nov 2026 (audits, measurements, the first admin); next-life.md: what Luke's closed realistic game had, in case something comes over
