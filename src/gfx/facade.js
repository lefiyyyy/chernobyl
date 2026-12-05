import * as THREE from 'three';
// Facade material: procedural window grid with interior-mapped rooms (parallax fake interiors),
// dirty reflective glass, broken panes, boarded windows, rain streaks. One draw call for a whole district.
export function facadeMat(base, p = {}) {
  const o = Object.assign({ ts: 3, cw: 3.3, ch: 2.9, wx0: 0.6, wx1: 2.7, wy0: 0.85, wy1: 2.35, gf: 2.9, depth: 4.5, broken: 0.35, board: 0.08, lit: 0.0, tint: [1, 1, 1] }, p);
  const m = base.clone();
  const f = (v) => (+v).toFixed(4);
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 vFP; varying vec3 vFN; varying vec2 vFU;\n' + s.vertexShader
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n vFU = uv * ${f(o.ts)};`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\n vFP = (modelMatrix * vec4(transformed, 1.0)).xyz; vFN = normalize(mat3(modelMatrix) * objectNormal);`);
    s.fragmentShader = `varying vec3 vFP; varying vec3 vFN; varying vec2 vFU;
      float fh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float winMask = 0.0, glassAmt = 0.0; vec3 roomCol = vec3(0.0);
      ` + s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb *= vec3(${f(o.tint[0])}, ${f(o.tint[1])}, ${f(o.tint[2])});
        if (abs(vFN.y) < 0.5) {
          vec2 csz = vec2(${f(o.cw)}, ${f(o.ch)});
          vec2 cell = floor(vFU / csz); vec2 fc = vFU - cell * csz;
          float bid = fh(floor(vFP.xz / 23.0) + floor(vFN.xz * 3.0 + 3.0));
          // rain streaks under windows + ground dirt
          float inX = step(${f(o.wx0)}, fc.x) * step(fc.x, ${f(o.wx1)});
          diffuseColor.rgb *= mix(1.0, 0.72 + 0.2 * fh(vec2(floor(fc.x * 6.0), cell.x)), inX * (1.0 - smoothstep(${f(o.wy0 - 1.4)}, ${f(o.wy0)}, fc.y)) * step(${f(o.gf)}, vFU.y));
          diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.0, 0.9, vFU.y));
          if (vFU.y > ${f(o.gf)} && fc.x > ${f(o.wx0)} && fc.x < ${f(o.wx1)} && fc.y > ${f(o.wy0)} && fc.y < ${f(o.wy1)}) {
            vec2 ws = vec2(${f(o.wx1 - o.wx0)}, ${f(o.wy1 - o.wy0)}); vec2 wf = fc - vec2(${f(o.wx0)}, ${f(o.wy0)});
            float h = fh(cell + bid * 91.0), h2 = fh(cell.yx * 1.7 + bid * 13.0);
            float frame = max(max(step(wf.x, 0.07), step(ws.x - 0.07, wf.x)), max(step(wf.y, 0.07), step(ws.y - 0.07, wf.y)));
            frame = max(frame, step(abs(wf.x - ws.x * 0.5), 0.035));
            if (h2 > ${f(1 - o.board)}) {
              float plank = fh(vec2(floor(wf.y * 4.0), cell.x));
              diffuseColor.rgb = vec3(0.32, 0.25, 0.18) * (0.7 + plank * 0.4) * (0.85 + 0.15 * sin(wf.x * 40.0));
            } else if (frame > 0.5) {
              diffuseColor.rgb = vec3(0.16, 0.15, 0.13);
            } else {
              winMask = 1.0;
              glassAmt = step(${f(o.broken)}, h2) * (1.0 - step(0.86, h) * 0.0);
              vec3 N = normalize(vFN); vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N));
              vec3 V = normalize(vFP - cameraPosition);
              vec3 rd = vec3(dot(V, T), V.y, -dot(V, N)) / vec3(csz, ${f(o.depth)});
              vec3 ro = vec3(fc / csz, 0.0);
              vec3 tt = vec3(rd.x > 0.0 ? (1.0 - ro.x) / rd.x : -ro.x / rd.x, rd.y > 0.0 ? (1.0 - ro.y) / rd.y : -ro.y / rd.y, 1.0 / max(rd.z, 1e-3));
              float t = min(tt.x, min(tt.y, tt.z)); vec3 hp = ro + rd * t;
              vec3 wall = mix(vec3(0.55, 0.5, 0.4), vec3(0.42, 0.5, 0.44), step(0.5, h)) * mix(1.0, 0.7, step(0.75, h));
              vec3 c;
              if (t == tt.z) { c = wall * (0.8 + 0.2 * step(0.5, fract(hp.x * 8.0 + h))); if (h > 0.55 && hp.x > 0.15 && hp.x < 0.45 && hp.y < 0.7) c = vec3(0.12, 0.09, 0.07); }
              else if (t == tt.y) c = rd.y < 0.0 ? vec3(0.22, 0.17, 0.12) * (0.8 + 0.3 * fh(floor(hp.xz * 6.0))) : vec3(0.5, 0.48, 0.44);
              else c = wall * 0.8;
              float lum = mix(0.42, 0.05, clamp(hp.z, 0.0, 1.0));
              if (h > 0.93) c = vec3(0.5, 0.18, 0.12) * (0.6 + 0.4 * sin(fc.x * 30.0));
              roomCol = c * lum * (glassAmt > 0.5 ? 0.6 : 1.0) + vec3(${f(o.lit)}) * step(0.985, h) * vec3(1.0, 0.8, 0.5);
              diffuseColor.rgb = vec3(0.02);
            }
          }
        }`)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * (1.0 - winMask);'))
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, mix(1.0, 0.1, glassAmt), winMask);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += roomCol * uFacadeLight;`);
    s.uniforms.uFacadeLight = FACADE_LIGHT;
    s.fragmentShader = 'uniform float uFacadeLight;\n' + s.fragmentShader;
  };
  m.customProgramCacheKey = () => 'facade' + JSON.stringify(o) + base.name;
  m.name = base.name + '_facade'; m.userData.ts = o.ts;
  return m;
}
export const FACADE_LIGHT = { value: 1.0 };
