// Granja del club, inspirada en Stardew Valley.
//
// - Cada jugador tiene su propia granja al aire libre, grande. Para sembrar
//   primero compra su primer terreno (11×11 casillas); puede llegar a 10.
// - Dentro de sus terrenos hace lo que quiera: labra donde quiera, siembra un
//   plantío enorme de una sola cosa o lo divide con caminos y cercas, pone
//   aspersores, espantapájaros, colmenas, sus muebles… y hasta un invernadero
//   (un cuarto aparte donde todo crece solo, sin regar ni cuervos).
// - Se labra, se siembra, se riega cada día (o lo hacen la lluvia y los
//   aspersores) y se cosecha. Los cultivos solo crecen los días regados.
// - El día dura 40 minutos (el reloj del muelle) y cada 7 días cambia la
//   temporada: la semillería vende otras semillas.
// - Lo cosechado se guarda en el granero y se vende en la caja de envíos por la
//   moneda de la app (también con la app cerrada: se cobra al abrirla).
//
// Lo usan el servidor (decide todo lo que vale dinero) y la página (dibuja con
// los mismos números).

import { DAY_CYCLE_MS } from "./fishing";
import type { Placed, Room, Rot } from "./model";
import type { FarmExtra } from "./farm-extra";

export const FARM_PREFIX = "@granja:";
const GH_SUFFIX = "~inv";
export const farmId = (login: string): string => `${FARM_PREFIX}${login}`;
/** El invernadero de alguien (un cuarto aparte) */
export const greenhouseId = (login: string): string => `${FARM_PREFIX}${login}${GH_SUFFIX}`;
export const isFarm = (owner: string | null | undefined): owner is string => !!owner && owner.startsWith(FARM_PREFIX);
export const isGreenhouse = (owner: string | null | undefined): boolean => isFarm(owner) && owner.endsWith(GH_SUFFIX);
export const farmOwner = (owner: string): string => owner.slice(FARM_PREFIX.length).replace(GH_SUFFIX, "");
/** «f» la granja · «g» el invernadero */
export type FarmArea = "f" | "g";
export const areaOf = (owner: string): FarmArea => (isGreenhouse(owner) ? "g" : "f");

// ════════════════════ días, temporadas y clima ════════════════════

/** Número del día del juego (cambia cada 40 minutos, igual para todos) */
export const dayIndex = (now: number): number => Math.floor(now / DAY_CYCLE_MS);
/** Milisegundos para que empiece el día siguiente */
export const msToNextDay = (now: number): number => DAY_CYCLE_MS - (((now % DAY_CYCLE_MS) + DAY_CYCLE_MS) % DAY_CYCLE_MS);

export type Season = "primavera" | "verano" | "otono" | "invierno";
export const SEASONS: Season[] = ["primavera", "verano", "otono", "invierno"];
export const SEASON_DAYS = 7;
export const SEASON_INFO: Record<Season, { name: string; icon: string }> = {
  primavera: { name: "Primavera", icon: "🌸" },
  verano: { name: "Verano", icon: "☀️" },
  otono: { name: "Otoño", icon: "🍂" },
  invierno: { name: "Invierno", icon: "❄️" },
};
export const seasonOf = (day: number): Season => SEASONS[Math.floor(day / SEASON_DAYS) % SEASONS.length];
/** Día de la temporada (1 a 7) */
export const seasonDay = (day: number): number => (((day % SEASON_DAYS) + SEASON_DAYS) % SEASON_DAYS) + 1;

/** ¿Llueve ese día? (lo mismo para todos) */
export function isRainy(day: number): boolean {
  const h = Math.imul(day ^ 0x5bd1e995, 2654435761) >>> 0;
  const chance = seasonOf(day) === "primavera" ? 26 : seasonOf(day) === "verano" ? 14 : seasonOf(day) === "otono" ? 20 : 10;
  return h % 100 < chance;
}

// ════════════════════ cultivos ════════════════════

/** Cómo se dibuja la planta */
export type CropShape = "root" | "leafy" | "bush" | "trellis" | "tall" | "flower" | "ground" | "cactus" | "star";

export interface CropDef {
  id: string;
  name: string;
  emoji: string;
  /** Temporada en que se vende la semilla («todo» = siempre) */
  season: Season | "todo";
  /** Días regados para que esté lista */
  days: number;
  /** Vuelve a dar fruto: días para la siguiente cosecha */
  regrow?: number;
  /** Precio de una semilla */
  seed: number;
  /** Precio de venta (calidad normal) */
  sell: number;
  /** Probabilidad de sacar uno extra al cosechar */
  extra?: number;
  shape: CropShape;
  desc: string;
}

export const CROPS: CropDef[] = [
  // El «emoji» de cada cultivo es un carácter propio (U+E100…) que la fuente
  // del club dibuja con el fruto en pixel art (tools/crops-px.py).
  // primavera
  { id: "rabano", name: "Rábano", emoji: "\u{E100}", season: "primavera", days: 2, seed: 10, sell: 35, shape: "root", desc: "Rápido y picosito: ideal para empezar." },
  { id: "lechuga", name: "Lechuga", emoji: "\u{E101}", season: "primavera", days: 3, seed: 15, sell: 50, shape: "leafy", desc: "Fresca y crujiente." },
  { id: "papa", name: "Papa", emoji: "\u{E102}", season: "primavera", days: 4, seed: 25, sell: 80, extra: 0.25, shape: "root", desc: "A veces salen dos." },
  { id: "fresa", name: "Fresa", emoji: "\u{E103}", season: "primavera", days: 6, regrow: 3, seed: 80, sell: 90, shape: "bush", desc: "Vuelve a dar fresas cada 3 días." },
  { id: "coliflor", name: "Coliflor", emoji: "\u{E104}", season: "primavera", days: 8, seed: 70, sell: 250, shape: "leafy", desc: "Tarda, pero se vende muy bien." },
  // verano
  { id: "chile", name: "Chile", emoji: "\u{E105}", season: "verano", days: 4, regrow: 2, seed: 30, sell: 40, shape: "bush", desc: "Pica rico. Da chiles cada 2 días." },
  { id: "tomate", name: "Jitomate", emoji: "\u{E106}", season: "verano", days: 5, regrow: 3, seed: 40, sell: 60, shape: "trellis", desc: "Para la salsa. Vuelve a dar cada 3 días." },
  { id: "elote", name: "Elote", emoji: "\u{E107}", season: "verano", days: 7, regrow: 3, seed: 60, sell: 75, shape: "tall", desc: "Con limón, sal y chile. Da elotes cada 3 días." },
  { id: "girasol", name: "Girasol", emoji: "\u{E108}", season: "verano", days: 5, seed: 40, sell: 110, shape: "flower", desc: "Siempre mira al sol." },
  { id: "sandia", name: "Sandía", emoji: "\u{E109}", season: "verano", days: 8, seed: 80, sell: 300, shape: "ground", desc: "Enorme y dulce." },
  // otoño
  { id: "betabel", name: "Betabel", emoji: "\u{E10A}", season: "otono", days: 4, seed: 25, sell: 80, shape: "root", desc: "Morado por dentro y por fuera." },
  { id: "berenjena", name: "Berenjena", emoji: "\u{E10B}", season: "otono", days: 4, regrow: 3, seed: 30, sell: 50, shape: "bush", desc: "Vuelve a dar cada 3 días." },
  { id: "frijol", name: "Frijol", emoji: "\u{E10C}", season: "otono", days: 5, regrow: 3, seed: 40, sell: 55, shape: "trellis", desc: "Nunca falta en la mesa. Da cada 3 días." },
  { id: "cempasuchil", name: "Cempasúchil", emoji: "\u{E10D}", season: "otono", days: 5, seed: 40, sell: 120, shape: "flower", desc: "La flor del Día de Muertos." },
  { id: "uva", name: "Uva", emoji: "\u{E10E}", season: "otono", days: 7, regrow: 2, seed: 80, sell: 90, shape: "trellis", desc: "Da racimos cada 2 días." },
  { id: "calabaza", name: "Calabaza", emoji: "\u{E10F}", season: "otono", days: 9, seed: 90, sell: 350, shape: "ground", desc: "La más grande del huerto." },
  // invierno
  { id: "cebolla", name: "Cebolla", emoji: "\u{E110}", season: "invierno", days: 3, seed: 15, sell: 50, shape: "root", desc: "Te hace llorar de alegría." },
  { id: "zanahoria", name: "Zanahoria", emoji: "\u{E111}", season: "invierno", days: 3, seed: 20, sell: 60, shape: "root", desc: "Buena para la vista." },
  { id: "ajo", name: "Ajo", emoji: "\u{E112}", season: "invierno", days: 4, seed: 25, sell: 80, shape: "root", desc: "Espanta vampiros y resfriados." },
  { id: "nopal", name: "Nopal", emoji: "\u{E113}", season: "invierno", days: 6, regrow: 3, seed: 60, sell: 70, shape: "cactus", desc: "Aguanta todo. Da tunas cada 3 días." },
  // todo el año (rara y cara)
  { id: "estelar", name: "Fruta estelar", emoji: "\u{E114}", season: "todo", days: 12, seed: 800, sell: 1200, shape: "star", desc: "La joya de cualquier granja. Brilla de noche." },
];
export const CROP_BY_ID: Record<string, CropDef> = Object.fromEntries(CROPS.map((c) => [c.id, c]));

/** ¿Se vende hoy esa semilla? (con invernadero se venden todas) */
export const inSeason = (c: CropDef, day: number, greenhouse = false): boolean => greenhouse || c.season === "todo" || c.season === seasonOf(day);

export const HONEY_DAYS = 3;

// ════════════════════ calidad ════════════════════

export const QUALITIES = [
  { name: "Normal", mult: 1, star: "" },
  { name: "Plata", mult: 1.25, star: "★" },
  { name: "Oro", mult: 1.5, star: "★★" },
  { name: "Iridio", mult: 2, star: "★★★" },
];
export type Quality = 0 | 1 | 2 | 3;

// ════════════════════ abonos ════════════════════

export type FertId = "abono" | "premium" | "rapido";
export const FERTS: Array<{ id: FertId; name: string; emoji: string; desc: string; price: number; qty: number }> = [
  { id: "abono", name: "Abono", emoji: "🟤", desc: "Más probabilidad de calidad plata y oro", price: 100, qty: 5 },
  { id: "premium", name: "Abono premium", emoji: "🟡", desc: "Mucha más calidad; a veces sale de iridio", price: 300, qty: 5 },
  { id: "rapido", name: "Abono rápido", emoji: "⚡", desc: "El cultivo tarda 25% menos días", price: 200, qty: 5 },
];
export const FERT_BY_ID = Object.fromEntries(FERTS.map((f) => [f.id, f])) as Record<FertId, (typeof FERTS)[number]>;

// ════════════════════ construcción (se pone donde quieras en tu granja) ════════════════════

export type BuildGroup = "util" | "anim" | "mach" | "path" | "plant" | "bench" | "light" | "park" | "cafe" | "deco";
export const BUILD_GROUPS: Array<{ id: BuildGroup; name: string; emoji: string }> = [
  { id: "util", name: "Útiles", emoji: "🛠️" },
  { id: "anim", name: "Corrales", emoji: "🐔" },
  { id: "mach", name: "Máquinas", emoji: "⚙️" },
  { id: "path", name: "Caminos y cercas", emoji: "🧱" },
  { id: "plant", name: "Plantas", emoji: "🌳" },
  { id: "bench", name: "Bancas", emoji: "🪑" },
  { id: "light", name: "Luces", emoji: "🏮" },
  { id: "park", name: "Parque", emoji: "⛲" },
  { id: "cafe", name: "Cafetería", emoji: "☕" },
  { id: "deco", name: "Decoración", emoji: "🎀" },
];
export interface BuildDef {
  id: string;
  name: string;
  emoji: string;
  price: number;
  desc: string;
  group: BuildGroup;
  /** Solo se puede tener uno */
  one?: boolean;
  /** Se venden por montón (caminos, cercas) */
  bulk?: boolean;
  /** Cuántos puede tener cada granja como máximo (máquinas, corrales, colmenas) */
  max?: number;
}
const B = (group: BuildGroup, id: string, name: string, emoji: string, price: number, desc: string, extra: Partial<BuildDef> = {}): BuildDef => ({ id, name, emoji, price, desc, group, ...extra });
export const BUILDS: BuildDef[] = [
  // Útiles
  B("util", "sprinkler", "Aspersor", "💦", 1500, "Riega solo las 4 casillas de al lado, todos los días"),
  B("util", "sprinkler_q", "Aspersor de calidad", "💧", 4000, "Riega solo las 8 casillas de alrededor"),
  B("util", "sprinkler_i", "Aspersor de iridio", "🌊", 12000, "Riega solo 24 casillas (un cuadro de 5×5)"),
  B("util", "scarecrow", "Espantapájaros", "🧑‍🌾", 1000, "Aleja a los cuervos 8 casillas a la redonda"),
  B("util", "beehive", "Colmena", "🐝", 3000, "Da miel cada 3 días (tócala para sacarla)", { max: 8 }),
  B("util", "greenhouse", "Invernadero", "🏡", 100000, "Un cuarto aparte de 12×10: ahí todo crece solo sin regar, no llegan cuervos y puedes sembrar semillas de cualquier temporada", { one: true }),
  // Corrales (los animales se compran tocando el corral o en «Animales»)
  B("anim", "coop", "Gallinero", "🐔", 4000, "Casa para 4 gallinas o patos (3×2). Dan huevos todos los días si comen y los acaricias", { max: 3 }),
  B("anim", "barn_a", "Establo", "🐄", 10000, "Casa para 4 vacas, cabras u ovejas (4×3). Dan leche y lana", { max: 3 }),
  // Máquinas artesanales: lo que sale vale mucho más que lo crudo
  B("mach", "m_jar", "Frasco de conservas", "🫙", 2500, "Fruta → mermelada · verdura → conserva (en 1 día). Vale 1.5 veces + 40", { max: 12 }),
  B("mach", "m_keg", "Barril de fermentar", "🛢️", 4000, "Fruta → vino (2 días, vale el doble) · verdura → jugo · miel → hidromiel", { max: 12 }),
  B("mach", "m_mayo", "Máquina de mayonesa", "🥚", 2000, "Huevo → mayonesa en ¼ de día", { max: 4 }),
  B("mach", "m_cheese", "Prensa de queso", "🧀", 3000, "Leche → queso en ¼ de día", { max: 4 }),
  B("mach", "m_loom", "Telar", "🧵", 5000, "Lana → tela en ¼ de día", { max: 4 }),
  // Caminos y cercas
  B("path", "path_dirt", "Camino de tierra", "🟫", 15, "Para dividir tus siembras y caminar entre ellas", { bulk: true }),
  B("path", "path_gravel", "Camino de grava", "⚪", 25, "Piedritas sueltas, como de rancho", { bulk: true }),
  B("path", "path_stone", "Camino de piedra", "🪨", 35, "Un caminito más bonito", { bulk: true }),
  B("path", "path_flag", "Camino de lajas", "🔘", 40, "Piedras claras y planas", { bulk: true }),
  B("path", "path_brick", "Camino de ladrillo", "🧱", 45, "Elegante, para la entrada", { bulk: true }),
  B("path", "path_wood", "Tarima de madera", "🪵", 55, "Duela para un patio o un muellecito", { bulk: true }),
  B("path", "fence_wood", "Cerca de madera", "🪵", 50, "Encierra o separa tus siembras (gírala para cambiar el lado)", { bulk: true }),
  B("path", "fence_white", "Cerca blanca", "🤍", 80, "Como de rancho bonito", { bulk: true }),
  B("path", "hedge", "Seto", "🌿", 90, "Una pared de hojas bien recortada", { bulk: true }),
  B("path", "fence_stone", "Muro de piedra", "🧱", 110, "Bajito, con musgo encima", { bulk: true }),
  // Árboles frutales (de verdad: dan fruta)
  B("plant", "ft_chabacano", "Chabacano", "🍑", 2000, "Árbol frutal: da chabacanos en primavera (crece en 7 días)"),
  B("plant", "ft_cerezo", "Cerezo frutal", "🍒", 3400, "Árbol frutal: da cerezas en primavera (crece en 7 días)"),
  B("plant", "ft_naranjo", "Naranjo", "🍊", 4000, "Árbol frutal: da naranjas en verano (crece en 7 días)"),
  B("plant", "ft_durazno", "Duraznero", "🍑", 6000, "Árbol frutal: da duraznos en verano (crece en 7 días)"),
  B("plant", "ft_manzano", "Manzano frutal", "🍎", 4000, "Árbol frutal: da manzanas en otoño (crece en 7 días)"),
  B("plant", "ft_granado", "Granado", "🔴", 6000, "Árbol frutal: da granadas en otoño (crece en 7 días)"),
  // Plantas de adorno
  B("plant", "dc_tulips", "Tulipanes", "🌷", 150, "Un macizo de tulipanes de colores"),
  B("plant", "dc_lavender", "Lavanda", "💜", 180, "Matitas moradas que huelen rico"),
  B("plant", "dc_sunflowers", "Girasoles", "🌻", 220, "Tres girasoles altos"),
  B("plant", "dc_rosebush", "Rosal", "🌹", 260, "Un arbusto lleno de rosas"),
  B("plant", "dc_flowerpot", "Maceta con flores", "🪴", 120, "De barro, para la entrada de la casa"),
  B("plant", "dc_bush", "Arbusto", "🌳", 100, "Redondito, con unas moras"),
  B("plant", "dc_tree", "Árbol", "🌳", 800, "Para dar sombra"),
  B("plant", "dc_pine", "Pino", "🌲", 700, "Siempre verde"),
  B("plant", "dc_appletree", "Manzano", "🍎", 1500, "Lleno de manzanas rojas"),
  B("plant", "dc_cherry", "Cerezo en flor", "🌸", 2500, "Rosa todo el año"),
  // Decoración
  B("deco", "dc_rock", "Piedras", "🪨", 60, "Unas rocas para darle naturalidad"),
  B("deco", "dc_stump", "Tocón", "🪵", 120, "Lo que quedó de un árbol viejo"),
  B("deco", "dc_haybale", "Paca de paja", "🌾", 80, "Puro rancho"),
  B("deco", "dc_barrel", "Barril", "🛢️", 150, "De madera, con aros de metal"),
  B("deco", "dc_crates", "Cajas de madera", "📦", 120, "Apiladas, como recién llegadas"),
  B("deco", "dc_pumpkins", "Calabazas", "🎃", 300, "Un montoncito de calabazas"),
  B("deco", "dc_wheelbarrow", "Carretilla", "🛒", 400, "Con tierra adentro"),
  B("deco", "dc_mailbox", "Buzón", "📫", 300, "Para la entrada de tu granja"),
  B("deco", "dc_sign", "Letrero de madera", "🪧", 200, "Para marcar tus siembras"),
  B("light", "dc_lamp", "Farol", "🏮", 600, "Tócalo para prenderlo: alumbra en la noche"),
  B("light", "dc_campfire", "Fogata", "🔥", 500, "Tócala para prenderla: calientita en la noche"),
  B("bench", "dc_bench", "Banca", "🪑", 600, "Para sentarse a ver crecer las siembras"),
  B("bench", "dc_bench_log", "Banca de tronco", "🪵", 400, "Medio tronco sobre dos tocones"),
  B("bench", "dc_bench_green", "Banca verde", "🪑", 700, "De parque, pintada de verde"),
  B("bench", "dc_bench_white", "Banca blanca", "🪑", 700, "Blanca, de jardín"),
  B("bench", "dc_bench_dark", "Banca de nogal", "🪑", 900, "Madera oscura con descansabrazos"),
  B("bench", "dc_bench_stone", "Banca de piedra", "🪨", 1200, "Tallada en piedra, con musgo"),
  B("bench", "dc_bench_royal", "Banca real", "🪑", 2500, "Con cojín rojo y marco dorado"),
  B("park", "ex_swing", "Columpio", "🛝", 1800, "De madera, con dos asientos"),
  B("park", "ex_seesaw", "Subibaja", "⚖️", 1200, "Un tablón sobre un tronco"),
  B("park", "ex_well", "Pozo de los deseos", "🪣", 3500, "Piedra, techito de tejas y su cubeta"),
  B("park", "ex_gazebo", "Glorieta", "⛲", 6000, "Piso de piedra, seis postes y techo morado"),
  B("deco", "ex_haybale", "Paca de paja", "🌾", 300, "Para sentarse en el campo"),
  B("light", "ex_lantern_post", "Farol de gancho", "🏮", 900, "Un farol que cuelga y alumbra de noche"),
  B("park", "ex_rose_arch", "Arco de rosas", "🌹", 1500, "Se puede pasar por debajo"),
  B("park", "ex_knight_statue", "Estatua de caballero", "🗿", 4000, "Con escudo y espada en alto"),
  B("park", "ex_banner", "Estandarte", "🚩", 1200, "Con el escudo de armas del reino"),
  B("cafe", "ex_cafe_table", "Mesa con sombrilla", "☕", 1400, "Café y pan bajo una sombrilla de rayas"),
  B("cafe", "ex_cafe_chair", "Silla de terraza", "🪑", 500, "De respaldo alto con cojín rojo"),
  B("cafe", "ex_stool", "Banquito de madera", "🪑", 300, "Redondo, de tres patas, para la barra o la terraza"),
  B("cafe", "ex_trestle", "Mesa de caballete", "🧀", 1100, "Con pan, queso, manzana y tarros"),
  B("cafe", "ex_menu_board", "Pizarrón del menú", "📋", 600, "Para anunciar el café del día"),
  B("plant", "ex_planter", "Jardinera", "🌷", 400, "Caja de madera con flores"),
  B("cafe", "ex_food_cart", "Carreta de pan y café", "🛒", 2500, "Con toldo de rayas y ruedas"),
  B("light", "ex_string_lights", "Guirnalda de farolitos", "✨", 1300, "Farolitos de colores entre dos postes"),
  B("cafe", "ex_barrel_table", "Barril-mesa", "🍺", 700, "Un barril de pie con tarros encima"),
  B("cafe", "dc_picnic", "Mesa de picnic", "🧺", 900, "Con mantel de cuadros"),
  B("park", "dc_birdbath", "Bebedero de pájaros", "🐦", 700, "Con un pajarito de visita"),
  B("park", "dc_gnome", "Gnomo de jardín", "🧙", 800, "Cuida tus siembras (dicen)"),
  B("park", "dc_flamingo", "Flamenco de plástico", "🦩", 450, "Rosa y elegante"),
  B("park", "dc_well", "Pozo", "🪣", 2000, "Uno propio, de piedra"),
  B("park", "dc_pond", "Estanque", "🐸", 3500, "Agua con hojas de lirio (2×2, se camina alrededor)"),
  B("park", "dc_windmill", "Molino de viento", "🌬️", 12000, "Enorme, para que tu granja se vea desde lejos (2×2)"),
  B("park", "dc_statue", "Estatua de oro", "🏆", 50000, "Solo para los mejores granjeros", { one: true }),
];
/** Lo que solo sirve afuera (no en el invernadero) */
export const OUTDOOR_ONLY = new Set(["sprinkler", "sprinkler_q", "sprinkler_i", "scarecrow", "beehive", "greenhouse", "dc_windmill", "coop", "barn_a"]);
export const BUILD_BY_ID: Record<string, BuildDef> = Object.fromEntries(BUILDS.map((b) => [b.id, b]));

/** Casillas que riega cada aspersor (alrededor de él) */
export function sprinklerReach(id: string): Array<[number, number]> {
  if (id === "sprinkler")
    return [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
  const r = id === "sprinkler_i" ? 2 : id === "sprinkler_q" ? 1 : 0;
  const out: Array<[number, number]> = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx || dy) out.push([dx, dy]);
  return out;
}
export const SCARECROW_RADIUS = 8;

// ════════════════════ herramientas ════════════════════

export type ToolId = "hoe" | "can" | "sickle" | "barn";
export interface ToolDef {
  id: ToolId;
  name: string;
  emoji: string;
  levels: string[];
  prices: number[];
  effect: (lvl: number) => string;
}
/** Granero: cuántas cosas caben */
export const BARN_SIZE = [100, 250, 500, 1000, 2500];
/** Hasta cuántas casillas de distancia llega cada nivel de herramienta (se trabaja de una en una) */
export const REACH = [1, 2, 3, 5];
const far = (l: number) => (REACH[l] === 1 ? "en la casilla de al lado" : `hasta a ${REACH[l]} casillas de distancia`);
export const TOOLS: ToolDef[] = [
  { id: "hoe", name: "Azada", emoji: "⛏️", levels: ["Azada básica", "Azada de cobre", "Azada de acero", "Azada de oro"], prices: [0, 1500, 5000, 15000], effect: (l) => `Labra, siembra, abona y quita ${far(l)}` },
  { id: "can", name: "Regadera", emoji: "💧", levels: ["Regadera básica", "Regadera de cobre", "Regadera de acero", "Regadera de oro"], prices: [0, 1500, 5000, 15000], effect: (l) => `Riega ${far(l)}` },
  { id: "sickle", name: "Hoz", emoji: "🌾", levels: ["Hoz básica", "Hoz de cobre", "Hoz de acero", "Hoz de oro"], prices: [0, 1200, 4000, 12000], effect: (l) => `Cosecha ${far(l)}${l >= 2 ? " · a veces sale doble" : ""}` },
  { id: "barn", name: "Granero", emoji: "🛖", levels: ["Granero chico", "Granero mediano", "Granero grande", "Granero enorme", "Granero gigante"], prices: [0, 1500, 5000, 15000, 40000], effect: (l) => `Caben ${BARN_SIZE[l].toLocaleString("es-MX")} cosas cosechadas` },
];
export const TOOL_BY_ID = Object.fromEntries(TOOLS.map((t) => [t.id, t])) as Record<ToolId, ToolDef>;
/** Distancia entre dos casillas (también en diagonal cuenta 1) */
export const tileDist = (ax: number, ay: number, bx: number, by: number): number => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

// ════════════════════ nivel de granjero ════════════════════

export const LEVEL_XP = [0, 60, 180, 400, 750, 1200, 1800, 2600, 3600, 5000];
export const MAX_LEVEL = LEVEL_XP.length;
export function levelOf(xp: number): number {
  let l = 1;
  for (let k = 0; k < LEVEL_XP.length; k++) if (xp >= LEVEL_XP[k]) l = k + 1;
  return l;
}
/** Experiencia por cosechar uno */
export const xpOf = (c: CropDef): number => Math.max(1, Math.round(c.days * 1.5 + c.sell / 40));

/** Probabilidades de calidad al cosechar (según el nivel y el abono) */
export function qualityChances(level: number, fert?: FertId): { silver: number; gold: number; iridium: number } {
  const f = fert === "abono" ? 1 : fert === "premium" ? 2 : 0;
  return {
    iridium: f === 2 ? 0.03 + 0.006 * level : 0,
    gold: 0.02 + 0.012 * level + [0, 0.06, 0.14][f],
    silver: 0.1 + 0.02 * level + [0, 0.14, 0.2][f],
  };
}
export function rollQuality(level: number, fert: FertId | undefined, r: number): Quality {
  const c = qualityChances(level, fert);
  if (r < c.iridium) return 3;
  if (r < c.iridium + c.gold) return 2;
  if (r < c.iridium + c.gold + c.silver) return 1;
  return 0;
}
export const sellPrice = (c: { sell: number }, q: Quality): number => Math.max(1, Math.round(c.sell * QUALITIES[q].mult));
// ════════════════════ el mapa: la casa, los puestos y los terrenos ════════════════════

export const FARM_W = 64;
export const FARM_D = 46;
export const MAX_PLOTS = 10;
export const LAND = 11;
/** Precio de cada terreno de 11×11 */
export const PLOT_PRICES = [5000, 8000, 12000, 18000, 26000, 36000, 50000, 70000, 95000, 125000];
/** Esquina de cada terreno: dos filas de cinco, con caminos entre ellos */
export const PLOTS: Array<[number, number]> = Array.from({ length: MAX_PLOTS }, (_, k) => [2 + (k % 5) * 12, 11 + Math.floor(k / 5) * 12] as [number, number]);
export function plotAt(x: number, y: number): number {
  for (let k = 0; k < PLOTS.length; k++) {
    const [px, py] = PLOTS[k];
    if (x >= px && x < px + LAND && y >= py && y < py + LAND) return k;
  }
  return -1;
}
export const plotCenter = (k: number): [number, number] => [PLOTS[k][0] + 5, PLOTS[k][1] + 5];

/** Invernadero por dentro: se siembra en todo menos la orilla */
export const GH_W = 14;
export const GH_D = 12;
export const ghPlantable = (x: number, y: number): boolean => x >= 1 && x <= GH_W - 2 && y >= 1 && y <= GH_D - 2;

/** Caminos fijos: de la casa a los puestos y alrededor de los terrenos */
export function isPath(x: number, y: number): boolean {
  if (x === 4 && y >= 5 && y <= 9) return true;
  if (y === 9 && x >= 4 && x <= 24) return true;
  if ((y === 10 || y === 22 || y === 34) && x >= 1 && x <= 62) return true;
  if ((x === 1 || x === 13 || x === 25 || x === 37 || x === 49 || x === 61 || x === 62) && y >= 10 && y <= 34) return true;
  return false;
}
/** Estanque abajo a la izquierda */
const POND = new Set<string>();
for (let x = 3; x <= 11; x++) for (let y = 37; y <= 42; y++) if (!((x === 3 || x === 11) && (y === 37 || y === 42))) POND.add(`${x},${y}`);
export const isPondTile = (x: number, y: number): boolean => POND.has(`${x},${y}`);
export const isBuildablePath = isPath;

/** Los muebles fijos (no se mueven): uid menores a este */
export const FIXED_UID = 1000;
export const FARM_SPOTS = { house: [3, 2], bin: [9, 7], seeds: [13, 7], shed: [17, 7] } as const;

/** Lo de la granja que no se puede guardar (solo mover): sin eso no se puede jugar */
export const FIXED_ESSENTIAL = new Set(["farmhouse", "shipping_bin", "seed_stall", "tool_shed", "pet_bowl"]);
/** Lo de la granja que sí se puede guardar: pasa a tus cosas como su versión de la tienda */
export const FIXED_KEEP: Record<string, string> = { well: "dc_well", haybale: "dc_haybale", lamp_post: "dc_lamp", tree: "dc_tree", pine: "dc_pine", bush: "dc_bush", rock: "dc_rock", flowers: "dc_tulips" };

/**
 * Lo que trae la granja: casa, puestos, pozo, faroles, letreros y el bosque.
 * Cada cosa tiene siempre el mismo número (uid) para que el jugador la pueda
 * mover (se guarda dónde la dejó) o guardar (y ponerla donde quiera).
 */
export function fixedItems(f: FarmProfile, today = -1): Placed[] {
  const items: Placed[] = [];
  const moved = f.fixedPos ?? {};
  const gone = new Set(f.fixedGone ?? []);
  const put = (uid: number, id: string, x: number, y: number, r: Rot = 0, on?: boolean) => {
    if (gone.has(uid)) return;
    const m = moved[uid];
    items.push({ uid, id, x: m ? m.x : x, y: m ? m.y : y, r: m ? m.r : r, ...(on ? { on } : {}) });
  };
  put(1, "farmhouse", 3, 2);
  put(2, "shipping_bin", FARM_SPOTS.bin[0], FARM_SPOTS.bin[1]);
  put(3, "seed_stall", FARM_SPOTS.seeds[0], FARM_SPOTS.seeds[1]);
  put(4, "tool_shed", FARM_SPOTS.shed[0], FARM_SPOTS.shed[1]);
  put(5, "well", 22, 5);
  put(6, "haybale", 7, 3);
  put(7, "haybale", 8, 3);
  put(8, "haybale", 7, 4);
  [8, 20, 32, 44, 56].forEach((x, i) => put(9 + i, "lamp_post", x, 8, 0, true));
  // El plato de la mascota (con agua si ya se lo llenaste hoy)
  if (f.pet) put(14, "pet_bowl", 6, 6, 0, f.pet.bowl === today);
  // Letreros de los terrenos que faltan (esos no se mueven: marcan el terreno)
  for (let k = f.plots; k < MAX_PLOTS; k++) {
    const [cx, cy] = plotCenter(k);
    items.push({ uid: 20 + k, id: k === f.plots ? "sale_sign" : "sale_sign_off", x: cx, y: cy, r: 0 });
  }
  // Bosque alrededor (siempre igual)
  const deco = ["pine", "tree", "pine", "bush", "tree", "pine", "rock", "flowers"];
  const seen = new Set<string>();
  const tree = (x: number, y: number, k: number) => {
    const key = `${x},${y}`;
    if (seen.has(key) || isPath(x, y) || POND.has(key) || plotAt(x, y) >= 0) return;
    seen.add(key);
    put(100 + seen.size, deco[k % deco.length], x, y);
  };
  let k = 0;
  for (let x = 0; x < FARM_W; x += 3) tree(x, 0, k++);
  for (let x = 27; x < FARM_W; x += 4) tree(x, 3 + (x % 3), k++);
  for (let y = 2; y < FARM_D; y += 3) tree(0, y, k++);
  for (let y = 1; y < FARM_D; y += 3) tree(FARM_W - 1, y, k++);
  for (let x = 13; x < FARM_W - 1; x += 3) tree(x, 36 + (x % 4), k++);
  for (let x = 1; x < FARM_W - 1; x += 4) tree(x, FARM_D - 1 - (x % 2), k++);
  return items;
}

// ════════════════════ lo que guarda cada jugador ════════════════════

export interface FarmTile {
  /** Labrada */
  till?: 1;
  /** Cultivo sembrado */
  c?: string;
  /** Días que ya creció */
  g?: number;
  /** Días que necesita (con el abono rápido son menos) */
  n?: number;
  /** Último día en que se regó */
  wd?: number;
  /** Abono puesto */
  f?: FertId;
}

export interface FarmProfile extends FarmExtra {
  plots: number;
  /** Lo que trae la granja y el jugador movió (uid → dónde) */
  fixedPos?: Record<string, { x: number; y: number; r: Rot }>;
  /** Lo que trae la granja y el jugador guardó (uids) */
  fixedGone?: number[];
  /** «x,y» (granja) o «g:x,y» (invernadero) → casilla labrada o sembrada */
  tiles: Record<string, FarmTile>;
  /** Lo que el jugador puso en su granja y en su invernadero */
  items: Placed[];
  gItems: Placed[];
  nextUid: number;
  /** Colmenas: uid → día en que tendrá miel */
  hives: Record<string, number>;
  tools: Record<ToolId, number>;
  seeds: Record<string, number>;
  fert: Record<FertId, number>;
  /** «cultivo:calidad» → cuántos */
  barn: Record<string, number>;
  /** Último día que ya se hizo crecer */
  day: number;
  xp: number;
  harvested: number;
  earned: number;
  /** Colección: cultivo → cuántos ha cosechado */
  dex: Record<string, number>;
  /** Lo que pasó mientras no estaba (cuervos, lluvia…) */
  news: Array<{ at: number; text: string }>;
}

/** Granja nueva: con un regalito para empezar */
export function emptyFarm(now: number): FarmProfile {
  return {
    plots: 0,
    tiles: {},
    items: [],
    gItems: [],
    nextUid: FIXED_UID,
    hives: {},
    tools: { hoe: 0, can: 0, sickle: 0, barn: 0 },
    seeds: { rabano: 15 },
    fert: { abono: 0, premium: 0, rapido: 0 },
    barn: {},
    day: dayIndex(now),
    xp: 0,
    harvested: 0,
    earned: 0,
    dex: {},
    news: [],
  };
}

/** Arregla perfiles viejos o incompletos */
export function fixFarm(f: FarmProfile, now: number): FarmProfile {
  const e = emptyFarm(now);
  const t = (f.tools ?? {}) as Partial<FarmProfile["tools"]>;
  f.plots = Math.max(0, Math.min(MAX_PLOTS, Math.floor(Number(f.plots) || 0)));
  f.tiles = f.tiles && typeof f.tiles === "object" ? f.tiles : {};
  // Casillas que ya no son de un terreno propio (o con un cultivo que ya no existe): fuera
  for (const [k, t] of Object.entries(f.tiles)) {
    const { area, x, y } = parseKey(k);
    const ok = area === "g" ? ghPlantable(x, y) : ownedTile(f, x, y);
    if (!ok || !t || typeof t !== "object") delete f.tiles[k];
    else if (t.c && !CROP_BY_ID[t.c]) f.tiles[k] = { till: 1 };
  }
  f.items = Array.isArray(f.items) ? f.items : [];
  f.gItems = Array.isArray(f.gItems) ? f.gItems : [];
  f.nextUid = Math.max(FIXED_UID, Number(f.nextUid) || FIXED_UID, ...[...f.items, ...f.gItems].map((i) => i.uid + 1));
  f.hives = f.hives && typeof f.hives === "object" ? f.hives : {};
  f.tools = { hoe: Math.min(3, t.hoe ?? 0), can: Math.min(3, t.can ?? 0), sickle: Math.min(3, t.sickle ?? 0), barn: Math.min(4, t.barn ?? 0) };
  f.seeds = f.seeds && typeof f.seeds === "object" ? f.seeds : {};
  const fe = (f.fert ?? {}) as Partial<FarmProfile["fert"]>;
  f.fert = { abono: fe.abono ?? 0, premium: fe.premium ?? 0, rapido: fe.rapido ?? 0 };
  f.barn = f.barn && typeof f.barn === "object" ? f.barn : {};
  f.day = Number.isFinite(f.day) ? f.day : e.day;
  f.xp = Number(f.xp) || 0;
  f.harvested = Number(f.harvested) || 0;
  f.earned = Number(f.earned) || 0;
  f.dex = f.dex && typeof f.dex === "object" ? f.dex : {};
  f.news = Array.isArray(f.news) ? f.news.slice(-12) : [];
  return f;
}

export const tileKey = (x: number, y: number, area: FarmArea = "f"): string => (area === "g" ? `g:${x},${y}` : `${x},${y}`);
export function parseKey(k: string): { area: FarmArea; x: number; y: number } {
  const g = k.startsWith("g:");
  const [x, y] = (g ? k.slice(2) : k).split(",").map(Number);
  return { area: g ? "g" : "f", x, y };
}
export const barnCount = (f: FarmProfile): number => Object.values(f.barn).reduce((s, n) => s + n, 0);
export const barnMax = (f: FarmProfile): number => BARN_SIZE[f.tools.barn] ?? BARN_SIZE[0];
export const hasGreenhouse = (f: FarmProfile): boolean => f.items.some((i) => i.id === "greenhouse");
/** ¿La casilla es de un terreno comprado? */
export const ownedTile = (f: FarmProfile, x: number, y: number): boolean => {
  const k = plotAt(x, y);
  return k >= 0 && k < f.plots;
};

/** La entrada: de la puerta de la granja a la casa y a los puestos (siempre libre) */
function isEntrance(x: number, y: number): boolean {
  if (x === 4 && y >= 5 && y <= 9) return true;
  if (y === 9 && x >= 4 && x <= 24) return true;
  return y === 10 && x >= 4 && x <= 6;
}
/** Por qué no se puede construir en esa casilla de la granja (afuera), o null si sí.
 *  Se puede en tus terrenos y también afuera de ellos (pasto, orillas, caminos entre
 *  terrenos…), pero no en terrenos que no has comprado, en el estanque, ni tapando la
 *  entrada a la casa y los puestos con algo que estorbe (ahí solo van cosas planas). */
export function buildWhy(plots: number, x: number, y: number, rug: boolean): string | null {
  if (x < 0 || y < 0 || x >= FARM_W || y >= FARM_D) return "Se sale de la granja";
  const k = plotAt(x, y);
  if (k >= 0) return k < plots ? null : "Ese terreno todavía no es tuyo";
  if (POND.has(`${x},${y}`)) return "Ahí está el estanque";
  if (!rug && isEntrance(x, y)) return "No tapes la entrada a la casa y los puestos (ahí solo van caminos)";
  return null;
}

/** Medidas de un mueble puesto (para no depender del catálogo aquí) */
export type SizeOf = (id: string) => { w: number; d: number; rug: boolean } | null;
export function coveredTiles(items: Placed[], sizeOf: SizeOf): Map<string, Placed> {
  const out = new Map<string, Placed>();
  for (const p of items) {
    const s = sizeOf(p.id);
    if (!s) continue;
    const [w, d] = p.r % 2 ? [s.d, s.w] : [s.w, s.d];
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) out.set(`${p.x + i},${p.y + j}`, p);
  }
  return out;
}

/** ¿Se puede sembrar ahí? (terreno propio o invernadero, sin nada puesto encima) */
export function plantable(f: FarmProfile, area: FarmArea, x: number, y: number, covered: Map<string, Placed>): boolean {
  if (covered.has(`${x},${y}`)) return false;
  return area === "g" ? ghPlantable(x, y) : ownedTile(f, x, y);
}

/** Casillas regadas por los aspersores de la granja */
export function sprinkled(f: FarmProfile): Set<string> {
  const out = new Set<string>();
  for (const p of f.items) if (p.id.startsWith("sprinkler")) for (const [dx, dy] of sprinklerReach(p.id)) out.add(`${p.x + dx},${p.y + dy}`);
  return out;
}
/** ¿Algún espantapájaros cuida esa casilla? */
export function guarded(f: FarmProfile, x: number, y: number): boolean {
  return f.items.some((p) => p.id === "scarecrow" && Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= SCARECROW_RADIUS);
}

/** ¿Esa casilla está regada ese día? (a mano, la lluvia, un aspersor o el invernadero) */
export function wateredOn(area: FarmArea, key: string, t: FarmTile, day: number, spr: Set<string>): boolean {
  if (area === "g") return true;
  return t.wd === day || isRainy(day) || spr.has(key);
}

export const isReady = (t: FarmTile): boolean => !!t.c && (t.g ?? 0) >= (t.n ?? CROP_BY_ID[t.c]?.days ?? 1);

/** Etapa para el dibujo: 0 recién sembrado · 1-3 creciendo · 4 listo */
export function stageOf(t: FarmTile): number {
  if (!t.c) return -1;
  if (isReady(t)) return 4;
  const n = t.n ?? CROP_BY_ID[t.c]?.days ?? 1;
  const g = t.g ?? 0;
  if (g <= 0) return 0;
  return Math.min(3, 1 + Math.floor((g / n) * 3));
}

/**
 * Hace pasar los días desde la última vez: crece lo que estuvo regado y, donde
 * no hay espantapájaros, a veces un cuervo se come algo. Devuelve los avisos.
 */
export function settleFarm(f: FarmProfile, now: number, rand: () => number): string[] {
  const today = dayIndex(now);
  const news: string[] = [];
  if (f.day >= today) return news;
  const from = Math.max(f.day, today - 60);
  const spr = sprinkled(f);
  let rained = 0;
  let grew = 0;
  const entries = Object.entries(f.tiles);
  // Aunque haya faltado muchos días, los cuervos se comen pocos (no se pierde todo)
  let crows = 0;
  for (let d = from; d < today; d++) {
    if (isRainy(d)) rained++;
    for (const [k, t] of entries) {
      if (!t.c || isReady(t)) continue;
      const { area } = parseKey(k);
      if (wateredOn(area, k, t, d, spr)) {
        t.g = (t.g ?? 0) + 1;
        grew++;
      }
    }
    // Los cuervos: solo afuera y lejos de los espantapájaros
    const open = Object.entries(f.tiles).filter(([k, t]) => {
      if (!t.c || isReady(t) || k.startsWith("g:")) return false;
      const { x, y } = parseKey(k);
      return !guarded(f, x, y);
    });
    if (crows < 4 && open.length >= 12 && rand() < 0.35) {
      const eat = Math.min(4 - crows, 1 + (open.length >= 60 && rand() < 0.5 ? 1 : 0));
      crows += eat;
      for (let i = 0; i < eat && open.length; i++) {
        const idx = Math.floor(rand() * open.length);
        const [k, t] = open.splice(idx, 1)[0];
        const name = CROP_BY_ID[t.c!]?.name ?? "cultivo";
        f.tiles[k] = { till: 1 };
        news.push(`🐦‍⬛ Un cuervo se comió tu ${name.toLowerCase()} (un espantapájaros los aleja 8 casillas a la redonda)`);
      }
    }
  }
  f.day = today;
  if (rained && grew) news.unshift(rained === 1 ? "🌧️ Llovió y se regaron tus cultivos" : `🌧️ Llovió ${rained} días: tus cultivos se regaron solos`);
  for (const text of news) f.news.push({ at: now, text });
  f.news = f.news.slice(-12);
  return news;
}

// ════════════════════ el cuarto de la granja (y el del invernadero) ════════════════════

/** Lo que se ve de cada cultivo: cuál y en qué etapa */
export interface CropView {
  c: string;
  s: number;
  /** Días regados que le faltan para cosecharse */
  l?: number;
  /** Ya está regado hoy */
  w?: 1;
}
/** Lo que se ve de un cultivo (y lo que le falta, para avisarle al jugador) */
export function cropView(area: FarmArea, key: string, t: FarmTile, today: number, spr: Set<string>): CropView {
  const n = t.n ?? CROP_BY_ID[t.c!]?.days ?? 1;
  return { c: t.c!, s: stageOf(t), l: Math.max(0, n - (t.g ?? 0)), ...(wateredOn(area, key, t, today, spr) ? { w: 1 as const } : {}) };
}

/** El piso de una casilla de la granja (según cómo está) */
export function tileFloor(f: FarmProfile, area: FarmArea, x: number, y: number, today: number, spr: Set<string>): string {
  const k = tileKey(x, y, area);
  const t = f.tiles[k];
  if (area === "g") {
    if (!ghPlantable(x, y)) return "floor_path";
    return t?.till || t?.c ? "floor_soil_wet" : "floor_plot";
  }
  const key = `${x},${y}`;
  if (POND.has(key)) return "floor_water";
  const p = plotAt(x, y);
  if (p >= 0) {
    if (p >= f.plots) return "floor_wild";
    if (t?.till || t?.c) return wateredOn("f", key, t, today, spr) ? "floor_soil_wet" : "floor_soil";
    return "floor_plot";
  }
  return isPath(x, y) ? "floor_path" : "floor_grass";
}

export function farmRoom(login: string, ownerName: string, f: FarmProfile, now: number, area: FarmArea = "f"): Room {
  const today = dayIndex(now);
  const spr = sprinkled(f);
  const tiles: Record<string, string> = {};
  const crops: Record<string, CropView> = {};
  const [W, D] = area === "g" ? [GH_W, GH_D] : [FARM_W, FARM_D];
  for (let x = 0; x < W; x++)
    for (let y = 0; y < D; y++) {
      tiles[`${x},${y}`] = tileFloor(f, area, x, y, today, spr);
      const t = f.tiles[tileKey(x, y, area)];
      if (t?.c) crops[`${x},${y}`] = cropView(area, tileKey(x, y, area), t, today, spr);
    }
  if (area === "g") {
    return {
      owner: greenhouseId(login),
      ownerName,
      name: `🏡 Invernadero de ${ownerName}`,
      floor: "floor_path",
      wall: "wall_glass",
      locked: false,
      items: f.gItems,
      w: GH_W,
      d: GH_D,
      zone: "granja",
      tiles,
      crops,
      nextUid: f.nextUid,
    };
  }
  const items = [...fixedItems(f, today), ...f.items];
  return {
    owner: farmId(login),
    ownerName,
    name: `🌾 Granja de ${ownerName}`,
    floor: "floor_grass",
    wall: "wall_harbor",
    locked: false,
    items,
    w: FARM_W,
    d: FARM_D,
    zone: "granja",
    tiles,
    noWalk: [...POND],
    outdoor: true,
    door: { x: 5, y: 10 },
    crops,
    rain: isRainy(today),
    nextUid: f.nextUid,
  };
}
