import * as THREE from 'three';
import { MAT } from '../gfx/materials.js';
import { box, cyl, sphere, capsule, lathe, torus, xf, merge } from '../gfx/geo.js';

// Generic Soviet-era twin-turbine transport helicopter (procedural, original design).
// Fuselage is lathe-turned for a smooth silhouette; details are merged per material (6 draw calls).
export function buildHeli() {
  const g = new THREE.Group(); g.name = 'heli';
  const body = new THREE.MeshStandardMaterial({ color: 0x6f7c55, roughness: 0.68, metalness: 0.12, map: MAT.paintGreen.map, normalMap: MAT.paintGreen.normalMap, envMapIntensity: 0.9 });
  const belly = new THREE.MeshStandardMaterial({ color: 0x8f9a86, roughness: 0.7, metalness: 0.1, map: MAT.paintGreen.map });
  const dark = new THREE.MeshStandardMaterial({ color: 0x24261f, roughness: 0.55, metalness: 0.55 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1b2a30, roughness: 0.05, metalness: 0.2, envMapIntensity: 2.2, transparent: true, opacity: 0.82 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 0.8, metalness: 0.4, map: MAT.rustDark.map });
  const L = { body: [], belly: [], dark: [], glass: [], rust: [] };
  const P = (k, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => L[k].push(xf(geo, x, y, z, rx, ry, rz, sx, sy, sz));
  // fuselage: lathe profile along +z (nose) .. -z (boom root)
  const prof = [[0.001, -4.3], [0.62, -4.15], [1.02, -3.7], [1.22, -2.9], [1.28, -1.6], [1.28, 1.4], [1.2, 2.5], [1.02, 3.2], [0.8, 3.75], [0.5, 4.15], [0.001, 4.35]];
  P('body', lathe(prof, 28, 3), 0, 1.95, -0.2, Math.PI / 2, 0, 0, 1.0, 1.0, 0.93);
  P('belly', box(2.05, 0.35, 6.8, 3), 0, 0.95, -0.4);
  // cockpit glazing (front dome) + frames
  P('glass', sphere(1.05, 22, 14), 0, 2.1, 3.55, 0, 0, 0, 0.96, 0.86, 0.95);
  for (const a of [-0.5, 0, 0.5]) P('dark', box(0.05, 0.06, 1.6, 1), Math.sin(a) * 0.95, 2.6, 3.75, -0.5, a, 0);
  P('dark', torus(0.98, 0.035, 6, 24, Math.PI), 0, 2.15, 3.15, 0, 0, Math.PI / 2, 1, 0.9, 1);
  // engine deck, intakes, exhausts
  P('body', capsule(0.62, 3.6, 6, 18), 0, 3.15, 0.35, Math.PI / 2, 0, 0, 1.35, 1, 0.75);
  for (const sx of [-1, 1]) {
    P('dark', cyl(0.36, 0.36, 0.25, 16), sx * 0.5, 3.15, 2.35, Math.PI / 2, 0, 0);
    P('rust', cyl(0.3, 0.38, 0.9, 14), sx * 0.85, 3.05, -1.55, Math.PI / 2 - 0.25, sx * 0.35, 0);
    P('dark', cyl(0.24, 0.24, 0.05, 14), sx * 0.98, 2.98, -2.0, Math.PI / 2 - 0.25, sx * 0.35, 0);
    // external fuel tanks
    P('body', capsule(0.42, 2.0, 6, 16), sx * 1.48, 1.15, 0.6, Math.PI / 2, 0, 0, 1, 1, 0.9);
    P('dark', box(0.3, 0.1, 0.12, 1), sx * 1.32, 1.4, 1.3); P('dark', box(0.3, 0.1, 0.12, 1), sx * 1.32, 1.4, -0.1);
    // round cabin windows
    for (let i = 0; i < 5; i++) P('glass', cyl(0.19, 0.19, 0.06, 16), sx * 1.24, 2.15, 1.7 - i * 1.0, 0, 0, Math.PI / 2);
    // landing gear
    P('dark', cyl(0.06, 0.06, 1.3, 8), sx * 0.95, 0.55, 2.55, 0, 0, sx * 0.25); P('dark', cyl(0.27, 0.27, 0.22, 14), sx * 1.05, 0.27, 2.55, 0, 0, Math.PI / 2);
    P('dark', cyl(0.07, 0.07, 1.5, 8), sx * 1.55, 0.6, -1.1, 0, 0, sx * 0.55); P('dark', cyl(0.33, 0.33, 0.26, 14), sx * 1.85, 0.33, -1.1, 0, 0, Math.PI / 2);
    P('dark', cyl(0.05, 0.05, 1.6, 6), sx * 1.2, 0.75, -1.1, 0, 0, Math.PI / 2);
  }
  // sliding door (open, starboard) — dark cabin interior visible
  P('dark', box(0.06, 1.55, 1.25, 1), 1.27, 1.8, 2.2); P('body', box(0.05, 1.5, 1.2, 1), 1.34, 1.85, 1.0);
  // tail boom (tapered) + fin + stabiliser
  P('body', cyl(0.28, 0.62, 7.6, 18), 0, 2.55, -7.75, -Math.PI / 2 + 0.035, 0, 0);
  P('body', box(0.14, 2.4, 1.3, 2), 0, 3.55, -11.55, -0.35, 0, 0); P('body', box(2.7, 0.08, 0.75, 2), 0, 2.55, -10.3);
  P('dark', cyl(0.035, 0.035, 0.9, 6), 0, 1.75, -11.1, 0.4, 0, 0);
  // rotor hub + mast
  P('dark', cyl(0.14, 0.18, 0.75, 12), 0, 4.05, 0.2); P('dark', cyl(0.42, 0.32, 0.28, 14), 0, 4.48, 0.2);
  // assemble (one mesh per material)
  const mats = { body, belly, dark, glass, rust };
  for (const k in L) { const m = new THREE.Mesh(merge(L[k]), mats[k]); m.castShadow = k !== 'glass'; m.receiveShadow = true; g.add(m); }
  // main rotor: 5 tapered blades + faint motion disc
  const disc = new THREE.Mesh(new THREE.CircleGeometry(10.5, 48), new THREE.MeshBasicMaterial({ color: 0x0a0a0a, transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  disc.rotation.x = -Math.PI / 2; disc.position.set(0, 4.6, 0.2); g.add(disc);
  const rotor = new THREE.Group(); rotor.position.set(0, 4.6, 0.2); g.add(rotor);
  const bladeGeo = merge([xf(box(10.2, 0.07, 0.52, 2), 5.3, 0, 0), xf(box(0.9, 0.12, 0.3, 1), 0.5, 0, 0)]);
  for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(bladeGeo, dark); const p = new THREE.Group(); p.rotation.set(0, i * Math.PI * 2 / 5, 0.03); p.add(b); b.castShadow = true; rotor.add(p); }
  const tail = new THREE.Group(); tail.position.set(0.25, 3.85, -11.6); g.add(tail);
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(box(0.05, 2.6, 0.22), dark); b.rotation.x = i * Math.PI / 3; tail.add(b); }
  g.userData.rotor = rotor; g.userData.tail = tail; g.userData.disc = disc;
  return g;
}
