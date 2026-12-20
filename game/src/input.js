// Keyboard + mouse controls. Keys steer, the mouse can steer too (hold the
// pointer off-centre), the wheel works the throttle, clicks hit menu cards.

import { clamp } from './config.js';

export class Input {
  constructor(canvas, callbacks) {
    this.keys = new Set();
    this.mouseX = 0.5; this.mouseY = 0.5;
    this.mouseSteer = false;
    this.wheelThrottle = 0;
    this.callbacks = callbacks;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) callbacks.onKey(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      this.mouseY = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    });
    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      callbacks.onClick((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height);
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheelThrottle += e.deltaY < 0 ? 0.06 : -0.06;
    }, { passive: false });
  }

  down(...codes) { return codes.some((c) => this.keys.has(c)); }

  /** Current control commands for the flight model. */
  controls() {
    let pitchCmd = 0, rollCmd = 0, rudder = 0, throttleDelta = 0;
    if (this.down('ArrowUp', 'KeyI')) pitchCmd -= 1;        // stick forward: nose down
    if (this.down('ArrowDown', 'KeyK')) pitchCmd += 1;      // stick back: nose up
    if (this.down('ArrowLeft', 'KeyA')) rollCmd -= 1;
    if (this.down('ArrowRight', 'KeyD')) rollCmd += 1;
    if (this.down('KeyQ')) rudder -= 1;
    if (this.down('KeyE')) rudder += 1;
    if (this.down('KeyW', 'ShiftLeft', 'ShiftRight')) throttleDelta += 0.55;
    if (this.down('KeyS', 'ControlLeft', 'ControlRight')) throttleDelta -= 0.55;

    if (this.mouseSteer) {
      const mx = (this.mouseX - 0.5) * 2;
      const my = (this.mouseY - 0.5) * 2;
      if (Math.abs(mx) > 0.08) rollCmd = clamp(mx * 1.5, -1, 1);
      if (Math.abs(my) > 0.08) pitchCmd = clamp(-my * 1.35, -1, 1);
    }
    if (this.wheelThrottle !== 0) {
      throttleDelta += this.wheelThrottle * 8;
      this.wheelThrottle = 0;
    }
    return {
      pitchCmd, rollCmd, rudder, throttleDelta,
      flaps: this.down('KeyF') || this.flapsLatched,
      braking: this.down('KeyB', 'Space'),
    };
  }
}
