// Kestrel — Sundown Sortie: boot, the title/pause/debrief screen flow, the simulation loop and the
// screenshot staging entry point (?shot=chase|cockpit|landing|title|debrief&seed=N).

import { VIEW, STORAGE_KEY, CHASE_CAMERA, PALETTES } from './config.js';
import { MISSIONS, buildClouds } from './missions.js';
import { createFlight, stepFlight, stepParticlesOnly } from './world.js';
import { chaseCamera, cockpitCamera, flightBasis } from './math3d.js';
import { renderScene } from './render.js';
import { renderHUD, renderPanel } from './instruments.js';
import { drawTitle, drawDebrief, drawPaused } from './screens.js';
import { createInput } from './input.js';
import { KestrelAudio } from './audio.js';
import { stageShot } from './shots.js';
import { clamp } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = VIEW.width;
const H = VIEW.height;
canvas.width = W;
canvas.height = H;
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const audio = new KestrelAudio();

let mode = 'title';
let selected = 0;
let state = null;
let view = 'chase';
let endTimer = 0;
let newBest = false;
let uiBest = loadBest();
let lastTime = 0;
let input = null;

function loadBest() {
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function saveBest() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(uiBest));
  } catch {}
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function cameraFor(stateValue, viewName) {
  return viewName === 'cockpit' ? cockpitCamera(stateValue, VIEW) : chaseCamera(stateValue, VIEW);
}

function renderFrame(cam, showInstruments) {
  ctx.clearRect(0, 0, W, H);
  renderScene(ctx, W, H, state, cam, view);
  if (showInstruments) {
    renderHUD(ctx, W, H, state, cam, view);
    renderPanel(ctx, W, H, state, view);
    if (mode === 'paused') drawPaused(ctx, W, H);
  }
  if (mode === 'title') {
    drawTitle(ctx, W, H, state, { selected, best: uiBest, time: performance.now() / 1000 });
  } else if (mode === 'debrief') {
    drawDebrief(ctx, W, H, state, { best: uiBest, newBest, selected, time: performance.now() / 1000 });
  }
}

// ---- title backdrop: the Kestrel gliding a slow arc over the bay behind the menu ----
function setupTitleBackdrop() {
  state = createFlight('beacon-run', 7);
  state.phase = 'course';
  state.pos = { x: 470, y: 104, z: -470 };
  state.psi = 0.66;
  state.pitch = 0.02;
  state.roll = -0.18;
  state.speed = 56;
  state.throttle = 0.62;
  state.fuel = 80;
  state.hull = 100;
  state.ringsPassed = 3;
  state.nextRing = 3;
  state.score.beacons = 300;
  for (let i = 0; i < 3; i += 1) state.rings[i].passed = true;
  state.target = state.rings[3];
  state.targetKind = 'ring';
  state.clouds = buildClouds(11);
  state.messages = [];
  state.time = 42;
  state.trail.left = [];
  state.trail.right = [];
  view = 'chase';
}

let backdropAngle = 0.35;
function advanceTitleBackdrop(dt) {
  backdropAngle += dt * 0.11;
  state.time += dt;
  const radius = 280;
  const cx = 470;
  const cz = -500;
  state.pos.x = cx + Math.cos(backdropAngle) * radius;
  state.pos.z = cz + Math.sin(backdropAngle) * radius;
  state.pos.y = 108 + Math.sin(state.time * 0.45) * 10;
  state.psi = Math.atan2(-Math.sin(backdropAngle), Math.cos(backdropAngle));
  state.roll = -0.2 + Math.sin(state.time * 0.6) * 0.05;
  state.pitch = 0.02;
  // refresh the wingtip trails so the backdrop aircraft wears its pale wake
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

function goTitle() {
  mode = 'title';
  setupTitleBackdrop();
  endTimer = 0;
  audio.setEngine({ speed: 0, throttle: 0, running: false });
  announce('Kestrel Sundown Sortie title screen');
}

function startMission(index) {
  selected = index;
  const mission = MISSIONS[index];
  state = createFlight(mission.id, (Date.now() % 90000) + 3);
  state.clouds = buildClouds(index * 37 + 11);
  view = 'chase';
  mode = 'flying';
  endTimer = 0;
  newBest = false;
  audio.ensure();
  audio.event('start');
  announce(`${mission.name} started: ${mission.goal}`);
}

function finishRun() {
  const landed = state.phase === 'landed';
  const mission = state.mission;
  const prev = uiBest[mission.bestKey] || 0;
  newBest = state.score.total > prev;
  if (newBest) {
    uiBest[mission.bestKey] = state.score.total;
    saveBest();
  }
  mode = 'debrief';
  audio.event(landed ? 'landed' : 'crash');
  audio.setEngine({ speed: 0, throttle: 0, running: false });
  announce(landed ? `Landed. Score ${state.score.total}` : `Crashed: ${state.crashCause}`);
}

function drainEvents() {
  if (!state.events.length) return;
  for (const ev of state.events) {
    audio.event(ev.type);
    if (ev.type === 'ring') announce(`Beacon ${ev.index + 1} of ${state.rings.length}`);
    if (ev.type === 'all-clear') announce('All beacons clear. Land at Kestrel Point.');
    if (ev.type === 'liftoff') announce('Airborne');
  }
  state.events.length = 0;
}

function update(dt) {
  if (mode === 'title') {
    advanceTitleBackdrop(dt);
    renderFrame(cameraFor(state, 'chase'), false);
    return;
  }
  if (mode === 'flying') {
    const inp = input.pollFlight();
    stepFlight(state, inp, dt);
    drainEvents();
    if ((state.phase === 'landed' || state.phase === 'crashed') && endTimer === 0) {
      endTimer = state.phase === 'landed' ? 0.55 : 1.55;
    }
    if (endTimer > 0) {
      endTimer -= dt;
      if (endTimer <= 0) finishRun();
    }
    const cam = cameraFor(state, view);
    renderFrame(cam, true);
    if (mode === 'flying') {
      audio.setEngine({
        speed: state.speed,
        throttle: state.throttle,
        boost: state.boost,
        running: state.phase !== 'landed' && state.phase !== 'crashed',
      });
    }
    return;
  }
  if (mode === 'paused') {
    renderFrame(cameraFor(state, view), true);
    return;
  }
  if (mode === 'debrief') {
    stepParticlesOnly(state, dt);
    renderFrame(cameraFor(state, view), true);
  }
}

function loop(ts) {
  const dt = lastTime === 0 ? 0.016 : clamp((ts - lastTime) / 1000, 0.001, 0.05);
  lastTime = ts;
  try {
    update(dt);
  } catch (err) {
    console.error('frame error', err);
  }
  window.requestAnimationFrame(loop);
}

// ---- screenshot staging: one deterministic frame, no loop, no audio ----
if (shotName) {
  const shot = stageShot(shotName, Number(params.get('seed') || 7));
  state = shot.state;
  mode = shot.mode;
  view = shot.view;
  selected = shot.selected ?? 0;
  state.clouds = buildClouds(shot.seed || 7);
  if (shotName === 'title') {
    // keep the title screen's card best scores readable in the staged frame
    uiBest = { 'beacon-run': 1319, 'squall-ferry': 0, 'dusk-patrol': 0 };
  }
  const drawShot = () => {
    const cam = cameraFor(state, view);
    renderFrame(cam, mode === 'flying');
  };
  drawShot();
  window.requestAnimationFrame(() => {
    drawShot();
    window.__shotReady = true;
    window.__shotInfo = JSON.stringify({
      shot: shotName,
      mode,
      view,
      phase: state.phase,
      rings: state.ringsPassed,
      alt: Math.round(state.pos.y),
      speed: Math.round(state.speed),
    });
  });
} else {
  input = createInput(canvas, {
    onPress(code) {
      if (mode === 'title') {
        if (code === 'ArrowLeft' || code === 'KeyA') {
          selected = (selected + MISSIONS.length - 1) % MISSIONS.length;
          audio.ensure();
          audio.event('select');
        } else if (code === 'ArrowRight' || code === 'KeyD') {
          selected = (selected + 1) % MISSIONS.length;
          audio.ensure();
          audio.event('select');
        } else if (code === 'Enter' || code === 'Space') {
          startMission(selected);
        } else if (code === 'Digit1') {
          startMission(0);
        } else if (code === 'Digit2') {
          startMission(1);
        } else if (code === 'Digit3') {
          startMission(2);
        }
      } else if (mode === 'flying') {
        if (code === 'KeyC') {
          view = view === 'chase' ? 'cockpit' : 'chase';
          audio.event('select');
        } else if (code === 'KeyP' || code === 'Escape') {
          mode = 'paused';
          audio.event('select');
        } else if (code === 'KeyM') {
          audio.toggleMute();
        } else if (code === 'KeyR') {
          startMission(selected);
        }
      } else if (mode === 'paused') {
        if (code === 'KeyP' || code === 'Enter' || code === 'Space') {
          mode = 'flying';
        } else if (code === 'Escape') {
          goTitle();
        } else if (code === 'KeyR') {
          startMission(selected);
        }
      } else if (mode === 'debrief') {
        if (code === 'Enter' || code === 'Space' || code === 'KeyR') {
          startMission(selected);
        } else if (code === 'Escape') {
          goTitle();
        } else if (code === 'ArrowLeft' || code === 'ArrowRight') {
          const dir = code === 'ArrowRight' ? 1 : -1;
          selected = (selected + dir + MISSIONS.length) % MISSIONS.length;
          startMission(selected);
        }
      }
    },
    onPointerDown(nx, ny) {
      if (mode === 'title') {
        audio.ensure();
        const cards = [
          { x: 104, y: 318, w: 336, h: 196 },
          { x: 468, y: 318, w: 336, h: 196 },
          { x: 832, y: 318, w: 336, h: 196 },
        ];
        for (let i = 0; i < cards.length; i += 1) {
          const c = cards[i];
          if (nx >= c.x && nx <= c.x + c.w && ny >= c.y - 10 && ny <= c.y + c.h) {
            if (selected === i) startMission(i);
            else {
              selected = i;
              audio.event('select');
            }
            return;
          }
        }
      }
    },
  });
  selected = 0;
  goTitle();
  const tickDrag = () => {
    if (input) input.setDragEnabled(mode === 'flying');
    window.requestAnimationFrame(tickDrag);
  };
  tickDrag();
  window.requestAnimationFrame(loop);
}
