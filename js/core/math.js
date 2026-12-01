// Math helpers: easing, the normal density and CDF, random numbers, formatting, convolution.

export const TAU = Math.PI * 2, SQ2PI = Math.sqrt(TAU);
export const clamp = (x, a, b) => x < a ? a : (x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeOut = t => 1 - Math.pow(1 - t, 3);
export const easeIn = t => t * t;
export const R = Math.random;
export const RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function dnorm(x, m, s) { const z = (x - m) / s; return Math.exp(-0.5 * z * z) / (s * SQ2PI); }
function erf(x) {
  const sg = x < 0 ? -1 : 1; x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return sg * y;
}
export const Phi = z => 0.5 * (1 + erf(z / Math.SQRT2));
export const fmtInt = v => Math.round(v).toLocaleString('en-US');
export const fmtPct = v => (100 * v).toFixed(1) + '%';
const SUB = '₀₁₂₃₄₅₆₇₈₉';
export const sub = n => String(n).split('').map(c => SUB[+c] || c).join('');
// Fast mode: how many trials to add this frame. Starts near 12 per second and speeds up to 400 per second,
// so the histogram still visibly builds up.
export function fastTrials(st, dt) {
  st.fastT = (st.fastT || 0) + dt;
  st.fastAcc = (st.fastAcc || 0) + dt * Math.min(400, 12 + 35 * st.fastT);
  const k = Math.floor(st.fastAcc); st.fastAcc -= k;
  return k;
}
// run fn in small time steps so a sped-up animation still passes through every state
export function subSteps(dt, fn) { let left = dt, k = 0; while (left > 1e-9 && k < 1500) { const h = Math.min(0.05, left); fn(h); left -= h; k++; } }
export function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

// discrete convolution: the pmf of a sum of two independent lattice variables
export function conv(a, b) {
  const r = new Float64Array(a.length + b.length - 1);
  for (let i = 0; i < a.length; i++) { const ai = a[i]; if (ai < 1e-15) continue; for (let j = 0; j < b.length; j++) r[i + j] += ai * b[j]; }
  return r;
}
