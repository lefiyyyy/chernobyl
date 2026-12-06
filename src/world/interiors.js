import * as THREE from 'three';
import { CWorld } from '../core/physics.js';
import { Batch, box, cyl, xf, plane, sphere } from '../gfx/geo.js';
import { MAT } from '../gfx/materials.js';
import * as P from './props.js';
import { buildStairwell } from './stairwell.js';
import { Placer } from '../gfx/models.js';
import { Decals } from '../gfx/decals.js';
import { dressLevel, routeArrows } from './horror.js';

// Legend: # wall, . floor, D doorway, L locked door, v blast door, E exit, S spawn, ^ stairs, l lamp, f flicker lamp,
// b bed, k locker, K open locker, c cabinet, d desk, t table, g gurney, w wheelchair, i IV stand, s shelf, h chalkboard,
// p poster, P console, Q panel wall, R rack, U turbine, Y transformer, F corium, m masks, M many masks, x enemy, z boss,
// n npc, * crate, $ med cabinet loot, ! note, a artifact, r rubble, % pillar/rubble block, O breaker, C terminal, H roof hole,
// ~ puddle, _ grate floor, @ hot clothes pile, o barrel, = pipes, j drawing
export const LEVELS = {
  hospital: {
    name: 'Hospital No. 126', cell: 1.5, fog: [0x0b0e0d, 0.045], amb: [0x4a5a58, 0x15130f, 0.22], env: 0.25, reverb: 0.45, ambience: { drip: 0.35, wind: 0.08 },
    levels: [{
      h: 3.4, wall: 'peelGreen', floor: 'tilefloor', ceil: 'moss',
      rooms: [[14, 10, 22, 17, { wall: 'tiles', h: 4.2 }], [1, 7, 34, 9, { wall: 'peelCream' }]],
      map: [
        '####################################',
        '#.....#.......#.......#......#.....#',
        '#.b.b.#.b.b.b.#.g.i...#.$..$.#.s.s.#',
        '#..f..#...l...#...l...#..l...#..l..#',
        '#.b.b.#.b.b.b.#.......#......#...!.#',
        '#..n..#..m..x.#.w..mx.#...*..#.....#',
        '###D#####D#######D#######D#####D####',
        '#.......p..........~.......p.......#',
        '#.l.......f.......l.......l......l.#',
        '#..........x.....................r.#',
        '###D#####D####.........####D#####D##',
        '#.....#......#.........#........#..#',
        '#.k.k.#.t..t.#....l....#..g..g..#^.#',
        '#..l..#..l...#.........#...f....#..#',
        '#.K.k.#.t..t.#..w...i..#.......$#.x#',
        '#..m.x#.....p#.........#.....x..#..#',
        '##############....S....#############',
        '             #####E#####            ',
      ],
    }, {
      h: 3.0, wall: 'tiles', floor: 'cfloor', ceil: 'dconcDark',
      rooms: [[13, 6, 24, 9, { wall: 'mossDark' }]],
      map: [
        '##########################',
        '#^...#......#............#',
        '#....D..l...D....f....x..#',
        '#..l.#......#............#',
        '#....#.g..g.#..g..g..g...#',
        '##D###..x...###########D##',
        '#.......x...#....%.......#',
        '#..l.....m..D..l..r..f...#',
        '#...........#....%@...a..#',
        '#..k.k.k.k..#.!..........#',
        '##########################',
      ],
    }],
  },
  school: {
    name: 'Middle School No. 3', cell: 1.5, fog: [0x0d0f0e, 0.04], amb: [0x55605c, 0x18150f, 0.26], env: 0.3, reverb: 0.5, ambience: { drip: 0.15, wind: 0.18 },
    levels: [{
      h: 3.6, wall: 'peelBlue', floor: 'wood', ceil: 'moss',
      rooms: [[30, 1, 40, 15, { h: 4.8, wall: 'tiles', floor: 'tilefloor' }], [0, 8, 29, 10, { wall: 'peel', floor: 'tilefloor' }]],
      map: [
        '##########################################',
        '#...hh...#....hh...#..........#..........#',
        '#.d.d.d..#..d.d.d..#.s.s.s.s..#....z.....#',
        '#.d.d.d..#..d.d.d..#..........#..MMMMMM..#',
        '#.d.d.d..#..d.d.d..#..l...l...#..MMMMMM..#',
        '#...l...j#....l....#....!.....#..MMMMMM..#',
        '#........#.........#..........#..t.t.t...#',
        '####D########D########D#######D..MMMMMM..#',
        '#..p...........p..........l......MMMMMM..#',
        '#..l........f.........l..........t.t.t...#',
        '#....x..............x............MMMMM...#',
        '####D######D###########.....######...l...#',
        '#........#.........#..#.....#............#',
        '#..p.....#..d.d.d..#..#..S..#..x.....x...#',
        '#...l....#..d.d.d..#..#.....#............#',
        '#..*..m..#....l...j#..#.....#.....f..a...#',
        '#######################..E################',
      ],
    }],
  },
  bunker: {
    name: 'Duga Command Bunker', cell: 1.5, fog: [0x090b0a, 0.05], amb: [0x40504a, 0x100f0c, 0.2], env: 0.2, reverb: 0.55, ambience: { elec: 0.12, drip: 0.2 },
    levels: [{
      h: 3.2, wall: 'dconc', floor: 'cfloor', ceil: 'dconcDark',
      rooms: [[20, 0, 29, 6, { wall: 'paintGreen', h: 3.6 }], [8, 4, 20, 13, { wall: 'mossDark' }]],
      map: [
        '##############################',
        '#S..........#.......#........#',
        '#.E.........D...l...D...R.R..#',
        '#....l......#.......#...R.R..#',
        '#####D#######..x....#...R.R..#',
        '#.......#...#.......#........#',
        '#..b.b..#...####D####..l..C..#',
        '#..l....#...........D........#',
        '#..b.b..D..f....x...#####D####',
        '#....n..#...........#........#',
        '#########.....%.....#..*..m..#',
        '        #...........#..k..k..#',
        '        #..l.....!..#...l....#',
        '        #############........#',
        '                    ##########',
      ],
    }],
  },
  plant: {
    name: 'ChNPP — Unit 4', cell: 1.5, fog: [0x0a0d0d, 0.03], amb: [0x4a5a5c, 0x14120e, 0.22], env: 0.28, reverb: 0.6, ambience: { elec: 0.1, drip: 0.12, wind: 0.05 },
    levels: [{
      h: 4.0, wall: 'dconc', floor: 'tilefloor', ceil: 'dconcDark',
      rooms: [[10, 1, 69, 3, { wall: 'gold', h: 4.2, floor: 'tilefloor' }], [11, 5, 28, 17, { h: 6.5, wall: 'paintGrey', floor: 'tilefloor' }], [39, 5, 52, 18, { h: 14, wall: 'concrete', floor: 'cfloor' }], [38, 20, 69, 28, { h: 15, wall: 'concrete', floor: 'cfloor' }], [54, 5, 61, 11, { wall: 'tiles' }]],
      map: [
        '######################################################################',
        '#.......#...........l.........l.........l.........l..X.......l.......#',
        '#.S.E...D............................................X...............D',
        '#..l....#.......f.........l.........l.........l......X..l............#',
        '#.......#####D############D###########D############D#######D##########',
        '#..k.k..#..QQQQQQQQQQQQQQ...#.......#.................#......#.......#',
        '#.......#...................#.R.R.R.#..Y..........Y...#.b..b.#.k.k.k.#',
        '#..*....#...................#.......#.................#..l...#...l...#',
        '#..l....#....P...P...P......#.R.R.R.#....O.....O......#.$..m.#.K.k.k.#',
        '#.......#...................#.......#.................#......#..m..x.#',
        '#.......#....P...P...P......#...l...#......HHH........#.b..b.#.......#',
        '#####D###...................#.x.....#..Y...HHH....Y...#..m...#...!...#',
        '#.......#.......C......l....#########......HHH........##D######D######',
        '#..t.t..#...................#.......#.................#..............#',
        '#..l....#..x.......x........#.t..t..#..x..........x...#..l.......l...#',
        '#..t.t..#...................#...l...#........O........#..............#',
        '#....!..#####D###############.t..t..#.................#.....x........#',
        '#.......#...........#.......#.......#..Y..........Y...#..............#',
        '#.......D.....l.....D...l...D...!...########L##########.....m...a....#',
        '#####D###...........#.......#.......#.................#..............#',
        '#.........x.........#.......#########.................######D#########',
        '#...l...............#..m.x..#.....#.........l.........l.........l....#',
        '#.........r.........#.......#.....#..................................#',
        '#####################.......#.....#.....U...........U...........U...^#',
        '                    #.......D.....D..................................#',
        '                    #...l...#.....#..x.....l....x.......l...x........#',
        '                    #.......#.....#..................................#',
        '                    #########.....#..........z.......................#',
        '                            #######......................r...........#',
        '                                  ####################################',
      ],
    }, {
      h: 3.4, wall: 'tiles', floor: 'cfloor', ceil: 'dconcDark',
      rooms: [[21, 9, 37, 17, { h: 8, wall: 'rebar', floor: 'cfloor' }], [9, 0, 25, 9, { wall: 'paintGreen' }]],
      map: [
        '########################################',
        '#^.......#...............#.............#',
        '#........D......l........#...b.b.b.b...#',
        '#..l.....#...............D...........l.#',
        '#........#..x.......x....#...b.b.b.b...#',
        '####D#####.......l.......#.......m.....#',
        '#........######D##########...M.M...*...#',
        '#..k.k.k.#.............................#',
        '#..l.....D.....l......l.........l....!.#',
        '#........#...........######v######.....#',
        '##########...........#...............#.#',
        '         #...........#.....%...%.....#.#',
        '         #..x.....x..#...............#.#',
        '         #...........#.......F.......#.#',
        '         #############...............#.#',
        '                     #..%.........%..#.#',
        '                     #.......z.......#.#',
        '                     #################.#',
        '                                     ###',
      ],
    }],
  },
};

const FLOOR_MAT = { _: 'grate' };

export function buildInterior(id) {
  const def = LEVELS[id];
  const group = new THREE.Group(); group.name = id; group.visible = false;
  const world = new CWorld(6);
  const batch = new Batch(0); const kit = new P.Kit(batch, world); kit.placer = new Placer(); const decals = new Decals(); const panels = [];
  const area = { id, def, group, world, grids: [], triggers: [], spawns: [], npcs: [], loot: [], notes: [], artifacts: [], breakers: [], terminals: [], doors: [], vlights: [], shafts: [], stairs: [], masks: [], hot: [], sparks: [], spawn: null, exit: null, boss: null, lights: [] };
  const C = def.cell;
  const levelY = []; const OFF = 260;
  world.heightFn = (x) => levelY[Math.max(0, Math.min(levelY.length - 1, Math.round(x / OFF)))] || 0;
  def.levels.forEach((L, li) => {
    const ox = li * OFF, oy = li === 0 ? 0 : -20 * li; levelY.push(oy);
    const rows = L.map; const W = Math.max(...rows.map((r) => r.length)); const Hh = rows.length;
    const at = (i, j) => (j < 0 || j >= Hh || i < 0 || i >= W ? ' ' : rows[j][i] || ' ');
    const isWall = (ch) => ch === '#' ; const isVoid = (ch) => ch === ' ';
    const isFloor = (ch) => !isWall(ch) && !isVoid(ch);
    const room = (i, j) => { let r = { h: L.h, wall: L.wall, floor: L.floor, ceil: L.ceil }; for (const [a, b, c, d, o] of L.rooms || []) if (i >= a && i <= c && j >= b && j <= d) r = Object.assign({}, r, o); return r; };
    const wx = (i) => ox + (i + 0.5) * C, wz = (j) => (j + 0.5) * C;
    { const walk = new Uint8Array(W * Hh); for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) { const ch = at(i, j); walk[j * W + i] = isFloor(ch) && !'%RUYPQkKcs$OgbdtX'.includes(ch) ? 1 : 0; if (ch === 'L' || ch === 'v') walk[j * W + i] = 2; }
      area.grids.push({ W, H: Hh, ox, oy, C, walk, dist: new Int16Array(W * Hh), pi: -1, pj: -1 }); }
    // floors & ceilings (greedy rects)
    const greedy = (pred, keyf, emit) => {
      const vis = new Uint8Array(W * Hh);
      for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
        if (vis[j * W + i] || !pred(i, j)) continue; const k = keyf(i, j);
        let w = 1; while (i + w < W && !vis[j * W + i + w] && pred(i + w, j) && keyf(i + w, j) === k) w++;
        let h = 1; outer: while (j + h < Hh) { for (let a = 0; a < w; a++) if (vis[(j + h) * W + i + a] || !pred(i + a, j + h) || keyf(i + a, j + h) !== k) break outer; h++; }
        for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) vis[(j + b) * W + i + a] = 1;
        emit(i, j, w, h, k);
      }
    };
    greedy((i, j) => isFloor(at(i, j)), (i, j) => FLOOR_MAT[at(i, j)] || room(i, j).floor, (i, j, w, h, k) => {
      const g = box(w * C, 0.3, h * C, 2.2); xf(g, ox + (i + w / 2) * C, oy - 0.15, (j + h / 2) * C); batch.addRaw(g, MAT[k] || MAT.cfloor);
    });
    greedy((i, j) => isFloor(at(i, j)) && at(i, j) !== 'H', (i, j) => { const r = room(i, j); return r.h + '|' + r.ceil; }, (i, j, w, h, k) => {
      const [hh, cm] = k.split('|'); const g = box(w * C, 0.4, h * C, 2.5); xf(g, ox + (i + w / 2) * C, oy + +hh + 0.2, (j + h / 2) * C); batch.addRaw(g, MAT[cm] || MAT.dconcDark);
    });
    // walls: height = max of neighbouring rooms
    const wallKey = (i, j) => { let h = 0, m = null; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { if (isFloor(at(i + a, j + b))) { const r = room(i + a, j + b); if (r.h > h) { h = r.h; m = r.wall; } } } return h ? h + '|' + m : null; };
    greedy((i, j) => isWall(at(i, j)) && wallKey(i, j), wallKey, (i, j, w, h, k) => {
      const [hh, wm] = k.split('|'); const H = +hh + 0.4; const g = box(w * C, H, h * C, wm === 'gold' ? 1.5 : 2.5); xf(g, ox + (i + w / 2) * C, oy + H / 2, (j + h / 2) * C);
      batch.addRaw(g, MAT[wm] || MAT.dconc); world.add(ox + (i + w / 2) * C, oy + 6, (j + h / 2) * C, w * C / 2, 7, h * C / 2, 0, 'wall');
    });
    // per-cell features
    const wallDir = (i, j) => { if (isWall(at(i, j - 1))) return 0; if (isWall(at(i, j + 1))) return Math.PI; if (isWall(at(i - 1, j))) return Math.PI / 2; if (isWall(at(i + 1, j))) return -Math.PI / 2; return 0; };
    const toWall = (i, j, d) => { const yaw = wallDir(i, j); return [wx(i) - Math.sin(yaw) * d * -1 * 0 + (-Math.sin(yaw)) * (C / 2 - d), wz(j) + (-Math.cos(yaw)) * (C / 2 - d), yaw]; };
    // old fluorescent fittings: most work, some cut out now and then (~1 s), a few are dead
    const deadL = [];
    const lamp = (x, z, r, ch) => {
      const q = kit.r(); const mode = ch === 'f' ? 'buzz' : q < 0.08 && r.h <= 8 ? 'dead' : q < 0.4 ? 'cut' : 'steady';
      kit.frame(x, oy + r.h, z, 0); const sc = kit.model('mounted_fluorescent_lights', 0, mode === 'dead' ? -0.25 : 0, 0, Math.PI / 2, 1.4, mode === 'dead' ? 0.35 : 0);
      if (!sc) kit.part(box(0.3, 0.05, 1.4), MAT.paintGrey, 0, -0.04, 0);
      if (mode === 'dead') { kit.part(cyl(0.006, 0.006, 0.3, 4), MAT.black, 0.1, -0.15, 0.5); deadL.push([x, z]); return; }
      const v = { x, y: oy + r.h - 0.5, z, color: id === 'plant' && li === 1 ? 0xffb080 : 0xffe8c0, intensity: r.h > 8 ? 3.2 * (r.h - 0.5) ** 2 : r.wall === 'gold' ? 26 : 46, range: r.h > 8 ? 46 : 18, flicker: ch === 'f', mode, panel: panels.length };
      panels.push([x, oy + r.h - (sc ? 0.045 : 0.12), z, sc ? 1 : 0]); area.vlights.push(v);
    };
    let stairIdx = 0;
    for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
      const ch = at(i, j); if (!isFloor(ch)) continue; const x = wx(i), z = wz(j), r = room(i, j); const rr = kit.r();
      switch (ch) {
        case 'S': area.spawn = { x, y: oy, z, yaw: 0 }; break;
        case 'E': area.exit = { x, z }; area.triggers.push({ x, z, r: 1.6, type: 'exit', label: 'Exit to the Zone' }); kit.frame(x, oy, z + C / 2 - 0.1, 0); kit.part(box(1.4, 2.4, 0.1), MAT.paintGreen, 0, 1.2, 0); break;
        case '^': { const s = { x, y: oy, z, level: li, idx: stairIdx++ }; area.stairs.push(s); area.triggers.push({ x, z, r: 1.4, type: 'stairs', s, label: li === 0 ? 'Descend' : 'Ascend' });
          kit.frame(x, oy, z, wallDir(i, j)); for (let k = 0; k < 6; k++) kit.part(box(1.3, 0.18, 0.25), MAT.dconcDark, 0, 0.09 - k * 0.0, -0.6 + k * 0.25 - 0.1, 0, 0, 0); kit.part(box(1.4, 0.05, 1.4), MAT.black, 0, 0.01, 0); break; }
        case 'l': case 'f': lamp(x, z, r, ch); break;
        case 'b': kit.frame(x, oy, z, wallDir(i, j) + (rr - 0.5) * 0.3); P.bed(kit, rr < 0.7); break;
        case 'k': { const [a, b, y] = toWall(i, j, 0.28); kit.frame(a, oy, b, y); P.locker(kit, false); break; }
        case 'K': { const [a, b, y] = toWall(i, j, 0.28); kit.frame(a, oy, b, y); P.locker(kit, true); area.masks.push([a + 0.3, oy + 0.04, b + 0.5, rr * 6, -1.5]); break; }
        case 'c': { const [a, b, y] = toWall(i, j, 0.25); kit.frame(a, oy, b, y); P.cabinet(kit); break; }
        case 'd': kit.frame(x, oy, z, Math.PI + (rr - 0.5) * 0.2); P.desk(kit, id === 'school'); break;
        case 't': kit.frame(x, oy, z, rr * 0.4); P.table(kit); if (rr < 0.3) { kit.frame(x + 0.8, oy, z + 0.4); P.chairFallen(kit); } break;
        case 'g': kit.frame(x, oy, z, rr * 1.2); P.gurney(kit); break;
        case 'w': kit.frame(x, oy, z, rr * 6); P.wheelchair(kit); break;
        case 'i': kit.frame(x, oy, z, rr * 6); P.ivStand(kit); break;
        case 's': { const [a, b, y] = toWall(i, j, 0.2); kit.frame(a, oy, b, y); P.shelf(kit, 1.4); break; }
        case 'h': { const [a, b, y] = toWall(i, j, 0.05); kit.frame(a, oy, b, y); P.chalkboard(kit, 1.5); break; }
        case 'p': { const [a, b, y] = toWall(i, j, 0.03); kit.frame(a, oy, b, y); P.poster(kit, rr < 0.5 ? MAT.poster : MAT.sign); break; }
        case 'j': { const [a, b, y] = toWall(i, j, 0.03); kit.frame(a, oy, b, y); P.poster(kit, MAT.drawing); break; }
        case 'P': kit.frame(x, oy, z, Math.PI); P.console_(kit, 2.4); break;
        case 'Q': { const [a, b, y] = toWall(i, j, 0.15); kit.frame(a, oy, b, y); P.panelWall(kit, C + 0.02, 3.6, rr < 0.8); break; }
        case 'R': kit.frame(x, oy, z, 0); P.serverRack(kit); break;
        case 'U': kit.frame(x, oy, z, Math.PI / 2); P.turbine(kit, 13); break;
        case 'Y': kit.frame(x, oy, z, 0); P.transformer(kit); area.sparks.push({ x, y: oy + 4.5, z }); break;
        case 'F': area.boss = { x, y: oy, z }; break;
        case 'z': area.spawns.push({ x, y: oy, z, boss: true }); break;
        case 'x': area.spawns.push({ x, y: oy, z }); break;
        case 'n': area.npcs.push({ x, y: oy, z }); break;
        case '*': area.loot.push({ x, y: oy, z, kind: 'crate' }); kit.frame(x, oy, z, rr); P.crate(kit, 0.9); break;
        case '$': { const [a, b, y] = toWall(i, j, 0.25); area.loot.push({ x: a, y: oy, z: b, kind: 'med' }); kit.frame(a, oy, b, y); P.cabinet(kit); break; }
        case '!': area.notes.push({ x, y: oy, z }); kit.frame(x, oy, z, rr * 6); P.table(kit, 0.9, 0.6); break;
        case 'a': area.artifacts.push({ x, y: oy + 0.6, z }); break;
        case 'r': kit.frame(x, oy, z, rr * 6); P.rubble(kit, 0.9); break;
        case 'X': { // collapsed ceiling blocking the gallery
          kit.frame(x, oy, z, (rr - 0.5) * 0.8); kit.part(box(C * 1.15, 0.35, C * 1.9, 2), MAT.dconcDark, 0, r.h * 0.42, 0, 0.95 + rr * 0.3, 0, 0.18);
          P.rubble(kit, 0.95); kit.part(box(0.7, 0.45, 0.55, 1), MAT.dconc, 0.35, 0.22, -0.45, 0.3, 1, 0); kit.part(box(0.25, 0.25, 2.6, 1), MAT.rust, -0.2, 1.1, 0.1, 0.6, 0.4, 0.2);
          for (let q = 0; q < 6; q++) kit.part(cyl(0.012, 0.012, 2.2, 4), MAT.rustDark, kit.r() - 0.5, 1.2 + kit.r() * 1.5, kit.r() - 0.5, kit.r() * 2, kit.r() * 3, kit.r());
          world.add(x, oy + r.h / 2, z, C / 2, r.h / 2 + 0.2, C / 2, 0, 'wall'); break; }
        case '%': kit.frame(x, oy, z, 0); kit.part(box(C * 0.9, r.h, C * 0.9, 2), MAT.rebar, 0, r.h / 2, 0); kit.col(0, r.h / 2, 0, C * 0.45, r.h / 2, C * 0.45); break;
        case 'O': { const [a, b, y] = toWall(i, j, 0.2); area.breakers.push({ x: a, y: oy, z: b, yaw: y, on: false }); kit.frame(a, oy, b, y); kit.part(box(0.9, 1.4, 0.35), MAT.paintGrey, 0, 1.2, 0); break; }
        case 'C': area.terminals.push({ x, y: oy, z }); kit.frame(x, oy, z, Math.PI); P.console_(kit, 2.0); break;
        case 'H': area.shafts.push({ x, y: oy + r.h, z, r: C * 1.2, h: r.h, col: 0xbfe0dc }); area.vlights.push({ x, y: oy + r.h - 1, z, color: 0xcfe8e4, intensity: 160, range: 30, flicker: false, sky: true }); break;
        case '~': { const g = plane(C * 1.6, C * 1.2, 1); xf(g, x, oy + 0.012, z, -Math.PI / 2, rr * 3, 0); batch.addRaw(g, MAT.puddle); break; }
        case '@': area.hot.push({ x, z, r: 3, v: 900 }); for (let k = 0; k < 6; k++) { kit.frame(x + (kit.r() - 0.5), oy, z + (kit.r() - 0.5), kit.r() * 6); kit.part(box(0.6, 0.12, 0.5), k % 2 ? MAT.cloth : MAT.clothWhite, 0, 0.06 + k * 0.08, 0, 0.1, 0, 0.1); } break;
        case 'o': kit.frame(x, oy, z, 0); P.barrel(kit, MAT.paintYellow); break;
        case 'm': case 'M': { const n = ch === 'M' ? 9 : 4; for (let k = 0; k < n; k++) area.masks.push([x + (kit.r() - 0.5) * C * 1.3, oy + 0.035 + (ch === 'M' && kit.r() < 0.3 ? 0.07 : 0), z + (kit.r() - 0.5) * C * 1.3, kit.r() * 6.28, -Math.PI / 2 + (kit.r() - 0.5) * 0.6, (kit.r() - 0.5) * 0.5]); break; }
        case 'L': case 'v': { const ns = isWall(at(i - 1, j)) && isWall(at(i + 1, j)); const yaw = ns ? 0 : Math.PI / 2;
          kit.frame(x, oy, z, yaw); const dm = ch === 'v' ? MAT.paintGreen : MAT.rust; const meshG = box(C, Math.min(r.h, 3.2), 0.25, 1); xf(meshG, 0, Math.min(r.h, 3.2) / 2, 0);
          const dmesh = new THREE.Mesh(meshG, dm); dmesh.position.set(x, oy, z); dmesh.rotation.y = yaw; dmesh.castShadow = true; dmesh.receiveShadow = true; group.add(dmesh);
          const col = world.add(x, oy + 2, z, ns ? C / 2 : 0.2, 2.5, ns ? 0.2 : C / 2, 0, 'door');
          area.doors.push({ x, y: oy, z, i, j, level: li, mesh: dmesh, col, blast: ch === 'v', open: false, label: ch === 'v' ? 'Blast door — sealed' : 'Locked — no power' });
          if (r.h > 3.4) { kit.frame(x, oy, z, yaw); kit.part(box(C, r.h - 3.2, 0.4, 2), MAT.dconc, 0, 3.2 + (r.h - 3.2) / 2, 0); }
          break; }
        case 'D': { if (r.h > 2.6) { const ns = isWall(at(i - 1, j)) && isWall(at(i + 1, j)); kit.frame(x, oy, z, ns ? 0 : Math.PI / 2); const lh = Math.max(0.3, Math.min(r.h, 4) - 2.5); kit.part(box(C, lh, C * 0.9, 2), MAT[r.wall] || MAT.dconc, 0, 2.5 + lh / 2, 0); kit.part(box(0.12, 2.5, 0.25), MAT.woodDark, -C / 2 + 0.06, 1.25, 0); kit.part(box(0.12, 2.5, 0.25), MAT.woodDark, C / 2 - 0.06, 1.25, 0); if (rr < 0.5) kit.part(box(0.05, 2.3, 1.0), MAT.paintGrey, C / 2 - 0.1, 1.15, 0.55, 0, 0, 0); } break; }
      }
      // urbex clutter against walls: bags, boxes, boots, cans, tyres; junction boxes in the industrial areas
      if (ch === '.' && (isWall(at(i, j - 1)) || isWall(at(i, j + 1)) || isWall(at(i - 1, j)) || isWall(at(i + 1, j)))) {
        const q = kit.r();
        if (q < 0.075) { const [a, b, y] = toWall(i, j, 0.4); kit.frame(a + (kit.r() - 0.5) * 0.6, oy, b + (kit.r() - 0.5) * 0.6, y); const c = ['trashbag', 'cardboard_box_01', 'rubber_boots', 'cement_bag', 'russian_food_cans_01', 'old_tyre', 'metal_jerrycan_green', 'trashbag', 'cardboard_box_01'][(kit.r() * 9) | 0];
          if (c === 'old_tyre') kit.model(c, 0, 0.083, 0, kit.r() * 6, 1, Math.PI / 2); else kit.model(c, 0, 0, 0, kit.r() * 6, c === 'cardboard_box_01' ? 1.4 : 1); }
        else if (q < 0.11 && (id === 'plant' || id === 'bunker')) { const [a, b, y] = toWall(i, j, 0.06); kit.frame(a, oy + 1.45, b, y); kit.model('power_box_01', 0, 0, 0, 0, 1.3); }
        else if (q < 0.13 && id === 'hospital') { const [a, b, y] = toWall(i, j, 0.3); kit.frame(a, oy, b, y); kit.model('medical_box', 0, 0, 0, kit.r() * 6, 1); }
      }
      // pipes along walls in the plant/bunker
      if ((id === 'plant' || id === 'bunker') && (i + j * 3) % 11 === 0 && isWall(at(i, j - 1))) { kit.frame(x, oy + Math.min(r.h - 0.6, 3.2), z - C / 2 + 0.3, 0); P.pipeRun(kit, C + 0.02, 0.12, MAT.rust); }
    }
    // fill lighting gaps: rooms keep their dark corners, but no long stretch is pitch black
    { const lv0 = area.vlights.length; const mine = () => area.vlights.filter((v) => Math.abs(v.y - oy) < 20);
      for (let j = 1; j < Hh - 1; j++) for (let i = 1; i < W - 1; i++) {
        if (at(i, j) !== '.' || (i + j * 2) % 4 !== 0) continue; const x = wx(i), z = wz(j), r = room(i, j); const need = r.h > 8 ? 13 : 6.5;
        if (mine().some((v) => (v.x - x) ** 2 + (v.z - z) ** 2 < need * need) || panels.some(([px, py, pz]) => (px - x) ** 2 + (pz - z) ** 2 < 9) || deadL.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 36)) continue;
        lamp(x, z, r, 'l');
      } }
    const ctx = { id, li, at, isWall, isFloor, wx, wz, room, oy, ox, W, Hh, C, kit, decals, area };
    dressLevel(ctx); if (li === 0 && area.exit) routeArrows(ctx, area.exit);
    // stairs pairing across levels resolved by idx in game logic
  });
  area.levelY = levelY; area.OFF = OFF; area.decals = decals;
  if (id === 'plant') buildStairwell(area, kit, batch, world, group, { x0: 105, z0: 2.85, doorZ0: 3.0, doorZ1: 4.5 });
  if (area.masks.length) P.gasMaskField(group, area.masks);
  kit.placer.build(group, { cell: 15 });
  area.static = batch.build(group, { shadow: true, receive: true });
  decals.build(group);
  if (panels.length) { // lamp tubes: one instanced mesh, brightness per instance follows its light (see updateLights)
    const pm = new THREE.InstancedMesh(box(0.4, 0.014, 1.02), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), panels.length);
    const m4 = new THREE.Matrix4(); panels.forEach(([x, y, z], i) => { pm.setMatrixAt(i, m4.makeTranslation(x, y, z)); pm.setColorAt(i, new THREE.Color(2.2, 2.05, 1.8)); });
    pm.instanceColor.setUsage(THREE.DynamicDrawUsage); pm.computeBoundingSphere(); pm.name = 'lampPanels'; group.add(pm); area.lampMesh = pm;
  }
  return area;
}
