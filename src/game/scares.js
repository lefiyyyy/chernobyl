import * as THREE from 'three';
import { Audio } from '../core/audio.js';
import { corpseMesh } from './enemies.js';

// One-shot scripted moments along the main route. Each fires once per save (S.flags['sc_' + id]).
// Positions are in area space (plant level 0 has y = 0; the stairwell tower is at x≈105-109).
const C = (i) => (i + 0.5) * 1.5;
const LIST = {
  plant: [
    { id: 'stairsound', type: 'sound', x: 106.4, y: 8, z: 5.6, r: 2.5, snd: [['whoosh', 0.5, 0], ['zgrowl2', 0.45, 0.5], ['door', 0.6, 1.1]] },
    { id: 'wave', type: 'wave', x: 101.5, y: 0, z: 3.75, r: 2.6, from: 70, to: 100, zMax: 6.2 },
    { id: 'drag', type: 'drag', x: C(59) + 6, y: 0, z: 4.2, r: 3.6, body: [C(59), 5.0], path: [[C(59), 5.0], [C(59) - 0.1, 7.2], [C(59) - 0.6, 12.6]], husk: [C(59) - 1.0, 14.1] },
    { id: 'dying', type: 'dying', x: C(55) + 0.2, y: 0, z: C(15), r: 2.3, seat: [C(55) - 0.72, C(15), Math.PI / 2] },
    { id: 'lockers', type: 'sound', x: C(63), y: 0, z: C(12) - 0.4, r: 2.0, snd: [['door', 1, 0], ['creak', 0.7, 0.3], ['zgrowl1', 0.5, 0.9]], shake: 0.25 },
    { id: 'blackout', type: 'blackout', x: C(60), y: 0, z: C(21) + 0.5, r: 2.4, dur: 2.1, spawn: [['husk', C(52), C(24)], ['husk', C(56), C(26)]] },
    { id: 'fall', type: 'fall', x: C(47), y: 0, z: C(24), r: 4.0, at: [C(44), C(23)], h: 11 },
    { id: 'radio', type: 'radio', x: C(16), y: 0, z: C(8), r: 5.5, who: 'UNKNOWN (radio)', text: '…Bravo-two, anyone on this channel… they wear our masks. They’re under minus twenty, in the rooms where the water was. Don’t go down without power… [static]' },
    { id: 'whisper', type: 'whisper', x: C(28) + 1.5, y: 0, z: C(24), r: 2.0 },
  ],
};

export class Scares {
  constructor(g) { this.g = g; this.list = []; this.anims = []; this.objs = []; this.dying = null; }
  enter(A) {
    for (const o of this.objs) o.parent && o.parent.remove(o); this.objs.length = 0; this.anims.length = 0; this.dying = null;
    this.A = A; const S = this.g.S; this.list = (LIST[A.id] || []).map((o) => Object.assign({}, o));
    for (const o of this.list) {
      if (o.type === 'drag') { const m = this.add(corpseMesh('soldier', 'supine')); const done = S.flags['sc_drag']; const [x, z] = done ? o.path[o.path.length - 1] : o.body; m.position.set(x, 0, z); o.mesh = m; }
      if (o.type === 'fall' && S.flags['sc_fall']) { const m = this.add(corpseMesh('liquidator', 'prone')); m.position.set(o.at[0], 0, o.at[1]); m.rotation.y = 2.1; }
      if (o.type === 'dying') this.setupDying(o);
    }
  }
  add(m) { this.g.scene.add(m); this.objs.push(m); return m; }
  lampsNear(x, z, r, y = 0) { return (this.A.vlights || []).filter((v) => (v.x - x) ** 2 + (v.z - z) ** 2 < r * r && Math.abs(v.y - y - 3) < 9); }
  off(v, dur, lv = 0) { v.forceT = dur; v.forceLv = lv; }
  update(dt) {
    const g = this.g, P = g.player, S = g.S; if (!this.A) return;
    for (const o of this.list) {
      if (o.fired || S.flags['sc_' + o.id]) continue;
      if ((P.pos.x - o.x) ** 2 + (P.pos.z - o.z) ** 2 > o.r * o.r || Math.abs(P.pos.y - (o.y || 0)) > 2.5) continue;
      if (o.type === 'dying') continue; // interaction-driven
      o.fired = true; S.flags['sc_' + o.id] = 1; this.fire(o);
    }
    for (let i = this.anims.length - 1; i >= 0; i--) { const a = this.anims[i]; a.t += dt; if (a.f(a.t, dt) === false) this.anims.splice(i, 1); }
    if (this.dying && this.dying.alive) { const d = this.dying; d.t += dt; d.mesh.scale.set(1, 1 + Math.sin(d.t * 2.2) * 0.012, 1 + Math.sin(d.t * 2.2) * 0.02);
      const dd = (P.pos.x - d.mesh.position.x) ** 2 + (P.pos.z - d.mesh.position.z) ** 2; d.gt -= dt; if (dd < 100 && d.gt < 0) { d.gt = 3.5 + Math.random() * 3; Audio.play('grunt', { pos: d.mesh.position, vol: 0.45, rate: 0.75, vary: 0.1 }); } }
  }
  fire(o) {
    const g = this.g, P = g.player;
    if (o.type === 'sound') { for (const [n, v, d] of o.snd) Audio.play(n, { vol: v, delay: d, pos: { x: o.x - 4, y: (o.y || 0) - 3, z: o.z } }); if (o.shake) P.shake = Math.max(P.shake, o.shake); }
    else if (o.type === 'wave') {
      const L = (this.A.vlights || []).filter((v) => v.x > o.from && v.x < o.to && v.z < o.zMax && v.y < 6);
      for (const v of L) { const d = (v.x - o.from) / (o.to - o.from) * 1.1; this.anims.push({ t: 0, f: (t) => { if (t < d) return true; this.off(v, 1.5 - d * 0.4); return false; } }); }
      Audio.play('elec', { vol: 0.6 }); Audio.play('zscream', { vol: 0.35, delay: 0.9, pos: { x: o.from, y: 1, z: 3.75 } });
    } else if (o.type === 'drag') {
      const m = o.mesh; const pts = o.path.map(([x, z]) => new THREE.Vector2(x, z)); const curve = new THREE.SplineCurve(pts);
      Audio.play('zscream', { vol: 0.9, pos: { x: pts[0].x, y: 1, z: pts[0].y } }); Audio.play('stinger', { vol: 0.8 }); P.shake = Math.max(P.shake, 0.3);
      for (const v of this.lampsNear(pts[0].x, pts[0].y, 7)) this.off(v, 0.5, 0.2);
      this.anims.push({ t: 0, f: (t) => { const k = Math.min(1, Math.max(0, (t - 0.15) / 1.0)); const e = k * k * (3 - 2 * k) * 0.3 + k * k * 0.7; const p = curve.getPoint(e), p2 = curve.getPoint(Math.min(1, e + 0.02));
        m.position.set(p.x, 0, p.y); m.rotation.y = Math.atan2(p2.x - p.x, p2.y - p.y) + (k < 1 ? Math.sin(t * 30) * 0.04 : 0); m.position.y = Math.abs(Math.sin(t * 18)) * 0.03 * (1 - k);
        if (k >= 1) { const [hx, hz] = o.husk; const e2 = g.enemies.spawn('husk', hx, 0, hz, { wander: false, yaw: Math.atan2(p.x - hx, p.y - hz), hp: 70 }); e2.state = 'idle'; Audio.play('zgrowl1', { pos: { x: hx, y: 1, z: hz }, vol: 0.8, delay: 0.6 }); return false; } return true; } });
    } else if (o.type === 'blackout') {
      const L = this.lampsNear(o.x, o.z + 8, 32); for (const v of L) this.off(v, o.dur + Math.random() * 0.3, 0);
      const s = L[0]; if (s) { g.fx.sparksBurst(s.x, s.y + 0.3, s.z, 40); }
      Audio.play('spark', { vol: 1 }); Audio.play('elec', { vol: 0.8 }); Audio.play('zgrowl2', { vol: 0.8, delay: 1.0, pos: { x: o.spawn[0][1], y: 1, z: o.spawn[0][2] } });
      this.anims.push({ t: 0, f: (t) => { if (t < o.dur) return true; for (const [k, x, z] of o.spawn) { const e = g.enemies.spawn(k, x, 0, z, { wander: false, state: 'chase' }); e.alertT = 20; e.lastSeen.copy(P.pos); } Audio.play('stinger', { vol: 0.9 }); P.shake = Math.max(P.shake, 0.35); return false; } });
    } else if (o.type === 'fall') {
      const m = this.add(corpseMesh('liquidator', 'prone')); m.rotation.set(-0.6, 2.1, 0.3); m.position.set(o.at[0], o.h, o.at[1]); let vy = 0;
      Audio.play('creak', { vol: 0.8, pos: { x: o.at[0], y: o.h, z: o.at[1] } });
      this.anims.push({ t: 0, f: (t, dt) => { if (t < 0.35) return true; vy -= 18 * dt; m.position.y = Math.max(0, m.position.y + vy * dt); m.rotation.x *= 0.92;
        if (m.position.y <= 0) { m.rotation.set(0, 2.1, 0); Audio.play('door', { vol: 1, rate: 0.7, pos: m.position }); Audio.play('grunt', { vol: 0.5, rate: 0.6, pos: m.position, delay: 0.1 }); g.fx.impact(m.position.x, 0.1, m.position.z, 0, 1, 0, 'flesh'); g.fx.impact(m.position.x + 0.4, 0.05, m.position.z, 0, 1, 0, 'concrete'); P.shake = Math.max(P.shake, 0.45); return false; } return true; } });
    } else if (o.type === 'radio') { g.hud.subtitle(o.who, o.text, 7); Audio.play('radio', { vol: 0.7 }); }
    else if (o.type === 'whisper') { Audio.play('whisper', { vol: 0.9 }); for (const v of this.lampsNear(o.x - 6, o.z, 12)) this.off(v, 1.1 + Math.random() * 0.5, 0.05); }
  }
  // a wounded soldier who can be helped, robbed or comforted
  setupDying(o) {
    const g = this.g, S = g.S; const st = S.flags.dying || 0; // 0 alive, 1 helped, 2 dead
    const m = this.add(corpseMesh('soldier', 'sit')); m.position.set(o.seat[0], 0, o.seat[1]); m.rotation.y = o.seat[2];
    this.dying = { mesh: m, alive: st !== 2, t: 0, gt: 1 };
    if (st) return;
    g.story.inter.push({ x: o.x + 0.3, y: 0, z: o.z, r: 2.2, tag: 'dying', label: 'Check on the wounded soldier', cond: () => !S.flags.dying, act: () => this.talk() });
  }
  talk() {
    const g = this.g, S = g.S, h = g.hud; const D = this.dying; const end = () => h.closePanel();
    const die = () => { S.flags.dying = 2; D.alive = false; D.mesh.scale.set(1, 1, 1); Audio.play('death', { pos: D.mesh.position, vol: 0.5, rate: 0.8 }); };
    const give = (am, it) => { for (const k in am) S.ammo[k] = (S.ammo[k] || 0) + am[k]; for (const k in it) S.items[k] = (S.items[k] || 0) + it[k]; g.hud.dirty = true; Audio.play('pickup', { vol: 0.6 }); };
    const opts = [];
    opts.push({ t: S.items.medkit > 0 ? 'Use a medkit on him' : 'Use a medkit on him (you have none)', dis: !(S.items.medkit > 0), f: () => {
      S.items.medkit--; S.flags.dying = 1; give({ '5.45': 60 }, { filter: 1 });
      g.story.dlg('Wounded soldier', 'He grips your sleeve until the shaking stops. “Thank you… Take my magazines. West — through the control room. And Kestrel… if you see Misha down there, it isn’t him anymore.” (+60 rounds, +1 filter)', [{ t: 'Rest. I’ll come back for you.', f: end }]);
      g.hud.notify('You saved a life in the Zone', 3, 'good'); } });
    opts.push({ t: 'Take his ammunition', f: () => { give({ '5.45': 30 }, {}); die(); g.story.dlg('Wounded soldier', 'He doesn’t resist. He watches you take them. By the time you stand up, his eyes have stopped following you. (+30 rounds)', [{ t: '…', f: end }]); } });
    opts.push({ t: 'Stay with him', f: () => { give({}, { antirad: 1 }); die(); g.story.dlg('Wounded soldier', '“…Tell my mother I tried to come home.” He presses a strip of iodine tablets into your hand and doesn’t speak again. (+1 antirad)', [{ t: 'Close his eyes', f: end }]); } });
    g.story.dlg('Wounded soldier', '…You’re not one of them. Good. They came out of the turbine hall, through the vents… dragged Misha away by his feet. I can’t feel my legs. Don’t go down to minus twenty without power.', opts);
  }
}
