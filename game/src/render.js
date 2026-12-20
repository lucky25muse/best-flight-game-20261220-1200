// The scene renderer: golden-hour sky, sun, clouds, ridged horizon, the perspective terrain grid,
// the Kestrel Point aerodrome, glowing beacon rings, the Kestrel airframe in chase view and the
// cockpit canopy frame in first person. Everything is drawn from the same camera the HUD uses.

import { PALETTES, AIRCRAFT_COLORS as AC } from './config.js';
import { clamp, lerp, smoothstep, hash2 } from './random.js';
import { normalize, dot, cross, sub, mul, project, flightBasis, forwardVector, distance3 } from './math3d.js';
import { RUNWAY, terrainHeight, landColor, SEA_LEVEL, isOnRunway } from './terrain.js';
import { buildClouds } from './missions.js';
import { buildAircraftMesh } from './aircraft.js';

const TAU = Math.PI * 2;

export const rgb = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
export const mixColor = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scaleColor = (c, s) => [c[0] * s, c[1] * s, c[2] * s];

export function paletteFor(state) {
  return PALETTES[state.mission.palette] ?? PALETTES.golden;
}

let meshCache = null;
function aircraftMesh() {
  if (!meshCache) meshCache = buildAircraftMesh();
  return meshCache;
}

function horizonInfo(cam) {
  const hf = normalize({ x: cam.fwd.x, y: 0, z: cam.fwd.z });
  const hp = project(cam, {
    x: cam.pos.x + hf.x * 40000,
    y: cam.pos.y,
    z: cam.pos.z + hf.z * 40000,
  });
  return {
    hf,
    camYaw: Math.atan2(hf.x, hf.z),
    horizonY: hp.behind ? cam.height * 0.45 : hp.y,
  };
}

function drawSky(ctx, cam, pal, W, H, hi) {
  const hy = clamp(hi.horizonY, 30, H + 200);
  const g = ctx.createLinearGradient(0, 0, 0, hy);
  g.addColorStop(0, rgb(pal.skyTop));
  g.addColorStop(0.46, rgb(pal.skyMid));
  g.addColorStop(0.8, rgb(pal.skyLow));
  g.addColorStop(1, rgb(pal.horizon));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawGroundBase(ctx, cam, pal, W, H, hi) {
  const pts = [];
  for (let deg = -80; deg <= 80; deg += 4) {
    const bearing = hi.camYaw + (deg * Math.PI) / 180;
    const pp = project(cam, {
      x: cam.pos.x + Math.sin(bearing) * 36000,
      y: 0,
      z: cam.pos.z + Math.cos(bearing) * 36000,
    });
    if (!pp.behind) pts.push(pp);
  }
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.lineTo(W + 60, H + 60);
  ctx.lineTo(-60, H + 60);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, Math.min(pts[0].y, H), 0, H);
  g.addColorStop(0, rgb(pal.haze));
  g.addColorStop(0.1, rgb(pal.seaFar));
  g.addColorStop(1, rgb(pal.seaNear));
  ctx.fillStyle = g;
  ctx.fill();
}

function drawSun(ctx, cam, pal, W, H, hi) {
  const sunDir = forwardVector(pal.sunYaw, pal.sunPitch);
  const sp = project(cam, {
    x: cam.pos.x + sunDir.x * 30000,
    y: cam.pos.y + sunDir.y * 30000,
    z: cam.pos.z + sunDir.z * 30000,
  });
  if (sp.behind) return;

  // Warm reflection column on the water under the sun.
  if (pal.sunPitch > -0.13) {
    const top = Math.max(hi.horizonY, -40);
    const rg = ctx.createLinearGradient(0, top, 0, H * 0.86);
    rg.addColorStop(0, rgb(pal.sunGlow, 0.42));
    rg.addColorStop(0.35, rgb(pal.sunGlow, 0.16));
    rg.addColorStop(1, rgb(pal.sunGlow, 0));
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(sp.x - 28, top);
    ctx.lineTo(sp.x + 28, top);
    ctx.lineTo(sp.x + 230, H * 0.86);
    ctx.lineTo(sp.x - 230, H * 0.86);
    ctx.closePath();
    ctx.fill();
  }

  const R = W * 0.52;
  const g = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, R);
  g.addColorStop(0, rgb(pal.sunColor, 0.98));
  g.addColorStop(0.045, rgb(pal.sunColor, 0.86));
  g.addColorStop(0.11, rgb(pal.sunGlow, 0.42));
  g.addColorStop(0.34, rgb(pal.sunGlow, 0.13));
  g.addColorStop(1, rgb(pal.sunGlow, 0));
  ctx.fillStyle = g;
  ctx.fillRect(sp.x - R, sp.y - R, R * 2, R * 2);
  ctx.beginPath();
  ctx.arc(sp.x, sp.y, 22, 0, TAU);
  ctx.fillStyle = rgb(pal.sunColor, 0.97);
  ctx.fill();
}

function drawClouds(ctx, cam, pal, state, W, H) {
  const clouds = state.clouds ?? [];
  if (clouds.length === 0) return;
  const sorted = clouds.slice().sort((a, b) => b.z - a.z);
  for (const c of sorted) {
    const pp = project(cam, { x: c.x, y: c.y, z: c.z });
    if (pp.behind || pp.z > 7200) continue;
    const r = clamp((cam.focal * c.size) / pp.z, 8, 120);
    if (pp.x < -r * 2 || pp.x > W + r * 2 || pp.y < -r || pp.y > H + r) continue;
    const alpha = clamp(1 - pp.z / 7200, 0.12, 0.86) * 0.86;
    for (let j = 0; j < c.puffs; j += 1) {
      const ox = (j - (c.puffs - 1) / 2) * 0.54 * r;
      const oy = Math.sin(j * 1.7 + c.tone * 9) * 0.14 * r;
      ctx.beginPath();
      ctx.ellipse(pp.x + ox, pp.y + oy + r * 0.14, r * (0.92 - 0.08 * j), r * 0.44, 0, 0, TAU);
      ctx.fillStyle = rgb(pal.cloudShade, alpha * 0.72);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(pp.x + ox - r * 0.06, pp.y + oy - r * 0.1, r * (0.78 - 0.08 * j), r * 0.3, 0, 0, TAU);
      ctx.fillStyle = rgb(pal.cloudLit, alpha * 0.9);
      ctx.fill();
    }
  }
}

function ridgeProfile(bearing, layer) {
  const s =
    0.55 * Math.sin(bearing * layer.freq + layer.p) +
    0.3 * Math.sin(bearing * layer.freq * 2.17 + layer.p * 1.7) +
    0.15 * Math.sin(bearing * layer.freq * 4.6 + layer.p * 2.6);
  return clamp((s + 1) / 2, 0, 1);
}

function drawDistantRidges(ctx, cam, pal, W, H, hi) {
  const layers = [
    { dist: 16000, amp: 560, freq: 11, p: 0.4, color: [98, 80, 118], fog: 0.74 },
    { dist: 10500, amp: 720, freq: 17, p: 2.1, color: [78, 64, 102], fog: 0.52 },
    { dist: 6800, amp: 780, freq: 25, p: 4.3, color: [58, 48, 84], fog: 0.33 },
  ];
  const step = 26;
  for (const layer of layers) {
    const col = mixColor(layer.color, pal.haze, layer.fog);
    ctx.beginPath();
    let first = true;
    const tops = [];
    for (let x = -40; x <= W + 40; x += step) {
      const bearing = hi.camYaw + Math.atan((x - cam.cx) / cam.focal);
      const sN = ridgeProfile(bearing, layer);
      const hp = project(cam, {
        x: cam.pos.x + Math.sin(bearing) * layer.dist,
        y: cam.pos.y,
        z: cam.pos.z + Math.cos(bearing) * layer.dist,
      });
      const hy = hp.behind ? hi.horizonY : hp.y;
      const top = hy - (cam.focal * layer.amp * (0.2 + 0.8 * sN)) / layer.dist;
      tops.push([x, top, hy]);
      if (first) {
        ctx.moveTo(x, top);
        first = false;
      } else {
        ctx.lineTo(x, top);
      }
    }
    ctx.lineTo(W + 40, H + 40);
    ctx.lineTo(-40, H + 40);
    ctx.closePath();
    ctx.fillStyle = rgb(col, 0.97);
    ctx.fill();
    ctx.strokeStyle = rgb(mixColor(pal.sunGlow, pal.haze, 0.5), 0.24);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tops[0][0], tops[0][1]);
    for (const t of tops) ctx.lineTo(t[0], t[1]);
    ctx.stroke();
  }
}

function drawTerrain(ctx, cam, pal, state, W, H) {
  const N = 30;
  const L = 64;
  const size = N + 1;
  const gx0 = Math.floor(cam.pos.x / L) - N / 2;
  const gz0 = Math.floor(cam.pos.z / L) - N / 2;
  const heights = new Float32Array(size * size);
  const proj = new Array(size * size);
  for (let iz = 0; iz < size; iz += 1) {
    const wz = (gz0 + iz) * L;
    for (let ix = 0; ix < size; ix += 1) {
      const wx = (gx0 + ix) * L;
      const h = terrainHeight(wx, wz);
      const idx = iz * size + ix;
      heights[idx] = h;
      proj[idx] = project(cam, { x: wx, y: Math.max(h, SEA_LEVEL), z: wz });
    }
  }
  const sunDir = normalize(forwardVector(pal.sunYaw, pal.sunPitch + 0.42));
  const cells = [];
  for (let iz = 0; iz < N; iz += 1) {
    for (let ix = 0; ix < N; ix += 1) {
      const i00 = iz * size + ix;
      const i10 = i00 + 1;
      const i01 = i00 + size;
      const i11 = i01 + 1;
      const p00 = proj[i00];
      const p10 = proj[i10];
      const p11 = proj[i11];
      const p01 = proj[i01];
      if (p00.behind || p10.behind || p11.behind || p01.behind) continue;
      const minX = Math.min(p00.x, p10.x, p11.x, p01.x);
      const maxX = Math.max(p00.x, p10.x, p11.x, p01.x);
      const minY = Math.min(p00.y, p10.y, p11.y, p01.y);
      const maxY = Math.max(p00.y, p10.y, p11.y, p01.y);
      if (maxX < -60 || minX > W + 60 || maxY < -60 || minY > H + 140) continue;
      const wx = (gx0 + ix + 0.5) * L;
      const wz = (gz0 + iz + 0.5) * L;
      const dx = wx - cam.pos.x;
      const dz = wz - cam.pos.z;
      const dist = Math.hypot(dx, dz, cam.pos.y - 16);
      cells.push({ i00, i10, i11, i01, p00, p10, p11, p01, dist, wx, wz, ix, iz });
    }
  }
  cells.sort((a, b) => b.dist - a.dist);
  const seaNear = pal.seaNear;
  const seaFar = pal.seaFar;
  const haze = pal.haze;
  for (const c of cells) {
    const h00 = heights[c.i00];
    const h10 = heights[c.i10];
    const h11 = heights[c.i11];
    const h01 = heights[c.i01];
    const maxH = Math.max(h00, h10, h11, h01);
    let col;
    if (maxH <= 0.4) {
      const t = clamp((c.dist - 260) / 2200, 0, 1);
      let base = mixColor(seaNear, seaFar, t);
      const shimmer = 0.5 + 0.5 * Math.sin(c.wx * 0.05 + c.wz * 0.073 + state.time * 1.3 + (c.ix + c.iz) * 0.6);
      base = mixColor(base, pal.sunGlow, 0.11 * shimmer * t);
      const fog = smoothstep(650, 2300, c.dist) * pal.fogStrength;
      col = mixColor(base, haze, fog);
    } else {
      const ha = (h00 + h10 + h11 + h01) / 4;
      let base = landColor(ha);
      const nx = (h10 - h00 + h11 - h01) / (2 * L);
      const nz = (h01 - h00 + h11 - h10) / (2 * L);
      const nrm = normalize({ x: -nx, y: 1, z: -nz });
      const light = clamp(dot(nrm, sunDir), 0, 1);
      const shade = pal.ambient + (1 - pal.ambient) * light;
      const variation = 0.92 + hash2(c.ix, c.iz) * 0.16;
      base = scaleColor(base, shade * variation);
      const fog = smoothstep(420, 2200, c.dist) * pal.fogStrength * 0.94;
      col = mixColor(base, haze, fog);
    }
    const fill = rgb(col);
    ctx.beginPath();
    ctx.moveTo(c.p00.x, c.p00.y);
    ctx.lineTo(c.p10.x, c.p10.y);
    ctx.lineTo(c.p11.x, c.p11.y);
    ctx.lineTo(c.p01.x, c.p01.y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = fill;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
}

function fillWorldQuad(ctx, cam, pts, fill, stroke = null, lineWidth = 1) {
  const pp = [];
  for (const p of pts) {
    const q = project(cam, p);
    if (q.behind) return;
    pp.push(q);
  }
  ctx.beginPath();
  ctx.moveTo(pp[0].x, pp[0].y);
  for (let i = 1; i < pp.length; i += 1) ctx.lineTo(pp[i].x, pp[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function glowDot(ctx, cam, x, y, z, color, worldSize, maxR = 8) {
  const pp = project(cam, { x, y, z });
  if (pp.behind || pp.z > 2600) return;
  const r = clamp((cam.focal * worldSize) / pp.z, 1.2, maxR);
  ctx.save();
  ctx.shadowColor = rgb(color, 0.95);
  ctx.shadowBlur = r * 3.4;
  ctx.beginPath();
  ctx.arc(pp.x, pp.y, r, 0, TAU);
  ctx.fillStyle = rgb(color, 0.95);
  ctx.fill();
  ctx.restore();
}

function drawBox(ctx, cam, cx, y0, cz, sx, sy, sz, side, top, alpha = 1) {
  const xa = cx - sx / 2;
  const xb = cx + sx / 2;
  const za = cz - sz / 2;
  const zb = cz + sz / 2;
  const yb = y0 + sy;
  const faces = [
    { pts: [[xa, y0, za], [xb, y0, za], [xb, yb, za], [xa, yb, za]], c: scaleColor(side, 0.86) },
    { pts: [[xb, y0, zb], [xa, y0, zb], [xa, yb, zb], [xb, yb, zb]], c: scaleColor(side, 1.06) },
    { pts: [[xa, y0, zb], [xa, y0, za], [xa, yb, za], [xa, yb, zb]], c: side },
    { pts: [[xb, y0, za], [xb, y0, zb], [xb, yb, zb], [xb, yb, za]], c: scaleColor(side, 0.95) },
    { pts: [[xa, yb, za], [xb, yb, za], [xb, yb, zb], [xa, yb, zb]], c: top },
  ];
  for (const f of faces) {
    let sum = 0;
    let ok = true;
    const pp = [];
    for (const p of f.pts) {
      const q = project(cam, { x: p[0], y: p[1], z: p[2] });
      if (q.behind) {
        ok = false;
        break;
      }
      sum += q.z;
      pp.push(q);
    }
    if (!ok || sum / 4 > 5200) continue;
    ctx.beginPath();
    ctx.moveTo(pp[0].x, pp[0].y);
    for (let i = 1; i < pp.length; i += 1) ctx.lineTo(pp[i].x, pp[i].y);
    ctx.closePath();
    ctx.fillStyle = rgb(f.c, alpha);
    ctx.fill();
  }
}

function drawAerodrome(ctx, cam, state, pal) {
  const r = RUNWAY;
  const y = r.y + 0.08;
  const s = r.halfLength;
  const hw = r.halfWidth;

  // Grass apron and asphalt shoulders.
  fillWorldQuad(ctx, cam, [
    { x: -hw - 5, y: y - 0.06, z: -s - 6 },
    { x: hw + 5, y: y - 0.06, z: -s - 6 },
    { x: hw + 5, y: y - 0.06, z: s + 6 },
    { x: -hw - 5, y: y - 0.06, z: s + 6 },
  ], 'rgba(96, 104, 74, 0.9)');
  // Asphalt runway.
  fillWorldQuad(ctx, cam, [
    { x: -hw, y, z: -s },
    { x: hw, y, z: -s },
    { x: hw, y, z: s },
    { x: -hw, y, z: s },
  ], '#232830');
  // Lighter worn centre band.
  fillWorldQuad(ctx, cam, [
    { x: -11, y: y + 0.01, z: -s + 12 },
    { x: 11, y: y + 0.01, z: -s + 12 },
    { x: 11, y: y + 0.01, z: s - 12 },
    { x: -11, y: y + 0.01, z: s - 12 },
  ], 'rgba(52, 58, 68, 0.75)');

  const cream = 'rgba(240, 232, 208, 0.92)';
  // Edge lines.
  for (const sx of [-hw + 1.6, hw - 1.6]) {
    fillWorldQuad(ctx, cam, [
      { x: sx - 0.5, y: y + 0.02, z: -s + 8 },
      { x: sx + 0.5, y: y + 0.02, z: -s + 8 },
      { x: sx + 0.5, y: y + 0.02, z: s - 8 },
      { x: sx - 0.5, y: y + 0.02, z: s - 8 },
    ], cream);
  }
  // Centreline dashes.
  for (let z = -s + 26; z < s - 40; z += 56) {
    fillWorldQuad(ctx, cam, [
      { x: -0.6, y: y + 0.02, z },
      { x: 0.6, y: y + 0.02, z },
      { x: 0.6, y: y + 0.02, z: z + 30 },
      { x: -0.6, y: y + 0.02, z: z + 30 },
    ], cream);
  }
  // Threshold bars at both ends.
  for (const end of [-1, 1]) {
    for (let i = -4; i <= 4; i += 1) {
      if (i === 0) continue;
      const x = i * 3.6;
      const z0 = end < 0 ? -s + 12 : s - 42;
      fillWorldQuad(ctx, cam, [
        { x: x - 1.0, y: y + 0.02, z: z0 },
        { x: x + 1.0, y: y + 0.02, z: z0 },
        { x: x + 1.0, y: y + 0.02, z: z0 + 30 },
        { x: x - 1.0, y: y + 0.02, z: z0 + 30 },
      ], cream);
    }
  }
  // Aiming point blocks.
  for (const side of [-1, 1]) {
    fillWorldQuad(ctx, cam, [
      { x: side * 8 - 2, y: y + 0.02, z: -s + 86 },
      { x: side * 8 + 2, y: y + 0.02, z: -s + 86 },
      { x: side * 8 + 2, y: y + 0.02, z: -s + 132 },
      { x: side * 8 - 2, y: y + 0.02, z: -s + 132 },
    ], cream);
  }
  // Runway designators, painted flat on the surface near each threshold.
  for (const [num, z] of [['36', -s + 56], ['18', s - 56]]) {
    const pp = project(cam, { x: 0, y: y + 0.03, z });
    if (!pp.behind && pp.z < 3200) {
      const size = clamp((cam.focal * 9) / pp.z, 6, 44);
      ctx.save();
      ctx.font = `700 ${size}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(240, 232, 208, 0.92)';
      ctx.fillText(num, pp.x, pp.y);
      ctx.restore();
    }
  }

  // Runway edge lights.
  for (let z = -s; z <= s; z += 50) {
    for (const sx of [-hw - 1.6, hw + 1.6]) {
      glowDot(ctx, cam, sx, r.y + 0.5, z, [255, 208, 132], 0.42, 5);
    }
  }
  // Green threshold lights and the amber approach line off the south end.
  for (let x = -20; x <= 20; x += 5) glowDot(ctx, cam, x, r.y + 0.5, -s - 4, [110, 255, 168], 0.38, 5);
  for (let z = -s - 40; z >= -s - 300; z -= 38) {
    glowDot(ctx, cam, 0, r.y + 0.7, z, [255, 236, 196], 0.42, 5);
  }
  // PAPI lights beside the touchdown zone: two red, two white when on slope.
  const papi = [
    { x: -hw - 9, c: [255, 96, 78] },
    { x: -hw - 12, c: [255, 96, 78] },
    { x: -hw - 15, c: [255, 244, 232] },
    { x: -hw - 18, c: [255, 244, 232] },
  ];
  for (const p of papi) glowDot(ctx, cam, p.x, r.y + 1.4, -s - 60, p.c, 0.62, 7);

  // Apron and taxi connector on the east side.
  fillWorldQuad(ctx, cam, [
    { x: hw + 4, y: y - 0.03, z: 90 },
    { x: hw + 78, y: y - 0.03, z: 90 },
    { x: hw + 78, y: y - 0.03, z: 190 },
    { x: hw + 4, y: y - 0.03, z: 190 },
  ], 'rgba(58, 62, 68, 0.92)');
  fillWorldQuad(ctx, cam, [
    { x: hw, y: y + 0.005, z: 128 },
    { x: hw + 30, y: y - 0.02, z: 128 },
    { x: hw + 30, y: y - 0.02, z: 146 },
    { x: hw, y: y + 0.005, z: 146 },
  ], 'rgba(48, 52, 60, 0.95)');

  // Control tower: concrete shaft, glazed cab, antenna.
  drawBox(ctx, cam, 62, r.y, 150, 10, 15, 10, [150, 144, 132], [116, 112, 104]);
  drawBox(ctx, cam, 62, r.y + 15, 150, 16, 5.5, 16, [66, 96, 112], [86, 96, 106]);
  fillWorldQuad(ctx, cam, [
    { x: 54.2, y: r.y + 16.6, z: 141.6 },
    { x: 69.8, y: r.y + 16.6, z: 141.6 },
    { x: 69.8, y: r.y + 19.2, z: 141.6 },
    { x: 54.2, y: r.y + 19.2, z: 141.6 },
  ], 'rgba(255, 214, 142, 0.95)');
  const ant = project(cam, { x: 62, y: r.y + 20.5, z: 150 });
  const antTop = project(cam, { x: 62, y: r.y + 29, z: 150 });
  if (!ant.behind && !antTop.behind) {
    ctx.strokeStyle = 'rgba(210, 206, 196, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ant.x, ant.y);
    ctx.lineTo(antTop.x, antTop.y);
    ctx.stroke();
    glowDot(ctx, cam, 62, r.y + 29.2, 150, [255, 84, 72], 0.9, 6);
  }

  // Hangar: box with a dark open door facing the strip.
  drawBox(ctx, cam, -86, r.y, 34, 30, 13, 40, [124, 118, 106], [92, 100, 104]);
  fillWorldQuad(ctx, cam, [
    { x: -70.85, y: r.y + 0.2, z: 18 },
    { x: -70.85, y: r.y + 0.2, z: 50 },
    { x: -70.85, y: r.y + 10.2, z: 50 },
    { x: -70.85, y: r.y + 10.2, z: 18 },
  ], 'rgba(20, 26, 34, 0.95)');
  fillWorldQuad(ctx, cam, [
    { x: -70.8, y: r.y + 10.6, z: 18 },
    { x: -70.8, y: r.y + 10.6, z: 50 },
    { x: -70.8, y: r.y + 11.4, z: 50 },
    { x: -70.8, y: r.y + 11.4, z: 18 },
  ], 'rgba(255, 190, 110, 0.8)');

  // Windsock on a pole beside the apron.
  const base = project(cam, { x: 44, y: r.y, z: -64 });
  const tip = project(cam, { x: 44, y: r.y + 9, z: -64 });
  if (!base.behind && !tip.behind) {
    ctx.strokeStyle = 'rgba(208, 204, 194, 0.9)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    const sock1 = project(cam, { x: 51, y: r.y + 8.6, z: -62 });
    const sock2 = project(cam, { x: 51, y: r.y + 7.8, z: -62 });
    if (!sock1.behind && !sock2.behind) {
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y - 3);
      ctx.lineTo(sock1.x, sock1.y);
      ctx.lineTo(sock2.x, sock2.y);
      ctx.lineTo(tip.x, tip.y + 3);
      ctx.closePath();
      ctx.fillStyle = 'rgba(240, 120, 64, 0.95)';
      ctx.fill();
    }
  }

  // Low flood masts around the apron.
  for (const [mx, mz] of [[98, 100], [98, 180], [-20, 196]]) {
    drawBox(ctx, cam, mx, r.y, mz, 0.7, 9, 0.7, [96, 100, 104], [120, 124, 126]);
    glowDot(ctx, cam, mx, r.y + 9.4, mz, [255, 226, 178], 0.85, 6);
  }
}

function drawRings(ctx, cam, state, pal) {
  const top = { x: 0, y: 1, z: 0 };
  for (const ring of state.rings) {
    const dist = distance3(cam.pos, ring);
    if (dist > 5200) continue;
    if (ring.passed && dist > 1800) continue;
    const isNext = ring.index === state.nextRing;
    const axis = { x: ring.nx, y: 0, z: ring.nz };
    const side = normalize(cross(top, axis));
    const color = isNext ? pal.ringNext : pal.ringColor;
    const alpha = ring.passed ? 0.2 : isNext ? 0.98 : 0.62;
    const points = [];
    let ok = true;
    let sumZ = 0;
    const segs = 26;
    for (let i = 0; i < segs; i += 1) {
      const a = (i / segs) * TAU;
      const wx = ring.x + (side.x * Math.cos(a) + top.x * Math.sin(a)) * ring.radius;
      const wy = ring.y + Math.sin(a) * ring.radius;
      const wz = ring.z + (side.z * Math.cos(a) + top.z * Math.sin(a)) * ring.radius;
      const pp = project(cam, { x: wx, y: wy, z: wz });
      if (pp.behind) {
        ok = false;
        break;
      }
      points.push(pp);
      sumZ += pp.z;
    }
    if (!ok || points.length < 4) continue;
    const avgZ = sumZ / points.length;
    const width = clamp((cam.focal * 1.7) / avgZ, 1.4, 17);
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
      ctx.closePath();
    };
    ctx.save();
    ctx.shadowColor = rgb(color, 0.92 * alpha);
    ctx.shadowBlur = isNext ? 26 : 14;
    ctx.strokeStyle = rgb(color, 0.2 * alpha);
    ctx.lineWidth = width * 2.7;
    path();
    ctx.stroke();
    ctx.strokeStyle = rgb(color, 0.92 * alpha);
    ctx.lineWidth = width * 0.82;
    path();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = rgb([255, 255, 255], 0.62 * alpha);
    ctx.lineWidth = Math.max(1, width * 0.22);
    path();
    ctx.stroke();
    ctx.restore();

    // Light beam rising from the beacon.
    const cp = project(cam, { x: ring.x, y: ring.y, z: ring.z });
    const bp = project(cam, { x: ring.x, y: ring.y + 62, z: ring.z });
    if (!bp.behind && !cp.behind && !ring.passed) {
      const bg = ctx.createLinearGradient(cp.x, cp.y, bp.x, bp.y);
      bg.addColorStop(0, rgb(color, 0.32 * alpha));
      bg.addColorStop(1, rgb(color, 0));
      ctx.strokeStyle = bg;
      ctx.lineWidth = width * 1.25;
      ctx.beginPath();
      ctx.moveTo(cp.x, cp.y);
      ctx.lineTo(bp.x, bp.y);
      ctx.stroke();
    }
    if (!cp.behind && !ring.passed) {
      const cr = clamp((cam.focal * 0.9) / avgZ, 1.4, 7);
      ctx.save();
      ctx.shadowColor = rgb(color, 0.95);
      ctx.shadowBlur = 16;
      ctx.fillStyle = rgb(color, 0.95);
      ctx.beginPath();
      ctx.arc(cp.x, cp.y, cr, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

  }
}

function drawAircraftShadow(ctx, cam, state, pal) {
  const ground = isOnRunway(state.pos.x, state.pos.z) ? RUNWAY.y : terrainHeight(state.pos.x, state.pos.z);
  const height = state.pos.y - ground;
  if (height < 0 || height > 320) return;
  const fx = Math.sin(state.psi);
  const fz = Math.cos(state.psi);
  const rx = Math.cos(state.psi);
  const rz = -Math.sin(state.psi);
  const pts = [];
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * TAU;
    const side = Math.cos(a) * 6.4;
    const fwd = Math.sin(a) * 5.2;
    const p = {
      x: state.pos.x + rx * side + fx * fwd,
      y: ground + 0.28,
      z: state.pos.z + rz * side + fz * fwd,
    };
    const pp = project(cam, p);
    if (pp.behind) return;
    pts.push(pp);
  }
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = `rgba(8, 12, 18, ${0.3 * (1 - height / 320)})`;
  ctx.fill();
}

function drawTrails(ctx, cam, state, pal) {
  for (const key of ['left', 'right']) {
    const trail = state.trail[key];
    if (!trail || trail.length < 2) continue;
    const proj = trail.map((p) => project(cam, p));
    for (let i = 1; i < proj.length; i += 1) {
      const a = proj[i - 1];
      const b = proj[i];
      if (a.behind || b.behind) continue;
      const alpha = (i / proj.length) * 0.45;
      ctx.strokeStyle = `rgba(255, 242, 228, ${alpha})`;
      ctx.lineWidth = 1.2 + (i / proj.length) * 1.6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
}

function drawAircraft(ctx, cam, state, pal) {
  const mesh = aircraftMesh();
  const basis = flightBasis(state.psi, state.pitch, state.roll);
  const toWorld = (l) => ({
    x: state.pos.x + basis.right.x * l[0] + basis.up.x * l[1] + basis.f.x * l[2],
    y: state.pos.y + basis.right.y * l[0] + basis.up.y * l[1] + basis.f.y * l[2],
    z: state.pos.z + basis.right.z * l[0] + basis.up.z * l[1] + basis.f.z * l[2],
  });
  const sunDir = normalize(forwardVector(pal.sunYaw, pal.sunPitch + 0.5));
  const faces = [];
  for (const f of mesh.faces) {
    let ok = true;
    const pts = [];
    let depth = 0;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const l of f.pts) {
      const wp = toWorld(l);
      const pp = project(cam, wp);
      if (pp.behind) {
        ok = false;
        break;
      }
      pts.push(pp);
      depth += pp.z;
      cx += wp.x;
      cy += wp.y;
      cz += wp.z;
    }
    if (!ok) continue;
    const n = pts.length;
    depth /= n;
    const w0 = toWorld(f.pts[0]);
    const w1 = toWorld(f.pts[1]);
    const w2 = toWorld(f.pts[2]);
    let nrm = normalize(cross(sub(w1, w0), sub(w2, w0)));
    const center = { x: cx / n, y: cy / n, z: cz / n };
    const toCam = normalize(sub(cam.pos, center));
    if (dot(nrm, toCam) < 0) nrm = mul(nrm, -1);
    const light = Math.max(0, dot(nrm, sunDir));
    const skyFill = Math.max(0, nrm.y) * 0.14;
    const shade = 0.38 + 0.72 * light + skyFill;
    let color = scaleColor(f.color, shade);
    if (f.kind === 'canopy') color = mixColor(color, [235, 250, 252], 0.22);
    faces.push({ pts, depth, color, alpha: f.kind === 'canopy' ? 0.95 : 1 });
  }
  faces.sort((a, b) => b.depth - a.depth);
  for (const f of faces) {
    ctx.beginPath();
    ctx.moveTo(f.pts[0].x, f.pts[0].y);
    for (let i = 1; i < f.pts.length; i += 1) ctx.lineTo(f.pts[i].x, f.pts[i].y);
    ctx.closePath();
    const fill = rgb(f.color, f.alpha);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = fill;
    ctx.lineWidth = 0.85;
    ctx.stroke();
  }

  // Spinning propeller disc and blades.
  const prop = mesh.propeller;
  const disc = [];
  let propOk = true;
  for (let i = 0; i < 22; i += 1) {
    const a = (i / 22) * TAU;
    const pp = project(cam, toWorld([Math.cos(a) * prop.radius, Math.sin(a) * prop.radius + 0.28, prop.z]));
    if (pp.behind) {
      propOk = false;
      break;
    }
    disc.push(pp);
  }
  if (propOk && disc.length > 4) {
    ctx.beginPath();
    ctx.moveTo(disc[0].x, disc[0].y);
    for (let i = 1; i < disc.length; i += 1) ctx.lineTo(disc[i].x, disc[i].y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(232, 238, 244, 0.13)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    const spin = state.time * 46;
    for (let b = 0; b < 2; b += 1) {
      const a = spin + b * Math.PI;
      const p0 = project(cam, toWorld([0, 0.28, prop.z]));
      const p1 = project(cam, toWorld([Math.cos(a) * prop.radius, Math.sin(a) * prop.radius + 0.28, prop.z]));
      if (!p0.behind && !p1.behind) {
        ctx.strokeStyle = 'rgba(34, 38, 44, 0.5)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
    }
    const hub = project(cam, toWorld([0, 0.28, prop.z + 0.1]));
    if (!hub.behind) {
      const hr = clamp((cam.focal * prop.hub) / hub.z, 1.5, 22);
      ctx.beginPath();
      ctx.arc(hub.x, hub.y, hr, 0, TAU);
      ctx.fillStyle = 'rgba(40, 46, 54, 0.92)';
      ctx.fill();
    }
  }

  // Nav lights, tail strobe and belly beacon.
  const blink = Math.sin(state.time * 5.5) > 0.62 ? 1 : 0.18;
  mesh.lights.forEach((l, i) => {
    const wp = toWorld(l.pos);
    const pp = project(cam, wp);
    if (pp.behind) return;
    const r = clamp((cam.focal * l.size) / pp.z, 1.8, 12);
    const a = i === 2 ? blink : 0.95;
    ctx.save();
    ctx.shadowColor = rgb(l.color, a);
    ctx.shadowBlur = r * 4;
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, r, 0, TAU);
    ctx.fillStyle = rgb(l.color, a);
    ctx.fill();
    ctx.restore();
  });
}

function drawParticles(ctx, cam, state, pal) {
  for (const p of state.particles) {
    const pp = project(cam, { x: p.x, y: p.y, z: p.z });
    if (pp.behind || pp.z > 2600) continue;
    const r = clamp((cam.focal * p.size) / pp.z, 1.4, 46);
    const a = Math.max(0, 1 - p.age / p.ttl);
    const color = p.kind === 'fire' ? [255, 158, 74] : [96, 92, 100];
    ctx.save();
    if (p.kind === 'fire') {
      ctx.shadowColor = rgb(color, a);
      ctx.shadowBlur = r * 1.8;
    }
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, r, 0, TAU);
    ctx.fillStyle = rgb(color, a * (p.kind === 'fire' ? 0.9 : 0.55));
    ctx.fill();
    ctx.restore();
  }
}

function drawCockpitFrame(ctx, cam, state, W, H) {
  const basis = flightBasis(state.psi, state.pitch, state.roll);
  const toWorld = (l) => ({
    x: state.pos.x + basis.right.x * l[0] + basis.up.x * l[1] + basis.f.x * l[2],
    y: state.pos.y + basis.right.y * l[0] + basis.up.y * l[1] + basis.f.y * l[2],
    z: state.pos.z + basis.right.z * l[0] + basis.up.z * l[1] + basis.f.z * l[2],
  });

  // The nose cowling and prop arc just above the instrument panel.
  const cowl = [
    [-0.68, 0.3, 4.3],
    [0.68, 0.3, 4.3],
    [0.5, 0.66, 5.2],
    [-0.5, 0.66, 5.2],
    [0.24, 0.6, 5.78],
    [-0.24, 0.6, 5.78],
  ];
  const cw = cowl.map((l) => ({ wp: toWorld(l), pp: project(cam, toWorld(l)) }));
  if (cw.every((q) => !q.pp.behind)) {
    ctx.beginPath();
    ctx.moveTo(cw[0].pp.x, cw[0].pp.y);
    for (let i = 1; i < cw.length; i += 1) ctx.lineTo(cw[i].pp.x, cw[i].pp.y);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, cw[2].pp.y, 0, cw[0].pp.y);
    g.addColorStop(0, '#2b5a63');
    g.addColorStop(0.45, '#1f4049');
    g.addColorStop(1, '#152c34');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(240, 200, 150, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  const propPts = [];
  let propOk = true;
  for (let i = 0; i < 30; i += 1) {
    const a = (i / 30) * TAU;
    const pp = project(cam, toWorld([Math.cos(a) * 1.42, Math.sin(a) * 1.42 + 0.3, 5.95]));
    if (pp.behind) {
      propOk = false;
      break;
    }
    propPts.push(pp);
  }
  if (propOk) {
    ctx.beginPath();
    ctx.moveTo(propPts[0].x, propPts[0].y);
    for (let i = 1; i < propPts.length; i += 1) ctx.lineTo(propPts[i].x, propPts[i].y);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(240, 240, 232, 0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();
    const spin = state.time * 46;
    for (let b = 0; b < 3; b += 1) {
      const a = spin + (b * Math.PI * 2) / 3;
      const p0 = project(cam, toWorld([0, 0.3, 5.95]));
      const p1 = project(cam, toWorld([Math.cos(a) * 1.42, Math.sin(a) * 1.42 + 0.3, 5.95]));
      if (!p0.behind && !p1.behind) {
        ctx.strokeStyle = 'rgba(30, 34, 40, 0.35)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
    }
  }

  // Canopy bow across the top and the A-pillars at either side, lit by the low sun.
  const bow = ctx.createLinearGradient(0, 0, 0, 68);
  bow.addColorStop(0, 'rgba(9, 12, 18, 0.97)');
  bow.addColorStop(1, 'rgba(9, 12, 18, 0)');
  ctx.fillStyle = bow;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, 36);
  ctx.quadraticCurveTo(W * 0.5, 72, 0, 36);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(11, 15, 21, 0.96)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(118, 0);
  ctx.lineTo(58, H * 0.62);
  ctx.lineTo(0, H * 0.69);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, 0);
  ctx.lineTo(W - 118, 0);
  ctx.lineTo(W - 58, H * 0.62);
  ctx.lineTo(W, H * 0.69);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 188, 120, 0.2)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(118, 0);
  ctx.lineTo(58, H * 0.62);
  ctx.moveTo(W - 118, 0);
  ctx.lineTo(W - 58, H * 0.62);
  ctx.stroke();

  // Faint glass glare across the windscreen.
  const glare = ctx.createLinearGradient(90, 40, W * 0.55, H * 0.62);
  glare.addColorStop(0, 'rgba(255, 224, 184, 0.07)');
  glare.addColorStop(0.4, 'rgba(255, 224, 184, 0)');
  ctx.fillStyle = glare;
  ctx.fillRect(0, 0, W, H);
}

function drawVignette(ctx, W, H) {
  const g = ctx.createLinearGradient(0, H * 0.72, 0, H);
  g.addColorStop(0, 'rgba(6, 9, 16, 0)');
  g.addColorStop(1, 'rgba(6, 9, 16, 0.34)');
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.72, W, H * 0.28);
}

export function renderScene(ctx, W, H, state, cam, view) {
  const pal = paletteFor(state);
  const hi = horizonInfo(cam);
  drawSky(ctx, cam, pal, W, H, hi);
  drawGroundBase(ctx, cam, pal, W, H, hi);
  drawSun(ctx, cam, pal, W, H, hi);
  drawClouds(ctx, cam, pal, state, W, H);
  drawDistantRidges(ctx, cam, pal, W, H, hi);
  drawTerrain(ctx, cam, pal, state, W, H);
  drawAerodrome(ctx, cam, state, pal);
  drawRings(ctx, cam, state, pal);
  if (view === 'chase') {
    drawAircraftShadow(ctx, cam, state, pal);
    drawTrails(ctx, cam, state, pal);
    drawAircraft(ctx, cam, state, pal);
  } else {
    drawCockpitFrame(ctx, cam, state, W, H);
  }
  drawParticles(ctx, cam, state, pal);
  drawVignette(ctx, W, H);
}
