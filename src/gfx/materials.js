import * as THREE from 'three';

export const U = { time: { value: 0 }, wind: { value: 1 } }; // shared uniforms
export const TEX = {};
export const MAT = {};
let Q = null;

// ---------- height fog: patch three's fog chunks once (world-height attenuated exp2 fog) ----------
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
varying float vFogDepth; varying float vFogWY;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
vFogDepth = - mvPosition.z;
vec4 fogWP = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
fogWP = instanceMatrix * fogWP;
#endif
vFogWY = (modelMatrix * fogWP).y;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor; varying float vFogDepth; varying float vFogWY;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear; uniform float fogFar;
#endif
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
#ifdef FOG_EXP2
float fogH = exp(-max(vFogWY - 2.0, 0.0) * 0.016);
float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth * fogH);
#else
float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
#endif
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`;

const SETS = {
  concrete: 'concrete_panels', peel: 'peeling_painted_wall', peelg: ['peel_g', 'peeling_painted_wall'], moss: 'worn_mossy_plasterwall',
  tilesg: ['tiles_g', 'dirty_tiles'], tilefloor: 'worn_tile_floor', cfloor: 'concrete_floor_damaged_01', rust: 'rusty_metal_02',
  paint: 'rusty_painted_metal', paintg: ['paint_g', 'rusty_painted_metal'], corr: 'rusty_corrugated_iron', asphalt: 'worn_asphalt',
  forest: 'forest_ground_04', wgrass: 'withered_grass', mud: 'brown_mud_leaves_01', brick: 'factory_brick', wood: 'old_wood_floor',
  rebar: 'rebar_reinforced_concrete', dconc: 'dirty_concrete', grate: 'metal_grate_rusty', sgrass: 'sparse_grass',
};

function loadImg(url) {
  return new Promise((res, rej) => { const i = new Image(); i.decoding = 'async'; i.onload = () => res(i); i.onerror = rej; i.src = url; });
}
function downscale(img, s) {
  if (!s || img.width <= s) return img;
  const c = document.createElement('canvas'); c.width = c.height = s;
  c.getContext('2d').drawImage(img, 0, 0, s, s); return c;
}
function mkTex(img, srgb) {
  const t = new THREE.Texture(img);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Q.aniso;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true; return t;
}

export async function loadTextures(q, onProgress) {
  Q = q;
  const jobs = []; let done = 0; const total = Object.keys(SETS).length * 3;
  for (const key in SETS) {
    const v = SETS[key]; const dname = Array.isArray(v) ? v[0] : v; const base = Array.isArray(v) ? v[1] : v;
    TEX[key] = {};
    const one = async (slot, file, srgb, cap) => {
      try { const img = await loadImg(`tex/${file}.webp`); TEX[key][slot] = mkTex(downscale(img, cap), srgb); } catch (e) { console.warn('tex', file, e); }
      done++; onProgress && onProgress(done / total);
    };
    jobs.push(one('map', dname + '_diff', true, q.texSize));
    jobs.push(one('normal', base + '_nor', false, q.texSize >= 1024 ? 0 : 256));
    jobs.push(one('arm', base + '_arm', false, 0));
  }
  await Promise.all(jobs);
  buildMaterials();
}

// ChNPP "golden corridor": anodised, ribbed aluminium cladding panels with grime streaks (procedural)
function goldPanels() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  const n = document.createElement('canvas'); n.width = n.height = N; const y = n.getContext('2d'); const nd = y.createImageData(N, N);
  const g = x.createLinearGradient(0, 0, 0, N); g.addColorStop(0, '#d8b56a'); g.addColorStop(0.5, '#c9a258'); g.addColorStop(1, '#b38c48'); x.fillStyle = g; x.fillRect(0, 0, N, N);
  const P = N / 3, R = P / 12;
  for (let i = 0; i < N; i++) { const k = (i % P) / P; const rib = Math.cos((i % R) / R * Math.PI * 2); x.fillStyle = `rgba(${rib > 0 ? 255 : 60},${rib > 0 ? 230 : 40},${rib > 0 ? 160 : 10},${0.07 * Math.abs(rib)})`; x.fillRect(i, 0, 1, N); if (k < 0.012) { x.fillStyle = 'rgba(40,28,10,0.8)'; x.fillRect(i, 0, 1, N); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const nx = (i % P) / P < 0.012 ? -0.8 : -Math.sin((i % R) / R * Math.PI * 2) * 0.45; const o = (j * N + i) * 4; nd.data[o] = 128 + nx * 127; nd.data[o + 1] = 128; nd.data[o + 2] = 255; nd.data[o + 3] = 255; }
  y.putImageData(nd, 0, 0);
  x.fillStyle = 'rgba(30,20,8,0.9)'; x.fillRect(0, N * 0.995, N, 2);
  for (let i = 0; i < 70; i++) { const sx = Math.random() * N, len = 20 + Math.random() * 160; const gr = x.createLinearGradient(0, 0, 0, len); gr.addColorStop(0, 'rgba(50,38,20,0.35)'); gr.addColorStop(1, 'rgba(50,38,20,0)'); x.fillStyle = gr; x.fillRect(sx, 0, 1 + Math.random() * 3, len); }
  for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,240,200' : '40,30,15'},${Math.random() * 0.25})`; x.fillRect(Math.random() * N, Math.random() * N, 1, 2 + Math.random() * 6); }
  const gb = x.createLinearGradient(0, N * 0.8, 0, N); gb.addColorStop(0, 'rgba(40,32,20,0)'); gb.addColorStop(1, 'rgba(40,32,20,0.5)'); x.fillStyle = gb; x.fillRect(0, N * 0.8, N, N * 0.2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  const tn = new THREE.CanvasTexture(n); tn.wrapS = tn.wrapT = THREE.RepeatWrapping; tn.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, normalMap: tn, normalScale: new THREE.Vector2(0.8, 0.8), color: 0xffffff, metalness: 0.85, roughness: 0.38, envMapIntensity: 1.2 });
}
function std(key, o = {}) {
  const t = TEX[key] || {};
  const m = new THREE.MeshStandardMaterial({
    map: t.map || null, normalMap: o.noNormal ? null : t.normal || null, roughnessMap: t.arm || null, aoMap: null,
    metalnessMap: o.metal ? t.arm || null : null, color: new THREE.Color(o.color || 0xffffff),
    roughness: o.rough == null ? 1 : o.rough, metalness: o.metal || 0, envMapIntensity: o.env == null ? 0.8 : o.env,
  });
  if (m.normalMap) m.normalScale.set(o.ns || 1, o.ns || 1);
  if (o.side) m.side = o.side;
  return m;
}

function buildMaterials() {
  Object.assign(MAT, {
    concrete: std('concrete', { color: 0xd8d2c8 }),
    concreteDark: std('concrete', { color: 0x8a8780 }),
    dconc: std('dconc', { color: 0xd0ccc4 }),
    dconcDark: std('dconc', { color: 0x77746e }),
    moss: std('moss', { color: 0xe0ddd2 }),
    mossDark: std('moss', { color: 0x9a978c }),
    peel: std('peel', { color: 0xffffff }),
    peelGreen: std('peelg', { color: 0x9fc0a8 }),
    peelBlue: std('peelg', { color: 0x9fb4c8 }),
    peelCream: std('peelg', { color: 0xd6ccb0 }),
    tiles: std('tilesg', { color: 0xc9d4cf, rough: 0.55, env: 1.1 }),
    tilesBlue: std('tilesg', { color: 0x9ab5c4, rough: 0.55, env: 1.1 }),
    tilefloor: std('tilefloor', { color: 0xc8c2b6 }),
    cfloor: std('cfloor', { color: 0xc4bcb0 }),
    rust: std('rust', { metal: 1, color: 0xb8b2a8 }),
    rustDark: std('rust', { metal: 1, color: 0x6a645c }),
    paint: std('paint', { metal: 0.6, color: 0xc8c8c8 }),
    paintGreen: std('paintg', { metal: 0.5, color: 0x7d9a78 }),
    paintBlue: std('paintg', { metal: 0.5, color: 0x6f8ca6 }),
    paintYellow: std('paintg', { metal: 0.5, color: 0xd6b24a }),
    paintGrey: std('paintg', { metal: 0.6, color: 0xa6a6a2 }),
    paintOrange: std('paintg', { metal: 0.5, color: 0xcf7a3a }),
    corr: std('corr', { metal: 0.7 }),
    asphalt: std('asphalt', { color: 0xbab4aa }),
    brick: std('brick', { color: 0xd8c8b8 }),
    brickDark: std('brick', { color: 0x8a7a6c }),
    wood: std('wood', { color: 0xc8b8a0 }),
    woodDark: std('wood', { color: 0x7a6a58 }),
    rebar: std('rebar', { color: 0xd0c0b8 }),
    grate: std('grate', { metal: 0.9, color: 0xaaa49a }),
    mud: std('mud'),
    forest: std('forest'),
    gold: goldPanels(),
    glass: new THREE.MeshStandardMaterial({ color: 0x0b0f10, roughness: 0.08, metalness: 0.2, envMapIntensity: 1.6 }),
    black: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x2e3328, roughness: 0.72, map: TEXC.grime }),
    rubberGrey: new THREE.MeshStandardMaterial({ color: 0x55595a, roughness: 0.7, map: TEXC.grime }),
    olive: new THREE.MeshStandardMaterial({ color: 0x4d5536, roughness: 0.6, metalness: 0.4, map: TEXC.grime }),
    cloth: new THREE.MeshStandardMaterial({ color: 0x8c8a80, roughness: 0.95, map: TEXC.grime }),
    clothWhite: new THREE.MeshStandardMaterial({ color: 0xc8c4b8, roughness: 0.95, map: TEXC.grime }),
    mattress: new THREE.MeshStandardMaterial({ color: 0x9a8c74, roughness: 0.95, map: TEXC.stripes }),
    paper: new THREE.MeshStandardMaterial({ color: 0xd8d0bc, roughness: 0.9, map: TEXC.grime }),
    chalk: new THREE.MeshStandardMaterial({ map: TEXC.chalk, roughness: 0.9 }),
    panel: new THREE.MeshStandardMaterial({ map: TEXC.panel, emissiveMap: TEXC.panelE, emissive: 0xffffff, emissiveIntensity: 1.2, roughness: 0.6, metalness: 0.3 }),
    panelOld: new THREE.MeshStandardMaterial({ map: TEXC.panel, roughness: 0.65, metalness: 0.3, color: 0x9a9a90 }),
    screen: new THREE.MeshStandardMaterial({ color: 0x050805, emissive: 0x2a9a3a, emissiveMap: TEXC.crt, emissiveIntensity: 1.5, roughness: 0.15 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: 0xffe6b0, emissiveIntensity: 6 }),
    lampOff: new THREE.MeshStandardMaterial({ color: 0x8a8a84, roughness: 0.4 }),
    redLight: new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff2010, emissiveIntensity: 8 }),
    greenGlow: new THREE.MeshStandardMaterial({ color: 0x103010, emissive: 0x7dff5a, emissiveIntensity: 5 }),
    corium: new THREE.MeshStandardMaterial({ color: 0x1a1410, map: TEXC.lava, emissiveMap: TEXC.lava, emissive: 0xff6a20, emissiveIntensity: 3.5, roughness: 0.5, normalMap: TEX.rebar && TEX.rebar.normal }),
    poster: new THREE.MeshStandardMaterial({ map: TEXC.poster, roughness: 0.9 }),
    drawing: new THREE.MeshStandardMaterial({ map: TEXC.drawing, roughness: 0.9 }),
    books: new THREE.MeshStandardMaterial({ map: TEXC.books, roughness: 0.9 }),
    sign: new THREE.MeshStandardMaterial({ map: TEXC.radSign, roughness: 0.6 }),
    water: new THREE.MeshStandardMaterial({ color: 0x0c1412, roughness: 0.06, metalness: 0.1, envMapIntensity: 1.2, normalMap: TEX.rust && TEX.rust.normal ? TEX.rust.normal.clone() : null }),
    puddle: new THREE.MeshStandardMaterial({ color: 0x101210, roughness: 0.03, metalness: 0.0, envMapIntensity: 1.5, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    redWhite: new THREE.MeshStandardMaterial({ map: TEXC.stackStripes, roughness: 0.8 }),
    yellowPaint: new THREE.MeshStandardMaterial({ color: 0xc9a23a, roughness: 0.6, metalness: 0.3, map: TEXC.grime }),
    lettering: new THREE.MeshStandardMaterial({ map: TEXC.letters, transparent: true, alphaTest: 0.4, roughness: 0.7, side: THREE.DoubleSide }),
  });
  MAT.water.normalScale.set(0.25, 0.25); if (MAT.water.normalMap) MAT.water.normalMap.needsUpdate = true;
  for (const k in MAT) MAT[k].name = k;
}

// ---------- procedural canvas textures ----------
export const TEXC = {};
function cv(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function ctex(c, srgb = true, rep = true) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function rnd(s) { let x = s | 0 || 1; return () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646; }
function noiseFill(g, w, h, base, amp, seed = 1, scale = 1) {
  const r = rnd(seed); const id = g.createImageData(w, h); const d = id.data;
  for (let i = 0; i < w * h; i++) { const v = base + (r() - 0.5) * amp; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  g.putImageData(id, 0, 0);
}
export function buildCanvasTextures(q) {
  Q = Q || q;
  // grime: soft multi-scale noise
  {
    const [c, g] = cv(256); noiseFill(g, 256, 256, 200, 50, 3);
    const r = rnd(9);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${40 + r() * 40},${35 + r() * 30},${25 + r() * 20},${r() * 0.18})`; g.beginPath(); g.arc(r() * 256, r() * 256, 4 + r() * 30, 0, 7); g.fill(); }
    TEXC.grime = ctex(c);
  }
  {
    const [c, g] = cv(128); g.fillStyle = '#b8ad94'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 128; i += 16) { g.fillStyle = 'rgba(80,90,110,.35)'; g.fillRect(i, 0, 5, 128); }
    const r = rnd(4); for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(90,70,40,${r() * 0.25})`; g.beginPath(); g.arc(r() * 128, r() * 128, 3 + r() * 18, 0, 7); g.fill(); }
    TEXC.stripes = ctex(c);
  }
  // flesh: mottled, veins, sores
  {
    const [c, g] = cv(512); const r = rnd(77);
    g.fillStyle = '#8f7a68'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) { const a = r(); g.fillStyle = `rgba(${120 + a * 80},${70 + a * 50},${60 + a * 40},${0.08 + r() * 0.15})`; g.beginPath(); g.arc(r() * 512, r() * 512, 3 + r() * 26, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(70,30,60,.35)';
    for (let i = 0; i < 70; i++) { g.lineWidth = 0.6 + r() * 1.6; g.beginPath(); let x = r() * 512, y = r() * 512; g.moveTo(x, y); for (let k = 0; k < 10; k++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 60; i++) { const x = r() * 512, y = r() * 512, s = 2 + r() * 9; const gr = g.createRadialGradient(x, y, 0, x, y, s * 2); gr.addColorStop(0, 'rgba(210,230,120,.9)'); gr.addColorStop(0.4, 'rgba(120,40,30,.6)'); gr.addColorStop(1, 'rgba(80,30,30,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, s * 2, 0, 7); g.fill(); }
    TEXC.flesh = ctex(c);
  }
  // camo (Soviet flora-ish)
  {
    const [c, g] = cv(256); const r = rnd(12); g.fillStyle = '#5b6141'; g.fillRect(0, 0, 256, 256);
    const cols = ['#3c4430', '#7a7b52', '#2b2f22', '#6b5a3a'];
    for (let i = 0; i < 140; i++) { g.fillStyle = cols[(r() * 4) | 0]; g.beginPath(); const x = r() * 256, y = r() * 256; g.ellipse(x, y, 4 + r() * 18, 2 + r() * 7, r() * 3, 0, 7); g.fill(); }
    TEXC.camo = ctex(c);
  }
  // foliage atlas 2x2: [pine, birch leaves], [dead twigs, red pine]
  {
    const S = 512, [c, g] = cv(S * 2); const r = rnd(31);
    const branch = (ox, oy, col, needle, dense) => {
      // dense needle clumps along drooping branches: solid enough to survive mipmapping + alpha test
      for (let b = 0; b < dense; b++) {
        const x0 = ox + S * 0.5 + (r() - 0.5) * S * 0.5, y0 = oy + S * (0.1 + r() * 0.8);
        const ang = (r() - 0.5) * 1.8 - Math.PI / 2, len = S * (0.2 + r() * 0.22);
        g.strokeStyle = 'rgba(45,32,22,1)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len); g.stroke();
        for (let k = 0; k < len; k += 5) {
          const px = x0 + Math.cos(ang) * k, py = y0 + Math.sin(ang) * k + k * k * 0.0009 * S * 0.1; const sz = needle * (1.15 - k / len * 0.55);
          g.fillStyle = col(r() * 0.5); g.beginPath(); g.ellipse(px, py, sz, sz * 0.55, ang + (r() - 0.5) * 0.6, 0, 7); g.fill();
          for (const sgn of [-1, 1]) for (let n = 0; n < 2; n++) {
            const a2 = ang + sgn * (0.6 + r() * 0.7), l2 = sz * (0.9 + r() * 0.6);
            g.strokeStyle = col(0.3 + r() * 0.7); g.lineWidth = 2.2; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a2) * l2, py + Math.sin(a2) * l2 + 3); g.stroke();
          }
        }
      }
    };
    branch(0, 0, (v) => `rgb(${26 + v * 34},${44 + v * 44},${24 + v * 22})`, 22, 26);
    // birch leaves (yellowing)
    for (let i = 0; i < 2600; i++) {
      const a0 = r() * 6.28, rr0 = Math.sqrt(r()) * S * 0.44; const x = S + S * 0.5 + Math.cos(a0) * rr0, y = S * 0.5 + Math.sin(a0) * rr0 * 0.9; const v = r();
      g.fillStyle = v < 0.5 ? `rgb(${120 + v * 80},${130 + v * 40},${40})` : `rgb(${150 + v * 70},${110 + v * 50},${30})`;
      g.beginPath(); g.ellipse(x, y, 7 + r() * 5, 4 + r() * 3, r() * 3, 0, 7); g.fill();
    }
    // dead twigs
    const twig = (x, y, a, l, w, d) => {
      if (d > 6 || l < 4) return; const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l;
      g.strokeStyle = `rgb(${45 + d * 6},${38 + d * 5},${32 + d * 4})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
      twig(x2, y2, a - 0.3 - r() * 0.4, l * 0.72, w * 0.7, d + 1); twig(x2, y2, a + 0.3 + r() * 0.4, l * 0.7, w * 0.7, d + 1);
    };
    for (let i = 0; i < 4; i++) twig(S * 0.5 + (r() - 0.5) * 80, S * 2 - 8, -Math.PI / 2 + (r() - 0.5) * 0.5, 110, 7, 0);
    branch(S, S, (v) => `rgb(${105 + v * 70},${42 + v * 30},${22 + v * 12})`, 22, 22);
    TEXC.foliage = ctex(c, true, false); TEXC.foliage.generateMipmaps = true;
  }
  // grass blades (alpha)
  {
    const [c, g] = cv(256); const r = rnd(5);
    for (let i = 0; i < 110; i++) {
      const x = 8 + r() * 240, h = 120 + r() * 130, bend = (r() - 0.5) * 50, v = r();
      const grd = g.createLinearGradient(0, 256, 0, 256 - h);
      grd.addColorStop(0, `rgb(${50 + v * 20},${48 + v * 20},${22})`); grd.addColorStop(1, v < 0.55 ? `rgb(${150 + v * 50},${140 + v * 30},${80})` : `rgb(${90 + v * 40},${110 + v * 40},${45})`);
      g.fillStyle = grd; g.beginPath(); g.moveTo(x - 2.5, 256); g.quadraticCurveTo(x + bend * 0.5, 256 - h * 0.6, x + bend, 256 - h); g.quadraticCurveTo(x + bend * 0.5 + 1, 256 - h * 0.6, x + 2.5, 256); g.fill();
    }
    TEXC.grass = ctex(c, true, false);
  }
  // particle atlas 4x4 (128 px cells): 0 spark, 1 smoke, 2 flash star, 3 glow, 4 dust, 5 blood, 6 bullet hole, 7 scorch, 8 debris
  {
    const C = 128, [c, g] = cv(C * 4); const r = rnd(8);
    const cell = (i, f) => { g.save(); g.translate((i % 4) * C, ((i / 4) | 0) * C); f(); g.restore(); };
    const rad = (x, y, r0, stops) => { const gr = g.createRadialGradient(x, y, 0, x, y, r0); stops.forEach(([o, col]) => gr.addColorStop(o, col)); return gr; };
    cell(0, () => { g.fillStyle = rad(64, 64, 64, [[0, 'rgba(255,255,240,1)'], [0.15, 'rgba(255,220,140,.9)'], [0.4, 'rgba(255,140,40,.3)'], [1, 'rgba(255,80,0,0)']]); g.fillRect(0, 0, C, C); });
    cell(1, () => { for (let i = 0; i < 40; i++) { const x = 64 + (r() - 0.5) * 60, y = 64 + (r() - 0.5) * 60, s = 14 + r() * 26; g.fillStyle = rad(x, y, s, [[0, 'rgba(255,255,255,.22)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, C, C); } });
    cell(2, () => { g.translate(64, 64); for (let i = 0; i < 7; i++) { g.rotate(Math.PI * 2 / 7 + r() * 0.3); g.fillStyle = 'rgba(255,230,170,.9)'; g.beginPath(); g.moveTo(0, -5); g.lineTo(58 * (0.6 + r() * 0.4), 0); g.lineTo(0, 5); g.fill(); } g.fillStyle = rad(0, 0, 40, [[0, 'rgba(255,255,230,1)'], [0.5, 'rgba(255,200,90,.6)'], [1, 'rgba(255,120,0,0)']]); g.fillRect(-64, -64, C, C); });
    cell(3, () => { g.fillStyle = rad(64, 64, 64, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, C, C); });
    cell(4, () => { g.fillStyle = rad(64, 64, 20, [[0, 'rgba(255,255,255,.9)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, C, C); });
    cell(5, () => { for (let i = 0; i < 26; i++) { const a = r() * 7, d = r() * 44, s = 4 + r() * 16 * (1 - d / 50); g.fillStyle = `rgba(${90 + r() * 40},8,6,${0.7 + r() * 0.3})`; g.beginPath(); g.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, s, 0, 7); g.fill(); } });
    cell(6, () => { g.fillStyle = rad(64, 64, 36, [[0, 'rgba(0,0,0,1)'], [0.25, 'rgba(10,8,6,.95)'], [0.45, 'rgba(40,35,30,.6)'], [1, 'rgba(40,35,30,0)']]); g.fillRect(0, 0, C, C); for (let i = 0; i < 8; i++) { g.strokeStyle = 'rgba(20,18,15,.6)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(64, 64); const a = r() * 7; g.lineTo(64 + Math.cos(a) * (18 + r() * 22), 64 + Math.sin(a) * (18 + r() * 22)); g.stroke(); } });
    cell(7, () => { g.fillStyle = rad(64, 64, 64, [[0, 'rgba(10,8,5,.95)'], [0.5, 'rgba(20,15,10,.6)'], [1, 'rgba(20,15,10,0)']]); g.fillRect(0, 0, C, C); });
    cell(8, () => { g.fillStyle = 'rgba(120,110,95,1)'; g.beginPath(); g.moveTo(30, 40); g.lineTo(90, 30); g.lineTo(100, 90); g.lineTo(40, 100); g.fill(); });
    cell(9, () => { g.fillStyle = rad(64, 64, 64, [[0, 'rgba(160,255,120,1)'], [0.3, 'rgba(100,255,80,.5)'], [1, 'rgba(40,255,40,0)']]); g.fillRect(0, 0, C, C); });
    cell(10, () => { g.fillStyle = rad(64, 64, 64, [[0, 'rgba(120,200,255,1)'], [0.12, 'rgba(160,220,255,.9)'], [0.35, 'rgba(80,140,255,.25)'], [1, 'rgba(40,80,255,0)']]); g.fillRect(0, 0, C, C); });
    TEXC.particles = ctex(c, true, false);
  }
  // control panel (ref: old Soviet console) + emissive map
  {
    const [c, g] = cv(512); const [ce, ge] = cv(512); const r = rnd(44);
    g.fillStyle = '#6d6b5e'; g.fillRect(0, 0, 512, 512); ge.fillStyle = '#000'; ge.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2000; i++) { g.fillStyle = `rgba(30,28,20,${r() * 0.08})`; g.fillRect(r() * 512, r() * 512, 2 + r() * 8, 2 + r() * 8); }
    // dials
    for (let y = 0; y < 2; y++) for (let x = 0; x < 4; x++) {
      const cx = 50 + x * 62, cy = 50 + y * 70; g.fillStyle = '#1a1c18'; g.fillRect(cx - 26, cy - 26, 52, 52);
      g.fillStyle = '#d8d6c4'; g.beginPath(); g.arc(cx, cy + 6, 21, Math.PI, 0); g.fill();
      ge.fillStyle = x % 2 ? '#3a5a3a' : '#555'; ge.beginPath(); ge.arc(cx, cy + 6, 21, Math.PI, 0); ge.fill();
      g.strokeStyle = '#222'; g.lineWidth = 1; for (let k = 0; k <= 8; k++) { const a = Math.PI + k / 8 * Math.PI; g.beginPath(); g.moveTo(cx + Math.cos(a) * 15, cy + 6 + Math.sin(a) * 15); g.lineTo(cx + Math.cos(a) * 20, cy + 6 + Math.sin(a) * 20); g.stroke(); }
      const a = Math.PI + (0.2 + r() * 0.6) * Math.PI; g.strokeStyle = '#a01010'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy + 6); g.lineTo(cx + Math.cos(a) * 19, cy + 6 + Math.sin(a) * 19); g.stroke();
    }
    // button grid
    for (let y = 0; y < 3; y++) for (let x = 0; x < 6; x++) {
      const bx = 290 + x * 34, by = 30 + y * 44, lit = r() < 0.35, col = ['#c02818', '#d8b040', '#d8d8c8', '#30a040'][(r() * 4) | 0];
      g.fillStyle = '#2a2a24'; g.fillRect(bx - 2, by - 2, 28, 28); g.fillStyle = lit ? col : '#77756a'; g.fillRect(bx, by, 24, 24);
      if (lit) { ge.fillStyle = col; ge.fillRect(bx, by, 24, 24); }
    }
    // knobs & switches rows
    for (let x = 0; x < 14; x++) { g.fillStyle = '#1d1d1a'; g.beginPath(); g.arc(30 + x * 34, 210, 11, 0, 7); g.fill(); g.fillStyle = '#c8c2b0'; g.fillRect(28 + x * 34, 196, 4, 12); }
    // keyboard
    g.fillStyle = '#cfc8b4'; g.fillRect(250, 300, 240, 110); for (let y = 0; y < 5; y++) for (let x = 0; x < 15; x++) { g.fillStyle = '#e6e0cc'; g.fillRect(256 + x * 15.5, 306 + y * 20, 12, 15); g.fillStyle = '#9a9484'; g.fillRect(256 + x * 15.5, 318 + y * 20, 12, 3); }
    // lamp column
    for (let y = 0; y < 8; y++) { const lit = y % 3 !== 1; g.fillStyle = lit ? '#e07060' : '#5a3030'; g.fillRect(470, 20 + y * 30, 20, 12); if (lit) { ge.fillStyle = '#ff5040'; ge.fillRect(470, 20 + y * 30, 20, 12); } }
    // labels
    g.fillStyle = '#1a1a14'; g.font = 'bold 14px Oswald, sans-serif'; ['ГЦН-1', 'ГЦН-2', 'АЗ-5', 'СУЗ', 'ДРЕГ', 'БЩУ-4'].forEach((t, i) => g.fillText(t, 20 + i * 80, 260));
    g.fillStyle = '#b01010'; g.fillRect(20, 300, 90, 90); g.fillStyle = '#ffe'; g.font = 'bold 26px Oswald'; g.fillText('АЗ-5', 34, 356); ge.fillStyle = '#601010'; ge.fillRect(20, 300, 90, 90);
    TEXC.panel = ctex(c); TEXC.panelE = ctex(ce);
  }
  // CRT text
  {
    const [c, g] = cv(256); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#8f8'; g.font = '12px monospace'; const r = rnd(21);
    for (let y = 0; y < 18; y++) { let s = ''; for (let k = 0; k < 30; k++) s += r() < 0.15 ? ' ' : '0123456789ABCDEF:.-'[(r() * 19) | 0]; g.globalAlpha = 0.5 + r() * 0.5; g.fillText(s, 6, 14 + y * 13.5); }
    TEXC.crt = ctex(c);
  }
  // chalkboard
  {
    const [c, g] = cv(512, 256); g.fillStyle = '#1f2a22'; g.fillRect(0, 0, 512, 256); const r = rnd(3);
    for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(200,210,200,${r() * 0.05})`; g.fillRect(r() * 512, r() * 256, 30 + r() * 80, 10 + r() * 20); }
    g.fillStyle = 'rgba(230,235,225,.85)'; g.font = '28px Georgia, serif'; g.fillText('26 апреля', 30, 50); g.font = '22px Georgia, serif'; g.fillText('Классная работа', 30, 90);
    g.fillText('E = mc²   ☢', 300, 60); g.font = 'bold 30px Georgia'; g.fillStyle = 'rgba(200,40,30,.8)'; g.fillText('НЕ ВОЗВРАЩАЙСЯ', 40, 200);
    TEXC.chalk = ctex(c, true, false);
  }
  // radiation warning sign
  {
    const [c, g] = cv(256); g.fillStyle = '#e6c228'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#111'; g.fillRect(0, 0, 256, 10); g.fillRect(0, 246, 256, 10); g.fillRect(0, 0, 10, 256); g.fillRect(246, 0, 10, 256);
    g.save(); g.translate(128, 104); g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fill();
    for (let i = 0; i < 3; i++) { g.beginPath(); const a = -Math.PI / 2 + i * Math.PI * 2 / 3; g.moveTo(Math.cos(a - 0.52) * 22, Math.sin(a - 0.52) * 22); g.arc(0, 0, 72, a - 0.52, a + 0.52); g.arc(0, 0, 22, a + 0.52, a - 0.52, true); g.fill(); }
    g.restore(); g.font = 'bold 34px Oswald'; g.textAlign = 'center'; g.fillText('РАДИАЦИЯ', 128, 222);
    const r = rnd(6); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(110,60,20,${r() * 0.4})`; g.beginPath(); g.arc(r() * 256, r() * 256, 2 + r() * 12, 0, 7); g.fill(); }
    TEXC.radSign = ctex(c, true, false);
  }
  // propaganda poster
  {
    const [c, g] = cv(256, 384); g.fillStyle = '#c9b48a'; g.fillRect(0, 0, 256, 384); g.fillStyle = '#a3241a'; g.fillRect(0, 0, 256, 150);
    g.fillStyle = '#e8d8a8'; g.beginPath(); g.arc(128, 160, 60, Math.PI, 0); g.fill(); g.fillStyle = '#a3241a'; g.font = 'bold 40px Oswald'; g.textAlign = 'center'; g.fillText('МИРНЫЙ', 128, 270); g.fillText('АТОМ', 128, 318);
    g.fillStyle = '#222'; g.font = '18px Oswald'; g.fillText('В КАЖДЫЙ ДОМ!', 128, 360);
    const r = rnd(66); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(80,60,30,${r() * 0.3})`; g.beginPath(); g.arc(r() * 256, r() * 384, 2 + r() * 22, 0, 7); g.fill(); }
    TEXC.poster = ctex(c, true, false);
  }
  // child drawing (creepy but PEGI-12)
  {
    const [c, g] = cv(256, 192); g.fillStyle = '#ddd5c2'; g.fillRect(0, 0, 256, 192); g.lineWidth = 3;
    g.strokeStyle = '#2a6a2a'; g.beginPath(); g.moveTo(0, 160); g.lineTo(256, 160); g.stroke();
    g.fillStyle = '#7a7a7a'; g.fillRect(150, 70, 60, 90); g.fillStyle = '#c03020'; g.fillRect(150, 60, 60, 10); g.fillRect(185, 20, 10, 50);
    g.strokeStyle = '#111'; [40, 70, 100].forEach((x, i) => { g.beginPath(); g.arc(x, 115, 9, 0, 7); g.stroke(); g.beginPath(); g.moveTo(x, 124); g.lineTo(x, 150); g.moveTo(x - 10, 132); g.lineTo(x + 10, 132); g.moveTo(x, 150); g.lineTo(x - 7, 160); g.moveTo(x, 150); g.lineTo(x + 7, 160); g.stroke(); });
    g.fillStyle = '#111'; g.beginPath(); g.ellipse(120, 120, 14, 40, 0, 0, 7); g.fill(); g.fillStyle = '#9f9'; g.fillRect(114, 100, 4, 4); g.fillRect(124, 100, 4, 4);
    g.fillStyle = '#e0c020'; g.beginPath(); g.arc(30, 30, 16, 0, 7); g.fill();
    TEXC.drawing = ctex(c, true, false);
  }
  // books
  {
    const [c, g] = cv(256, 128); const r = rnd(70); let x = 0;
    while (x < 256) { const w = 6 + r() * 12; g.fillStyle = `hsl(${r() * 40 + 0},${20 + r() * 30}%,${18 + r() * 25}%)`; g.fillRect(x, 8 + r() * 20, w, 128); g.fillStyle = 'rgba(220,200,150,.4)'; g.fillRect(x + 2, 40, w - 4, 3); x += w + 1; }
    TEXC.books = ctex(c);
  }
  // lava / corium
  {
    const [c, g] = cv(256); g.fillStyle = '#0c0806'; g.fillRect(0, 0, 256, 256); const r = rnd(13);
    for (let i = 0; i < 160; i++) { const x = r() * 256, y = r() * 256, s = 3 + r() * 20; const gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, `rgba(255,${120 + r() * 100},40,${0.5 + r() * 0.5})`); gr.addColorStop(1, 'rgba(120,30,0,0)'); g.fillStyle = gr; g.fillRect(x - s, y - s, s * 2, s * 2); }
    g.strokeStyle = 'rgba(255,180,60,.7)'; for (let i = 0; i < 40; i++) { g.lineWidth = 1 + r() * 2; g.beginPath(); let x = r() * 256, y = r() * 256; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); }
    TEXC.lava = ctex(c);
  }
  // red/white stack stripes
  {
    const [c, g] = cv(64, 256); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#d8d4cc' : '#a8342a'; g.fillRect(0, i * 32, 64, 32); }
    const r = rnd(2); for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(60,50,40,${r() * 0.25})`; g.fillRect(r() * 64, r() * 256, 2 + r() * 10, 2 + r() * 30); }
    TEXC.stackStripes = ctex(c);
  }
  // lettering atlas: big words for signs (white on transparent), rows
  {
    const [c, g] = cv(1024, 512); g.fillStyle = '#e8e4d8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const words = ['ПРИПЯТЬ', 'ЕНЕРГЕТИК', 'ПОЛIССЯ', 'ЧАЕС iм. В.I. ЛЕНIНА', 'ШКОЛА №3', 'МСЧ-126', 'ЛАЗУРНЫЙ', 'ЯНОВ'];
    words.forEach((w, i) => { g.font = `bold ${i === 3 ? 44 : 54}px Oswald, sans-serif`; g.fillText(w, 512, 32 + i * 64); });
    TEXC.letters = ctex(c, true, false);
  }
}

// wind sway for foliage (vertex), honours instancing
export function addWind(mat, strength = 1) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.time; s.uniforms.uWind = U.wind;
    s.vertexShader = 'uniform float uTime; uniform float uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
        #endif
        wp = modelMatrix * wp;
        float h = max(transformed.y, 0.0);
        float sway = (sin(uTime * 1.3 + wp.x * 0.11 + wp.z * 0.07) * 0.6 + sin(uTime * 3.1 + wp.x * 0.5) * 0.25) * uWind * ${strength.toFixed(2)};
        transformed.x += sway * h * 0.035; transformed.z += sway * h * 0.025; }`);
  };
  mat.customProgramCacheKey = () => 'wind' + strength;
  return mat;
}

export function particleMaterial(additive = true) {
  return new THREE.MeshBasicMaterial({ map: TEXC.particles, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, vertexColors: true, toneMapped: false, fog: false });
}
