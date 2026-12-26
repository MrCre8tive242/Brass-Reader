// Written by art/export.py. Places in the 1320 × 580 instrument area.
// marks: finger-button tops (up), the six main keys, or the seven slide positions. pressed: button tops when down.
// box: [x, y, width, height] of the second picture (the pressed buttons, or the moving slide).
export interface HornPlaces { marks: number[][]; pressed?: number[][]; box?: number[] }
export const HORN_PLACES: Record<string, HornPlaces> = {
  trumpet: {marks: [[567.3, 99.1], [634.4, 102.1], [701.5, 105.1]], pressed: [[567.3, 141.7], [634.4, 144.7], [701.5, 147.7]], box: [534, 84, 204, 96]},
  mellophone: {marks: [[551.5, 225.4], [595.6, 227.4], [639.6, 229.3]], pressed: [[551.5, 257.9], [595.6, 259.9], [639.6, 261.9]], box: [528, 210, 132, 76]},
  baritone: {marks: [[507.8, 173.7], [560.0, 176.0], [612.2, 178.4]], pressed: [[507.8, 204.2], [560.0, 206.6], [612.2, 208.9]], box: [482, 158, 156, 70]},
  trombone: {marks: [[485.3, 401.0], [539.4, 401.8], [596.7, 402.6], [657.5, 403.5], [721.8, 404.5], [790.0, 405.5], [862.3, 406.5]], box: [437, 300, 493, 126]},
  sousaphone: {marks: [[725.9, 112.1], [818.2, 115.5], [910.5, 118.8]], pressed: [[725.9, 158.0], [818.2, 161.3], [910.5, 164.6]], box: [680, 98, 276, 92]},
  altoSax: {marks: [[521.0, 346.9], [569.9, 346.3], [637.0, 345.5], [814.0, 351.1], [878.1, 350.4], [945.2, 349.6]]},
  tenorSax: {marks: [[553.3, 339.0], [602.0, 338.4], [669.0, 337.6], [845.6, 342.1], [909.6, 341.4], [976.5, 340.6]]},
  clarinet: {marks: [[405.5, 264.8], [470.3, 266.0], [535.0, 267.3], [729.2, 271.0], [793.9, 272.3], [858.7, 273.5]]},
};
