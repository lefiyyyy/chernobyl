import * as THREE from 'three';
import { MAT } from '../gfx/materials.js';
import { box, cyl, sphere, capsule, xf, merge } from '../gfx/geo.js';

// Generic Soviet-style transport helicopter (procedural, original design)
export function buildHeli() {
  const g = new THREE.Group(); g.name = 'heli';
  const body = new THREE.MeshStandardMaterial({ color: 0x4a5a3a, roughness: 0.62, metalness: 0.3, map: MAT.paintGreen.map, normalMap: MAT.paintGreen.normalMap });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c1f1a, roughness: 0.5, metalness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0c1418, roughness: 0.08, metalness: 0.9, envMapIntensity: 1.5 });
  const parts = [];
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  add(xf(capsule(1.15, 6.5, 6, 14), 0, 0, 0, Math.PI / 2, 0, 0, 1, 1, 1.0), body, 0, 1.9, 0).scale.set(1, 0.95, 1);
  add(sphere(1.2, 14, 10), glass, 0, 2.05, 3.7).scale.set(0.95, 0.85, 0.9);
  add(xf(cyl(0.35, 0.75, 7.5, 10), 0, 0, 0, Math.PI / 2, 0, 0), body, 0, 2.5, -7.2);
  add(box(0.15, 2.2, 1.4), body, 0, 3.4, -10.8, 0.3, 0, 0);
  add(box(2.6, 0.12, 0.7), body, 0, 2.6, -9.8);
  add(box(1.6, 0.9, 3.4), body, 0, 3.4, 0.4);
  add(box(2.9, 0.4, 0.5), body, 0, 3.5, -1.0); // engine intakes
  for (const sx of [-1, 1]) { add(box(0.12, 0.9, 2.0), dark, sx * 1.16, 2.0, 0.8); add(cyl(0.08, 0.08, 1.1, 6), dark, sx * 1.0, 0.55, 2.4); add(cyl(0.25, 0.25, 0.2, 10), dark, sx * 1.0, 0.25, 2.4, 0, 0, Math.PI / 2); add(cyl(0.08, 0.08, 1.2, 6), dark, sx * 1.4, 0.65, -1.2, 0, 0, sx * 0.5); add(cyl(0.3, 0.3, 0.25, 10), dark, sx * 1.75, 0.3, -1.2, 0, 0, Math.PI / 2); }
  for (let i = 0; i < 5; i++) for (const sx of [-1, 1]) add(cyl(0.18, 0.18, 0.05, 10), glass, sx * 1.12, 2.3, 1.8 - i * 1.1, 0, 0, Math.PI / 2);
  add(box(0.06, 1.6, 1.4), dark, 1.16, 1.75, -0.3); // open door frame
  add(cyl(0.12, 0.12, 0.8, 8), dark, 0, 4.1, 0.2);
  // main rotor: blurred disc + blades
  const disc = new THREE.Mesh(new THREE.CircleGeometry(10.5, 40), new THREE.MeshBasicMaterial({ color: 0x0a0a0a, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = 4.5; g.add(disc);
  const rotor = new THREE.Group(); rotor.position.y = 4.5; g.add(rotor);
  for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(box(10.4, 0.06, 0.5), dark); b.position.x = 5.2; const p = new THREE.Group(); p.rotation.y = i * Math.PI * 2 / 5; p.add(b); b.castShadow = true; rotor.add(p); }
  const tail = new THREE.Group(); tail.position.set(0.25, 3.7, -10.9); g.add(tail);
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(box(0.05, 2.6, 0.2), dark); b.rotation.x = i * Math.PI / 3; tail.add(b); }
  g.userData.rotor = rotor; g.userData.tail = tail; g.userData.disc = disc;
  return g;
}
