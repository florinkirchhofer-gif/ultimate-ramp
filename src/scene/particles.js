// Partikel in absoluten Streckenkoordinaten (s, x, y), damit sie auch nach Kilometern präzise bleiben.
import * as THREE from 'three';

export class Particles {
  constructor(max, additive) {
    this.max = max; this.list = []; this.next = 0;
    const g = (this.geo = new THREE.BufferGeometry());
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tone', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { scale: { value: 500 } },
      vertexShader: 'attribute vec4 tone; attribute float size; varying vec4 vC; uniform float scale; void main(){ vC = tone; vec4 p = modelViewMatrix*vec4(position,1.); gl_PointSize = min(400., size*scale/max(.1,-p.z)); gl_Position = projectionMatrix*p; }',
      fragmentShader: `varying vec4 vC; void main(){ float r = length(gl_PointCoord-.5)*2.; float a = vC.a*smoothstep(1.,${additive ? '0.' : '.25'},r); if(a<.004) discard; gl_FragColor = vec4(vC.rgb,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 5;
  }

  /** o: s,x,y Position; vs,vx,vy Tempo; life, size, grow, color(THREE.Color), alpha, g (Schwerkraft), drag */
  add(o) {
    const p = { vs: 0, vx: 0, vy: 0, grow: 0, alpha: 1, g: 0, drag: 0, age: 0, ...o };
    if (this.list.length < this.max) this.list.push(p);
    else { this.list[this.next] = p; this.next = (this.next + 1) % this.max; }
  }

  update(dt, os, oy, pixelHeight, fov) {
    this.mat.uniforms.scale.value = pixelHeight / (2 * Math.tan((fov * Math.PI) / 360));
    let n = 0;
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i];
      p.age += dt;
      if (p.age >= p.life) { const last = this.list.pop(); if (i < this.list.length) this.list[i] = last; i--; continue; }
      const k = Math.exp(-p.drag * dt);
      p.vs *= k; p.vx *= k; p.vy = p.vy * k - p.g * dt;
      p.s += p.vs * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy *= -0.35; p.vs *= 0.7; }
      const t = p.age / p.life;
      this.pos.set([p.x, p.y - oy, -(p.s - os)], n * 3);
      this.col.set([p.color.r, p.color.g, p.color.b, p.alpha * (1 - t) * Math.min(1, p.age * 30 + 0.3)], n * 4);
      this.size[n] = p.size + p.grow * p.age;
      n++;
    }
    this.next = 0;
    this.geo.setDrawRange(0, n);
    for (const a of Object.values(this.geo.attributes)) a.needsUpdate = true;
  }
  clear() { this.list.length = 0; }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
