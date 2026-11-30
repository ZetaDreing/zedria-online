// Pesca: la parte del servidor. Decide todo lo que vale dinero (qué pez picó,
// cuánto mide, cuánto se paga) y revisa que nadie se salte el minijuego
// (tiempos mínimos). La página solo dibuja y manda «lancé», «enganché» y
// «gané/perdí la pelea».

import { randomInt, type Hold } from "./casino";
import {
  BAIT_BY_ID,
  BUCKET_SIZE,
  GEAR,
  GEAR_BY_ID,
  MUELLE_ROOM,
  RARITY_INFO,
  SPECIES_BY_ID,
  SUPPLIES,
  THERMOS_ENERGY,
  emptyFish,
  energyNow,
  fightParams,
  fishOfDay,
  gearForClient,
  isNight,
  minFightMs,
  openChest,
  pickFish,
  priceOf,
  qualityOf,
  randomBetween,
  settleEnergy,
  type BaitId,
  type FishProfile,
  type GearId,
} from "./fishing";
import { NO_WALK } from "./zones";

export interface FishConfig {
  on: boolean;
  /** Ajuste de precios de venta (100 = normal) */
  mult: number;
}
export const FISH_DEFAULTS: FishConfig = { on: true, mult: 100 };
export function cleanFishConfig(raw: unknown): FishConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<FishConfig>;
  const mult = typeof r.mult === "number" && Number.isFinite(r.mult) ? Math.max(10, Math.min(500, Math.round(r.mult))) : 100;
  return { on: r.on !== false, mult };
}

/** Lo que guarda la conexión mientras pesca (sobrevive si el servidor se duerme) */
export interface FishConnState {
  st: "wait" | "fight";
  tx: number;
  ty: number;
  bait: BaitId | null;
  biteAt: number;
  sp?: string;
  cm?: number;
  sizeP?: number;
  at?: number;
  minMs?: number;
}

export interface FishTop {
  day: string;
  list: Array<{ login: string; name: string; sp: string; cm: number; price: number }>;
}

interface Conn {
  id: string;
  login: string;
  name: string;
  room?: string | null;
  x?: number;
  y?: number;
  fs?: FishConnState;
}

interface Prof {
  login: string;
  name: string;
  balance: number | null;
  fish?: FishProfile;
}

/** Lo que la pesca necesita del club */
export interface FishHost {
  now(): number;
  online(): boolean;
  config(): FishConfig;
  profile(login: string, name: string): Promise<Prof>;
  saveProfile(login: string): void;
  setConn(c: Conn): void;
  send(connId: string, msg: unknown): void;
  toLogin(login: string, msg: unknown): void;
  toRoom(room: string, msg: unknown, except?: string): void;
  /** Saldo disponible (lo que dijo la app menos lo apartado) */
  available(login: string): number | null;
  hold(login: string, name: string, amount: number, k: string): void;
  pay(login: string, amount: number, why: string): void;
  /** Lo que la app todavía le debe pagar (ventas con la app cerrada, etc.) */
  owed?(login: string): number;
  top(): FishTop | undefined;
  setTop(t: FishTop): void;
  dayKey(now: number): string;
}

const fmt = (n: number) => n.toLocaleString("es-MX");
const WATER = new Set(NO_WALK[MUELLE_ROOM] ?? []);
const isWater = (x: number, y: number) => WATER.has(`${x},${y}`);
/** ¿Se puede pescar parado aquí? (junto al agua) */
export function nextToWater(x: number, y: number): boolean {
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if ((dx || dy) && isWater(x + dx, y + dy)) return true;
  return false;
}

/** Ventana para enganchar después de que pica (con margen por la conexión) */
const HOOK_EARLY_MS = 250;
const HOOK_LATE_MS = 1800;

export class FishingDesk {
  private lastAt = new Map<string, number>();
  constructor(private host: FishHost) {}

  private async fishOf(login: string, name: string): Promise<{ p: Prof; f: FishProfile }> {
    const p = await this.host.profile(login, name);
    if (!p.fish) {
      p.fish = emptyFish(this.host.now());
      this.host.saveProfile(login);
    }
    const f = p.fish;
    // Perfiles viejos o incompletos
    // (los perfiles viejos o incompletos pueden no traer todo)
    const g = (f.gear ?? {}) as Partial<FishProfile["gear"]>;
    f.gear = { rod: g.rod ?? 0, reel: g.reel ?? 0, line: g.line ?? 0, bucket: g.bucket ?? 0, thermos: g.thermos ?? 0 };
    const b = (f.bait ?? {}) as Partial<FishProfile["bait"]>;
    f.bait = { lombriz: b.lombriz ?? 0, brillante: b.brillante ?? 0, dorada: b.dorada ?? 0 };
    f.bag ??= [];
    f.dex ??= {};
    return { p, f };
  }

  /** Todo lo que la página necesita para dibujar la pesca */
  async state(c: Conn): Promise<void> {
    const { f } = await this.fishOf(c.login, c.name);
    this.sendState(c, f);
  }

  private sendState(c: Conn, f: FishProfile, extra: Record<string, unknown> = {}): void {
    const now = this.host.now();
    const top = this.host.top();
    this.host.toLogin(c.login, {
      t: "fs-state",
      now,
      cfg: this.host.config(),
      online: this.host.online(),
      owed: this.host.owed?.(c.login) ?? 0,
      gear: f.gear,
      bait: f.bait,
      bag: f.bag,
      bagMax: BUCKET_SIZE[f.gear.bucket] ?? BUCKET_SIZE[0],
      energy: energyNow(f, now),
      energyMax: THERMOS_ENERGY[f.gear.thermos] ?? THERMOS_ENERGY[0],
      energyAt: f.energyAt,
      dex: f.dex,
      caught: f.caught,
      earned: f.earned,
      dayFish: fishOfDay(now),
      night: isNight(now),
      top: top && top.day === this.host.dayKey(now) ? top.list : [],
      shop: { gear: gearForClient(), supplies: SUPPLIES },
      ...extra,
    });
  }

  private broadcast(c: Conn, st: "wait" | "bite" | "fight" | null): void {
    const fs = c.fs;
    this.host.toRoom(MUELLE_ROOM, { t: "fs-av", login: c.login, st, tx: fs?.tx, ty: fs?.ty });
  }

  async handle(c: Conn, t: string, msg: Record<string, unknown>, err: (t: string) => void): Promise<void> {
    if (t === "fs-state") return this.state(c);
    if (c.room !== MUELLE_ROOM) return err("Eso solo se puede en el muelle");
    const now = this.host.now();
    // Sin metralleta de clics (salvo el final de la pelea: ese siempre se contesta)
    if (t !== "fs-done" && now - (this.lastAt.get(c.id) ?? 0) < 120) return;
    this.lastAt.set(c.id, now);
    if (this.lastAt.size > 5000) this.lastAt.clear();
    const cfg = this.host.config();
    switch (t) {
      case "fs-cast": {
        if (!cfg.on) return err("La pesca está cerrada por ahora");
        const tx = Math.floor(Number(msg.tx));
        const ty = Math.floor(Number(msg.ty));
        if (!isWater(tx, ty)) return err("Lanza al agua");
        const x = c.x ?? 0;
        const y = c.y ?? 0;
        if (!nextToWater(x, y)) return err("Acércate a la orilla para pescar");
        if (Math.max(Math.abs(tx - x), Math.abs(ty - y)) > 3) return err("Eso está muy lejos: lanza más cerca");
        const { p, f } = await this.fishOf(c.login, c.name);
        const max = BUCKET_SIZE[f.gear.bucket] ?? BUCKET_SIZE[0];
        if (f.bag.length >= max) return err("Tu cubeta está llena: vende tus peces en la pescadería");
        settleEnergy(f, now);
        if (f.energy < 1) return err("Estás cansado: espera a recuperar energía o cómete una torta de pescado");
        const bait = typeof msg.bait === "string" && msg.bait in BAIT_BY_ID ? (msg.bait as BaitId) : null;
        if (bait && (f.bait[bait] ?? 0) < 1) return err("Ya no tienes esa carnada");
        f.energy -= 1;
        this.host.saveProfile(p.login);
        // Cuánto tarda en picar: 2.5 a 9 s (la carnada lo acorta)
        const wait = randomBetween(2500, 9000) * (bait ? BAIT_BY_ID[bait].wait : 1);
        c.fs = { st: "wait", tx, ty, bait, biteAt: now + Math.round(wait) };
        this.host.setConn(c);
        this.host.send(c.id, { t: "fs", st: "wait", biteAt: c.fs.biteAt, now, tx, ty, energy: energyNow(f, now), energyAt: f.energyAt });
        this.broadcast(c, "wait");
        return;
      }
      case "fs-hook": {
        const fs = c.fs;
        // Sin lanzamiento guardado (se reconectó, otra pestaña…): se contesta igual
        if (!fs) return this.host.send(c.id, { t: "fs", st: "late", text: "Se te fue: vuelve a lanzar" });
        if (fs.st !== "wait") return;
        if (now < fs.biteAt - HOOK_EARLY_MS) {
          c.fs = undefined;
          this.host.setConn(c);
          this.host.send(c.id, { t: "fs", st: "early", text: "¡Muy pronto! El pez se espantó" });
          this.broadcast(c, null);
          return;
        }
        if (now > fs.biteAt + HOOK_LATE_MS) {
          c.fs = undefined;
          this.host.setConn(c);
          this.host.send(c.id, { t: "fs", st: "late", text: "Tarde: el pez se llevó la carnada" });
          this.broadcast(c, null);
          return;
        }
        const { p, f } = await this.fishOf(c.login, c.name);
        if (fs.bait) {
          f.bait[fs.bait] = Math.max(0, (f.bait[fs.bait] ?? 0) - 1);
          this.host.saveProfile(p.login);
        }
        const h = pickFish(f.gear, fs.bait, now);
        const sp = SPECIES_BY_ID[h.sp];
        const fp = fightParams(f.gear, sp);
        Object.assign(fs, { st: "fight", sp: h.sp, cm: h.cm, sizeP: h.sizeP, at: now, minMs: minFightMs(fp) });
        this.host.setConn(c);
        // A la página solo le decimos cómo pelea (y de qué rareza es); el nombre, al sacarlo
        this.host.send(c.id, { t: "fs", st: "fight", fight: fp, rarity: sp.rarity, shape: sp.shape, bait: f.bait });
        this.broadcast(c, "fight");
        return;
      }
      case "fs-done": {
        const fs = c.fs;
        // Sin pelea guardada (se reinició el servidor, otra pestaña…): se contesta
        // igual, si no la página se queda esperando
        if (!fs || fs.st !== "fight" || !fs.sp) {
          this.host.send(c.id, { t: "fs", st: "lost", text: msg.ok ? "Se rompió el sedal" : "Se escapó…" });
          return;
        }
        c.fs = undefined;
        this.host.setConn(c);
        this.broadcast(c, null);
        const sp = SPECIES_BY_ID[fs.sp];
        const elapsed = now - (fs.at ?? now);
        if (!msg.ok) {
          this.host.send(c.id, { t: "fs", st: "lost", text: `Se escapó… (${RARITY_INFO[sp.rarity].name.toLowerCase()})`, rarity: sp.rarity });
          return;
        }
        if (elapsed < (fs.minMs ?? 0) || elapsed > 120_000) {
          this.host.send(c.id, { t: "fs", st: "lost", text: "Se rompió el sedal" });
          return;
        }
        const { p, f } = await this.fishOf(c.login, c.name);
        // El cofre del tesoro: no va a la cubeta, se abre al sacarlo
        if (sp.id === "cofre") return this.chest(c, p, f, fs.cm ?? sp.min, now);
        const max = BUCKET_SIZE[f.gear.bucket] ?? BUCKET_SIZE[0];
        if (f.bag.length >= max) {
          this.host.send(c.id, { t: "fs", st: "lost", text: "No cupo en la cubeta: lo regresaste al agua" });
          return;
        }
        const q = qualityOf(!!msg.perfect, fs.sizeP ?? 0);
        const day = fishOfDay(now) === sp.id;
        const price = priceOf(sp, fs.sizeP ?? 0, q, day);
        const caught = { n: ++f.seq, sp: sp.id, cm: fs.cm ?? sp.min, q, price, ...(day ? { day: true } : {}), at: now };
        f.bag.push(caught);
        f.caught++;
        const prev = f.dex[sp.id];
        const isNew = !prev;
        const record = !!prev && caught.cm > prev.best;
        f.dex[sp.id] = { n: (prev?.n ?? 0) + 1, best: Math.max(prev?.best ?? 0, caught.cm) };
        this.host.saveProfile(p.login);
        // Récords del día (las 5 piezas más valiosas)
        const dk = this.host.dayKey(now);
        const top = this.host.top();
        const list = top && top.day === dk ? [...top.list] : [];
        if (sp.rarity !== "basura") {
          list.push({ login: p.login, name: p.name, sp: sp.id, cm: caught.cm, price });
          list.sort((a, b) => b.price - a.price);
          this.host.setTop({ day: dk, list: list.slice(0, 5) });
        }
        this.sendState(c, f, { got: { ...caught, isNew, record } });
        // Lo grande se presume en el muelle
        if (sp.rarity === "epico" || sp.rarity === "legendario") {
          this.host.toRoom(MUELLE_ROOM, { t: "fs-big", login: p.login, name: p.name, sp: sp.id, cm: caught.cm, rarity: sp.rarity });
        }
        return;
      }
      case "fs-cancel": {
        if (!c.fs) return;
        c.fs = undefined;
        this.host.setConn(c);
        this.broadcast(c, null);
        return;
      }
      case "fs-sell": {
        const { p, f } = await this.fishOf(c.login, c.name);
        const all = msg.all === true;
        const ids = new Set(Array.isArray(msg.ids) ? (msg.ids as unknown[]).map(Number).filter(Number.isFinite) : []);
        const sold = f.bag.filter((x) => all || ids.has(x.n));
        if (!sold.length) return err("No hay nada que vender");
        const total = Math.max(1, Math.round(sold.reduce((s, x) => s + x.price, 0) * (cfg.mult / 100)));
        f.bag = f.bag.filter((x) => !sold.includes(x));
        f.earned += total;
        this.host.saveProfile(p.login);
        this.host.pay(p.login, total, `pescadería: ${sold.length} ${sold.length === 1 ? "pez" : "peces"}`);
        this.sendState(c, f, {
          sold: { n: sold.length, total, later: !this.host.online(), text: `🐟 Vendiste ${sold.length} ${sold.length === 1 ? "pieza" : "piezas"} por ${fmt(total)}${this.host.online() ? "" : " (se suma a tu saldo cuando el streamer abra la app)"}` },
        });
        return;
      }
      case "fs-buy": {
        if (!cfg.on) return err("La tienda de pesca está cerrada por ahora");
        if (!this.host.online()) return err("La tienda abre cuando el streamer tiene la app abierta");
        const id = String(msg.item ?? "");
        const { p, f } = await this.fishOf(c.login, c.name);
        const price = this.priceFor(f, id);
        if (price === null) return err("Eso no se vende");
        if (price === 0) return err("Ya tienes el mejor nivel");
        const av = this.host.available(p.login);
        if (av !== null && av < price) return err(`No te alcanza: cuesta ${fmt(price)} y tienes ${fmt(Math.max(0, av))}`);
        this.host.hold(p.login, p.name, price, id);
        this.host.send(c.id, { t: "fs-buying", item: id });
        return;
      }
    }
  }

  /** Se abrió un cofre del tesoro: dinero, carnada y a veces energía llena */
  private chest(c: Conn, p: Prof, f: FishProfile, cm: number, now: number): void {
    const prize = openChest(() => randomInt(1_000_000) / 1_000_000);
    const coins = Math.max(1, Math.round((prize.coins * this.host.config().mult) / 100));
    for (const [b, n] of Object.entries(prize.bait) as Array<[BaitId, number]>) f.bait[b] = (f.bait[b] ?? 0) + n;
    if (prize.energy) {
      settleEnergy(f, now);
      f.energy = THERMOS_ENERGY[f.gear.thermos] ?? THERMOS_ENERGY[0];
    }
    f.caught++;
    f.earned += coins;
    const prev = f.dex.cofre;
    f.dex.cofre = { n: (prev?.n ?? 0) + 1, best: Math.max(prev?.best ?? 0, cm) };
    this.host.saveProfile(p.login);
    this.host.pay(p.login, coins, `pesca: cofre del tesoro (${prize.tier})`);
    // Récords del día
    const dk = this.host.dayKey(now);
    const top = this.host.top();
    const list = top && top.day === dk ? [...top.list] : [];
    list.push({ login: p.login, name: p.name, sp: "cofre", cm, price: coins });
    list.sort((a, b) => b.price - a.price);
    this.host.setTop({ day: dk, list: list.slice(0, 5) });
    const caught = { n: ++f.seq, sp: "cofre", cm, q: 1, price: coins, at: now };
    this.sendState(c, f, { got: { ...caught, isNew: !prev, record: false, treasure: { ...prize, coins, online: this.host.online() } } });
    this.host.toRoom(MUELLE_ROOM, { t: "fs-big", login: p.login, name: p.name, sp: "cofre", cm, rarity: "tesoro", coins, tier: prize.tier });
  }

  /** Precio de una compra (null = no existe · 0 = ya está al máximo) */
  private priceFor(f: FishProfile, id: string): number | null {
    if (id.startsWith("gear:")) {
      const g = GEAR_BY_ID[id.slice(5) as GearId];
      if (!g) return null;
      const next = (f.gear[g.id] ?? 0) + 1;
      return next < g.prices.length ? g.prices[next] : 0;
    }
    const s = SUPPLIES.find((x) => x.id === id);
    return s ? s.price : null;
  }

  /** La app cobró (o no) una compra de la tienda de pesca */
  async held(h: Hold, ok: boolean, reason?: string): Promise<void> {
    const { p, f } = await this.fishOf(h.login, h.name);
    const now = this.host.now();
    if (!ok) {
      this.host.toLogin(h.login, { t: "error", text: `No se pudo comprar: ${reason || "no te alcanzó"}` });
      this.host.toLogin(h.login, { t: "fs-buying", item: null });
      return;
    }
    let text = "";
    if (h.k.startsWith("gear:")) {
      const g = GEAR_BY_ID[h.k.slice(5) as GearId];
      const next = (f.gear[g.id] ?? 0) + 1;
      // ¿Ya lo subió por otro lado mientras se cobraba? Se devuelve
      if (!g || next >= g.prices.length || g.prices[next] !== h.amount) {
        this.host.pay(h.login, h.amount, "tienda de pesca: devolución");
        text = "Esa mejora ya la tenías: se te devolvió el dinero";
      } else {
        settleEnergy(f, now);
        f.gear[g.id] = next;
        text = `🎣 ¡Nueva mejora! ${g.levels[next]}`;
      }
    } else {
      const s = SUPPLIES.find((x) => x.id === h.k);
      if (!s) {
        this.host.pay(h.login, h.amount, "tienda de pesca: devolución");
        text = "Eso ya no se vende: se te devolvió el dinero";
      } else if (s.bait) {
        f.bait[s.bait] = (f.bait[s.bait] ?? 0) + s.qty;
        text = `${s.emoji} Compraste ${s.name}`;
      } else if (s.energy) {
        settleEnergy(f, now);
        const max = THERMOS_ENERGY[f.gear.thermos] ?? THERMOS_ENERGY[0];
        f.energy = Math.min(max, f.energy + s.energy);
        text = `${s.emoji} ¡Qué rica! +${s.energy} de energía`;
      }
    }
    this.host.saveProfile(p.login);
    // A todas sus pestañas (el estado nuevo también quita el «Cobrando…»)
    this.sendState({ login: h.login } as Conn, f, { bought: { item: h.k, text } });
  }

  /** Todas las conexiones de jugadores (la pone el núcleo del club) */
  conns: () => Conn[] = () => [];
  setConns(fn: () => Conn[]): void {
    this.conns = fn;
  }

  /** La app pagó algo: se manda el estado nuevo a quien esté en el muelle */
  async refresh(login: string): Promise<void> {
    if (!this.conns().some((c) => c.login === login && c.room === MUELLE_ROOM)) return;
    const { f } = await this.fishOf(login, login);
    this.sendState({ login } as Conn, f);
  }

  /** Al salir del muelle se deja de pescar */
  leave(c: Conn): void {
    if (!c.fs) return;
    c.fs = undefined;
    this.host.setConn(c);
    this.broadcast(c, null);
  }

  /** Quién está pescando (para quien entra al muelle) */
  fishers(conns: Conn[]): Array<{ login: string; st: "wait" | "fight"; tx: number; ty: number }> {
    return conns.filter((c) => c.room === MUELLE_ROOM && c.fs).map((c) => ({ login: c.login, st: c.fs!.st, tx: c.fs!.tx, ty: c.fs!.ty }));
  }
}

export { GEAR };
