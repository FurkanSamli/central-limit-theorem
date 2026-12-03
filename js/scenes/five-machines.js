// Step 2: five random machines and the PMF or PDF of each single draw.
import { card, ctx, H, layoutGrid, mapper, muMark, polyFn, txt, W, xAxis } from '../core/canvas.js';
import { DISTS, fmtVal } from '../core/distributions.js';
import { clamp, fastTrials, fmtInt, R, subSteps } from '../core/math.js';
import { C } from '../core/theme.js';
import { drawMachine, mInstant, mStart, mUpdate, newMachine, valueLabel } from '../machines.js';
import { click, pp, seg, speedSlider } from '../ui.js';

const M = { ms: DISTS.map(newMachine), cnt:[], N:[], wait:[], run:false, speed:0, spd:1 };
const NB2 = 20;
function m2Reset() {
  M.cnt = DISTS.map(d => new Array(d.type === 'disc' ? d.vals.length : NB2).fill(0));
  M.N = DISTS.map(() => 0);
  M.wait = DISTS.map((_, i) => 0.2 + i * 0.22);
  M.fastT = 0; M.fastAcc = 0;
  for (const m of M.ms) { m.val = null; m.ticks.length = 0; m.ghost = null; m.anim = false; m.cb = null; m.flash = 0; }
}
m2Reset();
function m2Record(i, v) {
  const d = DISTS[i];
  if (d.type === 'disc') M.cnt[i][d.vals.indexOf(v)]++;
  else { const k = Math.floor((v - d.range[0]) / (d.range[1] - d.range[0]) * NB2); if (k >= 0 && k < NB2) M.cnt[i][k]++; }
  M.N[i]++;
}
function slowDur(d, v) { return d.id === 'die' ? 0.75 : d.id === 'show' ? 0.8 : d.id === 'spin' ? 1.15 : d.id === 'wait' ? 0.3 + Math.min(v, 4) * 0.45 : 0.35 + R() * 0.8; }
function m2Update(dt) {
  if (M.run && M.speed === 2) {
    const kFast = fastTrials(M, dt);
    M.ms.forEach((m, i) => {
      m.ampT = 1; mUpdate(m, dt);
      if (!kFast) return;
      let v = 0; for (let k = 0; k < kFast; k++) { v = m.d.sample(); m2Record(i, v); }
      mInstant(m, v);
    });
    return;
  }
  subSteps(dt * (M.run ? M.spd : 1), m2Step);
}
function m2Step(dt) {
  M.ms.forEach((m, i) => {
    m.ampT = M.run ? 1 : 0;
    mUpdate(m, dt);
    if (!M.run) return;
    const d = m.d;
    if (m.anim || (d.id === 'pend' && m.amp < 0.97)) return;
    M.wait[i] -= dt;
    if (M.wait[i] > 0) return;
    const v = d.id === 'pend' ? null : d.sample();
    mStart(m, v, slowDur(d, v), val => { m2Record(i, val); M.wait[i] = 0.45; });
  });
}
// highest speed: a little faster than Fast mode (about 480 draws per second per machine)
const m2MaxSpeed = () => 480;
function m2Draw() {
  if (W < 560) {
    const pad = 10, gap = 8, h = (H - 2 * pad - gap * 4) / 5;
    for (let i = 0; i < 5; i++) m2CardRow(i, { x: pad, y: pad + i * (h + gap), w: W - 2 * pad, h });
    return;
  }
  const pad = 14;
  const boxes = layoutGrid(5, { x:pad, y:pad, w:W - 2 * pad, h:H - 2 * pad }, 12, 0.7);
  boxes.forEach((b, i) => m2Card(i, b));
}
function m2Card(i, b) {
  const d = DISTS[i], m = M.ms[i];
  card(b.x, b.y, b.w, b.h);
  const fs = clamp(Math.min(b.w / 16, b.h / 22), 11, 17), ix = b.x + 14;
  txt(d.name, ix, b.y + fs + 12, { size: fs, w: 700 });
  txt(d.tex, ix, b.y + fs * 2.15 + 14, { size: fs * 0.85, c: C.mute });
  if (b.w > 210) txt(fmtInt(M.N[i]) + (M.N[i] === 1 ? ' draw' : ' draws'), b.x + b.w - 14, b.y + fs * 2.15 + 14, { size: fs * 0.8, c: C.dim, a: 'right' });
  txt('E(X) = ' + d.muS + '    Var(X) = ' + d.vS, ix, b.y + fs * 3.25 + 16, { size: fs * 0.8, c: C.mute });
  const hy = b.y + fs * 3.25 + 26, mh = (b.y + b.h - hy) * 0.46;
  drawMachine(m, { x: b.x + 8, y: hy, w: b.w - 16, h: mh });
  valueLabel(m, b.x + b.w / 2, hy + mh + fs + 4, fs * 1.02);
  const py = hy + mh + fs * 2 + 14;
  const pb = { x: b.x + 16, y: py, w: b.w - 32, h: b.y + b.h - py - 32 };
  if (pb.h > 30) m2Plot(i, pb, fs);
}
// narrow screens: machine on the left, plot on the right
function m2CardRow(i, b) {
  const d = DISTS[i], m = M.ms[i];
  card(b.x, b.y, b.w, b.h);
  const ms = Math.min(b.h - 6, b.w * 0.3);
  drawMachine(m, { x: b.x + 3, y: b.y + 3, w: ms, h: ms });
  const rx = b.x + ms + 10;
  txt(d.short, rx, b.y + 18, { size: 13, w: 700 });
  if (m.val != null) txt('x = ' + fmtVal(d, m.val), b.x + b.w - 10, b.y + 18, { size: 13, w: 700, c: C.data, a: 'right' });
  const pb = { x: rx + 4, y: b.y + 26, w: b.x + b.w - rx - 16, h: b.h - 26 - 22 };
  if (pb.h > 20) m2Plot(i, pb, 11);
}
function m2Plot(i, pb, fs) {
  const d = DISTS[i], N = M.N[i], cnt = M.cnt[i];
  if (d.type === 'disc') {
    let mx = Math.max(...d.p);
    if (N) for (const c of cnt) mx = Math.max(mx, c / N);
    const m = mapper(pb, d.range[0], d.range[1], 0, mx * 1.15);
    d.vals.forEach((v, k) => {
      const x0 = m.X(v - 0.3), x1 = m.X(v + 0.3);
      if (N) { const h = cnt[k] / N; ctx.fillStyle = C.dataA; ctx.fillRect(x0, m.Y(h), x1 - x0, m.Y(0) - m.Y(h)); }
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.strokeRect(x0, m.Y(d.p[k]), x1 - x0, m.Y(0) - m.Y(d.p[k]));
    });
    xAxis(m, { ticks: d.ticks, size: fs * 0.8 });
    muMark(m, d.mu, 'μ', fs * 0.85);
  } else {
    const [a, b] = d.range, w = (b - a) / NB2;
    let mx = d.cap;
    if (N) for (const c of cnt) mx = Math.max(mx, c / (N * w));
    const m = mapper(pb, a, b, 0, mx * 1.05);
    if (N) for (let k = 0; k < NB2; k++) {
      const h = cnt[k] / (N * w), x0 = m.X(a + k * w) + 1, x1 = m.X(a + (k + 1) * w) - 1;
      ctx.fillStyle = C.dataA; ctx.fillRect(x0, m.Y(h), x1 - x0, m.Y(0) - m.Y(h));
    }
    polyFn(m, d.pdf, { c: C.ink, lw: 2.2, cap: mx * 1.05 });
    xAxis(m, { ticks: d.ticks, size: fs * 0.8 });
    muMark(m, d.mu, 'μ', fs * 0.85);
  }
}

export const machinesScene = {
  hash: 'machines',
  pause() { M.run = false; this.sync(); },
  // the one step that starts by itself: the machines are the first thing to look at
  enter() { M.run = true; this.sync(); },
  init() {
    this.sync = pp('m-run', () => M.run, v => { M.run = v; });
    click('m-reset', () => m2Reset());
    seg('m-speed', v => { M.speed = +v; M.fastT = 0; });
    speedSlider('m-sp', m2MaxSpeed, v => { M.spd = v; });
  },
  update: m2Update, draw: m2Draw,
  toggle() { M.run = !M.run; this.sync(); },
  reset: m2Reset
};
