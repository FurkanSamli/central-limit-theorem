// Small helpers that wire the panel buttons, segmented controls and toggles.
import { DISTS } from './core/distributions.js';

export const $ = id => document.getElementById(id);
export function seg(id, fn) {
  const el = $(id), bs = [...el.querySelectorAll('button')];
  const set = v => bs.forEach(b => b.setAttribute('aria-pressed', b.dataset.v === String(v) ? 'true' : 'false'));
  bs.forEach(b => b.addEventListener('click', () => { set(b.dataset.v); fn(b.dataset.v); }));
  return set;
}
export function tog(id, init, fn, labels) {
  const b = $(id); let v = init;
  const set = x => { v = x; b.setAttribute('aria-pressed', v ? 'true' : 'false'); if (labels) b.textContent = v ? labels[0] : labels[1]; };
  set(init);
  b.addEventListener('click', () => { set(!v); fn(v); });
  return set;
}
export const click = (id, fn) => $(id).addEventListener('click', fn);
export function fillMachineSeg(id) { $(id).innerHTML = DISTS.map((d, i) => '<button data-v="' + i + '"' + (i === 0 ? ' aria-pressed="true"' : '') + '>' + d.short + '</button>').join(''); }

// play / pause buttons: text shows the action, not the state
export function pp(id, get, set) {
  const b = $(id);
  const sync = () => { b.textContent = get() ? 'Pause' : 'Play'; };
  b.addEventListener('click', () => { set(!get()); sync(); });
  sync();
  return sync;
}

// speed slider: multiplies how fast a step runs
// log scale from 0.25x to maxSpeed(), so both slow motion and very fast runs are reachable
export function speedSlider(id, maxSpeed, set) {
  const el = $(id), out = $(id + '-o');
  const span = () => Math.log(maxSpeed() / 0.25);
  const apply = () => { const v = 0.25 * Math.exp(+el.value / 1000 * span()); set(v); out.textContent = (v < 10 ? +v.toFixed(2) : Math.round(v)) + '×'; };
  el.value = String(Math.round(1000 * Math.log(4) / span()));
  el.addEventListener('input', apply);
  apply();
  return apply;
}
