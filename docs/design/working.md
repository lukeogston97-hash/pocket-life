# Working on it: versions, notes, testing, releasing, checks

How we work now. The full story is in docs/history/design-0.2.19/working.md.

## Updates
- Small steps: a couple of things per update. After each change, tell Luke in a few short lines what changed and what to try on his phone. No em-dashes in anything Luke reads.
- One session on the game at a time: two at once change the same files and one has to merge the other's work (6 Dec 2026).

## Versions
- Major.Minor.Patch, only in content/version.json ("version" and "build"; test-build copies them into test/game-data.json). The page shows it, like "v0.2.19 (test 2)".
  - Major: 1.0.0 is the full game launch. Stay on 0.x until then.
  - Minor: a big new update or content stage. Only Luke decides when.
  - Patch: one per release to players. It can go past 9.
  - Test builds: only "build" goes up. After a release, the next round starts on the next patch with build 1.
- "era" (now 1) makes games from before the 23 Nov 2026 number reset count as older: the server checks era first (worlds.json keeps each link's era). Only raise it if numbers are ever reset lower again.

## What's new (devlog in content/version.json)
- One entry per version, newest first; test builds add their lines to that entry. Each has "version", "date" (the release day; "from" for a range) and lines in "added" (+ new features), "improved" (~ changes to what's there) and "fixed" (− bug fixes). Only the lists it needs. No names on entries.
- Lines: 90 letters at most, plain words for players, no full stop, no em-dashes, not starting with "Added", "Improved" or "Fixed". lint checks the format.
- When a minor version is finished, fold its patches into one entry like "0.1.0 to 0.1.21" with a few highlights.
- The panel (openNews in game/online.js) shows a small key, the newest version open and the rest under Version history.
- Some changes get no entry when Luke says so.

## Notes (Luke, 6 Dec 2026: keep them slim)
- docs/design/ says how things are now, one file per area. When a rule changes, change its line to say the new rule; don't add a line about what it used to be. A short reason is fine where it stops a decision being reopened ("Luke's pick").
- The story of how something got there goes in the commit message, and What's new for players. docs/history/ is only for looking back (design-0.2.19/ has the full notes as they were before they were slimmed).
- Comments in code say what it does and why, not which version changed it or what it was before (git has that).
- Rules that always apply go in CLAUDE.md too.

## Test, then release
- Make every change in test/, push it to main, and tell Luke to try it on the test link: https://pocketlife.pages.dev/test/ (never give it to players). Push to main, not only a branch, or neither link updates. Cloudflare Pages (project pocketlife) rebuilds from main about a minute after each push, and the server deploys from main too.
- Each test build: bump "build", then python3 tools/worlds.py test-build (also after changing content/*.json or test/game/rules.js) so older test games move to it. server/worlds.json holds each link's minVersion; older games get sent to the newest version.
- Only when Luke says ("release", "publish"): sh tools/release.sh (copies test/ to the root, the release link, and sets its minVersion), then commit and push. Each release is its own commit, so a rollback is reverting that commit.
- Both links play in the same live world, so a change to the server's numbers reaches everyone with the push, before the release. Keep server changes working with the released game until it's released.
- Maintenance: Luke switches it on and off in admin mode. Release-link players see Back soon (needs pause); the test link still gets in.
- game-data.json is loaded with fetch and the code is ES modules, so test with a local server (python3 -m http.server) or the test link, not by opening the file.
- To test needs quickly, raise settings.needsSpeed (60 makes an hour pass in a minute). Put it back to 1 before pushing.

## Checks (tools/tests, README.md there)
- lint always (python3 tools/tests/lint.py; it also runs tools/worlds.py check). Then only the checks for the area you touched; everything only after big changes. No extra checks to release a build that was already checked. Add a check for each new feature in tools/tests/checks.py.
- The layout check must pass: the world's layout never moves. When a layout change is meant, save the baseline in the same update (UPDATE_LAYOUT=1 python3 tools/tests/run.py layout).
- GitHub's free cloud runs every check after each push to main (about 6 minutes; read it with tools/tests/ci.py; no emails to Luke). Use it for full runs instead of waiting here.
- run.py runs 2 checks side by side (each with its own ports and build folder; longest first) and plays jobs and walking 4 times quicker (CHECK_SPEED: settings.checkSpeed in the game and on the checks' server; nothing else sets it). A check that needs real time sets checkSpeed 1 for its page. A full run takes about 30 minutes. Only one run.py at a time.
- server_tests runs the quick server checks (no browser), two at a time. The test server takes any kit as KIT='{"campfire":1}' (also TESTKIT, MINEKIT, CAMPKIT, FISHKIT, CRAFTKIT) and the admin password secret123456 (test only).
- Checks play with the tips already seen unless they ask with tips=True. lib.py's page() waits for the loading screen to go, and can hold the code back (slow), leave three.js out (three=False) or return before the world is drawn (ready=False).
- strolling can fail by chance (about 1 run in 6: someone away drawn a few cm inside a berry bush's edge as they pass). Run it again; if it gets worse, look at how others' paths are followed in others.js.
- Known failing: maintenance, at "the right password opens admin mode" after a wrong one on the release link's Back soon screen (getting in from the test link works).
- A full run now and then is worth it even when updates are small: some failures only show up there.
- tools/tests/load.py is the server load test; tools/tests/pictures.py (not a check) redraws the app icon and share picture from the game.
