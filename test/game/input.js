/* ---------- tapping and clicking the world ---------- */
// Left-click or tap: walk there, or pick up or use what's there. Right-click, or hold a finger down
// on a phone, opens a small menu of what you can do with that thing.
import * as THREE from 'three';
import { game, share } from './links.js';
import { app, camera, canvas, clamp01, DATA, lerpAngle, scene, SETTINGS, V } from './core.js';
import { groundY, pondShape, terrain, water, WATER_Y, WORLD_HALF } from './land.js';
import { berryBushes, interactive, oldStumps, reeds, rocks, trees, wildBushes } from './nature.js';
import { growsIn, plantNear, plantReady, PLANTS, plants, plantTarget } from './plants.js';
import { applesOn, appleReadyIn, berriesOn, CHOP, copyOwner, growsBackIn, isApple, MINE, readyIn, ripe, stumpGrowsIn, treeNear } from './world-build.js';
import { $, buildItem, countLabel, fmt, harvests, ITEMS, SOURCES, withA } from './items.js';
import { disposeMaterials, setArm } from './people.js';
import { getItem, HIT_MAT, itemViews, world } from './world-items.js';
import {
  hasTool, headTop, heldView, hudZone, measureHud, player, removeLabel, ring, showInspect, showTag, tapMark, toolNeed, ui,
  you,
} from './you.js';
import { slowness, spendEnergy } from './needs.js';
import { hideHint } from './tips.js';
import { bagDropAt, bagOpen, closeBag, closeCraft, craftOpen, itemPic } from './inventory.js';
import { controls } from './camera.js';
import {
  allTasks, feetOnGround, findPath, inWorld, nextTask, queuedItem, queueTask, resetPose, REST, setLegs, setSleeping,
  shorePointToward, solidAt, tooTiredToWake, wakeUp, walk, walkFirst,
} from './moving.js';
import {
  claimAt, claimMine, digActions, endSit, holdSit, movePlacing, notMineAt, placed, placedActions, placedName, placing, stopPlacing,
} from './placeables.js';
// shared for files further down game/main.js, and the variables other files change (game/links.js)
share({
  get camFree() { return camFree; }, set camFree(v) { camFree = v; }, closeMenu, get ndc() { return ndc; },
  get paused() { return paused; }, set paused(v) { paused = v; }, pickTarget, get ray() { return ray; }, toCanvas,
});

export const ray = new THREE.Raycaster();
export const ndc = new THREE.Vector2();
const tmp2 = V();
let down = null, multi = false, pressTimer = null, swallowTap = false, lastPointer = 'mouse';
function toCanvas(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  return [e.clientX - r.left, e.clientY - r.top];
}
const cancelPress = () => { clearTimeout(pressTimer); pressTimer = null; };
canvas.addEventListener('pointerdown', (e) => {
  lastPointer = e.pointerType;
  if (bagOpen()) closeBag();
  if (craftOpen()) closeCraft();
  if (!$('chat').hidden) game.closeSay(); // tapping the world puts the chat away
  cancelPress();
  if (!e.isPrimary) { multi = true; return; }
  multi = false;
  if (swallowTap) { swallowTap = false; down = null; return; } // that press only closed the menu
  if (e.button !== 0) { down = null; return; } // right and middle buttons don't walk
  down = { x: e.clientX, y: e.clientY, t: e.timeStamp };
  // pressing a loose item can turn into dragging it (mouse: move; touch: hold a moment, then move) onto the ground, a fire or you
  wdrag = null;
  if (ui.mode === 'world' && player && !you.dead && !paused && !placing.on) {
    const hit = pickTarget(...toCanvas(e));
    if (hit && hit.kind === 'item' && !queuedItem(hit.item.id)) { // (one already queued to move stays put)
      wdrag = { item: hit.item, x: e.clientX, y: e.clientY, ready: e.pointerType === 'mouse', ghost: null };
      if (wdrag.ready) controls.enableRotate = false; // a mouse on a loose item drags it, not the view
      else { const w = wdrag; w.timer = setTimeout(() => { w.ready = true; }, 300); }
    }
  }
  if (e.pointerType !== 'mouse') {
    const at = { clientX: e.clientX, clientY: e.clientY };
    pressTimer = setTimeout(() => {
      pressTimer = null;
      if (!down || multi) return;
      const [px, py] = toCanvas(at);
      if (openMenuAt(px, py)) { down = null; endWorldDrag(); }
    }, 480);
  }
});
let wdrag = null;
function endWorldDrag() {
  controls.enableRotate = true;
  if (!wdrag) return;
  clearTimeout(wdrag.timer);
  if (wdrag.ghost) { wdrag.ghost.remove(); game.bagDragging = false; game.dragPoint = null; }
  wdrag = null;
}
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') { hoverAt = e.buttons ? null : { clientX: e.clientX, clientY: e.clientY }; hoverWait = 0; }
  if (wdrag && wdrag.ready && !wdrag.ghost && Math.hypot(e.clientX - wdrag.x, e.clientY - wdrag.y) > 8 && getItem(wdrag.item.id)) {
    const g = document.createElement('div');
    g.className = 'drag-ghost';
    g.appendChild(itemPic(wdrag.item.kind));
    document.body.appendChild(g);
    wdrag.ghost = g;
    game.bagDragging = true;
    game.dragPoint = { x: e.clientX, y: e.clientY, armed: false };
    controls.enableRotate = false; // the view holds still while you drag (it slides at the edges instead)
    down = null; // not a tap any more
    cancelPress();
  }
  if (wdrag && wdrag.ghost) {
    wdrag.ghost.style.transform = `translate(${e.clientX - 28}px, ${e.clientY - 28}px)`;
    if (game.dragPoint) { game.dragPoint.x = e.clientX; game.dragPoint.y = e.clientY; }
  }
  if (pressTimer && down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) cancelPress();
});
canvas.addEventListener('pointercancel', () => { cancelPress(); endWorldDrag(); });
canvas.addEventListener('pointerleave', () => { hoverAt = null; });
canvas.addEventListener('pointerup', (e) => {
  cancelPress();
  if (wdrag && wdrag.ghost) {
    const w = wdrag;
    endWorldDrag();
    if (getItem(w.item.id)) bagDropAt({ kind: w.item.kind }, e, w.item);
    return;
  }
  endWorldDrag();
  if (!e.isPrimary || multi || !down) return;
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12 || e.timeStamp - down.t > 550) return;
  down = null;
  const [px, py] = toCanvas(e);
  handleTap(px, py);
});
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (lastPointer !== 'mouse') return; // on a phone, holding a finger down opens the menu instead
  const [px, py] = toCanvas(e);
  openMenuAt(px, py);
});
function labelOf(o) {
  while (o && !o.userData.label && o.parent) o = o.parent;
  return o && o.userData.label ? o : null;
}
// sticks and stones are small, so a tap close to one counts
function itemNear(px, py, maxPx) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  let best = null, bd = maxPx;
  for (const it of world.items) {
    const v = itemViews.get(it.id);
    if (!v) continue;
    tmp2.copy(v.position).project(camera);
    if (tmp2.z > 1) continue;
    const d = Math.hypot((tmp2.x * 0.5 + 0.5) * w - px, (-tmp2.y * 0.5 + 0.5) * h - py);
    if (d < bd) { bd = d; best = it; }
  }
  return best;
}
function itemCloseTo(x, z, maxM) {
  let best = null, bd = maxM;
  for (const it of world.items) {
    const d = Math.hypot(it.x - x, it.z - z);
    if (d < bd) { bd = d; best = it; }
  }
  return best;
}
// What's under a tap or click: the first thing that's really there (Luke, 6 Dec 2026: "when something is in the way it
// selects the front thing, even though it's a direct click onto something else"). Small things have a bigger invisible
// area round them so they're easy to tap (a stick, a campfire), but an area only counts when the tap is on the thing
// itself, or on nothing else at all. A near miss (a finger's width from a stick or stone, or a person) is the same: only
// when the tap isn't on something. (Before, anything you could use or pick up won over whatever was in front of it, and
// those areas won over what was behind them.)
// another person close to a tap on screen (their middle, about a metre up). on: only a tap on their body
function personNear(px, py, maxPx = 42, on = false) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  let best = null, bd = on ? 1 : maxPx;
  for (const o of game.others.values()) {
    if (!o.shown) continue; // not drawn (too many people about)
    tmp2.copy(o.mesh.position); tmp2.y += 0.9;
    tmp2.project(camera);
    if (tmp2.z > 1) continue;
    const dx = (tmp2.x * 0.5 + 0.5) * w - px, dy = (-tmp2.y * 0.5 + 0.5) * h - py;
    if (on) { // their body on screen: about a metre and three quarters tall and half a metre wide, wherever the camera is
      const m = personSize(o.mesh.position, w, h), d = Math.hypot(dx / (m * 0.32), dy / (m * 0.95));
      if (d < bd) { bd = d; best = o; }
      continue;
    }
    const d = Math.hypot(dx, dy);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}
// how many pixels a metre is on screen at that spot (for a person's body)
function personSize(at, w, h) {
  tmp2.copy(at).project(camera); const y0 = tmp2.y;
  tmp2.copy(at); tmp2.y += 1; tmp2.project(camera);
  return Math.max(4, Math.abs(tmp2.y - y0) * 0.5 * h);
}
// a loose item's own shape (the box its look fills), to tell a tap on it from one on its bigger area. Worked out once
// per kind, in the frame its tap area sits in: the item itself, or just its place and turn when it's drawn with others
const SHAPE_BOX = new Map();
function itemShapeBox(kind, together) {
  const key = `${kind}:${together ? 1 : 0}`;
  if (!SHAPE_BOX.has(key)) {
    let box = null;
    try {
      const { model } = buildItem(kind);
      model.position.set(0, 0, 0);
      if (together) model.rotation.y = 0; else { model.rotation.set(0, 0, 0); model.scale.set(1, 1, 1); }
      box = new THREE.Box3().setFromObject(model).expandByScalar(0.05);
      disposeMaterials(model);
    } catch (err) { box = null; }
    SHAPE_BOX.set(key, box && !box.isEmpty() ? box : null);
  }
  return SHAPE_BOX.get(key);
}
const onRay = new THREE.Ray(), onInv = new THREE.Matrix4(), onAt = new THREE.Vector3();
// how far along the tap's ray it meets the item's own shape (Infinity: it doesn't)
function itemDepth(view) {
  const item = getItem(view.userData.itemId), box = item && ITEMS[item.kind] && itemShapeBox(item.kind, !!view.userData.drawn);
  if (!box) return -1; // (no shape to go by: its area counts, as it always did)
  view.updateWorldMatrix(true, false);
  onRay.copy(ray.ray).applyMatrix4(onInv.copy(view.matrixWorld).invert());
  if (!onRay.intersectBox(box, onAt)) return Infinity;
  return onAt.applyMatrix4(view.matrixWorld).distanceTo(ray.ray.origin);
}
// is this hit on the thing itself? An invisible tap area (HIT_MAT) only is when it's a loose item and the tap meets its
// shape before anything else that's really there (behind: before is the object, before: what was hit before is before)
// grass blades and the pond's reeds: thin, so a tap can go between them to what's behind (an ore vein made of pieces is solid)
export const thin = (o) => o === reeds || (o.userData.plant != null && (plants[o.userData.plant] || {}).form !== 'parts');
export function realHit({ h, o }, before = Infinity) {
  if (h.object.material !== HIT_MAT) return true;
  if (!o.userData.itemId) return false;
  const d = itemDepth(o);
  return d < 0 || d <= before + 0.02;
}
export function pickTarget(px, py) {
  ray.setFromCamera(ndc, camera);
  const groundHit = ray.intersectObject(terrain, false)[0];
  const limit = groundHit ? groundHit.distance + 0.6 : Infinity;
  const hits = [];
  for (const h of ray.intersectObjects(interactive, true)) {
    if (h.distance > limit) break;
    if (h.object === water && groundY(h.point.x, h.point.z) > WATER_Y + 0.02) continue; // that bit of the pond is under the grass
    const o = labelOf(h.object);
    if (o) hits.push({ h, o });
  }
  // the first thing the tap is really on: something solid to see, or a loose item whose own shape it meets before that.
  // Grass and reeds are thin, so they never hide what's behind them: they only count when the tap is on nothing else
  const solid = hits.find(({ h, o }) => h.object.material !== HIT_MAT && !thin(o)), solidD = solid ? solid.h.distance : Infinity;
  const real = hits.find((x) => (x === solid ? true : !thin(x.o) && x.h.distance <= solidD && realHit(x, solidD))) || null;
  // another person: a tap on their body wins over anything behind them; near them (a finger's width) only when the tap
  // isn't on something else
  const someone = personNear(px, py, 42, true) || (real ? null : personNear(px, py));
  if (someone && (!real || real.h.distance > camera.position.distanceTo(someone.mesh.position) - 0.6)) return { kind: 'person', person: someone, name: someone.title };
  const { h: hit = null, o: owner = null } = real || hits.find(({ h }) => h.object.material === HIT_MAT) || hits[0] || {}; // (nothing really under it: the nearest easy-to-tap area, then grass)
  if (player && owner === player) return { kind: 'you' }; // (with no person, as in admin mode, a tap on bare ground has no owner either: it isn't you)
  const gp = groundHit && groundHit.point;
  // a near miss still counts when the tap is on nothing else: within a finger's width on screen, or about a metre on the ground
  const item = (owner && owner.userData.itemId && getItem(owner.userData.itemId))
    || (owner ? null : itemNear(px, py, lastPointer === 'mouse' ? 34 : 46))
    || (owner || !gp ? null : itemCloseTo(gp.x, gp.z, 0.9));
  if (item) return { kind: 'item', item, name: ITEMS[item.kind].name };
  if (owner && owner.userData.placedId != null && placed.has(owner.userData.placedId)) { const th = placed.get(owner.userData.placedId); return { kind: 'placed', th, name: placedName(th) }; }
  const isWater = owner === water || (!hit && gp && (pondShape(gp.x, gp.z) < 0.86 || gp.y < WATER_Y + 0.1));
  const srcId = isWater ? water.userData.source : owner && owner.userData.source;
  if (srcId && SOURCES[srcId]) {
    const t = { type: 'use', source: srcId, water: isWater };
    if (!isWater && owner.isInstancedMesh) Object.assign(t, { x: hit.point.x, z: hit.point.z, stop: 0.9, top: hit.point.y });
    else if (!isWater) {
      const box = new THREE.Box3().setFromObject(owner);
      Object.assign(t, { x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2, top: box.max.y,
        stop: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 + 0.3 });
    }
    if (owner && owner.userData.bushId != null) t.bush = owner.userData.bushId;
    return { kind: 'use', task: t, name: SOURCES[srcId].name };
  }
  if (isWater) return { kind: 'shore', name: 'Pond' };
  if (owner && owner.userData.grave) return { kind: 'grave', name: owner.userData.label, x: owner.position.x, z: owner.position.z };
  if (owner && owner.userData.stump != null) return { kind: 'stump', idx: owner.userData.stump, name: 'Tree stump', x: owner.position.x, z: owner.position.z };
  if (owner && owner.userData.oldStump != null) { const o = oldStumps[owner.userData.oldStump]; return { kind: 'oldStump', idx: owner.userData.oldStump, name: 'Tree stump', x: o.x, z: o.z }; }
  const copy = hit && hit.object && hit.object.isInstancedMesh && hit.instanceId != null ? copyOwner.get(`${hit.object.uuid}:${hit.instanceId}`) : null;
  const rk = owner && owner.userData.rock != null ? owner.userData.rock : copy && copy.kind === 'rock' ? copy.i : -1;
  if (rk >= 0 && rocks[rk].state !== 'gone') { const r = rocks[rk]; return { kind: 'rock', idx: rk, name: r.boulder ? (r.state === 'mined' ? 'Mined boulder' : 'Boulder') : 'Rock', x: r.x, z: r.z }; }
  if (copy && copy.kind === 'oldStump' && !oldStumps[copy.i].gone) { const o = oldStumps[copy.i]; return { kind: 'oldStump', idx: copy.i, name: 'Tree stump', x: o.x, z: o.z }; }
  if (copy && copy.kind === 'tree' && (trees[copy.i].state === 'tree' || trees[copy.i].state === 'young')) return treeTarget(copy.i, hit);
  const sh = owner && owner.userData.shrub != null ? owner.userData.shrub : copy && copy.kind === 'shrub' ? copy.i : -1; // a bush with no berries (0.2.9)
  if (sh >= 0 && wildBushes[sh] && !wildBushes[sh].cleared) { const b = wildBushes[sh]; return { kind: 'shrub', idx: sh, name: 'Bush', x: b.x, z: b.z }; }
  if (owner && (owner.userData.label === 'Tree' || owner.userData.label === 'Pine tree')) {
    const i = treeNear(hit.point);
    if (i >= 0) return treeTarget(i, hit);
  }
  if (hit && hit.object && hit.object.userData.plant && hit.instanceId != null) {
    const P = plants[hit.object.userData.plant], c = P && P.clumps[Math.floor(hit.instanceId / P.per)];
    if (c && !c.cleared) return plantTarget(hit.object.userData.plant, c);
  }
  if (owner) return { kind: 'thing', owner, hit, name: owner.userData.label || '' };
  const pl = gp && plantNear(gp);
  if (pl) return plantTarget(pl.kind, pl.c);
  if (gp) return { kind: 'ground', point: gp, name: '' };
  return null;
}
// a tree: an apple tree (0.2.9), a young one the wild grew back, or just a tree
function treeTarget(i, hit) {
  const tr = trees[i];
  return { kind: 'tree', idx: i, young: tr.state === 'young', name: tr.state === 'young' ? 'Young tree' : isApple(i) ? 'Apple tree' : tr.pine ? 'Pine tree' : 'Tree', x: tr.x, z: tr.z, hit };
}
// Walking needs a double tap (or double-click), so a stray tap doesn't send you off.
// The first tap leaves a faint ring where you'd go; tap again near it, quickly, to walk.
const DOUBLE_MS = 420, DOUBLE_PX = 45;
let firstTap = null;
const tapRing = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.32, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
tapRing.rotation.x = -Math.PI / 2;
tapRing.visible = false;
tapRing.renderOrder = 2;
scene.add(tapRing);
function showTapRing(p) {
  tapRing.position.set(p.x, groundY(p.x, p.z) + 0.05, p.z);
  tapRing.userData.age = 0;
  tapRing.visible = true;
}
export function fadeTapRing(dt) {
  if (!tapRing.visible) return;
  const age = (tapRing.userData.age += dt), life = DOUBLE_MS / 1000;
  tapRing.material.opacity = 0.55 * Math.max(0, 1 - age / life);
  tapRing.scale.setScalar(1 + age * 0.6);
  if (age >= life) tapRing.visible = false;
}
function handleTap(px, py) {
  if (ui.mode === 'admin') { game.adminTap(px, py); return; } // admin mode: what the admin can do with it (admin-mode.js)
  if (ui.mode !== 'world' || !player || you.dead || paused) return;
  if (!game.online()) { showTag('Reconnecting…', headTop(), 1.5); return; }
  if (placing.on) { // choosing where to put something: a tap moves it there
    ray.setFromCamera(ndc, camera);
    const g = ray.intersectObject(terrain, false)[0];
    if (g) movePlacing(g.point.x, g.point.z);
    return;
  }
  const t = pickTarget(px, py);
  if (!t) return;
  if (t.kind === 'you') { firstTap = null; openMenuAt(px, py, { kind: 'self', name: 'You' }); return; }
  // a stick, stone, berry bush or the pond: open the menu of what you can do with it
  if (['item', 'use', 'person', 'grave', 'tree', 'stump', 'oldStump', 'rock', 'plant', 'placed', 'shrub'].includes(t.kind)) { firstTap = null; openMenuAt(px, py, t); return; }
  // the ground (or a rock, tree or log): one tap opens Walk here, a quick double-tap walks straight there
  const now = performance.now();
  if (!firstTap || now - firstTap.t > DOUBLE_MS || Math.hypot(px - firstTap.px, py - firstTap.py) > DOUBLE_PX) {
    firstTap = { t: now, px, py };
    const p = t.point || (t.hit && t.hit.point);
    if (p) showTapRing(p);
    openMenuAt(px, py, t);
    return;
  }
  firstTap = null;
  tapRing.visible = false;
  closeMenu();
  walkToTarget(t);
}
// walk to the ground, the shore, or up to a rock, tree or log (after anything already queued)
function walkToTarget(t) {
  if (t.kind === 'shore') { walkFirst(shorePointToward(player.position)); return; }
  if (t.kind === 'thing') {
    const { owner, hit } = t;
    const p = hit.point;
    const dx = p.x - player.position.x, dz = p.z - player.position.z, d = Math.hypot(dx, dz) || 1;
    const stopAt = owner.isInstancedMesh ? 1.1 : 0.9;
    walkFirst(V(p.x - (dx / d) * stopAt, 0, p.z - (dz / d) * stopAt));
    return;
  }
  walkFirst(t.point);
}
// where a tapped thing is, to check claims (people, the ground and the pond are never blocked)
function targetSpot(t) {
  if (t.kind === 'item') return [t.item.x, t.item.z];
  if (t.kind === 'placed') return [t.th.x, t.th.z];
  if (t.kind === 'use') return t.task.water || t.task.x == null ? null : [t.task.x, t.task.z];
  if (['tree', 'stump', 'oldStump', 'rock', 'plant', 'shrub'].includes(t.kind)) return [t.x, t.z];
  return null;
}
/* ---------- clearing land (0.2.9, Luke): only in your own camp. Out in the wild it shows greyed out, saying so ---------- */
const CLEARING = DATA.clearing || {};
const inMyCamp = (x, z) => { const c = claimAt(x, z); return !!c && claimMine(c); };
// the tap menu line for clearing something: what, where it is, its rule (tool, seconds) and the task it queues
function clearAction(label, x, z, rule, task) {
  const tool = rule.tool, has = !tool || hasTool(tool), mine = inMyCamp(x, z);
  return { label, note: !mine ? 'Only in your camp' : has ? `${rule.seconds || 8} s` : toolNeed(tool), disabled: !mine || !has, run: () => queueTask(task) };
}
const clearRule = (key) => (Object.hasOwn(CLEARING, key) ? CLEARING[key] : null);
const allQueued = (type, idx) => allTasks().filter((q) => q.type === type && q.idx === idx).length; // (so a tree's last apple isn't queued twice)
// the small menu. Inside someone else's claim it only says whose claim it is, with Walk here (and Admin for the admin)
export function menuActions(t) {
  const acts = thingActions(t), at = t && targetSpot(t), c = at && notMineAt(at[0], at[1]);
  if (!c) return acts;
  const soc = String(c.claim.who).startsWith('s:'); // a society's claim (0.1.5: every claim is one), called by its name
  return [{ label: soc ? c.claim.name : `${c.claim.name}'s camp`, note: soc ? 'Only its members can use things here' : 'Only they can use things here', disabled: true }, ...acts.filter((a) => a.foot || a.admin || a.label === 'Walk here')];
}
/* ---------- Inspect (0.2.16, Luke: on every tap menu): what a thing is and how it's doing, over it for a few seconds ----------
   "Berry bush · 3 berries", "Tree · chop it for 1 log and 2 sticks". Tips about tools live here too ("faster with a stone
   knife"), so the notes in the menu stay short: how long it takes, how many are left, or when it's ready. */
const givesWords = (gives) => Object.entries(gives || {}).filter(([k]) => ITEMS[k])
  .map(([k, n]) => (Array.isArray(n) ? `${n[0]} to ${n[1]} ${ITEMS[k].plural.toLowerCase()}` : countLabel(k, n).toLowerCase()));
const andList = (w) => (w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}` : w[0] || '');
const withTool = (kind) => (kind && ITEMS[kind] ? withA(ITEMS[kind].name.toLowerCase()) : '');
// the Inspect line along the bottom of a menu: words is a function (worked out when it's tapped), shown h metres up at x, z
const inspectAt = (words, x, z, h, gap = 2) => ({ label: 'Inspect', foot: true, run: () => showInspect(words(), V(x, groundY(x, z) + h, z), gap) });
function treeWords(t) {
  if (t.young) return `Young tree · ready to chop in ${stumpGrowsIn(t.idx)}`;
  if (t.kind === 'stump') return `Tree stump · ${trees[t.idx] ? `grows back in ${stumpGrowsIn(t.idx)}` : "won't grow back"}`;
  if (t.kind === 'oldStump') return "Tree stump · won't grow back";
  if (isApple(t.idx) && SOURCES.appleTree) {
    const n = applesOn(t.idx), kind = Object.keys(SOURCES.appleTree.harvest)[0];
    return n ? `Apple tree · ${countLabel(kind, n).toLowerCase()}` : `Apple tree · next ${ITEMS[kind].name.toLowerCase()} ready in ${appleReadyIn(t.idx)}`;
  }
  const g = andList(givesWords((CHOP.tree || {}).gives));
  return g ? `${t.name} · chop it for ${g}` : t.name;
}
function rockWords(r) {
  if (r.state === 'mined') return `Mined boulder · ready to mine in ${growsBackIn(r.since, MINE.regrowDays || 3)}`;
  const g = andList(givesWords((MINE[r.boulder ? 'boulder' : 'rock'] || {}).gives));
  return `${r.boulder ? 'Boulder' : 'Rock'}${g ? ` · mine it for ${g}` : ''}`;
}
function bushWords(src, b) {
  const kind = Object.keys(src.harvest)[0], n = b ? berriesOn(b) : 0, tool = src.tool && src.toolHarvest ? src.tool : null;
  const now = n ? countLabel(kind, n).toLowerCase() : `next ${ITEMS[kind].name.toLowerCase()} ready in ${readyIn(b)}`;
  return `${src.name} · ${now}${n && tool ? `, ${src.toolHarvest[kind]} at a time with ${withTool(tool)}` : ''}`;
}
function plantWords(def, c) {
  if (!plantReady(c)) return `${def.name} · ready to cut in ${growsIn(c)}`;
  const g = andList(givesWords(def.gives));
  return `${def.name} · cut it for ${g}${def.tool && ITEMS[def.tool] ? `, faster with ${withTool(def.tool)}` : ''}`;
}
function personWords(o) {
  const state = (game.PERSON_STATE_WORDS || {})[o.state] || '';
  return [o.title, o.look && o.look.age, o.soc, state].filter((x) => x != null && x !== '').join(' · ');
}
// "Ready in 40 min": the one way a tap menu says something can be done once it has grown back (0.2.16, Luke: it was
// "Next in", "Grows back in", "Grown in" and "Mine again in"). The action stays where it is, greyed out.
const readyNote = (when) => `Ready in ${when}`;
// the small menu for a thing: Pick up stick, Pick berries, Drink, Chop tree... with Inspect and Walk here along the bottom
function thingActions(t) {
  if (!t) return [];
  if (t.kind === 'person') {
    const o = t.person, isMuted = game.muted.has(o.who), p = o.mesh.position;
    return [{ label: isMuted ? 'Unmute' : 'Mute', note: isMuted ? '' : 'Hide what they say', run: () => {
        game.setMuted(o.who, !isMuted);
        if (!isMuted && o.bubble) { removeLabel(o.bubble); o.bubble = null; }
        showTag(isMuted ? `${o.title} unmuted` : `${o.title} muted`, headTop(), 2);
      } },
      ...[game.inviteAction(o)].filter(Boolean), // the leader of a society can invite them (society.js)
      { label: 'Report', run: () => game.openReport(o) },
      { label: 'Inspect', foot: true, run: () => showInspect(personWords(o), V(p.x, p.y + (o.name ? o.name.offset.y : 2), p.z), 30) }, // (over their name tag)
      { label: 'Walk here', foot: true, run: () => walkFirst(V(p.x, 0, p.z)) }];
  }
  if (t.kind === 'ground' || t.kind === 'thing' || t.kind === 'shore') { // (Dig farm field: carrying a hoe, placeables.js)
    return [...(t.kind === 'ground' && t.point ? digActions(t.point) : []), { label: 'Walk here', foot: true, run: () => walkToTarget(t) }];
  }
  if (t.kind === 'tree' || t.kind === 'stump' || t.kind === 'oldStump') {
    const what = t.kind, tr = trees[t.idx];
    const walkHere = { label: 'Walk here', foot: true, run: () => walkFirst(V(t.x + 1.2, 0, t.z)) };
    const look = inspectAt(() => treeWords(t), t.x, t.z, what === 'tree' ? 2.6 * ((tr && tr.s) || 1) : 0.9);
    const rule = CHOP[what === 'oldStump' ? 'stump' : what] || {}, tool = CHOP.tool && ITEMS[CHOP.tool];
    const has = !tool || hasTool(CHOP.tool); // (only a tool on the tool bar gets used, 0.1.17)
    const chopNote = has ? `${(CHOP.tree || {}).seconds || 15} s` : toolNeed(CHOP.tool);
    // too small to chop yet (the wild grew it back, 0.2.9), or a stump growing back: Chop tree, greyed, says when
    if (t.young) return [{ label: 'Chop tree', note: readyNote(stumpGrowsIn(t.idx)), disabled: true }, look, walkHere];
    const apples = [];
    if (what === 'tree' && isApple(t.idx) && SOURCES.appleTree) { // an apple tree (0.2.9): pick its apples, one at a time
      const n = applesOn(t.idx), queued = allQueued('apple', t.idx);
      apples.push({ label: SOURCES.appleTree.action || 'Pick apples', note: !n ? readyNote(appleReadyIn(t.idx)) : n - queued < 1 ? 'All on your task list' : `${n} left`, disabled: n - queued < 1,
        run: () => queueTask({ type: 'apple', idx: t.idx, x: t.x, z: t.z }) });
    }
    if (what === 'tree') return [...apples, { label: 'Chop tree', note: chopNote, disabled: !has, run: () => queueTask({ type: 'chop', what, idx: t.idx, x: t.x, z: t.z }) }, look, walkHere];
    // clearing a stump clears the land for good, so only in your own camp (0.2.9)
    const clear = clearAction('Clear stump', t.x, t.z, { tool: CHOP.tool, seconds: rule.seconds || 15 }, { type: 'chop', what, idx: t.idx, x: t.x, z: t.z });
    return [clear, ...(what === 'stump' && tr ? [{ label: 'Chop tree', note: readyNote(stumpGrowsIn(t.idx)), disabled: true }] : []), look, walkHere];
  }
  if (t.kind === 'shrub') { // a bush with no berries (0.2.9): cleared in your camp
    const rule = clearRule('bush');
    return [...(rule ? [clearAction(rule.action || 'Clear bush', t.x, t.z, rule, { type: 'clear', what: 'shrub', idx: t.idx, x: t.x, z: t.z })] : []),
      inspectAt(() => 'Bush · no berries grow on it', t.x, t.z, 1.1),
      { label: 'Walk here', foot: true, run: () => walkFirst(V(t.x + 1.1, 0, t.z)) }];
  }
  if (t.kind === 'rock') {
    const r = rocks[t.idx], rule = MINE[r.boulder ? 'boulder' : 'rock'] || {}, tool = MINE.tool && ITEMS[MINE.tool];
    const has = !tool || hasTool(MINE.tool);
    const look = inspectAt(() => rockWords(r), r.x, r.z, r.r + 0.6);
    const walk = { label: 'Walk here', foot: true, run: () => walkFirst(V(r.x + r.r + 0.6, 0, r.z)) };
    const clear = r.boulder && clearRule('boulder') ? [clearAction(clearRule('boulder').action || 'Clear boulder', r.x, r.z, clearRule('boulder'), { type: 'clear', what: 'boulder', idx: t.idx, x: r.x, z: r.z })] : []; // (in your camp, 0.2.9)
    const label = r.boulder ? 'Mine boulder' : 'Mine rock'; // (0.2.16: getting stones is always Mine; it was Break rock)
    if (r.state === 'mined') return [{ label, note: readyNote(growsBackIn(r.since, MINE.regrowDays || 3)), disabled: true }, ...clear, look, walk];
    return [{ label, note: has ? `${rule.seconds || 10} s` : toolNeed(MINE.tool), disabled: !has, run: () => queueTask({ type: 'mine', idx: t.idx, x: r.x, z: r.z }) }, ...clear, look, walk];
  }
  if (t.kind === 'self') {
    const rest = you.stats && you.stats.rest != null ? Math.round(you.stats.rest) : null;
    if (you.sit) return [{ label: 'Stand up', run: () => endSit(true) }];
    return [you.sleeping ? { label: 'Wake up', note: tooTiredToWake() ? `Rest ${Math.floor(you.stats.rest)} of ${REST.wakeAt}` : '', run: wakeUp } : { label: 'Sleep', note: rest != null ? `Rest ${rest}` : '', run: () => setSleeping(true) }];
  }
  if (t.kind === 'placed') return placedActions(t.th);
  if (t.kind === 'grave') return [{ label: 'Walk here', run: () => walkFirst(V(t.x + 0.8, 0, t.z)) }];
  if (t.kind === 'plant') {
    const def = PLANTS[t.plant], c = plants[t.plant].clumps[t.i], fast = def.tool && hasTool(def.tool);
    const ready = plantReady(c), noTool = def.toolNeeded && !fast; // (toolNeeded: it can't be done by hand, like mining an ore vein)
    const rule = clearRule(t.plant); // grass can be cleared in your camp (0.2.9)
    const wait = ready ? '' : readyNote(growsIn(c));
    return [{ label: def.action || 'Cut', disabled: !ready || noTool,
      note: wait || (noTool ? toolNeed(def.tool) : `${fast ? def.toolSeconds || def.seconds : def.seconds} s`), // (the knife tip is in Inspect)
      run: () => queueTask({ type: 'cut', plant: t.plant, i: t.i, x: t.x, z: t.z }) },
      ...(def.seeds ? [{ label: def.seeds.action || 'Gather seeds', note: wait || `${def.seeds.seconds || 3} s`, disabled: !ready, // (0.2.12: grass seeds, grown on a farm field)
        run: () => queueTask({ type: 'cut', plant: t.plant, i: t.i, x: t.x, z: t.z, do: 'seeds' }) }] : []),
      ...(rule ? [clearAction(rule.action || 'Clear', t.x, t.z, rule, { type: 'clear', what: 'plant', plant: t.plant, idx: t.i, x: t.x, z: t.z })] : []),
      inspectAt(() => plantWords(def, c), t.x, t.z, 1.1),
      { label: 'Walk here', foot: true, run: () => walkFirst(V(t.x + 0.7, 0, t.z)) }];
  }
  if (t.kind === 'item') {
    const it = t.item, I = ITEMS[it.kind];
    const chopIt = CHOP[it.kind] && CHOP.tool;
    return [{ label: `Pick up ${I.name.toLowerCase()}`, note: it.uses != null ? `${it.uses} ${it.uses === 1 ? 'use' : 'uses'} left` : '', run: () => queueTask({ type: 'pickup', id: it.id }) },
      ...(chopIt ? [{ label: 'Chop into sticks', note: hasTool(CHOP.tool) ? `${CHOP[it.kind].seconds || 8} s` : toolNeed(CHOP.tool), disabled: !hasTool(CHOP.tool),
        run: () => queueTask({ type: 'chop', what: it.kind, id: it.id, x: it.x, z: it.z }) }] : []),
      inspectAt(() => `${I.name} · ${it.uses != null ? `${it.uses} ${it.uses === 1 ? 'use' : 'uses'} left` : `weighs ${fmt(I.weight)}`}`, it.x, it.z, 0.5),
      { label: 'Walk here', foot: true, run: () => walkFirst(V(it.x, 0, it.z)) }];
  }
  if (t.kind === 'use') {
    const src = SOURCES[t.task.source], task = t.task;
    const walkHere = { label: 'Walk here', foot: true, run: () => {
      if (task.water) { walkFirst(shorePointToward(player.position)); return; }
      const dx = task.x - player.position.x, dz = task.z - player.position.z, d = Math.hypot(dx, dz) || 1;
      walkFirst(V(task.x - (dx / d) * task.stop, 0, task.z - (dz / d) * task.stop));
    } };
    if (harvests(src)) {
      const b = berryBushes[task.bush];
      const ready = !b || ripe(b), rule = b && clearRule('bush');
      const queued = b ? allTasks().filter((q) => q.type === 'use' && q.bush === task.bush).length : 0;
      const n = b ? berriesOn(b) : 0;
      return [{ label: src.action || `Pick ${ITEMS[Object.keys(src.harvest)[0]].plural.toLowerCase()}`,
        note: !b ? '' : !ready ? readyNote(readyIn(b)) : n - queued < 1 ? 'All on your task list' : `${n} left`,
        disabled: !ready || (!!b && n - queued < 1), run: () => queueTask(task) },
        ...(rule ? [clearAction(rule.action || 'Clear bush', b.position.x, b.position.z, rule, { type: 'clear', what: 'bush', idx: task.bush, x: b.position.x, z: b.position.z })] : []), // (in your camp, 0.2.9)
        ...(b ? [inspectAt(() => bushWords(src, b), b.position.x, b.position.z, 1.2)] : []),
        walkHere];
    }
    const F = src.fish, has = F && hasTool(F.tool);
    const ponder = () => `${src.name} · ${(src.action || 'use').toLowerCase()} here${F ? `, or fish with ${withTool(F.tool)}` : ''}`;
    const at = task.water ? shorePointToward(player.position) : V(task.x, 0, task.z);
    return [{ label: src.action || `Use ${src.name.toLowerCase()}`, note: `${src.seconds} s`, run: () => queueTask(task) },
      ...(F ? [{ label: F.action, note: has ? `${F.seconds} s` : toolNeed(F.tool), disabled: !has, run: () => queueTask({ type: 'fish' }) }] : []),
      inspectAt(ponder, at.x, at.z, 0.8),
      walkHere];
  }
  return [];
}
function openMenuAt(px, py, known) {
  if (ui.mode !== 'world' || !player || you.dead || paused || placing.on) return false;
  const t = known || pickTarget(px, py);
  if (t && t.kind === 'item' && queuedItem(t.item.id)) { closeMenu(); showTag('Already on your task list', headTop(), 2); return true; } // till it's done or taken off the list
  const acts = menuActions(t);
  hideHint(); // the tip has done its job once you've tapped something
  if (!acts.length) { closeMenu(); return false; }
  const menu = $('actMenu');
  $('actTitle').textContent = t.name;
  showActs(acts);
  menu.hidden = false;
  menuGlow = glowViewOf(t); // the thing the menu is for stays outlined while it's open
  const w = menu.offsetWidth, h = menu.offsetHeight;
  measureHud();
  menu.style.left = `${Math.round(Math.min(Math.max(8, px + 8), app.clientWidth - w - 8))}px`;
  const lo = hudZone.top + 6, hi = Math.min(app.clientHeight, hudZone.menuBottom) - h - 6;
  menu.style.top = `${Math.round(Math.max(lo, Math.min(hi, py + 8)))}px`;
  return true;
}
// a list of buttons in the small menu; an item with a "sub" list opens it in place, with Back.
// Ones marked foot (Inspect, Walk here) sit small along the bottom. Past MENU_MAX others, the rest go under More,
// so a menu never gets long as things are added; Admin always shows.
const MENU_MAX = 5;
export function showActs(acts, back) {
  const actBtn = (a) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'act-btn';
    b.setAttribute('role', 'menuitem');
    b.textContent = a.label;
    if (a.note) { const small = document.createElement('small'); small.textContent = a.note; b.appendChild(small); }
    b.disabled = !!a.disabled;
    if (a.sub) b.classList.add('act-more');
    if (a.back) b.classList.add('act-back');
    b.addEventListener('click', () => {
      if (a.sub) { showActs(a.sub, () => showActs(acts, back)); return; }
      if (a.back) { a.run(); return; }
      closeMenu(); a.run();
    });
    return b;
  };
  let foot = acts.filter((a) => a.foot), main = acts.filter((a) => !a.foot && !a.admin);
  if (!main.length) { main = foot; foot = []; } // only Walk here: then it's the menu
  if (main.length > MENU_MAX) main = [...main.slice(0, MENU_MAX - 1), { label: 'More', sub: main.slice(MENU_MAX - 1) }];
  const list = [...(back ? [{ label: '‹ Back', back: true, run: back }] : []), ...main, ...acts.filter((a) => a.admin)];
  const rows = list.map(actBtn);
  if (foot.length) {
    const row = document.createElement('div');
    row.className = 'act-foot';
    row.setAttribute('role', 'group');
    row.append(...foot.map(actBtn));
    rows.push(row);
  }
  $('actList').replaceChildren(...rows);
}
export function closeMenu() { $('actMenu').hidden = true; menuGlow = null; }
// pressing anywhere else closes the menu (and that press doesn't also walk)
document.addEventListener('pointerdown', (e) => {
  if ($('actMenu').hidden || $('actMenu').contains(e.target)) return;
  closeMenu();
  if (e.target !== canvas) return;
  const r = canvas.getBoundingClientRect();
  const second = firstTap && performance.now() - firstTap.t <= DOUBLE_MS && Math.hypot(e.clientX - r.left - firstTap.px, e.clientY - r.top - firstTap.py) <= DOUBLE_PX;
  if (!second) swallowTap = true; // that press only closed the menu
}, true);

/* ---------- pause menu (Escape on a computer): your person waits, the real-time clock keeps going ---------- */
let paused = false;
export function openPause() {
  if (ui.mode !== 'world' || !player || you.dead) return;
  closeMenu();
  closeBag();
  closeCraft();
  keysDown.clear();
  paused = true;
  $('pause').hidden = false;
  $('resumeBtn').focus();
}
export function closePause() { paused = false; $('pause').hidden = true; }
$('resumeBtn').addEventListener('click', closePause);
$('pause').addEventListener('click', (e) => { if (e.target === $('pause')) closePause(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && ui.mode === 'menu') { if (!$('leave').hidden) game.closeLeave(); if (!$('link').hidden) game.closeLink(); game.closeNews(); game.closeFeedback(); game.closeSettings(); game.closeRules(); if (!$('adminLogin').hidden) $('adminLoginCancel').click(); return; }
  if (e.key === 'Escape' && ui.mode === 'admin') { if (!$('actMenu').hidden) closeMenu(); return; } // (never the pause menu: there's no person to pause)
  if (e.key !== 'Escape' || ui.mode !== 'world') return;
  e.preventDefault();
  if (game.maint.on) return;
  if (placing.on) stopPlacing();
  else if (!$('news').hidden) game.closeNews();
  else if (!$('society').hidden) game.closeSociety();
  else if (!$('leave').hidden) game.closeLeave();
  else if (!$('link').hidden) game.closeLink();
  else if (!$('settings').hidden) game.closeSettings();
  else if (!$('rules').hidden) game.closeRules();
  else if (!$('back').hidden) $('back').hidden = true;
  else if (!$('adminPick').hidden) game.closePicker();
  else if (!$('adminPanel').hidden) game.adminEscape(); // the player page goes back to Players, else the panel closes
  else if (!$('report').hidden) game.closeReport();
  else if (!$('feedback').hidden) game.closeFeedback();
  else if (!$('chat').hidden) game.closeSay();
  else if (!$('actMenu').hidden) closeMenu();
  else if (!$('death').hidden) return;
  else if (craftOpen()) closeCraft();
  else if (bagOpen()) closeBag();
  else if (paused && !$('pause').hidden) closePause();
  else openPause();
});

/* ---------- camera keys on a computer: W A S D move the view, Q and E turn round your person, R and F tilt ---------- */
const CAM_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyR', 'KeyF']);
export const keysDown = new Set();
let camFree = false; // camFree: you've moved the view off your person. It stays there until you bring it back (backToYou)
export const typing = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
document.addEventListener('keydown', (e) => {
  if (!CAM_KEYS.has(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
  if ((ui.mode !== 'world' && ui.mode !== 'admin') || paused || typing(e.target)) return;
  e.preventDefault();
  keysDown.add(e.code);
  closeMenu();
});
document.addEventListener('keyup', (e) => keysDown.delete(e.code));
window.addEventListener('blur', () => keysDown.clear());
// Space brings the view back to your person (Luke, 6 Dec 2026), like the button that shows while it's off them. Not while
// typing, and it never presses a button that happens to have the focus (keyup too: that's when a button would go)
const spaceFor = (e) => e.code === 'Space' && !e.ctrlKey && !e.metaKey && !e.altKey && ui.mode === 'world' && !paused && !typing(e.target);
document.addEventListener('keydown', (e) => {
  if (!spaceFor(e)) return;
  e.preventDefault();
  if (!e.repeat) backToYou();
});
document.addEventListener('keyup', (e) => { if (spaceFor(e)) e.preventDefault(); });
$('viewBackBtn').addEventListener('click', () => backToYou());
export function backToYou() {
  if (!player || ui.mode !== 'world') return;
  closeMenu(); // (a tap menu stays with its thing, which is about to slide away)
  camFree = false; // followPlayer (camera.js) glides the view back over the next moment
  panVel.set(0, 0, 0);
}
export const panVel = V();
export const camVel = { turn: 0, tilt: 0 }; // turning and tilting speed, eased so keys start and stop smoothly
export const keyAxis = (plus, minus) => (keysDown.has(plus) ? 1 : 0) - (keysDown.has(minus) ? 1 : 0);
export function keyCamera(dt) {
  const t = controls.target;
  // Q and E: turn round your person, or round the middle of the view while it's off them (6 Dec 2026: it stays off them now)
  camVel.turn += (keyAxis('KeyE', 'KeyQ') * 1.5 - camVel.turn) * Math.min(1, dt * 5);
  if (Math.abs(camVel.turn) < 0.002 && !keysDown.has('KeyE') && !keysDown.has('KeyQ')) camVel.turn = 0;
  const turn = camVel.turn * dt;
  if (turn && player) {
    const c = Math.cos(turn), s = Math.sin(turn), px = camFree ? t.x : player.position.x, pz = camFree ? t.z : player.position.z;
    for (const v of [camera.position, t]) {
      const dx = v.x - px, dz = v.z - pz;
      v.x = px + dx * c + dz * s;
      v.z = pz - dx * s + dz * c;
    }
  }
  // R and F: R swings the camera up to look down from above, F brings it down toward the horizon
  camVel.tilt += (keyAxis('KeyF', 'KeyR') * 0.8 - camVel.tilt) * Math.min(1, dt * 5);
  if (Math.abs(camVel.tilt) < 0.002 && !keysDown.has('KeyF') && !keysDown.has('KeyR')) camVel.tilt = 0;
  const tilt = camVel.tilt * dt;
  if (tilt) {
    const off = camera.position.clone().sub(t);
    const sph = new THREE.Spherical().setFromVector3(off);
    sph.phi = Math.min(controls.maxPolarAngle, Math.max(controls.minPolarAngle, sph.phi + tilt));
    camera.position.copy(t).add(off.setFromSpherical(sph));
  }
  // W A S D: move the view smoothly, forward being the way the camera faces
  const f = keyAxis('KeyW', 'KeyS'), r = keyAxis('KeyD', 'KeyA');
  if (!f && !r && panVel.lengthSq() < 1e-4) { panVel.set(0, 0, 0); return; }
  const fwd = V(t.x - camera.position.x, 0, t.z - camera.position.z).normalize();
  const right = V(-fwd.z, 0, fwd.x);
  const speed = camera.position.distanceTo(t) * 0.6;
  panVel.lerp(fwd.multiplyScalar(f * speed).add(right.multiplyScalar(r * speed)), Math.min(1, dt * 4));
  if (f || r) camFree = true;
  const lim = WORLD_HALF + 4;
  const dx = Math.max(-lim, Math.min(lim, t.x + panVel.x * dt)) - t.x, dz = Math.max(-lim, Math.min(lim, t.z + panVel.z * dt)) - t.z;
  t.x += dx;
  t.z += dz;
  camera.position.x += dx;
  camera.position.z += dz;
}
// dragging something near the edge of the screen slides the view that way, so you can take it further than you can see
// (only once the drag has been away from the edge, so starting in the bag doesn't move it)
const edgeOf = (p, size, zone) => (p < zone ? Math.max(-1, p / zone - 1) : p > size - zone ? Math.min(1, (p - size + zone) / zone) : 0);
export function edgePan(dt) {
  if (!game.dragPoint || ui.mode !== 'world') return;
  if (game.dragPoint.inSheet) { game.dragPoint.armed = false; return; } // a tool dragged over the inventory, on or off the tool bar (0.1.17)
  const r = canvas.getBoundingClientRect(), zone = Math.min(r.width, r.height) * 0.12;
  const ex = edgeOf(game.dragPoint.x - r.left, r.width, zone), ey = edgeOf(game.dragPoint.y - r.top, r.height, zone);
  if (!ex && !ey) { game.dragPoint.armed = true; return; }
  if (!game.dragPoint.armed) return;
  const t = controls.target;
  const fwd = V(t.x - camera.position.x, 0, t.z - camera.position.z).normalize();
  const right = V(-fwd.z, 0, fwd.x);
  const step = camera.position.distanceTo(t) * 0.45 * dt;
  const lim = WORLD_HALF + 4;
  const mx = (right.x * ex - fwd.x * ey) * step, mz = (right.z * ex - fwd.z * ey) * step;
  const dx = Math.max(-lim, Math.min(lim, t.x + mx)) - t.x, dz = Math.max(-lim, Math.min(lim, t.z + mz)) - t.z;
  t.x += dx;
  t.z += dz;
  camera.position.x += dx;
  camera.position.z += dz;
  camFree = true;
}
export function updatePlayer(dt) {
  const P = player.userData.parts;
  const carrying = !!heldView;
  const holdX = -0.25; // how far forward the arm holds something
  const stoop = P.body.userData.stoop;
  if (game.action) {
    const t = game.elapsed - game.action.t0, dur = game.action.seconds, k = clamp01(t / dur);
    if (game.action.tick) game.action.tick(k); // building shows its progress
    setLegs(P, 0);
    if (game.action.pose === 'chop') {
      const sw = (Math.sin(t * 5.5) + 1) / 2, env = clamp01(Math.min(t, dur - t) / 0.3);
      P.body.rotation.x = stoop + (0.08 + 0.22 * sw) * env;
      setArm(P.armR, (-2.5 + sw * 2.0) * env);
      setArm(P.armL, carrying ? -0.15 * env : (-2.3 + sw * 1.9) * env); // a tool is swung with the right hand only
    } else if (game.action.pose === 'kneel' || game.action.pose === 'pick') {
      // ease in, keep going, ease out
      const env = clamp01(Math.min(t, dur - t) / 0.3), wave = Math.sin(t * 7);
      if (game.action.pose === 'kneel') {
        P.body.rotation.x = stoop + 1.05 * env;
        player.position.y = game.playerGround - 0.12 * env;
        setLegs(P, 0, (0.12 * env) / player.scale.y);
        setArm(P.armR, (-0.6 + wave * 0.3) * env + (carrying ? holdX * (1 - env) : 0));
        setArm(P.armL, carrying ? -0.3 * env : (-0.6 + wave * 0.3) * env); // with a tool only the right hand works
      } else {
        P.body.rotation.x = stoop + 0.15 * env;
        setArm(P.armR, (-1.25 + wave * 0.25) * env + (carrying ? holdX * (1 - env) : 0));
        setArm(P.armL, carrying ? -0.15 * env : (-1.0 - wave * 0.25) * env);
      }
    } else {
      // a quick bend from the hips to pick up or put down
      const s = Math.sin(k * Math.PI);
      P.body.rotation.x = stoop + 1.0 * s;
      player.position.y = game.playerGround - 0.14 * s;
      setLegs(P, 0, (0.14 * s) / player.scale.y);
      setArm(P.armR, -0.55 * s + (carrying ? holdX * (1 - s) : 0));
      setArm(P.armL, -0.35 * s);
    }
    if (k >= 0.5 && !game.action.done) { game.action.done = true; if (game.action.mid) game.action.mid(); }
    if (k >= 1) {
      const a = game.action;
      game.action = null;
      resetPose();
      if (a.end) a.end();
      nextTask();
    }
  } else if (you.sit) holdSit(P); // sitting by a fire until the time's up (placeables.js)
  else if (walk.target) {
    const dx = walk.target.x - player.position.x, dz = walk.target.z - player.position.z;
    const d = Math.hypot(dx, dz);
    const stop = (message) => {
      walk.target = null;
      setLegs(P, 0);
      player.position.y = game.playerGround;
      const ok = walk.onArrive, fail = walk.onFail;
      walk.onArrive = walk.onFail = null;
      if (message) { showTag(message, headTop(), 2); if (fail) fail(); }
      else if (ok) ok();
    };
    // the next point on the route (the last one is where you're going)
    while (walk.path && walk.path.length > 1 && Math.hypot(walk.path[0][0] - player.position.x, walk.path[0][1] - player.position.z) < 0.25) {
      walk.path.shift(); walk.best = Infinity; walk.bestAt = game.elapsed;
    }
    const aim = walk.path && walk.path.length > 1 ? walk.path[0] : [walk.target.x, walk.target.z];
    const ax = aim[0] - player.position.x, az = aim[1] - player.position.z, ad = Math.hypot(ax, az);
    if (ad < walk.best - 0.05) { walk.best = ad; walk.bestAt = game.elapsed; }
    if (d < 0.06) stop();
    else if (game.elapsed - walk.bestAt > 1.5) {
      // not getting any closer: look for a new way round once, then give up
      if (!walk.replanned) {
        walk.replanned = true;
        walk.path = findPath(player.position.x, player.position.z, walk.target.x, walk.target.z);
        walk.best = Infinity; walk.bestAt = game.elapsed;
        if (!walk.path) stop("Can't get there");
      } else stop("Can't get there");
    }
    else {
      // head for the next point, stepping round anything small in the way
      const step = Math.min(ad, (SETTINGS.walkSpeed / slowness()) * dt); // out of breath: slower
      const base = Math.atan2(ax, az);
      const tries = walk.side < 0 ? [0, -0.5, -1, -1.5, -2, 0.5, 1, 1.5, 2] : [0, 0.5, 1, 1.5, 2, -0.5, -1, -1.5, -2];
      let nx = 0, nz = 0, heading = base, ok = false;
      for (const off of tries) {
        nx = inWorld(player.position.x + Math.sin(base + off) * step);
        nz = inWorld(player.position.z + Math.cos(base + off) * step);
        const hitNow = solidAt(player.position.x, player.position.z), hitNext = solidAt(nx, nz);
        const blocked = hitNext && (!hitNow || hitNext.depth > hitNow.depth - 1e-4); // you can always step out of something
        const wet = pondShape(nx, nz) < 0.86 && pondShape(nx, nz) <= pondShape(player.position.x, player.position.z); // you can always wade out of the pond
        if (!wet && !blocked) { ok = true; heading = base + off; if (off && !walk.side) walk.side = Math.sign(off); break; }
      }
      if (!ok) stop("Can't get there");
      else {
        spendEnergy('walkPerMetre', Math.hypot(nx - player.position.x, nz - player.position.z));
        game.playerGround = groundY(nx, nz);
        player.position.set(nx, game.playerGround, nz);
        player.rotation.y = lerpAngle(player.rotation.y, heading, Math.min(1, dt * 10));
        walk.phase += dt * 9;
        const sw = Math.sin(walk.phase);
        setLegs(P, sw);
        setArm(P.armL, -sw * 0.45);
        setArm(P.armR, carrying ? holdX + sw * 0.1 : sw * 0.45);
        player.position.y += Math.abs(sw) * 0.05;
      }
    }
  } else {
    P.torso.scale.y = 1 + Math.sin(game.elapsed * 2.2) * 0.012;
    setArm(P.armL, 0);
    setArm(P.armR, carrying ? holdX : 0);
  }
  if (!you.sit) feetOnGround(player, P);
  ring.position.set(player.position.x, game.playerGround + 0.04, player.position.z);
  const age = game.elapsed - (tapMark.userData.born ?? -9);
  tapMark.material.opacity = age < 0.8 ? 0.85 * (1 - age / 0.8) : 0;
  tapMark.scale.setScalar(1 + age * 1.2);
}

/* ---------- a faint glow round what you're about to click ---------- */
// Loose items (sticks, stones, tools...) get a soft light outline when the mouse is over them, and a loose item
// the tap menu is open for stays outlined. Only loose items (Luke, 23 Nov 2026): not campfires, trees, rocks or bushes. The outline is a slightly bigger copy of the
// thing's shapes, drawn from the inside only, so just a thin rim shows round the edge.
const GLOW_MAT = new THREE.MeshBasicMaterial({ color: 0xfff1cf, transparent: true, opacity: 0.5, side: THREE.BackSide, depthWrite: false, fog: false });
const GLOW_PAD = 0.045; // metres the rim sticks out
export let hoverAt = null, hoverWait = 0, hoverGlow = null, menuGlow = null, glowOn = null, glowShell = null;
const glowKinds = new Map(); // item kind -> its outline model, built once
function glowMatrix(geo) { // grow a shape a little round its own middle
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  const { center: c, radius: r } = geo.boundingSphere, k = 1 + Math.min(0.6, GLOW_PAD / Math.max(r, 0.01));
  return new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new THREE.Matrix4().makeScale(k, k, k))
    .multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
}
const glowable = (o) => o.isMesh && !o.isInstancedMesh && o.material !== HIT_MAT && !(o.material && o.material.transparent);
function itemGlow(kind) {
  let m = glowKinds.get(kind);
  if (!m) {
    m = buildItem(kind).model;
    disposeMaterials(m);
    m.position.set(0, 0, 0); m.rotation.set(0, 0, 0);
    const meshes = [];
    m.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) {
      if (!glowable(o)) { o.visible = false; continue; }
      o.material = GLOW_MAT; o.castShadow = o.receiveShadow = false;
      o.updateMatrix(); o.matrix.multiply(glowMatrix(o.geometry)); o.matrixAutoUpdate = false;
    }
    glowKinds.set(kind, m);
  }
  return m;
}
function glowViewOf(t) {
  if (!t) return null;
  if (t.kind === 'item') { const v = itemViews.get(t.item.id); return v ? { view: v, kind: t.item.kind } : null; }
  return null;
}
function clearGlow() {
  if (!glowShell) return;
  glowShell.parent && glowShell.parent.remove(glowShell);
  glowOn = glowShell = null;
}
function showGlow(g) {
  if (g && glowOn === g.view && glowShell && glowShell.userData.view === g.view) return;
  clearGlow();
  if (!g) return;
  glowOn = g.view;
  glowShell = itemGlow(g.kind); // its outline model sits on it
  glowShell.userData.view = g.view;
  g.view.add(glowShell);
}
// called every frame: works out what's under the mouse now and then (the camera may have moved under it)
export function updateGlow(dt) {
  const live = ui.mode === 'world' && player && !you.dead && !paused && !placing.on;
  if (!live) { hoverGlow = menuGlow = null; clearGlow(); return; }
  if (!hoverAt || lastPointer !== 'mouse') hoverGlow = null;
  else if ((hoverWait -= dt) <= 0) {
    hoverWait = 0.12;
    const t = pickTarget(...toCanvas(hoverAt));
    hoverGlow = t && t.kind === 'item' && queuedItem(t.item.id) ? null : glowViewOf(t);
  }
  const g = (!$('actMenu').hidden && menuGlow) || hoverGlow;
  if (g && !g.view.parent) { if (g === menuGlow) menuGlow = null; else hoverGlow = null; clearGlow(); return; } // it was picked up
  showGlow(g);
}
