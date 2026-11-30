// La mina en la página: monstruos que se mueven solos, golpes, números de daño,
// controles (clic, teclado y botones para celular), la barra de vida y las
// ventanas de la herrería, el gremio, el elevador y la mochila.

import { useEffect, useMemo, useRef, useState } from "react";
import { gridOf, straightPath, type Room } from "@/hotel/model";
import {
  fightFloor,
  isWild,
  BAG_PRICES,
  BAG_SLOTS,
  FORGE,
  FORGE_MAX,
  STATS,
  STAT_MAX,
  STAT_RESET_PRICE,
  type StatId,
  BIOMES,
  CHESTS,
  GEAR,
  GEAR_BY_ID,
  CHEST_INFO,
  GEODE_FEE,
  GOALS,
  GUILD_FOOD,
  ITEMS,
  ITEM_BY_ID,
  MINA_ROOM,
  MINERALS,
  MON_BY_ID,
  PICKS,
  ROCKS,
  SMELT,
  SMELT_ORE,
  WEAPONS,
  WEAPON_BY_ID,
  WEAPON_TYPES,
  RANGED,
  biomeOf,
  isBossFloor,
  MINE_DAY_MS,
  statueOk,
  type PuzzleKind,
  type Biome,
  floorOf,
  isMine,
  levelOf,
  nextLevelXp,
  prevLevelXp,
  type ChestRarity,
  type MineItemKind,
  QUALITY,
} from "@/hotel/mining";
import { BOSS_ANIMS, BOSS_DEATH_MS, SPELL_TRAVEL, avatarFx, puzzleLeverCol, setKeyRocks, setMineLv, unlockChest, setLockedChests, artUrl, avPos, iso, monPos, type AvState, type MineDraw, type MineFx } from "./render";
import { ARMORS, ARMOR_BY_ID, CLASS_BY_ID, SPEC_BY_ID, canWear, canWield, skillPoints, type Buff, type ClassId, type ClassProgress } from "@/hotel/classes";
import { ClassPanel, SkillBar } from "./MineClass";
import { MERCHANT, merchantStock, type MerchOffer } from "@/hotel/merchant";

/** Dibujo de un arma o pico en pixel art */
function WIcon({ name, size = 24 }: { name: string; size?: number }) {
  return <img className="mn-wico" src={artUrl(name)} width={size} height={size} alt="" draggable={false} />;
}
import { Shell, useBanner } from "./Casino";
import { play } from "./sounds";
import { pzSfx, sfx, spellSfx } from "./mine-sfx";

type Msg = Record<string, unknown> & { t: string };
const fmt = (n: number) => Math.round(n).toLocaleString("es-MX");

// ════════════════════ mensajes de la mina ════════════════════

/** Los mensajes «mn-…» llegan aquí sin pasar por el estado de React (los monstruos se mueven 5 veces por segundo) */
const listeners = new Set<(m: Msg) => void>();
export function mineEmit(m: Msg): void {
  for (const f of listeners) f(m);
}

export interface MineMe {
  /** Llaves para los cofres cerrados */
  keys?: number;
  hp: number;
  max: number;
  def: number;
  deepest: number;
  pick: number;
  weapon: string;
  weapons: string[];
  gear: string[];
  boots: string | null;
  rings: [string | null, string | null];
  bag: Record<string, number>;
  bagSlots: number;
  bagLv: number;
  mxp: number;
  cxp: number;
  mlv: number;
  clv: number;
  kills: Record<string, number>;
  goals: string[];
  chests: number[];
  dex: Record<string, number>;
  smelt: Array<{ bar: string; n: number; ready: number }>;
  earned: number;
  deaths: number;
  /** Atributos repartidos, puntos libres, nivel de forja de cada arma, daño (%) y críticos (%) */
  st: Record<StatId, number>;
  pts: number;
  wlv: Record<string, number>;
  atk: number;
  crit: number;
  now: number;
  /** Daño mágico (%), clase y lo que lleva en cada una, armadura, esperas y mejoras activas */
  mag: number;
  cls: ClassId | null;
  kx: Record<string, ClassProgress>;
  armor: string | null;
  armors: string[];
  cds: Record<string, number>;
  buffs: Array<{ b: Buff; ms: number }>;
  gap?: number;
  /** Estamina y barra rápida (consumibles) */
  sp: number;
  smax: number;
  qb: Array<string | null>;
  /** Rareza de cada pieza (0…4) y gema engarzada */
  q?: Record<string, number>;
  gem?: Record<string, string>;
  /** El jefe de la semana y si ya lo venciste */
  wb?: { id: string; name: string; title: string; biome: string; done: boolean };
  /** Mapa del tesoro abierto: zona, círculo marcado y pista */
  tmap?: { z: string; cx: number; cy: number; r: number; hint: string } | null;
  tdug?: number;
  /** Cuánto tienes en el granero de lo que piden las recetas del taller */
  barnHave?: Record<string, number>;
}

/** Cuánto tarda entre golpe y golpe (la agilidad lo acorta) */
const agiMult = (me: MineMe | null | undefined) => Math.max(0.6, 1 - (me?.st?.agi ?? 0) * 0.02);
interface FarmFood {
  id: string;
  name: string;
  emoji: string;
  heal: number;
  n: number;
}
export interface MineView {
  me: MineMe;
  food: FarmFood[];
  cfg: { on: boolean; mult: number };
  online: boolean;
  owed: number;
  /** Diferencia entre el reloj del servidor y el de aquí */
  skew: number;
}
type MinePanel = "bag" | "smith" | "guild" | "elevator" | "stats" | "class" | "merchant" | null;
interface BossHud {
  id: number;
  k: string;
  lv?: number;
  name: string;
  title: string;
  hp: number;
  max: number;
  phase: number;
  awake: boolean;
}
interface Banner {
  big: string;
  sub?: string;
  tone: "boss" | "phase" | "win" | "floor";
  at: number;
}

interface Job {
  k: "hit" | "down" | "up" | "chest" | "elev" | "atk" | "open" | "puz";
  uid?: number;
  mon?: number;
  x: number;
  y: number;
  w: number;
  d: number;
  panel?: MinePanel;
  at: number;
  walked?: string;
  last?: number;
  /** Ya dijo que sí (bajar/subir sin volver a preguntar) */
  ok?: boolean;
}
/** Pregunta antes de bajar o subir (para no cambiar de piso por un clic sin querer) */
interface Ask {
  job: Omit<Job, "at">;
  text: string;
  sub?: string;
  icon: string;
}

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
const dirTo = (dx: number, dy: number): number => {
  const k = DIRS.findIndex(([a, b]) => a === Math.sign(dx) && b === Math.sign(dy));
  return k < 0 ? 4 : k;
};
/** Distancia (en casillas, contando diagonales) de un punto a algo de w×d */
function distTo(px: number, py: number, x: number, y: number, w = 1, d = 1): number {
  const dx = px < x ? x - px : px >= x + w ? px - (x + w - 1) : 0;
  const dy = py < y ? y - py : py >= y + d ? py - (y + d - 1) : 0;
  return Math.max(dx, dy);
}
const ROCK_FX: Record<string, string> = { t: "#8a7a68", h: "#b4d4e6", l: "#4a3e42" };
const rockColor = (id: string) =>
  id.includes("cobre") ? "#e07a3a" : id.includes("hierro") ? "#e4e8ee" : id.includes("oro") ? "#f6c93c" : id.includes("iridio") ? "#b05ae0" : id === "mn_gem" ? "#e05ac8" : id.includes("_h") ? ROCK_FX.h : id.includes("_l") ? ROCK_FX.l : ROCK_FX.t;

/** Lo que manda el servidor de la sala del acertijo */
interface PzView {
  kind: PuzzleKind;
  prize: "puerta" | "boveda";
  solved: boolean;
  cx: number;
  cy: number;
  uids: number[];
  altar: number | null;
  reset: number | null;
  size: number;
  link: boolean;
  rev: boolean;
  burn: number;
  len: number;
  k: number;
  lit: Array<[number, number]>;
}
/** El cuadro de ayuda del acertijo */
interface PzHud {
  kind: PuzzleKind;
  prize: "puerta" | "boveda";
  solved: boolean;
  /** Palancas: cuántas lleva bien y cuántas son */
  k: number;
  of: number;
  rev: boolean;
  link: boolean;
  burn: number;
  /** Ya leyó el mural */
  read: boolean;
  /** El orden que está enseñando el mural (mientras se ve) */
  show: number[] | null;
  showK?: number;
  showAt?: number;
}

export interface MineHookArgs {
  room: Room | null;
  avatars: Record<string, AvState>;
  me: string;
  send: (m: Record<string, unknown>) => void;
  moveTo: (x: number, y: number, occ?: Set<string>) => void;
  toast: (ok: boolean, text: string) => void;
  setItemOn: (uid: number, on: boolean) => void;
  balance: number | null;
  cur: string;
  /** Hay otra ventana abierta (no se caminan ni pegan con el teclado) */
  busy: boolean;
  /** El inventario del juego (la mochila es la misma en todo el club) */
  onInv?: () => void;
}

export function useMine(a: MineHookArgs) {
  const owner = a.room?.owner ?? null;
  const n = floorOf(owner);
  const inMine = isMine(owner);
  /** Tierras salvajes del mundo: se pelea igual que en los pisos (con su propio «piso» de pelea) */
  const wild = isWild(owner);
  const fn = fightFloor(owner);
  const [view, setView] = useState<MineView | null>(null);
  const [floorInfo, setFloorInfo] = useState<{ n: number; infested: boolean; dark: boolean; left: number; kind: string; kname: string; bossAt: number; biome: Biome; trapped?: boolean } | null>(null);
  const lastBiome = useRef<Biome | null>(null);
  const [boss, setBoss] = useState<BossHud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  /** Llaves de este piso (para sus cofres con candado) */
  const [fkeys, setFkeys] = useState(0);
  /** Sala del acertijo: lo que dice el cuadro de ayuda */
  const [pz, setPz] = useState<PzHud | null>(null);
  const [panel, setPanel] = useState<MinePanel>(null);
  const [buying, setBuying] = useState<string | null>(null);
  const [hurtAt, setHurtAt] = useState(0);
  const [last, setLast] = useState<Msg | null>(null);
  const draw = useRef<MineDraw>({ mons: new Map(), fx: [], swings: [], cracks: new Map(), hurt: new Map(), warn: [] }).current;
  const L = useRef(a);
  L.current = a;
  /** Esperas de las habilidades (id → cuándo se puede de nuevo, en performance.now) y mejoras activas */
  const cdUntil = useRef<Record<string, number>>({});
  const buffsRef = useRef<Array<{ b: Buff; until: number }>>([]);
  /** La versión del piso que tenemos (si el servidor trae otra, nos lo vuelve a mandar) */
  const fidRef = useRef(0);
  const fidFloor = useRef(0);
  const lastSync = useRef(0);
  /** Monstruos que ya murieron en este piso (sus últimos mensajes no son señal de nada raro) */
  const gone = useRef(new Set<number>());
  /** Llegó algo de un monstruo que no conocemos: el piso que vemos ya no es el del servidor */
  const desync = () => {
    const t = performance.now();
    // Recién llegando a otro piso todavía no está su lista de monstruos: eso no cuenta
    if (!fidRef.current || fidFloor.current !== fightFloor(L.current.room?.owner) || t - lastSync.current < 3000) return;
    lastSync.current = t;
    L.current.send({ t: "mn-sync", fid: fidRef.current });
  };
  const viewRef = useRef(view);
  viewRef.current = view;

  /** Dónde estoy ahora (casilla redonda) y a dónde llego */
  const myPos = () => {
    const av = L.current.avatars[L.current.me];
    if (!av) return null;
    const p = avPos(av, performance.now());
    const end = av.path.length ? av.path[av.path.length - 1] : [av.x, av.y];
    return { x: Math.round(p.x), y: Math.round(p.y), fx: p.x, fy: p.y, dir: p.dir, moving: p.moving, end: end as [number, number], av };
  };
  const fx = (f: Omit<MineFx, "at">) => draw.fx.push({ ...f, at: performance.now() });
  const shake = (amp: number, ms = 220) => {
    const cur = draw.shake;
    const now = performance.now();
    if (cur && now - cur.at < cur.ms && cur.amp > amp) return;
    draw.shake = { at: now, amp, ms };
  };

  // ── mensajes ──
  useEffect(() => {
    const on = (m: Msg) => {
      const now = performance.now();
      const me = L.current.me;
      switch (m.t) {
        case "mn-floor": {
          fidRef.current = Number(m.fid) || 0;
          fidFloor.current = Number(m.n) || 0;
          gone.current.clear();
          draw.mons.clear();
          draw.cracks.clear();
          draw.fx.length = 0;
          draw.swings.length = 0;
          draw.warn = [];
          draw.proj = [];
          draw.hov = [];
          const bv = m.boss as (BossHud & { stun: number }) | null;
          setBoss(bv ? { id: bv.id, k: bv.k, name: bv.name, title: bv.title, hp: bv.hp, max: bv.max, phase: bv.phase, awake: bv.awake } : null);
          setBanner(null);
          for (const x of (m.mons as Array<Record<string, number | boolean>>) ?? []) {
            draw.mons.set(Number(x.id), {
              id: Number(x.id),
              k: String(x.k),
              hp: Number(x.hp),
              max: Number(x.max),
              x: Number(x.x),
              y: Number(x.y),
              px: Number(x.px),
              py: Number(x.py),
              t0: now - Number(x.el ?? 0),
              ms: Number(x.ms) || 0,
              dis: !!x.dis,
              ...(x.lv ? { lv: Number(x.lv) } : {}),
            });
          }
          for (const [uid, left] of (m.rocks as Array<[number, number]>) ?? []) draw.cracks.set(uid, { left, at: 0 });
          // Invocaciones y zonas que ya estaban
          for (const x of (m.allies as Array<Record<string, number | string>>) ?? [])
            draw.mons.set(Number(x.id), { id: Number(x.id), k: String(x.k), hp: Number(x.hp), max: Number(x.max), x: Number(x.x), y: Number(x.y), px: Number(x.x), py: Number(x.y), t0: now, ms: 0, ally: String(x.owner) });
          draw.fields = ((m.fields as Array<{ id: number; tiles: number[]; ms: number }>) ?? []).map((z) => ({ id: z.id, tiles: z.tiles, until: now + z.ms, col: "#ffffff", fx: "" }));
          if (bv?.stun) {
            const bm = draw.mons.get(bv.id);
            if (bm) bm.stunUntil = now + bv.stun;
          }
          setFloorInfo({
            n: Number(m.n),
            infested: !!m.infested,
            dark: !!m.dark,
            left: Number(m.left),
            kind: String(m.kind ?? "cueva"),
            kname: String(m.kname ?? ""),
            bossAt: Number(m.bossCd) > 0 ? Date.now() + Number(m.bossCd) : 0,
            biome: (BIOMES[m.biome as Biome] ? m.biome : "tierra") as Biome,
            trapped: !!m.trapped,
          });
          if (m.wild) {
            // Tierras salvajes: su nombre y el nivel de sus monstruos
            // (el nombre del lugar y el nivel de sus monstruos ya lo dice el letrero de la zona)
            lastBiome.current = null;
          } else {
            // Al entrar a otro bioma se anuncia; si no, el tipo de piso (si es especial)
            const bio = (BIOMES[m.biome as Biome] ? m.biome : "tierra") as Biome;
            const special = m.kind && m.kind !== "cueva" && m.kind !== "arena" && m.kind !== "tesoro";
            // Gaspar, el mercader errante, está en este piso
            if (L.current.room?.items.some((i) => i.id === "mn_merchant")) window.setTimeout(() => L.current.toast(true, `🧳 ${MERCHANT.name}, ${MERCHANT.title}, montó su puesto en este piso`), 1800);
            // Arena con el jefe vivo: la salida se cierra hasta derrotarlo
            if (m.trapped) {
              setBanner({ big: "👑 ¡No hay escapatoria!", sub: "La salida se selló: derrota al jefe para poder irte", tone: "boss", at: Date.now() });
              sfx("roar");
              shake(4, 400);
            } else if (bio !== lastBiome.current) setBanner({ big: `${BIOMES[bio].emoji} ${BIOMES[bio].name}`, sub: special ? `${String(m.kname)} · piso ${m.n}` : `Piso ${m.n}`, tone: "floor", at: Date.now() });
            else if (special) setBanner({ big: String(m.kname), sub: `Piso ${m.n}`, tone: "floor", at: Date.now() });
            lastBiome.current = bio;
          }
          if (m.chestOpen) {
            const chest = L.current.room?.items.find((i) => i.id === "mn_chest");
            if (chest) L.current.setItemOn(chest.uid, true);
          }
          // Los cofres con rareza que ya abriste (los demás los ven cerrados)
          for (const uid of (m.chestsOpen as number[]) ?? []) L.current.setItemOn(uid, true);
          // Los que están cerrados con llave (llevan candado) y las rocas que esconden sus llaves
          setLockedChests((m.locked as number[]) ?? []);
          // Sala del acertijo: lo que se dibuja en el piso y el cuadro que explica cómo se juega
          {
            const v = m.puzzle as PzView | undefined;
            if (v) {
              draw.puzzle = {
                kind: v.kind,
                cx: v.cx,
                cy: v.cy,
                uids: v.uids ?? [],
                altar: v.altar ?? null,
                reset: v.reset ?? null,
                size: v.size || 3,
                link: !!v.link,
                solved: !!v.solved,
                lit: new Map((v.lit ?? []).map(([u, ms]) => [u, ms < 0 ? [-1, 1] : [now + ms, v.burn || ms]] as [number, [number, number]])),
                glow: new Map(),
                flip: new Map(),
              };
              setPz({ kind: v.kind, prize: v.prize, solved: !!v.solved, k: v.k ?? 0, of: v.len ?? 0, rev: !!v.rev, link: !!v.link, burn: v.burn ?? 0, read: false, show: null });
            } else {
              draw.puzzle = null;
              setPz(null);
            }
          }
          setKeyRocks((m.keyRocks as number[]) ?? []);
          setFkeys(Number(m.keys) || 0);
          return;
        }
        case "mn-mv":
          for (const [id, x, y, ms] of (m.l as Array<[number, number, number, number]>) ?? []) {
            const mo = draw.mons.get(id);
            if (!mo) {
              if (!gone.current.has(id)) desync();
              continue;
            }
            const p = monPos(mo, now);
            mo.px = p.x;
            mo.py = p.y;
            mo.x = x;
            mo.y = y;
            mo.t0 = now;
            mo.ms = ms;
            const dsx = x - y - (p.x - p.y);
            if (Math.abs(dsx) > 0.01) mo.face = dsx > 0 ? 1 : -1;
          }
          return;
        case "mn-wake": {
          const mo = draw.mons.get(Number(m.id));
          if (mo) mo.dis = false;
          return;
        }
        case "mn-dmg":
        case "mn-die": {
          const mo = draw.mons.get(Number(m.id));
          if (mo) {
            const p = monPos(mo, now);
            mo.px = p.x;
            mo.py = p.y;
            mo.x = Number(m.x);
            mo.y = Number(m.y);
            mo.t0 = now;
            mo.ms = 150;
            mo.hitAt = now;
            mo.dis = false;
            if (m.t === "mn-dmg") mo.hp = Number(m.hp);
            if (MON_BY_ID[mo.k]?.boss) {
              if (m.t === "mn-dmg") setBoss((b) => (b && b.id === mo.id ? { ...b, hp: Number(m.hp) } : b));
              else setBoss((b) => (b && b.id === mo.id ? { ...b, hp: 0 } : b));
              // El jefe no se mueve con los golpes
              mo.px = mo.x;
              mo.py = mo.y;
            }
            // Solo se va cuando de verdad murió (un golpe que no lo mata no lo quita)
            if (m.t === "mn-die") {
              mo.hp = 0;
              mo.deadAt = now;
              gone.current.add(mo.id);
            }
            mo.tellAt = undefined;
            if (!m.ally) fx({ k: "num", x: p.x, y: p.y, text: m.crit ? `${m.d}!` : String(m.d), crit: !!m.crit });
            fx({ k: "ring", x: p.x, y: p.y, col: m.crit ? "#ffd23a" : "#ffffff" });
            if (m.crit) fx({ k: "star", x: p.x, y: p.y });
            if (m.t === "mn-die") fx({ k: "poof", x: Number(m.x), y: Number(m.y), col: MON_BY_ID[mo.k]?.group === "slime" ? "rgba(140,230,140,0.9)" : undefined });
          }
          const mine = m.by === me;
          if (m.ally) return;
          if (m.stun && mo) mo.stunUntil = now + Number(m.stun);
          sfx(m.t === "mn-die" ? "kill" : m.crit ? "crit" : "hit", mine ? 1 : 0.3);
          if (mine && (m.crit || m.t === "mn-die")) shake(m.crit ? 3 : 2, 160);
          if (m.t === "mn-die" && !m.ally) setFloorInfo((f) => (f ? { ...f, left: Number(m.left) } : f));
          return;
        }
        case "mn-bheal": {
          // El jefe se cura si nadie le pega
          const mo = draw.mons.get(Number(m.id));
          if (mo) mo.hp = Number(m.hp);
          setBoss((b) => (b && b.id === Number(m.id) ? { ...b, hp: Number(m.hp) } : b));
          return;
        }
        case "mn-btell": {
          // El jefe avisa dónde va a caer su golpe
          const mo = draw.mons.get(Number(m.id));
          const wind = Number(m.wind) || 1000;
          if (mo) {
            mo.tellAt = now;
            mo.tellMs = wind;
            // Jefe animado: qué animación toca y hacia dónde mira
            if (m.anim) mo.anim = { name: String(m.anim), at: now, wind: Number(m.wind) || 0, hold: Number(m.hold) || 0 };
            if (m.dir !== undefined) {
              const [ddx, ddy] = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]][Number(m.dir) % 8];
              if (ddx - ddy) mo.face = ddx - ddy > 0 ? 1 : -1;
            }
          }
          // Espadas que aparecen y flotan antes de salir disparadas
          const hov = (m.hov as number[] | undefined) ?? [];
          for (let i = 0; i + 1 < hov.length; i += 2) (draw.hov ??= []).push({ x: hov[i], y: hov[i + 1], from: now, until: now + (Number(m.hovMs) || 1500) });
          // Proyectiles: viajan casilla por casilla
          const shots = (m.p as Array<[number, number, string, number, number, number[]]> | undefined) ?? [];
          for (const [delay, step, vis, dir, hover, flat] of shots) {
            if (!flat.length) continue;
            draw.proj ??= [];
            draw.proj.push({ vis, dir, path: flat, t0: now + delay, step, hover: !!hover, from: now });
            // la espada que flotaba en esa casilla es la que sale
            if (draw.hov?.length) {
              const k = draw.hov.findIndex((h) => h.x === flat[0] && h.y === flat[1]);
              if (k >= 0) draw.hov.splice(k, 1);
            }
          }
          if (shots.length && !(m.s as unknown[])?.length) {
            sfx(shots.length > 2 ? "heavy" : "swing", 0.7);
            if (mo && m.anim && !m.hold) mo.anim = { name: String(m.anim), at: now - 1, wind: 0, hold: 0 };
            return;
          }
          const biomeCol = BIOMES[(L.current.room?.cave as Biome) ?? "tierra"]?.col ?? "#8a7e6e";
          for (const [ms, k, flat] of (m.s as Array<[number, string, number[]]>) ?? []) {
            draw.warn!.push({ k, tiles: flat, from: now, at: now + ms, col: biomeCol });
            if (k === "charge") continue;
            window.setTimeout(() => {
              const t2 = performance.now();
              // Efectos donde cae (no en todas las casillas: se vería mucho)
              const step = Math.max(1, Math.floor(flat.length / 2 / 10));
              // El golpe del jefe revienta donde cae (explosión de tierra)
              if (k === "slam" && flat.length >= 2) draw.fx.push({ k: "boom", x: flat[0], y: flat[1], big: true, at: t2 });
              for (let i = 0; i < flat.length; i += 2 * step) {
                draw.fx.push({ k: k === "rain" ? "rock" : "ring", x: flat[i], y: flat[i + 1], col: k === "rain" ? biomeCol : k === "chain" || k === "slash" ? "#7af0ff" : "#fff0c8", at: t2 + Math.random() * 60 });
              }
              sfx("boom", k === "wave" ? 0.6 : 1);
              shake(k === "slam" ? 8 : k === "rain" ? 5 : 4, k === "slam" ? 380 : 260);
            }, ms);
          }
          draw.warn = draw.warn!.filter((w) => w.at + 400 > now);
          sfx("warn");
          if (m.k === "charge") sfx("roar", 0.5);
          return;
        }
        case "mn-boss": {
          const mo = draw.mons.get(Number(m.id));
          switch (m.ev) {
            case "wake":
              setBoss({ id: Number(m.id), k: String(m.k), name: String(m.name), title: String(m.title), hp: Number(m.hp), max: Number(m.max), phase: Number(m.phase) || 1, awake: true });
              if (mo) (mo.hp = Number(m.hp)), (mo.max = Number(m.max)), (mo.tellAt = now), (mo.tellMs = 1400);
              setBanner({ big: String(m.name), sub: String(m.intro ?? m.title), tone: "boss", at: Date.now() });
              sfx("roar");
              shake(6, 1100);
              return;
            case "phase": {
              const ph = Number(m.phase);
              setBoss((b) => (b ? { ...b, phase: ph } : b));
              setBanner(ph >= 3 ? { big: "¡Furia!", sub: "Ataca más rápido y más fuerte", tone: "phase", at: Date.now() } : { big: "¡Se enoja!", sub: "Llama refuerzos y estrena ataques", tone: "phase", at: Date.now() });
              if (mo) (mo.tellAt = now), (mo.tellMs = 1200);
              sfx("phase");
              sfx("roar", 0.8);
              shake(7, 900);
              return;
            }
            case "stun": {
              if (mo) {
                mo.stunUntil = now + Number(m.ms);
                mo.tellAt = undefined;
              }
              draw.warn = [];
              draw.proj = [];
              draw.hov = [];
              const x = Number(m.x);
              const y = Number(m.y);
              fx({ k: "star", x, y, col: "#ffe07a" });
              fx({ k: "rock", x, y, col: "#8a7e6e" });
              fx({ k: "heal", x, y, text: m.why === "pillar" ? "¡Se estrelló! Daño ×2" : "¡Aturdido! Daño ×2", col: "#ffe07a" });
              sfx("stun");
              shake(9, 500);
              return;
            }
            case "recover":
              if (mo) mo.stunUntil = 0;
              return;
            case "vanish":
              // Parpadeo: se desvanece…
              if (mo) mo.hideAt = now;
              sfx("tell", 0.8);
              return;
            case "appear": {
              // …y aparece en otro lado
              if (mo) {
                mo.x = mo.px = Number(m.x);
                mo.y = mo.py = Number(m.y);
                mo.t0 = now;
                mo.ms = 0;
                mo.showAt = now;
              }
              fx({ k: "ring", x: Number(m.x), y: Number(m.y), col: "#7af0ff" });
              sfx("phase", 0.5);
              return;
            }
            case "down": {
              const x = Number(m.x);
              const y = Number(m.y);
              draw.warn = [];
              draw.proj = [];
              draw.hov = [];
              // El cuerpo se va (aunque se haya perdido el aviso de que murió)
              if (mo && !mo.deadAt) {
                mo.hp = 0;
                mo.deadAt = now;
                gone.current.add(mo.id);
              }
              for (let k = 0; k < 6; k++) draw.fx.push({ k: k % 2 ? "rock" : "poof", x: x + (k % 3) - 1, y: y + Math.floor(k / 3) - 0.5, at: now + k * 180 });
              fx({ k: "rise", x, y });
              sfx("crumble");
              window.setTimeout(() => sfx("victory"), 900);
              shake(10, 1300);
              const top = (m.top as Array<{ name: string; pct: number }>) ?? [];
              setBanner({ big: "¡Victoria!", sub: `${m.name} derrotado${top.length > 1 ? " · " + top.map((t) => `${t.name} ${t.pct}%`).join(" · ") : ""}`, tone: "win", at: Date.now() });
              setFloorInfo((f) => (f ? { ...f, bossAt: Date.now() + Number(m.respawn ?? 0), trapped: false } : f));
              window.setTimeout(() => setBoss(null), 2200);
              window.setTimeout(() => L.current.toast(true, "🔓 La arena se abrió: ya puedes salir"), 2600);
              return;
            }
          }
          return;
        }
        case "mn-spawn": {
          for (const x of (m.mons as Array<Record<string, number>>) ?? []) {
            draw.mons.set(Number(x.id), { id: Number(x.id), k: String(x.k), hp: Number(x.hp), max: Number(x.max), x: Number(x.x), y: Number(x.y), px: Number(x.px), py: Number(x.py), t0: now, ms: Number(x.ms) || 0, ...(x.lv ? { lv: Number(x.lv) } : {}), ...(x.dis ? { dis: true } : {}), ...(m.ally ? { ally: String(m.ally) } : {}) });
            if (!x.dis) fx({ k: "poof", x: Number(x.x), y: Number(x.y), col: m.ally ? "rgba(140,240,170,0.9)" : "rgba(200,170,255,0.9)" });
          }
          // Tierras salvajes: vuelven a salir de a poco (sin rugidos)
          if (m.wild) {
            for (const x of (m.mons as Array<Record<string, number>>) ?? []) gone.current.delete(Number(x.id));
            return;
          }
          if (m.ally) {
            // Invocaciones de un jugador (no cuentan como monstruos)
            sfx("pick", 0.6);
            return;
          }
          if (m.mimic) {
            // ¡Era un mímico! Sale del cofre con un mordisco
            for (const x of (m.mons as Array<Record<string, number>>) ?? []) {
              fx({ k: "rock", x: Number(x.x), y: Number(x.y), col: "#a8642e" });
              fx({ k: "heal", x: Number(x.x), y: Number(x.y), text: "¡Mímico!", col: "#ff6a6a" });
              const mm = draw.mons.get(Number(x.id));
              if (mm) (mm.tellAt = now), (mm.tellMs = 600);
            }
            sfx("roar", 0.55);
            sfx("heavy");
            shake(6, 420);
            if (m.by === me) setBanner({ big: "¡Era un mímico!", sub: "Mátalo y suelta un cofre de verdad", tone: "phase", at: Date.now() });
          } else {
            const mo = draw.mons.get(Number(m.id));
            if (mo) (mo.tellAt = now), (mo.tellMs = 900);
            sfx("roar", 0.7);
            shake(4, 500);
          }
          setFloorInfo((f) => (f ? { ...f, left: f.left + ((m.mons as unknown[]) ?? []).length } : f));
          return;
        }
        case "mn-swing":
          if (m.ally) {
            const al = draw.mons.get(Number(m.ally));
            if (al) al.lungeAt = now;
            draw.swings.push({ login: "", ally: Number(m.ally), dir: Number(m.dir), w: String(m.w), c: String(m.c), at: now });
            return;
          }
          if (m.login !== me) {
            draw.swings.push({ login: String(m.login), dir: Number(m.dir), w: String(m.w), c: String(m.c), at: now, ...(m.img ? { img: String(m.img) } : {}) });
            if (m.w !== "pico") sfx(m.w === "mazo" ? "heavy" : "swing", 0.25);
          }
          // Disparo (arco, bastón): la flecha o el rayo vuela hasta donde llegó
          if (Array.isArray(m.to)) {
            const av = L.current.avatars[String(m.login)];
            if (av) {
              const p = avPos(av, now);
              const [tx, ty] = m.to as [number, number];
              draw.fx.push({ k: "bolt", x: p.x, y: p.y, x2: tx, y2: ty, col: String(m.c), at: now });
            }
          }
          return;
        case "mn-cast": {
          // Alguien usó una habilidad: círculo de runas, proyectil, impacto por elemento, luz y sonido
          const av = L.current.avatars[String(m.login)];
          const p = av ? avPos(av, now) : { x: Number(m.x), y: Number(m.y) };
          const col = String(m.col ?? "#ffffff");
          const fxk = String(m.fx);
          const big = String(m.id ?? "").startsWith("u_");
          const to = Array.isArray(m.to) ? (m.to as [number, number]) : null;
          const tiles = Array.isArray(m.tiles) ? (m.tiles as number[]) : undefined;
          const mine = m.login === me;
          draw.fx.push({ k: "spell", el: fxk, big, x: p.x, y: p.y, ...(to ? { x2: to[0], y2: to[1] } : {}), tiles, col, at: now });
          if (m.buff)
            for (const who of (m.who as string[]) ?? []) {
              const a2 = L.current.avatars[who];
              if (a2) {
                const q = avPos(a2, now);
                draw.fx.push({ k: "aura", x: q.x, y: q.y, col, at: now + 120 });
              }
            }
          if (!tiles && !to && !m.buff) fx({ k: "aura", x: p.x, y: p.y, col });
          // Caos: qué tan fuerte salió y de qué elemento
          if (m.chaos) {
            const ch = m.chaos as { r: number; el: string };
            fx({ k: "heal", x: p.x, y: p.y - 0.6, text: `${ch.el} ×${ch.r}`, col, crit: ch.r >= 2 });
          }
          const vol = mine ? 1 : 0.35;
          spellSfx(fxk, "cast", vol, big);
          const hitIn = to ? SPELL_TRAVEL : 110;
          if (to || tiles) {
            window.setTimeout(() => {
              spellSfx(fxk, "hit", vol, big);
              if (mine || big) shake(big ? 9 : fxk === "slam" || fxk === "storm" || fxk === "fire" || fxk === "dark" ? 5 : 3, big ? 650 : 260);
            }, hitIn);
          }
          if (big) {
            draw.flash = { col, at: now + hitIn, ms: 420 };
            if (mine) shake(4, 300);
          }
          return;
        }
        case "mn-puzzle": {
          const ev = String(m.ev);
          const P = draw.puzzle;
          const mine = m.by === me;
          const itemAt = (uid: number) => L.current.room?.items.find((i) => i.uid === uid);
          if (ev === "show") {
            // El mural enseña el orden: cada palanca brilla y suena con su nota, una tras otra
            const seq = (m.seq as number[]) ?? [];
            const uids = (m.uids as number[]) ?? [];
            pzSfx("read");
            setPz((p) => (p ? { ...p, read: true, show: seq, showAt: Date.now() } : p));
            seq.forEach((c, i) => {
              window.setTimeout(() => {
                const P2 = draw.puzzle;
                const it = itemAt(uids[c]);
                if (!P2 || !it) return;
                P2.glow.set(it.uid, { at: performance.now(), col: puzzleLeverCol(c) });
                pzSfx("note", c);
                fx({ k: "ring", x: it.x, y: it.y, col: puzzleLeverCol(c) });
                setPz((p) => (p ? { ...p, showK: i + 1 } : p));
              }, 500 + i * 650);
            });
            // Al terminar, el orden se queda un rato en el cuadro y luego hay que recordarlo
            window.setTimeout(() => setPz((p) => (p && p.show === seq ? { ...p, show: null, showK: 0 } : p)), 500 + seq.length * 650 + 4500);
          } else if (ev === "wrong") {
            pzSfx("wrong", 0, mine ? 1 : 0.4);
            if (P) P.wrongAt = performance.now();
            const it = itemAt(Number(m.uid));
            if (it) fx({ k: "spark", x: it.x, y: it.y, col: "#ff5a4a" });
            if (mine) shake(3, 220);
            L.current.toast(false, `✖ ${mine ? "Orden equivocado" : `${String(m.by)} se equivocó`}: las palancas se reinician`);
            setPz((p) => (p ? { ...p, k: 0 } : p));
          } else if (ev === "step") {
            const it = itemAt(Number(m.uid));
            if (P?.kind === "palancas") {
              const c = Number(m.col);
              pzSfx("note", c, mine ? 1 : 0.5);
              if (it) {
                P.glow.set(it.uid, { at: performance.now(), col: puzzleLeverCol(c) });
                fx({ k: "ring", x: it.x, y: it.y, col: puzzleLeverCol(c) });
              }
              setPz((p) => (p ? { ...p, k: Number(m.k) } : p));
            } else if (P?.kind === "runas") {
              const flip = (m.flip as number[]) ?? [];
              flip.forEach((u, k) => {
                P.flip.set(u, performance.now() + k * 40);
              });
              pzSfx("flip", Number(m.on) || 0, mine ? 1 : 0.5);
            } else if (P?.kind === "estatuas") {
              for (const u of (m.turned as number[]) ?? []) {
                P.flip.set(u, performance.now());
                const st = itemAt(u);
                if (st) fx({ k: "rock", x: st.x, y: st.y, col: "#9a9284" });
              }
              pzSfx("rotate", 0, mine ? 1 : 0.5);
            }
            force((k) => k + 1);
          } else if (ev === "reset") {
            if (P) for (const u of (m.flip as number[]) ?? []) P.flip.set(u, performance.now());
            pzSfx("reset");
            L.current.toast(true, `↺ ${mine ? "Regresaste" : `${String(m.by)} regresó`} las runas a como estaban al principio`);
            force((k) => k + 1);
          } else if (ev === "lit") {
            const it = itemAt(Number(m.uid));
            if (P) P.lit.set(Number(m.uid), [performance.now() + Number(m.ms), Number(m.ms)]);
            pzSfx("ignite", 0, mine ? 1 : 0.5);
            if (it) {
              fx({ k: "ring", x: it.x, y: it.y, col: "#ffb03a" });
              fx({ k: "rise", x: it.x, y: it.y, col: "#ffb03a" });
            }
            force((k) => k + 1);
          } else if (ev === "out") {
            const it = itemAt(Number(m.uid));
            P?.lit.delete(Number(m.uid));
            pzSfx("fizzle");
            if (it) fx({ k: "spark", x: it.x, y: it.y, col: "#8a8a9a" });
            force((k) => k + 1);
          } else if (ev === "solved") {
            sfx("victory");
            if (P) {
              P.solved = true;
              P.solvedAt = performance.now();
              for (const u of P.kind === "braseros" ? P.uids : []) P.lit.set(u, [-1, 1]);
            }
            setPz((p) => (p ? { ...p, solved: true, show: null } : p));
            fx({ k: "rise", x: Number(m.x), y: Number(m.y), col: "#ffe07a" });
            draw.fx.push({ k: "spell", el: "holy", col: "#ffe07a", x: Number(m.x), y: Number(m.y), tiles: [Number(m.x), Number(m.y)], at: now, big: true });
            shake(3, 300);
            if (m.chest) unlockChest(Number(m.chest));
            setBanner({ big: "🔓 ¡Acertijo resuelto!", sub: `${String(m.name)} lo resolvió · ${m.prize === "puerta" ? "apareció la escalera" : "la bóveda está abierta"}`, tone: "win", at: Date.now() });
          }
          return;
        }
        case "mn-cd":
          cdUntil.current[String(m.id)] = performance.now() + Number(m.ms);
          force((k) => k + 1);
          return;
        case "mn-buffs":
          buffsRef.current = ((m.list as Array<{ b: Buff; ms: number }>) ?? []).map((x) => ({ b: x.b, until: performance.now() + x.ms }));
          force((k) => k + 1);
          return;
        case "mn-field": {
          (draw.fields ??= []).push({ id: Number(m.id), tiles: (m.tiles as number[]) ?? [], until: now + Number(m.ms), col: String(m.col ?? "#ffffff"), fx: String(m.fx ?? "") });
          return;
        }
        case "mn-field-end":
          draw.fields = (draw.fields ?? []).filter((z) => z.id !== Number(m.id));
          return;
        case "mn-dodge": {
          const av = L.current.avatars[String(m.login)];
          if (av) {
            const p = avPos(av, now);
            fx({ k: "heal", x: p.x, y: p.y, text: "¡Esquivó!", col: "#a0e0ff" });
          }
          if (m.login === me) sfx("dodge");
          return;
        }
        case "mn-tell": {
          // Un monstruo va a pegar: aviso para poder esquivarlo
          const mo = draw.mons.get(Number(m.id));
          if (!mo && !gone.current.has(Number(m.id))) desync();
          if (mo) {
            mo.tellAt = now;
            mo.tellMs = Number(m.ms) || 480;
            mo.tellDir = Number(m.dir);
            const [dx, dy] = DIRS[mo.tellDir] ?? [0, 1];
            if (dx - dy) mo.face = dx - dy > 0 ? 1 : -1;
          }
          if (m.login === me) sfx("tell");
          return;
        }
        case "mn-miss": {
          const mo = draw.mons.get(Number(m.id));
          if (mo) {
            mo.tellAt = undefined;
            mo.lungeAt = now;
          }
          if (m.login === me) {
            const mp = myPos();
            if (mp) fx({ k: "heal", x: mp.fx, y: mp.fy, text: "¡Esquivaste!", col: "#9af0ff" });
            sfx("dodge");
          }
          return;
        }
        case "mn-rock": {
          draw.cracks.set(Number(m.uid), { left: Number(m.left), at: now });
          const it = L.current.room?.items.find((i) => i.uid === Number(m.uid));
          if (it) fx({ k: "spark", x: it.x, y: it.y, col: rockColor(it.id) });
          sfx("pick", m.by === me ? 1 : 0.25);
          return;
        }
        case "mn-items": {
          for (const uid of (m.del as number[]) ?? []) draw.cracks.delete(uid);
          const f = m.fx as { k: string; x: number; y: number; id: string } | undefined;
          if (f) {
            fx({ k: "rock", x: f.x, y: f.y, col: rockColor(f.id) });
            fx({ k: "ring", x: f.x, y: f.y, col: rockColor(f.id) });
            sfx("break", m.by === me ? 1 : 0.3);
            if (m.by === me) shake(2, 140);
          }
          if (((m.add as Array<{ id: string }>) ?? []).some((x) => x.id === "mn_ladder" || x.id === "mn_hole")) {
            play("open");
            if (m.by === me) L.current.toast(true, "🪜 ¡Encontraste la escalera para bajar!");
          }
          return;
        }
        case "mn-hurt": {
          draw.hurt.set(String(m.login), now);
          const from = draw.mons.get(Number(m.from));
          if (!from && m.login === me && !gone.current.has(Number(m.from))) desync();
          if (from) {
            from.tellAt = undefined;
            from.lungeAt = now;
          }
          const av = L.current.avatars[String(m.login)];
          if (av) {
            const p = avPos(av, now);
            fx({ k: "num", x: p.x, y: p.y, text: `-${m.d}`, col: "#ff6a5a" });
          }
          sfx("hurt", m.login === me ? 1 : 0.3);
          if (m.login === me) {
            shake(m.k ? 9 : 5, m.k ? 380 : 260);
            setHurtAt(Date.now());
            setView((v) => (v ? { ...v, me: { ...v.me, hp: Number(m.hp), max: Number(m.max) } } : v));
          }
          return;
        }
        case "mn-heal": {
          const av = L.current.avatars[String(m.login)];
          if (av && !m.quiet) {
            const p = avPos(av, now);
            fx({ k: "heal", x: p.x, y: p.y, text: m.d ? `+${m.d}` : "+", col: "#7ae07a" });
          }
          // La vida propia se actualiza sin esperar al servidor
          if (m.login === me) setView((v) => (v?.me ? { ...v, me: { ...v.me, hp: Number(m.hp), max: Number(m.max) } } : v));
          return;
        }
        case "mn-chest": {
          L.current.setItemOn(Number(m.uid), true);
          const it = L.current.room?.items.find((i) => i.uid === Number(m.uid));
          const rar = m.rar as ChestRarity | undefined;
          if (it) {
            fx({ k: "rise", x: it.x, y: it.y });
            fx({ k: "star", x: it.x, y: it.y, col: rar ? CHEST_INFO[rar].col : "#ffe07a" });
            // Con llave: el candado se rompe
            if (m.key) setFkeys(Number(m.fkeys) || 0);
            if (m.key) {
              fx({ k: "rock", x: it.x, y: it.y, col: "#ffd23a" });
              sfx("forge");
            }
          }
          play("win");
          sfx("loot");
          if (rar === "legend" || rar === "mitico") {
            sfx("victory");
            shake(4, 400);
          }
          return;
        }
        case "mn-buying":
          setBuying((m.item as string | null) ?? null);
          return;
        case "mn-me": {
          const me2 = m.me as MineMe;
          const pn = performance.now();
          cdUntil.current = Object.fromEntries(Object.entries(me2.cds ?? {}).map(([k, v]) => [k, pn + v]));
          buffsRef.current = (me2.buffs ?? []).map((x) => ({ b: x.b, until: pn + x.ms }));
          if (m.classUp) setBanner({ big: `¡${CLASS_BY_ID[String(m.classUp)]?.name ?? ""}!`, sub: "Tu nueva clase: abre «Clase» para ver tus habilidades", tone: "win", at: Date.now() });
          if (m.specUp) setBanner({ big: SPEC_BY_ID[String(m.specUp)]?.name ?? "", sub: "Nueva especialidad y su ataque definitivo", tone: "win", at: Date.now() });
          if (m.learned) sfx("stat");
          setMineLv(me2.clv ?? 1);
          setView({ me: me2, food: (m.food as FarmFood[]) ?? [], cfg: m.cfg as MineView["cfg"], online: !!m.online, owed: Number(m.owed) || 0, skew: Date.now() - me2.now });
          if (m.bought) setBuying(null);
          if (m.fkeys !== undefined) setFkeys(Number(m.fkeys) || 0);
          setLast(m);
          const got = m.got as { items: Record<string, number>; xp: number; skill: string; level?: number; mon?: string } | undefined;
          const mp = myPos();
          if (got && mp) {
            let k = 0;
            for (const [id, q] of Object.entries(got.items)) {
              const it = ITEM_BY_ID[id];
              if (!it) continue;
              draw.fx.push({ k: "heal", x: mp.fx, y: mp.fy, text: `+${q} ${it.emoji}`, col: "#fff2b0", at: now + k * 220 });
              k++;
            }
            if (k) sfx("loot");
            if ((got as { key?: number }).key) {
              draw.fx.push({ k: "heal", x: mp.fx, y: mp.fy, text: "+1 🗝️", col: "#ffd23a", at: now + k * 220 });
              fx({ k: "star", x: mp.fx, y: mp.fy, col: "#ffd23a" });
              sfx("forge");
              L.current.toast(true, "🗝️ ¡La roca escondía una llave! Abre un cofre con candado de este piso");
            }
          }
          if (m.stat) {
            sfx("stat");
            if (mp) fx({ k: "rise", x: mp.fx, y: mp.fy, col: "#9af0ff" });
          }
          if (m.forged) {
            sfx("forge");
            if (mp) fx({ k: "star", x: mp.fx, y: mp.fy, col: "#ff9a3a" });
          }
          if (got?.level) {
            sfx("level");
            if (mp) fx({ k: "rise", x: mp.fx, y: mp.fy });
            L.current.toast(true, `⭐ ¡Subiste a nivel ${got.level} de ${got.skill === "m" ? "minería" : "combate"}! Tienes puntos de atributo para repartir (📊)`);
          }
          if (m.full) L.current.toast(false, "🎒 Tu mochila está llena: vende o tira algo (no cupo todo)");
          if (m.equip) {
            const eq = m.equip as { name: string; q: number; isNew: boolean; better: boolean };
            const qn = QUALITY[eq.q]?.name ?? "";
            L.current.toast(true, eq.isNew ? `⚔️ ¡Botín! ${eq.name}` : eq.better ? `⚔️ ¡Mejoró! Tu ${eq.name}` : `⚔️ ${eq.name} repetida: se volvió chatarra`);
            if (eq.q >= 3 && (eq.isNew || eq.better)) setBanner({ big: `¡${qn}!`, sub: eq.name, tone: "win", at: Date.now() });
            if (eq.isNew || eq.better) sfx("forge");
          }
          if (m.ate) {
            const ate = m.ate as { name: string; heal: number; sta?: number };
            play("pop");
            // Brillitos sobre el avatar (en cualquier cuarto): vida, estamina o los dos
            if (ate.heal) avatarFx(me, /poci|elixir/i.test(ate.name) ? "potion" : "heal");
            if (ate.sta) window.setTimeout(() => avatarFx(me, "sta"), ate.heal ? 250 : 0);
            L.current.toast(true, `${ate.name}: ${[ate.heal ? `+${ate.heal} de vida` : "", ate.sta ? `+${ate.sta} de estamina` : ""].filter(Boolean).join(" y ") || "listo"}`);
          }
          if (m.toast) L.current.toast(true, String(m.toast));
          if (m.dead) {
            const d = m.dead as { lost: Record<string, number>; floor: number; wild?: string; lv?: [number, number] };
            const lvTxt = d.lv ? ` Bajaste del nivel ${d.lv[0]} al ${d.lv[1]}.` : "";
            if (d.wild) {
              play("escape");
              L.current.toast(false, `💀 Te derrotaron en ${d.wild}. Despertaste en la llegada de la zona.${lvTxt}`);
            } else {
            const lost = Object.entries(d.lost)
              .map(([id, q]) => `${q} ${ITEM_BY_ID[id]?.name.toLowerCase() ?? id}`)
              .join(", ");
            play("escape");
            L.current.toast(false, `💀 Te derrotaron en el piso ${d.floor}. Despertaste en la entrada${lost ? ` y perdiste: ${lost}` : ""}.${lvTxt}`);
          }
          }
          if (m.boss) {
            const bz = m.boss as { name: string; coins: number; ring: string; first: boolean; pct: number; later: boolean };
            L.current.toast(
              true,
              `🏆 ¡Derrotaste al ${bz.name}! +${fmt(bz.coins)} ${L.current.cur}${bz.later ? " (por cobrar)" : ""}${bz.first ? " · primera vez: premio doble" : ""}${bz.ring ? ` y ${bz.ring}` : ""}`,
            );
          }
          if (m.chest) {
            const c = m.chest as { n: number; text: string; coins: number; later: boolean; rar?: ChestRarity };
            const c2 = c as typeof c & { mimic?: boolean };
            const what = c2.mimic && c.rar ? `El mímico soltó un cofre ${CHEST_INFO[c.rar].name.toLowerCase()}` : (c as { locked?: boolean }).locked && c.rar ? `🗝️ Usaste una llave y adentro había algo ${CHEST_INFO[c.rar].name.toLowerCase()}` : c.rar ? `Cofre ${CHEST_INFO[c.rar].name.toLowerCase()}` : `Cofre del piso ${c.n}`;
            L.current.toast(true, `🎁 ${what}: ${c.text ? c.text + " y " : ""}${fmt(c.coins)} ${L.current.cur}${c.later ? " (por cobrar)" : ""}`);
            if (c.rar === "legend" || c.rar === "mitico" || c.rar === "epico")
              setBanner({ big: `¡Cofre ${CHEST_INFO[c.rar].name.toLowerCase()}!`, sub: `${c.text ? c.text + " · " : ""}+${fmt(c.coins)} ${L.current.cur}`, tone: "win", at: Date.now() });
          }
          return;
        }
      }
    };
    listeners.add(on);
    return () => void listeners.delete(on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Limpieza: lo que ya pasó se borra
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = performance.now();
      draw.fx = draw.fx.filter((f) => now - f.at < (f.k === "spell" ? 2400 : 1500));
      draw.swings = draw.swings.filter((s) => now - s.at < 400);
      for (const [k, m] of draw.mons) if (m.deadAt && now - m.deadAt > (BOSS_ANIMS[m.k] ? BOSS_DEATH_MS + 700 : MON_BY_ID[m.k]?.boss ? 1600 : 420)) draw.mons.delete(k);
      if (draw.proj?.length) draw.proj = draw.proj.filter((pr) => now < pr.t0 + pr.step * (pr.path.length / 2 + 1));
      if (draw.hov?.length) draw.hov = draw.hov.filter((h) => now < h.until);
      if (draw.warn?.length) draw.warn = draw.warn.filter((w) => now - w.at < 400);
      for (const [k, t] of draw.hurt) if (now - t > 1200) draw.hurt.delete(k);
    }, 400);
    return () => window.clearInterval(id);
  }, [draw]);

  // Al entrar o salir de la mina
  // Las barras del horno llegan solas a la mochila cuando están listas
  useEffect(() => {
    const sm = view?.me.smelt;
    if (!inMine || !sm?.length) return;
    const ready = Math.min(...sm.map((x) => x.ready)) + (view?.skew ?? 0);
    const id = window.setTimeout(() => a.send({ t: "mn-collect" }), Math.max(0, ready - Date.now()) + 400);
    return () => window.clearTimeout(id);
  }, [inMine, view?.me.smelt, view?.skew]);

  useEffect(() => {
    if (wild) {
      // (los monstruos llegan con «mn-floor» al entrar: aquí no se borran)
      setPanel(null);
      return;
    }
    if (!inMine) {
      setPanel(null);
      draw.mons.clear();
      return;
    }
    a.send({ t: "mn-state" });
    if (!n) {
      draw.mons.clear();
      setFloorInfo(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner]);

  // ── acciones ──
  const jobs = useRef<Job | null>(null);
  // ── ¿Bajar? (se pregunta al llegar a la escalera) ──
  const [ask, setAsk] = useState<Ask | null>(null);
  const askRef = useRef<Ask | null>(null);
  const openAsk = (q: Ask | null) => {
    askRef.current = q;
    setAsk(q);
    if (q) sfx("tell", 0.6);
  };
  // Si se aleja de la escalera, la pregunta se va sola
  useEffect(() => {
    if (!ask) return;
    const id = window.setInterval(() => {
      const mp = myPos();
      const q = askRef.current;
      if (!mp || !q) return;
      if (distTo(mp.x, mp.y, q.job.x, q.job.y, q.job.w, q.job.d) > 1.5) openAsk(null);
    }, 300);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask]);
  const confirmAsk = () => {
    const q = askRef.current;
    if (!q) return;
    openAsk(null);
    startJob(q.job);
  };
  const lastAtk = useRef(0);
  const weapon = WEAPON_BY_ID[view?.me.weapon ?? "espada_oxidada"] ?? WEAPONS[0];
  const weaponRef = useRef(weapon);
  weaponRef.current = weapon;
  const pickRef = useRef(0);
  pickRef.current = view?.me.pick ?? 0;

  /** Golpe con el arma hacia una dirección (se ve al momento; el servidor dice a quién le dio) */
  const swing = (dir: number, tgt?: number) => {
    const w = weaponRef.current;
    const now = performance.now();
    const spd = buffsRef.current.filter((x) => x.until > now).reduce((t, x) => t + (x.b.spd ?? 0), 0);
    const gap = viewRef.current?.me?.gap ?? w.speed * agiMult(viewRef.current?.me);
    if (now - lastAtk.current < gap / (1 + spd)) return false;
    lastAtk.current = now;
    draw.swings.push({ login: L.current.me, dir, w: w.type, c: w.color, at: now, img: `wp_${w.id}` });
    sfx(w.type === "mazo" ? "heavy" : "swing");
    L.current.send({ t: "mn-atk", dir, fid: fidRef.current, ...(tgt !== undefined ? { tgt } : {}) });
    return true;
  };

  // ── blanco marcado (clic en un monstruo o Tab): ataques y habilidades le apuntan a él ──
  const targetRef = useRef<number | null>(null);
  const setTarget = (id: number | null) => {
    targetRef.current = id;
    draw.target = id ?? undefined;
  };
  /** El blanco marcado si sigue vivo y a ese alcance; si no, el más cercano */
  const pickTarget = (reach: number) => {
    const mp = myPos();
    if (!mp) return null;
    const id = targetRef.current;
    const mo = id !== null ? draw.mons.get(id) : undefined;
    if (mo && !mo.deadAt && !mo.dis) {
      const p = monPos(mo, performance.now());
      const big = MON_BY_ID[mo.k]?.boss ? 1 : 0;
      const d = Math.max(Math.abs(p.x - mp.fx), Math.abs(p.y - mp.fy)) - big;
      if (d <= reach) return { id: mo.id, x: p.x, y: p.y, d };
    } else if (id !== null) setTarget(null);
    return nearestMon(reach);
  };
  /** Tab: pasa al siguiente monstruo cercano */
  const cycleTarget = () => {
    const mp = myPos();
    if (!mp) return;
    const now = performance.now();
    const list = [...draw.mons.values()]
      .filter((m) => !m.deadAt && !m.ally && !m.dis)
      .map((m) => {
        const p = monPos(m, now);
        return { id: m.id, d: Math.max(Math.abs(p.x - mp.fx), Math.abs(p.y - mp.fy)) };
      })
      .filter((x) => x.d <= 10)
      .sort((a, b) => a.d - b.d);
    if (!list.length) return setTarget(null);
    const i = list.findIndex((x) => x.id === targetRef.current);
    setTarget(list[(i + 1) % list.length].id);
    sfx("tell", 0.5);
  };
  /** Atacar a lo que esté marcado (o al más cercano); los de distancia disparan en cualquier ángulo */
  const attackBest = () => {
    const t = pickTarget(reachOf());
    if (t) {
      const mp = myPos();
      if (mp) swing(dirTo(Math.round(t.x - mp.fx), Math.round(t.y - mp.fy)), t.id);
    } else attackToward();
  };

  /** El monstruo vivo más cercano al que le alcanza el arma (para el botón de atacar) */
  const nearestMon = (reach: number) => {
    const mp = myPos();
    if (!mp) return null;
    let best: { id: number; x: number; y: number; d: number } | null = null;
    for (const m of draw.mons.values()) {
      if (m.deadAt || m.ally) continue;
      const p = monPos(m, performance.now());
      const d = Math.max(Math.abs(p.x - mp.fx), Math.abs(p.y - mp.fy)) - (MON_BY_ID[m.k]?.boss ? 1 : 0);
      if (d <= reach && (!best || d < best.d)) best = { id: m.id, x: p.x, y: p.y, d };
    }
    return best;
  };
  const reachOf = () => {
    const t = weaponRef.current.type;
    return RANGED[t] ?? (t === "daga" ? 2 : t === "orbe" ? 2 : 1.5);
  };

  /** Usar la habilidad de la barra: apunta al monstruo más cercano (o hacia donde mira) */
  const castSlot = (slot: number) => {
    const me = viewRef.current?.me;
    if (!me?.cls || !fn) return;
    const id = me.kx[me.cls]?.bar[slot];
    if (!id) return;
    const now = performance.now();
    if ((cdUntil.current[id] ?? 0) > now) {
      sfx("dodge", 0.4);
      return;
    }
    const mp = myPos();
    if (!mp) return;
    const tgt = pickTarget(9);
    const dir = tgt ? dirTo(Math.round(tgt.x - mp.fx), Math.round(tgt.y - mp.fy)) : mp.dir;
    L.current.send({ t: "mn-skill", id, dir, ...(tgt ? { tgt: tgt.id } : {}) });
  };

  /** Atacar hacia algo (o hacia donde mira) */
  const attackToward = (tx?: number, ty?: number) => {
    const mp = myPos();
    if (!mp) return;
    const dir = tx === undefined || ty === undefined ? mp.dir : dirTo(Math.round(tx - mp.fx), Math.round(ty - mp.fy));
    swing(dir);
  };

  const pump = useRef(0);
  const runJobs = () => {
    if (pump.current) return;
    pump.current = window.setInterval(() => {
      const job = jobs.current;
      const room = L.current.room;
      if (!job || !room) {
        window.clearInterval(pump.current);
        pump.current = 0;
        return;
      }
      const mp = myPos();
      if (!mp) return;
      const now = performance.now();
      if (now - job.at > 15_000) {
        jobs.current = null;
        return;
      }
      // El blanco puede moverse (monstruos)
      if (job.k === "atk") {
        const mo = draw.mons.get(job.mon!);
        if (!mo || mo.deadAt) {
          jobs.current = null;
          return;
        }
        const p = monPos(mo, now);
        const big = MON_BY_ID[mo.k]?.boss ? 1 : 0;
        job.x = Math.round(p.x) - big;
        job.y = Math.round(p.y) - big;
      }
      if (job.uid !== undefined && !room.items.some((i) => i.uid === job.uid)) {
        jobs.current = null;
        return;
      }
      const reach = job.k === "atk" ? (RANGED[weaponRef.current.type] ?? (weaponRef.current.type === "daga" || weaponRef.current.type === "orbe" ? 2 : 1)) : 1;
      const d = distTo(mp.x, mp.y, job.x, job.y, job.w, job.d);
      if (d <= reach) {
        // Si iba caminando, se detiene aquí
        if (mp.moving && distTo(mp.end[0], mp.end[1], job.x, job.y, job.w, job.d) > reach) L.current.moveTo(mp.x, mp.y);
        switch (job.k) {
          case "hit":
            if (now - (job.last ?? 0) >= 380 * agiMult(viewRef.current?.me)) {
              job.last = now;
              const dir = dirTo(job.x - mp.x, job.y - mp.y);
              draw.swings.push({ login: L.current.me, dir, w: "pico", c: "#9aa4b0", at: now, img: `pk_${pickRef.current}` });
              L.current.send({ t: "mn-hit", uid: job.uid, fid: fidRef.current });
            }
            return; // sigue picando hasta que se rompa
          case "atk":
            swing(dirTo(job.x + (job.w - 1) / 2 - mp.x, job.y + (job.d - 1) / 2 - mp.y), job.mon);
            return; // sigue pegando mientras viva y esté cerca
          case "down":
          case "up":
            // Antes de cambiar de piso, se pregunta (E para confirmar)
            if (!job.ok) {
              const it = room.items.find((i) => i.uid === job.uid);
              const id = it?.id ?? "";
              const nn = n ?? 0;
              openAsk({
                job: { ...job, ok: true },
                icon: id === "mn_up" ? "⬆️" : id === "mn_hole" ? "🕳️" : "🪜",
                text: id === "mn_up" ? (nn > 1 ? `¿Subir al piso ${nn - 1}?` : "¿Subir a la entrada de la mina?") : id === "mn_hole" ? "¿Saltar al hoyo?" : id === "mn_entrance" ? "¿Bajar a la mina?" : `¿Bajar al piso ${nn + 1}?`,
                sub: id === "mn_hole" ? "Caes varios pisos de golpe" : undefined,
              });
              break;
            }
            if (job.k === "down") L.current.send({ t: "mn-down", uid: job.uid, fid: fidRef.current });
            else L.current.send({ t: "mn-up" });
            break;
          case "chest":
            L.current.send({ t: "mn-chest", uid: job.uid, fid: fidRef.current });
            break;
          case "puz":
            L.current.send({ t: "mn-puzzle", uid: job.uid, fid: fidRef.current });
            break;
          case "elev":
          case "open":
            setPanel(job.panel ?? "elevator");
            break;
        }
        jobs.current = null;
        return;
      }
      // Caminar hacia allá (el servidor busca la casilla libre más cercana)
      const key = `${job.x},${job.y}`;
      if (job.walked !== key || (!mp.moving && now - (job.last ?? 0) > 700)) {
        job.walked = key;
        job.last = now;
        L.current.moveTo(job.x + Math.floor((job.w - 1) / 2), job.y + Math.floor((job.d - 1) / 2));
      }
    }, 90);
  };
  useEffect(() => () => window.clearInterval(pump.current), []);
  useEffect(() => {
    jobs.current = null;
    setTarget(null);
    openAsk(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner]);
  const startJob = (j: Omit<Job, "at">) => {
    jobs.current = { ...j, at: performance.now() };
    runJobs();
  };

  /** Clic en el cuarto (coordenadas del mundo): ¿le diste a un monstruo? */
  const onPick = (wx: number, wy: number): boolean => {
    if (!fn) return false;
    const now = performance.now();
    let best: { id: number; key: number } | null = null;
    for (const m of draw.mons.values()) {
      if (m.deadAt || m.ally) continue;
      const md = MON_BY_ID[m.k];
      const p = monPos(m, now);
      const [sx, sy] = iso(p.x, p.y);
      const fy = sy + 16 + 2 - (md?.fly ? 14 : 0);
      const w = Math.max(20, (md?.w ?? 24) * 0.6);
      const h = (md?.h ?? 24) + 6;
      if (wx < sx - w || wx > sx + w || wy < fy - h || wy > fy + 6) continue;
      const key = p.x + p.y;
      if (!best || key > best.key) best = { id: m.id, key };
    }
    if (!best) return false;
    const mo = draw.mons.get(best.id)!;
    const p = monPos(mo, now);
    const mp = myPos();
    const big = MON_BY_ID[mo.k]?.boss ? 1 : 0;
    const job = { k: "atk" as const, mon: best.id, x: Math.round(p.x) - big, y: Math.round(p.y) - big, w: 1 + big * 2, d: 1 + big * 2 };
    setTarget(best.id);
    if (mp && Math.max(Math.abs(p.x - mp.fx), Math.abs(p.y - mp.fy)) - big <= reachOf()) swing(dirTo(Math.round(p.x - mp.fx), Math.round(p.y - mp.fy)), best.id);
    startJob(job);
    return true;
  };

  /** Clic en una casilla: rocas, escaleras, cofre, elevador, puestos… (true = ya se hizo algo) */
  const onTile = (x: number, y: number): boolean => {
    const room = L.current.room;
    if (!room || (!inMine && !wild)) return false;
    // ¿Hay un monstruo justo ahí?
    for (const m of draw.mons.values()) {
      if (m.deadAt || m.dis || m.ally) continue;
      const p = monPos(m, performance.now());
      if (MON_BY_ID[m.k]?.boss) {
        if (Math.max(Math.abs(Math.round(p.x) - x), Math.abs(Math.round(p.y) - y)) <= 1) {
          startJob({ k: "atk", mon: m.id, x: Math.round(p.x) - 1, y: Math.round(p.y) - 1, w: 3, d: 3 });
          return true;
        }
        continue;
      }
      if (Math.round(p.x) === x && Math.round(p.y) === y) {
        startJob({ k: "atk", mon: m.id, x, y, w: 1, d: 1 });
        return true;
      }
    }
    if (wild) return false;
    const it = room.items.find((i) => {
      const w = i.id === "mn_entrance" ? 2 : i.id === "mn_smith" || i.id === "mn_guild" ? (i.r % 2 ? 1 : 2) : 1;
      const d = i.id === "mn_entrance" ? 2 : i.id === "mn_smith" || i.id === "mn_guild" ? (i.r % 2 ? 2 : 1) : 1;
      return x >= i.x && x < i.x + w && y >= i.y && y < i.y + d;
    });
    if (!it) {
      jobs.current = null;
      return false;
    }
    const base = { uid: it.uid, x: it.x, y: it.y, w: 1, d: 1 };
    if (ROCKS[it.id]) {
      startJob({ k: "hit", ...base });
      return true;
    }
    switch (it.id) {
      case "mn_ladder":
      case "mn_hole":
        startJob({ k: "down", ...base });
        return true;
      case "mn_entrance":
        startJob({ k: "down", ...base, w: 2, d: 2 });
        return true;
      case "mn_up":
        startJob({ k: "up", ...base });
        return true;
      case "mn_chest":
      case "mn_chest_comun":
      case "mn_chest_raro":
      case "mn_chest_epico":
      case "mn_chest_legend":
      case "mn_chest_mitico":
        startJob({ k: "chest", ...base });
        return true;
      // Sala del acertijo
      case "mn_mural":
      case "mn_pstatue":
      case "mn_pz_fire":
      case "mn_pz_reset":
      case "mn_lever_rojo":
      case "mn_lever_azul":
      case "mn_lever_verde":
      case "mn_lever_amarillo":
        startJob({ k: "puz", ...base });
        return true;
      case "mn_elevator":
        startJob({ k: "elev", ...base, panel: "elevator" });
        return true;
      case "mn_merchant":
      case "mn_merch_rug":
        startJob({ k: "open", ...base, panel: "merchant" });
        return true;
      case "mn_smith":
      case "mn_furnace":
      case "mn_anvil":
        setPanel("smith");
        return true;
      case "mn_guild":
      case "mn_rack":
        setPanel("guild");
        return true;
    }
    jobs.current = null;
    return false;
  };

  // ── teclado: caminar dejando la tecla, espacio para atacar, E para comer ──
  const held = useRef(new Set<string>());
  const walkNow = useRef<((force: boolean) => void) | null>(null);
  useEffect(() => {
    if (!inMine && !wild) return;
    const KEYS: Record<string, [number, number]> = { arrowup: [-1, -1], w: [-1, -1], arrowdown: [1, 1], s: [1, 1], arrowleft: [-1, 1], a: [-1, 1], arrowright: [1, -1], d: [1, -1] };
    const typing = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey || L.current.busy) return;
      const k = e.key.toLowerCase();
      if (askRef.current && (k === "e" || k === "enter")) {
        e.preventDefault();
        confirmAsk();
        return;
      }
      if (askRef.current && k === "escape") {
        openAsk(null);
        return;
      }
      // En las tierras salvajes se camina como en todo el club (y la mochila y la ficha son las de siempre)
      if (wild && (KEYS[k] || k === "e" || k === "i" || k === "k")) {
        if (KEYS[k]) jobs.current = null;
        return;
      }
      if (KEYS[k]) {
        e.preventDefault();
        if (!held.current.has(k)) {
          held.current.add(k);
          walkNow.current?.(true);
        }
        jobs.current = null;
      } else if (k === " " || k === "j") {
        e.preventDefault();
        if (!fn) return;
        // Dejarlo apretado sigue atacando (y se puede caminar a la vez: ideal para los de distancia)
        held.current.add(" ");
        attackBest();
      } else if (k === "tab" && fn) {
        e.preventDefault();
        cycleTarget();
      } else if (k === "escape" && targetRef.current !== null) setTarget(null);
      else if (k === "e") eatBest();
      else if (k === "i" && !L.current.onInv) setPanel((p) => (p === "bag" ? null : "bag"));
      else if (k === "k") setPanel((p) => (p === "class" ? null : "class"));
      else if (/^[1-4]$/.test(k) && fn) {
        e.preventDefault();
        castSlot(Number(k) - 1);
      }
    };
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      held.current.delete(k === "j" ? " " : k);
      if (!KEYS[k] || wild) return;
      // Soltó: cambia de dirección al instante o se detiene en la casilla que pisa
      if ([...held.current].some((h) => KEYS[h])) walkNow.current?.(true);
      else {
        const av = L.current.avatars[L.current.me];
        if (!av || !av.path.length) return;
        const step = av.step ?? (n ? 270 : 380);
        const t = (performance.now() - av.t0) / step;
        if (t >= av.path.length - 1) return;
        const [x, y] = av.path[Math.max(0, Math.floor(t))];
        L.current.moveTo(x, y, new Set());
      }
    };
    // Ataque continuo mientras se deja apretado el espacio
    const atkId = window.setInterval(() => {
      if (held.current.has(" ") && !L.current.busy) attackBest();
    }, 120);
    const blur = () => held.current.clear();
    // Mientras se deja la tecla: camina siempre 2 casillas adelante (así nunca se
    // queda esperando al servidor entre paso y paso) y el propio avatar arranca
    // al instante (predicción). Si la diagonal está tapada, se resbala por un lado.
    let aim = "";
    const dirNow = (): [number, number] => {
      let dx = 0;
      let dy = 0;
      for (const k of held.current) {
        const v = KEYS[k];
        if (v) (dx += v[0]), (dy += v[1]);
      }
      return [Math.sign(dx), Math.sign(dy)];
    };
    // Casillas con monstruo (el servidor tampoco deja pisarlas) y las de otros jugadores
    const occAt = (): Set<string> => {
      const occ = new Set<string>();
      const now = performance.now();
      for (const m of draw.mons.values()) {
        if (m.deadAt || m.ally || m.dis) continue;
        occ.add(`${m.x},${m.y}`);
        const p = monPos(m, now);
        occ.add(`${Math.round(p.x)},${Math.round(p.y)}`);
      }
      for (const o of Object.values(L.current.avatars)) if (o.login !== L.current.me) {
        const e = o.path.length ? o.path[o.path.length - 1] : [o.x, o.y];
        occ.add(`${e[0]},${e[1]}`);
      }
      return occ;
    };
    let gridCache: { room: unknown; g: ReturnType<typeof gridOf> | null } = { room: null, g: null };
    const walk = (force: boolean) => {
      if (L.current.busy) return;
      const [dx, dy] = dirNow();
      if (!dx && !dy) return;
      const av = L.current.avatars[L.current.me];
      if (!av || !L.current.room) return;
      const now = performance.now();
      const step = av.step ?? (n ? 270 : 380);
      const t = av.path.length ? (now - av.t0) / step : 0;
      const k = Math.min(av.path.length, Math.max(0, Math.floor(t)));
      const from: [number, number] = av.path.length && t < av.path.length ? av.path[k] : av.path.length ? av.path[av.path.length - 1] : [av.x, av.y];
      const occ = occAt();
      if (gridCache.room !== L.current.room) gridCache = { room: L.current.room, g: gridOf(L.current.room) };
      const grid = gridCache.g!;
      const line = (ex: number, ey: number): [number, number] | null => {
        for (let i = 2; i >= 1; i--) {
          const tx = from[0] + ex * i;
          const ty = from[1] + ey * i;
          if (straightPath(grid, { x: from[0], y: from[1] }, { x: tx, y: ty }, occ)) return [tx, ty];
        }
        return null;
      };
      const to = line(dx, dy) ?? (dx && dy ? line(dx, 0) ?? line(0, dy) : null);
      if (!to) return;
      const left = av.path.length ? av.t0 + av.path.length * step - now : 0;
      const key = `${dx},${dy},${to[0]},${to[1]}`;
      if (!force && key === aim && left > step * 1.2) return;
      aim = key;
      L.current.moveTo(to[0], to[1], occ);
    };
    walkNow.current = walk;
    const id = window.setInterval(() => walk(false), 40);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.clearInterval(id);
      window.clearInterval(atkId);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      held.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inMine, n, wild, fn]);

  /** Comer lo que más cure (sin pasarse mucho de la vida que falta) */
  const eatBest = () => {
    const v = viewRef.current;
    if (!v) return;
    const need = v.me.max - v.me.hp;
    if (need <= 0) return L.current.toast(true, "Tienes la vida llena");
    const opts = [
      ...Object.entries(v.me.bag)
        .filter(([id]) => ITEM_BY_ID[id]?.heal)
        .map(([id]) => ({ id, heal: ITEM_BY_ID[id].heal! })),
      ...v.food.map((f) => ({ id: f.id, heal: f.heal })),
    ];
    if (!opts.length) return L.current.toast(false, "No traes comida: compra en el gremio o trae algo de tu granja");
    opts.sort((x, y) => Math.abs(x.heal - need) - Math.abs(y.heal - need));
    L.current.send({ t: "mn-eat", id: opts[0].id });
  };

  // ── lo que se dibuja encima del cuarto ──
  const me = view?.me ?? null;
  const biome: Biome | null = n ? floorInfo?.biome ?? ((L.current.room?.cave as Biome) || "tierra") : null;
  const hurtFlash = Date.now() - hurtAt < 350;
  const [, force] = useState(0);
  useEffect(() => {
    if (!hurtAt) return;
    const t = window.setTimeout(() => force((k) => k + 1), 360);
    return () => window.clearTimeout(t);
  }, [hurtAt]);
  // El letrero grande se quita solo
  useEffect(() => {
    if (!banner) return;
    const t = window.setTimeout(() => setBanner(null), banner.tone === "win" ? 4200 : 2800);
    return () => window.clearTimeout(t);
  }, [banner]);
  // Cuenta del jefe que vuelve
  useEffect(() => {
    if (!floorInfo?.bossAt) return;
    const id = window.setInterval(() => force((k) => k + 1), 20_000);
    return () => window.clearInterval(id);
  }, [floorInfo?.bossAt]);
  const bossPct = boss ? Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.max)) * 100)) : 0;
  const hud = inMine || wild ? (
    <>
      {hurtFlash && <div className="mn-hurt" aria-hidden />}
      {!wild && <div className="mn-hud">
        <div className="mn-hud__title">
          {n ? (
            <>
              <b>
                {BIOMES[biome!].emoji} Piso {n}
              </b>
              <small>
                {floorInfo?.infested
                  ? "⚠️ ¡Infestado! Acaba con todos para bajar"
                  : floorInfo?.kind === "arena"
                    ? boss
                      ? floorInfo.trapped
                        ? "🔒 Arena sellada: derrota al jefe para salir"
                        : "👑 Arena del jefe: derrótalo para bajar"
                      : floorInfo.bossAt > Date.now()
                        ? `👑 El jefe vuelve en ${Math.ceil((floorInfo.bossAt - Date.now()) / 60_000)} min`
                        : "👑 Arena del jefe"
                    : floorInfo?.kname && floorInfo.kind !== "cueva"
                      ? floorInfo.kname
                      : BIOMES[biome!].name}
                {floorInfo && !floorInfo.infested && floorInfo.kind !== "arena" && floorInfo.left > 0 ? ` · 👾 ${floorInfo.left}` : ""}
              </small>
            </>
          ) : (
            <>
              <b>⛏️ Entrada de la mina</b>
              <small>{me ? `Lo más hondo: piso ${me.deepest}` : "…"}</small>
            </>
          )}
        </div>
        {me && (
          <div className="mn-hp" title={`Vida: ${me.hp} de ${me.max}`}>
            <span>❤️</span>
            <div className="mn-hp__bar">
              <i style={{ width: `${Math.max(0, Math.min(100, (me.hp / me.max) * 100))}%` }} className={me.hp / me.max < 0.3 ? "is-low" : ""} />
            </div>
            <b>
              {me.hp}/{me.max}
            </b>
          </div>
        )}
        {me && (
          <div className="mn-gear">
            <span title={WEAPON_TYPES[weapon.type].desc}>
              <WIcon name={`wp_${weapon.id}`} size={20} /> {weapon.name}
              {me.wlv?.[weapon.id] ? <em className="mn-plus">+{me.wlv[weapon.id]}</em> : null} <small>{weapon.min}-{weapon.max}</small>
            </span>
            <span>
              <WIcon name={`pk_${me.pick}`} size={20} /> {PICKS[me.pick].name}
            </span>
            {me.armor && ARMOR_BY_ID[me.armor] && (
              <span title={ARMOR_BY_ID[me.armor].desc}>
                {ARMOR_BY_ID[me.armor].emoji} {ARMOR_BY_ID[me.armor].name}
              </span>
            )}
            {me.def > 0 && <span>🛡️ {me.def}</span>}
            {fkeys > 0 && n ? <span title="Llaves de este piso: abren sus cofres con candado (no salen del piso)">🗝️ {fkeys}</span> : null}
          </div>
        )}
      </div>}
      {n && boss?.awake ? (
        <div className={`mn-boss is-p${boss.phase}`}>
          <div className="mn-boss__head">
            <b>
              {boss.name}
              {boss.lv ? <em className="mn-lv"> Nv {boss.lv}</em> : null}
            </b>
            <small>{boss.title}</small>
            <span className="mn-boss__phase" title={`Fase ${boss.phase} de 3`}>
              {[1, 2, 3].map((k) => (
                <i key={k} className={k <= boss.phase ? "is-on" : ""} />
              ))}
            </span>
          </div>
          <div className="mn-boss__bar">
            <em style={{ width: `${bossPct}%` }} />
            <i style={{ width: `${bossPct}%` }} />
            <u style={{ left: "33%" }} />
            <u style={{ left: "66%" }} />
          </div>
          <div className="mn-boss__num">
            {fmt(Math.max(0, boss.hp))} / {fmt(boss.max)}
          </div>
        </div>
      ) : null}
      {n && pz && !pz.solved ? <PuzzleHud pz={pz} room={L.current.room} draw={draw} /> : null}
      {banner && (
        <div key={banner.at} className={`mn-banner is-${banner.tone}`} aria-live="polite">
          <b>{banner.big}</b>
          {banner.sub && <small>{banner.sub}</small>}
        </div>
      )}
      {fn > 0 && me?.cls ? <SkillBar me={me} cdUntil={cdUntil.current} buffs={buffsRef.current} onCast={castSlot} /> : null}
      {ask && (
        <div className="mn-ask" role="dialog" aria-label={ask.text}>
          <span className="mn-ask__i">{ask.icon}</span>
          <div className="mn-ask__t">
            <b>{ask.text}</b>
            {ask.sub && <small>{ask.sub}</small>}
          </div>
          <button type="button" className="cas-btn is-main" onClick={confirmAsk}>
            Sí <kbd>E</kbd>
          </button>
          <button type="button" className="cas-btn" onClick={() => openAsk(null)}>
            No <kbd>Esc</kbd>
          </button>
        </div>
      )}
      <div className={`mn-actions ${wild ? "is-wild" : ""}`}>
        {fn > 0 && (
          <button
            type="button"
            className="mn-act is-atk"
            onClick={() => {
              attackBest();
            }}
            title="Atacar (espacio; déjalo apretado para seguir atacando · Tab cambia de blanco)"
          >
            <WIcon name={`wp_${weapon.id}`} size={36} />
          </button>
        )}
        {!wild && (
          <>
            <button type="button" className="mn-act" onClick={eatBest} title="Comer (E)">
              🍞
            </button>
            <button type="button" className="mn-act" onClick={() => (L.current.onInv ? L.current.onInv() : setPanel(panel === "bag" ? null : "bag"))} title="Mochila (I)">
              🎒
            </button>
          </>
        )}
        {!n && !wild && (
          <>
            <button type="button" className="mn-act" onClick={() => setPanel("smith")} title="Herrería">
              🔨
            </button>
            <button type="button" className="mn-act" onClick={() => setPanel("guild")} title="Gremio">
              🛡️
            </button>
          </>
        )}
        {!wild && (() => {
          const pr = me?.cls ? me.kx[me.cls] : null;
          const kp = pr ? skillPoints(pr) : 0;
          return (
            <button type="button" className={`mn-act ${kp > 0 ? "has-pts" : ""}`} onClick={() => setPanel("class")} title={me?.cls ? `Clase: ${CLASS_BY_ID[me.cls].name} (K)` : "Elegir clase (K)"}>
              {me?.cls ? CLASS_BY_ID[me.cls].icon : "⭐"}
              {kp > 0 ? <i className="mn-act__badge">{kp}</i> : null}
            </button>
          );
        })()}
        {!wild && <button type="button" className={`mn-act ${me?.pts ? "has-pts" : ""}`} onClick={() => setPanel("stats")} title={me?.pts ? `Tu minero: tienes ${me.pts} puntos para repartir` : "Tu minero"}>
          📊{me?.pts ? <i className="mn-act__badge">{me.pts}</i> : null}
        </button>}
      </div>
    </>
  ) : null;

  const close = () => setPanel(null);
  const common = { v: view, cur: a.cur, send: a.send, onClose: close, buying, last };
  const panels = inMine ? (
    <>
      {panel === "bag" && <BagPanel {...common} />}
      {panel === "smith" && <SmithPanel {...common} balance={a.balance} />}
      {panel === "guild" && <GuildPanel {...common} balance={a.balance} />}
      {panel === "merchant" && n > 0 && <MerchantPanel {...common} balance={a.balance} floor={n} />}
      {panel === "elevator" && (
        <ElevatorPanel
          {...common}
          floor={n}
          onEnter={() => {
            // Caminar hasta el hoyo de la entrada y bajar al piso 1
            const ent = L.current.room?.items.find((i) => i.id === "mn_entrance");
            close();
            if (ent) startJob({ k: "down", uid: ent.uid, x: ent.x, y: ent.y, w: 2, d: 2, ok: true });
          }}
        />
      )}
      {panel === "stats" && <StatsPanel {...common} />}
      {panel === "class" && <ClassPanel {...common} atGuild={!n} />}
    </>
  ) : null;

  return {
    draw: fn ? draw : null,
    inMine,
    inFloor: n > 0,
    /** Se pelea aquí (un piso de la mina o una tierra salvaje) */
    inFight: fn > 0,
    wild,
    onPick,
    onTile,
    hud,
    panels,
    panelOpen: panel !== null,
    closePanel: close,
    /** Abrir una ventana de la mina desde el menú del juego (mochila, clase…) */
    open: (p: "bag" | "class" | "stats") => setPanel((cur) => (cur === p ? null : p)),
  };
}

// ════════════════════ ventanas ════════════════════

interface PanelProps {
  v: MineView | null;
  cur: string;
  send: (m: Record<string, unknown>) => void;
  onClose: () => void;
  buying: string | null;
  last: Msg | null;
  balance?: number | null;
}

const ARMOR_KIND_NAME: Record<string, string> = { pesada: "armadura pesada", ligera: "armadura ligera", tunica: "túnica" };
const KIND_NAMES: Record<MineItemKind, string> = { ore: "Minerales", bar: "Barras", gem: "Gemas", geode: "Geodas", mineral: "Colección", loot: "Botín", food: "Comida", misc: "Otros" };
const KIND_ORDER: MineItemKind[] = ["food", "ore", "bar", "gem", "geode", "mineral", "loot", "misc"];

export function Tabs<T extends string>({ tabs, tab, set }: { tabs: Array<[T, string]>; tab: T; set: (t: T) => void }) {
  return (
    <div className="fs-tabs" role="tablist">
      {tabs.map(([id, label]) => (
        <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : ""} onClick={() => (play("click"), set(id))}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** Cartel de «¡Comprado!» / «¡Vendido!» con lo último que llegó */
export function useResult(last: Msg | null, cur: string) {
  const [banner, show] = useBanner();
  const seen = useRef<Msg | null>(last);
  useEffect(() => {
    if (!last || last === seen.current) return;
    seen.current = last;
    const bought = last.bought as { text: string } | undefined;
    const sold = last.sold as { n: number; total: number; later: boolean } | undefined;
    if (bought?.text) {
      play("gift");
      show({ kind: "win", text: "¡Listo!", sub: bought.text.replace(/^\S+ /, "") });
    } else if (sold) {
      play("coin");
      show({ kind: "win", text: `+${fmt(sold.total)} ${cur}`, sub: sold.later ? "Por cobrar: llega cuando el streamer abra la app" : `Vendiste ${sold.n} cosas` });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last]);
  return banner;
}

function BagPanel({ v, send, onClose, last, cur }: PanelProps) {
  const banner = useResult(last, cur);
  const me = v?.me;
  const groups = useMemo(() => {
    const out = new Map<MineItemKind, Array<[string, number]>>();
    for (const [id, q] of Object.entries(me?.bag ?? {})) {
      const it = ITEM_BY_ID[id];
      if (!it) continue;
      const list = out.get(it.kind) ?? [];
      list.push([id, q]);
      out.set(it.kind, list);
    }
    return KIND_ORDER.filter((k) => out.has(k)).map((k) => [k, out.get(k)!] as const);
  }, [me?.bag]);
  return (
    <Shell title="🎒 Mochila" sub={me ? `${Object.keys(me.bag).length}/${me.bagSlots} lugares · ❤️ ${me.hp}/${me.max}` : "Cargando…"} onClose={onClose} fixed banner={banner}>
      {me && (
        <>
          <h4 className="mn-h">Equipo</h4>
          <div className="mn-equip">
            <label>
              <span>
                <WIcon name={`wp_${me.weapon}`} size={20} /> Arma
              </span>
              <select value={me.weapon} onChange={(e) => send({ t: "mn-equip", slot: "weapon", id: e.target.value })}>
                {me.weapons.map((w) => (
                  <option key={w} value={w}>
                    {WEAPON_BY_ID[w]?.name} ({WEAPON_BY_ID[w]?.min}-{WEAPON_BY_ID[w]?.max})
                  </option>
                ))}
              </select>
            </label>
            <label>
              👢 Botas
              <select value={me.boots ?? ""} onChange={(e) => send({ t: "mn-equip", slot: "boots", id: e.target.value || null })}>
                <option value="">Sin botas</option>
                {me.gear
                  .filter((g) => GEAR_BY_ID[g]?.slot === "boots")
                  .map((g) => (
                    <option key={g} value={g}>
                      {GEAR_BY_ID[g].name} ({GEAR_BY_ID[g].desc})
                    </option>
                  ))}
              </select>
            </label>
            {[0, 1].map((k) => (
              <label key={k}>
                💍 Anillo {k + 1}
                <select value={me.rings[k] ?? ""} onChange={(e) => send({ t: "mn-equip", slot: `ring${k}`, id: e.target.value || null })}>
                  <option value="">Ninguno</option>
                  {me.gear
                    .filter((g) => GEAR_BY_ID[g]?.slot === "ring")
                    .map((g) => (
                      <option key={g} value={g}>
                        {GEAR_BY_ID[g].name} ({GEAR_BY_ID[g].desc})
                      </option>
                    ))}
                </select>
              </label>
            ))}
          </div>
          {groups.length === 0 && <p className="cas-help">Tu mochila está vacía. ¡Baja a picar rocas!</p>}
          {groups.map(([k, list]) => (
            <div key={k}>
              <h4 className="mn-h">{KIND_NAMES[k]}</h4>
              <div className="mn-items">
                {list.map(([id, q]) => {
                  const it = ITEM_BY_ID[id];
                  return (
                    <div key={id} className="mn-item" title={it.desc ?? it.name}>
                      <span className="mn-item__e">{it.emoji}</span>
                      <span className="mn-item__n">
                        <b>{it.name}</b>
                        <small>
                          ×{q}
                          {it.heal ? ` · cura ${it.heal}` : it.price ? ` · ${fmt(it.price)} c/u` : ""}
                        </small>
                      </span>
                      {it.heal ? (
                        <button type="button" className="cas-btn" disabled={me.hp >= me.max} onClick={() => send({ t: "mn-eat", id })}>
                          Comer
                        </button>
                      ) : (
                        <button type="button" className="mn-x" title="Tirar" onClick={() => window.confirm(`¿Tirar ${q} ${it.name.toLowerCase()}?`) && send({ t: "mn-drop", id })}>
                          🗑️
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          {v.food.length > 0 && (
            <>
              <h4 className="mn-h">De tu granja</h4>
              <div className="mn-items">
                {v.food.map((f) => (
                  <div key={f.id} className="mn-item">
                    <span className="mn-item__e">{f.emoji}</span>
                    <span className="mn-item__n">
                      <b>{f.name}</b>
                      <small>
                        ×{f.n} · cura {f.heal}
                      </small>
                    </span>
                    <button type="button" className="cas-btn" disabled={me.hp >= me.max} onClick={() => send({ t: "mn-eat", id: f.id })}>
                      Comer
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </Shell>
  );
}

function useTick(ms: number) {
  const [, set] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => set((k) => k + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
}

function SmithPanel({ v, cur, send, onClose, buying, last, balance }: PanelProps) {
  const banner = useResult(last, cur);
  const [tab, setTab] = useState<"sell" | "smelt" | "geode" | "pick" | "forge">("sell");
  const [sel, setSel] = useState<Record<string, number>>({});
  const [qty, setQty] = useState(1);
  useTick(1000);
  const me = v?.me;
  const mult = (v?.cfg.mult ?? 100) / 100;
  const sellable = me ? Object.entries(me.bag).filter(([id]) => (ITEM_BY_ID[id]?.price ?? 0) > 0 && ITEM_BY_ID[id].kind !== "food") : [];
  const geodes = me ? Object.entries(me.bag).filter(([id]) => ITEM_BY_ID[id]?.kind === "geode") : [];
  const geoRes = last?.geodes as Array<{ item: string; n: number; isNew?: boolean; lost?: boolean }> | undefined;
  const now = Date.now() - (v?.skew ?? 0);
  const total = Object.entries(sel).reduce((s, [id, q]) => s + (ITEM_BY_ID[id]?.price ?? 0) * q, 0);
  return (
    <Shell title="🔨 Herrería" sub={`Saldo: ${balance === null || balance === undefined ? "—" : fmt(balance)} ${cur}`} onClose={onClose} fixed banner={banner}>
      <Tabs
        tabs={[
          ["sell", "💰 Vender"],
          ["smelt", "🔥 Horno"],
          ["geode", "🥚 Geodas"],
          ["pick", "⛏️ Pico"],
          ["forge", "⚒️ Forja"],
        ]}
        tab={tab}
        set={setTab}
      />
      {me && tab === "sell" && (
        <>
          {sellable.length ? (
            <div className="mn-items">
              {sellable.map(([id, q]) => {
                const it = ITEM_BY_ID[id];
                const on = sel[id] ?? 0;
                return (
                  <button key={id} type="button" className={`mn-item is-pick ${on ? "is-on" : ""}`} onClick={() => setSel((s) => ({ ...s, [id]: on ? 0 : q }))}>
                    <span className="mn-item__e">{it.emoji}</span>
                    <span className="mn-item__n">
                      <b>{it.name}</b>
                      <small>
                        ×{q} · {fmt(it.price * mult)} c/u
                      </small>
                    </span>
                    <span className="mn-check">{on ? "✓" : ""}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="cas-help">No traes nada para vender.</p>
          )}
          <div className="cas-actions">
            <button type="button" className="cas-btn" disabled={!sellable.length} onClick={() => setSel(Object.fromEntries(sellable.filter(([id]) => ITEM_BY_ID[id].kind !== "mineral" && ITEM_BY_ID[id].kind !== "bar").map(([id, q]) => [id, q])))}>
              Marcar lo de picar
            </button>
            <button
              type="button"
              className="cas-btn is-main"
              disabled={!total}
              onClick={() => {
                send({ t: "mn-sell", items: sel });
                setSel({});
              }}
            >
              Vender · {fmt(total * mult)}
            </button>
          </div>
          <p className="cas-help">Las barras sirven para mejorar tu pico; los minerales de las geodas también llenan tu colección (📊).</p>
        </>
      )}
      {me && tab === "smelt" && (
        <>
          <p className="cas-help">
            {SMELT_ORE} minerales + 1 carbón = 1 barra. Mientras se funden puedes seguir minando. Tienes ⚫ {me.bag.carbon ?? 0} de carbón.
          </p>
          <div className="fm-qty" role="group">
            {[1, 5, 10].map((k) => (
              <button key={k} type="button" className={qty === k ? "is-on" : ""} onClick={() => setQty(k)}>
                ×{k}
              </button>
            ))}
          </div>
          <div className="fs-shop">
            {Object.entries(SMELT).map(([bar, s]) => {
              const ore = ITEM_BY_ID[s.ore];
              const have = me.bag[s.ore] ?? 0;
              const can = have >= SMELT_ORE * qty && (me.bag.carbon ?? 0) >= qty;
              return (
                <div key={bar} className="fs-item">
                  <div>
                    <b>
                      {ITEM_BY_ID[bar].emoji} {ITEM_BY_ID[bar].name}
                    </b>
                    <small>
                      {SMELT_ORE * qty} {ore.name.toLowerCase()} (tienes {have}) + {qty} carbón · {Math.round((s.ms * qty) / 1000)} s
                    </small>
                  </div>
                  <button type="button" className="cas-btn is-main" disabled={!can} onClick={() => send({ t: "mn-smelt", bar, n: qty })}>
                    Fundir
                  </button>
                </div>
              );
            })}
          </div>
          {me.smelt.length > 0 && (
            <>
              <h4 className="mn-h">En el horno</h4>
              <p className="cas-help">Cuando estén listas llegan solas a tu mochila (mientras estés en la mina).</p>
              {me.smelt.map((s, k) => {
                const left = Math.max(0, Math.ceil((s.ready - now) / 1000));
                return (
                  <p key={k} className="mn-line">
                    {ITEM_BY_ID[s.bar].emoji} {s.n}× {ITEM_BY_ID[s.bar].name.toLowerCase()} · {left ? `faltan ${left} s` : "¡listas!"}
                  </p>
                );
              })}
              <button type="button" className="cas-btn is-main" disabled={!me.smelt.some((s) => s.ready <= now)} onClick={() => send({ t: "mn-collect" })}>
                Sacar las barras listas
              </button>
            </>
          )}
        </>
      )}
      {me && tab === "geode" && (
        <>
          <p className="cas-help">
            Abrir cada geoda cuesta {GEODE_FEE} {cur}. Traen minerales para tu colección, carbón o mineral para fundir.
          </p>
          {geodes.length ? (
            <div className="fs-shop">
              {geodes.map(([id, q]) => (
                <div key={id} className="fs-item">
                  <div>
                    <b>
                      {ITEM_BY_ID[id].emoji} {ITEM_BY_ID[id].name} ×{q}
                    </b>
                    <small>{ITEM_BY_ID[id].desc}</small>
                  </div>
                  <span className="mn-row">
                    <button type="button" className="cas-btn" disabled={!v?.online || buying !== null} onClick={() => send({ t: "mn-geode", id, n: 1 })}>
                      Abrir 1 · {GEODE_FEE}
                    </button>
                    {q > 1 && (
                      <button type="button" className="cas-btn is-main" disabled={!v?.online || buying !== null} onClick={() => send({ t: "mn-geode", id, n: Math.min(q, 20) })}>
                        {buying === `geode:${id}` ? "Cobrando…" : `Abrir ${Math.min(q, 20)} · ${fmt(GEODE_FEE * Math.min(q, 20))}`}
                      </button>
                    )}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="cas-help">No traes geodas. Salen de las rocas redondas con grieta.</p>
          )}
          {geoRes && (
            <div className="mn-geodes">
              {geoRes.map((g, k) => (
                <span key={k} className={g.isNew ? "is-new" : ""} title={ITEM_BY_ID[g.item]?.name}>
                  {ITEM_BY_ID[g.item]?.emoji} {g.n > 1 ? `×${g.n}` : ""} {g.isNew ? "¡Nuevo!" : ""}
                </span>
              ))}
            </div>
          )}
          {!v?.online && <p className="cas-closed">La herrería cobra cuando el streamer tiene la app abierta.</p>}
        </>
      )}
      {me && tab === "forge" && (
        <>
          <p className="cas-help">Afila tus armas con barras: cada mejora hace que pegue 12% más fuerte (hasta +{FORGE_MAX}).</p>
          <div className="fs-shop">
            {me.weapons.map((id) => {
              const w = WEAPON_BY_ID[id];
              if (!w) return null;
              const lv = me.wlv?.[id] ?? 0;
              const f = FORGE[lv + 1];
              const have = f ? me.bag[f.bar] ?? 0 : 0;
              return (
                <div key={id} className={`fs-item ${lv >= FORGE_MAX ? "is-owned" : ""}`}>
                  <div>
                    <b>
                      <WIcon name={`wp_${id}`} /> {w.name} {lv ? <em className="mn-plus">+{lv}</em> : null}
                    </b>
                    <small>
                      <span className="mn-pips" aria-label={`Nivel ${lv} de ${FORGE_MAX}`}>
                        {Array.from({ length: FORGE_MAX }, (_, k) => (
                          <i key={k} className={k < lv ? "is-on" : ""} />
                        ))}
                      </span>
                      {f ? ` ${f.n}× ${ITEM_BY_ID[f.bar].name.toLowerCase()} (tienes ${have}) · +${(lv + 1) * 12}% de daño` : " ¡Al máximo!"}
                    </small>
                  </div>
                  {f ? (
                    <button type="button" className="cas-btn is-main" disabled={!v?.online || buying !== null || have < f.n} onClick={() => (sfx("forge", 0.4), send({ t: "mn-buy", item: `forge:${id}` }))}>
                      {buying === `forge:${id}` ? "Cobrando…" : `Forjar · ${fmt(f.price)}`}
                    </button>
                  ) : (
                    <span className="fs-max">★</span>
                  )}
                </div>
              );
            })}
          </div>
          {!v?.online && <p className="cas-closed">La herrería cobra cuando el streamer tiene la app abierta.</p>}
        </>
      )}
      {me && tab === "pick" && (
        <div className="fs-shop">
          {PICKS.map((p, k) => {
            const owned = k <= me.pick;
            const next = k === me.pick + 1;
            const bars = p.bars ? me.bag[p.bars] ?? 0 : 0;
            const oven = p.bars ? me.smelt.filter((x) => x.bar === p.bars).reduce((t, x) => t + x.n, 0) : 0;
            return (
              <div key={k} className={`fs-item ${owned ? "is-owned" : ""}`}>
                <div>
                  <b>
                    <WIcon name={`pk_${k}`} /> {p.name}
                  </b>
                  <small>
                    Fuerza {p.power}
                    {p.bars ? ` · ${fmt(p.price)} + ${p.nBars}× ${ITEM_BY_ID[p.bars].name.toLowerCase()} (tienes ${bars}${oven ? ` · ${oven} en el horno` : ""})` : ""}
                  </small>
                </div>
                {owned ? (
                  <span className="fs-max">{k === me.pick ? "El tuyo" : "✓"}</span>
                ) : next ? (
                  <button type="button" className="cas-btn is-main" disabled={!v?.online || buying !== null || bars < p.nBars} onClick={() => send({ t: "mn-buy", item: "pick" })}>
                    {buying === "pick" ? "Cobrando…" : `Mejorar · ${fmt(p.price)}`}
                  </button>
                ) : (
                  <span className="fs-max">🔒</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Shell>
  );
}

function GuildPanel({ v, cur, send, onClose, buying, last, balance }: PanelProps) {
  const banner = useResult(last, cur);
  const [tab, setTab] = useState<"weapons" | "armor" | "gear" | "food" | "goals">("weapons");
  const me = v?.me;
  const buy = (item: string, price: number, label: string) => (
    <button type="button" className="cas-btn is-main" disabled={!v?.online || buying !== null} onClick={() => (play("click"), send({ t: "mn-buy", item }))}>
      {buying === item ? "Cobrando…" : `${label} · ${fmt(price)}`}
    </button>
  );
  return (
    <Shell title="🛡️ Gremio de aventureros" sub={`Saldo: ${balance === null || balance === undefined ? "—" : fmt(balance)} ${cur}`} onClose={onClose} fixed banner={banner}>
      <Tabs
        tabs={[
          ["weapons", "⚔️ Armas"],
          ["armor", "🥋 Armaduras"],
          ["gear", "💍 Equipo"],
          ["food", "🍞 Comida"],
          ["goals", "🏅 Metas"],
        ]}
        tab={tab}
        set={setTab}
      />
      {me && tab === "weapons" && (
        <div className="fs-shop">
          {!me.cls && <p className="cas-help">Las armas de clase (hachas, arcos, bastones, orbes, guadañas, laúdes, martillos y puños) aparecen cuando eliges una clase (botón ⭐).</p>}
          {WEAPONS.filter((w) => (w.price > 0 || me.weapons.includes(w.id)) && (canWield(me.cls, w.type) || me.weapons.includes(w.id))).map((w) => {
            const have = me.weapons.includes(w.id);
            const locked = me.deepest < w.unlock;
            return (
              <div key={w.id} className={`fs-item ${have ? "is-owned" : ""}`}>
                <div>
                  <b>
                    <WIcon name={`wp_${w.id}`} /> {w.name}
                  </b>
                  <small>
                    {WEAPON_TYPES[w.type].name} · daño {w.min}-{w.max} · {w.speed < 450 ? "muy rápida" : w.speed < 600 ? "rápida" : w.speed < 800 ? "normal" : "lenta"} · crítico {Math.round(w.crit * 100)}%
                  </small>
                </div>
                {have ? (
                  me.weapon === w.id ? (
                    <span className="fs-max">En la mano</span>
                  ) : !canWield(me.cls, w.type) ? (
                    <span className="fs-max">De otra clase</span>
                  ) : (
                    <button type="button" className="cas-btn" onClick={() => send({ t: "mn-equip", slot: "weapon", id: w.id })}>
                      Usar
                    </button>
                  )
                ) : locked ? (
                  <span className="fs-max">🔒 Piso {w.unlock}</span>
                ) : (
                  buy(`weapon:${w.id}`, w.price, "Comprar")
                )}
              </div>
            );
          })}
          <p className="cas-help">Hay armas que solo salen de los cofres del tesoro (cada 10 pisos).</p>
        </div>
      )}
      {me && tab === "armor" && (
        <div className="fs-shop">
          {!me.cls && <p className="cas-help">Las armaduras son de clase: primero elige una (botón ⭐).</p>}
          {ARMORS.map((a) => {
            const have = me.armors.includes(a.id);
            const fit = canWear(me.cls, a);
            const locked = me.deepest < a.unlock;
            return (
              <div key={a.id} className={`fs-item ${have ? "is-owned" : ""} ${fit ? "" : "is-off"}`}>
                <div>
                  <b>
                    {a.emoji} {a.name}
                  </b>
                  <small>
                    {a.desc} · <i>{ARMOR_KIND_NAME[a.kind]}</i>
                  </small>
                </div>
                {have ? (
                  me.armor === a.id ? (
                    <button type="button" className="cas-btn" onClick={() => send({ t: "mn-equip", slot: "armor", id: null })}>
                      Quitarme
                    </button>
                  ) : fit ? (
                    <button type="button" className="cas-btn" onClick={() => send({ t: "mn-equip", slot: "armor", id: a.id })}>
                      Ponerme
                    </button>
                  ) : (
                    <span className="fs-max">De otra clase</span>
                  )
                ) : !fit ? (
                  <span className="fs-max">De otra clase</span>
                ) : locked ? (
                  <span className="fs-max">🔒 Piso {a.unlock}</span>
                ) : (
                  buy(`armor:${a.id}`, a.price, "Comprar")
                )}
              </div>
            );
          })}
        </div>
      )}
      {me && tab === "gear" && (
        <div className="fs-shop">
          {GEAR.map((g) => {
            const have = me.gear.includes(g.id);
            const locked = me.deepest < g.unlock;
            return (
              <div key={g.id} className={`fs-item ${have ? "is-owned" : ""}`}>
                <div>
                  <b>
                    {g.emoji} {g.name}
                  </b>
                  <small>{g.desc}</small>
                </div>
                {have ? <span className="fs-max">Lo tienes</span> : locked ? <span className="fs-max">🔒 Piso {g.unlock}</span> : buy(`gear:${g.id}`, g.price, "Comprar")}
              </div>
            );
          })}
          <div className="fs-item">
            <div>
              <b>🎒 Mochila</b>
              <small>
                Ahora caben {BAG_SLOTS[me.bagLv]} cosas distintas
                {me.bagLv + 1 < BAG_SLOTS.length ? ` · la siguiente: ${BAG_SLOTS[me.bagLv + 1]}` : ""}
              </small>
            </div>
            {me.bagLv + 1 < BAG_SLOTS.length ? buy("bag", BAG_PRICES[me.bagLv + 1], "Agrandar") : <span className="fs-max">Máximo</span>}
          </div>

        </div>
      )}
      {me && tab === "food" && (
        <div className="fs-shop">
          {GUILD_FOOD.map((f) => (
            <div key={f.id} className="fs-item">
              <div>
                <b>
                  {ITEM_BY_ID[f.id].emoji} {ITEM_BY_ID[f.id].name}
                </b>
                <small>
                  Cura {ITEM_BY_ID[f.id].heal} de vida · traes {me.bag[f.id] ?? 0}
                </small>
              </div>
              {buy(`food:${f.id}`, f.price, "Comprar")}
            </div>
          ))}
          <p className="cas-help">También puedes comer lo de tu granja (frutas, verduras, huevos, quesos…) desde la mochila.</p>
        </div>
      )}
      {me && tab === "goals" && (
        <div className="fs-shop">
          {GOALS.map((g) => {
            const k = me.kills[g.id] ?? 0;
            const done = me.goals.includes(g.id);
            return (
              <div key={g.id} className={`fs-item ${done ? "is-owned" : ""}`}>
                <div>
                  <b>
                    {g.emoji} {g.name}: {Math.min(k, g.n)}/{g.n}
                  </b>
                  <small>
                    Premio: {fmt(g.coins)} {cur}
                    {g.gear ? ` + ${GEAR_BY_ID[g.gear].emoji} ${GEAR_BY_ID[g.gear].name}` : ""}
                  </small>
                  <div className="mn-prog">
                    <i style={{ width: `${Math.min(100, (k / g.n) * 100)}%` }} />
                  </div>
                </div>
                {done ? (
                  <span className="fs-max">✓ Cobrada</span>
                ) : (
                  <button type="button" className="cas-btn is-main" disabled={k < g.n} onClick={() => send({ t: "mn-goal", id: g.id })}>
                    Cobrar
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {!v?.online && <p className="cas-closed">El gremio cobra cuando el streamer tiene la app abierta.</p>}
    </Shell>
  );
}

function ElevatorPanel({ v, send, onClose, floor, onEnter }: PanelProps & { floor: number; onEnter: () => void }) {
  const me = v?.me;
  const stops = me ? Array.from({ length: Math.floor(me.deepest / 5) }, (_, k) => (k + 1) * 5) : [];
  return (
    <Shell title="🛗 Elevador" sub={me ? `Lo más hondo que has llegado: piso ${me.deepest}` : "…"} onClose={onClose} fixed>
      <div className="mn-floors">
        <button type="button" className={`mn-floor ${floor === 0 ? "is-on" : ""}`} disabled={floor === 0} onClick={() => (send({ t: "mn-go", floor: 0 }), onClose())}>
          ⛏️ Entrada
        </button>
        {stops.map((k) => (
          <button key={k} type="button" className={`mn-floor is-${biomeOf(k, Math.floor((Date.now() - (v?.skew ?? 0)) / MINE_DAY_MS))} ${floor === k ? "is-on" : ""}`} title={BIOMES[biomeOf(k, Math.floor((Date.now() - (v?.skew ?? 0)) / MINE_DAY_MS))].name} disabled={floor === k} onClick={() => (play("door"), send({ t: "mn-go", floor: k }), onClose())}>
            {BIOMES[biomeOf(k, Math.floor((Date.now() - (v?.skew ?? 0)) / MINE_DAY_MS))].emoji} {k}
            {CHESTS[k] && !me?.chests.includes(k) ? " 🎁" : ""}
            {isBossFloor(k) ? " 👑" : ""}
          </button>
        ))}
      </div>
      {floor === 0 && (
        <button type="button" className="cas-btn is-main" onClick={onEnter}>
          ⛏️ Bajar al piso 1
        </button>
      )}
      <p className="cas-help">
        {floor === 0 ? "Para empezar entra por el hoyo de la mina (la entrada con escalera): tócalo o usa el botón. " : ""}
        {stops.length ? "El elevador te lleva a los pisos que ya alcanzaste, de 5 en 5." : "El elevador se abre cada 5 pisos: baja hasta el piso 5 por las escaleras de cada piso."}
        {stops.some(isBossFloor) ? " 👑 Los pisos con corona son arenas de jefe: si el jefe está vivo, no podrás salir hasta derrotarlo." : ""}
      </p>
    </Shell>
  );
}

function StatsPanel({ v, onClose, cur, send, buying, last }: PanelProps) {
  const banner = useResult(last, cur);
  const me = v?.me;
  const used = me ? Object.values(me.st ?? {}).reduce((a, b) => a + b, 0) : 0;
  const bar = (xp: number) => {
    const next = nextLevelXp(xp);
    const prev = prevLevelXp(xp);
    return next ? Math.min(100, ((xp - prev) / (next - prev)) * 100) : 100;
  };
  return (
    <Shell title="📊 Tu minero" sub={me ? `Llevas ganado ${fmt(me.earned)} ${cur} en la mina` : "…"} onClose={onClose} fixed banner={banner}>
      {me && (
        <>
          <div className="mn-char">
            <div className="mn-char__sum">
              <span>
                ❤️ <b>{me.max}</b>
                <small>vida</small>
              </span>
              <span>
                ⚔️ <b>{me.atk}%</b>
                <small>daño</small>
              </span>
              <span>
                🛡️ <b>{me.def}</b>
                <small>defensa</small>
              </span>
              <span>
                💥 <b>{me.crit}%</b>
                <small>crítico</small>
              </span>
              <span>
                🔮 <b>{me.mag}%</b>
                <small>magia</small>
              </span>
            </div>
            <h4 className="mn-h">
              Atributos {me.pts > 0 ? <em className="mn-pts">{me.pts} por repartir</em> : <small> · subes puntos al subir de nivel</small>}
            </h4>
            {STATS.map((s) => {
              const val = me.st?.[s.id] ?? 0;
              return (
                <div key={s.id} className="mn-stat">
                  <span className="mn-stat__e">{s.emoji}</span>
                  <span className="mn-stat__n">
                    <b>
                      {s.name} <i>{val}</i>
                    </b>
                    <small>{s.desc}</small>
                    <span className="mn-stat__bar">
                      <i style={{ width: `${(val / STAT_MAX) * 100}%` }} />
                    </span>
                  </span>
                  <button type="button" className="mn-stat__up" disabled={me.pts <= 0 || val >= STAT_MAX} onClick={() => send({ t: "mn-stat", s: s.id })} title={`Subir ${s.name.toLowerCase()}`} aria-label={`Subir ${s.name.toLowerCase()}`}>
                    +
                  </button>
                </div>
              );
            })}
            {used > 0 && (
              <div className="cas-actions">
                <button type="button" className="cas-btn" disabled={!v?.online || buying !== null} onClick={() => send({ t: "mn-buy", item: "stats" })} title="Solo en la entrada de la mina">
                  {buying === "stats" ? "Cobrando…" : `Repartir de nuevo · ${fmt(STAT_RESET_PRICE)} ${cur}`}
                </button>
              </div>
            )}
          </div>
          <div className="mn-skill">
            <b>⛏️ Minería · nivel {levelOf(me.mxp)}</b>
            <div className="mn-prog">
              <i style={{ width: `${bar(me.mxp)}%` }} />
            </div>
            <small>Cada nivel da más minerales; desde el 5, uno extra por veta.</small>
          </div>
          <div className="mn-skill">
            <b>⚔️ Combate · nivel {levelOf(me.cxp)}</b>
            <div className="mn-prog">
              <i style={{ width: `${bar(me.cxp)}%` }} />
            </div>
            <small>Cada nivel: +5 de vida, más daño, más críticos y 3 puntos de atributo (minería da 2).</small>
          </div>
          <p className="mn-line">
            🕳️ Lo más hondo: piso {me.deepest} · 💀 Derrotas: {me.deaths}
          </p>
          <h4 className="mn-h">
            Colección de minerales ({MINERALS.filter((m) => me.dex[m]).length}/{MINERALS.length})
          </h4>
          <div className="mn-dex">
            {MINERALS.map((id) => (
              <span key={id} className={me.dex[id] ? "is-have" : ""} title={me.dex[id] ? `${ITEM_BY_ID[id].name} ×${me.dex[id]}` : "???"}>
                {me.dex[id] ? ITEM_BY_ID[id].emoji : "❔"}
              </span>
            ))}
          </div>
          <h4 className="mn-h">Monstruos derrotados</h4>
          <div className="mn-dex is-wide">
            {GOALS.map((g) => (
              <span key={g.id} className="is-have">
                {g.emoji} {me.kills[g.id] ?? 0}
              </span>
            ))}
          </div>
        </>
      )}
    </Shell>
  );
}

export { ITEMS, MINA_ROOM };


const PZ_INFO: Record<PuzzleKind, { title: string; icon: string }> = {
  palancas: { title: "Acertijo de las palancas", icon: "🎚️" },
  runas: { title: "Acertijo de las runas", icon: "💠" },
  estatuas: { title: "Acertijo de las estatuas", icon: "🗿" },
  braseros: { title: "Acertijo de los braseros", icon: "🔥" },
};

/** Cuadro que explica el acertijo de la sala, paso a paso, con lo que llevas */
function PuzzleHud({ pz, room, draw }: { pz: PzHud; room: Room | null | undefined; draw: MineDraw }) {
  useTick(250);
  const P = draw.puzzle;
  const items = (P?.uids ?? []).map((u) => room?.items.find((i) => i.uid === u)).filter((x): x is NonNullable<typeof x> => !!x);
  const now = performance.now();
  let done = 0;
  let of = items.length;
  let steps: string[] = [];
  let tip = "";
  if (pz.kind === "palancas") {
    done = pz.k;
    of = pz.of;
    steps = ["Toca el mural: enseña el orden con luces y notas", pz.rev ? "Jala las palancas en el orden AL REVÉS (de la última a la primera)" : "Jala las palancas en ese mismo orden"];
    tip = "Si te equivocas, se reinician. Cada color tiene su nota: también se puede memorizar de oído.";
  } else if (pz.kind === "runas") {
    done = items.filter((i) => i.on).length;
    steps = ["Párate sobre una placa: cambia ella y las de junto (arriba, abajo y a los lados)", "Enciende todas las placas a la vez"];
    tip = "Pon el puntero sobre una placa para ver cuáles cambiaría. ¿Te atoraste? Toca la piedra de reinicio.";
  } else if (pz.kind === "estatuas") {
    done = P ? items.filter((i) => statueOk(i.x, i.y, i.r, P.cx, P.cy)).length : 0;
    steps = ["Toca una estatua para girarla", "Haz que todas miren al altar: su camino de luz se pone verde"];
    tip = pz.link ? "Están encadenadas (la línea punteada): al girar una, también gira la siguiente." : "Las muescas alrededor del altar cuentan cuántas ya lo miran.";
  } else {
    done = P ? items.filter((i) => {
      const l = P.lit.get(i.uid);
      return !!l && (l[0] < 0 || l[0] > now);
    }).length : 0;
    steps = ["Toca un brasero para encenderlo", `Cada uno dura ${Math.round(pz.burn / 1000)} s: tienen que estar todos prendidos a la vez`];
    tip = "El aro de cada brasero muestra cuánto le queda. Planea tu ruta… o pide ayuda.";
  }
  const info = PZ_INFO[pz.kind];
  return (
    <div className={`mn-pz is-${pz.kind}`} role="status">
      <div className="mn-pz__head">
        <span className="mn-pz__icon">{info.icon}</span>
        <b>{info.title}</b>
        <em>{pz.prize === "puerta" ? "Premio: la escalera" : "Premio: la bóveda"}</em>
      </div>
      <ol className="mn-pz__steps">
        {steps.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ol>
      {pz.kind === "palancas" && pz.show ? (
        <div className="mn-pz__seq" aria-label="Orden del mural">
          {pz.show.map((c, i) => (
            <i key={i} className={i < (pz.showK ?? 0) ? "is-on" : ""} style={{ background: i < (pz.showK ?? 0) ? puzzleLeverCol(c) : undefined }} />
          ))}
          <small>{pz.rev ? "…y ahora al revés" : "Memorízalo"}</small>
        </div>
      ) : null}
      <div className="mn-pz__prog">
        {Array.from({ length: of }, (_, i) => (
          <i key={i} className={i < done ? "is-on" : ""} />
        ))}
        <b>
          {done}/{of}
        </b>
      </div>
      {pz.kind === "palancas" && !pz.read ? <small className="mn-pz__tip is-hint">Empieza por el mural 📜</small> : <small className="mn-pz__tip">{tip}</small>}
    </div>
  );
}


/** Gaspar, el mercader errante: lo que trae hoy en este piso */
function MerchantPanel({ v, cur, send, onClose, buying, last, balance, floor }: PanelProps & { floor: number }) {
  const banner = useResult(last, cur);
  const me = v?.me;
  const day = Math.floor((Date.now() - (v?.skew ?? 0)) / MINE_DAY_MS);
  const stock = useMemo(() => merchantStock(floor, day, me?.cls ?? null), [floor, day, me?.cls]);
  const [hello] = useState(() => MERCHANT.hello[Math.floor(Math.random() * MERCHANT.hello.length)]);
  const info = (o: MerchOffer): { icon: React.ReactNode; name: string; desc: string; owned: boolean } => {
    if (o.kind === "weapon") {
      const w = WEAPON_BY_ID[o.id];
      return { icon: <WIcon name={`wp_${w.id}`} />, name: w.name, desc: `${WEAPON_TYPES[w.type].name} · daño ${w.min}-${w.max} · crítico ${Math.round(w.crit * 100)}%`, owned: !!me?.weapons.includes(o.id) };
    }
    if (o.kind === "armor") {
      const a = ARMOR_BY_ID[o.id];
      return { icon: a.emoji, name: a.name, desc: a.desc, owned: !!me?.armors.includes(o.id) };
    }
    if (o.kind === "gear") {
      const g = GEAR_BY_ID[o.id];
      return { icon: g.emoji, name: g.name, desc: g.desc, owned: !!me?.gear.includes(o.id) };
    }
    const it = ITEM_BY_ID[o.id];
    return { icon: it.emoji, name: `${o.n > 1 ? `${o.n}× ` : ""}${it.name}`, desc: it.heal ? `Cura ${it.heal} de vida` : it.desc ?? "", owned: false };
  };
  return (
    <Shell title={`🧳 ${MERCHANT.name}, ${MERCHANT.title}`} sub={`Saldo: ${balance === null || balance === undefined ? "—" : fmt(balance)} ${cur}`} onClose={onClose} fixed banner={banner}>
      <p className="mn-merch__hello">«{hello}»</p>
      <div className="fs-shop">
        {stock.map((o) => {
          const x = info(o);
          const item = `merch:${floor}:${o.slot}`;
          return (
            <div key={o.slot} className={`fs-item ${x.owned ? "is-owned" : ""}`}>
              <div>
                <b>
                  {x.icon} {x.name}
                  {o.early ? <em className="mn-merch__tag">Solo aquí</em> : null}
                </b>
                <small>{x.desc}</small>
              </div>
              {x.owned ? (
                <span className="fs-max">Ya lo tienes</span>
              ) : (
                <button type="button" className="cas-btn is-main" disabled={!v?.online || buying !== null} onClick={() => (play("click"), send({ t: "mn-buy", item }))}>
                  {buying === item ? "Cobrando…" : `Comprar · ${fmt(o.price)}`}
                </button>
              )}
            </div>
          );
        })}
      </div>
      <p className="cas-help">
        Gaspar aparece cada 10 pisos (7, 17, 27…) y su mercancía cambia cada día de la mina. Lo marcado «Solo aquí» todavía no se consigue en el gremio a esta profundidad: por eso es más caro.
      </p>
    </Shell>
  );
}
