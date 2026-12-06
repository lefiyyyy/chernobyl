import * as THREE from 'three';
import { Audio } from '../core/audio.js';
import { SDK } from '../core/sdk.js';
import { MAT, TEXC } from '../gfx/materials.js';
import { box, cyl, sphere, xf } from '../gfx/geo.js';
import { POI, radAt } from '../world/mapdata.js';
import { rollLoot, NOTES, ARTIFACTS, ITEMS, WEAPONS, AMMO } from './data.js';

// ============================ quests ============================
export const STAGES = [
  { t: 'Touchdown', d: 'Clear the roof of Unit 3', target: () => POI.roof },
  { t: 'The Old Man', d: "Find Petro's hut — follow the chimney smoke west", target: () => ({ x: POI.hut.x, z: POI.hut.z }) },
  { t: 'Hospital No. 126', d: "Find Dr. Kovalenko's expedition log inside Hospital No. 126", target: (S) => S.area === 'hospital' ? null : POI.hospital.door },
  { t: 'Children of the Mask', d: 'Recover the triangulation receiver from Middle School No. 3', target: (S) => S.area === 'school' ? null : POI.school.door },
  { t: 'The Woodpecker', d: 'Bring the receiver to the Duga radar command bunker', target: (S) => S.flags.sychRoute && !S.flags.sychBetrayed ? { x: -300, z: -130 } : S.area === 'bunker' ? null : POI.dugaBunker.door },
  { t: 'Triangulation', d: 'Find the operator inside the Duga bunker', target: () => null },
  { t: 'Heart of the Zone', d: 'Enter the Chernobyl NPP through the Administrative Building', target: (S) => S.area === 'plant' ? null : POI.ab.door },
  { t: 'The Shepherd', d: 'Destroy the thing beneath the Elephant’s Foot', target: () => null },
  { t: 'Free Roam', d: 'Explore the Zone. Hunt artifacts, documents and the daily supply crate.', target: () => null },
];
export function newState(ng = 0, keep = null) {
  const S = {
    v: 3, stage: 0, sub: 0, flags: {}, area: 'outdoor', pos: null, hp: 100, dose: 0, filter: 120, mask: false,
    weap: { knife: { own: true, mag: 0, up: 0 }, pm: { own: true, mag: 8, up: 0 }, toz: { own: false, mag: 2, up: 0 }, ak: { own: true, mag: 30, up: 0 }, svd: { own: false, mag: 10, up: 0 } },
    ammo: { '9x18': 16, '12g': 0, '5.45': 45, '7.62': 0 }, items: { medkit: 1, antirad: 1, filter: 1, grenade: 1, vodka: 0 }, cash: 150, armor: 0, arts: {}, notes: {},
    looted: {}, killed: {}, cleared: {}, side: {}, kills: 0, time: 0, ng, ending: null, daily: '', streak: 0, cur: 'ak', intro: false,
  };
  if (keep) { S.weap = keep.weap; S.armor = keep.armor; S.arts = keep.arts; S.cash = keep.cash; S.notes = keep.notes; S.streak = keep.streak; S.daily = keep.daily; for (const k in S.weap) S.weap[k].mag = WEAPONS[k].mag || 0; }
  return S;
}
const AREA_RAD = { hospital: [0.6, 2.4], school: [0.35, 0.5], bunker: [0.25, 0.3], plant: [4, 30] };
const INTERIOR_KINDS = { hospital: [['husk', 'husk', 'husk', 'wraith'], ['husk', 'wraith', 'husk']], school: [['husk', 'hound', 'husk', 'husk']], bunker: [['raven', 'husk', 'raven']], plant: [['raven', 'husk', 'raven', 'wraith', 'husk'], ['raven', 'husk', 'wraith', 'raven']] };
const ART_FOR = { hospital: 'lullaby', school: 'mothwing', plant: 'ember' };

// outdoor encounters: [id, x, z, triggerR, cond(S), spawns[[kind, dx, dz]], respawnMin]
const ENC = [
  ['roof', 352, 157, 999, (S) => S.stage === 0 && !S.flags.roofClear, [['raven', -16, -17.5], ['raven', 8.5, -20.5], ['raven', 20.5, -5.5], ['raven', -23.5, 9.5]], 0],
  ['stele', -132, -268, 55, (S) => S.stage >= 2, [['hound', 10, -20], ['hound', -12, -22], ['hound', 0, -28]], 8],
  ['hosp', -175, -330, 50, (S) => S.stage >= 2, [['husk', 10, 6], ['husk', -14, 4], ['husk', 20, -4], ['wraith', -24, 10]], 8],
  ['square', -262, -448, 60, (S) => S.stage >= 3, [['raven', 10, 8], ['raven', -12, 6], ['raven', 4, -16], ['husk', 20, 20], ['husk', -20, 18]], 10],
  ['schoolyard', -345, -350, 45, (S) => S.stage >= 3, [['husk', 8, 6], ['husk', -10, 8], ['hound', 0, 16], ['hound', 6, 18]], 8],
  ['ferris', -222, -488, 45, (S) => S.stage >= 3, [['husk', 8, 6], ['wraith', -10, 4], ['husk', 0, -12]], 10],
  ['yanov', -30, -92, 45, () => true, [['raven', 12, 6], ['raven', -14, 4], ['husk', 4, 14]], 8],
  ['ambush', -300, -130, 35, (S) => S.flags.sychRoute && !S.flags.sychBetrayed, [['raven', 14, 8], ['raven', -14, 10], ['raven', 6, -16], ['raven', -10, -14], ['raven', 18, -4]], 0],
  ['redforest', -360, 20, 80, () => true, [['wraith', 0, 0], ['husk', 12, 8], ['husk', -10, 14], ['hound', 6, -12], ['hound', -6, -14]], 10],
  ['dugaroad', -150, -640, 40, (S) => S.stage >= 4, [['hound', 8, -6], ['hound', -8, -8], ['hound', 0, -14]], 8],
  ['duga', -235, -745, 70, (S) => S.stage >= 4, [['wraith', 10, 0], ['wraith', -20, -20], ['hound', 16, 10], ['raven', 30, 20], ['raven', -30, 24]], 10],
  ['plantyard', 205, 80, 70, (S) => S.stage >= 6, [['raven', 12, 10], ['raven', -14, 8], ['raven', 20, -10], ['husk', -10, -14], ['husk', 4, 18], ['raven', 30, 4]], 10],
  ['switch', 365, 25, 45, () => true, [['husk', 8, 6], ['husk', -10, 8], ['wraith', 0, -12]], 10],
  ['unit56', 520, 300, 55, () => true, [['raven', 10, 6], ['raven', -12, 8], ['raven', 4, -14], ['husk', 16, 12]], 10],
  ['rassokha', 110, 430, 60, () => true, [['hound', 12, 6], ['hound', -12, 8], ['hound', 4, -14], ['husk', 16, 16], ['wraith', -18, -10]], 10],
  ['cooling', 575, 430, 30, () => true, [['brute', 0, 0, 'brute_cooling'], ['husk', 10, 8], ['husk', -10, 6]], 15],
];

// ============================ director: spawning, events, hazards ============================
export class Director {
  constructor(g) { this.g = g; this.active = {}; this.gas = []; this.ambT = 30; this.ring = null; this.tele = []; }
  reset() { this.active = {}; this.gas.length = 0; this.tele.length = 0; this.ambT = 25; }
  spawnGroup(id, list, cx, cz, wander = true) {
    const g = this.g, w = g.area.world; const out = [];
    for (const [k, dx, dz, tag] of list) {
      if (tag && g.S.killed[tag]) continue;
      const x = cx + dx + (Math.random() - 0.5) * 3, z = cz + dz + (Math.random() - 0.5) * 3; const y = w.ground(x, z, 200);
      out.push(g.enemies.spawn(k, x, y, z, id === 'roof' ? { wander: false, tag, hp: 45, dmgMul: 0.5, yaw: Math.atan2(x - 352, z - 157) } : { wander, tag }));
    }
    this.active[id] = out; return out;
  }
  update(dt) {
    const g = this.g, S = g.S, P = g.player;
    if (g.area.id === 'outdoor') {
      for (const e of ENC) {
        const [id, x, z, r, cond, list, resp] = e;
        if (this.active[id]) { if (this.active[id].every((en) => en.dead || !en.active)) { delete this.active[id]; S.cleared[id] = S.time; this.onCleared(id); } continue; }
        const c = S.cleared[id]; if (c !== undefined && (!resp || S.time - c < resp * 60)) continue;
        if (!cond(S)) continue;
        if ((P.pos.x - x) ** 2 + (P.pos.z - z) ** 2 < r * r) { this.spawnGroup(id, list, x, z, id !== 'roof'); if (id === 'ambush') g.story.ambush(); }
      }
      // ambient population
      this.ambT -= dt;
      if (this.ambT < 0 && S.stage > 0) {
        this.ambT = 35 + Math.random() * 30;
        const safe = Math.hypot(P.pos.x - POI.hut.x, P.pos.z - POI.hut.z) < 70;
        if (!safe && g.enemies.count() < 7) {
          const a = P.yaw + Math.PI + (Math.random() - 0.5) * 1.6, d = 70 + Math.random() * 30;
          const x = P.pos.x - Math.sin(a) * d, z = P.pos.z - Math.cos(a) * d;
          if (Math.abs(x) < 720 && Math.abs(z) < 720 && x < 650) {
            const night = g.atmo && g.atmo.cur === g.presets.night;
            const kinds = night ? ['wraith', 'husk', 'husk'] : Math.random() < 0.5 ? ['hound', 'hound', 'hound'] : ['husk', 'husk', Math.random() < 0.4 ? 'raven' : 'husk'];
            const grp = this.spawnGroup('amb' + Math.random(), kinds.map((k, i) => [k, (i - 1) * 4, (i % 2) * 4]), x, z, true);
            for (const en of grp) { en.state = 'alert'; en.lastSeen.copy(P.pos); en.alertT = 20; }
          }
        }
      }
    }
    // gas clouds
    for (let i = this.gas.length - 1; i >= 0; i--) {
      const c = this.gas[i]; c.t -= dt; if (c.t <= 0 && !c.perm) { this.gas.splice(i, 1); continue; }
      c.emit = (c.emit || 0) - dt;
      if (c.emit < 0 && (P.pos.x - c.x) ** 2 + (P.pos.z - c.z) ** 2 < 900) { c.emit = c.perm ? 0.25 : 0.08; const a = Math.random() * 6.28, rr = Math.random() * c.r; g.fx.alpha.spawn(c.x + Math.cos(a) * rr, c.y + 0.3 + Math.random(), c.z + Math.sin(a) * rr, 0, 0.15, 0, 2.5, 0.8, 2.6, 1, 0.42, 0.55, 0.25, c.perm ? 0.12 : 0.35, 0, -0.02, 0.4); }
    }
    // telegraphs
    for (let i = this.tele.length - 1; i >= 0; i--) { const t = this.tele[i]; t.l -= dt; if (t.l <= 0) { this.tele.splice(i, 1); continue; } t.e -= dt; if (t.e < 0) { t.e = 0.12; g.fx.add.spawn(t.x, t.y + 0.15, t.z, 0, 0.5, 0, 0.3, 3.4, 3.0, 9, 1, 0.35, 0.08, 1.2, 0); } }
  }
  toxicAt(x, y, z) { let t = 0; for (const c of this.gas) if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r && Math.abs(y - c.y) < 4) t += c.dmg || 9; return t; }
  gasCloud(x, y, z, r = 3.5, t = 7, perm = false, dmg = 9) { this.gas.push({ x, y, z, r, t, perm, dmg }); if (!perm) Audio.play('whoosh', { pos: { x, y, z }, vol: 0.5, rate: 0.6 }); }
  telegraph(s) { this.tele.push({ x: s.x, y: s.y, z: s.z, l: s.t, e: 0 }); }
  bossPhase(e, st) {
    const g = this.g; g.hud.notify(st === 1 ? 'The Shepherd calls its flock!' : 'The Shepherd is burning through the floor!', 2.5); g.flash(1, 0.5, 0.2, 0.6); Audio.play('screech_long', { vol: 1, important: true });
    for (let i = 0; i < 2 + st; i++) { const a = Math.random() * 6.28; const x = e.pos.x + Math.cos(a) * 9, z = e.pos.z + Math.sin(a) * 9; const en = g.enemies.spawn(i % 2 ? 'wraith' : 'husk', x, e.pos.y, z, { state: 'chase' }); en.lastSeen.copy(g.player.pos); en.alertT = 30; }
  }
  onAggro() { this.g.combatPulse = 6; }
  onCleared(id) {
    const g = this.g, S = g.S;
    if (id === 'roof' && S.stage === 0) { S.flags.roofClear = 1; g.story.refreshObjective(); g.story.radio("Roof's clear. Get inside, Kestrel — the stairwell hatch is by the stack. Work your way west through the deaerator gallery to the Admin Building. Keep your mask handy.", 7); }
    if (id === 'ambush') { S.flags.sychBetrayed = 1; g.hud.notify('Sych sold you out to the Ravens.', 4); g.story.refreshObjective(); g.story.spawnOutdoorNpcs(); }
  }
}

// ============================ story: NPCs, dialogue, interactions ============================
export class Story {
  constructor(g) { this.g = g; this.inter = []; this.npcs = {}; this.extra = []; this.radioQ = []; this.yuri = null; }
  get S() { return this.g.S; }
  setStage(n) {
    const S = this.S; if (n <= S.stage) return; S.stage = n; S.sub = 0;
    const st = STAGES[n]; this.g.hud.objectiveBanner(st.t, st.d); Audio.play('quest', { vol: 0.6 }); this.g.save();
  }
  refreshObjective() { this.g.hud.dirty = true; }
  objective() {
    const S = this.S; const st = STAGES[Math.min(S.stage, STAGES.length - 1)]; let d = st.d, target = st.target(S);
    if (S.stage === 4 && S.flags.sychRoute && !S.flags.sychBetrayed) d = "Follow Sych's path to the old pumping station in the Red Forest";
    if (S.stage === 0) {
      if (S.area === 'plant') { d = 'Find a way through the plant to the Administrative Building exit'; target = this.g.area.exit || null; }
      else if (S.flags.roofClear) { d = 'Take the stairwell down into Unit 3'; target = POI.roof.door; }
      else d = 'Clear the roof — Ravens are firing on the helicopter';
    }
    if (S.stage === 5) { d = !S.flags.metNadia ? 'Find the operator inside the Duga bunker' : !S.flags.triangulated ? 'Patch the receiver into the server-room console' : 'Talk to Nadia'; if (S.area !== 'bunker') target = POI.dugaBunker.door; }
    if (S.stage === 6 && S.area === 'plant') { d = !S.flags.az5 ? 'Reach Control Room 4 and reroute the backup power' : !S.flags.breakers ? `Throw the breakers in the transformer hall (${this.breakersOn()}/3)` : !S.flags.lowerDoor ? 'Find the stairs to the bunker level beneath the turbine hall' : 'Open the blast door to the Elephant’s Foot'; target = this.plantTarget(); }
    if (S.stage === 7 && S.area !== 'plant') { target = POI.ab.door; }
    if (S.stage === 2 && S.area === 'hospital') { d = S.flags.metYuri ? 'Search the basement morgue for the expedition log' : "Search the wards for Kovalenko's team"; target = this.interTarget(S.flags.metYuri ? 'note1' : 'yuri'); }
    if (S.stage === 3 && S.area === 'school') { d = S.flags.receiver ? 'Leave the school' : 'Find the receiver — something is nesting in the cafeteria'; target = S.flags.receiver ? this.g.area.exit : this.g.area.spawns.find((s) => s.boss) || null; }
    if (S.stage === 5 && S.area === 'bunker') target = this.interTarget(!S.flags.metNadia ? 'nadia' : !S.flags.triangulated ? 'console' : 'nadia');
    if (S.stage >= 8 && S.side.brute === 1 && !S.arts.heart) { d = "Petro's request: kill the beast in the cooling tower"; target = S.area === 'outdoor' ? POI.cooling : null; }
    return { title: st.t, text: d, target };
  }
  interTarget(tag) { const i = this.inter.find((x) => x.tag === tag && !x.done); return i ? { x: i.x, z: i.z, y: i.y } : null; }
  plantTarget() { const S = this.S; const tag = !S.flags.az5 ? 'az5' : !S.flags.breakers ? 'breaker' : !S.flags.lowerDoor ? 'stairs0' : 'blast'; return this.interTarget(tag); }
  breakersOn() { return this.g.area.breakers ? this.g.area.breakers.filter((b) => b.on).length : 0; }
  radio(text, dur = 6) { this.g.hud.subtitle('ORLOVA (radio)', text, dur); Audio.play('radio', { vol: 0.5 }); }
  say(who, text, dur = 5) { this.g.hud.subtitle(who, text, dur); }

  // ---------- area setup ----------
  enterArea(A) {
    const g = this.g, S = this.S; this.inter.length = 0; for (const m of this.extra) m.parent && m.parent.remove(m); this.extra.length = 0; this.npcs = {}; this.yuri = null;
    const add = (o) => { this.inter.push(o); return o; };
    if (A.id === 'outdoor') {
      for (const t of A.triggers) if (t.type === 'door') add({ x: t.x, y: t.y ?? g.area.terrain.heightAt(t.x, t.z), z: t.z, r: t.r, label: t.label, cond: t.entry === 'roof' ? () => !!S.flags.roofClear || S.stage > 0 : undefined, act: () => g.goArea(t.to, false, t.entry) });
      for (const l of A.loot) this.lootSpot(l.id, l.x, l.y ?? A.terrain.heightAt(l.x, l.z), l.z, l.table, l.kind === 'bag');
      const extra = [[-188, -340, 'crate'], [-352, -352, 'crate'], [-170, -705, 'mil'], [-20, -70, 'crate'], [-60, -110, 'crate'], [118, 432, 'mil'], [560, 352, 'crate'], [-262, -440, 'bag'], [-225, -492, 'bag'], [-330, 55, 'mil'], [368, 30, 'crate'], [512, 296, 'mil'], [-120, -560, 'bag'], [190, 70, 'crate'], [-235, -760, 'mil'], [-380, -462, 'bag'], [-410, -540, 'crate'], [-100, -470, 'bag'], [70, 250, 'bag'], [600, 470, 'mil']];
      extra.forEach(([x, z, t], i) => this.lootSpot('ox' + i, x, A.terrain.heightAt(x, z), z, t === 'bag' ? 'bag' : t, true));
      const h = A.spots.hut;
      this.daily = add({ x: h.fireX + 3.2, y: A.terrain.heightAt(h.fireX + 3.2, h.fireZ - 2), z: h.fireZ - 2, r: 2, tag: 'daily', label: 'Daily supply crate', hold: 0.6, cond: () => this.dailyReady(), act: () => this.claimDaily() });
      this.mesh(box(1.0, 0.6, 0.7), MAT.paintGreen, this.daily.x, this.daily.y + 0.3, this.daily.z);
      add({ x: h.fireX - 3, y: A.terrain.heightAt(h.fireX - 3, h.fireZ + 3), z: h.fireZ + 3, r: 2, tag: 'note_out', label: "Read: Petro's ledger", cond: () => S.stage >= 2 && !S.notes.out_0, act: () => this.readNote('out_0') });
      this.mesh(box(0.25, 0.04, 0.18), MAT.paper, h.fireX - 3, A.terrain.heightAt(h.fireX - 3, h.fireZ + 3) + 0.8, h.fireZ + 3);
      this.mesh(box(1.4, 0.8, 0.7), MAT.woodDark, h.fireX - 3, A.terrain.heightAt(h.fireX - 3, h.fireZ + 3) + 0.4, h.fireZ + 3);
      this.artifactSpot('glasseye', -330, A.terrain.heightAt(-330, 60) + 0.6, 60);
      this.spawnOutdoorNpcs();
    } else {
      const lvl = (y) => (y < -5 ? 1 : 0);
      if (A.exit) add({ x: A.exit.x, y: 0, z: A.exit.z, r: 2, label: A.id === 'plant' ? 'Exit — Administrative Building' : 'Exit to the Zone', act: () => g.goArea('outdoor') });
      if (A.roofExit) add({ x: A.roofExit.x, y: A.roofExit.y, z: A.roofExit.z, r: 1.7, label: 'Climb out onto the roof', act: () => g.goArea('outdoor', false, 'roof') });
      A.stairs.forEach((s, i) => { const other = A.stairs[i ^ 1]; if (!other) return; add({ x: s.x, y: s.y, z: s.z, r: 1.8, tag: 'stairs' + s.level, label: s.level === 0 ? 'Descend the stairs' : 'Climb the stairs', act: () => { if (A.id === 'plant' && s.level === 0 && !S.flags.breakers) { g.hud.notify('A flooded grate seals the stairs down — the pumps need power', 3.5); Audio.play('dry'); return; } g.teleport(other.x + 1.6, other.y, other.z, other.level === 0 ? Math.PI : 0); } }); });
      A.loot.forEach((l, i) => this.lootSpot(A.id + '_l' + i, l.x, l.y, l.z, l.kind === 'med' ? 'med' : l.kind === 'body' ? 'body' : 'crate', false));
      A.notes.forEach((n, i) => { const id = A.id + '_' + i; if (!NOTES[id]) return; add({ x: n.x, y: n.y, z: n.z, r: 1.8, tag: 'note' + i, label: 'Read: ' + NOTES[id].title, act: () => this.readNote(id), cond: () => true }); this.mesh(box(0.22, 0.02, 0.3), MAT.paper, n.x, n.y + 0.79, n.z); });
      A.artifacts.forEach((a) => { if (ART_FOR[A.id]) this.artifactSpot(ART_FOR[A.id], a.x, a.y, a.z); });
      A.breakers.forEach((b, i) => { b.on = !!S.flags['br' + i]; const lever = this.mesh(box(0.08, 0.35, 0.08), MAT.redLight, b.x, b.y + 1.25, b.z); lever.rotation.x = b.on ? -0.6 : 0.6; b.lever = lever;
        add({ x: b.x, y: b.y, z: b.z, r: 1.8, tag: 'breaker', label: 'Throw the breaker', cond: () => !b.on, act: () => this.throwBreaker(b, i) }); });
      A.terminals.forEach((t) => {
        if (A.id === 'plant') add({ x: t.x, y: t.y, z: t.z, r: 2.2, tag: 'az5', label: 'Reroute backup power (AZ-5 console)', hold: 1.2, cond: () => !S.flags.az5 && S.stage >= 6, act: () => { S.flags.az5 = 1; g.hud.notify('Backup power rerouted to the transformer hall', 3); Audio.play('elec', { vol: 0.8 }); Audio.play('alarm', { vol: 0.4 }); g.flash(0.6, 0.8, 1, 0.3); this.refreshObjective(); g.save(); } });
        if (A.id === 'bunker') add({ x: t.x, y: t.y, z: t.z, r: 2.2, tag: 'console', label: 'Patch in the receiver', hold: 1.0, cond: () => S.flags.metNadia && S.flags.receiver && !S.flags.triangulated && !this.defending, act: () => this.startTriangulation(t) });
      });
      A.doors.forEach((d) => { if (S.flags[d.blast ? 'blastOpen' : 'lOpen']) this.openDoor(d, true);
        add({ x: d.x, y: d.y, z: d.z, r: 2.3, tag: d.blast ? 'blast' : 'ldoor', label: d.blast ? (S.flags.nadiaCode ? 'Enter code 0-4-2-6' : 'Blast door — code required') : 'Locked — no power', cond: () => !d.open, act: () => this.tryDoor(d) }); });
      // interior enemies
      if (!S.cleared[A.id] || S.time - S.cleared[A.id] > 600) {
        const list = [];
        A.spawns.forEach((s, i) => {
          if (s.boss) {
            if (A.id === 'school' && !S.killed.maskborn) list.push(g.enemies.spawn('maskborn', s.x, s.y, s.z, { tag: 'maskborn', wander: false }));
            if (A.id === 'plant' && s.y > -5 && !S.killed.stoker && S.stage >= 6) list.push(g.enemies.spawn('brute', s.x, s.y, s.z, { tag: 'stoker', wander: false, hp: 1300 }));
            return;
          }
          if (A.id === 'plant' && S.stage < 6) { if (i % 3 === 2) return; list.push(g.enemies.spawn(i % 4 === 1 ? 'raven' : 'husk', s.x, s.y, s.z, { wander: true, hp: 70, dmgMul: 0.7 })); return; }
          const kinds = INTERIOR_KINDS[A.id][lvl(s.y)] || INTERIOR_KINDS[A.id][0];
          list.push(g.enemies.spawn(kinds[i % kinds.length], s.x, s.y, s.z, { wander: true }));
        });
        g.director.active[A.id] = list;
      }
      // NPCs
      for (const n of A.npcs) {
        if (A.id === 'hospital' && !S.flags.yuriLeft) { this.yuri = this.npc('yuri', 'civ_yuri', n.x, n.y, n.z, 0, 'lying', 'Cpl. Yuri Melnyk', () => this.talkYuri()); }
        if (A.id === 'hospital' && S.flags.yuriLeft) this.mesh(box(0.5, 0.25, 1.7), MAT.cloth, n.x, n.y + 0.12, n.z);
        if (A.id === 'bunker') this.npc('nadia', 'civ_nadia', n.x, n.y, n.z, Math.PI, 'stand', 'Nadia Shevchuk', () => this.talkNadia());
      }
      if (A.id === 'plant') this.setupPlant(A);
      if (A.id === 'hospital') for (const h of A.hot) g.fx.glowPulse(h.x, 0.3, h.z, 0.1, 0, 0, 0, 0.01);
    }
  }
  mesh(geo, mat, x, y, z) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; this.g.area.group.add(m); this.extra.push(m); return m; }
  npc(id, kind, x, y, z, yaw, pose, name, talk) {
    const e = this.g.enemies.spawn(kind, x, y, z, { yaw, pose, wander: false }); this.npcs[id] = e;
    this.inter.push({ x, y, z, r: pose === 'lying' ? 2.4 : 2.6, tag: id, label: 'Talk to ' + name, act: () => { e.talking = true; talk(); }, npc: e });
    return e;
  }
  lootSpot(id, x, y, z, table, showMesh) {
    const S = this.S; if (S.looted[id] && S.time - S.looted[id] < 1200) return;
    if (showMesh) this.mesh(table === 'bag' ? box(0.6, 0.35, 0.35) : box(0.9, 0.6, 0.6), table === 'bag' ? MAT.olive : table === 'mil' ? MAT.paintGreen : MAT.wood, x, y + (table === 'bag' ? 0.17 : 0.3), z);
    this.inter.push({ x, y, z, r: 1.9, tag: 'loot', label: table === 'med' ? 'Search the medicine cabinet' : table === 'bag' ? 'Search the bag' : table === 'body' ? 'Search the body' : 'Search the crate', hold: 0.9, act: (o) => { o.done = true; S.looted[id] = S.time || 1; this.giveLoot(rollLoot(table, Math.random, table === 'mil' ? 3 : 2)); this.g.player.noise = 25; } });
  }
  artifactSpot(id, x, y, z) {
    const S = this.S; if (S.arts[id]) return; const A = ARTIFACTS[id];
    const m = this.mesh(sphere(0.12, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(A.color).multiplyScalar(3), toneMapped: false }), x, y, z); m.userData.art = true;
    this.inter.push({ x, y, z, r: 1.8, tag: 'art', label: 'Take artifact: ' + A.name, act: (o) => { o.done = true; S.arts[id] = 1; this.g.player.arts = S.arts; m.visible = false; this.g.hud.notify(`Artifact found: ${A.name} — ${A.desc}`, 5); Audio.play('pickup', { vol: 0.8 }); Audio.play('whisper', { vol: 0.4 }); SDK.happytime(); this.g.save(); } });
  }
  giveLoot(list, quiet) {
    const S = this.S; const msgs = [];
    for (const it of list) {
      if (it.type === 'ammo') { S.ammo[it.id] = (S.ammo[it.id] || 0) + it.n; msgs.push(`${AMMO[it.id].name} ×${it.n}`); }
      else if (it.type === 'item') { S.items[it.id] = (S.items[it.id] || 0) + it.n; msgs.push(`${ITEMS[it.id].name}${it.n > 1 ? ' ×' + it.n : ''}`); }
      else if (it.type === 'cash') { S.cash += it.n; msgs.push(`₴${it.n}`); }
      else if (it.type === 'weapon') { const w = S.weap[it.id]; const had = w.own; w.own = true; if (!had) { this.g.weapons.equip(it.id); msgs.push(WEAPONS[it.id].name); } }
    }
    if (!msgs.length) msgs.push('Nothing useful');
    if (!quiet) { this.g.hud.notify('Found: ' + msgs.join(', '), 3.5); Audio.play('pickup', { vol: 0.6 }); }
    this.g.hud.dirty = true;
  }
  readNote(id) { const S = this.S; const first = !S.notes[id]; S.notes[id] = 1; this.g.hud.showNote(NOTES[id].title, NOTES[id].body); Audio.play('paper', { vol: 0.7 }); if (first) { this.g.hud.notify('Document added to your journal', 2); this.onNote(id); } }
  onNote(id) {
    const S = this.S;
    if (id === 'hospital_1' && S.stage === 2) { this.setStage(3); setTimeout(() => this.radio('The school, Kestrel. Middle School No. 3. Get the receiver — and don’t believe everything you read in there.', 6), 2500); }
    if (id === 'out_0') S.flags.petroWarned = 1;
  }
  // ---------- daily retention hook ----------
  today() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  dailyReady() { return this.S.daily !== this.today() && this.S.stage >= 1; }
  claimDaily() {
    const S = this.S; const y = new Date(Date.now() - 864e5); const yest = y.getFullYear() + '-' + (y.getMonth() + 1) + '-' + y.getDate();
    S.streak = S.daily === yest ? (S.streak || 0) + 1 : 1; S.daily = this.today();
    const loot = rollLoot('daily'); for (const l of loot) if (l.type === 'cash') l.n += Math.min(10, S.streak) * 100;
    if (S.streak >= 3 && !S.weap.svd.own) loot.push({ type: 'weapon', id: 'svd' });
    this.giveLoot(loot); this.g.hud.notify(`Daily supply crate — streak: ${S.streak} day${S.streak > 1 ? 's' : ''}. Come back tomorrow for more!`, 5); SDK.happytime(); this.g.save();
  }
  // ---------- outdoor NPCs ----------
  spawnOutdoorNpcs() {
    const g = this.g, S = this.S, A = g.area; if (A.id !== 'outdoor') return;
    for (const k of ['petro', 'sych', 'lyosha']) if (this.npcs[k]) { this.npcs[k].despawn(); this.inter = this.inter.filter((i) => i.tag !== k); delete this.npcs[k]; }
    const h = A.spots.hut, H = A.terrain.heightAt;
    this.npc('petro', 'civ_petro', h.npcX, H(h.npcX, h.npcZ), h.npcZ, 2.4, 'sit', 'Petro', () => this.talkPetro());
    if (S.stage >= 4 && !S.flags.sychKilled && !S.flags.sychSpared && !(S.flags.sychRefused) && !(S.flags.sychRoute && !S.flags.sychBetrayed)) { const x = -258, z = -436; this.npc('sych', 'civ_sych', x, H(x, z), z, 3.4, 'stand', 'Sych', () => this.talkSych()); }
    if (!S.flags.lyoshaTurned) { const x = POI.yanov.x - 6, z = POI.yanov.z + 5; this.npc('lyosha', 'civ_lyosha', x, H(x, z), z, 0.4, 'lying', 'Lyosha', () => this.talkLyosha()); }
  }
  // ---------- dialogue trees ----------
  dlg(name, text, choices) { this.g.hud.dialog(name, text, choices); }
  endTalk() { this.g.hud.closeDialog(); for (const k in this.npcs) this.npcs[k].talking = false; }
  talkPetro() {
    const S = this.S, g = this.g;
    if (S.stage <= 1 && !S.flags.metPetro) {
      const back = () => this.dlg('Petro', 'Ask, ask. Petro has time. Petro has nothing but time.', opts());
      const opts = () => [
        { t: 'Who are the Ravens?', f: () => this.dlg('Petro', 'Soldiers. Were. The cordon unit that stayed after the tremor. Now they wear the masks and pray to the clicking of their dosimeters. They say something under the reactor talks to them. They call it the Shepherd.', [{ t: 'Go on.', f: back }]) },
        { t: "I'm looking for Dr. Kovalenko's team.", f: () => { S.flags.metPetro = 1; this.dlg('Petro', 'The scientists? Their truck went to Pripyat — to the hospital, Medical Unit 126. Nobody came back out. Here — take my old TOZ. Better you than the rust. And come back when you have things to sell.', [{ t: 'Thank you, Petro. [Receive TOZ-34]', f: () => { this.giveLoot([{ type: 'weapon', id: 'toz' }, { type: 'ammo', id: '12g', n: 12 }]); this.setStage(2); this.endTalk(); setTimeout(() => this.radio('Hospital No. 126 is in the north of Pripyat. Find the expedition log. Move, Kestrel.', 5), 1500); } }]); } },
      ];
      this.dlg('Petro', 'Easy, easy! Lower that thing. You came on the helicopter, yes? I saw the Ravens shoot at it. Sit. Warm your hands. Nobody is in a hurry in the Zone — except the dead.', opts());
      return;
    }
    const opts = [{ t: 'Show me what you have. [Trade]', f: () => { this.endTalk(); g.hud.openTrade(); } }];
    if (S.flags.metSych && !S.flags.petroSych) opts.push({ t: 'Do you know a man called Sych?', f: () => { S.flags.petroSych = 1; S.flags.petroWarned = 1; this.dlg('Petro', 'Sych. Pah! He sells people to the Ravens for cartridges. Two I saw myself. If he offers you a "clean path", walk the other way.', [{ t: 'Noted.', f: () => this.talkPetro() }]); } });
    if (!S.side.brute) opts.push({ t: 'Need help with anything?', f: () => this.dlg('Petro', 'Something lives in the cooling tower by the pond. Big. It took my goat — and before that, my nephew. Bring me its heart. I will give you my army vest and money besides.', [{ t: "I'll hunt it. [Side quest]", f: () => { S.side.brute = 1; g.hud.notify('New side quest: The Beast of the Cooling Tower', 3); Audio.play('quest', { vol: 0.5 }); this.talkPetro(); } }, { t: 'Not now.', f: () => this.talkPetro() }]) });
    if (S.side.brute === 1 && S.arts.heart) opts.push({ t: "The beast is dead. Here's proof.", f: () => { S.side.brute = 2; S.armor = Math.max(S.armor, 1); S.cash += 900; g.hud.notify('Reward: Army Flak Vest + ₴900', 4); Audio.play('pickup'); SDK.happytime(); this.dlg('Petro', 'Its heart still beats! Keep it — it is yours, it will keep you alive. And take the vest. My nephew would have wanted someone to wear it.', [{ t: 'Rest easy, Petro.', f: () => this.endTalk() }]); } });
    opts.push({ t: 'Goodbye.', f: () => this.endTalk() });
    const lines = ['Back alive? Good, good. Sit.', 'The dosimeter clicks like rain tonight. Stay close to the fire.', 'You smell of the plant. Drink something — it helps. A little.'];
    this.dlg('Petro', lines[(Math.random() * lines.length) | 0], opts);
  }
  talkYuri() {
    const S = this.S, g = this.g; S.flags.metYuri = 1; this.refreshObjective();
    if (S.flags.yuriSaved) { this.dlg('Cpl. Yuri Melnyk', "I'll live. Thanks to you. When I can stand, I'll head for the plant. If you go in there — I'll be watching your back.", [{ t: 'Take care, Yuri.', f: () => this.endTalk() }]); return; }
    const choices = () => [
      { t: `[Give medkit] Hold still. This will hurt.${S.items.medkit > 0 ? '' : ' (no medkit)'}`, dis: S.items.medkit <= 0, f: () => { S.items.medkit--; S.flags.yuriSaved = 1; Audio.play('heal'); g.hud.dirty = true; this.dlg('Cpl. Yuri Melnyk', "Agh— ...thank you. Listen: the doctor's log is in the basement morgue. And whatever you do — don't touch the clothes down there. When I can walk, I'll come to the plant. I owe you.", [{ t: 'I’ll hold you to that.', f: () => { this.endTalk(); g.save(); } }]); } },
      { t: "I can't spare supplies.", f: () => { S.flags.yuriLeft = 1; this.dlg('Cpl. Yuri Melnyk', 'Then... take my rifle. Someone should use it. Tell my mother... no. Tell no one.', [{ t: '[Take the AK-74]', f: () => { this.giveLoot([{ type: 'weapon', id: 'ak' }, { type: 'ammo', id: '5.45', n: 60 }]); this.endTalk(); if (this.yuri) { this.yuri.pose = 'lying'; this.yuri.mesh.rotation.z = 0.3; } g.save(); } }]); } },
      { t: 'What happened here?', f: () => this.dlg('Cpl. Yuri Melnyk', "We were the scientists' escort. The tremor came, then the clicking... My squad started wearing their masks to sleep. Then they stopped taking them off. Now they call themselves Ravens. They shot me when I wouldn't kneel.", choices()) },
    ];
    this.dlg('Cpl. Yuri Melnyk', "...Don't shoot. Corporal Yuri Melnyk, 25th Brigade. My leg is... I'm bleeding out. Please.", choices());
  }
  talkLyosha() {
    const S = this.S, g = this.g;
    if (S.flags.lyoshaSaved) { this.dlg('Lyosha', 'I can feel my hands again. The stash is in the last wagon — take it all. God keep you.', [{ t: 'Rest.', f: () => this.endTalk() }]); return; }
    if (S.flags.lyoshaLeft) { this.dlg('Lyosha', '...so cold... the clicking... it is singing to me...', [{ t: '[Leave]', f: () => this.endTalk() }]); return; }
    this.dlg('Lyosha', "Antirad... do you have antirad? I slept in the wagons. The dust... I'm burning inside.", [
      { t: `[Give antirad]${S.items.antirad > 0 ? '' : ' (none)'}`, dis: S.items.antirad <= 0, f: () => { S.items.antirad--; S.flags.lyoshaSaved = 1; g.hud.dirty = true; this.giveLoot([{ type: 'cash', n: 450 }, { type: 'item', id: 'grenade', n: 2 }, { type: 'ammo', id: '5.45', n: 30 }]); this.dlg('Lyosha', 'Bless you... Under the floor of the last wagon — my stash. Here, I carried some of it with me. Take it.', [{ t: 'Get somewhere safe.', f: () => this.endTalk() }]); } },
      { t: "Sorry. I can't.", f: () => { S.flags.lyoshaLeft = 1; S.flags.lyoshaLeftT = S.time; this.endTalk(); } },
    ]);
  }
  talkSych() {
    const S = this.S, g = this.g; S.flags.metSych = 1;
    if (S.flags.sychBetrayed) {
      this.dlg('Sych', "You... alive? Listen, listen, brother — I had no choice! They would have skinned me!", [
        { t: 'Give me one reason not to shoot you.', f: () => this.dlg('Sych', 'My SVD! Take it — the best rifle in the Zone. Just let me go. Please.', [
          { t: '[Spare him] Get out of the Zone, Sych.', f: () => { S.flags.sychSpared = 1; this.giveLoot([{ type: 'weapon', id: 'svd' }, { type: 'ammo', id: '7.62', n: 20 }]); this.endTalk(); this.npcs.sych && this.npcs.sych.despawn(); g.save(); } },
          { t: '[Shoot him]', f: () => { S.flags.sychKilled = 1; this.endTalk(); Audio.play('pistol'); const n = this.npcs.sych; if (n) { n.npc = false; n.ally = false; n.dead = true; n.deadT = 0; n.fallDir = 1; } this.giveLoot([{ type: 'weapon', id: 'svd' }, { type: 'ammo', id: '7.62', n: 10 }]); g.save(); } },
        ]) },
      ]);
      return;
    }
    const opts = () => {
      const o = [
        { t: 'Lead the way.', f: () => { S.flags.sychRoute = 1; this.dlg('Sych', 'Smart. Go west, through the Red Forest. My friend waits at the old pumping station. Tell him Sych sent you.', [{ t: '[Leave]', f: () => { this.endTalk(); this.refreshObjective(); this.npcs.sych && this.npcs.sych.despawn(); } }]); } },
        { t: "I'll take the road.", f: () => { S.flags.sychRefused = 1; this.dlg('Sych', 'Your funeral, brother. Your funeral.', [{ t: '[Leave]', f: () => { this.endTalk(); this.npcs.sych && this.npcs.sych.despawn(); } }]); } },
      ];
      if (S.flags.petroWarned) o.push({ t: 'Petro says you sell people to the Ravens.', f: () => this.dlg('Sych', 'Petro! Petro is an old drunk who talks to his goats. Do I look like a Raven?', opts()) });
      return o;
    };
    this.dlg('Sych', "Psst. You, with the receiver. Orlova's courier, yes? The north road to Duga is mined since Tuesday. I know a path through the Red Forest — clean, quiet. For you — free.", opts());
  }
  ambush() { this.say('Sych (radio)', 'Sorry, brother. Cartridges are cartridges.', 4); Audio.play('radio', { vol: 0.6 }); }
  talkNadia() {
    const S = this.S, g = this.g; const first = !S.flags.metNadia; S.flags.metNadia = 1; this.refreshObjective();
    if (S.flags.triangulated) {
      if (!S.flags.nadiaCode) { S.flags.nadiaCode = 1; this.setStage(6); }
      this.dlg('Nadia Shevchuk', 'It sleeps directly beneath the Elephant’s Foot. The bunker blast door uses the old civil-defence code — 0-4-2-6. I rigged charges down there months ago. When it is weak, bring the ceiling down on it. Don’t let Orlova have it.', [{ t: 'I’ll end it.', f: () => { this.endTalk(); setTimeout(() => this.radio('Whatever she told you, Kestrel — she has been alone in the dark for weeks. Radiation psychosis. Stay on mission. Bring me a sample.', 7), 1500); } }]);
      return;
    }
    const opts = () => {
      const o = [{ t: 'What truth?', f: () => this.dlg('Nadia Shevchuk', 'Project LAZARUS. The thing under Unit 4 is alive — fused corium, flesh and glass, and it grows. Orlova wants a living sample. Our expedition was bait. You are bait too.', opts()) }];
      if (S.flags.receiver) o.push({ t: 'I have the receiver.', f: () => this.dlg('Nadia Shevchuk', 'Then we can find exactly where it sleeps. Patch it into the console in the server room. The Ravens will hear the array wake up — hold them off while it locks on.', [{ t: 'On it.', f: () => this.endTalk() }]) });
      o.push({ t: 'Later.', f: () => this.endTalk() });
      return o;
    };
    this.dlg('Nadia Shevchuk', first ? "Stay back! ...You're not a Raven. Orlova sent you? Then listen carefully, because she won't tell you the truth." : 'Still alive. Good.', opts());
  }
  // ---------- events ----------
  startTriangulation(t) {
    const g = this.g; this.defending = 40; g.hud.notify('Triangulating… hold the bunker for 40 seconds!', 4); Audio.play('elec', { vol: 0.8 }); Audio.play('alarm', { vol: 0.5 });
    const A = g.area; const sp = A.spawns.length ? A.spawns : [{ x: A.spawn.x, y: 0, z: A.spawn.z }];
    this.waveT = 0; this.waveSp = sp;
  }
  throwBreaker(b, i) {
    const S = this.S, g = this.g;
    if (!S.flags.az5) { g.hud.notify('No power — reroute the backup line in Control Room 4 first', 3); Audio.play('dry'); return; }
    b.on = true; S.flags['br' + i] = 1; b.lever.rotation.x = -0.6; Audio.play('spark', { pos: b, vol: 0.9 }); g.fx.sparksBurst(b.x, b.y + 1.4, b.z, 20); g.flash(0.6, 0.8, 1, 0.25);
    if (this.breakersOn() >= 3) { S.flags.breakers = 1; g.hud.notify('Power restored. The turbine hall door is open.', 3); for (const d of g.area.doors) if (!d.blast) this.openDoor(d); S.flags.lOpen = 1; Audio.play('alarm', { vol: 0.5 }); g.save(); }
    this.refreshObjective();
  }
  tryDoor(d) {
    const S = this.S, g = this.g;
    if (!d.blast) { g.hud.notify(S.flags.breakers ? 'The door grinds open.' : 'Locked. The motor is dead — restore power.', 2.5); if (S.flags.breakers) this.openDoor(d); else Audio.play('dry'); return; }
    if (!S.flags.nadiaCode) { g.hud.notify('The blast door needs a four-digit code.', 3); Audio.play('dry'); return; }
    S.flags.blastOpen = 1; this.openDoor(d); g.hud.notify('0-4-2-6. The blast door unseals with a hiss.', 3); this.refreshObjective(); g.save();
  }
  openDoor(d, instant) {
    if (d.open) return; d.open = true; this.g.area.world.remove(d.col);
    const G = this.g.area.grids && this.g.area.grids[d.level]; if (G) { G.walk[d.j * G.W + d.i] = 1; G.valid = false; }
    if (instant) { d.mesh.position.y = d.y + 3.1; return; }
    Audio.play('door', { pos: d, vol: 0.9 }); Audio.play('creak', { pos: d, vol: 0.6 }); d.anim = 0;
  }
  setupPlant(A) {
    const g = this.g, S = this.S;
    if (A.boss) {
      // Elephant's Foot: corium mass + boss trigger
      const f = A.boss; const foot = this.mesh(cyl(1.3, 1.8, 2.2, 14, 2), MAT.corium, f.x, f.y + 1.1, f.z); foot.scale.set(1, 1, 1.2);
      this.mesh(sphere(1.4, 12, 8), MAT.corium, f.x + 0.4, f.y + 0.5, f.z - 0.6).scale.set(1.3, 0.5, 1.1);
      this.footPos = f; A.hot.push({ x: f.x, z: f.z, r: 4, v: 2400, y: f.y });
      A.vlights.push({ x: f.x, y: f.y + 3, z: f.z, color: 0xff7a30, intensity: 30, range: 26, flicker: true });
      if (!S.killed.shepherd) this.inter.push({ x: f.x, y: f.y, z: f.z - 4, r: 4.5, tag: 'arena', auto: true, act: (o) => { o.done = true; this.startBoss(); } });
      else this.inter.push({ x: f.x, y: f.y, z: f.z - 5, r: 3, tag: 'endagain', label: 'The chamber is silent', act: () => {} });
      // toxic spores in the bunker-level dorms
      g.director.gasCloud(A.OFF + 31 * 1.5, A.levelY[1], 4 * 1.5, 6, 1e9, true, 7); g.director.gasCloud(A.OFF + 33 * 1.5, A.levelY[1], 6.5 * 1.5, 4, 1e9, true, 7);
    }
    if (S.flags.yuriSaved && S.stage >= 6 && A.spawn) { const e = g.enemies.spawn('ally', A.spawn.x + 2, A.spawn.y, A.spawn.z + 2, { wander: false }); this.allyYuri = e; setTimeout(() => this.say('Yuri', "Told you I'd come. Lead the way — I've got your back.", 5), 1200); }
  }
  startBoss() {
    const g = this.g, f = this.footPos; if (!f) return; this.setStage(7);
    const e = g.enemies.spawn('shepherd', f.x, f.y, f.z + 0.5, { tag: 'shepherd', state: 'chase', wander: false, yaw: Math.PI }); e.alertT = 1e9; e.lastSeen.copy(g.player.pos); this.boss = e;
    g.hud.boss('THE SHEPHERD', 1); Audio.play('screech_long', { vol: 1, important: true }); Audio.play('demon', { vol: 1, delay: 0.6 }); g.player.shake = 1; g.flash(1, 0.55, 0.2, 0.8);
    this.radio('That’s it, Kestrel! Weaken it, then cut a sample! Don’t you dare destroy it!', 6); g.combatPulse = 100;
  }
  bossKilled() {
    const g = this.g, S = this.S; g.hud.boss(null); SDK.happytime();
    setTimeout(() => {
      const ch = [{ t: 'Cut a sample for Orlova.', f: () => this.ending('harvest') }];
      if (S.flags.nadiaCode) ch.push({ t: "Trigger Nadia's charges. Bury it.", f: () => this.ending('silence') });
      this.dlg('The chamber', 'The mass is still. Its glass eyes dim one by one. Your dosimeter screams. Orlova is shouting in your earpiece. Somewhere above, Nadia’s charges wait for a signal.', ch);
    }, 2200);
  }
  ending(kind) {
    const g = this.g, S = this.S; this.endTalk(); S.ending = kind; S.stage = 8; S.killed.shepherd = 1;
    const ep = [];
    ep.push(S.flags.yuriSaved ? 'Corporal Yuri Melnyk walked out of the Zone on a crutch carved from a hospital bed. He named his daughter after the helicopter pilot who never came back.' : 'Corporal Yuri Melnyk’s dog tags still hang in Ward 3. Nobody came for them.');
    ep.push(S.flags.lyoshaSaved ? 'Lyosha the scavenger recovered. He tells the story of the stranger with the antirad in every bar in Kyiv.' : S.flags.lyoshaLeft ? 'Something still walks the platforms of Yanov station at night, whispering for antirad.' : 'Nobody remembers the man in the wagons.');
    ep.push(S.flags.sychKilled ? 'Sych was buried in the Red Forest. The Ravens left one cartridge on his grave.' : S.flags.sychSpared ? 'Sych left the Zone with nothing. Some say he finally found honest work.' : 'Sych still offers clean paths to anyone who will listen.');
    ep.push(S.side.brute === 2 ? 'Petro hung the vest’s empty hook over his door, and for the first time in years slept through the night.' : 'Petro still sits by the fire, waiting for his goat.');
    const main = kind === 'silence'
      ? 'You press the detonator. Two hundred tonnes of concrete fold over the Elephant’s Foot. The clicking stops — all of it, all across the Zone, for the first time since 1986. Orlova’s channel goes quiet. Nadia meets you at the surface with a bottle of Petro’s vodka.'
      : 'You cut a glowing shard from the mass and seal it in a lead case. Orlova’s helicopter comes for it within the hour — but not for you. Six months later, a second confinement is breached on the other side of the world. The clicking has a new rhythm.';
    g.hud.ending(kind === 'silence' ? 'ENDING: THE SILENCE' : 'ENDING: THE HARVEST', main + '\n\n' + ep.join('\n\n'));
    g.save();
  }
  // ---------- per-frame ----------
  update(dt) {
    const g = this.g, S = this.S, P = g.player;
    // radiation & environment
    let rate;
    if (g.area.id === 'outdoor') rate = radAt(P.pos.x, P.pos.z) * (g.atmo && g.atmo.storm > 0.5 ? 1.2 : 1);
    else { const [a, b] = AREA_RAD[g.area.id] || [0.3, 0.3]; rate = P.pos.y < -5 ? b : a; if (g.area.id === 'plant' && P.pos.y > -5) { const x = P.pos.x / 1.5; if (x > 37 && x < 53) rate *= 1.8; } }
    for (const h of g.area.hot || []) { const d2 = (P.pos.x - h.x) ** 2 + (P.pos.z - h.z) ** 2; if (Math.abs((h.y ?? P.pos.y) - P.pos.y) < 6) rate += h.v * Math.exp(-d2 / (h.r * h.r)); }
    P.environment(dt, rate, g.director.toxicAt(P.pos.x, P.pos.y, P.pos.z));
    // door animations
    for (const d of g.area.doors || []) if (d.anim !== undefined && d.anim < 1) { d.anim = Math.min(1, d.anim + dt * 0.4); d.mesh.position.y = d.y + d.anim * 3.1; }
    // triangulation defense
    if (this.defending > 0) {
      this.defending -= dt; this.waveT -= dt; g.combatPulse = 3;
      if (this.waveT <= 0 && g.enemies.count() < 6) { this.waveT = 7; const s = this.waveSp[(Math.random() * this.waveSp.length) | 0]; const e = g.enemies.spawn(Math.random() < 0.6 ? 'raven' : 'husk', s.x, s.y, s.z, { state: 'chase' }); e.lastSeen.copy(P.pos); e.alertT = 30; }
      g.hud.progress(1 - this.defending / 40);
      if (this.defending <= 0) { this.defending = 0; g.hud.progress(-1); S.flags.triangulated = 1; g.hud.notify('Signal locked: directly beneath Unit 4. Talk to Nadia.', 4); Audio.play('quest'); this.refreshObjective(); g.save(); }
    }
    // Lyosha turns
    if (g.area.id === 'outdoor' && S.flags.lyoshaLeft && !S.flags.lyoshaTurned && S.time - (S.flags.lyoshaLeftT || 0) > 150 && this.npcs.lyosha) {
      const n = this.npcs.lyosha; if (n.pos.distanceTo(P.pos) > 40) { S.flags.lyoshaTurned = 1; const x = n.pos.x, y = n.pos.y, z = n.pos.z; n.despawn(); this.inter = this.inter.filter((i) => i.tag !== 'lyosha'); delete this.npcs.lyosha; g.enemies.spawn('husk', x, y, z, { hp: 160, wander: true }); }
    }
    // stage progressions by location
    if (S.stage === 4 && g.area.id === 'bunker') this.setStage(5);
    if (S.stage === 5 && g.area.id === 'outdoor' && S.flags.triangulated && !S.flags.nadiaCode) { S.flags.nadiaCode = 1; this.setStage(6); }
    if (S.stage >= 6 && S.stage < 7 && g.area.id === 'plant' && S.flags.blastOpen) S.flags.lowerDoor = 1;
    if (S.stage === 6 && g.area.id === 'plant' && P.pos.y < -5) S.flags.lowerDoor = 1;
    if (this.boss && this.boss.active) g.hud.boss('THE SHEPHERD', Math.max(0, this.boss.hp / this.boss.maxHp));
  }
}
