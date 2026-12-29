// physics.js — stone motion: friction, curl, collisions, rules geometry.
// Pure functions over plain stone objects {team, x, y, vx, vy, curl, moving},
// shared by the live game, the trajectory preview and the AI's shot search.

import { SHEET, STONE_R, PHYSICS, speedForPower } from './config.js';

let nextStoneId = 1;
export function makeStone(team, x, y, vx = 0, vy = 0, curl = 1) {
  return { id: nextStoneId++, team, x, y, vx, vy, curl, moving: vx !== 0 || vy !== 0, touched: false };
}

export const speedOf = (s) => Math.hypot(s.vx, s.vy);
export const distToButton = (s) => Math.hypot(s.x - SHEET.button.x, s.y - SHEET.button.y);
// Any part of the stone inside the 12-foot ring counts as in the house.
export const inHouse = (s) => distToButton(s) <= SHEET.houseR + STONE_R;
// Free guard zone: between hog line and tee line, outside the house.
export const inFreeGuardZone = (s) =>
  s.x > SHEET.hogX && s.x < SHEET.teeX && !inHouse(s) &&
  s.y > SHEET.sideTop && s.y < SHEET.sideBottom;
// Fully past the back line or a side line: out of play, removed.
export const outOfPlay = (s) =>
  s.x - STONE_R > SHEET.backX ||
  s.y + STONE_R < SHEET.sideTop ||
  s.y - STONE_R > SHEET.sideBottom ||
  s.x + STONE_R < SHEET.left;

/**
 * Advance every moving stone by dt seconds.
 * opts.sweepingId: id of the stone being swept (less friction, less curl).
 * opts.onCollide(a, b, impactSpeed): called for stone-on-stone hits.
 * Returns true while any stone is still moving.
 */
export function stepStones(stones, dt, opts = {}) {
  const sub = Math.max(1, Math.ceil(dt / (1 / 240))); // small steps: no tunnelling
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    for (const s of stones) if (s.moving) integrateStone(s, h, s.id === opts.sweepingId);
    collideStones(stones, opts.onCollide);
  }
  return stones.some((s) => s.moving);
}

function integrateStone(s, dt, swept) {
  const speed = speedOf(s);
  if (speed <= PHYSICS.stopSpeed) { s.vx = 0; s.vy = 0; s.moving = false; return; }
  const ux = s.vx / speed, uy = s.vy / speed;
  // Curl: lateral acceleration, stronger as the stone slows. curl=+1 is a
  // clockwise handle seen from above, bending the stone toward +y on screen
  // when travelling down the sheet; curl=-1 bends it the other way.
  const curlScale = Math.min(1, Math.max(0.2, 1.15 - speed / 560));
  const curlA = PHYSICS.curlAccel * curlScale * (swept ? PHYSICS.sweptCurlFactor : 1);
  s.vx += -uy * s.curl * curlA * dt;
  s.vy += ux * s.curl * curlA * dt;
  // Friction opposes travel and can stop the stone but never reverse it.
  const friction = swept ? PHYSICS.sweptFriction : PHYSICS.friction;
  const newSpeed = Math.max(0, speedOf(s) - friction * dt);
  if (newSpeed <= PHYSICS.stopSpeed) { s.vx = 0; s.vy = 0; s.moving = false; return; }
  const k = newSpeed / speedOf(s);
  s.vx *= k; s.vy *= k;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
}

function collideStones(stones, onCollide) {
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i], b = stones[j];
      if (!a.moving && !b.moving) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = STONE_R * 2;
      if (dist === 0 || dist >= minDist) continue;
      const nx = dx / dist, ny = dy / dist;
      // Separate overlapping stones so they never stick together.
      const push = (minDist - dist) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      // Equal-mass elastic collision along the line of centres: swap the
      // normal velocity components, scaled by restitution. Tangential
      // motion is untouched, which is what makes take-outs and rolls work.
      const aNormal = a.vx * nx + a.vy * ny;
      const bNormal = b.vx * nx + b.vy * ny;
      const approach = aNormal - bNormal;
      if (approach <= 0) continue;
      const impulse = ((1 + PHYSICS.restitution) / 2) * approach;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      a.moving = speedOf(a) > PHYSICS.stopSpeed;
      b.moving = speedOf(b) > PHYSICS.stopSpeed;
      a.touched = b.touched = true;
      if (onCollide) onCollide(a, b, approach);
    }
  }
}

/**
 * Simulate one delivery without touching the real stones.
 * Returns the path points, where the stone stops, and the first stone it
 * would hit (with the speed at contact) — used for the aim preview and AI.
 */
export function simulateDelivery(angle, power, curl, obstacles = [], swept = false) {
  const speed = speedForPower(power);
  const ghost = makeStone('red', SHEET.hackX, SHEET.centerY,
    Math.cos(angle) * speed, Math.sin(angle) * speed, curl);
  const clones = obstacles.map((s) => ({ ...s, vx: 0, vy: 0, moving: false }));
  const path = [{ x: ghost.x, y: ghost.y }];
  let hit = null;
  const dt = 1 / 60;
  for (let t = 0; t < 14 && ghost.moving; t += dt) {
    const before = { x: ghost.x, y: ghost.y, speed: speedOf(ghost) };
    stepStones([ghost, ...clones], dt, { sweepingId: swept ? ghost.id : null });
    if (path.length === 0 || Math.hypot(ghost.x - path[path.length - 1].x, ghost.y - path[path.length - 1].y) > 14) {
      path.push({ x: ghost.x, y: ghost.y });
    }
    if (!hit && ghost.touched) {
      const struck = clones.find((c) => c.touched);
      hit = { stone: struck || null, x: before.x, y: before.y, speed: before.speed };
      break; // preview and AI only need the first contact
    }
    if (outOfPlay(ghost)) break;
  }
  return { path, end: { x: ghost.x, y: ghost.y }, hit };
}

/**
 * Score a finished end: the team with the stone closest to the button scores
 * one point per stone closer than the opponent's best. No stone in the house
 * is a blank end (0-0, hammer stays where it is).
 */
export function scoreEnd(stones) {
  const counting = stones.filter(inHouse)
    .map((s) => ({ team: s.team, dist: distToButton(s) }))
    .sort((a, b) => a.dist - b.dist);
  if (counting.length === 0) return { team: null, points: 0 };
  const winner = counting[0].team;
  let points = 0;
  for (const c of counting) {
    if (c.team !== winner) break;
    points++;
  }
  return { team: winner, points };
}
