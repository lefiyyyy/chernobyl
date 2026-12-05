import * as THREE from 'three';
import { TEXC, MAT, U } from '../gfx/materials.js';

// ---------- GPU-billboarded particle system (one draw call per blend mode, zero allocations per frame) ----------
const PVS = `attribute vec3 iPos; attribute vec4 iData; attribute vec4 iCol; attribute vec3 iVel;
varying vec2 vUv; varying vec4 vCol; varying float vFog;
void main(){
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  float s = iData.x, r = iData.y; vec2 p = position.xy;
  vec3 vv = (modelViewMatrix * vec4(iVel, 0.0)).xyz; float sl = length(vv.xy);
  if (sl > 0.001) { vec2 d = vv.xy / sl; vec2 n = vec2(-d.y, d.x); mv.xy += d * p.y * (s + sl) + n * p.x * s; }
  else { float c = cos(r), si = sin(r); mv.xy += mat2(c, si, -si, c) * p * s; }
  gl_Position = projectionMatrix * mv;
  float f = iData.z; vUv = (vec2(mod(f, 4.0), 3.0 - floor(f / 4.0)) + uv) * 0.25; vCol = iCol;
  vFog = 1.0 - exp(-0.004 * -mv.z);
}`;
const PFS = `uniform sampler2D map; uniform float uAdd; uniform vec3 uFogCol; varying vec2 vUv; varying vec4 vCol; varying float vFog;
void main(){ vec4 t = texture2D(map, vUv); float a = t.a * vCol.a; vec3 c = t.rgb * vCol.rgb;
  if (uAdd > 0.5) gl_FragColor = vec4(c * a * (1.0 - vFog), 1.0); else { gl_FragColor = vec4(mix(c, uFogCol, vFog * 0.7), a); }
  if (a < 0.004) discard; }`;

class Particles {
  constructor(max, additive) {
    this.max = max; this.n = 0;
    const g = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.pos = new Float32Array(max * 3); this.dat = new Float32Array(max * 4); this.col = new Float32Array(max * 4); this.vel = new Float32Array(max * 3);
    const mk = (a, n) => { const at = new THREE.InstancedBufferAttribute(a, n); at.setUsage(THREE.DynamicDrawUsage); return at; };
    this.aPos = mk(this.pos, 3); this.aDat = mk(this.dat, 4); this.aCol = mk(this.col, 4); this.aVel = mk(this.vel, 3);
    g.setAttribute('iPos', this.aPos); g.setAttribute('iData', this.aDat); g.setAttribute('iCol', this.aCol); g.setAttribute('iVel', this.aVel);
    g.instanceCount = 0;
    this.u = { map: { value: TEXC.particles }, uAdd: { value: additive ? 1 : 0 }, uFogCol: { value: new THREE.Color(0x777777) } };
    const m = new THREE.ShaderMaterial({ vertexShader: PVS, fragmentShader: PFS, uniforms: this.u, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    if (additive) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor; }
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 20 : 10;
    // particle state (struct of arrays)
    const F = (n) => new Float32Array(max * n);
    this.p = F(3); this.v = F(3); this.life = F(1); this.ml = F(1); this.s0 = F(1); this.s1 = F(1); this.rot = F(1); this.vr = F(1); this.fr = F(1);
    this.c = F(3); this.a0 = F(1); this.a1 = F(1); this.drag = F(1); this.grav = F(1); this.str = F(1); this.fade = F(1);
  }
  spawn(x, y, z, vx, vy, vz, life, s0, s1, frame, r, g, b, a0, a1 = 0, grav = 0, drag = 0, stretch = 0, rot = Math.random() * 6.28, vr = 0) {
    let i = this.n;
    if (i >= this.max) { // recycle oldest-ish: overwrite random
      i = (Math.random() * this.max) | 0;
    } else this.n++;
    const p = this.p, v = this.v, i3 = i * 3;
    p[i3] = x; p[i3 + 1] = y; p[i3 + 2] = z; v[i3] = vx; v[i3 + 1] = vy; v[i3 + 2] = vz;
    this.life[i] = life; this.ml[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.fr[i] = frame; this.c[i3] = r; this.c[i3 + 1] = g; this.c[i3 + 2] = b;
    this.a0[i] = a0; this.a1[i] = a1; this.grav[i] = grav; this.drag[i] = drag; this.str[i] = stretch; this.rot[i] = rot; this.vr[i] = vr;
  }
  update(dt) {
    let n = this.n; const p = this.p, v = this.v;
    for (let i = 0; i < n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { // swap-remove
        n--; this.copy(n, i); i--; continue;
      }
      const i3 = i * 3; const d = Math.max(0, 1 - this.drag[i] * dt);
      v[i3] *= d; v[i3 + 1] = v[i3 + 1] * d - this.grav[i] * dt; v[i3 + 2] *= d;
      p[i3] += v[i3] * dt; p[i3 + 1] += v[i3 + 1] * dt; p[i3 + 2] += v[i3 + 2] * dt;
      this.rot[i] += this.vr[i] * dt;
      const t = 1 - this.life[i] / this.ml[i];
      const i4 = i * 4;
      this.pos[i3] = p[i3]; this.pos[i3 + 1] = p[i3 + 1]; this.pos[i3 + 2] = p[i3 + 2];
      this.dat[i4] = this.s0[i] + (this.s1[i] - this.s0[i]) * t; this.dat[i4 + 1] = this.rot[i]; this.dat[i4 + 2] = this.fr[i];
      const a = this.a0[i] + (this.a1[i] - this.a0[i]) * t;
      this.col[i4] = this.c[i3]; this.col[i4 + 1] = this.c[i3 + 1]; this.col[i4 + 2] = this.c[i3 + 2]; this.col[i4 + 3] = a * Math.min(1, t * 12 + 0.25);
      const st = this.str[i]; this.vel[i3] = v[i3] * st; this.vel[i3 + 1] = v[i3 + 1] * st; this.vel[i3 + 2] = v[i3 + 2] * st;
    }
    this.n = n;
    const g = this.mesh.geometry; g.instanceCount = n;
    if (n) for (const a of [this.aPos, this.aDat, this.aCol, this.aVel]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
  copy(src, dst) {
    if (src === dst) return;
    for (const k of ['life', 'ml', 's0', 's1', 'rot', 'vr', 'fr', 'a0', 'a1', 'drag', 'grav', 'str']) this[k][dst] = this[k][src];
    for (const k of ['p', 'v', 'c']) { const a = this[k]; a[dst * 3] = a[src * 3]; a[dst * 3 + 1] = a[src * 3 + 1]; a[dst * 3 + 2] = a[src * 3 + 2]; }
  }
  clear() { this.n = 0; this.mesh.geometry.instanceCount = 0; }
}

// ---------- decals (lit, instanced ring buffers) ----------
class Decals {
  constructor(parent, frame, max, size, mat) {
    const g = new THREE.PlaneGeometry(1, 1); const uv = g.attributes.uv;
    const cx = frame % 4, cy = 3 - Math.floor(frame / 4);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + uv.getX(i)) / 4, (cy + uv.getY(i)) / 4);
    this.mesh = new THREE.InstancedMesh(g, mat, max); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    this.max = max; this.i = 0; this.size = size; parent.add(this.mesh);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.z = new THREE.Vector3(0, 0, 1); this.n = new THREE.Vector3(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.q2 = new THREE.Quaternion();
  }
  add(x, y, z, nx, ny, nz, s = 1) {
    this.n.set(nx, ny, nz).normalize(); this.q.setFromUnitVectors(this.z, this.n);
    this.q2.setFromAxisAngle(this.z, Math.random() * 6.28); this.q.multiply(this.q2);
    const sz = this.size * s * (0.7 + Math.random() * 0.6); this.s.set(sz, sz, sz);
    this.p.set(x + this.n.x * 0.012, y + this.n.y * 0.012, z + this.n.z * 0.012);
    this.m.compose(this.p, this.q, this.s); this.mesh.setMatrixAt(this.i, this.m); this.mesh.instanceMatrix.needsUpdate = true;
    this.i = (this.i + 1) % this.max; this.mesh.count = Math.min(this.max, this.mesh.count + 1);
  }
  clear() { this.mesh.count = 0; this.i = 0; }
}

// ---------- god-ray shafts ----------
const SHAFT_VS = `varying vec3 vP; varying vec3 vN; varying vec3 vW; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const SHAFT_FS = `uniform vec3 uCol; uniform float uTime, uInt, uH; varying vec3 vP; varying vec3 vN; varying vec3 vW;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){ vec3 V = normalize(cameraPosition - vW); float edge = pow(abs(dot(V, normalize(vN))), 1.6);
  float y = clamp(vP.y / uH + 0.5, 0.0, 1.0);
  float stripes = 0.55 + 0.45 * n(vec2(atan(vP.z, vP.x) * 6.0, uTime * 0.15)) * n(vec2(vW.y * 0.2 - uTime * 0.2, atan(vP.z, vP.x) * 3.0));
  float dist = length(cameraPosition - vW); float near = smoothstep(0.5, 4.0, dist);
  float a = edge * stripes * smoothstep(0.0, 0.35, y) * (0.35 + 0.65 * y) * uInt * near;
  gl_FragColor = vec4(uCol * a, 1.0); }`;
export function makeShaft(s) {
  const g = new THREE.CylinderGeometry(s.r * 0.8, s.r * 1.25, s.h, 20, 1, true);
  const m = new THREE.ShaderMaterial({ vertexShader: SHAFT_VS, fragmentShader: SHAFT_FS, uniforms: { uCol: { value: new THREE.Color(s.col || 0xcfe0dc) }, uTime: U.time, uInt: { value: s.int || 0.22 }, uH: { value: s.h } }, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor;
  const mesh = new THREE.Mesh(g, m); mesh.position.set(s.x, s.y - s.h / 2, s.z); mesh.renderOrder = 30; mesh.rotation.z = s.tilt || 0.12; mesh.name = 'shaft';
  return mesh;
}

// ---------- rain & dust motes (camera-following, wrapped in shader: zero CPU) ----------
const RAIN_VS = `uniform float uTime; uniform vec3 uCam; attribute float aSeed; varying float vA;
void main(){ vec3 p = position; float sp = 14.0 + aSeed * 6.0; p.y = mod(p.y - uTime * sp, 24.0) - 12.0; p.x = mod(p.x - uCam.x + 20.0, 40.0) - 20.0 + uCam.x; p.z = mod(p.z - uCam.z + 20.0, 40.0) - 20.0 + uCam.z; p.y += uCam.y;
  if (gl_VertexID % 2 == 1) { p.y += 0.55; p.x += 0.06; }
  vA = 0.16 * smoothstep(20.0, 4.0, length(p.xz - uCam.xz)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
const RAIN_FS = `uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol, vA); }`;
const MOTE_VS = `uniform float uTime; uniform vec3 uCam; uniform float uSize; attribute float aSeed; varying float vA;
void main(){ vec3 p = position + vec3(sin(uTime * 0.21 + aSeed * 40.0), sin(uTime * 0.13 + aSeed * 17.0) * 0.6 - uTime * 0.03, cos(uTime * 0.17 + aSeed * 23.0)) * 0.6;
  p = mod(p - uCam + 8.0, 16.0) - 8.0 + uCam; vec4 mv = viewMatrix * vec4(p, 1.0);
  vA = smoothstep(8.0, 2.0, length(mv.xyz)) * smoothstep(0.2, 0.8, length(mv.xyz)) * (0.5 + 0.5 * sin(uTime * 2.0 + aSeed * 60.0));
  gl_PointSize = uSize * (0.6 + aSeed) / -mv.z; gl_Position = projectionMatrix * mv; }`;
const MOTE_FS = `uniform vec3 uCol; varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float d = 1.0 - smoothstep(0.1, 0.5, length(c)); gl_FragColor = vec4(uCol * d * vA, 1.0); }`;

export class FX {
  constructor(scene, q) {
    this.scene = scene; this.q = q;
    this.add = new Particles(q.particles, true); this.alpha = new Particles(q.particles, false);
    scene.add(this.add.mesh); scene.add(this.alpha.mesh);
    this.decalGroup = new THREE.Group(); scene.add(this.decalGroup);
    const dm = (opts) => new THREE.MeshStandardMaterial(Object.assign({ map: TEXC.particles, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: 0.6, metalness: 0 }, opts));
    this.holes = new Decals(this.decalGroup, 6, 96, 0.16, dm({ color: 0x9a9a9a }));
    this.blood = new Decals(this.decalGroup, 5, 64, 0.9, dm({ color: 0x8a1010, roughness: 0.25 }));
    this.scorch = new Decals(this.decalGroup, 7, 16, 3.2, dm({ color: 0x222222 }));
    // shells
    this.shellMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.006, 0.006, 0.03, 6), MAT.gold, 32); this.shellMesh.count = 0; this.shellMesh.frustumCulled = false;
    scene.add(this.shellMesh); this.shells = []; this.shellI = 0;
    // rain
    const N = q.rain; const rp = new Float32Array(N * 6), rs = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { const x = Math.random() * 40 - 20, y = Math.random() * 24 - 12, z = Math.random() * 40 - 20, s = Math.random(); rp.set([x, y, z, x, y, z], i * 6); rs[i * 2] = rs[i * 2 + 1] = s; }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('aSeed', new THREE.BufferAttribute(rs, 1));
    this.rainU = { uTime: U.time, uCam: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color(0xaab4b8) } };
    this.rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({ vertexShader: RAIN_VS, fragmentShader: RAIN_FS, uniforms: this.rainU, transparent: true, depthWrite: false }));
    this.rain.frustumCulled = false; this.rain.visible = false; scene.add(this.rain);
    const M = 500; const mp = new Float32Array(M * 3), ms = new Float32Array(M);
    for (let i = 0; i < M; i++) { mp.set([Math.random() * 16 - 8, Math.random() * 16 - 8, Math.random() * 16 - 8], i * 3); ms[i] = Math.random(); }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3)); mg.setAttribute('aSeed', new THREE.BufferAttribute(ms, 1));
    this.moteU = { uTime: U.time, uCam: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color(0x6a6458) }, uSize: { value: 26 * (q.dpr || 1) } };
    const mm = new THREE.ShaderMaterial({ vertexShader: MOTE_VS, fragmentShader: MOTE_FS, uniforms: this.moteU, transparent: true, depthWrite: false }); mm.blending = THREE.CustomBlending; mm.blendSrc = THREE.OneFactor; mm.blendDst = THREE.OneFactor;
    this.motes = new THREE.Points(mg, mm); this.motes.frustumCulled = false; scene.add(this.motes);
    this.fires = []; this.sparkSrc = []; this.sparkT = 0; this.fireAcc = 0; this.shake = 0; this.onSpark = null;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
  }
  setFogColor(c) { this.alpha.u.uFogCol.value.copy(c); }
  // ----- effect presets -----
  muzzle(x, y, z, dx, dy, dz, big = 1) {
    const A = this.add;
    A.spawn(x, y, z, 0, 0, 0, 0.05, 0.25 * big, 0.45 * big, 2, 1.0, 0.75, 0.4, 1.4, 0);
    for (let i = 0; i < 3; i++) A.spawn(x, y, z, dx * (6 + i * 4), dy * (6 + i * 4), dz * (6 + i * 4), 0.05, 0.12 * big, 0.2 * big, 3, 1.0, 0.6, 0.25, 1, 0, 0, 0, 0.004);
    this.alpha.spawn(x + dx * 0.2, y + dy * 0.2, z + dz * 0.2, dx * 1.5, dy * 1.5 + 0.3, dz * 1.5, 0.7, 0.15, 0.7, 1, 0.55, 0.53, 0.5, 0.25, 0, -0.2, 2);
  }
  tracer(x, y, z, dx, dy, dz, dist, col = [1, 0.75, 0.4]) {
    const sp = 380; const life = Math.min(0.5, dist / sp);
    if (life < 0.02) return;
    this.add.spawn(x + dx * 1.2, y + dy * 1.2, z + dz * 1.2, dx * sp, dy * sp, dz * sp, life, 0.03, 0.03, 3, col[0], col[1], col[2], 2.2, 2.2, 0, 0, 0.008);
  }
  impact(x, y, z, nx, ny, nz, kind = 'concrete') {
    const A = this.add, B = this.alpha;
    if (kind === 'flesh') {
      for (let i = 0; i < 8; i++) B.spawn(x, y, z, nx * 1.5 + (Math.random() - 0.5) * 3, ny * 1.5 + Math.random() * 2.5, nz * 1.5 + (Math.random() - 0.5) * 3, 0.45 + Math.random() * 0.3, 0.06, 0.22, 5, 0.5, 0.03, 0.02, 0.95, 0, 9, 1.5);
      B.spawn(x, y, z, 0, 0.3, 0, 0.5, 0.15, 0.55, 5, 0.4, 0.02, 0.02, 0.7, 0, 0, 1);
      return;
    }
    if (kind === 'corium') { for (let i = 0; i < 10; i++) A.spawn(x, y, z, nx * 3 + (Math.random() - 0.5) * 5, ny * 3 + Math.random() * 4, nz * 3 + (Math.random() - 0.5) * 5, 0.6, 0.05, 0.02, 0, 1, 0.5, 0.15, 2, 0, 9, 0.5, 0.02); return; }
    const metal = kind === 'metal';
    for (let i = 0; i < (metal ? 9 : 4); i++) A.spawn(x, y, z, nx * 3 + (Math.random() - 0.5) * 6, ny * 3 + Math.random() * 4, nz * 3 + (Math.random() - 0.5) * 6, 0.18 + Math.random() * 0.25, 0.025, 0.01, 0, 1, 0.7, 0.35, 2.4, 0, 9.8, 0.5, 0.012);
    B.spawn(x, y, z, nx * 0.8, ny * 0.8 + 0.2, nz * 0.8, 0.9, 0.12, 0.6, 4, 0.5, 0.48, 0.44, 0.5, 0, -0.1, 2.5);
    for (let i = 0; i < 4; i++) B.spawn(x, y, z, nx * 2 + (Math.random() - 0.5) * 3, ny * 2 + Math.random() * 3, nz * 2 + (Math.random() - 0.5) * 3, 0.6, 0.04, 0.03, 8, 0.35, 0.33, 0.3, 1, 1, 9.8, 0.5);
  }
  bloodSplat(x, y, z) { this.blood.add(x, y + 0.02, z, 0, 1, 0, 1); }
  explosion(x, y, z, s = 1) {
    const A = this.add, B = this.alpha;
    A.spawn(x, y + 0.5, z, 0, 0, 0, 0.18, 2 * s, 7 * s, 2, 1, 0.75, 0.45, 2.2, 0);
    for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, e = Math.random() * 1.2, sp = 6 + Math.random() * 10; A.spawn(x, y + 0.5, z, Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + 2, Math.sin(a) * Math.cos(e) * sp, 0.35 + Math.random() * 0.3, 1.2 * s, 2.6 * s, 3, 1, 0.45, 0.12, 1.6, 0, 3, 3); }
    for (let i = 0; i < 26; i++) A.spawn(x, y + 0.5, z, (Math.random() - 0.5) * 34, Math.random() * 18, (Math.random() - 0.5) * 34, 0.5 + Math.random() * 0.8, 0.05, 0.02, 0, 1, 0.75, 0.35, 2.4, 0, 12, 0.6, 0.015);
    for (let i = 0; i < 16; i++) B.spawn(x + (Math.random() - 0.5) * 2, y + Math.random() * 2, z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 5, 1 + Math.random() * 4, (Math.random() - 0.5) * 5, 2.5 + Math.random() * 2, 1.5 * s, 6 * s, 1, 0.16, 0.15, 0.14, 0.85, 0, -0.4, 1.4);
    for (let i = 0; i < 12; i++) B.spawn(x, y + 0.4, z, (Math.random() - 0.5) * 16, 4 + Math.random() * 10, (Math.random() - 0.5) * 16, 1.2, 0.08, 0.08, 8, 0.2, 0.18, 0.16, 1, 1, 14, 0.2);
    this.scorch.add(x, y + 0.03, z, 0, 1, 0, s);
  }
  sparksBurst(x, y, z, n = 26) {
    const A = this.add;
    A.spawn(x, y, z, 0, 0, 0, 0.12, 0.6, 2.4, 10, 0.6, 0.8, 1.0, 2.5, 0);
    for (let i = 0; i < n; i++) A.spawn(x, y, z, (Math.random() - 0.5) * 7, Math.random() * 4 - 1, (Math.random() - 0.5) * 7, 0.6 + Math.random() * 1.0, 0.035, 0.01, 0, 1, 0.82, 0.5, 2.6, 0.2, 9.8, 0.4, 0.02);
  }
  glowPulse(x, y, z, size, r, g, b, life = 0.6) { this.add.spawn(x, y, z, 0, 0, 0, life, size * 0.6, size, 9, r, g, b, 1.2, 0); }
  shell(x, y, z, vx, vy, vz) {
    const s = this.shells[this.shellI] || (this.shells[this.shellI] = { p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), t: 0, fy: 0 });
    s.p.set(x, y, z); s.v.set(vx, vy, vz); s.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); s.t = 2.5; s.fy = y - 1.4;
    this.shellI = (this.shellI + 1) % 32; this.shellMesh.count = Math.min(32, this.shellMesh.count + 1);
  }
  addFire(x, y, z, s = 1) { this.fires.push({ x, y, z, s }); }
  clearArea() { this.fires.length = 0; this.sparkSrc.length = 0; this.add.clear(); this.alpha.clear(); this.holes.clear(); this.blood.clear(); this.scorch.clear(); }
  update(dt, cam, outdoor, storm) {
    // fires
    this.fireAcc += dt;
    while (this.fireAcc > 0.045) {
      this.fireAcc -= 0.045;
      for (const f of this.fires) {
        if (Math.abs(f.x - cam.x) > 60 || Math.abs(f.z - cam.z) > 60) continue;
        const s = f.s; this.add.spawn(f.x + (Math.random() - 0.5) * 0.4 * s, f.y, f.z + (Math.random() - 0.5) * 0.4 * s, 0, 1.2 + Math.random(), 0, 0.5 + Math.random() * 0.3, 0.5 * s, 0.1, 3, 1, 0.42, 0.12, 1.3, 0, -0.5, 0.5);
        if (Math.random() < 0.3) this.alpha.spawn(f.x, f.y + 0.8 * s, f.z, (Math.random() - 0.5) * 0.3, 0.8, (Math.random() - 0.5) * 0.3, 3, 0.4 * s, 1.8 * s, 1, 0.12, 0.11, 0.1, 0.35, 0, -0.05, 0.2);
        if (Math.random() < 0.15) this.add.spawn(f.x, f.y + 0.3, f.z, (Math.random() - 0.5) * 0.6, 1.5 + Math.random() * 1.5, (Math.random() - 0.5) * 0.6, 1.5, 0.02, 0.01, 0, 1, 0.6, 0.2, 2, 0, -0.3, 0.3);
      }
    }
    // transformer sparks
    this.sparkT -= dt;
    if (this.sparkT < 0 && this.sparkSrc.length) {
      this.sparkT = 0.8 + Math.random() * 2.2;
      let best = null, bd = 1e9; for (const s of this.sparkSrc) { const d = (s.x - cam.x) ** 2 + (s.z - cam.z) ** 2 + Math.random() * 400; if (d < bd) { bd = d; best = s; } }
      if (best && bd < 3600) { this.sparksBurst(best.x, best.y, best.z, 22); this.onSpark && this.onSpark(best); }
    }
    this.add.update(dt); this.alpha.update(dt);
    // shells
    let any = false;
    for (let i = 0; i < this.shells.length; i++) {
      const s = this.shells[i]; if (s.t <= 0) continue; any = true; s.t -= dt;
      s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); s.r.x += dt * 14; s.r.z += dt * 9;
      if (s.p.y < s.fy) { s.p.y = s.fy; s.v.y *= -0.35; s.v.x *= 0.5; s.v.z *= 0.5; }
      this._e.set(s.r.x, s.r.y, s.r.z); this._q.setFromEuler(this._e); this._s.setScalar(s.t > 0 ? 1 : 0); this._m.compose(s.p, this._q, this._s); this.shellMesh.setMatrixAt(i, this._m);
    }
    if (any) this.shellMesh.instanceMatrix.needsUpdate = true;
    this.rain.visible = outdoor && storm > 0.1; this.rainU.uCam.value.copy(cam);
    this.motes.visible = !outdoor || storm < 0.1; this.moteU.uCam.value.copy(cam);
    this.moteU.uCol.value.setHex(outdoor ? 0x3a3a34 : 0x6a6458);
  }
}
