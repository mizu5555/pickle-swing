// The court and the ball. Metres, seconds, radians. x to the right of the player, y up, the net at z = 0, the player at +z.
// Court 20 x 44 ft, kitchen 7 ft, net 34 in in the middle and 36 in at the sides (2026 rulebook, 3.B).
export const C = { hw: 3.048, hl: 6.706, nvz: 2.134, netMid: 0.864, netSide: 0.914, post: 3.35 };
export const R = 0.037, M = 0.0245, G = 9.81, DT = 1 / 300;
// Outdoor ball: drag 0.33 and a small pull down even without spin (Lindsey 2025, Tennis Warehouse University); lift from spin 0.195 S (Steyn 2025)
const K = 0.5 * 1.21 * Math.PI * R * R / M, CD = 0.33, SINK = 0.08, CL = 0.195;
const E = 0.67, MU = 0.42;             // a drop from 78 in comes back to about 32 in
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
export const netAt = x => lerp(C.netMid, C.netSide, Math.min(1, Math.abs(x) / C.hw));

export const ball = () => ({ x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 });
/** One step. Returns 'floor', 'net' or ''. */
export function step(b, dt = DT) {
  const v = Math.hypot(b.vx, b.vy, b.vz), z0 = b.z; let hit = '';
  const d = K * CD * v, m = K * CL * R;          // CL S v^2 along w x v is CL R (w x v) for a spin across the flight
  b.vx += (-d * b.vx + m * (b.wy * b.vz - b.wz * b.vy)) * dt;
  b.vz += (-d * b.vz + m * (b.wx * b.vy - b.wy * b.vx)) * dt;
  b.vy += (-G - K * SINK * v * v - d * b.vy + m * (b.wz * b.vx - b.wx * b.vz)) * dt;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  if (z0 * b.z <= 0 && z0 !== b.z && Math.abs(b.x) < C.post) {
    const top = netAt(b.x);
    if (b.y < top + R) {
      hit = 'net';
      if (b.y > top - 0.025) { b.vz *= 0.55; b.vx *= 0.7; b.vy = Math.abs(b.vy) * 0.3 + 0.9; b.y = top + R; }      // off the tape and over
      else { b.z = Math.sign(z0 || 1) * 0.03; b.vz *= -0.12; b.vx *= 0.3; b.vy *= 0.3; }
      b.wx *= 0.3; b.wz *= 0.3;
    }
  }
  if (b.y < R && b.vy < 0) {
    hit = 'floor'; b.y = R; const n = -b.vy * (1 + E); b.vy *= -E;
    const sx = b.vx + b.wz * R, sz = b.vz - b.wx * R, s = Math.hypot(sx, sz);
    if (s > 1e-4) { const j = Math.min(MU * n, s / 2.5), jx = -j * sx / s, jz = -j * sz / s; b.vx += jx; b.vz += jz; b.wx -= 1.5 * jz / R; b.wz += 1.5 * jx / R; }
  }
  return hit;
}
/** Where the ball will be: every step until its second bounce. */
export function foresee(b0, max = 3.2) {
  const b = { ...b0 }, out = []; let n = 0;
  for (let t = 0; t < max; t += DT) { const h = step(b); if (h === 'floor') n++; out.push({ t: t + DT, x: b.x, y: b.y, z: b.z, n, h }); if (n > 1) break; }
  return out;
}
/** The speed that brings a ball from p to (tx, tz) on the ground in T seconds, over the net by at least gap. spin: rad/s, + topspin. */
export function launch(p, tx, tz, T, spin, gap = 0.12) {
  let best = null;
  for (let k = 0; k < 14; k++, T *= 1.07) {
    let vx = (tx - p.x) / T, vz = (tz - p.z) / T, vy = (R - p.y) / T + G * T / 2, clear = 9, b; const h = Math.hypot(tx - p.x, tz - p.z) || 1;
    const wx = spin * (tz - p.z) / h, wz = -spin * (tx - p.x) / h;
    for (let i = 0; i < 9; i++) {
      b = { x: p.x, y: p.y, z: p.z, vx, vy, vz, wx, wy: 0, wz }; clear = 9; const n = Math.round(T / 0.008), dt = T / n;
      for (let j = 0; j < n; j++) { const z = b.z; free(b, dt); if (z * b.z <= 0 && z !== b.z) clear = b.y - netAt(b.x) - R; }
      vx += (tx - b.x) / T; vz += (tz - b.z) / T; vy += (R - b.y) / T;
    }
    best = { vx, vy, vz, wx, wy: 0, wz, T }; if (clear >= gap) break;
  }
  return best;
}
function free(b, dt) {      // step() without the ground and the net
  const v = Math.hypot(b.vx, b.vy, b.vz), d = K * CD * v, m = K * CL * R;
  const ax = -d * b.vx + m * (b.wy * b.vz - b.wz * b.vy), az = -d * b.vz + m * (b.wx * b.vy - b.wy * b.vx), ay = -G - K * SINK * v * v - d * b.vy + m * (b.wz * b.vx - b.wx * b.vz);
  b.x += b.vx * dt + ax * dt * dt / 2; b.y += b.vy * dt + ay * dt * dt / 2; b.z += b.vz * dt + az * dt * dt / 2; b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt;
}
