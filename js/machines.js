// The animated random machines: die, show-up coin, spinner, hotline clock and pendulum.
import { circle, ctx, font, line, rr, tw, txt } from './core/canvas.js';
import { fmtVal } from './core/distributions.js';
import { easeOut, lerp, R, TAU } from './core/math.js';
import { C } from './core/theme.js';

const PW = TAU / 1.7; // pendulum angular speed
export function newMachine(d) {
  return { d, t:0, dur:0, anim:false, val:null, pend:null, cb:null, clock:R() * 10, a:0, a0:0, a1:0,
           face:1 + Math.floor(R() * 6), faceT:0, flash:0, ticks:[], ghost:null, amp:1, ampT:1 };
}
const pendPos = m => 0.5 + 0.5 * m.amp * Math.sin(m.clock * PW);
// amplitude eases toward ampT: a paused pendulum swings out slowly, a resumed one picks up again
function mDamp(m, dt) { m.amp += (m.ampT - m.amp) * Math.min(1, dt * (m.ampT > m.amp ? 2.2 : 0.8)); }
// keeps the clock and damping running without advancing a draw
export function mIdle(m, dt) { m.clock += dt; mDamp(m, dt); m.flash = Math.max(0, m.flash - dt * 1.8); }
export function mStart(m, val, dur, cb) {
  m.anim = true; m.t = 0; m.dur = Math.max(0.03, dur); m.pend = val; m.cb = cb || null;
  if (m.d.id === 'spin') {
    m.a0 = ((m.a % TAU) + TAU) % TAU;
    let a1 = (val == null ? R() : val) * TAU;
    const minTurn = dur > 0.4 ? 2 * TAU : 0.35 * TAU;
    while (a1 < m.a0 + minTurn) a1 += TAU;
    m.a1 = a1;
  }
}
function mFinish(m, v) {
  const id = m.d.id;
  m.val = v; m.flash = 1;
  if (id === 'die') m.face = v;
  else if (id === 'spin') m.a = v * TAU;
  else if (id === 'pend') { m.ghost = v; m.ticks.push(v); if (m.ticks.length > 90) m.ticks.shift(); }
}
export function mUpdate(m, dt) {
  m.clock += dt;
  mDamp(m, dt);
  m.flash = Math.max(0, m.flash - dt * 1.8);
  if (!m.anim) return;
  m.t += dt;
  const u = Math.min(1, m.t / m.dur), id = m.d.id;
  if (id === 'die') { m.faceT -= dt; if (m.faceT <= 0) { m.face = 1 + Math.floor(R() * 6); m.faceT = 0.075; } }
  if (id === 'spin') m.a = lerp(m.a0, m.a1, easeOut(u));
  if (u >= 1) {
    m.anim = false;
    let v = m.pend;
    if (v == null) v = id === 'pend' ? pendPos(m) : m.d.sample();
    mFinish(m, v);
    const cb = m.cb; m.cb = null;
    if (cb) cb(v);
  }
}
export function mInstant(m, v) { m.anim = false; m.cb = null; mFinish(m, v); m.flash = 0.45; }

export function drawMachine(m, b) {
  ctx.save();
  const id = m.d.id;
  if (id === 'die') drawDie(m, b);
  else if (id === 'show') drawCoin(m, b);
  else if (id === 'spin') drawSpin(m, b);
  else if (id === 'wait') drawWait(m, b);
  else drawPend(m, b);
  ctx.restore();
}
const PIPS = { 1:[[0,0]], 2:[[-1,-1],[1,1]], 3:[[-1,-1],[0,0],[1,1]], 4:[[-1,-1],[1,-1],[-1,1],[1,1]],
               5:[[-1,-1],[1,-1],[0,0],[-1,1],[1,1]], 6:[[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]] };
function drawDie(m, b) {
  const cx = b.x + b.w / 2, cy = b.y + b.h * 0.47, s = Math.min(b.w, b.h), side = s * 0.5;
  let ang = 0, lift = 0;
  if (m.anim) { const u = Math.min(1, m.t / m.dur); ang = Math.sin(m.t * 21) * 0.55 * (1 - u); lift = Math.abs(Math.sin(u * Math.PI * 2)) * side * 0.32 * (1 - u * 0.6); }
  ctx.fillStyle = 'rgba(0,0,0,' + C.shadow + ')';
  ctx.beginPath(); ctx.ellipse(cx, cy + side * 0.64, side * 0.52 * (1 - 0.3 * lift / side), side * 0.09, 0, 0, TAU); ctx.fill();
  ctx.translate(cx, cy - lift); ctx.rotate(ang);
  if (m.flash > 0 && !m.anim) { ctx.strokeStyle = C.d((m.flash * 0.9).toFixed(3)); ctx.lineWidth = 3; rr(-side / 2 - 6, -side / 2 - 6, side + 12, side + 12, side * 0.25); ctx.stroke(); }
  rr(-side / 2, -side / 2, side, side, side * 0.2); ctx.fillStyle = C.face; ctx.fill(); ctx.strokeStyle = C.faceEdge; ctx.lineWidth = 1.5; ctx.stroke();
  const g = ctx.createLinearGradient(-side / 2, -side / 2, side / 2, side / 2);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.06)');
  ctx.fillStyle = g; rr(-side / 2, -side / 2, side, side, side * 0.2); ctx.fill();
  const f = m.anim ? m.face : (m.val != null ? m.val : m.face);
  const o = side * 0.27, pr = side * 0.085;
  ctx.fillStyle = '#1c1a17';
  for (const [i, j] of (PIPS[f] || [])) { circle(i * o, j * o, pr); ctx.fill(); }
}
function drawCoin(m, b) {
  const cx = b.x + b.w / 2, cy = b.y + b.h * 0.48, s = Math.min(b.w, b.h), r = s * 0.27;
  let sx = 1, lift = 0, face = m.val != null ? m.val : 1;
  if (m.anim) {
    const u = Math.min(1, m.t / m.dur), ph = u * Math.PI * 8;
    sx = Math.cos(ph); lift = Math.sin(u * Math.PI) * s * 0.2;
    face = (Math.floor((ph + Math.PI / 2) / Math.PI) % 2 === 0) ? 1 : 0;
  }
  ctx.fillStyle = 'rgba(0,0,0,' + C.shadow + ')';
  ctx.beginPath(); ctx.ellipse(cx, cy + r + s * 0.08, r * (1 - 0.6 * lift / s), r * 0.15, 0, 0, TAU); ctx.fill();
  if (m.flash > 0 && !m.anim) { ctx.strokeStyle = C.d((m.flash * 0.9).toFixed(3)); ctx.lineWidth = 3; circle(cx, cy, r + 7); ctx.stroke(); }
  ctx.translate(cx, cy - lift); ctx.scale(Math.max(0.06, Math.abs(sx)), 1);
  circle(0, 0, r); ctx.fillStyle = face ? C.data : C.coin0; ctx.fill();
  ctx.lineWidth = r * 0.1; ctx.strokeStyle = face ? C.coin1Edge : C.coin0Edge; ctx.stroke();
  circle(0, 0, r * 0.76); ctx.lineWidth = 1.5; ctx.strokeStyle = face ? 'rgba(255,255,255,0.5)' : C.k(0.15); ctx.stroke();
  ctx.font = font(r * 0.9, 700); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = face ? C.onData : C.ink; ctx.fillText(face ? '1' : '0', 0, r * 0.06);
}
function drawSpin(m, b) {
  const cx = b.x + b.w / 2, cy = b.y + b.h * 0.5, s = Math.min(b.w, b.h), r = s * 0.38, segs = 20;
  for (let i = 0; i < segs; i++) {
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, -Math.PI / 2 + i * TAU / segs, -Math.PI / 2 + (i + 1) * TAU / segs); ctx.closePath();
    ctx.fillStyle = i % 2 ? C.seg1 : C.seg2; ctx.fill();
  }
  circle(cx, cy, r); ctx.lineWidth = 2; ctx.strokeStyle = C.line; ctx.stroke();
  ctx.font = font(Math.max(10, r * 0.17), 600); ctx.fillStyle = C.mute; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [v, l] of [[0, '0'], [0.25, '.25'], [0.5, '.5'], [0.75, '.75']]) { const a = v * TAU; ctx.fillText(l, cx + Math.sin(a) * r * 0.72, cy - Math.cos(a) * r * 0.72); }
  const a = m.a, px = cx + Math.sin(a) * r * 0.88, py = cy - Math.cos(a) * r * 0.88;
  if (!m.anim && m.val != null && m.flash > 0) {
    ctx.strokeStyle = C.d(m.flash.toFixed(3)); ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(cx, cy, r + 6, -Math.PI / 2 + a - 0.1, -Math.PI / 2 + a + 0.1); ctx.stroke();
  }
  ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(2.5, r * 0.05); ctx.lineCap = 'round'; line(cx, cy, px, py);
  ctx.save(); ctx.translate(px, py); ctx.rotate(a);
  ctx.beginPath(); ctx.moveTo(0, -r * 0.09); ctx.lineTo(-r * 0.07, r * 0.05); ctx.lineTo(r * 0.07, r * 0.05); ctx.closePath();
  ctx.fillStyle = C.ink; ctx.fill(); ctx.restore();
  circle(cx, cy, r * 0.08); ctx.fillStyle = C.data; ctx.fill();
}
function drawWait(m, b) {
  const cx = b.x + b.w / 2, cy = b.y + b.h * 0.5, s = Math.min(b.w, b.h), r = s * 0.35;
  const el = m.anim ? (m.pend || 0) * Math.min(1, m.t / m.dur) : (m.val || 0);
  if (!m.anim && m.val != null && m.flash > 0) {
    for (let k = 0; k < 2; k++) { const q = (1 - m.flash) + k * 0.25; ctx.strokeStyle = C.d((m.flash * (0.6 - k * 0.25)).toFixed(3)); ctx.lineWidth = 2; circle(cx, cy, r * (1.12 + q * 0.3)); ctx.stroke(); }
  }
  circle(cx, cy, r); ctx.fillStyle = C.clock; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = C.line; ctx.stroke();
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * TAU, big = i % 4 === 0;
    ctx.strokeStyle = big ? C.mute : C.dim; ctx.lineWidth = big ? 2 : 1;
    line(cx + Math.sin(a) * r * (big ? 0.78 : 0.85), cy - Math.cos(a) * r * (big ? 0.78 : 0.85), cx + Math.sin(a) * r * 0.93, cy - Math.cos(a) * r * 0.93);
  }
  ctx.font = font(Math.max(9, r * 0.15), 600); ctx.fillStyle = C.dim; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; ctx.fillText(String(k), cx + Math.sin(a) * r * 0.62, cy - Math.cos(a) * r * 0.62); }
  const laps = el / 5, frac = laps % 1;
  ctx.lineCap = 'round';
  if (laps >= 1) { ctx.strokeStyle = C.d(0.35); ctx.lineWidth = r * 0.09; circle(cx, cy, r * 1.06); ctx.stroke(); }
  if (el > 0) { ctx.strokeStyle = C.data; ctx.lineWidth = r * 0.09; ctx.beginPath(); ctx.arc(cx, cy, r * 1.06, -Math.PI / 2, -Math.PI / 2 + frac * TAU); ctx.stroke(); }
  const ha = laps * TAU;
  ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(2, r * 0.045); line(cx, cy, cx + Math.sin(ha) * r * 0.72, cy - Math.cos(ha) * r * 0.72);
  circle(cx, cy, r * 0.06); ctx.fillStyle = C.ink; ctx.fill();
  txt(el.toFixed(2), cx, cy + r * 0.42, { size: Math.max(11, r * 0.24), w: 700, a: 'center', b: 'middle', c: m.anim ? C.mute : C.ink });
}
function drawPend(m, b) {
  const cx = b.x + b.w / 2, top = b.y + b.h * 0.05, L = b.h * 0.64, A = Math.min(b.w * 0.4, L * 0.62);
  const br = Math.max(5, Math.min(b.w, b.h) * 0.06);
  const P = u => { const x = cx + (u * 2 - 1) * A; return [x, top + Math.sqrt(L * L - (x - cx) * (x - cx))]; };
  const ry = top + L + br + b.h * 0.07;
  ctx.strokeStyle = C.grid; ctx.lineWidth = 1.5; ctx.beginPath();
  for (let i = 0; i <= 40; i++) { const [x, y] = P(i / 40); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
  ctx.stroke();
  ctx.strokeStyle = C.line; ctx.lineWidth = 1.5; line(cx - A, ry, cx + A, ry);
  ctx.font = font(Math.max(10, br * 1.25), 600); ctx.fillStyle = C.mute; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (const v of [0, 0.5, 1]) { const x = cx + (v * 2 - 1) * A; ctx.fillRect(x - 0.5, ry - 3, 1, 7); ctx.fillText(String(v), x, ry + 7); }
  ctx.fillStyle = C.d(0.6);
  for (const v of m.ticks) { const x = cx + (v * 2 - 1) * A; ctx.fillRect(x - 0.75, ry - 13, 1.5, 10); }
  if (m.ghost != null && m.flash > 0) {
    const [gx, gy] = P(m.ghost);
    ctx.globalAlpha = Math.min(1, m.flash * 1.2); ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
    circle(gx, gy, br + 3); ctx.stroke();
    ctx.setLineDash([3, 4]); line(gx, gy + br + 4, gx, ry - 3); ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = C.mute; rr(cx - 16, top - 4, 32, 5, 2); ctx.fill();
  const [x, y] = P(pendPos(m));
  ctx.strokeStyle = C.mute; ctx.lineWidth = 2; line(cx, top, x, y);
  circle(x, y, br); ctx.fillStyle = C.data; ctx.fill();
  circle(x - br * 0.3, y - br * 0.3, br * 0.33); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fill();
  if (m.flash > 0.82) { ctx.fillStyle = C.d(((m.flash - 0.82) * 0.3).toFixed(3)); rr(b.x, b.y, b.w, b.h, 10); ctx.fill(); }
}
export function valueLabel(m, x, y, size) {
  const d = m.d;
  if (m.val == null) { txt('waiting for a draw', x, y, { size: size * 0.8, c: C.dim, a: 'center' }); return; }
  let s = fmtVal(d, m.val) + (d.unit || '');
  if (d.id === 'show') s += m.val ? ' (shows up)' : ' (no-show)';
  const w1 = tw('x = ', size, 500), w2 = tw(s, size, 700), x0 = x - (w1 + w2) / 2;
  txt('x = ', x0, y, { size, w: 500, c: C.mute });
  txt(s, x0 + w1, y, { size, w: 700, c: m.anim ? C.dim : (m.flash > 0.25 ? C.data : C.ink) });
}
