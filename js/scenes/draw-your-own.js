// Extra 1: draw any distribution and simulate means of n draws from it.
import { card, circle, ctx, H, mapper, muMark, polyFn, rr, tw, txt, W, xAxis } from '../core/canvas.js';
import { binSpec } from '../core/distributions.js';
import { clamp, dnorm, easeIn, fastTrials, fmtInt, lerp, R, RM } from '../core/math.js';
import { C } from '../core/theme.js';
import { click, seg, tog } from '../ui.js';

// The person draws a distribution on the values 0..19 and picks n. Each trial draws
// n values from it and drops their mean into the histogram below, like a Galton ball.
const DR = { K:20, h:new Float64Array(20), n:5, mode: RM ? 'pause' : 'play', showN:false, drag:false, last:-1, lastV:0,
             st:null, cum:null, spec:null, hist:null, N:0, mean:0, m2:0, ymax:1, phase:'idle', t:0, vals:[], picks:null,
             sum:0, avg:null, flash:0, flashBin:-1 };
const DR_DOMAIN = { type:'disc', vals:Array.from({ length:20 }, (_, i) => i), range:[-0.5, 19.5] };
const DR_PRESETS = {
  humps: i => 0.9 * Math.exp(-((i - 3) ** 2) / 3) + 0.6 * Math.exp(-((i - 15) ** 2) / 4),
  skew: i => Math.exp(-i / 3),
  u: i => 0.03 + 0.95 * ((i - 9.5) / 9.5) ** 4,
  wild: i => ({ 0:0.7, 6:0.25, 7:0.25, 12:1, 19:0.45 })[i] || 0,
  clear: () => 0
};
function drStats() {
  let s = 0, m = 0, v = 0;
  for (let i = 0; i < DR.K; i++) s += DR.h[i];
  if (s <= 1e-9) return null;
  for (let i = 0; i < DR.K; i++) m += i * DR.h[i] / s;
  for (let i = 0; i < DR.K; i++) v += (i - m) * (i - m) * DR.h[i] / s;
  return { s, m, v };
}
// a new distribution or a new n starts a fresh experiment
function drPrepare() {
  DR.st = drStats();
  DR.fastT = 0; DR.fastAcc = 0;
  DR.N = 0; DR.mean = 0; DR.m2 = 0; DR.phase = 'idle'; DR.t = 0; DR.avg = null; DR.vals = []; DR.picks = null; DR.flash = 0;
  DR.spec = binSpec(DR_DOMAIN, DR.n); DR.hist = new Float64Array(DR.spec.nb);
  if (!DR.st) { DR.cum = null; return; }
  DR.cum = new Float64Array(DR.K);
  let c = 0;
  for (let i = 0; i < DR.K; i++) { c += DR.h[i] / DR.st.s; DR.cum[i] = c; }
  DR.ymax = drTarget();
}
function drPreset(name) { const f = DR_PRESETS[name]; for (let i = 0; i < DR.K; i++) DR.h[i] = clamp(f(i), 0, 1); drPrepare(); }
function drSample() { const u = R(), c = DR.cum; for (let i = 0; i < c.length; i++) if (u < c[i]) return i; return c.length - 1; }
function drRecord(sum) {
  const i = DR.spec.idx(sum);
  if (i >= 0 && i < DR.spec.nb) DR.hist[i]++;
  const x = sum / DR.n;
  DR.N++; const dl = x - DR.mean; DR.mean += dl / DR.N; DR.m2 += dl * (x - DR.mean);
  DR.flash = 1; DR.flashBin = i;
}
function drTarget() {
  if (!DR.st) return 1;
  const s = Math.sqrt(DR.st.v / DR.n);
  let t = s > 1e-9 ? dnorm(0, 0, s) * 1.2 : 0.5;
  if (DR.N >= 30) { let hm = 0; for (let i = 0; i < DR.hist.length; i++) hm = Math.max(hm, DR.hist[i]); t = Math.max(t, hm / (DR.N * DR.spec.w) * 1.08); }
  return t;
}
function drStartTrial() {
  DR.vals = []; DR.picks = new Int16Array(DR.K);
  let s = 0;
  for (let j = 0; j < DR.n; j++) { const v = drSample(); DR.vals.push(v); DR.picks[v]++; s += v; }
  DR.sum = s; DR.avg = s / DR.n; DR.phase = 'pick'; DR.t = 0;
}
function drUpdate(dt) {
  DR.ymax += (drTarget() - DR.ymax) * Math.min(1, dt * 5);
  DR.flash = Math.max(0, DR.flash - dt * 1.6);
  if (!DR.cum || DR.drag || DR.mode === 'pause') return;
  if (DR.mode === 'fast') {
    const k = fastTrials(DR, dt);
    if (!k) return;
    for (let t = 0; t < k; t++) { let s = 0; for (let j = 0; j < DR.n; j++) s += drSample(); drRecord(s); DR.sum = s; }
    DR.avg = DR.sum / DR.n; DR.vals = []; DR.picks = null; DR.phase = 'idle';
    return;
  }
  if (DR.phase === 'idle') drStartTrial();
  DR.t += dt;
  if (DR.phase === 'pick' && DR.t >= 0.6) { DR.phase = 'fall'; DR.t = 0; }
  else if (DR.phase === 'fall' && DR.t >= 0.5) { drRecord(DR.sum); DR.phase = 'rest'; DR.t = 0; }
  else if (DR.phase === 'rest' && DR.t >= 0.15) DR.phase = 'idle';
}
function drGeo() {
  const pad = 18, th = Math.max(140, (H - 3 * pad) * 0.4);
  const top = { x: pad, y: pad, w: W - 2 * pad, h: th };
  const bot = { x: pad, y: pad * 2 + th, w: W - 2 * pad, h: H - th - 3 * pad };
  return { top, bot, dp: { x: top.x + 22, y: top.y + 46, w: top.w - 44, h: Math.max(40, top.h - 46 - 34) },
           mp: { x: bot.x + 22, y: bot.y + 66, w: bot.w - 44, h: Math.max(40, bot.h - 66 - 34) } };
}
function drPointer(x, y, down) {
  const b = drGeo().dp;
  if (down && (x < b.x - 12 || x > b.x + b.w + 12 || y < b.y - 24 || y > b.y + b.h + 16)) return false;
  const i = clamp(Math.floor((x - b.x) / b.w * DR.K), 0, DR.K - 1);
  const v = clamp((b.y + b.h - y) / b.h, 0, 1);
  if (DR.last >= 0 && DR.last !== i) {
    const step = i > DR.last ? 1 : -1;
    for (let j = DR.last + step; j !== i; j += step) DR.h[j] = lerp(DR.lastV, v, (j - DR.last) / (i - DR.last));
  }
  DR.h[i] = v; DR.last = i; DR.lastV = v;
  drPrepare();
  return true;
}
// pixels per mean: square blocks while there are few means, density scale later
function drUnit(N, extra, mm) {
  const binPx = mm.X(DR.spec.w) - mm.X(0);
  let maxC = 0; for (let i = 0; i < DR.hist.length; i++) maxC = Math.max(maxC, DR.hist[i]); maxC += extra || 0;
  const dens = N ? mm.b.h / (DR.ymax * N * DR.spec.w) : Infinity;
  return Math.min(binPx * 0.9, dens, maxC ? mm.b.h * 0.94 / maxC : Infinity);
}
function drDraw() {
  const g = drGeo(), st = DR.st, K = DR.K, n = DR.n;
  const ticks = g.dp.w / K >= 26 ? Array.from({ length: K }, (_, i) => i) : [0, 5, 10, 15, 19];
  // top: the distribution you draw, with this trial's draws as dots
  card(g.top.x, g.top.y, g.top.w, g.top.h);
  txt('Your distribution: drag over the bars', g.top.x + 22, g.top.y + 30, { size: 15, w: 700 });
  if (st && g.top.w > 520) txt('μ = ' + st.m.toFixed(2) + '     σ² = ' + st.v.toFixed(2), g.top.x + g.top.w - 22, g.top.y + 30, { size: 14, c: C.mute, a: 'right' });
  const md = mapper(g.dp, -0.5, K - 0.5, 0, 1.04);
  const barW = md.X(0.42) - md.X(-0.42);
  for (let i = 0; i < K; i++) {
    const x0 = md.X(i - 0.42);
    rr(x0, g.dp.y, barW, g.dp.h, 3); ctx.fillStyle = C.k(0.04); ctx.fill();
    const h = DR.h[i];
    if (h > 0) { rr(x0, md.Y(h), barW, md.Y(0) - md.Y(h), 3); ctx.fillStyle = C.dataA; ctx.fill(); }
  }
  if (DR.picks && (DR.phase === 'pick' || DR.phase === 'fall')) {
    const alpha = DR.phase === 'fall' ? 1 - DR.t / 0.5 : 1, pop = DR.phase === 'pick' ? Math.min(1, DR.t / 0.2) : 1;
    const r = clamp(barW * 0.17, 3, 6);
    ctx.globalAlpha = Math.max(0, alpha);
    for (let i = 0; i < K; i++) {
      const c = DR.picks[i]; if (!c) continue;
      const shown = Math.min(c, 8);
      for (let j = 0; j < shown; j++) { circle(md.X(i), md.Y(DR.h[i]) - r - 3 - j * (2 * r + 2), r * pop); ctx.fillStyle = C.ink; ctx.fill(); }
      if (c > 8) txt('+' + (c - 8), md.X(i), md.Y(DR.h[i]) - 3 - shown * (2 * r + 2) - 6, { size: 11, w: 700, c: C.ink, a: 'center' });
    }
    ctx.globalAlpha = 1;
  }
  xAxis(md, { ticks });
  if (st) muMark(md, st.m);
  else txt('Empty: drag over the bars to draw a distribution', g.dp.x + g.dp.w / 2, g.dp.y + g.dp.h / 2, { size: 16, c: C.mute, a: 'center' });
  // bottom: histogram of the means, built trial by trial
  card(g.bot.x, g.bot.y, g.bot.w, g.bot.h);
  txt('Means of n = ' + n + (n === 1 ? ' draw' : ' draws'), g.bot.x + 22, g.bot.y + 30, { size: 15, w: 700 });
  if (!st) return;
  const s = Math.sqrt(st.v / n);
  if (DR.avg != null && DR.mode !== 'fast' && DR.vals.length) {
    const sumTxt = n === 1 ? 'x = ' + DR.vals[0] : n <= 8 ? '(' + DR.vals.join(' + ') + ') / ' + n + ' = ' + DR.avg.toFixed(2) : 'mean of ' + n + ' draws = ' + DR.avg.toFixed(2);
    if (tw(sumTxt, 15, 600) < g.bot.w - 300) txt(sumTxt, g.bot.x + g.bot.w - 22, g.bot.y + 30, { size: 15, w: 600, c: C.data, a: 'right' });
  }
  if (DR.N > 1) {
    const sd = Math.sqrt(DR.m2 / (DR.N - 1));
    const line2 = fmtInt(DR.N) + ' means    their average ' + DR.mean.toFixed(2) + ' (μ = ' + st.m.toFixed(2) + ')    their sd ' + sd.toFixed(2) + ' (σ/√n = ' + s.toFixed(2) + ')';
    txt(line2, g.bot.x + 22, g.bot.y + 52, { size: tw(line2, 13, 500) < g.bot.w - 44 ? 13 : 11, c: C.mute });
  } else txt(DR.mode === 'pause' ? 'Press Play to start drawing samples.' : 'Each mean drops in here, like a ball in the Galton board.', g.bot.x + 22, g.bot.y + 52, { size: 13, c: C.dim });
  const mm = mapper(g.mp, -0.5, K - 0.5, 0, DR.ymax);
  const sp = DR.spec, base = mm.Y(0);
  if (DR.N) {
    const unit = drUnit(DR.N, 0, mm);
    ctx.save(); ctx.beginPath(); ctx.rect(g.mp.x - 2, g.mp.y - 6, g.mp.w + 4, g.mp.h + 6); ctx.clip();
    for (let i = 0; i < sp.nb; i++) {
      const c = DR.hist[i]; if (!c) continue;
      const xc = sp.center(i), x0 = mm.X(xc - sp.w / 2), x1 = mm.X(xc + sp.w / 2), gp = (x1 - x0) > 7 ? 1 : 0;
      ctx.fillStyle = (DR.flash > 0 && i === DR.flashBin) ? C.data : C.dataA;
      if (unit >= 7) { for (let j = 0; j < c; j++) { rr(x0 + gp + 0.5, base - (j + 1) * unit + 1, x1 - x0 - 2 * gp - 1, unit - 2, 3); ctx.fill(); } }
      else ctx.fillRect(x0 + gp, base - c * unit, x1 - x0 - 2 * gp, c * unit);
    }
    ctx.restore();
  }
  if (DR.showN && st.v > 1e-9) {
    polyFn(mm, x => dnorm(x, st.m, s), { c: C.norm, lw: 2.5 });
    const lx = mm.X(st.m + s * 1.3), ly = mm.Y(dnorm(st.m + s * 1.3, st.m, s));
    txt('N(μ, σ²/n)', Math.min(lx + 8, g.mp.x + g.mp.w - tw('N(μ, σ²/n)', 14, 700)), Math.max(g.mp.y + 14, ly), { size: 14, w: 700, c: C.norm, halo: true });
  }
  muMark(mm, st.m);
  xAxis(mm, { ticks });
  // the mean of this trial falls from the top panel into its bin
  if (DR.phase === 'fall' && DR.avg != null) {
    const q = easeIn(clamp(DR.t / 0.5, 0, 1)), b = sp.idx(DR.sum);
    const c = b >= 0 ? DR.hist[b] + 1 : 1;
    const ey = Math.max(g.mp.y, base - (c - 0.5) * drUnit(DR.N + 1, 1, mm));
    const x = mm.X(DR.avg), y = lerp(md.Y(0), ey, q);
    circle(x, y, 7); ctx.fillStyle = C.data; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = C.ink; ctx.stroke();
  }
}

let drSetPreset = () => {}, drSetMode = () => {};
function drReset() { drPreset('humps'); drSetPreset('humps'); }
export const drawScene = {
  hash: 'draw',
  touchAction: 'none',
  init() {
    drSetPreset = seg('d-preset', v => { drPreset(v); });
    seg('d-n', v => { DR.n = +v; drPrepare(); });
    drSetMode = seg('d-mode', v => { if (v === 'fast' || DR.mode === 'fast') { DR.phase = 'idle'; DR.picks = null; DR.fastT = 0; } DR.mode = v; });
    drSetMode(DR.mode);
    tog('d-norm', false, v => { DR.showN = v; });
    click('d-clear', () => { drPreset('clear'); drSetPreset(''); });
    click('d-reset', () => drReset());
    drReset();
  },
  update: drUpdate, draw: drDraw,
  toggle() { DR.mode = DR.mode === 'play' ? 'pause' : 'play'; drSetMode(DR.mode); },
  reset: drReset,
  // drawing on the bars
  pointerDown(x, y) { DR.last = -1; if (!drPointer(x, y, true)) return false; DR.drag = true; return true; },
  pointerMove(x, y) { const b = drGeo().dp; if (DR.drag) drPointer(x, y, false); return (x >= b.x && x <= b.x + b.w && y >= b.y - 20 && y <= b.y + b.h + 10) ? 'crosshair' : 'default'; },
  pointerUp() { DR.drag = false; DR.last = -1; }
};
