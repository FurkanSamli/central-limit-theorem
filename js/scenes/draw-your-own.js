// Extra 1: draw any distribution and simulate means of n draws from it.
import { card, circle, ctx, H, mapper, muMark, polyFn, rr, tw, txt, W, xAxis } from '../core/canvas.js';
import { binSpec } from '../core/distributions.js';
import { clamp, dnorm, easeIn, fastTrials, fmtInt, lerp, R, subSteps } from '../core/math.js';
import { C } from '../core/theme.js';
import { click, seg, speedSlider, tog } from '../ui.js';

// The person draws a distribution, discrete on the values -10..10 or continuous on [-10, 10],
// and picks n. Each trial draws n values from it and drops their mean into the histogram
// below, like a ball in the Galton board.
const DR_CONT_COLS = 100;
const DR = { kind:'disc', hd:new Float64Array(21), hc:new Float64Array(DR_CONT_COLS), n:5, mode: 'pause', spd:1,
             showN:false, drag:false, last:-1, lastV:0, preset:'humps', st:null, cum:null, spec:null, hist:null, N:0, mean:0, m2:0,
             ymax:1, phase:'idle', t:0, vals:[], sum:0, avg:null, flash:0, flashBin:-1 };
// discrete: one column per value -10..10; continuous: 100 thin columns of width 0.2 on [-10, 10]
const drCols = () => DR.kind === 'disc' ? DR.hd : DR.hc;
const drColW = () => DR.kind === 'disc' ? 1 : 20 / DR_CONT_COLS;
const drColX = j => DR.kind === 'disc' ? j - 10 : -10 + (j + 0.5) * drColW();
const drRange = () => DR.kind === 'disc' ? [-10.5, 10.5] : [-10, 10];
const DR_DOMAIN = {
  disc: { type:'disc', vals:Array.from({ length:21 }, (_, i) => i - 10), range:[-10.5, 10.5] },
  cont: { type:'cont', range:[-10, 10] }
};
const bump = (x, c, w) => Math.exp(-((x - c) ** 2) / w);
const DR_PRESETS = {
  humps: x => 0.9 * bump(x, 3, 3) + 0.6 * bump(x, 15, 4),
  skew: x => Math.exp(-x / 3),
  u: x => 0.03 + 0.95 * ((x - 9.5) / 9.5) ** 4,
  wild: (x, disc) => disc ? ({ 0:0.7, 6:0.25, 7:0.25, 12:1, 19:0.45 })[x] || 0
                          : 0.7 * bump(x, 0.6, 0.15) + 0.3 * bump(x, 6.8, 0.5) + bump(x, 12, 0.1) + 0.45 * bump(x, 19.4, 0.15),
  clear: () => 0
};
function drStats() {
  const h = drCols(), w = drColW();
  let s = 0, m = 0, v = 0;
  for (let j = 0; j < h.length; j++) s += h[j];
  if (s <= 1e-9) return null;
  for (let j = 0; j < h.length; j++) m += drColX(j) * h[j] / s;
  for (let j = 0; j < h.length; j++) v += (drColX(j) - m) ** 2 * h[j] / s;
  if (DR.kind === 'cont') v += w * w / 12; // spread inside each column
  return { s, m, v };
}
// a new distribution, kind or n starts a fresh experiment
function drPrepare() {
  DR.st = drStats();
  DR.fastT = 0; DR.fastAcc = 0;
  DR.N = 0; DR.mean = 0; DR.m2 = 0; DR.phase = 'idle'; DR.t = 0; DR.avg = null; DR.vals = []; DR.flash = 0;
  DR.spec = binSpec(DR_DOMAIN[DR.kind], DR.n); DR.hist = new Float64Array(DR.spec.nb);
  if (!DR.st) { DR.cum = null; return; }
  const h = drCols();
  DR.cum = new Float64Array(h.length);
  let c = 0;
  for (let j = 0; j < h.length; j++) { c += h[j] / DR.st.s; DR.cum[j] = c; }
  DR.ymax = drTarget();
}
function drPreset(name) {
  DR.preset = name;
  const f = DR_PRESETS[name];
  // preset shapes are written on a 0..20 scale
  for (let i = 0; i < 21; i++) DR.hd[i] = clamp(f(i, true), 0, 1);
  for (let j = 0; j < DR_CONT_COLS; j++) DR.hc[j] = clamp(f((j + 0.5) * 20 / DR_CONT_COLS, false), 0, 1);
  drPrepare();
}
function drSample() {
  const u = R(), c = DR.cum;
  let j = 0;
  while (j < c.length - 1 && u >= c[j]) j++;
  return DR.kind === 'disc' ? j - 10 : -10 + (j + R()) * drColW();
}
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
  DR.vals = [];
  let s = 0;
  for (let j = 0; j < DR.n; j++) { const v = drSample(); DR.vals.push(v); s += v; }
  DR.sum = s; DR.avg = s / DR.n; DR.phase = 'pick'; DR.t = 0;
}
function drUpdate(dt) {
  DR.ymax += (drTarget() - DR.ymax) * Math.min(1, dt * 5);
  DR.flash = Math.max(0, DR.flash - dt * 1.6);
  if (!DR.cum || DR.drag || DR.mode === 'pause') return;
  if (DR.mode === 'fast') drStep(dt); else subSteps(dt * DR.spd, drStep);
}
// highest speed: a little faster than Fast mode (one trial takes 0.9 s at 1x)
const drMaxSpeed = () => 480 * 0.9;
function drStep(dt) {
  if (DR.mode === 'fast') {
    const k = fastTrials(DR, dt);
    if (!k) return;
    for (let t = 0; t < k; t++) { let s = 0; for (let j = 0; j < DR.n; j++) s += drSample(); drRecord(s); DR.sum = s; }
    DR.avg = DR.sum / DR.n; DR.vals = []; DR.phase = 'idle';
    return;
  }
  if (DR.phase === 'idle') drStartTrial();
  DR.t += dt;
  if (DR.phase === 'pick' && DR.t >= 0.4) { DR.phase = 'fall'; DR.t = 0; }
  else if (DR.phase === 'fall' && DR.t >= 0.4) { drRecord(DR.sum); DR.phase = 'rest'; DR.t = 0; }
  else if (DR.phase === 'rest' && DR.t >= 0.1) DR.phase = 'idle';
}
function drGeo() {
  const pad = 18, th = Math.max(140, (H - 3 * pad) * 0.4);
  const top = { x: pad, y: pad, w: W - 2 * pad, h: th };
  const bot = { x: pad, y: pad * 2 + th, w: W - 2 * pad, h: H - th - 3 * pad };
  return { top, bot, dp: { x: top.x + 56, y: top.y + 58, w: top.w - 78, h: Math.max(40, top.h - 58 - 34) },
           mp: { x: bot.x + 56, y: bot.y + (W < 600 ? 90 : 78), w: bot.w - 78, h: Math.max(40, bot.h - (W < 600 ? 90 : 78) - 34) } };
}
function drPointer(x, y, down) {
  const b = drGeo().dp, h = drCols();
  if (down && (x < b.x - 12 || x > b.x + b.w + 12 || y < b.y - 24 || y > b.y + b.h + 16)) return false;
  const i = clamp(Math.floor((x - b.x) / b.w * h.length), 0, h.length - 1);
  const v = clamp((b.y + b.h - y) / b.h, 0, 1);
  if (DR.last >= 0 && DR.last !== i) {
    const step = i > DR.last ? 1 : -1;
    for (let j = DR.last + step; j !== i; j += step) h[j] = lerp(DR.lastV, v, (j - DR.last) / (i - DR.last));
  }
  h[i] = v; DR.last = i; DR.lastV = v;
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
function drDrawTop(g, md) {
  const h = drCols();
  if (DR.kind === 'disc') {
    const barW = md.X(0.42) - md.X(-0.42);
    for (let i = 0; i < h.length; i++) {
      const x0 = md.X(i - 10 - 0.42);
      rr(x0, g.dp.y, barW, g.dp.h, 3); ctx.fillStyle = C.k(0.04); ctx.fill();
      if (h[i] > 0) { rr(x0, md.Y(h[i]), barW, md.Y(0) - md.Y(h[i]), 3); ctx.fillStyle = C.dataA; ctx.fill(); }
    }
    return;
  }
  rr(g.dp.x, g.dp.y, g.dp.w, g.dp.h, 4); ctx.fillStyle = C.k(0.04); ctx.fill();
  ctx.beginPath(); ctx.moveTo(md.X(-10), md.Y(0)); ctx.lineTo(md.X(-10), md.Y(h[0]));
  for (let j = 0; j < h.length; j++) ctx.lineTo(md.X(drColX(j)), md.Y(h[j]));
  ctx.lineTo(md.X(10), md.Y(h[h.length - 1])); ctx.lineTo(md.X(10), md.Y(0)); ctx.closePath();
  ctx.fillStyle = C.dataB; ctx.fill();
  ctx.beginPath();
  for (let j = 0; j < h.length; j++) { const px = md.X(drColX(j)), py = md.Y(h[j]); if (j) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
  ctx.strokeStyle = C.data; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.stroke();
}
// the drawn heights are relative; the axis shows what they mean after normalising
function drYLabels(md, b, disc) {
  const st = DR.st;
  txt(disc ? 'probability P(X = x)' : 'density f(x)', b.x - 8, b.y - 6, { size: 12, c: C.dim });
  if (!st) return;
  const per = disc ? 1 / st.s : 1 / (st.s * drColW());   // height 1 on screen = this probability / density
  for (const f of [0.5, 1]) {
    const y = md.Y(f);
    ctx.fillStyle = C.mute; ctx.fillRect(b.x - 4, Math.round(y), 4, 1);
    txt((per * f).toFixed(per * f < 0.1 ? 3 : 2), b.x - 7, y, { size: 11, c: C.mute, a: 'right', b: 'middle' });
  }
}
// this trial's draws as dots sitting on top of the distribution
function drDrawPicks(md) {
  if (!DR.vals.length || (DR.phase !== 'pick' && DR.phase !== 'fall')) return;
  const h = drCols(), alpha = DR.phase === 'fall' ? 1 - DR.t / 0.4 : 1, pop = DR.phase === 'pick' ? Math.min(1, DR.t / 0.15) : 1;
  const r = clamp((md.X(1) - md.X(0)) * 0.15, 3, 6), stack = {};
  ctx.globalAlpha = Math.max(0, alpha); ctx.fillStyle = C.ink;
  for (const v of DR.vals) {
    const j = DR.kind === 'disc' ? v + 10 : clamp(Math.floor((v + 10) / drColW()), 0, h.length - 1);
    const key = DR.kind === 'disc' ? v : Math.round(v * 2);
    const k = stack[key] = (stack[key] || 0) + 1;
    if (k > 8) continue;
    circle(md.X(v), md.Y(h[j]) - r - 3 - (k - 1) * (2 * r + 2), r * pop); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drDraw() {
  const g = drGeo(), st = DR.st, n = DR.n, [x0, x1] = drRange(), disc = DR.kind === 'disc';
  const ticks = disc && g.dp.w / 21 >= 26 ? Array.from({ length: 21 }, (_, i) => i - 10) : [-10, -5, 0, 5, 10];
  const fmt = v => (disc ? String(v) : v.toFixed(2)).replace('-', '−');
  const term = (v, i) => v < 0 && i ? '(' + fmt(v) + ')' : fmt(v);
  // top: the distribution you draw
  card(g.top.x, g.top.y, g.top.w, g.top.h);
  txt(disc ? 'Your distribution: drag over the bars' : 'Your density: drag to draw the curve', g.top.x + 22, g.top.y + 30, { size: 15, w: 700 });
  if (st && g.top.w > 520) txt('μ = ' + st.m.toFixed(2) + '     σ² = ' + st.v.toFixed(2), g.top.x + g.top.w - 22, g.top.y + 30, { size: 14, c: C.mute, a: 'right' });
  const md = mapper(g.dp, x0, x1, 0, 1.04);
  drDrawTop(g, md);
  drYLabels(md, g.dp, disc);
  drDrawPicks(md);
  xAxis(md, { ticks });
  if (st) muMark(md, st.m);
  else txt('Empty: drag in this box to draw a distribution', g.dp.x + g.dp.w / 2, g.dp.y + g.dp.h / 2, { size: 16, c: C.mute, a: 'center' });
  // bottom: histogram of the means, built trial by trial
  card(g.bot.x, g.bot.y, g.bot.w, g.bot.h);
  txt('Means of n = ' + n + (n === 1 ? ' draw' : ' draws'), g.bot.x + 22, g.bot.y + 30, { size: 15, w: 700 });
  if (!st) return;
  const s = Math.sqrt(st.v / n);
  if (DR.avg != null && DR.mode !== 'fast' && DR.vals.length) {
    const sumTxt = n === 1 ? 'x = ' + fmt(DR.vals[0]) : n <= (disc ? 8 : 5) ? '(' + DR.vals.map(term).join(' + ') + ') / ' + n + ' = ' + DR.avg.toFixed(2).replace('-', '−') : 'mean of ' + n + ' draws = ' + DR.avg.toFixed(2).replace('-', '−');
    if (tw(sumTxt, 15, 600) < g.bot.w - 300) txt(sumTxt, g.bot.x + g.bot.w - 22, g.bot.y + 30, { size: 15, w: 600, c: C.data, a: 'right' });
  }
  if (DR.N > 1) {
    const sd = Math.sqrt(DR.m2 / (DR.N - 1));
    const a1 = fmtInt(DR.N) + ' means    their average ' + DR.mean.toFixed(2) + ' (μ = ' + st.m.toFixed(2) + ')', a2 = 'their sd ' + sd.toFixed(2) + ' (σ/√n = ' + s.toFixed(2) + ')';
    if (tw(a1 + '    ' + a2, 13, 500) < g.bot.w - 44) txt(a1 + '    ' + a2, g.bot.x + 22, g.bot.y + 52, { size: 13, c: C.mute });
    else { txt(a1, g.bot.x + 22, g.bot.y + 48, { size: 11, c: C.mute }); txt(a2, g.bot.x + 22, g.bot.y + 62, { size: 11, c: C.mute }); }
  } else txt(DR.mode === 'pause' ? 'Press Play to start drawing samples.' : 'Each mean drops in here, like a ball in the Galton board.', g.bot.x + 22, g.bot.y + 52, { size: 13, c: C.dim });
  const mm = mapper(g.mp, x0, x1, 0, DR.ymax);
  const sp = DR.spec, base = mm.Y(0);
  if (DR.N) {
    const unit = drUnit(DR.N, 0, mm);
    ctx.save(); ctx.beginPath(); ctx.rect(g.mp.x - 2, g.mp.y - 6, g.mp.w + 4, g.mp.h + 6); ctx.clip();
    for (let i = 0; i < sp.nb; i++) {
      const c = DR.hist[i]; if (!c) continue;
      const xc = sp.center(i), bx0 = mm.X(xc - sp.w / 2), bx1 = mm.X(xc + sp.w / 2), gp = (bx1 - bx0) > 7 ? 1 : 0;
      ctx.fillStyle = (DR.flash > 0 && i === DR.flashBin) ? C.data : C.dataA;
      if (unit >= 7) { for (let j = 0; j < c; j++) { rr(bx0 + gp + 0.5, base - (j + 1) * unit + 1, bx1 - bx0 - 2 * gp - 1, unit - 2, 3); ctx.fill(); } }
      else ctx.fillRect(bx0 + gp, base - c * unit, bx1 - bx0 - 2 * gp, c * unit);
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
  txt('how often each mean came out', g.mp.x - 8, g.mp.y - 4, { size: 12, c: C.dim });
  // the mean of this trial falls from the top panel into its bin
  if (DR.phase === 'fall' && DR.avg != null) {
    const q = easeIn(clamp(DR.t / 0.4, 0, 1)), b = sp.idx(DR.sum);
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
  pause() { if (DR.mode !== 'pause') { DR.mode = 'pause'; drSetMode(DR.mode); } },
  touchAction: 'none',
  init() {
    drSetPreset = seg('d-preset', v => { drPreset(v); });
    seg('d-n', v => { DR.n = +v; drPrepare(); });
    drSetMode = seg('d-mode', v => { if (v === 'fast' || DR.mode === 'fast') { DR.phase = 'idle'; DR.picks = null; DR.fastT = 0; } DR.mode = v; });
    drSetMode(DR.mode);
    tog('d-norm', false, v => { DR.showN = v; });
    seg('d-kind', v => { DR.kind = v; drPrepare(); });
    speedSlider('d-sp', drMaxSpeed, v => { DR.spd = v; });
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
