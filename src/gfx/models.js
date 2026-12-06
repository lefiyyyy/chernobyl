import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// Photoscanned CC0 props (Poly Haven), pre-optimised: meshopt geometry + WebP textures.
// Each model is flattened to a list of {geo, mat} parts in model space so it can be instanced.
export const MODELS = {};
const LIST = ['service_pistol', 'bolt_action_rifle_7_62', 'stick_grenade', 'old_gas_mask', 'old_gas_mask_lod', 'exterior_aircon_unit', 'wooden_military_crate',
  'ammo_box', 'metal_jerrycan_green', 'Barrel_01', 'metal_office_desk', 'old_bed_frame', 'drawer_cabinet', 'SchoolChair_01', 'SchoolDesk_01', 'wheelchair_01',
  'medical_box', 'mounted_fluorescent_lights', 'caged_hanging_light', 'Television_01', 'trashbag', 'cardboard_box_01', 'russian_food_cans_01', 'power_box_01',
  'rubber_boots', 'cement_bag', 'old_tyre', 'portable_searchlight'];

const KEEP = { service_pistol: /_a$|magazine_loaded/, exterior_aircon_unit: /rusted/, rubber_boots: /dirt/ };
const RECENTER = { exterior_aircon_unit: true, rubber_boots: true };
function toFloat(geo) {
  for (const k of Object.keys(geo.attributes)) {
    const a = geo.attributes[k]; if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute && !a.normalized) continue;
    const n = a.count, s = a.itemSize, arr = new Float32Array(n * s);
    for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) arr[i * s + c] = a.getComponent(i, c);
    geo.setAttribute(k, new THREE.BufferAttribute(arr, s));
  }
  return geo;
}
export async function loadModels(q, onProgress) {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  let done = 0;
  await Promise.all(LIST.map(async (n) => {
    try {
      const gltf = await loader.loadAsync('models/' + n + '.glb'); gltf.scene.updateMatrixWorld(true);
      const parts = [];
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        const geo = toFloat(o.geometry.clone()); geo.applyMatrix4(o.matrixWorld); if (!geo.attributes.normal) geo.computeVertexNormals();
        for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
        const m = o.material;
        for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap]) if (t) t.anisotropy = Math.max(1, q.aniso || 1);
        m.envMapIntensity = 0.8; if (m.aoMap) m.aoMap = null; // no uv2 in instanced use
        if (KEEP[n] && !KEEP[n].test(o.name)) return;
        parts.push({ geo, mat: m, name: o.name });
      });
      if (RECENTER[n]) { const b = new THREE.Box3(); for (const p of parts) { p.geo.computeBoundingBox(); b.union(p.geo.boundingBox); } const c = b.getCenter(new THREE.Vector3()); for (const p of parts) p.geo.translate(-c.x, 0, -c.z); }
      const box = new THREE.Box3(); for (const p of parts) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); }
      MODELS[n] = { parts, box };
    } catch (e) { console.warn('model failed', n, e); }
    onProgress && onProgress(++done / LIST.length);
  }));
}
export const has = (n) => !!MODELS[n];

// Collects placements and emits one InstancedMesh per model part at build().
// small or ceiling-mounted props: their shadows are invisible in practice but cost a full extra pass per shadowed light
const NO_SHADOW = new Set(['old_gas_mask_lod', 'mounted_fluorescent_lights', 'caged_hanging_light', 'rubber_boots', 'russian_food_cans_01', 'bolt_action_rifle_7_62', 'stick_grenade', 'ammo_box', 'service_pistol']);
export class Placer {
  constructor() { this.list = new Map(); }
  add(name, x, y, z, ry = 0, s = 1, rx = 0, rz = 0) {
    if (!MODELS[name]) return false;
    let a = this.list.get(name); if (!a) this.list.set(name, (a = []));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));
    a.push(m); return true;
  }
  addMatrix(name, m) { if (!MODELS[name]) return false; let a = this.list.get(name); if (!a) this.list.set(name, (a = [])); a.push(m); return true; }
  // cell > 0 splits each model's instances into spatial cells so frustum culling can drop the ones out of view
  // (one instanced mesh spanning a whole level is never culled)
  build(parent, { shadow = true, receive = true, cell = 0 } = {}) {
    const out = [];
    for (const [name, all] of this.list) {
      const groups = new Map();
      for (const m of all) { const k = cell && all.length > 3 ? Math.floor(m.elements[12] / cell) + ',' + Math.floor(m.elements[14] / cell) : '0'; let a = groups.get(k); if (!a) groups.set(k, (a = [])); a.push(m); }
      for (const mats of groups.values()) for (const p of MODELS[name].parts) {
        const im = new THREE.InstancedMesh(p.geo, p.mat, mats.length);
        mats.forEach((m, i) => im.setMatrixAt(i, m));
        im.castShadow = shadow && !NO_SHADOW.has(name); im.receiveShadow = receive; im.computeBoundingSphere(); im.name = 'm_' + name;
        parent.add(im); out.push(im);
      }
    }
    this.list.clear(); return out;
  }
}
// A plain (non-instanced) clone, for viewmodels and one-off dynamic objects.
export function modelGroup(name, matOverride) {
  const M = MODELS[name]; if (!M) return null; const g = new THREE.Group();
  for (const p of M.parts) { const mesh = new THREE.Mesh(p.geo, matOverride ? matOverride(p.mat) : p.mat); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); }
  return g;
}
