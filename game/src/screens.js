// Full-screen overlay screens: the sortie-select title card and the mission debrief, plus the pause
// veil. They sit on top of the live rendered world.

import { PANEL, COURSE, FLIGHT } from './config.js';
import { MISSIONS } from './missions.js';
import { fmtTime, clamp } from './random.js';
import { rgb } from './render.js';

const TAU = Math.PI * 2;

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

function wrapLines(ctx, text, maxWidth, maxLines = 3) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
      if (lines.length >= maxLines) return lines;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}

function glowText(ctx, text, x, y, color, font, align = 'center', blur = 8, alpha = 1) {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = rgb(color, alpha);
  ctx.shadowColor = rgb(color, 0.8 * alpha);
  ctx.shadowBlur = blur;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function titleLayout(W, H) {
  const cardW = 336;
  const cardH = 196;
  const gap = 28;
  const total = cardW * 3 + gap * 2;
  const x0 = (W - total) / 2;
  const y = 318;
  return {
    cards: [0, 1, 2].map((i) => ({ x: x0 + i * (cardW + gap), y, w: cardW, h: cardH })),
  };
}

export function drawTitle(ctx, W, H, state, ui) {
  const t = ui.time ?? 0;
  // Left-heavy dark veil so the title and cards stay readable over the live coast.
  const veil = ctx.createLinearGradient(0, 0, 0, H);
  veil.addColorStop(0, 'rgba(7, 10, 20, 0.72)');
  veil.addColorStop(0.5, 'rgba(7, 10, 20, 0.42)');
  veil.addColorStop(1, 'rgba(7, 10, 20, 0.86)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, W, H);

  const cx = W / 2;
  glowText(ctx, 'KESTREL POINT AIRFIELD  ·  EVENING WATCH', cx, 56, [238, 190, 128], '700 13px "Consolas", monospace', 'center', 4, 0.92);
  // Big title with a warm offset shadow.
  ctx.save();
  ctx.font = '900 116px "Trebuchet MS", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 132, 68, 0.55)';
  ctx.fillText('KESTREL', cx + 5, 128);
  ctx.fillStyle = 'rgb(248, 238, 218)';
  ctx.shadowColor = 'rgba(255, 180, 104, 0.65)';
  ctx.shadowBlur = 26;
  ctx.fillText('KESTREL', cx, 122);
  ctx.restore();
  // Spaced subtitle.
  ctx.save();
  ctx.font = '700 23px "Trebuchet MS", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgb(255, 200, 124)';
  let letterX = cx - 138;
  for (const ch of 'SUNDOWN SORTIE') {
    ctx.fillText(ch, letterX, 196);
    letterX += ctx.measureText(ch).width + 6;
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255, 190, 110, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 210, 224);
  ctx.lineTo(cx + 210, 224);
  ctx.stroke();
  glowText(ctx, 'A courier pilot, three evening sorties, one headland strip.', cx, 252, [232, 212, 182], '600 14px "Trebuchet MS", sans-serif', 'center', 0, 0.88);

  const layout = titleLayout(W, H);
  MISSIONS.forEach((m, i) => {
    const c = layout.cards[i];
    const sel = i === ui.selected;
    const lift = sel ? -8 : 0;
    ctx.save();
    if (sel) {
      ctx.shadowColor = 'rgba(255, 190, 110, 0.55)';
      ctx.shadowBlur = 26;
    }
    ctx.fillStyle = sel ? 'rgba(20, 28, 40, 0.94)' : 'rgba(12, 18, 28, 0.84)';
    ctx.strokeStyle = sel ? 'rgba(255, 200, 124, 0.95)' : 'rgba(150, 150, 150, 0.35)';
    ctx.lineWidth = sel ? 2.2 : 1.2;
    roundRectPath(ctx, c.x, c.y + lift, c.w, c.h, 14);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // number badge
    ctx.save();
    ctx.fillStyle = sel ? 'rgba(255, 190, 106, 0.95)' : 'rgba(120, 126, 134, 0.75)';
    ctx.beginPath();
    ctx.arc(c.x + 34, c.y + lift + 32, 17, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgb(18, 22, 30)';
    ctx.font = '800 15px "Consolas", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(m.number), c.x + 34, c.y + lift + 33);
    ctx.restore();
    glowText(ctx, m.name.toUpperCase(), c.x + 62, c.y + lift + 32, sel ? [255, 208, 136] : [226, 216, 198], '700 20px "Trebuchet MS", sans-serif', 'left', sel ? 7 : 0, 0.98);
    // goal text
    ctx.save();
    ctx.font = '600 12.5px "Trebuchet MS", sans-serif';
    ctx.fillStyle = 'rgba(236, 224, 204, 0.92)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const lines = wrapLines(ctx, m.goal, c.w - 44, 3);
    lines.forEach((line, li) => ctx.fillText(line, c.x + 24, c.y + lift + 66 + li * 17));
    ctx.restore();
    glowText(ctx, m.detail, c.x + 24, c.y + lift + 130, [198, 206, 214], '600 11px "Consolas", monospace', 'left', 0, 0.82);
    const best = ui.best?.[m.bestKey] || 0;
    glowText(ctx, best > 0 ? `BEST ${String(best).padStart(4, '0')}` : 'UNFLOWN', c.x + c.w - 24, c.y + lift + 152, best > 0 ? [255, 196, 112] : [150, 144, 130], '700 11px "Consolas", monospace', 'right', best > 0 ? 4 : 0, 0.9);
    if (sel) {
      const pulse = 0.65 + 0.35 * Math.sin(t * 3.2);
      glowText(ctx, 'ENTER / CLICK TO FLY  ▸', c.x + c.w / 2, c.y + lift + c.h - 18, [255, 214, 142], '700 12px "Consolas", monospace', 'center', 8, pulse);
    }
  });

  // Controls legend.
  glowText(
    ctx,
    '↑↓ PITCH   ←→ ROLL   W/S THROTTLE   SHIFT BOOST   C CAMERA   P PAUSE   M MUTE   R RESTART   DRAG MOUSE = STICK',
    cx,
    H - 46,
    [226, 212, 188],
    '600 12px "Consolas", monospace',
    'center',
    0,
    0.86,
  );
  glowText(ctx, '◀ ▶  CHOOSE SORTIE   ·   ENTER  START', cx, H - 22, [255, 190, 108], '700 12px "Consolas", monospace', 'center', 5, 0.95);
}

export function drawPaused(ctx, W, H) {
  ctx.fillStyle = 'rgba(6, 9, 16, 0.66)';
  ctx.fillRect(0, 0, W, H);
  const cx = W / 2;
  const cy = H / 2 - 20;
  ctx.save();
  ctx.fillStyle = 'rgba(14, 20, 30, 0.94)';
  ctx.strokeStyle = 'rgba(255, 196, 108, 0.7)';
  ctx.lineWidth = 2;
  roundRectPath(ctx, cx - 260, cy - 110, 520, 220, 16);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  glowText(ctx, 'PAUSED', cx, cy - 62, [255, 202, 124], '800 36px "Trebuchet MS", sans-serif', 'center', 12);
  glowText(ctx, 'P / ENTER — RESUME      R — RESTART', cx, cy - 8, [232, 220, 198], '700 14px "Consolas", monospace', 'center', 0, 0.95);
  glowText(ctx, 'ESC — SORTIE SELECT', cx, cy + 24, [232, 220, 198], '700 14px "Consolas", monospace', 'center', 0, 0.95);
  glowText(ctx, '↑↓ pitch · ←→ roll · W/S throttle · SHIFT boost · C camera', cx, cy + 66, [190, 190, 180], '600 12px "Consolas", monospace', 'center', 0, 0.8);
}

export function drawDebrief(ctx, W, H, state, ui) {
  const landed = state.phase === 'landed';
  const pal = state.mission.palette === 'dusk' ? [255, 176, 112] : [255, 206, 132];
  ctx.fillStyle = 'rgba(6, 9, 16, 0.68)';
  ctx.fillRect(0, 0, W, H);
  const pw = 760;
  const ph = 560;
  const px = (W - pw) / 2;
  const py = (H - ph) / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(13, 19, 29, 0.96)';
  ctx.strokeStyle = 'rgba(255, 196, 108, 0.55)';
  ctx.lineWidth = 2;
  roundRectPath(ctx, px, py, pw, ph, 18);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  const cx = W / 2;
  glowText(ctx, 'MISSION DEBRIEF', cx, py + 40, [255, 200, 124], '700 16px "Consolas", monospace', 'center', 8);
  glowText(ctx, state.mission.name.toUpperCase(), cx, py + 72, [232, 222, 204], '700 24px "Trebuchet MS", sans-serif', 'center', 4);
  const outcome = landed ? (state.landedEarly ? 'LANDED EARLY' : 'MISSION COMPLETE') : 'CRASHED';
  const outColor = landed ? (state.landedEarly ? [255, 196, 112] : [128, 244, 200]) : [255, 110, 88];
  glowText(ctx, outcome, cx, py + 124, outColor, '800 44px "Trebuchet MS", sans-serif', 'center', 16);
  if (!landed) {
    glowText(ctx, state.crashCause.toUpperCase(), cx, py + 164, [255, 176, 140], '700 14px "Consolas", monospace', 'center', 5, 0.95);
  } else {
    glowText(
      ctx,
      `touchdown ${Math.abs(state.touchdownSink).toFixed(1)} m/s · ${Math.abs(state.touchdownOffset).toFixed(1)} m off centre · ${Math.round(state.touchdownSpeed * 1.944)} kt`,
      cx,
      py + 164,
      [220, 206, 182],
      '600 12px "Consolas", monospace',
      'center',
      0,
      0.88,
    );
  }

  // Score breakdown rows.
  const rows = [
    ['Beacons threaded', `${state.ringsPassed}/${state.rings.length}`, `+${state.score.beacons}`],
    ['Landing', landed ? `${Math.abs(state.touchdownSink).toFixed(1)} m/s sink` : '—', `+${state.score.landing}`],
    ['Airframe bonus', `${Math.round(state.hull)}% hull`, `+${state.score.hull}`],
    ['Time bonus', `${fmtTime(state.time)} · par ${fmtTime(state.mission.parTime)}`, `+${state.score.time}`],
  ];
  let ry = py + 222;
  for (const [label, mid, val] of rows) {
    ctx.strokeStyle = 'rgba(120, 128, 140, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + 60, ry + 18);
    ctx.lineTo(px + pw - 60, ry + 18);
    ctx.stroke();
    glowText(ctx, label, px + 60, ry, [224, 214, 194], '700 15px "Trebuchet MS", sans-serif', 'left', 0, 0.95);
    glowText(ctx, mid, px + pw * 0.52, ry, [160, 166, 172], '600 12px "Consolas", monospace', 'center', 0, 0.85);
    glowText(ctx, val, px + pw - 60, ry, pal, '700 18px "Consolas", monospace', 'right', 6, 0.98);
    ry += 40;
  }
  ctx.strokeStyle = 'rgba(255, 196, 108, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px + 60, ry + 6);
  ctx.lineTo(px + pw - 60, ry + 6);
  ctx.stroke();
  glowText(ctx, 'TOTAL SCORE', px + 60, ry + 36, [236, 224, 202], '700 18px "Trebuchet MS", sans-serif', 'left', 0, 0.95);
  glowText(ctx, String(state.score.total).padStart(4, '0'), px + pw - 60, ry + 36, pal, '800 34px "Consolas", monospace', 'right', 12);
  const best = ui.best?.[state.mission.bestKey] || 0;
  if (ui.newBest) {
    glowText(ctx, '★ NEW SORTIE BEST ★', cx, ry + 82, [255, 216, 140], '700 14px "Consolas", monospace', 'center', 10, 0.7 + 0.3 * Math.sin((ui.time ?? 0) * 4));
  } else {
    glowText(ctx, `BEST ${String(best).padStart(4, '0')}`, cx, ry + 82, [190, 182, 166], '700 13px "Consolas", monospace', 'center', 0, 0.85);
  }
  glowText(ctx, 'ENTER — FLY AGAIN      ◀ ▶ — NEXT SORTIE      ESC — SORTIE SELECT', cx, py + ph - 34, [255, 196, 112], '700 12px "Consolas", monospace', 'center', 5, 0.95);
}
