// Endlose Umgebung: Strecke, Gelände, Bewuchs, Wolken und Tore. Abschnitte werden vor dem Auto gebaut und dahinter entsorgt.
import * as THREE from 'three';
import { mergeGeometries } from 'three';
import { baseHeight, baseSlope, HALF_WIDTH } from '../game/track.js';
import { formatNumber } from '../game/format.js';
import { Builder, canvasTexture, tint, hash, noise, fbm, smooth, clamp, disposeTree } from './util.js';
import { THEMES, terrainHeight, terrainColor, canyonCut, createSky, createBackdrop } from './worlds.js';
import { Items } from './items.js';
import { Particles } from './particles.js';

const CL = 168;                         // Länge eines Abschnitts, Vielfaches der Texturlänge
const W = HALF_WIDTH + 0.35;
const NEAR = [9, 14, 20, 27, 35, 45, 57, 71, 88, 108, 132];
const FAR = [122, 158, 198, 244, 296, 354, 420, 500, 590, 700, 830, 990, 1190, 1450, 1800, 2300];

function propGeometry(kind, world) {
  if (kind === 'pine') {
    const g = world === 'polar' ? ['#b9d3e2', '#8fb3c8', '#6f96b0'] : ['#3f6b35', '#335c30', '#294d2a'];
    return mergeGeometries([
      tint(new THREE.CylinderGeometry(0.16, 0.24, 1.6, 5).translate(0, 0.6, 0), '#5a4332'),
      tint(new THREE.ConeGeometry(1.9, 3.0, 7).translate(0, 2.6, 0), g[2]),
      tint(new THREE.ConeGeometry(1.45, 2.6, 7).rotateY(0.5).translate(0, 4.3, 0), g[1]),
      tint(new THREE.ConeGeometry(0.95, 2.4, 7).rotateY(1).translate(0, 5.9, 0), g[0])]);
  }
  if (kind === 'cactus') return mergeGeometries([
    tint(new THREE.CapsuleGeometry(0.38, 3.4, 4, 8).translate(0, 2, 0), '#4f7a3f'),
    tint(new THREE.CapsuleGeometry(0.24, 1.0, 3, 8).rotateZ(Math.PI / 2).translate(0.8, 2, 0), '#4f7a3f'),
    tint(new THREE.CapsuleGeometry(0.24, 1.2, 3, 8).translate(1.4, 2.7, 0), '#5a8848'),
    tint(new THREE.CapsuleGeometry(0.24, 0.8, 3, 8).rotateZ(Math.PI / 2).translate(-0.7, 1.5, 0), '#4f7a3f'),
    tint(new THREE.CapsuleGeometry(0.24, 0.9, 3, 8).translate(-1.2, 2.0, 0), '#5a8848')]);
  if (kind === 'ice') return mergeGeometries([[0, 0, 5, 0.9], [0.9, 0.4, 3, 0.6], [-0.8, 0.5, 2.4, 0.55]].map(([x, z, h, r], i) =>
    tint(new THREE.ConeGeometry(r, h, 5).rotateZ(-x * 0.18).translate(x, h * 0.42, z), ['#bfe9f7', '#9ad6ee', '#d9f3fb'][i])));
  const g = new THREE.IcosahedronGeometry(1.5, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.72 + 0.5 * hash(Math.round(p.getX(i) * 9), Math.round(p.getY(i) * 9 + p.getZ(i) * 31));
    p.setXYZ(i, p.getX(i) * k * 1.2, p.getY(i) * k * 0.8, p.getZ(i) * k);
  }
  return tint(g, { alps: '#83868a', canyon: '#a85432', polar: '#8fa9ba', moon: '#7a7b80' }[world]);
}

function deckTexture(theme) {
  return canvasTexture(512, 1024, (c, w, h) => {
    c.fillStyle = theme.deck; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 16000; i++) {
      const v = Math.random();
      c.fillStyle = v < 0.5 ? `rgba(0,0,0,${Math.random() * 0.16})` : `rgba(255,255,255,${Math.random() * 0.09})`;
      c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 3);
    }
    for (const x of [0.2, 0.31, 0.45, 0.56, 0.69, 0.8]) { // Reifenspuren
      const g = c.createLinearGradient((x - 0.03) * w, 0, (x + 0.03) * w, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,0,.16)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect((x - 0.03) * w, 0, 0.06 * w, h);
    }
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, 0, w, 4); // Plattenfuge
    c.fillStyle = theme.line;
    for (const x of [0.045, 0.94]) c.fillRect(x * w, 0, 0.015 * w, h);
    c.globalAlpha = 0.85;
    for (const x of [0.345, 0.645]) for (let k = 0; k < 2; k++) c.fillRect(x * w, h * (0.08 + k * 0.5), 0.011 * w, h * 0.22);
  }, { repeat: true, aniso: 16 });
}

function chevronTexture(theme) {
  return canvasTexture(256, 128, (c, w, h) => {
    c.fillStyle = '#f3f1ea'; c.fillRect(0, 0, w, h);
    c.fillStyle = theme.accent;
    c.beginPath(); c.moveTo(0, h); c.lineTo(w / 2, h * 0.45); c.lineTo(w, h); c.lineTo(w, h * 0.5); c.lineTo(w / 2, -h * 0.05); c.lineTo(0, h * 0.5); c.fill();
  }, { repeat: true, aniso: 16 });
}

function signTexture(text, bg, fg) {
  return canvasTexture(1024, 160, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.fillStyle = fg; c.globalAlpha = 0.9;
    for (const x of [0, w - 150]) for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2) c.fillRect(x + i * 30, j * 32, 30, 32);
    c.globalAlpha = 1; c.font = '700 120px Saira, "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, w / 2, h / 2 + 8, w - 340);
  }, {});
}

export class Landscape {
  constructor(track, worldId, detail) {
    this.track = track; this.world = worldId; this.detail = detail;
    const th = (this.theme = THEMES[worldId]);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(th.horizon, th.fog);
    this.sky = createSky(th); this.backdrop = createBackdrop(th, worldId);
    this.scene.add(this.sky, this.backdrop);
    this.view = detail > 0.5 ? 3000 : 1900;

    const sun = (this.sun = new THREE.DirectionalLight(th.sun, th.sunPower));
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 320 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
    this.sunDir = new THREE.Vector3(...th.sunDir).normalize();
    this.hemi = new THREE.HemisphereLight(...th.hemi);
    this.scene.add(sun, sun.target, this.hemi);

    this.mat = {
      deck: new THREE.MeshStandardMaterial({ map: deckTexture(th), roughness: worldId === 'polar' ? 0.35 : 0.82, metalness: 0 }),
      solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide }),
      terrain: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }),
      prop: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }),
      chevron: new THREE.MeshStandardMaterial({ map: chevronTexture(th), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
      glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(th.line).multiplyScalar(1.25) }),
    };
    for (const m of Object.values(this.mat)) m.userData.shared = true;
    this.props = th.props.map((k) => propGeometry(k, worldId));
    this.chunks = new Map(); this.gates = new Map();
    this.items = new Items(this.scene, th);
    this.smoke = new Particles(700, false); this.sparks = new Particles(700, true);
    this.scene.add(this.smoke.points, this.sparks.points);
    if (th.clouds) this.makeClouds(th);
    if (worldId === 'alps' || worldId === 'canyon') this.makeBalloons();
    this.makeStart(th);
    this.os = 0; this.oy = 0;
  }

  // ---------- Abschnitte ----------
  buildChunk(i) {
    const s0 = i * CL, y0 = baseHeight(s0), track = this.track, th = this.theme;
    track.ensure(s0 + CL + 400);
    const group = new THREE.Group();

    // Stützstellen: gleichmässig, bei Schanzen feiner und mit exakten Kanten
    const set = new Set();
    for (let u = 0; u <= CL; u += 6) set.add(u);
    const feats = track.features.filter((f) => f.s0 < s0 + CL && f.s0 + f.len > s0);
    for (const f of feats) {
      const n = Math.ceil(f.len / 2.5);
      for (let k = 0; k <= n; k++) { const u = f.s0 + (f.len * k) / n - s0; if (u > 0 && u < CL) set.add(u); }
      for (const e of [f.L, f.L && f.L + 0.05]) if (e) { const u = f.s0 + e - s0; if (u > 0 && u < CL) set.add(u); }
    }
    const us = [...set].sort((a, b) => a - b).filter((u, k, a) => !k || u - a[k - 1] > 0.04);
    const ys = us.map((u) => track.height(s0 + u) - y0);
    const floor = us.map((u, k) => Math.min(ys[k], baseHeight(s0 + u) - y0) - 1.1);

    // Fahrbahn
    const pos = [], uv = [], idx = [];
    us.forEach((u, k) => {
      pos.push(-W, ys[k], -u, W, ys[k], -u); uv.push(0, u / 24, 1, u / 24);
      if (k) { const a = (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const deck = new THREE.Mesh(g, this.mat.deck); deck.receiveShadow = true;
    group.add(deck);

    // Träger, Leitplanken, Pfosten, Stützen
    const b = new Builder(), pillar = new THREE.Color(th.pillar), rail = new THREE.Color(th.rail), accent = new THREE.Color(th.accent), dark = new THREE.Color(th.pillar).multiplyScalar(0.55);
    for (let k = 1; k < us.length; k++) {
      const a = us[k - 1], c = us[k], ya = ys[k - 1], yc = ys[k], fa = floor[k - 1], fc = floor[k];
      const col = Math.floor((s0 + a) / 12) % 2 ? rail : accent;
      for (const sd of [-1, 1]) {
        const x = sd * W, q = (y1, y2, y3, y4, xx, cc) => (sd > 0 ? b.quad([xx, y1, -a], [xx, y2, -c], [xx, y3, -c], [xx, y4, -a], cc) : b.quad([xx, y2, -c], [xx, y1, -a], [xx, y4, -a], [xx, y3, -c], cc));
        q(fa, fc, yc, ya, x, pillar);
        q(ya + 0.42, yc + 0.42, yc + 0.80, ya + 0.80, x + sd * 0.02, col);
        b.quad([x - 0.05, ya + 0.80, -a], [x + 0.05, ya + 0.80, -a], [x + 0.05, yc + 0.80, -c], [x - 0.05, yc + 0.80, -c], rail);
      }
      b.quad([-W, fa, -a], [-W, fc, -c], [W, fc, -c], [W, fa, -a], dark);
    }
    for (let u = 0; u < CL; u += 6) {
      const y = track.height(s0 + u) - y0;
      for (const x of [-W, W]) b.box(x - 0.07, y - 0.1, -u - 0.07, x + 0.07, y + 0.82, -u + 0.07, dark);
    }
    const cut = (s) => canyonCut(track, s);
    for (let u = 21; u < CL; u += 42) {
      const s = s0 + u, top = Math.min(track.height(s), baseHeight(s)) - y0 - 1.0;
      const ground = terrainHeight(this.world, track, s, 8, cut(s)) - y0 - 3;
      for (const x of [-5.4, 5.4]) b.box(x - 0.55, ground, -u - 0.55, x + 0.55, top, -u + 0.55, pillar);
      b.box(-6.6, top - 0.7, -u - 0.75, 6.6, top, -u + 0.75, pillar);
      for (let y = top - 9; y > ground + 4; y -= 12) b.box(-5, y - 0.3, -u - 0.3, 5, y + 0.3, -u + 0.3, dark);
      // Fahnen am Rand geben Tempogefühl
      const y = track.height(s) - y0;
      for (const x of [-W - 0.5, W + 0.5]) {
        b.box(x - 0.05, y - 1, -u - 0.05, x + 0.05, y + 4.2, -u + 0.05, rail);
        b.quad([x, y + 4.2, -u], [x, y + 3.0, -u], [x + Math.sign(x) * 1.5, y + 3.35, -u], [x + Math.sign(x) * 1.5, y + 3.9, -u], accent);
      }
    }
    const solid = new THREE.Mesh(b.geometry(), this.mat.solid); solid.castShadow = solid.receiveShadow = true;
    group.add(solid);

    if (th.night) {
      const e = new Builder(), white = new THREE.Color(1, 1, 1);
      for (let k = 1; k < us.length; k++) for (const x of [-W + 0.14, W - 0.14])
        e.quad([x - 0.06, ys[k - 1] + 0.04, -us[k - 1]], [x + 0.06, ys[k - 1] + 0.04, -us[k - 1]], [x + 0.06, ys[k] + 0.04, -us[k]], [x - 0.06, ys[k] + 0.04, -us[k]], white);
      group.add(new THREE.Mesh(e.geometry(), this.mat.glow));
    }

    // Schanzen auffällig markieren
    for (const f of feats) if (f.L && f.s0 >= s0) {
      const p = [], t = [], ix = [], n = 14;
      for (let k = 0; k <= n; k++) {
        const s = f.s0 + f.L * (0.25 + (0.75 * k) / n), y = track.height(Math.min(s, f.s0 + f.L - 0.01)) - y0 + 0.02;
        p.push(-W + 0.5, y, -(s - s0), W - 0.5, y, -(s - s0)); t.push(0, s / 5, 1, s / 5);
        if (k) { const a = (k - 1) * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const cg = new THREE.BufferGeometry();
      cg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
      cg.setIndex(ix); cg.computeVertexNormals();
      const m = new THREE.Mesh(cg, this.mat.chevron); m.receiveShadow = true; group.add(m);
    }

    group.add(this.buildTerrain(s0, y0));
    this.addProps(group, i, s0, y0);
    group.userData = { s0, y0 };
    this.scene.add(group);
    this.chunks.set(i, group);
  }

  buildTerrain(s0, y0) {
    const buf = { p: [], c: [] };
    this.terrainPatch(buf, s0, y0, [...NEAR.map((x) => -x).reverse(), 0, ...NEAR], 14, 0);
    this.terrainPatch(buf, s0, y0, FAR.map((x) => -x).reverse(), 4, 122);
    this.terrainPatch(buf, s0, y0, FAR, 4, 122);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(buf.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(buf.c, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat.terrain); m.receiveShadow = true;
    return m;
  }

  terrainPatch(buf, s0, y0, xs, rows, sink) {
    const n = xs.length, H = [], cuts = [], c = new THREE.Color();
    for (let r = 0; r <= rows; r++) {
      const s = s0 + (r * CL) / rows, cut = canyonCut(this.track, s);
      cuts.push(cut);
      for (const x of xs) H.push(terrainHeight(this.world, this.track, s, x, cut) - y0 - (sink && Math.abs(x) === sink ? 4 : 0));
    }
    const face = (a, b, d, cut, rnd, base) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      terrainColor(this.world, c, (a[1] + b[1] + d[1]) / 3 + y0 - base, 1 - Math.abs(ny) / Math.hypot(nx, ny, nz), rnd, cut, noise((s0 - a[2]) / 70, a[0] / 70));
      buf.p.push(...a, ...b, ...d); for (let k = 0; k < 3; k++) buf.c.push(c.r, c.g, c.b);
    };
    for (let r = 0; r < rows; r++) {
      const za = -(r * CL) / rows, zb = -((r + 1) * CL) / rows, base = baseHeight(s0 - zb), cut = (cuts[r] + cuts[r + 1]) / 2, ri = Math.round(s0 / CL) * rows + r;
      for (let k = 0; k < n - 1; k++) {
        const a = [xs[k], H[r * n + k], za], b = [xs[k + 1], H[r * n + k + 1], za], d = [xs[k], H[(r + 1) * n + k], zb], e = [xs[k + 1], H[(r + 1) * n + k + 1], zb];
        const r1 = hash(ri, k + sink), r2 = hash(ri, k + 90 + sink);
        if ((k + r) % 2) { face(a, b, e, cut, r1, base); face(a, e, d, cut, r2, base); } else { face(a, b, d, cut, r1, base); face(b, e, d, cut, r2, base); }
      }
    }
  }

  addProps(group, i, s0, y0) {
    const o = new THREE.Object3D(), world = this.world;
    this.props.forEach((geo, kind) => {
      const rock = kind === this.props.length - 1;
      const max = Math.round((rock ? 26 : world === 'canyon' ? 34 : 190) * this.detail);
      const m = new THREE.InstancedMesh(geo, this.mat.prop, max);
      let n = 0;
      for (let k = 0; k < max; k++) {
        const r1 = hash(i * 131 + k, kind * 7 + 1), r2 = hash(i * 131 + k, kind * 7 + 2), r3 = hash(i * 131 + k, kind * 7 + 3);
        const x = (r2 < 0.5 ? -1 : 1) * (13 + 330 * r3 ** 2.1), s = s0 + r1 * CL, cut = canyonCut(this.track, s);
        if (cut > 0.05) continue;
        const h = terrainHeight(world, this.track, s, x, cut), h2 = terrainHeight(world, this.track, s, x + 4, cut);
        if (!rock && (Math.abs(h2 - h) > 3.4 || h - baseHeight(s) > 130 || (world === 'alps' && noise(s / 90, x / 90) < 0.36))) continue;
        const near = Math.abs(x) < 26;
        const size = rock ? (0.4 + 2.2 * r2 * r2) * (near ? 0.7 : 1.3) : 0.8 + r1 * 0.9;
        o.position.set(x, h - y0 - (rock ? 0.2 : 0.3), -(s - s0)); o.rotation.set(rock ? r1 : 0, r3 * 6.28 * 7, 0); o.scale.setScalar(size); o.updateMatrix();
        m.setMatrixAt(n++, o.matrix);
      }
      m.count = n; m.castShadow = true;
      if (n) { m.computeBoundingSphere(); group.add(m); } else m.dispose();
    });
  }

  // ---------- Tore ----------
  gateStep(s) { return s < 1000 ? 250 : s < 5000 ? 500 : s < 20000 ? 1000 : 2500; }

  buildGate(key, s, text, bg, fg) {
    const g = new THREE.Group(), y0 = this.track.height(s), b = new Builder(), col = new THREE.Color(bg), grey = new THREE.Color(this.theme.rail);
    for (const x of [-W - 0.9, W + 0.9]) {
      for (const [dx, dz] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) b.box(x + dx - 0.07, -2, dz - 0.07, x + dx + 0.07, 9.4, dz + 0.07, grey);
      for (let y = 0; y < 9; y += 1.5) b.box(x - 0.42, y, -0.42, x + 0.42, y + 0.12, 0.42, col);
    }
    const frame = new THREE.Mesh(b.geometry(), this.mat.solid); frame.castShadow = true;
    const tex = signTexture(text, bg, fg);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(2 * W + 2.6, 2.5, 0.5), [0, 1, 2, 3, 4, 5].map((i) => i === 4
      ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: this.theme.night ? 0.9 : 0.25 })
      : new THREE.MeshStandardMaterial({ color: bg })));
    sign.position.y = 8.4; sign.castShadow = true;
    g.add(frame, sign); g.userData = { s0: s, y0, tex };
    this.scene.add(g); this.gates.set(key, g);
  }

  updateGates(s, record) {
    const step = this.gateStep(s), want = new Set();
    for (let d = Math.max(step, Math.ceil((s - 60) / step) * step); d < s + 1500; d += this.gateStep(d)) {
      if (record > 60 && Math.abs(d - record) < 8) continue;
      want.add('m' + d);
      if (!this.gates.has('m' + d)) this.buildGate('m' + d, d, `${formatNumber(d)} m`, '#17191c', '#ffffff');
    }
    if (record > 60 && record > s - 60 && record < s + 1500) {
      want.add('rec');
      if (!this.gates.has('rec')) this.buildGate('rec', record, `REKORD ${formatNumber(Math.floor(record))} m`, '#ffc400', '#17191c');
    }
    for (const [k, g] of this.gates) if (!want.has(k)) { g.userData.tex.dispose(); this.scene.remove(g); disposeTree(g); this.gates.delete(k); }
  }

  /** Starthaus hinter der Startlinie */
  makeStart(th) {
    const b = new Builder(), wall = new THREE.Color('#d8dad8'), dark = new THREE.Color('#2a2e33'), red = new THREE.Color('#d8301c');
    b.box(-12, -14, 8, 12, -0.6, 34, new THREE.Color(th.pillar));
    b.box(-12, -0.6, 10, -8, 7, 34, wall); b.box(8, -0.6, 10, 12, 7, 34, wall); b.box(-12, 7, 9, 12, 8.6, 35, dark); b.box(-12, 5.6, 9.6, 12, 7, 10.4, red);
    b.box(-8, -0.6, 33, 8, 7, 34, dark);
    const g = new THREE.Group(), m = new THREE.Mesh(b.geometry(), this.mat.solid); m.castShadow = m.receiveShadow = true;
    const tex = signTexture('ULTIMATE RAMP', '#d8301c', '#ffffff');
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.35), new THREE.MeshBasicMaterial({ map: tex })); sign.position.set(0, 6.3, 9.5); sign.rotation.y = Math.PI;
    g.add(m, sign); g.userData = { s0: 0, y0: 0 };
    this.start = g; this.scene.add(g);
  }

  // ---------- Wolken und Ballone ----------
  makeClouds(th) {
    const N = Math.round(90 * Math.min(1, th.clouds + 0.2) * (this.detail > 0.5 ? 1 : 0.45));
    const tex = canvasTexture(256, 256, (c, w, h) => {
      // Dichte aus Rauschen mit weichem Rand, unten flacher und dunkler
      const img = c.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = (x / w) * 2 - 1, v = (y / h) * 2 - 1, r = Math.hypot(u, v < 0.15 ? v * 1.15 : v * 1.9);
        const n = fbm(x / 34, y / 30, 5), n2 = fbm(x / 34 + 0.35, y / 30 + 0.5, 4);
        const a = smooth(0.28, 0.82, n * 1.25 + (1 - r) * 0.75 - 0.32) * smooth(1, 0.72, Math.max(Math.abs(u), Math.abs(v)));
        const light = 214 + 60 * (n - n2) * 2 - 46 * smooth(-0.35, 0.55, v), k = (y * w + x) * 4;
        img.data[k] = img.data[k + 1] = clamp(light, 120, 250); img.data[k + 2] = clamp(light + 7, 120, 255); img.data[k + 3] = a * 235;
      }
      c.putImageData(img, 0, 0);
    });
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { map: { value: tex }, tint: { value: new THREE.Color(th.cloudTint) }, haze: { value: new THREE.Color(th.horizon) }, density: { value: th.fog } },
      vertexShader: 'varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 c = modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.); vec2 s = vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz)); vD = -c.z; c.xy += position.xy*s; gl_Position = projectionMatrix*c; }',
      fragmentShader: `uniform sampler2D map; uniform vec3 tint,haze; uniform float density; varying vec2 vUv; varying float vD; void main(){
        vec4 t = texture2D(map,vUv); float f = 1.-exp(-density*density*vD*vD*.6);
        float a = t.a*smoothstep(25.,190.,vD)*(1.-smoothstep(2900.,3600.,vD))*.85; if(a<.01) discard;
        gl_FragColor = vec4(mix(t.rgb*tint*.92,haze,f*.8),a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    this.clouds = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, N);
    this.clouds.frustumCulled = false; this.clouds.renderOrder = 3; this.cloudCount = N;
    this.scene.add(this.clouds);
  }

  updateClouds(s) {
    if (!this.clouds) return;
    const N = this.cloudCount, span = 4400, gap = span / N, o = (this.tmp ||= new THREE.Object3D()), list = [];
    const first = Math.floor((s - 700) / gap);
    for (let k = 0; k < N; k++) {
      const c = first + k, r1 = hash(c, 1), r2 = hash(c, 2), r3 = hash(c, 3), cs = c * gap;
      const near = r3 < 0.14, size = near ? 45 + 45 * hash(c, 5) : 140 + 320 * hash(c, 5);
      const x = (r1 < 0.5 ? -1 : 1) * (near ? 60 + r2 * 60 : 190 + size * 0.8 + r2 * 1700);
      list.push([cs, x, baseHeight(cs) + (near ? 15 + 40 * hash(c, 4) : 60 + 420 * hash(c, 4)), size]);
    }
    for (let k = 0; k < N; k++) { // von hinten nach vorn zeichnen
      const [cs, x, y, size] = list[N - 1 - k];
      o.position.set(x, y - this.oy, -(cs - this.os)); o.scale.set(size * 1.5, size * 0.75, 1); o.rotation.set(0, 0, 0); o.updateMatrix(); this.clouds.setMatrixAt(k, o.matrix);
    }
    this.clouds.instanceMatrix.needsUpdate = true;
  }

  makeBalloons() {
    this.balloons = [];
    const pal = [['#d8301c', '#f6f1e6'], ['#1f5fbf', '#ffd23f'], ['#1f8a5b', '#f6f1e6'], ['#f0b400', '#c2452a'], ['#6b2fa0', '#ffb25e']];
    for (let i = 0; i < 5; i++) {
      const pts = [];
      for (let k = 0; k <= 16; k++) { const t = k / 16, a = t * Math.PI * 0.93; pts.push(new THREE.Vector2(Math.sin(a) * 7.5 * (1 - 0.25 * smooth(0.5, 1, t)), Math.cos(a) * 8.5)); }
      const env = new THREE.LatheGeometry(pts, 24).toNonIndexed(), n = env.attributes.position.count, col = new Float32Array(n * 3);
      const c = pal[i].map((h) => new THREE.Color(h));
      for (let v = 0; v < n; v += 3) {
        const p = env.attributes.position, a = Math.atan2(p.getX(v) + p.getX(v + 1) + p.getX(v + 2), p.getZ(v) + p.getZ(v + 1) + p.getZ(v + 2));
        const k = c[Math.floor(((a + Math.PI) / (2 * Math.PI)) * 12) % 2]; for (let q = 0; q < 3; q++) col.set([k.r, k.g, k.b], (v + q) * 3);
      }
      env.setAttribute('color', new THREE.BufferAttribute(col, 3)); env.deleteAttribute('uv');
      const basket = tint(new THREE.BoxGeometry(2.2, 1.6, 2.2).translate(0, -12, 0), '#7a4f27');
      const ropes = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => tint(new THREE.BoxGeometry(0.06, 4, 0.06).translate(x, -9.6, z), '#403020'));
      const m = new THREE.Mesh(mergeGeometries([env, basket, ...ropes]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }));
      this.balloons.push(m); this.scene.add(m);
    }
  }

  // ---------- Bild für Bild ----------
  /** Neuer Bezugspunkt in der Nähe des Autos, damit die Grafikkarte mit kleinen Zahlen rechnet. */
  setOrigin(s) {
    const o = Math.round(s / 256) * 256;
    if (o !== this.os || !this.placed) { this.os = o; this.oy = baseHeight(o); this.placed = true; return true; }
    return false;
  }

  update(dt, run, car, record, camera, pixelHeight, budget = 1) {
    this.setOrigin(car.s);
    const a = Math.floor((car.s - 330) / CL), b = Math.floor((car.s + this.view) / CL);
    for (const [i, g] of this.chunks) if (i < a || i > b) { this.scene.remove(g); g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else o.geometry?.dispose(); }); this.chunks.delete(i); }
    for (let i = a; i <= b && budget > 0; i++) if (!this.chunks.has(i)) { this.buildChunk(i); budget--; }
    this.updateGates(car.s, record);
    const place = (g) => g.position.set(0, g.userData.y0 - this.oy, -(g.userData.s0 - this.os));
    for (const g of this.chunks.values()) place(g);
    for (const g of this.gates.values()) place(g);
    place(this.start); this.start.visible = car.s < 900;
    this.items.update(dt, run, car.s, this.os, this.oy);
    this.updateClouds(car.s);
    this.balloons?.forEach((m, i) => {
      const cell = Math.floor((car.s + 200) / 760) + i, s = cell * 760 + 330, x = (hash(cell, 77) < 0.5 ? -1 : 1) * (45 + 130 * hash(cell, 78));
      m.position.set(x, baseHeight(s) + 28 + 60 * hash(cell, 79) + Math.sin(performance.now() / 2600 + cell) * 2 - this.oy, -(s - this.os)); m.rotation.y = cell;
    });
    this.smoke.update(dt, this.os, this.oy, pixelHeight, camera.fov); this.sparks.update(dt, this.os, this.oy, pixelHeight, camera.fov);

    // Sonne folgt dem Auto, auf das Raster der Schattenkarte gerundet
    const t = this.sun.target.position; t.set(Math.round(car.x), Math.round(car.y - this.oy), -Math.round(car.s + 18 - this.os));
    this.sun.position.copy(t).addScaledVector(this.sunDir, 160); t && this.sun.target.updateMatrixWorld();
    this.sky.position.copy(camera.position); this.sky.material.uniforms.time.value += dt;
    this.backdrop.position.set(camera.position.x * 0.98, camera.position.y - 230, camera.position.z);
  }

  /** Alles Sichtbare sofort aufbauen, hinter der Startblende */
  prewarm(s) {
    const a = Math.floor((s - 330) / CL), b = Math.floor((s + this.view) / CL);
    for (let i = a; i <= b; i++) if (!this.chunks.has(i)) this.buildChunk(i);
  }

  reset() { this.items.reset(); this.smoke.clear(); this.sparks.clear(); const g = this.gates.get('rec'); if (g) { this.scene.remove(g); g.userData.tex.dispose(); disposeTree(g); this.gates.delete('rec'); } }

  dispose() {
    for (const g of this.gates.values()) g.userData.tex.dispose();
    this.mat.deck.map.dispose(); this.mat.chevron.map.dispose();
    this.scene.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); for (const m of [].concat(o.material || [])) m.dispose(); });
    this.sun.shadow.map?.dispose(); this.scene.environment = null;
  }
}
