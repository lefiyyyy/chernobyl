// Deterministic trailer capture (?capture=landscape|portrait) and stress benchmark (?bench=1).
// Frames are stepped manually (fixed dt) so the result is smooth regardless of how slow the renderer is.
import * as THREE from 'three';
import { PRESETS } from './gfx/sky.js';
import { POI } from './world/mapdata.js';
import { Audio } from './core/audio.js';

const DT = 1 / 30;
const V = new THREE.Vector3();
export function run(g, o) {
  if (o.BENCH) return bench(g, o);
  const portrait = o.CAPTURE === 'portrait';
  const I = g.Input; const P = () => g.player;
  let shot = null, t = 0, idx = -1, cam = null;
  const hideDom = () => { for (const el of document.body.children) if (el.id !== 'c' && el.tagName !== 'SCRIPT') el.style.display = 'none'; };
  const own = () => { const S = g.S; for (const k in S.weap) { S.weap[k].own = true; S.weap[k].mag = 99; } for (const k in S.ammo) S.ammo[k] = 999; S.items.grenade = 99; };
  const area = (id) => { if (g.area.id !== id) g.goArea(id, true); g.enemies.clear(); g.fx.clearArea && g.fx.clearArea(); };
  const weather = (p, storm = 0) => { g.atmo.apply(PRESETS[p]); g.atmo.storm = storm; };
  const place = (x, y, z, yaw, pitch = 0) => { const pl = P(); pl.place(x, y ?? g.area.world.ground(x, z, 500), z, yaw); pl.pitch = pitch; };
  const spawn = (k, x, y, z, op = {}) => { const e = g.enemies.spawn(k, x, y ?? g.area.world.ground(x, z, 500), z, Object.assign({ wander: false, state: 'chase' }, op)); e.alertT = 99; e.lastSeen.copy(P().pos); return e; };
  const aim = (e, k = 0.35, dy = 1.25) => { if (!e) return; const pl = P(); V.set(e.pos.x - pl.eye.x, e.pos.y + dy - pl.eye.y, e.pos.z - pl.eye.z); const yaw = Math.atan2(-V.x, -V.z), pitch = Math.atan2(V.y, Math.hypot(V.x, V.z)); let d = yaw - pl.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); pl.yaw += d * k; pl.pitch += (pitch - pl.pitch) * k; };
  const weapon = (id) => { own(); g.weapons.equip(id, true); g.weapons.reloadT = 0; };
  const fire = (on) => { I.fire = !!on; };
  const move = (fwd, sprint = false) => { I.keys.KeyW = !!fwd; I.keys.ShiftLeft = !!sprint; };
  const camAt = (px, py, pz, lx, ly, lz, fov = 55) => { cam = { p: [px, py, pz], l: [lx, ly, lz], fov }; };
  const vf = (f) => (portrait ? Math.min(92, f * 1.38) : f);

  // put every scripted scare of the plant in its 'already fired' state, except the one a shot triggers by hand
  const scare = (id) => { const S = g.S; for (const k of ['stairsound', 'wave', 'drag', 'lockers', 'blackout', 'fall', 'radio', 'whisper']) S.flags['sc_' + k] = 1; if (id) delete S.flags['sc_' + id]; S.flags.dying = 0; g.scares.enter(g.area); const o = g.scares.list.find((x) => x.id === id); if (o) o.fired = true; return o; };
  const look = (x, y, z, k = 0.3) => aim({ pos: { x, y, z } }, k, 0);

  const roofY = () => g.areas.outdoor.roofY;
  const SHOTS = [
    { name: 'heli_land', dur: 1.8, setup() { area('outdoor'); weather('overcast'); g.heli.visible = true; g.hideVM = true; place(338, roofY(), 150, 0); spawn('raven', 343, roofY(), 147); },
      pre(t) { const L = g.areas.outdoor.roofLand, k = Math.min(1, (t + 1.2) / 3.0), e = 1 - Math.pow(1 - k, 2.2); const h = g.heli;
        h.position.set(L.x - 60 * (1 - e), L.y + 0.3 + 26 * (1 - e) * (1 - e), L.z - 48 * (1 - e)); h.rotation.set(-0.22 * (1 - e) + 0.1 * Math.sin(t * 2), Math.atan2(60, 48), 0.05 * Math.sin(t * 1.5));
        if (Math.random() < 0.55) g.fx.tracer(L.x - 14 + Math.random() * 4, L.y + 1.3, L.z - 20, 0.6 + Math.random() * 0.2, 0.25 + Math.random() * 0.1, 0.75, 46);
        if (t > 0.4 && Math.random() < 0.2) g.fx.sparksBurst(h.position.x + (Math.random() - 0.5) * 2, h.position.y + 2.2, h.position.z + (Math.random() - 0.5) * 3, 18);
        camAt(L.x - 22 + t * 2.5, L.y + 2.2 + t * 0.4, L.z - 4 - t * 1.5, h.position.x, h.position.y + 2, h.position.z, 58); },
      done() { g.hideVM = false; g.heli.visible = false; } },
    { name: 'roof_fight', dur: 2.2, setup() { area('outdoor'); weather('overcast'); g.heli.visible = false; place(347, roofY(), 163, -2.75, 0.02); weapon('ak');
        this.a = [[351.1, 157.3], [353.9, 159.4], [348.6, 156.3]]; this.e = this.a.map(([x, z], i) => spawn('raven', x, roofY(), z, { hp: i === 2 ? 140 : 900 })); },
      pre(t) { this.e.forEach((e, i) => { if (e.dead || t < -0.2) return; const [x, z] = this.a[i]; e.pos.x = x + Math.sin(t * 1.6 + i * 2.1) * 0.9; e.pos.z = z; });
        const e = this.e.find((x) => !x.dead) || this.e[0]; aim(e, 0.26, 1.15); fire(t > 0.1); I.aim = t > 0.25; if (t > 0.9 && this.e[0].hp > 50) this.e[0].hurt(9999, null, false, false); if (t > 1.6 && this.e[1].hp > 50) this.e[1].hurt(9999, null, false, false); } },
    { name: 'drag', dur: 2.0, setup() { area('plant'); P().light = true; weapon('ak'); this.o = scare('drag'); this.f = 0; place(89.7, 0, 1.95, Math.PI + 0.06, -0.2); },
      pre(t) { if (!this.f && t > 0.2) { this.f = 1; g.scares.fire(this.o); }
        if (t > 0.35) { const m = this.o.mesh.position; look(m.x, 0.25, m.z, 0.1); } fire(t > 1.4 && t < 1.55 || t > 1.75); }, done() { fire(false); } },
    { name: 'stairs', dur: 1.2, setup() { area('plant'); scare(null); place(107.85, 16, 3.75, Math.PI, -0.35); P().light = true; weapon('ak'); this.k = 0; },
      pre(t) { const pl = P(); const wp = [[107.85, 8.55], [105.75, 8.55], [105.75, 3.75], [107.85, 3.75], [107.85, 8.55]]; const w = wp[Math.min(this.k, wp.length - 1)];
        const dx = w[0] - pl.pos.x, dz = w[1] - pl.pos.z; if (Math.hypot(dx, dz) < 0.45) this.k++; let d = Math.atan2(-dx, -dz) - pl.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); pl.yaw += d * 0.2; pl.pitch += (-0.38 - pl.pitch) * 0.2; move(true, false); },
      done() { move(false); } },
    { name: 'medroom', dur: 1.6, setup() { area('plant'); scare(null); P().light = true; weapon('ak'); place(89.0, 0, 7.6, 3.2, -0.1); this.h = spawn('husk', 88.25, 0, 14.1, { hp: 9999 }); this.h.state = 'idle'; this.h.alertT = 0; },
      pre(t) { if (t > 0.35 && this.h.state === 'idle') { this.h.state = 'chase'; this.h.alertT = 99; this.h.lastSeen.copy(P().pos); }
        move(t < 0.5); aim(this.h, 0.18, 1.2); fire(t > 0.8); if (t > 1.3 && this.h.hp > 50) this.h.hurt(99999, null, false, false); }, done() { move(false); fire(false); } },
    { name: 'fall', dur: 2.0, setup() { area('plant'); this.o = scare('fall'); this.f = 0; this.m = null; P().light = true; weapon('ak'); place(71.6, 0, 38.7, 0.96, 0.62); },
      pre(t) { if (!this.f && t > 0.05) { this.f = 1; g.scares.fire(this.o); this.m = g.scares.objs[g.scares.objs.length - 1]; }
        if (this.m && t > 0.3) { const q = this.m.position; look(q.x, Math.max(0.3, q.y + 0.2), q.z, 0.22); } } },
    { name: 'blackout', dur: 1.8, setup() { area('plant'); this.o = scare('blackout'); this.o.dur = 0.7; this.f = 0; P().light = true; weapon('ak'); place(90.6, 0, 31.7, 2.04, 0.02); },
      pre(t) { if (!this.f && t > 0.12) { this.f = 1; g.scares.fire(this.o); }
        const h = g.enemies.list.find((e) => e.active && !e.dead); if (h && t > 0.95) { aim(h, 0.2, 1.2); fire(t > 1.15); } else P().yaw += 0.003; },
      done() { fire(false); } },
    { name: 'maskroom', dur: 1.5, setup() { area('school'); place(53.25, 0, 20.5, 0, -0.12); P().light = true; weapon('toz'); this.m = spawn('maskborn', 53.25, 0, 9.5, { hp: 99999 }); },
      pre(t) { aim(this.m, 0.12, 0.5); fire(t > 0.9 && t < 1.0 || t > 1.3); }, done() { fire(false); } },
    { name: 'boss', dur: 2.4, setup() { area('plant'); scare(null); const f = g.area.boss; place(f.x - 4.5, f.y, f.z + 4.5, -0.84, 0.2); P().light = true; weapon('ak'); g.story.footPos = f; g.story.startBoss(); this.f = f; this.ex = 0; },
      pre(t) { const b = g.story.boss; if (b) { b.hp = Math.max(b.hp, 1000); aim(b, 0.15, 3.2); } fire(t > 0.3 && t < 1.5 || t > 1.9); if (!this.ex && t > 1.55) { this.ex = 1; g.explode(this.f.x + 2.5, this.f.y + 0.3, this.f.z - 1.5, 0, 1); } },
      done() { fire(false); } },
    { name: 'finale', dur: 1.0, setup() { area('outdoor'); weather('night', 1); g.hideVM = true; place(300, null, 30, 0); g.atmo.flash = 1; this.l = 0; },
      pre(t) { if (t > 0.45 && !this.l) { this.l = 1; g.atmo.flash = 1; } camAt(296 - t * 2, 6 + t * 1.2, 22 - t * 3, 360, 40, 140, 52); }, done() { g.hideVM = false; weather('overcast'); } },
  ];

  g.preRender = () => {
    const pl = P(); pl.rate = 0.1; pl.hurtT = 0; pl.shake = Math.min(pl.shake, 0.35);
    g.post.u.uRad.value = 0; g.post.u.uDamage.value = 0; g.post.u.uLowHP.value = 0;
    if (cam) { const c = g.camera; c.position.set(...cam.p); c.lookAt(...cam.l); c.fov = vf(cam.fov); c.updateProjectionMatrix(); c.updateMatrixWorld(); }
  };
  async function init() {
    o.startGame(true); g.__manual = true; hideDom(); if (Audio.ctx) Audio.ctx.suspend(); // silent videos; also keeps the audio thread from piling up while frames are slow g.director.update = () => {}; const su = g.story.update.bind(g.story); g.story.update = () => {};
    g.player.godMode = true; own(); for (let i = 0; i < 10; i++) o.renderStep(DT);
    return { shots: SHOTS.map((s) => ({ name: s.name, dur: s.dur })), w: innerWidth, h: innerHeight };
  }
  function begin(i) {
    if (shot && shot.done) shot.done(); fire(false); move(false); I.aim = false; cam = null; idx = i; shot = SHOTS[i]; t = -0.35;
    shot.setup(); for (let k = 0; k < 10; k++) { shot.pre && shot.pre(t); o.renderStep(DT); t += DT; } t = 0; return shot.name;
  }
  function frame(grab = true) {
    if (shot.pre) shot.pre(t); o.renderStep(DT); t += DT;
    return grab ? document.getElementById('c').toDataURL('image/jpeg', 0.94) : null;
  }
  window.__cap = { init, begin, frame };
  console.log('[cap] ready');
}

// --------------------------------------------------------------- stress benchmark
// Runs the heaviest scripted sequences in real time and reports frame-time percentiles,
// long main-thread stalls and any shader programs compiled mid-play (a common hitch source).
function bench(g, o) {
  const I = g.Input; const res = {};
  const seg = async (name, secs, setup, tick) => {
    setup(); await new Promise((r) => setTimeout(r, 600));
    const progs0 = g.renderer.info.programs.length; const ft = []; let last = performance.now(); const t0 = last; let stalls = 0;
    await new Promise((resolve) => { const f = () => { const n = performance.now(); ft.push(n - last); last = n; tick && tick((n - t0) / 1000); if (n - t0 < secs * 1000) requestAnimationFrame(f); else resolve(); }; requestAnimationFrame(f); });
    ft.sort((a, b) => a - b); const q = (p) => +ft[Math.min(ft.length - 1, Math.floor(ft.length * p))].toFixed(1); const med = q(0.5); for (const x of ft) if (x > med * 2.5) stalls++;
    res[name] = { frames: ft.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1), stutters: stalls, newPrograms: g.renderer.info.programs.length - progs0, calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null };
  };
  (async () => {
    o.startGame(true); g.player.godMode = true; const S = g.S; for (const k in S.weap) { S.weap[k].own = true; S.weap[k].mag = 999; } S.items.grenade = 99;
    const sp = (k, x, z, y) => { const e = g.enemies.spawn(k, x, y ?? g.area.world.ground(x, z, 500), z, { state: 'chase', wander: false }); e.alertT = 99; e.lastSeen.copy(g.player.pos); return e; };
    await seg('roof_firefight', 8, () => { g.goArea('outdoor', true); g.enemies.clear(); const L = g.areas.outdoor.roofLand; g.player.place(L.x, L.y, L.z, 2.4); g.weapons.equip('ak', true); for (let i = 0; i < 8; i++) sp(i % 3 ? 'raven' : 'husk', L.x - 10 + i * 3, L.z - 14 + (i % 2) * 4, L.y); I.fire = true; },
      (t) => { g.player.yaw = 2.4 + Math.sin(t * 1.5) * 0.6; if ((t * 10 | 0) % 25 === 0) g.explode(g.player.pos.x - 8, g.player.pos.y, g.player.pos.z - 10, 0, 1); });
    await seg('outdoor_storm_horde', 8, () => { I.fire = true; g.atmo.storm = 1; g.atmo.apply(PRESETS.overcast); g.player.place(-360, g.area.world.ground(-360, 20, 500), 20, 0); for (let i = 0; i < 14; i++) sp(['husk', 'hound', 'raven', 'brute'][i % 4], -370 + i * 2, 0 + (i % 3) * 3); },
      (t) => { g.player.yaw = Math.sin(t) * 1.2; });
    await seg('transformer_hall', 6, () => { I.fire = false; g.atmo.storm = 0; g.goArea('plant', true); g.enemies.clear(); g.player.place(67.5, 0, 24, 0); g.player.light = true; for (let i = 0; i < 6; i++) sp(i % 2 ? 'husk' : 'raven', 62 + i * 2, 12); },
      (t) => { g.player.yaw = Math.sin(t * 0.8) * 0.9; const A = g.area; if ((t * 30 | 0) % 6 === 0) { const s = A.sparks[(t * 7 | 0) % A.sparks.length]; g.fx.sparksBurst(s.x, s.y, s.z, 30); } I.fire = t > 2; });
    await seg('plant_blackout_scares', 6, () => { I.fire = false; g.enemies.clear(); const S = g.S; for (const k of ['drag', 'blackout']) delete S.flags['sc_' + k]; g.scares.enter(g.area); g.player.place(90.6, 0, 31.7, 2.04); g.player.light = true; for (const o of g.scares.list) if (o.id === 'blackout' || o.id === 'drag') { o.fired = true; g.scares.fire(o); } },
      (t) => { g.player.yaw = 2.04 + Math.sin(t * 0.9) * 0.7; I.fire = t > 2.5; });
    await seg('stairwell_descent', 5, () => { I.fire = false; g.enemies.clear(); g.player.place(107.85, 16, 3.75, Math.PI); I.keys.KeyW = true; }, (t) => { const P = g.player; if (P.pos.z > 8.3) P.yaw = 0; if (P.pos.z < 4) P.yaw = Math.PI; });
    await seg('boss_fight', 8, () => { I.keys.KeyW = false; const f = g.area.boss; g.player.place(f.x - 4.5, f.y, f.z + 4.5, -0.84); g.story.footPos = f; g.story.startBoss(); I.fire = true; },
      (t) => { if ((t * 10 | 0) % 20 === 0) g.explode(g.area.boss.x, g.area.boss.y, g.area.boss.z - 3, 0, 1); });
    await seg('school_masks', 5, () => { I.fire = false; g.goArea('school', true); g.enemies.clear(); g.player.place(53.25, 0, 20.5, 0); sp('maskborn', 53.25, 6); I.fire = true; }, () => {});
    await seg('duga_dusk_hounds', 6, () => { I.fire = false; g.goArea('outdoor', true); g.enemies.clear(); g.atmo.apply(PRESETS.dusk); const d = POI.duga; g.player.place(d.x + 6, g.area.world.ground(d.x + 6, d.z + 62, 500), d.z + 62, 0); for (let i = 0; i < 6; i++) sp('hound', d.x - 8 + i * 4, d.z + 30 + (i % 2) * 4); I.fire = true; },
      (t) => { g.player.yaw = Math.sin(t * 0.7) * 0.8; });
    I.fire = false; const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
    window.__bench = { res, mem, programs: g.renderer.info.programs.length }; console.log('[bench] ' + JSON.stringify(window.__bench));
  })();
}
