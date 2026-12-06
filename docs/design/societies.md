# Societies: your claim is your camp

How it works now. The full story is in docs/history/design-0.2.19/societies.md.

- Players see a society as a camp: Menu > Camp, Invite to camp, "Your camp", Leave camp, End camp. The code, the server and the admin say society and claim (wording.md). Rules: content "societies" (maxMembers, nameMax, inviteMinutes, inviteReach). The server decides (server/src/societies.js, handlers in actions.js, claims.js tryClaim and claimLost); the game shows it (game/society.js).
- Your claim is your camp. Lighting your first campfire starts both, called "<your person's name>'s camp" (a number on the end if taken) until the leader renames it; th.claim is 's:<id>'. The fire going out ends both, whatever puts it out.
- One each: your own camp, or the one you're in. Any other fire you light is just a fire.
- Only the leader can put the camp's fire out (it ends the camp). Any member can feed it, sit by it and cook on it.
- Size: 3 people (Luke: a 10 m claim fits a fire, 2 or 3 shelters and a small farm). Also a live setting, "People in a society" (societyMax); lowering it never takes anyone out, it only stops new invites.
- Joining is by invite: the leader taps a person nearby who is playing (within inviteReach), Invite to camp; they get a card at the top, Join or No thanks, for inviteMinutes. It waits on their connection (no storage write). Someone alone in their own camp puts their fire out first; someone in a camp with others leaves it first. The card says which, and the invite still works afterwards.
- The leader invites, removes people (Remove, two taps) and renames it. Anyone can leave (two taps). If the leader leaves or is gone, the member who joined first leads and the fire burns on. When the last one leaves (End camp), the camp ends and its fire goes out. When the admin ends one, its fire goes out too.
- Membership is by player, so it stays when your person dies and you start again. A player with no person in the world for 7 days leaves their camp (socGone in the server's tick).
- A camp only lasts while someone keeps playing and bringing fuel: away members only feed the fire from their bags, fall asleep after a day away, a fire holds 7 days at most, and members gone 7 days leave. The tick checks every claim's fire, so one that burns out ends its camp within a minute.
- Names: 2 to nameMax letters (a default can be a bit longer), through the chat filter, no two the same (any case). Shown under each member's name tag once there are 2 or more, with away or asleep after it. A claim is called by its camp's name.
- Menu > Camp: not in one, it says how to start one (light a campfire); in one, its name (Rename for the leader), the leader, the members (leader first) with Remove for the leader, and Leave camp or End camp.
- Members share the camp's crates (storage.md) and shelters (shelter.md).
- Admin: World tab, Societies: each with its leader, size and claim; Fly to, Members (Take out, Rename), End (two taps: its fire goes out). End claim on a fire ends its camp too (the fire burns on). Give claim makes a new camp for that person (not someone already in one). A player's page has Take out of society. The Log has started, joined, left, taken out, renamed and ended.
- Checks: societies.mjs (server, in server_tests) and societies (the game, with the admin's list).
- Not built yet: trading, a claim that grows with the camp.
