// The colours of the opening, for the two themes of the page: light on the night of the blue theme, ink on paper in the light one.
// PEN keeps its identity, so whoever draws with it follows the theme: see repen(). Colours are 'r,g,b', to be used in rgba().
const NIGHT = {
  truck: '255,179,111', cargo: '255,196,140', drone: '99,214,202', arms: '234,255,251', hub: '255,255,255', shadow: '0,0,0', // truck and drone
  parcel: '236,240,252', site: '159,178,255', idle: '150,160,190', mine: '255,255,255', lamp: '255,255,255', // parcels still to be assigned, possible sites, people not reached yet, the reader's service
  street: '122,142,226', node: '190,203,255', coast: '159,178,255', car: '236,240,252', car2: '255,170,140', paper: false, lift: 0,
  hues: ['159,178,255', '99,214,202', '255,179,111', '245,155,189', '197,163,255', '150,215,120'],
};
const PAPER = {
  truck: '208,98,18', cargo: '232,140,62', drone: '9,128,122', arms: '8,74,72', hub: '8,74,72', shadow: '31,44,134',
  parcel: '98,108,140', site: '31,44,134', idle: '98,108,140', mine: '20,26,46', lamp: '255,255,255',
  street: '64,82,168', node: '52,68,156', coast: '40,56,150', car: '31,44,134', car2: '208,98,18', paper: true, lift: 0.42, // lift: how much lighter the sides of the solid things are
  hues: ['52,72,190', '9,128,122', '208,98,18', '190,52,112', '122,72,196', '74,132,34'],
};
export const PEN = { ...NIGHT };
/** Takes the colours of the present theme. */
export const repen = () => Object.assign(PEN, document.documentElement.dataset.theme === 'light' ? PAPER : NIGHT);
