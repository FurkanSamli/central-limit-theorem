// The shared canvas and small drawing helpers: text, shapes, axes, function plots, grid layout.
import { TAU } from './math.js';
import { C } from './theme.js';

const FF = '"Libre Franklin", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const font = (s, w) => (w || 500) + ' ' + Math.round(s * 10) / 10 + 'px ' + FF;
export const cv = document.getElementById('cv'), ctx = cv.getContext('2d'), fig = document.getElementById('fig');
export let W = 800, H = 500, DPR = 1;

export function txt(s, x, y, o) {
  o = o || {};
  ctx.font = font(o.size || 14, o.w || 500);
  ctx.textAlign = o.a || 'left';
  ctx.textBaseline = o.b || 'alphabetic';
  if (o.halo) { ctx.lineWidth = 5; ctx.strokeStyle = C.bg; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); }
  ctx.fillStyle = o.c || C.ink;
  ctx.fillText(s, x, y);
}
export function tw(s, size, w) { ctx.font = font(size, w); return ctx.measureText(s).width; }
export function rr(x, y, w, h, r) {
  ctx.beginPath();
  r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
}
export function line(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
export function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); }
export function mapper(b, x0, x1, y0, y1) {
  const sx = b.w / (x1 - x0), sy = b.h / (y1 - y0);
  return { X: v => b.x + (v - x0) * sx, Y: v => b.y + b.h - (v - y0) * sy, iX: p => x0 + (p - b.x) / sx, x0, x1, y0, y1, b };
}
function niceStep(range, count) {
  const raw = range / Math.max(1, count);
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
}
export function ticksFor(x0, x1, px, minPx) {
  const st = niceStep(x1 - x0, Math.max(2, Math.floor(px / (minPx || 64))));
  const a = [];
  for (let v = Math.ceil(x0 / st - 1e-9) * st; v <= x1 + 1e-9; v += st) a.push(Math.round(v / st) * st);
  return a;
}
export function fmtTick(v) {
  if (Math.abs(v) < 1e-12) return '0';
  const s = (+v.toFixed(3)).toString();
  return s.replace('-', '−');
}
export function xAxis(m, o) {
  o = o || {};
  const b = m.b, y = b.y + b.h;
  ctx.strokeStyle = C.line; ctx.lineWidth = 1;
  line(b.x, y + 0.5, b.x + b.w, y + 0.5);
  const tk = o.ticks || ticksFor(m.x0, m.x1, b.w, o.minPx);
  ctx.font = font(o.size || 13, 500); ctx.fillStyle = C.mute; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (const v of tk) {
    const px = m.X(v);
    if (px < b.x - 1 || px > b.x + b.w + 1) continue;
    ctx.fillRect(Math.round(px), y, 1, 5);
    ctx.fillText(o.f ? o.f(v) : fmtTick(v), px, y + 8);
  }
}
// plot y = f(x) on mapper m
export function polyFn(m, f, o) {
  o = o || {};
  const b = m.b;
  const x0 = o.from != null ? Math.max(o.from, m.x0) : m.x0, x1 = o.to != null ? Math.min(o.to, m.x1) : m.x1;
  if (x1 <= x0) return;
  const n = Math.max(60, Math.ceil((m.X(x1) - m.X(x0)) / 2));
  const cap = Math.min(o.cap != null ? o.cap : Infinity, m.y1 * 1.6);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const v = x0 + (x1 - x0) * i / n;
    let y = f(v);
    if (!isFinite(y) || y > cap) y = cap;
    pts.push(m.X(v), m.Y(y));
  }
  ctx.save();
  ctx.beginPath(); ctx.rect(b.x - 2, b.y - 1, b.w + 4, b.h + 2); ctx.clip();
  if (o.fill) {
    ctx.beginPath(); ctx.moveTo(pts[0], m.Y(0));
    for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.lineTo(pts[pts.length - 2], m.Y(0)); ctx.closePath();
    ctx.fillStyle = o.fill; ctx.fill();
  }
  if (!o.noStroke) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) { if (i) ctx.lineTo(pts[i], pts[i + 1]); else ctx.moveTo(pts[i], pts[i + 1]); }
    ctx.strokeStyle = o.c || C.norm; ctx.lineWidth = o.lw || 2.5; ctx.lineJoin = 'round';
    if (o.dash) ctx.setLineDash(o.dash);
    ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();
}
export function muMark(m, mu, label, size) {
  const x = m.X(mu), b = m.b;
  ctx.save(); ctx.strokeStyle = C.k(0.4); ctx.setLineDash([4, 5]); ctx.lineWidth = 1.2;
  line(x, b.y, x, b.y + b.h); ctx.restore();
  txt(label || 'μ', x + 6, b.y + (size || 14), { size: size || 14, w: 700, c: C.ink, halo: true });
}
// draws "x̄" with a real overbar, returns width
export function xbar(x, y, size, c, s) {
  ctx.font = font(size, 600); ctx.fillStyle = c; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const w = ctx.measureText('x').width;
  ctx.fillText('x', x, y);
  ctx.fillRect(x + w * 0.06, y - size * 0.7, w * 0.9, Math.max(1.3, size * 0.075));
  let tot = w;
  if (s) { ctx.font = font(size * 0.66, 600); ctx.fillText(s, x + w + 1, y + size * 0.2); tot += ctx.measureText(s).width + 2; }
  return tot;
}
export function card(x, y, w, h) { rr(x, y, w, h, 14); ctx.fillStyle = C.card; ctx.fill(); ctx.strokeStyle = C.cardEdge; ctx.lineWidth = 1; ctx.stroke(); }
// lay n boxes in a grid whose cells come closest to aspect w/h = target
export function layoutGrid(n, B, gap, target, colsList) {
  let best = null;
  for (const cols of (colsList || [5, 3, 2, 1])) {
    if (cols > n) continue;
    const rows = Math.ceil(n / cols);
    const cw = (B.w - gap * (cols - 1)) / cols, ch = (B.h - gap * (rows - 1)) / rows;
    if (cw < 140 && cols > 1) continue;
    const score = Math.abs(Math.log((cw / ch) / target));
    if (!best || score < best.score) best = { cols, rows, cw, ch, score };
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / best.cols), c = i % best.cols;
    const inRow = Math.min(best.cols, n - r * best.cols);
    const off = (best.cols - inRow) * (best.cw + gap) / 2;
    out.push({ x: B.x + off + c * (best.cw + gap), y: B.y + r * (best.ch + gap), w: best.cw, h: best.ch });
  }
  return out;
}

// match the canvas to its box in CSS pixels, drawn at device resolution
export function resizeCanvas() {
  const r = fig.getBoundingClientRect();
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = Math.max(10, Math.round(r.width)); H = Math.max(10, Math.round(r.height));
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
}
