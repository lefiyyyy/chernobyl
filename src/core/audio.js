// WebAudio engine: positional one-shots & loops, ambience beds, dynamic music, live Geiger counter.
import { SDK } from './sdk.js';

const FILES = ['pistol','ak','sniper','shotgun','sg_reload','rifle_reload','pistol_reload','dry','cock','zgrowl1','zgrowl2','zscream','screech','screech_long','mscream','demon','croar','dog1','dog2','spark','step_c','step_g0','step_g1','step_g2','step_g3','radio','crow','thunder','heart','whoosh','ricochet','door','explosion','creak','whisper','grunt','death','zipper','heli','wind','darkamb','drip','elec','alarm','gasmask','combat','stinger','pickup','ui','quest','paper','heal'];
const CRITICAL = ['heli','pistol','ak','shotgun','wind','darkamb','combat','zgrowl1','zscream','step_g0','step_g1','step_c','dry','pickup','ui','radio','mscream','grunt','death','whoosh'];

const tmp = { x: 0, y: 0, z: 0 };
export const Audio = {
  ctx: null, master: null, sfx: null, music: null, amb: null, revIn: null,
  buffers: {}, loops: {}, active: [], volume: 0.85, musicVolume: 0.6,
  lx: 0, ly: 0, lz: 0, rx: 1, rz: 0, fx: 0, fz: -1,
  combat: 0, combatTarget: 0, geigerRate: 0, _geigerAcc: 0, clickBuf: null, muted: false, userMuted: false,
  revLevel: 0.15,

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC({ latencyHint: 'interactive' });
    const c = this.ctx;
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    this.master.connect(comp); comp.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.music = c.createGain(); this.music.connect(this.master);
    this.amb = c.createGain(); this.amb.connect(this.master);
    // reverb
    this.conv = c.createConvolver();
    this.conv.buffer = this._ir(2.2);
    this.revIn = c.createGain(); this.revIn.gain.value = 1;
    this.revOut = c.createGain(); this.revOut.gain.value = this.revLevel;
    this.revIn.connect(this.conv); this.conv.connect(this.revOut); this.revOut.connect(this.master);
    this.clickBuf = this._click();
    this.applyVolume();
    SDK.onMuteChange(() => this.applyVolume());
    const resume = () => { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); };
    ['touchend', 'click', 'keydown', 'pointerdown'].forEach((e) => document.addEventListener(e, resume, { passive: true }));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); });
  },
  applyVolume() {
    if (!this.ctx) return;
    const m = SDK.muted || this.userMuted ? 0 : this.volume;
    this.master.gain.setTargetAtTime(m, this.ctx.currentTime, 0.05);
    this.music.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.1);
  },
  _ir(t) {
    const c = this.ctx, n = Math.floor(t * c.sampleRate), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < n; i++) { const e = Math.pow(1 - i / n, 3.2); lp = lp * 0.55 + (Math.random() * 2 - 1) * 0.45; d[i] = lp * e * (i < 300 ? i / 300 : 1); }
    }
    return b;
  },
  _click() {
    const c = this.ctx, n = Math.floor(0.006 * c.sampleRate), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) { const t = i / c.sampleRate; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 1400) * 0.9 + Math.sin(t * 2 * Math.PI * 3300) * Math.exp(-t * 900) * 0.6; }
    return b;
  },
  async loadAll(onProgress) {
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    let done = 0;
    const load = async (name) => {
      try {
        const r = await fetch(`audio/${name}.mp3`);
        const ab = await r.arrayBuffer();
        this.buffers[name] = await new Promise((res, rej) => this.ctx.decodeAudioData(ab, res, rej));
      } catch (e) { console.warn('audio fail', name, e); }
      done++; onProgress && onProgress(done / CRITICAL.length);
    };
    await Promise.all(CRITICAL.map(load));
    // the rest stream in the background
    this._rest = Promise.all(FILES.filter((f) => !CRITICAL.includes(f)).map((n) => load(n)));
  },
  setListener(pos, yaw) {
    this.lx = pos.x; this.ly = pos.y; this.lz = pos.z;
    this.fx = -Math.sin(yaw); this.fz = -Math.cos(yaw);
    this.rx = Math.cos(yaw); this.rz = -Math.sin(yaw);
  },
  _spatial(p, maxDist) {
    const dx = p.x - this.lx, dy = p.y - this.ly, dz = p.z - this.lz;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-4;
    const att = Math.max(0, 1 - d / maxDist); const g = att * att / (1 + d * 0.06);
    const pan = Math.max(-0.92, Math.min(0.92, (dx * this.rx + dz * this.rz) / d));
    const behind = (dx * this.fx + dz * this.fz) / d < -0.3;
    const lpf = 800 + 19000 * Math.pow(att, 2.2) * (behind ? 0.6 : 1);
    return { g, pan, lpf, d };
  },
  // play a sound. opts: vol, rate, pos{x,y,z}, loop, bus ('sfx'|'amb'|'music'), maxDist, rev, detune
  play(name, o = {}) {
    const c = this.ctx; if (!c) return null;
    const buf = this.buffers[name]; if (!buf) return null;
    if (this.active.length > 40 && !o.loop && !o.important) return null;
    const src = c.createBufferSource(); src.buffer = buf;
    src.playbackRate.value = (o.rate || 1) * (o.vary ? 1 + (Math.random() - 0.5) * o.vary : 1);
    if (o.loop) { src.loop = true; src.loopStart = 0.03; src.loopEnd = buf.duration - 0.03; }
    const gain = c.createGain(); const vol = o.vol == null ? 1 : o.vol;
    let node = src, pan = null, lp = null;
    if (o.pos) {
      lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5;
      pan = c.createStereoPanner ? c.createStereoPanner() : null;
      const s = this._spatial(o.pos, o.maxDist || 60);
      gain.gain.value = vol * s.g; lp.frequency.value = s.lpf; if (pan) pan.pan.value = s.pan;
      node.connect(lp); lp.connect(gain); node = gain;
      if (pan) { gain.connect(pan); node = pan; }
    } else { gain.gain.value = vol; src.connect(gain); node = gain; }
    const bus = o.bus === 'amb' ? this.amb : o.bus === 'music' ? this.music : this.sfx;
    node.connect(bus);
    const rv = o.rev == null ? 0.25 : o.rev;
    if (rv > 0) { const s = c.createGain(); s.gain.value = rv; node.connect(s); s.connect(this.revIn); }
    src.start(c.currentTime + (o.delay || 0), o.offset || 0);
    const h = { src, gain, pan, lp, pos: o.pos ? { x: o.pos.x, y: o.pos.y, z: o.pos.z } : null, follow: o.follow || null, vol, maxDist: o.maxDist || 60, loop: !!o.loop, alive: true };
    this.active.push(h);
    src.onended = () => { h.alive = false; };
    return h;
  },
  stop(h, fade = 0.1) {
    if (!h || !h.alive || !this.ctx) return;
    try { h.gain.gain.setTargetAtTime(0, this.ctx.currentTime, fade / 3); h.src.stop(this.ctx.currentTime + fade + 0.05); } catch (e) {}
    h.alive = false;
  },
  setVol(h, v, t = 0.08) { if (h && h.alive) { h.vol = v; if (!h.pos) h.gain.gain.setTargetAtTime(v, this.ctx.currentTime, t); } },
  // ambience bed: named loops faded to target volumes
  setAmbience(targets, t = 1.5) {
    if (!this.ctx) return;
    for (const k in targets) {
      const v = targets[k];
      let h = this.loops[k];
      if (v > 0.001 && (!h || !h.alive)) {
        if (!this.buffers[k]) continue;
        h = this.loops[k] = this.play(k, { loop: true, vol: 0, bus: k === 'darkamb' || k === 'combat' ? 'music' : 'amb', rev: 0, offset: Math.random() * 3 });
      }
      if (h && h.alive) { h.vol = v; h.gain.gain.setTargetAtTime(v, this.ctx.currentTime, t / 3); }
    }
  },
  stopAllLoops() { for (const k in this.loops) this.stop(this.loops[k], 0.5); this.loops = {}; },
  setReverb(level) { this.revLevel = level; if (this.revOut) this.revOut.gain.setTargetAtTime(level, this.ctx.currentTime, 0.4); },
  update(dt) {
    const c = this.ctx; if (!c) return;
    // positional updates
    for (let i = this.active.length - 1; i >= 0; i--) {
      const h = this.active[i];
      if (!h.alive) { this.active.splice(i, 1); continue; }
      if (h.pos) {
        if (h.follow) { h.pos.x = h.follow.x; h.pos.y = h.follow.y; h.pos.z = h.follow.z; }
        const s = this._spatial(h.pos, h.maxDist);
        h.gain.gain.setTargetAtTime(h.vol * s.g, c.currentTime, 0.05);
        h.lp.frequency.setTargetAtTime(s.lpf, c.currentTime, 0.05);
        if (h.pan) h.pan.pan.setTargetAtTime(s.pan, c.currentTime, 0.05);
      }
    }
    // music: dread <-> combat
    this.combat += (this.combatTarget - this.combat) * Math.min(1, dt * (this.combatTarget > this.combat ? 2.5 : 0.35));
    const lc = this.loops.combat, ld = this.loops.darkamb;
    if (this.musicOn) {
      if (this.combat > 0.02 && (!lc || !lc.alive) && this.buffers.combat) this.loops.combat = this.play('combat', { loop: true, vol: 0, bus: 'music', rev: 0 });
      if (this.combat < 0.005 && lc && lc.alive && this.combatTarget === 0) { this.stop(lc, 0.5); this.loops.combat = null; }
      if (this.loops.combat && this.loops.combat.alive) this.loops.combat.gain.gain.setTargetAtTime(0.55 * this.combat, c.currentTime, 0.2);
      if (ld && ld.alive) ld.gain.gain.setTargetAtTime(this.dreadVol * (1 - this.combat * 0.7), c.currentTime, 0.4);
    }
    // geiger counter: Poisson clicks
    if (this.geigerRate > 0.05 && this.clickBuf) {
      const expected = this.geigerRate * dt;
      let n = 0; let p = Math.exp(-expected), s = p, u = Math.random();
      while (u > s && n < 60) { n++; p *= expected / n; s += p; }
      for (let i = 0; i < n; i++) {
        const src = c.createBufferSource(); src.buffer = this.clickBuf; src.playbackRate.value = 0.9 + Math.random() * 0.25;
        const g = c.createGain(); g.gain.value = 0.22 + Math.random() * 0.12; src.connect(g); g.connect(this.sfx);
        src.start(c.currentTime + Math.random() * dt);
      }
    }
  },
  dreadVol: 0.5, musicOn: false,
  startMusic(dread = 0.5) { this.musicOn = true; this.dreadVol = dread; this.setAmbience({ darkamb: dread }, 3); },
};
