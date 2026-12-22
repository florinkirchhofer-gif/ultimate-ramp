// Fahrzeugmodelle. Normalfall: fertige 3D-Modelle aus carAssets.js, dazu Lack, Räder und sichtbare Upgrades.
// Ersatz, falls ein Modell nicht lädt: Karosserie aus Querschnitten entlang der Längsachse aufgespannt;
// jede Fläche bekommt über Zonen ihr Material (Lack, Glas, Licht ...). Vorne ist -z, Einheit Meter.
import * as THREE from 'three';
import { mergeGeometries, RoundedBoxGeometry } from 'three';
import { clamp, lerp, smooth, damp } from './util.js';
import { carAsset } from './carAssets.js';

const AXLE = 1.3, WHEEL_R = 0.36, ARCH_R = 0.435;
const STATIC = 0.083; // Einfederung im Stand

const DESIGN = {
  starter: {
    z: [-1.86, 1.84], floor: 0.27, crown: 0.03, tumble: 0.03, bulge: 0.05, track: 0.70, tire: 0.17,
    width: [[-1.86, 0.74], [-1.6, 0.79], [0, 0.81], [1.5, 0.79], [1.84, 0.75]],
    deck: [[-1.86, 0.80], [-1.65, 0.87], [-0.8, 0.95], [0.5, 0.97], [1.84, 0.97]],
    cab: { z: [-0.92, -0.42, 1.42, 1.80], h: 1.47, top: 0.61, pillar: 0.42 }, doors: [-0.62, 0.42],
    front: (x, y) => (Math.abs(x) > 0.60 && Math.abs(x) < 0.90 && y > 0.40 && y < 0.80 ? 'head' : Math.abs(x) < 0.52 && y > 0.48 && y < 0.74 ? 'black' : y < 0.24 ? 'trim' : 'paint'),
    rear: (x, y) => (Math.abs(x) > 0.74 && y > 0.40 && y < 0.88 ? 'tail' : y < 0.24 ? 'trim' : Math.abs(x) < 0.32 && y > 0.36 && y < 0.55 ? 'plate' : 'paint'),
    side: (p) => (p.v < 0.10 ? 'trim' : p.z > -1.2 && p.z < 1.1 && p.y > 0.60 && p.y < 0.655 && p.v < 0.6 ? 'trim' : null),
    arch: true, finish: { metalness: 0, roughness: 0.55, clearcoat: 0.35 },
  },
  sports: {
    z: [-2.06, 1.98], floor: 0.17, crown: 0.05, tumble: 0.07, bulge: 0.16, track: 0.76, tire: 0.22,
    width: [[-2.06, 0.66], [-1.75, 0.82], [-1.3, 0.90], [-0.3, 0.85], [0.7, 0.88], [1.3, 0.93], [1.98, 0.78]],
    deck: [[-2.06, 0.50], [-1.75, 0.68], [-1.3, 0.80], [-0.6, 0.82], [0.6, 0.88], [1.35, 0.93], [1.98, 0.84]],
    cab: { z: [-0.78, 0.02, 0.62, 1.72], h: 1.23, top: 0.52, pillar: 0.55 }, doors: [-0.55, 0.62],
    front: (x, y) => (Math.abs(x) > 0.55 && Math.abs(x) < 0.97 && y > 0.58 && y < 0.86 ? 'head' : Math.abs(x) < 0.62 && y > 0.16 && y < 0.50 ? 'black' : 'paint'),
    rear: (x, y) => (Math.abs(x) > 0.46 && y > 0.62 && y < 0.80 ? 'tail' : y < 0.30 ? 'black' : Math.abs(x) < 0.3 && y > 0.4 && y < 0.56 ? 'plate' : 'paint'),
    side: (p) => (p.v < 0.09 ? 'black' : p.z > 0.70 && p.z < 0.84 && p.v > 0.2 && p.v < 0.5 ? 'black' : null),
  },
  muscle: {
    z: [-2.26, 2.1], floor: 0.21, crown: 0.045, tumble: 0.05, bulge: 0.07, track: 0.80, tire: 0.28,
    width: [[-2.26, 0.86], [-2.0, 0.91], [-1.3, 0.95], [-0.2, 0.91], [0.8, 0.94], [1.35, 1.0], [2.1, 0.90]],
    deck: [[-2.26, 0.80], [-2.05, 0.88], [-1.3, 0.93], [-0.2, 0.93], [0.7, 0.96], [1.3, 1.02], [2.1, 0.97]],
    cab: { z: [-0.38, 0.28, 0.98, 1.72], h: 1.36, top: 0.58, pillar: 0.98 }, doors: [-0.2, 0.86],
    front: (x, y) => (Math.abs(x) > 0.62 && Math.abs(x) < 0.90 && y > 0.52 && y < 0.82 ? 'head' : Math.abs(x) < 0.94 && y > 0.46 && y < 0.88 ? 'black' : y > 0.24 && y < 0.40 ? 'chrome' : 'paint'),
    rear: (x, y) => (Math.abs(x) > 0.30 && Math.abs(x) < 0.94 && y > 0.56 && y < 0.80 ? (Math.floor(Math.abs(x) * 9.4) % 2 ? 'black' : 'tail') : y > 0.22 && y < 0.38 ? 'chrome' : 'paint'),
    side: (p) => (p.v < 0.08 ? 'black' : Math.abs(p.x) > 0.13 && Math.abs(p.x) < 0.36 && p.v > 0.6 ? 'stripe' : null), roofStripe: true,
  },
  super: {
    z: [-2.16, 2.02], floor: 0.13, crown: 0.04, tumble: 0.09, bulge: 0.22, track: 0.80, tire: 0.28,
    width: [[-2.16, 0.62], [-1.85, 0.86], [-1.3, 0.96], [-0.3, 0.88], [0.6, 0.95], [1.3, 1.01], [2.02, 0.90]],
    deck: [[-2.16, 0.36], [-1.85, 0.52], [-1.3, 0.80], [-0.7, 0.76], [0.4, 0.86], [1.3, 0.96], [2.02, 0.92]],
    cab: { z: [-1.12, -0.12, 0.42, 1.62], h: 1.13, top: 0.47, pillar: 0.52 }, doors: [-0.72, 0.46],
    front: (x, y) => (y < 0.62 && Math.abs(x) > 0.18 ? 'black' : 'paint'),
    rear: (x, y) => (y > 0.70 && y < 0.80 ? 'tail' : y < 0.66 ? 'black' : 'paint'),
    side: (p) => (p.v < 0.09 ? 'black' : p.z < -1.62 && p.z > -2.0 && p.v > 0.50 && p.v < 0.66 ? 'head' : p.z > 0.56 && p.z < 0.84 && p.v > 0.14 && p.v < 0.54 ? 'black' : p.z > 1.0 && p.z < 1.8 && Math.abs(p.x) < 0.5 && p.v > 0.6 && Math.floor(p.z * 11) % 2 ? 'black' : null),
  },
  hyper: {
    z: [-2.2, 2.12], floor: 0.11, crown: 0.03, tumble: 0.12, bulge: 0.26, track: 0.82, tire: 0.30,
    width: [[-2.2, 0.60], [-1.9, 0.88], [-1.3, 1.0], [-0.35, 0.80], [0.5, 0.92], [1.3, 1.04], [2.12, 0.88]],
    deck: [[-2.2, 0.34], [-1.9, 0.50], [-1.3, 0.83], [-0.6, 0.72], [0.3, 0.82], [1.3, 0.98], [2.12, 0.88]],
    cab: { z: [-1.22, -0.18, 0.40, 1.92], h: 1.12, top: 0.40, pillar: 9 }, doors: [-0.7, 0.42],
    front: (x, y) => (y < 0.7 && Math.abs(Math.abs(x) - 0.5) > 0.06 ? 'black' : 'paint'),
    rear: (x, y) => (y > 0.76 && y < 0.84 ? 'tail' : y < 0.74 ? 'black' : 'paint'),
    side: (p) => (p.v < 0.14 ? 'black' : p.z < -1.55 && p.z > -1.95 && p.v > 0.48 && p.v < 0.60 ? 'head' : p.z > 0.50 && p.z < 0.84 && p.v > 0.30 && p.v < 0.60 ? 'black' : p.z > -0.86 && p.z < 0.86 && p.v < 0.30 ? 'carbon' : null),
    roofGlass: true, fin: true,
  },
  future: {
    z: [-2.3, 2.16], floor: 0.12, crown: 0.02, tumble: 0.16, bulge: 0.32, track: 0.82, tire: 0.30,
    width: [[-2.3, 0.44], [-1.95, 0.86], [-1.3, 1.02], [-0.2, 0.84], [0.6, 0.88], [1.3, 1.05], [2.16, 0.80]],
    deck: [[-2.3, 0.33], [-1.95, 0.52], [-1.3, 0.84], [-0.5, 0.70], [0.4, 0.78], [1.3, 0.97], [2.16, 0.80]],
    cab: { z: [-1.5, -0.3, 0.3, 2.0], h: 1.10, top: 0.36, pillar: 9 }, doors: [],
    front: (x, y) => (y > 0.42 && y < 0.60 ? 'neon' : y < 0.42 ? 'black' : 'paint'),
    rear: (x, y) => (y > 0.70 && y < 0.82 ? 'neonRear' : y < 0.70 ? 'black' : 'paint'),
    side: (p) => (p.v < 0.10 ? 'black' : p.v > 0.10 && p.v < 0.145 && Math.abs(p.z) < 0.85 ? 'neon' : p.z < -1.5 && p.v > 0.50 && p.v < 0.56 ? 'neon' : p.z > 0.45 && p.z < 0.84 && p.v > 0.2 && p.v < 0.56 ? 'black' : null),
    roofGlass: true, fin: true, covers: true, finish: { metalness: 0.55, roughness: 0.28, clearcoat: 1 },
  },
};

const METALLIC = { metalness: 0.5, roughness: 0.3, clearcoat: 1 };
// Feinheiten der fertigen Modelle. scoop: Lufthutze [z, Grösse], glass: Deckkraft der Scheiben, wing: Höhe des Flügels über dem Heck
const MODEL = {
  starter: { finish: { metalness: 0.15, roughness: 0.4, clearcoat: 0.6 }, rim: '#6d7175', jetY: 0.62, pipeY: 0.27 },
  sports: { finish: METALLIC, glass: 0.86, jetY: 0.62, pipeY: 0.3 },
  muscle: { finish: METALLIC, jetY: 0.5, scoop: [-0.75, 1], pipeY: 0.27, wing: 0.95 },
  super: { finish: METALLIC, glass: 0.72, rim: '#2a2d31', jetY: 0.62, pipeY: 0.27 },
  hyper: { finish: METALLIC, jetY: 0.6, pipeY: 0.27 },
  future: { finish: { metalness: 0.6, roughness: 0.25, clearcoat: 1 }, jetY: 0.46, pipeY: 0.22 },
};

/** Weiche Kurve durch Stützpunkte (monotone kubische Interpolation) */
function curve(pts) {
  const n = pts.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  m.push(d[0]); for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])); m.push(d[n - 2]);
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

/** Gitter aus Punkten mit weichen Normalen, nach Zone auf mehrere Geometrien verteilt */
class Shell {
  constructor() { this.parts = {}; }
  grid(rows, zone, flip) {
    const R = rows.length, C = rows[0].length, pos = [], idx = [];
    for (const r of rows) for (const p of r) pos.push(p[0], p[1], p[2]);
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < C - 1; j++) {
      const a = i * C + j, b = a + 1, c = a + C, d = c + 1;
      flip ? idx.push(a, b, c, b, d, c) : idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const nor = g.attributes.normal.array;
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < C - 1; j++) {
      const key = zone(i, j), t = (this.parts[key] ||= { p: [], n: [] }), o = (i * (C - 1) + j) * 6;
      for (let k = 0; k < 6; k++) { const v = idx[o + k] * 3; t.p.push(pos[v], pos[v + 1], pos[v + 2]); t.n.push(nor[v], nor[v + 1], nor[v + 2]); }
    }
  }
  add(key, geo) {
    const g = geo.index ? geo.toNonIndexed() : geo, t = (this.parts[key] ||= { p: [], n: [] });
    for (const v of g.attributes.position.array) t.p.push(v);
    for (const v of g.attributes.normal.array) t.n.push(v);
  }
  box(key, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
    this.add(key, new THREE.BoxGeometry(w, h, d).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))).translate(x, y, z));
  }
  build(materials, group) {
    for (const [k, t] of Object.entries(this.parts)) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(t.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(t.n, 3));
      const m = new THREE.Mesh(g, materials[k]); m.castShadow = k !== 'well'; m.receiveShadow = !['head', 'tail', 'neon', 'neonRear', 'well'].includes(k);
      group.add(m);
    }
  }
}

/** Halber Querschnitt, von unten aussen zur Mitte oben, mit Zwischenpunkten geglättet */
function section(ctrl, sub) {
  const out = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let k = 0; k < sub; k++) {
      const t = k / sub, f = (a, b, c, d) => b + 0.38 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))) + 0.62 * t * (c - b);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(ctrl[ctrl.length - 1]);
  return out;
}
const mirrored = (half, z) => [...half.map(([x, y]) => [x, y, z]), ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y, z])];

function bodyShell(d, levels) {
  const S = new Shell(), W = curve(d.width), D = curve(d.deck), [z0, z1] = d.z, SUB = 5;
  const carbonHood = levels.weight >= 6;
  // Stationen: gleichmässig, dazu feine an Radläufen und Fugen
  const zs = new Set();
  for (let i = 0; i <= 64; i++) zs.add(+(z0 + ((z1 - z0) * i) / 64).toFixed(3));
  for (const c of [-AXLE, AXLE]) for (let i = 0; i <= 22; i++) zs.add(+(c - ARCH_R * Math.cos((i / 22) * Math.PI)).toFixed(3));
  for (const f of d.doors) { zs.add(f - 0.007); zs.add(f + 0.007); }
  const Z = [...zs].filter((z) => z >= z0 && z <= z1).sort((a, b) => a - b).filter((z, i, a) => !i || z - a[i - 1] > 0.006);
  const bottom = (z) => {
    let b = d.floor + 0.05 * smooth(z0 + 0.5, z0, z) + 0.07 * smooth(z1 - 0.5, z1, z);
    for (const c of [-AXLE, AXLE]) { const q = ARCH_R ** 2 - (z - c) ** 2; if (q > 0) b = Math.max(b, WHEEL_R + Math.sqrt(q)); }
    return b;
  };
  const half = (z) => {
    const w = W(z), t = D(z), b = Math.min(bottom(z), t - 0.05), h = t - b, u = d.tumble;
    return section([[w * 0.93, b], [w, b + h * 0.28], [w * (1 - u * 0.25), b + h * 0.66], [w * (0.985 - u * 0.7), t - Math.min(0.05, h * 0.2)], [w * (0.92 - u), t], [w * 0.5, t + d.crown], [0, t + d.crown * 1.3]], SUB);
  };
  const rows = Z.map((z) => mirrored(half(z), z)), n = (rows[0].length + 1) / 2;
  S.grid(rows, (i, j) => {
    const a = rows[i][j], b = rows[i + 1][j + 1], z = (a[2] + b[2]) / 2, x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
    const v = (j < n - 1 ? j + 0.5 : 2 * n - 2 - j - 0.5) / (n - 1);
    if (v < 0.62 && d.doors.some((f) => Math.abs(z - f) < 0.007)) return 'black';
    const k = d.side({ z, x, y, v });
    if (k) return k;
    return carbonHood && z < d.cab.z[0] && v > 0.68 ? 'carbon' : 'paint';
  }, true);

  // Front und Heck: gewölbte Abschlussflächen mit eigenen Zonen
  for (const [z, zone, dir] of [[z0, d.front, -1], [z1, d.rear, 1]]) {
    const h = half(z), M = 40, y0 = h[0][1], yt = h[h.length - 1][1], cap = [];
    for (const [x, y] of h) { const r = []; for (let i = 0; i <= M; i++) { const s = (i / M) * 2 - 1, e = Math.sin(((y - y0) / (yt - y0)) * Math.PI); r.push([x * s, y, z + dir * d.bulge * (1 - Math.abs(s) ** 2.6) * (0.45 + 0.55 * e)]); } cap.push(r); }
    S.grid(cap, (i, j) => zone(((j + 0.5) / M) * 2 - 1, ((cap[i][0][1] + cap[i + 1][0][1]) / 2 - y0) / (yt - y0)), dir > 0);
  }

  // Kabine
  const c = d.cab, [c0, c1, c2, c3] = c.z, top = curve([[c0, D(c0) - 0.01], [c1, c.h - 0.012], [(c1 + c2) / 2, c.h], [c2, c.h - 0.02], [c3, D(c3) + 0.005]]);
  const cz = new Set([c1, c2]); for (let i = 0; i <= 44; i++) cz.add(+(c0 + ((c3 - c0) * i) / 44).toFixed(3));
  for (const e of [-0.035, 0.035]) if (c.pillar > c0 && c.pillar < c3) cz.add(c.pillar + e);
  const CZ = [...cz].sort((a, b) => a - b).filter((z, i, a) => !i || z - a[i - 1] > 0.005);
  const cab = CZ.map((z) => {
    const base = D(z) - 0.02, t = Math.max(base + 0.004, top(z)), k = clamp((t - base) / (c.h - base), 0, 1);
    const wb = W(z) * (0.93 - d.tumble) * lerp(0.86, 1, Math.min(smooth(c0, c0 + 0.5, z), 0.4 + 0.6 * smooth(c3, c3 - 0.8, z))), wt = lerp(wb * 0.9, c.top, k), h = t - base;
    return mirrored(section([[wb, base], [lerp(wb, wt, 0.52) + 0.025 * k, base + h * 0.5], [wt + 0.035, t - Math.min(0.09, h * 0.24)], [wt - 0.05, t - Math.min(0.02, h * 0.1)], [wt * 0.5, t + 0.012 * k], [0, t + 0.016 * k]], SUB), z);
  });
  const cn = (cab[0].length + 1) / 2;
  S.grid(cab, (i, j) => {
    const z = (CZ[i] + CZ[i + 1]) / 2, v = (j < cn - 1 ? j + 0.5 : 2 * cn - 2 - j - 0.5) / (cn - 1), x = Math.abs(cab[i][j][0]);
    if (v > 0.41 && v < 0.60) return d.roofGlass && z < c1 ? 'black' : 'paint';
    if (v <= 0.41) return Math.abs(z - c.pillar) < 0.035 || v < 0.035 ? 'black' : z > c2 + (c3 - c2) * 0.62 && !d.roofGlass ? 'paint' : 'glass';
    if (z < c1 || z > c2) return 'glass';
    if (d.roofGlass) return 'glass';
    return d.roofStripe && x > 0.13 && x < 0.36 ? 'stripe' : 'paint';
  }, true);

  // Innenverkleidung, damit man nicht durch die Radläufe hindurchsieht
  const zi = Z.find((z) => D(z) > d.floor + 0.56) ?? -1;
  S.box('black', 1.02, 0.42, z1 - 0.25 - zi, 0, d.floor + 0.27, (zi + z1 - 0.25) / 2);
  S.box('black', d.track * 2 - 0.3, 0.05, z1 - z0 - 0.4, 0, d.floor + 0.03, (z0 + z1) / 2);
  // Radhäuser
  for (const z of [-AXLE, AXLE]) for (const s of [-1, 1]) {
    const len = 0.46, x = s * (W(z) * 0.93 - len / 2);
    S.add('well', new THREE.CylinderGeometry(ARCH_R + 0.004, ARCH_R + 0.004, len, 28, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).translate(x, WHEEL_R, z));
    S.add('well', new THREE.CircleGeometry(ARCH_R + 0.004, 28, 0, Math.PI).rotateY(Math.PI / 2).translate(s * (W(z) * 0.93 - len), WHEEL_R, z));
  }
  if (d.arch) for (const z of [-AXLE, AXLE]) for (const s of [-1, 1]) S.add('trim', new THREE.TorusGeometry(ARCH_R + 0.01, 0.035, 6, 24, Math.PI).rotateY(Math.PI / 2).translate(s * (W(z) * 0.965), WHEEL_R, z));

  // Aussenspiegel
  const mz = c0 + 0.42, my = D(mz) + 0.08;
  for (const s of [-1, 1]) { S.add(d.roofGlass ? 'carbon' : 'paint', new RoundedBoxGeometry(0.17, 0.11, 0.10, 3, 0.035).rotateY(s * 0.15).translate(s * (W(mz) * 0.95 + 0.06), my, mz)); S.box('black', 0.22, 0.03, 0.05, s * (W(mz) * 0.95 - 0.06), my - 0.045, mz, 0, 0, s * 0.25); }
  if (d.fin) S.box('carbon', 0.025, 0.2, 0.75, 0, D(1.55) + 0.09, 1.55, 0.05);

  upgradesParts(S, d, levels, { W, D, z0, z1 });
  return S;
}

/** Sichtbare Umbauten je nach Upgrade-Stufe */
function upgradesParts(S, d, L, { W, D, z0, z1 }) {
  const rear = z1 - 0.12, dr = D(rear), wr = W(rear);
  if (L.aero >= 2 && L.aero < 5) S.box('carbon', wr * 1.7, 0.03, 0.22, 0, dr + 0.06, rear, 0.28);
  if (L.aero >= 5) {
    const big = L.aero >= 11, h = big ? 0.42 : 0.28, w = big ? wr * 2.15 : wr * 1.9;
    S.box('carbon', w, 0.035, 0.32, 0, dr + h, rear + 0.05, 0.16);
    if (big) S.box('carbon', w, 0.025, 0.16, 0, dr + h + 0.11, rear + 0.2, 0.42);
    for (const s of [-1, 1]) {
      S.box('black', 0.03, h, 0.16, s * wr * 0.55, dr + h / 2, rear);
      S.box(big ? 'accent' : 'carbon', 0.02, big ? 0.26 : 0.14, 0.4, s * (w / 2), dr + h + 0.02, rear + 0.06);
    }
  }
  if (L.aero >= 3) S.box('carbon', W(z0 + 0.12) * 1.96, 0.022, 0.5, 0, d.floor + 0.035, z0 + 0.13 - d.bulge * 0.35);
  if (L.aero >= 8) for (const x of [-0.45, -0.15, 0.15, 0.45]) S.box('carbon', 0.02, 0.12, 0.34, x, d.floor + 0.09, z1 - 0.08);
  if (L.engine >= 4) {
    const k = L.engine >= 10 ? 1.3 : 1;
    if (d.cab.z[0] > -1.0) { // Hutze auf der Haube, der Neigung angepasst
      const z = (-1.05 + d.cab.z[0]) / 2 - 0.12, a = Math.atan((D(z + 0.2) - D(z - 0.2)) / 0.4), y = D(z) + d.crown;
      S.add('carbon', new RoundedBoxGeometry(0.44 * k, 0.12 * k, 0.5, 3, 0.03).rotateX(-a).translate(0, y + 0.03 * k, z));
      S.box('black', 0.36 * k, 0.05 * k, 0.03, 0, y + 0.045 * k - Math.sin(a) * 0.25, z - 0.245, -a);
    } else { // Mittelmotor: Lufthutze hinter dem Dach
      S.add('carbon', new RoundedBoxGeometry(0.34 * k, 0.12 * k, 0.6, 3, 0.03).rotateX(0.14).translate(0, d.cab.h + 0.005, d.cab.z[2] + 0.22));
      S.box('black', 0.27 * k, 0.06 * k, 0.02, 0, d.cab.h + 0.05, d.cab.z[2] - 0.08);
    }
  }
  // Auspuff
  const pipes = L.engine >= 8 ? [-0.62, -0.5, 0.5, 0.62] : L.engine >= 3 ? [-0.55, 0.55] : [0.5];
  for (const x of pipes) { S.add('chrome', new THREE.CylinderGeometry(0.045, 0.045, 0.22, 14, 1, true).rotateX(Math.PI / 2).translate(x, d.floor + 0.09, z1 + 0.03)); S.add('black', new THREE.CircleGeometry(0.042, 14).translate(x, d.floor + 0.09, z1 + 0.06)); }
}

/** Positionen der Boost-Düsen */
function nozzles(level) {
  if (!level) return [];
  if (level < 4) return [[0, 0.5]];
  if (level < 9) return [[-0.24, 0.5], [0.24, 0.5]];
  return [[-0.32, 0.46], [0.32, 0.46], [-0.13, 0.56], [0.13, 0.56]];
}

function wheelGeometry(width, level, covers) {
  const w = width / 2, R = WHEEL_R, r = level >= 3 ? 0.262 : 0.225, axis = (g) => g.rotateZ(-Math.PI / 2);
  const tire = axis(new THREE.LatheGeometry([[r, -w * 0.92], [r + 0.03, -w], [R - 0.035, -w], [R - 0.006, -w * 0.82], [R, -w * 0.5], [R, w * 0.5], [R - 0.006, w * 0.82], [R - 0.035, w], [r + 0.03, w], [r, w * 0.92]].map(([a, b]) => new THREE.Vector2(a, b)), 40));
  const rim = [axis(new THREE.LatheGeometry([[r, -w * 0.92], [r - 0.02, -w * 0.8], [r - 0.025, w * 0.7], [r + 0.004, w * 0.95]].map(([a, b]) => new THREE.Vector2(a, b)), 36))];
  const x = w * 0.62;
  const spoke = (a, len, wd, th, off = 0) => new THREE.BoxGeometry(th, len, wd).translate(0, len / 2 + 0.03, 0).rotateX(a).translate(x + off, 0, 0);
  if (covers) { rim.push(axis(new THREE.CylinderGeometry(r * 0.98, r * 0.98, 0.02, 32)).translate(x + 0.02, 0, 0)); for (let i = 0; i < 9; i++) rim.push(spoke((i / 9) * 6.283, r - 0.05, 0.02, 0.03, 0.03)); }
  else if (level < 3) { rim.push(axis(new THREE.CylinderGeometry(r * 0.97, r * 0.97, 0.02, 28)).translate(x - 0.02, 0, 0)); for (let i = 0; i < 8; i++) rim.push(axis(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 8)).translate(x, Math.sin(i * 0.785) * 0.15, Math.cos(i * 0.785) * 0.15)); }
  else if (level < 8) for (let i = 0; i < 5; i++) rim.push(spoke((i / 5) * 6.283, r - 0.03, 0.062, 0.035));
  else for (let i = 0; i < 10; i++) rim.push(spoke((i / 10) * 6.283 + (i % 2) * 0.12, r - 0.03, 0.028, 0.03));
  rim.push(axis(new THREE.CylinderGeometry(0.05, 0.06, 0.05, 16)).translate(x + 0.01, 0, 0));
  const strip = (g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; };
  return { tire: strip(tire), rim: mergeGeometries(rim.map(strip)), disc: strip(axis(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 28))) };
}

const SOFTEN = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(1.6));\n#include <opaque_fragment>'); };

const FLAME = {
  uniforms: { time: { value: 0 }, power: { value: 0 }, core: { value: new THREE.Color('#bfe4ff') }, edge: { value: new THREE.Color('#ff5a12') } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: 'varying vec2 vUv; uniform float time,power; void main(){ vUv = uv; vec3 p = position; float t = uv.y; p.xy *= 1.+.18*sin(time*60.+t*9.)*t; p.z *= power*(.92+.08*sin(time*83.)); gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }',
  fragmentShader: `varying vec2 vUv; uniform float time,power; uniform vec3 core,edge; void main(){ float t = vUv.y; float d = .75+.25*sin(t*34.-time*70.); vec3 c = mix(core*3.4,edge*2.2,smoothstep(.05,.55,t)); gl_FragColor = vec4(c*d,(1.-t)*(1.-t)*min(1.,power));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
};

/** Umbauten am fertigen Modell, angepasst an dessen Umriss */
function modelParts(A, M, L) {
  const S = new Shell(), { z0, z1, W } = A, rear = z1 - (M.wing || 0.3), dr = A.side(rear), wr = Math.min(0.92, W(rear));
  if (L.aero >= 2 && L.aero < 5) S.box('carbon', wr * 1.5, 0.028, 0.2, 0, dr + 0.05, rear + 0.05, 0.25);
  if (L.aero >= 5) {
    const big = L.aero >= 11, y = Math.max(dr + 0.26, A.h * (big ? 1.04 : 0.97)), w = wr * (big ? 2.0 : 1.8);
    S.add('carbon', new RoundedBoxGeometry(w, 0.034, 0.32, 2, 0.016).rotateX(0.14).translate(0, y, rear + 0.1));
    if (big) S.add('carbon', new RoundedBoxGeometry(w, 0.024, 0.15, 2, 0.011).rotateX(0.42).translate(0, y + 0.1, rear + 0.26));
    for (const s of [-1, 1]) {
      S.box('black', 0.028, y - dr + 0.08, 0.15, s * 0.5, (y + dr) / 2 - 0.04, rear + 0.06);
      S.add(big ? 'accent' : 'carbon', new RoundedBoxGeometry(0.022, big ? 0.24 : 0.13, 0.4, 2, 0.01).translate(s * (w / 2), y + 0.02, rear + 0.12));
    }
  }
  if (L.aero >= 3) { // Frontsplitter: folgt der Kontur der Schnauze und steht wenige Zentimeter vor
    const pts = []; for (let i = 0; i <= 14; i++) { const z = z0 + 0.6 * (i / 14) ** 1.6; pts.push([Math.max(0.12, W(z)) * (i ? 1.01 : 0.9), z - 0.05]); }
    const shape = new THREE.Shape([...pts.map(([x, z]) => new THREE.Vector2(x, z)), ...pts.reverse().map(([x, z]) => new THREE.Vector2(-x, z))]);
    S.add('carbon', new THREE.ExtrudeGeometry(shape, { depth: 0.018, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, Math.max(0.1, A.low(z0 + 0.25) + 0.012), 0));
  }
  if (L.aero >= 8) for (const x of [-0.45, -0.15, 0.15, 0.45]) S.box('carbon', 0.02, 0.12, 0.34, x, A.low(z1 - 0.3) + 0.05, z1 - 0.14);
  if (L.engine >= 4 && M.scoop) {
    const [z, size] = M.scoop, k = size * (L.engine >= 10 ? 1.2 : 1), a = Math.atan((A.mid(z + 0.22) - A.mid(z - 0.22)) / 0.44), y = A.mid(z);
    S.add('carbon', new RoundedBoxGeometry(0.4 * k, 0.12 * k, 0.72, 4, 0.045).rotateX(-a - 0.05).translate(0, y + 0.01 * k, z));
    S.box('black', 0.3 * k, 0.04 * k, 0.03, 0, y + 0.024 * k - Math.sin(a) * 0.35, z - 0.352, -a);
  }
  const pipes = L.engine >= 8 ? [-0.62, -0.5, 0.5, 0.62] : L.engine >= 3 ? [-0.55, 0.55] : [];
  for (const x of pipes) { S.add('chrome', new THREE.CylinderGeometry(0.045, 0.045, 0.3, 18, 1, true).rotateX(Math.PI / 2).translate(x, M.pipeY, A.back(x, M.pipeY) - 0.1)); S.add('black', new THREE.CircleGeometry(0.042, 18).translate(x, M.pipeY, A.back(x, M.pipeY) + 0.01)); }
  return S;
}

export class CarModel {
  constructor(id, paint, levels) {
    const A = carAsset(id), M = MODEL[id], d = A ? { ...DESIGN[id], finish: M.finish } : DESIGN[id];
    this.group = new THREE.Group(); this.body = new THREE.Group(); this.group.add(this.body);
    const std = (o) => new THREE.MeshStandardMaterial(o);
    const neon = id === 'future' ? '#27e7ff' : '#ffffff';
    this.mat = {
      paint: new THREE.MeshPhysicalMaterial({ color: paint, metalness: 0.25, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.05, ...d.finish }),
      black: std({ color: '#0d0f11', roughness: 0.6 }), well: std({ color: '#070809', roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.2 }), trim: std({ color: '#23262a', roughness: 0.75 }),
      carbon: new THREE.MeshPhysicalMaterial({ color: '#17191c', roughness: 0.42, metalness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.15 }),
      glass: new THREE.MeshPhysicalMaterial({ color: '#0a0e12', roughness: 0.04, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02 }),
      chrome: std({ color: '#e3e6e8', metalness: 1, roughness: 0.14, side: THREE.DoubleSide }),
      stripe: new THREE.MeshPhysicalMaterial({ color: new THREE.Color(paint).getHSL({}).l > 0.6 ? '#1a1c1f' : '#f2f0ea', roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.05 }),
      accent: std({ color: '#d8301c', roughness: 0.45 }), plate: std({ color: '#f0efe8', roughness: 0.6 }),
      head: std({ color: '#ffffff', emissive: '#fff3dc', emissiveIntensity: 1.0, roughness: 0.2 }),
      tail: std({ color: '#7a0b08', emissive: '#ff1a0c', emissiveIntensity: 1.5, roughness: 0.25 }),
      neon: std({ color: '#0b2a30', emissive: neon, emissiveIntensity: 1.7 }), neonRear: std({ color: '#300b18', emissive: '#ff2a5e', emissiveIntensity: 2.4 }),
      tire: std({ color: '#141517', roughness: 0.92 }), rim: std({ color: levels.tires >= 8 ? '#a8823a' : id === 'starter' && levels.tires < 3 ? '#8d8f90' : '#b9bdc1', metalness: 0.85, roughness: 0.28, side: THREE.DoubleSide }),
      caliper: std({ color: levels.susp >= 3 ? '#e02a18' : '#5b5e62', roughness: 0.4 }),
      disc: std({ color: '#8b8f93', metalness: 0.9, roughness: 0.4, side: THREE.DoubleSide }), seat: std({ color: '#7d1712', roughness: 0.55, side: THREE.DoubleSide }),
    };
    // Glanzlichter begrenzen, sonst flimmern hauchdünne Kanten der Karosserie
    for (const [k, m] of Object.entries(this.mat)) if (!['head', 'tail', 'neon', 'neonRear'].includes(k)) m.onBeforeCompile = SOFTEN;
    this.wheels = [];
    if (A) this.fromAsset(A, M, levels); else this.fromSections(id, d, levels);

    this.jets = nozzles(levels.boost).map(([x, y]) => (A ? [x, M.jetY + (y - 0.5) * 1.1] : [x, y])); this.flames = [];
    this.flameMat = new THREE.ShaderMaterial({ ...FLAME, uniforms: THREE.UniformsUtils.clone(FLAME.uniforms) });
    let zr = d.z[1] + d.bulge * 0.6;
    for (const [x, y] of this.jets) {
      if (A) zr = A.back(x, y) - 0.03;
      const R = this.jets.length > 2 ? 0.085 : 0.11, n = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.25, R * 0.8, 0.34, 20, 1, true).rotateX(Math.PI / 2), this.mat.chrome);
      n.position.set(x, y, zr); n.castShadow = true;
      const inner = new THREE.Mesh(new THREE.CircleGeometry(R * 0.85, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a2a').multiplyScalar(1.6) })); inner.position.set(x, y, zr + (A ? 0.12 : -0.05));
      const f = new THREE.Mesh(new THREE.ConeGeometry(R * 1.1, 3.4, 18, 8, true).rotateX(Math.PI / 2).translate(0, 0, 1.7), this.flameMat); f.position.set(x, y, zr + 0.1); f.visible = false; f.frustumCulled = false;
      this.body.add(n, inner, f); this.flames.push(f);
    }
    this.jetZ = zr;
    this.angle = 0; this.roll = 0; this.squat = 0; this.steer = 0; this.power = 0;
  }

  /** Fertiges Modell: Karosserie, vier gleiche Räder, passende Umbauten */
  fromAsset(A, M, levels) {
    const m = this.mat, w = A.wheels, two = ['paint', 'black', 'trim', 'carbon', 'glass', 'tire', 'tail', 'head', 'caliper', 'plate'];
    for (const k of two) m[k].side = THREE.DoubleSide;
    if (M.rim && levels.tires < 8) m.rim.color.set(M.rim);
    if (M.glass) { m.glass.transparent = true; m.glass.opacity = M.glass; }
    const mesh = (role, g, to) => { const o = new THREE.Mesh(g, m[role] || m.trim); o.castShadow = role !== 'seat' && role !== 'head'; o.receiveShadow = !['head', 'tail', 'glass'].includes(role); to.add(o); return o; };
    for (const [role, g] of A.body) mesh(role === 'rim' ? 'chrome' : levels.weight >= 6 && role === 'black' ? 'carbon' : role, g, this.body);
    modelParts(A, M, levels).build(m, this.body);
    const wide = 1 + Math.min(0.22, levels.tires * 0.012);
    for (const [sx, front] of [[-1, true], [1, true], [-1, false], [1, false]]) {
      const hub = new THREE.Group(), spin = new THREE.Group(), side = new THREE.Group(), r = front ? w.rf : w.r;
      hub.position.set(sx * (front ? w.xf : w.x), r, front ? w.zf : w.zb); if (sx < 0) side.rotation.y = Math.PI;
      side.scale.set(wide, r / w.r, r / w.r);
      for (const [role, g] of A.wheel) mesh(role, g, role === 'caliper' ? side : spin);
      side.add(spin); hub.add(side); this.group.add(hub); this.wheels.push({ hub, spin, front, sx, r });
    }
  }

  /** Ersatz ohne Modelldatei */
  fromSections(id, d, levels) {
    bodyShell(d, levels).build(this.mat, this.body);
    const lv = Math.max(levels.tires, { starter: 0, sports: 3, muscle: 3, super: 5, hyper: 8, future: 8 }[id]);
    const width = d.tire * (1 + Math.min(0.25, levels.tires * 0.015)), geo = wheelGeometry(width, lv, d.covers);
    for (const [sx, z] of [[-1, -AXLE], [1, -AXLE], [-1, AXLE], [1, AXLE]]) {
      const hub = new THREE.Group(), spin = new THREE.Group();
      hub.position.set(sx * (d.track - 0.01), WHEEL_R, z);
      const side = new THREE.Group(); if (sx < 0) side.rotation.y = Math.PI; // Felge zeigt nach aussen
      for (const [g, m] of [[geo.tire, 'tire'], [geo.rim, 'rim'], [geo.disc, 'chrome']]) { const w = new THREE.Mesh(g, this.mat[m]); w.castShadow = true; spin.add(w); }
      const cal = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.17), this.mat.caliper); cal.position.set(0.02, 0.13, 0.05);
      side.add(spin, cal); hub.add(side); this.group.add(hub);
      this.wheels.push({ hub, spin, front: z < 0, sx, r: WHEEL_R });
    }
  }

  setPaint(hex) { this.mat.paint.color.set(hex); this.mat.stripe.color.set(this.mat.paint.color.getHSL({}).l > 0.6 ? '#1a1c1f' : '#f2f0ea'); }

  /** Bewegliche Teile: Räder, Federung, Seitenneigung, Flamme */
  update(dt, { speed = 0, steer = 0, comp = [STATIC, STATIC], boost = false, accel = 0, side = 0, brake = false } = {}) {
    this.angle -= Math.min(speed / this.wheels[2].r, 70) * dt;
    this.steer = damp(this.steer, steer, 9, dt); this.roll = damp(this.roll, clamp(side * 0.012, -0.09, 0.09), 7, dt);
    this.squat = damp(this.squat, clamp(accel * 0.0022, -0.05, 0.045), 5, dt);
    this.body.rotation.set(this.squat, 0, this.roll);
    for (const w of this.wheels) {
      w.spin.rotation.x = w.sx < 0 ? -this.angle : this.angle;
      const c = comp[w.front ? 0 : 1];
      w.hub.position.y = w.r + damp(w.hub.position.y - w.r, clamp(c - STATIC, -0.11, 0.09), 40, dt);
      if (w.front) w.hub.rotation.y = -this.steer * 0.32;
    }
    this.power = damp(this.power, boost ? 1 : 0, boost ? 14 : 9, dt);
    this.flameMat.uniforms.power.value = this.power; this.flameMat.uniforms.time.value = (this.flameMat.uniforms.time.value + dt) % 100;
    for (const f of this.flames) f.visible = this.power > 0.03;
    this.mat.tail.emissiveIntensity = brake ? 3.5 : 1.3;
  }

  dispose() { this.group.traverse((o) => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); }); for (const m of Object.values(this.mat)) m.dispose(); this.flameMat.dispose(); }
}
export { STATIC };
