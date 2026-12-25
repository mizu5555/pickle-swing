// node --test
// A right-handed player with a real back swing, holding the phone at any compass angle: which strokes are told, and what the game makes of them
import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.location = { search: '', protocol: 'file:' }; globalThis.document = { documentElement: { dataset: {} } }; let now = 0; performance.now = () => now;
const { Phone } = await import('../src/phone.js'), { Game, LEVELS } = await import('../src/game.js'), { DT } = await import('../src/physics.js');
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], inv = q => [-q[0], -q[1], -q[2], q[3]], rot = (q, v) => mul(mul(q, [...v, 0]), inv(q)).slice(0, 3), ax = (x, y, z, a) => [x * Math.sin(a / 2), y * Math.sin(a / 2), z * Math.sin(a / 2), Math.cos(a / 2)], E = v => v < 0 ? 0 : v > 1 ? 1 : v * v * (3 - 2 * v);
for (const heading of [0, 1.3, -2.4]) for (const want of ['mixed', 'backhand']) test(`${want} strokes, phone started at ${heading} rad`, () => {
  let sd = 9, rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; const st = { swings: 0, hit: 0, right: 0, whiff: 0, idle: 0, idleHit: 0, follow: 0 };
  let cur = null, user = 1, P = { yaw: 0, roll: 1.1 }; const g = new Game((t, d) => { if (t === 'hit' && d.who === 0 && !d.serve) { p.learn(d.src); if (!cur || cur.skip) st.idleHit++; else { st.hit++; if (d.side === cur.side) st.right++; if (g.wasPlan === cur.side) st.follow++; } } if (t === 'whiff') st.whiff++; }, rnd);
  const p = new Phone({ swing: (...a) => g.swing(...a), live() { }, button() { } }); g.reset('drill', LEVELS[0]);
  const pose = q => mul(mul(ax(0, 0, 1, heading + q.yaw), ax(0, 1, 0, q.roll)), [0, Math.SQRT1_2, Math.SQRT1_2, 0]); let last = pose(P), acc = 0, seen = null;
  for (let i = 0; i < 300 * 260; i++) {
    now += DT * 1000; g.show(p.held); g.wasPlan = g.p[0].plan ? g.p[0].plan.side : g.wasPlan; g.step(); acc += DT; if (acc < 0.01) continue; acc -= 0.01; const t = now;
    const pl = g.p[0].plan; if (g.state === 'rally' && g.by === 1 && pl && g.lastPath !== pl && (g.lastPath = pl, g.lastKey !== g.hits + '/' + g.dropAt)) { g.lastKey = g.hits + '/' + g.dropAt; user = want === 'backhand' ? -1 : rnd() < 0.5 ? 1 : -1; st.idle += 0; }
    if (g.state === 'rally' && g.by === 1 && pl && seen !== pl && pl.at - g.time < 0.5) { seen = pl; const skip = rnd() < 0.15; if (!skip) { st.swings++; cur = { at: t + (pl.at - g.time) * 1000 + (rnd() - 0.5) * 90, side: user, amp: 0.55 + rnd() * 0.5 }; } }
    // forehand face to the net with the head to the right, backhand: turned half round about the vertical
    let q = { yaw: user > 0 ? 0 : Math.PI, roll: 1.1 }; if (cur) { const x = t - cur.at, s = cur.side, b = E((x + 480) / 300), f = E((x + 115) / 160), r = E((x - 280) / 360); q = { yaw: (s > 0 ? 0 : Math.PI) + s * cur.amp * (-0.85 * b + 1.75 * f) * (1 - r), roll: 1.1 }; if (x > 640) cur = null; }
    P.yaw += (q.yaw - P.yaw) * (cur ? 0.7 : 0.028); const n = pose(P), d = mul(inv(last), n), k = d[3] < 0 ? -1 : 1; last = n; p.sample(new Float32Array([t / 1000, ...n, 2 * k * d[0] / 0.01, 2 * k * d[1] / 0.01, 2 * k * d[2] / 0.01, ...rot(inv(n), [0, 0, -1]), 0, 0, 0]));
  }
  assert.ok(st.swings > 20, JSON.stringify(st)); assert.ok(st.hit >= st.swings * 0.9, 'swings that hit: ' + JSON.stringify(st)); assert.ok(st.right >= st.hit * 0.95, 'side read right: ' + JSON.stringify(st)); assert.ok(st.whiff <= st.swings - st.hit, 'false misses: ' + JSON.stringify(st));
});
