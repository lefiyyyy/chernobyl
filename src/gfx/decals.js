import * as THREE from 'three';

// Procedural decal atlas (blood, writing, grime, spray paint) + a batched decal builder (one draw call per area).
// Atlas: 4 columns x 5 rows of 512px cells.
export const DC = {
  splat: 0, spray: 1, hands: 2, smearDown: 3, drag: 4, pool: 5, poolSmall: 6, drips: 7,
  txtDown: 8, txtHear: 9, tally: 10, txtBack: 11, boots: 12, txtBelow: 13, grime: 14, holes: 15,
  graffiti: 16, trefoil: 17, arrow: 18, txtSorry: 19,
};
const COLS = 4, ROWS = 5, S = 512;
let ATLAS = null;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export async function prepareDecals() {
  try { await Promise.race([document.fonts.load('700 120px Oswald'), new Promise((r) => setTimeout(r, 1500))]); } catch (e) {}
  ATLAS = buildAtlas();
}

function buildAtlas() {
  const cv = document.createElement('canvas'); cv.width = COLS * S; cv.height = ROWS * S;
  const x = cv.getContext('2d'); const R = rng(1986);
  const blood = (a = 1, dark = 0) => `rgba(${Math.round(56 - dark * 30)},${Math.round(6 - dark * 3)},${Math.round(5 - dark * 2)},${a})`;
  const blob = (cx, cy, r, col, irr = 0.35, n = 28) => {
    x.fillStyle = col; x.beginPath();
    const ph = [R() * 6, R() * 6, R() * 6];
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; const k = 1 + irr * (0.5 * Math.sin(a * 3 + ph[0]) + 0.3 * Math.sin(a * 7 + ph[1]) + 0.2 * Math.sin(a * 13 + ph[2])); const px = cx + Math.cos(a) * r * k, py = cy + Math.sin(a) * r * k; i ? x.lineTo(px, py) : x.moveTo(px, py); }
    x.fill();
  };
  const drop = (cx, cy, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
  const streak = (x0, y0, x1, y1, w, col) => { x.strokeStyle = col; x.lineCap = 'round'; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); };
  const drip = (px, py, len, w, col) => { streak(px, py, px + (R() - 0.5) * 3, py + len, w, col); drop(px, py + len, w * 0.75, col); };
  const erode = (ox, oy, n, rmax) => { x.save(); x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { x.fillStyle = `rgba(0,0,0,${0.15 + R() * 0.6})`; x.beginPath(); x.arc(ox + R() * S, oy + R() * S, 0.5 + R() * rmax, 0, 7); x.fill(); } x.restore(); };
  const hand = (cx, cy, rot, sc, col) => { // a smeared palm print: broad palm, long joined fingers, dry-brush gaps
    x.save(); x.translate(cx, cy); x.rotate(rot); x.scale(sc, sc); x.fillStyle = col;
    x.beginPath(); x.moveTo(-30, -26); x.quadraticCurveTo(-36, 20, -22, 40); x.quadraticCurveTo(0, 52, 24, 40); x.quadraticCurveTo(36, 10, 30, -26); x.closePath(); x.fill();
    const f = [[-24, -26, 0.12, 50, 7.5], [-8, -30, 0.03, 60, 8], [8, -30, -0.03, 62, 8], [23, -26, -0.1, 52, 7.5]];
    for (const [fx, fy, fr, fl, fw] of f) { x.save(); x.translate(fx, fy); x.rotate(fr); x.beginPath(); x.moveTo(-fw, 4); x.lineTo(-fw * 0.9, -fl + fw); x.quadraticCurveTo(0, -fl - fw * 0.6, fw * 0.9, -fl + fw); x.lineTo(fw, 4); x.closePath(); x.fill(); x.restore(); }
    x.save(); x.translate(30, 14); x.rotate(-1.05); x.beginPath(); x.ellipse(0, -18, 9, 26, 0, 0, 7); x.fill(); x.restore();
    for (let i = 0; i < 4; i++) { const fx = -24 + i * 16; x.strokeStyle = col; x.lineWidth = 5; x.beginPath(); x.moveTo(fx, 40); x.lineTo(fx + (R() - 0.5) * 6, 40 + 30 + R() * 90); x.stroke(); }
    x.restore();
  };
  const scrawl = (ox, oy, lines, size, col, drips = true, jitter = 1) => {
    x.font = `700 ${size}px Oswald, Impact, 'Arial Narrow', sans-serif`; x.textBaseline = 'alphabetic';
    lines.forEach((ln, li) => {
      const w = x.measureText(ln).width; let px = ox + (S - Math.min(w, S - 30)) / 2; const py = oy + S * (lines.length === 1 ? 0.6 : 0.42 + li * 0.36);
      const sx = Math.min(1, (S - 30) / w);
      for (const ch of ln) {
        const cw = x.measureText(ch).width * sx;
        for (let pass = 0; pass < 3; pass++) { x.save(); x.translate(px + cw / 2 + (R() - 0.5) * 3 * jitter, py + (R() - 0.5) * 8 * jitter); x.rotate((R() - 0.5) * 0.12 * jitter); x.scale(sx * (0.94 + R() * 0.1), 0.94 + R() * 0.12); x.fillStyle = col(pass); x.fillText(ch, -cw / 2 / sx, 0); x.restore(); }
        if (drips && ch !== ' ' && R() < 0.55) drip(px + cw * (0.25 + R() * 0.5), py - 4, 20 + R() * 70, 3 + R() * 4, col(0));
        px += cw;
      }
    });
  };
  const cell = (k, f) => { const ox = (k % COLS) * S, oy = Math.floor(k / COLS) * S; x.save(); x.beginPath(); x.rect(ox, oy, S, S); x.clip(); f(ox, oy); x.restore(); };

  cell(DC.splat, (ox, oy) => {
    const cx = ox + S / 2, cy = oy + S * 0.42; blob(cx, cy, 70, blood(0.92), 0.45);
    for (let i = 0; i < 70; i++) { const a = R() * 6.28, d = 60 + Math.pow(R(), 0.7) * 170, r = 1.5 + R() * 11 * (1 - d / 260); const px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d * 0.9;
      if (R() < 0.35) streak(cx + Math.cos(a) * d * 0.6, cy + Math.sin(a) * d * 0.55, px, py, r * 1.2, blood(0.85)); else drop(px, py, r, blood(0.9)); }
    for (let i = 0; i < 6; i++) drip(cx - 50 + R() * 100, cy + 30, 60 + R() * 140, 4 + R() * 5, blood(0.88));
    erode(ox, oy, 260, 3);
  });
  cell(DC.spray, (ox, oy) => {
    for (let i = 0; i < 420; i++) { const a = -0.6 + R() * 1.2, d = Math.pow(R(), 0.6) * 430; const px = ox + 40 + Math.cos(a) * d, py = oy + S / 2 + Math.sin(a) * d; drop(px, py, 0.8 + R() * 5 * (1 - d / 480), blood(0.9)); }
    for (let i = 0; i < 12; i++) { const a = -0.4 + R() * 0.8; streak(ox + 60 + R() * 60, oy + S / 2, ox + 60 + Math.cos(a) * (200 + R() * 220), oy + S / 2 + Math.sin(a) * 200, 2 + R() * 4, blood(0.75)); }
    for (let i = 0; i < 5; i++) drip(ox + 120 + R() * 280, oy + S / 2 + (R() - 0.5) * 120, 40 + R() * 90, 3, blood(0.8));
  });
  cell(DC.hands, (ox, oy) => {
    for (let i = 0; i < 4; i++) { hand(ox + 110 + (i % 2) * 230 + R() * 40, oy + 140 + Math.floor(i / 2) * 210 + R() * 40, (R() - 0.5) * 0.9, 1.1 + R() * 0.4, blood(0.55 + R() * 0.35, R() * 0.5)); }
    for (let i = 0; i < 4; i++) drip(ox + 80 + R() * 350, oy + 200 + R() * 150, 40 + R() * 80, 3, blood(0.7));
    erode(ox, oy, 900, 3.5);
  });
  cell(DC.smearDown, (ox, oy) => {
    hand(ox + S * 0.38, oy + 70, -0.15, 1.3, blood(0.85)); hand(ox + S * 0.62, oy + 95, 0.2, 1.25, blood(0.8));
    for (let y = 60; y < S - 10; y += 3) { const t = y / S, w = 150 * (1 - t * 0.35); const a = 0.55 * (1 - t * 0.6) * (0.7 + R() * 0.3); x.fillStyle = blood(a, 0.2); x.fillRect(ox + S / 2 - w / 2 + Math.sin(y * 0.03) * 10, oy + y, w, 3); }
    for (let i = 0; i < 9; i++) { const fx = ox + S / 2 - 60 + i * 15; streak(fx, oy + 110, fx + (R() - 0.5) * 18, oy + 260 + R() * 230, 3 + R() * 4, blood(0.7)); }
    erode(ox, oy, 700, 3);
  });
  cell(DC.drag, (ox, oy) => {
    for (let px = 0; px < S; px += 2) { const w = 130 + Math.sin(px * 0.02) * 30 + R() * 10; const a = 0.5 + R() * 0.25; x.fillStyle = blood(a, 0.3); x.fillRect(ox + px, oy + S / 2 - w / 2 + Math.sin(px * 0.011) * 12, 2, w); }
    for (let i = 0; i < 16; i++) { const y = oy + S / 2 + (R() - 0.5) * 140; streak(ox, y, ox + S, y + (R() - 0.5) * 20, 1.5 + R() * 4, blood(0.55, 0.4)); }
    for (let i = 0; i < 4; i++) hand(ox + 60 + R() * 400, oy + S / 2 + (R() < 0.5 ? -95 : 95), (R() - 0.5) * 2 + 1.57, 0.9, blood(0.6, 0.3));
    erode(ox, oy, 1500, 4);
  });
  cell(DC.pool, (ox, oy) => { blob(ox + S / 2, oy + S / 2, 190, blood(0.95, 0.35), 0.3); blob(ox + S / 2 + 10, oy + S / 2 - 6, 130, blood(0.98, 0.55), 0.35); for (let i = 0; i < 30; i++) { const a = R() * 6.28, d = 200 + R() * 50; drop(ox + S / 2 + Math.cos(a) * d, oy + S / 2 + Math.sin(a) * d, 2 + R() * 7, blood(0.9, 0.3)); } });
  cell(DC.poolSmall, (ox, oy) => { blob(ox + S / 2, oy + S / 2, 110, blood(0.95, 0.4), 0.5); for (let i = 0; i < 40; i++) { const a = R() * 6.28, d = 120 + R() * 120; drop(ox + S / 2 + Math.cos(a) * d, oy + S / 2 + Math.sin(a) * d, 1.5 + R() * 9, blood(0.9, 0.2)); } erode(ox, oy, 200, 3); });
  cell(DC.drips, (ox, oy) => { for (let px = 0; px < S; px += 2) { x.fillStyle = blood(0.7 + R() * 0.2); x.fillRect(ox + px, oy, 2, 26 + Math.sin(px * 0.05) * 10 + R() * 8); } for (let i = 0; i < 26; i++) drip(ox + 10 + R() * (S - 20), oy + 20, 60 + Math.pow(R(), 1.6) * 420, 3 + R() * 6, blood(0.85)); });
  const bcol = (p) => blood(p === 0 ? 0.85 : 0.35, p * 0.3);
  cell(DC.txtDown, (ox, oy) => scrawl(ox, oy, ['НЕ ИДИ', 'ВНИЗ'], 150, bcol));
  cell(DC.txtHear, (ox, oy) => scrawl(ox, oy, ['THEY HEAR', 'YOU'], 140, bcol));
  cell(DC.tally, (ox, oy) => {
    for (let g = 0; g < 5; g++) { const gx = ox + 30 + (g % 3) * 160, gy = oy + 30 + Math.floor(g / 3) * 120; for (let i = 0; i < 4; i++) streak(gx + i * 26, gy, gx + i * 26 + (R() - 0.5) * 8, gy + 90, 7, blood(0.8)); if (g < 4) streak(gx - 10, gy + 70, gx + 100, gy + 15, 7, blood(0.8)); }
    x.save(); x.translate(0, 120); scrawl(ox, oy, ['ПОМОГИТЕ'], 110, bcol); x.restore();
  });
  cell(DC.txtBack, (ox, oy) => scrawl(ox, oy, ['TURN', 'BACK'], 165, bcol));
  cell(DC.boots, (ox, oy) => {
    for (let i = 0; i < 7; i++) { const t = i / 6; const px = ox + 60 + t * 390, py = oy + 440 - t * 380 + (i % 2 ? -26 : 26); x.save(); x.translate(px, py); x.rotate(-0.78 + Math.PI / 2); x.fillStyle = blood(0.75 - t * 0.45, 0.3);
      x.beginPath(); x.ellipse(0, -18, 17, 30, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(0, 30, 14, 17, 0, 0, 7); x.fill(); x.restore(); }
    erode(ox, oy, 1200, 2.5);
  });
  cell(DC.txtBelow, (ox, oy) => scrawl(ox, oy, ['ОНО', 'ВНИЗУ'], 160, bcol));
  cell(DC.grime, (ox, oy) => {
    for (let i = 0; i < 70; i++) { const px = ox + R() * S, len = 80 + Math.pow(R(), 0.7) * 420, w = 3 + R() * 26; const gr = x.createLinearGradient(0, oy, 0, oy + len); gr.addColorStop(0, `rgba(22,18,12,${0.25 + R() * 0.35})`); gr.addColorStop(1, 'rgba(22,18,12,0)'); x.fillStyle = gr; x.fillRect(px, oy, w, len); }
    erode(ox, oy, 500, 4);
  });
  cell(DC.holes, (ox, oy) => {
    for (let i = 0; i < 22; i++) { const px = ox + 80 + R() * 350, py = oy + 80 + R() * 350, r = 5 + R() * 6;
      x.fillStyle = 'rgba(150,140,125,0.55)'; blob(px, py, r * 3.2, 'rgba(160,150,135,0.45)', 0.6, 14); drop(px, py, r * 1.6, 'rgba(40,34,28,0.85)'); drop(px, py, r * 0.9, 'rgba(8,6,5,0.98)');
      for (let k = 0; k < 5; k++) { const a = R() * 6.28; streak(px, py, px + Math.cos(a) * r * 4, py + Math.sin(a) * r * 4, 1.2, 'rgba(30,26,22,0.6)'); } }
  });
  cell(DC.graffiti, (ox, oy) => { scrawl(ox, oy, ['ЗОНА', '26.04.86'], 150, (p) => p === 0 ? 'rgba(14,14,14,0.92)' : 'rgba(14,14,14,0.25)', false, 0.4); for (let i = 0; i < 20; i++) drip(ox + 40 + R() * 430, oy + 120 + R() * 300, 20 + R() * 60, 2, 'rgba(14,14,14,0.7)'); });
  cell(DC.trefoil, (ox, oy) => {
    const cx = ox + S / 2, cy = oy + S / 2; x.fillStyle = 'rgba(214,170,30,0.9)'; x.beginPath(); x.arc(cx, cy, 220, 0, 7); x.fill();
    x.fillStyle = 'rgba(16,14,12,0.95)'; drop(cx, cy, 34, 'rgba(16,14,12,0.95)');
    for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 3; x.beginPath(); x.moveTo(cx + Math.cos(a - 0.52) * 55, cy + Math.sin(a - 0.52) * 55); x.arc(cx, cy, 195, a - 0.52, a + 0.52); x.arc(cx, cy, 55, a + 0.52, a - 0.52, true); x.fill(); }
    erode(ox, oy, 1600, 4);
  });
  cell(DC.arrow, (ox, oy) => {
    x.fillStyle = 'rgba(170,20,14,0.9)'; x.beginPath(); x.moveTo(ox + 40, oy + 215); x.lineTo(ox + 320, oy + 205); x.lineTo(ox + 315, oy + 120); x.lineTo(ox + 470, oy + 256); x.lineTo(ox + 318, oy + 392); x.lineTo(ox + 322, oy + 305); x.lineTo(ox + 42, oy + 298); x.closePath(); x.fill();
    for (let i = 0; i < 9; i++) drip(ox + 60 + R() * 380, oy + 300, 20 + R() * 90, 3, 'rgba(150,16,10,0.75)'); erode(ox, oy, 600, 3);
  });
  cell(DC.txtSorry, (ox, oy) => scrawl(ox, oy, ['ПРОСТИ', 'МАМА'], 150, bcol));
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

let MATL = null;
function decalMat() {
  if (MATL) return MATL;
  if (!ATLAS) ATLAS = buildAtlas();
  MATL = new THREE.MeshStandardMaterial({ map: ATLAS, color: 0xa8a8a8, transparent: true, depthWrite: false, roughness: 0.32, metalness: 0, envMapIntensity: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  return MATL;
}

export class Decals {
  constructor() { this.p = []; this.n = []; this.uv = []; this.ix = []; }
  quad(c, u, v, n, cell, flip = false) {
    const b = this.p.length / 3; const col = cell % COLS, row = Math.floor(cell / COLS); const e = 0.004;
    const u0 = col / COLS + e, u1 = (col + 1) / COLS - e, v1 = 1 - row / ROWS - e, v0 = 1 - (row + 1) / ROWS + e;
    const cs = [[-1, -1, flip ? u1 : u0, v0], [1, -1, flip ? u0 : u1, v0], [1, 1, flip ? u0 : u1, v1], [-1, 1, flip ? u1 : u0, v1]];
    for (const [a, bb, tu, tv] of cs) { this.p.push(c.x + u.x * a + v.x * bb, c.y + u.y * a + v.y * bb, c.z + u.z * a + v.z * bb); this.n.push(n.x, n.y, n.z); this.uv.push(tu, tv); }
    this.ix.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  // vertical decal on a wall whose room-side normal is (sin yaw, 0, cos yaw)
  wall(x, y, z, yaw, w, h, cell, rot = 0, flip = false) {
    const s = Math.sin(yaw), c = Math.cos(yaw); const n = new THREE.Vector3(s, 0, c);
    const U = new THREE.Vector3(c, 0, -s), V = new THREE.Vector3(0, 1, 0);
    const u = U.clone().multiplyScalar(Math.cos(rot)).addScaledVector(V, Math.sin(rot)).multiplyScalar(w / 2), v = V.clone().multiplyScalar(Math.cos(rot)).addScaledVector(U, -Math.sin(rot)).multiplyScalar(h / 2);
    this.quad(new THREE.Vector3(x + s * 0.012, y, z + c * 0.012), u, v, n, cell, flip);
  }
  floor(x, y, z, rot, w, h, cell, flip = false) {
    const u = new THREE.Vector3(Math.cos(rot), 0, Math.sin(rot)).multiplyScalar(w / 2), v = new THREE.Vector3(Math.sin(rot), 0, -Math.cos(rot)).multiplyScalar(h / 2);
    this.quad(new THREE.Vector3(x, y + 0.008, z), u, v, new THREE.Vector3(0, 1, 0), cell, flip);
  }
  // chain of drag-trail quads along a polyline of [x, z] points
  trail(pts, y, w = 0.75) {
    for (let i = 0; i < pts.length - 1; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1]; const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz); if (L < 0.05) continue; const rot = Math.atan2(dz, dx);
      for (let s = 0; s < L; s += 1.3) { const k = Math.min(1.3, L - s); const cx = x0 + dx / L * (s + k / 2), cz = z0 + dz / L * (s + k / 2); this.floor(cx, y + i * 0.0004, cz, rot, k + 0.25, w, DC.drag, (i + Math.floor(s)) % 2 === 1); } }
  }
  build(parent) {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.ix); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, decalMat()); m.renderOrder = 2; m.receiveShadow = true; m.castShadow = false; m.name = 'decals'; parent.add(m);
    this.p = []; this.n = []; this.uv = []; this.ix = []; return m;
  }
}
