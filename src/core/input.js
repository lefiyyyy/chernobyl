// Unified input: keyboard (layout-independent KeyboardEvent.code), mouse + pointer lock, touch controls.
const EDGE_KEYS = {
  KeyR: 'reload', KeyE: 'use', KeyF: 'light', KeyG: 'grenade', KeyH: 'mask', KeyQ: 'heal', KeyT: 'antirad', Tab: 'inv', KeyI: 'inv', KeyM: 'map', KeyP: 'pause', KeyJ: 'inv',
  Digit1: 'w1', Digit2: 'w2', Digit3: 'w3', Digit4: 'w4', Digit5: 'w5', KeyV: 'melee', Enter: 'enter', Space: 'jumpE',
  Numpad1: 'c1', Numpad2: 'c2', Numpad3: 'c3',
};
export const Input = {
  keys: Object.create(null), edges: Object.create(null), lookX: 0, lookY: 0, moveX: 0, moveY: 0,
  fire: false, aim: false, sprint: false, crouch: false, jump: false, useHeld: false,
  sens: 1, invertY: false, locked: false, touch: false, enabled: false, wheel: 0,
  joy: { id: -1, ox: 0, oy: 0, x: 0, y: 0 }, lookTouch: -1, fireTouch: -1, lastLX: 0, lastLY: 0, aimToggle: false, crouchToggle: false,
  onPointerUnlock: null, canvas: null,
  // free-look fallback for embeds that refuse pointer lock (sandboxed iframes): the cursor turns the view,
  // and holding it near a screen edge keeps turning. Only a refusal of a click-initiated request turns it on.
  freeLook: false, mx: -1, my: -1, inWin: false, _gest: -1e9,

  init(canvas, touch) {
    this.canvas = canvas; this.touch = touch;
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      this.keys[e.code] = true;
      const ed = EDGE_KEYS[e.code]; if (ed) this.edges[ed] = true;
      if (e.code === 'Escape') this.edges.esc = true;
      if (e.code === 'KeyC') this.crouchToggle = !this.crouchToggle;
      if (/^Digit[1-3]$/.test(e.code)) this.edges['c' + e.code.slice(5)] = true;
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = Object.create(null); this.fire = false; this.aim = false; });
    canvas.addEventListener('mousedown', (e) => {
      if (this.touch) return;
      if (!this.locked && this.enabled) { this._gest = performance.now(); this.lock(); }
      if (e.button === 0) this.fire = true;
      if (e.button === 2) this.aim = true;
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; if (e.button === 2) this.aim = false; });
    window.addEventListener('mousemove', (e) => {
      if (this.touch) return;
      if (this.locked || (this.freeLook && this.enabled)) { this.lookX += e.movementX || 0; this.lookY += e.movementY || 0; }
      this.mx = e.clientX; this.my = e.clientY; this.inWin = true;
    });
    document.addEventListener('mouseleave', () => { this.inWin = false; });
    window.addEventListener('wheel', (e) => { if (this.locked || this.freeLook) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockerror', () => this._lockFailed());
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === canvas; if (this.locked && this.freeLook) { this.freeLook = false; canvas.style.cursor = ''; }
      if (was && !this.locked) { this.fire = false; this.aim = false; this.onPointerUnlock && this.onPointerUnlock(); }
    });
    if (touch) this._initTouch();
  },
  lock() {
    if (this.touch || this.locked) return;
    if (!this.canvas.requestPointerLock) { this._lockFailed(); return; }
    const fail = () => this._lockFailed();
    try {
      const p = this.canvas.requestPointerLock({ unadjustedMovement: true });
      if (p && p.catch) p.catch(() => { try { const p2 = this.canvas.requestPointerLock(); if (p2 && p2.catch) p2.catch(fail); } catch (e) { fail(); } });
    } catch (e) { try { const p3 = this.canvas.requestPointerLock(); if (p3 && p3.catch) p3.catch(fail); } catch (e2) { fail(); } }
    // some sandboxes neither lock nor report an error
    if (performance.now() - this._gest < 50) setTimeout(() => { if (!this.locked && performance.now() - this._gest < 1500) this._lockFailed(); }, 700);
  },
  _lockFailed() {
    if (this.touch || this.locked || this.freeLook || performance.now() - this._gest > 1500) return; // only a refused click counts
    this.freeLook = true; if (this.canvas) this.canvas.style.cursor = 'crosshair';
  },
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); },
  _initTouch() {
    document.body.classList.add('touch');
    const $ = (id) => document.getElementById(id);
    const jz = $('joyZone'), base = $('joyBase'), knob = $('joyKnob'), lz = $('lookZone');
    const R = () => base.offsetWidth * 0.5;
    const baseHome = () => { base.style.left = ''; base.style.top = ''; base.style.bottom = ''; knob.style.transform = ''; };
    jz.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0]; if (this.joy.id !== -1) return;
      this.joy.id = t.identifier; this.joy.ox = t.clientX; this.joy.oy = t.clientY;
      const r = R(); base.style.left = (t.clientX - r) + 'px'; base.style.top = (t.clientY - r) + 'px'; base.style.bottom = 'auto';
    }, { passive: false });
    const jmove = (e) => {
      for (const t of e.changedTouches) if (t.identifier === this.joy.id) {
        const r = R(); let dx = (t.clientX - this.joy.ox) / r, dy = (t.clientY - this.joy.oy) / r;
        const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
        this.joy.x = dx; this.joy.y = dy;
        knob.style.transform = `translate(${dx * r * 0.75}px,${dy * r * 0.75}px)`;
      }
    };
    const jend = (e) => { for (const t of e.changedTouches) if (t.identifier === this.joy.id) { this.joy.id = -1; this.joy.x = 0; this.joy.y = 0; baseHome(); } };
    jz.addEventListener('touchmove', (e) => { e.preventDefault(); jmove(e); }, { passive: false });
    jz.addEventListener('touchend', jend); jz.addEventListener('touchcancel', jend);
    // look
    const lookStart = (t) => { this.lastLX = t.clientX; this.lastLY = t.clientY; };
    lz.addEventListener('touchstart', (e) => { e.preventDefault(); if (this.lookTouch !== -1) return; const t = e.changedTouches[0]; this.lookTouch = t.identifier; lookStart(t); }, { passive: false });
    const lmove = (e, id) => {
      for (const t of e.changedTouches) if (t.identifier === id) {
        this.lookX += (t.clientX - this.lastLX) * 2.2; this.lookY += (t.clientY - this.lastLY) * 2.2;
        this.lastLX = t.clientX; this.lastLY = t.clientY;
      }
    };
    lz.addEventListener('touchmove', (e) => { e.preventDefault(); lmove(e, this.lookTouch); }, { passive: false });
    const lend = (e) => { for (const t of e.changedTouches) if (t.identifier === this.lookTouch) this.lookTouch = -1; };
    lz.addEventListener('touchend', lend); lz.addEventListener('touchcancel', lend);
    // buttons
    const hold = (id, on, off, dragLook) => {
      const el = $(id); let tid = -1;
      el.addEventListener('touchstart', (e) => {
        e.preventDefault(); e.stopPropagation(); const t = e.changedTouches[0]; tid = t.identifier; el.classList.add('press'); on();
        if (dragLook && this.lookTouch === -1) { this.lookTouch = tid; lookStart(t); }
      }, { passive: false });
      el.addEventListener('touchmove', (e) => { e.preventDefault(); if (dragLook && this.lookTouch === tid) lmove(e, tid); }, { passive: false });
      const end = (e) => { for (const t of e.changedTouches) if (t.identifier === tid) { el.classList.remove('press'); off && off(); if (this.lookTouch === tid) this.lookTouch = -1; tid = -1; } };
      el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
      // mouse fallback for touch-flagged desktop testing
      el.addEventListener('mousedown', (e) => { e.preventDefault(); on(); });
      el.addEventListener('mouseup', () => off && off());
    };
    hold('tFire', () => { this.fire = true; }, () => { this.fire = false; }, true);
    hold('tAim', () => { this.aimToggle = !this.aimToggle; $('tAim').classList.toggle('on', this.aimToggle); }, null, true);
    hold('tReload', () => { this.edges.reload = true; });
    hold('tJump', () => { this.edges.jumpE = true; this.jump = true; }, () => { this.jump = false; });
    hold('tCrouch', () => { this.crouchToggle = !this.crouchToggle; $('tCrouch').classList.toggle('on', this.crouchToggle); });
    hold('tUse', () => { this.edges.use = true; this.useHeld = true; }, () => { this.useHeld = false; });
    hold('tWeap', () => { this.wheel += 1; });
    hold('tHeal', () => { this.edges.heal = true; });
    hold('tLight', () => { this.edges.light = true; });
    hold('tMask', () => { this.edges.mask = true; });
    hold('tNade', () => { this.edges.grenade = true; });
    hold('tInv', () => { this.edges.inv = true; });
    hold('tMap', () => { this.edges.map = true; });
    hold('tPause', () => { this.edges.pause = true; });
  },
  setAimToggle(v) { this.aimToggle = v; const el = document.getElementById('tAim'); if (el) el.classList.toggle('on', v); },
  update() {
    const k = this.keys;
    let mx = 0, my = 0;
    if (k.KeyW || k.ArrowUp) my += 1; if (k.KeyS || k.ArrowDown) my -= 1;
    if (k.KeyD || k.ArrowRight) mx += 1; if (k.KeyA || k.ArrowLeft) mx -= 1;
    if (this.touch && this.joy.id !== -1) { mx = this.joy.x; my = -this.joy.y; }
    const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; }
    this.moveX = mx; this.moveY = my;
    this.sprint = this.touch ? (this.joy.id !== -1 && Math.hypot(this.joy.x, this.joy.y) > 0.93 && my > 0.6) : !!(k.ShiftLeft || k.ShiftRight);
    this.crouch = this.crouchToggle;
    if (!this.touch) this.jump = !!k.Space;
    this.useHeld = this.touch ? this.useHeld : !!k.KeyE;
  },
  aiming() { return this.touch ? this.aimToggle : this.aim; },
  take(name) { const v = this.edges[name]; if (v) this.edges[name] = false; return !!v; },
  takeLook() {
    if (this.freeLook && this.enabled && this.inWin && !this.locked) { const w = innerWidth, h = innerHeight, ex = w * 0.08, ey = h * 0.08;
      if (this.mx < ex) this.lookX -= (1 - this.mx / ex) * 16; else if (this.mx > w - ex) this.lookX += (1 - (w - this.mx) / ex) * 16;
      if (this.my < ey) this.lookY -= (1 - this.my / ey) * 8; else if (this.my > h - ey) this.lookY += (1 - (h - this.my) / ey) * 8; }
    const x = this.lookX, y = this.lookY; this.lookX = 0; this.lookY = 0; return [x, y]; },
  takeWheel() { const w = this.wheel; this.wheel = 0; return w; },
  clearEdges() { this.edges = Object.create(null); this.lookX = 0; this.lookY = 0; this.wheel = 0; },
};
