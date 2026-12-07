# Wording: the words players see

The rules as they stand. The full story is in docs/history/design-0.2.19/wording.md.

- Players are 13+ and mostly on a phone: friendly, clear, full words, like the game talking to them. The short style in CLAUDE.md ("Writing for Luke") is for messages to Luke, not for the game.
- The tagline: "A 24/7 multiplayer survival game where players build a society", no full stop (Luke: 24/7, multiplayer, survival, society; in the style of One Hour One Life's "A multiplayer survival game of parenting and civilization building"). It's under the name on the loading screen and the main menu, in the share picture (redraw with tools/tests/pictures.py when it changes) and the shared link's title; on a phone it splits evenly over two lines (text-wrap: balance). Make your person says "A version of you, living 24/7 in one shared world." The description (page, shared link, manifest, README) is "Make your own person in a 24/7 multiplayer world that starts from nothing. Gather, craft and set up camp with friends in one world shared by everyone." The game is "in early access" everywhere. When one of these changes, change them all.

## The words for things
- Camp: a claim and its society are one thing, and players only ever see "camp": "Your camp", "<name>'s camp", Menu > Camp, Invite to camp, Leave camp, End camp, "Light it to start your camp here". The code, the server and the admin say claim and society.
- Hunger and Thirst: the rings' names (a full ring means fed). What fills them says what you got: "+10 food", "+15 water" (gainLabel). Low: Hungry, Thirsty. Full: Not hungry, Not thirsty.
- Food that has to be cooked first says raw in its name: raw fish, cooked fish.
- Task list (never queue): "Your task list is full", "Waiting for a command", and "Autopilot" in place of "Now" once autopilot takes over.
- Inventory (never bag), Recipes (the list under the craft mat), "your person", left the world (gone after too long away).
- Away words, the same on name tags and in the Camp panel: away, away, asleep, asleep (playing, person asleep), not in the world.

## How to write it
- Buttons, labels and titles capitalise only their first word: What's new, Walk here, Dig farm field, Coming soon.
- Item names start with a capital only at the start of a line or a title ("Stone knife" on a tile); anywhere else lower case: "Pick up stick", "Drop 2 sticks", "Made stone knife", "+1 stick".
- The tap menu and the task list use the same words for the same task: "Pack up", "Take apart", "Sit by the fire", "Chop tree", "Add 1 stick", "Walk here", "Cook fish". The tag over your person uses the task list's words for doing it now ("Chopping a tree…"), always with a or the ("Picking up a stick", "Packing up the campfire", "Dropping 2 sticks"; plurals and grass need neither: "Picking berries", "Cutting grass"). The tag stays up as long as the task takes, out of breath too.
- Item info lines (the "about" under a tapped item) say where it comes from first, then what it's for, and must stay true when a recipe changes.
- Times in labels and notes are short: "10 s", "40 min", "5 h", "7 h 30 min", "2 d 5 h". In a full sentence use words: "You were away for 5 hours".
- Needs as numbers: "Rest 12", or "Rest 12 of 25" when it has to reach a number. No %.
- Say what happened and what to do next, in a few friendly words: "Fire lit, but it's too close to the pond to start your camp", "Only Luke can put it out". No clipped bits like "Lit." or "Just a fire:".
- Never say something the screen contradicts (the Menu isn't "Paused": the world keeps going).
- Full sentences end with a full stop; button labels, notes and one-line toasts don't. Two or more sentences end with one, toasts too. What's new lines: no full stop, 90 letters at most (working.md).
- No em-dashes. Australian spelling (colour, metres).

## Tap menus
- Every thing's tap menu ends with Inspect and Walk here, small along the bottom: trees, stumps, rocks, boulders, bushes, tall grass, the pond, things on the ground, people, and every placed thing, built or not (not the ground, yourself or a grave). Inspect shows what it is and how it's doing over it for a few seconds, one line that wraps: "Berry bush · 3 berries", "Tree · chop it for 1 log and 2 sticks", "Campfire · burning · 2 h of fuel (holds 7 d)". Tool tips live there ("faster with a stone knife"), so menu notes stay short.
- A note beside an action says one thing: how long ("10 s"), how many are left ("5 left", "All on your task list"), what's in the way ("Only in your camp", "Equip your stone axe") or when it's ready.
- Waiting: something that has to grow back keeps its action in place, greyed, with "Ready in 40 min" (never "Next in", "Grows back in", "Grown in"). A young tree or a stump shows Chop tree, a mined boulder Mine boulder, a growing field its crop's action. Inspect says the same ("next berry ready in 40 min"; a stump "grows back in 20 h"). Tapping it anyway says "Ready in 40 min"; the server says "Not ready yet".
- One verb for each kind of task: getting stones is Mine; taking something away for good in your camp is Clear (stump, bush, boulder, grass); a placed thing back into your inventory is Pack up, built or not; a farm field goes with Flatten farm field. Making at a station says what: a recipe can have its own words (action and verb in recipes.json: Cook fish, Cooking fish), else Make and its name.
- A missing tool, two ways only, everywhere (menus, tags, the craft mat, the server): "Needs a stone axe" (you don't have one), "Equip your stone axe" (it's in your inventory).
- Set lines: "Too heavy to carry", "Your inventory is full", "Already on your task list", "Still need 1 raw fish".
- Popups: Close top right on every panel; Cancel and the main button at the bottom of a form. The Menu's main button is "Back to the game" (never "Resume"). After dying: "Make a new person".
- Weight is written the same everywhere: "44/60". Recipes headings are full words (Seeds has its own).

## Where the text is
- Content (item names and about lines, need labels, recipes, What's new) is in content/*.json.
- The rest is in test/index.html, test/game/*.js and the server's notes to players (server/src/claims.js, societies.js, actions.js, a few in admin.js). Check both sides when changing a word.
- Privacy and rules is in test/privacy.html only; Settings > Privacy and rules shows the same words. Headings, paragraphs and lists only. Change its "Last updated" date when the words change, and keep it true: when the game starts keeping something new, the page changes in the same update.
