// Endlose Rampe. Die Strecke wird abschnittsweise aus einem festen Startwert erzeugt,
// ist also in jeder Fahrt gleich, hat aber kein Ende.
// s = Meter entlang der Bahn, x = seitlicher Versatz, h = Höhe.

export const HALF_WIDTH = 7;
const LANES = [-4.4, 0, 4.4];

function mulberry(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Grundgefälle: steiler Anlauf, danach immer flacher, aber nie ganz eben.
const A = 0.40, LA = 80, B = 0.075, LB = 1800;
export function baseHeight(s) {
  if (s <= 0) return -B * s;
  return -(A * LA * (1 - Math.exp(-s / LA)) + B * LB * Math.log(1 + s / LB));
}
export function baseSlope(s) {
  if (s <= 0) return -B;
  return -(A * Math.exp(-s / LA) + B / (1 + s / LB));
}

// Tempo, mit dem Spieler an dieser Stelle typischerweise ankommen. Bestimmt Abstände und Schanzengrösse.
export const designSpeed = (s) => 27 + 0.88 * Math.sqrt(Math.max(0, s));

const ease = (t) => (1 - Math.cos(Math.PI * t)) / 2;
const dEase = (t) => (Math.PI / 2) * Math.sin(Math.PI * t);

// Jede Form liefert [Höhe, Steigung] relativ zum Grundgefälle.
const SHAPES = {
  kicker(f, u) {
    if (u < f.L) return [f.H * (u / f.L) ** 2, (2 * f.H * u) / (f.L * f.L)];
    const b = f.len - f.L;
    return [f.H * (1 - (u - f.L) / b), -f.H / b];
  },
  canyon(f, u) {
    if (u < f.L) return [f.H * (u / f.L) ** 2, (2 * f.H * u) / (f.L * f.L)];
    u -= f.L;
    if (u < f.down) { const t = u / f.down; return [f.H - (f.H + f.D) * ease(t), (-(f.H + f.D) * dEase(t)) / f.down]; }
    u -= f.down;
    if (u < f.floor) return [-f.D, 0];
    u -= f.floor;
    const t = Math.min(1, u / f.up);
    return [-f.D + f.D * ease(t), (f.D * dEase(t)) / f.up];
  },
  rollers(f, u) {
    const w = (2 * Math.PI) / f.wave;
    return [(f.H * (1 - Math.cos(w * u))) / 2, (f.H * w * Math.sin(w * u)) / 2];
  },
};
SHAPES.hump = SHAPES.rollers;

export const OBSTACLES = {
  cone: { mass: 5, r: 0.3, h: 0.8 },
  barrel: { mass: 30, r: 0.45, h: 1.0 },
  tires: { mass: 60, r: 0.65, h: 0.9 },
  crate: { mass: 45, r: 0.65, h: 1.2 },
  barrier: { mass: 320, r: 1.6, h: 0.95 },
};

export class Track {
  constructor(world) {
    this.world = world;
    this.rng = mulberry(world.seed);
    this.features = []; // Höhenformen
    this.items = [];    // Hindernisse, Boostfelder, Münzen
    this.end = 60;      // bis hierhin erzeugt
    this.count = 0;
    this.last = '';
    this.ensure(1500);
  }

  ensure(s) { while (this.end < s) this.nextSection(); }

  sample(s) {
    if (s + 50 > this.end) this.ensure(s + 1500);
    let h = baseHeight(s), m = baseSlope(s);
    const f = this.featureAt(s);
    if (f) { const r = SHAPES[f.type](f, s - f.s0); h += r[0]; m += r[1]; }
    return { h, m };
  }
  height(s) { return this.sample(s).h; }

  featureAt(s) {
    const a = this.features;
    let lo = 0, hi = a.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (s < a[mid].s0) hi = mid - 1;
      else if (s >= a[mid].s0 + a[mid].len) lo = mid + 1;
      else return a[mid];
    }
    return null;
  }

  item(type, s, x, extra) { this.items.push({ id: this.items.length, type, s, x, y: 0, ...extra }); }
  coins(s, x, n, gap, y = () => 0) { for (let i = 0; i < n; i++) this.item('coin', s + i * gap, x, { y: y(i * gap) }); }

  addKicker(s, slope, L, dip) {
    const H = (slope * L) / 2;
    const f = dip
      ? { type: 'canyon', s0: s, L, H, D: dip, down: 2.6 * (H + dip), floor: dip * 4 + L * 0.5, up: 9 * dip }
      : { type: 'kicker', s0: s, L, H };
    f.len = dip ? L + f.down + f.floor + f.up : L + H * 1.6 + 0.5;
    this.features.push(f);
    return f;
  }

  nextSection() {
    const r = this.rng, s = this.end, n = this.count++;
    const v = designSpeed(s);
    const pick = (list) => list[Math.floor(r() * list.length)];
    const canyonWorld = this.world.id === 'canyon';

    // Fester Einstieg, damit die ersten Fahrten sofort Sprünge und Boostfelder zeigen.
    const intro = ['coins', 'kicker', 'boost', 'slalom', 'kicker', 'rollers', 'boost', 'canyon'];
    let type = intro[n];
    if (!type) {
      const bag = ['kicker', 'kicker', 'kicker', 'canyon', 'rollers', 'hump', 'boost', 'boost', 'slalom', 'slalom', 'wall', 'coins'];
      if (canyonWorld) bag.push('canyon', 'canyon');
      do type = pick(bag); while (type === this.last);
    }
    this.last = type;
    let len;

    if (type === 'kicker' || type === 'canyon') {
      // Weiter hinten flachere Schanzen, damit Flüge spektakulär bleiben, aber nicht die ganze Fahrt schlucken
      const slope = Math.min(0.15 + r() * 0.09, (16 + r() * 6) / v);
      const L = v * (0.42 + r() * 0.16);
      if (r() < 0.45 && n > 8) this.item('boost', s - 6, pick(LANES));
      const f = this.addKicker(s, slope, L, type === 'canyon' ? 2.5 + Math.min(4, v * 0.03) + r() : 0);
      // Münzbogen entlang der typischen Flugbahn
      const x = pick(LANES), s1 = s + L, vy = v * (slope + baseSlope(s1)), g = this.world.g;
      const h1 = baseHeight(s1) + f.H;
      const flight = Math.min(2.4, (2 * v * slope) / g + 0.4);
      const c = 7;
      for (let i = 1; i <= c; i++) {
        const t = (flight * 0.85 * i) / c, cs = s1 + v * t;
        const y = h1 + vy * t - (g * t * t) / 2 - baseHeight(cs);
        if (y > 0.8) this.item('coin', cs, x, { y, air: true });
      }
      len = Math.max(f.len + v * 0.5, L + v * flight + v * 0.6);
    } else if (type === 'rollers') {
      const wave = v * 0.62, waves = 3 + Math.floor(r() * 3);
      this.features.push({ type, s0: s, len: wave * waves, wave, H: Math.min(4, wave * 0.032) });
      this.coins(s + wave / 2, 0, waves, wave);
      len = wave * waves;
    } else if (type === 'hump') {
      const wave = v * 1.7;
      this.features.push({ type, s0: s, len: wave, wave, H: Math.min(7, wave * 0.036) });
      len = wave * 1.8;
    } else if (type === 'boost') {
      const x = pick(LANES);
      this.item('boost', s + 5, x);
      this.coins(s + 5 + v * 0.25, x, 5, v * 0.07);
      if (r() < 0.5 && n > 4) this.item('boost', s + v * 1.1, pick(LANES));
      len = v * 1.5;
    } else if (type === 'slalom') {
      const rows = 4 + Math.floor(r() * 3), gap = v * 0.5;
      const kind = n < 8 ? 'cone' : pick(['cone', 'barrel', 'tires', 'crate']);
      let side = r() < 0.5 ? 1 : -1;
      for (let i = 0; i < rows; i++, side = -side) {
        for (let k = 0; k < 3; k++) this.item(kind, s + i * gap, side * (0.6 + k * 2.1));
        this.item('coin', s + i * gap, -side * 4.2);
      }
      len = rows * gap;
    } else if (type === 'wall') {
      const open = Math.floor(r() * 3);
      const kind = r() < 0.5 ? 'barrier' : 'crate';
      LANES.forEach((x, i) => {
        if (i === open) return this.coins(s + v * 0.5 - 6, x, 3, 6);
        if (kind === 'barrier') this.item('barrier', s + v * 0.5, x);
        else for (const d of [-1.45, 0, 1.45]) this.item('crate', s + v * 0.5, x + d);
      });
      len = v;
    } else {
      const x = pick(LANES);
      this.coins(s, x, 6, v * 0.09);
      len = v * 0.8;
    }
    this.end = s + len + v * (0.35 + r() * 0.45);
    this.items.sort((a, b) => a.s - b.s);
  }
}
