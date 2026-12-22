// Erzeugt vendor/three.js: Three.js samt den benutzten Zusatzmodulen als eine einzige, minimierte Datei.
// Nur nötig, wenn Three.js aktualisiert werden soll. Das Spiel selbst braucht keinen Build.
import { build } from 'esbuild';
await build({
  stdin: {
    contents: `
      export * from 'three';
      export { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
      export { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
      export { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
      export { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
      export { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
      export { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, minify: true, format: 'esm', target: ['chrome100', 'firefox110', 'safari16'],
  outfile: 'vendor/three.js', legalComments: 'eof',
});
