// Fahrzeugphysik in der Längsebene: starrer Körper mit zwei gefederten Achsen,
// dazu seitliche Bewegung über die Reifenhaftung. Fester Zeitschritt.
export const DT = 1 / 240;
const TRAVEL = 0.24, REST = 0.18, RADIUS = 0.36, WHEELBASE = 2.6;
const OMEGA = 11.5;           // Eigenfrequenz der Federung
const AIR_DENSITY = 1.2;
export const RIDE = REST + RADIUS; // Höhe des Aufbaus über der Bahn bei entlasteter Feder

export const wrapAngle = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Vehicle {
  constructor(track, stats, halfWidth) {
    this.track = track;
    this.st = stats;
    this.limit = halfWidth - 1.0;
    this.s = 0; this.x = 0;
    this.y = track.height(0) + RIDE - 0.08;
    this.vs = 1.5; this.vy = 0; this.vx = 0;
    this.pitch = Math.atan(track.sample(-0.5).m); this.spin = 0;
    this.comp = [0.08, 0.08];
    this.grounded = true;
    this.airTime = 0; this.airStart = 0; this.airSpin = 0; this.airPeak = 0;
    this.fuel = stats.fuel; this.boost = stats.boostTime;
    this.padTime = 0; this.boosting = false; this.throttle = false;
    this.crashTime = 0;
    this.time = 0;
    this.events = [];
  }

  get speed() { return Math.hypot(this.vs, this.vy); }

  scaleSpeed(k) { this.vs *= k; this.vy *= k; }

  step(input) {
    const dt = DT, st = this.st, g = st.g, m = st.mass, inertia = m * 1.5;
    const ground = this.track.sample(this.s);
    const slopeAngle = Math.atan(ground.m);
    const v = this.speed;
    this.time += dt;

    // Luftkräfte
    const drag = (0.5 * AIR_DENSITY * st.air * st.cda * v) / m;
    let as = -drag * this.vs, ay = -g - drag * this.vy, torque = 0;
    if (!this.grounded && v > 1) {
      const lift = Math.min((0.5 * AIR_DENSITY * st.air * st.lift * v * v) / m, 0.32 * g);
      as += (-this.vy / v) * lift; ay += (this.vs / v) * lift;
    }

    // Federung: jede Achse drückt senkrecht zur Bahn
    const cos = Math.cos(this.pitch), sin = Math.sin(this.pitch);
    const upright = Math.abs(wrapAngle(this.pitch - slopeAngle)) < 1.1;
    const axles = [];
    let contacts = 0;
    for (let i = 0; i < 2; i++) {
      const a = i === 0 ? WHEELBASE / 2 : -WHEELBASE / 2;
      const q = this.track.sample(this.s + a * cos);
      const inv = 1 / Math.hypot(1, q.m), ns = -q.m * inv, ny = inv;
      const comp = RIDE - (this.y + a * sin - q.h) * ny;
      const ax = { a, ns, ny, comp, arm: a * (cos * ny - sin * ns) };
      axles.push(ax);
      this.comp[i] = clamp(comp, 0, TRAVEL);
      if (comp <= 0 || !upright) continue;
      contacts++;
      const rate = -(this.vs * ns + this.vy * ny + this.spin * ax.arm);
      const N = Math.max(0, (m / 2) * (OMEGA * OMEGA * comp + 2 * 0.62 * OMEGA * rate));
      as += (N * ns) / m; ay += (N * ny) / m; torque += N * ax.arm;
    }

    // Übergang Luft -> Boden
    if (contacts && !this.grounded) this.land(slopeAngle, axles);
    else if (!contacts && this.grounded) {
      this.grounded = false; this.airTime = 0; this.airStart = this.s; this.airSpin = 0; this.airPeak = 0;
    }

    const cs = Math.cos(slopeAngle), sn = Math.sin(slopeAngle);
    this.throttle = false;
    if (contacts) {
      // Antrieb, begrenzt durch Leistung und Haftung
      if (this.fuel > 0) {
        const F = Math.min(st.power / Math.max(v, 1), st.force, st.grip * m * g);
        as += (F / m) * cs; ay += (F / m) * sn;
        this.fuel = Math.max(0, this.fuel - dt);
        this.throttle = true;
        if (this.fuel === 0) this.events.push({ type: 'empty' });
      }
      // Rollwiderstand, am Schluss kommt die Handbremse dazu
      let R = st.crr * g * cs * (1 + v / 160);
      if (this.fuel <= 0) R += 0.6 + v * 0.012; // Motorbremse
      if (this.fuel <= 0 && v < 9) R += (9 - v) * 0.3;
      if (v > 0.05) { as -= (this.vs / v) * R; ay -= (this.vy / v) * R; }
    }

    // Boost und Boostfelder
    this.boosting = !!input.boost && this.boost > 0 && this.crashTime <= 0;
    if (this.boosting) {
      this.boost = Math.max(0, this.boost - dt);
      const dir = contacts ? slopeAngle : this.pitch;
      as += (st.boostForce / m) * Math.cos(dir); ay += (st.boostForce / m) * Math.sin(dir);
    }
    if (this.padTime > 0) {
      this.padTime -= dt;
      const a = 15;
      as += a * cs; ay += a * sn;
    }

    // Nickbewegung in der Luft: Spielereingabe oder Stabilisierung in Flugrichtung
    if (!contacts) {
      this.airTime += dt;
      this.airSpin += this.spin * dt;
      this.airPeak = Math.max(this.airPeak, this.y - ground.h);
      if (input.pitch && this.crashTime <= 0) {
        torque += inertia * (input.pitch * 9 - this.spin * 1.6);
      } else {
        const aim = Math.atan2(this.vy, Math.max(this.vs, 1)) * 0.35 + slopeAngle * 0.65;
        torque += inertia * (wrapAngle(aim - this.pitch) * 7 * st.stability - this.spin * 4.4 * Math.sqrt(st.stability));
      }
    }
    this.crashTime = Math.max(0, this.crashTime - dt);

    this.vs += as * dt; this.vy += ay * dt; this.spin += (torque / inertia) * dt;

    // Harter Anschlag: Federweg ist aufgebraucht, der Aufbau folgt der Bahn
    if (upright) for (const q of axles) {
      const over = q.comp - TRAVEL;
      if (over <= 0) continue;
      const w = 1 / m + (q.arm * q.arm) / inertia;
      const vn = this.vs * q.ns + this.vy * q.ny + this.spin * q.arm;
      const J = Math.max(0, -vn / w);
      this.vs += (J * q.ns) / m; this.vy += (J * q.ny) / m; this.spin += (J * q.arm) / inertia;
      const P = over / w;
      this.y += P / m; this.pitch += (P * q.arm) / inertia;
    }

    this.s += this.vs * dt; this.y += this.vy * dt; this.pitch += this.spin * dt;

    // Auf dem Dach gelandet
    if (!upright && this.y - this.track.height(this.s) < 0.75) this.crash();

    // Lenkung über Haftung
    const steer = this.crashTime > 0 ? 0 : input.steer || 0;
    const hold = contacts ? Math.min(1.5, st.grip) : 0.22;
    const want = steer * (6 + Math.min(9, v * 0.12));
    const rate = hold * 26 * dt;
    this.vx += clamp(want - this.vx, -rate, rate);
    this.x += this.vx * dt;
    if (Math.abs(this.x) > this.limit) {
      const side = Math.sign(this.x);
      this.x = side * this.limit;
      if (this.vx * side > 0) {
        const hit = Math.abs(this.vx);
        this.vx *= -0.25;
        if (hit > 1.5) { this.scaleSpeed(1 - Math.min(0.03, hit * 0.0025)); this.events.push({ type: 'scrape', side, hit }); }
      }
    }
  }

  land(slopeAngle, axles) {
    this.grounded = true;
    const q = axles[0].comp > axles[1].comp ? axles[0] : axles[1];
    const impact = Math.max(0, -(this.vs * q.ns + this.vy * q.ny));
    const tilt = Math.abs(wrapAngle(this.pitch - slopeAngle));
    const flips = Math.floor((Math.abs(this.airSpin) + 1.0) / (2 * Math.PI));
    const perfect = this.airTime > 0.6 && tilt < 0.14;
    let loss = this.st.landLoss * clamp((impact - 1.5) / 20, 0, 1) * (1 + 1.5 * tilt);
    if (perfect) loss *= 0.45;
    this.scaleSpeed(1 - Math.min(0.7, loss));
    if (this.airTime > 0.12) {
      this.events.push({ type: 'land', airTime: this.airTime, dist: this.s - this.airStart, peak: this.airPeak, impact, flips, perfect, loss, tilt });
    }
  }

  crash() {
    const q = this.track.sample(this.s), angle = Math.atan(q.m);
    const v = this.speed * 0.5;
    this.events.push({ type: 'crash', dist: this.s - this.airStart, airTime: this.airTime });
    this.vs = v * Math.cos(angle); this.vy = v * Math.sin(angle) + 2.6;
    this.y = q.h + 0.95;
    // über die kürzere Seite wieder auf die Räder stellen
    this.pitch = angle + wrapAngle(this.pitch - angle) * 0.3; this.spin = 0;
    this.crashTime = 0.7;
    this.grounded = false; this.airTime = 0; this.airStart = this.s; this.airSpin = 0;
  }
}
