import * as THREE from 'three';
import { HALF, ROADS, FLAT, WATER, POI } from './mapdata.js';
import { TEX, TEXC, U } from '../gfx/materials.js';

// ---- value noise ----
function hash(x, z) { let h = x * 374761393 + z * 668265263; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z, o = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += vnoise(x * f, z * f) * a; f *= 2.03; a *= 0.5; } return s; }

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0; t = Math.max(0, Math.min(1, t));
  const x = ax + dx * t - px, z = az + dz * t - pz; return Math.sqrt(x * x + z * z);
}
function rawHeight(x, z) {
  let h = (fbm(x * 0.0045 + 10, z * 0.0045 - 3) - 0.5) * 9 + (fbm(x * 0.03, z * 0.03, 2) - 0.5) * 1.0;
  // flatten building zones
  let flat = 0;
  for (const f of FLAT) {
    const dx = Math.max(f.x0 - x, 0, x - f.x1), dz = Math.max(f.z0 - z, 0, z - f.z1); const d = Math.hypot(dx, dz);
    flat = Math.max(flat, 1 - Math.min(1, d / 40));
  }
  for (const [w, pts] of ROADS) for (let i = 0; i < pts.length - 1; i++) {
    const d = segDist(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]); flat = Math.max(flat, 1 - Math.min(1, Math.max(0, d - w * 0.5) / 22));
  }
  flat = flat * flat * (3 - 2 * flat);
  h *= 1 - flat;
  // water basins
  for (const wb of WATER) {
    const dx = Math.max(wb.x0 - x, 0, x - wb.x1), dz = Math.max(wb.z0 - z, 0, z - wb.z1); const d = Math.hypot(dx, dz);
    const inside = d === 0 ? Math.min(x - wb.x0, wb.x1 - x, z - wb.z0, wb.z1 - z) : -d;
    const k = Math.max(0, Math.min(1, (inside + 18) / 30));
    h = h * (1 - k) + (-4.5) * k;
  }
  return h;
}

export class Terrain {
  constructor(q) {
    this.q = q;
    this.N = q.terrainRes; // vertices per side
    this.step = (HALF * 2) / (this.N - 1);
    const N = this.N; this.h = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.h[j * N + i] = rawHeight(-HALF + i * this.step, -HALF + j * this.step);
    this.heightAt = this.heightAt.bind(this);
    this._buildMasks();
    this._buildMesh();
    this._buildHeightTex();
  }
  heightAt(x, z) {
    const N = this.N; let fx = (x + HALF) / this.step, fz = (z + HALF) / this.step;
    if (fx < 0) fx = 0; if (fz < 0) fz = 0; if (fx > N - 1.001) fx = N - 1.001; if (fz > N - 1.001) fz = N - 1.001;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, h = this.h;
    const a = h[j * N + i], b = h[j * N + i + 1], c = h[(j + 1) * N + i], d = h[(j + 1) * N + i + 1];
    // match PlaneGeometry triangulation (a,c,b) / (c,d,b)
    if (u + v <= 1) return a + (b - a) * u + (c - a) * v;
    return d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  _buildMasks() {
    const S = 1024, px = S / (HALF * 2); this.maskSize = S;
    const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    const tx = (x) => (x + HALF) * px;
    // G: forest floor (noise blobs) ; B: red forest
    const img = g.getImageData(0, 0, S, S); const d = img.data;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = i / px - HALF, z = j / px - HALF; const k = (j * S + i) * 4;
      const f = fbm(x * 0.012 + 3, z * 0.012 + 7, 3);
      d[k + 1] = Math.max(0, Math.min(255, (f - 0.42) * 900));
      const rd = Math.hypot(x - POI.redForest.x, z - POI.redForest.z) / POI.redForest.r;
      d[k + 2] = Math.max(0, Math.min(255, (1.15 - rd) * 300 * (0.7 + 0.6 * fbm(x * 0.03, z * 0.03, 2))));
    }
    g.putImageData(img, 0, 0);
    // R: roads (additive red channel)
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [w, pts] of ROADS) {
      g.strokeStyle = w <= 4 ? 'rgb(120,0,0)' : 'rgb(255,0,0)'; g.lineWidth = w * px;
      g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(tx(x), tx(z)) : g.moveTo(tx(x), tx(z)))); g.stroke();
    }
    // plaza areas
    g.fillStyle = 'rgb(255,0,0)';
    const plaza = (x0, z0, x1, z1) => g.fillRect(tx(x0), tx(z0), (x1 - x0) * px, (z1 - z0) * px);
    plaza(-300, -470, -225, -428); plaza(60, 70, 480, 100); plaza(110, 96, 200, 112);
    g.globalCompositeOperation = 'source-over';
    this.maskCanvas = c;
    this.maskData = g.getImageData(0, 0, S, S).data;
    this.maskTex = new THREE.CanvasTexture(c); this.maskTex.colorSpace = THREE.NoColorSpace; this.maskTex.flipY = false;
    this.maskTex.wrapS = this.maskTex.wrapT = THREE.ClampToEdgeWrapping;
  }
  mask(x, z) { // returns [road, forest, red] 0..1
    const S = this.maskSize, px = S / (HALF * 2); const i = Math.max(0, Math.min(S - 1, ((x + HALF) * px) | 0)), j = Math.max(0, Math.min(S - 1, ((z + HALF) * px) | 0));
    const k = (j * S + i) * 4, d = this.maskData; return [d[k] / 255, d[k + 1] / 255, d[k + 2] / 255];
  }
  _buildHeightTex() {
    this.hTex = new THREE.DataTexture(this.h, this.N, this.N, THREE.RedFormat, THREE.FloatType);
    this.hTex.minFilter = this.hTex.magFilter = THREE.NearestFilter; this.hTex.needsUpdate = true;
  }
  _buildMesh() {
    const N = this.N;
    const geo = new THREE.PlaneGeometry(HALF * 2, HALF * 2, N - 1, N - 1);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    // PlaneGeometry rotated: vertex order rows along +z after rotation
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k), z = pos.getZ(k);
      const i = Math.round((x + HALF) / this.step), j = Math.round((z + HALF) / this.step);
      pos.setY(k, this.h[j * N + i]);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ map: TEX.wgrass.map, normalMap: TEX.wgrass.normal, roughness: 1, metalness: 0, envMapIntensity: 0.5 });
    const T = TEX;
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, {
        tGrassA: { value: T.wgrass.map }, tGrassB: { value: T.sgrass.map }, tForest: { value: T.forest.map }, tMud: { value: T.mud.map }, tAsph: { value: T.asphalt.map },
        nGrass: { value: T.wgrass.normal }, nForest: { value: T.forest.normal }, nAsph: { value: T.asphalt.normal }, tMask: { value: this.maskTex },
      });
      s.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + s.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vWP = (modelMatrix * vec4(transformed,1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);`);
      s.fragmentShader = `uniform sampler2D tGrassA, tGrassB, tForest, tMud, tAsph, nGrass, nForest, nAsph, tMask; varying vec3 vWP; varying vec3 vWN;
        float tn(vec2 p){ return fract(sin(dot(floor(p), vec2(12.9898,78.233))) * 43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(tn(i),tn(i+vec2(1,0)),f.x), mix(tn(i+vec2(0,1)),tn(i+vec2(1,1)),f.x), f.y); }
        vec4 msk; float wA, wF, wM, wR, wRed;
        ` + s.fragmentShader
        .replace('#include <map_fragment>', `
          vec2 uvm = vWP.xz / ${(HALF * 2).toFixed(1)} + 0.5; msk = texture2D(tMask, uvm);
          vec2 p1 = vWP.xz / 4.0, p2 = vWP.xz / 13.7 + vec2(0.37, 0.71);
          float n1 = vn(vWP.xz * 0.05), n2 = vn(vWP.xz * 0.21 + 5.0);
          vec3 ga = mix(texture2D(tGrassA, p1).rgb, texture2D(tGrassA, p2).rgb, 0.45);
          vec3 gb = mix(texture2D(tGrassB, p1 * 1.3).rgb, texture2D(tGrassB, p2).rgb, 0.4) * 1.25;
          vec3 base = mix(ga * vec3(0.5, 0.52, 0.36), gb * vec3(0.62, 0.78, 0.45), smoothstep(0.3, 0.72, n1)); base *= 0.78 + 0.34 * n2;
          vec3 fo = texture2D(tForest, p1 * 0.9).rgb; vec3 md = texture2D(tMud, p1 * 0.8).rgb;
          vec3 as = mix(texture2D(tAsph, vWP.xz / 5.0).rgb, texture2D(tAsph, vWP.xz / 17.0).rgb, 0.4);
          wF = smoothstep(0.15, 0.7, msk.g + (n2 - 0.5) * 0.4);
          wM = smoothstep(0.62, 0.8, n1 * 0.7 + n2 * 0.5) * (1.0 - msk.r);
          float crack = smoothstep(0.55, 0.9, vn(vWP.xz * 0.7));
          wA = smoothstep(0.25, 0.6, msk.r - crack * 0.25 + (n2 - 0.5) * 0.25);
          wRed = msk.b;
          vec3 col = mix(base, fo, wF); col = mix(col, md, wM * 0.8);
          col = mix(col, col * vec3(1.25, 0.72, 0.5), wRed * 0.85);
          col = mix(col, as, wA);
          diffuseColor.rgb *= col;`)
        .replace('#include <normal_fragment_maps>', `
          { vec3 tnA = texture2D(nGrass, vWP.xz / 4.0).xyz * 2.0 - 1.0; vec3 tnF = texture2D(nForest, vWP.xz / 3.6).xyz * 2.0 - 1.0; vec3 tnS = texture2D(nAsph, vWP.xz / 5.0).xyz * 2.0 - 1.0;
            vec3 tnn = normalize(mix(mix(tnA, tnF, wF), tnS, wA)); tnn.xy *= 1.2;
            vec3 wn = normalize(vWN); vec3 T = normalize(vec3(1.0,0.0,0.0) - wn * wn.x); vec3 B = normalize(cross(T, wn));
            vec3 pw = normalize(T * tnn.x + B * tnn.y + wn * tnn.z);
            normal = normalize((viewMatrix * vec4(pw, 0.0)).xyz); }`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(0.97, 0.88, wA) - wM * 0.25;`);
    };
    mat.customProgramCacheKey = () => 'terrain';
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.receiveShadow = true; this.mesh.castShadow = false; this.mesh.name = 'terrain';
    this.mesh.matrixAutoUpdate = false; this.mesh.updateMatrix();
  }
  // GPU grass field that follows the camera: zero CPU cost per frame
  makeGrass() {
    const q = this.q; const G = q.grassGrid; const spacing = q.grassSpacing; const size = G * spacing;
    const blade = new THREE.BufferGeometry(); const P = [], N = [], UV = [], I = [];
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI / 3, c = Math.cos(a) * 0.55, s = Math.sin(a) * 0.55, b = P.length / 3;
      P.push(-c, 0, -s, c, 0, s, c, 0.9, s, -c, 0.9, -s);
      for (let v = 0; v < 4; v++) N.push(0, 1, 0);
      UV.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    blade.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); blade.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    blade.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); blade.setIndex(I);
    const geo = new THREE.InstancedBufferGeometry(); geo.index = blade.index; geo.attributes = blade.attributes;
    const offs = new Float32Array(G * G * 4); let r = 7;
    const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const k = (j * G + i) * 4; offs[k] = (i + rnd()) * spacing; offs[k + 1] = (j + rnd()) * spacing; offs[k + 2] = rnd() * 6.283; offs[k + 3] = 0.6 + rnd() * 0.9; }
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(offs, 4)); geo.instanceCount = G * G;
    const mat = new THREE.MeshStandardMaterial({ map: TEXC.grass, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1, metalness: 0, envMapIntensity: 0.4 });
    const N2 = this.N, STEP = this.step;
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { tH: { value: this.hTex }, tMask: { value: this.maskTex }, uTime: U.time, uWind: U.wind });
      s.vertexShader = `attribute vec4 aOff; uniform sampler2D tH; uniform sampler2D tMask; uniform float uTime; uniform float uWind; varying float vAO; varying float vRed;
        float hAt(vec2 p){ vec2 f = clamp((p + ${HALF.toFixed(1)}) / ${STEP.toFixed(4)}, vec2(0.0), vec2(${(N2 - 1.01).toFixed(2)}));
          ivec2 i = ivec2(f); vec2 t = fract(f);
          float a = texelFetch(tH, i, 0).r, b = texelFetch(tH, i + ivec2(1,0), 0).r, c = texelFetch(tH, i + ivec2(0,1), 0).r, d = texelFetch(tH, i + ivec2(1,1), 0).r;
          return mix(mix(a,b,t.x), mix(c,d,t.x), t.y); }
        ` + s.vertexShader.replace('#include <begin_vertex>', `
          float S = ${size.toFixed(2)};
          vec2 cam = cameraPosition.xz;
          vec2 wp = cam + mod(aOff.xy - cam + S * 0.5, S) - S * 0.5;
          vec4 m = texture2D(tMask, wp / ${(HALF * 2).toFixed(1)} + 0.5);
          float dist = length(wp - cam);
          float sc = aOff.w * (1.0 - smoothstep(S * 0.32, S * 0.5, dist)) * (1.0 - smoothstep(0.2, 0.45, m.r)) * (0.75 + m.g * 0.5);
          float ca = cos(aOff.z), sa = sin(aOff.z);
          vec3 p = position * vec3(1.0, sc * (1.0 + m.b * 0.3), 1.0) * vec3(sc, 1.0, sc);
          p = vec3(p.x * ca - p.z * sa, p.y, p.x * sa + p.z * ca);
          float sway = (sin(uTime * 1.7 + wp.x * 0.35 + wp.y * 0.2) * 0.5 + sin(uTime * 3.3 + wp.x * 0.9) * 0.2) * uWind;
          p.xz += vec2(0.18, 0.12) * sway * position.y;
          vec3 transformed = vec3(wp.x, hAt(wp), wp.y) + p;
          vAO = position.y / 0.9; vRed = m.b;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);');
      s.fragmentShader = 'varying float vAO; varying float vRed;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          diffuseColor.rgb *= mix(0.35, 1.05, vAO); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.3, 0.7, 0.45), vRed * 0.8);`);
    };
    mat.customProgramCacheKey = () => 'grass';
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.receiveShadow = q.grassShadow; mesh.castShadow = false; mesh.name = 'grass';
    return mesh;
  }
}
