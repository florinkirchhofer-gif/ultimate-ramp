// Garage auf dem Gipfel: heller Hangar mit offenem Tor zur Rampe, Drehscheibe und Werkstatt.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three';
import { CarModel } from './carModel.js';
import { carSettled, loadCar } from './carAssets.js';
import { Particles } from './particles.js';
import { Builder, canvasTexture, tint, damp, clamp, lerp, ridge, smooth } from './util.js';
import { THEMES, createSky } from './worlds.js';
import { mergeGeometries } from 'three';

export const VIEWS = {
  front: { yaw: -0.62, pitch: 0.16, dist: 6.4, y: 0.62 },
  side: { yaw: -1.57, pitch: 0.08, dist: 6.2, y: 0.62 },
  rear: { yaw: -2.55, pitch: 0.20, dist: 6.2, y: 0.65 },
  top: { yaw: -0.8, pitch: 0.85, dist: 7.2, y: 0.4 },
};

export class Garage {
  constructor(renderer) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1.7, 0.1, 9000);
    this.room = new THREE.Group(); this.scene.add(this.room);
    this.build();
    this.scene.environment = this.makeEnvironment(renderer);
    this.scene.environmentIntensity = 0.9;
    this.view = { ...VIEWS.front }; this.goal = { ...VIEWS.front }; this.idle = 0; this.offset = 0; this.offsetY = 0;
    this.sparks = new Particles(260, true); this.scene.add(this.sparks.points);
    this.pulse = 0;
  }

  /** Spiegelungen: Lichtband-Studio als Umgebung */
  makeEnvironment(renderer) {
    const s = new THREE.Scene(), box = (w, h, d, x, y, z, c, k = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
    box(24, 9, 24, 0, 3.5, 0, '#5a5f64', 0.55); box(24, 0.1, 24, 0, -0.9, 0, '#54524e', 0.5);
    for (const x of [-4.5, 0, 4.5]) box(1.1, 0.1, 15, x, 7.4, 0, '#fff6e8', 9);
    box(12, 5.5, 0.1, 0, 2.6, -11.8, '#cfe6fb', 4.5); box(0.1, 1.2, 14, 11.8, 3, 0, '#ffe3bf', 2.4); box(0.1, 1.2, 14, -11.8, 3, 0, '#dfeeff', 2.0);
    const gen = new THREE.PMREMGenerator(renderer), rt = gen.fromScene(s, 0.02); gen.dispose();
    s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    return rt.texture;
  }

  build() {
    const add = (geo, mat, x = 0, y = 0, z = 0, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = shadow; this.room.add(m); return m; };
    const std = (color, roughness = 0.7, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });
    const X = 10, Zb = 9, Zf = -9, H = 6.4;

    // Boden: geschliffener Beton, leicht durchsichtig über dem gespiegelten Auto
    const floorTex = canvasTexture(1024, 1024, (c, w) => {
      c.fillStyle = '#a5a49f'; c.fillRect(0, 0, w, w);
      for (let i = 0; i < 260; i++) { const x = Math.random() * w, y = Math.random() * w, r = 30 + Math.random() * 150, g = c.createRadialGradient(x, y, 0, x, y, r), v = Math.random() < 0.5 ? 0 : 255; g.addColorStop(0, `rgba(${v},${v},${v},.045)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
      for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '30,30,30' : '255,255,255'},${Math.random() * 0.12})`; c.fillRect(Math.random() * w, Math.random() * w, 1.5, 1.5); }
      c.strokeStyle = 'rgba(40,40,40,.55)'; c.lineWidth = 2; for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * 256, 0); c.lineTo(i * 256, w); c.moveTo(0, i * 256); c.lineTo(w, i * 256); c.stroke(); }
    }, { aniso: 16 });
    const floor = add(new THREE.PlaneGeometry(2 * X, Zb - Zf + 1), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.32, metalness: 0.05, transparent: true, opacity: 0.86 }), 0, 0, -0.5);
    floor.rotation.x = -Math.PI / 2; floor.castShadow = false; floor.renderOrder = 1;
    add(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2b2c2d' }), 0, -2.6, 0, false);

    // Markierungen: rote Fahrspur zum Tor, Ring um die Drehscheibe
    const line = std('#d8301c', 0.5, 0, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), white = std('#f1efe8', 0.5, 0, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    for (const x of [-1.55, 1.55]) add(new THREE.PlaneGeometry(0.12, 6.0).rotateX(-Math.PI / 2), white, x, 0.006, -6.3, false).receiveShadow = true;
    for (let i = 0; i < 3; i++) { const sh = new THREE.Shape([[-0.8, 0], [0, 0.55], [0.8, 0], [0.8, 0.35], [0, 0.9], [-0.8, 0.35]].map(([x, y]) => new THREE.Vector2(x, y))); add(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), line, 0, 0.007, -4.2 - i * 1.4, false).receiveShadow = true; }
    const ring = add(new THREE.RingGeometry(2.72, 2.84, 96).rotateX(-Math.PI / 2), line, 0, 0.007, 0, false); ring.receiveShadow = true;
    this.halo = add(new THREE.RingGeometry(2.60, 2.70, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.0, depthWrite: false }), 0, 0.012, 0, false);

    // Wände mit Paneelen und umlaufendem Streifen
    const wall = std('#c9cbc8', 0.75), dark = std('#33383d', 0.6), red = std('#d8301c', 0.55), steel = std('#8d9398', 0.4, 0.7);
    const b = new Builder(), cw = new THREE.Color('#cfd1cd'), cd = new THREE.Color('#3a4046'), cr = new THREE.Color('#d8301c'), cg = new THREE.Color('#8b9196');
    for (const sx of [-1, 1]) {
      b.box(sx * X - 0.1, 0, Zf, sx * X + 0.1, H, Zb, cw);
      for (let z = Zf + 0.75; z < Zb; z += 1.5) b.box(sx * X - 0.16, 0, z - 0.03, sx * X + 0.16, H, z + 0.03, cg);
      b.box(sx * X - 0.18, 0, Zf, sx * X + 0.18, 0.9, Zb, cd); b.box(sx * X - 0.2, 0.9, Zf, sx * X + 0.2, 1.02, Zb, cr);
    }
    b.box(-X, 0, Zb - 0.1, X, H, Zb + 0.1, cw); b.box(-X, 0, Zb - 0.18, X, 0.9, Zb, cd); b.box(-X, 0.9, Zb - 0.2, X, 1.02, Zb, cr);
    // Torwand mit Öffnung
    const gw = 6.6, gh = 4.7;
    b.box(-X, 0, Zf - 0.25, -gw, H, Zf, cd); b.box(gw, 0, Zf - 0.25, X, H, Zf, cd); b.box(-gw, gh, Zf - 0.25, gw, H, Zf, cd);
    for (const x of [-gw, gw]) for (let y = 0; y < gh; y += 0.5) b.box(x - 0.14, y, Zf - 0.3, x + 0.14, y + 0.5, Zf + 0.06, Math.round(y * 2) % 2 ? cr : cw);
    // Dachträger
    for (let z = Zf + 1; z <= Zb; z += 3) { b.box(-X, H - 0.45, z - 0.1, X, H - 0.3, z + 0.1, cd); b.box(-X, H - 0.05, z - 0.1, X, H + 0.05, z + 0.1, cd); for (let x = -X; x < X; x += 1.25) b.quad([x, H - 0.3, z], [x + 0.08, H - 0.3, z], [x + 0.7, H, z], [x + 0.62, H, z], cd); }
    b.box(-X, H + 0.05, Zf, X, H + 0.2, Zb, new THREE.Color('#5d6368'));
    add(b.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.1, side: THREE.DoubleSide }));

    // Leuchtbänder
    const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4e2').multiplyScalar(2.6) });
    for (const x of [-4.5, 0, 4.5]) for (const z of [-5.2, 0, 5.2]) { add(new THREE.BoxGeometry(0.5, 0.05, 3.6), lamp, x, H - 0.62, z, false); add(new THREE.BoxGeometry(0.66, 0.12, 3.76), dark, x, H - 0.54, z, false); }

    // Drehscheibe
    add(new THREE.CylinderGeometry(2.6, 2.62, 0.05, 96), std('#4b4f53', 0.35, 0.6, { transparent: true, opacity: 0.88 }), 0, -0.02, 0).castShadow = false;

    this.furniture(add, std, { wall, dark, red, steel });
    this.vista();

    // Licht: Tageslicht durchs Tor, Deckenlicht von oben
    const key = new THREE.SpotLight('#fff3e0', 150, 22, 0.75, 0.7, 2); key.position.set(2.8, 6.8, 2.6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03; key.shadow.radius = 5;
    const day = new THREE.DirectionalLight('#dcebff', 1.5); day.position.set(-3, 5, -12);
    this.scene.add(key, key.target, day, new THREE.HemisphereLight('#f4f2ec', '#6e6a62', 0.65));
  }

  furniture(add, std, m) {
    // Werkzeugwagen und Schränke
    const cab = (x, z, w, h, ry, mat) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
      const box = new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.6, 3, 0.03), mat); box.position.y = h / 2 + 0.08; box.castShadow = box.receiveShadow = true; g.add(box);
      const rows = Math.round(h / 0.24), hg = [];
      for (let i = 0; i < rows; i++) { const y = 0.08 + (h * (i + 0.5)) / rows; hg.push(new THREE.BoxGeometry(w * 0.86, 0.025, 0.03).translate(0, y + 0.04, 0.32), new THREE.BoxGeometry(w * 0.94, 0.008, 0.012).translate(0, y - h / rows / 2, 0.30)); }
      const hm = new THREE.Mesh(mergeGeometries(hg), m.steel); g.add(hm); this.room.add(g);
    };
    cab(-9.4, -4.6, 1.5, 1.05, Math.PI / 2, m.red); cab(-9.4, -2.9, 1.5, 1.05, Math.PI / 2, m.red); cab(-9.4, -1.0, 1.9, 1.9, Math.PI / 2, m.dark);
    cab(9.4, 2.4, 1.9, 1.9, -Math.PI / 2, m.dark); cab(9.4, 0.4, 1.5, 1.05, -Math.PI / 2, m.red);
    // Werkbank mit Lochwand
    add(new RoundedBoxGeometry(0.75, 0.08, 4.4, 2, 0.02), std('#9b6f42', 0.6), -9.45, 0.98, 2.6);
    for (const z of [0.6, 2.6, 4.6]) add(new THREE.BoxGeometry(0.6, 0.94, 0.08), m.steel, -9.45, 0.47, z);
    add(new THREE.BoxGeometry(0.06, 1.5, 4.2), std('#2c3035', 0.8), -9.8, 2.05, 2.6);
    const tools = []; for (let i = 0; i < 18; i++) tools.push(new THREE.BoxGeometry(0.03, 0.28 + (i % 4) * 0.13, 0.05).rotateX((i % 3 - 1) * 0.06).translate(-9.74, 2.25 - (i % 2) * 0.45, 0.8 + i * 0.21));
    add(mergeGeometries(tools), m.steel);
    // Reifenstapel und Reifenregal
    const tg = new THREE.TorusGeometry(0.27, 0.115, 12, 28).rotateX(Math.PI / 2), tire = std('#17181a', 0.9), stack = [];
    for (const [x, z, n] of [[-8.7, 7.6, 4], [-7.8, 7.9, 3], [8.7, -6.7, 5], [8.6, -5.8, 2]]) for (let i = 0; i < n; i++) stack.push(tg.clone().translate(x + (i % 2) * 0.03, 0.12 + i * 0.225, z));
    const upright = new THREE.TorusGeometry(0.27, 0.115, 12, 28);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) stack.push(upright.clone().rotateY(Math.PI / 2).rotateY(Math.PI / 2).translate(-3.6 + i * 0.9, 1.5 + r * 0.95, 8.5));
    add(mergeGeometries(stack), tire);
    const shelf = []; for (let r = 0; r < 3; r++) shelf.push(new THREE.BoxGeometry(8.6, 0.05, 0.7).translate(0, 1.1 + r * 0.95, 8.5)); for (const x of [-4.3, 0, 4.3]) shelf.push(new THREE.BoxGeometry(0.07, 3.9, 0.7).translate(x, 1.95, 8.55));
    add(mergeGeometries(shelf), m.steel);
    // Fässer und Kisten
    for (const [x, z, c] of [[8.9, -3.6, '#1f5fbf'], [8.3, -4.1, '#d8301c']]) { add(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 24), std(c, 0.45, 0.2), x, 0.45, z); add(new THREE.CylinderGeometry(0.31, 0.31, 0.04, 24), m.steel, x, 0.9, z); }
    // Schilder
    const sign = (text, w, h, x, y, z, ry, bg, fg) => { const t = canvasTexture(1024, Math.round((1024 * h) / w), (c, cw, ch) => { c.fillStyle = bg; c.fillRect(0, 0, cw, ch); c.fillStyle = fg; c.font = `800 ${ch * 0.62}px Saira, "Arial Narrow", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, cw / 2, ch * 0.54, cw * 0.92); }); const s = add(new THREE.BoxGeometry(w, h, 0.06), [0, 1, 2, 3, 4, 5].map((i) => (i === 4 ? new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: '#fff', emissiveMap: t, emissiveIntensity: 0.25 }) : m.dark)), x, y, z); s.rotation.y = ry; };
    sign('ULTIMATE RAMP', 6.4, 0.95, 0, 5.42, -8.95, 0, '#d8301c', '#ffffff');
    sign('BOXENSTOPP', 3.6, 0.6, 9.8, 3.6, 1.4, -Math.PI / 2, '#f1efe8', '#17191c'); sign('GIPFEL 2.640 m', 3.8, 0.6, -9.8, 3.9, -3.2, Math.PI / 2, '#f1efe8', '#17191c');
  }

  /** Blick aus dem Tor: Himmel, Berge und die abfallende Rampe */
  vista() {
    const th = { ...THEMES.alps, sunDir: [-0.5, 0.42, -0.8] };
    this.sky = createSky(th); this.scene.add(this.sky);
    const pos = [], col = [], snow = new THREE.Color('#f2f6fa'), rock = new THREE.Color('#6d747c'), wood = new THREE.Color('#40603a'), haze = new THREE.Color(th.horizon), c = new THREE.Color();
    // Tal vor dem Tor: Gitter mit Bergflanken links und rechts, einmalig beleuchtet
    const NX = 84, NZ = 54, xs = (i) => { const u = (i / NX) * 2 - 1; return Math.sign(u) * (Math.abs(u) ** 1.7) * 3600; }, zs = (k) => -40 - (k / NZ) ** 1.5 * 4600;
    const H = (x, z) => -60 + z * 0.10 + smooth(60, 1100, Math.abs(x)) * 780 * (0.25 + ridge(x / 1150 + 5, z / 1150 + 3, 5)) + smooth(2300, 4400, -z) * 900 * ridge(x / 900 + 9, z / 900, 4) - 30 * smooth(0, 60, Math.abs(x));
    const L = new THREE.Vector3(-0.5, 0.75, 0.35).normalize(), A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();
    for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
      const P = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]].map(([a, b]) => [xs(a), H(xs(a), zs(b)), zs(b)]);
      for (const f of [[P[0], P[1], P[2]], [P[0], P[2], P[3]]]) {
        A.set(f[1][0] - f[0][0], f[1][1] - f[0][1], f[1][2] - f[0][2]); B.set(f[2][0] - f[0][0], f[2][1] - f[0][1], f[2][2] - f[0][2]); N.crossVectors(A, B).normalize();
        const y = (f[0][1] + f[1][1] + f[2][1]) / 3 - f[0][2] * 0.06, d = Math.hypot(f[0][0], f[0][2]);
        c.copy(wood).lerp(rock, smooth(20, 190, y + (1 - N.y) * 160)).lerp(snow, smooth(200, 340, y) * smooth(0.35, 0.6, N.y)).multiplyScalar(0.45 + 0.75 * Math.max(0, N.dot(L))).lerp(haze, 0.85 * smooth(0, 5200, d));
        for (const p of f) { pos.push(...p); col.push(c.r, c.g, c.b); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    // Rampe
    const b = new Builder(), deck = new THREE.Color('#6b7076'), r = new THREE.Color('#d8301c'), w = new THREE.Color('#eceae4');
    const y = (d) => -0.02 - 0.0045 * d * d * smooth(0, 14, d) / (1 + d * 0.012), seg = [];
    for (let i = 0; i <= 60; i++) seg.push(i * i * 0.16);
    for (let i = 1; i < seg.length; i++) { const a = seg[i - 1], e = seg[i], za = -9.2 - a, ze = -9.2 - e; b.quad([-5.5, y(a), za], [5.5, y(a), za], [5.5, y(e), ze], [-5.5, y(e), ze], deck); for (const x of [-5.6, 5.6]) b.quad([x, y(a) + 0.8, za], [x, y(a) + 0.35, za], [x, y(e) + 0.35, ze], [x, y(e) + 0.8, ze], i % 2 ? r : w); b.quad([-0.12, y(a) + 0.02, za], [0.12, y(a) + 0.02, za], [0.12, y(e) + 0.02, ze], [-0.12, y(e) + 0.02, ze], w); }
    this.scene.add(new THREE.Mesh(b.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })));
  }

  showCar(id, paint, levels) {
    this.want = id;
    if (!carSettled(id)) { loadCar(id).then(() => { if (this.want === id) this.showCar(id, this.wantPaint, this.wantLevels); }); this.wantPaint = paint; this.wantLevels = levels; return; } // altes Auto bleibt stehen, bis das neue geladen ist
    const key = JSON.stringify([id, levels]);
    if (this.carKey === key) { this.car.setPaint(paint); this.mirror.setPaint(paint); return; }
    for (const c of [this.car, this.mirror]) if (c) { this.scene.remove(c.group); c.dispose(); }
    this.carKey = key;
    this.car = new CarModel(id, paint, levels);
    this.mirror = new CarModel(id, paint, levels); // Spiegelbild unter dem halbtransparenten Boden
    this.mirror.group.scale.y = -1; this.mirror.group.position.y = -0.01;
    this.mirror.group.traverse((o) => { o.castShadow = false; });
    this.scene.add(this.car.group, this.mirror.group);
    this.drop = 0.12;
  }

  /** Rückmeldung nach einem Kauf */
  celebrate() {
    this.pulse = 1; this.drop = 0.10;
    const pal = ['#ffd27a', '#ff7a3a', '#ffffff'].map((c) => new THREE.Color(c));
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * 6.28, r = 1.6 + Math.random() * 0.9;
      this.sparks.add({ s: -Math.cos(a) * r, x: Math.sin(a) * r, y: 0.1, vs: -Math.cos(a) * 1.4, vx: Math.sin(a) * 1.4, vy: 2.2 + Math.random() * 3.2, g: 7, life: 0.6 + Math.random() * 0.7, size: 0.05 + Math.random() * 0.06, color: pal[i % 3], floor: 0.03 });
    }
  }

  setView(name) { Object.assign(this.goal, VIEWS[name]); this.goal.yaw += Math.round((this.view.yaw - this.goal.yaw) / 6.2832) * 6.2832; this.idle = -6; }
  drag(dx, dy) { this.goal.yaw -= dx * 0.008; this.goal.pitch = clamp(this.goal.pitch + dy * 0.005, 0.03, 1.2); this.idle = -4; }
  zoom(f) { this.goal.dist = clamp(this.goal.dist * f, 4.2, 9); this.idle = -4; }

  /** free: freier Bildbereich {x0,x1,y0,y1} in 0..1, in dessen Mitte das Auto stehen soll */
  update(dt, aspect, free, pixelHeight) {
    this.idle += dt;
    if (this.idle > 0) this.goal.yaw += dt * 0.10;
    for (const k of ['yaw', 'pitch', 'dist', 'y']) this.view[k] = damp(this.view[k], this.goal[k], 4.5, dt);
    const v = this.view, cam = this.camera, w = free.x1 - free.x0, h = free.y1 - free.y0;
    const need = Math.max(1, 1.45 / Math.max(0.2, aspect * w), 0.62 / Math.max(0.2, h));
    const far = v.dist * need, d = Math.min(far, 7.8); // im Raum bleiben, Rest über die Brennweite
    cam.fov = Math.min(100, (Math.atan(Math.tan(0.3316) * (far / d)) * 360) / Math.PI);
    cam.position.set(Math.sin(v.yaw) * Math.cos(v.pitch) * d, Math.max(0.35, v.y + Math.sin(v.pitch) * d), -Math.cos(v.yaw) * Math.cos(v.pitch) * d);
    cam.position.x = clamp(cam.position.x, -9.4, 9.4); cam.position.z = clamp(cam.position.z, -8.4, 8); cam.position.y = Math.min(cam.position.y, 5.6);
    cam.lookAt(0, v.y, 0);
    cam.aspect = aspect;
    const ox = 0.5 - (free.x0 + free.x1) / 2, oy = 0.5 - (free.y0 + free.y1) / 2;
    this.offset = damp(this.offset, ox, 6, dt); this.offsetY = damp(this.offsetY, oy, 6, dt);
    cam.setViewOffset(1000 * aspect, 1000, this.offset * 1000 * aspect, this.offsetY * 1000, 1000 * aspect, 1000);
    cam.updateProjectionMatrix();
    this.pulse = Math.max(0, this.pulse - dt * 1.4);
    this.halo.material.opacity = this.pulse; this.halo.scale.setScalar(1 + (1 - this.pulse) * 0.12);
    if (this.car) {
      this.drop = damp(this.drop, 0, 7, dt);
      const y = Math.sin(this.drop * 60) * this.drop * 0.35, comp = [0.083 - y, 0.083 - y];
      this.car.group.position.y = y + 0.006; this.mirror.group.position.y = -y - 0.03;
      this.car.update(dt, { comp }); this.mirror.update(dt, { comp });
    }
    this.sparks.update(dt, 0, 0, pixelHeight, cam.fov);
    this.sky.position.copy(cam.position); this.sky.material.uniforms.time.value += dt;
  }
}
