// Step 3: draw n values, take the mean, repeat; the histogram of means becomes a bell.
import { card, circle, ctx, H, mapper, muMark, polyFn, rr, tw, txt, W, xAxis, xbar } from '../core/canvas.js';
import { binSpec, DISTS, fmtVal } from '../core/distributions.js';
import { clamp, dnorm, ease, fastTrials, fmtInt, lerp, R, sub, subSteps } from '../core/math.js';
import { C } from '../core/theme.js';
import { drawMachine, mIdle, mInstant, mStart, mUpdate, newMachine, valueLabel } from '../machines.js';
import { click, fillMachineSeg, seg, speedSlider, tog } from '../ui.js';

const A = { di:0, n:5, mode: 'pause', phase:'idle', t:0, tokens:[], vals:[], sum:0, spawned:0, spawnT:0,
            avg:null, hist:null, spec:null, N:0, mean:0, m2:0, showX:true, showN:false, ymax:1, flash:0, flashBin:-1,
            m:newMachine(DISTS[0]), geo:null, dropBin:-1, spd:1 };
function aReset() {
  const d = DISTS[A.di];
  if (A.m.d !== d) A.m = newMachine(d);
  A.spec = binSpec(d, A.n); A.hist = new Float64Array(A.spec.nb);
  A.N = 0; A.mean = 0; A.m2 = 0; A.tokens = []; A.vals = []; A.sum = 0; A.spawned = 0;
  A.phase = 'idle'; A.t = 0; A.avg = null; A.flash = 0; A.flashBin = -1; A.fastT = 0; A.fastAcc = 0;
  A.ymax = aTargetY();
}
function aTargetY() {
  const d = DISTS[A.di], s = d.s / Math.sqrt(A.n);
  let t = dnorm(0, 0, s) * 1.2, hm = 0;
  if (A.N >= 30 && A.hist) { for (let i = 0; i < A.hist.length; i++) hm = Math.max(hm, A.hist[i]); t = Math.max(t, hm / (A.N * A.spec.w) * 1.08); }
  if (A.showX) t = Math.max(t, (d.type === 'disc' ? Math.max(...d.p) : d.cap) * 1.08);
  return t;
}
function aGeo() {
  const pad = 18, tb = clamp(H * 0.36, 150, 300), ms = Math.max(90, Math.min(tb - 26, W * 0.26));
  const mb = { x: pad, y: pad, w: ms, h: ms };
  const tray = { x: pad + ms + 22, y: pad, w: Math.max(120, W - pad * 2 - ms - 22), h: tb };
  const statY = pad + tb + 14;
  const plot = { x: pad + 14, y: statY + 50, w: W - pad * 2 - 28, h: Math.max(60, H - (statY + 50) - 46) };
  return { mb, tray, plot, statY, mc: [mb.x + ms / 2, mb.y + ms / 2] };
}
function aSlot(i) {
  const T = A.geo.tray, n = A.n, cy = T.y + T.h * 0.42;
  if (n <= 10) {
    const gap = 10, pw = Math.min(84, (T.w - 28 - gap * (n - 1)) / n), ph = Math.min(46, T.h * 0.24, pw * 0.8);
    const tot = n * pw + (n - 1) * gap, x0 = T.x + (T.w - tot) / 2;
    return { x: x0 + i * (pw + gap) + pw / 2, y: cy, w: pw, h: ph, dot: false };
  }
  const avail = T.w - 28, cols = Math.min(n, Math.max(1, Math.floor(avail / 18))), cw = Math.min(22, avail / cols);
  const rows = Math.ceil(n / cols), r = clamp(cw * 0.34, 2.5, 7.5);
  const x0 = T.x + (T.w - cols * cw) / 2 + cw / 2, y0 = cy - (rows - 1) * cw / 2;
  return { x: x0 + (i % cols) * cw, y: y0 + Math.floor(i / cols) * cw, w: r, h: r, dot: true };
}
function aDur(d, v) { return d.id === 'die' ? 0.42 : d.id === 'show' ? 0.5 : d.id === 'spin' ? 0.6 : d.id === 'wait' ? 0.18 + Math.min(v, 3) * 0.22 : 0.15 + R() * 0.3; }
function aAddToken(v) { A.tokens.push({ v, i: A.vals.length, t: 0 }); A.vals.push(v); A.sum += v; }
function aStartTrial() { A.tokens = []; A.vals = []; A.sum = 0; A.spawned = 0; A.spawnT = 0; A.phase = 'draw'; A.t = 0; A.avg = null; }
function aRecord(sum, n) {
  const i = A.spec.idx(sum);
  if (i >= 0 && i < A.spec.nb) A.hist[i]++;
  const x = sum / n;
  A.N++; const dl = x - A.mean; A.mean += dl / A.N; A.m2 += dl * (x - A.mean);
  A.flash = 1; A.flashBin = i;
}
function aFast(dt) {
  const d = DISTS[A.di], k = fastTrials(A, dt);
  if (!k) return;
  let v = 0, s = 0;
  for (let t = 0; t < k; t++) { s = 0; for (let j = 0; j < A.n; j++) { v = d.sample(); s += v; } aRecord(s, A.n); }
  mInstant(A.m, v);
  A.tokens = []; A.vals = []; A.phase = 'idle'; A.avg = s / A.n;
}
function aUpdate(dt) {
  A.geo = aGeo();
  A.ymax += (aTargetY() - A.ymax) * Math.min(1, dt * 5);
  A.flash = Math.max(0, A.flash - dt * 1.6);
  if (A.mode === 'pause') { A.m.ampT = 0; mIdle(A.m, dt); return; }
  if (A.mode === 'fast') { A.m.ampT = 1; mUpdate(A.m, dt); aFast(dt); return; }
  subSteps(dt * A.spd, aStep);
}
// rough length of one animated trial at 1x, used to scale the speed slider
function aTrialTime() {
  const n = A.n, d = DISTS[A.di];
  const draws = n <= 6 ? n * ((d.id === 'wait' ? 0.5 : d.id === 'spin' ? 0.6 : 0.45) + 0.1) : n * Math.min(0.09, 1.8 / n) + 0.32;
  return draws + 0.7 + (n <= 8 ? 1.0 : 0.6) + 0.55 + 0.3;
}
// highest speed: a little faster than Fast mode (about 480 means per second)
const aMaxSpeed = () => 480 * aTrialTime();
function aStep(dt) {
  const d = DISTS[A.di];
  A.m.ampT = 1;
  mUpdate(A.m, dt);
  for (const tk of A.tokens) tk.t = Math.min(1, tk.t + dt / 0.32);
  if (A.phase === 'idle') aStartTrial();
  A.t += dt;
  if (A.phase === 'draw') {
    if (A.n <= 6) {
      if (!A.m.anim && A.spawned < A.n && A.t > 0.1 && (d.id !== 'pend' || A.m.amp > 0.97)) {
        const v = d.id === 'pend' ? null : d.sample();
        A.spawned++;
        mStart(A.m, v, aDur(d, v), val => { aAddToken(val); A.t = 0; });
      }
    } else {
      A.spawnT -= dt;
      while (A.spawnT <= 0 && A.spawned < A.n) { const v = d.sample(); A.spawned++; mInstant(A.m, v); aAddToken(v); A.spawnT += Math.min(0.09, 1.8 / A.n); }
    }
    if (A.vals.length === A.n && A.tokens.every(t => t.t >= 1)) { A.phase = 'merge'; A.t = 0; }
  } else if (A.phase === 'merge') {
    if (A.t >= 0.7) { A.phase = 'show'; A.t = 0; A.avg = A.sum / A.n; A.dropBin = A.spec.idx(A.sum); }
  } else if (A.phase === 'show') {
    if (A.t >= (A.n <= 8 ? 1.0 : 0.6)) { A.phase = 'drop'; A.t = 0; }
  } else if (A.phase === 'drop') {
    if (A.t >= 0.55) { aRecord(A.sum, A.n); A.phase = 'rest'; A.t = 0; }
  } else if (A.phase === 'rest') {
    if (A.t >= 0.3) { A.phase = 'idle'; if (A.mode === 'step') { A.mode = 'pause'; aSyncMode(); } }
  }
}
let aSyncMode = () => {};
// pixels per mean: square blocks while data are few, density scale once there are enough
function aUnit(N, extra) {
  const g = A.geo, d = DISTS[A.di], sp = A.spec, pb = g.plot;
  const binPx = sp.w / (d.range[1] - d.range[0]) * pb.w;
  let maxC = 0; for (let i = 0; i < A.hist.length; i++) maxC = Math.max(maxC, A.hist[i]); maxC += extra || 0;
  const dens = N ? pb.h / (A.ymax * N * sp.w) : Infinity;
  return Math.min(binPx * 0.9, dens, maxC ? pb.h * 0.94 / maxC : Infinity);
}
function aPill(x, y, w, h, label, strong, alpha) {
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  rr(x - w / 2, y - h / 2, w, h, h / 2);
  ctx.fillStyle = strong ? C.data : C.pill; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = strong ? C.data : C.d(0.6); ctx.stroke();
  const fs = Math.min(h * 0.46, w / Math.max(2.2, label.length * 0.62));
  txt(label, x, y + 1, { size: fs, w: 700, a: 'center', b: 'middle', c: strong ? C.onData : C.ink });
  ctx.globalAlpha = 1;
}
function aFormula(cx, y, size, alpha) {
  const d = DISTS[A.di], n = A.n, mean = A.sum / n;
  let body;
  if (n === 1) body = ' = ' + fmtVal(d, A.vals[0]) + ' / 1 = ' + mean.toFixed(2);
  else if (n <= 8) body = ' = (' + A.vals.map(v => fmtVal(d, v)).join(' + ') + ') / ' + n + ' = ' + mean.toFixed(2);
  else body = ' = (x₁ + x₂ + … + x' + sub(n) + ') / ' + n + ' = ' + mean.toFixed(2);
  let fs = size;
  const wx = () => tw('x', fs, 600) + tw(sub(n), fs * 0.66, 600) + 3;
  while (fs > 11 && wx() + tw(body, fs, 500) > A.geo.tray.w - 30) fs -= 1;
  if (wx() + tw(body, fs, 500) > A.geo.tray.w - 30) { body = ' = (sum of ' + n + ' draws) / ' + n + ' = ' + mean.toFixed(2); }
  const total = wx() + tw(body, fs, 500);
  ctx.globalAlpha = alpha;
  const w0 = xbar(cx - total / 2, y, fs, C.data, sub(n));
  txt(body, cx - total / 2 + w0 + 1, y, { size: fs, w: 500, c: C.ink });
  ctx.globalAlpha = 1;
}
function aDraw() {
  if (!A.geo) A.geo = aGeo();
  const d = DISTS[A.di], g = A.geo, T = g.tray, n = A.n;
  // machine
  drawMachine(A.m, g.mb);
  valueLabel(A.m, g.mb.x + g.mb.w / 2, g.mb.y + g.mb.h + 14, 18);
  // tray
  card(T.x, T.y, T.w, T.h);
  const wide = T.w > 420;
  txt((wide ? 'One trial: ' : '') + n + (n === 1 ? ' draw' : ' draws') + ' · ' + d.short, T.x + 16, T.y + 26, { size: wide ? 15 : 13, w: 700 });
  if (A.mode !== 'fast' && wide) txt('trial ' + fmtInt(A.N + (A.phase === 'idle' || A.phase === 'rest' ? 0 : 1)), T.x + T.w - 16, T.y + 26, { size: 14, c: C.dim, a: 'right' });
  const cxT = T.x + T.w / 2, cyT = T.y + T.h * 0.42;
  if (A.mode === 'fast') {
    txt('Fast mode: ' + fmtInt(A.N) + ' trials so far', cxT, cyT, { size: 18, w: 700, a: 'center', b: 'middle' });
    if (A.avg != null) {
      const s = 'latest mean = ' + A.avg.toFixed(2);
      txt(s, cxT, cyT + 34, { size: 15, c: C.data, a: 'center', b: 'middle' });
    }
  } else {
    const q = A.phase === 'merge' ? ease(Math.min(1, A.t / 0.7)) : 0;
    const showTokens = A.phase === 'draw' || A.phase === 'merge';
    if (showTokens) for (const tk of A.tokens) {
      const sl = aSlot(tk.i), e = ease(tk.t);
      let x = lerp(g.mc[0], sl.x, e), y = lerp(g.mc[1], sl.y, e) - Math.sin(Math.PI * tk.t) * 40;
      let alpha = 1;
      if (A.phase === 'merge') { x = lerp(sl.x, cxT, q); y = lerp(sl.y, cyT, q); alpha = 1 - clamp((q - 0.55) / 0.45, 0, 1); }
      if (sl.dot) { ctx.globalAlpha = alpha; circle(x, y, sl.w); ctx.fillStyle = C.data; ctx.fill(); ctx.globalAlpha = 1; }
      else aPill(x, y, sl.w, sl.h, fmtVal(d, tk.v), false, alpha);
    }
    if (A.phase === 'merge' && q > 0.5) aPill(cxT, cyT, 96, 46, (A.sum / n).toFixed(2), true, (q - 0.5) / 0.5);
    if (A.vals.length === n && (A.phase === 'show' || A.phase === 'drop' || A.phase === 'rest' || A.phase === 'idle' || A.phase === 'merge')) {
      const fa = A.phase === 'merge' ? clamp((q - 0.4) / 0.6, 0, 1) : A.phase === 'drop' ? 1 - 0.5 * clamp(A.t / 0.55, 0, 1) : (A.phase === 'show' ? 1 : 0.5);
      aFormula(cxT, T.y + T.h * 0.82, clamp(T.w / 34, 13, 22), fa);
    }
    if (A.phase === 'show') aPill(cxT, cyT, 96, 46, A.avg.toFixed(2), true, 1);
  }
  // stats row
  const s = d.s / Math.sqrt(n);
  if (A.N > 1) {
    const sd = Math.sqrt(A.m2 / (A.N - 1));
    const parts = [fmtInt(A.N) + ' means', 'their average ' + A.mean.toFixed(3) + '  (μ = ' + d.muS + ')', 'their sd ' + sd.toFixed(3) + '  (σ/√n = ' + s.toFixed(3) + ')'];
    const one = parts.join('    ');
    if (tw(one, 15, 500) < g.plot.w) txt(one, g.plot.x, g.statY + 20, { size: 15, c: C.mute });
    else { txt(parts[0] + '    ' + parts[1], g.plot.x, g.statY + 12, { size: 13, c: C.mute }); txt(parts[2], g.plot.x, g.statY + 30, { size: 13, c: C.mute }); }
  } else txt('The histogram of the means builds up below.', g.plot.x, g.statY + 20, { size: 15, c: C.dim });
  // plot
  const pb = g.plot, sp = A.spec, m = mapper(pb, d.range[0], d.range[1], 0, A.ymax);
  ctx.save(); ctx.beginPath(); ctx.rect(pb.x - 4, pb.y - 6, pb.w + 8, pb.h + 6); ctx.clip();
  if (A.N) {
    const unit = aUnit(A.N), base = m.Y(0);
    for (let i = 0; i < sp.nb; i++) {
      const c = A.hist[i]; if (!c) continue;
      const xc = sp.center(i), x0 = m.X(xc - sp.w / 2), x1 = m.X(xc + sp.w / 2), gp = (x1 - x0) > 7 ? 1 : 0;
      ctx.fillStyle = (A.flash > 0 && i === A.flashBin) ? C.data : C.dataA;
      if (unit >= 7) { for (let j = 0; j < c; j++) { rr(x0 + gp + 0.5, base - (j + 1) * unit + 1, x1 - x0 - 2 * gp - 1, unit - 2, 3); ctx.fill(); } }
      else ctx.fillRect(x0 + gp, base - c * unit, x1 - x0 - 2 * gp, c * unit);
    }
  }
  if (A.showX) {
    if (d.type === 'disc') {
      ctx.strokeStyle = C.k(0.45); ctx.lineWidth = 1.5;
      d.vals.forEach((v, k) => { const x0 = m.X(v - 0.5), x1 = m.X(v + 0.5); ctx.strokeRect(x0 + 1.5, m.Y(d.p[k]), x1 - x0 - 3, m.Y(0) - m.Y(d.p[k])); });
    } else polyFn(m, d.pdf, { c: C.k(0.45), lw: 1.5, cap: A.ymax * 1.05 });
  }
  if (A.showN) {
    polyFn(m, x => dnorm(x, d.mu, s), { c: C.norm, lw: 3 });
    const px = m.X(d.mu + s * 1.25), py = m.Y(dnorm(d.mu + s * 1.25, d.mu, s));
    txt('N(μ, σ²/n)', Math.min(px + 8, pb.x + pb.w - tw('N(μ, σ²/n)', 15, 700) - 4), Math.max(pb.y + 16, py), { size: 15, w: 700, c: C.norm, halo: true });
  }
  ctx.restore();
  muMark(m, d.mu);
  xAxis(m, { ticks: d.ticks });
  // dropping mean
  if (A.mode !== 'fast' && A.phase === 'drop') {
    const q = ease(clamp(A.t / 0.55, 0, 1));
    const ex = m.X(A.avg);
    const b = A.dropBin, cNext = b >= 0 ? A.hist[b] + 1 : 0;
    const ey = Math.max(pb.y, m.Y(0) - cNext * aUnit(A.N + 1, 1) + 4);
    const x = (1 - q) * (1 - q) * cxT + 2 * (1 - q) * q * ex + q * q * ex;
    const y = (1 - q) * (1 - q) * cyT + 2 * (1 - q) * q * cyT + q * q * ey;
    const w = lerp(96, 14, q), h = lerp(46, 14, q);
    aPill(x, y, w, h, q < 0.6 ? A.avg.toFixed(2) : '', true, 1);
  }
}

export const averagingScene = {
  hash: 'average',
  pause() { if (A.mode !== 'pause') { A.mode = 'pause'; aSyncMode(); } },
  init() {
    fillMachineSeg('a-m');
    const refreshSpeed = speedSlider('a-sp', aMaxSpeed, v => { A.spd = v; });
    seg('a-m', v => { A.di = +v; aReset(); refreshSpeed(); });
    seg('a-n', v => { A.n = +v; aReset(); refreshSpeed(); });
    const setMode = seg('a-mode', v => { if (v === 'fast' || A.mode === 'fast') { A.tokens = []; A.vals = []; A.phase = 'idle'; A.fastT = 0; } A.mode = v; });
    setMode(A.mode);
    aSyncMode = () => setMode(A.mode);
    tog('a-norm', false, v => { A.showN = v; });
    click('a-reset', () => aReset());
    aReset();
  },
  update: aUpdate, draw: aDraw,
  toggle() { A.mode = A.mode === 'play' ? 'pause' : 'play'; aSyncMode(); },
  reset: aReset
};
