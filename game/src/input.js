// input.js — mouse and keyboard for Hammer & House.
// Mouse aims, hold-and-release charges power, Q/E (or the on-screen button)
// flips the handle/curl, Space also charges and sweeps, arrows fine-aim,
// Enter throws at the shown power, M mutes, R restarts.

export class Input {
  constructor(canvas, handlers) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.mouse = { x: 900, y: 408, down: false, movedAt: 0, speed: 0 };
    this.keys = new Set();
    this.bind();
  }

  // Convert a pointer event to canvas coordinates (canvas scales to fit).
  toCanvas(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (this.canvas.width / rect.width),
      y: (event.clientY - rect.top) * (this.canvas.height / rect.height),
    };
  }

  bind() {
    const h = this.handlers;
    this.canvas.addEventListener('pointermove', (event) => {
      const p = this.toCanvas(event);
      const now = performance.now();
      const dt = Math.max(1, now - this.mouse.movedAt);
      this.mouse.speed = Math.hypot(p.x - this.mouse.x, p.y - this.mouse.y) / dt * 1000;
      this.mouse.x = p.x; this.mouse.y = p.y; this.mouse.movedAt = now;
      h.onAim(p.x, p.y);
    });
    this.canvas.addEventListener('pointerdown', (event) => {
      this.canvas.setPointerCapture(event.pointerId);
      const p = this.toCanvas(event);
      this.mouse.down = true;
      h.onPress(p.x, p.y);
    });
    const release = (event) => {
      if (!this.mouse.down) return;
      this.mouse.down = false;
      const p = this.toCanvas(event);
      h.onRelease(p.x, p.y);
    };
    this.canvas.addEventListener('pointerup', release);
    this.canvas.addEventListener('pointercancel', release);

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      const key = event.key.toLowerCase();
      this.keys.add(key);
      if (key === ' ') { event.preventDefault(); h.onPress(this.mouse.x, this.mouse.y, true); }
      else if (key === 'q' || key === 'e') h.onFlipCurl();
      else if (key === 'arrowleft') { event.preventDefault(); h.onNudgeAim(-0.0022); }
      else if (key === 'arrowright') { event.preventDefault(); h.onNudgeAim(0.0022); }
      else if (key === 'arrowup') { event.preventDefault(); h.onNudgePower(0.02); }
      else if (key === 'arrowdown') { event.preventDefault(); h.onNudgePower(-0.02); }
      else if (key === 'enter') h.onThrowKey();
      else if (key === 'm') h.onMute();
      else if (key === 'r') h.onRestart();
    });
    window.addEventListener('keyup', (event) => {
      const key = event.key.toLowerCase();
      this.keys.delete(key);
      if (key === ' ') h.onRelease(this.mouse.x, this.mouse.y, true);
    });
  }

  get spaceDown() { return this.keys.has(' '); }
}
