// Tastatur, Touch und Gamepad auf drei Werte abgebildet: Lenken, Nicken, Boost.
export class Input {
  constructor() {
    this.keys = new Set(); this.touch = new Set(); this.actions = {};
    const map = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'down', KeyW: 'down', ArrowDown: 'up', KeyS: 'up', Space: 'boost', ShiftLeft: 'boost', ShiftRight: 'boost' };
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.code !== 'Escape') return;
      const k = map[e.code];
      if (k && this.active) { this.keys.add(k); e.preventDefault(); return; }
      if (!e.repeat) this.actions[e.code]?.(e);
    });
    addEventListener('keyup', (e) => { const k = map[e.code]; if (k) this.keys.delete(k); });
    addEventListener('blur', () => this.clear());
    this.active = false;
  }
  bindTouch(root) {
    for (const el of root.querySelectorAll('[data-hold]')) {
      const k = el.dataset.hold, on = (e) => { e.preventDefault(); this.touch.add(k); el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ } }, off = () => { this.touch.delete(k); el.classList.remove('on'); };
      el.addEventListener('pointerdown', on);
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, off);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }
  clear() { this.keys.clear(); this.touch.clear(); document.querySelectorAll('[data-hold].on').forEach((e) => e.classList.remove('on')); }
  has(k) { return this.keys.has(k) || this.touch.has(k); }
  read() {
    let steer = this.has('right') - this.has('left'), pitch = this.has('up') - this.has('down'), boost = this.has('boost');
    const pad = navigator.getGamepads ? [...navigator.getGamepads()].find((p) => p?.connected && p.mapping === 'standard') : null;
    if (pad) {
      const x = pad.axes[0], y = pad.axes[1];
      if (Math.abs(x) > 0.18) steer = x; if (Math.abs(y) > 0.35) pitch = y;
      boost ||= pad.buttons[0].pressed || pad.buttons[7].pressed;
    }
    return { steer, pitch, boost };
  }
}
