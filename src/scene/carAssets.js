// Lädt die fertigen Automodelle (assets/cars/*.bin, erzeugt von tools/cars.mjs) und hält sie im Speicher.
// Schlägt das fehl, bleibt der Eintrag leer und CarModel baut die einfache Karosserie aus Querschnitten.
import * as THREE from 'three';

const ready = new Map(), pending = new Map();
export const carAsset = (id) => ready.get(id) || null;
export const carSettled = (id) => ready.has(id);

export function loadCar(id) {
  if (!pending.has(id)) pending.set(id, fetchCar(id).then((a) => ready.set(id, a), (e) => { console.info('Automodell nicht geladen:', id, e?.message); ready.set(id, null); }).then(() => ready.get(id)));
  return pending.get(id);
}

async function fetchCar(id) {
  if (typeof DecompressionStream === 'undefined') throw new Error('DecompressionStream fehlt');
  const inline = globalThis.CAR_DATA?.[id]; // Einzeldatei-Version: Daten stecken in der Seite
  let raw;
  if (inline) raw = Uint8Array.from(atob(inline), (c) => c.charCodeAt(0));
  else {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 20000);
    try { const r = await fetch(`assets/cars/${id}.bin`, { signal: stop.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); raw = new Uint8Array(await r.arrayBuffer()); } finally { clearTimeout(t); }
  }
  if (raw[0] === 0x1f && raw[1] === 0x8b) raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return decode(raw);
}

function decode(b) {
  const n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n)));
  let o = 4 + n; const unzig = (d) => (d >>> 1) ^ -(d & 1), body = [], wheel = [];
  for (const p of meta.parts) {
    const pos = new Float32Array(p.v * 3), nor = new Int8Array(p.v * 3), idx = p.v > 65535 ? new Uint32Array(p.i) : new Uint16Array(p.i), k1 = p.s / 32767;
    for (let k = 0; k < 3; k++) {
      const lo = o + k * 2 * p.v, hi = lo + p.v, nn = o + p.v * 6 + k * p.v; let a = 0, c = 0;
      for (let i = 0; i < p.v; i++) { a = ((a + unzig(b[lo + i] | (b[hi + i] << 8))) << 16) >> 16; pos[i * 3 + k] = a * k1; c = ((c + b[nn + i]) << 24) >> 24; nor[i * 3 + k] = c; }
    }
    o += p.v * 9; let q = 0;
    for (let i = 0; i < p.i; i++) { q += unzig(b[o + i] | (b[o + p.i + i] << 8) | (b[o + p.i * 2 + i] << 16)); idx[i] = q; }
    o += p.i * 3;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.userData.shared = true; (p.group === 'wheel' ? wheel : body).push([p.role, g]);
  }
  const [z0, z1] = meta.z, K = meta.prof.w.length;
  const at = (a) => (z) => { const t = Math.min(K - 1.001, Math.max(0, ((z - z0) / (z1 - z0)) * K - 0.5)), i = Math.floor(t); return a[i] + (a[Math.min(K - 1, i + 1)] - a[i]) * (t - i); };
  // Hinterste Stelle der Karosserie auf Höhe (x, y): dort sitzen Düsen und Auspuff
  const memo = new Map(), back = (x, y) => {
    const key = x.toFixed(2) + y.toFixed(2); if (memo.has(key)) return memo.get(key);
    let best = -9;
    for (const [, g] of body) {
      const p = g.attributes.position.array, ix = g.index.array;
      for (let i = 0; i < ix.length; i += 3) {
        const a = ix[i] * 3, b2 = ix[i + 1] * 3, c = ix[i + 2] * 3; if (p[a + 2] < 0) continue;
        const d = (p[b2 + 1] - p[c + 1]) * (p[a] - p[c]) + (p[c] - p[b2]) * (p[a + 1] - p[c + 1]); if (Math.abs(d) < 1e-12) continue;
        const u = ((p[b2 + 1] - p[c + 1]) * (x - p[c]) + (p[c] - p[b2]) * (y - p[c + 1])) / d, v = ((p[c + 1] - p[a + 1]) * (x - p[c]) + (p[a] - p[c]) * (y - p[c + 1])) / d;
        if (u >= 0 && v >= 0 && u + v <= 1) best = Math.max(best, u * p[a + 2] + v * p[b2 + 2] + (1 - u - v) * p[c + 2]);
      }
    }
    if (best < 0.8) best = z1 - 0.1; memo.set(key, best); return best;
  };
  return { back, body, wheel, wheels: meta.wheels, z0, z1, h: meta.h, W: at(meta.prof.w), mid: at(meta.prof.mid), side: at(meta.prof.side), low: at(meta.prof.low) };
}
