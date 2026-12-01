// The five example random variables and the lattice-aware histogram bins used for means.
import { clamp, R, TAU } from './math.js';

export const DISTS = [
  { id:'die', name:'Fair die', short:'Die', tex:'X ~ U(6)', type:'disc', vals:[1,2,3,4,5,6], p:[1,1,1,1,1,1].map(v => v / 6),
    mu:3.5, v:35/12, muS:'3.5', vS:'35/12', range:[0.5,6.5], lr:[0.8,6.2], ticks:[1,2,3,4,5,6], sample:() => 1 + Math.floor(R() * 6) },
  { id:'show', name:'Passenger shows up', short:'Show-up', tex:'X ~ Be(0.9)', type:'disc', vals:[0,1], p:[0.1,0.9],
    mu:0.9, v:0.09, muS:'0.9', vS:'0.09', range:[-0.5,1.5], lr:[-0.05,1.05], ticks:[0,1], sample:() => R() < 0.9 ? 1 : 0 },
  { id:'spin', name:'Spinner', short:'Spinner', tex:'X ~ U(0, 1)', type:'cont', pdf:x => (x >= 0 && x <= 1) ? 1 : 0, cdf:x => clamp(x, 0, 1),
    mu:0.5, v:1/12, muS:'0.5', vS:'1/12', range:[0,1], sup:[0,1], lr:[-0.03,1.03], ticks:[0,0.5,1], cap:1.5, sample:() => R() },
  { id:'wait', name:'Hotline waiting time', short:'Waiting time', tex:'X ~ Exp(1)', type:'cont', pdf:x => x < 0 ? 0 : Math.exp(-x),
    cdf:x => x <= 0 ? 0 : 1 - Math.exp(-x), mu:1, v:1, muS:'1', vS:'1', range:[0,5], sup:[0,8], lr:[0,3.5], ticks:[0,1,2,3,4,5], cap:1.15,
    unit:' min', sample:() => -Math.log(1 - R()) },
  { id:'pend', name:'Pendulum snapshot', short:'Pendulum', tex:'X ~ Arcsine(0, 1)', type:'cont',
    pdf:x => (x < 0 || x > 1) ? 0 : (x === 0 || x === 1) ? Infinity : 1 / (Math.PI * Math.sqrt(x * (1 - x))),
    cdf:x => x <= 0 ? 0 : x >= 1 ? 1 : 2 / Math.PI * Math.asin(Math.sqrt(x)),
    mu:0.5, v:0.125, muS:'0.5', vS:'1/8', range:[0,1], sup:[0,1], lr:[-0.03,1.03], ticks:[0,0.5,1], cap:3.2,
    sample:() => 0.5 + 0.5 * Math.sin(TAU * R()) }
];
for (const d of DISTS) d.s = Math.sqrt(d.v);
export const fmtVal = (d, v) => d.type === 'disc' ? String(v) : v.toFixed(2);

// lattice-aware histogram bins for the mean of n draws
export function binSpec(d, n, lo, hi, target) {
  lo = lo != null ? lo : d.range[0]; hi = hi != null ? hi : d.range[1]; target = target || 60;
  if (d.type === 'disc') {
    const v0 = d.vals[0], vmax = d.vals[d.vals.length - 1];
    const k = Math.max(1, Math.ceil(((hi - lo) / target) * n - 1e-9));
    const half = Math.floor(k / 2);
    const jmax = Math.round(n * (vmax - v0));
    const nb = Math.floor((jmax + half) / k) + 1;
    return { disc:true, k, w:k / n, nb, idx:(sum) => Math.floor((Math.round(sum - n * v0) + half) / k), center:i => v0 + i * k / n };
  }
  const nb = target, w = (hi - lo) / nb;
  return { disc:false, w, nb, idx:(sum) => { const i = Math.floor((sum / n - lo) / w); return (i < 0 || i >= nb) ? -1 : i; }, center:i => lo + (i + 0.5) * w };
}
