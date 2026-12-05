import { Input } from '../core/input.js';
import { Audio } from '../core/audio.js';
import { WEAPONS, WEAPON_ORDER, AMMO, ITEMS, ARTIFACTS, ARMOR, NOTES, NOTE_ORDER } from '../game/data.js';
import { STAGES } from '../game/story.js';
import { POI, ROADS, WATER, HALF, HOTSPOTS } from '../world/mapdata.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
export class HUD {
  constructor(g) {
    this.g = g; this.dirty = true; this.notes = []; this.subT = 0; this.hitT = 0; this.promptTxt = ''; this.panel = null; this.dlgChoices = null; this.bannerT = 0;
    this.el = {}; for (const id of ['hud', 'radRate', 'radUnit', 'radDoseBar', 'radDose', 'dosimeter', 'objTitle', 'objText', 'objDist', 'notify', 'hpBar', 'hpMax', 'stBar', 'qMed', 'qRad', 'qMask', 'qNade', 'wName', 'aMag', 'aRes', 'cross', 'hitmark', 'prompt', 'searchBar', 'searchFill', 'subs', 'scope', 'hint', 'bossBar', 'bossName', 'bossFill', 'compassStrip', 'compassMark', 'dmgDir', 'vignetteMask', 'dialog', 'dlgName', 'dlgText', 'dlgChoices', 'inv', 'trade', 'mapPanel', 'note']) this.el[id] = $(id);
    // compass strip: 0..360 repeated
    const cs = this.el.compassStrip; let h = '';
    const lab = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let rep = -1; rep <= 1; rep++) for (let d = 0; d < 360; d += 15) { const x = (d + rep * 360) * 4; h += lab[d] ? `<span class="${d % 90 ? '' : 'c'}" style="left:${x}px">${lab[d]}</span>` : `<span class="t" style="left:${x}px"></span>`; }
    cs.innerHTML = h;
    for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => this.closePanel());
    this.mapBase = null;
  }
  // ---------- notifications & text ----------
  notify(t, dur = 3, cls = '') { const d = document.createElement('div'); d.textContent = t; if (cls) d.className = cls; this.el.notify.appendChild(d); this.notes.push([d, dur]); while (this.notes.length > 4) { const [x] = this.notes.shift(); x.remove(); } }
  subtitle(who, text, dur = 5) { this.el.subs.innerHTML = `<div class="${who.includes('radio') ? 'radio' : ''}"><b>${esc(who)}:</b> ${esc(text)}</div>`; this.subT = dur + text.length * 0.02; }
  hint(html, dur = 5) { this.el.hint.innerHTML = html; this.el.hint.style.display = 'block'; this.hintT = dur; }
  objectiveBanner(t, d) { this.notify('NEW OBJECTIVE — ' + t.toUpperCase(), 4, 'good'); this.dirty = true; }
  hit(head, kill) { const h = this.el.hitmark; h.className = kill ? 'kill' : ''; h.style.opacity = 1; this.hitT = kill ? 0.35 : 0.18; if (kill || head) Audio.play('ui', { vol: kill ? 0.3 : 0.18, rate: kill ? 0.8 : 1.4 }); }
  progress(p) { if (p < 0) { this.el.searchBar.style.display = 'none'; return; } this.el.searchBar.style.display = 'block'; this.el.searchFill.style.width = (p * 100).toFixed(1) + '%'; }
  boss(name, pct = 1) { if (!name) { this.el.bossBar.classList.add('hidden'); return; } this.el.bossBar.classList.remove('hidden'); this.el.bossName.textContent = name; this.el.bossFill.style.width = (pct * 100).toFixed(1) + '%'; }
  showNote(title, body) { $('noteTitle').textContent = title; $('noteBody').textContent = body; this.openPanel('note'); }
  // ---------- panels ----------
  openPanel(id) { if (this.panel) this.closePanel(true); this.panel = id; this.el[id].classList.remove('hidden'); this.g.setPaused(true, 'panel'); }
  closePanel(silent) { if (!this.panel) return; this.el[this.panel].classList.add('hidden'); this.panel = null; if (!silent) { this.g.setPaused(false, 'panel'); Audio.play('ui', { vol: 0.2 }); } }
  dialog(name, text, choices) {
    this.el.dlgName.textContent = name; this.el.dlgText.textContent = text; const box = this.el.dlgChoices; box.innerHTML = '';
    this.dlgChoices = choices;
    choices.forEach((c, i) => { const b = document.createElement('button'); b.innerHTML = `<span class="k">${i + 1}</span>${esc(c.t)}`; if (c.dis) b.disabled = true, b.style.opacity = 0.4; b.addEventListener('click', (e) => { e.stopPropagation(); this.choose(i); }); box.appendChild(b); });
    if (!this.panel || this.panel !== 'dialog') this.openPanel('dialog');
    Audio.play('ui', { vol: 0.15, rate: 0.9 });
  }
  choose(i) { const c = this.dlgChoices && this.dlgChoices[i]; if (!c || c.dis) return; Audio.play('ui', { vol: 0.2 }); c.f(); }
  closeDialog() { if (this.panel === 'dialog') this.closePanel(); }
  // inventory
  openInv() {
    const S = this.g.S, W = this.g.weapons; const row = (n, q, sub, btn) => `<div class="it ${btn && btn.cur ? 'cur' : ''}"><span class="n">${n}${sub ? `<small>${sub}</small>` : ''}</span><span class="q">${q}</span>${btn && btn.label ? `<button data-act="${btn.act}" ${btn.dis ? 'disabled' : ''}>${btn.label}</button>` : ''}</div>`;
    let h = ''; for (const id of WEAPON_ORDER) { const w = S.weap[id]; if (!w.own) continue; const d = WEAPONS[id]; h += row(`[${d.slot}] ${d.name}`, d.melee ? '' : `${w.mag} | ${S.ammo[d.ammo] || 0}`, w.up ? `Upgrade level ${w.up}` : '', { label: W.cur === id ? 'EQUIPPED' : 'EQUIP', act: 'eq:' + id, dis: W.cur === id, cur: W.cur === id }); }
    $('invWeap').innerHTML = h;
    $('invEquip').innerHTML = row(ARMOR[S.armor].name, `−${Math.round(ARMOR[S.armor].red * 100)}% dmg`) + row('GP-5 Gas Mask', `${Math.ceil(this.g.player.filter)}s`, 'Filter time remaining', { label: this.g.player.mask ? 'REMOVE' : 'WEAR', act: 'mask' }) + row('Flashlight', '', '', { label: this.g.player.light ? 'OFF' : 'ON', act: 'light' });
    h = ''; for (const id in ITEMS) if (S.items[id] > 0) h += row(ITEMS[id].name, '×' + S.items[id], ITEMS[id].desc, id === 'medkit' || id === 'antirad' || id === 'filter' || id === 'vodka' ? { label: 'USE', act: 'use:' + id } : null);
    for (const a in AMMO) if (S.ammo[a] > 0) h += row(AMMO[a].name, '×' + S.ammo[a]);
    h += row('Cash', '₴' + S.cash);
    $('invItems').innerHTML = h;
    h = ''; for (const a in ARTIFACTS) h += S.arts[a] ? row(`<span style="color:${ARTIFACTS[a].color}">◆</span> ${ARTIFACTS[a].name}`, '', ARTIFACTS[a].desc) : row('<span style="opacity:.35">◇ Unknown artifact</span>', '');
    $('invArt').innerHTML = h;
    h = ''; STAGES.forEach((st, i) => { if (i > S.stage || i === 8) return; h += `<div class="q-item ${i < S.stage ? 'done' : 'active'}">${st.t}${i === S.stage ? `<small style="display:block;opacity:.75">${esc(this.g.story.objective().text)}</small>` : ''}</div>`; });
    if (S.side.brute) h += `<div class="q-item ${S.side.brute === 2 ? 'done' : 'active'}">Side: The Beast of the Cooling Tower</div>`;
    h += `<div class="q-item active">Daily supply crate — streak ${S.streak || 0}</div>`;
    $('invQuest').innerHTML = h;
    h = ''; for (const id of NOTE_ORDER) h += S.notes[id] ? row(NOTES[id].title, '', '', { label: 'READ', act: 'note:' + id }) : row('<span style="opacity:.35">Missing document</span>', ''); $('invNotes').innerHTML = h;
    const inv = this.el.inv; inv.onclick = (e) => { const b = e.target.closest('button[data-act]'); if (!b) return; const [a, id] = b.dataset.act.split(':'); this.invAction(a, id); };
    if (this.panel !== 'inv') this.openPanel('inv');
  }
  invAction(a, id) {
    const g = this.g;
    if (a === 'eq') g.weapons.equip(id, true);
    if (a === 'mask') g.toggleMask();
    if (a === 'light') g.toggleLight();
    if (a === 'use') g.useItem(id);
    if (a === 'note') { this.closePanel(true); this.showNote(NOTES[id].title, NOTES[id].body); return; }
    Audio.play('ui', { vol: 0.2 }); this.openInv(); this.dirty = true;
  }
  // trade & workbench
  openTrade() {
    const S = this.g.S; $('tradeTitle').textContent = "PETRO'S STOCK & WORKBENCH"; $('tradeCash').textContent = '₴' + S.cash;
    const row = (n, sub, price, act, dis) => `<div class="it"><span class="n">${n}<small>${sub}</small></span><span class="q">${price ? '₴' + price : ''}</span><button data-act="${act}" ${dis || S.cash < price ? 'disabled' : ''}>${dis ? 'OWNED' : 'BUY'}</button></div>`;
    let h = '';
    for (const id in ITEMS) h += row(ITEMS[id].name, ITEMS[id].desc, ITEMS[id].price, 'item:' + id);
    for (const a in AMMO) h += row(AMMO[a].name + ' ×' + AMMO[a].pack, 'Ammunition', AMMO[a].price * AMMO[a].pack, 'ammo:' + a);
    for (const w of ['toz', 'ak', 'svd']) if (S.stage >= (w === 'svd' ? 4 : 2)) h += row(WEAPONS[w].name, 'Weapon', WEAPONS[w].price, 'weap:' + w, S.weap[w].own);
    $('tradeBuy').innerHTML = h;
    h = '<div class="it"><span class="n">Armor<small>' + ARMOR[S.armor].name + '</small></span></div>';
    for (let i = S.armor + 1; i < ARMOR.length; i++) h += row(ARMOR[i].name, `Damage −${Math.round(ARMOR[i].red * 100)}%`, ARMOR[i].price, 'armor:' + i);
    for (const w of WEAPON_ORDER) { const st = S.weap[w]; if (!st.own || w === 'knife' || st.up >= 3) continue; const price = [400, 900, 1600][st.up] * (w === 'pm' ? 0.6 : w === 'svd' ? 1.4 : 1) | 0; const desc = ['+15% damage, +33% magazine', 'Faster reload', '+20% damage'][st.up]; h += row(`Upgrade ${WEAPONS[w].name} → Lv ${st.up + 1}`, desc, price, 'up:' + w); }
    const vod = S.items.vodka || 0; if (vod) h += `<div class="it"><span class="n">Sell vodka<small>Petro pays ₴40 each</small></span><span class="q">×${vod}</span><button data-act="sell:vodka">SELL</button></div>`;
    if (S.ammo['7.62'] > 20) h += `<div class="it"><span class="n">Sell 10× 7.62<small>₴120</small></span><button data-act="sell:762">SELL</button></div>`;
    $('tradeSell').innerHTML = h;
    this.el.trade.onclick = (e) => { const b = e.target.closest('button[data-act]'); if (!b || b.disabled) return; this.tradeAction(...b.dataset.act.split(':')); };
    if (this.panel !== 'trade') this.openPanel('trade');
  }
  tradeAction(a, id) {
    const S = this.g.S; let price = 0;
    if (a === 'item') { price = ITEMS[id].price; if (S.cash < price) return; S.items[id] = (S.items[id] || 0) + 1; }
    if (a === 'ammo') { price = AMMO[id].price * AMMO[id].pack; if (S.cash < price) return; S.ammo[id] = (S.ammo[id] || 0) + AMMO[id].pack; }
    if (a === 'weap') { price = WEAPONS[id].price; if (S.cash < price) return; S.weap[id].own = true; this.g.weapons.equip(id); }
    if (a === 'armor') { price = ARMOR[+id].price; if (S.cash < price) return; S.armor = +id; }
    if (a === 'up') { const st = S.weap[id]; price = [400, 900, 1600][st.up] * (id === 'pm' ? 0.6 : id === 'svd' ? 1.4 : 1) | 0; if (S.cash < price) return; st.up++; Audio.play('rifle_reload', { vol: 0.5 }); }
    if (a === 'sell') { if (id === 'vodka') { S.items.vodka--; S.cash += 40; } else { S.ammo['7.62'] -= 10; S.cash += 120; } }
    S.cash -= price; Audio.play('pickup', { vol: 0.5 }); this.dirty = true; this.openTrade(); this.g.save();
  }
  // map
  openMap() {
    const c = $('mapCanvas'), x = c.getContext('2d'); const W = c.width, sc = W / (HALF * 2); const P = (wx, wz) => [(wx + HALF) * sc, (wz + HALF) * sc];
    if (!this.mapBase) {
      const b = document.createElement('canvas'); b.width = b.height = W; const m = b.getContext('2d');
      m.fillStyle = '#1b201a'; m.fillRect(0, 0, W, W);
      const t = this.g.areas.outdoor.terrain; const N = 150;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const wx = -HALF + (i + 0.5) * (HALF * 2 / N), wz = -HALF + (j + 0.5) * (HALF * 2 / N); const mk = t.mask(wx, wz); const h = t.heightAt(wx, wz); const v = 30 + h * 1.5; m.fillStyle = mk[2] > 0.3 ? `rgb(${70 + v * 0.6},${40 + v * 0.3},${28})` : mk[1] > 0.4 ? `rgb(${22 + v * 0.2},${36 + v * 0.4},${24})` : `rgb(${36 + v * 0.4},${42 + v * 0.4},${32 + v * 0.3})`; m.fillRect(i * W / N, j * W / N, W / N + 1, W / N + 1); }
      m.fillStyle = '#1d3440'; for (const w of WATER) { const [a, bb] = P(w.x0, w.z0), [c2, d] = P(w.x1, w.z1); m.fillRect(a, bb, c2 - a, d - bb); }
      m.strokeStyle = 'rgba(200,190,160,.45)'; m.lineCap = 'round';
      for (const [w, pts] of ROADS) { m.lineWidth = Math.max(1.5, w * sc); m.beginPath(); pts.forEach(([a, bb], i) => { const [px, pz] = P(a, bb); i ? m.lineTo(px, pz) : m.moveTo(px, pz); }); m.stroke(); }
      for (const h of HOTSPOTS) { const [px, pz] = P(h.x, h.z); const gr = m.createRadialGradient(px, pz, 0, px, pz, h.r * sc); gr.addColorStop(0, `rgba(255,210,60,${Math.min(0.35, h.v / 200)})`); gr.addColorStop(1, 'rgba(255,210,60,0)'); m.fillStyle = gr; m.beginPath(); m.arc(px, pz, h.r * sc, 0, 7); m.fill(); }
      m.font = '600 15px Oswald, sans-serif'; m.textAlign = 'center';
      for (const k in POI) { const p = POI[k]; if (!p.name) continue; const [px, pz] = P(p.x, p.z); m.fillStyle = '#e8b04a'; m.fillRect(px - 3, pz - 3, 6, 6); m.fillStyle = '#e8dfc8'; m.fillText(p.name.toUpperCase(), px, pz - 8); }
      this.mapBase = b;
    }
    x.drawImage(this.mapBase, 0, 0);
    const g = this.g; const pp = g.area.id === 'outdoor' ? g.player.pos : (g.lastOutdoor || g.player.pos);
    const o = g.story.objective(); if (o.target && g.area.id === 'outdoor') { const [tx, tz] = P(o.target.x, o.target.z); x.strokeStyle = '#e8b04a'; x.lineWidth = 3; x.beginPath(); x.arc(tx, tz, 12, 0, 7); x.stroke(); }
    const [px, pz] = P(pp.x, pp.z); x.save(); x.translate(px, pz); x.rotate(-g.player.yaw + Math.PI); x.fillStyle = '#9be36b'; x.beginPath(); x.moveTo(0, 11); x.lineTo(7, -7); x.lineTo(0, -3); x.lineTo(-7, -7); x.closePath(); x.fill(); x.restore();
    if (this.panel !== 'mapPanel') this.openPanel('mapPanel');
  }
  death(text) { $('deathText').textContent = text; $('death').classList.remove('hidden'); }
  ending(t, text) { $('endTitle').textContent = t; $('endText').textContent = text; $('ending').classList.remove('hidden'); this.g.setPaused(true, 'ending'); }
  // ---------- per-frame ----------
  update(dt) {
    const g = this.g, P = g.player, S = g.S, el = this.el, W = g.weapons;
    for (let i = this.notes.length - 1; i >= 0; i--) { const n = this.notes[i]; n[1] -= dt; if (n[1] <= 0) { n[0].remove(); this.notes.splice(i, 1); } else if (n[1] < 0.4) n[0].style.opacity = n[1] / 0.4; }
    if (this.subT > 0) { this.subT -= dt; if (this.subT <= 0) el.subs.innerHTML = ''; }
    if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) el.hint.style.display = 'none'; }
    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) el.hitmark.style.opacity = 0; }
    // dosimeter (formatted like a real DKS: µSv/h then mSv/h)
    const r = P.rate; let txt, unit; if (r < 1000) { txt = r < 10 ? r.toFixed(2) : r.toFixed(1); unit = 'µSv/h'; } else { txt = (r / 1000).toFixed(2); unit = 'mSv/h'; }
    if (this._rt !== txt) { el.radRate.textContent = txt; el.radUnit.textContent = unit; this._rt = txt; }
    const cls = r > 400 ? 'lethal' : r > 8 ? 'hot' : ''; if (this._rc !== cls) { el.dosimeter.className = cls; this._rc = cls; }
    const dose = Math.round(P.dose); if (this._dose !== dose) { el.radDose.textContent = dose; el.radDoseBar.style.width = Math.min(100, dose / 10) + '%'; this._dose = dose; }
    const hpw = (P.hp / 100 * 100).toFixed(1); if (this._hp !== hpw) { el.hpBar.style.width = Math.max(0, P.hp) + '%'; this._hp = hpw; }
    const mx = Math.max(0, 100 - P.hpMax + (P.arts.heart ? 25 : 0)); if (this._mx !== mx) { el.hpMax.style.width = Math.min(75, 100 - Math.min(100, P.hpMax)) + '%'; this._mx = mx; }
    el.stBar.style.width = P.stamina.toFixed(0) + '%';
    if (this.dirty) {
      this.dirty = false; const d = W.def; const st = W.state;
      el.wName.textContent = d.name; el.aMag.textContent = d.melee ? '—' : st.mag; el.aRes.textContent = d.melee ? '' : (S.ammo[d.ammo] || 0); el.aMag.className = !d.melee && st.mag <= Math.ceil(W.magSize() * 0.25) ? 'low' : '';
      el.qMed.textContent = '✚ ' + (S.items.medkit || 0); el.qRad.textContent = '☢ ' + (S.items.antirad || 0); el.qNade.textContent = '◉ ' + (S.items.grenade || 0);
      el.qMask.textContent = 'MASK ' + (P.filter > 0 ? Math.ceil(P.filter) + 's' : 'NO FILTER'); el.qMask.className = P.mask ? 'on' : 'dim';
      const o = g.story.objective(); el.objTitle.textContent = o.title; el.objText.textContent = o.text;
    }
    if (W.reloadT > 0 || W.next) this.dirty = true;
    // objective distance & compass
    const o = g.story.objective(); this.objT = o.target;
    const yawDeg = ((-P.yaw * 180 / Math.PI) % 360 + 360) % 360; // 0 = north (-Z)
    const cw = el.compassStrip.parentElement.clientWidth; el.compassStrip.style.transform = `translateX(${(cw / 2 - yawDeg * 4).toFixed(1)}px)`;
    if (o.target) {
      const dx = o.target.x - P.pos.x, dz = o.target.z - P.pos.z; const dist = Math.hypot(dx, dz);
      const bearing = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360; let rel = bearing - yawDeg; while (rel > 180) rel -= 360; while (rel < -180) rel += 360;
      el.compassMark.style.display = 'block'; el.compassMark.style.left = Math.max(4, Math.min(cw - 4, cw / 2 + rel * 4)) + 'px';
      const dt2 = dist > 5 ? Math.round(dist) + ' m' : ''; if (this._od !== dt2) { el.objDist.textContent = dt2; this._od = dt2; }
    } else { el.compassMark.style.display = 'none'; if (this._od) { el.objDist.textContent = ''; this._od = ''; } }
    // crosshair spread
    const scoped = !!(W.def.scope && W.ads > 0.85); if (this._sc !== scoped) { el.scope.classList.toggle('on', scoped); this._sc = scoped; }
    const spread = W.def.melee ? 6 : (W.def.spread * (1 - W.ads) + W.def.ads * W.ads + W.spreadAdd) * 600 + Math.hypot(P.vel.x, P.vel.z) * 2 + 4;
    if (this._sp !== (spread | 0)) { this._sp = spread | 0; const c = el.cross.children; const s = spread.toFixed(0); c[0].style.top = (-s - 8) + 'px'; c[1].style.top = s + 'px'; c[2].style.left = (-s - 8) + 'px'; c[3].style.left = s + 'px'; }
    el.cross.style.opacity = W.ads > 0.6 || scoped || P.sprinting ? 0 : 1;
    // damage direction & vignette
    el.dmgDir.style.opacity = Math.min(1, P.hurtT * 1.5).toFixed(2);
    el.vignetteMask.classList.toggle('on', P.mask);
  }
  setPrompt(key, label, hold) {
    const t = label ? (this.g.isTouch ? `<b>USE</b>${esc(label)}` : `<b>${key}</b>${hold ? 'Hold — ' : ''}${esc(label)}`) : '';
    if (t !== this.promptTxt) { this.promptTxt = t; this.el.prompt.innerHTML = t; this.el.prompt.style.display = t ? 'block' : 'none'; }
  }
  controlsHTML(touch) {
    const k = touch ? [['Left stick', 'Move (push fully forward to sprint)'], ['Drag right side', 'Look'], ['FIRE', 'Shoot (drag to aim while firing)'], ['AIM', 'Toggle aim down sights'], ['USE', 'Interact / talk / search'], ['⟳', 'Reload'], ['⇄', 'Switch weapon'], ['⤒ / ⤓', 'Jump / crouch'], ['✚', 'Medkit'], ['◎', 'Gas mask'], ['◉', 'Grenade'], ['☀', 'Flashlight'], ['BAG / MAP', 'Inventory / map']]
      : [['W A S D', 'Move'], ['Mouse', 'Look'], ['Left click', 'Shoot'], ['Right click', 'Aim down sights'], ['Shift', 'Sprint'], ['Space', 'Jump'], ['C', 'Crouch (toggle)'], ['E (hold)', 'Interact / talk / search'], ['R', 'Reload'], ['1-5 / wheel', 'Switch weapon'], ['V', 'Knife attack'], ['G', 'Throw grenade'], ['Q', 'Use medkit'], ['T', 'Use antirad'], ['H', 'Gas mask on/off'], ['F', 'Flashlight'], ['Tab / I', 'Inventory & journal'], ['M', 'Map'], ['P / Esc', 'Pause']];
    return k.map(([a, b]) => `<b>${a}</b><span>${b}</span>`).join('');
  }
}
