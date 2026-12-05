import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

function clean(g) {
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  if (!g.index) { const n = g.attributes.position.count; const idx = new (n > 65535 ? Uint32Array : Uint16Array)(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)); }
  g.clearGroups();
  return g;
}
// Box with UVs in meters / ts (texture size in meters)
export function box(w, h, d, ts = 2, ox = 0, oy = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv; const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0] / ts + ox, uv.getY(i) * dims[f][1] / ts + oy); }
  return clean(g);
}
export function cyl(rt, rb, h, seg = 12, ts = 2, open = false) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
  const uv = g.attributes.uv; const circ = Math.PI * (rt + rb);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * circ / ts, uv.getY(i) * h / ts);
  return clean(g);
}
export function sphere(r, ws = 10, hs = 8, ts = 1) {
  const g = new THREE.SphereGeometry(r, ws, hs); const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * r * 6 / ts, uv.getY(i) * r * 3 / ts);
  return clean(g);
}
export function plane(w, h, ts = 2) {
  const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / ts, uv.getY(i) * h / ts);
  return clean(g);
}
export function capsule(r, len, cs = 4, rs = 8) { return clean(new THREE.CapsuleGeometry(r, len, cs, rs)); }
export function torus(R, r, rs = 6, ts = 16, arc = Math.PI * 2) { return clean(new THREE.TorusGeometry(R, r, rs, ts, arc)); }
export function lathe(pts, seg = 24, ts = 4) {
  const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg);
  const uv = g.attributes.uv; const maxR = Math.max(...pts.map((p) => p[0])), H = pts[pts.length - 1][1] - pts[0][1];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * maxR / ts, uv.getY(i) * H / ts);
  return clean(g);
}
// transform a geometry (returns the same geometry, mutated)
export function xf(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
  _m.compose(_p, _q, _s); g.applyMatrix4(_m); return g;
}
export function merge(list) { return list.length === 1 ? list[0] : mergeGeometries(list, false); }

// Batches static geometry by material key and spatial chunk -> few draw calls with per-chunk frustum culling
export class Batch {
  constructor(chunk = 0) { this.chunk = chunk; this.buckets = new Map(); }
  add(g, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    const gg = g.clone(); if (x || y || z || ry || rx || rz || s !== 1) xf(gg, x, y, z, rx, ry, rz, s, s, s);
    this.addRaw(gg, mat, x, z);
  }
  addRaw(g, mat, cx = 0, cz = 0) {
    const ck = this.chunk ? Math.floor(cx / this.chunk) + ',' + Math.floor(cz / this.chunk) : '0';
    const k = mat.uuid + '|' + ck; let b = this.buckets.get(k);
    if (!b) { b = { mat, list: [] }; this.buckets.set(k, b); }
    b.list.push(g);
  }
  build(parent, { shadow = true, receive = true } = {}) {
    const meshes = [];
    for (const b of this.buckets.values()) {
      // merge in slices to keep vertex counts sane
      let cur = [], cnt = 0;
      const flush = () => {
        if (!cur.length) return; const g = merge(cur); g.computeBoundingSphere(); g.computeBoundingBox();
        const m = new THREE.Mesh(g, b.mat); m.castShadow = shadow; m.receiveShadow = receive; m.matrixAutoUpdate = false; m.updateMatrix();
        parent.add(m); meshes.push(m); cur = []; cnt = 0;
      };
      for (const g of b.list) { cur.push(g); cnt += g.attributes.position.count; if (cnt > 60000) flush(); }
      flush();
    }
    this.buckets.clear();
    return meshes;
  }
}
