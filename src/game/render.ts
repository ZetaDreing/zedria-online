// Dibujo del hotel en un <canvas>: piso, paredes, muebles y avatares en vista
// isométrica, pixel por pixel (sin suavizado). Las imágenes están en
// src/hotel/art/ (ver ARTE.md para cambiarlas por arte original).

import { KARA } from "./kara-fx";
import * as FX from "./particles";
import { EMOTE_BY_KIND, EXPR_BY_ID, EXPR_MS, EYES, FACE_BY_ID, ITEM_BY_ID, PALETTE, SKINS, TRIM_BY_ID, currentCustom, hueHex, wearFit, type Hue, type StyleDef, type WearDef, type WearSlot } from "@/hotel/catalog";
import { gameHour } from "@/hotel/fishing";
import { SEASON_ART } from "@/hotel/farm-extra";
import { BIOMES, BOSS_BY_ID, MON_BY_ID, STATUE_FACE, WEAPONS, runeCross, statueChain, statueOk, type Biome, type PuzzleKind } from "@/hotel/mining";
import { NPC_BY_ID, type NpcDef } from "@/hotel/npcs";
import { DOOR, ROOM_D, ROOM_W, STEP_MS, footprint, furniDef, roomSize, rotSize, type Look, type Rot, type Placed, type Room, exitAt, rampLift, dirTo } from "@/hotel/model";

export const TW = 64;
export const TH = 32;
const HW = TW / 2;
const HH = TH / 2;
export const WALL_H = 112;
/** Muebles que alumbran de noche cuando están prendidos */
const LIGHTS = new Set(["lamp_post", "campfire", "dc_lamp", "dc_campfire"]);

// ════════════════════ luces y sombras ════════════════════

/** Calidad de los gráficos: «bajo» quita las sombras del sol (para celulares lentos) */
export type Gfx = "alto" | "medio" | "bajo";
const GFX_KEY = "ht-gfx";
function autoGfx(): Gfx {
  try {
    const v = localStorage.getItem(GFX_KEY);
    if (v === "alto" || v === "medio" || v === "bajo") return v;
  } catch {
    /* sin almacenamiento: se decide solo */
  }
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4;
  return coarse ? (cores >= 6 ? "medio" : "bajo") : "alto";
}
let gfx: Gfx = typeof window === "undefined" ? "alto" : autoGfx();
export const graphics = (): Gfx => gfx;
export function setGraphics(q: Gfx): void {
  gfx = q;
  try {
    localStorage.setItem(GFX_KEY, q);
  } catch {
    /* no se guarda: solo esta vez */
  }
}
/** Resolución del mapa de luz y del de sombras (más bajo = más rápido y más suave) */
const GFX_RES: Record<Gfx, number> = { alto: 0.5, medio: 0.34, bajo: 0.25 };
/** Zoom del cuadro que se dibuja (pixeles de pantalla por pixel del cuarto) */
let viewScale = 1;
/** Resolución de los mapas de luz y sombra: con la cámara lejos, menos (se ven igual de suaves) */
const gfxRes = () => GFX_RES[gfx] * Math.min(1, Math.max(0.35, viewScale));

/** Todo lo que alumbra: color, qué tan lejos y a qué altura está el foco */
const LIGHT_DEFS: Record<string, { col: [number, number, number]; rad: number; h: number; fire?: boolean; flicker?: number; indoor?: number }> = {
  mn_chest_epico: { col: [200, 140, 255], rad: 80, h: 30 },
  mn_chest_legend: { col: [255, 210, 110], rad: 95, h: 30 },
  mn_chest_mitico: { col: [140, 200, 255], rad: 110, h: 30 },
  mn_chest: { col: [255, 220, 120], rad: 90, h: 30 },
  lamp_post: { col: [255, 226, 170], rad: 160, h: 66 },
  dc_lamp: { col: [255, 226, 170], rad: 160, h: 66 },
  campfire: { col: [255, 176, 100], rad: 175, h: 14, fire: true },
  dc_campfire: { col: [255, 176, 100], rad: 175, h: 14, fire: true },
  lamp: { col: [255, 214, 150], rad: 120, h: 40, indoor: 0.5 },
  lamp_pink: { col: [255, 180, 210], rad: 120, h: 40, indoor: 0.5 },
  k_stove_rustico: { col: [140, 190, 255], rad: 70, h: 36, flicker: 0.3, indoor: 0.3 },
  k_stove_moderno: { col: [140, 190, 255], rad: 70, h: 36, flicker: 0.3, indoor: 0.3 },
  k_stove_retro: { col: [140, 190, 255], rad: 70, h: 36, flicker: 0.3, indoor: 0.3 },
  k_stove_industrial: { col: [140, 190, 255], rad: 70, h: 36, flicker: 0.3, indoor: 0.3 },
  cat_lamp: { col: [190, 170, 255], rad: 105, h: 40, indoor: 0.5 },
  cat_lamp_pink: { col: [255, 190, 225], rad: 105, h: 40, indoor: 0.5 },
  cat_lamp_blue: { col: [170, 235, 255], rad: 105, h: 40, indoor: 0.5 },
  cat_candles: { col: [255, 190, 110], rad: 85, h: 20, fire: true },
  cat_candles_pink: { col: [255, 190, 110], rad: 85, h: 20, fire: true },
  cat_candles_blue: { col: [255, 190, 110], rad: 85, h: 20, fire: true },
  lamp_mint: { col: [190, 255, 225], rad: 120, h: 40, indoor: 0.5 },
  neon_live: { col: [255, 80, 130], rad: 100, h: 30, flicker: 0.25, indoor: 0.45 },
  ring_light: { col: [255, 252, 240], rad: 120, h: 44, indoor: 0.5 },
  jukebox: { col: [255, 150, 200], rad: 95, h: 34, flicker: 0.5, indoor: 0.45 },
  vending: { col: [200, 230, 255], rad: 90, h: 40, indoor: 0.35 },
  candelabra: { col: [255, 190, 110], rad: 110, h: 34, fire: true },
  pumpkin_lantern: { col: [255, 170, 70], rad: 90, h: 14, fire: true },
  tv: { col: [140, 190, 255], rad: 95, h: 20, flicker: 1, indoor: 0.4 },
  arcade: { col: [230, 120, 255], rad: 90, h: 34, flicker: 0.4, indoor: 0.45 },
  pc_desk: { col: [130, 200, 255], rad: 90, h: 26, indoor: 0.35 },
  slot_machine: { col: [255, 200, 90], rad: 80, h: 30, flicker: 0.5, indoor: 0.35 },
  casino_sign: { col: [255, 110, 170], rad: 110, h: 40, flicker: 0.3, indoor: 0.4 },
  // Mina (alumbran en la oscuridad de la cueva)
  mn_torch: { col: [255, 170, 90], rad: 165, h: 46, fire: true },
  mn_support: { col: [255, 200, 120], rad: 120, h: 50, flicker: 0.3 },
  mn_entrance: { col: [255, 196, 110], rad: 190, h: 30 },
  mn_crystal: { col: [120, 220, 255], rad: 130, h: 30, flicker: 0.2 },
  mn_mushroom: { col: [90, 240, 200], rad: 95, h: 12, flicker: 0.15 },
  mn_glowcrystal: { col: [90, 255, 140], rad: 125, h: 30, flicker: 0.18 },
  mn_glowcrystal_h: { col: [110, 200, 255], rad: 125, h: 30, flicker: 0.18 },
  mn_glowcrystal_l: { col: [255, 130, 70], rad: 120, h: 30, flicker: 0.2 },
  mn_shroom_pink: { col: [255, 120, 200], rad: 100, h: 18, flicker: 0.15 },
  mn_shroom_blue: { col: [100, 170, 255], rad: 100, h: 18, flicker: 0.15 },
  mn_ember: { col: [255, 120, 50], rad: 90, h: 4, fire: true },
  mn_furnace: { col: [255, 140, 60], rad: 150, h: 16, fire: true },
  mn_elevator: { col: [255, 226, 150], rad: 95, h: 80 },
  mn_flower_glow: { col: [255, 140, 220], rad: 105, h: 24, flicker: 0.15 },
  mn_cactus: { col: [255, 210, 140], rad: 60, h: 30, flicker: 0.1 },
  mn_reeds: { col: [170, 255, 120], rad: 60, h: 30, flicker: 0.2 },
  mn_shroom_giant: { col: [120, 230, 255], rad: 130, h: 40, flicker: 0.12 },
  mn_shroom_giant2: { col: [220, 120, 255], rad: 130, h: 40, flicker: 0.12 },
  mn_crystal_pink: { col: [255, 140, 210], rad: 125, h: 30, flicker: 0.2 },
  mn_glowcrystal_v: { col: [170, 90, 255], rad: 120, h: 30, flicker: 0.2 },
  mn_obelisk: { col: [190, 110, 255], rad: 130, h: 60, flicker: 0.3 },
  mn_brazier: { col: [255, 160, 70], rad: 165, h: 34, fire: true },
  mn_mural: { col: [255, 220, 140], rad: 80, h: 40, flicker: 0.1 },
  mn_plate: { col: [120, 230, 255], rad: 70, h: 2, flicker: 0.1 },
  mn_altar: { col: [255, 230, 150], rad: 150, h: 20, flicker: 0.15 },
  mn_pz_fire: { col: [255, 150, 60], rad: 150, h: 40, flicker: 0.3 },
  mn_merchant: { col: [255, 210, 120], rad: 130, h: 30, flicker: 0.2 },
  wd_stone: { col: [120, 220, 255], rad: 110, h: 72, flicker: 0.15 },
  // Magia de Zedria
  wd_crystal: { col: [190, 150, 255], rad: 120, h: 50, flicker: 0.15 },
  wd_runestone: { col: [120, 220, 255], rad: 95, h: 40, flicker: 0.2 },
  wd_magic_lamp: { col: [130, 210, 255], rad: 150, h: 70, flicker: 0.12 },
  wd_cauldron: { col: [140, 255, 120], rad: 105, h: 30, flicker: 0.25 },
  wd_portal: { col: [190, 140, 255], rad: 160, h: 44, flicker: 0.2 },
  wd_fairy_ring: { col: [255, 160, 230], rad: 85, h: 6, flicker: 0.2 },
  wd_mage_tower: { col: [255, 210, 140], rad: 200, h: 90, flicker: 0.1 },
  tv_potions: { col: [220, 170, 255], rad: 80, h: 50, flicker: 0.2 },
  tv_crystal_ball: { col: [190, 150, 255], rad: 90, h: 34, flicker: 0.2 },
  tv_candles: { col: [255, 190, 110], rad: 110, h: 80, fire: true },
  ex_lantern_post: { col: [255, 196, 120], rad: 150, h: 64, fire: true },
  ex_string_lights: { col: [255, 210, 150], rad: 140, h: 70, flicker: 0.1 },
  mn_lever_rojo: { col: [255, 90, 80], rad: 60, h: 20 },
  mn_lever_azul: { col: [90, 150, 255], rad: 60, h: 20 },
  mn_lever_verde: { col: [100, 230, 110], rad: 60, h: 20 },
  mn_lever_amarillo: { col: [255, 220, 80], rad: 60, h: 20 },
};

/** Velocidad al caminar en el cuarto en el que estás (en la mina es más rápida) */
let walkStep = STEP_MS;
export function setWalkStep(ms: number): void {
  walkStep = ms;
}

/**
 * El sol según la hora (al aire libre): de dónde vienen las sombras y qué tan
 * largas y fuertes son. En la mañana se van a un lado, al mediodía son cortas,
 * en la tarde se van al otro y de noche casi no hay (solo la luna). Adentro hay
 * una luz fija de la ventana.
 */
function sunAt(room: Room): { sx: number; sy: number; a: number } {
  if (!room.outdoor) return { sx: 0.3, sy: 0.22, a: 0.16 };
  const h = gameHour(Date.now());
  if (h < 6 || h > 18.5) return { sx: -0.3, sy: 0.26, a: 0.07 };
  const t = (h - 12.25) / 6.25;
  const len = 0.22 + 1.05 * t * t;
  let a = 0.3 * Math.min(1, (6.25 - Math.abs(h - 12.25)) * 1.1);
  if (room.rain) a *= 0.35;
  return { sx: t * 1.05, sy: 0.16 + 0.3 * len, a };
}

let shadowCv: HTMLCanvasElement | null = null;
/** Lo que necesita cada sombra para dibujarse en el mapa de sombras */
type Caster = (sg: CanvasRenderingContext2D, sun: { sx: number; sy: number }) => void;

/** Temporada del cuarto que se está dibujando (solo la granja la trae) */
let curSeason: string | null = null;
const seasonName = (id: string): string | null => (curSeason && SEASON_ART[id]?.includes(curSeason) ? `${id}_${curSeason}` : null);
/**
 * Formato del avatar: hojas de cuadros de 32×32 (2 filas: de frente y de
 * espaldas). Se ven al doble (64×64 en el cuarto a zoom 1). Los pies van en el
 * pixel (16, 26) de cada cuadro. Columnas: parado, los pasos que quieras
 * (2 o más) y sentado al final.
 */
export const AVATAR = { cell: 32, scale: 2, footX: 16, footY: 26 } as const;
/** Pixeles de pantalla del cuadro por encima de los pies */
const AV_TOP = AVATAR.footY * AVATAR.scale;

interface SheetGeom {
  fw: number;
  fh: number;
  s: number;
  fx: number;
  fy: number;
  cols: number;
}

/** Medidas de una hoja del avatar (acepta también el formato anterior de 40×72) */
function sheetGeom(w: number, h: number): SheetGeom {
  if (w === 160 && h === 144) return { fw: 40, fh: 72, s: 1, fx: 20, fy: 68, cols: 4 };
  const fh = h / 2;
  const fw = fh; // cuadros cuadrados
  const s = (AVATAR.cell * AVATAR.scale) / fw;
  return { fw, fh, s, fx: fw / 2, fy: fh * (AVATAR.footY / AVATAR.cell), cols: Math.max(1, Math.floor(w / fw)) };
}

/** Columna de la hoja: 0 parado, 3 sentado (la última), 1–2 caminando (con `phase` recorre todos los pasos) */
function sheetCol(frame: number, cols: number, phase?: number): number {
  if (frame === 0 || cols < 2) return 0;
  if (frame === 3) return cols - 1;
  const n = Math.max(1, cols - 2);
  if (phase === undefined || n === 2) return Math.min(cols - 2, frame);
  return 1 + (Math.floor(phase * n) % n);
}

// ════════════════════ imágenes ════════════════════

const cache = new Map<string, HTMLImageElement | null>();
const loadedCbs = new Set<() => void>();
/** Avisa cada vez que termina de cargar una imagen (para volver a dibujar) */
export function onSpritesLoaded(fn: () => void): () => void {
  loadedCbs.add(fn);
  return () => loadedCbs.delete(fn);
}

/**
 * De dónde sale cada imagen: una dirección (arte del streamer), null (no existe:
 * se usa el respaldo, p. ej. la vista girada) o undefined (la que viene con la página).
 */
type ArtSource = (name: string) => string | null | undefined;
let artSource: ArtSource = () => undefined;

/** Cambia de dónde salen las imágenes (y vuelve a cargar todo) */
export function setArtSource(fn: ArtSource): void {
  artSource = fn;
  cache.clear();
  tintCache.clear();
  for (const f of loadedCbs) f();
}

/** La imagen que viene con la página */
export function bundledArtUrl(name: string): string {
  // Vite convierte esto en la lista de imágenes de la carpeta (y las publica)
  return new URL(`../hotel/art/${name}.png`, import.meta.url).href;
}

/** Dirección de una imagen: la del streamer si la cambió, o la que viene con la página */
export function artUrl(name: string): string {
  return artSource(name) ?? bundledArtUrl(name);
}

/** ¿Esa imagen no existe? (ya se intentó y falló, o el catálogo dice que no hay) */
function missing(name: string): boolean {
  return cache.has(name) && cache.get(name) === null;
}

/** Imagen por nombre de archivo (sin .png). null mientras carga o si no existe */
// (los efectos cargan sus hojas de animación con el mismo cargador del arte)
queueMicrotask(() => FX.setFxLoader(img));
/** Sube cada vez que llega (o falla) una imagen: el piso guardado se vuelve a pintar */
let artGen = 0;
export function img(name: string): HTMLImageElement | null {
  if (cache.has(name)) {
    const i = cache.get(name)!;
    return i && i.complete && i.naturalWidth ? i : null;
  }
  const src = artSource(name);
  if (src === null) {
    cache.set(name, null);
    return null;
  }
  const i = new Image();
  if (src && /^https?:/.test(src)) i.crossOrigin = "anonymous";
  i.onload = () => {
    artGen++;
    for (const f of loadedCbs) f();
  };
  i.onerror = () => {
    cache.set(name, null);
    artGen++;
    for (const f of loadedCbs) f();
  };
  i.src = src ?? bundledArtUrl(name);
  cache.set(name, i);
  return null;
}

/**
 * Vista de un mueble girado. Si el arte nuevo no trae esa vista, se usa otra:
 * la 1 es la 0 en espejo, la 2 es la 0 y la 3 es la 2 (o la 1) en espejo.
 */
export function furniImage(id: string, r: Rot, on = false): { im: HTMLImageElement; mirror: boolean } | null {
  // Prendido: su imagen «_on» (si no hay, la normal)
  if (on) {
    const im = img(`${id}_${r}_on`);
    if (im) return { im, mirror: false };
    if (!missing(`${id}_${r}_on`)) return furniImage(id, r);
  }
  const tries: Array<[number, boolean]> = [[r, false]];
  if (r === 1) tries.push([0, true]);
  if (r === 2) tries.push([0, false]);
  if (r === 3) tries.push([1, false], [2, true], [0, true]);
  for (const [k, m] of tries) {
    const im = img(`${id}_${k}`);
    if (im) return { im, mirror: m };
    if (!missing(`${id}_${k}`)) return null; // aún carga: se espera
  }
  return null;
}

const tintCache = new Map<string, HTMLCanvasElement>();
/** La imagen en grises pintada de un color (multiplicando) */
/**
 * Imagen pintada con un color (piel o el que eligió el jugador). Solo se pintan
 * los pixeles GRISES (blanco = el color tal cual, gris = sombra); los de color
 * se quedan como están. Así una prenda o un personaje puede traer detalles de
 * color fijo (ojos, logos, un personaje completo) junto con partes pintables.
 */
function tinted(name: string, color: string, soft = 0): HTMLCanvasElement | null {
  const key = `${name}|${color}|${soft}`;
  const hit = tintCache.get(key);
  if (hit) return hit;
  const base = img(name);
  if (!base) return null;
  const c = document.createElement("canvas");
  c.width = base.naturalWidth;
  c.height = base.naturalHeight;
  const g = c.getContext("2d")!;
  g.drawImage(base, 0, 0);
  try {
    const d = g.getImageData(0, 0, c.width, c.height);
    const px = d.data;
    const n = parseInt(color.replace("#", ""), 16);
    const cr = (n >> 16) & 255;
    const cg = (n >> 8) & 255;
    const cb = n & 255;
    for (let i = 0; i < px.length; i += 4) {
      if (!px[i + 3]) continue;
      const r = px[i];
      const gg = px[i + 1];
      const b = px[i + 2];
      // Tiene color: se queda. En la piel (soft) los tonos casi grises, como el
      // rubor, también se pintan, para que sigan al tono de piel que sea
      if (Math.max(r, gg, b) - Math.min(r, gg, b) > (soft || 3)) continue;
      px[i] = (r * cr) / 255;
      px[i + 1] = (gg * cg) / 255;
      px[i + 2] = (b * cb) / 255;
    }
    g.putImageData(d, 0, 0);
  } catch {
    // Sin permiso para leer pixeles: se pinta todo
    g.globalCompositeOperation = "multiply";
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(base, 0, 0);
  }
  // Con colores libres (arrastrando el selector) salen muchos: se olvidan los más viejos
  if (tintCache.size > 600) for (const k of [...tintCache.keys()].slice(0, 200)) tintCache.delete(k);
  tintCache.set(key, c);
  return c;
}

// ════════════════════ coordenadas ════════════════════

/** Vértice de arriba de la casilla (x, y), relativo al origen del cuarto */
export function iso(x: number, y: number): [number, number] {
  return [(x - y) * HW, (x + y) * HH];
}

// ════════════════════ terreno con niveles ════════════════════
/** Cuánto sube cada nivel (pixeles) */
export const LEVEL_PX = 32;
let curHeights: Record<string, number> | null = null;
let curRamps: Record<string, number> | null = null;
let curRampStyle: Record<string, string> | null = null;
/** Nivel de una casilla del cuarto que se está dibujando */
export function levelAt(x: number, y: number): number {
  return curHeights?.[`${x},${y}`] ?? 0;
}
/** Altura (pixeles) del centro de una casilla: en una escalera, lo que sube su escalón */
function zTile(x: number, y: number): number {
  const k = `${x},${y}`;
  return ((curHeights![k] ?? 0) + (curRamps?.[k] !== undefined ? rampLift(curRampStyle?.[k]) : 0)) * LEVEL_PX;
}
/** Altura (pixeles) del piso en un punto; entre casillas, se mezcla (subir una escalera se ve suave) */
export function zAt(x: number, y: number): number {
  if (!curHeights) return 0;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  if (fx < 1e-3 && fy < 1e-3) return zTile(x0, y0);
  let z = 0;
  let w = 0;
  for (const [ax, ay, k] of [
    [x0, y0, (1 - fx) * (1 - fy)],
    [x0 + 1, y0, fx * (1 - fy)],
    [x0, y0 + 1, (1 - fx) * fy],
    [x0 + 1, y0 + 1, fx * fy],
  ]) {
    if (k < 1e-3) continue;
    z += zTile(ax, ay) * k;
    w += k;
  }
  return w ? z / w : 0;
}
/** Para fuera de drawRoom (etiquetas, clics): el terreno de este cuarto */
export function useTerrain(room: Pick<Room, "heights" | "ramps" | "rampStyle"> | null | undefined): void {
  curHeights = room?.heights && Object.keys(room.heights).length ? room.heights : null;
  curRamps = curHeights ? room?.ramps ?? null : null;
  curRampStyle = curHeights ? room?.rampStyle ?? null : null;
}

/** Casilla bajo un punto (relativo al origen del cuarto) */
export function tileAt(px: number, py: number): [number, number] {
  const fx = py / TH + px / TW;
  const fy = py / TH - px / TW;
  // Terreno elevado: la casilla de arriba se ve más arriba (un nivel = una casilla en diagonal)
  if (curHeights) {
    for (let lv = 3; lv >= 1; lv--) {
      const tx = Math.floor(fx + lv);
      const ty = Math.floor(fy + lv);
      if ((curHeights[`${tx},${ty}`] ?? 0) === lv) return [tx, ty];
    }
  }
  return [Math.floor(fx), Math.floor(fy)];
}

/** Tamaño total del dibujo del cuarto (para encuadrarlo) */
export function roomBounds(room?: Pick<Room, "w" | "d"> | null): { left: number; top: number; width: number; height: number } {
  const [RW, RD] = room ? roomSize(room) : [ROOM_W, ROOM_D];
  const left = -RD * HW;
  const right = RW * HW;
  const top = -WALL_H - 8;
  const bottom = (RW + RD) * HH + 70;
  return { left, top, width: right - left, height: bottom - top };
}

// ════════════════════ avatares ════════════════════

export interface AvState {
  login: string;
  name: string;
  /** Título que luce (debajo del nombre) y etiqueta de su gremio */
  title?: string;
  guild?: string;
  /** Mascota que lo sigue */
  pet?: string;
  look: Look;
  /** Casilla de salida y camino */
  x: number;
  y: number;
  path: Array<[number, number]>;
  t0: number;
  dir: number;
  sit: number;
  bubble?: { text: string; at: number };
  wave?: number;
  /** Gesto que se queda (bailar, reír, sentarse en el piso) hasta que camine */
  emote?: string;
  emoteAt?: number;
  /** Con quién es el gesto (abrazo, beso, chocar las cinco) */
  emoteTo?: string;
  /** Expresión de la cara (por unos segundos) */
  expr?: string;
  exprAt?: number;
  /** Pescando: a qué casilla de agua lanzó y en qué va (esperando o peleando) */
  fish?: { tx: number; ty: number; st: "wait" | "bite" | "fight"; at: number };
  /** Cuánto dura cada paso de su camino (corriendo, menos) */
  step?: number;
  /** Caminos que el propio jugador ya empezó a caminar sin esperar al servidor
   * (cuando el servidor contesta el mismo camino, no se vuelve a arrancar) */
  preds?: string[];
  /** Número del último paso pedido (lo que el servidor conteste de antes ya no cuenta) */
  predQ?: number;
  /** Voltereta: cuándo empezó */
  roll?: number;
}

/** Gesto activo (reír dura 4 s; bailar y sentarse, hasta que camine) */
export function activeEmote(a: AvState, now: number): string | null {
  if (!a.emote || a.path.length && now - a.t0 < a.path.length * (a.step ?? walkStep)) return null;
  const ms = EMOTE_BY_KIND[a.emote]?.ms ?? 0;
  if (ms && now - (a.emoteAt ?? 0) > ms) return null;
  return a.emote;
}

/** ¿Qué avatar está en ese punto (unidades del cuarto)? El de más adelante */
export function avatarAt(avatars: AvState[], px: number, py: number, now: number): AvState | null {
  let best: AvState | null = null;
  let bestKey = -Infinity;
  for (const a of avatars) {
    const p = avPos(a, now);
    const [sx, sy] = iso(p.x, p.y);
    const feet = sy + HH;
    if (px < sx - 14 || px > sx + 14 || py < feet - 46 || py > feet + 4) continue;
    const key = p.x + p.y;
    if (key > bestKey) {
      bestKey = key;
      best = a;
    }
  }
  return best;
}

/** Dónde va ahora (con decimales mientras camina) y hacia dónde mira */
export function avPos(a: AvState, now: number): { x: number; y: number; dir: number; moving: boolean; step: number; phase?: number } {
  if (!a.path.length) return { x: a.x, y: a.y, dir: a.dir, moving: false, step: 0 };
  const t = (now - a.t0) / (a.step ?? walkStep);
  if (t >= a.path.length) {
    const [x, y] = a.path[a.path.length - 1];
    return { x, y, dir: a.sit >= 0 ? a.sit : a.dir, moving: false, step: 0 };
  }
  const k = Math.max(0, Math.floor(t));
  const from = k === 0 ? [a.x, a.y] : a.path[k - 1];
  const to = a.path[k];
  const f = t - k;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dir = DIR_OF[`${Math.sign(dx)},${Math.sign(dy)}`] ?? a.dir;
  return { x: from[0] + dx * f, y: from[1] + dy * f, dir, moving: true, step: Math.floor(t * 2) % 2, phase: t };
}

const DIR_OF: Record<string, number> = { "0,-1": 0, "1,-1": 1, "1,0": 2, "1,1": 3, "0,1": 4, "-1,1": 5, "-1,0": 6, "-1,-1": 7 };

/** ¿Al terminar está sentado? */
export function isSitting(a: AvState, now: number): boolean {
  return a.sit >= 0 && (!a.path.length || now - a.t0 >= a.path.length * (a.step ?? walkStep));
}

/** Dibuja un avatar con los pies en (cx, cy) */
/** Lo que va pegado a la cabeza */
const HEAD_SLOTS = new Set<WearSlot>(["hair", "ear", "hat", "headacc", "face"]);

/** Expresión que tiene puesta ahorita (o null) */
export function activeExpr(a: AvState, now: number): string | null {
  if (a.expr && now - (a.exprAt ?? 0) < EXPR_MS) return a.expr;
  // La cara del gesto que está haciendo (abrazar: feliz; llorar; dormir…)
  const emo = activeEmote(a, now);
  return emo ? EMOTE_BY_KIND[emo]?.face ?? null : null;
}

export function drawAvatar(g: CanvasRenderingContext2D, look: Look, cx: number, cy: number, dir: number, frame: number, phase?: number, expr?: string | null) {
  // La cara: una expresión del momento, el rostro elegido o la de siempre
  const ex = expr && EXPR_BY_ID[expr] ? EXPR_BY_ID[expr] : null;
  const fs = !ex && look.faceStyle && FACE_BY_ID[look.faceStyle] && look.faceStyle !== "normal" ? FACE_BY_ID[look.faceStyle] : null;
  const faceName = ex ? `expr_${ex.id}` : fs ? `face_${fs.id}` : "face";
  const eyesName = ex ? (ex.eyes ? `expr_${ex.id}_eyes` : null) : fs ? (fs.eyes ? `eyes_${fs.id}` : null) : "eyes";
  const back = dir === 7 || dir === 0 || dir === 6;
  const mirror = dir === 4 || dir === 5 || dir === 6;
  const row = back ? 1 : 0;
  // Capas de atrás hacia adelante. La cabeza va encima de la ropa (estilo chibi)
  const skin = hueHex(look.skin, SKINS);
  /** Capa: imagen, color (null = como viene) y de qué prenda es (para su ajuste) */
  /** …y si va pegada a la cabeza (se mueve con ella al caminar) */
  type Layer = [string, string | null, string | null, boolean?];
  const wear = (slot: WearSlot): Layer[] => {
    const id = look[slot];
    if (!id) return [];
    const def = ITEM_BY_ID[id];
    const color = hueHex((look as unknown as Record<string, Hue>)[`${slot}Color`], PALETTE);
    const onHead = HEAD_SLOTS.has(slot);
    const out: Layer[] = [[id, def && def.kind === "wear" && !def.tint ? null : color, id, onHead]];
    // Segundo color: otra hoja encima, pintada del segundo color
    if (def && def.kind === "wear" && def.tint2 !== undefined) out.push([`${id}_2`, hueHex(look.c2?.[slot] ?? def.tint2, PALETTE, 4), id, onHead]);
    // Tercer color: otra hoja más encima
    if (def && def.kind === "wear" && def.tint3 !== undefined) out.push([`${id}_3`, hueHex(look.c3?.[slot] ?? def.tint3, PALETTE, 4), id, onHead]);
    return out;
  };
  // Lo que el streamer puso «detrás» (en esta vista) va antes que el cuerpo; lo «oculto» no va
  const place = (slot: WearSlot): "front" | "back" | "hide" => {
    const id = look[slot];
    const f = id ? wearFit(id) : null;
    return (back ? f?.b : f?.f) ?? "front";
  };
  const SLOT_ORDER: WearSlot[] = ["shoes", "bottom", "top", "wrist", "neck", "face", "hair", "ear", "hat", "headacc", "hand"];
  const front = (slot: WearSlot): Layer[] => (place(slot) === "front" ? wear(slot) : []);
  const layers: Layer[] = [
    ...SLOT_ORDER.filter((sl) => place(sl) === "back").flatMap(wear),
    ["body", skin, null],
    ...front("shoes"),
    ...front("bottom"),
    ...front("top"),
    ...front("wrist"),
    ...front("neck"),
    ["head", skin, null, true],
    [faceName, null, null, true],
    ...(eyesName ? [[eyesName, hueHex(look.eyeColor, EYES), null, true] as Layer] : []),
    ...front("face"),
    ...front("hair"),
    ...front("ear"),
    ...front("hat"),
    ...front("headacc"),
    ...front("hand"),
  ];
  g.save();
  g.imageSmoothingEnabled = false;
  g.translate(Math.round(cx), Math.round(cy));
  if (mirror) g.scale(-1, 1);
  // Al caminar la cabeza (y lo que lleva puesto) baja un pixel en un paso sí y en otro no
  const bob = sheetCol(frame, 4, phase) === 1 ? 1 : 0;
  for (const [name, color, item, onHead] of layers) {
    const src = color ? tinted(name, color, item === null && (name === "body" || name === "head") ? 48 : 0) : img(name);
    if (!src) continue;
    const w = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
    const h = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
    const k = sheetGeom(w, h);
    const col = sheetCol(frame, k.cols, phase);
    const dy = onHead && bob ? (bob * k.fw * k.s) / 32 : 0;
    // Ajuste del streamer (mover y cambiar tamaño), alrededor del centro del cuadro
    const fit = item ? wearFit(item) : null;
    if (fit) {
      const unit = (k.fw * k.s) / 32;
      const px = (k.fw / 2 - k.fx) * k.s;
      const py = (k.fh / 2 - k.fy) * k.s;
      const x0 = px + (-k.fx * k.s - px) * fit.s + fit.x * unit;
      const y0 = py + (-k.fy * k.s - py) * fit.s + fit.y * unit + dy;
      g.drawImage(src, col * k.fw, row * k.fh, k.fw, k.fh, x0, y0, k.fw * k.s * fit.s, k.fh * k.s * fit.s);
      continue;
    }
    g.drawImage(src, col * k.fw, row * k.fh, k.fw, k.fh, -k.fx * k.s, -k.fy * k.s + dy, k.fw * k.s, k.fh * k.s);
  }
  g.restore();
}

// ════════════════════ cuarto ════════════════════

export interface DrawOpts {
  room: Room;
  avatars: AvState[];
  now: number;
  me: string;
  hover: [number, number] | null;
  /** A dónde mandaste caminar (marca que se desvanece) */
  target?: { x: number; y: number; at: number } | null;
  /** Mueble fantasma mientras se coloca o se mueve */
  ghost: { id: string; x: number; y: number; r: Rot; ok: boolean; why?: string; pending?: boolean } | null;
  /** Construyendo: rejilla tenue en el piso */
  grid?: boolean;
  /** Construyendo: lo que está bajo el puntero (se resalta) */
  hot?: number | null;
  /** uid del mueble seleccionado (o que se está moviendo: no se dibuja) */
  selected: number | null;
  moving: number | null;
  /** Casillas que alcanza la herramienta de la granja (bajo el puntero) */
  marks?: Array<[number, number]> | null;
  /** Mina: monstruos, golpes, números de daño y grietas de las rocas */
  mine?: MineDraw | null;
}

// ════════════════════ mina ════════════════════

export interface MineMon {
  id: number;
  k: string;
  /** Nivel del monstruo */
  lv?: number;
  /** Invocación de este jugador (esqueleto, lobo) */
  ally?: string;
  hp: number;
  max: number;
  /** A dónde va y de dónde viene (para dibujar el paso) */
  x: number;
  y: number;
  px: number;
  py: number;
  t0: number;
  ms: number;
  dis?: boolean;
  hitAt?: number;
  deadAt?: number;
  /** Hacia dónde mira en pantalla (-1 izquierda, 1 derecha) */
  face?: number;
  /** Preparando un golpe: desde cuándo, cuánto dura y hacia dónde (para esquivarlo) */
  tellAt?: number;
  tellMs?: number;
  tellDir?: number;
  /** El arrebato del golpe (pegue o falle) */
  lungeAt?: number;
  /** Jefe: aturdido hasta… */
  stunUntil?: number;
  /** Jefe con animaciones: la del ataque en curso (cuándo empezó, la carga y cuánto se sostiene) */
  anim?: { name: string; at: number; wind: number; hold: number };
  /** Jefe: se desvaneció (parpadeo) / volvió a aparecer */
  hideAt?: number;
  showAt?: number;
}

/** Jefes con hojas de animación (mo_<id>_<anim>_<i>): cuántos cuadros tiene cada una */
export const BOSS_ANIMS: Record<string, Record<string, number>> = {
  boss_caballero: { idle: 4, move: 4, swing: 4, cast: 3, hurt: 1, stun: 2, death: 8 },
};
/** Cuánto dura la muerte de un jefe animado (luego se desvanece) */
export const BOSS_DEATH_MS = 1760;

/** Proyectil del jefe que viaja por las casillas */
export interface BossProj {
  vis: string;
  dir: number;
  /** x,y,x,y… */
  path: number[];
  /** Cuándo sale de la primera casilla y cuánto tarda en cada una */
  t0: number;
  step: number;
  /** Flota quieto en la primera casilla desde `from` hasta que sale */
  hover: boolean;
  from: number;
}
/** Jefe: casillas donde va a caer un golpe (se marcan antes) */
export interface BossWarn {
  k: string;
  /** x,y,x,y… */
  tiles: number[];
  /** Cuándo se avisó y cuándo cae (reloj de performance) */
  from: number;
  at: number;
  /** Color de lo que cae */
  col?: string;
}
export interface MineFx {
  k: "num" | "rock" | "poof" | "heal" | "spark" | "ring" | "star" | "rise" | "zone" | "bolt" | "aura" | "spell" | "boom";
  /** spell: el elemento (fire, ice, storm, dark, holy…) y si es una definitiva */
  el?: string;
  big?: boolean;
  x: number;
  y: number;
  at: number;
  /** zone: casillas (x,y,x,y…) · bolt: a dónde llega */
  tiles?: number[];
  x2?: number;
  y2?: number;
  /** aura: a quién sigue */
  login?: string;
  text?: string;
  col?: string;
  crit?: boolean;
}
export interface MineSwing {
  login: string;
  /** Golpe de una invocación (sale del monstruo aliado) */
  ally?: number;
  dir: number;
  w: string;
  c: string;
  at: number;
  /** Dibujo del arma o pico (si no viene, se busca por el color) */
  img?: string;
}
export interface MineDraw {
  mons: Map<number, MineMon>;
  fx: MineFx[];
  swings: MineSwing[];
  /** Rocas golpeadas: lo que les queda (0..1) y cuándo se les pegó */
  cracks: Map<number, { left: number; at: number }>;
  /** Quién recibió un golpe y cuándo (parpadea) */
  hurt: Map<string, number>;
  /** Sacudida de la pantalla (golpes fuertes, cuando te pegan) */
  shake?: { at: number; amp: number; ms: number };
  /** Golpes del jefe que vienen */
  warn?: BossWarn[];
  /** Proyectiles del jefe (espadas, orbes) */
  proj?: BossProj[];
  /** Espadas que flotan esperando a que las lance */
  hov?: Array<{ x: number; y: number; from: number; until: number }>;
  /** Zonas de habilidades (fuego, veneno, trampas…) */
  fields?: Array<{ id: number; tiles: number[]; until: number; col: string; fx: string }>;
  /** Destello de toda la pantalla (definitivas) */
  flash?: { col: string; at: number; ms: number };
  /** Monstruo marcado como blanco (ataques y habilidades le apuntan) */
  target?: number;
  /** Sala del acertijo del piso */
  puzzle?: PuzzleDraw | null;
}

/** Lo que se dibuja en el piso para que el acertijo se entienda */
export interface PuzzleDraw {
  kind: PuzzleKind;
  cx: number;
  cy: number;
  uids: number[];
  altar: number | null;
  reset: number | null;
  size: number;
  link: boolean;
  solved: boolean;
  solvedAt?: number;
  /** Braseros: uid → [cuándo se apaga, cuánto dura] (-1: ya no se apaga) */
  lit: Map<number, [number, number]>;
  /** Palancas: uid → desde cuándo brilla (el mural enseñando el orden, o al jalarla) */
  glow: Map<number, { at: number; col: string }>;
  /** Runas / estatuas: piezas que acaban de cambiar (onda) */
  flip: Map<number, number>;
  /** Palancas: equivocación (todo parpadea en rojo) */
  wrongAt?: number;
}

const PZ_LEVER_COL = ["#ff5a4a", "#4a8aff", "#5ae05a", "#ffd84a"];
export const puzzleLeverCol = (i: number): string => PZ_LEVER_COL[i] ?? "#ffffff";

/** Rombo de una casilla, un poco más chico (para que se vean los bordes entre placas) */
function tileInset(g: CanvasRenderingContext2D, x: number, y: number, k: number) {
  const [sx, sy] = iso(x, y);
  const cy = sy + HH;
  g.beginPath();
  g.moveTo(sx, cy - HH * k);
  g.lineTo(sx + HW * k, cy);
  g.lineTo(sx, cy + HH * k);
  g.lineTo(sx - HW * k, cy);
  g.closePath();
}

/**
 * Sala del acertijo: el borde de la zona, qué placas cambia la que señalas,
 * hacia dónde mira cada estatua, cuánto le queda a cada brasero…
 */
function drawPuzzleFloor(g: CanvasRenderingContext2D, room: Room, pz: PuzzleDraw, now: number, hover: [number, number] | null): void {
  const byUid = new Map(room.items.map((i) => [i.uid, i]));
  const items = pz.uids.map((u) => byUid.get(u)).filter((p): p is Placed => !!p);
  // Borde de la zona (hormigas que caminan) mientras no se resuelva; al resolverse, un destello
  {
    const fade = pz.solved ? Math.max(0, 1 - (now - (pz.solvedAt ?? 0)) / 1400) : 1;
    if (fade > 0) {
      const [ax, ay] = iso(pz.cx - 2, pz.cy - 2);
      const [bx, by] = iso(pz.cx + 3, pz.cy - 2);
      const [cx2, cy2] = iso(pz.cx + 3, pz.cy + 3);
      const [dx, dy] = iso(pz.cx - 2, pz.cy + 3);
      g.save();
      g.globalAlpha = pz.solved ? fade : 0.55 + 0.2 * Math.sin(now / 400);
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      g.lineTo(cx2, cy2);
      g.lineTo(dx, dy);
      g.closePath();
      g.setLineDash([6, 4]);
      g.lineDashOffset = -now / 60;
      g.lineWidth = pz.solved ? 3 : 2;
      g.strokeStyle = pz.solved ? "#fff4c0" : "#e0b860";
      g.stroke();
      g.restore();
    }
  }
  if (pz.kind === "runas") {
    const size = pz.size || 3;
    // Placas prendidas: brillo azul que respira; apagadas: hueco oscuro
    items.forEach((p, i) => {
      tileInset(g, p.x, p.y, 0.86);
      g.fillStyle = p.on ? `rgba(120, 230, 255, ${0.16 + 0.08 * Math.sin(now / 300 + i)})` : "rgba(10, 8, 20, 0.28)";
      g.fill();
    });
    // La que señalas (o la que vas a pisar): cuáles cambiarían y cómo quedarían
    if (!pz.solved && hover) {
      const i = items.findIndex((p) => p.x === hover[0] && p.y === hover[1]);
      if (i >= 0) {
        for (const k of runeCross(i, size)) {
          const p = items[k];
          if (!p) continue;
          const will = !p.on;
          tileInset(g, p.x, p.y, 0.8);
          g.fillStyle = will ? "rgba(140, 240, 255, 0.38)" : "rgba(60, 20, 40, 0.5)";
          g.fill();
          g.setLineDash([3, 2]);
          g.lineDashOffset = -now / 80;
          g.lineWidth = 1.5;
          g.strokeStyle = will ? "#c8f8ff" : "#ff8a9a";
          g.stroke();
          g.setLineDash([]);
          // Flechita: se prende (arriba) o se apaga (abajo)
          const [sx, sy] = iso(p.x, p.y);
          const yy = Math.round(sy + HH - 1 + Math.sin(now / 160) * 1.5);
          g.fillStyle = will ? "#e8ffff" : "#ffb0b8";
          if (will) {
            g.fillRect(Math.round(sx) - 1, yy - 3, 3, 1);
            g.fillRect(Math.round(sx) - 2, yy - 2, 5, 1);
            g.fillRect(Math.round(sx), yy - 1, 1, 4);
          } else {
            g.fillRect(Math.round(sx), yy - 3, 1, 4);
            g.fillRect(Math.round(sx) - 2, yy + 1, 5, 1);
            g.fillRect(Math.round(sx) - 1, yy + 2, 3, 1);
          }
        }
      }
    }
  }
  if (pz.kind === "estatuas") {
    const altar = pz.altar !== null ? byUid.get(pz.altar) : undefined;
    // Cadena entre estatuas que giran juntas
    if (pz.link && !pz.solved) {
      items.forEach((p, i) => {
        const j = statueChain(i, items.length, true)[1];
        const q = j !== undefined ? items[j] : undefined;
        if (!q) return;
        const [ax, ay] = iso(p.x + 0.5, p.y + 0.5);
        const [bx, by] = iso(q.x + 0.5, q.y + 0.5);
        g.save();
        g.setLineDash([2, 3]);
        g.lineWidth = 1.5;
        g.strokeStyle = "rgba(200, 190, 255, 0.55)";
        g.beginPath();
        g.moveTo(ax, ay);
        g.lineTo(bx, by);
        g.stroke();
        g.restore();
      });
    }
    // Mirada de cada estatua: un camino de luz de 2 casillas (verde si apunta al altar)
    for (const p of items) {
      const [fx, fy] = STATUE_FACE[((p.r % 4) + 4) % 4];
      const ok = statueOk(p.x, p.y, p.r, pz.cx, pz.cy);
      const col = ok ? "#7af08a" : "#ff8a6a";
      for (let k = 1; k <= 2; k++) {
        const tx = p.x + fx * k;
        const ty = p.y + fy * k;
        if (altar && tx === altar.x && ty === altar.y) break;
        const pulse = 0.5 + 0.5 * Math.sin(now / 180 - k * 1.2);
        tileInset(g, tx, ty, k === 1 ? 0.55 : 0.35);
        g.fillStyle = ok ? `rgba(120, 240, 140, ${0.2 + 0.25 * pulse})` : `rgba(255, 140, 110, ${0.12 + 0.18 * pulse})`;
        g.fill();
        g.lineWidth = 1;
        g.strokeStyle = col;
        g.stroke();
      }
    }
    // Alrededor del altar: una muesca por estatua que ya lo mira
    if (altar) {
      const okN = items.filter((p) => statueOk(p.x, p.y, p.r, pz.cx, pz.cy)).length;
      const [sx, sy] = iso(altar.x, altar.y);
      for (let k = 0; k < items.length; k++) {
        const a = (k / items.length) * Math.PI * 2 - Math.PI / 2;
        const x = Math.round(sx + Math.cos(a) * 22);
        const y = Math.round(sy + HH + Math.sin(a) * 11);
        g.fillStyle = "#1a1420";
        g.fillRect(x - 3, y - 2, 6, 5);
        g.fillStyle = k < okN ? "#8af09a" : "#5a5464";
        g.fillRect(x - 2, y - 1, 4, 3);
      }
    }
  }
  if (pz.kind === "braseros") {
    for (const p of items) {
      const [sx, sy] = iso(p.x, p.y);
      const cx = sx;
      const cy = sy + HH;
      const l = pz.lit.get(p.uid);
      g.save();
      g.lineWidth = 3;
      // Aro de fondo
      g.strokeStyle = "rgba(20, 14, 20, 0.6)";
      g.beginPath();
      g.ellipse(cx, cy, 24, 12, 0, 0, Math.PI * 2);
      g.stroke();
      if (l) {
        // Lo que le queda: un aro que se vacía (naranja → rojo al final)
        const left = l[0] < 0 ? 1 : Math.max(0, (l[0] - now) / l[1]);
        g.strokeStyle = left > 0.35 ? "#ffb03a" : Math.floor(now / 120) % 2 ? "#ff4a2a" : "#ffe07a";
        g.beginPath();
        g.ellipse(cx, cy, 24, 12, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
        g.stroke();
      } else if (!pz.solved) {
        // Apagado: aro punteado que invita a encenderlo
        g.setLineDash([3, 3]);
        g.lineDashOffset = -now / 70;
        g.lineWidth = 1.5;
        g.strokeStyle = "rgba(255, 200, 120, 0.6)";
        g.beginPath();
        g.ellipse(cx, cy, 24, 12, 0, 0, Math.PI * 2);
        g.stroke();
      }
      g.restore();
    }
  }
  if (pz.kind === "palancas") {
    // Brillo en el piso de la palanca que el mural está enseñando (o que se jaló)
    for (const p of items) {
      const gl = pz.glow.get(p.uid);
      const red = pz.wrongAt !== undefined && now - pz.wrongAt < 700;
      if (!gl && !red) continue;
      const t = gl ? (now - gl.at) / 520 : 0;
      if (!red && (t < 0 || t > 1)) continue;
      tileInset(g, p.x, p.y, 0.95);
      g.globalAlpha = red ? (Math.floor(now / 110) % 2 ? 0.55 : 0.2) : 0.6 * (1 - t);
      g.fillStyle = red ? "#ff3a2a" : gl!.col;
      g.fill();
      g.globalAlpha = 1;
    }
  }
  // Ondas de lo que acaba de cambiar
  for (const [uid, at] of pz.flip) {
    const t = (now - at) / 520;
    if (t < 0 || t > 1) continue;
    const p = byUid.get(uid);
    if (!p) continue;
    tileInset(g, p.x, p.y, 0.5 + t * 0.7);
    g.globalAlpha = 1 - t;
    g.lineWidth = 2;
    g.strokeStyle = pz.kind === "runas" ? (p.on ? "#c8f8ff" : "#ff8a9a") : "#fff4c0";
    g.stroke();
    g.globalAlpha = 1;
  }
}

/** Zonas de las habilidades en el piso: casillas de color que titilan con chispitas */
function drawFields(g: CanvasRenderingContext2D, fields: NonNullable<MineDraw["fields"]>, now: number): void {
  for (const z of fields) {
    const left = z.until - now;
    if (left < 0) continue;
    const fade = Math.min(1, left / 400);
    for (let i = 0; i < z.tiles.length; i += 2) {
      const x = z.tiles[i];
      const y = z.tiles[i + 1];
      const [sx, sy] = iso(x, y);
      const fl = 0.5 + 0.5 * Math.sin(now / 160 + x * 1.7 + y * 2.3);
      g.save();
      g.globalAlpha = fade * (z.fx === "trap" ? 0.9 : 0.28 + 0.18 * fl);
      tilePath(g, x, y);
      g.fillStyle = z.col;
      g.fill();
      g.restore();
      if (z.fx === "trap") {
        // Cepo: dientes de metal en medio
        g.fillStyle = "#3a3036";
        g.fillRect(Math.round(sx - 8), Math.round(sy + HH - 2), 16, 4);
        g.fillStyle = "#c8ccd4";
        for (let k = -6; k <= 6; k += 4) g.fillRect(Math.round(sx + k), Math.round(sy + HH - 5), 2, 3);
        continue;
      }
      // Lo de cada elemento: llamas, burbujas, chispazos, escarcha, sombras, luz
      {
        const [D, M, L] = ramp3(z.col);
        const seed = x * 31 + y * 17;
        const cyy = sy + HH;
        g.save();
        g.globalAlpha = fade;
        if (z.fx === "fire") {
          flame(g, sx - 5, cyy + 1, 10 + 5 * Math.sin(now / 140 + seed), 7, D, M, L, now, seed);
          flame(g, sx + 6, cyy, 8 + 4 * Math.sin(now / 120 + seed * 2), 6, D, M, L, now, seed + 3);
        } else if (z.fx === "poison" || z.fx === "dark") {
          const ph = ((now / 1100 + rnd01(seed, 1)) % 1 + 1) % 1;
          const bx = sx + (rnd01(seed, 2) - 0.5) * 18;
          g.globalAlpha = fade * (ph > 0.85 ? (1 - ph) / 0.15 : 1);
          g.fillStyle = z.fx === "dark" ? D : M;
          g.beginPath();
          g.arc(Math.round(bx), Math.round(cyy - ph * 14), 2 + ph * 2, 0, Math.PI * 2);
          g.fill();
          spx(g, bx - 1, cyy - ph * 14 - 1, 1, L);
        } else if (z.fx === "storm" && rnd01(seed, Math.floor(now / 120)) < 0.08) {
          zigzag(g, sx + (rnd01(seed, now) - 0.5) * 16, cyy - 26, sx, cyy - 1, Math.floor(now / 60) + seed, M, L, 4, 5);
        } else if (z.fx === "ice") {
          if (Math.floor(now / 300 + seed) % 5 === 0) spx(g, sx + (rnd01(seed, 4) - 0.5) * 20, cyy - 2 - rnd01(seed, 5) * 6, 2, L);
          spx(g, sx - 6, cyy - 1, 3, L);
          spx(g, sx + 5, cyy + 2, 2, M);
        } else if (z.fx === "holy") {
          g.globalAlpha = fade * (0.18 + 0.12 * fl);
          g.fillStyle = L;
          g.fillRect(Math.round(sx - 2), Math.round(cyy - 40), 4, 40);
        } else if (z.fx === "song") {
          const ph = ((now / 1300 + rnd01(seed, 7)) % 1 + 1) % 1;
          g.globalAlpha = fade * (1 - ph);
          note(g, sx + Math.sin(now / 200 + seed) * 6, cyy - 6 - ph * 22, M, L);
        }
        g.restore();
      }
      // Chispitas que suben
      for (let k = 0; k < 2; k++) {
        const ph = ((now / 900 + k * 0.5 + (x * 7 + y * 13) * 0.11) % 1 + 1) % 1;
        const px = sx + Math.sin((x + k) * 3.1 + y) * 12;
        const py = sy + HH - ph * 22;
        g.globalAlpha = fade * (1 - ph);
        g.fillStyle = k ? "#ffffff" : z.col;
        g.fillRect(Math.round(px), Math.round(py), 2, 2);
      }
      g.globalAlpha = 1;
    }
  }
}

/** Marca en el piso las casillas donde va a caer el golpe del jefe (se llena hasta que cae) */
function drawWarns(g: CanvasRenderingContext2D, warns: BossWarn[], now: number): void {
  for (const w of warns) {
    const t = (now - w.from) / Math.max(1, w.at - w.from);
    if (t < 0) continue;
    if (now > w.at + 260) continue;
    const after = now >= w.at;
    const charge = w.k === "charge";
    const pulse = 0.5 + 0.5 * Math.sin(now / (t > 0.7 ? 45 : 90));
    for (let i = 0; i < w.tiles.length; i += 2) {
      const x = w.tiles[i];
      const y = w.tiles[i + 1];
      const [sx, sy] = iso(x, y);
      g.save();
      if (after) {
        // El golpe: destello que se apaga
        const a = 1 - (now - w.at) / 260;
        tilePath(g, x, y);
        g.fillStyle = `rgba(255, 236, 200, ${0.55 * a})`;
        g.fill();
      } else {
        tilePath(g, x, y);
        g.fillStyle = charge ? `rgba(255, 150, 40, ${0.1 + 0.18 * t})` : `rgba(220, 40, 30, ${0.1 + 0.16 * t})`;
        g.fill();
        // Rombo de adentro que crece: cuando llena la casilla, cae
        const k = Math.min(1, t);
        g.beginPath();
        g.moveTo(sx, sy + HH - HH * k);
        g.lineTo(sx + HW * k, sy + HH);
        g.lineTo(sx, sy + HH + HH * k);
        g.lineTo(sx - HW * k, sy + HH);
        g.closePath();
        g.fillStyle = charge ? `rgba(255, 170, 60, ${0.25 + 0.2 * pulse})` : `rgba(255, 70, 50, ${0.22 + 0.22 * pulse * k})`;
        g.fill();
        tilePath(g, x, y);
        g.strokeStyle = charge ? `rgba(255, 200, 90, ${0.5 + 0.4 * pulse})` : `rgba(255, 110, 90, ${0.45 + 0.45 * pulse})`;
        g.lineWidth = 1;
        g.stroke();
      }
      g.restore();
    }
  }
}

/** Lo que cae del techo (rocas, carámbanos, meteoros) justo antes del golpe */
function drawFalling(g: CanvasRenderingContext2D, warns: BossWarn[], now: number): void {
  for (const w of warns) {
    if (w.k !== "rain") continue;
    const left = w.at - now;
    if (left > 520 || left < 0) continue;
    const t = 1 - left / 520;
    for (let i = 0; i < w.tiles.length; i += 2) {
      const [sx, sy] = iso(w.tiles[i], w.tiles[i + 1]);
      const gx = sx;
      const gy = sy + HH;
      const y = gy - 190 * (1 - t * t);
      const col = w.col ?? "#8a7e6e";
      g.save();
      // Estela
      g.fillStyle = "rgba(255,255,255,0.25)";
      g.fillRect(Math.round(gx - 2), Math.round(y - 44), 4, 26);
      // La piedra: un bloque chueco de pixeles con luz arriba (y su sombra que crece en el piso)
      g.fillStyle = `rgba(0,0,0,${0.15 + 0.3 * t})`;
      g.beginPath();
      g.ellipse(gx, gy, 6 + 8 * t, 3 + 4 * t, 0, 0, Math.PI * 2);
      g.fill();
      const X = Math.round(gx - 9);
      const Y = Math.round(y - 18);
      g.fillStyle = "#120e16";
      g.fillRect(X + 2, Y, 14, 18);
      g.fillRect(X, Y + 3, 18, 12);
      g.fillStyle = col;
      g.fillRect(X + 3, Y + 1, 12, 16);
      g.fillRect(X + 1, Y + 4, 16, 10);
      g.fillStyle = "rgba(255,255,255,0.5)";
      g.fillRect(X + 3, Y + 1, 9, 3);
      g.fillRect(X + 1, Y + 4, 3, 6);
      g.fillStyle = "rgba(0,0,0,0.35)";
      g.fillRect(X + 4, Y + 13, 11, 4);
      g.fillRect(X + 14, Y + 5, 3, 9);
      g.restore();
    }
  }
}

/** Estrellitas que dan vueltas sobre la cabeza (aturdido) */
function drawDizzy(g: CanvasRenderingContext2D, cx: number, cy: number, now: number): void {
  for (let k = 0; k < 4; k++) {
    const a = now / 260 + (k / 4) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(a) * 22);
    const y = Math.round(cy + Math.sin(a) * 7);
    g.fillStyle = "#120e16";
    g.fillRect(x - 3, y - 1, 7, 3);
    g.fillRect(x - 1, y - 3, 3, 7);
    g.fillStyle = k % 2 ? "#ffe07a" : "#ffffff";
    g.fillRect(x - 2, y, 5, 1);
    g.fillRect(x, y - 2, 1, 5);
  }
}

function drawBoss(g: CanvasRenderingContext2D, m: MineMon, now: number): void {
  if (BOSS_ANIMS[m.k]) return drawBossAnim(g, m, now);
  const md = MON_BY_ID[m.k];
  const p = monPos(m, now);
  const [sx, sy] = iso(p.x, p.y);
  const fy = sy + HH + 6;
  const dying = m.deadAt ? Math.min(1, (now - m.deadAt) / 1400) : 0;
  const stunned = !m.deadAt && (m.stunUntil ?? 0) > now;
  const telling = !m.deadAt && m.tellAt !== undefined && now - m.tellAt < (m.tellMs ?? 0);
  const frame = stunned || m.deadAt ? 3 : telling ? 2 : p.moving ? Math.floor(now / 200) % 2 : Math.floor((now + m.id * 97) / 700) % 2;
  const name = `mo_${m.k}_${frame}`;
  const im = img(name) ?? img(`mo_${m.k}_0`);
  // Sombra grande
  g.fillStyle = `rgba(0,0,0,${0.32 * (1 - dying)})`;
  g.beginPath();
  g.ellipse(sx, fy - 2, md.w * 0.36, 11, 0, 0, Math.PI * 2);
  g.fill();
  if (!im) return;
  const w = im.naturalWidth;
  const h = im.naturalHeight;
  // Tiembla mientras prepara; al morir se hunde y se desmorona
  const jit = telling ? (Math.floor(now / 40) % 2 ? 1 : -1) * Math.min(2, 1 + (now - m.tellAt!) / 400) : dying ? (Math.floor(now / 30) % 2 ? 2 : -2) : 0;
  const lunge = m.lungeAt && now - m.lungeAt < 220 ? Math.sin(((now - m.lungeAt) / 220) * Math.PI) * 6 : 0;
  const top = Math.round(fy - h + 4 + dying * 40 + lunge);
  g.save();
  g.globalAlpha = 1 - dying * dying;
  if (dying) {
    // Se va cortando de abajo para arriba (se hunde en el piso)
    g.beginPath();
    g.rect(sx - w, fy - h - 20, w * 2, h + 20 - 2);
    g.clip();
  }
  const face = m.face ?? -1;
  const dx = Math.round(sx - w / 2 + jit);
  const drawIm = (src: CanvasImageSource) => {
    if (face > 0) {
      g.save();
      g.translate(dx + w, top);
      g.scale(-1, 1);
      g.drawImage(src, 0, 0, w, h);
      g.restore();
    } else g.drawImage(src, dx, top, w, h);
  };
  drawIm(im);
  const fl = m.hitAt && now - m.hitAt < 120 ? tinted(name, "#ffffff") : null;
  if (fl) {
    g.globalAlpha = 0.7;
    g.globalCompositeOperation = "lighter";
    drawIm(fl);
    g.globalCompositeOperation = "source-over";
  }
  if (telling && Math.floor(now / 110) % 2) {
    const rd = tinted(name, "#ff3a2a");
    if (rd) {
      g.globalAlpha = 0.35;
      drawIm(rd);
    }
  }
  g.restore();
  if (stunned) drawDizzy(g, sx, top + 30, now);
}


/** El cuadro de un jefe animado según lo que esté haciendo */
function bossFrame(m: MineMon, now: number, moving: boolean): string {
  const A = BOSS_ANIMS[m.k];
  const pick = (a: string, i: number) => `mo_${m.k}_${a}_${Math.max(0, Math.min((A[a] ?? 1) - 1, i))}`;
  if (m.deadAt) return pick("death", Math.floor((now - m.deadAt) / (BOSS_DEATH_MS / A.death)));
  if ((m.stunUntil ?? 0) > now) return pick("stun", Math.floor(now / 320) % 2);
  const an = m.anim;
  if (an) {
    const t = now - an.at;
    if (an.name === "swing" && t < an.wind + 380) {
      // carga (0-1) a lo largo del aviso, el tajo (2) y el remate (3)
      if (t < an.wind) return pick("swing", t < an.wind * 0.45 ? 0 : 1);
      return pick("swing", t < an.wind + 150 ? 2 : 3);
    }
    if (an.name === "cast" && t < an.wind + an.hold + 260) {
      if (t < an.wind * 0.35) return pick("cast", 0);
      if (t < an.wind + an.hold) return pick("cast", 1);
      return pick("cast", 2);
    }
  }
  if (m.hitAt && now - m.hitAt < 170) return pick("hurt", 0);
  if (moving) return pick("move", Math.floor(now / 130) % 4);
  return pick("idle", Math.floor((now + m.id * 97) / 190) % 4);
}

/** Jefe con hojas de animación (idle, caminar, ataques, daño, aturdido, muerte) */
function drawBossAnim(g: CanvasRenderingContext2D, m: MineMon, now: number): void {
  const md = MON_BY_ID[m.k];
  const p = monPos(m, now);
  const [sx, sy] = iso(p.x, p.y);
  const fy = sy + HH + 6;
  const name = bossFrame(m, now, p.moving);
  const im = img(name) ?? img(`mo_${m.k}_idle_0`) ?? img(`mo_${m.k}_0`);
  // Parpadeo: se adelgaza hasta ser una raya y desaparece; luego al revés
  let vis = 1;
  if (m.hideAt && (!m.showAt || m.showAt < m.hideAt)) vis = Math.max(0, 1 - (now - m.hideAt) / 320);
  else if (m.showAt && now - m.showAt < 320) vis = (now - m.showAt) / 320;
  const fade = m.deadAt ? Math.max(0, Math.min(1, (now - m.deadAt - BOSS_DEATH_MS) / 700)) : 0;
  const alpha = (1 - fade) * (vis > 0 ? 1 : 0);
  // Flota: sombra que respira (más chica cuando se desvanece)
  if (vis > 0) {
    g.fillStyle = `rgba(0,0,0,${0.3 * (1 - fade) * vis})`;
    g.beginPath();
    g.ellipse(sx, fy - 2, md.w * 0.3 * vis + 4, 9, 0, 0, Math.PI * 2);
    g.fill();
  }
  if (!im || alpha <= 0) return;
  const w = im.naturalWidth;
  const h = im.naturalHeight;
  const ww = Math.max(2, Math.round(w * vis));
  const top = Math.round(fy - h + 4);
  const face = m.face ?? -1;
  const dx = Math.round(sx - ww / 2);
  g.save();
  g.globalAlpha = alpha;
  const drawIm = (src: CanvasImageSource) => {
    if (face > 0) {
      g.save();
      g.translate(dx + ww, top);
      g.scale(-1, 1);
      g.drawImage(src, 0, 0, ww, h);
      g.restore();
    } else g.drawImage(src, dx, top, ww, h);
  };
  drawIm(im);
  if (vis < 1) {
    // destello cian del parpadeo
    const fl = tinted(name, "#7af0ff");
    if (fl) {
      g.globalAlpha = alpha * (1 - vis);
      g.globalCompositeOperation = "lighter";
      drawIm(fl);
      g.globalCompositeOperation = "source-over";
    }
  }
  const fl = m.hitAt && now - m.hitAt < 110 ? tinted(name, "#ffffff") : null;
  if (fl) {
    g.globalAlpha = 0.65 * alpha;
    g.globalCompositeOperation = "lighter";
    drawIm(fl);
    g.globalCompositeOperation = "source-over";
  }
  // Carga del ataque: parpadea en rojo (el aviso de siempre)
  const an = m.anim;
  if (an && !m.deadAt && now - an.at < an.wind && Math.floor(now / 110) % 2) {
    const rd = tinted(name, "#ff3a2a");
    if (rd) {
      g.globalAlpha = 0.3 * alpha;
      drawIm(rd);
    }
  }
  g.restore();
  if ((m.stunUntil ?? 0) > now && !m.deadAt) drawDizzy(g, sx, top + 40, now);
}

/** Espadas y orbes del jefe: flotan, salen y viajan casilla por casilla */
function drawProj(g: CanvasRenderingContext2D, d: MineDraw, now: number): void {
  const LIFT = 30;
  const put = (name: string, x: number, y: number, lift: number) => {
    const im = img(name);
    if (!im) return;
    const [sx, sy] = iso(x, y);
    const gx = sx;
    const gy = sy + HH;
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.beginPath();
    g.ellipse(gx, gy, 7, 3, 0, 0, Math.PI * 2);
    g.fill();
    g.drawImage(im, Math.round(gx - im.naturalWidth / 2), Math.round(gy - lift - im.naturalHeight / 2));
  };
  for (const h of d.hov ?? []) {
    if (now < h.from || now > h.until) continue;
    const bob = Math.sin((now - h.from) / 140 + h.x) * 3;
    put("proj_espada_3", h.x, h.y, LIFT + 18 + bob);
  }
  for (const pr of d.proj ?? []) {
    const n = pr.path.length / 2;
    const f = (now - pr.t0) / pr.step;
    if (f < 0) {
      if (pr.hover && now >= pr.from) put(`proj_${pr.vis}_${pr.vis === "orbe" ? Math.floor(now / 90) % 2 : pr.dir}`, pr.path[0], pr.path[1], LIFT + Math.sin(now / 120) * 2);
      continue;
    }
    if (f >= n) continue;
    const i = Math.min(n - 1, Math.floor(f));
    const j = Math.min(n - 1, i + 1);
    const t = f - i;
    const x = pr.path[i * 2] + (pr.path[j * 2] - pr.path[i * 2]) * t;
    const y = pr.path[i * 2 + 1] + (pr.path[j * 2 + 1] - pr.path[i * 2 + 1]) * t;
    put(`proj_${pr.vis}_${pr.vis === "orbe" ? Math.floor(now / 90) % 2 : pr.dir}`, x, y, LIFT);
  }
}

/** Dónde va un monstruo ahora (con decimales) */
export function monPos(m: MineMon, now: number): { x: number; y: number; moving: boolean; t: number } {
  const t = m.ms > 0 ? Math.max(0, Math.min(1, (now - m.t0) / m.ms)) : 1;
  return { x: m.px + (m.x - m.px) * t, y: m.py + (m.y - m.py) * t, moving: t < 1, t };
}

/** Vector en pantalla de una de las 8 direcciones de las casillas */
const DIR_V: Array<[number, number]> = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];
function screenDir(dir: number): [number, number] {
  const [dx, dy] = DIR_V[((dir % 8) + 8) % 8];
  const vx = (dx - dy) * HW;
  const vy = (dx + dy) * HH;
  const l = Math.hypot(vx, vy) || 1;
  return [vx / l, vy / l];
}

function drawMonster(g: CanvasRenderingContext2D, m: MineMon, now: number): void {
  const md = MON_BY_ID[m.k];
  if (!md) return;
  if (md.boss) return drawBoss(g, m, now);
  const p = monPos(m, now);
  const [sx, sy] = iso(p.x, p.y);
  const fy = sy + HH + 2;
  // Disfrazado: se ve como una roca más
  if (m.dis && md.disguise) {
    drawFurni(g, { id: md.disguise, x: Math.round(p.x), y: Math.round(p.y), r: 0 });
    return;
  }
  const dying = m.deadAt ? Math.min(1, (now - m.deadAt) / 320) : 0;
  // Aviso de golpe: se echa para atrás, tiembla y marca en rojo la casilla a donde va a pegar
  const telling = !m.deadAt && m.tellAt !== undefined && now - m.tellAt < (m.tellMs ?? 0);
  let lean = 0;
  let ldir: [number, number] = [0, 0];
  if (m.tellDir !== undefined) ldir = screenDir(m.tellDir);
  if (telling) {
    const tt = (now - m.tellAt!) / (m.tellMs || 1);
    lean = -3 * Math.min(1, tt * 2);
    const [dx, dy] = DIR_V[m.tellDir ?? 4];
    const [tx, ty] = iso(Math.round(p.x) + dx, Math.round(p.y) + dy);
    g.save();
    g.beginPath();
    g.moveTo(tx, ty + 2);
    g.lineTo(tx + HW - 4, ty + HH);
    g.lineTo(tx, ty + TH - 2);
    g.lineTo(tx - HW + 4, ty + HH);
    g.closePath();
    g.fillStyle = `rgba(230, 50, 40, ${0.12 + 0.28 * tt})`;
    g.fill();
    g.strokeStyle = `rgba(255, 90, 70, ${0.4 + 0.5 * tt})`;
    g.lineWidth = 1;
    g.stroke();
    g.restore();
  } else if (m.lungeAt && now - m.lungeAt < 200) lean = Math.sin(((now - m.lungeAt) / 200) * Math.PI) * 9;
  const jit = telling ? (Math.floor(now / 50) % 2 ? 1 : -1) : 0;
  const offX = Math.round(ldir[0] * lean) + jit;
  const offY = Math.round(ldir[1] * lean);
  if (offX || offY) {
    g.save();
    g.translate(offX, offY);
  }
  const frame = p.moving ? Math.floor(now / 140) % 2 : Math.floor((now + m.id * 97) / 520) % 2;
  const name = `mo_${m.k}_${frame}`;
  const im = img(name) ?? img(`mo_${m.k}_0`);
  if (!im) {
    if (offX || offY) g.restore();
    return;
  }
  const fly = md.fly || md.ghost;
  // Saltito de los slimes al moverse; los que vuelan flotan
  const lift = (md.hop && p.moving ? Math.sin(p.t * Math.PI) * 10 : 0) + (fly ? 14 + Math.sin(now / 260 + m.id) * 3 : 0);
  // Sombra en el piso
  g.fillStyle = `rgba(0,0,0,${0.25 * (1 - dying)})`;
  g.beginPath();
  g.ellipse(sx, fy - 1, md.w * 0.36 * (fly ? 0.7 : 1), 3.5, 0, 0, Math.PI * 2);
  g.fill();
  // Invocación de un jugador: aro verde en el piso
  if (m.ally) {
    g.strokeStyle = `rgba(120, 230, 150, ${0.75 * (1 - dying)})`;
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(sx, fy - 1, 15, 6, 0, 0, Math.PI * 2);
    g.stroke();
  }
  // Aturdido: estrellitas
  if (m.stunUntil && m.stunUntil > now && !m.deadAt) drawDizzy(g, sx, fy - md.h - 6, now);
  g.save();
  g.globalAlpha = 1 - dying;
  const w = im.naturalWidth;
  const h = im.naturalHeight;
  const k = 1 + dying * 0.4;
  const top = fy - h * k - lift;
  const face = m.face ?? -1;
  if (face > 0) {
    g.translate(sx, 0);
    g.scale(-1, 1);
    g.drawImage(im, -Math.round((w * k) / 2), Math.round(top), w * k, h * k);
    const fl = m.hitAt && now - m.hitAt < 140 ? tinted(name, "#ffffff") : null;
    if (fl) {
      g.globalAlpha = 0.85;
      g.globalCompositeOperation = "lighter";
      g.drawImage(fl, -Math.round((w * k) / 2), Math.round(top), w * k, h * k);
    }
  } else {
    g.drawImage(im, sx - Math.round((w * k) / 2), Math.round(top), w * k, h * k);
    const fl = m.hitAt && now - m.hitAt < 140 ? tinted(name, "#ffffff") : null;
    if (fl) {
      g.globalAlpha = 0.85;
      g.globalCompositeOperation = "lighter";
      g.drawImage(fl, sx - Math.round((w * k) / 2), Math.round(top), w * k, h * k);
    }
  }
  // Destello rojo mientras prepara el golpe
  if (telling && Math.floor(now / 90) % 2) {
    const rd = tinted(name, "#ff3a2a");
    if (rd) {
      g.globalAlpha = 0.45;
      g.globalCompositeOperation = "source-over";
      if (face > 0) g.drawImage(rd, -Math.round((w * k) / 2), Math.round(top), w * k, h * k);
      else g.drawImage(rd, sx - Math.round((w * k) / 2), Math.round(top), w * k, h * k);
    }
  }
  g.restore();
  if (offX || offY) g.restore();
  // «!» sobre la cabeza mientras prepara el golpe
  if (telling) {
    const bob = Math.round(Math.sin(now / 60) * 1.5);
    const ex = Math.round(sx);
    const ey = Math.round(top - 16 + bob);
    g.fillStyle = "#2a0e12";
    g.fillRect(ex - 4, ey - 1, 8, 14);
    g.fillStyle = "#e8402e";
    g.fillRect(ex - 3, ey, 6, 12);
    g.fillStyle = "#ffffff";
    g.fillRect(ex - 1, ey + 2, 2, 5);
    g.fillRect(ex - 1, ey + 9, 2, 2);
  }
  // Nivel: el color dice qué tan peligroso es para ti
  if (m.lv && !m.ally && !m.deadAt && !m.dis) {
    const d = m.lv - mineLv;
    const col = d >= 8 ? "#ff4a3a" : d >= 4 ? "#ffa03a" : d >= -3 ? "#ffe6a0" : d >= -9 ? "#b8e08a" : "#a8a4b0";
    const txt = `${m.lv}`;
    g.save();
    g.font = "bold 8px 'ClubPx', system-ui, sans-serif";
    g.textAlign = "right";
    g.lineWidth = 3;
    g.strokeStyle = "rgba(20,12,20,0.9)";
    const lx = Math.round(sx - 15);
    const ly = Math.round(top - 2);
    g.strokeText(txt, lx, ly);
    g.fillStyle = col;
    g.fillText(txt, lx, ly);
    // Calaverita si es muy peligroso
    if (d >= 8) {
      g.fillStyle = "#1a1420";
      g.fillRect(lx - g.measureText(txt).width - 8, ly - 7, 6, 6);
      g.fillStyle = "#ffffff";
      g.fillRect(lx - g.measureText(txt).width - 7, ly - 6, 4, 3);
      g.fillRect(lx - g.measureText(txt).width - 6, ly - 3, 2, 1);
      g.fillStyle = "#1a1420";
      g.fillRect(lx - g.measureText(txt).width - 7, ly - 5, 1, 1);
      g.fillRect(lx - g.measureText(txt).width - 5, ly - 5, 1, 1);
    }
    g.restore();
  }
  // Barra de vida (solo si ya le pegaron; las invocaciones siempre, en azul)
  if ((m.hp < m.max || m.ally) && !m.deadAt) {
    const bw = 26;
    const bx = Math.round(sx - bw / 2);
    const by = Math.round(top - 7);
    g.fillStyle = "rgba(20,12,20,0.75)";
    g.fillRect(bx - 1, by - 1, bw + 2, 5);
    const f = Math.max(0, m.hp / m.max);
    g.fillStyle = m.ally ? "#6ab4ff" : f > 0.5 ? "#5ad46a" : f > 0.25 ? "#f6c93c" : "#e0453a";
    g.fillRect(bx, by, Math.round(bw * f), 3);
  }
}

/** El arco del arma al golpear (dura un instante) */
/** El dibujo del arma de un golpe: el que trae, o el del arma de ese color */
function swingSprite(sw: MineSwing): HTMLImageElement | null {
  const name = sw.img ?? (sw.w === "pico" ? "pk_0" : (() => {
    const wp = WEAPONS.find((w) => w.color === sw.c);
    return wp ? `wp_${wp.id}` : null;
  })());
  return name ? img(name) : null;
}

/** Dibuja el arma girada: `a` es hacia dónde apunta la punta; el mango queda en (hx, hy) */
function drawBlade(g: CanvasRenderingContext2D, im: HTMLImageElement, hx: number, hy: number, a: number, k = 1.15): void {
  g.save();
  g.translate(hx, hy);
  // El dibujo apunta arriba a la derecha (−45°)
  g.rotate(a + Math.PI / 4);
  g.imageSmoothingEnabled = false;
  // Picos: 24 px con la mano en (4, 20). Armas: 32 px con la mano en (8, 23)
  if ((im.naturalWidth || 24) <= 24) g.drawImage(im, -4 * k, -20 * k, 24 * k, 24 * k);
  else {
    const z = 30 * k;
    g.drawImage(im, -z * 0.25, -z * 0.72, z, z);
  }
  g.restore();
}

function drawSwing(g: CanvasRenderingContext2D, sw: MineSwing, cx: number, cy: number, now: number): void {
  const t = (now - sw.at) / (sw.w === "mazo" || sw.w === "martillo" || sw.w === "guadana" ? 260 : sw.w === "daga" || sw.w === "punos" ? 150 : 210);
  if (t < 0 || t > 1) return;
  const [vx, vy] = screenDir(sw.dir);
  const base = Math.atan2(vy, vx);
  const im = swingSprite(sw);
  g.save();
  g.lineCap = "round";
  if (sw.w === "arco" || sw.w === "baston" || sw.w === "orbe" || sw.w === "laud") {
    // De lejos: el arma apunta y retrocede un poquito al disparar
    const back = 10 - Math.sin(t * Math.PI) * 5;
    if (im) drawBlade(g, im, cx + vx * back, cy + vy * back, base, 1.25);
    if (sw.w === "laud") {
      // Notas que salen alrededor
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + t * 2;
        const r = 10 + t * 30;
        const nx = Math.round(cx + Math.cos(a) * r);
        const ny = Math.round(cy + 10 + Math.sin(a) * r * 0.5 - t * 8);
        g.globalAlpha = 1 - t;
        g.fillStyle = "#1a1420";
        g.fillRect(nx - 1, ny - 5, 4, 8);
        g.fillStyle = sw.c;
        g.fillRect(nx, ny - 1, 3, 3);
        g.fillRect(nx + 2, ny - 5, 1, 5);
      }
    }
    g.restore();
    return;
  }
  if (sw.w === "daga" || sw.w === "punos") {
    // Estocada: sale hacia adelante y regresa
    const reach = 4 + Math.sin(t * Math.PI) * 16;
    g.strokeStyle = `rgba(255,255,255,${0.5 * (1 - t)})`;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(cx + vx * 8, cy + vy * 8);
    g.lineTo(cx + vx * (reach + 24), cy + vy * (reach + 24));
    g.stroke();
    if (im) drawBlade(g, im, cx + vx * reach, cy + vy * reach, base);
  } else {
    const spread = sw.w === "mazo" || sw.w === "guadana" ? 1.9 : sw.w === "pico" ? 1.1 : 1.3;
    const a = base - spread + spread * 2 * t;
    const len = sw.w === "mazo" ? 30 : 26;
    // Estela
    g.strokeStyle = `rgba(255,255,255,${0.42 * (1 - t)})`;
    g.lineWidth = sw.w === "mazo" ? 10 : 7;
    g.beginPath();
    g.ellipse(cx, cy, len, len * 0.62, 0, base - spread, a);
    g.stroke();
    if (im) drawBlade(g, im, cx + Math.cos(a) * 4, cy + Math.sin(a) * 3, a);
    else {
      g.strokeStyle = sw.c;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 6, cy + Math.sin(a) * 4);
      g.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len * 0.62);
      g.stroke();
    }
  }
  g.restore();
}

/** Marca del blanco: cuatro esquinas de pixeles que respiran alrededor del monstruo */
function drawTarget(g: CanvasRenderingContext2D, mine: MineDraw, now: number): void {
  const m = mine.target !== undefined ? mine.mons.get(mine.target) : undefined;
  if (!m || m.deadAt) return;
  const md = MON_BY_ID[m.k];
  const p = monPos(m, now);
  const [sx, sy] = iso(p.x, p.y);
  const big = md?.boss ? 2.2 : 1;
  const cy = sy + HH;
  const rw = Math.round(16 * big + Math.sin(now / 180) * 2);
  const rh = Math.round(rw * 0.5);
  g.save();
  // Elipse punteada en el piso
  for (let k = 0; k < 24; k++) {
    if (k % 3 === 2) continue;
    const a = now / 700 + (k / 24) * Math.PI * 2;
    g.fillStyle = k % 2 ? "#ff5a4a" : "#ffd0c0";
    g.fillRect(Math.round(sx + Math.cos(a) * rw - 1), Math.round(cy + Math.sin(a) * rh - 1), 2, 2);
  }
  // Esquinas arriba del monstruo
  const h = ((md?.h ?? 24) + 8) * (md?.boss ? 1 : 1) + (md?.fly ? 14 : 0);
  const top = cy - h;
  const L = Math.round(rw * 0.55);
  const W = rw + 2;
  const P = (x: number, y: number, w: number, hh: number) => {
    g.fillStyle = "#1a1420";
    g.fillRect(x - 1, y - 1, w + 2, hh + 2);
  };
  const Q = (x: number, y: number, w: number, hh: number) => {
    g.fillStyle = "#ff5a4a";
    g.fillRect(x, y, w, hh);
  };
  for (const [fx, fy] of [
    [-1, -1],
    [1, -1],
  ] as const) {
    const x = Math.round(sx + fx * W);
    const y = Math.round(top + (fy < 0 ? 0 : 0));
    const hx = fx < 0 ? x : x - L;
    P(hx, y, L, 2);
    P(fx < 0 ? x : x - 2, y, 2, 6);
    Q(hx, y, L, 2);
    Q(fx < 0 ? x : x - 2, y, 2, 6);
  }
  g.restore();
}

// ════════════════════ hechizos: efectos por elemento ════════════════════

const hx2rgb = (h: string): [number, number, number] => {
  let s = h.replace("#", "");
  if (s.length === 3) s = s.split("").map((c) => c + c).join("");
  const n = parseInt(s.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbS = (c: number[], a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
/** Oscuro, medio y claro de un color (los hechizos se pintan con estos tres) */
function ramp3(col: string): [string, string, string] {
  const c = hx2rgb(col);
  return [rgbS(c.map((v) => v * 0.42)), rgbS(c), rgbS(c.map((v) => v + (255 - v) * 0.62))];
}
/** Número "al azar" fijo para cada partícula */
const rnd01 = (a: number, b: number) => {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
/** Un pixel (cuadrito) */
function spx(g: CanvasRenderingContext2D, x: number, y: number, s: number, col: string): void {
  g.fillStyle = col;
  g.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
}
/** Lo que tarda un proyectil en llegar */
export const SPELL_TRAVEL = 260;
export const spellMs = (f: MineFx): number => (f.big ? 1700 : 1150) + (f.x2 !== undefined ? SPELL_TRAVEL : 0);

/** Rayo quebrado de (x0,y0) a (x1,y1) que cambia de forma muy rápido */
function zigzag(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, seed: number, M: string, L: string, n = 8, amp = 9): void {
  const pts: Array<[number, number]> = [[x0, y0]];
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const o = (rnd01(seed, i) - 0.5) * 2 * amp;
    pts.push([x0 + dx * t + nx * o, y0 + dy * t + ny * o]);
  }
  pts.push([x1, y1]);
  for (const [w, col] of [
    [4, M],
    [2, L],
  ] as const) {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.lineJoin = "miter";
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(Math.round(x), Math.round(y)) : g.moveTo(Math.round(x), Math.round(y))));
    g.stroke();
  }
  // Una ramita
  const k = 2 + Math.floor(rnd01(seed, 99) * (n - 3));
  const [bx, by] = pts[k];
  g.strokeStyle = M;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(Math.round(bx), Math.round(by));
  g.lineTo(Math.round(bx + nx * amp * 1.6 + dx / n), Math.round(by + ny * amp * 1.6 + dy / n));
  g.stroke();
}

/** Una llama de pixeles (base brillante, punta oscura) */
function flame(g: CanvasRenderingContext2D, x: number, y: number, h: number, w: number, D: string, M: string, L: string, now: number, seed: number): void {
  for (let yy = 0; yy < h; yy += 2) {
    const k = yy / h;
    const ww = Math.max(1, Math.round(w * (1 - k * k) * (0.8 + 0.2 * Math.sin(now / 60 + seed + yy))));
    const ox = Math.sin(now / 90 + seed * 3 + yy * 0.4) * k * 3;
    g.fillStyle = k < 0.3 ? L : k < 0.7 ? M : D;
    g.fillRect(Math.round(x + ox - ww / 2), Math.round(y - yy - 2), ww, 2);
  }
}

/** Notita musical */
function note(g: CanvasRenderingContext2D, x: number, y: number, M: string, L: string): void {
  spx(g, x, y, 4, M);
  g.fillStyle = M;
  g.fillRect(Math.round(x + 1), Math.round(y - 9), 1, 9);
  g.fillRect(Math.round(x + 1), Math.round(y - 9), 4, 2);
  spx(g, x - 1, y - 1, 1, L);
}

/** Lo que ya se lanzó al motor de partículas (cada efecto, una vez) */
const fxSeen = new WeakSet<MineFx>();
/** Hechizo: círculo de runas, proyectil con estela, estallido y lo que pasa en cada casilla */
function spawnSpell(f: MineFx): void {
  const el = f.el ?? "bolt";
  const col = f.col ?? "#ffffff";
  const big = !!f.big;
  const [sx, sy] = iso(f.x, f.y);
  const cx = sx;
  const cy = sy + HH;
  const hand = cy - 24;
  const travel = f.x2 !== undefined ? SPELL_TRAVEL : 0;
  FX.fxCast(cx, cy, col, big ? 1000 : 560, big);
  if (travel && f.x2 !== undefined && f.y2 !== undefined) {
    const [ex0, ey0] = iso(f.x2, f.y2);
    const ex = ex0;
    const ey = ey0 + HH;
    if (el === "storm") FX.fxLightning(cx, hand, ex, ey - 16, travel + 160);
    else FX.fxProjectile(cx, cy, ex, ey, travel, el, col, el === "poison" ? 30 : 24);
    // El fuego que llega revienta (bola de fuego); lo demás, su estallido
    if (el === "fire") FX.fxExplosion(ex, ey, big ? 1.2 : 0.8, travel);
    FX.fxElement(el, ex, ey, col, big ? 1.4 : 1, travel);
  }
  const t0 = travel || 90;
  const tl = f.tiles ?? [];
  const ox = f.x2 ?? f.x;
  const oy = f.y2 ?? f.y;
  // en áreas grandes, no todas las casillas echan lo mismo (se ve igual de lleno y cuesta menos)
  const every = tl.length > 40 ? 2 : 1;
  for (let i = 0; i < tl.length; i += 2) {
    const tx = tl[i];
    const ty = tl[i + 1];
    const delay = t0 + Math.hypot(tx - ox, ty - oy) * (big ? 55 : 40);
    const [qx, qy0] = iso(tx, ty);
    const qy = qy0 + HH;
    FX.fxTile(qx, qy, col, delay, big ? 820 : 600);
    if ((i / 2) % every === 0) FX.fxElement(el, qx, qy, col, big ? 0.9 : 0.7, delay);
  }
  if (big) {
    const [wx, wy0] = iso(ox, oy);
    for (let k = 0; k < 3; k++) FX.fxRing(wx, wy0 + HH, k === 0 ? "#ffffff" : col, 150);
    FX.fxFlash(wx, wy0 + HH - 10, col, 60, 400, t0);
  }
}

const ROCK_COL: Record<string, string> = { t: "#8a7a68", h: "#b4d4e6", l: "#4a3e42" };

/** Relleno más allá de la orilla en las zonas salvajes: qué cosas y qué tan tupido (de 100) */
const BORDER_SETS: Record<string, { ids: string[]; p: number }> = {
  "@desierto": { ids: ["mn_cactus", "mn_rock_d1", "mn_drygrass", "mn_rock_d2", "mn_cactus", "rock"], p: 40 },
  "@picos": { ids: ["pine", "dc_pine", "mn_rock_h1", "pine", "mn_rock_h2", "dc_pine", "mn_icicle"], p: 80 },
  "@pantano": { ids: ["tree", "mn_shroom_giant", "dc_tree", "mn_reeds", "tree", "mn_shroom_giant2"], p: 82 },
  "@llanuras": { ids: ["dc_tree", "bush", "tree", "dc_haybale", "bush", "dc_tree"], p: 45 },
  "@colinas": { ids: ["dc_tree", "tree", "pine", "bush", "dc_cherry", "dc_tree"], p: 75 },
  "@costa": { ids: ["palm", "dc_tree", "bush", "palm_plant", "rock", "tree"], p: 55 },
};

/** Jefe de mundo (lo pone la app cada vez que cambia): se dibuja en su cuarto */
let wbDraw: { room: string; k: string; x: number; y: number; hp: number; max: number; hitAt: number; deadAt: number | null } | null = null;
export function setWorldBoss(v: typeof wbDraw): void {
  wbDraw = v;
}

/** Dónde va la mascota de cada quien (se acerca suave a un lugar junto a su dueño) */
const petAt = new Map<string, { x: number; y: number; t: number; dir: number }>();
function petPos(login: string, ap: { x: number; y: number; dir: number; moving: boolean }, now: number): { x: number; y: number; dir: number; moving: boolean } {
  // Un paso atrás del dueño (o a su lado si está quieto)
  const [dx, dy] = DIR_V[ap.dir] ?? [0, 1];
  const tx = ap.x - dx * 0.9 + (ap.moving ? 0 : 0.6);
  const ty = ap.y - dy * 0.9 + (ap.moving ? 0 : 0.2);
  let p = petAt.get(login);
  if (!p || Math.hypot(p.x - tx, p.y - ty) > 6) p = { x: tx, y: ty, t: now, dir: 0 };
  const dt = Math.min(0.1, (now - p.t) / 1000);
  const ddx = tx - p.x;
  const ddy = ty - p.y;
  const dist = Math.hypot(ddx, ddy);
  const k = Math.min(1, dt * 5);
  const moving = dist > 0.08;
  const nx = moving ? p.x + ddx * k : p.x;
  const ny = moving ? p.y + ddy * k : p.y;
  // Mirando hacia donde camina (en pantalla: derecha o izquierda)
  const sdx = (nx - p.x) - (ny - p.y);
  const dir = Math.abs(sdx) > 0.001 ? (sdx > 0 ? 1 : -1) : p.dir;
  petAt.set(login, { x: nx, y: ny, t: now, dir });
  if (petAt.size > 300) petAt.clear();
  return { x: nx, y: ny, dir, moving };
}

/** Efectos sobre un avatar en cualquier cuarto (comer, pociones…): se ponen al dibujar */
type AvFx = "heal" | "sta" | "potion" | "lvl" | "dig" | "treasure" | "found";
const avFxQueue: Array<{ login: string; kind: AvFx; at: number }> = [];
export function avatarFx(login: string, kind: AvFx): void {
  avFxQueue.push({ login, kind, at: performance.now() });
  if (avFxQueue.length > 20) avFxQueue.shift();
}
function flushAvatarFx(avatars: AvState[], now: number): void {
  for (let i = avFxQueue.length - 1; i >= 0; i--) {
    const q = avFxQueue[i];
    avFxQueue.splice(i, 1);
    if (now - q.at > 1500) continue;
    const a = avatars.find((x) => x.login === q.login);
    if (!a) continue;
    const p = avPos(a, now);
    const [sx, sy0] = iso(p.x, p.y);
    const sy = sy0 + HH;
    if (q.kind === "lvl") FX.fxLevelUp(sx, sy);
    else if (q.kind === "dig") FX.fxDust(sx, sy + 6, "#9a7a52", true);
    else if (q.kind === "treasure") (FX.fxDust(sx, sy + 6, "#9a7a52", true), FX.fxLevelUp(sx, sy, "#ffd23a"), FX.fxCrit(sx, sy - 10));
    else if (q.kind === "found") FX.fxRing(sx, sy, "#ffd84a", 34);
    else FX.fxHeal(sx, sy, q.kind === "sta" ? "#f6c84a" : q.kind === "potion" ? "#e8503a" : "#7ae07a");
  }
}
export function drawFx(g: CanvasRenderingContext2D, f: MineFx, now: number): void {
  // Lo que es efecto (no texto) va al motor de partículas, una sola vez
  if (f.k !== "num" && f.k !== "heal" && f.k !== "zone") {
    if (fxSeen.has(f) || now - f.at > 600) return;
    fxSeen.add(f);
    const [px, py0] = iso(f.x, f.y);
    const py = py0 + HH;
    switch (f.k) {
      case "spell":
        return spawnSpell(f);
      case "rock":
        return FX.fxDust(px, py, f.col ?? ROCK_COL.t, true);
      case "spark":
        return FX.fxDust(px, py, f.col ?? "#c8c0b0", false);
      case "ring":
        return FX.fxRing(px, py, f.col ?? "#ffffff", 28);
      case "star":
        return FX.fxCrit(px, py, f.col ?? "#ffd23a");
      case "rise":
        return FX.fxLevelUp(px, py, f.col ?? "#ffd23a");
      case "aura":
        return FX.fxHeal(px, py, f.col ?? "#7ae07a");
      case "poof":
        return FX.fxPoof(px, py);
      case "boom":
        return FX.fxExplosion(px, py, f.big ? 1.4 : 1);
      case "bolt": {
        const [ex, ey0] = iso(f.x2 ?? f.x, f.y2 ?? f.y);
        FX.fxProjectile(px, py, ex, ey0 + HH, 240, "arcane", f.col ?? "#ffffff", 20);
        FX.fxMagicBurst(ex, ey0 + HH - 18, f.col ?? "#ffffff", 0.6, 240);
        return;
      }
    }
    return;
  }
  const t = (now - f.at) / (f.k === "zone" ? 520 : 900);
  if (t < 0 || t > 1) return;
  const [sx, sy] = iso(f.x, f.y);
  const cy = sy + HH;
  g.save();
  if (f.k === "num" || f.k === "heal") {
    g.globalAlpha = t > 0.7 ? (1 - t) / 0.3 : 1;
    g.font = `bold ${f.crit ? 15 : 11}px 'ClubPx', system-ui, sans-serif`;
    g.textAlign = "center";
    g.lineWidth = 3;
    g.strokeStyle = "rgba(20,10,20,0.9)";
    const y = cy - 40 - t * 26;
    g.strokeText(f.text ?? "", sx, y);
    g.fillStyle = f.col ?? (f.crit ? "#ffd23a" : "#ffffff");
    g.fillText(f.text ?? "", sx, y);
  } else if (f.k === "zone") {
    // Casillas que se encienden (área de una habilidad)
    for (let i = 0; i < (f.tiles?.length ?? 0); i += 2) {
      const tx = f.tiles![i];
      const ty = f.tiles![i + 1];
      g.globalAlpha = (1 - t) * 0.55;
      tilePath(g, tx, ty);
      g.fillStyle = f.col ?? "#ffffff";
      g.fill();
      if ((tx + ty) % 2 === 0) {
        const [qx, qy] = iso(tx, ty);
        g.globalAlpha = 1 - t;
        g.fillStyle = "#ffffff";
        g.fillRect(Math.round(qx - 1), Math.round(qy + HH - 4 - t * 18), 2, 2);
      }
    }
  }
  g.restore();
}

/** Grietas sobre una roca golpeada (más grietas mientras menos le queda) */
function drawCracks(g: CanvasRenderingContext2D, x: number, y: number, left: number): void {
  const [sx, sy] = iso(x, y);
  const cy = sy + HH - 10;
  const n = left < 0.34 ? 3 : left < 0.67 ? 2 : 1;
  g.save();
  g.strokeStyle = "rgba(20,14,16,0.85)";
  g.lineWidth = 1;
  const lines = [
    [-6, -8, -1, -2, -4, 4],
    [5, -10, 2, -4, 6, 2],
    [-2, -14, 1, -9, -1, -4],
  ];
  for (let k = 0; k < n; k++) {
    const l = lines[k];
    g.beginPath();
    g.moveTo(sx + l[0], cy + l[1]);
    g.lineTo(sx + l[2], cy + l[3]);
    g.lineTo(sx + l[4], cy + l[5]);
    g.stroke();
  }
  g.restore();
}

/**
 * Cueva: qué es cada casilla de pared. «cliff» = acantilado alto (tiene piso
 * delante: a la derecha o abajo en pantalla), «lip» = bordito bajo (el piso le
 * queda detrás: así no tapa a nadie), «void» = roca adentro (oscuridad).
 */
const caveCache = new WeakMap<object, Map<string, "cliff" | "lip" | "void">>();
function caveKindsOf(room: Room): Map<string, "cliff" | "lip" | "void"> {
  const key = room.tiles ?? room;
  const hit = caveCache.get(key);
  if (hit) return hit;
  const W = room.w ?? 10;
  const D = room.d ?? 10;
  const wall = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= D || !!room.tiles?.[`${x},${y}`]?.startsWith("mn_wall");
  const out = new Map<string, "cliff" | "lip" | "void">();
  for (let x = 0; x < W; x++)
    for (let y = 0; y < D; y++) {
      if (!wall(x, y)) continue;
      const open = (dx: number, dy: number) => !wall(x + dx, y + dy);
      if (open(1, 0) || open(0, 1) || open(1, 1)) out.set(`${x},${y}`, "cliff");
      else if (open(-1, 0) || open(0, -1) || open(-1, -1) || open(1, -1) || open(-1, 1)) out.set(`${x},${y}`, "lip");
      else out.set(`${x},${y}`, "void");
    }
  caveCache.set(key, out);
  return out;
}

/** Sombra suave en el piso junto a la pared (del lado de la pared) */
function caveShade(g: CanvasRenderingContext2D, sx: number, sy: number, left: boolean, top: boolean): void {
  // Vértices del rombo: arriba, derecha, abajo, izquierda
  const T: [number, number] = [sx, sy];
  const R: [number, number] = [sx + HW, sy + HH];
  const B: [number, number] = [sx, sy + TH];
  const L: [number, number] = [sx - HW, sy + HH];
  const edge = (a: [number, number], b: [number, number], inX: number, inY: number) => {
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    const grd = g.createLinearGradient(mx, my, mx + inX, my + inY);
    grd.addColorStop(0, "rgba(10,6,8,0.55)");
    grd.addColorStop(1, "rgba(10,6,8,0)");
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(...T);
    g.lineTo(...R);
    g.lineTo(...B);
    g.lineTo(...L);
    g.closePath();
    g.fill();
  };
  // Pared a la izquierda-arriba (x-1): lado entre «izquierda» y «arriba»
  if (left) edge(L, T, 14, 7);
  // Pared a la derecha-arriba (y-1): lado entre «arriba» y «derecha»
  if (top) edge(T, R, -14, 7);
}

/** Cueva: oscuridad con luces (tu linterna, antorchas, cristales y lava) */
/** Pisos de la cueva que van encima del suelo con la orilla irregular (estanques, musgo…) */
const EDGE_FAM: Record<string, string> = {
  floor_pond: "pond",
  floor_pond2: "pond",
  floor_pondh: "pondh",
  floor_pondh2: "pondh",
  floor_cave_moss: "green",
  floor_cave_grass: "green",
  floor_ice_frost: "frost",
  floor_magma_ash: "ash",
  floor_pondj: "pondj",
  floor_pondj2: "pondj",
  floor_ponds: "ponds",
  floor_ponds2: "ponds",
  floor_pit: "pit",
  floor_pit2: "pit",
  floor_jungle_leaves: "green",
  floor_sand_dune: "dune",
  floor_sand_rock: "ash",
  floor_swamp_mud: "mud",
  floor_myco_spores: "spore",
  floor_crys_shards: "frost",
  floor_abyss_glyph: "glyph",
  floor_ruins_moss: "green",
};
/** Orilla: el borde, la segunda línea (o nada) y el borde de atrás (o el mismo) */
const EDGE_RIM: Record<string, [number[], number[] | null, number[] | null]> = {
  pond: [[150, 240, 225], [70, 190, 180], [34, 40, 52]],
  pondh: [[200, 236, 255], [106, 168, 220], [38, 48, 74]],
  green: [[34, 57, 30], null, null],
  frost: [[143, 178, 204], null, null],
  ash: [[38, 32, 34], null, null],
  pondj: [[150, 240, 160], [60, 170, 110], [24, 44, 34]],
  ponds: [[150, 190, 90], [80, 110, 50], [26, 34, 22]],
  pit: [[120, 70, 180], [50, 30, 80], [8, 6, 14]],
  dune: [[176, 140, 84], null, null],
  mud: [[52, 40, 28], null, null],
  spore: [[70, 44, 86], null, null],
  glyph: [[60, 34, 90], null, null],
};
const edgeCache = new Map<string, HTMLCanvasElement>();
/** La casilla recortada donde no sigue lo mismo (bits: x-1, y-1, x+1, y+1 iguales) */
function edgedTile(id: string, im: HTMLImageElement, bits: number, v: number): CanvasImageSource {
  if (bits === 15 || !im.complete || !im.naturalWidth) return im;
  const key = `${id}|${bits}|${v}`;
  const hit = edgeCache.get(key);
  if (hit) return hit;
  const fam = EDGE_FAM[id];
  const c = document.createElement("canvas");
  c.width = TW;
  c.height = TH;
  const cg = c.getContext("2d")!;
  cg.drawImage(im, 0, 0);
  const data = cg.getImageData(0, 0, TW, TH);
  const d = data.data;
  const A0 = new Uint8Array(TW * TH);
  const A = new Uint8Array(TW * TH);
  for (let py = 0; py < TH; py++)
    for (let px = 0; px < TW; px++) {
      const i = py * TW + px;
      if (!d[i * 4 + 3]) continue;
      A0[i] = 1;
      const cx = px + 0.5;
      const cy = py + 0.5;
      const xa = (cy / HH + (cx - HW) / HW) / 2;
      const ya = (cy / HH - (cx - HW) / HW) / 2;
      const sides: Array<[number, number]> = [
        [xa, ya],
        [ya, xa],
        [1 - xa, ya],
        [1 - ya, xa],
      ];
      let cut = false;
      for (let k = 0; k < 4 && !cut; k++) {
        if (bits & (1 << k)) continue;
        const [dd, t] = sides[k];
        const j = 0.13 + 0.07 * Math.sin(t * 9 + v * 1.7 + k) + 0.05 * Math.sin(t * 23 + v * 3.1 + k * 2);
        if (dd < j) cut = true;
      }
      if (!cut) A[i] = 1;
    }
  const [r1, r2, back] = EDGE_RIM[fam] ?? EDGE_RIM.green;
  const hole = (x: number, y: number) => x >= 0 && y >= 0 && x < TW && y < TH && A0[y * TW + x] === 1 && !A[y * TW + x];
  for (let py = 0; py < TH; py++)
    for (let px = 0; px < TW; px++) {
      const i = py * TW + px;
      if (!A[i]) {
        d[i * 4 + 3] = 0;
        continue;
      }
      const up = hole(px, py - 1);
      let col: number[] | null = null;
      if (up || hole(px, py + 1) || hole(px - 1, py) || hole(px + 1, py)) col = up && back ? back : r1;
      else if (r2 && (hole(px, py - 2) || hole(px, py + 2) || hole(px - 2, py) || hole(px + 2, py))) col = r2;
      if (col) (d[i * 4] = col[0]), (d[i * 4 + 1] = col[1]), (d[i * 4 + 2] = col[2]);
    }
  cg.putImageData(data, 0, 0);
  edgeCache.set(key, c);
  return c;
}

// ════════════════════ uniones de terreno (orilla irregular, como el agua) ════════════════════

/** Pisos naturales que se derraman sobre el vecino de menor número con orilla irregular */
const BLEND_PRI: Record<string, number> = {
  floor_path: 1,
  floor_sand: 2,
  floor_dunes: 2,
  floor_grass: 3,
  floor_meadow: 4,
  floor_wild: 4,
  floor_moss: 4,
  floor_snow: 5,
  floor_water: 6,
};
const fringeCache = new Map<string, HTMLCanvasElement | null>();
/**
 * La orilla de un piso que se mete en la casilla vecina por un lado (0: x−1, 1: y−1,
 * 2: x+1, 3: y+1). El dentado sigue la posición en el mundo (off = dónde va a lo largo
 * de la orilla, cada 4 casillas se repite; line = qué orilla), así empata entre casillas.
 */
function fringe(key: string, im: CanvasImageSource, side: number, off: number, line: number, water: boolean): HTMLCanvasElement | null {
  const kk = `${key}|${side}|${off}|${line}`;
  const hit = fringeCache.get(kk);
  if (hit !== undefined) return hit;
  const w = (im as HTMLImageElement).naturalWidth ?? (im as HTMLCanvasElement).width;
  if (!w) return null;
  const c = document.createElement("canvas");
  c.width = TW;
  c.height = TH;
  const cg = c.getContext("2d")!;
  cg.drawImage(im, 0, 0);
  const data = cg.getImageData(0, 0, TW, TH);
  const d = data.data;
  const R = new Uint8Array(TW * TH);
  const IN = new Uint8Array(TW * TH);
  const TAU = Math.PI * 2;
  for (let py = 0; py < TH; py++)
    for (let px = 0; px < TW; px++) {
      const i = py * TW + px;
      if (!d[i * 4 + 3]) continue;
      IN[i] = 1;
      const cx = px + 0.5;
      const cy = py + 0.5;
      const xa = (cy / HH + (cx - HW) / HW) / 2;
      const ya = (cy / HH - (cx - HW) / HW) / 2;
      const [dd, t] = side === 0 ? [xa, ya] : side === 1 ? [ya, xa] : side === 2 ? [1 - xa, ya] : [1 - ya, xa];
      const tw = off + t;
      const j = 0.13 + 0.06 * Math.sin((TAU * tw * 5) / 4 + line * 2.1) + 0.045 * Math.sin((TAU * tw * 11) / 4 + line * 1.3) + 0.025 * Math.sin((TAU * tw * 23) / 4 + line);
      if (dd < j) R[i] = 1;
    }
  const out = (x: number, y: number) => x >= 0 && y >= 0 && x < TW && y < TH && IN[y * TW + x] === 1 && !R[y * TW + x];
  for (let py = 0; py < TH; py++)
    for (let px = 0; px < TW; px++) {
      const i = py * TW + px;
      if (!R[i]) {
        d[i * 4 + 3] = 0;
        continue;
      }
      const near1 = out(px, py - 1) || out(px, py + 1) || out(px - 1, py) || out(px + 1, py);
      const near2 = !near1 && (out(px, py - 2) || out(px, py + 2) || out(px - 2, py) || out(px + 2, py));
      if (water) {
        // Espuma clara y una segunda línea (como los estanques)
        if (near1) (d[i * 4] = 170), (d[i * 4 + 1] = 228), (d[i * 4 + 2] = 236);
        else if (near2) (d[i * 4] = 92), (d[i * 4 + 1] = 168), (d[i * 4 + 2] = 196);
      } else if (near1) {
        // Contorno oscuro del mismo color (el pasto, la arena… con su orilla)
        d[i * 4] = d[i * 4] * 0.55;
        d[i * 4 + 1] = d[i * 4 + 1] * 0.55;
        d[i * 4 + 2] = d[i * 4 + 2] * 0.55;
      } else if (near2) {
        d[i * 4] = Math.min(255, d[i * 4] * 1.12);
        d[i * 4 + 1] = Math.min(255, d[i * 4 + 1] * 1.12);
        d[i * 4 + 2] = Math.min(255, d[i * 4 + 2] * 1.12);
      }
    }
  cg.putImageData(data, 0, 0);
  fringeCache.set(kk, c);
  return c;
}

// ════════════════════ piso guardado (rendimiento) ════════════════════
/** Casillas por lado de cada pedazo de piso guardado */
const CHUNK = 16;
/** Pisos que se mueven (se pintan en cada cuadro) */
const ANIM_FLOORS = new Set(["floor_water", "floor_lava", "floor_kr_dance", "floor_pond", "floor_pondh", "floor_pondj", "floor_ponds", "floor_pit"]);
let floorCacheOn = true;
/** Para pruebas: apagar el piso guardado */
export function setFloorCache(on: boolean): void {
  floorCacheOn = on;
  floorChunks.clear();
  forestChunks.clear();
}
const floorChunks = new Map<string, { cv: HTMLCanvasElement; gen: number; at: number }>();
const forestChunks = new Map<string, { cv: HTMLCanvasElement; gen: number; at: number }>();
/** Dónde va (arriba) cada pedazo de bosque */
const forestTop = new WeakMap<HTMLCanvasElement, number>();
/** Espacio arriba de cada pedazo de bosque (lo alto de los árboles) */
const FOREST_TOP = 200;
let floorSig = "";
let floorTilesRef: unknown = null;
let floorHeightsRef: unknown = null;

let caveCv: HTMLCanvasElement | null = null;

// ════════════════════ karaoke: pista y luces con la música ════════════════════

const DANCE_COLS = ["r", "y", "g", "b", "p", "c"] as const;
const DANCE_RGB: Record<string, [number, number, number]> = { r: [255, 80, 70], y: [255, 200, 70], g: [90, 220, 120], b: [80, 150, 255], p: [190, 100, 255], c: [70, 220, 220] };
const hash3 = (a: number, b: number, c: number) => {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Baldosa prendida de la pista (o null = apagada) según el golpe y el volumen */
function danceTile(x: number, y: number, now: number): string | null {
  if (!KARA.playing) {
    // Sin música: una ola lenta, poquitas
    const k = Math.floor(now / 700);
    return (x + y + k) % 9 === 0 ? `floor_kr_dance_${DANCE_COLS[(x + k) % 6]}` : null;
  }
  const n = KARA.beatN;
  const on = hash3(x, y, n) < 0.25 + 0.6 * KARA.level;
  if (!on) return null;
  const mode = Math.floor(n / 8) % 3;
  const c = mode === 0 ? (x + y + n) % 6 : mode === 1 ? Math.floor(hash3(x, y, n + 7) * 6) : (n + (x > 7 ? 3 : 0)) % 6;
  return `floor_kr_dance_${DANCE_COLS[c]}`;
}

/** Sala de karaoke: oscura, con reflectores que barren el escenario, la pista que alumbra y la pantalla */
function drawClub(g: CanvasRenderingContext2D, room: Room, o: DrawOpts, now: number, [vx0, vy0, vx1, vy1]: number[]): void {
  const W = vx1 - vx0;
  const H = vy1 - vy0;
  const q = gfxRes();
  const cw = Math.max(1, Math.ceil(W * q));
  const ch = Math.max(1, Math.ceil(H * q));
  caveCv ??= document.createElement("canvas");
  if (caveCv.width !== cw || caveCv.height !== ch) {
    caveCv.width = cw;
    caveCv.height = ch;
  }
  const lg = caveCv.getContext("2d")!;
  lg.setTransform(1, 0, 0, 1, 0, 0);
  lg.globalCompositeOperation = "source-over";
  // Más oscuro cuando suena (para que luzcan las luces)
  const dark = KARA.playing ? 0.5 : 0.4;
  const tint = [58, 34, 20];
  const mix = (a: number, b: number) => Math.round(a + (b - a) * dark);
  lg.fillStyle = `rgb(${mix(255, tint[0])}, ${mix(255, tint[1])}, ${mix(255, tint[2])})`;
  lg.fillRect(0, 0, cw, ch);
  lg.globalCompositeOperation = "lighter";
  const light = (x: number, y: number, rad: number, col: [number, number, number], k: number) => {
    if (x + rad < vx0 || x - rad > vx1 || y + rad < vy0 || y - rad > vy1) return;
    lg.save();
    lg.translate((x - vx0) * q, (y - vy0) * q);
    lg.scale(1, 0.6);
    const r = rad * q;
    const grd = lg.createRadialGradient(0, 0, 0, 0, 0, r);
    grd.addColorStop(0, `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${Math.min(1, 0.95 * k)})`);
    grd.addColorStop(0.55, `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${0.4 * k})`);
    grd.addColorStop(1, "rgba(0,0,0,0)");
    lg.fillStyle = grd;
    lg.fillRect(-r, -r, r * 2, r * 2);
    lg.restore();
  };
  // Cada quien se ve un poquito
  for (const a of o.avatars) {
    const p = avPos(a, now);
    const [sx, sy] = iso(p.x, p.y);
    light(sx, sy + HH - 8, 70 + (KARA.speaking.has(a.login) ? 30 : 0), [255, 220, 200], KARA.speaking.has(a.login) ? 0.9 : 0.55);
  }
  // La pista: cada baldosa prendida alumbra de su color
  if (room.tiles)
    for (const [k, id] of Object.entries(room.tiles)) {
      if (id !== "floor_kr_dance") continue;
      const [x, y] = k.split(",").map(Number);
      const t = danceTile(x, y, now);
      if (!t) continue;
      const [sx, sy] = iso(x, y);
      light(sx, sy + HH, 46, DANCE_RGB[t.slice(-1)], 0.55 + KARA.beat * 0.3);
    }
  const beams: Array<{ hx: number; hy: number; tx: number; ty: number; r: number; col: [number, number, number] }> = [];
  for (const p of room.items) {
    const [sx, sy] = iso(p.x, p.y);
    if (p.id === "kr_screen") {
      // La pantalla alumbra el escenario (azulito)
      const def = furniDef(p.id);
      const [w, d] = def ? rotSize(def, p.r) : [6, 1];
      const cx = sx + (w - d) * HH;
      light(cx, sy + ((w + d) * HH) / 2 + 40, 230, [255, 200, 150], KARA.playing ? 0.45 + KARA.level * 0.2 : 0.22);
    } else if (p.id === "kr_spot" && p.on) {
      // Candelabro: luz cálida que titila (y late un poco con la música)
      const fl = Math.sin(now / 90 + p.x * 3) * 0.06 + Math.sin(now / 37 + p.y) * 0.04;
      light(sx, sy + HH - 40, 92 + (KARA.playing ? KARA.beat * 14 : 0), [255, 176, 96], 0.7 + fl);
    } else if (p.id === "kr_sign" && p.on) {
      light(sx + HH * 2, sy + 30, 110, [255, 200, 120], 0.45 + KARA.beat * 0.25);
    } else if (p.id === "kr_jukebox") {
      light(sx, sy + HH, 56, [255, 210, 120], 0.45);
    } else if (p.id === "kr_speaker" && KARA.playing) {
      light(sx, sy + HH, 30 + KARA.bass * 30, [255, 120, 70], KARA.beat * 0.5);
    }
  }
  // Los hechizos y las zonas alumbran la cueva
  for (const f of o.mine?.fx ?? []) {
    if (f.k !== "spell") continue;
    const age = now - f.at;
    const tot = spellMs(f);
    if (age < 0 || age > tot) continue;
    const k = 1 - age / tot;
    const c = hx2rgb(f.col ?? "#ffffff");
    const [sx, sy] = iso(f.x, f.y);
    light(sx, sy + HH - 12, (f.big ? 170 : 100) * (0.6 + 0.4 * k), c, 0.9 * k);
    if (f.x2 !== undefined && f.y2 !== undefined) {
      const pr = Math.min(1, age / SPELL_TRAVEL);
      const [ex, ey] = iso(f.x2, f.y2);
      light(sx + (ex - sx) * pr, sy + (ey - sy) * pr + HH - 16, 80, c, 0.9 * k);
    }
    if (f.tiles) for (let i = 0; i < f.tiles.length; i += 6) {
      const [tx, ty] = iso(f.tiles[i], f.tiles[i + 1]);
      light(tx, ty + HH, 70, c, 0.75 * k);
    }
  }
  for (const z of o.mine?.fields ?? []) {
    if (z.until < now) continue;
    const c = hx2rgb(z.col);
    for (let i = 0; i < z.tiles.length; i += 4) {
      const [tx, ty] = iso(z.tiles[i], z.tiles[i + 1]);
      light(tx, ty + HH, 46 + Math.sin(now / 200 + i) * 4, c, 0.45);
    }
  }
  g.save();
  g.globalCompositeOperation = "multiply";
  g.imageSmoothingEnabled = true;
  g.drawImage(caveCv, vx0, vy0, W, H);
  g.imageSmoothingEnabled = false;
  // Haces de los reflectores (luz suave, sin brillos de neón)
  if (gfx !== "bajo") {
    g.globalCompositeOperation = "lighter";
    for (const b of beams) {
      const a = KARA.playing ? 0.09 + KARA.beat * 0.07 : 0.05;
      const grd = g.createLinearGradient(b.hx, b.hy, b.tx, b.ty);
      grd.addColorStop(0, `rgba(${b.col[0]}, ${b.col[1]}, ${b.col[2]}, ${a * 1.6})`);
      grd.addColorStop(1, `rgba(${b.col[0]}, ${b.col[1]}, ${b.col[2]}, ${a * 0.5})`);
      g.fillStyle = grd;
      // La base del haz va de lado a lado del círculo (perpendicular al haz)
      const dx = b.tx - b.hx;
      const dy = b.ty - b.hy;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      g.beginPath();
      g.moveTo(b.hx - nx * 2, b.hy - ny * 2);
      g.lineTo(b.tx - nx * b.r, b.ty - ny * b.r * 0.6);
      g.lineTo(b.tx + nx * b.r, b.ty + ny * b.r * 0.6);
      g.lineTo(b.hx + nx * 2, b.hy + ny * 2);
      g.closePath();
      g.fill();
    }
  }
  g.restore();
}
function drawCave(g: CanvasRenderingContext2D, room: Room, o: DrawOpts, now: number, [vx0, vy0, vx1, vy1]: number[]): void {
  const biome = room.cave as Biome | "entrada";
  const bdef = biome === "entrada" ? null : BIOMES[biome];
  const dark = room.dark ? 0.9 : biome === "entrada" ? 0.42 : bdef?.dark ?? 0.64;
  const tint: [number, number, number] = bdef?.tint ?? [44, 34, 46];
  const W = vx1 - vx0;
  const H = vy1 - vy0;
  const q = gfxRes();
  const cw = Math.max(1, Math.ceil(W * q));
  const ch = Math.max(1, Math.ceil(H * q));
  caveCv ??= document.createElement("canvas");
  if (caveCv.width !== cw || caveCv.height !== ch) {
    caveCv.width = cw;
    caveCv.height = ch;
  }
  const lg = caveCv.getContext("2d")!;
  lg.setTransform(1, 0, 0, 1, 0, 0);
  lg.globalCompositeOperation = "source-over";
  const mix = (a: number, b: number) => Math.round(a + (b - a) * dark);
  lg.fillStyle = `rgb(${mix(255, tint[0])}, ${mix(255, tint[1])}, ${mix(255, tint[2])})`;
  lg.fillRect(0, 0, cw, ch);
  lg.globalCompositeOperation = "lighter";
  const light = (x: number, y: number, rad: number, col: [number, number, number], k: number) => {
    if (x + rad < vx0 || x - rad > vx1 || y + rad < vy0 || y - rad > vy1) return;
    lg.save();
    lg.translate((x - vx0) * q, (y - vy0) * q);
    lg.scale(1, 0.66);
    const r = rad * q;
    const grd = lg.createRadialGradient(0, 0, 0, 0, 0, r);
    grd.addColorStop(0, `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${0.95 * k})`);
    grd.addColorStop(0.5, `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${0.45 * k})`);
    grd.addColorStop(1, "rgba(0,0,0,0)");
    lg.fillStyle = grd;
    lg.fillRect(-r, -r, r * 2, r * 2);
    lg.restore();
  };
  // Cada quien lleva su linterna
  for (const a of o.avatars) {
    const p = avPos(a, now);
    const [sx, sy] = iso(p.x, p.y);
    const fl = 1 + Math.sin(now / 130 + sx) * 0.02;
    light(sx, sy + HH - 6, (room.dark ? 120 : 170) * fl, [255, 225, 170], 1);
  }
  for (const L of lightsIn(room, now, [vx0, vy0, vx1, vy1])) light(L.x, L.gy + (L.ly - L.gy) * 0.3, L.rad, L.col, L.power);
  // La lava alumbra (naranja, palpitando)
  if (room.tiles)
    for (const [k, id] of Object.entries(room.tiles)) {
      if (id !== "floor_lava") continue;
      const [x, y] = k.split(",").map(Number);
      const [sx, sy] = iso(x, y);
      light(sx, sy + HH, 80 + Math.sin(now / 400 + x * 2 + y) * 8, [255, 120, 40], 0.85);
    }
  // Los estanques brillan un poquito (turquesa)
  if (room.tiles)
    for (const [k, id] of Object.entries(room.tiles)) {
      const pc: [number, number, number] | undefined = id === "floor_pond" ? [70, 220, 200] : id === "floor_pondh" ? [110, 180, 255] : id === "floor_pondj" ? [80, 230, 140] : id === "floor_ponds" ? [140, 200, 60] : id === "floor_pit" ? [140, 70, 220] : id === "floor_abyss_glyph" ? [160, 90, 255] : undefined;
      if (!pc) continue;
      const [x, y] = k.split(",").map(Number);
      const [sx, sy] = iso(x, y);
      light(sx, sy + HH, 50 + Math.sin(now / 700 + x + y * 2) * 6, pc, 0.32);
    }
  // Los monstruos brillantes (fantasmas, slimes de magma) se ven en lo oscuro
  for (const m of o.mine?.mons.values() ?? []) {
    if (m.dis || m.deadAt) continue;
    if (m.k === "fantasma" || m.k === "slime_rojo" || m.k === "murcielago_lava") {
      const p = monPos(m, now);
      const [sx, sy] = iso(p.x, p.y);
      light(sx, sy + HH - 10, 60, m.k === "fantasma" ? [190, 210, 255] : [255, 110, 60], 0.6);
    }
    if (MON_BY_ID[m.k]?.boss) {
      // El jefe se ve aunque esté oscuro (cristales y ojos que brillan)
      const p = monPos(m, now);
      const [sx, sy] = iso(p.x, p.y);
      light(sx, sy + HH - 50, 150, BOSS_BY_ID[m.k]?.light ?? [255, 130, 60], 0.75);
    }
  }
  g.save();
  g.globalCompositeOperation = "multiply";
  g.imageSmoothingEnabled = true;
  g.drawImage(caveCv, vx0, vy0, W, H);
  g.imageSmoothingEnabled = false;
  // Resplandor de los focos (antorchas, horno)
  g.globalCompositeOperation = "lighter";
  for (const p of room.items) {
    if (!(p.on || p.id === "mn_entrance") || !LIGHT_DEFS[p.id]) continue;
    const L = LIGHT_DEFS[p.id];
    const [sx, sy] = iso(p.x, p.y);
    const cy = sy + HH - L.h;
    const rad = (L.fire ? 26 : 20) * (L.fire ? 1 + Math.sin(now / 90 + p.x) * 0.08 : 1);
    if (sx + rad < vx0 || sx - rad > vx1 || cy + rad < vy0 || cy - rad > vy1) continue;
    const grd = g.createRadialGradient(sx, cy, 1, sx, cy, rad);
    grd.addColorStop(0, `rgba(${L.col[0]}, ${L.col[1]}, ${L.col[2]}, 0.55)`);
    grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd;
    g.fillRect(sx - rad, cy - rad, rad * 2, rad * 2);
  }
  g.restore();
}

type AnimalV = NonNullable<Room["animals"]>[number];
const blockCache = new WeakMap<Placed[], Set<string>>();
/** Casillas tapadas por algo (no tapete) en el cuarto */
function blocked(room: Room): Set<string> {
  let s = blockCache.get(room.items);
  if (!s) {
    s = new Set<string>();
    for (const p of room.items) {
      const def = furniDef(p.id);
      if (!def || def.rug) continue;
      for (const [x, y] of footprint(def, p.x, p.y, p.r)) s.add(`${x},${y}`);
    }
    blockCache.set(room.items, s);
  }
  return s;
}
const hash = (a: number, b: number) => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/**
 * Dónde anda un animal ahora: cada ratito escoge otra casilla cerca de su casa
 * (libre, sin cultivos ni muebles) y camina hacia allá. Todos los que miran la
 * granja lo ven igual (sale de la hora, no de mensajes).
 */
export function animalPos(a: AnimalV, room: Room, now: number): { x: number; y: number; dir: number; moving: boolean } {
  const [RW, RD] = roomSize(room);
  const bl = blocked(room);
  const ok = (x: number, y: number) =>
    x >= 1 && y >= 1 && x < RW - 1 && y < RD - 1 && !bl.has(`${x},${y}`) && !room.crops?.[`${x},${y}`] && !(room.noWalk ?? []).includes(`${x},${y}`);
  const SEG = 5200;
  const t = Date.now() + a.id * 1777;
  const seg = Math.floor(t / SEG);
  const at = (k: number): [number, number] => {
    for (let back = 0; back < 6; back++) {
      const h1 = hash(a.id * 31 + 7, k - back);
      const h2 = hash(a.id * 17 + 3, k - back);
      const x = a.hx + Math.round((h1 * 2 - 1) * a.rad);
      const y = a.hy + Math.round((h2 * 2 - 1) * a.rad);
      if (ok(x, y)) return [x, y];
    }
    return [a.hx, a.hy];
  };
  const [x0, y0] = at(seg - 1);
  const [x1, y1] = at(seg);
  const f = (t % SEG) / SEG;
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const walk = Math.min(0.6, (dist * 520) / SEG);
  void now;
  if (f >= walk || dist === 0) return { x: x1, y: y1, dir: x1 - y1 >= x0 - y0 ? 1 : -1, moving: false };
  const k = f / walk;
  // De lado en la pantalla: si va a la derecha mira a la derecha
  return { x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k, dir: x1 - y1 >= x0 - y0 ? 1 : -1, moving: true };
}

let lightCv: HTMLCanvasElement | null = null;
/** Las luces prendidas que se ven: dónde alumbran, qué tan lejos y de qué color */
function lightsIn(room: Room, now: number, [vx0, vy0, vx1, vy1]: number[]): Array<{ x: number; gy: number; ly: number; rad: number; power: number; col: [number, number, number] }> {
  const out: Array<{ x: number; gy: number; ly: number; rad: number; power: number; col: [number, number, number] }> = [];
  for (const p of room.items) {
    const L = p.on || p.id === "mn_entrance" ? LIGHT_DEFS[p.id] : undefined;
    if (!L) continue;
    const def = furniDef(p.id);
    const [w, d] = def ? rotSize(def, p.r) : [1, 1];
    const [sx0, sy] = iso(p.x, p.y);
    const sx = sx0 + (w - d) * HH;
    const flick = L.fire ? 1 + Math.sin(now / 90 + p.x) * 0.07 + Math.sin(now / 37 + p.y) * 0.05 : L.flicker ? 1 - L.flicker * 0.2 * (0.5 + 0.5 * Math.sin(now / 70 + p.uid)) : 1;
    const rad = L.rad * flick;
    const gy = sy + ((w + d) * HH) / 2 + HH / 2;
    if (sx + rad < vx0 || sx - rad > vx1 || gy + rad < vy0 || gy - rad * 1.4 > vy1) continue;
    out.push({ x: sx, gy, ly: gy - L.h, rad, power: flick * (L.indoor ? 0.8 : 1), col: L.col });
  }
  return out;
}

/** Las partículas (nieve, hojas, lluvia) se repiten en cuadros de este tamaño del mundo */
const WORLD_TILE: [number, number] = [520, 420];
/** Dibuja una partícula en cada copia del cuadro que se ve (fija al mundo, no a la cámara) */
function inWorld(bx: number, by: number, vx0: number, vy0: number, vx1: number, vy1: number, draw: (x: number, y: number) => void): void {
  const [PW, PH] = WORLD_TILE;
  const x0 = ((bx % PW) + PW) % PW;
  const y0 = ((by % PH) + PH) % PH;
  for (let x = x0 + Math.floor((vx0 - 12 - x0) / PW) * PW; x < vx1 + 12; x += PW)
    for (let y = y0 + Math.floor((vy0 - 12 - y0) / PH) * PH; y < vy1 + 12; y += PH) draw(x, y);
}

/** Globito blanco con un emoji (lo que ya está listo para recoger) */
function drawBubble(g: CanvasRenderingContext2D, cx: number, bottom: number, emoji: string): void {
  const w = 20;
  const h = 18;
  const x = Math.round(cx - w / 2);
  const y = Math.round(bottom - h - 4);
  g.fillStyle = "rgba(255, 255, 255, 0.95)";
  g.strokeStyle = "rgba(40, 30, 36, 0.8)";
  g.lineWidth = 1;
  roundRect(g, x + 0.5, y + 0.5, w, h, 6);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(cx - 3, y + h);
  g.lineTo(cx, y + h + 4);
  g.lineTo(cx + 3, y + h);
  g.closePath();
  g.fill();
  g.font = "12px 'ClubPx', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(emoji, cx, y + h / 2 + 1);
}

/** Puntitos que se mueven: la máquina está trabajando */
function drawWorking(g: CanvasRenderingContext2D, cx: number, bottom: number, now: number): void {
  const y = Math.round(bottom - 10);
  g.fillStyle = "rgba(40, 30, 36, 0.55)";
  roundRect(g, Math.round(cx - 10), y - 3, 20, 9, 4);
  g.fill();
  for (let k = 0; k < 3; k++) {
    const on = Math.floor(now / 300) % 3 === k;
    g.fillStyle = on ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.45)";
    g.fillRect(Math.round(cx - 6 + k * 5), y - (on ? 1 : 0), 3, 3);
  }
}

/** Día de festival: papel picado de colores entre los faroles de la entrada */
function drawFiesta(g: CanvasRenderingContext2D, room: Room, now: number): void {
  const posts = room.items.filter((p) => p.id === "lamp_post" && p.uid < 1000).sort((a, b) => a.x - b.x);
  const cols = ["#e0453a", "#f6c93c", "#3fa34d", "#3a7bd5", "#e98fc9", "#f08a3c"];
  for (let k = 0; k + 1 < posts.length; k++) {
    const [ax, ay] = iso(posts[k].x, posts[k].y);
    const [bx, by] = iso(posts[k + 1].x, posts[k + 1].y);
    const a = [ax, ay + HH - 76];
    const b = [bx, by + HH - 76];
    const n = 16;
    g.strokeStyle = "rgba(60, 40, 40, 0.7)";
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t + Math.sin(t * Math.PI) * 18;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t + Math.sin(t * Math.PI) * 18;
      const sway = Math.sin(now / 400 + i + k) * 1.5;
      g.fillStyle = cols[(i + k) % cols.length];
      g.fillRect(Math.round(x - 3 + sway), Math.round(y), 7, 8);
      g.fillStyle = "rgba(255,255,255,0.35)";
      g.fillRect(Math.round(x - 1 + sway), Math.round(y + 2), 2, 2);
    }
  }
}

/** Un cultivo de la granja: la imagen de su etapa, parada en su casilla */
function drawCrop(g: CanvasRenderingContext2D, c: { c: string; s: number }, x: number, y: number, now: number): void {
  const name = c.s <= 0 ? "crop_seed" : `crop_${c.c}_${Math.min(4, c.s)}`;
  const im = img(name);
  if (!im) return;
  const [sx, sy] = iso(x, y);
  // Se mecen apenitas con el viento (cada uno a su ritmo)
  const sway = c.s >= 2 ? Math.sin(now / 900 + x * 1.3 + y * 0.7) * 0.6 : 0;
  g.drawImage(im, Math.round(sx - HW + sway), sy + TH - im.naturalHeight, TW, im.naturalHeight);
  // Listo para cosechar: un brillito que aparece de vez en cuando
  if (c.s >= 4) {
    const t = (now / 1000 + x * 0.37 + y * 0.53) % 2.4;
    if (t < 0.5) {
      const k = Math.sin((t / 0.5) * Math.PI);
      const px = sx + 10 - ((x * 7 + y * 3) % 20);
      const py = sy + TH - im.naturalHeight * 0.7;
      g.fillStyle = `rgba(255, 250, 200, ${0.9 * k})`;
      g.fillRect(Math.round(px) - 1, Math.round(py), 3, 1);
      g.fillRect(Math.round(px), Math.round(py) - 1, 1, 3);
    }
  }
}

/** La imagen de un mueble tal como se ve ahora (temporada, arbolito, prendido) */
/** Paredes divisorias: por qué lados sale cada pieza (x = −x, X = +x, y = −y, Y = +y) */
const WALL_RE = /^wall_(seg|win|door|corner)(_[a-z]+)?$/;
/** Barras de cocina: se unen entre ellas a los lados (como las paredes) */
const COUNTER_RE = /^k_(plain|sink|stove|coffee|micro)_[a-z]+$/;
const CORNER_ID = /^wall_corner(_[a-z]+)?$/;
const joinFamily = (id: string) => (WALL_RE.test(id) ? "w" : COUNTER_RE.test(id) ? "k" : "");
function wallConns(id: string, r: number): string {
  if (COUNTER_RE.test(id)) return r % 2 === 0 ? "xX" : "yY";
  const m = WALL_RE.exec(id);
  if (!m) return "";
  if (m[1] === "corner") return ["XY", "xY", "xy", "Xy"][r] ?? "";
  return r % 2 === 0 ? "xX" : "yY";
}
/** Qué lados de cada pared tocan otra pared (se recalcula al dibujar el cuarto) */
let wallJoin = new Map<number, string>();
/** Paredes rectas a las que otra pared les llega de lado (unión en T): brazos cortos que se les dibujan */
let wallStub = new Map<number, Array<[string, number]>>();
function computeWallJoins(items: Placed[]): void {
  const at = new Map<string, Placed>();
  for (const p of items) if (joinFamily(p.id)) at.set(`${p.x},${p.y}`, p);
  const next = new Map<number, string>();
  const stubs = new Map<number, string>();
  const stubInfo = new Map<number, Array<[string, number]>>();
  if (at.size) {
    const mv: Record<string, [number, number, string]> = { x: [-1, 0, "X"], X: [1, 0, "x"], y: [0, -1, "Y"], Y: [0, 1, "y"] };
    // Unión en T: si una pared recta tiene de lado otra pared que apunta hacia ella,
    // le sale un brazo corto hasta la orilla y las dos se unen ahí
    for (const p of at.values()) {
      const m = WALL_RE.exec(p.id);
      if (!m || (m[1] !== "seg" && m[1] !== "win")) continue;
      let st = "";
      const info: Array<[string, number]> = [];
      for (const ch of p.r % 2 === 0 ? "yY" : "xX") {
        const [dx, dy, back] = mv[ch];
        const q = at.get(`${p.x + dx},${p.y + dy}`);
        if (q && joinFamily(q.id) === "w" && wallConns(q.id, q.r).includes(back)) {
          st += ch;
          // el brazo va a la altura de la pared que llega (por si está corrida)
          info.push([ch, q.o ?? 0]);
        }
      }
      if (st) {
        stubs.set(p.uid, st);
        stubInfo.set(p.uid, info);
      }
    }
    for (const p of at.values()) {
      const mine = wallConns(p.id, p.r);
      let j = "";
      for (const ch of "xXyY") {
        if (!mine.includes(ch)) continue;
        const [dx, dy, back] = mv[ch];
        const q = at.get(`${p.x + dx},${p.y + dy}`);
        // Se unen piezas de la misma familia que miran igual (una barra con otra barra)
        // (las paredes corridas solo se unen con las que están corridas igual)
        // (en línea: solo con las que están corridas igual; a un brazo en T, siempre)
        const toStub = !!q && (stubs.get(q.uid) ?? "").includes(back);
        if (q && joinFamily(q.id) === joinFamily(p.id) && (toStub || ((q.o ?? 0) === (p.o ?? 0) && wallConns(q.id, q.r).includes(back))) && (joinFamily(p.id) !== "k" || q.r === p.r)) j += ch;
      }
      if (j) next.set(p.uid, j);
    }
  }
  wallJoin = next;
  wallStub = stubInfo;
}

/** Cuánto se corre una pared divisoria al frente o atrás de su casilla (en casillas) */
const WALL_SHIFT = 0.42;
/** Esquina de arriba de la casilla de un mueble en pantalla (las paredes corridas se mueven) */
function furniIso(p: Pick<Placed, "x" | "y" | "r">): [number, number] {
  const [sx, sy] = iso(p.x, p.y);
  const o = (p as Partial<Placed>).o;
  // Las esquinas corridas ya vienen dibujadas en su lugar
  if (!o || CORNER_ID.test((p as Partial<Placed>).id ?? "")) return [sx, sy];
  const dx = p.r % 2 === 0 ? 0 : o * WALL_SHIFT;
  const dy = p.r % 2 === 0 ? o * WALL_SHIFT : 0;
  return [sx + (dx - dy) * HW, sy + (dx + dy) * HH];
}

/** Brazos de unión en T de una pared: los de atrás (x, y) van antes del dibujo y los de adelante después */
function drawWallStubs(g: CanvasRenderingContext2D, p: Pick<Placed, "id" | "x" | "y">, uid: number | undefined, near: boolean): void {
  const st = uid !== undefined ? wallStub.get(uid) : undefined;
  if (!st) return;
  const theme = WALL_RE.exec(p.id)?.[2] ?? "";
  const po = (p as Partial<Placed>).o ?? 0;
  // Largo del brazo: hasta donde está la pared de la que sale (sin brazo si ya toca la orilla)
  const tag = po > 0 ? "_f" : po < 0 ? "_b" : "";
  const [sx, sy] = iso(p.x, p.y);
  for (const [ch, qo] of st) {
    if ((ch === "X" || ch === "Y") !== near) continue;
    if ((po > 0 && (ch === "X" || ch === "Y")) || (po < 0 && (ch === "x" || ch === "y"))) continue;
    const im = img(`wall_stub${theme}_${ch}${tag}`);
    if (!im) continue;
    // y de lado: a la altura de la pared que llega
    const dx = ch === "y" || ch === "Y" ? qo * WALL_SHIFT : 0;
    const dy = ch === "x" || ch === "X" ? qo * WALL_SHIFT : 0;
    const left = sx - HW + (dx - dy) * HW;
    const bottom = sy + TH + (dx + dy) * HH;
    g.drawImage(im, left, bottom - im.naturalHeight, 2 * HW, im.naturalHeight);
  }
}

/** Cosas con fuego: prendidas turnan 4 cuadros (_on, _on_a1…_on_a3) */
const FIRE_ANIM = new Set(["wd_fountain", "wd_stone", "mn_merchant", "mn_torch", "mn_brazier", "mn_pz_fire", "campfire", "dc_campfire", "candelabra", "cat_candles", "cat_candles_pink", "cat_candles_blue", "kr_spot", "wd_crystal", "wd_runestone", "wd_magic_lamp", "wd_cauldron", "wd_portal", "wd_fairy_ring", "wd_mage_tower", "tv_potions", "tv_crystal_ball", "tv_candles", "ex_lantern_post", "ex_string_lights"]);
function furniSprite(p: Pick<Placed, "id" | "r" | "on" | "young">) {
  const def = furniDef(p.id);
  if (p.on && FIRE_ANIM.has(p.id)) {
    const q = p as Partial<Placed>;
    const k = (Math.floor(performance.now() / 125) + (q.x ?? 0) * 3 + (q.y ?? 0) * 5) % 4;
    if (k) {
      const im = img(`${p.id}_${p.r}_on_a${k}`);
      if (im) return { im, mirror: false };
    }
  }
  // Pared que toca otras: su versión sin la línea en esos lados
  const uid = (p as Partial<Placed>).uid;
  const j = uid !== undefined ? wallJoin.get(uid) : undefined;
  // Esquina corrida al frente / atrás: su propio dibujo
  const co = (p as Partial<Placed>).o;
  if (co && CORNER_ID.test(p.id)) {
    const base = `${p.id}_${p.r}_${co > 0 ? "f" : "b"}`;
    const im = (j ? img(`${base}_j${j}`) : null) ?? img(base);
    if (im) return { im, mirror: false };
  }
  if (j) {
    const im = (p.on ? img(`${p.id}_${p.r}_j${j}_on`) : null) ?? img(`${p.id}_${p.r}_j${j}`);
    if (im) return { im, mirror: false };
  }
  // Árbol frutal recién plantado: un arbolito; en otra temporada, su dibujo de esa temporada
  const alt = p.young ? "ft_sapling" : seasonName(p.id);
  return def ? (alt ? furniImage(alt, p.r) ?? (p.young ? null : furniImage(p.id, p.r, !!p.on)) : furniImage(p.id, p.r, !!p.on)) : null;
}

/** La sombra de un mueble en el piso: su silueta aplastada y estirada según el sol */
function furniShadow(sg: CanvasRenderingContext2D, p: Pick<Placed, "id" | "x" | "y" | "r" | "on" | "young">, sun: { sx: number; sy: number }): void {
  const def = furniDef(p.id);
  const got = furniSprite(p);
  if (!def || !got || def.rug) return;
  const { im, mirror } = got;
  const [w, d] = rotSize(def, p.r);
  const [sx, sy] = furniIso(p);
  const left = sx - d * HW;
  const bottom = sy + (w + d) * HH;
  const Wd = (w + d) * HW;
  const H = im.naturalHeight;
  // La altura se mide desde el centro de su lugar en el piso (donde está parado)
  const base = bottom - ((w + d) * HH) / 2;
  const Hb = H - ((w + d) * HH) / 2;
  // Cada punto se va al piso: lo más alto queda más lejos (y = abajo, hacia la cámara)
  sg.save();
  sg.transform(1, 0, -sun.sx, -sun.sy, left + sun.sx * Hb, base + sun.sy * Hb);
  if (mirror) {
    sg.translate(Wd, 0);
    sg.scale(-1, 1);
  }
  sg.drawImage(im, 0, 0, Wd, H);
  sg.restore();
}

/** Sombrita de contacto: donde el mueble toca el piso (se ve asentado, no flotando) */
function contactShadow(g: CanvasRenderingContext2D, p: Pick<Placed, "id" | "x" | "y" | "r">): void {
  const def = furniDef(p.id);
  if (!def || def.rug) return;
  const [w, d] = rotSize(def, p.r);
  const [sx, sy] = furniIso(p);
  // Centro del rombo de su lugar, encogido un poco
  const cx = sx + (w - d) * HH;
  const cy = sy + ((w + d) * HH) / 2;
  const k = 0.86;
  g.beginPath();
  g.moveTo(cx + (sx - cx) * k, cy + (sy - cy) * k);
  const [rx, ry] = iso(p.x + w, p.y);
  g.lineTo(cx + (rx - cx) * k, cy + (ry - cy) * k);
  const [bx, by] = iso(p.x + w, p.y + d);
  g.lineTo(cx + (bx - cx) * k, cy + (by - cy) * k);
  const [lx, ly] = iso(p.x, p.y + d);
  g.lineTo(cx + (lx - cx) * k, cy + (ly - cy) * k);
  g.closePath();
  g.fill();
}

/** Nivel de combate de quien juega (para pintar el nivel de los monstruos) */
let mineLv = 1;
export function setMineLv(lv: number): void {
  mineLv = lv;
}

/** Cofres de la mina cerrados con llave (llevan candado mientras sigan cerrados) */
let lockedChests = new Set<number>();
export function setLockedChests(uids: number[]): void {
  lockedChests = new Set(uids);
}
export function unlockChest(uid: number): void {
  lockedChests.delete(uid);
}
/** Rocas que esconden la llave de un cofre (brillan de vez en cuando) */
let keyRocks = new Set<number>();
export function setKeyRocks(uids: number[]): void {
  keyRocks = new Set(uids);
}
/** Destello dorado de una roca con llave: una estrellita que aparece cada tanto */
function drawKeyGlint(g: CanvasRenderingContext2D, x: number, y: number, uid: number): void {
  const T = 2600;
  const t = ((performance.now() + uid * 977) % T) / T;
  if (t > 0.22) return;
  const k = Math.sin((t / 0.22) * Math.PI);
  const ox = ((uid * 37) % 13) - 6;
  const oy = ((uid * 53) % 9) - 4;
  x = Math.round(x + ox);
  y = Math.round(y + oy);
  const r = Math.round(1 + k * 4);
  g.fillStyle = "#ffe07a";
  g.fillRect(x - r, y, r * 2 + 1, 1);
  g.fillRect(x, y - r, 1, r * 2 + 1);
  g.fillStyle = "#ffffff";
  g.fillRect(x - 1, y - 1, 3, 3);
}
/** Candado de pixeles: arco de metal y cuerpo dorado con su cerradura */
function drawPadlock(g: CanvasRenderingContext2D, x: number, y: number): void {
  const bob = Math.round(Math.sin(performance.now() / 420) * 1);
  x = Math.round(x);
  y = Math.round(y) + bob;
  const P = (c: string, px: number, py: number, w: number, h: number) => {
    g.fillStyle = c;
    g.fillRect(x + px, y + py, w, h);
  };
  // Arco
  P("#1a1420", -4, -8, 8, 2);
  P("#1a1420", -5, -7, 2, 6);
  P("#1a1420", 3, -7, 2, 6);
  P("#c8ccd8", -3, -7, 6, 1);
  P("#c8ccd8", -4, -6, 1, 5);
  P("#8a92a8", 3, -6, 1, 5);
  // Cuerpo
  P("#1a1420", -6, -2, 12, 10);
  P("#e0a030", -5, -1, 10, 8);
  P("#ffe07a", -5, -1, 10, 2);
  P("#a06a1a", -5, 5, 10, 2);
  P("#fff4c0", -4, -1, 2, 1);
  // Cerradura
  P("#2a1a10", -1, 1, 2, 2);
  P("#2a1a10", -1, 3, 2, 2);
}

function drawFurni(g: CanvasRenderingContext2D, p: Pick<Placed, "id" | "x" | "y" | "r" | "on" | "young">, alpha = 1) {
  const def = furniDef(p.id);
  const got = furniSprite(p);
  if (!def || !got) return;
  const { im, mirror } = got;
  const [w, d] = rotSize(def, p.r);
  const [sx, sy] = furniIso(p);
  const left = sx - d * HW;
  const bottom = sy + (w + d) * HH;
  g.globalAlpha = alpha;
  const uid = (p as Partial<Placed>).uid;
  drawWallStubs(g, p, uid, false);
  const sway = swayOk && SWAY.exec(p.id) && !currentCustom().art[`${p.id}_${p.r}`] ? swayOf(p.id) : 0;
  if (mirror) {
    g.save();
    g.translate(left + (w + d) * HW, 0);
    g.scale(-1, 1);
    if (sway) drawSwaying(g, im, 0, bottom - im.naturalHeight, (w + d) * HW, sway, (p.x + p.y) * 0.35, -1);
    else g.drawImage(im, 0, bottom - im.naturalHeight, (w + d) * HW, im.naturalHeight);
    g.restore();
  } else if (sway) drawSwaying(g, im, left, bottom - im.naturalHeight, (w + d) * HW, sway, (p.x + p.y) * 0.35);
  else g.drawImage(im, left, bottom - im.naturalHeight, (w + d) * HW, im.naturalHeight);
  drawWallStubs(g, p, uid, true);
  if (uid !== undefined && !p.on && lockedChests.has(uid) && p.id.startsWith("mn_chest_")) drawPadlock(g, sx, bottom - (w + d) * HH - im.naturalHeight * 0.28);
  if (uid !== undefined && keyRocks.has(uid)) drawKeyGlint(g, sx, bottom - (w + d) * HH - im.naturalHeight * 0.35, uid);
  g.globalAlpha = 1;
}

/** ¿Se mecen los árboles en este cuadro? (no con la cámara lejos ni en gráficos bajos: cuesta mucho) */
let swayOk = true;
/** Árboles y pinos que se mecen con el viento (los arbustos no se mueven) */
const SWAY = /^(tree|dc_tree|dc_appletree|dc_cherry|pine|dc_pine|ft_|palm|palm_plant)/;
function swayOf(id: string): number {
  if (id === "ft_sapling") return 0.7;
  if (id.includes("pine")) return 1.1;
  if (id.startsWith("palm")) return 1.6;
  return 1.4;
}

/** Cuánto se inclina la copa ahora (en pixeles del dibujo). El viento viene
 *  siempre del mismo lado: el árbol se va hacia allá y regresa, sin pasar
 *  mucho al otro lado. `phase` sale del lugar del árbol, así la ráfaga
 *  recorre el bosque como una ola y los vecinos se mueven casi juntos. */
function windLean(amp: number, phase: number): number {
  const t = performance.now() / 1000;
  const w = 0.6 * Math.sin(t * 0.85 - phase) + 0.4 * Math.sin(t * 0.31 - phase * 0.55);
  return amp * (0.3 + 0.7 * w);
}

/** Dibuja el árbol con la copa inclinada: el suelo y la base del tronco
 *  quietos, el tronco se dobla de a pixel y la copa se mueve entera
 *  (sin deformarse). `dir` es −1 cuando el dibujo va al revés. */
function drawSwaying(g: CanvasRenderingContext2D, im: HTMLImageElement, x: number, y: number, w: number, amp: number, phase: number, dir = 1): void {
  const H = im.naturalHeight;
  const ground = H - 16;
  const lean = windLean(amp, phase) * dir;
  const sx = w / im.naturalWidth;
  let y0 = 0;
  let cur = NaN;
  // Cada franja se encima 1 px con la de abajo: con zoom no entero no quedan rayitas
  const flush = (y1: number) => {
    if (y1 <= y0) return;
    const h = Math.min(H, y1 + 1) - y0;
    g.drawImage(im, 0, y0, im.naturalWidth, h, x + cur * sx, y + y0, w, h);
  };
  for (let row = 0; row <= H; row++) {
    let off = 0;
    if (row < H) {
      const h = Math.max(0, (ground - row) / ground);
      // 0 abajo, sube en el tronco y se queda fijo en toda la copa
      const k = h <= 0.12 ? 0 : h >= 0.42 ? 1 : (h - 0.12) / 0.3;
      off = Math.round(lean * k);
    }
    if (row === H || off !== cur) {
      if (!Number.isNaN(cur)) flush(row);
      y0 = row;
      cur = off;
    }
  }
}

/** Asientos que traen su respaldo aparte (los demás no tienen respaldo) */
const SEAT_FRONTS = new Set(["chair_wood", "chair_gamer", "armchair", "sofa", "bed", "bench", "dc_bench", "dc_bench_green", "dc_bench_white", "dc_bench_dark", "dc_bench_royal", "dc_bench_log", "dc_bench_stone", "ex_cafe_chair", "bed_black", "bed_pink", "bed_coffin", "chair_gamer_blue", "chair_gamer_pink", "chair_gamer_green", "cat_bed", "cat_bed_pink", "cat_bed_blue", "cat_chair", "cat_chair_pink", "cat_chair_blue"]);

/** Respaldo de un asiento visto de espaldas (imagen «<id>_<giro>_front», si la hay) */
function drawSeatFront(g: CanvasRenderingContext2D, p: Pick<Placed, "id" | "x" | "y" | "r">) {
  const def = furniDef(p.id);
  if (!def) return;
  const name = `${p.id}_${p.r}_front`;
  // Si el streamer cambió el dibujo del mueble, el respaldo viejo ya no le queda
  const art = currentCustom().art;
  if (art[name] === undefined && (art[`${p.id}_${p.r}`] || !SEAT_FRONTS.has(p.id))) return;
  if (missing(name)) return;
  const im = img(name);
  if (!im) return;
  const [w, d] = rotSize(def, p.r);
  const [sx, sy] = iso(p.x, p.y);
  g.drawImage(im, sx - d * HW, sy + (w + d) * HH - im.naturalHeight, (w + d) * HW, im.naturalHeight);
}

/** Datos de un piso o pared del catálogo */
function styleOf(id: string): StyleDef | null {
  const d = ITEM_BY_ID[id];
  return d && (d.kind === "floor" || d.kind === "wall") ? (d as StyleDef) : null;
}

/** Imagen de una casilla de piso: los cuádruples cambian según la casilla; los pintables se pintan */
export function floorTile(id: string, x: number, y: number, tint?: string | null): CanvasImageSource | null {
  const def = styleOf(id);
  const q = def?.quad ? (x & 1) | ((y & 1) << 1) : 0;
  const name = q ? `${id}_q${q}` : id;
  const t = def?.tint ? tint || def.tint : null;
  if (t) return tinted(name, t) ?? (q ? tinted(id, t) : null);
  return img(name) ?? (q ? img(id) : null);
}

/** Imagen de una casilla de pared (lado «l» o «r»). i = número de casilla (los murales usan dos) */
export function wallTile(id: string, side: "l" | "r", i: number, tint?: string | null): CanvasImageSource | null {
  const def = styleOf(id);
  const odd = def?.wide && (i & 1) === 1;
  const name = `${id}_${side}${odd ? "1" : ""}`;
  const t = def?.tint ? tint || def.tint : null;
  if (t) return tinted(name, t) ?? (odd ? tinted(`${id}_${side}`, t) : null);
  return img(name) ?? (odd ? img(`${id}_${side}`) : null);
}

/** Casilla de pared pintada aparte: «pared» o «pared#rrggbb» */
export function paintedWall(v: string, side: "l" | "r", i: number): CanvasImageSource | null {
  const cut = v.indexOf("#");
  return cut > 0 ? wallTile(v.slice(0, cut), side, i, v.slice(cut)) : wallTile(v, side, i);
}

/** Capa de moldura (zoclo, lambrín…) encima de la pared */
export function trimTile(id: string, side: "l" | "r", tint?: string | null): CanvasImageSource | null {
  const def = TRIM_BY_ID[id];
  if (!def) return null;
  const name = `trim_${id}_${side}`;
  return def.tint ? tinted(name, tint || def.tint) : img(name);
}

function tilePath(g: CanvasRenderingContext2D, x: number, y: number) {
  const [sx, sy0] = iso(x, y);
  const sy = curHeights ? sy0 - (curHeights[`${x},${y}`] ?? 0) * LEVEL_PX : sy0;
  g.beginPath();
  g.moveTo(sx, sy);
  g.lineTo(sx + HW, sy + HH);
  g.lineTo(sx, sy + TH);
  g.lineTo(sx - HW, sy + HH);
  g.closePath();
}

export function drawRoom(g: CanvasRenderingContext2D, o: DrawOpts): void {
  const { room, now } = o;
  useTerrain(room);
  computeWallJoins(room.items);
  const [RW, RD] = roomSize(room);
  const outdoor = !!room.outdoor;
  const cave = !!room.cave;
  const caveLetter = cave ? (BIOMES[room.cave as Biome]?.wall ?? "mn_wall_t").slice(-1) : "t";
  const caveKinds = cave ? caveKindsOf(room) : null;
  // Lo que se ve en pantalla (en coordenadas del cuarto): lo de fuera no se dibuja
  const tr = g.getTransform();
  const vx0 = -tr.e / tr.a;
  const vy0 = -tr.f / tr.d;
  const vx1 = (g.canvas.width - tr.e) / tr.a;
  const vy1 = (g.canvas.height - tr.f) / tr.d;
  swayOk = gfx !== "bajo" && Math.abs(tr.a) >= 0.75;
  viewScale = Math.abs(tr.a);
  const seen = (sx: number, sy: number, tall = 0) => sx + HW >= vx0 && sx - HW <= vx1 && sy + TH >= vy0 && sy - tall <= vy1;
  // Piso (algunas casillas pueden tener otro: agua, muelle…). Al aire libre el
  // piso sigue más allá de la orilla: el mar hacia el frente, el pasto atrás
  curSeason = room.outdoor && room.season ? room.season : null;
  const fl = img(seasonName(room.floor) ?? room.floor) ?? img(room.floor);
  // Casillas que caben en pantalla (al aire libre se dibuja todo lo visible)
  let [x0, x1, y0, y1] = [0, RW, 0, RD];
  if (outdoor || cave) {
    const cs = [tileAt(vx0, vy0 - 140), tileAt(vx1, vy0 - 140), tileAt(vx0, vy1 + 20), tileAt(vx1, vy1 + 20)];
    x0 = Math.min(...cs.map((c) => c[0])) - 2;
    x1 = Math.max(...cs.map((c) => c[0])) + 2;
    y0 = Math.min(...cs.map((c) => c[1])) - 2;
    y1 = Math.max(...cs.map((c) => c[1])) + 2;
  }
  /** Piso (sin tinte) de una casilla del cuarto */
  const rawAt = (x: number, y: number) => room.tiles?.[`${x},${y}`] ?? room.floor;
  const lvlOf = (x: number, y: number) => curHeights?.[`${x},${y}`] ?? 0;
  /** La imagen de ese piso en esa casilla (temporada, tinte, variantes y el agua que se mueve) */
  const natIm = (raw: string, x: number, y: number): [string, CanvasImageSource | null] => {
    const cut = raw.indexOf("#");
    let base = cut > 0 ? raw.slice(0, cut) : raw;
    if (base === "floor_water" && Math.floor(now / 650 + (x * 3 + y * 5) * 0.37) % 2) base = "floor_water2";
    const sid = seasonName(base);
    const q = (x & 1) | ((y & 1) << 1);
    const im = (sid ? img(sid) : null) ?? (cut > 0 ? floorTile(base, x, y, raw.slice(cut)) : floorTile(base, x, y)) ?? img(base);
    return [`${raw}|${sid ?? base}|${q}`, im];
  };
  /**
   * Uniones: en la casilla (x, y) a nivel lv, los pisos vecinos más «fuertes» se meten con
   * orilla irregular. only: solo esos lados (bits); self: el piso que manda aquí (o el suyo).
   */
  const blendAt = (dg: CanvasRenderingContext2D, x: number, y: number, sx: number, top: number, lv: number, only = 15, self?: number) => {
    const p = self ?? BLEND_PRI[rawAt(x, y).split("#")[0]];
    if (p === undefined) return;
    for (let k = 0; k < 4; k++) {
      if (!(only & (1 << k))) continue;
      const [dx, dy] = k === 0 ? [-1, 0] : k === 1 ? [0, -1] : k === 2 ? [1, 0] : [0, 1];
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= RW || ny >= RD) continue;
      if (lvlOf(nx, ny) !== lv || curRamps?.[`${nx},${ny}`] !== undefined) continue;
      const nraw = rawAt(nx, ny);
      const pn = BLEND_PRI[nraw.split("#")[0]];
      if (pn === undefined || pn <= p) continue;
      const [key, im] = natIm(nraw, nx, ny);
      if (!im) continue;
      const along = k === 0 || k === 2 ? y : x;
      const lineN = k === 0 ? x : k === 1 ? y : k === 2 ? x + 1 : y + 1;
      const f = fringe(key, im, k, ((along % 4) + 4) % 4, ((lineN % 3) + 3) % 3, nraw.startsWith("floor_water"));
      if (f) dg.drawImage(f, sx - HW, top);
    }
  };
  /** ¿Esta casilla se mueve? (se pinta en cada cuadro, no se guarda) */
  const isDyn = (id: string | undefined, x: number, y: number, inside: boolean): boolean => {
    if (id && ANIM_FLOORS.has(id)) return true;
    if (!outdoor || !inside) return false;
    // la orilla del agua (espuma) que se mete en el pasto
    return rawAt(x - 1, y) === "floor_water" || rawAt(x + 1, y) === "floor_water" || rawAt(x, y - 1) === "floor_water" || rawAt(x, y + 1) === "floor_water";
  };
  const decor: Array<{ key: number; p: Pick<Placed, "id" | "x" | "y" | "r"> }> = [];
  /** Cueva: bloques de pared (se ordenan con todo lo demás) */
  const blocks: Array<{ key: number; x: number; y: number; im: HTMLImageElement }> = [];
  /** El arbolito (o arbusto, roca…) de relleno más allá de la orilla: siempre el mismo en cada casilla */
  const decorId = (x: number, y: number): string | null => {
    if (x >= 0 && y >= 0 && x < RW && y < RD) return null;
    const cx = Math.max(0, Math.min(RW - 1, x));
    const cy = Math.max(0, Math.min(RD - 1, y));
    const id = room.tiles?.[`${cx},${cy}`];
    const h = (((x * 73856093) ^ (y * 19349663)) >>> 0) % 100;
    const desert = room.world === "@desierto";
    if (room.world && !cave && id !== "floor_water" && id !== "floor_dock" && (id !== "floor_sand" || desert)) {
      const out = Math.max(-x, x - RW + 1, -y, y - RD + 1);
      const road = !!id && /^floor_(cobble|path|flagstone|ruins|sand_rock)$/.test(id) && !!exitAt(room, cx, cy);
      if (road && out <= 3) return null;
      // Lo de más allá de la orilla según el lugar
      const biome = BORDER_SETS[room.world];
      if (biome) return h < biome.p ? biome.ids[h % biome.ids.length] : null;
      const piney = room.world === "@montes" || room.world === "@bosque";
      const set = piney ? ["pine", "dc_pine", "pine", "tree", "dc_pine"] : ["tree", "dc_tree", "pine", "dc_tree", "tree"];
      return h < 78 ? set[h % set.length] : h < 88 ? "bush" : h < 92 ? "rock" : null;
    }
    if (id !== "floor_grass") return null;
    return h < 10 ? "tree" : h < 18 ? "pine" : h < 23 ? "bush" : h < 27 ? "flowers" : h < 29 ? "rock" : null;
  };
  /** Pedazos de bosque de relleno ya pintados en este cuadro (no se dibujan uno por uno) */
  const forestReady = new Set<number>();
  const forestHas = (x: number, y: number) => forestReady.size > 0 && forestReady.has(Math.floor(x / CHUNK) * 4099 + Math.floor(y / CHUNK));
  /** Una casilla del piso: bake = se pinta en el piso guardado (sin lo que se mueve) */
  const tileStep = (dg: CanvasRenderingContext2D, x: number, y: number, bake: boolean): void => {
    const inside = x >= 0 && y >= 0 && x < RW && y < RD;
    const [sx, sy] = iso(x, y);
    let id = room.tiles?.[`${Math.max(0, Math.min(RW - 1, x))},${Math.max(0, Math.min(RD - 1, y))}`];
    if (!inside && room.world && !cave && id !== "floor_water" && id !== "floor_dock" && (id !== "floor_sand" || room.world === "@desierto")) {
      // Mundo abierto: más allá de la orilla hay bosque tupido (el camino de una
      // salida sigue unas casillas y se pierde entre los árboles)
      const out = Math.max(-x, x - RW + 1, -y, y - RD + 1);
      const road = !!id && /^floor_(cobble|path|flagstone|ruins)$/.test(id) && !!exitAt(room, Math.max(0, Math.min(RW - 1, x)), Math.max(0, Math.min(RD - 1, y)));
      if (!road || out > 3) id = out <= 1 && id && !road ? id : undefined;
      if (!bake && !forestHas(x, y) && seen(sx, sy, 150)) {
        const deco = decorId(x, y);
        if (deco) decor.push({ key: x + y, p: { id: deco, x, y, r: 0 } });
      }
    } else if (!inside) {
      if (id === "floor_dock") id = "floor_water";
      // Árboles y arbustos más allá del pasto (siempre los mismos en cada casilla)
      if (!bake && !forestHas(x, y) && seen(sx, sy, 130)) {
        const deco = decorId(x, y);
        if (deco) decor.push({ key: x + y, p: { id: deco, x, y, r: 0 } });
      }
    }
    // Cueva: acantilado detrás del piso, bordito de piedras delante y oscuridad más allá
    if (cave && (!inside || (id && id.startsWith("mn_wall")))) {
      if (!bake && !seen(sx, sy, 80)) return;
      const kind = inside ? caveKinds!.get(`${x},${y}`) ?? "void" : "void";
      const letter = (inside && id ? id.slice(-1) : caveLetter) || "t";
      const v = ((x * 73856093) ^ (y * 19349663)) >>> 0;
      const voidIm = img(`mn_void_${letter}`);
      if (bake || !cacheOn || unbaked.has(Math.floor(x / CHUNK) * 4099 + Math.floor(y / CHUNK))) {
        if (kind === "lip") {
          // El bordito va sobre el piso de la cueva (se ve el piso alrededor)
          const fim = img(room.floor);
          if (fim) dg.drawImage(fim, sx - HW, sy);
        } else if (voidIm) dg.drawImage(voidIm, sx - HW, sy);
        else {
          dg.fillStyle = "#17110d";
          tilePath(dg, x, y);
          dg.fill();
        }
      }
      if (!bake && kind !== "void") {
        const bim = img(kind === "cliff" ? `mn_cliff_${letter}_${v % 4}` : `mn_lip_${letter}_${v % 2}`) ?? (id ? img(id) : null);
        if (bim) blocks.push({ key: x + y, x, y, im: bim });
      }
      return;
    }
    if (!bake && !seen(sx, sy)) return;
    // Lo que se mueve (agua, lava, estanques, la pista de baile y la orilla del agua)
    // se pinta en cada cuadro; lo demás ya está guardado en el piso
    if (cacheOn && !(unbaked.size && unbaked.has(Math.floor(x / CHUNK) * 4099 + Math.floor(y / CHUNK))) && (bake ? isDyn(id, x, y, inside) : !isDyn(id, x, y, inside))) return;
    // El agua (y la lava) se mueve: dos cuadros que se turnan (desfasados por casilla)
    if (id === "floor_water" && Math.floor(now / 650 + (x * 3 + y * 5) * 0.37) % 2) id = "floor_water2";
    if (id === "floor_lava" && Math.floor(now / 500 + (x * 5 + y * 3) * 0.41) % 2) id = "floor_lava2";
    if (id === "floor_kr_dance") id = danceTile(x, y, now) ?? id;
    if ((id === "floor_pond" || id === "floor_pondh" || id === "floor_pondj" || id === "floor_ponds" || id === "floor_pit") && Math.floor(now / 900 + (x * 3 + y * 5) * 0.37) % 2) id += "2";
    // Estanques, musgo, escarcha: van sobre el suelo de la cueva con la orilla irregular
    const fam = id ? EDGE_FAM[id] : undefined;
    if (fam && inside) {
      const eim = img(id!);
      if (fl) dg.drawImage(fl, sx - HW, sy);
      if (eim) {
        const same = (nx: number, ny: number) => {
          if (nx < 0 || ny < 0 || nx >= RW || ny >= RD) return true;
          const t = room.tiles?.[`${nx},${ny}`];
          return !!t && (EDGE_FAM[t] === fam || t.startsWith("mn_wall"));
        };
        const bits = (same(x - 1, y) ? 1 : 0) | (same(x, y - 1) ? 2 : 0) | (same(x + 1, y) ? 4 : 0) | (same(x, y + 1) ? 8 : 0);
        dg.drawImage(edgedTile(id!, eim, bits, (x * 7 + y * 13) % 4), sx - HW, sy);
      }
      if (caveKinds) {
        const l = caveKinds.get(`${x - 1},${y}`) === "cliff";
        const t = caveKinds.get(`${x},${y - 1}`) === "cliff";
        if (l || t) caveShade(dg, sx, sy, l, t);
      }
      return;
    }
    const sid = id ? seasonName(id) : null;
    let im: CanvasImageSource | null;
    if (id) {
      // Casilla pintada por el dueño: «piso» o «piso#rrggbb»
      const cut = id.indexOf("#");
      im = (sid ? img(sid) : null) ?? (cut > 0 ? floorTile(id.slice(0, cut), x, y, id.slice(cut)) : floorTile(id, x, y)) ?? fl;
    } else im = (curSeason && seasonName(room.floor)) || cave ? fl : floorTile(room.floor, x, y, room.floorTint) ?? fl;
    if (im) dg.drawImage(im, sx - HW, sy);
    else {
      tilePath(dg, x, y);
      dg.fillStyle = "#b98552";
      dg.fill();
    }
    if (outdoor && inside && !lvlOf(x, y)) blendAt(dg, x, y, sx, sy, 0);
    // Cueva: sombra al pie de los acantilados (el piso se oscurece junto a la pared)
    if (caveKinds && inside) {
      const l = caveKinds.get(`${x - 1},${y}`) === "cliff";
      const t = caveKinds.get(`${x},${y - 1}`) === "cliff";
      if (l || t) caveShade(dg, sx, sy, l, t);
    }

  };
  // El piso se guarda en pedazos ya pintados (se dibujan de un golpe); solo lo que
  // se mueve se pinta casilla por casilla. Con la cámara lejos ahorra miles de dibujos
  const cacheOn = floorCacheOn;
  /** Pedazos que todavía no se guardan (este cuadro se pintan casilla por casilla) */
  const unbaked = new Set<number>();
  const scale = Math.abs(tr.a) >= 0.9 ? 1 : 0.5;
  // El bosque de relleno de afuera también se guarda (con la cámara lejos o en gráficos bajos)
  const forestOn = cacheOn && outdoor && (scale === 0.5 || gfx === "bajo");
  const forestBack: Array<[number, number, HTMLCanvasElement]> = [];
  const forestFront: Array<[number, number, HTMLCanvasElement]> = [];
  if (cacheOn) {
    const sig = `${room.owner}|${room.floor}|${room.floorTint ?? ""}|${curSeason ?? ""}|${outdoor}|${cave}|${scale}`;
    if (sig !== floorSig || room.tiles !== floorTilesRef || room.heights !== floorHeightsRef) {
      floorSig = sig;
      floorTilesRef = room.tiles;
      floorHeightsRef = room.heights;
      floorChunks.clear();
      forestChunks.clear();
    }
    const cx0 = Math.floor(x0 / CHUNK);
    const cx1 = Math.floor((x1 - 1) / CHUNK);
    const cy0 = Math.floor(y0 / CHUNK);
    const cy1 = Math.floor((y1 - 1) / CHUNK);
    const nowMs = performance.now();
    let baked = 0;
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const [ox, oy] = iso(cx * CHUNK, cy * CHUNK);
        const left = ox - CHUNK * HW;
        if (left + CHUNK * TW < vx0 || left > vx1 || oy + CHUNK * TH < vy0 || oy > vy1) continue;
        const key = `${cx},${cy}`;
        let ch = floorChunks.get(key);
        // Si llegó arte nuevo se vuelve a pintar (sin rehacer todo en cada imagen que llega)
        const stale = !!ch && ch.gen !== artGen && nowMs - ch.at > 400;
        if (!ch && baked >= 6) unbaked.add(cx * 4099 + cy);
        if ((!ch && baked < 6) || (stale && baked < 2)) {
          baked++;
          const cv = ch?.cv ?? document.createElement("canvas");
          cv.width = CHUNK * TW * scale;
          cv.height = CHUNK * TH * scale;
          const cg = cv.getContext("2d")!;
          cg.setTransform(scale, 0, 0, scale, -left * scale, -oy * scale);
          cg.imageSmoothingEnabled = false;
          for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++)
            for (let y = cy * CHUNK; y < (cy + 1) * CHUNK; y++) {
              if (!outdoor && !cave && (x < 0 || y < 0 || x >= RW || y >= RD)) continue;
              tileStep(cg, x, y, true);
            }
          ch = { cv, gen: artGen, at: nowMs };
          floorChunks.set(key, ch);
          // Que no crezca sin fin (al recorrer un mapa grande)
          if (floorChunks.size > (scale === 1 ? 28 : 90)) floorChunks.delete(floorChunks.keys().next().value!);
        } else if (ch) {
          // el más usado al final (el más viejo es el que se tira)
          floorChunks.delete(key);
          floorChunks.set(key, ch);
        }
        if (ch) g.drawImage(ch.cv, left, oy, CHUNK * TW, CHUNK * TH);
        // Bosque de relleno de este pedazo (solo si tiene casillas de afuera)
        const hasOut = cx * CHUNK < 0 || cy * CHUNK < 0 || (cx + 1) * CHUNK > RW || (cy + 1) * CHUNK > RD;
        if (!forestOn || !hasOut) continue;
        let fc = forestChunks.get(key);
        const fstale = !!fc && fc.gen !== artGen && nowMs - fc.at > 400;
        if ((!fc && baked < 6) || (fstale && baked < 2)) {
          baked++;
          const items: Array<Pick<Placed, "id" | "x" | "y" | "r">> = [];
          for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++)
            for (let y = cy * CHUNK; y < (cy + 1) * CHUNK; y++) {
              const id = decorId(x, y);
              if (id) items.push({ id, x, y, r: 0 });
            }
          items.sort((a, b) => a.x + a.y - (b.x + b.y));
          const cv = fc?.cv ?? document.createElement("canvas");
          cv.width = CHUNK * TW * scale;
          cv.height = (CHUNK * TH + FOREST_TOP) * scale;
          const cg = cv.getContext("2d")!;
          cg.setTransform(scale, 0, 0, scale, -left * scale, -(oy - FOREST_TOP) * scale);
          cg.imageSmoothingEnabled = false;
          cg.fillStyle = "rgba(20, 16, 30, 0.12)";
          for (const it of items) contactShadow(cg, it);
          for (const it of items) drawFurni(cg, it);
          fc = { cv, gen: artGen, at: nowMs };
          forestChunks.set(key, fc);
          if (forestChunks.size > 90) forestChunks.delete(forestChunks.keys().next().value!);
        }
        if (!fc) continue;
        forestReady.add(cx * 4099 + cy);
        // Atrás de todo (x o y negativos) o enfrente de todo (más allá del frente)
        (cx < 0 || cy < 0 ? forestBack : forestFront).push([cx + cy, left, fc.cv]);
        forestTop.set(fc.cv, oy - FOREST_TOP);
      }
  }
  for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) tileStep(g, x, y, false);
  // El bosque de atrás (ya pintado), de lo más lejano a lo más cercano
  const blitForest = (arr: Array<[number, number, HTMLCanvasElement]>) => {
    arr.sort((a, b) => a[0] - b[0]);
    for (const [, left, cv] of arr) g.drawImage(cv, left, forestTop.get(cv) ?? 0, CHUNK * TW, CHUNK * TH + FOREST_TOP);
  };
  blitForest(forestBack);
  if (!outdoor && !cave) {
    // Sombra suave del piso junto a las paredes (da profundidad)
    const [ax, ay] = iso(0, 0);
    const [bx, by] = iso(1, 0);
    const [cx, cy] = iso(0, 1);
    g.save();
    g.transform(bx - ax, by - ay, cx - ax, cy - ay, ax, ay);
    const gl = g.createLinearGradient(0, 0, 0.8, 0);
    gl.addColorStop(0, "rgba(30, 16, 10, 0.30)");
    gl.addColorStop(1, "rgba(30, 16, 10, 0)");
    g.fillStyle = gl;
    g.fillRect(0, 0, 0.8, RD);
    const gr = g.createLinearGradient(0, 0, 0, 0.8);
    gr.addColorStop(0, "rgba(30, 16, 10, 0.22)");
    gr.addColorStop(1, "rgba(30, 16, 10, 0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, RW, 0.8);
    g.restore();
    // Tapete de la puerta
    tilePath(g, DOOR.x, DOOR.y);
    g.fillStyle = "rgba(40, 20, 10, 0.35)";
    g.fill();
  }
  // Paredes: borde izquierdo (x = 0) y borde de arriba (y = 0); afuera no hay
  const noWalls = outdoor || cave;
  // Cada lado puede llevar su propio tapiz y color; la moldura va encima
  const wallR = room.wallR ?? room.wall;
  const tintR = room.wallRTint ?? (wallR === room.wall ? room.wallTint : undefined);
  const trim = !noWalls && room.trim && TRIM_BY_ID[room.trim] ? room.trim : null;
  if (!noWalls) {
    for (let y = 0; y < RD; y++) {
      const [sx, sy] = iso(0, y);
      const wl = room.wallTiles?.[`l${y}`] ? paintedWall(room.wallTiles[`l${y}`], "l", y) : wallTile(room.wall, "l", y, room.wallTint);
      if (wl) g.drawImage(wl, sx - HW, sy + HH - (wl as HTMLCanvasElement).height);
      const tl = trim ? trimTile(trim, "l", room.trimTint) : null;
      if (tl) g.drawImage(tl, sx - HW, sy + HH - (tl as HTMLCanvasElement).height);
    }
    // Si la pared nueva solo trae el lado izquierdo, el derecho es su espejo
    const wrMirror = missing(`${wallR}_r`) ? wallTile(wallR, "l", 0, tintR) : null;
    for (let x = 0; x < RW; x++) {
      const [sx, sy] = iso(x, 0);
      const pw = room.wallTiles?.[`r${x}`];
      const wr = pw ? paintedWall(pw, "r", x) : wrMirror ? null : wallTile(wallR, "r", x, tintR);
      if (wr) g.drawImage(wr, sx, sy - WALL_H);
      else if (wrMirror && !pw) {
        g.save();
        g.translate(sx + HW, 0);
        g.scale(-1, 1);
        g.drawImage(wrMirror, 0, sy - WALL_H);
        g.restore();
      }
      const tr = trim ? trimTile(trim, "r", room.trimTint) : null;
      if (tr) g.drawImage(tr, sx, sy - WALL_H);
    }
  }
  /** ¿Se ve algo en esas casillas? (al aire libre, para no dibujar miles de cosas fuera de pantalla) */
  const onScreen = (x: number, y: number, w = 1, d = 1) => !(outdoor || cave) || (x + w >= x0 && x <= x1 && y + d >= y0 && y <= y1);
  // Tapetes (pegados al piso)
  for (const p of room.items) {
    const def = furniDef(p.id);
    if (!def?.rug || p.uid === o.moving || !onScreen(p.x, p.y)) continue;
    drawFurni(g, p);
    // Construyendo: el tapete o camino bajo el puntero / elegido se marca
    if (p.uid === o.hot || p.uid === o.selected)
      for (const [x, y] of footprint(def, p.x, p.y, p.r)) {
        tilePath(g, x, y);
        g.strokeStyle = p.uid === o.selected ? "#fbbf24" : "rgba(255,255,255,0.9)";
        g.lineWidth = p.uid === o.selected ? 2 : 1.5;
        g.stroke();
      }
  }
  // Sala del acertijo: lo que explica cómo se juega (en el piso, bajo todo lo demás)
  if (o.mine?.puzzle) drawPuzzleFloor(g, room, o.mine.puzzle, now, o.hover);
  // Mundo abierto: salidas (flechas en las orillas, tapete brillante en las puertas)
  if (room.exits?.length) drawExitsFloor(g, room, now);

  // Mina: zonas de las habilidades y dónde va a caer el golpe del jefe
  if (o.mine?.fields?.length) drawFields(g, o.mine.fields, now);
  if (o.mine?.warn?.length) drawWarns(g, o.mine.warn, now);
  // Lo que alcanza la herramienta de la granja
  if (o.marks?.length) {
    for (const [x, y] of o.marks) {
      tilePath(g, x, y);
      g.fillStyle = "rgba(255, 236, 140, 0.22)";
      g.fill();
      g.strokeStyle = "rgba(255, 236, 140, 0.9)";
      g.lineWidth = 1;
      g.stroke();
    }
  }
  // Casilla bajo el puntero
  if (o.hover && !o.ghost && !o.marks?.length) {
    tilePath(g, o.hover[0], o.hover[1]);
    g.strokeStyle = "rgba(255,255,255,0.9)";
    g.lineWidth = 1;
    g.stroke();
  }
  // Marca de destino: un rombo que se encoge y se desvanece
  if (o.target) {
    const t = (o.now - o.target.at) / 700;
    if (t < 1) {
      const [cx, cy] = iso(o.target.x, o.target.y);
      const k = 1 - t * 0.45;
      g.save();
      g.translate(cx, cy + 16);
      g.scale(k, k);
      g.translate(-cx, -(cy + 16));
      tilePath(g, o.target.x, o.target.y);
      g.globalAlpha = 1 - t;
      g.lineWidth = 2;
      g.strokeStyle = "#ffffff";
      g.stroke();
      g.restore();
    }
  }
  // Construyendo: rejilla tenue (solo lo que se ve) para atinarle a las casillas
  if (o.grid) {
    g.beginPath();
    for (let y = Math.max(0, y0); y < Math.min(RD, y1); y++)
      for (let x = Math.max(0, x0); x < Math.min(RW, x1); x++) {
        const [sx, sy] = iso(x, y);
        if (!seen(sx, sy)) continue;
        g.moveTo(sx, sy);
        g.lineTo(sx + HW, sy + HH);
        g.moveTo(sx, sy);
        g.lineTo(sx - HW, sy + HH);
      }
    g.strokeStyle = "rgba(255, 250, 225, 0.32)";
    g.lineWidth = 1;
    g.stroke();
  }
  // Fantasma del mueble (sombra de su lugar)
  if (o.ghost) {
    const def = furniDef(o.ghost.id);
    if (def) {
      const pulse = o.ghost.pending ? 0.5 + 0.5 * Math.sin(now / 160) : 0;
      for (const [x, y] of footprint(def, o.ghost.x, o.ghost.y, o.ghost.r)) {
        tilePath(g, x, y);
        g.fillStyle = o.ghost.ok ? `rgba(80, 220, 120, ${0.3 + pulse * 0.2})` : "rgba(230, 70, 70, 0.4)";
        g.fill();
        g.strokeStyle = o.ghost.ok ? "rgba(140, 255, 170, 0.8)" : "rgba(255, 120, 120, 0.8)";
        g.lineWidth = 1;
        g.stroke();
      }
    }
  }
  // Muebles y avatares, de atrás hacia adelante
  type D = { key: number; draw: () => void };
  const list: D[] = [];
  // Lo que da sombra (se dibuja todo junto en el mapa de sombras, antes que los muebles)
  const casters: Caster[] = [];
  const contacts: Array<Pick<Placed, "id" | "x" | "y" | "r">> = [];
  /** Casilla de asiento → orden del mueble: quien se sienta va justo encima, salvo
   *  si el asiento mira hacia atrás (el respaldo queda delante y lo tapa) */
  const seatKey = new Map<string, { key: number; z: number }>();
  for (const p of room.items) {
    const def = furniDef(p.id);
    if (!def || def.rug || p.uid === o.moving) continue;
    const [w, d] = rotSize(def, p.r);
    if (!onScreen(p.x, p.y, w, d)) continue;
    // z: la capa que eligió el dueño (adelante o atrás de lo que tiene al lado)
    const key = p.x + w - 1 + (p.y + d - 1) + (p.z ?? 0);
    // Gente del pueblo (NPC): con la plantilla de humanos, como los jugadores
    const npc = NPC_BY_ID[p.id];
    if (npc) {
      casters.push((sg, sun) => blobShadow(sg, p.x, p.y, 44, sun));
      const nl = zAt(p.x, p.y);
      list.push({
        key: key + 0.2,
        draw: () => {
          g.save();
          g.translate(0, -nl);
          drawNpc(g, npc, p, now);
          g.restore();
        },
      });
      continue;
    }
    casters.push((sg, sun) => furniShadow(sg, p, sun));
    contacts.push(p);
    if (def.sit) {
      // Quien se sienta va encima del mueble, a la altura del asiento
      for (const [x, y] of footprint(def, p.x, p.y, p.r)) seatKey.set(`${x},${y}`, { key: key + 0.1, z: def.seat ?? 16 });
      // De espaldas, el respaldo queda delante: se vuelve a dibujar encima de quien está sentado
      if (p.r >= 2) list.push({ key: key + 0.15, draw: () => drawSeatFront(g, p) });
    }
    const crack = o.mine?.cracks.get(p.uid);
    const lift = curHeights ? zAt(p.x, p.y) : 0;
    list.push({
      key,
      draw: () => {
        if (lift) {
          g.save();
          g.translate(0, -lift);
        }
        if (crack) {
          // Roca golpeada: tiembla un instante y se le ven las grietas
          const sh = now - crack.at < 130 ? Math.sin(now / 14) * 2 : 0;
          g.save();
          g.translate(sh, 0);
          drawFurni(g, p);
          drawCracks(g, p.x, p.y, crack.left);
          g.restore();
        } else drawFurni(g, p);
        if (p.uid === o.hot && p.uid !== o.selected) {
          for (const [x, y] of footprint(def, p.x, p.y, p.r)) {
            tilePath(g, x, y);
            g.strokeStyle = "rgba(255,255,255,0.9)";
            g.lineWidth = 1.5;
            g.stroke();
          }
        }
        if (p.uid === o.selected) {
          for (const [x, y] of footprint(def, p.x, p.y, p.r)) {
            tilePath(g, x, y);
            g.strokeStyle = "#fbbf24";
            g.lineWidth = 2;
            g.stroke();
          }
        }
        if (lift) g.restore();
      },
    });
  }
  if (o.ghost) {
    const gh = o.ghost;
    const def = furniDef(gh.id);
    if (def) {
      const [w, d] = rotSize(def, gh.r);
      list.push({ key: gh.x + w - 1 + (gh.y + d - 1) + 0.05, draw: () => drawFurni(g, gh, 0.75) });
    }
  }
  // Jefe de mundo
  if (wbDraw && wbDraw.room === room.owner) {
    const w = wbDraw;
    const mm: MineMon = { id: 9999, k: w.k, hp: w.hp, max: w.max, x: w.x, y: w.y, px: w.x, py: w.y, t0: 0, ms: 1, hitAt: w.hitAt || undefined, deadAt: w.deadAt ?? undefined };
    casters.push((sg, sun) => blobShadow(sg, w.x, w.y, 90, sun));
    list.push({ key: w.x + w.y + 1.19, draw: () => drawMonster(g, mm, now) });
  }
  // Mascotas: siguen a su dueño (un pasito atrás) y se acomodan a su lado
  for (const a of o.avatars) {
    if (!a.pet) continue;
    const ap = avPos(a, now);
    const pp = petPos(a.login, ap, now);
    if (!onScreen(Math.round(pp.x), Math.round(pp.y))) continue;
    list.push({
      key: Math.ceil(pp.x) + Math.ceil(pp.y) + 0.15,
      draw: () => {
        const frame = pp.moving ? Math.floor(now / 150) % 2 : 0;
        const im = img(`an_${a.pet}_${frame}`) ?? img(`an_${a.pet}_0`);
        if (!im) return;
        const [sx, sy0] = iso(pp.x, pp.y);
        const fy = sy0 - zAt(pp.x, pp.y) + HH + 3;
        g.fillStyle = "rgba(0,0,0,0.2)";
        g.beginPath();
        g.ellipse(sx, fy - 1, im.naturalWidth * 0.32, 3, 0, 0, Math.PI * 2);
        g.fill();
        const bob = pp.moving ? 0 : Math.round(Math.sin(now / 500) * 0.5);
        if (pp.dir > 0) {
          g.save();
          g.translate(sx, 0);
          g.scale(-1, 1);
          g.drawImage(im, -Math.round(im.naturalWidth / 2), fy - im.naturalHeight + bob);
          g.restore();
        } else g.drawImage(im, sx - Math.round(im.naturalWidth / 2), fy - im.naturalHeight + bob);
      },
    });
  }
  const avById = new Map(o.avatars.map((a) => [a.login, a]));
  for (const a of o.avatars) {
    const p = avPos(a, now);
    // Si quitaron o movieron el asiento, ya no se dibuja sentado en el aire
    const seat = isSitting(a, now) ? seatKey.get(`${Math.round(p.x)},${Math.round(p.y)}`) : undefined;
    if (!seat) casters.push((sg, sun) => blobShadow(sg, p.x, p.y, 44, sun));
    const sitting = !!seat;
    // Al caminar entre dos casillas se dibuja con la de más adelante
    list.push({
      key: seat ? seat.key : Math.ceil(p.x) + Math.ceil(p.y) + 0.2,
      draw: () => {
        const [sx, sy0] = iso(p.x, p.y);
        const sy = sy0 - zAt(p.x, p.y);
        const emo = p.moving ? null : activeEmote(a, now);
        const t = (now - (a.emoteAt ?? 0)) / 1000;
        // Con alguien (abrazo, beso, chocar las cinco): se voltea hacia esa persona y se le acerca un poco
        const mate = emo && a.emoteTo ? avById.get(a.emoteTo) : undefined;
        const mp = mate ? avPos(mate, now) : null;
        const lean = mp && (emo === "hug" || emo === "highfive") ? Math.min(1, t * 4) * (emo === "hug" ? 5 : 3) : 0;
        const [lx, ly] = mp ? (() => {
          const [ax2, ay2] = iso(p.x, p.y);
          const [bx2, by2] = iso(mp.x, mp.y);
          const d = Math.hypot(bx2 - ax2, by2 - ay2) || 1;
          return [((bx2 - ax2) / d) * lean, ((by2 - ay2) / d) * lean];
        })() : [0, 0];
        const cx = sx + lx + (emo === "angry" ? Math.sin(t * 40) * 1 : emo === "cry" ? Math.sin(t * 25) * 0.6 : 0);
        // Bailar: brinquitos y cambia de pie; reír: se sacude; celebrar y aplaudir: saltitos;
        // reverencia: se agacha; en el piso o dormido: sentado más abajo
        const bob =
          emo === "dance"
            ? -Math.abs(Math.sin(t * 6)) * 4
            : emo === "laugh"
              ? Math.sin(t * 30) * 1
              : emo === "cheer"
                ? -Math.abs(Math.sin(t * 7)) * 6
                : emo === "clap"
                  ? -Math.abs(Math.sin(t * 12)) * 1.5
                  : emo === "highfive"
                    ? -Math.max(0, Math.sin(Math.min(1, t * 2.2) * Math.PI)) * 5
                    : emo === "bow"
                      ? Math.sin(Math.min(1, t / 2.4) * Math.PI) * 4
                      : emo === "hug"
                        ? Math.sin(t * 5) * 0.6
                        : 0;
        // Sentado: la cadera a la altura del asiento (un poquito hundida en el cojín)
        const cy = sy + HH + (seat ? -seat.z + 3 : emo === "sitfloor" || emo === "sleep" ? 4 : 0) + bob + ly;
        // sombra (sentado no: la tapa el mueble)
        if (!seat) {
          g.fillStyle = "rgba(0,0,0,0.2)";
          g.beginPath();
          g.ellipse(cx, sy + HH, 10, 4.5, 0, 0, Math.PI * 2);
          g.fill();
        }
        const frame = sitting || emo === "sitfloor" || emo === "sleep" ? 3 : p.moving ? 1 + p.step : emo === "dance" ? 1 + (Math.floor(t * 4) % 2) : emo === "cheer" ? 1 + (Math.floor(t * 6) % 2) : 0;
        const dir = emo === "dance" ? [3, 5, 3, 1][Math.floor(t * 2) % 4] : mp ? dirTo(Math.round(mp.x - p.x), Math.round(mp.y - p.y)) : emo === "bow" ? 3 : p.dir;
        // Mina: al recibir un golpe parpadea un ratito
        const hurt = o.mine?.hurt.get(a.login);
        if (hurt && now - hurt < 900 && Math.floor((now - hurt) / 90) % 2 === 0) return;
        // Corriendo: polvito en los pies
        if (p.moving && a.step && a.step < walkStep * 0.8) {
          const ph = (p.phase ?? 0) % 1;
          g.fillStyle = "rgba(220, 205, 170, 0.55)";
          for (let k = 0; k < 3; k++) {
            const q = (ph + k / 3) % 1;
            const r = 1.5 + q * 3;
            g.globalAlpha = 0.6 * (1 - q);
            g.beginPath();
            g.arc(cx - (k - 1) * 4 - q * 3, sy + HH - q * 5, r, 0, Math.PI * 2);
            g.fill();
          }
          g.globalAlpha = 1;
        }
        // Voltereta: da una vuelta completa en el aire mientras rueda
        if (a.roll && p.moving) {
          const tr = Math.min(1, (now - a.roll) / ((a.step ?? 115) * Math.max(1, a.path.length)));
          const side = p.dir >= 4 && p.dir <= 6 ? -1 : 1;
          g.save();
          g.translate(cx, cy - 12 - Math.sin(tr * Math.PI) * 6);
          g.rotate(side * tr * Math.PI * 2);
          g.translate(-cx, -(cy - 12));
          g.globalAlpha = 0.92;
          drawAvatar(g, a.look, cx, cy, dir, 1, undefined, activeExpr(a, now));
          g.restore();
          g.globalAlpha = 1;
          return;
        }
        drawAvatar(g, a.look, cx, cy, dir, frame, p.moving ? p.phase : undefined, activeExpr(a, now));
        if (a.fish && !p.moving) drawRod(g, a.fish, cx, cy, now);
      },
    });
  }
  for (const d of decor) {
    list.push({ key: d.key - 0.5, draw: () => drawFurni(g, d.p) });
    casters.push((sg, sun) => furniShadow(sg, d.p, sun));
    contacts.push(d.p);
  }
  // Cultivos de la granja (antes que quien esté parado en la misma casilla)
  for (const [k, c] of Object.entries(room.crops ?? {})) {
    const [x, y] = k.split(",").map(Number);
    if (!onScreen(x, y)) continue;
    list.push({ key: x + y + 0.05, draw: () => drawCrop(g, c, x, y, now) });
  }
  // Hierba, piedras, ramas y cosas silvestres (paradas en su casilla)
  for (const [k, name] of Object.entries(room.props ?? {})) {
    const [x, y] = k.split(",").map(Number);
    if (!onScreen(x, y)) continue;
    list.push({
      key: x + y + 0.04,
      draw: () => {
        const im = img(name);
        if (!im) return;
        const [sx, sy] = iso(x, y);
        g.drawImage(im, sx - HW, sy + TH - im.naturalHeight);
      },
    });
  }
  // Animales de la granja y la mascota: dan vueltas cerca de su casa
  const bubbles: Array<() => void> = [];
  const sleeping = (() => {
    const h = gameHour(Date.now());
    return h >= 20.5 || h < 6;
  })();
  for (const a of room.animals ?? []) {
    const pet = a.kind === "perro" || a.kind === "gato";
    if (sleeping && !pet) continue;
    const ap = animalPos(a, room, now);
    if (!onScreen(Math.round(ap.x), Math.round(ap.y))) continue;
    casters.push((sg, sun) => blobShadow(sg, ap.x, ap.y, a.kind === "vaca" || a.kind === "oveja" || a.kind === "cabra" ? 28 : 16, sun));
    list.push({
      key: Math.ceil(ap.x) + Math.ceil(ap.y) + 0.2,
      draw: () => {
        const frame = ap.moving ? Math.floor(now / 170) % 2 : 0;
        const im = img(`an_${a.kind}_${frame}`) ?? img(`an_${a.kind}_0`);
        if (!im) return;
        const [sx, sy] = iso(ap.x, ap.y);
        const fy = sy + HH + 3;
        g.fillStyle = "rgba(0,0,0,0.2)";
        g.beginPath();
        g.ellipse(sx, fy - 1, im.naturalWidth * 0.32, 3, 0, 0, Math.PI * 2);
        g.fill();
        const bob = ap.moving ? 0 : Math.round(Math.sin(now / 600 + a.id) * 0.5);
        if (ap.dir > 0) {
          g.save();
          g.translate(sx, 0);
          g.scale(-1, 1);
          g.drawImage(im, -Math.round(im.naturalWidth / 2), fy - im.naturalHeight + bob);
          g.restore();
        } else g.drawImage(im, sx - Math.round(im.naturalWidth / 2), fy - im.naturalHeight + bob);
        if (a.ready) bubbles.push(() => drawBubble(g, sx, fy - im.naturalHeight - 4, a.ready!));
      },
    });
  }
  // Cueva: las paredes (las que quedan delante de ti se vuelven transparentes)
  if (blocks.length) {
    const meAv = o.avatars.find((a) => a.login === o.me);
    const mp = meAv ? avPos(meAv, now) : null;
    const [mx, my] = mp ? iso(mp.x, mp.y) : [0, 0];
    const mk = mp ? Math.ceil(mp.x) + Math.ceil(mp.y) : -1;
    for (const b of blocks) {
      list.push({
        key: b.key,
        draw: () => {
          const [sx, sy] = iso(b.x, b.y);
          const top = sy + TH - b.im.naturalHeight;
          const front = mp && b.key > mk && Math.abs(sx - mx) < 40 && top < my + HH && sy + TH > my - 50;
          if (front) g.globalAlpha = 0.45;
          g.drawImage(b.im, sx - HW, top);
          if (front) g.globalAlpha = 1;
        },
      });
    }
  }
  // Mina: monstruos (de atrás hacia adelante, con todo lo demás)
  if (o.mine) {
    for (const m of o.mine.mons.values()) {
      const p = monPos(m, now);
      if (!onScreen(Math.round(p.x), Math.round(p.y))) continue;
      list.push({ key: Math.ceil(p.x) + Math.ceil(p.y) + (MON_BY_ID[m.k]?.boss ? 1.19 : 0.19), draw: () => drawMonster(g, m, now) });
    }
  }
  // Terreno elevado: cada casilla alta es una columna (acantilado + su piso arriba) y
  // las escaleras, su escalón; se ordenan con todo (tapan lo que está detrás)
  if (curHeights) {
    const topIm = (x: number, y: number): CanvasImageSource | null => {
      const id = room.tiles?.[`${x},${y}`];
      const sid = id ? seasonName(id) : null;
      if (id) {
        const cut = id.indexOf("#");
        return (sid ? img(sid) : null) ?? (cut > 0 ? floorTile(id.slice(0, cut), x, y, id.slice(cut)) : floorTile(id, x, y)) ?? fl;
      }
      return curSeason && seasonName(room.floor) ? fl : floorTile(room.floor, x, y, room.floorTint) ?? fl;
    };
    const lvAt = (x: number, y: number) => (x < 0 || y < 0 || x >= RW || y >= RD ? 0 : curHeights![`${x},${y}`] ?? 0);
    const keys = new Set([...Object.keys(curHeights), ...Object.keys(curRamps ?? {})]);
    for (const k of keys) {
      const [x, y] = k.split(",").map(Number);
      const h = lvAt(x, y);
      const ramp = curRamps?.[k];
      const [sx, sy] = iso(x, y);
      if (!seen(sx, sy - h * LEVEL_PX - 50, 0) && !seen(sx, sy, 0)) continue;
      list.push({
        key: x + y - 0.45,
        draw: () => {
          const hL = lvAt(x, y + 1);
          const hR = lvAt(x + 1, y);
          for (let j = h - 1; j >= 0; j--) {
            const E = (j + 1) * LEVEL_PX;
            if (j >= hL) {
              const im = img(j === h - 1 ? "cliff_l_top" : "cliff_l");
              if (im) g.drawImage(im, sx - HW, sy + HH - E);
            }
            if (j >= hR) {
              const im = img(j === h - 1 ? "cliff_r_top" : "cliff_r");
              if (im) g.drawImage(im, sx, sy + HH - E);
            }
          }
          const ti = topIm(x, y);
          if (h > 0 && ti) {
            g.drawImage(ti, sx - HW, sy - h * LEVEL_PX);
            if (ramp === undefined) blendAt(g, x, y, sx, sy - h * LEVEL_PX, h);
            // Orillas de atrás (donde lo de atrás está más bajo): contorno del borde
            const ty = sy - h * LEVEL_PX;
            const back: Array<[number, number, number, number]> = [];
            if (lvAt(x - 1, y) < h && curRamps?.[`${x - 1},${y}`] === undefined) back.push([sx - HW, ty + HH, sx, ty]);
            if (lvAt(x, y - 1) < h && curRamps?.[`${x},${y - 1}`] === undefined) back.push([sx, ty, sx + HW, ty + HH]);
            for (const [ax, ay, bx, by] of back) {
              g.strokeStyle = "rgba(26,34,18,0.75)";
              g.lineWidth = 1;
              g.beginPath();
              g.moveTo(ax, ay - 0.5);
              g.lineTo(bx, by - 0.5);
              g.stroke();
              g.strokeStyle = "rgba(190,230,140,0.55)";
              g.beginPath();
              g.moveTo(ax, ay + 0.5);
              g.lineTo(bx, by + 0.5);
              g.stroke();
            }
          }
          if (ramp !== undefined) {
            const st = curRampStyle?.[k] ?? "piedra";
            const [sid, part] = st.split("~");
            const im = img(`ramp_${sid}_${ramp}${part ? `_${part}` : ""}`) ?? img(`ramp_piedra_${ramp}`);
            if (im) g.drawImage(im, sx - HW, sy + TH - h * LEVEL_PX - im.naturalHeight);
            // El pasto (o la tierra) de alrededor se mete sobre el pie de la escalera y
            // sobre su último escalón, con orilla irregular: no se ve el corte recto
            blendAt(g, x, y, sx, sy - h * LEVEL_PX, h, 0b1100, 0);
            if (part !== "a") {
              const [tdx, tdy] = [
                [-1, 0],
                [0, -1],
                [1, 0],
                [0, 1],
              ][ramp];
              if (lvAt(x + tdx, y + tdy) === h + 1) blendAt(g, x, y, sx, sy - (h + 1) * LEVEL_PX, h + 1, 1 << ramp, 0);
            }
          }
        },
      });
    }
  }
  list.sort((a, b) => a.key - b.key);
  drawShadows(g, room, casters, contacts, [vx0, vy0, vx1, vy1]);
  for (const d of list) d.draw();
  // El bosque de enfrente (ya pintado) va encima
  blitForest(forestFront);
  // Burbujas: lo que ya está listo (máquinas, colmenas, animales); encima de todo
  if (room.work) {
    const t = Date.now();
    for (const p of room.items) {
      const w = room.work[p.uid];
      if (!w || !onScreen(p.x, p.y)) continue;
      const def = furniDef(p.id);
      const got = def ? furniImage(p.id, p.r) : null;
      if (!def || !got) continue;
      const [fw, fd] = rotSize(def, p.r);
      const [sx, sy] = iso(p.x, p.y);
      const cx = sx - fd * HW + ((fw + fd) * HW) / 2;
      const top = sy + (fw + fd) * HH - got.im.naturalHeight;
      if (t >= w.done) drawBubble(g, cx, top - 2, w.e);
      else if (p.id !== "beehive") drawWorking(g, cx, top - 2, now);
    }
  }
  for (const b of bubbles) b();
  if (room.fest) drawFiesta(g, room, now);
  // Mina: golpes de las armas y lo que sale volando (encima de todo)
  if (o.mine) {
    for (const sw of o.mine.swings) {
      if (sw.ally) {
        const al = o.mine.mons.get(sw.ally);
        if (!al) continue;
        const p = monPos(al, now);
        const [sx, sy] = iso(p.x, p.y);
        drawSwing(g, sw, sx, sy + HH - 18, now);
        continue;
      }
      const a = o.avatars.find((x) => x.login === sw.login);
      if (!a) continue;
      const p = avPos(a, now);
      const [sx, sy] = iso(p.x, p.y);
      drawSwing(g, sw, sx, sy + HH - 22, now);
    }
  }
  if (cave) drawCave(g, room, o, now, [vx0, vy0, vx1, vy1]);
  else if (room.zone === "karaoke") drawClub(g, room, o, now, [vx0, vy0, vx1, vy1]);
  else if (outdoor) drawSky(g, room, now, [vx0, vy0, vx1, vy1]);
  else drawIndoorLights(g, room, now, [vx0, vy0, vx1, vy1]);
  drawMagic(g, room, now, [vx0, vy0, vx1, vy1]);
  // Números de daño y piedritas: después de la oscuridad (siempre se leen)
  if (o.mine?.warn?.length) drawFalling(g, o.mine.warn, now);
  if (o.mine?.proj?.length || o.mine?.hov?.length) drawProj(g, o.mine, now);
  if (o.mine?.target !== undefined) drawTarget(g, o.mine, now);
  if (o.mine) for (const f of o.mine.fx) drawFx(g, f, now);
  // Partículas (fuego, humo, magia, niebla, explosiones…): encima de la luz del lugar
  if (avFxQueue.length) flushAvatarFx(o.avatars, now);
  FX.setFxQuality(gfx);
  FX.drawParticles(g, now, room.owner, [vx0, vy0, vx1, vy1]);
  // Destello de las definitivas
  const flash = o.mine?.flash;
  if (flash) {
    const t = (now - flash.at) / flash.ms;
    if (t >= 0 && t < 1) {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = (1 - t) * (1 - t) * 0.26;
      g.fillStyle = flash.col;
      g.fillRect(0, 0, g.canvas.width, g.canvas.height);
      g.restore();
    }
  }
  // Vestíbulo de la mina: letrero que señala la bajada
  if (room.owner === "@mina") drawEntranceHint(g, room, now);
  // Afuera (el mundo llena la pantalla) las orillas se oscurecen un poco
  if (outdoor || cave) drawVignette(g);
  // Por qué no se puede poner ahí (encima de todo, sin oscurecer de noche)
  if (o.ghost && !o.ghost.ok && o.ghost.why) drawWhy(g, o.ghost.x, o.ghost.y, o.ghost.why);
}

/** Un NPC: su avatar (respira y voltea de vez en cuando), su nombre y su señal */
function drawNpc(g: CanvasRenderingContext2D, npc: NpcDef, p: Pick<Placed, "x" | "y" | "r" | "uid">, now: number): void {
  const [sx, sy] = iso(p.x, p.y);
  const cy = sy + HH;
  g.fillStyle = "rgba(0,0,0,0.2)";
  g.beginPath();
  g.ellipse(sx, cy, 10, 4.5, 0, 0, Math.PI * 2);
  g.fill();
  const base = npc.dir ?? [3, 5, 3, 1][p.r] ?? 3;
  // De vez en cuando voltea a un lado y regresa
  const k = Math.floor((now / 1000 + p.uid * 3.7) / 4) % 5;
  const dir = k === 3 ? (base + 1) % 8 : k === 4 ? (base + 7) % 8 : base;
  const breathe = Math.sin(now / 520 + p.uid) > 0.6 ? -1 : 0;
  drawAvatar(g, npc.look, sx, cy + breathe, dir, 0);
  // Nombre y oficio
  g.save();
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "bold 9px 'ClubPx', system-ui, sans-serif";
  const ny = Math.round(cy - 66);
  const nw = Math.round(Math.max(g.measureText(npc.name).width, 10)) + 10;
  g.fillStyle = "rgba(18, 12, 7, 0.72)";
  g.fillRect(Math.round(sx - nw / 2), ny - 6, nw, 12);
  g.fillStyle = npc.role === "quest" ? "#ffd76a" : npc.role === "shop" ? "#9ae0ff" : "#f1e3c2";
  g.fillText(npc.name, sx, ny);
  g.font = "7px 'ClubPx', system-ui, sans-serif";
  g.fillStyle = "#e8d8b8";
  g.strokeStyle = "rgba(0,0,0,0.85)";
  g.lineWidth = 2.5;
  g.strokeText(npc.title, sx, ny + 10);
  g.fillText(npc.title, sx, ny + 10);
  // Señal encima: «!» dorado (misiones) o una bolsita (tienda)
  const bob = Math.round(Math.sin(now / 260 + p.uid) * 2);
  const my = ny - 16 + bob;
  if (npc.role === "quest") {
    g.fillStyle = "#3a2414";
    g.fillRect(Math.round(sx) - 3, my - 7, 6, 11);
    g.fillRect(Math.round(sx) - 3, my + 5, 6, 5);
    g.fillStyle = "#ffd23a";
    g.fillRect(Math.round(sx) - 2, my - 6, 4, 9);
    g.fillRect(Math.round(sx) - 2, my + 6, 4, 3);
    g.fillStyle = "#fff4b0";
    g.fillRect(Math.round(sx) - 2, my - 6, 1, 9);
  } else if (npc.role === "shop") {
    const bx = Math.round(sx) - 5;
    g.fillStyle = "#3a2414";
    g.fillRect(bx - 1, my - 3, 12, 11);
    g.fillStyle = "#e8c060";
    g.fillRect(bx, my - 2, 10, 9);
    g.fillStyle = "#3a2414";
    g.fillRect(bx + 3, my - 6, 4, 1);
    g.fillRect(bx + 2, my - 5, 1, 3);
    g.fillRect(bx + 7, my - 5, 1, 3);
    g.fillStyle = "#fff4b0";
    g.fillRect(bx + 1, my - 1, 2, 2);
  }
  g.restore();
}

/** Letrero flotante con flecha que rebota encima de la bajada a la mina */
function drawEntranceHint(g: CanvasRenderingContext2D, room: Room, now: number): void {
  const ent = room.items.find((i) => i.id === "mn_entrance");
  if (!ent) return;
  const [sx, sy] = iso(ent.x + 1, ent.y + 1);
  const bob = Math.round(Math.sin(now / 260) * 3);
  const text = "⛏️ Entrar a la mina";
  g.save();
  g.font = "bold 10px 'ClubPx', system-ui, sans-serif";
  const w = Math.round(g.measureText(text).width) + 14;
  const bx = Math.round(sx - w / 2);
  const by = Math.round(sy - 112 + bob);
  // Papelito con contorno de tinta
  g.fillStyle = "rgba(0, 0, 0, 0.4)";
  g.fillRect(bx + 1, by + 2, w, 17);
  g.fillStyle = "#efe0bd";
  g.fillRect(bx, by, w, 17);
  g.strokeStyle = "#3a2414";
  g.lineWidth = 1.5;
  g.strokeRect(bx + 0.75, by + 0.75, w - 1.5, 15.5);
  g.fillStyle = "#3a2414";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, sx, by + 9);
  // Flecha que rebota
  const ay = by + 21 + Math.round((Math.sin(now / 200) + 1) * 2);
  g.fillStyle = "#d8503a";
  g.strokeStyle = "#3a2414";
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(sx - 7, ay);
  g.lineTo(sx + 7, ay);
  g.lineTo(sx, ay + 9);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

function drawWhy(g: CanvasRenderingContext2D, x: number, y: number, text: string): void {
  const [sx, sy] = iso(x, y);
  g.save();
  g.font = "bold 7px 'ClubPx', system-ui, sans-serif";
  const w = Math.min(160, g.measureText(text).width) + 8;
  const bx = Math.round(sx - w / 2);
  const by = Math.round(sy - 16);
  g.fillStyle = "rgba(120, 20, 20, 0.88)";
  g.beginPath();
  g.roundRect?.(bx, by, w, 11, 3);
  if (!g.roundRect) g.rect(bx, by, w, 11);
  g.fill();
  g.fillStyle = "#fff";
  g.textBaseline = "middle";
  g.fillText(text, bx + 4, by + 6, w - 8);
  g.restore();
}

/** Sombra de algo que camina (avatar, animal): una mancha que se estira con el sol */
function blobShadow(sg: CanvasRenderingContext2D, x: number, y: number, h: number, sun: { sx: number; sy: number }): void {
  const [sx, sy] = iso(x, y);
  const fy = sy + HH;
  // Sale de los pies y se estira hacia donde apunta el sol (como la de los muebles)
  const dx = sun.sx * h * 0.8;
  const dy = sun.sy * h * 0.8;
  const len = Math.hypot(dx, dy);
  sg.beginPath();
  sg.ellipse(sx, fy, 8, 4, 0, 0, Math.PI * 2);
  sg.fill();
  if (len > 2) {
    sg.beginPath();
    sg.ellipse(sx + dx / 2, fy + dy / 2, len / 2 + 4, 4.5, Math.atan2(dy, dx), 0, Math.PI * 2);
    sg.fill();
  }
}

/**
 * Sombras: primero una sombrita de contacto bajo cada mueble y luego, en un
 * mapa aparte (a menor resolución, más rápido y con orillas suaves), la silueta
 * de cada cosa proyectada en el piso según el sol. El mapa se pinta todo de una
 * vez para que dos sombras encimadas no se vean más oscuras.
 */
function drawShadows(g: CanvasRenderingContext2D, room: Room, casters: Caster[], contacts: Array<Pick<Placed, "id" | "x" | "y" | "r">>, [vx0, vy0, vx1, vy1]: number[]): void {
  g.save();
  g.fillStyle = "rgba(20, 16, 30, 0.12)";
  for (const p of contacts) {
    // solo las que se ven
    const [px, py] = iso(p.x, p.y);
    if (px + 200 < vx0 || px - 200 > vx1 || py + 200 < vy0 || py - 100 > vy1) continue;
    contactShadow(g, p);
  }
  const sun = sunAt(room);
  if (gfx !== "bajo" && sun.a > 0.02 && casters.length) {
    const W = vx1 - vx0;
    const H = vy1 - vy0;
    const q = gfxRes();
    const cw = Math.max(1, Math.ceil(W * q));
    const ch = Math.max(1, Math.ceil(H * q));
    shadowCv ??= document.createElement("canvas");
    if (shadowCv.width !== cw || shadowCv.height !== ch) {
      shadowCv.width = cw;
      shadowCv.height = ch;
    }
    const sg = shadowCv.getContext("2d")!;
    sg.setTransform(1, 0, 0, 1, 0, 0);
    sg.globalCompositeOperation = "source-over";
    sg.clearRect(0, 0, cw, ch);
    sg.setTransform(q, 0, 0, q, -vx0 * q, -vy0 * q);
    sg.imageSmoothingEnabled = false;
    sg.fillStyle = "#000";
    for (const c of casters) c(sg, sun);
    // Todo lo dibujado se vuelve sombra (negro con su forma)
    sg.setTransform(1, 0, 0, 1, 0, 0);
    sg.globalCompositeOperation = "source-in";
    sg.fillStyle = room.outdoor ? "rgb(18, 22, 48)" : "rgb(24, 16, 30)";
    sg.fillRect(0, 0, cw, ch);
    g.globalAlpha = sun.a;
    g.imageSmoothingEnabled = true;
    g.drawImage(shadowCv, vx0, vy0, W, H);
    g.imageSmoothingEnabled = false;
  }
  g.restore();
}

/** Adentro: las lámparas, teles y maquinitas prendidas echan luz de su color */
function drawIndoorLights(g: CanvasRenderingContext2D, room: Room, now: number, [vx0, vy0, vx1, vy1]: number[]): void {
  if (gfx === "bajo") return;
  g.save();
  g.globalCompositeOperation = "lighter";
  for (const p of room.items) {
    const L = p.on || p.id === "mn_entrance" ? LIGHT_DEFS[p.id] : undefined;
    if (!L?.indoor) continue;
    const def = furniDef(p.id);
    if (!def) continue;
    const [w, d] = rotSize(def, p.r);
    const [sx, sy] = iso(p.x, p.y);
    const cx = sx + (w - d) * HH;
    const gy = sy + ((w + d) * HH) / 2;
    const fl = L.flicker ? 1 - L.flicker * 0.25 * (0.5 + 0.5 * Math.sin(now / 70 + p.uid) * Math.sin(now / 230)) : 1;
    const r = L.rad;
    if (cx + r < vx0 || cx - r > vx1 || gy + r < vy0 || gy - r > vy1) continue;
    g.save();
    g.translate(cx, gy);
    g.scale(1, 0.6);
    const grd = g.createRadialGradient(0, 0, 0, 0, 0, r);
    grd.addColorStop(0, `rgba(${L.col[0]}, ${L.col[1]}, ${L.col[2]}, ${0.22 * L.indoor * fl})`);
    grd.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = grd;
    g.fillRect(-r, -r, r * 2, r * 2);
    g.restore();
  }
  g.restore();
}

/** Orillas un poquito más oscuras: centra la mirada (casi no cuesta) */
function drawVignette(g: CanvasRenderingContext2D): void {
  if (gfx === "bajo") return;
  const c = g.canvas;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  const r = Math.hypot(c.width, c.height) / 2;
  const grd = g.createRadialGradient(c.width / 2, c.height / 2, r * 0.55, c.width / 2, c.height / 2, r);
  grd.addColorStop(0, "rgba(12, 8, 24, 0)");
  grd.addColorStop(1, "rgba(12, 8, 24, 0.22)");
  g.fillStyle = grd;
  g.fillRect(0, 0, c.width, c.height);
  g.restore();
}

/**
 * Luz del cielo según la hora del muelle: [hora, r, g, b, opacidad del tinte,
 * oscuridad (0 = pleno día, 1 = noche cerrada)]. Entre dos marcas se mezcla.
 */
const SKY: Array<[number, number, number, number, number, number]> = [
  [0, 20, 30, 80, 0.08, 1],
  [4.5, 20, 30, 80, 0.08, 1],
  [5.5, 120, 80, 150, 0.14, 0.7],
  [6.3, 255, 140, 100, 0.2, 0.3],
  [7.5, 255, 220, 170, 0.06, 0],
  [16.5, 255, 230, 190, 0.03, 0],
  [18, 255, 150, 70, 0.2, 0.12],
  [19, 220, 90, 100, 0.22, 0.4],
  [20, 110, 60, 140, 0.16, 0.8],
  [21, 20, 30, 80, 0.08, 1],
  [24, 20, 30, 80, 0.08, 1],
];
function skyAt(h: number): { r: number; g: number; b: number; a: number; dark: number } {
  let i = 0;
  while (i < SKY.length - 2 && SKY[i + 1][0] <= h) i++;
  const [h0, r0, g0, b0, a0, d0] = SKY[i];
  const [h1, r1, g1, b1, a1, d1] = SKY[i + 1];
  const t = h1 > h0 ? Math.max(0, Math.min(1, (h - h0) / (h1 - h0))) : 0;
  const m = (x: number, y: number) => x + (y - x) * t;
  return { r: m(r0, r1), g: m(g0, g1), b: m(b0, b1), a: m(a0, a1), dark: m(d0, d1) };
}

/**
 * Al aire libre: ciclo de día y noche (un día del muelle dura 40 minutos).
 * Amanece en rosa y naranja, de día pasan sombras de nubes, al atardecer todo se
 * pone dorado y de noche se oscurece: se prenden faroles y fogata, y salen
 * luciérnagas en el pasto y reflejos de luna en el agua.
 */
/** Chispas que suben de lo encantado (color y altura de donde salen) */
const MAGIC_MOTE: Record<string, [number, number, number, number]> = {
  wd_crystal: [200, 168, 255, 56],
  wd_runestone: [200, 248, 255, 46],
  wd_magic_lamp: [200, 240, 255, 70],
  wd_cauldron: [170, 255, 140, 30],
  wd_portal: [210, 170, 255, 50],
  wd_fairy_ring: [255, 200, 240, 12],
  wd_mage_tower: [210, 180, 255, 190],
  tv_potions: [255, 200, 240, 60],
  tv_crystal_ball: [200, 168, 255, 40],
  tv_candles: [255, 220, 150, 80],
};
/** Fuegos fatuos que flotan en el bosque y en las ruinas */
const WISP_ZONES: Record<string, [number, number, number]> = { "@bosque": [150, 240, 255], "@ruinas": [200, 160, 255] };

/** Objetos con fuego: [altura de la llama, tamaño] (echan brasas y humo) */
const FIRE_EMIT: Record<string, [number, number]> = {
  campfire: [10, 1.2],
  dc_campfire: [10, 1.2],
  mn_brazier: [30, 1],
  mn_pz_fire: [30, 0.9],
  mn_torch: [46, 0.6],
};
/** Chimeneas de las construcciones (lugar dentro de su dibujo y altura) */
const CHIMNEYS: Record<string, Array<[number, number, number]>> = {
  wd_house_a: [[0.95, 1.45, 122]],
  wd_house_b: [[3.06, 1.36, 132]],
  wd_house_c: [[0.86, 1.16, 118]],
  wd_karaoke: [
    [1.16, 1.56, 152],
    [4.06, 1.46, 148],
  ],
};
let ambT = 0;
/** Ambiente: brasas y humo, chimeneas, destellos mágicos, fuegos fatuos y niebla */
function drawMagic(g: CanvasRenderingContext2D, room: Room, now: number, [vx0, vy0, vx1, vy1]: number[]): void {
  void g;
  const dt = Math.min(50, Math.max(0, now - (ambT || now)));
  ambT = now;
  const far = viewScale < 0.6;
  for (const p of room.items) {
    const fe = FIRE_EMIT[p.id];
    const m = MAGIC_MOTE[p.id];
    const ch = CHIMNEYS[p.id];
    if (!fe && !m && !ch) continue;
    const def = furniDef(p.id);
    const [w, d] = def ? rotSize(def, p.r) : [1, 1];
    const [sx0, sy0] = iso(p.x, p.y);
    const cx = sx0 + (w - d) * HH;
    const cy = sy0 + ((w + d) * HH) / 2 + HH / 2;
    if (cx + 140 < vx0 || cx - 140 > vx1 || cy - 220 > vy1 || cy + 40 < vy0) continue;
    const z = curHeights ? zAt(p.x, p.y) : 0;
    if (fe && (p.on || p.id.includes("campfire") || p.id === "mn_torch" || p.id === "mn_brazier")) FX.ambientFire(cx, cy - z - fe[0] + 4, dt, fe[1]);
    if (ch && !far) for (const [lx, ly, h] of ch) {
      const [qx, qy] = iso(p.x + lx, p.y + ly);
      FX.ambientSmoke(qx, qy - h - z, dt);
    }
    if (m && p.on) {
      const col = `#${((1 << 24) + (m[0] << 16) + (m[1] << 8) + m[2]).toString(16).slice(1)}`;
      if (p.id === "wd_cauldron") FX.ambientBubbles(cx, cy - z - m[3], "#9ae07a", dt);
      else FX.ambientMagic(cx, cy - z - m[3], col, dt, 9 * Math.max(w, d), p.id === "wd_mage_tower" ? 8 : 3);
    }
  }
  // Fuegos fatuos: lucecitas que flotan (con su estela de destellos)
  const wc = room.world ? WISP_ZONES[room.world] : undefined;
  if (wc) {
    const t = now / 1000;
    const col = `#${((1 << 24) + (wc[0] << 16) + (wc[1] << 8) + wc[2]).toString(16).slice(1)}`;
    const rb = roomBounds(room);
    for (let k = 0; k < 18; k++) {
      const seed = k * 7349 + 1931;
      const bx = rb.left + (((seed * 7) % 1000) / 1000) * rb.width;
      const by = rb.top + (((seed * 13) % 997) / 997) * rb.height;
      const x = bx + Math.sin(t * 0.4 + k) * 40 + Math.sin(t * 1.3 + k * 2) * 6;
      const y = by + Math.cos(t * 0.33 + k * 1.7) * 24 - 30;
      if (x < vx0 - 20 || x > vx1 + 20 || y < vy0 - 20 || y > vy1 + 20) continue;
      FX.ambientMagic(x, y, col, dt, 2, 1.2);
      FX.fxFlash(x, y, col, 7 + 3 * Math.sin(t * 2 + k * 1.3), 40);
    }
  }
  // Niebla rasante: en el bosque, los montes y el valle de noche y al amanecer; en las cuevas siempre
  let mist = 0;
  if (room.cave) mist = 0.55;
  else if (room.world && /^@(bosque|montes|valle)$/.test(room.world)) {
    const h = gameHour(Date.now());
    const dark = skyAt(h).dark;
    mist = dark > 0.3 ? 0.8 : h >= 4.5 && h < 8.5 ? 0.75 : 0.15;
  }
  if (!far) FX.ambientMist(vx0, vy0, vx1, vy1, dt, mist);
}

function drawSky(g: CanvasRenderingContext2D, room: Room, now: number, [vx0, vy0, vx1, vy1]: number[]): void {
  const sky = skyAt(gameHour(Date.now()));
  const W = vx1 - vx0;
  const H = vy1 - vy0;
  g.save();
  // Sombras de nubes (se van apagando al oscurecer). Viven en el mundo, no en la
  // pantalla: al mover la cámara se quedan en su lugar y avanzan solas con el viento
  if (sky.dark < 0.9) {
    g.fillStyle = `rgba(40, 60, 90, ${0.07 * (1 - sky.dark)})`;
    const rb = roomBounds(room);
    const pad = 700;
    const span = rb.width + pad * 2;
    for (let k = 0; k < 9; k++) {
      const cx = rb.left - pad + (((Date.now() / 45 + k * 613) % span) + span) % span;
      const cy = rb.top + ((k * 0.37 + 0.11) % 1) * rb.height + Math.sin(Date.now() / 9000 + k) * 20;
      if (cx + 260 < vx0 || cx - 200 > vx1 || cy + 80 < vy0 || cy - 80 > vy1) continue;
      g.beginPath();
      g.ellipse(cx, cy, 150 + k * 25, 55 + k * 8, 0, 0, Math.PI * 2);
      g.ellipse(cx + 90, cy - 20, 90, 40, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  // Granja: en invierno nieva en vez de llover; en otoño caen hojas y en primavera pétalos.
  // Viven en el mundo (como las nubes): al mover la cámara se quedan en su lugar
  const snowing = !!room.rain && room.season === "invierno";
  if (snowing || room.season === "otono" || room.season === "primavera") {
    const t = Date.now();
    const n = Math.round((snowing ? 30 : 5) * (gfx === "bajo" ? 0.5 : 1));
    for (let k = 0; k < n; k++) {
      const seed = k * 7919 + 13;
      const fall = snowing ? 30 : 55;
      const bx = ((seed % 997) / 997) * WORLD_TILE[0] + Math.sin(t / 1400 + k) * 18 + t / (snowing ? 260 : 120);
      const by = ((((seed * 13) % 991) / 991) * WORLD_TILE[1]) + t / fall;
      const tw = Math.sin(t / 300 + k) > 0;
      g.fillStyle = snowing ? "rgba(255, 255, 255, 0.85)" : room.season === "otono" ? ["#d9702f", "#e8a03a", "#b8402f"][k % 3] : ["#f6c4d2", "#ffffff", "#eaa2b8"][k % 3];
      inWorld(bx, by, vx0, vy0, vx1, vy1, (x, y) => {
        if (snowing) g.fillRect(Math.round(x), Math.round(y), k % 3 ? 2 : 3, k % 3 ? 2 : 3);
        else g.fillRect(Math.round(x), Math.round(y), tw ? 3 : 2, tw ? 2 : 3);
      });
    }
  }
  // Día de lluvia: más gris y gotas cayendo (también viven en el mundo)
  if (room.rain && !snowing) {
    g.fillStyle = "rgba(60, 75, 100, 0.16)";
    g.fillRect(vx0, vy0, W, H);
    g.strokeStyle = "rgba(200, 215, 240, 0.5)";
    g.lineWidth = 1;
    g.beginPath();
    const t = Date.now();
    for (let k = 0; k < 35; k++) {
      const seed = k * 7919;
      const bx = ((seed % 997) / 997) * WORLD_TILE[0] + t / 40;
      const by = (((seed * 13) % 991) / 991) * WORLD_TILE[1] + t / 2.2;
      inWorld(bx, by, vx0, vy0, vx1, vy1, (x, y) => {
        g.moveTo(Math.round(x), Math.round(y));
        g.lineTo(Math.round(x - 3), Math.round(y + 10));
      });
    }
    g.stroke();
  }
  // Oscuridad: multiplica hacia un azul de noche (los colores no se ven grises).
  // Las luces (faroles, fogatas) abren huecos en la oscuridad: alumbran de verdad
  // el piso, los muebles y a la gente que está cerca, con su color cálido
  if (sky.dark > 0.01) {
    const mix = (day: number, night: number) => Math.round(day + (night - day) * sky.dark);
    const nightCol = `rgb(${mix(255, 70)}, ${mix(255, 88)}, ${mix(255, 160)})`;
    const lights = sky.dark > 0.04 ? lightsIn(room, now, [vx0, vy0, vx1, vy1]) : [];
    if (lights.length) {
      const q = gfxRes(); // el mapa de luz va a menor resolución (se ve suave igual)
      const cw = Math.max(1, Math.ceil(W * q));
      const ch = Math.max(1, Math.ceil(H * q));
      lightCv ??= document.createElement("canvas");
      if (lightCv.width !== cw || lightCv.height !== ch) {
        lightCv.width = cw;
        lightCv.height = ch;
      }
      const lg = lightCv.getContext("2d")!;
      lg.setTransform(1, 0, 0, 1, 0, 0);
      lg.globalCompositeOperation = "source-over";
      lg.fillStyle = nightCol;
      lg.fillRect(0, 0, cw, ch);
      lg.globalCompositeOperation = "lighter";
      for (const L of lights) {
        const k = sky.dark * L.power;
        // El piso alumbrado es una elipse (vista de lado), centrada abajo de la luz
        lg.save();
        lg.translate((L.x - vx0) * q, (L.gy - vy0) * q);
        lg.scale(1, 0.62);
        const r = L.rad * q;
        const grd = lg.createRadialGradient(0, 0, 0, 0, 0, r);
        grd.addColorStop(0, `rgba(${L.col[0]}, ${L.col[1]}, ${L.col[2]}, ${0.95 * k})`);
        grd.addColorStop(0.45, `rgba(${L.col[0]}, ${L.col[1]}, ${L.col[2]}, ${0.5 * k})`);
        grd.addColorStop(1, "rgba(0, 0, 0, 0)");
        lg.fillStyle = grd;
        lg.fillRect(-r, -r, r * 2, r * 2);
        lg.restore();
        // Y un poco hacia arriba (alumbra lo alto: la lámpara, árboles, paredes)
        const r2 = L.rad * 0.55 * q;
        const g2 = lg.createRadialGradient((L.x - vx0) * q, (L.ly - vy0) * q, 0, (L.x - vx0) * q, (L.ly - vy0) * q, r2);
        g2.addColorStop(0, `rgba(${L.col[0]}, ${L.col[1]}, ${L.col[2]}, ${0.55 * k})`);
        g2.addColorStop(1, "rgba(0, 0, 0, 0)");
        lg.fillStyle = g2;
        lg.fillRect((L.x - vx0) * q - r2, (L.ly - vy0) * q - r2, r2 * 2, r2 * 2);
      }
      g.globalCompositeOperation = "multiply";
      g.imageSmoothingEnabled = true;
      g.drawImage(lightCv, vx0, vy0, W, H);
      g.imageSmoothingEnabled = false;
      g.globalCompositeOperation = "source-over";
    } else {
      g.globalCompositeOperation = "multiply";
      g.fillStyle = nightCol;
      g.fillRect(vx0, vy0, W, H);
      g.globalCompositeOperation = "source-over";
    }
  }
  // Tinte del cielo (rosa al amanecer, dorado y morado al atardecer)
  if (sky.a > 0.005) {
    g.fillStyle = `rgba(${sky.r | 0}, ${sky.g | 0}, ${sky.b | 0}, ${sky.a})`;
    g.fillRect(vx0, vy0, W, H);
  }
  if (sky.dark > 0.05) {
    g.globalCompositeOperation = "lighter";
    // El resplandor de cada foco (el brillo alrededor de la lámpara o el fuego)
    for (const p of room.items) {
      if (!p.on || !LIGHTS.has(p.id)) continue;
      const [sx, sy] = iso(p.x, p.y);
      const fire = p.id === "campfire" || p.id === "dc_campfire";
      const flick = fire ? 1 + Math.sin(now / 90 + p.x) * 0.06 + Math.sin(now / 37) * 0.04 : 1;
      const cy = sy + HH - (fire ? 8 : 70);
      const rad = (fire ? 46 : 34) * flick;
      if (sx + rad < vx0 || sx - rad > vx1 || cy + rad < vy0 || cy - rad > vy1) continue;
      const grd = g.createRadialGradient(sx, cy, 1, sx, cy, rad);
      const k = sky.dark;
      grd.addColorStop(0, fire ? `rgba(255, 170, 80, ${0.6 * k})` : `rgba(255, 235, 170, ${0.55 * k})`);
      grd.addColorStop(1, "rgba(0, 0, 0, 0)");
      g.fillStyle = grd;
      g.fillRect(sx - rad, cy - rad, rad * 2, rad * 2);
    }
    // Reflejos de luna en el agua y luciérnagas sobre el pasto
    const [RW, RD] = roomSize(room);
    const tileOf = (x: number, y: number) => room.tiles?.[`${Math.max(0, Math.min(RW - 1, x))},${Math.max(0, Math.min(RD - 1, y))}`];
    const rb = roomBounds(room);
    const n = Math.round(90 * sky.dark);
    for (let k = 0; k < n; k++) {
      // Cada una tiene su lugar fijo en el muelle (no se mueven con la cámara)
      const seed = k * 9301 + 49297;
      const px = rb.left + (((seed * 7) % 1000) / 1000) * rb.width;
      const py = rb.top + (((seed * 13) % 997) / 997) * rb.height;
      if (px < vx0 - 20 || px > vx1 + 20 || py < vy0 - 20 || py > vy1 + 20) continue;
      const [tx, ty] = tileAt(px, py);
      const id = tileOf(tx, ty);
      if (id === "floor_water") {
        const tw = 0.5 + 0.5 * Math.sin(now / 400 + k * 1.7);
        g.fillStyle = `rgba(200, 220, 255, ${0.35 * tw * sky.dark})`;
        g.fillRect(Math.round(px), Math.round(py), 6 + (k % 3) * 3, 1);
      } else if (id === "floor_grass") {
        const fx = px + Math.sin(now / 1300 + k) * 14;
        const fy = py + Math.cos(now / 1700 + k * 2) * 9;
        const on = Math.max(0, Math.sin(now / 520 + k * 2.3));
        if (on < 0.2) continue;
        const grd = g.createRadialGradient(fx, fy, 0, fx, fy, 6);
        grd.addColorStop(0, `rgba(230, 255, 120, ${0.8 * on * sky.dark})`);
        grd.addColorStop(1, "rgba(0, 0, 0, 0)");
        g.fillStyle = grd;
        g.fillRect(fx - 6, fy - 6, 12, 12);
      }
    }
  }
  g.restore();
}

/** Caña, sedal y corcho de alguien que está pescando */
function drawRod(g: CanvasRenderingContext2D, f: NonNullable<AvState["fish"]>, cx: number, cy: number, now: number): void {
  const [bx0, by0] = iso(f.tx, f.ty);
  const bx = bx0;
  const t = (now - f.at) / 1000;
  // El corcho flota; cuando pica se hunde y salpica; peleando, se sacude
  const dip = f.st === "bite" ? 4 + Math.sin(t * 30) * 2 : f.st === "fight" ? Math.sin(t * 18) * 3 : Math.sin(t * 3) * 1.2;
  const by = by0 + HH + dip;
  // De qué lado está el agua: la caña apunta hacia allá
  const side = bx >= cx ? 1 : -1;
  const hx = cx + side * 8;
  const hy = cy - 30;
  const bend = f.st === "fight" ? 10 + Math.sin(t * 14) * 3 : 2;
  const tipX = cx + side * 30;
  const tipY = cy - 58 + bend;
  g.save();
  g.lineCap = "round";
  // caña
  g.strokeStyle = "#6b4226";
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(hx, hy);
  g.quadraticCurveTo(cx + side * 20, cy - 52, tipX, tipY);
  g.stroke();
  // sedal
  g.strokeStyle = "rgba(255,255,255,0.85)";
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(tipX, tipY);
  const sag = f.st === "fight" ? 0 : 14;
  g.quadraticCurveTo((tipX + bx) / 2, Math.max(tipY, by) + sag, bx, by - 3);
  g.stroke();
  // ondas en el agua
  const ring = (t * (f.st === "wait" ? 0.6 : 2)) % 1;
  g.strokeStyle = `rgba(255,255,255,${(1 - ring) * 0.8})`;
  g.lineWidth = 1;
  g.beginPath();
  g.ellipse(bx, by0 + HH + 1, 4 + ring * 12, 2 + ring * 6, 0, 0, Math.PI * 2);
  g.stroke();
  // corcho (rojo arriba, blanco abajo)
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.arc(bx, by - 1, 3, 0, Math.PI);
  g.fill();
  g.fillStyle = "#e0525f";
  g.beginPath();
  g.arc(bx, by - 1, 3, Math.PI, Math.PI * 2);
  g.fill();
  // ¡Picó!
  if (f.st === "bite") {
    g.fillStyle = "#e0525f";
    g.font = "900 18px 'ClubPx', system-ui, sans-serif";
    g.textAlign = "center";
    g.fillText("!", cx, cy - 74 - Math.abs(Math.sin(t * 12)) * 4);
  }
  g.restore();
}

/** Nombres y globos de texto (encima de todo) */
export function drawLabels(g: CanvasRenderingContext2D, avatars: AvState[], now: number, me: string, scale: number): void {
  g.save();
  g.textAlign = "center";
  g.textBaseline = "middle";
  // Medidas en píxeles de pantalla (u = un píxel de pantalla en unidades del cuarto),
  // para que se lean igual con cualquier zoom
  const u = 1 / scale;
  for (const a of avatars) {
    const p = avPos(a, now);
    const [sx, sy0] = iso(p.x, p.y);
    const sy = sy0 - zAt(p.x, p.y);
    const sitting = isSitting(a, now);
    const headY = sy + HH - AV_TOP + 6 + (sitting ? 4 : 0);
    // nombre (con la etiqueta de su gremio)
    g.font = `700 ${11 * u}px 'ClubPx', system-ui, sans-serif`;
    const tag = a.guild ? `[${a.guild}] ` : "";
    const tagW = tag ? g.measureText(tag).width : 0;
    const nameW = g.measureText(a.name).width + tagW + 10 * u;
    const nameH = 15 * u;
    const nameY = sy + HH + 5;
    g.fillStyle = a.login === me ? "#7d68d6" : "rgba(61, 53, 84, 0.78)";
    roundRect(g, sx - nameW / 2, nameY, nameW, nameH, 5 * u);
    g.fill();
    if (tag) {
      g.textAlign = "left";
      g.fillStyle = "#f6d36a";
      g.fillText(tag, sx - nameW / 2 + 5 * u, nameY + nameH / 2 + 0.5 * u);
      g.fillStyle = "#fff";
      g.fillText(a.name, sx - nameW / 2 + 5 * u + tagW, nameY + nameH / 2 + 0.5 * u);
      g.textAlign = "center";
    } else {
      g.fillStyle = "#fff";
      g.fillText(a.name, sx, nameY + nameH / 2 + 0.5 * u);
    }
    // título (debajo, en dorado con borde oscuro)
    if (a.title) {
      g.font = `700 ${9 * u}px 'ClubPx', system-ui, sans-serif`;
      g.lineWidth = 3 * u;
      g.strokeStyle = "rgba(26, 16, 8, 0.85)";
      g.strokeText(`«${a.title}»`, sx, nameY + nameH + 6 * u);
      g.fillStyle = "#f2d27a";
      g.fillText(`«${a.title}»`, sx, nameY + nameH + 6 * u);
    }
    // Hablando en el chat de voz: barritas que suben y bajan junto al nombre
    if (KARA.speaking.has(a.login)) {
      const bx = sx - nameW / 2 - 9 * u;
      const by = nameY + nameH / 2;
      g.fillStyle = "#1d1a17";
      roundRect(g, bx - 4 * u, by - 7 * u, 10 * u, 14 * u, 3 * u);
      g.fill();
      g.fillStyle = "#7ee08a";
      for (let k = 0; k < 3; k++) {
        const h = (3 + Math.abs(Math.sin(now / 90 + k * 1.7)) * 7) * u;
        g.fillRect(bx - 2.5 * u + k * 3 * u, by - h / 2, 2 * u, h);
      }
    }
    // globo
    if (a.bubble && now - a.bubble.at < 6000) {
      const age = (now - a.bubble.at) / 6000;
      g.globalAlpha = age > 0.85 ? (1 - age) / 0.15 : 1;
      g.font = `600 ${13 * u}px 'ClubPx', system-ui, sans-serif`;
      const lines = wrap(g, a.bubble.text, 170 * u);
      const lh = 16 * u;
      const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 16 * u;
      const h = lines.length * lh + 8 * u;
      const by = headY - 8 * u - h - age * 18;
      g.fillStyle = "#fff";
      g.strokeStyle = "#1d1a17";
      g.lineWidth = 1.5 * u;
      roundRect(g, sx - w / 2, by, w, h, 7 * u);
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(sx - 5 * u, by + h - 0.5 * u);
      g.lineTo(sx, by + h + 6 * u);
      g.lineTo(sx + 5 * u, by + h - 0.5 * u);
      g.fillStyle = "#fff";
      g.fill();
      g.stroke();
      g.fillRect(sx - 4.5 * u, by + h - 2 * u, 9 * u, 2 * u);
      g.fillStyle = "#1d1a17";
      lines.forEach((l, k) => g.fillText(l, sx, by + 4 * u + lh / 2 + k * lh + 0.5 * u));
      g.globalAlpha = 1;
    }
    if (a.wave && now - a.wave < 1500) {
      g.font = `${16 * u}px 'ClubPx', system-ui`;
      g.fillText("👋", sx + 14, headY - 4 - Math.sin((now - a.wave) / 120) * 2);
    }
    const emo = p.moving ? null : activeEmote(a, now);
    if (emo) drawEmoteFx(g, a, emo, sx, headY, now, u, avatars);
  }
  g.restore();
}

/** Lo que sale sobre la cabeza con cada gesto (corazones, lágrimas, notas, zetas…) */
function drawEmoteFx(g: CanvasRenderingContext2D, a: AvState, emo: string, sx: number, headY: number, now: number, u: number, avatars: AvState[]): void {
  const t = (now - (a.emoteAt ?? 0)) / 1000;
  const emoji = (ch: string, x: number, y: number, size = 15, alpha = 1) => {
    g.globalAlpha = Math.max(0, Math.min(1, alpha));
    g.font = `${size * u}px 'ClubPx', system-ui`;
    g.fillText(ch, x, y);
    g.globalAlpha = 1;
  };
  // Algo que sube y se desvanece (en ciclos)
  const rise = (ch: string, period: number, dx: number, size = 14, phase = 0) => {
    const q = ((t + phase) % period) / period;
    emoji(ch, sx + dx + Math.sin((t + phase) * 3) * 2, headY - 4 - q * 18, size, 1 - q);
  };
  const mate = a.emoteTo ? avatars.find((x) => x.login === a.emoteTo) : undefined;
  switch (emo) {
    case "laugh":
      return emoji("😂", sx + 14 + Math.sin(t * 3) * 2, headY - 2 - ((t * 10) % 10));
    case "dance":
      return emoji("🎵", sx + 14 + Math.sin(t * 3) * 2, headY - 2 - ((t * 10) % 10));
    case "hug":
      // Corazones entre los dos
      rise("💗", 1.2, mate ? 0 : 10, 12);
      rise("💗", 1.2, mate ? -8 : -6, 10, 0.6);
      return;
    case "kiss": {
      // Un corazón que vuela hacia la otra persona (o hacia adelante)
      const q = Math.min(1, (t % 1.4) / 1.4);
      let tx = sx + 26;
      let ty = headY - 6;
      if (mate) {
        const mp = avPos(mate, now);
        const [mx, my0] = iso(mp.x, mp.y);
        tx = mx;
        ty = my0 - zAt(mp.x, mp.y) + HH - AV_TOP + 6;
      }
      emoji("💋", sx + 8, headY, 12, t < 0.6 ? 1 : 0);
      emoji("💗", sx + (tx - sx) * q, headY + (ty - headY) * q - Math.sin(q * Math.PI) * 10, 12, 1 - q * 0.3);
      return;
    }
    case "highfive":
      if (t < 1.2) emoji("✨", mate ? (sx + iso(avPos(mate, now).x, avPos(mate, now).y)[0]) / 2 : sx + 12, headY - 8 - t * 4, 16, 1.2 - t);
      return emoji("🙌", sx, headY - 6, 14, 1.4 - t);
    case "clap":
      return emoji("👏", sx + 12, headY - 2 + (Math.floor(t * 8) % 2) * 2, 14);
    case "cheer":
      rise("🎉", 0.9, 12, 14);
      rise("✨", 0.9, -12, 12, 0.45);
      return;
    case "love":
      rise("💗", 1.1, 8, 12);
      rise("💗", 1.1, -8, 10, 0.55);
      return emoji("😍", sx + 14, headY - 2, 12, 0.9);
    case "cry": {
      // Lágrimas que caen de los dos lados de la cara
      g.fillStyle = "#6ab8f0";
      for (let k = 0; k < 2; k++) {
        const q = ((t * 1.6 + k * 0.5) % 1);
        g.globalAlpha = 1 - q;
        g.fillRect(sx + (k ? 4 : -6), headY + 14 + q * 12, 2, 3);
      }
      g.globalAlpha = 1;
      return emoji("💧", sx + 14, headY - 2 - ((t * 8) % 8), 11);
    }
    case "angry":
      return emoji("💢", sx + 12 + Math.sin(t * 20), headY - 4, 15);
    case "think":
      return emoji("💭", sx + 16, headY - 8 + Math.sin(t * 2) * 2, 18);
    case "shrug":
      return emoji("🤷", sx + 14, headY - 4, 14, 2.2 - t);
    case "bow":
      return emoji("✨", sx + 10, headY + 2, 10, 1.6 - t);
    case "sleep":
      rise("💤", 1.6, 10, 14);
      return;
  }
}

function wrap(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(" ");
  const out: string[] = [];
  let line = "";
  for (let w of words) {
    // Una palabra larguísima («jajajajajaja…») se corta para que el globo no se salga
    while (g.measureText(w).width > max && w.length > 1) {
      let k = w.length - 1;
      while (k > 1 && g.measureText(w.slice(0, k)).width > max) k--;
      if (line) {
        out.push(line);
        line = "";
      }
      out.push(w.slice(0, k));
      w = w.slice(k);
    }
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > max && line) {
      out.push(line);
      line = w;
    } else line = t;
  }
  if (line) out.push(line);
  return out.slice(0, 4);
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Miniatura de un mueble o prenda para la tienda (dibujo en un canvas chico) */
/** Muestra de una moldura: una esquina de pared clara con la moldura encima (id null = sin moldura) */
export function drawTrimThumb(c: HTMLCanvasElement, id: string | null, tint?: string | null): boolean {
  const g = c.getContext("2d");
  if (!g) return false;
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, c.width, c.height);
  const parts: Array<[CanvasImageSource | null, CanvasImageSource | null]> = [[wallTile("wall_paint", "l", 0, "#efe6d6"), wallTile("wall_paint", "r", 0, "#efe6d6")]];
  if (id) parts.push([trimTile(id, "l", tint), trimTile(id, "r", tint)]);
  for (const [a, b] of parts) {
    if (!a || !b) return false;
    const ah = (a as HTMLCanvasElement).height;
    const s = Math.min(1, c.height / ah);
    g.drawImage(a, c.width / 2 - 32 * s, 0, 32 * s, ah * s);
    g.drawImage(b, c.width / 2, 0, 32 * s, (b as HTMLCanvasElement).height * s);
  }
  return true;
}

export function drawThumb(c: HTMLCanvasElement, id: string, look: Look, tint?: string | null): boolean {
  const g = c.getContext("2d");
  if (!g) return false;
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, c.width, c.height);
  const def = ITEM_BY_ID[id] ?? (id.startsWith("floor_") ? ({ kind: "floor" } as const) : undefined);
  if (!def) return false;
  const npc = NPC_BY_ID[id];
  if (npc) {
    const s = Math.min(c.width, c.height) / 40;
    g.save();
    g.scale(s, s);
    drawAvatar(g, npc.look, c.width / s / 2, c.height / s - 2, 3, 0);
    g.restore();
    return true;
  }
  if (def.kind === "furni") {
    const im = img(`${id}_0`);
    if (!im) return false;
    const s = Math.min(c.width / im.naturalWidth, c.height / im.naturalHeight, 2);
    g.drawImage(im, (c.width - im.naturalWidth * s) / 2, (c.height - im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s);
    return true;
  }
  if (def.kind === "floor") {
    const im = floorTile(id, 0, 0, tint);
    if (!im) return false;
    g.drawImage(im, (c.width - TW * 1.5) / 2, (c.height - TH * 1.5) / 2, TW * 1.5, TH * 1.5);
    return true;
  }
  if (def.kind === "wall") {
    const a = wallTile(id, "l", 0, tint);
    const b = (missing(`${id}_r`) ? null : wallTile(id, "r", 0, tint)) ?? (missing(`${id}_r`) ? a : null);
    if (!a || !b) return false;
    const ah = (a as HTMLCanvasElement).height;
    const s = Math.min(1, c.height / ah);
    g.drawImage(a, c.width / 2 - 32 * s, 0, 32 * s, ah * s);
    g.drawImage(b, c.width / 2, 0, 32 * s, (b as HTMLCanvasElement).height * s);
    return true;
  }
  // Prenda: el avatar con esa prenda puesta
  if (def.kind !== "wear") return false;
  const w = def as WearDef;
  const l: Look = { ...look, [w.slot]: id };
  const s = Math.max(1, Math.floor(Math.min(c.width, c.height) / (AVATAR.cell * AVATAR.scale)));
  g.save();
  g.scale(s, s);
  drawAvatar(g, l, c.width / s / 2, c.height / s - 4 / s, 3, 0);
  g.restore();
  return true;
}


// ════════════════════ mundo abierto: salidas ════════════════════

/** Hacia dónde se ve cada dirección de salida en pantalla (0 +y, 1 +x, 2 −y, 3 −x) */
const EXIT_VEC: Array<[number, number]> = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

function drawExitsFloor(g: CanvasRenderingContext2D, room: Room, now: number): void {
  for (const e of room.exits ?? []) {
    const w = e.w ?? 1;
    const d = e.d ?? 1;
    for (let i = 0; i < w; i++)
      for (let j = 0; j < d; j++) {
        const x = e.x + i;
        const y = e.y + j;
        const [sx, sy] = iso(x, y);
        const cy = sy + HH;
        if (e.kind === "door") {
          // Tapete que respira (cálido)
          const p = 0.5 + 0.5 * Math.sin(now / 420 + x);
          tileInset(g, x, y, 0.78);
          g.fillStyle = `rgba(255, 214, 120, ${0.18 + 0.16 * p})`;
          g.fill();
          g.lineWidth = 1.5;
          g.strokeStyle = `rgba(255, 236, 170, ${0.55 + 0.35 * p})`;
          g.stroke();
          continue;
        }
        // Orilla: brillo y flechas que caminan hacia afuera
        tileInset(g, x, y, 0.92);
        g.fillStyle = "rgba(255, 230, 150, 0.14)";
        g.fill();
        const [vx, vy] = EXIT_VEC[e.dir ?? 0];
        // vector en pantalla
        const dx = (vx - vy) * HW;
        const dy = (vx + vy) * HH;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        for (let k = 0; k < 2; k++) {
          const t = ((now / 900 + k * 0.5 + (i + j) * 0.13) % 1);
          const ax = sx + ux * (t - 0.5) * 22;
          const ay = cy + uy * (t - 0.5) * 22;
          g.globalAlpha = Math.sin(t * Math.PI) * 0.9;
          g.strokeStyle = "#fff0b0";
          g.lineWidth = 2.5;
          g.beginPath();
          g.moveTo(ax - ux * 5 - uy * 6, ay - uy * 5 + ux * 6);
          g.lineTo(ax, ay);
          g.lineTo(ax - ux * 5 + uy * 6, ay - uy * 5 - ux * 6);
          g.stroke();
        }
        g.globalAlpha = 1;
      }
  }
}

/**
 * Letreros de las salidas: a dónde llevan. Las orillas y puertas se rotulan
 * cuando estás cerca (o las señalas); las casas siempre traen el nombre del dueño.
 */
export function drawExitLabels(g: CanvasRenderingContext2D, room: Room, _now: number, me: { x: number; y: number } | null, hover: [number, number] | null, scale: number): void {
  const exits = room.exits ?? [];
  if (!exits.length) return;
  const u = 1 / scale;
  g.save();
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (const e of exits) {
    const w = e.w ?? 1;
    const d = e.d ?? 1;
    const cx = e.x + (w - 1) / 2;
    const cy = e.y + (d - 1) / 2;
    const near = me ? Math.hypot(me.x - cx, me.y - cy) : 99;
    const hov = !!hover && hover[0] >= e.x && hover[1] >= e.y && hover[0] < e.x + w && hover[1] < e.y + d;
    const house = e.kind === "door" && e.label.startsWith("Casa de ");
    if (!house && !hov && near > 7) continue;
    const [sx, sy0] = iso(cx, cy);
    const sy = sy0 + HH;
    const text = house ? e.label.slice(8) : e.label;
    g.font = `700 ${(house ? 10 : 12) * u}px 'ClubPx', system-ui, sans-serif`;
    const icon = house ? 0 : 12 * u;
    const tw = g.measureText(text).width + 12 * u + icon;
    const th = (house ? 15 : 18) * u;
    const y = house ? sy - 52 : sy - 30 - (e.kind === "door" ? 10 : 0);
    const a = house ? 0.92 : Math.min(1, hov ? 1 : (7 - near) / 2.5);
    g.globalAlpha = Math.max(0, a);
    // Letrero de madera
    g.fillStyle = "#2a1a10";
    roundRect(g, sx - tw / 2 - 2 * u, y - th / 2 - 2 * u, tw + 4 * u, th + 4 * u, 3 * u);
    g.fill();
    g.fillStyle = house ? "#a8743e" : "#c99a5a";
    roundRect(g, sx - tw / 2, y - th / 2, tw, th, 2 * u);
    g.fill();
    g.fillStyle = "#2a1408";
    g.fillText(text, sx + icon / 2, y + 0.5 * u);
    if (icon) {
      // Ícono en pixel art: flecha hacia donde lleva la orilla, o una puertita
      const ix = sx - tw / 2 + 5 * u;
      const iy = y - 4 * u;
      const px = (a: number, b: number, w = 1, h = 1) => g.fillRect(ix + a * u, iy + b * u, w * u, h * u);
      if (e.kind === "door") {
        g.fillStyle = "#5a3418";
        px(0, 0, 7, 9);
        g.fillStyle = "#e8b060";
        px(5, 4, 1, 1);
      } else {
        const [vx, vy] = EXIT_VEC[e.dir ?? 0];
        const dx = Math.sign(vx - vy);
        const dy = Math.sign(vx + vy);
        g.fillStyle = "#2a1408";
        // flecha diagonal de 3×3 con punta
        for (let k = 0; k < 4; k++) px(3 + dx * (k - 1.5) - 0.5, 4 + dy * (k - 1.5) - 0.5, 2, 2);
        px(3 + dx * 1.5 - 0.5 - dx * 2, 4 + dy * 1.5 - 0.5, 2, 2);
        px(3 + dx * 1.5 - 0.5, 4 + dy * 1.5 - 0.5 - dy * 2, 2, 2);
      }
    }
  }
  g.restore();
  g.globalAlpha = 1;
}


// ════════════════════ tocar un mueble por su dibujo ════════════════════
// Lo alto (estatuas, edificios, cofres, el mural…) se toca donde se ve, no solo
// en la casilla del piso donde está parado.
const alphaCache = new WeakMap<HTMLImageElement, Uint8ClampedArray | null>();
function alphaOf(im: HTMLImageElement): Uint8ClampedArray | null {
  if (alphaCache.has(im)) return alphaCache.get(im)!;
  let out: Uint8ClampedArray | null = null;
  try {
    const c = document.createElement("canvas");
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    const g = c.getContext("2d", { willReadFrequently: true });
    if (g) {
      g.drawImage(im, 0, 0);
      out = g.getImageData(0, 0, c.width, c.height).data;
    }
  } catch {
    out = null; // imagen de otro origen: se usa el rectángulo
  }
  alphaCache.set(im, out);
  return out;
}

/** El mueble (no tapete) cuyo dibujo está en ese punto (coordenadas del cuarto), el de más al frente */
export function itemAtPoint(room: Room, px: number, py: number): Placed | null {
  let best: Placed | null = null;
  let bestDepth = -Infinity;
  for (const p of room.items) {
    const def = furniDef(p.id);
    if (!def || def.rug) continue;
    const got = furniSprite(p);
    if (!got) continue;
    const { im, mirror } = got;
    const [w, d] = rotSize(def, p.r);
    const [sx, sy] = furniIso(p);
    const left = sx - d * HW;
    const W = (w + d) * HW;
    const bottom = sy + (w + d) * HH;
    const top = bottom - im.naturalHeight;
    if (px < left || px >= left + W || py < top || py >= bottom) continue;
    const depth = p.x + p.y + w + d;
    if (depth <= bestDepth) continue;
    const a = alphaOf(im);
    if (a) {
      let ix = Math.floor(((px - left) / W) * im.naturalWidth);
      if (mirror) ix = im.naturalWidth - 1 - ix;
      const iy = Math.floor(py - top);
      if (a[(iy * im.naturalWidth + ix) * 4 + 3] < 40) continue;
    }
    best = p;
    bestDepth = depth;
  }
  return best;
}
