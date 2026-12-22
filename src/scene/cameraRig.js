// Kameraregie während der Fahrt. Jede Einstellung ist ein Versatz zum Auto; Übergänge werden weich gemischt.
import * as THREE from 'three';
import { baseSlope } from '../game/track.js';
import { damp, clamp, smooth } from './util.js';

const SHOTS = {
  //           rechts hinten hoch  Blick: rechts vor  hoch  Brennweite
  chase:    { r: 0,   b: 7.2, u: 2.7,  lr: 0, lf: 7,   lu: 0.9, fov: 0 },
  side:     { r: 9.5, b: 1.2, u: 1.7,  lr: 0, lf: 1.6, lu: 0.7, fov: -8 },
  jump:     { r: 5.4, b: 8.6, u: 0.5,  lr: 0, lf: 3.0, lu: 0.6, fov: -4 },
  overview: { r: 15,  b: 21,  u: 9,    lr: 0, lf: 12,  lu: -2,  fov: -4 },
  finish:   { r: 4.6, b: -4.6, u: 1.5, lr: 0, lf: 0,   lu: 0.5, fov: -14 },
};
export const CAMERA_MODES = { auto: 'Automatik', chase: 'Verfolger', side: 'Seite', overview: 'Übersicht' };

export class CameraRig {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(60, 1.7, 0.3, 12000);
    this.cur = { ...SHOTS.chase }; this.shake = 0; this.t = 0;
    this.reset();
  }
  reset() { Object.assign(this.cur, { r: 5, b: 4, u: 1.3, lr: 0, lf: 1, lu: 0.6, fov: -10 }); this.shot = 'chase'; this.angle = Math.atan(baseSlope(1)); this.x = 0; this.lag = 0; this.lastV = 0; this.side = 1; this.shake = 0; this.rate = 1.6; this.pan = 0; }
  kick(v) { this.shake = Math.min(1.2, this.shake + v); }

  /** Restliche Flugzeit aus der aktuellen Flugbahn */
  static flightLeft(track, car) {
    let { s, y, vs, vy } = car;
    for (let t = 0; t < 14; t += 0.12) { if (y - 0.5 < track.height(s)) return t; s += vs * 0.12; y += vy * 0.12; vy -= car.st.g * 0.8 * 0.12; }
    return 14;
  }

  update(dt, mode, run, pose, os, oy, aspect, shakeOn, groundAt) {
    const car = run.car, v = car.speed;
    this.t += dt;
    if (run.finished) this.shot = 'finish';
    else if (mode !== 'auto') this.shot = mode;
    else if (car.grounded) this.shot = 'chase';
    else {
      const left = CameraRig.flightLeft(run.track, car);
      if (this.shot === 'chase' && left > 1.5) { this.shot = left > 4 ? 'overview' : 'jump'; this.side = pose.x > 0 ? -1 : 1; }
      else if (left < 0.95) this.shot = 'chase';
    }
    const goal = SHOTS[this.shot], c = this.cur, flip = mode === 'side' ? 1 : this.side;
    const want = this.shot === 'chase' ? 3.2 : this.shot === 'finish' ? 1.3 : 1.9;
    this.rate = damp(this.rate, want, 2, dt);
    for (const k in goal) c[k] = damp(c[k], k === 'r' ? goal.r * flip : goal[k], this.rate, dt);

    // Beschleunigung drückt die Kamera zurück, Bremsen holt sie heran
    const acc = clamp((v - this.lastV) / Math.max(dt, 1e-3), -40, 40); this.lastV = v;
    this.lag = damp(this.lag, clamp(acc * 0.09, -1.4, 2.2) + smooth(20, 200, v) * 1.6, 3, dt);
    const slope = Math.atan(run.track.sample(pose.s).m);
    const travel = car.grounded ? slope * 0.6 + Math.atan(baseSlope(pose.s)) * 0.4 : Math.atan2(car.vy, Math.max(car.vs, 4)) * 0.45 + slope * 0.55;
    this.angle = damp(this.angle, travel, 4, dt);
    this.x = damp(this.x, pose.x, 7, dt);

    const cs = Math.cos(this.angle), sn = Math.sin(this.angle), wide = aspect < 1 ? 1.35 : 1;
    const back = (c.b + this.lag) * wide, up = c.u * wide;
    const s = pose.s - back * cs - up * sn;
    let y = pose.y - back * sn + up * cs;
    const x = this.x * (1 - Math.min(1, Math.abs(c.r) / 12) * 0.5) + c.r * wide;
    const floor = Math.abs(x) < 8.2 ? run.track.height(s) + (this.shot === 'jump' ? 1.7 : 0.8) : groundAt(s, x) + 2;
    y = Math.max(y, floor);

    this.shake = damp(this.shake, 0, 4.5, dt);
    const j = shakeOn ? this.shake * 0.22 + (car.grounded ? smooth(35, 260, v) * 0.028 : 0) : 0, n = (k) => Math.sin(this.t * (31 + k * 7.3)) * Math.sin(this.t * (17 + k * 3.1) + k);
    const cam = this.camera;
    cam.position.set(x + n(1) * j, y - oy + n(2) * j, -(s - os));
    const lf = c.lf + smooth(15, 120, v) * (this.shot === 'chase' ? 6 : 0);
    cam.lookAt(this.x * 0.75 + c.lr + n(3) * j * 0.5, pose.y + lf * sn + c.lu * cs - oy, -(pose.s + lf * cs - os));
    cam.rotateZ(n(4) * j * 0.05 - (this.shot === 'chase' ? clamp(car.vx * 0.0022, -0.035, 0.035) : 0));
    cam.aspect = aspect;
    cam.fov = (56 + 24 * smooth(12, 190, v) + c.fov) * (aspect < 1 ? 1.18 : 1);
    // Beim Ergebnis rückt das Auto neben bzw. über die Abrechnung
    this.pan = damp(this.pan || 0, this.shot === 'finish' ? 1 : 0, 2, dt);
    if (this.pan > 0.002) cam.setViewOffset(1000 * aspect, 1000, aspect > 1.1 ? -170 * aspect * this.pan : 0, aspect > 1.1 ? 0 : 290 * this.pan, 1000 * aspect, 1000); else cam.clearViewOffset();
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
}
