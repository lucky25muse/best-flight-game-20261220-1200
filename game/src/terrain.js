// The archipelago world: one deterministic height field that carves the coastline, the hills,
// the airstrip plateau and the low southern approach corridor, plus slope and surface queries.

import { clamp, lerp, smoothstep } from './random.js';

export const SEA_LEVEL = 0;

export const RUNWAY = {
  x: 0,
  z: 0,
  halfLength: 450,
  halfWidth: 24,
  y: 18,
  heading: 0,
};

export function rawHeight(x, z) {
  const coast =
    Math.sin(x * 0.0013 + 0.9) * Math.cos(z * 0.0011 - 0.6) +
    0.55 * Math.sin((x + 0.6 * z) * 0.0017 + 1.4) +
    0.3 * Math.sin((x * 0.7 - z) * 0.0029 + 2.2);
  let land = smoothstep(-0.05, 0.5, coast + 0.25);
  const pen = Math.exp(-((x * x) / (950 * 950) + ((z + 100) * (z + 100)) / (1150 * 1150)));
  land = clamp(land + 0.75 * pen, 0, 1);
  const hills = 0.5 + 0.5 * Math.sin(x * 0.0026 + 1.1) * Math.cos(z * 0.0021 - 0.8);
  const ridge = hills * hills;
  const peak = 0.5 + 0.5 * Math.sin((x * 0.6 + z * 0.8) * 0.0012 + 0.4);
  const height = -16 + land * (22 + 85 * ridge + 55 * peak * peak);
  return height;
}

export function terrainHeight(x, z) {
  let h = rawHeight(x, z);

  // Flatten the airstrip plateau into a headland at RUNWAY.y.
  const dx = Math.max(0, Math.abs(x - RUNWAY.x) - 95);
  const dz = Math.max(0, Math.abs(z - RUNWAY.z) - 520);
  const d = Math.hypot(dx, dz);
  const plateau = 1 - smoothstep(0, 280, d);
  h = lerp(h, RUNWAY.y, plateau);

  // A low coastal corridor along the southern approach keeps the final leg clear of hills.
  if (z < -445) {
    const along = smoothstep(-445, -560, z) * (1 - smoothstep(-2100, -2600, z));
    const across = 1 - smoothstep(110, 420, Math.abs(x));
    const w = along * across;
    h = lerp(h, Math.min(h, 6), w);
  }
  return h;
}

export function terrainSlope(x, z) {
  const e = 6;
  const hx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const hz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  return { dx: hx / (2 * e), dz: hz / (2 * e), h: terrainHeight(x, z) };
}

export function isOnRunway(x, z) {
  const r = RUNWAY;
  return Math.abs(x - r.x) <= r.halfWidth && Math.abs(z - r.z) <= r.halfLength;
}

export function groundLevelAt(x, z) {
  if (isOnRunway(x, z)) return RUNWAY.y;
  return terrainHeight(x, z);
}

// Terrain colours: low shore sand, grass on the flats, olive-brown on the slopes, pale rock on peaks.
export function landColor(height) {
  if (height < 2) return [214, 182, 128];
  if (height < 14) return [176, 162, 110];
  if (height < 42) return [104, 126, 82];
  if (height < 82) return [120, 112, 78];
  if (height < 120) return [136, 120, 98];
  return [176, 166, 150];
}
