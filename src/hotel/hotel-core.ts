// Servidor del hotel (lógica pura): cuartos en tiempo real, chat, muebles,
// armario y compras. El Durable Object (cloudflare/src/hotel.ts) solo conecta
// los WebSockets y guarda; esto se puede probar sin Cloudflare.
//
// El dinero (la divisa del canal) vive en el banco del club (bank.ts): compras,
// apuestas y pagos se cobran al momento, con la app del streamer abierta o no.
// La app es solo para ajustes y administración, y sube los cambios de saldo de
// los juegos del stream. (Antes de subir los saldos por primera vez, el club
// funciona como antes: la app conectada como «host» cobra lo pendiente.)

import { ARCADE_BY_ID, addScore as addArcadeScore, type ArcadeScore } from "./arcade";
import { EMOTE_BY_KIND, EMOTE_LIST, EXPRESSIONS, EMPTY_CUSTOM, ITEM_BY_ID, TRIM_BY_ID, isHex, applyCustom, cleanCustom, forSale, priceOf, type CatalogOverrides, type CustomCatalog } from "./catalog";
import { toZ, toShift, SHIFT_RE,
  DEFAULT_LOOK,
  DOOR,
  doorOf,
  STEP_MS,
  censor,
  cleanLook,
  cleanSay,
  footprint,
  dirTo,
  findPath,
  straightPath,
  furniDef,
  gridOf,
  stepOk,
  isFree,
  toRot,
  newRoom,
  placeError,
  placedCounts,
  roomSize,
  type Look,
  type Room,
  type Rot, exitAt, relinkExits, rotSize, shiftDoors, type Exit, type Placed, MAX_LEVEL, RAMP_DIRS, STAIR_IDS, STAIR_STYLES } from "./model";
import { CASINO_DEFAULTS, CASINO_ROOM, Casino, cleanCasinoConfig, emptyCasino, type CasinoConfig, type CasinoState } from "./casino";
import { BJ_STOOLS, EXTRA_TILES, MAGIC_V, ZONES, ZONE_REV, ZONE_CAP, ZONE_LIST, applyTerrain, applyTiles, mergeMagic, isZone, terrainChanged, terrainOf, tilesDiff, zoneFitError, zoneLocked, zonePinned, zoneRoom, type ZoneLayout } from "./zones";
import { NPCS, npcTakes } from "./npcs";
import { ALL_TITLES, TITLE_BY_ID, titlesOf } from "./titles";
import { SocialDesk, guildLevel } from "./social";
import { currentEvent } from "./events";
import { WorldBoss } from "./world-boss";
import { notFoundHtml, profileHtml, rankingHtml } from "./public-page";
import { CLASS_BY_ID } from "./classes";
import { QUEST_BY_ID, WEEK_BONUS, WEEK_BY_ID, dailyQuests, questDay, questGoal, questPay, questText, questWeek, streakBonus, weeklyQuests, type QuestEvent, type QuestState, type StreakState, type WeekState } from "./quests";
import { initWorld, POIS, POI_BY_ID, TOWN_ZONES, poisOf, WB_ARENAS, BARRIO, LOTS_PER_STREET, PLAZA, STONE_SPAWN, VALLE, WORLD_BY_ID, isWorldZone, lotSpot, spawnOf, street, streetId, streetOf, worldZoneOf, type Resident } from "./world";
import { FISH_DEFAULTS, FishingDesk, cleanFishConfig, type FishConfig, type FishConnState, type FishTop } from "./fishing-server";
import { MUELLE_ROOM, type FishProfile } from "./fishing";
import { FARM_DEFAULTS, FarmDesk, cleanFarmConfig, farmPlaced, type FarmConfig } from "./farm-server";
import type { FestState } from "./farm-extra";
import { MINE_DEFAULTS, MineDesk, cleanMineConfig, type MineConfig } from "./mine-server";
import { MINA_ROOM, MINE_STEP_MS, MON_BY_ID, floorOf, isMine as inMine, isMineFloor, isWild, WILD, levelOf as mineLevel, type MineProfile } from "./mining";
import { KARAOKE_ROOM, emptyKaraoke, type KaraokeState } from "./karaoke";
import { KaraokeDesk } from "./karaoke-server";
import { VoiceDesk } from "./voice-server";
import { ACT_RANK, ACT_TARGET, MOD_LOG_MAX, ROLE_NAME, emptyMod, fmtMins, rankOf, type ClubRules, type ModAct, type ModState, type ModView, type StaffRole } from "./moderation";
import { FIXED_UID, farmId, farmOwner, greenhouseId, isFarm, isGreenhouse, levelOf, type FarmProfile } from "./farming";
import { Bank, type BankMeta } from "./bank";

export interface HConn {
  id: string;
  /** host = la app (ajustes y administración) · bank = la app subiendo cambios de saldo · player = jugador */
  role: "host" | "player" | "bank";
  login: string;
  name: string;
  /** Cuarto en el que está (dueño del cuarto) */
  room?: string | null;
  /** Última casilla conocida (por si el servidor se duerme) */
  x?: number;
  y?: number;
  /** Pescando en el muelle (lanzado o peleando con un pez) */
  fs?: FishConnState;
  /** En el chat de voz del karaoke (y si tiene el micrófono apagado) */
  vc?: { mute: boolean };
}

export interface Profile {
  login: string;
  name: string;
  look: Look;
  /** Lo comprado: id → cantidad */
  owned: Record<string, number>;
  /** Último saldo que dijo la app (null = no se sabe) */
  balance: number | null;
  balanceAt: number;
  createdAt: number;
  /** Día (AAAA-MM-DD, hora de México) de la última recompensa diaria */
  lastDaily?: string;
  /** Pesca: equipo, carnada, cubeta y colección */
  fish?: FishProfile;
  /** Granja: terrenos, cultivos, herramientas y granero */
  farm?: FarmProfile;
  /** Mina: vida, equipo, mochila y lo que llevas */
  mine?: MineProfile & { cur?: number };
  /** Misiones del día (Capitana Ilse, en Zedria) */
  q?: QuestState;
  /** Misiones de la semana y racha de diarias */
  qw?: WeekState;
  qs?: StreakState;
  /** Título que luce bajo el nombre y los especiales que ya ganó */
  title?: string | null;
  titlesX?: string[];
  /** No mostrar su perfil en la página pública */
  hidePublic?: boolean;
  /** Tutorial: en qué paso va y cuánto lleva de ese paso */
  tut?: { i: number; n: number; skip?: boolean };
  /** Quién lo invitó (y si ya se pagó el premio) y a cuántos invitó él */
  ref?: string;
  refPaid?: boolean;
  refN?: number;
  /** Mascota que lo sigue y las que tiene */
  pet?: string | null;
  pets?: string[];
  /** Amigos, solicitudes de amistad que le llegaron y su gremio */
  friends?: string[];
  freq?: string[];
  guild?: string | null;
  /** Exploración: zonas que ya pisó (su piedra de viaje está activa) y lugares que descubrió */
  zv?: string[];
  disc?: string[];
}

export interface Order {
  id: number;
  login: string;
  name: string;
  item: string;
  /** Lo que se cobra (en la recompensa diaria: lo que se le DA) */
  price: number;
  at: number;
  /** buy = compra normal · gift = regalo para `to` · daily = recompensa diaria */
  kind?: "buy" | "gift" | "daily";
  to?: string;
  toName?: string;
}

/** «Pedido» especial de la recompensa diaria */
export const DAILY_ITEM = "__daily";

/** Temporada (un mes): puntos de cada quien */
interface Season {
  key: string;
  scores: Record<string, { n: number; name: string }>;
}
/** Puntos de temporada por cada cosa que haces */
const SEASON_PTS: Partial<Record<QuestEvent, number>> = { kill: 1, hunt: 1, floor: 3, chest: 5, puzzle: 8, boss: 40, fish: 3, harvest: 1, explore: 2 };
/** Premios al cerrar la temporada (lugar 1, 2–3, 4–10) */
const SEASON_PRIZE = [30000, 15000, 15000, 5000, 5000, 5000, 5000, 5000, 5000, 5000];
/** «2026-11» (hora de la Ciudad de México) */
const seasonKey = (now: number): string => {
  const d = new Date(now - 6 * 3600_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const seasonName = (key: string): string => {
  const [y, m] = key.split("-").map(Number);
  return `${MONTHS[(m || 1) - 1]} ${y}`;
};

export interface HotelMeta {
  /** Última temporada cerrada (ya se dieron sus premios) y el salón de la fama */
  seasonDone?: string;
  seasonHall?: Array<{ key: string; top: Array<{ login: string; name: string; n: number }> }>;
  seq: number;
  orders: Order[];
  overrides: CatalogOverrides;
  platform: string | null;
  currency: string;
  /** Índice de cuartos para el navegador */
  rooms: Record<string, { name: string; ownerName: string; at: number; locked: boolean; likes?: number }>;
  /** Mundo abierto: la casa de cada jugador en el Barrio de los Hogares (en orden de llegada) */
  lots?: Array<{ login: string; name: string }>;
  /** Silenciados por el streamer o sus mods: login → hasta cuándo */
  mutes?: Record<string, number>;
  /** Recompensa diaria (0 = apagada); la pone la app */
  daily?: number;
  /** Pedidos cancelados hace poco (por si la app los cobró justo antes) */
  canceled?: Order[];
  /** Arte y cosas nuevas del streamer */
  custom?: CustomCatalog;
  /** Casino: rondas en curso, apuestas por confirmar y pagos por hacer */
  casino?: CasinoState;
  /** Límites del casino (los pone la app) */
  casCfg?: CasinoConfig;
  /** Pesca: si está abierta y el ajuste de precios (los pone la app) */
  fishCfg?: FishConfig;
  /** Las mejores piezas del día */
  fishTop?: FishTop;
  /** Granja: si está abierta y el ajuste de precios (los pone la app) */
  farmCfg?: FarmConfig;
  /** El festival de la granja de esta temporada */
  farmFest?: FestState;
  /** Mina: si está abierta y el ajuste de precios (los pone la app) */
  mineCfg?: MineConfig;
  /** Cuándo se derrotó al jefe de cada piso de la mina (piso → hora) */
  mineBoss?: Record<string, number>;
  /** Granjas que se pueden visitar (login → resumen) */
  farms?: Record<string, { name: string; plots: number; level: number; animals: number; crops: number; at: number }>;
  /** Ya se buscaron las granjas que existían antes de la lista */
  farmsScanned?: boolean;
  /** Maquinitas: los récords de todos (por juego) y el mejor de cada quien */
  arcade?: Record<string, ArcadeScore[]>;
  arcadeBest?: Record<string, Record<string, number>>;
  /** Karaoke: lo que suena, la cola y las últimas */
  karaoke?: KaraokeState;
  /** Moderación: equipo, sanciones y reglas para todos */
  mod?: ModState;
  /** Zonas comunes que acomodaron los administradores (casino, muelle, mina, karaoke) */
  zones?: Record<string, ZoneLayout>;
}

export interface Store {
  get<T>(key: string): Promise<T | undefined>;
  /** Todo lo guardado que empieza así (para armar listas la primera vez) */
  list?<T>(prefix: string): Promise<Map<string, T>>;
}

export interface HotelIO {
  now(): number;
  send(connId: string, msg: unknown): void;
  conns(): HConn[];
  /** Guarda los datos de la conexión (cuarto y casilla) */
  setConn(c: HConn): void;
  close(connId: string, code: number, reason: string): void;
  store: Store;
}

interface Av {
  login: string;
  name: string;
  /** Título que luce (texto) y etiqueta de su gremio */
  title?: string;
  guild?: string;
  /** Mascota que lo sigue */
  pet?: string;
  look: Look;
  x: number;
  y: number;
  dir: number;
  path: Array<[number, number]>;
  t0: number;
  /** Dirección del asiento si al llegar se sienta (-1 = no) */
  sit: number;
  /** ms por casilla (en la mina se camina más rápido) */
  step: number;
  /** Gesto (bailar, reír, sentarse en el piso) y cuándo empezó */
  emote?: string;
  emoteAt?: number;
}

const EMOTES = new Set([...EMOTE_LIST.map((e) => e.kind), ...EXPRESSIONS.map((e) => `x_${e.id}`)]);
/** Gente máxima en un cuarto (el dueño siempre puede entrar) */
export const ROOM_CAP = 30;
const KICK_MS = 10 * 60_000;
/** Día en México (UTC−6) */
const dayKey = (now: number) => new Date(now - 6 * 3600_000).toISOString().slice(0, 10);
const LOGIN = /^[a-z0-9_]{2,25}$/;
/** Tutorial: pasos (qué cuenta y cuántas veces), con su premio */
type TutEv = "qb" | "mine" | "ore" | "kill" | "eat" | "farm" | "plant" | "fish" | "claim" | "social";
const TUTORIAL: Array<{ ev: TutEv; goal: number; text: string; hint: string }> = [
  { ev: "qb", goal: 1, text: "Pon algo en tu barra rápida", hint: "Abre el inventario (I), toca el pan y elige una tecla (Z X V N)." },
  { ev: "mine", goal: 1, text: "Entra a la mina", hint: "Usa la piedra de teletransporte o busca la entrada de la mina en el mapa (M)." },
  { ev: "ore", goal: 5, text: "Rompe 5 rocas", hint: "Acércate a una roca y pícala (clic o espacio)." },
  { ev: "kill", goal: 3, text: "Derrota 3 monstruos", hint: "Baja a los pisos de la mina y pelea (espacio o clic)." },
  { ev: "eat", goal: 1, text: "Come algo para recuperar vida o estamina", hint: "Usa tu barra rápida (Z) o el inventario (I)." },
  { ev: "farm", goal: 1, text: "Visita tu granja", hint: "Piedra de teletransporte → «Tu granja»." },
  { ev: "plant", goal: 1, text: "Siembra una semilla", hint: "Compra semillas en el puesto de la granja y siembra en tierra arada." },
  { ev: "fish", goal: 1, text: "Pesca un pez en el muelle", hint: "Ve al muelle de Zedria y lanza la caña." },
  { ev: "claim", goal: 1, text: "Cobra una misión con la Capitana Ilse", hint: "Abre tus misiones (L) y cóbrala junto a la fuente de Zedria." },
  { ev: "social", goal: 1, text: "Agrega un amigo o únete a un gremio", hint: "Abre Amigos y gremio (U)." },
];
const TUT_STEP_PAY = 150;
const TUT_DONE_PAY = 1500;
/** Invitar: lo que gana cada uno cuando el invitado termina el tutorial */
const REF_PAY = 2000;
const REF_DAYS = 3;
/** Mascotas que te siguen por el club (se compran con Rupias) */
const PETS = [
  { id: "gallina", name: "Pollita", price: 1500 },
  { id: "pato", name: "Patito", price: 1500 },
  { id: "gato", name: "Michi", price: 3000 },
  { id: "perro", name: "Firulais", price: 3000 },
  { id: "oveja", name: "Borreguita", price: 4500 },
  { id: "cabra", name: "Chivito", price: 4500 },
];

const MAX_PENDING = 5;
const SAY_GAP_MS = 700;
const MOVE_GAP_MS = 70;
/** Corriendo, cada paso dura esto del normal */
const RUN_FACTOR = 0.58;
/** Voltereta: cada casilla del salto y cada cuánto se puede */
const ROLL_STEP_MS = 115;
const ROLL_GAP_MS = 520;

export class HotelCore {
  meta: HotelMeta = { seq: 0, orders: [], overrides: {}, platform: null, currency: "Rupias", rooms: {} };
  private profiles = new Map<string, Profile>();
  private rooms = new Map<string, Room | null>();
  /** Gente en cada cuarto (en memoria) */
  private live = new Map<string, Map<string, Av>>();
  private lastSay = new Map<string, number>();
  /** Último mensaje de cada quien (modo lento y enfriamiento) */
  private lastChat = new Map<string, number>();
  private lastMove = new Map<string, number>();
  private lastUse = new Map<string, number>();
  /** Sacados de un cuarto: «dueño:login» → hasta cuándo no pueden volver */
  private kicked = new Map<string, number>();
  readonly dirtyProfiles = new Set<string>();
  readonly dirtyRooms = new Set<string>();
  metaDirty = false;
  casino: Casino;
  /** Los saldos (ver bank.ts) */
  bank: Bank;
  fishing: FishingDesk;
  farming: FarmDesk;
  mining: MineDesk;
  social: SocialDesk;
  wboss: WorldBoss;
  /** Otras llaves que guardar (gremios, mercado, grupos, temporadas…): llave → valor */
  readonly dirtyKeys = new Map<string, unknown>();
  karaoke: KaraokeDesk;
  voice: VoiceDesk;
  /** Perfiles que cambiaron poquito (vida en la mina): se guardan de vez en cuando */
  readonly lazyDirty = new Set<string>();

  constructor(private io: HotelIO) {
    initWorld();
    this.bank = new Bank(io.store);
    // Misiones: lo que pasa en la mina, la pesca y la granja se «escucha» en los
    // mensajes que se mandan (así no hay que tocar cada juego)
    const send0 = io.send.bind(io);
    io.send = (id: string, msg: unknown) => {
      send0(id, msg);
      this.observe(id, msg);
    };
    this.casino = this.makeCasino();
    this.farming = new FarmDesk({
      now: () => this.io.now(),
      online: () => this.moneyOnline(),
      owed: (login) => this.casino.owedTo(login),
      config: () => this.meta.farmCfg ?? FARM_DEFAULTS,
      profile: (login, name) => this.profile(login, name),
      existing: async (login) => this.profiles.get(login) ?? (LOGIN.test(login) ? ((await this.io.store.get<Profile>(`p:${login}`)) ? this.profile(login, "") : null) : null),
      saveProfile: (login) => this.dirtyProfiles.add(login),
      send: (id, msg) => this.io.send(id, msg),
      toLogin: (login, msg) => this.toLogin(login, msg),
      toRoom: (room, msg, except) => this.toRoom(room, msg, except),
      available: (login) => this.availableOf(login),
      hold: (login, name, amount, k) => {
        this.casino.holdFor(login, name, amount, "fm", k);
        this.metaDirty = true;
      },
      pay: (login, amount, why) => {
        this.casino.payTo(login, amount, why);
        this.metaDirty = true;
      },
      setRoom: (owner, room) => {
        this.rooms.set(owner, room);
      },
      placedInRoom: async (login) => {
        const r = await this.room(login);
        return r ? placedCounts(r) : {};
      },
      where: async (login, room) => {
        const a = (await this.liveRoom(room)).get(login);
        if (!a) return null;
        // Donde va pasando ahora y a donde llega (cuenta la más cercana)
        const end = a.path.length ? a.path[a.path.length - 1] : [a.x, a.y];
        const [cx, cy] = this.posOf(a);
        return [
          [cx, cy],
          [end[0], end[1]],
        ];
      },
      peopleOn: async (room, tiles) => {
        const set = new Set(tiles.map(([a, b]) => `${a},${b}`));
        for (const a of (await this.liveRoom(room)).values()) {
          const end = a.path.length ? a.path[a.path.length - 1] : [a.x, a.y];
          if (set.has(`${end[0]},${end[1]}`)) return "Hay alguien parado ahí";
        }
        return "";
      },
      indexFarm: (login, info) => {
        const farms = (this.meta.farms ??= {});
        const old = farms[login];
        const now = this.io.now();
        // Solo se guarda si cambió algo que se ve en la lista (o cada hora, para «activa»)
        if (old && old.name === info.name && old.plots === info.plots && old.level === info.level && old.animals === info.animals && Math.abs(old.crops - info.crops) < 10 && now - old.at < 3_600_000) return;
        farms[login] = { ...info, at: now };
        this.metaDirty = true;
      },
      stamina: (login, name) => this.mining.stamina(login, name),
      tire: (login, name, cost) => this.mining.tire(login, name, cost),
      fest: () => this.meta.farmFest,
      setFest: (f) => {
        this.meta.farmFest = f;
        this.metaDirty = true;
      },
    });
    this.fishing = new FishingDesk({
      now: () => this.io.now(),
      online: () => this.moneyOnline(),
      owed: (login) => this.casino.owedTo(login),
      config: () => this.meta.fishCfg ?? FISH_DEFAULTS,
      profile: (login, name) => this.profile(login, name),
      saveProfile: (login) => this.dirtyProfiles.add(login),
      setConn: (c) => this.io.setConn(c as HConn),
      send: (id, msg) => this.io.send(id, msg),
      toLogin: (login, msg) => this.toLogin(login, msg),
      toRoom: (room, msg, except) => this.toRoom(room, msg, except),
      available: (login) => this.availableOf(login),
      hold: (login, name, amount, k) => {
        this.casino.holdFor(login, name, amount, "fs", k);
        this.metaDirty = true;
      },
      pay: (login, amount, why) => {
        this.casino.payTo(login, amount, why);
        this.metaDirty = true;
      },
      top: () => this.meta.fishTop,
      setTop: (t) => {
        this.meta.fishTop = t;
        this.metaDirty = true;
      },
      dayKey: (now) => dayKey(now),
    });
    this.fishing.setConns(() => this.io.conns().filter((x) => x.role === "player") as HConn[]);
    this.wboss = new WorldBoss(
      {
        now: () => this.io.now(),
        conns: () => this.io.conns().filter((x) => x.role === "player"),
        send: (id, msg) => this.io.send(id, msg),
        toAll: (msg) => {
          for (const c of this.io.conns()) if (c.role === "player") this.io.send(c.id, msg);
        },
        toRoom: (room, msg) => this.toRoom(room, msg),
        where: async (login, room) => {
          const a = this.live.get(room)?.get(login);
          return a ? this.posOf(a) : null;
        },
        hit: (login, name) => this.mining.worldHit(login, name),
        hurt: (login, name, dmg) => this.mining.worldHurt(login, name, dmg),
        reward: async (login, name, coins, piece) => {
          this.casino.payTo(login, coins, "jefe de mundo");
          const p = await this.profile(login, name);
          this.grantTitle(p, "mundial");
          void this.seasonAdd(login, name, 30);
          void this.social.addGuildXp(p, 20);
          return piece ? await this.mining.reward(login, name, { equip: 2 }) : "";
        },
      },
      WB_ARENAS,
    );
    this.social = new SocialDesk({
      now: () => this.io.now(),
      conns: () => this.io.conns().filter((x) => x.role === "player"),
      profile: (login, name) => this.profile(login, name),
      existing: async (login) => this.profiles.get(login) ?? (LOGIN.test(login) ? ((await this.io.store.get<Profile>(`p:${login}`)) ? this.profile(login, "") : null) : null),
      saveProfile: (login) => this.dirtyProfiles.add(login),
      send: (id, msg) => this.io.send(id, msg),
      toLogin: (login, msg) => this.toLogin(login, msg),
      get: async <T,>(key: string) => (this.dirtyKeys.has(key) ? (this.dirtyKeys.get(key) as T) : await this.io.store.get<T>(key)),
      put: (key, v) => this.dirtyKeys.set(key, v),
      debit: async (login, amount) => {
        if (!this.bank.ready) return null;
        const r = await this.bank.debit(login, amount);
        if (r.ok) {
          this.metaDirty = true;
          await this.tellBalances([login]);
          this.pushBank();
        }
        return { ok: r.ok, reason: r.reason };
      },
      roomName: (owner) => this.placeName(owner),
      grantTitle: async (login, id) => this.grantTitle(await this.profile(login, ""), id),
      setGuildTag: async (login, tag) => {
        for (const c of this.io.conns()) {
          if (c.login !== login || !c.room) continue;
          const a = (await this.liveRoom(c.room)).get(login);
          if (a) a.guild = tag ?? undefined;
          this.toRoom(c.room, { t: "av-guild", login, guild: tag });
        }
      },
      clean: (text) => censor(cleanSay(text)),
      muted: (login) => this.mutedUntil(login),
    });
    this.mining = new MineDesk({
      now: () => this.io.now(),
      online: () => this.moneyOnline(),
      owed: (login) => this.casino.owedTo(login),
      config: () => this.meta.mineCfg ?? MINE_DEFAULTS,
      bossKills: () => this.meta.mineBoss ?? {},
      get: async <T,>(key: string) => (this.dirtyKeys.has(key) ? (this.dirtyKeys.get(key) as T) : await this.io.store.get<T>(key)),
      put: (key, v) => this.dirtyKeys.set(key, v),
      burn: async (login, amount) => {
        if (!this.bank.ready) return null;
        const r = await this.bank.debit(login, amount);
        if (r.ok) {
          this.metaDirty = true;
          await this.tellBalances([login]);
          this.pushBank();
        }
        return { ok: r.ok, reason: r.reason };
      },
      age: async (login) => this.io.now() - ((await this.profile(login, "")).createdAt || this.io.now()),
      transfer: async (from, to, amount) => {
        if (!this.bank.ready) return null;
        const r = await this.bank.debit(from, amount);
        if (!r.ok) return { ok: false, reason: r.reason };
        await this.bank.credit(to, amount);
        this.metaDirty = true;
        await this.tellBalances([from, to]);
        this.pushBank();
        return { ok: true };
      },
      setBossKill: (n, at) => {
        // solo se guardan las de la última hora (las viejas ya no importan)
        const keep: Record<string, number> = {};
        for (const [k, v] of Object.entries(this.meta.mineBoss ?? {})) if (at - v < 3_600_000) keep[k] = v;
        keep[String(n)] = at;
        this.meta.mineBoss = keep;
        this.metaDirty = true;
      },
      profile: (login, name) => this.profile(login, name),
      saveProfile: (login) => this.dirtyProfiles.add(login),
      lazySave: (login) => this.lazyDirty.add(login),
      send: (id, msg) => this.io.send(id, msg),
      toLogin: (login, msg) => this.toLogin(login, msg),
      toRoom: (room, msg, except) => this.toRoom(room, msg, except),
      available: (login) => this.availableOf(login),
      hold: (login, name, amount, k) => {
        this.casino.holdFor(login, name, amount, "mn", k);
        this.metaDirty = true;
      },
      pay: (login, amount, why) => {
        this.casino.payTo(login, amount, why);
        this.metaDirty = true;
      },
      joinRoom: async (c, owner) => {
        const conn = this.conn(c.id) ?? (c as HConn);
        await this.join(conn, owner, (text) => this.io.send(conn.id, { t: "error", text }));
      },
      where: async (login, room) => {
        const a = this.live.get(room)?.get(login);
        if (!a) return null;
        const end = a.path.length ? a.path[a.path.length - 1] : [a.x, a.y];
        return [this.posOf(a), [end[0], end[1]]];
      },
      people: (room) => [...(this.live.get(room)?.values() ?? [])].map((a) => {
        const [x, y] = this.posOf(a);
        return { login: a.login, x, y };
      }),
      conns: () => this.io.conns().filter((x) => x.role === "player"),
      zoneRoom: (zone) => this.room(zone),
      wildRoom: (zone) => {
        const r = this.rooms.get(zone);
        if (!r) return null;
        const safe = [spawnOf(zone), STONE_SPAWN[zone]].filter((x): x is [number, number] => !!x);
        return { room: r, safe };
      },
    });
    void this.room(MINA_ROOM).then((r) => r && this.mining.setEntry(r));
    this.karaoke = new KaraokeDesk({
      now: () => this.io.now(),
      send: (id, msg) => this.io.send(id, msg),
      toRoom: (room, msg, except) => this.toRoom(room, msg, except),
      conns: () => this.io.conns(),
      setConn: (c) => this.io.setConn(c),
      state: () => (this.meta.karaoke ??= emptyKaraoke()),
      save: () => {
        this.metaDirty = true;
      },
      present: () => this.live.get(KARAOKE_ROOM)?.size ?? 0,
    });
    this.voice = new VoiceDesk({
      send: (id, msg) => this.io.send(id, msg),
      toRoom: (room, msg, except) => this.toRoom(room, msg, except),
      conns: () => this.io.conns(),
      setConn: (c) => this.io.setConn(c),
      voiceBlocked: (login) => this.voiceBlocked(login),
    });
  }

  /** ¿Hace falta el tic rápido? (monstruos en la mina) */
  fastActive(): boolean {
    return this.mining.active() || this.wboss.active();
  }
  /** Tic rápido (cada 200 ms): los monstruos se mueven y pegan */
  fastTick(): void {
    this.mining.tick();
    void this.wboss.tick(this.io.now());
  }
  /** Lo que cambió poquito se guarda de vez en cuando (no en cada golpe) */
  flushLazy(): void {
    for (const l of this.lazyDirty) this.dirtyProfiles.add(l);
    this.lazyDirty.clear();
    this.mining.sweep();
  }

  private makeCasino(): Casino {
    this.meta.casino ??= emptyCasino();
    return new Casino(this.meta.casino, {
      now: () => this.io.now(),
      online: () => this.moneyOnline(),
      config: () => this.meta.casCfg ?? CASINO_DEFAULTS,
      available: (login) => {
        const p = this.profiles.get(login);
        if (!p || p.balance === null) return null;
        const orders = this.meta.orders.filter((o) => o.login === login && o.kind !== "daily").reduce((s, o) => s + o.price, 0);
        return p.balance - orders - this.casino.heldBy(login);
      },
      // Con el banco listo se cobran y pagan al momento (ver settle)
      sendHolds: (items) => {
        if (!this.bank.ready) this.toHost({ t: "cas-hold", items });
      },
      sendPays: (items) => {
        if (!this.bank.ready) this.toHost({ t: "cas-pay", items });
      },
      changed: () => {
        this.metaDirty = true;
        this.sendCasino();
      },
      tell: (login, msg) => this.toLogin(login, msg),
      shout: (msg) => this.toRoom(CASINO_ROOM, msg),
      mineHeld: (h, ok, reason) => {
        this.metaDirty = true;
        void this.mining.held(h, ok, reason);
      },
      fishHeld: (h, ok, reason) => {
        this.metaDirty = true;
        void this.fishing.held(h, ok, reason);
      },
      farmHeld: (h, ok, reason) => {
        this.metaDirty = true;
        void this.farming.held(h, ok, reason);
      },
    });
  }

  private sendCasino(): void {
    this.toRoom(CASINO_ROOM, { t: "cas", ...this.casino.view() });
  }

  /** Cuándo despertar al servidor para avanzar las rondas (null = no hace falta) */
  nextWake(): number | null {
    // (el jefe de mundo también: su hora de aparecer)
    const a = this.casino.nextWake();
    const b = this.wboss.nextWake(this.io.now());
    return a === null ? b : Math.min(a, b);
  }

  /** Lo llama la alarma del servidor */
  tick(): void {
    this.casino.tick();
    void this.wboss.tick(this.io.now());
  }

  restoreMeta(m: Partial<HotelMeta> | undefined | null): void {
    if (!m) return;
    this.meta = { ...this.meta, ...m, orders: Array.isArray(m.orders) ? m.orders : [], rooms: m.rooms ?? {} };
    this.meta.custom = cleanCustom(m.custom ?? EMPTY_CUSTOM);
    applyCustom(this.meta.custom);
    this.casino = this.makeCasino();
    // Las zonas se vuelven a armar con lo que acomodaron los administradores
    for (const z of ZONE_LIST) this.rooms.delete(z.id);
    void this.room(MINA_ROOM);
  }

  getProfileCached(login: string): Profile | undefined {
    return this.profiles.get(login);
  }
  getRoomCached(owner: string): Room | null | undefined {
    return this.rooms.get(owner);
  }

  // ════════════════════ carga ════════════════════

  private async profile(login: string, name: string): Promise<Profile> {
    let p = this.profiles.get(login);
    if (!p) {
      p = (await this.io.store.get<Profile>(`p:${login}`)) ?? {
        login,
        name,
        look: { ...DEFAULT_LOOK },
        owned: {},
        balance: null,
        balanceAt: 0,
        createdAt: this.io.now(),
      };
      this.profiles.set(login, p);
    }
    if (name && p.name !== name) {
      p.name = name;
      this.dirtyProfiles.add(login);
    }
    return p;
  }

  /** Saldo disponible: lo que dijo la app menos pedidos y apuestas por confirmar */
  private availableOf(login: string): number | null {
    const p = this.profiles.get(login);
    if (!p || p.balance === null) return null;
    const orders = this.meta.orders.filter((o) => o.login === login && o.kind !== "daily").reduce((s, o) => s + o.price, 0);
    return p.balance - orders - this.casino.heldBy(login);
  }

  private async room(owner: string): Promise<Room | null> {
    // Pisos de la mina: se arman y se rearman solos (no se guardan)
    if (isMineFloor(owner)) return this.mining.roomFor(owner);
    if (this.rooms.has(owner)) return this.rooms.get(owner)!;
    // Granjas: las arma el código con lo que guarda cada jugador
    if (isFarm(owner)) return this.farming.roomFor(owner, "");
    // Calles del barrio: se arman con las casas de quienes viven ahí
    const k = streetOf(owner);
    if (k) {
      const base = this.streetBase(owner);
      if (!base) return null;
      const z = this.withLayout(base, this.meta.zones?.[owner]);
      this.rooms.set(owner, z);
      return z;
    }
    // Zonas comunes: las arma el código (no se guardan)
    if (isZone(owner)) {
      const z = zoneRoom(owner, this.meta.zones?.[owner], (id) => !!furniDef(id));
      this.rooms.set(owner, z);
      if (owner === MINA_ROOM) this.mining.setEntry(z);
      return z;
    }
    const r = (await this.io.store.get<Room>(`r:${owner}`)) ?? null;
    this.rooms.set(owner, r);
    return r;
  }

  private owns(p: Profile, id: string): boolean {
    return isFree(id) || (p.owned[id] ?? 0) > 0;
  }

  /** Conexiones de la app (sin la que se está cerrando: al cerrarse todavía aparece en la lista) */
  private hostConns(except?: string): HConn[] {
    return this.io.conns().filter((c) => c.role === "host" && c.id !== except);
  }
  hostOnline(except?: string): boolean {
    return this.hostConns(except).length > 0;
  }
  /** ¿Se puede cobrar y pagar? Con el banco del club, siempre */
  moneyOnline(except?: string): boolean {
    return this.bank.ready || this.hostOnline(except);
  }
  private bankConns(): HConn[] {
    return this.io.conns().filter((c) => c.role === "bank");
  }

  private toHost(msg: unknown): void {
    for (const h of this.hostConns()) this.io.send(h.id, msg);
  }

  private toLogin(login: string, msg: unknown): void {
    for (const c of this.io.conns()) if (c.role === "player" && c.login === login) this.io.send(c.id, msg);
  }

  private toRoom(owner: string, msg: unknown, except?: string): void {
    for (const c of this.io.conns()) if (c.role === "player" && c.room === owner && c.id !== except) this.io.send(c.id, msg);
  }

  private conn(id: string): HConn | undefined {
    return this.io.conns().find((c) => c.id === id);
  }

  // ════════════════════ conexiones ════════════════════

  async onOpen(c: HConn): Promise<void> {
    if (c.role === "bank") {
      this.io.send(c.id, { t: "bank-state", ready: this.bank.ready, start: this.bank.meta.start, seeding: !!this.bank.meta.seeding });
      return;
    }
    if (c.role === "host") {
      // Al conectarse la app: todo lo pendiente por cobrar y los saldos de quien está dentro
      // (con el banco del club ya no hace falta: se cobra al momento)
      if (!this.bank.ready) {
        if (this.meta.orders.length) this.io.send(c.id, { t: "orders", items: this.meta.orders });
        const logins = [...new Set(this.io.conns().filter((x) => x.role === "player").map((x) => x.login))];
        if (logins.length) this.io.send(c.id, { t: "balances?", logins });
      }
      this.sendMutes();
      this.broadcastStatus();
      if (!this.bank.ready) this.casino.resend();
      // La app de admin de Zedria arranca con lo que el servidor tiene guardado
      this.io.send(c.id, { t: "cfg", ...this.hostCfg() });
      this.io.send(c.id, { t: "modview", ...this.modView() });
      return;
    }
    const ban = this.banOf(c.login);
    if (ban) {
      this.io.send(c.id, { t: "banned", until: ban.until, reason: ban.reason ?? "" });
      this.io.close(c.id, 4004, "ban");
      return;
    }
    const p = await this.profile(c.login, c.name);
    if (this.bank.ready) await this.syncBalance(p);
    this.io.send(c.id, {
      t: "hello",
      me: { login: c.login, name: p.name },
      look: p.look,
      owned: p.owned,
      wallet: { balance: p.balance, at: p.balanceAt },
      orders: this.meta.orders.filter((o) => o.login === c.login),
      overrides: this.meta.overrides,
      currency: this.meta.currency,
      custom: this.meta.custom ?? EMPTY_CUSTOM,
      hostOnline: this.moneyOnline(),
      hasRoom: !!(await this.room(c.login)),
      daily: this.dailyInfo(p),
      mutedUntil: this.mutedUntil(c.login),
    });
    this.io.send(c.id, { t: "rules", ...this.rules(), role: this.roleOf(c.login) });
    if (this.roleOf(c.login)) this.io.send(c.id, { t: "modview", ...this.modView() });
    if (!this.bank.ready) this.toHost({ t: "balances?", logins: [c.login] });
  }

  onClose(c: HConn): void {
    this.lastSay.delete(c.id);
    this.lastMove.delete(c.id);
    this.lastUse.delete(c.id);
    if (c.role === "host" || c.role === "bank") {
      if (c.role === "host") this.broadcastStatus(c.id);
      return;
    }
    if (c.room) this.leaveRoom(c);
    this.mining.gone(c.login, c.id);
    this.trimCaches(c.id);
  }

  /** Para que la memoria no crezca sin fin: se olvida lo que ya está guardado y nadie usa */
  private trimCaches(closing?: string): void {
    if (this.profiles.size < 3000 && this.rooms.size < 3000) return;
    const active = new Set(this.io.conns().filter((x) => x.id !== closing && x.role === "player").flatMap((x) => [x.login, x.room ?? ""]));
    for (const login of [...this.profiles.keys()]) if (!active.has(login) && !this.dirtyProfiles.has(login)) this.profiles.delete(login);
    for (const owner of [...this.rooms.keys()]) if (!active.has(owner) && !this.dirtyRooms.has(owner) && !this.live.get(owner)?.size) this.rooms.delete(owner);
    this.bank.trim(active);
  }

  private mutedUntil(login: string): number {
    const t = this.meta.mutes?.[login] ?? 0;
    return t > this.io.now() ? t : 0;
  }

  private dailyInfo(p: Profile): { amount: number; ready: boolean } {
    const amount = this.meta.daily ?? 0;
    const pending = this.meta.orders.some((o) => o.login === p.login && o.kind === "daily");
    return { amount, ready: amount > 0 && !pending && p.lastDaily !== dayKey(this.io.now()) };
  }

  private sendMutes(): void {
    const now = this.io.now();
    const list = Object.entries(this.meta.mutes ?? {})
      .filter(([, t]) => t > now)
      .map(([login, until]) => ({ login, until, name: this.profiles.get(login)?.name ?? login }));
    this.toHost({ t: "mutes", list });
    this.toHost({ t: "modview", ...this.modView() });
  }

  // ════════════════════ moderación ════════════════════

  private modState(): ModState {
    const m = (this.meta.mod ??= emptyMod());
    // Lo vencido se va solo
    const now = this.io.now();
    for (const [k, v] of Object.entries(m.vmutes)) if (v <= now) delete m.vmutes[k];
    for (const [k, v] of Object.entries(m.cools)) if (v.until <= now) delete m.cools[k];
    for (const [k, v] of Object.entries(m.bans)) if (v.until && v.until <= now) delete m.bans[k];
    return m;
  }

  roleOf(login: string): StaffRole | null {
    return this.meta.mod?.staff[login] ?? null;
  }

  private banOf(login: string) {
    return this.modState().bans[login] ?? null;
  }

  private rules(): ClubRules {
    const m = this.modState();
    return { voiceOff: m.voiceOff, slowSec: m.slowSec };
  }

  /** ¿Puede hablar por el micrófono? null = sí; si no, por qué */
  private voiceBlocked(login: string): string | null {
    const m = this.modState();
    const until = m.vmutes[login];
    if (until) return `El equipo te silenció el micrófono por ${Math.max(1, Math.ceil((until - this.io.now()) / 60_000))} min`;
    if (m.voiceOff && !this.roleOf(login)) return "El equipo apagó los micrófonos de todos por ahora";
    return null;
  }

  private nameOf(login: string): string {
    return this.profiles.get(login)?.name || this.meta.mod?.bans[login]?.name || login;
  }

  private modView(): ModView {
    const m = this.modState();
    const now = this.io.now();
    return {
      voiceOff: m.voiceOff,
      slowSec: m.slowSec,
      staff: Object.entries(m.staff).map(([login, role]) => ({ login, role, name: this.nameOf(login) })),
      mutes: Object.entries(this.meta.mutes ?? {})
        .filter(([, t]) => t > now)
        .map(([login, until]) => ({ login, until, name: this.nameOf(login) })),
      vmutes: Object.entries(m.vmutes).map(([login, until]) => ({ login, until, name: this.nameOf(login) })),
      cools: Object.entries(m.cools).map(([login, v]) => ({ login, ...v, name: this.nameOf(login) })),
      bans: Object.entries(m.bans).map(([login, b]) => ({ login, until: b.until, by: b.by, reason: b.reason, name: b.name || this.nameOf(login) })),
      log: m.log,
    };
  }

  /** Le manda a la app y a todo el equipo conectado cómo va la moderación */
  private modRefresh(): void {
    const v = { t: "modview", ...this.modView() };
    this.toHost(v);
    for (const c of this.io.conns()) if (c.role === "player" && this.roleOf(c.login)) this.io.send(c.id, v);
  }

  /** Una acción del equipo (o de la app: rango 3) */
  private async modAct(by: { login: string; name: string; rank: number }, msg: Record<string, unknown>, err: (t: string) => void): Promise<void> {
    const act = String(msg.act ?? "") as ModAct;
    if (!(act in ACT_RANK)) return;
    if (by.rank < ACT_RANK[act]) return err("Tu rol no puede hacer eso");
    const m = this.modState();
    const now = this.io.now();
    const login = String(msg.login ?? "").toLowerCase().replace(/^@/, "").trim();
    if (ACT_TARGET[act]) {
      if (!LOGIN.test(login)) return err("Escribe el usuario");
      if (login === by.login) return err("No puedes sancionarte a ti mismo");
      if (by.rank < 3 && rankOf(m.staff[login]) >= by.rank) return err("No puedes sancionar a alguien del equipo de tu mismo rol o más alto");
    }
    const minutes = Math.max(0, Math.min(60 * 24 * 365, Math.round(Number(msg.minutes) || 0)));
    const until = now + Math.max(1, minutes) * 60_000;
    const name = this.nameOf(login);
    const reason = typeof msg.reason === "string" ? cleanSay(msg.reason).slice(0, 120) : "";
    let text = "";
    switch (act) {
      case "mute":
      case "unmute": {
        const mutes = { ...(this.meta.mutes ?? {}) };
        for (const [k, v] of Object.entries(mutes)) if (v <= now) delete mutes[k];
        if (act === "mute") mutes[login] = until;
        else delete mutes[login];
        this.meta.mutes = mutes;
        this.toLogin(login, act === "mute" ? { t: "error", text: `Te silenciaron el chat del club por ${fmtMins(Math.max(1, minutes))}` } : { t: "toast", ok: true, text: "Ya puedes volver a escribir en el club" });
        this.toLogin(login, { t: "muted", until: mutes[login] ?? 0 });
        text = act === "mute" ? `silenció el chat de ${name} (${fmtMins(Math.max(1, minutes))})` : `le quitó el silencio del chat a ${name}`;
        break;
      }
      case "vmute":
        m.vmutes[login] = until;
        text = `silenció el micrófono de ${name} (${fmtMins(Math.max(1, minutes))})`;
        this.toLogin(login, { t: "error", text: `Te silenciaron el micrófono por ${fmtMins(Math.max(1, minutes))}` });
        break;
      case "vunmute":
        delete m.vmutes[login];
        text = `le devolvió el micrófono a ${name}`;
        this.toLogin(login, { t: "toast", ok: true, text: "Ya puedes volver a usar tu micrófono" });
        break;
      case "cool": {
        const sec = Math.max(5, Math.min(600, Math.round(Number(msg.sec) || 30)));
        m.cools[login] = { sec, until };
        text = `le puso enfriamiento a ${name}: un mensaje cada ${sec} s (${fmtMins(Math.max(1, minutes))})`;
        this.toLogin(login, { t: "error", text: `Solo puedes escribir un mensaje cada ${sec} s por ${fmtMins(Math.max(1, minutes))}` });
        break;
      }
      case "uncool":
        delete m.cools[login];
        text = `le quitó el enfriamiento a ${name}`;
        this.toLogin(login, { t: "toast", ok: true, text: "Ya puedes escribir normal" });
        break;
      case "kick": {
        let n = 0;
        for (const v of this.io.conns()) {
          if (v.role !== "player" || v.login !== login || !v.room || v.room === login) continue;
          this.io.send(v.id, { t: "error", text: `${by.name} te sacó de la sala` });
          await this.join(v, v.login, () => undefined);
          n++;
        }
        if (!n) return err(`${name} no está en ninguna sala`);
        text = `sacó a ${name} de la sala`;
        break;
      }
      case "ban":
        m.bans[login] = { until: minutes ? until : 0, by: by.name, reason: reason || undefined, name };
        for (const v of this.io.conns()) {
          if (v.role !== "player" || v.login !== login) continue;
          this.io.send(v.id, { t: "banned", until: m.bans[login].until, reason });
          this.io.close(v.id, 4004, "ban");
        }
        text = `baneó a ${name} ${minutes ? `por ${fmtMins(minutes)}` : "para siempre"}${reason ? ` («${reason}»)` : ""}`;
        break;
      case "unban":
        if (!m.bans[login]) return err(`${name} no está baneado`);
        delete m.bans[login];
        text = `desbaneó a ${name}`;
        break;
      case "voiceoff":
        m.voiceOff = !!msg.on;
        text = m.voiceOff ? "apagó los micrófonos de todos" : "volvió a prender los micrófonos";
        for (const c of this.io.conns()) if (c.role === "player") this.io.send(c.id, { t: "toast", ok: true, text: m.voiceOff ? "🔇 El equipo apagó los micrófonos de todos por ahora" : "🎙️ Ya se pueden usar los micrófonos otra vez" });
        break;
      case "slow": {
        const sec = Math.max(0, Math.min(600, Math.round(Number(msg.sec) || 0)));
        m.slowSec = sec;
        text = sec ? `puso el modo lento: un mensaje cada ${sec} s` : "quitó el modo lento";
        for (const c of this.io.conns()) if (c.role === "player") this.io.send(c.id, { t: "toast", ok: true, text: sec ? `🐢 Modo lento: un mensaje cada ${sec} s` : "El chat ya va normal" });
        break;
      }
      case "announce": {
        const say = censor(cleanSay(msg.text)).slice(0, 200);
        if (!say) return err("Escribe el aviso");
        for (const c of this.io.conns()) if (c.role === "player") this.io.send(c.id, { t: "announce", text: say, by: by.name });
        text = `mandó un aviso: «${say}»`;
        break;
      }
      case "skipsong":
        if (!this.karaoke.forceSkip(by.name)) return err("No suena nada en el karaoke");
        text = "saltó la canción del karaoke";
        break;
    }
    m.log = [{ at: now, by: by.name, act, ...(login ? { login } : {}), text }, ...m.log].slice(0, MOD_LOG_MAX);
    this.metaDirty = true;
    this.voice.enforce();
    if (act === "voiceoff" || act === "slow") for (const c of this.io.conns()) if (c.role === "player") this.io.send(c.id, { t: "rules", ...this.rules(), role: this.roleOf(c.login) });
    if (by.rank < 3) this.io.conns().filter((c) => c.role === "player" && c.login === by.login).forEach((c) => this.io.send(c.id, { t: "toast", ok: true, text: `Listo: ${text}` }));
    this.modRefresh();
  }

  /** La app reparte los roles del equipo */
  private setStaff(raw: unknown): void {
    if (!raw || typeof raw !== "object") return;
    const m = this.modState();
    const next: Record<string, StaffRole> = {};
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const login = k.toLowerCase().replace(/^@/, "").trim();
      if (LOGIN.test(login) && (v === "admin" || v === "mod")) next[login] = v;
    }
    const changed = new Set([...Object.keys(m.staff), ...Object.keys(next)].filter((l) => m.staff[l] !== next[l]));
    if (!changed.size) return this.modRefresh();
    m.staff = next;
    this.metaDirty = true;
    for (const login of changed) {
      const role = next[login] ?? null;
      for (const c of this.io.conns()) {
        if (c.role !== "player" || c.login !== login) continue;
        this.io.send(c.id, { t: "rules", ...this.rules(), role });
        this.io.send(c.id, { t: "toast", ok: true, text: role ? `🛡️ Ahora eres ${ROLE_NAME[role]} del club` : "Ya no eres parte del equipo del club" });
      }
    }
    this.voice.enforce();
    this.modRefresh();
  }

  private broadcastStatus(exceptHost?: string): void {
    const online = this.moneyOnline(exceptHost);
    for (const c of this.io.conns()) if (c.role === "player") this.io.send(c.id, { t: "status", hostOnline: online, overrides: this.meta.overrides, currency: this.meta.currency });
    const v = this.casino.view();
    this.toRoom(CASINO_ROOM, { t: "cas", ...v, online });
  }

  async onMessage(c0: HConn, msg: Record<string, unknown>): Promise<void> {
    const c = this.conn(c0.id) ?? c0;
    const t = String(msg.t ?? "");
    if (c.role === "host") return this.onHost(msg);
    if (c.role === "bank") return this.onBank(c, msg);
    const err = (text: string) => this.io.send(c.id, { t: "error", text });
    switch (t) {
      case "travel":
        return this.travel(c, String(msg.to ?? ""), err);
      case "ex-get":
        return this.sendExplore(c.login, await this.profile(c.login, c.name));
      case "ex-found":
        return this.discover(c, String(msg.id ?? ""));
      case "qs-get":
        return this.sendQuests(c.login, await this.profile(c.login, c.name));
      case "fr-get":
      case "fr-add":
        if (t === "fr-add") void this.tutorial(c.login, "social");
        return this.social.handle(c, t, msg, err);
      case "fr-answer":
      case "fr-del":
      case "pm":
      case "gd-get":
      case "gd-list":
      case "gd-create":
        if (t === "gd-create") void this.tutorial(c.login, "social");
        return this.social.handle(c, t, msg, err);
      case "gd-invite":
      case "gd-answer":
      case "gd-leave":
      case "gd-kick":
      case "gd-rank":
      case "gd-motd":
      case "gd-chat":
        return this.social.handle(c, t, msg, err);
      case "pets":
        return this.sendPets(c);
      case "pet-buy":
        return this.petBuy(c, String(msg.kind ?? ""), err);
      case "pet-set":
        return this.petSet(c, msg.kind ? String(msg.kind) : null, err);
      case "wb-hit":
        return this.wboss.hit(c, err);
      case "wb-get":
        this.io.send(c.id, { t: "wb", wb: this.wboss.view() });
        return;
      case "wb-summon":
        if (!this.zoneAdmin(c.login)) return err("Solo los administradores pueden invocar al jefe de mundo");
        this.wboss.spawn(this.io.now());
        return;
      case "ss-get":
        return this.sendSeason(c);
      case "tut-get": {
        const p = await this.profile(c.login, c.name);
        return this.sendTutorial(c.login, p);
      }
      case "tut-skip": {
        const p = await this.profile(c.login, c.name);
        p.tut = { ...(p.tut ?? { i: 0, n: 0 }), skip: msg.skip !== false };
        this.dirtyProfiles.add(p.login);
        return this.sendTutorial(c.login, p);
      }
      case "ref-get":
        return this.sendRef(c, await this.profile(c.login, c.name));
      case "ref-set":
        return this.setReferral(c, String(msg.code ?? ""), err);
      case "public-set": {
        const p = await this.profile(c.login, c.name);
        p.hidePublic = msg.hide === true;
        this.dirtyProfiles.add(p.login);
        this.io.send(c.id, { t: "toast", ok: true, text: p.hidePublic ? "Tu perfil público quedó escondido" : "Tu perfil público se puede ver con su link" });
        return;
      }
      case "titles":
        return this.sendTitles(c);
      case "title-set":
        return this.setTitle(c, msg.id === null ? null : String(msg.id ?? ""), err);
      case "qs-claim":
        return this.questClaim(c, String(msg.id ?? ""), err);
      case "join": {
        // La primera vez (o sin cuarto guardado) se aparece en la plaza
        const to = typeof msg.room === "string" && msg.room ? msg.room.toLowerCase() : c.room ? c.login : PLAZA;
        // Mundo abierto: a los lugares se llega caminando (salvo al conectarse)
        if (c.room && to !== c.room && !this.canJump(c, to)) return err("🗺️ Hasta allá se llega caminando: abre el mapa para ver el camino");
        // En la arena del jefe no se puede huir a otro cuarto
        const lock = to !== c.room ? this.mining.bossLock(c) : null;
        if (lock) return err(lock);
        return this.join(c, to, err);
      }
      case "rooms":
        return this.sendRooms(c);
      case "move":
        return this.move(c, Number(msg.x), Number(msg.y), msg.run === true, msg.p === 1, Number(msg.q) || 0);
      case "roll":
        return this.roll(c, Math.sign(Number(msg.dx) || 0), Math.sign(Number(msg.dy) || 0), msg.p === 1, Number(msg.q) || 0);
      case "say": {
        const text = censor(cleanSay(msg.text));
        const now = this.io.now();
        if (!text || !c.room || now - (this.lastSay.get(c.id) ?? 0) < SAY_GAP_MS) return;
        const muted = this.mutedUntil(c.login);
        if (muted) return err(`Estás silenciado por ${Math.ceil((muted - now) / 60_000)} min más`);
        // Modo lento (el equipo no) y enfriamiento de cada quien
        const md = this.modState();
        const gap = Math.max(this.roleOf(c.login) ? 0 : md.slowSec, md.cools[c.login]?.sec ?? 0) * 1000;
        const last = this.lastChat.get(c.login) ?? 0;
        if (gap && now - last < gap) return err(`Espera ${Math.ceil((gap - (now - last)) / 1000)} s para volver a escribir`);
        this.lastChat.set(c.login, now);
        this.lastSay.set(c.id, now);
        this.toRoom(c.room, { t: "say", login: c.login, text });
        return;
      }
      case "emote": {
        const kind = String(msg.kind ?? "");
        if (!EMOTES.has(kind) || !c.room) return;
        const a = (await this.liveRoom(c.room)).get(c.login);
        if (!a) return;
        const now = this.io.now();
        if (now - (this.lastSay.get(`e:${c.id}`) ?? 0) < 600) return;
        this.lastSay.set(`e:${c.id}`, now);
        const def = EMOTE_BY_KIND[kind];
        // Lo que dura hasta que camine (bailar, sentarse, dormir) se queda guardado
        // para quien entre después; lo demás dura unos segundos y no se guarda
        if (def && def.ms === 0) {
          a.emote = kind;
          a.emoteAt = now;
        } else if (def) a.emote = undefined;
        // Con alguien a un lado: la persona que eligió (si está cerca) o la más cercana
        let to: Av | undefined;
        if (def?.pair) {
          const people = await this.liveRoom(c.room);
          const [mx, my] = this.posOf(a);
          const want = typeof msg.to === "string" ? msg.to.toLowerCase() : "";
          let best = Infinity;
          for (const o of people.values()) {
            if (o.login === c.login) continue;
            const [ox, oy] = this.posOf(o);
            const d = Math.max(Math.abs(ox - mx), Math.abs(oy - my));
            if (d > 2) continue;
            if (want && o.login === want) {
              to = o;
              break;
            }
            if (!want && d < best) ((best = d), (to = o));
          }
          if (want && !to) {
            const who = people.get(want);
            return err(who ? `Acércate a ${who.name} (a un paso) para eso` : "Esa persona ya no está aquí");
          }
        }
        this.toRoom(c.room, { t: "emote", login: c.login, kind, ...(to ? { to: to.login } : {}) });
        if (to && def) {
          if (def.pair === "mutual") {
            to.emote = undefined;
            this.toRoom(c.room, { t: "emote", login: to.login, kind, to: c.login });
          }
          if (def.to) this.toLogin(to.login, { t: "toast", ok: true, text: `${def.icon} ${a.name} ${def.to}` });
        }
        return;
      }
      case "use":
        return this.useItem(c, Number(msg.uid), err);
      case "ar-top":
      case "ar-start":
      case "ar-score":
        return this.arcadeMsg(c, t, msg, err);
      case "like":
        return this.like(c, err);
      case "kick":
        return this.kick(c, String(msg.login ?? "").toLowerCase(), err);
      case "online":
        return this.sendOnline(c);
      case "cancel":
        return this.cancel(c, Number(msg.id), err);
      case "daily":
        return this.daily(c, err);
      case "wave":
        if (c.room) this.toRoom(c.room, { t: "wave", login: c.login });
        return;
      case "look": {
        const p = await this.profile(c.login, c.name);
        p.look = cleanLook(msg.look, (id) => this.owns(p, id));
        this.dirtyProfiles.add(c.login);
        this.io.send(c.id, { t: "look", login: c.login, look: p.look });
        if (c.room) {
          const av = this.live.get(c.room)?.get(c.login);
          if (av) av.look = p.look;
          this.toRoom(c.room, { t: "look", login: c.login, look: p.look }, c.id);
        }
        return;
      }
      case "place":
      case "move-item":
      case "layer-item":
      case "pick":
      case "room-set":
      case "floor-paint":
      case "wall-paint":
      case "zone-reset":
      case "terrain-paint":
      case "door-shift":
        return this.editRoom(c, t, msg, err);
      case "rl-bet":
      case "rl-clear":
      case "bj-sit":
      case "bj-leave":
      case "bj-bet":
      case "bj-act":
      case "sl-spin":
        return this.casinoMsg(c, t, msg, err);
      case "fm-state":
      case "fm-refresh":
      case "fm-act":
      case "fm-hive":
      case "fm-sell":
      case "fm-buy":
      case "fm-animal":
      case "fm-adopt":
      case "fm-rename":
      case "fm-bowl":
      case "fm-machine":
      case "fm-tree":
      case "fm-giant":
      case "fm-craft":
      case "fm-bundle":
      case "fm-fest":
      case "fm-gift":
        return this.farming.handle(c, t, msg, err);
      case "mn-state":
      case "mn-sync":
      case "mn-hit":
      case "mn-atk":
      case "mn-down":
      case "mn-up":
      case "mn-go":
      case "mn-puzzle":
      case "mn-chest":
      case "mn-eat":
        if (t === "mn-eat") void this.tutorial(c.login, "eat");
        return this.mining.handle(c, t, msg, err);
      case "mn-equip":
      case "mn-drop":
      case "mn-sell":
      case "mn-smelt":
      case "mn-collect":
      case "mn-geode":
      case "mn-buy":
      case "mn-goal":
      case "mn-skill":
      case "mn-class":
      case "mn-learn":
      case "mn-spec":
      case "mn-bar":
      case "mn-stat":
      case "mn-qb":
        if (t === "mn-qb" && msg.id) void this.tutorial(c.login, "qb");
        return this.mining.handle(c, t, msg, err);
      case "mn-gem":
      case "mn-craft":
      case "mn-upq":
      case "tm-read":
      case "tm-dig":
      case "tm-drop":
      case "pt-state":
      case "pt-invite":
      case "pt-answer":
      case "pt-leave":
      case "pt-kick":
      case "pt-lead":
      case "tr-ask":
      case "tr-answer":
      case "tr-set":
      case "tr-ok":
      case "tr-cancel":
      case "mk-get":
      case "mk-sell":
      case "mk-cancel":
      case "mk-buy":
        return this.mining.handle(c, t, msg, err);
      case "fs-state":
      case "fs-cast":
      case "fs-hook":
      case "fs-done":
      case "fs-cancel":
      case "fs-sell":
      case "fs-buy":
        return this.fishing.handle(c, t, msg, err);
      case "mod": {
        const rank = rankOf(this.roleOf(c.login));
        if (!rank) return err("Eso solo lo puede hacer el equipo del club");
        return this.modAct({ login: c.login, name: c.name || c.login, rank }, msg, err);
      }
      case "mod-view":
        if (this.roleOf(c.login)) this.io.send(c.id, { t: "modview", ...this.modView() });
        return;
      case "ky-state":
      case "ky-add":
      case "ky-remove":
      case "ky-skip":
      case "ky-info":
      case "ky-ended":
      case "ky-bpm":
        return this.karaoke.handle(c, t, msg, err);
      case "vc-join":
      case "vc-leave":
      case "vc-mute":
      case "vc-sig":
      case "vc-check":
        return this.voice.handle(c, t, msg, err);
      case "buy":
        return this.buy(c, String(msg.id ?? ""), err, typeof msg.to === "string" ? msg.to.toLowerCase().replace(/^@/, "") : "");
      default:
        return;
    }
  }

  // ════════════════════ cuartos ════════════════════

  private async join(c: HConn, owner: string, err: (t: string) => void, spawn?: [number, number]): Promise<void> {
    // A un piso de la mina solo se llega bajando (o por el elevador): si no, a la entrada
    if (isMineFloor(owner) && !(await this.mining.canEnter(c, owner))) owner = MINA_ROOM;
    const fromMine = inMine(c.room);
    // La granja se arma de nuevo al entrar (lo que creció mientras nadie estaba)
    let r = isFarm(owner) ? await this.farming.roomFor(owner, c.login) : await this.room(owner);
    if (!r && isFarm(owner)) {
      // Su invernadero ya no está (lo quitó): a su granja
      if (isGreenhouse(owner) && farmOwner(owner) === c.login) return this.join(c, farmId(c.login), err);
      return err(isGreenhouse(owner) ? "Ese invernadero no existe" : "Esa granja no existe");
    }
    if (!r && owner === c.login) {
      r = newRoom(c.login, c.name);
      this.rooms.set(owner, r);
      this.dirtyRooms.add(owner);
      this.indexRoom(r);
    }
    if (!r) return err("Ese cuarto no existe todavía");
    const zone = !!r.zone;
    if (!zone && r.locked && owner !== c.login) return err(`${r.ownerName} cerró su cuarto por ahora`);
    if (!zone && owner !== c.login && (this.kicked.get(`${owner}:${c.login}`) ?? 0) > this.io.now()) return err(`${r.ownerName} te sacó de su cuarto: espera un rato`);
    const people = await this.liveRoom(owner);
    const cap = zone ? ZONE_CAP : ROOM_CAP;
    if (owner !== c.login && !people.has(c.login) && people.size >= cap) return err(`Está lleno (${cap} personas): intenta en un rato`);
    const prevRoom = c.room ?? null;
    if (c.room) this.leaveRoom(c, owner);
    const p = await this.profile(c.login, c.name);
    this.ensureLot(c.login, p.name);
    // Misiones: explorar, visitar casas, la taberna, la casa de juegos y bajar pisos
    if (isWorldZone(owner)) {
      this.quest(c.login, "explore", worldZoneOf(owner));
      this.visitZone(c.login, p, worldZoneOf(owner));
    }
    else if (owner === KARAOKE_ROOM) this.quest(c.login, "tavern");
    else if (owner === CASINO_ROOM) this.quest(c.login, "games");
    else if (isMineFloor(owner)) {
      const n = floorOf(owner);
      const prevN = floorOf(prevRoom);
      if (n > prevN) this.quest(c.login, "floor");
    } else if (!isZone(owner) && !isFarm(owner) && owner !== c.login) this.quest(c.login, "visit", owner);
    let door = doorOf(r);
    // Llegando por una salida o una piedra de viaje: aparece ahí (si se puede pisar)
    if (spawn) {
      const [RW, RD] = roomSize(r);
      const g = gridOf(r);
      const [sx, sy] = spawn;
      if (sx >= 0 && sy >= 0 && sx < RW && sy < RD && !g.blocked.has(`${sx},${sy}`)) door = { x: sx, y: sy };
    }
    const av: Av = { login: c.login, name: p.name, title: this.titleName(p), guild: await this.social.tagOf(p), pet: p.pet ?? undefined, look: p.look, x: door.x, y: door.y, dir: 3, path: [], t0: this.io.now(), sit: -1, step: isMineFloor(owner) ? MINE_STEP_MS : STEP_MS };
    people.set(c.login, av);
    c.room = owner;
    c.x = door.x;
    c.y = door.y;
    this.io.setConn(c);
    // Su granja y su invernadero también son «suyos» (puede construir ahí)
    const mineFarm = isFarm(owner) && farmOwner(owner) === c.login;
    const isMine = owner === c.login || mineFarm;
    // Muebles que tiene puestos en otros lados (su cuarto, la granja, el invernadero)
    let elsewhere: Record<string, number> | undefined;
    if (isMine) {
      const add = (into: Record<string, number>, from: Record<string, number>, k = 1) => {
        for (const [id, n] of Object.entries(from)) into[id] = (into[id] ?? 0) + n * k;
      };
      elsewhere = {};
      if (mineFarm) {
        const own = await this.room(c.login);
        if (own) add(elsewhere, placedCounts(own));
        add(elsewhere, farmPlaced(p.farm));
        add(elsewhere, placedCounts({ ...r, items: r.items.filter((i) => i.uid >= FIXED_UID) }), -1);
      } else add(elsewhere, farmPlaced(p.farm));
    }
    // Los administradores pueden acomodar las zonas comunes (entran como «dueños»)
    const zoneEdit = zone && this.zoneAdmin(c.login);
    this.io.send(c.id, {
      t: "room",
      room: { ...r, exits: this.exitsFor(r) },
      avatars: [...people.values()].map((a) => this.avDto(a)),
      owner: isMine || zoneEdit,
      ...(zoneEdit ? { zoneEdit: true } : {}),
      ...(elsewhere ? { elsewhere } : {}),
      likes: r.likes?.length ?? 0,
      liked: !!r.likes?.includes(c.login),
    });
    if (owner === CASINO_ROOM) this.io.send(c.id, { t: "cas", ...this.casino.view() });
    if (owner === MUELLE_ROOM) {
      await this.fishing.state(c);
      this.io.send(c.id, { t: "fs-avs", list: this.fishing.fishers(this.io.conns()) });
    }
    if (owner === farmId(c.login) || owner === greenhouseId(c.login)) await this.farming.state(c);
    if (owner === KARAOKE_ROOM) this.karaoke.entered(c);
    if (inMine(owner)) {
      await this.mining.entered(c, owner);
      void this.tutorial(c.login, "mine");
    } else {
      if (fromMine) await this.mining.leftMine(c.login, c.name);
      // Tierras salvajes: sus monstruos (se pelea igual que en la mina)
      if (isWild(owner)) await this.mining.entered(c, owner);
    }
    if (owner === farmId(c.login)) void this.tutorial(c.login, "farm");
    const ev = currentEvent(this.io.now());
    this.io.send(c.id, { t: "club-ev", ev: ev ? { id: ev.id, name: ev.name, desc: ev.desc, ends: ev.ends, festival: ev.festival } : null });
    this.mining.moved(c.login);
    this.toRoom(owner, { t: "enter", av: this.avDto(av) }, c.id);
    // Venía en el chat de voz de otra sala con voz: entra al canal de aquí (después del cuarto)
    this.voice.entered(c);
  }

  private async liveRoom(owner: string): Promise<Map<string, Av>> {
    const have = this.live.get(owner);
    if (have) return have;
    // Si el servidor se durmió, se reconstruye con las conexiones que siguen ahí.
    // Al despertar no hay perfiles en memoria: se cargan para tener su ropa
    // (antes se usaba la ropa por defecto y los demás se veían sin personalizar).
    const m = new Map<string, Av>();
    for (const x of this.io.conns()) {
      if (x.role !== "player" || x.room !== owner) continue;
      const p = await this.profile(x.login, x.name);
      m.set(x.login, { login: x.login, name: x.name, look: p.look, x: x.x ?? DOOR.x, y: x.y ?? DOOR.y, dir: 3, path: [], t0: 0, sit: -1, step: isMineFloor(owner) ? MINE_STEP_MS : STEP_MS });
    }
    // Otro mensaje pudo reconstruirlo mientras se cargaba: se usa ese
    const again = this.live.get(owner);
    if (again) return again;
    this.live.set(owner, m);
    return m;
  }

  private leaveRoom(c: HConn, next?: string): void {
    const owner = c.room;
    if (!owner) return;
    if (owner === MUELLE_ROOM) this.fishing.leave(c);
    if (owner === KARAOKE_ROOM) this.karaoke.left(c);
    // Sale del canal de voz de esa sala (a los demás se les avisa); si va a otra
    // sala con voz, sigue en el chat y al llegar entra al canal de allá
    this.voice.left(c, next);
    // ¿Sigue en el cuarto con otra pestaña? Entonces no se va
    const still = this.io.conns().some((x) => x.id !== c.id && x.role === "player" && x.login === c.login && x.room === owner);
    c.room = null;
    this.io.setConn(c);
    if (still) return;
    if (owner === CASINO_ROOM) this.casino.bjLeave(c.login);
    this.live.get(owner)?.delete(c.login);
    this.toRoom(owner, { t: "leave", login: c.login });
    if (inMine(owner) || isWild(owner)) this.mining.left(owner);
  }

  private avDto(a: Av) {
    const now = this.io.now();
    const steps = Math.max(0, Math.floor((now - a.t0) / a.step));
    const rest = a.path.slice(steps);
    const at = steps <= 0 || !a.path.length ? [a.x, a.y] : a.path[Math.min(a.path.length, steps) - 1];
    // elapsed: cuánto lleva del paso en curso (para que quien entra lo vea en el mismo punto)
    const elapsed = rest.length ? now - (a.t0 + steps * a.step) : 0;
    return { login: a.login, name: a.name, title: a.title, guild: a.guild, pet: a.pet, look: a.look, x: at[0], y: at[1], dir: a.dir, path: rest, sit: a.sit, elapsed, step: a.step, emote: rest.length ? undefined : a.emote };
  }

  /** Dónde está ahora (si va caminando, la casilla por la que va) */
  private posOf(a: Av): [number, number] {
    const steps = Math.floor((this.io.now() - a.t0) / a.step);
    if (!a.path.length || steps <= 0) return [a.x, a.y];
    return a.path[Math.min(a.path.length, steps) - 1];
  }

  /**
   * Voltereta: un salto rápido de hasta 2 casillas hacia esa dirección. Mientras
   * rueda (y un instante después) los monstruos no te pegan.
   */
  private async roll(c: HConn, dx: number, dy: number, predicted = false, q = 0): Promise<void> {
    if (!c.room || (!dx && !dy)) return;
    const now = this.io.now();
    // Si ya rodó en su pantalla y aquí no vale, se le dice dónde está de verdad
    const undo = async () => {
      if (!predicted || !c.room) return;
      const b = (await this.liveRoom(c.room)).get(c.login);
      if (!b) return;
      const t = this.io.now();
      if (b.path.length && t - b.t0 < b.path.length * b.step) this.io.send(c.id, { t: "walk", login: c.login, from: [b.x, b.y], path: b.path, sit: b.sit, elapsed: t - b.t0, step: b.step, undo: true });
      else {
        const [px, py] = this.posOf(b);
        this.io.send(c.id, { t: "walk", login: c.login, from: [px, py], path: [], sit: b.sit, elapsed: 0, step: b.step, undo: true });
      }
    };
    if (now - (this.lastRoll.get(c.id) ?? 0) < ROLL_GAP_MS) return void (await undo());
    const r = await this.room(c.room);
    const people = await this.liveRoom(c.room);
    const a = people.get(c.login);
    if (!r || !a || a.sit >= 0 && !a.path.length) return;
    const grid = gridOf(r);
    const occupied = new Set<string>();
    for (const o of people.values()) {
      if (o.login === a.login) continue;
      const e = o.path.length ? o.path[o.path.length - 1] : [o.x, o.y];
      occupied.add(`${e[0]},${e[1]}`);
    }
    for (const k of this.mining.monTiles(c.room)) occupied.add(k);
    const free = (x: number, y: number) => x >= 0 && y >= 0 && x < grid.w && y < grid.d && !grid.blocked.has(`${x},${y}`) && !grid.seats.has(`${x},${y}`) && !occupied.has(`${x},${y}`);
    // Desde la casilla más cercana a donde va ahora
    const [px, py] = this.posOf(a);
    let sx = px;
    let sy = py;
    if (a.path.length) {
      const k = Math.floor((now - a.t0) / a.step);
      if (k < a.path.length) [sx, sy] = a.path[Math.max(0, Math.min(a.path.length - 1, k))];
    }
    const path: Array<[number, number]> = [];
    let x = sx;
    let y = sy;
    for (let i = 0; i < 2; i++) {
      if (!free(x + dx, y + dy) || (dx && dy && (!free(x + dx, y) || !free(x, y + dy)))) break;
      // Con relieve: no se rueda por un acantilado (solo por escaleras)
      if (grid.h && (!stepOk(grid, x, y, x + dx, y + dy) || (dx && dy && (!stepOk(grid, x, y, x + dx, y) || !stepOk(grid, x, y, x, y + dy))))) break;
      x += dx;
      y += dy;
      path.push([x, y]);
    }
    if (!path.length) return void (await undo());
    this.lastRoll.set(c.id, now);
    this.lastMove.set(c.id, now);
    a.x = sx;
    a.y = sy;
    a.path = path;
    a.t0 = now;
    a.step = ROLL_STEP_MS;
    a.dir = dirTo(dx, dy);
    a.sit = -1;
    a.emote = undefined;
    c.x = x;
    c.y = y;
    this.io.setConn(c);
    if (c.fs) this.fishing.leave(c);
    this.exitSeq.set(c.login, (this.exitSeq.get(c.login) ?? 0) + 1);
    this.mining.rolled(c.login, now + path.length * ROLL_STEP_MS + 220);
    this.toRoom(c.room, { t: "walk", login: c.login, from: [sx, sy], path, sit: -1, elapsed: 0, step: ROLL_STEP_MS, roll: true, ...(q ? { q } : {}) });
  }
  private lastRoll = new Map<string, number>();

  private async move(c: HConn, x: number, y: number, run = false, predicted = false, q = 0): Promise<void> {
    if (!c.room || !Number.isInteger(x) || !Number.isInteger(y)) return;
    const now = this.io.now();
    // El jugador ya empezó a caminar en su pantalla (predicción): si este paso no
    // vale, se le dice dónde está de verdad para que no se quede desfasado
    const undo = async () => {
      if (!predicted || !c.room) return;
      const b = (await this.liveRoom(c.room)).get(c.login);
      if (!b) return;
      const t = this.io.now();
      if (b.path.length && t - b.t0 < b.path.length * b.step) this.io.send(c.id, { t: "walk", login: c.login, from: [b.x, b.y], path: b.path, sit: b.sit, elapsed: t - b.t0, step: b.step, undo: true });
      else {
        const [px, py] = this.posOf(b);
        this.io.send(c.id, { t: "walk", login: c.login, from: [px, py], path: [], sit: b.sit, elapsed: 0, step: b.step, undo: true });
      }
    };
    if (now - (this.lastMove.get(c.id) ?? 0) < MOVE_GAP_MS) return void (await undo());
    this.lastMove.set(c.id, now);
    const r = await this.room(c.room);
    const people = await this.liveRoom(c.room);
    const a = people.get(c.login);
    if (!r || !a) return;
    // Si va caminando, no se regresa: termina el paso que está dando y desde
    // esa casilla sale el camino nuevo (el paso conserva su tiempo)
    let [fx, fy] = this.posOf(a);
    let lead: [number, number] | null = null;
    let t0 = now;
    if (a.path.length) {
      const k = Math.max(0, Math.floor((now - a.t0) / a.step));
      if (k < a.path.length) {
        lead = a.path[k];
        [fx, fy] = k === 0 ? [a.x, a.y] : a.path[k - 1];
        t0 = a.t0 + k * a.step;
      }
    }
    const grid = gridOf(r);
    // No se puede terminar donde otro está parado (o va a parar)
    const occupied = new Set<string>();
    for (const o of people.values()) {
      if (o.login === a.login) continue;
      const end = o.path.length ? o.path[o.path.length - 1] : [o.x, o.y];
      occupied.add(`${end[0]},${end[1]}`);
    }
    // Las salidas nunca se tapan: aunque alguien esté parado ahí, se puede cruzar
    for (const e of this.exitsFor(r)) for (let i = 0; i < (e.w ?? 1); i++) for (let j = 0; j < (e.d ?? 1); j++) occupied.delete(`${e.x + i},${e.y + j}`);
    // En la mina no se puede pasar ni pararse donde hay un monstruo
    for (const k of this.mining.monTiles(c.room)) occupied.add(k);
    const sx = lead ? lead[0] : fx;
    const sy = lead ? lead[1] : fy;
    const tail = straightPath(grid, { x: sx, y: sy }, { x, y }, occupied) ?? findPath(grid, { x: sx, y: sy }, { x, y }, occupied, true);
    if (!tail) return void (await undo());
    const path: Array<[number, number]> = lead ? [lead, ...tail] : tail;
    if (!path.length) return void (await undo());
    // Correr: pasos más cortos (el paso que ya va dando conserva su tiempo de antes)
    const base = isMineFloor(c.room) ? MINE_STEP_MS : STEP_MS;
    const step = run ? Math.round(base * RUN_FACTOR) : base;
    if (lead && step !== a.step) {
      // El paso en curso sigue desde donde iba (mismo avance), ya al ritmo nuevo
      t0 = now - ((now - t0) / a.step) * step;
    }
    a.step = step;
    const last = path[path.length - 1];
    const prev = path.length > 1 ? path[path.length - 2] : [fx, fy];
    const seat = grid.seats.get(`${last[0]},${last[1]}`);
    a.x = fx;
    a.y = fy;
    a.path = path;
    a.t0 = t0;
    a.dir = dirTo(last[0] - prev[0], last[1] - prev[1]);
    a.sit = seat ?? -1;
    a.emote = undefined;
    c.x = last[0];
    c.y = last[1];
    this.io.setConn(c);
    // Si estaba pescando y se va caminando, recoge la caña
    if (c.fs) this.fishing.leave(c);
    // En el casino: si se aleja de su banco del blackjack, deja el lugar
    if (c.room === CASINO_ROOM) {
      const k = this.casino.seatOf(c.login);
      if (k >= 0 && (BJ_STOOLS[k][0] !== last[0] || BJ_STOOLS[k][1] !== last[1])) this.casino.bjLeave(c.login);
    }
    this.toRoom(c.room, { t: "walk", login: c.login, from: [fx, fy], path, sit: a.sit, elapsed: now - t0, step: a.step, ...(q ? { q } : {}) });
    // Mina: algunas casillas hacen algo al pisarlas (las placas de runas)
    if (isMineFloor(c.room)) this.mining.walked(c, last[0], last[1], t0 + path.length * a.step - now);
    // Mundo abierto: si termina de caminar sobre una salida, cruza
    const seq = (this.exitSeq.get(c.login) ?? 0) + 1;
    this.exitSeq.set(c.login, seq);
    const ex = exitAt({ exits: this.exitsFor(r) }, last[0], last[1]);
    if (ex) {
      const room = c.room;
      setTimeout(() => {
        if (this.exitSeq.get(c.login) !== seq || c.room !== room) return;
        void this.useExit(c, ex);
      }, Math.max(0, t0 + path.length * a.step - now) + 60);
    }
  }

  // ════════════════════ mundo abierto ════════════════════
  private exitSeq = new Map<string, number>();
  /** Por qué puerta salió a su casa / granja (para regresar ahí) */
  private lastBack = new Map<string, { zone: string; at: [number, number] }>();

  /** Salidas de un lugar: las zonas traen las suyas; casas y granjas salen por su puerta */
  private exitsFor(r: Room): Exit[] {
    if (r.exits) return r.exits;
    if (isMineFloor(r.owner) || isZone(r.owner)) return [];
    const d = doorOf(r);
    if (isFarm(r.owner)) return isGreenhouse(r.owner) ? [] : [{ x: d.x, y: d.y, to: VALLE, at: [-1, -1], label: "Valle de las Granjas", kind: "door" }];
    // La casa de alguien: sale a su calle, frente a su puerta
    const lot = this.lots().findIndex((l) => l.login === r.owner);
    if (lot >= 0) {
      const sp = lotSpot(lot);
      return [{ x: d.x, y: d.y, to: sp.street, at: sp.front, label: "Salir a la calle", kind: "door" }];
    }
    return [{ x: d.x, y: d.y, to: BARRIO, at: [-1, -1], label: "Barrio de los Hogares", kind: "door" }];
  }

  /** Las casas del barrio en orden (la primera vez se arma con los cuartos que ya existen) */
  private lots(): Array<{ login: string; name: string }> {
    if (!this.meta.lots) {
      this.meta.lots = Object.entries(this.meta.rooms)
        .filter(([owner]) => !owner.startsWith("@"))
        .sort((a, b) => (a[1].at ?? 0) - (b[1].at ?? 0))
        .map(([login, r]) => ({ login, name: r.ownerName }));
      this.metaDirty = true;
    }
    return this.meta.lots;
  }

  /** Alguien nuevo en el mundo: se le da la siguiente casa (y se vuelve a armar su calle) */
  private ensureLot(login: string, name: string): void {
    const lots = this.lots();
    if (lots.some((l) => l.login === login)) return;
    lots.push({ login, name });
    this.metaDirty = true;
    const k = Math.floor((lots.length - 1) / LOTS_PER_STREET) + 1;
    // Su calle (y la anterior, que ahora tiene salida a la nueva) se rearman al entrar alguien
    for (const id of [streetId(k), streetId(k - 1)]) if (!this.live.get(id)?.size) this.rooms.delete(id);
  }

  /** La calle «owner» como la arma el código (sin lo que acomodaron los administradores) */
  private streetBase(owner: string): Room | null {
    const k = streetOf(owner);
    const lots = this.lots();
    if (!k || (k > 1 && lots.length <= (k - 1) * LOTS_PER_STREET)) return null;
    const residents: Array<Resident | null> = [];
    for (let i = 0; i < LOTS_PER_STREET; i++) {
      const l = lots[(k - 1) * LOTS_PER_STREET + i];
      residents.push(l ? { login: l.login, name: this.meta.rooms[l.login]?.ownerName ?? l.name, locked: !!this.meta.rooms[l.login]?.locked } : null);
    }
    return street(k, residents, lots.length > k * LOTS_PER_STREET);
  }

  /**
   * Una calle con lo acomodado encima: las casas (y los terrenos libres) siempre
   * las pone el código; lo demás es lo que dejaron los administradores.
   */
  private withLayout(base: Room, lay: ZoneLayout | undefined): Room {
    if (!lay) return base;
    const [RW, RD] = roomSize(base);
    const saved = Array.isArray(lay.items) ? lay.items : [];
    // Las fijas van con su número de siempre (1, 2, 3…): si un administrador movió
    // una (y sigue siendo la misma pieza en ese número), queda donde la dejó
    const fixed = base.items
      .filter((i) => this.streetFixed(i))
      .map((i, n) => {
        const moved = saved.find((m) => m && m.uid === n + 1 && m.id === i.id);
        const ok = moved && Number.isInteger(moved.x) && Number.isInteger(moved.y) && moved.x >= 0 && moved.y >= 0 && moved.x < RW && moved.y < RD;
        return { from: i.uid, it: ok ? { ...i, x: moved!.x, y: moved!.y } : i };
      });
    const newUid = new Map(fixed.map((f, n) => [f.from, n + 1]));
    const foot = new Set<string>();
    for (const { it: f } of fixed) {
      const def = furniDef(f.id);
      if (def) for (const [x, y] of footprint(def, f.x, f.y, f.r)) foot.add(`${x},${y}`);
    }
    const extra = saved.filter((i) => {
      const def = furniDef(i?.id);
      return !!def && !this.streetFixed(i) && !footprint(def, i.x, i.y, i.r).some(([x, y]) => foot.has(`${x},${y}`));
    });
    const items = mergeMagic(base, [...fixed.map(({ it }, n) => ({ ...it, uid: n + 1 })), ...extra.map((i, n) => ({ ...i, uid: fixed.length + n + 1 }))], lay);
    // Las puertas de las casas apuntan al número nuevo de su casa y la siguen
    const exits = shiftDoors(
      (base.exits ?? []).map((e) => (e.link && newUid.has(e.link.uid) ? { ...e, link: { ...e.link, uid: newUid.get(e.link.uid)! } } : e)),
      lay.doors,
    );
    return { ...base, ...applyTiles(base, lay.tiles), ...(lay.terrain ? applyTerrain(base, lay.terrain) : {}), items, exits: relinkExits(exits, items), nextUid: items.length + 1 };
  }

  /** Lo de una calle que no se mueve: las casas, los letreros de terreno libre y la piedra de viaje */
  private streetFixed(i: Pick<Placed, "id">): boolean {
    // (solo lo que pone el código en la calle: una fuente o un letrero que pongan
    // los administradores sí se puede mover y quitar)
    return /^wd_house_/.test(i.id) || i.id === "sale_sign" || i.id === "wd_stone";
  }

  /** La zona como viene de fábrica (para guardar solo lo que cambió del terreno) */
  private zoneBase(owner: string): Room | null {
    if (streetOf(owner)) return this.streetBase(owner);
    return ZONES[owner] ? ZONES[owner]() : null;
  }

  // ════════════════════ misiones diarias ════════════════════
  private seenMsg = new Map<string, WeakSet<object>>();
  private static QUEST_MSGS = new Set(["mn-die", "mn-items", "mn-chest", "mn-puzzle", "mn-boss", "fs-state", "fm-state"]);

  /** Lo que se le manda a alguien que cuenta para sus misiones */
  private observe(connId: string, msg: unknown): void {
    const m = msg as Record<string, unknown> | null;
    if (!m || typeof m !== "object" || !HotelCore.QUEST_MSGS.has(String(m.t))) return;
    const c = this.io.conns().find((x) => x.id === connId);
    if (!c || c.role !== "player") return;
    let seen = this.seenMsg.get(c.login);
    if (!seen) this.seenMsg.set(c.login, (seen = new WeakSet()));
    if (seen.has(m)) return;
    seen.add(m);
    const me = c.login;
    switch (m.t) {
      case "mn-die":
        if (m.by === me && !m.ally) {
          // En las tierras salvajes cuenta como cacería (y para el tutorial, como pelea)
          if (isWild(c.room)) {
            this.quest(me, "hunt");
            void this.tutorial(me, "kill");
          } else this.quest(me, "kill");
        }
        break;
      case "mn-items":
        if (m.fx && m.by === me) this.quest(me, "ore");
        break;
      case "mn-chest":
        this.quest(me, "chest");
        break;
      case "mn-puzzle":
        if (m.ev === "solved" && m.by === me) this.quest(me, "puzzle");
        break;
      case "mn-boss":
        if (m.ev === "down" && Array.isArray(m.top) && (m.top as Array<{ login: string }>).some((t) => t.login === me)) this.quest(me, "boss");
        break;
      case "fs-state":
        if (m.got) this.quest(me, "fish");
        break;
      case "fm-state": {
        const k = (m.did as { kind?: string } | undefined)?.kind;
        if (k === "harvest") this.quest(me, "harvest");
        else if (k === "plant") this.quest(me, "plant");
        break;
      }
    }
  }

  /** Sus misiones de hoy (si cambió el día, las nuevas) */
  private questsOf(p: Profile): QuestState {
    const day = questDay(this.io.now());
    if (!p.q || p.q.day !== day) {
      p.q = { day, list: dailyQuests(p.login, day) };
      this.dirtyProfiles.add(p.login);
    }
    return p.q;
  }

  /** Dónde anda alguien (en palabras) */
  placeName(owner: string): string {
    if (isMineFloor(owner)) return `Mina · piso ${floorOf(owner)}`;
    if (owner === MINA_ROOM) return "Entrada de la mina";
    if (isFarm(owner)) return "Una granja";
    if (isWorldZone(owner)) return WORLD_BY_ID[worldZoneOf(owner)]?.name ?? "El mundo";
    const r = this.rooms.get(owner);
    if (r?.name) return r.name;
    const m = this.meta.rooms[owner];
    return m ? `Casa de ${m.ownerName}` : "El club";
  }

  // ════════════════════ páginas públicas (perfil y rankings) ════════════════════

  /** Página pública: «/club/perfil/<usuario>» o «/club/ranking» */
  async publicPage(path: string): Promise<{ status: number; html: string }> {
    const m = /^\/club\/perfil\/([a-z0-9_]{2,25})\/?$/i.exec(path);
    if (m) {
      const login = m[1].toLowerCase();
      const stored = this.profiles.get(login) ?? (await this.io.store.get<Profile>(`p:${login}`));
      if (!stored || stored.hidePublic) return { status: 404, html: notFoundHtml() };
      const p = await this.profile(login, stored.name);
      const mine = p.mine as MineProfile | undefined;
      const s = await this.seasonNow();
      const all = this.seasonTop(s, 100000);
      const r = all.findIndex((x) => x.login === login);
      const g = await this.social.guild(p.guild);
      const cls = mine?.cls ? CLASS_BY_ID[mine.cls] : null;
      return {
        status: 200,
        html: profileHtml({
          login,
          name: p.name || login,
          title: this.titleName(p) ?? null,
          guild: g && g.members[login] ? { name: g.name, tag: g.tag } : null,
          since: p.createdAt || this.io.now(),
          cls: cls?.name ?? null,
          clv: mineLevel(mine?.cxp ?? 0),
          combat: mineLevel(mine?.cxp ?? 0),
          mining: mineLevel(mine?.mxp ?? 0),
          deepest: mine?.deepest ?? 0,
          kills: Object.values(mine?.kills ?? {}).reduce((a, b) => a + (b ?? 0), 0),
          bosses: Object.keys(mine?.bk ?? {}).map((id) => MON_BY_ID[id]?.name ?? id),
          fish: (p.fish as { caught?: number } | undefined)?.caught ?? 0,
          farmLv: p.farm ? levelOf(Number((p.farm as FarmProfile).xp) || 0) : 0,
          titles: titlesOf(this.titleSource(p)).length,
          season: { name: seasonName(s.key), rank: r >= 0 ? r + 1 : null, n: s.scores[login]?.n ?? 0 },
          pet: p.pet ?? null,
          online: this.io.conns().some((c) => c.login === login),
        }),
      };
    }
    if (/^\/club\/ranking\/?$/.test(path)) {
      const s = await this.seasonNow();
      const gi = (await this.social.guildIndex()) ?? {};
      return {
        status: 200,
        html: rankingHtml({
          season: { name: seasonName(s.key), top: this.seasonTop(s, 50) },
          guilds: Object.values(gi)
            .sort((a, b) => b.xp - a.xp || b.n - a.n)
            .slice(0, 20)
            .map((g) => ({ name: g.name, tag: g.tag, lv: guildLevel(g.xp), n: g.n })),
          hall: (this.meta.seasonHall ?? []).map((h) => ({ name: seasonName(h.key), top: h.top })),
        }),
      };
    }
    return { status: 404, html: notFoundHtml() };
  }

  // ════════════════════ tutorial e invitaciones ════════════════════

  /** Algo que cuenta para el tutorial */
  async tutorial(login: string, ev: TutEv): Promise<void> {
    const p = this.profiles.get(login);
    if (!p) return;
    p.tut ??= { i: 0, n: 0 };
    const t = p.tut;
    if (t.skip || t.i >= TUTORIAL.length) return;
    const step = TUTORIAL[t.i];
    if (step.ev !== ev) return;
    t.n++;
    this.dirtyProfiles.add(login);
    if (t.n >= step.goal) {
      t.i++;
      t.n = 0;
      this.casino.payTo(login, TUT_STEP_PAY, `tutorial: ${step.text}`);
      if (t.i >= TUTORIAL.length) {
        this.casino.payTo(login, TUT_DONE_PAY, "tutorial terminado");
        const piece = await this.mining.reward(login, p.name, { equip: 1 });
        this.toLogin(login, { t: "toast", ok: true, text: `🎓 ¡Terminaste el tutorial! +${TUT_DONE_PAY.toLocaleString("es-MX")}${piece ? ` y ${piece}` : ""}` });
        await this.payReferral(p);
      } else this.toLogin(login, { t: "toast", ok: true, text: `🎓 Paso cumplido: ${step.text} (+${TUT_STEP_PAY})` });
    }
    this.sendTutorial(login, p);
  }
  sendTutorial(login: string, p: Profile): void {
    const t = p.tut ?? { i: 0, n: 0 };
    this.toLogin(login, {
      t: "tut",
      i: t.i,
      n: t.n,
      done: !!t.skip || t.i >= TUTORIAL.length,
      steps: TUTORIAL.map((x) => ({ text: x.text, hint: x.hint, goal: x.goal })),
      stepPay: TUT_STEP_PAY,
      donePay: TUT_DONE_PAY,
    });
  }
  /** El invitado terminó el tutorial: premio para los dos */
  private async payReferral(p: Profile): Promise<void> {
    if (!p.ref || p.refPaid) return;
    p.refPaid = true;
    this.dirtyProfiles.add(p.login);
    const inv = await this.profile(p.ref, "");
    this.casino.payTo(p.login, REF_PAY, `invitación de ${inv.name || p.ref}`);
    this.casino.payTo(inv.login, REF_PAY, `invitaste a ${p.name || p.login}`);
    inv.refN = (inv.refN ?? 0) + 1;
    this.dirtyProfiles.add(inv.login);
    this.toLogin(p.login, { t: "toast", ok: true, text: `🎁 +${REF_PAY.toLocaleString("es-MX")} por venir invitado por ${inv.name || p.ref}` });
    this.toLogin(inv.login, { t: "toast", ok: true, text: `🎁 ¡${p.name || p.login} terminó el tutorial! +${REF_PAY.toLocaleString("es-MX")} por invitarlo` });
    if ((inv.refN ?? 0) >= 3) this.grantTitle(inv, "padrino");
  }
  private async setReferral(c: HConn, code: string, err: (t: string) => void): Promise<void> {
    const p = await this.profile(c.login, c.name);
    if (p.ref) return err("Ya pusiste quién te invitó");
    if (this.io.now() - (p.createdAt || 0) > REF_DAYS * 86400_000) return err(`Eso solo se puede en tus primeros ${REF_DAYS} días en el club`);
    const login = code.trim().replace(/^@/, "").toLowerCase();
    if (!LOGIN.test(login) || login === c.login) return err("Escribe bien el usuario de quien te invitó");
    const inv = this.profiles.get(login) ?? (await this.io.store.get<Profile>(`p:${login}`));
    if (!inv) return err("No encontramos a nadie con ese usuario en el club");
    if ((inv.createdAt || 0) >= (p.createdAt || 0)) return err("Esa cuenta es más nueva que la tuya");
    p.ref = login;
    this.dirtyProfiles.add(p.login);
    this.io.send(c.id, { t: "toast", ok: true, text: `Listo: cuando termines el tutorial, tú y ${inv.name || login} ganan ${REF_PAY.toLocaleString("es-MX")} cada uno` });
    if (p.tut && p.tut.i >= TUTORIAL.length) await this.payReferral(p);
    this.sendRef(c, p);
  }
  private sendRef(c: HConn, p: Profile): void {
    this.io.send(c.id, { t: "ref", by: p.ref ?? null, can: !p.ref && this.io.now() - (p.createdAt || 0) <= REF_DAYS * 86400_000, n: p.refN ?? 0, pay: REF_PAY, days: REF_DAYS });
  }

  // ════════════════════ temporadas ════════════════════

  private season: Season | null = null;
  private async seasonNow(): Promise<Season> {
    const key = seasonKey(this.io.now());
    if (this.season?.key === key) return this.season;
    this.season = (this.dirtyKeys.get(`ss:${key}`) as Season | undefined) ?? (await this.io.store.get<Season>(`ss:${key}`)) ?? { key, scores: {} };
    await this.closeSeasons(key);
    return this.season;
  }
  async seasonAdd(login: string, name: string, n: number): Promise<void> {
    const s = await this.seasonNow();
    const e = (s.scores[login] ??= { n: 0, name: name || login });
    e.n += n;
    if (name) e.name = name;
    this.dirtyKeys.set(`ss:${s.key}`, s);
  }
  /** Ranking de la temporada (los primeros) */
  private seasonTop(s: Season, k = 50) {
    return Object.entries(s.scores)
      .map(([login, e]) => ({ login, name: e.name, n: e.n }))
      .sort((a, b) => b.n - a.n)
      .slice(0, k);
  }
  /** Al empezar un mes: premios de la temporada anterior (una sola vez) */
  private async closeSeasons(cur: string): Promise<void> {
    const prev = (() => {
      const [y, m] = cur.split("-").map(Number);
      return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
    })();
    if (this.meta.seasonDone === prev || this.meta.seasonDone === cur) return;
    this.meta.seasonDone = prev;
    this.metaDirty = true;
    const old = await this.io.store.get<Season>(`ss:${prev}`);
    if (!old) return;
    const top = this.seasonTop(old, 10);
    this.meta.seasonHall = [{ key: prev, top: top.slice(0, 3) }, ...(this.meta.seasonHall ?? [])].slice(0, 12);
    for (const [i, e] of top.entries()) {
      if (e.n <= 0) continue;
      this.casino.payTo(e.login, SEASON_PRIZE[i], `temporada ${seasonName(prev)}: lugar ${i + 1}`);
      const p = await this.profile(e.login, e.name);
      if (i === 0) this.grantTitle(p, "campeon");
      if (i < 3) this.grantTitle(p, "podio");
    }
  }
  private async sendSeason(c: HConn): Promise<void> {
    const s = await this.seasonNow();
    const top = this.seasonTop(s);
    const all = this.seasonTop(s, 100000);
    const rank = all.findIndex((x) => x.login === c.login);
    const d = new Date(this.io.now() - 6 * 3600_000);
    const end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) + 6 * 3600_000;
    this.io.send(c.id, {
      t: "ss",
      key: s.key,
      name: seasonName(s.key),
      top,
      me: { rank: rank >= 0 ? rank + 1 : null, n: s.scores[c.login]?.n ?? 0 },
      players: all.length,
      endsIn: end - this.io.now(),
      prizes: SEASON_PRIZE,
      pts: SEASON_PTS,
      hall: (this.meta.seasonHall ?? []).map((h) => ({ name: seasonName(h.key), top: h.top })),
    });
  }

  // ════════════════════ mascotas ════════════════════

  private async sendPets(c: HConn): Promise<void> {
    const p = await this.profile(c.login, c.name);
    this.io.send(c.id, { t: "pets", cur: p.pet ?? null, have: p.pets ?? [], list: PETS });
  }
  private async petBuy(c: HConn, kind: string, err: (t: string) => void): Promise<void> {
    const d = PETS.find((x) => x.id === kind);
    if (!d) return err("No conocemos esa mascota");
    const p = await this.profile(c.login, c.name);
    if ((p.pets ?? []).includes(kind)) return err("Ya la tienes");
    if (!this.bank.ready) return err("La tienda de mascotas abre cuando el banco del club esté listo");
    const r = await this.bank.debit(c.login, d.price);
    if (!r.ok) return err(`Cuesta ${d.price.toLocaleString("es-MX")}: ${r.reason || "no te alcanza"}`);
    this.metaDirty = true;
    await this.tellBalances([c.login]);
    this.pushBank();
    p.pets = [...(p.pets ?? []), kind];
    this.dirtyProfiles.add(p.login);
    this.io.send(c.id, { t: "toast", ok: true, text: `🐾 ¡Adoptaste a ${d.name}!` });
    return this.petSet(c, kind, err);
  }
  private async petSet(c: HConn, kind: string | null, err: (t: string) => void): Promise<void> {
    const p = await this.profile(c.login, c.name);
    if (kind && !(p.pets ?? []).includes(kind)) return err("No tienes esa mascota");
    p.pet = kind;
    this.dirtyProfiles.add(p.login);
    if (c.room) {
      const a = (await this.liveRoom(c.room)).get(c.login);
      if (a) a.pet = kind ?? undefined;
      this.toRoom(c.room, { t: "av-pet", login: c.login, pet: kind });
    }
    await this.sendPets(c);
  }

  // ════════════════════ títulos ════════════════════

  private titleSource(p: Profile) {
    return { mine: p.mine, fish: p.fish, farm: p.farm, streakBest: p.qs?.best ?? 0, extra: p.titlesX ?? [] };
  }
  /** El texto del título que luce (si todavía lo tiene) */
  private titleName(p: Profile): string | undefined {
    if (!p.title) return undefined;
    if (!titlesOf(this.titleSource(p)).includes(p.title)) return undefined;
    return TITLE_BY_ID[p.title]?.name;
  }
  /** Dar un título especial (temporadas, gremios, eventos…) */
  // ════════════════════ exploración ════════════════════

  /** Lo que ya conoce: zonas pisadas y lugares descubiertos */
  private sendExplore(login: string, p: Profile): void {
    this.toLogin(login, { t: "ex", zv: p.zv ?? [], disc: p.disc ?? [] });
  }

  /** Pisó una zona del mundo: la primera vez se activa su piedra de viaje */
  private visitZone(login: string, p: Profile, zone: string): void {
    p.zv ??= [];
    if (!p.zv.includes(zone)) {
      p.zv.push(zone);
      this.dirtyProfiles.add(login);
      if (!TOWN_ZONES.has(zone)) this.toLogin(login, { t: "toast", ok: true, text: `🗺️ Nueva zona: ${WORLD_BY_ID[zone]?.name ?? zone}. Su piedra de viaje ya está activa.` });
    }
    this.sendExplore(login, p);
  }

  /** Llegó a un lugar con nombre: se revisa que de verdad esté ahí y se le premia */
  private async discover(c: HConn, id: string): Promise<void> {
    const poi = POI_BY_ID[id];
    if (!poi || !c.room || c.room !== poi.zone) return;
    const p = await this.profile(c.login, c.name);
    p.disc ??= [];
    if (p.disc.includes(id)) return;
    const a = (await this.liveRoom(c.room)).get(c.login);
    if (!a) return;
    const [x, y] = this.posOf(a);
    if (Math.hypot(x - poi.x, y - poi.y) > poi.r + 2.5) return;
    p.disc.push(id);
    this.dirtyProfiles.add(c.login);
    // Premio según lo difícil de la zona (las cuevas valen más; los secretos y tesoros traen cofre)
    const lv = WILD[poi.zone]?.lv[0] ?? WILD[worldZoneOf(poi.zone)]?.lv[0] ?? 3;
    const base = { lugar: 100, vista: 150, cueva: 200, secreto: 300, tesoro: 400 }[poi.kind];
    const coins = base + lv * (poi.kind === "lugar" ? 10 : 18);
    this.casino.payTo(c.login, coins, "exploración");
    const extra: string[] = [];
    if (poi.kind === "secreto" || poi.kind === "tesoro") {
      const { text } = await this.mining.treasure(c.login, c.name, poi.zone, poi.kind === "tesoro");
      extra.push(...text);
    }
    // ¿Ya descubrió toda la zona?
    const zone = worldZoneOf(poi.zone);
    const all = poisOf(zone);
    const done = all.length >= 3 && all.every((q) => p.disc!.includes(q.id));
    let bonus = 0;
    if (done) {
      bonus = 1000 + lv * 40;
      this.casino.payTo(c.login, bonus, "zona explorada");
    }
    void this.seasonAdd(c.login, c.name, poi.kind === "lugar" ? 3 : 6);
    if (p.disc.length >= 15) this.grantTitle(p, "trotamundos");
    if (POIS.every((q) => p.disc!.includes(q.id))) this.grantTitle(p, "cartografo");
    this.toLogin(c.login, {
      t: "ex-found",
      id,
      coins,
      items: extra,
      ...(done ? { zone: WORLD_BY_ID[zone]?.name ?? zone, bonus } : {}),
      n: all.filter((q) => p.disc!.includes(q.id)).length,
      of: all.length,
    });
    this.sendExplore(c.login, p);
  }

  grantTitle(p: Profile, id: string): void {
    p.titlesX ??= [];
    if (p.titlesX.includes(id)) return;
    p.titlesX.push(id);
    this.dirtyProfiles.add(p.login);
    this.toLogin(p.login, { t: "toast", ok: true, text: `🏅 ¡Nuevo título: «${TITLE_BY_ID[id]?.name ?? id}»! Póntelo en tu ficha de personaje (C)` });
  }
  private async sendTitles(c: HConn): Promise<void> {
    const p = await this.profile(c.login, c.name);
    const have = titlesOf(this.titleSource(p));
    this.io.send(c.id, { t: "titles", cur: p.title ?? null, list: ALL_TITLES.map((x) => ({ ...x, have: have.includes(x.id) })) });
  }
  private async setTitle(c: HConn, id: string | null, err: (t: string) => void): Promise<void> {
    const p = await this.profile(c.login, c.name);
    if (id && !titlesOf(this.titleSource(p)).includes(id)) return err("Todavía no tienes ese título");
    p.title = id;
    this.dirtyProfiles.add(p.login);
    const name = this.titleName(p);
    // Su avatar lo luce ya (en el cuarto donde está)
    if (c.room) {
      const a = (await this.liveRoom(c.room)).get(c.login);
      if (a) a.title = name;
      this.toRoom(c.room, { t: "av-title", login: c.login, title: name ?? null });
    }
    await this.sendTitles(c);
  }

  /** Sus misiones de la semana */
  private weekOf(p: Profile): WeekState {
    const wk = questWeek(this.io.now());
    if (!p.qw || p.qw.wk !== wk) {
      p.qw = { wk, list: weeklyQuests(p.login, wk) };
      this.dirtyProfiles.add(p.login);
    }
    return p.qw;
  }
  private streakOf(p: Profile): StreakState {
    p.qs ??= { n: 0, last: -9, best: 0 };
    // Se perdió (pasó más de un día sin cobrar las tres)
    if (p.qs.n && questDay(this.io.now()) - p.qs.last > 1) p.qs.n = 0;
    return p.qs;
  }

  /** Algo que cuenta para sus misiones («key»: zona o casa distinta) */
  private quest(login: string, ev: QuestEvent, key?: string): void {
    const p = this.profiles.get(login);
    if (!p) return;
    const q = this.questsOf(p);
    // Las de la semana cuentan aparte (sin «key»: las de zonas no son semanales)
    const w = this.weekOf(p);
    let wChanged = false;
    for (const s of w.list) {
      const d = WEEK_BY_ID[s.id];
      if (!d || s.claimed || d.ev !== ev || s.n >= d.goal) continue;
      s.n++;
      wChanged = true;
      if (s.n === d.goal) this.toLogin(login, { t: "toast", ok: true, text: `📜 ¡Misión semanal cumplida: ${d.title}! Cóbrala con la Capitana Ilse` });
    }
    if (key) {
      const list = ev === "explore" ? (q.seen ??= []) : ev === "visit" ? (q.homes ??= []) : null;
      if (list) {
        if (list.includes(key)) return;
        list.push(key);
      }
    }
    let changed = false;
    for (const s of q.list) {
      if (s.claimed || QUEST_BY_ID[s.id]?.ev !== ev) continue;
      const goal = questGoal(s);
      if (s.n >= goal) continue;
      s.n++;
      changed = true;
      if (s.n === goal) this.toLogin(login, { t: "toast", ok: true, text: `📜 ¡Misión cumplida: ${QUEST_BY_ID[s.id].title}! Cóbrala con la Capitana Ilse en Zedria` });
    }
    // Tutorial
    if (ev === "ore" || ev === "kill" || ev === "plant" || ev === "fish") void this.tutorial(login, ev);
    // Puntos de temporada
    const sp = SEASON_PTS[ev];
    if (sp) void this.seasonAdd(login, p.name, sp);
    // Puntos para su gremio por lo que hace
    const gx = ev === "boss" ? 25 : ev === "puzzle" ? 5 : ev === "chest" ? 3 : ev === "floor" ? 1 : 0;
    if (gx) void this.social.addGuildXp(p, gx);
    if (!changed && !wChanged) return;
    this.dirtyProfiles.add(login);
    this.sendQuests(login, p);
  }

  private sendQuests(login: string, p: Profile): void {
    const q = this.questsOf(p);
    const w = this.weekOf(p);
    const st = this.streakOf(p);
    // Lo que daría la racha si hoy cobra las tres (hoy cuenta como un día más)
    const next = st.last === questDay(this.io.now()) ? st.n : st.n + 1;
    this.toLogin(login, {
      t: "qs",
      day: q.day,
      bonus: !!q.bonus,
      bonusPay: streakBonus(next),
      streak: st.n,
      best: st.best,
      week: {
        bonus: !!w.bonus,
        bonusPay: WEEK_BONUS,
        left: (questWeek(this.io.now()) + 1) * 7 - 3 - questDay(this.io.now()),
        list: w.list.map((s) => ({ id: s.id, n: s.n, goal: WEEK_BY_ID[s.id]?.goal ?? 1, pay: WEEK_BY_ID[s.id]?.pay ?? 0, claimed: !!s.claimed, title: WEEK_BY_ID[s.id]?.title ?? s.id, desc: WEEK_BY_ID[s.id]?.desc ?? "", icon: WEEK_BY_ID[s.id]?.icon ?? "📜" })),
      },
      list: q.list.map((s) => ({ id: s.id, n: s.n, goal: questGoal(s), pay: questPay(s), claimed: !!s.claimed, title: QUEST_BY_ID[s.id]?.title ?? s.id, desc: questText(s), icon: QUEST_BY_ID[s.id]?.icon ?? "📜" })),
    });
  }

  /** Cobrar una misión: hay que ir con la Capitana Ilse (o al tablón de misiones) */
  private async questClaim(c: HConn, id: string, err: (t: string) => void): Promise<void> {
    const p = await this.profile(c.login, c.name);
    const q = this.questsOf(p);
    const wk = this.weekOf(p);
    const ws = WEEK_BY_ID[id] ? wk.list.find((x) => x.id === id) : undefined;
    const s = ws ? undefined : q.list.find((x) => x.id === id);
    if (!s && !ws) return err("Esa misión no es tuya");
    if (s?.claimed || ws?.claimed) return err("Esa ya la cobraste");
    if (s && s.n < questGoal(s)) return err("Todavía no la terminas");
    if (ws && ws.n < (WEEK_BY_ID[id]?.goal ?? 1)) return err("Todavía no la terminas");
    const r = c.room ? await this.room(c.room) : null;
    const a = c.room ? (await this.liveRoom(c.room)).get(c.login) : undefined;
    const [x, y] = a ? this.posOf(a) : [-99, -99];
    const group = ws ? (WEEK_BY_ID[id]?.group ?? "mundo") : (QUEST_BY_ID[id]?.group ?? "mundo");
    const close = (i: { x: number; y: number }) => Math.max(Math.abs(i.x - x), Math.abs(i.y - y)) <= 2;
    // La Capitana Ilse y el tablón cobran todas; Brom, Marina, Rosa y Aldric, las de su oficio
    const near = !!r?.items.some((i) => close(i) && (i.id === "wd_qboard" || npcTakes(i.id, group)));
    if (!near) {
      const who = NPCS.filter((n) => npcTakes(n.id, group) && n.group !== "all").map((n) => n.name);
      return err(`📜 Esa misión te la cobra la Capitana Ilse (junto a la fuente de Zedria)${who.length ? ` o ${who.join(" o ")}` : ""}`);
    }
    if (ws) {
      ws.claimed = true;
      void this.tutorial(c.login, "claim");
      let pay = WEEK_BY_ID[id].pay;
      let text = `📜 Cobraste «${WEEK_BY_ID[id].title}»: +${pay.toLocaleString("es-MX")} ${this.meta.currency}`;
      if (!wk.bonus && wk.list.every((x) => x.claimed)) {
        wk.bonus = true;
        pay += WEEK_BONUS;
        const piece = await this.mining.reward(c.login, c.name, { equip: 3 });
        text += ` · ¡${WEEK_BONUS.toLocaleString("es-MX")} extra por las tres de la semana${piece ? ` y ${piece}` : ""}!`;
      }
      this.casino.payTo(c.login, pay, `misión semanal: ${WEEK_BY_ID[id].title}`);
      void this.seasonAdd(c.login, c.name, 60);
      this.metaDirty = true;
      this.dirtyProfiles.add(c.login);
      this.io.send(c.id, { t: "toast", ok: true, text });
      this.sendQuests(c.login, p);
      return;
    }
    if (!s) return;
    s.claimed = true;
    void this.tutorial(c.login, "claim");
    if (currentEvent(this.io.now())?.festival) this.grantTitle(p, "festivo");
    let pay = questPay(s);
    let text = `📜 Cobraste «${QUEST_BY_ID[s.id]?.title}»: +${pay.toLocaleString("es-MX")} ${this.meta.currency}`;
    if (!q.bonus && q.list.every((x) => x.claimed)) {
      q.bonus = true;
      // Racha: días seguidos cobrando las tres (el premio extra crece)
      const st = this.streakOf(p);
      const today = questDay(this.io.now());
      st.n = st.last === today - 1 ? st.n + 1 : 1;
      st.last = today;
      st.best = Math.max(st.best, st.n);
      const extra = streakBonus(st.n);
      pay += extra;
      text += ` · ¡y ${extra.toLocaleString("es-MX")} extra por las tres del día! Racha: ${st.n} día${st.n === 1 ? "" : "s"}`;
      // Cada 7 días seguidos: una gema al azar
      if (st.n % 7 === 0) {
        const gem = await this.mining.reward(c.login, c.name, { gem: true });
        if (gem) text += ` · Premio de racha: ${gem}`;
      }
    }
    this.casino.payTo(c.login, pay, `misión: ${QUEST_BY_ID[s.id]?.title ?? id}`);
    void this.seasonAdd(c.login, c.name, 15);
    this.metaDirty = true;
    this.dirtyProfiles.add(c.login);
    this.io.send(c.id, { t: "toast", ok: true, text });
    this.sendQuests(c.login, p);
  }

  /** Cruzar una salida: a otra zona, a un edificio o a tu casa / granja */
  private async useExit(c: HConn, ex: Exit): Promise<void> {
    const err = (t: string) => this.io.send(c.id, { t: "error", text: t });
    const lock = this.mining.bossLock(c);
    if (lock) return err(lock);
    let to = ex.to;
    if (to === "~casa") to = c.login;
    else if (to === "~granja") to = farmId(c.login);
    // La casa de alguien que todavía no la estrena
    if (!isZone(to) && !isFarm(to) && !isWorldZone(to) && !isMineFloor(to) && to !== c.login && !(await this.room(to))) return err(`🏠 ${ex.label}: todavía está vacía`);
    if (ex.back && c.room) this.lastBack.set(c.login, { zone: c.room, at: ex.back });
    let at: [number, number] | undefined = ex.at[0] >= 0 ? ex.at : undefined;
    if (!at) {
      const b = this.lastBack.get(c.login);
      at = b && b.zone === to ? b.at : isWorldZone(to) ? spawnOf(to) : undefined;
    }
    // Saliendo de un local: aparece frente a la puerta de ese local, donde esté ahora
    // (los administradores pueden haber movido el edificio)
    if (ex.kind === "door" && c.room) {
      const dest = await this.room(to);
      const front = dest ? this.frontOfDoor(dest, c.room, c.login) : null;
      if (front) at = front;
    }
    await this.join(c, to, err, at);
  }

  /** En «r»: la casilla de enfrente de la puerta que lleva a «from» (null si no hay) */
  private frontOfDoor(r: Room, from: string, login: string): [number, number] | null {
    const e = this.exitsFor(r).find(
      (x) => x.kind === "door" && (x.to === from || (x.to === "~casa" && from === login) || (x.to === "~granja" && from === farmId(login))),
    );
    if (!e) return null;
    return e.back ?? [e.x, e.y + (e.d ?? 1)];
  }

  /** Una casilla que se pueda pisar cerca de (x, y), empezando por (x, y) */
  private walkableNear(r: Room, x: number, y: number): [number, number] | null {
    const [RW, RD] = roomSize(r);
    const g = gridOf(r);
    for (let rad = 0; rad <= 3; rad++)
      for (let dy = -rad; dy <= rad; dy++)
        for (let dx = -rad; dx <= rad; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          const a = x + dx;
          const b = y + dy;
          if (a >= 0 && b >= 0 && a < RW && b < RD && !g.blocked.has(`${a},${b}`) && !exitAt({ exits: this.exitsFor(r) }, a, b)) return [a, b];
        }
    return null;
  }

  /** ¿Puede ir directo ahí (sin caminar)? Casas desde el barrio, granjas desde el valle */
  private canJump(c: HConn, to: string): boolean {
    if (this.zoneAdmin(c.login)) return true;
    if (inMine(c.room) && inMine(to)) return true;
    if (isFarm(to)) return c.room === VALLE || (isFarm(c.room) && farmOwner(c.room!) === farmOwner(to));
    if (isZone(to) || isMineFloor(to) || isWorldZone(to)) return false;
    // El cuarto de alguien: desde el barrio (el directorio)
    return streetOf(c.room) > 0 || (isFarm(c.room) && farmOwner(c.room!) === c.login && to === c.login);
  }

  /** Piedra de viaje: parado junto a una, puedes ir a la de otra zona */
  private async travel(c: HConn, to: string, err: (t: string) => void): Promise<void> {
    const mine = to === "~casa" || to === "~granja" || to === "~calle";
    if (!c.room || (!isWorldZone(to) && !mine)) return err("Ese lugar no existe");
    if (to === c.room) return err("Ya estás aquí");
    const r = await this.room(c.room);
    const a = (await this.liveRoom(c.room)).get(c.login);
    if (!r || !a) return;
    const [x, y] = this.posOf(a);
    const stone = r.items.find((i) => i.id === "wd_stone" && Math.max(Math.abs(i.x - x), Math.abs(i.y - y)) <= 2);
    if (!stone) return err("🗿 Para viajar tienes que estar junto a una piedra de viaje");
    const lock = this.mining.bossLock(c);
    if (lock) return err(lock);
    // Destinos propios: tu habitación, tu granja y tu calle (frente a tu casa)
    if (to === "~casa") {
      if (c.room === c.login) return err("Ya estás en tu habitación");
      await this.join(c, c.login, err);
      this.io.send(c.id, { t: "traveled", to: c.login, name: "Tu habitación" });
      return;
    }
    if (to === "~granja") {
      const fid = farmId(c.login);
      if (c.room === fid) return err("Ya estás en tu granja");
      await this.join(c, fid, err);
      this.io.send(c.id, { t: "traveled", to: fid, name: "Tu granja" });
      return;
    }
    if (to === "~calle") {
      const lot = this.lots().findIndex((l) => l.login === c.login);
      if (lot < 0) return err("🏠 Todavía no tienes casa en el barrio");
      const sid = lotSpot(lot).street;
      const st = await this.room(sid);
      if (!st) return err("Tu calle no existe");
      // frente a tu puerta (donde esté tu casa ahora)
      const front = this.frontOfDoor(st, c.login, c.login) ?? lotSpot(lot).front;
      await this.join(c, sid, err, front);
      this.io.send(c.id, { t: "traveled", to: sid, name: "Tu calle" });
      return;
    }
    // Las piedras de viaje de las tierras salvajes se activan al llegar caminando la primera vez
    const tz = worldZoneOf(to);
    const pp = await this.profile(c.login, c.name);
    if (!TOWN_ZONES.has(tz) && !(pp.zv ?? []).includes(tz) && !this.zoneAdmin(c.login)) return err("🗺️ Todavía no conoces ese lugar: llega caminando una vez y su piedra de viaje se activa");
    const z = await this.room(to);
    if (!z) return err("Ese lugar no existe");
    // Aparece junto a la piedra de esa zona, donde esté ahora
    const dst = z.items.find((i) => i.id === "wd_stone");
    const sp = (dst && this.walkableNear(z, dst.x, dst.y + 1)) ?? STONE_SPAWN[to] ?? spawnOf(to);
    await this.join(c, to, err, sp);
    this.io.send(c.id, { t: "traveled", to, name: WORLD_BY_ID[worldZoneOf(to)]?.name ?? to });
  }

  /** Granjas que ya existían antes de la lista: se buscan una sola vez en lo guardado */
  private farmsScan: Promise<void> | null = null;
  private scanFarms(): Promise<void> {
    if (this.meta.farmsScanned || !this.io.store.list) return Promise.resolve();
    this.farmsScan ??= (async () => {
      try {
        const all = await this.io.store.list!<Profile>("p:");
        const farms = (this.meta.farms ??= {});
        for (const [k, p] of all) {
          const login = k.slice(2);
          const pr = this.profiles.get(login) ?? p;
          const f = pr?.farm;
          if (!f || !(Number(f.plots) > 0) || farms[login]) continue;
          farms[login] = {
            name: pr.name || login,
            plots: Number(f.plots) || 0,
            level: levelOf(Number(f.xp) || 0),
            animals: Array.isArray(f.animals) ? f.animals.length : 0,
            crops: Object.values(f.tiles ?? {}).filter((t) => t?.c).length,
            at: Number(f.day) * 40 * 60_000 || 0,
          };
        }
        this.meta.farmsScanned = true;
        this.metaDirty = true;
      } catch {
        this.farmsScan = null;
      }
    })();
    return this.farmsScan;
  }

  private async sendRooms(c: HConn): Promise<void> {
    await this.scanFarms();
    const count = (owner: string) => this.live.get(owner)?.size ?? this.io.conns().filter((x) => x.role === "player" && x.room === owner).length;
    const list = Object.entries(this.meta.rooms)
      .map(([owner, r]) => ({ owner, name: r.name, ownerName: r.ownerName, locked: r.locked, users: count(owner), at: r.at, likes: r.likes ?? 0 }))
      .sort((a, b) => b.users - a.users || b.likes - a.likes || b.at - a.at)
      .slice(0, 120);
    const zones = ZONE_LIST.map((z) => ({ ...z, users: count(z.id) }));
    const farms = Object.entries(this.meta.farms ?? {})
      .map(([login, f]) => ({ login, name: f.name, plots: f.plots, level: f.level, animals: f.animals, crops: f.crops, at: f.at, users: count(farmId(login)) + count(greenhouseId(login)) }))
      .sort((a, b) => b.users - a.users || b.level - a.level || b.plots - a.plots || b.at - a.at)
      .slice(0, 150);
    this.io.send(c.id, { t: "rooms", list, zones, farms });
  }

  private indexRoom(r: Room): void {
    this.meta.rooms[r.owner] = { name: r.name, ownerName: r.ownerName, at: this.io.now(), locked: r.locked, likes: r.likes?.length ?? 0 };
    this.metaDirty = true;
  }

  // ════════════════════ cosas del cuarto ════════════════════

  /** Prender o apagar un mueble (cualquiera que esté en el cuarto) */
  private async useItem(c: HConn, uid: number, err: (t: string) => void): Promise<void> {
    if (!c.room) return;
    const now = this.io.now();
    if (now - (this.lastUse.get(c.id) ?? 0) < 300) return;
    this.lastUse.set(c.id, now);
    const r = await this.room(c.room);
    const it = r?.items.find((i) => i.uid === uid);
    if (!r || !it) return;
    if (!furniDef(it.id)?.toggle) return err("Eso no se prende");
    it.on = !it.on;
    if (!r.zone) this.dirtyRooms.add(r.owner);
    this.toRoom(r.owner, { t: "item", uid, on: it.on });
  }

  private async like(c: HConn, err: (t: string) => void): Promise<void> {
    if (!c.room) return;
    if (c.room === c.login) return err("No puedes darle like a tu propio cuarto 😉");
    const r = await this.room(c.room);
    if (!r) return;
    if (r.zone) return err("Las zonas comunes no llevan likes");
    const likes = new Set(r.likes ?? []);
    const liked = !likes.has(c.login);
    if (liked) likes.add(c.login);
    else likes.delete(c.login);
    r.likes = [...likes].slice(-5000);
    this.dirtyRooms.add(r.owner);
    this.indexRoom(r);
    this.io.send(c.id, { t: "liked", owner: r.owner, liked });
    this.toRoom(r.owner, { t: "likes", owner: r.owner, count: r.likes.length });
  }

  /** El dueño saca a alguien de su cuarto (no puede volver en 10 min) */
  private async kick(c: HConn, login: string, err: (t: string) => void): Promise<void> {
    if (c.room !== c.login) return err("Solo puedes sacar gente de tu propio cuarto");
    if (!login || login === c.login) return;
    this.kicked.set(`${c.login}:${login}`, this.io.now() + KICK_MS);
    for (const v of this.io.conns()) {
      if (v.role !== "player" || v.login !== login || v.room !== c.login) continue;
      this.io.send(v.id, { t: "error", text: `${c.name} te sacó de su cuarto` });
      await this.join(v, v.login, () => undefined);
    }
    this.io.send(c.id, { t: "toast", ok: true, text: "Listo: no podrá entrar a tu cuarto en 10 minutos" });
  }

  /** Maquinitas: cuándo empezó cada quien su partida (para que el puntaje cuadre) */
  private arStart = new Map<string, { game: string; at: number }>();
  private arcadeMsg(c: HConn, t: string, msg: Record<string, unknown>, err: (t: string) => void): void {
    const game = String(msg.game ?? "");
    const info = ARCADE_BY_ID[game];
    if (!info || c.role !== "player" || !c.login) return;
    const tops = (this.meta.arcade ??= {});
    const bests = (this.meta.arcadeBest ??= {});
    const reply = (extra: Record<string, unknown> = {}) =>
      this.io.send(c.id, { t: "ar-top", game, top: (tops[game] ?? []).slice(0, 10), best: bests[game]?.[c.login] ?? 0, ...extra });
    if (t === "ar-top") return reply();
    if (t === "ar-start") {
      this.arStart.set(c.id, { game, at: Date.now() });
      return;
    }
    // ar-score: solo una vez por partida y que alcance el tiempo jugado
    const st = this.arStart.get(c.id);
    this.arStart.delete(c.id);
    const score = Math.floor(Number(msg.score));
    if (!st || st.game !== game || !Number.isFinite(score) || score <= 0) return reply();
    const secs = (Date.now() - st.at) / 1000;
    if (score > info.maxPerSec * secs + 1000) {
      err("Ese puntaje no cuadra con el tiempo jugado");
      return reply();
    }
    const mine = (bests[game] ??= {});
    const record = score > (mine[c.login] ?? 0);
    if (record) mine[c.login] = score;
    // que la lista de mejores no crezca sin fin
    const keys = Object.keys(mine);
    if (keys.length > 3000) for (const k of keys.sort((a, b) => mine[a] - mine[b]).slice(0, keys.length - 3000)) delete mine[k];
    const { list, rank } = addArcadeScore(tops[game] ?? [], { login: c.login, name: c.name || c.login, score, at: Date.now() });
    tops[game] = list;
    this.metaDirty = true;
    reply({ rank, record });
    // ¡Primer lugar! Se avisa en el cuarto
    if (rank === 1 && c.room) this.toRoom(c.room, { t: "toast", ok: true, text: `🕹️ ${c.name || c.login} hizo el récord de ${info.name}: ${score.toLocaleString("es-MX")}` });
  }

  /** Quién está conectado y en qué cuarto */
  private sendOnline(c: HConn): void {
    const seen = new Map<string, { login: string; name: string; room: string | null; roomName: string | null }>();
    for (const x of this.io.conns()) {
      if (x.role !== "player" || !x.login) continue;
      const prev = seen.get(x.login);
      if (prev && prev.room) continue;
      seen.set(x.login, { login: x.login, name: x.name, room: x.room ?? null, roomName: x.room ? this.meta.rooms[x.room]?.name ?? ZONE_LIST.find((z) => z.id === x.room)?.name ?? null : null });
    }
    this.io.send(c.id, { t: "online", list: [...seen.values()].slice(0, 300) });
  }

  private async editRoom(c: HConn, t: string, msg: Record<string, unknown>, err: (t: string) => void): Promise<void> {
    // En su granja (o su invernadero) construye con sus propias reglas
    if (await this.farming.edit(c, t, msg, err)) return;
    // Zonas comunes: las acomodan los administradores
    if (isZone(c.room) || isWorldZone(c.room)) return this.editZone(c, t, msg, err);
    if (c.room !== c.login) return err("Solo puedes cambiar tu propio cuarto");
    const r = await this.room(c.login);
    if (!r) return;
    const p = await this.profile(c.login, c.name);
    const rot = toRot;
    if (t === "place") {
      const id = String(msg.id ?? "");
      const def = furniDef(id);
      if (!def) return err("Ese mueble no existe");
      if (def.farm) return err("Eso va en tu granja");
      // Cuenta también lo que tiene puesto en su granja
      const free = (p.owned[id] ?? 0) - (placedCounts(r)[id] ?? 0) - (farmPlaced(p.farm)[id] ?? 0);
      if (free <= 0) return err("Ya pusiste todos los que tienes (cuenta tu granja): compra otro en la tienda");
      if (r.items.length >= 120) return err("Tu cuarto ya está lleno (120 cosas)");
      const x = Number(msg.x);
      const y = Number(msg.y);
      const why = Number.isInteger(x) && Number.isInteger(y) ? placeError(r, id, x, y, rot(msg.r)) || (await this.onPeople(r, id, x, y, rot(msg.r))) : "Lugar inválido";
      if (why) return err(why);
      r.items.push({ uid: r.nextUid++, id, x, y, r: rot(msg.r) });
    } else if (t === "move-item") {
      const it = r.items.find((i) => i.uid === Number(msg.uid));
      if (!it) return;
      const x = Number(msg.x);
      const y = Number(msg.y);
      const rr = rot(msg.r);
      const why = Number.isInteger(x) && Number.isInteger(y) ? placeError(r, it.id, x, y, rr, it.uid) || (await this.onPeople(r, it.id, x, y, rr)) : "Lugar inválido";
      if (why) return err(why);
      // En otro lugar ya no tiene los mismos vecinos: vuelve a su capa normal
      if (it.x !== x || it.y !== y) delete it.z;
      it.x = x;
      it.y = y;
      it.r = rr;
    } else if (t === "layer-item") {
      // Cuál se ve enfrente cuando dos cosas quedan juntas
      const it = r.items.find((i) => i.uid === Number(msg.uid));
      if (!it) return;
      if ("o" in msg) {
        // Pared divisoria: al frente, al centro o atrás de su casilla
        if (!SHIFT_RE.test(it.id)) return;
        const o = toShift(msg.o);
        if (o) it.o = o;
        else delete it.o;
      } else {
        const z = toZ(msg.z);
        if (z) it.z = z;
        else delete it.z;
      }
    } else if (t === "pick") {
      r.items = r.items.filter((i) => i.uid !== Number(msg.uid));
    } else if (t === "wall-paint") {
      // Pintar casillas de pared con otros tapices que tenga (o borrar lo pintado)
      if (msg.clear === true) delete r.wallTiles;
      else {
        const [RW, RD] = roomSize(r);
        const wl = msg.wall;
        let id: string | null = null;
        let tint = "";
        if (typeof wl === "string") {
          const def = ITEM_BY_ID[wl];
          if (!def || def.kind !== "wall" || ("zone" in def && def.zone)) return err("Ese tapiz no existe");
          if (!this.owns(p, wl)) return err("Primero cómpralo en la tienda");
          id = wl;
          tint = "tint" in def && def.tint && isHex(msg.tint) ? (msg.tint as string).toLowerCase() : "";
        } else if (wl !== null) return;
        const cells = Array.isArray(msg.cells) ? msg.cells.slice(0, 200) : [];
        const tiles = { ...(r.wallTiles ?? {}) };
        for (const cell of cells) {
          if (!Array.isArray(cell)) continue;
          const side = cell[0];
          const i = Number(cell[1]);
          if ((side !== "l" && side !== "r") || !Number.isInteger(i) || i < 0 || i >= (side === "l" ? RD : RW)) continue;
          // Igual que la pared de ese lado: es como borrar
          const baseId = side === "l" ? r.wall : r.wallR ?? r.wall;
          const baseTint = side === "l" ? r.wallTint : r.wallRTint ?? (baseId === r.wall ? r.wallTint : undefined);
          if (!id || (id === baseId && (tint || undefined) === baseTint)) delete tiles[`${side}${i}`];
          else tiles[`${side}${i}`] = id + tint;
        }
        if (Object.keys(tiles).length) r.wallTiles = tiles;
        else delete r.wallTiles;
      }
    } else if (t === "floor-paint") {
      // Pintar casillas del piso con otros pisos que tenga (o borrar lo pintado)
      if (msg.clear === true) delete r.tiles;
      else {
        const [RW, RD] = roomSize(r);
        const fl = msg.floor;
        let val: string | null = null;
        if (typeof fl === "string") {
          const def = ITEM_BY_ID[fl];
          if (!def || def.kind !== "floor" || ("zone" in def && def.zone)) return err("Ese piso no existe");
          if (!this.owns(p, fl)) return err("Primero cómpralo en la tienda");
          val = fl + ("tint" in def && def.tint && isHex(msg.tint) ? (msg.tint as string).toLowerCase() : "");
          // Igual que el piso del cuarto: es como borrar
          if (fl === r.floor && !(isHex(msg.tint) && msg.tint !== r.floorTint && "tint" in def && def.tint)) val = null;
        } else if (fl !== null) return;
        const cells = Array.isArray(msg.cells) ? msg.cells.slice(0, 400) : [];
        const tiles = { ...(r.tiles ?? {}) };
        for (const cell of cells) {
          if (!Array.isArray(cell)) continue;
          const x = Number(cell[0]);
          const y = Number(cell[1]);
          if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= RW || y >= RD) continue;
          if (val) tiles[`${x},${y}`] = val;
          else delete tiles[`${x},${y}`];
        }
        if (Object.keys(tiles).length) r.tiles = tiles;
        else delete r.tiles;
      }
    } else if (t === "room-set") {
      if (typeof msg.name === "string") r.name = cleanSay(msg.name).slice(0, 40) || r.name;
      for (const k of ["floor", "wall"] as const) {
        const v = msg[k];
        if (typeof v !== "string") continue;
        const def = ITEM_BY_ID[v];
        if (!def || def.kind !== k || ("zone" in def && def.zone)) continue;
        if (!this.owns(p, v)) return err("Primero cómpralo en la tienda");
        r[k] = v;
      }
      // Pared derecha distinta (null = igual que la izquierda)
      if (msg.wallR === null) delete r.wallR;
      else if (typeof msg.wallR === "string") {
        const def = ITEM_BY_ID[msg.wallR];
        if (def && def.kind === "wall" && !("zone" in def && def.zone)) {
          if (!this.owns(p, msg.wallR)) return err("Primero cómpralo en la tienda");
          r.wallR = msg.wallR;
        }
      }
      // Colores (null = el de fábrica)
      for (const k of ["floorTint", "wallTint", "wallRTint", "trimTint"] as const) {
        if (msg[k] === null) delete r[k];
        else if (isHex(msg[k])) r[k] = (msg[k] as string).toLowerCase();
      }
      // Moldura (null = sin moldura): son gratis
      if (msg.trim === null) delete r.trim;
      else if (typeof msg.trim === "string" && TRIM_BY_ID[msg.trim]) r.trim = msg.trim;
      if (typeof msg.locked === "boolean") r.locked = msg.locked;
      this.indexRoom(r);
      // Si lo cierra, los visitantes se van a su propio cuarto
      if (r.locked) {
        for (const v of this.io.conns()) {
          if (v.role !== "player" || v.room !== r.owner || v.login === r.owner) continue;
          this.io.send(v.id, { t: "error", text: `${r.ownerName} cerró su cuarto` });
          await this.join(v, v.login, () => undefined);
        }
      }
    }
    this.dirtyRooms.add(r.owner);
    this.toRoom(r.owner, { t: "room-update", room: r });
  }

  /**
   * Si «it» tiene puerta: ¿su puerta (y donde apareces al salir) cabría en (x, y)?
   * Tiene que quedar dentro de la zona, en piso que se pisa y sin nada encima.
   */
  private doorFitError(r: Room, it: Placed, x: number, y: number): string {
    const doors = (r.exits ?? []).filter((e) => e.link?.uid === it.uid);
    if (!doors.length) return "";
    const [RW, RD] = roomSize(r);
    const noWalk = new Set(r.noWalk ?? []);
    const covered = new Set<string>();
    for (const p of r.items) {
      if (p.uid === it.uid) continue;
      const pd = furniDef(p.id);
      if (pd && !pd.rug) for (const [a, b] of footprint(pd, p.x, p.y, p.r)) covered.add(`${a},${b}`);
    }
    for (const e of doors) {
      const l = e.link!;
      const cells: Array<[number, number]> = [[x + l.dx, y + l.dy], l.bdx !== undefined && l.bdy !== undefined ? [x + l.bdx, y + l.bdy] : [x + l.dx, y + l.dy + 1]];
      for (const [a, b] of cells) {
        if (a < 0 || b < 0 || a >= RW || b >= RD) return "La puerta quedaría fuera de la zona";
        if (noWalk.has(`${a},${b}`)) return "La puerta quedaría en el agua";
        if (covered.has(`${a},${b}`)) return "Hay algo enfrente de la puerta: muévelo primero";
      }
    }
    return "";
  }

  /** ¿Puede acomodar las zonas comunes? (los administradores) */
  private zoneAdmin(login: string): boolean {
    return rankOf(this.roleOf(login)) >= 2;
  }

  /**
   * Un administrador acomoda una zona común: mover, girar, quitar o poner cosas
   * (cualquier mueble, gratis). Lo que el juego usa en un lugar fijo no se mueve.
   */
  private async editZone(c: HConn, t: string, msg: Record<string, unknown>, err: (t: string) => void): Promise<void> {
    if (!this.zoneAdmin(c.login)) return err("Solo los administradores pueden acomodar las zonas");
    const owner = c.room!;
    const r = await this.room(owner);
    if (!r) return;
    const locked = streetOf(owner) ? new Set(r.items.filter((i) => this.streetFixed(i)).map((i) => i.uid)) : zoneLocked(owner);
    // Las que ni siquiera se mueven (las mesas del casino); las demás fijas sí se mueven
    const pinned = streetOf(owner) ? new Set<number>() : zonePinned(owner);
    const rot = toRot;
    const fits = (id: string, x: number, y: number, rr: Rot, self = -1) => zoneFitError(r, id, x, y, rr, self);
    if (t === "place") {
      const id = String(msg.id ?? "");
      const def = furniDef(id);
      if (!def) return err("Ese mueble no existe");
      // En el mundo abierto también se vale la decoración de granja (árboles, cercas, flores…)
      if (def.farm && !r.world) return err("Eso es de la granja");
      if (r.items.length >= (r.world ? 1500 : 300)) return err("La zona ya está muy llena");
      const x = Number(msg.x);
      const y = Number(msg.y);
      const why = fits(id, x, y, rot(msg.r)) || (await this.onPeople(r, id, x, y, rot(msg.r)));
      if (why) return err(why);
      r.items.push({ uid: r.nextUid++, id, x, y, r: rot(msg.r), ...(def.toggle ? { on: true } : {}) });
    } else if (t === "move-item") {
      const it = r.items.find((i) => i.uid === Number(msg.uid));
      if (!it) return;
      if (pinned.has(it.uid)) return err("Esa pieza no se mueve: el juego la usa justo ahí");
      const x = Number(msg.x);
      const y = Number(msg.y);
      // Las fijas (edificios con puerta, piedra de viaje, fuente…) se mueven pero no se giran:
      // su puerta siempre queda al frente
      const rr = locked.has(it.uid) ? it.r : rot(msg.r);
      const why = fits(it.id, x, y, rr, it.uid) || this.doorFitError(r, it, x, y) || (it.x !== x || it.y !== y ? await this.onPeople(r, it.id, x, y, rr) : "");
      if (why) return err(why);
      if (it.x !== x || it.y !== y) delete it.z;
      it.x = x;
      it.y = y;
      it.r = rr;
      // Su puerta (la casilla para entrar) se va con él
      if (r.exits?.some((e) => e.link?.uid === it.uid)) r.exits = relinkExits(r.exits, r.items);
    } else if (t === "layer-item") {
      const it = r.items.find((i) => i.uid === Number(msg.uid));
      if (!it) return;
      if ("o" in msg) {
        if (!SHIFT_RE.test(it.id)) return;
        const o = toShift(msg.o);
        if (o) it.o = o;
        else delete it.o;
      } else {
        const z = toZ(msg.z);
        if (z) it.z = z;
        else delete it.z;
      }
    } else if (t === "door-shift") {
      // Correr la entrada de un edificio a lo largo de su frente (una casilla)
      const it = r.items.find((i) => i.uid === Number(msg.uid));
      const def = it ? furniDef(it.id) : null;
      const step = Number(msg.d) > 0 ? 1 : -1;
      if (!it || !def || !r.exits?.some((e) => e.link?.uid === it.uid)) return err("Eso no tiene entrada");
      const [w] = rotSize(def, it.r);
      const prev = r.exits;
      const next = prev.map((e) => {
        if (e.link?.uid !== it.uid) return e;
        const dx = e.link.dx + step;
        return { ...e, link: { ...e.link, dx, ...(e.link.bdx !== undefined ? { bdx: dx } : {}) } };
      });
      if (next.some((e) => e.link?.uid === it.uid && (e.link.dx < 0 || e.link.dx >= w))) return err("La entrada ya está en la orilla del edificio");
      r.exits = next;
      const why = this.doorFitError(r, it, it.x, it.y);
      if (why) {
        r.exits = prev;
        return err(why);
      }
      r.exits = relinkExits(r.exits, r.items);
    } else if (t === "pick") {
      const uid = Number(msg.uid);
      if (locked.has(uid)) return err("Esa pieza no se quita: el juego la usa");
      const it = r.items.find((i) => i.uid === uid);
      if (!it) return;
      // Lo que hace funcionar la zona (la bajada a la mina, los puestos…) no se puede quitar si es el último
      const needed = ["mn_entrance", "mn_elevator", "mn_smith", "mn_guild", "fish_stall", "tackle_stall", "kr_screen", "kr_jukebox"];
      if (needed.includes(it.id) && r.items.filter((i) => i.id === it.id).length <= 1) return err("Esa no se puede quitar: es la única y la zona la necesita (muévela)");
      r.items = r.items.filter((i) => i.uid !== uid);
    } else if (t === "floor-paint") {
      // Terreno: cualquier piso (gratis); «null» regresa la casilla al piso base de la zona
      const [RW, RD] = roomSize(r);
      const fl = msg.floor;
      let val: string | null = null;
      if (typeof fl === "string") {
        const def = ITEM_BY_ID[fl];
        if (!(def && def.kind === "floor") && !EXTRA_TILES.includes(fl)) return err("Ese piso no existe");
        const tint = def && "tint" in def && def.tint && isHex(msg.tint) ? (msg.tint as string).toLowerCase() : "";
        val = fl === r.floor && !tint ? null : fl + tint;
      } else if (fl !== null) return;
      const cells = Array.isArray(msg.cells) ? msg.cells.slice(0, 600) : [];
      const tiles = { ...(r.tiles ?? {}) };
      for (const cell of cells) {
        if (!Array.isArray(cell)) continue;
        const x = Number(cell[0]);
        const y = Number(cell[1]);
        if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= RW || y >= RD) continue;
        if (val) tiles[`${x},${y}`] = val;
        else delete tiles[`${x},${y}`];
      }
      r.tiles = tiles;
      const base = this.zoneBase(owner);
      if (base) Object.assign(r, applyTiles(base, tilesDiff(base, r)));
    } else if (t === "terrain-paint") {
      const e = this.paintTerrain(r, msg);
      if (e) return err(e);
    } else if (t === "zone-reset") {
      // Como venía de fábrica
      if (this.meta.zones) delete this.meta.zones[owner];
      this.metaDirty = true;
      this.rooms.delete(owner);
      const fresh = await this.room(owner);
      if (!fresh) return;
      // Mismo objeto para quien ya lo tenga (la mina guarda la entrada)
      r.items = fresh.items;
      r.exits = fresh.exits;
      r.nextUid = fresh.nextUid;
      r.tiles = fresh.tiles;
      r.noWalk = fresh.noWalk;
      r.heights = fresh.heights;
      r.ramps = fresh.ramps;
      r.rampStyle = fresh.rampStyle;
      this.rooms.set(owner, r);
      if (owner === MINA_ROOM) this.mining.setEntry(r);
      this.toRoom(owner, { t: "room-update", room: r });
      this.io.send(c.id, { t: "toast", ok: true, text: "La zona quedó como venía de fábrica" });
      return;
    } else return err("En las zonas solo se acomodan las cosas y se pinta el terreno");
    const fab = this.zoneBase(owner);
    const diff = fab ? tilesDiff(fab, r) : undefined;
    const terrain = fab && terrainChanged(fab, r) ? { terrain: terrainOf(r) } : {};
    // Dónde quedó cada entrada a lo largo de su edificio (si alguna se corrió)
    const doors: Record<string, number> = {};
    for (const e of r.exits ?? []) if (e.link) doors[String(e.link.uid)] = e.link.dx;
    this.meta.zones = {
      ...(this.meta.zones ?? {}),
      [owner]: { items: r.items.map((i) => ({ ...i })), nextUid: r.nextUid, at: this.io.now(), by: c.login, magic: MAGIC_V, ...(ZONE_REV[owner] ? { rev: ZONE_REV[owner] } : {}), ...(diff && Object.keys(diff).length ? { tiles: diff } : {}), ...terrain, ...(Object.keys(doors).length ? { doors } : {}) },
    };
    this.metaDirty = true;
    this.toRoom(owner, { t: "room-update", room: r });
  }

  /**
   * Relieve de una zona: subir/bajar casillas un nivel, nivelarlas, poner o quitar
   * escaleras (cortas o largas, del estilo que sea). Devuelve el error o "".
   */
  private paintTerrain(r: Room, msg: Record<string, unknown>): string {
    const [RW, RD] = roomSize(r);
    const op = msg.op;
    const cells: Array<[number, number]> = [];
    for (const cell of Array.isArray(msg.cells) ? msg.cells.slice(0, 600) : []) {
      if (!Array.isArray(cell)) continue;
      const x = Number(cell[0]);
      const y = Number(cell[1]);
      if (Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < RW && y < RD) cells.push([x, y]);
    }
    if (!cells.length) return "";
    const heights = { ...(r.heights ?? {}) };
    const ramps = { ...(r.ramps ?? {}) };
    const rampStyle = { ...(r.rampStyle ?? {}) };
    const door = doorOf(r);
    const blockedTile = (x: number, y: number) => (x === door.x && y === door.y) || !!r.exits?.some((e) => x >= e.x && y >= e.y && x < e.x + (e.w ?? 1) && y < e.y + (e.d ?? 1));
    const setH = (k: string, h: number) => {
      if (h > 0) heights[k] = Math.min(MAX_LEVEL, h);
      else delete heights[k];
    };
    const unramp = (k: string) => {
      delete ramps[k];
      delete rampStyle[k];
    };
    if (op === "up" || op === "down" || op === "level") {
      const lv = Number(msg.level);
      if (op === "level" && !(Number.isInteger(lv) && lv >= 0 && lv <= MAX_LEVEL)) return "Nivel inválido";
      let skipped = false;
      for (const [x, y] of cells) {
        const k = `${x},${y}`;
        const h = heights[k] ?? 0;
        const nh = op === "up" ? Math.min(MAX_LEVEL, h + 1) : op === "down" ? Math.max(0, h - 1) : lv;
        if (nh > 0 && blockedTile(x, y)) {
          skipped = true;
          continue;
        }
        setH(k, nh);
        unramp(k);
      }
      if (skipped && cells.length === 1) return "La entrada y las salidas se quedan a nivel del piso";
    } else if (op === "stairs") {
      const dir = Number(msg.dir);
      if (!(Number.isInteger(dir) && dir >= 0 && dir <= 3)) return "Dirección inválida";
      const style = typeof msg.style === "string" && STAIR_IDS.has(msg.style) ? msg.style : "piedra";
      const long = !!msg.long && !!STAIR_STYLES.find((s) => s.id === style)?.long;
      const [dx, dy] = RAMP_DIRS[dir];
      const n = long ? 2 : 1;
      let made = 0;
      for (const [x, y] of cells.slice(0, 8)) {
        const top = `${x + dx * n},${y + dy * n}`;
        const ht = heights[top] ?? 0;
        if (ht < 1) continue;
        for (let i = 0; i < n; i++) {
          const cx = x + dx * i;
          const cy = y + dy * i;
          if (cx < 0 || cy < 0 || cx >= RW || cy >= RD) continue;
          const k = `${cx},${cy}`;
          setH(k, ht - 1);
          ramps[k] = dir;
          rampStyle[k] = long ? `${style}~${i ? "b" : "a"}` : style;
        }
        made++;
      }
      if (!made) return long ? "La escalera larga necesita algo más alto dos casillas adelante" : "La escalera necesita algo más alto justo adelante (hacia donde sube)";
    } else if (op === "unstairs") {
      for (const [x, y] of cells) unramp(`${x},${y}`);
    } else return "";
    r.heights = heights;
    r.ramps = ramps;
    r.rampStyle = rampStyle;
    return "";
  }

  /** ¿Hay alguien parado donde va el mueble? (los tapetes sí se pueden poner) */
  private async onPeople(r: Room, id: string, x: number, y: number, rr: ReturnType<typeof toRot>): Promise<string> {
    const def = furniDef(id);
    if (!def || def.rug) return "";
    const tiles = new Set(footprint(def, x, y, rr).map(([a, b]) => `${a},${b}`));
    // Cuenta dónde se queda cada quien (si solo va pasando, no estorba)
    for (const a of (await this.liveRoom(r.owner)).values()) {
      const end = a.path.length ? a.path[a.path.length - 1] : [a.x, a.y];
      if (tiles.has(`${end[0]},${end[1]}`)) return "Hay alguien parado ahí";
    }
    return "";
  }

  // ════════════════════ casino ════════════════════

  private async casinoMsg(c: HConn, t: string, msg: Record<string, unknown>, err: (t: string) => void): Promise<void> {
    if (c.room !== CASINO_ROOM) return err("Eso solo se puede en el casino");
    const now = this.io.now();
    // Sin metralleta de clics
    if (now - (this.lastUse.get(`c:${c.id}`) ?? 0) < 150) return;
    this.lastUse.set(`c:${c.id}`, now);
    const p = await this.profile(c.login, c.name);
    const amount = Math.floor(Number(msg.amount));
    switch (t) {
      case "rl-bet":
        return this.casino.rlBet(c.login, p.name, String(msg.k ?? ""), amount, err);
      case "rl-clear":
        return this.casino.rlClear(c.login, err);
      case "bj-sit": {
        const seat = Number(msg.seat);
        if (!this.casino.bjSit(c.login, p.name, seat, err)) return;
        // Camina a su banco (si ya está ahí, no pasa nada)
        const [x, y] = BJ_STOOLS[seat];
        this.lastMove.delete(c.id);
        await this.move(c, x, y);
        return;
      }
      case "bj-leave":
        return this.casino.bjLeave(c.login);
      case "bj-bet":
        return this.casino.bjBet(c.login, amount, err);
      case "bj-act":
        return this.casino.bjAct(c.login, String(msg.a ?? ""), err);
      case "sl-spin": {
        const uid = Number(msg.uid);
        const r = await this.room(CASINO_ROOM);
        const it = r?.items.find((i) => i.uid === uid);
        if (!it || it.id !== "slot_machine") return err("Esa máquina no existe");
        // La máquina se prende mientras alguien juega en ella
        if (!it.on && r) {
          it.on = true;
          this.toRoom(CASINO_ROOM, { t: "item", uid, on: true });
        }
        return this.casino.slSpin(c.login, p.name, uid, amount, err);
      }
    }
  }

  // ════════════════════ compras ════════════════════

  private async buy(c: HConn, id: string, err: (t: string) => void, to = ""): Promise<void> {
    if (!forSale(id, this.meta.overrides)) return err("Eso no está a la venta");
    const price = priceOf(id, this.meta.overrides);
    if (price <= 0) return err("Eso es gratis: ya lo tienen todos");
    const p = await this.profile(c.login, c.name);
    const def = ITEM_BY_ID[id];
    // Regalo: para otra persona (paga quien regala)
    const gift = !!to && to !== c.login;
    if (gift && !LOGIN.test(to)) return err("Ese nombre de usuario no es válido");
    const who = gift ? await this.profile(to, "") : p;
    // La ropa y los estilos se tienen una vez
    if (def.kind !== "furni" && (who.owned[id] ?? 0) > 0) return err(gift ? `${who.name || to} ya lo tiene` : "Ya lo tienes");
    const mine = this.meta.orders.filter((o) => o.login === c.login);
    if (mine.length >= MAX_PENDING) return err("Tienes muchas compras pendientes: espera a que se cobren");
    if (def.kind !== "furni" && this.meta.orders.some((o) => o.item === id && (o.to ?? o.login) === who.login)) return err("Ya está pedido: falta que se cobre");
    // Si sabemos su saldo (contando lo pendiente) y no le alcanza, ni se pide
    const pendingTotal = mine.reduce((s, o) => s + o.price, 0);
    if (p.balance !== null && p.balance - pendingTotal < price) {
      return err(`No te alcanza: cuesta ${price.toLocaleString("es-MX")} y tienes ${Math.max(0, p.balance - pendingTotal).toLocaleString("es-MX")} disponibles`);
    }
    const order: Order = {
      id: ++this.meta.seq,
      login: c.login,
      name: p.name,
      item: id,
      price,
      at: this.io.now(),
      kind: gift ? "gift" : "buy",
      ...(gift ? { to: who.login, toName: who.name || to } : {}),
    };
    this.meta.orders.push(order);
    this.metaDirty = true;
    this.toLogin(c.login, { t: "orders", orders: this.meta.orders.filter((o) => o.login === c.login), hostOnline: this.moneyOnline() });
    if (!this.bank.ready) this.toHost({ t: "orders", items: [order] });
  }

  /** Cancelar una compra pendiente (solo con la app cerrada: abierta ya se está cobrando) */
  private async cancel(c: HConn, id: number, err: (t: string) => void): Promise<void> {
    const k = this.meta.orders.findIndex((o) => o.id === id && o.login === c.login);
    if (k < 0) return;
    if (this.moneyOnline()) return err("Esa compra ya se está cobrando");
    const [o] = this.meta.orders.splice(k, 1);
    if (o.kind === "daily") {
      const p = await this.profile(c.login, c.name);
      p.lastDaily = undefined;
      this.dirtyProfiles.add(c.login);
    }
    this.meta.canceled = [...(this.meta.canceled ?? []), o].slice(-50);
    this.metaDirty = true;
    this.toLogin(c.login, { t: "orders", orders: this.meta.orders.filter((x) => x.login === c.login), hostOnline: this.moneyOnline() });
  }

  /** Recompensa diaria: la app le da las monedas */
  private async daily(c: HConn, err: (t: string) => void): Promise<void> {
    const p = await this.profile(c.login, c.name);
    const info = this.dailyInfo(p);
    if (!info.amount) return err("La recompensa diaria está apagada");
    if (!info.ready) return err("Ya la recogiste hoy: vuelve mañana");
    p.lastDaily = dayKey(this.io.now());
    this.dirtyProfiles.add(c.login);
    const order: Order = { id: ++this.meta.seq, login: c.login, name: p.name, item: DAILY_ITEM, price: info.amount, at: this.io.now(), kind: "daily" };
    this.meta.orders.push(order);
    this.metaDirty = true;
    this.toLogin(c.login, { t: "orders", orders: this.meta.orders.filter((o) => o.login === c.login), hostOnline: this.moneyOnline(), daily: this.dailyInfo(p) });
    if (!this.bank.ready) this.toHost({ t: "orders", items: [order] });
  }

  /** Saldo nuevo que manda la app al apartar o pagar */
  private async casWallet(r: { balance?: number; login?: string }): Promise<void> {
    if (typeof r.balance !== "number" || typeof r.login !== "string" || !LOGIN.test(r.login)) return;
    const p = await this.profile(r.login, "");
    p.balance = Math.floor(r.balance);
    p.balanceAt = this.io.now();
    this.dirtyProfiles.add(p.login);
    this.toLogin(p.login, { t: "wallet", balance: p.balance, at: p.balanceAt });
  }

  // ════════════════════ la app (host) ════════════════════

  /** Ajustes guardados en el servidor (los lee y cambia la app de admin) */
  private hostCfg(): Record<string, unknown> {
    return {
      platform: this.meta.platform,
      currency: this.meta.currency,
      daily: this.meta.daily ?? 0,
      casino: this.meta.casCfg ?? CASINO_DEFAULTS,
      fishing: this.meta.fishCfg ?? FISH_DEFAULTS,
      farming: this.meta.farmCfg ?? FARM_DEFAULTS,
      mining: this.meta.mineCfg ?? MINE_DEFAULTS,
      overrides: this.meta.overrides ?? {},
      custom: this.meta.custom ?? { items: [], names: {}, art: {} },
      bank: { ready: this.bank.ready, start: this.bank.meta.start },
      players: this.io.conns().filter((x) => x.role === "player").length,
    };
  }

  private async onHost(msg: Record<string, unknown>): Promise<void> {
    const t = String(msg.t ?? "");
    // Rupias desde la app de admin: dar, quitar o poner un saldo exacto
    if (t === "bank-ops" && Array.isArray(msg.ops)) {
      if (!this.bank.ready) return this.toHost({ t: "bank-ack", ids: [], bal: {}, error: "El banco todavía no está listo" });
      const ops = (msg.ops as unknown[]).filter((o) => o && typeof o === "object" && ["d", "s", "start"].includes(String((o as { k?: unknown }).k)));
      const r = await this.bank.apply(ops);
      await this.tellBalances(Object.keys(r.bal));
      this.toHost({ t: "bank-ack", ids: r.ids, bal: r.bal });
      if (ops.some((o) => (o as { k?: string }).k === "start")) this.toHost({ t: "cfg", ...this.hostCfg() });
      return;
    }
    if (t === "bank-get") {
      const login = String(msg.login ?? "").toLowerCase().replace(/^@/, "").trim();
      if (!/^[a-z0-9_]{2,25}$/.test(login)) return;
      return this.toHost({ t: "bank-bal", bal: { [login]: await this.bank.balance(login) } });
    }
    if (t === "cfg?") return this.toHost({ t: "cfg", ...this.hostCfg() });
    if (t === "hello") {
      if (msg.overrides && typeof msg.overrides === "object") this.meta.overrides = msg.overrides as CatalogOverrides;
      if (typeof msg.platform === "string") this.meta.platform = msg.platform;
      if (typeof msg.currency === "string" && msg.currency.trim()) this.meta.currency = msg.currency.trim().slice(0, 24);
      if (typeof msg.daily === "number" && msg.daily >= 0) this.meta.daily = Math.min(1_000_000, Math.floor(msg.daily));
      if (msg.casino && typeof msg.casino === "object") this.meta.casCfg = cleanCasinoConfig(msg.casino);
      if (msg.fishing && typeof msg.fishing === "object") this.meta.fishCfg = cleanFishConfig(msg.fishing);
      if (msg.farming && typeof msg.farming === "object") this.meta.farmCfg = cleanFarmConfig(msg.farming);
      if (msg.mining && typeof msg.mining === "object") this.meta.mineCfg = cleanMineConfig(msg.mining);
      this.metaDirty = true;
      this.broadcastStatus();
      this.toHost({ t: "cfg", ...this.hostCfg() });
      return;
    }
    if (t === "cas-held" && Array.isArray(msg.results)) {
      for (const r of msg.results as Array<{ id: number; ok: boolean; reason?: string; balance?: number; login?: string }>) {
        await this.casWallet(r);
        this.casino.onHeld(Number(r.id), !!r.ok, typeof r.reason === "string" ? r.reason.slice(0, 80) : undefined);
      }
      this.metaDirty = true;
      return;
    }
    if (t === "cas-paid" && Array.isArray(msg.results)) {
      const paid = new Set<string>();
      for (const r of msg.results as Array<{ id: number; balance?: number; login?: string }>) {
        const who = this.casino.payLogin(Number(r.id));
        await this.casWallet(r);
        this.casino.onPaid(Number(r.id));
        if (who) paid.add(who);
      }
      this.metaDirty = true;
      await this.afterPaid(paid);
      return;
    }
    if (t === "mute") {
      // Silenciar (minutos > 0) o quitar el silencio (0) — lo piden el streamer o sus mods
      const login = String(msg.login ?? "").toLowerCase().replace(/^@/, "");
      if (!LOGIN.test(login)) return;
      const minutes = Math.max(0, Math.min(60 * 24 * 30, Number(msg.minutes) || 0));
      const mutes = { ...(this.meta.mutes ?? {}) };
      const now = this.io.now();
      for (const [k, v] of Object.entries(mutes)) if (v <= now) delete mutes[k];
      if (minutes > 0) mutes[login] = now + minutes * 60_000;
      else delete mutes[login];
      this.meta.mutes = mutes;
      this.metaDirty = true;
      this.toLogin(login, minutes > 0 ? { t: "error", text: `Te silenciaron en el club por ${minutes} min` } : { t: "toast", ok: true, text: "Ya puedes volver a hablar en el club" });
      this.toLogin(login, { t: "muted", until: mutes[login] ?? 0 });
      this.sendMutes();
      return;
    }
    if (t === "mod") return this.modAct({ login: "", name: "El streamer", rank: 3 }, msg, (text) => this.toHost({ t: "mod-error", text }));
    if (t === "staff-set") return this.setStaff(msg.staff);
    if (t === "mod-view") return this.modRefresh();
    if (t === "catalog") {
      // Arte y cosas nuevas: se guarda y se manda a todos (la página recarga lo que cambió)
      this.meta.custom = cleanCustom(msg.custom);
      applyCustom(this.meta.custom);
      this.metaDirty = true;
      for (const c of this.io.conns()) if (c.role === "player") this.io.send(c.id, { t: "catalog", custom: this.meta.custom });
      return;
    }
    if (t === "balances" && msg.map && typeof msg.map === "object") {
      for (const [login, bal] of Object.entries(msg.map as Record<string, number>)) {
        if (typeof bal !== "number") continue;
        const p = await this.profile(login, "");
        p.balance = Math.floor(bal);
        p.balanceAt = this.io.now();
        this.dirtyProfiles.add(login);
        this.toLogin(login, { t: "wallet", balance: p.balance, at: p.balanceAt });
      }
      return;
    }
    if (t === "done" && Array.isArray(msg.results)) await this.ordersDone(msg.results as Array<{ id: number; ok: boolean; reason?: string; balance?: number }>);
  }

  /** La pesca, la mina y la granja muestran «por cobrar»: se actualiza al pagarse */
  private async afterPaid(paid: Set<string>): Promise<void> {
    for (const login of paid) {
      await this.fishing.refresh(login);
      await this.mining.refresh(login);
      if (this.io.conns().some((x) => x.role === "player" && x.login === login && x.room === farmId(login))) await this.farming.state({ id: "", login, name: login, room: farmId(login) });
    }
  }

  /** Compras ya cobradas (o que no se pudieron cobrar): se entregan y se avisa */
  private async ordersDone(results: Array<{ id: number; ok: boolean; reason?: string; balance?: number }>): Promise<void> {
    {
      for (const r of results) {
        let k = this.meta.orders.findIndex((o) => o.id === r.id);
        let o: Order | undefined;
        let late = false;
        if (k >= 0) [o] = this.meta.orders.splice(k, 1);
        else {
          // ¿Lo canceló justo cuando la app ya lo estaba cobrando? Entonces se entrega igual
          k = (this.meta.canceled ?? []).findIndex((x) => x.id === r.id);
          if (k < 0 || !r.ok) continue;
          [o] = this.meta.canceled!.splice(k, 1);
          late = true;
        }
        this.metaDirty = true;
        const p = await this.profile(o.login, o.name);
        if (typeof r.balance === "number") {
          p.balance = Math.floor(r.balance);
          p.balanceAt = this.io.now();
        }
        this.dirtyProfiles.add(o.login);
        const name = ITEM_BY_ID[o.item]?.name ?? o.item;
        const cur = this.meta.currency.toLowerCase();
        let text: string;
        if (o.kind === "daily") {
          if (!r.ok) p.lastDaily = undefined;
          text = r.ok ? `🎁 ¡Recibiste ${o.price.toLocaleString("es-MX")} ${cur}!` : "No se pudo dar la recompensa: inténtalo otra vez";
        } else if (o.kind === "gift" && o.to) {
          const dest = await this.profile(o.to, o.toName ?? "");
          if (r.ok) {
            dest.owned[o.item] = (dest.owned[o.item] ?? 0) + 1;
            this.dirtyProfiles.add(dest.login);
            this.toLogin(dest.login, { t: "gift", from: o.name, item: o.item, owned: dest.owned, text: `🎁 ${o.name} te regaló: ${name}` });
          }
          text = r.ok ? `🎁 Le regalaste ${name} a ${dest.name || o.to}` : `No se pudo regalar ${name}: ${r.reason || "no te alcanzó"}`;
        } else {
          if (r.ok) p.owned[o.item] = (p.owned[o.item] ?? 0) + 1;
          text = r.ok ? `¡Listo! Ya tienes: ${name}` : `No se pudo comprar ${name}: ${r.reason || "no te alcanzó"}`;
        }
        if (late) text += " (ya se había cobrado antes de cancelarse)";
        this.toLogin(o.login, {
          t: "order-done",
          ok: !!r.ok,
          item: o.item,
          text,
          owned: p.owned,
          wallet: { balance: p.balance, at: p.balanceAt },
          orders: this.meta.orders.filter((x) => x.login === o!.login),
          daily: this.dailyInfo(p),
        });
      }
    }
  }

  // ════════════════════ banco del club (los saldos viven aquí) ════════════════════

  restoreBank(m: Partial<BankMeta> | undefined | null): void {
    this.bank.restore(m);
  }

  /** El saldo del perfil sale del banco (y se le avisa si está conectado) */
  private async syncBalance(p: Profile, tell = false): Promise<void> {
    const v = await this.bank.balance(p.login);
    if (p.balance === v) return;
    p.balance = v;
    p.balanceAt = this.io.now();
    this.dirtyProfiles.add(p.login);
    if (tell) this.toLogin(p.login, { t: "wallet", balance: p.balance, at: p.balanceAt });
  }

  /** A quién de los conectados le cambió el saldo: se le avisa */
  private async tellBalances(logins: Iterable<string>): Promise<void> {
    const online = new Set(this.io.conns().filter((x) => x.role === "player").map((x) => x.login));
    for (const login of logins) {
      const p = this.profiles.get(login) ?? (online.has(login) ? await this.profile(login, "") : undefined);
      if (p) await this.syncBalance(p, true);
    }
  }

  /**
   * Cobra y paga al momento todo lo pendiente (compras, recompensas, apuestas,
   * ventas de la pesca, la granja y la mina) contra el banco. Lo llama el
   * servidor antes de guardar. Sin banco (antes de subir los saldos), no hace nada.
   */
  async settle(): Promise<void> {
    if (!this.bank.ready) return;
    for (let round = 0; round < 8; round++) {
      const orders = this.meta.orders.slice();
      const holds = this.casino.s.holds.slice();
      const pays = this.casino.s.pays.slice();
      if (!orders.length && !holds.length && !pays.length) break;
      if (orders.length) {
        const results: Array<{ id: number; ok: boolean; reason?: string; balance?: number }> = [];
        for (const o of orders) {
          if (o.kind === "daily") results.push({ id: o.id, ok: true, balance: await this.bank.credit(o.login, o.price) });
          else {
            const r = await this.bank.debit(o.login, o.price);
            results.push({ id: o.id, ok: r.ok, reason: r.reason, balance: r.balance });
          }
        }
        await this.ordersDone(results);
      }
      for (const h of holds) {
        const r = await this.bank.debit(h.login, h.amount);
        const p = this.profiles.get(h.login);
        if (p) await this.syncBalance(p, true);
        this.casino.onHeld(h.id, r.ok, r.ok ? undefined : r.reason);
      }
      if (pays.length) {
        const paid = new Set<string>();
        for (const x of pays) {
          await this.bank.credit(x.login, x.amount);
          this.casino.onPaid(x.id);
          paid.add(x.login);
        }
        await this.tellBalances(paid);
        await this.afterPaid(paid);
      }
      this.metaDirty = true;
    }
    this.pushBank();
  }

  /** Le avisa a la app los saldos que cambiaron en el club */
  pushBank(): void {
    if (!this.bank.changed.size) return;
    const conns = this.bankConns();
    if (!conns.length) {
      // Sin la app: se le dirá todo cuando se conecte (pide todos los saldos)
      this.bank.changed.clear();
      return;
    }
    const bal = this.bank.takeChanged();
    for (const c of conns) this.io.send(c.id, { t: "bank-bal", bal });
  }

  /** Mensajes de la app al banco */
  private async onBank(c: HConn, msg: Record<string, unknown>): Promise<void> {
    const t = String(msg.t ?? "");
    const reply = (m: unknown) => this.io.send(c.id, m);
    if (t === "bank-seed") {
      // Solo la primera vez (o si el streamer lo fuerza desde el panel)
      if (this.bank.ready && !msg.force) return reply({ t: "bank-state", ready: true, start: this.bank.meta.start, seeding: false });
      const points = msg.points && typeof msg.points === "object" ? (msg.points as Record<string, unknown>) : {};
      const granted = Array.isArray(msg.granted) ? msg.granted : [];
      const last = !!msg.last;
      const n = this.bank.seed(points, granted, msg.start, last);
      this.bank.changed.clear();
      reply({ t: "bank-seeded", part: Number(msg.part) || 0, n, last });
      if (last) {
        // Ya manda el banco: lo pendiente de cuando la app estaba cerrada se cobra ahora
        for (const p of this.profiles.values()) p.balance = null;
        await this.tellBalances(new Set(this.io.conns().filter((x) => x.role === "player").map((x) => x.login)));
        this.broadcastStatus();
        for (const x of this.io.conns()) if (x.role === "bank" && x.id !== c.id) this.io.send(x.id, { t: "bank-state", ready: true, start: this.bank.meta.start, seeding: false });
      }
      return;
    }
    if (!this.bank.ready) return reply({ t: "bank-state", ready: false, start: this.bank.meta.start, seeding: !!this.bank.meta.seeding });
    if (t === "bank-ops" && Array.isArray(msg.ops)) {
      const wasWipe = msg.ops.some((o) => o && typeof o === "object" && ((o as { k?: string }).k === "reset" || (o as { k?: string }).k === "load"));
      const r = await this.bank.apply(msg.ops);
      reply({ t: "bank-ack", ids: r.ids, bal: r.bal });
      // A los jugadores conectados se les actualiza el saldo
      if (wasWipe) {
        for (const p of this.profiles.values()) p.balance = null;
        await this.tellBalances(new Set(this.io.conns().filter((x) => x.role === "player").map((x) => x.login)));
      } else await this.tellBalances(Object.keys(r.bal));
      // Lo que vio esta app ya lo sabe; a otras (si hubiera) se les avisa
      const others = this.bankConns().filter((x) => x.id !== c.id);
      const bal = this.bank.takeChanged();
      if (Object.keys(bal).length) for (const x of others) this.io.send(x.id, { t: "bank-bal", bal });
      return;
    }
    if (t === "bank-pull") {
      // Todos los saldos, por partes (para que la app se ponga al día al abrirse)
      const all = Object.entries(await this.bank.all());
      const SIZE = 4000;
      if (!all.length) return reply({ t: "bank-all", bal: {}, last: true, total: 0 });
      for (let k = 0; k < all.length; k += SIZE) reply({ t: "bank-all", bal: Object.fromEntries(all.slice(k, k + SIZE)), last: k + SIZE >= all.length, total: all.length });
      return;
    }
  }
}
