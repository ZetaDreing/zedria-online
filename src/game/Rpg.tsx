// El aventurero en todo el club (no solo en la mina): vida y estamina, la
// mochila de objetos, el equipo, la ficha de personaje, la barra rápida de
// consumibles, los grupos y los intercambios entre jugadores.
//
// Todo vive en el servidor (el perfil de la mina). Aquí solo se muestra y se
// mandan las acciones.

import { useEffect, useMemo, useReducer, useRef, useState, type MouseEvent as RME, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ARMOR_BY_ID, CLASS_BY_ID, canWear, canWield } from "@/hotel/classes";
import { BAG_SLOTS, GEAR_BY_ID, GOALS, GUILD_FOOD, ITEM_BY_ID, PICKS, QB_SLOTS, STATS, STAT_MAX, WEAPON_BY_ID, WEAPON_TYPES, QUALITY, GEM_FX, gemText, RECIPES, UPQ_COST, floorOf, isMine, isMineFloor, levelOf, nextLevelXp, prevLevelXp, type MineItemKind } from "@/hotel/mining";
import { isFarm } from "@/hotel/farming";
import { thingOf } from "@/hotel/farm-extra";
import { SPECIES_BY_ID, RARITY_INFO, type Caught } from "@/hotel/fishing";
import { DEFAULT_LOOK, type Look } from "@/hotel/model";
import { artUrl, avatarFx, drawAvatar, onSpritesLoaded } from "./render";
import type { MineMe } from "./Mine";
import { FishIcon } from "./Fishing";
import { play } from "./sounds";

type Msg = Record<string, unknown> & { t: string };
const fmt = (n: number) => Math.round(n).toLocaleString("es-MX");

// ════════════════════ mensajes ════════════════════

const listeners = new Set<(m: Msg) => void>();
export function rpgEmit(m: Msg): void {
  for (const f of listeners) f(m);
}
export interface SeasonView {
  key: string;
  name: string;
  top: Array<{ login: string; name: string; n: number }>;
  me: { rank: number | null; n: number };
  players: number;
  endsIn: number;
  prizes: number[];
  pts: Record<string, number>;
  hall: Array<{ name: string; top: Array<{ login: string; name: string; n: number }> }>;
}
export interface TutView {
  i: number;
  n: number;
  done: boolean;
  steps: Array<{ text: string; hint: string; goal: number }>;
  stepPay: number;
  donePay: number;
}
export interface RefView {
  by: string | null;
  can: boolean;
  n: number;
  pay: number;
  days: number;
}
export interface ClubEventView {
  id: string;
  name: string;
  desc: string;
  ends: number;
  festival: boolean;
}
export interface WBView {
  k: string;
  name: string;
  room: string;
  place: string;
  x: number;
  y: number;
  hp: number;
  max: number;
  until: number;
  dead: number | null;
  top: Array<{ login: string; name: string; n: number }>;
  fighters: number;
  /** Local (reloj de la pantalla): cuándo le pegaron y cuándo cayó */
  hitAt: number;
  deadAt: number | null;
}
const RPG_MSGS = new Set(["ex", "ex-found", "tm-dig", "tm-dug", "wb", "wb-hit", "wb-atk", "club-ev", "tut", "ref", "ss", "pets", "mn-me", "rp-st", "pt", "pt-invite", "tr", "tr-ask", "titles", "fr", "fr-ask", "gd", "gd-ask", "gd-list", "gd-msg", "mk"]);
export const isRpgMsg = (t: string): boolean => RPG_MSGS.has(t);
export interface FriendRow {
  login: string;
  name: string;
  on: boolean;
  where: string | null;
}
export interface GuildView {
  id: string;
  name: string;
  tag: string;
  lead: string;
  motd: string;
  xp: number;
  lv: number;
  next: number;
  max: number;
  members: Array<{ login: string; name: string; r: "lider" | "oficial" | "miembro"; on: boolean; where: string | null }>;
}
export interface MarketRow {
  id: number;
  s: string;
  sn: string;
  item: string;
  n: number;
  price: number;
  at: number;
}
export interface MarketView {
  list: MarketRow[];
  mine: Array<{ id: number; item: string; n: number; price: number; at: number; old: boolean }>;
  fee: number;
  max: number;
  days: number;
}
export interface TitleRow {
  id: string;
  name: string;
  how: string;
  have: boolean;
}

export interface RpgFood {
  id: string;
  name: string;
  emoji: string;
  heal: number;
  sta: number;
  n: number;
}
export interface PartyMember {
  login: string;
  name: string;
  hp: number;
  max: number;
  sp: number;
  smax: number;
  room: string | null;
  lv: number;
  cls: string | null;
}
export interface PartyView {
  lead: string;
  members: PartyMember[];
}
export interface TradeOffer {
  items: Record<string, number>;
  coins: number;
}
export interface TradeView {
  id: number;
  other: string;
  otherName: string;
  mine: TradeOffer;
  theirs: TradeOffer;
  okMe: boolean;
  okThem: boolean;
}
export interface RpgAsk {
  kind: "party" | "trade" | "friend" | "guild";
  from: string;
  name: string;
  at: number;
  /** Gremio: cuál */
  id?: string;
}
/** Vida y estamina (con la hora en que llegaron: entre mensajes se recuperan solas) */
export interface Vitals {
  hp: number;
  max: number;
  sp: number;
  smax: number;
  at: number;
}

/** Teclas de la barra rápida */
export const QB_KEYS = ["z", "x", "v", "n"];

/** «at»: el cuarto en el que estás (al entrar a cada uno se pide el estado al día) */
/** El mapa del tesoro: leer uno nuevo o ver el que está abierto (y abandonarlo) */
function TreasureMapBox({ me, send }: { me: MineMe; send: (m: Record<string, unknown>) => void }) {
  const [sure, setSure] = useState(false);
  const tm = me.tmap;
  if (!tm)
    return (
      <button type="button" className="iv-act" disabled={!(me.bag.mapa_tesoro > 0)} onClick={() => (play("open"), send({ t: "tm-read" }))}>
        Leer mapa
      </button>
    );
  return (
    <div className="rp-tmap">
      <b>📜 Mapa abierto</b>
      <small>Señala: {tm.hint}</small>
      <small>Ve ahí, busca dentro del círculo rojo de tu minimapa y cava (botón ⛏️ o tecla G). Te dirá si vas frío o caliente.</small>
      {sure ? (
        <button type="button" className="iv-act is-danger" onClick={() => (play("click"), send({ t: "tm-drop" }), setSure(false))}>
          ¿Seguro? Sí, tirar el mapa
        </button>
      ) : (
        <button type="button" className="iv-act is-alt" onClick={() => setSure(true)}>
          Abandonar este mapa
        </button>
      )}
    </div>
  );
}

/** Un lugar recién descubierto (para el letrero) */
export interface ExFound {
  id: string;
  coins: number;
  items: string[];
  /** Si con este se completó la zona: su nombre y el premio */
  zone?: string;
  bonus: number;
  n: number;
  of: number;
  at: number;
}

export function useRpg(send: (m: Record<string, unknown>) => void, at: string | null) {
  const [me, setMe] = useState<MineMe | null>(null);
  const [food, setFood] = useState<RpgFood[]>([]);
  const [vit, setVit] = useState<Vitals | null>(null);
  const [party, setParty] = useState<PartyView | null>(null);
  const [trade, setTrade] = useState<TradeView | null>(null);
  const [asks, setAsks] = useState<RpgAsk[]>([]);
  /** ¿Las tiendas están abiertas? (la app del streamer o el banco del club) */
  const [shopOpen, setShopOpen] = useState(false);
  const [titles, setTitles] = useState<{ cur: string | null; list: TitleRow[] } | null>(null);
  const [friends, setFriends] = useState<{ list: FriendRow[]; reqs: Array<{ login: string; name: string }> } | null>(null);
  const [guild, setGuild] = useState<{ g: GuildView | null; price: number } | null>(null);
  const [glist, setGlist] = useState<Array<{ id: string; name: string; tag: string; n: number; xp: number; lv: number }> | null>(null);
  const [gchat, setGchat] = useState<Array<{ fromName: string; text: string; at: number }>>([]);
  const [market, setMarket] = useState<MarketView | null>(null);
  const [season, setSeason] = useState<SeasonView | null>(null);
  const [tut, setTut] = useState<TutView | null>(null);
  const [ev, setEv] = useState<ClubEventView | null>(null);
  const [wb, setWb] = useState<WBView | null>(null);
  const [ref, setRef] = useState<RefView | null>(null);
  const [pets, setPets] = useState<{ cur: string | null; have: string[]; list: Array<{ id: string; name: string; price: number }> } | null>(null);
  /** Exploración: zonas que ya pisó y lugares descubiertos; el último que descubrió (para el letrero) */
  const [ex, setEx] = useState<{ zv: string[]; disc: string[] } | null>(null);
  const [found, setFound] = useState<ExFound | null>(null);
  useEffect(() => {
    const on = (m: Msg) => {
      switch (m.t) {
        case "ex":
          setEx({ zv: (m.zv as string[]) ?? [], disc: (m.disc as string[]) ?? [] });
          return;
        case "ex-found":
          play("win");
          setFound({ id: String(m.id), coins: Number(m.coins) || 0, items: (m.items as string[]) ?? [], zone: m.zone ? String(m.zone) : undefined, bonus: Number(m.bonus) || 0, n: Number(m.n) || 0, of: Number(m.of) || 0, at: Date.now() });
          return;
        case "tm-dig":
          avatarFx(String(m.login), "dig");
          return;
        case "tm-dug":
          avatarFx(String(m.login), "treasure");
          play("win");
          return;
        case "mn-me": {
          const v = m.me as MineMe;
          setMe(v);
          setFood((m.food as RpgFood[]) ?? []);
          setShopOpen(!!m.online);
          setVit({ hp: v.hp, max: v.max, sp: v.sp ?? 0, smax: v.smax ?? 100, at: Date.now() });
          return;
        }
        case "rp-st":
          setVit({ hp: Number(m.hp) || 0, max: Number(m.max) || 1, sp: Number(m.sp) || 0, smax: Number(m.smax) || 1, at: Date.now() });
          return;
        case "pt":
          setParty((m.party as PartyView | null) ?? null);
          return;
        case "titles":
          setTitles({ cur: (m.cur as string | null) ?? null, list: (m.list as TitleRow[]) ?? [] });
          return;
        case "fr":
          setFriends({ list: (m.list as FriendRow[]) ?? [], reqs: (m.reqs as Array<{ login: string; name: string }>) ?? [] });
          return;
        case "gd":
          setGuild({ g: (m.guild as GuildView | null) ?? null, price: Number(m.price) || 0 });
          return;
        case "gd-list":
          setGlist((m.list as typeof glist) ?? []);
          return;
        case "gd-msg":
          setGchat((l) => [...l, { fromName: String(m.fromName ?? ""), text: String(m.text ?? ""), at: Number(m.at) || Date.now() }].slice(-60));
          return;
        case "mk":
          setMarket(m as unknown as MarketView);
          return;
        case "ss":
          setSeason(m as unknown as SeasonView);
          return;
        case "wb": {
          const v = m.wb as Omit<WBView, "hitAt" | "deadAt"> | null;
          setWb((prev) => (v ? { ...v, hitAt: prev?.hitAt ?? 0, deadAt: v.dead ? prev?.deadAt ?? performance.now() : null } : null));
          return;
        }
        case "wb-hit":
          setWb((prev) => (prev ? { ...prev, hp: Number(m.hp) || 0, hitAt: performance.now() } : prev));
          return;
        case "club-ev":
          setEv((m.ev as ClubEventView | null) ?? null);
          return;
        case "tut":
          setTut(m as unknown as TutView);
          return;
        case "ref":
          setRef(m as unknown as RefView);
          return;
        case "pets":
          setPets({ cur: (m.cur as string | null) ?? null, have: (m.have as string[]) ?? [], list: (m.list as Array<{ id: string; name: string; price: number }>) ?? [] });
          return;
        case "fr-ask":
        case "gd-ask": {
          const kind = m.t === "fr-ask" ? "friend" : "guild";
          const from = String(m.from ?? "");
          play("msg");
          const name = m.t === "gd-ask" ? `${String(m.fromName ?? from)} (gremio ${String(m.name ?? "")} [${String(m.tag ?? "")}])` : String(m.name ?? from);
          setAsks((a) => [...a.filter((x) => !(x.kind === kind && x.from === from)), { kind, from, name, at: Date.now(), id: typeof m.id === "string" ? m.id : undefined }]);
          return;
        }
        case "tr":
          setTrade((m.trade as TradeView | null) ?? null);
          return;
        case "pt-invite":
        case "tr-ask": {
          const kind = m.t === "pt-invite" ? "party" : "trade";
          const from = String(m.from ?? "");
          play("msg");
          setAsks((a) => [...a.filter((x) => !(x.kind === kind && x.from === from)), { kind, from, name: String(m.name ?? from), at: Date.now() }]);
          return;
        }
      }
    };
    listeners.add(on);
    return () => void listeners.delete(on);
  }, []);
  // Al conectarse: cómo está el aventurero y su grupo
  const asked = useRef(false);
  useEffect(() => {
    if (!at) return;
    send({ t: "mn-state" });
    if (!asked.current) {
      send({ t: "pt-state" });
      send({ t: "wb-get" });
      send({ t: "tut-get" });
      send({ t: "ref-get" });
      send({ t: "ex-get" });
    }
    asked.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);
  // Si no llegó (se estaba reconectando), se vuelve a pedir
  useEffect(() => {
    if (!at || me) return;
    const id = window.setInterval(() => send({ t: "mn-state" }), 2500);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, !!me]);
  // Las peticiones viejas se van solas
  useEffect(() => {
    if (!asks.length) return;
    const id = window.setTimeout(() => setAsks((a) => a.filter((x) => Date.now() - x.at < 55_000)), 5000);
    return () => window.clearTimeout(id);
  }, [asks]);
  const answer = (a: RpgAsk, ok: boolean) => {
    play("click");
    if (a.kind === "friend") send({ t: "fr-answer", from: a.from, ok });
    else if (a.kind === "guild") send({ t: "gd-answer", id: a.id, ok });
    else send({ t: a.kind === "party" ? "pt-answer" : "tr-answer", from: a.from, ok });
    setAsks((l) => l.filter((x) => x !== a));
  };
  /** Usar lo de un lugar de la barra rápida */
  const useSlot = (k: number) => {
    const id = me?.qb?.[k];
    if (!id) return false;
    send({ t: "mn-eat", id });
    return true;
  };
  return { me, food, vit, party, trade, asks, answer, useSlot, shopOpen, titles, friends, guild, glist, gchat, market, pets, season, tut, ref, ev, wb, ex, found };
}
export type Rpg = ReturnType<typeof useRpg>;

/** Vida y estamina ahora (contando lo que se recuperó desde el último mensaje) */
export function useVitalsNow(v: Vitals | null, inFloor: boolean): Vitals | null {
  const [, tick] = useReducer((x: number) => x + 1, 0);
  const full = !v || (v.hp >= v.max && v.sp >= v.smax);
  useEffect(() => {
    if (full) return;
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [full]);
  if (!v) return null;
  const dt = Date.now() - v.at;
  return {
    ...v,
    hp: inFloor ? v.hp : Math.min(v.max, v.hp + Math.floor(dt / 3000)),
    sp: Math.min(v.smax, v.sp + Math.floor(dt / (inFloor ? 3000 : 1000))),
  };
}

// ════════════════════ piezas ════════════════════

/** Dibujo de un arma o pico en pixel art */
function WIcon({ name, size = 24 }: { name: string; size?: number }) {
  return <img className="mn-wico" src={artUrl(name)} width={size} height={size} alt="" draggable={false} />;
}

/** Barras de vida y estamina (en el marco del jugador) */
export function VitalBars({ v, compact }: { v: Vitals | null; compact?: boolean }) {
  if (!v) return null;
  const hp = Math.max(0, Math.min(100, (v.hp / Math.max(1, v.max)) * 100));
  const sp = Math.max(0, Math.min(100, (v.sp / Math.max(1, v.smax)) * 100));
  return (
    <span className={`rp-vit ${compact ? "is-compact" : ""}`}>
      <span className={`rp-bar is-hp ${hp < 30 ? "is-low" : ""}`} title={`Vida ${fmt(v.hp)} / ${fmt(v.max)}`}>
        <i style={{ width: `${hp}%` }} />
        {!compact && (
          <em>
            {fmt(v.hp)}/{fmt(v.max)}
          </em>
        )}
      </span>
      <span className={`rp-bar is-sp ${sp < 20 ? "is-low" : ""}`} title={`Estamina ${fmt(v.sp)} / ${fmt(v.smax)} (picar y trabajar la granja la gastan)`}>
        <i style={{ width: `${sp}%` }} />
        {!compact && (
          <em>
            {fmt(v.sp)}/{fmt(v.smax)}
          </em>
        )}
      </span>
    </span>
  );
}

/** Lo que cura / devuelve un consumible (texto corto) */
function effText(heal: number, sta: number): string {
  return [heal ? `+${heal} vida` : "", sta ? `+${sta} estamina` : ""].filter(Boolean).join(" · ");
}
/** Un consumible por id (de la mochila o del granero) */
function consumable(id: string, food: RpgFood[]): { emoji: string; name: string; heal: number; sta: number } | null {
  if (id.startsWith("farm:")) {
    const f = food.find((x) => x.id === id);
    return f ? { emoji: f.emoji, name: f.name, heal: f.heal, sta: f.sta } : null;
  }
  const it = ITEM_BY_ID[id];
  return it ? { emoji: it.emoji, name: it.name, heal: it.heal ?? 0, sta: it.sta ?? 0 } : null;
}
const haveOf = (id: string, me: MineMe, food: RpgFood[]) => (id.startsWith("farm:") ? food.find((x) => x.id === id)?.n ?? 0 : me.bag[id] ?? 0);

/** Barra rápida: 4 consumibles a la mano (teclas Z X V N) */
/**
 * Que una pieza del HUD no se encime con otras: si choca con alguna de «sel»
 * (las barras propias de cada lugar: la rockola, la granja, la mina…), se recorre
 * hacia arriba («y») o hacia la izquierda («x») lo justo para no taparla.
 */
type AvoidRule = [string, "up" | "left" | "down"];
/** Recorre «el» lo justo para no taparse con lo de las reglas (devuelve si se movió) */
function avoidOnce(el: HTMLElement, rules: AvoidRule[], gap: number): void {
  const root = el.closest(".ht") ?? document.body;
  el.style.translate = "";
  const r = el.getBoundingClientRect();
  if (!r.width) return;
  let up = 0;
  let left = 0;
  let down = 0;
  const others: Array<[DOMRect, string]> = [];
  for (const [sel, axis] of rules)
    for (const o of root.querySelectorAll<HTMLElement>(sel)) {
      if (o === el || el.contains(o) || o.contains(el)) continue;
      const q = o.getBoundingClientRect();
      if (q.width && q.height) others.push([q, axis]);
    }
  // Se repite: al recorrerse puede quedar encima de otra cosa (hasta que ya no choque)
  for (let it = 0; it < 6; it++) {
    const dy = down - up;
    const rl = r.left - left;
    const rr = r.right - left;
    const rt = r.top + dy;
    const rb = r.bottom + dy;
    let moved = false;
    for (const [q, axis] of others) {
      const hx = Math.min(rr, q.right) - Math.max(rl, q.left);
      const hy = Math.min(rb, q.bottom) - Math.max(rt, q.top);
      if (hx <= 0 || hy <= 0) continue;
      if (axis === "up") up += rb - q.top + gap;
      else if (axis === "left") left += rr - q.left + gap;
      else down += q.bottom - rt + gap;
      moved = true;
      break;
    }
    if (!moved) break;
  }
  if (up || left || down) el.style.translate = `${-left}px ${down - up}px`;
}
/**
 * Que una pieza del HUD no se encime con otras: si choca con alguna de las reglas
 * (las barras propias de cada lugar: la rockola, la granja, la mina…), se recorre
 * hacia arriba, a la izquierda o hacia abajo lo justo para no taparla.
 */
export function useAvoid(ref: RefObject<HTMLElement | null>, rules: AvoidRule[], gap = 8): void {
  const key = JSON.stringify(rules);
  useEffect(() => {
    const tick = () => ref.current && avoidOnce(ref.current, rules, gap);
    tick();
    const id = window.setInterval(tick, 400);
    window.addEventListener("resize", tick);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("resize", tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, key, gap]);
}
/**
 * Lo mismo para piezas de cada lugar (la granja, la mina, la voz): una sola revisión
 * para todo el HUD. Cada regla: qué se mueve, de qué se aparta y hacia dónde.
 */
const HUD_GUARD: Array<[string, AvoidRule[]]> = [
  // El cuadro de la mina o de la granja, debajo del marco del jugador
  [".mn-hud", [[".hud-me", "down"]]],
  // Las columnas de botones de la derecha, debajo del mapa y las misiones
  [".fm2-dock, .mn-actions:not(.is-wild)", [[".hud-tr", "down"]]],
  // El jefe de mundo, sin tapar el marco del jugador
  [".rp-wb", [[".hud-me, .hud-tr", "down"]]],
  // La voz, sin taparse con el marco ni con lo de la derecha
  [".vc-dock", [[".hud-tr, .hud-me", "down"]]],
];
export function useHudGuard(): void {
  useEffect(() => {
    const tick = () => {
      const root = document.querySelector<HTMLElement>(".ht");
      if (!root) return;
      for (const [sel, rules] of HUD_GUARD) for (const el of root.querySelectorAll<HTMLElement>(sel)) avoidOnce(el, rules, 6);
    };
    tick();
    const id = window.setInterval(tick, 400);
    window.addEventListener("resize", tick);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("resize", tick);
    };
  }, []);
}
/** Barras propias de cada lugar que van abajo al centro (la barra rápida se sube encima de ellas) */
const BOTTOM_BARS = ".ky-bar, .kl-hud, .fm2-hot, .fm-bar, .cas-quick, .cas-panel, .mn-ask, .mn-actions, .hud-dig, .ar-stick, .rp-wb";
/** Columnas de botones de cada lugar a la derecha (el tutorial se hace a un lado) */
const RIGHT_COLS = ".mn-actions, .fm2-dock, .hud-dig";
/** En el celular: la columna de botones de abajo a la derecha (menú, gestos, chat y acciones del lugar) */
const PHONE_COL = ".hud-mb, .hud-act, .hud-more, .hud-badge, .mn-act, .hud-dig";
/** Cuadros de cada lugar arriba a la izquierda (la granja, la mina): el tutorial se baja */
const TOP_BOXES = ".mn-hud, .fm2-info";

export function QuickBar({ rpg, send, onOpen, phone }: { rpg: Rpg; send: (m: Record<string, unknown>) => void; onOpen: () => void; phone: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useAvoid(box, phone ? [[BOTTOM_BARS, "up"], [PHONE_COL, "up"]] : [[BOTTOM_BARS, "up"]]);
  const me = rpg.me;
  if (!me) return null;
  const qb = me.qb ?? [];
  const slots = (
    <>
      {Array.from({ length: QB_SLOTS }, (_, k) => {
        const id = qb[k];
        const c = id ? consumable(id, rpg.food) : null;
        const n = id ? haveOf(id, me, rpg.food) : 0;
        return (
          <button
            key={k}
            type="button"
            className={`rp-qb__s ${!c ? "is-empty" : ""} ${c && n <= 0 ? "is-out" : ""}`}
            onClick={() => (c && n > 0 ? (play("click"), send({ t: "mn-eat", id })) : onOpen())}
            title={c ? `${c.name} (${effText(c.heal, c.sta)}) · tecla ${QB_KEYS[k].toUpperCase()}` : "Vacío: pon algo desde el inventario (I)"}
          >
            <span className="rp-qb__i">{c ? c.emoji : "+"}</span>
            {c && <b className="rp-qb__n">{n}</b>}
            {!phone && <kbd>{QB_KEYS[k].toUpperCase()}</kbd>}
          </button>
        );
      })}
    </>
  );
  if (phone)
    return (
      <div ref={box} className={`rp-qb is-phone ${open ? "is-open" : ""}`} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="rp-qb__tog" onClick={() => setOpen((v) => !v)} aria-label="Consumibles" aria-expanded={open}>
          🧪
        </button>
        {open && slots}
      </div>
    );
  return (
    <div ref={box} className="rp-qb" role="toolbar" aria-label="Barra rápida" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      {slots}
    </div>
  );
}

/** Peticiones de grupo e intercambio que te llegaron */
export function AskCards({ rpg }: { rpg: Rpg }) {
  if (!rpg.asks.length) return null;
  return (
    <div className="rp-asks" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      {rpg.asks.map((a) => (
        <div key={`${a.kind}:${a.from}`} className="rp-ask" role="dialog">
          <span className="rp-ask__i">{a.kind === "party" ? "👥" : a.kind === "guild" ? "🏰" : "🤝"}</span>
          <span className="rp-ask__t">
            <b>{a.name}</b> {a.kind === "party" ? "te invita a su grupo" : a.kind === "trade" ? "quiere intercambiar contigo" : a.kind === "friend" ? "quiere ser tu amigo" : "te invita a su gremio"}
          </span>
          <button type="button" className="cas-btn is-main" onClick={() => rpg.answer(a, true)}>
            Aceptar
          </button>
          <button type="button" className="cas-btn" onClick={() => rpg.answer(a, false)}>
            No
          </button>
        </div>
      ))}
    </div>
  );
}

/** Dónde está alguien del grupo (en palabras) */
function placeOf(room: string | null): string {
  if (!room) return "Desconectado";
  if (isMineFloor(room)) return `Mina · piso ${floorOf(room)}`;
  if (isMine(room)) return "Mina";
  if (isFarm(room)) return "Granja";
  return "En el club";
}

/** Marcos del grupo (debajo del tuyo) */
export function PartyFrames({ rpg, me, send }: { rpg: Rpg; me: string; send: (m: Record<string, unknown>) => void }) {
  const p = rpg.party;
  if (!p) return null;
  const lead = p.lead === me;
  return (
    <div className="rp-party" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <div className="rp-party__head">
        <b>Grupo</b>
        <small>
          {p.members.length}/4 · +50% exp. de combate en el mismo piso
        </small>
        <button type="button" onClick={() => (play("click"), send({ t: "pt-leave" }))} title="Salir del grupo">
          Salir
        </button>
      </div>
      {p.members
        .filter((m) => m.login !== me)
        .map((m) => {
          const cls = m.cls ? CLASS_BY_ID[m.cls as keyof typeof CLASS_BY_ID] : null;
          return (
            <div key={m.login} className={`rp-pm ${m.room ? "" : "is-off"}`}>
              <span className="rp-pm__name">
                {p.lead === m.login && <i title="Líder">👑</i>}
                {cls ? <i title={cls.name}>{cls.icon}</i> : null}
                <b>{m.name}</b>
                <em>Nv {m.lv}</em>
              </span>
              <VitalBars v={{ hp: m.hp, max: m.max, sp: m.sp, smax: m.smax, at: Date.now() }} compact />
              <small className="rp-pm__where">{placeOf(m.room)}</small>
              {lead && (
                <span className="rp-pm__acts">
                  <button type="button" onClick={() => send({ t: "pt-lead", to: m.login })} title="Hacerlo líder">
                    👑
                  </button>
                  <button type="button" onClick={() => send({ t: "pt-kick", to: m.login })} title="Sacar del grupo">
                    ✕
                  </button>
                </span>
              )}
            </div>
          );
        })}
    </div>
  );
}

// ════════════════════ rareza (borde de la casilla) ════════════════════

const RARE: Array<{ max: number; id: string; label: string }> = [
  { max: 15, id: "common", label: "Común" },
  { max: 60, id: "uncommon", label: "Poco común" },
  { max: 200, id: "rare", label: "Raro" },
  { max: 800, id: "epic", label: "Épico" },
  { max: Infinity, id: "legend", label: "Legendario" },
];
const rareOf = (price: number) => RARE.find((r) => price <= r.max) ?? RARE[0];

const KIND_LABEL: Record<MineItemKind, string> = { ore: "Mineral", bar: "Barra", gem: "Gema", geode: "Geoda", mineral: "Colección", loot: "Botín", food: "Consumible", misc: "Otro" };

type InvTab = "all" | "use" | "mat" | "loot" | "gear" | "barn" | "fish" | "craft" | "shop";
const INV_TABS: Array<{ id: InvTab; icon: string; label: string }> = [
  { id: "all", icon: "🎒", label: "Todo" },
  { id: "use", icon: "🧪", label: "Consumibles" },
  { id: "mat", icon: "⛏️", label: "Materiales" },
  { id: "loot", icon: "💀", label: "Botín" },
  { id: "gear", icon: "⚔️", label: "Equipo" },
  { id: "barn", icon: "🌾", label: "Granero" },
  { id: "fish", icon: "🐟", label: "Cubeta" },
  { id: "craft", icon: "🔨", label: "Taller" },
  { id: "shop", icon: "🛒", label: "Boticario" },
];
const tabOf = (k: MineItemKind): InvTab => (k === "food" ? "use" : k === "loot" || k === "misc" ? "loot" : "mat");
const KIND_ORDER: MineItemKind[] = ["food", "ore", "bar", "gem", "geode", "mineral", "loot", "misc"];

/** Algo del equipo (armas, armaduras, botas y anillos) */
interface GearPiece {
  id: string;
  slot: "weapon" | "armor" | "boots" | "ring";
  name: string;
  icon: ReactNode;
  desc: string;
  value: number;
  ok: boolean;
  why?: string;
  on: boolean;
  /** Rareza (0 común … 4 legendaria) */
  q: number;
}
function gearOf(me: MineMe): GearPiece[] {
  const out: GearPiece[] = [];
  for (const id of me.weapons) {
    const w = WEAPON_BY_ID[id];
    if (!w) continue;
    const lv = me.wlv?.[id] ?? 0;
    const ok = canWield(me.cls, w.type);
    out.push({ id, slot: "weapon", name: `${w.name}${lv ? ` +${lv}` : ""}`, icon: <WIcon name={`wp_${id}`} size={36} />, desc: `Daño ${w.min}–${w.max} · crítico ${Math.round(w.crit * 100)}%${w.magic ? " · mágica" : ""}`, value: w.price, ok, why: ok ? undefined : "Es de otra clase", on: me.weapon === id, q: me.q?.[id] ?? 0 });
  }
  for (const id of me.armors ?? []) {
    const a = ARMOR_BY_ID[id];
    if (!a) continue;
    const ok = canWear(me.cls, a);
    out.push({ id, slot: "armor", name: a.name, icon: <span className="rp-emo">{a.emoji}</span>, desc: a.desc, value: a.price, ok, why: ok ? undefined : "Tu clase no puede usarla", on: me.armor === id, q: me.q?.[id] ?? 0 });
  }
  for (const id of me.gear) {
    const g = GEAR_BY_ID[id];
    if (!g) continue;
    out.push({ id, slot: g.slot, name: g.name, icon: <span className="rp-emo">{g.emoji}</span>, desc: g.desc, value: g.price || 20000, ok: true, on: me.boots === id || me.rings.includes(id), q: me.q?.[id] ?? 0 });
  }
  return out;
}

// ════════════════════ comparar equipo ════════════════════

interface StatLine {
  label: string;
  v: number;
  /** Cómo se escribe */
  f: (n: number) => string;
  /** ¿Más es mejor? (la espera entre golpes: menos es mejor) */
  up: boolean;
}
const pct = (n: number) => `${Math.round(n * 100)}%`;
const num = (n: number) => `${Math.round(n * 10) / 10}`;
const ms = (n: number) => `${(n / 1000).toFixed(2)} s`;

/** Los números de una pieza (con la forja, en las armas) */
function statsOf(slot: GearPiece["slot"], id: string | null, me: MineMe): StatLine[] {
  if (!id) return [];
  const base = baseStats(slot, id, me);
  // La gema engarzada suma aparte
  const g = GEM_FX[me.gem?.[id] ?? ""];
  if (g) {
    if (g.atk) base.push({ label: "Daño (gema)", v: g.atk, f: pct, up: true });
    if (g.mag) base.push({ label: "Magia (gema)", v: g.mag, f: pct, up: true });
    if (g.def) base.push({ label: "Defensa (gema)", v: g.def, f: num, up: true });
    if (g.hp) base.push({ label: "Vida (gema)", v: g.hp, f: num, up: true });
    if (g.crit) base.push({ label: "Crítico (gema)", v: g.crit, f: pct, up: true });
    if (g.luck) base.push({ label: "Suerte (gema)", v: g.luck, f: pct, up: true });
  }
  return base;
}
function baseStats(slot: GearPiece["slot"], id: string, me: MineMe): StatLine[] {
  const qm = QUALITY[me.q?.[id] ?? 0]?.mult ?? 1;
  if (slot === "weapon") {
    const w = WEAPON_BY_ID[id];
    if (!w) return [];
    const fm = (1 + 0.12 * (me.wlv?.[id] ?? 0)) * qm;
    const min = Math.round(w.min * fm);
    const max = Math.round(w.max * fm);
    return [
      { label: "Daño mínimo", v: min, f: num, up: true },
      { label: "Daño máximo", v: max, f: num, up: true },
      { label: "Daño por segundo", v: ((min + max) / 2) * (1000 / w.speed), f: num, up: true },
      { label: "Entre golpes", v: w.speed, f: ms, up: false },
      { label: "Crítico", v: w.crit * qm, f: pct, up: true },
      { label: "Empuje", v: w.kb, f: num, up: true },
    ];
  }
  if (slot === "armor") {
    const a = ARMOR_BY_ID[id];
    if (!a) return [];
    return [
      { label: "Defensa", v: Math.round(a.def * qm * 10) / 10, f: num, up: true },
      { label: "Vida", v: Math.round(a.hp * qm), f: num, up: true },
      { label: "Daño mágico", v: (a.mag ?? 0) * qm, f: pct, up: true },
      { label: "Crítico", v: (a.crit ?? 0) * qm, f: pct, up: true },
      { label: "Velocidad", v: a.spd ?? 0, f: pct, up: true },
      { label: "Esquivar", v: a.dodge ?? 0, f: pct, up: true },
    ];
  }
  const g = GEAR_BY_ID[id];
  if (!g) return [];
  return [
    { label: "Defensa", v: Math.round((g.def ?? 0) * qm * 10) / 10, f: num, up: true },
    { label: "Vida", v: Math.round((g.hp ?? 0) * qm), f: num, up: true },
    { label: "Daño", v: (g.atk ?? 0) * qm, f: pct, up: true },
    { label: "Suerte", v: (g.luck ?? 0) * qm, f: pct, up: true },
    { label: "Vida por monstruo", v: Math.round((g.vamp ?? 0) * qm * 10) / 10, f: num, up: true },
  ];
}

/** Con qué se compara: lo que tienes puesto en ese lugar (en anillos, el lugar vacío o el más flojo) */
function equippedFor(slot: GearPiece["slot"], me: MineMe, id: string): string | null {
  if (slot === "weapon") return me.weapon;
  if (slot === "armor") return me.armor;
  if (slot === "boots") return me.boots;
  if (me.rings.includes(id)) return id;
  if (!me.rings[0] || !me.rings[1]) return null;
  const score = (r: string) => statsOf("ring", r, me).reduce((t, l) => t + l.v * (l.f === pct ? 100 : 1), 0);
  return score(me.rings[0]) <= score(me.rings[1]) ? me.rings[0] : me.rings[1];
}

/** Tabla: lo nuevo contra lo que traes puesto */
export function GearCompare({ slot, id, me }: { slot: GearPiece["slot"]; id: string; me: MineMe }) {
  const curId = equippedFor(slot, me, id);
  const nu = statsOf(slot, id, me);
  const old = statsOf(slot, curId, me);
  const same = curId === id;
  const curName = curId ? (slot === "weapon" ? WEAPON_BY_ID[curId]?.name : slot === "armor" ? ARMOR_BY_ID[curId]?.name : GEAR_BY_ID[curId]?.name) : null;
  let better = 0;
  let worse = 0;
  const labels = [...nu.map((l) => l.label), ...old.filter((l) => !nu.some((n) => n.label === l.label)).map((l) => l.label)];
  const rows = labels
    .map((lab) => {
      const l = nu.find((x) => x.label === lab) ?? { ...old.find((x) => x.label === lab)!, v: 0 };
      const o = old.find((x) => x.label === lab)?.v ?? 0;
      if (!l.v && !o) return null;
      const d = l.v - o;
      const good = same || Math.abs(d) < 1e-9 ? 0 : (d > 0) === l.up ? 1 : -1;
      if (good > 0) better++;
      if (good < 0) worse++;
      return (
        <tr key={l.label} className={good > 0 ? "is-up" : good < 0 ? "is-down" : ""}>
          <th>{l.label}</th>
          <td>{l.f(l.v)}</td>
          {!same && <td className="rp-cmp__d">{Math.abs(d) < 1e-9 ? "=" : `${good > 0 ? "▲" : "▼"} ${d > 0 ? "+" : "−"}${l.f(Math.abs(d))}`}</td>}
        </tr>
      );
    })
    .filter(Boolean);
  const w = slot === "weapon" ? WEAPON_BY_ID[id] : null;
  return (
    <div className="rp-cmp">
      <small className="rp-cmp__type" style={{ color: QUALITY[me.q?.[id] ?? 0]?.col }}>
        <b>{QUALITY[me.q?.[id] ?? 0]?.name}</b>
        {me.gem?.[id] ? ` · gema: ${ITEM_BY_ID[me.gem[id]]?.name ?? ""}` : ""}
      </small>
      {w && (
        <small className="rp-cmp__type">
          {WEAPON_TYPES[w.type]?.name ?? w.type}
          {w.magic ? " · mágica (usa inteligencia)" : ""}
          {me.wlv?.[id] ? ` · forja +${me.wlv[id]}` : ""}
        </small>
      )}
      <table>
        <tbody>{rows}</tbody>
      </table>
      <small className={`rp-cmp__sum ${same ? "" : better > worse ? "is-up" : worse > better ? "is-down" : ""}`}>
        {same
          ? "Es lo que traes puesto"
          : !curName
            ? "Ese lugar está vacío: todo suma"
            : better && !worse
              ? `Mejor en todo que tu ${curName.toLowerCase()}`
              : worse && !better
                ? `Peor en todo que tu ${curName.toLowerCase()}`
                : `Contra tu ${curName.toLowerCase()}: ${better} mejor${better === 1 ? "" : "es"}, ${worse} peor${worse === 1 ? "" : "es"}`}
      </small>
    </div>
  );
}

/** Cartelito que sigue al ratón con la comparación */
function useGearTip(me: MineMe | null) {
  const [tip, setTip] = useState<{ g: GearPiece; x: number; y: number } | null>(null);
  const hover = (g: GearPiece) => ({
    onMouseEnter: (e: RME) => setTip({ g, x: e.clientX, y: e.clientY }),
    onMouseMove: (e: RME) => setTip({ g, x: e.clientX, y: e.clientY }),
    onMouseLeave: () => setTip(null),
  });
  const node =
    tip && me ? createPortal(
      <div className="rp-tip" style={{ left: Math.min(tip.x + 16, window.innerWidth - 270), top: Math.min(tip.y + 14, window.innerHeight - 260) }}>
        <b className="rp-tip__name" style={{ color: QUALITY[tip.g.q]?.id === "common" ? undefined : QUALITY[tip.g.q]?.col }}>
          {tip.g.name}
        </b>
        {tip.g.why && <small className="rp-warn">{tip.g.why}</small>}
        <GearCompare slot={tip.g.slot} id={tip.g.id} me={me} />
      </div>,
      document.body,
    ) : null;
  return { hover, node, hide: () => setTip(null) };
}

// ════════════════════ inventario (I) ════════════════════

export function RpgInventory({
  rpg,
  send,
  cur,
  balance,
  online,
  fish,
  onSheet,
}: {
  rpg: Rpg;
  send: (m: Record<string, unknown>) => void;
  cur: string;
  balance: number | null;
  online: boolean;
  fish: Caught[] | null;
  onSheet: () => void;
}) {
  const me = rpg.me;
  const [tab, setTab] = useState<InvTab>("all");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  useEffect(() => setSure(false), [sel]);
  const tipHook = useGearTip(me);
  const bag = useMemo(
    () =>
      Object.entries(me?.bag ?? {})
        .filter(([id, n]) => ITEM_BY_ID[id] && n > 0)
        .sort(([a], [b]) => KIND_ORDER.indexOf(ITEM_BY_ID[a].kind) - KIND_ORDER.indexOf(ITEM_BY_ID[b].kind) || ITEM_BY_ID[b].price - ITEM_BY_ID[a].price),
    [me?.bag],
  );
  if (!me) return <p className="iv-info__hint">Cargando tu mochila…</p>;
  const needle = q.trim().toLowerCase();
  const gear = gearOf(me);
  const list = bag.filter(([id]) => (tab === "all" || tabOf(ITEM_BY_ID[id].kind) === tab) && (!needle || ITEM_BY_ID[id].name.toLowerCase().includes(needle)));
  const count = (t: InvTab) => (t === "all" ? bag.length : t === "gear" ? gear.length : t === "barn" ? rpg.food.length : t === "fish" ? fish?.length ?? 0 : t === "shop" || t === "craft" ? 0 : bag.filter(([id]) => tabOf(ITEM_BY_ID[id].kind) === t).length);
  const used = bag.length;
  const slots = me.bagSlots || BAG_SLOTS[0];
  const qbSet = (k: number, id: string | null) => (play("click"), send({ t: "mn-qb", slot: k, id }));
  const gtip = tipHook;

  /** Botones de la barra rápida para un consumible */
  const qbRow = (id: string) => (
    <div className="rp-qbset">
      <small>Barra rápida:</small>
      {Array.from({ length: QB_SLOTS }, (_, k) => (
        <button key={k} type="button" className={me.qb?.[k] === id ? "is-on" : ""} onClick={() => qbSet(k, me.qb?.[k] === id ? null : id)} title={me.qb?.[k] === id ? "Quitar de la barra" : `Poner en el lugar ${QB_KEYS[k].toUpperCase()}`}>
          {QB_KEYS[k].toUpperCase()}
        </button>
      ))}
    </div>
  );

  let grid: ReactNode;
  let info: ReactNode = null;
  if (tab === "gear") {
    const cg = gear.find((g) => `${g.slot}:${g.id}` === sel) ?? null;
    grid = (
      <div className="iv-grid" role="grid" aria-label="Equipo">
        {gear.map((g) => (
          <button key={`${g.slot}:${g.id}`} type="button" className={`iv-slot is-${QUALITY[g.q].id} ${sel === `${g.slot}:${g.id}` ? "is-sel" : ""} ${g.ok ? "" : "is-used"}`} onClick={() => setSel(`${g.slot}:${g.id}`)} {...gtip.hover(g)}>
            {g.icon}
            {g.on && <i className="iv-slot__tag is-on">Puesto</i>}
          </button>
        ))}
        {Array.from({ length: Math.max(0, 16 - gear.length) }, (_, k) => (
          <div key={`e${k}`} className="iv-slot is-empty" aria-hidden />
        ))}
      </div>
    );
    if (cg) {
      const ringSlot = cg.slot === "ring" ? (me.rings[0] === cg.id ? 0 : me.rings[1] === cg.id ? 1 : !me.rings[0] ? 0 : !me.rings[1] ? 1 : 0) : 0;
      info = (
        <>
          <div className={`iv-info__pic is-${QUALITY[cg.q].id}`}>{cg.icon}</div>
          <b className="iv-info__name">{cg.name}</b>
          <span className={`iv-rar is-${QUALITY[cg.q].id}`}>
            {{ weapon: "Arma", armor: "Armadura", boots: "Botas", ring: "Anillo" }[cg.slot]} {QUALITY[cg.q].name.toLowerCase()}
          </span>
          {cg.slot !== "weapon" && <p className="rp-desc">{cg.desc}</p>}
          {cg.why && <p className="rp-warn">{cg.why}</p>}
          <GearCompare slot={cg.slot} id={cg.id} me={me} />
          <div className="rp-sock">
            <small>
              Gema engarzada: <b>{me.gem?.[cg.id] ? `${ITEM_BY_ID[me.gem[cg.id]]?.emoji} ${ITEM_BY_ID[me.gem[cg.id]]?.name}` : "ninguna"}</b>
            </small>
            <div className="rp-sock__list">
              {Object.keys(GEM_FX)
                .filter((gid) => (me.bag[gid] ?? 0) > 0)
                .map((gid) => (
                  <button key={gid} type="button" title={`${ITEM_BY_ID[gid]?.name}: ${gemText(gid)} (tienes ${me.bag[gid]})`} onClick={() => (play("place"), send({ t: "mn-gem", id: cg.id, gem: gid }))}>
                    {ITEM_BY_ID[gid]?.emoji}
                  </button>
                ))}
              {me.gem?.[cg.id] && (
                <button type="button" className="is-off" title="Quitar la gema (regresa a tu mochila)" onClick={() => send({ t: "mn-gem", id: cg.id, gem: null })}>
                  ✕
                </button>
              )}
            </div>
            {!Object.keys(GEM_FX).some((gid) => (me.bag[gid] ?? 0) > 0) && <small className="rp-desc">Las gemas salen de las geodas y las rocas: engarza una para darle más poder.</small>}
          </div>
          {UPQ_COST[cg.q] ? (
            (() => {
              const cost = UPQ_COST[cg.q];
              const ok = Object.entries(cost.need).every(([k, n]) => (me.bag[k] ?? 0) >= n);
              return (
                <div className="rp-upq">
                  <small>
                    Mejorar a <b className={`iv-rar is-${QUALITY[cg.q + 1].id}`}>{QUALITY[cg.q + 1].name.toLowerCase()}</b> (sus estadísticas suben)
                  </small>
                  <small className="rp-craft__need">
                    {Object.entries(cost.need).map(([k, n]) => {
                      const h = me.bag[k] ?? 0;
                      return (
                        <span key={k} className={h >= n ? "is-have" : "is-miss"} title={ITEM_BY_ID[k]?.name}>
                          {ITEM_BY_ID[k]?.emoji} {ITEM_BY_ID[k]?.name} {Math.min(h, n)}/{n}
                        </span>
                      );
                    })}
                    <span className="is-have">{cost.coins.toLocaleString("es-MX")} Rupias</span>
                  </small>
                  <button type="button" className="iv-act" disabled={!ok} onClick={() => (play("place"), send({ t: "mn-upq", id: cg.id }))} title={ok ? "Mejorar la rareza" : "Te falta botín de las tierras salvajes"}>
                    Mejorar rareza
                  </button>
                </div>
              );
            })()
          ) : (
            <small className="rp-desc">Rareza máxima.</small>
          )}
          {cg.on ? (
            cg.slot !== "weapon" && (
              <button type="button" className="iv-act" onClick={() => send({ t: "mn-equip", slot: cg.slot === "ring" ? `ring${ringSlot}` : cg.slot, id: null })}>
                Quitar
              </button>
            )
          ) : (
            <button type="button" className="iv-act" disabled={!cg.ok} onClick={() => (play("dress"), send({ t: "mn-equip", slot: cg.slot === "ring" ? `ring${ringSlot}` : cg.slot, id: cg.id }))}>
              Equipar
            </button>
          )}
          <button type="button" className="iv-act is-alt" onClick={onSheet}>
            Ver en la ficha (C)
          </button>
        </>
      );
    }
  } else if (tab === "barn") {
    const cf = rpg.food.find((f) => f.id === sel) ?? null;
    grid = (
      <div className="iv-grid" role="grid" aria-label="Granero">
        {rpg.food.map((f) => (
          <button key={f.id} type="button" className={`iv-slot is-common ${sel === f.id ? "is-sel" : ""}`} onClick={() => setSel(f.id)} onDoubleClick={() => send({ t: "mn-eat", id: f.id })} title={f.name}>
            <span className="rp-emo">{f.emoji}</span>
            {f.n > 1 && <b className="iv-slot__n">{f.n}</b>}
          </button>
        ))}
        {Array.from({ length: Math.max(0, 16 - rpg.food.length) }, (_, k) => (
          <div key={`e${k}`} className="iv-slot is-empty" aria-hidden />
        ))}
      </div>
    );
    if (cf)
      info = (
        <>
          <div className="iv-info__pic is-common">
            <span className="rp-emo is-big">{cf.emoji}</span>
          </div>
          <b className="iv-info__name">{cf.name}</b>
          <span className="iv-rar">De tu granero · tienes {cf.n}</span>
          <p className="rp-desc">{effText(cf.heal, cf.sta)}</p>
          <button type="button" className="iv-act" onClick={() => send({ t: "mn-eat", id: cf.id })}>
            Comer
          </button>
          {qbRow(cf.id)}
        </>
      );
    else if (!rpg.food.length) info = <p className="iv-info__hint">Lo que cosechas y produces en tu granja se guarda en el granero. Lo que se puede comer aparece aquí.</p>;
  } else if (tab === "fish") {
    const fl = fish ?? [];
    grid = (
      <div className="iv-grid" role="grid" aria-label="Cubeta">
        {fl.map((f) => (
          <div key={f.n} className="iv-slot is-common" title={`${SPECIES_BY_ID[f.sp]?.name ?? f.sp} · ${f.cm} cm`} style={{ borderColor: RARITY_INFO[SPECIES_BY_ID[f.sp]?.rarity ?? "comun"]?.color }}>
            <FishIcon sp={f.sp} size={1} />
          </div>
        ))}
        {Array.from({ length: Math.max(0, 16 - fl.length) }, (_, k) => (
          <div key={`e${k}`} className="iv-slot is-empty" aria-hidden />
        ))}
      </div>
    );
    info = <p className="iv-info__hint">{fish ? "Tus peces se quedan en la cubeta: véndelos en la pescadería del muelle." : "Visita el muelle para ver tu cubeta."}</p>;
  } else if (tab === "craft") {
    const haveOf2 = (k: string) => (k.startsWith("granero:") ? me.barnHave?.[k.slice(8)] ?? 0 : me.bag[k] ?? 0);
    const nameOf = (k: string) => {
      if (k.startsWith("granero:")) {
        const t = thingOf(k.slice(8));
        return { emoji: t?.emoji ?? "🌾", name: t?.name ?? k.slice(8), barn: true };
      }
      return { emoji: ITEM_BY_ID[k]?.emoji ?? "?", name: ITEM_BY_ID[k]?.name ?? k, barn: false };
    };
    const GROUP = { pocion: "Pociones", comida: "Comida", gema: "Gemas", equipo: "Equipo salvaje" } as const;
    const gearOf = (id: string) => {
      const g = GEAR_BY_ID[id];
      return g ? { emoji: g.emoji, name: g.name, desc: g.desc, q: me.gear.includes(id) ? me.q?.[id] ?? 0 : -1 } : null;
    };
    grid = (
      <div className="rp-shop">
        {(["equipo", "pocion", "comida", "gema"] as const).map((gr) => (
          <div key={gr} className="rp-craft__g">
            <h4 className="mn-h">{GROUP[gr]}</h4>
            {RECIPES.filter((r) => r.group === gr).map((r) => {
              const eq = gr === "equipo" ? gearOf(r.out) : null;
              const out = eq ?? ITEM_BY_ID[r.out];
              const ok = Object.entries(r.need).every(([k, n]) => haveOf2(k) >= n);
              return (
                <div key={r.id} className={`rp-shop__row rp-craft ${ok ? "is-ok" : ""}`}>
                  <span className="rp-emo">{out?.emoji}</span>
                  <span className="rp-shop__t">
                    <b>
                      {r.n > 1 ? `${r.n}× ` : ""}
                      {out?.name}
                      {eq && eq.q >= 0 ? <small className="rp-craft__q" style={{ color: QUALITY[eq.q].col }}> · tienes: {QUALITY[eq.q].name.toLowerCase()}</small> : null}
                    </b>
                    {eq && <small className="rp-desc">{eq.desc}</small>}
                    <small className="rp-craft__need">
                      {Object.entries(r.need).map(([k, n]) => {
                        const d = nameOf(k);
                        const h = haveOf2(k);
                        return (
                          <span key={k} className={h >= n ? "is-have" : "is-miss"} title={d.barn ? `${d.name} (de tu granero)` : d.name}>
                            {d.emoji} {d.name} {Math.min(h, n)}/{n}
                          </span>
                        );
                      })}
                    </small>
                  </span>
                  <button type="button" className="cas-btn is-main" disabled={!ok} onClick={() => (play("place"), send({ t: "mn-craft", id: r.id }))}>
                    Hacer
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    );
    info = <p className="iv-info__hint">El taller junta lo que sacas de la mina y de las tierras salvajes con lo que produce tu granja. El equipo salvaje sale con rareza al azar (si ya lo tienes y sale mejor, sube). Lo del granero se toma de cualquier calidad (primero lo de menor calidad).</p>;
  } else if (tab === "shop") {
    grid = (
      <div className="rp-shop">
        {GUILD_FOOD.map((f) => {
          const it = ITEM_BY_ID[f.id];
          if (!it) return null;
          return (
            <div key={f.id} className="rp-shop__row">
              <span className="rp-emo">{it.emoji}</span>
              <span className="rp-shop__t">
                <b>{it.name}</b>
                <small>
                  {effText(it.heal ?? 0, it.sta ?? 0)} · traes {me.bag[f.id] ?? 0}
                </small>
              </span>
              <button type="button" className="cas-btn is-main" disabled={!online || (balance !== null && balance < f.price)} onClick={() => (play("click"), send({ t: "mn-buy", item: `food:${f.id}` }))}>
                {fmt(f.price)} {cur}
              </button>
            </div>
          );
        })}
        {!online && <p className="cas-help">El boticario abre cuando el streamer tiene la app abierta.</p>}
      </div>
    );
    info = <p className="iv-info__hint">El boticario viaja contigo: compra comida y pociones donde estés. Lo que compras llega a tu mochila.</p>;
  } else {
    const cur2 = sel && ITEM_BY_ID[sel] && me.bag[sel] ? ITEM_BY_ID[sel] : null;
    const cells = Math.max(slots, Math.ceil(list.length / 8) * 8);
    grid = (
      <div className="iv-grid" role="grid" aria-label="Objetos">
        {Array.from({ length: tab === "all" ? cells : Math.max(16, Math.ceil(list.length / 8) * 8) }, (_, k) => {
          const e = list[k];
          if (!e) return <div key={`e${k}`} className={`iv-slot is-empty ${tab === "all" && k >= slots ? "is-locked" : ""}`} aria-hidden />;
          const [id, n] = e;
          const it = ITEM_BY_ID[id];
          return (
            <button key={id} type="button" className={`iv-slot is-${rareOf(it.price).id} ${sel === id ? "is-sel" : ""}`} onClick={() => setSel(sel === id ? null : id)} onDoubleClick={() => it.kind === "food" && send({ t: "mn-eat", id })} title={it.name} aria-label={`${it.name}: ${n}`}>
              <span className="rp-emo">{it.emoji}</span>
              {n > 1 && <b className="iv-slot__n">{n}</b>}
              {me.qb?.includes(id) && <i className="iv-slot__key">{QB_KEYS[me.qb.indexOf(id)].toUpperCase()}</i>}
            </button>
          );
        })}
      </div>
    );
    if (cur2) {
      const n = me.bag[cur2.id] ?? 0;
      const rr = rareOf(cur2.price);
      info = (
        <>
          <div className={`iv-info__pic is-${rr.id}`}>
            <span className="rp-emo is-big">{cur2.emoji}</span>
          </div>
          <b className="iv-info__name">{cur2.name}</b>
          <span className={`iv-rar is-${rr.id}`}>{rr.label}</span>
          {cur2.desc && <p className="rp-desc">{cur2.desc}</p>}
          <dl className="iv-stats">
            <dt>Tipo</dt>
            <dd>{KIND_LABEL[cur2.kind]}</dd>
            <dt>Tienes</dt>
            <dd>{n}</dd>
            {(cur2.heal || cur2.sta) && (
              <>
                <dt>Efecto</dt>
                <dd>{effText(cur2.heal ?? 0, cur2.sta ?? 0)}</dd>
              </>
            )}
            {cur2.price > 0 && (
              <>
                <dt>Herrería paga</dt>
                <dd>
                  {fmt(cur2.price)} c/u
                </dd>
              </>
            )}
          </dl>
          {cur2.kind === "food" && (
            <>
              <button type="button" className="iv-act" onClick={() => send({ t: "mn-eat", id: cur2.id })}>
                Usar
              </button>
              {qbRow(cur2.id)}
            </>
          )}
          {cur2.id === "mapa_tesoro" && <TreasureMapBox me={me} send={send} />}
          {sure ? (
            <button type="button" className="iv-act is-danger" onClick={() => (play("click"), send({ t: "mn-drop", id: cur2.id }), setSel(null))}>
              ¿Tirar los {n}? Sí, tirar
            </button>
          ) : (
            <button type="button" className="iv-act is-alt" onClick={() => setSure(true)}>
              Tirar
            </button>
          )}
        </>
      );
    } else
      info = me.tmap ? (
        <TreasureMapBox me={me} send={send} />
      ) : (
        <p className="iv-info__hint">
          {bag.length === 0 ? "Tu mochila está vacía. Pica en la mina, pelea o compra en el boticario." : "Toca un objeto para ver qué hace. Doble clic en una comida o poción para usarla."}
          <br />
          <br />
          Los muebles están en el <b>almacén</b> (modo construir) y la ropa en el <b>ropero</b>.
        </p>
      );
  }

  return (
    <div className="iv rp-inv">
      <nav className="iv-tabs" role="tablist" aria-label="Categorías">
        {INV_TABS.map((t) => {
          const n = count(t.id);
          return (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`iv-tab ${tab === t.id ? "is-on" : ""}`} onClick={() => (setTab(t.id), setSel(null))} title={t.label}>
              <span className="iv-tab__i" aria-hidden>
                {t.icon}
              </span>
              <span className="iv-tab__l">{t.label}</span>
              {n > 0 && <em className="iv-tab__n">{n}</em>}
            </button>
          );
        })}
      </nav>
      <section className="iv-bag">
        {tab !== "shop" && tab !== "gear" && tab !== "barn" && tab !== "fish" && tab !== "craft" && (
          <div className="iv-bar">
            <input className="iv-search" type="search" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar en la mochila" />
          </div>
        )}
        {grid}
        <div className="iv-foot">
          <span>
            🎒 {used} / {slots} lugares
          </span>
          {balance !== null && (
            <span className="iv-foot__coins">
              🪙 {fmt(balance)} {cur}
            </span>
          )}
        </div>
      </section>
      {gtip.node}
      <aside className={`iv-info ${info && !(info as { props?: { className?: string } }).props?.className?.includes("iv-info__hint") ? "is-open" : ""}`}>{info}</aside>
    </div>
  );
}

// ════════════════════ ficha de personaje (C) ════════════════════

function AvatarCanvas({ look }: { look: Look }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => onSpritesLoaded(bump), []);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext("2d")!;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, c.width, c.height);
    g.save();
    g.scale(3, 3);
    drawAvatar(g, { ...DEFAULT_LOOK, ...look }, c.width / 6, c.height / 3 - 6, 3, 0);
    g.restore();
  });
  return <canvas ref={ref} className="rp-doll__av" width={150} height={170} />;
}

type SheetSlot = "weapon" | "armor" | "boots" | "ring0" | "ring1";

export function CharSheet({ rpg, send, look, name, cur, onWardrobe, onInventory, publicUrl, toast }: { rpg: Rpg; send: (m: Record<string, unknown>) => void; look: Look; name: string; cur: string; onWardrobe: () => void; onInventory: () => void; publicUrl?: string; toast?: (ok: boolean, text: string) => void }) {
  const me = rpg.me;
  const [pick, setPick] = useState<SheetSlot | null>(null);
  const [tab, setTab] = useState<"stats" | "prog" | "goals" | "titles" | "pets">("stats");
  useEffect(() => {
    if (tab === "titles") send({ t: "titles" });
    if (tab === "pets") send({ t: "pets" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  const gtip = useGearTip(me);
  useEffect(() => gtip.hide(), [pick]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!me) return <p className="iv-info__hint">Cargando tu personaje…</p>;
  const cls = me.cls ? CLASS_BY_ID[me.cls] : null;
  const w = WEAPON_BY_ID[me.weapon];
  const a = me.armor ? ARMOR_BY_ID[me.armor] : null;
  const b = me.boots ? GEAR_BY_ID[me.boots] : null;
  const r0 = me.rings[0] ? GEAR_BY_ID[me.rings[0]] : null;
  const r1 = me.rings[1] ? GEAR_BY_ID[me.rings[1]] : null;
  const slot = (id: SheetSlot, label: string, icon: ReactNode, title: string | null) => (
    <button type="button" className={`rp-doll__s is-${id} ${pick === id ? "is-sel" : ""} ${title ? "" : "is-empty"}`} onClick={() => setPick(pick === id ? null : id)} title={title ? `${label}: ${title}` : `${label}: vacío`}>
      {icon ?? <small>{label}</small>}
    </button>
  );
  // Lo que se puede poner en el lugar elegido
  const options = pick
    ? gearOf(me).filter((g) => (pick === "weapon" ? g.slot === "weapon" : pick === "armor" ? g.slot === "armor" : pick === "boots" ? g.slot === "boots" : g.slot === "ring"))
    : [];
  const curId = pick === "weapon" ? me.weapon : pick === "armor" ? me.armor : pick === "boots" ? me.boots : pick === "ring0" ? me.rings[0] : pick === "ring1" ? me.rings[1] : null;
  const bar = (xp: number) => {
    const next = nextLevelXp(xp);
    const prev = prevLevelXp(xp);
    return next ? Math.min(100, ((xp - prev) / (next - prev)) * 100) : 100;
  };
  const kills = Object.values(me.kills ?? {}).reduce((s, n) => s + (n ?? 0), 0);
  const pr = me.cls ? me.kx?.[me.cls] : null;
  return (
    <div className="rp-sheet">
      <section className="rp-doll">
        <div className="rp-doll__who">
          <b>{name}</b>
          <small>
            {cls ? `${cls.icon} ${cls.name}` : "Sin clase"} · Nv {me.clv}
          </small>
        </div>
        <div className="rp-doll__fig">
          <AvatarCanvas look={look} />
          {slot("weapon", "Arma", w ? <WIcon name={`wp_${w.id}`} size={34} /> : null, w ? w.name : null)}
          {slot("armor", "Armadura", a ? <span className="rp-emo">{a.emoji}</span> : null, a?.name ?? null)}
          {slot("boots", "Botas", b ? <span className="rp-emo">{b.emoji}</span> : null, b?.name ?? null)}
          {slot("ring0", "Anillo", r0 ? <span className="rp-emo">{r0.emoji}</span> : null, r0?.name ?? null)}
          {slot("ring1", "Anillo", r1 ? <span className="rp-emo">{r1.emoji}</span> : null, r1?.name ?? null)}
          <span className="rp-doll__s is-pick is-fixed" title={`Pico: ${PICKS[me.pick]?.name ?? ""} (se mejora en la herrería)`}>
            <WIcon name={`pk_${me.pick}`} size={30} />
          </span>
        </div>
        <VitalBars v={rpg.vit} />
        {pick && (
          <div className="rp-pickl">
            {options.length === 0 && <small>No tienes nada para ese lugar. Se compra en el gremio de la mina o lo sueltan los jefes.</small>}
            {options.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`rp-pickl__o is-${QUALITY[g.q].id} ${g.id === curId ? "is-on" : ""}`}
                disabled={!g.ok}
                {...gtip.hover(g)}
                onClick={() => {
                  play("dress");
                  send({ t: "mn-equip", slot: pick, id: g.id });
                  setPick(null);
                }}
              >
                {g.icon}
                <span>
                  <b>{g.name}</b>
                  <small>{g.why ?? g.desc}</small>
                </span>
              </button>
            ))}
            {curId && pick !== "weapon" && (
              <button type="button" className="rp-pickl__o is-off" onClick={() => (send({ t: "mn-equip", slot: pick, id: null }), setPick(null))}>
                <span>
                  <b>Quitar</b>
                </span>
              </button>
            )}
          </div>
        )}
        {gtip.node}
        <div className="rp-doll__btns">
          <button type="button" className="iv-act is-alt" onClick={onWardrobe}>
            Ropero (aspecto)
          </button>
          <button type="button" className="iv-act is-alt" onClick={onInventory}>
            Inventario (I)
          </button>
        </div>
        {publicUrl && (
          <div className="rp-share">
            <button
              type="button"
              className="iv-act is-alt"
              title={publicUrl}
              onClick={() => {
                play("click");
                void navigator.clipboard?.writeText(publicUrl).then(
                  () => toast?.(true, "Link de tu perfil copiado: compártelo donde quieras"),
                  () => window.prompt("Copia el link de tu perfil:", publicUrl),
                );
              }}
            >
              Copiar link de mi perfil
            </button>
            <button type="button" className="ht-link" onClick={() => window.confirm("¿Esconder tu perfil público? (nadie podrá verlo con el link)") && send({ t: "public-set", hide: true })}>
              Esconderlo
            </button>
          </div>
        )}
      </section>
      <section className="rp-info">
        <div className="fs-tabs" role="tablist">
          {(
            [
              ["stats", "Atributos"],
              ["prog", "Progreso"],
              ["goals", "Logros"],
              ["titles", "Títulos"],
              ["pets", "Mascota"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : ""} onClick={() => (play("click"), setTab(id))}>
              {label}
              {id === "stats" && me.pts > 0 ? <em className="mn-pts"> {me.pts}</em> : null}
            </button>
          ))}
        </div>
        {tab === "stats" && (
          <>
            <div className="mn-char__sum rp-sum">
              <span>
                ❤️ <b>{me.max}</b>
                <small>vida</small>
              </span>
              <span>
                ⚡ <b>{me.smax ?? 100}</b>
                <small>estamina</small>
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
            <h4 className="mn-h">Atributos {me.pts > 0 ? <em className="mn-pts">{me.pts} por repartir</em> : <small> · ganas puntos al subir de nivel</small>}</h4>
            {STATS.map((s) => {
              const val = me.st?.[s.id] ?? 0;
              return (
                <div key={s.id} className="mn-stat">
                  <span className="mn-stat__e">{s.emoji}</span>
                  <span className="mn-stat__n">
                    <b>
                      {s.name} <i>{val}</i>
                    </b>
                    <small>{s.id === "vit" ? "+8 de vida y +4 de estamina por punto" : s.desc}</small>
                    <span className="mn-stat__bar">
                      <i style={{ width: `${(val / STAT_MAX) * 100}%` }} />
                    </span>
                  </span>
                  <button type="button" className="mn-stat__up" disabled={me.pts <= 0 || val >= STAT_MAX} onClick={() => (play("click"), send({ t: "mn-stat", s: s.id }))} aria-label={`Subir ${s.name.toLowerCase()}`}>
                    +
                  </button>
                </div>
              );
            })}
          </>
        )}
        {tab === "prog" && (
          <>
            <div className="mn-skill">
              <b>⚔️ Combate · nivel {levelOf(me.cxp)}</b>
              <div className="mn-prog">
                <i style={{ width: `${bar(me.cxp)}%` }} />
              </div>
              <small>{fmt(me.cxp)} de experiencia · cada nivel da 3 puntos de atributo</small>
            </div>
            <div className="mn-skill">
              <b>⛏️ Minería · nivel {levelOf(me.mxp)}</b>
              <div className="mn-prog">
                <i style={{ width: `${bar(me.mxp)}%` }} />
              </div>
              <small>{fmt(me.mxp)} de experiencia · cada nivel da 2 puntos de atributo</small>
            </div>
            {cls && pr && (
              <div className="mn-skill">
                <b>
                  {cls.icon} {cls.name}
                </b>
                <div className="mn-prog">
                  <i style={{ width: `${bar(pr.xp)}%` }} />
                </div>
                <small>Sus habilidades se ven con K</small>
              </div>
            )}
            <dl className="iv-stats rp-rec">
              <dt>Piso más hondo</dt>
              <dd>{me.deepest}</dd>
              <dt>Monstruos derrotados</dt>
              <dd>{fmt(kills)}</dd>
              <dt>Jefes derrotados</dt>
              <dd>{fmt(me.kills?.jefe ?? 0)}</dd>
              <dt>Veces derrotado</dt>
              <dd>{fmt(me.deaths)}</dd>
              <dt>Ganado en la mina</dt>
              <dd>
                {fmt(me.earned)} {cur}
              </dd>
              <dt>Minerales de colección</dt>
              <dd>{Object.keys(me.dex ?? {}).length}</dd>
            </dl>
          </>
        )}
        {tab === "pets" && (
          <div className="rp-goals">
            <p className="rp-desc" style={{ textAlign: "left" }}>
              Tu mascota te sigue por todo el club. Puedes tener varias y elegir cuál te acompaña.
            </p>
            {!rpg.pets && <small>Cargando…</small>}
            {rpg.pets?.list.map((pt) => {
              const have = rpg.pets!.have.includes(pt.id);
              const on = rpg.pets!.cur === pt.id;
              return (
                <div key={pt.id} className={`rp-goal ${on ? "is-ready" : ""}`}>
                  <img className="rp-pet" src={artUrl(`an_${pt.id}_0`)} alt="" draggable={false} />
                  <span className="rp-goal__t">
                    <b>{pt.name}</b>
                    <small>{have ? (on ? "Te está acompañando" : "Es tuya") : `${fmt(pt.price)} ${cur}`}</small>
                  </span>
                  {on ? (
                    <button type="button" className="cas-btn" onClick={() => send({ t: "pet-set", kind: null })}>
                      Guardar
                    </button>
                  ) : have ? (
                    <button type="button" className="cas-btn is-main" onClick={() => (play("click"), send({ t: "pet-set", kind: pt.id }))}>
                      Sacar a pasear
                    </button>
                  ) : (
                    <button type="button" className="cas-btn is-main" onClick={() => window.confirm(`¿Adoptar a ${pt.name} por ${fmt(pt.price)} ${cur}?`) && send({ t: "pet-buy", kind: pt.id })}>
                      Adoptar
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {tab === "titles" && (
          <div className="rp-goals">
            {!rpg.titles && <small>Cargando…</small>}
            {rpg.titles && (
              <p className="rp-desc" style={{ textAlign: "left" }}>
                Tu título se ve debajo de tu nombre. Tienes {rpg.titles.list.filter((t) => t.have).length} de {rpg.titles.list.length}.{" "}
                {rpg.titles.cur && (
                  <button type="button" className="ht-link" onClick={() => send({ t: "title-set", id: null })}>
                    Quitar el título
                  </button>
                )}
              </p>
            )}
            {rpg.titles?.list
              .slice()
              .sort((a, b) => Number(b.have) - Number(a.have))
              .map((t) => (
                <div key={t.id} className={`rp-goal rp-title ${t.have ? "" : "is-locked"} ${rpg.titles?.cur === t.id ? "is-ready" : ""}`}>
                  <span className="rp-goal__t">
                    <b>«{t.name}»</b>
                    <small>{t.how}</small>
                  </span>
                  {t.have &&
                    (rpg.titles?.cur === t.id ? (
                      <span className="rp-ok">Puesto</span>
                    ) : (
                      <button type="button" className="cas-btn" onClick={() => (play("click"), send({ t: "title-set", id: t.id }))}>
                        Lucir
                      </button>
                    ))}
                </div>
              ))}
          </div>
        )}
        {tab === "goals" && (
          <div className="rp-goals">
            {GOALS.map((g) => {
              const k = me.kills?.[g.id] ?? 0;
              const done = me.goals.includes(g.id);
              const pct = Math.min(100, (k / g.n) * 100);
              return (
                <div key={g.id} className={`rp-goal ${done ? "is-done" : k >= g.n ? "is-ready" : ""}`}>
                  <span className="rp-emo">{g.emoji}</span>
                  <span className="rp-goal__t">
                    <b>{g.name}</b>
                    <small>
                      {done ? "Cobrado" : k >= g.n ? "Listo: cóbralo en el gremio" : `${fmt(k)} / ${fmt(g.n)}`} · {fmt(g.coins)} {cur}
                      {g.gear && GEAR_BY_ID[g.gear] ? ` + ${GEAR_BY_ID[g.gear].name}` : ""}
                    </small>
                    <span className="mn-prog">
                      <i style={{ width: `${pct}%` }} />
                    </span>
                  </span>
                  {done && <span className="rp-goal__ok">🏆</span>}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

// ════════════════════ intercambio ════════════════════

export function TradeWindow({ rpg, send, cur, balance }: { rpg: Rpg; send: (m: Record<string, unknown>) => void; cur: string; balance: number | null }) {
  const tr = rpg.trade;
  const me = rpg.me;
  const [coins, setCoins] = useState("");
  useEffect(() => setCoins(tr?.mine.coins ? String(tr.mine.coins) : ""), [tr?.id, tr?.mine.coins]);
  if (!tr || !me) return null;
  const setOffer = (items: Record<string, number>, c = tr.mine.coins) => send({ t: "tr-set", items, coins: c });
  const add = (id: string, k: number) => {
    const have = me.bag[id] ?? 0;
    const n = Math.max(0, Math.min(have, (tr.mine.items[id] ?? 0) + k));
    const items = { ...tr.mine.items };
    if (n > 0) items[id] = n;
    else delete items[id];
    play("click");
    setOffer(items);
  };
  const offerGrid = (o: TradeOffer, mine: boolean) => (
    <div className="iv-grid rp-tr__grid">
      {Object.entries(o.items).map(([id, n]) => {
        const it = ITEM_BY_ID[id];
        if (!it) return null;
        return (
          <button key={id} type="button" className={`iv-slot is-${rareOf(it.price).id}`} disabled={!mine} onClick={() => mine && add(id, -1)} title={mine ? `${it.name}: tocar para quitar 1` : it.name}>
            <span className="rp-emo">{it.emoji}</span>
            <b className="iv-slot__n">{n}</b>
          </button>
        );
      })}
      {Array.from({ length: Math.max(0, 12 - Object.keys(o.items).length) }, (_, k) => (
        <div key={`e${k}`} className="iv-slot is-empty" aria-hidden />
      ))}
    </div>
  );
  const bag = Object.entries(me.bag).filter(([id, n]) => ITEM_BY_ID[id] && n > (tr.mine.items[id] ?? 0));
  return (
    <div className="rp-tr">
      <div className="rp-tr__cols">
        <section className={`rp-tr__side ${tr.okMe ? "is-ok" : ""}`}>
          <h4 className="mn-h">Tú ofreces {tr.okMe && <em className="rp-ok">Listo</em>}</h4>
          {offerGrid(tr.mine, true)}
          <label className="rp-tr__coins">
            🪙
            <input
              type="number"
              min={0}
              inputMode="numeric"
              value={coins}
              placeholder="0"
              onChange={(e) => setCoins(e.target.value.replace(/[^0-9]/g, ""))}
              onBlur={() => Number(coins || 0) !== tr.mine.coins && setOffer(tr.mine.items, Number(coins || 0))}
              onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
            />
            <small>{cur}</small>
          </label>
          {balance !== null && <small className="rp-tr__bal">Tienes {fmt(balance)}</small>}
        </section>
        <section className={`rp-tr__side ${tr.okThem ? "is-ok" : ""}`}>
          <h4 className="mn-h">
            {tr.otherName} ofrece {tr.okThem && <em className="rp-ok">Listo</em>}
          </h4>
          {offerGrid(tr.theirs, false)}
          <div className="rp-tr__coins is-ro">
            🪙 <b>{fmt(tr.theirs.coins)}</b> <small>{cur}</small>
          </div>
        </section>
      </div>
      <h4 className="mn-h">Tu mochila · toca para agregar (Shift: todo)</h4>
      <div className="iv-grid rp-tr__bag">
        {bag.map(([id, n]) => {
          const it = ITEM_BY_ID[id];
          const left = n - (tr.mine.items[id] ?? 0);
          return (
            <button key={id} type="button" className={`iv-slot is-${rareOf(it.price).id}`} onClick={(e) => add(id, e.shiftKey ? left : 1)} title={it.name}>
              <span className="rp-emo">{it.emoji}</span>
              {left > 1 && <b className="iv-slot__n">{left}</b>}
            </button>
          );
        })}
        {bag.length === 0 && <small className="rp-desc rp-tr__none">No te queda nada más para ofrecer.</small>}
      </div>
      <p className="cas-help">Si alguien cambia su oferta, los dos tienen que volver a decir «Listo». Se cambia todo o nada.</p>
      <div className="cas-actions">
        <button type="button" className="cas-btn is-main" disabled={tr.okMe} onClick={() => (play("click"), send({ t: "tr-ok" }))}>
          {tr.okMe ? (tr.okThem ? "Cambiando…" : `Esperando a ${tr.otherName}…`) : "Listo"}
        </button>
        <button type="button" className="cas-btn" onClick={() => send({ t: "tr-cancel" })}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

// ════════════════════ tutorial ════════════════════

/** El paso del tutorial en el que vas (se puede esconder) */
export function TutorialCard({ rpg, send }: { rpg: Rpg; send: (m: Record<string, unknown>) => void }) {
  // En el celular empieza chiquito (solo el título): se abre al tocarlo
  const [min, setMin] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(max-width: 720px), (max-height: 680px)").matches);
  const box = useRef<HTMLDivElement>(null);
  useAvoid(box, [
    [RIGHT_COLS, "left"],
    [TOP_BOXES, "down"],
    [PHONE_COL, "left"],
    [".rp-qb", "left"],
    [".hud-tr", "left"],
  ]);
  const t = rpg.tut;
  if (!t || t.done || t.i >= t.steps.length) return null;
  const st = t.steps[t.i];
  return (
    <div ref={box} className={`rp-tut ${min ? "is-min" : ""}`} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <div className="rp-tut__head">
        <b>{min ? `🎓 Tutorial ${t.i + 1}/${t.steps.length}` : `🎓 Tutorial · paso ${t.i + 1} de ${t.steps.length}`}</b>
        <button type="button" onClick={() => setMin((v) => !v)} aria-label={min ? "Mostrar" : "Esconder"}>
          {min ? "+" : "−"}
        </button>
      </div>
      {!min && (
        <>
          <p className="rp-tut__t">
            {st.text}
            {st.goal > 1 ? ` (${t.n}/${st.goal})` : ""}
          </p>
          <small>{st.hint}</small>
          <div className="rp-tut__bar">
            {t.steps.map((_, k) => (
              <i key={k} className={k < t.i ? "is-on" : k === t.i ? "is-cur" : ""} />
            ))}
          </div>
          <small className="rp-tut__pay">
            +{t.stepPay} por paso · al terminar +{t.donePay.toLocaleString("es-MX")} y una pieza de equipo
          </small>
          <button type="button" className="ht-link" onClick={() => window.confirm("¿Saltar el tutorial? Ya no ganarás sus premios.") && send({ t: "tut-skip" })}>
            Saltar tutorial
          </button>
        </>
      )}
    </div>
  );
}

/** El festival o bono que hay ahora (chip arriba; se toca para ver qué da) */
export function EventChip({ rpg }: { rpg: Rpg }) {
  const [open, setOpen] = useState(false);
  const e = rpg.ev;
  if (!e || Date.now() > e.ends) return null;
  const h = Math.max(1, Math.round((e.ends - Date.now()) / 3600_000));
  return (
    <button type="button" className={`rp-ev ${e.festival ? "is-fest" : ""}`} onClick={() => setOpen((v) => !v)} onPointerDown={(x) => x.stopPropagation()} title={e.desc}>
      <b>🎉 {e.name}</b>
      {open && (
        <small>
          {e.desc} · {h >= 48 ? `quedan ${Math.round(h / 24)} días` : `quedan ${h} h`}
          {e.festival ? " · cobra una misión diaria y gana el título «Alma de la fiesta»" : ""}
        </small>
      )}
    </button>
  );
}

/** Jefe de mundo: barra arriba (vida, tiempo, los que más pegan) y el botón para pelear */
export function WorldBossBar({ rpg, send, room, me, myPos, onGo, onWalk }: { rpg: Rpg; send: (m: Record<string, unknown>) => void; room: string | null; me: string; myPos: [number, number] | null; onGo: () => void; onWalk: (x: number, y: number) => void }) {
  const w = rpg.wb;
  const [, tick] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    if (!w || w.dead) return;
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [w]);
  if (!w) return null;
  const here = room === w.room;
  const near = here && myPos ? Math.hypot(myPos[0] - w.x, myPos[1] - w.y) <= 4 : false;
  const left = Math.max(0, Math.ceil((w.until - Date.now()) / 1000));
  const mine = w.top.find((x) => x.login === me);
  return (
    <div className={`rp-wb ${w.dead ? "is-dead" : ""}`} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <div className="rp-wb__head">
        <b>👑 {w.name}</b>
        <small>{w.dead ? "¡Vencido!" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} · ${w.fighters} peleando`}</small>
      </div>
      <div className="rp-wb__where">
        <small>En {w.place}</small>
      </div>
      <span className="rp-bar is-hp rp-wb__hp">
        <i style={{ width: `${(w.hp / Math.max(1, w.max)) * 100}%` }} />
        <em>
          {fmt(w.hp)} / {fmt(w.max)}
        </em>
      </span>
      {!w.dead && (
        <div className="rp-wb__acts">
          {!here ? (
            <button type="button" className="cas-btn is-main" onClick={onGo} title={`Está en ${w.place}`}>
              Ir allá
            </button>
          ) : near ? (
            <button type="button" className="cas-btn is-main rp-wb__atk" onClick={() => (play("pop"), send({ t: "wb-hit" }))} title="También con la tecla F">
              ¡Atacar! (F)
            </button>
          ) : (
            <button type="button" className="cas-btn is-main" onClick={() => onWalk(w.x, w.y + 3)}>
              Acercarse
            </button>
          )}
          {w.top.length > 0 && (
            <small className="rp-wb__top">
              {w.top
                .slice(0, 3)
                .map((x, i) => `${i + 1}. ${x.name}`)
                .join(" · ")}
              {mine ? ` · tú: ${fmt(mine.n)}` : ""}
            </small>
          )}
        </div>
      )}
    </div>
  );
}
