import * as THREE from 'three';
import { MODELS } from '../gfx/models.js';
import { box, cyl, sphere, torus, capsule, xf, merge } from '../gfx/geo.js';
import { MAT } from '../gfx/materials.js';

// Kit: places prop parts into a Batch with a "frame" transform (position + yaw) and registers colliders.
export class Kit {
  constructor(batch, world) { this.b = batch; this.w = world; this.fx = 0; this.fy = 0; this.fz = 0; this.fr = 0; this.c = 1; this.s = 0; this.rng = mulberry(7); }
  frame(x, y, z, ry = 0) { this.fx = x; this.fy = y; this.fz = z; this.fr = ry; this.c = Math.cos(ry); this.s = Math.sin(ry); return this; }
  part(geo, mat, lx = 0, ly = 0, lz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const g = geo.clone(); xf(g, lx, ly, lz, rx, ry, rz, sx, sy, sz); xf(g, this.fx, this.fy, this.fz, 0, this.fr, 0);
    this.b.addRaw(g, mat, this.fx, this.fz); return this;
  }
  col(lx, ly, lz, hx, hy, hz, ry = 0, tag = null) {
    if (!this.w) return null;
    const wx = this.fx + lx * this.c + lz * this.s, wz = this.fz - lx * this.s + lz * this.c;
    return this.w.add(wx, this.fy + ly, wz, hx, hy, hz, this.fr + ry, tag);
  }
  r() { return this.rng(); }
  // place a photoscanned model (instanced at build time) in the current frame
  model(name, lx = 0, ly = 0, lz = 0, ry = 0, s = 1, rx = 0, rz = 0) {
    if (!this.placer || !MODELS[name]) return false;
    const wx = this.fx + lx * this.c + lz * this.s, wz = this.fz - lx * this.s + lz * this.c;
    return this.placer.add(name, wx, this.fy + ly, wz, this.fr + ry, s, rx, rz);
  }
}
export function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// cached unit primitives
const G = {};
function g(name, f) { return G[name] || (G[name] = f()); }
const B = (w, h, d, ts = 1) => box(w, h, d, ts);
const wheel = () => g('wheel', () => xf(cyl(0.5, 0.5, 0.35, 14, 1), 0, 0, 0, 0, 0, Math.PI / 2));

// ---------------- vehicles ----------------
export function truck(k, paint = MAT.paintGreen) {
  k.part(B(2.4, 1.0, 6.4), MAT.rustDark, 0, 1.05, 0);
  k.part(B(2.3, 1.5, 1.9), paint, 0, 2.2, 2.2); k.part(B(2.2, 0.6, 0.06), MAT.glass, 0, 2.55, 3.16);
  k.part(B(2.2, 0.9, 1.3), paint, 0, 1.7, 3.6, -0.12, 0, 0);
  k.part(B(2.5, 0.1, 4.2), MAT.wood, 0, 1.6, -1.0); k.part(B(0.08, 0.7, 4.2), MAT.woodDark, 1.21, 2.0, -1.0); k.part(B(0.08, 0.7, 4.2), MAT.woodDark, -1.21, 2.0, -1.0); k.part(B(2.5, 0.7, 0.08), MAT.woodDark, 0, 2.0, -3.1);
  for (const z of [2.8, -0.8, -2.2]) for (const x of [-1.05, 1.05]) k.part(wheel(), MAT.black, x, 0.5, z);
  k.col(0, 1.5, 0.2, 1.25, 1.5, 3.4);
}
export function bus(k, paint = MAT.paintYellow) {
  k.part(B(2.5, 2.5, 9.5), paint, 0, 1.75, 0);
  k.part(B(2.52, 0.9, 8.4), MAT.glass, 0, 2.35, -0.3); k.part(B(2.3, 1.0, 0.06), MAT.glass, 0, 2.2, 4.76);
  k.part(B(2.4, 0.15, 9.3), MAT.rustDark, 0, 3.05, 0);
  for (const z of [3.2, -3.0]) for (const x of [-1.1, 1.1]) k.part(wheel(), MAT.black, x, 0.5, z);
  k.col(0, 1.6, 0, 1.25, 1.6, 4.75);
}
export function car(k, paint = MAT.paintBlue) {
  k.part(B(1.65, 0.7, 4.1), paint, 0, 0.75, 0); k.part(B(1.5, 0.6, 2.0), paint, 0, 1.4, -0.3);
  k.part(B(1.52, 0.45, 1.6), MAT.glass, 0, 1.42, -0.3);
  for (const z of [1.3, -1.3]) for (const x of [-0.78, 0.78]) k.part(wheel(), MAT.black, x, 0.32, z, 0, 0, 0, 0.62);
  k.col(0, 0.8, 0, 0.85, 0.8, 2.05);
}
export function apc(k) {
  const m = MAT.paintGreen;
  k.part(B(2.8, 1.3, 7.2), m, 0, 1.5, 0); k.part(B(2.5, 0.7, 3.2), m, 0, 2.5, -0.6); k.part(B(2.6, 0.9, 1.6), m, 0, 1.6, 3.9, 0.5, 0, 0);
  k.part(cyl(0.55, 0.6, 0.5, 10), m, 0, 3.05, 0.4); k.part(xf(cyl(0.07, 0.07, 2.2, 6), 0, 0, 0, Math.PI / 2, 0, 0), MAT.black, 0, 3.1, 1.6);
  for (const z of [2.6, 1.0, -1.0, -2.6]) for (const x of [-1.35, 1.35]) k.part(wheel(), MAT.black, x, 0.6, z, 0, 0, 0, 1.15);
  k.col(0, 1.5, 0, 1.45, 1.6, 3.9);
}
export function heliWreck(k) {
  const m = MAT.paintGreen;
  k.part(capsule(1.35, 6.5, 4, 10), m, 0, 1.7, 0, Math.PI / 2, 0, 0.2);
  k.part(B(1.8, 1.4, 1.6), MAT.glass, 0, 1.9, 4.2);
  k.part(cyl(0.35, 0.5, 6.5, 8), m, 0, 2.2, -6.5, Math.PI / 2, 0, 0);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; k.part(B(0.4, 0.06, 9.5), MAT.paintGrey, Math.sin(a) * 4.6, 3.0 - Math.abs(Math.cos(a)) * 0.6, Math.cos(a) * 4.6, 0.1, a, 0.15); }
  k.col(0, 1.7, 0, 1.4, 1.6, 4.6); k.col(0, 2.2, -6.5, 0.5, 0.5, 3.2);
}
export function wagon(k, paint = MAT.paintGreen) {
  k.part(B(3.1, 3.2, 19), paint, 0, 2.6, 0); k.part(B(3.12, 0.9, 17.5), MAT.glass, 0, 3.0, 0);
  k.part(B(2.9, 0.4, 18.6), MAT.rustDark, 0, 4.4, 0, 0, 0, 0);
  for (const z of [6.5, -6.5]) { k.part(B(2.6, 0.8, 2.8), MAT.rustDark, 0, 0.6, z); }
  k.col(0, 2.6, 0, 1.6, 2.6, 9.5);
}
export function barrel(k, mat = MAT.paintYellow, tipped = false) {
  if (k.model('Barrel_01', 0, tipped ? 0.29 : 0, 0, k.r() * 6, 1.05, tipped ? Math.PI / 2 : 0)) { if (tipped) k.col(0, 0.3, 0, 0.3, 0.3, 0.46); else k.col(0, 0.46, 0, 0.3, 0.46, 0.3); return; }
  if (tipped) { k.part(cyl(0.32, 0.32, 0.9, 12, 1), mat, 0, 0.32, 0, Math.PI / 2, 0, 0); k.col(0, 0.32, 0, 0.32, 0.32, 0.45); }
  else { k.part(cyl(0.32, 0.32, 0.9, 12, 1), mat, 0, 0.45, 0); k.part(torus(0.32, 0.025, 4, 14), MAT.rustDark, 0, 0.6, 0, Math.PI / 2, 0, 0); k.col(0, 0.45, 0, 0.32, 0.45, 0.32); }
}
export function crate(k, s = 1) { if (k.model('wooden_military_crate', 0, 0, 0, 0, s * 0.95)) { k.col(0, 0.23 * s, 0, 0.6 * s, 0.23 * s, 0.26 * s); if (s > 0.7 && k.r() < 0.5) k.model('ammo_box', 0.25 * s, 0.445 * s, 0, k.r() * 0.6, 1.1); return; } k.part(B(1.1 * s, 0.8 * s, 0.8 * s, 1), MAT.wood, 0, 0.4 * s, 0); k.col(0, 0.4 * s, 0, 0.55 * s, 0.4 * s, 0.4 * s); }
export function lampPost(k) {
  k.part(cyl(0.08, 0.12, 9, 8), MAT.paintGrey, 0, 4.5, 0); k.part(B(0.12, 0.12, 1.6), MAT.paintGrey, 0, 8.9, 0.75); k.part(B(0.35, 0.18, 0.6), MAT.paintGrey, 0, 8.8, 1.5);
  k.col(0, 4.5, 0, 0.14, 4.5, 0.14);
}
export function fencePanel(k, len = 6, h = 2.6) { k.part(B(len, h, 0.16, 2), MAT.dconc, 0, h / 2, 0); k.col(0, h / 2, 0, len / 2, h / 2, 0.1); }
export function bench(k) { k.part(B(1.8, 0.06, 0.45), MAT.woodDark, 0, 0.45, 0); k.part(B(1.8, 0.4, 0.05), MAT.woodDark, 0, 0.75, -0.22, -0.15, 0, 0); for (const x of [-0.8, 0.8]) k.part(B(0.06, 0.45, 0.45), MAT.rustDark, x, 0.22, 0); k.col(0, 0.4, 0, 0.9, 0.4, 0.25); }
export function radSign(k) { k.part(cyl(0.04, 0.04, 1.6, 6), MAT.rustDark, 0, 0.8, 0); k.part(B(0.6, 0.6, 0.03), MAT.sign, 0, 1.6, 0.03); }
// steel lattice pylon (ref: power lines)
export function pylon(k, h = 26) {
  const m = MAT.rustDark; const lw = 0.12;
  const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sz] of legs) { const b0 = 2.8, t0 = 0.7; const dx = (t0 - b0) * sx, dz = (t0 - b0) * sz; const len = Math.hypot(h, dx, dz); k.part(B(lw, len, lw), m, sx * (b0 + t0) / 2, h / 2, sz * (b0 + t0) / 2, Math.atan2(dz, h) * -1, 0, Math.atan2(dx, h)); }
  for (let y = 3; y < h; y += 3.5) { const w = 2.8 - (2.1 * y / h); k.part(B(w * 2, lw, lw), m, 0, y, w); k.part(B(w * 2, lw, lw), m, 0, y, -w); k.part(B(lw, lw, w * 2), m, w, y, 0); k.part(B(lw, lw, w * 2), m, -w, y, 0); k.part(B(w * 2.8, lw * 0.7, lw * 0.7), m, 0, y + 1.7, w, 0, 0, 0.9); }
  for (const y of [h - 4, h - 0.5]) { k.part(B(12, 0.25, 0.25), m, 0, y, 0); for (const x of [-5.5, 0, 5.5]) k.part(cyl(0.12, 0.12, 1.1, 6), MAT.glass, x, y - 0.6, 0); }
  k.col(0, h / 2, 0, 2.6, h / 2, 2.6);
}
// ---------------- interior furniture ----------------
export function bed(k, messy = true) {
  if (k.model('old_bed_frame', 0, 0, 0, 0, 1)) { k.part(B(0.82, 0.13, 1.82), MAT.mattress, 0, 0.5, 0.05, messy ? 0.03 : 0, 0, messy ? -0.05 : 0); if (messy) k.part(B(0.8, 0.05, 0.85), MAT.clothWhite, 0.05, 0.6, 0.4, 0.05, 0.2, 0.04); k.col(0, 0.4, 0, 0.46, 0.4, 1.0); return; }
  const m = MAT.paintGrey;
  k.part(B(0.95, 0.05, 2.0), m, 0, 0.5, 0); k.part(B(0.9, 0.16, 1.9), MAT.mattress, 0, 0.6, 0, messy ? 0.03 : 0, 0, messy ? -0.04 : 0);
  for (const [x, z] of [[-0.44, -0.96], [0.44, -0.96], [-0.44, 0.96], [0.44, 0.96]]) k.part(cyl(0.025, 0.025, 0.5, 6), m, x, 0.25, z);
  k.part(B(0.95, 0.6, 0.04), m, 0, 0.8, -0.98); if (messy) k.part(B(0.85, 0.06, 0.9), MAT.clothWhite, 0.05, 0.71, 0.4, 0.05, 0.2, 0.04);
  k.col(0, 0.4, 0, 0.48, 0.4, 1.0);
}
export function locker(k, open = false) {
  k.part(B(0.6, 1.9, 0.5), MAT.paintGreen, 0, 0.95, 0);
  if (open) k.part(B(0.6, 1.8, 0.03), MAT.paintGreen, 0.55, 0.95, 0.5, 0, -1.2, 0); else k.part(B(0.04, 0.3, 0.04), MAT.rustDark, 0.2, 1.0, 0.26);
  k.col(0, 0.95, 0, 0.3, 0.95, 0.25);
}
export function cabinet(k) { if (k.model('drawer_cabinet', 0, 0, 0, 0, 0.92)) { k.col(0, 0.85, 0, 0.53, 0.85, 0.23); return; } k.part(B(1.0, 1.7, 0.45), MAT.paintGrey, 0, 0.85, 0); k.part(B(0.9, 0.7, 0.03), MAT.glass, 0, 1.3, 0.23); k.part(B(0.9, 0.04, 0.4), MAT.paintGrey, 0, 1.1, 0); k.col(0, 0.85, 0, 0.5, 0.85, 0.23); }
export function desk(k, school = false) {
  if (school && k.model('SchoolDesk_01', 0, 0, 0, Math.PI, 1)) { if (k.r() < 0.7) k.model('SchoolChair_01', (k.r() - 0.5) * 0.2, 0, 0.5, (k.r() - 0.5) * 0.5, 1); else k.model('SchoolChair_01', 0.3, 0.25, 0.7, 0.4, 1, 0, Math.PI / 2); k.col(0, 0.4, 0.15, 0.38, 0.4, 0.5); return; }
  if (!school && k.model('metal_office_desk', 0, 0, 0, Math.PI, 0.75)) { if (k.r() < 0.4) k.model('Television_01', (k.r() - 0.5) * 0.6, 0.59, 0, Math.PI + (k.r() - 0.5) * 0.6, 0.8); k.col(0, 0.3, 0, 0.75, 0.3, 0.36); return; }
  k.part(B(1.2, 0.04, 0.55), MAT.woodDark, 0, 0.74, 0); k.part(B(1.1, 0.5, 0.03), MAT.paintGreen, 0, 0.47, -0.25);
  for (const x of [-0.56, 0.56]) k.part(B(0.04, 0.74, 0.5), MAT.paintGreen, x, 0.37, 0);
  // chair
  k.part(B(0.4, 0.04, 0.4), MAT.woodDark, 0, 0.44, 0.55); k.part(B(0.4, 0.35, 0.03), MAT.woodDark, 0, 0.66, 0.76);
  for (const [x, z] of [[-0.18, 0.37], [0.18, 0.37], [-0.18, 0.73], [0.18, 0.73]]) k.part(B(0.03, 0.44, 0.03), MAT.rustDark, x, 0.22, z);
  k.col(0, 0.4, 0.15, 0.6, 0.4, 0.5);
}
export function table(k, w = 1.6, d = 0.8) { k.part(B(w, 0.05, d), MAT.woodDark, 0, 0.76, 0); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.part(B(0.05, 0.76, 0.05), MAT.rustDark, x * (w / 2 - 0.06), 0.38, z * (d / 2 - 0.06)); k.col(0, 0.4, 0, w / 2, 0.4, d / 2); }
export function chairFallen(k) { k.part(B(0.4, 0.04, 0.4), MAT.woodDark, 0, 0.2, 0, 1.3, 0.4, 0); k.part(B(0.4, 0.35, 0.03), MAT.woodDark, 0, 0.08, 0.3, 0.2, 0.4, 0); }
export function gurney(k) { k.part(B(0.7, 0.06, 1.9), MAT.paintGrey, 0, 0.8, 0); k.part(B(0.65, 0.08, 1.8), MAT.clothWhite, 0, 0.86, 0); for (const z of [-0.85, 0.85]) for (const x of [-0.3, 0.3]) { k.part(cyl(0.02, 0.02, 0.75, 5), MAT.rustDark, x, 0.4, z); k.part(cyl(0.06, 0.06, 0.04, 8), MAT.black, x, 0.06, z, Math.PI / 2, 0, 0); } k.col(0, 0.45, 0, 0.36, 0.45, 0.95); }
export function wheelchair(k) {
  if (k.model('wheelchair_01', 0, 0, 0, 0, 1)) { k.col(0, 0.45, 0, 0.35, 0.45, 0.4); return; }
  for (const x of [-0.32, 0.32]) { k.part(torus(0.3, 0.025, 4, 16), MAT.rustDark, x, 0.32, 0, 0, Math.PI / 2, 0); }
  k.part(B(0.55, 0.05, 0.45), MAT.black, 0, 0.5, 0); k.part(B(0.55, 0.5, 0.04), MAT.black, 0, 0.78, -0.22); k.part(B(0.6, 0.03, 0.03), MAT.rustDark, 0, 1.0, -0.28);
  k.col(0, 0.45, 0, 0.35, 0.45, 0.32);
}
export function ivStand(k) { k.part(cyl(0.015, 0.015, 1.8, 5), MAT.paintGrey, 0, 0.9, 0); k.part(B(0.4, 0.02, 0.02), MAT.paintGrey, 0, 1.8, 0); k.part(B(0.12, 0.2, 0.05), MAT.clothWhite, 0.15, 1.65, 0); for (let i = 0; i < 4; i++) k.part(B(0.3, 0.02, 0.02), MAT.paintGrey, 0, 0.03, 0, 0, i * Math.PI / 4, 0); }
export function shelf(k, w = 2) { k.part(B(w, 2.0, 0.35), MAT.woodDark, 0, 1.0, 0); for (let i = 0; i < 4; i++) k.part(B(w - 0.1, 0.3, 0.3), MAT.books, 0, 0.35 + i * 0.48, 0.03); k.col(0, 1.0, 0, w / 2, 1.0, 0.2); }
export function chalkboard(k, w = 3.5) { k.part(B(w, 1.3, 0.04), MAT.chalk, 0, 1.6, 0); k.part(B(w + 0.1, 0.08, 0.12), MAT.woodDark, 0, 0.92, 0.04); }
export function poster(k, mat = MAT.poster) { k.part(B(0.6, 0.9, 0.01), mat, 0, 1.6, 0); }
export function radiator(k) { for (let i = 0; i < 8; i++) k.part(B(0.06, 0.6, 0.12), MAT.paintGrey, -0.3 + i * 0.085, 0.5, 0); }
export function console_(k, w = 2.4) {
  k.part(B(w, 0.85, 0.9), MAT.paintGrey, 0, 0.42, 0);
  k.part(B(w, 0.05, 0.75, 1), MAT.panel, 0, 0.88, 0.05, -0.35, 0, 0);
  k.part(B(w, 1.0, 0.3), MAT.paintGrey, 0, 1.35, -0.38); k.part(B(w * 0.42, 0.6, 0.02), MAT.screen, -w * 0.25, 1.4, -0.22); k.part(B(w * 0.42, 0.6, 0.02), MAT.screen, w * 0.25, 1.4, -0.22);
  k.col(0, 0.9, -0.1, w / 2, 0.9, 0.5);
}
export function panelWall(k, w = 6, h = 3.2, lit = true) { k.part(B(w, h, 0.25, 1), lit ? MAT.panel : MAT.panelOld, 0, h / 2, 0); k.col(0, h / 2, 0, w / 2, h / 2, 0.15); }
export function serverRack(k) { k.part(B(0.8, 2.1, 0.9), MAT.paintGrey, 0, 1.05, 0); k.part(B(0.7, 1.7, 0.02), MAT.panel, 0, 1.1, 0.46); k.col(0, 1.05, 0, 0.4, 1.05, 0.45); }
export function turbine(k, len = 14) {
  k.part(cyl(2.4, 2.4, len, 20, 3), MAT.paintGreen, 0, 2.6, 0, Math.PI / 2, 0, 0); k.part(B(5.4, 1.2, len + 1), MAT.dconcDark, 0, 0.6, 0);
  for (let i = -2; i <= 2; i++) k.part(torus(2.45, 0.12, 6, 20), MAT.rustDark, 0, 2.6, i * len / 5, 0, 0, 0);
  k.part(cyl(0.6, 0.6, 3, 10), MAT.rust, 2.6, 4.2, len / 2 - 1.5, 0, 0, 0.6);
  k.col(0, 2.6, 0, 2.6, 2.6, len / 2);
}
export function transformer(k) {
  k.part(B(3.2, 3.6, 2.4), MAT.paintGrey, 0, 1.8, 0);
  for (let i = 0; i < 6; i++) k.part(B(0.06, 2.6, 2.0), MAT.rustDark, -1.68 - i * 0.09, 1.7, 0);
  for (const x of [-0.9, 0, 0.9]) { k.part(cyl(0.12, 0.2, 1.6, 8), MAT.paintOrange, x, 4.3, 0); for (let r = 0; r < 5; r++) k.part(cyl(0.26, 0.26, 0.05, 10), MAT.paintOrange, x, 3.7 + r * 0.3, 0); }
  k.part(cyl(0.7, 0.7, 2.6, 12), MAT.paintGrey, 0, 4.2, -0.6, 0, 0, Math.PI / 2);
  k.col(0, 1.8, 0, 1.9, 1.8, 1.3);
}
export function pipeRun(k, len, r = 0.25, mat = MAT.rust) { k.part(cyl(r, r, len, 10, 2), mat, 0, 0, 0, 0, 0, Math.PI / 2); }
export function rubble(k, s = 1) {
  for (let i = 0; i < 6; i++) { const w = (0.4 + k.r() * 0.9) * s; k.part(B(w, w * 0.5, w * 0.8), k.r() < 0.5 ? MAT.dconc : MAT.rebar, (k.r() - 0.5) * 1.4 * s, w * 0.2, (k.r() - 0.5) * 1.4 * s, k.r(), k.r() * 3, k.r()); }
  k.col(0, 0.25 * s, 0, 0.8 * s, 0.3 * s, 0.8 * s);
}
export function doll(k) { k.part(sphere(0.07, 8, 6), MAT.peelCream, 0, 0.3, 0); k.part(capsule(0.06, 0.12, 2, 6), MAT.clothWhite, 0, 0.16, 0, 0.3, 0, 0); }
export function stairsUp(k, w, n, rise = 0.2, run = 0.3, mat = MAT.dconc) {
  for (let i = 0; i < n; i++) { k.part(B(w, rise, run), mat, 0, rise * (i + 0.5), -run * (i + 0.5)); k.col(0, rise * (i + 0.5), -run * (i + 0.5), w / 2, rise / 2, run / 2); }
}

// ---------------- gas masks (instanced, hundreds) ----------------
let maskGeo = null;
function buildMaskGeos() {
  const rub = [], gl = [], met = [];
  rub.push(xf(sphere(0.11, 10, 8), 0, 0.06, 0, 0, 0, 0, 1, 0.55, 1.25));
  rub.push(xf(cyl(0.045, 0.06, 0.08, 8), 0, 0.05, 0.13, Math.PI / 2, 0, 0));
  for (const x of [-0.05, 0.05]) { rub.push(xf(torus(0.032, 0.009, 4, 12), x, 0.1, 0.07, -1.1, 0, 0)); gl.push(xf(cyl(0.032, 0.032, 0.004, 12), x, 0.1, 0.07, 0.47, 0, 0)); }
  met.push(xf(cyl(0.045, 0.045, 0.1, 10), 0, 0.045, 0.2, Math.PI / 2, 0, 0));
  rub.push(xf(cyl(0.012, 0.012, 0.25, 5), 0.08, 0.015, 0.25, 1.4, 0.6, 0));
  maskGeo = { rub: merge(rub), gl: merge(gl), met: merge(met) };
}
const scanMasks = {};
export function scanMaskParts(name = 'old_gas_mask_lod', lift = 0.09) {
  const key = name + lift; if (scanMasks[key] !== undefined) return scanMasks[key]; const M = MODELS[name]; if (!M) return (scanMasks[key] = false);
  // cut away the hose & canister (everything well below the facepiece) and lift so it rests on the floor when laid face-up
  return (scanMasks[key] = M.parts.map((p) => {
    const pos = p.geo.attributes.position, idx = p.geo.index; const keep = [];
    for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2); if (pos.getY(a) > -0.17 && pos.getY(b) > -0.17 && pos.getY(c) > -0.17) keep.push(a, b, c); }
    const g = p.geo.clone(); g.setIndex(keep); g.translate(0, 0, lift); return [g, p.mat];
  }));
}
export function gasMaskField(parent, list) { // list of [x,y,z,ry,rx]
  if (!maskGeo) buildMaskGeos();
  const out = []; const sm = scanMaskParts();
  for (const [geo, mat] of sm || [[maskGeo.rub, MAT.rubber], [maskGeo.gl, MAT.glass], [maskGeo.met, MAT.olive]]) {
    const im = new THREE.InstancedMesh(geo, mat, list.length); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    list.forEach((t, i) => { e.set(t[4] || 0, t[3], t[5] || 0); q.setFromEuler(e); m4.compose(new THREE.Vector3(t[0], t[1], t[2]), q, new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, m4); });
    im.castShadow = false; im.receiveShadow = true; im.computeBoundingSphere(); parent.add(im); out.push(im);
  }
  return out;
}
export function maskGeometry() { if (!maskGeo) buildMaskGeos(); return maskGeo; }
