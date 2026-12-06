/* ---------- online: other people in the same world, and speech bubbles ---------- */
// The server (game-data.json "server") passes everyone's moves and speech to everyone else in the
// same world. The test link and the release both join the one live world. If the server can't be
// reached, the game keeps trying by itself, and says so after a couple of tries (net.fails).
import * as THREE from 'three';
import { game, share } from './links.js';
import { barUsed, starText, tidyBar } from './rules.js';
import { DATA, hash, mat, scene, SETTINGS, TEST_BUILD, V, VERSION } from './core.js';
import { groundY, heightAt, POND, pondShape, squareDist, WALK_LIMIT, WATER_Y } from './land.js';
import { berryBushes, interactive, oldStumps, rocks, roomAt, spots, trees, wildBushes } from './nature.js';
import { PLANTS, plants, setPlant } from './plants.js';
import {
  APPLES, bushHolds, drawBerries, moveLayoutThing, removeLayoutThing, removeOldStump, setApples, setCleared, setRockState,
  setTreeState, useCleared, useWorldEdits,
} from './world-build.js';
import { $, DEFAULT_LOOK, harvests, ITEMS, LOOKS, pickId, SOURCES } from './items.js';
import { addWorldItem, getItem, removeWorldItem, START_ITEMS, world } from './world-items.js';
import {
  drawCarry, drawHeld, drawHud, headTop, MONTHS, player, removePlayer, showGain, showTag, spawnPlayer, START,
  takeFromCarry, toolSlots, ui, you,
} from './you.js';
import { drawNeeds, freshStats, setSpeed, tickStats } from './needs.js';
import { applyGraphics } from './camera.js';
import {
  allTasks, drawQueue, inWorld, nextTask, onDryLand, outsideSolid, setSleeping, shorePointToward, solidAt, stopQueue,
  takeTasksBack, tasks,
} from './moving.js';
import { endSit, forgetSit, removePlaced, resumeSit, setPlaced, usePlaced } from './placeables.js';
import { closeMenu, closePause } from './input.js';
import {
  closeRules, die, drawLinkRow, drawMenu, dropPlayer, enterCreator, enterMenu, enterWorld, forgotten, linkAsk, linked,
  linkGotCode, linkNo, linkNoteLater, sendHello, showGoneCard, showJoining, showWelcomeBack, unlinked,
} from './screens.js';
// shared for files further down game/main.js, and the variables other files change (game/links.js)
share({
  closeFeedback, closeNews, closeReport, get creating() { return creating; }, set creating(v) { creating = v; },
  get FILTER() { return FILTER; }, goOnline, get maint() { return maint; }, get muted() { return muted; },
  get net() { return net; }, openFeedback, openNews, openReport, get others() { return others; },
  get pid() { return pid; }, get PID_KEY() { return PID_KEY; }, placeItems, reportError, sendAct, setMuted, sharePick,
  shareTake,
});

const SERVER = typeof DATA.server === 'string' ? DATA.server : '';
export const others = new Map(); // id -> { mesh, tx, tz, tr, phase, name, bubble }
export const net = { sock: null, myId: null, wanted: false, retry: 1000, sentAt: 0, last: null, mode: 'watch', restored: false, fails: 0 }; // mode: watch (main menu) or play; fails: tries in a row the world didn't answer
export function cleanLook(look) {
  const l = { ...DEFAULT_LOOK, ...(look || {}) };
  for (const k of ['sex', 'skin', 'build', 'hair', 'hairColour', 'tunic']) l[k] = pickId(LOOKS[k], l[k]);
  l.age = Math.round(Math.min(LOOKS.age.max, Math.max(LOOKS.age.min, Number(l.age) || LOOKS.age.start)));
  l.name = String(l.name || 'Someone').slice(0, 20);
  return l;
}
// the chat filter itself (starText, badName) is in rules.js, shared with the server
export const FILTER = DATA.chatFilter || {};
// a random id for this phone, so mutes and reports stick to the same person (others only see a scrambled tag)
const PID_KEY = 'pocket-life:pid', MUTE_KEY = 'pocket-life:muted';
let pid = '';
try { pid = localStorage.getItem(PID_KEY) || ''; if (!pid) { pid = crypto.randomUUID(); localStorage.setItem(PID_KEY, pid); } } catch (err) { pid = crypto.randomUUID(); }
let muted = new Set();
try { muted = new Set(JSON.parse(localStorage.getItem(MUTE_KEY) || '[]')); } catch (err) { /* none */ }
function setMuted(who, on) {
  if (on) muted.add(who); else muted.delete(who);
  try { localStorage.setItem(MUTE_KEY, JSON.stringify([...muted])); } catch (err) { /* full */ }
}
export function goOnline() {
  net.wanted = true;
  if (!SERVER || net.sock || net.stopped || net.hidden) return;
  let sock;
  try { sock = new WebSocket(`${SERVER}?world=live`); } catch (err) { return; }
  net.sock = sock;
  setNet('connecting');
  // a connection that just hangs (some networks do that rather than refuse) is given up on, and tried again
  const slow = setTimeout(() => { if (sock.readyState === 0) { try { sock.close(); } catch (err) { /* gone */ } } }, 10000);
  sock.onopen = () => {
    clearTimeout(slow);
    net.retry = 1000;
    net.last = null;
    sendHello();
  };
  sock.onmessage = (e) => {
    let m;
    try { m = JSON.parse(e.data); } catch (err) { return; }
    if (m.t === 'count') setNet('online', m.n);
    else if (m.t === 'update') getUpdate(m.min);
    else if (m.t === 'maintenance') { if (game.adminMode.asking) game.adminLoginAnswer(false); showMaintenance(m.text); } // (a password on its way was refused too: never keep sending it)
    else if (m.t === 'thanks') showTag('Thanks for the feedback!', headTop(), 2.5);
    else if (m.t === 'forgotten') forgotten(); // Leave the world for good went through (screens.js)
    else if (m.t === 'linkCode') linkGotCode(m); // Play on other devices (screens.js)
    else if (m.t === 'linkAsk') linkAsk(m);
    else if (m.t === 'linkNo') linkNo(m);
    else if (m.t === 'linked') linked();
    else if (m.t === 'unlinked') unlinked();
    else if (m.t === 'adminNo') game.adminLoginAnswer(false); // the admin password wasn't accepted (admin-mode.js)
    else if (m.t.startsWith('admin') || ['announce', 'kicked', 'banned', 'reset', 'restoring'].includes(m.t)) {
      // 'admin' is both the answer to the password and what every admin tool answers with. It only lets you in while the
      // password is being checked: a late answer arriving after Exit admin must never put the game back into admin mode.
      if (m.t === 'admin' && game.adminMode.asking) game.adminLoginAnswer(true);
      game.adminMessage(m);
    }
    else if (m.t === 'slow') { game.menuJoining = false; if (ui.mode === 'menu') drawMenu(); showTag('Slow down a little', headTop(), 2); syncSoon(); }
    else if (m.t === 'reported') showTag(m.ok ? 'Thanks, your report was sent' : "They've left, so it couldn't be sent", headTop(), 2.5);
    else if (m.t === 'welcome') welcome(m);
    else if (m.t === 'line') { game.menuLine = m.place || 0; if (m.missed) { net.mode = 'watch'; game.menuJoining = false; } if (ui.mode === 'menu') drawMenu(); }
    else if (m.t === 'turn') { if (net.mode === 'play' && ui.mode === 'menu') { game.menuLine = 0; game.menuJoining = true; drawMenu(); sendHello(); } } // a spot opened: in we go
    else if (m.t === 'me') { const fresh = !player; applyMe(m); if (fresh) enterWorld(); }
    else if (m.t === 'died') die(m);
    else if (m.t === 'stopTasks') { if (player) stopQueue(); } // the admin cleared your task list
    else if (m.t === 'badName') { // (taken: someone in the world already has it, server/src/persons.js nameTaken)
      $('nameErr').textContent = m.taken ? 'Someone in the world already has that name. Try another one.' : 'Pick a different name.';
      $('nameErr').hidden = false; creating = false;
    }
    else if (m.t === 'elsewhere') { net.stopped = true; showMaintenance('Your person is being played in another tab or window. Reload this page to play here instead.', 'Playing somewhere else', ''); }
    else if (m.t === 'state') game.setOtherState(m);
    else if (m.t === 'stroll') { const o = others.get(m.id); if (o) Object.assign(o, { tx: m.x, tz: m.z, speed: m.speed || null, due: m.ms ? game.elapsed + m.ms / 1000 : null, then: m.then || null, act: null }); }
    else if (m.t === 'act') { const o = others.get(m.id); if (o && ['bend', 'kneel', 'pick', 'chop'].includes(m.pose)) o.act = { pose: m.pose, seconds: Math.min(25, Number(m.seconds) || 0.5), t0: game.elapsed }; }
    else if (m.t === 'tree') setTreeState(m.idx, m.state || 'tree', m.at);
    else if (m.t === 'plant') setPlant(m.plant, m.i, m.readyAt);
    else if (m.t === 'cutNo') { // someone cut it first: what you got is taken back
      setPlant(m.plant, m.i, m.readyAt);
      let back = false;
      const P = PLANTS[m.plant] || {}; // (its seeds, if that was what you gathered: 0.2.12)
      for (const [k, n] of Object.entries((m.do === 'seeds' && P.seeds ? P.seeds.gives : P.gives) || {})) back = takeFromCarry(k, n) || back;
      if (back) { drawHeld(); drawCarry(); }
      showTag(m.why || 'Someone cut it first', headTop(), 2);
    }
    else if (m.t === 'oldStump') removeOldStump(m.idx);
    else if (m.t === 'rock') setRockState(m.idx, m.state || 'whole', m.at);
    else if (m.t === 'broke') { showTag(`Your ${(ITEMS[m.kind] || { name: 'tool' }).name.toLowerCase()} broke`, headTop(), 3); drawHeld(); }
    else if (m.t === 'graves') drawGraves(m.graves);
    else if (m.t === 'speed') setSpeed(m.speed);
    else if (m.t === 'live') game.applyLive(m.live);
    else if (m.t === 'liveItems') game.applyLiveItems(m.liveItems);
    else if (m.t === 'claimNote') showTag(m.text, headTop(), 3.5);
    else if (m.t.startsWith('soc')) game.societyMessage(m); // societies (society.js)
    else if (m.t === 'pos') snapTo(m.x, m.z);
    else if (m.t === 'moved') moveLayoutThing(m.what, m.idx, m.x, m.z);
    else if (m.t === 'removed') removeLayoutThing(m.what, m.idx);
    else if (m.t === 'world') useSharedWorld(m.world);
    else if (m.t === 'gone') removeWorldItem(m.id);
    else if (m.t === 'placed') { setPlaced(m.thing); if (m.mine && m.thing && !m.thing.built) { tasks.list.unshift({ type: 'build', id: m.thing.id }); if (!tasks.current && !game.action) nextTask(); else drawQueue(); } } // put it down: build it next
    else if (m.t === 'unplaced') removePlaced(m.id);
    else if (m.t === 'placeNo' || m.t === 'sitNo') { showTag(m.why || "Can't do that", headTop(), 2.5); if (m.t === 'sitNo') endSit(false); }
    else if (m.t === 'sit') game.setOtherSit(m);
    else if (m.t === 'added') for (const it of m.items || []) { if (ITEMS[it.kind]) addWorldItem(it.kind, it.x, it.z, it.rot, it.id, it.uses); }
    else if (m.t === 'took') tookBack(m);
    else if (m.t === 'fished') { if (m.caught && ITEMS[m.caught]) showGain(`+1 ${ITEMS[m.caught].name.toLowerCase()}`); else showTag(m.why || 'Nothing bites', headTop(), 2.5); }
    else if (m.t === 'bush') { const b = berryBushes[m.bush]; if (b) { b.userData.count = m.count; b.userData.growFrom = m.growFrom; drawBerries(b); } }
    else if (m.t === 'apples') setApples(m.idx, m.count, m.growFrom); // an apple picked, or a tree full again (0.2.9)
    else if (m.t === 'appleNo') { // the server said no: the apple you picked is taken back
      const kind = Object.keys(((SOURCES.appleTree || {}).harvest) || {})[0];
      if (kind && takeFromCarry(kind, 1)) { drawHeld(); drawCarry(); }
      showTag(m.why || 'Someone picked it first', headTop(), 2);
    }
    else if (m.t === 'cleared') setCleared(m.what, m.idx, m.plant, !m.back); // dug up or cleared in a camp, or grown back in the wild (0.2.9)
    else if (m.t === 'picked' && !m.ok) {
      if (takeFromCarry(Object.keys((game.BERRY_SOURCE() || {}).harvest || {})[0], you.lastPick || 1)) { drawHeld(); drawCarry(); }
      showTag(m.why || 'Someone picked it first', headTop(), 2);
    }
    else if (m.t === 'join') game.addOther(m.person);
    else if (m.t === 'leave') game.removeOther(m.id);
    else if (m.t === 'move') { const o = others.get(m.id); if (o) game.heardMove(o, m); }
    else if (m.t === 'say') {
      if (m.id === net.myId) { if (player) { game.bubble(null, m.text); game.addChat(you.look.name, m.text, true); } }
      else if (others.has(m.id) && !muted.has(others.get(m.id).who)) { const o = others.get(m.id); const t = starText(m.text, FILTER); game.bubble(o, t); game.addChat(o.title, t, false); }
    }
  };
  sock.onclose = () => {
    clearTimeout(slow);
    if (net.sock === sock) net.sock = null;
    // Tries in a row that the world never answered. After a couple the game says it can't connect, instead of
    // "Connecting…" for ever (it still keeps trying by itself). Not counted while the world is closed or this game was stopped.
    net.fails = net.myId || maint.on || net.stopped ? 0 : net.fails + 1;
    net.myId = null;
    creating = false; // (a Start my life the world never answered: the button works again once it's back)
    setNet(net.wanted ? 'connecting' : 'offline');
    if (!maint.on && !net.stopped && (ui.mode !== 'menu' || !$('joining').hidden)) showJoining(true, !!player);
    game.menuJoining = false; game.menuLine = 0;
    if (ui.mode === 'menu') drawMenu();
    shared.on = false;
    for (const id of [...others.keys()]) game.removeOther(id);
    if (net.wanted && !net.stopped) { setTimeout(goOnline, maint.on && !game.adminMode.asking ? 20000 : net.retry); net.retry = Math.min(30000, net.retry * 2); } // (Back soon: look in every 20 s; sooner if the admin's password is on its way)
  };
  sock.onerror = () => {};
}
// Graves: a small stone where someone died, for a day
const graves = [];
const graveGeo = new THREE.BoxGeometry(0.34, 0.46, 0.1);
const graveMat = mat('#a39e92');
function drawGraves(list) {
  for (const g of graves.splice(0)) { scene.remove(g); const i = interactive.indexOf(g); if (i >= 0) interactive.splice(i, 1); }
  for (const g of list || []) {
    const m = new THREE.Mesh(graveGeo, graveMat);
    m.position.set(g.x, groundY(g.x, g.z) + 0.2, g.z);
    m.rotation.set(-0.08, (g.at % 628) / 100, 0);
    m.castShadow = m.receiveShadow = true;
    m.userData.label = `Grave of ${g.name}`;
    m.userData.grave = true;
    scene.add(m);
    interactive.push(m);
    graves.push(m);
  }
}
// The server's welcome: the world, everyone in it, and your person (or how they got on while you were away)
let creating = false;
function welcome(m) {
  const restored = net.restored; // the admin just restored the world (admin.js): you're where the server has you
  net.linked = !!m.linked; drawLinkRow(); // Play on other devices (screens.js)
  net.restored = false;
  net.fails = 0;
  net.myId = m.id;
  hideMaintenance();
  showJoining(false);
  setNet('online', m.count);
  setSpeed(m.speed);
  game.applyLive(m.live);
  game.applyLiveItems(m.liveItems);
  for (const id of [...others.keys()]) game.removeOther(id);
  for (const p of m.people || []) game.addOther(p);
  if (m.watch) { // watching from the main menu (or waiting in line because the world is full)
    if (m.world) { useSharedWorld(m.world); if (m.needLayout) sendLayout(); } // (the admin's game is asked for the layout once per build)
    else if (m.needSeed) seedWorld(); // admin mode and there's no world (it was just reset): the admin's game lays it out, as the first player back would
    game.menuYours = m.yours || null;
    game.menuLine = m.line || 0;
    if (game.adminMode.on) return; // admin mode rejoined after a break in the connection: it stays as it was
    if (ui.mode !== 'menu') { dropPlayer(); enterMenu(); }
    game.menuJoining = false;
    if (game.menuLine) net.mode = 'play'; // still wanting to play: the server calls us in when there's a spot
    drawMenu();
    return;
  }
  game.menuLine = 0;
  if (m.world) { useSharedWorld(m.world); if (m.needLayout) sendLayout(); }
  else if (m.needSeed) seedWorld();
  if (m.me) {
    forgetSit(); // the server says whether you're still sitting (below)
    forgetOldTakes();
    let back = null; // what's left of your task list, which the server carried on with while you were away (0.1.7)
    if (!player) { applyMe(m.me, true); enterWorld(); back = m.tasks; linkNoteLater(); }
    else {
      applyMe(m.me);
      // Gone a while: they may have strolled off, so you're where the server has them, with what's left of the list. A
      // short break in the connection (under away.comeBackSeconds): they stayed put, so you carry on from where you are
      // and whatever you were doing.
      if (restored || (m.away && !(m.away.ms < BLIP_MS))) { snapTo(m.me.x, m.me.z); if (!restored) back = m.tasks; }
    }
    game.tasksSent = ''; // (the server's copy is sent again at the next change)
    if (m.me.sit) resumeSit(m.me.sit); // left sitting by the fire, and the time isn't up yet
    if (Array.isArray(back)) takeTasksBack(back);
    else if (!m.me.sit && !tasks.current && tasks.list.length && !game.action) nextTask();
    if (m.away) showWelcomeBack(m.away);
    flushOutbox(); // what you did while the connection was down
  } else if (!(player && you.dead)) {
    // no person yet (or the world was reset): make one
    removePlayer();
    if (ui.mode !== 'creator') enterCreator();
  }
  if (m.dead) showGoneCard(m.dead);
}
// what the server says about your person: needs, what you carry, and (when joining) who and where you are
function applyMe(m, spawn = false) {
  if (spawn || !player) {
    const look = { ...DEFAULT_LOOK, ...(m.look || {}) };
    for (const k of ['sex', 'skin', 'build', 'hair', 'hairColour', 'tunic']) look[k] = pickId(LOOKS[k], look[k]);
    look.age = Math.round(Math.max(LOOKS.age.min, Number(m.age) || LOOKS.age.start)); // can go past the max with birthdays
    look.name = String(m.name || look.name || 'You').slice(0, 20);
    you.lifeStart = m.born || Date.now();
    you.dead = false;
    spawnPlayer(look);
    const [px, pz] = onDryLand(inWorld(Number(m.x) || START.x), inWorld(Number(m.z) || START.z)); // never back in the pond or a tree
    game.playerGround = groundY(px, pz);
    player.position.set(px, game.playerGround, pz);
    player.rotation.y = Number(m.ry) || 0;
    creating = false;
  }
  // a birthday while you're playing: a year older (once a real year, on the day you made your person)
  if (you.look && Number(m.age) > you.look.age) { you.look.age = Math.round(Number(m.age)); drawHud(); if (player) showTag(`Happy birthday! ${you.look.age} today`, headTop(), 4); }
  // the admin gave them a new name: it shows straight away
  if (you.look && m.name && String(m.name).slice(0, 20) !== you.look.name) { you.look.name = String(m.name).slice(0, 20); drawHud(); }
  you.stats = { ...freshStats(), ...(m.stats || {}) };
  you.statsAt = m.statsAt || Date.now();
  // what you carry: the server's word, plus anything you're picking up that it hasn't confirmed yet
  const carry = Object.fromEntries(Object.entries(m.carry || {}).filter(([k, n]) => ITEMS[k] && n > 0));
  // the tool bar (0.1.17): the server's (a server from before it sends none: your tools go on it, as there)
  const bar = tidyBar(m.bar && typeof m.bar === 'object' ? m.bar : null, carry, ITEMS, toolSlots());
  for (const kind of shared.taking.values()) { // (a tool being picked up goes on the bar if there's room, as it will on the server)
    carry[kind] = (carry[kind] || 0) + 1;
    if (ITEMS[kind] && ITEMS[kind].uses && barUsed(bar) < toolSlots()) bar[kind] = (bar[kind] || 0) + 1;
  }
  you.carry = carry;
  you.bar = bar;
  you.wear = m.wear || {};
  you.seen = m.seen || you.seen || [];
  you.found = Array.isArray(m.found) ? m.found : you.found || []; // the recipes found on the craft mat (inventory.js)
  if (!!m.sleeping !== !!you.sleeping || (m.sleeping && (m.bed ?? null) !== (you.bed ?? null))) setSleeping(m.sleeping, true, m.bed ?? null); // (in a bed too, 0.2.5)
  you.collapsed = !!m.collapsed;
  you.lastKind = carry[you.lastKind] ? you.lastKind : (ITEMS[m.lastKind] && carry[m.lastKind] ? m.lastKind : Object.keys(carry)[0] || null);
  game.setSociety(m.soc); // your society, if you're in one (society.js)
  tickStats();
  drawNeeds();
  drawCarry();
  drawHeld();
}
// the starting layout of things the server needs to look after people while they're away
export function layoutData() {
  const shore = [];
  for (let k = 0; k < 48; k++) {
    const a = (k / 48) * Math.PI * 2;
    const p = shorePointToward(V(POND.x + Math.cos(a) * 20, 0, POND.z + Math.sin(a) * 20));
    if (!solidAt(p.x, p.z, 0, true)) shore.push([+p.x.toFixed(2), +p.z.toFixed(2)]); // (bushes too, as always: the layout stays the same)
  }
  const open = [];
  for (let t = 0; t < 6000 && open.length < 600; t++) {
    const x = (hash(t, 11) * 2 - 1) * (WALK_LIMIT - 1), z = (hash(t, 29) * 2 - 1) * (WALK_LIMIT - 1);
    if (pondShape(x, z) < 1.3 || !roomAt(x, z, 0.6, 0.5)) continue;
    open.push([+x.toFixed(2), +z.toFixed(2)]);
  }
  // where everything was laid out (not where the admin may have moved it to: the server keeps those moves itself), in the
  // game's own order, so the server can check your person is near what they chop, mine, pick or cut (server/src/guard.js)
  const at = (x, z) => [+x.toFixed(2), +z.toFixed(2)], laid = (t) => (t.from ? at(t.from[0], t.from[1]) : at(t.x, t.z));
  return { bushes: berryBushes.map((b) => (b.userData.from ? at(b.userData.from[0], b.userData.from[1]) : at(b.position.x, b.position.z))), shore, open,
    trees: trees.map(laid), rocks: rocks.map(laid), oldStumps: oldStumps.map(laid),
    boulders: rocks.map((r, i) => (r.boulder ? i : -1)).filter((i) => i >= 0), // which rocks are boulders, so the server needn't take a game's word for it
    plants: Object.fromEntries(Object.entries(plants).map(([k, P]) => [k, P.clumps.map((c) => at(c.x, c.z))])),
    apples: [...APPLES.keys()], // which trees are apple trees (0.2.9)
    shrubs: wildBushes.map((t) => at(t.x, t.z)) }; // bushes with no berries, which can be dug up in a camp (0.2.9)
}
function sendLayout() { if (net.sock) net.sock.send(JSON.stringify({ t: 'layout', ...layoutData() })); }
// The shared world: what lies on the ground and how far each berry bush has grown back.
const shared = { on: false, taking: new Map() }; // taking: item id -> kind, while the server confirms
function useSharedWorld(w) {
  shared.on = true;
  for (const it of [...world.items]) removeWorldItem(it.id);
  for (const it of w.items || []) if (ITEMS[it.kind]) addWorldItem(it.kind, it.x, it.z, it.rot, it.id, it.uses);
  drawGraves(w.graves || []);
  usePlaced(w.placed || []);
  const ts = w.trees || {};
  trees.forEach((t, i) => setTreeState(i, ts[i] ? ts[i][0] : 'tree', ts[i] && ts[i][1]));
  for (const i of Object.keys(w.oldStumps || {})) removeOldStump(Number(i));
  const rs = w.rocks || {};
  rocks.forEach((r, i) => setRockState(i, rs[i] ? rs[i][0] : 'whole', rs[i] && rs[i][1]));
  for (const [kind, P] of Object.entries(plants)) for (const c of P.clumps) setPlant(kind, c.i, ((w.plants || {})[kind] || {})[c.i] || 0);
  berryBushes.forEach((b, i) => {
    const s = (w.bushes || [])[i];
    b.userData.count = s && s[0] != null ? s[0] : null;
    b.userData.growFrom = s && s[1] != null ? s[1] : null;
    drawBerries(b);
  });
  const ap = w.apples || {}; // apple trees (0.2.9): what's been picked off each
  for (const i of APPLES.keys()) setApples(i, ap[i] ? ap[i][0] : null, ap[i] ? ap[i][1] : null);
  useCleared(w.cleared); // what's been dug up or cleared in camps (0.2.9)
  useWorldEdits(w); // what the admin moved or took out
  for (const t of allTasks()) if (t.type === 'pickup' && !getItem(t.id)) t.gone = true; // queued things that aren't there any more get skipped
}
// the first player into a brand new world lays it out: the starting sticks and stones, plus where new ones can turn up
function seedWorld() {
  const caps = {}, spotsFor = {};
  for (const it of Object.values(ITEMS)) if (it.startInWorld) caps[it.id] = it.startInWorld;
  const near = (place) => Object.keys(DATA.items).filter((k) => DATA.items[k].spawnsNear === place); // items that turn up by trees or boulders
  for (const k of [...near('trees'), ...near('boulders')]) spotsFor[k] = [];
  let n = 0;
  for (const a of spots.values()) {
    for (let k = 0; k < a.length; k += 4, n++) {
      const tree = a[k + 3] === 1, r = a[k + 2];
      const kinds = near(tree ? 'trees' : r > 0.45 ? 'boulders' : '').filter((kind) => spotsFor[kind].length < 400); // sticks fall under trees, stones turn up by boulders
      if (!kinds.length) continue;
      const ang = hash(n, 77) * Math.PI * 2, d = tree ? r + 0.4 : r + 0.35;
      const x = a[k] + Math.cos(ang) * d, z = a[k + 1] + Math.sin(ang) * d;
      if (squareDist(x, z) > WALK_LIMIT - 1 || pondShape(x, z) < 1.3 || solidAt(x, z, 0, true)) continue;
      for (const kind of kinds) spotsFor[kind].push([x, z]);
    }
  }
  const src = Object.values(SOURCES).find(harvests);
  net.sock.send(JSON.stringify({
    t: 'seed', items: START_ITEMS, spots: spotsFor, caps,
    holds: src ? bushHolds(src) : 5, regrowMs: src ? src.regrowHours * 3600000 : 0, respawnMs: (SETTINGS.respawnMinutes || 10) * 60000,
    layout: layoutData(),
  }));
}
// Telling the server what you did (picked up, chopped, ate...). It's told where you are first, because it checks you're
// near enough (server/src/guard.js). If the connection is down, what you did is kept and sent once it's back (within
// half a minute; after that the server's word stands and the game shows the world as the server has it).
export const outbox = []; // [when, message]
const OUTBOX_MS = 30000, BLIP_MS = ((DATA.away || {}).comeBackSeconds || 0) * 1000; // BLIP_MS: your person stays put on the server this long after the connection goes
export function sendAct(msg) {
  if (game.online()) { game.sendMove(); net.sock.send(JSON.stringify(msg)); return true; }
  if (msg.t !== 'sit') { outbox.push([Date.now(), msg]); if (outbox.length > 8) outbox.shift(); }
  return false;
}
// The connection is back. First, pick-ups the server never answered (and ones too old to send) are forgotten: its word
// on what you carry stands. Then what's still waiting is sent, and the server says how your person is now.
function forgetOldTakes() {
  const waiting = new Set(outbox.filter(([at, msg]) => msg.t === 'take' && Date.now() - at < OUTBOX_MS).map(([, msg]) => msg.id));
  for (const id of [...shared.taking.keys()]) if (!waiting.has(id)) shared.taking.delete(id);
}
function flushOutbox() {
  const fresh = outbox.splice(0).filter(([at]) => Date.now() - at < OUTBOX_MS);
  if (!fresh.length || !game.online()) return;
  net.last = null;
  game.sendMove(); // where you are now (the server checks you're near what you did)
  for (const [, msg] of fresh) net.sock.send(JSON.stringify(msg));
  net.sock.send(JSON.stringify({ t: 'sync' })); // then your person as the server has them now
}
// Told to slow down (0.2.15): the game may already show what the server turned down, like a fourth Make tapped within a
// second (the server allows about one a second, three at once), so it asks for your person as the server has them, which
// puts that right straight away instead of at the next tick. Once for a burst of them, and at most every 6 seconds (the
// server allows a sync about every 5).
let syncDue = null, syncedAt = -1e9;
function syncSoon() {
  if (syncDue || ui.mode !== 'world' || !player) return;
  syncDue = setTimeout(() => {
    syncDue = null;
    if (!game.online() || ui.mode !== 'world' || !player) return;
    syncedAt = performance.now();
    net.sock.send(JSON.stringify({ t: 'sync' }));
  }, Math.max(400, syncedAt + 6000 - performance.now()));
}
function shareTake(item) {
  shared.taking.set(item.id, item.kind);
  sendAct({ t: 'take', id: item.id });
}
function tookBack(m) {
  const kind = shared.taking.get(m.id);
  shared.taking.delete(m.id);
  if (m.ok) { if (getItem(m.id)) removeWorldItem(m.id); return; } // (it was back on the ground if this was sent after a reconnect)
  if (!kind) return;
  if (takeFromCarry(kind, 1)) { drawHeld(); drawCarry(); }
  showTag(m.why || 'Someone got there first', headTop(), 2);
}
function sharePick(bush) { sendAct({ t: 'pick', bush }); }
// putting things on the ground: the world adds them (for everyone, you included)
function placeItems(list) {
  if (list.length) sendAct({ t: 'drop', items: list });
}
// the server says where your person really is (the game had them somewhere they couldn't have got to): go there
function snapTo(x, z) {
  if (!player || !Number.isFinite(x) || !Number.isFinite(z)) return;
  stopQueue();
  let bx = inWorld(x), bz = inWorld(z);
  if (heightAt(bx, bz) < WATER_Y + 0.1) { const sp = shorePointToward(V(bx + (bx - POND.x), 0, bz + (bz - POND.z))); bx = sp.x; bz = sp.z; }
  [bx, bz] = outsideSolid(bx, bz);
  game.playerGround = groundY(bx, bz);
  player.position.set(bx, game.playerGround, bz);
  net.last = null;
}
// The server can close the world for maintenance, and send out-of-date games to the newest version.
// The new version can take a minute or two to reach the link, so if a reload still gets the old one,
// wait 20 seconds and try again rather than reloading over and over.
const UPDATE_KEY = 'pocket-life:updating';
export const maint = { on: false };
function getUpdate(min) {
  let last = 0;
  try { last = Number(sessionStorage.getItem(UPDATE_KEY)) || 0; } catch (err) { /* private mode */ }
  const wait = Date.now() - last < 90000 ? 20000 : 0; // reloaded a moment ago and still old: give the link time
  try { sessionStorage.setItem(UPDATE_KEY, String(Date.now() + wait)); } catch (err) { /* private mode */ }
  if (wait) showMaintenance(`Getting the newest version (${min})…`);
  setTimeout(() => {
    const url = new URL(location.href);
    url.searchParams.set('v', `${min}.${Date.now() % 100000}`);
    location.replace(url.href);
  }, wait);
}
export function showMaintenance(text, title = 'Back soon', note = 'Your person is safe. This page checks again by itself.') {
  maint.on = true;
  showJoining(false);
  $('maintTitle').textContent = title;
  $('maintNote').textContent = note;
  $('adminPanel').hidden = true; $('adminPick').hidden = true; // (the admin's password box stays if it's open: it's the way in while maintenance is on)
  closeFeedback(); closeReport(); game.closeSay(); closeMenu(); closeRules(); $('pause').hidden = true;
  game.paused = true; // needs don't drain while the world is closed
  $('maintText').textContent = text || 'Pocket Life is being updated. It will be back in a few minutes.';
  $('maint').hidden = false;
}
export function hideMaintenance() {
  if (!maint.on) return;
  maint.on = false; game.paused = false; $('maint').hidden = true;
}
// the dot by the time: green online (with how many), orange connecting, grey offline
export function setNet(state, n) {
  $('netLine').dataset.state = state;
  $('netText').textContent = state === 'online' ? `${n || 1} online` : state === 'connecting' ? (net.fails >= 2 ? "Can't connect. Trying again…" : 'Connecting…') : 'Offline';
  if (ui.mode === 'menu') drawMenu();
}
// feedback from the Menu: goes to the server (and on to the admin page), with the version and device
const HTTP_BASE = SERVER.replace(/^ws/, 'http').replace(/\/world$/, '');
function openFeedback() { closePause(); $('feedback').hidden = false; $('feedbackText').value = ''; $('feedbackText').focus(); }
function closeFeedback() { $('feedback').hidden = true; $('feedbackText').blur(); }
$('feedbackCancel').addEventListener('click', closeFeedback);
$('feedbackForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('feedbackText').value.trim().slice(0, 1000);
  closeFeedback();
  if (!text) return;
  const note = { t: 'feedback', text, v: `${VERSION}${TEST_BUILD ? ` test ${DATA.build}` : ''}`, device: navigator.userAgent.slice(0, 200),
    x: player ? Math.round(player.position.x) : null, z: player ? Math.round(player.position.z) : null, name: you.look ? you.look.name : '' };
  if (game.online()) { net.sock.send(JSON.stringify(note)); return; }
  try {
    await fetch(`${HTTP_BASE}/feedback?world=live`, { method: 'POST', body: JSON.stringify(note), headers: { 'Content-Type': 'text/plain' } });
    showTag('Thanks for the feedback!', headTop(), 2.5);
  } catch (err) { showTag("Couldn't send it. Try again later.", headTop(), 2.5); }
});
/* ---------- when something goes wrong ----------
   An error in the game is caught so the game carries on, and a short note goes to the admin's Inbox by itself (as
   feedback starting "Game error", with the version and device): each problem once, 5 a visit at most. The server counts
   repeats of the same note instead of listing them all. The line numbers are in the game's parts joined in PARTS order. */
const errorsSeen = new Set();
function reportError(err, where) {
  const what = `${where}: ${err && err.message ? err.message : String(err)}`.slice(0, 200);
  if (errorsSeen.has(what) || errorsSeen.size >= 5) return;
  errorsSeen.add(what);
  console.error(err);
  try {
    const trace = String((err && err.stack) || '').split('\n').slice(1, 4).map((l) => l.trim().replace(/\(?(?:blob:|https?:)\S*?([\w.-]+\.js)(?:\?[^:\s]*)?(:\d+:\d+)\)?$/, '$1$2')).join(' | ').slice(0, 300);
    const note = { t: 'feedback', auto: true, text: `Game error (${what})${trace ? `\n${trace}` : ''}`, v: `${VERSION}${TEST_BUILD ? ` test ${DATA.build}` : ''}`, device: navigator.userAgent.slice(0, 200),
      x: player ? Math.round(player.position.x) : null, z: player ? Math.round(player.position.z) : null, name: you.look ? you.look.name : '' };
    if (game.online()) net.sock.send(JSON.stringify(note));
    else if (HTTP_BASE) fetch(`${HTTP_BASE}/feedback?world=live`, { method: 'POST', body: JSON.stringify(note), headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
    if (where === 'frame' && player) showTag('Something went wrong. If the game looks stuck, reload the page.', headTop(), 6);
  } catch (e) { /* nothing more to do */ }
}
window.addEventListener('error', (e) => reportError(e.error || e.message, 'error'));
window.addEventListener('unhandledrejection', (e) => reportError(e.reason, 'promise'));
// What's new: the dev log from game-data.json, newest first. Each version shows its release date and its
// changes as + added, ~ improved and − fixed lines (docs/design/working.md). The newest is open, older ones fold.
const NEWS_KINDS = [['added', '+', 'Added'], ['improved', '~', 'Improved'], ['fixed', '−', 'Fixed']];
function newsDate(v) { // "23 Nov 2026", or "21 to 23 Nov 2026" when the entry has a "from" date
  const day = (s) => { const [y, m, d] = String(s || '').split('-').map(Number); return y && m && d ? { y, m, d } : null; };
  const a = day(v.from), b = day(v.date);
  if (!b) return '';
  const full = (x) => `${x.d} ${MONTHS[x.m - 1]} ${x.y}`;
  if (!a || (a.y === b.y && a.m === b.m && a.d === b.d)) return full(b);
  if (a.y !== b.y) return `${full(a)} to ${full(b)}`;
  return `${a.d}${a.m === b.m ? '' : ` ${MONTHS[a.m - 1]}`} to ${full(b)}`;
}
function openNews() {
  closePause();
  game.paused = true;
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const line = (kind, sym, word, text) => {
    const li = mk('li', `news-${kind}`);
    const s = mk('b', 'news-sym', sym);
    s.setAttribute('aria-hidden', 'true');
    li.append(s, mk('span', 'sr-only', word ? `${word}: ` : ''), mk('span', null, text));
    return li;
  };
  const key = mk('div', 'news-key');
  for (const [k, sym, word] of NEWS_KINDS) { const s = mk('span', `news-${k}`); s.append(mk('b', 'news-sym', sym), word); key.appendChild(s); }
  const rows = [key];
  (DATA.devlog || []).forEach((v, i) => {
    if (i === 1) rows.push(mk('div', 'news-sec', 'Version history'));
    const entry = mk('details', 'news-entry');
    entry.open = i === 0;
    const h = mk('summary', 'news-head');
    h.append(mk('span', 'news-ver', `v${String(v.version).replace(' to ', ' to v')}`)); // a folded range reads "v0.1.0 to v0.1.21"
    if (v.title) h.append(mk('span', 'news-title', v.title));
    h.append(mk('span', 'news-date', newsDate(v)));
    const ul = mk('ul', 'news-lines');
    for (const [k, sym, word] of NEWS_KINDS) for (const t of v[k] || []) ul.appendChild(line(k, sym, word, t));
    entry.append(h, ul);
    rows.push(entry);
  });
  $('newsBody').replaceChildren(...rows);
  $('news').hidden = false;
  $('newsBody').scrollTop = 0;
}
function closeNews() { $('news').hidden = true; game.paused = false; }
$('newsClose').addEventListener('click', closeNews);
for (const b of document.querySelectorAll('[data-gfx]')) b.addEventListener('click', () => applyGraphics(b.dataset.gfx));
// Report: pick a reason, add a note if you like. It goes to the server with what they said lately.
let reporting = null;
function openReport(o) {
  reporting = o;
  $('reportTitle').textContent = `Report ${o.title}`;
  $('reportNote').value = '';
  for (const b of document.querySelectorAll('[data-reason]')) b.setAttribute('aria-pressed', 'false');
  $('reportSend').disabled = true;
  $('report').hidden = false;
}
function closeReport() { $('report').hidden = true; reporting = null; $('reportNote').blur(); }
for (const b of document.querySelectorAll('[data-reason]')) b.addEventListener('click', () => {
  for (const x of document.querySelectorAll('[data-reason]')) x.setAttribute('aria-pressed', String(x === b));
  $('reportSend').disabled = false;
});
$('reportCancel').addEventListener('click', closeReport);
$('reportForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const pick = document.querySelector('[data-reason][aria-pressed="true"]');
  const o = reporting;
  closeReport();
  if (!o || !pick) return;
  if (!game.online()) { showTag("You're offline, so it couldn't be sent", headTop(), 2.5); return; }
  net.sock.send(JSON.stringify({ t: 'report', id: o.id, reason: pick.dataset.reason, note: $('reportNote').value.trim().slice(0, 500) }));
});
