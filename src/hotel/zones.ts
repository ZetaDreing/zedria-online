// Zonas comunes del club: cuartos que no son de nadie (los arma el código, no
// se guardan ni se pueden editar). Por ahora, el casino.

import { MAX_LEVEL, STAIR_IDS, doorOf, footprint, furniDef, relinkExits, roomSize, shiftDoors, type Placed, type Room, type Rot } from "./model";
import { CASINO_ROOM } from "./casino";
import { MUELLE_ROOM } from "./fishing";
import { MINA_ROOM } from "./mining";
import { KARAOKE_ROOM } from "./karaoke";
import { BOSQUE, CAVES, MARKET_OLD, MARKET_STALLS, MONTES_CAVE, PLAZA, PLAZA_DOORS, RUINAS, STONE_SPAWN, VALLE, WORLD, WORLD_ROOMS } from "./world";

/**
 * Caminos nuevos hacia las zonas nuevas (x0, y0, x1, y1). Si un administrador ya
 * había acomodado esa zona, lo que quedó encima de estos caminos se quita (si no,
 * podría tapar la salida).
 */
const NEW_ROADS: Record<string, Array<[number, number, number, number]>> = {
  [VALLE]: [
    [40, 24, 44, 47],
    [0, 25, 22, 29],
    [20, 23, 22, 29],
  ],
  [BOSQUE]: [[0, 24, 21, 28]],
  [RUINAS]: [[26, 22, 51, 26]],
};

/** Banquitos de la mesa de blackjack (asiento 0…4, de izquierda a derecha) */
export const BJ_STOOLS: Array<[number, number]> = [
  [8, 8],
  [9, 9],
  [10, 9],
  [11, 9],
  [12, 8],
];
/** Mesas (esquina de arriba y tamaño) para saber qué se tocó */
export const RL_TABLE = { x: 5, y: 4, w: 3, d: 2 };
export const BJ_TABLE = { x: 9, y: 7, w: 3, d: 2 };

function casino(): Room {
  const items: Placed[] = [];
  const put = (id: string, x: number, y: number, r: Rot = 0, on?: boolean) => items.push({ uid: items.length + 1, id, x, y, r, ...(on ? { on } : {}) });
  // Fondo: letrero, tragamonedas y la caja
  put("casino_sign", 6, 0, 0, true);
  for (const x of [2, 3, 4, 5, 8, 9, 10]) put("slot_machine", x, 0, 0, x % 2 === 0);
  put("cashier", 12, 0);
  // Barra a la izquierda con sus bancos
  for (const y of [4, 5, 6, 7]) {
    put("bar_counter", 0, y, 1);
    put("casino_stool", 1, y, 3);
  }
  // Ruleta con bancos al frente
  put("roulette_table", RL_TABLE.x, RL_TABLE.y);
  put("npc_fausto", RL_TABLE.x + 1, RL_TABLE.y - 1);
  for (const x of [5, 6, 7]) put("casino_stool", x, 6, 2);
  // Blackjack: 5 lugares alrededor de la mesa
  put("bj_table", BJ_TABLE.x, BJ_TABLE.y);
  BJ_STOOLS.forEach(([x, y], i) => put("casino_stool", x, y, i === 0 ? 1 : i === 4 ? 3 : 2));
  // Cordones, palmeras y una salita
  // (lejos de la puerta: cerca de ella encerraban la entrada)
  put("velvet_rope", 6, 10);
  put("velvet_rope", 6, 11);
  for (const [x, y] of [
    [13, 4],
    [0, 11],
    [13, 11],
  ])
    put("palm_plant", x, y);
  put("sofa", 1, 11, 2);
  put("sofa", 4, 11, 2);
  put("table_small", 3, 11);
  return {
    owner: CASINO_ROOM,
    ownerName: "Zedria Online",
    name: "🎲 Casa de Juegos",
    floor: "floor_casino",
    wall: "wall_casino",
    locked: false,
    items,
    w: 14,
    d: 12,
    zone: "casino",
    door: { x: 10, y: 11 },
    exits: [{ x: 10, y: 11, to: PLAZA, at: PLAZA_DOORS.casino, label: "Salir a Zedria", kind: "door" }],
    nextUid: items.length + 1,
  };
}

// ════════════════════ muelle de pesca ════════════════════
// Al aire libre: pasto y árboles atrás, playa en medio y el mar enfrente, con
// tres muelles de madera que entran al agua.

const MW = 28;
const MD = 28;
/** Orilla: de la diagonal x + y ≈ 25 en adelante es mar (con curvas) */
const coast = (x: number, y: number) => {
  const u = x - y;
  return 25 + Math.round(1.1 * Math.sin(u * 0.33) + 0.7 * Math.sin(u * 0.12 + 1));
};
const isSea = (x: number, y: number) => x + y >= coast(x, y);
const isGrass = (x: number, y: number) => x + y < 13 + Math.round(Math.sin((x - y) * 0.5));
const DOCK = new Set<string>();
/** Muelle de 2 de ancho que entra al mar hacia +y (o hacia +x) */
function pier(axis: "x" | "y", at: number, len: number): void {
  const first = (c: number) => {
    let v = 0;
    while (v < (axis === "y" ? MD : MW) && !(axis === "y" ? isSea(c, v) : isSea(v, c))) v++;
    return v;
  };
  const from = Math.min(first(at), first(at + 1));
  for (const c of [at, at + 1]) for (let k = from; k < Math.min(axis === "y" ? MD : MW, from + len); k++) DOCK.add(axis === "y" ? `${c},${k}` : `${k},${c}`);
}
pier("y", 4, 7);
pier("x", 4, 7);
pier("y", 12, 6);
const WATER: string[] = [];
for (let x = 0; x < MW; x++) for (let y = 0; y < MD; y++) if (isSea(x, y) && !DOCK.has(`${x},${y}`)) WATER.push(`${x},${y}`);
/** Caminito de arena del pasto a la playa */
const PATH = new Set<string>();
for (let k = 3; k <= 11; k++) (PATH.add(`${k},${k}`), PATH.add(`${k + 1},${k}`));

export const NO_WALK: Record<string, string[]> = { [MUELLE_ROOM]: WATER };

function muelle(): Room {
  const items: Placed[] = [];
  const put = (id: string, x: number, y: number, r: Rot = 0, on?: boolean) => items.push({ uid: items.length + 1, id, x, y, r, ...(on ? { on } : {}) });
  // Puestos: la pescadería (vender) y la tienda de pesca (equipo y carnada)
  put("fish_stall", 14, 2);
  put("tackle_stall", 17, 2);
  // Quien atiende cada puesto (detrás) y Marina, la pescadora que da misiones
  put("npc_pescadero", 15, 1);
  put("npc_anzuelo", 18, 1);
  put("npc_marina", 20, 4);
  put("crate", 19, 2);
  put("barrel", 12, 2);
  put("barrel", 12, 3);
  // Faroles junto a los muelles y en sus puntas
  put("lamp_post", 18, 3, 0, true);
  put("lamp_post", 11, 13, 0, true);
  put("lamp_post", 13, 18, 0, true);
  put("lamp_post", 3, 20, 0, true);
  put("lifebuoy", 25, 4);
  // Piedra de viaje (mundo abierto)
  put("wd_stone", 4, 2, 0, true);
  STONE_SPAWN[MUELLE_ROOM] = [4, 3];
  // Lanchas amarradas
  put("boat", 14, 15, 1);
  put("boat", 21, 6);
  // Fogata con bancas
  put("campfire", 8, 8, 0, true);
  put("bench", 7, 6, 0);
  put("bench", 10, 7, 3);
  // Playa: sombrillas, toallas y bancas mirando al mar
  put("umbrella", 7, 12);
  put("towel", 8, 12);
  put("umbrella", 16, 7);
  put("towel", 15, 7);
  put("umbrella", 3, 16);
  put("towel", 4, 16);
  put("bench", 15, 9, 0);
  // Árboles, arbustos, rocas y flores en el pasto
  for (const [id, x, y] of [
    ["tree", 0, 2],
    ["pine", 2, 0],
    ["tree", 6, 1],
    ["pine", 9, 0],
    ["pine", 1, 6],
    ["tree", 0, 9],
    ["tree", 3, 8],
    ["tree", 7, 3],
    ["pine", 1, 11],
    ["bush", 5, 0],
    ["bush", 8, 2],
    ["bush", 0, 6],
    ["bush", 2, 5],
    ["rock", 3, 0],
    ["rock", 10, 3],
    ["flowers", 1, 3],
    ["flowers", 4, 6],
    ["flowers", 6, 2],
    ["flowers", 0, 8],
    ["palm", 11, 2],
    ["palm", 20, 1],
    ["palm", 13, 8],
    ["palm", 6, 14],
    ["palm", 1, 15],
    ["palm", 22, 0],
    ["rock", 9, 14],
  ] as Array<[string, number, number]>)
    put(id, x, y);
  const tiles: Record<string, string> = {};
  for (let x = 0; x < MW; x++)
    for (let y = 0; y < MD; y++) {
      const k = `${x},${y}`;
      if (DOCK.has(k)) tiles[k] = "floor_dock";
      else if (isSea(x, y)) tiles[k] = "floor_water";
      else if (isGrass(x, y) && !PATH.has(k)) tiles[k] = "floor_grass";
    }
  return {
    owner: MUELLE_ROOM,
    ownerName: "Zedria Online",
    name: "🎣 Muelle",
    floor: "floor_sand",
    wall: "wall_harbor",
    locked: false,
    items,
    w: MW,
    d: MD,
    zone: "muelle",
    tiles,
    noWalk: WATER,
    outdoor: true,
    door: { x: 3, y: 3 },
    world: MUELLE_ROOM,
    exits: [{ x: 12, y: 0, w: 3, d: 1, to: PLAZA, at: [30, 57], label: "Zedria", kind: "edge", dir: 2 }],
    nextUid: items.length + 1,
  };
}

// ════════════════════ entrada de la mina ════════════════════
// Una cueva con la bajada a la mina, el elevador, la herrería (fundir, abrir
// geodas, mejorar el pico, vender) y el gremio de aventureros (armas y metas).

const EW = 16;
const ED = 14;
function mina(): Room {
  const items: Placed[] = [];
  const put = (id: string, x: number, y: number, r: Rot = 0, on?: boolean) => items.push({ uid: items.length + 1, id, x, y, r, ...(on ? { on } : {}) });
  put("mn_entrance", 7, 1);
  put("mn_elevator", 10, 2, 0, true);
  put("mn_smith", 2, 4);
  put("mn_furnace", 1, 6, 1, true);
  put("mn_anvil", 3, 6);
  put("mn_guild", 12, 4);
  put("mn_rack", 14, 6, 3);
  put("mn_cart", 5, 2);
  put("mn_cart", 4, 3, 1);
  for (const [x, y] of [
    [1, 1],
    [6, 1],
    [11, 1],
    [14, 1],
    [1, 10],
    [14, 10],
  ])
    put("mn_torch", x, y, 0, true);
  put("barrel", 1, 11);
  put("barrel", 2, 12);
  put("crate", 13, 12);
  put("mn_crystal", 14, 12, 0, true);
  put("mn_mushroom", 1, 8, 0, true);
  put("bench", 7, 8, 0);
  const tiles: Record<string, string> = {};
  const noWalk: string[] = [];
  for (let x = 0; x < EW; x++)
    for (let y = 0; y < ED; y++) {
      const k = `${x},${y}`;
      if (x === 0 || y === 0 || x === EW - 1 || y === ED - 1) {
        tiles[k] = "mn_wall_t";
        noWalk.push(k);
      } else if (((x * 7 + y * 13) % 5) === 0) tiles[k] = "floor_cave2";
    }
  return {
    owner: MINA_ROOM,
    ownerName: "Zedria Online",
    name: "⛏️ Mina",
    floor: "floor_cave",
    wall: "wall_harbor",
    locked: false,
    items,
    w: EW,
    d: ED,
    zone: "mina",
    tiles,
    noWalk,
    cave: "entrada",
    door: { x: 7, y: 11 },
    exits: [{ x: 7, y: 11, to: "@montes", at: MONTES_CAVE, label: "Salir a los Montes", kind: "door" }],
    nextUid: items.length + 1,
  };
}

// ════════════════════ karaoke ════════════════════
// Taberna medieval: tarima del bardo con su tapiz (donde se ven los videos de
// YouTube), losas rúnicas que brillan con la música, la barra y mesas. Chat de voz.

const KW = 16;
const KD = 14;
/** Escenario (madera) y pista de baile */
export const KR_STAGE = { x0: 2, x1: 13, y0: 1, y1: 3 };
export const KR_DANCE = { x0: 5, x1: 10, y0: 5, y1: 8 };
function karaoke(): Room {
  const items: Placed[] = [];
  const put = (id: string, x: number, y: number, r: Rot = 0, on?: boolean) => items.push({ uid: items.length + 1, id, x, y, r, ...(on ? { on } : {}) });
  // Tarima del bardo (al fondo): tapiz, tambores, candelabros y atriles
  put("kr_screen", 5, 0);
  put("kr_speaker", 3, 0);
  put("kr_speaker", 12, 0);
  put("kr_spot", 2, 0, 0, true);
  put("kr_spot", 13, 0, 0, true);
  put("kr_mic", 6, 2);
  put("kr_mic", 9, 2);
  put("tv_barrel", 0, 0);
  put("tv_crate", 1, 0);
  put("tv_kegs", 14, 0);
  put("tv_barrel", 15, 0);
  put("tv_crate", 15, 1);
  // La barra (pared de la izquierda): repisas, barra, barril con llave y banquitos
  put("kr_jukebox", 0, 2);
  put("tv_cupboard", 0, 3);
  put("tv_barrel", 0, 4);
  put("tv_shelf", 0, 5, 1);
  put("tv_shelf", 0, 7, 1);
  put("tv_kegs", 0, 9);
  put("tv_barrel_tap", 0, 10, 1);
  put("tv_bar", 2, 5, 1);
  // Gunnar atiende la barra
  put("npc_gunnar", 1, 6);
  put("tv_bar", 2, 8, 1);
  for (const y of [5, 7, 9]) put("tv_stool", 3, y);
  // Mesas redondas a la derecha
  put("tv_table", 12, 5);
  put("tv_stool", 14, 5);
  put("tv_stool", 14, 6);
  put("tv_stool", 12, 7);
  put("tv_table", 12, 9);
  put("tv_stool", 14, 9);
  put("tv_stool", 14, 10);
  put("tv_stool", 11, 10);
  // Bancas frente a la pista y gabinetes junto a la entrada
  put("tv_bench", 6, 10);
  put("tv_bench", 9, 10);
  put("kr_sofa", 4, 12, 2);
  put("kr_table", 5, 11);
  put("kr_sofa", 10, 12, 2);
  put("kr_table", 10, 11);
  put("kr_sign", 13, 12, 0, true);
  put("kr_jukebox", 15, 8);
  put("kr_spot", 15, 4, 0, true);
  put("kr_spot", 1, 12, 0, true);
  // Magia: pociones, velas que flotan y la bola de cristal de la adivina
  put("tv_potions", 4, 0, 0, true);
  put("tv_potions", 11, 0, 0, true);
  put("tv_candles", 13, 7, 0, true);
  put("tv_candles", 4, 9, 0, true);
  put("tv_crystal_ball", 15, 11, 0, true);
  const tiles: Record<string, string> = {};
  for (let x = KR_STAGE.x0; x <= KR_STAGE.x1; x++) for (let y = KR_STAGE.y0; y <= KR_STAGE.y1; y++) tiles[`${x},${y}`] = "floor_kr_stage";
  for (let x = KR_DANCE.x0; x <= KR_DANCE.x1; x++) for (let y = KR_DANCE.y0; y <= KR_DANCE.y1; y++) tiles[`${x},${y}`] = "floor_kr_dance";
  return {
    owner: KARAOKE_ROOM,
    ownerName: "Zedria Online",
    name: "🍺 Taberna del Bardo",
    floor: "floor_kr_carpet",
    wall: "wall_karaoke",
    locked: false,
    items,
    w: KW,
    d: KD,
    zone: "karaoke",
    tiles,
    door: { x: 8, y: 12 },
    exits: [{ x: 8, y: 12, to: PLAZA, at: PLAZA_DOORS.karaoke, label: "Salir a Zedria", kind: "door" }],
    nextUid: items.length + 1,
  };
}

export const ZONES: Record<string, () => Room> = { [CASINO_ROOM]: casino, [MUELLE_ROOM]: muelle, [MINA_ROOM]: mina, [KARAOKE_ROOM]: karaoke, ...WORLD_ROOMS };
export const ZONE_LIST = [
  { id: CASINO_ROOM, name: "🎲 Casa de Juegos", desc: "Ruleta española, blackjack y tragamonedas" },
  { id: MUELLE_ROOM, name: "🎣 Muelle", desc: "Pesca, vende tus peces y mejora tu equipo" },
  { id: MINA_ROOM, name: "⛏️ Mina", desc: "120 pisos de rocas, gemas y monstruos" },
  { id: KARAOKE_ROOM, name: "🍺 Taberna del Bardo", desc: "El tapiz del bardo, la cola de canciones, la barra y chat de voz" },
  ...WORLD.filter((z) => z.id !== MUELLE_ROOM).map((z) => ({ id: z.id, name: `${z.emoji} ${z.name}`, desc: z.desc })),
  ...CAVES,
];
export const isZone = (owner: string | null | undefined): boolean => !!owner && owner in ZONES;
/** Cuántas personas caben en una zona */
export const ZONE_CAP = 100;

// ════════════════════ zonas acomodadas por los administradores ════════════════════

/** Cómo dejaron acomodada una zona los administradores (se guarda; si no hay, la de fábrica) */
export interface ZoneLayout {
  items: Placed[];
  nextUid: number;
  at: number;
  by: string;
  /** Terreno que pintaron encima del de fábrica («x,y» → piso; «» = el piso base) */
  tiles?: Record<string, string>;
  /** Ya trae la magia de Zedria (versión): si no, se le agrega una vez */
  magic?: number;
  /** Relieve que dejaron (si no, el de fábrica): niveles, escaleras y su estilo */
  terrain?: Terrain;
  /** Puertas que corrieron a lo largo del frente de su edificio (uid → columna) */
  doors?: Record<string, number>;
  /** Versión de la zona de fábrica con la que se acomodó (si la zona se rehízo, lo viejo ya no aplica) */
  rev?: number;
}

/** Zonas que se rehicieron (más grandes, con lugares nuevos): lo acomodado antes ya no cuadra */
export const ZONE_REV: Record<string, number> = { "@llanuras": 2, "@desierto": 2, "@picos": 2, "@pantano": 2 };

/** El relieve de una zona */
export interface Terrain {
  heights: Record<string, number>;
  ramps: Record<string, number>;
  rampStyle?: Record<string, string>;
}

export function terrainOf(r: Pick<Room, "heights" | "ramps" | "rampStyle">): Terrain {
  return { heights: { ...(r.heights ?? {}) }, ramps: { ...(r.ramps ?? {}) }, rampStyle: { ...(r.rampStyle ?? {}) } };
}

/** ¿Cambiaron el relieve respecto al de fábrica? */
export function terrainChanged(base: Room, cur: Room): boolean {
  const same = (a: Record<string, unknown> = {}, b: Record<string, unknown> = {}) => {
    const ka = Object.keys(a);
    return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
  };
  return !same(base.heights, cur.heights) || !same(base.ramps, cur.ramps) || !same(base.rampStyle, cur.rampStyle);
}

/** El relieve guardado (validado) en lugar del de fábrica */
export function applyTerrain(base: Room, t: Terrain | undefined): Pick<Room, "heights" | "ramps" | "rampStyle"> {
  if (!t || typeof t !== "object") return { heights: base.heights, ramps: base.ramps, rampStyle: base.rampStyle };
  const heights: Record<string, number> = {};
  const ramps: Record<string, number> = {};
  const rampStyle: Record<string, string> = {};
  for (const [k, v] of Object.entries(t.heights ?? {})) if (/^\d+,\d+$/.test(k) && Number.isInteger(v) && v >= 1 && v <= MAX_LEVEL) heights[k] = v;
  for (const [k, v] of Object.entries(t.ramps ?? {})) if (/^\d+,\d+$/.test(k) && Number.isInteger(v) && v >= 0 && v <= 3) ramps[k] = v;
  for (const [k, v] of Object.entries(t.rampStyle ?? {})) if (k in ramps && typeof v === "string" && STAIR_IDS.has(v.split("~")[0])) rampStyle[k] = v;
  return { heights, ramps, rampStyle };
}

/** Versión de las piezas mágicas que se agregan a las zonas ya acomodadas */
export const MAGIC_V = 3;
/** Lo que se agregó en cada versión (1: la magia de Zedria · 2: la gente del pueblo · 3: el mercado nuevo) */
const MERGE: Array<[number, RegExp]> = [
  [1, /^(wd_mage_tower|wd_crystal|wd_runestone|wd_magic_lamp|wd_cauldron|wd_portal|wd_fairy_ring|tv_potions|tv_crystal_ball|tv_candles)$/],
  [2, /^npc_/],
  [3, /^wd_stall_flowers$/],
];

/**
 * Zonas que los administradores ya habían acomodado: se les agregan (una vez)
 * las piezas mágicas de fábrica que quepan sin encimarse con nada.
 */
export function mergeMagic(base: Room, items: Placed[], lay: ZoneLayout | undefined): Placed[] {
  if (!lay || (lay.magic ?? 0) >= MAGIC_V) return items;
  const want = (id: string) => MERGE.some(([v, re]) => v > (lay.magic ?? 0) && re.test(id));
  // v3: el mercado de la plaza cambia cada puesto (donde sigan los de antes) por el que va ahí
  if ((lay.magic ?? 0) < 3 && base.owner === PLAZA) {
    items = items.map((it) => {
      const k = MARKET_OLD.findIndex(([id, x, y]) => it.id === id && it.x === x && it.y === y);
      if (it.id === "npc_greta" && it.x === 42 && it.y === 36 && !items.some((o) => o.x === 43 && o.y === 37)) return { ...it, x: 43, y: 37 };
      return k >= 0 ? { ...it, id: MARKET_STALLS[k][0], r: 0 } : it;
    });
  }
  const used = new Set<string>();
  for (const it of items) {
    const def = furniDef(it.id);
    if (def) for (const [x, y] of footprint(def, it.x, it.y, it.r)) used.add(`${x},${y}`);
  }
  const blocked = new Set(base.noWalk ?? []);
  for (const e of base.exits ?? []) for (let i = -1; i <= (e.w ?? 1); i++) for (let j = -1; j <= (e.d ?? 1); j++) blocked.add(`${e.x + i},${e.y + j}`);
  let uid = items.reduce((m, i) => Math.max(m, i.uid), 0);
  const out = [...items];
  for (const it of base.items) {
    if (!want(it.id) || items.some((i) => i.id === it.id && i.x === it.x && i.y === it.y)) continue;
    const def = furniDef(it.id);
    if (!def) continue;
    const foot = footprint(def, it.x, it.y, it.r);
    if (foot.some(([x, y]) => used.has(`${x},${y}`) || blocked.has(`${x},${y}`))) continue;
    for (const [x, y] of foot) used.add(`${x},${y}`);
    out.push({ ...it, uid: ++uid });
  }
  return out;
}

// ════════════════════ terreno de las zonas (lo pintan los administradores) ════════════════════
/** Pisos del mundo que no están en la tienda (biomas, estanques…) */
export const EXTRA_TILES = ["floor_pond", "floor_pondh", "floor_pondj", "floor_ponds", "floor_ruins", "floor_jungle", "floor_myco", "floor_swamp", "floor_crys", "floor_abyss", "floor_ice", "floor_lava", "floor_magma", "floor_pit"];
/** Pisos que no se pueden pisar (agua, lava, abismo) */
export const WATER_TILES = new Set(["floor_water", "floor_pond", "floor_pondh", "floor_pondj", "floor_ponds", "floor_lava", "floor_magma", "floor_pit"]);

/** Lo pintado encima del terreno de fábrica (y qué casillas quedan sin pisar) */
export function applyTiles(base: Room, diff: Record<string, string> | undefined): Pick<Room, "tiles" | "noWalk"> {
  if (!diff || !Object.keys(diff).length) return { tiles: base.tiles, noWalk: base.noWalk };
  const tiles = { ...(base.tiles ?? {}) };
  for (const [k, v] of Object.entries(diff)) {
    if (v) tiles[k] = v;
    else delete tiles[k];
  }
  const changed = new Set(Object.keys(diff));
  // Lo que no se tocó sigue igual; lo pintado de agua (o lava) ya no se pisa
  const noWalk = new Set((base.noWalk ?? []).filter((k) => !changed.has(k)));
  for (const k of changed) if (WATER_TILES.has((tiles[k] ?? base.floor).split("#")[0])) noWalk.add(k);
  return { tiles, noWalk: [...noWalk] };
}

/** Lo que cambió el terreno respecto al de fábrica */
export function tilesDiff(base: Room, cur: Room): Record<string, string> {
  const out: Record<string, string> = {};
  const a = base.tiles ?? {};
  const b = cur.tiles ?? {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if ((a[k] ?? "") !== (b[k] ?? "")) out[k] = b[k] ?? "";
  return out;
}

/**
 * Piezas del mundo abierto que no se quitan: tienen una puerta, son la piedra de
 * viaje o la fuente. Los administradores sí las pueden mover (su puerta va con ellas).
 */
export const WORLD_FIXED = /^(wd_casino|wd_karaoke|wd_cave|wd_gate|wd_dungeon|wd_stone|wd_fountain)$/;

/**
 * Piezas que no se quitan (son los uid de la zona de fábrica): las del mundo
 * abierto de arriba y, en el casino, las mesas y los banquitos del blackjack.
 */
export function zoneLocked(owner: string): Set<number> {
  const out = new Set<number>();
  // Mundo abierto: edificios con puerta, piedra de viaje y fuente
  if (owner in ZONES && owner !== CASINO_ROOM) for (const it of ZONES[owner]().items) if (WORLD_FIXED.test(it.id)) out.add(it.uid);
  if (owner !== CASINO_ROOM) return out;
  for (const it of zonePinned(owner)) out.add(it);
  return out;
}

/**
 * Piezas que además no se mueven: el juego usa su lugar exacto (las mesas del
 * casino y los banquitos del blackjack).
 */
export function zonePinned(owner: string): Set<number> {
  const out = new Set<number>();
  if (owner !== CASINO_ROOM) return out;
  for (const it of casino().items) {
    if (it.id === "roulette_table" || it.id === "bj_table") out.add(it.uid);
    else if (it.id === "casino_stool" && BJ_STOOLS.some(([x, y]) => x === it.x && y === it.y)) out.add(it.uid);
  }
  return out;
}

/** La zona de fábrica con lo que acomodaron los administradores encima */
export function zoneRoom(owner: string, lay: ZoneLayout | undefined, known: (id: string) => boolean): Room {
  const base = ZONES[owner]();
  if (!lay || !Array.isArray(lay.items)) return base;
  if ((ZONE_REV[owner] ?? 0) > (lay.rev ?? 0)) return base;
  Object.assign(base, applyTiles(base, lay.tiles));
  if (lay.terrain) Object.assign(base, applyTerrain(base, lay.terrain));
  const locked = zoneLocked(owner);
  const pinned = zonePinned(owner);
  const [RW, RD] = roomSize(base);
  const items: Placed[] = [];
  const seen = new Set<number>();
  const roads = NEW_ROADS[owner] ?? [];
  const onRoad = (it: Placed) => {
    const def = furniDef(it.id);
    if (!def || !roads.length) return false;
    return footprint(def, it.x, it.y, (it.r ?? 0) as Rot).some(([x, y]) => roads.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1));
  };
  for (const it of lay.items) {
    if (!it || !known(it.id) || locked.has(it.uid) || seen.has(it.uid)) continue;
    // (lo que el generador pone sobre el camino sí se queda: solo se quitan las cosas guardadas que lo tapan)
    if (onRoad(it) && !base.items.some((b) => b.uid === it.uid && b.x === it.x && b.y === it.y)) continue;
    seen.add(it.uid);
    items.push({ ...it });
  }
  // Las piezas fijas siempre están: donde las dejaron los administradores (si las
  // movieron y sigue siendo la misma pieza) o en su lugar de fábrica
  for (const it of base.items) {
    if (!locked.has(it.uid)) continue;
    const moved = pinned.has(it.uid) ? undefined : lay.items.find((m) => m && m.uid === it.uid && m.id === it.id);
    const ok = moved && Number.isInteger(moved.x) && Number.isInteger(moved.y) && moved.x >= 0 && moved.y >= 0 && moved.x < RW && moved.y < RD;
    items.push(ok ? { ...it, x: moved!.x, y: moved!.y } : { ...it });
  }
  const all = mergeMagic(base, items, lay);
  const top = all.reduce((m, i) => Math.max(m, i.uid), 0);
  // Las puertas van pegadas a su edificio, donde haya quedado
  return { ...base, items: all, exits: relinkExits(shiftDoors(base.exits, lay.doors), all), nextUid: Math.max(top + 1, Number(lay.nextUid) || 0, base.nextUid) };
}

/** ¿Cabe ahí? (en una zona: dentro, sin tapar la entrada ni encimarse con otra cosa) */
export function zoneFitError(r: Room, id: string, x: number, y: number, rr: Rot, self = -1): string | null {
  const def = furniDef(id);
  if (!def) return "Ese mueble no existe";
  if (!Number.isInteger(x) || !Number.isInteger(y)) return "Lugar inválido";
  const [RW, RD] = roomSize(r);
  const door = doorOf(r);
  const tiles = footprint(def, x, y, rr);
  for (const [tx, ty] of tiles) {
    if (tx < 0 || ty < 0 || tx >= RW || ty >= RD) return "Se sale de la zona";
    if (!def.rug && tx === door.x && ty === door.y) return "No tapes la entrada";
    // (la puerta del mismo edificio que se está moviendo no cuenta: se va con él)
    const others = (r.exits ?? []).filter((e) => self < 0 || e.link?.uid !== self);
    if (!def.rug && others.some((e) => tx >= e.x && ty >= e.y && tx < e.x + (e.w ?? 1) && ty < e.y + (e.d ?? 1))) return "No tapes una salida";
    // ni la casilla de enfrente de una puerta (ahí aparece quien sale del local)
    if (!def.rug && others.some((e) => e.kind === "door" && (e.back ? e.back[0] === tx && e.back[1] === ty : e.x === tx && e.y + (e.d ?? 1) === ty))) return "No tapes la entrada de un local";
  }
  const key = new Set(tiles.map(([a, b]) => `${a},${b}`));
  for (const p of r.items) {
    if (p.uid === self) continue;
    const pd = furniDef(p.id);
    if (!pd || !!pd.rug !== !!def.rug) continue;
    if (footprint(pd, p.x, p.y, p.r).some(([a, b]) => key.has(`${a},${b}`))) return "Ya hay algo ahí";
  }
  return null;
}
