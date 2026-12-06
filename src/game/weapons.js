import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { MAT, TEXC } from '../gfx/materials.js';
import { box, cyl, sphere, capsule, xf, merge, torus } from '../gfx/geo.js';
import { WEAPONS, WEAPON_ORDER } from './data.js';
import { MODELS, modelGroup } from '../gfx/models.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// ---------- procedural first-person viewmodels ----------
function M(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; }
// side-profile extrusion: pts are [z, y] pairs, thickness along x, bevelled edges
function ext(pts, depth, bev = 0.002, hole = null) {
  const sh = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  if (hole) sh.holes.push(new THREE.Path(hole.map(([z, y]) => new THREE.Vector2(z, y))));
  const d = Math.max(0.001, depth - bev * 2);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev * 0.8, bevelSegments: 2, curveSegments: 4 });
  geo.translate(0, 0, -d / 2); geo.rotateY(-Math.PI / 2); geo.computeVertexNormals(); return geo;
}
function arms(g, mats, lh, rh) {
  // right hand at grip, left hand at foregrip; sleeves run back toward the camera
  const sleeve = mats.sleeve, glove = mats.glove;
  const mk = (p, back) => {
    const a = new THREE.Group(); a.position.copy(p);
    a.add(M(capsule(0.032, 0.07, 3, 8), glove, 0, 0, 0, Math.PI / 2, 0, 0));
    a.add(M(box(0.07, 0.05, 0.09), glove, 0, -0.01, 0.03));
    const fa = M(capsule(0.045, 0.32, 3, 8), sleeve, back.x * 0.5, back.y * 0.5 - 0.02, 0.22, Math.PI / 2 - 0.25, 0, back.x * 0.6); a.add(fa);
    a.add(M(cyl(0.05, 0.055, 0.05, 10), mats.cuff, back.x * 0.12, -0.01, 0.08, Math.PI / 2 - 0.2, 0, 0));
    g.add(a); return a;
  };
  const r = mk(rh, new THREE.Vector3(0.12, -0.12, 0)); const l = lh ? mk(lh, new THREE.Vector3(-0.15, -0.1, 0)) : null;
  return { r, l };
}
function buildViewmodel(id, mats) {
  const g = new THREE.Group(); const gun = mats.gun, wood = mats.wood, dark = mats.dark;
  let muzzle = new THREE.Vector3(0, 0, -0.5), hands, mag = null;
  if (id === 'knife') {
    g.add(M(box(0.028, 0.03, 0.12), dark, 0, 0, 0)); g.add(M(box(0.06, 0.012, 0.022), gun, 0, 0, -0.065));
    const bl = new THREE.Mesh(xf(box(0.008, 0.03, 0.2), 0, 0.004, -0.17), mats.blade); g.add(bl);
    hands = arms(g, mats, null, new THREE.Vector3(0, -0.01, 0.0)); muzzle.set(0, 0, -0.3);
  } else if (id === 'pm') {
    g.add(M(box(0.03, 0.03, 0.17), gun, 0, 0.025, -0.06)); g.add(M(box(0.028, 0.1, 0.045), dark, 0, -0.04, 0.0, 0.18, 0, 0));
    g.add(M(cyl(0.009, 0.009, 0.04, 8), gun, 0, 0.022, -0.16, Math.PI / 2, 0, 0)); g.add(M(torus(0.025, 0.004, 4, 10, Math.PI), gun, 0, -0.01, -0.035, 0, Math.PI / 2, Math.PI));
    mag = M(box(0.022, 0.07, 0.035), dark, 0, -0.07, 0.005, 0.18, 0, 0); g.add(mag);
    hands = arms(g, mats, new THREE.Vector3(-0.03, -0.05, 0.02), new THREE.Vector3(0.0, -0.035, 0.015)); muzzle.set(0, 0.025, -0.19);
  } else if (id === 'toz') {
    g.add(M(cyl(0.017, 0.017, 0.62, 10), gun, -0.017, 0.02, -0.38, Math.PI / 2, 0, 0)); g.add(M(cyl(0.017, 0.017, 0.62, 10), gun, 0.017, 0.02, -0.38, Math.PI / 2, 0, 0));
    g.add(M(box(0.05, 0.03, 0.3), wood, 0, -0.006, -0.3)); g.add(M(box(0.05, 0.05, 0.1), gun, 0, 0.01, -0.03));
    g.add(M(box(0.045, 0.06, 0.3), wood, 0, -0.035, 0.15, -0.18, 0, 0));
    hands = arms(g, mats, new THREE.Vector3(0, -0.03, -0.3), new THREE.Vector3(0, -0.04, 0.04)); muzzle.set(0, 0.02, -0.7);
  } else if (id === 'ak') {
    // AK-74 pattern rifle built from extruded side profiles (z = along the barrel, y = up), bevelled edges
    const met = mats.akMetal, wd = mats.akWood, pl = mats.akMag, blk = mats.dark;
    const add = (geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = M(geo, m, x, y, z, rx, ry, rz); g.add(o); return o; };
    add(ext([[-0.30, -0.027], [0.045, -0.027], [0.068, -0.016], [0.07, 0.014], [0.06, 0.024], [-0.2, 0.026], [-0.3, 0.026]], 0.037, 0.0025), met); // receiver body
    { const dc = add(cyl(0.0185, 0.0185, 0.25, 20, 1, false), met, 0, 0.026, -0.068, Math.PI / 2, 0, 0); dc.scale.set(1, 1, 0.62); } // rounded dust cover
    add(cyl(0.0175, 0.0175, 0.012, 16), met, 0, 0.027, 0.058, Math.PI / 2, 0, 0).scale.set(1, 1, 0.6); // cover catch
    for (let i = 0; i < 6; i++) add(box(0.03, 0.0025, 0.006), blk, 0, 0.0385, -0.15 + i * 0.03); // stamped ribs
    add(ext([[-0.305, -0.029], [-0.255, -0.029], [-0.255, 0.028], [-0.305, 0.028]], 0.041, 0.002), met); // front trunnion
    for (const sx of [-1, 1]) for (const [rz, ry] of [[-0.27, -0.015], [-0.27, 0.012], [-0.03, -0.02], [0.03, -0.02], [-0.2, -0.02], [-0.12, -0.02]]) add(cyl(0.0035, 0.0035, 0.004, 8), blk, sx * 0.0195, ry, rz, 0, 0, Math.PI / 2); // rivets
    add(cyl(0.0035, 0.0035, 0.34, 6), met, 0, -0.006, -0.47, Math.PI / 2, 0, 0); // cleaning rod
    add(box(0.012, 0.016, 0.02), met, 0, 0.0, -0.69); // bayonet lug
    add(ext([[-0.27, 0.03], [-0.2, 0.03], [-0.2, 0.052], [-0.215, 0.062], [-0.25, 0.058], [-0.27, 0.045]], 0.032, 0.002), met); // rear sight block
    add(box(0.022, 0.006, 0.05), met, 0, 0.066, -0.232); add(box(0.006, 0.006, 0.006), blk, 0, 0.072, -0.212); // leaf + notch
    add(ext([[-0.3, -0.026], [-0.51, -0.02], [-0.525, -0.012], [-0.525, 0.006], [-0.51, 0.014], [-0.3, 0.016]], 0.052, 0.006), wd); // lower handguard
    for (let i = 0; i < 3; i++) add(box(0.056, 0.003, 0.012), blk, 0, -0.016, -0.36 - i * 0.05); // finger grooves
    add(cyl(0.021, 0.021, 0.17, 18), wd, 0, 0.034, -0.39, Math.PI / 2, 0, 0).scale.set(1.05, 1, 0.92); // upper handguard (gas tube cover)
    add(cyl(0.011, 0.011, 0.1, 12), met, 0, 0.034, -0.52, Math.PI / 2, 0, 0); // gas tube
    add(cyl(0.0095, 0.0095, 0.44, 14), met, 0, 0.012, -0.52, Math.PI / 2, 0, 0); // barrel
    add(ext([[-0.565, 0.0], [-0.535, 0.0], [-0.535, 0.048], [-0.565, 0.044]], 0.03, 0.002), met); // gas block
    add(ext([[-0.66, -0.004], [-0.62, -0.004], [-0.62, 0.03], [-0.632, 0.06], [-0.648, 0.06], [-0.66, 0.03]], 0.026, 0.002), met); // front sight block
    add(cyl(0.0025, 0.0025, 0.016, 6), blk, 0, 0.066, -0.64); add(torus(0.009, 0.002, 4, 10, Math.PI), met, 0, 0.06, -0.64, 0, Math.PI / 2, 0); // post + hood
    add(cyl(0.014, 0.0135, 0.085, 16), met, 0, 0.012, -0.735, Math.PI / 2, 0, 0); // muzzle brake
    for (const sx of [-1, 1]) add(box(0.004, 0.012, 0.03), blk, sx * 0.012, 0.012, -0.73);
    add(ext([[0.07, 0.028], [0.33, -0.004], [0.338, -0.006], [0.338, -0.118], [0.33, -0.12], [0.25, -0.082], [0.15, -0.045], [0.07, -0.02]], 0.04, 0.007), wd); // stock
    add(box(0.046, 0.12, 0.012), blk, 0, -0.062, 0.343); // butt plate
    add(ext([[0.0, -0.025], [0.04, -0.025], [0.095, -0.12], [0.088, -0.135], [0.06, -0.138], [0.045, -0.13], [0.0, -0.04]], 0.032, 0.005), pl); // pistol grip
    add(ext([[-0.075, -0.027], [0.0, -0.027], [0.0, -0.06], [-0.012, -0.066], [-0.07, -0.05]], 0.008, 0.001, [[-0.065, -0.033], [-0.008, -0.033], [-0.008, -0.055], [-0.02, -0.058], [-0.06, -0.045]]), met); // trigger guard
    add(box(0.006, 0.022, 0.006), blk, 0, -0.038, -0.03, 0.3, 0, 0); // trigger
    add(box(0.004, 0.012, 0.15), met, 0.023, 0.006, -0.05, 0.05, 0, 0); // selector lever (right side)
    add(cyl(0.006, 0.006, 0.03, 8), met, 0.033, 0.026, -0.04, 0, 0, Math.PI / 2); // charging handle
    const mg = []; for (let i = 0; i <= 10; i++) { const t = i / 10; mg.push([-0.172 - 0.075 * Math.pow(t, 1.35), -0.02 - 0.2 * t]); }
    for (let i = 10; i >= 0; i--) { const t = i / 10; mg.push([-0.09 - 0.052 * Math.pow(t, 1.3), -0.02 - 0.19 * t]); }
    mag = new THREE.Group(); mag.position.set(0, 0, 0); g.add(mag);
    mag.add(M(ext(mg, 0.03, 0.003), pl)); for (let i = 1; i < 5; i++) { const t = i / 5; mag.add(M(box(0.032, 0.004, 0.07), pl, 0, -0.02 - 0.195 * t, -0.13 - 0.064 * Math.pow(t, 1.3), -0.25 * t, 0, 0)); }
    add(box(0.046, 0.012, 0.02), met, 0, -0.026, -0.074); // mag catch
    hands = arms(g, mats, new THREE.Vector3(0, -0.035, -0.4), new THREE.Vector3(0, -0.07, 0.04)); muzzle.set(0, 0.012, -0.78);
  } else if (id === 'svd') {
    g.add(M(box(0.04, 0.055, 0.36), gun, 0, 0.01, -0.14)); g.add(M(cyl(0.011, 0.011, 0.55, 8), gun, 0, 0.02, -0.55, Math.PI / 2, 0, 0));
    g.add(M(box(0.05, 0.05, 0.26), wood, 0, 0.0, -0.4)); g.add(M(box(0.04, 0.14, 0.32), wood, 0, -0.03, 0.18, -0.1, 0, 0));
    g.add(M(cyl(0.022, 0.022, 0.28, 10), dark, 0, 0.1, -0.1, Math.PI / 2, 0, 0)); g.add(M(cyl(0.028, 0.022, 0.05, 10), dark, 0, 0.1, -0.26, Math.PI / 2, 0, 0)); g.add(M(box(0.02, 0.04, 0.05), gun, 0, 0.065, -0.1));
    mag = M(box(0.03, 0.1, 0.07), dark, 0, -0.065, -0.1, -0.2, 0, 0); g.add(mag);
    hands = arms(g, mats, new THREE.Vector3(0, -0.03, -0.4), new THREE.Vector3(0, -0.07, 0.04)); muzzle.set(0, 0.02, -0.83);
  }
  let slide = null;
  const scan = id === 'pm' ? 'service_pistol' : id === 'svd' ? 'bolt_action_rifle_7_62' : null;
  if (scan && MODELS[scan]) {
    // replace the blocky gun (keep the procedural arms) with the photoscanned model
    const keep = new Set(); hands.r.traverse((o) => keep.add(o)); if (hands.l) hands.l.traverse((o) => keep.add(o));
    for (const c of [...g.children]) if (!keep.has(c)) g.remove(c);
    const holder = new THREE.Group(); holder.rotation.y = Math.PI / 2;
    for (const p of MODELS[scan].parts) { if (/magazine/.test(p.name || '')) continue; const m = new THREE.Mesh(p.geo, p.mat); m.name = p.name || ''; holder.add(m); if (/slide/.test(m.name)) slide = m; }
    holder.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(holder);
    if (id === 'pm') holder.position.set(-(b.min.x + b.max.x) / 2, 0.045 - b.max.y, -0.2 - b.min.z);
    else { holder.position.set(-(b.min.x + b.max.x) / 2, 0.02, -0.86 - b.min.z); }
    g.add(holder); mag = null;
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });
  return { group: g, muzzle, mag, magHome: mag ? mag.position.clone() : null, hands, slide, slideHome: slide ? slide.position.clone() : null };
}
const POSES = {
  knife: { hip: [0.2, -0.2, -0.36], ads: [0.2, -0.2, -0.36], rot: [0.2, 0.25, -0.35] },
  pm: { hip: [0.16, -0.16, -0.38], ads: [0, -0.052, -0.28], rot: [0, 0.02, 0] },
  toz: { hip: [0.15, -0.16, -0.32], ads: [0, -0.082, -0.18], rot: [0, 0.02, 0] },
  ak: { hip: [0.145, -0.16, -0.3], ads: [0, -0.072, -0.235], rot: [0, 0.07, -0.05] },
  svd: { hip: [0.15, -0.17, -0.28], ads: [0, -0.15, -0.1], rot: [0, 0.02, 0] },
};

export class Weapons {
  constructor(game) {
    this.g = game; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(58, 1, 0.01, 10);
    this.hemi = new THREE.HemisphereLight(0xc8d0d0, 0x302820, 0.8); this.scene.add(this.hemi); this.scene.environment = game.scene.environment; this.scene.environmentIntensity = 0.6;
    { const pm = new THREE.PMREMGenerator(game.renderer); this.roomEnv = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); } // neutral studio reflections for indoors
    this.key = new THREE.DirectionalLight(0xfff0e0, 0.9); this.key.position.set(-0.5, 1, 0.6); this.scene.add(this.key);
    this.flashL = new THREE.PointLight(0xffb060, 0, 3, 2); this.flashL.position.set(0.1, -0.05, -0.6); this.scene.add(this.flashL);
    this.torch = new THREE.SpotLight(0xfff1dc, 0, 4, 0.9, 0.6, 1); this.torch.position.set(0.15, 0, 0.2); this.torch.target.position.set(0, -0.1, -1); this.scene.add(this.torch); this.scene.add(this.torch.target);
    const mats = {
      gun: new THREE.MeshStandardMaterial({ color: 0x45484a, roughness: 0.45, metalness: 0.6, map: MAT.rustDark.map, normalMap: MAT.rustDark.normalMap }),
      dark: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7, metalness: 0.4 }),
      wood: new THREE.MeshStandardMaterial({ color: 0x8a4a28, roughness: 0.5, metalness: 0, map: MAT.woodDark.map, normalMap: MAT.woodDark.normalMap }),
      mag: new THREE.MeshStandardMaterial({ color: 0x5a2a18, roughness: 0.55, metalness: 0.2 }),
      akMetal: new THREE.MeshStandardMaterial({ color: 0x2c2f32, roughness: 0.48, metalness: 0.6 }),
      akWood: new THREE.MeshStandardMaterial({ color: 0x8a4a2c, roughness: 0.45, metalness: 0, map: MAT.woodDark.map }),
      akMag: new THREE.MeshStandardMaterial({ color: 0x5a3328, roughness: 0.5, metalness: 0.05 }),
      blade: new THREE.MeshStandardMaterial({ color: 0xb0b4b8, roughness: 0.22, metalness: 1 }),
      sleeve: new THREE.MeshStandardMaterial({ color: 0x6a6a5a, roughness: 0.9, map: TEXC.camo }),
      glove: new THREE.MeshStandardMaterial({ color: 0x1c1b1a, roughness: 0.75 }),
      cuff: new THREE.MeshStandardMaterial({ color: 0x3a3a30, roughness: 0.9 }),
    };
    this.vm = {}; for (const id of WEAPON_ORDER) { const v = buildViewmodel(id, mats); v.group.visible = false; this.scene.add(v.group); this.vm[id] = v; }
    // muzzle flash sprite in viewmodel space
    const fm = new THREE.MeshBasicMaterial({ map: TEXC.particles, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffc080, toneMapped: false });
    const fg = new THREE.PlaneGeometry(1, 1); const uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (2 + uv.getX(i)) / 4, (3 + uv.getY(i)) / 4);
    this.flashMesh = new THREE.Mesh(fg, fm); this.flashMesh.visible = false; this.scene.add(this.flashMesh);
    this.cur = 'knife'; this.next = null; this.switchT = 0; this.fireT = 0; this.reloadT = 0; this.ads = 0; this.kick = 0; this.swayX = 0; this.swayY = 0; this.meleeT = 0; this.flashT = 0;
    this.spreadAdd = 0; this.burst = 0; this.dryT = 0; this.grenades = []; this.throwT = 0;
    this._d = new THREE.Vector3(); this._v = new THREE.Vector3(); this._u = new THREE.Vector3();
    const gm = new THREE.Mesh(merge([xf(sphere(0.05, 8, 6), 0, 0, 0, 0, 0, 0, 1, 1.2, 1), xf(cyl(0.012, 0.012, 0.04, 6), 0, 0.07, 0)]), MAT.olive); this.nadeProto = modelGroup('stick_grenade') || gm;
    this.vm.knife.group.visible = true;
  }
  get def() { return WEAPONS[this.cur]; }
  get state() { return this.g.S.weap[this.cur]; }
  equip(id, instant = false) {
    const S = this.g.S; if (!S.weap[id] || !S.weap[id].own || this.reloadT > 0 && !instant) return;
    if (id === this.cur && !instant) return;
    if (instant) { this.vm[this.cur].group.visible = false; this.cur = id; this.vm[id].group.visible = true; this.switchT = 0; this.next = null; return; }
    this.next = id; this.switchT = 0.45; Audio.play('cock', { vol: 0.35, rate: 1.2 });
  }
  cycle(dir) {
    const own = WEAPON_ORDER.filter((w) => this.g.S.weap[w] && this.g.S.weap[w].own); const i = own.indexOf(this.cur);
    this.equip(own[(i + dir + own.length) % own.length]);
  }
  bestOwned() { const own = WEAPON_ORDER.filter((w) => this.g.S.weap[w] && this.g.S.weap[w].own); return own[own.length - 1]; }
  reload() {
    const d = this.def; if (d.melee || this.reloadT > 0) return;
    const st = this.state, S = this.g.S; const cap = this.magSize();
    if (st.mag >= cap || (S.ammo[d.ammo] || 0) <= 0) return;
    this.reloadT = d.reload * (st.up >= 2 ? 0.8 : 1); this.reloadDur = this.reloadT; Audio.play(d.rsound, { vol: 0.6 });
  }
  magSize() { const d = this.def; const st = this.state; return d.mag + (st && st.up >= 1 && d.mag > 2 ? Math.round(d.mag * 0.33) : 0); }
  dmgMul() { const st = this.state; return (1 + (st && st.up >= 1 ? 0.15 : 0) + (st && st.up >= 3 ? 0.2 : 0)) * (this.g.player.arts.ember ? 1.15 : 1); }
  update(dt, canFire) {
    const g = this.g, p = g.player, S = g.S;
    // switching
    if (this.next) { this.switchT -= dt; if (this.switchT < 0.22 && this.cur !== this.next) { this.vm[this.cur].group.visible = false; this.cur = this.next; this.vm[this.cur].group.visible = true; } if (this.switchT <= 0) this.next = null; }
    const d = this.def;
    if (canFire) {
      for (let i = 1; i <= 5; i++) if (Input.take('w' + i)) this.equip(WEAPON_ORDER[i - 1]);
      const w = Input.takeWheel(); if (w) this.cycle(w > 0 ? 1 : -1);
      if (Input.take('reload')) this.reload();
      if (Input.take('melee')) this.melee();
      if (Input.take('grenade')) this.throwGrenade();
    }
    // reload progress
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) { const st = this.state; const cap = this.magSize(); const need = cap - st.mag; const take = Math.min(need, S.ammo[d.ammo] || 0); st.mag += take; S.ammo[d.ammo] -= take; g.hud.dirty = true; }
    }
    // ADS
    const wantAds = canFire && Input.aiming() && !d.melee && this.reloadT <= 0 && !p.sprinting && !this.next;
    this.ads += ((wantAds ? 1 : 0) - this.ads) * Math.min(1, dt * (wantAds ? 12 : 14));
    p.zoom = 1 + ((d.zoom || 1) - 1) * this.ads;
    // fire
    this.fireT -= dt; this.meleeT -= dt; this.throwT -= dt;
    if (canFire && Input.fire && this.fireT <= 0 && !this.next && this.reloadT <= 0 && this.throwT <= 0) {
      if (d.melee) this.melee();
      else if (this.state.mag > 0) { if (d.auto || !this.held) this.shoot(); }
      else if (!this.held) { if ((S.ammo[d.ammo] || 0) > 0) this.reload(); else { Audio.play('dry', { vol: 0.5 }); this.fireT = 0.3; } }
      this.held = true;
    }
    if (!Input.fire) { this.held = false; this.burst = 0; }
    this.spreadAdd = Math.max(0, this.spreadAdd - dt * 0.12);
    // grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const n = this.grenades[i]; n.t -= dt; const w = g.area.world;
      n.v.y -= 14 * dt; const sx = n.v.x * dt, sy = n.v.y * dt, sz = n.v.z * dt; const L = Math.hypot(sx, sy, sz);
      if (L > 1e-5) { const h = w.raycast(n.p.x, n.p.y, n.p.z, sx / L, sy / L, sz / L, L + 0.06); if (h) { n.p.set(h.x + h.nx * 0.06, h.y + h.ny * 0.06, h.z + h.nz * 0.06); const vn = n.v.x * h.nx + n.v.y * h.ny + n.v.z * h.nz; n.v.x -= 1.6 * vn * h.nx; n.v.y -= 1.6 * vn * h.ny; n.v.z -= 1.6 * vn * h.nz; n.v.multiplyScalar(0.55); if (Math.abs(vn) > 2) Audio.play('ricochet', { vol: 0.15, rate: 2, pos: n.p }); } else n.p.set(n.p.x + sx, n.p.y + sy, n.p.z + sz); }
      n.mesh.position.copy(n.p); n.mesh.rotation.x += dt * 8;
      if (n.t <= 0) { g.explode(n.p.x, n.p.y, n.p.z, 180, 7.5); g.scene.remove(n.mesh); this.grenades.splice(i, 1); }
    }
  }
  throwGrenade() {
    const S = this.g.S; if ((S.items.grenade || 0) <= 0 || this.throwT > 0) { if ((S.items.grenade || 0) <= 0) this.g.hud.notify('No grenades'); return; }
    S.items.grenade--; this.throwT = 0.7; this.g.hud.dirty = true; Audio.play('whoosh', { vol: 0.5 }); Audio.play('cock', { vol: 0.3, rate: 1.6 });
    const p = this.g.player; const m = this.nadeProto.clone(); this.g.scene.add(m);
    const v = new THREE.Vector3().copy(p.fwd).multiplyScalar(17); v.y += 3.5; v.x += p.vel.x * 0.5; v.z += p.vel.z * 0.5;
    this.grenades.push({ p: p.eye.clone().addScaledVector(p.fwd, 0.5).addScaledVector(p.right, 0.1), v, t: 2.6, mesh: m });
  }
  melee() {
    if (this.meleeT > 0) return; this.meleeT = 0.5; this.swing = 1; Audio.play('whoosh', { vol: 0.55, vary: 0.15 });
    const g = this.g, p = g.player; const dmg = WEAPONS.knife.dmg * (this.cur === 'knife' ? 1 : 0.7) * this.dmgMul();
    setTimeout(() => {
      const hit = g.enemies.meleeHit(p.eye, p.fwd, 2.3, 0.55);
      if (hit) { hit.enemy.hurt(dmg * (hit.head ? 1.6 : 1), p.fwd, hit.head, true); g.fx.impact(hit.x, hit.y, hit.z, -p.fwd.x, -p.fwd.y, -p.fwd.z, hit.enemy.kind === 'shepherd' ? 'corium' : 'flesh'); Audio.play('grunt', { vol: 0.2, rate: 1.6 }); g.hud.hit(hit.head, hit.enemy.dead); p.shake = Math.max(p.shake, 0.25); }
      else { const h = g.area.world.raycast(p.eye.x, p.eye.y, p.eye.z, p.fwd.x, p.fwd.y, p.fwd.z, 2.0); if (h) { g.fx.impact(h.x, h.y, h.z, h.nx, h.ny, h.nz, 'metal'); Audio.play('ricochet', { vol: 0.25, rate: 1.4 }); } }
    }, 120);
  }
  shoot() {
    const g = this.g, p = g.player, d = this.def, st = this.state;
    st.mag--; this.fireT = d.rate; this.kick = 1; this.flashT = 0.05; this.slideT = 1; this.burst++; g.hud.dirty = true;
    Audio.play(d.sound, { vol: d.sound === 'pistol' ? 0.8 : 0.95, vary: 0.06, important: true });
    if (st.mag === 0 && this.cur !== 'toz') Audio.play('dry', { vol: 0.25, delay: 0.1 });
    p.noise = 60;
    // recoil
    const rk = d.recoil * (1 - this.ads * 0.45) * (Input.crouch ? 0.75 : 1);
    p.pitch += rk * (0.8 + Math.random() * 0.4); p.yaw += (Math.random() - 0.5) * rk * 0.8; p.recoilV.y += rk * 0.6; p.shake = Math.max(p.shake, d.sound === 'shotgun' ? 0.5 : d.sound === 'sniper' ? 0.45 : 0.18);
    const moving = Math.hypot(p.vel.x, p.vel.z);
    const spread = (d.spread * (1 - this.ads) + d.ads * this.ads) * (1 + moving * 0.12 + (p.onGround ? 0 : 1.5)) * (Input.crouch ? 0.7 : 1) + this.spreadAdd * (1 - this.ads * 0.7);
    this.spreadAdd = Math.min(0.06, this.spreadAdd + d.recoil * 0.5);
    const n = d.pellets || 1; const e = p.eye; const mul = this.dmgMul();
    const mx = e.x + p.fwd.x * 0.7 + p.right.x * 0.1 * (1 - this.ads), my = e.y + p.fwd.y * 0.7 - 0.08 * (1 - this.ads), mz = e.z + p.fwd.z * 0.7 + p.right.z * 0.1 * (1 - this.ads);
    g.fx.muzzle(mx, my, mz, p.fwd.x, p.fwd.y, p.fwd.z, d.sound === 'shotgun' ? 1.6 : d.sound === 'pistol' ? 0.7 : 1);
    g.muzzleLight(mx, my, mz);
    if (d.sound !== 'shotgun') g.fx.shell(e.x + p.right.x * 0.2, e.y - 0.1, e.z + p.right.z * 0.2, p.right.x * 2.5 + p.fwd.x * 0.3, 2.2, p.right.z * 2.5 + p.fwd.z * 0.3);
    let anyHit = false, kill = false, head = false;
    for (let i = 0; i < n; i++) {
      const dir = this._d.copy(p.fwd);
      const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * spread;
      this._u.set(0, 1, 0).applyQuaternion(p.cam.quaternion);
      dir.addScaledVector(p.right, Math.cos(a) * r).addScaledVector(this._u, Math.sin(a) * r).normalize();
      const wh = g.area.world.raycast(e.x, e.y, e.z, dir.x, dir.y, dir.z, d.range);
      const wt = wh ? wh.t : d.range; const wx = wh ? wh.x : 0, wy = wh ? wh.y : 0, wz = wh ? wh.z : 0, nx = wh ? wh.nx : 0, ny = wh ? wh.ny : 0, nz = wh ? wh.nz : 0, terr = wh ? wh.terrain : false, tag = wh && wh.box ? wh.box.tag : null;
      const eh = g.enemies.raycast(e.x, e.y, e.z, dir.x, dir.y, dir.z, wt);
      if (i === 0 || i === 3) g.fx.tracer(mx, my, mz, dir.x, dir.y, dir.z, eh ? eh.t : wt, d.sound === 'sniper' ? [1, 0.9, 0.7] : [1, 0.72, 0.38]);
      if (eh) {
        const fall = d.pellets ? Math.max(0.35, 1 - eh.t / d.range) : 1;
        const dmg = d.dmg * mul * fall * (eh.head ? (d.sound === 'sniper' ? 3 : 2.3) : eh.limb ? 0.8 : 1);
        eh.enemy.hurt(dmg, dir, eh.head, false); anyHit = true; head = head || eh.head; kill = kill || eh.enemy.dead;
        g.fx.impact(eh.x, eh.y, eh.z, -dir.x, -dir.y, -dir.z, eh.enemy.kind === 'shepherd' ? 'corium' : 'flesh');
        if (eh.enemy.kind !== 'shepherd' && Math.random() < 0.5) { const fh = g.area.world.raycast(eh.x, eh.y, eh.z, dir.x * 0.3, -1, dir.z * 0.3, 3); if (fh) g.fx.bloodSplat(fh.x, fh.y, fh.z); }
      } else if (wh) {
        const metal = tag === 'tree' ? false : !terr && Math.random() < 0.35;
        g.fx.impact(wx, wy, wz, nx, ny, nz, terr ? 'dirt' : metal ? 'metal' : 'concrete');
        if (!terr || g.area.id !== 'outdoor') g.fx.holes.add(wx, wy, wz, nx, ny, nz, d.pellets ? 0.7 : 1);
        if (i === 0 && Math.random() < 0.25) Audio.play('ricochet', { vol: 0.25, pos: { x: wx, y: wy, z: wz }, vary: 0.2 });
      }
    }
    if (anyHit) g.hud.hit(head, kill);
    g.enemies.alertAll(p.pos, d.sound === 'pistol' ? 45 : 80);
  }
  // visual update (per frame)
  updateView(dt, t, lookDX, lookDY, outdoor, sun) {
    const g = this.g, p = g.player, d = this.def, v = this.vm[this.cur]; const pose = POSES[this.cur];
    this.cam.aspect = g.camera.aspect; this.cam.updateProjectionMatrix();
    const scoped = d.scope && this.ads > 0.85;
    v.group.visible = !scoped && !p.dead;
    this.swayX += (-lookDX * 0.0009 - this.swayX) * Math.min(1, dt * 8); this.swayY += (-lookDY * 0.0009 - this.swayY) * Math.min(1, dt * 8);
    this.swayX = Math.max(-0.05, Math.min(0.05, this.swayX)); this.swayY = Math.max(-0.05, Math.min(0.05, this.swayY));
    const a = this.ads; const hx = pose.hip[0] + (pose.ads[0] - pose.hip[0]) * a, hy = pose.hip[1] + (pose.ads[1] - pose.hip[1]) * a, hz = pose.hip[2] + (pose.ads[2] - pose.hip[2]) * a;
    const bob = p.bob, ba = p.bobAmt * (1 - a * 0.85);
    this.kick = Math.max(0, this.kick - dt * (d.sound === 'sniper' ? 4 : 11));
    const k = this.kick * this.kick;
    let x = hx + Math.cos(bob) * 0.012 * ba + this.swayX * (1 - a * 0.7), y = hy - Math.abs(Math.sin(bob)) * 0.014 * ba + this.swayY * (1 - a * 0.7) - p.land * 0.03, z = hz + k * (d.sound === 'shotgun' ? 0.09 : 0.045);
    let rx = pose.rot[0] * (1 - a) + k * (d.sound === 'pistol' ? 0.25 : 0.1), ry = pose.rot[1] * (1 - a), rz = pose.rot[2] * (1 - a);
    // idle breathing
    x += Math.sin(t * 1.1) * 0.002 * (1 - a); y += Math.sin(t * 1.7) * 0.003 * (1 - a * 0.7);
    // sprint pose
    const sp = this.sprintT = (this.sprintT || 0) + ((p.sprinting ? 1 : 0) - (this.sprintT || 0)) * Math.min(1, dt * 8);
    x += sp * 0.03; y -= sp * 0.05; rx -= sp * 0.25; ry += sp * 0.6;
    // switching
    if (this.next) { const s = Math.sin(Math.min(1, (0.45 - this.switchT) / 0.45) * Math.PI); y -= s * 0.25; rx -= s * 0.5; }
    // reload
    if (this.reloadT > 0) { const rt = 1 - this.reloadT / this.reloadDur; const s = Math.sin(rt * Math.PI); y -= s * 0.07; rz += s * 0.6; rx += s * 0.25; if (v.mag) v.mag.position.y = v.magHome.y - Math.sin(Math.min(1, rt * 2) * Math.PI) * 0.18; }
    else if (v.mag) v.mag.position.copy(v.magHome);
    // melee swing
    if (this.swing > 0) { this.swing = Math.max(0, this.swing - dt * 2.8); const s = Math.sin((1 - this.swing) * Math.PI); x -= s * 0.18; z -= s * 0.12; ry += s * 1.0; rz -= s * 0.6; }
    v.group.position.set(x, y, z); v.group.rotation.set(rx, ry, rz);
    // muzzle flash (+ pistol slide cycling)
    if (v.slide) { this.slideT = Math.max(0, (this.slideT || 0) - dt * 14); const st = this.g.S && this.g.S.weap[this.cur]; v.slide.position.copy(v.slideHome); v.slide.position.x -= (this.slideT > 0 ? Math.sin(this.slideT * Math.PI) : 0) * 0.028 + (st && st.mag === 0 ? 0.028 : 0); }
    this.flashT -= dt;
    if (this.flashT > 0 && !d.melee) { this.flashMesh.visible = !scoped; this.flashMesh.position.copy(v.muzzle).applyEuler(v.group.rotation).add(v.group.position); this.flashMesh.rotation.z = Math.random() * 6; const s = d.sound === 'shotgun' ? 0.3 : d.sound === 'pistol' ? 0.13 : 0.2; this.flashMesh.scale.set(s, s, s); this.flashL.intensity = 6; }
    else { this.flashMesh.visible = false; this.flashL.intensity = 0; }
    // lighting to match world
    const loc = g.localLight ?? 0.5; // indoor: follows the lamps around the player (so the gun goes dark when the lights cut out)
    this.hemi.intensity = outdoor ? 1.1 + 0.6 * sun : 0.35 + 1.3 * loc; this.key.intensity = outdoor ? 0.5 + 1.6 * sun : 0.15 + 1.4 * loc;
    this.scene.environment = outdoor ? g.scene.environment : this.roomEnv; this.scene.environmentIntensity = outdoor ? 0.7 : 0.08 + 0.32 * loc;
    this.torch.intensity = p.light ? 3.5 : 0;
    // FOV
    const base = g.fov; g.camera.fov = base / p.zoom; g.camera.updateProjectionMatrix();
    this.cam.fov = 58 - a * 10; this.cam.updateProjectionMatrix();
  }
}
