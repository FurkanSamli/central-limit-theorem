// Step 1: Galton board. Balls bounce left or right at each peg; the bins collect the sums.
import { circle, ctx, fmtTick, H, line, rr, txt, W } from '../core/canvas.js';
import { clamp, dnorm, easeIn, fmtInt, lerp, R } from '../core/math.js';
import { C } from '../core/theme.js';
import { $, click, pp, speedSlider, tog } from '../ui.js';

const G = { rows:12, p:0.5, speed:1, stream:false, showBin:false, showNorm:false, balls:[], counts:[], total:0, burst:0, acc:0, glow:new Map() };
function gReset() { G.balls.length = 0; G.counts = new Array(G.rows + 1).fill(0); G.total = 0; G.burst = 0; G.acc = 0; G.glow.clear(); }
gReset();
function gGeo() {
  const bottom = 46, mx = 18, n = G.rows, aw = W - 2 * mx;
  let top = 30;
  const fit = t => Math.min(aw / (n + 2.2), (H - t - bottom) * 0.6 / (n * 0.74 + 1.7), 72);
  let dx = fit(top);
  // the board frame reaches about 0.43*dx above the first peg; when it is wide enough to
  // run under the ball counter (phones), move it down so the counter sits above it
  if (W / 2 - (n / 2 + 1.1) * dx < 150) { top = 46 + 0.43 * dx; dx = fit(top); }
  const dy = dx * 0.74, cx = W / 2, y0 = top + dx * 1.35;
  const binTop = y0 + (n - 1) * dy + dy * 1.15;
  return { dx, dy, cx, y0, binTop, binBot: H - bottom, pegR: Math.max(1.8, dx * 0.08), ballR: Math.max(2.2, dx * 0.13) };
}
function binomPmf(n, p) { const a = new Array(n + 1); let c = 1; for (let k = 0; k <= n; k++) { a[k] = c * Math.pow(p, k) * Math.pow(1 - p, n - k); c = c * (n - k) / (k + 1); } return a; }
function gSpawn() {
  const js = [0];
  for (let r = 0; r < G.rows; r++) js.push(js[r] + (R() < G.p ? 1 : 0));
  G.balls.push({ js, seg:0, u:0, k:js[G.rows], sy:0, fd:0.1 });
}
function gContact(g, r, j) { return [g.cx + (j - r / 2) * g.dx, g.y0 + r * g.dy - g.pegR - g.ballR]; }
function gBallPos(g, b) {
  const n = G.rows, u = b.u;
  if (b.seg === 0) { const c = gContact(g, 0, 0); return [c[0], lerp(g.y0 - g.dy * 1.5, c[1], easeIn(u))]; }
  if (b.seg <= n) {
    const r = b.seg, a = gContact(g, r - 1, b.js[r - 1]);
    let xb, yb;
    if (r < n) { const c = gContact(g, r, b.js[r]); xb = c[0]; yb = c[1]; }
    else { xb = g.cx + (b.k - n / 2) * g.dx; yb = g.binTop - g.ballR; }
    const hop = g.dy * 0.42;
    return [lerp(a[0], xb, u), lerp(a[1], yb, u) - hop * 4 * u * (1 - u)];
  }
  return [g.cx + (b.k - n / 2) * g.dx, lerp(g.binTop - g.ballR, b.sy, easeIn(u))];
}
function gStack(g) {
  let mx = 0; for (const c of G.counts) mx = Math.max(mx, c); mx += 2;
  const bd = g.ballR * 2, cols = Math.max(1, Math.floor(g.dx * 0.92 / bd)), avail = g.binBot - g.binTop - 6, rowH = bd * 0.9;
  if (Math.ceil(mx / cols) * rowH <= avail) return { disc:true, cols, bd, rowH, ppb: rowH / cols };
  return { disc:false, ppb: avail / mx };
}
function gStackTop(g, st, k) {
  const c = G.counts[k];
  return st.disc ? g.binBot - (Math.floor(c / st.cols) + 0.5) * st.rowH : g.binBot - c * st.ppb - g.ballR;
}
function gFill(n) { for (let i = 0; i < n; i++) { let k = 0; for (let r = 0; r < G.rows; r++) if (R() < G.p) k++; G.counts[k]++; G.total++; } }
function gUpdate(dt) {
  const g = gGeo(), sp = G.speed;
  const rate = ((G.stream ? 15 : 0) + (G.burst > 0 ? 40 : 0)) * sp;
  if (rate > 0) G.acc += dt * rate; else G.acc = 0;
  while (G.acc >= 1) { G.acc -= 1; if (G.balls.length < 700) gSpawn(); if (G.burst > 0) G.burst--; }
  const st = gStack(g);
  for (let i = G.balls.length - 1; i >= 0; i--) {
    const b = G.balls[i];
    b.u += dt / (b.seg <= G.rows ? 0.13 / sp : b.fd);
    while (b.u >= 1) {
      b.u -= 1; b.seg++;
      if (b.seg >= 1 && b.seg <= G.rows) { const r = b.seg - 1; G.glow.set(r * 64 + b.js[r], 1); }
      if (b.seg === G.rows + 1) { b.sy = gStackTop(g, st, b.k); b.fd = Math.max(0.04, (0.06 + 0.25 * Math.max(0, b.sy - g.binTop) / H) / sp); }
      if (b.seg > G.rows + 1) { G.counts[b.k]++; G.total++; G.balls.splice(i, 1); break; }
    }
  }
  for (const [k, v] of G.glow) { const nv = v - dt * 5; if (nv <= 0) G.glow.delete(k); else G.glow.set(k, nv); }
}
function gDraw() {
  const g = gGeo(), n = G.rows, st = gStack(g);
  // board frame
  const fl = g.cx - (n / 2 + 1.1) * g.dx, ft = g.y0 - g.dy * 2.4;
  rr(fl, ft, (n + 2.2) * g.dx, g.binBot - ft + 2, 16); ctx.fillStyle = C.card; ctx.fill(); ctx.strokeStyle = C.cardEdge; ctx.lineWidth = 1; ctx.stroke();
  // funnel
  ctx.strokeStyle = C.mute; ctx.lineWidth = 2; ctx.lineCap = 'round';
  const fy = g.y0 - g.dy * 2.1;
  line(g.cx - g.dx * 1.3, fy, g.cx - g.dx * 0.34, g.y0 - g.dy * 0.8);
  line(g.cx + g.dx * 1.3, fy, g.cx + g.dx * 0.34, g.y0 - g.dy * 0.8);
  // pegs
  for (let r = 0; r < n; r++) for (let j = 0; j <= r; j++) {
    const gl = G.glow.get(r * 64 + j) || 0;
    circle(g.cx + (j - r / 2) * g.dx, g.y0 + r * g.dy, g.pegR + gl * 2.2);
    ctx.fillStyle = gl > 0 ? C.d((0.45 + gl * 0.55).toFixed(3)) : C.peg; ctx.fill();
  }
  // bins
  const left = g.cx - (n / 2 + 0.5) * g.dx;
  ctx.strokeStyle = C.line; ctx.lineWidth = 1;
  for (let k = 0; k <= n + 1; k++) { const x = left + k * g.dx; line(x, g.binTop, x, g.binBot); }
  line(left, g.binBot + 0.5, left + (n + 1) * g.dx, g.binBot + 0.5);
  // stacks
  ctx.fillStyle = C.data;
  for (let k = 0; k <= n; k++) {
    const c = G.counts[k], bl = left + k * g.dx;
    if (!c) continue;
    if (st.disc) {
      const x0 = bl + (g.dx - st.cols * st.bd) / 2;
      for (let i = 0; i < c; i++) { circle(x0 + ((i % st.cols) + 0.5) * st.bd, g.binBot - (Math.floor(i / st.cols) + 0.5) * st.rowH, st.bd * 0.45); ctx.fill(); }
    } else {
      const h = c * st.ppb;
      ctx.fillStyle = C.dataA; ctx.fillRect(bl + 2, g.binBot - h, g.dx - 4, h);
      ctx.fillStyle = C.data; ctx.fillRect(bl + 2, g.binBot - h, g.dx - 4, 2);
    }
  }
  // overlays
  if (G.total > 0 && G.showBin) {
    const pm = binomPmf(n, G.p);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5;
    for (let k = 0; k <= n; k++) { const y = g.binBot - G.total * pm[k] * st.ppb; if (y < g.binTop - 40) continue; const xc = left + (k + 0.5) * g.dx; line(xc - g.dx * 0.36, y, xc + g.dx * 0.36, y); }
  }
  if (G.total > 0 && G.showNorm) {
    const mu = n * G.p, sd = Math.sqrt(n * G.p * (1 - G.p));
    ctx.save(); ctx.beginPath(); ctx.rect(left - g.dx, g.binTop - 60, (n + 3) * g.dx, g.binBot - g.binTop + 60); ctx.clip();
    ctx.beginPath();
    for (let i = 0; i <= 240; i++) {
      const kc = -1 + (n + 2) * i / 240, x = g.cx + (kc - n / 2) * g.dx, y = g.binBot - G.total * dnorm(kc, mu, sd) * st.ppb;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.strokeStyle = C.norm; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
  }
  // bin labels: S_n = 2k - n
  const every = g.dx < 26 ? 2 : 1, fs = clamp(g.dx * 0.42, 11, 15);
  for (let k = 0; k <= n; k++) {
    if ((k - (n % 2 === 0 ? n / 2 : 0)) % every !== 0) continue;
    const v = 2 * k - n;
    txt(v > 0 ? '+' + v : fmtTick(v), left + (k + 0.5) * g.dx, g.binBot + 8, { size: fs, c: C.mute, a: 'center', b: 'top' });
  }
  txt('Sₙ', left - 10, g.binBot + 8, { size: fs, w: 700, c: C.mute, a: 'right', b: 'top' });
  // balls
  ctx.fillStyle = C.data;
  for (const b of G.balls) { const p = gBallPos(g, b); circle(p[0], p[1], g.ballR); ctx.fill(); }
  // counter
  txt(fmtInt(G.total) + ' balls', 18, 30, { size: 18, w: 700 });
  if (G.showNorm && G.total > 0) {
    const mu = n * G.p, v = n * G.p * (1 - G.p);
    txt((W < 640 ? 'N(' : 'N(np, np(1−p)) = N(') + (+mu.toFixed(2)) + ', ' + (+v.toFixed(2)) + ')', W - 18, 30, { size: 15, w: 700, c: C.norm, a: 'right' });
  }
}

export const galtonScene = {
  hash: 'galton',
  pause() { G.stream = false; this.sync(); },
  init() {
    this.sync = pp('g-stream', () => G.stream, v => { G.stream = v; });
    click('g-fill', () => gFill(500));
    click('g-reset', () => gReset());
    $('g-rows').addEventListener('input', e => { G.rows = +e.target.value; $('g-rows-o').textContent = G.rows; gReset(); });
    tog('g-norm', false, v => { G.showNorm = v; }, ['Hide normal curve', 'Show normal curve']);
    speedSlider('g-sp', () => 32, v => { G.speed = v; });
  },
  update: gUpdate, draw: gDraw,
  toggle() { G.stream = !G.stream; this.sync(); },
  reset: gReset
};
