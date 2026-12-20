// Small 3D vector toolkit and the two cameras the game uses: a chase camera behind the aircraft
// and a cockpit camera at the pilot's eye, both projecting the world with a simple pinhole model.

export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const mul = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a, b) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
export const length = (a) => Math.hypot(a.x, a.y, a.z);
export const normalize = (a) => {
  const l = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};
export const mix3 = (a, b, t) => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: a.z + (b.z - a.z) * t,
});

// Heading psi: 0 is north (+z), positive clockwise toward east (+x). Pitch up is positive.
export function forwardVector(psi, pitch) {
  const cp = Math.cos(pitch);
  return { x: Math.sin(psi) * cp, y: Math.sin(pitch), z: Math.cos(psi) * cp };
}

// Orthonormal aircraft frame: forward f, right wing r, up u. A positive roll banks right.
export function flightBasis(psi, pitch, roll) {
  const f = forwardVector(psi, pitch);
  const r0 = { x: Math.cos(psi), y: 0, z: -Math.sin(psi) };
  const u0 = cross(f, r0);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const right = { x: r0.x * cr - u0.x * sr, y: r0.y * cr - u0.y * sr, z: r0.z * cr - u0.z * sr };
  const up = { x: u0.x * cr + r0.x * sr, y: u0.y * cr + r0.y * sr, z: u0.z * cr + r0.z * sr };
  return { f, right, up };
}

export function makeCamera(pos, fwd, right, up, width, height, fovDegrees) {
  const focal = (width * 0.5) / Math.tan((fovDegrees * Math.PI) / 360);
  return { pos, fwd, right, up, focal, cx: width * 0.5, cy: height * 0.5, width, height };
}

export function chaseCamera(state, view) {
  const { f, right } = flightBasis(state.psi, state.pitch, state.roll);
  const dist = 26;
  const height = 4.6;
  const camPos = {
    x: state.pos.x - f.x * dist + right.x * 0.0,
    y: state.pos.y - f.y * dist + height,
    z: state.pos.z - f.z * dist + right.z * 0.0,
  };
  const target = {
    x: state.pos.x + f.x * 30,
    y: state.pos.y + f.y * 30 + 0.8,
    z: state.pos.z + f.z * 30,
  };
  const camFwd = normalize(sub(target, camPos));
  const worldUp = { x: 0, y: 1, z: 0 };
  const camRight = normalize(cross(worldUp, camFwd));
  const camUp = cross(camFwd, camRight);
  return makeCamera(camPos, camFwd, camRight, camUp, view.width, view.height, view.fovDegrees);
}

export function cockpitCamera(state, view) {
  const { f, right, up } = flightBasis(state.psi, state.pitch, state.roll);
  const eye = {
    x: state.pos.x + up.x * 1.08 + f.x * 0.4,
    y: state.pos.y + up.y * 1.08 + f.y * 0.4,
    z: state.pos.z + up.z * 1.08 + f.z * 0.4,
  };
  // Look slightly down so the nose and the runway ahead sit just under the horizon line.
  const look = normalize(sub(f, mul(up, 0.045)));
  return makeCamera(eye, look, right, up, view.width, view.height, view.fovDegrees);
}

export function project(cam, p) {
  const dx = p.x - cam.pos.x;
  const dy = p.y - cam.pos.y;
  const dz = p.z - cam.pos.z;
  const zc = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
  if (zc < 0.15) return { x: 0, y: 0, z: zc, behind: true };
  const xc = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
  const yc = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
  return {
    x: cam.cx + (cam.focal * xc) / zc,
    y: cam.cy - (cam.focal * yc) / zc,
    z: zc,
    behind: false,
  };
}

export function bearingTo(from, to) {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

export function distance3(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
