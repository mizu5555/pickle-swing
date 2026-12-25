// A player: capsules and two-bone arms and legs, posed from the game. Local frame: the face looks to -z, the right hand is at +x.
import * as T from 'three'; import { clamp, lerp } from './physics.js';
const V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0), a = V(), b = V(), c = V(), q = new T.Quaternion(), m4 = new T.Matrix4();
const std = (col, o = {}) => new T.MeshStandardMaterial({ color: col, roughness: 0.75, ...o }), ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const bone = (r0, r1, mt) => { const g = new T.Group(), s = new T.Mesh(new T.CylinderGeometry(r1, r0, 1, 16), mt), k = new T.Mesh(new T.SphereGeometry(r0, 16, 12), mt), e = new T.Mesh(new T.SphereGeometry(r1, 16, 12), mt); g.add(s, k, e); for (const o of [s, k, e]) o.castShadow = true; g.set = (p, t) => { a.subVectors(t, p); const l = a.length(); s.position.addVectors(p, t).multiplyScalar(0.5); s.scale.y = l; s.quaternion.setFromUnitVectors(UP, a.divideScalar(l || 1)); k.position.copy(p); e.position.copy(t); }; return g; };
/** The joint between p and t, bending toward pole. */
function joint(p, t, l1, l2, pole, out) { a.subVectors(t, p); let d = a.length(); const max = (l1 + l2) * 0.995; if (d > max) { t.copy(p).addScaledVector(a, max / d); d = max; } a.normalize(); const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); b.copy(pole).addScaledVector(a, -pole.dot(a)).normalize(); return out.copy(p).addScaledVector(a, x).addScaledVector(b, h); }
const POSE = {        // where the middle of the paddle is, where its head points, where its face looks
  ready: [V(0.12, 1.08, -0.5), V(-0.25, 0.75, -0.55), V(-0.3, 0.1, -1)],
  fhBack: [V(0.82, 0.98, 0.42), V(0.55, 0.35, 0.7), V(0.8, 0.1, -0.5)], fhEnd: [V(-0.35, 1.5, -0.5), V(-0.65, 0.6, -0.1), V(-0.6, 0.15, -0.7)],
  bhBack: [V(-0.62, 1.0, 0.12), V(-0.6, 0.45, 0.5), V(-0.7, 0.1, -0.6)], bhEnd: [V(0.75, 1.45, -0.5), V(0.75, 0.6, -0.25), V(0.5, 0.2, -0.8)],
  hiBack: [V(0.42, 1.85, 0.4), V(0.1, 0.5, 0.8), V(0.1, -0.1, -1)], hiEnd: [V(-0.1, 0.85, -0.62), V(-0.3, -0.45, -0.8), V(0, -0.8, -0.5)],
};
export class Person {
  constructor(scene, shirt, shorts, skin, hair, paddle, cap) {
    const g = this.g = new T.Group(), sk = std(skin), sh = std(shirt), so = std(shorts), wh = std(0xf5f5f2), put = (o, p = g) => { o.traverse(x => { if (x.isMesh) x.castShadow = true; }); p.add(o); return o; };
    const body = this.body = new T.Group(); g.add(body); this.chest = new T.Group(); body.add(this.chest);
    const pr = [[0.001, -0.3], [0.135, -0.29], [0.15, -0.2], [0.145, -0.05], [0.175, 0.12], [0.185, 0.2], [0.15, 0.27], [0.06, 0.3], [0.001, 0.3]].map(p => new T.Vector2(...p));
    const torso = put(new T.Mesh(new T.LatheGeometry(pr, 28), sh), this.chest); torso.scale.z = 0.68; torso.position.y = 0.3;
    const neck = put(new T.Mesh(new T.CylinderGeometry(0.052, 0.06, 0.12, 14), sk), this.chest); neck.position.y = 0.63;
    const head = this.head = put(new T.Group(), this.chest); head.position.y = 0.8; const sc = new T.Mesh(new T.SphereGeometry(0.115, 28, 20), sk); sc.scale.set(0.92, 1.14, 1); head.add(sc);
    const hr = new T.Mesh(new T.SphereGeometry(0.122, 28, 14, 0, 6.3, 0, 1.62), std(hair)); hr.scale.set(0.96, 1.12, 1.03); hr.rotation.x = 0.35; hr.position.set(0, 0.012, 0.01); head.add(hr);
    const band = new T.Mesh(new T.CylinderGeometry(0.122, 0.122, 0.045, 28), std(cap)); band.position.y = 0.055; band.scale.z = 1.05; const brim = new T.Mesh(new T.CylinderGeometry(0.115, 0.125, 0.012, 24, 1, false, Math.PI / 2, Math.PI), std(cap)); brim.position.set(0, 0.04, -0.075); brim.rotation.x = 0.12; brim.scale.z = 1.2; head.add(band, brim);
    for (const x of [-0.04, 0.04]) { const e = new T.Mesh(new T.SphereGeometry(0.012, 10, 8), std(0x1c1c1c)); e.position.set(x, 0.0, -0.11); head.add(e); }
    const hip = this.hip = put(new T.Mesh(new T.SphereGeometry(0.165, 24, 16), so), body); hip.scale.set(1, 0.78, 0.8);
    const L = (r0, r1, mt) => { const o = bone(r0, r1, mt); g.add(o); return o; };
    this.legs = [-1, 1].map(s => ({ s, up: L(0.082, 0.062, sk), lo: L(0.058, 0.04, sk), sho: L(0.098, 0.088, so), sock: L(0.047, 0.045, wh), foot: put(new T.Mesh(new T.CapsuleGeometry(0.05, 0.15, 6, 14), wh)) }));
    this.arms = [-1, 1].map(s => ({ s, up: L(0.05, 0.041, sk), lo: L(0.04, 0.03, sk), sl: L(0.064, 0.062, sh), hand: put(new T.Mesh(new T.SphereGeometry(0.045, 14, 10), sk)) }));
    // 8 x 16 in paddle; local y along the handle to the head, z out of the face
    const p = this.pad = new T.Group(), rr = new T.Shape(), w = 0.098, h = 0.135, r = 0.055; rr.moveTo(-w + r, -h); rr.lineTo(w - r, -h); rr.quadraticCurveTo(w, -h, w, -h + r); rr.lineTo(w, h - r); rr.quadraticCurveTo(w, h, w - r, h); rr.lineTo(-w + r, h); rr.quadraticCurveTo(-w, h, -w, h - r); rr.lineTo(-w, -h + r); rr.quadraticCurveTo(-w, -h, -w + r, -h);
    const face = new T.Mesh(new T.ExtrudeGeometry(rr, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.002, bevelSegments: 2 }), [std(paddle, { roughness: 0.45 }), std(0x15181b)]); face.position.z = -0.006; const grip = new T.Mesh(new T.CylinderGeometry(0.016, 0.018, 0.15, 12), std(0x202428)); grip.position.y = -0.2; p.add(face, grip); put(p);
    scene.add(g); this.phase = 0; this.P = V(0, 1, 0); this.D = V(0, 1, 0); this.F = V(0, 0, -1); this.yaw = 0; this.first = true;
  }
  /** me: the body from the game; ball: used to put the paddle on it at contact; tc: time to contact (negative after it), side +1 forehand. */
  update(me, dt, tc, side, contact, holding) {
    const g = this.g, dir = me.dir; g.position.set(me.x, 0, me.z); g.rotation.y = dir > 0 ? 0 : Math.PI; const vx = me.vx * dir, vz = me.vz * dir, sp = Math.hypot(vx, vz);
    // paddle
    const P = c.clone().copy(POSE.ready[0]), D = POSE.ready[1].clone(), F = POSE.ready[2].clone(); let turn = holding ? -0.6 : 0, low = 0;
    if (tc !== null) {
      const hi = contact.y > 1.5, n = hi ? 'hi' : side > 0 ? 'fh' : 'bh', B = POSE[n + 'Back'], E = POSE[n + 'End'], K = [V((contact.x - me.x) * dir, contact.y, (contact.z - me.z) * dir), hi ? V(0.05, 1, -0.12) : V(side * 0.92, clamp((contact.y - 0.75) * 0.9, -0.5, 0.7), -0.25), V(hi ? 0 : -side * 0.12, hi ? -0.25 : 0.08, -1)];
      const mix = (A, Z, t) => { P.lerpVectors(A[0], Z[0], t); D.lerpVectors(A[1], Z[1], t); F.lerpVectors(A[2], Z[2], t); }; low = hi ? 0 : clamp((0.85 - contact.y) * 0.45, 0, 0.3);
      if (tc > 0.13) { const t = ease((0.62 - tc) / 0.36); mix(POSE.ready, B, t); P.y = lerp(P.y, hi ? P.y : contact.y + 0.12, t * 0.8); turn = -side * 0.75 * t; low *= t; }
      else if (tc > 0) { const t = 1 - tc / 0.13; const B2 = [B[0].clone(), B[1], B[2]]; if (!hi) B2[0].y = lerp(B[0].y, contact.y + 0.12, 0.8); mix(B2, K, t * t); turn = -side * 0.75 * (1 - t); }
      else { const t = ease(-tc / 0.24), r = ease((-tc - 0.34) / 0.4); mix(K, E, t); P.lerp(POSE.ready[0], r); D.lerp(POSE.ready[1], r); F.lerp(POSE.ready[2], r); turn = side * 0.55 * t * (1 - r); low *= 1 - r; }
    }
    const k = this.first ? 1 : tc !== null && Math.abs(tc) < 0.16 ? 1 : 1 - Math.exp(-dt * 16); this.P.lerp(P, k); this.D.lerp(D, k).normalize(); this.F.lerp(F, k); this.yaw += (turn - this.yaw) * (this.first ? 1 : 1 - Math.exp(-dt * 18));
    // body
    this.phase += sp * dt * 3.4; const bob = Math.sin(this.phase * 2) * 0.018 * Math.min(1, sp), y = 0.86 - 0.05 - low + bob; this.low = (this.low ?? low) + (low - (this.low ?? low)) * (1 - Math.exp(-dt * 12)); this.body.position.set(0, 0.81 - this.low + bob, 0);
    this.chest.rotation.set(-0.2 - this.low * 1.1 - clamp(-vz, -2, 2) * 0.03, this.yaw, -clamp(vx, -3, 3) * 0.035, 'YXZ'); this.hip.rotation.y = this.yaw * 0.4; this.head.rotation.set(0.12 + this.low, -this.yaw * 0.85, 0); g.updateMatrixWorld(true); m4.copy(g.matrixWorld).invert();
    const at = (o, v) => v.applyMatrix4(o.matrixWorld).applyMatrix4(m4);
    for (const l of this.legs) {
      const ph = this.phase + (l.s > 0 ? Math.PI : 0), go = Math.min(1, sp / 1.2), st = 0.21 * go, hip = V(l.s * 0.095, 0.81 - this.low + bob - 0.03, 0), foot = V(l.s * (0.2 - 0.05 * go), 0.075, l.s * 0.05 * (1 - go)); foot.x += Math.cos(ph) * st * (vx / (sp + 0.01)); foot.z += Math.cos(ph) * st * (vz / (sp + 0.01)); foot.y += Math.max(0, -Math.sin(ph)) * 0.13 * go;
      const knee = joint(hip, foot, 0.42, 0.41, V(l.s * 0.25, 0, -1), V()); l.up.set(hip, knee); l.lo.set(knee, foot); l.sho.set(hip, V().lerpVectors(hip, knee, 0.6)); l.sock.set(V().lerpVectors(foot, knee, 0.3), foot); l.foot.position.set(foot.x, foot.y - 0.025, foot.z - 0.045); l.foot.rotation.set(Math.PI / 2, 0, 0);
    }
    // the paddle's grip is 0.21 m behind the middle of its face
    const X = V().crossVectors(this.D, this.F).normalize(), Z = V().crossVectors(X, this.D).normalize(); m4.makeBasis(X, this.D, Z); q.setFromRotationMatrix(m4); m4.copy(g.matrixWorld).invert();
    for (const r of this.arms) {
      const sh = at(this.chest, V(r.s * 0.2, 0.5, 0)), h = r.s > 0 ? this.P.clone().addScaledVector(this.D, -0.21) : holding ? V((holding.x - me.x) * dir - 0.04, holding.y - 0.06, (holding.z - me.z) * dir + 0.03) : at(this.chest, V(-0.16 - Math.abs(this.yaw) * 0.18, 0.28 + Math.abs(this.yaw) * 0.12, -0.36));
      const el = joint(sh, h, 0.29, 0.28, r.s < 0 && holding ? V(-1.6, -0.5, 0.5) : V(r.s * 0.55, -0.9, 0.35), V()); r.up.set(sh, el); r.lo.set(el, h); r.sl.set(sh, V().lerpVectors(sh, el, 0.45)); r.hand.position.copy(h); if (r.s > 0) { this.pad.position.copy(h).addScaledVector(this.D, 0.21); this.pad.quaternion.copy(q); }
    }
    this.first = false;
  }
}
