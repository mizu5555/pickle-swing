// The ball and the rules. node --test
import test from 'node:test'; import assert from 'node:assert/strict';
import { ball, step, launch, foresee, C, R, DT } from '../src/physics.js'; import { Game, LEVELS, EARLY, LATE } from '../src/game.js';
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

test('a ball dropped from 78 in comes back to 30 to 34 in', () => {
  const b = ball(); b.y = 78 * 0.0254 + R; let top = 0, up = false;
  for (let i = 0; i < 900; i++) { if (step(b) === 'floor') { if (up) break; up = true; } if (up) top = Math.max(top, b.y - R); }
  assert.ok(top / 0.0254 >= 30 && top / 0.0254 <= 34, (top / 0.0254).toFixed(1) + ' in');
});
for (const [name, spin] of [['flat', 0], ['topspin', 110], ['slice', -80]]) test(`a ${name} shot lands where it is aimed and clears the net`, () => {
  const p = { x: 1, y: 0.8, z: 6.8 }, path = foresee({ ...p, ...launch(p, -1.5, -5.5, 1.15, spin) }), land = path.find(q => q.n === 1);
  assert.ok(!path.some(q => q.h === 'net')); assert.ok(Math.hypot(land.x + 1.5, land.z + 5.5) < 0.15, `${land.x} ${land.z}`);
});
test('a ball hit low into the net does not cross it', () => {
  const b = { ...ball(), y: 0.4, z: 3, vz: -9 }; for (let i = 0; i < 600; i++) step(b); assert.ok(b.z > 0);
});

/** A rally with the ball put just above the ground at (x, z), last hit by `by`. */
function falling(by, x, z, { hits = 3, server = 0, bounces = 0 } = {}) {
  const log = [], g = new Game((t, d) => log.push([t, d]), seeded(3)); g.reset('match', LEVELS[0]); g.server = server; g.point(); log.length = 0;
  Object.assign(g, { state: 'rally', by, hits, bounces }); Object.assign(g.ball, ball(), { x, z, y: 0.05, vy: -3 }); for (const p of g.p) p.plan = null;
  for (let i = 0; i < 60 && g.state === 'rally' && g.bounces === bounces; i++) g.step(); return { g, end: log.find(e => e[0] === 'point')?.[1] };
}
test('on the line is in, outside is out', () => {
  assert.equal(falling(0, C.hw - 0.01, -5).end, undefined); assert.equal(falling(0, 0, -C.hl + 0.01).end, undefined);
  assert.equal(falling(0, C.hw + 0.05, -5).end.why, '出界'); assert.equal(falling(0, 0, -C.hl - 0.05).end.winner, 1);
});
test('a second bounce wins the rally for the hitter', () => { const { end } = falling(0, 0, -4, { bounces: 1 }); assert.equal(end.winner, 0); });
test('a ball that comes down on its own side loses', () => { assert.equal(falling(0, 0, 3).end.winner, 1); });
test('a serve must pass the kitchen and its line, and go to the diagonal box', () => {
  assert.equal(falling(0, -1.5, -C.nvz + 0.01, { hits: 1 }).end.why, '發球落在廚房區'); assert.equal(falling(0, 1.5, -4, { hits: 1 }).end.why, '發球沒進對角區'); assert.equal(falling(0, -1.5, -4, { hits: 1 }).end, undefined);
});
test('only the server scores, otherwise the serve changes sides', () => {
  const g = new Game(() => { }, seeded(3)); g.reset('match', LEVELS[0]); g.state = 'rally'; g.end(0, ''); assert.deepEqual([g.score, g.server], [[1, 0], 0]); g.point(); assert.equal(g.sx, -1, 'odd score: from the left');
  g.state = 'rally'; g.end(1, ''); assert.deepEqual([g.score, g.server], [[1, 0], 1]);
});
test('a game goes to 11 and is won by 2', () => {
  const at = (a, b) => { const g = new Game(() => { }, seeded(3)); g.reset('match', LEVELS[0]); g.score = [a, b]; g.state = 'rally'; g.end(0, ''); return g.winner; };
  assert.equal(at(9, 3), -1); assert.equal(at(10, 9), 0); assert.equal(at(10, 10), -1); assert.equal(at(11, 10), 0);
});

/** The computer has hit the ball and the player has a plan for it. */
function incoming(done) {
  const log = [], g = new Game((t, d) => log.push([t, d]), seeded(5)); g.reset('drill', LEVELS[0]);
  for (let i = 0; i < 300 * 60; i++) { g.step(); const pl = g.p[0].plan; if (g.state === 'rally' && g.by === 1 && pl && pl.at - g.time > 0.6) break; }
  log.length = 0; const pl = g.p[0].plan, until = t => { while (g.time < t && g.state === 'rally') g.step(); }; done(g, pl, until, log);
}
const names = log => log.map(e => e[0]);
test('a swing in time hits, early or late within the window too', () => {
  for (const e of [0, -EARLY + 0.02, LATE - 0.03]) incoming((g, pl, until, log) => { until(pl.at + e); g.swing(0.5); until(pl.at + 0.3); assert.ok(log.some(([t, d]) => t === 'hit' && d.who === 0), 'at ' + e); assert.ok(!names(log).includes('whiff')); });
});
test('a swing much too early is a miss, but not if a good one follows', () => {
  incoming((g, pl, until, log) => { until(pl.at - 0.5); g.swing(0.8); until(pl.at + 0.12); assert.equal(log.find(e => e[0] === 'whiff')?.[1].why, 'early'); });
  incoming((g, pl, until, log) => { until(pl.at - 0.5); g.swing(0.8); until(pl.at); g.swing(0.8); until(pl.at + 0.2); assert.ok(!names(log).includes('whiff')); assert.ok(names(log).includes('hit')); });
});
test('a late swing is a miss', () => incoming((g, pl, until, log) => { until(pl.at + LATE + 0.03); g.swing(0.8); assert.equal(log.find(e => e[0] === 'whiff')?.[1].why, 'late'); }));
test('no swing is no miss', () => incoming((g, pl, until, log) => { until(pl.at + 1); assert.ok(!names(log).includes('whiff')); }));

for (const L of LEVELS) test(`computer against computer, ${L.name}: legal volleys and rallies that end`, () => {
  let points = 0, hits = 0; const won = [0, 0], g = new Game((t, d) => {
    if (t === 'hit' && !d.serve) { hits++; if (g.before === 0) { assert.ok(Math.abs(g.p[d.who].z) >= C.nvz, 'volley from the kitchen'); assert.ok(g.hits >= 4, 'volley before both sides let it bounce'); } }
    if (t === 'point') { points++; won[d.winner]++; } if (t === 'done') g.reset('match');
  }, seeded(5)); g.reset('match', L); g.auto = true;
  for (let i = 0; i < 300 * 600; i++) { g.before = g.bounces; if (g.state === 'ready' && g.server === 0 && g.wait < 0) g.drop(); if (g.state === 'drop' && g.server === 0 && g.time - g.dropAt > 0.7 && !g.pend) g.swing(0.5); g.step(); assert.ok(Number.isFinite(g.ball.x)); }
  assert.ok(points > 20, points + ' points'); assert.ok(hits / points > 2 && hits / points < 25, (hits / points).toFixed(1) + ' hits a rally'); assert.ok(Math.min(...won) / points > 0.2, 'one side wins nearly everything: ' + won);
});
