// Catálogo del hotel: muebles, ropa y estilos de cuarto.
//
// Cada cosa tiene un id que también es el nombre de su imagen en
// src/hotel/art/ (ver src/hotel/art/ARTE.md para las medidas). Los precios son
// en la divisa de la app (rupias) y el streamer los puede cambiar desde su app.
// Precio 0 = gratis para todos (no hace falta comprarlo).

/**
 * Dónde va cada prenda. Ropa: torso (top), piernas (bottom), pies (shoes).
 * Accesorios: cabeza (hat = gorros, headacc = diademas y moños), orejas,
 * cuello, muñecas y manos. El pelo también es una «prenda».
 */
export type WearSlot = "hair" | "top" | "bottom" | "shoes" | "hat" | "headacc" | "face" | "ear" | "neck" | "wrist" | "hand";

/** Ranuras que se pueden dejar vacías (accesorios) */
export const OPTIONAL_SLOTS: WearSlot[] = ["hat", "headacc", "face", "ear", "neck", "wrist", "hand"];
export const ALL_SLOTS: WearSlot[] = ["hair", "top", "bottom", "shoes", ...OPTIONAL_SLOTS];

export interface FurniDef {
  kind: "furni";
  id: string;
  name: string;
  price: number;
  /** Tamaño en casillas (ancho en x, fondo en y) sin rotar */
  size: [number, number];
  /** Se puede sentar */
  sit?: boolean;
  /** Altura del asiento en píxeles (dónde queda sentado el avatar; 16 si no se dice) */
  seat?: number;
  /** Se puede cruzar caminando aunque se dibuje parado (puertas de las paredes divisorias) */
  pass?: boolean;
  /** Va pegado al piso y se puede pisar (tapetes) */
  rug?: boolean;
  /** Maquinita de arcade: al tocarla se abre ese juego («*» = elegir juego) */
  arcade?: string;
  /** Se prende y apaga (doble toque): usa las imágenes «<id>_<giro>_on» */
  toggle?: boolean;
  /** Solo para zonas comunes (casino…): no se vende */
  zone?: boolean;
  /** Categoría para la tienda */
  cat: "sala" | "cuarto" | "cocina" | "deco" | "juegos" | "tapetes" | "paredes" | "granja";
  /** De la granja: se compra en la semillería y solo se pone en la granja */
  farm?: boolean;
}

export interface WearDef {
  kind: "wear";
  id: string;
  name: string;
  price: number;
  slot: WearSlot;
  /** La imagen es gris y se pinta del color que elija el jugador */
  tint: boolean;
  /**
   * Tiene un segundo color (otra hoja «<id>_2» en grises que se pinta aparte y va
   * encima): el número es el color con el que empieza (de PALETTE)
   */
  tint2?: number;
  /** Tiene tercer color (hoja «<id>_3»): el color con el que empieza */
  tint3?: number;
}

export interface StyleDef {
  kind: "floor" | "wall";
  id: string;
  name: string;
  price: number;
  /** Solo para zonas comunes: no se vende */
  zone?: boolean;
  /** Pintable: el dibujo viene en grises y el dueño elige el color (este es el de fábrica) */
  tint?: string;
  /** Piso de 2 × 2 casillas (imágenes <id>, <id>_q1, _q2, _q3) */
  quad?: boolean;
  /** Pared de 2 casillas (mural: imágenes <id>_l1 / <id>_r1 en las impares) */
  wide?: boolean;
  /** Grupo en la tienda */
  group?: string;
}

/** Molduras: van encima de cualquier pared (gratis) */
export interface TrimDef {
  id: string;
  name: string;
  /** Pintable (color de fábrica) */
  tint?: string;
}
export const TRIMS: TrimDef[] = [
  { id: "zocalo_madera", name: "Zoclo de madera" },
  { id: "zocalo_blanco", name: "Zoclo pintable", tint: "#ffffff" },
  { id: "zocalo_negro", name: "Zoclo negro" },
  { id: "moldura", name: "Molduras clásicas", tint: "#f4eee2" },
  { id: "lambrin_madera", name: "Lambrín de madera" },
  { id: "lambrin_blanco", name: "Lambrín pintable", tint: "#ffffff" },
  { id: "lambrin_azulejo", name: "Lambrín de azulejo" },
  { id: "lambrin_piedra", name: "Lambrín de piedra" },
  { id: "cenefa_flores", name: "Cenefa de rosas" },
  { id: "cenefa_grecas", name: "Cenefa de grecas" },
  { id: "guirnalda", name: "Guirnalda de luces" },
  { id: "enredadera", name: "Enredadera" },
  { id: "cuadros", name: "Cuadritos colgados" },
];
export const TRIM_BY_ID: Record<string, TrimDef> = Object.fromEntries(TRIMS.map((t) => [t.id, t]));


export type ItemDef = FurniDef | WearDef | StyleDef;

const F = (id: string, name: string, price: number, cat: FurniDef["cat"], size: [number, number] = [1, 1], extra: Partial<FurniDef> = {}): FurniDef => ({
  kind: "furni",
  id,
  name,
  price,
  size,
  cat,
  ...extra,
});
const W = (id: string, name: string, price: number, slot: WearSlot, tint = true): WearDef => ({ kind: "wear", id, name, price, slot, tint });
/** Prenda de dos colores (el segundo empieza en `c2`) */
const W2 = (id: string, name: string, price: number, slot: WearSlot, c2: number): WearDef => ({ kind: "wear", id, name, price, slot, tint: true, tint2: c2 });
/** Prenda de tres colores (el segundo empieza en `c2` y el tercero en `c3`) */
const W3 = (id: string, name: string, price: number, slot: WearSlot, c2: number, c3: number): WearDef => ({ kind: "wear", id, name, price, slot, tint: true, tint2: c2, tint3: c3 });

export const FURNI: FurniDef[] = [
  F("chair_wood", "Silla de madera", 150, "sala", [1, 1], { sit: true, seat: 18 }),
  F("chair_gamer", "Silla gamer", 900, "juegos", [1, 1], { sit: true, seat: 22 }),
  F("armchair", "Sillón", 500, "sala", [1, 1], { sit: true, seat: 14 }),
  F("sofa", "Sofá", 1200, "sala", [2, 1], { sit: true, seat: 20 }),
  F("beanbag", "Puf", 350, "sala", [1, 1], { sit: true, seat: 14 }),
  F("table_small", "Mesita", 250, "sala"),
  F("table_long", "Mesa larga", 700, "cocina", [2, 1]),
  F("bed", "Cama", 1500, "cuarto", [1, 2], { sit: true, seat: 16 }),
  F("bookshelf", "Librero", 800, "cuarto"),
  F("lamp", "Lámpara", 300, "deco", [1, 1], { toggle: true }),
  F("plant", "Planta", 200, "deco"),
  F("tv", "Tele", 1000, "sala", [1, 1], { toggle: true }),
  F("fridge", "Refri", 900, "cocina"),
  F("arcade", "Maquinita", 2500, "juegos", [1, 1], { toggle: true }),
  F("arcade_gatoman", "Arcade de Gatomán", 3000, "juegos", [1, 1], { arcade: "gatoman" }),
  F("arcade_bloquis", "Arcade de Bloquis", 3000, "juegos", [1, 1], { arcade: "bloquis" }),
  F("pc_desk", "Escritorio con PC", 2000, "juegos", [2, 1], { toggle: true }),
  F("speaker", "Bocina", 600, "juegos", [1, 1], { toggle: true }),
  F("trophy", "Trofeo", 3000, "deco"),
  F("fishbowl", "Pecera", 700, "deco"),
  F("duck", "Pato de hule gigante", 1800, "deco"),
  F("crate", "Caja", 100, "deco"),
  // Variantes de color
  F("bed_black", "Cama gótica", 1800, "cuarto", [1, 2], { sit: true, seat: 16 }),
  F("bed_pink", "Cama rosa", 1600, "cuarto", [1, 2], { sit: true, seat: 16 }),
  F("chair_gamer_blue", "Silla gamer azul", 900, "juegos", [1, 1], { sit: true, seat: 22 }),
  F("chair_gamer_pink", "Silla gamer rosa", 900, "juegos", [1, 1], { sit: true, seat: 22 }),
  F("chair_gamer_green", "Silla gamer verde", 900, "juegos", [1, 1], { sit: true, seat: 22 }),
  F("beanbag_blue", "Puf azul", 350, "sala", [1, 1], { sit: true, seat: 14 }),
  F("beanbag_pink", "Puf rosa", 350, "sala", [1, 1], { sit: true, seat: 14 }),
  F("beanbag_purple", "Puf morado", 350, "sala", [1, 1], { sit: true, seat: 14 }),
  F("lamp_pink", "Lámpara rosa", 300, "deco", [1, 1], { toggle: true }),
  F("lamp_mint", "Lámpara menta", 300, "deco", [1, 1], { toggle: true }),
  // Muebles y decoración nuevos
  F("bed_coffin", "Cama ataúd", 2500, "cuarto", [1, 2], { sit: true, seat: 12 }),
  F("neon_live", "Letrero de neón «VIVO»", 1500, "juegos", [1, 1], { toggle: true }),
  F("ring_light", "Aro de luz", 1200, "juegos", [1, 1], { toggle: true }),
  F("mic_stand", "Micrófono de pie", 800, "juegos"),
  F("guitar", "Guitarra eléctrica", 1400, "juegos"),
  F("jukebox", "Rocola", 3500, "juegos", [1, 1], { toggle: true }),
  F("vending", "Máquina de refrescos", 2800, "cocina", [1, 1], { toggle: true }),
  F("grandfather_clock", "Reloj de péndulo", 2200, "sala"),
  F("mirror", "Espejo de pie", 700, "cuarto"),
  F("candelabra", "Candelabro", 900, "deco", [1, 1], { toggle: true }),
  F("skull", "Calavera", 600, "deco"),
  F("pumpkin_lantern", "Calabaza de Halloween", 500, "deco", [1, 1], { toggle: true }),
  F("globe", "Globo terráqueo", 650, "deco"),
  F("bonsai", "Bonsái", 900, "deco"),
  F("cactus_pot", "Cactus en maceta", 250, "deco"),
  // Set gatito (negro, rosa y azul)
  F("cat_bed", "Cama gatito negro", 2200, "cuarto", [1, 2], { sit: true, seat: 16 }),
  F("cat_chair", "Sillón gatito negro", 1100, "sala", [1, 1], { sit: true, seat: 18 }),
  F("cat_nightstand", "Buró gatito negro", 500, "cuarto", [1, 1]),
  F("cat_shelf", "Librero gatito negro", 1300, "cuarto", [1, 1]),
  F("cat_lamp", "Lámpara gatito negro", 600, "deco", [1, 1], { toggle: true }),
  F("cat_candles", "Velas gatito negro", 400, "deco", [1, 1], { toggle: true }),
  F("cat_rug", "Tapete gatito negro", 700, "tapetes", [2, 2], { rug: true }),
  F("cat_cushion", "Cojín gatito negro", 250, "sala", [1, 1], { sit: true, seat: 8 }),
  F("cat_table", "Mesa de té gatito negro", 900, "cocina", [1, 1]),
  F("cat_figure", "Gatito dormido negro", 450, "deco", [1, 1]),
  F("cat_bed_pink", "Cama gatito rosa", 2200, "cuarto", [1, 2], { sit: true, seat: 16 }),
  F("cat_chair_pink", "Sillón gatito rosa", 1100, "sala", [1, 1], { sit: true, seat: 18 }),
  F("cat_nightstand_pink", "Buró gatito rosa", 500, "cuarto", [1, 1]),
  F("cat_shelf_pink", "Librero gatito rosa", 1300, "cuarto", [1, 1]),
  F("cat_lamp_pink", "Lámpara gatito rosa", 600, "deco", [1, 1], { toggle: true }),
  F("cat_candles_pink", "Velas gatito rosa", 400, "deco", [1, 1], { toggle: true }),
  F("cat_rug_pink", "Tapete gatito rosa", 700, "tapetes", [2, 2], { rug: true }),
  F("cat_cushion_pink", "Cojín gatito rosa", 250, "sala", [1, 1], { sit: true, seat: 8 }),
  F("cat_table_pink", "Mesa de té gatito rosa", 900, "cocina", [1, 1]),
  F("cat_figure_pink", "Gatito dormido rosa", 450, "deco", [1, 1]),
  F("cat_bed_blue", "Cama gatito azul", 2200, "cuarto", [1, 2], { sit: true, seat: 16 }),
  F("cat_chair_blue", "Sillón gatito azul", 1100, "sala", [1, 1], { sit: true, seat: 18 }),
  F("cat_nightstand_blue", "Buró gatito azul", 500, "cuarto", [1, 1]),
  F("cat_shelf_blue", "Librero gatito azul", 1300, "cuarto", [1, 1]),
  F("cat_lamp_blue", "Lámpara gatito azul", 600, "deco", [1, 1], { toggle: true }),
  F("cat_candles_blue", "Velas gatito azul", 400, "deco", [1, 1], { toggle: true }),
  F("cat_rug_blue", "Tapete gatito azul", 700, "tapetes", [2, 2], { rug: true }),
  F("cat_cushion_blue", "Cojín gatito azul", 250, "sala", [1, 1], { sit: true, seat: 8 }),
  F("cat_table_blue", "Mesa de té gatito azul", 900, "cocina", [1, 1]),
  F("cat_figure_blue", "Gatito dormido azul", 450, "deco", [1, 1]),
  // Paredes divisorias (para separar el cuarto en espacios)
  F("wall_seg", "Pared crema", 120, "paredes"),
  F("wall_corner", "Esquina de pared crema", 140, "paredes"),
  F("wall_win", "Pared con ventana crema", 220, "paredes"),
  F("wall_door", "Pared con puerta crema", 250, "paredes", [1, 1], { pass: true }),
  F("wall_seg_ladrillo", "Pared de ladrillo", 120, "paredes"),
  F("wall_corner_ladrillo", "Esquina de pared de ladrillo", 140, "paredes"),
  F("wall_win_ladrillo", "Pared con ventana de ladrillo", 220, "paredes"),
  F("wall_door_ladrillo", "Pared con puerta de ladrillo", 250, "paredes", [1, 1], { pass: true }),
  F("wall_seg_madera", "Pared de madera", 120, "paredes"),
  F("wall_corner_madera", "Esquina de pared de madera", 140, "paredes"),
  F("wall_win_madera", "Pared con ventana de madera", 220, "paredes"),
  F("wall_door_madera", "Pared con puerta de madera", 250, "paredes", [1, 1], { pass: true }),
  F("wall_seg_rosa", "Pared rosa", 120, "paredes"),
  F("wall_corner_rosa", "Esquina de pared rosa", 140, "paredes"),
  F("wall_win_rosa", "Pared con ventana rosa", 220, "paredes"),
  F("wall_door_rosa", "Pared con puerta rosa", 250, "paredes", [1, 1], { pass: true }),
  F("wall_seg_lavanda", "Pared lavanda", 120, "paredes"),
  F("wall_corner_lavanda", "Esquina de pared lavanda", 140, "paredes"),
  F("wall_win_lavanda", "Pared con ventana lavanda", 220, "paredes"),
  F("wall_door_lavanda", "Pared con puerta lavanda", 250, "paredes", [1, 1], { pass: true }),
  F("wall_seg_menta", "Pared menta", 120, "paredes"),
  F("wall_corner_menta", "Esquina de pared menta", 140, "paredes"),
  F("wall_win_menta", "Pared con ventana menta", 220, "paredes"),
  F("wall_door_menta", "Pared con puerta menta", 250, "paredes", [1, 1], { pass: true }),
  F("wall_seg_gris", "Pared gris oscuro", 120, "paredes"),
  F("wall_corner_gris", "Esquina de pared gris oscuro", 140, "paredes"),
  F("wall_win_gris", "Pared con ventana gris oscuro", 220, "paredes"),
  F("wall_door_gris", "Pared con puerta gris oscuro", 250, "paredes", [1, 1], { pass: true }),
  // Cocina: 4 estilos (las barras se unen solas)
  F("k_plain_rustico", "Barra de cocina rústica", 450, "cocina"),
  F("k_sink_rustico", "Fregadero rústica", 700, "cocina"),
  F("k_stove_rustico", "Estufa rústica", 1100, "cocina", [1, 1], { toggle: true }),
  F("k_coffee_rustico", "Barra con cafetera rústica", 800, "cocina", [1, 1], { toggle: true }),
  F("k_micro_rustico", "Barra con microondas rústica", 850, "cocina"),
  F("k_fridge_rustico", "Refri rústica", 1300, "cocina"),
  F("k_stool_rustico", "Banco de cocina rústica", 300, "cocina", [1, 1], { sit: true, seat: 26 }),
  F("k_plain_moderno", "Barra de cocina moderna", 450, "cocina"),
  F("k_sink_moderno", "Fregadero moderna", 700, "cocina"),
  F("k_stove_moderno", "Estufa moderna", 1100, "cocina", [1, 1], { toggle: true }),
  F("k_coffee_moderno", "Barra con cafetera moderna", 800, "cocina", [1, 1], { toggle: true }),
  F("k_micro_moderno", "Barra con microondas moderna", 850, "cocina"),
  F("k_fridge_moderno", "Refri moderna", 1300, "cocina"),
  F("k_stool_moderno", "Banco de cocina moderna", 300, "cocina", [1, 1], { sit: true, seat: 26 }),
  F("k_plain_retro", "Barra de cocina retro", 450, "cocina"),
  F("k_sink_retro", "Fregadero retro", 700, "cocina"),
  F("k_stove_retro", "Estufa retro", 1100, "cocina", [1, 1], { toggle: true }),
  F("k_coffee_retro", "Barra con cafetera retro", 800, "cocina", [1, 1], { toggle: true }),
  F("k_micro_retro", "Barra con microondas retro", 850, "cocina"),
  F("k_fridge_retro", "Refri retro", 1300, "cocina"),
  F("k_stool_retro", "Banco de cocina retro", 300, "cocina", [1, 1], { sit: true, seat: 26 }),
  F("k_plain_industrial", "Barra de cocina industrial", 450, "cocina"),
  F("k_sink_industrial", "Fregadero industrial", 700, "cocina"),
  F("k_stove_industrial", "Estufa industrial", 1100, "cocina", [1, 1], { toggle: true }),
  F("k_coffee_industrial", "Barra con cafetera industrial", 800, "cocina", [1, 1], { toggle: true }),
  F("k_micro_industrial", "Barra con microondas industrial", 850, "cocina"),
  F("k_fridge_industrial", "Refri industrial", 1300, "cocina"),
  F("k_stool_industrial", "Banco de cocina industrial", 300, "cocina", [1, 1], { sit: true, seat: 26 }),
  F("k_jars", "Repisa de frascos", 650, "cocina"),
  F("k_herbs", "Jardinera de hierbas", 350, "cocina"),
  F("k_trash", "Bote de basura", 150, "cocina"),
  F("k_water", "Garrafón de agua", 400, "cocina"),
  F("k_dining", "Mesa redonda de comedor", 900, "cocina"),
  F("k_bread", "Canasta de pan", 250, "cocina"),
  F("rug_round", "Tapete redondo", 400, "tapetes", [2, 2], { rug: true }),
  F("rug_stripes", "Tapete de rayas", 450, "tapetes", [2, 2], { rug: true }),
  F("rug_checker", "Tapete de cuadros", 500, "tapetes", [3, 2], { rug: true }),
];

export const WEAR: WearDef[] = [
  W("hair_short", "Pelo corto", 0, "hair"),
  W("hair_long", "Pelo largo", 0, "hair"),
  W("hair_spiky", "Pelo en picos", 300, "hair"),
  W("hair_curly", "Pelo chino", 300, "hair"),
  W("hair_bun", "Chongo", 300, "hair"),
  W("hair_mohawk", "Mohicano", 800, "hair"),
  W("top_tee", "Playera", 0, "top"),
  W("top_hoodie", "Sudadera", 400, "top"),
  W("top_jacket", "Chamarra", 700, "top"),
  W("top_stripes", "Playera de rayas", 350, "top"),
  W("top_suit", "Traje", 1500, "top"),
  W("bottom_pants", "Pantalón", 0, "bottom"),
  W("bottom_shorts", "Shorts", 0, "bottom"),
  W("bottom_skirt", "Falda", 300, "bottom"),
  W("shoes_sneakers", "Tenis", 0, "shoes"),
  W("shoes_boots", "Botas", 400, "shoes"),
  W("hat_cap", "Gorra", 500, "hat"),
  W("hat_beanie", "Gorro", 400, "hat"),
  W("hat_crown", "Corona", 5000, "hat", false),
  W("hat_headphones", "Audífonos", 1200, "hat"),
  // Accesorios
  W("acc_cat_ears", "Orejas de gato", 600, "headacc"),
  W("acc_bow", "Moño", 300, "headacc"),
  W("acc_flower", "Flor", 250, "headacc"),
  W("acc_horns", "Cuernitos", 800, "headacc"),
  W("acc_halo", "Aureola", 2500, "headacc", false),
  W("acc_hoops", "Aretes de aro", 300, "ear"),
  W("acc_star_earrings", "Aretes de estrella", 450, "ear"),
  W("acc_scarf", "Bufanda", 400, "neck"),
  W("acc_bowtie", "Corbatín", 350, "neck"),
  W("acc_chain", "Cadena de oro", 1500, "neck", false),
  W("acc_watch", "Reloj", 500, "wrist"),
  W("acc_bracelets", "Pulseras", 300, "wrist"),
  W("acc_balloon", "Globo", 200, "hand"),
  W("acc_mic", "Micrófono", 800, "hand", false),
  W("acc_sword", "Espada de madera", 700, "hand", false),
  W("acc_coffee", "Café", 150, "hand", false),
  W("acc_wand", "Varita mágica", 1200, "hand", false),
  // ── más ropa (varias con dos colores) ──
  W2("top_hoodie_open", "Sudadera abierta", 650, "top", 4),
  // Ropa medieval
  W2("top_tunic", "Túnica", 400, "top", 1),
  W2("top_robe", "Túnica de mago", 1500, "top", 3),
  W2("top_apron", "Camisa con mandil", 450, "top", 4),
  W("top_armor", "Armadura de malla", 2500, "top"),
  W("hat_hood", "Capucha", 600, "hat"),
  W("hat_wizard", "Sombrero de mago", 1800, "hat"),
  W("hat_helmet", "Yelmo", 1600, "hat"),
  W2("top_jersey", "Jersey deportivo", 550, "top", 4),
  W2("top_flannel", "Camisa de cuadros", 600, "top", 0),
  W2("top_sweater", "Suéter con franja", 500, "top", 4),
  W2("top_varsity", "Chamarra universitaria", 900, "top", 4),
  W("top_tank", "Camiseta sin mangas", 250, "top"),
  W2("bottom_track", "Pants deportivo", 450, "bottom", 4),
  W("bottom_ripped", "Jeans rotos", 400, "bottom"),
  W2("shoes_hightops", "Tenis de bota", 600, "shoes", 4),
  W("shoes_sandals", "Sandalias", 200, "shoes"),
  W2("hat_snapback", "Gorra de dos colores", 650, "hat", 0),
  W("hat_bucket", "Gorro de pescador", 450, "hat"),
  W("hat_pirate", "Sombrero pirata", 3000, "hat", false),
  W2("acc_sunglasses", "Lentes de sol", 700, "headacc", 0),
  W2("acc_scarf_stripes", "Bufanda de rayas", 500, "neck", 4),
  W("acc_fishing_rod", "Caña de pescar", 900, "hand", false),
  W("hair_ponytail", "Cola de caballo", 300, "hair"),
  W2("hair_twotone", "Pelo largo de dos colores", 700, "hair", 3),
  // Góticos (los de dos colores traen su segundo color)
  W2("top_goth_crop", "Top gótico con escote", 750, "top", 5),
  W2("top_goth_corset", "Blusa con corsé", 900, "top", 0),
  W2("top_goth_coat", "Gabardina gótica", 1400, "top", 3),
  W2("top_goth_band", "Playera de banda", 450, "top", 4),
  W2("bottom_goth_pleated", "Minifalda con medias de rayas", 850, "bottom", 4),
  W2("bottom_goth_plaid", "Falda escocesa", 600, "bottom", 0),
  W2("bottom_goth_skullbelt", "Minifalda con cinturón de cráneo", 950, "bottom", 4),
  W("bottom_goth_chains", "Pantalón con cadenas", 650, "bottom"),
  W2("shoes_goth_platform", "Botas de plataforma con picos", 1100, "shoes", 0),
  W2("hair_goth_messy", "Pelo despeinado con antenita", 700, "hair", 9),
  W2("hair_goth_bangs", "Lacio con fleco y mechón", 700, "hair", 5),
  // Las versiones de antes (al streamer le gustaban): conviven con las nuevas
  W("hair_curly_classic", "Pelo en flamas clásico", 300, "hair"),
  W2("hair_goth_messy_classic", "Despeinado con antenita clásico", 700, "hair", 9),
  W2("hair_twintails", "Coletas grandes con moños", 800, "hair", 5),
  W2("top_blouse_tie", "Blusa de uniforme con corbata", 600, "top", 5),
  // ── 20 peinados nuevos (10 de mujer y 10 de hombre) ──
  W("hair_w_bob", "Bob en campana con fleco", 500, "hair"),
  W("hair_w_pixie", "Pixie con fleco de lado", 500, "hair"),
  W("hair_w_waves", "Largo ondulado", 700, "hair"),
  W2("hair_w_side_braid", "Trenza de lado con listón", 700, "hair", 5),
  W2("hair_w_high_pony", "Cola alta con liga", 600, "hair", 5),
  W("hair_w_space_buns", "Dos chongos", 600, "hair"),
  W("hair_w_hime", "Lacio de princesa", 700, "hair"),
  W("hair_w_big_curls", "Rizos esponjados", 700, "hair"),
  W2("hair_w_half_up", "Medio recogido con moñito", 600, "hair", 5),
  W2("hair_w_low_braids", "Dos trenzas bajas", 700, "hair", 5),
  W("hair_m_buzz", "Rapado", 300, "hair"),
  W("hair_m_undercut", "Undercut", 600, "hair"),
  W("hair_m_quiff", "Copete", 600, "hair"),
  W("hair_m_messy", "Despeinado", 500, "hair"),
  W("hair_m_side_part", "Raya de lado", 500, "hair"),
  W2("hair_m_manbun", "Chongo de hombre", 600, "hair", 0),
  W("hair_m_shaggy", "Melena desfilada", 600, "hair"),
  W("hair_m_slick", "Engominado", 500, "hair"),
  W("hair_m_twists", "Twists", 600, "hair"),
  W("hair_m_wolf", "Corte lobo", 700, "hair"),
  W3("hair_calico", "Pelo carey (tres colores)", 900, "hair", 6, 4),
  W("hair_flip_bob", "Bob con puntas hacia afuera", 700, "hair"),
  // ── peinados con aire de RPG ──
  W("hair_rpg_knight", "Melena de caballero", 700, "hair"),
  W("hair_rpg_adventurer", "Picos de aventurero", 700, "hair"),
  W2("hair_rpg_warrior", "Cola de guerrera", 800, "hair", 5),
  W("hair_rpg_mage", "Melena de hechicero", 800, "hair"),
  W("hair_rpg_bard", "Rizos de bardo", 700, "hair"),
  W("hair_rpg_thief", "Fleco de ladrón", 700, "hair"),
  W2("hat_goth_witch", "Sombrero de bruja", 1200, "hat", 9),
  W2("acc_goth_horns", "Cuernos de carnero con pompones", 1500, "headacc", 5),
  W("acc_goth_cross", "Aretes de cruz", 400, "ear"),
  W("acc_goth_choker", "Gargantilla con picos", 500, "neck"),
  W2("acc_goth_cape", "Capa de vampiro", 1600, "neck", 5),
  W2("acc_goth_warmers", "Mangas de rayas con picos", 650, "wrist", 4),
  W2("acc_goth_rose", "Rosa negra", 350, "hand", 7),
  W2("acc_goth_parasol", "Sombrilla de encaje", 1000, "hand", 4),
  // Cara: maquillajes y nariz de payaso
  W("face_clown_nose", "Nariz de payaso", 400, "face"),
  W2("face_clown", "Maquillaje de payasita", 900, "face", 5),
  W("face_blush", "Chapitas", 200, "face"),
  W2("face_goth", "Labios oscuros con delineado", 450, "face", 0),
  W("face_tear", "Lagrimita pintada", 250, "face"),
  W("face_heart", "Corazón en la mejilla", 250, "face"),
  W("face_star", "Estrellita en la mejilla", 250, "face"),
  W("face_freckles", "Pecas", 200, "face"),
  W("face_stitches", "Puntadas", 350, "face"),
  W("face_piercing", "Piercing en el labio", 450, "face", false),
];

export const FLOORS: StyleDef[] = [
  { kind: "floor", id: "floor_wood", name: "Madera", price: 0, quad: true, group: "madera" },
  { kind: "floor", id: "floor_tiles", name: "Azulejo", price: 300, group: "azulejo" },
  { kind: "floor", id: "floor_carpet", name: "Alfombra", price: 500, quad: true, group: "alfombra" },
  { kind: "floor", id: "floor_grass", name: "Pasto", price: 800, group: "fantasia" },
  { kind: "floor", id: "floor_marble", name: "Mármol", price: 1500, quad: true, group: "piedra" },
  { kind: "floor", id: "floor_light_wood", name: "Madera clara", price: 300, quad: true, group: "madera" },
  { kind: "floor", id: "floor_concrete", name: "Cemento", price: 300, quad: true, group: "piedra" },
  { kind: "floor", id: "floor_pink_carpet", name: "Alfombra rosa", price: 450, quad: true, group: "alfombra" },
  { kind: "floor", id: "floor_lilac_carpet", name: "Alfombra lila", price: 450, quad: true, group: "alfombra" },
  { kind: "floor", id: "floor_mint", name: "Rayas menta", price: 500, group: "azulejo" },
  { kind: "floor", id: "floor_terracotta", name: "Barro", price: 550, quad: true, group: "azulejo" },
  { kind: "floor", id: "floor_hex", name: "Mosaico hexagonal", price: 600, group: "azulejo" },
  { kind: "floor", id: "floor_parquet", name: "Parquet", price: 700, quad: true, group: "madera" },
  { kind: "floor", id: "floor_chess", name: "Ajedrez", price: 800, group: "azulejo" },
  { kind: "floor", id: "floor_sand", name: "Arena", price: 900, group: "fantasia" },
  { kind: "floor", id: "floor_clouds", name: "Nubes", price: 1500, quad: true, group: "fantasia" },
  { kind: "floor", id: "floor_night", name: "Cielo nocturno", price: 1800, quad: true, group: "fantasia" },
  { kind: "floor", id: "floor_pool", name: "Agua", price: 2000, group: "fantasia" },
  // Estilo nuevo (pixel art)
  { kind: "floor", id: "floor_walnut", name: "Nogal oscuro", price: 600, group: "madera", quad: true },
  { kind: "floor", id: "floor_cherry", name: "Cerezo", price: 650, group: "madera", quad: true },
  { kind: "floor", id: "floor_white_wood", name: "Madera blanca", price: 550, group: "madera", quad: true },
  { kind: "floor", id: "floor_ebony", name: "Ébano", price: 900, group: "madera", quad: true },
  { kind: "floor", id: "floor_rustic", name: "Tablones rústicos", price: 700, group: "madera", quad: true },
  { kind: "floor", id: "floor_herringbone", name: "Espiga", price: 1100, group: "madera", quad: true },
  { kind: "floor", id: "floor_bamboo", name: "Bambú", price: 650, group: "madera", quad: true },
  { kind: "floor", id: "floor_cobble", name: "Adoquín", price: 700, group: "piedra", quad: true },
  { kind: "floor", id: "floor_flagstone", name: "Losas de piedra", price: 800, group: "piedra", quad: true },
  { kind: "floor", id: "floor_marble_black", name: "Mármol negro", price: 1600, group: "piedra", quad: true },
  { kind: "floor", id: "floor_terrazzo", name: "Terrazo", price: 900, group: "piedra", quad: true },
  { kind: "floor", id: "floor_slate", name: "Pizarra", price: 850, group: "piedra", quad: true },
  { kind: "floor", id: "floor_metal", name: "Placa de metal", price: 700, group: "piedra" },
  { kind: "floor", id: "floor_talavera", name: "Talavera", price: 1200, group: "azulejo" },
  { kind: "floor", id: "floor_hydraulic", name: "Mosaico hidráulico", price: 1200, group: "azulejo" },
  { kind: "floor", id: "floor_mosaic", name: "Mosaico de mar", price: 900, group: "azulejo" },
  { kind: "floor", id: "floor_diner", name: "Cafetería retro", price: 800, group: "azulejo" },
  { kind: "floor", id: "floor_bath", name: "Azulejo de baño", price: 500, group: "azulejo" },
  { kind: "floor", id: "floor_persian", name: "Alfombra persa", price: 2200, group: "alfombra", quad: true },
  { kind: "floor", id: "floor_redcarpet", name: "Alfombra roja", price: 1200, group: "alfombra", quad: true },
  { kind: "floor", id: "floor_tatami", name: "Tatami", price: 1000, group: "alfombra", quad: true },
  { kind: "floor", id: "floor_meadow", name: "Pradera con flores", price: 800, group: "fantasia", quad: true },
  { kind: "floor", id: "floor_dunes", name: "Dunas", price: 700, group: "fantasia", quad: true },
  { kind: "floor", id: "floor_moss", name: "Musgo", price: 700, group: "fantasia", quad: true },
  { kind: "floor", id: "floor_snow", name: "Nieve", price: 900, group: "fantasia", quad: true },
  { kind: "floor", id: "floor_galaxy", name: "Galaxia", price: 2500, group: "fantasia", quad: true },
  { kind: "floor", id: "floor_neon", name: "Rejilla neón", price: 1500, group: "fantasia" },
  { kind: "floor", id: "floor_rainbow", name: "Arcoíris", price: 1400, group: "fantasia", quad: true },
  { kind: "floor", id: "floor_candy", name: "Dulce de menta", price: 1000, group: "fantasia" },
  { kind: "floor", id: "floor_paint", name: "Liso pintable", price: 400, group: "pintables", tint: "#c8b8a8" },
  { kind: "floor", id: "floor_paint_wood", name: "Madera pintable", price: 700, group: "pintables", tint: "#b07a5a", quad: true },
  { kind: "floor", id: "floor_paint_carpet", name: "Alfombra pintable", price: 600, group: "pintables", tint: "#6a8ad0", quad: true },
  { kind: "floor", id: "floor_paint_tiles", name: "Azulejo pintable", price: 600, group: "pintables", tint: "#d8d0b8" },
  { kind: "floor", id: "floor_paint_check", name: "Damero pintable", price: 700, group: "pintables", tint: "#5a9a6a" },
  { kind: "floor", id: "floor_paint_hex", name: "Hexágonos pintables", price: 700, group: "pintables", tint: "#e0a0b0" },
];

export const WALLS: StyleDef[] = [
  { kind: "wall", id: "wall_plain", name: "Lisa", price: 0, group: "clasico" },
  { kind: "wall", id: "wall_bricks", name: "Ladrillo", price: 400, group: "azulejo" },
  { kind: "wall", id: "wall_stripes", name: "Rayas", price: 300, group: "rayas" },
  { kind: "wall", id: "wall_wood", name: "Madera", price: 500, group: "natural" },
  { kind: "wall", id: "wall_space", name: "Espacio", price: 2000, wide: true, group: "gotico" },
  { kind: "wall", id: "wall_pink", name: "Rosa pastel", price: 250, group: "tierno" },
  { kind: "wall", id: "wall_lavender", name: "Lavanda", price: 250, group: "tierno" },
  { kind: "wall", id: "wall_dots", name: "Lunares menta", price: 350, group: "tierno" },
  { kind: "wall", id: "wall_checker", name: "Cuadros amarillos", price: 400, group: "retro" },
  { kind: "wall", id: "wall_kitchen", name: "Azulejo de cocina", price: 450, group: "azulejo" },
  { kind: "wall", id: "wall_white_bricks", name: "Ladrillo blanco", price: 500, group: "azulejo" },
  { kind: "wall", id: "wall_light_wood", name: "Madera clara", price: 500, group: "natural" },
  { kind: "wall", id: "wall_flowers", name: "Papel de flores", price: 600, group: "natural" },
  { kind: "wall", id: "wall_hearts", name: "Corazones", price: 650, group: "tierno" },
  { kind: "wall", id: "wall_wainscot", name: "Lambrín clásico", price: 700, group: "clasico" },
  { kind: "wall", id: "wall_stone", name: "Piedra", price: 800, group: "natural" },
  { kind: "wall", id: "wall_window", name: "Con ventanas", price: 1200, group: "clasico" },
  // Variaciones de la pared de rayas
  { kind: "wall", id: "wall_stripes_redblack", name: "Rayas rojo y negro", price: 450, group: "rayas" },
  { kind: "wall", id: "wall_stripes_bw", name: "Rayas blanco y negro", price: 450, group: "rayas" },
  { kind: "wall", id: "wall_stripes_navy", name: "Rayas azul marino", price: 400, group: "rayas" },
  { kind: "wall", id: "wall_stripes_pink", name: "Rayas rosas", price: 300, group: "rayas" },
  { kind: "wall", id: "wall_stripes_lilac", name: "Rayas lilas", price: 300, group: "rayas" },
  { kind: "wall", id: "wall_stripes_mint", name: "Rayas menta", price: 300, group: "rayas" },
  { kind: "wall", id: "wall_stripes_yellow", name: "Rayas amarillas", price: 300, group: "rayas" },
  { kind: "wall", id: "wall_stripes_peach", name: "Rayas durazno", price: 300, group: "rayas" },
  { kind: "wall", id: "wall_stripes_blue", name: "Rayas azul cielo", price: 300, group: "rayas" },
  // Estilo nuevo (pixel art)
  { kind: "wall", id: "wall_damask_red", name: "Damasco vino", price: 900, group: "clasico" },
  { kind: "wall", id: "wall_damask_green", name: "Damasco esmeralda", price: 900, group: "clasico" },
  { kind: "wall", id: "wall_damask_navy", name: "Damasco azul y oro", price: 1100, group: "clasico" },
  { kind: "wall", id: "wall_damask_gold", name: "Damasco dorado", price: 900, group: "clasico" },
  { kind: "wall", id: "wall_damask_black", name: "Damasco negro", price: 900, group: "gotico" },
  { kind: "wall", id: "wall_boiserie", name: "Paneles de caoba", price: 1300, group: "clasico" },
  { kind: "wall", id: "wall_library", name: "Librero empotrado", price: 1800, group: "clasico" },
  { kind: "wall", id: "wall_marble", name: "Mármol", price: 1400, group: "clasico" },
  { kind: "wall", id: "wall_roses", name: "Rosas antiguas", price: 800, group: "natural" },
  { kind: "wall", id: "wall_sakura", name: "Cerezo en flor", price: 1200, group: "natural", wide: true },
  { kind: "wall", id: "wall_monstera", name: "Hojas tropicales", price: 1100, group: "natural", wide: true },
  { kind: "wall", id: "wall_bamboo", name: "Bambú", price: 700, group: "natural" },
  { kind: "wall", id: "wall_logs", name: "Cabaña de troncos", price: 900, group: "natural" },
  { kind: "wall", id: "wall_forest", name: "Mural del bosque", price: 1600, group: "natural", wide: true },
  { kind: "wall", id: "wall_ocean", name: "Mural del mar", price: 1600, group: "natural", wide: true },
  { kind: "wall", id: "wall_sunset", name: "Mural del atardecer", price: 1600, group: "natural", wide: true },
  { kind: "wall", id: "wall_sky", name: "Cielo con nubes", price: 1200, group: "natural", wide: true },
  { kind: "wall", id: "wall_talavera", name: "Talavera", price: 1100, group: "azulejo" },
  { kind: "wall", id: "wall_subway", name: "Azulejo metro", price: 600, group: "azulejo" },
  { kind: "wall", id: "wall_shiplap", name: "Tablas blancas", price: 600, group: "azulejo" },
  { kind: "wall", id: "wall_concrete", name: "Concreto", price: 700, group: "azulejo" },
  { kind: "wall", id: "wall_shoji", name: "Shoji japonés", price: 1000, group: "azulejo" },
  { kind: "wall", id: "wall_skulls", name: "Calaveras", price: 900, group: "gotico" },
  { kind: "wall", id: "wall_bats", name: "Murciélagos", price: 900, group: "gotico" },
  { kind: "wall", id: "wall_circuit", name: "Circuito neón", price: 1300, group: "gotico" },
  { kind: "wall", id: "wall_neon_bricks", name: "Ladrillo con neón", price: 1200, group: "gotico" },
  { kind: "wall", id: "wall_night_kids", name: "Estrellitas", price: 700, group: "tierno" },
  { kind: "wall", id: "wall_paws", name: "Huellitas", price: 600, group: "tierno" },
  { kind: "wall", id: "wall_rainbow", name: "Arcoíris", price: 800, group: "tierno" },
  { kind: "wall", id: "wall_strawberry", name: "Fresas", price: 700, group: "tierno" },
  { kind: "wall", id: "wall_gingham_pink", name: "Cuadritos rosas", price: 600, group: "tierno" },
  { kind: "wall", id: "wall_gingham_blue", name: "Cuadritos azules", price: 600, group: "tierno" },
  { kind: "wall", id: "wall_retro", name: "Retro setentero", price: 900, group: "retro" },
  { kind: "wall", id: "wall_chevron", name: "Zigzag", price: 700, group: "retro" },
  { kind: "wall", id: "wall_argyle", name: "Rombos", price: 800, group: "retro" },
  { kind: "wall", id: "wall_paint", name: "Pintura lisa", price: 300, group: "pintables", tint: "#9ad0c0" },
  { kind: "wall", id: "wall_paint_stripes", name: "Rayas pintables", price: 500, group: "pintables", tint: "#f0a8b0" },
  { kind: "wall", id: "wall_paint_damask", name: "Damasco pintable", price: 800, group: "pintables", tint: "#b8a0e0" },
  { kind: "wall", id: "wall_paint_fleur", name: "Flor de lis pintable", price: 700, group: "pintables", tint: "#7a9ac0" },
  { kind: "wall", id: "wall_paint_dots", name: "Lunares pintables", price: 500, group: "pintables", tint: "#f8d070" },
  { kind: "wall", id: "wall_paint_bricks", name: "Ladrillo pintable", price: 600, group: "pintables", tint: "#e0c8a0" },
  { kind: "wall", id: "wall_paint_panels", name: "Paneles pintables", price: 800, group: "pintables", tint: "#a8c0e0" },
  { kind: "wall", id: "wall_paint_tiles", name: "Azulejo pintable", price: 600, group: "pintables", tint: "#90c8b0" },
];

/** Cosas de las zonas comunes (casino): no salen en la tienda ni se pueden comprar */
const Z = (id: string, name: string, size: [number, number], extra: Partial<FurniDef> = {}): FurniDef => F(id, name, 0, "juegos", size, { zone: true, ...extra });
export const ZONE_ITEMS: ItemDef[] = [
  Z("roulette_table", "Mesa de ruleta", [3, 2]),
  Z("bj_table", "Mesa de blackjack", [3, 2]),
  Z("casino_stool", "Banco del casino", [1, 1], { sit: true, seat: 26 }),
  Z("slot_machine", "Tragamonedas", [1, 1], { toggle: true }),
  Z("bar_counter", "Barra", [1, 1]),
  Z("casino_sign", "Letrero del casino", [2, 1], { toggle: true }),
  Z("velvet_rope", "Poste con cordón", [1, 1]),
  Z("palm_plant", "Palmera", [1, 1]),
  Z("cashier", "Caja de fichas", [2, 1]),
  // Muelle de pesca
  Z("fish_stall", "Pescadería", [2, 1]),
  Z("tackle_stall", "Tienda de pesca", [2, 1]),
  Z("barrel", "Barril", [1, 1]),
  Z("lifebuoy", "Salvavidas", [1, 1]),
  Z("lamp_post", "Farol", [1, 1], { toggle: true }),
  Z("bench", "Banca del muelle", [2, 1], { sit: true, seat: 16 }),
  Z("tree", "Árbol", [1, 1]),
  Z("palm", "Palmera de playa", [1, 1]),
  Z("pine", "Pino", [1, 1]),
  Z("bush", "Arbusto", [1, 1]),
  Z("rock", "Roca", [1, 1]),
  Z("flowers", "Flores", [1, 1], { rug: true }),
  Z("umbrella", "Sombrilla", [1, 1]),
  Z("towel", "Toalla", [1, 1], { rug: true }),
  Z("campfire", "Fogata", [1, 1], { toggle: true }),
  Z("boat", "Lancha", [2, 1]),
  // Granja
  Z("farmhouse", "Casa de la granja", [3, 3]),
  Z("shipping_bin", "Caja de envíos", [2, 1]),
  Z("seed_stall", "Semillería", [2, 1]),
  Z("tool_shed", "Taller de herramientas", [2, 1]),
  Z("sale_sign", "Terreno en venta", [1, 1]),
  Z("sale_sign_off", "Terreno (después)", [1, 1]),
  Z("well", "Pozo", [1, 1]),
  Z("haybale", "Paca de paja", [1, 1]),
  { kind: "floor", id: "floor_path", name: "Camino de tierra", price: 0, zone: true },
  { kind: "floor", id: "floor_wild", name: "Terreno sin comprar", price: 0, zone: true },
  { kind: "wall", id: "wall_glass", name: "Vidrio del invernadero", price: 0, zone: true },
  { kind: "floor", id: "floor_plot", name: "Terreno", price: 0, zone: true },
  { kind: "floor", id: "floor_soil", name: "Tierra labrada", price: 0, zone: true },
  { kind: "floor", id: "floor_soil_wet", name: "Tierra regada", price: 0, zone: true },
  { kind: "floor", id: "floor_dock", name: "Muelle de madera", price: 0, zone: true },
  { kind: "floor", id: "floor_water", name: "Agua del lago", price: 0, zone: true },
  { kind: "wall", id: "wall_harbor", name: "Cielo del muelle", price: 0, zone: true },
  { kind: "floor", id: "floor_casino", name: "Alfombra del casino", price: 0, zone: true },
  { kind: "wall", id: "wall_casino", name: "Pared del casino", price: 0, zone: true },
  { kind: "wall", id: "wall_karaoke", name: "Pared acolchada", price: 0, zone: true },
  // Mina
  Z("mn_entrance", "Bajada a la mina", [2, 2]),
  Z("mn_elevator", "Elevador", [1, 1], { toggle: true }),
  Z("mn_smith", "Herrería", [2, 1]),
  Z("mn_furnace", "Horno", [1, 1], { toggle: true }),
  Z("mn_anvil", "Yunque", [1, 1]),
  Z("mn_guild", "Gremio de aventureros", [2, 1]),
  Z("mn_rack", "Armero", [1, 1]),
  Z("mn_cart", "Carrito minero", [1, 1]),
  Z("mn_torch", "Antorcha", [1, 1], { toggle: true }),
  Z("mn_crystal", "Cristal", [1, 1], { toggle: true }),
  Z("mn_mushroom", "Hongos brillantes", [1, 1], { toggle: true }),
  Z("mn_ember", "Brasas", [1, 1], { toggle: true }),
  Z("mn_icicle", "Estalagmita de hielo", [1, 1]),
  Z("kr_screen", "Tapiz del bardo", [6, 1]),
  Z("kr_speaker", "Tambor", [1, 1]),
  Z("kr_mic", "Atril del bardo", [1, 1]),
  Z("kr_spot", "Candelabro de hierro", [1, 1], { toggle: true }),
  Z("kr_sign", "Letrero de la taberna", [3, 1], { toggle: true }),
  Z("kr_jukebox", "Arpa de las canciones", [1, 1]),
  Z("kr_table", "Mesita de la taberna", [1, 1]),
  Z("kr_sofa", "Banca con respaldo", [2, 1], { sit: true, seat: 18 }),
  Z("tv_bar", "Barra de la taberna", [3, 1]),
  Z("tv_shelf", "Repisa de botellas", [2, 1]),
  Z("tv_cupboard", "Alacena", [1, 1]),
  Z("tv_barrel", "Barril", [1, 1]),
  Z("tv_kegs", "Barrilitos", [1, 1]),
  Z("tv_barrel_tap", "Barril con llave", [2, 1]),
  Z("tv_table", "Mesa redonda", [2, 2]),
  Z("tv_stool", "Banquito", [1, 1], { sit: true, seat: 19 }),
  Z("tv_bench", "Banca de tablón", [2, 1], { sit: true, seat: 17 }),
  Z("tv_crate", "Caja de botellas", [1, 1]),
  Z("tv_potions", "Repisa de pociones", [1, 1], { toggle: true }),
  Z("tv_crystal_ball", "Bola de cristal", [1, 1], { toggle: true }),
  Z("tv_candles", "Velas flotantes", [1, 1], { toggle: true }),
  Z("mn_glowcrystal", "Cristales verdes", [1, 1], { toggle: true }),
  Z("mn_glowcrystal_h", "Cristales de hielo", [1, 1], { toggle: true }),
  Z("mn_glowcrystal_l", "Cristales de fuego", [1, 1], { toggle: true }),
  Z("mn_shroom_pink", "Hongos rosas", [1, 1], { toggle: true }),
  Z("mn_shroom_blue", "Hongos azules", [1, 1], { toggle: true }),
  Z("mn_grass", "Matitas", [1, 1], { rug: true }),
  Z("mn_frost", "Matitas heladas", [1, 1], { rug: true }),
  Z("mn_bones", "Huesos", [1, 1]),
  Z("mn_pillar", "Columna de roca", [1, 1]),
  Z("mn_pillar_h", "Columna de hielo", [1, 1]),
  Z("mn_pillar_l", "Columna de basalto", [1, 1]),
  Z("mn_support", "Marco de mina", [1, 1], { toggle: true }),
  Z("mn_up", "Escalera de subida", [1, 1]),
  Z("mn_ladder", "Escalera de bajada", [1, 1]),
  Z("mn_hole", "Hoyo", [1, 1]),
  Z("mn_chest", "Cofre del tesoro", [1, 1], { toggle: true }),
  Z("mn_chest_comun", "Cofre de madera", [1, 1], { toggle: true }),
  Z("mn_chest_raro", "Cofre de plata", [1, 1], { toggle: true }),
  Z("mn_chest_epico", "Cofre arcano", [1, 1], { toggle: true }),
  Z("mn_chest_legend", "Cofre real", [1, 1], { toggle: true }),
  Z("mn_chest_mitico", "Cofre de cristal", [1, 1], { toggle: true }),
  Z("mn_rock_t1", "Piedra", [1, 1]),
  Z("mn_rock_t2", "Piedra", [1, 1]),
  Z("mn_rock_h1", "Piedra helada", [1, 1]),
  Z("mn_rock_h2", "Piedra helada", [1, 1]),
  Z("mn_rock_l1", "Piedra volcánica", [1, 1]),
  Z("mn_rock_l2", "Piedra volcánica", [1, 1]),
  Z("mn_ore_carbon", "Veta de carbón", [1, 1]),
  Z("mn_ore_cobre", "Veta de cobre", [1, 1]),
  Z("mn_ore_hierro", "Veta de hierro", [1, 1]),
  Z("mn_ore_oro", "Veta de oro", [1, 1]),
  Z("mn_ore_iridio", "Veta de iridio", [1, 1]),
  Z("mn_gem", "Roca con gema", [1, 1]),
  Z("mn_geode_t", "Roca con geoda", [1, 1]),
  Z("mn_geode_h", "Roca con geoda helada", [1, 1]),
  Z("mn_geode_l", "Roca con geoda de magma", [1, 1]),
  Z("mn_mystic", "Roca mística", [1, 1]),
  Z("mn_barrel", "Barril de la mina", [1, 1]),
  // Biomas nuevos de la mina
  Z("mn_fern", "Helecho gigante", [1, 1]),
  Z("mn_flower_glow", "Flor luminosa", [1, 1], { toggle: true }),
  Z("mn_cactus", "Cactus", [1, 1], { toggle: true }),
  Z("mn_drygrass", "Pasto seco", [1, 1], { rug: true }),
  Z("mn_reeds", "Juncos", [1, 1], { toggle: true }),
  Z("mn_log", "Tronco podrido", [1, 1]),
  Z("mn_shroom_giant", "Hongo gigante", [1, 1], { toggle: true }),
  Z("mn_shroom_giant2", "Hongo gigante morado", [1, 1], { toggle: true }),
  Z("mn_crystal_pink", "Cristal rosa", [1, 1], { toggle: true }),
  Z("mn_glowcrystal_v", "Cristales del abismo", [1, 1], { toggle: true }),
  Z("mn_obelisk", "Obelisco sombrío", [1, 1], { toggle: true }),
  Z("mn_column", "Columna antigua", [1, 1]),
  Z("mn_statue", "Estatua antigua", [1, 1]),
  Z("mn_brazier", "Brasero", [1, 1], { toggle: true }),
  Z("mn_urn", "Vasija", [1, 1]),
  Z("mn_rock_j1", "Piedra con musgo", [1, 1]),
  Z("mn_rock_j2", "Piedra con raíces", [1, 1]),
  Z("mn_rock_d1", "Piedra arenisca", [1, 1]),
  Z("mn_rock_d2", "Piedra arenisca", [1, 1]),
  Z("mn_rock_p1", "Piedra lodosa", [1, 1]),
  Z("mn_rock_p2", "Piedra lodosa", [1, 1]),
  Z("mn_rock_m1", "Piedra con hongos", [1, 1]),
  Z("mn_rock_m2", "Piedra con hongos", [1, 1]),
  Z("mn_rock_c1", "Piedra cristalina", [1, 1]),
  Z("mn_rock_c2", "Piedra cristalina", [1, 1]),
  Z("mn_rock_a1", "Piedra sombría", [1, 1]),
  Z("mn_rock_a2", "Piedra sombría", [1, 1]),
  Z("mn_rock_r1", "Escombro", [1, 1]),
  Z("mn_rock_r2", "Bloque tallado", [1, 1]),
  // Sala del acertijo
  Z("mn_mural", "Mural de las palancas", [1, 1], { toggle: true }),
  Z("mn_lever_rojo", "Palanca roja", [1, 1], { toggle: true }),
  Z("mn_lever_azul", "Palanca azul", [1, 1], { toggle: true }),
  Z("mn_lever_verde", "Palanca verde", [1, 1], { toggle: true }),
  Z("mn_lever_amarillo", "Palanca amarilla", [1, 1], { toggle: true }),
  Z("mn_plate", "Placa de runa", [1, 1], { toggle: true, rug: true }),
  Z("mn_pstatue", "Estatua que gira", [1, 1]),
  Z("mn_altar", "Altar", [1, 1], { toggle: true }),
  Z("mn_pz_fire", "Brasero del acertijo", [1, 1], { toggle: true }),
  Z("mn_pz_reset", "Piedra de reinicio", [1, 1], { toggle: true }),
  Z("mn_merchant", "Gaspar, el mercader errante", [1, 1], { toggle: true }),
  // Mundo abierto
  Z("wd_casino", "Casa de Juegos", [6, 5], { toggle: true }),
  Z("wd_karaoke", "Taberna del Bardo", [5, 5], { toggle: true }),
  Z("wd_dungeon", "Mazmorra de Tharn", [5, 3], { toggle: true }),
  Z("wd_house_a", "Casa", [4, 4], { toggle: true }),
  Z("wd_house_b", "Casa", [4, 4], { toggle: true }),
  Z("wd_house_c", "Casa", [4, 4], { toggle: true }),
  Z("wd_cave", "Boca de la mina", [5, 3], { toggle: true }),
  Z("wd_gate", "Portón de la granja", [3, 1]),
  Z("wd_fountain", "Fuente de la plaza", [3, 3], { toggle: true }),
  Z("wd_stone", "Piedra de viaje", [1, 1], { toggle: true }),
  Z("wd_sign", "Letrero de caminos", [1, 1]),
  Z("wd_board", "Tablón", [2, 1]),
  Z("wd_qboard", "Tablón de misiones", [2, 1]),
  Z("wd_npc_ilse", "Capitana Ilse", [1, 1], { toggle: true }),
  Z("npc_brom", "Brom (misiones de la mina)", [1, 1]),
  Z("npc_marina", "Marina (misiones de recolección)", [1, 1]),
  Z("npc_rosa", "Rosa (misiones de recolección)", [1, 1]),
  Z("npc_aldric", "Aldric (misiones de exploración)", [1, 1]),
  Z("npc_tomas", "Tomás el mercader", [1, 1]),
  Z("npc_greta", "Greta la sastre", [1, 1]),
  Z("npc_merlina", "Merlina la maga", [1, 1]),
  Z("npc_pescadero", "Bruno el pescadero", [1, 1]),
  Z("npc_anzuelo", "Lupe (tienda de pesca)", [1, 1]),
  Z("npc_gunnar", "Gunnar el tabernero", [1, 1]),
  Z("npc_fausto", "Fausto el crupier", [1, 1]),
  Z("wd_mage_tower", "Torre del mago", [3, 3], { toggle: true }),
  Z("wd_crystal", "Cristal arcano", [1, 1], { toggle: true }),
  Z("wd_runestone", "Piedra rúnica", [1, 1], { toggle: true }),
  Z("wd_magic_lamp", "Farol de llama azul", [1, 1], { toggle: true }),
  Z("wd_cauldron", "Caldero de bruja", [1, 1], { toggle: true }),
  Z("wd_portal", "Portal arcano", [2, 1], { toggle: true }),
  Z("wd_fairy_ring", "Anillo de hadas", [1, 1], { toggle: true }),
  Z("wd_stall_a", "Puesto de fruta", [2, 1]),
  Z("wd_stall_b", "Panadería", [2, 1]),
  Z("wd_stall_c", "Carreta del mercader", [2, 1]),
  Z("wd_stall_d", "Tienda de la sastre", [2, 1]),
  Z("wd_stall_potion", "Puesto de pociones", [2, 1]),
  Z("wd_stall_arms", "Armería", [2, 1]),
  Z("wd_stall_flowers", "Florería", [2, 1]),
  Z("mn_merch_rug", "Puesto del mercader", [1, 1], { rug: true }),
  Z("mn_crate", "Caja de la mina", [1, 1]),
  { kind: "floor", id: "floor_cave", name: "Piso de cueva", price: 0, zone: true },
  { kind: "floor", id: "floor_cave2", name: "Piso de cueva (piedritas)", price: 0, zone: true },
  { kind: "floor", id: "floor_ice", name: "Piso helado", price: 0, zone: true },
  { kind: "floor", id: "floor_ice2", name: "Piso helado (grietas)", price: 0, zone: true },
  { kind: "floor", id: "floor_magma", name: "Piso volcánico", price: 0, zone: true },
  { kind: "floor", id: "floor_magma2", name: "Piso volcánico (grietas)", price: 0, zone: true },
  { kind: "floor", id: "floor_lava", name: "Lava", price: 0, zone: true },
  { kind: "floor", id: "floor_kr_carpet", name: "Duela de la taberna", price: 0, zone: true, quad: true },
  { kind: "floor", id: "floor_kr_stage", name: "Tarima del bardo", price: 0, zone: true },
  { kind: "floor", id: "floor_kr_dance", name: "Losas rúnicas (pista de baile)", price: 0, zone: true },
  { kind: "floor", id: "floor_pond", name: "Estanque de la cueva", price: 0, zone: true },
  { kind: "floor", id: "floor_pondh", name: "Estanque helado", price: 0, zone: true },
  { kind: "floor", id: "floor_cave_moss", name: "Musgo", price: 0, zone: true },
  { kind: "floor", id: "floor_cave_grass", name: "Pasto de cueva", price: 0, zone: true },
  { kind: "floor", id: "floor_ice_frost", name: "Escarcha", price: 0, zone: true },
  { kind: "floor", id: "floor_magma_ash", name: "Ceniza", price: 0, zone: true },
];

/** Construcción de la granja (se compran en la semillería; precios en farming.ts) */
const FB = (id: string, name: string, size: [number, number], extra: Partial<FurniDef> = {}): FurniDef => ({ kind: "furni", id, name, price: 0, size, cat: "granja", farm: true, ...extra });
export const FARM_FURNI: FurniDef[] = [
  FB("path_dirt", "Camino de tierra", [1, 1], { rug: true }),
  FB("path_stone", "Camino de piedra", [1, 1], { rug: true }),
  FB("path_brick", "Camino de ladrillo", [1, 1], { rug: true }),
  FB("fence_wood", "Cerca de madera", [1, 1]),
  FB("fence_white", "Cerca blanca", [1, 1]),
  FB("sprinkler", "Aspersor", [1, 1]),
  FB("sprinkler_q", "Aspersor de calidad", [1, 1]),
  FB("sprinkler_i", "Aspersor de iridio", [1, 1]),
  FB("scarecrow", "Espantapájaros", [1, 1]),
  FB("beehive", "Colmena", [1, 1]),
  FB("greenhouse", "Invernadero", [6, 5]),
  // Decoration update
  FB("path_gravel", "Camino de grava", [1, 1], { rug: true }),
  FB("path_flag", "Camino de lajas", [1, 1], { rug: true }),
  FB("path_wood", "Tarima de madera", [1, 1], { rug: true }),
  FB("hedge", "Seto", [1, 1]),
  FB("fence_stone", "Muro de piedra", [1, 1]),
  FB("dc_tulips", "Tulipanes", [1, 1]),
  FB("dc_lavender", "Lavanda", [1, 1]),
  FB("dc_sunflowers", "Girasoles", [1, 1]),
  FB("dc_rosebush", "Rosal", [1, 1]),
  FB("dc_flowerpot", "Maceta con flores", [1, 1]),
  FB("dc_bush", "Arbusto", [1, 1]),
  FB("dc_tree", "Árbol", [1, 1]),
  FB("dc_pine", "Pino", [1, 1]),
  FB("dc_appletree", "Manzano", [1, 1]),
  FB("dc_cherry", "Cerezo en flor", [1, 1]),
  FB("dc_rock", "Piedras", [1, 1]),
  FB("dc_stump", "Tocón", [1, 1]),
  FB("dc_haybale", "Paca de paja", [1, 1]),
  FB("dc_barrel", "Barril", [1, 1]),
  FB("dc_crates", "Cajas de madera", [1, 1]),
  FB("dc_pumpkins", "Calabazas", [1, 1]),
  FB("dc_wheelbarrow", "Carretilla", [1, 1]),
  FB("dc_mailbox", "Buzón", [1, 1]),
  FB("dc_sign", "Letrero de madera", [1, 1]),
  FB("dc_lamp", "Farol", [1, 1], { toggle: true }),
  FB("dc_campfire", "Fogata", [1, 1], { toggle: true }),
  FB("dc_bench", "Banca", [2, 1], { sit: true, seat: 16 }),
  FB("dc_bench_green", "Banca verde", [2, 1], { sit: true, seat: 16 }),
  FB("dc_bench_white", "Banca blanca", [2, 1], { sit: true, seat: 16 }),
  FB("dc_bench_dark", "Banca de nogal", [2, 1], { sit: true, seat: 16 }),
  FB("dc_bench_royal", "Banca real", [2, 1], { sit: true, seat: 19 }),
  FB("dc_bench_log", "Banca de tronco", [2, 1], { sit: true, seat: 16 }),
  FB("dc_bench_stone", "Banca de piedra", [2, 1], { sit: true, seat: 17 }),
  // Parques y cafetería al aire libre (medieval)
  FB("ex_swing", "Columpio", [2, 1]),
  FB("ex_seesaw", "Subibaja", [2, 1]),
  FB("ex_well", "Pozo de los deseos", [2, 2]),
  FB("ex_gazebo", "Glorieta", [3, 3]),
  FB("ex_haybale", "Paca de paja", [1, 1], { sit: true, seat: 19 }),
  FB("ex_lantern_post", "Farol de gancho", [1, 1], { toggle: true }),
  FB("ex_rose_arch", "Arco de rosas", [2, 1], { pass: true }),
  FB("ex_knight_statue", "Estatua de caballero", [1, 1]),
  FB("ex_banner", "Estandarte", [1, 1]),
  FB("ex_cafe_table", "Mesa con sombrilla", [1, 1]),
  FB("ex_cafe_chair", "Silla de terraza", [1, 1], { sit: true, seat: 20 }),
  FB("ex_stool", "Banquito de madera", [1, 1], { sit: true, seat: 20 }),
  FB("ex_trestle", "Mesa de caballete", [2, 1]),
  FB("ex_menu_board", "Pizarrón del menú", [1, 1]),
  FB("ex_planter", "Jardinera", [1, 1]),
  FB("ex_food_cart", "Carreta de pan y café", [2, 1]),
  FB("ex_string_lights", "Guirnalda de farolitos", [2, 1], { toggle: true, pass: true }),
  FB("ex_barrel_table", "Barril-mesa", [1, 1]),
  FB("dc_picnic", "Mesa de picnic", [2, 1]),
  FB("dc_birdbath", "Bebedero de pájaros", [1, 1]),
  FB("dc_gnome", "Gnomo de jardín", [1, 1]),
  FB("dc_flamingo", "Flamenco de plástico", [1, 1]),
  FB("dc_well", "Pozo", [1, 1]),
  FB("dc_pond", "Estanque", [2, 2]),
  FB("dc_windmill", "Molino de viento", [2, 2]),
  FB("dc_statue", "Estatua de oro", [1, 1]),
  // Corrales, máquinas, árboles frutales, gigantes y el plato de la mascota
  FB("coop", "Gallinero", [3, 2]),
  FB("barn_a", "Establo", [4, 3]),
  FB("m_jar", "Frasco de conservas", [1, 1]),
  FB("m_keg", "Barril de fermentar", [1, 1]),
  FB("m_mayo", "Máquina de mayonesa", [1, 1]),
  FB("m_cheese", "Prensa de queso", [1, 1]),
  FB("m_loom", "Telar", [1, 1]),
  FB("ft_chabacano", "Chabacano", [1, 1]),
  FB("ft_cerezo", "Cerezo frutal", [1, 1]),
  FB("ft_naranjo", "Naranjo", [1, 1]),
  FB("ft_durazno", "Duraznero", [1, 1]),
  FB("ft_manzano", "Manzano frutal", [1, 1]),
  FB("ft_granado", "Granado", [1, 1]),
  FB("giant_coliflor", "Coliflor gigante", [3, 3]),
  FB("giant_sandia", "Sandía gigante", [3, 3]),
  FB("giant_calabaza", "Calabaza gigante", [3, 3]),
  FB("pet_bowl", "Plato de la mascota", [1, 1]),
];

/**
 * Curva de precios del catálogo: lo barato (hasta 300) se queda igual y lo caro
 * sube cada vez más (×1.5 a 600, ×2 a 1,200, ×2.5 a 2,400…). Así lo básico
 * sigue al alcance de quien va empezando y lo de lujo es una meta de verdad.
 * Los precios que el streamer ponga a mano en la app siguen mandando.
 */
export function catalogPrice(base: number): number {
  if (!(base > 300)) return base;
  const raw = base * (1 + 0.5 * Math.log2(base / 300));
  const step = raw < 1000 ? 50 : raw < 10_000 ? 100 : 500;
  return Math.round(raw / step) * step;
}
for (const it of [...FURNI, ...WEAR, ...FLOORS, ...WALLS]) it.price = catalogPrice(it.price);

export const ALL_ITEMS: ItemDef[] = [...FURNI, ...WEAR, ...FLOORS, ...WALLS, ...ZONE_ITEMS, ...FARM_FURNI];
export const ITEM_BY_ID: Record<string, ItemDef> = Object.fromEntries(ALL_ITEMS.map((i) => [i.id, i]));

/** Colores para pelo y ropa (gratis, se eligen en el armario) */
export const PALETTE = [
  "#2b2b2b",
  "#6b4226",
  "#c68642",
  "#f2d16b",
  "#e8e8e8",
  "#d64545",
  "#e8833a",
  "#3fa34d",
  "#3a7bd5",
  "#7d4cdb",
  "#e86fb0",
  "#33c3c3",
];

/** Rostros (gratis): cambian los ojos y la boca para siempre. eyes = trae pupilas que se pintan */
export const FACE_STYLES: Array<{ id: string; name: string; eyes: boolean }> = [
  { id: "normal", name: "Normal", eyes: true },
  { id: "lashes", name: "Pestañas", eyes: true },
  { id: "big", name: "Ojos grandes", eyes: true },
  { id: "sleepy", name: "Ojos cansados", eyes: true },
  { id: "dots", name: "Ojitos de punto", eyes: false },
  { id: "smile", name: "Sonriente", eyes: true },
  { id: "cat", name: "Boquita de gato", eyes: true },
  { id: "fang", name: "Colmillito", eyes: true },
  { id: "serious", name: "Serio", eyes: true },
];
export const FACE_BY_ID: Record<string, (typeof FACE_STYLES)[number]> = Object.fromEntries(FACE_STYLES.map((f) => [f.id, f]));

/** Expresiones (por unos segundos, desde los gestos). eyes = trae pupilas que se pintan */
export const EXPRESSIONS: Array<{ id: string; name: string; icon: string; eyes: boolean }> = [
  { id: "happy", name: "Feliz", icon: "😊", eyes: false },
  { id: "love", name: "Enamorado", icon: "😍", eyes: false },
  { id: "wink", name: "Guiño", icon: "😉", eyes: true },
  { id: "blush", name: "Apenado", icon: "😳", eyes: false },
  { id: "surprised", name: "Sorprendido", icon: "😮", eyes: true },
  { id: "sad", name: "Triste", icon: "😢", eyes: true },
  { id: "cry", name: "Llorando", icon: "😭", eyes: false },
  { id: "angry", name: "Enojado", icon: "😠", eyes: true },
  { id: "sleep", name: "Dormido", icon: "😴", eyes: false },
];
export const EXPR_BY_ID: Record<string, (typeof EXPRESSIONS)[number]> = Object.fromEntries(EXPRESSIONS.map((e) => [e.id, e]));
/**
 * Gestos del cuerpo. «ms»: cuánto dura (0 = hasta que camine). «face»: la cara que
 * pone mientras tanto. «pair»: con alguien a un lado (abrazo, beso, chocar las cinco);
 * «mutual»: la otra persona también lo hace. Sin nadie cerca se hace solo.
 */
export interface EmoteDef {
  kind: string;
  name: string;
  icon: string;
  ms: number;
  face?: string;
  pair?: "mutual" | "one";
  /** Qué dice el aviso de la otra persona («te abrazó») */
  to?: string;
}
export const EMOTE_LIST: EmoteDef[] = [
  { kind: "wave", name: "Saludar", icon: "👋", ms: 1500 },
  { kind: "hug", name: "Abrazar", icon: "🤗", ms: 3200, face: "happy", pair: "mutual", to: "te abrazó" },
  { kind: "kiss", name: "Beso", icon: "😘", ms: 2800, face: "love", pair: "one", to: "te mandó un beso" },
  { kind: "highfive", name: "Chocar las cinco", icon: "🙌", ms: 1800, face: "happy", pair: "mutual", to: "chocó las cinco contigo" },
  { kind: "dance", name: "Bailar", icon: "💃", ms: 0 },
  { kind: "laugh", name: "Reír", icon: "😂", ms: 4000, face: "happy" },
  { kind: "clap", name: "Aplaudir", icon: "👏", ms: 3000, face: "happy" },
  { kind: "cheer", name: "Celebrar", icon: "🎉", ms: 3000, face: "happy" },
  { kind: "love", name: "Enamorarse", icon: "😍", ms: 4500, face: "love" },
  { kind: "cry", name: "Llorar", icon: "😭", ms: 5000, face: "cry" },
  { kind: "angry", name: "Enojarse", icon: "💢", ms: 3500, face: "angry" },
  { kind: "think", name: "Pensar", icon: "🤔", ms: 4500 },
  { kind: "shrug", name: "No sé", icon: "🤷", ms: 2200 },
  { kind: "bow", name: "Reverencia", icon: "🙇", ms: 2400, face: "blush" },
  { kind: "sitfloor", name: "Sentarse", icon: "🧘", ms: 0 },
  { kind: "sleep", name: "Dormir", icon: "💤", ms: 0, face: "sleep" },
];
export const EMOTE_BY_KIND: Record<string, EmoteDef> = Object.fromEntries(EMOTE_LIST.map((e) => [e.kind, e]));

/** Cuánto dura una expresión (ms) */
export const EXPR_MS = 6000;

/** Tonos de piel (también gratis) */
export const SKINS = ["#f6d5b8", "#e0ac83", "#b97a4f", "#7a4a2c"];

/** Colores de ojos (la pupila); el primero es el gris de siempre */
export const EYES = ["#919191", "#6b4423", "#2f6fd6", "#2e9e52", "#8a5cd6", "#d13b3b", "#e0a526", "#1a1a1a"];

/** Un color del look: el número de una sugerencia (PALETTE o SKINS) o un color libre «#rrggbb» */
export type Hue = number | string;
export const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
/** El color «#rrggbb» de un Hue (con su lista de sugerencias) */
export function hueHex(v: Hue | undefined, list: readonly string[], def = 0): string {
  if (isHex(v)) return v.toLowerCase();
  return (typeof v === "number" ? list[v] : undefined) ?? list[def] ?? list[0];
}

/** Precios y lo apagado según la app del streamer */
export interface CatalogOverrides {
  prices?: Record<string, number>;
  disabled?: string[];
}

export function priceOf(id: string, o?: CatalogOverrides | null): number {
  const def = ITEM_BY_ID[id];
  if (!def) return Infinity;
  const p = o?.prices?.[id];
  return typeof p === "number" && Number.isFinite(p) && p >= 0 ? Math.round(p) : def.price;
}

export function forSale(id: string, o?: CatalogOverrides | null): boolean {
  const def = ITEM_BY_ID[id];
  return !!def && !("zone" in def && def.zone) && !("farm" in def && def.farm) && !(o?.disabled ?? []).includes(id);
}

// ════════════════════ catálogo del streamer ════════════════════
// Desde su app, el streamer puede cambiar el arte de todo, renombrar lo que ya
// viene y agregar muebles, ropa, pisos y paredes nuevos. Eso viaja como un
// «CustomCatalog» (la app → el servidor del club → la página) y se aplica
// sobre este catálogo base con applyCustom().

export interface CustomCatalog {
  /** Cosas nuevas (su id empieza con «c_») */
  items: ItemDef[];
  /** Nombres cambiados de lo que ya venía */
  names: Record<string, string>;
  /** Arte cambiado o nuevo: nombre de la imagen → huella (cambia si cambia la imagen) */
  art: Record<string, string>;
  /** Cómo se acomoda la ropa o el accesorio en el avatar (id → ajuste) */
  fit?: Record<string, WearFit>;
}

/**
 * Ajuste manual de una prenda o accesorio sobre el avatar (lo pone el streamer en
 * su app): mover en píxeles del avatar (de 32×32) y cambiar el tamaño.
 */
export interface WearFit {
  /** Hacia la derecha (+) o izquierda (−), en píxeles del avatar; de espaldas se refleja solo */
  x: number;
  /** Hacia abajo (+) o arriba (−) */
  y: number;
  /** Tamaño: 1 = normal */
  s: number;
  /** De frente: delante del personaje (normal) o detrás (alas, mochila, capa…) */
  f?: FitLayer;
  /** De espaldas: delante, detrás (cuernos, orejas: se ve solo lo que sobresale) u oculto */
  b?: FitLayer;
}
export type FitLayer = "front" | "back" | "hide";
export const FIT_LIMITS = { x: 16, y: 16, sMin: 0.25, sMax: 3 } as const;
export function cleanFit(raw: unknown): WearFit | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<WearFit>;
  const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v * 100) / 100)) : d);
  const layer = (v: unknown): FitLayer | undefined => (v === "back" || v === "hide" ? v : undefined);
  const f: WearFit = { x: num(r.x, -FIT_LIMITS.x, FIT_LIMITS.x, 0), y: num(r.y, -FIT_LIMITS.y, FIT_LIMITS.y, 0), s: num(r.s, FIT_LIMITS.sMin, FIT_LIMITS.sMax, 1) };
  const fl = layer(r.f);
  const bl = layer(r.b);
  if (fl) f.f = fl;
  if (bl) f.b = bl;
  return f.x === 0 && f.y === 0 && f.s === 1 && !fl && !bl ? null : f;
}
/** El ajuste de una prenda (null = como viene) */
export function wearFit(id: string): WearFit | null {
  return current.fit?.[id] ?? null;
}

export const EMPTY_CUSTOM: CustomCatalog = { items: [], names: {}, art: {} };

const BASE_ITEMS: ItemDef[] = [...ALL_ITEMS];
const BASE_IDS = new Set(BASE_ITEMS.map((i) => i.id));
const BASE_NAMES: Record<string, string> = Object.fromEntries(BASE_ITEMS.map((i) => [i.id, i.name]));
const CATS: FurniDef["cat"][] = ["sala", "cuarto", "cocina", "deco", "juegos", "tapetes", "paredes"];
const SLOTS: WearSlot[] = ALL_SLOTS;

export const isBuiltin = (id: string) => BASE_IDS.has(id);
export const CUSTOM_ID = /^c_[a-z0-9_]{1,40}$/;
const ART_NAME = /^[a-z0-9_]{1,64}$/;

/**
 * Hojas del avatar: cuadros de 32×32, 4 columnas (parado, paso 1, paso 2,
 * sentado) × 2 filas (de frente, de espaldas) = 128×64. Pies en (16, 26).
 */
export const AVATAR_SHEET = { cell: 32, cols: 4, rows: 2, w: 128, h: 64, footX: 16, footY: 26 } as const;

/** Imágenes del avatar base (no son cosas de la tienda, pero también se pueden cambiar) */
export const BASE_ART = ["body", "head", "face", "eyes"] as const;

/** Las imágenes que usa cada cosa */
export function artSlots(def: ItemDef): string[] {
  if (def.kind === "furni") {
    const views = [0, 1, 2, 3].map((r) => `${def.id}_${r}`);
    // Si se prende: además, sus 4 vistas encendidas
    return def.toggle ? [...views, ...views.map((v) => `${v}_on`)] : views;
  }
  if (def.kind === "wall") return [`${def.id}_l`, `${def.id}_r`];
  if (def.kind === "wear" && def.tint2 !== undefined) return def.tint3 !== undefined ? [def.id, `${def.id}_2`, `${def.id}_3`] : [def.id, `${def.id}_2`];
  return [def.id];
}

/** Medidas que debe tener una imagen (alto mínimo y máximo para muebles) */
export function artSize(name: string): { w: number; h: number; maxH?: number } | null {
  if ((BASE_ART as readonly string[]).includes(name)) return { w: AVATAR_SHEET.w, h: AVATAR_SHEET.h };
  const m = /^(.*)_([0-3lr])(?:_on)?$/.exec(name);
  if (m) {
    const def = ITEM_BY_ID[m[1]];
    if (def?.kind === "furni" && /[0-3]/.test(m[2])) {
      const [a, b] = def.size;
      return { w: (a + b) * 32, h: (a + b) * 16, maxH: 320 };
    }
    if (def?.kind === "wall" && /[lr]/.test(m[2])) return { w: 32, h: 128 };
  }
  const def = ITEM_BY_ID[name] ?? ITEM_BY_ID[name.replace(/_2$/, "")];
  if (def?.kind === "wear") return { w: AVATAR_SHEET.w, h: AVATAR_SHEET.h };
  if (def?.kind === "floor") return { w: 64, h: 32 };
  return null;
}

const int = (v: unknown, lo: number, hi: number, def: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : def);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max) : "");

/** Revisa lo que llega (de la app o guardado) y descarta lo que no sirva */
export function cleanCustom(raw: unknown): CustomCatalog {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<CustomCatalog>;
  const items: ItemDef[] = [];
  const seen = new Set<string>();
  for (const x of Array.isArray(r.items) ? r.items.slice(0, 400) : []) {
    const it = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    const id = typeof it.id === "string" ? it.id : "";
    if (!CUSTOM_ID.test(id) || seen.has(id)) continue;
    const name = text(it.name, 40) || "Sin nombre";
    const price = int(it.price, 0, 10_000_000, 100);
    if (it.kind === "furni") {
      const size = Array.isArray(it.size) ? it.size : [1, 1];
      const cat = CATS.includes(it.cat as FurniDef["cat"]) ? (it.cat as FurniDef["cat"]) : "deco";
      items.push({
        kind: "furni",
        id,
        name,
        price,
        size: [int(size[0], 1, 4, 1), int(size[1], 1, 4, 1)],
        cat,
        ...(it.sit ? { sit: true } : {}),
        ...(it.rug ? { rug: true } : {}),
        ...(it.toggle ? { toggle: true } : {}),
      });
    } else if (it.kind === "wear") {
      const slot = SLOTS.includes(it.slot as WearSlot) ? (it.slot as WearSlot) : "top";
      const c2 = Number.isInteger(it.tint2) && (it.tint2 as number) >= 0 && (it.tint2 as number) < PALETTE.length ? (it.tint2 as number) : undefined;
      items.push({ kind: "wear", id, name, price, slot, tint: it.tint !== false, ...(c2 !== undefined ? { tint2: c2 } : {}) });
    } else if (it.kind === "floor" || it.kind === "wall") {
      items.push({ kind: it.kind, id, name, price });
    } else continue;
    seen.add(id);
  }
  const names: Record<string, string> = {};
  for (const [id, n] of Object.entries(r.names && typeof r.names === "object" ? r.names : {})) {
    const t = text(n, 40);
    if (BASE_IDS.has(id) && t) names[id] = t;
  }
  const art: Record<string, string> = {};
  for (const [k, h] of Object.entries(r.art && typeof r.art === "object" ? r.art : {}).slice(0, 2000)) {
    if (ART_NAME.test(k) && typeof h === "string" && /^[a-f0-9]{6,40}$/.test(h)) art[k] = h;
  }
  const fit: Record<string, WearFit> = {};
  for (const [id, f] of Object.entries(r.fit && typeof r.fit === "object" ? r.fit : {}).slice(0, 1000)) {
    if (!(BASE_IDS.has(id) || CUSTOM_ID.test(id))) continue;
    const c = cleanFit(f);
    if (c) fit[id] = c;
  }
  return { items, names, art, fit };
}

let current: CustomCatalog = EMPTY_CUSTOM;
const customListeners = new Set<() => void>();
export function currentCustom(): CustomCatalog {
  return current;
}
export function onCustomChange(fn: () => void): () => void {
  customListeners.add(fn);
  return () => customListeners.delete(fn);
}

/** Aplica el catálogo del streamer sobre el base (quita lo nuevo anterior y pone lo de ahora) */
export function applyCustom(c: CustomCatalog): void {
  current = c;
  const lists: Record<ItemDef["kind"], ItemDef[]> = { furni: FURNI, wear: WEAR, floor: FLOORS, wall: WALLS };
  for (const list of [...Object.values(lists), ALL_ITEMS]) {
    for (let k = list.length - 1; k >= 0; k--) if (!BASE_IDS.has(list[k].id)) list.splice(k, 1);
  }
  for (const id of Object.keys(ITEM_BY_ID)) if (!BASE_IDS.has(id)) delete ITEM_BY_ID[id];
  for (const it of BASE_ITEMS) it.name = c.names[it.id] ?? BASE_NAMES[it.id];
  for (const it of c.items) {
    if (BASE_IDS.has(it.id)) continue;
    (lists[it.kind] as ItemDef[]).push(it);
    ALL_ITEMS.push(it);
    ITEM_BY_ID[it.id] = it;
  }
  for (const f of customListeners) f();
}
