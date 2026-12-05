import * as THREE from 'three';

// Fullscreen triangle helper
const triGeo = new THREE.BufferGeometry();
triGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
triGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

function pass(frag, uniforms) {
  const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  const mesh = new THREE.Mesh(triGeo, m); mesh.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(mesh);
  return { m, sc };
}

const BRIGHT = `uniform sampler2D tSrc; uniform float uThr; varying vec2 vUv;
void main(){ vec3 c = texture2D(tSrc, vUv).rgb; float l = max(c.r, max(c.g, c.b));
  float k = smoothstep(uThr, uThr * 2.2, l); gl_FragColor = vec4(min(c * k, vec3(40.0)), 1.0); }`;
const DOWN = `uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main(){ vec2 o = uTexel * 0.5;
  vec3 s = texture2D(tSrc, vUv).rgb * 4.0;
  s += texture2D(tSrc, vUv - o).rgb; s += texture2D(tSrc, vUv + o).rgb;
  s += texture2D(tSrc, vUv + vec2(o.x, -o.y)).rgb; s += texture2D(tSrc, vUv - vec2(o.x, -o.y)).rgb;
  gl_FragColor = vec4(s / 8.0, 1.0); }`;
const UP = `uniform sampler2D tSrc; uniform sampler2D tAdd; uniform vec2 uTexel; varying vec2 vUv;
void main(){ vec2 o = uTexel * 0.5; vec3 s = vec3(0.0);
  s += texture2D(tSrc, vUv + vec2(-o.x * 2.0, 0.0)).rgb; s += texture2D(tSrc, vUv + vec2(-o.x, o.y)).rgb * 2.0;
  s += texture2D(tSrc, vUv + vec2(0.0, o.y * 2.0)).rgb; s += texture2D(tSrc, vUv + vec2(o.x, o.y)).rgb * 2.0;
  s += texture2D(tSrc, vUv + vec2(o.x * 2.0, 0.0)).rgb; s += texture2D(tSrc, vUv + vec2(o.x, -o.y)).rgb * 2.0;
  s += texture2D(tSrc, vUv + vec2(0.0, -o.y * 2.0)).rgb; s += texture2D(tSrc, vUv + vec2(-o.x, -o.y)).rgb * 2.0;
  gl_FragColor = vec4(s / 12.0 + texture2D(tAdd, vUv).rgb, 1.0); }`;

const COMPOSITE = `
uniform sampler2D tScene; uniform sampler2D tBloom; uniform vec2 uTexel; uniform float uTime;
uniform float uExposure, uBloom, uVignette, uGrain, uCA, uSharp, uDamage, uRad, uDesat, uFlash, uContrast, uSat, uMask, uBlink, uLowHP;
uniform vec3 uLift, uGain, uFlashCol; varying vec2 vUv;
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 aces(vec3 x){ const float a=2.51,b=0.03,c=2.43,d=0.59,e=0.14; return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.0,1.0); }
vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
void main(){
  vec2 uv = vUv; vec2 cc = uv - 0.5;
  // radiation / damage wobble
  float wob = uRad * 0.0025 * sin(uv.y * 80.0 + uTime * 23.0);
  uv.x += wob;
  float r2 = dot(cc, cc);
  float ca = uCA * (0.0015 + r2 * 0.012) + uDamage * 0.004;
  vec3 col;
  vec3 c0 = texture2D(tScene, uv).rgb;
  if (ca > 0.0002) {
    col.r = texture2D(tScene, uv + cc * ca).r; col.g = c0.g; col.b = texture2D(tScene, uv - cc * ca).b;
  } else col = c0;
  // contrast-adaptive sharpening (keeps native-res crispness)
  if (uSharp > 0.0) {
    vec3 n = texture2D(tScene, uv + vec2(0.0, uTexel.y)).rgb, s = texture2D(tScene, uv - vec2(0.0, uTexel.y)).rgb;
    vec3 e = texture2D(tScene, uv + vec2(uTexel.x, 0.0)).rgb, w = texture2D(tScene, uv - vec2(uTexel.x, 0.0)).rgb;
    vec3 mn = min(c0, min(min(n, s), min(e, w))), mx = max(c0, max(max(n, s), max(e, w)));
    vec3 amp = clamp(min(mn, 2.0 - mx) / max(mx, 1e-4), 0.0, 1.0);
    vec3 wgt = -sqrt(amp) * uSharp * 0.2;
    col = max(vec3(0.0), (col + (n + s + e + w) * wgt) / (1.0 + 4.0 * wgt));
  }
  col += texture2D(tBloom, uv).rgb * uBloom;
  col *= uExposure;
  col = aces(col);
  // grading: lift / gain, saturation, contrast
  col = col * uGain + uLift * (1.0 - col);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSat * (1.0 - uDesat));
  col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
  // radiation static & green tint
  if (uRad > 0.01) {
    float n = h12(floor(uv * vec2(320.0, 180.0)) + floor(uTime * 30.0));
    float line = step(0.985, h12(vec2(floor(uv.y * 140.0), floor(uTime * 20.0))));
    col = mix(col, col * vec3(0.85, 1.1, 0.8), uRad * 0.5);
    col += (n - 0.5) * 0.18 * uRad + line * 0.12 * uRad;
  }
  // low HP: desaturate edges, pulse
  float vig = smoothstep(0.85, 0.2, r2 * 2.2);
  col *= mix(1.0, vig, uVignette);
  col = mix(col, col * vec3(1.2, 0.3, 0.25), uDamage * (1.0 - vig) * 0.9);
  col = mix(col, vec3(dot(col, vec3(0.33))) * vec3(0.9, 0.5, 0.45), uLowHP * (1.0 - vig) * 0.6);
  // gas mask lens: darker edges + slight smudge
  if (uMask > 0.0) {
    vec2 e1 = (vUv - vec2(0.27, 0.5)) * vec2(1.6, 1.0), e2 = (vUv - vec2(0.73, 0.5)) * vec2(1.6, 1.0);
    float lens = smoothstep(0.30, 0.42, min(length(e1), length(e2)));
    col *= mix(1.0, 0.12, lens * uMask);
    col += h12(uv * 900.0) * 0.015 * uMask;
  }
  // flash (lightning / explosions / cuts)
  col = mix(col, uFlashCol, uFlash);
  col = toSRGB(col);
  // film grain (luma-weighted, fine)
  float g = h12(vUv * 1543.0 + fract(uTime * 7.31) * 100.0) - 0.5;
  col += g * uGrain * (1.0 - l * 0.6);
  col *= 1.0 - uBlink;
  gl_FragColor = vec4(col, 1.0);
}`;

export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.q = q;
    const gl = renderer.getContext();
    this.hdr = renderer.capabilities.isWebGL2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
    const type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.sceneRT = new THREE.WebGLRenderTarget(4, 4, { type, samples: q.msaa, depthBuffer: true, stencilBuffer: false });
    this.levels = q.bloomLevels;
    this.down = []; this.up = [];
    for (let i = 0; i < this.levels; i++) {
      this.down.push(new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false }));
      this.up.push(new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false }));
    }
    this.bright = pass(BRIGHT, { tSrc: { value: null }, uThr: { value: this.hdr ? 1.0 : 0.82 } });
    this.dp = pass(DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.upp = pass(UP, { tSrc: { value: null }, tAdd: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    this.u = {
      tScene: { value: this.sceneRT.texture }, tBloom: { value: this.black }, uTexel: { value: new THREE.Vector2() }, uTime: { value: 0 },
      uExposure: { value: 1.0 }, uBloom: { value: 0.6 }, uVignette: { value: 0.55 }, uGrain: { value: 0.045 }, uCA: { value: 0.6 }, uSharp: { value: q.sharpen },
      uDamage: { value: 0 }, uRad: { value: 0 }, uDesat: { value: 0 }, uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color(1, 1, 1) },
      uContrast: { value: 1.08 }, uSat: { value: 0.82 }, uLift: { value: new THREE.Vector3(0.012, 0.022, 0.024) }, uGain: { value: new THREE.Vector3(1.0, 0.98, 0.93) },
      uMask: { value: 0 }, uBlink: { value: 0 }, uLowHP: { value: 0 },
    };
    this.comp = pass(COMPOSITE, this.u);
    this.w = 4; this.h = 4;
  }
  setSize(w, h) {
    this.w = w; this.h = h;
    this.sceneRT.setSize(w, h);
    let bw = Math.max(2, w >> 1), bh = Math.max(2, h >> 1);
    for (let i = 0; i < this.levels; i++) { this.down[i].setSize(bw, bh); this.up[i].setSize(bw, bh); bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); }
    this.u.uTexel.value.set(1 / w, 1 / h);
  }
  render(scene, camera, overlayScene, overlayCam) {
    const r = this.r;
    r.setRenderTarget(this.sceneRT);
    r.clear(true, true, false);
    r.render(scene, camera);
    if (overlayScene) { r.autoClear = false; r.clearDepth(); r.render(overlayScene, overlayCam); r.autoClear = true; }
    // bloom
    if (this.levels > 0 && this.u.uBloom.value > 0.001) {
      this.bright.m.uniforms.tSrc.value = this.sceneRT.texture;
      r.setRenderTarget(this.down[0]); r.render(this.bright.sc, null || camera);
      for (let i = 1; i < this.levels; i++) {
        this.dp.m.uniforms.tSrc.value = this.down[i - 1].texture;
        this.dp.m.uniforms.uTexel.value.set(1 / this.down[i - 1].width, 1 / this.down[i - 1].height);
        r.setRenderTarget(this.down[i]); r.render(this.dp.sc, camera);
      }
      let src = this.down[this.levels - 1];
      for (let i = this.levels - 2; i >= 0; i--) {
        this.upp.m.uniforms.tSrc.value = src.texture; this.upp.m.uniforms.tAdd.value = this.down[i].texture;
        this.upp.m.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        r.setRenderTarget(this.up[i]); r.render(this.upp.sc, camera); src = this.up[i];
      }
      this.u.tBloom.value = src.texture;
    } else this.u.tBloom.value = this.black;
    r.setRenderTarget(null);
    r.render(this.comp.sc, camera);
  }
}
