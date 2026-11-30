// Casino del club (zona común): ruleta española y blackjack.
//
// Todo se decide aquí, en el servidor (los números salen de crypto, nunca de
// la página). El dinero es el de la app del streamer:
//  - Apostar = «retener»: el servidor pide a la app que descuente (hold) y la
//    apuesta cuenta solo cuando la app confirma (held). Si la confirmación
//    llega tarde (la ronda ya cerró), se devuelve.
//  - Ganar = «pagar»: el pago queda guardado hasta que la app confirma que lo
//    sumó (paid). Si la app está cerrada, se paga cuando se vuelva a abrir.
// El estado completo es un objeto simple que se guarda con el resto del club:
// si el servidor se duerme o se reinicia, la ronda sigue donde iba.

import { handValue, type Card, type Rank, type Suit } from "../games/impl/blackjack/cards";
import { WHEEL_ORDER, numberColor } from "../games/impl/es-roulette/wheel";

export { WHEEL_ORDER };

export const CASINO_ROOM = "@casino";

export interface CasinoConfig {
  on: boolean;
  /** Apuesta mínima y máxima (por ficha en la ruleta, por mano en el blackjack) */
  min: number;
  max: number;
}
export const CASINO_DEFAULTS: CasinoConfig = { on: true, min: 10, max: 20000 };

export function cleanCasinoConfig(raw: unknown): CasinoConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<CasinoConfig>;
  const num = (v: unknown, def: number) => (typeof v === "number" && Number.isFinite(v) && v >= 1 ? Math.min(10_000_000, Math.floor(v)) : def);
  const min = num(r.min, CASINO_DEFAULTS.min);
  return { on: r.on !== false, min, max: Math.max(min, num(r.max, CASINO_DEFAULTS.max)) };
}

// ════════════════════ tiempos ════════════════════

export const RL_BET_MS = 20_000;
export const RL_SPIN_MS = 7_000;
export const RL_RESULT_MS = 6_000;
export const BJ_BET_MS = 15_000;
export const BJ_TURN_MS = 20_000;
export const BJ_DEALER_STEP_MS = 800;
export const BJ_RESULT_MS = 6_000;
export const BJ_SEATS = 5;
const SHOE_DECKS = 6;

// ════════════════════ azar ════════════════════

export function randomInt(max: number): number {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  let x: number;
  do {
    globalThis.crypto.getRandomValues(buf);
    x = buf[0];
  } while (x >= limit);
  return x % max;
}

// ════════════════════ ruleta ════════════════════

/**
 * Casillas de apuesta: «n0»…«n36» (pleno), «red», «black», «even», «odd»,
 * «low» (1-18, falta), «high» (19-36, pasa), «d1»…«d3» (docenas),
 * «c1»…«c3» (columnas).
 */
export function rlValidKey(k: string): boolean {
  if (/^n([0-9]|[12][0-9]|3[0-6])$/.test(k)) return true;
  return ["red", "black", "even", "odd", "low", "high", "d1", "d2", "d3", "c1", "c2", "c3"].includes(k);
}

/** Cuánto regresa por cada ficha (0 = pierde). Pleno 36×, docena/columna 3×, el resto 2× */
export function rlPayout(k: string, n: number): number {
  if (k.startsWith("n")) return Number(k.slice(1)) === n ? 36 : 0;
  if (n === 0) return 0;
  switch (k) {
    case "red":
      return numberColor(n) === "rojo" ? 2 : 0;
    case "black":
      return numberColor(n) === "negro" ? 2 : 0;
    case "even":
      return n % 2 === 0 ? 2 : 0;
    case "odd":
      return n % 2 === 1 ? 2 : 0;
    case "low":
      return n <= 18 ? 2 : 0;
    case "high":
      return n >= 19 ? 2 : 0;
    case "d1":
    case "d2":
    case "d3":
      return Math.ceil(n / 12) === Number(k[1]) ? 3 : 0;
    case "c1":
    case "c2":
    case "c3":
      return ((n - 1) % 3) + 1 === Number(k[1]) ? 3 : 0;
  }
  return 0;
}

export interface RlBet {
  login: string;
  name: string;
  k: string;
  amount: number;
}

export interface Winner {
  login: string;
  name: string;
  /** Lo que se lleva (apuesta incluida) */
  win: number;
  bet: number;
}

export interface RlState {
  phase: "idle" | "bet" | "spin" | "result";
  endsAt: number;
  round: number;
  bets: RlBet[];
  result: number | null;
  history: number[];
  winners: Winner[];
}

// ════════════════════ tragamonedas ════════════════════

/** Símbolos (y cuántas veces salen en cada rodillo, de 26) */
export const SL_SYMBOLS = ["cherry", "lemon", "grape", "bell", "bar", "seven"] as const;
export type SlSymbol = (typeof SL_SYMBOLS)[number];
const SL_WEIGHT: Record<SlSymbol, number> = { cherry: 6, lemon: 6, grape: 5, bell: 4, bar: 3, seven: 2 };
/** Tres iguales: cuántas veces la apuesta */
export const SL_THREE: Record<SlSymbol, number> = { seven: 150, bar: 50, bell: 25, grape: 15, cherry: 10, lemon: 8 };

function slPick(): SlSymbol {
  let r = randomInt(26);
  for (const s of SL_SYMBOLS) {
    r -= SL_WEIGHT[s];
    if (r < 0) return s;
  }
  return "cherry";
}

/**
 * Cuántas veces la apuesta regresa: tres iguales (tabla), dos cerezas ×2,
 * una cereza en el primer rodillo ×1 (recuperas). Devuelve en promedio ~94.6%.
 */
export function slPayout(r: SlSymbol[]): number {
  if (r[0] === r[1] && r[1] === r[2]) return SL_THREE[r[0]];
  const ch = r.filter((x) => x === "cherry").length;
  if (ch === 2) return 2;
  if (r[0] === "cherry") return 1;
  return 0;
}

// ════════════════════ blackjack ════════════════════

/** Carta guardada como texto: rango + palo (S, H, D, C). «10H», «AS»… */
export type CardCode = string;
const SUIT_OF: Record<string, Suit> = { S: "♠", H: "♥", D: "♦", C: "♣" };

export function toCard(code: CardCode): Card {
  return { rank: code.slice(0, -1) as Rank, suit: SUIT_OF[code.slice(-1)] ?? "♠" };
}
export function handTotal(codes: CardCode[]): { total: number; soft: boolean } {
  return handValue(codes.map(toCard));
}
const isBJ = (codes: CardCode[]) => codes.length === 2 && handTotal(codes).total === 21;

export function newShoe(): CardCode[] {
  const out: CardCode[] = [];
  for (let d = 0; d < SHOE_DECKS; d++)
    for (const s of "SHDC") for (const r of ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]) out.push(r + s);
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export type BjResult = "bj" | "win" | "push" | "lose" | "bust";

export interface BjSeat {
  login: string;
  name: string;
  /** Apuesta de esta mano (0 = no juega esta mano) */
  bet: number;
  cards: CardCode[];
  done: boolean;
  doubled?: boolean;
  /** Esperando que la app confirme la apuesta o el doblar */
  pending?: boolean;
  /** Se levanta al terminar la mano */
  leaving?: boolean;
  result?: BjResult;
  win?: number;
}

export interface BjState {
  phase: "idle" | "bet" | "play" | "dealer" | "result";
  endsAt: number;
  round: number;
  seats: Array<BjSeat | null>;
  /** Asiento que juega ahora (-1 = nadie) */
  turn: number;
  dealer: CardCode[];
  /** La segunda carta del crupier sigue boca abajo */
  hole: boolean;
  shoe: CardCode[];
}

// ════════════════════ dinero ════════════════════

export interface Hold {
  id: number;
  at: number;
  login: string;
  name: string;
  amount: number;
  game: "rl" | "bj" | "sl" | "fs" | "fm" | "mn";
  round: number;
  /** Ruleta: la casilla · Blackjack: «bet» o «double» */
  k: string;
  seat?: number;
}

export interface Pay {
  id: number;
  at: number;
  login: string;
  amount: number;
  why: string;
}

export interface CasinoState {
  seq: number;
  rl: RlState;
  bj: BjState;
  holds: Hold[];
  pays: Pay[];
}

export function emptyCasino(): CasinoState {
  return {
    seq: 0,
    rl: { phase: "idle", endsAt: 0, round: 0, bets: [], result: null, history: [], winners: [] },
    bj: { phase: "idle", endsAt: 0, round: 0, seats: Array(BJ_SEATS).fill(null), turn: -1, dealer: [], hole: true, shoe: [] },
    holds: [],
    pays: [],
  };
}

/** Lo que el casino necesita del club */
export interface CasinoHost {
  now(): number;
  /** ¿La app está abierta? (sin ella no se puede cobrar) */
  online(): boolean;
  config(): CasinoConfig;
  /** Saldo conocido menos lo que ya está apartado (null = no se sabe) */
  available(login: string): number | null;
  sendHolds(h: Hold[]): void;
  sendPays(p: Pay[]): void;
  /** Cambió algo que se ve: guardar y avisar a quien está en el casino */
  changed(): void;
  tell(login: string, msg: unknown): void;
  /** Avisar a todos los del casino (premios grandes de las tragamonedas) */
  shout(msg: unknown): void;
  /** Compras de la pesca (usan el mismo cobro que el casino) */
  fishHeld?(h: Hold, ok: boolean, reason?: string): void;
  /** Compras de la granja (igual) */
  farmHeld?(h: Hold, ok: boolean, reason?: string): void;
  /** Compras de la mina (igual) */
  mineHeld?(h: Hold, ok: boolean, reason?: string): void;
}

type Err = (text: string) => void;
const fmt = (n: number) => n.toLocaleString("es-MX");

export class Casino {
  constructor(
    public s: CasinoState,
    private host: CasinoHost,
  ) {
    // Estados viejos o incompletos
    if (!Array.isArray(s.bj.seats) || s.bj.seats.length !== BJ_SEATS) s.bj.seats = Array(BJ_SEATS).fill(null);
    s.holds ??= [];
    s.pays ??= [];
  }

  /** Lo que ve la página (sin el mazo ni la carta oculta) */
  view() {
    const { rl, bj } = this.s;
    const now = this.host.now();
    return {
      now,
      cfg: this.host.config(),
      online: this.host.online(),
      rl: { ...rl },
      bj: {
        phase: bj.phase,
        endsAt: bj.endsAt,
        round: bj.round,
        turn: bj.turn,
        seats: bj.seats,
        dealer: bj.hole && bj.dealer.length > 1 ? [bj.dealer[0], "??"] : bj.dealer,
        shoeLeft: bj.shoe.length,
      },
      /** Apuestas esperando confirmación (por jugador, para mostrar «apartando…») */
      pending: this.s.holds.filter((h) => h.game !== "fs" && h.game !== "fm" && h.game !== "mn").map((h) => ({ login: h.login, game: h.game, k: h.k, amount: h.amount, seat: h.seat })),
    };
  }

  // ════════════════════ dinero ════════════════════

  private hold(login: string, name: string, amount: number, game: Hold["game"], round: number, k: string, seat?: number): void {
    const h: Hold = { id: ++this.s.seq, at: this.host.now(), login, name, amount, game, round, k, ...(seat !== undefined ? { seat } : {}) };
    this.s.holds.push(h);
    this.host.sendHolds([h]);
  }

  private pay(login: string, amount: number, why: string): void {
    if (amount <= 0) return;
    const p: Pay = { id: ++this.s.seq, at: this.host.now(), login, amount, why };
    this.s.pays.push(p);
    this.host.sendPays([p]);
  }

  /** Cobro para otra parte del club (la pesca): mismo camino que las apuestas */
  holdFor(login: string, name: string, amount: number, game: Hold["game"], k: string): void {
    this.hold(login, name, amount, game, 0, k);
  }

  /** Pago para otra parte del club (vender pescado) */
  payTo(login: string, amount: number, why: string): void {
    this.pay(login, amount, why);
  }

  /** Al conectarse la app: todo lo que sigue pendiente */
  resend(): void {
    if (this.s.holds.length) this.host.sendHolds(this.s.holds);
    if (this.s.pays.length) this.host.sendPays(this.s.pays);
  }

  /** Lo que se le debe a alguien (pagos que esperan a que la app los haga) */
  owedTo(login: string): number {
    return this.s.pays.filter((p) => p.login === login).reduce((s, p) => s + p.amount, 0);
  }

  /** Quién cobra el pago con ese número (antes de quitarlo de la lista) */
  payLogin(id: number): string | null {
    return this.s.pays.find((p) => p.id === id)?.login ?? null;
  }

  /** Lo que alguien tiene apartado esperando confirmación */
  heldBy(login: string): number {
    return this.s.holds.filter((h) => h.login === login).reduce((s, h) => s + h.amount, 0);
  }

  private canBet(login: string, amount: number, err: Err): boolean {
    const cfg = this.host.config();
    if (!cfg.on) return err("El casino está cerrado por ahora"), false;
    if (!this.host.online()) return err("El casino abre cuando el streamer tiene la app abierta"), false;
    if (!Number.isInteger(amount) || amount < cfg.min) return err(`La apuesta mínima es ${fmt(cfg.min)}`), false;
    if (amount > cfg.max) return err(`La apuesta máxima es ${fmt(cfg.max)}`), false;
    const av = this.host.available(login);
    if (av !== null && av < amount) return err(`No te alcanza: tienes ${fmt(Math.max(0, av))} disponibles`), false;
    if (this.s.holds.filter((h) => h.login === login).length >= 6) return err("Espera a que se confirmen tus apuestas"), false;
    return true;
  }

  /** La app respondió si pudo descontar */
  onHeld(id: number, ok: boolean, reason?: string): void {
    const k = this.s.holds.findIndex((h) => h.id === id);
    if (k < 0) return;
    const [h] = this.s.holds.splice(k, 1);
    if (h.game === "fs") {
      this.host.fishHeld?.(h, ok, reason);
      return;
    }
    if (h.game === "fm") {
      this.host.farmHeld?.(h, ok, reason);
      return;
    }
    if (h.game === "mn") {
      this.host.mineHeld?.(h, ok, reason);
      return;
    }
    if (!ok) {
      this.host.tell(h.login, { t: "error", text: `No se pudo apostar: ${reason || "no te alcanzó"}` });
      if (h.game === "sl") this.host.tell(h.login, { t: "slot", uid: Number(h.k), fail: true });
      if (h.game === "bj" && h.seat !== undefined) {
        const seat = this.s.bj.seats[h.seat];
        if (seat && seat.login === h.login) {
          seat.pending = false;
          if (seat.leaving && !(seat.bet > 0)) this.s.bj.seats[h.seat] = null;
        }
      }
      this.host.changed();
      return;
    }
    if (h.game === "sl") {
      this.slApply(h);
      this.host.changed();
      return;
    }
    const applied = h.game === "rl" ? this.rlApply(h) : this.bjApply(h);
    if (!applied) {
      this.pay(h.login, h.amount, "devolución (la apuesta llegó tarde)");
      this.host.tell(h.login, { t: "toast", ok: true, text: `Tu apuesta llegó tarde: se te devuelven ${fmt(h.amount)}` });
    }
    this.host.changed();
  }

  onPaid(id: number): void {
    const k = this.s.pays.findIndex((p) => p.id === id);
    if (k >= 0) this.s.pays.splice(k, 1);
  }

  // ════════════════════ ruleta ════════════════════

  rlBet(login: string, name: string, k: string, amount: number, err: Err): void {
    const rl = this.s.rl;
    if (!rlValidKey(k)) return err("Esa apuesta no existe");
    if (rl.phase === "spin" || rl.phase === "result") return err("Espera a la siguiente ronda: la ruleta está girando");
    if (!this.canBet(login, amount, err)) return;
    const mine = rl.bets.filter((b) => b.login === login);
    if (mine.length >= 30) return err("Ya pusiste muchas fichas en esta ronda");
    const total = mine.reduce((s, b) => s + b.amount, 0) + this.s.holds.filter((h) => h.login === login && h.game === "rl").reduce((s, h) => s + h.amount, 0);
    const cap = this.host.config().max * 10;
    if (total + amount > cap) return err(`Máximo ${fmt(cap)} por ronda`);
    if (rl.phase === "idle") {
      rl.phase = "bet";
      rl.round++;
      rl.endsAt = this.host.now() + RL_BET_MS;
      rl.bets = [];
      rl.winners = [];
      rl.result = null;
    }
    this.hold(login, name, amount, "rl", rl.round, k);
    this.host.changed();
  }

  private rlApply(h: Hold): boolean {
    const rl = this.s.rl;
    if (rl.phase !== "bet" || rl.round !== h.round) return false;
    const same = rl.bets.find((b) => b.login === h.login && b.k === h.k);
    if (same) same.amount += h.amount;
    else rl.bets.push({ login: h.login, name: h.name, k: h.k, amount: h.amount });
    return true;
  }

  /** Quitar sus fichas (solo mientras se apuesta): se le devuelven */
  rlClear(login: string, err: Err): void {
    const rl = this.s.rl;
    if (rl.phase !== "bet") return err("Ya no se pueden quitar las fichas");
    if (this.s.holds.some((h) => h.login === login && h.game === "rl")) return err("Espera a que se confirmen tus fichas");
    const mine = rl.bets.filter((b) => b.login === login);
    if (!mine.length) return;
    rl.bets = rl.bets.filter((b) => b.login !== login);
    this.pay(login, mine.reduce((s, b) => s + b.amount, 0), "fichas quitadas de la ruleta");
    this.host.changed();
  }

  private rlStep(now: number): boolean {
    const rl = this.s.rl;
    if (rl.phase === "idle" || now < rl.endsAt) return false;
    if (rl.phase === "bet") {
      // Si todavía hay fichas por confirmar, se espera un poquito (máx. 3 s)
      const waiting = this.s.holds.some((h) => h.game === "rl" && h.round === rl.round);
      if (waiting && now < rl.endsAt + 3000) {
        rl.endsAt = Math.min(rl.endsAt + 1000, now + 1000);
        return true;
      }
      if (!rl.bets.length) {
        rl.phase = "idle";
        return true;
      }
      rl.result = WHEEL_ORDER[randomInt(WHEEL_ORDER.length)];
      rl.phase = "spin";
      rl.endsAt = now + RL_SPIN_MS;
      return true;
    }
    if (rl.phase === "spin") {
      const n = rl.result ?? 0;
      const by = new Map<string, Winner>();
      for (const b of rl.bets) {
        const w = by.get(b.login) ?? { login: b.login, name: b.name, win: 0, bet: 0 };
        w.win += b.amount * rlPayout(b.k, n);
        w.bet += b.amount;
        by.set(b.login, w);
      }
      for (const w of by.values()) {
        if (w.win > 0) {
          this.pay(w.login, w.win, `ruleta: salió el ${n}`);
          this.host.tell(w.login, { t: "cas-win", game: "rl", win: w.win, bet: w.bet, text: `🎉 ¡Salió el ${n}! Ganaste ${fmt(w.win)}` });
        } else this.host.tell(w.login, { t: "cas-win", game: "rl", win: 0, bet: w.bet, text: `Salió el ${n}: esta vez no` });
      }
      rl.winners = [...by.values()].filter((w) => w.win > 0).sort((a, b) => b.win - a.win).slice(0, 8);
      rl.history = [n, ...rl.history].slice(0, 14);
      rl.phase = "result";
      rl.endsAt = now + RL_RESULT_MS;
      return true;
    }
    // result → otra ronda cuando alguien apueste
    rl.phase = "idle";
    rl.bets = [];
    return true;
  }

  // ════════════════════ tragamonedas ════════════════════

  /** Tirar de la palanca: se aparta la apuesta y, al confirmarse, salen los rodillos */
  slSpin(login: string, name: string, uid: number, amount: number, err: Err): void {
    if (this.s.holds.some((h) => h.login === login && h.game === "sl")) return err("Espera a que termine tu tirada");
    if (!this.canBet(login, amount, err)) return;
    this.hold(login, name, amount, "sl", 0, String(uid));
    this.host.changed();
  }

  private slApply(h: Hold): void {
    const reels = [slPick(), slPick(), slPick()];
    const mult = slPayout(reels);
    const win = h.amount * mult;
    if (win > 0) this.pay(h.login, win, mult === 1 ? "tragamonedas: recuperas tu apuesta" : `tragamonedas: ×${mult}`);
    this.host.tell(h.login, { t: "slot", uid: Number(h.k), reels, bet: h.amount, win, mult });
    if (mult >= 15) this.host.shout({ t: "slot-big", uid: Number(h.k), login: h.login, name: h.name, win, mult, reels });
  }

  // ════════════════════ blackjack ════════════════════

  seatOf(login: string): number {
    return this.s.bj.seats.findIndex((x) => x?.login === login);
  }

  bjSit(login: string, name: string, seat: number, err: Err): boolean {
    const bj = this.s.bj;
    if (!Number.isInteger(seat) || seat < 0 || seat >= BJ_SEATS) return false;
    const cur = this.seatOf(login);
    if (cur === seat) return true;
    if (bj.seats[seat]) return err("Ese lugar ya está ocupado"), false;
    if (cur >= 0) {
      const s = bj.seats[cur]!;
      if (s.bet > 0 || s.pending) return err("Termina tu mano antes de cambiarte de lugar"), false;
      bj.seats[cur] = null;
    }
    bj.seats[seat] = { login, name, bet: 0, cards: [], done: false };
    this.host.changed();
    return true;
  }

  /** Levantarse (si está jugando una mano, se levanta al terminarla) */
  bjLeave(login: string): void {
    const bj = this.s.bj;
    const k = this.seatOf(login);
    if (k < 0) return;
    const s = bj.seats[k]!;
    if (s.pending) {
      s.leaving = true;
    } else if (s.bet > 0 && bj.phase === "bet") {
      // Todavía no se reparte: se le devuelve
      this.pay(login, s.bet, "blackjack: te levantaste antes de repartir");
      bj.seats[k] = null;
    } else if (s.bet > 0 && (bj.phase === "play" || bj.phase === "dealer")) {
      s.leaving = true;
      if (bj.phase === "play" && bj.turn === k) this.bjStand(k);
    } else bj.seats[k] = null;
    this.host.changed();
  }

  bjBet(login: string, amount: number, err: Err): void {
    const bj = this.s.bj;
    const k = this.seatOf(login);
    if (k < 0) return err("Primero siéntate en la mesa");
    const s = bj.seats[k]!;
    if (bj.phase !== "idle" && bj.phase !== "bet") return err("Espera a que termine la mano");
    if (s.bet > 0 || s.pending) return err("Ya apostaste en esta mano");
    if (!this.canBet(login, amount, err)) return;
    if (bj.phase === "idle") {
      bj.phase = "bet";
      bj.round++;
      bj.endsAt = this.host.now() + BJ_BET_MS;
    }
    s.pending = true;
    s.leaving = false;
    this.hold(login, s.name, amount, "bj", bj.round, "bet", k);
    this.host.changed();
  }

  private bjApply(h: Hold): boolean {
    const bj = this.s.bj;
    const seat = h.seat ?? -1;
    const s = bj.seats[seat];
    if (!s || s.login !== h.login) return false;
    s.pending = false;
    const stale = bj.round !== h.round;
    if (h.k === "bet") {
      if (stale || bj.phase !== "bet" || s.leaving) {
        if (s.leaving && !(s.bet > 0)) bj.seats[seat] = null;
        return false;
      }
      s.bet = h.amount;
      // Si ya apostaron todos los sentados, no hay que esperar
      if (bj.seats.every((x) => !x || x.bet > 0)) bj.endsAt = Math.min(bj.endsAt, this.host.now() + 1500);
      return true;
    }
    // Doblar: solo si sigue siendo su turno con dos cartas
    if (stale || bj.phase !== "play" || bj.turn !== seat || s.done || s.cards.length !== 2) return false;
    s.bet += h.amount;
    s.doubled = true;
    s.cards.push(this.draw());
    s.done = true;
    if (handTotal(s.cards).total > 21) s.result = "bust";
    this.bjNext(this.host.now());
    return true;
  }

  bjAct(login: string, a: string, err: Err): void {
    const bj = this.s.bj;
    const k = this.seatOf(login);
    if (bj.phase !== "play" || k < 0 || bj.turn !== k) return err("No es tu turno");
    const s = bj.seats[k]!;
    if (s.pending) return err("Espera: se está apartando tu apuesta");
    const now = this.host.now();
    if (a === "hit") {
      s.cards.push(this.draw());
      const t = handTotal(s.cards).total;
      if (t > 21) {
        s.done = true;
        s.result = "bust";
        this.bjNext(now);
      } else if (t === 21) this.bjStand(k);
      else bj.endsAt = now + BJ_TURN_MS;
    } else if (a === "stand") this.bjStand(k);
    else if (a === "double") {
      if (s.cards.length !== 2 || s.doubled) return err("Solo puedes doblar con tus dos primeras cartas");
      if (!this.canBet(login, s.bet, err)) return;
      s.pending = true;
      this.hold(login, s.name, s.bet, "bj", bj.round, "double", k);
    } else return;
    this.host.changed();
  }

  private bjStand(k: number): void {
    const s = this.s.bj.seats[k];
    if (s) s.done = true;
    this.bjNext(this.host.now());
  }

  private draw(): CardCode {
    const bj = this.s.bj;
    if (!bj.shoe.length) bj.shoe = newShoe();
    return bj.shoe.pop()!;
  }

  private playing(): number[] {
    return this.s.bj.seats.map((s, i) => (s && s.bet > 0 ? i : -1)).filter((i) => i >= 0);
  }

  private deal(now: number): void {
    const bj = this.s.bj;
    if (bj.shoe.length < 80) bj.shoe = newShoe();
    // Quien no apostó (o su apuesta no llegó) no juega esta mano
    for (const s of bj.seats) if (s) Object.assign(s, { cards: [], done: false, doubled: false, result: undefined, win: undefined });
    const seats = this.playing();
    bj.dealer = [];
    bj.hole = true;
    for (let r = 0; r < 2; r++) {
      for (const i of seats) bj.seats[i]!.cards.push(this.draw());
      bj.dealer.push(this.draw());
    }
    for (const i of seats) {
      const s = bj.seats[i]!;
      if (isBJ(s.cards)) {
        s.done = true;
        s.result = "bj";
      }
    }
    // El crupier revisa si tiene blackjack (con un As o un 10 a la vista)
    if (isBJ(bj.dealer)) {
      bj.hole = false;
      this.bjSettle(now);
      return;
    }
    bj.phase = "play";
    bj.turn = -1;
    this.bjNext(now);
  }

  /** Siguiente asiento que juega (o el turno del crupier) */
  private bjNext(now: number): void {
    const bj = this.s.bj;
    const next = this.playing().find((i) => i > bj.turn && !bj.seats[i]!.done);
    if (next !== undefined) {
      bj.turn = next;
      bj.endsAt = now + BJ_TURN_MS;
      return;
    }
    bj.turn = -1;
    bj.hole = false;
    bj.phase = "dealer";
    // El crupier pide hasta 17 (se planta con 17 suave), si queda alguien vivo
    const alive = this.playing().some((i) => bj.seats[i]!.result !== "bust" && bj.seats[i]!.result !== "bj");
    if (alive) while (handTotal(bj.dealer).total < 17) bj.dealer.push(this.draw());
    bj.endsAt = now + BJ_DEALER_STEP_MS * Math.max(1, bj.dealer.length - 1);
  }

  private bjSettle(now: number): void {
    const bj = this.s.bj;
    const d = handTotal(bj.dealer).total;
    const dBJ = isBJ(bj.dealer);
    for (const i of this.playing()) {
      const s = bj.seats[i]!;
      const t = handTotal(s.cards).total;
      let res: BjResult;
      let win = 0;
      if (s.result === "bust" || t > 21) res = "bust";
      else if (isBJ(s.cards) && !s.doubled) {
        res = dBJ ? "push" : "bj";
        win = dBJ ? s.bet : s.bet + Math.floor(s.bet * 1.5);
      } else if (dBJ) res = "lose";
      else if (d > 21 || t > d) {
        res = "win";
        win = s.bet * 2;
      } else if (t === d) {
        res = "push";
        win = s.bet;
      } else res = "lose";
      s.result = res;
      s.win = win;
      s.done = true;
      if (win > 0) this.pay(s.login, win, res === "push" ? "blackjack: empate" : "blackjack: ganaste");
      const text =
        res === "bj"
          ? `🃏 ¡Blackjack! Ganaste ${fmt(win)}`
          : res === "win"
            ? `🎉 ¡Le ganaste al crupier! Te llevas ${fmt(win)}`
            : res === "push"
              ? `Empate: se te devuelven ${fmt(win)}`
              : res === "bust"
                ? "Te pasaste de 21"
                : "Ganó el crupier";
      this.host.tell(s.login, { t: "cas-win", game: "bj", win, bet: s.bet, text });
    }
    bj.phase = "result";
    bj.turn = -1;
    bj.endsAt = now + BJ_RESULT_MS;
  }

  private bjStep(now: number): boolean {
    const bj = this.s.bj;
    if (bj.phase === "idle" || now < bj.endsAt) return false;
    if (bj.phase === "bet") {
      const waiting = this.s.holds.some((h) => h.game === "bj" && h.round === bj.round && h.k === "bet");
      if (waiting && now < bj.endsAt + 3000) {
        bj.endsAt = Math.min(bj.endsAt + 1000, now + 1000);
        return true;
      }
      if (!this.playing().length) {
        bj.phase = "idle";
        return true;
      }
      this.deal(now);
      return true;
    }
    if (bj.phase === "play") {
      // Se le acabó el tiempo: se planta
      this.bjStand(bj.turn);
      return true;
    }
    if (bj.phase === "dealer") {
      this.bjSettle(now);
      return true;
    }
    // result → mesa limpia; quien pidió levantarse, se levanta
    for (let i = 0; i < BJ_SEATS; i++) {
      const s = bj.seats[i];
      if (!s) continue;
      if (s.leaving && !s.pending) bj.seats[i] = null;
      else Object.assign(s, { bet: 0, cards: [], done: false, doubled: false, result: undefined, win: undefined });
    }
    bj.dealer = [];
    bj.hole = true;
    bj.phase = "idle";
    return true;
  }

  // ════════════════════ reloj ════════════════════

  /** Cuándo hay que volver a revisar (null = nada en marcha) */
  nextWake(): number | null {
    const t = [this.s.rl, this.s.bj].filter((g) => g.phase !== "idle").map((g) => g.endsAt);
    return t.length ? Math.min(...t) : null;
  }

  /** Avanza lo que ya venció. true si cambió algo */
  tick(): boolean {
    const now = this.host.now();
    let any = false;
    for (let guard = 0; guard < 20; guard++) {
      const a = this.rlStep(now);
      const b = this.bjStep(now);
      if (!a && !b) break;
      any = true;
    }
    if (any) this.host.changed();
    return any;
  }
}
