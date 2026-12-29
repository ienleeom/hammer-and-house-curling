// render.js — all canvas drawing for Hammer & House: the sheet, house,
// stones, brush marks, trajectory preview, scoreboard and control strip.
// The renderer only reads game state; main.js owns the rules.

import { VIEW, SHEET, STONE_R, TEAMS, ENDS_TOTAL, STONES_PER_END } from './config.js';
import { inHouse, distToButton } from './physics.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export function drawScene(ctx, state, now) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawBackdrop(ctx);
  drawScoreboard(ctx, state);
  drawSheet(ctx);
  drawBrushMarks(ctx, state);
  if (state.phase === 'aim' || state.phase === 'charging') drawPreview(ctx, state);
  drawStones(ctx, state);
  if (state.sweeping && state.activeStone) drawBroom(ctx, state, now);
  drawControlStrip(ctx, state, now);
  if (state.banner) drawBanner(ctx, state.banner);
}

function drawBackdrop(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, '#0d2138'); g.addColorStop(0.55, '#12304f'); g.addColorStop(1, '#0a1a2c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

// ---- scoreboard (top strip) ---------------------------------------------
function drawScoreboard(ctx, state) {
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 34px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('HAMMER & HOUSE', 36, 42);
  ctx.font = `600 15px ${FONT}`;
  ctx.fillStyle = '#9fc3e8';
  ctx.fillText('Top-down curling · you are Red · 4 ends · 8 stones each', 38, 74);

  // Ends table: one column per end plus total.
  const tableX = 470, colW = 62, rowH = 34, topY = 22;
  ctx.font = `700 14px ${FONT}`;
  ctx.textAlign = 'center';
  for (let e = 0; e < ENDS_TOTAL; e++) {
    const x = tableX + colW * (e + 1);
    ctx.fillStyle = e + 1 === state.end ? '#ffd166' : '#9fc3e8';
    ctx.fillText(`END ${e + 1}`, x + colW / 2, topY + 8);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillText('TOTAL', tableX + colW * (ENDS_TOTAL + 1) + colW / 2, topY + 8);

  for (const [row, team] of ['red', 'yellow'].entries()) {
    const y = topY + 30 + row * rowH;
    const isTurn = state.turn === team && state.phase !== 'game-over';
    ctx.fillStyle = isTurn ? 'rgba(255,209,102,0.16)' : 'rgba(255,255,255,0.05)';
    roundRect(ctx, tableX - 6, y - rowH / 2 + 3, colW * (ENDS_TOTAL + 2) + 12, rowH - 4, 8);
    ctx.fill();
    // Team dot + name + hammer marker.
    ctx.beginPath(); ctx.arc(tableX + 16, y, 10, 0, Math.PI * 2);
    ctx.fillStyle = TEAMS[team].handle; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 17px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(TEAMS[team].name.toUpperCase(), tableX + 34, y);
    if (state.hammer === team) {
      ctx.font = `800 12px ${FONT}`;
      ctx.fillStyle = '#ffd166';
      ctx.fillText('HAMMER', tableX + 34, y + 15);
    }
    ctx.textAlign = 'center';
    ctx.font = `800 20px ${FONT}`;
    let total = 0;
    for (let e = 0; e < ENDS_TOTAL; e++) {
      const v = state.scores[team][e];
      if (v != null) total += v;
      ctx.fillStyle = v == null ? 'rgba(255,255,255,0.35)' : '#ffffff';
      ctx.fillText(v == null ? '·' : String(v), tableX + colW * (e + 1) + colW / 2, y);
    }
    ctx.fillStyle = '#ffd166';
    ctx.font = `900 24px ${FONT}`;
    ctx.fillText(String(total), tableX + colW * (ENDS_TOTAL + 1) + colW / 2, y);
  }

  // Right-hand status: end, stone count, who throws.
  const sx = 1120;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fc3e8';
  ctx.font = `700 14px ${FONT}`;
  ctx.fillText(`END ${Math.min(state.end, ENDS_TOTAL)} OF ${ENDS_TOTAL}`, sx, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 19px ${FONT}`;
  const thrownTotal = state.thrown.red + state.thrown.yellow;
  ctx.fillText(state.phase === 'game-over' ? 'GAME OVER' : `STONE ${Math.min(thrownTotal + 1, 16)} / 16`, sx, 62);
  ctx.font = `700 15px ${FONT}`;
  ctx.fillStyle = TEAMS[state.turn].light;
  ctx.fillText(state.phase === 'game-over' ? '' : `${TEAMS[state.turn].name} to throw`, sx, 88);
  drawStonesRemaining(ctx, state, sx, 118);
}

function drawStonesRemaining(ctx, state, cx, y) {
  for (const [row, team] of ['red', 'yellow'].entries()) {
    const left = STONES_PER_END - state.thrown[team];
    for (let i = 0; i < STONES_PER_END; i++) {
      const x = cx - 84 + i * 24;
      ctx.beginPath(); ctx.arc(x, y + row * 22, 8, 0, Math.PI * 2);
      ctx.fillStyle = i < left ? TEAMS[team].handle : 'rgba(255,255,255,0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1; ctx.stroke();
    }
  }
}

// ---- the sheet ------------------------------------------------------------
function drawSheet(ctx) {
  const { left, right, top, bottom } = SHEET;
  // Boards around the ice.
  ctx.fillStyle = '#5b3a22';
  roundRect(ctx, left - 14, top - 14, right - left + 28, bottom - top + 28, 18); ctx.fill();
  ctx.fillStyle = '#7a4e2c';
  roundRect(ctx, left - 8, top - 8, right - left + 16, bottom - top + 16, 14); ctx.fill();
  // Ice with a soft sheen and faint skate scratches.
  const ice = ctx.createLinearGradient(left, top, right, bottom);
  ice.addColorStop(0, '#eef6fc'); ice.addColorStop(0.5, '#dceef9'); ice.addColorStop(1, '#cfe6f5');
  ctx.fillStyle = ice;
  roundRect(ctx, left, top, right - left, bottom - top, 10); ctx.fill();
  ctx.save();
  roundRect(ctx, left, top, right - left, bottom - top, 10); ctx.clip();
  ctx.strokeStyle = 'rgba(140,180,215,0.20)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 46; i++) {
    const y = top + ((i * 67) % (bottom - top));
    const x = left + ((i * 173) % (right - left - 220));
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 120 + (i % 5) * 26, y + (i % 3) - 1); ctx.stroke();
  }
  drawHouse(ctx);
  drawLines(ctx);
  ctx.restore();
}

function drawHouse(ctx) {
  const { button, rings } = SHEET;
  const colours = ['#2e6fb7', '#ffffff', '#d7263d', '#ffffff'];
  rings.forEach((r, i) => {
    ctx.beginPath(); ctx.arc(button.x, button.y, r, 0, Math.PI * 2);
    ctx.fillStyle = colours[i]; ctx.fill();
    ctx.strokeStyle = 'rgba(20,50,80,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  });
  ctx.beginPath(); ctx.arc(button.x, button.y, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#12304f'; ctx.fill();
}

function drawLines(ctx) {
  const line = (x, colour, width, label, labelY) => {
    ctx.strokeStyle = colour; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x, SHEET.top + 6); ctx.lineTo(x, SHEET.bottom - 6); ctx.stroke();
    if (label) {
      ctx.fillStyle = 'rgba(18,48,79,0.75)';
      ctx.font = `800 13px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText(label, x, labelY);
    }
  };
  // Side lines and centre line.
  ctx.strokeStyle = 'rgba(18,48,79,0.55)'; ctx.lineWidth = 2.5;
  for (const y of [SHEET.sideTop, SHEET.sideBottom]) {
    ctx.beginPath(); ctx.moveTo(SHEET.left + 8, y); ctx.lineTo(SHEET.right - 8, y); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(18,48,79,0.30)'; ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath(); ctx.moveTo(SHEET.left + 8, SHEET.centerY); ctx.lineTo(SHEET.right - 8, SHEET.centerY); ctx.stroke();
  ctx.setLineDash([]);
  line(SHEET.hogX, '#d7263d', 5, 'HOG LINE', SHEET.top + 24);
  line(SHEET.teeX, 'rgba(18,48,79,0.55)', 2.5, 'TEE', SHEET.top + 24);
  line(SHEET.backX, 'rgba(18,48,79,0.55)', 2.5, 'BACK LINE', SHEET.top + 24);
  // Hack: two footholds at the delivery end.
  ctx.fillStyle = '#33475c';
  roundRect(ctx, SHEET.hackX - 26, SHEET.centerY - 30, 34, 14, 4); ctx.fill();
  roundRect(ctx, SHEET.hackX - 26, SHEET.centerY + 16, 34, 14, 4); ctx.fill();
  ctx.fillStyle = 'rgba(18,48,79,0.75)';
  ctx.font = `800 13px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText('HACK', SHEET.hackX - 8, SHEET.centerY - 48);
  ctx.fillText('HOUSE', SHEET.button.x, SHEET.button.y + SHEET.houseR + 26);
}

// ---- stones, brush marks, broom -------------------------------------------
function drawStones(ctx, state) {
  const counting = state.stones.filter(inHouse)
    .sort((a, b) => distToButton(a) - distToButton(b));
  const shotStone = counting[0];
  for (const stone of state.stones) drawStone(ctx, stone, stone === shotStone);
  // The stone about to be delivered sits in the hack while aiming.
  if ((state.phase === 'aim' || state.phase === 'charging') && state.turn === 'red') {
    drawStone(ctx, { team: 'red', x: SHEET.hackX, y: SHEET.centerY, curl: state.curl }, false);
  }
}

function drawStone(ctx, stone, isShot) {
  const team = TEAMS[stone.team];
  ctx.beginPath();
  ctx.ellipse(stone.x + 3, stone.y + 5, STONE_R, STONE_R * 0.82, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10,35,60,0.28)'; ctx.fill();
  const body = ctx.createRadialGradient(stone.x - 5, stone.y - 6, 3, stone.x, stone.y, STONE_R + 2);
  body.addColorStop(0, '#f4f7fa'); body.addColorStop(0.65, '#b9c6d2'); body.addColorStop(1, '#7e93a6');
  ctx.beginPath(); ctx.arc(stone.x, stone.y, STONE_R, 0, Math.PI * 2);
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(30,55,80,0.65)'; ctx.lineWidth = 1.5; ctx.stroke();
  // Coloured handle band and grip, rotated to show the chosen handle.
  ctx.beginPath(); ctx.arc(stone.x, stone.y, STONE_R * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = team.handle; ctx.fill();
  ctx.strokeStyle = team.dark; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.save();
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.curl > 0 ? 0.5 : -0.5);
  ctx.fillStyle = team.dark;
  roundRect(ctx, -STONE_R * 0.52, -3.2, STONE_R * 1.04, 6.4, 3); ctx.fill();
  ctx.restore();
  if (isShot) {
    ctx.beginPath(); ctx.arc(stone.x, stone.y, STONE_R + 6, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; ctx.setLineDash([6, 5]); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawBrushMarks(ctx, state) {
  for (const mark of state.brushMarks) {
    const alpha = Math.min(0.5, mark.life * 0.22);
    ctx.save();
    ctx.translate(mark.x, mark.y);
    ctx.rotate(mark.angle);
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.beginPath(); ctx.ellipse(0, 0, 26, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(120,170,210,${alpha})`;
    ctx.lineWidth = 1;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(-22, i * 3.4); ctx.lineTo(22, i * 3.4); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawBroom(ctx, state, now) {
  const s = state.activeStone;
  const speed = Math.hypot(s.vx, s.vy) || 1;
  const ux = s.vx / speed, uy = s.vy / speed;
  const wiggle = Math.sin(now / 55) * 16;
  const bx = s.x + ux * (STONE_R + 24) - uy * wiggle;
  const by = s.y + uy * (STONE_R + 24) + ux * wiggle;
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - ux * 58 - uy * 22, by - uy * 58 + ux * 22); ctx.stroke();
  ctx.save();
  ctx.translate(bx, by); ctx.rotate(Math.atan2(uy, ux));
  ctx.fillStyle = '#e8b13c';
  roundRect(ctx, -7, -24, 14, 48, 5); ctx.fill();
  ctx.strokeStyle = '#9a7200'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 21px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText('SWEEP!', bx, by - 44);
}

// ---- aim preview ------------------------------------------------------------
function drawPreview(ctx, state) {
  if (!state.preview || state.preview.length < 2) return;
  ctx.strokeStyle = 'rgba(215,38,61,0.75)';
  ctx.lineWidth = 3; ctx.setLineDash([2, 11]); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(state.preview[0].x, state.preview[0].y);
  for (const p of state.preview.slice(1)) ctx.lineTo(p.x, p.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const end = state.preview[state.preview.length - 1];
  ctx.beginPath(); ctx.arc(end.x, end.y, STONE_R, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(215,38,61,0.8)'; ctx.lineWidth = 2.5; ctx.stroke();
}

// ---- bottom control strip ---------------------------------------------------
function drawControlStrip(ctx, state, now) {
  const y = 676;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 21px ${FONT}`;
  ctx.fillText(state.message || '', 36, y);
  ctx.font = `600 15px ${FONT}`;
  ctx.fillStyle = '#9fc3e8';
  ctx.fillText(state.hint || '', 36, y + 32);
  ctx.fillText('Mouse aim · hold & release = power · Q/E handle · hold Space/mouse to sweep · M mute · R restart', 36, y + 60);

  // Power meter with draw / take-out zones marked.
  const barX = 760, barY = y - 16, barW = 300, barH = 22;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  roundRect(ctx, barX, barY, barW, barH, 8); ctx.fill();
  const power = state.phase === 'charging' || state.phase === 'aim' ? state.power : 0;
  const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  grad.addColorStop(0, '#37b24d'); grad.addColorStop(0.55, '#ffd166'); grad.addColorStop(1, '#d7263d');
  ctx.fillStyle = grad;
  if (power > 0.01) { roundRect(ctx, barX, barY, barW * power, barH, 8); ctx.fill(); }
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5;
  roundRect(ctx, barX, barY, barW, barH, 8); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = `800 13px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText('DRAW', barX + barW * 0.42, barY + barH + 14);
  ctx.fillText('TAKE-OUT', barX + barW * 0.82, barY + barH + 14);
  ctx.fillText(`POWER ${Math.round(power * 100)}%`, barX + barW / 2, barY - 14);

  // Handle (curl) indicator.
  const hx = 1130;
  ctx.beginPath(); ctx.arc(hx, y + 4, 27, 0, Math.PI * 2);
  ctx.fillStyle = TEAMS.red.handle; ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 24px ${FONT}`;
  ctx.fillText(state.curl > 0 ? '↻' : '↺', hx, y + 5);
  ctx.font = `700 13px ${FONT}`;
  ctx.fillStyle = '#9fc3e8';
  ctx.fillText(state.curl > 0 ? 'curls down' : 'curls up', hx, y + 48);
  if (state.muted) {
    ctx.fillStyle = '#ffd166'; ctx.font = `800 14px ${FONT}`;
    ctx.fillText('MUTED (M)', hx, y - 42);
  }
  void now;
}

function drawBanner(ctx, banner) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,24,42,0.72)';
  const w = Math.max(430, banner.length * 17);
  roundRect(ctx, VIEW.width / 2 - w / 2, 286, w, 64, 16); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 30px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(banner, VIEW.width / 2, 319);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
