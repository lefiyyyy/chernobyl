import * as THREE from 'three';
import { SDK } from './core/sdk.js';
import { Audio } from './core/audio.js';
import { Input } from './core/input.js';
import { Post } from './gfx/post.js';
import { U, MAT, TEXC, loadTextures, buildCanvasTextures } from './gfx/materials.js';
import { Atmosphere, PRESETS } from './gfx/sky.js';
import { FACADE_LIGHT } from './gfx/facade.js';
import { buildOutdoor } from './world/outdoor.js';
import { buildInterior, LEVELS } from './world/interiors.js';
import { POI } from './world/mapdata.js';
import { Player, setNotify } from './game/player.js';
import { Weapons } from './game/weapons.js';
import { Enemies } from './game/enemies.js';
import { FX, makeShaft } from './game/fx.js';
import { Story, Director, newState, STAGES } from './game/story.js';
import { TIPS, WEAPONS, ITEMS } from './game/data.js';
import { buildHeli } from './game/heli.js';
import { loadModels } from './gfx/models.js';
import { prepareDecals } from './gfx/decals.js';
import { Scares } from './game/scares.js';
import { HUD } from './ui/hud.js';

const $ = (id) => document.getElementById(id);
const URLQ = new URLSearchParams(location.search);
const CAPTURE = URLQ.get('capture'); const BENCH = URLQ.get('bench');

// ------------------------------------------------------------ quality tiers
const TIERS = {
  low: { shadows: true, shadowSize: 1024, shadowRange: 38, msaa: 0, bloomLevels: 3, sharpen: 0.55, terrainRes: 200, grass: true, grassGrid: 90, grassSpacing: 0.62, grassShadow: false, trees: 4200, texSize: 512, aniso: 2, particles: 700, rain: 2200, lights: 4, dprCap: 1.0, flashShadow: false, far: 700 },
  med: { shadows: true, shadowSize: 2048, shadowRange: 50, msaa: 2, bloomLevels: 4, sharpen: 0.45, terrainRes: 280, grass: true, grassGrid: 130, grassSpacing: 0.55, grassShadow: true, trees: 7500, texSize: 1024, aniso: 4, particles: 1200, rain: 4000, lights: 6, dprCap: 1.25, flashShadow: false, far: 900 },
  high: { shadows: true, shadowSize: 2048, shadowRange: 62, msaa: 4, bloomLevels: 5, sharpen: 0.35, terrainRes: 340, grass: true, grassGrid: 170, grassSpacing: 0.5, grassShadow: true, trees: 11000, texSize: 1024, aniso: 8, particles: 1600, rain: 6000, lights: 10, dprCap: 1.6, flashShadow: true, far: 1100 },
};
function pickTier() {
  const saved = SDK.getItem('quality'); if (saved && TIERS[saved]) return saved;
  if (URLQ.get('q') && TIERS[URLQ.get('q')]) return URLQ.get('q');
  if (SDK.isTouch) return 'low';
  let gpu = ''; try { const c = document.createElement('canvas').getContext('webgl2'); const ext = c && c.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? String(c.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''; } catch (e) {}
  const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 4;
  if (/swiftshader|llvmpipe|software|mali-4|adreno \(tm\) 3/i.test(gpu)) return 'low';
  if (/intel|uhd|iris|hd graphics|mali|adreno|powervr|apple gpu/i.test(gpu) || mem <= 4 || cores <= 4) return 'med';
  return 'high';
}

// ------------------------------------------------------------ game object
const g = window.__game = {
  S: null, area: null, areas: {}, paused: true, pauseReasons: new Set(), time: 0, fov: 74, combatPulse: 0, presets: PRESETS,
  get isTouch() { return SDK.isTouch; },
};
let renderer, scene, camera, post, atmo, q, tierName, inHemi, muzzleL, lightPool = [];
let acc = 0, last = 0, started = false, fps = 60, frameMs = [], perfT = 0, perfLevel = 0, heli = null, intro = null, lastSave = 0, deadT = 0, useHold = 0, curInter = null;
const T0 = performance.now();
const loadText = (t) => { $('loadText').textContent = t; if (BENCH || CAPTURE || URLQ.get('debug')) console.log('[load]', t, Math.round(performance.now() - T0) + 'ms'); };
const loadBar = (p) => { $('loadFill').style.width = (p * 100).toFixed(0) + '%'; };
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

async function boot() {
  $('loadTip').textContent = TIPS[(Math.random() * TIPS.length) | 0];
  await SDK.init(); SDK.loadingStart();
  tierName = pickTier(); q = Object.assign({}, TIERS[tierName]);
  renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false, preserveDrawingBuffer: !!CAPTURE });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;
  q.dpr = Math.min(window.devicePixelRatio || 1, q.dprCap); if (CAPTURE) q.dpr = 1;
  renderer.setPixelRatio(q.dpr);
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
  camera = new THREE.PerspectiveCamera(g.fov, 1, 0.08, q.far); scene.add(camera);
  g.TEXC = TEXC; g.Input = Input; g.scene = scene; g.camera = camera; g.renderer = renderer; g.q = q;
  post = new Post(renderer, q); g.post = post;
  Audio.init(); Audio.applyVolume();
  const settings = JSON.parse(SDK.getItem('settings') || '{}');
  Input.sens = settings.sens || 1; Input.invertY = !!settings.inv; Audio.volume = settings.vol ?? 0.85; Audio.musicVolume = settings.mus ?? 0.6; Audio.applyVolume();
  Input.init($('c'), SDK.isTouch);
  // ---- assets
  loadText('LOADING SOUNDS'); const aP = Audio.loadAll((p) => loadBar(0.05 + p * 0.2));
  buildCanvasTextures(q); loadBar(0.08);
  loadText('LOADING TEXTURES'); await loadTextures(q, (p) => loadBar(0.1 + p * 0.25));
  loadText('LOADING MODELS'); await loadModels(q, (p) => loadBar(0.35 + p * 0.1));
  await aP; await prepareDecals();
  loadText('BUILDING THE ZONE'); await frame();
  atmo = new Atmosphere(scene, renderer, q); g.atmo = atmo; atmo.onLightning = () => { Audio.play('thunder', { vol: 0.8, delay: 0.6 + Math.random() * 1.5 }); };
  inHemi = new THREE.HemisphereLight(0x4a5a58, 0x15130f, 0); scene.add(inHemi);
  muzzleL = new THREE.PointLight(0xffa860, 0, 14, 2); scene.add(muzzleL);
  for (let i = 0; i < q.lights; i++) { const l = new THREE.PointLight(0xffe0b0, 0, 12, 2); l.userData.v = null; scene.add(l); lightPool.push(l); }
  const outdoor = buildOutdoor(q); g.areas.outdoor = outdoor; scene.add(outdoor.group); loadBar(0.6); await frame();
  for (const id of Object.keys(LEVELS)) { loadText('BUILDING ' + LEVELS[id].name.toUpperCase()); const a = buildInterior(id); g.areas[id] = a; scene.add(a.group); a.group.visible = false; await frame(); }
  loadBar(0.7);
  // shafts & fires as visuals
  for (const id in g.areas) { const A = g.areas[id]; for (const s of A.shafts || []) { const m = makeShaft(s); A.group.add(m); } }
  // ---- systems
  g.player = new Player(camera); g.player.setShadow(q.flashShadow, 512);
  g.fx = new FX(scene, q); g.enemies = new Enemies(g); g.weapons = new Weapons(g); g.hud = new HUD(g); g.director = new Director(g); g.story = new Story(g); g.scares = new Scares(g);
  setNotify((t) => g.hud.notify(t, 3, 'bad'));
  g.fx.onSpark = (s) => { Audio.play('spark', { pos: s, vol: 0.9, vary: 0.2 }); const l = lightPool[lightPool.length - 1]; if (l) { l.userData.sparkT = 0.18; l.position.set(s.x, s.y, s.z); l.color.setHex(0xa0c8ff); } };
  heli = buildHeli(); scene.add(heli); heli.visible = false; g.heli = heli; g.post = post; g.setupArea = setupArea;
  // ---- warm up: compile every shader in every area so nothing hitches mid-game
  loadText('COMPILING SHADERS'); await frame();
  g.enemies.prewarm({ husk: 4, raven: 3, hound: 3, wraith: 2, brute: 1, maskborn: 1, shepherd: 1, ally: 1, civ_petro: 1, civ_yuri: 1, civ_sych: 1, civ_nadia: 1, civ_lyosha: 1 });
  const warm = []; for (const k in g.enemies.pool) for (const e of g.enemies.pool[k]) { e.spawn(POI.lz.x + warm.length, 0, POI.lz.z); warm.push(e); }
  resize();
  for (const id in g.areas) g.areas[id].group.visible = true;
  heli.visible = true; g.fx.add.mesh.geometry.instanceCount = 1; g.fx.alpha.mesh.geometry.instanceCount = 1;
  // compile against the HDR scene target the game actually renders into (linear output), not the canvas (sRGB output):
  // three.js keys programs on the output colour space, so compiling for the canvas would warm the wrong variants
  renderer.setRenderTarget(post.sceneRT);
  try { if (renderer.compileAsync) await renderer.compileAsync(scene, camera); else renderer.compile(scene, camera); } catch (e) { renderer.compile(scene, camera); }
  try { renderer.compile(g.weapons.scene, g.weapons.cam); } catch (e) {}
  renderer.setRenderTarget(null);
  loadBar(0.85); await frame();
  // render once offscreen per area to upload buffers / textures
  for (const id in g.areas) { for (const k in g.areas) g.areas[k].group.visible = k === id; const A = g.areas[id]; const sp = id === 'outdoor' ? { x: POI.lz.x, y: 2, z: POI.lz.z } : A.spawn; camera.position.set(sp.x, (sp.y || 0) + 1.6, sp.z); camera.lookAt(sp.x, (sp.y || 0) + 1.6, sp.z - 5); camera.updateMatrixWorld(); post.render(scene, camera, g.weapons.scene, g.weapons.cam); await frame(); }
  for (const e of warm) e.despawn(); heli.visible = false; g.fx.add.mesh.geometry.instanceCount = 0; g.fx.alpha.mesh.geometry.instanceCount = 0;
  for (const id in g.areas) g.areas[id].group.visible = false;
  loadBar(1); loadText('READY');
  SDK.loadingStop();
  window.addEventListener('resize', resize); window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  setupMenus();
  Input.onPointerUnlock = () => { if (started && !g.paused && !intro && !SDK.isTouch) openPause(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && started && !g.paused && !intro) openPause(); });
  requestAnimationFrame(loop);
  if (CAPTURE || BENCH) { const m = await import('./capture.js'); m.run(g, { CAPTURE, BENCH, startGame, goArea, renderStep }); return; }
  const sb = $('startBtn'); sb.classList.remove('hidden'); sb.focus();
  sb.addEventListener('click', () => { Audio.ctx && Audio.ctx.resume(); $('loading').classList.add('hidden'); const has = SDK.getItem('save'); if (has) openMainMenu(); else startGame(true); });
}

// ------------------------------------------------------------ resize (always native CSS resolution or better)
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  post.setSize(Math.floor(w * renderer.getPixelRatio()), Math.floor(h * renderer.getPixelRatio()));
  g.fov = w / h < 1.2 ? 82 : 74;
  $('rotate').classList.toggle('hidden', !(SDK.isTouch && h > w * 1.1));
}

// ------------------------------------------------------------ areas
function setupArea(id) {
  const A = g.areas[id]; g.area = A; g.S.area = id;
  for (const k in g.areas) g.areas[k].group.visible = k === id;
  g.enemies.clear(); g.fx.clearArea(); g.director.reset();
  const out = id === 'outdoor';
  atmo.setOutdoor(out);
  if (out) {
    atmo.apply(atmo.cur); atmo.sun.shadow.autoUpdate = true; inHemi.intensity = 0; scene.background.setHex(0x000000);
    for (const f of A.fires) g.fx.addFire(f.x, f.y, f.z, 1);
    A.vlights = A.fires.map((f) => ({ x: f.x, y: f.y + 0.8, z: f.z, color: 0xff8a3a, intensity: 60, range: 20, flicker: true }));
    for (const s of A.sparks) g.fx.sparkSrc.push(s);
    Audio.setAmbience({ wind: 0.5, drip: 0, elec: 0, darkamb: atmo.cur === PRESETS.night ? 0.6 : 0.45 }, 2); Audio.setReverb(0.12);
    FACADE_LIGHT.value = atmo.cur === PRESETS.night ? 0.25 : 1;
  } else {
    const d = A.def; atmo.sun.intensity = 0; atmo.hemi.intensity = 0; atmo.sun.shadow.autoUpdate = false; atmo.sun.shadow.needsUpdate = false;
    inHemi.color.setHex(d.amb[0]); inHemi.groundColor.setHex(d.amb[1]); inHemi.intensity = d.amb[2] * 5.4;
    atmo.fog.color.setHex(d.fog[0]); atmo.fog.density = d.fog[1]; scene.environmentIntensity = d.env; scene.background.setHex(d.fog[0]);
    for (const s of A.sparks) g.fx.sparkSrc.push(s);
    Audio.setAmbience(Object.assign({ wind: 0, drip: 0, elec: 0, darkamb: 0.55 }, d.ambience), 2); Audio.setReverb(d.reverb);
  }
  g.fx.setFogColor(atmo.fog.color);
  for (const l of lightPool) { l.intensity = 0; l.userData.v = null; }
  g.story.enterArea(A); g.scares.enter(A); g.hud.dirty = true;
  // objects the story/scripted scenes add on entry get their shaders compiled now, during the transition, not mid-fight
  { const hid = []; A.group.traverse((o) => { if (!o.visible) { hid.push(o); o.visible = true; } }); // LOD / distance-hidden props too
    renderer.setRenderTarget(post.sceneRT); try { renderer.compile(scene, camera); } catch (e) {} renderer.setRenderTarget(null); for (const o of hid) o.visible = false; }
}
function goArea(id, instant, entry) {
  const S = g.S; const from = g.area ? g.area.id : 'outdoor';
  if (from === 'outdoor' && g.player) g.lastOutdoor = g.player.pos.clone();
  const doIt = () => {
    if (id === 'outdoor') rollWeather();
    setupArea(id); const A = g.area;
    if (id === 'outdoor') {
      const door = { hospital: [POI.hospital.door.x, POI.hospital.door.z + 3.5, 0], school: [POI.school.door.x, POI.school.door.z + 3.5, 0], plant: [POI.ab.door.x, POI.ab.door.z - 3.5, Math.PI], bunker: [POI.dugaBunker.door.x, POI.dugaBunker.door.z + 3.5, 0] }[from];
      if (entry === 'roof') place(POI.roof.door.x - 2.4, POI.roof.door.z, Math.PI / 2);
      else if (door && from !== 'outdoor') place(door[0], door[1], door[2]); else if (S.pos) place(S.pos[0], S.pos[1], S.pos[2] || 0); else place(POI.roof.x + 4, POI.roof.z + 2, -0.9);
      if (from === 'plant' && entry !== 'roof' && S.stage === 0) { g.story.setStage(1); g.story.radio("Kestrel, you made it through. Orlova here. There's a samosel — an old resettler called Petro — west of Yanov station. Look for chimney smoke. He knows the Zone.", 8); }
    } else { const sp = (entry === 'roof' && A.roofSpawn) || A.spawn; g.player.place(sp.x, sp.y, sp.z, sp.yaw ?? Math.PI); }
    Audio.play('door', { vol: 0.7 }); save();
  };
  if (instant) { doIt(); return; }
  $('fade').classList.add('on'); g.setPaused(true, 'fade');
  setTimeout(() => { doIt(); setTimeout(() => { $('fade').classList.remove('on'); g.setPaused(false, 'fade'); }, 120); }, 380);
}
function place(x, z, yaw) { const y = g.area.world.ground(x, z, 500); g.player.place(x, y, z, yaw); }
g.goArea = goArea;
g.teleport = (x, y, z, yaw) => { $('fade').classList.add('on'); setTimeout(() => { g.player.place(x, y, z, yaw); Audio.play('step_c'); setTimeout(() => $('fade').classList.remove('on'), 150); }, 300); };
function rollWeather() {
  const S = g.S; const stage = S.stage; let p = PRESETS.overcast, storm = 0;
  if (stage >= 2) { const r = Math.floor(S.time / 300) % 5; p = [PRESETS.overcast, PRESETS.dusk, PRESETS.overcast, PRESETS.night, PRESETS.dusk][r]; storm = r === 2 ? 1 : 0; }
  if (S.stage === 4 || S.stage === 5) p = PRESETS.dusk; // Duga at sunset
  atmo.cur = p; atmo.storm = storm; U.wind.value = storm ? 2.2 : 1;
}

// ------------------------------------------------------------ game state
function save() { if (!g.S || CAPTURE) return; const P = g.player; const S = g.S; S.hp = P.hp; S.dose = P.dose; S.filter = P.filter; S.mask = P.mask; S.cur = g.weapons.cur; if (g.area && g.area.id === 'outdoor') S.pos = [P.pos.x, P.pos.z, P.yaw]; try { SDK.setItem('save', JSON.stringify(S)); } catch (e) {} lastSave = g.time; }
g.save = save;
function loadState() { try { const s = JSON.parse(SDK.getItem('save')); if (s && s.v === 3) return s; } catch (e) {} return null; }
function startGame(fresh, keep) {
  const S = g.S = fresh ? newState(keep ? (keep.ng || 0) + 1 : 0, keep) : (loadState() || newState());
  $('menu').classList.add('hidden'); $('ending').classList.add('hidden'); $('death').classList.add('hidden');
  const P = g.player; P.dead = false; P.hp = S.hp || 100; P.dose = S.dose || 0; P.filter = S.filter ?? 120; P.mask = false; P.arts = S.arts; P.armor = S.armor; P.light = false;
  g.weapons.equip(S.weap[S.cur] && S.weap[S.cur].own ? S.cur : 'pm', true); g.weapons.reloadT = 0;
  $('hud').classList.remove('hidden'); if (SDK.isTouch) $('touch').classList.remove('hidden');
  started = true; Audio.startMusic(0.45);
  if (fresh && !S.intro && !CAPTURE) { setupArea('outdoor'); playIntro(); }
  else { goArea(S.area || 'outdoor', true); g.setPaused(false, 'menu'); g.setPaused(false, 'pause'); g.setPaused(false, 'ending'); g.setPaused(false, 'death'); SDK.gameplayStart(); Input.enabled = true; if (!SDK.isTouch) Input.lock(); dailyCheck(); }
  g.hud.dirty = true;
}
function dailyCheck() { if (g.story.dailyReady()) setTimeout(() => g.hud.notify("A supply crate has arrived at Petro's hut", 5, 'good'), 2500); }

// ------------------------------------------------------------ intro (7 s, skippable)
function playIntro() {
  const S = g.S; const L = g.area.roofLand;
  intro = { t: 0, dur: 7 }; g.setPaused(true, 'intro'); g.setPaused(false, 'menu'); Input.enabled = true;
  heli.visible = true; heli.userData.snd = Audio.play('heli', { loop: true, vol: 0.9, bus: 'sfx', rev: 0 });
  $('cine').classList.remove('hidden'); $('skip').classList.remove('hidden'); $('hud').classList.add('hidden');
  $('tc1').textContent = 'CHERNOBYL NPP — UNIT 3'; $('tc2').textContent = 'EXCLUSION ZONE · APRIL 2026'; $('titleCard').classList.remove('hidden');
  g.player.place(L.x + 2, L.y, L.z, -0.6);
  const skip = () => { if (intro && intro.t > 0.4) endIntro(); };
  intro.skip = skip; $('c').addEventListener('pointerdown', skip, { once: false }); window.addEventListener('keydown', skip);
  SDK.gameplayStart();
}
function updateIntro(dt) {
  if (g.area.id !== 'outdoor') { endIntro(); return; }
  const it = intro; it.t += dt; const t = it.t; const L = g.area.roofLand;
  const gy = L.y;
  // heli path: approach over the forest, flare, touch down
  const k = Math.min(1, t / 5.2); const e = 1 - Math.pow(1 - k, 2.4);
  const sx = L.x - 170, sz = L.z - 150; heli.position.set(sx + (L.x - sx) * e, gy + 45 * (1 - e) * (1 - e) + 0.3 + Math.max(0, 1 - t / 5.2) * 2, sz + (L.z - sz) * e);
  heli.rotation.set(-0.18 * (1 - e) + (k > 0.75 ? 0.15 * Math.sin((k - 0.75) * 4 * Math.PI) : 0), Math.atan2(L.x - sx, L.z - sz), 0.05 * Math.sin(t * 1.3));
  if (t < 3.4) { // external tracking shot
    const c = heli.position; camera.position.set(c.x - 18 + t * 2, c.y + 4 - t * 0.6, c.z + 14 - t * 3); camera.lookAt(c.x, c.y + 1.5, c.z);
  } else { // door-gunner POV as it lands
    const c = heli.position; const yaw = heli.rotation.y; camera.position.set(c.x + Math.cos(yaw) * 0.9, c.y + 2.2, c.z - Math.sin(yaw) * 0.9);
    camera.rotation.order = 'YXZ'; camera.rotation.set(-0.12 + Math.sin(t * 9) * 0.01 * (1 - k), yaw - Math.PI / 2 - 0.4, Math.sin(t * 2) * 0.02);
    if (!it.shots && t > 4.6) { it.shots = 1; Audio.play('mscream', { vol: 0.8 }); Audio.play('ak', { vol: 0.6, delay: 0.2 }); Audio.play('ak', { vol: 0.6, delay: 0.32 }); Audio.play('ricochet', { vol: 0.6, delay: 0.35 }); g.fx.sparksBurst(heli.position.x + 1.2, heli.position.y + 2.4, heli.position.z + 0.5, 30); g.player.shake = 0.6; }
    if (t > 4.6 && Math.random() < 0.35) { const a = Math.random() * 6.28; g.fx.tracer(L.x + 16 * Math.cos(a), gy + 1.4, L.z - 18, -0.3 + Math.random() * 0.2, 0.02, 0.95, 40); }
  }
  camera.updateMatrixWorld(); g.player.shake = Math.max(0, g.player.shake - dt);
  if (t > 2.6) $('titleCard').classList.add('hidden');
  if (t >= it.dur) endIntro();
}
function endIntro() {
  const S = g.S; const L = g.areas.outdoor.roofLand; S.intro = true;
  $('c').removeEventListener('pointerdown', intro.skip); window.removeEventListener('keydown', intro.skip);
  intro = null; $('cine').classList.add('hidden'); $('skip').classList.add('hidden'); $('titleCard').classList.add('hidden'); $('hud').classList.remove('hidden');
  heli.position.set(L.x - 9, L.y + 0.3, L.z + 3); heli.userData.leave = 0;
  place(L.x + 4, L.z + 2, -0.9); g.player.fallStart = g.player.pos.y;
  g.setPaused(false, 'intro'); Input.clearEdges(); if (!SDK.isTouch) Input.lock();
  g.story.radio('Kestrel, this is Orlova. Bird’s taking fire — Ravens on the roof! Clear them, then get inside!', 5.5);
  g.hud.hint(SDK.isTouch ? 'Left stick to <b>move</b> · drag right side to <b>look</b> · <b>FIRE</b> to shoot' : '<b>WASD</b> move · <b>Mouse</b> look · <b>Click</b> shoot · <b>Right-click</b> aim · <b>R</b> reload', 7);
  g.combatPulse = 8; save();
}
function updateHeliLeave(dt) {
  if (!heli.visible || heli.userData.leave === undefined) return;
  heli.userData.leave += dt; const t = heli.userData.leave;
  if (t > 2.5) { heli.position.y += dt * Math.min(12, (t - 2.5) * 6); heli.position.x -= dt * Math.max(0, t - 4) * 14; heli.rotation.x = Math.min(0.25, (t - 3.5) * 0.1); }
  if (t > 14) { heli.visible = false; Audio.stop(heli.userData.snd, 2); heli.userData.leave = undefined; }
  else if (heli.userData.snd) heli.userData.snd.vol = 0.9 * Math.max(0, 1 - Math.max(0, t - 5) / 9);
}

// ------------------------------------------------------------ menus & pause
g.setPaused = (on, why) => { if (on) g.pauseReasons.add(why); else g.pauseReasons.delete(why); const p = g.pauseReasons.size > 0; if (p !== g.paused) { g.paused = p; if (started && !intro) { if (p) SDK.gameplayStop(); else SDK.gameplayStart(); } if (!p) { Input.clearEdges(); if (!SDK.isTouch && started && !intro) Input.lock(); } } };
function openPause() { if (g.pauseReasons.has('pause') || !started) return; g.hud.closePanel(true); g.pauseReasons.delete('panel'); save(); Input.unlock(); g.setPaused(true, 'pause'); showMenu('main', true); }
function openMainMenu() { g.setPaused(true, 'menu'); showMenu('main', false); }
function showMenu(which, paused) {
  $('menu').classList.remove('hidden');
  for (const m of ['menuMain', 'menuSettings', 'menuControls']) $(m).classList.toggle('hidden', m !== 'menu' + which[0].toUpperCase() + which.slice(1));
  $('mContinue').textContent = paused ? 'RESUME' : 'CONTINUE'; $('mContinue').classList.toggle('hidden', !paused && !SDK.getItem('save'));
  $('mNew').textContent = paused ? 'MAIN MENU' : 'NEW GAME';
  const S = g.S || loadState(); $('menuFoot').textContent = S ? `${STAGES[Math.min(S.stage, 8)].t.toUpperCase()} · ${S.kills || 0} KILLS · ${Object.keys(S.arts || {}).length}/5 ARTIFACTS` : 'v1.0';
}
function setupMenus() {
  $('mContinue').onclick = () => { Audio.play('ui', { vol: 0.3 }); $('menu').classList.add('hidden'); if (g.pauseReasons.has('pause')) { g.setPaused(false, 'pause'); } else startGame(false); };
  $('mNew').onclick = () => { Audio.play('ui', { vol: 0.3 }); if (g.pauseReasons.has('pause')) { g.pauseReasons.delete('pause'); started = false; SDK.gameplayStop(); $('hud').classList.add('hidden'); $('touch').classList.add('hidden'); for (const k in g.areas) g.areas[k].group.visible = false; g.enemies.clear(); openMainMenu(); return; } if (SDK.getItem('save') && !confirmNew()) return; startGame(true); };
  $('mSettings').onclick = () => { showMenu('settings'); $('sSens').value = Input.sens; $('sVol').value = Audio.volume; $('sMus').value = Audio.musicVolume; $('sQual').value = SDK.getItem('quality') || 'auto'; $('sInv').checked = Input.invertY; };
  $('mControls').onclick = () => { showMenu('controls'); $('ctrlList').innerHTML = g.hud.controlsHTML(SDK.isTouch); };
  $('mBack1').onclick = $('mBack2').onclick = () => { saveSettings(); showMenu('main', g.pauseReasons.has('pause')); };
  $('sSens').oninput = () => { Input.sens = +$('sSens').value; }; $('sVol').oninput = () => { Audio.volume = +$('sVol').value; Audio.applyVolume(); }; $('sMus').oninput = () => { Audio.musicVolume = +$('sMus').value; Audio.applyVolume(); };
  $('sInv').onchange = () => { Input.invertY = $('sInv').checked; };
  $('sQual').onchange = () => { const v = $('sQual').value; if (v === 'auto') SDK.removeItem('quality'); else SDK.setItem('quality', v); g.hud.notify('Graphics quality applies after reload', 3); applyLiveQuality(v === 'auto' ? pickTier() : v); };
  $('dRetry').onclick = () => { $('death').classList.add('hidden'); g.setPaused(false, 'death'); g.player.dead = false; startGame(false); };
  $('endRoam').onclick = () => { $('ending').classList.add('hidden'); g.setPaused(false, 'ending'); g.S.stage = 8; g.hud.dirty = true; goArea('outdoor'); };
  $('endNew').onclick = () => { $('ending').classList.add('hidden'); g.setPaused(false, 'ending'); startGame(true, g.S); };
}
let confirmArmed = 0; function confirmNew() { if (performance.now() - confirmArmed < 3000) return true; confirmArmed = performance.now(); $('mNew').textContent = 'TAP AGAIN TO OVERWRITE SAVE'; return false; }
function saveSettings() { SDK.setItem('settings', JSON.stringify({ sens: Input.sens, vol: Audio.volume, mus: Audio.musicVolume, inv: Input.invertY })); }
function applyLiveQuality(name) { const t = TIERS[name]; post.u.uSharp.value = t.sharpen; g.player.setShadow(t.flashShadow, 512); }

// ------------------------------------------------------------ actions
g.toggleMask = () => { const P = g.player; if (!P.mask && P.filter <= 0) { if (g.S.items.filter > 0) { g.S.items.filter--; P.filter = 120; g.hud.notify('Fresh GP-5 filter screwed in', 2); } else { g.hud.notify('No filters left', 2, 'bad'); return; } } P.mask = !P.mask; Audio.play('gasmask', { vol: 0.5 }); Audio.play('zipper', { vol: 0.3 }); g.hud.dirty = true; if (P.mask) P.breath = Audio.play('gasmask', { loop: true, vol: 0.28, rev: 0 }); else Audio.stop(P.breath, 0.3); };
g.toggleLight = () => { g.player.light = !g.player.light; Audio.play('ui', { vol: 0.25, rate: 0.7 }); };
g.useItem = (id) => {
  const S = g.S, P = g.player; if (!(S.items[id] > 0)) { g.hud.notify(`No ${ITEMS[id].name.toLowerCase()} left`, 2, 'bad'); return; }
  if (id === 'medkit') { if (P.hp >= P.hpMax - 1) { g.hud.notify('Health is full', 1.5); return; } P.heal(60, 2); Audio.play('heal', { vol: 0.6 }); }
  if (id === 'antirad') { if (P.dose < 5) { g.hud.notify('No absorbed dose to clear', 1.5); return; } P.dose = Math.max(0, P.dose - 250); Audio.play('heal', { vol: 0.5, rate: 1.2 }); }
  if (id === 'filter') { P.filter += 120; }
  if (id === 'vodka') { P.dose = Math.max(0, P.dose - 60); P.vodka = Math.min(1.5, P.vodka + 0.8); Audio.play('heal', { vol: 0.4, rate: 0.7 }); }
  S.items[id]--; g.hud.notify(`Used: ${ITEMS[id].name}`, 1.6, 'good'); g.hud.dirty = true;
};
g.flash = (r, gg, b, a) => { post.u.uFlashCol.value.setRGB(r, gg, b); post.u.uFlash.value = Math.max(post.u.uFlash.value, a); };
g.muzzleLight = (x, y, z) => { muzzleL.position.set(x, y, z); muzzleL.intensity = 18; };
g.explode = (x, y, z, dmg, rad) => {
  g.fx.explosion(x, y, z, 1); Audio.play('explosion', { pos: { x, y, z }, vol: 1, important: true, maxDist: 150 });
  muzzleL.position.set(x, y + 1, z); muzzleL.intensity = 120; g.flash(1, 0.7, 0.4, 0.25);
  g.enemies.explosion(x, y, z, dmg, rad); const P = g.player; const d = P.pos.distanceTo(new THREE.Vector3(x, y, z));
  P.shake = Math.min(1, P.shake + Math.max(0, 1 - d / 25)); if (d < rad && g.area.world.los(x, y + 0.4, z, P.eye.x, P.eye.y, P.eye.z)) P.damage(dmg * 0.5 * (1 - d / rad), x, z);
  g.enemies.alertAll(P.pos, 60);
};
g.onKill = (e) => {
  const S = g.S; S.kills++; if (e.tag) S.killed[e.tag] = 1;
  if (e.kind === 'maskborn') { g.hud.notify('The receiver is lying among the masks.', 3); const p = e.pos.clone(); g.story.inter.push({ x: p.x, y: p.y, z: p.z, r: 2.2, tag: 'receiver', label: 'Take the triangulation receiver', act: (o) => { o.done = true; S.flags.receiver = 1; g.story.setStage(4); Audio.play('pickup'); g.hud.notify('Receiver recovered', 3, 'good'); setTimeout(() => g.story.radio('Excellent work. Take it to the Duga array — it is the only antenna big enough. North, past the city.', 6), 1500); g.story.refreshObjective(); save(); } }); SDK.happytime(); }
  if (e.tag === 'brute_cooling' && !S.arts.heart) { g.story.artifactSpot('heart', e.pos.x, e.pos.y + 0.8, e.pos.z); g.hud.notify("Something pulses inside the beast's chest…", 3); SDK.happytime(); }
  if (e.tag === 'stoker') SDK.happytime();
  if (e.kind === 'shepherd') g.story.bossKilled();
  if (e.D.loot && !e.D.boss) {
    let extra = null; if (e.kind === 'raven' && !S.weap.ak.own && (Math.random() < 0.35 || (S.ravenKills = (S.ravenKills || 0) + 1) >= 3)) extra = { type: 'weapon', id: 'ak' };
    const id = 'body' + Math.random(); const body = e;
    g.story.inter.push({ x: e.pos.x, y: e.pos.y, z: e.pos.z, r: 1.8, tag: 'body', label: e.kind === 'raven' ? 'Search the Raven' : 'Search the body', hold: 0.7, body, act: (o) => { o.done = true; const loot = rollLoot2(e.D.loot); if (extra) loot.push(extra); g.story.giveLoot(loot); } });
  }
  if (e.D.boss) { Audio.play('stinger', { vol: 0.8 }); g.combatPulse = 0; }
};
import { rollLoot } from './game/data.js';
const rollLoot2 = (t) => rollLoot(t, Math.random, 2);

// ------------------------------------------------------------ interaction
function updateInteract(dt) {
  const P = g.player; let best = null, bd = 1e9;
  for (const o of g.story.inter) {
    if (o.done || (o.cond && !o.cond())) continue; if (o.body && !o.body.active) { o.done = true; continue; }
    const dx = o.x - P.pos.x, dz = o.z - P.pos.z, dy = (o.y || 0) - P.pos.y; const d2 = dx * dx + dz * dz;
    if (d2 > o.r * o.r || Math.abs(dy) > 3) continue;
    if (o.auto) { o.act(o); continue; }
    const d = Math.sqrt(d2); const facing = d < 1.0 ? 1 : (dx * P.fwd.x + dz * P.fwd.z) / (d * Math.hypot(P.fwd.x, P.fwd.z) + 1e-5);
    if (facing < 0.35) continue; const score = d2 * (2 - facing); if (score < bd) { bd = score; best = o; }
  }
  if (best !== curInter) { curInter = best; useHold = 0; g.hud.progress(-1); }
  g.hud.setPrompt('E', best ? best.label : '', best && best.hold);
  if (!best) { Input.take('use'); return; }
  if (best.hold) {
    if (Input.useHeld || (SDK.isTouch && Input.useHeld)) { useHold += dt; g.hud.progress(useHold / best.hold); if (useHold >= best.hold) { useHold = 0; g.hud.progress(-1); Input.take('use'); best.act(best); curInter = null; } }
    else { if (useHold > 0) g.hud.progress(-1); useHold = 0; }
    Input.take('use');
  } else if (Input.take('use')) { best.act(best); Audio.play('ui', { vol: 0.15 }); }
}

// ------------------------------------------------------------ lights
let lightT = 0;
const _lc = new THREE.Color();
function lampLevel(v, dt, t) {
  if (v.forceT > 0) { v.forceT -= dt; return v.forceLv ?? 0; }
  const mode = v.mode || (v.flicker ? 'cut' : 'steady');
  if (mode === 'buzz') return Math.max(0.05, 0.75 + 0.25 * Math.sin(t * 13 + v.x) * Math.sin(t * 7.3 + v.z) + (Math.sin(t * 2.1 + v.x * 3) > 0.92 ? -0.6 : 0));
  if (mode === 'dead') return 0;
  if (mode !== 'cut') return 1;
  if (v.st === undefined) { v.st = 'on'; v.tt = 1 + Math.random() * 9; }
  v.tt -= dt;
  if (v.st === 'on') { if (v.tt <= 0) { v.st = 'stut'; v.tt = 0.2 + Math.random() * 0.35; } return 0.97 + 0.03 * Math.sin(t * 47 + v.x); }
  if (v.st === 'stut') { if (v.tt <= 0) { v.st = 'off'; v.tt = 0.7 + Math.random() * 0.7; } return Math.sin(t * 38 + v.z * 7) > 0.2 ? 0.8 : 0.06; }
  if (v.st === 'off') { if (v.tt <= 0) { v.st = 'strike'; v.tt = 0.25 + Math.random() * 0.3; v.struck = 1; } return 0.015; }
  if (v.tt <= 0) { v.st = 'on'; v.tt = 4 + Math.random() * 10; }
  return Math.sin(t * 61 + v.x * 3) > -0.1 ? 1 : 0.1;
}
function updateLights(dt, t) {
  muzzleL.intensity *= Math.max(0, 1 - dt * 28);
  lightT -= dt; const A = g.area; const cp = camera.position;
  if (lightT <= 0) {
    lightT = 0.2; const vl = A.vlights || [];
    const cand = []; for (const v of vl) { const d = (v.x - cp.x) ** 2 + (v.y - cp.y) ** 2 * 4 + (v.z - cp.z) ** 2; if (d < 45 * 45) cand.push([d, v]); }
    cand.sort((a, b) => a[0] - b[0]); const n = Math.min(cand.length, lightPool.length - 1);
    for (let i = 0; i < lightPool.length - 1; i++) { const l = lightPool[i]; const v = i < n ? cand[i][1] : null; if (l.userData.v !== v) { l.userData.v = v; l.userData.fade = 0; if (v) { l.position.set(v.x, v.y, v.z); l.color.setHex(v.color); l.distance = v.range; } } }
  }
  // per-lamp state (old fluorescents: steady / cutting out for ~1 s / buzzing / forced off by events)
  const vl = A.vlights || [], pm = A.lampMesh; let pmDirty = false;
  for (const v of vl) {
    const lv = lampLevel(v, dt, t); v.lv = lv;
    if (v.struck && (v.x - cp.x) ** 2 + (v.z - cp.z) ** 2 < 144 && Math.abs(v.y - cp.y) < 6) { v.struck = 0; Audio.play('spark', { pos: v, vol: 0.12, vary: 0.2 }); }
    if (pm && v.panel != null && Math.abs((v.plv ?? -1) - lv) > 0.03) { v.plv = lv; _lc.setRGB(0.05 + 2.15 * lv, 0.05 + 2.0 * lv, 0.05 + 1.75 * lv); pm.setColorAt(v.panel, _lc); pmDirty = true; }
  }
  if (pmDirty) pm.instanceColor.needsUpdate = true;
  { let L = 0; for (const v of vl) { const d2 = (v.x - cp.x) ** 2 + (v.y - cp.y) ** 2 + (v.z - cp.z) ** 2; if (d2 < 400) L += (v.lv ?? 1) * v.intensity / (d2 + 6); } g.localLight = A.id === 'outdoor' ? 1 : Math.min(1.2, 0.12 + L / 9); }
  for (let i = 0; i < lightPool.length; i++) {
    const l = lightPool[i]; const v = l.userData.v;
    if (i === lightPool.length - 1) { l.userData.sparkT = (l.userData.sparkT || 0) - dt; l.intensity = l.userData.sparkT > 0 ? 40 * Math.random() : 0; l.distance = 18; continue; }
    if (!v) { l.intensity = 0; continue; }
    l.userData.fade = Math.min(1, (l.userData.fade || 0) + dt * 3);
    l.intensity = v.intensity * (v.lv ?? 1) * l.userData.fade;
  }
}

// ------------------------------------------------------------ adaptive performance (never drops below native resolution)
function adaptPerf(ms) {
  frameMs.push(ms); if (frameMs.length < 90) return;
  frameMs.sort((a, b) => a - b); const med = frameMs[45]; frameMs.length = 0;
  if (med > 24 && perfLevel < 5) { perfLevel++; applyPerf(); }
  else if (med < 12 && perfLevel > 0 && performance.now() - (adaptPerf.lastUp || 0) > 15000) { adaptPerf.lastUp = performance.now(); perfLevel--; applyPerf(); }
}
function applyPerf() {
  // Each step trades an expensive *effect* for speed; texture and geometry detail stay sharp.
  const L = perfLevel; const A = g.areas.outdoor;
  g.player.setShadow(q.flashShadow && L < 1, 512);
  post.levels = Math.max(2, q.bloomLevels - (L >= 2 ? 1 : 0) - (L >= 4 ? 1 : 0));
  atmo.sun.shadow.autoUpdate = g.area.id === 'outdoor'; g.shadowSkip = L >= 3 ? 2 : 1;
  const grass = A.group.getObjectByName('grass'); if (grass) grass.visible = L < 5;
  g.treeDist = L >= 4 ? 260 : 400;
  if (BENCH) console.log('[perf] level', L);
}

// ------------------------------------------------------------ main loop
const STEP = 1 / 60;
function loop(now) {
  requestAnimationFrame(loop);
  const t0 = performance.now(); const dtRaw = Math.min(0.1, (now - last) / 1000 || 0.016); last = now;
  if (CAPTURE && g.__manual) return; // capture drives frames manually
  renderStep(dtRaw);
  if (started && !g.paused && !BENCH) adaptPerf(performance.now() - t0 + (dtRaw * 1000 > 40 ? 10 : 0));
}
let shadowFrame = 0;
function renderStep(dt) {
  g.time += dt; U.time.value += dt; const t = U.time.value;
  if (!started) { if (g.area) post.render(scene, camera); return; }
  const P = g.player, S = g.S;
  Input.update();
  // global keys
  if (!intro) {
    if (Input.take('esc') || Input.take('pause')) { if (g.hud.panel) { g.hud.closePanel(); } else if (!g.pauseReasons.has('pause') && !g.pauseReasons.has('ending') && !g.pauseReasons.has('death')) openPause(); }
    if (g.hud.panel === 'dialog') { for (let i = 1; i <= 4; i++) if (Input.take('c' + i) || Input.take('w' + i)) g.hud.choose(i - 1); }
    else if (!g.paused || g.hud.panel) {
      if (Input.take('inv')) { if (g.hud.panel === 'inv') g.hud.closePanel(); else if (!g.hud.panel) g.hud.openInv(); }
      if (Input.take('map')) { if (g.hud.panel === 'mapPanel') g.hud.closePanel(); else if (!g.hud.panel) g.hud.openMap(); }
    }
  }
  const active = !g.paused && !intro && !P.dead;
  if (active) {
    S.time += dt;
    const [lx, ly] = Input.takeLook(); P.look(lx, ly, Input.sens); g._lx = lx; g._ly = ly;
    if (Input.take('light')) g.toggleLight(); if (Input.take('mask')) g.toggleMask(); if (Input.take('heal')) g.useItem('medkit'); if (Input.take('antirad')) g.useItem('antirad');
    acc += dt; let steps = 0;
    while (acc >= STEP && steps < 6) { P.step(STEP, g.area.world, g); acc -= STEP; steps++; }
    if (steps === 6) acc = 0;
    g.weapons.update(dt, true);
    g.enemies.update(dt, t);
    g.director.update(dt); g.story.update(dt); g.scares.update(dt);
    updateInteract(dt);
    P.surface = g.area.id === 'outdoor' && g.area.terrain.mask(P.pos.x, P.pos.z)[0] < 0.3 ? 'grass' : 'concrete';
    if (g.time - lastSave > 45 && g.area.id === 'outdoor') save();
    // music intensity
    let threat = 0; for (const e of g.enemies.list) if (e.active && !e.dead && !e.ally && (e.state === 'chase' || e.state === 'attack') && e.pos.distanceToSquared(P.pos) < 2500) threat++;
    g.combatPulse = Math.max(0, g.combatPulse - dt); Audio.combatTarget = threat > 0 || g.combatPulse > 0 ? Math.min(1, 0.55 + threat * 0.15) : 0;
    if (P.dead) onDeath();
  } else { Input.takeLook(); if (intro) { updateIntro(dt); } }
  if (!g.paused || intro) { g.fx.update(dt, camera.position, g.area.id === 'outdoor', atmo.storm); updateHeliLeave(dt); }
  if (heli.visible) { heli.userData.rotor.rotation.y += dt * 24; heli.userData.tail.rotation.x += dt * 50; }
  // camera
  if (!intro) P.updateCamera(Math.min(1, acc / STEP), dt, t);
  g.weapons.updateView(dt, t, g._lx || 0, g._ly || 0, g.area.id === 'outdoor', atmo.sun.intensity > 0 ? 1 : 0);
  g._lx = g._ly = 0;
  if (intro) { g.weapons.vm[g.weapons.cur].group.visible = false; }
  // world
  atmo.update(dt, camera.position); if (g.area.id !== 'outdoor') { atmo.hemi.intensity = 0; }
  else if (g.shadowSkip > 1) { atmo.sun.shadow.autoUpdate = false; atmo.sun.shadow.needsUpdate = (shadowFrame++ % g.shadowSkip) === 0; }
  if (g.area.id === 'outdoor' && g.area.trees) { const R = g.treeDist || 400; for (const c of g.area.trees) { const v = (c.cx - camera.position.x) ** 2 + (c.cz - camera.position.z) ** 2 < R * R; c.meshes[0].visible = c.meshes[1].visible = v; } }
  updateLights(dt, t);
  // flashlight
  P.flash.intensity = P.light ? 30 : 0;
  // post effects driven by gameplay
  const u = post.u; u.uTime.value = t;
  u.uExposure.value = g.area.id === 'outdoor' ? atmo.cur.exposure : 1.5;
  u.uDamage.value = Math.min(1, P.hurtT); u.uLowHP.value = P.hp < 30 ? (1 - P.hp / 30) * (0.7 + 0.3 * Math.sin(t * 6)) : 0;
  u.uRad.value = Math.min(1, Math.max(0, (P.rate - 30) / 600)); u.uMask.value += ((P.mask ? 1 : 0) - u.uMask.value) * Math.min(1, dt * 6);
  u.uFlash.value = Math.max(0, u.uFlash.value - dt * 2.2); u.uDesat.value = P.dead ? 0.8 : P.vodka > 0 ? 0.2 : 0;
  u.uBloom.value = g.area.id === 'outdoor' ? 0.5 : 0.75;
  if (atmo.flash > 0) { u.uFlashCol.value.setRGB(0.75, 0.8, 0.95); u.uFlash.value = Math.max(u.uFlash.value, atmo.flash * 0.25); }
  // audio
  Audio.setListener(P.eye, P.yaw); Audio.geigerRate = Math.min(80, P.rate < 0.3 ? 0.4 : Math.pow(P.rate, 0.72) * 1.4); Audio.update(dt);
  g.hud.update(dt);
  if (g.preRender) g.preRender(dt, t);
  renderer.info.reset();
  post.render(scene, camera, intro || g.hideVM ? null : g.weapons.scene, g.weapons.cam);
}
function onDeath() {
  Input.unlock(); g.setPaused(true, 'death'); SDK.gameplayStop();
  const S = g.S; const why = g.player.rate > 400 || g.player.dose > 900 ? 'Acute radiation syndrome. The Zone keeps what it kills.' : 'Your dosimeter keeps clicking long after you stop.';
  setTimeout(() => g.hud.death(why + `\n\n${S.kills} kills · ${Object.keys(S.notes).length} documents · ${Object.keys(S.arts).length} artifacts`), 900);
}
g.renderStep = renderStep; g.startGame = startGame; g.inIntro = () => !!intro;

boot().catch((e) => { console.error(e); loadText('ERROR: ' + (e && e.message ? e.message : e)); });
