// Pesca en el muelle del club (zona común), inspirada en Stardew Valley.
//
// - Lanzas, esperas a que piquen, enganchas a tiempo y peleas en el minijuego
//   (mantener el pez dentro de la barra verde hasta llenar el progreso).
// - Los peces tienen rareza, tamaño y calidad; se guardan en la cubeta y se
//   venden en la pescadería por la moneda de la app.
// - Con lo ganado se mejora el equipo (caña, carrete, sedal, cubeta, termo) y
//   se compra carnada: sin invertir no salen los peces caros.
//
// Lo usan el servidor (decide qué pez sale, cuánto mide y cuánto vale) y la
// página (dibuja el minijuego con los mismos números).

import { randomInt } from "./casino";

export const MUELLE_ROOM = "@muelle";

/** Número al azar entre a y b (incluidos) */
export const randomBetween = (a: number, b: number): number => a + randomInt(b - a + 1);

// ════════════════════ peces ════════════════════

export type Rarity = "basura" | "comun" | "poco" | "raro" | "epico" | "legendario" | "tesoro";
/** Cómo se mueve en el minijuego */
export type Behavior = "smooth" | "dart" | "sinker" | "floater" | "mixed";
/** Forma del dibujo */
export type FishShape = "fish" | "long" | "round" | "flat" | "sword" | "eel" | "axolotl" | "squid" | "boot" | "can" | "weed" | "tire" | "bottle" | "crab" | "jelly" | "star" | "ray" | "shark" | "seahorse" | "chest";

export interface Species {
  id: string;
  name: string;
  rarity: Rarity;
  /** Precio base (tamaño medio, calidad normal) */
  price: number;
  /** Tamaño en cm */
  min: number;
  max: number;
  /** 0-100: qué tan difícil es en el minijuego */
  diff: number;
  beh: Behavior;
  /** Solo de noche (20:00-6:00, hora de México) o solo de día */
  time?: "noche" | "dia";
  shape: FishShape;
  /** Colores del dibujo: cuerpo, panza, aletas, detalle */
  colors: [string, string, string, string];
  /** Rayas / manchas */
  pattern?: "stripes" | "spots";
  /** Texto de la colección */
  desc: string;
}

export const SPECIES: Species[] = [
  // basura (sale fácil y casi no vale nada)
  { id: "bota", name: "Bota vieja", rarity: "basura", price: 1, min: 25, max: 30, diff: 5, beh: "sinker", shape: "boot", colors: ["#7a5236", "#5a3a26", "#3d2a1e", "#c9b79c"], desc: "Alguien la extraña… o no." },
  { id: "lata", name: "Lata", rarity: "basura", price: 1, min: 10, max: 12, diff: 5, beh: "floater", shape: "can", colors: ["#b8b6b1", "#9a9893", "#c9485b", "#f4f1e8"], desc: "Reciclar es importante." },
  { id: "alga", name: "Alga", rarity: "basura", price: 2, min: 20, max: 60, diff: 8, beh: "smooth", shape: "weed", colors: ["#3fa34d", "#2f7a3a", "#7cc29a", "#2f7a3a"], desc: "Verde y resbalosa." },
  { id: "llanta", name: "Llanta", rarity: "basura", price: 2, min: 50, max: 60, diff: 6, beh: "sinker", shape: "tire", colors: ["#2f2f38", "#4a4a54", "#6b6b73", "#9a9893"], desc: "Alguien se quedó sin rueda de repuesto." },
  { id: "botella", name: "Botella con mensaje", rarity: "basura", price: 3, min: 20, max: 30, diff: 8, beh: "floater", shape: "bottle", colors: ["#7fbf9a", "#c9ecd9", "#5e9a78", "#f4f1e8"], desc: "El mensaje dice: «sígueme en Kick»." },
  { id: "chancla", name: "Chancla", rarity: "basura", price: 1, min: 22, max: 28, diff: 5, beh: "floater", shape: "boot", colors: ["#3a7bd5", "#2f62ab", "#f6d365", "#ffffff"], desc: "La que tu mamá usaba de proyectil." },
  // comunes
  { id: "charal", name: "Charal", rarity: "comun", price: 6, min: 5, max: 12, diff: 12, beh: "smooth", shape: "long", colors: ["#c9d6dd", "#eef3f5", "#9fb3be", "#7f97a4"], desc: "Pequeño, plateado y muy rico frito." },
  { id: "mojarra", name: "Mojarra", rarity: "comun", price: 10, min: 10, max: 28, diff: 22, beh: "mixed", shape: "flat", colors: ["#9fb7a6", "#dfe8dc", "#7a9a86", "#5e7d6a"], pattern: "stripes", desc: "La de toda la vida." },
  { id: "carpa", name: "Carpa", rarity: "comun", price: 14, min: 25, max: 75, diff: 28, beh: "sinker", shape: "fish", colors: ["#c7a25a", "#efdcae", "#a8853f", "#8a6b2e"], desc: "Grande y tranquila; le gusta el fondo." },
  { id: "bagre", name: "Bagre", rarity: "comun", price: 16, min: 20, max: 60, diff: 32, beh: "sinker", time: "noche", shape: "fish", colors: ["#6b6b73", "#b9b6ad", "#4e4e56", "#2f2f38"], desc: "Sale de noche y tiene bigotes." },
  { id: "trucha", name: "Trucha", rarity: "comun", price: 20, min: 20, max: 50, diff: 38, beh: "dart", shape: "fish", colors: ["#8fae9e", "#f1e6d8", "#6f8e7e", "#e98f9c"], pattern: "spots", desc: "Rápida, con pecas y una franja rosa." },
  { id: "sardina", name: "Sardina", rarity: "comun", price: 5, min: 10, max: 20, diff: 10, beh: "smooth", shape: "long", colors: ["#8fa8bf", "#e8eef3", "#6f879e", "#3e5f85"], desc: "Andan en bola; esta se separó del grupo." },
  { id: "tilapia", name: "Tilapia", rarity: "comun", price: 9, min: 15, max: 35, diff: 18, beh: "mixed", shape: "flat", colors: ["#8c9a8a", "#dde3d6", "#6b7a6a", "#4a5a4a"], pattern: "stripes", desc: "Sencilla y sabrosa." },
  { id: "guppy", name: "Guppy", rarity: "comun", price: 7, min: 3, max: 6, diff: 20, beh: "dart", shape: "fish", colors: ["#e98f9c", "#fde8ec", "#7ab0e0", "#f6d365"], pattern: "spots", desc: "Diminuto, con la cola de colores." },
  { id: "pezsol", name: "Pez sol", rarity: "comun", price: 11, min: 8, max: 20, diff: 24, beh: "mixed", time: "dia", shape: "flat", colors: ["#e0a458", "#f6e3b8", "#3fa3a0", "#c9485b"], pattern: "spots", desc: "Le encanta tomar el sol. Solo de día." },
  { id: "lisa", name: "Lisa", rarity: "comun", price: 12, min: 20, max: 50, diff: 26, beh: "smooth", shape: "long", colors: ["#9aa6ad", "#e2e6e8", "#7a868d", "#5a666d"], desc: "Salta fuera del agua sin razón." },
  { id: "cangrejo", name: "Cangrejo", rarity: "comun", price: 15, min: 8, max: 20, diff: 30, beh: "sinker", time: "noche", shape: "crab", colors: ["#d65a5a", "#f6c9a8", "#b8443f", "#2f2f38"], desc: "Camina de lado y pellizca. Sale de noche." },
  { id: "jurel", name: "Jurel", rarity: "comun", price: 13, min: 25, max: 60, diff: 34, beh: "dart", shape: "fish", colors: ["#7d93a6", "#e3e9ee", "#5d7386", "#f6d365"], desc: "Nervioso y rapidísimo." },
  // poco comunes
  { id: "perca", name: "Perca", rarity: "poco", price: 30, min: 15, max: 40, diff: 42, beh: "mixed", shape: "fish", colors: ["#d7b85a", "#f6eac0", "#e07a4f", "#5a6b3a"], pattern: "stripes", desc: "Rayada y con aletas naranjas." },
  { id: "lobina", name: "Lobina", rarity: "poco", price: 38, min: 25, max: 60, diff: 48, beh: "mixed", shape: "fish", colors: ["#7fa36a", "#e6efd0", "#5e8250", "#3d5a33"], desc: "La favorita de los pescadores." },
  { id: "pezgato", name: "Pez gato", rarity: "poco", price: 45, min: 40, max: 110, diff: 52, beh: "sinker", shape: "fish", colors: ["#8a7a66", "#d6cbb7", "#6b5d4d", "#3d352c"], desc: "Pesado y terco: tira hacia abajo." },
  { id: "anguila", name: "Anguila", rarity: "poco", price: 55, min: 40, max: 120, diff: 62, beh: "dart", time: "noche", shape: "eel", colors: ["#5a6b4a", "#b8c49a", "#3d4a33", "#2b331f"], desc: "Se escurre entre los dedos. Solo de noche." },
  { id: "pirana", name: "Piraña", rarity: "poco", price: 40, min: 15, max: 30, diff: 50, beh: "dart", shape: "fish", colors: ["#8a9aa8", "#e0525f", "#6a7a88", "#ffffff"], pattern: "spots", desc: "Muchos dientes, poca paciencia." },
  { id: "medusa", name: "Medusa", rarity: "poco", price: 35, min: 10, max: 40, diff: 44, beh: "floater", time: "noche", shape: "jelly", colors: ["#e9a3d0", "#fbe0f0", "#c97ab0", "#ffffff"], desc: "Brilla en la oscuridad. No la toques. Solo de noche." },
  { id: "angel", name: "Pez ángel", rarity: "poco", price: 48, min: 10, max: 25, diff: 50, beh: "mixed", time: "dia", shape: "flat", colors: ["#f6d365", "#fff6d0", "#2f2f38", "#2f2f38"], pattern: "stripes", desc: "Elegante como una bailarina. Solo de día." },
  { id: "barracuda", name: "Barracuda", rarity: "poco", price: 58, min: 50, max: 140, diff: 58, beh: "dart", shape: "long", colors: ["#9aa6ad", "#e6eaec", "#6b7780", "#2f2f38"], pattern: "stripes", desc: "Ataca como flecha." },
  { id: "mero", name: "Mero", rarity: "poco", price: 50, min: 40, max: 120, diff: 54, beh: "sinker", shape: "fish", colors: ["#8a6b4a", "#d6c3a6", "#6b5236", "#3d2a1e"], pattern: "spots", desc: "Grandote y flojo; vive en las rocas." },
  { id: "estrella", name: "Estrella de mar", rarity: "poco", price: 32, min: 10, max: 30, diff: 30, beh: "sinker", shape: "star", colors: ["#f08a3c", "#f6c08a", "#d6702a", "#ffffff"], pattern: "spots", desc: "No es un pez, pero igual cuenta." },
  { id: "loro", name: "Pez loro", rarity: "poco", price: 52, min: 30, max: 70, diff: 56, beh: "mixed", time: "dia", shape: "fish", colors: ["#3fa3a0", "#bfe8e0", "#7ab0e0", "#e98f9c"], desc: "Muerde el coral y hace arena. Solo de día." },
  // raros
  { id: "payaso", name: "Pez payaso", rarity: "raro", price: 80, min: 6, max: 12, diff: 55, beh: "dart", time: "dia", shape: "fish", colors: ["#f08a3c", "#ffffff", "#2f2f38", "#ffffff"], pattern: "stripes", desc: "Chiquito y escandaloso. Solo de día." },
  { id: "pargo", name: "Pargo rojo", rarity: "raro", price: 100, min: 30, max: 80, diff: 60, beh: "mixed", shape: "fish", colors: ["#d65a5a", "#f6d0c8", "#b8443f", "#8a2f2f"], desc: "Rojo intenso, muy cotizado." },
  { id: "huachinango", name: "Huachinango", rarity: "raro", price: 120, min: 30, max: 90, diff: 64, beh: "smooth", shape: "fish", colors: ["#e8796b", "#fbe0d6", "#d65a5a", "#f6d365"], desc: "Para el pescado a la veracruzana." },
  { id: "salmon", name: "Salmón", rarity: "raro", price: 140, min: 50, max: 100, diff: 68, beh: "mixed", shape: "long", colors: ["#c9a6a0", "#f6e1d8", "#a8807a", "#e98f7c"], pattern: "spots", desc: "Nada contra la corriente." },
  { id: "raya", name: "Raya", rarity: "raro", price: 130, min: 60, max: 180, diff: 66, beh: "smooth", shape: "ray", colors: ["#8a7a6a", "#e6dccf", "#6b5d4d", "#3d352c"], pattern: "spots", desc: "Vuela bajo el agua." },
  { id: "leon", name: "Pez león", rarity: "raro", price: 150, min: 20, max: 40, diff: 70, beh: "mixed", time: "noche", shape: "fish", colors: ["#c9485b", "#fbe0d6", "#f6d0c8", "#ffffff"], pattern: "stripes", desc: "Elegante y venenoso. Solo de noche." },
  { id: "volador", name: "Pez volador", rarity: "raro", price: 110, min: 20, max: 45, diff: 62, beh: "floater", time: "dia", shape: "fish", colors: ["#5b7fa6", "#dfe8f0", "#9ac6e8", "#2f3a5c"], desc: "Planea sobre las olas. Solo de día." },
  { id: "caballito", name: "Caballito de mar", rarity: "raro", price: 140, min: 8, max: 20, diff: 60, beh: "floater", shape: "seahorse", colors: ["#f6a04d", "#fde1b8", "#d6802a", "#2f2f38"], desc: "Aquí el papá es quien se embaraza." },
  { id: "robalo", name: "Robalo", rarity: "raro", price: 125, min: 40, max: 110, diff: 64, beh: "mixed", shape: "long", colors: ["#a6b4bf", "#eef2f5", "#7e8c97", "#2f2f38"], pattern: "stripes", desc: "Un clásico de la costa." },
  { id: "langosta", name: "Langosta", rarity: "raro", price: 160, min: 25, max: 60, diff: 68, beh: "sinker", time: "noche", shape: "crab", colors: ["#c9485b", "#f6c9a8", "#8a2f2f", "#2f2f38"], desc: "De lujo. Sale de noche." },
  // épicos
  { id: "globo", name: "Pez globo", rarity: "epico", price: 260, min: 10, max: 35, diff: 74, beh: "floater", shape: "round", colors: ["#e7c76b", "#fbf0c8", "#c9a64a", "#6b5a2e"], pattern: "spots", desc: "Se infla cuando se enoja. ¡Cuidado!" },
  { id: "atun", name: "Atún", rarity: "epico", price: 320, min: 60, max: 200, diff: 78, beh: "mixed", shape: "fish", colors: ["#3e4b74", "#c9d6dd", "#2f3a5c", "#f6d365"], desc: "Fuerte y veloz: hay que aguantar." },
  { id: "espada", name: "Pez espada", rarity: "epico", price: 420, min: 100, max: 300, diff: 84, beh: "dart", shape: "sword", colors: ["#5b7fa6", "#dfe8f0", "#3e5f85", "#2f3a5c"], desc: "Una leyenda del mar abierto." },
  { id: "tiburon", name: "Tiburón", rarity: "epico", price: 380, min: 150, max: 400, diff: 82, beh: "mixed", shape: "shark", colors: ["#7d8ea0", "#e6ebef", "#5d6e80", "#2f2f38"], desc: "Mejor que no te vea primero." },
  { id: "manta", name: "Manta gigante", rarity: "epico", price: 360, min: 200, max: 500, diff: 80, beh: "smooth", time: "noche", shape: "ray", colors: ["#2f3a5c", "#e6ebef", "#1f2a44", "#ffffff"], desc: "Del tamaño de una lancha. Solo de noche." },
  { id: "marlin", name: "Marlín azul", rarity: "epico", price: 450, min: 150, max: 350, diff: 86, beh: "dart", shape: "sword", colors: ["#2f62ab", "#dfe8f0", "#1f4a85", "#7ab0e0"], pattern: "stripes", desc: "El sueño de todo pescador." },
  { id: "linterna", name: "Pez linterna", rarity: "epico", price: 300, min: 10, max: 25, diff: 80, beh: "floater", time: "noche", shape: "fish", colors: ["#2f3a5c", "#5b7fa6", "#1f2a44", "#f6d365"], desc: "Trae su propia lámpara. Solo de noche." },
  // legendarios
  { id: "luna", name: "Pez luna", rarity: "legendario", price: 1200, min: 100, max: 330, diff: 86, beh: "floater", time: "noche", shape: "round", colors: ["#b9c4d4", "#eef2f7", "#8a98ab", "#f6d365"], desc: "Sale a mirar la luna. Solo de noche." },
  { id: "ajolote", name: "Ajolote dorado", rarity: "legendario", price: 1800, min: 15, max: 30, diff: 92, beh: "dart", shape: "axolotl", colors: ["#f6d365", "#fff1b8", "#e9a3b0", "#c9485b"], desc: "Dicen que da buena suerte a quien lo atrapa." },
  { id: "kraken", name: "Kraken bebé", rarity: "legendario", price: 2500, min: 30, max: 90, diff: 97, beh: "mixed", time: "noche", shape: "squid", colors: ["#9d86df", "#d6cdf2", "#7a62c4", "#f6d365"], desc: "Si este es el bebé… ¿dónde está la mamá?" },
  { id: "celacanto", name: "Celacanto", rarity: "legendario", price: 1500, min: 120, max: 200, diff: 90, beh: "sinker", shape: "fish", colors: ["#3e5f85", "#9ab4cf", "#2f4a6b", "#e6ebef"], pattern: "spots", desc: "Un fósil viviente. Nadie te va a creer." },
  { id: "cristal", name: "Medusa de cristal", rarity: "legendario", price: 1600, min: 30, max: 60, diff: 91, beh: "floater", time: "noche", shape: "jelly", colors: ["#cfe9f5", "#ffffff", "#9fd4ea", "#f6d365"], desc: "Casi invisible; brilla con la luna." },
  { id: "dragon", name: "Dragón de mar", rarity: "legendario", price: 2200, min: 30, max: 50, diff: 95, beh: "mixed", shape: "seahorse", colors: ["#3fa34d", "#c9ecd9", "#f6d365", "#c9485b"], desc: "Hecho de algas y leyenda." },
  // tesoro: lo más raro de todo (no sale en la tirada normal, ver CHEST_CHANCE)
  { id: "cofre", name: "Cofre del tesoro", rarity: "tesoro", price: 5000, min: 40, max: 70, diff: 90, beh: "sinker", shape: "chest", colors: ["#a0663a", "#f6d365", "#7a4a26", "#fff1b8"], desc: "Lo más raro del mar. Se abre al sacarlo y trae una fortuna." },
];
export const SPECIES_BY_ID: Record<string, Species> = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

export const RARITY_INFO: Record<Rarity, { name: string; color: string; weight: number; rod: number }> = {
  basura: { name: "Basura", color: "#9a9893", weight: 8, rod: 0 },
  comun: { name: "Común", color: "#8fb7a0", weight: 60, rod: 0 },
  poco: { name: "Poco común", color: "#7ab0e0", weight: 25, rod: 0 },
  raro: { name: "Raro", color: "#9d86df", weight: 10, rod: 1 },
  epico: { name: "Épico", color: "#e98f9c", weight: 4, rod: 2 },
  legendario: { name: "Legendario", color: "#e7b766", weight: 1.2, rod: 3 },
  // Peso 0: el cofre tiene su propia probabilidad (CHEST_CHANCE)
  tesoro: { name: "Tesoro", color: "#f4b400", weight: 0, rod: 0 },
};
export const RARITY_ORDER: Rarity[] = ["basura", "comun", "poco", "raro", "epico", "legendario", "tesoro"];

// ════════════════════ cofre del tesoro ════════════════════

/**
 * Probabilidad de que lo que pica sea el cofre: 0.15% con equipo básico y sin
 * carnada; la carnada y la caña la suben (con caña al máximo y carnada dorada,
 * cerca de 1%: más raro que un legendario).
 */
export const CHEST_CHANCE = 0.0015;
const CHEST_BAIT: Record<BaitId, number> = { lombriz: 1.2, brillante: 2, dorada: 3.5 };
export function chestChance(rod: number, bait: BaitId | null): number {
  return CHEST_CHANCE * (bait ? CHEST_BAIT[bait] : 1) * (1 + 0.2 * Math.max(0, rod));
}

/** Premios del cofre: [probabilidad, mínimo, máximo, nombre] */
export const CHEST_TIERS: Array<[number, number, number, string]> = [
  [0.7, 1500, 4000, "Cofre"],
  [0.22, 5000, 12000, "Cofre grande"],
  [0.07, 15000, 30000, "Cofre de oro"],
  [0.01, 50000, 50000, "¡JACKPOT PIRATA!"],
];
export interface ChestPrize {
  tier: string;
  coins: number;
  /** Carnada de regalo */
  bait: Partial<Record<BaitId, number>>;
  /** Energía llena */
  energy: boolean;
}
export function openChest(rand: () => number = Math.random): ChestPrize {
  let r = rand();
  let tier = CHEST_TIERS[0];
  for (const t of CHEST_TIERS) {
    if (r < t[0]) {
      tier = t;
      break;
    }
    r -= t[0];
  }
  const coins = Math.round((tier[1] + (tier[2] - tier[1]) * rand()) / 50) * 50;
  const bait: Partial<Record<BaitId, number>> = { dorada: 3 };
  if (rand() < 0.5) bait.brillante = 10;
  return { tier: tier[3], coins, bait, energy: rand() < 0.4 };
}

// ════════════════════ equipo ════════════════════

export type GearId = "rod" | "reel" | "line" | "bucket" | "thermos";

export interface GearDef {
  id: GearId;
  name: string;
  /** Nombre de cada nivel (el 0 es lo que traes al empezar) */
  levels: string[];
  /** Precio para subir AL nivel i (el 0 es gratis) */
  prices: number[];
  /** Qué hace cada nivel (texto corto) */
  effect: (lvl: number) => string;
}

/** Tamaño de la barra verde (fracción del tubo) según la caña */
export const ROD_BAR = [0.24, 0.28, 0.32, 0.36, 0.4];
/** Velocidad con que se llena el progreso según el carrete */
export const REEL_GAIN = [1, 1.15, 1.3, 1.5];
/** Qué tan rápido se vacía el progreso (el sedal resistente se vacía menos) */
export const LINE_DRAIN = [1, 0.85, 0.7, 0.55];
/** Cuántos peces caben en la cubeta */
export const BUCKET_SIZE = [8, 15, 25, 40];
/** Energía máxima según el termo de café */
export const THERMOS_ENERGY = [30, 40, 50, 65];

export const GEAR: GearDef[] = [
  {
    id: "rod",
    name: "Caña",
    levels: ["Caña de bambú", "Caña de fibra", "Caña de carbono", "Caña de iridio", "Caña legendaria"],
    prices: [0, 600, 2000, 6000, 15000],
    effect: (l) => `Barra ${Math.round(ROD_BAR[l] * 100)}% · ${["comunes y poco comunes", "+ raros", "+ épicos", "+ legendarios", "más legendarios"][l]}`,
  },
  { id: "reel", name: "Carrete", levels: ["Carrete básico", "Carrete doble", "Carrete pro", "Carrete de oro"], prices: [0, 400, 1500, 5000], effect: (l) => (l ? `Llenas el progreso ${Math.round((REEL_GAIN[l] - 1) * 100)}% más rápido` : "Velocidad normal al recoger") },
  { id: "line", name: "Sedal", levels: ["Hilo de algodón", "Sedal de nailon", "Sedal trenzado", "Sedal de acero"], prices: [0, 300, 1200, 4000], effect: (l) => (l ? `Si se te sale de la barra, pierdes ${Math.round((1 - LINE_DRAIN[l]) * 100)}% menos` : "Se rompe fácil si el pez se te sale") },
  { id: "bucket", name: "Cubeta", levels: ["Cubeta chica", "Cubeta mediana", "Hielera", "Hielera gigante"], prices: [0, 300, 1000, 3000], effect: (l) => `Caben ${BUCKET_SIZE[l]} peces` },
  { id: "thermos", name: "Termo de café", levels: ["Sin termo", "Termo chico", "Termo grande", "Termo infinito"], prices: [0, 500, 1500, 4000], effect: (l) => `${THERMOS_ENERGY[l]} de energía máxima` },
];
export const GEAR_BY_ID = Object.fromEntries(GEAR.map((g) => [g.id, g])) as Record<GearId, GearDef>;

// ════════════════════ carnada y tienda ════════════════════

export type BaitId = "lombriz" | "brillante" | "dorada";

export interface BaitDef {
  id: BaitId;
  name: string;
  emoji: string;
  desc: string;
  /** Multiplicador del tiempo de espera */
  wait: number;
  /** Multiplicador de la probabilidad de raros, épicos y legendarios */
  luck: number;
  /** Peces un poco más grandes */
  size: number;
  /** Menos basura */
  junk: number;
}
export const BAIT: BaitDef[] = [
  { id: "lombriz", name: "Lombriz", emoji: "🪱", desc: "Pican más rápido y sale menos basura", wait: 0.6, luck: 1.1, size: 0, junk: 0.4 },
  { id: "brillante", name: "Carnada brillante", emoji: "✨", desc: "Más peces raros, épicos y legendarios", wait: 0.85, luck: 1.8, size: 0.05, junk: 0.3 },
  { id: "dorada", name: "Carnada dorada", emoji: "🌟", desc: "Mucha más suerte y peces más grandes", wait: 0.75, luck: 3.2, size: 0.15, junk: 0 },
];
export const BAIT_BY_ID = Object.fromEntries(BAIT.map((b) => [b.id, b])) as Record<BaitId, BaitDef>;

/** Lo que se vende en la tienda de pesca además del equipo */
export const SUPPLIES: Array<{ id: string; name: string; emoji: string; desc: string; price: number; bait?: BaitId; qty: number; energy?: number }> = [
  { id: "lombriz10", name: "Lombrices ×10", emoji: "🪱", desc: BAIT_BY_ID.lombriz.desc, price: 50, bait: "lombriz", qty: 10 },
  { id: "brillante10", name: "Carnada brillante ×10", emoji: "✨", desc: BAIT_BY_ID.brillante.desc, price: 250, bait: "brillante", qty: 10 },
  { id: "dorada5", name: "Carnada dorada ×5", emoji: "🌟", desc: BAIT_BY_ID.dorada.desc, price: 600, bait: "dorada", qty: 5 },
  { id: "torta", name: "Torta de pescado", emoji: "🥪", desc: "Recupera 15 de energía", price: 80, qty: 1, energy: 15 },
];

// ════════════════════ lo que guarda cada jugador ════════════════════

export interface Caught {
  /** Número único en su cubeta */
  n: number;
  sp: string;
  cm: number;
  /** Calidad: 1 normal · 2 plata · 3 oro */
  q: 1 | 2 | 3;
  /** Precio al venderlo (sin el ajuste del streamer) */
  price: number;
  /** ¿Era el pez del día? */
  day?: boolean;
  at: number;
}

export interface FishProfile {
  gear: Record<GearId, number>;
  bait: Record<BaitId, number>;
  bag: Caught[];
  energy: number;
  energyAt: number;
  /** Colección: especie → veces y récord en cm */
  dex: Record<string, { n: number; best: number }>;
  seq: number;
  /** Totales para presumir */
  caught: number;
  earned: number;
}

export function emptyFish(now: number): FishProfile {
  return {
    gear: { rod: 0, reel: 0, line: 0, bucket: 0, thermos: 0 },
    bait: { lombriz: 5, brillante: 0, dorada: 0 },
    bag: [],
    energy: THERMOS_ENERGY[0],
    energyAt: now,
    dex: {},
    seq: 0,
    caught: 0,
    earned: 0,
  };
}

/** Se recupera 1 de energía por minuto */
export const ENERGY_REGEN_MS = 60_000;

export function energyNow(f: FishProfile, now: number): number {
  const max = THERMOS_ENERGY[f.gear.thermos] ?? THERMOS_ENERGY[0];
  if (f.energy >= max) return max;
  const gained = Math.floor((now - f.energyAt) / ENERGY_REGEN_MS);
  return Math.min(max, f.energy + Math.max(0, gained));
}

/** Guarda la energía actual (para que el reloj de recuperación empiece de nuevo) */
export function settleEnergy(f: FishProfile, now: number): void {
  const max = THERMOS_ENERGY[f.gear.thermos] ?? THERMOS_ENERGY[0];
  const e = energyNow(f, now);
  if (e >= max) {
    f.energy = max;
    f.energyAt = now;
    return;
  }
  const gained = e - f.energy;
  f.energy = e;
  f.energyAt += gained * ENERGY_REGEN_MS;
}

// ════════════════════ hora del día y pez del día ════════════════════

/** Hora de México (UTC−6) */
export function mxHour(now: number): number {
  return new Date(now - 6 * 3_600_000).getUTCHours();
}
/**
 * Reloj del muelle: un día completo dura 40 minutos de verdad (como en Stardew,
 * el tiempo corre más rápido). Es el mismo para todos, porque sale de la hora.
 */
export const DAY_CYCLE_MS = 40 * 60_000;
/** Hora del muelle (0 a 24, con decimales) */
export function gameHour(now: number): number {
  return (((now % DAY_CYCLE_MS) + DAY_CYCLE_MS) % DAY_CYCLE_MS) / DAY_CYCLE_MS * 24;
}
/** «14:30» */
export function gameClock(now: number): string {
  const h = gameHour(now);
  const m = Math.floor((h % 1) * 6) * 10;
  return `${String(Math.floor(h)).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
/** Parte del día (para el letrero y los avisos) */
export function dayPart(now: number): { id: "madrugada" | "amanecer" | "dia" | "atardecer" | "noche"; name: string; icon: string } {
  const h = gameHour(now);
  if (h >= 5 && h < 7) return { id: "amanecer", name: "Amanecer", icon: "🌅" };
  if (h >= 7 && h < 18) return { id: "dia", name: "Día", icon: "☀️" };
  if (h >= 18 && h < 20) return { id: "atardecer", name: "Atardecer", icon: "🌇" };
  if (h >= 20 || h < 1) return { id: "noche", name: "Noche", icon: "🌙" };
  return { id: "madrugada", name: "Madrugada", icon: "🌌" };
}
/** De noche salen los peces nocturnos (de 8 pm a 6 am del muelle) */
export const isNight = (now: number): boolean => {
  const h = gameHour(now);
  return h >= 20 || h < 6;
};
/** Milisegundos que faltan para el siguiente cambio de día ↔ noche */
export function msToSwitch(now: number): number {
  const h = gameHour(now);
  const next = h < 6 ? 6 : h < 20 ? 20 : 30;
  return ((next - h) / 24) * DAY_CYCLE_MS;
}

/** Pez del día: vale el doble. Cambia cada día (hora de México) */
export function fishOfDay(now: number): string {
  const day = Math.floor((now - 6 * 3_600_000) / 86_400_000);
  const pool = SPECIES.filter((s) => s.rarity === "comun" || s.rarity === "poco" || s.rarity === "raro");
  return pool[(day * 7 + 3) % pool.length].id;
}

// ════════════════════ qué pez sale ════════════════════

export interface Hooked {
  sp: string;
  cm: number;
  /** 0-1: qué tan grande es para su especie */
  sizeP: number;
}

export function pickFish(gear: Record<GearId, number>, bait: BaitId | null, now: number): Hooked {
  const night = isNight(now);
  const b = bait ? BAIT_BY_ID[bait] : null;
  const rod = gear.rod ?? 0;
  // ¿El cofre del tesoro? (antes que todo lo demás)
  if (randomInt(1_000_000) / 1_000_000 < chestChance(rod, bait)) {
    const sp = SPECIES_BY_ID.cofre;
    const sizeP = randomInt(1_000_000) / 1_000_000;
    return { sp: sp.id, cm: Math.round((sp.min + (sp.max - sp.min) * sizeP) * 10) / 10, sizeP };
  }
  const pool: Array<[Species, number]> = [];
  for (const s of SPECIES) {
    const r = RARITY_INFO[s.rarity];
    if (rod < r.rod || r.weight <= 0) continue;
    if (s.time === "noche" && !night) continue;
    if (s.time === "dia" && night) continue;
    let w = r.weight;
    const rare = s.rarity === "raro" || s.rarity === "epico" || s.rarity === "legendario";
    if (rare && b) w *= b.luck;
    if (rare && rod >= 4) w *= 1.3;
    if (s.rarity === "basura" && b) w *= b.junk;
    // Se reparte entre las especies de esa rareza
    const same = SPECIES.filter((x) => x.rarity === s.rarity && rod >= RARITY_INFO[x.rarity].rod && !(x.time === "noche" && !night) && !(x.time === "dia" && night)).length;
    pool.push([s, w / Math.max(1, same)]);
  }
  const total = pool.reduce((t, [, w]) => t + w, 0);
  let r = (randomInt(1_000_000) / 1_000_000) * total;
  let sp = pool[0][0];
  for (const [s, w] of pool) {
    r -= w;
    if (r < 0) {
      sp = s;
      break;
    }
  }
  // Tamaño: los grandes salen menos (y la carnada buena ayuda)
  const u = randomInt(1_000_000) / 1_000_000;
  const sizeP = Math.min(1, Math.pow(u, 1.6) + (b?.size ?? 0));
  const cm = Math.round((sp.min + (sp.max - sp.min) * sizeP) * 10) / 10;
  return { sp: sp.id, cm, sizeP };
}

// ════════════════════ minijuego ════════════════════

export interface FightParams {
  /** Tamaño de la barra verde (fracción del tubo) */
  bar: number;
  /** Cuánto progreso por segundo con el pez dentro */
  gain: number;
  /** Cuánto se pierde por segundo con el pez fuera */
  drain: number;
  diff: number;
  beh: Behavior;
}

export const START_PROGRESS = 0.3;

export function fightParams(gear: Record<GearId, number>, sp: Species): FightParams {
  return {
    bar: ROD_BAR[gear.rod ?? 0] ?? ROD_BAR[0],
    gain: 0.24 * (REEL_GAIN[gear.reel ?? 0] ?? 1),
    drain: 0.17 * (LINE_DRAIN[gear.line ?? 0] ?? 1) * (0.8 + sp.diff / 250),
    diff: sp.diff,
    beh: sp.beh,
  };
}

/** Lo más rápido que se puede ganar la pelea (para que nadie se salte el minijuego) */
export function minFightMs(p: FightParams): number {
  return Math.floor(((1 - START_PROGRESS) / p.gain) * 1000 * 0.85);
}

// ════════════════════ precio ════════════════════

export const QUALITY = [
  { name: "Normal", mult: 1, star: "" },
  { name: "Plata", mult: 1.25, star: "★" },
  { name: "Oro", mult: 1.6, star: "★★" },
];

/** Calidad: pelea perfecta (sin que el pez saliera de la barra) sube la calidad; grande + perfecta = oro */
export function qualityOf(perfect: boolean, sizeP: number): 1 | 2 | 3 {
  if (!perfect) return 1;
  return sizeP >= 0.7 ? 3 : 2;
}

export function priceOf(sp: Species, sizeP: number, q: 1 | 2 | 3, dayBonus: boolean): number {
  const size = 0.75 + 0.6 * sizeP;
  return Math.max(1, Math.round(sp.price * size * QUALITY[q - 1].mult * (dayBonus ? 2 : 1)));
}

/** Datos que la página necesita para dibujar la tienda (todo menos funciones) */
export function gearForClient() {
  return GEAR.map((g) => ({ id: g.id, name: g.name, levels: g.levels, prices: g.prices, effects: g.levels.map((_, i) => g.effect(i)) }));
}
