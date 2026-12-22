// Hindernisse, Münzen und Boostfelder als instanzierte Objekte, dazu umherfliegende Trümmer.
import * as THREE from 'three';
import { mergeGeometries } from 'three';
import { canvasTexture, tint, Builder } from './util.js';

const CAP = { cone: 200, barrel: 160, tires: 160, crate: 200, barrier: 90, coin: 260, boost: 40 };
const VIEW = 1100;

const cyl = (rt, rb, h, y, color, seg = 16) => tint(new THREE.CylinderGeometry(rt, rb, h, seg).translate(0, y, 0), color);

function buildGeometry(type) {
  if (type === 'cone') return mergeGeometries([
    tint(new THREE.BoxGeometry(0.62, 0.06, 0.62).translate(0, 0.03, 0), '#20242a'),
    cyl(0.155, 0.23, 0.26, 0.19, '#f0500f'), cyl(0.10, 0.155, 0.2, 0.42, '#ffffff'), cyl(0.03, 0.10, 0.26, 0.65, '#f0500f')]);
  if (type === 'barrel') return mergeGeometries([
    cyl(0.42, 0.42, 0.3, 0.15, '#c22a1c'), cyl(0.42, 0.42, 0.3, 0.45, '#f4f1ea'), cyl(0.42, 0.42, 0.3, 0.75, '#c22a1c'),
    cyl(0.45, 0.45, 0.05, 0.3, '#8c1d12'), cyl(0.45, 0.45, 0.05, 0.6, '#8c1d12'), cyl(0.38, 0.38, 0.03, 0.91, '#7d7f82')]);
  if (type === 'tires') return mergeGeometries([0, 1, 2].map((i) =>
    tint(new THREE.TorusGeometry(0.42, 0.17, 10, 20).rotateX(Math.PI / 2).translate((i - 1) * 0.04, 0.16 + i * 0.3, 0), i === 1 ? '#e9e6de' : '#1b1d20')));
  if (type === 'crate') {
    const parts = [tint(new THREE.BoxGeometry(1.1, 1.1, 1.1).translate(0, 0.58, 0), '#a9743f')];
    for (const y of [0.09, 1.07]) for (const z of [-0.56, 0.56]) parts.push(tint(new THREE.BoxGeometry(1.2, 0.16, 0.08).translate(0, y, z), '#7a4f27'));
    for (const x of [-0.56, 0.56]) for (const z of [-0.56, 0.56]) parts.push(tint(new THREE.BoxGeometry(0.12, 1.16, 0.12).translate(x, 0.58, z), '#7a4f27'));
    parts.push(tint(new THREE.BoxGeometry(1.25, 0.12, 0.05).rotateZ(0.75).translate(0, 0.58, 0.57), '#8a5a2e'));
    return mergeGeometries(parts);
  }
  if (type === 'barrier') {
    const b = new Builder(), red = new THREE.Color('#d0301e'), white = new THREE.Color('#efece4');
    const prof = [[0.34, 0], [0.34, 0.12], [0.16, 0.42], [0.11, 0.95]];
    for (let i = 0; i < 6; i++) {
      const x0 = -1.6 + (i * 3.2) / 6, x1 = x0 + 3.2 / 6, c = i % 2 ? white : red;
      for (let k = 0; k < 3; k++) for (const s of [1, -1]) {
        const [za, ya] = prof[k], [zb, yb] = prof[k + 1];
        const q = [[x0, ya, za * s], [x1, ya, za * s], [x1, yb, zb * s], [x0, yb, zb * s]];
        if (s < 0) q.reverse();
        b.quad(...q, c);
      }
      b.quad([x0, 0.95, 0.11], [x1, 0.95, 0.11], [x1, 0.95, -0.11], [x0, 0.95, -0.11], c);
    }
    for (const x of [-1.6, 1.6]) for (let k = 0; k < 3; k++) {
      const [za, ya] = prof[k], [zb, yb] = prof[k + 1];
      const q = [[x, ya, za], [x, ya, -za], [x, yb, -zb], [x, yb, zb]];
      if (x < 0) q.reverse();
      b.quad(...q, white);
    }
    return b.geometry();
  }
  if (type === 'coin') return mergeGeometries([
    tint(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 28).rotateX(Math.PI / 2), '#ffb800'),
    tint(new THREE.TorusGeometry(0.52, 0.07, 8, 28), '#ffe07a'),
    ...[-1, 1].map((s) => tint(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 4).rotateX(Math.PI / 2).translate(0, 0, s * 0.07), '#fff0b0'))]);
  return new THREE.PlaneGeometry(2.7, 8).rotateX(-Math.PI / 2);
}

export class Items {
  constructor(scene, theme) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.time = { value: 0 };
    this.mesh = {}; this.debris = [];
    for (const type of Object.keys(CAP)) {
      const mat = type === 'boost' ? this.boostMaterial(theme)
        : type === 'coin' ? new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.25, emissive: '#ff9d00', emissiveIntensity: 0.55 })
          : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: type === 'tires' ? 0.95 : 0.6 });
      const m = new THREE.InstancedMesh(buildGeometry(type), mat, CAP[type]);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false; m.count = 0;
      m.castShadow = type !== 'boost' && type !== 'coin'; m.receiveShadow = m.castShadow;
      this.mesh[type] = m; this.group.add(m);
    }
    this.o = new THREE.Object3D(); this.o.rotation.order = 'YXZ';
  }

  boostMaterial(theme) {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
      uniforms: { time: this.time, tint: { value: new THREE.Color(theme.night ? '#25ffd0' : '#ff5a1f') } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vUv; uniform float time; uniform vec3 tint; void main(){
        float x = abs(vUv.x-.5)*2.; float v = fract(vUv.y*3. + x*.55 - time*2.6);
        float a = smoothstep(.0,.06,v)*smoothstep(.5,.44,v)*step(x,.86);
        float edge = step(.92,x);
        vec3 c = mix(vec3(.02), tint*2.6, max(a,edge));
        gl_FragColor = vec4(c, max(.62, max(a,edge)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
  }

  knock(item, speed, y, g) {
    const push = 0.55 + Math.random() * 0.45, side = Math.sign(item.x - 0) || 1;
    this.debris.push({
      type: item.type, s: item.s, x: item.x, y: y + 0.4, vs: speed * push * (item.type === 'barrier' ? 0.45 : 1),
      vx: (Math.random() - 0.5) * 8 + side * 2, vy: 3 + Math.random() * 4 + Math.min(10, speed * 0.08), g,
      rx: 0, rz: 0, wx: -(3 + Math.random() * 9), wz: (Math.random() - 0.5) * 10, age: 0,
    });
    if (this.debris.length > 40) this.debris.shift();
  }

  update(dt, run, carS, os, oy) {
    this.time.value = (this.time.value + dt) % 1000;
    const { track, used } = run, items = track.items, o = this.o, n = {};
    for (const t in this.mesh) n[t] = 0;
    const put = (type) => { const m = this.mesh[type]; if (n[type] < CAP[type]) { o.updateMatrix(); m.setMatrixAt(n[type]++, o.matrix); } };
    // Startindex zurücklaufen lassen, damit Objekte erst hinter der Kamera verschwinden
    let i = Math.min(run.first, items.length - 1);
    while (i > 0 && items[i - 1].s > carS - 60) i--;
    for (; i < items.length && items[i].s < carS + VIEW; i++) {
      const it = items[i];
      if (used.has(it.id) && it.type !== 'boost') continue;
      const q = track.sample(it.s);
      o.position.set(it.x, q.h - oy, -(it.s - os)); o.scale.setScalar(1);
      if (it.type === 'coin') { o.position.y += it.y + 1 + Math.sin(this.time.value * 2.4 + it.s) * 0.1; o.rotation.set(0, this.time.value * 3 + it.s * 0.2, 0); }
      else if (it.type === 'boost') { o.position.y += 0.05; o.rotation.set(Math.atan(q.m), 0, 0); }
      else o.rotation.set(Math.atan(q.m), it.type === 'barrier' ? 0 : (it.id * 2.399) % 6.28 * (it.type === 'crate' ? 0.08 : 1), 0);
      put(it.type);
    }
    for (let k = this.debris.length - 1; k >= 0; k--) {
      const d = this.debris[k];
      d.age += dt; d.vy -= d.g * dt; d.s += d.vs * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.rx += d.wx * dt; d.rz += d.wz * dt;
      const floor = Math.abs(d.x) < 7.2 ? track.height(d.s) + 0.25 : -Infinity;
      if (d.y < floor) { d.y = floor; d.vy = Math.abs(d.vy) * 0.4; d.vs *= 0.7; d.vx *= 0.8; d.wx *= 0.7; d.wz *= 0.7; }
      if (d.age > 6 || d.s < carS - 80) { this.debris.splice(k, 1); continue; }
      o.position.set(d.x, d.y - oy, -(d.s - os)); o.rotation.set(d.rx, 0, d.rz); o.scale.setScalar(1);
      put(d.type);
    }
    for (const t in this.mesh) { this.mesh[t].count = n[t]; this.mesh[t].visible = n[t] > 0; this.mesh[t].instanceMatrix.needsUpdate = true; }
  }

  reset() { this.debris.length = 0; }
}
