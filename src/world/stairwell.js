import * as THREE from 'three';
import { MAT } from '../gfx/materials.js';
import { box, cyl, sphere, xf } from '../gfx/geo.js';
import * as P from './props.js';
import { DC } from '../gfx/decals.js';
import { bakeCorpse } from '../game/enemies.js';

// Walkable 4-storey switchback stairwell (Soviet "лестничная клетка") from the Unit 3 roof hatch
// down to the deaerator gallery. Every step is a real collider, so the player physically walks down.
const signCache = {};
function signMat(text, sub) {
  const k = text + '|' + sub; if (signCache[k]) return signCache[k];
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = 'rgba(0,0,0,0)'; x.fillRect(0, 0, 256, 128);
  x.font = 'bold 54px "Oswald", Arial Narrow, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#b3261e';
  x.fillText(text, 128, 64); x.font = 'bold 26px "Oswald", Arial Narrow, sans-serif'; x.fillText(sub, 128, 106);
  // stencil drips / wear
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 260; i++) { x.globalAlpha = Math.random() * 0.8; x.fillRect(Math.random() * 256, Math.random() * 128, 1 + Math.random() * 4, 1 + Math.random() * 3); }
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 0.5; x.fillStyle = '#7a1712';
  for (let i = 0; i < 6; i++) { const dx = 40 + Math.random() * 180; x.fillRect(dx, 70 + Math.random() * 10, 2, 10 + Math.random() * 40); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (signCache[k] = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.3, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
}

export function buildStairwell(area, kit, batch, world, group, o) {
  const plaster = MAT.peelCream.clone(); plaster.color.setHex(0x8f877a); plaster.name = 'stairPlaster';
  const X0 = o.x0, Z0 = o.z0;                       // inner west face, inner north face
  const W = 3.6, FW = 1.5, SP = 0.6;                // inner width, flight width, spine wall
  const LA = 1.8, FL = 3.0, LB = 1.8;                // landing A depth, flight run, landing B depth
  const FLOORS = 4, FH = 4, TOP = FLOORS * FH, N = 10, RISE = 2 / N, RUN = FL / N;
  const zA0 = Z0, zA1 = Z0 + LA, zB0 = zA1 + FL, zB1 = zB0 + LB;
  const xW0 = X0, xW1 = X0 + FW, xE0 = xW1 + SP, xE1 = X0 + W, xm = (xW0 + xE1) / 2;
  const H = TOP + 4.2;
  const add = (cx, cy, cz, w, h, d, mat, ts = 2, col = true, tag = 'wall') => { const g = box(w, h, d, ts); xf(g, cx, cy, cz); batch.addRaw(g, mat); if (col) world.add(cx, cy, cz, w / 2, h / 2, d / 2, 0, tag); };
  const vis = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { xf(geo, x, y, z, rx, ry, rz); batch.addRaw(geo, mat); };
  // ---- landings ----
  for (let f = 0; f <= FLOORS; f++) add(xm, f * FH - 0.15, (zA0 + zA1) / 2, W, 0.3, LA, MAT.cfloor, 2);
  for (let f = 0; f < FLOORS; f++) add(xm, f * FH + 2 - 0.15, (zB0 + zB1) / 2, W, 0.3, LB, MAT.cfloor, 2);
  // ---- flights ----
  const slope = Math.atan2(2, FL), sl = Math.hypot(2, FL);
  for (let f = 0; f < FLOORS; f++) {
    const Y = f * FH;
    for (let i = 0; i < N; i++) {
      const tW = Y + RISE * (i + 1), zW = zA1 + RUN * (i + 0.5);       // west flight climbs towards +z
      const tE = Y + 2 + RISE * (i + 1), zE = zB0 - RUN * (i + 0.5);   // east flight climbs towards -z
      add(xW0 + FW / 2, tW - RISE / 2, zW, FW, RISE, RUN, MAT.dconc, 1);
      add(xE0 + FW / 2, tE - RISE / 2, zE, FW, RISE, RUN, MAT.dconc, 1);
      // worn steel nosing
      vis(box(FW, 0.025, 0.05, 1), MAT.rustDark, xW0 + FW / 2, tW + 0.005, zW + RUN / 2 - 0.025);
      vis(box(FW, 0.025, 0.05, 1), MAT.rustDark, xE0 + FW / 2, tE + 0.005, zE - RUN / 2 + 0.025);
    }
    // sloped soffits under each flight (visual)
    vis(box(FW, 0.22, sl, 2), MAT.dconcDark, xW0 + FW / 2, Y + 1 - 0.14, (zA1 + zB0) / 2, -slope);
    vis(box(FW, 0.22, sl, 2), MAT.dconcDark, xE0 + FW / 2, Y + 3 - 0.14, (zA1 + zB0) / 2, slope);
    // handrails along the spine (steel pipe + balusters)
    vis(cyl(0.025, 0.025, sl, 6), MAT.rustDark, xW1 - 0.06, Y + 1 + 0.92, (zA1 + zB0) / 2, Math.PI / 2 - slope);
    vis(cyl(0.025, 0.025, sl, 6), MAT.rustDark, xE0 + 0.06, Y + 3 + 0.92, (zA1 + zB0) / 2, Math.PI / 2 + slope);
    for (let i = 0; i < N; i += 2) {
      vis(box(0.02, 0.92, 0.02, 1), MAT.rustDark, xW1 - 0.06, Y + RISE * (i + 1) + 0.46, zA1 + RUN * (i + 0.5));
      vis(box(0.02, 0.92, 0.02, 1), MAT.rustDark, xE0 + 0.06, Y + 2 + RISE * (i + 1) + 0.46, zB0 - RUN * (i + 0.5));
    }
  }
  // ---- shell: walls, spine, ceiling ----
  const dz0 = o.doorZ0, dz1 = o.doorZ1;
  add(X0 - 0.15, H / 2, (zA0 - 0.3 + dz0) / 2, 0.3, H, dz0 - zA0 + 0.3, plaster, 2.5);
  add(X0 - 0.15, H / 2, (dz1 + zB1 + 0.3) / 2, 0.3, H, zB1 + 0.3 - dz1, plaster, 2.5);
  add(X0 - 0.15, (2.6 + H) / 2, (dz0 + dz1) / 2, 0.3, H - 2.6, dz1 - dz0, plaster, 2.5);
  add(xE1 + 0.15, H / 2, (zA0 + zB1) / 2, 0.3, H, zB1 - zA0 + 0.6, plaster, 2.5);
  add(xm, H / 2, zA0 - 0.15, W + 0.6, H, 0.3, plaster, 2.5);
  add(xm, H / 2, zB1 + 0.15, W + 0.6, H, 0.3, plaster, 2.5);
  add((xW1 + xE0) / 2, H / 2, (zA1 + zB0) / 2, SP, H, FL, MAT.dconc, 2.5);
  add(xm, H + 0.2, (zA0 + zB1) / 2, W + 0.6, 0.4, zB1 - zA0 + 0.6, MAT.dconcDark, 2);
  // top-floor guard rail where the (missing) next flight would start
  add(xW0 + FW / 2, TOP + 0.55, zA1 + 0.04, FW, 1.1, 0.08, MAT.rustDark, 1);
  // green dado band per landing (Soviet stairwell paint scheme)
  for (let f = 0; f <= FLOORS; f++) {
    const Y = f * FH;
    vis(box(W, 1.45, 0.02, 2), MAT.paintGreen, xm, Y + 0.72, zA0 + 0.01);
    vis(box(0.02, 1.45, LA, 2), MAT.paintGreen, xE1 - 0.01, Y + 0.72, (zA0 + zA1) / 2);
    if (f > 0) vis(box(0.02, 1.45, LA, 2), MAT.paintGreen, X0 + 0.01, Y + 0.72, (zA0 + zA1) / 2);
    if (f < FLOORS) {
      vis(box(W, 1.45, 0.02, 2), MAT.paintGreen, xm, Y + 2 + 0.72, zB1 - 0.01);
      vis(box(0.02, 1.45, LB, 2), MAT.paintGreen, xE1 - 0.01, Y + 2 + 0.72, (zB0 + zB1) / 2);
      vis(box(0.02, 1.45, LB, 2), MAT.paintGreen, X0 + 0.01, Y + 2 + 0.72, (zB0 + zB1) / 2);
    }
    // elevation stencil
    const label = f === 0 ? 'ОТМ. ±0.0' : `ОТМ. +${(f * FH).toFixed(1)}`;
    { const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.55), signMat(label, 'БЛОК 3 · ЛК-2')); sg.position.set(xm + 0.6, Y + 1.85, zA0 + 0.03); sg.receiveShadow = true; group.add(sg); }
    // ceiling lamp (cage + bulb)
    const lit = f !== 2;
    vis(cyl(0.12, 0.09, 0.16, 8), lit ? MAT.lamp : MAT.paintGrey, xm, Y + 3.68, (zA0 + zA1) / 2);
    area.vlights.push({ x: xm, y: Y + 3.4, z: (zA0 + zA1) / 2, color: f === TOP / FH ? 0xd8e4ff : 0xffd6a0, intensity: f === 1 ? 26 : 14, range: 9, flicker: f === 3 || f === 1 });
    if (f < FLOORS) { vis(box(0.22, 0.12, 0.12, 1), MAT.redLight, xm, Y + 2 + 3.2, zB1 - 0.08); area.vlights.push({ x: xm, y: Y + 2 + 2.9, z: zB1 - 0.5, color: 0xff2a14, intensity: 7, range: 7, flicker: f === 2 }); }
    // boarded-up doors on intermediate floors (west wall)
    if (f > 0 && f < FLOORS) {
      const dz = (zA0 + zA1) / 2;
      vis(box(0.06, 2.2, 1.2, 1), MAT.rust, X0 + 0.04, Y + 1.1, dz);
      for (let k = 0; k < 4; k++) vis(box(0.04, 0.16, 1.5, 1), MAT.woodDark, X0 + 0.1, Y + 0.5 + k * 0.5, dz, (k % 2 ? 0.25 : -0.2), 0, 0);
    }
  }
  // ---- roof exit (top floor, east wall) ----
  const dzc = (zA0 + zA1) / 2;
  vis(box(0.08, 2.3, 1.1, 1), MAT.rust, xE1 - 0.05, TOP + 1.15, dzc);
  vis(box(0.02, 2.2, 0.04, 1), MAT.lamp, xE1 - 0.1, TOP + 1.1, dzc + 0.55); // daylight leaking through the gap
  area.vlights.push({ x: xE1 - 0.6, y: TOP + 1.6, z: dzc, color: 0xcfe0ff, intensity: 10, range: 6, flicker: false });
  area.roofExit = { x: xE1 - 0.6, y: TOP, z: dzc };
  area.roofSpawn = { x: xE0 + FW / 2, y: TOP, z: dzc, yaw: Math.PI };
  // ---- urbex dressing ----
  const k = kit; const masks = area.masks;
  for (let f = 0; f <= FLOORS; f++) {
    const Y = f * FH;
    for (let i = 0; i < 3 + (f % 2) * 3; i++) masks.push([xW0 + 0.3 + k.r() * (W - 0.6), Y + 0.035, zA0 + 0.3 + k.r() * (LA - 0.6), k.r() * 6.28, -Math.PI / 2 + (k.r() - 0.5) * 0.6]);
    for (let i = 0; i < 5; i++) vis(box(0.21, 0.004, 0.3, 1), MAT.paper, xW0 + 0.3 + k.r() * (W - 0.6), Y + 0.004 + i * 0.001, zA0 + 0.3 + k.r() * (LA - 0.6), 0, k.r() * 6, 0);
    if (f < FLOORS) for (let i = 0; i < 3; i++) masks.push([xW0 + 0.3 + k.r() * (W - 0.6), Y + 2.035, zB0 + 0.3 + k.r() * (LB - 0.6), k.r() * 6.28, -Math.PI / 2]);
  }
  // masks dropped on the steps themselves
  for (let i = 0; i < 14; i++) { const f = (k.r() * FLOORS) | 0, s = (k.r() * N) | 0; masks.push([xE0 + 0.2 + k.r() * (FW - 0.4), f * FH + 2 + RISE * (s + 1) + 0.035, zB0 - RUN * (s + 0.5), k.r() * 6.28, -Math.PI / 2]); }
  // collapsed plaster & rubble on landing B(+6), dead liquidator's kit on B(+10)
  kit.frame(xE1 - 0.7, 6, zB1 - 0.6, 0.4); P.rubble(kit, 0.35);
  kit.frame(X0 + 0.6, 10, zB1 - 0.7, 0); P.crate(kit, 0.62); area.loot.push({ x: X0 + 0.6, y: 10, z: zB1 - 0.7, kind: 'crate' });
  { // the dead of the stairwell: a liquidator on B(+10), a soldier slumped on A(+12), blood and writing on the walls
    const dc = area.decals;
    kit.frame(xm + 0.2, 10, zB0 + 1.05, Math.PI / 2 + 0.15); kit.model(bakeCorpse('liquidator', 'supine'), 0, 0, 0, 0, 1);
    kit.frame(xm + 0.95, 12, zA0 + 0.04, 0); kit.model(bakeCorpse('soldier', 'sit'), 0, 0, 0, 0, 1); area.loot.push({ x: xm + 0.95, y: 12, z: zA0 + 0.6, kind: 'body' });
    kit.frame(xm - 0.7, 4, zA0 + 0.9, 0.4); kit.model(bakeCorpse('soldier', 'curl'), 0, 0, 0, 0, 1);
    if (dc) {
      dc.floor(xm + 0.2, 10, zB0 + 0.9, 0.4, 1.9, 1.9, DC.pool); dc.floor(xm + 0.95, 12, zA0 + 0.6, 1.2, 1.5, 1.5, DC.pool); dc.floor(xm - 0.6, 4, zA0 + 0.9, 2, 1.4, 1.4, DC.poolSmall);
      dc.wall(xm + 0.95, 13.2, zA0, 0, 1.3, 1.9, DC.smearDown);
      dc.wall(xm, 9.65, zA0, 0, 2.3, 2.3, DC.txtDown); dc.wall(xm - 0.4, 5.6, zA0, 0, 2.2, 2.2, DC.txtHear); dc.wall(xm, 7.5, zB1, Math.PI, 1.9, 1.9, DC.tally);
      dc.wall(xm, 1.6, zA0, 0, 2, 2, DC.graffiti); dc.wall(xm + 0.2, 15.4, zB1, Math.PI, 1.8, 1.8, DC.trefoil);
      for (let f = 0; f < FLOORS; f++) { // hands dragged along the walls beside the flights, drips under the landings
        dc.wall(xW0, f * FH + 1.6 + 1.0, zA1 + 1.2, Math.PI / 2, 1.2, 1.2, DC.hands, -0.3); dc.wall(xE1, f * FH + 3.4, zB0 - 1.0, -Math.PI / 2, 1.3, 1.3, f % 2 ? DC.splat : DC.hands, 0.4);
        dc.wall(xW0, f * FH + 3.3, zB1 - 0.9, Math.PI / 2, 1.4, 1.4, DC.grime); dc.wall(xE1, f * FH + 1.3, zA0 + 0.9, -Math.PI / 2, 1.4, 1.6, DC.grime);
      }
      dc.wall(xE1, 11.0, zA1 - 0.2, -Math.PI / 2, 1.5, 1.5, DC.spray, 0, true); dc.wall(xW0, 6.8, zB0 + 0.9, Math.PI / 2, 1.3, 1.6, DC.drips);
    }
  }
  // scanned clutter on landings
  const PL = [['trashbag', 0, 0.6], ['cardboard_box_01', 4, 1.4], ['rubber_boots', 8, 1], ['russian_food_cans_01', 12, 1.3], ['trashbag', 16, 0.8], ['cement_bag', 6, 1], ['cardboard_box_01', 14, 1.3]];
  for (const [m, y, s] of PL) { const onB = y % 4 === 2; kit.frame(onB ? xE1 - 0.45 : X0 + 0.45, y, onB ? zB1 - 0.5 : zA0 + 0.45, k.r() * 6); kit.model(m, 0, 0, 0, 0, s); }
  for (let f = 0; f <= FLOORS; f++) { kit.frame(xm - 0.9, f * FH + 3.7, (zA0 + zA1) / 2, 0); kit.model('caged_hanging_light', 0, 0, 0, Math.PI / 2, 0.55); }
  kit.frame(X0 + 0.06, 13.3, zB0 + 0.9, Math.PI / 2); kit.model('power_box_01', 0, 0, 0, 0, 1.3);
  // dangling cable down the well
  vis(cyl(0.012, 0.012, 9, 4), MAT.black, (xW1 + xE0) / 2 + 0.33, TOP - 2.5, zA1 + 0.1, 0.03, 0, 0.02);
  area.hot.push({ x: xm, z: zB1 - 0.8, r: 1.6, v: 140, y: 10 });
  return { top: TOP, x0: X0, x1: xE1, z0: zA0, z1: zB1 };
}
