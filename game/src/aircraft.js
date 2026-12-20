// Kestrel's airframe mesh: an original single-engine, low-wing patrol monoplane built from
// hand-authored polygons in local coordinates (x right, y up, z forward), ready to be lit and
// projected by the renderer. The propeller disc and the nav lights are separate overlay pieces.

import { AIRCRAFT_COLORS as C } from './config.js';

const RING_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315].map((d) => (d * Math.PI) / 180);

function octagonRing(z, halfWidth, halfHeight, yCenter) {
  return RING_ANGLES.map((a) => [Math.cos(a) * halfWidth, yCenter + Math.sin(a) * halfHeight, z]);
}

function quad(a, b, c, d, color, kind = 'skin') {
  return { pts: [a, b, c, d], color, kind };
}

export function buildAircraftMesh() {
  const faces = [];

  // ---- fuselage: a loft of octagonal bulkheads from spinner to tail ----
  const bulkheads = [
    [5.6, 0.03, 0.03, 0.0],
    [5.0, 0.3, 0.3, -0.02],
    [4.2, 0.52, 0.54, 0.0],
    [3.0, 0.62, 0.66, 0.06],
    [1.6, 0.66, 0.72, 0.1],
    [0.0, 0.62, 0.68, 0.1],
    [-1.8, 0.5, 0.56, 0.14],
    [-3.6, 0.32, 0.37, 0.2],
    [-5.0, 0.16, 0.2, 0.26],
    [-5.6, 0.06, 0.08, 0.3],
  ];
  const rings = bulkheads.map(([z, w, h, yc]) => octagonRing(z, w, h, yc));
  for (let i = 0; i < rings.length - 1; i += 1) {
    const rear = rings[i];
    const front = rings[i + 1];
    const zMid = (bulkheads[i][0] + bulkheads[i + 1][0]) / 2;
    for (let k = 0; k < 8; k += 1) {
      const k2 = (k + 1) % 8;
      const a0 = RING_ANGLES[k];
      const a1 = RING_ANGLES[k2];
      const midAngle = (a0 + a1) / 2;
      let color = Math.sin(midAngle) >= -0.2 ? C.upper : C.lower;
      if (Math.abs(Math.cos(midAngle)) > 0.7 && zMid > 0.4 && zMid < 1.8) color = C.accent;
      if (zMid > 4.4) color = C.nose;
      faces.push(quad(front[k], front[k2], rear[k2], rear[k], color, 'fuselage'));
    }
  }
  // spinner tip
  faces.push({
    pts: [
      [0, 0.0, 6.05],
      [0.08, 0.06, 5.62],
      [0.08, -0.06, 5.62],
      [-0.08, -0.06, 5.62],
      [-0.08, 0.06, 5.62],
    ],
    color: C.accent,
    kind: 'spinner',
  });

  // ---- canopy bubble over the cockpit ----
  const canopyStations = [
    [1.05, 0.42, 0.58, 0.72],
    [1.75, 0.5, 0.66, 0.7],
    [2.5, 0.44, 0.6, 0.6],
    [3.15, 0.28, 0.42, 0.44],
  ];
  const canopyPts = canopyStations.map(([z, rx, ry, yc]) =>
    [0, 60, 120, 180].map((deg) => {
      const a = (deg * Math.PI) / 180;
      return [Math.cos(a) * rx, yc + Math.sin(a) * ry, z];
    }),
  );
  for (let i = 0; i < canopyPts.length - 1; i += 1) {
    for (let k = 0; k < 3; k += 1) {
      faces.push(quad(canopyPts[i][k + 1], canopyPts[i + 1][k + 1], canopyPts[i + 1][k], canopyPts[i][k], C.canopy, 'canopy'));
    }
  }

  // ---- wings: low wing with dihedral and a coral outer panel ----
  const wingStations = [
    [0.55, 2.0, -0.52, 0.14, 0.08],
    [3.4, 1.68, -0.44, 0.12, 0.3],
    [5.3, 1.14, -0.32, 0.08, 0.46],
    [6.44, 0.86, -0.24, 0.04, 0.54],
  ];
  for (const side of [-1, 1]) {
    for (let i = 0; i < wingStations.length - 1; i += 1) {
      const [x0, le0, te0, th0, y0] = wingStations[i];
      const [x1, le1, te1, th1, y1] = wingStations[i + 1];
      const cTop = i === wingStations.length - 2 ? C.accent : C.upper;
      const cBot = i === wingStations.length - 2 ? C.accent : C.lower;
      // top surface
      faces.push(quad([side * x0, y0 + th0, le0], [side * x1, y1 + th1, le1], [side * x1, y1 + th1, te1], [side * x0, y0 + th0, te0], cTop, 'wing'));
      // bottom surface
      faces.push(quad([side * x0, y0 - th0, le0], [side * x0, y0 - th0, te0], [side * x1, y1 - th1, te1], [side * x1, y1 - th1, le1], cBot, 'wing'));
      // leading edge
      faces.push(quad([side * x0, y0 + th0, le0], [side * x0, y0 - th0, le0], [side * x1, y1 - th1, le1], [side * x1, y1 + th1, le1], C.nose, 'wing'));
    }
    // wingtip cap
    const [xt, le, te, th, yt] = wingStations[wingStations.length - 1];
    faces.push(quad([side * xt, yt + th, le], [side * xt, yt + th, te], [side * xt, yt - th, te], [side * xt, yt - th, le], C.accent, 'wing'));
  }

  // ---- horizontal stabiliser ----
  const stabStations = [
    [0.2, -4.1, -5.5, 0.08, 0.42],
    [1.5, -4.35, -5.55, 0.06, 0.48],
    [2.3, -4.5, -5.55, 0.03, 0.52],
  ];
  for (const side of [-1, 1]) {
    for (let i = 0; i < stabStations.length - 1; i += 1) {
      const [x0, le0, te0, th0, y0] = stabStations[i];
      const [x1, le1, te1, th1, y1] = stabStations[i + 1];
      const c = i === stabStations.length - 2 ? C.accent : C.upper;
      faces.push(quad([side * x0, y0 + th0, le0], [side * x1, y1 + th1, le1], [side * x1, y1 + th1, te1], [side * x0, y0 + th0, te0], c, 'tail'));
      faces.push(quad([side * x0, y0 - th0, le0], [side * x0, y0 - th0, te0], [side * x1, y1 - th1, te1], [side * x1, y1 - th1, le1], C.lower, 'tail'));
    }
  }

  // ---- vertical fin ----
  const finThickness = 0.09;
  for (const side of [-1, 1]) {
    const x = side * finThickness;
    const c = C.upper;
    faces.push(quad([x, 0.34, -4.2], [x, 2.02, -5.02], [x, 2.02, -5.62], [x, 0.34, -5.52], c, 'tail'));
    faces.push(quad([x, 1.74, -5.0], [x, 2.02, -5.02], [x, 2.02, -5.62], [x, 1.74, -5.6], C.accent, 'tail'));
  }
  faces.push(quad([-finThickness, 2.02, -5.02], [finThickness, 2.02, -5.02], [finThickness, 2.02, -5.62], [-finThickness, 2.02, -5.62], C.accent, 'tail'));

  // ---- fixed landing gear ----
  const struts = [
    [-2.15, 0.02],
    [2.15, 0.02],
  ];
  for (const [x] of struts) {
    faces.push(quad([x - 0.07, 0.08, 0.72], [x + 0.07, 0.08, 0.72], [x + 0.07, -1.28, 0.62], [x - 0.07, -1.28, 0.62], C.gear, 'gear'));
    faces.push(quad([x - 0.07, 0.08, 0.52], [x + 0.07, 0.08, 0.52], [x + 0.07, -1.28, 0.42], [x - 0.07, -1.28, 0.42], C.gear, 'gear'));
    // wheel: an octagon disc in the x-plane
    const wheel = [];
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2;
      wheel.push([x + (x < 0 ? -0.12 : 0.12), -1.62 + Math.sin(a) * 0.4, 0.52 + Math.cos(a) * 0.4]);
    }
    faces.push({ pts: wheel, color: [22, 24, 28], kind: 'wheel' });
  }
  // tail wheel
  faces.push({ pts: [[-0.04, -0.18, -4.85], [0.04, -0.18, -4.85], [0.04, -0.62, -4.9], [-0.04, -0.62, -4.9]], color: C.gear, kind: 'gear' });

  // ---- antenna mast and belly beacon ----
  faces.push(quad([-0.03, 0.86, -0.6], [0.03, 0.86, -0.6], [0.03, 1.35, -0.95], [-0.03, 1.35, -0.95], C.nose, 'aerial'));

  const lights = [
    { pos: [-6.46, 0.56, 0.3], color: C.wingtipLeft, size: 0.2 },
    { pos: [6.46, 0.56, 0.3], color: C.wingtipRight, size: 0.2 },
    { pos: [0, 2.08, -5.55], color: [255, 250, 236], size: 0.16 },
    { pos: [0, -0.62, -1.5], color: [255, 96, 72], size: 0.14 },
  ];

  return {
    faces,
    lights,
    propeller: { z: 5.95, radius: 1.42, hub: 0.26 },
  };
}
