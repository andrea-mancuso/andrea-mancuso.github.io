// The colours of the maps, for the two themes of the page. The sea is the page itself, so that a map has no border.
// On the dark page streets, coasts and routes are light added to the picture; on the light page they are ink (see MIX_F in scene.js),
// so there a colour says how much of the paper it takes away.
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const ink = (h, k = 1) => rgb(h).map((v) => Math.min(1, (-Math.log(Math.max(v, 0.01)) / 2.4) * k));

const DARK = {
  paper: false, bloom: undefined,
  night: rgb('#0c1121'), indigo: rgb('#0f1730'), plum: rgb('#0f1730'), orange: rgb('#0f1730'), amber: rgb('#0f1730'), sun: rgb('#0f1730'),
  sea: rgb('#0c1121'), land: rgb('#16203f'), street: rgb('#5a72c4'), main: rgb('#b9c5f5'), pulse: rgb('#cfd8ff'), lamp: rgb('#f3d8b4'), coast: rgb('#7f93d6'), hill: rgb('#7488cf'), arc: rgb('#63d6ca'), town: rgb('#dfe5ff'), town2: rgb('#ffe9cf'),
};
const LIGHT = {
  paper: true, bloom: 0.12,
  night: rgb('#f7f8fb'), indigo: rgb('#f7f8fb'), plum: rgb('#f7f8fb'), orange: rgb('#f7f8fb'), amber: rgb('#f7f8fb'), sun: rgb('#f7f8fb'),
  sea: rgb('#f7f8fb'), land: rgb('#e4e9f4'), street: ink('#5a6cb8'), main: ink('#1f2c86'), pulse: ink('#1f2c86'), lamp: ink('#b0500d', 0.5), coast: ink('#4a5cab'), hill: ink('#6f7fc0', 0.7), arc: ink('#0b7774'), town: ink('#2b3a94', 0.8), town2: ink('#1f2c86'),
};
export const isDark = () => document.documentElement.dataset.theme === 'dark';
/** The colours of the present theme, in an object that keeps its identity when the theme changes: see recolour(). */
export const colours = (own = {}) => Object.assign({}, isDark() ? DARK : LIGHT, (isDark() ? own.dark : own.light) || {});
export const recolour = (c, own) => { for (const k of Object.keys(c)) delete c[k]; Object.assign(c, colours(own)); };
export { rgb, ink };
