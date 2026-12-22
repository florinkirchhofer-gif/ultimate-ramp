// Eine Fahrt: verbindet Fahrzeug, Strecke, Kollisionen und Statistik. Läuft ohne Grafik und ist so testbar.
import { Vehicle, DT, RIDE } from './physics.js';
import { HALF_WIDTH, OBSTACLES } from './track.js';

const CAR_HALF_LENGTH = 2.1, CAR_HALF_WIDTH = 0.95;
const NO_INPUT = { steer: 0, pitch: 0, boost: false };

export const coinValue = (s) => 5 + Math.floor(s / 250);

export class Run {
  constructor(track, stats) {
    this.track = track;
    this.stats = stats;
    this.car = new Vehicle(track, stats, HALF_WIDTH);
    this.used = new Set();     // eingesammelte oder umgefahrene Objekte
    this.first = 0;            // erstes Objekt, das noch vor dem Heck liegt
    this.acc = 0;
    this.finished = false;
    this.events = [];
    this.prev = this.snapshot();
    this.result = { distance: 0, topSpeed: 0, bestAir: 0, bestAirTime: 0, peak: 0, flips: 0, perfect: 0, coins: 0, coinMoney: 0, hits: 0, crashes: 0, pads: 0, time: 0 };
  }

  snapshot() { const c = this.car; return { s: c.s, x: c.x, y: c.y, pitch: c.pitch, c0: c.comp[0], c1: c.comp[1] }; }

  /** Rückt die Simulation um dt Sekunden vor und liefert den Bruchteil bis zum nächsten Schritt. */
  update(dt, input = NO_INPUT) {
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= DT && !this.finished) {
      this.prev = this.snapshot();
      this.step(input);
      this.acc -= DT;
    }
    if (this.finished) this.acc = 0;
    return this.acc / DT;
  }

  step(input) {
    const c = this.car, r = this.result;
    c.step(input);
    this.collide();
    r.time = c.time;
    r.distance = Math.max(r.distance, c.s);
    r.topSpeed = Math.max(r.topSpeed, c.speed);
    for (const e of c.events) {
      if (e.type === 'land') {
        if (e.dist > r.bestAir) { r.bestAir = e.dist; r.bestAirTime = e.airTime; }
        r.peak = Math.max(r.peak, e.peak);
        r.flips += e.flips;
        if (e.perfect) r.perfect++;
      } else if (e.type === 'crash') r.crashes++;
      this.events.push(e);
    }
    c.events.length = 0;
    if (c.time > 1.5 && c.vs < 0.35) this.finish();
  }

  finish() {
    if (this.finished) return;
    const c = this.car;
    // Vom Spieler mitten im Flug beendet: der Sprung zählt bis hierher
    if (!c.grounded) this.result.bestAir = Math.max(this.result.bestAir, c.s - c.airStart);
    this.finished = true;
    this.events.push({ type: 'finish' });
  }

  collide() {
    const c = this.car, items = this.track.items;
    while (this.first < items.length && items[this.first].s < c.s - CAR_HALF_LENGTH - 5) this.first++;
    const clearance = c.y - RIDE + 0.1;
    for (let i = this.first; i < items.length; i++) {
      const it = items[i];
      if (it.s > c.s + CAR_HALF_LENGTH) break;
      if (this.used.has(it.id)) continue;
      const above = clearance - this.track.height(it.s);
      const dx = Math.abs(it.x - c.x);
      if (it.type === 'coin') {
        if (it.s > c.s - CAR_HALF_LENGTH - 0.6 && dx < CAR_HALF_WIDTH + 0.9 && Math.abs(above - it.y) < 1.9) {
          this.used.add(it.id);
          const value = coinValue(it.s);
          this.result.coins++; this.result.coinMoney += value;
          this.events.push({ type: 'coin', item: it, value });
        }
      } else if (it.type === 'boost') {
        if (it.s > c.s - CAR_HALF_LENGTH - 4 && dx < CAR_HALF_WIDTH + 1.3 && above < 0.5) {
          this.used.add(it.id);
          this.result.pads++;
          c.padTime = 0.55;
          this.events.push({ type: 'pad', item: it });
        }
      } else {
        const o = OBSTACLES[it.type];
        if (it.s > c.s - CAR_HALF_LENGTH && dx < CAR_HALF_WIDTH + o.r && above < o.h) {
          this.used.add(it.id);
          // Unelastischer Stoss: schwere Autos verlieren weniger Tempo
          const keep = c.st.mass / (c.st.mass + o.mass);
          const speed = c.speed;
          c.scaleSpeed(keep);
          if (o.mass > 300) { c.vx += Math.sign(c.x - it.x || 1) * 3; c.vy += 1.5; }
          this.result.hits++;
          this.events.push({ type: 'hit', item: it, speed, keep });
        }
      }
    }
  }
}
