// Granja: la parte del servidor. Decide todo lo que vale dinero (cuánto crece
// cada cultivo, qué calidad sale, cuánto se paga), arma el cuarto de cada
// granja (y su invernadero) y deja construir dentro de los terrenos propios.
// La página solo dibuja y manda «labré aquí», «regué», «puse una cerca»…

import { randomInt, type Hold } from "./casino";
import {
  BUILD_BY_ID,
  CROP_BY_ID,
  FERT_BY_ID,
  FIXED_ESSENTIAL,
  FIXED_KEEP,
  FIXED_UID,
  HONEY_DAYS,
  MAX_PLOTS,
  PLOT_PRICES,
  TOOL_BY_ID,
  areaOf,
  barnCount,
  barnMax,
  coveredTiles,
  dayIndex,
  emptyFarm,
  farmId,
  farmOwner,
  farmRoom,
  fixFarm,
  greenhouseId,
  hasGreenhouse,
  inSeason,
  isFarm,
  isGreenhouse,
  isRainy,
  isReady,
  levelOf,
  buildWhy,
  OUTDOOR_ONLY,
  fixedItems,
  plantable,
  plotAt,
  rollQuality,
  SEASON_INFO,
  seasonDay,
  seasonOf,
  sellPrice,
  settleFarm,
  sprinkled,
  sprinklerReach,
  cropView,
  type CropView,
  tileFloor,
  tileKey,
  tileDist,
  REACH,
  wateredOn,
  xpOf,
  GH_W,
  GH_D,
  FARM_W,
  FARM_D,
  type FarmArea,
  type FarmProfile,
  type FertId,
  type Quality,
  type SizeOf,
  type ToolId,
} from "./farming";
import { toZ, toShift, SHIFT_RE, footprint, furniDef, type Placed, type Room, type Rot } from "./model";
import {
  ALL_BUNDLES_REWARD,
  ALL_BUNDLES_TEXT,
  ANIMALS,
  BUNDLES,
  BUNDLE_BY_ID,
  DEBRIS,
  FEST_PRIZES,
  FEST_THANKS,
  FESTS,
  FRUIT_TREES,
  HAY_PRICE,
  HOUSES,
  MACHINES,
  MATS,
  PRODUCTS,
  RECIPES,
  TREE_GROW,
  animalViews,
  barnThing,
  dressItems,
  festScore,
  fixExtra,
  freeHouse,
  hearts,
  isFestDay,
  machineOut,
  propArt,
  randomName,
  reqMatches,
  settleExtra,
  thingOf,
  treeQuality,
  workViews,
  type AnimalKind,
  type FarmX,
  type FestState,
  type HouseId,
  type Mat,
  type Reward,
} from "./farm-extra";

export interface FarmConfig {
  on: boolean;
  /** Ajuste de precios de venta (100 = normal) */
  mult: number;
}
export const FARM_DEFAULTS: FarmConfig = { on: true, mult: 100 };
export function cleanFarmConfig(raw: unknown): FarmConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<FarmConfig>;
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
  balance: number | null;
  owned: Record<string, number>;
  farm?: FarmProfile;
}

/** Lo que la granja necesita del club */
export interface FarmHost {
  now(): number;
  online(): boolean;
  config(): FarmConfig;
  profile(login: string, name: string): Promise<Prof>;
  /** El perfil si existe (sin crearlo) */
  existing(login: string): Promise<Prof | null>;
  saveProfile(login: string): void;
  send(connId: string, msg: unknown): void;
  toLogin(login: string, msg: unknown): void;
  toRoom(room: string, msg: unknown, except?: string): void;
  available(login: string): number | null;
  hold(login: string, name: string, amount: number, k: string): void;
  pay(login: string, amount: number, why: string): void;
  owed?(login: string): number;
  /** El cuarto de la granja cambió: guardarlo para caminar y la vista */
  setRoom(owner: string, room: Room): void;
  /** Cuántos de cada mueble tiene puestos en su cuarto */
  placedInRoom(login: string): Promise<Record<string, number>>;
  /** Dónde está (o a dónde va llegando) el avatar de alguien en ese cuarto */
  where(login: string, room: string): Promise<Array<[number, number]> | null>;
  /** ¿Hay alguien parado (o por llegar) en esas casillas? */
  peopleOn(room: string, tiles: Array<[number, number]>): Promise<string>;
  /** Lista de granjas para visitarlas (aunque su dueño no esté) */
  indexFarm(login: string, info: { name: string; plots: number; level: number; animals: number; crops: number }): void;
  /** El festival de la temporada (lo comparten todas las granjas) */
  fest(): FestState | undefined;
  setFest(f: FestState): void;
  /** Estamina del jugador (la de su aventurero): cuánta tiene y gastarla */
  stamina?(login: string, name: string): Promise<number>;
  tire?(login: string, name: string, cost: number): Promise<boolean>;
}

const fmt = (n: number) => n.toLocaleString("es-MX");
const rand = () => randomInt(1_000_000) / 1_000_000;
type Tool = "hoe" | "water" | "plant" | "fert" | "harvest" | "dig" | "auto";
const cleanName = (v: unknown, def: string) => (typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 16) : "") || def;
const sizeOf: SizeOf = (id) => {
  const d = furniDef(id);
  return d ? { w: d.size[0], d: d.size[1], rug: !!d.rug } : null;
};
const MAX_FARM_ITEMS = 2500;

/** Cuántos de cada mueble hay puestos en la granja y el invernadero */
export function farmPlaced(f: FarmProfile | undefined): Record<string, number> {
  const c: Record<string, number> = {};
  for (const p of [...(f?.items ?? []), ...(f?.gItems ?? [])]) if (!p.id.startsWith("giant_")) c[p.id] = (c[p.id] ?? 0) + 1;
  return c;
}

/** Cuántos de esos tiene puestos (afuera y en el invernadero) */
const placedCount = (f: { items: Array<{ id: string }>; gItems: Array<{ id: string }> }, id: string): number =>
  f.items.filter((i) => i.id === id).length + f.gItems.filter((i) => i.id === id).length;

export class FarmDesk {
  private lastAt = new Map<string, number>();
  constructor(private host: FarmHost) {}

  /** La granja de alguien (al día: lo que creció mientras no estaba) */
  private async farmOf(login: string, name: string): Promise<{ p: Prof; f: FarmX; news: string[] }> {
    const p = await this.host.profile(login, name);
    const now = this.host.now();
    if (!p.farm) {
      p.farm = emptyFarm(now);
      this.host.saveProfile(login);
    }
    const old = p.farm as FarmProfile & { spr?: number[]; sprinklers?: number; scarecrow?: boolean };
    // Granjas de la primera versión: los aspersores y el espantapájaros pasan a sus cosas
    if (old.spr || old.sprinklers || old.scarecrow) {
      const n = (old.spr?.length ?? 0) + (old.sprinklers ?? 0);
      if (n) p.owned.sprinkler = (p.owned.sprinkler ?? 0) + n;
      if (old.scarecrow) p.owned.scarecrow = (p.owned.scarecrow ?? 0) + 1;
      delete old.spr;
      delete old.sprinklers;
      delete old.scarecrow;
      this.host.saveProfile(login);
    }
    const f = fixFarm(p.farm, now) as FarmX;
    fixExtra(f);
    const before = f.xday;
    const news = [...settleFarm(f, now, rand), ...settleExtra(f, now, rand, sizeOf)];
    if (news.length || before !== f.xday) this.host.saveProfile(login);
    this.index(p, f, name);
    return { p, f, news };
  }

  /** La granja aparece en la lista para que otros la visiten */
  private index(p: Prof, f: FarmX, name = ""): void {
    if (f.plots > 0) this.host.indexFarm(p.login, { name: p.name || name || p.login, plots: f.plots, level: levelOf(f.xp), animals: (f.animals ?? []).length, crops: Object.values(f.tiles).filter((t) => t.c).length });
  }

  /** Arma el cuarto de una granja o su invernadero (o null si no existe) */
  async roomFor(owner: string, visitor: string): Promise<Room | null> {
    const login = farmOwner(owner);
    const p = login === visitor ? await this.host.profile(login, "") : await this.host.existing(login);
    if (!p) return null;
    const { f } = await this.farmOf(login, p.name);
    if (isGreenhouse(owner) && !hasGreenhouse(f)) return null;
    const room = this.roomOf(p, f, areaOf(owner));
    this.host.setRoom(owner, room);
    return room;
  }

  /** El cuarto de la granja con todo: temporada, animales, hierba, máquinas… */
  private roomOf(p: Prof, f: FarmX, area: FarmArea): Room {
    const now = this.host.now();
    const today = dayIndex(now);
    const room = farmRoom(p.login, p.name, f, now, area);
    room.items = dressItems(f, room.items, today);
    const work = workViews(f, (uid) => f.hives[uid] ?? 0);
    const here = new Set((area === "g" ? f.gItems : f.items).map((i) => String(i.uid)));
    room.work = Object.fromEntries(Object.entries(work).filter(([k]) => here.has(k)));
    if (area === "f") {
      room.season = seasonOf(today);
      room.props = Object.fromEntries(Object.entries(f.props ?? {}).map(([k, v]) => [k, propArt(v)]));
      room.animals = animalViews(f, today);
      room.fest = isFestDay(today);
    }
    return room;
  }

  /** Vuelve a armar la granja (o el invernadero) y se la manda a quien esté ahí */
  private redraw(p: Prof, f: FarmX, area: FarmArea = "f", full = false): void {
    const owner = area === "g" ? greenhouseId(p.login) : farmId(p.login);
    const room = this.roomOf(p, f, area);
    this.host.setRoom(owner, room);
    if (full) this.host.toRoom(owner, { t: "room-update", room });
    else
      this.host.toRoom(owner, {
        t: "fm-room",
        owner,
        tiles: room.tiles,
        crops: room.crops,
        items: room.items,
        rain: room.rain,
        nextUid: room.nextUid,
        season: room.season,
        props: room.props,
        animals: room.animals,
        work: room.work,
        fest: room.fest,
      });
  }

  /** Solo cambiaron los animales, las máquinas o lo tirado: se manda eso */
  private live(p: Prof, f: FarmX, area: FarmArea, props?: Iterable<string>): void {
    const owner = area === "g" ? greenhouseId(p.login) : farmId(p.login);
    const room = this.roomOf(p, f, area);
    this.host.setRoom(owner, room);
    const pr: Record<string, string | null> = {};
    for (const k of props ?? []) pr[k] = room.props?.[k] ?? null;
    this.host.toRoom(owner, { t: "fm-live", owner, animals: room.animals, work: room.work, props: pr, items: room.items });
  }

  /** Solo cambian unas casillas: se mandan esas (no la granja entera) */
  private patch(p: Prof, f: FarmX, area: FarmArea, keys: Iterable<string>): void {
    const owner = area === "g" ? greenhouseId(p.login) : farmId(p.login);
    const room = this.roomOf(p, f, area);
    this.host.setRoom(owner, room);
    const today = dayIndex(this.host.now());
    const spr = sprinkled(f);
    const tiles: Record<string, string> = {};
    const crops: Record<string, CropView | null> = {};
    const props: Record<string, string | null> = {};
    for (const k of keys) {
      const [x, y] = k.split(",").map(Number);
      tiles[k] = tileFloor(f, area, x, y, today, spr);
      const t = f.tiles[tileKey(x, y, area)];
      crops[k] = t?.c ? cropView(area, tileKey(x, y, area), t, today, spr) : null;
      if (area === "f") props[k] = room.props?.[k] ?? null;
    }
    this.host.toRoom(owner, { t: "fm-patch", owner, tiles, crops, props });
  }

  private sendState(login: string, f: FarmX, extra: Record<string, unknown> = {}): void {
    const now = this.host.now();
    const day = dayIndex(now);
    const fest = this.host.fest();
    const festToday = isFestDay(day);
    const entries = fest && fest.day === day ? [...fest.entries].sort((a, b) => b.score - a.score) : [];
    const hivesReady = f.items.filter((i) => i.id === "beehive" && (f.hives[i.uid] ?? 0) <= day).length;
    this.host.toLogin(login, {
      t: "fm-state",
      now,
      day,
      season: seasonOf(day),
      seasonDay: seasonDay(day),
      rain: isRainy(day),
      rainTomorrow: isRainy(day + 1),
      cfg: this.host.config(),
      online: this.host.online(),
      owed: this.host.owed?.(login) ?? 0,
      plots: f.plots,
      tools: f.tools,
      seeds: f.seeds,
      fert: f.fert,
      greenhouse: hasGreenhouse(f),
      hivesReady,
      barn: f.barn,
      barnMax: barnMax(f),
      xp: f.xp,
      level: levelOf(f.xp),
      harvested: f.harvested,
      earned: f.earned,
      dex: f.dex,
      news: f.news,
      crops: Object.values(f.tiles).filter((t) => t.c).length,
      mat: f.mat,
      hay: f.hay,
      graze: !isRainy(day) && seasonOf(day) !== "invierno",
      animals: (f.animals ?? []).map((a) => ({ id: a.id, kind: a.kind, name: a.name, h: hearts(a.love), ready: a.ready ?? null, petted: a.pet === day, home: a.home })),
      houses: { coop: f.items.filter((i) => i.id === "coop").map((i) => i.uid), barn_a: f.items.filter((i) => i.id === "barn_a").map((i) => i.uid) },
      pet: f.pet ? { kind: f.pet.kind, name: f.pet.name, h: hearts(f.pet.love), petted: f.pet.pet === day, bowl: f.pet.bowl === day } : null,
      bundles: f.bundles,
      bundlesDone: f.bundlesDone,
      fest: {
        today: festToday,
        season: seasonOf(day),
        top: entries.slice(0, 10).map((e) => ({ name: e.name, item: e.item, score: e.score })),
        mine: entries.find((e) => e.login === login) ?? null,
        count: entries.length,
        last: fest?.last ? { season: fest.last.season, top: fest.last.top.slice(0, 5).map((e) => ({ name: e.name, item: e.item, score: e.score })) } : null,
      },
      ...extra,
    });
  }

  async state(c: Conn): Promise<void> {
    await this.festRoll();
    const { p, f, news } = await this.farmOf(c.login, c.name);
    if (news.length && isFarm(c.room) && farmOwner(c.room) === c.login) this.redraw(p, f, areaOf(c.room));
    this.sendState(c.login, f, news.length ? { fresh: news } : {});
  }

  /** Lo que tiene puesto en su granja (para contar sus muebles) */
  async placed(login: string): Promise<Record<string, number>> {
    const p = await this.host.existing(login);
    return farmPlaced(p?.farm);
  }

  async handle(c: Conn, t: string, msg: Record<string, unknown>, err: (t: string) => void): Promise<void> {
    if (t === "fm-state") return this.state(c);
    // Cambió el día: se vuelve a dibujar la granja en la que está (la suya o la de otro)
    if (t === "fm-refresh") {
      if (!isFarm(c.room)) return;
      const login = farmOwner(c.room);
      const owner = await this.host.existing(login);
      if (!owner) return;
      const { p, f } = await this.farmOf(login, owner.name);
      this.redraw(p, f, areaOf(c.room));
      if (login === c.login) this.sendState(c.login, f);
      return;
    }
    const cfg = this.host.config();
    if (!cfg.on) return err("La granja está cerrada por ahora");
    const now = this.host.now();
    if (t !== "fm-sell" && t !== "fm-buy" && now - (this.lastAt.get(c.id) ?? 0) < 80) return;
    this.lastAt.set(c.id, now);
    if (this.lastAt.size > 5000) this.lastAt.clear();
    const mine = isFarm(c.room) && farmOwner(c.room) === c.login;
    const area: FarmArea = mine ? areaOf(c.room!) : "f";
    await this.festRoll();
    // De visita en la granja de alguien: ayudar a regar o dejarle un regalo
    if (!mine && (t === "fm-act" || t === "fm-gift")) return this.visit(c, t, msg, err);
    switch (t) {
      case "fm-act": {
        if (!mine) return err("Eso solo se puede en tu granja");
        const x = Math.floor(Number(msg.x));
        const y = Math.floor(Number(msg.y));
        const { p, f } = await this.farmOf(c.login, c.name);
        const pos = await this.host.where(c.login, c.room!);
        // Trabajar la tierra cansa (sembrar y abonar no)
        const tool = String(msg.tool ?? "auto") as Tool;
        const cheap = tool === "plant" || tool === "fert";
        if (!cheap && this.host.stamina && (await this.host.stamina(c.login, c.name)) < 1) return void (await this.host.tire?.(c.login, c.name, 1));
        const did = this.act(f, area, tool, x, y, msg, now, err, pos);
        if (!did) return;
        if (!cheap && did.kind !== "plant" && did.kind !== "fert") await this.host.tire?.(c.login, c.name, 1);
        this.host.saveProfile(p.login);
        this.patch(p, f, area, did.keys);
        this.sendState(p.login, f, did.text ? { did: { text: did.text, kind: did.kind } } : { did: { text: "", kind: did.kind } });
        return;
      }
      case "fm-hive": {
        if (!mine || area !== "f") return err("Eso solo se puede en tu granja");
        const { p, f } = await this.farmOf(c.login, c.name);
        const hive = f.items.find((i) => i.uid === Number(msg.uid) && i.id === "beehive");
        if (!hive) return;
        const day = dayIndex(now);
        const ready = f.hives[hive.uid] ?? 0;
        if (ready > day) return err(`La colmena da miel en ${ready - day} ${ready - day === 1 ? "día" : "días"}`);
        if (barnCount(f) >= barnMax(f)) return err("Tu granero está lleno: vende en la caja de envíos");
        // Si hay flores cerca (girasol, cempasúchil) la miel sale mejor
        const flowers = Object.entries(f.tiles).filter(([k, tt]) => {
          if (k.startsWith("g:") || !tt.c || !["girasol", "cempasuchil"].includes(tt.c)) return false;
          const [x, y] = k.split(",").map(Number);
          return Math.max(Math.abs(x - hive.x), Math.abs(y - hive.y)) <= 5;
        }).length;
        const q: Quality = flowers >= 6 ? 2 : flowers >= 1 ? 1 : 0;
        f.barn[`miel:${q}`] = (f.barn[`miel:${q}`] ?? 0) + 1;
        f.hives[hive.uid] = day + HONEY_DAYS;
        this.host.saveProfile(p.login);
        this.sendState(p.login, f, { did: { text: `🍯 Sacaste miel${q ? ` ${["", "★", "★★"][q]} (gracias a las flores de al lado)` : " · si siembras flores cerca sale mejor"}`, kind: "harvest" } });
        return;
      }
      case "fm-sell": {
        const { p, f } = await this.farmOf(c.login, c.name);
        const key = typeof msg.key === "string" ? msg.key : null;
        const sold: Array<[string, number]> = Object.entries(f.barn).filter(([k, n]) => n > 0 && (msg.all === true || k === key));
        if (!sold.length) return err("No hay nada que vender");
        let total = 0;
        let count = 0;
        for (const [k, n] of sold) {
          const th = barnThing(k);
          if (th) total += sellPrice(th, th.q) * n;
          count += n;
          delete f.barn[k];
        }
        total = Math.max(1, Math.round((total * cfg.mult) / 100));
        f.earned += total;
        this.host.saveProfile(p.login);
        this.host.pay(p.login, total, `granja: ${count} ${count === 1 ? "cosecha" : "cosechas"}`);
        const later = !this.host.online();
        this.sendState(p.login, f, {
          sold: { n: count, total, later, text: `📦 Enviaste ${count} ${count === 1 ? "cosa" : "cosas"} por ${fmt(total)}${later ? " (se suma a tu saldo cuando el streamer abra la app)" : ""}` },
        });
        return;
      }
      case "fm-animal": {
        if (!mine || area !== "f") return err("Eso solo se puede en tu granja");
        const { p, f } = await this.farmOf(c.login, c.name);
        const day = dayIndex(now);
        const id = Number(msg.id);
        const said: string[] = [];
        let kind = "pet";
        if (id === 0 && f.pet) {
          if (f.pet.pet === day) said.push(`${f.pet.name} ya está feliz hoy ${"❤".repeat(Math.max(1, Math.round(hearts(f.pet.love))))}`);
          else {
            f.pet.pet = day;
            said.push(`${f.pet.kind === "perro" ? "🐶" : "🐱"} Acariciaste a ${f.pet.name}`);
          }
        } else {
          const a = (f.animals ?? []).find((x) => x.id === id);
          if (!a) return;
          if (a.pet !== day) {
            a.pet = day;
            said.push(`❤️ Acariciaste a ${a.name}`);
          }
          if (a.ready) {
            if (barnCount(f) >= barnMax(f)) said.push("tu granero está lleno: vende en la caja de envíos");
            else {
              const th = barnThing(a.ready);
              f.barn[a.ready] = (f.barn[a.ready] ?? 0) + 1;
              f.dex[th?.id ?? a.ready] = (f.dex[th?.id ?? a.ready] ?? 0) + 1;
              f.xp += 5;
              said.push(`recogiste ${th ? `${th.emoji} ${th.name.toLowerCase()}${th.q ? ` ${["", "★", "★★", "★★★"][th.q]}` : ""}` : "algo"}`);
              delete a.ready;
              kind = "harvest";
            }
          }
          if (!said.length) said.push(`${a.name} ya está feliz hoy · da ${thingOf(ANIMALS[a.kind].product)?.name.toLowerCase()} ${ANIMALS[a.kind].every === 1 ? "cada día" : `cada ${ANIMALS[a.kind].every} días`}`);
        }
        this.host.saveProfile(p.login);
        this.live(p, f, "f");
        const text = said.join(" · ");
        this.sendState(p.login, f, { did: { text: text[0].toUpperCase() + text.slice(1), kind } });
        return;
      }
      case "fm-rename": {
        const { p, f } = await this.farmOf(c.login, c.name);
        const a = (f.animals ?? []).find((x) => x.id === Number(msg.id));
        const name = cleanName(msg.name, "");
        if (!name) return;
        if (Number(msg.id) === 0 && f.pet) f.pet.name = name;
        else if (a) a.name = name;
        else return;
        this.host.saveProfile(p.login);
        if (mine && area === "f") this.live(p, f, "f");
        this.sendState(p.login, f);
        return;
      }
      case "fm-adopt": {
        if (!mine) return err("Eso solo se puede en tu granja");
        const { p, f } = await this.farmOf(c.login, c.name);
        if (f.pet) return err("Ya tienes mascota");
        const kind = msg.kind === "gato" ? "gato" : "perro";
        f.pet = { kind, name: cleanName(msg.name, kind === "perro" ? "Firulais" : "Michi"), love: 250 };
        this.host.saveProfile(p.login);
        this.redraw(p, f, "f");
        this.sendState(p.login, f, { did: { text: `${kind === "perro" ? "🐶" : "🐱"} ¡${f.pet.name} ya vive en tu granja! Acarícialo y llénale el plato de agua cada día`, kind: "pet" } });
        return;
      }
      case "fm-bowl": {
        if (!mine || area !== "f") return;
        const { p, f } = await this.farmOf(c.login, c.name);
        if (!f.pet) return;
        const day = dayIndex(now);
        if (f.pet.bowl === day) return err("El plato ya tiene agua hoy");
        f.pet.bowl = day;
        this.host.saveProfile(p.login);
        this.live(p, f, "f");
        this.sendState(p.login, f, { did: { text: `💧 Le llenaste el plato a ${f.pet.name}`, kind: "water" } });
        return;
      }
      case "fm-machine": {
        if (!mine) return err("Eso solo se puede en tu granja");
        const { p, f } = await this.farmOf(c.login, c.name);
        const list = area === "g" ? f.gItems : f.items;
        const it = list.find((i) => i.uid === Number(msg.uid) && MACHINES[i.id]);
        if (!it) return;
        const st = f.mach![it.uid];
        const md = MACHINES[it.id];
        if (st && now >= st.done) {
          if (barnCount(f) >= barnMax(f)) return err("Tu granero está lleno: vende en la caja de envíos");
          f.barn[`${st.out}:0`] = (f.barn[`${st.out}:0`] ?? 0) + 1;
          f.dex[st.out] = (f.dex[st.out] ?? 0) + 1;
          f.xp += 4;
          delete f.mach![it.uid];
          const th = thingOf(st.out);
          this.host.saveProfile(p.login);
          this.live(p, f, area);
          this.sendState(p.login, f, { did: { text: `${th?.emoji ?? ""} Sacaste ${th?.name.toLowerCase() ?? "algo"} del ${md.name.toLowerCase()}`, kind: "harvest" } });
          return;
        }
        if (st) {
          const mins = Math.max(1, Math.ceil((st.done - now) / 60000));
          return err(`${md.emoji} Está trabajando: le faltan ${mins} min (${thingOf(st.out)?.name.toLowerCase()})`);
        }
        const key = typeof msg.key === "string" ? msg.key : "";
        if (!key) return err(`${md.emoji} ${md.name}: elige qué meterle`);
        // Las que pasan del máximo (de antes de que hubiera límite) ya no aceptan cosas nuevas
        const cap = BUILD_BY_ID[it.id]?.max;
        if (cap && [...f.items, ...f.gItems].filter((i) => i.id === it.id && i.uid < it.uid).length >= cap) return err(`${md.emoji} Solo funcionan ${cap} de «${md.name.toLowerCase()}» por granja: guarda las que sobran`);
        if ((f.barn[key] ?? 0) < 1) return err("Ya no tienes eso en tu granero");
        const th = barnThing(key);
        const out = th ? machineOut(it.id, th.id) : null;
        if (!out || !th) return err(`Eso no le entra al ${md.name.toLowerCase()}`);
        f.barn[key]--;
        if (f.barn[key] <= 0) delete f.barn[key];
        f.mach![it.uid] = { out: out.out, done: now + out.ms };
        this.host.saveProfile(p.login);
        this.live(p, f, area);
        const mins = Math.round(out.ms / 60000);
        this.sendState(p.login, f, { did: { text: `${md.emoji} Metiste ${th.name.toLowerCase()}: en ${mins} min sale ${thingOf(out.out)?.name.toLowerCase()}`, kind: "plant" } });
        return;
      }
      case "fm-tree": {
        if (!mine) return err("Eso solo se puede en tu granja");
        const { p, f } = await this.farmOf(c.login, c.name);
        const list = area === "g" ? f.gItems : f.items;
        const it = list.find((i) => i.uid === Number(msg.uid) && FRUIT_TREES[i.id]);
        if (!it) return;
        const def = FRUIT_TREES[it.id];
        const t = f.trees![it.uid];
        const day = dayIndex(now);
        if (!t) return;
        const age = day - t.d;
        if (age < TREE_GROW) return err(`🌱 Todavía es un arbolito: da fruta en ${TREE_GROW - age} ${TREE_GROW - age === 1 ? "día" : "días"}`);
        if (t.n <= 0) return err(area === "g" ? "Mañana tendrá fruta" : `Da ${thingOf(def.fruit)?.name.toLowerCase()} en ${SEASON_INFO[def.season].name.toLowerCase()} (una por día, hasta 3)`);
        const roomLeft = barnMax(f) - barnCount(f);
        if (roomLeft <= 0) return err("Tu granero está lleno: vende en la caja de envíos");
        const n = Math.min(t.n, roomLeft);
        const q = treeQuality(age);
        const key = `${def.fruit}:${q}`;
        f.barn[key] = (f.barn[key] ?? 0) + n;
        f.dex[def.fruit] = (f.dex[def.fruit] ?? 0) + n;
        f.xp += 3 * n;
        t.n -= n;
        this.host.saveProfile(p.login);
        this.live(p, f, area);
        const th = thingOf(def.fruit);
        this.sendState(p.login, f, { did: { text: `${th?.emoji} Cosechaste ${n} ${th?.name.toLowerCase()}${q ? ` ${["", "★", "★★", "★★★"][q]}` : ""}`, kind: "harvest" } });
        return;
      }
      case "fm-giant": {
        if (!mine || area !== "f") return err("Eso solo se puede en tu granja");
        const { p, f } = await this.farmOf(c.login, c.name);
        const it = f.items.find((i) => i.uid === Number(msg.uid) && i.id.startsWith("giant_"));
        if (!it) return;
        const crop = CROP_BY_ID[it.id.slice(6)];
        if (!crop) return;
        const roomLeft = barnMax(f) - barnCount(f);
        if (roomLeft <= 0) return err("Tu granero está lleno: vende en la caja de envíos");
        const n = Math.min(roomLeft, 12 + Math.floor(rand() * 7));
        const q = rollQuality(levelOf(f.xp), undefined, rand());
        f.barn[`${crop.id}:${q}`] = (f.barn[`${crop.id}:${q}`] ?? 0) + n;
        f.dex[crop.id] = (f.dex[crop.id] ?? 0) + n;
        f.harvested += n;
        f.xp += xpOf(crop) * n;
        f.items.splice(f.items.indexOf(it), 1);
        this.host.saveProfile(p.login);
        this.redraw(p, f, "f");
        this.sendState(p.login, f, { did: { text: `🌟 ¡Cosechaste la ${crop.name.toLowerCase()} gigante: ${n} ${crop.emoji}${q ? ` ${["", "★", "★★", "★★★"][q]}` : ""}!`, kind: "harvest" } });
        return;
      }
      case "fm-craft": {
        const { p, f } = await this.farmOf(c.login, c.name);
        const r = RECIPES[Math.floor(Number(msg.i))];
        if (!r) return;
        const times = Math.max(1, Math.min(20, Math.floor(Number(msg.n) || 1)));
        for (const [m, n] of Object.entries(r.cost) as Array<[Mat, number]>)
          if ((f.mat![m] ?? 0) < n * times) return err(`Te falta ${MATS[m].name.toLowerCase()}: necesitas ${n * times} y tienes ${f.mat![m] ?? 0}`);
        for (const [m, n] of Object.entries(r.cost) as Array<[Mat, number]>) f.mat![m] -= n * times;
        const [kind, id] = r.out.split(":");
        const qty = r.qty * times;
        const cap = kind === "build" ? BUILD_BY_ID[id]?.max : undefined;
        if (cap && placedCount(f, id) + (p.owned[id] ?? 0) + qty > cap) return err(`Máximo ${cap} de «${BUILD_BY_ID[id].name.toLowerCase()}» por granja`);
        let what = "";
        if (kind === "build") {
          p.owned[id] = (p.owned[id] ?? 0) + qty;
          const bd = BUILD_BY_ID[id];
          what = `${bd?.emoji ?? ""} ${bd?.name ?? id}${qty > 1 ? ` ×${qty}` : ""}: ponlo con «Construir»`;
        } else if (kind === "fert") {
          f.fert[id as FertId] = (f.fert[id as FertId] ?? 0) + qty;
          what = `${FERT_BY_ID[id as FertId]?.emoji} ${FERT_BY_ID[id as FertId]?.name} ×${qty}`;
        } else if (kind === "hay") {
          f.hay = (f.hay ?? 0) + qty;
          what = `🌾 Heno ×${qty}`;
        }
        this.host.saveProfile(p.login);
        this.sendState(p.login, f, { did: { text: `🔨 Fabricaste ${what}`, kind: "plant" }, owned: p.owned });
        return;
      }
      case "fm-bundle": {
        const { p, f } = await this.farmOf(c.login, c.name);
        const b = BUNDLE_BY_ID[String(msg.id ?? "")];
        if (!b) return;
        if (f.bundlesDone!.includes(b.id)) return err("Esa colección ya está completa");
        const got = (f.bundles![b.id] ?? []).slice(0, b.reqs.length);
        while (got.length < b.reqs.length) got.push(0);
        let gave = 0;
        b.reqs.forEach((r, i) => {
          let need = r.n - got[i];
          if (need <= 0) return;
          // Primero lo de menor calidad que sirva
          const keys = Object.keys(f.barn)
            .filter((k) => {
              const th = barnThing(k);
              return th && f.barn[k] > 0 && reqMatches(r, th.id, th.q);
            })
            .sort((a, z) => (barnThing(a)?.q ?? 0) - (barnThing(z)?.q ?? 0));
          for (const k of keys) {
            if (need <= 0) break;
            const take = Math.min(need, f.barn[k]);
            f.barn[k] -= take;
            if (f.barn[k] <= 0) delete f.barn[k];
            got[i] += take;
            need -= take;
            gave += take;
          }
        });
        if (!gave) return err("No tienes nada de lo que le falta a esa colección");
        f.bundles![b.id] = got;
        let text = `📜 Entregaste ${gave} ${gave === 1 ? "cosa" : "cosas"} a «${b.name}»`;
        let owned = false;
        if (b.reqs.every((r, i) => got[i] >= r.n)) {
          f.bundlesDone!.push(b.id);
          owned = this.reward(p, f, b.reward) || owned;
          text = `🎉 ¡Completaste «${b.name}»! Premio: ${b.rewardText}`;
          if (BUNDLES.every((x) => f.bundlesDone!.includes(x.id))) {
            owned = this.reward(p, f, ALL_BUNDLES_REWARD) || owned;
            text += ` · 🏆 ¡Completaste TODAS las colecciones! ${ALL_BUNDLES_TEXT}`;
          }
        }
        this.host.saveProfile(p.login);
        this.sendState(p.login, f, { did: { text, kind: "harvest" }, ...(owned ? { owned: p.owned } : {}) });
        return;
      }
      case "fm-fest": {
        const day = dayIndex(now);
        if (!isFestDay(day)) return err("Hoy no hay festival: es el último día de cada temporada");
        const { p, f } = await this.farmOf(c.login, c.name);
        const key = typeof msg.key === "string" ? msg.key : "";
        if ((f.barn[key] ?? 0) < 1) return err("Eso ya no está en tu granero");
        const score = festScore(key);
        if (!score) return;
        const fest = this.host.fest() ?? { day, entries: [] };
        const entries = fest.entries.filter((e) => e.login !== p.login);
        entries.push({ login: p.login, name: p.name || c.name, item: key, score });
        this.host.setFest({ ...fest, day, entries });
        const th = barnThing(key);
        const rank = [...entries].sort((a, z) => z.score - a.score).findIndex((e) => e.login === p.login) + 1;
        this.sendState(p.login, f, { did: { text: `🎪 Exhibiste ${th?.emoji} ${th?.name.toLowerCase()} (${fmt(score)} puntos) · vas en el lugar ${rank} de ${entries.length}`, kind: "harvest" } });
        return;
      }
      case "fm-buy": {
        if (!this.host.online()) return err("La tienda abre cuando el streamer tiene la app abierta");
        const id = String(msg.item ?? "");
        const { p, f } = await this.farmOf(c.login, c.name);
        const price = this.priceFor(p, f, id, now);
        if (typeof price === "string") return err(price);
        const av = this.host.available(p.login);
        if (av !== null && av < price) return err(`No te alcanza: cuesta ${fmt(price)} y tienes ${fmt(Math.max(0, av))}`);
        this.host.hold(p.login, p.name, price, id);
        this.host.send(c.id, { t: "fm-buying", item: id });
        return;
      }
    }
  }

  /** Da un premio (de una colección); true si cambió lo que tiene para construir */
  private reward(p: Prof, f: FarmX, r: Reward): boolean {
    let owned = false;
    if (r.coins) this.host.pay(p.login, r.coins, "granja: premio de colección");
    if (r.seeds) f.seeds[r.seeds[0]] = (f.seeds[r.seeds[0]] ?? 0) + r.seeds[1];
    if (r.fert) f.fert[r.fert[0] as FertId] = (f.fert[r.fert[0] as FertId] ?? 0) + r.fert[1];
    if (r.build) {
      p.owned[r.build[0]] = (p.owned[r.build[0]] ?? 0) + r.build[1];
      owned = true;
    }
    if (r.hay) f.hay = (f.hay ?? 0) + r.hay;
    if (r.mat) for (const [m, n] of Object.entries(r.mat) as Array<[Mat, number]>) f.mat![m] = (f.mat![m] ?? 0) + n;
    return owned;
  }

  /** Terminó el día del festival: se premia a los mejores y empieza el siguiente */
  private async festRoll(): Promise<void> {
    const day = dayIndex(this.host.now());
    const fest = this.host.fest();
    if (fest && fest.day === day) return;
    if (!fest) {
      if (isFestDay(day)) this.host.setFest({ day, entries: [] });
      return;
    }
    let last = fest.last;
    if (fest.entries.length) {
      const top = [...fest.entries].sort((a, b) => b.score - a.score);
      last = { day: fest.day, season: seasonOf(fest.day), top };
      const fe = FESTS[seasonOf(fest.day)];
      for (const [i, e] of top.entries()) {
        const prize = (FEST_PRIZES[i] ?? 0) + FEST_THANKS;
        this.host.pay(e.login, prize, `granja: ${fe.name.toLowerCase()}`);
        const pr = await this.host.existing(e.login);
        const f = pr?.farm as FarmX | undefined;
        if (f) {
          f.news = [...(f.news ?? []), { at: this.host.now(), text: `${fe.emoji} ${fe.name}: ${i < 3 ? `¡quedaste en ${["primer", "segundo", "tercer"][i]} lugar!` : `quedaste en el lugar ${i + 1} de ${top.length}`} Ganaste ${fmt(prize)}` }].slice(-12);
          this.host.saveProfile(e.login);
        }
      }
    }
    this.host.setFest({ day, entries: [], ...(last ? { last } : {}) });
  }

  /** De visita en otra granja: regar sus cultivos o dejarle un regalo */
  private async visit(c: Conn, t: string, msg: Record<string, unknown>, err: (t: string) => void): Promise<void> {
    if (!isFarm(c.room)) return err("Eso solo se puede en una granja");
    if (isGreenhouse(c.room)) return err("En el invernadero todo se riega solo");
    const login = farmOwner(c.room);
    const owner = await this.host.existing(login);
    if (!owner) return;
    const { p, f } = await this.farmOf(login, owner.name);
    const me = await this.farmOf(c.login, c.name);
    const now = this.host.now();
    const day = dayIndex(now);
    if (t === "fm-gift") {
      const key = typeof msg.key === "string" ? msg.key : "";
      const th = barnThing(key);
      if (!th || (me.f.barn[key] ?? 0) < 1) return err("Eso ya no está en tu granero");
      const left = barnMax(f) - barnCount(f);
      if (left <= 0) return err(`El granero de ${p.name} está lleno`);
      const n = Math.max(1, Math.min(Math.floor(Number(msg.n) || 1), me.f.barn[key], left, 999));
      me.f.barn[key] -= n;
      if (me.f.barn[key] <= 0) delete me.f.barn[key];
      f.barn[key] = (f.barn[key] ?? 0) + n;
      const what = `${n} ${th.emoji} ${th.name.toLowerCase()}${th.q ? ` ${["", "★", "★★", "★★★"][th.q]}` : ""}`;
      f.news = [...f.news, { at: now, text: `🎁 ${c.name} te regaló ${what} (está en tu granero)` }].slice(-12);
      this.host.saveProfile(p.login);
      this.host.saveProfile(c.login);
      this.sendState(c.login, me.f, { did: { text: `🎁 Le regalaste ${what} a ${p.name}`, kind: "harvest" } });
      this.host.toLogin(p.login, { t: "toast", ok: true, text: `🎁 ${c.name} te regaló ${what}` });
      return;
    }
    // Ayudar a regar (con tu propia regadera)
    const x = Math.floor(Number(msg.x));
    const y = Math.floor(Number(msg.y));
    const k = tileKey(x, y, "f");
    const tile = f.tiles[k];
    if (!tile || (!tile.c && !tile.till)) return err("Ahí no hay nada que regar");
    if (wateredOn("f", k, tile, day, sprinkled(f))) return err(isRainy(day) ? "Hoy llueve: no hace falta regar" : "Eso ya está regado");
    const pos = await this.host.where(c.login, c.room);
    const reach = REACH[me.f.tools.can ?? 0] ?? 1;
    if (pos?.length && Math.min(...pos.map(([a, b]) => tileDist(a, b, x, y))) > reach) return err(`Está muy lejos: acércate (tu regadera llega a ${reach} ${reach === 1 ? "casilla" : "casillas"})`);
    tile.wd = day;
    if (f.helped![c.login] !== day) {
      f.helped![c.login] = day;
      f.news = [...f.news, { at: now, text: `💧 ${c.name} te ayudó a regar tus cultivos` }].slice(-12);
    }
    this.host.saveProfile(p.login);
    this.patch(p, f, "f", [`${x},${y}`]);
    this.sendState(c.login, me.f, { did: { text: "", kind: "water" } });
  }

  // ════════════════════ construir (poner, mover y quitar cosas) ════════════════════

  /** Poner/mover/quitar en la granja propia; true si lo atendió */
  async edit(c: Conn, t: string, msg: Record<string, unknown>, err: (t: string) => void): Promise<boolean> {
    if (!isFarm(c.room) || farmOwner(c.room) !== c.login) return false;
    if (!["place", "move-item", "pick", "layer-item"].includes(t)) {
      err("Eso no se puede en la granja");
      return true;
    }
    const area = areaOf(c.room);
    const { p, f } = await this.farmOf(c.login, c.name);
    const list = area === "g" ? f.gItems : f.items;
    if (t === "layer-item") {
      // Cuál se ve enfrente cuando dos cosas quedan juntas (lo que trae la granja no)
      const it = list.find((i) => i.uid === Number(msg.uid));
      if (!it) return err("Eso no se puede acomodar"), true;
      if ("o" in msg) {
        if (!SHIFT_RE.test(it.id)) return true;
        const o = toShift(msg.o);
        if (o) it.o = o;
        else delete it.o;
      } else {
        const z = toZ(msg.z);
        if (z) it.z = z;
        else delete it.z;
      }
      this.host.saveProfile(p.login);
      const owner = area === "g" ? greenhouseId(p.login) : farmId(p.login);
      this.host.setRoom(owner, this.roomOf(p, f, area));
      this.host.toRoom(owner, { t: "fm-edit", owner, op: "move", item: dressItems(f, [it], dayIndex(this.host.now()))[0], tiles: {}, crops: {}, props: {}, nextUid: f.nextUid });
      return true;
    }
    const rot = (v: unknown): Rot => ((Math.abs(Math.floor(Number(v) || 0)) % 4) as Rot);
    const touched: Array<[number, number]> = [];
    let op: { op: "add" | "move" | "del"; item?: Placed; uid?: number } = { op: "del" };
    if (t === "pick" && Number(msg.uid) < FIXED_UID) {
      // Lo que trae la granja: lo esencial solo se mueve; lo demás se guarda en tus cosas
      const uid = Number(msg.uid);
      const it = area === "f" ? fixedItems(f).find((i) => i.uid === uid) : undefined;
      if (!it) return true;
      if (it.id.startsWith("sale_sign")) return err("Los letreros marcan los terrenos en venta: no se quitan"), true;
      const keep = FIXED_KEEP[it.id];
      if (FIXED_ESSENTIAL.has(it.id) || !keep) return err(`${furniDef(it.id)?.name ?? "Eso"}: no se puede guardar (lo necesitas para jugar), pero sí moverlo`), true;
      f.fixedGone = [...(f.fixedGone ?? []), uid];
      delete f.fixedPos?.[uid];
      p.owned[keep] = (p.owned[keep] ?? 0) + 1;
      touched.push(...this.cells(it.id, it.x, it.y, it.r));
      op = { op: "del", uid };
    } else if (t === "pick") {
      const uid = Number(msg.uid);
      const it = list.find((i) => i.uid === uid);
      if (!it) return true;
      if (it.id.startsWith("giant_")) return err("Es una cosecha gigante: tócala para cosecharla"), true;
      if (HOUSES[it.id as HouseId] && (f.animals ?? []).some((a) => a.home === it.uid)) return err("Ahí viven animales: no se puede quitar (sí moverlo)"), true;
      if (f.mach?.[it.uid]) return err("La máquina tiene algo adentro: espera a que termine y sácalo"), true;
      if (it.id === "greenhouse" && (Object.keys(f.tiles).some((k) => k.startsWith("g:") && f.tiles[k].c) || f.gItems.length))
        return err("Primero vacía el invernadero (cosecha o quita lo de adentro)"), true;
      const i = list.indexOf(it);
      list.splice(i, 1);
      delete f.hives[it.uid];
      delete f.trees?.[it.uid];
      touched.push(...this.cells(it.id, it.x, it.y, it.r), ...this.reach(it));
      op = { op: "del", uid: it.uid };
    } else {
      // Lo que trae la granja también se mueve (se guarda dónde lo dejaste)
      const fixedMove = t === "move-item" && Number(msg.uid) < FIXED_UID && area === "f" ? fixedItems(f).find((i) => i.uid === Number(msg.uid)) : undefined;
      if (fixedMove?.id.startsWith("sale_sign")) return err("Los letreros marcan los terrenos en venta: no se mueven"), true;
      const moving = fixedMove ?? (t === "move-item" ? list.find((i) => i.uid === Number(msg.uid)) : undefined);
      if (t === "move-item" && !moving) return true;
      if (moving?.id.startsWith("giant_")) return err("Es una cosecha gigante: tócala para cosecharla"), true;
      const id = moving ? moving.id : String(msg.id ?? "");
      const def = furniDef(id);
      if (!def) return err("Ese mueble no existe"), true;
      const x = Number(msg.x);
      const y = Number(msg.y);
      const r = rot(msg.r);
      if (!Number.isInteger(x) || !Number.isInteger(y)) return err("Lugar inválido"), true;
      if (!moving) {
        // ¿Le quedan sin poner? (cuenta su cuarto, la granja y el invernadero)
        const inRoom = await this.host.placedInRoom(c.login);
        const here = farmPlaced(f);
        const free = (p.owned[id] ?? 0) - (inRoom[id] ?? 0) - (here[id] ?? 0);
        if (free <= 0) return err("Ya pusiste todos los que tienes (cuenta tu cuarto y tu granja): compra más"), true;
        if (f.items.length + f.gItems.length >= MAX_FARM_ITEMS) return err("Tu granja ya tiene demasiadas cosas"), true;
      }
      const why = this.placeWhy(f, area, id, x, y, r, moving?.uid ?? -1);
      if (why) return err(why), true;
      const people = def.rug ? "" : await this.host.peopleOn(c.room, footprint(def, x, y, r));
      if (people) return err(people), true;
      if (fixedMove) {
        touched.push(...this.cells(fixedMove.id, fixedMove.x, fixedMove.y, fixedMove.r));
        f.fixedPos = { ...(f.fixedPos ?? {}), [fixedMove.uid]: { x, y, r } };
        op = { op: "move", item: { ...fixedMove, x, y, r } };
      } else if (moving) {
        touched.push(...this.cells(moving.id, moving.x, moving.y, moving.r), ...this.reach(moving));
        if (moving.x !== x || moving.y !== y) delete moving.z;
        moving.x = x;
        moving.y = y;
        moving.r = r;
        op = { op: "move", item: dressItems(f, [moving], dayIndex(this.host.now()))[0] };
      } else {
        const item: Placed = { uid: f.nextUid++, id, x, y, r };
        list.push(item);
        if (id === "beehive") f.hives[item.uid] = dayIndex(this.host.now()) + HONEY_DAYS;
        if (FRUIT_TREES[id]) f.trees![item.uid] = { d: dayIndex(this.host.now()), n: 0 };
        op = { op: "add", item: dressItems(f, [item], dayIndex(this.host.now()))[0] };
      }
      // Lo que queda debajo de un camino o mueble ya no es tierra de cultivo
      for (const [a, b] of footprint(def, x, y, r)) {
        delete f.tiles[tileKey(a, b, area)];
        if (area === "f") delete f.props?.[`${a},${b}`];
      }
      touched.push(...footprint(def, x, y, r), ...this.reach({ id, x, y }));
    }
    this.host.saveProfile(p.login);
    // Solo se manda el cambio (la granja entera pesa mucho para cada camino que se pone)
    const owner = area === "g" ? greenhouseId(p.login) : farmId(p.login);
    this.host.setRoom(owner, this.roomOf(p, f, area));
    const today = dayIndex(this.host.now());
    const spr = sprinkled(f);
    const tiles: Record<string, string> = {};
    const crops: Record<string, null> = {};
    for (const [a, b] of touched) {
      const k = `${a},${b}`;
      tiles[k] = tileFloor(f, area, a, b, today, spr);
      if (!f.tiles[tileKey(a, b, area)]?.c) crops[k] = null;
    }
    const props: Record<string, null> = {};
    if (area === "f") for (const [a, b] of touched) if (!f.props?.[`${a},${b}`]) props[`${a},${b}`] = null;
    this.host.toRoom(owner, { t: "fm-edit", owner, ...op, tiles, crops, props, nextUid: f.nextUid });
    // Los animales siguen a su corral (y las máquinas o árboles a su lugar)
    if (area === "f") this.live(p, f, "f");
    this.sendState(p.login, f, op.op === "del" && (op.uid ?? FIXED_UID) < FIXED_UID ? { owned: p.owned, did: { text: "📦 Se guardó en tus cosas: ponlo donde quieras con «Poner algo»", kind: "plant" } } : {});
    return true;
  }

  /** Casillas que riega un aspersor (para volver a pintar el piso al moverlo) */
  private reach(it: { id: string; x: number; y: number }): Array<[number, number]> {
    return it.id.startsWith("sprinkler") ? sprinklerReach(it.id).map(([dx, dy]) => [it.x + dx, it.y + dy] as [number, number]) : [];
  }

  private cells(id: string, x: number, y: number, r: Rot): Array<[number, number]> {
    const def = furniDef(id);
    return def ? footprint(def, x, y, r) : [];
  }

  /** Por qué no se puede poner ahí (o null si sí) */
  private placeWhy(f: FarmX, area: FarmArea, id: string, x: number, y: number, r: Rot, ignoreUid: number): string | null {
    const def = furniDef(id);
    if (!def) return "Ese mueble no existe";
    const b = BUILD_BY_ID[id];
    if (id === "greenhouse" && area === "g") return "El invernadero va afuera, en tu granja";
    // Adentro del invernadero todo se riega solo y no hay cuervos ni flores para abejas
    if (area === "g" && OUTDOOR_ONLY.has(id)) return id === "dc_windmill" ? "El molino no cabe en el invernadero: ponlo afuera" : "Eso no sirve en el invernadero: ponlo afuera, en tu granja";
    if (b?.one && ignoreUid < 0 && f.items.some((i) => i.id === id)) return `Solo puedes tener un ${b.name.toLowerCase()}`;
    if (b?.max && ignoreUid < 0 && placedCount(f, id) >= b.max) return `Máximo ${b.max} de «${b.name.toLowerCase()}» por granja`;
    const cells = footprint(def, x, y, r);
    const [W, D] = area === "g" ? [GH_W, GH_D] : [FARM_W, FARM_D];
    for (const [a, bb] of cells) {
      if (a < 0 || bb < 0 || a >= W || bb >= D) return "Se sale de la granja";
      if (area === "f") {
        const why = buildWhy(f.plots, a, bb, !!def.rug);
        if (why) return why;
      }
      if (area === "g" && (a === 0 && bb === 0)) return "No tapes la puerta";
      const tile = f.tiles[tileKey(a, bb, area)];
      if (tile?.c) return "Ahí hay algo sembrado: cosecha o quítalo primero";
    }
    const list = area === "g" ? f.gItems : [...fixedItems(f), ...f.items];
    const key = new Set(cells.map(([a, bb]) => `${a},${bb}`));
    for (const p of list) {
      if (p.uid === ignoreUid) continue;
      const pd = furniDef(p.id);
      if (!pd) continue;
      if (!!pd.rug !== !!def.rug) continue;
      if (footprint(pd, p.x, p.y, p.r).some(([a, bb]) => key.has(`${a},${bb}`))) return "Ya hay algo ahí";
    }
    return null;
  }

  // ════════════════════ trabajar la tierra ════════════════════

  /** Lo que hace una herramienta en una casilla (y las de alrededor, según su nivel) */
  private act(f: FarmX, area: FarmArea, tool: Tool, x: number, y: number, msg: Record<string, unknown>, now: number, err: (t: string) => void, pos: Array<[number, number]> | null): { text: string; kind: string; keys: string[] } | null {
    const list = area === "g" ? f.gItems : f.items;
    const covered = coveredTiles(list, sizeOf);
    const fail = (t: string) => (err(t), null);
    // Hierba, piedras y ramas (se quitan y dan material) · cosas silvestres (se recogen)
    const prop = area === "f" ? f.props?.[`${x},${y}`] : undefined;
    if (prop) {
      const reach = Math.max(1, REACH[f.tools.hoe ?? 0] ?? 1);
      if (pos?.length && Math.min(...pos.map(([a, b]) => tileDist(a, b, x, y))) > reach) return fail("Está muy lejos: acércate");
      const pk = `${x},${y}`;
      if (prop.startsWith("f:")) {
        const id = prop.slice(2);
        const th = PRODUCTS[id];
        if (!th) {
          delete f.props![pk];
          return { text: "", kind: "dig", keys: [pk] };
        }
        if (barnCount(f) >= barnMax(f)) return fail("Tu granero está lleno: vende en la caja de envíos");
        const q = Math.min(2, rollQuality(levelOf(f.xp), undefined, rand())) as Quality;
        f.barn[`${id}:${q}`] = (f.barn[`${id}:${q}`] ?? 0) + 1;
        f.dex[id] = (f.dex[id] ?? 0) + 1;
        f.xp += 3;
        delete f.props![pk];
        return { text: `${th.emoji} Recogiste ${th.name.toLowerCase()}${q ? ` ${["", "★", "★★"][q]}` : ""}`, kind: "harvest", keys: [pk] };
      }
      if (tool === "water") return fail("Primero quita eso (con ✋ Auto, ⛏️ Labrar o 🧹 Quitar)");
      const deb = DEBRIS[prop as keyof typeof DEBRIS];
      delete f.props![pk];
      if (!deb) return { text: "", kind: "dig", keys: [pk] };
      const n = 1 + (rand() < 0.5 ? 1 : 0);
      f.mat![deb.gives] = (f.mat![deb.gives] ?? 0) + n;
      const m = MATS[deb.gives];
      return { text: `${m.emoji} +${n} ${m.name.toLowerCase()}`, kind: "dig", keys: [pk] };
    }
    if (!plantable(f, area, x, y, covered)) {
      if (covered.has(`${x},${y}`)) return fail("Ahí hay algo puesto");
      if (area === "f") {
        const k = plotAt(x, y);
        if (k < 0) return fail("Aquí no se siembra: solo dentro de tus terrenos");
        return fail(k === f.plots ? "Ese terreno está en venta: cómpralo para sembrar" : `Primero compra el terreno ${f.plots + 1}`);
      }
      return fail("Aquí no se siembra");
    }
    const day = dayIndex(now);
    const spr = sprinkled(f);
    const here = f.tiles[tileKey(x, y, area)] ?? {};
    const seed = typeof msg.seed === "string" ? msg.seed : "";
    const fert = typeof msg.fert === "string" && msg.fert in FERT_BY_ID ? (msg.fert as FertId) : null;
    // «Auto»: lo que toca según cómo está la casilla
    if (tool === "auto") {
      if (here.c && isReady(here)) tool = "harvest";
      else if (here.c && !wateredOn(area, tileKey(x, y, area), here, day, spr)) tool = "water";
      else if (here.c) return fail(area === "g" ? "En el invernadero se riega solo: crece al empezar el día" : isRainy(day) ? "Hoy llueve: no hace falta regar" : "Ya está regado: crece al empezar el día siguiente");
      else if (seed && (f.seeds[seed] ?? 0) > 0) tool = "plant";
      else if (!here.till) tool = "hoe";
      else return fail("Elige una semilla abajo para sembrar aquí");
    }
    const lvl = (id: ToolId) => f.tools[id] ?? 0;
    // Se trabaja de una casilla en una; las mejoras dejan hacerlo desde más lejos
    const toolOf: Record<string, ToolId> = { hoe: "hoe", plant: "hoe", fert: "hoe", dig: "hoe", water: "can", harvest: "sickle" };
    const tid = toolOf[tool];
    if (pos && tid) {
      const reach = REACH[lvl(tid)] ?? 1;
      if (pos.length && Math.min(...pos.map(([a, b]) => tileDist(a, b, x, y))) > reach) {
        const td = TOOL_BY_ID[tid];
        return fail(`Está muy lejos: acércate (tu ${td.name.toLowerCase()} llega a ${reach} ${reach === 1 ? "casilla" : "casillas"}; mejórala en el taller)`);
      }
    }
    const area_ = (_l?: number) => [[x, y] as [number, number]].filter(([a, b]) => plantable(f, area, a, b, covered));
    const keys: string[] = [];
    const K = (a: number, b: number) => tileKey(a, b, area);
    switch (tool) {
      case "hoe": {
        for (const [a, b] of area_(lvl("hoe"))) {
          const t = f.tiles[K(a, b)];
          if (!t?.till && !t?.c) {
            f.tiles[K(a, b)] = { ...(t ?? {}), till: 1 };
            keys.push(`${a},${b}`);
          }
        }
        if (!keys.length) return fail("Esa tierra ya está labrada");
        return { text: "", kind: "hoe", keys };
      }
      case "plant": {
        const crop = CROP_BY_ID[seed];
        if (!crop) return fail("Elige una semilla");
        for (const [a, b] of area_(lvl("hoe"))) {
          if ((f.seeds[seed] ?? 0) < 1) break;
          const t = f.tiles[K(a, b)] ?? {};
          if (t.c) continue;
          const fast = t.f === "rapido";
          f.tiles[K(a, b)] = { till: 1, c: crop.id, g: 0, n: fast ? Math.max(1, Math.ceil(crop.days * 0.75)) : crop.days, ...(t.f ? { f: t.f } : {}), ...(t.wd !== undefined ? { wd: t.wd } : {}) };
          f.seeds[seed] = (f.seeds[seed] ?? 0) - 1;
          keys.push(`${a},${b}`);
        }
        if (f.seeds[seed] !== undefined && f.seeds[seed] <= 0) delete f.seeds[seed];
        if (!keys.length) return fail((f.seeds[seed] ?? 0) < 1 ? `Ya no tienes semillas de ${crop.name.toLowerCase()}` : "Ahí ya hay algo sembrado");
        return { text: "", kind: "plant", keys };
      }
      case "water": {
        if (area === "g") return fail("En el invernadero se riega solo");
        for (const [a, b] of area_(lvl("can"))) {
          const t = f.tiles[K(a, b)];
          if (!t || (!t.c && !t.till) || t.wd === day) continue;
          t.wd = day;
          keys.push(`${a},${b}`);
        }
        if (!keys.length) return fail(isRainy(day) ? "Hoy llueve: no hace falta regar" : "Ya está regado (o no hay tierra labrada)");
        return { text: "", kind: "water", keys };
      }
      case "fert": {
        if (!fert) return fail("Elige un abono");
        if ((f.fert[fert] ?? 0) < 1) return fail(`No tienes ${FERT_BY_ID[fert].name.toLowerCase()}`);
        for (const [a, b] of area_(lvl("hoe"))) {
          if ((f.fert[fert] ?? 0) < 1) break;
          const t = f.tiles[K(a, b)] ?? {};
          if (t.f || (t.c && (t.g ?? 0) > 0)) continue;
          const nt = { ...t, till: 1 as const, f: fert };
          if (fert === "rapido" && nt.c) nt.n = Math.max(1, Math.ceil((CROP_BY_ID[nt.c]?.days ?? 1) * 0.75));
          f.tiles[K(a, b)] = nt;
          f.fert[fert]--;
          keys.push(`${a},${b}`);
        }
        if (!keys.length) return fail("El abono va en tierra sin sembrar o recién sembrada (y solo uno por casilla)");
        return { text: "", kind: "fert", keys };
      }
      case "harvest": {
        const level = levelOf(f.xp);
        const max = barnMax(f);
        let got = 0;
        let full = false;
        const best: Record<string, Quality> = {};
        let xp = 0;
        for (const [a, b] of area_(lvl("sickle"))) {
          const t = f.tiles[K(a, b)];
          if (!t?.c || !isReady(t)) continue;
          const crop = CROP_BY_ID[t.c];
          if (!crop) {
            f.tiles[K(a, b)] = { till: 1 };
            continue;
          }
          let n = 1 + (crop.extra && rand() < crop.extra ? 1 : 0) + (lvl("sickle") >= 2 && rand() < 0.1 ? 1 : 0);
          const room = max - barnCount(f);
          if (room <= 0) {
            full = true;
            break;
          }
          n = Math.min(n, room);
          const q = rollQuality(level, t.f, rand());
          const key = `${crop.id}:${q}`;
          f.barn[key] = (f.barn[key] ?? 0) + n;
          f.dex[crop.id] = (f.dex[crop.id] ?? 0) + n;
          f.harvested += n;
          got += n;
          xp += xpOf(crop) * n;
          if (best[crop.id] === undefined || q > best[crop.id]) best[crop.id] = q;
          // Los que vuelven a dar fruto se quedan; los demás dejan la tierra labrada
          if (crop.regrow) f.tiles[K(a, b)] = { ...t, g: Math.max(0, (t.n ?? crop.days) - crop.regrow) };
          else f.tiles[K(a, b)] = { till: 1, ...(t.wd !== undefined ? { wd: t.wd } : {}) };
          keys.push(`${a},${b}`);
        }
        if (!got) return fail(full ? `Tu granero está lleno (${fmt(max)}): vende en la caja de envíos` : "Todavía no está listo");
        const before = levelOf(f.xp);
        f.xp += xp;
        const after = levelOf(f.xp);
        const names = Object.entries(best).map(([id, q]) => `${CROP_BY_ID[id].emoji} ${CROP_BY_ID[id].name}${q ? ` ${["", "★", "★★", "★★★"][q]}` : ""}`);
        let text = `Cosechaste ${got}: ${names.join(", ")}`;
        if (after > before) text += ` · ⬆️ ¡Nivel ${after} de granjero! (mejor calidad)`;
        if (full) text += " · el granero se llenó";
        return { text, kind: "harvest", keys };
      }
      case "dig": {
        // Quitar va de una en una (para no borrar media siembra sin querer)
        for (const [a, b] of area_(0)) {
          const t = f.tiles[K(a, b)];
          if (!t?.c && !t?.till) continue;
          // Quitar una planta deja la tierra labrada; en tierra labrada vacía la deja como pasto
          if (t.c) f.tiles[K(a, b)] = { till: 1 };
          else delete f.tiles[K(a, b)];
          keys.push(`${a},${b}`);
        }
        if (!keys.length) return fail("Ahí no hay nada que quitar");
        return { text: "", kind: "dig", keys };
      }
    }
    return null;
  }

  /** Precio de una compra (o el texto de por qué no se puede) */
  private priceFor(p: Prof, f: FarmX, id: string, now: number): number | string {
    const [kind, a, b] = id.split(":");
    if (kind === "plot") {
      const k = Number(a);
      if (f.plots >= MAX_PLOTS) return "Ya tienes todos los terrenos";
      if (k !== f.plots) return `Primero compra el terreno ${f.plots + 1}`;
      return PLOT_PRICES[k];
    }
    if (kind === "tool") {
      const tdef = TOOL_BY_ID[a as ToolId];
      if (!tdef) return "Eso no se vende";
      const next = (f.tools[tdef.id] ?? 0) + 1;
      return next < tdef.prices.length ? tdef.prices[next] : "Ya tienes el mejor nivel";
    }
    if (kind === "seed") {
      const crop = CROP_BY_ID[a];
      const qty = Math.floor(Number(b));
      if (!crop) return "Esa semilla no existe";
      if (!inSeason(crop, dayIndex(now), hasGreenhouse(f))) return "Esa semilla no se vende en esta temporada";
      if (!(qty >= 1 && qty <= 999)) return "Cantidad no válida";
      return crop.seed * qty;
    }
    if (kind === "fert") {
      const fd = FERT_BY_ID[a as FertId];
      const qty = Math.max(1, Math.floor(Number(b) || 1));
      if (!fd || qty > 50) return "Eso no se vende";
      return fd.price * qty;
    }
    if (kind === "animal") {
      const an = ANIMALS[a as AnimalKind];
      if (!an) return "Ese animal no existe";
      if (!freeHouse(f, a as AnimalKind)) return `Primero construye ${an.house === "coop" ? "un gallinero" : "un establo"} con lugar (caben ${HOUSES[an.house].cap})`;
      return an.price;
    }
    if (kind === "hay") {
      const qty = Math.floor(Number(a));
      if (!(qty >= 1 && qty <= 999)) return "Cantidad no válida";
      return HAY_PRICE * qty;
    }
    if (kind === "mat") {
      const m = MATS[a as Mat];
      const qty = Math.floor(Number(b));
      if (!m || !m.price) return "Eso no se vende";
      if (!(qty >= 1 && qty <= 999)) return "Cantidad no válida";
      return m.price * qty;
    }
    if (kind === "build") {
      const bd = BUILD_BY_ID[a];
      const qty = Math.floor(Number(b) || 1);
      if (!bd) return "Eso no se vende";
      if (!(qty >= 1 && qty <= (bd.bulk ? 500 : 20))) return "Cantidad no válida";
      if (bd.one && ((p.owned[bd.id] ?? 0) > 0 || qty > 1)) return `Ya tienes ${bd.name.toLowerCase()}`;
      if (bd.max && placedCount(f, bd.id) + (p.owned[bd.id] ?? 0) + qty > bd.max) return `Máximo ${bd.max} de «${bd.name.toLowerCase()}» por granja`;
      return bd.price * qty;
    }
    return "Eso no se vende";
  }

  /** La app cobró (o no) una compra de la granja */
  async held(h: Hold, ok: boolean, reason?: string): Promise<void> {
    const { p, f } = await this.farmOf(h.login, h.name);
    const now = this.host.now();
    if (!ok) {
      this.host.toLogin(h.login, { t: "error", text: `No se pudo comprar: ${reason || "no te alcanzó"}` });
      this.host.toLogin(h.login, { t: "fm-buying", item: null });
      return;
    }
    const refund = (why: string) => {
      this.host.pay(h.login, h.amount, "granja: devolución");
      return `${why}: se te devolvió el dinero`;
    };
    const price = this.priceFor(p, f, h.k, now);
    let text = "";
    let redraw = false;
    let owned = false;
    let live = false;
    if (typeof price === "string" || price !== h.amount) text = refund(typeof price === "string" ? price : "El precio cambió");
    else {
      const [kind, a, b] = h.k.split(":");
      if (kind === "plot") {
        f.plots++;
        redraw = true;
        text = f.plots === 1 ? "🌱 ¡Tu primer terreno! Toca la tierra para labrarla y siembra tus rábanos" : `🌱 ¡Terreno ${f.plots} comprado! (11×11 casillas más)`;
      } else if (kind === "tool") {
        const tdef = TOOL_BY_ID[a as ToolId];
        f.tools[tdef.id] = (f.tools[tdef.id] ?? 0) + 1;
        text = `${tdef.emoji} ¡Nueva mejora! ${tdef.levels[f.tools[tdef.id]]}`;
      } else if (kind === "seed") {
        const crop = CROP_BY_ID[a];
        const qty = Math.floor(Number(b));
        f.seeds[crop.id] = (f.seeds[crop.id] ?? 0) + qty;
        text = `${crop.emoji} ${qty} ${qty === 1 ? "semilla" : "semillas"} de ${crop.name.toLowerCase()}`;
      } else if (kind === "fert") {
        const fd = FERT_BY_ID[a as FertId];
        const qty = Math.max(1, Math.floor(Number(b) || 1));
        f.fert[fd.id] = (f.fert[fd.id] ?? 0) + fd.qty * qty;
        text = `${fd.emoji} ${fd.name} ×${fd.qty * qty}`;
      } else if (kind === "build") {
        const bd = BUILD_BY_ID[a];
        const qty = Math.floor(Number(b) || 1);
        p.owned[bd.id] = (p.owned[bd.id] ?? 0) + qty;
        owned = true;
        text = `${bd.emoji} ${bd.name}${qty > 1 ? ` ×${qty}` : ""}: ponlo con «Construir»`;
      } else if (kind === "animal") {
        const k = a as AnimalKind;
        const home = freeHouse(f, k)!;
        const day = dayIndex(now);
        const an = { id: f.nextAid!++, kind: k, name: randomName(rand()), home: home.uid, love: 150, next: day, born: day };
        f.animals!.push(an);
        live = true;
        text = `${ANIMALS[k].emoji} ¡Llegó ${an.name}! (${ANIMALS[k].name.toLowerCase()}) · acarícialo cada día para que dé mejor`;
      } else if (kind === "hay") {
        const qty = Math.floor(Number(a));
        f.hay = (f.hay ?? 0) + qty;
        text = `🌾 Heno ×${qty}`;
      } else if (kind === "mat") {
        const qty = Math.floor(Number(b));
        f.mat![a as Mat] = (f.mat![a as Mat] ?? 0) + qty;
        text = `${MATS[a as Mat].emoji} ${MATS[a as Mat].name} ×${qty}`;
      }
    }
    this.host.saveProfile(p.login);
    this.index(p, f, h.name);
    if (redraw) this.redraw(p, f, "f", true);
    else if (live) this.live(p, f, "f");
    this.sendState(h.login, f, { bought: { item: h.k, text }, ...(owned ? { owned: p.owned } : {}) });
  }
}
