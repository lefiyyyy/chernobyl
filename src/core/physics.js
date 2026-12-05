// Collision world: Y-rotated oriented boxes in a uniform XZ grid + optional heightfield.
// Used for player/NPC capsules (circle in XZ + vertical span) and ray casts (bullets, LOS).
export class CWorld {
  constructor(cell = 8) {
    this.cell = cell; this.grid = new Map(); this.boxes = []; this.stamp = 1; this.heightFn = null; this.minY = -1e9;
    this._hit = { t: 0, nx: 0, ny: 0, nz: 0, box: null, x: 0, y: 0, z: 0 };
  }
  key(ix, iz) { return ix * 73856093 ^ iz * 19349663; }
  // center x,y,z ; half extents hx,hy,hz ; rotY
  add(x, y, z, hx, hy, hz, rot = 0, tag = null) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const b = { x, y, z, hx, hy, hz, c, s, tag, solid: true, shoot: true, m: 0, id: this.boxes.length };
    const ex = Math.abs(c) * hx + Math.abs(s) * hz, ez = Math.abs(s) * hx + Math.abs(c) * hz;
    b.ex = ex; b.ez = ez;
    const cs = this.cell;
    const x0 = Math.floor((x - ex) / cs), x1 = Math.floor((x + ex) / cs), z0 = Math.floor((z - ez) / cs), z1 = Math.floor((z + ez) / cs);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const k = this.key(ix, iz); let a = this.grid.get(k); if (!a) { a = []; this.grid.set(k, a); } a.push(b);
    }
    this.boxes.push(b);
    return b;
  }
  remove(b) { b.solid = false; b.shoot = false; }
  _each(minx, minz, maxx, maxz, f) {
    const cs = this.cell, st = ++this.stamp;
    const x0 = Math.floor(minx / cs), x1 = Math.floor(maxx / cs), z0 = Math.floor(minz / cs), z1 = Math.floor(maxz / cs);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const a = this.grid.get(this.key(ix, iz)); if (!a) continue;
      for (let i = 0; i < a.length; i++) { const b = a[i]; if (b.m === st) continue; b.m = st; if (f(b) === false) return; }
    }
  }
  // push circle (pos.x,pos.z,r) out of boxes whose vertical span intersects [feet+step, head]
  collide(pos, r, height, step = 0.45) {
    const feet = pos.y, head = pos.y + height;
    let hitWall = false;
    for (let it = 0; it < 3; it++) {
      let moved = false;
      this._each(pos.x - r, pos.z - r, pos.x + r, pos.z + r, (b) => {
        if (!b.solid) return;
        const top = b.y + b.hy, bot = b.y - b.hy;
        if (top <= feet + step || bot >= head) return;
        const dx = pos.x - b.x, dz = pos.z - b.z;
        const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
        const cx = Math.max(-b.hx, Math.min(b.hx, lx)), cz = Math.max(-b.hz, Math.min(b.hz, lz));
        let ox = lx - cx, oz = lz - cz; const d2 = ox * ox + oz * oz;
        if (d2 >= r * r) return;
        let px, pz;
        if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; px = ox * k; pz = oz * k; }
        else { // inside: push along shallowest axis
          const ax = b.hx - Math.abs(lx) + r, az = b.hz - Math.abs(lz) + r;
          if (ax < az) { px = Math.sign(lx || 1) * ax; pz = 0; } else { px = 0; pz = Math.sign(lz || 1) * az; }
        }
        pos.x += px * b.c + pz * b.s; pos.z += -px * b.s + pz * b.c; moved = true; hitWall = true;
      });
      if (!moved) break;
    }
    return hitWall;
  }
  // highest walkable surface under circle at or below y+step
  ground(x, z, y, r = 0.3, step = 0.45) {
    let g = this.heightFn ? this.heightFn(x, z) : this.minY;
    const lim = y + step;
    this._each(x - r, z - r, x + r, z + r, (b) => {
      if (!b.solid) return;
      const top = b.y + b.hy; if (top > lim || top <= g) return;
      const dx = x - b.x, dz = z - b.z; const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
      if (Math.abs(lx) <= b.hx + r * 0.5 && Math.abs(lz) <= b.hz + r * 0.5) g = top;
    });
    return g;
  }
  ceiling(x, z, y, r = 0.3) {
    let c = 1e9;
    this._each(x - r, z - r, x + r, z + r, (b) => {
      if (!b.solid) return; const bot = b.y - b.hy; if (bot < y || bot >= c) return;
      const dx = x - b.x, dz = z - b.z; const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
      if (Math.abs(lx) <= b.hx && Math.abs(lz) <= b.hz) c = bot;
    });
    return c;
  }
  // ray cast; returns hit object (reused) or null
  raycast(ox, oy, oz, dx, dy, dz, maxD, terrain = true) {
    const cs = this.cell; let best = maxD, bb = null, bnx = 0, bny = 0, bnz = 0;
    const st = ++this.stamp;
    let ix = Math.floor(ox / cs), iz = Math.floor(oz / cs);
    const stepX = dx > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
    const tdx = Math.abs(dx) > 1e-9 ? cs / Math.abs(dx) : 1e30, tdz = Math.abs(dz) > 1e-9 ? cs / Math.abs(dz) : 1e30;
    let tmx = Math.abs(dx) > 1e-9 ? ((dx > 0 ? (ix + 1) * cs - ox : ox - ix * cs) / Math.abs(dx)) : 1e30;
    let tmz = Math.abs(dz) > 1e-9 ? ((dz > 0 ? (iz + 1) * cs - oz : oz - iz * cs) / Math.abs(dz)) : 1e30;
    let tEnter = 0;
    for (let guard = 0; guard < 400; guard++) {
      const a = this.grid.get(this.key(ix, iz));
      if (a) for (let i = 0; i < a.length; i++) {
        const b = a[i]; if (b.m === st || !b.shoot) continue; b.m = st;
        // to local
        const rx = ox - b.x, rz = oz - b.z, ry = oy - b.y;
        const lox = rx * b.c - rz * b.s, loz = rx * b.s + rz * b.c;
        const ldx = dx * b.c - dz * b.s, ldz = dx * b.s + dz * b.c;
        let tmin = -1e30, tmax = 1e30, ax = -1, sg = 0;
        // x slab
        if (Math.abs(ldx) < 1e-9) { if (lox < -b.hx || lox > b.hx) continue; }
        else { let t1 = (-b.hx - lox) / ldx, t2 = (b.hx - lox) / ldx, s = -1; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; s = 1; } if (t1 > tmin) { tmin = t1; ax = 0; sg = s; } if (t2 < tmax) tmax = t2; }
        if (Math.abs(dy) < 1e-9) { if (ry < -b.hy || ry > b.hy) continue; }
        else { let t1 = (-b.hy - ry) / dy, t2 = (b.hy - ry) / dy, s = -1; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; s = 1; } if (t1 > tmin) { tmin = t1; ax = 1; sg = s; } if (t2 < tmax) tmax = t2; }
        if (Math.abs(ldz) < 1e-9) { if (loz < -b.hz || loz > b.hz) continue; }
        else { let t1 = (-b.hz - loz) / ldz, t2 = (b.hz - loz) / ldz, s = -1; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; s = 1; } if (t1 > tmin) { tmin = t1; ax = 2; sg = s; } if (t2 < tmax) tmax = t2; }
        if (tmax < tmin || tmax < 0) continue;
        const t = tmin < 0 ? 0 : tmin;
        if (t < best) {
          best = t; bb = b;
          if (ax === 1) { bnx = 0; bny = sg; bnz = 0; }
          else { const lx = ax === 0 ? sg : 0, lz = ax === 2 ? sg : 0; bnx = lx * b.c + lz * b.s; bny = 0; bnz = -lx * b.s + lz * b.c; }
        }
      }
      // advance
      if (tmx < tmz) { tEnter = tmx; tmx += tdx; ix += stepX; } else { tEnter = tmz; tmz += tdz; iz += stepZ; }
      if (tEnter > best) break;
    }
    // terrain
    if (terrain && this.heightFn) {
      let prevT = 0, step = 1.0;
      for (let t = 0.5; t < best; t += step) {
        const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
        if (y < this.heightFn(x, z)) {
          let lo = prevT, hi = t;
          for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (oy + dy * m < this.heightFn(ox + dx * m, oz + dz * m)) hi = m; else lo = m; }
          if (hi < best) { best = hi; bb = null; bnx = 0; bny = 1; bnz = 0; }
          break;
        }
        prevT = t; if (t > 30) step = 2.0;
      }
      if (bb === null && best < maxD) {
        const h = this._hit; h.t = best; h.nx = bnx; h.ny = bny; h.nz = bnz; h.box = null; h.terrain = true;
        h.x = ox + dx * best; h.y = oy + dy * best; h.z = oz + dz * best; return h;
      }
    }
    if (!bb) return null;
    const h = this._hit; h.t = best; h.nx = bnx; h.ny = bny; h.nz = bnz; h.box = bb; h.terrain = false;
    h.x = ox + dx * best; h.y = oy + dy * best; h.z = oz + dz * best;
    return h;
  }
  los(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < 0.01) return true;
    return !this.raycast(ax, ay, az, dx / d, dy / d, dz / d, d - 0.2);
  }
}
