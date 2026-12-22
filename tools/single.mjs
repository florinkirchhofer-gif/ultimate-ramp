// Packt das ganze Spiel in eine einzige HTML-Datei, die sich per Doppelklick öffnen lässt: dist/UltimateRamp.html
import { build } from 'esbuild';
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
const js = (await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false, alias: { three: './vendor/three.js' }, target: ['chrome100', 'firefox110', 'safari16'], legalComments: 'inline' })).outputFiles[0].text;
const font = (await readFile('fonts/saira.woff2')).toString('base64');
const css = (await readFile('style.css', 'utf8')).replace('fonts/saira.woff2', `data:font/woff2;base64,${font}`);
const cars = {}; for (const f of await readdir('assets/cars')) if (f.endsWith('.bin')) cars[f.slice(0, -4)] = (await readFile(`assets/cars/${f}`)).toString('base64');
let html = await readFile('index.html', 'utf8');
const swap = (from, to) => { if (!html.includes(from)) throw new Error('Nicht gefunden: ' + from); html = html.replace(from, () => to); };
swap('<link rel="stylesheet" href="style.css">', `<style>${css}</style>`);
swap('<link rel="preload" href="fonts/saira.woff2" as="font" type="font/woff2" crossorigin>\n', '');
swap('<script type="importmap">{ "imports": { "three": "./vendor/three.js" } }</script>\n', '');
swap('<script type="module" src="src/main.js"></script>', `<script>window.CAR_DATA=${JSON.stringify(cars)};</script>\n<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`);
await mkdir('dist', { recursive: true }); await writeFile('dist/UltimateRamp.html', html);
console.log(`dist/UltimateRamp.html, ${(html.length / 1024).toFixed(0)} KB`);
