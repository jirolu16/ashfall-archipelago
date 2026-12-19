// hud.js — lit cockpit instruments, heading/speed/altitude tapes, minimap and menus.
import { clamp, lerp, headingDeg, deg } from './math3d.js';
import { ISLANDS } from './archipelago.js';
import { MISSIONS } from './missions.js';

const INK = '#eaf6ff', AMBER = '#ffb84a', TEAL = '#3fd8c8', RED = '#ff5a4a', PANEL = 'rgba(8,20,34,0.72)';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = 'rgba(120,200,230,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(ctx, s, x, y, size, color = INK, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}

export function drawFlightHud(ctx, W, H, game) {
  const p = game.plane, m = game.mission;
  if (game.cameraMode === 'cockpit') {
    // 2D cockpit frame: pillars, header and glareshield with lit gauge dots.
    ctx.fillStyle = 'rgba(13,22,32,0.92)';
    ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, H * 0.34); ctx.lineTo(W * 0.055, H * 0.30);
    ctx.lineTo(W * 0.16, H); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W, H); ctx.lineTo(W, H * 0.34); ctx.lineTo(W * 0.945, H * 0.30);
    ctx.lineTo(W * 0.84, H); ctx.closePath(); ctx.fill();
    ctx.fillRect(0, 0, W, 10);
    ctx.beginPath(); ctx.moveTo(W * 0.16, H); ctx.lineTo(W * 0.30, H * 0.86);
    ctx.lineTo(W * 0.70, H * 0.86); ctx.lineTo(W * 0.84, H); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i === 3 ? AMBER : TEAL;
      ctx.beginPath(); ctx.arc(W * (0.38 + i * 0.04), H * 0.925, 7, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Heading tape across the top.
  const hdg = headingDeg(p.yaw);
  panel(ctx, W/2 - 240, 14, 480, 46);
  ctx.save(); ctx.beginPath(); ctx.rect(W/2 - 232, 16, 464, 42); ctx.clip();
  for (let d = -60; d <= 60; d += 5) {
    let val = Math.round((hdg + d) / 5) * 5;
    const x = W/2 + (val - hdg) * 3.6;
    const norm = ((val % 360) + 360) % 360;
    ctx.strokeStyle = 'rgba(234,246,255,0.75)'; ctx.lineWidth = norm % 30 === 0 ? 2.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(x, 22); ctx.lineTo(x, norm % 30 === 0 ? 36 : 30); ctx.stroke();
    if (norm % 30 === 0) {
      const label = norm === 0 ? 'N' : norm === 90 ? 'E' : norm === 180 ? 'S' : norm === 270 ? 'W' : String(norm / 10).padStart(2, '0');
      text(ctx, label, x, 48, 15, norm % 90 === 0 ? AMBER : INK, 'center', 700);
    }
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.moveTo(W/2 - 8, 12); ctx.lineTo(W/2 + 8, 12); ctx.lineTo(W/2, 24); ctx.fill();
  panel(ctx, W/2 + 252, 16, 76, 42);
  text(ctx, `${String(Math.round(hdg)).padStart(3, '0')}°`, W/2 + 290, 37, 21, AMBER, 'center', 800);

  // Speed tape (left) and altitude tape (right).
  drawTape(ctx, 26, H/2 - 170, p.speedKt, 'KT', 10, v => v % 20 === 0);
  drawTape(ctx, W - 106, H/2 - 170, p.altitudeFt, 'FT', 100, v => v % 200 === 0);
  text(ctx, 'V/S ' + (Math.round(p.verticalSpeed * 196.85 / 10) * 10), W - 66, H/2 + 188, 14, TEAL, 'center', 800);
  text(ctx, 'G ' + p.gForce.toFixed(1), 66, H/2 + 188, 14, TEAL, 'center', 800);

  // Artificial horizon, centre-bottom, with pitch ladder.
  const hx = W/2, hy = H - 106, hr = 60;
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.clip();
  ctx.translate(hx, hy); ctx.rotate(-p.roll);
  const pitchPx = clamp(deg(p.pitch) * 2.6, -hr, hr);
  ctx.fillStyle = '#2a7fc4'; ctx.fillRect(-hr * 1.6, -hr * 1.6 + pitchPx, hr * 3.2, hr * 1.6);
  ctx.fillStyle = '#8a5c33'; ctx.fillRect(-hr * 1.6, pitchPx, hr * 3.2, hr * 1.6);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-hr * 1.6, pitchPx); ctx.lineTo(hr * 1.6, pitchPx); ctx.stroke();
  ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  for (const a of [-20, -10, 10, 20]) {
    const y = pitchPx - a * 2.6, w = a % 20 === 0 ? 30 : 18;
    ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(w, y); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(120,200,230,0.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx - 44, hy); ctx.lineTo(hx - 14, hy); ctx.lineTo(hx - 14, hy + 9);
  ctx.moveTo(hx + 44, hy); ctx.lineTo(hx + 14, hy); ctx.lineTo(hx + 14, hy + 9);
  ctx.stroke(); ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(hx, hy, 4, 0, Math.PI * 2); ctx.fill();
  // Bank pointer.
  const bankA = -Math.PI/2 - p.roll;
  ctx.beginPath(); ctx.moveTo(hx + Math.cos(bankA) * (hr + 4), hy + Math.sin(bankA) * (hr + 4));
  ctx.lineTo(hx + Math.cos(bankA - 0.09) * (hr + 16), hy + Math.sin(bankA - 0.09) * (hr + 16));
  ctx.lineTo(hx + Math.cos(bankA + 0.09) * (hr + 16), hy + Math.sin(bankA + 0.09) * (hr + 16));
  ctx.fill();

  // Bottom-left: throttle, fuel, hull, flaps.
  panel(ctx, 26, H - 196, 236, 170);
  drawBar(ctx, 44, H - 162, 200, 'THROTTLE', p.throttle, AMBER, `${Math.round(p.throttle * 100)}%`);
  drawBar(ctx, 44, H - 118, 200, 'FUEL', p.fuel / 100, p.fuel < 22 ? RED : TEAL, `${Math.round(p.fuel)}%`);
  drawBar(ctx, 44, H - 74, 200, 'HULL', p.hull / 100, p.hull < 35 ? RED : '#7ee08a', `${Math.round(p.hull)}%`);
  text(ctx, p.flaps > 0 ? `FLAPS ${Math.round(p.flaps * 40)}°` : 'FLAPS UP', 44, H - 40, 14, p.flaps ? AMBER : 'rgba(234,246,255,0.55)');
  if (p.thermal > 1.5) text(ctx, `▲ ASH THERMAL +${p.thermal.toFixed(0)} m/s`, 150, H - 40, 14, AMBER, 'left', 800);

  // Mission card, top-left.
  panel(ctx, 26, 14, 352, m ? 118 : 78);
  if (m) {
    text(ctx, m.title.toUpperCase(), 44, 38, 19, AMBER, 'left', 800);
    text(ctx, game.objectiveText, 44, 66, game.objectiveText.length > 42 ? 13.5 : 16, INK);
    const t = game.missionTime;
    text(ctx, `TIME ${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}  PAR ${Math.floor(m.par/60)}:${String(m.par%60).padStart(2,'0')}`,
         44, 92, 15, t > m.par ? AMBER : TEAL, 'left', 700);
    text(ctx, `SCORE ${game.score}`, 44, 114, 15, INK, 'left', 700);
    if (game.combo > 1) text(ctx, `COMBO x${game.combo}`, 190, 114, 15, AMBER, 'left', 800);
  } else {
    text(ctx, 'FREE FLIGHT', 44, 40, 20, AMBER, 'left', 800);
    text(ctx, '9 islands · 4 volcanoes · land anywhere', 44, 68, 15, INK);
  }

  // Target marker projected by main (screen pos + distance), drawn as a diamond.
  if (game.targetScreen) {
    const { x, y, dist, label } = game.targetScreen;
    ctx.strokeStyle = AMBER; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x, y - 17); ctx.lineTo(x + 17, y); ctx.lineTo(x, y + 17); ctx.lineTo(x - 17, y);
    ctx.closePath(); ctx.stroke();
    text(ctx, `${label} ${(dist/1000).toFixed(1)} km`, x, y + 32, 15, AMBER, 'center', 800);
  }

  drawMinimap(ctx, W - 196, H - 196, 170, game);

  // Warnings centre-top.
  const warnings = [];
  if (p.stalled) warnings.push('STALL — NOSE DOWN, ADD POWER');
  if (p.fuel < 18 && p.fuel > 0) warnings.push('LOW FUEL');
  if (p.fuel <= 0) warnings.push('ENGINE OUT — GLIDE TO WATER');
  if (game.terrainWarning) warnings.push('TERRAIN — PULL UP');
  warnings.forEach((w, i) => {
    const blink = Math.floor(game.time * 3) % 2 === 0;
    panel(ctx, W/2 - 210, 74 + i * 44, 420, 38);
    text(ctx, w, W/2, 93 + i * 44, 18, blink ? RED : AMBER, 'center', 800);
  });

  // Score popups.
  for (const pop of game.popups) {
    const a = clamp(1 - pop.age / 1.6, 0, 1);
    ctx.globalAlpha = a;
    text(ctx, pop.text, W/2, H * 0.34 - pop.age * 46, 30, AMBER, 'center', 800);
    ctx.globalAlpha = 1;
  }
  if (game.message) {
    panel(ctx, W/2 - 330, H - 252, 660, 44);
    text(ctx, game.message, W/2, H - 230, 18, INK, 'center', 700);
  }
}

function drawTape(ctx, x, y, value, unit, step, labelled) {
  panel(ctx, x, y, 80, 340);
  ctx.save(); ctx.beginPath(); ctx.rect(x + 3, y + 3, 74, 334); ctx.clip();
  const range = step * 7;
  for (let v = Math.floor((value - range) / step) * step; v <= value + range; v += step) {
    if (v < 0) continue;
    const yy = y + 170 - (v - value) * (150 / range);
    ctx.strokeStyle = 'rgba(234,246,255,0.7)'; ctx.lineWidth = labelled(v) ? 2.2 : 1.1;
    ctx.beginPath(); ctx.moveTo(x + 8, yy); ctx.lineTo(x + (labelled(v) ? 26 : 18), yy); ctx.stroke();
    if (labelled(v)) text(ctx, String(v), x + 52, yy, 14, INK, 'center', 700);
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(10,26,44,0.92)';
  ctx.beginPath(); ctx.roundRect(x - 4, y + 146, 88, 48, 8); ctx.fill();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, String(Math.round(value)), x + 40, y + 164, 25, '#fff', 'center', 800);
  text(ctx, unit, x + 40, y + 184, 12, AMBER, 'center', 800);
}

function drawBar(ctx, x, y, w, label, frac, color, valueText) {
  text(ctx, label, x, y - 12, 12, TEAL, 'left', 700);
  text(ctx, valueText, x + w, y - 12, 13, INK, 'right', 700);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 13, 6); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(10, w * clamp(frac, 0, 1)), 13, 6); ctx.fill();
}

function drawMinimap(ctx, x, y, size, game) {
  panel(ctx, x, y, size, size, 16);
  const cx = x + size/2, cy = y + size/2, scale = size / 11500;
  ctx.save(); ctx.beginPath(); ctx.roundRect(x + 3, y + 3, size - 6, size - 6, 14); ctx.clip();
  ctx.fillStyle = 'rgba(13,64,96,0.85)'; ctx.fillRect(x, y, size, size);
  for (const isl of ISLANDS) {
    ctx.fillStyle = isl.volcano ? '#8a5a3a' : '#3f8a4d';
    ctx.beginPath(); ctx.arc(cx + isl.x * scale, cy + isl.z * scale, Math.max(4, isl.r * scale), 0, Math.PI * 2); ctx.fill();
    if (isl.volcano) { ctx.fillStyle = '#ff6a2a';
      ctx.beginPath(); ctx.arc(cx + isl.x * scale, cy + isl.z * scale, 3, 0, Math.PI * 2); ctx.fill(); }
  }
  for (let i = 0; i < game.rings.length; i++) {
    const r = game.rings[i];
    ctx.fillStyle = i < game.ringIndex ? 'rgba(63,216,200,0.35)' : i === game.ringIndex ? AMBER : 'rgba(234,246,255,0.75)';
    ctx.beginPath(); ctx.arc(cx + r.x * scale, cy + r.z * scale, i === game.ringIndex ? 5 : 3.4, 0, Math.PI * 2); ctx.fill();
  }
  if (game.target) {
    ctx.strokeStyle = AMBER; ctx.lineWidth = 2;
    const tx = cx + game.target.x * scale, ty = cy + game.target.z * scale;
    ctx.beginPath(); ctx.moveTo(tx - 7, ty); ctx.lineTo(tx + 7, ty); ctx.moveTo(tx, ty - 7); ctx.lineTo(tx, ty + 7); ctx.stroke();
  }
  // Own ship triangle rotated to heading (map north = -z).
  const p = game.plane, px = cx + p.pos[0] * scale, py = cy + p.pos[2] * scale;
  ctx.save(); ctx.translate(px, py); ctx.rotate(-p.yaw);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = AMBER; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6, 7); ctx.closePath();
  ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.restore();
  text(ctx, 'N', cx, y + 14, 13, AMBER, 'center', 800);
}

export function drawTitle(ctx, W, H, game) {
  const grad = ctx.createLinearGradient(0, H * 0.42, 0, H);
  grad.addColorStop(0, 'rgba(6,16,30,0)'); grad.addColorStop(1, 'rgba(6,16,30,0.82)');
  ctx.fillStyle = grad; ctx.fillRect(0, H * 0.42, W, H * 0.58);
  text(ctx, 'ASHFALL ARCHIPELAGO', W/2, H * 0.60, 76, '#fff', 'center', 900);
  text(ctx, 'VOLCANO MAIL · SEAPLANE SORTIES', W/2, H * 0.60 + 58, 25, AMBER, 'center', 800);
  text(ctx, '9 volcanic islands · 8 sorties · 42 sky rings · ash thermals · storm fronts', W/2, H * 0.60 + 98, 20, INK, 'center', 600);
  const blink = Math.floor(game.time * 1.6) % 2 === 0;
  if (blink) text(ctx, 'PRESS ENTER — CHOOSE YOUR SORTIE', W/2, H * 0.60 + 152, 24, '#fff', 'center', 800);
  text(ctx, '↑↓ pitch · ←→ bank · W/S throttle · A/D rudder · SPACE drop/photo · F flaps · C camera · hold mouse to steer',
       W/2, H - 42, 16, 'rgba(234,246,255,0.85)', 'center', 600);
  if (game.totalPay > 0) text(ctx, `MAIL EARNINGS SO FAR: $${game.totalPay}`, W/2, 44, 19, TEAL, 'center', 800);
}

export function drawMissionSelect(ctx, W, H, game) {
  ctx.fillStyle = 'rgba(6,16,30,0.55)'; ctx.fillRect(0, 0, W, H);
  text(ctx, 'CHOOSE YOUR SORTIE', W/2, 58, 42, '#fff', 'center', 900);
  text(ctx, '↑↓ select · ENTER fly · F free flight · ESC title', W/2, 98, 17, TEAL, 'center', 700);
  // Chart on the left.
  const chartX = W * 0.06, chartY = 132, chartS = Math.min(W * 0.4, H - 200);
  panel(ctx, chartX, chartY, chartS, chartS, 18);
  const cx = chartX + chartS/2, cy = chartY + chartS/2, scale = chartS / 11500;
  ctx.save(); ctx.beginPath(); ctx.roundRect(chartX + 3, chartY + 3, chartS - 6, chartS - 6, 16); ctx.clip();
  ctx.fillStyle = 'rgba(13,64,96,0.9)'; ctx.fillRect(chartX, chartY, chartS, chartS);
  for (const isl of ISLANDS) {
    ctx.fillStyle = isl.volcano ? '#8a5a3a' : '#3f8a4d';
    ctx.beginPath(); ctx.arc(cx + isl.x * scale, cy + isl.z * scale, isl.r * scale, 0, Math.PI * 2); ctx.fill();
    if (isl.volcano) { ctx.fillStyle = '#ff6a2a';
      ctx.beginPath(); ctx.arc(cx + isl.x * scale, cy + isl.z * scale, 5, 0, Math.PI * 2); ctx.fill(); }
    text(ctx, isl.name, cx + isl.x * scale, cy + isl.z * scale + isl.r * scale + 12, 13, INK, 'center', 700);
  }
  const sel = MISSIONS[game.selectedMission];
  const a = ISLANDS[sel.from], b = ISLANDS[sel.to];
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3; ctx.setLineDash([9, 7]);
  ctx.beginPath(); ctx.moveTo(cx + a.x * scale, cy + a.z * scale);
  ctx.quadraticCurveTo(cx + (a.x+b.x)/2 * scale, cy + (a.z+b.z)/2 * scale - 40, cx + b.x * scale, cy + b.z * scale);
  ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
  // Sortie list on the right.
  const listX = W * 0.52, listW = W * 0.43;
  MISSIONS.forEach((m, i) => {
    const y = 132 + i * 60;
    const isSel = i === game.selectedMission;
    if (isSel) { ctx.fillStyle = 'rgba(255,184,74,0.2)';
      ctx.beginPath(); ctx.roundRect(listX - 12, y - 6, listW + 24, 60, 12); ctx.fill();
      ctx.strokeStyle = AMBER; ctx.lineWidth = 2; ctx.stroke(); }
    const done = game.completed[m.id];
    text(ctx, `${i + 1}. ${m.title}`, listX, y + 14, 21, isSel ? '#fff' : INK, 'left', 800);
    text(ctx, `${ISLANDS[m.from].name} → ${ISLANDS[m.to].name} · ${m.time} · $${m.pay}${done ? ` · ★${done}` : ''}`,
         listX, y + 40, 15, isSel ? AMBER : 'rgba(234,246,255,0.7)', 'left', 600);
  });
  const selM = MISSIONS[game.selectedMission];
  panel(ctx, listX - 12, 132 + 8 * 60 + 4, listW + 24, 66);
  wrapText(ctx, selM.brief, listX + 4, 132 + 8 * 60 + 24, listW - 8, 15.5, INK);
}

function wrapText(ctx, s, x, y, maxW, size, color) {
  ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
  const words = s.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW) { text(ctx, line, x, yy, size, color); line = ''; yy += size + 5; }
    line += w + ' ';
  }
  if (line) text(ctx, line, x, yy, size, color);
}

export function drawDebrief(ctx, W, H, game) {
  ctx.fillStyle = 'rgba(6,16,30,0.62)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, W/2 - 330, H/2 - 250, 660, 500, 22);
  const d = game.debrief;
  text(ctx, d.title, W/2, H/2 - 196, 40, d.success ? AMBER : RED, 'center', 900);
  if (d.success) text(ctx, '★'.repeat(d.stars) + '☆'.repeat(3 - d.stars), W/2, H/2 - 140, 44, AMBER, 'center', 900);
  d.lines.forEach((line, i) => text(ctx, line, W/2, H/2 - 78 + i * 38, 21, INK, 'center', 600));
  text(ctx, 'ENTER — SORTIE BOARD      R — FLY IT AGAIN', W/2, H/2 + 196, 19, TEAL, 'center', 800);
}

export function drawPause(ctx, W, H) {
  ctx.fillStyle = 'rgba(6,16,30,0.6)'; ctx.fillRect(0, 0, W, H);
  text(ctx, 'PAUSED', W/2, H/2 - 90, 54, '#fff', 'center', 900);
  const lines = [
    '↑ / ↓  pitch        ← / →  bank', 'W / S  throttle     A / D  rudder',
    'SPACE  drop cargo / take photo', 'F flaps · B brake · C camera · M mute',
    'Hold mouse to steer · ESC resume · Q quit sortie',
  ];
  lines.forEach((l, i) => text(ctx, l, W/2, H/2 - 10 + i * 38, 20, INK, 'center', 600));
}
export { lerp };
