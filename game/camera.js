/* ---------- camera: follows you, drag to turn, pinch to zoom ---------- */
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as THREE from 'three';
import { game, share } from './links.js';
import { app, camera, canvas, renderer, sun, V } from './core.js';
import { groundY } from './land.js';
import { deg } from './items.js';
import { player } from './you.js';
// shared for files further down game/main.js, and the variables other files change (game/links.js)
share({
  get controls() { return controls; }, get detailScale() { return detailScale; },
});

export const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minDistance = 9;
controls.maxDistance = 40;
controls.minPolarAngle = deg(28);
controls.maxPolarAngle = deg(64);
controls.rotateSpeed = 0.6;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
controls.enabled = false;
// the camera looks at a point 1 m above the ground where you stand, so it rises and falls with the land
export function placeCamera() {
  game.camFree = false;
  controls.target.set(player.position.x, game.playerGround + 1.0, player.position.z);
  camera.position.copy(controls.target).add(V().setFromSpherical(new THREE.Spherical(24, deg(55), deg(26))));
  controls.update();
}
// The view follows your person unless you've moved it off them (camFree: W A S D, or dragging something to the edge). It
// stays where you put it until you bring it back (Luke, 6 Dec 2026: it used to glide back every time your person set off
// on a task): Space on a computer, or the button that shows while the view is off them (backToYou in input.js).
const backBtn = document.getElementById('viewBackBtn'); // (its own id: it shared backBtn with Welcome back's Carry on in 0.2.13, which then did nothing)
export function followPlayer(dt) {
  if (backBtn.hidden === game.camFree) backBtn.hidden = !game.camFree; // (the button shows while the view is off your person)
  const k = Math.min(1, dt * 4);
  const fx = game.camFree ? controls.target.x : player.position.x, fz = game.camFree ? controls.target.z : player.position.z;
  const gy = game.camFree ? groundY(fx, fz) : game.playerGround;
  const dx = (fx - controls.target.x) * k, dz = (fz - controls.target.z) * k;
  const dy = (gy + 1.0 - controls.target.y) * k;
  controls.target.x += dx;
  controls.target.y += dy;
  controls.target.z += dz;
  camera.position.x += dx;
  camera.position.y += dy;
  camera.position.z += dz;
}
/* ---------- graphics: High, Medium or Low, chosen in the Menu and kept on this device ---------- */
export const GRAPHICS = {
  high: { label: 'High', pixels: 2, shadows: 2048, detail: 1, people: 30 },
  medium: { label: 'Medium', pixels: 1.5, shadows: 1024, detail: 0.8, people: 20 },
  low: { label: 'Low', pixels: 1, shadows: 0, detail: 0.6, people: 12 }, // people: how many others are drawn at once (the nearest; each costs about 38 draws with shadows)
};
const GFX_KEY = 'pocket-life:graphics';
export let gfx = (() => { try { return localStorage.getItem(GFX_KEY); } catch (err) { return null; } })();
if (!GRAPHICS[gfx]) gfx = matchMedia('(pointer: coarse)').matches ? 'medium' : 'high'; // phones start on Medium
let detailScale = 1;
export function applyGraphics(level) {
  gfx = level;
  try { localStorage.setItem(GFX_KEY, level); } catch (err) { /* not kept */ }
  const g = GRAPHICS[level];
  PIXEL_STEPS = [Math.min(window.devicePixelRatio || 1, g.pixels), 1.5, 1.25, 1].filter((v, i, a) => i === 0 || v < a[0]);
  speed.step = 0;
  speed.calm = 0; // (measure again at the new setting)
  renderer.setPixelRatio(PIXEL_STEPS[0]);
  sun.castShadow = g.shadows > 0;
  if (g.shadows && sun.shadow.mapSize.x !== g.shadows) {
    sun.shadow.mapSize.set(g.shadows, g.shadows);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  detailScale = g.detail;
  game.detailAt = null; // redraw the grass at the new amount
  resize();
  for (const b of document.querySelectorAll('[data-gfx]')) b.setAttribute('aria-pressed', String(b.dataset.gfx === level));
}
// If the phone is still struggling, draw a little less sharp (a step at a time, never back up in one visit)
let PIXEL_STEPS = [Math.min(window.devicePixelRatio || 1, 2), 1.5, 1.25, 1].filter((v, i, a) => i === 0 || v < a[0]);
export const speed = { step: 0, time: 0, frames: 0, warm: 0, calm: 0, rest: false }; // calm: checks in a row that found nothing to change. rest: see below
export function watchSpeed(raw) {
  if (document.hidden || raw > 0.5 || speed.rest) return;
  if (speed.warm < 3) { speed.warm += raw; return; } // let it settle after starting
  speed.time += raw;
  speed.frames++;
  if (speed.time < 2) return;
  const fps = speed.frames / speed.time;
  speed.time = speed.frames = 0;
  if (fps < 45 && speed.step < PIXEL_STEPS.length - 1) {
    speed.step++;
    speed.calm = 0;
    renderer.setPixelRatio(PIXEL_STEPS[speed.step]);
    resize();
  } else speed.calm++;
}
// The sharpness has settled: two checks in a row changed nothing, or it's already as low as it goes. Until then every
// frame is drawn, so the check above measures the phone's real speed. After that the main menu takes it easy (loop.js).
export const speedSettled = () => speed.calm >= 2 || speed.step >= PIXEL_STEPS.length - 1;
function resize() {
  const w = app.clientWidth, h = app.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(app);
resize();
