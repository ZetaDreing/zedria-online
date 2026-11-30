// Reglas del hotel (las usan el servidor y la página): cuartos, muebles,
// caminos y el look de los avatares. Sin dependencias de navegador ni servidor.

import { EYES, FACE_BY_ID, ITEM_BY_ID, PALETTE, SKINS, isHex, type FurniDef, type Hue, type WearSlot } from "./catalog";

export const ROOM_W = 10;
export const ROOM_D = 10;
/** Casilla de la puerta (donde aparece quien entra) */
export const DOOR = { x: 0, y: 0 };
/** La entrada de un cuarto (las zonas al aire libre tienen la suya) */
export const doorOf = (r?: Pick<Room, "door"> | null): { x: number; y: number } => r?.door ?? DOOR;

export interface Placed {
  uid: number;
  id: string;
  x: number;
  y: number;
  /** Hacia dónde mira: 0 abajo-izq., 1 abajo-der., 2 arriba-der., 3 arriba-izq.
   *  (en 1 y 3 se intercambian ancho y fondo) */
  r: Rot;
  /** Prendido (lámparas, tele, maquinita…) */
  on?: boolean;
  /** Granja: árbol frutal todavía chiquito */
  young?: boolean;
  /** Capa: cuánto se adelanta (+) o se atrasa (−) al dibujarse frente a lo
   *  que tiene al lado (se elige en el modo edición) */
  z?: number;
  /** Paredes divisorias: corrida hacia el frente (1) o hacia atrás (−1) de su casilla */
  o?: -1 | 1;
}

/** Paredes divisorias que se pueden correr al frente o atrás de su casilla */
export const SHIFT_RE = /^wall_(seg|win|door|corner)(_[a-z]+)?$/;
export const toShift = (v: unknown): -1 | 0 | 1 => (v === 1 ? 1 : v === -1 ? -1 : 0);

export type Rot = 0 | 1 | 2 | 3;
/** Capa válida (de −4 a 4, con dos decimales; lo que no se entienda, 0) */
export const toZ = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(Math.max(-4, Math.min(4, n)) * 100) / 100 : 0;
};
/** Giro válido (lo que no se entienda, 0) */
export const toRot = (v: unknown): Rot => (v === 1 || v === 2 || v === 3 ? v : 0);
/** Siguiente giro (un cuarto de vuelta) */
export const nextRot = (r: Rot): Rot => ((r + 1) % 4) as Rot;
/** Ancho y fondo ya girado */
export const rotSize = (def: FurniDef, r: Rot): [number, number] => (r % 2 ? [def.size[1], def.size[0]] : [def.size[0], def.size[1]]);

export interface Room {
  owner: string;
  ownerName: string;
  name: string;
  floor: string;
  wall: string;
  /** Pared derecha distinta (si no, la misma que la izquierda) */
  wallR?: string;
  /** Colores de los diseños pintables (#rrggbb) */
  floorTint?: string;
  wallTint?: string;
  wallRTint?: string;
  /** Moldura encima de las paredes (zoclo, lambrín, cenefa…) y su color */
  trim?: string;
  trimTint?: string;
  /** Casillas de pared pintadas aparte («l3» = izquierda, casilla 3; «r0» = derecha):
   *  «pared» o «pared#rrggbb» (pintable) */
  wallTiles?: Record<string, string>;
  locked: boolean;
  items: Placed[];
  /** Quién le dio like (logins) */
  likes?: string[];
  /** Tamaño (si no, 10 × 10). Las zonas comunes son más grandes */
  w?: number;
  d?: number;
  /** Zona común (casino…): nadie la edita, es de todos */
  zone?: string;
  /** Piso distinto en algunas casillas («x,y» → piso), p. ej. agua o muelle.
   *  En los cuartos el dueño los pinta: «piso» o «piso#rrggbb» (pintable) */
  tiles?: Record<string, string>;
  /** Casillas que no se pueden pisar (el agua) */
  noWalk?: string[];
  /** Terreno elevado: «x,y» → nivel (1…3). Los niveles se separan con acantilados */
  heights?: Record<string, number>;
  /** Escaleras: «x,y» → hacia dónde sube (0: −x, 1: −y, 2: +x, 3: +y). Unen un nivel con el de arriba */
  ramps?: Record<string, number>;
  /** Estilo de cada escalera («piedra», «madera~a»…: ~a/~b = mitad baja/alta de una larga) */
  rampStyle?: Record<string, string>;
  /** Al aire libre: sin paredes; el piso sigue más allá de las orillas */
  outdoor?: boolean;
  /** Dónde aparece quien entra (si no, la puerta de siempre) */
  door?: { x: number; y: number };
  /** Mundo abierto: casillas que llevan a otro lugar (orillas del mapa y puertas) */
  exits?: Exit[];
  /** Zona del mundo abierto (al aire libre, con cámara que sigue y piedra de viaje) */
  world?: string;
  /** Granja: los cultivos («x,y» → cultivo y etapa) y si llueve */
  crops?: Record<string, { c: string; s: number; l?: number; w?: 1 }>;
  rain?: boolean;
  /** Granja: temporada (cambia el pasto y los árboles), hierba/piedras/silvestres
   *  («x,y» → imagen), animales, máquinas trabajando y si hoy hay festival */
  season?: string;
  props?: Record<string, string>;
  animals?: Array<{ id: number; kind: string; name: string; hx: number; hy: number; rad: number; ready?: string; h: number; petted?: boolean }>;
  work?: Record<string, { e: string; done: number }>;
  fest?: boolean;
  /** Mina: de qué zona es la cueva (cambia la pared y la luz) y si es un piso oscuro */
  cave?: string;
  dark?: boolean;
  nextUid: number;
}

/**
 * Salida a otro lugar del mundo: al terminar de caminar sobre una de sus
 * casillas te lleva a «to» y apareces en «at». «to» puede ser «~casa» (tu
 * cuarto) o «~granja» (tu granja): cada quien llega a la suya.
 */
export interface Exit {
  x: number;
  y: number;
  w?: number;
  d?: number;
  to: string;
  at: [number, number];
  /** Lo que dice la marca («Plaza de Zedria», «Casino»…) */
  label: string;
  /** edge: orilla del mapa (flechas) · door: puerta (tapete) */
  kind: "edge" | "door";
  /** Hacia dónde apuntan las flechas (orillas): 0 +y, 1 +x, 2 −y, 3 −x */
  dir?: Rot;
  /** Puertas a «~casa»/«~granja»: dónde reapareces al salir (frente a esta puerta) */
  back?: [number, number];
  /**
   * Puerta de un edificio: el uid del edificio y dónde queda la puerta respecto a
   * él. Si un administrador mueve el edificio, la puerta (y su «back») se mueve con él.
   */
  link?: { uid: number; dx: number; dy: number; bdx?: number; bdy?: number };
}

/**
 * Lo que corrieron las puertas a lo largo del frente de su edificio (uid del
 * edificio → columna de la puerta, contando desde la orilla del edificio)
 */
export function shiftDoors(exits: Exit[] | undefined, doors: Record<string, number> | undefined): Exit[] | undefined {
  if (!exits || !doors) return exits;
  return exits.map((e) => {
    const dx = e.link ? doors[String(e.link.uid)] : undefined;
    if (!e.link || !Number.isInteger(dx)) return e;
    return { ...e, link: { ...e.link, dx: dx!, ...(e.link.bdx !== undefined ? { bdx: dx! } : {}) } };
  });
}

/** Las puertas que van pegadas a un edificio, en el lugar donde quedó el edificio */
export function relinkExits(exits: Exit[] | undefined, items: Placed[]): Exit[] | undefined {
  if (!exits) return exits;
  return exits.map((e) => {
    if (!e.link) return e;
    const it = items.find((i) => i.uid === e.link!.uid);
    if (!it) return e;
    const { dx, dy, bdx, bdy } = e.link;
    return { ...e, x: it.x + dx, y: it.y + dy, ...(bdx !== undefined && bdy !== undefined ? { back: [it.x + bdx, it.y + bdy] as [number, number] } : {}) };
  });
}
export const exitAt = (r: Pick<Room, "exits"> | null | undefined, x: number, y: number): Exit | null =>
  r?.exits?.find((e) => x >= e.x && y >= e.y && x < e.x + (e.w ?? 1) && y < e.y + (e.d ?? 1)) ?? null;

export interface Look {
  skin: Hue;
  /** Color de la pupila (EYES o libre); si falta, el gris de siempre */
  eyeColor?: Hue;
  /** Rostro (FACE_STYLES); si falta, el normal */
  faceStyle?: string;
  hair: string;
  hairColor: Hue;
  top: string;
  topColor: Hue;
  bottom: string;
  bottomColor: Hue;
  shoes: string;
  shoesColor: Hue;
  hat: string | null;
  hatColor: Hue;
  headacc: string | null;
  headaccColor: Hue;
  /** Cara: maquillajes (opcional: los looks viejos no lo traen) */
  face?: string | null;
  faceColor?: Hue;
  ear: string | null;
  earColor: Hue;
  neck: string | null;
  neckColor: Hue;
  wrist: string | null;
  wristColor: Hue;
  hand: string | null;
  handColor: Hue;
  /** Segundo color de las prendas que lo tienen (por lugar) */
  c2?: Partial<Record<WearSlot, Hue>>;
  /** Tercer color (prendas de tres colores, como el pelo carey) */
  c3?: Partial<Record<WearSlot, Hue>>;
}

export const DEFAULT_LOOK: Look = {
  skin: 0,
  hair: "hair_short",
  hairColor: 1,
  top: "top_tee",
  topColor: 8,
  bottom: "bottom_pants",
  bottomColor: 0,
  shoes: "shoes_sneakers",
  shoesColor: 4,
  hat: null,
  hatColor: 5,
  headacc: null,
  headaccColor: 10,
  face: null,
  faceColor: 5,
  ear: null,
  earColor: 3,
  neck: null,
  neckColor: 5,
  wrist: null,
  wristColor: 3,
  hand: null,
  handColor: 5,
};

export function newRoom(owner: string, ownerName: string): Room {
  return { owner, ownerName, name: `Cuarto de ${ownerName}`, floor: "floor_wood", wall: "wall_plain", locked: false, items: [], nextUid: 1 };
}

// ════════════════════ muebles ════════════════════

export function furniDef(id: string): FurniDef | null {
  const d = ITEM_BY_ID[id];
  return d && d.kind === "furni" ? d : null;
}

export function footprint(def: FurniDef, x: number, y: number, r: Rot): Array<[number, number]> {
  const [w, d] = rotSize(def, r);
  const out: Array<[number, number]> = [];
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) out.push([x + i, y + j]);
  return out;
}

/** ¿Se puede poner (o mover) aquí? Devuelve el motivo si no. */
/** Ancho y fondo del cuarto */
export const roomSize = (r: Pick<Room, "w" | "d">): [number, number] => [r.w ?? ROOM_W, r.d ?? ROOM_D];

export function placeError(room: Room, id: string, x: number, y: number, r: Rot, ignoreUid = -1): string | null {
  const [RW, RD] = roomSize(room);
  const def = furniDef(id);
  if (!def) return "Ese mueble no existe";
  const tiles = footprint(def, x, y, r);
  for (const [tx, ty] of tiles) {
    if (tx < 0 || ty < 0 || tx >= RW || ty >= RD) return "Se sale del cuarto";
    if (!def.rug && tx === DOOR.x && ty === DOOR.y) return "No tapes la puerta";
  }
  const key = new Set(tiles.map(([a, b]) => `${a},${b}`));
  for (const p of room.items) {
    if (p.uid === ignoreUid) continue;
    const pd = furniDef(p.id);
    if (!pd) continue;
    // Un tapete solo choca con otro tapete; un mueble solo con otro mueble
    if (!!pd.rug !== !!def.rug) continue;
    if (footprint(pd, p.x, p.y, p.r).some(([a, b]) => key.has(`${a},${b}`))) return "Ya hay algo ahí";
  }
  return null;
}

/** Cuántos de cada mueble hay puestos en el cuarto */
export function placedCounts(room: Room): Record<string, number> {
  const c: Record<string, number> = {};
  for (const p of room.items) c[p.id] = (c[p.id] ?? 0) + 1;
  return c;
}

// ════════════════════ caminar ════════════════════

export interface Grid {
  /** Casillas con un mueble (no se puede pasar) */
  blocked: Set<string>;
  /** Casillas para sentarse: dirección en la que mira quien se sienta */
  seats: Map<string, number>;
  w: number;
  d: number;
  /** Niveles del terreno y escaleras (si hay) */
  h?: Record<string, number>;
  ramps?: Record<string, number>;
}

/** Hacia dónde sube cada escalera */
export const RAMP_DIRS: Array<[number, number]> = [
  [-1, 0],
  [0, -1],
  [1, 0],
  [0, 1],
];
/** Máximo de niveles del terreno */
export const MAX_LEVEL = 3;

/** Tipos de escalera (la de mano solo existe corta) */
export const STAIR_STYLES: Array<{ id: string; name: string; long: boolean }> = [
  { id: "piedra", name: "Piedra", long: true },
  { id: "madera", name: "Madera", long: true },
  { id: "troncos", name: "Troncos", long: true },
  { id: "roca", name: "Roca natural", long: true },
  { id: "musgo", name: "Piedra con musgo", long: true },
  { id: "marmol", name: "Mármol", long: true },
  { id: "sendero", name: "Rampa de pasto", long: true },
  { id: "mano", name: "Escalera de mano", long: false },
];
export const STAIR_IDS = new Set(STAIR_STYLES.map((s) => s.id));

/** Cuánto sube (en niveles) el centro de una escalera: corta a la mitad; larga ¼ y ¾ */
export function rampLift(style: string | undefined): number {
  if (style?.endsWith("~a")) return 0.25;
  if (style?.endsWith("~b")) return 0.75;
  return 0.5;
}

/**
 * ¿Se puede pasar de una casilla a la de al lado? Al mismo nivel sí; a otro nivel
 * solo por una escalera que sube justo hacia allá (o bajándola).
 */
export function stepOk(grid: Pick<Grid, "h" | "ramps">, ax: number, ay: number, bx: number, by: number): boolean {
  if (!grid.h) return true;
  const ha = grid.h[`${ax},${ay}`] ?? 0;
  const hb = grid.h[`${bx},${by}`] ?? 0;
  if (ha === hb) return true;
  if (Math.abs(ha - hb) !== 1 || (ax !== bx && ay !== by)) return false;
  const ra = grid.ramps?.[`${ax},${ay}`];
  const rb = grid.ramps?.[`${bx},${by}`];
  // Subiendo: la escalera está abajo y apunta hacia la de arriba
  if (hb > ha && ra !== undefined && RAMP_DIRS[ra][0] === bx - ax && RAMP_DIRS[ra][1] === by - ay) return true;
  if (ha > hb && rb !== undefined && RAMP_DIRS[rb][0] === ax - bx && RAMP_DIRS[rb][1] === ay - by) return true;
  return false;
}

/**
 * Direcciones (como en Habbo): 0 = arriba-derecha (hacia -y), 1 = derecha (+x -y),
 * 2 = abajo-derecha (+x), 3 = abajo (+x +y), 4 = abajo-izquierda (+y),
 * 5 = izquierda (-x +y), 6 = arriba-izquierda (-x), 7 = arriba (-x -y).
 */
export const DIRS: Array<[number, number]> = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

export function dirTo(dx: number, dy: number): number {
  const k = DIRS.findIndex(([a, b]) => a === Math.sign(dx) && b === Math.sign(dy));
  return k < 0 ? 4 : k;
}

export function gridOf(room: Room): Grid {
  const blocked = new Set<string>();
  const seats = new Map<string, number>();
  for (const p of room.items) {
    const def = furniDef(p.id);
    if (!def || def.rug || def.pass) continue;
    for (const [x, y] of footprint(def, p.x, p.y, p.r)) {
      const k = `${x},${y}`;
      // Los asientos miran hacia el frente: normal → +y (4), girado → +x (2)
      // Al sentarse mira hacia donde mira el asiento
      if (def.sit) seats.set(k, [4, 2, 0, 6][p.r] ?? 4);
      else blocked.add(k);
    }
  }
  for (const k of room.noWalk ?? []) blocked.add(k);
  const [w, d] = roomSize(room);
  const hasH = !!room.heights && Object.keys(room.heights).length > 0;
  return { blocked, seats, w, d, ...(hasH ? { h: room.heights, ramps: room.ramps ?? {} } : {}) };
}

/**
 * Camino más corto (8 direcciones, sin cortar esquinas). Por un asiento solo
 * se puede terminar, no pasar. Devuelve las casillas SIN la de salida, o null.
 * Si la casilla elegida no se puede pisar (un mueble, alguien parado ahí) y
 * `nearest` está activo, va a la libre más cercana (hasta 2 casillas).
 */
/**
 * Camino en LÍNEA RECTA (horizontal, vertical o diagonal pura) con las mismas
 * reglas que findPath; null si no es recto o algo lo tapa. Se prefiere a la
 * búsqueda (que puede zigzaguear con el mismo largo) y así el jugador puede
 * empezar a caminar en su pantalla sin esperar al servidor: los dos calculan
 * exactamente el mismo camino.
 */
export function straightPath(grid: Grid, from: { x: number; y: number }, to: { x: number; y: number }, occupied: Set<string> = new Set()): Array<[number, number]> | null {
  const dx = Math.sign(to.x - from.x);
  const dy = Math.sign(to.y - from.y);
  const ax = Math.abs(to.x - from.x);
  const ay = Math.abs(to.y - from.y);
  if ((ax && ay && ax !== ay) || (!ax && !ay)) return null;
  const goal = `${to.x},${to.y}`;
  const out: Array<[number, number]> = [];
  let x = from.x;
  let y = from.y;
  for (let i = 0; i < Math.max(ax, ay); i++) {
    const nx = x + dx;
    const ny = y + dy;
    const k = `${nx},${ny}`;
    if (nx < 0 || ny < 0 || nx >= grid.w || ny >= grid.d || grid.blocked.has(k)) return null;
    if (k !== goal && (grid.seats.has(k) || occupied.has(k))) return null;
    if (k === goal && occupied.has(k)) return null;
    if (dx && dy && (grid.blocked.has(`${x + dx},${y}`) || grid.blocked.has(`${x},${y + dy}`))) return null;
    if (grid.h && (!stepOk(grid, x, y, nx, ny) || (dx && dy && (!stepOk(grid, x, y, x + dx, y) || !stepOk(grid, x, y, x, y + dy))))) return null;
    out.push([nx, ny]);
    x = nx;
    y = ny;
  }
  return out;
}

export function findPath(
  grid: Grid,
  from: { x: number; y: number },
  to: { x: number; y: number },
  occupied: Set<string> = new Set(),
  nearest = false,
): Array<[number, number]> | null {
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < grid.w && y < grid.d;
  const start = `${from.x},${from.y}`;
  const target = `${to.x},${to.y}`;
  const reachable = inside(to.x, to.y) && !grid.blocked.has(target) && !occupied.has(target);
  if (!reachable) {
    if (!nearest || !inside(to.x, to.y)) return null;
    // La libre más cercana a donde tocó (y de ellas, la más cerca de donde está)
    const near = (x: number, y: number) => Math.max(Math.abs(x - to.x), Math.abs(y - to.y)) * 100 + Math.hypot(x - from.x, y - from.y);
    // Probar en orden de cercanía hasta encontrar una a la que se llegue
    const cands: Array<[number, number]> = [];
    for (let y = 0; y < grid.d; y++)
      for (let x = 0; x < grid.w; x++) {
        const k = `${x},${y}`;
        if (grid.blocked.has(k) || occupied.has(k) || grid.seats.has(k)) continue;
        if (Math.max(Math.abs(x - to.x), Math.abs(y - to.y)) <= 2) cands.push([x, y]);
      }
    cands.sort((a, b) => near(a[0], a[1]) - near(b[0], b[1]));
    for (const [x, y] of cands) {
      const p = findPath(grid, from, { x, y }, occupied);
      if (p) return p;
    }
    return null;
  }
  const goal = target;
  if (start === goal) return [];
  const prev = new Map<string, string>([[start, ""]]);
  const q: Array<[number, number]> = [[from.x, from.y]];
  const free = (x: number, y: number) => {
    const k = `${x},${y}`;
    return inside(x, y) && !grid.blocked.has(k) && (k === goal || (!grid.seats.has(k) && !occupied.has(k)));
  };
  while (q.length) {
    const [x, y] = q.shift()!;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      const k = `${nx},${ny}`;
      if (prev.has(k) || !free(nx, ny)) continue;
      // En diagonal, no por la esquina de un mueble
      if (dx && dy && (grid.blocked.has(`${x + dx},${y}`) || grid.blocked.has(`${x},${y + dy}`))) continue;
      // Terreno con niveles: solo por escaleras (y sin cortar esquinas de un acantilado)
      if (grid.h && (!stepOk(grid, x, y, nx, ny) || (dx && dy && (!stepOk(grid, x, y, x + dx, y) || !stepOk(grid, x, y, x, y + dy))))) continue;
      prev.set(k, `${x},${y}`);
      if (k === goal) {
        const out: Array<[number, number]> = [];
        let c = k;
        while (c && c !== start) {
          const [a, b] = c.split(",").map(Number);
          out.unshift([a, b]);
          c = prev.get(c)!;
        }
        return out;
      }
      q.push([nx, ny]);
    }
  }
  return null;
}

/** Velocidad al caminar */
export const STEP_MS = 380;

// ════════════════════ avatar ════════════════════

/** Ranura de una prenda (también las nuevas que agregue el streamer) */
const slotOf = (id: string): WearSlot | null => {
  const d = ITEM_BY_ID[id];
  return d && d.kind === "wear" ? d.slot : null;
};

/** Arregla un look que llega de la página (y quita lo que no es suyo) */
export function cleanLook(raw: unknown, owns: (id: string) => boolean): Look {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Look>;
  /** Sugerencia (número) o color libre «#rrggbb» */
  const hue = (v: unknown, n: number): Hue | undefined => (isHex(v) ? v.toLowerCase() : Number.isInteger(v) && (v as number) >= 0 && (v as number) < n ? (v as number) : undefined);
  const color = (v: unknown, def: Hue) => hue(v, PALETTE.length) ?? def;
  const wear = (v: unknown, slot: WearSlot, def: string) => (typeof v === "string" && slotOf(v) === slot && owns(v) ? v : def);
  /** Accesorio: vacío si no hay o no es suyo */
  const opt = (v: unknown, slot: WearSlot): string | null => (v === null || v === undefined ? null : wear(v, slot, "") || null);
  return {
    skin: hue(r.skin, SKINS.length) ?? 0,
    eyeColor: hue(r.eyeColor, EYES.length) ?? 0,
    ...(typeof r.faceStyle === "string" && FACE_BY_ID[r.faceStyle] && r.faceStyle !== "normal" ? { faceStyle: r.faceStyle } : {}),
    hair: wear(r.hair, "hair", DEFAULT_LOOK.hair),
    hairColor: color(r.hairColor, DEFAULT_LOOK.hairColor),
    top: wear(r.top, "top", DEFAULT_LOOK.top),
    topColor: color(r.topColor, DEFAULT_LOOK.topColor),
    bottom: wear(r.bottom, "bottom", DEFAULT_LOOK.bottom),
    bottomColor: color(r.bottomColor, DEFAULT_LOOK.bottomColor),
    shoes: wear(r.shoes, "shoes", DEFAULT_LOOK.shoes),
    shoesColor: color(r.shoesColor, DEFAULT_LOOK.shoesColor),
    hat: opt(r.hat, "hat"),
    hatColor: color(r.hatColor, DEFAULT_LOOK.hatColor),
    headacc: opt(r.headacc, "headacc"),
    headaccColor: color(r.headaccColor, DEFAULT_LOOK.headaccColor),
    face: opt(r.face, "face"),
    faceColor: color(r.faceColor, DEFAULT_LOOK.faceColor ?? 5),
    ear: opt(r.ear, "ear"),
    earColor: color(r.earColor, DEFAULT_LOOK.earColor),
    neck: opt(r.neck, "neck"),
    neckColor: color(r.neckColor, DEFAULT_LOOK.neckColor),
    wrist: opt(r.wrist, "wrist"),
    wristColor: color(r.wristColor, DEFAULT_LOOK.wristColor),
    hand: opt(r.hand, "hand"),
    handColor: color(r.handColor, DEFAULT_LOOK.handColor),
    ...(() => {
      const c2: Partial<Record<WearSlot, Hue>> = {};
      const src = (r.c2 && typeof r.c2 === "object" ? r.c2 : {}) as Record<string, unknown>;
      for (const sl of ["hair", "top", "bottom", "shoes", "hat", "headacc", "face", "ear", "neck", "wrist", "hand"] as WearSlot[]) {
        const v = hue(src[sl], PALETTE.length);
        if (v !== undefined) c2[sl] = v;
      }
      return Object.keys(c2).length ? { c2 } : {};
    })(),
    ...(() => {
      const c3: Partial<Record<WearSlot, Hue>> = {};
      const src = (r.c3 && typeof r.c3 === "object" ? r.c3 : {}) as Record<string, unknown>;
      for (const sl of ["hair", "top", "bottom", "shoes", "hat", "headacc", "face", "ear", "neck", "wrist", "hand"] as WearSlot[]) {
        const v = hue(src[sl], PALETTE.length);
        if (v !== undefined) c3[sl] = v;
      }
      return Object.keys(c3).length ? { c3 } : {};
    })(),
  };
}

/** ¿Es gratis? (precio 0 en el catálogo base) */
export const isFree = (id: string) => (ITEM_BY_ID[id]?.price ?? 1) === 0;


/** Texto del chat del hotel: corto y sin cosas raras */
export function cleanSay(text: unknown): string {
  return String(text ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

// ════════════════════ filtro de groserías ════════════════════
// Se tapan con asteriscos (también con acentos, mayúsculas o letras repetidas).

const BAD = [
  "puta", "puto", "putos", "putas", "pendejo", "pendeja", "pendejos", "verga", "vergas", "chinga", "chingada", "chingado",
  "chingas", "chingues", "culero", "culera", "culeros", "mamon", "mamona", "pinche", "joto", "jotos", "maricon", "maricones",
  "marica", "zorra", "perra", "cabron", "cabrona", "cabrones", "mierda", "coño", "gilipollas", "imbecil", "estupido",
  "estupida", "idiota", "malparido", "hijueputa", "hdp", "ptm", "alv", "vrg", "nmms", "pndj", "culo", "panocha", "pito",
  "fuck", "fucking", "shit", "bitch", "nigga", "nigger", "faggot", "retard", "cunt", "whore", "slut",
];
const norm = (w: string) =>
  w
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/[@]/g, "a")
    .replace(/\$/g, "s")
    .replace(/[^a-zñ]/g, "")
    .replace(/(.)\1+/g, "$1");
const BAD_SET = new Set(BAD.map(norm));

/** Tapa las groserías: «pendejo» → «p******» */
export function censor(text: string): string {
  return text.replace(/[\p{L}\p{N}@$]+/gu, (w) => (BAD_SET.has(norm(w)) ? w[0] + "*".repeat(Math.max(1, w.length - 1)) : w));
}
