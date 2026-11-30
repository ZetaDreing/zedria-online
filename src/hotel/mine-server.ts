// La mina: la parte del servidor. Los pisos son compartidos (quien está en el
// mismo piso ve las mismas rocas y pelea contra los mismos monstruos). Los
// monstruos se mueven con un «tic» cada 200 ms mientras haya alguien en un piso;
// todo lo que vale algo (golpes, botín, compras) lo decide el servidor.

import { randomInt, type Hold } from "./casino";
import {
  ARMOR_BY_ID,
  ARMORS,
  BAR_SLOTS,
  CLASS_BY_ID,
  CLASS_CHANGE_PRICE,
  CLASS_UNLOCK_LV,
  NODE_BY_ID,
  SKILL_RESET_PRICE,
  SPEC_BY_ID,
  SPEC_UNLOCK,
  SUMMONS,
  canLearn,
  canWear,
  canWield,
  classLevel,
  emptyProgress,
  knownActives,
  skillOf,
  secretMet,
  CHAOS_RIDERS,
  skillCd,
  specsFor,
  type Buff,
  type ClassId,
  type Shape,
  type SkillFx,
} from "./classes";
import { gridOf, stepOk, type Grid, type Placed, type Room, type Rot } from "./model";
import { CAVE_PARENT, POIS, STONE_SPAWN, WORLD_BY_ID, spawnOf } from "./world";
import {
  WILD,
  WILD_BY_N,
  UPQ_COST,
  QUALITY,
  fightFloor,
  isWild,
  type WildZone,
  BAG_PRICES,
  BAG_SLOTS,
  CHESTS,
  GEAR_BY_ID,
  GEODE_FEE,
  GOALS,
  GUILD_FOOD,
  ITEM_BY_ID,
  MAX_FLOOR,
  MINA_ROOM,
  MON_BY_ID,
  PICKS,
  ROCKS,
  SMELT,
  SMELT_ORE,
  WEAPON_BY_ID,
  type BossInfo,
  BOSS_BY_ID,
  bossOf,
  BOSS_RESPAWN_MS,
  BOSS_LOOT_MS,
  BOSS_REPEAT_PCT,
  RANGED,
  gainXp,
  loseLevels,
  magicMult,
  modsOf,
  CHEST_INFO,
  CHEST_RARITIES,
  GEAR,
  WEAPONS,
  chestLoot,
  chestRarityOf,
  isChestId,
  type ChestRarity,
  FLOOR_KINDS,
  bossCoins,
  bossDefense,
  bossDmg,
  bossHp,
  bossXp,
  isBossFloor,
  type FloorKind,
  bagRoom,
  bagSlots,
  biomeOf,
  runeCross,
  statueChain,
  puzzleSpot,
  statueOk,
  type FloorPuzzle,
  BIOMES,
  tierOf,
  MINE_DAY_MS,
  MINE_ERA,
  defenseOf,
  farmHeal,
  fixMine,
  floorOf,
  genFloor,
  geodeOpen,
  isElevatorFloor,
  isMine,
  isMineFloor,
  isTreasureFloor,
  ladderChance,
  levelOf,
  maxHp,
  mineFloorId,
  monDrops,
  monLevel,
  monHpAt,
  monDmgAt,
  monXpAt,
  rockDrops,
  rollDamage,
  hpDmgMult,
  critMult,
  settleHp,
  settleSp,
  maxSp,
  gainEquip,
  qualityName,
  weeklyBoss,
  BOSS_BIOME,
  RECIPE_BY_ID,
  RECIPE_BARN,
  GEM_FX,
  luckOf,
  farmSta,
  QB_SLOTS,
  swingTiles,
  vampOf,
  FORGE,
  forgeMult,
  FORGE_MAX,
  MON_WIND_MS,
  STATS,
  STAT_MAX,
  STAT_RESET_PRICE,
  atkGap,
  critOf,
  attackMult,
  statPointsFree,
  type StatId,
  type FloorRock,
  type MineProfile,
  type MonState,
} from "./mining";
import { barnThing } from "./farm-extra";
import { questWeek } from "./quests";
import { currentEvent } from "./events";
import { merchantStock, isMerchantFloor, type MerchOffer } from "./merchant";

export interface MineConfig {
  on: boolean;
  /** Ajuste de precios de venta (100 = normal) */
  mult: number;
}
export const MINE_DEFAULTS: MineConfig = { on: true, mult: 100 };
export function cleanMineConfig(raw: unknown): MineConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<MineConfig>;
  const mult = typeof r.mult === "number" && Number.isFinite(r.mult) ? Math.max(10, Math.min(500, Math.round(r.mult))) : 100;
  return { on: r.on !== false, mult };
}

interface Conn {
  id: string;
  login: string;
  name: string;
  room?: string | null;
}

interface Prof {
  login: string;
  name: string;
  mine?: MineProfile & { cur?: number };
  farm?: { barn: Record<string, number> };
}

export interface MineHost {
  now(): number;
  online(): boolean;
  config(): MineConfig;
  profile(login: string, name: string): Promise<Prof>;
  /** Guardar ya (compras, botín) */
  saveProfile(login: string): void;
  /** Guardar en un rato (golpes que recibe: pasan muy seguido) */
  lazySave(login: string): void;
  send(connId: string, msg: unknown): void;
  toLogin(login: string, msg: unknown): void;
  toRoom(room: string, msg: unknown, except?: string): void;
  available(login: string): number | null;
  hold(login: string, name: string, amount: number, k: string): void;
  pay(login: string, amount: number, why: string): void;
  owed?(login: string): number;
  /** Mandar a alguien a otro cuarto (bajar, subir, perder) */
  joinRoom(c: Conn, owner: string): Promise<void>;
  /** Dónde está ahora y a dónde va (casillas) */
  where(login: string, room: string): Promise<[[number, number], [number, number]] | null>;
  /** Quién está en un cuarto y en qué casilla va (para los monstruos) */
  people(room: string): Array<{ login: string; x: number; y: number }>;
  conns(): Conn[];
  /**
   * Cuándo se derrotó al jefe de cada piso, guardado de verdad (el servidor se
   * duerme y lo que está solo en memoria se pierde: el jefe volvía enseguida)
   */
  bossKills?(): Record<string, number>;
  setBossKill?(n: number, at: number): void;
  /** Pasar Rupias de un jugador a otro al momento (intercambios). null = el banco aún no está listo */
  transfer?(from: string, to: string, amount: number): Promise<{ ok: boolean; reason?: string } | null>;
  /** Guardar aparte (grupos, mercado) */
  get?<T>(key: string): Promise<T | undefined>;
  put?(key: string, v: unknown): void;
  /** Cuánto tiempo lleva su cuenta en el club (ms) */
  age?(login: string): Promise<number>;
  /** Quitar Rupias (la comisión del mercado). null: el banco aún no está listo */
  burn?(login: string, amount: number): Promise<{ ok: boolean; reason?: string } | null>;
  /** Tierras salvajes: el cuarto de la zona (ya cargado) y los lugares seguros (llegada, piedra de viaje) */
  wildRoom?(zone: string): { room: Room; safe: Array<[number, number]> } | null;
  /** Cualquier zona del mundo (se carga si hace falta): para los mapas del tesoro */
  zoneRoom?(zone: string): Promise<Room | null>;
}

/** Algo a la venta en el mercado */
interface Listing {
  id: number;
  /** Quién vende */
  s: string;
  sn: string;
  item: string;
  n: number;
  /** Precio total */
  price: number;
  at: number;
}
/** Mercado: comisión, cuánto puede tener cada quien y cuánto dura cada venta */
export const MARKET_FEE_PCT = 5;
export const MARKET_MAX_EACH = 10;
export const MARKET_MS = 7 * 86400_000;
/** Cuentas nuevas (menos de un día): no pueden dar cosas ni Rupias a otros (evita cuentas de relleno) */
export const NEW_ACCOUNT_MS = 86400_000;
/** Lo más que alguien puede pasar en Rupias por intercambios en un día */
export const TRADE_COINS_DAY = 50_000;

/** Grupo de aventureros (hasta 4): se ven la vida y comparten la experiencia de combate */
interface Party {
  id: number;
  lead: string;
  members: string[];
}
export const PARTY_MAX = 4;
/** Probabilidad de que un monstruo normal suelte equipo */
export const EQUIP_DROP = 0.015;
/** Mazmorras en grupo: por cada jugador de más en el piso, los monstruos aguantan +35%, dan +15% de experiencia y +25% de probabilidad de un segundo botín */
export const CROWD_HP = 0.35;
export const CROWD_XP = 0.15;
export const CROWD_LOOT = 0.25;
/** Parte de la experiencia que reciben los del grupo que están en el mismo piso */
export const PARTY_XP_PCT = 50;
/** Desconectado más de esto: sale del grupo */
export const PARTY_OFF_MS = 15 * 60_000;
/** Intercambio entre dos jugadores */
interface Trade {
  id: number;
  a: string;
  b: string;
  offer: Record<string, { items: Record<string, number>; coins: number }>;
  ok: Record<string, boolean>;
  /** Cambió la oferta hace poco: «Listo» espera un momento (que no te cambien algo justo antes) */
  at: number;
}

/** Un golpe del jefe que ya se avisó: cae en esas casillas a esa hora */
interface Strike {
  k: string;
  tiles: Set<string>;
  at: number;
  dmg: number;
}
/** La pelea contra el jefe de la arena */
interface BossFight {
  id: number;
  awake: boolean;
  phase: number;
  /** Ocupado con un ataque hasta… / siguiente ataque */
  busyUntil: number;
  next: number;
  strikes: Strike[];
  /** Embestida en curso */
  charge: { path: Array<[number, number]>; i: number; stepAt: number; dmg: number; hit: Set<string>; end: "pillar" | "wall" | "free"; pillar: number } | null;
  stunUntil: number;
  /** Cuánto daño hizo cada quien (para el premio) */
  dmgBy: Map<string, number>;
  names: Map<string, string>;
  last: string;
  summon: boolean;
  dead: boolean;
  /** Pasos de un ataque en varios tiempos (combos que vuelven a apuntar) */
  seq?: Array<{ at: number; run: () => void }>;
  /** Último golpe que recibió y cuándo se curó por última vez (si lo dejan en paz, se cura) */
  hitAt?: number;
  healAt?: number;
  /** Lo último que vio (para que los pasos de un combo apunten a donde estás AHORA) */
  live?: { people: Array<{ login: string; x: number; y: number }>; walls: Set<string>; rockAt: Set<string> };
}

/** Un proyectil del jefe: recorre `path` una casilla cada `step` ms */
interface BossShot {
  path: Array<[number, number]>;
  /** Sale a los `delay` ms (antes flota quieto en la primera casilla si `hover`) */
  delay: number;
  step: number;
  vis: string;
  dmg: number;
  hover?: boolean;
}

/** Ángulo (radianes, en casillas) → una de las 8 direcciones (0 = arriba, como DIRS) */
const dir8 = (ux: number, uy: number): number => {
  const a = Math.atan2(uy, ux);
  // DIRS: 0 (0,-1) 1 (1,-1) 2 (1,0) 3 (1,1) 4 (0,1) 5 (-1,1) 6 (-1,0) 7 (-1,-1)
  return (Math.round(a / (Math.PI / 4)) + 2 + 8) % 8;
};

/**
 * Jefes con set de ataques propio (los demás usan el genérico: azote,
 * embestida, ondas, lluvia, rayos, llamar monstruos). Cada ataque dice con
 * qué ganas lo usa según la fase y qué tan cerca está el más cercano.
 */
type KitMove = "tajo" | "espadas" | "parpadeo" | "cadenas" | "juicio";
const BOSS_KITS: Record<string, (ph: number, best: number) => Array<[KitMove, number]>> = {
  // El Rey Penitente: guadaña de cerca, espadas espectrales de lejos; en la
  // fase 2 se teletransporta y levanta cadenas; en la 3, el Juicio (espiral)
  boss_caballero: (ph, best) => [
    ["tajo", best <= 3 ? 6 : 0.6],
    ["espadas", best >= 3 ? 4.5 : 1.6],
    ["parpadeo", ph >= 2 ? (best >= 4 ? 4 : 2.2) : best >= 5 ? 1.4 : 0],
    ["cadenas", ph >= 2 ? 2.6 : 0.9],
    ["juicio", ph >= 3 ? 3.2 : 0],
  ],
};

/** Una zona que pega cada 0.6 s a los monstruos que estén encima */
interface Field {
  id: number;
  by: string;
  tiles: Set<string>;
  until: number;
  next: number;
  dmg: number;
  slow?: boolean;
  stun?: number;
  /** Trampa: se acaba al atrapar a uno */
  once?: boolean;
}
/** Invocación de un jugador: camina hacia el monstruo más cercano y le pega */
interface Ally {
  id: number;
  owner: string;
  k: string;
  x: number;
  y: number;
  hp: number;
  max: number;
  dmg: number;
  until: number;
  nextAt: number;
  atkAt: number;
  dead?: boolean;
}
/** Daño ya calculado (habilidades, zonas, invocaciones) */
interface Hit {
  dmg: number;
  crit: boolean;
  stun?: number;
  slow?: number;
  dot?: { pct: number; ms: number };
  kb?: number;
  leech?: number;
}

interface Floor {
  n: number;
  room: Room;
  rocks: Map<number, FloorRock>;
  mons: MonState[];
  infested: boolean;
  dark: boolean;
  ladder: boolean;
  kind: FloorKind;
  /** Número de esta versión del piso: si la página trae otro, tiene un piso viejo y se le vuelve a mandar */
  fid: number;
  /** Cofres con rareza: quién ya abrió cada uno */
  opened: Map<number, Set<string>>;
  /** Cofres que son mímicos (uid → lo que sueltan al morir) */
  mimics: Map<number, ChestRarity>;
  /** Cofres cerrados con llave (guardan algo una rareza mejor) */
  locked: Set<number>;
  /** Rocas que esconden una llave para esos cofres */
  keyRocks: Set<number>;
  /** Sala del acertijo: cómo va y si ya se resolvió */
  puzzle?: FloorPuzzle & { pin: number[]; solved: boolean; by?: string; lit?: Map<number, number> };
  /** Cofres sellados (se abren al resolver el acertijo) */
  sealed: Set<number>;
  /** Llaves de este piso que tiene cada quien (no salen del piso) */
  keys: Map<string, number>;
  /** Dónde están parados los jugadores (los monstruos no se meten ahí) */
  pTiles?: Set<string>;
  /** Zonas de las habilidades (fuego, veneno, trampas…) */
  fields: Field[];
  /** Esqueletos y lobos de los jugadores */
  allies: Ally[];
  boss: BossFight | null;
  pillars: Set<number>;
  /** Desde cuándo no hay nadie (para volver a armarlo) */
  emptySince: number;
  day: number;
  rnd: () => number;
  /** Tierra salvaje (no un piso de la mina): el cuarto es la zona del mundo de verdad */
  wild?: WildState;
}
interface WildState {
  zone: string;
  z: WildZone;
  grid: Grid;
  /** Donde no entran (llegada, piedra de viaje y salidas): ahí se está a salvo */
  safe: Set<string>;
  /** Casillas donde pueden aparecer */
  cells: Array<[number, number]>;
  roomRef: Room;
  /** Cuándo sale cada uno de los que faltan */
  next: number[];
  seq: number;
}
/** Radio del círculo que marca un mapa del tesoro */
const TMAP_R = 5;
/** Qué tan seguido suelta un mapa del tesoro un monstruo de las tierras salvajes */
const TMAP_DROP = 0.012;
/** Lo que tarda en volver a salir un monstruo de las tierras salvajes */
const WILD_RESPAWN_MS: [number, number] = [25_000, 55_000];

const fmt = (n: number) => n.toLocaleString("es-MX");
const K = (x: number, y: number) => `${x},${y}`;
const cheb = (ax: number, ay: number, bx: number, by: number) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const DIRS: Array<[number, number]> = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];
const dirIndex = (dx: number, dy: number): number => {
  const k = DIRS.findIndex(([a, b]) => a === Math.sign(dx) && b === Math.sign(dy));
  return k < 0 ? 4 : k;
};
/** Un piso vacío se vuelve a armar después de esto */
const FLOOR_TTL_MS = 3 * 60_000;
const DAY_MS = MINE_DAY_MS;
/** Tras recibir un golpe, un ratito sin que te vuelvan a pegar */
const HURT_IFRAMES_MS = 700;
const PICK_GAP_MS = 330;
const TICK_MS = 200;
/** Cosas del piso que no se pueden atravesar caminando */
const SOLID = new Set(["mn_up", "mn_elevator", "mn_chest", "mn_chest_comun", "mn_chest_raro", "mn_chest_epico", "mn_chest_legend", "mn_chest_mitico", "mn_pillar", "mn_pillar_h", "mn_pillar_l"]);

/** El jefe de esa pelea: por el monstruo (si ya está) o por el bioma del piso */
function bossInfoOf(f: Floor, k?: string): BossInfo {
  return (k && BOSS_BY_ID[k]) || bossOf(f.n, f.day);
}

export class MineDesk {
  private floors = new Map<number, Floor>();
  private lastAt = new Map<string, number>();
  private hurtUntil = new Map<string, number>();
  /** Rodando (voltereta): hasta cuándo no le pegan */
  private rollUntil = new Map<string, number>();
  rolled(login: string, until: number): void {
    this.rollUntil.set(login, until);
  }
  /** Mejoras temporales de cada jugador (habilidades) */
  private buffs = new Map<string, Array<{ b: Buff; until: number }>>();
  /** Espera de cada habilidad (login:id → cuándo se puede otra vez) */
  private cds = new Map<string, number>();
  private tickN = 0;
  private nextFx = 1;
  /** Cuándo se derrotó al jefe de cada piso (vuelve después de BOSS_RESPAWN_MS) */
  private bossKilledAt = {
    get: (n: number): number | undefined => this.host.bossKills?.()[String(n)] ?? this.bossMem.get(n),
    set: (n: number, at: number): void => {
      this.bossMem.set(n, at);
      this.host.setBossKill?.(n, at);
    },
  };
  private bossMem = new Map<number, number>();
  private seq = 1;
  private profs = new Map<string, Prof>();
  constructor(private host: MineHost) {}

  // ════════════════════ perfil ════════════════════

  private async mineOf(login: string, name: string): Promise<{ p: Prof; m: MineProfile & { cur?: number } }> {
    const p = await this.host.profile(login, name);
    this.profs.set(login, p);
    if (this.profs.size > 3000) this.profs.clear();
    const now = this.host.now();
    if (!p.mine || !(p.mine as { __ok?: boolean }).__ok) {
      const cur = p.mine?.cur;
      p.mine = fixMine(p.mine, now) as MineProfile & { cur?: number };
      if (cur) p.mine.cur = cur;
      // La mina cambió: se borra la exploración (una sola vez por jugador)
      if ((p.mine.era ?? 0) < MINE_ERA) {
        const had = p.mine.deepest > 0;
        p.mine.deepest = 0;
        p.mine.chests = [];
        p.mine.cur = 0;
        p.mine.era = MINE_ERA;
        this.host.saveProfile(login);
        if (had) this.host.toLogin(login, { t: "toast", ok: true, text: "⛏️ La mina cambió: tu exploración empieza otra vez desde el piso 1 (te quedas con tu equipo, niveles y objetos)" });
      }
      Object.defineProperty(p.mine, "__ok", { value: true, enumerable: false });
    }
    return { p, m: p.mine };
  }

  /** ¿Está dentro de un piso? (ahí no se recupera la vida sola) */
  private inFloor(login: string): boolean {
    return this.host.conns().some((c) => c.login === login && isMineFloor(c.room));
  }

  private view(m: MineProfile, login = "") {
    const now = this.host.now();
    return {
      hp: m.hp,
      max: maxHp(m),
      def: defenseOf(m),
      deepest: m.deepest,
      pick: m.pick,
      weapon: m.weapon,
      weapons: m.weapons,
      gear: m.gear,
      boots: m.boots,
      rings: m.rings,
      bag: m.bag,
      bagSlots: bagSlots(m),
      bagLv: m.bagLv,
      mxp: m.mxp,
      cxp: m.cxp,
      mlv: levelOf(m.mxp),
      clv: levelOf(m.cxp),
      kills: m.kills,
      goals: m.goals,
      chests: m.chests,
      dex: m.dex,
      smelt: m.smelt,
      earned: m.earned,
      deaths: m.deaths,
      st: m.st,
      pts: statPointsFree(m),
      wlv: m.wlv,
      atk: Math.round(attackMult(m) * 100),
      mag: Math.round(magicMult(m) * 100),
      gap: atkGap(WEAPON_BY_ID[m.weapon] ?? WEAPON_BY_ID.espada_oxidada, m),
      cls: m.cls,
      kx: m.kx,
      armor: m.armor,
      armors: m.armors,
      cds: this.cdsOf(login, m),
      buffs: this.buffList(login),
      crit: Math.round(critOf(WEAPON_BY_ID[m.weapon] ?? WEAPON_BY_ID.espada_oxidada, m) * 100),
      sp: m.sp,
      smax: maxSp(m),
      qb: m.qb,
      q: m.q,
      gem: m.gem,
      // Mapa del tesoro: la zona, el círculo marcado y la pista (el lugar exacto no se manda)
      tmap: m.tmap ? { z: m.tmap.z, cx: m.tmap.cx, cy: m.tmap.cy, r: TMAP_R, hint: m.tmap.hint } : null,
      tdug: m.tdug ?? 0,
      barnHave: Object.fromEntries(RECIPE_BARN.map((b) => [b, this.barnCount((this.profs.get(login)?.farm?.barn ?? {}) as Record<string, number>, b)])),
      wb: (() => {
        const wk = questWeek(now);
        const b = weeklyBoss(wk);
        return { id: b.id, name: MON_BY_ID[b.id]?.name ?? b.title, title: b.title, biome: BOSS_BIOME[b.id] ?? "", done: m.wb === wk };
      })(),
      now,
    };
  }

  async state(c: Conn, extra: Record<string, unknown> = {}): Promise<void> {
    const { m } = await this.mineOf(c.login, c.name);
    this.sendMe(c.login, m, extra);
  }

  private sendMe(login: string, m: MineProfile, extra: Record<string, unknown> = {}): void {
    const fl = this.inFloor(login);
    settleHp(m, this.host.now(), !fl);
    settleSp(m, this.host.now(), fl);
    // Lo que se puede comer de su granja (el granero)
    const food: Array<{ id: string; name: string; emoji: string; heal: number; sta: number; n: number }> = [];
    for (const [key, n] of Object.entries(this.profs.get(login)?.farm?.barn ?? {})) {
      if (!(n > 0)) continue;
      const t = barnThing(key);
      const heal = t ? farmHeal(t.sell, t.kind, t.q, t.id) : 0;
      if (t && heal) food.push({ id: `farm:${key}`, name: t.name + (t.q ? " " + "★".repeat(t.q) : ""), emoji: t.emoji, heal, sta: farmSta(heal), n });
    }
    food.sort((a, b) => b.heal - a.heal);
    this.host.toLogin(login, { t: "mn-me", me: this.view(m, login), food: food.slice(0, 30), cfg: this.host.config(), online: this.host.online(), owed: this.host.owed?.(login) ?? 0, ...extra });
    this.partyDirty(login);
  }

  /** Vida y estamina (mensaje cortito: se manda seguido) */
  private pushSt(login: string, m: MineProfile): void {
    this.host.toLogin(login, { t: "rp-st", hp: m.hp, max: maxHp(m), sp: m.sp, smax: maxSp(m) });
    this.partyDirty(login);
  }

  /**
   * Gasta estamina (trabajar la granja, picar). Devuelve false si no le alcanza
   * (y le avisa que está agotado).
   */
  async tire(login: string, name: string, cost: number): Promise<boolean> {
    const { p, m } = await this.mineOf(login, name);
    const now = this.host.now();
    const fl = this.inFloor(login);
    settleSp(m, now, fl);
    settleHp(m, now, !fl);
    if (m.sp < cost) {
      this.tiredToast(login);
      this.pushSt(login, m);
      return false;
    }
    m.sp -= cost;
    this.host.lazySave(p.login);
    this.pushSt(login, m);
    return true;
  }

  /**
   * Premios que vienen de fuera de la mina (misiones semanales, rachas…):
   * una pieza de equipo con rareza («equip»: qué tan buena) o una gema al azar.
   * Devuelve el texto de lo que le tocó.
   */
  async reward(login: string, name: string, what: { equip?: number; gem?: boolean }): Promise<string> {
    const { p, m } = await this.mineOf(login, name);
    let text = "";
    if (what.equip !== undefined) {
      const reach = Math.max(5, m.deepest);
      const pool = [...WEAPONS.filter((w) => w.price > 0 && w.unlock <= reach && canWield(m.cls, w.type)).map((w) => ({ id: w.id, name: w.name })), ...ARMORS.filter((a) => a.price > 0 && a.unlock <= reach && canWear(m.cls, a)).map((a) => ({ id: a.id, name: `${a.emoji} ${a.name}` })), ...GEAR.filter((g) => g.price > 0 && g.unlock <= reach).map((g) => ({ id: g.id, name: `${g.emoji} ${g.name}` }))];
      if (pool.length) {
        const pick = pool[Math.floor(Math.random() * pool.length)];
        const got = gainEquip(m, pick.id, Math.random, what.equip);
        if (!got.isNew && !got.better) this.give(m, { chatarra: 2 + got.q });
        text = got.isNew || got.better ? qualityName(pick.name, got.q) : `${qualityName(pick.name, got.q)} (repetida: chatarra)`;
      }
    }
    if (what.gem) {
      const gems = Object.keys(GEM_FX).filter((g) => g !== "prisma");
      const g = Math.random() < 0.08 ? "prisma" : gems[Math.floor(Math.random() * gems.length)];
      const { lost } = this.give(m, { [g]: 1 });
      text = lost.length ? "" : `${ITEM_BY_ID[g].emoji} ${ITEM_BY_ID[g].name}`;
    }
    this.host.saveProfile(p.login);
    this.sendMe(login, m);
    return text;
  }

  /** Jefe de mundo: un golpe con su arma (gasta 2 de estamina; sin estamina pega a la mitad) */
  async worldHit(login: string, name: string): Promise<{ dmg: number; crit: boolean } | null> {
    const { p, m } = await this.mineOf(login, name);
    const now = this.host.now();
    settleHp(m, now, true);
    settleSp(m, now, false);
    if (m.hp <= 0) return null;
    const w = WEAPON_BY_ID[m.weapon] ?? WEAPON_BY_ID.espada_oxidada;
    const roll = this.basicRoll(login, w, m, Math.random);
    const tired = m.sp < 2;
    if (!tired) m.sp -= 2;
    else this.tiredToast(login);
    this.host.lazySave(p.login);
    this.pushSt(login, m);
    return { dmg: Math.max(1, Math.round(roll.dmg * (tired ? 0.5 : 1))), crit: roll.crit };
  }
  /** Jefe de mundo: le pega a alguien (la defensa ayuda). Si llega a 0 queda derrotado (con 1 de vida) */
  async worldHurt(login: string, name: string, dmg: number): Promise<{ hp: number; down: boolean }> {
    const { p, m } = await this.mineOf(login, name);
    const now = this.host.now();
    settleHp(m, now, true);
    const real = Math.max(1, Math.round(dmg - defenseOf(m)));
    m.hp -= real;
    const down = m.hp <= 0;
    if (down) m.hp = 1;
    this.host.lazySave(p.login);
    this.pushSt(login, m);
    return { hp: m.hp, down };
  }

  /** Cuánta estamina tiene ahora */
  async stamina(login: string, name: string): Promise<number> {
    const { m } = await this.mineOf(login, name);
    settleSp(m, this.host.now(), this.inFloor(login));
    return m.sp;
  }

  /** «Estás agotado» (no más de una vez cada 6 s) */
  private tiredToast(login: string): void {
    const now = this.host.now();
    const k = `tired:${login}`;
    if (now - (this.lastAt.get(k) ?? 0) < 6000) return;
    this.lastAt.set(k, now);
    this.host.toLogin(login, { t: "toast", ok: false, text: "Estás agotado: come algo (barra rápida o inventario) o descansa un momento" });
  }

  /** Lo que la página necesita del piso al entrar (los monstruos) */
  private floorView(f: Floor, login: string, m: MineProfile) {
    const now = this.host.now();
    return {
      t: "mn-floor",
      n: f.n,
      fid: f.fid,
      ...(f.wild ? { wild: f.wild.z.name, wlv: f.wild.z.lv } : {}),
      biome: biomeOf(f.n, f.day),
      day: f.day,
      infested: f.infested,
      dark: f.dark,
      kind: f.kind,
      kname: FLOOR_KINDS[f.kind].name,
      boss: f.boss && !f.boss.dead ? this.bossView(f, f.boss) : null,
      trapped: f.kind === "arena" && !!f.boss && !f.boss.dead,
      bossCd: f.kind === "arena" && (!f.boss || f.boss.dead) ? Math.max(0, (this.bossKilledAt.get(f.n) ?? 0) + BOSS_RESPAWN_MS - now) : 0,
      chestOpen: m.chests.includes(f.n),
      chestsOpen: [...f.opened.entries()].filter(([, who]) => who.has(login)).map(([uid]) => uid),
      locked: [...f.locked, ...f.sealed],
      ...(f.puzzle ? { puzzle: this.puzzleView(f) } : {}),
      keyRocks: [...f.keyRocks],
      keys: f.keys.get(login) ?? 0,
      left: f.mons.filter((x) => !x.dead).length,
      mons: f.mons.filter((x) => !x.dead).map((x) => ({ id: x.id, k: x.k, lv: x.lv, hp: x.hp, max: x.max, x: x.x, y: x.y, px: x.px, py: x.py, el: Math.max(0, now - x.t0), ms: x.ms, ...(x.dis ? { dis: true } : {}) })),
      rocks: [...f.rocks.values()].filter((r) => r.hits > 0).map((r) => [r.uid, Math.max(0, 1 - r.hits / (r.hard ?? ROCKS[r.id].hard))]),
      allies: f.allies.filter((x) => !x.dead).map((x) => ({ id: x.id, k: x.k, hp: x.hp, max: x.max, x: x.x, y: x.y, owner: x.owner })),
      fields: f.fields.filter((z) => z.until > now).map((z) => ({ id: z.id, tiles: [...z.tiles].flatMap((t) => t.split(",").map(Number)), ms: z.until - now })),
      login,
    };
  }

  // ════════════════════ pisos ════════════════════

  private floor(n: number): Floor {
    if (WILD_BY_N[n]) return this.wildFloor(n);
    const now = this.host.now();
    const day = Math.floor(now / DAY_MS);
    let f = this.floors.get(n);
    // Un piso vacío hace rato (o de otro día) se vuelve a armar. Si en realidad
    // hay alguien adentro (se marcó vacío por un instante), NO se rearma: se
    // quedarían con un piso viejo en pantalla y el acertijo dejaría de responder.
    if (f && f.emptySince && (now - f.emptySince > FLOOR_TTL_MS || f.day !== day)) {
      if (this.occupied(f)) f.emptySince = 0;
      else f = undefined;
    }
    if (!f) {
      const seed = (day * 7919 + n * 131 + this.seq++ * 977) >>> 0;
      const killed = this.bossKilledAt.get(n) ?? 0;
      const g = genFloor(n, seed, now, { boss: !killed || now - killed > BOSS_RESPAWN_MS, day });
      f = {
        n,
        room: g.room,
        rocks: g.rocks,
        mons: g.mons,
        infested: g.infested,
        dark: g.dark,
        ladder: g.ladder,
        kind: g.kind,
        fid: 1 + randomInt(1_000_000_000),
        opened: new Map(),
        mimics: new Map(g.mimics),
        locked: new Set(),
        keyRocks: new Set(),
        sealed: new Set(g.puzzle?.chest ? [g.puzzle.chest] : []),
        ...(g.puzzle ? { puzzle: { ...g.puzzle, pin: [], solved: false } } : {}),
        keys: new Map(),
        fields: [],
        allies: [],
        pillars: new Set(g.pillars),
        boss: g.boss
          ? { id: g.boss, awake: false, phase: 1, busyUntil: 0, next: 0, strikes: [], charge: null, stunUntil: 0, dmgBy: new Map(), names: new Map(), last: "", summon: false, dead: false }
          : null,
        emptySince: 0,
        day,
        rnd: () => randomInt(1_000_000) / 1_000_000,
      };
      // Desde el piso 3, algunos cofres vienen cerrados con llave (los mímicos no).
      // Sus llaves están escondidas en rocas del mismo piso: dos por cofre.
      if (n >= 3) {
        const ff = f;
        const rocks = [...ff.rocks.keys()].sort(() => ff.rnd() - 0.5);
        for (const it of ff.room.items) {
          if (!chestRarityOf(it.id) || ff.mimics.has(it.uid) || ff.rnd() >= 0.35 || rocks.length < 2) continue;
          ff.locked.add(it.uid);
          ff.keyRocks.add(rocks.pop()!);
          ff.keyRocks.add(rocks.pop()!);
        }
      }
      this.floors.set(n, f);
    }
    return f;
  }

  // ════════════════════ tierras salvajes ════════════════════

  /** Una zona salvaje del mundo como «piso» de pelea (mismos monstruos, golpes y habilidades que en la mina) */
  private wildFloor(n: number): Floor {
    const zone = WILD_BY_N[n];
    const now = this.host.now();
    const live = this.host.wildRoom?.(zone) ?? null;
    let f = this.floors.get(n);
    if (f) {
      // Los administradores rearmaron la zona: los monstruos caminan por la nueva
      if (live && f.wild && f.wild.roomRef !== live.room) {
        f.room = live.room;
        this.wildPrep(f, zone, live.safe);
      }
      return f;
    }
    const room: Room = live?.room ?? { owner: zone, ownerName: "", name: WILD[zone].name, floor: "floor_grass", wall: "", locked: false, items: [], w: 52, d: 48, outdoor: true, nextUid: 1 };
    f = {
      n,
      room,
      rocks: new Map(),
      mons: [],
      infested: false,
      dark: false,
      ladder: false,
      kind: "cueva",
      fid: 1 + randomInt(1_000_000_000),
      opened: new Map(),
      mimics: new Map(),
      locked: new Set(),
      keyRocks: new Set(),
      sealed: new Set(),
      keys: new Map(),
      fields: [],
      allies: [],
      pillars: new Set(),
      boss: null,
      emptySince: 0,
      day: Math.floor(now / DAY_MS),
      rnd: () => randomInt(1_000_000) / 1_000_000,
    };
    this.wildPrep(f, zone, live?.safe ?? []);
    for (let k = 0; k < WILD[zone].count; k++) this.wildSpawn(f, now, false);
    this.floors.set(n, f);
    return f;
  }

  /** Lo que no se pisa, dónde se está a salvo y dónde pueden salir */
  private wildPrep(f: Floor, zone: string, safePts: Array<[number, number]>): void {
    const grid = gridOf(f.room);
    const safe = new Set<string>();
    const mark = (x: number, y: number, r: number) => {
      for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) safe.add(K(x + dx, y + dy));
    };
    for (const [x, y] of safePts) mark(x, y, 5);
    for (const e of f.room.exits ?? []) for (let dx = 0; dx < (e.w ?? 1); dx++) for (let dy = 0; dy < (e.d ?? 1); dy++) mark(e.x + dx, e.y + dy, 3);
    const cells: Array<[number, number]> = [];
    for (let x = 1; x < grid.w - 1; x++)
      for (let y = 1; y < grid.d - 1; y++) {
        const k = K(x, y);
        if (grid.blocked.has(k) || safe.has(k)) continue;
        // Que no salgan encerrados (al menos dos casillas libres alrededor)
        let free = 0;
        for (const [dx, dy] of DIRS) if (!grid.blocked.has(K(x + dx, y + dy))) free++;
        if (free >= 3) cells.push([x, y]);
      }
    const prev = f.wild;
    f.wild = { zone, z: WILD[zone], grid, safe, cells, roomRef: f.room, next: prev?.next ?? [], seq: prev?.seq ?? 1 };
  }

  /** Sale un monstruo de la zona (lejos de la gente si «away») */
  private wildSpawn(f: Floor, now: number, away: boolean): MonState | null {
    const w = f.wild;
    if (!w || !w.cells.length) return null;
    const z = w.z;
    let t = f.rnd() * z.mons.reduce((a, b) => a + b.w, 0);
    let e = z.mons[0];
    for (const x of z.mons) if ((t -= x.w) < 0) {
      e = x;
      break;
    }
    const md = MON_BY_ID[e.k];
    if (!md) return null;
    const people = away ? this.host.people(f.room.owner) : [];
    for (let tries = 0; tries < 40; tries++) {
      const [x, y] = w.cells[Math.floor(f.rnd() * w.cells.length)];
      if (people.some((pp) => cheb(pp.x, pp.y, x, y) < 9)) continue;
      if (f.mons.some((o) => !o.dead && cheb(o.x, o.y, x, y) < 2)) continue;
      const lv = z.lv[0] + Math.floor(f.rnd() * (z.lv[1] - z.lv[0] + 1));
      const pow = e.pow ?? 1;
      const hp = Math.max(6, Math.round(monHpAt(md, lv) * pow));
      w.seq = (w.seq % 90_000) + 1;
      const mo: MonState = { id: w.seq, k: md.id, lv, hp, max: hp, x, y, px: x, py: y, t0: now, ms: 0, nextAt: now + 600, atkAt: now + 600, ...(pow !== 1 ? { pow } : {}), ...(md.disguise ? { dis: true } : {}) };
      f.mons.push(mo);
      return mo;
    }
    return null;
  }

  /** Tierras salvajes: los que faltan vuelven a salir (de a poco y lejos de la gente) */
  private wildRefill(f: Floor, now: number): void {
    const w = f.wild!;
    if (f.mons.length > w.z.count * 2) f.mons = f.mons.filter((x) => !x.dead);
    const alive = f.mons.filter((x) => !x.dead).length;
    const missing = w.z.count - alive;
    // Un turno para cada uno que falta
    while (w.next.length < missing) w.next.push(now + WILD_RESPAWN_MS[0] + Math.floor(f.rnd() * (WILD_RESPAWN_MS[1] - WILD_RESPAWN_MS[0])));
    if (w.next.length > missing) w.next.length = Math.max(0, missing);
    const due = w.next.filter((t) => t <= now);
    if (!due.length) return;
    w.next = w.next.filter((t) => t > now);
    const out: MonState[] = [];
    for (let k = 0; k < due.length; k++) {
      const mo = this.wildSpawn(f, now, true);
      if (mo) out.push(mo);
      else w.next.push(now + 5000);
    }
    if (out.length) this.host.toRoom(f.room.owner, { t: "mn-spawn", wild: true, mons: out.map((x) => ({ id: x.id, k: x.k, lv: x.lv, hp: x.hp, max: x.max, x: x.x, y: x.y, px: x.px, py: x.py, el: 0, ms: 0, ...(x.dis ? { dis: 1 } : {}) })) });
  }

  /** El cuarto de un piso (lo pide el núcleo al entrar) */
  roomFor(owner: string): Room | null {
    const n = floorOf(owner);
    return n ? this.floor(n).room : null;
  }

  /** ¿Puede entrar a ese piso? (solo si llegó bajando o por el elevador) */
  async canEnter(c: Conn, owner: string): Promise<boolean> {
    const n = floorOf(owner);
    if (!n) return true;
    const { m } = await this.mineOf(c.login, c.name);
    return m.cur === n;
  }

  /** Al entrar a un cuarto de la mina: su estado y (en un piso) los monstruos */
  async entered(c: Conn, owner: string): Promise<void> {
    const { p, m } = await this.mineOf(c.login, c.name);
    if (isWild(owner)) {
      const f = this.floor(WILD[owner].n);
      f.emptySince = 0;
      this.host.send(c.id, this.floorView(f, c.login, m));
      this.sendMe(c.login, m);
      return;
    }
    const n = floorOf(owner);
    if (!n && m.cur) {
      m.cur = 0;
      this.host.saveProfile(p.login);
    }
    if (n) {
      const f = this.floor(n);
      f.emptySince = 0;
      this.host.send(c.id, this.floorView(f, c.login, m));
    }
    this.sendMe(c.login, m);
  }

  /** Salió de un cuarto (si el piso queda vacío, empieza a contar para rearmarse) */
  left(owner: string): void {
    const n = fightFloor(owner);
    if (!n) return;
    const f = this.floors.get(n);
    if (!f) return;
    if (!this.host.conns().some((c) => c.room === owner)) f.emptySince = this.host.now();
  }

  /** Al salir de la mina a otro lado: ya no está «dentro» */
  async leftMine(login: string, name: string): Promise<void> {
    const { p, m } = await this.mineOf(login, name);
    if (m.cur) {
      m.cur = 0;
      this.host.saveProfile(p.login);
    }
  }

  /** ¿Hace falta el tic? (alguien está en un piso con monstruos) */
  active(): boolean {
    for (const f of this.floors.values()) if (!f.emptySince && f.mons.some((m) => !m.dead)) return true;
    return false;
  }

  /** Pisos sin nadie desde hace rato: fuera de la memoria */
  sweep(): void {
    const now = this.host.now();
    // Del grupo se sale quien lleva un buen rato desconectado
    for (const [login, at] of this.ptOff) {
      if (this.connOf(login)) this.ptOff.delete(login);
      else if (now - at > PARTY_OFF_MS) {
        this.ptOff.delete(login);
        this.leaveParty(login, "gone");
      }
    }
    for (const [n, f] of this.floors) {
      if (!f.emptySince || now - f.emptySince <= FLOOR_TTL_MS) continue;
      if (this.occupied(f)) f.emptySince = 0;
      else this.floors.delete(n);
    }
  }

  /** ¿Hay alguien en ese piso? (su muñeco o su conexión) */
  private occupied(f: Floor): boolean {
    const owner = f.room.owner;
    return this.host.people(owner).length > 0 || this.host.conns().some((c) => c.room === owner);
  }

  // ════════════════════ mensajes ════════════════════

  async handle(c: Conn, t: string, msg: Record<string, unknown>, err: (t: string) => void): Promise<void> {
    if (t === "mn-state") return this.state(c);
    if (t.startsWith("pt-")) return this.partyMsg(c, t, msg, err);
    if (t.startsWith("tr-")) return this.tradeMsg(c, t, msg, err);
    if (t.startsWith("mk-")) return this.marketMsg(c, t, msg, err);
    const now = this.host.now();
    // Tierras salvajes: se pelea igual que en la mina (atacar, habilidades y volver a sincronizar)
    if (isWild(c.room) && (t === "mn-atk" || t === "mn-skill" || t === "mn-sync")) {
      const lk = t === "mn-skill" ? `${c.id}:${t}:${String(msg.id ?? "")}` : `${c.id}:${t}`;
      if (now - (this.lastAt.get(lk) ?? 0) < (t === "mn-atk" ? 90 : 100)) return;
      this.lastAt.set(lk, now);
      const f = this.floor(WILD[c.room!].n);
      if (msg.fid !== undefined && Number(msg.fid) !== f.fid) return this.resync(c);
      if (t === "mn-atk") return this.attack(c, Number(msg.dir), err, Number(msg.tgt));
      if (t === "mn-skill") return this.cast(c, String(msg.id ?? ""), Number(msg.dir), err, Number(msg.tgt));
      return;
    }
    // Lo del inventario y la ficha se puede en todo el club (no solo en la mina)
    if (!isMine(c.room)) {
      const lk0 = `${c.id}:${t}`;
      if (now - (this.lastAt.get(lk0) ?? 0) < 150) return;
      this.lastAt.set(lk0, now);
      switch (t) {
        case "mn-eat":
          return this.eat(c, String(msg.id ?? ""), err);
        case "mn-equip":
          return this.equip(c, String(msg.slot ?? ""), msg.id === null ? null : String(msg.id ?? ""), err);
        case "mn-drop":
          return this.drop(c, String(msg.id ?? ""), err, Number(msg.n));
        case "mn-stat":
          return this.addStat(c, String(msg.s ?? ""), err);
        case "mn-qb":
          return this.setQb(c, Number(msg.slot), msg.id === null ? null : String(msg.id ?? ""), err);
        case "mn-gem":
          return this.socket(c, String(msg.id ?? ""), msg.gem ? String(msg.gem) : null, err);
        case "mn-craft":
          return this.craft(c, String(msg.id ?? ""), err);
        case "mn-upq":
          return this.upgradeQuality(c, String(msg.id ?? ""), err);
        case "tm-read":
          return this.readMap(c, err);
        case "tm-dig":
          return this.dig(c, err);
        case "tm-drop":
          return this.dropMap(c);
        case "mn-buy":
          // La comida y las pociones se compran donde sea (el boticario viaja con la mochila)
          if (String(msg.item ?? "").startsWith("food:")) return this.buy(c, String(msg.item), err);
          break;
      }
      return err("Eso solo se puede en la mina");
    }
    if (t === "mn-qb") return this.setQb(c, Number(msg.slot), msg.id === null ? null : String(msg.id ?? ""), err);
    if (t === "mn-gem") return this.socket(c, String(msg.id ?? ""), msg.gem ? String(msg.gem) : null, err);
    if (t === "mn-craft") return this.craft(c, String(msg.id ?? ""), err);
    if (t === "mn-upq") return this.upgradeQuality(c, String(msg.id ?? ""), err);
    if (t === "tm-read") return this.readMap(c, err);
    if (t === "tm-dig") return this.dig(c, err);
    if (t === "tm-drop") return this.dropMap(c);
    const gap = t === "mn-atk" ? 90 : 100;
    // (cada habilidad cuenta aparte: se pueden usar dos seguidas)
    const lk = t === "mn-skill" ? `${c.id}:${t}:${String(msg.id ?? "")}` : `${c.id}:${t}`;
    if (now - (this.lastAt.get(lk) ?? 0) < gap) return;
    this.lastAt.set(lk, now);
    if (this.lastAt.size > 20_000) this.lastAt.clear();
    const n = floorOf(c.room);
    // ¿La página tiene este mismo piso? (el servidor pudo reiniciarse y armarlo de nuevo:
    // entonces vería monstruos y rocas que ya no están, y no vería los que sí)
    if (n && (t === "mn-sync" || msg.fid !== undefined) && Number(msg.fid) !== this.floor(n).fid) return this.resync(c);
    if (t === "mn-sync") return;
    switch (t) {
      case "mn-hit":
        return this.hit(c, Number(msg.uid), err);
      case "mn-atk":
        return this.attack(c, Number(msg.dir), err, Number(msg.tgt));
      case "mn-down":
        return this.down(c, Number(msg.uid), err);
      case "mn-up":
        return this.up(c, err);
      case "mn-go":
        return this.elevator(c, Number(msg.floor), err);
      case "mn-puzzle":
        return this.puzzleUse(c, Number(msg.uid), err);
      case "mn-chest":
        return this.chest(c, Number(msg.uid), err);
      case "mn-eat":
        return this.eat(c, String(msg.id ?? ""), err);
      case "mn-equip":
        return this.equip(c, String(msg.slot ?? ""), msg.id === null ? null : String(msg.id ?? ""), err);
      case "mn-drop":
        return this.drop(c, String(msg.id ?? ""), err, Number(msg.n));
      case "mn-stat":
        return this.addStat(c, String(msg.s ?? ""), err);
      case "mn-skill":
        return this.cast(c, String(msg.id ?? ""), Number(msg.dir), err, Number(msg.tgt));
      case "mn-class":
        return this.pickClass(c, String(msg.id ?? ""), err);
      case "mn-learn":
        return this.learn(c, String(msg.id ?? ""), err);
      case "mn-spec":
        return this.pickSpec(c, String(msg.id ?? ""), err);
      case "mn-bar":
        return this.setBar(c, Number(msg.slot), msg.id === null ? null : String(msg.id ?? ""), err);
      default:
        break;
    }
    // Gaspar, el mercader errante, vende en su piso
    if (n && t === "mn-buy" && String(msg.item ?? "").startsWith("merch:")) return this.buy(c, String(msg.item), err);
    // Lo demás es de la herrería y el gremio (en la entrada)
    if (n) return err("Eso se hace en la entrada de la mina");
    switch (t) {
      case "mn-sell":
        return this.sell(c, msg.items, err);
      case "mn-smelt":
        return this.smelt(c, String(msg.bar ?? ""), Math.floor(Number(msg.n)), err);
      case "mn-collect":
        return this.collect(c, err);
      case "mn-geode":
        return this.geodeBuy(c, String(msg.id ?? ""), Math.floor(Number(msg.n)), err);
      case "mn-buy":
        return this.buy(c, String(msg.item ?? ""), err);
      case "mn-goal":
        return this.goal(c, String(msg.id ?? ""), err);
    }
  }

  /** Le vuelve a mandar el piso como está ahora (se re-entra al mismo cuarto) */
  private async resync(c: Conn): Promise<void> {
    const now = this.host.now();
    const k = `sync:${c.id}`;
    if (now - (this.lastAt.get(k) ?? 0) < 2500) return;
    this.lastAt.set(k, now);
    if (c.room && isMineFloor(c.room)) await this.host.joinRoom(c, c.room);
    else if (c.room && isWild(c.room)) {
      const f = this.floor(WILD[c.room].n);
      const { m } = await this.mineOf(c.login, c.name);
      this.host.send(c.id, this.floorView(f, c.login, m));
    }
  }

  /** Está junto a algo (en la casilla en la que va o a la que llega) */
  private async near(c: Conn, x: number, y: number, w = 1, d = 1, reach = 1): Promise<[number, number] | null> {
    const at = await this.host.where(c.login, c.room ?? "");
    if (!at) return null;
    for (const [px, py] of at) {
      const dx = px < x ? x - px : px >= x + w ? px - (x + w - 1) : 0;
      const dy = py < y ? y - py : py >= y + d ? py - (y + d - 1) : 0;
      if (Math.max(dx, dy) <= reach) return [px, py];
    }
    return null;
  }

  private itemOf(room: Room, uid: number): Placed | undefined {
    return room.items.find((i) => i.uid === uid);
  }

  /** Mete cosas a la mochila; lo que no cabe se queda afuera (y se avisa) */
  private give(m: MineProfile, items: Record<string, number>): { got: Record<string, number>; lost: string[] } {
    const got: Record<string, number> = {};
    const lost: string[] = [];
    for (const [id, k] of Object.entries(items)) {
      if (k <= 0 || !ITEM_BY_ID[id]) continue;
      if (!bagRoom(m, id)) {
        lost.push(id);
        continue;
      }
      m.bag[id] = (m.bag[id] ?? 0) + k;
      got[id] = (got[id] ?? 0) + k;
    }
    return { got, lost };
  }

  private take(m: MineProfile, id: string, k: number): boolean {
    if ((m.bag[id] ?? 0) < k) return false;
    m.bag[id] -= k;
    if (m.bag[id] <= 0) delete m.bag[id];
    return true;
  }

  // ── minar ──

  private async hit(c: Conn, uid: number, err: (t: string) => void): Promise<void> {
    const n = floorOf(c.room);
    if (!n) return;
    const f = this.floor(n);
    const rock = f.rocks.get(uid);
    const it = this.itemOf(f.room, uid);
    if (!rock || !it) return;
    const now = this.host.now();
    const k = `pick:${c.login}`;
    const { p, m } = await this.mineOf(c.login, c.name);
    // Sin estamina se pica a la mitad de velocidad
    settleSp(m, now, true);
    const tired = m.sp < 1;
    if (now - (this.lastAt.get(k) ?? 0) < PICK_GAP_MS * Math.max(0.6, 1 - (m.st?.agi ?? 0) * 0.02) * (tired ? 2 : 1)) return;
    const at = await this.near(c, it.x, it.y);
    if (!at) return err("Acércate a la roca");
    this.lastAt.set(k, now);
    if (tired) this.tiredToast(c.login);
    else m.sp -= 1;
    this.host.lazySave(p.login);
    this.pushSt(c.login, m);
    // Los demás ven el pico de quien pica
    this.host.toRoom(c.room!, { t: "mn-swing", login: c.login, dir: dirIndex(it.x - at[0], it.y - at[1]), w: "pico", c: "#9aa4b0", img: `pk_${m.pick}` }, undefined);
    rock.hits += PICKS[m.pick]?.power ?? 1;
    const need = rock.hard ?? ROCKS[rock.id].hard;
    if (rock.hits < need) {
      this.host.toRoom(c.room!, { t: "mn-rock", uid, left: 1 - rock.hits / need, by: c.login });
      return;
    }
    this.breakRock(f, rock, it, c, p, m);
  }

  private breakRock(f: Floor, rock: FloorRock, it: Placed, c: Conn, p: Prof, m: MineProfile): void {
    const def = ROCKS[rock.id];
    f.rocks.delete(rock.uid);
    f.room.items = f.room.items.filter((i) => i.uid !== rock.uid);
    const drops = rockDrops(rock, f.n, m, f.rnd);
    const { got, lost } = this.give(m, drops);
    const lvBefore = levelOf(m.mxp);
    m.mxp += Math.round(def.xp * (currentEvent(this.host.now())?.xp ?? 1));
    // ¡Esta roca escondía la llave de un cofre del piso!
    const key = f.keyRocks.delete(rock.uid);
    if (key) f.keys.set(c.login, (f.keys.get(c.login) ?? 0) + 1);
    const add: Placed[] = [];
    // ¿Salió la escalera?
    const left = [...f.rocks.values()].filter((r) => !ROCKS[r.id].weak).length;
    const monsLeft = f.mons.filter((x) => !x.dead).length;
    if (!f.ladder && !f.infested && f.n < MAX_FLOOR && !def.weak && (f.rnd() < ladderChance(left, m, monsLeft) || left === 0)) {
      f.ladder = true;
      // A partir de la zona de hielo, a veces es un hoyo que baja varios pisos
      const hole = f.n >= 40 && f.n < MAX_FLOOR - 5 && f.rnd() < 0.15;
      const lad: Placed = { uid: f.room.nextUid++, id: hole ? "mn_hole" : "mn_ladder", x: it.x, y: it.y, r: 0 };
      f.room.items.push(lad);
      add.push(lad);
    }
    this.host.toRoom(c.room!, { t: "mn-items", del: [rock.uid], add, fx: { k: "rock", x: it.x, y: it.y, id: rock.id }, by: c.login });
    this.host.saveProfile(p.login);
    const lv = levelOf(m.mxp);
    this.sendMe(c.login, m, {
      got: { items: got, xp: def.xp, skill: "m", ...(lv > lvBefore ? { level: lv } : {}), ...(key ? { key: 1 } : {}) },
      ...(key ? { fkeys: f.keys.get(c.login) ?? 0 } : {}),
      ...(lost.length ? { full: lost } : {}),
    });
  }

  // ── pelear ──

  private async attack(c: Conn, dir: number, err: (t: string) => void, tgt = NaN): Promise<void> {
    if (!Number.isInteger(dir) || dir < 0 || dir > 7) return;
    const room = c.room!;
    const { p, m } = await this.mineOf(c.login, c.name);
    const w = WEAPON_BY_ID[m.weapon] ?? WEAPON_BY_ID.espada_oxidada;
    const now = this.host.now();
    const k = `atk:${c.login}`;
    const spdBuff = this.buffOf(c.login, now).spd ?? 0;
    if (now - (this.lastAt.get(k) ?? 0) < (atkGap(w, m) / (1 + spdBuff)) * 0.8) return;
    this.lastAt.set(k, now);
    const at = await this.host.where(c.login, room);
    if (!at) return;
    const [px, py] = at[0];
    const n = fightFloor(room);
    const range = RANGED[w.type];
    if (range && n) {
      // Arcos y bastones: derecho al blanco marcado (en cualquier ángulo); si no hay, al primero en esa dirección
      const f = this.floor(n);
      const mark = this.targetMon(f, tgt, px, py, range);
      const d = mark ? dirIndex(mark.x - px, mark.y - py) : this.aimDir(f, px, py, dir, range);
      const shot = mark ? this.shootAt(f, px, py, mark.x, mark.y, range, false) : this.shoot(f, px, py, d, range, false);
      this.host.toRoom(room, { t: "mn-swing", login: c.login, dir: d, w: w.type, c: w.color, img: `wp_${w.id}`, to: shot.to });
      for (const mo of shot.hit) {
        if (MON_BY_ID[mo.k]?.boss) this.damageBoss(f, mo, c, p, m, w);
        else this.damageMon(f, mo, c, p, m, w, px, py);
      }
      return;
    }
    this.host.toRoom(room, { t: "mn-swing", login: c.login, dir, w: w.type, c: w.color, img: `wp_${w.id}` }, undefined);
    if (!n) return;
    const f = this.floor(n);
    const tiles = swingTiles(w.type, px, py, dir);
    // También desde la casilla a la que va llegando (lo que ve en su pantalla)
    if (at[1][0] !== px || at[1][1] !== py) for (const t of swingTiles(w.type, at[1][0], at[1][1], dir)) tiles.push(t);
    const hitSet = new Set(tiles.map(([x, y]) => K(x, y)));
    let hitAny = false;
    for (const mo of f.mons) {
      if (mo.dead) continue;
      if (MON_BY_ID[mo.k]?.boss) {
        // El jefe es grande: le pega cualquier golpe en las casillas de junto
        if (!tiles.some(([x, y]) => cheb(x, y, mo.x, mo.y) <= 1)) continue;
        hitAny = true;
        this.damageBoss(f, mo, c, p, m, w);
        continue;
      }
      const half = now < mo.t0 + mo.ms / 2;
      if (!hitSet.has(K(mo.x, mo.y)) && !(half && hitSet.has(K(mo.px, mo.py)))) continue;
      hitAny = true;
      this.damageMon(f, mo, c, p, m, w, px, py);
    }
    // Barriles y cajas también se rompen a golpes
    for (const rock of [...f.rocks.values()]) {
      if (!ROCKS[rock.id].weak) continue;
      const it = this.itemOf(f.room, rock.uid);
      if (it && hitSet.has(K(it.x, it.y))) {
        hitAny = true;
        this.breakRock(f, rock, it, c, p, m);
      }
    }
    void hitAny;
    void err;
  }

  private damageMon(f: Floor, mo: MonState, c: Conn, p: Prof, m: MineProfile, w: (typeof WEAPON_BY_ID)[string], px: number, py: number, fixed?: Hit): void {
    const md = MON_BY_ID[mo.k];
    const now = this.host.now();
    const room = f.room.owner;
    if (mo.dis) {
      mo.dis = false;
      this.host.toRoom(room, { t: "mn-wake", id: mo.id });
    }
    const roll = fixed ?? this.basicRoll(c.login, w, m, f.rnd);
    // Con más gente en el piso los monstruos aguantan más (y dan más, ver abajo)
    const crowd = this.crowd(room);
    const dmg = Math.max(1, Math.round((roll.dmg - md.def) / (1 + CROWD_HP * (crowd - 1))));
    mo.hp -= dmg;
    this.leech(f, c, m, dmg, fixed?.leech ?? 0);
    // Efectos de las habilidades
    if (fixed?.stun && mo.hp > 0) {
      mo.stunUntil = Math.max(mo.stunUntil ?? 0, now + fixed.stun);
      mo.windAt = 0;
    }
    if (fixed?.slow && mo.hp > 0) mo.slowUntil = Math.max(mo.slowUntil ?? 0, now + fixed.slow);
    if (fixed?.dot && mo.hp > 0) {
      const mods = modsOf(m);
      (mo.dots ??= []).push({ dmg: Math.max(1, Math.round(roll.dmg * fixed.dot.pct * (1 + (mods.dot ?? 0)))), until: now + fixed.dot.ms, next: now + 1000, by: c.login });
    }
    const kb = fixed ? fixed.kb ?? 0 : w.kb;
    // Empujón: hacia afuera de quien pega
    let kx = mo.x;
    let ky = mo.y;
    if (mo.hp > 0 && kb > 0) {
      const sx = Math.sign(mo.x - px);
      const sy = Math.sign(mo.y - py);
      for (let s = 0; s < kb; s++) {
        const nx = kx + sx;
        const ny = ky + sy;
        if ((!sx && !sy) || !this.walkable(f, md, nx, ny, mo.id)) break;
        kx = nx;
        ky = ny;
      }
      if (kx !== mo.x || ky !== mo.y) {
        mo.px = mo.x;
        mo.py = mo.y;
        mo.x = kx;
        mo.y = ky;
        mo.t0 = now;
        mo.ms = 160;
      }
    }
    mo.nextAt = Math.max(mo.nextAt, now + 350);
    mo.atkAt = Math.max(mo.atkAt, now + 400);
    if (mo.hp > 0) {
      this.host.toRoom(room, { t: "mn-dmg", id: mo.id, d: dmg, crit: roll.crit, hp: mo.hp, x: mo.x, y: mo.y, by: c.login, ...(fixed?.stun ? { stun: fixed.stun } : {}) });
      return;
    }
    mo.dead = true;
    const loot = monDrops(md, m, f.rnd);
    // Tierras salvajes: además suelta el botín de su zona (sirve para forjar y mejorar el equipo)
    const we = f.wild?.z.mons.find((x) => x.k === mo.k);
    if (we) {
      const luck = luckOf(m);
      for (const [id, pr, a, b] of we.drops) if (f.rnd() < pr * (1 + luck)) loot[id] = (loot[id] ?? 0) + a + Math.floor(f.rnd() * (b - a + 1));
      // A veces, un mapa del tesoro
      if (f.rnd() < TMAP_DROP * (1 + luck)) loot.mapa_tesoro = (loot.mapa_tesoro ?? 0) + 1;
    }
    // En grupo: a veces un segundo botín
    if (crowd > 1 && f.rnd() < CROWD_LOOT * (crowd - 1)) for (const [k, v] of Object.entries(monDrops(md, m, f.rnd))) loot[k] = (loot[k] ?? 0) + v;
    const { got, lost } = this.give(m, loot);
    // A veces suelta una pieza de equipo (con rareza al azar)
    const equip = this.equipDrop(m, f, mo.lv ?? f.n, md.boss ? 2 : 0, md.boss ? 1 : EQUIP_DROP);
    const lvBefore = levelOf(m.cxp);
    const xmd = we?.xp && !md.xp ? { ...md, xp: we.xp } : md;
    const xp = Math.max(1, Math.round(monXpAt(xmd, mo.lv ?? f.n) * (mo.pow ?? 1) * (1 + CROWD_XP * (crowd - 1)) * (currentEvent(now)?.xp ?? 1)));
    gainXp(m, xp);
    void this.shareXp(c.login, room, xp);
    m.kills[md.group] = (m.kills[md.group] ?? 0) + 1;
    // A veces suelta una llave (el mímico siempre)
    const vamp = vampOf(m);
    if (vamp) {
      settleHp(m, now, false);
      m.hp = Math.min(maxHp(m), m.hp + vamp);
    }
    const left = f.mons.filter((x) => !x.dead).length;
    const add: Placed[] = [];
    // Piso infestado: al acabar con todos aparece la escalera
    if (f.infested && left === 0 && !f.ladder && f.n < MAX_FLOOR) {
      f.ladder = true;
      const lad: Placed = { uid: f.room.nextUid++, id: "mn_ladder", x: mo.x, y: mo.y, r: 0 };
      f.room.items.push(lad);
      add.push(lad);
    }
    this.host.toRoom(room, { t: "mn-die", id: mo.id, d: dmg, crit: roll.crit, x: mo.x, y: mo.y, by: c.login, left });
    if (add.length) this.host.toRoom(room, { t: "mn-items", del: [], add, by: c.login });
    this.host.saveProfile(p.login);
    const lv = levelOf(m.cxp);
    this.sendMe(c.login, m, {
      got: { items: got, xp, skill: "c", mon: md.name, ...(lv > lvBefore ? { level: lv } : {}) },
      ...(lost.length ? { full: lost } : {}),
      ...(equip ? { equip } : {}),
    });
    // El mímico suelta un cofre de verdad (y bueno)
    if (mo.loot) void this.grantChest(c, f, mo.loot, "mimico");
  }

  /** Cuánta gente pelea en el piso (cuenta hasta 4) */
  private crowd(room: string): number {
    return Math.max(1, Math.min(4, this.host.people(room).length));
  }

  /**
   * Botín de equipo: una pieza al azar de las que ya se pueden tener a esa
   * profundidad (más seguido las de tu clase). Si ya la tenías y salió mejor,
   * sube su rareza; si salió igual o peor, se vuelve chatarra.
   */
  private equipDrop(m: MineProfile, f: Floor, lv: number, bonus: number, chance: number): { name: string; q: number; isNew: boolean; better: boolean } | null {
    if (f.rnd() >= chance * (1 + luckOf(m) * 0.5)) return null;
    const pool: Array<{ id: string; name: string; w: number }> = [];
    for (const w of WEAPONS) if (w.price > 0 && w.unlock <= lv) pool.push({ id: w.id, name: w.name, w: canWield(m.cls, w.type) ? 3 : 1 });
    for (const a of ARMORS) if (a.price > 0 && a.unlock <= lv) pool.push({ id: a.id, name: `${a.emoji} ${a.name}`, w: canWear(m.cls, a) ? 3 : 1 });
    for (const g of GEAR) if (g.price > 0 && g.unlock <= lv) pool.push({ id: g.id, name: `${g.emoji} ${g.name}`, w: 2 });
    if (!pool.length) return null;
    let t = f.rnd() * pool.reduce((s2, x) => s2 + x.w, 0);
    let pick = pool[0];
    for (const x of pool) if ((t -= x.w) < 0) {
      pick = x;
      break;
    }
    const got = gainEquip(m, pick.id, f.rnd, bonus);
    if (!got.isNew && !got.better) {
      // Repetida: se deshace en chatarra (se vende en la herrería)
      this.give(m, { chatarra: 1 + got.q });
    }
    return { name: qualityName(pick.name, got.q), q: got.q, isNew: got.isNew, better: got.better };
  }

  // ── monstruos (cada 200 ms) ──

  /** ¿Puede pisar ahí este monstruo? */
  private walkable(f: Floor, md: { fly?: boolean; ghost?: boolean }, x: number, y: number, self: number): boolean {
    const W = f.room.w ?? 0;
    const D = f.room.d ?? 0;
    if (x < 0 || y < 0 || x >= W || y >= D) return false;
    const k = K(x, y);
    if ((f.room.noWalk ?? []).includes(k)) return false;
    // Tierras salvajes: árboles, casas y demás no se atraviesan, y a los lugares seguros no entran
    if (f.wild && (f.wild.safe.has(k) || (!md.ghost && f.wild.grid.blocked.has(k)))) return false;
    if (!md.fly && !md.ghost) {
      for (const it of f.room.items) if (it.x === x && it.y === y && (f.rocks.has(it.uid) || SOLID.has(it.id))) return false;
    }
    for (const o of f.mons) if (!o.dead && o.id !== self && o.x === x && o.y === y) return false;
    if (f.pTiles?.has(k)) return false;
    return true;
  }

  /** Casillas con monstruos vivos (los jugadores no pueden pararse ahí) */
  monTiles(room: string): string[] {
    const n = fightFloor(room);
    const f = n ? this.floors.get(n) : null;
    if (!f) return [];
    return f.mons.filter((o) => !o.dead && !o.dis).map((o) => K(o.x, o.y));
  }

  tick(): void {
    const now = this.host.now();
    this.tickN++;
    for (const f of this.floors.values()) {
      if (f.emptySince) continue;
      const people = this.host.people(f.room.owner);
      if (!people.length && !this.host.conns().some((c) => c.room === f.room.owner)) {
        f.emptySince = now;
        if (f.boss) this.bossSleep(f, f.boss);
        continue;
      }
      const moves: Array<[number, number, number, number]> = [];
      f.pTiles = new Set(people.map((pp) => K(pp.x, pp.y)));
      // Lo que no se puede pisar (paredes y lava), una vez por tic
      const walls = new Set(f.room.noWalk ?? []);
      const rockAt = new Set<string>();
      if (f.wild) {
        if (this.tickN % 5 === 0) this.wildRefill(f, now);
        for (const k of f.wild.grid.blocked) rockAt.add(k);
        for (const k of f.wild.safe) walls.add(k);
      } else for (const it of f.room.items) if (f.rocks.has(it.uid) || SOLID.has(it.id)) rockAt.add(K(it.x, it.y));
      this.tickEffects(f, people, walls, rockAt, now);
      // Los que están en las sombras no se ven (ni los que están a salvo en la llegada de una zona)
      const seen = people.filter((pp) => !this.stealthed(pp.login, now) && !f.wild?.safe.has(K(pp.x, pp.y)));
      for (const mo of f.mons) {
        if (mo.dead) continue;
        const md = MON_BY_ID[mo.k];
        if (!md) continue;
        // Aturdido: ni se mueve ni pega
        if (!md.boss && (mo.stunUntil ?? 0) > now) continue;
        if (md.boss) {
          if (f.boss) this.bossTick(f, f.boss, mo, people, walls, rockAt, now);
          continue;
        }
        // El más cercano que pueda ver
        let tgt: { login: string; x: number; y: number } | null = null;
        let best = Infinity;
        for (const pp of seen) {
          const d = cheb(pp.x, pp.y, mo.x, mo.y);
          if (d < best) (best = d), (tgt = pp);
        }
        // Disfrazado: se queda quieto hasta que alguien pasa junto
        if (mo.dis) {
          if (tgt && best <= 1) {
            mo.dis = false;
            mo.nextAt = now + 300;
            this.host.toRoom(f.room.owner, { t: "mn-wake", id: mo.id });
          }
          continue;
        }
        // Golpe preparado: si sigues junto te pega; si te alejaste, falla
        if (mo.windAt) {
          if (now < mo.windAt) continue;
          const who = people.find((pp) => pp.login === mo.windTgt);
          mo.windAt = 0;
          mo.atkAt = now + (md.hop ? 750 : 560);
          if (who && cheb(who.x, who.y, mo.x, mo.y) <= 1) void this.hurt(f, who.login, Math.max(1, Math.round(monDmgAt(md, mo.lv ?? f.n) * (mo.pow ?? 1))), mo);
          else this.host.toRoom(f.room.owner, { t: "mn-miss", id: mo.id, login: mo.windTgt });
          continue;
        }
        // Junto a alguien: avisa que va a pegar
        if (tgt && best <= 1 && now >= mo.atkAt && now >= mo.t0 + mo.ms * 0.6) {
          const wind = Math.round(MON_WIND_MS * (md.hop ? 1.15 : 1));
          mo.windAt = now + wind;
          mo.windTgt = tgt.login;
          this.host.toRoom(f.room.owner, { t: "mn-tell", id: mo.id, ms: wind, login: tgt.login, dir: dirIndex(tgt.x - mo.x, tgt.y - mo.y) });
          continue;
        }
        if (now < mo.nextAt) continue;
        const chase = tgt && best <= md.aggro;
        let step: [number, number] | null = null;
        if (chase && tgt && best > 1) step = this.stepToward(f, md, mo, tgt.x, tgt.y, walls, rockAt);
        else if (!chase && f.rnd() < 0.35) {
          const [dx, dy] = DIRS[Math.floor(f.rnd() * 8)];
          if (this.walkable(f, md, mo.x + dx, mo.y + dy, mo.id)) step = [mo.x + dx, mo.y + dy];
        }
        // Tierras salvajes: no se suben por los acantilados
        if (step && f.wild?.grid.h && !md.fly && !md.ghost && !stepOk(f.wild.grid, mo.x, mo.y, step[0], step[1])) step = null;
        if (!step) {
          mo.nextAt = now + (chase ? 250 : 900 + Math.floor(f.rnd() * 1400));
          continue;
        }
        mo.px = mo.x;
        mo.py = mo.y;
        mo.x = step[0];
        mo.y = step[1];
        mo.t0 = now;
        mo.ms = Math.round(md.step * (chase ? 1 : 1.4) * ((mo.slowUntil ?? 0) > now ? 2 : 1));
        mo.nextAt = now + mo.ms + (md.hop ? 220 : 0);
        moves.push([mo.id, mo.x, mo.y, mo.ms]);
      }
      if (moves.length) this.host.toRoom(f.room.owner, { t: "mn-mv", l: moves });
    }
  }

  // ════════════════════ clases y habilidades ════════════════════

  /** Las mejoras que tiene ahorita (sumadas) */
  private buffOf(login: string, now = this.host.now()): Buff {
    const list = (this.buffs.get(login) ?? []).filter((x) => x.until > now);
    if (list.length) this.buffs.set(login, list);
    else this.buffs.delete(login);
    const out: Buff = {};
    for (const { b } of list)
      for (const [k, v] of Object.entries(b) as Array<[keyof Buff, number | boolean]>) {
        if (typeof v === "boolean") (out as Record<string, unknown>)[k] = (out as Record<string, unknown>)[k] || v;
        else (out as Record<string, number>)[k] = ((out as Record<string, number>)[k] ?? 0) + v;
      }
    return out;
  }
  private addBuff(login: string, b: Buff, ms: number): void {
    const list = this.buffs.get(login) ?? [];
    list.push({ b, until: this.host.now() + ms });
    this.buffs.set(login, list.slice(-12));
  }
  /** Quita lo que se gasta al pegar (escondido y el crítico seguro) */
  private spendStrike(login: string): void {
    const list = this.buffs.get(login);
    if (!list) return;
    let changed = false;
    for (const x of list)
      if (x.b.stealth || x.b.nextCrit) {
        x.b = { ...x.b, stealth: false, nextCrit: false };
        changed = true;
      }
    if (changed) this.host.toLogin(login, { t: "mn-buffs", list: this.buffList(login) });
  }
  private buffList(login: string) {
    const now = this.host.now();
    return (this.buffs.get(login) ?? []).filter((x) => x.until > now).map((x) => ({ b: x.b, ms: x.until - now }));
  }
  private stealthed(login: string, now: number): boolean {
    return !!this.buffOf(login, now).stealth;
  }

  /** Golpe normal del arma con las mejoras (más daño, crítico seguro…) */
  private basicRoll(login: string, w: (typeof WEAPON_BY_ID)[string], m: MineProfile, r: () => number): Hit {
    const b = this.buffOf(login);
    const roll = rollDamage(w, m, r);
    let dmg = roll.dmg * (1 + (w.magic ? b.mag ?? 0 : b.atk ?? 0));
    let crit = roll.crit;
    if (!crit && (b.crit ?? 0) > 0 && r() < (b.crit ?? 0)) (crit = true), (dmg *= critMult(m, 2.5));
    if (b.nextCrit || b.stealth) {
      if (!crit) dmg *= critMult(m, 2.5);
      if (b.stealth) dmg *= 1.2;
      crit = true;
      this.spendStrike(login);
    }
    return { dmg: Math.round(dmg), crit };
  }

  /** Robo de vida (de las pasivas, mejoras o de la habilidad) */
  private leech(f: Floor, c: Conn, m: MineProfile, dmg: number, extra: number): void {
    const pct = (modsOf(m).leech ?? 0) + (this.buffOf(c.login).leech ?? 0) + extra;
    if (pct <= 0) return;
    const max = maxHp(m);
    if (m.hp >= max) return;
    m.hp = Math.min(max, m.hp + Math.max(1, Math.round(dmg * pct)));
    this.host.toRoom(f.room.owner, { t: "mn-heal", login: c.login, hp: m.hp, max, quiet: true });
  }

  /** Casillas de una forma, desde (x, y) mirando a «dir» */
  private shapeTiles(f: Floor, shape: Shape, x: number, y: number, dir: number, range = 3): Array<[number, number]> {
    const [dx, dy] = DIRS[((dir % 8) + 8) % 8];
    const [lx, ly] = DIRS[(((dir + 2) % 8) + 8) % 8];
    const out: Array<[number, number]> = [];
    const ring = (cx: number, cy: number, r: number, self = false) => {
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (self || a || b) out.push([cx + a, cy + b]);
    };
    switch (shape) {
      case "ring1":
        ring(x, y, 1);
        break;
      case "ring2":
        ring(x, y, 2);
        break;
      case "ring3":
        ring(x, y, 3);
        break;
      case "cone":
        for (let k = 1; k <= 3; k++) for (let s = -k + 1; s <= k - 1; s++) out.push([x + dx * k + lx * s, y + dy * k + ly * s]);
        break;
      case "front":
        ring(x + dx * 2, y + dy * 2, 1, true);
        break;
      case "line":
        for (let k = 1; k <= range; k++) out.push([x + dx * k, y + dy * k]);
        break;
      case "target":
        ring(x + dx * range, y + dy * range, 1, true);
        break;
      case "cross":
        for (const [ax, ay] of [DIRS[0], DIRS[2], DIRS[4], DIRS[6]]) for (let k = 1; k <= range; k++) out.push([x + ax * k, y + ay * k]);
        break;
      case "self":
        out.push([x, y]);
        break;
    }
    const W = f.room.w ?? 0;
    const D = f.room.d ?? 0;
    const walls = new Set(f.room.noWalk ?? []);
    return out.filter(([a, b]) => a >= 0 && b >= 0 && a < W && b < D && !walls.has(K(a, b)));
  }

  /** Los monstruos (vivos) que están en esas casillas (el jefe, si toca su cuerpo de 3×3) */
  private monsOn(f: Floor, tiles: Array<[number, number]>): MonState[] {
    const set = new Set(tiles.map(([x, y]) => K(x, y)));
    return f.mons.filter((mo) => !mo.dead && (MON_BY_ID[mo.k]?.boss ? tiles.some(([x, y]) => cheb(x, y, mo.x, mo.y) <= 1) : set.has(K(mo.x, mo.y))));
  }

  /** Un tiro desde (x, y) hacia «dir»: hasta dónde llega y a quién le pega */
  private shoot(f: Floor, x: number, y: number, dir: number, range: number, pierce: boolean): { to: [number, number]; hit: MonState[] } {
    const [dx, dy] = DIRS[((dir % 8) + 8) % 8];
    return this.shootAt(f, x, y, x + dx, y + dy, range, pierce);
  }

  /**
   * Un tiro desde (x, y) hacia el punto (tx, ty), en cualquier ángulo (no solo
   * en las 8 direcciones). Pasa por encima de las rocas; solo lo paran las paredes.
   * Si atraviesa, sigue de largo hasta su alcance.
   */
  private shootAt(f: Floor, x: number, y: number, tx: number, ty: number, range: number, pierce: boolean): { to: [number, number]; hit: MonState[] } {
    const walls = new Set(f.room.noWalk ?? []);
    const vx = tx - x;
    const vy = ty - y;
    const n = Math.max(Math.abs(vx), Math.abs(vy)) || 1;
    const sx = vx / n;
    const sy = vy / n;
    const hit: MonState[] = [];
    let to: [number, number] = [x, y];
    for (let k = 1; k <= range; k++) {
      const cx = Math.round(x + sx * k);
      const cy = Math.round(y + sy * k);
      if (walls.has(K(cx, cy))) break;
      to = [cx, cy];
      const here = f.mons.filter((mo) => !mo.dead && !hit.includes(mo) && (MON_BY_ID[mo.k]?.boss ? cheb(cx, cy, mo.x, mo.y) <= 1 : mo.x === cx && mo.y === cy || mo.px === cx && mo.py === cy && this.host.now() < mo.t0 + mo.ms / 2));
      hit.push(...here);
      if (here.length && !pierce) break;
    }
    return { to, hit };
  }

  /** El monstruo que la página marcó como blanco, si está vivo y a ese alcance */
  private targetMon(f: Floor, id: number, x: number, y: number, reach: number): MonState | null {
    if (!Number.isInteger(id)) return null;
    const mo = f.mons.find((o) => o.id === id && !o.dead && !o.dis);
    if (!mo) return null;
    const big = MON_BY_ID[mo.k]?.boss ? 1 : 0;
    return cheb(mo.x, mo.y, x, y) - big <= reach ? mo : null;
  }

  /** Mejor dirección para un tiro: hacia el monstruo más cercano en ese rumbo (ayuda a apuntar) */
  private aimDir(f: Floor, x: number, y: number, dir: number, range: number): number {
    const [dx, dy] = DIRS[((dir % 8) + 8) % 8];
    let best: MonState | null = null;
    let bd = Infinity;
    for (const mo of f.mons) {
      if (mo.dead) continue;
      const vx = mo.x - x;
      const vy = mo.y - y;
      const d = Math.max(Math.abs(vx), Math.abs(vy));
      if (!d || d > range) continue;
      const cos = (vx * dx + vy * dy) / (Math.hypot(vx, vy) * Math.hypot(dx, dy));
      if (cos < 0.8) continue;
      if (d < bd) (bd = d), (best = mo);
    }
    return best ? dirIndex(best.x - x, best.y - y) : dir;
  }

  /** Daño de una habilidad (o de una zona / invocación) de un jugador */
  private skillPower(m: MineProfile, login: string, a: Pick<SkillFx, "mult" | "perRank" | "magic">, rank: number, r: () => number): Hit {
    const w = WEAPON_BY_ID[m.weapon] ?? WEAPON_BY_ID.espada_oxidada;
    const magic = !!a.magic || !!w.magic;
    const b = this.buffOf(login);
    const base = (w.min + w.max) / 2;
    const mult = (a.mult ?? 1) + (a.perRank ?? 0) * Math.max(0, rank - 1);
    const crit = r() < critOf(w, m) + (b.crit ?? 0);
    const dmg = base * Math.max(0.2, magic ? magicMult(m) : attackMult(m)) * forgeMult(m, w.id) * hpDmgMult(m) * mult * (1 + (magic ? b.mag ?? 0 : b.atk ?? 0)) * (crit ? critMult(m, 2) : 1) * (0.9 + r() * 0.2);
    return { dmg: Math.max(1, Math.round(dmg)), crit };
  }

  /** Le pega a un monstruo en nombre de un jugador (aunque ya no esté conectado) */
  private async hitAs(f: Floor, mo: MonState, login: string, hit: Hit): Promise<void> {
    if (mo.dead) return;
    const conn = this.host.conns().find((x) => x.login === login) ?? ({ id: "", login, name: login, room: f.room.owner } as Conn);
    const { p, m } = await this.mineOf(login, conn.name);
    if (mo.dead) return;
    const w = WEAPON_BY_ID[m.weapon] ?? WEAPON_BY_ID.espada_oxidada;
    if (MON_BY_ID[mo.k]?.boss) this.damageBoss(f, mo, conn, p, m, w, hit);
    else this.damageMon(f, mo, conn, p, m, w, mo.x, mo.y, hit);
  }

  private cdsOf(login: string, m: MineProfile): Record<string, number> {
    const now = this.host.now();
    const out: Record<string, number> = {};
    if (!m.cls) return out;
    for (const id of knownActives(m.cls, m.kx[m.cls])) {
      const t = this.cds.get(`${login}:${id}`);
      if (t && t > now) out[id] = t - now;
    }
    return out;
  }

  /** Usar una habilidad de la barra */
  private async cast(c: Conn, id: string, dir: number, err: (t: string) => void, tgt = NaN): Promise<void> {
    const n = fightFloor(c.room);
    if (!n) return err("Las habilidades se usan donde hay monstruos (la mina y las tierras salvajes)");
    if (!Number.isInteger(dir) || dir < 0 || dir > 7) dir = 4;
    const { m } = await this.mineOf(c.login, c.name);
    const cls = m.cls;
    if (!cls) return err("Primero elige una clase en el gremio");
    const pr = m.kx[cls];
    if (!knownActives(cls, pr).includes(id)) return err("No conoces esa habilidad");
    // La habilidad con su transformación (si tiene una)
    let a = skillOf(id, pr);
    if (!a) return;
    const now = this.host.now();
    const key = `${c.login}:${id}`;
    const ready = this.cds.get(key) ?? 0;
    if (now < ready) return err(`Espera ${Math.ceil((ready - now) / 1000)} s`);
    const mods = modsOf(m);
    const cd = skillCd(a, m.st.int ?? 0, mods.cdr ?? 0);
    // Caos: el golpe sale de muy flojo a brutal y con un elemento al azar
    let chaos: { r: number; el: string } | null = null;
    if ((mods.chaos ?? 0) > 0 && (a.t === "area" || a.t === "proj" || a.t === "field") && !a.chaos) {
      const k = Math.min(1, mods.chaos ?? 0);
      const roll = 1 + (Math.random() * 2.2 - 0.6) * k;
      let [el, rider] = CHAOS_RIDERS[Math.floor(Math.random() * CHAOS_RIDERS.length)];
      // Una zona con aturdir se apaga al primer golpe: en zonas el rayo frena
      if (a.t === "field" && rider.stun) rider = { slow: 2500, fx: rider.fx, col: rider.col };
      a = { ...a, ...rider, mult: (a.mult ?? 1) * roll, perRank: (a.perRank ?? 0) * roll };
      chaos = { r: Math.round(roll * 10) / 10, el };
    }
    this.cds.set(key, now + cd);
    const at = await this.host.where(c.login, c.room!);
    if (!at) return;
    const [px, py] = at[0];
    const f = this.floor(n);
    const rank = pr.sk[id] ?? 1;
    const owner = f.room.owner;
    const people = this.host.people(owner);
    const party = (r: number) => people.filter((pp) => pp.login === c.login || cheb(pp.x, pp.y, px, py) <= r).map((pp) => pp.login);
    // El blanco que marcó (para apuntar con precisión)
    const mark = this.targetMon(f, tgt, px, py, (a.range ?? 3) + 3);
    if (mark && (mark.x !== px || mark.y !== py)) dir = dirIndex(mark.x - px, mark.y - py);
    const fx: Record<string, unknown> = { t: "mn-cast", login: c.login, id, fx: a.fx, col: a.col, x: px, y: py, ...(chaos ? { chaos } : {}) };
    const sk = a;
    // Atacar te saca de las sombras (menos si la habilidad es la que esconde)
    if (!a.buff?.stealth && a.t !== "buff" && a.t !== "heal") this.spendStrike(c.login);
    const hitAll = (list: MonState[], extra: Partial<Hit> = {}) => {
      for (const mo of list) {
        const h = this.skillPower(m, c.login, sk, rank, f.rnd);
        // Grieta del caos: a cada uno le toca un elemento distinto
        const ex: Partial<SkillFx> = sk.chaos ? CHAOS_RIDERS[Math.floor(f.rnd() * CHAOS_RIDERS.length)][1] : {};
        void this.hitAs(f, mo, c.login, { ...h, stun: ex.stun ?? sk.stun, slow: ex.slow ?? sk.slow, dot: ex.dot ?? sk.dot, kb: ex.kb ?? sk.kb ?? 0, leech: ex.leech ?? sk.leech, ...extra });
      }
    };
    const flat = (tiles: Array<[number, number]>) => tiles.flatMap(([x, y]) => [x, y]);
    switch (a.t) {
      case "area": {
        // «En el blanco»: cae justo donde está el monstruo marcado (si alcanza)
        const tiles = mark && a.shape === "target" ? this.shapeTiles(f, "ring1", mark.x, mark.y, 0).concat([[mark.x, mark.y]]) : this.shapeTiles(f, a.shape ?? "ring1", px, py, dir, a.range);
        hitAll(this.monsOn(f, tiles));
        fx.tiles = flat(tiles);
        break;
      }
      case "proj": {
        // Al blanco marcado en cualquier ángulo; si no hay, al primero en esa dirección
        const pm = this.targetMon(f, tgt, px, py, a.range ?? 6);
        const d = this.aimDir(f, px, py, dir, a.range ?? 6);
        const shot = pm ? this.shootAt(f, px, py, pm.x, pm.y, a.range ?? 6, !!a.pierce) : this.shoot(f, px, py, d, a.range ?? 6, !!a.pierce);
        hitAll(shot.hit);
        fx.to = shot.to;
        if (a.boom) {
          const tiles = this.shapeTiles(f, "ring1", shot.to[0], shot.to[1], 0).concat([[shot.to[0], shot.to[1]]]);
          hitAll(this.monsOn(f, tiles).filter((mo) => !shot.hit.includes(mo)));
          fx.tiles = flat(tiles);
        }
        break;
      }
      case "buff":
        break;
      case "heal": {
        const pct = (a.heal ?? 0) + (a.perRank ?? 0) * Math.max(0, rank - 1);
        for (const login of party(a.party ?? 0)) void this.healPlayer(f, login, pct * (1 + (mods.heal ?? 0)));
        break;
      }
      case "summon":
        this.summon(f, c.login, m, a, rank, px, py);
        break;
      case "field": {
        const tiles = mark && a.shape === "target" ? this.shapeTiles(f, "ring1", mark.x, mark.y, 0).concat([[mark.x, mark.y]]) : this.shapeTiles(f, a.shape ?? "ring2", px, py, dir, a.range);
        const h = this.skillPower(m, c.login, a, rank, f.rnd);
        const fid = this.nextFx++;
        const until = now + (a.field?.ms ?? 5000);
        f.fields.push({ id: fid, by: c.login, tiles: new Set(tiles.map(([x, y]) => K(x, y))), until, next: now + 200, dmg: Math.max(1, Math.round(h.dmg * (1 + (mods.dot ?? 0)))), slow: a.field?.slow, stun: a.stun, once: !!a.stun });
        this.host.toRoom(owner, { t: "mn-field", id: fid, tiles: flat(tiles), ms: until - now, col: a.col, fx: a.fx });
        break;
      }
    }
    // Mejora (a ti o a los de cerca)
    if (a.buff) {
      const b: Buff = { ...a.buff };
      const extra = (a.perRank ?? 0) * Math.max(0, rank - 1);
      if (a.t === "buff" && extra) for (const k of ["atk", "mag", "dr"] as const) if (b[k]) b[k] = (b[k] as number) + extra;
      const ms = (a.ms ?? 5000) + (id === "p_escudo" ? 500 * (rank - 1) : 0);
      for (const login of a.party ? party(a.party) : [c.login]) {
        this.addBuff(login, b, ms);
        this.host.toLogin(login, { t: "mn-buffs", list: this.buffList(login) });
      }
      fx.buff = ms;
      fx.who = a.party ? party(a.party) : [c.login];
    }
    this.host.toRoom(owner, fx);
    this.host.send(c.id, { t: "mn-cd", id, ms: cd });
  }

  /** Curar a un jugador (un % de su vida máxima) */
  private async healPlayer(f: Floor, login: string, pct: number): Promise<void> {
    const conn = this.host.conns().find((x) => x.login === login && x.room === f.room.owner);
    if (!conn) return;
    const { p, m } = await this.mineOf(login, conn.name);
    settleHp(m, this.host.now(), false);
    const max = maxHp(m);
    const add = Math.max(1, Math.round(max * pct));
    m.hp = Math.min(max, m.hp + add);
    this.host.lazySave(p.login);
    this.host.toRoom(f.room.owner, { t: "mn-heal", login, hp: m.hp, max, d: add });
  }

  /** Invocar esqueletos o lobos */
  private summon(f: Floor, login: string, m: MineProfile, a: SkillFx, rank: number, px: number, py: number): void {
    const s = a.summon;
    if (!s) return;
    const now = this.host.now();
    const mods = modsOf(m);
    const k = s.n + (s.grow ? rank - 1 : 0);
    const w = WEAPON_BY_ID[m.weapon] ?? WEAPON_BY_ID.espada_oxidada;
    const hp = Math.max(10, Math.round(maxHp(m) * s.hp * (1 + (mods.sum ?? 0))));
    const dmg = Math.max(1, Math.round(((w.min + w.max) / 2) * (w.magic ? magicMult(m) : attackMult(m)) * s.dmg * (1 + (mods.sum ?? 0))));
    // Cada quien puede tener hasta 6 (se van los más viejos)
    const mine = f.allies.filter((x) => !x.dead && x.owner === login);
    for (const old of mine.slice(0, Math.max(0, mine.length + k - 6))) this.allyGone(f, old);
    const spawned: Ally[] = [];
    for (let i = 0, tries = 0; i < k && tries < 40; tries++) {
      const [dx, dy] = DIRS[Math.floor(f.rnd() * 8)];
      const x = px + dx * (1 + Math.floor(f.rnd() * 2));
      const y = py + dy * (1 + Math.floor(f.rnd() * 2));
      if (!this.walkable(f, {}, x, y, -1) || f.allies.some((o) => !o.dead && o.x === x && o.y === y)) continue;
      const al: Ally = { id: 100000 + this.nextFx++, owner: login, k: SUMMONS[s.k]?.sprite ?? s.k, x, y, hp, max: hp, dmg, until: now + s.ms, nextAt: now + 300, atkAt: now + 400 };
      f.allies.push(al);
      spawned.push(al);
      i++;
    }
    if (spawned.length) this.host.toRoom(f.room.owner, { t: "mn-spawn", ally: login, mons: spawned.map((x) => ({ id: x.id, k: x.k, hp: x.hp, max: x.max, x: x.x, y: x.y, px: x.x, py: x.y, el: 0, ms: 0 })) });
  }
  private allyGone(f: Floor, al: Ally): void {
    if (al.dead) return;
    al.dead = true;
    this.host.toRoom(f.room.owner, { t: "mn-die", id: al.id, d: 0, crit: false, x: al.x, y: al.y, by: "", left: -1, ally: 1 });
  }

  /** Cada tic: zonas, venenos, invocaciones y regeneración */
  private tickEffects(f: Floor, people: Array<{ login: string; x: number; y: number }>, walls: Set<string>, rockAt: Set<string>, now: number): void {
    // Zonas
    if (f.fields.length) {
      for (const z of f.fields) {
        if (now >= z.until) continue;
        if (now < z.next) continue;
        z.next = now + 600;
        for (const mo of f.mons) {
          if (mo.dead) continue;
          const on = MON_BY_ID[mo.k]?.boss ? [...z.tiles].some((t) => {
            const [x, y] = t.split(",").map(Number);
            return cheb(x, y, mo.x, mo.y) <= 1;
          }) : z.tiles.has(K(mo.x, mo.y));
          if (!on) continue;
          void this.hitAs(f, mo, z.by, { dmg: z.dmg, crit: false, slow: z.slow ? 1500 : undefined, stun: z.stun });
          if (z.once) z.until = now;
        }
      }
      for (const z of f.fields.filter((z) => now >= z.until)) this.host.toRoom(f.room.owner, { t: "mn-field-end", id: z.id });
      f.fields = f.fields.filter((z) => now < z.until);
    }
    // Venenos y quemaduras
    for (const mo of f.mons) {
      if (mo.dead || !mo.dots?.length) continue;
      for (const d of mo.dots) {
        if (now >= d.next && now <= d.until + 50) {
          d.next = now + 1000;
          void this.hitAs(f, mo, d.by, { dmg: d.dmg, crit: false });
        }
      }
      mo.dots = mo.dots.filter((d) => now <= d.until);
    }
    // Invocaciones: van por el monstruo más cercano
    if (f.allies.length) {
      const moves: Array<[number, number, number, number]> = [];
      for (const al of f.allies) {
        if (al.dead) continue;
        if (now >= al.until || !people.some((pp) => pp.login === al.owner)) {
          this.allyGone(f, al);
          continue;
        }
        let tgt: MonState | null = null;
        let best = Infinity;
        for (const mo of f.mons) {
          if (mo.dead || mo.dis) continue;
          const d = cheb(mo.x, mo.y, al.x, al.y) - (MON_BY_ID[mo.k]?.boss ? 1 : 0);
          if (d < best) (best = d), (tgt = mo);
        }
        const spec = SUMMONS[al.k === "lobo" ? "lobo" : "esqueleto"];
        if (tgt && best <= 1) {
          if (now >= al.atkAt) {
            al.atkAt = now + spec.hit;
            this.host.toRoom(f.room.owner, { t: "mn-swing", ally: al.id, dir: dirIndex(tgt.x - al.x, tgt.y - al.y), w: "espada", c: "#e8dcc0" });
            void this.hitAs(f, tgt, al.owner, { dmg: Math.round(al.dmg * (0.85 + f.rnd() * 0.3)), crit: false });
          }
          continue;
        }
        if (now < al.nextAt) continue;
        // Sin monstruos cerca: sigue a su dueño
        const own = people.find((pp) => pp.login === al.owner);
        const goal = tgt && best <= 8 ? [tgt.x, tgt.y] : own && cheb(own.x, own.y, al.x, al.y) > 2 ? [own.x, own.y] : null;
        al.nextAt = now + spec.step;
        if (!goal) continue;
        const pseudo = { id: al.id, x: al.x, y: al.y } as MonState;
        const step = this.stepToward(f, { fly: false } as (typeof MON_BY_ID)[string], pseudo, goal[0], goal[1], walls, rockAt);
        if (!step || f.allies.some((o) => o !== al && !o.dead && o.x === step[0] && o.y === step[1])) continue;
        al.x = step[0];
        al.y = step[1];
        moves.push([al.id, al.x, al.y, spec.step]);
      }
      if (moves.length) this.host.toRoom(f.room.owner, { t: "mn-mv", l: moves });
      f.allies = f.allies.filter((x) => !x.dead);
    }
    // Regeneración (cada 3 s)
    if (this.tickN % 15 === 0) for (const pp of people) void this.regen(f, pp.login);
  }
  private async regen(f: Floor, login: string): Promise<void> {
    const conn = this.host.conns().find((x) => x.login === login && x.room === f.room.owner);
    if (!conn) return;
    const { m } = await this.mineOf(login, conn.name);
    const r = (modsOf(m).regen ?? 0) + (this.buffOf(login).regen ?? 0);
    if (r <= 0) return;
    const max = maxHp(m);
    if (m.hp >= max || m.hp <= 0) return;
    m.hp = Math.min(max, m.hp + r);
    this.host.toRoom(f.room.owner, { t: "mn-heal", login, hp: m.hp, max, quiet: true });
  }

  // ── elegir clase, subir habilidades, especialidad y barra ──

  private async pickClass(c: Conn, id: string, err: (t: string) => void): Promise<void> {
    const def = CLASS_BY_ID[id];
    if (!def) return;
    const { p, m } = await this.mineOf(c.login, c.name);
    if (m.cls === id) return;
    if (levelOf(m.cxp) < CLASS_UNLOCK_LV) return err(`Llega a nivel ${CLASS_UNLOCK_LV} de combate para elegir clase`);
    if (c.room !== MINA_ROOM) return err("La clase se elige en el gremio (en la entrada de la mina)");
    // La primera es gratis; cambiar se paga (se conserva lo que llevabas en cada clase)
    if (m.cls) return this.buy(c, `class:${id}`, err);
    this.setClass(m, id as ClassId);
    this.host.saveProfile(p.login);
    this.sendMe(c.login, m, { toast: `${def.icon} ¡Ahora eres ${def.name.toLowerCase()}!`, classUp: id });
  }
  private setClass(m: MineProfile, id: ClassId): void {
    m.cls = id;
    m.kx[id] ??= emptyProgress();
    const w = WEAPON_BY_ID[m.weapon];
    if (!w || !canWield(id, w.type)) m.weapon = m.weapons.find((x) => WEAPON_BY_ID[x] && canWield(id, WEAPON_BY_ID[x].type)) ?? "espada_oxidada";
    if (m.armor && !canWear(id, ARMOR_BY_ID[m.armor])) m.armor = null;
    m.hp = Math.min(maxHp(m), m.hp);
  }

  private async learn(c: Conn, id: string, err: (t: string) => void): Promise<void> {
    const { p, m } = await this.mineOf(c.login, c.name);
    const def = m.cls ? CLASS_BY_ID[m.cls] : null;
    if (!def) return err("Primero elige una clase");
    const pr = (m.kx[def.id] ??= emptyProgress());
    const why = canLearn(def, pr, id);
    if (why) return err(why);
    pr.sk[id] = (pr.sk[id] ?? 0) + 1;
    // Una habilidad nueva va sola a la barra (si hay lugar)
    if (NODE_BY_ID[id]?.a && pr.sk[id] === 1 && !pr.bar.includes(id)) {
      const free = pr.bar.indexOf(null);
      if (free >= 0) pr.bar[free] = id;
    }
    this.host.saveProfile(p.login);
    this.sendMe(c.login, m, { learned: id });
  }

  private async pickSpec(c: Conn, id: string, err: (t: string) => void): Promise<void> {
    const { p, m } = await this.mineOf(c.login, c.name);
    const def = m.cls ? CLASS_BY_ID[m.cls] : null;
    const sp = SPEC_BY_ID[id];
    if (!def || !sp || sp.cls !== def.id) return;
    const pr = (m.kx[def.id] ??= emptyProgress());
    if (pr.spec) return err("Ya tienes especialidad (se puede cambiar repartiendo de nuevo tus habilidades)");
    if (classLevel(pr.xp) < SPEC_UNLOCK) return err(`Llega al nivel ${SPEC_UNLOCK} de ${def.name.toLowerCase()}`);
    if (sp.req) {
      // Secreta: hay que haber cumplido todo lo escondido
      if (!secretMet(sp, { st: m.st, kills: m.kills, deaths: m.deaths, deepest: m.deepest, sk: pr.sk })) return err("Todavía no descubres cómo despertar esa especialidad");
    } else if (!specsFor(def, m.st).some((s) => s.id === id)) return err("Tus atributos no van con esa especialidad");
    pr.spec = id;
    const free = pr.bar.indexOf(null);
    if (free >= 0) pr.bar[free] = sp.ult.id;
    this.host.saveProfile(p.login);
    this.sendMe(c.login, m, { toast: `${sp.icon} ¡Te especializaste: ${sp.name}!`, specUp: id });
  }

  private async setBar(c: Conn, slot: number, id: string | null, err: (t: string) => void): Promise<void> {
    if (!Number.isInteger(slot) || slot < 0 || slot >= BAR_SLOTS) return;
    const { p, m } = await this.mineOf(c.login, c.name);
    if (!m.cls) return;
    const pr = (m.kx[m.cls] ??= emptyProgress());
    if (id && !knownActives(m.cls, pr).includes(id)) return err("No conoces esa habilidad");
    if (id) {
      const was = pr.bar.indexOf(id);
      if (was >= 0) pr.bar[was] = pr.bar[slot];
    }
    pr.bar[slot] = id;
    this.host.saveProfile(p.login);
    this.sendMe(c.login, m);
  }

  // ════════════════════ jefe de piso ════════════════════

  private bossView(f: Floor, b: BossFight) {
    const mo = f.mons.find((x) => x.id === b.id);
    const md = mo ? MON_BY_ID[mo.k] : undefined;
    const info = bossInfoOf(f, mo?.k);
    const now = this.host.now();
    return { id: b.id, k: mo?.k, lv: mo?.lv, name: md?.name ?? "", title: info.title, hp: mo?.hp ?? 0, max: mo?.max ?? 1, phase: b.phase, awake: b.awake, stun: Math.max(0, b.stunUntil - now) };
  }

  /** Se fueron todos: el jefe se vuelve a dormir (con la vida que le quedó) */
  private bossSleep(f: Floor, b: BossFight): void {
    if (b.dead || !b.awake) return;
    b.awake = false;
    b.strikes = [];
    b.stunUntil = 0;
    if (b.charge) {
      const mo = f.mons.find((x) => x.id === b.id);
      const last = b.charge.path[b.charge.path.length - 1];
      if (mo && last) (mo.x = mo.px = last[0]), (mo.y = mo.py = last[1]);
      b.charge = null;
    }
  }

  /** ¿El jefe cabe en esa casilla? (su centro: ni pared, ni roca, ni columna) */
  private bossFree(f: Floor, x: number, y: number, walls: Set<string>, rockAt: Set<string>): boolean {
    const W = f.room.w ?? 0;
    const D = f.room.d ?? 0;
    return x > 0 && y > 0 && x < W - 1 && y < D - 1 && !walls.has(K(x, y)) && !rockAt.has(K(x, y));
  }


  /** Casillas en línea recta desde (x0,y0) hacia el ángulo `a` (hasta chocar) */
  private shotPath(f: Floor, x0: number, y0: number, a: number, len: number, walls: Set<string>, rockAt: Set<string>): Array<[number, number]> {
    const out: Array<[number, number]> = [];
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const W = f.room.w ?? 0;
    const H = f.room.d ?? 0;
    let lx = x0;
    let ly = y0;
    for (let t = 0.5; t <= len; t += 0.5) {
      const x = Math.round(x0 + ux * t);
      const y = Math.round(y0 + uy * t);
      if (x === lx && y === ly) continue;
      if (x < 0 || y < 0 || x >= W || y >= H || walls.has(K(x, y)) || rockAt.has(K(x, y))) break;
      out.push([x, y]);
      lx = x;
      ly = y;
    }
    return out;
  }

  /** Dispara proyectiles: cada casilla del camino pega cuando pasa por ahí */
  private bossShoot(f: Floor, b: BossFight, shots: BossShot[], anim: string, wind: number, extra: Record<string, unknown> = {}): void {
    const now = this.host.now();
    const p: Array<[number, number, string, number, number, number[]]> = [];
    for (const sh of shots) {
      if (!sh.path.length) continue;
      sh.path.forEach(([x, y], i) => b.strikes.push({ k: "bolt", tiles: new Set([K(x, y)]), at: now + sh.delay + i * sh.step, dmg: sh.dmg }));
      const [x1, y1] = sh.path[Math.min(1, sh.path.length - 1)];
      const [x0, y0] = sh.path[0];
      const d = sh.path.length > 1 ? dir8(x1 - x0, y1 - y0) : 4;
      p.push([sh.delay, sh.step, sh.vis, d, sh.hover ? 1 : 0, sh.path.flat()]);
    }
    this.host.toRoom(f.room.owner, { t: "mn-btell", id: b.id, k: anim, anim, wind, s: [], p, ...extra });
  }

  /** Ataque del set propio del jefe. false = que use el genérico */
  private kitAttack(f: Floor, b: BossFight, mo: MonState, people: Array<{ login: string; x: number; y: number }>, tgt: { x: number; y: number }, best: number, walls: Set<string>, rockAt: Set<string>, now: number): boolean {
    const kit = BOSS_KITS[mo.k];
    if (!kit) return false;
    const ph = b.phase;
    const e = ph === 3 ? 0.7 : ph === 2 ? 0.85 : 1;
    const D = bossDmg(f.n);
    const rnd = f.rnd;
    const list = kit(ph, best)
      .map(([k, w]): [KitMove, number] => [k, k === b.last ? w * 0.25 : w])
      .filter(([, w]) => w > 0);
    if (!list.length) return false;
    let x = rnd() * list.reduce((acc, [, w]) => acc + w, 0);
    let kind = list[list.length - 1][0];
    for (const [k, w] of list)
      if ((x -= w) < 0) {
        kind = k;
        break;
      }
    b.last = kind;
    b.seq ??= [];
    const owner = f.room.owner;
    // El más cercano AHORA (los pasos de un combo vuelven a apuntar)
    const nearest = (): { x: number; y: number } => {
      let t = tgt;
      let bd = Infinity;
      for (const pp of b.live?.people ?? people) {
        const d = cheb(pp.x, pp.y, mo.x, mo.y);
        if (d < bd) (bd = d), (t = pp);
      }
      return t;
    };
    const W = () => b.live?.walls ?? walls;
    const R = () => b.live?.rockAt ?? rockAt;
    const later = (ms: number, run: () => void) => b.seq!.push({ at: now + ms, run });
    switch (kind) {
      case "tajo": {
        // Combo de guadaña: 2 tajos (3 desde la fase 2). Cada uno vuelve a
        // apuntar y avanza un paso; el último es más grande y más lento
        const n = ph >= 2 ? 3 : 2;
        let t = 0;
        for (let i = 0; i < n; i++) {
          const last = i === n - 1;
          const wind = Math.round((i === 0 ? 820 : last ? 620 : 430) * e);
          const at = t;
          later(at, () => {
            const tg = nearest();
            const n2 = this.host.now();
            // un paso hacia ti antes de cada tajo (menos el primero)
            if (i > 0 && cheb(tg.x, tg.y, mo.x, mo.y) > 1) {
              const sx = mo.x + Math.sign(tg.x - mo.x);
              const sy = mo.y + Math.sign(tg.y - mo.y);
              if (this.bossFree(f, sx, sy, W(), R())) {
                mo.px = mo.x;
                mo.py = mo.y;
                mo.x = sx;
                mo.y = sy;
                mo.t0 = n2;
                mo.ms = 160;
                this.host.toRoom(owner, { t: "mn-mv", l: [[mo.id, mo.x, mo.y, mo.ms]] });
              }
            }
            const a0 = Math.atan2(tg.y - mo.y, tg.x - mo.x);
            const rad = last ? (ph === 3 ? 4 : 3) : 2;
            const half = last ? 1.35 : 1.05;
            const tiles = this.bossTiles(f, W(), (x2, y2) => {
              const dx = x2 - mo.x;
              const dy = y2 - mo.y;
              const d = Math.max(Math.abs(dx), Math.abs(dy));
              if (d === 0 || d > rad) return false;
              let da = Math.atan2(dy, dx) - a0;
              da = Math.atan2(Math.sin(da), Math.cos(da));
              return Math.abs(da) <= half || d === 1;
            });
            this.bossTell(f, b, "tajo", [{ k: "slash", tiles, at: n2 + wind, dmg: Math.round(D * (last ? 1.3 : 0.9)) }], { wind, anim: "swing", dir: dir8(tg.x - mo.x, tg.y - mo.y) });
          });
          t += wind + (last ? 0 : 120);
        }
        b.busyUntil = now + t + 500;
        break;
      }
      case "espadas": {
        // Llama 3-5 espadas espectrales que flotan a su alrededor y las va
        // lanzando una por una a donde estés (como en un bullet hell)
        const n = ph === 3 ? 5 : ph === 2 ? 4 : 3;
        const wind = Math.round(900 * e);
        const gapMs = Math.round(360 * e);
        const spots: Array<[number, number]> = [];
        for (let i = 0; i < n; i++) {
          const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.9;
          const x2 = Math.round(mo.x + Math.cos(a) * 2);
          const y2 = Math.round(mo.y + Math.sin(a) * 2);
          spots.push([x2, y2]);
        }
        // anuncio: las espadas aparecen y flotan (sin daño todavía)
        this.host.toRoom(owner, { t: "mn-btell", id: b.id, k: "espadas", anim: "cast", wind, s: [], p: [], hov: spots.flat(), hovMs: wind + gapMs * n });
        spots.forEach(([sx, sy], i) =>
          later(wind + i * gapMs, () => {
            const tg = nearest();
            const a = Math.atan2(tg.y - sy, tg.x - sx);
            const path = [[sx, sy] as [number, number], ...this.shotPath(f, sx, sy, a, 14, W(), R())];
            this.bossShoot(f, b, [{ path, delay: 0, step: 70, vis: "espada", dmg: Math.round(D * 0.8) }], "cast", 0, { hold: 1 });
          }),
        );
        b.busyUntil = now + wind + gapMs * n + 400;
        break;
      }
      case "parpadeo": {
        // Se desvanece y aparece junto a alguien; al aparecer suelta un anillo de orbes
        const wind = Math.round(500 * e);
        this.host.toRoom(owner, { t: "mn-boss", ev: "vanish", id: b.id, ms: wind });
        later(wind, () => {
          const tg = nearest();
          const n2 = this.host.now();
          // a 2 casillas de ti, del lado contrario a donde estaba
          let spot: [number, number] | null = null;
          const opts: Array<[number, number]> = [];
          for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) if (Math.max(Math.abs(dx), Math.abs(dy)) === 2) opts.push([tg.x + dx, tg.y + dy]);
          opts.sort((p1, p2) => cheb(p2[0], p2[1], mo.x, mo.y) - cheb(p1[0], p1[1], mo.x, mo.y));
          for (const [x2, y2] of opts) if (this.bossFree(f, x2, y2, W(), R())) {
            spot = [x2, y2];
            break;
          }
          if (spot) {
            mo.px = mo.x = spot[0];
            mo.py = mo.y = spot[1];
            mo.t0 = n2;
            mo.ms = 0;
          }
          this.host.toRoom(owner, { t: "mn-boss", ev: "appear", id: b.id, x: mo.x, y: mo.y });
          const nOrb = ph === 3 ? 16 : 8;
          const shots: BossShot[] = [];
          for (let i = 0; i < nOrb; i++) {
            const a = (i / nOrb) * Math.PI * 2;
            shots.push({ path: this.shotPath(f, mo.x, mo.y, a, 10, W(), R()), delay: Math.round(380 * e), step: 120, vis: "orbe", dmg: Math.round(D * 0.75) });
          }
          this.bossShoot(f, b, shots, "cast", Math.round(380 * e));
        });
        b.busyUntil = now + wind + 1300;
        break;
      }
      case "cadenas": {
        // Cadenas que salen del piso en filas alternas (y luego columnas):
        // hay que meterse en el hueco que dejó la anterior
        const wind = Math.round(1000 * e);
        const r = 8;
        const near = (x2: number, y2: number) => cheb(x2, y2, mo.x, mo.y) <= r && cheb(x2, y2, mo.x, mo.y) >= 1;
        const off = Math.floor(rnd() * 2);
        const st: Strike[] = [
          { k: "chain", tiles: this.bossTiles(f, walls, (x2, y2) => near(x2, y2) && (y2 + off) % 2 === 0), at: now + wind, dmg: Math.round(D * 0.9) },
          { k: "chain", tiles: this.bossTiles(f, walls, (x2, y2) => near(x2, y2) && (y2 + off) % 2 === 1), at: now + wind + 750, dmg: Math.round(D * 0.9) },
        ];
        if (ph === 3) st.push({ k: "chain", tiles: this.bossTiles(f, walls, (x2, y2) => near(x2, y2) && (x2 + off) % 2 === 0), at: now + wind + 1500, dmg: Math.round(D * 0.9) });
        this.bossTell(f, b, "cadenas", st, { wind, anim: "cast" });
        b.busyUntil = st[st.length - 1].at + 300;
        break;
      }
      case "juicio": {
        // Espiral: dos (o cuatro) brazos de orbes que giran durante 3 s
        const wind = Math.round(800 * e);
        const arms = 3;
        const shots: BossShot[] = [];
        const turns = 14;
        const rot = rnd() < 0.5 ? 1 : -1;
        for (let i = 0; i < turns; i++)
          for (let k2 = 0; k2 < arms; k2++) {
            const a = rot * i * 0.32 + (k2 / arms) * Math.PI * 2;
            shots.push({ path: this.shotPath(f, mo.x, mo.y, a, 11, walls, rockAt), delay: wind + i * 210, step: 130, vis: "orbe", dmg: Math.round(D * 0.7) });
          }
        this.bossShoot(f, b, shots, "cast", wind, { hold: wind + turns * 210 });
        b.busyUntil = now + wind + turns * 210 + 500;
        break;
      }
    }
    b.next = b.busyUntil + Math.round((1300 + rnd() * 700) * e);
    void people;
    return true;
  }

  private bossTell(f: Floor, b: BossFight, k: string, strikes: Strike[], extra: Record<string, unknown> = {}): void {
    const now = this.host.now();
    b.strikes.push(...strikes);
    const s = strikes.map((st) => {
      const flat: number[] = [];
      for (const t of st.tiles) {
        const [x, y] = t.split(",").map(Number);
        flat.push(x, y);
      }
      return [Math.max(0, st.at - now), st.k, flat];
    });
    this.host.toRoom(f.room.owner, { t: "mn-btell", id: b.id, k, s, ...extra });
  }

  /** Casillas del piso (caminables) que cumplen algo */
  private bossTiles(f: Floor, walls: Set<string>, ok: (x: number, y: number) => boolean): Set<string> {
    const out = new Set<string>();
    const W = f.room.w ?? 0;
    const D = f.room.d ?? 0;
    for (let x = 0; x < W; x++) for (let y = 0; y < D; y++) if (!walls.has(K(x, y)) && ok(x, y)) out.add(K(x, y));
    return out;
  }

  private bossTick(f: Floor, b: BossFight, mo: MonState, people: Array<{ login: string; x: number; y: number }>, walls: Set<string>, rockAt: Set<string>, now: number): void {
    if (b.dead) return;
    const owner = f.room.owner;
    const md = MON_BY_ID[mo.k];
    // Los golpes avisados que ya caen
    if (b.strikes.length) {
      for (const st of b.strikes) {
        if (st.at > now || !st.dmg) continue;
        for (const pp of people) if (st.tiles.has(K(pp.x, pp.y))) void this.hurt(f, pp.login, st.dmg, mo, st.k);
      }
      b.strikes = b.strikes.filter((st) => st.at > now);
    }
    b.live = { people, walls, rockAt };
    if (b.seq?.length) {
      const due = b.seq.filter((q) => q.at <= now);
      b.seq = b.seq.filter((q) => q.at > now);
      for (const q of due) if (!b.dead && !b.stunUntil) q.run();
    }
    let tgt: { login: string; x: number; y: number } | null = null;
    let best = Infinity;
    for (const pp of people) {
      const d = cheb(pp.x, pp.y, mo.x, mo.y);
      if (d < best) (best = d), (tgt = pp);
    }
    // Dormido: despierta cuando alguien se acerca
    if (!b.awake) {
      if (!tgt || best > 6) return;
      b.awake = true;
      if (mo.hp === mo.max) {
        mo.hp = mo.max = bossHp(f.n, people.length);
      }
      b.next = now + 2800;
      b.busyUntil = now + 2400;
      b.hitAt = now;
      this.host.toRoom(owner, { t: "mn-boss", ev: "wake", ...this.bossView(f, b), intro: bossInfoOf(f, f.mons.find((x) => x.id === b.id)?.k).intro });
      return;
    }
    // Si nadie le pega en 8 s, se va curando (no se vale pegar y huir a descansar)
    if (now - (b.hitAt ?? now) > 8000 && mo.hp < mo.max && now - (b.healAt ?? 0) >= 1000) {
      b.healAt = now;
      mo.hp = Math.min(mo.max, mo.hp + Math.ceil(mo.max * 0.015));
      this.host.toRoom(owner, { t: "mn-bheal", id: b.id, hp: mo.hp });
    }
    if (b.charge) return this.bossChargeStep(f, b, mo, people, walls, rockAt, now);
    if (b.stunUntil) {
      if (now < b.stunUntil) return;
      b.stunUntil = 0;
      this.host.toRoom(owner, { t: "mn-boss", ev: "recover", id: b.id });
    }
    if (now < b.busyUntil || !tgt) return;
    if (now >= b.next) return this.bossAttack(f, b, mo, people, tgt, best, walls, rockAt, now);
    // Entre ataques camina hacia el más cercano (despacio, pesado)
    if (now >= mo.nextAt && best > 2) {
      const step = this.stepToward(f, md, mo, tgt.x, tgt.y, walls, rockAt);
      if (step && this.bossFree(f, step[0], step[1], walls, rockAt)) {
        mo.px = mo.x;
        mo.py = mo.y;
        mo.x = step[0];
        mo.y = step[1];
        mo.t0 = now;
        mo.ms = Math.round(md.step * (b.phase === 3 ? 0.75 : 1));
        mo.nextAt = now + mo.ms;
        this.host.toRoom(owner, { t: "mn-mv", l: [[mo.id, mo.x, mo.y, mo.ms]] });
      } else mo.nextAt = now + 400;
    }
  }

  private bossAttack(f: Floor, b: BossFight, mo: MonState, people: Array<{ login: string; x: number; y: number }>, tgt: { x: number; y: number }, best: number, walls: Set<string>, rockAt: Set<string>, now: number): void {
    const ph = b.phase;
    const e = ph === 3 ? 0.7 : ph === 2 ? 0.85 : 1;
    const D = bossDmg(f.n);
    const info = bossInfoOf(f, mo.k);
    const sty = info.style ?? {};
    const rnd = f.rnd;
    if (!b.summon && BOSS_KITS[mo.k] && this.kitAttack(f, b, mo, people, tgt, best, walls, rockAt, now)) return;
    let kind: string;
    if (b.summon) {
      kind = "summon";
      b.summon = false;
    } else {
      const minions = f.mons.filter((x) => !x.dead && !MON_BY_ID[x.k]?.boss).length;
      const opts: Array<[string, number]> = [
        ["slam", best <= 2 ? 6 : 1],
        ["charge", best >= 3 ? 5 : 1.5],
        ["quake", ph >= 2 ? 3 : 1],
        ["rain", ph >= 2 ? 4 : 2],
        ["cross", (ph >= 2 || info.crossEarly) && (info.id !== "boss_golem" || ph === 3) ? (ph >= 2 ? 3.5 : 2) : 0],
        ["summon", ph >= 2 && minions < 3 ? 1 : 0],
      ];
      const list = opts.map(([k, w]): [string, number] => [k, (k === b.last ? w * 0.2 : w) * (sty[k as keyof typeof sty] ?? 1)]).filter(([, w]) => w > 0);
      let x = rnd() * list.reduce((s, [, w]) => s + w, 0);
      kind = list[list.length - 1][0];
      for (const [k, w] of list) if ((x -= w) < 0) {
        kind = k;
        break;
      }
    }
    b.last = kind;
    const gap = Math.round((1500 + rnd() * 900) * e);
    const ring = (r0: number, r1: number) => this.bossTiles(f, walls, (x, y) => {
      const d = cheb(x, y, mo.x, mo.y);
      return d >= r0 && d <= r1;
    });
    switch (kind) {
      case "slam": {
        // Azote: todo alrededor (en la fase 3 sigue una onda más lejos)
        const R = ph === 3 ? 3 : 2;
        const wind = Math.round(1150 * e);
        const st: Strike[] = [{ k: "slam", tiles: ring(0, R), at: now + wind, dmg: Math.round(D * 1.25) }];
        if (ph === 3) st.push({ k: "wave", tiles: ring(R + 1, R + 3), at: now + wind + 550, dmg: D });
        this.bossTell(f, b, "slam", st, { wind });
        b.busyUntil = now + wind + (ph === 3 ? 900 : 600);
        break;
      }
      case "quake": {
        // Ondas que salen del jefe una tras otra: hay que meterse donde ya pasó
        const wind = Math.round(1050 * e);
        const st: Strike[] = [
          { k: "wave", tiles: ring(1, 3), at: now + wind, dmg: Math.round(D * 0.85) },
          { k: "wave", tiles: ring(4, 6), at: now + wind + 650, dmg: Math.round(D * 0.85) },
        ];
        if (ph >= 2) st.push({ k: "wave", tiles: ring(7, 10), at: now + wind + 1300, dmg: Math.round(D * 0.85) });
        this.bossTell(f, b, "quake", st, { wind });
        b.busyUntil = st[st.length - 1].at + 300;
        break;
      }
      case "rain": {
        // Cae del techo (rocas, carámbanos o meteoros): donde estás y alrededor
        const wind = Math.round(1500 * e);
        const all = [...this.bossTiles(f, walls, (x, y) => !rockAt.has(K(x, y)) && cheb(x, y, mo.x, mo.y) > 1)];
        const waves = ph === 3 ? 2 : 1;
        const st: Strike[] = [];
        for (let w = 0; w < waves; w++) {
          const tiles = new Set<string>();
          for (const pp of people) {
            tiles.add(K(pp.x + (w ? Math.round(rnd() * 2 - 1) : 0), pp.y + (w ? Math.round(rnd() * 2 - 1) : 0)));
            for (let k = 0; k < 3; k++) tiles.add(K(pp.x + Math.round(rnd() * 4 - 2), pp.y + Math.round(rnd() * 4 - 2)));
          }
          for (let k = 0; k < 6 + ph * 4 && all.length; k++) tiles.add(all[Math.floor(rnd() * all.length)]);
          for (const t of [...tiles]) if (walls.has(t)) tiles.delete(t);
          st.push({ k: "rain", tiles, at: now + wind + w * 800, dmg: Math.round(D * 0.95) });
        }
        this.bossTell(f, b, "rain", st, { wind, what: info.rain });
        b.busyUntil = now + wind + 300;
        break;
      }
      case "cross": {
        // Rayos en cruz y luego en equis (hielo o fuego que corre por el piso)
        const wind = Math.round(1150 * e);
        const line = (dirs: Array<[number, number]>) => {
          const out = new Set<string>();
          for (const [dx, dy] of dirs)
            for (let k = 1; k <= 11; k++) {
              const x = mo.x + dx * k;
              const y = mo.y + dy * k;
              if (walls.has(K(x, y))) break;
              out.add(K(x, y));
              // un poquito más ancho cerca del jefe
              if (k <= 3) out.add(K(x + dy, y + dx));
            }
          return out;
        };
        const st: Strike[] = [
          { k: "cross", tiles: line([[1, 0], [-1, 0], [0, 1], [0, -1]]), at: now + wind, dmg: D },
          { k: "cross", tiles: line([[1, 1], [-1, -1], [1, -1], [-1, 1]]), at: now + wind + 750, dmg: D },
        ];
        this.bossTell(f, b, "cross", st, { wind });
        b.busyUntil = now + wind + 1100;
        break;
      }
      case "summon": {
        // Ruge y llama a sus monstruos
        const room = Math.max(0, 6 - f.mons.filter((x) => !x.dead && !MON_BY_ID[x.k]?.boss).length);
        const n = Math.min(room, 1 + ph);
        const spawned: MonState[] = [];
        const scale = 1 + (f.n % 40) / 70;
        let nextId = Math.max(0, ...f.mons.map((x) => x.id)) + 1;
        for (let k = 0, tries = 0; k < n && tries < 60; tries++) {
          const a = rnd() * Math.PI * 2;
          const r = 2 + rnd() * 3;
          const x = Math.round(mo.x + Math.cos(a) * r);
          const y = Math.round(mo.y + Math.sin(a) * r);
          if (walls.has(K(x, y)) || rockAt.has(K(x, y)) || f.mons.some((o) => !o.dead && o.x === x && o.y === y)) continue;
          // Llama a los monstruos de su bioma (los de la jungla, los del desierto…)
          const here = BIOMES[biomeOf(f.n, f.day)].mons.map(([id]) => id).filter((id) => MON_BY_ID[id] && !MON_BY_ID[id].disguise);
          const list = here.length ? here : info.minions;
          const def = MON_BY_ID[list[Math.floor(rnd() * list.length)]];
          const lv = monLevel(f.n, rnd);
          const hp = Math.round(monHpAt(def, lv) * (0.7 + scale * 0.3));
          const m2: MonState = { id: nextId++, k: def.id, lv, hp, max: hp, x, y, px: mo.x, py: mo.y, t0: now, ms: 500, nextAt: now + 900, atkAt: now + 900 };
          f.mons.push(m2);
          spawned.push(m2);
          k++;
        }
        this.host.toRoom(f.room.owner, { t: "mn-spawn", id: b.id, mons: spawned.map((x) => ({ id: x.id, k: x.k, lv: x.lv, hp: x.hp, max: x.max, x: x.x, y: x.y, px: x.px, py: x.py, el: 0, ms: x.ms })) });
        b.busyUntil = now + 1300;
        break;
      }
      default: {
        // Embestida: corre en línea hasta que choca. Contra una columna (o la
        // pared) queda aturdido y recibe el doble de daño.
        const dx = Math.sign(tgt.x - mo.x);
        const dy = Math.sign(tgt.y - mo.y);
        const path: Array<[number, number]> = [];
        let x = mo.x;
        let y = mo.y;
        let end: "pillar" | "wall" | "free" = "free";
        let pillar = 0;
        for (let k = 0; k < 13; k++) {
          const nx = x + dx;
          const ny = y + dy;
          const pil = f.room.items.find((it) => it.x === nx && it.y === ny && f.pillars.has(it.uid));
          if (pil) {
            end = "pillar";
            pillar = pil.uid;
            break;
          }
          if (!this.bossFree(f, nx, ny, walls, rockAt)) {
            end = "wall";
            break;
          }
          x = nx;
          y = ny;
          path.push([x, y]);
        }
        if (path.length < 2 || (!dx && !dy)) {
          // No hay por dónde: mejor un azote
          b.last = "";
          b.next = now;
          b.summon = false;
          const wind = Math.round(1150 * e);
          this.bossTell(f, b, "slam", [{ k: "slam", tiles: ring(0, 2), at: now + wind, dmg: Math.round(D * 1.25) }], { wind });
          b.busyUntil = now + wind + 600;
          b.next = b.busyUntil + gap;
          return;
        }
        const wind = Math.round(1000 * e);
        const tiles = new Set<string>();
        for (const [px, py] of path) for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) if (!walls.has(K(px + a, py + c))) tiles.add(K(px + a, py + c));
        // El aviso va sin daño: el daño lo hace al pasar
        this.bossTell(f, b, "charge", [{ k: "charge", tiles, at: now + wind, dmg: 0 }], { wind, dir: dirIndex(dx, dy), end });
        b.charge = { path, i: 0, stepAt: now + wind, dmg: Math.round(D * 1.4), hit: new Set(), end, pillar };
        b.busyUntil = Infinity;
        break;
      }
    }
    if (b.busyUntil !== Infinity) b.next = b.busyUntil + gap;
  }

  private bossChargeStep(f: Floor, b: BossFight, mo: MonState, people: Array<{ login: string; x: number; y: number }>, walls: Set<string>, rockAt: Set<string>, now: number): void {
    const ch = b.charge!;
    if (now < ch.stepAt) return;
    void walls;
    void rockAt;
    const owner = f.room.owner;
    // Tres casillas por tic: rapidísimo
    const fromX = mo.x;
    const fromY = mo.y;
    for (let k = 0; k < 3 && ch.i < ch.path.length; k++) {
      const [x, y] = ch.path[ch.i++];
      mo.x = x;
      mo.y = y;
      for (const pp of people) {
        if (ch.hit.has(pp.login) || cheb(pp.x, pp.y, x, y) > 1) continue;
        ch.hit.add(pp.login);
        void this.hurt(f, pp.login, ch.dmg, mo, "charge");
      }
    }
    mo.px = fromX;
    mo.py = fromY;
    mo.t0 = now;
    mo.ms = TICK_MS;
    this.host.toRoom(owner, { t: "mn-mv", l: [[mo.id, mo.x, mo.y, mo.ms]] });
    if (ch.i < ch.path.length) return;
    // Llegó al final: ¿se estrelló?
    b.charge = null;
    const e = b.phase === 3 ? 0.7 : b.phase === 2 ? 0.85 : 1;
    if (ch.end === "free") {
      b.busyUntil = now + 500;
      b.next = now + Math.round(1400 * e);
      return;
    }
    const ms = ch.end === "pillar" ? 3800 : 2300;
    b.stunUntil = now + TICK_MS + ms;
    b.strikes = [];
    b.seq = [];
    b.busyUntil = b.stunUntil + 300;
    b.next = b.stunUntil + Math.round(900 * e);
    if (ch.end === "pillar") {
      // La columna se viene abajo (cada vez hay menos para esquivar)
      const it = f.room.items.find((i) => i.uid === ch.pillar);
      if (it) {
        f.room.items = f.room.items.filter((i) => i.uid !== it.uid);
        f.pillars.delete(it.uid);
        this.host.toRoom(owner, { t: "mn-items", del: [it.uid], add: [], fx: { k: "rock", x: it.x, y: it.y, id: it.id }, by: "" });
      }
    }
    this.host.toRoom(owner, { t: "mn-boss", ev: "stun", id: b.id, ms, why: ch.end, x: mo.x, y: mo.y });
  }

  /** Alguien le pegó al jefe */
  private damageBoss(f: Floor, mo: MonState, c: Conn, p: Prof, m: MineProfile, w: (typeof WEAPON_BY_ID)[string], fixed?: Hit): void {
    const b = f.boss;
    if (!b || b.dead) return;
    const now = this.host.now();
    const room = f.room.owner;
    const stunned = now < b.stunUntil;
    if (!b.awake) {
      b.awake = true;
      if (mo.hp === mo.max) mo.hp = mo.max = bossHp(f.n, Math.max(1, this.host.people(room).length));
      b.next = now + 1800;
      this.host.toRoom(room, { t: "mn-boss", ev: "wake", ...this.bossView(f, b), intro: bossInfoOf(f, f.mons.find((x) => x.id === b.id)?.k).intro });
    }
    const roll = fixed ?? this.basicRoll(c.login, w, m, f.rnd);
    const dmg = Math.max(1, roll.dmg - bossDefense(f.n)) * (stunned ? 2 : 1);
    b.hitAt = now;
    mo.hp -= dmg;
    this.leech(f, c, m, dmg, fixed?.leech ?? 0);
    if (fixed?.dot) (mo.dots ??= []).push({ dmg: Math.max(1, Math.round(roll.dmg * fixed.dot.pct * (1 + (modsOf(m).dot ?? 0)))), until: now + fixed.dot.ms, next: now + 1000, by: c.login });
    b.dmgBy.set(c.login, (b.dmgBy.get(c.login) ?? 0) + dmg);
    b.names.set(c.login, c.name || c.login);
    void p;
    if (mo.hp > 0) {
      this.host.toRoom(room, { t: "mn-dmg", id: mo.id, d: dmg, crit: roll.crit || stunned, hp: mo.hp, x: mo.x, y: mo.y, by: c.login, boss: 1 });
      const r = mo.hp / mo.max;
      const np = r <= 0.33 ? 3 : r <= 0.66 ? 2 : 1;
      if (np > b.phase) {
        b.phase = np;
        b.summon = true;
        if (!b.charge && !stunned) {
          b.busyUntil = Math.min(b.busyUntil, now + 1600);
          b.next = now + 1600;
        }
        this.host.toRoom(room, { t: "mn-boss", ev: "phase", id: b.id, phase: np });
      }
      return;
    }
    void this.bossDown(f, b, mo, c);
  }

  /** ¡Derrotado! Premio para todos los que le pegaron */
  private async bossDown(f: Floor, b: BossFight, mo: MonState, killer: Conn): Promise<void> {
    const now = this.host.now();
    const owner = f.room.owner;
    b.dead = true;
    b.strikes = [];
    b.seq = [];
    b.charge = null;
    mo.dead = true;
    mo.hp = 0;
    this.bossKilledAt.set(f.n, now);
    const md = MON_BY_ID[mo.k];
    const info = bossInfoOf(f, mo.k);
    // Sus monstruos se deshacen con él
    for (const x of f.mons) {
      if (x.dead || x === mo) continue;
      x.dead = true;
      this.host.toRoom(owner, { t: "mn-die", id: x.id, d: 0, crit: false, x: x.x, y: x.y, by: "", left: 0 });
    }
    // La escalera aparece donde cayó
    const add: Placed[] = [];
    if (!f.ladder && f.n < MAX_FLOOR) {
      f.ladder = true;
      const lad: Placed = { uid: f.room.nextUid++, id: "mn_ladder", x: mo.x, y: mo.y, r: 0 };
      f.room.items.push(lad);
      add.push(lad);
    }
    const total = [...b.dmgBy.values()].reduce((s, v) => s + v, 0) || 1;
    const top = [...b.dmgBy.entries()].sort((a, c) => c[1] - a[1]).map(([login, d]) => ({ login, name: b.names.get(login) ?? login, pct: Math.round((d / total) * 100) }));
    this.host.toRoom(owner, { t: "mn-die", id: mo.id, d: 0, crit: true, x: mo.x, y: mo.y, by: killer.login, left: 0 });
    this.host.toRoom(owner, { t: "mn-boss", ev: "down", id: b.id, name: md.name, top, x: mo.x, y: mo.y, respawn: BOSS_RESPAWN_MS });
    if (add.length) this.host.toRoom(owner, { t: "mn-items", del: [], add, by: "" });
    const who = top.map((t) => t.name);
    const names = who.length > 3 ? `${who.slice(0, 3).join(", ")} y ${who.length - 3} más` : who.join(who.length === 2 ? " y " : ", ");
    this.host.toRoom(MINA_ROOM, { t: "toast", ok: true, text: `🏆 ${names} ${who.length > 1 ? "derrotaron" : "derrotó"} al ${md.name} del piso ${f.n}` });
    // Premios
    const biome = tierOf(f.n);
    // (los festivos pagan más)
    const mult = this.host.config().mult * (currentEvent(this.host.now())?.coins ?? 1);
    for (const t of top) {
      const conn = this.host.conns().find((x) => x.login === t.login && x.room === owner);
      if (!conn) continue;
      const { p, m } = await this.mineOf(conn.login, conn.name);
      // Ya cobró a este jefe hace poco: no se repite el botín aunque haya vuelto a salir
      const now = this.host.now();
      const last = m.bc?.[String(f.n)] ?? 0;
      if (last && now - last < BOSS_LOOT_MS) {
        const mins = Math.ceil((last + BOSS_LOOT_MS - now) / 60_000);
        this.host.send(conn.id, { t: "toast", ok: false, text: `Ya cobraste a ${md.name} hace poco: su botín vuelve en ${mins} min` });
        continue;
      }
      m.bc = { ...(m.bc ?? {}), [String(f.n)]: now };
      const r = f.rnd;
      const luck = 1 + (m.st?.sue ?? 0) * 0.03;
      const items: Record<string, number> = {};
      const add2 = (id: string, a: number, z: number) => {
        const k = a + Math.floor(r() * (z - a + 1) * luck);
        if (k > 0) items[id] = (items[id] ?? 0) + k;
      };
      if (biome === "tierra") add2("barra_cobre", 2, 4), add2("barra_hierro", 0, 2), add2("geoda", 2, 3);
      else if (biome === "hielo") add2("barra_hierro", 2, 4), add2("barra_oro", 1, 2), add2("geoda_helada", 2, 3);
      else add2("barra_oro", 2, 4), add2("barra_iridio", 1, 2), add2("geoda_magma", 2, 3);
      const gems = biome === "tierra" ? ["amatista", "topacio", "esmeralda"] : biome === "hielo" ? ["aguamarina", "jade", "diamante"] : ["rubi", "diamante", "esmeralda"];
      items[gems[Math.floor(r() * gems.length)]] = 1 + (r() < 0.4 ? 1 : 0);
      if (r() < 0.25 * luck) items.omnigeoda = 1;
      if (r() < 0.04 * luck) items.prisma = 1;
      items.pocion = 1;
      const { got, lost } = this.give(m, items);
      const lvBefore = levelOf(m.cxp);
      const xp = bossXp(f.n);
      gainXp(m, xp);
      m.kills.jefe = (m.kills.jefe ?? 0) + 1;
      const first = !m.bk[md.id];
      m.bk[md.id] = (m.bk[md.id] ?? 0) + 1;
      let coins = Math.round((bossCoins(f.n) * mult) / 100);
      let ring = "";
      if (!first) coins = Math.round((coins * BOSS_REPEAT_PCT) / 100);
      if (first) {
        coins *= 2;
        const g = GEAR_BY_ID[info.ring];
        if (g && !m.gear.includes(g.id)) {
          const got = gainEquip(m, g.id, f.rnd, 2);
          ring = `${g.emoji} ${qualityName(g.name, got.q)}`;
        }
      }
      // El jefe de la semana: cofre extra (una vez por semana)
      const wk = questWeek(now);
      let weekly = "";
      if (weeklyBoss(wk).id === md.id && m.wb !== wk) {
        m.wb = wk;
        coins += Math.round((bossCoins(f.n) * 2 * mult) / 100);
        const piece = this.equipDrop(m, f, Math.max(f.n, m.deepest), 3, 1);
        weekly = piece ? piece.name : "";
      }
      // Los jefes a veces sueltan equipo (con buena rareza)
      const drop = weekly ? null : this.equipDrop(m, f, f.n, 2, 0.35);
      m.earned += coins;
      this.host.saveProfile(p.login);
      this.host.pay(p.login, coins, `mina: ${md.name.toLowerCase()} (piso ${f.n})`);
      if (weekly) this.host.send(conn.id, { t: "toast", ok: true, text: `👑 ¡Venciste al jefe de la semana! Cofre semanal: ${weekly} y Rupias extra` });
      const lv = levelOf(m.cxp);
      this.sendMe(conn.login, m, {
        got: { items: got, xp, skill: "c", mon: md.name, ...(lv > lvBefore ? { level: lv } : {}) },
        boss: { name: md.name, coins, ring, first, pct: t.pct, later: !this.host.online() },
        ...(lost.length ? { full: lost } : {}),
        ...(drop ? { equip: drop } : {}),
      });
    }
  }

  /** Siguiente paso hacia alguien (camino corto, evitando rocas si no vuela) */
  private stepToward(f: Floor, md: { fly?: boolean; ghost?: boolean }, mo: MonState, tx: number, ty: number, walls: Set<string>, rockAt: Set<string>): [number, number] | null {
    const W = f.room.w ?? 0;
    const D = f.room.d ?? 0;
    const others = new Set(f.mons.filter((o) => !o.dead && o.id !== mo.id).map((o) => K(o.x, o.y)));
    // Tampoco se mete donde está parado un jugador
    for (const k of f.pTiles ?? []) others.add(k);
    const free = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < D && !walls.has(K(x, y)) && (md.fly || md.ghost || !rockAt.has(K(x, y)));
    // Búsqueda en anchura (los pisos son chicos)
    const start = K(mo.x, mo.y);
    const prev = new Map<string, string>([[start, ""]]);
    const q: Array<[number, number]> = [[mo.x, mo.y]];
    let found: string | null = null;
    let guard = 0;
    while (q.length && guard++ < 900) {
      const [x, y] = q.shift()!;
      if (cheb(x, y, tx, ty) <= 1) {
        found = K(x, y);
        break;
      }
      for (const [dx, dy] of DIRS) {
        const nx = x + dx;
        const ny = y + dy;
        const k = K(nx, ny);
        if (prev.has(k) || !free(nx, ny)) continue;
        if (dx && dy && (!free(x + dx, y) || !free(x, y + dy))) continue;
        prev.set(k, K(x, y));
        q.push([nx, ny]);
      }
    }
    if (!found || found === start) return null;
    let cur = found;
    while (prev.get(cur) && prev.get(cur) !== start) cur = prev.get(cur)!;
    const [sx, sy] = cur.split(",").map(Number);
    // Otro monstruo ahí: espera (o se hace a un lado)
    if (others.has(cur)) {
      for (const [dx, dy] of DIRS) {
        const nx = mo.x + dx;
        const ny = mo.y + dy;
        if (free(nx, ny) && !others.has(K(nx, ny)) && cheb(nx, ny, tx, ty) < cheb(mo.x, mo.y, tx, ty)) return [nx, ny];
      }
      return null;
    }
    return [sx, sy];
  }

  /** Un monstruo le pegó a alguien */
  private async hurt(f: Floor, login: string, dmg: number, mo: MonState, k?: string): Promise<void> {
    const now = this.host.now();
    if ((this.hurtUntil.get(login) ?? 0) > now) return;
    // Iba rodando: lo esquivó
    if ((this.rollUntil.get(login) ?? 0) > now) {
      this.host.toRoom(f.room.owner, { t: "mn-dodge", login, from: mo.id });
      return;
    }
    const conn = this.host.conns().find((x) => x.login === login && x.room === f.room.owner);
    if (!conn) return;
    const { p, m } = await this.mineOf(login, conn.name);
    settleHp(m, now, false);
    const mods = modsOf(m);
    const b = this.buffOf(login, now);
    // Esquivar (agilidad de la clase, armadura ligera, habilidades)
    if (f.rnd() < Math.min(0.6, (mods.dodge ?? 0) + (b.dodge ?? 0))) {
      this.hurtUntil.set(login, now + 300);
      this.host.toRoom(f.room.owner, { t: "mn-dodge", login, from: mo.id });
      return;
    }
    const dr = Math.min(1, (mods.dr ?? 0) + (b.dr ?? 0));
    const raw = Math.max(1, dmg - defenseOf(m) - (b.def ?? 0));
    const d = dr >= 1 ? 0 : Math.max(1, Math.round(raw * (1 - dr)));
    m.hp = Math.max(0, m.hp - d);
    this.hurtUntil.set(login, now + HURT_IFRAMES_MS);
    this.host.toRoom(f.room.owner, { t: "mn-hurt", login, hp: m.hp, max: maxHp(m), d, from: mo.id, ...(k ? { k } : {}) });
    this.host.lazySave(p.login);
    // Espinas: le regresas parte del golpe
    if ((mods.thorns ?? 0) > 0 && d > 0 && !mo.dead) void this.hitAs(f, mo, login, { dmg: Math.max(1, Math.round(Math.max(d, dmg) * (mods.thorns ?? 0))), crit: false });
    if (m.hp <= 0) await this.die(f, conn, p, m);
  }

  /** Te derrotaron: despiertas en la entrada y pierdes algunas cosas al azar */
  private async die(f: Floor, c: Conn, p: Prof, m: MineProfile & { cur?: number }): Promise<void> {
    // Tierras salvajes: no se pierden objetos; despiertas en la llegada de la zona con algo de vida
    // Morir cuesta: 2 o 3 niveles de combate (en la mina y en las tierras salvajes)
    const [lvFrom, lvTo] = loseLevels(m, 2 + (f.rnd() < 0.5 ? 1 : 0));
    const lv = lvTo < lvFrom ? { lv: [lvFrom, lvTo] } : {};
    if (f.wild) {
      m.deaths++;
      m.hp = Math.max(1, Math.round(maxHp(m) * 0.4));
      m.hpAt = this.host.now();
      this.host.saveProfile(p.login);
      this.host.toRoom(f.room.owner, { t: "mn-down-av", login: c.login });
      for (const x of this.host.conns()) if (x.login === c.login && x.room === f.room.owner) await this.host.joinRoom(x, f.room.owner);
      this.sendMe(c.login, m, { dead: { lost: {}, floor: 0, wild: f.wild.z.name, ...lv } });
      return;
    }
    const lost: Record<string, number> = {};
    const stacks = Object.keys(m.bag);
    const howMany = Math.min(stacks.length, 1 + Math.floor(f.rnd() * 4));
    for (let k = 0; k < howMany; k++) {
      const i = Math.floor(f.rnd() * stacks.length);
      const id = stacks.splice(i, 1)[0];
      const have = m.bag[id] ?? 0;
      const gone = Math.max(1, Math.round(have * (0.3 + f.rnd() * 0.4)));
      lost[id] = gone;
      this.take(m, id, gone);
    }
    m.deaths++;
    m.hp = Math.max(1, Math.round(maxHp(m) * 0.4));
    m.hpAt = this.host.now();
    m.cur = 0;
    this.host.saveProfile(p.login);
    this.host.toRoom(f.room.owner, { t: "mn-down-av", login: c.login });
    for (const x of this.host.conns()) if (x.login === c.login && x.room === f.room.owner) await this.host.joinRoom(x, MINA_ROOM);
    this.sendMe(c.login, m, { dead: { lost, floor: f.n, ...lv } });
  }

  // ── moverse entre pisos ──

  private async go(c: Conn, n: number): Promise<void> {
    const { p, m } = await this.mineOf(c.login, c.name);
    m.cur = n;
    if (n > m.deepest) m.deepest = n;
    this.host.saveProfile(p.login);
    await this.host.joinRoom(c, mineFloorId(n));
  }

  private async down(c: Conn, uid: number, err: (t: string) => void): Promise<void> {
    const n = floorOf(c.room);
    if (!this.host.config().on) return err("La mina está cerrada por ahora");
    if (!n) {
      // La entrada: la escalera grande baja al piso 1
      const r = c.room === MINA_ROOM ? this.entryRoom() : null;
      const it = r?.items.find((i) => i.uid === uid);
      if (!it || it.id !== "mn_entrance") return;
      if (!(await this.near(c, it.x, it.y, 2, 2))) return err("Acércate a la entrada de la mina");
      const { m } = await this.mineOf(c.login, c.name);
      settleHp(m, this.host.now(), true);
      if (m.hp < 10) return err("Estás muy lastimado: come algo o descansa un poco antes de bajar");
      return this.go(c, 1);
    }
    const f = this.floor(n);
    const it = this.itemOf(f.room, uid);
    if (!it || (it.id !== "mn_ladder" && it.id !== "mn_hole")) return;
    if (!(await this.near(c, it.x, it.y))) return err("Acércate a la escalera");
    let to = n + 1;
    if (it.id === "mn_hole") to = Math.min(MAX_FLOOR - 1, n + 2 + Math.floor(f.rnd() * 3));
    // Los hoyos no se saltan los cofres del tesoro
    for (let k = n + 1; k < to; k++) if (isTreasureFloor(k) || isBossFloor(k)) to = k;
    await this.go(c, Math.min(MAX_FLOOR, to));
  }

  /**
   * Arena con el jefe vivo: no se puede huir (ni escalera, ni elevador, ni
   * irse a otro cuarto) hasta derrotarlo. La única otra salida es caer en combate.
   */
  bossLock(c: Pick<Conn, "room">): string | null {
    const n = floorOf(c.room);
    if (!n) return null;
    const f = this.floors.get(n);
    if (!f || f.kind !== "arena" || !f.boss || f.boss.dead) return null;
    return "👑 ¡No hay escapatoria! Derrota al jefe para poder salir de la arena";
  }

  private async up(c: Conn, err: (t: string) => void): Promise<void> {
    const n = floorOf(c.room);
    if (!n) return;
    const lock = this.bossLock(c);
    if (lock) return err(lock);
    const f = this.floor(n);
    const it = f.room.items.find((i) => i.id === "mn_up");
    if (!it || !(await this.near(c, it.x, it.y))) return err("Acércate a la escalera de subida");
    await this.leftMine(c.login, c.name);
    await this.host.joinRoom(c, MINA_ROOM);
  }

  private async elevator(c: Conn, to: number, err: (t: string) => void): Promise<void> {
    if (!Number.isInteger(to) || to < 0 || to > MAX_FLOOR) return;
    const n = floorOf(c.room);
    const lock = this.bossLock(c);
    if (lock) return err(lock);
    const room = n ? this.floor(n).room : this.entryRoom();
    const el = room.items.find((i) => i.id === "mn_elevator");
    if (!el) return err("Aquí no hay elevador");
    if (!(await this.near(c, el.x, el.y))) return err("Acércate al elevador");
    const { m } = await this.mineOf(c.login, c.name);
    if (to === 0) {
      await this.leftMine(c.login, c.name);
      return this.host.joinRoom(c, MINA_ROOM);
    }
    if (!isElevatorFloor(to) || to > m.deepest) return err("El elevador solo llega a los pisos que ya alcanzaste (de 5 en 5)");
    if (!this.host.config().on) return err("La mina está cerrada por ahora");
    await this.go(c, to);
  }

  /** ¡No era un cofre! El mímico se revela y muerde a quien lo quiso abrir */
  private async revealMimic(c: Conn, f: Floor, it: Placed): Promise<void> {
    if (!(await this.near(c, it.x, it.y))) return;
    const prize = f.mimics.get(it.uid)!;
    f.mimics.delete(it.uid);
    const now = this.host.now();
    const owner = f.room.owner;
    f.room.items = f.room.items.filter((i) => i.uid !== it.uid);
    const b = tierOf(f.n);
    const md = MON_BY_ID[b === "tierra" ? "mimico" : b === "hielo" ? "mimico_hielo" : "mimico_lava"];
    const lv = monLevel(f.n, f.rnd, 1);
    const hp = monHpAt(md, lv);
    const id = Math.max(0, ...f.mons.map((x) => x.id)) + 1;
    const mo: MonState = { id, k: md.id, lv, hp, max: hp, x: it.x, y: it.y, px: it.x, py: it.y, t0: now, ms: 0, nextAt: now + 700, atkAt: now + 900, loot: prize };
    f.mons.push(mo);
    this.host.toRoom(owner, { t: "mn-items", del: [it.uid], add: [], by: "" });
    this.host.toRoom(owner, { t: "mn-spawn", mimic: true, by: c.login, mons: [{ id, k: mo.k, lv, hp, max: hp, x: mo.x, y: mo.y, px: mo.x, py: mo.y, el: 0, ms: 0 }] });
    // La mordida de sorpresa (no se puede esquivar: para eso es un mímico)
    void this.hurt(f, c.login, Math.round(monDmgAt(md, lv) * 0.7), mo, "mimic");
  }

  /** Abrir un cofre con rareza (cada quien el suyo, una vez) */
  private async rareChest(c: Conn, f: Floor, it: Placed, err: (t: string) => void): Promise<void> {
    const rar = chestRarityOf(it.id);
    if (!rar) return;
    if (!(await this.near(c, it.x, it.y))) return err("Acércate al cofre");
    const who = f.opened.get(it.uid) ?? new Set<string>();
    if (who.has(c.login)) return err("Ya abriste este cofre");
    if (f.sealed.has(it.uid)) return err("🔒 La bóveda está sellada: resuelve el acertijo de esta sala para abrirla");
    // Cerrado con llave: se gasta una y adentro hay algo una rareza mejor
    const locked = f.locked.has(it.uid);
    if (locked) {
      const have = f.keys.get(c.login) ?? 0;
      if (have <= 0) return err("🔒 Este cofre está cerrado con llave. Su llave 🗝️ está escondida en alguna roca de este piso: ¡a picar!");
      f.keys.set(c.login, have - 1);
    }
    who.add(c.login);
    f.opened.set(it.uid, who);
    const i = CHEST_RARITIES.indexOf(rar);
    const prize = locked ? CHEST_RARITIES[Math.min(CHEST_RARITIES.length - 1, i + 1)] : rar;
    this.host.send(c.id, { t: "mn-chest", uid: it.uid, n: f.n, rar: prize, ...(locked ? { key: true, fkeys: f.keys.get(c.login) ?? 0 } : {}) });
    await this.grantChest(c, f, prize, "cofre", locked);
  }

  // ════════════════════ acertijos ════════════════════

  /** Lo que el cliente necesita para dibujar y explicar el acertijo */
  private puzzleView(f: Floor): Record<string, unknown> {
    const pz = f.puzzle!;
    const now = this.host.now();
    return {
      kind: pz.kind,
      prize: pz.prize,
      solved: pz.solved,
      cx: pz.cx,
      cy: pz.cy,
      uids: pz.uids,
      altar: pz.altar ?? null,
      mural: pz.mural ?? null,
      reset: pz.reset ?? null,
      size: pz.size ?? 0,
      link: !!pz.link,
      rev: !!pz.rev,
      burn: pz.burn ?? 0,
      len: pz.seq?.length ?? 0,
      k: pz.pin.length,
      lit: [...(pz.lit ?? new Map()).entries()].filter(([, until]) => pz.solved || until > now).map(([uid, until]) => [uid, pz.solved ? -1 : until - now]),
    };
  }

  /** Cambia el estado de una pieza del acertijo y se lo avisa a todos */
  private pzSwap(f: Floor, p: Placed, by: string): void {
    this.host.toRoom(f.room.owner, { t: "mn-items", del: [p.uid], add: [p], by, pz: true });
  }

  /**
   * Alguien llegó caminando a una casilla de un piso de la mina. Se revisa al
   * terminar el paso (si para ahí): las placas de runas se activan al pisarlas.
   */
  private walkSeq = new Map<string, number>();
  walked(c: Conn, x: number, y: number, ms: number): void {
    const n = floorOf(c.room);
    if (!n) return;
    const f = this.floors.get(n);
    const pz = f?.puzzle;
    if (!f || !pz || pz.solved || pz.kind !== "runas") return;
    const seq = (this.walkSeq.get(c.login) ?? 0) + 1;
    this.walkSeq.set(c.login, seq);
    const i = pz.uids.findIndex((u) => {
      const p = this.itemOf(f.room, u);
      return !!p && p.x === x && p.y === y;
    });
    if (i < 0) return;
    const room = c.room;
    setTimeout(() => {
      // Ya se fue a otro lado, cambió de piso o ya se resolvió
      if (this.walkSeq.get(c.login) !== seq || c.room !== room || pz.solved || this.floors.get(n) !== f) return;
      this.runeStep(f, c, i);
    }, Math.max(0, ms) + 40);
  }

  /** Pisar la runa i: cambia ella y las de junto */
  private runeStep(f: Floor, c: Conn, i: number): void {
    const pz = f.puzzle!;
    const size = pz.size || 3;
    const flip = runeCross(i, size);
    for (const k of flip) {
      const p = this.itemOf(f.room, pz.uids[k]);
      if (!p) continue;
      p.on = !p.on;
      this.pzSwap(f, p, "");
    }
    const on = pz.uids.filter((u) => !!this.itemOf(f.room, u)?.on).length;
    this.host.toRoom(f.room.owner, { t: "mn-puzzle", ev: "step", by: c.login, uid: pz.uids[i], flip: flip.map((k) => pz.uids[k]), on, of: pz.uids.length });
    if (on === pz.uids.length) this.puzzleSolved(f, c);
  }

  /** Tocar algo de la sala del acertijo (palanca, mural, estatua, brasero o la piedra de reinicio) */
  private async puzzleUse(c: Conn, uid: number, err: (t: string) => void): Promise<void> {
    const n = floorOf(c.room);
    if (!n) return;
    const f = this.floor(n);
    const pz = f.puzzle;
    const it = this.itemOf(f.room, uid);
    // Lo que tocó no existe en este piso: su pantalla está vieja, se le manda el piso de nuevo
    if (!pz || !it) return this.resync(c);
    if (!(await this.near(c, it.x, it.y))) return err("Acércate");
    const owner = f.room.owner;
    const k = `pz:${c.login}`;
    const now = this.host.now();
    if (now - (this.lastAt.get(k) ?? 0) < 220) return;
    this.lastAt.set(k, now);
    // El mural enseña el orden de las palancas (solo a quien lo lee)
    if (it.uid === pz.mural) {
      this.host.send(c.id, { t: "mn-puzzle", ev: "show", seq: pz.seq, uids: pz.uids, rev: !!pz.rev });
      return;
    }
    if (pz.solved) return err("Este acertijo ya está resuelto");
    if (pz.kind === "palancas") {
      const i = pz.uids.indexOf(uid);
      if (i < 0 || !pz.seq) return;
      const want = pz.rev ? [...pz.seq].reverse() : pz.seq;
      pz.pin.push(i);
      const ok = want.slice(0, pz.pin.length).every((v, k2) => v === pz.pin[k2]);
      it.on = true;
      this.pzSwap(f, it, c.login);
      if (!ok) {
        // Mal: se bajan todas y se empieza de nuevo
        pz.pin = [];
        this.host.toRoom(owner, { t: "mn-puzzle", ev: "wrong", by: c.login, uid, k: 0, of: want.length });
        setTimeout(() => {
          for (const u of pz.uids) {
            const lv = this.itemOf(f.room, u);
            if (lv && lv.on) {
              lv.on = false;
              this.pzSwap(f, lv, "");
            }
          }
        }, 600);
        return;
      }
      this.host.toRoom(owner, { t: "mn-puzzle", ev: "step", by: c.login, uid, col: i, k: pz.pin.length, of: want.length });
      if (pz.pin.length === want.length) return this.puzzleSolved(f, c);
      // La palanca regresa sola (para poder repetir colores)
      setTimeout(() => {
        const lv = this.itemOf(f.room, uid);
        if (lv && lv.on && !pz.solved) {
          lv.on = false;
          this.pzSwap(f, lv, "");
        }
      }, 650);
      return;
    }
    if (pz.kind === "runas") {
      // La piedra de reinicio regresa las placas a como estaban al principio
      if (uid !== pz.reset || !pz.init) return err("Párate encima de las placas para cambiarlas");
      const flip: number[] = [];
      pz.uids.forEach((u, j) => {
        const p = this.itemOf(f.room, u);
        if (p && !!p.on !== pz.init![j]) {
          p.on = pz.init![j];
          this.pzSwap(f, p, "");
          flip.push(u);
        }
      });
      const on = pz.init.filter(Boolean).length;
      this.host.toRoom(owner, { t: "mn-puzzle", ev: "reset", by: c.login, uid, flip, on, of: pz.uids.length });
      return;
    }
    if (pz.kind === "estatuas") {
      const i = pz.uids.indexOf(uid);
      if (i < 0) return;
      const turned: number[] = [];
      for (const j of statueChain(i, pz.uids.length, !!pz.link)) {
        const p = this.itemOf(f.room, pz.uids[j]);
        if (!p) continue;
        p.r = ((p.r + 1) % 4) as Rot;
        this.pzSwap(f, p, c.login);
        turned.push(p.uid);
      }
      const ok = pz.uids.filter((u) => {
        const p = this.itemOf(f.room, u);
        return !!p && statueOk(p.x, p.y, p.r, pz.cx, pz.cy);
      }).length;
      this.host.toRoom(owner, { t: "mn-puzzle", ev: "step", by: c.login, uid, turned, ok, of: pz.uids.length });
      if (ok === pz.uids.length) this.puzzleSolved(f, c);
      return;
    }
    if (pz.kind === "braseros") {
      if (!pz.uids.includes(uid)) return;
      const burn = pz.burn || 9000;
      const until = now + burn;
      const lit = (pz.lit ??= new Map());
      lit.set(uid, until);
      it.on = true;
      this.pzSwap(f, it, c.login);
      const on = pz.uids.filter((u) => (lit.get(u) ?? 0) > now).length;
      this.host.toRoom(owner, { t: "mn-puzzle", ev: "lit", by: c.login, uid, ms: burn, on, of: pz.uids.length });
      if (on === pz.uids.length) return this.puzzleSolved(f, c);
      setTimeout(() => {
        if (pz.solved || lit.get(uid) !== until || this.floors.get(n) !== f) return;
        lit.delete(uid);
        const p = this.itemOf(f.room, uid);
        if (p && p.on) {
          p.on = false;
          this.pzSwap(f, p, "");
        }
        const left = pz.uids.filter((u) => (lit.get(u) ?? 0) > this.host.now()).length;
        this.host.toRoom(owner, { t: "mn-puzzle", ev: "out", uid, on: left, of: pz.uids.length });
      }, burn);
    }
  }

  /** ¡Resuelto! Sale la escalera o se abre la bóveda */
  private puzzleSolved(f: Floor, c: Conn): void {
    const pz = f.puzzle;
    if (!pz || pz.solved) return;
    pz.solved = true;
    pz.by = c.login;
    const add: Placed[] = [];
    if (pz.altar) {
      const al = this.itemOf(f.room, pz.altar);
      if (al) {
        al.on = true;
        this.pzSwap(f, al, "");
      }
    }
    if (pz.reset) {
      // La piedra de reinicio ya no hace falta: se apaga
      const rs = this.itemOf(f.room, pz.reset);
      if (rs) {
        rs.on = true;
        this.pzSwap(f, rs, "");
      }
    }
    if (pz.prize === "puerta" && f.n < MAX_FLOOR) {
      const [lx, ly] = puzzleSpot(pz);
      const lad: Placed = { uid: f.room.nextUid++, id: "mn_ladder", x: lx, y: ly, r: 0 };
      f.room.items.push(lad);
      add.push(lad);
    }
    if (pz.chest) f.sealed.delete(pz.chest);
    if (add.length) this.host.toRoom(f.room.owner, { t: "mn-items", del: [], add, by: c.login });
    this.host.toRoom(f.room.owner, { t: "mn-puzzle", ev: "solved", by: c.login, name: c.name || c.login, prize: pz.prize, chest: pz.chest ?? null, x: pz.cx, y: pz.cy, kind: pz.kind });
  }

  /** El premio de un cofre (al abrirlo o al matar a un mímico) */
  private async grantChest(c: Conn, f: Floor, rar: ChestRarity, why: "cofre" | "mimico", locked = false): Promise<void> {
    const { p, m } = await this.mineOf(c.login, c.name);
    const luck = m.st?.sue ?? 0;
    const loot = chestLoot(rar, f.n, f.rnd, luck);
    // El mímico paga extra por el susto
    if (why === "mimico") loot.coins = Math.round(loot.coins * 1.5);
    // El cerrado con llave, además, trae más monedas
    if (locked) loot.coins = Math.round(loot.coins * 1.3);
    let coins = Math.round((loot.coins * this.host.config().mult * (currentEvent(this.host.now())?.coins ?? 1)) / 100);
    // Equipo o arma que no tengas (de lo que ya se puede tener a esta altura)
    let text = "";
    if (loot.gearChance && f.rnd() < loot.gearChance) {
      const reach = f.n + (rar === "mitico" ? 40 : rar === "legend" ? 20 : 5);
      const pool = [
        ...WEAPONS.filter((w) => w.price > 0 && w.unlock <= reach && !m.weapons.includes(w.id)).map((w) => ({ k: "w" as const, id: w.id, name: `⚔️ ${w.name}` })),
        ...GEAR.filter((g) => g.price > 0 && g.unlock <= reach && !m.gear.includes(g.id)).map((g) => ({ k: "g" as const, id: g.id, name: `${g.emoji} ${g.name}` })),
      ];
      if (pool.length) {
        const pick = pool[Math.floor(f.rnd() * pool.length)];
        const got = gainEquip(m, pick.id, f.rnd, 1);
        text = qualityName(pick.name, got.q);
      } else coins += Math.round(coins * 0.5);
    }
    const { got, lost } = this.give(m, loot.items);
    m.earned += coins;
    this.host.saveProfile(p.login);
    this.host.pay(p.login, coins, `mina: ${why === "mimico" ? "mímico" : "cofre"} ${CHEST_INFO[rar].name.toLowerCase()} (piso ${f.n})`);
    this.sendMe(c.login, m, { got: { items: got }, chest: { n: f.n, text, coins, rar, mimic: why === "mimico", locked, later: !this.host.online() }, ...(lost.length ? { full: lost } : {}) });
    if (rar === "legend" || rar === "mitico" || rar === "epico") {
      this.host.toRoom(f.room.owner, { t: "toast", ok: true, text: why === "mimico" ? `🎁 ${c.name || c.login} derrotó a un mímico y sacó un cofre ${CHEST_INFO[rar].name.toLowerCase()}` : `🎁 ${c.name || c.login} abrió un cofre ${CHEST_INFO[rar].name.toLowerCase()}` }, c.id);
    }
  }

  private async chest(c: Conn, uid: number, err: (t: string) => void): Promise<void> {
    const n = floorOf(c.room);
    if (!n) return;
    const f = this.floor(n);
    const it = this.itemOf(f.room, uid);
    if (!it || !isChestId(it.id)) return;
    if (f.mimics.has(it.uid)) return this.revealMimic(c, f, it);
    if (it.id !== "mn_chest") return this.rareChest(c, f, it, err);
    if (!isTreasureFloor(n)) return;
    if (!(await this.near(c, it.x, it.y))) return err("Acércate al cofre");
    const { p, m } = await this.mineOf(c.login, c.name);
    if (m.chests.includes(n)) return err("Ya abriste este cofre");
    const prize = CHESTS[n];
    if (!prize) return;
    m.chests.push(n);
    let coins = Math.round((prize.coins * this.host.config().mult) / 100);
    let text = "";
    if (prize.weapon) {
      const w = WEAPON_BY_ID[prize.weapon];
      if (m.weapons.includes(w.id)) coins += Math.round((w.price || 5000) / 2);
      else {
        const got = gainEquip(m, w.id, Math.random, 2);
        text = `⚔️ ${qualityName(w.name, got.q)}`;
      }
    }
    if (prize.gear) {
      const g = GEAR_BY_ID[prize.gear];
      if (m.gear.includes(g.id)) coins += Math.round(g.price / 2);
      else {
        const got = gainEquip(m, g.id, Math.random, 2);
        text = `${g.emoji} ${qualityName(g.name, got.q)}`;
      }
    }
    m.earned += coins;
    this.host.saveProfile(p.login);
    this.host.pay(p.login, coins, `mina: cofre del piso ${n}`);
    this.host.send(c.id, { t: "mn-chest", uid, n });
    this.sendMe(c.login, m, { chest: { n, text, coins, later: !this.host.online() } });
  }

  // ── comer y equiparse ──

  private async eat(c: Conn, id: string, err: (t: string) => void): Promise<void> {
    const { p, m } = await this.mineOf(c.login, c.name);
    const now = this.host.now();
    const fl = this.inFloor(c.login);
    settleHp(m, now, !fl);
    settleSp(m, now, fl);
    const max = maxHp(m);
    const smax = maxSp(m);
    let heal = 0;
    let sta = 0;
    let name = "";
    // ¿Sirve de algo? (lo que cura o devuelve)
    const useless = (h: number, s2: number) => (!h || m.hp >= max) && (!s2 || m.sp >= smax);
    const full = (h: number, s2: number) => (h && s2 ? "Ya tienes la vida y la estamina llenas" : h ? "Ya tienes la vida llena" : "Ya tienes la estamina llena");
    if (id.startsWith("farm:")) {
      // Algo del granero de su granja
      const key = id.slice(5);
      const barn = p.farm?.barn;
      const t = barnThing(key);
      if (!barn || !t || (barn[key] ?? 0) < 1) return err("Ya no tienes eso en tu granero");
      heal = farmHeal(t.sell, t.kind, t.q, t.id);
      if (!heal) return err("Eso no se come");
      sta = farmSta(heal);
      if (useless(heal, sta)) return err(full(heal, sta));
      barn[key]--;
      if (barn[key] <= 0) delete barn[key];
      name = `${t.emoji} ${t.name}`;
    } else {
      const def = ITEM_BY_ID[id];
      if (!def?.heal && !def?.sta) return err("Eso no se come");
      if (useless(def.heal ?? 0, def.sta ?? 0)) return err(full(def.heal ?? 0, def.sta ?? 0));
      if (!this.take(m, id, 1)) return err("Ya no tienes eso");
      heal = def.heal ?? 0;
      sta = def.sta ?? 0;
      name = `${def.emoji} ${def.name}`;
    }
    const before = m.hp;
    const sBefore = m.sp;
    m.hp = Math.min(max, m.hp + heal);
    m.sp = Math.min(smax, m.sp + sta);
    this.host.saveProfile(p.login);
    if (c.room && heal) this.host.toRoom(c.room, { t: "mn-heal", login: c.login, hp: m.hp, max });
    this.sendMe(c.login, m, { ate: { name, heal: m.hp - before, sta: m.sp - sBefore } });
  }

  /** Cuánto tiene de algo del granero (sumando todas las calidades) */
  private barnCount(barn: Record<string, number>, id: string): number {
    let n = 0;
    for (const [k, v] of Object.entries(barn)) if ((k === id || k.startsWith(`${id}:`)) && v > 0) n += v;
    return n;
  }
  /** Taller: junta lo de la mina y de tu granja en pociones, comida y gemas */
  private async craft(c: Conn, id: string, err: (t: string) => void): Promise<void> {
    const r = RECIPE_BY_ID[id];
    if (!r) return err("No conocemos esa receta");
    const { p, m } = await this.mineOf(c.login, c.name);
    const barn = (p.farm?.barn ?? {}) as Record<string, number>;
    for (const [k, n] of Object.entries(r.need)) {
      const have = k.startsWith("granero:") ? this.barnCount(barn, k.slice(8)) : m.bag[k] ?? 0;
      if (have < n) return err("Te faltan ingredientes");
    }
    const gear = r.group === "equipo";
    if (!gear && !bagRoom(m, r.out)) return err("Tu mochila está llena");
    // Equipo que ya tienes en legendaria: no hay nada que ganar
    if (gear && (m.q?.[r.out] ?? 0) >= QUALITY.length - 1 && [...m.weapons, ...m.armors, ...m.gear].includes(r.out)) return err("Ya tienes esa pieza en legendaria");
    for (const [k, n] of Object.entries(r.need)) {
      if (!k.startsWith("granero:")) {
        this.take(m, k, n);
        continue;
      }
      // Del granero se usa primero lo de menor calidad
      let left = n;
      const id2 = k.slice(8);
      const keys = Object.keys(barn)
        .filter((x) => (x === id2 || x.startsWith(`${id2}:`)) && barn[x] > 0)
        .sort((a, b) => (Number(a.split(":")[1]) || 0) - (Number(b.split(":")[1]) || 0));
      for (const x of keys) {
        const u = Math.min(left, barn[x]);
        barn[x] -= u;
        if (barn[x] <= 0) delete barn[x];
        left -= u;
        if (!left) break;
      }
    }
    if (gear) {
      // Sale con rareza al azar (el taller ayuda un poco); si ya la tenías y salió mejor, sube
      const g = GEAR_BY_ID[r.out] ?? ARMOR_BY_ID[r.out];
      const nm = g ? `${g.emoji} ${g.name}` : WEAPON_BY_ID[r.out]?.name ?? r.out;
      const got = gainEquip(m, r.out, Math.random, 1);
      if (!got.isNew && !got.better) this.give(m, { chatarra: 2 + got.q });
      this.host.saveProfile(p.login);
      this.sendMe(c.login, m, {
        toast: got.isNew ? `🔨 Forjaste ${qualityName(nm, got.q)}` : got.better ? `🔨 ¡Tu ${nm} subió a ${QUALITY[got.q].name.toLowerCase()}!` : `🔨 Salió ${qualityName(nm, got.q)}, no mejor que la tuya: se volvió chatarra`,
        ...(got.isNew || got.better ? { equip: { name: qualityName(nm, got.q), q: got.q, isNew: got.isNew, better: got.better } } : {}),
      });
      return;
    }
    m.bag[r.out] = (m.bag[r.out] ?? 0) + r.n;
    this.host.saveProfile(p.login);
    this.sendMe(c.login, m, { toast: `🔨 Hiciste ${r.n > 1 ? `${r.n}× ` : ""}${ITEM_BY_ID[r.out]?.emoji ?? ""} ${ITEM_BY_ID[r.out]?.name ?? r.out}` });
  }

  // ════════════════════ tesoros (mapas y cofres escondidos) ════════════════════

  /**
   * Un cofre escondido (de un lugar secreto, de una cueva o desenterrado): botín de
   * la zona, a veces una gema, una pieza de equipo o otro mapa. «big»: más y mejor.
   * Devuelve lo que salió (texto) y lo que no cupo.
   */
  async treasure(login: string, name: string, zone: string, big: boolean): Promise<{ text: string[]; lost: string[] }> {
    const { p, m } = await this.mineOf(login, name);
    const z = WILD[zone];
    const loot: Record<string, number> = {};
    const pool = (z?.loot ?? ["pelaje", "ambar"]).filter((id) => ITEM_BY_ID[id]);
    for (let k = 0; k < (big ? 4 : 2) + Math.floor(Math.random() * 2); k++) {
      const id = pool[Math.floor(Math.random() * pool.length)];
      if (id) loot[id] = (loot[id] ?? 0) + 1 + Math.floor(Math.random() * 2);
    }
    if (Math.random() < (big ? 0.7 : 0.35)) {
      const gems = Object.keys(GEM_FX).filter((g) => g !== "prisma");
      const g = Math.random() < (big ? 0.12 : 0.04) ? "prisma" : gems[Math.floor(Math.random() * gems.length)];
      loot[g] = (loot[g] ?? 0) + 1;
    }
    if (Math.random() < 0.2) loot.mapa_tesoro = (loot.mapa_tesoro ?? 0) + 1;
    const { got, lost } = this.give(m, loot);
    const text = Object.entries(got).map(([id, n]) => `${n}× ${ITEM_BY_ID[id]?.emoji ?? ""} ${ITEM_BY_ID[id]?.name ?? id}`);
    this.host.saveProfile(p.login);
    if (Math.random() < (big ? 0.35 : 0.15)) {
      const piece = await this.reward(login, name, { equip: big ? 2 : 1 });
      if (piece) text.push(piece);
    } else this.sendMe(login, m);
    return { text, lost };
  }

  /** Leer un mapa del tesoro: marca un lugar de una tierra salvaje (de tu nivel o menos) */
  private async readMap(c: Conn, err: (t: string) => void): Promise<void> {
    const { p, m } = await this.mineOf(c.login, c.name);
    if (m.tmap) return err("Ya tienes un mapa abierto: desentierra ese tesoro primero (o abandónalo)");
    if ((m.bag.mapa_tesoro ?? 0) < 1) return err("No tienes mapas del tesoro");
    const lv = levelOf(m.cxp);
    const zones = Object.keys(WILD).filter((zid) => !CAVE_PARENT[zid] && WORLD_BY_ID[zid] && WILD[zid].lv[0] <= lv + 8);
    const zone = zones[Math.floor(Math.random() * zones.length)] ?? "@bosque";
    const room = (await this.host.zoneRoom?.(zone)) ?? null;
    if (!room) return err("El mapa está borroso: intenta en un momento");
    const cells = this.reachable(room);
    const [sx, sy] = spawnOf(zone);
    const st = STONE_SPAWN[zone];
    const ok = cells.filter(([x, y]) => Math.hypot(x - sx, y - sy) > 8 && (!st || Math.hypot(x - st[0], y - st[1]) > 6));
    if (!ok.length) return err("El mapa está borroso: intenta en un momento");
    const [x, y] = ok[Math.floor(Math.random() * ok.length)];
    // El círculo del mapa no está centrado en el tesoro (hay que buscar)
    const cx = x + Math.round((Math.random() - 0.5) * 6);
    const cy = y + Math.round((Math.random() - 0.5) * 6);
    let near: { name: string; d: number } | null = null;
    for (const poi of POIS) {
      if (poi.zone !== zone) continue;
      const d = Math.hypot(poi.x - x, poi.y - y);
      if (!near || d < near.d) near = { name: poi.name, d };
    }
    const zname = WORLD_BY_ID[zone]?.name ?? zone;
    const hint = near && near.d < 16 ? `${zname}, cerca de «${near.name}»` : `${zname}, lejos de los caminos`;
    this.take(m, "mapa_tesoro", 1);
    m.tmap = { z: zone, x, y, cx, cy, hint };
    this.host.saveProfile(p.login);
    this.sendMe(c.login, m, { toast: `📜 El mapa señala: ${hint}. Ve ahí y busca dentro del círculo (sale en tu minimapa).` });
  }

  /** Casillas a las que se puede llegar caminando desde la entrada (se guarda por cuarto) */
  private reachCache = new WeakMap<Room, Array<[number, number]>>();
  private reachable(room: Room): Array<[number, number]> {
    const hit = this.reachCache.get(room);
    if (hit) return hit;
    const g = gridOf(room);
    const [sx, sy] = spawnOf(room.owner);
    const seen = new Set<string>([K(sx, sy)]);
    const q: Array<[number, number]> = [[sx, sy]];
    const out: Array<[number, number]> = [];
    while (q.length) {
      const [x, y] = q.pop()!;
      out.push([x, y]);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) {
        const nx = x + dx;
        const ny = y + dy;
        const k = K(nx, ny);
        if (nx < 1 || ny < 1 || nx >= g.w - 1 || ny >= g.d - 1 || seen.has(k) || g.blocked.has(k) || !stepOk(g, x, y, nx, ny)) continue;
        seen.add(k);
        q.push([nx, ny]);
      }
    }
    this.reachCache.set(room, out);
    return out;
  }

  /** Cavar: si es el lugar, sale el tesoro; si no, una pista (frío o caliente) */
  private async dig(c: Conn, err: (t: string) => void): Promise<void> {
    const now = this.host.now();
    const lk = `${c.login}:dig`;
    if (now - (this.lastAt.get(lk) ?? 0) < 1200) return;
    this.lastAt.set(lk, now);
    const { p, m } = await this.mineOf(c.login, c.name);
    const tm = m.tmap;
    if (!tm) return err("No tienes un mapa del tesoro abierto (léelo desde tu inventario)");
    if (c.room !== tm.z) return err(`Aquí no es: el mapa señala ${tm.hint}`);
    const w = await this.host.where(c.login, c.room);
    if (!w) return;
    const [[x, y]] = w;
    this.host.toRoom(c.room, { t: "tm-dig", login: c.login, x, y });
    const d = Math.max(Math.abs(x - tm.x), Math.abs(y - tm.y));
    if (d > 1) {
      const txt = d <= 2 ? "🔥 ¡Hirviendo! Está justo al lado" : d <= 4 ? "♨️ Caliente: estás muy cerca" : d <= 8 ? "🌤️ Tibio: no andas lejos" : "❄️ Frío: aquí no es";
      this.sendMe(c.login, m, { toast: txt });
      return;
    }
    m.tmap = null;
    m.tdug = (m.tdug ?? 0) + 1;
    this.host.saveProfile(p.login);
    const lv = WILD[tm.z]?.lv[1] ?? 10;
    const coins = 250 + lv * 25 + Math.floor(Math.random() * (100 + lv * 10));
    this.host.pay(c.login, coins, "tesoro desenterrado");
    const big = Math.random() < 0.2;
    const { text, lost } = await this.treasure(c.login, c.name, tm.z, big);
    this.host.toRoom(c.room, { t: "tm-dug", login: c.login, x: tm.x, y: tm.y, big });
    const { m: m2 } = await this.mineOf(c.login, c.name);
    this.sendMe(c.login, m2, {
      toast: `💎 ¡Desenterraste ${big ? "un gran tesoro" : "un tesoro"}! +${fmt(coins)} Rupias${text.length ? ` · ${text.join(" · ")}` : ""}`,
      ...(lost.length ? { full: lost } : {}),
    });
  }

  private async dropMap(c: Conn): Promise<void> {
    const { p, m } = await this.mineOf(c.login, c.name);
    if (!m.tmap) return;
    m.tmap = null;
    this.host.saveProfile(p.login);
    this.sendMe(c.login, m, { toast: "📜 Tiraste el mapa: ese tesoro se queda enterrado" });
  }

  /** Mejorar la rareza de una pieza (un escalón) con botín de las tierras salvajes y Rupias */
  private async upgradeQuality(c: Conn, id: string, err: (t: string) => void): Promise<void> {
    const { m } = await this.mineOf(c.login, c.name);
    if (![...m.weapons, ...m.armors, ...m.gear].includes(id)) return err("No tienes esa pieza");
    const q = m.q?.[id] ?? 0;
    const cost = UPQ_COST[q];
    if (!cost) return err("Esa pieza ya es legendaria");
    for (const [k, n] of Object.entries(cost.need)) if ((m.bag[k] ?? 0) < n) return err(`Te falta ${ITEM_BY_ID[k]?.name.toLowerCase() ?? k}: se consigue en las tierras salvajes`);
    const av = this.host.available(c.login);
    if (av === null) return err("Tu saldo aún no carga, intenta en un momento");
    if (av < cost.coins) return err(`Necesitas ${fmt(cost.coins)} Rupias`);
    // Lo de la mochila se cobra cuando se confirma el pago (ver «held»)
    this.host.hold(c.login, c.name, cost.coins, `upq:${id}:${q}`);
  }

  /** Engarzar una gema en una pieza de equipo (la que tenía regresa a la mochila) */
  private async socket(c: Conn, id: string, gem: string | null, err: (t: string) => void): Promise<void> {
    const { p, m } = await this.mineOf(c.login, c.name);
    if (![...m.weapons, ...m.armors, ...m.gear].includes(id)) return err("No tienes esa pieza");
    if (gem && !GEM_FX[gem]) return err("Eso no se puede engarzar");
    if (gem && (m.bag[gem] ?? 0) < 1) return err("No tienes esa gema");
    const old = m.gem[id];
    if (old === gem) return;
    if (gem) this.take(m, gem, 1);
    if (old) {
      if (!bagRoom(m, old)) {
        if (gem) m.bag[gem] = (m.bag[gem] ?? 0) + 1;
        return err("Tu mochila está llena: no cabe la gema que estaba puesta");
      }
      m.bag[old] = (m.bag[old] ?? 0) + 1;
    }
    if (gem) m.gem[id] = gem;
    else delete m.gem[id];
    m.hp = Math.min(maxHp(m), m.hp);
    this.host.saveProfile(p.login);
    this.sendMe(c.login, m, { toast: gem ? `${ITEM_BY_ID[gem].emoji} Engarzaste ${ITEM_BY_ID[gem].name.toLowerCase()}` : "Quitaste la gema" });
  }

  /** Poner (o quitar) un consumible en la barra rápida */
  private async setQb(c: Conn, slot: number, id: string | null, err: (t: string) => void): Promise<void> {
    if (!Number.isInteger(slot) || slot < 0 || slot >= QB_SLOTS) return;
    if (id && ITEM_BY_ID[id]?.kind !== "food" && !id.startsWith("farm:")) return err("En la barra rápida solo van comidas y pociones");
    const { p, m } = await this.mineOf(c.login, c.name);
    // (si ya estaba en otro lugar de la barra, se mueve)
    if (id) m.qb = m.qb.map((x) => (x === id ? null : x));
    m.qb[slot] = id;
    this.host.saveProfile(p.login);
    this.sendMe(c.login, m);
  }

  private async equip(c: Conn, slot: string, id: string | null, err: (t: string) => void): Promise<void> {
    const { p, m } = await this.mineOf(c.login, c.name);
    if (slot === "weapon") {
      if (!id || !m.weapons.includes(id)) return err("No tienes esa arma");
      if (!canWield(m.cls, WEAPON_BY_ID[id].type)) return err("Esa arma es de otra clase");
      m.weapon = id;
    } else if (slot === "armor") {
      if (id && !m.armors.includes(id)) return err("No tienes esa armadura");
      if (id && !canWear(m.cls, ARMOR_BY_ID[id])) return err("Tu clase no puede usarla");
      m.armor = id;
      m.hp = Math.min(maxHp(m), m.hp);
    } else if (slot === "boots") {
      if (id && !(m.gear.includes(id) && GEAR_BY_ID[id]?.slot === "boots")) return err("No tienes esas botas");
      m.boots = id;
    } else if (slot === "ring0" || slot === "ring1") {
      const k = slot === "ring0" ? 0 : 1;
      if (id && !(m.gear.includes(id) && GEAR_BY_ID[id]?.slot === "ring")) return err("No tienes ese anillo");
      if (id && m.rings[1 - k] === id) m.rings[1 - k] = null;
      m.rings[k] = id;
      m.hp = Math.min(maxHp(m), m.hp);
    } else return;
    this.host.saveProfile(p.login);
    this.sendMe(c.login, m);
  }

  /** Tirar algo de la mochila (para hacer lugar) */
  private async drop(c: Conn, id: string, err: (t: string) => void, n = NaN): Promise<void> {
    const { p, m } = await this.mineOf(c.login, c.name);
    if (!m.bag[id]) return err("No tienes eso");
    if (this.tradeOf.has(c.login)) return err("Termina el intercambio primero");
    const k = Number.isInteger(n) && n > 0 ? Math.min(n, m.bag[id]) : m.bag[id];
    this.take(m, id, k);
    this.host.saveProfile(p.login);
    this.sendMe(c.login, m);
  }

  // ════════════════════ grupos ════════════════════

  private parties = new Map<number, Party>();
  private partyId = new Map<string, number>();
  private invites = new Map<string, { from: string; at: number }>();
  private nextParty = 1;
  private partyAt = new Map<number, number>();
  /** Desconectados del grupo (desde cuándo): al rato se salen */
  private ptOff = new Map<string, number>();
  private ptLoaded = false;
  /** Los grupos sobreviven a que el servidor se duerma: se guardan y se cargan */
  private async loadParties(): Promise<void> {
    if (this.ptLoaded || !this.host.get) return;
    this.ptLoaded = true;
    const d = await this.host.get<{ next: number; list: Party[] }>("pt");
    if (!d) return;
    this.nextParty = Math.max(this.nextParty, d.next ?? 1);
    for (const pa of d.list ?? []) {
      if (!pa?.members?.length || pa.members.length < 2) continue;
      this.parties.set(pa.id, pa);
      for (const m of pa.members) {
        this.partyId.set(m, pa.id);
        if (!this.connOf(m)) this.ptOff.set(m, this.host.now());
      }
    }
  }
  private saveParties(): void {
    this.host.put?.("pt", { next: this.nextParty, list: [...this.parties.values()] });
  }
  private partyTimer = new Map<number, ReturnType<typeof setTimeout>>();

  private connOf(login: string): Conn | undefined {
    return this.host.conns().find((c) => c.login === login);
  }
  private nameOf(login: string): string {
    return this.connOf(login)?.name || this.profs.get(login)?.name || login;
  }

  private async partyMsg(c: Conn, t: string, msg: Record<string, unknown>, err: (t: string) => void): Promise<void> {
    await this.loadParties();
    const now = this.host.now();
    const lk = `${c.id}:${t}`;
    if (now - (this.lastAt.get(lk) ?? 0) < 300) return;
    this.lastAt.set(lk, now);
    const to = String(msg.to ?? "").toLowerCase();
    const pid = this.partyId.get(c.login);
    const pa = pid ? this.parties.get(pid) : undefined;
    switch (t) {
      case "pt-state":
        if (pa) return this.pushParty(pa, true);
        this.host.send(c.id, { t: "pt", party: null });
        return;
      case "pt-invite": {
        if (!to || to === c.login) return;
        if (!this.connOf(to)) return err("Esa persona no está conectada");
        if (this.partyId.has(to)) return err(`${this.nameOf(to)} ya está en un grupo`);
        if (pa && pa.lead !== c.login) return err("Solo el líder del grupo puede invitar");
        if (pa && pa.members.length >= PARTY_MAX) return err(`El grupo ya está lleno (${PARTY_MAX})`);
        const prev = this.invites.get(to);
        if (prev && prev.from === c.login && now - prev.at < 15_000) return err("Ya le mandaste la invitación");
        this.invites.set(to, { from: c.login, at: now });
        this.host.toLogin(to, { t: "pt-invite", from: c.login, name: c.name || c.login });
        this.host.send(c.id, { t: "toast", ok: true, text: `Invitaste a ${this.nameOf(to)} a tu grupo` });
        return;
      }
      case "pt-answer": {
        const from = String(msg.from ?? "");
        const inv = this.invites.get(c.login);
        if (!inv || inv.from !== from || now - inv.at > 120_000) return err("Esa invitación ya no sirve");
        this.invites.delete(c.login);
        if (msg.ok !== true) {
          this.host.toLogin(from, { t: "toast", ok: false, text: `${c.name || c.login} no aceptó tu invitación` });
          return;
        }
        if (pa) return err("Ya estás en un grupo: sal primero");
        if (!this.connOf(from)) return err("Quien te invitó ya se fue");
        const fid = this.partyId.get(from);
        let g = fid ? this.parties.get(fid) : undefined;
        if (g && g.lead !== from) return err("Esa invitación ya no sirve");
        if (!g) {
          g = { id: this.nextParty++, lead: from, members: [from] };
          this.parties.set(g.id, g);
          this.partyId.set(from, g.id);
        }
        if (g.members.length >= PARTY_MAX) return err("El grupo ya se llenó");
        g.members.push(c.login);
        this.partyId.set(c.login, g.id);
        this.saveParties();
        for (const x of g.members) this.host.toLogin(x, { t: "toast", ok: true, text: x === c.login ? `Te uniste al grupo de ${this.nameOf(g.lead)}` : `${c.name || c.login} se unió al grupo` });
        return this.pushParty(g);
      }
      case "pt-leave":
        return this.leaveParty(c.login, "left");
      case "pt-kick":
        if (!pa || pa.lead !== c.login) return err("Solo el líder puede sacar a alguien");
        if (!pa.members.includes(to) || to === c.login) return;
        return this.leaveParty(to, "kick");
      case "pt-lead":
        if (!pa || pa.lead !== c.login) return err("Solo el líder puede pasar el mando");
        if (!pa.members.includes(to) || to === c.login) return;
        pa.lead = to;
        this.saveParties();
        for (const x of pa.members) this.host.toLogin(x, { t: "toast", ok: true, text: `${this.nameOf(to)} ahora es el líder del grupo` });
        return this.pushParty(pa);
    }
  }

  private leaveParty(login: string, why: "left" | "kick" | "gone"): void {
    const pid = this.partyId.get(login);
    if (!pid) return;
    this.partyId.delete(login);
    const pa = this.parties.get(pid);
    this.host.toLogin(login, { t: "pt", party: null });
    if (!pa) return;
    pa.members = pa.members.filter((x) => x !== login);
    this.ptOff.delete(login);
    if (why === "kick") this.host.toLogin(login, { t: "toast", ok: false, text: "Te sacaron del grupo" });
    if (pa.members.length <= 1) {
      for (const x of pa.members) {
        this.partyId.delete(x);
        this.host.toLogin(x, { t: "pt", party: null });
        this.host.toLogin(x, { t: "toast", ok: false, text: "El grupo se deshizo" });
      }
      this.parties.delete(pid);
      this.partyLast.delete(pid);
      this.saveParties();
      return;
    }
    if (pa.lead === login) pa.lead = pa.members[0];
    this.saveParties();
    const nm = this.nameOf(login);
    for (const x of pa.members) this.host.toLogin(x, { t: "toast", ok: false, text: why === "kick" ? `${nm} salió del grupo` : `${nm} dejó el grupo` });
    void this.pushParty(pa);
  }

  /** Algo del jugador cambió (vida, cuarto…): a su grupo se le avisa en un ratito */
  private partyDirty(login: string): void {
    const pid = this.partyId.get(login);
    if (!pid || this.partyTimer.has(pid)) return;
    const wait = Math.max(0, 700 - (this.host.now() - (this.partyAt.get(pid) ?? 0)));
    this.partyTimer.set(
      pid,
      setTimeout(() => {
        this.partyTimer.delete(pid);
        const pa = this.parties.get(pid);
        if (pa) void this.pushParty(pa);
      }, wait),
    );
  }

  private partyLast = new Map<number, string>();
  private async pushParty(pa: Party, force = false): Promise<void> {
    this.partyAt.set(pa.id, this.host.now());
    const now = this.host.now();
    const members: Array<Record<string, unknown>> = [];
    for (const login of pa.members) {
      const cn = this.connOf(login);
      const { m } = await this.mineOf(login, cn?.name ?? "");
      const fl = this.inFloor(login);
      settleHp(m, now, !fl);
      settleSp(m, now, fl);
      members.push({ login, name: cn?.name || login, hp: m.hp, max: maxHp(m), sp: m.sp, smax: maxSp(m), room: cn?.room ?? null, lv: levelOf(m.cxp), cls: m.cls });
    }
    if (!this.parties.has(pa.id)) return;
    // (si nada cambió, no se manda otra vez)
    const msg = { t: "pt", party: { lead: pa.lead, members } };
    const key = JSON.stringify(msg);
    if (!force && this.partyLast.get(pa.id) === key) return;
    this.partyLast.set(pa.id, key);
    for (const x of pa.members) this.host.toLogin(x, msg);
  }

  /** Los del grupo en el mismo piso se llevan parte de la experiencia */
  private async shareXp(login: string, room: string, xp: number): Promise<void> {
    const pid = this.partyId.get(login);
    const pa = pid ? this.parties.get(pid) : undefined;
    if (!pa) return;
    const share = Math.max(1, Math.round((xp * PARTY_XP_PCT) / 100));
    for (const x of pa.members) {
      if (x === login) continue;
      const cn = this.host.conns().find((k) => k.login === x && k.room === room);
      if (!cn) continue;
      const { p, m } = await this.mineOf(x, cn.name);
      const before = levelOf(m.cxp);
      gainXp(m, share);
      this.host.lazySave(p.login);
      const lv = levelOf(m.cxp);
      this.sendMe(x, m, { got: { items: {}, xp: share, skill: "c", party: true, ...(lv > before ? { level: lv } : {}) } });
    }
  }

  /** Se fue del club (su última conexión): sale del grupo y del intercambio */
  gone(login: string, closing?: string): void {
    if (this.host.conns().some((c) => c.login === login && c.id !== closing)) return;
    this.invites.delete(login);
    this.tradeReq.delete(login);
    const tid = this.tradeOf.get(login);
    const tr = tid ? this.trades.get(tid) : undefined;
    if (tr) this.endTrade(tr, `${this.nameOf(login)} se desconectó: se canceló el intercambio`);
    // Sigue en el grupo un rato (por si se le fue el internet); su marco se ve apagado
    if (this.partyId.has(login)) {
      this.ptOff.set(login, this.host.now());
      this.partyDirty(login);
    }
  }

  /** Cambió de cuarto: su grupo ve dónde está */
  moved(login: string): void {
    void this.loadParties().then(() => {
      this.ptOff.delete(login);
      this.partyDirty(login);
    });
  }

  // ════════════════════ mercado ════════════════════

  private market: { next: number; list: Listing[] } | null = null;
  /** Rupias que cada quien pasó hoy en intercambios */
  private sent = new Map<string, { day: number; n: number }>();
  private sentToday(login: string): number {
    const day = Math.floor(this.host.now() / 86400_000);
    const x = this.sent.get(login);
    return x && x.day === day ? x.n : 0;
  }
  private addSent(login: string, n: number): void {
    const day = Math.floor(this.host.now() / 86400_000);
    this.sent.set(login, { day, n: this.sentToday(login) + n });
  }
  private async mk(): Promise<{ next: number; list: Listing[] }> {
    if (!this.market) this.market = (await this.host.get?.<{ next: number; list: Listing[] }>("mk")) ?? { next: 1, list: [] };
    return this.market;
  }
  private saveMk(): void {
    if (this.market) this.host.put?.("mk", this.market);
  }

  private async marketMsg(c: Conn, t: string, msg: Record<string, unknown>, err: (t: string) => void): Promise<void> {
    const now = this.host.now();
    const lk = `${c.id}:${t}`;
    if (now - (this.lastAt.get(lk) ?? 0) < 300) return;
    this.lastAt.set(lk, now);
    const mk = await this.mk();
    const { p, m } = await this.mineOf(c.login, c.name);
    // Lo suyo que ya venció regresa a su mochila (si cabe)
    let back = 0;
    for (const l of mk.list.filter((x) => x.s === c.login && now - x.at > MARKET_MS)) {
      if (!bagRoom(m, l.item)) continue;
      m.bag[l.item] = (m.bag[l.item] ?? 0) + l.n;
      mk.list = mk.list.filter((x) => x !== l);
      back++;
    }
    if (back) {
      this.saveMk();
      this.host.saveProfile(p.login);
      this.host.send(c.id, { t: "toast", ok: true, text: `🛒 ${back} venta(s) tuya(s) vencieron: regresaron a tu mochila` });
    }
    switch (t) {
      case "mk-get":
        break;
      case "mk-sell": {
        const item = String(msg.item ?? "");
        const n = Math.floor(Number(msg.n));
        const price = Math.floor(Number(msg.price));
        if (!ITEM_BY_ID[item]) return err("Eso no se puede vender aquí");
        if (!(n > 0) || (m.bag[item] ?? 0) < n) return err("No tienes tantos");
        if (!(price >= 1 && price <= 10_000_000)) return err("Pon un precio entre 1 y 10,000,000");
        if (this.host.age && (await this.host.age(c.login)) < NEW_ACCOUNT_MS) return err("Tu cuenta es nueva: podrás vender en el mercado después de tu primer día en el club");
        if (mk.list.filter((x) => x.s === c.login).length >= MARKET_MAX_EACH) return err(`Ya tienes ${MARKET_MAX_EACH} cosas a la venta`);
        if (mk.list.length >= 600) return err("El mercado está lleno: intenta más tarde");
        this.take(m, item, n);
        mk.list.push({ id: mk.next++, s: c.login, sn: c.name || c.login, item, n, price, at: now });
        this.saveMk();
        this.host.saveProfile(p.login);
        this.sendMe(c.login, m);
        this.host.send(c.id, { t: "toast", ok: true, text: `🛒 Pusiste a la venta ${n}× ${ITEM_BY_ID[item].name.toLowerCase()} por ${fmt(price)}` });
        break;
      }
      case "mk-cancel": {
        const id = Number(msg.id);
        const l = mk.list.find((x) => x.id === id && x.s === c.login);
        if (!l) return err("Esa venta ya no está");
        if (!bagRoom(m, l.item)) return err("Tu mochila está llena");
        mk.list = mk.list.filter((x) => x !== l);
        m.bag[l.item] = (m.bag[l.item] ?? 0) + l.n;
        this.saveMk();
        this.host.saveProfile(p.login);
        this.sendMe(c.login, m);
        break;
      }
      case "mk-buy": {
        const id = Number(msg.id);
        const l = mk.list.find((x) => x.id === id);
        if (!l) return err("Alguien más lo compró primero");
        if (l.s === c.login) return err("Es tuyo: cancélalo si lo quieres de vuelta");
        if (now - l.at > MARKET_MS) return err("Esa venta ya venció");
        if (!bagRoom(m, l.item)) return err("Tu mochila está llena");
        if (!this.host.transfer || !this.host.burn) return err("El mercado no está disponible");
        // Se aparta antes de cobrar (que nadie más lo compre a la vez)
        mk.list = mk.list.filter((x) => x !== l);
        const fee = Math.ceil((l.price * MARKET_FEE_PCT) / 100);
        const r = await this.host.transfer(c.login, l.s, l.price - fee);
        if (!r || !r.ok) {
          mk.list.push(l);
          return err(r ? `No te alcanza: cuesta ${fmt(l.price)}` : "El mercado abre cuando el banco del club esté listo");
        }
        const f2 = fee ? await this.host.burn(c.login, fee) : { ok: true };
        if (!f2 || !f2.ok) {
          // No alcanzó para la comisión: se deshace
          await this.host.transfer(l.s, c.login, l.price - fee);
          mk.list.push(l);
          return err(`No te alcanza: cuesta ${fmt(l.price)}`);
        }
        m.bag[l.item] = (m.bag[l.item] ?? 0) + l.n;
        this.saveMk();
        this.host.saveProfile(p.login);
        this.sendMe(c.login, m);
        this.host.send(c.id, { t: "toast", ok: true, text: `🛒 Compraste ${l.n}× ${ITEM_BY_ID[l.item]?.name.toLowerCase()} a ${l.sn}` });
        this.host.toLogin(l.s, { t: "toast", ok: true, text: `🛒 ¡Vendiste ${l.n}× ${ITEM_BY_ID[l.item]?.name.toLowerCase()}! +${fmt(l.price - fee)} (comisión ${MARKET_FEE_PCT}%)` });
        break;
      }
      default:
        return;
    }
    const list = mk.list
      .filter((x) => now - x.at <= MARKET_MS)
      .sort((a, b) => b.at - a.at)
      .slice(0, 300)
      .map((x) => ({ id: x.id, s: x.s, sn: x.sn, item: x.item, n: x.n, price: x.price, at: x.at }));
    const mine = mk.list.filter((x) => x.s === c.login).map((x) => ({ id: x.id, item: x.item, n: x.n, price: x.price, at: x.at, old: now - x.at > MARKET_MS }));
    this.host.send(c.id, { t: "mk", list, mine, fee: MARKET_FEE_PCT, max: MARKET_MAX_EACH, days: MARKET_MS / 86400_000 });
  }

  // ════════════════════ intercambio ════════════════════

  private trades = new Map<number, Trade>();
  private tradeOf = new Map<string, number>();
  private tradeReq = new Map<string, { from: string; at: number }>();
  private nextTrade = 1;

  private sameRoom(a: string, b: string): boolean {
    const ra = this.host.conns().filter((c) => c.login === a).map((c) => c.room);
    return this.host.conns().some((c) => c.login === b && !!c.room && ra.includes(c.room));
  }

  private async tradeMsg(c: Conn, t: string, msg: Record<string, unknown>, err: (t: string) => void): Promise<void> {
    const now = this.host.now();
    const lk = `${c.id}:${t}`;
    if (now - (this.lastAt.get(lk) ?? 0) < 150) return;
    this.lastAt.set(lk, now);
    const tid = this.tradeOf.get(c.login);
    const tr = tid ? this.trades.get(tid) : undefined;
    switch (t) {
      case "tr-ask": {
        const to = String(msg.to ?? "").toLowerCase();
        if (!to || to === c.login) return;
        if (!this.connOf(to)) return err("Esa persona no está conectada");
        if (!this.sameRoom(c.login, to)) return err("Para intercambiar tienen que estar en el mismo lugar");
        if (tr) return err("Ya estás en un intercambio");
        if (this.tradeOf.has(to)) return err(`${this.nameOf(to)} ya está intercambiando con alguien`);
        const prev = this.tradeReq.get(to);
        if (prev && prev.from === c.login && now - prev.at < 15_000) return err("Ya se lo pediste");
        this.tradeReq.set(to, { from: c.login, at: now });
        this.host.toLogin(to, { t: "tr-ask", from: c.login, name: c.name || c.login });
        this.host.send(c.id, { t: "toast", ok: true, text: `Le pediste intercambiar a ${this.nameOf(to)}` });
        return;
      }
      case "tr-answer": {
        const from = String(msg.from ?? "");
        const rq = this.tradeReq.get(c.login);
        if (!rq || rq.from !== from || now - rq.at > 60_000) return err("Esa petición ya no sirve");
        this.tradeReq.delete(c.login);
        if (msg.ok !== true) {
          this.host.toLogin(from, { t: "toast", ok: false, text: `${c.name || c.login} no quiso intercambiar` });
          return;
        }
        if (tr || this.tradeOf.has(from)) return err("Alguno de los dos ya está en otro intercambio");
        if (!this.sameRoom(c.login, from)) return err("Tienen que estar en el mismo lugar");
        const nt: Trade = { id: this.nextTrade++, a: from, b: c.login, offer: { [from]: { items: {}, coins: 0 }, [c.login]: { items: {}, coins: 0 } }, ok: {}, at: now };
        this.trades.set(nt.id, nt);
        this.tradeOf.set(from, nt.id);
        this.tradeOf.set(c.login, nt.id);
        return this.pushTrade(nt);
      }
      case "tr-set": {
        if (!tr) return;
        if (this.host.age && (await this.host.age(c.login)) < NEW_ACCOUNT_MS && (Number(msg.coins) > 0 || Object.keys((msg.items as object) ?? {}).length))
          return err("Tu cuenta es nueva: podrás dar cosas y Rupias a otros después de tu primer día en el club");
        const { m } = await this.mineOf(c.login, c.name);
        const raw = (msg.items && typeof msg.items === "object" ? msg.items : {}) as Record<string, unknown>;
        const items: Record<string, number> = {};
        for (const [id, v] of Object.entries(raw)) {
          const k = Math.min(m.bag[id] ?? 0, Math.max(0, Math.floor(Number(v) || 0)));
          if (ITEM_BY_ID[id] && k > 0) items[id] = k;
          if (Object.keys(items).length >= 12) break;
        }
        let coins = Math.max(0, Math.floor(Number(msg.coins) || 0));
        if (coins) {
          const av = this.host.available(c.login);
          if (av !== null && coins > av) return err(`No tienes tantas: tienes ${fmt(Math.max(0, av))}`);
          const left = TRADE_COINS_DAY - this.sentToday(c.login);
          if (coins > left) return err(`Por seguridad, hoy solo puedes pasar ${fmt(Math.max(0, left))} más en intercambios`);
          coins = Math.min(coins, 10_000_000);
        }
        if (!this.trades.has(tr.id)) return;
        tr.offer[c.login] = { items, coins };
        tr.ok = {};
        tr.at = now;
        return this.pushTrade(tr);
      }
      case "tr-ok": {
        if (!tr) return;
        if (now - tr.at < 1500) return err("Espera un segundo: la oferta acaba de cambiar");
        tr.ok[c.login] = true;
        if (tr.ok[tr.a] && tr.ok[tr.b]) return this.execTrade(tr);
        return this.pushTrade(tr);
      }
      case "tr-cancel":
        if (!tr) return;
        return this.endTrade(tr, `${c.name || c.login} canceló el intercambio`);
    }
  }

  private pushTrade(tr: Trade): void {
    for (const [me, other] of [
      [tr.a, tr.b],
      [tr.b, tr.a],
    ]) {
      this.host.toLogin(me, { t: "tr", trade: { id: tr.id, other, otherName: this.nameOf(other), mine: tr.offer[me], theirs: tr.offer[other], okMe: !!tr.ok[me], okThem: !!tr.ok[other] } });
    }
  }

  private endTrade(tr: Trade, why: string, ok = false): void {
    this.trades.delete(tr.id);
    for (const x of [tr.a, tr.b]) {
      if (this.tradeOf.get(x) === tr.id) this.tradeOf.delete(x);
      this.host.toLogin(x, { t: "tr", trade: null });
      if (why) this.host.toLogin(x, { t: "toast", ok, text: why });
    }
  }

  /** Los dos dijeron «listo»: se cambian las cosas (todo o nada) */
  private async execTrade(tr: Trade): Promise<void> {
    // Fuera de la lista ya: nadie puede cambiar la oferta mientras se hace
    this.trades.delete(tr.id);
    const fail = (why: string) => this.endTrade(tr, why);
    if (!this.sameRoom(tr.a, tr.b)) return fail("Se canceló el intercambio: ya no están en el mismo lugar");
    const A = await this.mineOf(tr.a, this.nameOf(tr.a));
    const B = await this.mineOf(tr.b, this.nameOf(tr.b));
    const oa = tr.offer[tr.a];
    const ob = tr.offer[tr.b];
    /** ¿Tiene lo que ofrece y le cabe lo que recibe? */
    const check = (m: MineProfile, give: Record<string, number>, get: Record<string, number>, who: string): string | null => {
      for (const [id, k] of Object.entries(give)) if ((m.bag[id] ?? 0) < k) return `${who} ya no tiene todo lo que ofreció`;
      const after = { ...m.bag };
      for (const [id, k] of Object.entries(give)) {
        after[id] -= k;
        if (after[id] <= 0) delete after[id];
      }
      for (const id of Object.keys(get)) after[id] = (after[id] ?? 0) + 1;
      if (Object.keys(after).length > bagSlots(m)) return `A ${who} no le cabe todo en la mochila`;
      return null;
    };
    const pre = check(A.m, oa.items, ob.items, this.nameOf(tr.a)) ?? check(B.m, ob.items, oa.items, this.nameOf(tr.b));
    if (pre) return fail(`No se pudo: ${pre}`);
    // Rupias (el banco del club)
    const moved: Array<[string, string, number]> = [];
    const undo = async () => {
      for (const [f, t2, n] of moved.reverse()) await this.host.transfer?.(t2, f, n);
    };
    for (const [f, t2, n] of [
      [tr.a, tr.b, oa.coins],
      [tr.b, tr.a, ob.coins],
    ] as Array<[string, string, number]>) {
      if (!n) continue;
      const r = this.host.transfer ? await this.host.transfer(f, t2, n) : null;
      if (!r || !r.ok) {
        await undo();
        return fail(r ? `No se pudo: a ${this.nameOf(f)} no le alcanzan las ${fmt(n)}` : "Las Rupias no se pueden intercambiar ahorita (el banco del club no está listo)");
      }
      moved.push([f, t2, n]);
      this.addSent(f, n);
    }
    // Las cosas (se revisa otra vez: pudo cambiar algo mientras se movían las Rupias)
    const again = check(A.m, oa.items, ob.items, this.nameOf(tr.a)) ?? check(B.m, ob.items, oa.items, this.nameOf(tr.b));
    if (again) {
      await undo();
      return fail(`No se pudo: ${again}`);
    }
    for (const [id, k] of Object.entries(oa.items)) this.take(A.m, id, k);
    for (const [id, k] of Object.entries(ob.items)) this.take(B.m, id, k);
    for (const [id, k] of Object.entries(oa.items)) B.m.bag[id] = (B.m.bag[id] ?? 0) + k;
    for (const [id, k] of Object.entries(ob.items)) A.m.bag[id] = (A.m.bag[id] ?? 0) + k;
    this.host.saveProfile(tr.a);
    this.host.saveProfile(tr.b);
    this.endTrade(tr, "¡Intercambio hecho!", true);
    this.sendMe(tr.a, A.m);
    this.sendMe(tr.b, B.m);
  }

  // ════════════════════ herrería ════════════════════

  private async sell(c: Conn, raw: unknown, err: (t: string) => void): Promise<void> {
    const { p, m } = await this.mineOf(c.login, c.name);
    const want = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    let total = 0;
    let count = 0;
    for (const [id, v] of Object.entries(want)) {
      const def = ITEM_BY_ID[id];
      const k = Math.min(m.bag[id] ?? 0, Math.max(0, Math.floor(Number(v))));
      if (!def || k <= 0 || def.price <= 0) continue;
      this.take(m, id, k);
      total += def.price * k;
      count += k;
    }
    if (!count) return err("No hay nada que vender");
    total = Math.max(1, Math.round((total * this.host.config().mult) / 100));
    m.earned += total;
    this.host.saveProfile(p.login);
    this.host.pay(p.login, total, `herrería: ${count} cosas de la mina`);
    this.sendMe(c.login, m, { sold: { n: count, total, later: !this.host.online() } });
  }

  private async smelt(c: Conn, bar: string, n: number, err: (t: string) => void): Promise<void> {
    const s = SMELT[bar];
    if (!s || !Number.isInteger(n) || n < 1 || n > 99) return;
    const { p, m } = await this.mineOf(c.login, c.name);
    if ((m.bag[s.ore] ?? 0) < SMELT_ORE * n) return err(`Necesitas ${SMELT_ORE * n} de ${ITEM_BY_ID[s.ore].name.toLowerCase()}`);
    if ((m.bag.carbon ?? 0) < n) return err(`Necesitas ${n} de carbón`);
    if (m.smelt.length >= 6) return err("El horno está lleno: recoge tus barras primero");
    this.take(m, s.ore, SMELT_ORE * n);
    this.take(m, "carbon", n);
    const now = this.host.now();
    const start = Math.max(now, ...m.smelt.map((x) => x.ready));
    m.smelt.push({ bar, n, ready: start + s.ms * n });
    this.host.saveProfile(p.login);
    this.sendMe(c.login, m, { toast: `🔥 Al horno: ${n}× ${ITEM_BY_ID[bar].name.toLowerCase()}` });
  }

  private async collect(c: Conn, err: (t: string) => void): Promise<void> {
    const { p, m } = await this.mineOf(c.login, c.name);
    const now = this.host.now();
    const ready = m.smelt.filter((x) => x.ready <= now);
    if (!ready.length) return err("Todavía no hay barras listas");
    const items: Record<string, number> = {};
    for (const r of ready) items[r.bar] = (items[r.bar] ?? 0) + r.n;
    const { got, lost } = this.give(m, items);
    if (lost.length) return err("Tu mochila está llena: vende o tira algo primero");
    m.smelt = m.smelt.filter((x) => x.ready > now);
    this.host.saveProfile(p.login);
    this.sendMe(c.login, m, { got: { items: got, xp: 0, skill: "m" } });
  }

  private async geodeBuy(c: Conn, id: string, n: number, err: (t: string) => void): Promise<void> {
    if (ITEM_BY_ID[id]?.kind !== "geode" || !Number.isInteger(n) || n < 1 || n > 50) return;
    if (!this.host.online()) return err("La herrería abre cuando el streamer tiene la app abierta");
    const { p, m } = await this.mineOf(c.login, c.name);
    if ((m.bag[id] ?? 0) < n) return err("No tienes tantas");
    const price = GEODE_FEE * n;
    const av = this.host.available(p.login);
    if (av !== null && av < price) return err(`No te alcanza: cuesta ${fmt(price)}`);
    this.host.hold(p.login, p.name, price, `geode:${id}:${n}`);
    this.host.send(c.id, { t: "mn-buying", item: `geode:${id}` });
  }

  /** Precio de algo del gremio o de la herrería (null = no se vende) */
  /** Lo que ofrece Gaspar en el piso n hoy (para esta persona) */
  private merchOffer(m: MineProfile, item: string): MerchOffer | null {
    const [, nn, sl] = item.split(":");
    const n = Number(nn);
    if (!isMerchantFloor(n)) return null;
    const day = Math.floor(this.host.now() / MINE_DAY_MS);
    return merchantStock(n, day, m.cls).find((o) => o.slot === Number(sl)) ?? null;
  }

  private priceFor(m: MineProfile, item: string): { price: number; why?: string } | null {
    const [kind, id] = item.split(":");
    if (kind === "merch") {
      const o = this.merchOffer(m, item);
      if (!o) return null;
      if (o.kind === "weapon" && m.weapons.includes(o.id)) return { price: 0, why: "Ya la tienes" };
      if (o.kind === "armor" && m.armors.includes(o.id)) return { price: 0, why: "Ya la tienes" };
      if (o.kind === "gear" && m.gear.includes(o.id)) return { price: 0, why: "Ya lo tienes" };
      return { price: o.price };
    }
    if (kind === "weapon") {
      const w = WEAPON_BY_ID[id];
      if (!w || !w.price) return null;
      if (m.weapons.includes(id)) return { price: 0, why: "Ya la tienes" };
      if (!canWield(m.cls, w.type)) return { price: 0, why: "Es un arma de otra clase" };
      if (m.deepest < w.unlock) return { price: 0, why: `Se desbloquea al llegar al piso ${w.unlock}` };
      return { price: w.price };
    }
    if (kind === "gear") {
      const g = GEAR_BY_ID[id];
      if (!g) return null;
      if (m.gear.includes(id)) return { price: 0, why: "Ya lo tienes" };
      if (m.deepest < g.unlock) return { price: 0, why: `Se desbloquea al llegar al piso ${g.unlock}` };
      return { price: g.price };
    }
    if (kind === "food") {
      const fd = GUILD_FOOD.find((x) => x.id === id);
      return fd ? { price: fd.price } : null;
    }
    if (kind === "bag") {
      const next = m.bagLv + 1;
      return next < BAG_SLOTS.length ? { price: BAG_PRICES[next] } : { price: 0, why: "Ya tienes la mochila más grande" };
    }
    if (kind === "forge") {
      const w = WEAPON_BY_ID[id];
      if (!w || !m.weapons.includes(id)) return null;
      const lv = (m.wlv[id] ?? 0) + 1;
      if (lv > FORGE_MAX) return { price: 0, why: "Ya está al máximo (+5)" };
      const f = FORGE[lv];
      if ((m.bag[f.bar] ?? 0) < f.n) return { price: 0, why: `Necesitas ${f.n}× ${ITEM_BY_ID[f.bar].name.toLowerCase()}` };
      return { price: f.price };
    }
    if (kind === "stats") {
      return Object.values(m.st).some((v) => v > 0) ? { price: STAT_RESET_PRICE } : { price: 0, why: "No has repartido puntos" };
    }
    if (kind === "class") {
      if (!CLASS_BY_ID[id]) return null;
      if (m.cls === id) return { price: 0, why: "Ya eres de esa clase" };
      return { price: CLASS_CHANGE_PRICE };
    }
    if (kind === "skills") {
      const pr = m.cls ? m.kx[m.cls] : null;
      return pr && (Object.keys(pr.sk).length || pr.spec) ? { price: SKILL_RESET_PRICE } : { price: 0, why: "No has aprendido habilidades" };
    }
    if (kind === "armor") {
      const a = ARMOR_BY_ID[id];
      if (!a) return null;
      if (m.armors.includes(id)) return { price: 0, why: "Ya la tienes" };
      if (!canWear(m.cls, a)) return { price: 0, why: "Tu clase no puede usarla" };
      if (m.deepest < a.unlock) return { price: 0, why: `Se desbloquea al llegar al piso ${a.unlock}` };
      return { price: a.price };
    }
    if (kind === "pick") {
      const next = PICKS[m.pick + 1];
      if (!next) return { price: 0, why: "Ya tienes el mejor pico" };
      if (next.bars && (m.bag[next.bars] ?? 0) < next.nBars) return { price: 0, why: `Necesitas ${next.nBars}× ${ITEM_BY_ID[next.bars].name.toLowerCase()}` };
      return { price: next.price };
    }
    return null;
  }

  private async buy(c: Conn, item: string, err: (t: string) => void): Promise<void> {
    if (!this.host.config().on) return err("La mina está cerrada por ahora");
    if (!this.host.online()) return err("Las tiendas abren cuando el streamer tiene la app abierta");
    const { p, m } = await this.mineOf(c.login, c.name);
    const pr = this.priceFor(m, item);
    if (!pr) return err("Eso no se vende");
    if (!pr.price) return err(pr.why ?? "No se puede");
    if (item.startsWith("food:") && !bagRoom(m, item.slice(5))) return err("Tu mochila está llena");
    if (item.startsWith("merch:")) {
      const n = Number(item.split(":")[1]);
      if (floorOf(c.room) !== n) return err("Gaspar ya no está aquí");
      const gp = this.floor(n).room.items.find((i) => i.id === "mn_merchant");
      if (!gp || !(await this.near(c, gp.x, gp.y, 1, 1, 2))) return err("Acércate a Gaspar");
      const o = this.merchOffer(m, item);
      if (o && (o.kind === "food" || o.kind === "geode") && !bagRoom(m, o.id)) return err("Tu mochila está llena");
    }
    const av = this.host.available(p.login);
    if (av !== null && av < pr.price) return err(`No te alcanza: cuesta ${fmt(pr.price)} y tienes ${fmt(Math.max(0, av))}`);
    this.host.hold(p.login, p.name, pr.price, item);
    this.host.send(c.id, { t: "mn-buying", item });
  }

  /** Reparte un punto de atributo */
  private async addStat(c: Conn, s: string, err: (t: string) => void): Promise<void> {
    if (!STATS.some((x) => x.id === s)) return;
    const { p, m } = await this.mineOf(c.login, c.name);
    if (statPointsFree(m) <= 0) return err("No tienes puntos: sube de nivel picando o peleando");
    const k = s as StatId;
    if (m.st[k] >= STAT_MAX) return err(`Ese atributo ya está al máximo (${STAT_MAX})`);
    m.st[k]++;
    this.host.saveProfile(p.login);
    this.sendMe(c.login, m, { stat: k });
  }

  /** La app cobró (o no) algo de la mina */
  async held(h: Hold, ok: boolean, reason?: string): Promise<void> {
    const { p, m } = await this.mineOf(h.login, h.name);
    if (!ok) {
      this.host.toLogin(h.login, { t: "error", text: `No se pudo comprar: ${reason || "no te alcanzó"}` });
      this.host.toLogin(h.login, { t: "mn-buying", item: null });
      return;
    }
    const refund = (why: string) => {
      this.host.pay(h.login, h.amount, `mina: devolución`);
      text = `${why}: se te devolvió el dinero`;
    };
    let text = "";
    const extra: Record<string, unknown> = {};
    if (h.k.startsWith("geode:")) {
      const [, id, nn] = h.k.split(":");
      const n = Math.min(Number(nn) || 0, m.bag[id] ?? 0);
      if (n <= 0 || GEODE_FEE * Number(nn) !== h.amount) refund("Ya no tenías esas geodas");
      else {
        const out: Array<{ item: string; n: number; isNew?: boolean }> = [];
        const r = () => randomInt(1_000_000) / 1_000_000;
        this.take(m, id, n);
        for (let k = 0; k < n; k++) {
          const g = geodeOpen(id, r);
          const isNew = ITEM_BY_ID[g.item]?.kind === "mineral" && !m.dex[g.item];
          if (ITEM_BY_ID[g.item]?.kind === "mineral") m.dex[g.item] = (m.dex[g.item] ?? 0) + 1;
          const { lost } = this.give(m, { [g.item]: g.n });
          out.push({ ...g, ...(isNew ? { isNew } : {}), ...(lost.length ? { lost: true } : {}) });
        }
        // Lo que no se pudo abrir (se acabaron) se devuelve
        if (n < Number(nn)) this.host.pay(h.login, GEODE_FEE * (Number(nn) - n), "mina: geodas no abiertas");
        extra.geodes = out;
        text = `🔨 Abriste ${n} ${n === 1 ? "geoda" : "geodas"}`;
      }
    } else if (h.k.startsWith("upq:")) {
      // Mejorar la rareza: se revisa otra vez (pudo cambiar mientras se cobraba)
      const [, id, qq] = h.k.split(":");
      const q = Number(qq);
      const cost = UPQ_COST[q];
      const has = [...m.weapons, ...m.armors, ...m.gear].includes(id);
      if (!cost || cost.coins !== h.amount || !has || (m.q?.[id] ?? 0) !== q || Object.entries(cost.need).some(([k, n]) => (m.bag[k] ?? 0) < n)) refund("Ya no se podía mejorar");
      else {
        for (const [k, n] of Object.entries(cost.need)) this.take(m, k, n);
        m.q ??= {};
        m.q[id] = q + 1;
        const g = GEAR_BY_ID[id] ?? ARMOR_BY_ID[id];
        const nm = g ? `${g.emoji} ${g.name}` : WEAPON_BY_ID[id]?.name ?? id;
        text = `✨ ¡${nm} ahora es ${QUALITY[q + 1].name.toLowerCase()}!`;
        extra.equip = { name: qualityName(nm, q + 1), q: q + 1, isNew: false, better: true };
      }
    } else {
      const pr = this.priceFor(m, h.k);
      const [kind, id] = h.k.split(":");
      if (!pr || pr.price !== h.amount) refund("Eso ya no se podía comprar");
      else if (kind === "weapon") {
        const got = gainEquip(m, id, Math.random, 0);
        m.weapon = id;
        text = `⚔️ ¡Nueva arma! ${qualityName(WEAPON_BY_ID[id].name, got.q)}`;
      } else if (kind === "gear") {
        const g = GEAR_BY_ID[id];
        const got = gainEquip(m, id, Math.random, 0);
        if (g.slot === "boots" && !m.boots) m.boots = id;
        if (g.slot === "ring") {
          const free = m.rings.indexOf(null);
          if (free >= 0) m.rings[free] = id;
        }
        text = `${g.emoji} Compraste ${qualityName(g.name, got.q)}`;
      } else if (kind === "food") {
        const { lost } = this.give(m, { [id]: 1 });
        if (lost.length) refund("No cupo en tu mochila");
        else text = `${ITEM_BY_ID[id].emoji} Compraste ${ITEM_BY_ID[id].name}`;
      } else if (kind === "bag") {
        m.bagLv++;
        text = `🎒 ¡Mochila más grande! Ahora caben ${bagSlots(m)} cosas distintas`;
      } else if (kind === "pick") {
        const next = PICKS[m.pick + 1];
        if (!next || (next.bars && !this.take(m, next.bars, next.nBars))) refund("Te faltaban barras");
        else {
          m.pick++;
          text = `⛏️ ¡Tu pico ahora es ${next.name.toLowerCase()}!`;
        }
      } else if (kind === "forge") {
        const lv = (m.wlv[id] ?? 0) + 1;
        const f = FORGE[lv];
        if (!f || !m.weapons.includes(id) || !this.take(m, f.bar, f.n)) refund("Te faltaban barras");
        else {
          m.wlv[id] = lv;
          text = `🔨 ¡${WEAPON_BY_ID[id].name} +${lv}! Pega ${lv * 12}% más fuerte`;
          extra.forged = { id, lv };
        }
      } else if (kind === "stats") {
        m.st = { fue: 0, vit: 0, def: 0, agi: 0, sue: 0, int: 0 };
        text = "🔄 Tus puntos de atributo están libres otra vez";
      } else if (kind === "class") {
        this.setClass(m, id as ClassId);
        text = `${CLASS_BY_ID[id].icon} ¡Ahora eres ${CLASS_BY_ID[id].name.toLowerCase()}!`;
        extra.classUp = id;
      } else if (kind === "skills") {
        const pr = m.cls ? m.kx[m.cls] : null;
        if (pr) {
          pr.sk = {};
          pr.spec = null;
          pr.bar = Array.from({ length: BAR_SLOTS }, () => null);
        }
        text = "🔄 Tus puntos de habilidad están libres otra vez";
      } else if (kind === "merch") {
        const o = this.merchOffer(m, h.k);
        if (!o) refund("Gaspar ya no vende eso");
        else if (o.kind === "food" || o.kind === "geode") {
          const { lost } = this.give(m, { [o.id]: o.n });
          if (lost.length) refund("No cupo en tu mochila");
          else text = `🧳 Gaspar te vendió ${o.n > 1 ? `${o.n}× ` : ""}${ITEM_BY_ID[o.id].emoji} ${ITEM_BY_ID[o.id].name}`;
        } else if (o.kind === "weapon") {
          const got = gainEquip(m, o.id, Math.random, 1);
          if (canWield(m.cls, WEAPON_BY_ID[o.id].type)) m.weapon = o.id;
          text = `🧳 ¡Gaspar te vendió ${qualityName(WEAPON_BY_ID[o.id].name, got.q)}!`;
        } else if (o.kind === "armor") {
          const got = gainEquip(m, o.id, Math.random, 1);
          if (canWear(m.cls, ARMOR_BY_ID[o.id])) m.armor = o.id;
          text = `🧳 Gaspar te vendió ${ARMOR_BY_ID[o.id].emoji} ${qualityName(ARMOR_BY_ID[o.id].name, got.q)}`;
        } else {
          const g = GEAR_BY_ID[o.id];
          const got = gainEquip(m, o.id, Math.random, 1);
          if (g.slot === "boots" && !m.boots) m.boots = o.id;
          if (g.slot === "ring") {
            const free = m.rings.indexOf(null);
            if (free >= 0) m.rings[free] = o.id;
          }
          text = `🧳 Gaspar te vendió ${g.emoji} ${qualityName(g.name, got.q)}`;
        }
      } else if (kind === "armor") {
        const got = gainEquip(m, id, Math.random, 0);
        if (canWear(m.cls, ARMOR_BY_ID[id])) m.armor = id;
        text = `${ARMOR_BY_ID[id].emoji} Compraste ${qualityName(ARMOR_BY_ID[id].name, got.q)}`;
      }
    }
    this.host.saveProfile(p.login);
    this.sendMe(h.login, m, { bought: { item: h.k, text }, ...extra });
  }

  // ════════════════════ gremio ════════════════════

  private async goal(c: Conn, id: string, err: (t: string) => void): Promise<void> {
    const g = GOALS.find((x) => x.id === id);
    if (!g) return;
    const { p, m } = await this.mineOf(c.login, c.name);
    if (m.goals.includes(id)) return err("Ya cobraste esa meta");
    if ((m.kills[g.id] ?? 0) < g.n) return err(`Te faltan ${g.n - (m.kills[g.id] ?? 0)}`);
    m.goals.push(id);
    let coins = Math.round((g.coins * this.host.config().mult) / 100);
    let text = `🏅 ¡Meta cumplida! ${fmt(coins)}`;
    if (g.gear) {
      const gd = GEAR_BY_ID[g.gear];
      if (m.gear.includes(gd.id)) {
        coins += Math.round(gd.price / 2);
        text += ` y ${gd.emoji} ${gd.name}`;
      } else text += ` y ${gd.emoji} ${qualityName(gd.name, gainEquip(m, gd.id, Math.random, 2).q)}`;
    }
    m.earned += coins;
    this.host.saveProfile(p.login);
    this.host.pay(p.login, coins, `gremio: meta de ${g.name.toLowerCase()}`);
    this.sendMe(c.login, m, { toast: text });
  }

  /** La entrada (para buscar el elevador y la escalera grande) */
  private entry: Room | null = null;
  setEntry(r: Room): void {
    this.entry = r;
  }
  private entryRoom(): Room {
    return this.entry!;
  }

  /** La app pagó algo: se manda el estado nuevo si está en la mina */
  async refresh(login: string): Promise<void> {
    if (!this.host.conns().some((c) => c.login === login && isMine(c.room))) return;
    const { m } = await this.mineOf(login, login);
    this.sendMe(login, m);
  }

  static TICK_MS = TICK_MS;
}
