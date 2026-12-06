import * as THREE from 'three';
import { CWorld } from '../core/physics.js';
import { Batch, box, cyl, xf, plane, torus, merge, sphere } from '../gfx/geo.js';
import { MAT, TEXC, addWind } from '../gfx/materials.js';
import { facadeMat } from '../gfx/facade.js';
import { Terrain, fbm } from './terrain.js';
import { POI, ROADS, RAIL, WATER, HALF } from './mapdata.js';
import * as P from './props.js';
import { buildRoof } from './roof.js';
import { Placer } from '../gfx/models.js';

export function buildOutdoor(q) {
  const group = new THREE.Group(); group.name = 'outdoor';
  const world = new CWorld(8);
  const terrain = new Terrain(q);
  world.heightFn = terrain.heightAt;
  group.add(terrain.mesh);
  if (q.grass) group.add(terrain.makeGrass());
  const H = terrain.heightAt;
  const batch = new Batch(160);
  const kit = new P.Kit(batch, world); kit.placer = new Placer();
  const foot = []; // building footprints for vegetation exclusion [x0,z0,x1,z1]
  const area = { id: 'outdoor', group, world, terrain, triggers: [], spots: {}, lights: [], loot: [], fires: [], sparks: [], shafts: [] };

  // ---------- materials for facades ----------
  const fBlock = facadeMat(MAT.moss, { ts: 3 });
  const fBlock2 = facadeMat(MAT.dconc, { ts: 3, tint: [0.92, 0.9, 0.86] });
  const fBlockPanel = facadeMat(MAT.concrete, { ts: 3.2, tint: [0.85, 0.84, 0.82] });
  const fHospital = facadeMat(MAT.brick, { ts: 2.5, cw: 3.6, wx0: 0.7, wx1: 2.9, broken: 0.5 });
  const fSchool = facadeMat(MAT.peelCream, { ts: 3, cw: 3.2, ch: 3.4, wx0: 0.3, wx1: 2.9, wy0: 0.9, wy1: 3.0, broken: 0.55, gf: 0.2 });
  const fPalace = facadeMat(MAT.dconc, { ts: 3, cw: 2.4, ch: 4.5, wx0: 0.1, wx1: 2.3, wy0: 0.6, wy1: 4.3, broken: 0.6, gf: 0.2, depth: 9 });
  const fIndustrial = facadeMat(MAT.concrete, { ts: 4, cw: 6, ch: 7, wx0: 0.3, wx1: 5.7, wy0: 4.0, wy1: 6.2, broken: 0.6, gf: 7, depth: 12, board: 0.02 });
  const fIndustrial2 = facadeMat(MAT.dconc, { ts: 4, cw: 5, ch: 6, wx0: 0.4, wx1: 4.6, wy0: 3.6, wy1: 5.4, broken: 0.5, gf: 6, depth: 10, board: 0.0 });
  const roofMat = MAT.dconcDark;

  const building = (x, z, w, d, h, mat, rot = 0, roofExtra = true) => {
    const base = Math.min(H(x - w / 2, z - d / 2), H(x + w / 2, z + d / 2), H(x, z)) - 0.6;
    const hh = h + 0.6;
    const g = box(w, hh, d, (mat.userData && mat.userData.ts) || 3);
    // remove roof UV windows: facade shader ignores horizontal faces
    xf(g, x, base + hh / 2, z, 0, rot, 0); batch.addRaw(g, mat, x, z);
    if (roofExtra) { const r = box(w + 0.4, 0.5, d + 0.4, 3); xf(r, x, base + hh + 0.2, z, 0, rot, 0); batch.addRaw(r, roofMat, x, z); }
    world.add(x, base + hh / 2, z, w / 2, hh / 2, d / 2, rot, 'bld');
    const ex = Math.abs(Math.cos(rot)) * w / 2 + Math.abs(Math.sin(rot)) * d / 2, ez = Math.abs(Math.sin(rot)) * w / 2 + Math.abs(Math.cos(rot)) * d / 2;
    foot.push([x - ex - 3, z - ez - 3, x + ex + 3, z + ez + 3]);
    return base;
  };
  const letters = (row, x, y, z, s, rot = 0) => {
    const g = plane(s * 16, s, 1); const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) > 0.5 / s ? 1 : 0, uv.getY(i) > 0.5 / s ? 1 - row / 8 : 1 - (row + 1) / 8);
    xf(g, x, y, z, 0, rot, 0); batch.addRaw(g, MAT.lettering, x, z);
  };

  // ---------- Pripyat ----------
  const blocks = [
    [-235, -370, 14, 14, 16], [-160, -415, 40, 12, 9], [-245, -405, 12, 30, 9], [-220, -305, 40, 12, 5], [-300, -410, 48, 12, 9], [-385, -415, 12, 44, 9],
    [-285, -355, 14, 14, 16], [-160, -470, 40, 12, 9], [-160, -515, 12, 40, 9], [-250, -528, 14, 14, 16], [-350, -515, 40, 12, 9], [-305, -525, 14, 14, 16],
    [-105, -400, 12, 40, 9], [-105, -490, 14, 14, 16], [-430, -380, 12, 40, 9], [-430, -500, 14, 14, 16], [-330, -560, 50, 12, 9], [-200, -565, 40, 12, 9],
    [-440, -440, 12, 30, 5], [-90, -550, 12, 30, 9],
  ];
  blocks.forEach(([x, z, w, d, fl], i) => building(x, z, w, d, fl * 2.9 + 0.6, i % 3 === 0 ? fBlockPanel : i % 3 === 1 ? fBlock : fBlock2));
  // hospital, school, palace, hotel, pool
  { const h = POI.hospital; building(h.x, h.z, h.w, h.d, h.h, fHospital); building(h.x - 20, h.z - 16, 16, 18, 12, fHospital);
    kit.frame(h.door.x, H(h.door.x, h.door.z), h.door.z + 1.2); kit.part(box(5, 0.3, 3, 1), MAT.dconc, 0, 3.2, 0.3); kit.part(box(0.3, 3.2, 0.3), MAT.dconc, -2.3, 1.6, 1.6); kit.part(box(0.3, 3.2, 0.3), MAT.dconc, 2.3, 1.6, 1.6);
    kit.part(box(2.2, 2.6, 0.2), MAT.black, 0, 1.3, -1.1);
    letters(5, h.x, H(h.x, h.z) + h.h - 1.2, h.door.z + 0.05, 1.6);
    area.triggers.push({ x: h.door.x, z: h.door.z + 0.8, r: 2.4, type: 'door', to: 'hospital', label: 'Enter Hospital No. 126' }); }
  { const s = POI.school; building(s.x, s.z, s.w, s.d, s.h, fSchool); building(s.x + 30, s.z - 4, 14, 26, 9, fSchool);
    kit.frame(s.door.x, H(s.door.x, s.door.z), s.door.z + 1.0); kit.part(box(4.5, 0.3, 2.6, 1), MAT.dconc, 0, 3.0, 0.2); kit.part(box(2.2, 2.6, 0.2), MAT.black, 0, 1.3, -0.9);
    letters(4, s.x, H(s.x, s.z) + s.h - 1.4, s.door.z + 0.05, 1.5);
    area.triggers.push({ x: s.door.x, z: s.door.z + 0.8, r: 2.4, type: 'door', to: 'school', label: 'Enter Middle School No. 3' }); }
  { const p = POI.palace; building(p.x, p.z, 46, 20, 14, fPalace); building(p.x, p.z - 14, 30, 10, 18, fBlock2); letters(1, p.x, H(p.x, p.z) + 15.2, p.z + 10.4, 2.2); }
  { const p = POI.hotel; building(p.x, p.z, 16, 40, 5 * 2.9 + 0.6, fBlock, 0); letters(2, p.x + 8.4, H(p.x, p.z) + 16.6, p.z, 1.8, Math.PI / 2); }
  { const p = POI.pool; building(p.x, p.z, 30, 20, 9, fPalace); letters(6, p.x, H(p.x, p.z) + 9.8, p.z + 10.3, 1.4); }
  // central square: benches, lamps
  for (let i = 0; i < 8; i++) { kit.frame(-292 + i * 9, H(-292 + i * 9, -432), -432, Math.PI); P.bench(kit); }
  // Ferris wheel + bumper cars
  { const f = POI.ferris, y0 = H(f.x, f.z), R = 13, cy = y0 + R + 3; kit.frame(f.x, cy, f.z, 0);
    for (const zz of [-1.3, 1.3]) { kit.part(torus(R, 0.18, 6, 48), MAT.paintYellow, 0, 0, zz); kit.part(torus(R * 0.35, 0.12, 6, 24), MAT.paintYellow, 0, 0, zz);
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; kit.part(box(0.12, R, 0.12), MAT.paintYellow, Math.cos(a) * R / 2, Math.sin(a) * R / 2, zz, 0, 0, a - Math.PI / 2); } }
    kit.part(cyl(0.35, 0.35, 3.4, 10), MAT.rustDark, 0, 0, 0, Math.PI / 2, 0, 0);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; kit.part(box(1.6, 1.3, 1.6), MAT.paintYellow, Math.cos(a) * R, Math.sin(a) * R - 1.2, 0); kit.part(box(1.9, 0.12, 1.9), MAT.paintOrange, Math.cos(a) * R, Math.sin(a) * R - 0.45, 0); }
    kit.frame(f.x, y0, f.z, 0);
    for (const s of [-1, 1]) for (const zz of [-2.6, 2.6]) kit.part(box(0.35, R + 4.2, 0.35), MAT.rustDark, s * 3.2, (R + 3) / 2, zz, 0, 0, s * 0.24);
    world.add(f.x, y0 + 8, f.z, 4, 8, 3, 0); kit.part(box(5, 2.2, 3, 1), MAT.paintBlue, 0, 1.1, 5); world.add(f.x, y0 + 1.1, f.z + 5, 2.5, 1.1, 1.5);
    area.spots.ferris = { x: f.x, z: f.z + 12 };
    // bumper cars
    kit.frame(f.x + 26, H(f.x + 26, f.z), f.z + 4, 0); kit.part(box(22, 0.4, 14, 2), MAT.rustDark, 0, 5, 0);
    for (const x of [-10.5, 10.5]) for (const z of [-6.5, 6.5]) { kit.part(cyl(0.15, 0.15, 5, 6), MAT.paintGrey, x, 2.5, z); kit.col(x, 2.5, z, 0.2, 2.5, 0.2); }
    for (let i = 0; i < 7; i++) { const r = kit.r(); kit.part(box(1.3, 0.6, 2.0), [MAT.paintOrange, MAT.paintYellow, MAT.paintBlue][i % 3], (r - 0.5) * 16, 0.3, (kit.r() - 0.5) * 9, 0, r * 6, 0); }
    foot.push([f.x - 18, f.z - 16, f.x + 40, f.z + 14]); }
  // stele
  { const s = POI.sign, y = H(s.x, s.z); kit.frame(s.x, y, s.z, 0.35); kit.part(box(15, 1.2, 1.6, 2), MAT.dconc, 0, 0.6, 0); kit.part(box(14, 2.4, 0.6, 2), MAT.dconcDark, 0, 2.3, 0); kit.col(0, 1.6, 0, 7.5, 1.6, 0.9);
    const g = plane(14 * 1.0, 0.95, 1); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) > 0.5 ? 0.82 : 0.18, uv.getY(i) > 0.5 ? 1 : 7 / 8);
    const gg = g.clone(); xf(gg, 0, 2.4, 0.32, 0, 0, 0, 1, 2.2, 1); xf(gg, s.x, y, s.z, 0, 0.35, 0); batch.addRaw(gg, MAT.lettering, s.x, s.z); }
  // street lamps + abandoned vehicles along main avenue
  const avenue = ROADS[0][1];
  for (let i = 0; i < avenue.length - 1; i++) {
    const [ax, az] = avenue[i], [bx, bz] = avenue[i + 1]; const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, ang = Math.atan2(dx, dz);
    for (let t = 10; t < L; t += 34) { const x = ax + dx * t + dz * 7, z = az + dz * t - dx * 7; kit.frame(x, H(x, z), z, ang + Math.PI / 2); P.lampPost(kit); }
  }
  const vehicles = [[-150, -320, 0.2, 'bus'], [-205, -398, 2.4, 'car'], [-120, -455, 1.6, 'car'], [-258, -360, 0.1, 'truck'], [-60, -125, 0.8, 'car'], [-140, -253, 0.6, 'truck'], [-280, -330, 1.57, 'bus'], [-395, -480, 0.1, 'car'], [-330, -540, 1.5, 'apc']];
  for (const [x, z, r, t] of vehicles) { kit.frame(x, H(x, z), z, r); P[t](kit, t === 'car' ? [MAT.paintBlue, MAT.paintOrange, MAT.paintGrey][(x * 7 & 3) % 3] : undefined); }

  // ---------- Landing zone & Petro's hut ----------
  { const l = POI.lz, y = H(l.x, l.z); kit.frame(l.x, y, l.z, 0.3);
    for (let i = 0; i < 4; i++) kit.part(box(5.8, 0.25, 2.9, 2), MAT.dconc, (i % 2) * 6 - 3, 0.1, ((i / 2) | 0) * 3 - 1.5, 0, 0, 0.01 * i);
    kit.frame(l.x - 14, H(l.x - 14, l.z + 8), l.z + 8, 1.2); P.truck(kit, MAT.paintGreen);
    kit.frame(l.x + 12, H(l.x + 12, l.z - 6), l.z - 6, 0); for (let i = 0; i < 6; i++) kit.part(box(1.0, 0.45, 0.5), MAT.cloth, (i % 3) * 1.0 - 1, 0.25 + ((i / 3) | 0) * 0.45, 0); kit.col(0, 0.5, 0, 1.6, 0.5, 0.3);
    kit.frame(l.x + 6, H(l.x + 6, l.z + 9), l.z + 9, 0.4); P.barrel(kit, MAT.paintYellow); kit.frame(l.x + 7.2, H(l.x + 7, l.z + 9.6), l.z + 9.6); P.barrel(kit, MAT.rust, true);
    kit.frame(l.x + 9, H(l.x + 9, l.z + 4), l.z + 4, 0.2); P.radSign(kit);
    area.spots.lz = { x: l.x, z: l.z }; area.loot.push({ id: 'lz_crate', x: l.x - 9, z: l.z - 4, kind: 'crate', table: 'start' }); }
  { const h = POI.hut, y = H(h.x, h.z); kit.frame(h.x, y, h.z, 0.5);
    kit.part(box(8, 3, 6, 2), MAT.woodDark, 0, 1.5, 0); kit.part(box(8.6, 0.15, 3.8, 2), MAT.corr, 0, 3.8, 1.5, 0.55, 0, 0); kit.part(box(8.6, 0.15, 3.8, 2), MAT.corr, 0, 3.8, -1.5, -0.55, 0, 0);
    kit.part(box(1.0, 2.0, 0.1), MAT.wood, 1.5, 1.0, 3.02); kit.part(box(1.2, 0.9, 0.08), MAT.glass, -2, 1.7, 3.02); kit.col(0, 1.5, 0, 4, 1.5, 3);
    for (let i = 0; i < 9; i++) { kit.part(box(0.1, 1.2, 2.8), MAT.woodDark, -9 + i * 0.01, 0.6, -6 + i * 3, 0, 0, 0.05 * Math.sin(i)); }
    kit.part(box(2.2, 0.9, 0.9, 1), MAT.wood, -3.0, 0.45, 4.5); kit.col(-3.0, 0.45, 4.5, 1.1, 0.45, 0.45);
    const fx = h.x + Math.cos(0.5) * 2 + Math.sin(0.5) * 7, fz = h.z - Math.sin(0.5) * 2 + Math.cos(0.5) * 7;
    kit.frame(fx, H(fx, fz), fz, 0); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; kit.part(sphere(0.18, 6, 4), MAT.dconcDark, Math.cos(a) * 0.6, 0.08, Math.sin(a) * 0.6); }
    for (let i = 0; i < 4; i++) kit.part(cyl(0.06, 0.06, 1.0, 5), MAT.woodDark, 0, 0.15, 0, 1.4, i * 0.8, 0);
    kit.frame(fx + 2, H(fx + 2, fz), fz, 1.3); P.bench(kit);
    area.fires.push({ x: fx, y: H(fx, fz) + 0.3, z: fz, light: true });
    area.spots.hut = { x: h.x, z: h.z, fireX: fx, fireZ: fz, npcX: fx - 1.5, npcZ: fz + 1.2 }; }

  // ---------- Yanov station + train (ref: abandoned electric train) ----------
  { const y0 = POI.yanov; kit.frame(y0.x, H(y0.x, y0.z - 8), y0.z - 8, 0.08); kit.part(box(90, 1.1, 5, 2), MAT.dconc, 0, 0.55, 0); kit.col(0, 0.55, 0, 45, 0.55, 2.5);
    building(y0.x + 4, y0.z - 22, 30, 10, 8, fBlock2, 0.08); letters(7, y0.x + 4, H(y0.x, y0.z - 22) + 6.8, y0.z - 16.9, 1.2, 0.08);
    for (let i = 0; i < 4; i++) { const t = i * 20 - 20; const x = y0.x - 10 + t, z = y0.z + 1 + t * 0.05; kit.frame(x, H(x, z) + 0.6, z, Math.PI / 2 + 0.08); P.wagon(kit, i % 2 ? MAT.paintGreen : MAT.paintGrey); }
    area.spots.yanov = { x: y0.x, z: y0.z - 2 }; area.loot.push({ id: 'yanov_wagon', x: y0.x - 12, z: y0.z - 3, kind: 'bag', table: 'mil' }); }
  // railway
  for (let i = 0; i < RAIL.length - 1; i++) {
    const [ax, az] = RAIL[i], [bx, bz] = RAIL[i + 1]; const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, ang = Math.atan2(dx, dz);
    for (let t = 0; t < L; t += 1.6) { const x = ax + dx * t, z = az + dz * t; const g = box(2.4, 0.15, 0.25, 1); xf(g, x, H(x, z) + 0.1, z, 0, ang + Math.PI / 2, 0); batch.addRaw(g, MAT.woodDark, x, z); }
    for (const off of [-0.72, 0.72]) for (let t = 0; t < L; t += 20) { const s = Math.min(20, L - t); const x = ax + dx * (t + s / 2) + dz * off, z = az + dz * (t + s / 2) - dx * off; const g = box(0.08, 0.14, s, 1); xf(g, x, (H(ax + dx * t, az + dz * t) + H(ax + dx * (t + s), az + dz * (t + s))) / 2 + 0.25, z, 0, ang, 0); batch.addRaw(g, MAT.rust, x, z); }
  }

  // ---------- ChNPP ----------
  const yP = 0;
  { const ab = POI.ab; building(ab.x, ab.z, 44, 16, 18, fIndustrial2);
    kit.frame(ab.door.x, H(ab.door.x, ab.door.z), ab.door.z - 0.6, Math.PI); kit.part(box(6, 0.35, 3.5, 1), MAT.dconc, 0, 3.4, 0.6); kit.part(box(2.6, 2.8, 0.2), MAT.black, 0, 1.4, -0.9);
    letters(3, ab.x, 15.6, ab.door.z - 0.15, 1.5, Math.PI);
    area.triggers.push({ x: ab.door.x, z: ab.door.z - 0.8, r: 2.6, type: 'door', to: 'plant', label: 'Enter ChNPP Administrative Building' }); }
  building(150, 145, 150, 70, 30, fIndustrial);                 // units 1-2 main block
  building(150, 145, 40, 30, 52, fIndustrial, 0, false);         // reactor hall 1-2 (tall)
  { const b3 = building(320, 145, 130, 70, 30, fIndustrial);    // unit 3 (+ walkable roof, start of the game)
    buildRoof(area, kit, batch, world, group, b3); }
  building(300, 145, 40, 30, 50, fIndustrial, 0, false);
  building(230, 108, 300, 20, 22, fIndustrial2);                // turbine hall (north)
  building(230, 92 + 100, 280, 12, 40, fIndustrial2);           // deaerator band (south)
  // vent stack (red/white)
  { const s = POI.stack; kit.frame(s.x, yP, s.z, 0); kit.part(cyl(2.2, 3.4, 95, 16, 1), MAT.redWhite, 0, 47.5, 0);
    const uv = batch; // stack lattice
    for (let y = 10; y < 90; y += 10) { const r = 3.4 - (y / 95) * 1.2 + 1.4; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; kit.part(box(0.2, 10.5, 0.2), MAT.rustDark, Math.cos(a) * r, y + 5, Math.sin(a) * r, 0, 0, 0); } kit.part(torus(r, 0.12, 4, 16), MAT.rustDark, 0, y, 0, Math.PI / 2, 0, 0); }
    kit.col(0, 47, 0, 3.4, 47, 3.4); }
  // New Safe Confinement (arch over unit 4)
  { const n = POI.nsc; const span = 52, len = 80;
    const g = new THREE.CylinderGeometry(span, span, len, 40, 1, true, 0, Math.PI);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * span / 6, uv.getY(i) * len / 6);
    xf(g, 0, 0, 0, 0, 0, Math.PI / 2); xf(g, 0, 0, 0, 0, 0, 0, 1, 1.05, 1); xf(g, n.x, -8, n.z, 0, 0, 0); g.clearGroups();
    const pt = nscPanels();
    const nscMat = new THREE.MeshStandardMaterial({ map: pt, color: 0xd2d6d8, metalness: 0.35, roughness: 0.4, envMapIntensity: 1.2, side: THREE.DoubleSide }); // plain PBR (not the facade/window shader)
    batch.addRaw(g, nscMat, n.x, n.z);
    const m2 = new THREE.MeshStandardMaterial({ map: pt, color: 0xaeb3b6, metalness: 0.1, roughness: 0.55, emissive: 0x23272a, side: THREE.DoubleSide }); // end walls: light steel cladding (emissive ~ sky bounce off the steel)
    for (const xx of [-len / 2, len / 2]) { const e = new THREE.CircleGeometry(span, 40, 0, Math.PI); const euv = e.attributes.uv; for (let i = 0; i < euv.count; i++) euv.setXY(i, euv.getX(i) * span / 4, euv.getY(i) * span / 4); xf(e, 0, 0, 0, 0, 0, 0, 1, 1.05, 1); xf(e, n.x + xx, -8, n.z, 0, xx < 0 ? -Math.PI / 2 : Math.PI / 2, 0); e.clearGroups(); batch.addRaw(e, m2, n.x, n.z); }
    world.add(n.x, 22, n.z, len / 2, 30, span * 0.95, 0, 'bld');
    foot.push([n.x - len / 2 - 4, n.z - span - 4, n.x + len / 2 + 4, n.z + span + 4]); }
  // unit 5/6 skeleton + tower cranes
  { const u = POI.unit56; for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const x = u.x - 25 + i * 10, z = u.z - 15 + j * 10; kit.frame(x, 0, z); kit.part(box(1.2, 42, 1.2, 2), MAT.dconc, 0, 21, 0); kit.col(0, 21, 0, 0.6, 21, 0.6); }
    for (let lv = 1; lv <= 4; lv++) { kit.frame(u.x, 0, u.z); kit.part(box(52, 1.0, 1.2, 2), MAT.dconc, 0, lv * 10.5, -15); kit.part(box(52, 1.0, 1.2, 2), MAT.dconc, 0, lv * 10.5, 15); kit.part(box(1.2, 1.0, 32, 2), MAT.dconc, -25, lv * 10.5, 0); kit.part(box(1.2, 1.0, 32, 2), MAT.dconc, 25, lv * 10.5, 0); if (lv < 3) kit.part(box(50, 0.5, 30, 3), MAT.dconcDark, 0, lv * 10.5 - 0.6, 0); }
    for (const [cx, cz, ry] of [[u.x - 40, u.z + 25, 0.6], [u.x + 40, u.z - 25, 2.4]]) { kit.frame(cx, 0, cz, ry); for (let y = 0; y < 60; y += 3) { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) kit.part(box(0.14, 3.1, 0.14), MAT.paintYellow, a * 1, y + 1.5, b * 1); kit.part(box(2, 0.1, 0.1), MAT.paintYellow, 0, y, 1, 0, 0, 0.8); kit.part(box(0.1, 0.1, 2), MAT.paintYellow, 1, y + 1.5, 0, 0.8); }
      kit.part(box(1.6, 1.6, 48, 2), MAT.paintYellow, 0, 61, 8); kit.part(box(2.4, 2.2, 3), MAT.paintGrey, 0, 59, 0); kit.part(box(0.05, 30, 0.05), MAT.black, 0, 46, 26); kit.col(0, 30, 0, 1.2, 30, 1.2); }
    area.spots.unit56 = { x: u.x, z: u.z }; }
  // switchyard: portal frames, transformers (ref: power lines field)
  for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) {
    const x = 285 + i * 20, z = 0 + j * 20; kit.frame(x, H(x, z), z, 0);
    for (const s of [-6, 6]) { kit.part(box(0.6, 16, 0.6, 2), MAT.rustDark, s, 8, 0); kit.col(s, 8, 0, 0.35, 8, 0.35); }
    kit.part(box(13, 0.7, 0.7, 2), MAT.rustDark, 0, 16, 0); for (const s of [-4, 0, 4]) { kit.part(cyl(0.1, 0.16, 1.8, 6), MAT.glass, s, 14.8, 0); }
    if ((i + j) % 3 === 0) { kit.frame(x + 10, H(x + 10, z + 8), z + 8, 0); P.transformer(kit); }
  }
  area.spots.switchyard = { x: 365, z: 25 };
  // perimeter concrete fence around plant
  for (const [x0, z0, x1, z1] of [[54, 64, 486, 64], [486, 64, 486, 246], [54, 246, 486, 246], [54, 64, 54, 246]]) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / 6), ang = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2;
    for (let i = 0; i < n; i++) { if (i % 9 === 4) continue; const x = x0 + (x1 - x0) * (i + 0.5) / n, z = z0 + (z1 - z0) * (i + 0.5) / n; kit.frame(x, H(x, z), z, ang); P.fencePanel(kit, L / n); }
  }
  foot.push([50, 60, 490, 250]);
  // parked buses & trucks at the plant
  for (let i = 0; i < 6; i++) { kit.frame(100 + i * 6, 0, 74 + (i % 2), Math.PI / 2 * 0 + 0.05 * i); P.bus(kit, i % 2 ? MAT.paintYellow : MAT.paintOrange); }
  for (let i = 0; i < 4; i++) { kit.frame(230 + i * 14, 0, 76, Math.PI / 2); P.truck(kit, i % 2 ? MAT.paintGreen : MAT.paintGrey); }
  area.spots.plantGate = { x: 150, z: 60 }; area.spots.plantYard = { x: 260, z: 80 };

  // ---------- cooling tower (unfinished, enterable through a breach) ----------
  { const c = POI.cooling; const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12, y = t * c.h; const r = c.r * (0.66 + 0.34 * Math.pow(Math.abs(t - 0.78) / 0.78, 1.6)) + (t > 0.78 ? (t - 0.78) * 12 : 0); pts.push(new THREE.Vector2(r, y)); }
    const gap = 0.32; const lg = new THREE.LatheGeometry(pts, 48, gap / 2 + Math.PI / 2, Math.PI * 2 - gap);
    const uv = lg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * c.r / 4, uv.getY(i) * c.h / 4);
    xf(lg, c.x, -0.5, c.z); const cm = MAT.dconc.clone(); cm.side = THREE.DoubleSide; batch.addRaw(lg, cm, c.x, c.z);
    for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; const da = Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI)); if (Math.abs(a) < gap / 2 + 0.06 || Math.abs(a - Math.PI * 2) < gap / 2 + 0.06) continue; // gap at +X side? (phiStart offset)
      const r = c.r * 0.97; world.add(c.x + Math.sin(a + Math.PI / 2) * r, 20, c.z + Math.cos(a + Math.PI / 2) * r, 2.8, 20, 0.8, a + Math.PI / 2); }
    // scaffold ring at top
    for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; kit.frame(c.x + Math.sin(a) * (c.r * 0.7), 0, c.z + Math.cos(a) * (c.r * 0.7), a); kit.part(box(0.2, 4, 0.2), MAT.rustDark, 0, c.h - 6, 0); kit.part(box(5.5, 0.15, 1.2), MAT.grate, 0, c.h - 8, 0); }
    area.spots.cooling = { x: c.x, z: c.z }; area.shafts.push({ x: c.x, y: c.h, z: c.z, r: 18, h: c.h, col: 0xcfe0e0 }); }

  // ---------- vehicle graveyard (Rassokha) ----------
  { const r = POI.rassokha; let i = 0;
    for (let row = 0; row < 6; row++) for (let col = 0; col < 8; col++) { const x = r.x - 45 + col * 13 + (kit.r() - 0.5) * 2, z = r.z - 30 + row * 12; kit.frame(x, H(x, z), z, (kit.r() - 0.5) * 0.3 + (row % 2 ? Math.PI : 0)); const t = (i++ * 7 + row) % 5; if (t === 0) P.apc(kit); else if (t === 1) P.heliWreck(kit); else if (t === 2) P.truck(kit, MAT.paintOrange); else if (t === 3) P.bus(kit, MAT.paintYellow); else P.truck(kit, MAT.paintGreen); }
    for (let k = 0; k < 6; k++) { kit.frame(r.x - 60 + k * 22, H(r.x - 60 + k * 22, r.z - 40), r.z - 40, 0); P.radSign(kit); }
    area.spots.rassokha = { x: r.x, z: r.z }; }

  // ---------- Duga radar (ref: steel wall at sunset) ----------
  { const d = POI.duga; const len = 260, hgt = 82, n = 20; const x0 = d.x - len / 2, z0 = d.z;
    const m = MAT.rustDark; const s = 0.22;
    for (let i = 0; i <= n; i++) { const x = x0 + i * len / n; const y0 = H(x, z0);
      for (const dz of [-3, 3]) { const g = box(s * 2, hgt, s * 2, 2); xf(g, x, y0 + hgt / 2, z0 + dz); batch.addRaw(g, m, x, z0); }
      for (let y = 6; y < hgt; y += 6) { const g = box(s, s, 6.2, 1); xf(g, x, y0 + y, z0); batch.addRaw(g, m, x, z0); const g2 = box(s * 0.7, s * 0.7, 8.4, 1); xf(g2, x, y0 + y + 3, z0, 0.78, 0, 0); batch.addRaw(g2, m, x, z0); }
      world.add(x, y0 + hgt / 2, z0, 0.5, hgt / 2, 3.5); }
    for (let y = 6; y < hgt; y += 6) for (const dz of [-3, 3]) { const g = box(len, s, s, 4); xf(g, d.x, H(d.x, z0) + y, z0 + dz); batch.addRaw(g, m, d.x, z0); }
    for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * len / n; for (let y = 0; y < hgt - 6; y += 12) { const L = Math.hypot(len / n, 12), a = Math.atan2(12, len / n); for (const sg of [-1, 1]) { const g = box(L, s * 0.7, s * 0.7, 2); xf(g, x, H(x, z0) + y + 6, z0 + 3.1, 0, 0, sg * a); batch.addRaw(g, m, x, z0); } } }
    // antenna elements (front face)
    for (let y = 8; y < hgt - 4; y += 4.5) for (let i = 0; i < n; i += 1) { const x = x0 + (i + 0.5) * len / n; const g = box(len / n * 0.82, 0.12, 0.12, 2); xf(g, x, H(x, z0) + y, z0 + 4.4); batch.addRaw(g, MAT.rust, x, z0); }
    // bunker entrance
    const b = POI.dugaBunker; building(b.x, b.z - 5, 14, 10, 4.2, fIndustrial2); kit.frame(b.door.x, H(b.door.x, b.door.z), b.door.z + 0.4, 0); kit.part(box(3.4, 3.2, 0.5), MAT.paintGreen, 0, 1.6, -0.1); kit.part(cyl(0.6, 0.6, 0.2, 12), MAT.rustDark, 0, 1.5, 0.2, Math.PI / 2, 0, 0);
    area.triggers.push({ x: b.door.x, z: b.door.z + 1.0, r: 2.6, type: 'door', to: 'bunker', label: 'Enter Duga Command Bunker' });
    for (let i = 0; i < 5; i++) { kit.frame(b.x - 30 + i * 12, H(b.x - 30 + i * 12, b.z + 20), b.z + 20, 0.3 * i); P.truck(kit, MAT.paintGreen); }
    area.spots.duga = { x: d.x, z: d.z + 30 }; area.spots.dugaBunker = { x: b.x, z: b.z + 10 };
    foot.push([x0 - 5, z0 - 8, x0 + len + 5, z0 + 8]); }

  // ---------- power lines: plant -> Pripyat ----------
  const lines = [[[300, 0], [180, -60], [60, -140], [-60, -230], [-150, -300]], [[420, 0], [440, -120], [400, -260], [330, -380]]];
  for (const pl of lines) {
    const tops = [];
    for (let i = 0; i < pl.length - 1; i++) { const [ax, az] = pl[i], [bx, bz] = pl[i + 1]; const L = Math.hypot(bx - ax, bz - az); const ang = Math.atan2(bx - ax, bz - az);
      for (let t = 0; t < L - 1; t += 62) { const x = ax + (bx - ax) * t / L, z = az + (bz - az) * t / L; kit.frame(x, H(x, z), z, ang + Math.PI / 2); P.pylon(kit, 26); tops.push([x, H(x, z) + 25.5, z, ang + Math.PI / 2]); foot.push([x - 4, z - 4, x + 4, z + 4]); } }
    for (let i = 0; i < tops.length - 1; i++) { const a = tops[i], b = tops[i + 1];
      for (const off of [-5.5, 0, 5.5]) for (const dy of [0, -3.5]) {
        const ax = a[0] + Math.cos(a[3]) * off, az = a[2] - Math.sin(a[3]) * off, bx = b[0] + Math.cos(b[3]) * off, bz = b[2] - Math.sin(b[3]) * off;
        const segs = 6; let px = ax, py = a[1] + dy - 1.2, pz = az;
        for (let k = 1; k <= segs; k++) { const t = k / segs; const x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = a[1] + (b[1] - a[1]) * t + dy - 1.2 - Math.sin(t * Math.PI) * 4.5;
          const L = Math.hypot(x - px, y - py, z - pz); const g = box(0.05, 0.05, L, 1); const mx = (x + px) / 2, my = (y + py) / 2, mz = (z + pz) / 2;
          const yaw = Math.atan2(x - px, z - pz), pitch = -Math.asin((y - py) / L); xf(g, 0, 0, 0, pitch, 0, 0); xf(g, mx, my, mz, 0, yaw, 0); batch.addRaw(g, MAT.black, mx, mz); px = x; py = y; pz = z; } }
    }
  }

  // ---------- scattered props: barrels, crates, signs, debris ----------
  const scatter = [[-60, -110, 'crate'], [-58, -107, 'barrel'], [-300, -60, 'radSign'], [-280, 40, 'radSign'], [-200, 10, 'radSign'], [100, 260, 'radSign'], [-170, -330, 'barrel'], [-188, -340, 'crate'], [-350, -355, 'barrel'], [-352, -352, 'crate'], [200, 72, 'barrel'], [202, 73, 'barrel'], [-170, -705, 'crate'], [-172, -702, 'barrel'], [560, 350, 'barrel'], [-20, -70, 'crate']];
  for (const [x, z, t] of scatter) { kit.frame(x, H(x, z), z, x * 0.37); P[t](kit, t === 'barrel' ? MAT.paintGreen : undefined); }

  // ---------- trees (instanced, chunked) ----------
  const trees = buildTrees(q, terrain, foot, group, world);
  area.trees = trees;

  // ---------- water ----------
  for (const w of WATER) { const g = new THREE.PlaneGeometry(w.x1 - w.x0 + 60, w.z1 - w.z0 + 60); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w.x1 - w.x0) / 12, uv.getY(i) * (w.z1 - w.z0) / 12);
    const m = new THREE.Mesh(g, MAT.water); m.position.set((w.x0 + w.x1) / 2, w.y, (w.z0 + w.z1) / 2); m.receiveShadow = true; group.add(m); }

  const meshes = batch.build(group, { shadow: true, receive: true }); kit.placer.build(group, { cell: 80 });
  area.static = meshes;
  // map boundary is enforced by radiation + collision walls
  for (const [x, z, hx, hz] of [[0, -HALF + 20, HALF, 2], [0, HALF - 20, HALF, 2], [-HALF + 20, 0, 2, HALF], [HALF - 20, 0, 2, HALF]]) world.add(x, 10, z, hx, 30, hz);
  area.foot = foot;
  return area;
}

// ---------- procedural trees ----------
function buildTrees(q, terrain, foot, group, world) {
  const H = terrain.heightAt; const rng = P.mulberry(1234);
  const leaf = new THREE.MeshStandardMaterial({ map: TEXC.foliage, alphaTest: 0.38, alphaToCoverage: q.msaa > 0, side: THREE.DoubleSide, roughness: 0.9, metalness: 0, envMapIntensity: 0.5 });
  addWind(leaf, 1.0);
  const bark = MAT.woodDark; const birchBark = MAT.clothWhite;
  const card = (w, h, cx, cy) => { const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, cx * 0.5 + uv.getX(i) * 0.5, (1 - cy) * 0.5 + uv.getY(i) * 0.5); return g; };
  const types = [];
  // 0 pine, 1 birch, 2 dead, 3 red pine
  for (let t = 0; t < 4; t++) {
    const trunk = [], fol = [];
    if (t === 0 || t === 3) {
      trunk.push(xf(cyl(0.12, 0.3, 15, 7, 2), 0, 7.5, 0));
      for (let l = 0; l < 8; l++) { const y = 5 + l * 1.3, w = 5.2 - l * 0.55; for (let k = 0; k < 3; k++) { const g = card(w, w * 0.7, t === 3 ? 1 : 0, t === 3 ? 1 : 0); xf(g, 0, y, 0, -0.35, k * Math.PI / 3 + l * 0.7, 0); fol.push(g); } }
    } else if (t === 1) {
      trunk.push(xf(cyl(0.08, 0.2, 11, 7, 1), 0, 5.5, 0));
      for (let k = 0; k < 7; k++) { const g = card(3.6, 3.6, 1, 0); xf(g, Math.cos(k) * 0.7, 6.5 + (k % 3) * 1.3, Math.sin(k) * 0.7, (k % 2 - 0.5) * 0.5, k * 0.9, 0); fol.push(g); }
    } else {
      trunk.push(xf(cyl(0.1, 0.28, 10, 7, 2), 0, 5, 0));
      for (let k = 0; k < 5; k++) { const a = k * 1.3, y = 4 + k * 1.1; trunk.push(xf(cyl(0.03, 0.08, 3.5, 5, 1), Math.cos(a) * 1.2, y + 0.9, Math.sin(a) * 1.2, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9)); }
      for (let k = 0; k < 3; k++) { const g = card(4.5, 4.5, 0, 1); xf(g, 0, 7.5, 0, 0, k * Math.PI / 3, 0); fol.push(g); }
    }
    types.push({ trunk: merge(trunk), fol: merge(fol), bark: t === 1 ? birchBark : bark });
  }
  const inFoot = (x, z) => { for (const f of foot) if (x > f[0] && x < f[2] && z > f[1] && z < f[3]) return true; return false; };
  const chunks = new Map(); const CH = 200;
  const N = q.trees; let placed = 0, tries = 0;
  const rf = POI.redForest;
  while (placed < N && tries < N * 30) {
    tries++;
    const x = (rng() * 2 - 1) * (HALF - 30), z = (rng() * 2 - 1) * (HALF - 30);
    const m = terrain.mask(x, z); if (m[0] > 0.05) continue;
    if (z > 480 && x > 300) continue; if (x > 660) continue; // water
    if (inFoot(x, z)) continue;
    const city = x > -470 && x < -80 && z > -600 && z < -290;
    const dRF = Math.hypot(x - rf.x, z - rf.z) / rf.r;
    let dens = (fbm(x * 0.007 + 50, z * 0.007, 3) - 0.44) * 3.4 + (dRF < 1 ? 0.7 : 0) + (z < -600 ? 0.4 : 0) + (city ? 0.25 : 0);
    if (Math.hypot(x - POI.lz.x, z - POI.lz.z) < 30) dens -= 1;
    if (Math.hypot(x - POI.hut.x, z - POI.hut.z) < 16) dens -= 1;
    if (x > 40 && x < 500 && z > 0 && z < 260) dens -= 0.8;
    if (rng() > dens) continue;
    let type = dRF < 1 ? (rng() < 0.65 ? 3 : 2) : city ? (rng() < 0.6 ? 1 : 2) : (rng() < 0.45 ? 0 : rng() < 0.6 ? 1 : 2);
    const key = Math.floor(x / CH) + ',' + Math.floor(z / CH) + ',' + type;
    let c = chunks.get(key); if (!c) { c = { type, list: [], cx: (Math.floor(x / CH) + 0.5) * CH, cz: (Math.floor(z / CH) + 0.5) * CH }; chunks.set(key, c); }
    const s = 0.75 + rng() * 0.6; c.list.push([x, H(x, z) - 0.2, z, rng() * 6.28, s, (rng() - 0.5) * 0.08]);
    world.add(x, H(x, z) + 3, z, 0.28 * s, 3, 0.28 * s, 0, 'tree');
    placed++;
  }
  const out = [];
  const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sv = new THREE.Vector3();
  for (const c of chunks.values()) {
    const T = types[c.type]; const n = c.list.length;
    const im1 = new THREE.InstancedMesh(T.trunk, T.bark, n), im2 = new THREE.InstancedMesh(T.fol, leaf, n);
    c.list.forEach(([x, y, z, r, s, tilt], i) => { e.set(tilt, r, tilt * 0.5); qq.setFromEuler(e); v.set(x, y, z); sv.set(s, s, s); m4.compose(v, qq, sv); im1.setMatrixAt(i, m4); im2.setMatrixAt(i, m4); });
    im1.castShadow = im2.castShadow = true; im1.receiveShadow = im2.receiveShadow = true;
    im1.computeBoundingSphere(); im2.computeBoundingSphere();
    group.add(im1); group.add(im2);
    out.push({ cx: c.cx, cz: c.cz, meshes: [im1, im2] });
  }
  return out;
}

// light stainless cladding panels of the New Safe Confinement (procedural; rust textures read as black in shade)
function nscPanels() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#c9cdd0'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 16; i++) { const v = 196 + ((i * 37) % 23) - 11; x.fillStyle = `rgb(${v},${v + 3},${v + 6})`; x.fillRect(i * 16, 0, 16, 256); }
  x.fillStyle = 'rgba(60,66,70,0.55)'; for (let i = 0; i < 16; i++) x.fillRect(i * 16, 0, 1.5, 256);
  x.fillStyle = 'rgba(70,74,78,0.5)'; for (let j = 0; j < 4; j++) x.fillRect(0, j * 64, 256, 2);
  for (let k = 0; k < 40; k++) { const sx = Math.random() * 256, sw = 2 + Math.random() * 6, a = 0.04 + Math.random() * 0.08; const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, `rgba(90,84,74,${a})`); g.addColorStop(1, 'rgba(90,84,74,0)'); x.fillStyle = g; x.fillRect(sx, Math.random() * 64, sw, 256); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
