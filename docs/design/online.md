# Online: one shared world, chat, safety, other devices, leaving

How it works now. The full story is in docs/history/design-0.2.19/online.md.

## One world
- One world for everyone. The test link and the release join the same live world; the test link is for trying a build before everyone gets it. Never move the world layout (shared items, trees and bushes would stop lining up).
- Your person, needs and inventory live on the server, tied to the device's random id (no sign-in). Others only see a scrambled tag of it.
- Loose sticks, stones and berries are shared: the server holds them, picking up asks it (if someone got there first, it comes back out of your inventory), and drops go through it. The world tops up one stick and one stone every settings.respawnMinutes while there are fewer than startInWorld: sticks under trees, stones by boulders.
- Others show with a name tag and walk about. The HUD shows a dot (green online, orange connecting, grey offline) and how many are online.
- Decorative pebbles, flint and coloured flowers are laid out but not drawn (they looked like stones you could pick up).

## Chat and safety
- Say (or Enter) shows a speech bubble over your head. Bad words show as stars and a bad name gets "Pick a different name" (content chatFilter; test-build copies it to server/words.json). Names can't contain admin, mod and the like (chatFilter.names).
- Tap another person for Mute (hides their bubbles, saved on the device), Report (a reason and a note, stored with what they said lately), Invite to camp, Inspect and Walk here.
- The server limits how fast each player can chat, pick up, harvest, drop, send feedback and report (LIMITS in server/src/shared.js): too fast gets "Slow down a little".
- Feedback is stored on the server; the admin reads it in the Inbox (admin.md). Admin mode is in admin.md.

## Your person on other devices
- Settings > Play on other devices: get a code (6 letters, 10 minutes, used once) on the device with the person and type it on the other one. That device's own guest person is removed after a warning. Unlink this device makes it a new guest. The admin's player page shows the devices and has Unlink all devices. Losing every linked device means losing the person.
- Server: server/src/accounts.js (whoFor maps a device to its person). Checks: accounts.mjs, leaving. Google sign-in may come later, optional (later.md).

## Leaving for good
- Settings > Leave the world for good: a warning, then hold the button for 2 seconds. Their things drop where they stand (and fade like any dropped thing). It removes their person, past people, device links and feedback (feedback keeps the scrambled id). Their camp follows the usual leaving rules; a ban stays. The admin's Log notes that someone left, with no name.
- Server: persons.js forget, the forget action. Game: screens.js openLeave. Check: forget.mjs.
- Not built yet: trading (both players accept). No direct giving for now.
