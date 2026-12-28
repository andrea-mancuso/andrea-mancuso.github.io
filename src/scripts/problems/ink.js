// The colours of the problem scenes, for the two themes of the page: lights in the night of the blue theme, ink on a paper model in the light one.
// INK keeps its identity, so whoever draws with it follows the theme. Colours are 'r,g,b', to be used in rgba(). A colour used in one place only is written
// there with nd(by night, by day). reink() takes the present theme and says whether it has changed: then the still parts of a picture are painted again.
const NIGHT = {
  day: false, truck: '255,179,111', drone: '99,214,202', site: '159,178,255', red: '255,107,107', good: '150,226,140', fair: '255,221,128',
  paper: '236,240,252', soft: '214,222,248', dim: '170,182,218', night: '7,11,24', ground: '10,16,36', line: '160,178,240', panel: '8,13,32', shadow: '3,5,16', wood: '226,178,120', // paper: the words; night: what is around them; panel: behind a chart
  lift: 0, // how much lighter the sides of the solid things are
  hues: ['159,178,255', '99,214,202', '255,179,111', '245,155,189', '197,163,255', '150,215,120', '255,221,128', '120,200,255', '255,140,120', '180,230,220', '214,190,150', '170,205,240'],
};
const DAY = {
  day: true, truck: '188,80,8', drone: '9,122,116', site: '40,58,168', red: '200,36,48', good: '46,124,40', fair: '150,98,0',
  paper: '20,26,46', soft: '52,60,92', dim: '88,97,130', night: '250,251,254', ground: '238,241,248', line: '70,88,170', panel: '255,255,255', shadow: '34,48,120', wood: '232,176,112',
  lift: 0.5,
  hues: ['58,80,200', '9,132,126', '214,104,22', '196,56,118', '126,78,200', '84,142,40', '188,134,0', '20,124,190', '206,68,52', '30,120,92', '134,98,48', '78,112,160'],
};
export const INK = { ...NIGHT };
export const nd = (night, day) => (INK.day ? day : night);
export const reink = () => { const day = document.documentElement.dataset.theme === 'light'; if (day === INK.day) return false; Object.assign(INK, day ? DAY : NIGHT); return true; };
