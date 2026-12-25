import { ball, step, launch, foresee, C, R } from './src/physics.js'; import { Game, LEVELS } from './src/game.js';
const ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FAIL', n, x); if (!c) process.exitCode = 1; };
{ const b = ball(); b.y = 1.98 + R; let h = 0, up = false; for (let i = 0; i < 600; i++) { if (step(b) === 'floor') { if (up) break; up = true; } if (up) h = Math.max(h, b.y - R); } ok('drop from 78 in returns to about 32 in', h > 0.7 && h < 0.9, (h / 0.0254).toFixed(1) + ' in'); }
for (const [n, spin] of [['flat', 0], ['top', 110], ['slice', -80]]) { const p = { x: 1, y: 0.8, z: 6.8 }, v = launch(p, -1.5, -5.5, 1.15, spin), q = foresee({ ...p, ...v }).find(a => a.n === 1); ok('launch lands on its target, ' + n, Math.hypot(q.x + 1.5, q.z + 5.5) < 0.15, `${q.x.toFixed(2)} ${q.z.toFixed(2)} T ${v.T.toFixed(2)}`); }
let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
for (const L of LEVELS) {
  const why = {}, hits = []; let games = 0, volleys = 0, badVolley = 0, soonVolley = 0, dbl = 0; let g; const n = [0, 0];
  g = new Game((t, d) => { if (t === 'hit' && !d.serve) { if (g.lastBounce === 0) { volleys++; const p = g.p[d.who]; if (Math.abs(p.z) < C.nvz) badVolley++; if (g.hits < 4) soonVolley++; } } if (t === 'point') { why[d.why] = (why[d.why] || 0) + 1; hits.push(g.hits); n[d.winner]++; } if (t === 'done') { games++; g.reset('match'); } }, rnd);
  g.level = L; g.reset('match', L); g.demo = true; g.auto = true;
  for (let i = 0; i < 300 * 900; i++) { g.lastBounce = g.bounces; if (g.state === 'ready' && g.server === 0 && g.wait < 0) g.drop(); if (g.state === 'drop' && g.server === 0 && g.time - g.dropAt > 0.7 && !g.pend) g.swing(0.5, 0, 0); g.step(); if (!Number.isFinite(g.ball.x)) { ok('finite', false); break; } }
  ok(L.name, badVolley === 0 && soonVolley === 0, JSON.stringify({ games, rallies: hits.length, mean: +(hits.reduce((a, b) => a + b, 0) / hits.length).toFixed(1), longest: Math.max(...hits), volleys, badVolley, soonVolley, won: n, why }));
}
