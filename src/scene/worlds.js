// Aussehen der Welten: Farben, Licht, Geländeform und Bewuchs.
import * as THREE from 'three';
import { fbm, noise, ridge, smooth, clamp, lerp, hash } from './util.js';
import { baseHeight } from '../game/track.js';

const C = (h) => new THREE.Color(h);
const mixTo = (out, a, b, t) => out.copy(a).lerp(b, clamp(t, 0, 1));

export const THEMES = {
  alps: {
    zenith: '#1d63b8', horizon: '#b9d6ea', ground: '#8fb0c4', sun: '#fff1d6', sunDir: [0.55, 0.62, -0.42], sunPower: 3.6,
    hemi: ['#cfe4fb', '#6d6a55', 0.95], env: 0.75, fog: 0.00030, exposure: 0.92, clouds: 0.95, cloudTint: '#ffffff',
    deck: '#5b6067', line: '#f5f5f0', rail: '#d9dee2', accent: '#d8301c', pillar: '#aab2b8', backdrop: ['#5f7f9d', '#eef5fa'],
    props: ['pine', 'rock'], dust: '#cfd4d6', night: 0,
  },
  canyon: {
    zenith: '#3f5fa8', horizon: '#ffbe85', ground: '#c98a5e', sun: '#ffc27a', sunDir: [-0.72, 0.30, -0.60], sunPower: 4.2,
    hemi: ['#ffd9b8', '#8a4a2c', 0.95], env: 0.65, fog: 0.00030, exposure: 0.92, clouds: 0.5, cloudTint: '#ffd2b0',
    deck: '#6a5a52', line: '#fff0d8', rail: '#e8d8c4', accent: '#0f7f8c', pillar: '#c0977a', backdrop: ['#a4583c', '#dd9a6c'],
    props: ['cactus', 'rock'], dust: '#d9a06c', night: 0,
  },
  polar: {
    zenith: '#050b1f', horizon: '#235a74', ground: '#16344a', sun: '#a9c8ff', sunDir: [0.4, 0.55, -0.5], sunPower: 1.7,
    hemi: ['#5fa7c8', '#1b3350', 1.1], env: 0.8, fog: 0.00036, exposure: 1.1, clouds: 0.25, cloudTint: '#7fb6cc',
    deck: '#46566a', line: '#9ff5e0', rail: '#8fd8ea', accent: '#19c9a6', pillar: '#56708a', backdrop: ['#173048', '#6f9db8'],
    props: ['pine', 'ice'], dust: '#e8f6ff', night: 1, aurora: 1,
  },
  moon: {
    zenith: '#000003', horizon: '#04050a', ground: '#05060a', sun: '#ffffff', sunDir: [-0.55, 0.48, -0.5], sunPower: 4.4,
    hemi: ['#7886a6', '#3a3a40', 0.9], env: 1.0, fog: 0.00010, exposure: 0.95, clouds: 0, cloudTint: '#ffffff',
    deck: '#75787f', line: '#ffffff', rail: '#e6e6e6', accent: '#f0b400', pillar: '#9a9da5', backdrop: ['#4b4c52', '#8d8e95'],
    props: ['rock'], dust: '#a9a9a9', night: 1, earth: 1,
  },
};

/** Tiefe Schluchten quer zur Strecke, passend zu den Schluchtsprüngen */
function canyonCut(track, s) {
  for (const f of track.features) {
    if (f.type !== 'canyon' || f.s0 > s + 100) continue;
    const a = f.s0 + f.L, b = f.s0 + f.len - f.up * 0.6;
    if (s > a - 60 && s < b + 80) return smooth(a - 25, a + 18, s) * (1 - smooth(b - 10, b + 45, s));
  }
  return 0;
}

const pal = {
  grass: C('#47692f'), grass2: C('#76893f'), forest: C('#2f4f2a'), meadow: C('#9a9a52'), rock: C('#85827c'), rock2: C('#625f5b'), snow: C('#f4f8fc'),
  sand: C('#c98d63'), red: C('#a85a3c'), red2: C('#80402d'), cream: C('#e2b78e'),
  ice: C('#cfe6f4'), blue: C('#6f9fc0'), dark: C('#2f4a66'),
  dust: C('#8d8d90'), dust2: C('#5f5f64'), bright: C('#b4b4b6'),
};

/** Geländehöhe in absoluten Metern. x = seitlicher Abstand zur Bahn. */
export function terrainHeight(world, track, s, x, cut = canyonCut(track, s)) {
  const base = baseHeight(s), ax = Math.abs(x), side = x < 0 ? 100 : 0;
  const near = smooth(14, 60, ax);
  // wechselnder Abstand unter der Bahn: mal knapp über Grund, mal hoch auf Stelzen
  const drop = 7 + 30 * smooth(0.35, 0.75, noise(s / 420, 3.3)) * smooth(0, 300, s) + 3 * noise(s / 40, 8.1);
  let h;
  if (world === 'canyon') {
    const n = fbm(s / 520 + side, x / 420, 4);
    const mesa = smooth(0.47, 0.51, n) * 95 + smooth(0.56, 0.59, n) * 85 + smooth(0.66, 0.68, n) * 70;
    h = mesa * smooth(45, 170, ax) + 10 * noise(s / 60, x / 60) * near + smooth(900, 2200, ax) * 160;
  } else if (world === 'moon') {
    h = 24 * fbm(s / 260 + side, x / 260, 4) * near + smooth(250, 1500, ax) * 260 * ridge(s / 1400 + side, x / 900, 4);
    const cx = Math.floor(s / 180), cz = Math.floor(x / 180);
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
      const r = 18 + 62 * hash(cx + i, cz + j + 50);
      const px = (cx + i + hash(cx + i, cz + j)) * 180, pz = (cz + j + hash(cz + j, cx + i)) * 180;
      const d = Math.hypot(s - px, x - pz) / r;
      if (d < 1.5) h += r * 0.16 * (d < 1 ? d * d * 1.6 - 1.1 : 0.5 * (1.5 - d) * 2) * near;
    }
  } else {
    const tall = world === 'polar' ? 420 : 520;
    const m = ridge(s / 1150 + side, x / 800, 5);
    h = smooth(50, 760, ax) * tall * (0.18 + m) + 26 * fbm(s / 130 + side, x / 130, 3) * near + smooth(20, 200, ax) * 14 * noise(s / 300, x / 200);
  }
  const depth = world === 'canyon' ? 130 : 85;
  return base - drop + h - cut * depth * (1 - 0.6 * smooth(300, 1200, ax));
}
export { canyonCut };

const tmp = C(0);
/** Farbe einer Geländefläche nach Höhe über Tal, Steilheit und Zufall */
export function terrainColor(world, out, rel, steep, rnd, cut, patch = 0.5) {
  const j = rnd - 0.5;
  if (world === 'canyon') {
    const band = Math.sin(rel * 0.16 + 1.5) * 0.5 + 0.5;
    mixTo(out, pal.red, pal.cream, band * 0.45 + j * 0.25);
    mixTo(out, out, pal.sand, smooth(0.75, 0.95, 1 - steep));
    if (steep > 0.6) mixTo(out, out, pal.red2, 0.35 * band + j * 0.3);
  } else if (world === 'moon') {
    mixTo(out, pal.dust, pal.bright, 0.3 + j * 0.5 + rel / 500);
    mixTo(out, out, pal.dust2, smooth(0.15, 0.5, steep) * 0.8);
  } else if (world === 'polar') {
    mixTo(out, pal.ice, pal.snow, 0.5 + j);
    mixTo(out, out, pal.blue, smooth(0.2, 0.5, steep) * 0.7);
    mixTo(out, out, pal.dark, smooth(0.5, 0.75, steep) * 0.75);
  } else {
    mixTo(out, pal.grass, pal.grass2, 0.45 + j * 0.8);
    mixTo(out, out, pal.forest, smooth(0.42, 0.7, patch) * 0.75); mixTo(out, out, pal.meadow, smooth(0.34, 0.16, patch) * 0.5);
    mixTo(out, out, mixTo(tmp, pal.rock2, pal.rock, 0.5 + j * 1.4), Math.max(smooth(0.38, 0.6, steep), smooth(70, 170, rel)));
    mixTo(out, out, pal.snow, smooth(150, 240, rel + j * 60) * (1 - smooth(0.62, 0.85, steep) * 0.8));
  }
  if (cut > 0.05 && world !== 'canyon') mixTo(out, out, world === 'alps' ? pal.rock2 : pal.dark, cut * 0.6);
  return out;
}

/** Himmel als Kugel um die Kamera */
export function createSky(theme) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      zenith: { value: C(theme.zenith) }, horizon: { value: C(theme.horizon) }, ground: { value: C(theme.ground) },
      sun: { value: C(theme.sun) }, dir: { value: new THREE.Vector3(...theme.sunDir).normalize() },
      time: { value: 0 }, night: { value: theme.night || 0 }, aurora: { value: theme.aurora || 0 }, earth: { value: theme.earth || 0 }, cirrus: { value: theme.clouds },
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.); gl_Position = p.xyww; }',
    fragmentShader: `
      varying vec3 vDir; uniform vec3 zenith,horizon,ground,sun,dir; uniform float time,night,aurora,earth,cirrus;
      float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      float f2(vec2 p){ float a=.5,r=0.; for(int i=0;i<5;i++){ r+=a*n2(p); p=p*2.03+7.1; a*=.5; } return r; }
      void main(){
        vec3 d = normalize(vDir); float y = d.y;
        vec3 c = mix(horizon, zenith, pow(smoothstep(0.,.75,max(y,0.)),.55));
        c = mix(c, ground, smoothstep(0.,-.35,y));
        float m = max(dot(d,dir),0.);
        c += sun * (pow(m,6.)*.12 + pow(m,60.)*.25) * (1.-night*.75);
        c += sun * smoothstep(.99955,.99985,m) * (12. - night*7.);
        if (night > .5) {
          vec3 g = floor(d*190.); float s = fract(sin(dot(g,vec3(12.9,78.2,37.7)))*43758.5);
          vec3 q = fract(d*190.)-.5;
          c += step(.9965,s) * smoothstep(.45,.05,length(q)) * smoothstep(-.02,.25,y) * (.6+2.*fract(s*571.));
        }
        if (aurora > .5 && y > 0.) {
          vec2 p = d.xz/(y+.22); float w = f2(p*.8+vec2(time*.02,0.));
          float b = pow(max(0.,1.-abs(p.y*.45+p.x*.12+w*2.2-1.5)),3.) + .7*pow(max(0.,1.-abs(p.y*.35-p.x*.25+w*2.6+.1)),4.);
          float rays = .65+.35*n2(vec2(p.x*9.+w*6.,time*.35));
          c += b*rays*smoothstep(0.,.18,y)*mix(vec3(.05,.95,.55),vec3(.45,.2,.95),smoothstep(.25,.8,y+w*.25))*1.6;
        }
        if (cirrus > .3 && y > .02) {
          vec2 p = d.xz/(y+.12); float k = f2(p*vec2(.7,1.6)+time*.004);
          c = mix(c, vec3(1.)*mix(horizon,vec3(1.),.7), smoothstep(.52,.85,k)*.55*smoothstep(.02,.3,y)*min(1.,cirrus));
        }
        if (earth > .5) {
          vec3 e = normalize(vec3(-.34,.23,-.91)); float r = acos(clamp(dot(d,e),-1.,1.))/.105;
          if (r < 1.) {
            vec3 u = normalize(cross(e,vec3(0,1,0))), v = cross(u,e); vec2 p = vec2(dot(d,u),dot(d,v))/.105;
            vec3 n = normalize(u*p.x+v*p.y-e*sqrt(max(0.,1.-r*r)));
            float land = smoothstep(.5,.56,f2(p*2.3+4.)), cl = smoothstep(.5,.75,f2(p*3.5+vec2(time*.01,9.)));
            vec3 col = mix(vec3(.03,.16,.45),vec3(.16,.32,.10),land); col = mix(col,vec3(.95),cl);
            c = mix(c, col*(max(dot(n,normalize(vec3(-.75,.35,.55))),0.)*1.7+.02)+vec3(.1,.3,.8)*pow(r,5.)*.35, smoothstep(1.,.97,r));
          } else c += vec3(.12,.3,.8)*exp(-(r-1.)*9.)*.5;
        }
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 20), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}

/** Ferne Bergkette rund um den Horizont */
export function createBackdrop(theme, world) {
  const seg = 160, pos = [], col = [], idx = [];
  const low = C(theme.backdrop[0]), top = C(theme.backdrop[1]), haze = C(theme.horizon), t = C(0);
  for (let layer = 0; layer < 2; layer++) {
    const R = layer ? 6200 : 7600, o = pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, u = Math.cos(a) * 3 + 9 * layer + 20, v = Math.sin(a) * 3 + 20;
      let h = world === 'canyon' ? 260 + 420 * smooth(0.42, 0.5, fbm(u * 2, v * 2, 3)) : 260 + (layer ? 900 : 1500) * ridge(u, v, 5);
      if (world === 'moon') h *= 0.45;
      const x = Math.sin(a) * R, z = -Math.cos(a) * R;
      pos.push(x, -900, z, x, h * 0.45, z, x, h, z);
      const f = world === 'moon' ? 0.15 : layer ? 0.45 : 0.68;
      t.copy(low).lerp(haze, world === 'moon' ? 0.15 : 0.92); col.push(t.r, t.g, t.b);
      t.copy(low).lerp(haze, f); col.push(t.r, t.g, t.b);
      t.copy(top).lerp(haze, f - 0.15); col.push(t.r, t.g, t.b);
      if (i < seg) for (let k = 0; k < 2; k++) { const q = o + i * 3 + k; idx.push(q, q + 3, q + 1, q + 1, q + 3, q + 4); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, depthWrite: false }));
  mesh.frustumCulled = false; mesh.renderOrder = -9;
  return mesh;
}
