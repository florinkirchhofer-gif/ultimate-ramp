// Wandelt die Original-Automodelle (GLB) in kleine Spieldateien um: assets/cars/<id>.bin
// node tools/cars.mjs <Ordner mit c001.glb ...> [id ...]      Quellen und Lizenzen: assets/cars/LIZENZEN.md
// Ablauf: Materialien auf Spielrollen abbilden, Räder abtrennen, vereinfachen, quantisieren, gzip.
import * as THREE from 'three';
import { MeshoptSimplifier as MS, MeshoptEncoder as ME } from 'meshoptimizer';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
await MS.ready; await ME.ready;

// back: Modell schaut nach +z und wird gedreht. scale: auf Meter im Spiel. wide: Breite zusätzlich strecken.
const CARS = {
  starter: { file: 'c001', back: true, scale: 0.0093, budget: 46000, roles: { 'Material.003': 'paint', 'Material.006': 'black', 'Material.007': 'glass', 'Material.004': 'trim', 'Material.005': 'glass', 'Material.001': 'tail', 'Material.002': 'trim', 'Material.008': 'chrome', 'Material.009': 'trim' } },
  sports: { file: 'c002', back: true, scale: 0.94, budget: 52000, roles: { blocker: 'trim', carpaint: 'paint', glass1: 'glass', glass2: null, glass3: 'tail', plastic: 'black', metal1: 'rim', metal2: 'rim', taillights: 'tail', rubber: 'tire' } },
  muscle: { file: 'c037', scale: 0.95, budget: 56000, skip: /^Text/, roles: { 'Material.002': 'glass', 'Material.003': 'tail', 'Material.001': null } },
  super: { file: 'c004', back: true, scale: 0.96, budget: 80000, skip: /Wiper|Pedal|Handle[LR]$|Emblem|Floormats|^Engine|HoodInterior|Door[LR]06/, roles: { Mechanical: 'trim', Glass: 'glass', undefined: 'trim', 'Interior 1': 'trim', 'Interior 2': 'trim', 'Interior 3 Carmine': 'seat', 'Panel Sides': 'trim', Hardware: 'chrome', Dashboard: 'black', Floormat: null, License: 'plate', 'Paint 1 Carmine': 'paint', 'Paint 2 Carmine': 'carbon', Signallight: 'black', Brakelight: 'tail', Headlight: 'head', Mirror: 'chrome', Brake: 'caliper', Disc: 'disc', Tireside: 'tire', Tiretread: 'tire', Rim1: 'rim', Rim2: 'chrome' } },
  hyper: { file: 'c040', back: true, scale: 1.06, budget: 72000, roles: { 'Material.002': 'tail', chrome_StopLight: 'tail', chrome_turnlight: 'tail', 'chrome.001': null } },
  future: { file: 'c033', back: true, scale: 0.80, wide: 1.13, budget: 64000, roles: { 'Material.001': 'head', Material: 'chrome', 'Material.003': 'tail', 'Material.002': null, 'Material.004': 'trim', 'Material.005': 'tail', 'chrome.001': null } },
};
const COMMON = { blockers: 'trim', chrome: 'chrome', plasticShiny: 'glass', plasticBlur: 'trim', plasticMatte: 'trim', headlightCovers: null, 'body_color_supra.001': 'paint', 'rims.001': 'rim', 'rubber___tires.001': 'tire', tireProtector: 'tire', brakeCalipers: 'caliper', 'metal_1.001': 'disc', 'metal_2.001': 'disc', 'chrome.001': 'chrome' };

function readGlb(path) {
  const b = readFileSync(path), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  const acc = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = { 5126: ['readFloatLE', 4], 5125: ['readUInt32LE', 4], 5123: ['readUInt16LE', 2], 5121: ['readUInt8', 1] }[a.componentType], c = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const st = v.byteStride || T[1] * c, o0 = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Float64Array(a.count * c);
    for (let k = 0; k < a.count; k++) for (let m = 0; m < c; m++) out[k * c + m] = bin[T[0]](o0 + k * st + m * T[1]);
    return out;
  };
  const prims = [];
  const walk = (i, M) => {
    const o = j.nodes[i], L = new THREE.Matrix4();
    if (o.matrix) L.fromArray(o.matrix); else L.compose(new THREE.Vector3(...(o.translation || [0, 0, 0])), new THREE.Quaternion(...(o.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(o.scale || [1, 1, 1])));
    const W = M.clone().multiply(L);
    if (o.mesh != null) for (const p of j.meshes[o.mesh].primitives) { const pos = acc(p.attributes.POSITION); prims.push({ names: [o.name || '', M.nodeName || ''], mat: String(j.materials[p.material].name), pos, nor: acc(p.attributes.NORMAL), idx: p.indices != null ? acc(p.indices) : Float64Array.from({ length: pos.length / 3 }, (_, k) => k), W }); }
    W.nodeName = o.name || ''; for (const c of o.children || []) walk(c, W);
  };
  for (const i of j.scenes[j.scene || 0].nodes) walk(i, new THREE.Matrix4());
  return prims;
}

/** Dreiecke zusammenhängender Teile finden (gleiche Punktlage = verbunden) */
function components(tri) {
  const n = tri.length / 9, par = new Int32Array(n).map((_, i) => i), find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }, seen = new Map();
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const o = t * 9 + k * 3, key = `${Math.round(tri[o] * 5e3)},${Math.round(tri[o + 1] * 5e3)},${Math.round(tri[o + 2] * 5e3)}`, s = seen.get(key); if (s === undefined) seen.set(key, t); else par[find(t)] = find(s); }
  const g = new Map(); for (let t = 0; t < n; t++) { const r = find(t); g.has(r) ? g.get(r).push(t) : g.set(r, [t]); }
  return [...g.values()];
}
const boxOf = (tri, list) => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const t of list) for (let k = 0; k < 9; k++) { const v = tri[t * 9 + k], a = k % 3; if (v < b[a]) b[a] = v; if (v > b[a + 3]) b[a + 3] = v; } return b; };

function convert(id, dir) {
  const C = CARS[id], roleOf = (m) => (m in C.roles ? C.roles[m] : m in COMMON ? COMMON[m] : (console.log('  unbekanntes Material', m), 'trim'));
  const X = new THREE.Matrix4().makeScale(C.scale * (C.wide || 1), C.scale, C.scale); if (C.back) X.multiply(new THREE.Matrix4().makeRotationY(Math.PI));
  const src = {}; // Rolle -> { p, n } als Dreieckssuppe
  for (const pr of readGlb(`${dir}/${C.file}.glb`)) {
    const role = roleOf(pr.mat); if (!role || (C.skip && pr.names.some((n) => C.skip.test(n)))) continue;
    const M = X.clone().multiply(pr.W), N = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), flip = M.determinant() < 0, d = (src[role] ||= { p: [], n: [] });
    for (let t = 0; t < pr.idx.length; t += 3) for (const k of flip ? [0, 2, 1] : [0, 1, 2]) { const i = pr.idx[t + k] * 3; v.set(pr.pos[i], pr.pos[i + 1], pr.pos[i + 2]).applyMatrix4(M); d.p.push(v.x, v.y, v.z); v.set(pr.nor[i], pr.nor[i + 1], pr.nor[i + 2]).applyMatrix3(N).normalize(); d.n.push(v.x || 0, v.y || 0, v.z || 0); }
  }
  // Lage: Boden auf 0, Räder mittig um den Ursprung
  const tp = src.tire.p; let zl = 1e9, zh = -1e9, xl = 1e9, xh = -1e9; for (let i = 0; i < tp.length; i += 3) { zl = Math.min(zl, tp[i + 2]); zh = Math.max(zh, tp[i + 2]); xl = Math.min(xl, tp[i]); xh = Math.max(xh, tp[i]); }
  const zm = (zl + zh) / 2, xm = (xl + xh) / 2, wheels = {};
  for (let i = 0; i < tp.length; i += 9) { const zc = (tp[i + 2] + tp[i + 5] + tp[i + 8]) / 3, k = (tp[i] > xm ? 'R' : 'L') + (zc < zm ? 'F' : 'B'), w = (wheels[k] ||= [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); for (let q = 0; q < 9; q++) { w[q % 3] = Math.min(w[q % 3], tp[i + q]); w[q % 3 + 3] = Math.max(w[q % 3 + 3], tp[i + q]); } }
  const info = {}; for (const [k, w] of Object.entries(wheels)) info[k] = { x: (w[0] + w[3]) / 2, y: (w[1] + w[4]) / 2, z: (w[2] + w[5]) / 2, r: (w[4] - w[1]) / 2, hw: (w[3] - w[0]) / 2 };
  const B = info.RB, F = info.RF, z0 = (B.z + F.z) / 2, y0 = B.y - B.r;
  // Teile, die ganz im Reifen liegen, gehören zum Rad
  const body = {}, wheel = {}, take = (to, role, s, list, dx, dy, dz) => { const d = (to[role] ||= { p: [], n: [] }); for (const t of list) for (let k = 0; k < 9; k++) { d.p.push(s.p[t * 9 + k] - [dx, dy, dz][k % 3]); d.n.push(s.n[t * 9 + k]); } };
  for (const [role, s] of Object.entries(src)) for (const list of components(s.p)) {
    const b = boxOf(s.p, list), cx = (b[0] + b[3]) / 2, cy = (b[1] + b[4]) / 2, cz = (b[2] + b[5]) / 2; let hit = null;
    for (const [k, w] of Object.entries(info)) if (Math.hypot(cy - w.y, cz - w.z) < w.r && b[4] - w.y < w.r * 1.02 && w.y - b[1] < w.r * 1.02 && b[5] - w.z < w.r * 1.02 && w.z - b[2] < w.r * 1.02 && Math.abs(cx - w.x) < w.hw * 1.6 && b[3] - b[0] < w.hw * 3 && !(role === 'paint' && b[4] - b[1] > w.r * 1.7)) hit = k;
    if (!hit) take(body, role === 'tire' ? 'trim' : role, s, list, xm, y0, z0); else if (hit === 'RB') take(wheel, role, s, list, B.x, B.y, B.z);
  }
  // Umriss für die sichtbaren Upgrade-Teile: Breite, Dachhöhe mittig und seitlich, entlang z
  let bz = [1e9, -1e9], h = 0; for (const [r, s] of Object.entries(body)) if (r !== 'seat') for (let i = 0; i < s.p.length; i += 3) { bz = [Math.min(bz[0], s.p[i + 2]), Math.max(bz[1], s.p[i + 2])]; h = Math.max(h, s.p[i + 1]); }
  const K = 48, prof = { w: Array(K).fill(0), mid: Array(K).fill(0), side: Array(K).fill(0), low: Array(K).fill(9) };
  for (const [r, s] of Object.entries(body)) if (r !== 'seat') for (let i = 0; i < s.p.length; i += 9) { // jedes Dreieck fein abtasten
    for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4 - a; b++) { const u = a / 4, v = b / 4, w = 1 - u - v, q = [0, 1, 2].map((k) => s.p[i + k] * w + s.p[i + 3 + k] * u + s.p[i + 6 + k] * v), c = Math.min(K - 1, Math.floor(((q[2] - bz[0]) / (bz[1] - bz[0])) * K)), ax = Math.abs(q[0]); if (q[1] > 0.3) prof.w[c] = Math.max(prof.w[c], ax); if (ax < 0.12) prof.mid[c] = Math.max(prof.mid[c], q[1]); if (ax > 0.42 && ax < 0.58) prof.side[c] = Math.max(prof.side[c], q[1]); prof.low[c] = Math.min(prof.low[c], q[1]); }
  }
  // Vereinfachen
  const total = (o) => Object.values(o).reduce((a, s) => a + s.p.length / 9, 0), rawB = total(body), rawW = total(wheel), wheelBudget = 5200, parts = [], bufs = [];
  const put = (group, role, s, ratio, err) => {
    const map = new Map(), P = [], N = [], I = []; // verschweissen: gleiche Lage und Normale
    for (let i = 0; i < s.p.length; i += 3) { const key = [0, 1, 2].map((k) => Math.round(s.p[i + k] * 1e4)).join() + '|' + [0, 1, 2].map((k) => Math.round(s.n[i + k] * 24)).join(); let v = map.get(key); if (v === undefined) { v = P.length / 3; map.set(key, v); P.push(s.p[i], s.p[i + 1], s.p[i + 2]); N.push(s.n[i], s.n[i + 1], s.n[i + 2]); } I.push(v); }
    const pos = new Float32Array(P), nor = new Float32Array(N), idx = new Uint32Array(I); let out = idx;
    const goal = Math.max(36, Math.floor((idx.length * ratio) / 3) * 3);
    if (goal < idx.length) out = MS.simplifyWithAttributes(idx, pos, 3, nor, 3, [0.35, 0.35, 0.35], null, goal, err, ['ErrorAbsolute'])[0];
    if (!out.length) return 0;
    out = new Uint32Array(out); const [remap, unique] = ME.reorderMesh(out, true, true), q = new Int16Array(unique * 3), m = new Int8Array(unique * 3), S = group === 'wheel' ? 0.6 : 3;
    for (let i = 0; i < remap.length; i++) { const r = remap[i]; if (r === 0xffffffff) continue; for (let k = 0; k < 3; k++) { q[r * 3 + k] = Math.round(THREE.MathUtils.clamp(pos[i * 3 + k] / S, -1, 1) * 32767); m[r * 3 + k] = Math.round(nor[i * 3 + k] * 127); } }
    // Differenzen zum Vorgänger, nach Bytes getrennt: packt sich deutlich kleiner
    const zig = (d) => (d << 1) ^ (d >> 31), pl = Buffer.alloc(unique * 6), nb = Buffer.alloc(unique * 3), ib = Buffer.alloc(out.length * 3);
    for (let k = 0; k < 3; k++) { let a = 0, b = 0; for (let i = 0; i < unique; i++) { const d = zig(((q[i * 3 + k] - a) << 16) >> 16) & 0xffff; a = q[i * 3 + k]; pl[(k * 2) * unique + i] = d & 255; pl[(k * 2 + 1) * unique + i] = d >> 8; nb[k * unique + i] = (m[i * 3 + k] - b) & 255; b = m[i * 3 + k]; } }
    let pre = 0; for (let i = 0; i < out.length; i++) { const d = zig(out[i] - pre); pre = out[i]; ib[i] = d & 255; ib[out.length + i] = (d >> 8) & 255; ib[out.length * 2 + i] = (d >> 16) & 255; }
    parts.push({ group, role, v: unique, i: out.length, s: S }); bufs.push(pl, nb, ib); return out.length / 3;
  };
  let nB = 0, nW = 0; for (const [r, s] of Object.entries(body)) nB += put('body', r, s, C.budget / rawB, r === 'paint' ? 0.004 : 0.008);
  for (const [r, s] of Object.entries(wheel)) nW += put('wheel', r, s, wheelBudget / rawW, 0.004);
  const f = (a) => a.map((v) => +v.toFixed(3));
  const meta = { parts, wheels: { r: +B.r.toFixed(4), rf: +F.r.toFixed(4), hw: +B.hw.toFixed(3), x: +(B.x - xm).toFixed(4), xf: +(F.x - xm).toFixed(4), zf: +(F.z - z0).toFixed(4), zb: +(B.z - z0).toFixed(4) }, z: f(bz), h: +(h - 0).toFixed(3), prof: { w: f(prof.w), mid: f(prof.mid), side: f(prof.side), low: f(prof.low) } };
  const head = Buffer.from(JSON.stringify(meta)), len = Buffer.alloc(4); len.writeUInt32LE(head.length); const file = gzipSync(Buffer.concat([len, head, ...bufs]), { level: 9 }); writeFileSync(`assets/cars/${id}.bin`, file);
  console.log(id, `Karosserie ${Math.round(rawB)} -> ${nB}, Rad ${Math.round(rawW)} -> ${nW}, ${(file.length / 1024).toFixed(0)} KB, Länge ${(bz[1] - bz[0]).toFixed(2)} Breite ${(Math.max(...prof.w) * 2).toFixed(2)} Höhe ${h.toFixed(2)}`, JSON.stringify(meta.wheels), 'Radteile:', Object.keys(wheel).join(' '), '| Karosserie:', Object.keys(body).join(' '));
}
const [dir, ...ids] = process.argv.slice(2); if (!dir) { console.log('Aufruf: node tools/cars.mjs <Ordner mit GLB-Dateien> [id ...]'); process.exit(1); }
for (const id of ids.length ? ids : Object.keys(CARS)) convert(id, dir);
