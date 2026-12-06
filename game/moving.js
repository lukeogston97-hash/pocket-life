/* ---------- moving about ---------- */
import * as THREE from 'three';
import { game, share } from './links.js';
import { clamp01, DATA, rand, scene, SETTINGS, V } from './core.js';
import { groundY, heightAt, POND, pondShape, WALK_LIMIT, WATER_Y } from './land.js';
import { berryBushes, oldStumps, rocks, roomAt, spotKey, spots, trees, WALK_THROUGH, wildBushes } from './nature.js';
import { growsIn, plantReady, PLANTS, plants, setPlant } from './plants.js';
import { appleReadyIn, applesOn, berriesOn, CHOP, drawBerries, isApple, MINE, pickApple, pickBerry, readyIn, ripe } from './world-build.js';
import { $, buildItem, countLabel, harvests, ITEMS, SOURCES, STAT, STATS, withA } from './items.js';
import { disposeMaterials, setArm } from './people.js';
import { getItem, itemViews, removeWorldItem, seeThrough } from './world-items.js';
import {
  addLabel, addToCarry, barRoom, carried, carryNo, drawCarry, drawHeld, FULL, hasTool, headTop, player, removeLabel,
  showGain, showTag, takeFromCarry, tapMark, TOO_HEAVY, toolWhy, ui, weightOf, you,
} from './you.js';
import { clampStat, drawNeeds, nightNow, slowness, spendEnergy } from './needs.js';
import { hideHint } from './tips.js';
import { closeBag, closeCraft } from './inventory.js';
// shared for files further down game/main.js, and the variables other files change (game/links.js)
share({
  get action() { return action; }, set action(v) { action = v; }, get allTasks() { return allTasks; }, clearCellsNear,
  dropItems, eatOne, queueTask, get REST() { return REST; }, setSleeping, get spareInBag() { return spareInBag; },
  startAction, stopQueue, get tasksSent() { return tasksSent; }, set tasksSent(v) { tasksSent = v; },
  get walk() { return walk; },
});

export const walk = { target: null, path: null, replanned: false, onArrive: null, onFail: null, phase: 0, side: 0, best: Infinity, bestAt: 0 };
let action = null; // what your person is doing right now: bending to pick up or put down, drinking, eating
// legs: s swings them for walking. drop (in the person's own size) is how far the hips come down for a bend or a
// kneel: the legs step apart to make up for it, so the feet stay on the ground (before 0.1.17 they sank into it).
// The feet stay flat whatever the legs do.
const LEG_LEN = 0.8; // hip to ankle
export function setLegs(P, s, drop = 0) {
  const lunge = drop > 0 ? Math.acos(Math.max(0.3, 1 - drop / LEG_LEN)) : 0;
  P.legL.rotation.x = s * 0.55 - lunge; P.legR.rotation.x = -s * 0.55 + lunge;
  P.legL.scale.y = P.legR.scale.y = 1;
  P.footL.rotation.x = -P.legL.rotation.x; P.footR.rotation.x = -P.legR.rotation.x;
}
// on a slope the uphill foot would go into the ground: that leg bends up a little (shorter) so the foot sits on top
const _foot = new THREE.Vector3();
export function feetOnGround(m, P) {
  P.legL.scale.y = P.legR.scale.y = 1;
  m.updateMatrixWorld(true);
  const sc = m.scale.y;
  for (const [hip, foot] of [[P.legL, P.footL], [P.legR, P.footR]]) {
    foot.getWorldPosition(_foot);
    const into = groundY(_foot.x, _foot.z) - (_foot.y - 0.07 * sc);
    if (into > 0.003) hip.scale.y = Math.max(0.7, 1 - into / (LEG_LEN * Math.cos(hip.rotation.x) * sc));
  }
}
export function shorePointToward(from) {
  const a = Math.atan2((from.z - POND.z) * 1.22, from.x - POND.x);
  for (let k = 0.6; k < 2; k += 0.02) {
    const baseR = POND.r * (1 + 0.13 * Math.sin(a * 3 + 1.1) + 0.06 * Math.sin(a * 5 - 0.7));
    const x = POND.x + Math.cos(a) * baseR * k, z = POND.z + (Math.sin(a) * baseR * k) / 1.22;
    if (heightAt(x, z) > WATER_Y + 0.12 && pondShape(x, z) >= 0.9) return V(x, 0, z); // dry ground that walking allows (it won't step into pondShape < 0.86), so the walk to the edge never gets stuck
  }
  return V(from.x, 0, from.z);
}
export const inWorld = (v) => Math.max(-WALK_LIMIT, Math.min(WALK_LIMIT, v)); // the forest past the edge is too thick to walk into
// Solid things your person walks round: rocks, logs, stumps and tree trunks. Bushes and farm fields are walked through
// (0.1.18, Luke); all: count them too, for where things go (a seat by the fire, the server's spots).
// Returns the thing you'd be standing in at x, z (or null), and how far into it.
const BODY_R = 0.22;
export function solidAt(x, z, pad = 0, all = false) { // pad: keep that much further away
  let best = null;
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const a = spots.get(spotKey(x + i * 4, z + j * 4));
      if (!a) continue;
      for (let k = 0; k < a.length; k += 4) {
        if (a[k + 3] === WALK_THROUGH && !all) continue;
        const r = (a[k + 3] === 1 ? 0.3 : a[k + 2] * 0.8) + BODY_R + pad; // a tree's trunk, not its crown
        const d = Math.hypot(a[k] - x, a[k + 1] - z);
        if (d < r && (!best || r - d > best.depth)) best = { x: a[k], z: a[k + 1], r, depth: r - d };
      }
    }
  }
  return best;
}
// somewhere you can stand: out of the pond (onto the nearest shore) and out of anything solid
export function onDryLand(x, z) {
  if (pondShape(x, z) < 0.9) { const s = shorePointToward(V(x, 0, z)); x = s.x; z = s.z; }
  if (solidAt(x, z)) [x, z] = outsideSolid(x, z);
  return [x, z];
}
// a spot you tapped inside something solid moves to just outside it
export function outsideSolid(x, z) {
  for (let n = 0; n < 3; n++) {
    const s = solidAt(x, z);
    if (!s) break;
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz) || 1;
    x = s.x + (dx / d) * (s.r + 0.05);
    z = s.z + (dz / d) * (s.r + 0.05);
  }
  return [x, z];
}
/* ---------- finding a way round things ----------
   The walkable ground is a grid of half-metre cells (free unless a rock, log, stump, trunk or the pond is there).
   A walk finds a route through it (A*), then cuts corners wherever there's a clear straight line,
   so your person (and people strolling while away) go round obstacles instead of getting stuck on them. */
const PATH_CELL = 0.5, GRID_N = Math.ceil((WALK_LIMIT * 2) / PATH_CELL) + 1;
const cellFree = new Uint8Array(GRID_N * GRID_N); // 0 not checked yet, 1 free, 2 blocked
const toCell = (v) => Math.max(0, Math.min(GRID_N - 1, Math.round((v + WALK_LIMIT) / PATH_CELL)));
const cellPos = (i) => i * PATH_CELL - WALK_LIMIT;
function freeCell(ix, iz) {
  if (ix < 0 || iz < 0 || ix >= GRID_N || iz >= GRID_N) return false;
  const k = iz * GRID_N + ix;
  if (!cellFree[k]) { const x = cellPos(ix), z = cellPos(iz); cellFree[k] = pondShape(x, z) >= 0.9 && !solidAt(x, z) ? 1 : 2; }
  return cellFree[k] === 1;
}
export const freeAt = (x, z) => freeCell(toCell(x), toCell(z));
// check these cells again (something that blocked the way has gone)
export function clearCellsNear(x, z, r) {
  const n = Math.ceil(r / PATH_CELL) + 1, cx = toCell(x), cz = toCell(z);
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const ix = cx + i, iz = cz + j;
    if (ix >= 0 && iz >= 0 && ix < GRID_N && iz < GRID_N) cellFree[iz * GRID_N + ix] = 0;
  }
}
// is the straight line from a to b clear? (checked every quarter metre). The grid's half-metre cells can let a line
// clip the edge of a rock or bush, so a line the grid allows is checked again at the exact spots, with a little room
// to spare. Not near its two ends, where someone may already stand close to something (picking a bush, say).
function clearLine(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.25);
  for (let i = 1; i <= n; i++) { const t = i / n; if (!freeAt(ax + (bx - ax) * t, az + (bz - az) * t)) return false; }
  for (let i = 1; i < n; i++) {
    const t = i / n, s = t * d;
    if (s < 0.5 || d - s < 0.5) continue;
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    if (pondShape(x, z) < 0.9 || solidAt(x, z, 0.05)) return false;
  }
  return true;
}
// the nearest free cell to a spot (for a goal that's inside a bush, say), within about 3 metres
function nearestFree(x, z) {
  const cx = toCell(x), cz = toCell(z);
  if (freeCell(cx, cz)) return [cx, cz];
  for (let r = 1; r <= 6; r++) {
    let best = null, bd = Infinity;
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r || !freeCell(cx + i, cz + j)) continue;
      const dd = Math.hypot(cellPos(cx + i) - x, cellPos(cz + j) - z);
      if (dd < bd) { bd = dd; best = [cx + i, cz + j]; }
    }
    if (best) return best;
  }
  return null;
}
// A route from (ax, az) to (bx, bz) as a list of points to walk through, or null if there's no way
export function findPath(ax, az, bx, bz) {
  if (clearLine(ax, az, bx, bz)) return [[bx, bz]];
  const s = nearestFree(ax, az), g = nearestFree(bx, bz);
  if (!s || !g) return null;
  const sk = s[1] * GRID_N + s[0], gk = g[1] * GRID_N + g[0];
  const from = new Map([[sk, -1]]), cost = new Map([[sk, 0]]);
  const heap = [[0, sk]];
  const push = (f, k) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const h = (ix, iz) => { const dx = Math.abs(ix - g[0]), dz = Math.abs(iz - g[1]); return (dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz)); };
  let found = false;
  for (let n = 0; heap.length && n < 30000; n++) {
    const [, k] = pop();
    if (k === gk) { found = true; break; }
    const ix = k % GRID_N, iz = (k - ix) / GRID_N, c = cost.get(k);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      const nx = ix + di, nz = iz + dj;
      if (!freeCell(nx, nz)) continue;
      if (di && dj && (!freeCell(ix + di, iz) || !freeCell(ix, iz + dj))) continue; // no squeezing past corners
      const nk = nz * GRID_N + nx, nc = c + (di && dj ? Math.SQRT2 : 1);
      if (cost.has(nk) && cost.get(nk) <= nc) continue;
      cost.set(nk, nc); from.set(nk, k);
      push(nc + h(nx, nz), nk);
    }
  }
  if (!found) return null;
  const cells = [];
  for (let k = gk; k !== -1; k = from.get(k)) cells.push([cellPos(k % GRID_N), cellPos(Math.floor(k / GRID_N))]);
  cells.reverse();
  cells[cells.length - 1] = freeAt(bx, bz) ? [bx, bz] : cells[cells.length - 1];
  // cut corners: from each point, jump to the furthest point you can walk to in a straight line
  const out = [];
  let cx = ax, cz = az, i = 0;
  while (i < cells.length) {
    let j = cells.length - 1;
    while (j > i && !clearLine(cx, cz, cells[j][0], cells[j][1])) j--;
    out.push(cells[j]);
    [cx, cz] = cells[j];
    i = j + 1;
  }
  return out;
}
export function walkTo(p, onArrive, onFail) {
  const [ox, oz] = outsideSolid(inWorld(p.x), inWorld(p.z));
  const dest = V(inWorld(ox), 0, inWorld(oz));
  walk.target = dest;
  walk.path = findPath(player.position.x, player.position.z, dest.x, dest.z) || [[dest.x, dest.z]];
  walk.replanned = false;
  walk.onArrive = onArrive || null;
  walk.onFail = onFail || null;
  walk.side = 0;
  walk.best = Infinity;
  walk.bestAt = game.elapsed;
  tapMark.position.set(dest.x, groundY(dest.x, dest.z) + 0.05, dest.z);
  tapMark.userData.born = game.elapsed;
}
export const face = (x, z) => { player.rotation.y = Math.atan2(x - player.position.x, z - player.position.z); };
export function resetPose() {
  if (!player) return;
  if (you.using) { you.using = null; drawHeld(); } // done with the tool: put it away
  const P = player.userData.parts;
  player.rotation.x = 0;
  player.position.y = game.playerGround;
  P.body.rotation.x = P.body.userData.stoop;
  setLegs(P, 0);
}
export function startAction(a) {
  walk.target = null;
  action = { t0: game.elapsed, done: false, seconds: 0.5, pose: 'bend', ...a };
  action.seconds *= slowness(); // out of breath: it takes longer
  const tool = a.tool && hasTool(a.tool) ? a.tool : null; // the tool comes out only while it's being used (only tools on the tool bar get used)
  if (tool !== (you.using || null)) { you.using = tool; drawHeld(); }
  if (game.online()) game.net.sock.send(JSON.stringify({ t: 'act', pose: action.pose, seconds: action.seconds }));
}
// other people's actions, shown the same way as yours: a bend to pick something up, picking berries, kneeling to drink
export function animateAct(m, P, ground, act, dt) {
  const t = game.elapsed - act.t0, dur = act.seconds, k = clamp01(t / dur), stoop = P.body.userData.stoop;
  setLegs(P, 0);
  if (act.pose === 'chop') {
    const sw = (Math.sin(t * 5.5) + 1) / 2, env = clamp01(Math.min(t, dur - t) / 0.3);
    P.body.rotation.x = stoop + (0.08 + 0.22 * sw) * env;
    setArm(P.armR, (-2.5 + sw * 2.0) * env);
    setArm(P.armL, -0.15 * env); // chopping and mining swing the tool in the right hand only
  } else if (act.pose === 'kneel' || act.pose === 'pick') {
    const env = clamp01(Math.min(t, dur - t) / 0.3), wave = Math.sin(t * 7);
    if (act.pose === 'kneel') {
      P.body.rotation.x = stoop + 1.05 * env;
      m.position.y = ground - 0.12 * env;
      setLegs(P, 0, (0.12 * env) / m.scale.y);
      setArm(P.armR, (-0.6 + wave * 0.3) * env);
      setArm(P.armL, (-0.6 + wave * 0.3) * env);
    } else {
      P.body.rotation.x = stoop + 0.15 * env;
      setArm(P.armR, (-1.25 + wave * 0.25) * env);
      setArm(P.armL, (-1.0 - wave * 0.25) * env);
    }
  } else {
    const s = Math.sin(k * Math.PI);
    P.body.rotation.x = stoop + 1.0 * s;
    m.position.y = ground - 0.14 * s;
    setLegs(P, 0, (0.14 * s) / m.scale.y);
    setArm(P.armR, -0.55 * s);
    setArm(P.armL, -0.35 * s);
  }
  if (k >= 1) { P.body.rotation.x = stoop; setArm(P.armR, 0); setArm(P.armL, 0); setLegs(P, 0); m.position.y = ground; return false; }
  return true;
}

/* ---------- your queue: tap several things and your person does them in turn ---------- */
export const tasks = { current: null, list: [] }; // { type: 'pickup', id } | { type: 'use', source, ... } | { type: 'drop', kind, n }
const MAX_QUEUE = 30;
// More kinds of task, added by other parts (placeables.js: place, build, tend a fire, sit). Each is
// { start(t), name(t, now), spot(t), stop(t) }: start does it (and calls nextTask when done), name is how it shows
// in the queue, spot is where its number goes, and stop (optional) is called when it's stopped part way.
export const TASK_KINDS = {};
export const allTasks = () => (tasks.current ? [tasks.current, ...tasks.list] : [...tasks.list]);
const listed = (t) => t.type !== 'drop' || Number.isFinite(t.x); // a drop with a spot (from a drag) is a task like any other; Drop 1 happens by your feet
const shownTasks = () => allTasks().filter(listed);
const took = new Set(); // loose items you've picked up, so the second half of moving one knows the pick-up happened
export const queuedItem = (id) => allTasks().some((q) => q.type === 'pickup' && q.id === id); // already in your queue: can't be tapped or dragged again
// how many of a kind in your bag aren't already queued to be dropped somewhere
const spareInBag = (kind) => (you.carry[kind] || 0) - allTasks().reduce((n, q) => n + (q.type === 'drop' && q.kind === kind && !q.landed ? q.n : 0), 0);
// the weight you'll be carrying once everything queued is picked up or harvested
// (a tool going on the tool bar weighs nothing: the first ones queued while there's room, 0.1.17)
const plannedWeight = () => { let room = barRoom(); return carried() + allTasks().reduce((sum, t) => {
  if (t.type === 'pickup') { const it = getItem(t.id); if (!it) return sum; if (ITEMS[it.kind].uses && room > 0) { room -= 1; return sum; } return sum + ITEMS[it.kind].weight; }
  if (t.type === 'use' && SOURCES[t.source]) return sum + weightOf(SOURCES[t.source].harvest);
  return sum;
}, 0); };
// tools queued to be picked up that will go on the tool bar (there's room for them)
const barRoomPlanned = () => Math.max(0, barRoom() - allTasks().filter((q) => q.type === 'pickup' && getItem(q.id) && ITEMS[getItem(q.id).kind].uses).length);
const useHelps = (src) => Object.entries(src.gives).some(([k, v]) => (v > 0 ? you.stats[k] < 99.5 : you.stats[k] > 0.5));
const fullLabel = (src) => { const s = STAT[Object.keys(src.gives)[0]]; return s ? s.fullLabel || `${s.name} is full` : 'Not needed'; };
// why you can't use something right now (or null if you can)
function cantUse(t, planning) {
  const src = SOURCES[t.source];
  if (!src) return 'Nothing to do here';
  if (harvests(src)) {
    const b = berryBushes[t.bush];
    // berries you've already queued to pick count as gone
    const queued = planning && b ? allTasks().filter((q) => q.type === 'use' && q.bush === t.bush).length : 0;
    if (b && berriesOn(b) - queued < 1) return queued ? 'All on your task list' : `Ready in ${readyIn(b)}`; // (the tap menu's words, 0.2.16)
    const no = carryNo(src.harvest, planning ? plannedWeight() - carried() : 0); // too heavy, or no square for it (0.2.1)
    if (no) return no;
    return null;
  }
  return useHelps(src) ? null : fullLabel(src);
}
export function queueTask(t) {
  if (!wakeUp()) return;
  if (t.type === 'pickup') {
    if (allTasks().some((q) => q.type === 'pickup' && q.id === t.id)) return;
    const item = getItem(t.id);
    if (!item) { showTag('Someone got there first', headTop(), 2); return; } // (it went while the menu was open: someone else picked it up)
    const w = ITEMS[item.kind].uses && barRoomPlanned() > 0 ? 0 : ITEMS[item.kind].weight; // (a tool going on the tool bar weighs nothing)
    if (w > SETTINGS.carryCapacity || plannedWeight() + w > SETTINGS.carryCapacity) { showTag(TOO_HEAVY, headTop(), 2); return; }
    if (carryNo({ [item.kind]: 1 }) === FULL) { showTag(FULL, headTop(), 2); return; } // no square for it (0.2.1)
  }
  if (t.type === 'use') {
    const why = cantUse(t, true);
    if (why) { showTag(why, headTop(), 2); return; }
  }
  if (allTasks().length >= MAX_QUEUE) { showTag('Your task list is full', headTop(), 2); return; }
  hideHint();
  if (t.type === 'sit' && you.sit) return; // already sitting
  tasks.list.push(t);
  if (!tasks.current) nextTask();
  else if (you.sit && tasks.current.type === 'sit') game.endSit(true); // a new task while sitting by the fire: stand up and do it
  else drawQueue();
}
export function stopQueue() {
  const cur = tasks.current;
  if (cur && TASK_KINDS[cur.type] && TASK_KINDS[cur.type].stop) TASK_KINDS[cur.type].stop(cur);
  tasks.list = [];
  tasks.current = null;
  walk.target = null;
  walk.onArrive = walk.onFail = null;
  if (action) {
    if (action.cancel) action.cancel();
    action = null;
    resetPose();
    if (game.tagLabel && game.tagLabel.busy) { removeLabel(game.tagLabel); game.tagLabel = null; }
  }
  drawQueue();
}
// walk up to a spot, then do something there (if you can't get there, move on to the next thing)
export function approach(x, z, stopAt, reach, then) {
  const dx = x - player.position.x, dz = z - player.position.z, d = Math.hypot(dx, dz);
  if (d <= reach) { then(); return; }
  walkTo(standSpot(x, z, stopAt), () => {
    // never start the work out of reach (the server would only say Too far away at the end)
    if (Math.hypot(x - player.position.x, z - player.position.z) > reach + 1.2) { showTag("Can't get close enough", headTop(), 2); nextTask(); return; }
    then();
  }, nextTask);
}
// Where to stand for something at (x, z), stopAt from its middle: on the side facing your person, unless something else
// is there (a rock beside a boulder, a crate, the campfire), then the nearest clear spot round it. A spot inside
// something used to get pushed out of it, further off, and the work could start out of reach (Luke, 6 Dec 2026:
// breaking up a boulder in a camp sometimes said Too far away).
function standSpot(x, z, stopAt) {
  const a0 = Math.atan2(player.position.z - z, player.position.x - x), own = solidAt(x, z); // (own: the thing itself)
  const clear = (sx, sz) => { const s = solidAt(sx, sz); return pondShape(sx, sz) >= 0.9 && (!s || (!!own && s.x === own.x && s.z === own.z)); };
  for (let k = 0; k <= 8; k++) {
    for (const side of k ? [1, -1] : [1]) {
      const a = a0 + side * k * (Math.PI / 8), sx = x + Math.cos(a) * stopAt, sz = z + Math.sin(a) * stopAt;
      if (clear(sx, sz)) return V(sx, 0, sz);
    }
  }
  return V(x + Math.cos(a0) * stopAt, 0, z + Math.sin(a0) * stopAt); // (no clear spot all round: as before)
}
export function nextTask() {
  tasks.current = tasks.list.shift() || null;
  drawQueue();
  const t = tasks.current;
  if (!t || !player || you.dead) return;
  if (t.from != null && !took.delete(t.from)) { nextTask(); return; } // moving a loose item that someone else took first: skip the rest
  if (t.type === 'pickup') {
    const item = getItem(t.id);
    if (!item) { nextTask(); return; }
    const no = carryNo({ [item.kind]: 1 });
    if (no) { showTag(no, headTop(), 2); stopQueue(); return; }
    approach(item.x, item.z, 0.5, 0.75, () => doPickup(item));
  } else if (t.type === 'use') {
    if (t.water) {
      const shore = shorePointToward(player.position);
      if (Math.hypot(shore.x - player.position.x, shore.z - player.position.z) < 0.35) doUse(t);
      else walkTo(shore, () => doUse(t), nextTask);
    } else approach(t.x, t.z, t.stop, t.stop + 0.3, () => doUse(t));
  } else if (t.type === 'chop') {
    if (!['tree', 'stump', 'oldStump'].includes(t.what) && !getItem(t.id)) { nextTask(); return; }
    const stop = t.what === 'tree' ? 0.95 : t.what === 'log' ? 0.6 : 0.85;
    approach(t.x, t.z, stop, stop + 0.35, () => doChop(t));
  } else if (t.type === 'cut') {
    approach(t.x, t.z, 0.55, 0.9, () => doCut(t));
  } else if (t.type === 'drop') doDrop(t);
  else if (t.type === 'walk') walkTo(V(t.x, 0, t.z), nextTask, nextTask);
  else if (TASK_KINDS[t.type]) TASK_KINDS[t.type].start(t);
  else nextTask();
}
/* ---------- autopilot: here but idle ----------
   After away.idleMinutes with no taps and nothing queued, your person carries on by themselves, the same way they
   do while you're away: eat what they carry, pick berries, drink at the pond, and stroll about near where you left off.
   Touch anything and you're back in charge. */
export const AWAY = { idleMinutes: 3, wanderMin: 25, wanderMax: 50, eatBelow: 60, drinkBelow: 55, ...(DATA.away || {}) };
export const auto = { on: false, home: null, nextAt: 0, drinking: false };
let lastInput = performance.now();
function tookInput() {
  lastInput = performance.now();
  if (!auto.on) return;
  auto.on = false;
  stopQueue(); // (the task list goes back from Autopilot to Now)
}
for (const ev of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(ev, tookInput, true);
function busy() { return !!(tasks.current || tasks.list.length || action || walk.target); }
function autopilot() {
  const now = performance.now();
  if (ui.mode !== 'world' || !player || you.dead || game.maint.on || !game.online() || !you.stats) return; // (the Menu being open doesn't stop it)
  if (!auto.on) {
    if (busy() || now - lastInput < AWAY.idleMinutes * 60000) return;
    auto.on = true;
    auto.home = AWAY.near === 'pond' ? [POND.x, POND.z] : [player.position.x, player.position.z];
    auto.nextAt = now;
    drawQueue(); // the task list says Autopilot, then what your person is doing (it was a chip at the top, till 0.2.7)
  }
  if (busy() || now < auto.nextAt) return;
  const st = you.stats;
  // night: off to bed until morning. Tired: lie down until rested
  const night = nightNow();
  if (you.sleeping) { if (!night && st.rest != null && st.rest >= 99) setSleeping(false); return; }
  if (night || (st.rest != null && st.rest < (AWAY.sleepBelow || 35))) {
    const bed = game.myFreeBed(); // your camp's shelter, if there's room in one (0.2.5)
    if (bed) { queueTask({ type: 'bed', id: bed.id }); return; }
    setSleeping(true); return;
  }
  // eat what you carry when hungry
  for (let n = 0; n < 6 && st.hunger < AWAY.eatBelow; n++) {
    const food = Object.keys(you.carry).find((k) => ITEMS[k] && ITEMS[k].eat);
    if (!food) break;
    eatOne(food);
  }
  const water = Object.values(SOURCES).find((src) => !harvests(src) && src.gives.thirst);
  if (water && (st.thirst < AWAY.drinkBelow || (auto.drinking && st.thirst < 90))) {
    auto.drinking = true;
    queueTask({ type: 'use', source: water.id, water: true });
    return;
  }
  auto.drinking = false;
  const hasFood = Object.keys(you.carry).some((k) => ITEMS[k] && ITEMS[k].eat);
  if (!hasFood && st.hunger < AWAY.eatBelow + 20) { // getting peckish with nothing to eat: go and pick some
    const near = berryBushes.filter((b) => ripe(b) && !b.userData.removed && !game.notMineAt(b.position.x, b.position.z)).sort((a, b) => a.position.distanceTo(player.position) - b.position.distanceTo(player.position))[0];
    if (near && !carryNo((SOURCES[near.userData.source] || {}).harvest)) { queueTask(bushTask(near)); return; } // (no room for them: no asking every 2 seconds)
  }
  // rest a little, then stroll somewhere near where you left off
  if (!auto.rested) { auto.rested = true; auto.nextAt = now + 15000 + Math.random() * 45000; return; }
  auto.rested = false;
  for (let t = 0; t < 40; t++) {
    const a = Math.random() * Math.PI * 2, r = AWAY.wanderMin + Math.random() * (AWAY.wanderMax - AWAY.wanderMin);
    const x = auto.home[0] + Math.cos(a) * r, z = auto.home[1] + Math.sin(a) * r;
    if (Math.abs(x) > WALK_LIMIT - 1 || Math.abs(z) > WALK_LIMIT - 1 || pondShape(x, z) < 1.3 || !roomAt(x, z, 0.5, 0.5)) continue;
    walkFirst(V(x, 0, z));
    return;
  }
  auto.nextAt = now + 10000;
}
// the task for picking a berry from a bush (the same as tapping it)
function bushTask(b) {
  const box = new THREE.Box3().setFromObject(b);
  return { type: 'use', source: b.userData.source, bush: b.userData.bushId, x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2, top: box.max.y,
    stop: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 + 0.3 };
}
setInterval(autopilot, 2000);
// Sleeping: lie down where you are (Rest fills up); giving your person anything to do wakes them. bed: the id of a bed
// to lie down in instead (0.2.5, the basic shelter: you're at its front, and lie down inside it; getting up, you're
// back out at its front)
export function setSleeping(on, fromServer = false, bed = null) {
  on = !!on;
  const th = on && bed != null && game.placed ? game.placed.get(bed) : null, inBed = th && game.PLACEABLES[th.kind].bed ? th.id : null;
  if (!player || you.dead) { you.sleeping = on; you.bed = inBed; return; }
  const was = !!you.sleeping, wasBed = you.bed;
  if (!fromServer && game.online()) { // told first, from where you're standing (sendAct says where you are before what you did)
    if (inBed) game.sendAct({ t: 'sleep', on, bed: inBed });
    else game.net.sock.send(JSON.stringify({ t: 'sleep', on }));
  }
  you.sleeping = on;
  you.bed = inBed;
  if (on) {
    stopQueue();
    if (wasBed != null && wasBed !== inBed) game.outOfBed(player, null); // (from one bed to the ground or another)
    if (inBed) game.lieInBed(player, th);
    else { player.rotation.x = -Math.PI / 2; player.position.y = game.playerGround + 0.2; }
    if (!was) showTag('Zzz…', headTop(), 2.5);
  } else if (was) {
    resetPose();
    if (wasBed != null) { // up and out at its front, facing out (or where you are, if it's gone)
      game.outOfBed(player, game.placed.get(wasBed) || null);
      game.playerGround = groundY(player.position.x, player.position.z);
      player.position.y = game.playerGround;
    }
    you.collapsed = false;
    if (!fromServer) showTag('Awake', headTop(), 1.5);
  }
  drawNeeds();
  drawQueue(); // (the task list says Sleeping while they're asleep)
}
// Waking: any task wakes your person, unless they collapsed from no Rest and it isn't back to wakeAt yet.
export const REST = STATS.find((s) => s.id === 'rest');
export const tooTiredToWake = () => !!(you.collapsed && REST && you.stats && you.stats.rest < (REST.wakeAt || 0));
export function wakeUp() {
  if (!you.sleeping) return true;
  if (tooTiredToWake()) { showTag(`Too tired to get up yet (Rest ${Math.floor(you.stats.rest)} of ${REST.wakeAt})`, headTop(), 2.5); return false; }
  setSleeping(false);
  return true;
}
// a walk joins the end of the queue, so it never interrupts anything
export function walkFirst(p) {
  if (!wakeUp()) return;
  const t = { type: 'walk', x: p.x, z: p.z };
  const last = tasks.list[tasks.list.length - 1];
  if (last && last.type === 'walk') tasks.list.pop(); // a new walk replaces one still waiting at the end
  else if (!tasks.list.length && tasks.current && tasks.current.type === 'walk' && !action) {
    // only walking, nothing else queued: change course straight away
    walk.target = null;
    walk.onArrive = walk.onFail = null;
    tasks.current = null;
  }
  if (allTasks().length >= MAX_QUEUE) { showTag('Your task list is full', headTop(), 2); return; }
  hideHint();
  tasks.list.push(t);
  if (!tasks.current && !action) nextTask();
  else drawQueue();
}
function doPickup(item) {
  if (!getItem(item.id)) { nextTask(); return; }
  face(item.x, item.z);
  startAction({ pose: 'bend', mid: () => {
    if (!getItem(item.id)) return;
    removeWorldItem(item.id);
    took.add(item.id);
    addToCarry(item.kind);
    spendEnergy('pickup');
    game.shareTake(item); // online: tell the world (if someone beat you to it, it comes back out of your inventory)
    drawHeld();
    drawCarry();
    showGain(`+1 ${ITEMS[item.kind].name.toLowerCase()}`);
    drawQueue();
  } });
}
function doUse(t) {
  const src = SOURCES[t.source];
  const why = cantUse(t, false);
  if (why) { showTag(why, headTop(), 2); nextTask(); return; }
  if (t.water) face(POND.x, POND.z); else face(t.x, t.z);
  showTag(`${src.verb}…`, headTop(), 2, src.seconds * slowness() + 0.3);
  game.tagLabel.busy = true;
  startAction({ pose: src.pose, seconds: src.seconds, tool: harvests(src) && src.tool && src.toolHarvest ? src.tool : null, end: () => {
    if (harvests(src)) harvestFrom(src, t);
    else {
      applyGives(src.gives);
      spendEnergy('drink');
      game.sendAct({ t: 'drink', source: src.id });
    }
  } });
}
function applyGives(gives) {
  const shown = [];
  for (const [k, v] of Object.entries(gives)) {
    const before = you.stats[k];
    you.stats[k] = clampStat(before + v);
    const d = Math.round(you.stats[k] - before);
    if (d) shown.push(`${d > 0 ? '+' : ''}${d} ${STAT[k].gainLabel || STAT[k].name.toLowerCase()}`); // "+10 food": "+10 Hunger" read like getting hungrier
  }
  if (shown.length) showGain(shown.join(', '));
  drawNeeds();
}
// picking a berry bush: one berry into your inventory, and that berry starts growing back
// With the source's tool (a knife) you cut a few at once (toolHarvest); the server works it out the same way.
function harvestFrom(src, t) {
  const b = berryBushes[t.bush];
  const many = src.tool && src.toolHarvest && hasTool(src.tool) && b && berriesOn(b) >= Object.values(src.toolHarvest).reduce((a, n) => a + n, 0);
  const got = many ? src.toolHarvest : src.harvest;
  if ((b && !ripe(b)) || carryNo(got)) return;
  for (const [k, n] of Object.entries(got)) addToCarry(k, n);
  you.lastPick = Object.values(got).reduce((a, n) => a + n, 0);
  if (many) you.tool = src.tool;
  spendEnergy('harvest');
  if (b) { for (let k = 0; k < you.lastPick; k++) pickBerry(b); drawBerries(b); game.sharePick(t.bush); }
  drawHeld();
  drawCarry();
  showGain(Object.entries(got).map(([k, n]) => `+${countLabel(k, n).toLowerCase()}`).join(', '));
}
// eating food you carry happens straight away, one at a time
function eatOne(kind) {
  if (ui.mode !== 'world' || !player || you.dead || !you.carry[kind]) return;
  const gives = ITEMS[kind].eat || {};
  if (!useHelps({ gives })) { showTag(fullLabel({ gives }), headTop(), 2); return; }
  takeFromCarry(kind, 1);
  applyGives(gives);
  game.sendAct({ t: 'eat', kind });
  drawHeld();
  drawCarry();
}
// cutting a plant (tall grass): by hand it takes a while, with the right tool (a knife) it's quick. What it gives goes
// straight into your inventory; the server has the final say (if someone cut it first, it's taken back)
function doCut(t) {
  const def0 = PLANTS[t.plant], c = plants[t.plant] && plants[t.plant].clumps[t.i], sd = def0 && t.do === 'seeds' ? def0.seeds : null;
  if (!def0 || !c || (t.do === 'seeds' && !sd)) { nextTask(); return; }
  const def = sd ? { ...def0, gives: sd.gives, seconds: sd.seconds || 3, verb: sd.verb, tool: null, toolNeeded: false } : def0; // gathering its seeds (0.2.12): by hand, and the clump is left cut
  if (c.cleared) { showTag("It's been cleared", headTop(), 2); nextTask(); return; } // (0.2.9)
  if (!plantReady(c)) { showTag(`Ready in ${growsIn(c)}`, headTop(), 2); nextTask(); return; }
  const no = carryNo(def.gives);
  if (no) { showTag(no, headTop(), 2); stopQueue(); return; }
  const tool = def.tool && hasTool(def.tool) ? def.tool : null;
  if (def.toolNeeded && !tool) { showTag(toolWhy(def.tool), headTop(), 2.5); nextTask(); return; } // can't be done by hand (an ore vein)
  if (tool) { you.tool = tool; drawHeld(); }
  const secs = tool ? def.toolSeconds || def.seconds : def.seconds || 6;
  face(t.x, t.z);
  showTag(`${def.verb || 'Cutting'}…`, headTop(), 2, secs * slowness() + 0.3);
  game.tagLabel.busy = true;
  startAction({ pose: def.pose || 'pick', seconds: secs, tool, end: () => {
    if (!plantReady(c)) { showTag('Someone cut it first', headTop(), 2); return; }
    for (const [k, n] of Object.entries(def.gives || {})) addToCarry(k, n);
    setPlant(t.plant, t.i, Date.now() + 2 * 3600000); // the server sends the real time it grows back
    spendEnergy('harvest');
    game.sendAct({ t: 'cut', plant: t.plant, i: t.i, ...(sd ? { do: 'seeds' } : {}) });
    drawHeld();
    drawCarry();
    showGain(Object.entries(def.gives || {}).map(([k, n]) => `+${countLabel(k, n).toLowerCase()}`).join(', '));
  } });
}
// chopping: swing the axe for a while, then the server says what came of it
function doChop(t) {
  const rule = CHOP[t.what === 'oldStump' ? 'stump' : t.what] || {};
  if (t.what === 'oldStump' && oldStumps[t.idx] && oldStumps[t.idx].gone) { nextTask(); return; }
  if (CHOP.tool && !hasTool(CHOP.tool)) { showTag(toolWhy(CHOP.tool), headTop(), 2); nextTask(); return; }
  if (CHOP.tool) { you.tool = CHOP.tool; drawHeld(); }
  if ((t.what === 'tree' && trees[t.idx] && trees[t.idx].state !== 'tree') || (t.what === 'stump' && trees[t.idx] && trees[t.idx].state !== 'stump')) { nextTask(); return; }
  face(t.x, t.z);
  showTag(`${taskName(t, true)}…`, headTop(), 2, (rule.seconds || 10) * slowness() + 0.3); // (the same words as the task list; out of breath, it takes longer)
  game.tagLabel.busy = true;
  startAction({ pose: 'chop', seconds: rule.seconds || 10, tool: CHOP.tool, end: () => {
    spendEnergy('chop');
    game.sendAct({ t: 'chop', what: t.what, idx: t.idx, id: t.id, x: t.x, z: t.z });
  } });
}
// mining (0.2.9): swing the pickaxe at a rock or boulder, then the server drops the stones round it
function doMine(t) {
  const r = rocks[t.idx];
  if (!r || r.state !== 'whole') { nextTask(); return; }
  const rule = MINE[r.boulder ? 'boulder' : 'rock'] || {};
  if (MINE.tool && !hasTool(MINE.tool)) { showTag(toolWhy(MINE.tool), headTop(), 2); nextTask(); return; }
  face(r.x, r.z);
  showTag(`${taskName(t, true)}…`, headTop(), 2, (rule.seconds || 10) * slowness() + 0.3);
  game.tagLabel.busy = true;
  startAction({ pose: 'chop', seconds: rule.seconds || 10, tool: MINE.tool, end: () => {
    spendEnergy('chop');
    game.sendAct({ t: 'quarry', what: r.boulder ? 'boulder' : 'rock', idx: t.idx, x: Math.round(player.position.x * 100) / 100, z: Math.round(player.position.z * 100) / 100 });
  } });
}
Object.assign(TASK_KINDS, {
  mine: {
    start(t) {
      const r = rocks[t.idx];
      if (!r || r.state !== 'whole') { nextTask(); return; }
      const stop = r.r * 0.8 + 0.45;
      approach(r.x, r.z, stop, stop + 0.35, () => doMine(t));
    },
    name(t, now) { const b = rocks[t.idx] && rocks[t.idx].boulder; return b ? (now ? 'Mining a boulder' : 'Mine boulder') : (now ? 'Mining a rock' : 'Mine rock'); }, // (Mine for stones, both: 0.2.16)
    spot(t) { const r = rocks[t.idx]; return r ? V(r.x, groundY(r.x, r.z) + r.r * 0.6 + 0.3, r.z) : null; },
  },
});
// fishing (0.3.4): walk to the shore, kneel with the spear, then the server says whether something bit (and wears the spear)
const fishSource = () => Object.values(SOURCES).find((s) => s.fish);
Object.assign(TASK_KINDS, {
  fish: {
    start() {
      const F = (fishSource() || {}).fish;
      if (!F) { nextTask(); return; }
      if (!hasTool(F.tool)) { showTag(toolWhy(F.tool), headTop(), 2); nextTask(); return; }
      const no = carryNo({ [F.catch]: 1 });
      if (no) { showTag(no, headTop(), 2); nextTask(); return; }
      const go = () => {
        face(POND.x, POND.z);
        showTag(`${F.verb}…`, headTop(), 2, F.seconds * slowness() + 0.3);
        game.tagLabel.busy = true;
        startAction({ pose: 'kneel', seconds: F.seconds, tool: F.tool, end: () => { spendEnergy('fish'); game.sendAct({ t: 'fish' }); } });
      };
      const shore = shorePointToward(player.position);
      if (Math.hypot(shore.x - player.position.x, shore.z - player.position.z) < 0.35) go();
      else walkTo(shore, go, nextTask);
    },
    name: (t, now) => { const F = (fishSource() || {}).fish || {}; return now ? F.verb || 'Fishing' : F.action || 'Fish'; },
    spot: () => V(POND.x, WATER_Y + 0.5, POND.z),
  },
});
/* ---------- apple trees and clearing land (0.2.9) ----------
   Picking an apple goes straight into your inventory (the server has the final say: appleNo takes it back). Clearing
   something in your camp (a bush dug up, grass cleared, a boulder broken up) takes its time, then the server clears it
   for everyone and drops what it gives round it. */
const CLEARING = DATA.clearing || {};
const clearRuleOf = (t) => { const k = t.what === 'shrub' ? 'bush' : t.what === 'plant' ? t.plant : t.what; return Object.hasOwn(CLEARING, k) ? CLEARING[k] : null; };
// where the thing being cleared is, and whether it's still there: { x, z, r } or null
function clearTarget(t) {
  if (t.what === 'bush') { const b = berryBushes[t.idx]; return b && !b.userData.cleared && !b.userData.removed ? { x: b.position.x, z: b.position.z, r: b.userData.r } : null; }
  if (t.what === 'shrub') { const b = wildBushes[t.idx]; return b && !b.cleared ? { x: b.x, z: b.z, r: b.r } : null; }
  if (t.what === 'plant') { const c = plants[t.plant] && plants[t.plant].clumps[t.idx]; return c && !c.cleared ? { x: c.x, z: c.z, r: 0.35 } : null; }
  if (t.what === 'boulder') { const r = rocks[t.idx]; return r && r.boulder && r.state !== 'gone' ? { x: r.x, z: r.z, r: r.r } : null; }
  return null;
}
Object.assign(TASK_KINDS, {
  apple: {
    start(t) {
      const tr = trees[t.idx], src = SOURCES.appleTree;
      if (!tr || !src || !isApple(t.idx) || tr.state !== 'tree') { nextTask(); return; }
      const no = () => (applesOn(t.idx) < 1 ? `Ready in ${appleReadyIn(t.idx)}` : carryNo(src.harvest));
      if (no()) { showTag(no(), headTop(), 2); nextTask(); return; }
      approach(tr.x, tr.z, 0.95, 1.3, () => {
        if (tr.state !== 'tree' || no()) { if (tr.state === 'tree') showTag(no(), headTop(), 2); nextTask(); return; }
        face(tr.x, tr.z);
        showTag(`${src.verb}…`, headTop(), 2, src.seconds * slowness() + 0.3);
        game.tagLabel.busy = true;
        startAction({ pose: src.pose, seconds: src.seconds, end: () => {
          if (tr.state !== 'tree' || no()) return;
          for (const [k, n] of Object.entries(src.harvest)) addToCarry(k, n);
          pickApple(t.idx);
          spendEnergy('harvest');
          drawHeld(); drawCarry();
          showGain(Object.entries(src.harvest).map(([k, n]) => `+${countLabel(k, n).toLowerCase()}`).join(', '));
          game.sendAct({ t: 'apple', idx: t.idx });
        } });
      });
    },
    name: (t, now) => { const src = SOURCES.appleTree || {}; return now ? src.verb || 'Picking apples' : src.action || 'Pick apples'; },
    spot: (t) => { const tr = trees[t.idx]; return tr ? V(tr.x, groundY(tr.x, tr.z) + 2.6 * tr.s, tr.z) : null; },
  },
  clear: {
    start(t) {
      const rule = clearRuleOf(t), at = clearTarget(t);
      if (!rule || !at) { nextTask(); return; }
      if (rule.tool && !hasTool(rule.tool)) { showTag(toolWhy(rule.tool), headTop(), 2); nextTask(); return; }
      const stop = t.what === 'boulder' ? at.r * 0.8 + 0.45 : t.what === 'plant' ? 0.55 : at.r + 0.35;
      approach(at.x, at.z, stop, stop + 0.4, () => {
        if (!clearTarget(t)) { nextTask(); return; }
        face(at.x, at.z);
        showTag(`${rule.verb || 'Clearing'}…`, headTop(), 2, rule.seconds * slowness() + 0.3);
        game.tagLabel.busy = true;
        startAction({ pose: t.what === 'boulder' ? 'chop' : 'kneel', seconds: rule.seconds, tool: rule.tool, end: () => {
          spendEnergy('clear');
          game.sendAct({ t: 'clear', what: t.what, idx: t.idx, ...(t.plant ? { plant: t.plant } : {}) });
        } });
      });
    },
    name: (t, now) => { const rule = clearRuleOf(t) || {}; return now ? rule.verb || 'Clearing' : rule.action || 'Clear'; },
    spot: (t) => { const at = clearTarget(t); return at ? V(at.x, groundY(at.x, at.z) + (t.what === 'plant' ? 0.9 : at.r + 0.8), at.z) : null; },
  },
});
// where dropped things land: one in front of you, more in a small pile around it
function dropSpot(i, at) { // at: {x, z} where you let go (else just in front of you)
  const fx = Math.sin(player.rotation.y), fz = Math.cos(player.rotation.y);
  const a = i * 2.39996, r = i === 0 ? 0 : 0.16 + Math.sqrt(i) * 0.15;
  const bx = at ? at.x : player.position.x + fx * 0.6, bz = at ? at.z : player.position.z + fz * 0.6;
  let x = bx + Math.cos(a) * r, z = bz + Math.sin(a) * r;
  if (pondShape(x, z) < 0.95) { x = player.position.x - fx * 0.5 + Math.cos(a) * r; z = player.position.z - fz * 0.5 + Math.sin(a) * r; }
  return { x, z };
}
function doDrop(t) {
  if (!you.carry[t.kind]) { nextTask(); return; }
  const at = Number.isFinite(t.x) && Number.isFinite(t.z) ? { x: t.x, z: t.z } : null;
  const go = () => {
    if (at) face(at.x, at.z);
    startAction({ pose: 'bend', mid: () => {
      const taken = takeFromCarry(t.kind, t.n, t.which); // (a tool: that one, so the tool bar keeps up)
      const out = [];
      for (let i = 0; i < taken; i++) { const s = dropSpot(i, at); out.push({ kind: t.kind, x: s.x, z: s.z, rot: i === 0 && Number.isFinite(t.rot) ? t.rot : rand() * Math.PI, ...(i === 0 && t.which != null ? { which: t.which } : {}) }); }
      game.placeItems(out);
      t.landed = true; // its see-through copy goes
      drawHeld();
      drawCarry();
      drawQueue();
    } });
  };
  if (at) approach(at.x, at.z, 1.6, 2.4, go); else go(); // put it down where you let go: walk over first if it's far
}
// dropping from your inventory happens straight away, then your person carries on with the queue
function dropItems(kind, n, which, at) { // which: for a tool, which one (0 is the one in use); at: {x, z} to put it there
  if (ui.mode !== 'world' || !player || you.dead || !you.carry[kind]) return;
  closeBag();
  closeCraft();
  const t = { type: 'drop', kind, n, ...(Number.isInteger(which) ? { which } : {}), ...(at ? { x: at.x, z: at.z } : {}) };
  if (action) { tasks.list.unshift(t); return; }
  if (tasks.current) tasks.list.unshift(tasks.current);
  walk.target = null;
  walk.onArrive = walk.onFail = null;
  tasks.list.unshift(t);
  tasks.current = null;
  nextTask();
}
// numbers over the things you've queued, and the "in queue · Stop" chip
let badges = [];
function taskSpot(t) {
  if (t.type === 'pickup') { const v = itemViews.get(t.id); return v ? V(v.position.x, v.position.y + 0.22, v.position.z) : null; }
  if (t.type === 'use') return t.water ? V(POND.x, WATER_Y + 0.5, POND.z) : V(t.x, t.top + 0.15, t.z);
  if (t.type === 'walk' || t.type === 'drop') return Number.isFinite(t.x) && !t.landed ? V(t.x, groundY(t.x, t.z) + 0.3, t.z) : null;
  // chopping and cutting had no number till 0.2.10 (Luke: some tasks didn't show theirs): over the tree like Pick apples,
  // over a stump or a log, and over the grass like Clear
  if (t.type === 'chop') {
    if (t.what === 'tree') { const tr = trees[t.idx]; return tr ? V(tr.x, groundY(tr.x, tr.z) + 2.6 * tr.s, tr.z) : null; }
    if (t.what === 'stump' || t.what === 'oldStump') return V(t.x, groundY(t.x, t.z) + 0.8, t.z);
    const v = itemViews.get(t.id); return v ? V(v.position.x, v.position.y + 0.22, v.position.z) : null;
  }
  if (t.type === 'cut') return V(t.x, groundY(t.x, t.z) + 0.9, t.z);
  if (TASK_KINDS[t.type]) return TASK_KINDS[t.type].spot(t);
  return null;
}
// a see-through copy where each queued drop will land (and turned the way it will lie), until it's down
export const dropGhosts = new Map(); // task -> its see-through model
function drawDropGhosts() {
  const want = ui.mode === 'world' && player && !you.dead ? allTasks().filter((t) => t.type === 'drop' && Number.isFinite(t.x) && !t.landed && ITEMS[t.kind]) : [];
  for (const [t, g] of dropGhosts) if (!want.includes(t)) { scene.remove(g); disposeMaterials(g); dropGhosts.delete(t); }
  for (const t of want) {
    if (dropGhosts.has(t)) continue;
    if (!Number.isFinite(t.rot)) t.rot = Math.random() * Math.PI;
    const { model, rest } = buildItem(t.kind);
    seeThrough(model);
    model.position.set(t.x, groundY(t.x, t.z) + rest, t.z);
    model.rotation.y = t.rot;
    scene.add(model);
    dropGhosts.set(t, model);
  }
}
// what a task is called in the task list: "Pick up stick" next, the same words as the tap menu, and "Picking up a stick"
// now (and in the tag over your person). Doing it now always says what, with a or the (0.2.16)
export function taskName(t, now) {
  if (t.type === 'pickup') { const it = getItem(t.id); const n = it ? ITEMS[it.kind].name.toLowerCase() : 'item'; return now ? `Picking up ${withA(n)}` : `Pick up ${n}`; }
  if (t.type === 'use') {
    const src = SOURCES[t.source];
    if (!src) return 'Use';
    if (now) return src.verb;
    return src.action || (harvests(src) ? `Pick ${ITEMS[Object.keys(src.harvest)[0]].plural.toLowerCase()}` : `Use ${src.name.toLowerCase()}`);
  }
  if (t.type === 'drop') return `${now ? 'Dropping' : 'Drop'} ${countLabel(t.kind, t.n).toLowerCase()}`;
  if (t.type === 'cut') { const d = PLANTS[t.plant] || {}, w = t.do === 'seeds' && d.seeds ? d.seeds : d; return now ? `${w.verb || 'Cutting'}` : w.action || 'Cut'; } // (Gather seeds, 0.2.12)
  if (t.type === 'chop') return t.what === 'tree' ? (now ? 'Chopping a tree' : 'Chop tree') : t.what === 'stump' || t.what === 'oldStump' ? (now ? 'Clearing a stump' : 'Clear stump') : (now ? 'Chopping into sticks' : 'Chop into sticks');
  if (t.type === 'walk') return now ? 'Walking' : 'Walk here'; // (the tap menu's words: 0.2.16)
  if (TASK_KINDS[t.type]) return TASK_KINDS[t.type].name(t, now);
  return '';
}
// the task list, top left under the info card (0.2.7): what your person is doing now, then what's next. It stays as a
// small box when there's nothing to do (so Schedule is always a tap away), and says Autopilot when that takes over.
// Folded to one line the rest of the time (0.2.8, Luke: it took up a lot of the screen when full): what your person is
// doing now, and +5 for what's after it (the numbers over things show those too). Tap it to open the list; tapping the
// world folds it again.
let queueOpen = false; // the list is open
let queueAll = false; // opened all the way: every task, 5 at a time then it scrolls (else the next 2)
let queueTab = 'tasks'; // Tasks or Schedule (the schedule is coming soon)
for (const [id, tab] of [['qTabTasks', 'tasks'], ['qTabSchedule', 'schedule']]) $(id).addEventListener('click', () => { queueTab = tab; drawQueue(); });
$('queueNowRow').addEventListener('click', () => { queueOpen = !queueOpen; if (!queueOpen) queueAll = false; drawQueue(); });
$('queueAll').addEventListener('click', () => { queueAll = !queueAll; drawQueue(); });
$('world').addEventListener('pointerdown', () => { if (queueOpen) { queueOpen = queueAll = false; drawQueue(); } });
export function drawQueue() {
  syncTasksSoon(); // (the server keeps a copy, for while you're away)
  drawDropGhosts();
  for (const b of badges) removeLabel(b);
  badges = [];
  const cur = tasks.current;
  const show = ui.mode === 'world' && !!player && !you.dead;
  $('queue').hidden = !show;
  if (!show) return;
  const onTasks = queueTab === 'tasks';
  $('qTabTasks').setAttribute('aria-pressed', String(onTasks));
  $('qTabSchedule').setAttribute('aria-pressed', String(!onTasks));
  $('qTasks').hidden = !onTasks;
  $('qSchedule').hidden = onTasks;
  // the Now task counts as 1, the same as the numbers over things (they were one ahead of the list till 0.2.7)
  const numbered = !!cur && listed(cur);
  $('queueNowLabel').textContent = auto.on ? 'Autopilot' : 'Now';
  $('queueNowLabel').hidden = !cur && !auto.on;
  $('queueNowNum').hidden = !numbered;
  $('queueNow').textContent = cur ? taskName(cur, true) : you.sleeping ? 'Sleeping' : auto.on ? 'Taking a break' : 'Waiting for a command';
  $('queueNowRow').classList.toggle('idle', !cur);
  const next = tasks.list.map((t, i) => ({ t, i })).filter(({ t }) => listed(t));
  const canOpen = !!cur || next.length > 0;
  if (!canOpen) queueOpen = false;
  if (!queueOpen || next.length <= 2) queueAll = false;
  $('queueNowRow').disabled = !canOpen;
  $('queueNowRow').setAttribute('aria-expanded', String(queueOpen));
  $('queueFold').hidden = !canOpen;
  $('queueCount').textContent = !queueOpen && next.length ? `+${next.length}` : '';
  $('queueMore').hidden = !queueOpen;
  const rows = (queueOpen ? next.slice(0, queueAll ? next.length : 2) : []).map(({ t, i }, k) => {
    const li = document.createElement('li');
    const name = document.createElement('span');
    const num = document.createElement('span');
    num.className = 'n';
    num.textContent = `${k + 1 + (numbered ? 1 : 0)}.`;
    name.append(num, taskName(t, false));
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'q-x';
    x.textContent = '\u00d7';
    x.setAttribute('aria-label', `Remove ${taskName(t, false)}`);
    x.addEventListener('click', () => { tasks.list = tasks.list.filter((q) => q !== t && (t.type !== 'pickup' || q.from !== t.id)); drawQueue(); }); // a move's second half goes with it
    li.append(name, x);
    return li;
  });
  $('queueList').replaceChildren(...rows);
  $('queueList').hidden = rows.length === 0;
  $('queueAll').hidden = next.length <= 2; // +3 more, on the same line as Stop all
  $('queueAll').textContent = queueAll ? 'Show less' : `+${next.length - 2} more`;
  $('queueStop').hidden = !canOpen;
  // numbers over the things you've queued
  const list = shownTasks();
  if (!list.length) return; // (a lone task keeps its 1 till it's done)
  const used = new Set();
  list.forEach((t, i) => {
    const p = taskSpot(t);
    if (!p) return;
    const key = `${p.x.toFixed(1)},${p.z.toFixed(1)}`;
    if (used.has(key)) return;
    used.add(key);
    badges.push(addLabel({ cls: 'qnum', text: String(i + 1), anchor: p, gap: 2, born: game.elapsed - 1 }));
  });
}
$('queueStop').addEventListener('click', stopQueue);

/* ---------- your task list on the server (0.1.7): your person carries on with it while you're away (server/src/tasks.js) ----------
   The list is sent a few seconds after it changes (only if it did), and straight away when you leave (Exit, or the game
   being hidden). Autopilot's little jobs aren't sent: the server's away routine does those anyway. */
let tasksSent = '', tasksTimer = 0;
function taskListForServer() {
  if (auto.on || !player || you.dead) return [];
  const pending = new Set(allTasks().filter((q) => q.type === 'pickup').map((q) => q.id));
  const out = [];
  for (const t of allTasks()) {
    if (t.type === 'drop' && t.landed) continue; // already put down
    if (t === tasks.current && t.type === 'sit' && you.sit) continue; // already sitting: the server knows
    const c = { ...t };
    delete c.landed;
    if (c.from != null) { // the second half of moving a loose item: only if its pick-up happens
      if (took.has(c.from)) delete c.from; // it did
      else if (!pending.has(c.from)) continue; // it never will
    }
    if (c.type === 'mine' && rocks[c.idx]) c.what = rocks[c.idx].boulder ? 'boulder' : 'rock'; // (the server's layout doesn't say which)
    out.push(c);
  }
  return out.slice(0, MAX_QUEUE);
}
export function sendTasks() {
  clearTimeout(tasksTimer); tasksTimer = 0;
  if (!game.online() || !player || you.dead) return;
  const text = JSON.stringify(taskListForServer());
  if (text === tasksSent) return;
  tasksSent = text;
  game.net.sock.send(`{"t":"tasks","list":${text}}`);
}
function syncTasksSoon() { if (!tasksTimer) tasksTimer = setTimeout(sendTasks, 3000); }
// back after a while away: what's left of the list the server was working through (the same shapes as here)
export function takeTasksBack(list) {
  tasks.list = (Array.isArray(list) ? list : []).filter((t) => t && typeof t.type === 'string').slice(0, MAX_QUEUE);
  tasksSent = '';
  if (!tasks.current && tasks.list.length && !action && !you.sit) nextTask(); else drawQueue();
}
