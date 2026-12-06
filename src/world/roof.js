import { MAT } from '../gfx/materials.js';
import { box, cyl, xf } from '../gfx/geo.js';
import { POI } from './mapdata.js';
import * as P from './props.js';
import { Decals, DC } from '../gfx/decals.js';
import { bakeCorpse } from '../game/enemies.js';

// Roof of the Unit 3 main block ("the roof next to the stack"): helicopter touchdown, warm-up fight,
// stairwell head-house leading down into the plant.
export function buildRoof(area, kit, batch, world, group, base) {
  const Y = base + 30.6 + 0.45;                 // walkable roof surface
  const X0 = 255, X1 = 385, Z0 = 110, Z1 = 180;  // block footprint
  POI.roof.y = Y; area.roofY = Y;
  world.add((X0 + X1) / 2, Y - 0.22, (Z0 + Z1) / 2, (X1 - X0) / 2 + 0.2, 0.22, (Z1 - Z0) / 2 + 0.2, 0, 'roof');
  const vis = (g, m, x, y, z, rx = 0, ry = 0, rz = 0) => { xf(g, x, y, z, rx, ry, rz); batch.addRaw(g, m, x, z); };
  const solid = (x, y, z, w, h, d, m, ts = 2, ry = 0) => { vis(box(w, h, d, ts), m, x, y, z, 0, ry, 0); world.add(x, y, z, w / 2, h / 2, d / 2, ry, 'roofprop'); };
  // bitumen membrane over the whole roof (the building's own roof slab is moss-green concrete)
  { const bm = MAT.asphalt.clone(); bm.color.setHex(0xd4cec4); bm.roughness = 0.9; vis(box(X1 - X0 - 0.4, 0.04, Z1 - Z0 - 0.4, 3.5), bm, (X0 + X1) / 2, Y - 0.015, (Z0 + Z1) / 2); }
  // parapet
  solid((X0 + X1) / 2, Y + 0.55, Z0 + 0.2, X1 - X0, 1.1, 0.4, MAT.dconc, 2.5);
  solid((X0 + X1) / 2, Y + 0.55, Z1 - 0.2, X1 - X0, 1.1, 0.4, MAT.dconc, 2.5);
  solid(X0 + 0.2, Y + 0.55, (Z0 + Z1) / 2, 0.4, 1.1, Z1 - Z0, MAT.dconc, 2.5);
  solid(X1 - 0.2, Y + 0.55, (Z0 + Z1) / 2, 0.4, 1.1, Z1 - Z0, MAT.dconc, 2.5);
  // bitumen patches & puddles
  for (let i = 0; i < 26; i++) { const x = X0 + 6 + kit.r() * (X1 - X0 - 12), z = Z0 + 6 + kit.r() * (Z1 - Z0 - 12); if (x > 278 && x < 322 && z > 128 && z < 162) continue; vis(box(2 + kit.r() * 6, 0.02, 2 + kit.r() * 5, 3), MAT.dconcDark, x, Y + 0.012, z, 0, kit.r() * 3, 0); }
  // stack base passes through the roof
  { const s = POI.stack; world.add(s.x, Y + 20, s.z, 3.6, 20, 3.6, 0, 'stack'); vis(cyl(4.4, 4.6, 1.2, 18, 2), MAT.dconcDark, s.x, Y + 0.6, s.z); }
  // stairwell head-house (door faces west)
  const D = POI.roof.door; const hx = D.x + 3.4, hz = D.z;
  solid(hx, Y + 1.8, hz, 6, 3.6, 5.2, MAT.dconc, 2.5); vis(box(6.6, 0.3, 5.8, 2), MAT.dconcDark, hx, Y + 3.75, hz);
  vis(box(0.12, 2.4, 1.3, 1), MAT.black, D.x + 0.36, Y + 1.2, hz);                         // dark doorway
  vis(box(0.07, 2.3, 1.15, 1), MAT.rust, D.x - 0.2, Y + 1.17, hz + 0.95, 0, -1.1, 0);         // door swung open
  vis(box(0.5, 0.5, 0.03, 1), MAT.sign, D.x + 0.38, Y + 2.85, hz + 1.1, 0, -Math.PI / 2, 0);
  vis(box(0.24, 0.1, 0.14, 1), MAT.redLight, D.x + 0.4, Y + 2.6, hz);
  area.triggers.push({ x: D.x - 0.6, y: Y, z: hz, r: 2.4, type: 'door', to: 'plant', entry: 'roof', label: 'Enter the stairwell — Unit 3' });
  // HVAC / vent units, pipes, cable trays
  const vents = [[332, 121, 0], [346, 125, 0.0], [334, 174, 0], [262, 120, 0], [266, 172, 0], [372, 132, 1.57], [300, 118, 0], [300, 172, 0]];
  for (const [x, z, r] of vents) {
    kit.frame(x, Y, z, r);
    if (kit.model('exterior_aircon_unit', 0, 0.32 * 2.1 + 0.35, -0.5, 0, 2.1) && kit.model('exterior_aircon_unit', 0, 0.32 * 2.1 + 0.35, 0.5, Math.PI, 2.1)) kit.part(box(3.9, 0.35, 2.0, 2), MAT.dconcDark, 0, 0.175, 0);
    else { kit.part(box(3.4, 1.9, 2.2, 2), MAT.paintGrey, 0, 0.95, 0); kit.part(box(3.0, 0.06, 1.8, 1), MAT.grate, 0, 1.93, 0); kit.part(cyl(0.55, 0.55, 0.5, 14, 1), MAT.rustDark, 0.8, 2.1, 0); kit.part(cyl(0.55, 0.55, 0.5, 14, 1), MAT.rustDark, -0.8, 2.1, 0); }
    kit.part(box(0.9, 0.9, 1.2, 1), MAT.rust, 2.1, 0.45, 0); kit.col(0, 0.95, 0, 1.7, 0.95, 1.1); kit.col(2.1, 0.45, 0, 0.45, 0.45, 0.6);
  }
  for (const z of [128]) { // pipe rack
    for (let x = 327; x < 383; x += 6) { kit.frame(x, Y, z, 0); kit.part(box(0.15, 1.2, 0.15, 1), MAT.rustDark, 0, 0.6, -0.5); kit.part(box(0.15, 1.2, 0.15, 1), MAT.rustDark, 0, 0.6, 0.5); kit.part(box(0.2, 0.12, 1.3, 1), MAT.rustDark, 0, 1.2, 0); }
    kit.frame(355, Y, z, 0); kit.part(cyl(0.32, 0.32, 56, 12, 2), MAT.rust, 0, 1.6, -0.3, 0, 0, Math.PI / 2); kit.part(cyl(0.18, 0.18, 56, 10, 2), MAT.paintGreen, 0, 1.45, 0.35, 0, 0, Math.PI / 2);
    kit.col(0, 1.5, 0, 28, 0.4, 0.7);
  }
  // soldiers' sandbag nests (cover for the warm-up fight)
  const nest = (x, z, ry) => { kit.frame(x, Y, z, ry); for (let i = -2; i <= 2; i++) for (let l = 0; l < 3; l++) kit.part(box(0.9, 0.3, 0.5, 1), MAT.olive, i * 0.85 + (l % 2) * 0.4, 0.15 + l * 0.29, Math.abs(i) * 0.25, 0, (kit.r() - 0.5) * 0.2 + i * 0.12, 0); kit.col(0, 0.45, 0.25, 2.2, 0.45, 0.55); };
  nest(337, 141, 0.5); nest(360, 138, -0.3); nest(371, 152, -1.2); nest(330, 166, 2.4);
  // ammo crates, jerrycans, a field radio — the Ravens' camp
  kit.frame(342, Y, 136, 0.3); P.crate(kit, 0.8); kit.frame(343.3, Y, 135.3, 0.1); P.crate(kit, 0.6);
  kit.frame(341, Y, 137.4, 0); kit.model('metal_jerrycan_green', 0, 0, 0, 0.4); kit.model('metal_jerrycan_green', 0.45, 0, 0.1, 0.1); kit.model('cement_bag', 1.5, 0, 0.8, 0.3); kit.model('cement_bag', 1.5, 0.18, 0.8, 0.9);
  kit.frame(361, Y, 139.2, -0.3); kit.model('portable_searchlight', 0, 1.05, 0, 0.6, 2.2); kit.model('ammo_box', -0.8, 0, 0.6, 0.3); kit.model('ammo_box', -0.6, 0, 0.9, 1.2);
  kit.frame(372, Y, 153.5, -1.2); kit.model('trashbag', 0.8, 0, 0.8, 0.4); kit.model('russian_food_cans_01', -0.4, 0, 0.9, 0.2, 1.3);
  kit.frame(329, Y, 167.5, 2.4); kit.model('old_tyre', 0.5, 0.083, 1.1, 0.2, 1.2, Math.PI / 2); kit.model('cardboard_box_01', -0.9, 0, 1.0, 0.5, 1.5);
  kit.frame(364, Y, 141, 0); P.barrel(kit, MAT.paintGreen); kit.frame(365, Y, 142, 0); P.barrel(kit, MAT.rust, true);
  area.loot.push({ id: 'roof_crate', x: 345, y: Y, z: 168, kind: 'crate', table: 'start' }); kit.frame(345, Y, 168, 0.2); P.crate(kit, 0.8);
  // graphite chunks thrown onto the roof in '86 — hot
  for (let i = 0; i < 22; i++) { const x = 322 + kit.r() * 9, z = 136 + kit.r() * 20, s = 0.25 + kit.r() * 0.45; vis(box(s, s * 0.8, s * 1.4, 1), MAT.black, x, Y + s * 0.35, z, kit.r(), kit.r() * 3, kit.r()); }
  area.hot = area.hot || []; area.hot.push({ x: 326, z: 146, r: 7, v: 260, y: Y });
  kit.frame(330, Y, 158, -1.3); P.radSign(kit);
  // abandoned stretcher + gas masks near the head-house (the 1986 roof-clearing crews)
  kit.frame(368, Y, 175, 0.4); P.gurney(kit); kit.model('rubber_boots', 1.3, 0, 0.4, 0.7); kit.model('rubber_boots', 2.2, 0, -0.5, 2.1);
  area.roofMasks = [];
  for (let i = 0; i < 26; i++) area.roofMasks.push([360 + kit.r() * 16, Y + 0.035, 168 + kit.r() * 9, kit.r() * 6.28, -Math.PI / 2 + (kit.r() - 0.5) * 0.5]);
  P.gasMaskField(group, area.roofMasks);
  // shovels & lead aprons
  for (let i = 0; i < 6; i++) { const x = 352 + kit.r() * 10, z = 171 + kit.r() * 6; vis(box(0.05, 0.03, 1.4, 1), MAT.woodDark, x, Y + 0.03, z, 0, kit.r() * 6, 0); vis(box(0.28, 0.02, 0.3, 1), MAT.rustDark, x, Y + 0.03, z + 0.7, 0, kit.r() * 6, 0); }
  // what happened up here before you landed: the last checkpoint crew, shot by the Ravens
  { const dec = new Decals(); const R = () => kit.r();
    const pool = (x, z, sz = 1.6) => dec.floor(x, Y, z, R() * 6.28, sz, sz, DC.pool, R() < 0.5);
    const dead = (kind, pose, x, z, yaw, pz = 0.2) => { kit.frame(x, Y, z, yaw); kit.model(bakeCorpse(kind, pose), 0, 0, 0, 0, 1); pool(x + Math.sin(yaw) * pz, z + Math.cos(yaw) * pz); };
    dead('soldier', 'prone', 335.6, 144.2, 2.6); dead('soldier', 'supine', 357.2, 135.6, 0.9); dead('liquidator', 'curl', 373.5, 156.5, -0.6);
    dead('soldier', 'prone', 339.5, 170.2, 1.9);
    kit.frame(337.2, Y, 145.4, 0.3); kit.model('bolt_action_rifle_7_62', 0, 0.035, 0, 0.2, 1, Math.PI / 2, 0);
    for (let k = 0; k < 36; k++) { kit.frame(336 + (R() - 0.5) * 3, Y, 142.5 + (R() - 0.5) * 2.4, R() * 6); kit.part(cyl(0.0055, 0.0055, 0.024, 6), MAT.rust, 0, 0.0055, 0, Math.PI / 2, 0, 0); }
    // soldier slumped against the head-house, dragged there from the nest
    kit.frame(hx + 1.2, Y, hz + 2.62, 0); kit.model(bakeCorpse('soldier', 'sit'), 0, 0, 0, 0, 1);
    dec.wall(hx + 1.2, Y + 1.0, hz + 2.6, 0, 1.3, 1.9, DC.smearDown); pool(hx + 1.2, hz + 3.3, 1.4);
    dec.trail([[359.6, 140.2], [361.5, 147], [365.5, 155], [368.8, 162.5], [hx + 1.2, hz + 3.4]], Y, 0.8);
    dec.wall(D.x + 0.4, Y + 1.6, hz - 1.7, -Math.PI / 2, 1.3, 1.3, DC.holes); dec.wall(D.x + 0.4, Y + 1.3, hz + 1.8, -Math.PI / 2, 1.0, 1.0, DC.holes, 0.4);
    dec.wall(D.x + 0.4, Y + 1.25, hz - 1.4, -Math.PI / 2, 1.3, 1.3, DC.spray);
    dec.wall(hx, Y + 2.0, hz - 2.6, Math.PI, 3.6, 1.8, DC.txtDown); dec.wall(hx + 2.98 + 0.02, Y + 1.9, hz, Math.PI / 2, 2.2, 2.2, DC.trefoil);
    dec.floor(346, Y, 160, 0.4, 2.2, 2.2, DC.boots); dec.floor(330.5, Y, 140, 2.1, 1.3, 1.3, DC.poolSmall);
    // smashed concrete, broken roof panels and rebar from the '86 explosion
    for (const [cx, cz, n] of [[318, 124, 26], [290, 165, 34], [374, 120, 18], [276, 132, 20], [349, 176, 12]]) for (let k = 0; k < n; k++) {
      const x = cx + (R() - 0.5) * 9, z = cz + (R() - 0.5) * 7, sz = 0.15 + Math.pow(R(), 2) * 0.9; vis(box(sz * (1 + R()), sz * (0.4 + R() * 0.5), sz * (1 + R()), 1), R() < 0.3 ? MAT.dconcDark : MAT.dconc, x, Y + sz * 0.2, z, R() * 0.5, R() * 3, R() * 0.5);
      if (R() < 0.15) vis(cyl(0.012, 0.012, 1 + R() * 1.6, 5, 1), MAT.rustDark, x, Y + 0.12, z, Math.PI / 2 - 0.2 + R() * 0.4, R() * 6, 0); }
    const dm = dec.build(group); if (dm) { dm.material = dm.material.clone(); dm.material.roughness = 0.8; dm.material.envMapIntensity = 0.15; dm.material.color.setHex(0x8a8a8a); } }
  area.roofLand = { x: 352, y: Y, z: 157 };
  return Y;
}
