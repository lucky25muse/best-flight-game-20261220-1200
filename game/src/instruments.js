// Flight instruments and head-up display: a compact glowing cockpit panel with an attitude
// indicator, airspeed, altimeter, compass, throttle, fuel and hull, plus the HUD tapes, target
// marker, reticle and message pills drawn over the world.

import { PANEL, FLIGHT, COURSE, VIEW } from './config.js';
import { clamp, lerp, wrapAngle, fmtTime } from './random.js';
import { project, distance3, bearingTo } from './math3d.js';
import { rgb, mixColor } from './render.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function glowText(ctx, text, x, y, color, font, align = 'center', blur = 8, alpha = 1) {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = rgb(color, alpha);
  ctx.shadowColor = rgb(color, 0.85 * alpha);
  ctx.shadowBlur = blur;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawPill(ctx, text, x, y, color, size = 13, alpha = 1, bold = true) {
  ctx.save();
  ctx.font = `${bold ? '700' : '600'} ${size}px "Consolas", "Menlo", "Courier New", monospace`;
  const tw = ctx.measureText(text).width;
  const w = tw + 22;
  const h = size + 13;
  const bx = clamp(x - w / 2, 8, ctx.canvas.width - w - 8);
  const by = y - h / 2;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(8, 14, 22, 0.78)';
  ctx.strokeStyle = rgb(color, 0.65);
  ctx.lineWidth = 1.2;
  roundRectPath(ctx, bx, by, w, h, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = rgb(color, 0.98);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + w / 2, by + h / 2 + 0.5);
  ctx.restore();
}

function drawCompassTape(ctx, W, state, cam) {
  const cx = W / 2;
  const y = 40;
  const w = 460;
  const h = 44;
  ctx.save();
  ctx.fillStyle = 'rgba(8, 14, 22, 0.58)';
  ctx.strokeStyle = 'rgba(255, 196, 108, 0.3)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, cx - w / 2, y - h / 2, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(cx - w / 2 + 8, y - h / 2 + 2, w - 16, h - 4);
  ctx.clip();
  const headingDeg = ((state.psi / DEG) % 360 + 360) % 360;
  const pxPerDeg = 3.6;
  const cardinals = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  const base = Math.floor((headingDeg - 90) / 5) * 5;
  for (let d = base; d <= headingDeg + 90; d += 5) {
    const dd = ((d % 360) + 360) % 360;
    const x = cx + (d - headingDeg) * pxPerDeg;
    if (x < cx - w / 2 + 4 || x > cx + w / 2 - 4) continue;
    const major = dd % 15 === 0;
    ctx.strokeStyle = `rgba(255, 206, 126, ${major ? 0.8 : 0.4})`;
    ctx.lineWidth = major ? 1.6 : 1;
    ctx.beginPath();
    ctx.moveTo(x, y + h / 2 - 6);
    ctx.lineTo(x, y + h / 2 - (major ? 15 : 10));
    ctx.stroke();
    if (dd % 45 === 0) {
      glowText(ctx, cardinals[dd], x, y - 2, dd === 0 ? [255, 190, 96] : [236, 224, 198], '700 13px "Consolas", monospace', 'center', 6, 0.95);
    } else if (major) {
      glowText(ctx, String(dd), x, y - 3, [196, 176, 140], '600 9px "Consolas", monospace', 'center', 0, 0.8);
    }
  }
  ctx.restore();
  // Centre caret and heading readout.
  ctx.beginPath();
  ctx.moveTo(cx, y + h / 2 + 9);
  ctx.lineTo(cx - 6, y + h / 2 + 1);
  ctx.lineTo(cx + 6, y + h / 2 + 1);
  ctx.closePath();
  ctx.fillStyle = rgb(PANEL.ink, 0.98);
  ctx.fill();
  glowText(ctx, `HDG ${String(Math.round(headingDeg) % 360).padStart(3, '0')}°`, cx, y + h / 2 + 24, PANEL.ink, '700 13px "Consolas", monospace', 'center', 7);
}

function drawSideTape(ctx, x, y, w, h, state, opts) {
  const { label, big, unit, sub, color, side } = opts;
  ctx.save();
  ctx.fillStyle = 'rgba(8, 14, 22, 0.56)';
  ctx.strokeStyle = rgb(color, 0.32);
  ctx.lineWidth = 1;
  roundRectPath(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  glowText(ctx, label, x + w / 2, y + 16, PANEL.label, '700 10px "Consolas", monospace', 'center', 0, 0.9);
  glowText(ctx, big, x + w / 2, y + h * 0.46, color, '700 34px "Consolas", monospace', 'center', 12);
  glowText(ctx, unit, x + w / 2, y + h * 0.63, PANEL.label, '700 11px "Consolas", monospace', 'center', 0, 0.9);
  if (sub) glowText(ctx, sub, x + w / 2, y + h * 0.82, color, '700 12px "Consolas", monospace', 'center', 5, 0.92);
  // Small moving tape ticks along the inner side.
  const tapeX = side === 'left' ? x + w - 4 : x + 4;
  ctx.strokeStyle = rgb(color, 0.4);
  ctx.lineWidth = 1.4;
  for (let i = -3; i <= 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(tapeX - (side === 'left' ? 8 : -8), y + h / 2 + i * 15);
    ctx.lineTo(tapeX, y + h / 2 + i * 15);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTargetMarker(ctx, W, H, state, cam) {
  const t = state.target;
  const dist = distance3(state.pos, t);
  const pp = project(cam, t);
  const isRunway = state.targetKind === 'runway';
  const color = isRunway ? [112, 238, 198] : [255, 208, 110];
  const label = isRunway
    ? `RUNWAY 36 · ${(dist / 1000).toFixed(2)} km`
    : `BEACON ${state.nextRing + 1}/${state.rings.length} · ${Math.round(dist)} m`;
  const onScreen = !pp.behind && pp.x > 60 && pp.x < W - 60 && pp.y > 110 && pp.y < H - 190;
  if (onScreen) {
    ctx.save();
    ctx.strokeStyle = rgb(color, 0.95);
    ctx.fillStyle = rgb(color, 0.16);
    ctx.lineWidth = 2;
    ctx.shadowColor = rgb(color, 0.85);
    ctx.shadowBlur = 12;
    const s = 15;
    ctx.beginPath();
    ctx.moveTo(pp.x, pp.y - s);
    ctx.lineTo(pp.x + s, pp.y);
    ctx.lineTo(pp.x, pp.y + s);
    ctx.lineTo(pp.x - s, pp.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // Sit the readout under the ring's lower rim so it never covers the target itself.
    const ringPx = isRunway ? 0 : clamp((cam.focal * (state.target.radius || 17)) / Math.max(30, pp.z), 0, 150);
    drawPill(ctx, label, pp.x, pp.y + Math.max(36, ringPx + 18), color, 12);
  } else {
    const rel = wrapAngle(bearingTo(state.pos, t) - state.psi);
    const px = W / 2 + Math.sin(rel) * 230;
    const py = H * 0.42 - Math.cos(rel) * 175;
    ctx.save();
    ctx.translate(clamp(px, 70, W - 70), clamp(py, 120, H - 220));
    ctx.rotate(rel);
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(11, 8);
    ctx.lineTo(0, 3);
    ctx.lineTo(-11, 8);
    ctx.closePath();
    ctx.fillStyle = rgb(color, 0.95);
    ctx.shadowColor = rgb(color, 0.8);
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.restore();
    drawPill(ctx, label, clamp(px, 110, W - 110), clamp(py, 120, H - 220) + 30, color, 12);
  }
}

export function renderHUD(ctx, W, H, state, cam, view) {
  const airborne = state.phase === 'course' || state.phase === 'approach';
  const kt = Math.round(state.speed * 1.944);
  const ft = Math.round(state.pos.y * 3.281);
  const vs = Math.round(state.speed * Math.sin(state.pitch) * 196.85);

  // Top-left sortie block.
  ctx.save();
  ctx.fillStyle = 'rgba(8, 14, 22, 0.56)';
  ctx.strokeStyle = 'rgba(255, 196, 108, 0.26)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, 22, 16, 300, 52, 9);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  glowText(ctx, `SORTIE ${state.mission.number} · ${state.mission.name.toUpperCase()}`, 36, 33, PANEL.ink, '700 13px "Consolas", monospace', 'left', 5);
  glowText(ctx, `T+ ${fmtTime(state.time)}  ·  HULL ${Math.round(state.hull)}%`, 36, 53, PANEL.label, '600 11px "Consolas", monospace', 'left', 0, 0.9);

  // Top-right score block.
  ctx.save();
  ctx.fillStyle = 'rgba(8, 14, 22, 0.56)';
  ctx.strokeStyle = 'rgba(255, 196, 108, 0.26)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, W - 322, 16, 300, 52, 9);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  glowText(ctx, `SCORE ${String(state.score.beacons + (state.phase === 'takeoff' ? 0 : 0)).padStart(4, '0')}`, W - 36, 33, PANEL.ink, '700 15px "Consolas", monospace', 'right', 7);
  glowText(ctx, `BEACONS ${state.ringsPassed}/${state.rings.length}`, W - 36, 53, PANEL.inkCool, '600 11px "Consolas", monospace', 'right', 4, 0.92);

  drawCompassTape(ctx, W, state, cam);

  const lowFuel = state.fuel < 12;
  drawSideTape(ctx, 22, 130, 112, 142, state, {
    label: 'AIRSPEED',
    big: String(kt).padStart(3, '0'),
    unit: 'KNOTS',
    sub: `${Math.round(state.speed)} m/s`,
    color: PANEL.ink,
    side: 'left',
  });
  drawSideTape(ctx, W - 134, 130, 112, 142, state, {
    label: 'ALTITUDE',
    big: String(ft).padStart(4, '0'),
    unit: 'FEET',
    sub: `${vs >= 0 ? '▲' : '▼'} ${Math.abs(vs)} fpm`,
    color: lowFuel ? PANEL.inkRed : PANEL.ink,
    side: 'right',
  });

  // Reticle in the windscreen centre.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 222, 162, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(W / 2, H * 0.46, 13, 0, TAU);
  ctx.moveTo(W / 2 - 24, H * 0.46);
  ctx.lineTo(W / 2 - 13, H * 0.46);
  ctx.moveTo(W / 2 + 13, H * 0.46);
  ctx.lineTo(W / 2 + 24, H * 0.46);
  ctx.moveTo(W / 2, H * 0.46 - 24);
  ctx.lineTo(W / 2, H * 0.46 - 13);
  ctx.stroke();
  ctx.restore();

  if (airborne || state.phase === 'approach') drawTargetMarker(ctx, W, H, state, cam);

  // Messages.
  const baseMsgY = view === 'cockpit' ? H - 290 : H - 236;
  state.messages.forEach((m, i) => {
    const color = m.kind === 'good' ? PANEL.inkCool : m.kind === 'warn' ? [255, 150, 96] : PANEL.ink;
    drawPill(ctx, m.text, W / 2, baseMsgY - i * 34, color, 15);
  });

  // Warnings.
  const warnings = [];
  if (airborne && lowFuel) warnings.push(['LOW FUEL', [255, 120, 90]]);
  if (airborne && state.hull < 45) warnings.push(['HULL DAMAGE', [255, 110, 86]]);
  if (airborne && state.speed < 30) warnings.push(['STALL — ADD THROTTLE', [255, 190, 96]]);
  if (airborne && state.overstress) warnings.push(['OVERSPEED', [255, 150, 96]]);
  const blink = Math.sin(state.time * 9) > -0.2 ? 1 : 0.35;
  warnings.forEach(([text, color], i) => {
    drawPill(ctx, text, W / 2, baseMsgY - 44 - i * 36, color, 15, blink);
  });
}

function drawAttitude(ctx, cx, cy, r, state) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-state.roll);
  const pxPerRad = r * 1.05;
  const horizon = state.pitch * pxPerRad;
  const sky = ctx.createLinearGradient(0, horizon - r, 0, horizon);
  sky.addColorStop(0, 'rgb(32, 86, 138)');
  sky.addColorStop(1, 'rgb(96, 158, 196)');
  ctx.fillStyle = sky;
  ctx.fillRect(-r * 2, horizon - r * 3, r * 4, r * 3);
  const ground = ctx.createLinearGradient(0, horizon, 0, horizon + r);
  ground.addColorStop(0, 'rgb(160, 112, 70)');
  ground.addColorStop(1, 'rgb(96, 62, 40)');
  ctx.fillStyle = ground;
  ctx.fillRect(-r * 2, horizon, r * 4, r * 3);
  ctx.strokeStyle = 'rgba(255, 244, 224, 0.9)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-r * 1.6, horizon);
  ctx.lineTo(r * 1.6, horizon);
  ctx.stroke();
  // Pitch ladder every 10 degrees.
  ctx.strokeStyle = 'rgba(255, 246, 226, 0.55)';
  ctx.lineWidth = 1.1;
  ctx.font = '600 9px "Consolas", monospace';
  ctx.fillStyle = 'rgba(255, 246, 226, 0.7)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let d = -30; d <= 30; d += 10) {
    if (d === 0) continue;
    const y = horizon - (d * DEG) * pxPerRad;
    const w = d % 20 === 0 ? r * 0.46 : r * 0.28;
    ctx.beginPath();
    ctx.moveTo(-w, y);
    ctx.lineTo(-w * 0.35, y);
    ctx.moveTo(w * 0.35, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    ctx.fillText(String(Math.abs(d)), -w - 9, y);
    ctx.fillText(String(Math.abs(d)), w + 9, y);
  }
  ctx.restore();

  // Bezel, roll scale and the fixed aircraft symbol.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.strokeStyle = 'rgba(120, 136, 156, 0.9)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 196, 108, 0.55)';
  ctx.lineWidth = 1.4;
  for (let a = -60; a <= 60; a += 15) {
    const ang = (-90 + a) * DEG;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * (r - 3), cy + Math.sin(ang) * (r - 3));
    ctx.lineTo(cx + Math.cos(ang) * (r - (a % 30 === 0 ? 11 : 7)), cy + Math.sin(ang) * (r - (a % 30 === 0 ? 11 : 7)));
    ctx.stroke();
  }
  // bank pointer rotates against the roll scale
  const bp = (-90 - state.roll / DEG) * DEG;
  ctx.fillStyle = rgb(PANEL.ink, 0.98);
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(bp) * (r - 15), cy + Math.sin(bp) * (r - 15));
  ctx.lineTo(cx + Math.cos(bp - 0.07) * (r - 5), cy + Math.sin(bp - 0.07) * (r - 5));
  ctx.lineTo(cx + Math.cos(bp + 0.07) * (r - 5), cy + Math.sin(bp + 0.07) * (r - 5));
  ctx.closePath();
  ctx.fill();
  // Fixed wings
  ctx.strokeStyle = rgb([255, 202, 112], 0.98);
  ctx.lineWidth = Math.max(2.2, r * 0.045);
  ctx.shadowColor = rgb(PANEL.ink, 0.8);
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.5, cy);
  ctx.lineTo(cx - r * 0.16, cy);
  ctx.lineTo(cx - r * 0.1, cy + r * 0.1);
  ctx.moveTo(cx + r * 0.5, cy);
  ctx.lineTo(cx + r * 0.16, cy);
  ctx.lineTo(cx + r * 0.1, cy + r * 0.1);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(2, r * 0.05), 0, TAU);
  ctx.fillStyle = rgb([255, 202, 112], 0.98);
  ctx.fill();
  ctx.restore();
}

function drawDial(ctx, cx, cy, r, opts) {
  const { label, value, min, max, majorTicks, format, unit, color } = opts;
  const frac = clamp((value - min) / (max - min), 0, 1);
  ctx.save();
  // bezel
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  const bez = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  bez.addColorStop(0, 'rgb(88, 102, 122)');
  bez.addColorStop(0.5, 'rgb(40, 48, 60)');
  bez.addColorStop(1, 'rgb(20, 26, 36)');
  ctx.fillStyle = bez;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.88, 0, TAU);
  const face = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.3, r * 0.1, cx, cy, r * 0.9);
  face.addColorStop(0, 'rgb(22, 32, 44)');
  face.addColorStop(1, 'rgb(6, 11, 17)');
  ctx.fillStyle = face;
  ctx.fill();
  ctx.strokeStyle = rgb(color, 0.35);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // ticks and numerals
  for (let i = 0; i <= majorTicks; i += 1) {
    const f = i / majorTicks;
    const a = (135 + f * 270) * DEG;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    ctx.strokeStyle = rgb(color, 0.85);
    ctx.lineWidth = i % 2 === 0 ? 1.8 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + cos * r * 0.8, cy + sin * r * 0.8);
    ctx.lineTo(cx + cos * r * (i % 2 === 0 ? 0.66 : 0.72), cy + sin * r * (i % 2 === 0 ? 0.66 : 0.72));
    ctx.stroke();
    if (i % 2 === 0) {
      const val = Math.round(min + f * (max - min));
      ctx.font = `600 ${Math.max(8, Math.round(r * 0.17))}px "Consolas", monospace`;
      ctx.fillStyle = rgb(PANEL.label, 0.9);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(val), cx + cos * r * 0.52, cy + sin * r * 0.52);
    }
  }
  // needle
  const na = (135 + frac * 270) * DEG;
  ctx.strokeStyle = rgb(color, 0.98);
  ctx.shadowColor = rgb(color, 0.85);
  ctx.shadowBlur = 7;
  ctx.lineWidth = Math.max(2, r * 0.06);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * r * 0.16, cy - Math.sin(na) * r * 0.16);
  ctx.lineTo(cx + Math.cos(na) * r * 0.72, cy + Math.sin(na) * r * 0.72);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.09, 0, TAU);
  ctx.fillStyle = 'rgb(40, 46, 58)';
  ctx.fill();
  // digital readout and label
  glowText(ctx, format(value), cx, cy + r * 0.48, color, `700 ${Math.max(9, Math.round(r * 0.2))}px "Consolas", monospace`, 'center', 5);
  glowText(ctx, unit, cx, cy + r * 0.7, PANEL.label, '600 9px "Consolas", monospace', 'center', 0, 0.85);
  glowText(ctx, label, cx, cy - r - 8, PANEL.label, '700 10px "Consolas", monospace', 'center', 0, 0.92);
  ctx.restore();
}

function drawCompassDial(ctx, cx, cy, r, state) {
  const headingDeg = ((state.psi / DEG) % 360 + 360) % 360;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  const bez = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  bez.addColorStop(0, 'rgb(88, 102, 122)');
  bez.addColorStop(0.5, 'rgb(40, 48, 60)');
  bez.addColorStop(1, 'rgb(20, 26, 36)');
  ctx.fillStyle = bez;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.86, 0, TAU);
  ctx.fillStyle = 'rgb(6, 11, 17)';
  ctx.fill();
  ctx.strokeStyle = rgb(PANEL.inkCool, 0.35);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.84, 0, TAU);
  ctx.clip();
  const cards = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
  for (let d = 0; d < 360; d += 15) {
    const a = (-90 + (d - headingDeg)) * DEG;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const major = d % 45 === 0;
    ctx.strokeStyle = rgb(PANEL.inkCool, major ? 0.8 : 0.4);
    ctx.lineWidth = major ? 1.6 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + cos * r * 0.82, cy + sin * r * 0.82);
    ctx.lineTo(cx + cos * r * (major ? 0.68 : 0.74), cy + sin * r * (major ? 0.68 : 0.74));
    ctx.stroke();
    if (d % 90 === 0) {
      ctx.font = `700 ${Math.max(9, Math.round(r * 0.22))}px "Consolas", monospace`;
      ctx.fillStyle = d === 0 ? rgb([255, 186, 96], 0.98) : rgb(PANEL.label, 0.92);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cards[d], cx + cos * r * 0.5, cy + sin * r * 0.5);
    } else if (major && r > 40) {
      ctx.font = `600 ${Math.max(7, Math.round(r * 0.14))}px "Consolas", monospace`;
      ctx.fillStyle = rgb(PANEL.label, 0.62);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(d), cx + cos * r * 0.5, cy + sin * r * 0.5);
    }
  }
  ctx.restore();
  // Top index mark and heading readout
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.86);
  ctx.lineTo(cx - r * 0.08, cy - r * 0.68);
  ctx.lineTo(cx + r * 0.08, cy - r * 0.68);
  ctx.closePath();
  ctx.fillStyle = rgb(PANEL.ink, 0.98);
  ctx.fill();
  ctx.restore();
  glowText(ctx, `${String(Math.round(headingDeg) % 360).padStart(3, '0')}°`, cx, cy + r * 0.36, PANEL.ink, `700 ${Math.max(10, Math.round(r * 0.24))}px "Consolas", monospace`, 'center', 5);
  glowText(ctx, 'HEADING', cx, cy - r - 8, PANEL.label, '700 10px "Consolas", monospace', 'center', 0, 0.92);
}

function drawBar(ctx, x, y, w, h, frac, color, label, valueText) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 14, 20, 0.92)';
  ctx.strokeStyle = 'rgba(120, 136, 156, 0.55)';
  ctx.lineWidth = 1.2;
  roundRectPath(ctx, x, y, w, h, Math.min(5, h / 2));
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  const inner = Math.max(0, w - 4) * clamp(frac, 0, 1);
  roundRectPath(ctx, x + 2, y + 2, inner, h - 4, Math.min(4, (h - 4) / 2));
  ctx.fillStyle = rgb(color, 0.95);
  ctx.shadowColor = rgb(color, 0.7);
  ctx.shadowBlur = 6;
  ctx.fill();
  ctx.restore();
  if (label) glowText(ctx, label, x, y - 9, PANEL.label, '700 9px "Consolas", monospace', 'left', 0, 0.9);
  if (valueText) glowText(ctx, valueText, x + w, y - 9, color, '700 10px "Consolas", monospace', 'right', 4, 0.95);
}

function drawVerticalBar(ctx, x, y, w, h, frac, color, label, valueText) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 14, 20, 0.92)';
  ctx.strokeStyle = 'rgba(120, 136, 156, 0.55)';
  ctx.lineWidth = 1.2;
  roundRectPath(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.stroke();
  const inner = Math.max(0, h - 4) * clamp(frac, 0, 1);
  roundRectPath(ctx, x + 2, y + h - 2 - inner, w - 4, inner, 3);
  ctx.fillStyle = rgb(color, 0.95);
  ctx.shadowColor = rgb(color, 0.7);
  ctx.shadowBlur = 6;
  ctx.fill();
  ctx.restore();
  glowText(ctx, label, x + w / 2, y - 9, PANEL.label, '700 9px "Consolas", monospace', 'center', 0, 0.9);
  glowText(ctx, valueText, x + w / 2, y + h + 12, color, '700 11px "Consolas", monospace', 'center', 4, 0.96);
}

export function renderPanel(ctx, W, H, state, view) {
  const cockpit = view === 'cockpit';
  const layout = cockpit
    ? {
        x: 0,
        y: H - 206,
        w: W,
        h: 206,
        attitude: { cx: 208, cy: H - 104, r: 80 },
        speed: { cx: 452, cy: H - 102, r: 64 },
        alt: { cx: 624, cy: H - 102, r: 64 },
        compass: { cx: 820, cy: H - 98, r: 58 },
        lcd: { x: 924, y: H - 192, w: 318, h: 82 },
        throttle: { x: 930, y: H - 100, w: 28, h: 78 },
        fuel: { x: 984, y: H - 86, w: 128, h: 15 },
        hull: { x: 984, y: H - 48, w: 128, h: 15 },
        boost: { x: 1140, y: H - 96, w: 88, h: 26 },
      }
    : {
        x: 76,
        y: H - 136,
        w: W - 152,
        h: 136,
        attitude: { cx: 164, cy: H - 68, r: 54 },
        speed: { cx: 278, cy: H - 66, r: 43 },
        alt: { cx: 378, cy: H - 66, r: 43 },
        compass: { cx: 486, cy: H - 62, r: 41 },
        lcd: { x: 552, y: H - 124, w: 238, h: 112 },
        throttle: { x: 814, y: H - 112, w: 24, h: 92 },
        fuel: { x: 862, y: H - 96, w: 190, h: 14 },
        hull: { x: 862, y: H - 54, w: 190, h: 14 },
        boost: { x: 1074, y: H - 110, w: 92, h: 28 },
      };

  // Panel body.
  ctx.save();
  const body = ctx.createLinearGradient(0, layout.y, 0, H);
  body.addColorStop(0, 'rgba(42, 50, 64, 0.97)');
  body.addColorStop(0.08, 'rgba(22, 29, 40, 0.97)');
  body.addColorStop(1, 'rgba(9, 13, 19, 0.985)');
  ctx.fillStyle = body;
  ctx.strokeStyle = 'rgba(120, 136, 156, 0.55)';
  ctx.lineWidth = 1.6;
  if (cockpit) {
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, layout.y + 18);
    ctx.quadraticCurveTo(0, layout.y, 28, layout.y);
    ctx.lineTo(W - 28, layout.y);
    ctx.quadraticCurveTo(W, layout.y, W, layout.y + 18);
    ctx.lineTo(W, H);
    ctx.closePath();
  } else {
    roundRectPath(ctx, layout.x, layout.y, layout.w, layout.h + 14, 14);
  }
  ctx.fill();
  ctx.stroke();
  // Warm top edge highlight and screws.
  ctx.strokeStyle = 'rgba(255, 198, 120, 0.3)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cockpit ? 24 : layout.x + 16, layout.y + 1.5);
  ctx.lineTo(cockpit ? W - 24 : layout.x + layout.w - 16, layout.y + 1.5);
  ctx.stroke();
  ctx.fillStyle = 'rgba(150, 160, 176, 0.55)';
  for (const [sx, sy] of [
    [layout.x + 16, layout.y + 14],
    [layout.x + layout.w - 16, layout.y + 14],
    [layout.x + 16, H - 14],
    [layout.x + layout.w - 16, H - 14],
  ]) {
    ctx.beginPath();
    ctx.arc(sx, sy, 2.4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  drawAttitude(ctx, layout.attitude.cx, layout.attitude.cy, layout.attitude.r, state);
  const kt = state.speed * 1.944;
  drawDial(ctx, layout.speed.cx, layout.speed.cy, layout.speed.r, {
    label: 'AIRSPEED',
    value: kt,
    min: 0,
    max: 240,
    majorTicks: 12,
    format: (v) => String(Math.round(v)).padStart(3, '0'),
    unit: 'KT',
    color: PANEL.ink,
  });
  drawDial(ctx, layout.alt.cx, layout.alt.cy, layout.alt.r, {
    label: 'ALTIMETER',
    value: state.pos.y * 3.281,
    min: 0,
    max: 6000,
    majorTicks: 12,
    format: (v) => String(Math.round(v)).padStart(4, '0'),
    unit: 'FT',
    color: state.hull < 45 ? PANEL.inkRed : PANEL.ink,
  });
  drawCompassDial(ctx, layout.compass.cx, layout.compass.cy, layout.compass.r, state);

  // LCD status display.
  const lcd = layout.lcd;
  ctx.save();
  ctx.fillStyle = 'rgba(4, 10, 12, 0.96)';
  ctx.strokeStyle = 'rgba(96, 128, 128, 0.55)';
  ctx.lineWidth = 1.3;
  roundRectPath(ctx, lcd.x, lcd.y, lcd.w, lcd.h, 7);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  const lineH = cockpit ? 19 : 18;
  const tx = lcd.x + 14;
  let ty = lcd.y + 15;
  glowText(ctx, state.mission.name.toUpperCase(), tx, ty, PANEL.inkCool, '700 12px "Consolas", monospace', 'left', 5);
  ty += lineH + 2;
  glowText(ctx, `BEACONS  ${state.ringsPassed}/${state.rings.length}`, tx, ty, PANEL.ink, '700 12px "Consolas", monospace', 'left', 4);
  ty += lineH;
  glowText(ctx, `TIME     ${fmtTime(state.time)}`, tx, ty, PANEL.label, '600 12px "Consolas", monospace', 'left', 0, 0.95);
  ty += lineH;
  glowText(ctx, `SPEED    ${Math.round(state.speed)} m/s`, tx, ty, PANEL.label, '600 12px "Consolas", monospace', 'left', 0, 0.95);
  ty += lineH;
  if (lcd.h > 90) {
    glowText(ctx, `WIND     ${Math.round(Math.hypot(state.wind.x, state.wind.z) * 1.944)} KT`, tx, ty, PANEL.label, '600 12px "Consolas", monospace', 'left', 0, 0.92);
  }
  // Right side of LCD: score
  glowText(ctx, `SCORE`, lcd.x + lcd.w - 14, lcd.y + 15, PANEL.label, '700 10px "Consolas", monospace', 'right', 0, 0.85);
  glowText(ctx, String(state.score.beacons).padStart(4, '0'), lcd.x + lcd.w - 14, lcd.y + 38, PANEL.ink, '700 22px "Consolas", monospace', 'right', 8);

  // Throttle, fuel, hull and boost lamp.
  const thr = layout.throttle;
  drawVerticalBar(ctx, thr.x, thr.y, thr.w, thr.h, state.throttle, PANEL.ink, 'THR', `${Math.round(state.throttle * 100)}%`);
  const fuelFrac = state.fuel / state.mission.fuel;
  const fuelColor = fuelFrac < 0.15 ? PANEL.inkRed : PANEL.ink;
  drawBar(ctx, layout.fuel.x, layout.fuel.y, layout.fuel.w, layout.fuel.h, fuelFrac, fuelColor, 'FUEL', `${Math.round(state.fuel)} L`);
  const hullColor = state.hull < 40 ? PANEL.inkRed : state.hull < 75 ? [255, 168, 92] : PANEL.inkCool;
  drawBar(ctx, layout.hull.x, layout.hull.y, layout.hull.w, layout.hull.h, state.hull / 100, hullColor, 'HULL', `${Math.round(state.hull)}%`);
  const boost = layout.boost;
  ctx.save();
  const lit = state.boost;
  ctx.fillStyle = lit ? rgb([255, 128, 72], 0.95) : 'rgba(40, 32, 30, 0.9)';
  ctx.strokeStyle = lit ? rgb([255, 190, 120], 0.95) : 'rgba(110, 96, 86, 0.6)';
  ctx.lineWidth = 1.4;
  if (lit) {
    ctx.shadowColor = rgb([255, 136, 78], 0.9);
    ctx.shadowBlur = 14;
  }
  roundRectPath(ctx, boost.x, boost.y, boost.w, boost.h, 5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  glowText(ctx, 'BOOST', boost.x + boost.w / 2, boost.y + boost.h / 2 + 1, lit ? [255, 236, 212] : [140, 126, 110], '700 11px "Consolas", monospace', 'center', lit ? 6 : 0, 0.95);
  // Camera / control hint tag.
  glowText(ctx, view === 'cockpit' ? 'COCKPIT VIEW · C' : 'CHASE VIEW · C', layout.x + layout.w - 14, layout.y + 16, PANEL.label, '600 9px "Consolas", monospace', 'right', 0, 0.6);
}
