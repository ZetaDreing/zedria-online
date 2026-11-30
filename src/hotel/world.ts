// El mundo abierto: el pueblo medieval de Zedria y las tierras de aventura a su
// alrededor, conectadas caminando (orillas del mapa) y con edificios cuya puerta
// lleva a un interior (casa de juegos, taberna, mina, la casa de cada quien…).
//
//   [Bosque Susurrante]—[Montes de la Mina]—[Ruinas de Tharn]
//            |                  |                   |
//   [Valle de las Granjas]——[Zedria]——[Barrio de los Hogares: calle 1 — calle 2 — …]
//                               |
//                           [Puerto]
//
// Cada jugador tiene su casa en el Barrio de los Hogares (con su nombre en la
// puerta). Cuando llega alguien nuevo se le da la siguiente casa; al llenarse una
// calle se abre otra más al este. Las zonas las arma el código: no se guardan.

import type { Exit, Placed, Room, Rot } from "./model";
import { RAMP_DIRS, footprint, furniDef, stepOk } from "./model";
import { BIOMES, type Biome } from "./mining";

export const PLAZA = "@plaza";
/** El mercado de la plaza: cada puesto según lo que vende */
export const MARKET_STALLS: Array<[string, number, number]> = [
  ["wd_stall_c", 38, 37],
  ["wd_stall_d", 41, 37],
  ["wd_stall_a", 44, 37],
  ["wd_stall_b", 38, 41],
  ["wd_stall_potion", 41, 41],
  ["wd_stall_arms", 44, 41],
];
/** Cómo estaba el mercado antes (para cambiar los puestos en una plaza ya acomodada) */
export const MARKET_OLD: Array<[string, number, number]> = [
  ["wd_stall_a", 38, 37],
  ["wd_stall_b", 41, 37],
  ["fish_stall", 44, 37],
  ["seed_stall", 38, 41],
  ["wd_stall_a", 41, 41],
  ["tackle_stall", 44, 41],
];
export const MONTES = "@montes";
export const VALLE = "@valle";
export const BARRIO = "@barrio";
export const BOSQUE = "@bosque";
export const RUINAS = "@ruinas";
export const LLANURAS = "@llanuras";
export const DESIERTO = "@desierto";
export const PICOS = "@picos";
export const PANTANO = "@pantano";
export const COLINAS = "@colinas";
export const COSTA = "@costa";
// Cuevas escondidas (se entra por una puerta en su zona; tienen sus propios monstruos)
export const CRIPTA = "@cripta";
export const GRUTA = "@gruta";
export const CUEVA_COSTA = "@cueva_costa";
export const THARN = "@tharn";
/** De qué zona es cada cueva (su entrada está ahí) */
export const CAVE_PARENT: Record<string, string> = { [CRIPTA]: DESIERTO, [GRUTA]: PICOS, [CUEVA_COSTA]: COSTA, [THARN]: RUINAS };
// (se repiten aquí para no importar zonas: el muelle, el casino, el karaoke y la mina)
const MUELLE = "@muelle";
const CASINO = "@casino";
const KARAOKE = "@karaoke";
const MINA = "@mina";

export const TOWN = "Zedria";

// ════════════════════ calles del barrio (crecen solas) ════════════════════
/** Casas por calle */
export const LOTS_PER_STREET = 12;
const LOT_X = [4, 10, 16, 31, 37, 43];
const LOT_Y = [17, 31];
export const streetId = (k: number): string => (k <= 1 ? BARRIO : `${BARRIO}:${k}`);
/** Número de calle de un lugar (0 si no es una calle del barrio) */
export function streetOf(owner: string | null | undefined): number {
  if (!owner) return 0;
  if (owner === BARRIO) return 1;
  const m = /^@barrio:(\d+)$/.exec(owner);
  return m ? Math.max(1, Number(m[1])) : 0;
}
/** La casa número «lot» (0, 1, 2…): en qué calle está y su puerta */
export function lotSpot(lot: number): { street: string; x: number; y: number; door: [number, number]; front: [number, number] } {
  const k = Math.floor(lot / LOTS_PER_STREET) + 1;
  const slot = lot % LOTS_PER_STREET;
  const x = LOT_X[slot % 6];
  const y = LOT_Y[Math.floor(slot / 6)];
  return { street: streetId(k), x, y, door: [x + 2, y + 4], front: [x + 2, y + 5] };
}

export interface WorldZone {
  id: string;
  name: string;
  emoji: string;
  desc: string;
  /** Lugar en el mapa del mundo (columna, renglón) */
  at: [number, number];
  /** Lo que hay (para el mapa) */
  inside: string[];
}
export const WORLD: WorldZone[] = [
  { id: PICOS, name: "Picos Helados", emoji: "🏔️", desc: "Nieve, un lago congelado y cristales de hielo", at: [3, 0], inside: ["❄️ El Glaciar del Coloso", "⚔️ Arena del jefe de mundo"] },
  { id: PANTANO, name: "Pantano Brumoso", emoji: "🐸", desc: "Agua turbia, juncos, pasarelas y hongos que brillan", at: [-1, 0], inside: ["🌿 La choza de la bruja", "⚔️ Arena del jefe de mundo"] },
  { id: LLANURAS, name: "Llanuras de Ámbar", emoji: "🌻", desc: "Pastizales abiertos, girasoles y un círculo de piedras", at: [0, 2], inside: ["🗿 Círculo de los Gigantes", "⚔️ Arena del jefe de mundo"] },
  { id: DESIERTO, name: "Desierto de Sahrim", emoji: "🏜️", desc: "Dunas, un oasis, mesas de roca y una cripta enterrada", at: [-1, 2], inside: ["🌵 El oasis", "⚔️ Arena del jefe de mundo"] },
  { id: COLINAS, name: "Colinas del Ocaso", emoji: "🌅", desc: "Lomas, un arroyo con puentes, viñedos y una atalaya", at: [-1, 1], inside: ["🗼 La atalaya", "🪦 Un cementerio viejo"] },
  { id: COSTA, name: "Costa de los Naufragios", emoji: "🌊", desc: "Playas, un barco encallado, un faro y una cueva de contrabandistas", at: [0, 3], inside: ["⚓ El naufragio", "🗼 El faro apagado"] },
  { id: BOSQUE, name: "Bosque Susurrante", emoji: "🌲", desc: "Árboles viejos, un río y claros escondidos", at: [0, 0], inside: ["🍄 Hongos y ruinas druidas", "🌉 El puente del río"] },
  { id: MONTES, name: "Montes de la Mina", emoji: "⛰️", desc: "Pinos, un lago y la boca de la mina", at: [1, 0], inside: ["⛏️ Mina: herrería, gremio y 120 pisos"] },
  { id: RUINAS, name: "Ruinas de Tharn", emoji: "🏚️", desc: "Columnas caídas y la puerta de una mazmorra", at: [2, 0], inside: ["🗝️ Catacumbas de Tharn"] },
  { id: VALLE, name: "Valle de las Granjas", emoji: "🌾", desc: "Campos, molino y el portón de tu granja", at: [0, 1], inside: ["🌱 Tu granja", "📋 Granjas de otros"] },
  { id: PLAZA, name: TOWN, emoji: "🏰", desc: "El pueblo: fuente, mercado, Casa de Juegos y Taberna", at: [1, 1], inside: ["🎲 Casa de Juegos (casino)", "🍺 Taberna del Bardo (karaoke)"] },
  { id: BARRIO, name: "Barrio de los Hogares", emoji: "🏘️", desc: "La casa de cada jugador, con su nombre en la puerta", at: [2, 1], inside: ["🏠 Tu casa", "📋 Directorio de casas"] },
  { id: MUELLE, name: "Puerto", emoji: "⚓", desc: "El muelle de pesca y la playa", at: [1, 2], inside: ["🎣 Pesca y tiendas"] },
];
export const WORLD_BY_ID: Record<string, WorldZone> = Object.fromEntries(WORLD.map((z) => [z.id, z]));
/** ¿Es un lugar del mundo abierto (zona al aire libre o calle del barrio)? */
export const isWorldZone = (owner: string | null | undefined): boolean => !!owner && (owner in WORLD_BY_ID || streetOf(owner) > 0);
/** La zona del mapa a la que pertenece (las calles cuentan como el barrio) */
export const worldZoneOf = (owner: string): string => (streetOf(owner) ? BARRIO : CAVE_PARENT[owner] ?? owner);

/** Dónde apareces en cada lugar si no se sabe por dónde entraste */
export const WORLD_SPAWN: Record<string, [number, number]> = {
  [PLAZA]: [30, 36],
  [MONTES]: [25, 44],
  [VALLE]: [21, 13],
  [BARRIO]: [6, 24],
  [MUELLE]: [13, 2],
  [BOSQUE]: [28, 48],
  [RUINAS]: [25, 44],
  [LLANURAS]: [42, 3],
  [DESIERTO]: [80, 36],
  [PICOS]: [3, 24],
  [PANTANO]: [80, 36],
  [COLINAS]: [68, 30],
  [COSTA]: [42, 3],
  [CRIPTA]: [20, 33],
  [GRUTA]: [20, 33],
  [CUEVA_COSTA]: [20, 33],
  [THARN]: [20, 33],
};
/** Jefe de mundo: dónde aparece en cada zona salvaje (el claro de su arena) y qué jefe es */
export const WB_ARENAS: Array<{ zone: string; spot: [number, number]; kinds: string[]; place: string }> = [
  { zone: LLANURAS, spot: [60, 17], kinds: ["boss_golem", "boss_caballero"], place: "el Círculo de los Gigantes (Llanuras de Ámbar)" },
  { zone: DESIERTO, spot: [56, 54], kinds: ["boss_titan", "boss_dragon"], place: "las Ruinas del Sol (Desierto de Sahrim)" },
  { zone: PICOS, spot: [58, 50], kinds: ["boss_coloso", "boss_dragon"], place: "el Glaciar del Coloso (Picos Helados)" },
  { zone: PANTANO, spot: [24, 21], kinds: ["boss_ojo", "boss_caballero"], place: "el Corazón del Pantano (Pantano Brumoso)" },
];
export const spawnOf = (owner: string): [number, number] => WORLD_SPAWN[owner] ?? (streetOf(owner) ? [3, 24] : [1, 1]);
/** Junto a la piedra de viaje de cada zona (a donde llegas viajando) */
export const STONE_SPAWN: Record<string, [number, number]> = {};

// ════════════════════ lugares por descubrir ════════════════════

/**
 * Lugares con nombre de cada zona: se descubren al acercarse (dan Rupias y lo
 * de los secretos y tesoros, un cofre). Los miradores («vista») además destapan
 * el minimapa de toda la zona.
 */
export type PoiKind = "lugar" | "vista" | "secreto" | "cueva" | "tesoro";
export interface Poi {
  id: string;
  zone: string;
  name: string;
  x: number;
  y: number;
  /** A cuántas casillas se descubre */
  r: number;
  kind: PoiKind;
  desc: string;
}
export const POIS: Poi[] = [];
export const POI_BY_ID: Record<string, Poi> = {};
export const POI_KIND: Record<PoiKind, { label: string; emoji: string }> = {
  lugar: { label: "Lugar", emoji: "📍" },
  vista: { label: "Mirador", emoji: "🗺️" },
  secreto: { label: "Secreto", emoji: "🗝️" },
  cueva: { label: "Cueva", emoji: "⛏️" },
  tesoro: { label: "Tesoro", emoji: "💎" },
};
/** Los lugares de una zona (las cuevas cuentan con la zona donde está su entrada) */
export const poisOf = (zone: string): Poi[] => POIS.filter((p) => p.zone === zone || CAVE_PARENT[p.zone] === zone);
/** Zonas del pueblo: siempre se puede viajar a ellas y no tienen niebla */
export const TOWN_ZONES = new Set<string>([PLAZA, BARRIO, MUELLE, VALLE, MONTES]);

// ════════════════════ constructor ════════════════════

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    s ^= s >>> 13;
    return (s >>> 0) / 4294967296;
  };
}

/** Tamaño de las piezas que no son de 1×1 */
const BIG: Record<string, [number, number]> = {
  wd_casino: [6, 5],
  wd_karaoke: [5, 5],
  wd_house_a: [4, 4],
  wd_house_b: [4, 4],
  wd_house_c: [4, 4],
  wd_cave: [5, 3],
  wd_dungeon: [5, 3],
  wd_gate: [3, 1],
  wd_fountain: [3, 3],
  wd_board: [2, 1],
  wd_qboard: [2, 1],
  wd_stall_a: [2, 1],
  wd_stall_b: [2, 1],
  wd_stall_c: [2, 1],
  wd_stall_d: [2, 1],
  wd_stall_potion: [2, 1],
  wd_stall_arms: [2, 1],
  wd_stall_flowers: [2, 1],
  bench: [2, 1],
  dc_bench: [2, 1],
  dc_bench_green: [2, 1],
  dc_bench_white: [2, 1],
  dc_bench_dark: [2, 1],
  dc_bench_royal: [2, 1],
  dc_bench_log: [2, 1],
  dc_bench_stone: [2, 1],
  ex_swing: [2, 1],
  ex_seesaw: [2, 1],
  ex_well: [2, 2],
  ex_gazebo: [3, 3],
  ex_rose_arch: [2, 1],
  ex_trestle: [2, 1],
  ex_food_cart: [2, 1],
  ex_string_lights: [2, 1],
  dc_picnic: [2, 1],
  wd_mage_tower: [3, 3],
  wd_portal: [2, 1],
  fish_stall: [2, 1],
  tackle_stall: [2, 1],
  seed_stall: [2, 1],
  tool_shed: [2, 1],
  farmhouse: [3, 3],
  dc_windmill: [2, 2],
  dc_pond: [2, 2],
  barn_a: [4, 3],
  coop: [3, 2],
};

class Zone {
  items: Placed[] = [];
  /** Lugares con nombre (se registran al armar el cuarto) */
  pois: Array<Omit<Poi, "zone">> = [];
  /** Lugares reservados (círculos): la decoración suelta no los llena */
  spots: Array<[number, number, number]> = [];
  tiles: Record<string, string> = {};
  noWalk = new Set<string>();
  exits: Exit[] = [];
  /** Casillas ocupadas (para no encimar la decoración) */
  used = new Set<string>();
  /** Casillas que se dejan libres (caminos, salidas, frente de puertas) */
  keep = new Set<string>();
  /** Terreno elevado (nivel por casilla) y escaleras */
  heights: Record<string, number> = {};
  ramps: Record<string, number> = {};
  rampStyle: Record<string, string> = {};
  /**
   * Meseta: sube un nivel el terreno de un rectángulo con orillas irregulares (no
   * toca caminos, salidas, agua ni lo que ya está puesto). «level» es el nivel nuevo:
   * solo sube lo que ya está en level − 1 (así se hacen escalones de varios niveles).
   */
  plateau(x0: number, y0: number, x1: number, y1: number, level: number, seed = 1): void {
    const noise = (x: number, y: number) => ((((x * 73856093) ^ (y * 19349663) ^ (seed * 83492791)) >>> 0) % 1000) / 1000;
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const k = this.K(x, y);
        if (!this.inside(x, y) || this.keep.has(k) || this.noWalk.has(k)) continue;
        if ((this.heights[k] ?? 0) !== level - 1) continue;
        // Orilla mordida: cerca del borde del rectángulo, algunas casillas se quedan abajo
        const edge = Math.min(x - x0, x1 - x, y - y0, y1 - y);
        if (edge === 0 && noise(x, y) < 0.45) continue;
        this.heights[k] = level;
      }
  }
  /**
   * Escalera en (x, y) que sube hacia dir (0: −x, 1: −y, 2: +x, 3: +y); deja libre su paso.
   * «long»: ocupa dos casillas (más tendida). «wide»: casillas de ancho (hacia un lado).
   */
  stairs(x: number, y: number, dir: number, style = "piedra", long = false, wide = 1, toLevel = 0): void {
    const [dx, dy] = RAMP_DIRS[dir];
    const [sx, sy] = [dy !== 0 ? 1 : 0, dx !== 0 ? 1 : 0];
    for (let w = 0; w < wide; w++) {
      const bx = x + sx * w;
      const by = y + sy * w;
      const n = long ? 2 : 1;
      const top = this.K(bx + dx * n, by + dy * n);
      // Si justo esa orilla quedó mordida, se rellena con el nivel de más adentro
      if (toLevel) this.heights[top] = toLevel;
      else if (!this.heights[top]) this.heights[top] = this.heights[this.K(bx + dx * (n + 1), by + dy * (n + 1))] || 1;
      const ht = Math.max(0, this.heights[top] - 1);
      // Donde empieza: al nivel de abajo de la escalera
      const below = this.K(bx - dx, by - dy);
      if (ht) this.heights[below] = ht;
      else delete this.heights[below];
      for (let i = 0; i < n; i++) {
        const cx = bx + dx * i;
        const cy = by + dy * i;
        const k = this.K(cx, cy);
        if (ht) this.heights[k] = ht;
        else delete this.heights[k];
        this.ramps[k] = dir;
        this.rampStyle[k] = long ? `${style}~${i ? "b" : "a"}` : style;
        this.keep.add(k);
        this.used.delete(k);
        this.items = this.items.filter((it) => !(it.x === cx && it.y === cy));
      }
      // Donde llega y la casilla de abajo se quedan libres
      this.keep.add(top);
      this.keep.add(this.K(bx - dx, by - dy));
    }
  }
  r: () => number;
  constructor(
    public w: number,
    public d: number,
    seed: number,
  ) {
    this.r = rng(seed);
  }
  K = (x: number, y: number) => `${x},${y}`;
  inside = (x: number, y: number) => x >= 0 && y >= 0 && x < this.w && y < this.d;
  size(id: string, rot: Rot): [number, number] {
    const s = BIG[id] ?? [1, 1];
    return rot % 2 ? [s[1], s[0]] : s;
  }
  free(id: string, x: number, y: number, rot: Rot = 0): boolean {
    const [w, d] = this.size(id, rot);
    for (let i = 0; i < w; i++)
      for (let j = 0; j < d; j++) {
        const k = this.K(x + i, y + j);
        if (!this.inside(x + i, y + j) || this.used.has(k) || this.noWalk.has(k) || this.keep.has(k)) return false;
      }
    return true;
  }
  put(id: string, x: number, y: number, rot: Rot = 0, on?: boolean): Placed {
    const p: Placed = { uid: this.items.length + 1, id, x, y, r: rot, ...(on ? { on } : {}) };
    this.items.push(p);
    const [w, d] = this.size(id, rot);
    for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) this.used.add(this.K(x + i, y + j));
    return p;
  }
  /** El primer lugar de la lista donde quepa */
  firstFit(id: string, spots: Array<[number, number]>, on = true): Placed | null {
    for (const [x, y] of spots) if (this.free(id, x, y)) return this.put(id, x, y, 0, on);
    return null;
  }
  /** Pone algo solo si cabe */
  tryPut(id: string, x: number, y: number, rot: Rot = 0, on?: boolean): boolean {
    if (!this.free(id, x, y, rot)) return false;
    this.put(id, x, y, rot, on);
    return true;
  }
  floor(x: number, y: number, id: string): void {
    if (this.inside(x, y)) this.tiles[this.K(x, y)] = id;
  }
  rect(x0: number, y0: number, x1: number, y1: number, id: string, keep = true): void {
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        this.floor(x, y, id);
        if (keep && this.inside(x, y)) this.keep.add(this.K(x, y));
      }
  }
  /** Camino de ancho «wd» entre puntos (primero en x y luego en y) */
  road(pts: Array<[number, number]>, wd: number, id: string): void {
    const h = Math.floor(wd / 2);
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) this.rect(x, ay - h, x, ay - h + wd - 1, id);
      for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) this.rect(bx - h, y, bx - h + wd - 1, y, id);
    }
  }
  /** Disco de piso (plazas, claros) */
  disc(cx: number, cy: number, rad: number, id: string, keep = true): void {
    for (let x = Math.floor(cx - rad); x <= cx + rad; x++)
      for (let y = Math.floor(cy - rad); y <= cy + rad; y++) if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad) this.rect(x, y, x, y, id, keep);
  }
  /** Agua (no se pisa) */
  water(x: number, y: number, id = "floor_pond"): void {
    if (!this.inside(x, y) || this.keep.has(this.K(x, y))) return;
    this.tiles[this.K(x, y)] = id;
    this.noWalk.add(this.K(x, y));
  }
  /** Salida por una orilla: «side» n/s/e/o, de «a» a «b» sobre esa orilla */
  edge(side: "n" | "s" | "e" | "o", a: number, b: number, to: string, at: [number, number], label: string, floorId: string): void {
    const n = b - a + 1;
    const e: Exit =
      side === "n"
        ? { x: a, y: 0, w: n, d: 1, to, at, label, kind: "edge", dir: 2 }
        : side === "s"
          ? { x: a, y: this.d - 1, w: n, d: 1, to, at, label, kind: "edge", dir: 0 }
          : side === "o"
            ? { x: 0, y: a, w: 1, d: n, to, at, label, kind: "edge", dir: 3 }
            : { x: this.w - 1, y: a, w: 1, d: n, to, at, label, kind: "edge", dir: 1 };
    this.exits.push(e);
    for (let i = 0; i < (e.w ?? 1); i++) for (let j = 0; j < (e.d ?? 1); j++) this.rect(e.x + i, e.y + j, e.x + i, e.y + j, floorId);
  }
  /** Edificio con puerta al frente (+y): la casilla de la puerta lleva a «to» */
  building(id: string, x: number, y: number, door: number, to: string, at: [number, number], label: string, path = "floor_cobble", back = false): Exit {
    const p = this.put(id, x, y, 0, true);
    const [, d] = this.size(id, 0);
    const ex: Exit = {
      x: x + door,
      y: y + d,
      to,
      at,
      label,
      kind: "door",
      ...(back ? { back: [x + door, y + d + 1] as [number, number] } : {}),
      // la puerta va pegada al edificio (si lo mueven, se mueve con él)
      link: { uid: p.uid, dx: door, dy: d, ...(back ? { bdx: door, bdy: d + 1 } : {}) },
    };
    this.exits.push(ex);
    this.rect(x + door, y + d, x + door, y + d + 1, path);
    return ex;
  }
  /** Bosque en la orilla (deja libres las salidas y lo marcado) */
  forest(ids: string[], depth: number, density = 0.8): void {
    for (let x = 0; x < this.w; x++)
      for (let y = 0; y < this.d; y++) {
        const edgeDist = Math.min(x, y, this.w - 1 - x, this.d - 1 - y);
        if (edgeDist >= depth) continue;
        const k = this.K(x, y);
        if (this.keep.has(k) || this.used.has(k) || this.noWalk.has(k)) continue;
        if (this.exits.some((e) => x >= e.x - 2 && y >= e.y - 2 && x < e.x + (e.w ?? 1) + 2 && y < e.y + (e.d ?? 1) + 2)) continue;
        const p = edgeDist === 0 ? 0.95 : density * (1 - edgeDist / (depth + 1)) + 0.1;
        if (this.r() < p) this.put(ids[Math.floor(this.r() * ids.length)], x, y);
      }
  }
  /** Decoración suelta en las casillas libres que cumplan «where» */
  scatter(ids: string[], n: number, where: (x: number, y: number) => boolean = () => true, on = false): void {
    let tries = n * 30;
    while (n > 0 && tries-- > 0) {
      const x = Math.floor(this.r() * this.w);
      const y = Math.floor(this.r() * this.d);
      const id = ids[Math.floor(this.r() * ids.length)];
      if (!where(x, y) || !this.free(id, x, y)) continue;
      this.put(id, x, y, 0, on);
      n--;
    }
  }
  /**
   * Rellena los huecos grandes: donde no hay nada en «rad» casillas a la
   * redonda pone algo (árboles, flores…). Así no quedan llanos vacíos.
   */
  fillGaps(ids: string[], rad = 3, p = 0.55): void {
    const cells: Array<[number, number]> = [];
    for (let x = 0; x < this.w; x++) for (let y = 0; y < this.d; y++) cells.push([x, y]);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(this.r() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    for (const [x, y] of cells) {
      const k = this.K(x, y);
      if (this.used.has(k) || this.keep.has(k) || this.noWalk.has(k)) continue;
      let empty = true;
      for (let dx = -rad; dx <= rad && empty; dx++)
        for (let dy = -rad; dy <= rad; dy++) {
          const kk = this.K(x + dx, y + dy);
          if (this.used.has(kk) || this.keep.has(kk)) {
            empty = false;
            break;
          }
        }
      if (empty && this.r() < p) this.put(ids[Math.floor(this.r() * ids.length)], x, y);
    }
  }
  /** Un lugar por descubrir (y se reserva su alrededor si «res» > 0) */
  poi(id: string, name: string, x: number, y: number, r: number, kind: PoiKind, desc: string, res = r + 1): void {
    this.pois.push({ id, name, x, y, r, kind, desc });
    if (res > 0) this.spots.push([x, y, res]);
  }
  /** Reservar un círculo (que la decoración suelta no lo tape) */
  reserve(x: number, y: number, r: number): void {
    this.spots.push([x, y, r]);
  }
  /** ¿Está fuera de los lugares reservados? (para la decoración suelta) */
  wild = (x: number, y: number): boolean => !this.spots.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) <= r);
  /** Lago con orilla irregular */
  lake(cx: number, cy: number, rx: number, ry: number, id = "floor_pond", seed = 1): void {
    for (let x = Math.floor(cx - rx - 2); x <= cx + rx + 2; x++)
      for (let y = Math.floor(cy - ry - 2); y <= cy + ry + 2; y++) {
        const nz = ((((x * 73856093) ^ (y * 19349663) ^ (seed * 83492791)) >>> 0) % 1000) / 1000;
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 0.85 + nz * 0.3) this.water(x, y, id);
      }
  }
  /** Sendero en línea recta (también en diagonal) entre puntos, de ancho «wd» */
  trail(pts: Array<[number, number]>, wd: number, id: string): void {
    const h = Math.floor(wd / 2);
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1);
      for (let k = 0; k <= n; k++) {
        const x = Math.round(ax + ((bx - ax) * k) / n);
        const y = Math.round(ay + ((by - ay) * k) / n);
        this.rect(x - h, y - h, x - h + wd - 1, y - h + wd - 1, id);
      }
    }
  }
  /** Anillo de cosas (cerca, rocas, setos) con un hueco para entrar (ángulo «gap» en radianes) */
  ring(cx: number, cy: number, rad: number, ids: string[], gap: number, gapW = 0.5, step = 0.9): void {
    const n = Math.ceil((Math.PI * 2 * rad) / step);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      let d = Math.abs(a - gap) % (Math.PI * 2);
      if (d > Math.PI) d = Math.PI * 2 - d;
      if (d < gapW) continue;
      const x = Math.round(cx + Math.cos(a) * rad);
      const y = Math.round(cy + Math.sin(a) * rad);
      const k2 = this.K(x, y);
      if (!this.inside(x, y) || this.used.has(k2) || this.noWalk.has(k2)) continue;
      this.put(ids[k % ids.length], x, y);
    }
  }
  /** Colina: mesetas de 1 o 2 niveles (rectángulos) */
  hill(x0: number, y0: number, x1: number, y1: number, levels: number, seed: number): void {
    this.plateau(x0, y0, x1, y1, 1, seed);
    if (levels >= 2) this.plateau(x0 + 3, y0 + 3, x1 - 3, y1 - 3, 2, seed + 1);
    if (levels >= 3) this.plateau(x0 + 6, y0 + 6, x1 - 6, y1 - 6, 3, seed + 2);
  }
  /** Piedra de viaje (y dónde se aparece al llegar) */
  stone(owner: string, x: number, y: number): void {
    this.put("wd_stone", x, y, 0, true);
    this.rect(x - 1, y + 1, x + 1, y + 2, this.tiles[this.K(x, y + 1)] ?? "floor_flagstone");
    STONE_SPAWN[owner] = [x, y + 1];
  }
  /** Antorchas a lo largo de un camino (cada «step» casillas, a un lado) */
  torches(pts: Array<[number, number]>): void {
    for (const [x, y] of pts) this.tryPut("mn_torch", x, y, 0, true);
  }
  /** Manchas de otro piso (que no parezca un tapete parejo) */
  patchy(id: string, p: number, fx = 0.45, fy = 0.38): void {
    for (let x = 0; x < this.w; x++)
      for (let y = 0; y < this.d; y++) {
        const k = this.K(x, y);
        if (this.tiles[k]) continue;
        const v = Math.sin(x * fx) + Math.cos(y * fy) + Math.sin((x + y) * 0.21);
        if (v > 1.9 - p * 10) this.tiles[k] = id;
      }
  }
  /**
   * Con relieve: abre camino desde la entrada hasta cada escalera (quita los árboles o
   * piedras que lo tapen), para que todos los niveles se puedan alcanzar.
   */
  openStairPaths(sx: number, sy: number): void {
    const ramps = Object.keys(this.ramps);
    if (!ramps.length) return;
    const g = { h: this.heights, ramps: this.ramps };
    const itemAt = new Map<string, Placed>();
    for (const it of this.items) {
      const def = furniDef(it.id);
      if (!def || def.rug) continue;
      for (const [x, y] of footprint(def, it.x, it.y, it.r)) itemAt.set(this.K(x, y), it);
    }
    // Dijkstra sencillo: pisar donde hay algo cuesta mucho (así solo se quita lo necesario)
    const dist = new Map<string, number>([[this.K(sx, sy), 0]]);
    const prev = new Map<string, string>();
    const open: Array<[number, number, number]> = [[0, sx, sy]];
    while (open.length) {
      open.sort((a, b) => a[0] - b[0]);
      const [d, x, y] = open.shift()!;
      if (d > (dist.get(this.K(x, y)) ?? Infinity)) continue;
      for (const [dx, dy] of RAMP_DIRS) {
        const nx = x + dx;
        const ny = y + dy;
        const k = this.K(nx, ny);
        if (!this.inside(nx, ny) || this.noWalk.has(k) || !stepOk(g, x, y, nx, ny)) continue;
        const nd = d + (itemAt.has(k) ? 40 : 1);
        if (nd < (dist.get(k) ?? Infinity)) {
          dist.set(k, nd);
          prev.set(k, this.K(x, y));
          open.push([nd, nx, ny]);
        }
      }
    }
    const drop = new Set<Placed>();
    for (const r of ramps) {
      // También la casilla de arriba de cada escalera
      const [x, y] = r.split(",").map(Number);
      const [dx, dy] = RAMP_DIRS[this.ramps[r]];
      for (const t of [r, this.K(x + dx, y + dy)]) {
        let k: string | undefined = t;
        while (k) {
          const it = itemAt.get(k);
          if (it) drop.add(it);
          k = prev.get(k);
        }
      }
    }
    if (drop.size) this.items = this.items.filter((it) => !drop.has(it));
  }
  room(owner: string, name: string, floorId: string, extra: Partial<Room> = {}): Room {
    for (const p of this.pois)
      if (!POI_BY_ID[p.id]) {
        const full: Poi = { ...p, zone: owner };
        POIS.push(full);
        POI_BY_ID[p.id] = full;
      }
    const sp = spawnOf(owner);
    if (Object.keys(this.ramps).length) this.openStairPaths(sp[0], sp[1]);
    return {
      owner,
      ownerName: TOWN,
      name,
      floor: floorId,
      wall: "wall_harbor",
      locked: false,
      items: this.items,
      w: this.w,
      d: this.d,
      zone: "mundo",
      world: worldZoneOf(owner),
      outdoor: true,
      tiles: this.tiles,
      noWalk: [...this.noWalk],
      exits: this.exits,
      door: { x: sp[0], y: sp[1] },
      nextUid: this.items.length + 1,
      ...(Object.keys(this.heights).length ? { heights: { ...this.heights }, ramps: { ...this.ramps }, rampStyle: { ...this.rampStyle } } : {}),
      ...extra,
    };
  }
}

// ════════════════════ Zedria (el pueblo) ════════════════════
const PW = 60;
const PD = 60;
/** Frente de las puertas de la plaza (a donde regresas al salir de un edificio) */
export const PLAZA_DOORS = { casino: [39, 19] as [number, number], karaoke: [20, 20] as [number, number] };

export function plaza(): Room {
  const z = new Zone(PW, PD, 1201);
  const C = 30;
  z.road(
    [
      [C, 0],
      [C, PD - 1],
    ],
    3,
    "floor_cobble",
  );
  z.road(
    [
      [0, C],
      [PW - 1, C],
    ],
    3,
    "floor_cobble",
  );
  z.disc(C, C, 10.5, "floor_flagstone");
  z.disc(C, C, 4.5, "floor_cobble");
  z.edge("n", C - 2, C + 2, MONTES, [25, 45], "Montes de la Mina", "floor_cobble");
  z.edge("s", C - 2, C + 2, MUELLE, [13, 1], "Puerto", "floor_cobble");
  z.edge("o", C - 2, C + 2, VALLE, [49, 24], "Valle de las Granjas", "floor_cobble");
  z.edge("e", C - 2, C + 2, BARRIO, [2, 24], "Barrio de los Hogares", "floor_cobble");
  z.put("wd_fountain", C - 1, C - 1, 0, true);
  // Casa de Juegos (noreste) y Taberna del Bardo (noroeste)
  z.building("wd_casino", 36, 13, 3, CASINO, [10, 10], "Casa de Juegos");
  z.road(
    [
      [39, 19],
      [39, 24],
    ],
    1,
    "floor_cobble",
  );
  z.building("wd_karaoke", 18, 14, 2, KARAOKE, [8, 11], "Taberna del Bardo");
  z.road(
    [
      [20, 20],
      [20, 24],
    ],
    1,
    "floor_cobble",
  );
  z.stone(PLAZA, 34, 35);
  // La Capitana Ilse y su tablón de misiones, junto a la fuente
  z.put("wd_npc_ilse", 25, 34, 0, true);
  z.put("wd_qboard", 22, 33, 0);
  z.put("wd_sign", C + 2, 18, 0);
  z.put("wd_sign", C - 3, 42, 0);
  z.put("wd_sign", 18, C + 2, 0);
  z.put("wd_sign", 42, C - 3, 0);
  // Mercado (sureste)
  // (cada quien detrás de su puesto: Tomás en su carreta, Greta en su pabellón)
  for (const [id, x, y] of MARKET_STALLS) z.put(id, x, y);
  z.tryPut("wd_stall_flowers", 47, 41);
  // Gente del pueblo: el mercader y la sastre detrás de sus puestos; el explorador junto a la piedra
  z.tryPut("npc_tomas", 39, 36);
  z.tryPut("npc_greta", 43, 37); // (junto a su pabellón: detrás no se ve)
  {
    // (lo más cerca posible de la piedra de viaje)
    const spots: Array<[number, number]> = [];
    for (let r = 2; r <= 6; r++) for (let dx = -r; dx <= r; dx++) for (const dy of [-r, r]) spots.push([34 + dx, 35 + dy], [34 + dy, 35 + dx]);
    z.firstFit("npc_aldric", spots);
  }
  z.rect(37, 39, 47, 39, "floor_cobble");
  for (const [x, y] of [
    [37, 36],
    [47, 36],
    [47, 43],
  ])
    z.tryPut("barrel", x, y);
  z.tryPut("dc_crates", 37, 43);
  z.tryPut("dc_haybale", 48, 40);
  // Bancas y antorchas alrededor de la plaza
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + 0.26;
    const x = Math.round(C + Math.cos(a) * 9);
    const y = Math.round(C + Math.sin(a) * 9);
    if (k % 2) z.tryPut("mn_torch", x, y, 0, true);
    else z.tryPut("dc_bench", x, y, 0);
  }
  for (let t = 4; t < 60; t += 7) {
    if (Math.abs(t - C) < 12) continue;
    z.tryPut("mn_torch", C + 2, t, 0, true);
    z.tryPut("mn_torch", t, C - 2, 0, true);
  }
  // Casas de los vecinos de Zedria (no se entra: las de los jugadores están en el barrio)
  const kinds = ["wd_house_a", "wd_house_b", "wd_house_c"];
  let hk = 0;
  for (const [x, y] of [
    [6, 6],
    [12, 6],
    [6, 14],
    [11, 21],
    [46, 5],
    [52, 12],
    [46, 21],
    [6, 36],
    [12, 36],
    [6, 44],
    [13, 47],
    [21, 47],
    [50, 46],
    [39, 49],
  ] as Array<[number, number]>) {
    if (!z.free("wd_house_a", x, y) || !z.free("wd_house_a", x, y + 1)) continue;
    z.put(kinds[hk++ % 3], x, y, 0, hk % 2 === 0);
    z.rect(x + 2, y + 4, x + 2, y + 5, "floor_cobble");
    z.tryPut(hk % 2 ? "dc_barrel" : "dc_flowerpot", x, y + 4);
  }
  // Muralla de piedra alrededor del pueblo (con puertas en los caminos)
  for (let x = 0; x < PW; x++)
    for (let y = 0; y < PD; y++) {
      const e = Math.min(x, y, PW - 1 - x, PD - 1 - y);
      if (e === 2) z.tryPut("fence_stone", x, y);
    }
  for (const [x, y] of [
    [C - 3, 2],
    [C + 3, 2],
    [C - 3, PD - 3],
    [C + 3, PD - 3],
    [2, C - 3],
    [2, C + 3],
    [PW - 3, C - 3],
    [PW - 3, C + 3],
  ] as Array<[number, number]>)
    z.tryPut("mn_torch", x, y, 0, true);
  // Magia de Zedria: la torre del mago, cristales junto a la fuente, faroles de
  // llama azul en los caminos, piedras rúnicas en las puertas y un caldero en el mercado
  const tw = z.firstFit("wd_mage_tower", [
    [23, 5],
    [34, 4],
    [24, 50],
    [50, 27],
    [8, 26],
  ]);
  if (tw) {
    z.rect(tw.x + 1, tw.y + 3, tw.x + 1, tw.y + 4, "floor_cobble");
    z.firstFit("npc_merlina", [
      [tw.x + 2, tw.y + 4],
      [tw.x, tw.y + 4],
      [tw.x + 3, tw.y + 3],
    ]);
  }
  // (la plaza es «para caminar»: se ponen a mano, sin tapar caminos ni a nadie)
  for (const [x, y] of [
    [25, 25],
    [35, 25],
    [24, 36],
    [36, 34],
  ] as Array<[number, number]>)
    if (!z.used.has(z.K(x, y))) z.put("wd_crystal", x, y, 0, true);
  for (let t = 7; t < 60; t += 7) {
    if (Math.abs(t - C) < 12) continue;
    z.tryPut("wd_magic_lamp", C - 2, t, 0, true);
    z.tryPut("wd_magic_lamp", t, C + 2, 0, true);
  }
  for (const [x, y] of [
    [C - 4, 4],
    [C + 4, 4],
    [C - 4, PD - 5],
    [C + 4, PD - 5],
    [4, C - 4],
    [4, C + 4],
    [PW - 5, C - 4],
    [PW - 5, C + 4],
  ] as Array<[number, number]>)
    z.tryPut("wd_runestone", x, y, 0, true);
  z.firstFit("wd_cauldron", [
    [36, 44],
    [35, 40],
    [48, 38],
  ]);
  z.scatter(["wd_fairy_ring"], 3, (x, y) => {
    const dd = Math.hypot(x - C, y - C);
    return dd > 12 && dd < 17;
  }, true);
  z.scatter(["dc_tulips", "dc_lavender", "dc_rosebush", "flowers", "dc_sunflowers"], 70, (x, y) => {
    const dd = Math.hypot(x - C, y - C);
    return dd > 11 && dd < 16;
  });
  const inTown = (x: number, y: number) => Math.min(x, y, PW - 1 - x, PD - 1 - y) > 3;
  z.scatter(["tree", "dc_tree", "dc_cherry", "bush", "dc_bush"], 60, (x, y) => inTown(x, y) && Math.hypot(x - C, y - C) > 13);
  z.scatter(["dc_picnic", "dc_birdbath", "dc_statue", "dc_well", "dc_barrel", "dc_wheelbarrow", "haybale"], 14, (x, y) => inTown(x, y) && Math.hypot(x - C, y - C) > 16);
  z.fillGaps(["tree", "dc_tree", "dc_cherry", "bush", "flowers", "dc_tulips"], 2);
  z.forest(["tree", "dc_tree", "pine", "bush"], 2, 0.9);
  return z.room(PLAZA, `🏰 ${TOWN}`, "floor_grass");
}

// ════════════════════ Montes de la Mina ════════════════════
const MW = 52;
const MD = 48;
export const MONTES_CAVE: [number, number] = [25, 11];

export function montes(): Room {
  const z = new Zone(MW, MD, 3301);
  z.edge("s", 23, 27, PLAZA, [30, 2], TOWN, "floor_path");
  z.edge("o", 22, 26, BOSQUE, [53, 26], "Bosque Susurrante", "floor_path");
  z.edge("e", 22, 26, RUINAS, [2, 24], "Ruinas de Tharn", "floor_path");
  z.road(
    [
      [25, MD - 1],
      [25, 30],
      [20, 30],
      [20, 20],
      [25, 20],
      [25, 10],
    ],
    3,
    "floor_path",
  );
  z.road(
    [
      [0, 24],
      [MW - 1, 24],
    ],
    3,
    "floor_path",
  );
  z.building("wd_cave", 23, 7, 2, MINA, [7, 10], "Mina", "floor_path");
  for (const [id, x, y, r, on] of [
    ["mn_cart", 21, 11, 1, false],
    ["mn_cart", 29, 12, 0, false],
    ["mn_torch", 22, 10, 0, true],
    ["mn_torch", 28, 10, 0, true],
    ["mn_support", 30, 9, 0, false],
    ["barrel", 20, 12, 0, false],
    ["dc_crates", 30, 13, 0, false],
  ] as Array<[string, number, number, Rot, boolean]>)
    z.tryPut(id, x, y, r, on);
  // Fogata de los mineros
  z.rect(10, 30, 14, 34, "floor_path");
  z.put("campfire", 12, 32, 0, true);
  z.tryPut("dc_bench", 11, 30, 0);
  z.tryPut("dc_bench", 11, 34, 0);
  z.tryPut("dc_stump", 10, 32);
  z.tryPut("dc_stump", 14, 32);
  // Laguito de montaña
  for (let x = 33; x <= 40; x++)
    for (let y = 28; y <= 34; y++) if (((x - 36.5) / 4) ** 2 + ((y - 31) / 3.4) ** 2 <= 1) z.water(x, y);
  z.poi("mo_mina", "Boca de la Mina", 25, 11, 4, "lugar", "La entrada a 120 pisos de rocas, gemas y monstruos.", 0);
  z.poi("mo_lago", "Laguito de Montaña", 36, 31, 5, "lugar", "Agua tan fría que duelen los dedos.", 0);
  z.poi("mo_fogata", "Fogata de los Mineros", 12, 32, 4, "lugar", "Aquí cuentan historias de los pisos más hondos.", 0);
  z.poi("mo_cima", "Cima de los Montes", 46, 7, 3, "vista", "Lo más alto de los montes: se ve todo alrededor de la mina (se destapa su mapa).", 0);
  z.stone(MONTES, 28, 21);
  // Brom, el capataz, a la entrada de la mina
  z.firstFit("npc_brom", [
    [27, 11],
    [22, 11],
    [28, 12],
    [27, 13],
  ]);
  z.put("wd_sign", 27, 33, 0);
  // Montañas: mesetas de uno y dos niveles con acantilados y escaleras de piedra
  z.plateau(33, 2, 50, 19, 1, 11);
  z.plateau(39, 4, 49, 13, 2, 12);
  z.plateau(44, 5, 49, 10, 3, 13);
  z.plateau(2, 2, 17, 17, 1, 21);
  z.plateau(4, 4, 12, 11, 2, 22);
  z.plateau(42, 29, 50, 45, 1, 31);
  z.plateau(2, 37, 16, 46, 1, 41);
  z.stairs(36, 20, 1, "piedra", true, 2, 1);
  z.stairs(41, 14, 1, "roca", false, 1, 2);
  z.stairs(46, 11, 1, "mano", false, 1, 3);
  z.stairs(13, 18, 1, "troncos", true, 1, 1);
  z.stairs(8, 12, 1, "madera", false, 1, 2);
  z.stairs(41, 37, 2, "sendero", true, 2, 1);
  z.stairs(17, 41, 0, "musgo", false, 1, 1);
  z.scatter(["wd_runestone", "wd_crystal", "wd_runestone"], 7, () => true, true);
  z.scatter(["rock", "dc_rock", "mn_rock_t1", "mn_rock_t2"], 40);
  z.scatter(["pine", "dc_pine", "pine", "bush", "dc_stump"], 120);
  z.fillGaps(["pine", "dc_pine", "rock", "bush", "dc_stump"], 3);
  z.forest(["pine", "dc_pine", "pine", "rock"], 6, 0.9);
  z.patchy("floor_wild", 0.08);
  // En lo alto, pocos árboles: que se vean los montes (las piedras se quedan)
  z.items = z.items.filter((it, i) => (z.heights[z.K(it.x, it.y)] ?? 0) < 2 || !/pine|bush|stump|tree/.test(it.id) || i % 4 === 0);
  return z.room(MONTES, "⛰️ Montes de la Mina", "floor_grass");
}

// ════════════════════ Valle de las Granjas ════════════════════
const VW = 52;
const VD = 48;

export function valle(): Room {
  const z = new Zone(VW, VD, 5501);
  z.edge("e", 22, 26, PLAZA, [2, 30], TOWN, "floor_path");
  z.edge("n", 40, 44, BOSQUE, [28, 49], "Bosque Susurrante", "floor_path");
  z.edge("s", 40, 44, LLANURAS, [42, 2], "Llanuras de Ámbar", "floor_path");
  z.edge("o", 25, 29, COLINAS, [CW - 3, 30], "Colinas del Ocaso", "floor_path");
  z.road(
    [
      [0, 27],
      [21, 27],
      [21, 24],
    ],
    3,
    "floor_path",
  );
  z.road(
    [
      [42, 24],
      [42, VD - 1],
    ],
    3,
    "floor_path",
  );
  z.road(
    [
      [VW - 1, 24],
      [21, 24],
      [21, 12],
    ],
    3,
    "floor_path",
  );
  z.road(
    [
      [42, 0],
      [42, 24],
    ],
    3,
    "floor_path",
  );
  // El portón de tu granja (cada quien llega a la suya) y el tablón para visitar otras
  z.building("wd_gate", 20, 10, 1, "~granja", [-1, -1], "Tu granja", "floor_path", true);
  z.put("wd_board", 24, 12, 0);
  z.poi("va_molino", "Molino del Valle", 47, 33, 4, "lugar", "El molino que muele el trigo de todas las granjas.", 0);
  z.stone(VALLE, 27, 21);
  // Rosa, la granjera, junto al tablón de las granjas
  z.firstFit("npc_rosa", [
    [26, 13],
    [23, 13],
    [27, 14],
    [22, 14],
  ]);
  z.put("wd_sign", 30, 27, 0);
  const field = (x0: number, y0: number, w: number, d: number, crop: string) => {
    for (let x = x0; x < x0 + w; x++)
      for (let y = y0; y < y0 + d; y++) {
        z.floor(x, y, (y - y0) % 2 ? "floor_soil" : "floor_plot");
        z.keep.add(z.K(x, y));
        if ((x + y) % 2 === 0 && (y - y0) % 2 === 0) z.put(crop, x, y);
      }
    for (let x = x0 - 1; x <= x0 + w; x++) {
      z.tryPut("fence_wood", x, y0 - 1);
      z.tryPut("fence_wood", x, y0 + d);
    }
  };
  field(7, 30, 9, 6, "dc_pumpkins");
  field(28, 32, 10, 5, "dc_sunflowers");
  field(30, 8, 8, 6, "dc_lavender");
  z.put("farmhouse", 8, 15, 0);
  z.put("barn_a", 8, 21, 0);
  z.put("dc_windmill", 46, 32, 0);
  z.tryPut("coop", 14, 15, 0);
  z.tryPut("well", 26, 15);
  for (const [id, x, y] of [
    ["scarecrow", 12, 33],
    ["scarecrow", 33, 34],
    ["haybale", 17, 28],
    ["haybale", 18, 28],
    ["dc_haybale", 17, 29],
    ["dc_wheelbarrow", 26, 30],
    ["dc_mailbox", 23, 13],
  ] as Array<[string, number, number]>)
    z.tryPut(id, x, y);
  for (let x = 2; x < VW; x += 6) z.tryPut("mn_torch", x, 22, 0, true);
  z.scatter(["wd_fairy_ring", "wd_fairy_ring", "wd_magic_lamp"], 7, () => true, true);
  z.scatter(["dc_tree", "dc_appletree", "ft_manzano", "ft_naranjo", "bush"], 50);
  z.scatter(["flowers", "dc_tulips", "dc_rock"], 30);
  z.fillGaps(["dc_tree", "dc_appletree", "ft_naranjo", "bush", "dc_haybale", "flowers"], 3);
  z.forest(["dc_tree", "dc_appletree", "tree", "hedge"], 4, 0.8);
  z.patchy("floor_grass", 0.06);
  return z.room(VALLE, "🌾 Valle de las Granjas", "floor_meadow");
}

// ════════════════════ Bosque Susurrante ════════════════════
const FW = 56;
const FD = 52;

export function bosque(): Room {
  const z = new Zone(FW, FD, 9101);
  z.edge("e", 24, 28, MONTES, [2, 24], "Montes de la Mina", "floor_path");
  z.edge("s", 26, 30, VALLE, [42, 2], "Valle de las Granjas", "floor_path");
  z.edge("o", 24, 28, PANTANO, [PNW - 3, 36], "Pantano Brumoso", "floor_path");
  z.road(
    [
      [20, 26],
      [0, 26],
    ],
    3,
    "floor_path",
  );
  // Sendero que cruza el bosque y un puente sobre el río
  z.road(
    [
      [FW - 1, 26],
      [36, 26],
      [36, 34],
      [28, 34],
      [28, FD - 1],
    ],
    3,
    "floor_path",
  );
  z.road(
    [
      [36, 26],
      [20, 26],
      [20, 14],
    ],
    3,
    "floor_path",
  );
  // El río baja en diagonal; el puente es de tablones
  for (let y = 0; y < FD; y++) {
    const cx = Math.round(10 + y * 0.55 + Math.sin(y * 0.3) * 2);
    for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx;
      if (z.keep.has(z.K(x, y))) z.rect(x, y, x, y, "floor_dock");
      else z.water(x, y, "floor_water");
    }
  }
  // Claro de los druidas: círculo de piedras con un brasero
  z.disc(20, 11, 4.2, "floor_moss");
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    z.tryPut("mn_obelisk", Math.round(20 + Math.cos(a) * 3.6), Math.round(11 + Math.sin(a) * 3.6), 0, k % 2 === 0);
  }
  z.tryPut("mn_brazier", 20, 11, 0, true);
  // Claro de los hongos
  z.disc(44, 40, 4, "floor_moss", false);
  z.scatter(["mn_shroom_giant", "mn_shroom_giant2", "mn_mushroom", "mn_shroom_pink", "mn_shroom_blue"], 14, (x, y) => Math.hypot(x - 44, y - 40) < 5, true);
  // Campamento del ermitaño
  z.rect(40, 14, 44, 18, "floor_path");
  z.put("campfire", 42, 16, 0, true);
  z.tryPut("dc_stump", 41, 15);
  z.tryPut("dc_stump", 43, 17);
  z.tryPut("dc_crates", 44, 14);
  // La bruja del bosque: caldero en el claro de los hongos, un portal y anillos de hadas
  z.firstFit("wd_cauldron", [
    [44, 40],
    [43, 41],
    [45, 39],
  ]);
  z.poi("bo_druidas", "Claro de los Druidas", 20, 11, 4, "lugar", "Un círculo de piedras con un brasero que nadie enciende… y sin embargo arde.", 0);
  z.poi("bo_hongos", "Claro de los Hongos", 44, 40, 5, "lugar", "Hongos gigantes que brillan cuando oscurece.", 0);
  z.poi("bo_ermitano", "Campamento del Ermitaño", 42, 16, 4, "lugar", "Una fogata y unas cajas. El ermitaño sale a cazar y vuelve al anochecer.", 0);
  z.stone(BOSQUE, 32, 29);
  z.firstFit("wd_portal", [
    [19, 30],
    [12, 24],
    [24, 38],
    [36, 8],
  ]);
  z.scatter(["wd_fairy_ring"], 9, () => true, true);
  z.scatter(["wd_runestone", "wd_crystal"], 5, () => true, true);
  z.put("wd_sign", 33, 24, 0);
  z.scatter(["mn_log", "mn_fern", "mn_fern", "dc_stump", "rock"], 50);
  z.scatter(["tree", "dc_tree", "pine", "dc_pine", "tree", "bush"], 380);
  z.fillGaps(["tree", "dc_tree", "pine", "mn_fern", "bush"], 2, 0.7);
  z.forest(["tree", "dc_tree", "pine", "dc_pine"], 6, 0.95);
  z.patchy("floor_moss", 0.1, 0.33, 0.29);
  return z.room(BOSQUE, "🌲 Bosque Susurrante", "floor_grass");
}

// ════════════════════ Ruinas de Tharn ════════════════════
const RW = 52;
const RD = 48;

export function ruinas(): Room {
  const z = new Zone(RW, RD, 4404);
  z.edge("o", 22, 26, MONTES, [49, 24], "Montes de la Mina", "floor_path");
  z.edge("s", 24, 28, BARRIO, [26, 2], "Barrio de los Hogares", "floor_path");
  z.edge("e", 22, 26, PICOS, [2, 24], "Picos Helados", "floor_path");
  z.road(
    [
      [26, 24],
      [RW - 1, 24],
    ],
    3,
    "floor_ruins",
  );
  z.road(
    [
      [0, 24],
      [26, 24],
      [26, 12],
    ],
    3,
    "floor_ruins",
  );
  z.road(
    [
      [26, 24],
      [26, RD - 1],
    ],
    3,
    "floor_ruins",
  );
  // Patio de las ruinas
  z.disc(26, 17, 8, "floor_ruins", false);
  // La mazmorra: lleva a las Catacumbas de Tharn
  z.building("wd_dungeon", 24, 6, 2, THARN, [20, 33], "Catacumbas de Tharn", "floor_ruins");
  z.rect(26, 9, 26, 11, "floor_ruins");
  z.torches([
    [23, 9],
    [29, 9],
  ]);
  // Columnas en dos filas, estatuas y braseros
  for (const y of [13, 17, 21]) {
    z.tryPut("mn_column", 21, y);
    z.tryPut("mn_column", 31, y);
  }
  for (const [x, y] of [
    [19, 15],
    [33, 15],
  ])
    z.tryPut("mn_statue", x, y);
  for (const [x, y] of [
    [23, 19],
    [29, 19],
  ])
    z.tryPut("mn_brazier", x, y, 0, true);
  z.poi("ru_patio", "Patio de Tharn", 26, 17, 6, "lugar", "Lo que queda de la plaza de un reino olvidado.", 0);
  z.poi("ru_catacumbas", "Catacumbas de Tharn", 26, 10, 3, "cueva", "La puerta de la mazmorra por fin está abierta. Abajo esperan sus guardianes.", 0);
  z.stone(RUINAS, 30, 27);
  // Lo arcano de Tharn: un portal en el patio, cristales y piedras rúnicas
  z.firstFit("wd_portal", [
    [25, 14],
    [25, 21],
    [17, 18],
    [34, 18],
  ]);
  z.scatter(["wd_crystal", "wd_runestone", "wd_runestone"], 9, (x, y) => Math.hypot(x - 26, y - 17) < 16, true);
  z.put("wd_sign", 23, 28, 0);
  z.scatter(["mn_rock_r1", "mn_rock_r2", "mn_urn", "mn_column", "dc_rock"], 60, (x, y) => Math.hypot(x - 26, y - 17) < 18);
  z.scatter(["mn_obelisk", "mn_statue"], 6, (x, y) => Math.hypot(x - 26, y - 17) > 12, true);
  z.scatter(["dc_tree", "pine", "bush", "mn_drygrass"], 120);
  z.fillGaps(["dc_tree", "pine", "mn_rock_r1", "mn_column", "bush", "mn_drygrass"], 3);
  z.forest(["pine", "dc_tree", "rock", "mn_rock_r1"], 5, 0.85);
  z.patchy("floor_wild", 0.08);
  return z.room(RUINAS, "🏚️ Ruinas de Tharn", "floor_grass");
}

// ════════════════════ Llanuras de Ámbar ════════════════════
// Pastizales abiertos: el Círculo de los Gigantes al noreste, un molino viejo, el
// lago, el mar de girasoles, la colina del vigía (mirador) y una arboleda escondida.
const LW = 84;
const LD = 72;

export function llanuras(): Room {
  const z = new Zone(LW, LD, 6611);
  z.edge("n", 40, 44, VALLE, [42, VD - 3], "Valle de las Granjas", "floor_path");
  z.edge("o", 34, 38, DESIERTO, [DW - 3, 36], "Desierto de Sahrim", "floor_path");
  z.edge("s", 40, 44, COSTA, [42, 2], "Costa de los Naufragios", "floor_path");
  // Camino real de norte a sur, con un ramal al desierto
  z.trail([[42, 0], [42, 16], [46, 28], [44, 36], [42, 50], [42, LD - 1]], 3, "floor_path");
  z.trail([[44, 36], [30, 37], [16, 35], [0, 36]], 3, "floor_path");
  // Senderos a los lugares
  z.trail([[45, 22], [54, 18]], 2, "floor_path");
  z.trail([[42, 50], [54, 56], [60, 58]], 2, "floor_path");
  z.trail([[42, 12], [24, 14], [18, 15]], 2, "floor_path");
  z.trail([[44, 36], [60, 40], [64, 42]], 2, "floor_path");
  // Círculo de los Gigantes: la arena del jefe de mundo
  z.disc(60, 18, 6.5, "floor_wild");
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    z.tryPut(k % 3 ? "mn_obelisk" : "wd_runestone", Math.round(60 + Math.cos(a) * 7.5), Math.round(18 + Math.sin(a) * 7.5), 0, k % 3 === 0);
  }
  z.poi("ll_circulo", "Círculo de los Gigantes", 60, 18, 7, "lugar", "Diez piedras que nadie sabe quién levantó. Aquí despiertan los jefes de mundo.", 9);
  // El molino abandonado y sus campos secos
  for (let x = 8; x <= 20; x++) for (let y = 18; y <= 24; y++) z.floor(x, y, (y % 2 ? "floor_soil" : "floor_plot"));
  z.tryPut("dc_windmill", 12, 12);
  for (const [x, y] of [[16, 14], [17, 14], [18, 15], [9, 19], [10, 21], [19, 22]] as Array<[number, number]>) z.tryPut(x % 2 ? "haybale" : "dc_haybale", x, y);
  z.tryPut("scarecrow", 14, 21);
  z.tryPut("dc_wheelbarrow", 21, 17);
  for (let x = 7; x <= 21; x += 2) z.tryPut("fence_wood", x, 25);
  z.poi("ll_molino", "El Molino Abandonado", 14, 16, 5, "lugar", "Sus aspas ya no giran desde la última cosecha. Los campos se quedaron secos.", 9);
  // El lago de ámbar
  z.lake(26, 50, 7, 4.5, "floor_pond", 3);
  z.scatter(["mn_reeds", "mn_reeds", "dc_rock"], 18, (x, y) => Math.hypot((x - 26) / 1.5, y - 50) < 7 && Math.hypot((x - 26) / 1.5, y - 50) > 4.6);
  z.poi("ll_lago", "Lago de Ámbar", 26, 50, 8, "lugar", "Al atardecer el agua se pone del color del ámbar. De ahí el nombre de las llanuras.", 10);
  // Campamento de viajeros
  z.rect(62, 40, 68, 45, "floor_path");
  z.put("campfire", 65, 42, 0, true);
  for (const [id, x, y] of [["dc_stump", 63, 41], ["dc_stump", 67, 43], ["dc_crates", 68, 40], ["dc_wheelbarrow", 62, 45], ["dc_barrel", 68, 45], ["ex_banner", 62, 40]] as Array<[string, number, number]>) z.tryPut(id, x, y);
  z.poi("ll_campamento", "Campamento de los Viajeros", 65, 42, 4, "lugar", "Una fogata que nunca se apaga: aquí descansan los que cruzan las llanuras.", 6);
  // Mar de girasoles
  for (let x = 6; x <= 26; x++) for (let y = 58; y <= 68; y++) if ((x + y) % 2 === 0 && z.r() < 0.75) z.tryPut("dc_sunflowers", x, y);
  z.poi("ll_girasoles", "Mar de Girasoles", 16, 63, 6, "lugar", "Miles de girasoles que siguen al sol. Dicen que entre ellos se esconden mandrágoras.", 0);
  // Colina del Vigía (mirador): dos niveles y una torre en la cima
  z.plateau(62, 52, 81, 69, 1, 61);
  z.plateau(68, 56, 79, 67, 2, 62);
  z.stairs(60, 58, 2, "piedra", true, 2, 1);
  z.stairs(66, 60, 2, "roca", true, 1, 2);
  z.tryPut("wd_mage_tower", 72, 59);
  z.poi("ll_vigia", "Colina del Vigía", 73, 61, 4, "vista", "Desde la torre del vigía se ven las llanuras enteras (se destapa su mapa).", 6);
  // Arboleda escondida (detrás de un seto, con una sola entrada)
  z.disc(72, 10, 3.2, "floor_moss");
  z.ring(72, 10, 4.6, ["hedge", "dc_tree", "hedge"], Math.PI / 2, 0.42);
  z.tryPut("wd_fairy_ring", 71, 10, 0, true);
  z.tryPut("mn_chest_raro", 73, 9);
  z.poi("ll_arboleda", "Arboleda Escondida", 72, 10, 3, "secreto", "Un claro rodeado de setos. Alguien dejó aquí un cofre…", 6);
  z.stone(LLANURAS, 48, 32);
  z.put("wd_sign", 40, 33, 0);
  z.scatter(["dc_sunflowers", "flowers", "dc_tulips", "flowers"], 120, z.wild);
  z.scatter(["mn_drygrass", "mn_grass", "bush", "dc_rock"], 200, z.wild);
  z.scatter(["dc_tree", "tree", "dc_appletree"], 70, z.wild);
  z.fillGaps(["mn_drygrass", "bush", "dc_tree", "flowers"], 4, 0.5);
  z.forest(["dc_tree", "tree", "bush", "hedge"], 4, 0.75);
  z.patchy("floor_wild", 0.12, 0.3, 0.27);
  return z.room(LLANURAS, "🌻 Llanuras de Ámbar", "floor_meadow");
}

// ════════════════════ Desierto de Sahrim ════════════════════
// Dunas, el oasis, las Ruinas del Sol (jefe de mundo), mesas de roca con mirador,
// la osamenta de un gusano gigante, una caravana perdida, la Cripta de Sahrim y un pozo escondido.
const DW = 84;
const DD = 72;

export function desierto(): Room {
  const z = new Zone(DW, DD, 7123);
  z.edge("e", 34, 38, LLANURAS, [2, 36], "Llanuras de Ámbar", "floor_sand_rock");
  z.edge("n", 30, 34, COLINAS, [32, CD - 3], "Colinas del Ocaso", "floor_sand_rock");
  // La Cripta de Sahrim (se entra por su puerta)
  z.building("wd_dungeon", 10, 46, 2, CRIPTA, [20, 33], "Cripta de Sahrim", "floor_sand_rock");
  z.trail([[DW - 1, 36], [58, 36], [46, 30], [32, 20], [32, 0]], 2, "floor_sand_rock");
  z.trail([[58, 36], [56, 46]], 2, "floor_sand_rock");
  z.trail([[46, 30], [30, 40], [14, 50]], 2, "floor_sand_rock");
  z.trail([[32, 20], [24, 17]], 2, "floor_sand_rock");
  z.trail([[30, 40], [38, 52]], 2, "floor_sand_rock");
  // Cripta: antorchas y urnas en su entrada
  z.torches([[9, 49], [15, 49]]);
  z.scatter(["mn_urn", "mn_bones", "skull"], 6, (x, y) => Math.hypot(x - 12, y - 50) < 4);
  z.poi("de_cripta", "Cripta de Sahrim", 12, 50, 3, "cueva", "Una tumba medio enterrada. Algo se mueve allá abajo.", 5);
  // El oasis
  z.lake(16, 14, 6, 4.5, "floor_pond", 5);
  z.scatter(["palm", "palm", "palm_plant", "mn_reeds"], 22, (x, y) => Math.hypot((x - 16) / 1.3, y - 14) < 8.5 && Math.hypot((x - 16) / 1.3, y - 14) > 5);
  z.poi("de_oasis", "El Oasis", 16, 14, 8, "lugar", "Agua fresca en medio de la arena. Las caravanas se detienen aquí.", 10);
  // Ruinas del Sol: la arena del jefe de mundo (columnas medio enterradas)
  z.disc(56, 55, 6.5, "floor_sand_rock");
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.2;
    z.tryPut(k % 4 === 0 ? "mn_statue" : "mn_column", Math.round(56 + Math.cos(a) * 7.6), Math.round(55 + Math.sin(a) * 7.6));
  }
  z.poi("de_ruinas_sol", "Ruinas del Sol", 56, 55, 7, "lugar", "Columnas de un templo al sol. Aquí despiertan los jefes de mundo.", 9);
  // La osamenta del Gusano Rey
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 1.6 + 0.8;
    z.tryPut(k % 3 ? "mn_bones" : "skull", Math.round(64 + Math.cos(a) * (4 + k * 0.3)), Math.round(12 + Math.sin(a) * 3));
  }
  z.poi("de_osamenta", "Osamenta del Gusano Rey", 64, 12, 5, "lugar", "Las costillas de un gusano tan grande como un barco.", 7);
  // La caravana perdida
  for (const [id, x, y] of [["dc_crates", 36, 52], ["dc_barrel", 37, 54], ["mn_urn", 40, 53], ["dc_wheelbarrow", 39, 51], ["mn_bones", 41, 55], ["crate", 35, 55]] as Array<[string, number, number]>) z.tryPut(id, x, y);
  z.poi("de_caravana", "La Caravana Perdida", 38, 53, 4, "lugar", "Cajas y barriles abandonados. De los camellos, ni rastro.", 6);
  // Mesas de roca con un mirador
  z.plateau(62, 22, 80, 33, 1, 71);
  z.plateau(67, 24, 78, 31, 2, 72);
  z.stairs(60, 28, 2, "piedra", true, 2, 1);
  z.stairs(65, 27, 2, "roca", true, 1, 2);
  z.tryPut("mn_obelisk", 74, 27, 0, true);
  z.poi("de_mirador", "Mirador de las Mesas", 73, 28, 3, "vista", "Desde lo alto de las mesas se ve todo el desierto (se destapa su mapa).", 5);
  // Pozo de los deseos (escondido entre rocas)
  z.ring(76, 63, 4.2, ["mn_rock_d1", "mn_rock_d2", "mn_cactus"], Math.PI, 0.45);
  z.tryPut("ex_well", 76, 62);
  z.tryPut("mn_chest_raro", 77, 65);
  z.poi("de_pozo", "Pozo de los Deseos", 76, 63, 3, "secreto", "Un pozo seco escondido entre las rocas. Al fondo brilla algo.", 6);
  z.stone(DESIERTO, 62, 39);
  z.put("wd_sign", 66, 33, 0);
  z.scatter(["mn_cactus", "mn_cactus", "mn_rock_d1", "mn_rock_d2", "mn_drygrass"], 220, z.wild);
  z.scatter(["mn_bones", "skull", "mn_urn"], 24, z.wild);
  z.fillGaps(["mn_cactus", "mn_drygrass", "mn_rock_d1"], 4, 0.45);
  z.forest(["mn_rock_d1", "mn_rock_d2", "mn_cactus", "rock"], 3, 0.6);
  z.patchy("floor_dunes", 0.3, 0.22, 0.2);
  return z.room(DESIERTO, "🏜️ Desierto de Sahrim", "floor_sand");
}

// ════════════════════ Picos Helados ════════════════════
// Nieve todo el año: el Glaciar del Coloso, un refugio, el lago congelado, el bosque
// de escarcha, la cumbre (mirador de tres niveles), la Gruta de Cristal y la tumba del yeti.
const KW = 84;
const KD = 72;

export function picos(): Room {
  const z = new Zone(KW, KD, 8329);
  z.edge("o", 22, 26, RUINAS, [RW - 3, 24], "Ruinas de Tharn", "floor_path");
  // La Gruta de Cristal (al pie de la montaña)
  z.building("wd_cave", 42, 3, 2, GRUTA, [20, 33], "Gruta de Cristal", "floor_path");
  z.trail([[0, 24], [22, 24], [34, 30], [50, 36], [58, 44]], 2, "floor_path");
  z.trail([[22, 24], [26, 12], [32, 8], [44, 7]], 2, "floor_path");
  z.trail([[34, 30], [24, 44], [20, 52]], 2, "floor_path");
  z.trail([[50, 36], [44, 56], [40, 62]], 2, "floor_path");
  z.trail([[50, 36], [56, 22], [57, 15]], 2, "floor_path");
  z.torches([[41, 6], [47, 6]]);
  z.poi("pi_gruta", "Gruta de Cristal", 44, 7, 3, "cueva", "Una cueva que brilla por dentro. El frío sale de ella como un aliento.", 5);
  // Glaciar del Coloso: la arena del jefe de mundo
  z.disc(58, 51, 6.5, "floor_ice");
  z.scatter(["mn_icicle", "mn_crystal", "mn_frost"], 14, (x, y) => {
    const d = Math.hypot(x - 58, y - 51);
    return d > 7 && d < 9.5;
  });
  z.poi("pi_glaciar", "Glaciar del Coloso", 58, 51, 7, "lugar", "Hielo azul que nunca se derrite. Aquí despiertan los jefes de mundo.", 10);
  // Refugio del montañero
  z.rect(28, 4, 35, 11, "floor_path");
  z.put("campfire", 31, 8, 0, true);
  for (const [id, x, y] of [["dc_bench_log", 29, 6], ["dc_crates", 34, 5], ["dc_barrel", 34, 10], ["mn_torch", 28, 4], ["dc_stump", 33, 8]] as Array<[string, number, number]>) z.tryPut(id, x, y, 0, id === "mn_torch");
  z.poi("pi_refugio", "Refugio del Montañero", 31, 8, 4, "lugar", "Leña seca y una fogata: el único lugar tibio de los picos.", 6);
  // Lago congelado (se camina encima)
  z.disc(18, 54, 6, "floor_ice_frost", false);
  z.scatter(["mn_icicle", "mn_rock_h1"], 8, (x, y) => Math.hypot(x - 18, y - 54) < 6.5);
  z.poi("pi_lago", "Lago Congelado", 18, 54, 6, "lugar", "Se puede cruzar caminando… si no miras lo que nada debajo del hielo.", 8);
  // Bosque de escarcha (cristales de hielo entre los pinos)
  z.scatter(["mn_crystal", "mn_glowcrystal_h", "mn_icicle", "mn_crystal"], 26, (x, y) => Math.hypot(x - 36, y - 62) < 7, true);
  z.poi("pi_escarcha", "Bosque de Escarcha", 36, 62, 5, "lugar", "Cristales de hielo que crecen como árboles y brillan de noche.", 0);
  // La cumbre: tres niveles de montaña con un mirador arriba
  z.plateau(60, 2, 82, 22, 1, 51);
  z.plateau(66, 4, 80, 18, 2, 52);
  z.plateau(71, 7, 78, 14, 3, 53);
  z.stairs(58, 13, 2, "piedra", true, 2, 1);
  z.stairs(64, 10, 2, "roca", true, 1, 2);
  z.stairs(70, 10, 2, "mano", false, 1, 3);
  z.tryPut("mn_obelisk", 75, 9, 0, true);
  z.poi("pi_cumbre", "Cumbre del Viento", 75, 11, 3, "vista", "La cima más alta de los picos. Desde aquí se ve todo (se destapa su mapa).", 5);
  // Tumba del yeti (entre rocas, con una sola entrada)
  z.ring(10, 64, 4.2, ["mn_rock_h1", "mn_rock_h2", "mn_icicle"], -Math.PI / 2, 0.45);
  z.tryPut("mn_bones", 9, 64);
  z.tryPut("skull", 11, 63);
  z.tryPut("mn_chest_raro", 10, 65);
  z.poi("pi_yeti", "Tumba del Yeti", 10, 64, 3, "secreto", "Huesos enormes y un cofre congelado. Nadie sabe quién lo enterró aquí.", 6);
  z.stone(PICOS, 12, 27);
  z.put("wd_sign", 8, 21, 0);
  z.scatter(["mn_icicle", "mn_frost", "mn_crystal", "mn_rock_h1", "mn_rock_h2"], 110, z.wild);
  z.scatter(["pine", "dc_pine", "pine"], 230, z.wild);
  z.fillGaps(["pine", "dc_pine", "mn_rock_h1", "mn_frost"], 3);
  z.forest(["pine", "dc_pine", "mn_rock_h2", "pine"], 5, 0.9);
  z.patchy("floor_ice", 0.06, 0.3, 0.25);
  z.items = z.items.filter((it, i) => (z.heights[z.K(it.x, it.y)] ?? 0) < 2 || !/pine/.test(it.id) || i % 3 === 0);
  // Siempre invierno: pinos nevados y nieve cayendo
  return z.room(PICOS, "🏔️ Picos Helados", "floor_snow", { season: "invierno", rain: true });
}

// ════════════════════ Pantano Brumoso ════════════════════
// Pasarelas de madera entre charcos: el Corazón del Pantano, la choza de la bruja,
// el sauce hueco, la laguna de los sapos, unas ruinas hundidas y un claro de hadas.
const PNW = 84;
const PND = 72;

export function pantano(): Room {
  const z = new Zone(PNW, PND, 9447);
  z.edge("e", 34, 38, BOSQUE, [2, 26], "Bosque Susurrante", "floor_dock");
  z.edge("s", 40, 44, COLINAS, [42, 2], "Colinas del Ocaso", "floor_dock");
  z.trail([[PNW - 1, 36], [56, 36], [42, 42], [42, PND - 1]], 2, "floor_dock");
  z.trail([[56, 36], [40, 27], [28, 23]], 2, "floor_dock");
  z.trail([[42, 42], [26, 52], [18, 54]], 2, "floor_dock");
  z.trail([[56, 36], [62, 24], [66, 15]], 2, "floor_dock");
  z.trail([[40, 27], [37, 14]], 2, "floor_dock");
  // Corazón del pantano: la arena del jefe de mundo
  z.disc(24, 22, 6, "floor_swamp_mud");
  z.poi("pa_corazon", "Corazón del Pantano", 24, 22, 6, "lugar", "El lodo late como si respirara. Aquí despiertan los jefes de mundo.", 8);
  // La choza de la bruja (caldero y hongos que brillan)
  z.rect(10, 50, 18, 58, "floor_moss");
  z.firstFit("wd_cauldron", [[14, 54], [13, 53], [15, 55]]);
  z.scatter(["mn_shroom_blue", "mn_shroom_pink", "mn_flower_glow"], 12, (x, y) => Math.hypot(x - 14, y - 54) < 5, true);
  z.poi("pa_choza", "La Choza de la Bruja", 14, 54, 5, "lugar", "Huele a hierbas y a algo que mejor no preguntar.", 7);
  // El sauce hueco
  z.disc(66, 12, 3.5, "floor_swamp_mud", false);
  for (const [id, x, y] of [["mn_shroom_giant", 66, 11], ["mn_log", 64, 13], ["mn_log", 68, 14], ["mn_mushroom", 67, 13], ["mn_shroom_giant2", 64, 10]] as Array<[string, number, number]>) z.tryPut(id, x, y);
  z.poi("pa_sauce", "El Sauce Hueco", 66, 12, 4, "lugar", "Un tronco tan viejo que por dentro cabe una casa.", 6);
  // Laguna de los sapos
  z.lake(62, 56, 8, 5, "floor_pond", 9);
  z.scatter(["mn_reeds", "mn_reeds", "mn_log"], 20, (x, y) => Math.hypot((x - 62) / 1.6, y - 56) < 7 && Math.hypot((x - 62) / 1.6, y - 56) > 5);
  z.poi("pa_laguna", "Laguna de los Sapos", 62, 56, 9, "lugar", "De noche se escucha un coro de croares. Algunos sapos son enormes.", 11);
  // Ruinas hundidas: columnas que salen del agua
  z.lake(36, 10, 5, 3.5, "floor_pond", 4);
  for (const [x, y] of [[33, 9], [36, 8], [39, 10], [35, 12]] as Array<[number, number]>) z.put("mn_column", x, y);
  z.poi("pa_hundidas", "Ruinas Hundidas", 36, 12, 5, "lugar", "Un templo que se tragó el pantano. Solo se ven las columnas.", 7);
  // Claro de las hadas (escondido entre árboles)
  z.disc(74, 64, 3, "floor_moss");
  z.ring(74, 64, 4.4, ["tree", "mn_shroom_giant", "tree"], Math.PI, 0.45);
  z.tryPut("wd_fairy_ring", 74, 64, 0, true);
  z.tryPut("mn_flower_glow", 73, 63, 0, true);
  z.tryPut("mn_chest_raro", 75, 65);
  z.poi("pa_hadas", "Claro de las Hadas", 74, 64, 3, "secreto", "Luces que bailan entre los árboles… y un cofre que nadie reclamó.", 6);
  // Charcos sueltos
  for (let k = 0; k < 14; k++) {
    const cx = 6 + Math.floor(z.r() * (PNW - 12));
    const cy = 6 + Math.floor(z.r() * (PND - 12));
    if (!z.wild(cx, cy) || z.keep.has(z.K(cx, cy))) continue;
    z.lake(cx, cy, 2 + z.r() * 2.5, 1.5 + z.r() * 2, "floor_pond", 20 + k);
  }
  z.stone(PANTANO, 54, 40);
  z.put("wd_sign", 60, 33, 0);
  z.scatter(["mn_reeds", "mn_reeds", "mn_log", "mn_mushroom", "mn_bones"], 200, z.wild);
  z.scatter(["wd_fairy_ring", "mn_flower_glow"], 12, z.wild, true);
  z.scatter(["tree", "dc_tree", "mn_shroom_giant", "mn_shroom_giant2"], 170, z.wild);
  z.fillGaps(["tree", "mn_reeds", "mn_log", "bush"], 3);
  z.forest(["tree", "dc_tree", "mn_shroom_giant", "mn_reeds"], 5, 0.9);
  z.patchy("floor_swamp_mud", 0.15, 0.3, 0.26);
  return z.room(PANTANO, "🐸 Pantano Brumoso", "floor_swamp");
}

// ════════════════════ Colinas del Ocaso ════════════════════
// Lomas entre el valle, el pantano y el desierto: un arroyo con puentes, la atalaya
// (mirador), un viñedo abandonado, el cementerio viejo y un claro escondido.
const CW = 72;
const CD = 64;
/** Por dónde baja el arroyo (columna de su centro en cada renglón) */
const creekX = (y: number) => Math.round(26 + y * 0.3 + Math.sin(y * 0.25) * 2);

export function colinas(): Room {
  const z = new Zone(CW, CD, 5151);
  z.edge("e", 28, 32, VALLE, [2, 27], "Valle de las Granjas", "floor_path");
  z.edge("n", 40, 44, PANTANO, [42, PND - 3], "Pantano Brumoso", "floor_path");
  z.edge("s", 30, 34, DESIERTO, [32, 2], "Desierto de Sahrim", "floor_path");
  z.trail([[CW - 1, 30], [50, 30], [42, 22], [42, 0]], 2, "floor_path");
  z.trail([[50, 30], [40, 40], [32, 50], [32, CD - 1]], 2, "floor_path");
  z.trail([[42, 14], [22, 14]], 2, "floor_path");
  z.trail([[40, 40], [16, 44]], 2, "floor_path");
  z.trail([[42, 14], [54, 11]], 2, "floor_path");
  z.trail([[50, 30], [60, 44], [62, 52]], 2, "floor_path");
  // El arroyo: donde lo cruza un sendero hay un puente de tablones
  for (let y = 0; y < CD; y++) {
    const cx = creekX(y);
    for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx;
      if (z.keep.has(z.K(x, y))) z.rect(x, y, x, y, "floor_dock");
      else z.water(x, y, "floor_water");
    }
  }
  z.poi("co_puente", "Puente del Arroyo", creekX(44), 44, 4, "lugar", "Tablones viejos sobre el arroyo. El agua baja hasta el desierto y ahí desaparece.", 0);
  // La atalaya del ocaso (mirador sobre una loma)
  z.plateau(4, 4, 20, 22, 1, 81);
  z.plateau(7, 7, 17, 19, 2, 82);
  z.stairs(22, 14, 0, "piedra", true, 2, 1);
  z.stairs(19, 12, 0, "roca", true, 1, 2);
  z.tryPut("wd_mage_tower", 10, 10);
  z.poi("co_atalaya", "Atalaya del Ocaso", 11, 12, 4, "vista", "Una torre de vigilancia en lo alto de la loma. Se ve toda la comarca (se destapa su mapa).", 5);
  // Viñedo abandonado
  for (let y = 6; y <= 16; y += 2) for (let x = 48; x <= 62; x++) if (x % 5) z.tryPut(x % 3 ? "dc_bush" : "hedge", x, y);
  z.tryPut("dc_barrel", 64, 8);
  z.tryPut("ex_barrel_table", 64, 11);
  z.poi("co_vinedo", "Viñedo Abandonado", 55, 11, 6, "lugar", "Las parras se volvieron salvajes. Todavía quedan barricas de vino viejo.", 0);
  // Cementerio viejo
  for (let x = 8; x <= 22; x++) {
    z.tryPut("fence_stone", x, 40);
    z.tryPut("fence_stone", x, 52);
  }
  for (let y = 41; y <= 51; y++) {
    z.tryPut("fence_stone", 8, y);
    if (y < 44 || y > 46) z.tryPut("fence_stone", 22, y);
  }
  for (let x = 10; x <= 20; x += 3) for (let y = 42; y <= 50; y += 3) z.tryPut((x + y) % 2 ? "mn_urn" : "dc_statue", x, y);
  z.tryPut("mn_brazier", 15, 46, 0, true);
  z.poi("co_cementerio", "Cementerio Viejo", 15, 46, 5, "lugar", "Tumbas sin nombre. De noche se oyen pasos entre ellas.", 7);
  // Claro del ocaso (escondido)
  z.disc(62, 56, 3, "floor_moss");
  z.ring(62, 56, 4.4, ["hedge", "dc_tree", "hedge"], -Math.PI / 2, 0.45);
  z.tryPut("wd_fairy_ring", 61, 56, 0, true);
  z.tryPut("mn_chest_raro", 63, 57);
  z.poi("co_claro", "Claro del Ocaso", 62, 56, 3, "secreto", "Un claro donde el sol siempre parece estar poniéndose. Hay un cofre.", 6);
  // Lomas
  z.plateau(46, 44, 58, 58, 1, 83);
  z.stairs(44, 50, 2, "sendero", true, 2, 1);
  z.plateau(2, 26, 12, 36, 1, 84);
  z.stairs(14, 31, 0, "musgo", false, 1, 1);
  z.stone(COLINAS, 54, 34);
  z.put("wd_sign", 58, 27, 0);
  z.scatter(["dc_tree", "tree", "dc_appletree", "dc_cherry", "pine"], 170, z.wild);
  z.scatter(["bush", "flowers", "dc_tulips", "dc_lavender", "mn_grass", "dc_rock"], 170, z.wild);
  z.fillGaps(["dc_tree", "bush", "flowers", "tree"], 3);
  z.forest(["dc_tree", "tree", "pine", "hedge"], 4, 0.85);
  z.patchy("floor_wild", 0.12, 0.33, 0.29);
  return z.room(COLINAS, "🌅 Colinas del Ocaso", "floor_grass");
}

// ════════════════════ Costa de los Naufragios ════════════════════
// Playas al sur de las llanuras: un barco encallado, el faro apagado (mirador), una
// aldea pesquera abandonada, la cueva de los contrabandistas y un islote con tesoro.
const SW = 84;
const SD = 60;
/** Dónde empieza el mar en cada columna (de ahí hacia abajo) */
const shoreY = (x: number) => Math.round(44 + 3 * Math.sin(x * 0.15) + 2 * Math.sin(x * 0.05 + 1));

export function costa(): Room {
  const z = new Zone(SW, SD, 6262);
  z.edge("n", 40, 44, LLANURAS, [42, LD - 3], "Llanuras de Ámbar", "floor_path");
  // La cueva de los contrabandistas
  z.building("wd_cave", 56, 27, 2, CUEVA_COSTA, [20, 33], "Cueva del Contrabandista", "floor_path");
  z.trail([[42, 0], [42, 20], [20, 24], [10, 20]], 2, "floor_path");
  z.trail([[42, 20], [64, 22], [63, 16]], 2, "floor_path");
  z.trail([[42, 20], [52, 26], [58, 31]], 2, "floor_path");
  z.trail([[42, 20], [38, 34], [24, 38]], 2, "floor_sand_rock");
  // El islote y el banco de arena que lleva a él (cuando baja la marea)
  const islet = (x: number, y: number) => Math.hypot(x - 56, y - 54) <= 3.6;
  const bar = (x: number, y: number) => (x === 55 || x === 56) && y >= 44 && y <= 52;
  for (let x = 0; x < SW; x++)
    for (let y = 0; y < SD; y++) {
      if (y >= shoreY(x) && !islet(x, y) && !bar(x, y)) z.water(x, y, "floor_water");
      else if (bar(x, y)) z.floor(x, y, "floor_sand_rock");
      else if (y < 12 + Math.round(Math.sin(x * 0.3) * 2)) z.floor(x, y, "floor_grass");
    }
  z.tryPut("palm", 57, 53);
  z.tryPut("skull", 54, 55);
  z.tryPut("mn_chest_epico", 56, 55);
  z.poi("cs_islote", "Islote del Tesoro", 56, 54, 3, "secreto", "Un banco de arena lleva a un islote con una palmera… y un cofre pirata.", 5);
  // El naufragio del Albatros
  for (const [id, x, y, r] of [["boat", 18, 40, 1], ["boat", 21, 41, 0], ["crate", 23, 39, 0], ["barrel", 16, 41, 0], ["mn_bones", 20, 43, 0], ["lifebuoy", 24, 41, 0], ["dc_crates", 17, 38, 0]] as Array<[string, number, number, Rot]>) z.tryPut(id, x, y, r);
  z.poi("cs_naufragio", "El Naufragio del Albatros", 20, 40, 5, "lugar", "Un barco partido en dos por la tormenta. La marea todavía saca cosas de su bodega.", 7);
  // El faro apagado (mirador sobre el acantilado)
  z.plateau(66, 6, 82, 20, 1, 91);
  z.plateau(71, 9, 80, 17, 2, 92);
  z.stairs(64, 14, 2, "piedra", true, 2, 1);
  z.stairs(69, 12, 2, "roca", true, 1, 2);
  z.tryPut("wd_mage_tower", 74, 11);
  z.poi("cs_faro", "Faro Apagado", 75, 13, 4, "vista", "Hace años que no alumbra. Desde arriba se ve toda la costa (se destapa su mapa).", 6);
  z.poi("cs_cueva", "Cueva del Contrabandista", 58, 31, 3, "cueva", "Huellas de botas y marcas de barriles arrastrados hacia adentro.", 5);
  // Aldea pesquera abandonada
  z.tryPut("wd_house_a", 6, 4);
  z.tryPut("wd_house_b", 13, 5);
  for (const [id, x, y] of [["dc_barrel", 11, 9], ["crate", 18, 8], ["fence_wood", 5, 10], ["fence_wood", 6, 10], ["dc_well", 10, 12], ["boat", 20, 12]] as Array<[string, number, number]>) z.tryPut(id, x, y);
  z.poi("cs_aldea", "Aldea Pesquera Abandonada", 12, 10, 5, "lugar", "Las redes siguen colgadas. Todos se fueron la misma noche.", 8);
  z.stone(COSTA, 46, 15);
  z.put("wd_sign", 38, 17, 0);
  const land = (x: number, y: number) => z.wild(x, y) && y < shoreY(x) - 1;
  z.scatter(["palm", "palm", "palm_plant", "dc_rock", "mn_drygrass"], 110, (x, y) => land(x, y) && y > 18);
  z.scatter(["dc_tree", "tree", "bush", "flowers", "mn_grass"], 90, (x, y) => land(x, y) && y <= 18);
  z.scatter(["mn_bones", "skull", "barrel"], 10, (x, y) => land(x, y) && y > 30);
  z.fillGaps(["palm_plant", "mn_drygrass", "bush", "dc_rock"], 4, 0.45);
  z.forest(["dc_tree", "tree", "palm", "rock"], 3, 0.6);
  return z.room(COSTA, "🌊 Costa de los Naufragios", "floor_sand");
}

// ════════════════════ cuevas escondidas ════════════════════
const CVW = 40;
const CVD = 36;

/**
 * Una cueva de una zona: túneles con su bioma, antorchas, la salida por abajo
 * (de vuelta a su zona) y un tesoro en lo más hondo.
 */
function cave(owner: string, name: string, biome: Biome, seed: number, parent: string, back: [number, number], parentName: string, poi: { id: string; name: string; desc: string }): Room {
  const B = BIOMES[biome];
  for (let attempt = 0; ; attempt++) {
    const z = new Zone(CVW, CVD, seed * 7 + attempt * 101);
    let open: boolean[][] = [];
    for (let x = 0; x < CVW; x++) {
      open.push([]);
      for (let y = 0; y < CVD; y++) open[x].push(x > 1 && y > 1 && x < CVW - 2 && y < CVD - 2 && z.r() < 0.57);
    }
    for (let it = 0; it < 4; it++) {
      const next = open.map((c) => [...c]);
      for (let x = 2; x < CVW - 2; x++)
        for (let y = 2; y < CVD - 2; y++) {
          let walls = 0;
          for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if ((dx || dy) && !open[x + dx][y + dy]) walls++;
          next[x][y] = walls < 5;
        }
      open = next;
    }
    // La entrada: un túnel desde la orilla de abajo hasta la cueva
    const ex = Math.floor(CVW / 2);
    for (let y = CVD - 1; y >= CVD - 6; y--) for (let dx = -1; dx <= 1; dx++) open[ex + dx][y] = true;
    const K = (x: number, y: number) => `${x},${y}`;
    const dist = new Map<string, number>([[K(ex, CVD - 1), 0]]);
    const q: Array<[number, number]> = [[ex, CVD - 1]];
    while (q.length) {
      const [x, y] = q.shift()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= CVW || ny >= CVD || !open[nx][ny] || dist.has(K(nx, ny))) continue;
        dist.set(K(nx, ny), dist.get(K(x, y))! + 1);
        q.push([nx, ny]);
      }
    }
    if (dist.size < 420 && attempt < 40) continue;
    for (let x = 0; x < CVW; x++)
      for (let y = 0; y < CVD; y++) {
        const k = K(x, y);
        if (!dist.has(k)) {
          z.tiles[k] = B.wall;
          z.noWalk.add(k);
        } else if (z.r() < 0.2) z.tiles[k] = B.floor2;
        else if (z.r() < 0.08 && B.patch.length) z.tiles[k] = B.patch[0];
      }
    // Salida por abajo, de vuelta a la zona
    z.exits.push({ x: ex - 1, y: CVD - 1, w: 3, d: 1, to: parent, at: back, label: `Salir a ${parentName}`, kind: "edge", dir: 0 });
    for (let y = CVD - 4; y < CVD; y++) for (let dx = -1; dx <= 1; dx++) z.keep.add(K(ex + dx, y));
    // El tesoro: en lo más hondo
    let far: [number, number] = [ex, CVD - 2];
    let fd = 0;
    for (const [k, d] of dist) if (d > fd) ((fd = d), (far = k.split(",").map(Number) as [number, number]));
    z.put("mn_chest_epico", far[0], far[1]);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) z.keep.add(K(far[0] + dx, far[1] + dy));
    z.poi(poi.id, poi.name, far[0], far[1], 2, "tesoro", poi.desc, 3);
    // Antorchas, lo que brilla, la decoración del bioma y rocas pegadas a las paredes
    const cells = [...dist.keys()].map((k) => k.split(",").map(Number) as [number, number]);
    const wallsAround = (x: number, y: number) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].filter(([dx, dy]) => !dist.has(K(x + dx, y + dy))).length;
    let lights = 0;
    for (const [x, y] of cells) {
      if (lights > 22 || z.r() > 0.08 || wallsAround(x, y) < 2) continue;
      if (z.tryPut(lights % 3 ? "mn_torch" : B.glow[lights % B.glow.length], x, y, 0, true)) lights++;
    }
    z.torches([[ex - 2, CVD - 3], [ex + 2, CVD - 3], [far[0] + 1, far[1] + 1]]);
    for (const [x, y] of cells) {
      if (z.r() > 0.09) continue;
      const w = wallsAround(x, y);
      if (w >= 3) z.tryPut(B.rocks[Math.floor(z.r() * B.rocks.length)], x, y);
      else if (w >= 1 && z.r() < 0.5) z.tryPut(B.deco[Math.floor(z.r() * B.deco.length)], x, y);
      else if (B.tuft && z.r() < 0.4) z.tryPut(B.tuft, x, y);
    }
    WORLD_SPAWN[owner] = [ex, CVD - 3];
    return z.room(owner, name, B.floor, { outdoor: false, cave: biome, wall: "wall_harbor" });
  }
}
export const cripta = (): Room => cave(CRIPTA, "⚱️ Cripta de Sahrim", "desierto", 401, DESIERTO, [12, 50], "Desierto de Sahrim", { id: "cr_tesoro", name: "Tesoro del Faraón", desc: "Un sarcófago abierto lleno de oro viejo." });
export const gruta = (): Room => cave(GRUTA, "💎 Gruta de Cristal", "cristal", 402, PICOS, [44, 7], "Picos Helados", { id: "gr_tesoro", name: "Corazón de la Gruta", desc: "Un cristal del tamaño de una casa, y a sus pies un cofre." });
export const cuevaCosta = (): Room => cave(CUEVA_COSTA, "🏴 Cueva del Contrabandista", "tierra", 403, COSTA, [58, 31], "Costa de los Naufragios", { id: "cc_tesoro", name: "Botín del Contrabandista", desc: "Barriles de contrabando y un cofre con candado roto." });
export const tharn = (): Room => cave(THARN, "🗝️ Catacumbas de Tharn", "ruinas", 404, RUINAS, [26, 10], "Ruinas de Tharn", { id: "th_tesoro", name: "Sarcófago de Tharn", desc: "El último rey de Tharn descansa aquí… con su tesoro." });
/** Las cuevas (para la lista de zonas de los administradores) */
export const CAVES = [
  { id: CRIPTA, name: "⚱️ Cripta de Sahrim", desc: "Cueva bajo el Desierto de Sahrim" },
  { id: GRUTA, name: "💎 Gruta de Cristal", desc: "Cueva en los Picos Helados" },
  { id: CUEVA_COSTA, name: "🏴 Cueva del Contrabandista", desc: "Cueva en la Costa de los Naufragios" },
  { id: THARN, name: "🗝️ Catacumbas de Tharn", desc: "Bajo las Ruinas de Tharn" },
];

// ════════════════════ Barrio de los Hogares (calles que crecen) ════════════════════
const BW = 52;
const BD = 48;
export interface Resident {
  login: string;
  name: string;
  /** Su cuarto está cerrado */
  locked?: boolean;
}

/**
 * La calle «k» (1, 2, 3…) con sus 12 casas. «residents» son los dueños de esas
 * casas en orden (null: terreno libre). «more»: hay otra calle después.
 */
export function street(k: number, residents: Array<Resident | null>, more: boolean): Room {
  const owner = streetId(k);
  const z = new Zone(BW, BD, 7700 + k * 13);
  if (k === 1) {
    z.edge("o", 22, 26, PLAZA, [PW - 3, 30], TOWN, "floor_cobble");
    z.edge("n", 24, 28, RUINAS, [26, 45], "Ruinas de Tharn", "floor_cobble");
  } else z.edge("o", 22, 26, streetId(k - 1), [BW - 3, 24], `Calle ${k - 1}`, "floor_cobble");
  if (more) z.edge("e", 22, 26, streetId(k + 1), [2, 24], `Calle ${k + 1}`, "floor_cobble");
  z.road(
    [
      [0, 24],
      [BW - 1, 24],
    ],
    3,
    "floor_cobble",
  );
  z.road(
    [
      [0, 38],
      [BW - 1, 38],
    ],
    3,
    "floor_cobble",
  );
  z.road(
    [
      [26, k === 1 ? 0 : 6],
      [26, BD - 2],
    ],
    3,
    "floor_cobble",
  );
  const kinds = ["wd_house_a", "wd_house_b", "wd_house_c"];
  for (let slot = 0; slot < LOTS_PER_STREET; slot++) {
    const lot = (k - 1) * LOTS_PER_STREET + slot;
    const sp = lotSpot(lot);
    const who = residents[slot];
    if (who) {
      // Su casa: la puerta lleva a su cuarto (y al salir regresas a esta puerta)
      z.building(kinds[(lot * 7 + who.login.length) % 3], sp.x, sp.y, 2, who.login, [-1, -1], `Casa de ${who.name}`, "floor_cobble", true);
      z.tryPut("dc_mailbox", sp.x + 3, sp.y + 4);
      z.tryPut(lot % 2 ? "dc_flowerpot" : "dc_rosebush", sp.x, sp.y + 4);
    } else {
      // Terreno libre: aquí vivirá el siguiente que llegue
      z.rect(sp.x, sp.y, sp.x + 3, sp.y + 3, "floor_soil", false);
      z.put("sale_sign", sp.x + 1, sp.y + 2);
      z.rect(sp.x + 2, sp.y + 4, sp.x + 2, sp.y + 5, "floor_cobble");
    }
  }
  // Directorio para visitar las casas de otros
  z.put("wd_board", 22, 26, 0);
  if (k === 1) z.stone(BARRIO, 29, 27);
  z.put("wd_sign", 23, 21, 0);
  for (let x = 3; x < BW; x += 7) {
    z.tryPut("mn_torch", x, 22, 0, true);
    z.tryPut("mn_torch", x, 36, 0, true);
  }
  z.scatter(["wd_magic_lamp", "wd_crystal", "wd_fairy_ring"], 5, () => true, true);
  z.scatter(["dc_tree", "dc_cherry", "bush", "hedge"], 50);
  z.scatter(["flowers", "dc_tulips", "dc_lavender", "dc_birdbath", "dc_barrel"], 30);
  z.fillGaps(["dc_tree", "dc_cherry", "bush", "hedge", "dc_lavender", "flowers"], 3);
  z.forest(["dc_tree", "tree", "dc_cherry", "hedge"], 4, 0.8);
  return z.room(owner, k === 1 ? "🏘️ Barrio de los Hogares" : `🏘️ Barrio de los Hogares · calle ${k}`, "floor_grass");
}

/** Constructores de las zonas fijas del mundo (se agregan a ZONES). Las calles las arma el servidor. */
export const WORLD_ROOMS: Record<string, () => Room> = {
  [PLAZA]: plaza,
  [MONTES]: montes,
  [VALLE]: valle,
  [BOSQUE]: bosque,
  [RUINAS]: ruinas,
  [LLANURAS]: llanuras,
  [DESIERTO]: desierto,
  [PICOS]: picos,
  [PANTANO]: pantano,
  [COLINAS]: colinas,
  [COSTA]: costa,
  [CRIPTA]: cripta,
  [GRUTA]: gruta,
  [CUEVA_COSTA]: cuevaCosta,
  [THARN]: tharn,
};
/** Caminos entre zonas del mapa (pares; para dibujar el mapa del mundo) */
export const WORLD_LINKS: Array<[string, string]> = [];
let worldReady = false;
/** Arma una vez todas las zonas para que STONE_SPAWN, POIS y WORLD_LINKS queden
 *  listos aunque nadie haya entrado. NO se hace al importar: en el servidor de
 *  Cloudflare eso cuenta como arranque del Worker (límite de CPU). */
export function initWorld(): void {
  if (worldReady) return;
  worldReady = true;
  for (const [id, f] of Object.entries(WORLD_ROOMS)) {
    const r = f();
    if (!WORLD_BY_ID[id]) continue;
    for (const e of r.exits ?? []) {
      const to = worldZoneOf(e.to);
      if (e.kind !== "edge" || !WORLD_BY_ID[to] || to === id) continue;
      if (!WORLD_LINKS.some(([a, b]) => (a === id && b === to) || (a === to && b === id))) WORLD_LINKS.push([id, to]);
    }
  }
  street(1, [], false);
}
