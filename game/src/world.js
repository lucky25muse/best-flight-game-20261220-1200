// Flight simulation for Kestrel: throttle and turn discipline, fuel, hull stress, beacon gates,
// takeoff roll, touchdown judgement and the three sortie phases. No drawing happens here.

import { FLIGHT, COURSE } from './config.js';
import { clamp, lerp, wrapAngle } from './random.js';
import { flightBasis, forwardVector, distance3 } from './math3d.js';
import { terrainHeight, RUNWAY, isOnRunway, SEA_LEVEL } from './terrain.js';
import { getMission, createCourse } from './missions.js';

export function createFlight(missionId, seed = 1) {
  const mission = getMission(missionId);
  const course = createCourse(mission);
  return {
    mission,
    seed,
    time: 0,
    phase: 'takeoff',
    pos: { x: RUNWAY.x, y: RUNWAY.y + 0.9, z: RUNWAY.z - 400 },
    psi: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0.08,
    boost: false,
    overstress: false,
    fuel: mission.fuel,
    hull: 100,
    rings: course.rings,
    threshold: course.threshold,
    nextRing: 0,
    ringsPassed: 0,
    wind: { x: mission.wind.x, z: mission.wind.z },
    events: [],
    messages: [],
    particles: [],
    trail: { left: [], right: [] },
    trailTick: 0,
    score: { beacons: 0, landing: 0, hull: 0, time: 0, total: 0 },
    touchdownSink: 0,
    touchdownOffset: 0,
    touchdownSpeed: 0,
    crashCause: '',
    landedEarly: false,
    target: course.rings[0] ?? course.threshold,
    targetKind: 'ring',
  };
}

function turbulenceNoise(state, offset = 0) {
  const t = state.time;
  return Math.sin(t * 2.3 + offset) * 0.6 + Math.sin(t * 5.1 + offset * 1.7) * 0.25 + Math.sin(t * 0.7 + 0.5) * 0.15;
}

function windAt(state) {
  const g = state.mission.gust;
  return {
    x: state.wind.x + Math.sin(state.time * 1.1) * g * 3.2,
    z: state.wind.z + Math.cos(state.time * 0.83 + 1.2) * g * 2.4,
  };
}

function burnFuel(state, dt, load) {
  const f = FLIGHT;
  const burn = (f.fuelIdleBurn + state.throttle * f.fuelThrottleBurn + (state.boost ? f.fuelBoostBurn : 0)) * state.mission.burnRate * load;
  state.fuel = Math.max(0, state.fuel - burn * dt);
  if (state.fuel === 0 && !state.fuelWarned) {
    state.fuelWarned = true;
    state.events.push({ type: 'fuel-out' });
    pushMessage(state, 'FUEL OUT — engine windmilling', 3.5, 'warn');
  }
}

function pushMessage(state, text, ttl = 2.4, kind = 'info') {
  state.messages.push({ text, ttl, kind });
  if (state.messages.length > 4) state.messages.shift();
}

function updateRings(state) {
  if (state.nextRing >= state.rings.length) return;
  const ring = state.rings[state.nextRing];
  const dx = state.pos.x - ring.x;
  const dy = state.pos.y - ring.y;
  const dz = state.pos.z - ring.z;
  const s = dx * ring.nx + dz * ring.nz;
  const perpX = dx - s * ring.nx;
  const perpZ = dz - s * ring.nz;
  const radial = Math.hypot(perpX, dy, perpZ);
  if (ring.prevS !== null) {
    const crossed = (ring.prevS < 0 && s >= 0) || (ring.prevS > 0 && s <= 0);
    if (crossed && radial <= ring.radius + 8) {
      ring.passed = true;
      state.ringsPassed += 1;
      state.nextRing += 1;
      state.score.beacons = state.ringsPassed * COURSE.ringPassBonus;
      state.fuel = Math.min(state.mission.fuel, state.fuel + COURSE.ringFuelBonus);
      state.events.push({ type: 'ring', index: ring.index });
      pushMessage(state, `BEACON ${ring.index + 1}/${state.rings.length} · +${COURSE.ringPassBonus}`, 2.2, 'good');
      if (state.nextRing >= state.rings.length) {
        state.phase = 'approach';
        state.target = state.threshold;
        state.targetKind = 'runway';
        state.events.push({ type: 'all-clear' });
        pushMessage(state, 'ALL BEACONS CLEAR — land at Kestrel Point', 4.2, 'good');
      } else {
        state.target = state.rings[state.nextRing];
      }
    } else if (crossed && radial > ring.radius + 8 && !ring.missed) {
      ring.missed = true;
      state.events.push({ type: 'miss', index: ring.index });
      pushMessage(state, `BEACON ${ring.index + 1} MISSED — circle back through it`, 3.2, 'warn');
    }
  }
  ring.prevS = s;
}

function updateTrail(state) {
  const basis = flightBasis(state.psi, state.pitch, state.roll);
  const left = {
    x: state.pos.x - basis.right.x * 6.3 + basis.up.x * 0.2 - basis.f.x * 0.8,
    y: state.pos.y - basis.right.y * 6.3 + basis.up.y * 0.2 - basis.f.y * 0.8,
    z: state.pos.z - basis.right.z * 6.3 + basis.up.z * 0.2 - basis.f.z * 0.8,
  };
  const right = {
    x: state.pos.x + basis.right.x * 6.3 + basis.up.x * 0.2 - basis.f.x * 0.8,
    y: state.pos.y + basis.right.y * 6.3 + basis.up.y * 0.2 - basis.f.y * 0.8,
    z: state.pos.z + basis.right.z * 6.3 + basis.up.z * 0.2 - basis.f.z * 0.8,
  };
  state.trail.left.push(left);
  state.trail.right.push(right);
  if (state.trail.left.length > 22) state.trail.left.shift();
  if (state.trail.right.length > 22) state.trail.right.shift();
}

function spawnCrash(state, cause) {
  state.phase = 'crashed';
  state.crashCause = cause;
  state.events.push({ type: 'crash', cause });
  for (let i = 0; i < 42; i += 1) {
    const a = (i / 42) * Math.PI * 2;
    const sp = 6 + ((i * 37) % 23);
    state.particles.push({
      x: state.pos.x,
      y: state.pos.y + 1.2,
      z: state.pos.z,
      vx: Math.cos(a) * sp,
      vy: 7 + ((i * 13) % 18),
      vz: Math.sin(a) * sp,
      ttl: 1.4 + ((i * 7) % 10) / 10,
      age: 0,
      size: 1.6 + ((i * 5) % 7) * 0.5,
      kind: i % 3 === 0 ? 'smoke' : 'fire',
    });
  }
}

function finishMission(state, landed) {
  if (state.phase === 'landed' || state.phase === 'crashed') return;
  const beacons = state.ringsPassed * COURSE.ringPassBonus;
  let landing = 0;
  let hullPart = 0;
  let timePart = 0;
  if (landed) {
    state.phase = 'landed';
    state.events.push({ type: 'landed' });
    const allRings = state.ringsPassed === state.rings.length;
    state.landedEarly = !allRings;
    const scale = allRings ? 1 : 0.35;
    const centerBonus = 70 * Math.max(0, 1 - Math.abs(state.touchdownOffset) / RUNWAY.halfWidth);
    const smoothBonus = 70 * Math.max(0, 1 - Math.abs(state.touchdownSink) / FLIGHT.touchdownSinkLimit);
    const speedBonus = 40 * Math.max(0, 1 - state.touchdownSpeed / 80);
    landing = Math.round((COURSE.landingBase + centerBonus + smoothBonus + speedBonus) * scale);
    hullPart = Math.round((state.hull / 100) * COURSE.hullBonusMax);
    timePart = allRings ? Math.max(0, Math.round((state.mission.parTime - state.time) * COURSE.timeBonusPerSecond)) : 0;
  } else {
    hullPart = 0;
  }
  state.score.beacons = beacons;
  state.score.landing = landing;
  state.score.hull = hullPart;
  state.score.time = timePart;
  state.score.total = beacons + landing + hullPart + timePart;
}

function stepParticles(state, dt) {
  for (const p of state.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vy -= 9.2 * dt;
    if (p.y < terrainHeight(p.x, p.z)) p.y = terrainHeight(p.x, p.z);
  }
  state.particles = state.particles.filter((p) => p.age < p.ttl);
}

function stepMessages(state, dt) {
  for (const m of state.messages) m.ttl -= dt;
  state.messages = state.messages.filter((m) => m.ttl > 0);
}

export function stepFlight(state, input, dt) {
  const f = FLIGHT;
  stepMessages(state, dt);
  if (state.phase === 'landed' || state.phase === 'crashed') {
    state.time += dt;
    stepParticles(state, dt);
    return;
  }
  state.time += dt;
  state.throttle = clamp(state.throttle + input.throttleDelta * 0.85 * dt, 0, 1);
  state.boost = Boolean(input.boost) && state.throttle > 0.45 && state.fuel > 0.2 && state.phase !== 'rollout';

  if (state.phase === 'takeoff') {
    const thrust = state.throttle * f.maxThrust + (state.boost ? f.boostThrust : 0);
    const drag = f.dragLinear * state.speed + f.dragQuadratic * state.speed * state.speed;
    state.speed = clamp(state.speed + (thrust - drag) * dt, 0, f.maxSpeed);
    state.psi = wrapAngle(state.psi + input.roll * 0.14 * Math.min(1, state.speed / 28) * dt);
    state.pos.x += Math.sin(state.psi) * state.speed * dt;
    state.pos.z += Math.cos(state.psi) * state.speed * dt;
    state.pos.y = RUNWAY.y + 0.9;
    burnFuel(state, dt, 0.7);
    const pastEnd = state.pos.z > RUNWAY.z + RUNWAY.halfLength - 20;
    if (state.speed >= f.liftOffSpeed && (input.pitch > 0.08 || pastEnd || state.speed > f.liftOffSpeed + 12)) {
      state.phase = 'course';
      state.pitch = 0.1;
      state.pos.y = RUNWAY.y + 1.6;
      state.events.push({ type: 'liftoff' });
      pushMessage(state, 'AIRBORNE — climb to beacon 1', 2.6, 'info');
    }
    return;
  }

  if (state.phase === 'rollout') {
    state.throttle = 0;
    state.boost = false;
    state.roll = lerp(state.roll, 0, Math.min(1, dt * 6));
    state.pitch = lerp(state.pitch, 0, Math.min(1, dt * 6));
    state.psi = wrapAngle(state.psi + input.roll * 0.3 * Math.min(1, state.speed / 35) * dt);
    state.speed = Math.max(0, state.speed - (f.brakeDecel + 0.012 * state.speed * state.speed) * dt);
    state.pos.x += Math.sin(state.psi) * state.speed * dt;
    state.pos.z += Math.cos(state.psi) * state.speed * dt;
    state.pos.y = RUNWAY.y + 0.9;
    if (state.pos.z > RUNWAY.z + RUNWAY.halfLength + 30) {
      state.pos.z = RUNWAY.z + RUNWAY.halfLength + 30;
      state.speed = 0;
    }
    if (state.speed < 9) finishMission(state, true);
    return;
  }

  // ---- airborne ----
  const gust = state.mission.gust;
  const targetRoll = clamp(input.roll * 0.92 + turbulenceNoise(state) * gust * 0.32, -f.maxRoll, f.maxRoll);
  state.roll += (targetRoll - state.roll) * Math.min(1, dt * 3.4);

  const speedFactor = clamp(state.speed / 55, 0.35, 1.3);
  state.pitch += (input.pitch * f.pitchRate * (0.55 + 0.5 * speedFactor) + turbulenceNoise(state, 17.3) * gust * 0.2) * dt;
  if (state.speed < 34) state.pitch -= (34 - state.speed) * 0.012 * dt;
  state.pitch = clamp(state.pitch, f.minPitch, f.maxPitch);

  const turnRate = (f.gravity / Math.max(state.speed, 26)) * Math.tan(clamp(state.roll, -1.15, 1.15)) * f.turnFactor;
  state.psi = wrapAngle(state.psi + turnRate * dt);

  const fuelOk = state.fuel > 0.01;
  const thrust = fuelOk ? state.throttle * f.maxThrust * (state.boost ? 1.46 : 1) : 0;
  const drag = f.dragLinear * state.speed + f.dragQuadratic * state.speed * state.speed + Math.abs(state.roll) * 0.55;
  state.speed = clamp(state.speed + (thrust - drag - f.gravity * Math.sin(state.pitch)) * dt, f.minSpeed, f.maxSpeed + 12);

  state.overstress = state.speed > f.overspeedLimit;
  if (state.overstress) {
    state.hull = Math.max(0, state.hull - (state.speed - f.overspeedLimit) * 0.6 * dt);
    if (!state.overstressWarned) {
      state.overstressWarned = true;
      pushMessage(state, 'OVERSPEED — ease the throttle', 2.4, 'warn');
    }
  } else {
    state.overstressWarned = false;
  }

  const fwd = forwardVector(state.psi, state.pitch);
  const wind = windAt(state);
  state.pos.x += (fwd.x * state.speed + wind.x) * dt;
  state.pos.y += fwd.y * state.speed * dt;
  state.pos.z += (fwd.z * state.speed + wind.z) * dt;
  if (state.pos.y > f.ceiling) {
    state.pos.y = f.ceiling;
    if (state.pitch > 0) state.pitch *= 0.5;
  }

  burnFuel(state, dt, 0.35 + state.throttle * 0.65 + (state.boost ? 0.7 : 0));
  updateRings(state);

  state.trailTick += dt;
  if (state.trailTick > 0.05) {
    state.trailTick = 0;
    updateTrail(state);
  }

  // Ground contact: the runway accepts a gentle, level, aligned touchdown; anything else is a crash.
  const onRunway = isOnRunway(state.pos.x, state.pos.z);
  const ground = onRunway ? RUNWAY.y : terrainHeight(state.pos.x, state.pos.z);
  const agl = state.pos.y - ground;
  if (state.hull <= 0) {
    spawnCrash(state, 'airframe failure');
    return;
  }
  if (agl <= 0.9) {
    const sink = state.speed * Math.sin(state.pitch);
    const aligned = Math.abs(state.roll) < f.touchdownRollLimit;
    const gentle = sink >= -f.touchdownSinkLimit;
    const onStrip = onRunway && Math.abs(state.pos.x - RUNWAY.x) < RUNWAY.halfWidth - 2;
    if (onStrip && gentle && aligned && state.speed < 92) {
      state.touchdownSink = sink;
      state.touchdownOffset = state.pos.x - RUNWAY.x;
      state.touchdownSpeed = state.speed;
      state.phase = 'rollout';
      state.pos.y = RUNWAY.y + 0.9;
      state.pitch = 0;
      state.roll = 0;
      state.events.push({ type: 'touchdown' });
      pushMessage(state, 'TOUCHDOWN — brakes', 2.6, 'good');
    } else {
      let cause = 'flew into terrain';
      if (onRunway) cause = !aligned ? 'wingtip strike on landing' : !gentle ? 'hard landing' : 'long landing runout';
      else if (ground <= SEA_LEVEL) cause = 'ditched in the sea';
      spawnCrash(state, cause);
    }
  }
}

export function stepParticlesOnly(state, dt) {
  stepMessages(state, dt);
  stepParticles(state, dt);
}

export function computeBestLandingScore(state) {
  return state.score.total;
}
