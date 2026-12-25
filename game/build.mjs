// node build.mjs -> pickleball.html (open it anywhere) and game.html (goes inside the iPhone app)
import { build } from 'esbuild'; import { readFileSync, writeFileSync } from 'node:fs';
const js = (await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, legalComments: 'none' })).outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const page = readFileSync('src/page.html', 'utf8').replace('/*JS*/', () => js).replace('</body>', () => `<!-- includes three.js:\n${readFileSync('node_modules/three/LICENSE', 'utf8')}--></body>`);
writeFileSync('pickleball.html', page); writeFileSync('game.html', page.replace('<html lang="zh-Hant">', '<html lang="zh-Hant" data-phone="8081">')); console.log((page.length / 1024).toFixed(0) + ' KB');
