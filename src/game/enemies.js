import * as THREE from 'three';
import { MAT, TEXC } from '../gfx/materials.js';
import { box, cyl, sphere, capsule, lathe, xf, merge, torus } from '../gfx/geo.js';
import { maskGeometry, scanMaskParts } from '../world/props.js';
import { MODELS } from '../gfx/models.js';
import { Audio } from '../core/audio.js';

// ======================= rigid-skinned procedural creatures =======================
// Each creature is ONE SkinnedMesh (few material groups) driven by procedural bone animation.
class Rig {
  constructor() { this.bones = []; this.parts = []; }
  bone(name, parent, x, y, z) { this.bones.push({ name, parent, p: new THREE.Vector3(x, y, z) }); return this.bones.length - 1; }
  part(b, geo, mi, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) { const g = geo.clone(); xf(g, x, y, z, rx, ry, rz, sx, sy, sz); this.parts.push({ b, g, mi }); }
  build(mats) {
    // bind-pose world positions
    const wp = this.bones.map(() => new THREE.Vector3());
    this.bones.forEach((b, i) => { wp[i].copy(b.p); if (b.parent >= 0) wp[i].add(wp[b.parent]); });
    const byMat = mats.map(() => []);
    for (const p of this.parts) {
      const g = p.g; g.translate(wp[p.b].x, wp[p.b].y, wp[p.b].z);
      const n = g.attributes.position.count; const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { si[i * 4] = p.b; sw[i * 4] = 1; }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
      byMat[p.mi].push(g);
    }
    const lists = []; const groups = []; let start = 0;
    byMat.forEach((l, mi) => { if (!l.length) return; const m = merge(l); const c = m.index ? m.index.count : m.attributes.position.count; lists.push(m); groups.push([start, c, mi]); start += c; });
    const geo = merge(lists.map((g) => g.index ? g : g)); geo.clearGroups(); for (const [s, c, mi] of groups) geo.addGroup(s, c, mi);
    geo.computeBoundingSphere(); geo.boundingSphere.radius *= 1.6;
    return { geo, mats, bones: this.bones.map((b) => ({ name: b.name, parent: b.parent, p: b.p.clone() })) };
  }
}
function instantiate(T) {
  const bones = T.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; o.position.copy(b.p); return o; });
  T.bones.forEach((b, i) => { if (b.parent >= 0) bones[b.parent].add(bones[i]); });
  const mesh = new THREE.SkinnedMesh(T.geo, T.mats);
  T.bones.forEach((b, i) => { if (b.parent < 0) mesh.add(bones[i]); });
  mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones));
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = true;
  const B = {}; bones.forEach((b) => { B[b.name] = b; });
  return { mesh, B, bones };
}

let MATS = null;
function mats() {
  if (MATS) return MATS;
  const glow = (c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(4), toneMapped: false, fog: false });
  MATS = {
    flesh: new THREE.MeshStandardMaterial({ map: TEXC.flesh, roughness: 0.62, metalness: 0, color: 0x8a7a70 }),
    pale: new THREE.MeshStandardMaterial({ map: TEXC.flesh, roughness: 0.4, metalness: 0, color: 0xe8e4dc }),
    rags: new THREE.MeshStandardMaterial({ map: MAT.cloth.map, color: 0x5a5448, roughness: 0.95 }),
    camo: new THREE.MeshStandardMaterial({ map: TEXC.camo, roughness: 0.92, color: 0x9a9a8a }),
    camoOld: new THREE.MeshStandardMaterial({ map: TEXC.camo, roughness: 0.95, color: 0x7f8466 }),
    hazmat: new THREE.MeshStandardMaterial({ map: MAT.cloth.map, roughness: 0.82, color: 0xa9ab9a }),
    bloodCloth: new THREE.MeshStandardMaterial({ map: MAT.cloth.map, roughness: 0.55, color: 0x4a1410 }),
    gear: new THREE.MeshStandardMaterial({ color: 0x24261f, roughness: 0.6, metalness: 0.35 }),
    rubber: MAT.rubber, glass: MAT.glass, rust: MAT.rust, corium: MAT.corium,
    eyeY: glow(0xffd080), eyeR: glow(0xff3020), eyeW: glow(0xe0f0ff), eyeG: glow(0x80ff60), coreO: glow(0xff7a20),
  };
  return MATS;
}

// ----- humanoid template -----
// tapered limb profiles [radius, t] from the far joint (t=0) up to the near joint (t=1); y runs from -len to 0
const UARM = [[0.001, 0], [0.04, 0.02], [0.043, 0.14], [0.05, 0.45], [0.058, 0.7], [0.06, 0.86], [0.055, 0.97], [0.001, 1]];
const FARM = [[0.001, 0], [0.029, 0.03], [0.031, 0.15], [0.041, 0.55], [0.047, 0.8], [0.043, 0.95], [0.001, 1]];
const THIGH = [[0.001, 0], [0.058, 0.03], [0.064, 0.15], [0.076, 0.5], [0.086, 0.8], [0.086, 0.95], [0.001, 1]];
const SHIN = [[0.001, 0], [0.037, 0.05], [0.041, 0.2], [0.057, 0.6], [0.056, 0.8], [0.05, 0.95], [0.001, 1]];
const limb = (prof, len, sc) => lathe(prof.map(([r, t]) => [r * sc, -len * (1 - t)]), 14, 0.5);
const TORSO = [[0.001, -0.02], [0.125, 0.0], [0.135, 0.07], [0.128, 0.16], [0.142, 0.24], [0.168, 0.33], [0.18, 0.41], [0.172, 0.48], [0.14, 0.53], [0.08, 0.565], [0.045, 0.575]];
function humanoid(o) {
  const M = mats(); const r = new Rig(); const s = o.s || 1; const L = o.limb || 1;
  const hips = r.bone('hips', -1, 0, 0.95 * s * L, 0), spine = r.bone('spine', hips, 0, 0.18 * s, 0), chest = r.bone('chest', spine, 0, 0.24 * s, 0), neck = r.bone('neck', chest, 0, 0.26 * s, 0), head = r.bone('head', neck, 0, 0.08 * s, 0);
  const uaL = r.bone('uaL', chest, 0.2 * s * (o.wide || 1), 0.2 * s, 0), faL = r.bone('faL', uaL, 0, -0.3 * s * (o.arm || 1), 0), uaR = r.bone('uaR', chest, -0.2 * s * (o.wide || 1), 0.2 * s, 0), faR = r.bone('faR', uaR, 0, -0.3 * s * (o.arm || 1), 0);
  const thL = r.bone('thL', hips, 0.1 * s, -0.04 * s, 0), shL = r.bone('shL', thL, 0, -0.44 * s * L, 0), thR = r.bone('thR', hips, -0.1 * s, -0.04 * s, 0), shR = r.bone('shR', thR, 0, -0.44 * s * L, 0);
  const cl = o.clothMat, sk = o.skinMat; const th = o.thin || 1, bulk = o.bulk || 1;
  // rounded anatomy: scaled capsules/spheres instead of boxes
  r.part(hips, sphere(0.16 * s * bulk, 16, 12), cl, 0, 0.0, 0, 0, 0, 0, 1.18, 0.78, 0.82);
  // one continuous anatomical torso (waist -> chest -> shoulders), elliptical cross-section
  r.part(spine, lathe(TORSO, 20, 0.6), o.torsoMat ?? cl, 0, -0.08 * s, 0, 0, 0, 0, 1.16 * s * bulk * th, s, 0.74 * s * bulk);
  r.part(chest, capsule(0.055 * s * bulk, 0.26 * s * bulk * th, 3, 10), o.torsoMat ?? cl, 0, 0.19 * s, -0.01 * s, 0, 0, Math.PI / 2, 1, 1, 0.95); // trapezius / shoulder line
  r.part(neck, cyl(0.048 * s, 0.06 * s, 0.12 * s, 10), sk, 0, 0.0, 0);
  for (const [ua, fa, sx] of [[uaL, faL, 1], [uaR, faR, -1]]) {
    const A = o.arm || 1, AB = o.armBulk || 1;
    r.part(ua, sphere(0.07 * s * th * AB, 10, 8), o.sleeveMat ?? cl, 0, -0.02 * s, 0, 0, 0, 0, 1, 0.9, 1); // deltoid
    r.part(ua, limb(UARM, 0.3 * s * A, s * th * AB), o.sleeveMat ?? cl, 0, 0, 0, 0, 0, 0, 1, 1, 0.92);
    r.part(fa, sphere(0.043 * s * th * AB, 10, 8), o.sleeveMat ?? cl); // elbow
    r.part(fa, limb(FARM, 0.3 * s * A, s * th * AB), o.forearmMat ?? sk, 0, 0, 0, 0, 0, 0, 1, 1, 0.84);
    r.part(fa, capsule(0.032 * s * AB, 0.06 * s * (o.hand || 1), 3, 8), sk, 0, -0.34 * s * A - 0.04 * s * (o.hand || 1), 0.005, 0, 0, 0, 1.2, 1, 0.65);
    r.part(fa, capsule(0.013 * s, 0.04 * s, 2, 6), sk, 0.03 * sx * s, -0.35 * s * A, 0.025 * s, 0.4, 0, sx * 0.5); // thumb
    if (o.claws) for (let k = 0; k < 3; k++) r.part(fa, cyl(0.002 * s, 0.009 * s, 0.16 * s, 5), sk, (k - 1) * 0.025 * s, -0.48 * s * A, 0.02 * s, 0.3, 0, 0);
  }
  if (o.beltMat !== undefined) { r.part(hips, cyl(0.168 * s * bulk, 0.168 * s * bulk, 0.05, 18), o.beltMat, 0, 0.07 * s, 0, 0, 0, 0, 1.12, 1, 0.8); r.part(hips, box(0.06, 0.045, 0.02), o.beltMat, 0, 0.07 * s, 0.135 * s * bulk); }
  for (const [t, sh] of [[thL, shL], [thR, shR]]) {
    r.part(t, limb(THIGH, 0.44 * s * L, s * th * bulk), o.legMat ?? cl, 0, 0, 0, 0, 0, 0, 1, 1, 0.9);
    r.part(t, box(0.035, 0.13, 0.11), o.legMat ?? cl, (t === thL ? 1 : -1) * 0.075 * s * bulk, -0.24 * s * L, 0.005); // cargo pocket
    r.part(sh, sphere(0.058 * s * th * bulk, 10, 8), o.legMat ?? cl, 0, 0, 0.012 * s); // knee
    r.part(sh, limb(SHIN, 0.42 * s * L, s * th * bulk), o.legMat ?? cl, 0, 0, 0, 0, 0, 0, 1, 1, 0.9);
    r.part(sh, capsule(0.055 * s, 0.15 * s, 4, 10), o.bootMat ?? cl, 0, -0.45 * s * L, 0.045 * s, Math.PI / 2, 0, 0, 1.05, 1, 0.72);
    r.part(sh, cyl(0.06 * s, 0.062 * s, 0.14 * s, 10), o.bootMat ?? cl, 0, -0.39 * s * L, 0);
  }
  return { r, B: { hips, spine, chest, neck, head, uaL, faL, uaR, faR, thL, shL, thR, shR } };
}
const TEMPLATES = {};
function template(kind) {
  if (TEMPLATES[kind]) return TEMPLATES[kind];
  const M = mats(); let T;
  if (kind === 'husk') {
    const ml = [M.flesh, M.rags, M.eyeY];
    const { r, B } = humanoid({ s: 1, clothMat: 1, skinMat: 0, torsoMat: 0, sleeveMat: 1, forearmMat: 0, thin: 0.8, arm: 1.18, claws: true, legMat: 1 });
    r.part(B.head, sphere(0.12, 16, 12), 0, 0, 0.1, 0.01, 0, 0, 0, 0.95, 1.15, 1.05);
    const hm = scanMaskParts('old_gas_mask', 0);
    if (hm) for (const [mg, mm] of hm) { ml.push(mm); r.part(B.head, mg, ml.length - 1, 0.0, 0.085, 0.035, 0.18, 0.12, -0.1, 1.08); }
    else r.part(B.head, box(0.1, 0.05, 0.08), 0, 0, 0.02, 0.06, 0.3, 0, 0);
    r.part(B.head, sphere(0.018, 6, 4), 2, 0.04, 0.12, 0.105); r.part(B.head, sphere(0.018, 6, 4), 2, -0.04, 0.12, 0.105);
    r.part(B.spine, lathe(TORSO.slice(1, 6).map(([a, b]) => [a + 0.012, b]), 18, 0.6), 1, 0, -0.08, 0, 0, 0.4, 0, 1.0, 1.0, 0.78); // torn shirt remnants
    for (let k = 0; k < 4; k++) r.part(B.chest, box(0.3, 0.012, 0.02), 0, 0, 0.06 + k * 0.045, 0.125); // ribs
    T = r.build(ml);
  } else if (kind === 'liquidator') {
    // 1986-style protective suit, hood, rubber gloves/boots, gas mask — used for the dead
    const ml = [M.hazmat, M.rubber, M.gear, M.bloodCloth];
    const { r, B } = humanoid({ s: 1, clothMat: 0, skinMat: 1, forearmMat: 0, bootMat: 1, bulk: 1.1, beltMat: 1 });
    r.part(B.head, sphere(0.135, 16, 12), 0, 0, 0.1, -0.012, 0, 0, 0, 1.05, 1.12, 1.1); // hood
    const sm = scanMaskParts('old_gas_mask', 0); if (sm) for (const [mg, mm] of sm) { ml.push(mm); r.part(B.head, mg, ml.length - 1, 0, 0.075, 0.01, 0, 0, 0, 1.12); }
    r.part(B.chest, box(0.07, 0.1, 0.03), 2, 0.07, 0.05, 0.16); // dosimeter
    r.part(B.spine, lathe(TORSO.slice(1, 5).map(([a, b]) => [a + 0.008, b]), 18, 0.6), 3, 0, -0.06, 0, 0, 1.2, 0, 1.17, 1.0, 0.76); // blood-soaked front
    T = r.build(ml);
  } else if (kind === 'raven' || kind === 'ally' || kind === 'soldier') {
    const ml = [kind === 'ally' ? M.rags : kind === 'soldier' ? M.camoOld : M.camo, M.gear, M.rubber, M.glass];
    const { r, B } = humanoid({ s: 1.02, clothMat: 0, skinMat: 1, forearmMat: 0, bulk: 1.05, beltMat: 1, bootMat: 2 });
    r.part(B.spine, lathe(TORSO.slice(2, 9).map(([a, b]) => [a + 0.022, b]), 20, 0.6), 1, 0, -0.08, 0, 0, 0, 0, 1.2, 1.0, 0.8); // plate carrier
    for (let k = 0; k < 3; k++) r.part(B.spine, capsule(0.035, 0.07, 3, 8), 1, -0.1 + k * 0.1, 0.05, 0.14, 0, 0, 0, 1.1, 1, 0.7); // mag pouches
    r.part(B.chest, capsule(0.13, 0.18, 4, 12), 1, 0, 0.06, -0.19, 0, 0, 0, 1.05, 1, 0.55); // backpack
    for (const sx of [-1, 1]) r.part(B.shL === undefined ? B.thL : (sx > 0 ? B.shL : B.shR), sphere(0.06, 10, 8), 1, 0, 0.0, 0.05, 0, 0, 0, 1, 1, 0.7); // knee pads
    r.part(B.head, sphere(0.128, 18, 12, 0.5), 1, 0, 0.14, -0.015, 0, 0, 0, 1.06, 0.74, 1.12); // helmet
    r.part(B.head, cyl(0.135, 0.14, 0.02, 18), 1, 0, 0.115, -0.015, 0, 0, 0, 1.06, 1, 1.12); // helmet rim
    const sm = scanMaskParts('old_gas_mask', 0);
    if (sm) { for (const [mg, mm] of sm) { ml.push(mm); r.part(B.head, mg, ml.length - 1, 0, 0.075, 0.0, 0, 0, 0, 1.13); } }
    else {
      r.part(B.head, sphere(0.105, 10, 8), 2, 0, 0.07, 0.03, 0, 0, 0, 0.95, 1.05, 1.05);
      r.part(B.head, cyl(0.03, 0.03, 0.01, 10), 3, 0.045, 0.1, 0.12, Math.PI / 2 - 0.3, 0, 0); r.part(B.head, cyl(0.03, 0.03, 0.01, 10), 3, -0.045, 0.1, 0.12, Math.PI / 2 - 0.3, 0, 0);
      r.part(B.head, cyl(0.04, 0.045, 0.09, 8), 1, 0, 0.01, 0.15, Math.PI / 2 + 0.4, 0, 0);
    }
    r.part(B.hips, capsule(0.07, 0.1, 3, 10), 1, 0.17, -0.02, 0.05, 0, 0, 0, 1, 1, 0.8); // mask canister bag
    // rifle in right hand (points forward +Z) — photoscanned bolt-action if available
    const RF = kind === 'soldier' ? null : MODELS.bolt_action_rifle_7_62;
    if (kind === 'soldier') { /* the dead carry nothing — their rifles lie beside them */ }
    else if (RF) { for (const p of RF.parts) { ml.push(p.mat); r.part(B.faR, p.geo, ml.length - 1, 0, -0.39, 0.2, 0, -Math.PI / 2, 0, 0.95); } }
    else { r.part(B.faR, box(0.05, 0.08, 0.7), 1, 0, -0.36, 0.22); r.part(B.faR, box(0.03, 0.15, 0.05), 1, 0, -0.44, 0.15, -0.3, 0, 0); r.part(B.faR, cyl(0.012, 0.012, 0.3, 6), 1, 0, -0.34, 0.68, Math.PI / 2, 0, 0); }
    T = r.build(ml);
  } else if (kind === 'wraith') {
    const ml = [M.pale, M.rags, M.eyeW];
    const { r, B } = humanoid({ s: 1.18, clothMat: 1, skinMat: 0, torsoMat: 0, sleeveMat: 0, forearmMat: 0, legMat: 0, thin: 0.55, arm: 1.5, limb: 1.15, claws: true, hand: 1.6 });
    r.part(B.head, sphere(0.1, 10, 8), 0, 0, 0.14, 0.03, 0, 0, 0, 0.8, 1.6, 1.0);
    r.part(B.head, box(0.09, 0.012, 0.02), 2, 0, 0.17, 0.1);
    r.part(B.hips, box(0.3, 0.5, 0.2), 1, 0, -0.18, 0); // shroud rag
    T = r.build(ml);
  } else if (kind === 'brute') {
    const ml = [M.flesh, M.rust, M.rubber, M.coreO];
    const { r, B } = humanoid({ s: 1.7, clothMat: 1, skinMat: 0, torsoMat: 0, sleeveMat: 0, forearmMat: 0, legMat: 0, bulk: 1.35, armBulk: 1.9, arm: 1.15, wide: 1.25, hand: 1.6 });
    r.part(B.chest, box(0.6, 0.3, 0.12), 1, 0, 0.2, 0.22); r.part(B.chest, box(0.25, 0.2, 0.3), 1, 0.32, 0.4, 0, 0, 0, 0.3); r.part(B.chest, box(0.25, 0.2, 0.3), 1, -0.32, 0.4, 0, 0, 0, -0.3);
    r.part(B.chest, sphere(0.09, 8, 6), 3, 0.1, 0.05, 0.2);
    r.part(B.head, sphere(0.13, 10, 8), 2, 0, 0.1, 0.03); r.part(B.head, cyl(0.05, 0.06, 0.12, 8), 1, 0, 0.03, 0.17, Math.PI / 2 + 0.4, 0, 0);
    T = r.build(ml);
  } else if (kind === 'hound') {
    const ml = [M.flesh, M.eyeR, M.rags];
    const r = new Rig();
    const body = r.bone('body', -1, 0, 0.62, -0.25), chest = r.bone('chest', body, 0, 0.05, 0.5), neck = r.bone('neck', chest, 0, 0.08, 0.2), head = r.bone('head', neck, 0, 0.04, 0.16), jaw = r.bone('jaw', head, 0, -0.05, 0.05);
    const legs = []; for (const [p, x, z] of [[chest, 0.13, 0.05], [chest, -0.13, 0.05], [body, 0.13, -0.05], [body, -0.13, -0.05]]) { const u = r.bone('u' + legs.length, p, x, -0.05, z); const l = r.bone('l' + legs.length, u, 0, -0.3, 0); legs.push([u, l]); }
    const tail = r.bone('tail', body, 0, 0.05, -0.2);
    r.part(body, capsule(0.15, 0.35, 3, 8), 0, 0, 0, 0.0, Math.PI / 2, 0, 0); r.part(chest, capsule(0.19, 0.25, 3, 8), 0, 0, 0, 0, Math.PI / 2, 0, 0);
    for (let k = 0; k < 5; k++) r.part(chest, torus(0.19, 0.012, 4, 10, Math.PI), 0, 0, -0.02, -0.12 + k * 0.06, 0, 0, Math.PI);
    r.part(neck, capsule(0.08, 0.15, 2, 6), 0, 0, 0.04, 0.06, 1.2, 0, 0);
    r.part(head, box(0.16, 0.12, 0.3), 0, 0, 0, 0.1); r.part(head, sphere(0.025, 6, 4), 1, 0.06, 0.04, 0.18); r.part(head, sphere(0.025, 6, 4), 1, -0.06, 0.04, 0.18);
    r.part(jaw, box(0.13, 0.04, 0.26), 0, 0, -0.02, 0.1);
    for (let k = 0; k < 6; k++) r.part(head, box(0.012, 0.05, 0.012), 1, (k % 2 ? 1 : -1) * 0.06, -0.06, 0.12 + Math.floor(k / 2) * 0.05);
    for (const [u, l] of legs) { r.part(u, capsule(0.05, 0.2, 2, 6), 0, 0, -0.15, 0); r.part(l, capsule(0.035, 0.24, 2, 6), 0, 0, -0.16, 0); r.part(l, box(0.07, 0.04, 0.1), 0, 0, -0.32, 0.03); }
    r.part(tail, capsule(0.03, 0.3, 2, 5), 0, 0, 0, -0.18, Math.PI / 2 + 0.4, 0, 0);
    T = r.build(ml); T.legs = legs;
  } else if (kind === 'maskborn') {
    const ml = [M.flesh, M.rubber, M.glass, M.eyeG]; const r = new Rig(); const mg = maskGeometry(); const N = 14;
    for (let i = 0; i < N; i++) {
      const b = r.bone('s' + i, -1, 0, 0.5, -i * 0.55); const sc = i === 0 ? 1.5 : 1.15 - i * 0.04;
      r.part(b, sphere(0.32 * sc, 10, 8), 0, 0, 0, 0, 0, 0, 0, 1, 0.8, 1.2);
      for (let k = 0; k < (i === 0 ? 9 : 4); k++) { const a = (k / (i === 0 ? 9 : 4)) * Math.PI * 2 + i; const rr = 0.3 * sc;
        r.part(b, mg.rub, 1, Math.cos(a) * rr, Math.sin(a) * rr * 0.8 + 0.05, (i === 0 ? 0.25 : 0), -Math.sin(a) * 0.8, a * 0.3, Math.cos(a) * 0.8 - Math.PI / 2, 2.4 * sc);
        r.part(b, mg.gl, 2, Math.cos(a) * rr, Math.sin(a) * rr * 0.8 + 0.05, (i === 0 ? 0.25 : 0), -Math.sin(a) * 0.8, a * 0.3, Math.cos(a) * 0.8 - Math.PI / 2, 2.4 * sc); }
      if (i > 0) for (const sx of [-1, 1]) r.part(b, capsule(0.03, 0.5, 2, 5), 0, sx * 0.35 * sc, -0.25, 0, 0, 0, sx * 0.9); // legs
      if (i === 0) { r.part(b, sphere(0.05, 6, 4), 3, 0.12, 0.2, 0.42); r.part(b, sphere(0.05, 6, 4), 3, -0.12, 0.2, 0.42); r.part(b, sphere(0.04, 6, 4), 3, 0.0, 0.3, 0.4); }
    }
    T = r.build(ml); T.N = N;
  } else if (kind === 'shepherd') {
    const ml = [M.corium, M.flesh, M.eyeY, M.rubber]; const r = new Rig();
    const root = r.bone('root', -1, 0, 0, 0), torso = r.bone('torso', root, 0, 2.6, 0), head = r.bone('head', torso, 0, 1.4, 0.2);
    r.part(root, sphere(2.6, 16, 10), 0, 0, 0.6, 0, 0, 0, 0, 1.2, 0.55, 1.1);
    for (let k = 0; k < 7; k++) { const a = k * 0.9; r.part(root, sphere(0.9 + (k % 3) * 0.3, 10, 8), 0, Math.cos(a) * 2.2, 0.9, Math.sin(a) * 2.0); }
    r.part(torso, capsule(0.7, 1.3, 3, 10), 1, 0, 0.4, 0); for (let k = 0; k < 6; k++) r.part(torso, torus(0.72, 0.05, 4, 12, Math.PI * 1.2), 0, 0, -0.1 + k * 0.22, 0.05, 0, 0, Math.PI * 0.4);
    r.part(head, sphere(0.55, 12, 10), 1, 0, 0.1, 0, 0, 0, 0, 1, 1.15, 1);
    for (let k = 0; k < 7; k++) { const a = -0.8 + k * 0.27; r.part(head, sphere(0.07 + (k === 3 ? 0.05 : 0), 8, 6), 2, Math.sin(a) * 0.45, 0.2 + Math.cos(k * 2.1) * 0.15, Math.cos(a) * 0.45); }
    const mg = maskGeometry(); for (let k = 0; k < 14; k++) { const a = k * 0.45; r.part(torso, mg.rub, 3, Math.cos(a) * 0.75, -0.3 + (k % 4) * 0.3, Math.sin(a) * 0.75, 0, -a + Math.PI / 2, 0, 3); }
    const tents = [];
    for (let t = 0; t < 5; t++) {
      const a = t * 1.256 + 0.3; let p = r.bone('t' + t + '_0', torso, Math.cos(a) * 0.6, 0.2, Math.sin(a) * 0.6); const chain = [p];
      for (let k = 1; k < 7; k++) { p = r.bone('t' + t + '_' + k, p, 0, 0.75, 0); chain.push(p); }
      chain.forEach((b, k) => r.part(b, capsule(0.28 - k * 0.035, 0.6, 2, 8), k % 2 ? 1 : 0, 0, 0.37, 0));
      tents.push(chain);
    }
    T = r.build(ml); T.tents = tents;
  } else if (kind.startsWith('civ_')) {
    const who = kind.slice(4); const M2 = mats();
    const cloth = new THREE.MeshStandardMaterial({ map: who === 'yuri' ? TEXC.camo : MAT.cloth.map, color: { petro: 0x4a4038, sych: 0x3c4434, nadia: 0x5a5e66, yuri: 0x9a9a8a, lyosha: 0x6a5a40 }[who] || 0x555555, roughness: 0.95 });
    const skin = new THREE.MeshStandardMaterial({ map: TEXC.flesh, color: who === 'lyosha' ? 0xb8b0a0 : 0xe8c8b0, roughness: 0.6 });
    const hair = new THREE.MeshStandardMaterial({ color: who === 'petro' ? 0xb8b4ac : who === 'nadia' ? 0x3a2418 : 0x2a2420, roughness: 0.9 });
    const ml = [cloth, skin, hair, M2.gear];
    const { r, B } = humanoid({ s: who === 'nadia' ? 0.95 : 1, clothMat: 0, skinMat: 1, forearmMat: 0, bulk: who === 'petro' ? 1.15 : 1 });
    r.part(B.head, sphere(0.11, 12, 10), 1, 0, 0.1, 0.01, 0, 0, 0, 0.9, 1.1, 1.0);
    r.part(B.head, sphere(0.025, 6, 4), 1, 0, 0.09, 0.11); // nose
    r.part(B.head, box(0.07, 0.012, 0.01), 3, 0, 0.12, 0.1); // brow shadow
    if (who === 'petro') { r.part(B.head, box(0.26, 0.12, 0.26), 2, 0, 0.23, 0); r.part(B.head, box(0.3, 0.06, 0.16), 2, 0, 0.17, 0.0, 0, Math.PI / 2, 0); r.part(B.head, sphere(0.09, 8, 6), 2, 0, 0.02, 0.07, 0, 0, 0, 1, 1.1, 0.7); }
    if (who === 'sych') { r.part(B.head, sphere(0.15, 10, 8), 0, 0, 0.12, -0.03, 0, 0, 0, 1, 1.05, 1.1); r.part(B.chest, box(0.44, 0.3, 0.26), 3, 0, 0.12, 0); }
    if (who === 'nadia') { r.part(B.head, sphere(0.12, 10, 8), 2, 0, 0.13, -0.025, 0, 0, 0, 1, 1, 1.05); r.part(B.head, box(0.18, 0.2, 0.08), 2, 0, 0.0, -0.08); r.part(B.head, torus(0.11, 0.015, 4, 12, Math.PI), 3, 0, 0.17, 0, 0, Math.PI / 2, 0); }
    if (who === 'yuri') { r.part(B.head, sphere(0.115, 10, 8), 2, 0, 0.13, -0.01, 0, 0, 0, 1, 0.6, 1.05); r.part(B.chest, box(0.46, 0.34, 0.28), 3, 0, 0.12, 0); r.part(B.spine, box(0.33, 0.1, 0.21), 1, 0, 0.12, 0.01); }
    if (who === 'lyosha') { r.part(B.head, sphere(0.1, 8, 6), 2, 0, 0.14, -0.02, 0, 0, 0, 1, 0.5, 1); }
    T = r.build(ml);
  }
  TEMPLATES[kind] = T; return T;
}

// ======================= enemy definitions =======================
const DEF = {
  husk: { hp: 90, speed: 2.4, run: 5.2, r: 0.38, h: 1.75, dmg: 14, reach: 1.6, sight: 34, kind: 'melee', growl: ['zgrowl1', 'zgrowl2'], die: 'zscream', loot: 'husk', score: 20 },
  raven: { hp: 120, speed: 2.8, run: 4.6, r: 0.38, h: 1.8, dmg: 8, reach: 1.4, sight: 70, kind: 'ranged', growl: ['radio'], die: 'death', loot: 'soldier', score: 40 },
  wraith: { hp: 150, speed: 4.2, run: 7.4, r: 0.4, h: 2.3, dmg: 20, reach: 2.0, sight: 40, kind: 'melee', growl: ['whisper'], die: 'screech', loot: 'husk', score: 50 },
  hound: { hp: 60, speed: 4.5, run: 9.2, r: 0.45, h: 0.9, dmg: 11, reach: 1.5, sight: 45, kind: 'melee', growl: ['dog1', 'dog2'], die: 'dog2', loot: null, score: 15 },
  brute: { hp: 1100, speed: 2.4, run: 8.5, r: 0.8, h: 3.1, dmg: 38, reach: 2.6, sight: 60, kind: 'melee', growl: ['demon', 'croar'], die: 'demon', loot: 'mil', score: 300, boss: true },
  maskborn: { hp: 850, speed: 3.6, run: 6.2, r: 0.7, h: 1.2, dmg: 22, reach: 2.2, sight: 40, kind: 'melee', growl: ['screech', 'croar'], die: 'screech_long', loot: 'mil', score: 300, boss: true },
  shepherd: { hp: 4200, speed: 0, run: 0, r: 3.2, h: 6, dmg: 30, reach: 7.5, sight: 120, kind: 'boss', growl: ['demon', 'screech_long'], die: 'screech_long', loot: null, score: 1000, boss: true },
  npc: { hp: 1e9, speed: 0, run: 0, r: 0.4, h: 1.8, dmg: 0, reach: 0, sight: 0, kind: 'npc', growl: [], die: 'death', loot: null, score: 0 },
  ally: { hp: 1e9, speed: 3, run: 4.5, r: 0.38, h: 1.8, dmg: 30, reach: 0, sight: 60, kind: 'ally', growl: [], die: 'death', loot: null, score: 0 },
};
const HIT = { // bone, offset y, radius, head?, limb?
  humanoid: [['head', 0.1, 0.14, true], ['chest', 0.14, 0.24], ['spine', 0.1, 0.2], ['hips', 0, 0.2], ['thL', -0.22, 0.11, false, true], ['thR', -0.22, 0.11, false, true], ['shL', -0.22, 0.1, false, true], ['shR', -0.22, 0.1, false, true], ['uaL', -0.15, 0.08, false, true], ['uaR', -0.15, 0.08, false, true]],
  hound: [['head', 0, 0.16, true], ['chest', 0, 0.24], ['body', 0, 0.22]],
  maskborn: [['s0', 0, 0.55, true], ['s2', 0, 0.42], ['s4', 0, 0.4], ['s6', 0, 0.38], ['s8', 0, 0.36], ['s10', 0, 0.34], ['s12', 0, 0.32]],
  shepherd: [['head', 0.1, 0.65, true], ['torso', 0.4, 0.95], ['root', 0.8, 2.6]],
};
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

class Enemy {
  constructor(mgr, kind) {
    this.mgr = mgr; this.kind = kind; this.D = DEF[kind.startsWith('civ_') ? 'npc' : kind]; this.npc = kind.startsWith('civ_'); const T = template(kind);
    const inst = instantiate(T); this.mesh = inst.mesh; this.B = inst.B; this.T = T;
    this.hits = (HIT[kind] || HIT.humanoid).map(([b, oy, r, head, limb]) => ({ b: this.B[b], oy: oy * (kind === 'brute' ? 1.7 : kind === 'wraith' ? 1.18 : 1), r: r * (kind === 'brute' ? 1.7 : kind === 'wraith' ? 1.1 : 1), head: !!head, limb: !!limb }));
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.home = new THREE.Vector3(); this.goal = new THREE.Vector3(); this.trail = [];
    this.rest = {}; for (const k in this.B) this.rest[k] = this.B[k].position.clone();
  }
  spawn(x, y, z, o = {}) {
    const D = this.D; this.pos.set(x, y, z); this.home.set(x, y, z); this.vel.set(0, 0, 0); this.yaw = o.yaw ?? Math.random() * 6.28;
    this.hp = (o.hp || D.hp) * ((this.mgr.g.S && this.mgr.g.S.ng) ? 1.35 : 1); this.maxHp = this.hp; this.dead = false; this.deadT = 0; this.state = o.state || 'idle'; this.alertT = 0; this.attackT = 0; this.windup = 0; this.phase = Math.random() * 10;
    this.flinch = 0; this.lastSeen = new THREE.Vector3(); this.seeT = 0; this.growlT = 2 + Math.random() * 6; this.strafe = Math.random() < 0.5 ? 1 : -1; this.burstN = 0; this.fireT = 1 + Math.random(); this.detour = 0; this.detourT = 0;
    this.leap = 0; this.blinkT = 0; this.charge = 0; this.spitT = 6; this.pulseT = 10; this.slam = null; this.summonT = 0; this.stage = 0; this.tag = o.tag || null; this.looted = false; this.wander = o.wander ?? true; this.dmgMul = o.dmgMul || 1;
    this.mesh.visible = true; this.mesh.position.copy(this.pos); this.mesh.rotation.set(0, this.yaw, 0);
    for (const k in this.B) { this.B[k].position.copy(this.rest[k]); this.B[k].rotation.set(0, 0, 0); }
    if (this.kind === 'maskborn') { this.trail.length = 0; for (let i = 0; i < 80; i++) this.trail.push(new THREE.Vector3(x, y, z - i * 0.12)); }
    this.mgr.scene.add(this.mesh); this.active = true; this.ally = this.kind === 'ally' || this.npc; this.pose = o.pose || 'stand'; this.mesh.rotation.set(0, this.yaw, 0);
    return this;
  }
  despawn() { this.active = false; this.mgr.scene.remove(this.mesh); }
  center(out) { return out.set(this.pos.x, this.pos.y + this.D.h * 0.55, this.pos.z); }
  hurt(n, dir, head, melee) {
    if (this.dead || this.ally) return;
    this.hp -= n; this.flinch = Math.min(1, this.flinch + n / 60); this.state = this.state === 'idle' || this.state === 'wander' ? 'chase' : this.state;
    this.mgr.g.player && this.lastSeen.copy(this.mgr.g.player.pos); this.alertT = 12;
    if (this.kind === 'wraith' && !this.dead && Math.random() < 0.35 && this.hp > 0) this.blink();
    if (this.hp <= 0) this.die(dir);
    else if (Math.random() < 0.3) Audio.play(this.D.growl[0] || 'grunt', { pos: this.pos, vol: 0.6, vary: 0.15, rate: this.kind === 'raven' ? 1 : 1.2 });
  }
  blink() {
    const g = this.mgr.g; const a = Math.random() * 6.28, d = 4 + Math.random() * 3; const nx = this.pos.x + Math.cos(a) * d, nz = this.pos.z + Math.sin(a) * d;
    g.fx.glowPulse(this.pos.x, this.pos.y + 1.2, this.pos.z, 2.5, 0.6, 0.8, 1); g.fx.sparksBurst(this.pos.x, this.pos.y + 1.2, this.pos.z, 10);
    if (g.area.world.los(this.pos.x, this.pos.y + 1, this.pos.z, nx, this.pos.y + 1, nz)) { this.pos.x = nx; this.pos.z = nz; }
    Audio.play('whisper', { pos: this.pos, vol: 0.8, rate: 1.4 });
  }
  die(dir) {
    const g = this.mgr.g; this.dead = true; this.deadT = 0; this.state = 'dead'; this.fallDir = Math.random() < 0.5 ? 1 : -1;
    Audio.play(this.D.die, { pos: this.pos, vol: this.D.boss ? 1 : 0.75, vary: 0.1, important: this.D.boss });
    g.onKill(this);
  }
  // ---------------- AI ----------------
  update(dt, P, t) {
    const g = this.mgr.g, D = this.D, w = g.area.world;
    if (this.dead) { this.deadT += dt; this.animDeath(dt); if (this.deadT > (D.boss ? 1e9 : 45) && !this.mgr.near(this.pos, 30)) this.despawn(); return; }
    if (this.npc) return this.updateNpc(dt, P, t);
    if (this.ally) return this.updateAlly(dt, t);
    const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, dist = Math.hypot(dx, dz), dy = P.pos.y - this.pos.y;
    this.phase += dt;
    // perception (staggered LOS checks)
    this.seeT -= dt;
    if (this.seeT <= 0) {
      this.seeT = 0.25 + Math.random() * 0.15;
      const sight = D.sight * (P.light ? 1.25 : 1) * (P.crouchT > 0.5 ? 0.65 : 1) * (g.area.id === 'outdoor' ? 1 : 0.8);
      const ahead = (Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz) / (dist || 1);
      this.sees = dist < sight && Math.abs(dy) < 6 && (ahead > -0.2 || dist < 8 || this.state === 'chase' || this.state === 'attack') && w.los(this.pos.x, this.pos.y + D.h * 0.85, this.pos.z, P.eye.x, P.eye.y, P.eye.z);
      if (this.sees) { this.lastSeen.copy(P.pos); this.alertT = 10; if (this.state === 'idle' || this.state === 'wander' || this.state === 'alert') { this.state = 'chase'; if (Math.random() < 0.7) Audio.play(D.growl[(Math.random() * D.growl.length) | 0] || 'grunt', { pos: this.pos, vol: 0.85, vary: 0.1 }); g.director.onAggro(this); } }
      else if (P.noise > dist * 0.9 && this.state !== 'chase' && Math.abs(dy) < 6) { this.state = 'alert'; this.lastSeen.copy(P.pos); this.alertT = 8; }
    }
    this.alertT -= dt;
    this.growlT -= dt; if (this.growlT < 0) { this.growlT = 4 + Math.random() * 8; if (D.growl.length && dist < 40) Audio.play(D.growl[(Math.random() * D.growl.length) | 0], { pos: this.pos, vol: this.state === 'chase' ? 0.8 : 0.45, vary: 0.12 }); }
    let speed = 0, tx = this.pos.x, tz = this.pos.z, face = null;
    if (this.state === 'idle' || this.state === 'wander') {
      if (this.wander) { if (!this.wt || this.wt < 0 || this.pos.distanceToSquared(this.goal) < 1) { this.wt = 4 + Math.random() * 6; this.goal.set(this.home.x + (Math.random() - 0.5) * 16, this.pos.y, this.home.z + (Math.random() - 0.5) * 16); } this.wt -= dt; tx = this.goal.x; tz = this.goal.z; speed = D.speed * 0.45; }
    } else if (this.state === 'alert') {
      tx = this.lastSeen.x; tz = this.lastSeen.z; speed = D.speed; if (this.alertT < 0 || Math.hypot(tx - this.pos.x, tz - this.pos.z) < 1.5) this.state = 'wander';
    } else if (this.state === 'chase' || this.state === 'attack') {
      if (!this.sees && this.alertT < 0) this.state = 'alert';
      tx = this.sees ? P.pos.x : this.lastSeen.x; tz = this.sees ? P.pos.z : this.lastSeen.z;
      speed = dist < 14 || D.kind === 'boss' ? D.run : D.speed * 1.4;
      if (D.kind === 'ranged') {
        face = Math.atan2(dx, dz);
        if (this.sees) {
          // keep distance & strafe, shoot bursts
          const want = 14; const k = dist > want + 6 ? 1 : dist < want - 6 ? -1 : 0;
          const sx = Math.sin(face), sz = Math.cos(face);
          if (Math.random() < dt * 0.3) this.strafe *= -1;
          tx = this.pos.x + sx * k * 3 + sz * this.strafe * 3; tz = this.pos.z + sz * k * 3 - sx * this.strafe * 3; speed = D.speed;
          this.fireT -= dt;
          if (this.fireT <= 0) {
            if (this.burstN <= 0) this.burstN = 3 + ((Math.random() * 4) | 0);
            this.shootAt(P, dist); this.burstN--; this.fireT = this.burstN > 0 ? 0.11 : 1.0 + Math.random() * 1.4;
          }
        }
      } else if (D.kind === 'boss') { this.updateBoss(dt, P, dist, t); return this.finish(dt, 0, this.pos.x, this.pos.z, Math.atan2(dx, dz), t); }
      else {
        // melee
        if (this.kind === 'hound' && dist < 6 && dist > 2.5 && this.leap <= 0 && this.attackT <= 0 && this.sees) { this.leap = 0.55; this.attackT = 1.6; this.vel.set(dx / dist * 11, 4.2, dz / dist * 11); Audio.play('dog1', { pos: this.pos, vol: 1, rate: 1.2 }); }
        if (this.kind === 'brute' && dist > 7 && dist < 20 && this.charge <= 0 && this.attackT <= 0 && this.sees && Math.random() < dt * 0.8) { this.charge = 1.6; Audio.play('demon', { pos: this.pos, vol: 1, important: true }); }
        if (this.kind === 'maskborn') { this.spitT -= dt; if (this.spitT < 0 && this.sees && dist < 16) { this.spitT = 7 + Math.random() * 4; g.director.gasCloud(this.pos.x + dx / dist * 3, this.pos.y, this.pos.z + dz / dist * 3); Audio.play('croar', { pos: this.pos, vol: 1 }); } }
        if (dist < D.reach + 0.3 && Math.abs(dy) < 2 && this.attackT <= 0 && this.windup <= 0) { this.windup = this.kind === 'brute' ? 0.6 : 0.38; this.state = 'attack'; }
        if (this.charge > 0) { this.charge -= dt; speed = D.run * 1.5; if (dist < D.reach + 0.6) { this.charge = 0; this.windup = 0.05; } }
      }
    }
    // attack resolution
    if (this.windup > 0) {
      this.windup -= dt; speed *= 0.2; face = Math.atan2(dx, dz);
      if (this.windup <= 0) {
        this.attackT = this.kind === 'hound' ? 0.9 : this.kind === 'brute' ? 1.8 : 1.1; this.swingT = 0.35;
        if (dist < D.reach + 0.6 && Math.abs(dy) < 2.2) { P.damage(D.dmg * this.dmgMul * ((this.mgr.g.S && this.mgr.g.S.ng) ? 1.3 : 1), this.pos.x, this.pos.z); if (this.kind === 'wraith') P.dose += 25; if (this.kind === 'brute') { P.vel.x += dx / dist * 9; P.vel.z += dz / dist * 9; P.vel.y = 4; P.onGround = false; g.fx.explosion(this.pos.x + dx / dist * 2, this.pos.y, this.pos.z + dz / dist * 2, 0.4); } }
        Audio.play(this.kind === 'hound' ? 'dog2' : 'whoosh', { pos: this.pos, vol: 0.6, vary: 0.2 });
        this.state = 'chase';
      }
    }
    this.attackT -= dt; this.swingT = (this.swingT || 0) - dt;
    if (this.leap > 0) { this.leap -= dt; this.pos.addScaledVector(this.vel, dt); this.vel.y -= 14 * dt; if (dist < 1.6 && this.leapHit !== this) { P.damage(D.dmg * 1.3, this.pos.x, this.pos.z); this.leapHit = this; this.leap = 0; } if (this.leap <= 0) this.leapHit = null; }
    this.finish(dt, this.leap > 0 ? 0 : speed, tx, tz, face, t);
  }
  shootAt(P, dist) {
    const g = this.mgr.g; const mx = this.pos.x + Math.sin(this.yaw) * 0.6, my = this.pos.y + 1.4, mz = this.pos.z + Math.cos(this.yaw) * 0.6;
    const pm = Math.hypot(P.vel.x, P.vel.z);
    const acc = 0.55 - Math.min(0.4, dist * 0.008) - pm * 0.04 - (P.crouchT > 0.5 ? 0.1 : 0) + ((g.S && g.S.ng) ? 0.1 : 0);
    const hit = Math.random() < acc;
    const tx = P.eye.x + (hit ? 0 : (Math.random() - 0.5) * 2.5), ty = P.eye.y - 0.3 + (hit ? 0 : (Math.random() - 0.3) * 1.5), tz = P.eye.z + (hit ? 0 : (Math.random() - 0.5) * 2.5);
    const ddx = tx - mx, ddy = ty - my, ddz = tz - mz, L = Math.hypot(ddx, ddy, ddz);
    g.fx.muzzle(mx, my, mz, ddx / L, ddy / L, ddz / L, 0.8); g.fx.tracer(mx, my, mz, ddx / L, ddy / L, ddz / L, L, [1, 0.6, 0.3]); g.muzzleLight(mx, my, mz);
    Audio.play('ak', { pos: this.pos, vol: 0.75, vary: 0.08, rate: 0.95 });
    if (hit && g.area.world.los(mx, my, mz, P.eye.x, P.eye.y, P.eye.z)) P.damage(this.D.dmg * this.dmgMul * ((g.S && g.S.ng) ? 1.3 : 1), this.pos.x, this.pos.z);
    else { const h = g.area.world.raycast(mx, my, mz, ddx / L, ddy / L, ddz / L, 120); if (h) { g.fx.impact(h.x, h.y, h.z, h.nx, h.ny, h.nz, 'concrete'); if (h.t > L - 3 && Math.random() < 0.5) Audio.play('ricochet', { pos: h, vol: 0.5, vary: 0.2 }); } }
  }
  updateAlly(dt, t) {
    const g = this.mgr.g; this.phase += dt; this.fireT -= dt;
    let best = null, bd = 50; for (const e of this.mgr.list) { if (!e.active || e.dead || e.ally) continue; const d = e.pos.distanceTo(this.pos); if (d < bd && g.area.world.los(this.pos.x, this.pos.y + 1.5, this.pos.z, e.pos.x, e.pos.y + 1, e.pos.z)) { bd = d; best = e; } }
    let face = null;
    if (best) { face = Math.atan2(best.pos.x - this.pos.x, best.pos.z - this.pos.z); if (this.fireT <= 0) { this.fireT = 0.35 + Math.random() * 0.4; const mx = this.pos.x + Math.sin(this.yaw) * 0.6, my = this.pos.y + 1.4, mz = this.pos.z + Math.cos(this.yaw) * 0.6; best.center(_v); const L = _v.distanceTo(_w.set(mx, my, mz)); g.fx.tracer(mx, my, mz, (_v.x - mx) / L, (_v.y - my) / L, (_v.z - mz) / L, L); g.fx.muzzle(mx, my, mz, (_v.x - mx) / L, 0, (_v.z - mz) / L, 0.8); Audio.play('ak', { pos: this.pos, vol: 0.6 }); if (Math.random() < 0.6) { best.hurt(22, null, false); g.fx.impact(_v.x, _v.y, _v.z, 0, 1, 0, 'flesh'); } } }
    const P = g.player; const d = P.pos.distanceTo(this.pos); let speed = d > 6 ? 3.6 : 0;
    this.finish(dt, speed, P.pos.x, P.pos.z, face, t);
  }
  updateNpc(dt, P, t) {
    const B = this.B; this.phase += dt;
    if (this.pose === 'lying') {
      this.mesh.position.copy(this.pos); this.mesh.rotation.set(-Math.PI / 2 + 0.25, this.yaw, 0); this.mesh.position.y = this.pos.y + 0.2;
      B.chest.rotation.x = Math.sin(t * 1.6) * 0.04; B.neck.rotation.set(-0.5, Math.sin(t * 0.3) * 0.3, 0); B.uaL.rotation.set(-0.3, 0, 0.6); B.uaR.rotation.set(-1.6, 0, -0.3); B.faR.rotation.x = -0.8; B.thL.rotation.x = -0.15; B.thR.rotation.x = 0.4; B.shR.rotation.x = 0.7;
      return;
    }
    if (this.pose === 'sit') { B.hips.position.y = this.rest.hips.y - 0.45; B.thL.rotation.x = B.thR.rotation.x = -1.5; B.shL.rotation.x = B.shR.rotation.x = 1.5; B.uaL.rotation.set(-0.5, 0, 0.1); B.uaR.rotation.set(-0.6, 0, -0.1); B.faL.rotation.x = B.faR.rotation.x = -0.9; }
    else { B.uaL.rotation.set(0.05, 0, 0.1); B.uaR.rotation.set(0.05, 0, -0.1); B.faL.rotation.x = B.faR.rotation.x = -0.15; }
    B.chest.rotation.x = Math.sin(t * 1.4 + this.phase) * 0.025;
    const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z; const d = Math.hypot(dx, dz);
    let look = 0; if (d < 8) { look = Math.atan2(dx, dz) - this.yaw; while (look > Math.PI) look -= Math.PI * 2; while (look < -Math.PI) look += Math.PI * 2; look = Math.max(-1.1, Math.min(1.1, look)); }
    this.lookY = (this.lookY || 0) + (look - (this.lookY || 0)) * Math.min(1, dt * 4); B.neck.rotation.set(this.talking ? Math.sin(t * 6) * 0.04 : 0, this.lookY, 0);
    if (this.talking) B.uaR.rotation.x = -0.3 + Math.sin(t * 2.3) * 0.25;
    this.mesh.position.copy(this.pos); this.mesh.rotation.y = this.yaw;
  }
  updateBoss(dt, P, dist, t) {
    const g = this.mgr.g; const pct = this.hp / this.maxHp; const st = pct < 0.33 ? 2 : pct < 0.66 ? 1 : 0;
    if (st > this.stage) { this.stage = st; g.director.bossPhase(this, st); }
    // tentacle slam: telegraphed at the player's position
    this.attackT -= dt;
    if (!this.slam && this.attackT <= 0) { this.slam = { x: P.pos.x, z: P.pos.z, y: P.pos.y, t: 1.05 - st * 0.15, tent: (Math.random() * 5) | 0 }; this.attackT = 2.4 - st * 0.5; g.director.telegraph(this.slam); Audio.play('croar', { pos: this.pos, vol: 0.9, rate: 0.8 }); }
    if (this.slam) { this.slam.t -= dt; if (this.slam.t <= 0) { const s = this.slam; this.slam = null; g.fx.explosion(s.x, s.y, s.z, 0.6); g.fx.sparksBurst(s.x, s.y + 0.3, s.z, 30); Audio.play('explosion', { pos: s, vol: 0.7, rate: 1.3 }); P.shake = 0.8; if (Math.hypot(P.pos.x - s.x, P.pos.z - s.z) < 3.2) P.damage(this.D.dmg, s.x, s.z); } }
    // radiation pulse: break line of sight behind pillars
    this.pulseT -= dt;
    if (this.pulseT < 3 && this.pulseT + dt >= 3) { g.hud.notify('☢ THE SHEPHERD IS GATHERING HEAT — TAKE COVER!', 2.5); Audio.play('heart', { vol: 1 }); }
    if (this.pulseT <= 0) { this.pulseT = 13 - st * 2.5; g.fx.glowPulse(this.pos.x, this.pos.y + 4, this.pos.z, 30, 1, 0.5, 0.15, 1.2); Audio.play('demon', { vol: 1, important: true }); g.flash(1, 0.55, 0.2, 0.7);
      if (g.area.world.los(this.pos.x, this.pos.y + 4.5, this.pos.z, P.eye.x, P.eye.y, P.eye.z)) { P.damage(32 + st * 8, this.pos.x, this.pos.z, 'rad'); P.dose += 120; g.hud.notify('Massive radiation exposure!', 2); } }
  }
  finish(dt, speed, tx, tz, face, t) {
    const g = this.mgr.g, w = g.area.world, D = this.D;
    let dx = tx - this.pos.x, dz = tz - this.pos.z; const d = Math.hypot(dx, dz);
    // interior flow field
    if (speed > 0 && g.area.grids && this.state !== 'idle' && this.state !== 'wander') { const f = this.mgr.flowDir(this.pos, tx, tz); if (f) { dx = f[0]; dz = f[1]; } }
    else if (speed > 0 && this.detourT > 0) { this.detourT -= dt; const c = Math.cos(this.detour), s = Math.sin(this.detour); const ndx = dx * c - dz * s, ndz = dx * s + dz * c; dx = ndx; dz = ndz; }
    const L = Math.hypot(dx, dz);
    let vx = 0, vz = 0; if (speed > 0 && L > 0.3 && d > (D.kind === 'ranged' ? 0.1 : D.reach * 0.6)) { vx = dx / L * speed; vz = dz / L * speed; }
    if (this.flinch > 0) { this.flinch = Math.max(0, this.flinch - dt * 2.5); vx *= 1 - this.flinch * 0.7; vz *= 1 - this.flinch * 0.7; }
    const k = Math.min(1, dt * 8); this.vel.x += (vx - this.vel.x) * k; this.vel.z += (vz - this.vel.z) * k;
    if (D.speed > 0 && this.leap <= 0) {
      const ox = this.pos.x, oz = this.pos.z;
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
      const hit = w.collide(this.pos, D.r, D.h, 0.5);
      if (hit && !g.area.grids && speed > 0) { const moved = Math.hypot(this.pos.x - ox, this.pos.z - oz); if (moved < speed * dt * 0.3 && this.detourT <= 0) { this.detour = (Math.random() < 0.5 ? 1 : -1) * (1.0 + Math.random() * 0.6); this.detourT = 1.2; } }
      const gy = w.ground(this.pos.x, this.pos.z, this.pos.y, D.r * 0.6, 0.6); this.pos.y += (gy - this.pos.y) * Math.min(1, dt * 12); if (this.pos.y < gy - 0.2) this.pos.y = gy;
    } else if (this.leap > 0) { const gy = w.ground(this.pos.x, this.pos.z, this.pos.y + 1, D.r, 0.6); w.collide(this.pos, D.r, D.h, 0.5); if (this.pos.y < gy) { this.pos.y = gy; this.leap = 0; } }
    // face
    const sp = Math.hypot(this.vel.x, this.vel.z);
    const want = face !== null ? face : sp > 0.3 ? Math.atan2(this.vel.x, this.vel.z) : this.yaw;
    let dy = want - this.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    this.yaw += dy * Math.min(1, dt * (this.kind === 'brute' ? 4 : 8));
    this.mesh.position.copy(this.pos); this.mesh.rotation.y = this.yaw;
    this.speedNow = sp; this.animate(dt, sp, t);
  }
  // ---------------- procedural animation ----------------
  animate(dt, sp, t) {
    const B = this.B, k = this.kind;
    if (k === 'maskborn') return this.animSnake(dt, sp, t);
    if (k === 'shepherd') return this.animBoss(dt, t);
    if (k === 'hound') return this.animHound(dt, sp, t);
    const run = sp / (this.D.run || 1);
    this.gait = (this.gait || 0) + dt * (2.2 + sp * (k === 'brute' ? 1.0 : 1.75));
    const ph = this.gait, sw = Math.min(1, sp / 2) * (0.5 + run * 0.4);
    const hunch = k === 'husk' ? 0.45 : k === 'wraith' ? 0.6 : k === 'brute' ? 0.35 : 0.08;
    B.hips.position.y = this.rest.hips.y - Math.abs(Math.sin(ph)) * 0.05 * sw + (k === 'wraith' ? Math.sin(t * 0.7) * 0.03 : 0);
    B.hips.rotation.set(0, Math.sin(ph) * 0.15 * sw, 0);
    B.spine.rotation.set(hunch * 0.5 + run * 0.15 + this.flinch * -0.4, -Math.sin(ph) * 0.12 * sw, k === 'husk' ? Math.sin(t * 0.9 + this.phase) * 0.12 : 0);
    B.chest.rotation.set(hunch * 0.5, 0, 0);
    B.neck.rotation.set(-hunch * 0.7 + (k === 'husk' ? Math.sin(t * 3 + this.phase) * 0.15 : 0), k === 'wraith' ? Math.sin(t * 5 + this.phase) * 0.3 * (1 - sw) : 0, k === 'husk' ? 0.35 + Math.sin(t * 1.3) * 0.2 : 0);
    B.thL.rotation.set(Math.sin(ph) * 0.7 * sw - 0.05, 0, 0.04); B.thR.rotation.set(-Math.sin(ph) * 0.7 * sw - 0.05, 0, -0.04);
    B.shL.rotation.set(Math.max(0, -Math.cos(ph)) * 1.1 * sw + 0.05, 0, 0); B.shR.rotation.set(Math.max(0, Math.cos(ph)) * 1.1 * sw + 0.05, 0, 0);
    const atk = this.windup > 0 ? 1 - this.windup / 0.4 : 0, sw2 = this.swingT > 0 ? this.swingT / 0.35 : 0;
    if (k === 'raven' || k === 'ally') {
      // rifle held at shoulder
      const aim = this.state === 'chase' || this.state === 'attack' || this.ally ? 1 : 0.4;
      B.uaR.rotation.set(-1.1 * aim - 0.2, 0.2, -0.25); B.faR.rotation.set(-0.5 * aim - 0.2, 0, 0.1);
      B.uaL.rotation.set(-1.25 * aim - 0.1, -0.5, 0.35); B.faL.rotation.set(-0.7 * aim, 0, 0);
      if (this.fireT > 0.9 && this.burstN > 0) B.chest.rotation.x -= 0.05;
    } else {
      const reach = k === 'husk' || k === 'wraith' ? (this.state === 'chase' ? 1 : 0.3) : 0;
      const ar = Math.sin(ph) * 0.6 * sw;
      B.uaL.rotation.set(-reach * 1.3 - ar - atk * 1.6 + sw2 * 2.2, 0, 0.12 + (k === 'brute' ? 0.25 : 0)); B.faL.rotation.set(-reach * 0.3 - 0.2 - atk * 0.6, 0, 0);
      B.uaR.rotation.set(-reach * 1.2 + ar - atk * 1.7 + sw2 * 2.0, 0, -0.12 - (k === 'brute' ? 0.25 : 0)); B.faR.rotation.set(-reach * 0.3 - 0.2 - atk * 0.5, 0, 0);
      if (k === 'husk') { B.uaL.rotation.z += Math.sin(t * 2.1 + this.phase) * 0.1; B.faR.rotation.x += Math.sin(t * 7 + this.phase) * 0.05; }
    }
  }
  animHound(dt, sp, t) {
    const B = this.B; this.gait = (this.gait || 0) + dt * (3 + sp * 1.6); const ph = this.gait, sw = Math.min(1, sp / 3);
    const legs = this.T.legs; const offs = [0, Math.PI, Math.PI * 0.5, Math.PI * 1.5];
    for (let i = 0; i < 4; i++) { const [u, l] = legs[i]; const bu = this.mesh.skeleton.bones[u], bl = this.mesh.skeleton.bones[l]; bu.rotation.x = Math.sin(ph + offs[i]) * 0.8 * sw; bl.rotation.x = Math.max(0, Math.cos(ph + offs[i])) * 0.9 * sw * (i < 2 ? -1 : 1); }
    B.body.position.y = this.rest.body.y + Math.sin(ph * 2) * 0.04 * sw + (this.leap > 0 ? 0.2 : 0);
    B.body.rotation.x = Math.sin(ph) * 0.06 * sw + (this.leap > 0 ? -0.3 : 0); B.head.rotation.x = 0.2 + Math.sin(t * 3) * 0.05;
    B.jaw.rotation.x = (this.state === 'chase' ? 0.35 + Math.sin(t * 9) * 0.15 : 0.05) + (this.windup > 0 ? 0.4 : 0);
    B.tail.rotation.set(Math.sin(t * 4) * 0.2, Math.sin(t * 6) * 0.4, 0);
  }
  animSnake(dt, sp, t) {
    const T = this.T; const bones = this.mesh.skeleton.bones;
    // record trail of head positions in world space, then place segments along it
    const head = this.trail[0]; if (head.distanceToSquared(this.pos) > 0.0144) { const last = this.trail.pop(); last.copy(this.pos); this.trail.unshift(last); }
    const inv = this.mesh.matrixWorld; this.mesh.updateMatrixWorld(); const im = _m4.copy(this.mesh.matrixWorld).invert();
    for (let i = 0; i < T.N; i++) {
      const idx = Math.min(this.trail.length - 1, Math.round(i * 4.2)); const p = this.trail[idx], q = this.trail[Math.min(this.trail.length - 1, idx + 2)];
      _v.copy(p); _v.y += 0.45 + Math.sin(t * 6 - i * 0.7) * 0.06 + (i === 0 && this.windup > 0 ? 0.5 : 0); _v.applyMatrix4(im);
      const b = bones[i]; b.position.copy(_v);
      _w.copy(p).sub(q); const yawW = Math.atan2(_w.x, _w.z) - this.yaw; b.rotation.set(i === 0 ? -0.2 - (this.windup > 0 ? 0.6 : 0) : 0, yawW, Math.sin(t * 5 - i) * 0.15);
    }
  }
  animBoss(dt, t) {
    const B = this.B; const T = this.T; const bones = this.mesh.skeleton.bones;
    B.torso.rotation.set(Math.sin(t * 0.6) * 0.08 - 0.1, Math.sin(t * 0.4) * 0.2, Math.sin(t * 0.5) * 0.06); B.head.rotation.set(Math.sin(t * 1.3) * 0.15 + 0.15, Math.sin(t * 0.9) * 0.3, 0);
    T.tents.forEach((chain, ti) => {
      const slamming = this.slam && this.slam.tent === ti;
      chain.forEach((bi, k) => { const b = bones[bi]; const base = k === 0 ? 1.0 : 0;
        if (slamming) { const p = 1 - this.slam.t; b.rotation.set(base + (p < 0.75 ? -0.25 : 0.55) * (k > 0 ? 1 : 0), 0, ti * 1.256 + (k === 0 ? 0 : 0)); if (k === 0) { b.rotation.set(0.9 - (p < 0.75 ? 0.9 : -0.6), 0, 0); b.rotation.order = 'YXZ'; b.rotation.y = Math.atan2(this.slam.x - this.pos.x, this.slam.z - this.pos.z) - this.yaw; } }
        else { b.rotation.order = 'YXZ'; b.rotation.set(base + Math.sin(t * 1.4 + ti * 1.7 + k * 0.6) * 0.32, k === 0 ? ti * 1.256 : 0, Math.cos(t * 1.1 + ti + k * 0.5) * 0.25); }
      });
    });
  }
  animDeath(dt) {
    const B = this.B, k = this.kind; const p = Math.min(1, this.deadT / 0.7); const e = 1 - (1 - p) * (1 - p) * (1 - p);
    if (k === 'shepherd') { this.mesh.position.y = this.pos.y - e * 2.5; this.mesh.rotation.x = e * 0.2; return; }
    if (k === 'maskborn') { for (const b of this.mesh.skeleton.bones) b.position.y += (0.15 - b.position.y) * Math.min(1, dt * 4); return; }
    if (k === 'hound') { this.mesh.rotation.z = e * 1.5 * this.fallDir; this.mesh.position.y = this.pos.y + e * 0.2 - e * 0.3; return; }
    this.mesh.rotation.x = -e * 1.45 * (this.fallDir > 0 ? 1 : -1) * (k === 'brute' ? 1 : 1);
    this.mesh.position.y = this.pos.y + e * 0.25 * this.D.h / 1.8 - e * 0.1;
    if (B.uaL) { B.uaL.rotation.x += (-2.4 * this.fallDir - B.uaL.rotation.x) * Math.min(1, dt * 5); B.uaR.rotation.x += (-2.0 * this.fallDir - B.uaR.rotation.x) * Math.min(1, dt * 5); B.neck.rotation.x += (0.4 - B.neck.rotation.x) * Math.min(1, dt * 4); B.thL.rotation.x += (0.2 - B.thL.rotation.x) * dt * 4; B.thR.rotation.x += (-0.3 - B.thR.rotation.x) * dt * 4; B.spine.rotation.x *= 0.9; B.chest.rotation.x *= 0.9; }
  }
}
const _m4 = new THREE.Matrix4();

// ======================= static corpses =======================
// A template is posed once, its rigid skinning is baked into plain geometry and registered as an instanceable model.
const POSE = {
  sit(B) { B.thL.rotation.set(-1.5, 0, 0.2); B.thR.rotation.set(-2.1, 0, -0.12); B.shL.rotation.x = 0.15; B.shR.rotation.x = 1.75;
    B.spine.rotation.x = -0.22; B.chest.rotation.x = 0.3; B.neck.rotation.set(0.6, 0.2, 0.35); B.head.rotation.y = 0.25;
    B.uaL.rotation.set(-0.35, 0, 0.12); B.faL.rotation.x = -0.95; B.uaR.rotation.set(-0.1, 0, -0.45); B.faR.rotation.x = -0.35; },
  prone(B) { B.uaR.rotation.set(3.0, 0, -0.25); B.faR.rotation.x = -0.4; B.uaL.rotation.set(0.25, 0, 0.55); B.faL.rotation.x = -0.9; B.neck.rotation.set(0, 1.15, 0); B.thL.rotation.z = 0.12; B.thR.rotation.set(0.05, 0, -0.28); B.shR.rotation.x = 0.25; },
  supine(B) { B.uaL.rotation.set(0, 0, 1.25); B.faL.rotation.x = -0.3; B.uaR.rotation.set(-0.2, 0, -0.75); B.faR.rotation.x = -0.9; B.neck.rotation.set(-0.25, 0.9, 0); B.thL.rotation.z = 0.2; B.thR.rotation.set(-0.45, 0, -0.1); B.shR.rotation.x = 0.85; },
  curl(B) { B.thL.rotation.x = -1.25; B.thR.rotation.x = -1.0; B.shL.rotation.x = 1.45; B.shR.rotation.x = 1.55; B.spine.rotation.x = 0.35; B.chest.rotation.x = 0.3; B.neck.rotation.x = 0.55; B.uaL.rotation.x = -0.9; B.faL.rotation.x = -1.35; B.uaR.rotation.x = -0.7; B.faR.rotation.x = -1.6; },
  slump(B) { POSE.sit(B); B.spine.rotation.x = 0.25; B.chest.rotation.x = 0.55; B.neck.rotation.set(0.75, -0.3, -0.2); B.uaL.rotation.set(-0.9, 0, 0.1); B.faL.rotation.x = -0.6; B.uaR.rotation.set(-0.9, 0, -0.1); B.faR.rotation.x = -0.7; },
};
const ROOT = { sit: [0, 0, 0], slump: [0, 0, 0], prone: [Math.PI / 2, 0, 0], supine: [-Math.PI / 2, 0, 0], curl: [0, 0, Math.PI / 2] };
export function bakeCorpse(kind, pose) {
  const key = 'corpse_' + kind + '_' + pose; if (MODELS[key]) return key;
  const T = template(kind); const I = instantiate(T); POSE[pose](I.B); I.mesh.updateMatrixWorld(true);
  const sk = I.mesh.skeleton; const bm = I.mesh.bindMatrix, bmi = I.mesh.bindMatrixInverse;
  const Ms = sk.bones.map((b, i) => new THREE.Matrix4().copy(bmi).multiply(b.matrixWorld).multiply(sk.boneInverses[i]).multiply(bm));
  const Ns = Ms.map((m) => new THREE.Matrix3().getNormalMatrix(m));
  const geo = T.geo.clone(); const P = geo.attributes.position, N = geo.attributes.normal, SI = geo.attributes.skinIndex; const v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { const b = SI.getX(i); v.fromBufferAttribute(P, i).applyMatrix4(Ms[b]); P.setXYZ(i, v.x, v.y, v.z); if (N) { v.fromBufferAttribute(N, i).applyMatrix3(Ns[b]).normalize(); N.setXYZ(i, v.x, v.y, v.z); } }
  geo.deleteAttribute('skinIndex'); geo.deleteAttribute('skinWeight');
  const R = ROOT[pose]; const rm = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(R[0], R[1], R[2])); geo.applyMatrix4(rm);
  const hp = new THREE.Vector3().setFromMatrixPosition(I.B.hips.matrixWorld).applyMatrix4(rm);
  geo.computeBoundingBox(); const bb = geo.boundingBox;
  if (pose === 'sit' || pose === 'slump') geo.translate(-hp.x, -bb.min.y, -bb.min.z); else geo.translate(-hp.x, -bb.min.y + 0.005, -hp.z);
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  MODELS[key] = { parts: [{ geo, mat: T.mats, name: key }], box: geo.boundingBox.clone() };
  return key;
}
export function corpseMesh(kind, pose) { const k = bakeCorpse(kind, pose); const p = MODELS[k].parts[0]; const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = true; m.receiveShadow = true; return m; }

// ======================= manager =======================
export class Enemies {
  constructor(game) { this.g = game; this.scene = game.scene; this.pool = {}; this.list = []; this._o = new THREE.Vector3(); this.bfsT = 0; this.hitRes = { enemy: null, t: 0, head: false, limb: false, x: 0, y: 0, z: 0 }; }
  get(kind) {
    const p = this.pool[kind] || (this.pool[kind] = []);
    let e = p.find((x) => !x.active); if (!e) { e = new Enemy(this, kind); p.push(e); this.list.push(e); }
    return e;
  }
  prewarm(counts) { for (const k in counts) { const a = []; for (let i = 0; i < counts[k]; i++) { const e = this.get(k); e.active = true; a.push(e); } a.forEach((e) => { e.active = false; }); } }
  spawn(kind, x, y, z, o) { return this.get(kind).spawn(x, y, z, o); }
  clear() { for (const e of this.list) if (e.active) e.despawn(); }
  count(alive = true) { let n = 0; for (const e of this.list) if (e.active && (!alive || !e.dead) && !e.ally) n++; return n; }
  near(p, r) { const P = this.g.player.pos; return (p.x - P.x) ** 2 + (p.z - P.z) ** 2 < r * r; }
  alertAll(pos, r) { for (const e of this.list) if (e.active && !e.dead && !e.ally && (e.state === 'idle' || e.state === 'wander') && e.pos.distanceToSquared(pos) < r * r) { e.state = 'alert'; e.lastSeen.copy(pos); e.alertT = 8; } }
  update(dt, t) {
    const P = this.g.player; const A = this.g.area;
    if (A.grids) { this.bfsT -= dt; if (this.bfsT <= 0) { this.bfsT = 0.2; this.bfs(P.pos); } }
    for (const e of this.list) if (e.active) {
      // freeze far enemies outdoors (LOD for AI)
      if (A.id === 'outdoor' && !e.D.boss && !e.ally && (e.pos.x - P.pos.x) ** 2 + (e.pos.z - P.pos.z) ** 2 > 140 * 140) { e.mesh.visible = false; continue; }
      e.mesh.visible = true; e.update(dt, P, t);
    }
    // separation
    const L = this.list;
    for (let i = 0; i < L.length; i++) { const a = L[i]; if (!a.active || a.dead || a.D.speed === 0) continue;
      for (let j = i + 1; j < L.length; j++) { const b = L[j]; if (!b.active || b.dead || b.D.speed === 0) continue; const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d2 = dx * dx + dz * dz, r = a.D.r + b.D.r; if (d2 < r * r && d2 > 1e-6) { const d = Math.sqrt(d2), k = (r - d) * 0.5 / d; a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k; } }
      // don't overlap the player
      const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, d2 = dx * dx + dz * dz, r = a.D.r + 0.35; if (d2 < r * r && d2 > 1e-6 && Math.abs(a.pos.y - P.pos.y) < 1.5) { const d = Math.sqrt(d2), k = (r - d) / d; a.pos.x += dx * k; a.pos.z += dz * k; }
    }
  }
  // ---------- interior flow field ----------
  gridOf(y) { const A = this.g.area; let best = null, bd = 1e9; for (const G of A.grids) { const d = Math.abs(G.oy - y); if (d < bd) { bd = d; best = G; } } return best; }
  bfs(p) {
    for (const G of this.g.area.grids) {
      if (Math.abs(G.oy - p.y) > 5) { G.valid = false; continue; }
      const pi = Math.floor((p.x - G.ox) / G.C), pj = Math.floor(p.z / G.C);
      if (pi === G.pi && pj === G.pj && G.valid) continue; G.pi = pi; G.pj = pj; G.valid = true;
      const W = G.W, H = G.H, dist = G.dist; dist.fill(-1); if (pi < 0 || pj < 0 || pi >= W || pj >= H) continue;
      const q = this._q || (this._q = new Int32Array(8192)); let h = 0, tl = 0; q[tl++] = pj * W + pi; dist[pj * W + pi] = 0;
      while (h < tl) { const c = q[h++]; const ci = c % W, cj = (c / W) | 0; const nd = dist[c] + 1;
        for (let k = 0; k < 4; k++) { const ni = ci + (k === 0 ? 1 : k === 1 ? -1 : 0), nj = cj + (k === 2 ? 1 : k === 3 ? -1 : 0); if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue; const n = nj * W + ni; if (dist[n] !== -1 || G.walk[n] !== 1) continue; dist[n] = nd; if (tl < q.length) q[tl++] = n; } }
    }
  }
  flowDir(pos, tx, tz) {
    const G = this.gridOf(pos.y); if (!G || !G.valid) return null;
    const i = Math.floor((pos.x - G.ox) / G.C), j = Math.floor(pos.z / G.C); const W = G.W;
    if (i < 0 || j < 0 || i >= W || j >= G.H) return null;
    const d0 = G.dist[j * W + i]; if (d0 <= 1) return null; // adjacent: go direct
    let best = d0, bi = -1, bj = -1;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= G.H) continue; const d = G.dist[nj * W + ni]; if (d < 0) continue; if (di && dj && (G.walk[j * W + ni] !== 1 || G.walk[nj * W + i] !== 1)) continue; if (d < best) { best = d; bi = ni; bj = nj; } }
    if (bi < 0) return null;
    return [G.ox + (bi + 0.5) * G.C - pos.x, (bj + 0.5) * G.C - pos.z];
  }
  // ---------- hit tests ----------
  raycast(ox, oy, oz, dx, dy, dz, maxT) {
    let best = maxT, res = null; const R = this.hitRes;
    for (const e of this.list) {
      if (!e.active || e.dead || e.ally || !e.mesh.visible) continue;
      // coarse
      const cx = e.pos.x - ox, cy = e.pos.y + e.D.h * 0.5 - oy, cz = e.pos.z - oz; const tc = cx * dx + cy * dy + cz * dz;
      if (tc < -4 || tc > best + 4) continue; const px = cx - dx * tc, py = cy - dy * tc, pz = cz - dz * tc; const rr = e.D.h * 0.8 + e.D.r * 3;
      if (px * px + py * py + pz * pz > rr * rr) continue;
      for (const h of e.hits) {
        _v.set(0, h.oy, 0).applyMatrix4(h.b.matrixWorld);
        const sx = _v.x - ox, sy = _v.y - oy, sz = _v.z - oz; const tca = sx * dx + sy * dy + sz * dz; if (tca < 0) continue;
        const d2 = sx * sx + sy * sy + sz * sz - tca * tca; if (d2 > h.r * h.r) continue; const t = tca - Math.sqrt(h.r * h.r - d2);
        if (t < best) { best = t; res = R; R.enemy = e; R.t = t; R.head = h.head; R.limb = h.limb; R.x = ox + dx * t; R.y = oy + dy * t; R.z = oz + dz * t; }
      }
    }
    return res;
  }
  meleeHit(eye, fwd, range, cone) {
    let best = null, bd = range; const R = this.hitRes;
    for (const e of this.list) {
      if (!e.active || e.dead || e.ally) continue; e.center(_v); const dx = _v.x - eye.x, dy = _v.y - eye.y, dz = _v.z - eye.z; const d = Math.hypot(dx, dy, dz) - e.D.r;
      if (d > bd) continue; const dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / (d + e.D.r); if (dot < 1 - cone) continue;
      bd = d; best = e;
    }
    if (!best) return null; best.center(_v); R.enemy = best; R.head = false; R.x = _v.x; R.y = _v.y; R.z = _v.z; return R;
  }
  explosion(x, y, z, dmg, rad) {
    for (const e of this.list) { if (!e.active || e.dead || e.ally) continue; e.center(_v); const d = _v.distanceTo(_w.set(x, y + 0.5, z)); if (d > rad + e.D.r) continue;
      if (!this.g.area.world.los(x, y + 0.4, z, _v.x, _v.y, _v.z) && d > 2) continue; e.hurt(dmg * (1 - Math.max(0, d - e.D.r) / (rad + 0.5)), null, false); if (!e.dead && e.D.speed > 0) e.flinch = 1; }
  }
}
export { DEF as ENEMY_DEF };
