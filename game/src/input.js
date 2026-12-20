// Keyboard and mouse input: flight controls polled each frame, a mouse-drag stick for pointer
// pilots, and discrete key presses routed to the game's screen flow.

import { clamp } from './random.js';

const CAPTURE = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyS', 'KeyA', 'KeyD',
  'ShiftLeft', 'ShiftRight', 'Enter', 'Escape', 'KeyC', 'KeyP', 'KeyM', 'KeyR', 'KeyI', 'KeyJ',
  'KeyK', 'KeyL',
]);

export function createInput(canvas, handlers = {}) {
  const keys = new Set();
  const drag = { active: false, startX: 0, startY: 0, x: 0, y: 0 };
  let dragEnabled = false;

  const onKeyDown = (e) => {
    if (e.repeat) {
      if (CAPTURE.has(e.code)) e.preventDefault();
      return;
    }
    if (CAPTURE.has(e.code)) e.preventDefault();
    keys.add(e.code);
    if (handlers.onPress) handlers.onPress(e.code);
  };
  const onKeyUp = (e) => {
    keys.delete(e.code);
  };
  const onBlur = () => {
    keys.clear();
    drag.active = false;
    drag.x = 0;
    drag.y = 0;
  };
  const onPointerDown = (e) => {
    const rect = canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 1280;
    const ny = ((e.clientY - rect.top) / rect.height) * 720;
    canvas.setPointerCapture?.(e.pointerId);
    if (dragEnabled) {
      drag.active = true;
      drag.startX = e.clientX;
      drag.startY = e.clientY;
      drag.x = 0;
      drag.y = 0;
    }
    if (handlers.onPointerDown) handlers.onPointerDown(nx, ny);
  };
  const onPointerMove = (e) => {
    if (!drag.active) return;
    drag.x = clamp((e.clientX - drag.startX) / 150, -1, 1);
    drag.y = clamp((e.clientY - drag.startY) / 130, -1, 1);
  };
  const onPointerUp = () => {
    drag.active = false;
    drag.x = 0;
    drag.y = 0;
  };
  const onContextMenu = (e) => e.preventDefault();

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('contextmenu', onContextMenu);

  return {
    setDragEnabled(enabled) {
      dragEnabled = enabled;
      if (!enabled) {
        drag.active = false;
        drag.x = 0;
        drag.y = 0;
      }
    },
    pollFlight() {
      const k = keys;
      let pitch = 0;
      let roll = 0;
      let throttleDelta = 0;
      if (k.has('ArrowUp') || k.has('KeyI')) pitch += 1;
      if (k.has('ArrowDown') || k.has('KeyK')) pitch -= 1;
      if (k.has('ArrowRight') || k.has('KeyL')) roll += 1;
      if (k.has('ArrowLeft') || k.has('KeyJ')) roll -= 1;
      if (k.has('KeyW')) throttleDelta += 1;
      if (k.has('KeyS')) throttleDelta -= 1;
      const boost = k.has('ShiftLeft') || k.has('ShiftRight') || k.has('Space');
      if (drag.active) {
        pitch += -drag.y;
        roll += drag.x;
      }
      return {
        pitch: clamp(pitch, -1, 1),
        roll: clamp(roll, -1, 1),
        throttleDelta,
        boost,
      };
    },
  };
}
