import * as T from 'three'; import { C, netAt, R } from './physics.js';
const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.85, ...o });
const paint = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
export function makeScene(canvas) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true }); gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.12;
  const s = new T.Scene(); s.fog = new T.Fog(0xcfe4ef, 38, 110);
  s.background = paint(4, 256, (g, w, h) => { const a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, '#3f8fd0'); a.addColorStop(0.55, '#a9d3ea'); a.addColorStop(1, '#eaf3f2'); g.fillStyle = a; g.fillRect(0, 0, w, h); });
  s.add(new T.HemisphereLight(0xdff1ff, 0x5b7a5a, 1.5)); const sun = new T.DirectionalLight(0xfff0d2, 3); sun.position.set(-9, 15, 7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 13, bottom: -13, near: 1, far: 45 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; s.add(sun);
  const box = (w, h, d, m, x, y, z, sh = true) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = sh; o.receiveShadow = true; s.add(o); return o; };
  // 120 px to the metre, with a little grit
  const ax = 9.4, az = 18.6, k = 92, court = paint(ax * k, az * k, (g, w, h) => {
    const X = x => (x + ax / 2) * k, Y = z => (z + az / 2) * k, r = (x0, z0, x1, z1, c) => { g.fillStyle = c; g.fillRect(X(x0), Y(z0), (x1 - x0) * k, (z1 - z0) * k); }, L = 0.0508;
    g.fillStyle = '#2f7d62'; g.fillRect(0, 0, w, h); r(-C.hw, -C.hl, C.hw, C.hl, '#2566b0'); r(-C.hw, -C.nvz, C.hw, C.nvz, '#e0883a');
    for (let i = 0; i < 52000; i++) { g.fillStyle = i % 2 ? '#ffffff0b' : '#0000000d'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    const W = '#f7f7f2'; for (const d of [-1, 1]) { r(-C.hw, d > 0 ? C.hl - L : -C.hl, C.hw, d > 0 ? C.hl : -C.hl + L, W); r(d > 0 ? C.hw - L : -C.hw, -C.hl, d > 0 ? C.hw : -C.hw + L, C.hl, W); r(-C.hw, d > 0 ? C.nvz - L : -C.nvz, C.hw, d > 0 ? C.nvz : -C.nvz + L, W); r(-L / 2, d > 0 ? C.nvz : -C.hl, L / 2, d > 0 ? C.hl : -C.nvz, W); }
  });
  const slab = new T.Mesh(new T.PlaneGeometry(ax, az), mat(0xffffff, { map: court })); slab.rotation.x = -Math.PI / 2; slab.receiveShadow = true; s.add(slab);
  const pad = new T.Mesh(new T.PlaneGeometry(26, 30), mat(0x357f66)); pad.rotation.x = -Math.PI / 2; pad.position.y = -0.006; pad.receiveShadow = true; s.add(pad);
  const grass = new T.Mesh(new T.PlaneGeometry(240, 240), mat(0x6d9b52)); grass.rotation.x = -Math.PI / 2; grass.position.y = -0.03; s.add(grass);
  // net
  const nt = paint(128, 128, (g, w) => { g.strokeStyle = '#14181cdd'; g.lineWidth = 18; g.strokeRect(0, 0, w, w); });      // one mesh of the net, repeated
  nt.wrapT = T.RepeatWrapping; nt.generateMipmaps = true; nt.wrapS = T.RepeatWrapping; nt.repeat.set(150, 18);
  const ng = new T.PlaneGeometry(C.post * 2, 1, 24, 1), tg = new T.BoxGeometry(C.post * 2, 0.055, 0.02, 24); for (const [q, tape] of [[ng, 0], [tg, 1]]) { const p = q.attributes.position; for (let i = 0; i < p.count; i++) { const top = netAt(p.getX(i)); p.setY(i, tape ? top - 0.027 + p.getY(i) : p.getY(i) > 0 ? top : 0.05); } q.computeVertexNormals(); }
  const net = new T.Mesh(ng, new T.MeshBasicMaterial({ map: nt, transparent: true, side: T.DoubleSide, depthWrite: false })); s.add(net); const tape = new T.Mesh(tg, mat(0xffffff)); tape.castShadow = true; s.add(tape);
  for (const x of [-C.post, C.post]) { const p = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 0.95, 16), mat(0x20262c, { metalness: 0.4, roughness: 0.4 })); p.position.set(x, 0.475, 0); p.castShadow = true; s.add(p); } box(0.05, 0.84, 0.012, mat(0xffffff), 0, 0.43, 0);
  // fence, windscreen, benches, trees
  const post = mat(0x2b3338, { metalness: 0.5, roughness: 0.5 }), screen = mat(0x1f4d43, { side: T.DoubleSide }), mesh = paint(64, 64, (g) => { g.strokeStyle = '#2b333899'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke(); });
  const fence = (len, x, z, ry) => { const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = ry; const lo = new T.Mesh(new T.PlaneGeometry(len, 1.9), screen); lo.position.y = 1; lo.receiveShadow = true; const tx = mesh.clone(); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(len * 5, 6); const hi = new T.Mesh(new T.PlaneGeometry(len, 1.25), new T.MeshBasicMaterial({ map: tx, transparent: true, side: T.DoubleSide, depthWrite: false })); hi.position.y = 2.55; g.add(lo, hi);
    for (let i = 0; i <= len / 3; i++) { const p = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 3.2, 10), post); p.position.set(-len / 2 + i * 3, 1.6, 0.05); p.castShadow = true; g.add(p); } const bar = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, len, 8), post); bar.rotation.z = Math.PI / 2; bar.position.y = 3.18; g.add(bar); s.add(g); };
  fence(24, 0, -13.2, 0); fence(27, -11.5, 0.3, Math.PI / 2); fence(27, 11.5, 0.3, -Math.PI / 2);
  const wood = mat(0xb98a55); for (const x of [-5.9, 5.9]) for (const z of [-3.6, 3.6]) { box(0.45, 0.06, 1.9, wood, x, 0.45, z); box(0.36, 0.42, 0.08, post, x, 0.21, z - 0.7); box(0.36, 0.42, 0.08, post, x, 0.21, z + 0.7); } box(0.5, 0.5, 0.75, mat(0xd9423a), -5.9, 0.25, 0); box(0.52, 0.1, 0.77, mat(0xf4f4f0), -5.9, 0.55, 0);
  let sd = 9; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647; const leaf = [0x4f8a45, 0x5f9a4c, 0x3f7a42].map(c => mat(c, { flatShading: true })), trunk = mat(0x6d5238), ico = new T.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 40; i++) { const side = i % 5, x = side === 0 ? -17 - rn() * 9 : side === 1 ? 17 + rn() * 9 : -26 + rn() * 52, z = side < 2 ? -12 + rn() * 24 : -18 - rn() * 14, h = 3 + rn() * 2.6; const t = new T.Mesh(new T.CylinderGeometry(0.16, 0.24, h, 7), trunk); t.position.set(x, h / 2, z); s.add(t); for (let j = 0; j < 3; j++) { const l = new T.Mesh(ico, leaf[(i + j) % 3]); const q = 1.5 + rn() * 1; l.scale.set(q, q * 0.85, q); l.position.set(x + (rn() - 0.5) * 1.8, h + 0.4 + j * 0.75, z + (rn() - 0.5) * 1.8); s.add(l); } }
  // ball with 40 holes, drawn a little larger than it is
  const bt = paint(256, 128, (g, w, h) => { g.fillStyle = '#e4f23a'; g.fillRect(0, 0, w, h); g.fillStyle = '#5a6212'; for (let r = 0; r < 5; r++) for (let i = 0; i < 8; i++) { g.beginPath(); const y = (r + 1) * h / 6; g.ellipse((i + (r % 2) / 2 + 0.25) * w / 8, y, 6.5 / Math.max(0.5, Math.sin(Math.PI * y / h)), 6.5, 0, 0, 7); g.fill(); } });
  const ball = new T.Mesh(new T.SphereGeometry(R * 1.35, 24, 16), mat(0xffffff, { map: bt, roughness: 0.5, emissive: 0xe4f23a, emissiveIntensity: 0.18 })); ball.castShadow = true; s.add(ball);
  const N = 22, trail = new T.InstancedMesh(new T.SphereGeometry(R, 8, 6), new T.MeshBasicMaterial({ color: 0xf6ff9c, transparent: true, opacity: 0.32, depthWrite: false }), N); trail.frustumCulled = false; s.add(trail);
  const ringOf = (a, b, c, o) => { const m = new T.Mesh(new T.RingGeometry(a, b, 48), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: T.DoubleSide, depthWrite: false, depthTest: false })); m.visible = false; m.renderOrder = 5; s.add(m); return m; };
  const land = ringOf(0.16, 0.21, 0xffffff, 0.8); land.rotation.x = -Math.PI / 2; land.position.y = 0.012; const aim = ringOf(0.15, 0.175, 0xffffff, 0.9), shrink = ringOf(0.93, 1, 0xffffff, 0.9), miss = ringOf(0.2, 0.27, 0xff2d2d, 1);
  const sign = (text, col) => { const m = new T.Sprite(new T.SpriteMaterial({ map: paint(384, 128, (g, w, h) => { g.fillStyle = col; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 34); g.fill(); g.fillStyle = '#fff'; g.font = '900 76px "PingFang TC","Noto Sans TC","Noto Sans CJK TC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 5); }), depthTest: false, transparent: true, toneMapped: false })); m.scale.set(0.72, 0.24, 1); m.renderOrder = 6; m.visible = false; s.add(m); return m; };
  const signs = { volley: sign('截擊', '#d6156c'), wait: sign('等落地', '#1c5fd4'), now: sign('打！', '#159447') };
  return { gl, s, signs, ball, trail, N, land, aim, shrink, miss, cam: new T.PerspectiveCamera(50, 1, 0.1, 200) };
}
