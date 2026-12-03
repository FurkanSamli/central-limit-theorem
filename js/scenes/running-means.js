// Step 4: running means of 400 students (law of large numbers) and a draggable slice (CLT).
import { card, circle, ctx, cv, DPR, fmtTick, H, line, rr, ticksFor, txt, W } from '../core/canvas.js';
import { binSpec, DISTS } from '../core/distributions.js';
import { clamp, dnorm, fmtInt, fmtPct, RM } from '../core/math.js';
import { C } from '../core/theme.js';
import { $, click, fillMachineSeg, pp, seg } from '../ui.js';

const LL = { di:0, P:400, N:1000, means:null, nCur:1, t:0, play:false, k:30, layer:document.createElement('canvas'), ptr:0, idx:[], gk:'', drag:false, showF:true, dur:9 };
LL.lctx = LL.layer.getContext('2d');
function lGen() {
  const d = DISTS[LL.di], P = LL.P, N = LL.N, a = new Float32Array(P * N);
  for (let p = 0; p < P; p++) { let s = 0; for (let i = 0; i < N; i++) { s += d.sample(); a[p * N + i] = s / (i + 1); } }
  LL.means = a; LL.t = 0; LL.nCur = RM ? N : 1; LL.gk = '';
}
function lGeo() {
  const sw = clamp(W * 0.24, 120, 300);
  const plot = { x: 58, y: 34, w: Math.max(100, W - 58 - sw - 50), h: Math.max(80, H - 34 - 62) };
  const side = { x: plot.x + plot.w + 40, y: plot.y, w: sw - 16, h: plot.h };
  return { plot, side };
}
function lMaps(g) {
  const d = DISTS[LL.di], lnN = Math.log(LL.N), pl = g.plot, y0 = d.lr[0], y1 = d.lr[1];
  return { X: n => pl.x + Math.log(n) / lnN * pl.w, iX: x => Math.exp(clamp((x - pl.x) / pl.w, 0, 1) * lnN), Y: v => pl.y + pl.h - (v - y0) / (y1 - y0) * pl.h, y0, y1 };
}
function lPrep(g) {
  const key = W + 'x' + H + 'x' + DPR + 'x' + LL.di;
  if (key === LL.gk) return;
  LL.gk = key;
  LL.layer.width = cv.width; LL.layer.height = cv.height;
  LL.lctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  LL.ptr = 0;
  const mp = lMaps(g), idx = [];
  let last = -1;
  for (let i = 0; i < LL.N; i++) { const px = Math.floor(mp.X(i + 1) * 1.5); if (px !== last || i === LL.N - 1) { idx.push(i); last = px; } }
  LL.idx = idx;
}
function lExtend(g) {
  const L = LL.lctx, idx = LL.idx, N = LL.N, P = LL.P, a = LL.means, mp = lMaps(g);
  let end = LL.ptr;
  while (end + 1 < idx.length && idx[end + 1] <= LL.nCur - 1) end++;
  if (end === LL.ptr) return;
  L.save(); L.beginPath(); L.rect(g.plot.x, g.plot.y, g.plot.w, g.plot.h); L.clip();
  L.strokeStyle = C.d(0.07); L.lineWidth = 1; L.lineJoin = 'round';
  const xs = [];
  for (let q = LL.ptr; q <= end; q++) xs.push(mp.X(idx[q] + 1));
  for (let p = 1; p < P; p++) {
    const o = p * N;
    L.beginPath(); L.moveTo(xs[0], mp.Y(a[o + idx[LL.ptr]]));
    for (let q = LL.ptr + 1; q <= end; q++) L.lineTo(xs[q - LL.ptr], mp.Y(a[o + idx[q]]));
    L.stroke();
  }
  L.restore();
  LL.ptr = end;
}
let lSyncPlay = () => {};
function lUpdate(dt) {
  if (!LL.means) lGen();
  if (LL.play && LL.nCur < LL.N) {
    LL.t += dt;
    LL.nCur = Math.min(LL.N, Math.exp(LL.t * Math.log(LL.N) / LL.dur));
    if (LL.nCur >= LL.N) { LL.play = false; lSyncPlay(); }
  }
}
function lDraw() {
  if (!LL.means) lGen();
  const d = DISTS[LL.di], g = lGeo(), mp = lMaps(g), pl = g.plot, sd = g.side;
  lPrep(g); lExtend(g);
  // y grid
  const yt = ticksFor(mp.y0, mp.y1, pl.h, 48);
  ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
  for (const v of yt) { const y = mp.Y(v); if (y < pl.y - 1 || y > pl.y + pl.h + 1) continue; line(pl.x, y, pl.x + pl.w, y); txt(fmtTick(v), pl.x - 10, y, { size: 13, c: C.mute, a: 'right', b: 'middle' }); }
  // x axis (log)
  ctx.strokeStyle = C.line; line(pl.x, pl.y + pl.h + 0.5, pl.x + pl.w, pl.y + pl.h + 0.5);
  for (const n of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]) {
    const x = mp.X(n), major = n === 1 || n === 10 || n === 100 || n === 1000;
    ctx.fillStyle = C.mute; ctx.fillRect(Math.round(x), pl.y + pl.h, 1, major ? 6 : 3);
    if (major || pl.w > 520) txt(String(n), x, pl.y + pl.h + 9, { size: major ? 13 : 12, c: major ? C.mute : C.dim, a: 'center', b: 'top' });
  }
  txt('number of repetitions n (log scale)', pl.x + pl.w, pl.y + pl.h + 44, { size: 13, c: C.dim, a: 'right' });
  // funnel band
  const nTop = Math.max(1, LL.nCur);
  if (LL.showF) {
    ctx.save(); ctx.beginPath(); ctx.rect(pl.x, pl.y, pl.w, pl.h); ctx.clip();
    ctx.beginPath();
    const K = 160;
    for (let i = 0; i <= K; i++) { const n = Math.exp(i / K * Math.log(LL.N)); const y = mp.Y(d.mu + 2 * d.s / Math.sqrt(n)); if (i) ctx.lineTo(mp.X(n), y); else ctx.moveTo(mp.X(n), y); }
    for (let i = K; i >= 0; i--) { const n = Math.exp(i / K * Math.log(LL.N)); ctx.lineTo(mp.X(n), mp.Y(d.mu - 2 * d.s / Math.sqrt(n))); }
    ctx.closePath(); ctx.fillStyle = C.n(0.07); ctx.fill();
    ctx.restore();
  }
  ctx.drawImage(LL.layer, 0, 0, W, H);
  if (LL.showF) {
    ctx.save(); ctx.beginPath(); ctx.rect(pl.x, pl.y, pl.w, pl.h); ctx.clip();
    ctx.strokeStyle = C.norm; ctx.lineWidth = 1.8; ctx.setLineDash([6, 5]);
    for (const sg of [1, -1]) { ctx.beginPath(); for (let i = 0; i <= 160; i++) { const n = Math.exp(i / 160 * Math.log(LL.N)); const y = mp.Y(d.mu + sg * 2 * d.s / Math.sqrt(n)); if (i) ctx.lineTo(mp.X(n), y); else ctx.moveTo(mp.X(n), y); } ctx.stroke(); }
    ctx.setLineDash([]); ctx.restore();
    txt('μ ± 2σ/√n', pl.x + pl.w - 4, mp.Y(d.mu + 2 * d.s / Math.sqrt(LL.N)) - 10, { size: 14, w: 700, c: C.norm, a: 'right', halo: true });
  }
  // mu
  ctx.save(); ctx.strokeStyle = C.k(0.4); ctx.setLineDash([4, 5]); ctx.lineWidth = 1.2; line(pl.x, mp.Y(d.mu), pl.x + pl.w, mp.Y(d.mu)); ctx.restore();
  // highlighted student
  ctx.save(); ctx.beginPath(); ctx.rect(pl.x, pl.y, pl.w, pl.h); ctx.clip();
  ctx.beginPath(); ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8; ctx.lineJoin = 'round';
  for (let q = 0; q < LL.idx.length && LL.idx[q] <= nTop - 1; q++) { const i = LL.idx[q], x = mp.X(i + 1), y = mp.Y(LL.means[i]); if (q) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
  ctx.stroke(); ctx.restore();
  const iLast = Math.max(0, Math.floor(nTop) - 1);
  circle(mp.X(iLast + 1), mp.Y(LL.means[iLast]), 4); ctx.fillStyle = C.ink; ctx.fill();
  txt('n = ' + fmtInt(Math.floor(nTop)), pl.x + 6, pl.y - 14, { size: 15, w: 700, c: C.ink });
  txt('μ = ' + d.muS, pl.x + 70 + 40, pl.y - 14, { size: 15, w: 700, c: C.ink });
  // slice
  const kk = clamp(Math.round(LL.k), 1, Math.max(1, Math.floor(nTop)));
  const xs = mp.X(kk), s = d.s / Math.sqrt(kk);
  let z0 = d.mu - 4 * s, z1 = d.mu + 4 * s;
  if (z1 - z0 > mp.y1 - mp.y0) { z0 = mp.y0; z1 = mp.y1; }
  const P = LL.P, vals = new Float64Array(P);
  let sum = 0, inside = 0;
  for (let p = 0; p < P; p++) { const v = LL.means[p * LL.N + kk - 1]; vals[p] = v; sum += v; if (Math.abs(v - d.mu) <= 2 * s) inside++; }
  const mean = sum / P; let ss = 0; for (let p = 0; p < P; p++) ss += (vals[p] - mean) * (vals[p] - mean);
  const sdv = Math.sqrt(ss / (P - 1));
  // zoom connector
  ctx.beginPath(); ctx.moveTo(xs, mp.Y(z1)); ctx.lineTo(sd.x, sd.y); ctx.lineTo(sd.x, sd.y + sd.h); ctx.lineTo(xs, mp.Y(z0)); ctx.closePath();
  ctx.fillStyle = C.d(0.05); ctx.fill();
  ctx.strokeStyle = C.d(0.25); ctx.lineWidth = 1; line(xs, mp.Y(z1), sd.x, sd.y); line(xs, mp.Y(z0), sd.x, sd.y + sd.h);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2; line(xs, pl.y, xs, pl.y + pl.h);
  ctx.strokeStyle = C.data; ctx.lineWidth = 4; line(xs, mp.Y(z1), xs, mp.Y(z0));
  rr(xs - 9, pl.y - 6, 18, 12, 6); ctx.fillStyle = C.ink; ctx.fill();
  // side histogram
  card(sd.x, sd.y, sd.w, sd.h);
  const Y2 = v => sd.y + sd.h - (v - z0) / (z1 - z0) * sd.h;
  const spc = binSpec(d, kk, z0, z1, 26), hist = new Float64Array(spc.nb);
  for (let p = 0; p < P; p++) { const i = spc.idx(vals[p] * kk); if (i >= 0 && i < spc.nb) hist[i]++; }
  let dmax = dnorm(0, 0, s);
  for (let i = 0; i < spc.nb; i++) dmax = Math.max(dmax, hist[i] / (P * spc.w));
  dmax *= 1.12;
  ctx.save(); ctx.beginPath(); ctx.rect(sd.x, sd.y, sd.w, sd.h); ctx.clip();
  for (let i = 0; i < spc.nb; i++) {
    if (!hist[i]) continue;
    const c = spc.center(i), ya = Y2(c + spc.w / 2), yb = Y2(c - spc.w / 2), len = hist[i] / (P * spc.w) / dmax * (sd.w - 8);
    const gp = (yb - ya) > 6 ? 1 : 0;
    ctx.fillStyle = C.dataA; ctx.fillRect(sd.x + 2, ya + gp, len, yb - ya - 2 * gp);
  }
  ctx.beginPath();
  for (let i = 0; i <= 120; i++) { const v = z0 + (z1 - z0) * i / 120, x = sd.x + 2 + dnorm(v, d.mu, s) / dmax * (sd.w - 8), y = Y2(v); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
  ctx.strokeStyle = C.norm; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = C.k(0.4); ctx.setLineDash([4, 5]); line(sd.x, Y2(d.mu), sd.x + sd.w, Y2(d.mu)); ctx.setLineDash([]);
  ctx.restore();
  txt('slice at n = ' + kk, sd.x, sd.y - 14, { size: 15, w: 700 });
  const fs = sd.w < 170 ? 11 : 13;
  txt(sd.w < 170 ? 'sd ' + sdv.toFixed(2) + ' · σ/√n ' + s.toFixed(2) : 'sd ' + sdv.toFixed(3) + '  vs  σ/√n ' + s.toFixed(3), sd.x, sd.y + sd.h + 22, { size: fs, c: C.mute });
  txt('inside funnel: ' + fmtPct(inside / P), sd.x, sd.y + sd.h + 41, { size: fs, c: C.mute });
}
function lSetK(k) { LL.k = clamp(Math.round(k), 1, LL.N); const el = $('l-k'); el.value = String(Math.round(Math.log(LL.k) / Math.log(LL.N) * 1000)); $('l-k-o').textContent = 'n = ' + LL.k; }

export const runningScene = {
  hash: 'running',
  pause() { LL.play = false; lSyncPlay(); },
  init() {
    fillMachineSeg('l-m');
    lSyncPlay = pp('l-play', () => LL.play, v => { LL.play = v; if (v && LL.nCur >= LL.N) lGen(); });
    seg('l-m', v => { LL.di = +v; lGen(); LL.play = false; lSyncPlay(); });
    click('l-restart', () => { lGen(); LL.play = false; lSyncPlay(); });
    $('l-k').addEventListener('input', e => { const k = Math.round(Math.exp(+e.target.value / 1000 * Math.log(LL.N))); LL.k = clamp(k, 1, LL.N); $('l-k-o').textContent = 'n = ' + LL.k; });
    lSetK(30);
  },
  update: lUpdate, draw: lDraw,
  toggle() { LL.play = !LL.play; if (LL.play && LL.nCur >= LL.N) lGen(); lSyncPlay(); },
  reset() { lGen(); LL.play = false; lSyncPlay(); },
  onTheme() { LL.gk = ''; },
  // drag the slice along the n axis
  pointerDown(x) { const g = lGeo(); if (x < g.plot.x - 10 || x > g.plot.x + g.plot.w + 10) return false; LL.drag = true; lSetK(lMaps(g).iX(x)); return true; },
  pointerMove(x) { const g = lGeo(); if (LL.drag) lSetK(lMaps(g).iX(x)); return (x >= g.plot.x - 10 && x <= g.plot.x + g.plot.w + 10) ? 'ew-resize' : 'default'; },
  pointerUp() { LL.drag = false; }
};
