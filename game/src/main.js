import * as T from 'three'; import { Game, LEVELS, EARLY, LATE } from './game.js'; import { DT, C, R, clamp, lerp } from './physics.js';
import { makeScene } from './scene.js'; import { Person } from './person.js'; import { Sound } from './audio.js'; import { Phone } from './phone.js';
const $ = s => document.querySelector(s), W = makeScene($('#c')), snd = new Sound(), { cam } = W;
const people = [new Person(W.s, 0xf2f4f5, 0x22314a, 0xd9a07a, 0x2a1d16, 0xd8382f, 0xd8382f), new Person(W.s, 0xf0b429, 0x24282d, 0xb97f56, 0x15110f, 0x2b7de0, 0x24282d)];
let mode = 'menu', level = 0, resume = 0, trail = [], shake = 0, slow = 1, ended = [null, null], missed = null;
const say = (big, small = '', cls = '') => { const m = $('#msg'); m.className = 'show ' + cls; m.innerHTML = `<b></b><span></span>`; m.firstChild.textContent = big; m.lastChild.textContent = small; say.until = game.time + 1.7; }, hint = t => { const h = $('#hint'); h.textContent = t; h.hidden = !t; };
const viaPhone = () => phone.live;
function emit(t, d) {
  if (t === 'hit') {
    if (game.hits > 1) hint('');
    const k = d.speed / 18; snd.play('hit', 0.45 + 0.5 * Math.min(1, k), 0.94 + 0.12 * Math.min(1, k) + (d.who ? 0.05 : 0)); ended[d.who] = { t: game.time, side: game.p[d.who].swing ? game.p[d.who].swing.side : 1, at: { x: game.ball.x, y: game.ball.y, z: game.ball.z } }; trail = [];
    if (d.who === 0) { phone.send({ t: 'hit', s: Math.min(1, 0.3 + k * 0.7) }); if (d.src) phone.learn(d.src); missed = null; const q = d.serve ? '' : Math.abs(d.e) < 0.09 ? ' · 時機漂亮' : d.e < 0 ? ' · 偏早' : ' · 偏晚'; $('#shot').textContent = `${d.serve ? '' : d.side > 0 ? '正拍' : '反拍'}${d.kind}${d.brush === 1 ? '（上旋）' : d.brush === 2 ? '（下旋）' : ''} ${Math.round(d.speed * 3.6)} km/h${q}`; if (!viaPhone() && navigator.vibrate) try { navigator.vibrate(15); } catch { } if (d.kind === '殺球') shake = 0.05; }
  } else if (t === 'floor') snd.play('floor', clamp(d.v / 7, 0.08, 0.6)); else if (t === 'net') snd.play('net', 0.5);
  else if (t === 'whiff') { missed = { t: game.time, x: d.x, y: d.y, z: d.z }; $('#shot').textContent = { early: '揮空：太早了', late: '揮空：太晚了', far: '揮空：球太遠' }[d.why]; $('#edge').className = ''; void $('#edge').offsetWidth; $('#edge').className = 'on'; snd.play('miss', 0.8); phone.send({ t: 'miss' }); if (!viaPhone() && navigator.vibrate) try { navigator.vibrate([40, 50, 40]); } catch { } }
  else if (t === 'plan') { game.tip = d.out ? '會出界，可以放掉' : ''; }
  else if (t === 'ready') { hint(d.server === 0 ? (d.again ? '再來一次：' : '換你發球：') + (viaPhone() ? '按手機的「放球」，球彈起來時揮拍' : '點一下放球，球彈起來時往上滑') : game.kind === 'drill' ? '圓圈縮小變綠時' + (viaPhone() ? '揮拍' : '往上滑') + '。藍色先等球落地，桃紅色直接截擊' : '對手發球，先等球落地'); score(); }
  else if (t === 'point') {
    snd.play(d.winner ? 'bad' : 'good', 0.5); hint(''); score();
    if (game.kind === 'drill') say(d.winner ? d.why : '好球！', `連續 ${game.streak} 球`, d.winner ? 'lose' : 'win'); else say(d.side ? '換發球' : d.winner ? '對手得分' : '你得分！', d.why, d.winner ? 'lose' : 'win');
  } else if (t === 'done') { mode = 'done'; $('#menu').hidden = false; $('#title').textContent = d.winner ? '這局輸了' : '你贏了！'; $('#sub').textContent = `${game.score[0]} 比 ${game.score[1]}`; document.body.classList.remove('play'); }
}
const game = new Game(() => {});
const phone = new Phone({
  live(on) { if (on) { if (mode === 'play') hint(''); } else if (mode === 'play') pause(); },
  swing(...a) { if (mode === 'play' && resume <= 0) game.swing(...a); },
  button(b) { if (b === 'pause') mode === 'pause' ? go() : pause(); else if (b === 'where') where(); else if (b === 'toss') { if (mode === 'play') { if (resume <= 0) game.drop(); } else if (mode === 'pause') go(); else if (mode === 'done') start('match'); } },
});
function score() {
  const [a, b] = game.score, s = game.server; $('#score').hidden = game.kind !== 'match'; $('#s0').textContent = a; $('#s1').textContent = b; $('#d0').className = s === 0 ? 'on' : ''; $('#d1').className = s === 1 ? 'on' : ''; $('#n1').textContent = '對手（' + game.level.name + '）'; $('#streak').hidden = game.kind === 'match'; $('#streak').textContent = `連續 ${game.streak} 球　最佳 ${game.best}`;
}
function where() { const o = ['auto', 'net', 'back']; game.where = o[(o.indexOf(game.where) + 1) % 3]; $('#where').textContent = '站位：' + { auto: '自動', net: '上網', back: '後場' }[game.where]; }
function start(kind) { snd.start(); mode = 'play'; resume = 0; missed = null; ended = [null, null]; game.reset(kind, LEVELS[level]); people.forEach(p => { p.first = true; }); $('#menu').hidden = true; $('#shot').textContent = ''; $('#resume').hidden = true; document.body.classList.add('play'); score(); }
function pause() { if (mode !== 'play') return; mode = 'pause'; $('#menu').hidden = false; $('#title').textContent = '暫停'; $('#sub').textContent = ''; $('#resume').hidden = false; document.body.classList.remove('play'); }
function go() { if (mode !== 'pause') return; snd.start(); mode = 'play'; resume = 0.8; $('#menu').hidden = true; document.body.classList.add('play'); }
$('#match').onclick = () => start('match'); $('#drill').onclick = () => start('drill'); $('#resume').onclick = go; $('#where').onclick = where; $('#pause').onclick = pause;
document.querySelectorAll('#lv button').forEach((b, i) => { b.onclick = () => { level = i; document.querySelectorAll('#lv button').forEach((x, j) => x.setAttribute('aria-pressed', i === j)); }; });
addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('keydown', e => { if (e.code === 'Space') { e.preventDefault(); if (mode === 'play') game.drop(); else if (mode === 'pause') go(); } if (e.code === 'Escape') mode === 'pause' ? go() : pause(); });
// a finger or the mouse: tap lets the ball go, a flick is a swing. Up is flat or topspin, down is a slice
let sw = null; const cv = $('#c');
cv.addEventListener('pointerdown', e => { if (mode !== 'play') return; snd.start(); sw = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId, best: 0 }; try { cv.setPointerCapture(e.pointerId); } catch { } });
cv.addEventListener('pointermove', e => { if (!sw || sw.done || e.pointerId !== sw.id) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y, d = Math.hypot(dx, dy), t = e.timeStamp - sw.t; if (t > 350) { sw.x = e.clientX; sw.y = e.clientY; sw.t = e.timeStamp; return; } if (d > innerHeight * 0.085) { sw.done = true; const v = d / Math.max(12, t) * 1000 / innerHeight; game.swing(clamp((v - 0.35) / 3.2, 0.08, 1), dy > 0 && Math.abs(dy) > Math.abs(dx) * 0.6 ? 2 : v > 1.6 ? 1 : 0, clamp(dx / (Math.abs(dy) + 1) * 1.1, -1, 1)); } });
cv.addEventListener('pointerup', () => { if (sw && !sw.done) game.drop(); sw = null; }); cv.addEventListener('pointercancel', () => { sw = null; });

const cp = new T.Vector3(0, 3, 11), ct = new T.Vector3(0, 0.6, -1), o3 = new T.Object3D();
function camera(dt) {
  const tall = innerWidth < innerHeight, k = 1 - Math.exp(-dt * 3.2);
  if (mode === 'menu') { const a = performance.now() / 9000; ct.lerp(new T.Vector3(tall ? 0 : -1.6, tall ? 2.2 : 0.8, 0), k); cp.lerp(new T.Vector3(Math.sin(a) * 4 + 5, 3.4, 11), k); }
  else { const p = game.p[0], z = Math.max(p.z, 3.4), near = clamp((5.5 - p.z) / 2.5, 0, 1); cp.lerp(new T.Vector3(p.x * (tall ? 0.95 : 0.6) - near * (tall ? 0.7 : 1.15), (tall ? 3.5 : 2.75) + near * 0.75, z + (tall ? 4.6 : 3.7)), k); ct.lerp(new T.Vector3(p.x * (tall ? 0.72 : 0.35) + game.ball.x * 0.12, tall ? 0.5 : 0.75, -1.4), k); }
  cam.position.copy(cp); if (shake > 0) { cam.position.y += (Math.random() - 0.5) * shake; shake -= dt * 0.25; } cam.lookAt(ct); const f = tall ? 60 : 46; if (cam.fov !== f) { cam.fov = f; cam.updateProjectionMatrix(); }
}
function size() { const w = innerWidth, h = innerHeight; W.gl.setPixelRatio(Math.min(devicePixelRatio, 2) * slow); W.gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); } addEventListener('resize', size); size();
function draw(dt) {
  const b = game.ball, B = W.ball, t = game.time; B.position.set(b.x, b.y, b.z); B.rotation.x += b.wx * dt * 0.4; B.rotation.z += b.wz * dt * 0.4;
  if (game.state === 'rally' || game.state === 'over') trail.unshift([b.x, b.y, b.z]); else trail = []; trail.length = Math.min(trail.length, W.N); for (let i = 0; i < W.N; i++) { const q = trail[i]; if (q) { o3.position.set(...q); o3.scale.setScalar(1 - i / W.N); } else { o3.position.set(0, -5, 0); o3.scale.setScalar(0.001); } o3.updateMatrix(); W.trail.setMatrixAt(i, o3.matrix); } W.trail.instanceMatrix.needsUpdate = true;
  game.p.forEach((p, i) => {
    let tc = null, side = 1, at = game.ball; const last = ended[i], pl = p.plan; if (p.swing && p.swing.at < t - 1.5) p.swing = null;
    if (last && t - last.t < 0.72) { tc = last.t - t; side = last.side; at = last.at; if (pl && pl.at - t < 0.55 && t - last.t > 0.3) { tc = pl.at - t; side = pl.side; at = pl; } }
    else if (game.state === 'rally' && pl && game.by !== i && pl.at - t < 0.9) { tc = Math.max(pl.at - t, i === 0 && !game.pend ? 0.14 : 0); side = pl.side; at = pl; }
    else if (game.state === 'drop' && game.server === i) { const e = game.pend || i && p.swing, base = { x: p.x + 0.42 * p.dir, y: 0.55, z: p.z - 0.45 * p.dir }; tc = e ? Math.max(0, e.at - t) : 0.2; if (tc > 0.2) tc = 0.2; at = tc < 0.13 ? { x: b.x, y: b.y, z: b.z } : base; }
    people[i].update(p, dt, tc, side, at, game.state === 'ready' && game.server === i ? game.spot : null);
  });
  // help for the player
  const pl = game.p[0].plan, on = mode === 'play' && game.state === 'rally' && game.by === 1; W.land.visible = on && !!game.land && game.bounces === 0; if (W.land.visible) { W.land.position.set(game.land.x, 0.012, game.land.z); W.land.material.color.set(game.out ? 0xff6a5a : 0xffffff); }
  // pink: take it out of the air. Blue: let it bounce first. Green, both: swing now
  const left = pl ? pl.at - t : 9, gone = missed ? t - missed.t : 9, ring = on && !!pl && left > -LATE && left < 1.3 && gone > 0.7, wait = ring && !pl.volley && game.bounces === 0, good = left < 0.22 && !wait;
  W.aim.visible = ring; W.shrink.visible = ring && !wait; for (const k in W.signs) W.signs[k].visible = false;
  if (ring) {
    for (const r of [W.aim, W.shrink]) { r.position.set(pl.x, pl.y, pl.z); r.quaternion.copy(cam.quaternion); r.material.color.set(good ? 0x5dff8a : wait ? 0x4d9bff : pl.volley ? 0xff2f8e : 0xffffff); }
    W.shrink.scale.setScalar(0.175 + Math.max(0, left) * 0.95); const m = W.signs[good ? 'now' : wait ? 'wait' : pl.volley ? 'volley' : 'now']; m.visible = good || wait || pl.volley; m.position.set(pl.x, pl.y + 0.36, pl.z);
  }
  W.miss.visible = gone < 0.7; if (W.miss.visible) { W.miss.position.set(missed.x, missed.y, missed.z); W.miss.quaternion.copy(cam.quaternion); W.miss.scale.setScalar(1.15 + 0.35 * Math.abs(Math.sin(gone * 14))); W.miss.material.opacity = Math.min(1, (0.7 - gone) * 5); }
  $('#tip').hidden = !(on && game.tip); if (on && game.tip) $('#tip').textContent = game.tip;
  if (say.until && t > say.until) { $('#msg').className = ''; say.until = 0; }
  phone.draw(true); W.gl.render(W.s, cam);
}
game.emit = (t, d) => { if (mode === 'menu') { if (t === 'hit') { ended[d.who] = { t: game.time, side: game.p[d.who].swing ? game.p[d.who].swing.side : 1, at: { x: game.ball.x, y: game.ball.y, z: game.ball.z } }; trail = []; } return; } if (window.__heard) window.__heard(t, d); emit(t, d); };
let last = 0, acc = 0, avg = 16; game.auto = true; game.demo = true; game.reset('match', LEVELS[2]); ended = [null, null];
function frame(ts) {
  const dt = clamp((ts - last) / 1000, 0, 0.05); last = ts; avg += (dt * 1000 - avg) * 0.02; if (avg > 26 && slow > 0.55 && ts > 4000) { slow *= 0.85; avg = 16; size(); }
  game.auto = mode === 'menu'; if (mode === 'menu') { if (game.state === 'ready' && game.server === 0 && game.wait < 0) game.drop(); if (game.state === 'drop' && game.server === 0 && game.time - game.dropAt > 0.66 && !game.pend) game.swing(0.5, 0, 0); $('#shot').textContent = ''; hint(''); $('#msg').className = ''; if (game.state === 'done') game.reset('match', LEVELS[2]); }
  game.show(mode === 'play' && phone.live ? phone.held : 0); if (resume > 0) resume -= dt; else if (mode === 'play' || mode === 'menu') { acc += dt; while (acc >= DT) { game.step(); acc -= DT; } } camera(dt); draw(dt); requestAnimationFrame(frame);
}
window.__pk = { game, phone, W, get mode() { return mode; }, start, where, fix() { slow = 1; size(); } }; requestAnimationFrame(frame);
