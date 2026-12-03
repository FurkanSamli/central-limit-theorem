// Extra 2: the Cauchy laser, where the variance is infinite and the theorem does not apply.
import { card, circle, ctx, H, layoutGrid, line, mapper, polyFn, rr, txt, W, xAxis } from '../core/canvas.js';
import { clamp, ease, fmtInt, lerp, R, RM } from '../core/math.js';
import { C } from '../core/theme.js';
import { click, pp } from '../ui.js';

const CN = [1, 10, 100, 1000], CMAX = 6000, CB = 64, CR = 8;
const CA = { play: false, t:0, N:5000, nCur:1, cy:null, gy:null, ang:0, a0:0, a1:0, phase:0, ph:0, hits:[], last:null,
             hist: CN.map(() => new Float64Array(CB)), cnt: CN.map(() => 0), out: CN.map(() => 0),
             ms: CN.map(() => new Float64Array(CMAX)), iqr: CN.map(() => null), qT:0 };
const cauchy = () => Math.tan(Math.PI * (R() - 0.5));
let caSync = () => {};
function caReset() {
  const N = CA.N, cy = new Float64Array(N), gy = new Float64Array(N);
  let s1 = 0, s2 = 0;
  for (let i = 0; i < N; i++) { s1 += cauchy(); s2 += R() < 0.5 ? -1 : 1; cy[i] = s1 / (i + 1); gy[i] = s2 / (i + 1); }
  CA.cy = cy; CA.gy = gy; CA.t = 0; CA.nCur = RM ? N : 1;
  for (let k = 0; k < CN.length; k++) { CA.hist[k].fill(0); CA.cnt[k] = 0; CA.out[k] = 0; CA.iqr[k] = null; }
  CA.hits = []; CA.last = null; CA.phase = 0; CA.ph = 0; CA.a0 = 0; CA.a1 = Math.PI * (R() - 0.5); CA.ang = 0;
}
caReset();
function caAddMeans() {
  const per = [100, 40, 15, 6];
  for (let k = 0; k < CN.length; k++) {
    const n = CN[k];
    for (let t = 0; t < per[k] && CA.cnt[k] < CMAX; t++) {
      let s = 0; for (let j = 0; j < n; j++) s += cauchy();
      const m = s / n; CA.ms[k][CA.cnt[k]] = m; CA.cnt[k]++;
      const b = Math.floor((m + CR) / (2 * CR) * CB);
      if (b >= 0 && b < CB) CA.hist[k][b]++; else CA.out[k]++;
    }
  }
}
function caQuant() {
  for (let k = 0; k < CN.length; k++) {
    if (CA.cnt[k] < 20) continue;
    const a = Array.from(CA.ms[k].subarray(0, CA.cnt[k])).sort((x, y) => x - y);
    CA.iqr[k] = [a[Math.floor(0.25 * (a.length - 1))], a[Math.floor(0.75 * (a.length - 1))]];
  }
}
function caUpdate(dt) {
  if (!CA.play) return;
  CA.t += dt;
  CA.nCur = Math.min(CA.N, Math.exp(CA.t * Math.log(CA.N) / 12));
  caAddMeans();
  CA.qT -= dt; if (CA.qT <= 0) { caQuant(); CA.qT = 0.4; }
  // laser: turn for 0.3 s, then the beam is on for 0.4 s
  CA.ph += dt;
  if (CA.phase === 0) {
    CA.ang = lerp(CA.a0, CA.a1, ease(Math.min(1, CA.ph / 0.3)));
    if (CA.ph >= 0.3) { CA.phase = 1; CA.ph = 0; CA.ang = CA.a1; CA.last = Math.tan(CA.ang); CA.hits.push(CA.last); if (CA.hits.length > 60) CA.hits.shift(); }
  } else if (CA.ph >= 0.4) { CA.phase = 0; CA.ph = 0; CA.a0 = CA.ang; CA.a1 = Math.PI * (R() - 0.5); }
}
function caGeo() {
  const pad = 18, tb = clamp(H * 0.42, 170, 380), lw = clamp(W * 0.32, 150, 420);
  const laser = { x: pad, y: pad, w: lw, h: tb };
  const run = { x: pad + lw + 14, y: pad, w: W - 2 * pad - lw - 14, h: tb };
  const by = pad + tb + 14;
  return { laser, run, mult: layoutGrid(4, { x: pad, y: by, w: W - 2 * pad, h: Math.max(80, H - by - pad) }, 12, 1.3, [4, 2, 1]) };
}
function caDrawLaser(b) {
  card(b.x, b.y, b.w, b.h);
  txt('Laser machine', b.x + 14, b.y + 24, { size: 15, w: 700 });
  const cx = b.x + b.w / 2, dist = Math.min(0.42 * (b.h - 120), b.w / 7.5), wallY = Math.max(b.y + 58, b.y + b.h * 0.42 - dist / 2), py = wallY + dist;
  const half = b.w / 2 - 12, vis = half / dist;
  // wall with unit ticks
  ctx.strokeStyle = C.ink; ctx.lineWidth = 3; line(b.x + 10, wallY, b.x + b.w - 10, wallY);
  for (let u = -Math.floor(vis); u <= Math.floor(vis); u++) {
    const x = cx + u * dist; ctx.fillStyle = C.mute; ctx.fillRect(Math.round(x), wallY - 6, 1, 6);
    if (dist > 18 || u % 2 === 0) txt(String(u).replace('-', '−'), x, wallY - 9, { size: 11, c: C.dim, a: 'center' });
  }
  ctx.fillStyle = C.d(0.65);
  for (const h of CA.hits) { const x = cx + h * dist; if (Math.abs(x - cx) <= half) ctx.fillRect(x - 1, wallY + 2, 2, 9); }
  // beam
  const a = CA.ang, dx = Math.sin(a), dy = -Math.cos(a);
  if (CA.phase === 1 && CA.last != null) {
    const hx = cx + CA.last * dist;
    let ex, ey;
    if (Math.abs(hx - cx) <= half) { ex = hx; ey = wallY; } else { const tEdge = half / Math.abs(dx); ex = cx + dx * tEdge; ey = py + dy * tEdge; }
    ctx.strokeStyle = C.data; ctx.lineWidth = 2.5; line(cx, py, ex, ey);
    if (ey === wallY) { circle(ex, wallY, 6); ctx.fillStyle = C.data; ctx.fill(); }
    else txt((CA.last > 0 ? '→ ' : '← ') + 'off the wall', CA.last > 0 ? b.x + b.w - 14 : b.x + 14, ey - 8, { size: 12, w: 700, c: C.data, a: CA.last > 0 ? 'right' : 'left' });
  }
  // laser body
  ctx.save(); ctx.translate(cx, py); ctx.rotate(a);
  rr(-7, -22, 14, 30, 4); ctx.fillStyle = C.ink; ctx.fill(); ctx.restore();
  circle(cx, py, 4); ctx.fillStyle = C.data; ctx.fill();
  txt('distance to wall = 1', cx, py + 26, { size: 11, c: C.dim, a: 'center' });
  if (CA.last != null) {
    const s = Math.abs(CA.last) >= 100 ? CA.last.toFixed(0) : CA.last.toFixed(2);
    txt('x = ' + s.replace('-', '−'), cx, b.y + b.h - 16, { size: 16, w: 700, c: CA.phase === 1 ? C.data : C.ink, a: 'center' });
  }
}
function caDrawRun(b) {
  card(b.x, b.y, b.w, b.h);
  txt(b.w > 330 ? 'Running mean of one long sequence' : 'Running mean', b.x + 14, b.y + 24, { size: 15, w: 700 });
  if (b.w > 460) {
    txt('laser hits: never settles', b.x + b.w - 14, b.y + 24, { size: 13, w: 700, c: C.data, a: 'right' });
    txt('Galton bounces ±1: settle at 0', b.x + b.w - 14, b.y + 42, { size: 13, w: 700, c: C.mute, a: 'right' });
  }
  const p = { x: b.x + 40, y: b.y + 56, w: b.w - 56, h: b.h - 56 - 34 };
  const lnN = Math.log(CA.N), X = n => p.x + Math.log(n) / lnN * p.w, Y = v => p.y + p.h / 2 - v / 5 * (p.h / 2);
  ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
  for (const v of [-4, -2, 2, 4]) { line(p.x, Y(v), p.x + p.w, Y(v)); txt(String(v).replace('-', '−'), p.x - 8, Y(v), { size: 12, c: C.mute, a: 'right', b: 'middle' }); }
  ctx.save(); ctx.strokeStyle = C.k(0.45); ctx.setLineDash([4, 5]); line(p.x, Y(0), p.x + p.w, Y(0)); ctx.restore();
  txt('0', p.x - 8, Y(0), { size: 12, c: C.mute, a: 'right', b: 'middle' });
  for (const n of (p.w > 260 ? [1, 10, 100, 1000, 5000] : [1, 10, 100, 5000])) txt(fmtInt(n), X(n), p.y + p.h + 8, { size: 12, c: C.mute, a: 'center', b: 'top' });
  const last = Math.max(1, Math.floor(CA.nCur));
  ctx.save(); ctx.beginPath(); ctx.rect(p.x, p.y - 2, p.w, p.h + 4); ctx.clip();
  for (const [arr, col, lw] of [[CA.gy, C.k(0.45), 1.5], [CA.cy, C.data, 1.8]]) {
    ctx.beginPath();
    for (let i = 0; i < last; i++) { const x = X(i + 1), y = Y(clamp(arr[i], -9, 9)); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke();
  }
  ctx.restore();
  txt('n = ' + fmtInt(last), p.x + 4, p.y - 8, { size: 13, w: 700, c: C.ink });
}
function caDrawMult(k, b) {
  card(b.x, b.y, b.w, b.h);
  const n = CN[k], N = CA.cnt[k], w = 2 * CR / CB;
  txt('Mean of n = ' + fmtInt(n) + (n === 1 ? ' hit' : ' hits'), b.x + 12, b.y + 22, { size: 14, w: 700 });
  const pb = { x: b.x + 12, y: b.y + 34, w: b.w - 24, h: Math.max(30, b.h - 34 - 50) };
  const m = mapper(pb, -CR, CR, 0, 0.42);
  if (N) {
    ctx.fillStyle = C.dataA;
    for (let i = 0; i < CB; i++) { const c = CA.hist[k][i]; if (!c) continue; const d = c / (N * w), x0 = m.X(-CR + i * w), x1 = m.X(-CR + (i + 1) * w); ctx.fillRect(x0 + 0.5, m.Y(Math.min(d, 0.45)), x1 - x0 - 1, m.Y(0) - m.Y(Math.min(d, 0.45))); }
  }
  polyFn(m, x => 1 / (Math.PI * (1 + x * x)), { c: C.xA, lw: 1.8 });
  xAxis(m, { ticks: pb.w > 200 ? [-8, -4, 0, 4, 8] : [-5, 0, 5], size: 12 });
  const iq = CA.iqr[k];
  if (iq) txt('middle 50%: ' + (iq[1] - iq[0]).toFixed(2) + ' wide', b.x + 12, pb.y + pb.h + 40, { size: 13, w: 700, c: C.ink });
}
function caDraw() {
  const g = caGeo();
  caDrawLaser(g.laser); caDrawRun(g.run);
  g.mult.forEach((b, k) => caDrawMult(k, b));
}

export const cauchyScene = {
  hash: 'cauchy',
  pause() { CA.play = false; caSync(); },
  init() {
    caSync = pp('c-play', () => CA.play, v => { CA.play = v; });
    click('c-reset', () => { caReset(); CA.play = false; caSync(); });
  },
  update: caUpdate, draw: caDraw,
  toggle() { CA.play = !CA.play; caSync(); },
  reset() { caReset(); CA.play = false; caSync(); }
};
