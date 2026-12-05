import * as THREE from 'three';
import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { ARMOR } from './data.js';

const EYE = 1.62, CEYE = 1.0, R = 0.34;
export class Player {
  constructor(camera) {
    this.cam = camera;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.prev = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0; this.onGround = true; this.crouchT = 0; this.bob = 0; this.bobAmt = 0; this.land = 0;
    this.hp = 100; this.stamina = 100; this.dose = 0; this.rate = 0.1; this.mask = false; this.filter = 0; this.light = false;
    this.dead = false; this.shake = 0; this.hurtT = 0; this.healT = 0; this.healLeft = 0; this.stepT = 0; this.surface = 'grass';
    this.kick = new THREE.Vector2(); this.recoilV = new THREE.Vector2(); this.fallStart = 0; this.inside = false; this.noise = 0;
    this.armor = 0; this.arts = {}; this.zoom = 1; this.speedMul = 1; this.godMode = false; this.lastHitDir = 0; this.vodka = 0;
    this.fwd = new THREE.Vector3(); this.right = new THREE.Vector3(); this.eye = new THREE.Vector3();
    this.flash = new THREE.SpotLight(0xfff1dc, 0, 42, 0.52, 0.55, 1.6); this.flash.position.set(0, 0, 0); this.flash.target.position.set(0, 0, -1);
    camera.add(this.flash); camera.add(this.flash.target);
  }
  get hpMax() { return Math.max(25, 100 + (this.arts.heart ? 25 : 0) - Math.min(75, this.dose / 12)); }
  setShadow(on, size) { this.flash.castShadow = on; if (on) { this.flash.shadow.mapSize.set(size, size); this.flash.shadow.bias = -0.0008; this.flash.shadow.camera.near = 0.3; this.flash.shadow.camera.far = 34; } }
  place(x, y, z, yaw = this.yaw) { this.pos.set(x, y, z); this.prev.copy(this.pos); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0; this.onGround = true; this.fallStart = y; }
  look(dx, dy, sens) {
    const k = 0.0022 * sens / this.zoom;
    this.yaw -= dx * k; this.pitch -= dy * k * (Input.invertY ? -1 : 1);
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch));
  }
  damage(n, fromX, fromZ, kind = 'hit') {
    if (this.dead || this.godMode || n <= 0) return;
    const red = ARMOR[this.armor] ? ARMOR[this.armor].red : 0;
    const d = kind === 'rad' ? n : n * (1 - red);
    this.hp -= d; this.hurtT = Math.min(1, this.hurtT + d / 30); this.shake = Math.min(1, this.shake + d / 40);
    if (fromX !== undefined) this.lastHitDir = Math.atan2(fromX - this.pos.x, fromZ - this.pos.z) - Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw));
    if (kind !== 'rad' && Math.random() < 0.6) Audio.play('grunt', { vol: 0.5, vary: 0.12 });
    if (this.hp <= 0) { this.hp = 0; this.dead = true; Audio.play('death', { vol: 0.8 }); }
  }
  heal(n, over = 2) { this.healLeft += n; this.healT = over; }
  // fixed-step simulation
  step(dt, world, game) {
    this.prev.copy(this.pos);
    const ads = game.weapons && game.weapons.ads > 0.5;
    const crouch = Input.crouch; this.crouchT += ((crouch ? 1 : 0) - this.crouchT) * Math.min(1, dt * 10);
    const eyeH = EYE + (CEYE - EYE) * this.crouchT;
    let sprint = Input.sprint && Input.moveY > 0.3 && this.stamina > 2 && !crouch && !ads;
    const exhausted = this.stamina < 2;
    let speed = (sprint ? 6.3 : crouch ? 1.9 : ads ? 2.5 : 3.8) * this.speedMul * (exhausted ? 0.75 : 1);
    if (this.hp < 25) speed *= 0.85;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const wx = (-sy * Input.moveY + cy * Input.moveX) * speed, wz = (-cy * Input.moveY - sy * Input.moveX) * speed;
    const acc = this.onGround ? 11 : 1.8; const k = Math.min(1, acc * dt);
    this.vel.x += (wx - this.vel.x) * k; this.vel.z += (wz - this.vel.z) * k;
    if (this.onGround && Input.take('jumpE') && this.stamina > 8 && !crouch) { this.vel.y = 5.6; this.onGround = false; this.stamina -= 8; this.fallStart = this.pos.y; }
    this.vel.y -= 19 * dt;
    // stamina
    const moving = Math.hypot(Input.moveX, Input.moveY) > 0.1;
    if (sprint && moving) this.stamina = Math.max(0, this.stamina - dt * 14);
    else this.stamina = Math.min(100, this.stamina + dt * (moving ? 12 : 20) * (this.arts.mothwing ? 1.5 : 1));
    // integrate horizontal with collision
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    const height = eyeH + 0.15;
    world.collide(this.pos, R, height, 0.45);
    // vertical
    const g = world.ground(this.pos.x, this.pos.z, this.pos.y, R * 0.8, 0.45);
    this.pos.y += this.vel.y * dt;
    const ceil = world.ceiling(this.pos.x, this.pos.z, this.pos.y + 0.5, R * 0.6);
    if (this.pos.y + height > ceil) { this.pos.y = ceil - height; if (this.vel.y > 0) this.vel.y = 0; }
    if (this.pos.y <= g + 0.02 && this.vel.y <= 0) {
      if (!this.onGround) {
        const fall = this.fallStart - g; this.land = Math.min(1, -this.vel.y / 12);
        if (fall > 4.5) this.damage((fall - 4.5) * 14, undefined, undefined, 'fall');
        Audio.play(this.surface === 'grass' ? 'step_g' + ((Math.random() * 4) | 0) : 'step_c', { vol: 0.5 });
      }
      // smooth step-up
      if (g - this.pos.y > 0.05 && g - this.pos.y < 0.5) this.pos.y += (g - this.pos.y) * Math.min(1, dt * 18); else this.pos.y = Math.max(this.pos.y, g);
      if (this.pos.y < g) this.pos.y = g;
      this.vel.y = 0; this.onGround = true; this.fallStart = this.pos.y;
    } else {
      if (this.onGround && this.pos.y > g + 0.5) { this.onGround = false; this.fallStart = this.pos.y; }
      else if (this.onGround && this.pos.y > g) { this.pos.y = Math.max(g, this.pos.y - dt * 6); }
      if (this.pos.y > g + 0.5) this.onGround = false;
    }
    if (this.pos.y < g - 3) this.pos.y = g; // safety
    // footsteps
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && hs > 0.6) {
      this.bob += dt * hs * (sprint ? 1.55 : 1.9); this.bobAmt += (Math.min(1, hs / 4) - this.bobAmt) * dt * 6;
      this.stepT -= dt * hs;
      if (this.stepT < 0) { this.stepT = sprint ? 2.4 : 1.9; this.noise = Math.max(this.noise, crouch ? 4 : sprint ? 22 : 11);
        Audio.play(this.surface === 'grass' ? 'step_g' + ((Math.random() * 4) | 0) : 'step_c', { vol: crouch ? 0.18 : sprint ? 0.5 : 0.32, vary: 0.1 }); }
    } else this.bobAmt += (0 - this.bobAmt) * dt * 6;
    this.noise = Math.max(0, this.noise - dt * 20);
    this.sprinting = sprint && moving; this.eyeH = eyeH;
    // health regen from artifact + healing
    if (this.healT > 0) { const h = this.healLeft * Math.min(1, dt / this.healT); this.hp = Math.min(this.hpMax, this.hp + h); this.healLeft -= h; this.healT -= dt; }
    if (this.arts.lullaby && this.hp < this.hpMax) this.hp = Math.min(this.hpMax, this.hp + dt * 0.8);
    if (this.hp > this.hpMax) this.hp = this.hpMax;
  }
  // radiation & air (per frame)
  environment(dt, rate, toxic) {
    let r = rate * (this.arts.glasseye ? 0.7 : 1);
    if (this.mask && this.filter > 0) { r *= 0.55; this.filter -= dt; if (this.filter <= 0) { this.filter = 0; game_notify('Gas mask filter exhausted'); } }
    this.rate = r;
    this.dose += r * dt * 0.02;
    if (toxic > 0 && !(this.mask && this.filter > 0)) { this.damage(toxic * dt, undefined, undefined, 'rad'); this.cough = (this.cough || 0) - dt; if (this.cough < 0) { this.cough = 2.5; Audio.play('grunt', { vol: 0.4, rate: 1.3 }); } }
    if (this.dose > 900) this.damage((this.dose - 900) * 0.004 * dt + 1.5 * dt, undefined, undefined, 'rad');
    if (r > 400) this.damage((r - 400) * 0.0025 * dt, undefined, undefined, 'rad');
  }
  // camera from interpolated state
  updateCamera(alpha, dt, t) {
    const x = this.prev.x + (this.pos.x - this.prev.x) * alpha, y = this.prev.y + (this.pos.y - this.prev.y) * alpha, z = this.prev.z + (this.pos.z - this.prev.z) * alpha;
    this.land = Math.max(0, this.land - dt * 3);
    const bobY = Math.abs(Math.sin(this.bob)) * 0.05 * this.bobAmt - this.land * 0.12, bobX = Math.cos(this.bob) * 0.035 * this.bobAmt;
    this.shake = Math.max(0, this.shake - dt * 2.2);
    const sh = this.shake * this.shake * 0.05;
    this.recoilV.x += (0 - this.recoilV.x) * Math.min(1, dt * 9); this.recoilV.y += (0 - this.recoilV.y) * Math.min(1, dt * 9);
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    this.eye.set(x + cy * bobX, y + (this.eyeH || EYE) + bobY, z - sy * bobX);
    this.cam.position.copy(this.eye);
    this.cam.rotation.order = 'YXZ';
    this.cam.rotation.set(this.pitch + this.recoilV.y + (Math.random() - 0.5) * sh, this.yaw + this.recoilV.x + (Math.random() - 0.5) * sh, Math.sin(this.bob * 0.5) * 0.004 * this.bobAmt + (this.vodka > 0 ? Math.sin(t * 0.9) * 0.03 * this.vodka : 0));
    this.cam.updateMatrixWorld();
    this.fwd.set(0, 0, -1).applyQuaternion(this.cam.quaternion); this.right.set(1, 0, 0).applyQuaternion(this.cam.quaternion);
    this.hurtT = Math.max(0, this.hurtT - dt * 0.9);
    this.vodka = Math.max(0, this.vodka - dt * 0.02);
  }
}
let game_notify = () => {};
export function setNotify(f) { game_notify = f; }
