import * as THREE from 'three';
import { U } from './materials.js';

const SKY_VS = `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_FS = `uniform vec3 uTop, uHor, uBot, uSunDir, uSunCol, uCloud, uCloudDark; uniform float uCover, uTime, uFlash, uSunSize; varying vec3 vDir;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += n(p) * a; p = p * 2.07 + vec2(1.7, 9.2); a *= 0.5; } return s; }
vec3 toLin(vec3 c){ return c; }
void main(){
  vec3 d = normalize(vDir); float y = d.y;
  vec3 col = y > 0.0 ? mix(uHor, uTop, pow(clamp(y, 0.0, 1.0), 0.55)) : mix(uHor, uBot, clamp(-y * 6.0, 0.0, 1.0));
  float sd = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSunCol * (pow(sd, 6.0) * 0.35 + pow(sd, 64.0) * 0.8 + pow(sd, uSunSize) * 6.0);
  if (y > -0.02) {
    vec2 p = d.xz / (y + 0.12) * 1.3 + vec2(uTime * 0.012, uTime * 0.004);
    float c = fbm(p); float c2 = fbm(p * 2.3 + 4.0);
    float cov = smoothstep(1.0 - uCover, 1.0 - uCover + 0.35, c * 0.75 + c2 * 0.35);
    vec3 cc = mix(uCloud, uCloudDark, smoothstep(0.3, 0.9, c2)) * (1.0 + uFlash * 3.0);
    cc += uSunCol * pow(sd, 8.0) * 0.6 * (1.0 - c2);
    col = mix(col, cc, cov * smoothstep(-0.02, 0.15, y));
  }
  col += vec3(0.7, 0.75, 0.9) * uFlash * 0.4;
  gl_FragColor = vec4(col, 1.0);
}`;

export const PRESETS = {
  overcast: { top: 0x5f6d72, hor: 0x9aa3a0, bot: 0x3a403c, sun: 0xb8b4a0, sunInt: 0.9, cloud: 0xa4aaa6, cloudDark: 0x4d5552, cover: 0.82, fog: 0x8b9592, fogD: 0.0042, hemiSky: 0x9aa8ac, hemiGnd: 0x3d3a30, hemiInt: 0.9, sunDir: [0.4, 0.55, 0.3], sunSize: 900, exposure: 1.05, env: 0.9 },
  dusk: { top: 0x3a3c4a, hor: 0xd08a4a, bot: 0x2a2220, sun: 0xffb060, sunInt: 1.7, cloud: 0x8a5a40, cloudDark: 0x2e2420, cover: 0.7, fog: 0x8a6a52, fogD: 0.0048, hemiSky: 0xa08070, hemiGnd: 0x302418, hemiInt: 0.7, sunDir: [-0.2, 0.08, -0.95], sunSize: 400, exposure: 1.1, env: 0.8 },
  night: { top: 0x0b1018, hor: 0x2a3446, bot: 0x07090c, sun: 0x8fa4c8, sunInt: 0.35, cloud: 0x2c3646, cloudDark: 0x0e1218, cover: 0.85, fog: 0x1c2330, fogD: 0.006, hemiSky: 0x50607a, hemiGnd: 0x10141a, hemiInt: 0.5, sunDir: [0.3, 0.6, -0.5], sunSize: 2000, exposure: 1.25, env: 0.5 },
};

export class Atmosphere {
  constructor(scene, renderer, q) {
    this.scene = scene; this.renderer = renderer; this.q = q;
    this.u = {
      uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uBot: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.3) },
      uSunCol: { value: new THREE.Color() }, uCloud: { value: new THREE.Color() }, uCloudDark: { value: new THREE.Color() }, uCover: { value: 0.8 }, uTime: U.time, uFlash: { value: 0 }, uSunSize: { value: 900 },
    };
    const m = new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), m); this.dome.frustumCulled = false; this.dome.renderOrder = -1000; this.dome.name = 'sky';
    scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = q.shadows; this.sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
    const sc = this.sun.shadow.camera; const R = q.shadowRange; sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 1; sc.far = 400;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun); scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); scene.add(this.hemi);
    this.fog = new THREE.FogExp2(0x888888, 0.004); scene.fog = this.fog;
    this.cur = Object.assign({}, PRESETS.overcast); this.flash = 0; this.nextLightning = 15; this.storm = 0; this.outdoor = true;
    this.pmrem = new THREE.PMREMGenerator(renderer); this.envRT = null; this.envScene = new THREE.Scene();
    this.envDome = new THREE.Mesh(this.dome.geometry, m); this.envScene.add(this.envDome);
    this.apply(PRESETS.overcast);
  }
  apply(p) {
    const u = this.u; this.cur = p;
    u.uTop.value.set(p.top); u.uHor.value.set(p.hor); u.uBot.value.set(p.bot); u.uSunCol.value.set(p.sun).multiplyScalar(p.sunInt * 0.6);
    u.uCloud.value.set(p.cloud); u.uCloudDark.value.set(p.cloudDark); u.uCover.value = p.cover; u.uSunSize.value = p.sunSize;
    u.uSunDir.value.set(...p.sunDir).normalize();
    this.sun.color.set(p.sun); this.sun.intensity = p.sunInt * 2.2;
    this.hemi.color.set(p.hemiSky); this.hemi.groundColor.set(p.hemiGnd); this.hemi.intensity = p.hemiInt;
    this.fog.color.set(p.hor).lerp(new THREE.Color(p.fog), 0.6); this.fog.density = p.fogD;
    this.renderer.toneMappingExposure = p.exposure;
    this.updateEnv();
  }
  updateEnv() {
    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.1, 100);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = this.cur.env;
  }
  setOutdoor(on) {
    this.outdoor = on; this.dome.visible = on;
  }
  update(dt, camPos) {
    this.dome.position.copy(camPos);
    const d = this.u.uSunDir.value;
    // shadow camera follows player, snapped to texels to avoid shimmering
    const R = this.q.shadowRange, ts = (R * 2) / this.q.shadowSize;
    const cx = Math.round(camPos.x / ts) * ts, cz = Math.round(camPos.z / ts) * ts;
    this.sun.target.position.set(cx, 0, cz); this.sun.position.set(cx + d.x * 200, d.y * 200, cz + d.z * 200);
    this.sun.target.updateMatrixWorld();
    // lightning in storms
    if (this.storm > 0 && this.outdoor) {
      this.nextLightning -= dt;
      if (this.nextLightning < 0) { this.flash = 1; this.nextLightning = 6 + Math.random() * 14; this.onLightning && this.onLightning(); }
    }
    this.flash = Math.max(0, this.flash - dt * 3.5);
    const fl = this.flash > 0 ? this.flash * (0.6 + 0.4 * Math.sin(this.flash * 40)) : 0;
    this.u.uFlash.value = fl;
    this.hemi.intensity = this.cur.hemiInt * (this.outdoor ? 1 : 0) + fl * 3 * (this.outdoor ? 1 : 0);
  }
}
