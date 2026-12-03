// Step 6: the theorem and the airline overbooking example.
import { ctx, H, line, mapper, polyFn, rr, tw, txt, W, xAxis } from '../core/canvas.js';
import { clamp, dnorm, ease, easeIn, easeOut, fmtInt, fmtPct, lerp, Phi, R, shuffle } from '../core/math.js';
import { C } from '../core/theme.js';
import { $, click, tog } from '../ui.js';

const AL = { seats:new Uint8Array(400), rev:new Uint8Array(400), order:[], t:0, boarding:false, shown:0, S:null, Sfinal:0,
             flights:0, cnt:new Float64Array(401), thr:372, pmf:null, cdf:null, flightNo:0, drop:null, pending:0, showExact:false, showNorm:false };
(function () {
  const n = 400, p = 0.9, lp = new Float64Array(n + 1);
  lp[0] = n * Math.log(1 - p);
  for (let k = 0; k < n; k++) lp[k + 1] = lp[k] + Math.log((n - k) / (k + 1)) + Math.log(p / (1 - p));
  const pm = new Float64Array(n + 1), cd = new Float64Array(n + 1);
  let c = 0;
  for (let k = 0; k <= n; k++) { pm[k] = Math.exp(lp[k]); c += pm[k]; cd[k] = c; }
  AL.pmf = pm; AL.cdf = cd;
})();
function alReset() { AL.rev.fill(0); AL.boarding = false; AL.S = null; AL.flights = 0; AL.cnt.fill(0); AL.flightNo = 0; AL.drop = null; AL.shown = 0; AL.pending = 0; }
function alNewSeats() { let S = 0; for (let i = 0; i < 400; i++) { AL.seats[i] = R() < 0.9 ? 1 : 0; S += AL.seats[i]; } return S; }
function alBoard() {
  if (AL.boarding || AL.drop || AL.pending) return;
  AL.Sfinal = alNewSeats(); AL.rev.fill(0);
  AL.order = shuffle(Array.from({ length: 400 }, (_, i) => i));
  AL.t = 0; AL.boarding = true; AL.shown = 0; AL.S = 0; AL.flightNo++;
}
// many flights: added over about three seconds so the histogram visibly grows
function alSim(k) {
  // finish a flight that is still boarding or falling, then start the batch
  if (AL.boarding) { for (; AL.shown < 400; AL.shown++) { const i = AL.order[AL.shown]; AL.rev[i] = 1; if (AL.seats[i]) AL.S++; } AL.boarding = false; AL.drop = { S: AL.Sfinal, t: 1 }; }
  if (AL.drop) { AL.cnt[AL.drop.S]++; AL.flights++; AL.drop = null; }
  AL.pending += k; AL.simT = 0;
}
function alUpdate(dt) {
  if (AL.pending > 0) {
    AL.simT = (AL.simT || 0) + dt;
    const rate = Math.min(300, 25 + 50 * AL.simT);
    const k = Math.min(AL.pending, Math.max(1, Math.round(rate * dt)));
    for (let f = 0; f < k - 1; f++) { let S = 0; for (let i = 0; i < 400; i++) if (R() < 0.9) S++; AL.cnt[S]++; }
    const S = alNewSeats(); AL.cnt[S]++;
    AL.flights += k; AL.flightNo += k; AL.pending -= k;
    AL.rev.fill(1); AL.shown = 400; AL.S = S;
  }
  if (AL.boarding) {
    AL.t += dt;
    const q = Math.min(1, AL.t / 1.6), k = Math.floor(easeOut(q) * 400);
    for (; AL.shown < k; AL.shown++) { const i = AL.order[AL.shown]; AL.rev[i] = 1; if (AL.seats[i]) AL.S++; }
    if (q >= 1) { for (; AL.shown < 400; AL.shown++) { const i = AL.order[AL.shown]; AL.rev[i] = 1; if (AL.seats[i]) AL.S++; } AL.boarding = false; AL.drop = { S: AL.Sfinal, t: 0 }; }
  }
  if (AL.drop) { AL.drop.t += dt / 0.6; if (AL.drop.t >= 1) { AL.cnt[AL.drop.S]++; AL.flights++; AL.drop = null; } }
}
function alGeo() {
  const pad = 18, pb = clamp(H * 0.3, 110, 220), band = W > 760 ? 64 : 104;
  const plane = { x: pad, y: pad + 30, w: W - 2 * pad, h: pb - 30 };
  const readY = pad + pb + 16;
  const plot = { x: pad + 10, y: readY + band, w: W - 2 * pad - 20, h: Math.max(60, H - (readY + band) - 50) };
  return { plane, plot, readY, band };
}
function alDrawPlane(P) {
  const nose = Math.min(P.h * 0.9, P.w * 0.1), tail = Math.min(P.h * 0.7, P.w * 0.07);
  const bx = P.x + tail, bw = P.w - tail - nose, cy = P.y + P.h / 2;
  // fuselage
  ctx.beginPath();
  ctx.moveTo(P.x, P.y + P.h * 0.3);
  ctx.lineTo(bx, P.y); ctx.lineTo(bx + bw, P.y);
  ctx.bezierCurveTo(bx + bw + nose * 0.75, P.y, P.x + P.w, cy - P.h * 0.2, P.x + P.w, cy);
  ctx.bezierCurveTo(P.x + P.w, cy + P.h * 0.2, bx + bw + nose * 0.75, P.y + P.h, bx + bw, P.y + P.h);
  ctx.lineTo(bx, P.y + P.h); ctx.lineTo(P.x, P.y + P.h * 0.7); ctx.closePath();
  ctx.fillStyle = C.card; ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 1.5; ctx.stroke();
  // seats: 40 columns x 10 seats (3-4-3)
  const colW = bw * 0.96 / 40, units = 10 + 1.4, rowH = (P.h * 0.86) / units;
  const ss = Math.max(2, Math.min(colW * 0.74, rowH * 0.8));
  const x0 = bx + bw * 0.02, y0 = P.y + P.h * 0.07;
  for (let i = 0; i < 400; i++) {
    const col = Math.floor(i / 10), r = i % 10, yu = r + (r >= 3 ? 0.7 : 0) + (r >= 7 ? 0.7 : 0);
    const x = x0 + col * colW + (colW - ss) / 2, y = y0 + yu * rowH + (rowH - ss) / 2;
    if (!AL.rev[i]) { ctx.fillStyle = C.seat; ctx.fillRect(x, y, ss, ss); }
    else if (AL.seats[i]) { ctx.fillStyle = C.data; ctx.fillRect(x, y, ss, ss); }
    else { ctx.strokeStyle = C.k(0.35); ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, ss - 1, ss - 1); }
  }
}
function alDraw() {
  const g = alGeo(), P = g.plane;
  // header
  if (AL.S == null) txt('Each seat is one ticket. Press “Board one flight”.', P.x, P.y - 12, { size: 16, w: 600, c: C.mute });
  else {
    const t1 = 'Flight ' + fmtInt(AL.flightNo) + ':  ';
    txt(t1, P.x, P.y - 12, { size: 16, w: 600, c: C.mute });
    const w1 = tw(t1, 16, 600);
    txt(AL.S + ' of 400 showed up', P.x + w1, P.y - 12, { size: 16, w: 700, c: C.data });
    if (!AL.boarding && P.w > 560) txt((400 - AL.S) + ' empty seats', P.x + P.w, P.y - 12, { size: 15, c: C.mute, a: 'right' });
  }
  alDrawPlane(P);
  // readouts
  const t = AL.thr, z = (t - 360) / 6, ex = AL.cdf[t], ap = Phi(z);
  let below = 0; for (let k = 0; k <= t; k++) below += AL.cnt[k];
  const items = [
    ['exact (binomial)', fmtPct(ex), C.data],
    ['CLT: Φ(' + z.toFixed(2) + ')', fmtPct(ap), C.norm],
    ['simulated', AL.flights ? fmtInt(below) + ' / ' + fmtInt(AL.flights) + ' = ' + fmtPct(below / AL.flights) : 'no flights yet', C.ink]
  ];
  const ry = g.readY;
  txt('P(S₄₀₀ ≤ ' + t + ')', g.plot.x, ry + 22, { size: 20, w: 700 });
  if (g.band <= 64) {
    let x = g.plot.x + tw('P(S₄₀₀ ≤ 385)', 20, 700) + 34;
    const colw = (g.plot.x + g.plot.w - x) / 3;
    for (const [lab, val, c] of items) { txt(lab, x, ry + 8, { size: 13, c: C.mute }); txt(val, x, ry + 30, { size: 19, w: 700, c }); x += colw; }
  } else {
    let y = ry + 46;
    for (const [lab, val, c] of items) { txt(lab, g.plot.x, y, { size: 14, c: C.mute }); txt(val, g.plot.x + g.plot.w, y, { size: 16, w: 700, c, a: 'right' }); y += 21; }
  }
  // plot: the histogram of simulated flights grows; exact binomial and normal curve are switched on to compare
  const pb = g.plot, k0 = 329, k1 = 392;
  const ymax = AL.pmf[360] * 1.25;
  const m = mapper(pb, k0 - 0.5, k1 + 0.5, 0, ymax), base = m.Y(0);
  const binPx = m.X(1) - m.X(0);
  let maxC = 0; for (let k = k0; k <= k1; k++) maxC = Math.max(maxC, AL.cnt[k]);
  const unitFor = (N, mc) => Math.min(binPx * 0.9, N ? pb.h / (ymax * N) : Infinity, mc ? pb.h * 0.94 / mc : Infinity);
  const unit = unitFor(AL.flights, maxC);
  if (AL.showNorm) polyFn(m, x => dnorm(x, 360, 6), { to: t, fill: C.normA, noStroke: true });
  if (AL.flights) {
    ctx.save(); ctx.beginPath(); ctx.rect(pb.x, pb.y - 4, pb.w, pb.h + 4); ctx.clip();
    for (let k = k0; k <= k1; k++) {
      const c = AL.cnt[k]; if (!c) continue;
      const x0 = m.X(k - 0.45), x1 = m.X(k + 0.45);
      ctx.fillStyle = k <= t ? C.d(0.8) : C.d(0.3);
      if (unit >= 7) { for (let j = 0; j < c; j++) { rr(x0, base - (j + 1) * unit + 1, x1 - x0, unit - 2, 2); ctx.fill(); } }
      else ctx.fillRect(x0, base - c * unit, x1 - x0, c * unit);
    }
    ctx.restore();
  } else {
    txt('Board a flight or simulate many: each flight lands here as one block.', pb.x + pb.w * 0.42, pb.y + pb.h * 0.45, { size: 16, c: C.mute, a: 'center', halo: true });
  }
  if (AL.showExact) {
    ctx.save(); ctx.beginPath(); ctx.moveTo(m.X(k0 - 0.5), base);
    for (let k = k0; k <= k1; k++) { const h = AL.pmf[k]; ctx.lineTo(m.X(k - 0.5), m.Y(h)); ctx.lineTo(m.X(k + 0.5), m.Y(h)); }
    ctx.lineTo(m.X(k1 + 0.5), base);
    ctx.strokeStyle = C.k(0.75); ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
  }
  if (AL.showNorm) {
    polyFn(m, x => dnorm(x, 360, 6), { c: C.norm, lw: 3 });
    txt('N(360, 6²)', m.X(366) + 8, m.Y(dnorm(366, 360, 6)) - 4, { size: 15, w: 700, c: C.norm, halo: true });
  }
  ctx.save(); ctx.strokeStyle = C.ink; ctx.setLineDash([5, 5]); ctx.lineWidth = 1.5; line(m.X(t), pb.y, m.X(t), pb.y + pb.h); ctx.restore();
  txt('t = ' + t, m.X(t) + 6, pb.y + 14, { size: 14, w: 700, c: C.ink, halo: true });
  xAxis(m, { ticks: [330, 340, 350, 360, 370, 380, 390] });
  if (pb.w > 560) txt('number of passengers who show up', pb.x + pb.w, pb.y + pb.h + 40, { size: 13, c: C.dim, a: 'right' });
  if (AL.flights) txt(unit >= 7 ? 'each block: one simulated flight' : 'bars: share of ' + fmtInt(AL.flights) + (AL.flights === 1 ? ' simulated flight' : ' simulated flights'), pb.x, pb.y + pb.h + 40, { size: 13, c: C.dim });
  // dropping flight
  if (AL.drop) {
    const q = easeIn(clamp(AL.drop.t, 0, 1)), ex2 = m.X(AL.drop.S);
    const u2 = unitFor(AL.flights + 1, Math.max(maxC, AL.cnt[AL.drop.S] + 1));
    const ey = base - (AL.cnt[AL.drop.S] + 0.5) * u2;
    const x = lerp(P.x + P.w / 2, ex2, ease(clamp(AL.drop.t * 1.4, 0, 1))), y = lerp(P.y + P.h, ey, q);
    const w = Math.max(6, binPx * 0.9), h = Math.max(6, Math.min(w, u2 - 2));
    rr(x - w / 2, y - h / 2, w, h, 2); ctx.fillStyle = C.data; ctx.fill();
  }
}

export const theoremScene = {
  hash: 'flight',
  init() {
    click('al-board', () => alBoard());
    click('al-sim', () => alSim(1000));
    click('al-reset', () => alReset());
    tog('al-exact', false, v => { AL.showExact = v; });
    tog('al-norm', false, v => { AL.showNorm = v; });
    $('al-t').addEventListener('input', e => { AL.thr = +e.target.value; $('al-t-o').textContent = AL.thr; });
  },
  update: alUpdate, draw: alDraw,
  toggle: alBoard,
  reset: alReset
};
