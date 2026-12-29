// ai.js — the Yellow skip. It reads the house, picks a call (draw, take-out
// or guard), then searches angle/power/curl with the same physics simulation
// the preview uses, and adds a human-sized error so it is beatable.

import { SHEET } from './config.js';
import { simulateDelivery, inHouse, distToButton } from './physics.js';

const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

/**
 * Choose Yellow's shot. state: {stones, thrown:{red,yellow}, hammer}.
 * Returns {angle, power, curl, kind, label, sweep} for the delivery.
 */
export function chooseAiShot(state) {
  const stones = state.stones;
  const redInHouse = stones.filter((s) => s.team === 'red' && inHouse(s))
    .sort((a, b) => distToButton(a) - distToButton(b));
  const yellowInHouse = stones.filter((s) => s.team === 'yellow' && inHouse(s))
    .sort((a, b) => distToButton(a) - distToButton(b));
  const stonesLeft = 8 - state.thrown.yellow;
  const redCounting = redInHouse.length > 0 &&
    (yellowInHouse.length === 0 || distToButton(redInHouse[0]) < distToButton(yellowInHouse[0]));

  let call;
  if (redCounting && stonesLeft > 1) {
    // Red is counting: remove their shot stone with take-out weight.
    call = { kind: 'takeout', target: redInHouse[0], label: 'Yellow calls the take-out' };
  } else if (!redCounting && yellowInHouse.length > 0 && stonesLeft > 2) {
    // Yellow is counting: protect it with a centre guard.
    call = { kind: 'guard', target: { x: SHEET.hogX + 120, y: SHEET.centerY + (Math.random() * 40 - 20) },
             label: 'Yellow puts up a guard' };
  } else {
    // Otherwise draw toward the button, favouring the open side of the house.
    const side = yellowInHouse.length && yellowInHouse[0].y < SHEET.centerY ? 34 : -34;
    call = { kind: 'draw', target: { x: SHEET.button.x - 6, y: SHEET.centerY + (stonesLeft > 4 ? side : 0) },
             label: 'Yellow draws to the house' };
  }

  const best = searchShot(call, stones);
  // Execution error: small enough to threaten, large enough to miss sometimes.
  best.angle += gauss() * 0.0038;
  best.power = clamp01(best.power + gauss() * 0.016);
  best.kind = call.kind;
  best.label = call.label;
  best.sweep = call.kind !== 'takeout';
  return best;
}

const clamp01 = (v) => Math.min(0.98, Math.max(0.05, v));

// Grid-search deliveries against the simulator and keep the best-scoring one.
function searchShot(call, stones) {
  const targetAngle = Math.atan2(call.target.y - SHEET.centerY, call.target.x - SHEET.hackX);
  let best = null;
  for (const curl of [1, -1]) {
    for (let ai = -6; ai <= 6; ai++) {
      const angle = targetAngle + ai * 0.008;
      for (let pi = 0; pi <= 16; pi++) {
        const power = 0.18 + pi * 0.045;
        const sim = simulateDelivery(angle, power, curl, stones, false);
        const score = gradeShot(call, sim);
        if (!best || score < best.score) best = { angle, power, curl, score };
      }
    }
  }
  return best;
}

function gradeShot(call, sim) {
  if (call.kind === 'takeout') {
    if (!sim.hit) return 4000 + Math.hypot(sim.end.x - call.target.x, sim.end.y - call.target.y);
    const miss = Math.hypot(sim.hit.x - call.target.x, sim.hit.y - call.target.y);
    const struckWrong = sim.hit.stone && sim.hit.stone.id !== call.target.id ? 900 : 0;
    // Want solid contact speed so the red stone leaves and Yellow rolls safe.
    return miss * 6 + struckWrong + Math.max(0, 190 - sim.hit.speed) * 1.4;
  }
  // Draws and guards: finish near the target without hitting anything first.
  const rest = Math.hypot(sim.end.x - call.target.x, sim.end.y - call.target.y);
  return rest + (sim.hit ? 350 : 0);
}
