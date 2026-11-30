// La mina (como en Stardew Valley): reglas que comparten el servidor y la página.
// 120 pisos en tres zonas (tierra, hielo y lava), rocas con minerales, gemas y
// geodas, monstruos que te persiguen, armas, botas, anillos, comida, la
// herrería (fundir, abrir geodas, mejorar el pico) y el gremio de aventureros.
// Sin dependencias de navegador ni servidor.

import type { Placed, Room, Rot } from "./model";
import {
  ARMOR_BY_ID,
  BAR_SLOTS,
  CLASS_BY_ID,
  SPEC_BY_ID,
  SPEC_UNLOCK,
  canWear,
  canWield,
  classLevel,
  emptyProgress,
  knownActives,
  cleanProgress,
  progressMods,
  skillPoints,
  type ClassId,
  type ClassProgress,
  type Mods,
} from "./classes";

export const MINA_ROOM = "@mina";
const FLOOR_PREFIX = "@mina:";
export const mineFloorId = (n: number): string => `${FLOOR_PREFIX}${n}`;
/** Número de piso (0 = no es un piso de la mina) */
export function floorOf(owner: string | null | undefined): number {
  if (!owner || !owner.startsWith(FLOOR_PREFIX)) return 0;
  const n = Number(owner.slice(FLOOR_PREFIX.length));
  return Number.isInteger(n) && n >= 1 && n <= MAX_FLOOR ? n : 0;
}
export const isMineFloor = (owner: string | null | undefined): boolean => floorOf(owner) > 0;
/** La entrada o cualquier piso */
export const isMine = (owner: string | null | undefined): boolean => owner === MINA_ROOM || isMineFloor(owner);

export const MAX_FLOOR = 120;
/** Dentro de la mina se camina más rápido (para poder esquivar) */
export const MINE_STEP_MS = 235;

/**
 * Qué tan hondo estás (decide los minerales, los jefes, los mímicos y lo que
 * traen los cofres). Va en orden: tierra → hielo → lava.
 */
export type Tier = "tierra" | "hielo" | "lava";
export const tierOf = (n: number): Tier => (n < 40 ? "tierra" : n < 80 ? "hielo" : "lava");

/** Cómo se ve la cueva y qué monstruos la habitan (sale al azar por tramos de pisos) */
export type Biome = "tierra" | "hielo" | "lava" | "jungla" | "desierto" | "pantano" | "hongos" | "cristal" | "abismo" | "ruinas";
export interface BiomeDef {
  name: string;
  emoji: string;
  floor: string;
  floor2: string;
  /** Pared de la cueva (la última letra elige el acantilado) */
  wall: string;
  /** Manchas en el piso */
  patch: string[];
  /** Agua (o lo que no se pisa) de los estanques; "" = sin estanques */
  pond: string;
  /** Charcos de lava */
  lava?: boolean;
  /** Adornos pegados a las paredes (los de `lit` se prenden) */
  deco: string[];
  /** Lo que brilla junto al agua y el musgo */
  glow: string[];
  /** Matitas que se pisan */
  tuft: string;
  /** Lo que se rompe de un golpe (barriles, cajas, vasijas) */
  crate: string;
  rocks: [string, string];
  /** Monstruos que viven ahí (y qué tan seguido salen) */
  mons: Array<[string, number]>;
  /** Color de la zona (letreros, chispas) */
  col: string;
  /** Oscuridad de la cueva y su tinte */
  dark: number;
  tint: [number, number, number];
}
export const BIOMES: Record<Biome, BiomeDef> = {
  tierra: {
    name: "Cueva de tierra", emoji: "🟫", floor: "floor_cave", floor2: "floor_cave2", wall: "mn_wall_t", patch: ["floor_cave_moss", "floor_cave_grass"], pond: "floor_pond",
    deco: ["mn_torch", "mn_mushroom", "mn_torch", "mn_cart"], glow: ["mn_shroom_pink", "mn_shroom_blue", "mn_glowcrystal", "mn_shroom_pink", "mn_glowcrystal"], tuft: "mn_grass", crate: "mn_barrel", rocks: ["mn_rock_t1", "mn_rock_t2"],
    mons: [["slime_verde", 10], ["bicho", 6], ["cangrejo", 2], ["mosca", 5], ["murcielago", 4], ["zombie", 4]], col: "#8a7e6e", dark: 0.64, tint: [44, 34, 46],
  },
  hielo: {
    name: "Cuevas heladas", emoji: "🧊", floor: "floor_ice", floor2: "floor_ice2", wall: "mn_wall_h", patch: ["floor_ice_frost"], pond: "floor_pondh",
    deco: ["mn_crystal", "mn_torch", "mn_crystal", "mn_icicle"], glow: ["mn_glowcrystal_h", "mn_shroom_blue", "mn_crystal"], tuft: "mn_frost", crate: "mn_crate", rocks: ["mn_rock_h1", "mn_rock_h2"],
    mons: [["slime_azul", 9], ["murcielago_hielo", 5], ["zombie_hielo", 5], ["fantasma", 4], ["cangrejo_hielo", 2]], col: "#bfe8ff", dark: 0.55, tint: [40, 60, 90],
  },
  lava: {
    name: "Cavernas de lava", emoji: "🌋", floor: "floor_magma", floor2: "floor_magma2", wall: "mn_wall_l", patch: ["floor_magma_ash"], pond: "", lava: true,
    deco: ["mn_torch", "mn_bones", "mn_ember", "mn_torch"], glow: ["mn_glowcrystal_l", "mn_ember"], tuft: "", crate: "", rocks: ["mn_rock_l1", "mn_rock_l2"],
    mons: [["esqueleto", 5], ["slime_rojo", 8], ["murcielago_lava", 5], ["zombie_lava", 3], ["cangrejo_lava", 2], ["bruto", 4]], col: "#ff7a2a", dark: 0.64, tint: [60, 28, 30],
  },
  jungla: {
    name: "Jungla subterránea", emoji: "🌿", floor: "floor_jungle", floor2: "floor_jungle2", wall: "mn_wall_j", patch: ["floor_jungle_leaves", "floor_cave_grass"], pond: "floor_pondj",
    deco: ["mn_torch", "mn_fern", "mn_fern", "mn_flower_glow"], glow: ["mn_flower_glow", "mn_glowcrystal", "mn_flower_glow"], tuft: "mn_grass", crate: "mn_barrel", rocks: ["mn_rock_j1", "mn_rock_j2"],
    mons: [["slime_jungla", 9], ["mandragora", 6], ["flor_carnivora", 3], ["lagarto", 5], ["mosca", 3]], col: "#6ac04a", dark: 0.6, tint: [28, 46, 30],
  },
  desierto: {
    name: "Desierto enterrado", emoji: "🏜️", floor: "floor_sand", floor2: "floor_sand2", wall: "mn_wall_d", patch: ["floor_sand_dune", "floor_sand_rock"], pond: "",
    deco: ["mn_torch", "mn_cactus", "mn_bones", "mn_cactus"], glow: ["mn_glowcrystal_l", "mn_cactus"], tuft: "mn_drygrass", crate: "mn_urn", rocks: ["mn_rock_d1", "mn_rock_d2"],
    mons: [["slime_arena", 8], ["escorpion", 6], ["momia", 5], ["gusano", 3]], col: "#e0b870", dark: 0.48, tint: [72, 52, 30],
  },
  pantano: {
    name: "Pantano tóxico", emoji: "🐸", floor: "floor_swamp", floor2: "floor_swamp2", wall: "mn_wall_p", patch: ["floor_swamp_mud", "floor_cave_moss"], pond: "floor_ponds",
    deco: ["mn_torch", "mn_reeds", "mn_log", "mn_reeds"], glow: ["mn_shroom_blue", "mn_glowcrystal", "mn_reeds"], tuft: "mn_grass", crate: "mn_barrel", rocks: ["mn_rock_p1", "mn_rock_p2"],
    mons: [["slime_toxico", 9], ["sapo", 6], ["lodoso", 4], ["libelula", 5]], col: "#8ac04a", dark: 0.62, tint: [34, 44, 28],
  },
  hongos: {
    name: "Bosque de hongos", emoji: "🍄", floor: "floor_myco", floor2: "floor_myco2", wall: "mn_wall_m", patch: ["floor_myco_spores", "floor_cave_moss"], pond: "floor_pond",
    deco: ["mn_shroom_giant", "mn_torch", "mn_shroom_giant2", "mn_mushroom"], glow: ["mn_shroom_pink", "mn_shroom_blue", "mn_mushroom", "mn_shroom_pink"], tuft: "mn_grass", crate: "mn_barrel", rocks: ["mn_rock_m1", "mn_rock_m2"],
    mons: [["slime_espora", 7], ["hongo", 6], ["polilla", 5], ["caracol", 4]], col: "#c87ae0", dark: 0.6, tint: [46, 30, 58],
  },
  cristal: {
    name: "Cavernas de cristal", emoji: "💎", floor: "floor_crys", floor2: "floor_crys2", wall: "mn_wall_c", patch: ["floor_crys_shards"], pond: "floor_pondh",
    deco: ["mn_crystal", "mn_torch", "mn_crystal_pink", "mn_crystal"], glow: ["mn_glowcrystal", "mn_glowcrystal_h", "mn_crystal_pink"], tuft: "", crate: "mn_crate", rocks: ["mn_rock_c1", "mn_rock_c2"],
    mons: [["slime_cristal", 8], ["golem_cuarzo", 4], ["espiritu_cristal", 5], ["murcielago_hielo", 3]], col: "#a08aff", dark: 0.55, tint: [42, 36, 72],
  },
  abismo: {
    name: "Abismo de sombras", emoji: "🌑", floor: "floor_abyss", floor2: "floor_abyss2", wall: "mn_wall_a", patch: ["floor_abyss_glyph"], pond: "floor_pit",
    deco: ["mn_bones", "mn_torch", "mn_obelisk", "mn_bones"], glow: ["mn_glowcrystal_v", "mn_obelisk"], tuft: "", crate: "mn_crate", rocks: ["mn_rock_a1", "mn_rock_a2"],
    mons: [["sombra", 6], ["ojo", 5], ["arana", 6], ["esqueleto", 3], ["fantasma", 2]], col: "#9a5ae0", dark: 0.82, tint: [26, 18, 42],
  },
  ruinas: {
    name: "Ruinas olvidadas", emoji: "🏛️", floor: "floor_ruins", floor2: "floor_ruins2", wall: "mn_wall_r", patch: ["floor_ruins_moss", "floor_cave_moss"], pond: "floor_pond",
    deco: ["mn_column", "mn_torch", "mn_statue", "mn_brazier"], glow: ["mn_brazier", "mn_glowcrystal"], tuft: "mn_grass", crate: "mn_urn", rocks: ["mn_rock_r1", "mn_rock_r2"],
    mons: [["armadura", 5], ["gargola", 5], ["momia", 3], ["esqueleto", 4], ["murcielago", 3]], col: "#d8c8a0", dark: 0.58, tint: [50, 44, 38],
  },
};
export const BIOME_IDS = Object.keys(BIOMES) as Biome[];
/** Cada cuánto se vuelve a armar la mina (y se sortean otra vez los biomas) */
export const MINE_DAY_MS = 40 * 60_000;
const _biomeMemo = new Map<string, Biome>();
/**
 * Bioma del piso n en ese «día» de la mina: los primeros 4 pisos son de tierra;
 * de ahí, cada tramo de 5 pisos (de elevador a elevador) sale un bioma al azar,
 * distinto al del tramo de antes. Todos ven lo mismo porque sale del día.
 */
export function biomeOf(n: number, day = Math.floor(Date.now() / MINE_DAY_MS)): Biome {
  if (n < 5) return "tierra";
  const seg = Math.floor(n / 5);
  const key = `${day}:${seg}`;
  const hit = _biomeMemo.get(key);
  if (hit) return hit;
  const prev = seg <= 1 ? "tierra" : biomeOf((seg - 1) * 5, day);
  const list = BIOME_IDS.filter((b) => b !== prev);
  let h = (day * 2654435761 + seg * 40503 + 977) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
  const out = list[((h ^ (h >>> 16)) >>> 0) % list.length];
  if (_biomeMemo.size > 4000) _biomeMemo.clear();
  _biomeMemo.set(key, out);
  return out;
}
/** Piso con elevador (cada 5) y con cofre del tesoro (cada 10) */
export const isElevatorFloor = (n: number): boolean => n % 5 === 0;
export const isTreasureFloor = (n: number): boolean => n % 10 === 0;

// ════════════════════ objetos (la mochila) ════════════════════

export type MineItemKind = "ore" | "bar" | "gem" | "geode" | "mineral" | "loot" | "food" | "misc";
export interface MineItem {
  id: string;
  name: string;
  emoji: string;
  /** Lo que paga la herrería */
  price: number;
  kind: MineItemKind;
  /** Comida: cuánta vida cura */
  heal?: number;
  /** Cuánta estamina devuelve */
  sta?: number;
  desc?: string;
}

const I = (id: string, name: string, emoji: string, price: number, kind: MineItemKind, extra: Partial<MineItem> = {}): MineItem => ({ id, name, emoji, price, kind, ...extra });

export const ITEMS: MineItem[] = [
  // Minerales en bruto
  I("piedra", "Piedra", "🪨", 2, "ore"),
  I("carbon", "Carbón", "⚫", 15, "ore", { desc: "Se necesita para fundir (1 por barra)." }),
  I("cobre", "Mineral de cobre", "🟠", 5, "ore"),
  I("hierro", "Mineral de hierro", "⚪", 10, "ore"),
  I("oro", "Mineral de oro", "🟡", 25, "ore"),
  I("iridio", "Mineral de iridio", "🟣", 100, "ore"),
  // Barras (se funden en la herrería)
  I("barra_cobre", "Barra de cobre", "🟧", 60, "bar"),
  I("barra_hierro", "Barra de hierro", "⬜", 120, "bar"),
  I("barra_oro", "Barra de oro", "🟨", 250, "bar"),
  I("barra_iridio", "Barra de iridio", "🟪", 1000, "bar"),
  // Gemas
  I("amatista", "Amatista", "🔮", 100, "gem"),
  I("topacio", "Topacio", "🔶", 80, "gem"),
  I("aguamarina", "Aguamarina", "💠", 180, "gem"),
  I("jade", "Jade", "🟢", 200, "gem"),
  I("esmeralda", "Esmeralda", "💚", 250, "gem"),
  I("rubi", "Rubí", "❤️", 250, "gem"),
  I("diamante", "Diamante", "💎", 750, "gem"),
  I("prisma", "Fragmento prismático", "🌈", 2000, "gem", { desc: "Rarísimo: sale de las rocas místicas y de las omnigeodas." }),
  // Geodas (se abren en la herrería)
  I("geoda", "Geoda", "🥚", 50, "geode", { desc: "Ábrela en la herrería: trae un mineral o algo útil." }),
  I("geoda_helada", "Geoda helada", "🧊", 100, "geode", { desc: "Ábrela en la herrería." }),
  I("geoda_magma", "Geoda de magma", "🔥", 150, "geode", { desc: "Ábrela en la herrería." }),
  I("omnigeoda", "Omnigeoda", "🌐", 0, "geode", { desc: "Puede traer cualquier mineral." }),
  // Minerales (de las geodas; van a tu colección)
  I("cuarzo", "Cuarzo", "🤍", 25, "mineral"),
  I("calcita", "Calcita", "🟡", 75, "mineral"),
  I("alabastro", "Alabastro", "⚪", 75, "mineral"),
  I("malaquita", "Malaquita", "🟩", 100, "mineral"),
  I("jaspe", "Jaspe", "🟥", 150, "mineral"),
  I("pirita", "Pirita", "✨", 120, "mineral"),
  I("cuarzo_helado", "Cuarzo helado", "🩵", 75, "mineral"),
  I("celestina", "Celestina", "🔷", 125, "mineral"),
  I("opalo", "Ópalo", "🫧", 150, "mineral"),
  I("piedra_luna", "Piedra lunar", "🌙", 160, "mineral"),
  I("aerinita", "Aerinita", "🌀", 125, "mineral"),
  I("cristal_glaciar", "Cristal glaciar", "❄️", 140, "mineral"),
  I("obsidiana", "Obsidiana", "⬛", 200, "mineral"),
  I("cuarzo_fuego", "Cuarzo de fuego", "🔥", 100, "mineral"),
  I("basalto", "Basalto", "🌑", 175, "mineral"),
  I("magmatita", "Magmatita", "🌋", 150, "mineral"),
  I("granate", "Granate", "🍷", 220, "mineral"),
  I("neptunita", "Neptunita", "🌊", 400, "mineral"),
  I("estrella", "Piedra estelar", "🌟", 600, "mineral", { desc: "Solo de las omnigeodas." }),
  I("fosil", "Fósil de trilobite", "🐚", 250, "mineral", { desc: "Solo de las omnigeodas." }),
  // Lo que sueltan los monstruos
  I("baba", "Baba de slime", "🟢", 5, "loot"),
  I("carne_bicho", "Carne de bicho", "🍖", 8, "loot"),
  I("ala", "Ala de murciélago", "🦇", 15, "loot"),
  I("trapo", "Trapo podrido", "🧻", 20, "loot"),
  I("ectoplasma", "Ectoplasma", "👻", 35, "loot"),
  I("caparazon", "Caparazón", "🦀", 40, "loot"),
  I("hueso", "Hueso", "🦴", 30, "loot"),
  I("esencia", "Esencia sombría", "🖤", 60, "loot"),
  I("raiz", "Raíz viva", "🌱", 18, "loot"),
  I("escama", "Escama", "🦎", 28, "loot"),
  I("aguijon", "Aguijón", "🦂", 30, "loot"),
  I("espora", "Polvo de esporas", "🍄", 20, "loot"),
  I("telarana", "Telaraña", "🕸️", 22, "loot"),
  I("cuarzo", "Cuarzo vivo", "🔷", 45, "loot"),
  I("ojo_monstruo", "Ojo del abismo", "👁️", 50, "loot"),
  I("chatarra", "Chatarra antigua", "🛡️", 55, "loot"),
  // Botín de las tierras salvajes (Llanuras, Pantano, Desierto, Picos, Bosque y Ruinas):
  // sirve para mejorar la rareza del equipo y para forjar las piezas salvajes del taller
  I("pelaje", "Pelaje salvaje", "🐾", 25, "loot", { desc: "Sale en Bosque y Llanuras. Sirve para forjar equipo salvaje (Taller) y mejorar la rareza del equipo." }),
  I("ambar", "Fragmento de ámbar", "🟠", 60, "loot", { desc: "Sale en Llanuras de Ámbar. Sirve para forjar equipo salvaje (Taller) y mejorar la rareza del equipo." }),
  I("esencia_pantano", "Esencia del pantano", "🟣", 70, "loot", { desc: "Sale en Pantano Brumoso. Sirve para forjar equipo salvaje (Taller) y mejorar la rareza del equipo." }),
  I("seda", "Seda de libélula", "🧶", 45, "loot", { desc: "Sale en Pantano Brumoso. Sirve para forjar equipo salvaje (Taller) y mejorar la rareza del equipo." }),
  I("escarabajo", "Escarabajo dorado", "🪲", 90, "loot", { desc: "Sale en Desierto de Sahrim. Sirve para forjar equipo salvaje (Taller) y mejorar la rareza del equipo." }),
  I("arena_estelar", "Arena estelar", "✨", 110, "loot", { desc: "Sale en Desierto de Sahrim. Sirve para forjar equipo salvaje (Taller) y mejorar la rareza del equipo." }),
  I("pluma", "Pluma de ventisca", "🪶", 80, "loot", { desc: "Sale en Picos Helados. Sirve para forjar equipo salvaje (Taller) y mejorar la rareza del equipo." }),
  I("nucleo_escarcha", "Núcleo de escarcha", "🧊", 160, "loot", { desc: "Sale en Picos Helados. Sirve para forjar equipo salvaje (Taller) y mejorar la rareza del equipo." }),
  I("perla", "Perla de la costa", "🐚", 95, "loot", { desc: "Sale en la Costa de los Naufragios y su cueva. Sirve para forjar equipo salvaje (Taller)." }),
  I("madera_naufragio", "Madera de naufragio", "🪵", 55, "loot", { desc: "Sale en la Costa de los Naufragios. Sirve para forjar equipo salvaje (Taller)." }),
  I("mapa_tesoro", "Mapa del tesoro", "📜", 150, "loot", { desc: "Léelo desde tu inventario: marca un lugar de las tierras salvajes donde hay algo enterrado. Ve y cava ahí." }),
  I("reliquia", "Reliquia antigua", "🪙", 130, "loot", { desc: "Sale en Ruinas. Sirve para forjar el Anillo de la reliquia (Taller)." }),
  // Comida y pociones (curan vida y devuelven estamina)
  I("pan", "Pan", "🍞", 15, "food", { heal: 25, sta: 10 }),
  I("sopa", "Sopa de hongos", "🍲", 40, "food", { heal: 50, sta: 20 }),
  I("estofado", "Estofado del minero", "🥘", 100, "food", { heal: 100, sta: 40 }),
  I("pocion", "Poción de vida", "🧪", 220, "food", { heal: 200, desc: "Cura casi todo." }),
  I("manzana", "Manzana", "🍎", 8, "food", { heal: 10, sta: 15, desc: "Un bocado rápido." }),
  I("cafe", "Café de olla", "☕", 25, "food", { sta: 40, desc: "Despierta a cualquiera." }),
  I("carne", "Carne asada", "🍖", 70, "food", { heal: 60, sta: 35 }),
  I("tonico", "Tónico de estamina", "⚗️", 120, "food", { sta: 100, desc: "Llena la estamina." }),
  I("elixir", "Elixir del aventurero", "🍶", 380, "food", { heal: 150, sta: 100, desc: "Vida y estamina de golpe." }),
];
export const ITEM_BY_ID: Record<string, MineItem> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const MINERALS = ITEMS.filter((i) => i.kind === "mineral").map((i) => i.id);

/** Fundir: 5 minerales + 1 carbón → 1 barra (y cuánto tarda cada barra) */
export const SMELT: Record<string, { ore: string; ms: number }> = {
  barra_cobre: { ore: "cobre", ms: 20_000 },
  barra_hierro: { ore: "hierro", ms: 40_000 },
  barra_oro: { ore: "oro", ms: 60_000 },
  barra_iridio: { ore: "iridio", ms: 120_000 },
};
export const SMELT_ORE = 5;
/** Abrir una geoda en la herrería */
export const GEODE_FEE = 25;

// ════════════════════ equipo ════════════════════

export type WeaponType = "espada" | "daga" | "mazo" | "hacha" | "martillo" | "arco" | "baston" | "orbe" | "guadana" | "laud" | "punos";
export interface WeaponDef {
  id: string;
  name: string;
  type: WeaponType;
  min: number;
  max: number;
  /** Tiempo entre golpes (ms) */
  speed: number;
  crit: number;
  /** Casillas que empuja */
  kb: number;
  /** Precio en el gremio (0 = no se vende) */
  price: number;
  /** Piso más hondo al que tienes que haber llegado para comprarla */
  unlock: number;
  color: string;
  /** Usa la inteligencia (daño mágico) */
  magic?: boolean;
}
export const WEAPONS: WeaponDef[] = [
  { id: "espada_oxidada", name: "Espada oxidada", type: "espada", min: 2, max: 5, speed: 620, crit: 0.02, kb: 1, price: 0, unlock: 0, color: "#a8784a" },
  { id: "daga_cobre", name: "Daga de cobre", type: "daga", min: 3, max: 7, speed: 400, crit: 0.06, kb: 0, price: 600, unlock: 0, color: "#d9844a" },
  { id: "garrote", name: "Garrote de madera", type: "mazo", min: 6, max: 12, speed: 880, crit: 0.02, kb: 2, price: 900, unlock: 5, color: "#9a6a3a" },
  { id: "espada_acero", name: "Espada de acero", type: "espada", min: 9, max: 15, speed: 580, crit: 0.03, kb: 1, price: 2500, unlock: 15, color: "#c8d0dc" },
  { id: "daga_hueso", name: "Daga de hueso", type: "daga", min: 11, max: 16, speed: 380, crit: 0.08, kb: 0, price: 4000, unlock: 30, color: "#efe6cf" },
  { id: "mazo_hierro", name: "Mazo de hierro", type: "mazo", min: 18, max: 30, speed: 880, crit: 0.03, kb: 2, price: 6500, unlock: 45, color: "#8a96a8" },
  { id: "espada_cristal", name: "Espada de cristal", type: "espada", min: 20, max: 28, speed: 540, crit: 0.04, kb: 1, price: 9500, unlock: 55, color: "#8fe0f0" },
  { id: "daga_hielo", name: "Daga de hielo", type: "daga", min: 22, max: 30, speed: 360, crit: 0.1, kb: 0, price: 13000, unlock: 65, color: "#bfeaff" },
  { id: "espada_obsidiana", name: "Espada de obsidiana", type: "espada", min: 32, max: 45, speed: 560, crit: 0.05, kb: 1, price: 21000, unlock: 80, color: "#4a3a6a" },
  { id: "mazo_lava", name: "Mazo de lava", type: "mazo", min: 48, max: 66, speed: 900, crit: 0.04, kb: 3, price: 32000, unlock: 95, color: "#ff6a2a" },
  { id: "daga_dragon", name: "Colmillo de dragón", type: "daga", min: 42, max: 55, speed: 340, crit: 0.14, kb: 0, price: 42000, unlock: 105, color: "#e0453a" },
  { id: "espada_galaxia", name: "Espada galáctica", type: "espada", min: 62, max: 82, speed: 500, crit: 0.06, kb: 1, price: 0, unlock: 999, color: "#d06aff" },
  // ── armas de clase (solo las usa su clase) ──
  ...classWeapons(),
];
/** Cuatro armas de cada tipo de clase (piso 5, 35, 65 y 95) */
function classWeapons(): WeaponDef[] {
  const T = [
    { unlock: 5, price: 1500, k: 1 },
    { unlock: 35, price: 7000, k: 2.6 },
    { unlock: 65, price: 17000, k: 4.6 },
    { unlock: 95, price: 40000, k: 7.6 },
  ];
  // tipo: velocidad, críticos, empuje, daño por segundo base, mágica y nombres/colores de cada nivel
  const D: Array<[WeaponType, number, number, number, number, boolean, Array<[string, string, string]>]> = [
    ["hacha", 760, 0.05, 1, 15, false, [["hacha_bronce", "Hacha de bronce", "#c8884a"], ["hacha_guerra", "Hacha de guerra", "#a8b4c4"], ["hacha_escarcha", "Hacha de escarcha", "#9ae0ff"], ["hacha_volcan", "Hacha volcánica", "#ff6a2a"]]],
    ["martillo", 820, 0.03, 2, 14.5, false, [["martillo_madera", "Martillo bendito", "#d8b46a"], ["martillo_plata", "Martillo de plata", "#e0e4ee"], ["martillo_aurora", "Martillo de la aurora", "#ffe07a"], ["martillo_sol", "Martillo del sol", "#ffb43a"]]],
    ["arco", 700, 0.06, 0, 12.5, false, [["arco_corto", "Arco corto", "#a87a4a"], ["arco_largo", "Arco largo", "#8a6a3a"], ["arco_glaciar", "Arco glaciar", "#9ad8f0"], ["arco_fenix", "Arco del fénix", "#ff8a3a"]]],
    ["baston", 760, 0.04, 0, 13, true, [["baston_roble", "Bastón de roble", "#a87a4a"], ["baston_arcano", "Bastón arcano", "#8a6aff"], ["baston_escarcha", "Bastón de escarcha", "#9ae0ff"], ["baston_estelar", "Bastón estelar", "#d06aff"]]],
    ["orbe", 680, 0.04, 0, 13, true, [["orbe_cristal", "Orbe de cristal", "#c8e8ff"], ["orbe_brasas", "Orbe de brasas", "#ff8a3a"], ["orbe_tormenta", "Orbe de tormenta", "#fff07a"], ["orbe_elemental", "Orbe elemental", "#7affc8"]]],
    ["guadana", 800, 0.05, 1, 14, true, [["guadana_hueso", "Guadaña de hueso", "#e8dcc0"], ["guadana_sombra", "Guadaña sombría", "#6a4a8a"], ["guadana_almas", "Segadora de almas", "#7ae0a0"], ["guadana_muerte", "Guadaña de la muerte", "#a040d0"]]],
    ["laud", 640, 0.04, 0, 10.5, true, [["laud_viejo", "Laúd viejo", "#b8844a"], ["laud_plata", "Laúd de plata", "#d8dce8"], ["laud_sirena", "Laúd de sirena", "#7ad8e0"], ["laud_dorado", "Laúd dorado", "#ffd04a"]]],
    ["punos", 330, 0.07, 0, 15, false, [["punos_cuero", "Vendas de cuero", "#c89a6a"], ["punos_hierro", "Guanteletes de hierro", "#a8b0bc"], ["punos_tigre", "Garras de tigre", "#ffb43a"], ["punos_dragon", "Puños de dragón", "#e0453a"]]],
  ];
  const out: WeaponDef[] = [];
  for (const [type, speed, crit, kb, dps, magic, tiers] of D)
    tiers.forEach(([id, name, color], i) => {
      const avg = (dps * T[i].k * speed) / 1000;
      out.push({ id, name, type, min: Math.max(1, Math.round(avg * 0.8)), max: Math.round(avg * 1.2), speed, crit: crit + i * 0.01, kb, price: T[i].price, unlock: T[i].unlock, color, ...(magic ? { magic } : {}) });
    });
  return out;
}
export const WEAPON_BY_ID: Record<string, WeaponDef> = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));
export const WEAPON_TYPES: Record<WeaponType, { name: string; desc: string }> = {
  espada: { name: "Espada", desc: "Golpe en arco: la casilla de enfrente y sus dos lados." },
  daga: { name: "Daga", desc: "Rápida y con más críticos, pero solo pega enfrente." },
  mazo: { name: "Mazo", desc: "Lenta, pega en un arco grande y empuja lejos." },
  hacha: { name: "Hacha", desc: "Golpe en arco con más críticos (guerreros)." },
  martillo: { name: "Martillo", desc: "Golpe en arco que empuja (paladines y monjes)." },
  arco: { name: "Arco", desc: "Dispara de lejos (7 casillas) al blanco marcado, en cualquier ángulo y por encima de las rocas (cazadores)." },
  baston: { name: "Bastón", desc: "Proyectil mágico de lejos (6 casillas) al blanco marcado, en cualquier ángulo; usa la inteligencia (magos, elementalistas y nigromantes)." },
  orbe: { name: "Orbe", desc: "Una ráfaga mágica en cono de enfrente, usa la inteligencia (elementalistas y magos)." },
  guadana: { name: "Guadaña", desc: "Barrido enorme, mágico (nigromantes)." },
  laud: { name: "Laúd", desc: "Una nota que pega a todo lo de alrededor, mágica (bardos)." },
  punos: { name: "Puños", desc: "Rapidísimos, solo enfrente (monjes y asesinos)." },
};
/** Armas que disparan: cuántas casillas alcanzan */
export const RANGED: Partial<Record<WeaponType, number>> = { arco: 7, baston: 6 };

export interface GearDef {
  id: string;
  name: string;
  emoji: string;
  slot: "boots" | "ring";
  price: number;
  unlock: number;
  /** Botas: defensa · Anillos: lo que hacen */
  def?: number;
  hp?: number;
  atk?: number;
  luck?: number;
  vamp?: number;
  desc: string;
}
export const GEAR: GearDef[] = [
  { id: "botas_cuero", name: "Botas de cuero", emoji: "👢", slot: "boots", price: 500, unlock: 5, def: 1, desc: "+1 de defensa" },
  { id: "botas_trabajo", name: "Botas de trabajo", emoji: "🥾", slot: "boots", price: 1800, unlock: 25, def: 2, desc: "+2 de defensa" },
  { id: "botas_hielo", name: "Botas de hielo", emoji: "🧊", slot: "boots", price: 5000, unlock: 50, def: 4, desc: "+4 de defensa" },
  { id: "botas_lava", name: "Botas de magma", emoji: "🔥", slot: "boots", price: 14000, unlock: 90, def: 6, desc: "+6 de defensa" },
  { id: "anillo_vida", name: "Anillo de vida", emoji: "💍", slot: "ring", price: 3000, unlock: 20, hp: 25, desc: "+25 de vida máxima" },
  { id: "anillo_fuerza", name: "Anillo de fuerza", emoji: "💪", slot: "ring", price: 6000, unlock: 45, atk: 0.15, desc: "+15% de daño" },
  { id: "anillo_suerte", name: "Anillo de suerte", emoji: "🍀", slot: "ring", price: 5000, unlock: 35, luck: 0.3, desc: "Más minerales, gemas y escaleras" },
  { id: "anillo_vampiro", name: "Anillo vampiro", emoji: "🧛", slot: "ring", price: 12000, unlock: 75, vamp: 3, desc: "Recuperas 3 de vida por cada monstruo que derrotas" },
  { id: "anillo_escudo", name: "Anillo escudo", emoji: "🛡️", slot: "ring", price: 9000, unlock: 60, def: 2, desc: "+2 de defensa" },
  // Solo se ganan derrotando a un jefe por primera vez
  { id: "anillo_golem", name: "Corazón de gólem", emoji: "🗿", slot: "ring", price: 0, unlock: 999, hp: 40, def: 1, desc: "+40 de vida y +1 de defensa (del Gólem de Piedra)" },
  { id: "anillo_coloso", name: "Escarcha eterna", emoji: "🧿", slot: "ring", price: 0, unlock: 999, hp: 30, def: 3, desc: "+30 de vida y +3 de defensa (del Coloso de Hielo)" },
  { id: "anillo_titan", name: "Núcleo de magma", emoji: "☄️", slot: "ring", price: 0, unlock: 999, atk: 0.22, vamp: 2, desc: "+22% de daño y 2 de vida por monstruo (del Titán de Magma)" },
  { id: "anillo_escorpion", name: "Aguijón real", emoji: "🦂", slot: "ring", price: 0, unlock: 999, atk: 0.18, def: 1, desc: "+18% de daño y +1 de defensa (del Rey Escorpión)" },
  { id: "anillo_mantis", name: "Filo de la matriarca", emoji: "🦗", slot: "ring", price: 0, unlock: 999, atk: 0.16, vamp: 2, desc: "+16% de daño y 2 de vida por monstruo (de la Matriarca Mantis)" },
  { id: "anillo_sapo", name: "Corona del pantano", emoji: "🐸", slot: "ring", price: 0, unlock: 999, hp: 35, vamp: 2, desc: "+35 de vida y 2 de vida por monstruo (del Rey Sapo)" },
  { id: "anillo_micelio", name: "Espora madre", emoji: "🍄", slot: "ring", price: 0, unlock: 999, hp: 30, luck: 0.25, desc: "+30 de vida y más minerales y gemas (del Micelio Ancestral)" },
  { id: "anillo_dragon", name: "Escama prismática", emoji: "💎", slot: "ring", price: 0, unlock: 999, def: 3, atk: 0.12, desc: "+3 de defensa y +12% de daño (del Dragón de Cristal)" },
  { id: "anillo_ojo", name: "Pupila del abismo", emoji: "👁️", slot: "ring", price: 0, unlock: 999, luck: 0.35, atk: 0.1, desc: "Más minerales y gemas, y +10% de daño (del Ojo del Abismo)" },
  { id: "anillo_caballero", name: "Juramento caído", emoji: "⚔️", slot: "ring", price: 0, unlock: 999, hp: 30, def: 2, desc: "+30 de vida y +2 de defensa (del Rey Penitente)" },  // Piezas salvajes: solo se forjan en el taller con el botín de las tierras salvajes
  { id: "botas_pelaje", name: "Botas de pelaje", emoji: "🐾", slot: "boots", price: 0, unlock: 999, def: 2, desc: "+2 de defensa (forjadas con pelaje de las Llanuras)" },
  { id: "anillo_ambar", name: "Anillo de ámbar", emoji: "🟠", slot: "ring", price: 0, unlock: 999, hp: 20, luck: 0.15, desc: "+20 de vida y más botín (ámbar de las Llanuras)" },
  { id: "botas_pantano", name: "Botas del pantano", emoji: "🟣", slot: "boots", price: 0, unlock: 999, def: 3.5, desc: "+3.5 de defensa (esencia del Pantano)" },
  { id: "anillo_seda", name: "Anillo de seda", emoji: "🧶", slot: "ring", price: 0, unlock: 999, hp: 25, vamp: 2, desc: "+25 de vida y 2 de vida por monstruo (seda del Pantano)" },
  { id: "anillo_escarabajo", name: "Sello del escarabajo", emoji: "🪲", slot: "ring", price: 0, unlock: 999, atk: 0.14, luck: 0.15, desc: "+14% de daño y más botín (del Desierto)" },
  { id: "botas_arena", name: "Botas de arena estelar", emoji: "✨", slot: "boots", price: 0, unlock: 999, def: 5, desc: "+5 de defensa (arena estelar del Desierto)" },
  { id: "anillo_ventisca", name: "Corazón de ventisca", emoji: "❄️", slot: "ring", price: 0, unlock: 999, def: 3, atk: 0.12, desc: "+3 de defensa y +12% de daño (de los Picos Helados)" },
  { id: "botas_ventisca", name: "Botas de ventisca", emoji: "🪶", slot: "boots", price: 0, unlock: 999, def: 7, desc: "+7 de defensa (plumas de los Picos Helados)" },
  { id: "anillo_perla", name: "Anillo de perla", emoji: "🐚", slot: "ring", price: 0, unlock: 999, hp: 25, luck: 0.2, desc: "+25 de vida y más botín (perlas de la Costa)" },
  { id: "botas_marea", name: "Botas de marea", emoji: "🌊", slot: "boots", price: 0, unlock: 999, def: 4.5, desc: "+4.5 de defensa (madera de naufragio de la Costa)" },
  { id: "anillo_reliquia", name: "Anillo de la reliquia", emoji: "🪙", slot: "ring", price: 0, unlock: 999, hp: 30, atk: 0.1, def: 1, desc: "+30 de vida, +10% de daño y +1 de defensa (de las Ruinas)" },
];
export const GEAR_BY_ID: Record<string, GearDef> = Object.fromEntries(GEAR.map((g) => [g.id, g]));

// ════════════════════ rareza del equipo y gemas ════════════════════

/** Calidad de una pieza: cuánto suben sus números y qué tan seguido sale (de cada 1000) */
export const QUALITY: Array<{ id: string; name: string; mult: number; w: number; col: string }> = [
  { id: "common", name: "Común", mult: 1, w: 620, col: "#8a8478" },
  { id: "uncommon", name: "Poco común", mult: 1.08, w: 240, col: "#5f9a3a" },
  { id: "rare", name: "Rara", mult: 1.18, w: 100, col: "#3f78c0" },
  { id: "epic", name: "Épica", mult: 1.3, w: 34, col: "#8a52c0" },
  { id: "legend", name: "Legendaria", mult: 1.45, w: 6, col: "#d0802a" },
];
/**
 * Tira la calidad. «bonus»: 0 tienda · 1 cofres y mercader · 2 jefes y metas · 3 jefe de la semana.
 * La suerte también ayuda (un poco).
 */
export function rollQuality(r: () => number, bonus = 0, luck = 0): number {
  const ws = QUALITY.map((q, i) => q.w * (i === 0 ? 1 : 1 + (bonus * 0.9 + luck) * i));
  let t = r() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ws.length; i++) if ((t -= ws[i]) < 0) return i;
  return 0;
}
/**
 * Le da una pieza (o le mejora la calidad si la nueva salió mejor).
 * Devuelve la calidad que salió, si era nueva y si mejoró.
 */
export function gainEquip(m: MineProfile, id: string, r: () => number, bonus = 0): { q: number; isNew: boolean; better: boolean } {
  const q = rollQuality(r, bonus, luckOf(m) * 0.5);
  const kind = WEAPON_BY_ID[id] ? "w" : ARMOR_BY_ID[id] ? "a" : GEAR_BY_ID[id] ? "g" : null;
  if (!kind) return { q: 0, isNew: false, better: false };
  const list = kind === "w" ? m.weapons : kind === "a" ? m.armors : m.gear;
  const had = list.includes(id);
  if (!had) list.push(id);
  m.q ??= {};
  const cur = m.q[id] ?? 0;
  const better = had && q > cur;
  if (!had || better) m.q[id] = q;
  return { q, isNew: !had, better };
}
/** Nombre con su rareza: «Daga de cobre (rara)» */
export const qualityName = (name: string, q: number): string => (q > 0 ? `${name} (${QUALITY[q].name.toLowerCase()})` : name);

/** Lo que da cada gema engarzada */
export interface GemFx {
  atk?: number;
  mag?: number;
  def?: number;
  hp?: number;
  crit?: number;
  luck?: number;
}
export const GEM_FX: Record<string, GemFx> = {
  amatista: { mag: 0.05 },
  topacio: { crit: 0.02 },
  aguamarina: { def: 1 },
  jade: { hp: 15 },
  esmeralda: { luck: 0.1 },
  rubi: { atk: 0.06 },
  diamante: { atk: 0.04, crit: 0.02 },
  prisma: { atk: 0.08, def: 1, hp: 10 },
};
/** Texto corto de lo que da una gema */
export function gemText(id: string): string {
  const g = GEM_FX[id];
  if (!g) return "";
  const p = (n: number) => `${Math.round(n * 100)}%`;
  return [g.atk ? `+${p(g.atk)} daño` : "", g.mag ? `+${p(g.mag)} magia` : "", g.def ? `+${g.def} defensa` : "", g.hp ? `+${g.hp} vida` : "", g.crit ? `+${p(g.crit)} crítico` : "", g.luck ? `+${p(g.luck)} suerte` : ""].filter(Boolean).join(" · ");
}

/** El pico: niveles (y lo que cuesta subir al siguiente en la herrería) */
export const PICKS: Array<{ name: string; power: number; price: number; bars: string | null; nBars: number }> = [
  { name: "Pico", power: 1, price: 0, bars: null, nBars: 0 },
  { name: "Pico de cobre", power: 2, price: 2000, bars: "barra_cobre", nBars: 5 },
  { name: "Pico de acero", power: 3, price: 5000, bars: "barra_hierro", nBars: 5 },
  { name: "Pico de oro", power: 4, price: 10000, bars: "barra_oro", nBars: 5 },
  { name: "Pico de iridio", power: 6, price: 25000, bars: "barra_iridio", nBars: 5 },
];

/** Mochila: cuántos objetos distintos caben y lo que cuesta agrandarla */
export const BAG_SLOTS = [24, 36, 48];
export const BAG_PRICES = [0, 4000, 12000];

/** Comida que vende el gremio */
export const GUILD_FOOD: Array<{ id: string; price: number }> = [
  { id: "manzana", price: 30 },
  { id: "pan", price: 60 },
  { id: "cafe", price: 90 },
  { id: "sopa", price: 160 },
  { id: "carne", price: 250 },
  { id: "estofado", price: 400 },
  { id: "tonico", price: 450 },
  { id: "pocion", price: 900 },
  { id: "elixir", price: 1400 },
];
/** Barra rápida: cuántos consumibles caben */
export const QB_SLOTS = 4;

// ════════════════════ niveles ════════════════════

/**
 * Niveles (combate y minería). Los 10 primeros son los de siempre; después
 * sigue hasta el 60 y cada nivel cuesta bastante más que el anterior: subir es
 * un viaje largo (equipo, habilidades, pisos más hondos), no un trámite.
 */
export const LV_MAX = 60;
const LV = [100, 380, 770, 1300, 2150, 3300, 4800, 6900, 10000, 15000, ...Array.from({ length: LV_MAX - 10 }, (_, i) => Math.round((15000 * Math.pow((i + 11) / 10, 2.2) + 1600 * (i + 1)) / 50) * 50)];
export const levelOf = (xp: number): number => LV.filter((t) => xp >= t).length;
/** Experiencia acumulada donde empieza el nivel `l` */
export const levelStartXp = (l: number): number => (l <= 0 ? 0 : LV[Math.min(LV.length, l) - 1]);
/**
 * Nivel «de poder» para vida, ataque, defensa y críticos: los primeros 10
 * cuentan completos y desde ahí la mitad (el poder de verdad sale del equipo,
 * las estadísticas y las habilidades)
 */
export const powerLv = (xp: number): number => {
  const l = levelOf(xp);
  return l <= 10 ? l : 10 + (l - 10) * 0.5;
};
/** Ritmo de la experiencia de los monstruos (más bajo = subir cuesta más) */
export const XP_RATE = 0.7;
/** La clase aprende más despacio que el personaje (la rama de habilidades es de largo plazo) */
export const CLASS_XP_RATE = 0.35;
/**
 * Morir: se pierden 2 o 3 niveles de combate (se conserva cuánto llevabas del
 * nivel). Si sobran puntos de estadística gastados, se regresan los de la más
 * alta. Devuelve [nivel antes, nivel después].
 */
export function loseLevels(m: MineProfile, k: number): [number, number] {
  const L = levelOf(m.cxp);
  const to = Math.max(0, L - k);
  if (to === L) return [L, L];
  const s0 = levelStartXp(L);
  const s1 = LV[L] ?? s0;
  const frac = s1 > s0 ? Math.max(0, Math.min(0.99, (m.cxp - s0) / (s1 - s0))) : 0;
  const a = levelStartXp(to);
  const b = LV[to] ?? a;
  m.cxp = Math.floor(a + (b - a) * frac);
  while (statPointsFree(m) < 0) {
    const top = STATS.map((x) => x.id).sort((x, y) => m.st[y] - m.st[x])[0];
    if (!m.st[top]) break;
    m.st[top]--;
  }
  return [L, levelOf(m.cxp)];
}
export const nextLevelXp = (xp: number): number | null => LV.find((t) => xp < t) ?? null;
export const prevLevelXp = (xp: number): number => [0, ...LV].filter((t) => xp >= t).pop() ?? 0;

// ════════════════════ rocas ════════════════════

export interface RockDef {
  id: string;
  name: string;
  /** Dureza: golpes = dureza ÷ fuerza del pico (hacia arriba) */
  hard: number;
  xp: number;
  /** Se rompe también con el arma */
  weak?: boolean;
}
export const ROCKS: Record<string, RockDef> = {
  mn_rock_t1: { id: "mn_rock_t1", name: "Piedra", hard: 1, xp: 1 },
  mn_rock_t2: { id: "mn_rock_t2", name: "Piedra", hard: 2, xp: 1 },
  mn_rock_h1: { id: "mn_rock_h1", name: "Piedra helada", hard: 3, xp: 1 },
  mn_rock_h2: { id: "mn_rock_h2", name: "Piedra helada", hard: 3, xp: 1 },
  mn_rock_l1: { id: "mn_rock_l1", name: "Piedra volcánica", hard: 4, xp: 2 },
  mn_rock_l2: { id: "mn_rock_l2", name: "Piedra volcánica", hard: 4, xp: 2 },
  mn_rock_j1: { id: "mn_rock_j1", name: "Piedra con musgo", hard: 2, xp: 1 },
  mn_rock_j2: { id: "mn_rock_j2", name: "Piedra con raíces", hard: 2, xp: 1 },
  mn_rock_d1: { id: "mn_rock_d1", name: "Piedra arenisca", hard: 2, xp: 1 },
  mn_rock_d2: { id: "mn_rock_d2", name: "Piedra arenisca", hard: 2, xp: 1 },
  mn_rock_p1: { id: "mn_rock_p1", name: "Piedra lodosa", hard: 2, xp: 1 },
  mn_rock_p2: { id: "mn_rock_p2", name: "Piedra lodosa", hard: 2, xp: 1 },
  mn_rock_m1: { id: "mn_rock_m1", name: "Piedra con hongos", hard: 2, xp: 1 },
  mn_rock_m2: { id: "mn_rock_m2", name: "Piedra con hongos", hard: 2, xp: 1 },
  mn_rock_c1: { id: "mn_rock_c1", name: "Piedra cristalina", hard: 2, xp: 1 },
  mn_rock_c2: { id: "mn_rock_c2", name: "Piedra cristalina", hard: 2, xp: 1 },
  mn_rock_a1: { id: "mn_rock_a1", name: "Piedra sombría", hard: 2, xp: 1 },
  mn_rock_a2: { id: "mn_rock_a2", name: "Piedra sombría", hard: 2, xp: 1 },
  mn_rock_r1: { id: "mn_rock_r1", name: "Escombro", hard: 2, xp: 1 },
  mn_rock_r2: { id: "mn_rock_r2", name: "Bloque tallado", hard: 2, xp: 1 },
  mn_urn: { id: "mn_urn", name: "Vasija", hard: 1, xp: 0, weak: true },
  mn_ore_carbon: { id: "mn_ore_carbon", name: "Veta de carbón", hard: 3, xp: 4 },
  mn_ore_cobre: { id: "mn_ore_cobre", name: "Veta de cobre", hard: 3, xp: 5 },
  mn_ore_hierro: { id: "mn_ore_hierro", name: "Veta de hierro", hard: 5, xp: 8 },
  mn_ore_oro: { id: "mn_ore_oro", name: "Veta de oro", hard: 7, xp: 12 },
  mn_ore_iridio: { id: "mn_ore_iridio", name: "Veta de iridio", hard: 12, xp: 20 },
  mn_gem: { id: "mn_gem", name: "Roca con gema", hard: 5, xp: 14 },
  mn_geode_t: { id: "mn_geode_t", name: "Roca con geoda", hard: 3, xp: 6 },
  mn_geode_h: { id: "mn_geode_h", name: "Roca con geoda helada", hard: 4, xp: 7 },
  mn_geode_l: { id: "mn_geode_l", name: "Roca con geoda de magma", hard: 5, xp: 8 },
  mn_mystic: { id: "mn_mystic", name: "Roca mística", hard: 16, xp: 40 },
  mn_barrel: { id: "mn_barrel", name: "Barril", hard: 1, xp: 0, weak: true },
  mn_crate: { id: "mn_crate", name: "Caja", hard: 1, xp: 0, weak: true },
};
export const isRock = (id: string): boolean => id in ROCKS;
/** Gemas por zona (la roca con gema dice cuál trae por su color) */
const GEMS: Record<Tier, string[]> = {
  tierra: ["amatista", "topacio", "amatista", "topacio", "esmeralda"],
  hielo: ["aguamarina", "jade", "aguamarina", "jade", "diamante"],
  lava: ["rubi", "esmeralda", "rubi", "diamante", "esmeralda"],
};

// ════════════════════ monstruos ════════════════════

export type MonGroup = "slime" | "bicho" | "murcielago" | "zombie" | "fantasma" | "cangrejo" | "esqueleto" | "bruto" | "mimico" | "jefe" | "planta" | "bestia" | "golem" | "aberracion";
export interface MonDef {
  id: string;
  name: string;
  group: MonGroup;
  hp: number;
  dmg: number;
  def: number;
  /** ms por casilla */
  step: number;
  xp: number;
  /** Desde cuántas casillas te ve */
  aggro: number;
  /** Vuela por encima de las rocas */
  fly?: boolean;
  /** Atraviesa las rocas */
  ghost?: boolean;
  /** Brinca (slimes) */
  hop?: boolean;
  /** Parece una roca hasta que te acercas */
  disguise?: string;
  floors: [number, number];
  weight: number;
  drops: Array<[string, number, number, number]>;
  /** Tamaño del dibujo */
  w: number;
  h: number;
  /** Jefe de piso (ocupa 3×3, tiene ataques especiales) */
  boss?: boolean;
}
const M = (d: MonDef) => d;
export const MONSTERS: MonDef[] = [
  M({ id: "slime_verde", name: "Slime verde", group: "slime", hp: 24, dmg: 5, def: 0, step: 720, xp: 3, aggro: 6, hop: true, floors: [1, 39], weight: 10, drops: [["baba", 0.8, 1, 2], ["cobre", 0.06, 1, 2]], w: 26, h: 22 }),
  M({ id: "bicho", name: "Bicho de cueva", group: "bicho", hp: 16, dmg: 4, def: 0, step: 520, xp: 2, aggro: 5, floors: [1, 29], weight: 6, drops: [["carne_bicho", 0.5, 1, 1]], w: 26, h: 18 }),
  M({ id: "mosca", name: "Mosca de cueva", group: "bicho", hp: 22, dmg: 6, def: 0, step: 310, xp: 5, aggro: 8, fly: true, floors: [12, 39], weight: 5, drops: [["carne_bicho", 0.5, 1, 1]], w: 24, h: 22 }),
  M({ id: "cangrejo", name: "Cangrejo de roca", group: "cangrejo", hp: 30, dmg: 6, def: 3, step: 620, xp: 6, aggro: 6, disguise: "mn_rock_t1", floors: [1, 39], weight: 2, drops: [["caparazon", 0.6, 1, 1], ["cobre", 0.2, 1, 3]], w: 28, h: 20 }),
  M({ id: "murcielago", name: "Murciélago", group: "murcielago", hp: 24, dmg: 7, def: 0, step: 330, xp: 6, aggro: 8, fly: true, floors: [25, 39], weight: 4, drops: [["ala", 0.6, 1, 1]], w: 30, h: 20 }),
  M({ id: "zombie", name: "Zombie minero", group: "zombie", hp: 60, dmg: 9, def: 2, step: 900, xp: 10, aggro: 7, floors: [15, 39], weight: 4, drops: [["trapo", 0.6, 1, 1], ["carbon", 0.25, 1, 2], ["pan", 0.06, 1, 1]], w: 36, h: 50 }),
  M({ id: "slime_azul", name: "Slime de escarcha", group: "slime", hp: 85, dmg: 8, def: 0, step: 680, xp: 7, aggro: 6, hop: true, floors: [40, 79], weight: 9, drops: [["baba", 0.9, 1, 3], ["aguamarina", 0.01, 1, 1]], w: 26, h: 22 }),
  M({ id: "murcielago_hielo", name: "Murciélago helado", group: "murcielago", hp: 60, dmg: 10, def: 0, step: 320, xp: 9, aggro: 8, fly: true, floors: [40, 79], weight: 5, drops: [["ala", 0.6, 1, 2]], w: 30, h: 20 }),
  M({ id: "zombie_hielo", name: "Zombie congelado", group: "zombie", hp: 120, dmg: 13, def: 3, step: 860, xp: 14, aggro: 7, floors: [40, 79], weight: 5, drops: [["trapo", 0.6, 1, 2], ["hierro", 0.25, 1, 3]], w: 36, h: 50 }),
  M({ id: "fantasma", name: "Fantasma", group: "fantasma", hp: 90, dmg: 12, def: 0, step: 480, xp: 12, aggro: 9, fly: true, ghost: true, floors: [50, 79], weight: 4, drops: [["ectoplasma", 0.7, 1, 1]], w: 28, h: 34 }),
  M({ id: "cangrejo_hielo", name: "Cangrejo helado", group: "cangrejo", hp: 120, dmg: 12, def: 6, step: 600, xp: 12, aggro: 6, disguise: "mn_rock_h1", floors: [40, 79], weight: 2, drops: [["caparazon", 0.7, 1, 2], ["hierro", 0.25, 1, 3]], w: 28, h: 20 }),
  M({ id: "esqueleto", name: "Esqueleto", group: "esqueleto", hp: 140, dmg: 16, def: 2, step: 430, xp: 16, aggro: 8, floors: [70, 119], weight: 5, drops: [["hueso", 0.8, 1, 2]], w: 36, h: 50 }),
  M({ id: "slime_rojo", name: "Slime de magma", group: "slime", hp: 200, dmg: 16, def: 1, step: 620, xp: 16, aggro: 7, hop: true, floors: [80, 119], weight: 8, drops: [["baba", 0.9, 2, 4], ["rubi", 0.01, 1, 1]], w: 26, h: 22 }),
  M({ id: "murcielago_lava", name: "Murciélago de lava", group: "murcielago", hp: 120, dmg: 18, def: 0, step: 300, xp: 16, aggro: 9, fly: true, floors: [80, 119], weight: 5, drops: [["ala", 0.6, 1, 2]], w: 30, h: 20 }),
  M({ id: "zombie_lava", name: "Zombie calcinado", group: "zombie", hp: 230, dmg: 20, def: 4, step: 820, xp: 22, aggro: 7, floors: [80, 119], weight: 3, drops: [["trapo", 0.6, 1, 2], ["oro", 0.25, 1, 3]], w: 36, h: 50 }),
  M({ id: "cangrejo_lava", name: "Cangrejo de lava", group: "cangrejo", hp: 230, dmg: 20, def: 8, step: 600, xp: 20, aggro: 6, disguise: "mn_rock_l1", floors: [80, 119], weight: 2, drops: [["caparazon", 0.7, 1, 2], ["oro", 0.25, 1, 3]], w: 28, h: 20 }),
  M({ id: "bruto", name: "Bruto sombrío", group: "bruto", hp: 330, dmg: 24, def: 4, step: 540, xp: 30, aggro: 8, floors: [85, 120], weight: 4, drops: [["esencia", 0.7, 1, 1], ["iridio", 0.05, 1, 1]], w: 34, h: 50 }),
  // ── Biomas nuevos (diseñados para nivel 40; su nivel real sale del piso) ──
  // Jungla subterránea
  M({ id: "slime_jungla", name: "Slime de liana", group: "slime", hp: 80, dmg: 8, def: 0, step: 660, xp: 7, aggro: 6, hop: true, floors: [40, 999], weight: 0, drops: [["baba", 0.9, 1, 3], ["raiz", 0.12, 1, 1]], w: 26, h: 25 }),
  M({ id: "mandragora", name: "Mandrágora chillona", group: "planta", hp: 70, dmg: 11, def: 1, step: 520, xp: 9, aggro: 7, floors: [40, 999], weight: 0, drops: [["raiz", 0.7, 1, 2]], w: 24, h: 29 }),
  M({ id: "flor_carnivora", name: "Flor devoradora", group: "planta", hp: 115, dmg: 14, def: 2, step: 1300, xp: 12, aggro: 3, disguise: "mn_fern", floors: [40, 999], weight: 0, drops: [["raiz", 0.6, 1, 2], ["esmeralda", 0.02, 1, 1]], w: 32, h: 32 }),
  M({ id: "lagarto", name: "Lagarto de jade", group: "bestia", hp: 95, dmg: 12, def: 2, step: 380, xp: 11, aggro: 8, floors: [40, 999], weight: 0, drops: [["escama", 0.6, 1, 2], ["jade", 0.01, 1, 1]], w: 36, h: 20 }),
  // Desierto enterrado
  M({ id: "slime_arena", name: "Slime de arena", group: "slime", hp: 90, dmg: 8, def: 1, step: 700, xp: 7, aggro: 6, hop: true, floors: [40, 999], weight: 0, drops: [["baba", 0.9, 1, 3], ["topacio", 0.01, 1, 1]], w: 26, h: 22 }),
  M({ id: "escorpion", name: "Escorpión de cobre", group: "bicho", hp: 85, dmg: 13, def: 3, step: 450, xp: 11, aggro: 7, floors: [40, 999], weight: 0, drops: [["aguijon", 0.6, 1, 1], ["cobre", 0.2, 1, 3]], w: 36, h: 23 }),
  M({ id: "momia", name: "Momia errante", group: "zombie", hp: 130, dmg: 12, def: 2, step: 880, xp: 13, aggro: 7, floors: [40, 999], weight: 0, drops: [["trapo", 0.7, 1, 2], ["oro", 0.06, 1, 1]], w: 32, h: 49 }),
  M({ id: "gusano", name: "Gusano de las dunas", group: "bestia", hp: 140, dmg: 15, def: 3, step: 700, xp: 14, aggro: 6, floors: [40, 999], weight: 0, drops: [["escama", 0.5, 1, 2], ["topacio", 0.02, 1, 1]], w: 32, h: 29 }),
  // Pantano tóxico
  M({ id: "slime_toxico", name: "Slime tóxico", group: "slime", hp: 80, dmg: 9, def: 0, step: 680, xp: 7, aggro: 6, hop: true, floors: [40, 999], weight: 0, drops: [["baba", 0.9, 1, 3]], w: 26, h: 24 }),
  M({ id: "sapo", name: "Sapo rey del lodo", group: "bestia", hp: 100, dmg: 11, def: 1, step: 600, xp: 10, aggro: 7, hop: true, floors: [40, 999], weight: 0, drops: [["carne_bicho", 0.5, 1, 2], ["escama", 0.2, 1, 1]], w: 32, h: 19 }),
  M({ id: "lodoso", name: "Lodoso", group: "golem", hp: 160, dmg: 13, def: 2, step: 950, xp: 14, aggro: 6, floors: [40, 999], weight: 0, drops: [["raiz", 0.4, 1, 2], ["baba", 0.5, 1, 2]], w: 31, h: 24 }),
  M({ id: "libelula", name: "Libélula espectral", group: "bicho", hp: 55, dmg: 10, def: 0, step: 280, xp: 9, aggro: 9, fly: true, floors: [40, 999], weight: 0, drops: [["ala", 0.5, 1, 1]], w: 34, h: 15 }),
  // Bosque de hongos
  M({ id: "slime_espora", name: "Slime de esporas", group: "slime", hp: 80, dmg: 8, def: 0, step: 680, xp: 7, aggro: 6, hop: true, floors: [40, 999], weight: 0, drops: [["baba", 0.8, 1, 2], ["espora", 0.3, 1, 2]], w: 26, h: 25 }),
  M({ id: "hongo", name: "Hongo andante", group: "planta", hp: 90, dmg: 10, def: 1, step: 640, xp: 9, aggro: 4, disguise: "mn_shroom_giant", floors: [40, 999], weight: 0, drops: [["espora", 0.7, 1, 2], ["sopa", 0.04, 1, 1]], w: 26, h: 24 }),
  M({ id: "polilla", name: "Polilla de polvo lunar", group: "bicho", hp: 60, dmg: 9, def: 0, step: 320, xp: 9, aggro: 8, fly: true, floors: [40, 999], weight: 0, drops: [["espora", 0.3, 1, 1], ["ala", 0.3, 1, 1]], w: 34, h: 15 }),
  M({ id: "caracol", name: "Caracol de caparazón", group: "bestia", hp: 150, dmg: 11, def: 6, step: 1100, xp: 13, aggro: 5, floors: [40, 999], weight: 0, drops: [["caparazon", 0.6, 1, 2]], w: 34, h: 18 }),
  // Cavernas de cristal
  M({ id: "slime_cristal", name: "Slime prisma", group: "slime", hp: 90, dmg: 9, def: 2, step: 660, xp: 8, aggro: 6, hop: true, floors: [40, 999], weight: 0, drops: [["baba", 0.8, 1, 2], ["cuarzo", 0.15, 1, 1]], w: 26, h: 25 }),
  M({ id: "golem_cuarzo", name: "Gólem de cuarzo", group: "golem", hp: 170, dmg: 14, def: 7, step: 900, xp: 16, aggro: 6, floors: [40, 999], weight: 0, drops: [["cuarzo", 0.6, 1, 2], ["diamante", 0.01, 1, 1]], w: 42, h: 46 }),
  M({ id: "espiritu_cristal", name: "Espíritu de cristal", group: "aberracion", hp: 70, dmg: 12, def: 0, step: 360, xp: 11, aggro: 9, fly: true, ghost: true, floors: [40, 999], weight: 0, drops: [["cuarzo", 0.3, 1, 1], ["ectoplasma", 0.3, 1, 1]], w: 22, h: 20 }),
  // Abismo de sombras
  M({ id: "sombra", name: "Sombra encapuchada", group: "fantasma", hp: 85, dmg: 13, def: 0, step: 420, xp: 12, aggro: 9, fly: true, ghost: true, floors: [40, 999], weight: 0, drops: [["esencia", 0.3, 1, 1], ["ectoplasma", 0.4, 1, 1]], w: 26, h: 25 }),
  M({ id: "ojo", name: "Ojo del abismo", group: "aberracion", hp: 75, dmg: 12, def: 0, step: 480, xp: 12, aggro: 10, fly: true, floors: [40, 999], weight: 0, drops: [["ojo_monstruo", 0.5, 1, 1]], w: 28, h: 24 }),
  M({ id: "arana", name: "Araña tejesombras", group: "bicho", hp: 95, dmg: 12, def: 2, step: 360, xp: 11, aggro: 8, floors: [40, 999], weight: 0, drops: [["telarana", 0.6, 1, 2], ["carne_bicho", 0.3, 1, 1]], w: 36, h: 24 }),
  // Ruinas olvidadas
  M({ id: "armadura", name: "Armadura errante", group: "golem", hp: 180, dmg: 15, def: 8, step: 820, xp: 17, aggro: 7, floors: [40, 999], weight: 0, drops: [["chatarra", 0.6, 1, 1], ["hierro", 0.2, 1, 3]], w: 32, h: 49 }),
  M({ id: "gargola", name: "Gárgola de piedra", group: "golem", hp: 120, dmg: 13, def: 5, step: 340, xp: 14, aggro: 8, fly: true, floors: [40, 999], weight: 0, drops: [["cuarzo", 0.2, 1, 1], ["caparazon", 0.3, 1, 1]], w: 32, h: 23 }),
  // Mímicos: se hacen pasar por cofres; al intentar abrirlos se revelan (no salen solos)
  M({ id: "mimico", name: "Mímico", group: "mimico", hp: 110, dmg: 12, def: 1, step: 380, xp: 30, aggro: 12, floors: [0, 0], weight: 0, drops: [["carne_bicho", 0.5, 1, 2]], w: 90, h: 100 }),
  M({ id: "mimico_hielo", name: "Mímico de plata", group: "mimico", hp: 360, dmg: 26, def: 4, step: 360, xp: 70, aggro: 12, floors: [0, 0], weight: 0, drops: [["ectoplasma", 0.5, 1, 2]], w: 90, h: 100 }),
  M({ id: "mimico_lava", name: "Mímico arcano", group: "mimico", hp: 950, dmg: 42, def: 9, step: 340, xp: 150, aggro: 12, floors: [0, 0], weight: 0, drops: [["esencia", 0.6, 1, 2]], w: 90, h: 100 }),
  // Invocación del cazador (no sale sola)
  M({ id: "lobo", name: "Lobo", group: "bicho", hp: 100, dmg: 10, def: 0, step: 300, xp: 0, aggro: 8, floors: [0, 0], weight: 0, drops: [], w: 40, h: 36 }),
  // Jefes de piso (no salen solos: viven en las arenas)
  M({ id: "boss_golem", name: "Gólem de Piedra", group: "jefe", hp: 350, dmg: 10, def: 0, step: 760, xp: 0, aggro: 30, floors: [0, 0], weight: 0, drops: [], w: 150, h: 150, boss: true }),
  M({ id: "boss_coloso", name: "Coloso de Hielo", group: "jefe", hp: 1500, dmg: 24, def: 4, step: 700, xp: 0, aggro: 30, floors: [0, 0], weight: 0, drops: [], w: 150, h: 150, boss: true }),
  M({ id: "boss_titan", name: "Titán de Magma", group: "jefe", hp: 4000, dmg: 38, def: 8, step: 640, xp: 0, aggro: 30, floors: [0, 0], weight: 0, drops: [], w: 150, h: 150, boss: true }),
  M({ id: "boss_escorpion", name: "Rey Escorpión", group: "jefe", hp: 350, dmg: 10, def: 0, step: 560, xp: 0, aggro: 30, floors: [0, 0], weight: 0, drops: [], w: 140, h: 128, boss: true }),
  M({ id: "boss_mantis", name: "Matriarca Mantis", group: "jefe", hp: 350, dmg: 10, def: 0, step: 620, xp: 0, aggro: 30, floors: [0, 0], weight: 0, drops: [], w: 120, h: 150, boss: true }),
  M({ id: "boss_sapo", name: "Rey Sapo", group: "jefe", hp: 350, dmg: 10, def: 0, step: 820, xp: 0, aggro: 30, floors: [0, 0], weight: 0, drops: [], w: 130, h: 140, boss: true }),
  M({ id: "boss_micelio", name: "Micelio Ancestral", group: "jefe", hp: 350, dmg: 10, def: 0, step: 900, xp: 0, aggro: 30, floors: [0, 0], weight: 0, drops: [], w: 140, h: 150, boss: true }),
  M({ id: "boss_dragon", name: "Dragón de Cristal", group: "jefe", hp: 350, dmg: 10, def: 0, step: 680, xp: 0, aggro: 30, floors: [0, 0], weight: 0, drops: [], w: 160, h: 160, boss: true }),
  M({ id: "boss_ojo", name: "Ojo del Abismo", group: "jefe", hp: 350, dmg: 10, def: 0, step: 720, xp: 0, aggro: 30, floors: [0, 0], weight: 0, drops: [], w: 130, h: 150, boss: true }),
  M({ id: "boss_caballero", name: "Rey Penitente", group: "jefe", hp: 350, dmg: 10, def: 0, step: 700, xp: 0, aggro: 30, floors: [0, 0], weight: 0, drops: [], w: 130, h: 160, boss: true }),
];

// ════════════════════ jefes de piso ════════════════════

/** Cada 10 pisos (el 5, 15, 25…) hay una arena con un jefe */
export const isBossFloor = (n: number): boolean => n % 10 === 5;
/** Pisos donde está Gaspar, el mercader errante (ver merchant.ts) */
export const isMerchantFloor = (n: number): boolean => n > 0 && n % 10 === 7;
/** Después de derrotarlo, tarda esto en volver (mientras, el piso trae la escalera) */
export const BOSS_RESPAWN_MS = 20 * 60_000;
/** Cada jugador cobra el botín del jefe de un piso una vez por hora (aunque el jefe reaparezca) */
export const BOSS_LOOT_MS = 60 * 60_000;
/** Lo que paga un jefe que ya habías vencido antes (la primera vez paga el doble) */
export const BOSS_REPEAT_PCT = 50;
export interface BossInfo {
  id: string;
  title: string;
  /** Lo que cae del techo */
  rain: string;
  /** Monstruos que llama */
  minions: string[];
  pillar: string;
  ring: string;
  intro: string;
  /** Su forma de pelear: multiplica las ganas de usar cada ataque (slam, charge, quake, rain, cross, summon) */
  style?: Partial<Record<"slam" | "charge" | "quake" | "rain" | "cross" | "summon", number>>;
  /** Usa los rayos en cruz desde la primera fase */
  crossEarly?: boolean;
  /** Color de la luz que lo rodea */
  light?: [number, number, number];
}
export const BOSSES: Record<Tier, BossInfo> = {
  tierra: { id: "boss_golem", title: "Guardián de las galerías", rain: "rocas", minions: ["slime_verde", "bicho", "mosca"], pillar: "mn_pillar", ring: "anillo_golem", intro: "El suelo tiembla… ¡el Gólem de Piedra despierta!" },
  hielo: { id: "boss_coloso", title: "Señor de la escarcha", rain: "carámbanos", minions: ["slime_azul", "murcielago_hielo"], pillar: "mn_pillar_h", ring: "anillo_coloso", intro: "Un frío de muerte llena la cueva… ¡el Coloso de Hielo despierta!" },
  lava: { id: "boss_titan", title: "Corazón del volcán", rain: "meteoros", minions: ["slime_rojo", "murcielago_lava"], pillar: "mn_pillar_l", ring: "anillo_titan", intro: "La lava hierve… ¡el Titán de Magma despierta!" },
};
/** El jefe de cada bioma (las columnas de la arena salen de la profundidad) */
const BIOME_BOSS: Record<Biome, BossInfo> = {
  tierra: { ...BOSSES.tierra, light: [200, 150, 255] },
  hielo: { ...BOSSES.hielo, light: [150, 220, 255] },
  lava: { ...BOSSES.lava, light: [255, 130, 60] },
  desierto: { id: "boss_escorpion", title: "Terror de las dunas", rain: "arena", minions: ["slime_arena", "escorpion"], pillar: "mn_pillar", ring: "anillo_escorpion", intro: "La arena se agita bajo tus pies… ¡el Rey Escorpión emerge!", style: { charge: 1.6, cross: 1.4, slam: 0.8, quake: 0.3 }, light: [255, 200, 110] },
  jungla: { id: "boss_mantis", title: "Cazadora de la espesura", rain: "hojas cortantes", minions: ["slime_jungla", "lagarto"], pillar: "mn_pillar", ring: "anillo_mantis", intro: "Algo se mueve entre las lianas… ¡la Matriarca Mantis ataca!", style: { slam: 1.6, cross: 1.3, charge: 1.2, rain: 0.5, quake: 0.4 }, light: [150, 255, 140] },
  pantano: { id: "boss_sapo", title: "Señor del lodo", rain: "lodo", minions: ["slime_toxico", "sapo"], pillar: "mn_pillar", ring: "anillo_sapo", intro: "Un croar retumba en el pantano… ¡el Rey Sapo despierta!", style: { quake: 2, summon: 2.2, charge: 0.7, rain: 0.8, cross: 0 }, light: [180, 230, 110] },
  hongos: { id: "boss_micelio", title: "Raíz de todas las esporas", rain: "esporas", minions: ["slime_espora", "hongo"], pillar: "mn_pillar", ring: "anillo_micelio", intro: "El aire se llena de esporas… ¡el Micelio Ancestral despierta!", style: { rain: 2, summon: 2, charge: 0.3, cross: 0.4 }, light: [210, 130, 255] },
  cristal: { id: "boss_dragon", title: "Guardián del prisma", rain: "cristales", minions: ["slime_cristal", "espiritu_cristal"], pillar: "mn_pillar_h", ring: "anillo_dragon", intro: "Las paredes brillan y crujen… ¡el Dragón de Cristal despliega sus alas!", style: { cross: 2, rain: 1.5, charge: 0.8 }, crossEarly: true, light: [200, 170, 255] },
  abismo: { id: "boss_ojo", title: "El que todo lo ve", rain: "lágrimas de sombra", minions: ["sombra", "ojo"], pillar: "mn_pillar", ring: "anillo_ojo", intro: "La oscuridad abre un párpado… ¡el Ojo del Abismo te mira!", style: { cross: 2.4, rain: 1.3, charge: 0, slam: 0.7 }, crossEarly: true, light: [255, 80, 90] },
  ruinas: { id: "boss_caballero", title: "Señor del reino hundido", rain: "escombros", minions: ["armadura", "gargola"], pillar: "mn_pillar", ring: "anillo_caballero", intro: "Una corona flota sobre un manto vacío… ¡el Rey Penitente alza su guadaña!", style: { charge: 1.7, slam: 1.5, quake: 0.6, cross: 0.6 }, light: [140, 230, 255] },
};
/** El jefe de la semana (cambia cada lunes): vencerlo da un cofre extra una vez por semana */
export function weeklyBoss(week: number): BossInfo {
  const all = Object.values(BIOME_BOSS);
  return all[((week * 2654435761) >>> 0) % all.length];
}
/** En qué biomas sale (para decir dónde buscarlo) */
export const BOSS_BIOME: Record<string, string> = Object.fromEntries(Object.entries(BIOME_BOSS).map(([b, i]) => [i.id, b]));

/** Jefe del piso n ese día: depende del bioma (las columnas, de la profundidad) */
export function bossOf(n: number, day?: number): BossInfo {
  return { ...BIOME_BOSS[biomeOf(n, day)], pillar: BOSSES[tierOf(n)].pillar };
}
/** Datos de un jefe por el id del monstruo (sirve aunque el día ya haya cambiado) */
export const BOSS_BY_ID: Record<string, BossInfo> = Object.fromEntries(Object.values(BIOME_BOSS).map((b) => [b.id, b]));
/** Vida del jefe según el piso y cuántos pelean */
export function bossHp(n: number, players: number): number {
  const b = tierOf(n);
  const base = b === "tierra" ? 500 + n * 40 : b === "hielo" ? 2000 + n * 50 : 5000 + n * 60;
  // Más hondo, más duro: un jugador solo con buen equipo tarda 1-2 minutos
  // Solo no es fácil: hace falta buen equipo, habilidades y esquivar bien (2× de antes)
  return Math.round(base * 2 * (1.6 + n / 50) * (1 + 0.6 * Math.max(0, Math.min(8, players) - 1)));
}
/** Daño base de los golpes del jefe */
export function bossDmg(n: number): number {
  const b = tierOf(n);
  // El azote quita ~35-45% de la vida; los demás ataques, ~25-30% (todos se avisan y se pueden esquivar)
  return Math.round((b === "tierra" ? (10 + n * 0.6) * 2.2 : b === "hielo" ? (22 + n * 0.45) * 1.4 : (36 + n * 0.45) * 1.25) * 1.35);
}
export const bossDefense = (n: number): number => Math.floor(n / 7);
/** Premio del jefe (Rupias) */
export const bossCoins = (n: number): number => 300 + n * 45;
export const bossXp = (n: number): number => Math.round((120 + n * 9) * (1 + n / 15) * XP_RATE);

// ════════════════════ tipos de piso ════════════════════

export type FloorKind = "cueva" | "galerias" | "caverna" | "cristal" | "inundada" | "derrumbe" | "arena" | "tesoro" | "acertijo";
export const FLOOR_KINDS: Record<FloorKind, { name: string; desc: string }> = {
  cueva: { name: "Cueva", desc: "" },
  galerias: { name: "Galerías abandonadas", desc: "Cuartos y túneles de mineros de antes" },
  caverna: { name: "Gran caverna", desc: "Enorme y abierta, con columnas de roca" },
  cristal: { name: "Gruta de cristal", desc: "Llena de gemas y cristales que brillan" },
  inundada: { name: "Cueva inundada", desc: "Hay que rodear el agua" },
  derrumbe: { name: "Derrumbe", desc: "Rocas por todos lados (y pocos monstruos)" },
  arena: { name: "Arena del jefe", desc: "" },
  tesoro: { name: "Cámara del tesoro", desc: "" },
  acertijo: { name: "Sala del acertijo", desc: "Resuélvelo para seguir bajando o abrir la bóveda" },
};
function pickKind(n: number, r: () => number): FloorKind {
  if (n < 3) return "cueva";
  const list: Array<[FloorKind, number]> = [
    ["cueva", 44],
    ["galerias", n >= 6 ? 14 : 0],
    ["caverna", 12],
    ["cristal", 9],
    ["inundada", 11],
    ["derrumbe", 10],
    ["acertijo", n >= 4 ? 11 : 0],
  ];
  const tot = list.reduce((s, [, w]) => s + w, 0);
  let x = r() * tot;
  for (const [k, w] of list) if ((x -= w) < 0) return k;
  return "cueva";
}
export const MON_BY_ID: Record<string, MonDef> = Object.fromEntries(MONSTERS.map((m) => [m.id, m]));

/** Metas del gremio: derrota tantos y cobra el premio */
export const GOALS: Array<{ id: MonGroup; name: string; emoji: string; n: number; coins: number; gear?: string }> = [
  { id: "slime", name: "Slimes", emoji: "🟢", n: 100, coins: 2500, gear: "anillo_vida" },
  { id: "bicho", name: "Bichos y moscas", emoji: "🪲", n: 60, coins: 1500 },
  { id: "murcielago", name: "Murciélagos", emoji: "🦇", n: 50, coins: 3000, gear: "anillo_suerte" },
  { id: "zombie", name: "Zombies", emoji: "🧟", n: 50, coins: 4000, gear: "botas_trabajo" },
  { id: "cangrejo", name: "Cangrejos", emoji: "🦀", n: 30, coins: 3000 },
  { id: "fantasma", name: "Fantasmas", emoji: "👻", n: 40, coins: 5000 },
  { id: "esqueleto", name: "Esqueletos", emoji: "💀", n: 50, coins: 6000, gear: "anillo_fuerza" },
  { id: "bruto", name: "Brutos sombríos", emoji: "🖤", n: 30, coins: 12000, gear: "anillo_vampiro" },
  { id: "mimico", name: "Mímicos", emoji: "👅", n: 10, coins: 8000 },
  { id: "planta", name: "Plantas vivas", emoji: "🌱", n: 50, coins: 3500 },
  { id: "bestia", name: "Bestias", emoji: "🦎", n: 50, coins: 3500 },
  { id: "golem", name: "Gólems y armaduras", emoji: "🗿", n: 40, coins: 6000 },
  { id: "aberracion", name: "Aberraciones", emoji: "👁️", n: 40, coins: 6000 },
];

/** Premios de los cofres del tesoro (cada 10 pisos, una vez por persona) */
export const CHESTS: Record<number, { gear?: string; weapon?: string; coins: number }> = {
  10: { gear: "botas_cuero", coins: 300 },
  20: { weapon: "espada_acero", coins: 500 },
  30: { gear: "anillo_vida", coins: 800 },
  40: { weapon: "daga_hueso", coins: 1000 },
  50: { gear: "botas_hielo", coins: 1500 },
  60: { gear: "anillo_escudo", coins: 2000 },
  70: { weapon: "espada_cristal", coins: 2500 },
  80: { gear: "anillo_suerte", coins: 3000 },
  90: { weapon: "mazo_lava", coins: 4000 },
  100: { gear: "botas_lava", coins: 5000 },
  110: { weapon: "daga_dragon", coins: 6000 },
  120: { weapon: "espada_galaxia", coins: 15000 },
};

// ════════════════════ cofres con rareza ════════════════════
// Aparecen de vez en cuando en los pisos normales. Cada quien lo abre una vez
// (cada persona tiene su premio). Mientras más hondo, más fácil que salga uno raro.

export type ChestRarity = "comun" | "raro" | "epico" | "legend" | "mitico";
export const CHEST_RARITIES: ChestRarity[] = ["comun", "raro", "epico", "legend", "mitico"];
export const CHEST_INFO: Record<ChestRarity, { name: string; col: string; w: number }> = {
  comun: { name: "Común", col: "#c8a27a", w: 60 },
  raro: { name: "Raro", col: "#ff6a6a", w: 26 },
  epico: { name: "Épico", col: "#c07aff", w: 10 },
  legend: { name: "Legendario", col: "#ffc640", w: 3.3 },
  mitico: { name: "Mítico", col: "#6ab4ff", w: 0.7 },
};
export const isChestId = (id: string): boolean => id === "mn_chest" || id.startsWith("mn_chest_");
export const chestRarityOf = (id: string): ChestRarity | null => {
  const r = id.startsWith("mn_chest_") ? (id.slice(9) as ChestRarity) : null;
  return r && r in CHEST_INFO ? r : null;
};
/** Qué tan raro sale (más hondo y con más suerte, mejor) */
export function rollChestRarity(n: number, r: () => number, luck = 0, bump = 0): ChestRarity {
  const list = CHEST_RARITIES.map((k, i): [ChestRarity, number] => [k, CHEST_INFO[k].w * (i ? Math.pow(1 + n / 60 + luck * 0.04 + bump, i * 0.5) : 1)]);
  const tot = list.reduce((s, [, w]) => s + w, 0);
  let x = r() * tot;
  for (const [k, w] of list) if ((x -= w) < 0) return k;
  return "comun";
}
/** Lo que trae un cofre (sin contar armas o equipo, que dependen de lo que ya tienes) */
export function chestLoot(rar: ChestRarity, n: number, r: () => number, luck = 0): { items: Record<string, number>; coins: number; gearChance: number } {
  const b = tierOf(n);
  const items: Record<string, number> = {};
  const add = (id: string, a: number, z: number) => {
    const k = a + Math.floor(r() * (z - a + 1) * (1 + luck * 0.03));
    if (k > 0) items[id] = (items[id] ?? 0) + k;
  };
  const ore = b === "tierra" ? (n < 15 ? "cobre" : "hierro") : b === "hielo" ? (n < 65 ? "hierro" : "oro") : n < 100 ? "oro" : "iridio";
  const bar = b === "tierra" ? (n < 15 ? "barra_cobre" : "barra_hierro") : b === "hielo" ? "barra_oro" : n < 100 ? "barra_oro" : "barra_iridio";
  const geode = b === "tierra" ? "geoda" : b === "hielo" ? "geoda_helada" : "geoda_magma";
  const gems = b === "tierra" ? ["amatista", "topacio", "esmeralda"] : b === "hielo" ? ["aguamarina", "jade", "diamante"] : ["rubi", "diamante", "esmeralda"];
  const gem = () => {
    const g = gems[Math.floor(r() * gems.length)];
    items[g] = (items[g] ?? 0) + 1;
  };
  const food = n < 30 ? "pan" : n < 70 ? "sopa" : "estofado";
  let coins = 0;
  let gearChance = 0;
  switch (rar) {
    case "comun":
      add(ore, 3, 6);
      add("carbon", 1, 3);
      if (r() < 0.5) add(geode, 1, 1);
      if (r() < 0.4) add(food, 1, 2);
      coins = 30 + n * 3;
      break;
    case "raro":
      add(ore, 4, 8);
      add(bar, 1, 2);
      add(geode, 1, 2);
      if (r() < 0.6) gem();
      add(food, 1, 2);
      coins = 120 + n * 9;
      break;
    case "epico":
      add(bar, 2, 4);
      add(geode, 2, 3);
      gem();
      if (r() < 0.5) add("omnigeoda", 1, 1);
      add("pocion", 1, 1);
      coins = 250 + n * 12;
      gearChance = 0.18;
      break;
    case "legend":
      add(bar, 3, 6);
      add("omnigeoda", 1, 2);
      for (let k = 0; k < 2; k++) gem();
      if (r() < 0.25) add("diamante", 1, 1);
      if (r() < 0.15) add("prisma", 1, 1);
      add("pocion", 1, 2);
      coins = 800 + n * 25;
      gearChance = 0.45;
      break;
    case "mitico":
      add(bar, 5, 8);
      add("omnigeoda", 2, 3);
      add("diamante", 1, 2);
      add("prisma", 1, 1);
      for (let k = 0; k < 3; k++) gem();
      add("pocion", 2, 3);
      coins = 2500 + n * 60;
      gearChance = 1;
      break;
  }
  return { items, coins, gearChance };
}

// ════════════════════ lo que guarda cada jugador ════════════════════

export interface MineProfile {
  hp: number;
  /** Cuándo se calculó la vida (afuera de los pisos se recupera sola) */
  hpAt: number;
  deepest: number;
  pick: number;
  weapon: string;
  weapons: string[];
  gear: string[];
  boots: string | null;
  rings: [string | null, string | null];
  bag: Record<string, number>;
  bagLv: number;
  /** Experiencia de minería y de combate */
  mxp: number;
  cxp: number;
  /** Lo que sobra de experiencia de clase (la clase aprende a otro ritmo) */
  kxr?: number;
  kills: Partial<Record<MonGroup, number>>;
  goals: string[];
  chests: number[];
  /** Colección de minerales (de las geodas) */
  dex: Record<string, number>;
  /** En el horno: barra, cuántas y cuándo están listas */
  smelt: Array<{ bar: string; n: number; ready: number }>;
  earned: number;
  deaths: number;
  /** Atributos repartidos con los puntos que dan los niveles */
  st: Stats;
  /** Forja: nivel de mejora de cada arma (+1 … +5) */
  wlv: Record<string, number>;
  /** Jefes derrotados (por jefe) */
  bk: Record<string, number>;
  /** Cuándo cobró por última vez el botín del jefe de cada piso (piso → hora) */
  bc?: Record<string, number>;
  /** Clase de aventurero (null = sin clase) y lo que lleva en cada una */
  cls: ClassId | null;
  kx: Record<string, ClassProgress>;
  /** Armadura puesta y las que tiene */
  armor: string | null;
  armors: string[];
  /** Llaves para los cofres cerrados */
  keys: number;
  /** Versión de la mina con la que se guardó la exploración (ver MINE_ERA) */
  era?: number;
  /** Estamina (se gasta picando y trabajando la granja) y cuándo se calculó */
  sp: number;
  spAt: number;
  /** Barra rápida de consumibles */
  qb: Array<string | null>;
  /** Calidad de cada pieza de equipo (0 común … 4 legendaria) y la gema engarzada en cada una */
  q: Record<string, number>;
  gem: Record<string, string>;
  /** Semana en la que ya cobró al jefe de la semana */
  wb?: number;
  /** Mapa del tesoro que está leyendo: zona, el lugar exacto y el círculo que se ve */
  tmap?: { z: string; x: number; y: number; cx: number; cy: number; hint: string } | null;
  /** Tesoros que ya desenterró */
  tdug?: number;
}

/**
 * Versión de la mina. Cuando cambia mucho (biomas, jefes, balance), se sube y a
 * cada jugador se le borra la exploración UNA vez: vuelve a empezar desde el
 * piso 1 (lo más hondo, el elevador y los cofres del tesoro). Se queda con todo
 * lo demás: armas, equipo, mochila, niveles, clase, atributos y forja.
 */
export const MINE_ERA = 2;

export const KEY_MAX = 99;

// ════════════════════ atributos y forja ════════════════════

export type StatId = "fue" | "vit" | "def" | "agi" | "sue" | "int";
export type Stats = Record<StatId, number>;
export const STATS: Array<{ id: StatId; name: string; emoji: string; desc: string }> = [
  { id: "fue", name: "Fuerza", emoji: "💪", desc: "+4% de daño por punto" },
  { id: "vit", name: "Vitalidad", emoji: "❤️", desc: "+8 de vida máxima por punto" },
  { id: "def", name: "Defensa", emoji: "🛡️", desc: "+1 de defensa cada 2 puntos" },
  { id: "agi", name: "Agilidad", emoji: "💨", desc: "Golpeas y picas 2% más rápido por punto" },
  { id: "sue", name: "Suerte", emoji: "🍀", desc: "+1% de críticos y más botín por punto" },
  { id: "int", name: "Inteligencia", emoji: "🔮", desc: "+5% de daño mágico y 2% menos espera de habilidades por punto" },
];
/** Lo más que puede subir cada atributo */
export const STAT_MAX = 20;
/** Puntos por nivel: 3 por cada nivel de combate y 2 por cada nivel de minería */
export const statPointsTotal = (m: Pick<MineProfile, "cxp" | "mxp">): number => {
  const c = levelOf(m.cxp);
  const n = levelOf(m.mxp);
  return Math.min(c, 10) * 3 + Math.max(0, c - 10) * 2 + Math.min(n, 10) * 2 + Math.max(0, n - 10);
};
export const statPointsFree = (m: MineProfile): number => statPointsTotal(m) - Object.values(m.st).reduce((s, v) => s + v, 0);
/** Lo que cuesta reacomodar los puntos */
export const STAT_RESET_PRICE = 1500;

/** Forja: lo que cuesta llevar un arma al siguiente nivel (índice = nivel al que sube) */
export const FORGE: Array<{ bar: string; n: number; price: number }> = [
  { bar: "", n: 0, price: 0 },
  { bar: "barra_cobre", n: 3, price: 400 },
  { bar: "barra_hierro", n: 3, price: 1200 },
  { bar: "barra_oro", n: 3, price: 3000 },
  { bar: "barra_iridio", n: 2, price: 7000 },
  { bar: "barra_iridio", n: 4, price: 15000 },
];
export const FORGE_MAX = FORGE.length - 1;
/** Cada nivel de forja: +12% de daño */
/** Forja y calidad del arma (las dos multiplican el daño) */
export const forgeMult = (m: MineProfile, weapon: string): number => (1 + 0.12 * (m.wlv[weapon] ?? 0)) * (QUALITY[m.q?.[weapon] ?? 0]?.mult ?? 1);
/** Tiempo entre golpes con la agilidad */
export const atkGap = (w: WeaponDef, m: Pick<MineProfile, "st"> & Partial<Pick<MineProfile, "cls" | "kx" | "armor">>): number =>
  Math.round((w.speed * Math.max(0.6, 1 - (m.st?.agi ?? 0) * 0.02)) / (1 + (modsOf(m).spd ?? 0)));

export function emptyMine(now: number): MineProfile {
  return {
    hp: 100,
    hpAt: now,
    deepest: 0,
    pick: 0,
    weapon: "espada_oxidada",
    weapons: ["espada_oxidada"],
    gear: [],
    boots: null,
    rings: [null, null],
    bag: {},
    bagLv: 0,
    mxp: 0,
    cxp: 0,
    kills: {},
    goals: [],
    chests: [],
    dex: {},
    smelt: [],
    earned: 0,
    deaths: 0,
    st: { fue: 0, vit: 0, def: 0, agi: 0, sue: 0, int: 0 },
    wlv: {},
    bk: {},
    cls: null,
    kx: {},
    armor: null,
    keys: 0,
    armors: [],
    era: MINE_ERA,
    sp: 100,
    spAt: now,
    qb: ["pan", null, null, null],
    q: {},
    gem: {},
  };
}

/** Arregla lo guardado (perfiles viejos o incompletos) */
export function fixMine(raw: Partial<MineProfile> | undefined, now: number): MineProfile {
  const m = { ...emptyMine(now), ...(raw ?? {}) } as MineProfile;
  const num = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  m.hp = num(m.hp, 100);
  m.hpAt = num(m.hpAt, now);
  m.deepest = Math.max(0, Math.min(MAX_FLOOR, Math.floor(num(m.deepest))));
  m.era = Math.floor(num(raw?.era));
  m.pick = Math.max(0, Math.min(PICKS.length - 1, Math.floor(num(m.pick))));
  m.weapons = Array.isArray(m.weapons) ? [...new Set(m.weapons.filter((w) => WEAPON_BY_ID[w]))] : [];
  if (!m.weapons.includes("espada_oxidada")) m.weapons.unshift("espada_oxidada");
  if (!m.weapons.includes(m.weapon)) m.weapon = m.weapons[m.weapons.length - 1];
  m.gear = Array.isArray(m.gear) ? [...new Set(m.gear.filter((g) => GEAR_BY_ID[g]))] : [];
  if (m.boots && !(m.gear.includes(m.boots) && GEAR_BY_ID[m.boots]?.slot === "boots")) m.boots = null;
  const rings = Array.isArray(m.rings) ? m.rings : [null, null];
  m.rings = [0, 1].map((k) => {
    const r = rings[k];
    return r && m.gear.includes(r) && GEAR_BY_ID[r]?.slot === "ring" ? r : null;
  }) as [string | null, string | null];
  if (m.rings[0] && m.rings[0] === m.rings[1]) m.rings[1] = null;
  const bag: Record<string, number> = {};
  for (const [k, v] of Object.entries(m.bag && typeof m.bag === "object" ? m.bag : {})) if (ITEM_BY_ID[k] && num(v) > 0) bag[k] = Math.floor(num(v));
  m.bag = bag;
  m.bagLv = Math.max(0, Math.min(BAG_SLOTS.length - 1, Math.floor(num(m.bagLv))));
  m.mxp = Math.max(0, num(m.mxp));
  m.cxp = Math.max(0, num(m.cxp));
  m.kills = m.kills && typeof m.kills === "object" ? m.kills : {};
  m.goals = Array.isArray(m.goals) ? m.goals : [];
  m.chests = Array.isArray(m.chests) ? m.chests.filter((n) => Number.isInteger(n)) : [];
  m.keys = Math.max(0, Math.min(KEY_MAX, Math.floor(Number(m.keys) || 0)));
  m.dex = m.dex && typeof m.dex === "object" ? m.dex : {};
  m.smelt = Array.isArray(m.smelt) ? m.smelt.filter((s) => s && SMELT[s.bar] && s.n > 0).slice(0, 8) : [];
  m.earned = num(m.earned);
  m.deaths = num(m.deaths);
  const st = (m.st && typeof m.st === "object" ? m.st : {}) as Partial<Stats>;
  m.st = Object.fromEntries(STATS.map((s) => [s.id, Math.max(0, Math.min(STAT_MAX, Math.floor(num(st[s.id]))))])) as Stats;
  // Si sobran puntos gastados (por ajustes viejos), se regresan
  while (statPointsFree(m) < 0) {
    const top = STATS.map((s) => s.id).sort((a, b) => m.st[b] - m.st[a])[0];
    m.st[top]--;
  }
  const wl: Record<string, number> = {};
  for (const [k, v] of Object.entries(m.wlv && typeof m.wlv === "object" ? m.wlv : {})) if (WEAPON_BY_ID[k]) wl[k] = Math.max(0, Math.min(FORGE_MAX, Math.floor(num(v))));
  m.wlv = wl;
  const bk: Record<string, number> = {};
  for (const [k, v] of Object.entries(m.bk && typeof m.bk === "object" ? m.bk : {})) if (MON_BY_ID[k]?.boss && num(v) > 0) bk[k] = Math.floor(num(v));
  m.bk = bk;
  const bc: Record<string, number> = {};
  for (const [k, v] of Object.entries(m.bc && typeof m.bc === "object" ? m.bc : {})) if (Number.isInteger(Number(k)) && num(v) > 0) bc[k] = Math.floor(num(v));
  m.bc = bc;
  // Clases: lo de cada clase, la elegida, la barra y la armadura
  const kx: Record<string, ClassProgress> = {};
  for (const [k, v] of Object.entries(m.kx && typeof m.kx === "object" ? m.kx : {})) {
    const c = CLASS_BY_ID[k];
    if (!c || !v || typeof v !== "object") continue;
    const pr = emptyProgress();
    pr.xp = Math.max(0, num((v as ClassProgress).xp));
    const sk = (v as ClassProgress).sk ?? {};
    for (const b of c.branches) for (const nd of b.nodes) if (num(sk[nd.id]) > 0) pr.sk[nd.id] = Math.min(nd.max, Math.floor(num(sk[nd.id])));
    cleanProgress(c, pr);
    while (skillPoints(pr) < 0) {
      const top = Object.keys(pr.sk).pop();
      if (!top) break;
      if (--pr.sk[top] <= 0) delete pr.sk[top];
    }
    const spec = (v as ClassProgress).spec;
    pr.spec = spec && SPEC_BY_ID[spec]?.cls === c.id && classLevel(pr.xp) >= SPEC_UNLOCK ? spec : null;
    const known = knownActives(c.id, pr);
    const bar = Array.isArray((v as ClassProgress).bar) ? (v as ClassProgress).bar : [];
    pr.bar = Array.from({ length: BAR_SLOTS }, (_, i) => (bar[i] && known.includes(bar[i] as string) ? (bar[i] as string) : null));
    kx[k] = pr;
  }
  m.kx = kx;
  m.cls = m.cls && CLASS_BY_ID[m.cls] ? m.cls : null;
  if (m.cls && !m.kx[m.cls]) m.kx[m.cls] = emptyProgress();
  m.armors = Array.isArray(m.armors) ? [...new Set(m.armors.filter((a) => ARMOR_BY_ID[a]))] : [];
  if (m.armor && !(m.armors.includes(m.armor) && canWear(m.cls, ARMOR_BY_ID[m.armor]))) m.armor = null;
  if (!canWield(m.cls, (WEAPON_BY_ID[m.weapon] ?? WEAPON_BY_ID.espada_oxidada).type)) m.weapon = "espada_oxidada";
  m.hp = Math.max(0, Math.min(maxHp(m), m.hp));
  m.sp = Math.max(0, Math.min(maxSp(m), num(raw?.sp, maxSp(m))));
  m.spAt = num(raw?.spAt, now);
  const qb: unknown[] = Array.isArray(m.qb) ? m.qb : [];
  // Calidad y gemas: solo de lo que de verdad tiene
  const owned = new Set([...m.weapons, ...m.armors, ...m.gear]);
  const q0 = (raw?.q && typeof raw.q === "object" ? raw.q : {}) as Record<string, unknown>;
  m.q = {};
  for (const [k, v] of Object.entries(q0)) if (owned.has(k)) m.q[k] = Math.max(0, Math.min(QUALITY.length - 1, Math.floor(Number(v) || 0)));
  const g0 = (raw?.gem && typeof raw.gem === "object" ? raw.gem : {}) as Record<string, unknown>;
  m.gem = {};
  for (const [k, v] of Object.entries(g0)) if (owned.has(k) && typeof v === "string" && GEM_FX[v]) m.gem[k] = v;
  m.hp = Math.max(0, Math.min(maxHp(m), m.hp));
  m.qb = Array.from({ length: QB_SLOTS }, (_, i) => (typeof qb[i] === "string" && (ITEM_BY_ID[qb[i] as string]?.kind === "food" || (qb[i] as string).startsWith("farm:")) ? (qb[i] as string) : null));
  return m;
}

// ════════════════════ cuentas del jugador ════════════════════

/** Una pieza con su calidad aplicada (los números suben con la rareza) */
function scaled<T extends { def?: number; hp?: number; atk?: number; luck?: number; vamp?: number; mag?: number; crit?: number }>(d: T, q: number): T {
  const k = QUALITY[q]?.mult ?? 1;
  if (k === 1) return d;
  const o = { ...d };
  if (o.def) o.def = Math.round(o.def * k * 10) / 10;
  if (o.hp) o.hp = Math.round(o.hp * k);
  if (o.atk) o.atk = o.atk * k;
  if (o.luck) o.luck = o.luck * k;
  if (o.vamp) o.vamp = Math.round(o.vamp * k * 10) / 10;
  if (o.mag) o.mag = o.mag * k;
  if (o.crit) o.crit = o.crit * k;
  return o;
}
const ringsOf = (m: MineProfile) =>
  m.rings
    .filter((r): r is string => !!r)
    .map((r) => (GEAR_BY_ID[r] ? scaled(GEAR_BY_ID[r], m.q?.[r] ?? 0) : null))
    .filter((g): g is GearDef => !!g);
const stat = (m: MineProfile, k: StatId) => m.st?.[k] ?? 0;
/** Todo lo que dan la clase, sus habilidades, la especialidad y la armadura */
export function modsOf(m: Pick<MineProfile, "cls" | "kx" | "armor"> | Partial<Pick<MineProfile, "cls" | "kx" | "armor">>): Mods {
  const o = progressMods(m.cls ?? null, m.cls ? m.kx?.[m.cls] : null);
  const a = m.armor ? ARMOR_BY_ID[m.armor] : null;
  if (a) {
    if (a.mag) o.mag = (o.mag ?? 0) + a.mag;
    if (a.crit) o.crit = (o.crit ?? 0) + a.crit;
    if (a.spd) o.spd = (o.spd ?? 0) + a.spd;
    if (a.dodge) o.dodge = (o.dodge ?? 0) + a.dodge;
  }
  return o;
}
const armorOf = (m: MineProfile) => (m.armor && ARMOR_BY_ID[m.armor] ? scaled(ARMOR_BY_ID[m.armor], m.q?.[m.armor] ?? 0) : null);
const bootsOf = (m: MineProfile) => (m.boots && GEAR_BY_ID[m.boots] ? scaled(GEAR_BY_ID[m.boots], m.q?.[m.boots] ?? 0) : null);
/** Lo que suman las gemas engarzadas en lo que traes puesto */
export function gemsOf(m: Pick<MineProfile, "gem" | "weapon" | "armor" | "boots" | "rings">): GemFx {
  const o: GemFx = {};
  for (const id of [m.weapon, m.armor, m.boots, ...m.rings]) {
    const g = id ? GEM_FX[m.gem?.[id] ?? ""] : null;
    if (!g) continue;
    for (const [k, v] of Object.entries(g) as Array<[keyof GemFx, number]>) o[k] = (o[k] ?? 0) + v;
  }
  return o;
}
export const maxHp = (m: MineProfile): number =>
  Math.round((100 + powerLv(m.cxp) * 5 + stat(m, "vit") * 8 + ringsOf(m).reduce((s, r) => s + (r.hp ?? 0), 0) + (armorOf(m)?.hp ?? 0) + (gemsOf(m).hp ?? 0)) * (1 + (modsOf(m).hp ?? 0)));
export const defenseOf = (m: MineProfile): number =>
  Math.floor((bootsOf(m)?.def ?? 0) + ringsOf(m).reduce((s, r) => s + (r.def ?? 0), 0) + Math.floor(powerLv(m.cxp) / 3) + Math.floor(stat(m, "def") / 2) + (armorOf(m)?.def ?? 0) + (modsOf(m).def ?? 0) + (gemsOf(m).def ?? 0));
export const attackMult = (m: MineProfile): number => 1 + powerLv(m.cxp) * 0.03 + stat(m, "fue") * 0.04 + ringsOf(m).reduce((s, r) => s + (r.atk ?? 0), 0) + (modsOf(m).atk ?? 0) + (gemsOf(m).atk ?? 0);
/** Daño mágico: la inteligencia en vez de la fuerza */
export const magicMult = (m: MineProfile): number => 1 + powerLv(m.cxp) * 0.03 + stat(m, "int") * 0.05 + ringsOf(m).reduce((s, r) => s + (r.atk ?? 0), 0) + (modsOf(m).mag ?? 0) + (gemsOf(m).mag ?? 0);
export const luckOf = (m: MineProfile): number => ringsOf(m).reduce((s, r) => s + (r.luck ?? 0), 0) + stat(m, "sue") * 0.03 + (modsOf(m).luck ?? 0) + (gemsOf(m).luck ?? 0);
/** Probabilidad de crítico con esta arma */
export const critOf = (w: WeaponDef, m: MineProfile): number => w.crit * (QUALITY[m.q?.[w.id] ?? 0]?.mult ?? 1) + powerLv(m.cxp) * 0.005 + stat(m, "sue") * 0.01 + (modsOf(m).crit ?? 0) + (gemsOf(m).crit ?? 0);
export const vampOf = (m: MineProfile): number => ringsOf(m).reduce((s, r) => s + (r.vamp ?? 0), 0);
/** Gana experiencia de combate (y de su clase, si tiene) */
export function gainXp(m: MineProfile, xp: number): void {
  m.cxp += xp;
  if (m.cls) {
    const pr = (m.kx[m.cls] ??= emptyProgress());
    m.kxr = (m.kxr ?? 0) + xp * CLASS_XP_RATE;
    const whole = Math.floor(m.kxr);
    m.kxr -= whole;
    pr.xp += whole;
  }
}
export const bagSlots = (m: MineProfile): number => BAG_SLOTS[m.bagLv] ?? BAG_SLOTS[0];
/** Golpes que le faltan a una roca con este pico */
export const hitsFor = (rock: RockDef, pick: number): number => Math.max(1, Math.ceil(rock.hard / (PICKS[pick]?.power ?? 1)));

/** Estamina: 100 + 4 por punto de vitalidad */
export const maxSp = (m: MineProfile): number => 100 + stat(m, "vit") * 4;
/** Se recupera 1 cada segundo (en los pisos de la mina, 1 cada 3 s) */
export const SP_REGEN_MS = 1000;
export const SP_REGEN_FLOOR_MS = 3000;
export function settleSp(m: MineProfile, now: number, inFloor: boolean): void {
  const max = maxSp(m);
  if (!Number.isFinite(m.sp)) m.sp = max;
  const ms = inFloor ? SP_REGEN_FLOOR_MS : SP_REGEN_MS;
  if (m.sp < max && m.spAt && now > m.spAt) {
    const n = Math.floor((now - m.spAt) / ms);
    if (n > 0) {
      m.sp = Math.min(max, m.sp + n);
      m.spAt += n * ms;
    }
  }
  // (lo que sobra de un segundo cuenta para el siguiente; lleno, empieza a contar ahora)
  if (m.sp >= max || !m.spAt || m.spAt > now) m.spAt = now;
  m.sp = Math.min(max, m.sp);
}
/** Lo que devuelve de estamina algo de la granja (un poco menos que lo que cura) */
export const farmSta = (heal: number): number => Math.max(5, Math.round(heal * 0.6));

/** Afuera de los pisos la vida se recupera sola (1 cada 3 s) */
export const HP_REGEN_MS = 3000;
export function settleHp(m: MineProfile, now: number, regen: boolean): void {
  const max = maxHp(m);
  if (regen && m.hp < max && m.hpAt && now > m.hpAt) {
    const n = Math.floor((now - m.hpAt) / HP_REGEN_MS);
    if (n > 0) {
      m.hp = Math.min(max, m.hp + n);
      // (lo que sobra cuenta para el siguiente punto: si no, mirar seguido la vida no la dejaría subir)
      m.hpAt += n * HP_REGEN_MS;
      if (m.hp >= max) m.hpAt = now;
    }
    return;
  }
  m.hpAt = now;
}

/** ¿Cabe algo nuevo en la mochila? */
export function bagRoom(m: MineProfile, id: string): boolean {
  return (m.bag[id] ?? 0) > 0 || Object.keys(m.bag).length < bagSlots(m);
}

// ════════════════════ generar un piso ════════════════════

/** Números al azar con semilla (cada piso de cada día sale igual para todos) */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface FloorRock {
  uid: number;
  id: string;
  hits: number;
  /** Roca con gema: cuál trae */
  gem?: string;
  /** Golpes que aguanta (las piedras comunes, según qué tan hondo estás) */
  hard?: number;
}
/** Golpes que aguanta una roca en el piso n (las piedras comunes se endurecen con la profundidad) */
export function rockHard(id: string, n: number, plain: boolean): number {
  if (!plain) return ROCKS[id]?.hard ?? 1;
  const t = tierOf(n);
  return t === "tierra" ? (id.endsWith("2") ? 2 : 1) : t === "hielo" ? 3 : 4;
}
export interface MonState {
  id: number;
  k: string;
  hp: number;
  max: number;
  x: number;
  y: number;
  /** De dónde viene (para dibujar el paso) */
  px: number;
  py: number;
  t0: number;
  ms: number;
  /** Disfrazado de roca (cangrejos) */
  dis?: boolean;
  /** Cuándo puede volver a moverse / a atacar */
  nextAt: number;
  atkAt: number;
  /** Preparando un golpe (se avisa antes para poder esquivarlo) */
  windAt?: number;
  windTgt?: string;
  dead?: boolean;
  /** Mímico: el cofre que suelta al morir */
  loot?: ChestRarity;
  /** Nivel del monstruo (sube mientras más hondo): más vida, más daño y más experiencia */
  lv?: number;
  /** Efectos de las habilidades: aturdido, lento, veneno o quemadura */
  stunUntil?: number;
  slowUntil?: number;
  dots?: Array<{ dmg: number; until: number; next: number; by: string }>;
  /** Tierras salvajes: qué tan fuerte es comparado con su especie (vida, daño y experiencia) */
  pow?: number;
}
/** Cuánto avisa un monstruo antes de pegar (ms) */
export const MON_WIND_MS = 480;

// ════════════════════ niveles de los monstruos ════════════════════
// Cada monstruo tiene nivel ≈ el piso (±2; en los infestados +2, los jefes +3).
// Su vida, su daño y la experiencia que da crecen con lo que lleva de más
// sobre el piso donde aparece por primera vez esa especie.
export const MON_LV_MAX = 150;
/** Nivel de un monstruo en el piso n */
export function monLevel(n: number, r: () => number, bonus = 0): number {
  return Math.max(1, Math.min(MON_LV_MAX, Math.round(n + bonus + (r() - 0.5) * 4)));
}
/**
 * Niveles por encima (o por debajo) del nivel para el que se diseñó esa especie.
 * Como los biomas salen al azar, un monstruo de la lava puede salir en el piso
 * 6: ahí sale con nivel 6 y su vida y su daño bajan para ese nivel.
 */
function monRel(md: MonDef, lv: number): number {
  const base = md.floors[0] > 0 ? md.floors[0] : Math.floor((Math.max(1, lv) - 1) / 40) * 40 + 1;
  return lv - base;
}
/**
 * Dificultad por profundidad (aparte de la especie): las armas, la forja y los
 * atributos del jugador crecen mucho más rápido que la vida y el daño de cada
 * especie, así que todo monstruo trae además un extra según su nivel.
 * Meta (jugador con el equipo que ya puede comprar en ese piso): cada monstruo
 * aguanta unos 3 s de golpes y cada golpe suyo quita ~10% de la vida al
 * principio y ~15% en lo hondo.
 */
const monHpDepth = (lv: number): number => 1 + Math.max(0, lv - 1) / 55;
const monDmgDepth = (lv: number): number => 1.8 + Math.max(0, lv) / 300;
export const monHpAt = (md: MonDef, lv: number): number => Math.max(4, Math.round(md.hp * Math.pow(1.028, monRel(md, lv)) * monHpDepth(lv)));
export const monDmgAt = (md: MonDef, lv: number): number => Math.max(2, Math.round(md.dmg * Math.pow(1.017, monRel(md, lv)) * monDmgDepth(lv)));
/** Experiencia de un monstruo: los de más nivel dan bastante más (en lo hondo, cada nivel cuesta mucho) */
export const monXpAt = (md: MonDef, lv: number): number => Math.max(1, Math.round(md.xp * XP_RATE * (1 + lv / 15) * Math.pow(1.03, monRel(md, lv))));
export interface GenFloor {
  /** Cofres que en realidad son mímicos (uid → rareza del premio al matarlo) */
  mimics: Array<[number, ChestRarity]>;
  room: Room;
  rocks: Map<number, FloorRock>;
  mons: MonState[];
  infested: boolean;
  dark: boolean;
  /** Ya trae escalera para bajar (los pisos del tesoro) */
  ladder: boolean;
  kind: FloorKind;
  /** El jefe de la arena (id del monstruo) */
  boss: number;
  /** Columnas (detienen la embestida del jefe) */
  pillars: number[];
  /** Sala del acertijo */
  puzzle?: FloorPuzzle;
}

// ════════════════════ salas de acertijos ════════════════════
export type PuzzleKind = "palancas" | "runas" | "estatuas" | "braseros";
export const PUZZLE_KINDS: PuzzleKind[] = ["palancas", "runas", "estatuas", "braseros"];
export interface FloorPuzzle {
  kind: PuzzleKind;
  /** puerta: la escalera sale al resolverlo · boveda: se abre un cofre sellado */
  prize: "puerta" | "boveda";
  cx: number;
  cy: number;
  /** Palancas, placas, estatuas o braseros (en orden) */
  uids: number[];
  /** Palancas: el orden correcto (índices de color) */
  seq?: number[];
  /** Palancas: se jalan al revés de como lo dice el mural (pisos hondos) */
  rev?: boolean;
  /** El mural que enseña el orden */
  mural?: number;
  altar?: number;
  /** Cofre sellado de la bóveda */
  chest?: number;
  /** Runas: lado de la cuadrícula (3 o 4) y cómo empezaron (para reiniciar) */
  size?: number;
  init?: boolean[];
  /** Piedra que regresa el acertijo a como empezó */
  reset?: number;
  /** Estatuas encadenadas: girar una gira también la siguiente */
  link?: boolean;
  /** Braseros: cuánto dura encendido cada uno (ms) */
  burn?: number;
}
export const LEVER_COLS = ["rojo", "azul", "verde", "amarillo"] as const;
export const LEVER_NAME: Record<(typeof LEVER_COLS)[number], string> = { rojo: "roja", azul: "azul", verde: "verde", amarillo: "amarilla" };
/** Hacia dónde mira una estatua según cómo está girada (r = 0…3) */
export const STATUE_FACE: Array<[number, number]> = [
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 0],
];
/** ¿Esta estatua mira al altar? */
export const statueOk = (x: number, y: number, r: number, cx: number, cy: number): boolean => {
  const [fx, fy] = STATUE_FACE[((r % 4) + 4) % 4];
  return fx === Math.sign(cx - x) && fy === Math.sign(cy - y);
};
/** Runas: las placas que cambia pisar la i (ella y las de junto: arriba, abajo, a los lados) */
export function runeCross(i: number, size = 3): number[] {
  const x = i % size;
  const y = Math.floor(i / size);
  const out: number[] = [];
  for (const [dx, dy] of [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < size && ny < size) out.push(ny * size + nx);
  }
  return out;
}
/** Placas de runas: pisar una cambia ella y las de junto */
export function runeToggle(on: boolean[], i: number, size = 3): boolean[] {
  const out = [...on];
  for (const k of runeCross(i, size)) out[k] = !out[k];
  return out;
}
/** Estatuas encadenadas: la i gira ella y, si hay cadena, la siguiente (la última solo ella) */
/** Dónde sale el premio (escalera o cofre de la bóveda) */
export function puzzleSpot(pz: Pick<FloorPuzzle, "kind" | "cx" | "cy">): [number, number] {
  if (pz.kind === "palancas" || pz.kind === "braseros") return [pz.cx, pz.cy];
  if (pz.kind === "runas") return [pz.cx, pz.cy + 2];
  // Estatuas: detrás del altar (al frente lo tapaba y no se veía a dónde mirar)
  return [pz.cx - 1, pz.cy - 1];
}
export const statueChain = (i: number, count: number, link: boolean): number[] => (link && i < count - 1 ? [i, i + 1] : [i]);

export const FLOOR_W = 26;
export const FLOOR_D = 26;
const K = (x: number, y: number) => `${x},${y}`;

/** Tamaño del piso según cómo es */
const SIZE_OF = (kind: FloorKind) => (kind === "tesoro" ? [14, 14] : kind === "arena" ? [21, 21] : kind === "caverna" ? [30, 30] : [FLOOR_W, FLOOR_D]);

export function genFloor(n: number, seed: number, now: number, opts: { boss?: boolean; day?: number } = {}): GenFloor {
  const biome = biomeOf(n, opts.day);
  const B = BIOMES[biome];
  const tier = tierOf(n);
  for (let attempt = 0; ; attempt++) {
    const r = rng(seed * 31 + attempt * 7919 + n * 104729);
    const treasure = isTreasureFloor(n);
    const arena = !treasure && isBossFloor(n);
    const kind: FloorKind = treasure ? "tesoro" : arena ? "arena" : pickKind(n, r);
    const [W, D] = SIZE_OF(kind);
    // Cueva: autómata celular (paredes alrededor y huecos en medio)
    let open: boolean[][] = [];
    const openP = kind === "caverna" ? 0.7 : 0.58;
    for (let x = 0; x < W; x++) {
      open.push([]);
      for (let y = 0; y < D; y++) {
        const edge = x === 0 || y === 0 || x === W - 1 || y === D - 1;
        const c = (W - 1) / 2;
        open[x].push(
          !edge &&
            (treasure
              ? !(x < 2 || y < 2 || x > W - 3 || y > D - 3)
              : arena
                ? Math.hypot(x - c, y - c) <= 8.7 + r() * 0.8
                : kind === "galerias"
                  ? false
                  : r() < openP),
        );
      }
    }
    if (kind === "galerias") {
      // Cuartos unidos por túneles (como los dejaron los mineros)
      const rooms: Array<[number, number]> = [];
      const nr = 8 + Math.floor(r() * 3);
      for (let k = 0; k < nr; k++) {
        const rw = 4 + Math.floor(r() * 4);
        const rd = 4 + Math.floor(r() * 4);
        const x0 = 2 + Math.floor(r() * (W - rw - 4));
        const y0 = 2 + Math.floor(r() * (D - rd - 4));
        for (let x = x0; x < x0 + rw; x++) for (let y = y0; y < y0 + rd; y++) open[x][y] = true;
        const cx = x0 + Math.floor(rw / 2);
        const cy = y0 + Math.floor(rd / 2);
        if (rooms.length) {
          // el túnel va al cuarto más cercano de los que ya hay
          let [tx, ty] = rooms[0];
          for (const [ax, ay] of rooms) if (Math.abs(ax - cx) + Math.abs(ay - cy) < Math.abs(tx - cx) + Math.abs(ty - cy)) [tx, ty] = [ax, ay];
          const wide = r() < 0.3;
          let x = cx;
          let y = cy;
          const xf = r() < 0.5;
          const dig = () => {
            open[x][y] = true;
            if (wide && x + 1 < W - 1) open[x + 1][y] = true;
          };
          if (xf) {
            while (x !== tx) (x += Math.sign(tx - x)), dig();
            while (y !== ty) (y += Math.sign(ty - y)), dig();
          } else {
            while (y !== ty) (y += Math.sign(ty - y)), dig();
            while (x !== tx) (x += Math.sign(tx - x)), dig();
          }
        }
        rooms.push([cx, cy]);
      }
    }
    if (!treasure && !arena && kind !== "galerias")
      for (let it = 0; it < 4; it++) {
        const next = open.map((col) => [...col]);
        for (let x = 1; x < W - 1; x++)
          for (let y = 1; y < D - 1; y++) {
            let walls = 0;
            for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if ((dx || dy) && !open[x + dx][y + dy]) walls++;
            next[x][y] = walls < 5;
          }
        open = next;
      }
    // Lava: charcos que no se pisan
    const lava = new Set<string>();
    if (B.lava && !treasure && !arena) {
      const cx = 3 + Math.floor(r() * (W - 6));
      const cy = 3 + Math.floor(r() * (D - 6));
      const pools = (kind === "inundada" ? 6 : 2) + Math.floor(r() * 3);
      for (let p = 0; p < pools; p++) {
        const px = Math.max(2, Math.min(W - 3, cx + Math.floor((r() - 0.5) * W * 0.8)));
        const py = Math.max(2, Math.min(D - 3, cy + Math.floor((r() - 0.5) * D * 0.8)));
        const rad = 1 + r() * 1.6;
        for (let x = px - 2; x <= px + 2; x++) for (let y = py - 2; y <= py + 2; y++) if (open[x]?.[y] && Math.hypot(x - px, y - py) <= rad) lava.add(K(x, y));
      }
    }
    // Entrada: lo abierto más cerca de la esquina de atrás
    let entry: [number, number] | null = null;
    let best = Infinity;
    for (let x = 1; x < W - 1; x++)
      for (let y = 1; y < D - 1; y++) {
        if (!open[x][y] || lava.has(K(x, y))) continue;
        let free = 0;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (open[x + dx][y + dy] && !lava.has(K(x + dx, y + dy))) free++;
        if (free < 8) continue;
        const d = x + y + (treasure ? Math.abs(x - y) * 3 : 0);
        if (d < best) (best = d), (entry = [x, y]);
      }
    if (!entry) continue;
    // Solo lo que se alcanza desde la entrada
    const reach = new Set<string>([K(entry[0], entry[1])]);
    const q: Array<[number, number]> = [entry];
    while (q.length) {
      const [x, y] = q.shift()!;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx;
        const ny = y + dy;
        const k = K(nx, ny);
        if (reach.has(k) || !open[nx]?.[ny] || lava.has(k)) continue;
        reach.add(k);
        q.push([nx, ny]);
      }
    }
    if (!treasure && !arena && reach.size < (kind === "galerias" ? 130 : 200) && attempt < 30) continue;
    // Armado del cuarto
    const items: Placed[] = [];
    let uid = 1;
    const put = (id: string, x: number, y: number, rr: Rot = 0, on?: boolean) => {
      const p: Placed = { uid: uid++, id, x, y, r: rr, ...(on ? { on } : {}) };
      items.push(p);
      return p;
    };
    const used = new Set<string>();
    const [ex, ey] = entry;
    put("mn_up", ex, ey);
    used.add(K(ex, ey));
    // Donde aparece quien llega: junto a la escalera
    const door = { x: ex + 1, y: ey + 1 };
    const safe = new Set<string>();
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) safe.add(K(ex + dx, ey + dy));
    if (isElevatorFloor(n)) {
      put("mn_elevator", ex + 1, ey - 1, 0, true);
      used.add(K(ex + 1, ey - 1));
    }
    const tiles: Record<string, string> = {};
    const noWalk: string[] = [];
    for (let x = 0; x < W; x++)
      for (let y = 0; y < D; y++) {
        const k = K(x, y);
        if (!reach.has(k)) {
          tiles[k] = B.wall;
          noWalk.push(k);
        } else if (r() < 0.22) tiles[k] = B.floor2;
      }
    // Charcos de lava que tocan lo caminable (los demás quedan dentro de la pared)
    for (const k of lava) {
      const [x, y] = k.split(",").map(Number);
      let touches = false;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        if (reach.has(K(x + dx, y + dy))) touches = true;
      if (touches) tiles[k] = "floor_lava";
    }
    // Estanques (que no corten el paso) y manchas de musgo, pasto, escarcha o ceniza
    const ponds = new Set<string>();
    const pondAt: Array<[number, number]> = [];
    if (!treasure && !arena) {
      const reachOk = (blocked: Set<string>, extra: Set<string>): boolean => {
        const seen = new Set<string>([K(ex, ey)]);
        const qq: Array<[number, number]> = [[ex, ey]];
        while (qq.length) {
          const [x, y] = qq.pop()!;
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            const k = K(x + dx, y + dy);
            if (seen.has(k) || !reach.has(k) || blocked.has(k) || extra.has(k)) continue;
            seen.add(k);
            qq.push([x + dx, y + dy]);
          }
        }
        return seen.size === reach.size - blocked.size - extra.size;
      };
      const reachList = [...reach].map((k) => k.split(",").map(Number) as [number, number]);
      const pondId = B.pond;
      const nPonds = pondId ? (kind === "inundada" ? 5 + Math.floor(r() * 3) : kind === "galerias" ? Math.floor(r() * 1.5) : 1 + Math.floor(r() * 2.6)) : 0;
      for (let p = 0, tries = 0; p < nPonds && tries < 30; tries++) {
        const [cx, cy] = reachList[Math.floor(r() * reachList.length)];
        if (Math.max(Math.abs(cx - ex), Math.abs(cy - ey)) < 5) continue;
        const rx = 1.1 + r() * 1.6;
        const ry = 1.1 + r() * 1.6;
        const cand = new Set<string>();
        for (let x = Math.floor(cx - rx); x <= cx + rx; x++)
          for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
            const k = K(x, y);
            if (reach.has(k) && !safe.has(k) && !ponds.has(k) && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) cand.add(k);
          }
        if (cand.size < 3 || !reachOk(ponds, cand)) continue;
        for (const k of cand) ponds.add(k);
        pondAt.push([cx, cy]);
        p++;
      }
      for (const k of ponds) {
        tiles[k] = pondId;
        noWalk.push(k);
        reach.delete(k);
      }
      // Manchas (las del pasto y el musgo se juntan cerca del agua)
      const patch = B.patch;
      const nPatch = 3 + Math.floor(r() * 3);
      for (let p = 0; p < nPatch; p++) {
        const near = pondAt.length && r() < 0.6 ? pondAt[Math.floor(r() * pondAt.length)] : reachList[Math.floor(r() * reachList.length)];
        const cx = near[0] + Math.round((r() - 0.5) * 4);
        const cy = near[1] + Math.round((r() - 0.5) * 4);
        const rx = 1.4 + r() * 2;
        const ry = 1.4 + r() * 2;
        const id = patch[Math.floor(r() * patch.length)];
        for (let x = Math.floor(cx - rx); x <= cx + rx; x++)
          for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
            const k = K(x, y);
            if (reach.has(k) && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 + (r() - 0.5) * 0.5) tiles[k] = id;
          }
      }
    }
    const rocks = new Map<number, FloorRock>();
    const freeTiles: Array<[number, number]> = [];
    for (const k of reach) {
      const [x, y] = k.split(",").map(Number);
      if (!used.has(k) && !safe.has(k)) freeTiles.push([x, y]);
    }
    // Mezclar (con la semilla)
    for (let i = freeTiles.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [freeTiles[i], freeTiles[j]] = [freeTiles[j], freeTiles[i]];
    }
    // El mercader errante: cerca de la entrada, con su puesto enfrente
    if (isMerchantFloor(n) && !arena && !treasure) {
      const free = new Set(freeTiles.map(([x, y]) => K(x, y)));
      const spot = freeTiles.find(([x, y]) => {
        const d = Math.max(Math.abs(x - ex), Math.abs(y - ey));
        return d >= 3 && d <= 4 && free.has(K(x, y + 1)) && free.has(K(x + 1, y)) && free.has(K(x - 1, y + 1));
      });
      if (spot) {
        const [mx, my] = spot;
        put("mn_merchant", mx, my, 0, true);
        put("mn_merch_rug", mx, my + 1);
        for (const k of [K(mx, my), K(mx, my + 1), K(mx + 1, my), K(mx - 1, my + 1)]) used.add(k);
        for (let i = freeTiles.length - 1; i >= 0; i--) {
          const k = K(freeTiles[i][0], freeTiles[i][1]);
          if (k === K(mx, my) || k === K(mx, my + 1) || k === K(mx + 1, my) || k === K(mx - 1, my + 1)) freeTiles.splice(i, 1);
        }
      }
    }
    const infested = !treasure && !arena && !isElevatorFloor(n) && n > 2 && r() < 0.08;
    const dark = !treasure && !arena && r() < (kind === "galerias" ? 0.3 : 0.12);
    const mons: MonState[] = [];
    let nextMon = 1;
    let bossId = 0;
    let ladder = treasure;
    // Sala del acertijo: un claro de 5×5 lejos de la entrada
    let puzzle: FloorPuzzle | undefined;
    if (kind === "acertijo") {
      let center: [number, number] | null = null;
      for (const [x, y] of freeTiles) {
        if (Math.max(Math.abs(x - ex), Math.abs(y - ey)) < 7) continue;
        let ok = true;
        for (let dx = -2; dx <= 2 && ok; dx++) for (let dy = -2; dy <= 2 && ok; dy++) if (!reach.has(K(x + dx, y + dy)) || safe.has(K(x + dx, y + dy))) ok = false;
        if (ok) {
          center = [x, y];
          break;
        }
      }
      if (center) {
        const [cx, cy] = center;
        const area = new Set<string>();
        for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) area.add(K(cx + dx, cy + dy));
        for (let i = freeTiles.length - 1; i >= 0; i--) if (area.has(K(freeTiles[i][0], freeTiles[i][1]))) freeTiles.splice(i, 1);
        for (const k of area) {
          used.add(k);
          tiles[k] = "floor_ruins";
        }
        const pk: PuzzleKind = PUZZLE_KINDS[Math.floor(r() * PUZZLE_KINDS.length)];
        const prize = r() < 0.5 ? "puerta" : "boveda";
        puzzle = { kind: pk, prize, cx, cy, uids: [] };
        if (pk === "palancas") {
          // Simón dice: el mural enseña el orden; más largo y al revés en lo hondo
          puzzle.mural = put("mn_mural", cx, cy - 2).uid;
          const xs = [cx - 2, cx - 1, cx + 1, cx + 2];
          LEVER_COLS.forEach((c, i) => puzzle!.uids.push(put(`mn_lever_${c}`, xs[i], cy + 1).uid));
          const len = 4 + (n >= 25 ? 1 : 0) + (n >= 50 ? 1 : 0) + (n >= 90 ? 1 : 0);
          puzzle.seq = Array.from({ length: len }, () => Math.floor(r() * 4));
          // Sin repetir el mismo color tres veces seguidas
          for (let i = 2; i < len; i++) if (puzzle.seq[i] === puzzle.seq[i - 1] && puzzle.seq[i] === puzzle.seq[i - 2]) puzzle.seq[i] = (puzzle.seq[i] + 1) % 4;
          puzzle.rev = n >= 60;
        } else if (pk === "runas") {
          // Todas prendidas y luego se «desordenan» pisando algunas (siempre tiene solución)
          const size = n >= 35 ? 4 : 3;
          puzzle.size = size;
          const cells = size * size;
          let on = Array.from({ length: cells }, () => true);
          const presses = (size === 3 ? 3 : 4) + Math.floor(r() * 3) + (n >= 70 ? 2 : 0);
          const used2 = new Set<number>();
          for (let k = 0; k < presses; k++) {
            let i = Math.floor(r() * cells);
            for (let t = 0; t < 8 && used2.has(i); t++) i = Math.floor(r() * cells);
            used2.add(i);
            on = runeToggle(on, i, size);
          }
          if (on.every(Boolean)) on = runeToggle(on, Math.floor(cells / 2), size);
          puzzle.init = on;
          const ox = cx - (size === 3 ? 1 : 2);
          const oy = cy - (size === 3 ? 1 : 2);
          for (let i = 0; i < cells; i++) puzzle.uids.push(put("mn_plate", ox + (i % size), oy + Math.floor(i / size), 0, on[i]).uid);
          puzzle.reset = put("mn_pz_reset", cx + 2, cy + 2).uid;
        } else if (pk === "estatuas") {
          puzzle.altar = put("mn_altar", cx, cy).uid;
          const spots: Array<[number, number]> = [
            [cx - 2, cy],
            [cx, cy - 2],
            [cx + 2, cy],
            [cx, cy + 2],
          ];
          puzzle.link = n >= 30;
          let rs = spots.map(() => Math.floor(r() * 4));
          // Que por lo menos tres estén mal (si no, es muy fácil)
          for (let t = 0; t < 20 && spots.filter(([x, y], i) => statueOk(x, y, rs[i], cx, cy)).length > 1; t++) rs = spots.map(() => Math.floor(r() * 4));
          spots.forEach(([x, y], i) => puzzle!.uids.push(put("mn_pstatue", x, y, rs[i] as Rot).uid));
        } else {
          // Braseros: hay que tenerlos todos encendidos a la vez antes de que se apaguen
          const spots: Array<[number, number]> = [
            [cx - 2, cy - 2],
            [cx + 2, cy + 2],
            [cx + 2, cy - 2],
            [cx - 2, cy + 2],
            [cx, cy - 2],
            [cx, cy + 2],
          ];
          const count = 4 + (n >= 40 ? 1 : 0) + (n >= 80 ? 1 : 0);
          puzzle.burn = Math.max(6500, 2600 + count * 1650 - Math.min(2200, n * 18));
          for (let i = 0; i < count; i++) puzzle.uids.push(put("mn_pz_fire", spots[i][0], spots[i][1]).uid);
        }
        if (prize === "boveda") {
          const [bx, by] = puzzleSpot(puzzle);
          const rar = rollChestRarity(n, r, 0, 1.2);
          puzzle.chest = put(`mn_chest_${CHEST_RARITIES[Math.max(2, CHEST_RARITIES.indexOf(rar))]}`, bx, by, 0).uid;
        } else ladder = true;
      }
    }
    const mimics: Array<[number, ChestRarity]> = [];
    const pillars: number[] = [];
    const info = bossOf(n, opts.day);
    if (arena) {
      // Arena redonda: columnas en círculo (sirven para que el jefe se estrelle)
      const c = Math.floor(W / 2);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
        const x = Math.round(c + Math.cos(a) * 5.2);
        const y = Math.round(c + Math.sin(a) * 5.2);
        if (safe.has(K(x, y)) || !reach.has(K(x, y))) continue;
        pillars.push(put(info.pillar, x, y).uid);
      }
      // Antorchas y cristales en la orilla
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        const x = Math.round(c + Math.cos(a) * 8.2);
        const y = Math.round(c + Math.sin(a) * 8.2);
        if (!reach.has(K(x, y)) || safe.has(K(x, y))) continue;
        const id = k % 2 ? "mn_torch" : B.glow[0];
        put(id, x, y, 0, true);
      }
      if (opts.boss !== false) {
        const md = MON_BY_ID[info.id];
        const hp = bossHp(n, 1);
        bossId = nextMon++;
        mons.push({ id: bossId, k: md.id, lv: Math.min(MON_LV_MAX, n + 3), hp, max: hp, x: c, y: c, px: c, py: c, t0: now, ms: 0, nextAt: now + 2000, atkAt: 0 });
      } else {
        // Ya lo derrotaron hace poco: la escalera queda en medio
        if (n < MAX_FLOOR) put("mn_ladder", c, c);
        ladder = true;
      }
    } else if (treasure) {
      // Cofre en medio y escalera para seguir bajando
      const cx = Math.floor(W / 2);
      const cy = Math.floor(D / 2);
      put("mn_chest", cx, cy);
      if (n < MAX_FLOOR) put("mn_ladder", cx + 2, cy + 2);
      for (const [x, y] of [
        [2, D - 3],
        [W - 3, 2],
        [W - 3, D - 3],
      ])
        put("mn_torch", x, y, 0, true);
    } else {
      // Rocas
      const density = infested ? 0.12 : kind === "derrumbe" ? 0.7 : kind === "caverna" ? 0.2 : dark ? 0.3 : kind === "cristal" ? 0.36 : 0.4;
      const taken = new Set<string>();
      const kinds = rockTable(n, biome).map(([id, w]): [string, number] => [id, kind === "cristal" && (id === "mn_gem" || id.startsWith("mn_geode")) ? w * 5 : kind === "derrumbe" && id.startsWith("mn_ore") ? w * 1.6 : w]);
      for (const [x, y] of freeTiles) {
        if (r() > density) continue;
        const id = pickWeighted(kinds, r);
        const p = put(id, x, y, (Math.floor(r() * 2) * 1) as Rot);
        const rock: FloorRock = { uid: p.uid, id, hits: 0, hard: rockHard(id, n, id === B.rocks[0] || id === B.rocks[1]) };
        if (id === "mn_gem") rock.gem = GEMS[tier][Math.floor(r() * GEMS[tier].length)];
        rocks.set(p.uid, rock);
        taken.add(K(x, y));
      }
      // Barriles y cajas
      const nb = !B.crate ? 0 : 2 + Math.floor(r() * 3);
      for (let k = 0, placed = 0; k < freeTiles.length && placed < nb; k++) {
        const [x, y] = freeTiles[k];
        if (taken.has(K(x, y)) || r() > 0.05) continue;
        const id = B.crate;
        const p = put(id, x, y);
        rocks.set(p.uid, { uid: p.uid, id, hits: 0 });
        taken.add(K(x, y));
        placed++;
      }
      // Antorchas y adornos pegados a las paredes (iluminan)
      const deco = [...B.deco];
      if (kind === "galerias") deco.push("mn_support", "mn_support", "mn_cart");
      let nd = dark ? 2 : kind === "galerias" ? 10 : 7;
      for (const [x, y] of freeTiles) {
        if (nd <= 0) break;
        if (taken.has(K(x, y))) continue;
        let walls = 0;
        for (const [dx, dy] of [
          [-1, 0],
          [0, -1],
        ])
          if (!reach.has(K(x + dx, y + dy))) walls++;
        if (!walls || r() > 0.35) continue;
        const id = deco[Math.floor(r() * deco.length)];
        put(id, x, y, (id === "mn_support" ? Math.floor(r() * 2) : 0) as Rot, LIT_DECO.has(id));
        taken.add(K(x, y));
        nd--;
      }
      // Jardín de la cueva: hongos y cristales que brillan junto al agua y el musgo,
      // y matitas encima (se pisan). Lo que estorba no puede cerrar el paso.
      const blocked = new Set<string>();
      const passOk = (k: string): boolean => {
        const seen = new Set<string>([K(ex, ey)]);
        const qq: Array<[number, number]> = [[ex, ey]];
        while (qq.length) {
          const [x, y] = qq.pop()!;
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            const kk = K(x + dx, y + dy);
            if (seen.has(kk) || !reach.has(kk) || blocked.has(kk) || kk === k) continue;
            seen.add(kk);
            qq.push([x + dx, y + dy]);
          }
        }
        return seen.size === reach.size - blocked.size - 1;
      };
      const glow = B.glow;
      const tuft = B.tuft;
      let ng = kind === "cristal" ? 16 + Math.floor(r() * 6) : dark ? 2 : 5 + Math.floor(r() * 4);
      let nt = tuft ? 10 + Math.floor(r() * 8) : 0;
      for (const [x, y] of freeTiles) {
        const k = K(x, y);
        if (taken.has(k)) continue;
        const t = tiles[k];
        let wet = false;
        for (const [dx, dy] of DIRS8) if (ponds.has(K(x + dx, y + dy))) wet = true;
        const lush = !!t && t !== B.floor2 && t !== B.floor;
        if (ng > 0 && (wet || lush || kind === "cristal") && r() < (wet ? 0.3 : kind === "cristal" ? 0.16 : 0.12) && passOk(k)) {
          put(glow[Math.floor(r() * glow.length)], x, y, 0, true);
          taken.add(k);
          blocked.add(k);
          ng--;
        } else if (nt > 0 && lush && r() < 0.3) {
          put(tuft, x, y, Math.floor(r() * 4) as Rot);
          taken.add(k);
          nt--;
        }
      }
      // A veces, un cofre (en las galerías y los derrumbes hay más; en los infestados, mejores)
      const chestP = infested ? 0.6 : kind === "galerias" ? 0.42 : kind === "derrumbe" ? 0.45 : kind === "cristal" ? 0.35 : 0.24;
      if (n >= 2 && r() < chestP) {
        let rar = rollChestRarity(n, r, 0, infested ? 0.6 : kind === "derrumbe" ? 0.2 : 0);
        // Desde el piso 8, a veces es un mímico disfrazado (se ve como un cofre normal de la zona)
        const mimic = n >= 8 && r() < 0.2;
        if (mimic) {
          const look: ChestRarity = tier === "tierra" ? "comun" : tier === "hielo" ? "raro" : "epico";
          // Al matarlo suelta algo mejor de lo que aparenta
          let prize = rollChestRarity(n, r, 0, 1);
          if (CHEST_RARITIES.indexOf(prize) <= CHEST_RARITIES.indexOf(look)) prize = CHEST_RARITIES[CHEST_RARITIES.indexOf(look) + 1];
          mimics.push([0, prize]);
          rar = look;
        }
        for (const [x, y] of freeTiles) {
          const k = K(x, y);
          if (taken.has(k) || Math.max(Math.abs(x - ex), Math.abs(y - ey)) < 5 || !passOk(k)) continue;
          const it = put(`mn_chest_${rar}`, x, y, Math.floor(r() * 4) as Rot);
          if (mimic) mimics[mimics.length - 1][0] = -it.uid;
          taken.add(k);
          blocked.add(k);
          break;
        }
        // (si no cupo en ningún lado, no hay mímico)
        if (mimic) {
          const last = mimics[mimics.length - 1];
          if (last[0] < 0) last[0] = -last[0];
          else mimics.pop();
        }
      }
      // Gran caverna: columnas de roca que sostienen el techo
      if (kind === "caverna") {
        let np = 7 + Math.floor(r() * 4);
        for (const [x, y] of freeTiles) {
          if (np <= 0) break;
          const k = K(x, y);
          if (taken.has(k) || r() > 0.08) continue;
          let near = false;
          for (const id of pillars) {
            const it = items.find((i) => i.uid === id)!;
            if (Math.max(Math.abs(it.x - x), Math.abs(it.y - y)) < 4) near = true;
          }
          if (near || !passOk(k)) continue;
          pillars.push(put(info.pillar, x, y).uid);
          taken.add(k);
          blocked.add(k);
          np--;
        }
      }
      // Monstruos lejos de la entrada
      const pool = B.mons.filter(([id]) => MON_BY_ID[id]).map(([id, w]) => ({ id, weight: w }));
      let count = infested ? 16 + Math.floor(n / 10) : Math.min(14, 3 + Math.floor(n / 12) + Math.floor(r() * 3));
      if (kind === "derrumbe") count = Math.max(1, Math.round(count * 0.5));
      if (kind === "caverna") count = Math.min(16, count + 3);
      const far = freeTiles.filter(([x, y]) => Math.max(Math.abs(x - ex), Math.abs(y - ey)) >= 5);
      for (let k = 0; k < far.length && mons.length < count; k++) {
        const [x, y] = far[k];
        const def = pickWeighted(
          pool.map((m) => [m.id, m.weight] as [string, number]),
          r,
        );
        const md = MON_BY_ID[def];
        if (taken.has(K(x, y))) {
          // Los cangrejos se esconden donde iba una roca; los demás no caben ahí
          if (!md.disguise) continue;
          const it = items.find((i) => i.x === x && i.y === y);
          if (!it || !rocks.has(it.uid)) continue;
          rocks.delete(it.uid);
          items.splice(items.indexOf(it), 1);
        } else if (md.disguise && r() < 0.5) continue;
        taken.add(K(x, y));
        const lv = monLevel(n, r, infested ? 2 : 0);
        const hp = monHpAt(md, lv);
        mons.push({ id: nextMon++, k: md.id, lv, hp, max: hp, x, y, px: x, py: y, t0: now, ms: 0, nextAt: now + 1500 + Math.floor(r() * 1500), atkAt: 0, ...(md.disguise ? { dis: true } : {}) });
      }
    }
    const room: Room = {
      owner: mineFloorId(n),
      ownerName: "Zedria Online",
      name: `⛏️ Mina · piso ${n}`,
      floor: B.floor,
      wall: "wall_harbor",
      locked: false,
      items,
      w: W,
      d: D,
      zone: "mina",
      tiles,
      noWalk,
      door,
      cave: biome,
      nextUid: uid,
      ...(dark ? { dark: true } : {}),
    };
    return { room, rocks, mons, infested, dark, ladder, kind, boss: bossId, pillars, mimics, ...(puzzle ? { puzzle } : {}) };
  }
}

const DIRS8: Array<[number, number]> = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

function pickWeighted(list: Array<[string, number]>, r: () => number): string {
  const total = list.reduce((s, [, w]) => s + w, 0);
  let x = r() * total;
  for (const [id, w] of list) {
    x -= w;
    if (x <= 0) return id;
  }
  return list[list.length - 1][0];
}

/** Adornos que se prenden (alumbran) */
const LIT_DECO = new Set(["mn_torch", "mn_crystal", "mn_ember", "mn_mushroom", "mn_support", "mn_flower_glow", "mn_crystal_pink", "mn_glowcrystal_v", "mn_obelisk", "mn_brazier", "mn_shroom_giant", "mn_shroom_giant2", "mn_cactus"]);

/** Qué rocas salen en cada piso (y qué tanto) */
function rockTable(n: number, biome: Biome): Array<[string, number]> {
  const b = tierOf(n);
  const out: Array<[string, number]> = [];
  const plain = BIOMES[biome].rocks;
  out.push([plain[0], 40], [plain[1], 38]);
  out.push(["mn_ore_carbon", 4]);
  out.push(["mn_ore_cobre", b === "tierra" ? 10 : b === "hielo" ? 3 : 0.5]);
  out.push(["mn_ore_hierro", b === "tierra" ? (n >= 20 ? 3 : 0.4) : b === "hielo" ? 10 : 4]);
  out.push(["mn_ore_oro", b === "lava" ? 9 : b === "hielo" && n >= 60 ? 2 : 0]);
  out.push(["mn_ore_iridio", n >= 100 ? 1.2 : n >= 60 ? 0.25 : 0]);
  out.push(["mn_gem", 2.5]);
  out.push([b === "tierra" ? "mn_geode_t" : b === "hielo" ? "mn_geode_h" : "mn_geode_l", 4]);
  if (n >= 90) out.push(["mn_mystic", 0.4]);
  return out.filter(([, w]) => w > 0);
}

/** Lo que suelta una roca al romperse */
export function rockDrops(rock: FloorRock, n: number, m: MineProfile, r: () => number): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (id: string, k = 1) => (out[id] = (out[id] ?? 0) + k);
  const lv = levelOf(m.mxp);
  const luck = luckOf(m);
  // Nivel 5 de minería: +1 mineral por veta; y con suerte, a veces el doble
  const ore = (id: string, a: number, b: number) => {
    let k = a + Math.floor(r() * (b - a + 1)) + (lv >= 5 ? 1 : 0);
    if (r() < 0.04 * lv + luck * 0.2) k *= 2;
    add(id, k);
  };
  switch (rock.id) {
    case "mn_ore_carbon":
      ore("carbon", 1, 2);
      break;
    case "mn_ore_cobre":
      ore("cobre", 1, 3);
      break;
    case "mn_ore_hierro":
      ore("hierro", 1, 3);
      break;
    case "mn_ore_oro":
      ore("oro", 1, 3);
      break;
    case "mn_ore_iridio":
      ore("iridio", 1, 2);
      break;
    case "mn_gem":
      add(rock.gem ?? "amatista");
      break;
    case "mn_geode_t":
      add("geoda");
      break;
    case "mn_geode_h":
      add("geoda_helada");
      break;
    case "mn_geode_l":
      add("geoda_magma");
      break;
    case "mn_mystic":
      add("iridio", 1 + Math.floor(r() * 3));
      add(["diamante", "esmeralda", "rubi", "jade"][Math.floor(r() * 4)]);
      if (r() < 0.25 + luck * 0.2) add("prisma");
      break;
    case "mn_barrel":
    case "mn_crate": {
      const x = r();
      if (x < 0.25) add("carbon", 1 + Math.floor(r() * 2));
      else if (x < 0.4) add("pan");
      else if (x < 0.5) add(tierOf(n) === "tierra" ? "cobre" : "hierro", 2 + Math.floor(r() * 4));
      else if (x < 0.56) add("sopa");
      else if (x < 0.6) add("geoda");
      break;
    }
    default: {
      // Piedra común: piedra, a veces carbón, y muy de vez en cuando una geoda u omnigeoda
      add("piedra");
      if (r() < 0.05 + lv * 0.005) add("carbon");
      if (r() < 0.012 + luck * 0.02) add(n >= 40 ? "omnigeoda" : "geoda");
    }
  }
  return out;
}

/** Al romper una roca: ¿aparece la escalera? (más fácil mientras menos rocas quedan) */
export function ladderChance(rocksLeft: number, m: MineProfile, monstersLeft: number): number {
  return 0.035 + 1 / Math.max(1, rocksLeft) + luckOf(m) * 0.03 + (monstersLeft === 0 ? 0.04 : 0);
}

/** Lo que trae una geoda al abrirla */
export function geodeOpen(id: string, r: () => number): { item: string; n: number } {
  const res = (): { item: string; n: number } => {
    const x = r();
    if (x < 0.3) return { item: "carbon", n: 1 + Math.floor(r() * 3) };
    if (x < 0.55) return { item: id === "geoda" ? "cobre" : id === "geoda_helada" ? "hierro" : "oro", n: 3 + Math.floor(r() * 6) };
    if (x < 0.7) return { item: id === "geoda_magma" ? "oro" : "hierro", n: 2 + Math.floor(r() * 4) };
    return { item: "piedra", n: 3 + Math.floor(r() * 8) };
  };
  const pick = (list: string[]) => ({ item: list[Math.floor(r() * list.length)], n: 1 });
  const T = ["cuarzo", "cuarzo", "calcita", "alabastro", "malaquita", "jaspe", "pirita"];
  const H = ["cuarzo_helado", "cuarzo_helado", "celestina", "opalo", "piedra_luna", "aerinita", "cristal_glaciar"];
  const L = ["obsidiana", "cuarzo_fuego", "cuarzo_fuego", "basalto", "magmatita", "granate", "neptunita"];
  if (id === "omnigeoda") {
    const x = r();
    if (x < 0.01) return { item: "prisma", n: 1 };
    if (x < 0.06) return pick(["estrella", "fosil"]);
    if (x < 0.25) return res();
    return pick([...T, ...H, ...L]);
  }
  if (r() < 0.45) return res();
  return pick(id === "geoda" ? T : id === "geoda_helada" ? H : L);
}

/** Lo que suelta un monstruo */
export function monDrops(md: MonDef, m: MineProfile, r: () => number): Record<string, number> {
  const out: Record<string, number> = {};
  const luck = luckOf(m);
  for (const [id, p, a, b] of md.drops) if (r() < p * (1 + luck)) out[id] = (out[id] ?? 0) + a + Math.floor(r() * (b - a + 1));
  return out;
}

/** Curación de la comida de la granja (lo que hay en el granero) */
export function farmHeal(sell: number, kind: string, q: number, id = ""): number {
  if (kind === "flower" || id === "lana") return 0;
  return Math.max(8, Math.min(160, Math.round((10 + sell * 0.3) * (1 + q * 0.2))));
}

// ════════════════════ golpes ════════════════════

/** Casillas que alcanza el arma mirando hacia «dir» (las 8 direcciones de DIRS) */
export function swingTiles(type: WeaponType, x: number, y: number, dir: number): Array<[number, number]> {
  const D: Array<[number, number]> = [
    [0, -1],
    [1, -1],
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
  ];
  if (type === "laud") return D.map(([dx, dy]) => [x + dx, y + dy] as [number, number]);
  if (type === "orbe") {
    const [dx, dy] = D[((dir % 8) + 8) % 8];
    const [lx, ly] = D[(((dir - 2) % 8) + 8) % 8];
    const o: Array<[number, number]> = [];
    for (let k = 1; k <= 2; k++) for (let s = -1; s <= 1; s++) o.push([x + dx * k + lx * s, y + dy * k + ly * s]);
    return o;
  }
  const spread = type === "daga" || type === "punos" ? [0] : type === "espada" || type === "hacha" || type === "martillo" ? [-1, 0, 1] : [-2, -1, 0, 1, 2];
  const out: Array<[number, number]> = spread.map((s) => {
    const [dx, dy] = D[(((dir + s) % 8) + 8) % 8];
    return [x + dx, y + dy];
  });
  // La daga llega un poquito más lejos (estocada)
  if (type === "daga") {
    const [dx, dy] = D[((dir % 8) + 8) % 8];
    out.push([x + dx * 2, y + dy * 2]);
  }
  return out;
}

/** Daño de un golpe (sin defensa) y si fue crítico */
/** Más daño según tu vida (juramentos «con poca vida» / «con la vida llena») */
export function hpDmgMult(m: MineProfile): number {
  const md = modsOf(m);
  if (!md.low && !md.full) return 1;
  const r = m.hp / Math.max(1, maxHp(m));
  return Math.max(0.2, 1 + (r < 0.5 ? md.low ?? 0 : 0) + (r >= 0.9 ? md.full ?? 0 : 0));
}
/** Cuánto multiplica un crítico */
export const critMult = (m: MineProfile, base: number): number => Math.max(1.2, base + (modsOf(m).crd ?? 0));
export function rollDamage(w: WeaponDef, m: MineProfile, r: () => number): { dmg: number; crit: boolean } {
  const base = w.min + r() * (w.max - w.min);
  const crit = r() < critOf(w, m);
  const dmg = Math.round(base * Math.max(0.2, w.magic ? magicMult(m) : attackMult(m)) * forgeMult(m, w.id) * hpDmgMult(m) * (crit ? critMult(m, w.type === "daga" ? 3 : 2.5) : 1));
  return { dmg, crit };
}

// ════════════════════ taller: recetas que juntan la mina y la granja ════════════════════

/** Ingrediente: algo de la mochila (id) o de tu granero («granero:<id>», de cualquier calidad) */
export interface Recipe {
  id: string;
  out: string;
  n: number;
  need: Record<string, number>;
  /** De qué se trata (para agrupar) */
  group: "pocion" | "comida" | "gema" | "equipo";
}
export const RECIPES: Recipe[] = [
  { id: "r_pocion", out: "pocion", n: 1, need: { baba: 3, "granero:fresa": 2 }, group: "pocion" },
  { id: "r_tonico", out: "tonico", n: 1, need: { carne_bicho: 2, "granero:miel": 1 }, group: "pocion" },
  { id: "r_elixir", out: "elixir", n: 1, need: { ectoplasma: 2, "granero:uva": 2, "granero:miel": 1 }, group: "pocion" },
  { id: "r_cafe", out: "cafe", n: 2, need: { "granero:frijol": 2, "granero:leche": 1 }, group: "comida" },
  { id: "r_sopa", out: "sopa", n: 2, need: { "granero:hongo": 3, "granero:leche": 1 }, group: "comida" },
  { id: "r_carne", out: "carne", n: 1, need: { carne_bicho: 3, "granero:chile": 1 }, group: "comida" },
  { id: "r_estofado", out: "estofado", n: 2, need: { carne_bicho: 2, "granero:papa": 2, "granero:cebolla": 1 }, group: "comida" },
  { id: "r_jade", out: "jade", n: 1, need: { raiz: 4, "granero:lechuga": 2, cuarzo: 1 }, group: "gema" },
  { id: "r_rubi", out: "rubi", n: 1, need: { "granero:granada": 3, jaspe: 1 }, group: "gema" },
  { id: "r_esmeralda", out: "esmeralda", n: 1, need: { malaquita: 2, "granero:cempasuchil": 2 }, group: "gema" },
  { id: "r_diamante", out: "diamante", n: 1, need: { rubi: 1, esmeralda: 1, aguamarina: 1 }, group: "gema" },
  { id: "r_prisma", out: "prisma", n: 1, need: { diamante: 2, amatista: 2, topacio: 2, "granero:cristal": 1 }, group: "gema" },  // Con el botín de las tierras salvajes
  { id: "r_pocion_ambar", out: "elixir", n: 1, need: { ambar: 1, pelaje: 2, "granero:miel": 1 }, group: "pocion" },
  { id: "r_tonico_seda", out: "tonico", n: 2, need: { seda: 1, esencia_pantano: 1 }, group: "pocion" },
  { id: "r_topacio", out: "topacio", n: 1, need: { arena_estelar: 2, escarabajo: 1 }, group: "gema" },
  { id: "r_aguamarina", out: "aguamarina", n: 1, need: { nucleo_escarcha: 1, pluma: 2 }, group: "gema" },
  // Equipo salvaje (sale con rareza al azar; si ya lo tenías y sale mejor, sube)
  { id: "r_botas_pelaje", out: "botas_pelaje", n: 1, need: { pelaje: 8, barra_cobre: 3 }, group: "equipo" },
  { id: "r_anillo_ambar", out: "anillo_ambar", n: 1, need: { ambar: 6, pelaje: 4, barra_hierro: 2 }, group: "equipo" },
  { id: "r_botas_pantano", out: "botas_pantano", n: 1, need: { esencia_pantano: 6, seda: 4, barra_hierro: 4 }, group: "equipo" },
  { id: "r_anillo_seda", out: "anillo_seda", n: 1, need: { seda: 8, esencia_pantano: 3, barra_oro: 2 }, group: "equipo" },
  { id: "r_anillo_escarabajo", out: "anillo_escarabajo", n: 1, need: { escarabajo: 5, arena_estelar: 4, barra_oro: 4 }, group: "equipo" },
  { id: "r_botas_arena", out: "botas_arena", n: 1, need: { arena_estelar: 8, aguijon: 4, barra_oro: 5 }, group: "equipo" },
  { id: "r_anillo_ventisca", out: "anillo_ventisca", n: 1, need: { nucleo_escarcha: 5, pluma: 4, barra_iridio: 2 }, group: "equipo" },
  { id: "r_botas_ventisca", out: "botas_ventisca", n: 1, need: { pluma: 10, nucleo_escarcha: 3, barra_iridio: 3 }, group: "equipo" },
  { id: "r_anillo_perla", out: "anillo_perla", n: 1, need: { perla: 6, madera_naufragio: 3, barra_oro: 3 }, group: "equipo" },
  { id: "r_botas_marea", out: "botas_marea", n: 1, need: { madera_naufragio: 8, perla: 3, barra_hierro: 4 }, group: "equipo" },
  { id: "r_anillo_reliquia", out: "anillo_reliquia", n: 1, need: { reliquia: 6, chatarra: 4, barra_oro: 4 }, group: "equipo" },
];
export const RECIPE_BY_ID: Record<string, Recipe> = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
/** Lo del granero que piden las recetas (para decirle al cliente cuánto tienes) */
export const RECIPE_BARN: string[] = [...new Set(RECIPES.flatMap((r) => Object.keys(r.need).filter((k) => k.startsWith("granero:")).map((k) => k.slice(8))))];

/**
 * Mejorar la rareza de una pieza de equipo (de una en una, hasta legendaria):
 * cada escalón pide el botín de una tierra salvaje más difícil, y Rupias.
 */
export const UPQ_COST: Array<{ need: Record<string, number>; coins: number }> = [
  { need: { ambar: 5, pelaje: 5 }, coins: 500 },
  { need: { esencia_pantano: 6, seda: 3, ambar: 3 }, coins: 1500 },
  { need: { arena_estelar: 6, escarabajo: 3, esencia_pantano: 3 }, coins: 4000 },
  { need: { nucleo_escarcha: 4, pluma: 5, arena_estelar: 4, prisma: 1 }, coins: 10000 },
];

// ════════════════════ tierras salvajes ════════════════════

/** Un monstruo de las tierras salvajes: qué tan seguido sale y lo que suelta además del suyo */
export interface WildMon {
  k: string;
  w: number;
  drops: Array<[string, number, number, number]>;
  /** Experiencia base (para los que no la traen, como el lobo) */
  xp?: number;
  /** Qué tan fuerte comparado con su especie a ese nivel (los de los biomas hondos se aflojan) */
  pow?: number;
}
export interface WildZone {
  /** Número de «piso» interno (los monstruos de afuera usan el mismo sistema que la mina) */
  n: number;
  name: string;
  lv: [number, number];
  /** Cuántos andan a la vez */
  count: number;
  mons: WildMon[];
  /** Lo que se puede sacar ahí (para la ficha de la zona) */
  loot: string[];
}
export const WILD: Record<string, WildZone> = {
  "@bosque": {
    n: 9001,
    name: "Bosque",
    lv: [1, 6],
    count: 9,
    mons: [
      { k: "slime_verde", w: 5, drops: [["pelaje", 0.05, 1, 1]] },
      { k: "bicho", w: 4, drops: [["pelaje", 0.08, 1, 1]] },
      { k: "lobo", w: 2, xp: 6, pow: 0.3, drops: [["pelaje", 0.5, 1, 2], ["carne_bicho", 0.4, 1, 1]] },
    ],
    loot: ["pelaje", "baba", "carne_bicho"],
  },
  "@llanuras": {
    n: 9002,
    name: "Llanuras de Ámbar",
    lv: [4, 14],
    count: 24,
    mons: [
      { k: "slime_verde", w: 3, drops: [["ambar", 0.06, 1, 1]] },
      { k: "lobo", w: 5, xp: 8, pow: 0.4, drops: [["pelaje", 0.6, 1, 2], ["ambar", 0.08, 1, 1]] },
      { k: "mandragora", w: 3, pow: 0.7, drops: [["ambar", 0.18, 1, 1], ["pelaje", 0.1, 1, 1]] },
      { k: "lagarto", w: 2, pow: 0.7, drops: [["ambar", 0.25, 1, 2], ["escama", 0.3, 1, 1]] },
    ],
    loot: ["pelaje", "ambar", "raiz", "escama"],
  },
  "@pantano": {
    n: 9003,
    name: "Pantano Brumoso",
    lv: [14, 28],
    count: 24,
    mons: [
      { k: "slime_toxico", w: 4, pow: 0.5, drops: [["esencia_pantano", 0.15, 1, 1]] },
      { k: "sapo", w: 3, pow: 0.5, drops: [["esencia_pantano", 0.3, 1, 1]] },
      { k: "lodoso", w: 2, pow: 0.5, drops: [["esencia_pantano", 0.45, 1, 2]] },
      { k: "libelula", w: 3, pow: 0.5, drops: [["seda", 0.5, 1, 2]] },
      { k: "hongo", w: 2, pow: 0.5, drops: [["seda", 0.1, 1, 1], ["esencia_pantano", 0.15, 1, 1]] },
    ],
    loot: ["esencia_pantano", "seda", "espora", "baba"],
  },
  "@desierto": {
    n: 9004,
    name: "Desierto de Sahrim",
    lv: [28, 45],
    count: 24,
    mons: [
      { k: "slime_arena", w: 4, pow: 0.65, drops: [["arena_estelar", 0.15, 1, 1]] },
      { k: "escorpion", w: 4, pow: 0.65, drops: [["aguijon", 0.3, 1, 1], ["escarabajo", 0.08, 1, 1]] },
      { k: "momia", w: 3, pow: 0.65, drops: [["arena_estelar", 0.35, 1, 2], ["escarabajo", 0.1, 1, 1]] },
      { k: "gusano", w: 2, pow: 0.65, drops: [["escarabajo", 0.35, 1, 1], ["arena_estelar", 0.25, 1, 1]] },
    ],
    loot: ["arena_estelar", "escarabajo", "aguijon", "topacio"],
  },
  "@picos": {
    n: 9005,
    name: "Picos Helados",
    lv: [45, 65],
    count: 24,
    mons: [
      { k: "slime_azul", w: 4, drops: [["pluma", 0.12, 1, 1]] },
      { k: "murcielago_hielo", w: 4, drops: [["pluma", 0.45, 1, 2]] },
      { k: "zombie_hielo", w: 3, drops: [["nucleo_escarcha", 0.12, 1, 1]] },
      { k: "golem_cuarzo", w: 2, drops: [["nucleo_escarcha", 0.3, 1, 1], ["cuarzo", 0.3, 1, 1]] },
      { k: "espiritu_cristal", w: 2, drops: [["nucleo_escarcha", 0.2, 1, 1], ["pluma", 0.15, 1, 1]] },
    ],
    loot: ["pluma", "nucleo_escarcha", "cuarzo", "aguamarina"],
  },
  "@ruinas": {
    n: 9006,
    name: "Ruinas",
    lv: [20, 40],
    count: 10,
    mons: [
      { k: "armadura", w: 3, pow: 0.55, drops: [["reliquia", 0.3, 1, 1]] },
      { k: "gargola", w: 3, pow: 0.55, drops: [["reliquia", 0.2, 1, 1], ["cuarzo", 0.1, 1, 1]] },
      { k: "esqueleto", w: 4, drops: [["reliquia", 0.12, 1, 1]] },
    ],
    loot: ["reliquia", "chatarra", "hueso"],
  },
};
Object.assign(WILD, {
  "@colinas": {
    n: 9007,
    name: "Colinas del Ocaso",
    lv: [8, 18],
    count: 18,
    mons: [
      { k: "lobo", w: 4, xp: 8, pow: 0.45, drops: [["pelaje", 0.6, 1, 2], ["ambar", 0.1, 1, 1]] },
      { k: "bicho", w: 3, drops: [["pelaje", 0.1, 1, 1]] },
      { k: "slime_verde", w: 3, drops: [["ambar", 0.06, 1, 1]] },
      { k: "mandragora", w: 3, pow: 0.75, drops: [["ambar", 0.2, 1, 1]] },
      { k: "lagarto", w: 2, pow: 0.75, drops: [["ambar", 0.25, 1, 2], ["escama", 0.3, 1, 1]] },
      { k: "murcielago", w: 2, drops: [["ambar", 0.08, 1, 1]] },
    ],
    loot: ["pelaje", "ambar", "escama"],
  },
  "@costa": {
    n: 9008,
    name: "Costa de los Naufragios",
    lv: [22, 36],
    count: 18,
    mons: [
      { k: "cangrejo", w: 5, drops: [["perla", 0.2, 1, 1], ["madera_naufragio", 0.15, 1, 1]] },
      { k: "murcielago", w: 3, drops: [["madera_naufragio", 0.1, 1, 1]] },
      { k: "fantasma", w: 3, pow: 1.3, drops: [["perla", 0.15, 1, 1], ["madera_naufragio", 0.25, 1, 1]] },
      { k: "esqueleto", w: 2, pow: 1.5, drops: [["madera_naufragio", 0.3, 1, 2]] },
      { k: "slime_azul", w: 3, pow: 1.2, drops: [["perla", 0.12, 1, 1]] },
    ],
    loot: ["perla", "madera_naufragio", "hueso"],
  },
  "@cripta": {
    n: 9010,
    name: "Cripta de Sahrim",
    lv: [40, 52],
    count: 12,
    mons: [
      { k: "momia", w: 4, pow: 0.8, drops: [["arena_estelar", 0.35, 1, 2], ["escarabajo", 0.15, 1, 1]] },
      { k: "escorpion", w: 3, pow: 0.8, drops: [["aguijon", 0.35, 1, 1]] },
      { k: "esqueleto", w: 3, pow: 1.1, drops: [["reliquia", 0.15, 1, 1]] },
      { k: "sombra", w: 2, pow: 0.8, drops: [["escarabajo", 0.2, 1, 1]] },
      { k: "gusano", w: 1, pow: 0.8, drops: [["escarabajo", 0.3, 1, 1]] },
    ],
    loot: ["arena_estelar", "escarabajo", "reliquia"],
  },
  "@gruta": {
    n: 9011,
    name: "Gruta de Cristal",
    lv: [58, 72],
    count: 12,
    mons: [
      { k: "slime_cristal", w: 4, drops: [["nucleo_escarcha", 0.1, 1, 1]] },
      { k: "golem_cuarzo", w: 2, drops: [["nucleo_escarcha", 0.3, 1, 1], ["cuarzo", 0.3, 1, 1]] },
      { k: "espiritu_cristal", w: 3, drops: [["nucleo_escarcha", 0.2, 1, 1], ["pluma", 0.15, 1, 1]] },
      { k: "murcielago_hielo", w: 3, drops: [["pluma", 0.4, 1, 2]] },
    ],
    loot: ["nucleo_escarcha", "pluma", "cuarzo"],
  },
  "@cueva_costa": {
    n: 9012,
    name: "Cueva del Contrabandista",
    lv: [30, 42],
    count: 12,
    mons: [
      { k: "cangrejo", w: 4, drops: [["perla", 0.3, 1, 1]] },
      { k: "murcielago", w: 3, drops: [["madera_naufragio", 0.15, 1, 1]] },
      { k: "fantasma", w: 3, pow: 1.2, drops: [["perla", 0.2, 1, 1], ["madera_naufragio", 0.2, 1, 1]] },
      { k: "esqueleto", w: 2, pow: 1.4, drops: [["madera_naufragio", 0.3, 1, 2]] },
    ],
    loot: ["perla", "madera_naufragio"],
  },
  "@tharn": {
    n: 9013,
    name: "Catacumbas de Tharn",
    lv: [32, 46],
    count: 12,
    mons: [
      { k: "armadura", w: 3, pow: 0.7, drops: [["reliquia", 0.35, 1, 1]] },
      { k: "gargola", w: 3, pow: 0.7, drops: [["reliquia", 0.25, 1, 1], ["cuarzo", 0.1, 1, 1]] },
      { k: "esqueleto", w: 3, pow: 1.2, drops: [["reliquia", 0.15, 1, 1]] },
      { k: "sombra", w: 2, pow: 0.75, drops: [["reliquia", 0.1, 1, 1]] },
      { k: "momia", w: 2, pow: 0.75, drops: [["arena_estelar", 0.2, 1, 1]] },
    ],
    loot: ["reliquia", "chatarra"],
  },
} satisfies Record<string, WildZone>);
export const WILD_BY_N: Record<number, string> = Object.fromEntries(Object.entries(WILD).map(([z, w]) => [w.n, z]));
export const isWild = (owner: string | null | undefined): boolean => !!owner && !!WILD[owner];
/** El «piso» de pelea de un cuarto: los de la mina o una tierra salvaje (0 = no se pelea) */
export const fightFloor = (owner: string | null | undefined): number => floorOf(owner) || (owner ? WILD[owner]?.n ?? 0 : 0);
