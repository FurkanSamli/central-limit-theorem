// Colour palettes for dark and light mode. C holds the active colours and is read by every drawing.

const PAL = {
  light: { bg:'#ffffff', card:'#f6f5f1', cardEdge:'#e8e4dc', line:'#c9c3ba', grid:'#ece8e1', ink:'#1c1a17', mute:'#6e6861', dim:'#a29b92',
           data:'#0f7c8a', norm:'#e4572e', peg:'#bdb6ac', face:'#ffffff', faceEdge:'#d4cec4', coin0:'#e6e2da', coin0Edge:'#cdc7bd', coin1Edge:'#0b6672',
           onData:'#ffffff', seg1:'#f2efe9', seg2:'#e2ded5', clock:'#ffffff', pill:'#ffffff', seat:'#e4e0d8', shadow:0.10,
           dRGB:'15,124,138', nRGB:'228,87,46', kRGB:'28,26,23' },
  dark:  { bg:'#2a2927', card:'#33322f', cardEdge:'#45433e', line:'#6a665f', grid:'#3c3b37', ink:'#eceae5', mute:'#aba59c', dim:'#827c73',
           data:'#56bfcb', norm:'#f47f59', peg:'#76726a', face:'#f1eee9', faceEdge:'#8a857d', coin0:'#4b4945', coin0Edge:'#625f58', coin1Edge:'#3a9aa6',
           onData:'#16211f', seg1:'#3d3c38', seg2:'#4a4843', clock:'#383733', pill:'#2f2e2b', seat:'#4a4844', shadow:0.35,
           dRGB:'86,191,203', nRGB:'244,127,89', kRGB:'236,234,229' }
};
export const C = {
  d: a => 'rgba(' + C.dRGB + ',' + a + ')',
  n: a => 'rgba(' + C.nRGB + ',' + a + ')',
  k: a => 'rgba(' + C.kRGB + ',' + a + ')'
};
function setPalette(mode) {
  Object.assign(C, PAL[mode] || PAL.dark);
  C.dataA = C.d(mode === 'light' ? 0.55 : 0.6); C.dataB = C.d(mode === 'light' ? 0.14 : 0.2);
  C.normA = C.n(mode === 'light' ? 0.16 : 0.2); C.xA = C.k(0.78);
}
let MODE = 'dark';
try { const m = localStorage.getItem('clt-mode'); if (m === 'light' || m === 'dark') MODE = m; } catch (e) { /* storage blocked */ }
document.documentElement.setAttribute('data-mode', MODE);
setPalette(MODE);
export function getMode() { return MODE; }
export function toggleMode() {
  MODE = MODE === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-mode', MODE);
  setPalette(MODE);
  try { localStorage.setItem('clt-mode', MODE); } catch (e) { /* storage blocked */ }
}
