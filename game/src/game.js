// Rules, players and shots. No drawing here, so it also runs in tests.
import { C, R, DT, ball, step, foresee, launch, clamp, lerp } from './physics.js';
export const LEVELS = [
  { name: '新手', speed: 3.7, err: 0.45, pace: 0.86, smart: 0.25, drive: 0.22, react: 0.34, miss: 0.2 },
  { name: '球友', speed: 4.3, err: 0.36, pace: 0.98, smart: 0.55, drive: 0.4, react: 0.28, miss: 0.14 },
  { name: '高手', speed: 4.9, err: 0.27, pace: 1.12, smart: 0.85, drive: 0.55, react: 0.22, miss: 0.09 },
];
export const EARLY = 0.32, LATE = 0.16;
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r());

class Body {
  constructor(i, speed) { this.i = i; this.dir = i ? -1 : 1; this.x = 0; this.z = 7 * this.dir; this.vx = this.vz = 0; this.speed = speed; this.plan = null; this.swing = null; this.home = 'back'; this.last = null; }
  go(tx, tz, dt) {
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz), v = Math.min(this.speed, d * 6), a = 22 * dt, wx = d ? dx / d * v : 0, wz = d ? dz / d * v : 0;
    this.vx += clamp(wx - this.vx, -a, a); this.vz += clamp(wz - this.vz, -a, a); this.x += this.vx * dt; this.z += this.vz * dt;
  }
}

export class Game {
  constructor(emit, rnd = Math.random) { this.emit = emit; this.rnd = rnd; this.time = 0; this.level = LEVELS[0]; this.demo = false; this.where = 'auto'; this.reset('match'); }
  reset(kind, level = this.level) {
    this.kind = kind; this.level = level; this.score = [0, 0]; this.server = kind === 'match' ? 0 : 1; this.p = [new Body(0, 4.7), new Body(1, level.speed)]; this.ball = ball(); this.pend = null; this.streak = 0; this.best = 0; this.winner = -1; this.point();
  }
  /** Even score: serve from the right, odd: from the left. */
  point() {
    this.state = 'ready'; this.wait = 1.5; const s = this.server, even = this.score[s] % 2 === 0, dir = s ? -1 : 1; this.sx = (even ? 1 : -1) * dir;
    this.hits = 0; this.by = s; this.bounces = 0; this.path = null; this.touched = false; this.pend = null; this.soon = null;
    for (const b of this.p) { b.plan = null; b.swing = null; b.home = 'back'; }
    this.emit('ready', { server: s });
  }
  get spot() { const s = this.p[this.server]; return { x: s.x + 0.42 * s.dir, y: 1.0, z: s.z - 0.45 * s.dir }; }
  /** Drop serve: let the ball fall, it may bounce, then hit it (rule 7.D). */
  drop() { if (this.state !== 'ready' || this.wait > 0.9) return false; Object.assign(this.ball, ball(), this.spot); this.state = 'drop'; this.dropAt = this.time; this.emit('drop'); return true; }

  /** The player swings now. S 0 to 1 strength, brush 0 flat, 1 topspin, 2 slice, aim -1 left to 1 right.
   *  side: 1 forehand, -1 backhand, 0 not known. sure: the side was read from the way the paddle faces, not guessed from the turn. */
  swing(S, brush = 0, aim = 0, side = 0, sure = false, src = null) {
    const me = this.p[0], t = this.time, shot = { S: clamp(S, 0, 1), brush, aim: clamp(aim, -1, 1), side, src };
    const back = side && !sure && S < 0.32;      // slow, and nobody knows the sides yet: likely a back swing
    if (this.state === 'drop' && this.server === 0 && back && side < 0) return;
    if (this.state === 'drop' && this.server === 0) {
      if (t - this.dropAt < 0.12 || this.pend && S <= this.pend.shot.S) return;
      // too close to the ground: the paddle waits for the ball to come up again. A slow move may be the start of a swing, so it waits for more
      const all = foresee(this.ball, 0.7), at = d => all.find(q => q.t >= d && q.y > 0.25), q = S < 0.32 && at(0.45) || at(0.04); if (!q) return this.pend ? 0 : this.whiff('late');
      me.swing = { at: t + q.t, side: side || 1 }; this.pend = { at: t + q.t, shot, e: 0 }; return;
    }
    const pl = me.plan, live = this.state === 'rally'; if (this.by !== 1 || !live && this.state !== 'over') return;
    if (!pl) { if (live && !this.out && S > 0.2) this.whiff('far'); return; }
    const e = t - pl.at; if (!live) { if (e > 0 && e < 0.9 && !this.out) this.whiff('late'); return; }
    if (side && !sure && side !== pl.side && (back || e < -0.18)) return;      // most likely the back swing
    if (this.pend) { if (t < this.pend.at && (S > this.pend.shot.S || side !== this.pend.shot.side)) { this.pend.shot = shot; this.pend.e = Math.min(0, e); if (side) me.swing.side = side; } return; }
    if (e < -EARLY) { if (e > -0.75 && S > 0.3) this.soon = pl; return; }      // only a miss if no other swing meets this ball
    if (e > LATE) return this.whiff('late');
    const at = Math.max(pl.at, t + 0.03); me.swing = { at, side: side || pl.side }; this.pend = { at, shot, e }; this.soon = null;
  }
  /** A swing that met no ball. */
  whiff(why) { this.soon = null; if (this.time - (this.whiffAt ?? -9) < 0.6) return; this.whiffAt = this.time; const p = why === 'early' && this.p[0].plan || this.ball; this.emit('whiff', { why, x: p.x, y: Math.max(0.15, p.y), z: p.z }); }
  /** The player shows a forehand or a backhand: run to the ball so that it comes to that side. */
  show(side) { if (side === this.prefer) return; this.prefer = side; const pl = this.p[0].plan; if (side && pl && !this.pend && this.state === 'rally' && this.by === 1 && pl.side !== side && pl.at - this.time > 0.3) this.think(0); }

  hit(who, shot, e) {
    const b = this.ball, me = this.p[who], foe = this.p[1 - who], d = me.dir, serve = this.hits === 0, ai = who === 1 || this.auto, L = this.level, r = this.rnd; let { S, brush, aim } = shot;
    let tx, tz, pace, spin = brush === 1 ? 110 : brush === 2 ? -80 : 15, gap = 0.12, kind = '';
    if (serve) { tx = -this.sx * (1.5 + 0.9 * aim * -this.sx); tz = -d * lerp(3.7, 6.0, S); pace = lerp(8, 13, S); kind = '發球'; }
    else if (b.y > 1.45 && S > 0.4) { tx = aim * 2.5; tz = -d * lerp(4.2, 6.0, S); pace = lerp(12, 22, S); kind = '殺球'; gap = 0.07; }
    else if (S < 0.34) { const near = Math.abs(b.z) < 3.4; tx = aim * 2.3; tz = -d * lerp(0.9, 1.8, S / 0.34); pace = near ? 4.4 : 6.6; kind = near ? '小球' : '吊球'; gap = near ? 0.1 : 0.2; }
    else { const k = (S - 0.34) / 0.66; tx = aim * 2.5; tz = -d * lerp(4.6, 6.25, k); pace = lerp(8.5, 18, k); kind = k > 0.55 ? '抽球' : '深球'; if (b.y < 0.6) pace *= 0.86; }
    if (ai && S < 0.34) { gap += Math.abs(gauss(r)) * L.err * 1.3; if (gap > 0.6) tz -= d * 0.5; }      // a soft ball that sits up can be attacked
    if (brush === 2) { pace *= 0.84; if (!serve && S >= 0.34) kind = '切球'; } else if (brush === 1) pace *= 1.05;
    // a fast ball, a run or a low ball make it harder
    const hard = serve ? 0.3 : clamp(Math.hypot(b.vx, b.vz) / 14 + Math.hypot(me.vx, me.vz) / 4.5 + (b.y < 0.45 ? 0.3 : 0), 0.3, 1.9);
    if (ai) { pace *= L.pace; tx += gauss(r) * L.err * (0.6 + hard); tz += gauss(r) * L.err * (0.6 + hard) * 1.2; if (!serve && r() < L.miss * hard) { tz += -d * 1.9; tx *= 1.4; } }
    else {        // early pulls the ball across the body, late pushes it out
      const side = me.swing ? me.swing.side : 1; tx += clamp(e, -0.3, 0.2) * side * 4.2; tz += -d * (S > 0.93 && Math.abs(e) > 0.1 ? 0.75 : 0) + gauss(r) * 0.12; tx += gauss(r) * 0.1;
      if (e > 0.11) pace *= 0.85;
    }
    const v = launch(b, tx, tz, Math.hypot(tx - b.x, tz - b.z) / pace, spin, gap);
    if (ai && r() < L.miss * hard && !serve) v.vy -= 1.1;        // into the net
    Object.assign(b, v); this.by = who; this.hits++; this.bounces = 0; this.state = 'rally'; this.touched = false; this.soon = null;
    me.plan = null; me.last = { kind, side: shot.side || (me.swing ? me.swing.side : 1), src: shot.src, speed: Math.hypot(v.vx, v.vy, v.vz), e, S, brush }; foe.swing = null;
    // the serving side waits for the return to bounce; after that everybody wants to be at the kitchen
    if (this.hits >= 2) me.home = 'net'; this.think(1 - who);
    this.emit('hit', { who, ...me.last, serve });
  }

  /** Find where and when a player meets the ball. */
  think(who) {
    const me = this.p[who], d = me.dir, path = this.path = foresee(this.ball), down = this.bounces, volley = this.hits >= 3; me.plan = null;
    for (const q of path) q.n += down;      // it may have bounced already
    const land = down ? null : path.find(q => q.n === 1), into = path.some(q => q.h === 'net'); this.land = land || null;
    const bad = down ? false : !land || land.z * d < 0 || Math.abs(land.x) > C.hw || Math.abs(land.z) > C.hl; this.out = bad;
    let best = null, cost = 1e9;
    for (let i = 24; i < path.length; i += 4) {
      const q = path[i]; if (q.z * d < 0.12 || q.n > 1) continue; const v = q.n === 0;
      if (v && (!volley || q.y < 0.45 || q.y > 2.25)) continue; if (!v && (q.y < 0.22 || q.y > 2.0)) continue;
      if (v && bad && this.leave(who, land)) continue;
      for (const side of [1, -1]) {      // 1 forehand, -1 backhand, both right-handed
        const fx = q.x - side * d * (side > 0 ? 0.62 : 0.52); let fz = q.z + 0.35 * d; if (v && fz * d < C.nvz + 0.22) fz = (C.nvz + 0.22) * d; if (Math.abs(fz - q.z) > 1.0) continue; if (fz * d < 0.55) fz = 0.55 * d;
        const run = Math.hypot(fx - me.x, fz - me.z), slack = q.t - (who || this.auto ? this.level.react : 0.12) - Math.max(0, run - 0.3) / (me.speed * 0.9); if (slack < 0) continue;
        const c = Math.abs(q.y - (v ? 1.15 : 0.8)) * 0.9 + run * 0.16 + (who === 0 && this.prefer ? (side === this.prefer ? 0 : 0.9) : side < 0 ? 0.12 : 0) + (v ? (Math.abs(fz) < 3.4 ? -0.35 : 0.5) : 0) + q.t * 0.12 + (slack < 0.08 ? 0.3 : 0);
        if (c < cost) { cost = c; best = { at: this.time + q.t, x: q.x, y: q.y, z: q.z, side, fx, fz, volley: v }; }
      }
    }
    me.plan = best;
    if (who === 1 && best) { me.swing = { at: best.at, side: best.side }; }
    if (who === 0) this.emit('plan', { plan: best, out: bad && !into });
  }
  leave(who, land) { if (!land) return true; const over = Math.max(Math.abs(land.x) - C.hw, Math.abs(land.z) - C.hl); return who === 0 ? over > 0.05 : over > 0.55 - this.level.smart * 0.5; }

  choose(who) {        // what the computer plays
    const me = this.p[who], foe = this.p[1 - who], b = this.ball, L = this.level, r = this.rnd, near = Math.abs(me.z) < 3.6, d = me.dir;
    let aim = r() < L.smart ? (foe.x > 0 ? -0.75 : 0.75) : (r() * 2 - 1) * 0.6, S, brush = r() < 0.3 ? 1 : r() < 0.2 ? 2 : 0;
    if (this.hits === 0) return { S: 0.35 + r() * 0.45, brush: 0, aim: (r() * 2 - 1) * 0.6 };
    if (b.y > 1.45 && Math.abs(b.z) < 4.5) S = 0.6 + 0.4 * L.smart; else if (near) S = b.y > 0.7 && r() < L.drive ? 0.55 + 0.3 * L.smart : 0.2; else if (this.hits === 1) S = 0.6; else S = r() < L.drive + 0.25 ? 0.7 : 0.24;
    return { S, brush: S < 0.34 ? 0 : brush, aim };
  }

  end(winner, why) {
    if (this.state === 'over') return; this.state = 'over'; this.wait = 2.1; let side = false;
    if (this.kind === 'match') { if (winner === this.server) this.score[winner]++; else { this.server = winner; side = true; } const [a, b] = this.score; if (Math.max(a, b) >= 11 && Math.abs(a - b) >= 2) this.winner = a > b ? 0 : 1; }
    else { this.streak = winner === 0 ? this.streak + 1 : 0; this.best = Math.max(this.best, this.streak); }
    this.emit('point', { winner, why, side });
  }
  bounce() {
    const b = this.ball, d = this.p[this.by].dir, foe = 1 - this.by; this.bounces++; this.emit('floor', { x: b.x, z: b.z, n: this.bounces, v: Math.abs(b.vy) }); if (this.state !== 'rally') return;
    if (this.bounces === 2) return this.end(this.by, foe ? '對手沒接到' : '二次彈地');
    if (b.z * d > 0) return this.end(foe, '沒過網');
    if (Math.abs(b.x) > C.hw || Math.abs(b.z) > C.hl) return this.end(foe, '出界');
    if (this.hits === 1) { if (Math.abs(b.z) <= C.nvz) return this.end(foe, '發球落在廚房區'); if (b.x * -this.sx < 0) return this.end(foe, '發球沒進對角區'); }
  }

  step() {
    this.time += DT; const t = this.time, [me, foe] = this.p; this.wait -= DT;
    if (this.state === 'ready') {
      const s = this.server; for (const p of this.p) { const x = p.i === s ? this.sx * 0.95 : -this.sx * 1.5; p.go(x, (p.i === s ? 7.05 : 7.2) * p.dir, DT); }
      Object.assign(this.ball, ball(), this.spot); if (s === 1 && this.wait < 0) this.drop();
    } else {
      const h = step(this.ball);
      if (h === 'net') { this.emit('net'); this.touched = true; if (this.state === 'rally') this.think(1 - this.by); } if (h === 'floor') this.bounce();
      if (this.state === 'drop') {
        const a = t - this.dropAt; if (this.server === 1) { if (!foe.swing) foe.swing = { at: this.dropAt + 0.72, side: 1 }; if (t >= foe.swing.at) this.hit(1, this.choose(1), 0); }
        else if (a > 2) { this.state = 'ready'; this.wait = 0.5; this.emit('ready', { server: 0, again: true }); }
      }
      for (const p of this.p) {
        const pl = p.plan;
        if (this.state === 'rally' && pl && this.by !== p.i) p.go(pl.fx, pl.fz, DT);
        else if (this.state === 'rally' && this.by === p.i || this.state === 'over') { const home = p.i === 0 && this.where !== 'auto' && this.hits >= 3 ? this.where : p.home; p.go(this.ball.x * 0.35, (home === 'net' ? C.nvz + 0.4 : 7) * p.dir, DT); }
        else if (this.state === 'drop') p.go(p.x, p.z, DT); else p.go(p.x, p.z, DT);
      }
      if (this.soon && t > this.soon.at + 0.06) { const miss = this.soon === me.plan && this.by === 1 && !this.pend && !this.out; this.soon = null; if (miss) this.whiff('early'); }
      if (this.pend && t >= this.pend.at) { const { shot, e } = this.pend; this.pend = null; if (this.state === 'rally' ? this.by === 1 : this.state === 'drop') this.hit(0, shot, e); }
      if (this.state === 'rally' && this.by === 0 && foe.plan && t >= foe.plan.at) this.hit(1, this.choose(1), 0);
      if (this.auto && this.state === 'rally' && this.by === 1 && me.plan && t >= me.plan.at) { me.swing = { at: t, side: me.plan.side }; this.hit(0, this.choose(0), 0); }
      if (this.state === 'over' && this.wait < 0) { if (this.winner >= 0) { this.state = 'done'; this.emit('done', { winner: this.winner }); } else this.point(); }
    }
  }
}
