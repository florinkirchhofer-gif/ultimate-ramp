// Renderer mit Nachbearbeitung (Leuchten, Tempo-Unschärfe, Farbabstimmung) und automatischer Qualitätsanpassung.
import * as THREE from 'three';
import { EffectComposer, RenderPass, ShaderPass, UnrealBloomPass } from 'three';

const FINAL = {
  uniforms: {
    tDiffuse: { value: null }, blur: { value: 0 }, center: { value: new THREE.Vector2(0.5, 0.5) },
    streak: { value: 0 }, time: { value: 0 }, flash: { value: 0 }, exposure: { value: 1 }, aspect: { value: 1.7 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float blur, streak, time, flash, exposure, aspect; uniform vec2 center; varying vec2 vUv;
    float h(float n){ return fract(sin(n)*43758.5453); }
    vec3 aces(vec3 c){
      c *= exposure / 0.6;
      c = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777) * c;
      vec3 a = c*(c+.0245786)-.000090537, b = c*(.983729*c+.4329510)+.238081;
      c = a/b;
      c = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * c;
      return clamp(c,0.,1.);
    }
    void main(){
      vec2 d = vUv - center; vec2 q = vec2(d.x*aspect, d.y); float r = length(q);
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float k = blur * smoothstep(.18, .75, r);
      if (k > .0005) {
        float j = h(dot(gl_FragCoord.xy, vec2(.0671,.00583))) - .5;
        vec3 s = c; for (int i=1;i<9;i++) s += texture2D(tDiffuse, vUv - d*k*(float(i)+j)/8.).rgb;
        c = s/9.;
      }
      if (streak > .01) {
        float a = atan(q.y,q.x)*38.; float id = floor(a), f = abs(fract(a)-.5);
        float n = h(id*1.7), run = fract(time*(1.4+n*1.6)+n*9.);
        float l = smoothstep(.5,.0,f*(3.+n*6.)) * step(.62,h(id*3.1+floor(time*(1.4+n*1.6)+n*9.)));
        l *= smoothstep(.12,.0,abs(r-.35-run*.9)-.08) * smoothstep(.35,.8,r);
        c += l*streak*.55;
      }
      c *= 1. - .30*smoothstep(.45,1.15,r);
      c = aces(c + flash);
      c = mix(vec3(dot(c,vec3(.2126,.7152,.0722))), c, 1.12);
      c = mix(c*12.92, 1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055, step(.0031308,c));
      gl_FragColor = vec4(c + (h(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))-.5)/255., 1.);
    }`,
};

// Stufen der automatischen Anpassung, von oben nach unten
const TIERS = [
  { ratio: 2, post: true, samples: 4, shadow: 2048, detail: 1 },
  { ratio: 1.5, post: true, samples: 4, shadow: 2048, detail: 1 },
  { ratio: 1.3, post: true, samples: 2, shadow: 2048, detail: 1 },
  { ratio: 1, post: true, samples: 0, shadow: 1024, detail: 0.6 },
  { ratio: 0.85, post: false, samples: 0, shadow: 1024, detail: 0.4 },
  { ratio: 0.65, post: false, samples: 0, shadow: 512, detail: 0.3 },
];
const START = { high: 0, medium: 2, low: 4 };

export class Stage {
  constructor(canvas, quality) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const r = this.renderer;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.info.autoReset = false;
    this.mobile = matchMedia('(pointer: coarse)').matches;
    this.time = 0;
    this.fx = { blur: 0, streak: 0, flash: 0, exposure: 1, bloom: 0.35, center: new THREE.Vector2(0.5, 0.5) };
    this.frames = 0; this.spent = 0;
    this.onResize = () => {};
    this.setQuality(quality);
    addEventListener('resize', () => this.resize());
  }

  setQuality(q) {
    this.auto = q === 'auto';
    this.apply(this.auto ? (this.mobile ? 2 : 1) : START[q]);
  }

  apply(tier) {
    this.tier = tier;
    const t = (this.settings = TIERS[tier]);
    this.composer?.dispose(); this.bloom?.dispose(); this.composer = null;
    if (t.post) {
      const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: t.samples });
      this.composer = new EffectComposer(this.renderer, target);
      this.renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
      this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.35, 0.5, 1.0);
      this.final = new ShaderPass(FINAL);
      this.composer.addPass(this.renderPass); this.composer.addPass(this.bloom); this.composer.addPass(this.final);
    }
    this.resize();
  }

  setFine(on) { if (this.fine !== on) { this.fine = on; this.resize(); } }

  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    const q = this.settings.ratio; let ratio = q < 1 ? q : Math.min(devicePixelRatio || 1, q);
    if (this.fine && this.settings.post && !this.mobile) ratio = Math.max(ratio, Math.min(q, 1.5)); // Garage: feiner zeichnen
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    if (this.composer) { this.composer.setPixelRatio(ratio); this.composer.setSize(w, h); }
    this.aspect = w / h;
    this.onResize();
  }

  render(scene, camera, dt) {
    this.time += dt;
    const r = this.renderer, f = this.fx;
    r.info.reset();
    if (this.composer) {
      this.renderPass.scene = scene; this.renderPass.camera = camera;
      const u = this.final.uniforms;
      u.blur.value = f.blur; u.streak.value = f.streak; u.flash.value = f.flash; u.exposure.value = f.exposure;
      u.time.value = this.time % 100; u.center.value.copy(f.center); u.aspect.value = this.aspect;
      this.bloom.strength = f.bloom;
      this.composer.render(dt);
    } else {
      r.toneMappingExposure = f.exposure;
      r.render(scene, camera);
    }
  }

  /** Misst echte Bildzeiten und schaltet bei Bedarf eine Stufe herunter. */
  measure(ms) {
    if (!this.auto || document.hidden || ms > 400) return;
    this.frames++; this.spent += ms;
    if (this.spent < 1500) return;
    const avg = this.spent / this.frames;
    this.frames = 0; this.spent = 0;
    if (avg > 21 && this.tier < TIERS.length - 1) this.apply(this.tier + 1);
  }
}
