// The iPhone as the racket. The phone serves this page and streams its motion over a WebSocket.
// Everything that decides a swing is worked out against gravity, in the frame of the phone itself, so it does not matter which
// way the phone calls north. Only the aim needs the direction found by "calibrate".
//
// Binary message, little endian float32 x 14: time, quaternion xyzw, turning speed xyz (rad/s), gravity xyz, acceleration xyz (g).
// Text messages, JSON: phone to game {t:'btn',b:'toss'|'where'|'pause'|'cal'}, {t:'pong',n}; game to phone {t:'ping',n}, {t:'hit',s}, {t:'state',...}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const SWING = { dead: 2.6, gain: 0.26, max: 5.2, brush: 0.42, aim: 0.75 };

const rot = (q, v, s = 1) => {      // v turned by q, or by its inverse with s = -1
  const x = q[0] * s, y = q[1] * s, z = q[2] * s, w = q[3], a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** One sample to a swing. side: +1 if the forward stroke turns to the left seen from above (right-handed forehand), -1 the other way. */
export function readSwing(w, g, side) {
  const gl = Math.hypot(...g) || 1, up = g.map(v => -v / gl), turn = dot(w, up);           // turning about the vertical
  const level = Math.hypot(w[0] - turn * up[0], w[1] - turn * up[1], w[2] - turn * up[2]);  // pitching up or down
  // the tip of the phone is its own y axis, the grip is at the bottom: w x tip, how fast the head of the racket moves
  const tip = [-w[2], 0, w[0]], fast = Math.hypot(...tip), rise = fast > 1 ? dot(tip, up) / fast : 0;
  const s = Math.max(0, turn * side + 0.5 * level);      // a back swing turns the other way and cancels out
  return { v: Math.min(SWING.max, Math.max(0, s - SWING.dead) * SWING.gain), rise, s };
}

export class Phone {
  constructor(on) {
    this.on = on; this.live = false; this.lastAt = -1e9; this.rtt = 0; this.v = 0; this.rise = 0; this.q = [0, 0, 0, 1]; this.sign = 1; this.fwd = null; this.aim = 0; this.best = 0; this.bestAt = 0; this.rate = 0; this.n = 0; this.w = [0, 0, 0]; this.g = [0, 0, -1]; this.brush = 0; this.brushAt = -9; this.t = 0; this.sw = null; this.quiet = 0;
    const o = new URLSearchParams(location.search).get('phone'), served = document.documentElement.dataset.phone;
    this.url = o ? 'ws://' + o : served && location.protocol === 'http:' ? `ws://${location.hostname}:${served}` : '';
    if (!this.url) return;
    this.box(); this.open(); setInterval(() => this.beat(), 500);
  }
  open() {
    const ws = this.ws = new WebSocket(this.url); ws.binaryType = 'arraybuffer';
    ws.onmessage = e => { if (typeof e.data === 'string') this.text(e.data); else this.sample(new Float32Array(e.data)); };
    ws.onclose = () => { if (this.ws === ws) setTimeout(() => this.open(), 700); };
  }
  send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  text(s) {
    let m; try { m = JSON.parse(s); } catch { return; }
    if (m.t === 'pong') { const r = performance.now() - m.n; this.rtt = this.rtt ? this.rtt * 0.8 + r * 0.2 : r; }
    else if (m.t === 'btn') { if (m.b === 'cal') this.calibrate(); else this.on.button(m.b); }
  }
  sample(f) {
    if (f.length < 14) return;
    for (const v of f) if (!Number.isFinite(v)) return;
    this.lastAt = performance.now(); this.n++;
    this.t = f[0];
    this.q = [f[1], f[2], f[3], f[4]]; this.w = [f[5], f[6], f[7]]; this.g = [f[8], f[9], f[10]];
    // does this quaternion take the phone to the room, or the room to the phone? Up tells
    const up = this.g.map(v => -v), d = rot(this.q, up, 1)[2] - rot(this.q, up, -1)[2]; if (Math.abs(d) > 0.05) this.sign = d > 0 ? 1 : -1;
    if (!this.live) { this.live = true; this.on.live(true); }
    const r = readSwing(this.w, this.g, this.on.side()); this.v = r.v; this.rise = r.rise; this.feel(r);
    if (r.v > 0.6) {
      const now = this.lastAt; if (now - this.bestAt > 600) this.best = 0;
      if (r.v >= this.best) { this.best = r.v; this.bestAt = now; this.brush = r.rise > SWING.brush ? 1 : r.rise < -SWING.brush ? 2 : 0; this.brushAt = now; }
    }
    if (!this.fwd) this.calibrate();
    const n = this.face(), a = Math.atan2(n[0] * this.fwd[1] - n[1] * this.fwd[0], n[0] * this.fwd[0] + n[1] * this.fwd[1]);
    this.aim = clamp(a > Math.PI / 2 ? a - Math.PI : a < -Math.PI / 2 ? a + Math.PI : a, -1, 1) * SWING.aim;      // either face of the racket can hit
  }
  face() { return rot(this.q, [0, 0, 1], this.sign); }
  calibrate() { const n = this.face(), l = Math.hypot(n[0], n[1]); if (l > 0.3) this.fwd = [n[0] / l, n[1] / l]; else if (!this.fwd) this.fwd = [1, 0]; }
  /** A swing is told as soon as it stops getting faster, or 80 ms after it began: the ball does not wait. */
  feel(r) {
    const t = this.t, w = this.sw;
    if (!w) { if (r.v > 0.45 && t > this.quiet) this.sw = { t0: t, v: r.v, rise: r.rise, aim: this.aim }; return; }
    if (!w.told) {
      if (r.v > w.v) { w.v = r.v; w.rise = r.rise; w.aim = this.aim; }
      if (r.v < w.v * 0.85 || t - w.t0 > 0.08) { w.told = true; this.on.swing(Math.min(1, w.v / SWING.max), w.rise > SWING.brush ? 1 : w.rise < -SWING.brush ? 2 : 0, w.aim / SWING.aim); }
    } else if (r.v < 0.3) { this.sw = null; this.quiet = t + 0.15; }
  }
  get spin() { return performance.now() - this.brushAt < 260 ? this.brush : 0; }
  beat() {
    this.send({ t: 'ping', n: performance.now() }); this.rate = this.n * 2; this.n = 0;
    if (this.live && performance.now() - this.lastAt > 1500) { this.live = false; this.v = 0; this.on.live(false); }
  }
  box() {
    const d = this.el = document.createElement('div'); d.id = 'phoneBox';
    d.innerHTML = '<div class="pw"><i></i></div><p><b></b><span></span><small></small></p>'; document.body.append(d);
    const s = document.createElement('style'); s.textContent = '#phoneBox{position:fixed;left:14px;bottom:14px;z-index:30;display:flex;gap:12px;align-items:center;padding:10px 14px;border-radius:12px;background:#0b0f14cc;color:#fff;font:14px/1.45 system-ui,"PingFang TC",sans-serif;pointer-events:none}body:not(.play) #phoneBox{left:auto;right:16px}#phoneBox p{margin:0;display:grid;min-width:11em}#phoneBox small{opacity:.7;font-size:12px}#phoneBox .pw{width:56px;height:72px;perspective:260px;display:grid;place-items:center}#phoneBox i{display:block;width:26px;height:54px;border-radius:6px;background:#d8382f;border:2px solid #fff;transform-style:preserve-3d}#phoneBox.off i{opacity:.25}';
    document.head.append(s); this.i = d.querySelector('i'); this.b = d.querySelector('b'); this.sp = d.querySelector('span'); this.sm = d.querySelector('small');
  }
  draw(zh, fh) {
    if (!this.el) return; this.el.className = this.live ? '' : 'off';
    const T = (a, b) => (zh ? a : b);
    if (!this.live) { this.b.textContent = T('等待手機…', 'Waiting for phone…'); this.sp.textContent = ''; this.sm.textContent = this.url; return; }
    this.b.textContent = T('手機球拍', 'Phone paddle') + ' · ' + (fh ? T('正拍', 'Forehand') : T('反拍', 'Backhand'));
    this.sp.textContent = T('揮拍 ', 'Swing ') + Math.round(this.best / SWING.max * 100) + '%' + (this.brush === 1 ? T(' 上旋', ' topspin') : this.brush === 2 ? T(' 下旋', ' backspin') : '');
    this.sm.textContent = `${T('單程', 'one way')} ${Math.round(this.rtt / 2)} ms · ${this.rate} Hz`;
    if (!this.fwd) return;
    // room to screen, seen from behind the player: forward goes into the screen. Red is the side with the screen of the phone
    const [fx, fy] = this.fwd, scr = v => { const r = rot(this.q, v, this.sign); return [r[0] * fy - r[1] * fx, -r[2], -(r[0] * fx + r[1] * fy)]; };
    const X = scr([1, 0, 0]), Y = scr([0, -1, 0]), Z = scr([0, 0, 1]);
    this.i.style.transform = `matrix3d(${[...X, 0, ...Y, 0, ...Z, 0, 0, 0, 0, 1].map(v => v.toFixed(4)).join(',')})`;
    this.i.style.background = Z[2] > 0 ? '#d8382f' : '#20242a';
  }
}

