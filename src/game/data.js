// Static game data: weapons, items, loot tables, documents, artifacts.
export const WEAPONS = {
  knife: { name: 'Combat Knife', slot: 1, melee: true, dmg: 55, rate: 0.48, range: 2.1, sound: 'whoosh' },
  pm: { name: 'Service Pistol', slot: 2, mag: 8, ammo: '9x18', dmg: 26, rate: 0.15, spread: 0.014, ads: 0.004, recoil: 0.018, reload: 1.45, sound: 'pistol', rsound: 'pistol_reload', range: 90, auto: false, zoom: 1.25, price: 300 },
  toz: { name: 'TOZ-34 Shotgun', slot: 3, mag: 2, ammo: '12g', dmg: 13, pellets: 10, rate: 0.32, spread: 0.055, ads: 0.04, recoil: 0.06, reload: 2.0, sound: 'shotgun', rsound: 'sg_reload', range: 40, auto: false, zoom: 1.2, price: 900 },
  ak: { name: 'AK-74', slot: 4, mag: 30, ammo: '5.45', dmg: 29, rate: 0.092, spread: 0.022, ads: 0.0035, recoil: 0.014, reload: 2.25, sound: 'ak', rsound: 'rifle_reload', range: 160, auto: true, zoom: 1.45, price: 2400 },
  svd: { name: 'Scoped M91/30 Rifle', slot: 5, mag: 10, ammo: '7.62', dmg: 115, rate: 0.42, spread: 0.03, ads: 0.0004, recoil: 0.05, reload: 2.6, sound: 'sniper', rsound: 'rifle_reload', range: 400, auto: false, zoom: 4.2, scope: true, price: 4200 },
};
export const WEAPON_ORDER = ['knife', 'pm', 'toz', 'ak', 'svd'];
export const AMMO = { '9x18': { name: '9×18 mm', price: 6, pack: 16 }, '12g': { name: '12 gauge', price: 14, pack: 8 }, '5.45': { name: '5.45×39 mm', price: 10, pack: 30 }, '7.62': { name: '7.62×54R', price: 22, pack: 10 } };
export const ITEMS = {
  medkit: { name: 'Medkit', desc: 'Restores 60 health over 2 seconds. [Q]', price: 180 },
  antirad: { name: 'Potassium Iodide + Antirad', desc: 'Removes 250 mSv of absorbed dose. [T]', price: 220 },
  filter: { name: 'GP-5 Filter', desc: 'Two minutes of clean air for the gas mask.', price: 120 },
  grenade: { name: 'F-1 Grenade', desc: 'Fragmentation grenade. Throw with [G].', price: 260 },
  vodka: { name: 'Vodka "Kazak"', desc: 'Petro swears by it. Removes 60 mSv, blurs vision.', price: 60 },
};
export const ARTIFACTS = {
  glasseye: { name: 'Glass Eye', desc: 'A bead of fused sand from the Red Forest. Radiation intake −30%.', color: '#6fd0c8' },
  lullaby: { name: 'Lullaby', desc: 'Hums when held. Slowly regenerates health.', color: '#c8b0ff' },
  ember: { name: 'Ember', desc: 'Warm forever. Weapon damage +15%.', color: '#ff8a3a' },
  mothwing: { name: 'Moth Wing', desc: 'Weighs nothing. Stamina regenerates 50% faster.', color: '#e8e0b0' },
  heart: { name: "Brute's Heart", desc: 'Still beating. Maximum health +25.', color: '#ff4040' },
};
export const ARMOR = [
  { name: 'Civilian Jacket', red: 0, price: 0 },
  { name: 'Army Flak Vest', red: 0.25, price: 1500 },
  { name: 'SEVA-pattern Suit', red: 0.42, price: 4800 },
];
// loot tables: weighted entries [weight, type, id, min, max]
export const LOOT = {
  start: [[1, 'ammo', '5.45', 30, 30], [1, 'ammo', '9x18', 16, 16], [1, 'item', 'medkit', 2, 2], [1, 'item', 'antirad', 1, 1], [1, 'item', 'filter', 1, 1], [1, 'item', 'grenade', 2, 2]],
  crate: [[5, 'ammo', '9x18', 8, 16], [4, 'ammo', '5.45', 15, 30], [3, 'ammo', '12g', 4, 8], [1.5, 'ammo', '7.62', 5, 10], [3, 'item', 'medkit', 1, 1], [2, 'item', 'antirad', 1, 1], [2, 'item', 'filter', 1, 1], [1.5, 'item', 'grenade', 1, 2], [4, 'cash', '', 40, 180], [1, 'item', 'vodka', 1, 1]],
  med: [[5, 'item', 'medkit', 1, 2], [4, 'item', 'antirad', 1, 1], [2, 'cash', '', 20, 80], [1, 'item', 'filter', 1, 1]],
  mil: [[4, 'ammo', '5.45', 30, 60], [2, 'ammo', '7.62', 10, 10], [2, 'item', 'grenade', 1, 2], [2, 'item', 'medkit', 1, 1], [3, 'cash', '', 100, 300]],
  bag: [[3, 'ammo', '9x18', 8, 16], [3, 'ammo', '12g', 4, 8], [2, 'item', 'medkit', 1, 1], [2, 'cash', '', 30, 120], [1, 'item', 'filter', 1, 1]],
  soldier: [[6, 'ammo', '5.45', 8, 20], [2, 'ammo', '9x18', 6, 10], [1, 'item', 'medkit', 1, 1], [1, 'item', 'grenade', 1, 1], [3, 'cash', '', 20, 90], [0.6, 'item', 'antirad', 1, 1]],
  body: [[6, 'ammo', '5.45', 12, 25], [2, 'ammo', '9x18', 8, 12], [2, 'item', 'medkit', 1, 1], [1.5, 'item', 'filter', 1, 1], [1.5, 'item', 'antirad', 1, 1], [1, 'item', 'grenade', 1, 1], [1.5, 'ammo', '12g', 4, 6]],
  husk: [[3, 'cash', '', 5, 40], [1, 'ammo', '9x18', 4, 8], [1, 'item', 'antirad', 1, 1], [6, 'none', '', 0, 0]],
  daily: [[1, 'ammo', '5.45', 60, 60], [1, 'ammo', '12g', 12, 12], [1, 'item', 'medkit', 2, 2], [1, 'item', 'antirad', 2, 2], [1, 'item', 'grenade', 2, 2], [1, 'cash', '', 500, 500]],
};
export function rollLoot(table, rng = Math.random, rolls = 2) {
  const t = LOOT[table] || LOOT.crate; const out = [];
  const total = t.reduce((s, e) => s + e[0], 0);
  const n = table === 'start' || table === 'daily' ? t.length : rolls;
  for (let i = 0; i < n; i++) {
    let e;
    if (table === 'start' || table === 'daily') e = t[i];
    else { let r = rng() * total; for (const x of t) { r -= x[0]; if (r <= 0) { e = x; break; } } e = e || t[0]; }
    if (e[1] === 'none') continue;
    out.push({ type: e[1], id: e[2], n: Math.round(e[3] + rng() * (e[4] - e[3])) });
  }
  return out;
}
// Documents scattered across the Zone (narrative). Keyed by area + index.
export const NOTES = {
  hospital_0: { title: 'Duty roster — Ward 3', body: 'April 26, 1986, 02:30. First firemen brought in. Burns on the hands, vomiting, "metallic taste". Nurse Shevchenko asks why the dosimeters are all off the scale. We stack their clothes in the basement.\n\n2026 addendum, red pen: "THE CLOTHES ARE STILL DOWN THERE. DO NOT TOUCH THEM."' },
  hospital_1: { title: 'Expedition log — Dr. A. Kovalenko', body: 'Day 9. The tremor opened something under Unit 4. Our counters register a pulse — 0.3 Hz, like breathing. The soldiers stopped answering the radio on Day 6. Orlova insists we continue.\n\nDay 11. We hid the triangulation receiver in School No. 3 where the old Civil Defence store is. The Ravens are hunting for it. The children\'s gas masks in the cafeteria... something has been nesting in them.\n\nDay 12. If you read this: the signal is NOT a transmitter. It is calling.' },
  school_0: { title: 'Civil Defence lesson plan, 1985', body: 'Topic 7: Putting on the GP-5 mask. Pupils must don the mask in under 10 seconds. Practice in the cafeteria, where the stock is kept: 400 children\'s masks in crates.\n\nNotes in pencil (2026): the crates are open. The masks are all facing the door.' },
  bunker_0: { title: 'Duga-1 shift log, "Chernobyl-2"', body: '1986-04-26. Transmitter shut down by order. Personnel evacuated.\n\n2026, different handwriting — Nadia: Got the receiver running again with the plant\'s backup line. The pulse is under the Elephant\'s Foot. Orlova knew. Her "rescue" is a retrieval: Project LAZARUS wants a living sample of the mass. They sent us in as bait. I sealed myself in the dorm.' },
  plant_0: { title: 'Shift supervisor\'s notebook', body: '01:23:04 — test begins. 01:23:40 — AZ-5 pressed. Then the floor jumped.\n\nWhatever is below the reactor hall has learned the rhythm of the pumps. It breathes when they breathed. Restore power to Control Room 4 to open the lower corridor.' },
  plant_1: { title: 'Ravens — order of the Shepherd', body: 'We hear him in the dosimeters. Every click is a word. The Shepherd will remake the flock in fire and glass. Bring him the ones who come with helicopters.\n\n— scrawled on a ration wrapper, Unit 4 bunker level' },
  out_0: { title: 'Petro\'s ledger', body: 'Sych owes me 3 bottles and a Geiger counter. Don\'t trust Sych near the Red Forest — he sells people to the Ravens for cartridges. Saw it twice.' },
};
export const NOTE_ORDER = ['hospital_0', 'hospital_1', 'school_0', 'bunker_0', 'plant_0', 'plant_1', 'out_0'];
export const TIPS = [
  'The dosimeter clicks faster as radiation rises. Antirad clears absorbed dose.',
  'Hold USE to search containers — the noise can attract creatures.',
  'Headshots deal more than double damage. Gas-masked soldiers fall fast to the eye-pieces.',
  'Petro buys whatever you scavenge and upgrades your gear at his workbench.',
  'A supply drop arrives at Petro\'s hut every day. Come back tomorrow.',
  'The gas mask protects from airborne dust — and from the spores in the plant.',
  'Not everyone in the Zone wants you to survive. Read the notes you find.',
];
