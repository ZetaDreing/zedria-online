// Arte de los escenarios (casino, muelle, granja, cultivos y peces): todo lo que
// la página dibuja y no se vende en la tienda. El estudio del club lo enlista para
// que el streamer cambie cualquier dibujo (con las mismas reglas que los muebles).

import { FARM_FURNI, ITEM_BY_ID, artSlots, type FurniDef, type ItemDef } from "./catalog";
import { CROPS } from "./farming";
import { ANIMAL_SPRITES, FORAGE, PRODUCTS, SEASON_ART } from "./farm-extra";
import { SPECIES } from "./fishing";
import { MONSTERS, MON_BY_ID } from "./mining";

export type SceneZone = "casino" | "muelle" | "granja" | "decor" | "animales" | "campo" | "cultivos" | "peces" | "mina" | "monstruos";
export const SCENE_ZONES: Array<{ id: SceneZone; label: string }> = [
  { id: "casino", label: "Casino" },
  { id: "muelle", label: "Muelle y playa" },
  { id: "granja", label: "Granja" },
  { id: "decor", label: "Construcción de la granja" },
  { id: "animales", label: "Animales" },
  { id: "campo", label: "Campo y temporadas" },
  { id: "cultivos", label: "Cultivos" },
  { id: "peces", label: "Peces y botín" },
  { id: "mina", label: "Mina" },
  { id: "monstruos", label: "Monstruos de la mina" },
];

export interface SceneSlot {
  /** Nombre de la imagen (sin .png) */
  name: string;
  label: string;
  /** Qué pasa si no hay dibujo */
  fallback?: string;
}
export interface SceneEntry {
  /** Id del mueble/piso/pared, o «crop:<id>» / «fish:<id>» */
  id: string;
  name: string;
  zone: SceneZone;
  kind: "furni" | "floor" | "wall" | "crop" | "fish" | "sprite";
  slots: SceneSlot[];
}

export const VIEW_LABELS = ["Vista 1 · de frente ↙", "Vista 2 · de frente ↘", "Vista 3 · de espaldas ↗", "Vista 4 · de espaldas ↖"];
/** Granja: cosas que se ven distinto según cómo están (sin prenderse a mano) */
const ON_ART = (id: string): string | null => (id.startsWith("ft_") && id !== "ft_sapling" ? "con fruta" : id.startsWith("m_") ? "trabajando" : id === "pet_bowl" ? "con agua" : null);
const SEASON_LABEL: Record<string, string> = { verano: "Verano", otono: "Otoño", invierno: "Invierno" };
const VIEW_FALLBACKS = ["", "Sin dibujo: usa la vista 1 en espejo", "Sin dibujo: usa la vista 1", "Sin dibujo: usa la vista 2 o la 3 en espejo"];

/** Asientos: el respaldo que va encima del avatar cuando se sienta de espaldas */
export function frontSlots(def: ItemDef): string[] {
  return def.kind === "furni" && def.sit ? [`${def.id}_2_front`, `${def.id}_3_front`] : [];
}

/** Las ranuras de dibujo de un mueble, piso o pared (con su descripción) */
export function itemSlots(def: ItemDef): SceneSlot[] {
  const names = artSlots(def);
  if (def.kind === "furni") {
    const out: SceneSlot[] = names.map((name, k) => ({
      name,
      label: k < 4 ? VIEW_LABELS[k] : `${VIEW_LABELS[k - 4]} · prendido`,
      fallback: k < 4 ? VIEW_FALLBACKS[k] : "Sin dibujo: se ve igual que apagado",
    }));
    for (const [k, name] of frontSlots(def).entries())
      out.push({ name, label: `${VIEW_LABELS[k + 2]} · respaldo`, fallback: "Sin dibujo: sin respaldo (va encima del avatar sentado)" });
    const on = !def.toggle ? ON_ART(def.id) : null;
    if (on) for (let r = 0; r < 4; r++) out.push({ name: `${def.id}_${r}_on`, label: `${VIEW_LABELS[r]} · ${on}`, fallback: "Sin dibujo: se ve igual" });
    for (const se of SEASON_ART[def.id] ?? [])
      for (let r = 0; r < 4; r++) out.push({ name: `${def.id}_${se}_${r}`, label: `${SEASON_LABEL[se]} · ${VIEW_LABELS[r]}`, fallback: "Sin dibujo: se ve como en primavera" });
    if (def.id.startsWith("ft_") && def.id !== "ft_sapling") for (let r = 0; r < 4; r++) out.push({ name: `ft_sapling_${r}`, label: `Arbolito (todos los frutales) · ${VIEW_LABELS[r]}` });
    return out;
  }
  if (def.kind === "wall") return [{ name: names[0], label: "Pared izquierda" }, { name: names[1], label: "Pared derecha", fallback: "Sin dibujo: usa la izquierda en espejo" }];
  if (def.kind === "floor") {
    const out: SceneSlot[] = [{ name: def.id, label: "Casilla del piso" }];
    if (def.id === "floor_water") out.push({ name: "floor_water2", label: "Ola (segundo cuadro)", fallback: "Sin dibujo: el agua no se mueve" });
    if (def.id === "floor_lava") out.push({ name: "floor_lava2", label: "Burbujas (segundo cuadro)", fallback: "Sin dibujo: la lava no se mueve" });
    for (const se of SEASON_ART[def.id] ?? []) out.push({ name: `${def.id}_${se}`, label: SEASON_LABEL[se], fallback: "Sin dibujo: se ve como en primavera" });
    if (def.id === "floor_water") out.push({ name: "floor_water2_invierno", label: "Invierno · segundo cuadro", fallback: "Sin dibujo: el hielo no brilla" });
    return out;
  }
  return names.map((name) => ({ name, label: name }));
}

const CASINO = ["roulette_table", "bj_table", "casino_stool", "slot_machine", "bar_counter", "casino_sign", "velvet_rope", "palm_plant", "cashier", "floor_casino", "wall_casino"];
const MUELLE = ["fish_stall", "tackle_stall", "barrel", "lifebuoy", "lamp_post", "bench", "tree", "palm", "pine", "bush", "rock", "flowers", "umbrella", "towel", "campfire", "boat", "floor_dock", "floor_water", "wall_harbor"];
const GRANJA = ["farmhouse", "shipping_bin", "seed_stall", "tool_shed", "sale_sign", "sale_sign_off", "well", "haybale", "pet_bowl", "floor_wild", "floor_plot", "floor_soil", "floor_soil_wet", "floor_path", "wall_glass"];
const ANIMAL_NAMES: Record<string, string> = { gallina: "Gallina", pato: "Pato", vaca: "Vaca", cabra: "Cabra", oveja: "Oveja", perro: "Perro", gato: "Gato" };
const STAGES = ["Etapa 1 · brote", "Etapa 2 · creciendo", "Etapa 3 · casi lista", "Etapa 4 · lista para cosechar"];

/** Todo el arte de los escenarios, por zona (con los nombres actuales) */
export function sceneEntries(): SceneEntry[] {
  const out: SceneEntry[] = [];
  const add = (zone: SceneZone, ids: string[]) => {
    for (const id of ids) {
      const def = ITEM_BY_ID[id];
      if (def) out.push({ id, name: def.name, zone, kind: def.kind as SceneEntry["kind"], slots: itemSlots(def) });
    }
  };
  add("casino", CASINO);
  add("muelle", MUELLE);
  add("granja", GRANJA);
  add(
    "decor",
    FARM_FURNI.map((d: FurniDef) => d.id).filter((id) => !GRANJA.includes(id)),
  );
  for (const [k, n] of Object.entries(ANIMAL_NAMES))
    out.push({ id: `an:${k}`, name: n, zone: "animales", kind: "sprite", slots: [{ name: `an_${k}_0`, label: "Parado (mirando a la izquierda)" }, { name: `an_${k}_1`, label: "Dando un paso", fallback: "Sin dibujo: camina con el de parado" }] });
  add("campo", ["floor_grass"]);
  out.push({ id: "prop:hierba", name: "Hierba", zone: "campo", kind: "crop", slots: [{ name: "deb_hierba", label: "Hierba (da fibra)" }] });
  out.push({ id: "prop:piedra", name: "Piedra", zone: "campo", kind: "crop", slots: [{ name: "deb_piedra", label: "Piedra (da piedra)" }] });
  out.push({ id: "prop:rama", name: "Rama", zone: "campo", kind: "crop", slots: [{ name: "deb_rama", label: "Rama (da madera)" }] });
  for (const id of Object.values(FORAGE).flat())
    out.push({ id: `fg:${id}`, name: `${PRODUCTS[id]?.name ?? id} (silvestre)`, zone: "campo", kind: "crop", slots: [{ name: `fg_${id}`, label: "En el pasto" }] });
  out.push({ id: "crop:seed", name: "Semilla recién sembrada", zone: "cultivos", kind: "crop", slots: [{ name: "crop_seed", label: "Semilla (todas las plantas)" }] });
  for (const c of CROPS)
    out.push({
      id: `crop:${c.id}`,
      name: c.name,
      zone: "cultivos",
      kind: "crop",
      slots: STAGES.map((label, k) => ({ name: `crop_${c.id}_${k + 1}`, label })),
    });
  add("mina", [
    "mn_entrance", "mn_elevator", "mn_smith", "mn_furnace", "mn_anvil", "mn_guild", "mn_rack", "mn_cart", "mn_torch", "mn_crystal", "mn_mushroom", "mn_ember", "mn_icicle", "mn_bones",
    "mn_up", "mn_ladder", "mn_hole", "mn_chest",
    "mn_rock_t1", "mn_rock_t2", "mn_rock_h1", "mn_rock_h2", "mn_rock_l1", "mn_rock_l2", "mn_ore_carbon", "mn_ore_cobre", "mn_ore_hierro", "mn_ore_oro", "mn_ore_iridio", "mn_gem", "mn_geode_t", "mn_geode_h", "mn_geode_l", "mn_mystic", "mn_barrel", "mn_crate",
    "floor_cave", "floor_cave2", "floor_ice", "floor_ice2", "floor_magma", "floor_magma2", "floor_lava",
  ]);
  // Paredes de la cueva: acantilado de piedra (al fondo), borde bajo (al frente) y oscuridad
  for (const [l, bio] of [["t", "tierra"], ["h", "hielo"], ["l", "lava"], ["j", "jungla"], ["d", "desierto"], ["p", "pantano"], ["m", "hongos"], ["c", "cristal"], ["a", "abismo"], ["r", "ruinas"]]) {
    out.push({ id: `cliff:${l}`, name: `Acantilado de la cueva (${bio})`, zone: "mina", kind: "sprite", slots: [0, 1, 2, 3].map((v) => ({ name: `mn_cliff_${l}_${v}`, label: `Variante ${v + 1} (64 de ancho)` })) });
    out.push({ id: `lip:${l}`, name: `Borde bajo de la cueva (${bio})`, zone: "mina", kind: "sprite", slots: [0, 1].map((v) => ({ name: `mn_lip_${l}_${v}`, label: `Variante ${v + 1} (64 de ancho)` })) });
    out.push({ id: `void:${l}`, name: `Oscuridad de la cueva (${bio})`, zone: "mina", kind: "sprite", slots: [{ name: `mn_void_${l}`, label: "Casilla (64×32)" }] });
  }
  for (const m of MONSTERS)
    out.push({ id: `mo:${m.id}`, name: m.name, zone: "monstruos", kind: "sprite", slots: [{ name: `mo_${m.id}_0`, label: "Parado (mirando a la izquierda)" }, { name: `mo_${m.id}_1`, label: "Moviéndose", fallback: "Sin dibujo: usa el de parado" }] });
  for (const s of SPECIES) {
    const slots: SceneSlot[] = [{ name: `fish_${s.id}`, label: "Dibujo (32×20)" }];
    if (s.id === "cofre") slots.push({ name: "fish_cofre_open", label: "Abierto" });
    out.push({ id: `fish:${s.id}`, name: s.name, zone: "peces", kind: "fish", slots });
  }
  return out;
}

/** Medidas de una imagen de escenario que no es mueble/piso/pared (null si no es de aquí) */
export function sceneArtSize(name: string): { w: number; h: number; maxH?: number } | null {
  if (name === "floor_water2" || name === "floor_lava2") return { w: 64, h: 32 };
  const mo = /^mo_([a-z_]+)_[01]$/.exec(name);
  if (mo && MON_BY_ID[mo[1]]) return { w: MON_BY_ID[mo[1]].w, h: MON_BY_ID[mo[1]].h };
  if (/^mn_(cliff_[thljdpmcar]_[0-3]|lip_[thljdpmcar]_[01])$/.test(name)) return { w: 64, h: 32, maxH: 200 };
  if (/^mn_void_[thljdpmcar]$/.test(name)) return { w: 64, h: 32 };
  const an = /^an_([a-z]+)_[01]$/.exec(name);
  if (an && ANIMAL_SPRITES[an[1]]) return { w: ANIMAL_SPRITES[an[1]][0], h: ANIMAL_SPRITES[an[1]][1] };
  if (/^(deb|fg)_[a-z_]+$/.test(name)) return { w: 64, h: 32, maxH: 200 };
  const se = /^(.*)_(verano|otono|invierno)(?:_([0-3]))?$/.exec(name);
  if (se) {
    const def = ITEM_BY_ID[se[1] === "floor_water2" ? "floor_water" : se[1]];
    if (def?.kind === "floor" && se[3] === undefined) return { w: 64, h: 32 };
    if (def?.kind === "furni" && se[3] !== undefined) {
      const [a, b] = def.size;
      return { w: (a + b) * 32, h: (a + b) * 16, maxH: 320 };
    }
  }
  if (/^ft_sapling_[0-3]$/.test(name)) return { w: 64, h: 32, maxH: 320 };
  if (name === "crop_seed" || /^crop_[a-z0-9]+_[1-4]$/.test(name)) return { w: 64, h: 32, maxH: 200 };
  if (/^fish_[a-z0-9_]+$/.test(name) && !ITEM_BY_ID[name.replace(/_[0-3]$/, "")]) return { w: 32, h: 20 };
  const f = /^(.*)_([23])_front$/.exec(name);
  if (f) {
    const def = ITEM_BY_ID[f[1]];
    if (def?.kind === "furni") {
      const [a, b] = def.size;
      return { w: (a + b) * 32, h: (a + b) * 16, maxH: 320 };
    }
  }
  return null;
}
