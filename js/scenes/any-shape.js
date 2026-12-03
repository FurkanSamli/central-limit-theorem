// Step 5: exact distributions of the standardized mean, computed by convolution.
import { card, circle, ctx, H, layoutGrid, line, mapper, polyFn, tw, txt, W, xAxis } from '../core/canvas.js';
import { DISTS } from '../core/distributions.js';
import { clamp, conv, dnorm, Phi } from '../core/math.js';
import { C } from '../core/theme.js';
import { $, click, pp, seg } from '../ui.js';

const NMAX = 50;
const EX = {}, GAPS = {};
function baseLattice(d) {
  if (d.type === 'disc') return { v0: d.vals[0], step: 1, p: Float64Array.from(d.p) };
  const a = d.sup[0], b = d.sup[1], K = d.id === 'wait' ? 160 : 120, h = (b - a) / K, p = new Float64Array(K);
  let tot = 0;
  for (let j = 0; j < K; j++) { p[j] = d.cdf(a + (j + 1) * h) - d.cdf(a + j * h); tot += p[j]; }
  for (let j = 0; j < K; j++) p[j] /= tot;
  return { v0: a + h / 2, step: h, p };
}
function exact(d) {
  if (EX[d.id]) return EX[d.id];
  const base = baseLattice(d), arr = [{ v0: base.v0, step: base.step, p: base.p }];
  let cur = base.p;
  for (let n = 2; n <= NMAX; n++) { cur = conv(cur, base.p); arr.push({ v0: n * base.v0, step: base.step, p: cur }); }
  return (EX[d.id] = arr);
}
function gapOf(d, n) {
  const key = d.id + ':' + n;
  if (GAPS[key]) return GAPS[key];
  const E = exact(d)[n - 1], s = d.s / Math.sqrt(n), z = v => (v / n - d.mu) / s;
  let c = 0, best = 0, at = 0, fa = 0, fb = 0;
  if (d.type === 'disc') {
    for (let i = 0; i < E.p.length; i++) {
      const zi = z(E.v0 + i * E.step), ph = Phi(zi), before = c; c += E.p[i];
      if (Math.abs(before - ph) > best) { best = Math.abs(before - ph); at = zi; fa = before; fb = ph; }
      if (Math.abs(c - ph) > best) { best = Math.abs(c - ph); at = zi; fa = c; fb = ph; }
    }
  } else {
    for (let i = 0; i < E.p.length; i++) {
      c += E.p[i];
      const ze = z(E.v0 + (i + 0.5) * E.step), ph = Phi(ze);
      if (Math.abs(c - ph) > best) { best = Math.abs(c - ph); at = ze; fa = c; fb = ph; }
    }
  }
  return (GAPS[key] = { d: best, z: at, fa, fb });
}
const SH = { n:1, play:false, t:0, view:'pdf', std:true };
let shSync = () => {};
function shUpdate(dt) {
  if (!SH.play) return;
  SH.t += dt;
  const iv = SH.n < 8 ? 0.55 : SH.n < 20 ? 0.28 : 0.15;
  if (SH.t >= iv) { SH.t = 0; SH.n++; if (SH.n >= NMAX) { SH.n = NMAX; SH.play = false; } shSync(); }
}
function shDraw() {
  const hb = clamp(H * 0.13, 58, 92);
  txt('n = ' + SH.n, 18, hb * 0.68, { size: clamp(hb * 0.6, 30, 56), w: 700 });
  const lw = tw('n = 50', clamp(hb * 0.6, 30, 56), 700) + (W < 600 ? 18 : 40);
  const narrow = W - lw < 440;
  const sub1 = narrow ? 'exact distribution of Zₙ' : SH.std ? 'standardized mean Zₙ, exact distribution' : 'mean of n draws, exact distribution';
  const leg = SH.view === 'pdf' ? (narrow ? 'teal: exact · coral: N(0, 1)' : 'teal: exact distribution · coral: normal curve N(0, 1)') : (narrow ? 'teal: Fₙ · coral: Φ · black: gap' : 'teal: CDF of Zₙ · coral: Φ · black: largest gap');
  txt(sub1, 18 + lw, hb * 0.46, { size: narrow ? 13 : 15, w: 600, c: C.ink });
  txt(leg, 18 + lw, hb * 0.46 + (narrow ? 18 : 22), { size: narrow ? 12 : 14, c: C.mute });
  const boxes = layoutGrid(5, { x: 14, y: hb, w: W - 28, h: H - hb - 14 }, 12, 1.25);
  boxes.forEach((b, i) => shPanel(DISTS[i], b));
}
function shPanel(d, b) {
  card(b.x, b.y, b.w, b.h);
  let fs, pb;
  if (b.h < 170) {
    // short cards (phones): name and formula on one line, so the plot keeps its height
    fs = clamp(b.w / 15, 11, 13);
    txt(d.short, b.x + 12, b.y + fs + 9, { size: fs, w: 700 });
    const tx = b.x + 12 + tw(d.short, fs, 700) + 8;
    if (tx + tw(d.tex, fs * 0.82) < b.x + b.w - 10) txt(d.tex, tx, b.y + fs + 9, { size: fs * 0.82, c: C.mute });
    pb = { x: b.x + 12, y: b.y + fs + 20, w: b.w - 24, h: b.h - (fs + 20) - 22 };
  } else {
    fs = clamp(Math.min(b.w / 17, b.h / 14), 11, 16);
    txt(d.short, b.x + 12, b.y + fs + 10, { size: fs, w: 700 });
    txt(d.tex, b.x + 12, b.y + fs * 2.1 + 12, { size: fs * 0.82, c: C.mute });
    pb = { x: b.x + 14, y: b.y + fs * 2.1 + 26, w: b.w - 28, h: b.h - (fs * 2.1 + 26) - 30 };
  }
  if (pb.h < 30) return;
  const n = SH.n, E = exact(d)[n - 1], s = d.s / Math.sqrt(n);
  const x0 = SH.std ? -4 : d.range[0], x1 = SH.std ? 4 : d.range[1];
  const toX = v => SH.std ? (v / n - d.mu) / s : v / n;
  const wX = SH.std ? E.step / (n * s) : E.step / n;
  const ticks = SH.std ? (pb.w < 220 ? [-2, 0, 2] : [-3, -2, -1, 0, 1, 2, 3]) : d.ticks;
  if (SH.view === 'pdf') {
    let ymax;
    if (SH.std) ymax = 0.62;
    else { let md = 0; for (let i = 0; i < E.p.length; i++) md = Math.max(md, E.p[i] / wX); ymax = Math.max(dnorm(0, 0, s) * 1.25, Math.min(md, d.cap || md) * 1.05); }
    const m = mapper(pb, x0, x1, 0, ymax);
    ctx.save(); ctx.beginPath(); ctx.rect(pb.x, pb.y - 2, pb.w, pb.h + 2); ctx.clip();
    if (d.type === 'disc') {
      const bw = wX * (pb.w / (x1 - x0)), gp = bw > 5 ? Math.min(2, bw * 0.12) : 0;
      ctx.fillStyle = C.dataA;
      for (let i = 0; i < E.p.length; i++) {
        const xc = toX(E.v0 + i * E.step); if (xc < x0 - wX || xc > x1 + wX) continue;
        const h = E.p[i] / wX, px = m.X(xc);
        ctx.fillRect(px - bw / 2 + gp / 2, m.Y(h), bw - gp, m.Y(0) - m.Y(h));
      }
    } else {
      ctx.beginPath();
      let lastPx = -1e9, firstPx = null, endPx = null;
      for (let i = 0; i < E.p.length; i++) {
        const xc = toX(E.v0 + i * E.step); if (xc < x0 || xc > x1) continue;
        const px = m.X(xc); if (px - lastPx < 0.8 && i < E.p.length - 1) continue;
        const py = m.Y(Math.min(E.p[i] / wX, ymax * 1.3));
        if (firstPx == null) { firstPx = px; ctx.moveTo(px, m.Y(0)); }
        ctx.lineTo(px, py); lastPx = px; endPx = px;
      }
      if (firstPx != null) {
        ctx.lineTo(endPx, m.Y(0)); ctx.closePath();
        ctx.fillStyle = C.dataB; ctx.fill(); ctx.strokeStyle = C.data; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
      }
    }
    ctx.restore();
    polyFn(m, SH.std ? (z => dnorm(z, 0, 1)) : (x => dnorm(x, d.mu, s)), { c: C.norm, lw: 2.5 });
    xAxis(m, { ticks, size: fs * 0.8 });
  } else {
    const m = mapper(pb, x0, x1, 0, 1.08);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1; line(pb.x, m.Y(1), pb.x + pb.w, m.Y(1));
    txt('1', pb.x - 4, m.Y(1), { size: fs * 0.75, c: C.dim, a: 'right', b: 'middle' });
    ctx.save(); ctx.beginPath(); ctx.rect(pb.x - 1, pb.y - 2, pb.w + 2, pb.h + 3); ctx.clip();
    ctx.beginPath(); ctx.moveTo(m.X(x0), m.Y(0));
    let c = 0;
    if (d.type === 'disc') {
      for (let i = 0; i < E.p.length; i++) { const px = m.X(clamp(toX(E.v0 + i * E.step), x0, x1)); ctx.lineTo(px, m.Y(c)); c += E.p[i]; ctx.lineTo(px, m.Y(c)); }
    } else {
      let lastPx = -1e9;
      for (let i = 0; i < E.p.length; i++) {
        c += E.p[i];
        const xe = toX(E.v0 + (i + 0.5) * E.step); if (xe < x0) continue; if (xe > x1) break;
        const px = m.X(xe); if (px - lastPx < 0.8) continue; lastPx = px; ctx.lineTo(px, m.Y(c));
      }
    }
    ctx.lineTo(m.X(x1), m.Y(c));
    ctx.strokeStyle = C.data; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.restore();
    polyFn(m, SH.std ? Phi : (x => Phi((x - d.mu) / s)), { c: C.norm, lw: 2.2 });
    const G2 = gapOf(d, n), gz = SH.std ? G2.z : d.mu + G2.z * s;
    if (gz >= x0 && gz <= x1) {
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; line(m.X(gz), m.Y(G2.fa), m.X(gz), m.Y(G2.fb));
      circle(m.X(gz), m.Y(G2.fa), 3); ctx.fillStyle = C.ink; ctx.fill(); circle(m.X(gz), m.Y(G2.fb), 3); ctx.fill();
    }
    txt('max gap ' + G2.d.toFixed(3), pb.x + 2, pb.y + fs * 0.9, { size: fs * 0.85, w: 700, c: C.ink, halo: true });
    xAxis(m, { ticks, size: fs * 0.8 });
  }
}

export const shapesScene = {
  hash: 'shapes',
  pause() { SH.play = false; shSync(); },
  init() {
    const playSync = pp('s-play', () => SH.play, v => { if (v && SH.n >= NMAX) SH.n = 1; SH.play = v; SH.t = 0; shSync(); });
    shSync = () => { $('s-n').value = String(SH.n); $('s-n-o').textContent = SH.n; playSync(); };
    click('s-reset', () => { SH.n = 1; SH.play = false; shSync(); });
    $('s-n').addEventListener('input', e => { SH.n = +e.target.value; SH.play = false; shSync(); });
    seg('s-view', v => { SH.view = v; });
  },
  update: shUpdate, draw: shDraw,
  enter() { DISTS.forEach(exact); },
  toggle() { if (!SH.play && SH.n >= NMAX) SH.n = 1; SH.play = !SH.play; SH.t = 0; shSync(); },
  reset() { SH.n = 1; SH.play = false; shSync(); }
};
