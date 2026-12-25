// Sounds worked out once. The plastic ball on a hard paddle is the well known short "pock" near 1.2 kHz.
export function make(kind, sr, rnd = Math.random) {
  const spec = { hit: [[1180, 1, 0.016], [2350, 0.45, 0.008], [640, 0.5, 0.02]], floor: [[820, 0.7, 0.013], [1650, 0.3, 0.007], [330, 0.5, 0.018]], net: [[180, 0.6, 0.05]], miss: [[150, 0.2, 0.05]], good: [[880, 0.35, 0.16], [1320, 0.25, 0.2]], bad: [[330, 0.4, 0.2], [247, 0.35, 0.26]] }[kind], n = Math.floor(sr * (kind === 'good' || kind === 'bad' ? 0.6 : 0.2)), d = new Float32Array(n), noise = { hit: 0.5, floor: 0.35, net: 0.4, miss: 0.35 }[kind] || 0;
  for (let i = 0; i < n; i++) { const t = i / sr; let v = 0; for (const [f, a, k] of spec) v += a * Math.sin(6.2832 * f * t) * Math.exp(-t / k); d[i] = (v + noise * (rnd() * 2 - 1) * Math.exp(-t / (kind === 'net' ? 0.03 : kind === 'miss' ? 0.05 : 0.0025))) * Math.min(1, t * 4000) * 0.6; } return d;
}
export class Sound {
  start() { if (this.c) { this.c.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.c = new A({ latencyHint: 'interactive' }); this.b = {}; for (const k of ['hit', 'floor', 'net', 'miss', 'good', 'bad']) { const d = make(k, c.sampleRate), b = c.createBuffer(1, d.length, c.sampleRate); b.getChannelData(0).set(d); this.b[k] = b; } }
  play(k, g = 1, rate = 1) { const c = this.c; if (!c || c.state !== 'running') return; const s = c.createBufferSource(), v = c.createGain(); s.buffer = this.b[k]; s.playbackRate.value = rate; v.gain.value = g; s.connect(v); v.connect(c.destination); s.start(); }
}
