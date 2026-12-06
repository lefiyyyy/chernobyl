// Compressed recreation of the Chernobyl Exclusion Zone (approx. 1:5 scale). -Z = north, +X = east.
export const HALF = 800;
export const POI = {
  lz: { x: -105, z: -165, name: 'Landing Zone' },
  roof: { x: 352, z: 157, y: 31, name: 'Unit 3 Roof', door: { x: 376, z: 170 } },
  hut: { x: -168, z: -212, name: "Petro's Hut" },
  sign: { x: -132, z: -268, name: 'Pripyat Stele' },
  hospital: { x: -175, z: -352, w: 58, d: 16, h: 15.1, name: 'Hospital No. 126', door: { x: -175, z: -343.4 } },
  school: { x: -345, z: -372, w: 46, d: 18, h: 12.2, name: 'Middle School No. 3', door: { x: -345, z: -362.4 } },
  square: { x: -262, z: -448, name: 'Central Square' },
  palace: { x: -262, z: -484, name: 'Palace of Culture "Energetik"' },
  hotel: { x: -320, z: -470, name: 'Hotel Polissya' },
  ferris: { x: -222, z: -500, name: 'Amusement Park' },
  pool: { x: -380, z: -470, name: 'Azure Swimming Pool' },
  yanov: { x: -30, z: -92, name: 'Yanov Station' },
  redForest: { x: -360, z: 20, r: 175, name: 'Red Forest' },
  plant: { x: 250, z: 150, name: 'ChNPP' },
  ab: { x: 150, z: 92, name: 'ChNPP Admin Building', door: { x: 150, z: 83.4 } },
  stack: { x: 368, z: 122 },
  nsc: { x: 430, z: 150, name: 'New Safe Confinement' },
  unit56: { x: 520, z: 300, name: 'Reactors 5 & 6' },
  cooling: { x: 575, z: 430, r: 40, h: 68, name: 'Cooling Tower' },
  rassokha: { x: 110, z: 430, name: 'Vehicle Graveyard' },
  duga: { x: -235, z: -770, name: 'Duga Radar' },
  dugaBunker: { x: -190, z: -715, name: 'Duga Command Bunker', door: { x: -190, z: -707.6 } },
  pond: { x: 520, z: 640, name: 'Cooling Pond' },
};
// road polylines: [width, [[x,z],...]]
export const ROADS = [
  [11, [[240, 70], [120, 20], [10, -60], [-80, -150], [-130, -240], [-170, -330], [-215, -410], [-262, -448]]],
  [8, [[-110, -330], [-170, -330], [-260, -330], [-400, -330]]],
  [9, [[-110, -448], [-262, -448], [-420, -448]]],
  [8, [[-130, -540], [-262, -540], [-420, -540]]],
  [8, [[-130, -300], [-130, -560]]],
  [8, [[-262, -330], [-262, -448]]],
  [8, [[-400, -310], [-400, -560]]],
  [7, [[-130, -560], [-150, -640], [-175, -690], [-190, -712]]],
  [9, [[60, 70], [480, 70], [480, 240], [60, 240], [60, 70]]],
  [7, [[480, 240], [530, 330], [560, 380]]],
  [7, [[140, 240], [130, 340], [110, 420]]],
  [4, [[-80, -150], [-105, -165], [-150, -200], [-168, -212]]],
];
export const RAIL = [[-620, -40], [-300, -70], [-30, -95], [80, -40], [170, 30], [260, 64], [420, 64]];
// water bodies
export const WATER = [
  { type: 'rect', x0: 330, z0: 520, x1: 800, z1: 800, y: -1.6 },
  { type: 'rect', x0: 680, z0: -800, x1: 800, z1: 520, y: -1.6 },
];
// radiation hotspots (µSv/h peak, radius m)
export const HOTSPOTS = [
  { x: -360, z: 20, r: 190, v: 18 },   // Red Forest
  { x: -330, z: 60, r: 40, v: 120 },
  { x: -420, z: -20, r: 30, v: 90 },
  { x: 430, z: 150, r: 110, v: 35 },   // NSC / unit 4
  { x: 110, z: 430, r: 70, v: 60 },    // vehicle graveyard
  { x: -175, z: -352, r: 30, v: 4 },   // hospital
  { x: -40, z: -98, r: 30, v: 10 },    // yanov wagons
  { x: 575, z: 430, r: 35, v: 22 },
  { x: -235, z: -770, r: 60, v: 6 },
];
// flat building zones (height -> 0)
export const FLAT = [
  { x0: -460, z0: -600, x1: -90, z1: -290 }, { x0: 40, z0: 50, x1: 500, z1: 260 }, { x0: 450, z0: 250, x1: 640, z1: 480 },
  { x0: -400, z0: -820, x1: -60, z1: -690 }, { x0: 40, z0: 360, x1: 190, z1: 480 }, { x0: -200, z0: -240, x1: -60, z1: -140 },
  { x0: -80, z0: -120, x1: 30, z1: -70 },
];
export function radAt(x, z) {
  let v = 0.11;
  for (const h of HOTSPOTS) { const d2 = (x - h.x) ** 2 + (z - h.z) ** 2; v += h.v * Math.exp(-d2 / (h.r * h.r * 0.5)); }
  // edges of the map: lethal barrier
  const e = Math.max(Math.abs(x), Math.abs(z)) - (HALF - 60);
  if (e > 0) v += e * e * 2;
  return v;
}
