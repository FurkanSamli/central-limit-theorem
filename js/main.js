// Entry point: navigation between the steps, keyboard shortcuts, pointer routing,
// the light/dark switch and the animation loop. Each scene module exports an object with
//   hash, init(), update(dt), draw(), toggle(), reset()
// and optionally pause(), enter(), onTheme(), touchAction and pointerDown/Move/Up handlers.
import { $, click } from './ui.js';
import { cv, ctx, fig, W, H, DPR, resizeCanvas } from './core/canvas.js';
import { C, getMode, toggleMode } from './core/theme.js';
import { clamp } from './core/math.js';
import { galtonScene } from './scenes/galton.js';
import { machinesScene } from './scenes/five-machines.js';
import { averagingScene } from './scenes/averaging.js';
import { runningScene } from './scenes/running-means.js';
import { shapesScene } from './scenes/any-shape.js';
import { theoremScene } from './scenes/theorem.js';
import { drawScene } from './scenes/draw-your-own.js';
import { cauchyScene } from './scenes/when-it-fails.js';

// order = order of the tabs and of the .sc panel sections in index.html
const SCENES = [galtonScene, machinesScene, averagingScene, runningScene, shapesScene, theoremScene, drawScene, cauchyScene];
const secs = [...document.querySelectorAll('.sc')], tabs = [...document.querySelectorAll('.tab')];
let cur = -1;
for (const s of SCENES) s.init();

// light / dark
function syncModeBtn() { $('mode').textContent = getMode() === 'dark' ? 'Light mode' : 'Dark mode'; }
click('mode', () => { toggleMode(); for (const s of SCENES) if (s.onTheme) s.onTheme(); syncModeBtn(); });
syncModeBtn();

// navigation
function go(i) {
  i = clamp(i, 0, SCENES.length - 1);
  if (i === cur) return;
  // the step you leave is paused; steps start paused unless their enter() starts them (Five machines)
  if (cur >= 0 && SCENES[cur].pause) SCENES[cur].pause();
  cur = i;
  secs.forEach((s, k) => { s.hidden = k !== i; });
  tabs.forEach((t, k) => t.setAttribute('aria-current', k === i ? 'true' : 'false'));
  // on a phone the steps are a swipeable strip: keep the current one in view
  const strip = tabs[i].parentElement;
  if (strip.scrollWidth > strip.clientWidth) strip.scrollTo({ left: tabs[i].offsetLeft - strip.clientWidth / 2 + tabs[i].offsetWidth / 2 });
  if (SCENES[i].enter) SCENES[i].enter();
  $('panel').scrollTop = 0;
  cv.style.touchAction = SCENES[i].touchAction || 'pan-y';
  $('prev').disabled = i === 0; $('next').disabled = i === SCENES.length - 1;
  try { history.replaceState(null, '', '#' + SCENES[i].hash); } catch (e) { /* sandboxed */ }
}
const byHash = h => SCENES.findIndex(s => s.hash === h);
tabs.forEach((t, k) => t.addEventListener('click', () => go(k)));
click('prev', () => go(cur - 1));
click('next', () => go(cur + 1));
window.addEventListener('hashchange', () => { const k = byHash(location.hash.slice(1)); if (k >= 0) go(k); });

// keyboard: arrows or a presentation clicker move between steps, Space plays/pauses, R resets, F fullscreen, 1-8 jump
window.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = e.target && e.target.tagName, inRange = tag === 'INPUT', k = e.key;
  const navButton = e.target.classList && (e.target.classList.contains('tab') || e.target.id === 'prev' || e.target.id === 'next');
  if (k === 'PageDown' || (k === 'ArrowRight' && !inRange)) { go(cur + 1); e.preventDefault(); if (document.activeElement) document.activeElement.blur(); }
  else if (k === 'PageUp' || (k === 'ArrowLeft' && !inRange)) { go(cur - 1); e.preventDefault(); if (document.activeElement) document.activeElement.blur(); }
  else if (k === ' ' && (tag !== 'BUTTON' || navButton)) { e.preventDefault(); SCENES[cur].toggle(); }
  else if ((k === 'r' || k === 'R') && !inRange) SCENES[cur].reset();
  else if ((k === 'f' || k === 'F') && !inRange) {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else { const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => {}); }
    } catch (err) { /* not allowed here */ }
  }
  else if (/^[1-9]$/.test(k) && +k <= SCENES.length && !inRange) go(+k - 1);
});

// pointer events go to the current scene (slice dragging, drawing a distribution)
const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
cv.addEventListener('pointerdown', e => {
  const s = SCENES[cur];
  if (!s.pointerDown) return;
  const [x, y] = pos(e);
  if (s.pointerDown(x, y)) { try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } e.preventDefault(); }
});
cv.addEventListener('pointermove', e => {
  const s = SCENES[cur];
  if (!s.pointerMove) { cv.style.cursor = 'default'; return; }
  const [x, y] = pos(e);
  cv.style.cursor = s.pointerMove(x, y) || 'default';
});
const endDrag = () => { const s = SCENES[cur]; if (s && s.pointerUp) s.pointerUp(); };
cv.addEventListener('pointerup', endDrag);
cv.addEventListener('pointercancel', endDrag);

// size and loop
const ro = new ResizeObserver(resizeCanvas);
ro.observe(fig);
resizeCanvas();
let last = performance.now(), errShown = false;
function loop(t) {
  const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  const s = SCENES[cur];
  if (s) { try { s.update(dt); s.draw(); } catch (e) { if (!errShown) { errShown = true; console.error(e); } } }
  requestAnimationFrame(loop);
}
const start = byHash(location.hash.slice(1));
go(start >= 0 ? start : 0);
requestAnimationFrame(loop);
