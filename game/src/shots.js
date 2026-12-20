// Deterministic staged scenes for the four screenshots: each builds a real flight state in the
// simulation's own format, so the renderer draws exactly what the game draws during play.

import { createFlight } from './world.js';
import { flightBasis } from './math3d.js';

function seedTrail(state, steps = 24) {
  const basis = flightBasis(state.psi, state.pitch, state.roll);
  state.trail.left = [];
  state.trail.right = [];
  for (let i = steps; i >= 1; i -= 1) {
    const back = i * 0.62;
    const sway = Math.sin(i * 0.35) * 0.4;
    const base = {
      x: state.pos.x - basis.f.x * back + basis.right.x * sway,
      y: state.pos.y - basis.f.y * back + sway * 0.5,
      z: state.pos.z - basis.f.z * back + basis.right.z * sway,
    };
    state.trail.left.push({
      x: base.x - basis.right.x * 6.3,
      y: base.y + 0.2,
      z: base.z - basis.right.z * 6.3,
    });
    state.trail.right.push({
      x: base.x + basis.right.x * 6.3,
      y: base.y + 0.2,
      z: base.z + basis.right.z * 6.3,
    });
  }
}

export function stageShot(name, seed = 7) {
  if (name === 'chimney') {
    // Second real angle of the approach, kept for the screenshot picker.
    const st = createFlight('beacon-run', seed);
    st.phase = 'approach';
    for (let i = 0; i < st.rings.length - 1; i += 1) st.rings[i].passed = true;
    st.ringsPassed = st.rings.length - 1;
    st.nextRing = st.rings.length - 1;
    st.target = st.rings[st.rings.length - 1];
    st.targetKind = 'ring';
    st.score.beacons = st.ringsPassed * 100;
    st.pos = { x: 0, y: 39.4, z: -1050 };
    st.psi = 0.0;
    st.pitch = -0.045;
    st.roll = 0.08;
    st.speed = 56;
    st.throttle = 0.68;
    st.fuel = 71;
    st.hull = 96;
    st.time = 82;
    st.messages = [{ text: 'BEACON 8 — FINAL GATE', ttl: 2.5, kind: 'good' }];
    seedTrail(st);
    return { state: st, mode: 'flying', view: 'chase', seed: 11, selected: 0 };
  }

  if (name === 'cockpit') {
    const st = createFlight('beacon-run', seed);
    st.phase = 'course';
    for (let i = 0; i < 2; i += 1) st.rings[i].passed = true;
    st.ringsPassed = 2;
    st.nextRing = 2;
    st.target = st.rings[2];
    st.targetKind = 'ring';
    st.score.beacons = 200;
    st.pos = { x: 400, y: 146, z: 650 };
    st.psi = 0.76;
    st.pitch = 0.0;
    st.roll = -0.1;
    st.speed = 60;
    st.throttle = 0.74;
    st.fuel = 78;
    st.hull = 100;
    st.time = 48;
    st.messages = [{ text: 'BEACON 3/8 · +100', ttl: 2.2, kind: 'good' }];
    seedTrail(st);
    return { state: st, mode: 'flying', view: 'cockpit', seed: 5, selected: 0 };
  }

  if (name === 'landing') {
    const st = createFlight('beacon-run', seed);
    st.phase = 'approach';
    for (const r of st.rings) r.passed = true;
    st.ringsPassed = st.rings.length;
    st.nextRing = st.rings.length;
    st.target = st.threshold;
    st.targetKind = 'runway';
    st.score.beacons = 800;
    st.pos = { x: 0, y: 21.6, z: -560 };
    st.psi = 0;
    st.pitch = 0.035;
    st.roll = 0;
    st.speed = 44;
    st.throttle = 0.18;
    st.fuel = 64;
    st.hull = 100;
    st.time = 132;
    st.messages = [];
    seedTrail(st, 16);
    return { state: st, mode: 'flying', view: 'chase', seed: 7, selected: 0 };
  }

  if (name === 'title') {
    const st = createFlight('beacon-run', seed);
    st.phase = 'course';
    for (let i = 0; i < 3; i += 1) st.rings[i].passed = true;
    st.ringsPassed = 3;
    st.nextRing = 3;
    st.target = st.rings[3];
    st.targetKind = 'ring';
    st.score.beacons = 300;
    st.pos = { x: 500, y: 104, z: -470 };
    st.psi = 0.66;
    st.pitch = 0.02;
    st.roll = -0.2;
    st.speed = 56;
    st.throttle = 0.62;
    st.fuel = 80;
    st.hull = 100;
    st.time = 42;
    st.messages = [];
    seedTrail(st);
    return { state: st, mode: 'title', view: 'chase', seed: 3, selected: 0 };
  }

  if (name === 'debrief') {
    const st = createFlight('beacon-run', seed);
    st.phase = 'landed';
    for (const r of st.rings) r.passed = true;
    st.ringsPassed = st.rings.length;
    st.nextRing = st.rings.length;
    st.target = st.threshold;
    st.targetKind = 'runway';
    st.pos = { x: 0, y: 18.9, z: 120 };
    st.psi = 0;
    st.pitch = 0;
    st.roll = 0;
    st.speed = 0;
    st.throttle = 0;
    st.fuel = 62;
    st.hull = 100;
    st.time = 141.5;
    st.touchdownSink = -1.2;
    st.touchdownOffset = 1.4;
    st.touchdownSpeed = 41;
    st.score = { beacons: 800, landing: 315, hull: 120, time: 84, total: 1319 };
    st.messages = [];
    return { state: st, mode: 'debrief', view: 'chase', seed: 9, selected: 0 };
  }

  // Default: the cover approach scene.
  const st = createFlight('beacon-run', seed);
  st.phase = 'approach';
  for (let i = 0; i < st.rings.length - 1; i += 1) st.rings[i].passed = true;
  st.ringsPassed = st.rings.length - 1;
  st.nextRing = st.rings.length - 1;
  st.target = st.rings[st.rings.length - 1];
  st.targetKind = 'ring';
  st.score.beacons = st.ringsPassed * 100;
  st.pos = { x: 0, y: 39.4, z: -1050 };
  st.psi = 0.0;
  st.pitch = -0.045;
  st.roll = 0.08;
  st.speed = 56;
  st.throttle = 0.68;
  st.fuel = 71;
  st.hull = 96;
  st.time = 82;
  st.messages = [{ text: 'BEACON 8 — FINAL GATE', ttl: 2.5, kind: 'good' }];
  seedTrail(st);
  return { state: st, mode: 'flying', view: 'chase', seed: 11, selected: 0 };
}
