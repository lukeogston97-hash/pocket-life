// Someone away while the world sleeps between ticks, and coming back after a long time, tested against the server's own
// code with no browser.
// Run: cd tools/tests && python3 -c "import lib; lib.bundle()" && node away.mjs   (exit 0: all as it should be)
// Cloudflare puts the world to sleep between its 20 second ticks while nobody is sending anything, and it wakes up from
// storage with nothing in memory. Luke, 8 Dec 2026: left his person at camp for a day and came back to Rest, Hunger and
// Thirst at 0, collapsed. Their record was saved so rarely that every tick played the same few hours again from an old
// save, and coming back counted everything after those as hours awake with nothing to eat or drink.
// What it checks: A. with the world asleep between every tick, someone away at camp is saved as they go (never more than
// an hour behind) and looks after themselves, and comes back fine. B. a record far behind (the world not ticking for most
// of a day): coming back plays all of it, so they're fed, watered and rested, not collapsed. C. back after two days: the
// long sleep after a day away, hunger and thirst no lower than the floor. D. someone left far behind catches up in the
// world within a few ticks, saved as they go.
import { readFileSync } from 'node:fs';
import { World } from './build/server.mjs';

const DATA = JSON.parse(readFileSync(new URL('../../test/game-data.json', import.meta.url), 'utf8'));
const MINUTE = 60000, HOUR = 3600000, TICK = 20000;
const results = [];
const expect = (ok, what, detail = '') => { results.push(!!ok); console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}${detail !== '' ? ` (${detail})` : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// the world's clock, moved on by hand; darwin(h, m, days): that time in Darwin, days ago
const real = Date.now.bind(Date);
let NOW = real();
Date.now = () => NOW;
const darwin = (h, m = 0, days = 0) => { const d = new Date(real()); d.setUTCHours(h - 9, m - 30, 0, 0); return d.getTime() - days * 24 * HOUR; };
const FLOOR = DATA.away.asleepFloor;
const round = (st) => Object.entries(st).map(([k, v]) => `${k} ${Math.round(v)}`).join(', ');

// storage that hands out copies, as the real one does (so only what was saved survives the world going to sleep)
function storageOn(store) {
  return { async get(k) { return structuredClone(store.get(k)); },
    async put(k, v) { if (typeof k === 'object') for (const [a, b] of Object.entries(k)) store.set(a, structuredClone(b)); else store.set(k, structuredClone(v)); },
    async delete(k) { for (const key of [].concat(k)) store.delete(key); },
    async list({ prefix }) { return new Map([...store].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k, structuredClone(v)])); },
    async getAlarm() { return 1; }, async setAlarm() {} };
}
const open = [];
for (let x = -44; x <= 44; x += 4) for (let z = -44; z <= 44; z += 4) if (Math.hypot(x, z) > 12) open.push([x + 0.5, z + 0.5]);
const LAYOUT = { trees: [[10, 10]], rocks: [[15, 5]], bushes: [[8, -8], [26, 14], [30, 30], [-10, 12]], oldStumps: [], plants: { tallGrass: [[5, -5]] },
  shore: [[-0.4, -6.9], [-5.6, 4.4], [6, 2]], open, v: DATA.version, b: DATA.build, e: DATA.era };
// A world with Kim in her camp (a lit fire and a basic shelter), who then leaves at `leftAt`. boot(): the world waking
// up from storage, as it does after Cloudflare put it to sleep.
async function start(leftAt) {
  NOW = leftAt;
  const store = new Map(), socks = [];
  let ready = null;
  const ctx = { storage: storageOn(store), getWebSockets() { return socks; }, acceptWebSocket(ws) { socks.push(ws); }, blockConcurrencyWhile(f) { ready = f(); return ready; } };
  const boot = async () => { const w = new World(ctx, { ADMIN_CODE: 'secret123456' }); await ready; return w; };
  const S = { store, w: await boot() };
  S.boot = async () => { S.w = await boot(); return S.w; };
  S.w.world = { format: 1, nextId: 100, items: [], bushes: [], graves: [], spots: {}, caps: {}, holds: 5, regrowMs: 4 * HOUR, placed: [], trees: {}, rocks: {}, pond: { fish: 10, at: NOW }, layout: LAYOUT };
  const sock = (att) => { const s = { att, got: [], send(t) { this.got.push(JSON.parse(t)); }, close() { this.closed = true; }, serializeAttachment(a) { this.att = structuredClone(a); }, deserializeAttachment() { return structuredClone(this.att); } }; socks.push(s); return s; };
  S.ask = async (s, m) => { const from = s.got.length; await S.w.webSocketMessage(s, JSON.stringify(m)); await wait(2); return s.got.slice(from); };
  S.hello = async () => { const s = sock({ from: 'addr-kim' }); const got = await S.ask(s, { t: 'hello', proto: 2, v: DATA.version, b: DATA.build, e: DATA.era, link: 'test', pid: 'kim' }); return { s, welcome: got.find((m) => m.t === 'welcome') || {} }; };
  const { s } = await S.hello();
  await S.ask(s, { t: 'create', name: 'Kim', age: 30, look: {} });
  S.who = s.att.who;
  Object.assign(S.w.persons.get(S.who), { x: 21, z: 21, statsAt: NOW, stats: { health: 100, rest: 95, hunger: 80, thirst: 80, energy: 100 }, carry: { berry: 6 } });
  S.w.world.placed.push({ id: 1, kind: 'campfire', x: 20, z: 20, rot: 0, built: true, fuel: 6 * 24 * HOUR, lit: true, at: NOW, claim: S.who, by: S.who },
    { id: 2, kind: 'basic-shelter', x: 24, z: 24, rot: 0, built: true, by: S.who });
  await S.w.save();
  await S.ask(s, { t: 'bye' });
  S.saved = () => S.store.get(`p:${S.who}`) || {};
  S.kim = () => S.w.persons.get(S.who);
  return S;
}

console.log('A. the world asleep between every tick: someone away at camp is saved as they go and looks after themselves');
let S = await start(darwin(8, 0, 1)); // left at 8 am yesterday
let worst = 0;
while (NOW < darwin(18, 0, 1)) { // to 6 pm: a day's worth of strolls, drinks and meals with nothing lasting to save
  NOW += TICK;
  await S.boot(); // (woken from storage: nothing in memory)
  await S.w.alarm();
  worst = Math.max(worst, NOW - (S.saved().simAt || 0));
}
expect(worst <= HOUR + TICK, 'their record is never more than an hour behind', `at worst ${Math.round(worst / MINUTE)} minutes`);
expect(NOW - S.kim().simAt <= TICK && S.kim().log.drank > 0, 'they kept up with the clock, and went for drinks', `drank ${S.kim().log.drank}`);
let back = await S.hello();
let me = back.welcome.me || {};
expect(me.stats && me.stats.rest > 25 && me.stats.thirst > 30 && !me.sleeping && !me.collapsed, 'back at 6 pm: rested, not thirsty, up', me.stats && round(me.stats));

console.log('B. back after the world was asleep most of a day: all of it is played through');
S = await start(darwin(9, 0, 1)); // left at 9 am yesterday
for (let i = 0; i < 3; i++) { NOW += TICK; await S.w.alarm(); }
NOW = darwin(6, 38); // no ticks till 6:38 this morning
await S.boot();
back = await S.hello();
me = back.welcome.me || {};
expect(me.stats && NOW - me.statsAt < MINUTE, 'their needs are worked out right up to now', me.statsAt && `${Math.round((NOW - me.statsAt) / MINUTE)} minutes behind`);
expect(me.stats && me.stats.rest > 25 && me.stats.hunger > FLOOR && me.stats.thirst > FLOOR && me.stats.health > 95, 'fed, watered and rested, as their day away had them', me.stats && round(me.stats));
const log = back.welcome.away || {};
expect(log.drank > 0 && log.slept, 'Welcome back says what they did all that time', JSON.stringify(log));
NOW += TICK; await S.boot(); await S.w.alarm();
me = back.s.got.filter((m) => m.t === 'me').pop() || {};
expect(me.stats && !me.sleeping && !me.collapsed && me.stats.rest > 25, 'and the next tick leaves them up (it used to collapse them, every need at 0)', me.stats && round(me.stats));

console.log('C. back after two days: the long sleep after a day away, needs no lower than the floor');
S = await start(darwin(9, 0, 2));
for (let i = 0; i < 3; i++) { NOW += TICK; await S.w.alarm(); }
NOW = darwin(10, 0);
await S.boot();
back = await S.hello();
me = back.welcome.me || {};
expect(me.stats && back.welcome.away && back.welcome.away.slept && !me.sleeping && !me.collapsed, 'asleep after a day, and up now they\'re back');
expect(me.stats && me.stats.hunger >= FLOOR - 0.01 && me.stats.thirst >= FLOOR - 0.01 && me.stats.rest > 90 && NOW - me.statsAt < MINUTE, `hunger and thirst no lower than ${FLOOR}, Rest full`, me.stats && round(me.stats));

console.log('D. someone left far behind (an old save) catches up in the world within a few ticks');
S = await start(darwin(9, 0, 1));
for (let i = 0; i < 3; i++) { NOW += TICK; await S.w.alarm(); }
const rec = S.saved(); delete rec.savedAt; S.store.set(`p:${S.who}`, rec); // (saved before the time was kept in the record)
NOW = darwin(6, 0);
let ticks = 0;
while (NOW - (S.saved().simAt || 0) > 2 * TICK && ticks < 30) { NOW += TICK; await S.boot(); await S.w.alarm(); ticks++; }
expect(NOW - (S.saved().simAt || 0) <= 2 * TICK, 'their saved record is up to now', `${ticks} ticks, ${Math.round((NOW - (S.saved().simAt || 0)) / MINUTE)} minutes behind`);
expect(S.kim().asleep || S.kim().stats.rest > 25, 'and they looked after themselves on the way', round(S.kim().stats));

const bad = results.filter((r) => !r).length;
console.log(bad ? `\n${bad} of ${results.length} FAILED` : `\nall ${results.length} ok`);
process.exit(bad ? 1 : 0);
