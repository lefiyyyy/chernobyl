import * as THREE from 'three';
import { MAT } from '../gfx/materials.js';
import { box, cyl, capsule, sphere, xf } from '../gfx/geo.js';
import { DC } from '../gfx/decals.js';
import { bakeCorpse } from '../game/enemies.js';
import * as P from './props.js';

// Environmental storytelling for the interiors: the dead, blood, last stands, writing on the walls,
// spray-painted arrows that quietly lead toward the way out. Everything is seeded (same every run).
const bagMat = new THREE.MeshStandardMaterial({ color: 0x313a2e, roughness: 0.2, metalness: 0.0, envMapIntensity: 1.4 });
const stain = new THREE.MeshStandardMaterial({ color: 0x3a0705, roughness: 0.35, metalness: 0 });
const brass = new THREE.MeshStandardMaterial({ color: 0xa8843e, roughness: 0.32, metalness: 1.0 });
const sheet = () => MAT.clothWhite || MAT.paper;
const DENS = { plant: 1, hospital: 0.75, school: 0.45, bunker: 0.7 };
const KINDS = { plant: ['soldier', 'liquidator', 'soldier', 'liquidator', 'soldier'], hospital: ['liquidator', 'liquidator', 'soldier'], school: ['soldier', 'liquidator'], bunker: ['soldier', 'soldier', 'liquidator'] };

// hand-placed set pieces on the main route through Unit 3/4 (grid cells of level 0)
const SET = {
  plant0: [
    ['sit', 66, 1, 'soldier'], ['writing', 68, 1, DC.txtHear], ['lie', 63, 3, 'liquidator', 'curl'], ['pinned', 54, 2], ['dragSrc', 59, 3],
    ['sheetBed', 56, 6], ['sheetBed', 59, 10], ['writing', 55, 8, DC.txtSorry], ['hands', 60, 7], ['spray', 57, 11],
    ['bags', 58, 19, 6], ['lie', 64, 14, 'soldier', 'supine', true], ['writing', 55, 13, DC.tally], ['sit', 68, 11, 'liquidator'],
    ['laststand', 50, 24], ['lie', 46, 22, 'liquidator', 'prone'], ['writing', 35, 22, DC.txtBelow], ['bags', 22, 26, 4],
    ['sitYaw', 13, 9, 'soldier', 0], ['writing', 9, 5, DC.txtDown], ['lie', 15, 19, 'soldier', 'prone', true], ['sit', 1, 14, 'liquidator'], ['writing', 7, 6, DC.txtBack],
    ['dragTo', 10, 21, 8, 18], ['graffiti', 3, 1], ['trefoil', 29, 17],
  ],
  plant1: [['laststand', 20, 10], ['bags', 6, 4, 5], ['writing', 4, 1, DC.txtBelow]],
};

export function dressLevel(c) {
  const { id, li, at, isWall, isFloor, wx, wz, room, oy, W, Hh, C, kit, decals, area } = c;
  const dens = DENS[id] || 0.5; const R = () => kit.r();
  const kinds = KINDS[id] || KINDS.plant; const pickKind = () => kinds[Math.floor(R() * kinds.length)];
  const used = []; const near = (x, z, d) => used.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < d * d);
  const wallN = (i, j) => { const d = []; if (isWall(at(i, j - 1))) d.push(0); if (isWall(at(i, j + 1))) d.push(Math.PI); if (isWall(at(i - 1, j))) d.push(Math.PI / 2); if (isWall(at(i + 1, j))) d.push(-Math.PI / 2); return d; };
  const wallPos = (i, j, yaw, d = 0) => [wx(i) - Math.sin(yaw) * (C / 2 - d), wz(j) - Math.cos(yaw) * (C / 2 - d)];
  const H = (i, j) => room(i, j).h;
  const casings = (x, z, n, r) => { for (let k = 0; k < n; k++) { kit.frame(x + (R() - 0.5) * r * 2, oy, z + (R() - 0.5) * r * 2, R() * 6); kit.part(cyl(0.0055, 0.0055, 0.024, 6), brass, 0, 0.0055, 0, Math.PI / 2, 0, 0); } };
  const pool = (x, z, s = 1, small = false) => decals.floor(x, oy, z, R() * 6.28, 1.6 * s, 1.6 * s, small ? DC.poolSmall : DC.pool, R() < 0.5);

  // --- corpses
  const corpse = (x, z, yaw, kind, pose, loot = false) => {
    const key = bakeCorpse(kind, pose); kit.frame(x, oy, z, yaw); kit.model(key, 0, 0, 0, 0, 1);
    const fx = pose === 'sit' || pose === 'slump' ? 0.55 : 0; const px = x + Math.sin(yaw) * fx, pz = z + Math.cos(yaw) * fx;
    pool(px, pz, 0.9 + R() * 0.6); used.push([x, z]);
    if (loot) area.loot.push({ x: px, y: oy, z: pz, kind: 'body' });
    return [px, pz];
  };
  const sitAt = (i, j, kind, pose = 'sit', loot = R() < 0.35) => {
    const dirs = wallN(i, j); if (!dirs.length) return false; const yaw = dirs[0]; const [x, z] = wallPos(i, j, yaw, 0.04);
    corpse(x, z, yaw, kind, pose, loot); decals.wall(x, oy + 1.15, z, yaw, 1.3, 1.9, DC.smearDown, (R() - 0.5) * 0.1);
    if (R() < 0.5) { kit.frame(x + Math.cos(yaw) * 0.7, oy, z - Math.sin(yaw) * 0.7, yaw + 1.3); kit.model('bolt_action_rifle_7_62', 0, 0.035, 0.4, R() * 0.4, 1, Math.PI / 2, 0); }
    return true;
  };
  const lieAt = (i, j, kind, pose, loot = R() < 0.35) => { corpse(wx(i) + (R() - 0.5) * 0.4, wz(j) + (R() - 0.5) * 0.4, R() * 6.28, kind, pose, loot); };
  const bags = (i, j, n) => {
    const dirs = wallN(i, j); const yaw = dirs.length ? dirs[0] : 0; const ax = Math.cos(yaw), az = -Math.sin(yaw);
    const [x0, z0] = wallPos(i, j, yaw, 1.0);
    for (let k = 0; k < n; k++) { const x = x0 + ax * k * 0.68, z = z0 + az * k * 0.68; kit.frame(x, oy, z, yaw + (R() - 0.5) * 0.12);
      kit.part(capsule(0.26, 1.25, 4, 12), bagMat, 0, 0.13, 0, Math.PI / 2, 0, 0, 1.0, 1, 0.48); kit.part(sphere(0.18, 10, 8), bagMat, 0, 0.17, 0.62, 0, 0, 0, 1, 0.6, 1);
      kit.part(box(0.018, 0.012, 1.5), MAT.black, 0.04, 0.255, 0); kit.part(box(0.07, 0.003, 0.1), MAT.paper, 0.15, 0.2, -0.85, 0, 0.3, 0);
      if (R() < 0.4) pool(x + (R() - 0.5) * 0.4, z + (R() - 0.5) * 0.4, 0.7, true); used.push([x, z]); }
  };
  const sheetBody = (x, y, z, yaw) => {
    kit.frame(x, y, z, yaw); const m = sheet();
    kit.part(capsule(0.25, 1.25, 4, 14), m, 0, 0.13, 0, Math.PI / 2, 0, 0, 1.08, 1, 0.6); kit.part(sphere(0.2, 12, 8), stain, 0.02, 0.215, -0.25, 0, 0, 0, 1.1, 0.12, 1.4); kit.part(sphere(0.15, 12, 8), m, 0, 0.16, -0.78, 0, 0, 0, 1, 0.75, 1.1);
    kit.part(sphere(0.09, 8, 6), m, 0.1, 0.2, 0.82, 0, 0, 0, 1, 1.3, 1); kit.part(sphere(0.09, 8, 6), m, -0.1, 0.2, 0.82, 0, 0, 0, 1, 1.3, 1);
    kit.part(box(0.06, 0.6, 0.04), m, 0.33, -0.18, -0.1, 0, 0, 0.1); // arm hanging out from under the sheet
    decals.floor(x + Math.cos(yaw) * 0.4, oy, z - Math.sin(yaw) * 0.4, R() * 6, 1.1, 1.1, DC.poolSmall);
  };
  const lastStand = (i, j) => {
    const x = wx(i), z = wz(j);
    for (let k = -2; k <= 2; k++) for (let l = 0; l < 3; l++) { kit.frame(x + k * 0.85 + (l % 2) * 0.4, oy, z - 1.2 + Math.abs(k) * 0.2, (R() - 0.5) * 0.2); kit.part(box(0.9, 0.3, 0.5, 1), MAT.olive, 0, 0.15 + l * 0.29, 0); }
    kit.frame(x, oy, z - 1.2); kit.col(0, 0.45, 0, 2.4, 0.45, 0.4);
    kit.frame(x + 2.6, oy, z - 0.6, 0.6); P.table && P.table(kit); kit.frame(x - 2.4, oy, z - 0.2, -0.5); kit.model('ammo_box', 0, 0, 0, 0.3); kit.model('ammo_box', 0.5, 0, 0.3, 1.3);
    corpse(x - 0.6, z - 0.4, Math.PI + 0.3, 'soldier', 'slump', true); corpse(x + 1.1, z + 0.9, 0.8, 'soldier', 'supine', false); corpse(x - 1.6, z + 1.6, 2.2, 'soldier', 'prone', true);
    casings(x, z - 0.2, 46, 1.8); kit.frame(x + 0.4, oy, z + 0.3, 1.0); kit.model('bolt_action_rifle_7_62', 0, 0.035, 0, 0.2, 1, Math.PI / 2, 0);
    for (let k = 0; k < 4; k++) pool(x + (R() - 0.5) * 3, z + R() * 2, 0.8, true);
    return [x, z];
  };
  const textAt = (i, j, cell) => { const d = wallN(i, j); if (!d.length) return; const [x, z] = wallPos(i, j, d[0]); decals.wall(x, oy + 1.65, z, d[0], 2.1, 2.1, cell, (R() - 0.5) * 0.08); };

  // set pieces first (they claim their cells)
  for (const s of SET[id + li] || []) {
    const [type, i, j] = s; const x = wx(i), z = wz(j);
    if (type === 'sit') sitAt(i, j, s[3], 'sit', true);
    else if (type === 'slump') sitAt(i, j, s[3], 'slump', true);
    else if (type === 'sitYaw') { const yaw = s[4]; corpse(x - Math.sin(yaw) * (C / 2 - 0.3), z - Math.cos(yaw) * (C / 2 - 0.3), yaw, s[3], 'slump', true); }
    else if (type === 'lie') { corpse(x, z, R() * 6.28, s[3], s[4], !!s[5]); }
    else if (type === 'writing') textAt(i, j, s[3]);
    else if (type === 'graffiti') textAt(i, j, DC.graffiti);
    else if (type === 'trefoil') textAt(i, j, DC.trefoil);
    else if (type === 'hands') { const d = wallN(i, j); if (d.length) { const [a, b] = wallPos(i, j, d[0]); decals.wall(a, oy + 1.3, b, d[0], 1.5, 1.5, DC.hands); } }
    else if (type === 'spray') { const d = wallN(i, j); if (d.length) { const [a, b] = wallPos(i, j, d[0]); decals.wall(a, oy + 1.4, b, d[0], 2.2, 2.2, DC.spray, 0, R() < 0.5); } pool(x, z, 0.9, true); }
    else if (type === 'bags') bags(i, j, s[3]);
    else if (type === 'sheetBed') sheetBody(x, oy + 0.56, z, R() < 0.5 ? 0 : Math.PI);
    else if (type === 'laststand') { lastStand(i, j); const d = wallN(i, j - 2); for (let k = -3; k <= 3; k += 2) { if (isWall(at(i + k, j - 3))) decals.wall(wx(i + k), oy + 1.4 + R() * 0.6, wz(j - 3) + C / 2, Math.PI * 0, 1.6, 1.6, DC.holes); } }
    else if (type === 'pinned') { const key = bakeCorpse('liquidator', 'prone'); kit.frame(x + 0.9, oy, z + 0.2, -Math.PI / 2); kit.model(key, 0, 0, 0, 0, 1); pool(x + 0.6, z, 1.3); decals.floor(x + 1.2, oy, z + 0.3, 0.3, 1.3, 1.3, DC.hands); used.push([x, z]); }
    else if (type === 'dragSrc') { pool(x, z, 1.1); decals.trail([[x, z], [x + 0.1, z + 1.6], [x - 0.2, z + 4.5], [x - 0.6, z + 7.5]], oy, 0.7); used.push([x, z]); }
    else if (type === 'dragTo') { const [ti, tj] = [s[3], s[4]]; pool(x, z, 1.2); decals.trail([[x, z], [(x + wx(ti)) / 2, (z + wz(tj)) / 2 + 0.4], [wx(ti), wz(tj)]], oy, 0.72); }
  }

  // procedural layer
  const doorNear = (i, j, r) => { for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if ('DLvE^'.includes(at(i + a, j + b))) return true; return false; };
  const texts = [DC.txtHear, DC.txtDown, DC.txtBack, DC.txtBelow, DC.tally, DC.txtSorry]; const tCount = {};
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    const ch = at(i, j); if (ch !== '.') continue; const x = wx(i), z = wz(j); const walls = wallN(i, j); const h = H(i, j);
    if (walls.length) {
      const yaw = walls[0]; const [a, b] = wallPos(i, j, yaw); const q = R();
      if (R() < 0.33) decals.wall(a + Math.cos(yaw) * (R() - 0.5), oy + Math.min(h, 4) - 1.0, b - Math.sin(yaw) * (R() - 0.5), yaw, 1.4 + R() * 0.8, 2.0, DC.grime);
      if (q < 0.045 * dens) decals.wall(a, oy + 1.2 + R() * 0.7, b, yaw, 1.4 + R() * 0.8, 1.4 + R() * 0.8, R() < 0.5 ? DC.splat : DC.spray, (R() - 0.5) * 0.5, R() < 0.5);
      else if (q < 0.075 * dens) decals.wall(a, oy + 1.15 + R() * 0.4, b, yaw, 0.95, 0.95, DC.hands, (R() - 0.5) * 0.4, R() < 0.5);
      else if (q < 0.09 * dens) decals.wall(a, oy + Math.min(h, 4) - 0.9, b, yaw, 1.3, 1.6, DC.drips);
      else if (q < 0.1 * dens && doorNear(i, j, 2) && !near(x, z, 8)) { const t = texts[Math.floor(R() * texts.length)]; if ((tCount[t] || 0) < 2) { tCount[t] = (tCount[t] || 0) + 1; decals.wall(a, oy + 1.6, b, yaw, 2.0, 2.0, t, (R() - 0.5) * 0.08); used.push([x, z]); } }
      else if (q < 0.115 * dens && !near(x, z, 6) && !doorNear(i, j, 1)) { sitAt(i, j, pickKind(), R() < 0.3 ? 'slump' : 'sit'); }
      else if (q < 0.122 && id !== 'school') decals.wall(a, oy + 1.5, b, yaw, 1.8, 1.8, DC.graffiti);
    } else {
      const q = R();
      if (q < 0.012 * dens && !near(x, z, 6) && !doorNear(i, j, 1)) lieAt(i, j, pickKind(), ['prone', 'supine', 'curl'][Math.floor(R() * 3)]);
      else if (q < 0.03 * dens) pool(x + (R() - 0.5), z + (R() - 0.5), 0.6 + R() * 0.5, true);
      else if (q < 0.036 * dens) decals.floor(x, oy, z, R() * 6.28, 1.8, 1.8, DC.boots, R() < 0.5);
      else if (q < 0.04 * dens && id === 'plant') casings(x, z, 8, 0.8);
    }
  }
}

// Spray-painted arrows on corridor walls pointing along the shortest walk toward `goal` (grid BFS).
export function routeArrows(c, goal) {
  const { at, isWall, isFloor, wx, wz, oy, W, Hh, C, decals, kit } = c; if (!goal) return;
  const gi = Math.floor((goal.x - (c.ox || 0)) / C), gj = Math.floor(goal.z / C); const D = new Int32Array(W * Hh).fill(-1); const q = [[gi, gj]]; if (gi < 0 || gj < 0 || gi >= W || gj >= Hh) return; D[gj * W + gi] = 0;
  while (q.length) { const [i, j] = q.shift(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + a, nj = j + b; if (ni < 0 || nj < 0 || ni >= W || nj >= Hh) continue; if (D[nj * W + ni] >= 0 || !isFloor(at(ni, nj)) || 'L v'.includes(at(ni, nj))) continue; D[nj * W + ni] = D[j * W + i] + 1; q.push([ni, nj]); } }
  const placed = [];
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    if (at(i, j) !== '.' || D[j * W + i] < 6) continue; const d = D[j * W + i]; let yaw = null;
    if (isWall(at(i, j - 1))) yaw = 0; else if (isWall(at(i, j + 1))) yaw = Math.PI; else continue;
    const dl = D[j * W + i - 1], dr = D[j * W + i + 1]; if (dl < 0 && dr < 0) continue;
    const towardMinusX = dl >= 0 && (dr < 0 || dl < dr); if (!(dl === d - 1 || dr === d - 1)) continue;
    if (placed.some(([a, b]) => Math.abs(a - i) + Math.abs(b - j) < 14) || kit.r() > 0.22) continue;
    // wall normal +z (yaw 0) => decal right vector is +x; arrow cell points right
    const pointsRight = yaw === 0 ? !towardMinusX : towardMinusX;
    decals.wall(wx(i), oy + 1.25, wz(j) - Math.cos(yaw) * C / 2, yaw, 1.1, 1.1, DC.arrow, 0, !pointsRight); placed.push([i, j]);
  }
}
