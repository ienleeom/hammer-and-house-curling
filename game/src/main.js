// main.js — Hammer & House game flow: ends, turns, hammer, deliveries,
// sweeping, the simplified free-guard-zone rule, scoring and shot presets.
// Rules in short: 4 ends, 8 stones per team per end, alternating deliveries.
// The team with hammer throws last; the team that scores an end throws first
// in the next (opponent gets hammer); a blank end keeps hammer where it is.
// Free guard zone (simplified): during the first four stones of an end, an
// opponent guard between hog line and tee cannot be removed from play — if it
// is knocked out, it is restored and the delivered stone is removed instead.

import { SHEET, STONE_R, ENDS_TOTAL, STONES_PER_END, TEAMS, otherTeam, speedForPower } from './config.js';
import { makeStone, stepStones, simulateDelivery, scoreEnd, outOfPlay, inFreeGuardZone, speedOf } from './physics.js';
import { chooseAiShot } from './ai.js';
import { drawScene } from './render.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sound = new SoundEngine();
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

const state = {
  stones: [], brushMarks: [],
  end: 1, scores: { red: [], yellow: [] },
  hammer: 'red', turn: 'yellow',
  thrown: { red: 0, yellow: 0 },
  phase: 'aim', // aim | charging | sliding | ai-think | end-over | game-over | shot
  aimAngle: 0, power: 0.42, curl: 1, chargeDir: 1,
  preview: [], message: '', hint: '', banner: null,
  activeStone: null, sweeping: false, muted: false,
  preShot: null, aiPlan: null, timer: 0,
};

function resetGame() {
  state.stones = []; state.brushMarks = [];
  state.end = 1; state.scores = { red: [], yellow: [] };
  state.hammer = 'red';
  state.banner = null;
  startEnd();
}

function startEnd() {
  state.stones = []; state.brushMarks = [];
  state.thrown = { red: 0, yellow: 0 };
  state.turn = otherTeam(state.hammer); // hammer throws last
  state.banner = null;
  beginTurn();
}

function beginTurn() {
  state.activeStone = null;
  state.sweeping = false;
  if (state.turn === 'red') {
    state.phase = 'aim';
    state.power = 0.42;
    state.message = state.thrown.red === 0 && state.thrown.yellow === 0
      ? `End ${state.end} — your throw. You have hammer.` : 'Your throw, skip.';
    if (state.hammer !== 'red' && state.thrown.red === 0 && state.thrown.yellow === 0) {
      state.message = `End ${state.end} — your throw. Yellow has hammer.`;
    }
    state.hint = 'Aim with the mouse, pick a handle with Q/E, hold to charge power, release to deliver.';
    updatePreview();
  } else {
    state.phase = 'ai-think';
    state.timer = 0.9;
    state.aiPlan = null;
    state.message = 'Yellow is reading the ice…';
    state.hint = '';
    state.preview = [];
  }
}

function updatePreview() {
  if (state.phase !== 'aim' && state.phase !== 'charging') return;
  const sim = simulateDelivery(state.aimAngle, state.power, state.curl, state.stones);
  state.preview = sim.path;
}

function deliver(team, angle, power, curl, label) {
  const speed = speedForPower(power);
  const stone = makeStone(team, SHEET.hackX, SHEET.centerY,
    Math.cos(angle) * speed, Math.sin(angle) * speed, curl);
  state.preShot = state.stones.map((s) => ({ id: s.id, team: s.team, x: s.x, y: s.y, guard: inFreeGuardZone(s) }));
  state.stones.push(stone);
  state.activeStone = stone;
  state.thrown[team]++;
  state.phase = 'sliding';
  state.preview = [];
  state.message = label || (team === 'red' ? 'Away she goes…' : 'Yellow delivers…');
  state.hint = team === 'red'
    ? 'Sweep! Hold Space or the mouse button to straighten and extend the stone.'
    : '';
  sound.release();
}

function finishShot() {
  const delivered = state.activeStone;
  const shotNumber = state.thrown.red + state.thrown.yellow;
  // Hog-line rule: a delivered stone that stops short of the hog line
  // without touching another stone is removed.
  if (delivered && !delivered.touched && delivered.x + STONE_R < SHEET.hogX) {
    removeStone(delivered);
    state.message = 'Hogged! The stone never crossed the hog line and is removed.';
  }
  // Remove anything fully out of play, remembering free-guard-zone guards.
  const removedGuards = [];
  for (const stone of [...state.stones]) {
    if (!outOfPlay(stone)) continue;
    const before = state.preShot?.find((p) => p.id === stone.id);
    if (shotNumber <= 4 && before?.guard && stone.team !== delivered?.team) removedGuards.push(before);
    removeStone(stone);
  }
  if (removedGuards.length && delivered && state.stones.includes(delivered)) {
    // Simplified free guard zone: restore the guard, remove the offender.
    for (const g of removedGuards) state.stones.push(makeStone(g.team, g.x, g.y));
    removeStone(delivered);
    state.message = 'Free guard zone! The guard is restored and the delivered stone is removed.';
  }
  state.activeStone = null;
  state.sweeping = false;
  sound.setSlideLevel(0);

  if (state.thrown.red >= STONES_PER_END && state.thrown.yellow >= STONES_PER_END) {
    finishEnd();
  } else {
    state.turn = otherTeam(state.turn);
    beginTurn();
    if (state.message.startsWith('Hogged') || state.message.startsWith('Free guard')) {
      // Keep the ruling visible through the next aim.
      const ruling = state.message;
      setTimeout(() => { if (state.phase === 'aim') state.message = 'Your throw, skip.'; }, 2600);
      state.message = ruling;
    }
  }
}

function removeStone(stone) {
  state.stones = state.stones.filter((s) => s !== stone);
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.scores.red[state.end - 1] = result.team === 'red' ? result.points : 0;
  state.scores.yellow[state.end - 1] = result.team === 'yellow' ? result.points : 0;
  if (result.team) {
    state.banner = `${TEAMS[result.team].name} scores ${result.points}!`;
    state.hammer = otherTeam(result.team); // scoring team throws first next end
    if (result.team === 'red') sound.score();
  } else {
    state.banner = 'Blank end — hammer stays.';
    // Blank end: hammer is retained, nothing changes.
  }
  state.message = state.banner;
  state.hint = '';
  if (state.end >= ENDS_TOTAL) {
    state.phase = 'game-over';
    state.timer = 2.2;
  } else {
    state.phase = 'end-over';
    state.timer = 3.0;
  }
}

function finishGame() {
  const red = state.scores.red.reduce((a, b) => a + (b || 0), 0);
  const yellow = state.scores.yellow.reduce((a, b) => a + (b || 0), 0);
  state.banner = red === yellow ? `Tied ${red}–${yellow}. Honours even!`
    : red > yellow ? `Red wins ${red}–${yellow}!` : `Yellow wins ${yellow}–${red}.`;
  state.message = state.banner;
  state.hint = 'Press R or the Restart button to play again.';
  if (red > yellow) sound.score();
}

// ---- input handlers ---------------------------------------------------------
const input = new Input(canvas, {
  onAim(x, y) {
    sound.unlock();
    if (state.phase !== 'aim' && state.phase !== 'charging') return;
    const angle = Math.atan2(y - SHEET.centerY, Math.max(60, x - SHEET.hackX));
    state.aimAngle = Math.max(-0.17, Math.min(0.17, angle));
    updatePreview();
  },
  onPress() {
    sound.unlock();
    if (state.phase === 'aim') {
      state.phase = 'charging';
      state.power = 0; state.chargeDir = 1;
    }
  },
  onRelease() {
    if (state.phase === 'charging') {
      deliver('red', state.aimAngle, Math.max(0.06, state.power), state.curl);
    }
  },
  onFlipCurl() {
    if (state.phase === 'aim' || state.phase === 'charging') {
      state.curl *= -1;
      updatePreview();
    }
  },
  onNudgeAim(delta) {
    if (state.phase === 'aim') {
      state.aimAngle = Math.max(-0.17, Math.min(0.17, state.aimAngle + delta));
      updatePreview();
    }
  },
  onNudgePower(delta) {
    if (state.phase === 'aim') {
      state.power = Math.max(0.05, Math.min(1, state.power + delta));
      updatePreview();
    }
  },
  onThrowKey() {
    sound.unlock();
    if (state.phase === 'aim') deliver('red', state.aimAngle, state.power, state.curl);
  },
  onMute() { toggleMute(); },
  onRestart() { if (!shotMode) resetGame(); },
});

function toggleMute() {
  sound.unlock();
  state.muted = sound.toggleMute();
  document.getElementById('soundBtn').textContent = state.muted ? 'Sound: off' : 'Sound: on';
}
document.getElementById('restartBtn').addEventListener('click', () => { if (!shotMode) resetGame(); });
document.getElementById('soundBtn').addEventListener('click', toggleMute);
document.getElementById('curlBtn').addEventListener('click', () => {
  if (state.phase === 'aim' || state.phase === 'charging') { state.curl *= -1; updatePreview(); }
});

// ---- main loop --------------------------------------------------------------
let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt, now);
  drawScene(ctx, state, now);
  requestAnimationFrame(frame);
}

function update(dt, now) {
  // Brush marks fade slowly.
  for (const mark of state.brushMarks) mark.life -= dt;
  state.brushMarks = state.brushMarks.filter((m) => m.life > 0);

  if (state.phase === 'charging') {
    state.power += state.chargeDir * dt / 1.5;
    if (state.power >= 1) { state.power = 1; state.chargeDir = -1; }
    if (state.power <= 0) { state.power = 0; state.chargeDir = 1; }
    updatePreview();
  } else if (state.phase === 'ai-think') {
    state.timer -= dt;
    if (state.timer <= 0) {
      state.aiPlan = chooseAiShot(state);
      state.curl = state.aiPlan.curl;
      deliver('yellow', state.aiPlan.angle, state.aiPlan.power, state.aiPlan.curl, state.aiPlan.label + '…');
    }
  } else if (state.phase === 'sliding') {
    const stone = state.activeStone;
    const playerSweeping = stone?.team === 'red' && (input.spaceDown || input.mouse.down);
    const aiSweeping = stone?.team === 'yellow' && state.aiPlan?.sweep &&
      stone.x > SHEET.hogX - 160 && speedOf(stone) < 230;
    state.sweeping = Boolean(stone?.moving && (playerSweeping || aiSweeping));
    if (state.sweeping) {
      addBrushMark(stone, now);
      sound.sweep();
    }
    const stillMoving = stepStones(state.stones, dt, {
      sweepingId: state.sweeping ? stone.id : null,
      onCollide: (a, b, impact) => sound.collide(impact),
    });
    sound.setSlideLevel(stone ? speedOf(stone) : 0);
    if (!stillMoving) finishShot();
  } else if (state.phase === 'end-over') {
    state.timer -= dt;
    if (state.timer <= 0) { state.end++; startEnd(); }
  } else if (state.phase === 'game-over' && state.timer > 0) {
    state.timer -= dt;
    if (state.timer <= 0) finishGame();
  }
}

function addBrushMark(stone, now) {
  const speed = speedOf(stone) || 1;
  const ux = stone.vx / speed, uy = stone.vy / speed;
  const wiggle = Math.sin(now / 55) * 16;
  state.brushMarks.push({
    x: stone.x + ux * (STONE_R + 22) - uy * wiggle,
    y: stone.y + uy * (STONE_R + 22) + ux * wiggle,
    angle: Math.atan2(uy, ux),
    life: 5,
  });
  if (state.brushMarks.length > 240) state.brushMarks.splice(0, state.brushMarks.length - 240);
}

// ---- screenshot presets (?shot=cover|sweep|score) ---------------------------
// Deterministic demo scenes rendered by the game's own code, so screenshots
// show real gameplay: stones in the house, brush marks, full scoreboard.
function setupShot(kind) {
  state.phase = 'shot';
  state.end = kind === 'score' ? 4 : 3;
  state.scores = kind === 'score'
    ? { red: [2, 0, 1, 3], yellow: [0, 1, 2, 0] }
    : { red: [2, 0], yellow: [0, 1] };
  state.hammer = 'red';
  state.turn = 'red';
  state.thrown = kind === 'score' ? { red: 8, yellow: 8 } : { red: 5, yellow: 5 };
  state.curl = 1;
  const put = (team, x, y, curl = 1) => state.stones.push(makeStone(team, x, y, 0, 0, curl));
  if (kind === 'cover') {
    put('red', 1028, 388); put('yellow', 1002, 452, -1); put('red', 1078, 442);
    put('yellow', 1092, 356, -1); put('red', 822, 348); put('yellow', 884, 472, -1);
    const sliding = makeStone('red', 648, 432, 210, -14, 1);
    state.stones.push(sliding);
    state.activeStone = sliding;
    state.sweeping = true;
    brushTrail(430, 452, 640, 434);
    state.message = 'End 3 — Red draws for shot stone';
    state.hint = 'Hold Space to sweep: farther, straighter.';
    state.power = 0.42;
  } else if (kind === 'sweep') {
    // Deliberately unlike cover: earlier end, different score and stone
    // count, the sliding stone already at the edge of the house, and a
    // long brush trail running most of the sheet behind it.
    state.end = 2;
    state.scores = { red: [0], yellow: [2] };
    state.hammer = 'yellow';
    state.thrown = { red: 7, yellow: 6 };
    put('yellow', 1036, 396, -1); put('red', 1076, 448); put('yellow', 990, 470, -1);
    put('red', 846, 330); put('yellow', 902, 486, -1);
    const sliding = makeStone('red', 958, 398, 185, -6, 1);
    state.stones.push(sliding);
    state.activeStone = sliding;
    state.sweeping = true;
    brushTrail(300, 446, 950, 400);
    state.banner = 'SWEEP! SWEEP! HARD!';
    state.message = 'End 2 — sweeping straightens the line and adds distance';
    state.hint = 'Brush marks show where the brooms have been.';
    state.power = 0.46;
  } else { // score
    put('red', 1032, 394); put('red', 1064, 430); put('red', 1006, 438);
    put('yellow', 1096, 372, -1); put('yellow', 982, 356, -1); put('red', 828, 352);
    state.banner = 'Red scores 3 — Red wins 6–3!';
    state.message = 'Final end counted: three Red stones closer than Yellow’s best';
    state.hint = 'The gold ring marks shot stone, closest to the button.';
    state.power = 0;
  }
}

function brushTrail(x0, y0, x1, y1) {
  // Keep mark density roughly constant however long the trail is.
  const steps = Math.max(26, Math.round(Math.hypot(x1 - x0, y1 - y0) / 18));
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    state.brushMarks.push({
      x: x0 + (x1 - x0) * t,
      y: y0 + (y1 - y0) * t + Math.sin(i * 1.7) * 13,
      angle: Math.atan2(y1 - y0, x1 - x0),
      life: 4 + t * 3,
    });
  }
}

if (shotMode) setupShot(shotMode);
else resetGame();
requestAnimationFrame(frame);

// ---- screenshot export (?shot=cover|sweep|score&export=1) -------------------
// After the preset scene has rendered for ~800ms, download the 1280x800
// canvas as a PNG so demo screenshots come from the game's own renderer.
const SHOT_EXPORT_FILES = {
  cover: '1-cover.png',
  sweep: '2-sweeping.png',
  score: '3-scoreboard.png',
};
if (params.get('export') === '1' && SHOT_EXPORT_FILES[shotMode]) {
  setTimeout(() => {
    // Also show the PNG in the page so it can be downloaded directly from
    // the browser even if the automatic download is blocked.
    const img = document.createElement('img');
    img.id = 'shot-export';
    img.alt = SHOT_EXPORT_FILES[shotMode];
    img.src = canvas.toDataURL('image/png');
    canvas.after(img);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = SHOT_EXPORT_FILES[shotMode];
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  }, 800);
}
