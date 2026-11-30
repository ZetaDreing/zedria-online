// Los NPC de Zedria: gente del pueblo hecha con la misma plantilla de humanos que
// los jugadores (cuerpo, ropa y peinados), pero con ropa medieval. Unos reparten
// misiones (cada uno las de su oficio) y otros atienden las tiendas.
// Se ponen en las zonas como cualquier pieza (son «muebles» de 1×1 con id npc_…).
import { DEFAULT_LOOK, type Look } from "./model";

export type NpcRole = "quest" | "shop" | "talk";
/** Qué abre al hablarle */
export type NpcOpens = "quests" | "shop" | "wardrobe" | "market" | "tackle" | "songs" | "map" | "roulette" | "farms" | "people";

export interface NpcDef {
  id: string;
  name: string;
  /** Su oficio (sale debajo del nombre) */
  title: string;
  role: NpcRole;
  /** Misiones: de qué tipo te cobra (all = todas) */
  group?: "pelea" | "recoleccion" | "mundo" | "all";
  opens?: NpcOpens;
  look: Look;
  /** Lo que dice (uno al azar cada vez) */
  lines: string[];
  /** Hacia dónde mira (dirección del avatar; 3 = de frente) */
  dir?: number;
}

const L = (p: Partial<Look>): Look => ({ ...DEFAULT_LOOK, shoes: "shoes_boots", shoesColor: "#4a3020", bottom: "bottom_pants", bottomColor: "#5a4632", ...p });

export const NPCS: NpcDef[] = [
  {
    id: "wd_npc_ilse",
    name: "Capitana Ilse",
    title: "Guardia de Zedria",
    role: "quest",
    group: "all",
    opens: "quests",
    look: L({ skin: 1, hair: "hair_ponytail", hairColor: "#b04a2a", top: "top_armor", topColor: "#9aa0aa", hat: "hat_helmet", hatColor: "#b8bcc4", eyeColor: 2, faceStyle: "serious" }),
    lines: ["Zedria necesita manos fuertes. Tengo trabajo para ti.", "Cada día hay algo que hacer: la mina, el puerto, los campos…", "Cumple las tres misiones de hoy y te llevas un premio extra."],
  },
  {
    id: "npc_brom",
    name: "Brom",
    title: "Capataz de la mina",
    role: "quest",
    group: "pelea",
    opens: "quests",
    look: L({ skin: 2, hair: "hair_short", hairColor: "#2b2b2b", top: "top_tunic", topColor: "#7a5a3a", c2: { top: "#3a2a1a" }, hat: "hat_helmet", hatColor: "#d8a83a", hand: "acc_sword", faceStyle: "serious" }),
    lines: ["Allá abajo hay monstruos y mineral de sobra. ¿Bajas?", "Rompe rocas, abre cofres, tumba jefes. Yo pago bien.", "Cuidado con los pisos de lava, muchacho."],
  },
  {
    id: "npc_marina",
    name: "Marina",
    title: "Pescadora del puerto",
    role: "quest",
    group: "recoleccion",
    opens: "quests",
    look: L({ skin: 0, hair: "hair_long", hairColor: "#e8833a", top: "top_apron", topColor: "#3a6a9a", c2: { top: "#e8dcc0" }, hat: "hat_bucket", hatColor: "#c8a050", eyeColor: 3 }),
    lines: ["El mar está generoso hoy. ¿Me traes unos peces?", "Pescar, cosechar, picar… todo cuenta para mis encargos.", "Si ves un pez dorado, ¡no lo sueltes!"],
  },
  {
    id: "npc_rosa",
    name: "Rosa",
    title: "Granjera del valle",
    role: "quest",
    group: "recoleccion",
    opens: "quests",
    look: L({ skin: 1, hair: "hair_bun", hairColor: "#6b4226", top: "top_apron", topColor: "#5a8a3a", c2: { top: "#f0e6cc" }, headacc: "acc_flower", headaccColor: 10, faceStyle: "smile" }),
    lines: ["La tierra da si la cuidas. ¿Me ayudas con la cosecha?", "Siembra, riega y cosecha: así se gana una en el valle.", "Tu granja está por aquí, en el Valle de las Granjas."],
  },
  {
    id: "npc_aldric",
    name: "Aldric",
    title: "Explorador",
    role: "quest",
    group: "mundo",
    opens: "quests",
    look: L({ skin: 0, hair: "hair_short", hairColor: "#c68642", top: "top_tunic", topColor: "#3a6a4a", c2: { top: "#6a4426" }, hat: "hat_hood", hatColor: "#2e5a3a", eyeColor: 3 }),
    lines: ["He recorrido cada rincón de este mundo. ¿Te animas?", "Del pueblo salen caminos a los montes, al valle, al bosque…", "Las piedras de viaje te llevan lejos si ya las conoces."],
  },
  {
    id: "npc_tomas",
    name: "Tomás",
    title: "Mercader",
    role: "shop",
    opens: "shop",
    look: L({ skin: 2, hair: "hair_curly", hairColor: "#2b2b2b", top: "top_apron", topColor: "#8a3a2a", c2: { top: "#e8dcc0" }, hand: "acc_coffee" }),
    lines: ["¡Pásale, pásale! Muebles, decoración y más.", "Lo mejor de Zedria, a buen precio.", "¿Buscas algo para tu casa? Aquí lo tengo."],
  },
  {
    id: "npc_greta",
    name: "Greta",
    title: "Sastre",
    role: "shop",
    opens: "wardrobe",
    look: L({ skin: 0, hair: "hair_long", hairColor: "#7d4cdb", top: "top_tunic", topColor: "#a8406a", c2: { top: "#d8b050" }, bottom: "bottom_skirt", bottomColor: "#4a2a4a", headacc: "acc_bow", headaccColor: 3, faceStyle: "lashes" }),
    lines: ["Ese atuendo pide un cambio. Déjame verte.", "Túnicas, capuchas, sombreros de mago… lo que quieras.", "¡Te queda precioso!"],
  },
  {
    id: "npc_merlina",
    name: "Merlina",
    title: "Maga de la torre",
    role: "talk",
    opens: "map",
    look: L({ skin: 0, hair: "hair_long", hairColor: "#e8e8e8", top: "top_robe", topColor: "#4a3a8a", c2: { top: "#d8b050" }, hat: "hat_wizard", hatColor: "#4a3a8a", hand: "acc_wand", eyeColor: 4 }),
    lines: ["Los cristales de Zedria guardan magia antigua.", "Dicen que la Mazmorra de Tharn despertará pronto…", "Las piedras rúnicas brillan más cuando cae la noche.", "¿Perdido? Te enseño el mapa del reino."],
  },
  {
    id: "npc_pescadero",
    name: "Bruno",
    title: "Pescadero",
    role: "shop",
    opens: "market",
    look: L({ skin: 1, hair: "hair_short", hairColor: "#6b4226", top: "top_apron", topColor: "#4a5a6a", c2: { top: "#e8e8e8" }, hat: "hat_bucket", hatColor: "#3a5a7a" }),
    lines: ["Te compro todo lo que pesques, ¡fresquecito!", "Entre más raro el pez, mejor lo pago."],
  },
  {
    id: "npc_anzuelo",
    name: "Lupe",
    title: "Tienda de pesca",
    role: "shop",
    opens: "tackle",
    look: L({ skin: 2, hair: "hair_ponytail", hairColor: "#2b2b2b", top: "top_tunic", topColor: "#3a7a7a", c2: { top: "#6a4426" }, hand: "acc_fishing_rod" }),
    lines: ["Cañas, carnadas y todo para pescar.", "Con una buena caña sacas peces más grandes."],
  },
  {
    id: "npc_gunnar",
    name: "Gunnar",
    title: "Tabernero",
    role: "talk",
    opens: "songs",
    look: L({ skin: 0, hair: "hair_mohawk", hairColor: "#c84a2a", top: "top_apron", topColor: "#6a4426", c2: { top: "#e8dcc0" }, hand: "acc_coffee" }),
    lines: ["¡Bienvenido a la Taberna del Bardo! ¿Qué te sirvo?", "¿Quieres cantar? El arpa te espera.", "La casa invita la primera ronda… de canciones."],
  },
  {
    id: "npc_fausto",
    name: "Fausto",
    title: "Crupier",
    role: "shop",
    opens: "roulette",
    look: L({ skin: 0, hair: "hair_short", hairColor: "#2b2b2b", top: "top_suit", topColor: "#2b2b2b", neck: "acc_bowtie", neckColor: 5 }),
    lines: ["Hagan sus apuestas, damas y caballeros.", "La suerte favorece a los valientes."],
  },
];

export const NPC_BY_ID: Record<string, NpcDef> = Object.fromEntries(NPCS.map((n) => [n.id, n]));
export const isNpc = (id: string): boolean => id in NPC_BY_ID;
/** ¿Este NPC te cobra misiones de ese tipo? */
export const npcTakes = (id: string, group: string): boolean => {
  const n = NPC_BY_ID[id];
  return !!n && n.role === "quest" && (n.group === "all" || n.group === group);
};
