// Granja (segunda parte, más a lo Stardew Valley): animales y sus corrales,
// máquinas artesanales, árboles frutales, cultivos gigantes, hierba y piedras
// que salen solas, cosas silvestres para recolectar, materiales para fabricar,
// colecciones con premio, festivales de temporada, visitas y la mascota.
// Lo comparten el servidor (reglas) y la página (textos y dibujos).

import { DAY_CYCLE_MS } from "./fishing";
import {
  CROP_BY_ID,
  FARM_D,
  FARM_W,
  QUALITIES,
  SEASON_DAYS,
  coveredTiles,
  dayIndex,
  fixedItems,
  isBuildablePath,
  isPondTile,
  isRainy,
  isReady,
  ownedTile,
  plotAt,
  seasonDay,
  seasonOf,
  type FarmProfile,
  type Quality,
  type Season,
  type SizeOf,
} from "./farming";
import type { Placed } from "./model";

// ════════════════════ todo lo que puede haber en el granero ════════════════════

export type ThingKind = "veg" | "fruit" | "flower" | "animal" | "forage" | "artisan" | "honey";
export interface Thing {
  name: string;
  emoji: string;
  sell: number;
  kind: ThingKind;
  desc?: string;
}

/** Cultivos que cuentan como fruta (mermelada y vino) o flor (no se procesan) */
const FRUIT_CROPS = new Set(["fresa", "sandia", "uva", "estelar"]);
const FLOWER_CROPS = new Set(["girasol", "cempasuchil"]);
export const cropKind = (id: string): ThingKind => (FRUIT_CROPS.has(id) ? "fruit" : FLOWER_CROPS.has(id) ? "flower" : "veg");

export const PRODUCTS: Record<string, Thing> = {
  miel: { name: "Miel", emoji: "🍯", sell: 220, kind: "honey", desc: "La dan las colmenas cada 3 días." },
  // del corral
  huevo: { name: "Huevo", emoji: "🥚", sell: 50, kind: "animal", desc: "Lo pone la gallina cada día." },
  huevo_pato: { name: "Huevo de pato", emoji: "🥚", sell: 95, kind: "animal", desc: "El pato pone uno cada 2 días." },
  leche: { name: "Leche", emoji: "🥛", sell: 125, kind: "animal", desc: "La da la vaca cada día." },
  leche_cabra: { name: "Leche de cabra", emoji: "🥛", sell: 225, kind: "animal", desc: "La cabra da cada 2 días." },
  lana: { name: "Lana", emoji: "🧶", sell: 340, kind: "animal", desc: "La oveja da cada 3 días." },
  // árboles frutales
  chabacano: { name: "Chabacano", emoji: "🍑", sell: 50, kind: "fruit" },
  cereza: { name: "Cereza", emoji: "🍒", sell: 80, kind: "fruit" },
  naranja: { name: "Naranja", emoji: "🍊", sell: 100, kind: "fruit" },
  durazno: { name: "Durazno", emoji: "🍑", sell: 140, kind: "fruit" },
  manzana: { name: "Manzana", emoji: "🍎", sell: 100, kind: "fruit" },
  granada: { name: "Granada", emoji: "🔴", sell: 140, kind: "fruit" },
  // silvestres (se recolectan)
  diente_leon: { name: "Diente de león", emoji: "🌼", sell: 40, kind: "forage" },
  puerro: { name: "Puerro", emoji: "🥬", sell: 60, kind: "forage" },
  narciso: { name: "Narciso", emoji: "🌼", sell: 30, kind: "forage" },
  uva_silvestre: { name: "Uva silvestre", emoji: "🍇", sell: 80, kind: "fruit" },
  chicharo: { name: "Chícharo de olor", emoji: "🌸", sell: 50, kind: "forage" },
  zarzamora: { name: "Zarzamora", emoji: "🫐", sell: 60, kind: "fruit" },
  hongo: { name: "Hongo", emoji: "🍄", sell: 40, kind: "forage" },
  avellana: { name: "Avellana", emoji: "🌰", sell: 90, kind: "forage" },
  ciruela: { name: "Ciruela silvestre", emoji: "🫐", sell: 80, kind: "fruit" },
  raiz: { name: "Raíz de invierno", emoji: "🥔", sell: 70, kind: "forage" },
  cristal: { name: "Fruta de cristal", emoji: "💎", sell: 150, kind: "fruit" },
  yam: { name: "Ñame de nieve", emoji: "❄️", sell: 100, kind: "forage" },
  // artesanales fijos
  mayonesa: { name: "Mayonesa", emoji: "🫙", sell: 190, kind: "artisan" },
  mayonesa_pato: { name: "Mayonesa de pato", emoji: "🫙", sell: 375, kind: "artisan" },
  queso: { name: "Queso", emoji: "🧀", sell: 230, kind: "artisan" },
  queso_cabra: { name: "Queso de cabra", emoji: "🧀", sell: 400, kind: "artisan" },
  tela: { name: "Tela", emoji: "🧵", sell: 470, kind: "artisan" },
  hidromiel: { name: "Hidromiel", emoji: "🍺", sell: 300, kind: "artisan" },
};

/** Artesanales que dependen de lo que entra: «jalea-fresa», «vino-uva»… */
const ARTISAN: Record<string, { name: (b: string) => string; emoji: string; sell: (base: number) => number }> = {
  jalea: { name: (b) => `Mermelada de ${b}`, emoji: "🫙", sell: (s) => Math.round(1.5 * s + 40) },
  encurtido: { name: (b) => `${b} en conserva`, emoji: "🥫", sell: (s) => Math.round(1.5 * s + 40) },
  vino: { name: (b) => `Vino de ${b}`, emoji: "🍷", sell: (s) => 2 * s },
  jugo: { name: (b) => `Jugo de ${b}`, emoji: "🧃", sell: (s) => Math.round(1.6 * s) },
};

/** Lo que hay detrás de un id del granero (cultivo, producto o artesanal) */
export function thingOf(id: string): Thing | null {
  const c = CROP_BY_ID[id];
  if (c) return { name: c.name, emoji: c.emoji, sell: c.sell, kind: cropKind(id), desc: c.desc };
  if (PRODUCTS[id]) return PRODUCTS[id];
  const dash = id.indexOf("-");
  if (dash > 0) {
    const a = ARTISAN[id.slice(0, dash)];
    const base = thingOf(id.slice(dash + 1));
    if (a && base && base.kind !== "artisan") {
      const n = a.name(base.name.toLowerCase());
      return { name: n[0].toUpperCase() + n.slice(1), emoji: a.emoji, sell: a.sell(base.sell), kind: "artisan" };
    }
  }
  return null;
}

/** Lo que hay en el granero: «id:calidad» */
export function barnThing(key: string): { id: string; q: Quality; name: string; emoji: string; sell: number; kind: ThingKind } | null {
  const i = key.lastIndexOf(":");
  const id = i >= 0 ? key.slice(0, i) : key;
  const t = thingOf(id);
  if (!t) return null;
  const q = Math.max(0, Math.min(3, Number(key.slice(i + 1)) || 0)) as Quality;
  return { id, q, name: t.name, emoji: t.emoji, sell: t.sell, kind: t.kind };
}
export const priceOf = (sell: number, q: Quality): number => Math.max(1, Math.round(sell * QUALITIES[q].mult));

// ════════════════════ materiales y fabricar ════════════════════

export type Mat = "madera" | "piedra" | "fibra";
export const MATS: Record<Mat, { name: string; emoji: string; price: number }> = {
  madera: { name: "Madera", emoji: "🪵", price: 10 },
  piedra: { name: "Piedra", emoji: "🪨", price: 20 },
  fibra: { name: "Fibra", emoji: "🌿", price: 0 },
};
export interface Recipe {
  /** «build:<id>», «fert:<id>» o «hay» */
  out: string;
  qty: number;
  cost: Partial<Record<Mat, number>>;
}
export const RECIPES: Recipe[] = [
  { out: "fert:abono", qty: 5, cost: { fibra: 10 } },
  { out: "hay", qty: 10, cost: { fibra: 15 } },
  { out: "build:fence_wood", qty: 5, cost: { madera: 5 } },
  { out: "build:path_gravel", qty: 10, cost: { piedra: 5 } },
  { out: "build:path_stone", qty: 5, cost: { piedra: 5 } },
  { out: "build:fence_stone", qty: 5, cost: { piedra: 10 } },
  { out: "build:hedge", qty: 5, cost: { fibra: 10, madera: 5 } },
  { out: "build:dc_campfire", qty: 1, cost: { madera: 10, piedra: 10 } },
  { out: "build:dc_bench", qty: 1, cost: { madera: 25 } },
  { out: "build:scarecrow", qty: 1, cost: { madera: 25, fibra: 15 } },
  { out: "build:sprinkler", qty: 1, cost: { piedra: 25, madera: 10 } },
  { out: "build:beehive", qty: 1, cost: { madera: 40, fibra: 20 } },
  { out: "build:m_mayo", qty: 1, cost: { madera: 30, piedra: 30 } },
  { out: "build:m_jar", qty: 1, cost: { madera: 40, piedra: 20 } },
  { out: "build:m_cheese", qty: 1, cost: { madera: 45, piedra: 45 } },
  { out: "build:m_keg", qty: 1, cost: { madera: 60, piedra: 10 } },
  { out: "build:m_loom", qty: 1, cost: { madera: 60, fibra: 30 } },
];

// ════════════════════ hierba, piedras y ramas · cosas silvestres ════════════════════

export type Debris = "hierba" | "piedra" | "rama";
export const DEBRIS: Record<Debris, { name: string; gives: Mat }> = {
  hierba: { name: "Hierba", gives: "fibra" },
  piedra: { name: "Piedra", gives: "piedra" },
  rama: { name: "Rama", gives: "madera" },
};
export const FORAGE: Record<Season, string[]> = {
  primavera: ["diente_leon", "puerro", "narciso"],
  verano: ["uva_silvestre", "chicharo", "zarzamora"],
  otono: ["hongo", "avellana", "ciruela"],
  invierno: ["raiz", "cristal", "yam"],
};
/** Imagen de lo que hay tirado en una casilla */
export const propArt = (v: string): string => (v.startsWith("f:") ? `fg_${v.slice(2)}` : `deb_${v}`);

// ════════════════════ animales ════════════════════

export type AnimalKind = "gallina" | "pato" | "vaca" | "cabra" | "oveja";
export type HouseId = "coop" | "barn_a";
export const HOUSES: Record<HouseId, { name: string; cap: number; kinds: AnimalKind[] }> = {
  coop: { name: "Gallinero", cap: 4, kinds: ["gallina", "pato"] },
  barn_a: { name: "Establo", cap: 4, kinds: ["vaca", "cabra", "oveja"] },
};
export const ANIMALS: Record<AnimalKind, { name: string; emoji: string; house: HouseId; price: number; product: string; every: number }> = {
  gallina: { name: "Gallina", emoji: "🐔", house: "coop", price: 800, product: "huevo", every: 1 },
  pato: { name: "Pato", emoji: "🦆", house: "coop", price: 1200, product: "huevo_pato", every: 2 },
  vaca: { name: "Vaca", emoji: "🐄", house: "barn_a", price: 1500, product: "leche", every: 1 },
  cabra: { name: "Cabra", emoji: "🐐", house: "barn_a", price: 4000, product: "leche_cabra", every: 2 },
  oveja: { name: "Oveja", emoji: "🐑", house: "barn_a", price: 8000, product: "lana", every: 3 },
};
export const ANIMAL_KINDS = Object.keys(ANIMALS) as AnimalKind[];
export const HAY_PRICE = 50;
export const MAX_LOVE = 1000;
const NAMES = ["Pancha", "Lupita", "Chabelo", "Rosita", "Toño", "Canela", "Bombón", "Manchas", "Copito", "Chispa", "Nube", "Paquita", "Tomasa", "Güera", "Pinto", "Lucero", "Chencha", "Pelusa", "Tito", "Coco"];
export const randomName = (r: number): string => NAMES[Math.floor(r * NAMES.length) % NAMES.length];

export interface Animal {
  id: number;
  kind: AnimalKind;
  name: string;
  /** uid del corral */
  home: number;
  love: number;
  /** Último día en que lo acariciaste */
  pet?: number;
  /** Día en que vuelve a dar */
  next: number;
  /** Lo que dio y no has recogido («id:calidad») */
  ready?: string;
  born: number;
}

/** Corazones (0 a 5) según el cariño */
export const hearts = (love: number): number => Math.round((Math.max(0, Math.min(MAX_LOVE, love)) / MAX_LOVE) * 5 * 2) / 2;

/** ¿Hoy comen pasto solos? (no en invierno ni con lluvia/nieve: ahí comen heno) */
export const grazeDay = (day: number): boolean => seasonOf(day) !== "invierno" && !isRainy(day);

// ════════════════════ mascota ════════════════════

export type PetKind = "perro" | "gato";
export interface Pet {
  kind: PetKind;
  name: string;
  love: number;
  pet?: number;
  /** Último día en que le llenaste el plato */
  bowl?: number;
}
export const PET_BOWL: [number, number] = [6, 6];

// ════════════════════ máquinas ════════════════════

export const MACHINES: Record<string, { name: string; emoji: string; desc: string }> = {
  m_jar: { name: "Frasco de conservas", emoji: "🫙", desc: "Fruta → mermelada · verdura → conserva (1 día)" },
  m_keg: { name: "Barril de fermentar", emoji: "🛢️", desc: "Fruta → vino (2 días) · verdura → jugo · miel → hidromiel (1 día)" },
  m_mayo: { name: "Máquina de mayonesa", emoji: "🥚", desc: "Huevo → mayonesa (¼ de día)" },
  m_cheese: { name: "Prensa de queso", emoji: "🧀", desc: "Leche → queso (¼ de día)" },
  m_loom: { name: "Telar", emoji: "🧵", desc: "Lana → tela (¼ de día)" },
};
const DAY = DAY_CYCLE_MS;
/** Lo que sale de una máquina con eso adentro (o null si no le entra) */
export function machineOut(machine: string, inId: string): { out: string; ms: number } | null {
  const t = thingOf(inId);
  if (!t) return null;
  switch (machine) {
    case "m_jar":
      if (t.kind === "fruit") return { out: `jalea-${inId}`, ms: DAY };
      if (t.kind === "veg" || (t.kind === "forage" && inId !== "narciso" && inId !== "chicharo" && inId !== "diente_leon")) return { out: `encurtido-${inId}`, ms: DAY };
      return null;
    case "m_keg":
      if (t.kind === "fruit") return { out: `vino-${inId}`, ms: DAY * 2 };
      if (t.kind === "veg") return { out: `jugo-${inId}`, ms: DAY };
      if (inId === "miel") return { out: "hidromiel", ms: DAY };
      return null;
    case "m_mayo":
      return inId === "huevo" ? { out: "mayonesa", ms: DAY / 4 } : inId === "huevo_pato" ? { out: "mayonesa_pato", ms: DAY / 4 } : null;
    case "m_cheese":
      return inId === "leche" ? { out: "queso", ms: DAY / 4 } : inId === "leche_cabra" ? { out: "queso_cabra", ms: DAY / 4 } : null;
    case "m_loom":
      return inId === "lana" ? { out: "tela", ms: DAY / 4 } : null;
  }
  return null;
}
export interface MachineState {
  /** Lo que va a salir (id del granero) */
  out: string;
  /** Cuándo está listo (ms) */
  done: number;
}

// ════════════════════ árboles frutales ════════════════════

export const FRUIT_TREES: Record<string, { name: string; fruit: string; season: Season; price: number }> = {
  ft_chabacano: { name: "Chabacano", fruit: "chabacano", season: "primavera", price: 2000 },
  ft_cerezo: { name: "Cerezo frutal", fruit: "cereza", season: "primavera", price: 3400 },
  ft_naranjo: { name: "Naranjo", fruit: "naranja", season: "verano", price: 4000 },
  ft_durazno: { name: "Duraznero", fruit: "durazno", season: "verano", price: 6000 },
  ft_manzano: { name: "Manzano frutal", fruit: "manzana", season: "otono", price: 4000 },
  ft_granado: { name: "Granado", fruit: "granada", season: "otono", price: 6000 },
};
/** Días para que un arbolito dé fruta (una temporada) */
export const TREE_GROW = SEASON_DAYS;
export const TREE_MAX_FRUIT = 3;
export interface TreeState {
  /** Día en que se plantó */
  d: number;
  /** Frutas colgando */
  n: number;
}
/** Calidad de la fruta según la edad del árbol */
export const treeQuality = (age: number): Quality => (age >= TREE_GROW * 12 ? 3 : age >= TREE_GROW * 8 ? 2 : age >= TREE_GROW * 4 ? 1 : 0);

// ════════════════════ cultivos gigantes ════════════════════

export const GIANTS = ["coliflor", "sandia", "calabaza"];
export const GIANT_CHANCE = 0.15;

// ════════════════════ colecciones (como el centro comunitario) ════════════════════

export interface BundleReq {
  /** id del granero (o «jalea-*» para cualquier mermelada) */
  id: string;
  n: number;
  /** Calidad mínima */
  q?: Quality;
}
export type Reward = { coins?: number; seeds?: [string, number]; fert?: [string, number]; build?: [string, number]; hay?: number; mat?: Partial<Record<Mat, number>> };
export interface Bundle {
  id: string;
  name: string;
  emoji: string;
  reqs: BundleReq[];
  reward: Reward;
  rewardText: string;
}
export const BUNDLES: Bundle[] = [
  { id: "b_prim", name: "Cosecha de primavera", emoji: "🌷", reqs: [{ id: "rabano", n: 5 }, { id: "lechuga", n: 5 }, { id: "papa", n: 5 }, { id: "coliflor", n: 1 }], reward: { seeds: ["fresa", 20] }, rewardText: "20 semillas de fresa" },
  { id: "b_ver", name: "Cosecha de verano", emoji: "☀️", reqs: [{ id: "chile", n: 5 }, { id: "tomate", n: 5 }, { id: "elote", n: 5 }, { id: "sandia", n: 1 }], reward: { build: ["sprinkler_q", 2] }, rewardText: "2 aspersores de calidad" },
  { id: "b_oto", name: "Cosecha de otoño", emoji: "🍂", reqs: [{ id: "betabel", n: 5 }, { id: "berenjena", n: 5 }, { id: "frijol", n: 5 }, { id: "calabaza", n: 1 }], reward: { fert: ["premium", 20] }, rewardText: "20 de abono premium" },
  { id: "b_inv", name: "Cosecha de invierno", emoji: "❄️", reqs: [{ id: "cebolla", n: 5 }, { id: "zanahoria", n: 5 }, { id: "ajo", n: 5 }, { id: "nopal", n: 3 }], reward: { coins: 3000 }, rewardText: "3,000 monedas" },
  { id: "b_cal", name: "Lo mejor del huerto", emoji: "⭐", reqs: [{ id: "fresa", n: 3, q: 2 }, { id: "sandia", n: 2, q: 2 }, { id: "calabaza", n: 2, q: 2 }, { id: "coliflor", n: 2, q: 2 }], reward: { seeds: ["estelar", 5] }, rewardText: "5 semillas de fruta estelar" },
  { id: "b_ani", name: "Del corral", emoji: "🐔", reqs: [{ id: "huevo", n: 5 }, { id: "leche", n: 5 }, { id: "huevo_pato", n: 2 }, { id: "lana", n: 2 }], reward: { coins: 5000, hay: 50 }, rewardText: "5,000 monedas y 50 de heno" },
  { id: "b_art", name: "Artesano", emoji: "🫙", reqs: [{ id: "jalea-*", n: 2 }, { id: "encurtido-*", n: 2 }, { id: "queso", n: 1 }, { id: "mayonesa", n: 1 }, { id: "vino-*", n: 1 }], reward: { build: ["m_keg", 2] }, rewardText: "2 barriles de fermentar" },
  { id: "b_rec", name: "Recolector", emoji: "🍄", reqs: [{ id: "diente_leon", n: 1 }, { id: "uva_silvestre", n: 1 }, { id: "hongo", n: 1 }, { id: "cristal", n: 1 }], reward: { mat: { madera: 100, piedra: 100 } }, rewardText: "100 de madera y 100 de piedra" },
  { id: "b_fru", name: "Huerto frutal", emoji: "🍎", reqs: [{ id: "cereza", n: 3 }, { id: "naranja", n: 3 }, { id: "manzana", n: 3 }, { id: "durazno", n: 3 }], reward: { coins: 8000 }, rewardText: "8,000 monedas" },
];
export const BUNDLE_BY_ID: Record<string, Bundle> = Object.fromEntries(BUNDLES.map((b) => [b.id, b]));
export const ALL_BUNDLES_REWARD: Reward = { coins: 20000, build: ["dc_statue", 1] };
export const ALL_BUNDLES_TEXT = "La estatua de oro y 20,000 monedas";
/** ¿Esa cosa del granero sirve para ese requisito? */
export const reqMatches = (r: BundleReq, id: string, q: Quality): boolean => (r.id.endsWith("-*") ? id.startsWith(r.id.slice(0, -1)) : id === r.id) && q >= (r.q ?? 0);
export function reqLabel(r: BundleReq): { name: string; emoji: string } {
  if (r.id.endsWith("-*")) {
    const k = r.id.slice(0, -2);
    const a = ARTISAN[k];
    return { name: k === "jalea" ? "Mermelada (cualquiera)" : k === "encurtido" ? "Conserva (cualquiera)" : k === "vino" ? "Vino (cualquiera)" : "Jugo (cualquiera)", emoji: a?.emoji ?? "🫙" };
  }
  const t = thingOf(r.id);
  return { name: `${t?.name ?? r.id}${r.q ? ` ${QUALITIES[r.q].star}` : ""}`, emoji: t?.emoji ?? "❔" };
}

// ════════════════════ festivales (el último día de cada temporada) ════════════════════

export const FESTS: Record<Season, { name: string; emoji: string; desc: string }> = {
  primavera: { name: "Festival de las flores", emoji: "🌸", desc: "Exhibe lo más bonito de tu granja" },
  verano: { name: "Feria del elote", emoji: "🌽", desc: "Exhibe tu mejor cosecha del verano" },
  otono: { name: "Feria de la cosecha", emoji: "🍂", desc: "El gran concurso de la temporada" },
  invierno: { name: "Posada de invierno", emoji: "❄️", desc: "Exhibe lo mejor que tengas para el frío" },
};
export const FEST_PRIZES = [5000, 2500, 1000];
export const FEST_THANKS = 300;
export const isFestDay = (day: number): boolean => seasonDay(day) === SEASON_DAYS;
export interface FestEntry {
  login: string;
  name: string;
  item: string;
  score: number;
}
export interface FestState {
  day: number;
  entries: FestEntry[];
  /** El último que ya terminó (para ver quién ganó) */
  last?: { day: number; season: Season; top: FestEntry[] };
}
/** Puntos de una cosa en el concurso: lo que vale, con bono por calidad */
export function festScore(key: string): number {
  const t = barnThing(key);
  if (!t) return 0;
  return priceOf(t.sell, t.q) + t.q * 40;
}

// ════════════════════ lo que se guarda (además de lo de farming.ts) ════════════════════

export interface FarmExtra {
  /** Último día que ya se hizo pasar (para animales, árboles, hierba…) */
  xday?: number;
  mat?: Record<Mat, number>;
  hay?: number;
  animals?: Animal[];
  nextAid?: number;
  pet?: Pet;
  mach?: Record<string, MachineState>;
  trees?: Record<string, TreeState>;
  /** «x,y» → «hierba» | «piedra» | «rama» | «f:<silvestre>» */
  props?: Record<string, string>;
  /** Colecciones: id → lo entregado (por requisito) */
  bundles?: Record<string, number[]>;
  bundlesDone?: string[];
  /** Quién te ayudó a regar hoy */
  helped?: Record<string, number>;
}

export function fixExtra(f: FarmProfile & FarmExtra): void {
  const m = (f.mat ?? {}) as Partial<Record<Mat, number>>;
  f.mat = { madera: Math.max(0, Number(m.madera) || 0), piedra: Math.max(0, Number(m.piedra) || 0), fibra: Math.max(0, Number(m.fibra) || 0) };
  f.hay = Math.max(0, Number(f.hay) || 0);
  f.animals = Array.isArray(f.animals) ? f.animals.filter((a) => a && ANIMALS[a.kind]) : [];
  f.nextAid = Math.max(1, Number(f.nextAid) || 1, ...f.animals.map((a) => a.id + 1));
  if (f.pet && !(f.pet.kind === "perro" || f.pet.kind === "gato")) delete f.pet;
  f.mach = f.mach && typeof f.mach === "object" ? f.mach : {};
  f.trees = f.trees && typeof f.trees === "object" ? f.trees : {};
  f.props = f.props && typeof f.props === "object" ? f.props : {};
  f.bundles = f.bundles && typeof f.bundles === "object" ? f.bundles : {};
  f.bundlesDone = Array.isArray(f.bundlesDone) ? f.bundlesDone.filter((b) => BUNDLE_BY_ID[b]) : [];
  f.helped = f.helped && typeof f.helped === "object" ? f.helped : {};
  if (!Number.isFinite(f.xday)) f.xday = f.day;
  // Lo puesto que ya no existe: fuera su estado
  const uids = new Set([...f.items, ...f.gItems].map((i) => String(i.uid)));
  for (const k of Object.keys(f.mach)) if (!uids.has(k)) delete f.mach[k];
  for (const k of Object.keys(f.trees)) if (!uids.has(k)) delete f.trees[k];
}

export type FarmX = FarmProfile & FarmExtra;
const itemsOf = (f: FarmX) => [...f.items, ...f.gItems];
export const housesOf = (f: FarmX, h: HouseId): Placed[] => f.items.filter((i) => i.id === h);
/** El corral con lugar para ese animal (o null) */
export function freeHouse(f: FarmX, kind: AnimalKind): Placed | null {
  const h = ANIMALS[kind].house;
  for (const p of housesOf(f, h)) if ((f.animals ?? []).filter((a) => a.home === p.uid).length < HOUSES[h].cap) return p;
  return null;
}
export const inGreenhouse = (f: FarmX, uid: number): boolean => f.gItems.some((i) => i.uid === uid);

/** ¿Casilla libre de la granja (afuera) para que salga algo? */
function freeOutside(f: FarmX, covered: Map<string, Placed>, x: number, y: number): boolean {
  const k = `${x},${y}`;
  if (x < 1 || y < 1 || x >= FARM_W - 1 || y >= FARM_D - 1) return false;
  if (covered.has(k) || f.tiles[k] || f.props?.[k] || isPondTile(x, y)) return false;
  return true;
}

/**
 * Hace pasar los días para todo lo de esta parte: animales (comen, dan y se
 * encariñan), la mascota, los árboles frutales, la hierba y piedras que salen
 * en los terrenos, lo silvestre afuera y los cultivos gigantes.
 */
export function settleExtra(f: FarmX, now: number, rand: () => number, sizeOf: SizeOf): string[] {
  fixExtra(f);
  const today = dayIndex(now);
  const news: string[] = [];
  const from = Math.max(f.xday ?? today, today - 30);
  if (from >= today) return news;
  const covered = coveredTiles([...fixedItems(f), ...f.items], sizeOf);
  let hungry = 0;
  let gave = 0;
  for (let d = from; d < today; d++) {
    // Animales
    const graze = grazeDay(d);
    for (const a of f.animals!) {
      let fed = graze;
      if (!fed && (f.hay ?? 0) > 0) {
        f.hay = (f.hay ?? 0) - 1;
        fed = true;
      }
      if (!fed) hungry++;
      a.love = Math.max(0, Math.min(MAX_LOVE, a.love + (a.pet === d ? 15 : -8) + (fed ? 2 : -25)));
      if (fed && d >= a.next && !a.ready) {
        const r = rand();
        const g = a.love / MAX_LOVE;
        const q: Quality = r < g * g * 0.5 ? 2 : r < g * 0.9 ? 1 : 0;
        a.ready = `${ANIMALS[a.kind].product}:${q}`;
        a.next = d + ANIMALS[a.kind].every;
        gave++;
      }
    }
    // Mascota
    if (f.pet) {
      const p = f.pet;
      p.love = Math.max(0, Math.min(MAX_LOVE, p.love + (p.pet === d ? 12 : -3) + (p.bowl === d ? 8 : -2)));
      if (p.love >= 500 && rand() < 0.25 && d === today - 1) {
        const opts = FORAGE[seasonOf(d)];
        const id = opts[Math.floor(rand() * opts.length)];
        f.barn[`${id}:0`] = (f.barn[`${id}:0`] ?? 0) + 1;
        news.push(`${p.kind === "perro" ? "🐶" : "🐱"} ${p.name} te trajo ${PRODUCTS[id].emoji} ${PRODUCTS[id].name.toLowerCase()} (está en tu granero)`);
      }
    }
    // Árboles frutales (en el invernadero dan todo el año)
    for (const [uid, t] of Object.entries(f.trees!)) {
      const it = itemsOf(f).find((i) => String(i.uid) === uid);
      const def = it ? FRUIT_TREES[it.id] : null;
      if (!def) continue;
      if (d - t.d < TREE_GROW) continue;
      if (inGreenhouse(f, Number(uid)) || seasonOf(d) === def.season) t.n = Math.min(TREE_MAX_FRUIT, t.n + 1);
    }
    // Hierba, piedras y ramas en los terrenos (pocas por día; no tapan lo sembrado)
    for (let k = 0; k < f.plots; k++) {
      const count = Object.keys(f.props!).filter((key) => {
        const [x, y] = key.split(",").map(Number);
        return plotAt(x, y) === k && !f.props![key].startsWith("f:");
      }).length;
      if (count >= 10) continue;
      for (let i = 0; i < 2; i++) {
        if (rand() > 0.45) continue;
        const x = 2 + (k % 5) * 12 + Math.floor(rand() * 11);
        const y = 11 + Math.floor(k / 5) * 12 + Math.floor(rand() * 11);
        if (!freeOutside(f, covered, x, y)) continue;
        const r = rand();
        f.props![`${x},${y}`] = r < 0.5 ? "hierba" : r < 0.75 ? "piedra" : "rama";
      }
    }
    // Silvestre afuera: sale en el pasto según la temporada (lo de otra temporada se seca)
    const season = seasonOf(d);
    for (const [key, v] of Object.entries(f.props!)) if (v.startsWith("f:") && !FORAGE[season].includes(v.slice(2))) delete f.props![key];
    const wild = Object.values(f.props!).filter((v) => v.startsWith("f:")).length;
    for (let i = 0; i < 3 && wild + i < 12; i++) {
      if (rand() > 0.6) continue;
      const x = 1 + Math.floor(rand() * (FARM_W - 2));
      const y = 1 + Math.floor(rand() * (FARM_D - 2));
      if (plotAt(x, y) >= 0 || isBuildablePath(x, y) || !freeOutside(f, covered, x, y)) continue;
      const opts = FORAGE[season];
      f.props![`${x},${y}`] = `f:${opts[Math.floor(rand() * opts.length)]}`;
    }
  }
  // Cultivos gigantes: 3×3 de coliflor, sandía o calabaza listos pueden juntarse
  const days = today - from;
  const p = 1 - Math.pow(1 - GIANT_CHANCE, Math.min(days, 7));
  for (const [key, t] of Object.entries(f.tiles)) {
    if (!t.c || !GIANTS.includes(t.c) || key.startsWith("g:") || !isReady(t)) continue;
    const [x, y] = key.split(",").map(Number);
    const cells: string[] = [];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) cells.push(`${x + i},${y + j}`);
    if (!cells.every((c) => f.tiles[c]?.c === t.c && isReady(f.tiles[c]) && ownedTile(f, ...(c.split(",").map(Number) as [number, number])) && !covered.has(c))) continue;
    if (rand() >= p) continue;
    for (const c of cells) f.tiles[c] = { till: 1 };
    const item: Placed = { uid: f.nextUid++, id: `giant_${t.c}`, x, y, r: 0 };
    f.items.push(item);
    for (const c of cells) covered.set(c, item);
    news.push(`🌟 ¡Creció ${t.c === "sandia" ? "una sandía gigante" : t.c === "calabaza" ? "una calabaza gigante" : "una coliflor gigante"}! Tócala para cosecharla`);
  }
  if (hungry) news.push(`🌾 ${hungry === 1 ? "Un animal se quedó" : "Tus animales se quedaron"} sin comer ${hungry === 1 ? "un día" : `(${hungry} veces)`}: compra heno en la semillería (en invierno o con lluvia no salen a pastar)`);
  if (gave) news.push(`🐔 Tus animales dieron ${gave} ${gave === 1 ? "cosa" : "cosas"}: tócalos para recoger`);
  f.xday = today;
  for (const text of news) f.news.push({ at: now, text });
  f.news = f.news.slice(-12);
  return news;
}

// ════════════════════ lo que la página dibuja ════════════════════

/** Dibujos que cambian con la temporada («<id>_<temporada>»); primavera es el de siempre */
export const SEASON_ART: Record<string, string[]> = {
  floor_grass: ["verano", "otono", "invierno"],
  floor_wild: ["verano", "otono", "invierno"],
  floor_path: ["invierno"],
  floor_plot: ["invierno"],
  floor_water: ["invierno"],
  floor_water2: ["invierno"],
  tree: ["otono", "invierno"],
  dc_tree: ["otono", "invierno"],
  dc_appletree: ["otono", "invierno"],
  dc_cherry: ["invierno"],
  pine: ["invierno"],
  dc_pine: ["invierno"],
  bush: ["otono", "invierno"],
  dc_bush: ["otono", "invierno"],
  flowers: ["otono", "invierno"],
  farmhouse: ["invierno"],
  ...Object.fromEntries(Object.keys(FRUIT_TREES).map((id) => [id, ["invierno"]])),
};
/** Medidas de cada animal (dos cuadros: parado y paso) */
export const ANIMAL_SPRITES: Record<string, [number, number]> = { gallina: [22, 21], pato: [22, 21], vaca: [41, 32], cabra: [34, 29], oveja: [36, 30], perro: [30, 25], gato: [26, 22] };

export interface AnimalView {
  id: number;
  kind: AnimalKind | PetKind;
  name: string;
  /** Casilla de su casa (donde dan vueltas) */
  hx: number;
  hy: number;
  /** Qué tan lejos se alejan */
  rad: number;
  /** Emoji de lo que tiene listo para recoger */
  ready?: string;
  /** Corazones */
  h: number;
  /** ¿Ya lo acariciaste hoy? */
  petted?: boolean;
}

/** Animales y mascota para dibujar (afuera de su corral) */
export function animalViews(f: FarmX, today: number): AnimalView[] {
  const out: AnimalView[] = [];
  for (const a of f.animals ?? []) {
    const h = f.items.find((i) => i.uid === a.home);
    if (!h) continue;
    const [w, d] = a.kind === "gallina" || a.kind === "pato" ? [3, 2] : [4, 3];
    const [hw, hd] = h.r % 2 ? [d, w] : [w, d];
    out.push({
      id: a.id,
      kind: a.kind,
      name: a.name,
      hx: h.x + Math.floor(hw / 2),
      hy: h.y + hd + 1,
      rad: 3,
      ...(a.ready ? { ready: thingOf(a.ready.split(":")[0])?.emoji ?? "❔" } : {}),
      h: hearts(a.love),
      ...(a.pet === today ? { petted: true } : {}),
    });
  }
  const bowl = f.pet ? fixedItems(f).find((i) => i.id === "pet_bowl") : undefined;
  if (f.pet) out.push({ id: 0, kind: f.pet.kind, name: f.pet.name, hx: bowl?.x ?? PET_BOWL[0], hy: (bowl?.y ?? PET_BOWL[1]) + 1, rad: 4, h: hearts(f.pet.love), ...(f.pet.pet === today ? { petted: true } : {}) });
  return out;
}

/** Máquinas y colmenas trabajando: uid → emoji de lo que sale y cuándo */
export function workViews(f: FarmX, honeyReady: (uid: number) => number): Record<string, { e: string; done: number }> {
  const out: Record<string, { e: string; done: number }> = {};
  for (const [uid, m] of Object.entries(f.mach ?? {})) out[uid] = { e: thingOf(m.out)?.emoji ?? "❔", done: m.done };
  for (const p of f.items) if (p.id === "beehive") out[p.uid] = { e: "🍯", done: honeyReady(p.uid) * DAY_CYCLE_MS };
  return out;
}

/** Los árboles frutales se ven chiquitos de jóvenes y con fruta cuando tienen */
export function dressItems(f: FarmX, items: Placed[], today: number): Placed[] {
  const trees = f.trees ?? {};
  return items.map((p) => {
    if (MACHINES[p.id]) return f.mach?.[p.uid] ? { ...p, on: true } : p;
    const t = trees[p.uid];
    if (!t || !FRUIT_TREES[p.id]) return p;
    const young = today - t.d < TREE_GROW;
    return { ...p, on: t.n > 0, ...(young ? { young: true } : {}) };
  });
}
