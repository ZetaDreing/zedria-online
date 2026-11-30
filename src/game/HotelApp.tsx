// «Zedria Online»: un mundo medieval en pixel art, en vivo. Cada quien arma su
// cuarto, viste a su avatar, explora, pelea y visita a los demás. Todo se compra
// con Rupias, que viven en el servidor del juego (el banco de Zedria).

import { Component, Fragment, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { EMOTE_LIST, EXPRESSIONS, FACE_STYLES, EYES, FARM_FURNI, FLOORS, FURNI, ITEM_BY_ID, OPTIONAL_SLOTS, PALETTE, SKINS, TRIMS, WALLS, WEAR, applyCustom, cleanCustom, forSale, hueHex, isHex, priceOf, type CatalogOverrides, type Hue, type ItemDef, type WearSlot } from "@/hotel/catalog";
import { ColorPicker } from "./ColorPicker";
import { DEFAULT_LOOK, DIRS, MAX_LEVEL, RAMP_DIRS, STAIR_STYLES, ROOM_D, ROOM_W, STEP_MS, roomSize, footprint, findPath, furniDef, gridOf, isFree, nextRot, placeError, placedCounts, rotSize, stepOk, straightPath, toZ, SHIFT_RE, type Look, type Placed, type Rot, type Room } from "@/hotel/model";
import type { Order } from "@/hotel/hotel-core";
import type { AlbumSession } from "../auth";
import { SESSION_CLOSED_EVENT } from "../auth";
import { Ico, Sheet } from "../ui";
import { avatarFx, setWorldBoss, animalPos, artUrl, drawExitLabels, itemAtPoint, graphics, setGraphics, setWalkStep, type Gfx, avatarAt, avPos, drawAvatar, drawLabels, drawRoom, drawThumb, drawTrimThumb, floorTile, paintedWall, trimTile, wallTile, WALL_H, iso, onSpritesLoaded, roomBounds, setArtSource, tileAt, type AvState, type MineDraw } from "./render";
import { play, setSoundOn, soundOn } from "./sounds";
import { BlackjackPanel, RoulettePanel, SlotPanel, casinoPanelOpen, type CasView, type SlotResult } from "./Casino";
import { CASINO_ROOM } from "@/hotel/casino";
import { BJ_STOOLS, BJ_TABLE, RL_TABLE, zoneFitError } from "@/hotel/zones";
import { DAY_CYCLE_MS, MUELLE_ROOM, RARITY_INFO, SPECIES_BY_ID, dayPart, gameClock, isNight, msToSwitch, type Rarity } from "@/hotel/fishing";
import { FishingPanel, MarketPanel, TacklePanel, type FishEvt, type FishStateMsg } from "./Fishing";
import { mineEmit, useMine } from "./Mine";
import { CommunityPanel, MarketPanel as AuctionPanel, SeasonPanel } from "./Social";
import { EventChip, TutorialCard, WorldBossBar } from "./Rpg";
import { AskCards, CharSheet, PartyFrames, QB_KEYS, QuickBar, RpgInventory, TradeWindow, VitalBars, isRpgMsg, rpgEmit, useHudGuard, useRpg, useVitalsNow } from "./Rpg";
import { isKaraMsg, karaEmit, useKaraoke } from "./Karaoke";
import { NPC_BY_ID } from "@/hotel/npcs";
import { ChatFeed, FloatWin, GameMenu, Joystick, GameWindow, HudBar, HudTools, PlayerFrame, QuestTracker, RotateHint, usePhone, type HudAction, type HudMenuItem, type HudTool } from "./Hud";
import { VoiceDock, isVoiceMsg, useVoiceRoom, voiceEmit } from "./VoiceRoom";
import { Announce, ModActions, ModPanel } from "./ModPanel";
import type { ClubRules, ModView, StaffRole } from "@/hotel/moderation";
import { KARAOKE_ROOM } from "@/hotel/karaoke";
import { ArcadePanel, arcadeEmit } from "./arcade/Arcade";
import { MINE_STEP_MS, WILD, isMine, isMineFloor } from "@/hotel/mining";
import { initWorld, MONTES, PLAZA, WORLD_LINKS, POIS, POI_BY_ID, POI_KIND, TOWN_ZONES, VALLE, WORLD, WORLD_BY_ID, poisOf, streetOf, worldZoneOf, type Poi } from "@/hotel/world";
import { fogReveal, fogRevealAll, fogSeen } from "./fog";
import { CROP_BY_ID, FIXED_ESSENTIAL, FIXED_UID, REACH, buildWhy, farmId, ghPlantable, greenhouseId, isFarm, isGreenhouse, msToNextDay, plotAt, type FertId } from "@/hotel/farming";
import { BuildBar } from "./Build";
import { AnimalsPanel, BundlesPanel, FARM_TOOLS, FarmBar, FarmBookPanel, FestPanel, GiftPanel, MachinePanel, PlotPanel, SeedShopPanel, ShedPanel, ShipPanel, TOOL_LEVEL, farmDayText, type FarmPanelId, type FarmStateMsg, type FarmTool } from "./Farm";
import { FRUIT_TREES, MACHINES } from "@/hotel/farm-extra";
import "./hotel.css";
import "./club-paper.css";
import "./club-theme.css";
import "./club-emoji.css";
import "./hud.css";

// Zonas del mundo (piedras de viaje, lugares, caminos del mapa)
initWorld();

type Status = "connecting" | "online" | "closed" | "denied" | "banned";

/** Misiones del día (Capitana Ilse) */
type QuestRow = { id: string; n: number; goal: number; pay: number; claimed: boolean; title: string; desc: string; icon: string };
interface QuestView {
  day: number;
  bonus: boolean;
  bonusPay: number;
  list: QuestRow[];
  /** Racha de días seguidos cobrando las tres y el récord */
  streak?: number;
  best?: number;
  week?: { bonus: boolean; bonusPay: number; left: number; list: QuestRow[] };
}

interface State {
  quests: QuestView | null;
  status: Status;
  me: { login: string; name: string } | null;
  look: Look;
  owned: Record<string, number>;
  wallet: { balance: number | null; at: number };
  orders: Order[];
  overrides: CatalogOverrides;
  currency: string;
  hostOnline: boolean;
  room: Room | null;
  isOwner: boolean;
  /** Administrador acomodando una zona común (entra como «dueño» de la zona) */
  zoneEdit: boolean;
  avatars: Record<string, AvState>;
  rooms: Array<{ owner: string; name: string; ownerName: string; locked: boolean; users: number; likes?: number }>;
  online: Array<{ login: string; name: string; room: string | null; roomName: string | null }>;
  toast: { ok: boolean; text: string; at: number } | null;
  /** Historial del chat del cuarto (y quién entra o sale) */
  log: Array<{ who: string; text: string; at: number; sys?: boolean; kind?: "pm" | "guild" }>;
  likes: number;
  liked: boolean;
  daily: { amount: number; ready: boolean };
  mutedUntil: number;
  /** Cambia cada vez que llega el catálogo del streamer (para volver a dibujar la tienda) */
  catalogV: number;
  /** Zonas comunes (para el navegador) */
  zones: Array<{ id: string; name: string; desc: string; users: number }>;
  farms: Array<{ login: string; name: string; plots: number; level: number; animals: number; crops: number; users: number }>;
  /** El casino (solo estando dentro) */
  cas: CasView | null;
  /** Última tirada propia en las tragamonedas */
  slot: SlotResult | null;
  /** Hora (Date.now) del último error, para detener una tirada */
  errAt: number;
  /** La pesca (estado propio, último aviso y lo que se está cobrando) */
  fish: FishStateMsg | null;
  fishEvt: FishEvt | null;
  fishBuying: string | null;
  /** La granja propia (estado) y lo que se está cobrando */
  farm: FarmStateMsg | null;
  farmBuying: string | null;
  /** Muebles propios puestos en otro lado (su cuarto o su granja) */
  elsewhere: Record<string, number>;
  /** Moderación: mi rol en el equipo, reglas para todos, lo que ve el equipo, baneo y aviso */
  role: StaffRole | null;
  rules: ClubRules;
  modview: ModView | null;
  ban: { until: number; reason: string } | null;
  announce: { text: string; by: string; at: number } | null;
}

const initial: State = {
  quests: null,
  status: "connecting",
  me: null,
  look: DEFAULT_LOOK,
  owned: {},
  wallet: { balance: null, at: 0 },
  orders: [],
  overrides: {},
  currency: "Rupias",
  hostOnline: false,
  room: null,
  isOwner: false,
  zoneEdit: false,
  avatars: {},
  rooms: [],
  online: [],
  toast: null,
  log: [],
  likes: 0,
  liked: false,
  daily: { amount: 0, ready: false },
  mutedUntil: 0,
  role: null,
  rules: { voiceOff: false, slowSec: 0 },
  modview: null,
  ban: null,
  announce: null,
  catalogV: 0,
  zones: [],
  farms: [],
  cas: null,
  slot: null,
  errAt: 0,
  fish: null,
  fishEvt: null,
  fishBuying: null,
  farm: null,
  farmBuying: null,
  elsewhere: {},
};

type Msg = { t: string } & Record<string, unknown>;

function toAv(a: Record<string, unknown>, now: number): AvState {
  return {
    login: String(a.login),
    name: String(a.name),
    title: typeof a.title === "string" ? a.title : undefined,
    guild: typeof a.guild === "string" ? a.guild : undefined,
    pet: typeof a.pet === "string" ? a.pet : undefined,
    look: a.look as Look,
    x: Number(a.x),
    y: Number(a.y),
    path: (a.path as Array<[number, number]>) ?? [],
    // elapsed: lo que ya lleva del paso en curso (así no da un salto hacia atrás)
    t0: now - Number(a.elapsed ?? 0),
    dir: Number(a.dir ?? 3),
    sit: Number(a.sit ?? -1),
    emote: typeof a.emote === "string" ? a.emote : undefined,
    emoteAt: now,
  };
}

const addLog = (s: State, line: State["log"][number]) => [...s.log, line].slice(-80);

/** Pone (o quita) la caña de alguien en el muelle, mirando hacia el agua */
function withFish(s: State, login: string, st: unknown, tx: unknown, ty: unknown, now: number): State {
  const a = s.avatars[login];
  if (!a) return s;
  if (st !== "wait" && st !== "bite" && st !== "fight") return a.fish ? { ...s, avatars: { ...s.avatars, [login]: { ...a, fish: undefined } } } : s;
  const x = Number(tx);
  const y = Number(ty);
  const end = a.path.length ? a.path[a.path.length - 1] : [a.x, a.y];
  return { ...s, avatars: { ...s.avatars, [login]: { ...a, dir: dirOf(x - end[0], y - end[1]), fish: { tx: x, ty: y, st, at: a.fish?.st === st ? a.fish.at : now } } } };
}

function reducer(s: State, m: Msg | { t: "status"; status: Status } | { t: "toast"; ok: boolean; text: string }): State {
  const now = performance.now();
  switch (m.t) {
    case "status":
      if ("status" in m && typeof m.status === "string") return { ...s, status: m.status as Status };
      return { ...s, hostOnline: !!(m as Msg).hostOnline, overrides: ((m as Msg).overrides as CatalogOverrides) ?? s.overrides, currency: String((m as Msg).currency ?? s.currency) };
    case "toast":
      return { ...s, toast: { ok: !!(m as { ok: boolean }).ok, text: String((m as { text: string }).text), at: now } };
    case "hello": {
      const x = m as Msg;
      return {
        ...s,
        status: "online",
        me: x.me as State["me"],
        look: x.look as Look,
        owned: (x.owned as Record<string, number>) ?? {},
        wallet: x.wallet as State["wallet"],
        orders: (x.orders as Order[]) ?? [],
        overrides: (x.overrides as CatalogOverrides) ?? {},
        currency: String(x.currency ?? "Rupias"),
        hostOnline: !!x.hostOnline,
        daily: (x.daily as State["daily"]) ?? s.daily,
        mutedUntil: Number(x.mutedUntil ?? 0),
      };
    }
    case "room": {
      const x = m as Msg;
      const avatars: Record<string, AvState> = {};
      for (const a of x.avatars as Array<Record<string, unknown>>) avatars[String(a.login)] = toAv(a, now);
      const r = x.room as Room;
      return { ...s, room: r, isOwner: !!x.owner, zoneEdit: !!x.zoneEdit, elsewhere: (x.elsewhere as Record<string, number>) ?? {}, avatars, log: [], likes: Number(x.likes ?? 0), liked: !!x.liked, cas: r.owner === CASINO_ROOM ? s.cas : null, fishEvt: { st: "reset", at: Date.now() }, fishBuying: null };
    }
    case "catalog":
      return { ...s, catalogV: s.catalogV + 1 };
    case "room-update":
      return { ...s, room: (m as Msg).room as Room };
    case "enter": {
      const a = toAv((m as Msg).av as Record<string, unknown>, now);
      // Si ya estaba (se reconectó o abrió otra pestaña), no se anuncia otra vez
      const again = !!s.avatars[a.login];
      return { ...s, avatars: { ...s.avatars, [a.login]: a }, log: again ? s.log : addLog(s, { who: a.name, text: "entró", at: Date.now(), sys: true }) };
    }
    case "pm": {
      const x = m as Msg;
      const mine = x.from === s.me?.login;
      return { ...s, log: addLog(s, { who: mine ? `Tú → ${String(x.toName)}` : `${String(x.fromName)} (privado)`, text: String(x.text), at: Date.now(), kind: "pm" }) };
    }
    case "gd-msg": {
      const x = m as Msg;
      return { ...s, log: addLog(s, { who: `[${String(x.tag)}] ${String(x.fromName)}`, text: String(x.text), at: Date.now(), kind: "guild" }) };
    }
    case "av-title":
    case "av-guild":
    case "av-pet": {
      const x = m as Msg;
      const a = s.avatars[String(x.login)];
      if (!a) return s;
      if (x.t === "av-pet") return { ...s, avatars: { ...s.avatars, [a.login]: { ...a, pet: typeof x.pet === "string" ? x.pet : undefined } } };
      return { ...s, avatars: { ...s.avatars, [a.login]: x.t === "av-title" ? { ...a, title: typeof x.title === "string" ? x.title : undefined } : { ...a, guild: typeof x.guild === "string" ? x.guild : undefined } } };
    }
    case "leave": {
      const next = { ...s.avatars };
      const gone = s.avatars[String((m as Msg).login)];
      delete next[String((m as Msg).login)];
      return { ...s, avatars: next, log: gone ? addLog(s, { who: gone.name, text: "salió", at: Date.now(), sys: true }) : s.log };
    }
    case "mn-items": {
      // Mina: rocas que se rompen y escaleras que aparecen
      const x = m as Msg;
      if (!s.room) return s;
      const del = new Set((x.del as number[]) ?? []);
      const add = (x.add as Room["items"]) ?? [];
      if (!del.size && !add.length) return s;
      return { ...s, room: { ...s.room, items: [...s.room.items.filter((i) => !del.has(i.uid)), ...add] } };
    }
    case "item": {
      const x = m as Msg;
      if (!s.room) return s;
      return { ...s, room: { ...s.room, items: s.room.items.map((i) => (i.uid === Number(x.uid) ? { ...i, on: !!x.on } : i)) } };
    }
    case "emote": {
      const x = m as Msg;
      const a = s.avatars[String(x.login)];
      if (!a) return s;
      const kind = String(x.kind);
      if (kind === "wave") return { ...s, avatars: { ...s.avatars, [a.login]: { ...a, wave: now } } };
      if (kind.startsWith("x_")) return { ...s, avatars: { ...s.avatars, [a.login]: { ...a, expr: kind.slice(2), exprAt: now } } };
      return { ...s, avatars: { ...s.avatars, [a.login]: { ...a, emote: kind, emoteAt: now, emoteTo: typeof x.to === "string" ? x.to : undefined } } };
    }
    case "qs":
      return { ...s, quests: m as unknown as QuestView };
    case "likes":
      return { ...s, likes: Number((m as Msg).count ?? 0) };
    case "liked":
      return { ...s, liked: !!(m as Msg).liked };
    case "online":
      return { ...s, online: ((m as Msg).list as State["online"]) ?? [] };
    case "muted":
      return { ...s, mutedUntil: Number((m as Msg).until ?? 0) };
    case "rules": {
      const x = m as Msg;
      const role = x.role === "admin" || x.role === "mod" ? x.role : null;
      return { ...s, role, rules: { voiceOff: !!x.voiceOff, slowSec: Number(x.slowSec) || 0 }, modview: role ? s.modview : null };
    }
    case "modview":
      return { ...s, modview: m as unknown as ModView };
    case "banned":
      return { ...s, status: "banned", ban: { until: Number((m as Msg).until) || 0, reason: String((m as Msg).reason ?? "") } };
    case "announce":
      return { ...s, announce: { text: String((m as Msg).text), by: String((m as Msg).by ?? ""), at: now }, log: addLog(s, { who: "📣", text: String((m as Msg).text), at: Date.now(), sys: true }) };
    case "announce-done":
      return { ...s, announce: null };
    case "gift": {
      const x = m as Msg;
      return { ...s, owned: (x.owned as Record<string, number>) ?? s.owned, toast: { ok: true, text: String(x.text), at: now } };
    }
    case "walk": {
      const x = m as Msg;
      const a = s.avatars[String(x.login)];
      if (!a) return s;
      const from = x.from as [number, number];
      const path = x.path as Array<[number, number]>;
      // El servidor dice que no se movió (camino rechazado): se queda donde está
      if (!path.length && x.undo) {
        const end = a.path.length ? a.path[a.path.length - 1] : [a.x, a.y];
        const done = !a.path.length || now - a.t0 >= a.path.length * (a.step ?? STEP_MS);
        if (done && end[0] === from[0] && end[1] === from[1]) return s;
      }
      if (!path.length) return { ...s, avatars: { ...s.avatars, [a.login]: { ...a, x: from[0], y: from[1], path: [], preds: undefined } } };
      const sig = path.map((q) => q.join(",")).join(";");
      // El propio jugador ya lo estaba caminando (predicción): no se reinicia.
      // Respuestas a pasos viejos (ya hay uno más nuevo pedido) se ignoran; la del
      // último paso solo cuenta si salió distinta (el servidor lo corrigió)
      // Un paso rechazado que de todos modos coincide con lo que ya caminas: nada que corregir
      if (x.undo && a.preds?.length) {
        const drop1 = (v: string) => v.slice(v.indexOf(";") + 1);
        const p0 = a.preds[a.preds.length - 1];
        if (p0 === sig || (sig.includes(";") && drop1(sig) === p0) || (p0.includes(";") && drop1(p0) === sig)) return s;
      }
      if (!x.pred && x.q !== undefined && a.predQ !== undefined) {
        const q = Number(x.q);
        if (q < a.predQ) return s;
        const drop1 = (v: string) => v.slice(v.indexOf(";") + 1);
        const p0 = a.preds?.[a.preds.length - 1];
        if (q === a.predQ && p0 && (p0 === sig || (sig.includes(";") && drop1(sig) === p0) || (p0.includes(";") && drop1(p0) === sig))) return s;
      }
      const last = path[path.length - 1];
      const prev = path.length > 1 ? path[path.length - 2] : from;
      return {
        ...s,
        avatars: {
          ...s.avatars,
          [a.login]: { ...a, x: from[0], y: from[1], path, t0: now - Number(x.elapsed ?? 0), sit: Number(x.sit ?? -1), dir: dirOf(last[0] - prev[0], last[1] - prev[1]), emote: undefined, fish: undefined, step: Number(x.step) || undefined, roll: x.roll === true ? now : undefined, preds: x.pred ? [sig] : undefined, predQ: x.pred ? Number(x.q) : a.predQ },
        },
      };
    }
    case "say": {
      const x = m as Msg;
      const a = s.avatars[String(x.login)];
      const text = String(x.text);
      const log = addLog(s, { who: a?.name ?? String(x.login), text, at: Date.now() });
      if (!a) return { ...s, log };
      return { ...s, log, avatars: { ...s.avatars, [a.login]: { ...a, bubble: { text, at: now } } } };
    }
    case "wave": {
      const a = s.avatars[String((m as Msg).login)];
      return a ? { ...s, avatars: { ...s.avatars, [a.login]: { ...a, wave: now } } } : s;
    }
    case "look": {
      const x = m as Msg;
      const login = String(x.login);
      const a = s.avatars[login];
      return { ...s, look: login === s.me?.login ? (x.look as Look) : s.look, avatars: a ? { ...s.avatars, [login]: { ...a, look: x.look as Look } } : s.avatars };
    }
    case "wallet":
      return { ...s, wallet: { balance: Number((m as Msg).balance), at: Number((m as Msg).at) } };
    case "orders":
      return {
        ...s,
        orders: ((m as Msg).orders as Order[]) ?? [],
        hostOnline: (m as Msg).hostOnline === undefined ? s.hostOnline : !!(m as Msg).hostOnline,
        daily: ((m as Msg).daily as State["daily"]) ?? s.daily,
      };
    case "order-done": {
      const x = m as Msg;
      return {
        ...s,
        owned: (x.owned as Record<string, number>) ?? s.owned,
        wallet: (x.wallet as State["wallet"]) ?? s.wallet,
        orders: (x.orders as Order[]) ?? s.orders,
        daily: (x.daily as State["daily"]) ?? s.daily,
        toast: { ok: !!x.ok, text: String(x.text), at: now },
      };
    }
    case "rooms":
      return { ...s, rooms: ((m as Msg).list as State["rooms"]) ?? [], zones: ((m as Msg).zones as State["zones"]) ?? s.zones, farms: ((m as Msg).farms as State["farms"]) ?? s.farms };
    case "cas": {
      const x = m as Msg;
      const t = Date.now();
      return { ...s, cas: { ...(x as unknown as CasView), skew: t - Number(x.now ?? t) } };
    }
    case "slot":
      return { ...s, slot: { ...((m as Msg) as unknown as SlotResult), at: Date.now() } };
    case "slot-big": {
      const x = m as Msg;
      const SY: Record<string, string> = { cherry: "🍒", lemon: "🍋", grape: "🍇", bell: "🔔", bar: "BAR", seven: "7" };
      const reels = ((x.reels as string[]) ?? []).map((r) => SY[r] ?? r).join(" ");
      const text = `🎰 ${String(x.name)} sacó ${reels} y ganó ${Number(x.win).toLocaleString("es-MX")}`;
      const mine = x.login === s.me?.login;
      return { ...s, toast: mine ? s.toast : { ok: true, text, at: now }, log: addLog(s, { who: "🎰", text, at: Date.now(), sys: true }) };
    }
    case "cas-win": {
      const x = m as Msg;
      const text = String(x.text ?? "");
      // Con la mesa abierta ya sale el cartel grande: no hace falta el aviso de arriba
      return { ...s, toast: casinoPanelOpen() ? s.toast : { ok: Number(x.win) > 0, text, at: now }, log: addLog(s, { who: "🎰", text, at: Date.now(), sys: true }) };
    }
    case "fs-state": {
      const x = m as Msg;
      const t = Date.now();
      return { ...s, fish: { ...(x as unknown as FishStateMsg), at: t, skew: t - Number(x.now ?? t) }, fishBuying: x.bought ? null : s.fishBuying };
    }
    case "fs": {
      const x = m as Msg;
      const t = Date.now();
      let fish = s.fish;
      // Al lanzar llega la energía nueva; al enganchar, la carnada que queda
      if (fish && typeof x.energy === "number") fish = { ...fish, energy: x.energy, energyAt: Number(x.energyAt), now: Number(x.now ?? fish.now), skew: t - Number(x.now ?? t) };
      if (fish && x.bait && typeof x.bait === "object") fish = { ...fish, bait: x.bait as FishStateMsg["bait"] };
      return { ...s, fish, fishEvt: { ...(x as unknown as FishEvt), at: t } };
    }
    case "fs-reset":
      return { ...s, fishEvt: { st: "reset", at: Date.now() } };
    case "fs-local-bite": {
      // El «!» sobre la cabeza propia cuando pica (los demás solo ven la caña)
      const me = s.me?.login;
      const a = me ? s.avatars[me] : undefined;
      if (!me || !a?.fish) return s;
      const st = (m as Msg).on ? "bite" : a.fish.st === "bite" ? "wait" : a.fish.st;
      return withFish(s, me, st, a.fish.tx, a.fish.ty, now);
    }
    case "fs-buying":
      return { ...s, fishBuying: typeof (m as Msg).item === "string" ? String((m as Msg).item) : null };
    case "fm-state": {
      const x = m as Msg;
      return { ...s, farm: { ...(x as unknown as FarmStateMsg), at: Date.now() }, farmBuying: x.bought ? null : s.farmBuying, owned: (x.owned as Record<string, number>) ?? s.owned };
    }
    case "fm-buying":
      return { ...s, farmBuying: typeof (m as Msg).item === "string" ? String((m as Msg).item) : null };
    case "fm-edit": {
      // Pusieron, movieron o quitaron algo en la granja: solo ese cambio
      const x = m as Msg;
      if (!s.room || s.room.owner !== x.owner) return s;
      let items = s.room.items;
      const it = x.item as Room["items"][number] | undefined;
      if (x.op === "add" && it) items = [...items, it];
      else if (x.op === "move" && it) items = items.map((i) => (i.uid === it.uid ? it : i));
      else if (x.op === "del") items = items.filter((i) => i.uid !== Number(x.uid));
      const crops = { ...(s.room.crops ?? {}) };
      for (const k of Object.keys((x.crops ?? {}) as Record<string, null>)) delete crops[k];
      const props = { ...(s.room.props ?? {}) };
      for (const k of Object.keys((x.props ?? {}) as Record<string, null>)) delete props[k];
      return { ...s, room: { ...s.room, items, crops, props, tiles: { ...(s.room.tiles ?? {}), ...((x.tiles ?? {}) as Record<string, string>) }, nextUid: Number(x.nextUid ?? s.room.nextUid) } };
    }
    case "fm-patch": {
      // Unas cuantas casillas cambiaron (labraste, sembraste, regaste…)
      const x = m as Msg;
      if (!s.room || s.room.owner !== x.owner) return s;
      const crops = { ...(s.room.crops ?? {}) };
      for (const [k, v] of Object.entries((x.crops ?? {}) as Record<string, NonNullable<Room["crops"]>[string] | null>)) {
        if (v) crops[k] = v;
        else delete crops[k];
      }
      const props = { ...(s.room.props ?? {}) };
      for (const [k, v] of Object.entries((x.props ?? {}) as Record<string, string | null>)) {
        if (v) props[k] = v;
        else delete props[k];
      }
      return { ...s, room: { ...s.room, tiles: { ...(s.room.tiles ?? {}), ...((x.tiles ?? {}) as Record<string, string>) }, crops, props } };
    }
    case "fm-live": {
      // Animales, máquinas y lo tirado (sin volver a mandar el piso)
      const x = m as Msg;
      if (!s.room || s.room.owner !== x.owner) return s;
      const props = { ...(s.room.props ?? {}) };
      for (const [k, v] of Object.entries((x.props ?? {}) as Record<string, string | null>)) {
        if (v) props[k] = v;
        else delete props[k];
      }
      return { ...s, room: { ...s.room, animals: (x.animals as Room["animals"]) ?? s.room.animals, work: (x.work as Room["work"]) ?? s.room.work, items: (x.items as Room["items"]) ?? s.room.items, props } };
    }
    case "fm-room": {
      // La granja cambió (sembraste, regaste, pasó el día…): solo el piso, los cultivos y las cosas
      const x = m as Msg;
      if (!s.room || s.room.owner !== x.owner) return s;
      return {
        ...s,
        room: {
          ...s.room,
          tiles: x.tiles as Room["tiles"],
          crops: x.crops as Room["crops"],
          items: x.items as Room["items"],
          rain: !!x.rain,
          nextUid: Number(x.nextUid ?? s.room.nextUid),
          season: x.season as string | undefined,
          props: x.props as Room["props"],
          animals: x.animals as Room["animals"],
          work: x.work as Room["work"],
          fest: !!x.fest,
        },
      };
    }
    case "fs-av": {
      const x = m as Msg;
      return withFish(s, String(x.login), x.st, x.tx, x.ty, now);
    }
    case "fs-avs": {
      let n = s;
      for (const f of ((m as Msg).list as Array<Record<string, unknown>>) ?? []) n = withFish(n, String(f.login), f.st, f.tx, f.ty, now);
      return n;
    }
    case "fs-big": {
      const x = m as Msg;
      const sp = SPECIES_BY_ID[String(x.sp)];
      if (!sp) return s;
      const r = RARITY_INFO[String(x.rarity) as Rarity] ?? RARITY_INFO[sp.rarity];
      const text =
        sp.id === "cofre"
          ? `💰 ¡${String(x.name)} sacó un COFRE DEL TESORO del mar y ganó ${Number(x.coins ?? 0).toLocaleString("es-MX")}!`
          : `🎣 ${String(x.name)} sacó ${sp.name} (${r.name.toLowerCase()}) de ${Number(x.cm)} cm`;
      const mine = x.login === s.me?.login;
      return { ...s, toast: mine ? s.toast : { ok: true, text, at: now }, log: addLog(s, { who: "🎣", text, at: Date.now(), sys: true }) };
    }
    case "error":
      return { ...s, toast: { ok: false, text: String((m as Msg).text), at: now }, errAt: Date.now() };
    default:
      return s;
  }
}

const LAST_ROOM = "club-last-room";
function lastRoom(): string | null {
  try {
    return sessionStorage.getItem(LAST_ROOM);
  } catch {
    return null;
  }
}
function saveLastRoom(owner: string): void {
  try {
    sessionStorage.setItem(LAST_ROOM, owner);
  } catch {
    /* sin almacenamiento */
  }
}

/**
 * Si algo de la pantalla del club falla, no se cae toda la página: se vuelve a
 * armar sola (y regresas al mismo cuarto). Si falla muchas veces seguidas, se
 * muestra un aviso con un botón para reintentar.
 */
class ClubGuard extends Component<{ children: ReactNode }, { n: number; dead: boolean }> {
  state = { n: 0, dead: false };
  private fails: number[] = [];
  static getDerivedStateFromError(): null {
    return null;
  }
  componentDidCatch(err: unknown): void {
    console.error("[club]", err);
    const now = Date.now();
    this.fails = [...this.fails.filter((t) => now - t < 20_000), now];
    this.setState((st) => ({ n: st.n + 1, dead: this.fails.length >= 3 }));
  }
  render(): ReactNode {
    if (this.state.dead)
      return (
        <div className="ht-gate">
          <p>Algo falló en el club.</p>
          <button type="button" className="ht-primary" onClick={() => ((this.fails = []), this.setState((st) => ({ n: st.n + 1, dead: false })))}>
            Reintentar
          </button>
        </div>
      );
    return <Fragment key={this.state.n}>{this.props.children}</Fragment>;
  }
}

function dirOf(dx: number, dy: number): number {
  const k = ["0,-1", "1,-1", "1,0", "1,1", "0,1", "-1,1", "-1,0", "-1,-1"].indexOf(`${Math.sign(dx)},${Math.sign(dy)}`);
  return k < 0 ? 3 : k;
}

/** Hora del muelle (corre más rápido: un día dura 40 minutos) */
/** Reloj de la granja: hora del día y temporada */
/** «🍓 Fresa: le faltan 3 días…» (lo que le falta a un cultivo para cosecharse) */
function cropInfo(c: NonNullable<Room["crops"]>[string], greenhouse: boolean, farm: FarmStateMsg | null, skew: number): string {
  const crop = CROP_BY_ID[c.c];
  const name = crop ? `${crop.emoji} ${crop.name}` : "Cultivo";
  if (c.s >= 4) return `${name}: ¡ya está lista! Cosecha con ✋ Auto o 🌾 Cosechar`;
  const left = c.l ?? 0;
  if (left <= 0) return `${name}: estará lista al empezar el día siguiente`;
  const now = Date.now() + skew;
  const toNext = msToNextDay(now);
  // Si se riega todos los días (afuera), cada día crece uno
  const ms = toNext + (left - 1) * DAY_CYCLE_MS;
  const mins = Math.max(1, Math.round(ms / 60000));
  const when = mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60 ? `${mins % 60} min` : ""}`.trim() : `${mins} min`;
  const water = greenhouse ? "en el invernadero se riega solo" : c.w ? "hoy ya está regada ✓" : farm?.rain ? "hoy la riega la lluvia ✓" : "💧 hoy falta regarla";
  return `${name}: le ${left === 1 ? "falta 1 día" : `faltan ${left} días`} (≈ ${when} si la riegas cada día) · ${water}`;
}

function FarmClock({ farm, owner }: { farm: FarmStateMsg | null; owner: string | null }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <span className="ht-clock" title="Un día en la granja dura 40 minutos. Lo que esté regado crece al empezar el día siguiente.">
      {dayPart(now).icon} {gameClock(now)}
      {farm ? ` · ${farmDayText(farm)}` : ""}
      {owner ? ` · de ${owner}` : ""}
    </span>
  );
}

function MuelleClock() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const p = dayPart(now);
  return (
    <span className="ht-clock" title="Un día en el muelle dura 40 minutos. De 8 pm a 6 am salen los peces nocturnos.">
      {p.icon} {p.name} · {gameClock(now)}
    </span>
  );
}

/** Sonido de cada acción propia */
const SEND_SFX: Record<string, Parameters<typeof play>[0]> = {
  place: "place",
  pick: "pickup",
  use: "toggle",
  like: "like",
  emote: "pop",
  look: "dress",
  join: "door",
  say: "send",
  "room-set": "click",
  cancel: "click",
  kick: "click",
  daily: "click",
};

function useHotel(workerUrl: string, session: AlbumSession) {
  const [s, dispatch] = useReducer(reducer, initial);
  const ws = useRef<WebSocket | null>(null);
  // Último cuarto: si la página se recarga o algo falla y se vuelve a montar,
  // regresas al mismo cuarto (antes te mandaba al tuyo)
  const room = useRef<string | null>(lastRoom());
  useEffect(() => {
    let alive = true;
    let retry = 0;
    let opened = false;
    let timer: number | undefined;
    let ping: number | undefined;
    const open = () => {
      if (!alive) return;
      dispatch({ t: "status", status: "connecting" });
      const w = new WebSocket(`${workerUrl.replace(/^http/, "ws").replace(/\/+$/, "")}/hotel?session=${encodeURIComponent(session.token ?? "")}`);
      ws.current = w;
      w.onopen = () => {
        retry = 0;
        opened = true;
        ping = window.setInterval(() => w.readyState === WebSocket.OPEN && w.send('{"t":"ping"}'), 25_000);
        // Entra al último cuarto (o al suyo)
        w.send(JSON.stringify({ t: "join", room: room.current }));
      };
      w.onmessage = (ev) => {
        let m: Msg;
        try {
          m = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        if (m.t === "room") {
          room.current = (m.room as Room).owner;
          saveLastRoom(room.current);
        }
        // Sonidos (lo de uno mismo no suena, salvo compras y regalos)
        if (m.t === "say" && m.login !== session.login) play("msg");
        else if (m.t === "enter") play("enter");
        else if (m.t === "order-done") play(m.ok ? "coin" : "error");
        else if (m.t === "gift") play("gift");
        else if (m.t === "wave") play("pop");
        else if (m.t === "likes" && m.owner === session.login) play("like");
        else if (m.t === "error") play("error");
        // Con la mesa abierta, el sonido del premio lo pone la mesa (con su animación)
        else if (m.t === "cas-win" && !casinoPanelOpen()) play(Number(m.win) > Number(m.bet) ? "win" : Number(m.win) > 0 ? "coin" : "error");
        else if (m.t === "slot-big" && m.login !== session.login) play("coin");
        else if (m.t === "fs-big" && m.login !== session.login) play("coin");
        // La mina (monstruos, golpes…) va por su lado: no pasa por el estado de React
        if (typeof m.t === "string" && m.t.startsWith("mn-")) mineEmit(m as Msg & { t: string });
        if (typeof m.t === "string" && isRpgMsg(m.t)) rpgEmit(m as Msg & { t: string });
        if (typeof m.t === "string" && isKaraMsg(m.t)) karaEmit(m as Msg & { t: string });
        if (typeof m.t === "string" && isVoiceMsg(m.t)) voiceEmit(m as Msg & { t: string });
        if (typeof m.t === "string" && m.t.startsWith("ar-")) arcadeEmit(m as Msg & { t: string });
        if (m.t === "hello" || m.t === "catalog") {
          // Arte y cosas nuevas del streamer: las imágenes salen del servidor del club
          const custom = cleanCustom(m.custom);
          applyCustom(custom);
          const base = workerUrl.replace(/\/+$/, "");
          setArtSource((name) => (custom.art[name] ? `${base}/hotel/art/${name}.png?v=${custom.art[name]}` : name.startsWith("c_") ? null : undefined));
        }
        dispatch(m);
      };
      w.onclose = (ev) => {
        if (ping) window.clearInterval(ping);
        // (solo si es la conexión de ahora: una vieja que se cierra tarde no borra la nueva)
        if (ws.current === w) ws.current = null;
        if (!alive) return;
        // Baneado: no se vuelve a intentar (el aviso ya llegó)
        if (ev.code === 4004) {
          dispatch({ t: "status", status: "banned" });
          return;
        }
        if (ev.code === 4001 || ev.code === 4003) {
          window.dispatchEvent(new CustomEvent(SESSION_CLOSED_EVENT, { detail: ev.reason }));
          dispatch({ t: "status", status: "denied" });
          return;
        }
        // Si nunca pudo entrar, es la sesión; si ya estaba dentro, es un corte de internet:
        // se sigue intentando y se avisa (antes pedía iniciar sesión otra vez)
        dispatch({ t: "status", status: !opened && retry > 2 ? "denied" : "closed" });
        timer = window.setTimeout(open, Math.min(30_000, 1500 * 2 ** Math.min(retry++, 4)));
      };
    };
    open();
    return () => {
      alive = false;
      if (timer) window.clearTimeout(timer);
      if (ping) window.clearInterval(ping);
      ws.current?.close();
    };
  }, [workerUrl, session.token]);
  const send = (msg: Record<string, unknown>) => {
    if (ws.current?.readyState !== WebSocket.OPEN) return;
    ws.current.send(JSON.stringify(msg));
    // Lo que uno hace suena al momento (sin esperar al servidor)
    const sfx = SEND_SFX[String(msg.t)];
    if (sfx) play(sfx);
  };
  // Caminar: si tocan muy seguido, se manda solo la última casilla (el servidor
  // ignora lo que llega antes de 120 ms y se perdería justo el último toque)
  const lastMove = useRef(0);
  const nextMove = useRef<{ x: number; y: number; free?: Set<string> } | null>(null);
  const moveTimer = useRef<number | undefined>(undefined);
  const sRef = useRef(s);
  sRef.current = s;
  const moveQ = useRef(0);
  const predGrid = useRef<{ room: Room | null; g: ReturnType<typeof gridOf> | null }>({ room: null, g: null });
  /**
   * Predicción: el propio avatar empieza a caminar YA (sin esperar la ida y
   * vuelta al servidor), con las mismas reglas que usa el servidor: termina el
   * paso que va dando y desde esa casilla sale en línea recta. `free` dice qué
   * casillas se pueden pisar; si la línea no llega, no se predice.
   */
  const predict = (x: number, y: number, extra: Set<string>, q: number) => {
    const st = sRef.current;
    const me = st.me?.login;
    const av = me ? st.avatars[me] : null;
    if (!av || !st.room) return;
    const now = performance.now();
    const base = isMineFloor(st.room.owner) ? MINE_STEP_MS : STEP_MS;
    const step = RUN.on ? Math.round(base * 0.58) : base;
    const ostep = av.step ?? base;
    let from: [number, number] = [av.x, av.y];
    let lead: [number, number] | null = null;
    let t0 = now;
    if (av.path.length) {
      const k = Math.max(0, Math.floor((now - av.t0) / ostep));
      if (k < av.path.length) {
        lead = av.path[k];
        from = k === 0 ? [av.x, av.y] : av.path[k - 1];
        t0 = av.t0 + k * ostep;
      } else from = av.path[av.path.length - 1];
    }
    if (lead && step !== ostep) t0 = now - ((now - t0) / ostep) * step;
    const [sx, sy] = lead ?? from;
    let tail: Array<[number, number]> | null = [];
    if (sx !== x || sy !== y) {
      if (predGrid.current.room !== st.room) predGrid.current = { room: st.room, g: gridOf(st.room) };
      const occ = new Set(extra);
      for (const o of Object.values(st.avatars)) if (o.login !== me) {
        const e = o.path.length ? o.path[o.path.length - 1] : [o.x, o.y];
        occ.add(`${e[0]},${e[1]}`);
      }
      tail = straightPath(predGrid.current.g!, { x: sx, y: sy }, { x, y }, occ);
    }
    if (!tail) return;
    const path: Array<[number, number]> = lead ? [lead, ...tail] : tail;
    if (!path.length) return;
    dispatch({ t: "walk", login: me, from, path, elapsed: now - t0, sit: -1, step, pred: true, q } as unknown as Msg);
  };
  const sendMove = (x: number, y: number, free?: Set<string>) => {
    lastMove.current = Date.now();
    const q = ++moveQ.current;
    if (free) predict(x, y, free, q);
    send({ t: "move", x, y, q, ...(RUN.on ? { run: true } : {}), ...(free ? { p: 1 } : {}) });
  };
  const moveTo = (x: number, y: number, free?: Set<string>) => {
    // (mientras rueda en una voltereta no se interrumpe)
    const wait = Math.max((free ? 90 : 140) - (Date.now() - lastMove.current), RUN.busyUntil - Date.now());
    if (wait <= 0 && !moveTimer.current) {
      sendMove(x, y, free);
      return;
    }
    nextMove.current = { x, y, free };
    if (moveTimer.current) return;
    moveTimer.current = window.setTimeout(() => {
      moveTimer.current = undefined;
      const m = nextMove.current;
      nextMove.current = null;
      if (!m) return;
      sendMove(m.x, m.y, m.free);
    }, Math.max(0, wait));
  };
  return { s, send, moveTo, nextQ: () => ++moveQ.current, dispatchWalk: (m: Record<string, unknown>) => dispatch(m as unknown as Msg), toast: (ok: boolean, text: string) => dispatch({ t: "toast", ok, text }), localBite: (on: boolean) => dispatch({ t: "fs-local-bite", on }),
    fishReset: () => dispatch({ t: "fs-reset" }),
    clearAnnounce: () => dispatch({ t: "announce-done" }),
    clearBuying: () => dispatch({ t: "fs-buying", item: null }),
    clearFarmBuying: () => dispatch({ t: "fm-buying", item: null }),
    setItemOn: (uid: number, on: boolean) => dispatch({ t: "item", uid, on }),
  };
}

/**
 * Correr: Shift (dejándolo apretado), el botón 🏃 (se queda prendido) o el joystick
 * empujado hasta la orilla. Gasta aguante; cuando se acaba hay que recuperar un poco.
 */
export const RUN = { on: false, shift: false, toggle: false, joy: false, stamina: 100, tired: false, busyUntil: 0 };
/** Aguante que gasta una voltereta */
const ROLL_COST = 20;
/** Flechas y WASD: hacia dónde de la pantalla (en casillas) */
const KEYDIR: Record<string, [number, number]> = { arrowup: [-1, -1], w: [-1, -1], arrowdown: [1, 1], s: [1, 1], arrowleft: [-1, 1], a: [-1, 1], arrowright: [1, -1], d: [1, -1] };

// ════════════════════ página ════════════════════

type Panel = "shop" | "wardrobe" | "rooms" | "inventory" | "storage" | "char" | "community" | "auction" | "season" | "settings" | "player" | "mod" | "map" | "quests" | "skills" | "menu" | null;
type Game = "rl" | "bj" | { slot: number } | { arcade: string | null } | "fish" | "market" | "tackle" | "dex" | null;

/**
 * Justo después de cerrar una ventanita, el cuarto ignora los toques un momento:
 * en celular el mismo toque (o un «clic fantasma») podía caer en el cuarto de
 * abajo y hacer caminar, abrir la tarjeta de alguien o la mesa de un juego.
 */
let tapBlockUntil = 0;
const blockTaps = () => {
  tapBlockUntil = performance.now() + 450;
};
const inRect = (x: number, y: number, r: { x: number; y: number; w: number; d: number }) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.d;

/**
 * Dónde pararse para lanzar a la casilla de agua (tx, ty): junto al agua, a 3
 * casillas o menos. Si ya estás en un buen lugar, ahí mismo; si no, el más cercano.
 */
function fishingSpot(room: Room, tx: number, ty: number, from: [number, number], others: Set<string>): [number, number] | null {
  const g = gridOf(room);
  const water = new Set(room.noWalk ?? []);
  const ok = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= g.w || y >= g.d || g.blocked.has(`${x},${y}`)) return false;
    if (Math.max(Math.abs(tx - x), Math.abs(ty - y)) > 3) return false;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if ((dx || dy) && water.has(`${x + dx},${y + dy}`)) return true;
    return false;
  };
  if (ok(from[0], from[1])) return from;
  const cands: Array<{ p: [number, number]; d: number }> = [];
  for (let x = tx - 3; x <= tx + 3; x++)
    for (let y = ty - 3; y <= ty + 3; y++) {
      if (!ok(x, y)) continue;
      // Cerca del agua elegida y de donde estás; mejor donde no haya nadie
      cands.push({ p: [x, y], d: Math.hypot(x - tx, y - ty) * 2 + Math.hypot(x - from[0], y - from[1]) + (others.has(`${x},${y}`) ? 50 : 0) });
    }
  cands.sort((a, b) => a.d - b.d);
  // La primera a la que se pueda llegar caminando
  for (const c of cands) if (findPath(g, { x: from[0], y: from[1] }, { x: c.p[0], y: c.p[1] })) return c.p;
  return null;
}

/** Todos los gestos (los de pareja primero) */
const GESTURES: Array<{ kind: string; label: string; icon: string; pair: boolean }> = EMOTE_LIST.map((e) => ({ kind: e.kind, label: e.name, icon: e.icon, pair: !!e.pair }));
/** Los que van a la mano en la barra de acciones (los demás, en «Más gestos») */
const QUICK_GESTURES = new Set(["wave", "hug", "kiss", "dance", "laugh"]);

/** Las teclas del juego (se enseñan en el menú) */
const HOTKEYS: Array<[string, string]> = [
  ["WASD / flechas", "Caminar (déjalas apretadas)"],
  ["Shift", "Correr (gasta aguante)"],
  ["Q", "Voltereta: esquiva los golpes"],
  ["Enter", "Escribir en el chat"],
  ["1…9", "Barra de acciones"],
  ["C", "Personaje: equipo y atributos"],
  ["I", "Inventario"],
  ["Z X V N", "Barra rápida (comida y pociones)"],
  ["K", "Habilidades"],
  ["L", "Misiones"],
  ["M", "Mapa"],
  ["O", "Social"],
  ["U", "Amigos y gremio"],
  ["Y", "Mercado entre jugadores"],
  ["T", "Temporada: ranking del mes"],
  ["/w usuario texto", "Mensaje privado (/r responde · /g al gremio)"],
  ["P", "Tienda"],
  ["B", "Decorar / construir"],
  ["F", "Centrar la cámara"],
  ["+ / −", "Acercar / alejar"],
  ["Esc", "Cerrar ventanas / menú"],
];

/** Habilidades fuera de la mina: gestos y caras (la clase de minero se ve en la mina) */
function SkillsPanel({ onUse }: { onUse: (kind: string) => void }) {
  return (
    <div className="hud-skills">
      <h3 className="gm-h">Con alguien</h3>
      <p className="hud-skills__note">Párate junto a otra persona (a un paso). Sin nadie cerca, lo haces al aire. También desde su tarjeta (tócala).</p>
      <div className="hud-skills__grid">
        {GESTURES.filter((g) => g.pair).map((g) => (
          <button key={g.kind} type="button" className="hud-skill" onClick={() => onUse(g.kind)}>
            <span>{g.icon}</span>
            <b>{g.label}</b>
          </button>
        ))}
      </div>
      <h3 className="gm-h">Gestos</h3>
      <div className="hud-skills__grid">
        {GESTURES.filter((g) => !g.pair).map((g) => (
          <button key={g.kind} type="button" className="hud-skill" onClick={() => onUse(g.kind)}>
            <span>{g.icon}</span>
            <b>{g.label}</b>
          </button>
        ))}
      </div>
      <h3 className="gm-h">Caras</h3>
      <div className="hud-skills__grid">
        {EXPRESSIONS.map((e) => (
          <button key={e.id} type="button" className="hud-skill" onClick={() => onUse(`x_${e.id}`)}>
            <span>{e.icon}</span>
            <b>{e.name}</b>
          </button>
        ))}
      </div>
      <p className="hud-skills__note">⛏️ Tu clase de minero (guerrero, mago…) y su árbol de habilidades se abren en la mina con la tecla K.</p>
    </div>
  );
}

/** Nombre de lo que se pidió (compras, regalos y la recompensa diaria) */
function orderLabel(o: Order, cur: string): string {
  if (o.kind === "daily") return `Recompensa diaria (+${o.price.toLocaleString("es-MX")} ${cur})`;
  const name = ITEM_BY_ID[o.item]?.name ?? o.item;
  return o.kind === "gift" ? `${name} · regalo para ${o.toName ?? o.to}` : name;
}

export default function ClubApp({
  workerUrl,
  session,
  login,
  onLogout,
}: {
  workerUrl: string;
  session: AlbumSession | null;
  login: ReactNode;
  onLogout: () => void;
}) {
  // Colores del club en toda la página (también en las hojas que se abren encima)
  useEffect(() => {
    document.body.classList.add("club-mode");
    // En el club no hay zoom con los dedos ni al escribir: la pantalla siempre es el juego
    const vp = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const before = vp?.content ?? null;
    if (vp && before && !before.includes("maximum-scale")) vp.content = `${before}, maximum-scale=1.0`;
    return () => {
      document.body.classList.remove("club-mode");
      if (vp && before !== null) vp.content = before;
    };
  }, []);
  // Sin el menú del navegador (inspeccionar, copiar, pegar…) en todo el club.
  // Solo se deja en los campos de texto, para poder pegar en el chat.
  useEffect(() => {
    const block = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && t.closest("input, textarea, [contenteditable='true']")) return;
      e.preventDefault();
    };
    document.addEventListener("contextmenu", block);
    return () => document.removeEventListener("contextmenu", block);
  }, []);
  const [menu, setMenu] = useState(false);
  return (
    <div className={`club ${session?.token ? "is-game" : ""}`}>
      <header className="club-bar">
        <span className="club-logo" aria-label="Zedria Online">
          <span className="club-logo__mark" aria-hidden>
            ZO
          </span>
          <span className="club-logo__name">
            Zedria <em>Online</em>
          </span>
        </span>
        {session?.token && (
          <button type="button" className="club-bar__me" onClick={() => setMenu(true)}>
            {session.avatar ? <img src={session.avatar} alt="" /> : <Ico name="user" size={16} />}
            <span>{session.name}</span>
          </button>
        )}
      </header>
      {!session?.token ? (
        <div className="ht-gate">
          <div className="ht-gate__art" aria-hidden>
            <GatePreview />
          </div>
          <h1>Zedria Online</h1>
          <p>Explora el reino, baja a la mina, pelea con jefes, arma tu casa y juega con el chat en vivo. Entra con tu cuenta para empezar.</p>
          {login}
        </div>
      ) : (
        <ClubGuard>
          <HotelInside workerUrl={workerUrl} session={session} onLogout={onLogout} />
        </ClubGuard>
      )}
      {menu && session && (
        <Sheet title={session.name} onClose={() => setMenu(false)}>
          <div className="ht-rooms">
            <button type="button" className="ht-roomrow" onClick={() => (setMenu(false), onLogout())}>
              <Ico name="logout" size={18} />
              <span className="ht-roomrow__name">
                <b>Cerrar sesión</b>
                <small>En este navegador</small>
              </span>
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function GatePreview() {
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
    drawAvatar(g, { ...DEFAULT_LOOK, hair: "hair_spiky", hairColor: 2, top: "top_hoodie", topColor: 9 }, 22, 70, 3, 0);
    drawAvatar(g, { ...DEFAULT_LOOK, skin: 2, hair: "hair_long", hairColor: 0, top: "top_stripes", topColor: 5, bottom: "bottom_skirt", bottomColor: 8 }, 52, 72, 4, 0);
    g.restore();
  });
  return <canvas ref={ref} width={230} height={230} />;
}

function HotelInside({ workerUrl, session, onLogout }: { workerUrl: string; session: AlbumSession; onLogout: () => void }) {
  const { s, send, moveTo, nextQ, dispatchWalk, toast, localBite, fishReset, clearBuying, clearFarmBuying, setItemOn, clearAnnounce } = useHotel(workerUrl, session);
  const [panel, setPanel] = useState<Panel>(null);
  const [roomsTab, setRoomsTab] = useState<"people" | "farms">("people");
  const openFarms = () => (send({ t: "rooms" }), setRoomsTab("farms"), setPanel("rooms"));
  const [edit, setEdit] = useState(false);
  /** Colocando un mueble del inventario, o moviendo uno puesto */
  const [placing, setPlacing] = useState<{ id: string; r: Rot; uid?: number } | null>(null);
  /** Administradores en una zona: pincel de terreno (undefined: apagado) */
  const [zoneBrush, setZoneBrush] = useState<ZoneBrush | undefined>(undefined);
  const brushQ = useRef<{ cells: Array<[number, number]>; t: number | null }>({ cells: [], t: null });
  const reliefStroke = useRef<{ done: Set<string>; at: number }>({ done: new Set(), at: 0 });
  const lastBrush = useRef<ZoneBrush>({ mode: "paint", floor: "floor_grass", size: 1 });
  const [selected, setSelected] = useState<number | null>(null);
  /** Celular: dónde quedaría lo que pones (se confirma tocando otra vez o con «✓») */
  const [pendingAt, setPending] = useState<[number, number] | null>(null);
  /** Lo último que hiciste construyendo (para deshacer) */
  type Undo = { k: "place"; id: string; x: number; y: number; r: Rot } | { k: "move"; uid: number; x: number; y: number; r: Rot } | { k: "pick"; id: string; x: number; y: number; r: Rot } | { k: "layer"; uid: number; z: number } | { k: "shift"; uid: number; o: number } | { k: "batch"; list: Undo[] };
  /** Un trazo (arrastrar caminos o un rectángulo) se deshace de una vez */
  const stroke = useRef<{ k: "batch"; list: Undo[] } | null>(null);
  const undoStack = useRef<Undo[]>([]);
  const redoStack = useRef<Undo[]>([]);
  const [undoN, setUndoN] = useState(0);
  const [redoN, setRedoN] = useState(0);
  const pushUndo = (u: Undo, fresh = true) => {
    undoStack.current.push(u);
    if (undoStack.current.length > 50) undoStack.current.shift();
    // Algo nuevo: ya no se puede rehacer lo deshecho
    if (fresh) redoStack.current = [];
    setUndoN(undoStack.current.length);
    setRedoN(redoStack.current.length);
  };
  /** Construir: rejilla en el piso (se prende/apaga con G) */
  const [showGrid, setShowGrid] = useState(() => {
    try {
      return localStorage.getItem("ht-grid") !== "0";
    } catch {
      return true;
    }
  });
  /** Menú del clic derecho (sobre algo puesto) */
  const [ctxMenu, setCtxMenu] = useState<{ uid: number; px: number; py: number } | null>(null);
  /** Casilla bajo el puntero (para el cuentagotas con la tecla C) */
  const hoverTile = useRef<[number, number] | null>(null);
  const coarse = useMemo(() => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches, []);
  const phone = usePhone();
  const [text, setText] = useState("");
  const [card, setCard] = useState<string | null>(null);
  const [giftTo, setGiftTo] = useState("");
  const [showLog, setShowLog] = useState(false);
  const [showGestures, setShowGestures] = useState(false);
  const [sound, setSound] = useState(soundOn());
  const [gfx, setGfx] = useState<Gfx>(graphics());
  const [game, setGame] = useState<Game>(null);
  /** Pesca: a qué casilla de agua se lanza y dónde hay que pararse */
  const [fishAt, setFishAt] = useState<{ x: number; y: number; sx: number; sy: number } | null>(null);
  const me = session.login;
  const closeLog = () => {
    blockTaps();
    setShowLog(false);
  };
  // Al cerrar cualquier ventana (hoja, mesa del casino, gestos), lo mismo
  const anyOpen = !!panel || !!game || showLog || showGestures;
  useEffect(() => {
    if (!anyOpen) blockTaps();
  }, [anyOpen]);
  // Esc cierra lo que esté abierto encima del cuarto (las hojas ya se cierran solas)
  const escRef = useRef<() => boolean>(() => false);
  escRef.current = () => {
    if (panel) return false;
    if (showGestures) return setShowGestures(false), true;
    if (game) return setGame(null), true;
    if (showLog) return setShowLog(false), true;
    return false;
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape" && escRef.current()) e.preventDefault();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  const cur = s.currency.toLowerCase();
  const muted = s.mutedUntil > Date.now();

  // ════ Controles: caminar dejando la tecla (o con el joystick), correr y aguante ════
  // Flechas / WASD caminan seguido hacia esa dirección de la pantalla (dos juntas: en
  // diagonal); Shift corre. En celular, el joystick de abajo a la izquierda.
  const held = useRef(new Set<string>());
  const joy = useRef<[number, number] | null>(null);
  const aim = useRef<{ x: number; y: number; d: string } | null>(null);
  const [stamina, setStamina] = useState(100);
  const [runToggle, setRunToggle] = useState(false);
  RUN.toggle = runToggle;
  const gridRef = useRef<{ room: Room | null; g: ReturnType<typeof gridOf> | null }>({ room: null, g: null });
  const ctl = useRef({ s, edit, panel, game, me, moveTo });
  ctl.current = { s, edit, panel, game, me, moveTo };
  /**
   * Tocar algo con menú (o que hace algo) desde lejos: primero caminas hasta su lado y
   * al llegar se abre. Si ya estás junto, de inmediato. Otro clic o caminar con teclas lo cancela.
   */
  const pendingAct = useRef<{ x: number; y: number; w: number; d: number; run: () => void; at: number; reach: number } | null>(null);
  const distRect = (px: number, py: number, r: { x: number; y: number; w: number; d: number }) => {
    const dx = px < r.x ? r.x - px : px >= r.x + r.w ? px - (r.x + r.w - 1) : 0;
    const dy = py < r.y ? r.y - py : py >= r.y + r.d ? py - (r.y + r.d - 1) : 0;
    return Math.max(dx, dy);
  };
  const approach = (x: number, y: number, w: number, d: number, run: () => void, reach = 1) => {
    const { s: st, me: who, moveTo: go } = ctl.current;
    const av = st.avatars[who];
    if (!av) return run();
    const p = avPos(av, performance.now());
    const end = av.path.length ? av.path[av.path.length - 1] : [av.x, av.y];
    const r = { x, y, w, d };
    // ya estás junto (o ya vas llegando a su lado)
    if (!p.moving && distRect(Math.round(p.x), Math.round(p.y), r) <= reach) {
      pendingAct.current = null;
      return run();
    }
    pendingAct.current = { x, y, w, d, run, at: performance.now(), reach };
    play("click");
    if (distRect(end[0], end[1], r) > reach) go(x + Math.floor((w - 1) / 2), y + Math.floor((d - 1) / 2));
  };
  const approachItem = (it: Placed, run: () => void, reach = 1) => {
    const def = furniDef(it.id);
    const [w, d] = def ? rotSize(def, it.r) : [1, 1];
    approach(it.x, it.y, w, d, run, reach);
  };
  useEffect(() => {
    const id = window.setInterval(() => {
      const pa = pendingAct.current;
      if (!pa) return;
      const { s: st, me: who } = ctl.current;
      const av = st.avatars[who];
      const now = performance.now();
      if (!av || now - pa.at > 25_000) {
        pendingAct.current = null;
        return;
      }
      const p = avPos(av, now);
      const near = distRect(Math.round(p.x), Math.round(p.y), pa) <= pa.reach;
      if (near && (!p.moving || distRect(Math.round(p.x), Math.round(p.y), pa) <= Math.max(0, pa.reach - 1) || !av.path.length)) {
        pendingAct.current = null;
        pa.run();
        return;
      }
      // Ya no camina y no llegó: no hay paso hasta allá
      if (!p.moving && !near && now - pa.at > 900) {
        pendingAct.current = null;
        toast(false, "🚧 No puedes llegar hasta ahí");
      }
    }, 90);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const runNow = () => {
    RUN.on = (RUN.shift || RUN.toggle || RUN.joy) && !RUN.tired;
  };
  const walkTick = (force: boolean) => {
    const { s: st, edit: ed, panel: pn, game: gm, me: who, moveTo: go } = ctl.current;
    const room = st.room;
    if (!room || ed || pn || gm) return;
    let dx = 0;
    let dy = 0;
    if (joy.current) [dx, dy] = joy.current;
    else {
      for (const k of held.current) {
        const v = KEYDIR[k];
        if (v) (dx += v[0]), (dy += v[1]);
      }
      dx = Math.sign(dx);
      dy = Math.sign(dy);
    }
    if (!dx && !dy) return;
    pendingAct.current = null; // caminar a mano cancela lo que ibas a hacer
    const av = st.avatars[who];
    if (!av) return;
    if (gridRef.current.room !== room) gridRef.current = { room, g: gridOf(room) };
    const grid = gridRef.current.g!;
    const [RW, RD] = roomSize(room);
    const free = (x: number, y: number) => x >= 0 && y >= 0 && x < RW && y < RD && !grid.blocked.has(`${x},${y}`);
    const now = performance.now();
    const step = av.step ?? STEP_MS;
    const t = av.path.length ? (now - av.t0) / step : 0;
    const k = Math.min(av.path.length, Math.max(0, Math.floor(t)));
    const from: [number, number] = av.path.length && t < av.path.length ? av.path[k] : av.path.length ? av.path[av.path.length - 1] : [av.x, av.y];
    // Hasta 3 casillas hacia allá en línea recta, con las mismas reglas que el
    // servidor (si la diagonal está tapada, se resbala por un lado)
    const occ = new Set<string>();
    for (const o of Object.values(st.avatars)) if (o.login !== who) {
      const e = o.path.length ? o.path[o.path.length - 1] : [o.x, o.y];
      occ.add(`${e[0]},${e[1]}`);
    }
    void free;
    const tryDir = (ex: number, ey: number): [number, number] | null => {
      for (let i = 3; i >= 1; i--) {
        const tx = from[0] + ex * i;
        const ty = from[1] + ey * i;
        if (straightPath(grid, { x: from[0], y: from[1] }, { x: tx, y: ty }, occ)) return [tx, ty];
      }
      return null;
    };
    const to = tryDir(dx, dy) ?? (dx && dy ? tryDir(dx, 0) ?? tryDir(0, dy) : null);
    if (!to) return;
    const left = av.path.length ? av.t0 + av.path.length * step - now : 0;
    const d = `${dx},${dy},${RUN.on ? 1 : 0}`;
    const same = aim.current && aim.current.d === d && aim.current.x === to[0] && aim.current.y === to[1];
    if (!force && same && left > step * 1.4) return;
    aim.current = { x: to[0], y: to[1], d };
    go(to[0], to[1], new Set());
  };
  const walkStop = () => {
    aim.current = null;
    const { s: st, me: who, moveTo: go } = ctl.current;
    const av = st.avatars[who];
    if (!av || !av.path.length) return;
    const step = av.step ?? STEP_MS;
    const t = (performance.now() - av.t0) / step;
    if (t >= av.path.length - 1) return;
    const k = Math.max(0, Math.floor(t));
    const [x, y] = av.path[k];
    // se detiene en la casilla que va pisando (también sin esperar al servidor)
    go(x, y, new Set());
  };
  /** Voltereta (Q o el botón en celular): hacia donde caminas o hacia donde miras */
  const lastRoll = useRef(0);
  const doRoll = () => {
    const { s: st, edit: ed, panel: pn, game: gm, me: who } = ctl.current;
    if (!st.room || ed || pn || gm) return;
    const av = st.avatars[who];
    if (!av) return;
    const now = performance.now();
    if (now - lastRoll.current < 540) return;
    if (RUN.stamina < ROLL_COST) {
      toast(false, "💨 Sin aliento: espera a recuperar aguante");
      return;
    }
    let dx = 0;
    let dy = 0;
    if (joy.current) [dx, dy] = joy.current;
    else {
      for (const k of held.current) {
        const v = KEYDIR[k];
        if (v) (dx += v[0]), (dy += v[1]);
      }
      dx = Math.sign(dx);
      dy = Math.sign(dy);
    }
    if (!dx && !dy) [dx, dy] = DIRS[avPos(av, now).dir] ?? [1, 1];
    lastRoll.current = now;
    RUN.stamina = Math.max(0, RUN.stamina - ROLL_COST);
    setStamina(Math.round(RUN.stamina));
    play("send");
    aim.current = null;
    RUN.busyUntil = Date.now() + 250;
    const rq = nextQ();
    // Rueda YA en tu pantalla (las mismas reglas que el servidor: desde la
    // casilla que va pisando, hasta 2 casillas, sin cortar esquinas)
    if (st.room) {
      if (gridRef.current.room !== st.room) gridRef.current = { room: st.room, g: gridOf(st.room) };
      const grid = gridRef.current.g!;
      const occ = new Set<string>();
      for (const o of Object.values(st.avatars)) if (o.login !== who) {
        const e = o.path.length ? o.path[o.path.length - 1] : [o.x, o.y];
        occ.add(`${e[0]},${e[1]}`);
      }
      const free = (x: number, y: number) => x >= 0 && y >= 0 && x < grid.w && y < grid.d && !grid.blocked.has(`${x},${y}`) && !grid.seats.has(`${x},${y}`) && !occ.has(`${x},${y}`);
      const step = av.step ?? STEP_MS;
      const k = av.path.length ? Math.floor((now - av.t0) / step) : -1;
      let [x, y] = av.path.length && k < av.path.length ? av.path[Math.max(0, k)] : av.path.length ? av.path[av.path.length - 1] : [av.x, av.y];
      const sx = x;
      const sy = y;
      const path: Array<[number, number]> = [];
      for (let i = 0; i < 2; i++) {
        if (!free(x + dx, y + dy) || (dx && dy && (!free(x + dx, y) || !free(x, y + dy)))) break;
        if (grid.h && (!stepOk(grid, x, y, x + dx, y + dy) || (dx && dy && (!stepOk(grid, x, y, x + dx, y) || !stepOk(grid, x, y, x, y + dy))))) break;
        x += dx;
        y += dy;
        path.push([x, y]);
      }
      if (path.length) dispatchWalk({ t: "walk", login: who, from: [sx, sy], path, sit: -1, elapsed: 0, step: 115, roll: true, pred: true, q: rq });
    }
    send({ t: "roll", dx, dy, p: 1, q: rq });
  };
  const walkRef = useRef({ walkTick, walkStop, doRoll });
  walkRef.current = { walkTick, walkStop, doRoll };
  useEffect(() => {
    const typing = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
    };
    const down = (e: KeyboardEvent) => {
      if (e.key === "Shift") (RUN.shift = true), runNow();
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const { edit: ed, panel: pn, game: gm, s: st } = ctl.current;
      const k = e.key.toLowerCase();
      if (k === "q" && !ed && !pn && !gm && !e.repeat) {
        e.preventDefault();
        walkRef.current.doRoll();
        return;
      }
      if (ed || pn || gm || isMine(st.room?.owner)) return; // (la mina camina con sus propias teclas)
      if (!KEYDIR[k]) return;
      e.preventDefault();
      if (held.current.has(k)) return;
      held.current.add(k);
      walkRef.current.walkTick(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "Shift") (RUN.shift = false), runNow();
      const k = e.key.toLowerCase();
      if (!held.current.has(k)) return;
      held.current.delete(k);
      if (held.current.size) walkRef.current.walkTick(true);
      else if (!joy.current) walkRef.current.walkStop();
    };
    const blur = () => {
      held.current.clear();
      RUN.shift = false;
      runNow();
    };
    const walkId = window.setInterval(() => walkRef.current.walkTick(false), 70);
    // Aguante: correr lo gasta, caminar o estar parado lo recupera
    let last = performance.now();
    const stamId = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      const { s: st, me: who } = ctl.current;
      const av = st.avatars[who];
      const moving = !!av && avPos(av, now).moving;
      const running = moving && !!av?.step && av.step < (isMineFloor(st.room?.owner) ? MINE_STEP_MS : STEP_MS) * 0.8;
      const before = RUN.stamina;
      RUN.stamina = Math.max(0, Math.min(100, RUN.stamina + (running ? -20 : moving ? 12 : 22) * dt));
      if (RUN.stamina <= 0) RUN.tired = true;
      else if (RUN.tired && RUN.stamina >= 35) RUN.tired = false;
      runNow();
      if (Math.round(before) !== Math.round(RUN.stamina)) setStamina(Math.round(RUN.stamina));
    }, 100);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.clearInterval(walkId);
      window.clearInterval(stamId);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onJoy = (d: [number, number] | null, run: boolean) => {
    RUN.joy = run && !!d;
    runNow();
    const had = !!joy.current;
    joy.current = d;
    if (d) walkRef.current.walkTick(!had);
    else if (had && !held.current.size) walkRef.current.walkStop();
  };

  useEffect(() => {
    if (!s.toast?.text) return;
    const t = window.setTimeout(() => toast(true, ""), 4500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.toast?.at]);

  // Al salir del casino se cierran sus mesas
  const inCasino = s.room?.owner === CASINO_ROOM;
  useEffect(() => {
    if (!inCasino) setGame(null);
  }, [inCasino]);
  // Lo mismo con el muelle (y al entrar se pide el estado de la pesca)
  const inMuelle = s.room?.owner === MUELLE_ROOM;
  useEffect(() => {
    if (!inMuelle) setFishAt(null);
    if (!inMuelle && (game === "fish" || game === "market" || game === "tackle" || game === "dex")) setGame(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inMuelle]);
  // Al cerrar la ventana de pesca se recoge la caña: lo que estaba pasando se olvida
  useEffect(() => {
    if (game !== "fish") fishReset();
    // Al abrir cualquier ventana del muelle se pide el estado al día (precios,
    // pez del día, día/noche, configuración del streamer…)
    if (game === "fish" || game === "market" || game === "tackle" || game === "dex") send({ t: "fs-state" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);
  // Si la app del streamer se abre o se cierra, la tienda lo sabe al momento
  const fishView = s.fish && s.fish.online !== s.hostOnline ? { ...s.fish, online: s.hostOnline } : s.fish;
  // «Cobrando…» no se queda para siempre (la compra igual llega cuando la app la cobre)
  useEffect(() => {
    if (!s.fishBuying) return;
    const t = window.setTimeout(clearBuying, 15_000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.fishBuying]);
  // Aviso cuando cae la noche o amanece en el muelle (cambian los peces)
  useEffect(() => {
    if (!inMuelle) return;
    let t = 0;
    const arm = () => {
      t = window.setTimeout(() => {
        const night = isNight(Date.now() + 1000);
        play(night ? "door" : "open");
        toast(true, night ? "🌙 Cae la noche en el muelle: salen los peces nocturnos" : "🌅 Amanece en el muelle: vuelven los peces de día");
        arm();
      }, msToSwitch(Date.now()) + 200);
    };
    arm();
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inMuelle]);
  // ── Granja ──
  // Misiones: se piden al llegar (y el servidor avisa cuando avanzan)
  const askedQs = useRef(false);
  useEffect(() => {
    if (s.room && !askedQs.current) {
      askedQs.current = true;
      send({ t: "qs-get" });
    }
  }, [s.room]);
  // Mundo abierto: al cambiar de lugar, fundido y el nombre del lugar
  const [zoneFx, setZoneFx] = useState<{ name: string; sub: string; at: number } | null>(null);
  const lastOwner = useRef<string | null>(null);
  useEffect(() => {
    const o = s.room?.owner ?? null;
    if (!o || o === lastOwner.current) return;
    lastOwner.current = o;
    if (isMineFloor(o)) return; // los pisos de la mina tienen su propio letrero
    const z = WORLD_BY_ID[o];
    const wz = WILD[o];
    setZoneFx({ name: s.room!.name, sub: `${z ? z.desc : ""}${wz ? `${z ? " · " : ""}Monstruos de nivel ${wz.lv[0]} a ${wz.lv[1]}` : ""}`, at: Date.now() });
    const t = window.setTimeout(() => setZoneFx(null), 2800);
    return () => window.clearTimeout(t);
  }, [s.room?.owner]);
  const nearQuestGiver = (() => {
    const av = s.avatars[me];
    if (!av || !s.room) return false;
    const p = avPos(av, performance.now());
    return s.room.items.some((i) => (i.id === "wd_qboard" || NPC_BY_ID[i.id]?.role === "quest") && Math.max(Math.abs(i.x - Math.round(p.x)), Math.abs(i.y - Math.round(p.y))) <= 2);
  })();
  // Pantalla completa: la del navegador (toda la página, para que los avisos sigan
  // viéndose) y el juego ocupa toda la ventana; si el navegador no deja, solo lo segundo
  const rootRef = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => {
      if (!document.fullscreenElement && document.body.dataset.htFs === "1") {
        // Salió con Esc
        delete document.body.dataset.htFs;
        document.body.classList.remove("ht-fullwin");
        setFull(false);
      }
    };
    document.addEventListener("fullscreenchange", on);
    return () => {
      document.removeEventListener("fullscreenchange", on);
      document.body.classList.remove("ht-fullwin");
    };
  }, []);
  const toggleFull = () => {
    if (full) {
      document.body.classList.remove("ht-fullwin");
      delete document.body.dataset.htFs;
      setFull(false);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      return;
    }
    document.body.classList.add("ht-fullwin");
    setFull(true);
    const el = document.documentElement;
    if (el.requestFullscreen)
      el.requestFullscreen()
        .then(() => (document.body.dataset.htFs = "1"))
        .catch(() => undefined);
  };
  const inFarm = isFarm(s.room?.owner);
  const inGreenhouse = isGreenhouse(s.room?.owner);
  const myFarm = s.room?.owner === farmId(me) || s.room?.owner === greenhouseId(me);
  const [farmTool, setFarmTool] = useState<FarmTool>("walk");
  const [farmSeed, setFarmSeed] = useState("");
  const [farmFert, setFarmFert] = useState<FertId | null>(null);
  const [farmPanel, setFarmPanel] = useState<FarmPanelId | null>(null);
  // La mina: monstruos, controles de pelea y sus ventanas
  const vr = useVoiceRoom({ room: s.room, me, send, toast });
  const kara = useKaraoke({ room: s.room, me, avatars: s.avatars, send, toast, vr });
  const mine = useMine({ room: s.room, avatars: s.avatars, me, send, moveTo, toast, setItemOn, balance: s.wallet.balance, cur, busy: !!panel || edit || !!game || !!farmPanel, onInv: () => setPanel((p) => (p === "inventory" ? null : "inventory")) });
  // El aventurero (vida, estamina, mochila, equipo, grupo e intercambios) en todo el club
  const rpg = useRpg(send, s.status === "online" ? s.room?.owner ?? null : null);
  // Que las piezas del HUD de cada lugar no se encimen
  useHudGuard();
  const vitals = useVitalsNow(rpg.vit, isMineFloor(s.room?.owner));
  // El jefe de mundo se dibuja en su cuarto
  useEffect(() => {
    const w = rpg.wb;
    setWorldBoss(w ? { room: w.room, k: w.k, x: w.x, y: w.y, hp: w.hp, max: w.max, hitAt: w.hitAt, deadAt: w.deadAt } : null);
  }, [rpg.wb]);
  // ════ Exploración: lugares por descubrir, letrero al descubrir y mapas del tesoro ════
  const exAsked = useRef(new Set<string>());
  const avRef = useRef(s.avatars);
  avRef.current = s.avatars;
  useEffect(() => {
    const owner = s.room?.owner;
    if (!owner || !rpg.ex) return;
    const here = POIS.filter((p) => p.zone === owner && !rpg.ex!.disc.includes(p.id));
    if (!here.length) return;
    const id = window.setInterval(() => {
      const a = avRef.current[me];
      if (!a) return;
      const p = avPos(a, performance.now());
      for (const q of here)
        if (!exAsked.current.has(q.id) && Math.hypot(p.x - q.x, p.y - q.y) <= q.r) {
          exAsked.current.add(q.id);
          send({ t: "ex-found", id: q.id });
          window.setTimeout(() => exAsked.current.delete(q.id), 4000);
        }
    }, 500);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.room?.owner, rpg.ex, me]);
  const [foundFx, setFoundFx] = useState<(typeof rpg.found & { poi: Poi }) | null>(null);
  useEffect(() => {
    const f = rpg.found;
    const poi = f ? POI_BY_ID[f.id] : null;
    if (!f || !poi) return;
    setFoundFx({ ...f, poi });
    avatarFx(me, "found");
    const t = window.setTimeout(() => setFoundFx(null), 5200);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rpg.found]);
  /** Mapa del tesoro de este cuarto y si estás dentro de su círculo (para cavar) */
  const tmapHere = rpg.me?.tmap && rpg.me.tmap.z === s.room?.owner ? rpg.me.tmap : null;
  const nearTreasure = (() => {
    const a = s.avatars[me];
    if (!tmapHere || !a) return false;
    const p = avPos(a, performance.now());
    return Math.hypot(p.x - tmapHere.cx, p.y - tmapHere.cy) <= tmapHere.r + 2;
  })();
  const dig = () => {
    play("pop");
    send({ t: "tm-dig" });
  };
  // En los pisos de la mina se camina más rápido (igual que en el servidor)
  useEffect(() => setWalkStep(isMineFloor(s.room?.owner) ? MINE_STEP_MS : STEP_MS), [s.room?.owner]);
  const [farmMachine, setFarmMachine] = useState<{ uid: number; id: string } | null>(null);
  const [farmGift, setFarmGift] = useState(false);
  useEffect(() => {
    if (!myFarm) setFarmPanel(null);
    if (!myFarm) setFarmMachine(null);
    if (myFarm || !inFarm) setFarmGift(false);
  }, [myFarm, inFarm]);
  // La semilla y el abono elegidos: si se acaban, el siguiente que tengas
  useEffect(() => {
    const seeds = Object.entries(s.farm?.seeds ?? {})
      .filter(([, n]) => n > 0)
      .map(([k]) => k);
    if (!seeds.includes(farmSeed)) setFarmSeed(seeds[0] ?? "");
    const ferts = (["abono", "premium", "rapido"] as FertId[]).filter((f) => (s.farm?.fert[f] ?? 0) > 0);
    if (!farmFert || !ferts.includes(farmFert)) setFarmFert(ferts[0] ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.farm?.at]);
  // Al abrir una ventana de la granja se pide el estado al día
  useEffect(() => {
    if (farmPanel || farmGift || farmMachine) send({ t: "fm-state" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [farmPanel, farmGift, farmMachine]);
  // Avisos: lo que hiciste y lo que pasó mientras no estabas
  const farmSeen = useRef(0);
  useEffect(() => {
    const f = s.farm;
    if (!f || f.at <= farmSeen.current) return;
    farmSeen.current = f.at;
    if (f.did) {
      const snd: Record<string, Parameters<typeof play>[0]> = { water: "plop", plant: "place", hoe: "pickup", fert: "pop", harvest: "catch", dig: "pickup" };
      play(snd[f.did.kind] ?? "click");
      if (f.did.text) toast(true, f.did.text);
    }
    if (f.fresh?.length) toast(true, f.fresh.join(" · "));
    if (f.bought && !farmPanel) toast(true, f.bought.text);
    if (f.bought?.item.startsWith("plot:") && f.plots === 1) setFarmPanel(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.farm?.at]);
  useEffect(() => {
    if (!s.farmBuying) return;
    const t = window.setTimeout(clearFarmBuying, 15_000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.farmBuying]);
  // Diferencia entre el reloj del servidor y el de este aparato
  const farmSkew = useRef(0);
  useEffect(() => {
    if (s.farm?.now) farmSkew.current = s.farm.now - s.farm.at;
  }, [s.farm?.at]);
  // Empieza un día nuevo: se vuelve a dibujar la granja (lo que creció, la lluvia)
  useEffect(() => {
    if (!inFarm) return;
    let t = 0;
    // La hora del servidor (el reloj de este aparato puede estar adelantado o atrasado)
    const serverNow = () => Date.now() + farmSkew.current;
    const arm = () => {
      t = window.setTimeout(() => {
        send({ t: "fm-refresh" });
        play("open");
        toast(true, "☀️ ¡Nuevo día en la granja! Lo que estaba regado creció");
        arm();
      }, msToNextDay(serverNow()) + 1500);
    };
    arm();
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inFarm]);
  // ── Trabajar la tierra: se camina hasta donde alcanza la herramienta y ahí se hace ──
  /** Hasta dónde llega lo que se va a hacer en esa casilla */
  const farmReach = (tool: FarmTool, x: number, y: number): number => {
    const f = s.farm;
    if (!f) return 1;
    let t = tool;
    if (t === "auto") {
      const c = s.room?.crops?.[`${x},${y}`];
      t = c ? (c.s >= 4 ? "harvest" : "water") : "hoe";
    }
    const id = TOOL_LEVEL[t] ?? "hoe";
    return REACH[f.tools[id] ?? 0] ?? 1;
  };
  type FarmJob = { x: number; y: number; tool: FarmTool; seed: string; fert: FertId | null; reach: number; at: number; walk?: string };
  const farmJobs = useRef<FarmJob[]>([]);
  const farmLast = useRef({ s, send, moveTo, toast });
  farmLast.current = { s, send, moveTo, toast };
  const farmPump = useRef(0);
  const pumpFarm = () => {
    if (farmPump.current) return;
    farmPump.current = window.setInterval(() => {
      const { s: st, send: snd, moveTo: mv, toast: tst } = farmLast.current;
      const job = farmJobs.current[0];
      if (!job) {
        window.clearInterval(farmPump.current);
        farmPump.current = 0;
        return;
      }
      const av = st.avatars[me];
      if (!av) return;
      // Lleva mucho sin poder llegar (algo le tapa el paso): se olvida
      if (performance.now() - job.at > 9000) {
        farmJobs.current.shift();
        tst(false, "No pude llegar ahí: algo tapa el camino");
        return;
      }
      const p = avPos(av, performance.now());
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      if (Math.max(Math.abs(px - job.x), Math.abs(py - job.y)) <= job.reach) {
        farmJobs.current.shift();
        // Si iba caminando, se detiene aquí (el servidor revisa la distancia desde donde se queda)
        const end = av.path.length ? av.path[av.path.length - 1] : [av.x, av.y];
        if (p.moving && Math.max(Math.abs(end[0] - job.x), Math.abs(end[1] - job.y)) > job.reach) snd({ t: "move", x: px, y: py });
        snd({ t: "fm-act", tool: job.tool, x: job.x, y: job.y, ...(job.seed ? { seed: job.seed } : {}), ...(job.fert ? { fert: job.fert } : {}) });
        return;
      }
      // Camina hasta la casilla más cercana desde donde ya alcanza
      const end = av.path.length ? av.path[av.path.length - 1] : [av.x, av.y];
      const dx = job.x - end[0];
      const dy = job.y - end[1];
      const tx = job.x - Math.sign(dx) * Math.min(Math.abs(dx), job.reach);
      const ty = job.y - Math.sign(dy) * Math.min(Math.abs(dy), job.reach);
      const key = `${tx},${ty}`;
      if (job.walk !== key && Math.max(Math.abs(end[0] - job.x), Math.abs(end[1] - job.y)) > job.reach) {
        job.walk = key;
        mv(tx, ty);
      }
    }, 110);
  };
  useEffect(() => () => window.clearInterval(farmPump.current), []);
  useEffect(() => {
    farmJobs.current = [];
  }, [s.room?.owner]);
  const farmWork = (x: number, y: number, tool: FarmTool = farmTool) => {
    const q = farmJobs.current;
    // La misma casilla dos veces seguidas (doble toque) sí vale: labrar y luego sembrar
    if (q.length >= 40) return;
    q.push({ x, y, tool, seed: farmSeed, fert: farmFert, reach: farmReach(tool, x, y), at: performance.now() });
    pumpFarm();
  };

  const myAv = s.avatars[me];
  const myEnd = myAv ? (myAv.path.length ? myAv.path[myAv.path.length - 1] : [myAv.x, myAv.y]) : null;
  const onSpot = !!fishAt && !!myEnd && myEnd[0] === fishAt.sx && myEnd[1] === fishAt.sy;
  // ¿Ya llegó caminando? (se revisa seguido mientras camina a la orilla)
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    setArrived(false);
    if (!onSpot || !myAv) return;
    const check = () => !avPos(myAv, performance.now()).moving;
    if (check()) return setArrived(true);
    const id = window.setInterval(() => check() && (setArrived(true), window.clearInterval(id)), 120);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onSpot, myAv?.t0, myAv?.path.length]);
  const atSpot = onSpot && arrived;
  // Si camina a otro lado, hay que volver a elegir el agua
  useEffect(() => {
    if (fishAt && myEnd && !onSpot) {
      const t = window.setTimeout(() => setFishAt((f) => (f === fishAt ? null : f)), 600);
      return () => window.clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fishAt, onSpot]);
  const pickWater = (x: number, y: number) => {
    if (!room) return;
    const mine = s.avatars[me];
    const from: [number, number] = mine ? ((mine.path.length ? mine.path[mine.path.length - 1] : [mine.x, mine.y]) as [number, number]) : [0, 0];
    const others = new Set(
      Object.values(s.avatars)
        .filter((a) => a.login !== me)
        .map((a) => {
          const e = a.path.length ? a.path[a.path.length - 1] : [a.x, a.y];
          return `${e[0]},${e[1]}`;
        }),
    );
    const spot = fishingSpot(room, x, y, from, others);
    if (!spot) return toast(false, "No hay orilla cerca de ahí: toca agua más cerca del muelle o la playa");
    play("click");
    setFishAt({ x, y, sx: spot[0], sy: spot[1] });
    setGame("fish");
    if (spot[0] !== from[0] || spot[1] !== from[1] || (mine && mine.path.length)) moveTo(spot[0], spot[1]);
  };

  // Al salir de su cuarto se apaga la edición
  useEffect(() => {
    if (!s.isOwner) {
      setEdit(false);
      setPlacing(null);
      setSelected(null);
    }
    undoStack.current = [];
    redoStack.current = [];
    setUndoN(0);
    setRedoN(0);
    setPending(null);
    setCtxMenu(null);
  }, [s.isOwner, s.room?.owner]);
  useEffect(() => setPending(null), [placing?.id, placing?.uid, edit]);
  useEffect(() => {
    if (!edit) setCtxMenu(null);
  }, [edit]);

  // En PC: «R» gira lo que estás poniendo o el mueble elegido
  const rotateRef = useRef<(dir?: number) => void>(() => {});
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (k === "z" || k === "y")) {
        const redo = k === "y" || e.shiftKey;
        if (buildKeyRef.current(redo ? "redo" : "undo")) e.preventDefault();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // Girar: R o «.» / E a la derecha, «,» / Q a la izquierda (como en Los Sims)
      if (k === "r" || k === "." || k === "e") rotateRef.current(1);
      else if (k === "," || k === "q") rotateRef.current(-1);
      else if (k === "escape") buildKeyRef.current("esc");
      else if (k === "delete" || k === "backspace") {
        if (buildKeyRef.current("store")) e.preventDefault();
      } else if (k === "m") buildKeyRef.current("move");
      else if (k === "enter") buildKeyRef.current("confirm");
      else if (k === "c") buildKeyRef.current("clone");
      else if (k === "]" || k === "pageup") buildKeyRef.current("front") && e.preventDefault();
      else if (k === "[" || k === "pagedown") buildKeyRef.current("back") && e.preventDefault();
      else if (k === "g") buildKeyRef.current("grid");
      else if (k === "b") buildKeyRef.current("toggle");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const buildKeyRef = useRef<(k: string) => boolean>(() => false);
  rotateRef.current = (dir = 1) => {
    if (!edit || !s.isOwner) return;
    const turn = (r: Rot): Rot => (dir > 0 ? nextRot(r) : (((r + 3) % 4) as Rot));
    if (placing) (play("rotate"), setPlacing({ ...placing, r: turn(placing.r) }));
    else {
      const it = selected !== null ? s.room?.items.find((i) => i.uid === selected) : null;
      if (it) {
        play("rotate");
        send({ t: "move-item", uid: it.uid, x: it.x, y: it.y, r: turn(it.r) });
        pushUndo({ k: "move", uid: it.uid, x: it.x, y: it.y, r: it.r });
      }
    }
  };

  if (s.status === "banned")
    return (
      <div className="ht-gate">
        <p>
          ⛔ No puedes entrar al club {s.ban?.until ? `hasta el ${new Date(s.ban.until).toLocaleString("es-MX", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}` : "(baneo permanente)"}.
          {s.ban?.reason ? ` Motivo: ${s.ban.reason}.` : ""}
        </p>
      </div>
    );
  if (s.status === "denied") return <div className="ht-gate"><p>No se pudo entrar al club. Vuelve a iniciar sesión.</p></div>;

  const pending = s.orders.length;
  const room = s.room;
  const sel = selected !== null ? room?.items.find((i) => i.uid === selected) ?? null : null;

  // ── construir: poner, mover, guardar y deshacer ──
  /** Cuántos te quedan sin poner de un mueble */
  const leftOf = (id: string) => (s.zoneEdit ? 99 : room ? (s.owned[id] ?? 0) - (myPlaced(room)[id] ?? 0) - (s.elsewhere[id] ?? 0) : 0);
  /** Lo que hay en una casilla (lo tuyo; en la granja también la casa y los puestos) */
  const itemAt = (x: number, y: number) =>
    room?.items
      .filter((p) => {
        // En la granja todo se mueve (la casa, los puestos, el bosque…) menos los letreros de venta
        if (inFarm && p.uid < FIXED_UID && p.id.startsWith("sale_sign")) return false;
        const def = furniDef(p.id);
        return def && footprint(def, p.x, p.y, p.r).some(([a, b]) => a === x && b === y);
      })
      .sort((a, b) => Number(!!furniDef(a.id)?.rug) - Number(!!furniDef(b.id)?.rug))[0];
  /** ¿Se puede poner ahí? (lo mismo que revisa el servidor, para no mandar de más) */
  const placeWhyHere = (id: string, x: number, y: number, r: Rot, uid = -1): string | null => {
    if (!room) return "…";
    if (s.zoneEdit) return zoneFitError(room, id, x, y, r, uid);
    const why = placeError(room, id, x, y, r, uid);
    if (why) return why;
    const def = furniDef(id);
    if (def && isFarm(room.owner)) {
      const gh = isGreenhouse(room.owner);
      for (const [a, b] of footprint(def, x, y, r)) {
        const w = gh ? (a === 0 && b === 0 ? "No tapes la puerta" : def.id === "greenhouse" ? "El invernadero va afuera" : null) : buildWhy(s.farm?.plots ?? 0, a, b, !!def.rug);
        if (w) return w;
        if (room.crops?.[`${a},${b}`]) return "Ahí hay algo sembrado";
      }
    }
    return null;
  };
  const commitPlace = (x: number, y: number) => {
    if (!placing || !room) return;
    setPending(null);
    // Si ahí no se puede, se dice por qué y sigues con él en la mano
    const why = placeWhyHere(placing.id, x, y, placing.r, placing.uid ?? -1);
    if (why) {
      play("error");
      toast(false, why);
      return;
    }
    if (placing.uid !== undefined) {
      const it = room.items.find((i) => i.uid === placing.uid);
      if (it && (it.x !== x || it.y !== y || it.r !== placing.r)) {
        play("place");
        send({ t: "move-item", uid: placing.uid, x, y, r: placing.r });
        pushUndo({ k: "move", uid: it.uid, x: it.x, y: it.y, r: it.r });
      }
      setPlacing(null);
      return;
    }
    send({ t: "place", id: placing.id, x, y, r: placing.r });
    pushUndo({ k: "place", id: placing.id, x, y, r: placing.r });
    // Si quedan más de ese mueble, sigue colocando; si no, termina
    if (leftOf(placing.id) - 1 <= 0) setPlacing(null);
  };
  /** Arrastrando con un camino o cerca: se pone en cada casilla por la que pasas */
  const painted = useRef<{ key: string; budget: number }>({ key: "", budget: 0 });
  const paintAt = (x: number, y: number) => {
    // Terreno de la zona: se juntan las casillas y se mandan de un jalón
    if (s.zoneEdit && zoneBrush !== undefined) {
      if (!room) return;
      const b = zoneBrush;
      const [RW, RD] = roomSize(room);
      if (RELIEF_MODES.has(b.mode)) {
        // Relieve: cada casilla una vez por trazo (si no, al arrastrar subiría de más)
        const st = reliefStroke.current;
        const now = performance.now();
        if (now - st.at > 700) st.done.clear();
        st.at = now;
        if (b.mode === "stairs") {
          if (st.done.size) return; // una escalera por toque
          const long = !!b.long && !!STAIR_STYLES.find((q) => q.id === b.style)?.long;
          const dir = b.dir !== undefined && b.dir >= 0 ? b.dir : autoStairDir(room, x, y, long);
          if (dir < 0) {
            toast(false, "Pon la escalera pegada a algo más alto (o elige hacia dónde sube)");
            return;
          }
          st.done.add(`${x},${y}`);
          const [dx, dy] = RAMP_DIRS[dir];
          const cells: Array<[number, number]> = [];
          const wide = Math.max(1, Math.min(3, b.wide ?? 1));
          // a lo ancho: hacia un lado de la dirección
          for (let w = 0; w < wide; w++) cells.push([x + (dy !== 0 ? w : 0), y + (dx !== 0 ? w : 0)]);
          play("place");
          send({ t: "terrain-paint", op: "stairs", cells, dir, style: b.style ?? "piedra", long });
          return;
        }
        const cells: Array<[number, number]> = [];
        const o = Math.floor((b.size - 1) / 2);
        for (let dx = 0; dx < b.size; dx++)
          for (let dy = 0; dy < b.size; dy++) {
            const cx = x - o + dx;
            const cy = y - o + dy;
            if (cx < 0 || cy < 0 || cx >= RW || cy >= RD || st.done.has(`${cx},${cy}`)) continue;
            st.done.add(`${cx},${cy}`);
            cells.push([cx, cy]);
          }
        if (!cells.length) return;
        play("place");
        send({ t: "terrain-paint", op: b.mode, cells, level: b.level ?? 0 });
        return;
      }
      const floor = b.mode === "erase" ? null : b.floor;
      const tint = b.mode !== "erase" && (ITEM_BY_ID[b.floor] as { tint?: string } | undefined)?.tint ? b.tint : undefined;
      if (b.mode === "fill") {
        // Cubeta: todas las casillas pegadas que se ven igual (en tandas)
        const cells = floodTiles(room, x, y, 2400);
        play("place");
        for (let i = 0; i < cells.length; i += 600) send({ t: "floor-paint", cells: cells.slice(i, i + 600), floor, tint });
        return;
      }
      const q = brushQ.current;
      const o = Math.floor((b.size - 1) / 2);
      for (let dx = 0; dx < b.size; dx++)
        for (let dy = 0; dy < b.size; dy++) {
          const cx = x - o + dx;
          const cy = y - o + dy;
          if (cx < 0 || cy < 0 || cx >= RW || cy >= RD) continue;
          if (!q.cells.some(([a, c]) => a === cx && c === cy)) q.cells.push([cx, cy]);
        }
      if (q.t === null)
        q.t = window.setTimeout(() => {
          const cells = q.cells;
          q.cells = [];
          q.t = null;
          if (cells.length) send({ t: "floor-paint", cells, floor, tint });
        }, 90);
      return;
    }
    if (!placing || placing.uid !== undefined) return;
    const pk = `${placing.id}:${placing.r}`;
    if (painted.current.key !== pk) painted.current = { key: pk, budget: leftOf(placing.id) };
    if (painted.current.budget <= 0) return;
    if (placeWhyHere(placing.id, x, y, placing.r)) return;
    painted.current.budget--;
    play("place");
    send({ t: "place", id: placing.id, x, y, r: placing.r });
    const u: Undo = { k: "place", id: placing.id, x, y, r: placing.r };
    const st = stroke.current;
    if (st && undoStack.current[undoStack.current.length - 1] === st) st.list.push(u);
    else if (st) (st.list.push(u), pushUndo(st));
    else pushUndo(u);
    if (painted.current.budget <= 0) setPlacing(null);
  };
  useEffect(() => {
    painted.current = { key: "", budget: 0 };
  }, [s.owned, room?.items.length]);
  /** Arrastrar algo puesto: se agarra y se suelta donde quieras */
  const grabAt = (x: number, y: number): boolean => {
    if (!edit || !s.isOwner || placing || (s.zoneEdit && zoneBrush !== undefined)) return false;
    const it = itemAt(x, y);
    if (!it) return false;
    setSelected(null);
    setPlacing({ id: it.id, r: it.r, uid: it.uid });
    return true;
  };
  const canStore = !!sel && !(inFarm && sel.uid < FIXED_UID && FIXED_ESSENTIAL.has(sel.id));
  /** Lo que se encima con `it` en la pantalla (lo de al lado, que podría taparlo o quedar tapado) */
  const overlapping = (it: Placed): Placed[] => {
    if (!room) return [];
    const def = furniDef(it.id);
    if (!def || def.rug) return [];
    const [w, d] = rotSize(def, it.r);
    const sx0 = it.x - (it.y + d);
    const sx1 = it.x + w - it.y;
    const base = it.x + w - 1 + (it.y + d - 1);
    return room.items.filter((o) => {
      if (o.uid === it.uid) return false;
      const od = furniDef(o.id);
      if (!od || od.rug) return false;
      const [ow, odd] = rotSize(od, o.r);
      const ox0 = o.x - (o.y + odd);
      const ox1 = o.x + ow - o.y;
      const ok = o.x + ow - 1 + (o.y + odd - 1);
      // se encima de lado a lado y está a pocas casillas de profundidad
      return ox0 < sx1 && sx0 < ox1 && Math.abs(ok - base) <= 3;
    });
  };
  const keyOf = (p: Placed) => {
    const def = furniDef(p.id);
    const [w, d] = def ? rotSize(def, p.r) : [1, 1];
    return p.x + w - 1 + (p.y + d - 1);
  };
  /** Pone `it` delante (dir 1) o detrás (dir −1) de lo que tiene encimado */
  const layerSel = (dir: 1 | -1, target?: Placed | null): boolean => {
    const it = target ?? sel;
    if (!it || !room) return false;
    const near = overlapping(it);
    if (!near.length) {
      toast(false, dir > 0 ? "No tiene nada encimado para pasarlo adelante" : "No tiene nada encimado para mandarlo atrás");
      return true;
    }
    const keys = near.map((o) => keyOf(o) + (o.z ?? 0));
    const base = keyOf(it);
    const z = toZ(dir > 0 ? Math.max(...keys) - base + 0.02 : Math.min(...keys) - base - 0.02);
    if (z === (it.z ?? 0)) return true;
    play("rotate");
    send({ t: "layer-item", uid: it.uid, z });
    pushUndo({ k: "layer", uid: it.uid, z: it.z ?? 0 });
    return true;
  };
  const storeSel = () => {
    if (!sel || !canStore) return false;
    send({ t: "pick", uid: sel.uid });
    if (!(inFarm && sel.uid < FIXED_UID)) pushUndo({ k: "pick", id: sel.id, x: sel.x, y: sel.y, r: sel.r });
    setSelected(null);
    return true;
  };
  /** Revierte una acción y dice cuál fue la acción contraria (para rehacer o volver a deshacer) */
  const revert = (u: Undo): Undo | null => {
    if (!room) return null;
    if (u.k === "batch") {
      const list = [...u.list].reverse().map(revert).filter((x): x is Undo => !!x);
      return list.length ? { k: "batch", list } : null;
    }
    if (u.k === "move") {
      const it = room.items.find((i) => i.uid === u.uid);
      if (!it) return null;
      send({ t: "move-item", uid: u.uid, x: u.x, y: u.y, r: u.r });
      return { k: "move", uid: u.uid, x: it.x, y: it.y, r: it.r };
    }
    if (u.k === "layer") {
      const it = room.items.find((i) => i.uid === u.uid);
      if (!it) return null;
      send({ t: "layer-item", uid: u.uid, z: u.z });
      return { k: "layer", uid: u.uid, z: it.z ?? 0 };
    }
    if (u.k === "shift") {
      const it = room.items.find((i) => i.uid === u.uid);
      if (!it) return null;
      send({ t: "layer-item", uid: u.uid, o: u.o });
      return { k: "shift", uid: u.uid, o: it.o ?? 0 };
    }
    if (u.k === "pick") {
      if (leftOf(u.id) <= 0) return null;
      send({ t: "place", id: u.id, x: u.x, y: u.y, r: u.r });
      return { k: "place", id: u.id, x: u.x, y: u.y, r: u.r };
    }
    const it = room.items.filter((i) => i.id === u.id && i.x === u.x && i.y === u.y && i.uid >= (inFarm ? FIXED_UID : 0)).sort((a, b) => b.uid - a.uid)[0];
    if (!it) return null;
    send({ t: "pick", uid: it.uid });
    return { k: "pick", id: u.id, x: u.x, y: u.y, r: u.r };
  };
  const undoLast = (): boolean => {
    const u = undoStack.current.pop();
    setUndoN(undoStack.current.length);
    if (!u) return false;
    play("click");
    const inv = revert(u);
    if (inv) redoStack.current.push(inv);
    setRedoN(redoStack.current.length);
    return true;
  };
  const redoLast = (): boolean => {
    const u = redoStack.current.pop();
    setRedoN(redoStack.current.length);
    if (!u) return false;
    play("click");
    const inv = revert(u);
    if (inv) pushUndo(inv, false);
    return true;
  };
  /** Cuentagotas: otro igual a lo que hay en esa casilla (si te queda) */
  const cloneOf = (it: { id: string; r: Rot } | null | undefined): boolean => {
    if (!it) return false;
    if (leftOf(it.id) <= 0) {
      toast(false, `Ya pusiste todos tus «${ITEM_BY_ID[it.id]?.name ?? it.id}»`);
      return true;
    }
    play("click");
    setSelected(null);
    setPlacing({ id: it.id, r: it.r });
    return true;
  };
  /** Clic derecho, como en Los Sims: con algo en la mano lo gira; sobre algo puesto abre su menú */
  const onRight = (x: number, y: number, px: number, py: number) => {
    if (!edit || !s.isOwner) return;
    if (placing) return rotateRef.current(1);
    const it = itemAt(x, y);
    if (!it) return setCtxMenu(null), setSelected(null);
    play("click");
    setSelected(it.uid);
    setCtxMenu({ uid: it.uid, px, py });
  };
  const hoverItem = (x: number, y: number): number | null => itemAt(x, y)?.uid ?? null;
  buildKeyRef.current = (k: string) => {
    if (k === "toggle" && s.isOwner && room) {
      setEdit((v) => !v);
      setPlacing(null);
      setSelected(null);
      return true;
    }
    if (!edit || !s.isOwner) return false;
    if (k === "undo") return undoLast();
    if (k === "redo") return redoLast();
    if (k === "esc") {
      if (panel || farmPanel) return false;
      if (ctxMenu) setCtxMenu(null);
      else if (placing) setPlacing(null);
      else if (selected !== null) setSelected(null);
      else setEdit(false);
      return true;
    }
    if (k === "grid") {
      setShowGrid((v) => {
        try {
          localStorage.setItem("ht-grid", v ? "0" : "1");
        } catch {}
        return !v;
      });
      return true;
    }
    if (k === "clone") return cloneOf(sel ?? (hoverTile.current ? itemAt(hoverTile.current[0], hoverTile.current[1]) : null));
    if (k === "store") return storeSel();
    if (k === "move" && sel) {
      setPlacing({ id: sel.id, r: sel.r, uid: sel.uid });
      setSelected(null);
      return true;
    }
    if (k === "front" || k === "back") return layerSel(k === "front" ? 1 : -1, sel ?? (hoverTile.current ? itemAt(hoverTile.current[0], hoverTile.current[1]) : null));
    if (k === "confirm" && pendingAt) {
      commitPlace(pendingAt[0], pendingAt[1]);
      return true;
    }
    return false;
  };

  // ════════════════════ interfaz de juego (HUD) ════════════════════
  const chatRef = useRef<HTMLInputElement>(null);
  const openQuests = () => {
    play("open");
    send({ t: "qs-get" });
    setPanel(panel === "quests" ? null : "quests");
  };
  const openPanel = (p: NonNullable<Panel>) => {
    if (p === "rooms") (send({ t: "rooms" }), setRoomsTab("people"));
    if (p === "quests") send({ t: "qs-get" });
    setPanel(panel === p ? null : p);
  };
  /** La tragamonedas libre más cercana (o la primera) */
  const openSlot = () => {
    const slots = (room?.items ?? []).filter((p) => p.id === "slot_machine");
    const mineAv = s.avatars[me];
    const taken = new Set(
      Object.values(s.avatars)
        .filter((x) => x.login !== me)
        .map((x) => {
          const e = x.path.length ? x.path[x.path.length - 1] : [x.x, x.y];
          return `${e[0]},${e[1]}`;
        }),
    );
    const dist = (p: { x: number; y: number }) => (mineAv ? Math.hypot(p.x - mineAv.x, p.y + 1 - mineAv.y) : 0) + (taken.has(`${p.x},${p.y + 1}`) ? 100 : 0);
    const near = slots.sort((a, b) => dist(a) - dist(b))[0];
    if (!near) return;
    play("click");
    setGame({ slot: near.uid });
    moveTo(near.x, near.y + 1);
  };
  const gesture = (kind: string) => (play("click"), send({ t: "emote", kind }));
  /** Abrazar, besar o chocar las cinco con alguien: si está lejos, primero se acerca */
  const socialAsk = useRef<{ kind: string; to: string; until: number } | null>(null);
  const socialWith = (kind: string, to: string) => {
    const a = s.avatars[me];
    const b = s.avatars[to];
    if (!a || !b) return;
    const pa = avPos(a, performance.now());
    const pb = avPos(b, performance.now());
    if (Math.max(Math.abs(pa.x - pb.x), Math.abs(pa.y - pb.y)) <= 1.6) return send({ t: "emote", kind, to });
    socialAsk.current = { kind, to, until: performance.now() + 12000 };
    moveTo(Math.round(pb.x), Math.round(pb.y));
  };
  useEffect(() => {
    const id = window.setInterval(() => {
      const q = socialAsk.current;
      if (!q) return;
      const now = performance.now();
      const a = avRef.current[me];
      const b = avRef.current[q.to];
      if (!a || !b || now > q.until) return void (socialAsk.current = null);
      const pa = avPos(a, now);
      const pb = avPos(b, now);
      if (Math.max(Math.abs(pa.x - pb.x), Math.abs(pa.y - pb.y)) <= 1.6) {
        socialAsk.current = null;
        send({ t: "emote", kind: q.kind, to: q.to });
      }
    }, 250);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);
  /** Barra de acciones: lo de la zona primero y luego los gestos */
  const hudActions: HudAction[] = [];
  if (inCasino) {
    hudActions.push(
      { id: "rl", icon: "🎡", label: "Ruleta", on: game === "rl", badge: s.cas && s.cas.rl.phase !== "idle" ? "!" : null, onClick: () => (play("click"), setGame(game === "rl" ? null : "rl")) },
      { id: "bj", icon: "🃏", label: "Blackjack", on: game === "bj", badge: s.cas ? `${s.cas.bj.seats.filter(Boolean).length}/5` : null, onClick: () => (play("click"), setGame(game === "bj" ? null : "bj")) },
      { id: "slot", icon: "🎰", label: "Tragamonedas", on: !!game && typeof game === "object" && "slot" in game, onClick: openSlot },
    );
  }
  if (inMuelle) {
    hudActions.push(
      { id: "fish", icon: "🎣", label: "Pescar", on: game === "fish", onClick: () => (play("click"), setGame(game === "fish" ? null : "fish")) },
      { id: "market", icon: "🐟", label: "Pescadería", on: game === "market", badge: s.fish?.bag.length || null, onClick: () => (play("click"), setGame(game === "market" ? null : "market")) },
      { id: "tackle", icon: "🛒", label: "Tienda", on: game === "tackle", onClick: () => (play("click"), setGame(game === "tackle" ? null : "tackle")) },
      { id: "dex", icon: "📖", label: "Colección", on: game === "dex", onClick: () => (play("click"), setGame(game === "dex" ? null : "dex")) },
    );
  }
  // En celular la granja ya tiene su botón 🛖
  if (myFarm && !phone) hudActions.push({ id: "farm", icon: "🌾", label: "Granja", on: !!farmPanel, onClick: () => (play("click"), setFarmPanel(farmPanel ? null : "book")) });
  if (inFarm && !myFarm) {
    hudActions.push({ id: "myfarm", icon: "🌾", label: "Mi granja", onClick: () => (play("click"), send({ t: "join", room: farmId(me) })) });
    if (!inGreenhouse) hudActions.push({ id: "gift", icon: "🎁", label: "Regalar", on: farmGift, onClick: () => (play("click"), setFarmGift(!farmGift)) });
    hudActions.push({ id: "farms", icon: "🧭", label: "Otras granjas", onClick: () => (play("click"), openFarms()) });
  }
  if (kara.inKaraoke) hudActions.push({ id: "songs", icon: "🎵", label: "Canciones", onClick: () => (play("click"), kara.openSongs()) });
  for (const g of GESTURES) if (QUICK_GESTURES.has(g.kind)) hudActions.push({ id: g.kind, icon: g.icon, label: g.label, group: "gesture", onClick: () => gesture(g.kind) });
  hudActions.push({ id: "faces", icon: "🎭", label: "Más gestos y caras", group: "gesture", on: showGestures, onClick: () => setShowGestures((v) => !v) });
  /** Menú del juego (abajo a la derecha; en celular, en el botón ☰) */
  const hudMenu: HudMenuItem[] = [
    { id: "char", icon: "🧙", label: "Personaje", key: "C", on: panel === "char", badge: rpg.me?.pts || null, onClick: () => openPanel("char") },
    { id: "inv", icon: "🎒", label: "Inventario", key: "I", on: panel === "inventory", onClick: () => openPanel("inventory") },
    { id: "skills", icon: "✨", label: "Habilidades", key: "K", on: panel === "skills", onClick: () => (mine.inMine ? mine.open("class") : openPanel("skills")) },
    { id: "quests", icon: "📜", label: "Misiones", key: "L", on: panel === "quests", badge: s.quests?.list.filter((q) => !q.claimed && q.n >= q.goal).length || null, onClick: openQuests },
    { id: "map", icon: "🗺️", label: "Mapa", key: "M", on: panel === "map", onClick: () => openPanel("map") },
    { id: "social", icon: "👥", label: "Social", key: "O", on: panel === "rooms", onClick: () => openPanel("rooms") },
    { id: "community", icon: "🏰", label: "Amigos y gremio", key: "U", on: panel === "community", badge: rpg.friends?.reqs.length || null, onClick: () => openPanel("community") },
    { id: "auction", icon: "⚖️", label: "Mercado", key: "Y", on: panel === "auction", onClick: () => openPanel("auction") },
    { id: "season", icon: "🏆", label: "Temporada", key: "T", on: panel === "season", onClick: () => openPanel("season") },
    { id: "shop", icon: "🛒", label: "Tienda", key: "P", on: panel === "shop", onClick: () => openPanel("shop") },
  ];
  if (s.isOwner) hudMenu.push({ id: "build", icon: "🔨", label: edit ? "Terminar" : inFarm ? "Construir" : s.zoneEdit ? "Acomodar" : "Decorar", key: "B", on: edit, onClick: () => setEdit((v) => !v) });
  if (s.role) hudMenu.push({ id: "mod", icon: "🛡️", label: "Moderar", on: panel === "mod", onClick: () => setPanel(panel === "mod" ? null : "mod") });
  hudMenu.push({ id: "menu", icon: "⚙️", label: "Menú", key: "Esc", on: panel === "menu", onClick: () => openPanel("menu") });
  const nextGfx = (): void => {
    const next: Gfx = gfx === "alto" ? "medio" : gfx === "medio" ? "bajo" : "alto";
    setGraphics(next);
    setGfx(next);
    toast(true, next === "alto" ? "✨ Gráficos altos: sombras del sol suaves y luces" : next === "medio" ? "✨ Gráficos medios: sombras y luces más ligeras" : "✨ Gráficos bajos: sin sombras del sol (para celulares lentos)");
  };
  const flipSound = () => (setSoundOn(!sound), setSound(!sound));
  const hudTools: HudTool[] = [
    { id: "run", icon: "🏃", label: runToggle ? "Dejar de correr" : "Correr siempre (o deja Shift apretado)", on: runToggle, onClick: () => (play("click"), setRunToggle((v) => !v)) },
    { id: "map", icon: "🗺️", label: "Mapa", key: "M", on: panel === "map", onClick: () => openPanel("map") },
    { id: "full", icon: <FullIcon on={full} />, label: full ? "Salir de pantalla completa" : "Pantalla completa", on: full, onClick: toggleFull },
    { id: "sound", icon: sound ? "🔊" : "🔇", label: sound ? "Silenciar" : "Activar sonidos", onClick: flipSound },
    { id: "gfx", icon: gfx === "alto" ? "✨" : gfx === "medio" ? "🌤️" : "⚡", label: `Gráficos: ${gfx}`, onClick: nextGfx },
  ];
  const menuRows = [
    { icon: "▶️", label: "Seguir jugando", onClick: () => setPanel(null) },
    { icon: gfx === "alto" ? "✨" : gfx === "medio" ? "🌤️" : "⚡", label: `Gráficos: ${gfx}`, sub: "Toca para cambiar (bajo es para celulares lentos)", onClick: nextGfx },
    { icon: sound ? "🔊" : "🔇", label: sound ? "Sonido: prendido" : "Sonido: apagado", onClick: flipSound },
    { icon: "⛶", label: full ? "Salir de pantalla completa" : "Pantalla completa", on: full, onClick: toggleFull },
    ...(s.isOwner && !inFarm && !s.zoneEdit ? [{ icon: "🏠", label: "Ajustes de tu cuarto", sub: "Nombre, piso, paredes y quién entra", onClick: () => setPanel("settings") }] : []),
    { icon: "🚪", label: "Cerrar sesión", danger: true, onClick: onLogout },
  ];
  // Teclas del juego (en PC). Construyendo, en la mina o escribiendo, no estorban.
  const hotRef = useRef<(e: KeyboardEvent) => void>(() => {});
  hotRef.current = (e) => {
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
    if (e.ctrlKey || e.metaKey || e.altKey || edit || !room) return;
    const k = e.key.toLowerCase();
    if (k === "enter") {
      e.preventDefault();
      chatRef.current?.focus();
      return;
    }
    if (k === "escape") {
      if (!panel && !game && !showLog && !showGestures && !mine.inFloor && !mine.panelOpen && !kara.panelOpen && !farmPanel) {
        e.preventDefault();
        setPanel("menu");
      }
      return;
    }
    const inM = mine.inMine;
    const map: Record<string, () => void> = {
      c: () => openPanel("char"),
      i: () => openPanel("inventory"),
      l: openQuests,
      m: () => openPanel("map"),
      o: () => openPanel("rooms"),
      u: () => openPanel("community"),
      y: () => openPanel("auction"),
      t: () => openPanel("season"),
      p: () => openPanel("shop"),
      ...(inM ? {} : { k: () => openPanel("skills") }),
      ...(s.isOwner ? { b: () => setEdit((v) => !v) } : {}),
    };
    if (map[k]) {
      e.preventDefault();
      play("click");
      map[k]();
      return;
    }
    // G: cavar (con un mapa del tesoro, dentro de su círculo)
    if (k === "g" && !edit && nearTreasure) {
      e.preventDefault();
      dig();
      return;
    }
    // F: pegarle al jefe de mundo (si está aquí)
    if (k === "f" && !edit && rpg.wb && !rpg.wb.dead && s.room?.owner === rpg.wb.room) {
      e.preventDefault();
      play("pop");
      send({ t: "wb-hit" });
      return;
    }
    // Z X V N: la barra rápida (comida y pociones)
    const qk = QB_KEYS.indexOf(k);
    if (qk >= 0 && !edit) {
      if (rpg.useSlot(qk)) e.preventDefault();
      return;
    }
    // 1…8 en tu granja: las herramientas (como las habilidades en la mina)
    if (/^[1-8]$/.test(k) && myFarm && !panel && !farmPanel && !edit) {
      const t = FARM_TOOLS[Number(k) - 1];
      if (t) {
        e.preventDefault();
        if (t.id !== farmTool) play("click");
        setFarmTool(t.id);
        return;
      }
    }
    // 1…9: la barra de acciones (en los pisos de la mina, esas teclas son las habilidades)
    if (/^[1-9]$/.test(k) && !mine.inFight && !panel) {
      const a = hudActions[Number(k) - 1];
      if (a && !a.disabled) {
        e.preventDefault();
        a.onClick();
      }
    }
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => hotRef.current(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  return (
    <div className={`ht ${full ? "is-full" : ""}`} ref={rootRef}>

      <RoomView
        s={s}
        me={me}
        edit={edit && s.isOwner}
        placing={placing}
        selected={selected}
        passThrough={(x, y) => (myFarm && !edit && plotAt(x, y) >= 0) || mine.inFloor}
        mineDraw={mine.draw}
        onFrame={kara.inKaraoke ? kara.onFrame : undefined}
        onPick={(wx, wy) => !edit && mine.onPick(wx, wy)}
        onAvatar={(login) => {
          setCard(login);
          setPanel("player");
        }}
        grid={edit && s.isOwner && showGrid}
        hoverRef={hoverTile}
        hotAt={edit && s.isOwner && !placing ? hoverItem : undefined}
        onRight={onRight}
        onEyedrop={(x, y) => edit && s.isOwner && cloneOf(itemAt(x, y))}
        onPaintMany={(tiles) => {
          stroke.current = { k: "batch", list: [] };
          tiles.forEach(([x, y]) => paintAt(x, y));
          stroke.current = null;
        }}
        paintable={(s.zoneEdit && edit && zoneBrush !== undefined && zoneBrush.mode !== "fill") || (!!placing && placing.uid === undefined && (furniDef(placing.id)?.size ?? [2, 2]).join() === "1,1")}
        onPaint={(x, y) => paintAt(x, y)}
        onStroke={() => (stroke.current = { k: "batch", list: [] })}
        onGrab={(x, y) => grabAt(x, y)}
        onDrop={(x, y) => commitPlace(x, y)}
        pending={pendingAt}
        whyAt={placeWhyHere}
        onTile={(x, y) => {
          if (!room) return;
          pendingAct.current = null;
          // Mina: rocas, escaleras, cofres, elevador, herrería y gremio
          if (!edit && (mine.inMine || mine.wild) && mine.onTile(x, y)) return;
          if (edit && s.isOwner) {
            if (s.zoneEdit && zoneBrush !== undefined) return paintAt(x, y);
            if (placing) {
              // En celular: el primer toque muestra dónde quedaría; el segundo (o «✓») lo pone
              if (coarse && !(pendingAt && pendingAt[0] === x && pendingAt[1] === y)) {
                setPending([x, y]);
                return;
              }
              commitPlace(x, y);
              return;
            }
            const hit = itemAt(x, y);
            setSelected(hit ? hit.uid : null);
            return;
          }
          // Gente del pueblo (NPC): caminas a su lado, te dice algo y abre lo suyo
          {
            const it = itemAt(x, y);
            const npc = it ? NPC_BY_ID[it.id] : undefined;
            if (it && npc) {
              approachItem(it, () => {
                play("open");
                toast(true, `🗨️ ${npc.name}: ${npc.lines[Math.floor(Math.random() * npc.lines.length)]}`);
                if (npc.opens === "quests") (send({ t: "qs-get" }), setPanel("quests"));
                else if (npc.opens === "shop") setPanel("shop");
                else if (npc.opens === "wardrobe") setPanel("wardrobe");
                else if (npc.opens === "map") setPanel("map");
                else if (npc.opens === "market" && inMuelle) setGame("market");
                else if (npc.opens === "tackle" && inMuelle) setGame("tackle");
                else if (npc.opens === "roulette" && inCasino) setGame("rl");
                else if (npc.opens === "songs" && kara.inKaraoke) kara.openSongs();
              });
              return;
            }
          }
          // Mundo abierto: edificios (caminar a su puerta), piedra de viaje, tablones y letreros
          if (room.world) {
            const it = itemAt(x, y);
            if (it) {
              const def = furniDef(it.id);
              if (def && /^wd_(casino|karaoke|house_|cave|gate)/.test(it.id)) {
                const [w, d] = rotSize(def, it.r);
                const ex = room.exits?.find((e) => e.kind === "door" && e.y === it.y + d && e.x >= it.x && e.x < it.x + w);
                if (ex) {
                  play("click");
                  moveTo(ex.x, ex.y);
                  return;
                }
                if (it.id.startsWith("wd_house_")) return (play("click"), toast(true, "🏠 Aquí vive un vecino de Zedria. Tu casa está en el Barrio de los Hogares, al este del pueblo"));
              }
              if (it.id === "wd_stone") return approachItem(it, () => (play("open"), setPanel("map")));
              if (it.id === "wd_npc_ilse" || it.id === "wd_qboard") {
                return approachItem(it, () => {
                  play("open");
                  send({ t: "qs-get" });
                  setPanel("quests");
                });
              }
              if (it.id === "wd_dungeon") return (play("click"), toast(false, "🗝️ La Mazmorra de Tharn está sellada con cadenas… por ahora"));
              if (it.id === "wd_board") return approachItem(it, () => (room.owner === VALLE ? (play("open"), openFarms()) : (play("open"), send({ t: "rooms" }), setRoomsTab("people"), setPanel("rooms"))));
              if (it.id === "wd_sign") {
                play("click");
                const roads = (room.exits ?? []).filter((e) => e.kind === "edge").map((e) => `${["⬇️", "➡️", "⬆️", "⬅️"][e.dir ?? 0]} ${e.label}`);
                return toast(true, `🪧 ${roads.join(" · ")}`);
              }
            }
          }
          // Casino: tocar una mesa abre su juego (y tocar un banco del blackjack, se sienta)
          if (room.owner === CASINO_ROOM) {
            // Tragamonedas: se abre la máquina y el avatar camina a pararse enfrente
            const slot = room.items.find((p) => p.id === "slot_machine" && p.x === x && p.y === y);
            if (slot) return approachItem(slot, () => (play("click"), setGame({ slot: slot.uid })));
            if (inRect(x, y, RL_TABLE)) return approach(RL_TABLE.x, RL_TABLE.y, RL_TABLE.w, RL_TABLE.d, () => (play("click"), setGame("rl")));
            if (inRect(x, y, BJ_TABLE)) return approach(BJ_TABLE.x, BJ_TABLE.y, BJ_TABLE.w, BJ_TABLE.d, () => (play("click"), setGame("bj")));
            const stool = BJ_STOOLS.findIndex(([a, b]) => a === x && b === y);
            if (stool >= 0) {
              const taken = s.cas?.bj.seats[stool];
              if (taken && taken.login !== me) return toast(false, `Ese lugar es de ${taken.name}`);
              return approach(BJ_TABLE.x, BJ_TABLE.y, BJ_TABLE.w, BJ_TABLE.d, () => {
                setGame("bj");
                if (!taken) send({ t: "bj-sit", seat: stool });
              }, 2);
            }
          }
          // Muelle: tocar el agua prepara la caña; los puestos abren su tienda
          if (room.owner === MUELLE_ROOM) {
            const fishing = s.fishEvt && (s.fishEvt.st === "wait" || s.fishEvt.st === "fight") && game === "fish";
            if ((room.noWalk ?? []).includes(`${x},${y}`)) {
              if (fishing) return;
              return pickWater(x, y);
            }
            const stall = room.items.find((p) => {
              const def = furniDef(p.id);
              return (p.id === "fish_stall" || p.id === "tackle_stall") && def && footprint(def, p.x, p.y, p.r).some(([a, b]) => a === x && b === y);
            });
            if (stall) return approachItem(stall, () => (play("click"), setGame(stall.id === "fish_stall" ? "market" : "tackle")));
          }
          // Granja de otro: ayudar a regar sus cultivos
          if (inFarm && !myFarm && !inGreenhouse && room.crops?.[`${x},${y}`]) {
            play("click");
            farmWork(x, y, "water");
            return;
          }
          // Granja propia: los puestos abren su ventana y la tierra se trabaja con la herramienta
          if (myFarm) {
            // Un animal (o la mascota) cerca de donde tocaste: acariciarlo y recoger
            if (!inGreenhouse && room.animals?.length) {
              const now = performance.now();
              let best: { id: number; d: number; x: number; y: number } | null = null;
              for (const a of room.animals) {
                const p = animalPos(a, room, now);
                const d = Math.hypot(p.x - x, p.y - y);
                if (d <= 1.3 && (!best || d < best.d)) best = { id: a.id, d, x: Math.round(p.x), y: Math.round(p.y) };
              }
              if (best) {
                play("click");
                send({ t: "fm-animal", id: best.id });
                return;
              }
            }
            const hit = (...ids: string[]) =>
              room.items.some((p) => {
                const def = furniDef(p.id);
                return ids.includes(p.id) && def && footprint(def, p.x, p.y, p.r).some(([a, b]) => a === x && b === y);
              });
            const at = (...ids: string[]) =>
              room.items.find((p) => {
                const def = furniDef(p.id);
                return ids.includes(p.id) && def && footprint(def, p.x, p.y, p.r).some(([a, b]) => a === x && b === y);
              });
            // (se abre al llegar a su lado)
            const open = (p: NonNullable<typeof farmPanel>, ...ids: string[]) => approachItem(at(...ids)!, () => (play("click"), setFarmPanel(p)));
            if (hit("shipping_bin")) return open("ship", "shipping_bin");
            if (hit("seed_stall")) return open("seeds", "seed_stall");
            if (hit("tool_shed")) return open("shed", "tool_shed");
            if (hit("farmhouse")) return open("book", "farmhouse");
            if (hit("sale_sign", "sale_sign_off")) return open("plot", "sale_sign", "sale_sign_off");
            if (hit("greenhouse")) return approachItem(at("greenhouse")!, () => (play("open"), send({ t: "join", room: greenhouseId(me) })));
            const hive = at("beehive");
            if (hive) return approachItem(hive, () => (play("click"), send({ t: "fm-hive", uid: hive.uid })));
            if (hit("coop", "barn_a")) return open("animals", "coop", "barn_a");
            if (hit("pet_bowl")) return approachItem(at("pet_bowl")!, () => (play("plop"), send({ t: "fm-bowl" })));
            const fixedAt = (pred: (id: string) => boolean) =>
              room.items.find((p) => {
                const def = furniDef(p.id);
                return pred(p.id) && def && footprint(def, p.x, p.y, p.r).some(([a, b]) => a === x && b === y);
              });
            const mach = fixedAt((id) => !!MACHINES[id]);
            if (mach) {
              return approachItem(mach, () => {
                play("click");
                const w = ctl.current.s.room?.work?.[mach.uid];
                if (w) send({ t: "fm-machine", uid: mach.uid });
                else setFarmMachine({ uid: mach.uid, id: mach.id });
              });
            }
            const tree = fixedAt((id) => !!FRUIT_TREES[id]);
            if (tree) return approachItem(tree, () => (play("click"), send({ t: "fm-tree", uid: tree.uid })));
            const giant = fixedAt((id) => id.startsWith("giant_"));
            if (giant) return approachItem(giant, () => (play("click"), send({ t: "fm-giant", uid: giant.uid })));
            // Hierba, piedra, rama o algo silvestre: se camina y se quita (o se recoge)
            if (room.props?.[`${x},${y}`]) {
              play("click");
              farmWork(x, y, farmTool === "walk" || farmTool === "water" || farmTool === "plant" || farmTool === "fert" ? "auto" : farmTool);
              return;
            }
            // Encima hay algo puesto (un camino, una banca, una lámpara…): se camina, se sienta o se prende
            const covered = room.items.some((p) => {
              const def = furniDef(p.id);
              return p.uid >= FIXED_UID && def && footprint(def, p.x, p.y, p.r).some(([a, b]) => a === x && b === y);
            });
            const k = covered ? -1 : inGreenhouse ? (ghPlantable(x, y) ? 0 : -1) : plotAt(x, y);
            // Modo libre: se camina; si tocas un cultivo te dice cuánto le falta
            if (farmTool === "walk") {
              const c = k >= 0 ? room.crops?.[`${x},${y}`] : undefined;
              if (c) {
                play("click");
                toast(true, cropInfo(c, inGreenhouse, s.farm, farmSkew.current));
                return;
              }
            }
            // Los terrenos sin comprar se pueden cruzar caminando (se compran en su letrero)
            else if (k >= 0 && (inGreenhouse || (s.farm && k < s.farm.plots))) {
              play("click");
              farmWork(x, y);
              return;
            }
          }
          // Karaoke: la rockola abre las canciones; la pantalla, el video en grande
          const kr = kara.inKaraoke ? room.items.find((p) => p.id.startsWith("kr_") && footprint(furniDef(p.id)!, p.x, p.y, p.r).some(([a, b]) => a === x && b === y)) : undefined;
          if (kr && kr.id === "kr_jukebox" && kara.inKaraoke) return approachItem(kr, () => kara.onItem(kr.id));
          if (kr && kara.onItem(kr.id)) return;
          // Una maquinita de arcade: se abre su juego
          const arcade = room.items.find((p) => {
            const def = furniDef(p.id);
            return def?.arcade && footprint(def, p.x, p.y, p.r).some(([a, b]) => a === x && b === y);
          });
          const arcadeId = arcade ? furniDef(arcade.id)?.arcade : undefined;
          if (arcadeId) return approachItem(arcade!, () => (play("click"), setGame({ arcade: arcadeId })));
          // Tocar una lámpara, la tele, la maquinita…: se prende o se apaga
          const toggle = room.items.find((p) => {
            const def = furniDef(p.id);
            return def?.toggle && footprint(def, p.x, p.y, p.r).some(([a, b]) => a === x && b === y);
          });
          if (toggle) return approachItem(toggle, () => (play("click"), send({ t: "use", uid: toggle.uid })));
          moveTo(x, y);
        }}
      >
        {showLog && room && <ChatLog s={s} onClose={closeLog} />}
        {(mine.inMine || mine.wild) && !showLog && !edit && mine.hud}
        {myFarm && !showLog && !edit && (
          <FarmBar s={s.farm} inGreenhouse={inGreenhouse} onExit={() => (play("click"), send({ t: "join", room: farmId(me) }))} tool={farmTool} setTool={setFarmTool} seed={farmSeed} setSeed={setFarmSeed} fert={farmFert} setFert={setFarmFert} onOpen={(p) => (play("click"), p === "visit" ? openFarms() : setFarmPanel(farmPanel === p ? null : p))} />
        )}
        {kara.screen}
        {kara.inKaraoke && !showLog && kara.hud}
        {!kara.inKaraoke && !showLog && !edit && <VoiceDock vr={vr} />}
        <RotateHint need={isMineFloor(room?.owner)} place="La mina" />
      {room && !edit && (
        <PlayerFrame
          portrait={<FaceThumb look={s.look} style="normal" />}
          name={s.me?.name ?? session.name}
          place={room.name}
          sub={room.zone === "muelle" ? <MuelleClock /> : room.zone === "granja" ? <FarmClock farm={myFarm ? s.farm : null} owner={myFarm ? null : room.ownerName} /> : room.zone ? "Zona común" : s.isOwner ? "Tu cuarto" : `de ${room.ownerName}`}
          coins={s.wallet.balance}
          cur={cur}
          pending={pending > 0 ? `${pending} por cobrar` : (s.fish?.owed ?? 0) > 0 ? `+${(s.fish?.owed ?? 0).toLocaleString("es-MX")} por cobrar` : null}
          daily={s.daily.ready ? s.daily.amount : null}
          onDaily={() => send({ t: "daily" })}
          onPortrait={() => setPanel(panel === "char" ? null : "char")}
          vitals={<VitalBars v={vitals} />}
          stamina={stamina}
          running={RUN.on}
          extra={
            !room.zone ? (
              <button type="button" className={`hud-me__like ${s.liked ? "is-on" : ""}`} disabled={s.isOwner} title={s.isOwner ? "Likes de tu cuarto" : s.liked ? "Quitar like" : "Me gusta este cuarto"} onClick={() => send({ t: "like" })}>
                {s.liked || s.isOwner ? "❤" : "♡"} {s.likes}
              </button>
            ) : null
          }
        />
      )}
      {room && !edit && <PartyFrames rpg={rpg} me={me} send={send} />}
      {room && !edit && !game && <QuickBar rpg={rpg} send={send} phone={phone} onOpen={() => setPanel("inventory")} />}
      <AskCards rpg={rpg} />
      {room && !edit && !game && <TutorialCard rpg={rpg} send={send} />}
      {room && !edit && <EventChip rpg={rpg} />}
      {!edit && (
        <WorldBossBar
          rpg={rpg}
          send={send}
          room={s.room?.owner ?? null}
          me={me}
          myPos={(() => {
            const a = s.avatars[me];
            return a ? [Math.round(avPos(a, performance.now()).x), Math.round(avPos(a, performance.now()).y)] : null;
          })()}
          onGo={() => {
            // Se viaja desde una piedra de viaje: si no estás junto a una, se abre el mapa
            play("open");
            setPanel("map");
          }}
          onWalk={(x, y) => moveTo(x, y)}
        />
      )}
      {rpg.trade && (
        <GameWindow id="trade" icon="🤝" size="md" title={`Intercambio con ${rpg.trade.otherName}`} onClose={() => send({ t: "tr-cancel" })}>
          <TradeWindow rpg={rpg} send={send} cur={cur} balance={s.wallet.balance} />
        </GameWindow>
      )}
      <div className="hud-tr">
        <HudTools tools={hudTools} />
        {room?.world && !edit && (
          <Minimap
            room={room}
            avatars={s.avatars}
            me={me}
            onGo={(x, y) => (play("click"), moveTo(x, y))}
            fog={TOWN_ZONES.has(worldZoneOf(room.owner)) ? null : { all: POIS.some((p) => p.zone === room.owner && p.kind === "vista" && !!rpg.ex?.disc.includes(p.id)) }}
            pois={POIS.filter((p) => p.zone === room.owner && !!rpg.ex?.disc.includes(p.id))}
            tmap={tmapHere}
          />
        )}
        {s.quests && room && !isMineFloor(room.owner) && !edit && <QuestTracker list={s.quests.list} onOpen={openQuests} />}
      </div>
      {room && !showLog && !edit && <ChatFeed log={s.log} onOpen={() => setShowLog(true)} />}
      {room && !edit && coarse && !game && <Joystick onDir={onJoy} />}
      {room && !edit && coarse && !game && (
        <button type="button" className={`hud-roll ${stamina < ROLL_COST ? "is-off" : ""}`} onPointerDown={(e) => (e.stopPropagation(), doRoll())} onClick={(e) => e.stopPropagation()} aria-label="Voltereta">
          🌀
        </button>
      )}
      {room && !edit && nearTreasure && (
        <button type="button" className="hud-dig" onClick={(e) => (e.stopPropagation(), dig())} title="Cavar aquí (G)">
          <span aria-hidden>⛏️</span>
          <b>Cavar</b>
        </button>
      )}
      {foundFx && (
        <div className="wd-found" key={foundFx.at} aria-live="polite">
          <small>{POI_KIND[foundFx.poi.kind].emoji} {foundFx.poi.kind === "vista" ? "Mirador descubierto" : foundFx.poi.kind === "secreto" ? "¡Secreto descubierto!" : foundFx.poi.kind === "tesoro" ? "¡Tesoro encontrado!" : foundFx.poi.kind === "cueva" ? "Cueva descubierta" : "Lugar descubierto"}</small>
          <b>{foundFx.poi.name}</b>
          <p>{foundFx.poi.desc}</p>
          <em>
            +{foundFx.coins.toLocaleString("es-MX")} {cur}
            {foundFx.items.length ? ` · ${foundFx.items.join(" · ")}` : ""}
          </em>
          <i>
            {foundFx.zone ? `¡Exploraste todo ${foundFx.zone}! +${foundFx.bonus.toLocaleString("es-MX")} ${cur}` : `Lugares de la zona: ${foundFx.n}/${foundFx.of}`}
          </i>
        </div>
      )}
      {zoneFx && (
        <div className="wd-fade" key={zoneFx.at} aria-live="polite">
          <div className="wd-fade__title">
            <b>{zoneFx.name}</b>
            {zoneFx.sub ? <small>{zoneFx.sub}</small> : null}
          </div>
        </div>
      )}
      </RoomView>

      {/* Clic derecho sobre algo puesto: su menú */}
      {edit && s.isOwner && ctxMenu && (() => {
        const it = room?.items.find((i) => i.uid === ctxMenu.uid);
        if (!it) return null;
        const fixedEss = inFarm && it.uid < FIXED_UID && FIXED_ESSENTIAL.has(it.id);
        const close = () => setCtxMenu(null);
        return (
          <>
            <div className="bd-ctx-bg" onPointerDown={close} onContextMenu={(e) => (e.preventDefault(), close())} />
            <div className="bd-ctx" style={{ left: Math.min(ctxMenu.px, window.innerWidth - 190), top: Math.min(ctxMenu.py, window.innerHeight - (SHIFT_RE.test(it.id) ? 290 : 220)) }}>
              <b>{ITEM_BY_ID[it.id]?.name ?? it.id}</b>
              <button type="button" onClick={() => (close(), setSelected(null), setPlacing({ id: it.id, r: it.r, uid: it.uid }))}>
                ✥ Mover <kbd>M</kbd>
              </button>
              <button type="button" onClick={() => (close(), rotateRef.current(1))}>
                ⟳ Girar <kbd>R</kbd>
              </button>
              {!(inFarm && it.uid < FIXED_UID) && (
                <>
                  <button type="button" onClick={() => (close(), layerSel(1, it))}>
                    ⬆ Traer al frente <kbd>]</kbd>
                  </button>
                  <button type="button" onClick={() => (close(), layerSel(-1, it))}>
                    ⬇ Mandar atrás <kbd>[</kbd>
                  </button>
                </>
              )}
              {/* Edificio con puerta (zonas, solo administradores): correr la entrada por su frente */}
              {room?.exits?.some((e) => e.link?.uid === it.uid) && (
                <div className="bd-ctx__seg" role="group" aria-label="Entrada del edificio">
                  <span>Entrada</span>
                  <button type="button" onClick={() => (play("rotate"), send({ t: "door-shift", uid: it.uid, d: -1 }))} aria-label="Correr la entrada a un lado">
                    ◀
                  </button>
                  <button type="button" onClick={() => (play("rotate"), send({ t: "door-shift", uid: it.uid, d: 1 }))} aria-label="Correr la entrada al otro lado">
                    ▶
                  </button>
                </div>
              )}
              {SHIFT_RE.test(it.id) && (
                <div className="bd-ctx__seg" role="group" aria-label="Lugar en la casilla">
                  <span>Lugar en la casilla</span>
                  {(
                    [
                      [-1, "Atrás"],
                      [0, "Centro"],
                      [1, "Frente"],
                    ] as Array<[number, string]>
                  ).map(([o, label]) => (
                    <button
                      key={o}
                      type="button"
                      className={(it.o ?? 0) === o ? "is-on" : ""}
                      onClick={() => {
                        if ((it.o ?? 0) === o) return;
                        play("rotate");
                        send({ t: "layer-item", uid: it.uid, o });
                        pushUndo({ k: "shift", uid: it.uid, o: it.o ?? 0 });
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {!(inFarm && it.uid < FIXED_UID) && (
                <button type="button" disabled={leftOf(it.id) <= 0} onClick={() => (close(), cloneOf(it))}>
                  ⧉ Poner otro igual <kbd>C</kbd> <small>{leftOf(it.id) > 0 ? `×${leftOf(it.id)}` : "0"}</small>
                </button>
              )}
              {!fixedEss && (
                <button type="button" onClick={() => (close(), storeSel())}>
                  📦 Guardar <kbd>Supr</kbd>
                </button>
              )}
            </div>
          </>
        );
      })()}

      {edit && s.isOwner && s.zoneEdit && room && zoneBrush !== undefined && (
        <TerrainBar
          brush={zoneBrush}
          look={s.look}
          onBrush={(b) => {
            if (b) lastBrush.current = b;
            setZoneBrush(b);
            if (b !== undefined) (setPlacing(null), setSelected(null));
          }}
        />
      )}
      {/* Construir / decorar: tus cosas a la mano y lo que estás haciendo */}
      {edit && s.isOwner && room && (
        <BuildBar
          look={s.look}
          inFarm={inFarm}
          zone={s.zoneEdit}
          onReset={() => {
            if (window.confirm("¿Dejar esta zona como venía de fábrica? Se pierde todo lo que acomodaron.")) send({ t: "zone-reset" });
          }}
          owned={s.owned}
          left={leftOf}
          placing={placing}
          sel={sel}
          canStore={canStore}
          canUndo={undoN > 0}
          canRedo={redoN > 0}
          onRedo={() => void redoLast()}
          grid={showGrid}
          onGrid={() => buildKeyRef.current("grid")}
          pending={!!pendingAt}
          Thumb={Thumb}
          onPick={(id) => (play("click"), setZoneBrush(undefined), setSelected(null), setPlacing({ id, r: placing?.id === id ? placing.r : 0 }))}
          painting={zoneBrush !== undefined}
          onPaint={
            s.zoneEdit
              ? () => {
                  play("click");
                  if (zoneBrush !== undefined) setZoneBrush(undefined);
                  else (setPlacing(null), setSelected(null), setZoneBrush(lastBrush.current));
                }
              : undefined
          }
          onRotate={() => rotateRef.current()}
          onCancel={() => (setPlacing(null), setSelected(null))}
          onMove={() => sel && (setPlacing({ id: sel.id, r: sel.r, uid: sel.uid }), setSelected(null))}
          onStore={() => void storeSel()}
          onUndo={() => void undoLast()}
          onDone={() => (setEdit(false), setPlacing(null), setSelected(null))}
          onShop={() => (inFarm ? (setEdit(false), setFarmPanel("seeds")) : setPanel("shop"))}
          onStorage={s.zoneEdit ? undefined : () => (play("click"), setPanel(panel === "storage" ? null : "storage"))}
          onConfirm={() => pendingAt && commitPlace(pendingAt[0], pendingAt[1])}
        />
      )}

      {/* La barra de abajo: chat, acciones (1…9) y el menú del juego */}
      <HudBar
        chat={
            <form
              className="ht-chat hud-chat"
              onSubmit={(e) => {
                e.preventDefault();
                const t = text.trim();
                if (!t) return;
                // Comandos: /w usuario mensaje (privado) · /r mensaje (responder) · /g mensaje (gremio)
                const w = /^\/(?:w|m|susurro)\s+@?([a-z0-9_]{2,25})\s+(.+)$/i.exec(t);
                const r = /^\/r\s+(.+)$/i.exec(t);
                const gm = /^\/g\s+(.+)$/i.exec(t);
                if (w) send({ t: "pm", to: w[1].toLowerCase(), text: w[2] });
                else if (r) send({ t: "pm", text: r[1] });
                else if (gm) send({ t: "gd-chat", text: gm[1] });
                else send({ t: "say", text: t });
                setText("");
              }}
            >
              <button type="button" title="Historial del chat" className={showLog ? "is-on" : ""} onClick={() => setShowLog((v) => !v)} disabled={!room}>
                💬
              </button>
              <input
                ref={chatRef}
                value={text}
                maxLength={100}
                onChange={(e) => setText(e.target.value)}
                placeholder={muted ? `Estás silenciado (${Math.ceil((s.mutedUntil - Date.now()) / 60_000)} min)` : room ? "Escribe algo…" : "…"}
                disabled={!room || muted}
              />
              <button type="button" title="Gestos" className={showGestures ? "is-on" : ""} onClick={() => setShowGestures((v) => !v)} disabled={!room}>
                😊
              </button>
              <button type="submit" disabled={!room || !text.trim()}>
                Enviar
              </button>
            </form>
        }
        actions={hudActions}
        menu={hudMenu}
      />

      {inCasino && game === "rl" && s.cas && <RoulettePanel v={s.cas} me={me} balance={s.wallet.balance} cur={cur} send={send} onClose={() => setGame(null)} />}
      {game && typeof game === "object" && "arcade" in game && <ArcadePanel game={game.arcade === "*" ? null : game.arcade} me={me} send={send} onClose={() => setGame(null)} />}
      {inCasino && game && typeof game === "object" && "slot" in game && s.cas && (
        <SlotPanel key={game.slot} v={s.cas} uid={game.slot} result={s.slot} errAt={s.errAt} balance={s.wallet.balance} cur={cur} send={send} onClose={() => setGame(null)} />
      )}
      {inCasino && game === "bj" && s.cas && <BlackjackPanel v={s.cas} me={me} balance={s.wallet.balance} cur={cur} send={send} onClose={() => setGame(null)} />}

      {inMuelle && game === "fish" && (
        <FishingPanel
          s={fishView}
          evt={s.fishEvt}
          target={fishAt}
          atSpot={atSpot}
          send={send}
          onBite={localBite}
          onClose={() => setGame(null)}
          onMarket={() => setGame("market")}
          errAt={s.errAt}
          onAuto={() => {
            // El agua más cercana a donde estás (que tenga orilla para pararse)
            const mine = s.avatars[me];
            if (!room || !mine) return;
            const e = mine.path.length ? mine.path[mine.path.length - 1] : [mine.x, mine.y];
            const w = (room.noWalk ?? []).map((k) => k.split(",").map(Number) as [number, number]).sort((a, b) => Math.hypot(a[0] - e[0], a[1] - e[1]) - Math.hypot(b[0] - e[0], b[1] - e[1]));
            // Un poco adentro del agua (no pegado a la orilla) se ve mejor el lance
            const far = w.find((t) => Math.hypot(t[0] - e[0], t[1] - e[1]) >= 2) ?? w[0];
            if (far) pickWater(far[0], far[1]);
          }}
        />
      )}
      {inMuelle && game === "market" && <MarketPanel s={fishView} cur={cur} send={send} onClose={() => setGame(null)} />}
      {inMuelle && (game === "tackle" || game === "dex") && (
        <TacklePanel key={game} s={fishView} cur={cur} balance={s.wallet.balance} buying={s.fishBuying} tab={game === "dex" ? "dex" : "gear"} send={send} onClose={() => setGame(null)} />
      )}

      {mine.panels}
      {kara.panels}
      {vr.panelEl(kara.inKaraoke ? kara.openSongs : undefined)}
      {panel === "mod" && s.role && <ModPanel view={s.modview} role={s.role} send={send} onClose={() => setPanel(null)} />}
      <Announce a={s.announce} onDone={clearAnnounce} />
      {myFarm && farmPanel === "seeds" && <SeedShopPanel s={s.farm} cur={cur} balance={s.wallet.balance} buying={s.farmBuying} owned={s.owned} send={send} onClose={() => setFarmPanel(null)} />}
      {myFarm && farmPanel === "shed" && <ShedPanel s={s.farm} cur={cur} balance={s.wallet.balance} buying={s.farmBuying} send={send} onClose={() => setFarmPanel(null)} />}
      {myFarm && farmPanel === "ship" && <ShipPanel s={s.farm} cur={cur} send={send} onClose={() => setFarmPanel(null)} />}
      {myFarm && farmPanel === "plot" && <PlotPanel s={s.farm} cur={cur} balance={s.wallet.balance} buying={s.farmBuying} send={send} onClose={() => setFarmPanel(null)} />}
      {myFarm && farmPanel === "book" && <FarmBookPanel s={s.farm} cur={cur} send={send} onClose={() => setFarmPanel(null)} />}
      {myFarm && farmPanel === "animals" && <AnimalsPanel s={s.farm} cur={cur} balance={s.wallet.balance} buying={s.farmBuying} send={send} onClose={() => setFarmPanel(null)} />}
      {myFarm && farmPanel === "bundles" && <BundlesPanel s={s.farm} send={send} onClose={() => setFarmPanel(null)} />}
      {myFarm && farmPanel === "fest" && <FestPanel s={s.farm} cur={cur} send={send} onClose={() => setFarmPanel(null)} />}
      {myFarm && farmMachine && !farmPanel && <MachinePanel s={s.farm} machine={farmMachine} send={send} onClose={() => setFarmMachine(null)} />}
      {inFarm && !myFarm && farmGift && <GiftPanel s={s.farm} to={room?.ownerName ?? ""} send={send} onClose={() => setFarmGift(false)} />}

      {showGestures && room && (
        <div className="ht-gestures" role="menu">
          <span className="ht-gestures__sep">Con alguien a un lado</span>
          {GESTURES.filter((g) => g.pair).map((g) => (
            <button key={g.kind} type="button" onClick={() => (send({ t: "emote", kind: g.kind }), setShowGestures(false))}>
              <span aria-hidden>{g.icon}</span> {g.label}
            </button>
          ))}
          <span className="ht-gestures__sep">Gestos</span>
          {GESTURES.filter((g) => !g.pair).map((g) => (
            <button key={g.kind} type="button" onClick={() => (send({ t: "emote", kind: g.kind }), setShowGestures(false))}>
              <span aria-hidden>{g.icon}</span> {g.label}
            </button>
          ))}
          <span className="ht-gestures__sep">Caras</span>
          <div className="ht-gestures__faces">
            {EXPRESSIONS.map((e) => (
              <button key={e.id} type="button" title={e.name} onClick={() => (send({ t: "emote", kind: `x_${e.id}` }), setShowGestures(false))}>
                <span aria-hidden>{e.icon}</span> {e.name}
              </button>
            ))}
          </div>
        </div>
      )}
      {s.toast && s.toast.text && <p className={`ht-toast ${s.toast.ok ? "" : "is-error"}`}>{s.toast.text}</p>}
      {s.status !== "online" && room && <p className="ht-reconnect">Se cortó la conexión. Reconectando…</p>}
      {!s.hostOnline && pending > 0 && <p className="ht-note">La app del streamer está cerrada: tus compras se cobran y llegan en cuanto la abra.</p>}

      {panel === "shop" && (
        <GameWindow id="shop" icon="🛒" hotkey="P" size="xl" title={giftTo.trim() ? "Tienda · regalo" : "Tienda"} onClose={() => (setPanel(null), setGiftTo(""))}>
          <Shop
            s={s}
            giftTo={giftTo}
            setGiftTo={setGiftTo}
            onBuy={(id) => send(giftTo.trim() ? { t: "buy", id, to: giftTo.trim() } : { t: "buy", id })}
            onCancel={(id) => send({ t: "cancel", id })}
            onOnline={() => send({ t: "online" })}
          />
        </GameWindow>
      )}
      {panel === "wardrobe" && (
        <GameWindow id="wardrobe" icon="👕" size="lg" title="Ropero" onClose={() => setPanel(null)}>
          <Wardrobe s={s} onSave={(look) => (send({ t: "look", look }), setPanel(null))} onShop={() => setPanel("shop")} />
        </GameWindow>
      )}
      {panel === "rooms" && (
        <GameWindow id="rooms" icon="👥" hotkey="O" title="Social" onClose={() => setPanel(null)}>
          <Rooms s={s} me={me} start={roomsTab} onJoin={(owner) => (send({ t: "join", room: owner }), setPanel(null))} onOnline={() => send({ t: "online" })} onMap={() => setPanel("map")} />
        </GameWindow>
      )}
      {panel === "quests" && (
        <GameWindow id="quests" icon="📜" hotkey="L" title="Diario de misiones" onClose={() => setPanel(null)}>
          <QuestPanel q={s.quests} near={nearQuestGiver} wboss={rpg.me?.wb} onClaim={(id) => (play("coin"), send({ t: "qs-claim", id }))} />
        </GameWindow>
      )}
      {panel === "map" && (
        <GameWindow id="map" icon="🗺️" hotkey="M" size="lg" title="Mapa de Zedria" onClose={() => setPanel(null)}>
          <WorldMap s={s} me={me} ex={rpg.ex} tmap={rpg.me?.tmap ?? null} onTravel={(to) => (play("open"), send({ t: "travel", to }), setPanel(null))} />
        </GameWindow>
      )}
      {panel === "inventory" && (
        <GameWindow id="inventory" icon="🎒" hotkey="I" size="lg" title="Inventario" onClose={() => setPanel(null)}>
          <RpgInventory rpg={rpg} send={send} cur={cur} balance={s.wallet.balance} online={rpg.shopOpen} fish={s.fish?.bag ?? null} onSheet={() => setPanel("char")} />
        </GameWindow>
      )}
      {panel === "char" && (
        <GameWindow id="char" icon="🧙" hotkey="C" size="lg" title="Personaje" onClose={() => setPanel(null)}>
          <CharSheet rpg={rpg} send={send} look={s.look} name={s.me?.name ?? session.name} cur={cur} onWardrobe={() => setPanel("wardrobe")} onInventory={() => setPanel("inventory")} publicUrl={`${workerUrl.replace(/\/+$/, "")}/club/perfil/${me}`} toast={toast} />
        </GameWindow>
      )}
      {panel === "community" && (
        <GameWindow id="community" icon="🏰" hotkey="U" size="md" title="Amigos y gremio" onClose={() => setPanel(null)}>
          <CommunityPanel rpg={rpg} send={send} me={me} onWhisper={(login) => (setText(`/w ${login} `), setPanel(null), window.setTimeout(() => chatRef.current?.focus(), 50))} onParty={(login) => send({ t: "pt-invite", to: login })} />
        </GameWindow>
      )}
      {panel === "season" && (
        <GameWindow id="season" icon="🏆" hotkey="T" size="md" title="Temporada" onClose={() => setPanel(null)}>
          <SeasonPanel rpg={rpg} send={send} me={me} cur={cur} publicBase={workerUrl.replace(/\/+$/, "")} />
        </GameWindow>
      )}
      {panel === "auction" && (
        <GameWindow id="auction" icon="⚖️" hotkey="Y" size="md" title="Mercado de Zedria" onClose={() => setPanel(null)}>
          <AuctionPanel rpg={rpg} send={send} cur={cur} balance={s.wallet.balance} me={me} />
        </GameWindow>
      )}
      {panel === "storage" && room && (
        <GameWindow id="storage" icon="📦" size="lg" title="Almacén de muebles" onClose={() => setPanel(null)}>
          <Storage s={s} room={room} onPick={(id) => (setPlacing({ id, r: 0 }), setSelected(null), setEdit(true), setPanel(null))} onShop={() => setPanel("shop")} />
        </GameWindow>
      )}
      {panel === "player" && card && (
        <GameWindow id="player" icon="👤" size="sm" title={s.avatars[card]?.name ?? card} onClose={() => setPanel(null)}>
          <PlayerCard
            av={s.avatars[card] ?? null}
            login={card}
            mine={card === me}
            canKick={s.isOwner && !s.zoneEdit && card !== me}
            onWave={() => send({ t: "emote", kind: "wave" })}
            onEmote={(kind) => (send({ t: "emote", kind }), setPanel(null))}
            onVisit={() => (send({ t: "join", room: card }), setPanel(null))}
            onFarm={() => (send({ t: "join", room: farmId(card) }), setPanel(null))}
            onGift={() => (setGiftTo(card), setPanel("shop"))}
            party={rpg.party}
            me={me}
            onParty={() => (play("click"), send({ t: "pt-invite", to: card }))}
            onTrade={() => (play("click"), send({ t: "tr-ask", to: card }), setPanel(null))}
            onFriend={() => (play("click"), send({ t: "fr-add", to: card }))}
            onSocial={(kind) => (play("click"), socialWith(kind, card), setPanel(null))}
            onKick={() => (send({ t: "kick", login: card }), setPanel(null))}
            mod={
              s.role && card !== me ? (
                <ModActions login={card} name={s.avatars[card]?.name ?? card} role={s.role} targetRole={s.modview?.staff.find((x) => x.login === card)?.role ?? null} view={s.modview} send={send} />
              ) : null
            }
          />
        </GameWindow>
      )}
      {panel === "settings" && room && (
        <GameWindow id="settings" icon="🏠" size="xl" title="Tu cuarto" onClose={() => setPanel(null)}>
          <RoomSettings
            s={s}
            room={room}
            onSet={(p) =>
              p.__wpaint === "clear"
                ? send({ t: "wall-paint", clear: true })
                : p.__wpaint
                  ? send({ t: "wall-paint", cells: p.__wpaint, wall: p.wall, tint: p.tint })
                  : p.__paint === "clear"
                ? send({ t: "floor-paint", clear: true })
                : p.__paint
                  ? send({ t: "floor-paint", cells: p.__paint, floor: p.floor, tint: p.tint })
                  : send({ t: "room-set", ...p })
            }
            onShop={() => setPanel("shop")}
          />
        </GameWindow>
      )}
      {panel === "skills" && (
        <GameWindow id="skills" icon="✨" hotkey="K" title="Habilidades" onClose={() => setPanel(null)}>
          <SkillsPanel onUse={(kind) => (send({ t: "emote", kind }), setPanel(null))} />
        </GameWindow>
      )}
      {panel === "menu" && (
        <GameWindow id="menu" icon="⚙️" hotkey="Esc" size="sm" title="Menú del juego" onClose={() => setPanel(null)}>
          <GameMenu rows={menuRows} keys={HOTKEYS} />
        </GameWindow>
      )}
    </div>
  );
}

// ════════════════════ cuarto (canvas) ════════════════════

function RoomView({
  s,
  me,
  edit,
  placing,
  selected,
  onTile,
  onAvatar,
  marksAt,
  passThrough,
  children,
  grid,
  paintable,
  pending,
  whyAt,
  onPaint,
  onGrab,
  onDrop,
  hoverRef,
  hotAt,
  onRight,
  onEyedrop,
  onPaintMany,
  onStroke,
  mineDraw,
  onPick,
  onFrame,
}: {
  /** Karaoke: cada cuadro, la cámara (para pegar el video a la pantalla del cuarto) */
  onFrame?: (v: { zoom: number; ox: number; oy: number }) => void;
  /** Mina: monstruos, golpes y números de daño */
  mineDraw?: MineDraw | null;
  /** Antes que nada: ¿el clic le dio a algo que se dibuja (monstruos)? (coordenadas del cuarto) */
  onPick?: (wx: number, wy: number) => boolean;
  /** Empieza un trazo (todo lo que se pinte se deshace junto) */
  onStroke?: () => void;
  /** Aquí se deja la casilla bajo el puntero */
  hoverRef?: { current: [number, number] | null };
  /** Construir: lo que se resalta bajo el puntero */
  hotAt?: (x: number, y: number) => number | null;
  /** Clic derecho sin arrastrar (x, y de la casilla; px, py de la pantalla) */
  onRight?: (x: number, y: number, px: number, py: number) => void;
  /** Clic de la rueda: cuentagotas */
  onEyedrop?: (x: number, y: number) => void;
  /** Shift + arrastrar: llena un rectángulo */
  onPaintMany?: (tiles: Array<[number, number]>) => void;
  /** Construir: rejilla en el piso */
  grid?: boolean;
  /** Lo que pones es de 1×1: arrastrando se pone en cada casilla */
  paintable?: boolean;
  /** Celular: dónde quedaría (falta confirmar) */
  pending?: [number, number] | null;
  /** Por qué no se puede poner ahí (null = sí se puede) */
  whyAt?: (id: string, x: number, y: number, r: Rot, uid?: number) => string | null;
  onPaint?: (x: number, y: number) => void;
  /** Arrastrar algo puesto: true si lo agarró */
  onGrab?: (x: number, y: number) => boolean;
  onDrop?: (x: number, y: number) => void;
  /** Casillas donde tocar a un avatar cuenta como tocar el piso */
  passThrough?: (x: number, y: number) => boolean;
  /** Casillas que alcanza la herramienta de la granja bajo el puntero */
  marksAt?: (x: number, y: number) => Array<[number, number]> | null;
  /** Ventanitas encima del cuarto (el historial del chat) */
  children?: ReactNode;
  s: State;
  me: string;
  edit: boolean;
  placing: { id: string; r: Rot; uid?: number } | null;
  selected: number | null;
  onTile: (x: number, y: number) => void;
  onAvatar: (login: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const hover = useRef<[number, number] | null>(null);
  /** Casilla a la que mandaste caminar (marca que se desvanece) */
  const target = useRef<{ x: number; y: number; at: number } | null>(null);
  const view = useRef({ zoom: 2, ox: 0, oy: 0 });
  /** Cámara: centro actual (x, y) y a dónde va (tx, ty); se puede arrastrar */
  const camera = useRef<{ x: number; y: number; tx: number; ty: number; ready: boolean; drag: boolean; manualUntil: number; lx?: number; ly?: number }>({ x: 0, y: 0, tx: 0, ty: 0, ready: false, drag: false, manualUntil: 0 });
  /** Shift + arrastrar con caminos: el rectángulo que se va a llenar */
  const rect = useRef<Array<[number, number]> | null>(null);
  const longPress = useRef(0);
  const press = useRef<{ x: number; y: number; moved: boolean; id: number; mode: "cam" | "paint" | "rect" | "grab" | "drop"; tile: [number, number] | null; last?: [number, number]; done?: Set<string> } | null>(null);
  /** Zoom que elige el jugador (rueda del mouse o pellizco), sobre el automático */
  const userZoom = useRef(1);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: number; mx: number; my: number } | null>(null);
  // Cuarto nuevo: la cámara vuelve a tu avatar
  useEffect(() => {
    camera.current.ready = false;
    camera.current.manualUntil = 0;
  }, [s.room?.owner]);
  const latest = useRef({ s, edit, placing, selected, marksAt, grid, pending, whyAt, hotAt, mineDraw, onFrame });
  latest.current = { s, edit, placing, selected, marksAt, grid, pending, whyAt, hotAt, mineDraw, onFrame };
  // Teclado construyendo: flechas y WASD mueven la cámara, + / − acercan, F vuelve a tu avatar
  const keys = useRef(new Set<string>());
  const centerMe = useRef(false);
  useEffect(() => {
    const typing = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
    };
    const PAN: Record<string, string> = { arrowup: "u", arrowdown: "d", arrowleft: "l", arrowright: "r", w: "u", s: "d", a: "l", d: "r" };
    const down = (e: KeyboardEvent) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      // (fuera de construir, las flechas y WASD caminan)
      if (PAN[k] && latest.current.edit) {
        keys.current.add(PAN[k]);
        if (k.startsWith("arrow")) e.preventDefault();
      } else if (k === "+" || k === "=") userZoom.current = Math.min(3, userZoom.current * 1.15);
      else if (k === "-" || k === "_") userZoom.current = Math.max(0.6, userZoom.current / 1.15);
      else if (k === "f") (camera.current.manualUntil = 0), (centerMe.current = true);
    };
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (PAN[k]) keys.current.delete(PAN[k]);
    };
    const blur = () => keys.current.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const c = cv.current;
      const b = box.current;
      const st = latest.current;
      if (!c || !b || !st.s.room) return;
      const dpr = window.devicePixelRatio || 1;
      const W = b.clientWidth;
      const H = b.clientHeight;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
        c.width = Math.round(W * dpr);
        c.height = Math.round(H * dpr);
        c.style.width = `${W}px`;
        c.style.height = `${H}px`;
      }
      const rb = roomBounds(st.s.room);
      // Si cabe completo: el zoom más grande (en pasos de 0.5). En celular no cabe a
      // lo ancho: se ve a buen tamaño y la cámara sigue a tu avatar (o la arrastras)
      const fit = Math.min(W / rb.width, H / rb.height);
      // En los pisos de la mina se ve de cerca (para pelear) y la cámara te sigue
      const minePit = isMineFloor(st.s.room?.owner);
      // Mundo abierto: zonas grandes, se ven de cerca y la cámara te sigue
      const world = !!st.s.room?.world;
      const base = minePit ? (H < 520 || W < 640 ? 1.25 : 1.5) : world ? (H < 520 || W < 640 ? 1 : 1.25) : fit >= 1 ? Math.floor(fit * 2) / 2 : Math.max(0.6, Math.min(1, H / rb.height));
      // En pasos de 0.25 para que el pixel art no se vea disparejo
      const zoom = Math.max(0.5, Math.round(base * userZoom.current * 4) / 4);
      const now = performance.now();
      const cam = camera.current;
      const mine = st.s.avatars[me];
      // Tecla F: la cámara vuelve a tu avatar
      if (centerMe.current && mine) {
        centerMe.current = false;
        const p = avPos(mine, now);
        const [ax, ay] = iso(p.x, p.y);
        cam.tx = ax;
        cam.ty = ay - 30;
      }
      // Flechas / WASD: la cámara se recorre (más rápido si estás lejos)
      if (keys.current.size) {
        const v = 10 / zoom;
        const k = keys.current;
        cam.tx += ((k.has("r") ? 1 : 0) - (k.has("l") ? 1 : 0)) * v;
        cam.ty += ((k.has("d") ? 1 : 0) - (k.has("u") ? 1 : 0)) * v;
        cam.manualUntil = Infinity;
      }
      // Construyendo no se sigue al avatar: la cámara se queda donde estás poniendo cosas
      if (mine && !cam.drag && !st.edit) {
        const p = avPos(mine, now);
        const [ax, ay0] = iso(p.x, p.y);
        const ay = ay0 - 30;
        if (!cam.ready) {
          cam.tx = ax;
          cam.ty = ay;
        } else {
          // La cámara no se recentra a cada clic: solo se recorre cuando el avatar
          // se acerca a la orilla de la pantalla (como en los juegos de vista de arriba)
          const vw = W / zoom / 2;
          const vh = H / zoom / 2;
          let manual = now <= cam.manualUntil;
          // La moviste a mano: se queda ahí hasta que el avatar camina fuera de la vista
          if (manual && (Math.abs(ax - cam.tx) > vw - 24 || Math.abs(ay - cam.ty) > vh - 24)) {
            if (p.moving) cam.manualUntil = 0;
            manual = now <= cam.manualUntil;
          }
          if (!manual && (minePit || world)) {
            // Afuera y en la mina (explorar y pelear): la cámara te sigue de cerca y
            // se adelanta hacia donde vas (más si corres), para ver lo que viene
            const D = DIRS[p.dir] ?? [0, 0];
            const running = p.moving && !!mine.step && mine.step < (minePit ? MINE_STEP_MS : STEP_MS) * 0.8;
            const lead = p.moving ? (running ? 1.0 : 0.6) * Math.min(vw, vh) * 0.35 : 0;
            const [lx0, ly0] = iso(D[0], D[1]);
            const [ox0, oy0] = iso(0, 0);
            const ll = Math.hypot(lx0 - ox0, ly0 - oy0) || 1;
            cam.lx = (cam.lx ?? 0) + (((lx0 - ox0) / ll) * lead - (cam.lx ?? 0)) * 0.05;
            cam.ly = (cam.ly ?? 0) + (((ly0 - oy0) / ll) * lead * 0.8 - (cam.ly ?? 0)) * 0.05;
            const gx = ax + cam.lx;
            const gy = ay + cam.ly;
            const bx = vw * 0.06;
            const by = vh * 0.06;
            if (gx > cam.tx + bx) cam.tx += (gx - bx - cam.tx) * 0.25;
            else if (gx < cam.tx - bx) cam.tx += (gx + bx - cam.tx) * 0.25;
            if (gy > cam.ty + by) cam.ty += (gy - by - cam.ty) * 0.25;
            else if (gy < cam.ty - by) cam.ty += (gy + by - cam.ty) * 0.25;
          } else if (!manual) {
            const bx = vw * 0.45;
            const by = vh * 0.4;
            if (ax > cam.tx + bx) cam.tx = ax - bx;
            else if (ax < cam.tx - bx) cam.tx = ax + bx;
            if (ay > cam.ty + by) cam.ty = ay - by;
            else if (ay < cam.ty - by) cam.ty = ay + by;
          }
        }
      }
      // Centro de la vista (en unidades del cuarto), sin salirse del cuarto
      const half = (len: number, vis: number, lo: number, v: number) => (len * zoom <= vis ? lo + len / 2 : Math.min(lo + len - vis / zoom / 2, Math.max(lo + vis / zoom / 2, v)));
      const tx = half(rb.width, W, rb.left, cam.tx);
      const ty = half(rb.height, H, rb.top, cam.ty);
      if (cam.drag || !cam.ready) {
        cam.x = tx;
        cam.y = ty;
        cam.ready = true;
      } else {
        cam.x += (tx - cam.x) * 0.12;
        cam.y += (ty - cam.y) * 0.12;
      }
      cam.tx = half(rb.width, W, rb.left, cam.tx);
      cam.ty = half(rb.height, H, rb.top, cam.ty);
      const ox = Math.round(W / 2 - cam.x * zoom);
      const oy = Math.round(H / 2 - cam.y * zoom);
      view.current = { zoom, ox, oy };
      st.onFrame?.(view.current);
      (c as unknown as { __view?: unknown }).__view = view.current; // para pruebas
      const g = c.getContext("2d")!;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.imageSmoothingEnabled = false;
      // Sacudida de la pantalla en la mina (golpes fuertes, cuando te pegan)
      let shx = 0;
      let shy = 0;
      const sh = st.mineDraw?.shake;
      if (sh) {
        const el = performance.now() - sh.at;
        if (el < sh.ms) {
          const k = (1 - el / sh.ms) * sh.amp;
          shx = Math.round((Math.random() * 2 - 1) * k);
          shy = Math.round((Math.random() * 2 - 1) * k * 0.7);
        }
      }
      g.setTransform(zoom * dpr, 0, 0, zoom * dpr, (ox + shx) * dpr, (oy + shy) * dpr);
      const room = st.s.room;
      let ghost = null;
      const at = st.pending ?? hover.current;
      if (st.edit && st.placing && at) {
        const [x, y] = at;
        // Lo mismo que revisa el servidor (en la granja: tus terrenos o afuera, no el estanque ni la entrada)
        const why = st.whyAt ? st.whyAt(st.placing.id, x, y, st.placing.r, st.placing.uid ?? -1) : placeError(room, st.placing.id, x, y, st.placing.r, st.placing.uid ?? -1);
        ghost = { id: st.placing.id, x, y, r: st.placing.r, ok: !why, why: why ?? undefined, pending: !!st.pending };
      }
      drawRoom(g, {
        room,
        avatars: Object.values(st.s.avatars),
        now,
        me,
        hover: hover.current,
        target: target.current,
        ghost,
        grid: !!st.grid,
        hot: hover.current && st.hotAt ? st.hotAt(hover.current[0], hover.current[1]) : null,
        selected: st.selected,
        moving: st.placing?.uid ?? null,
        marks: rect.current ?? (hover.current && st.marksAt ? st.marksAt(hover.current[0], hover.current[1]) : null),
        mine: st.mineDraw ?? null,
      });
      if (room.exits?.length) {
        const meAv = st.s.avatars[me];
        drawExitLabels(g, room, now, meAv ? avPos(meAv, now) : null, hover.current, zoom);
      }
      drawLabels(g, Object.values(st.s.avatars), now, me, zoom);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [me]);

  const toTile = (e: React.PointerEvent): [number, number] | null => {
    const r = cv.current!.getBoundingClientRect();
    const { zoom, ox, oy } = view.current;
    const [x, y] = tileAt((e.clientX - r.left - ox) / zoom, (e.clientY - r.top - oy) / zoom);
    const [RW, RD] = s.room ? roomSize(s.room) : [ROOM_W, ROOM_D];
    return x >= 0 && y >= 0 && x < RW && y < RD ? [x, y] : null;
  };

  return (
    <div
      className={`ht-room ${edit ? "is-edit" : ""}`}
      ref={box}
      // Clic derecho = mover la cámara: sin el menú del navegador (copiar, inspeccionar…)
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
      {!s.room && <div className="ht-room__loading">{s.status === "online" ? "Entrando al cuarto…" : "Conectando con el club…"}</div>}
      <canvas
        ref={cv}
        // La rueda del mouse no hace el «autodesplazamiento» del navegador (es el cuentagotas)
        onMouseDown={(e) => e.button === 1 && e.preventDefault()}
        onWheel={(e) => {
          userZoom.current = Math.max(0.6, Math.min(3, userZoom.current * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
        }}
        onPointerDown={(e) => {
          if (performance.now() < tapBlockUntil) return;
          // Un dedo nuevo «principal» = empieza un gesto nuevo: se olvidan dedos viejos
          // (si alguno se levantó fuera del cuarto, se quedaba y todo parecía pellizco)
          if (e.isPrimary) pointers.current.clear();
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.current.size === 2) {
            // Dos dedos: pellizcar para acercar o alejar
            const [a, b] = [...pointers.current.values()];
            pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: userZoom.current, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
            press.current = null;
            camera.current.drag = false;
            return;
          }
          const tile = toTile(e);
          // Construyendo: arrastrar pone (caminos, cercas…) o agarra lo que hay; con clic derecho siempre se mueve la cámara
          const main = e.pointerType !== "mouse" || e.button === 0;
          const mode = edit && main && tile ? (paintable ? (e.shiftKey ? "rect" : "paint") : !placing && onGrab ? "grab" : "cam") : "cam";
          press.current = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId, mode, tile };
          // Celular: dejar el dedo sobre algo puesto abre su menú (como el clic derecho)
          window.clearTimeout(longPress.current);
          if (edit && tile && e.pointerType !== "mouse" && onRight && !placing && hotAt?.(tile[0], tile[1]) != null) {
            const pr0 = press.current;
            const [cx, cy] = [e.clientX, e.clientY];
            longPress.current = window.setTimeout(() => {
              if (press.current !== pr0 || pr0.moved) return;
              press.current = null;
              onRight(tile[0], tile[1], cx, cy);
            }, 480);
          }
          hover.current = tile;
          if (hoverRef) hoverRef.current = tile;
        }}
        onPointerMove={(e) => {
          if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pinch.current && pointers.current.size === 2) {
            const [a, b] = [...pointers.current.values()];
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            userZoom.current = Math.max(0.6, Math.min(3, (pinch.current.z * d) / Math.max(1, pinch.current.d)));
            // …y con los dos dedos también se arrastra la cámara
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2;
            const z = view.current.zoom;
            camera.current.tx -= (mx - pinch.current.mx) / z;
            camera.current.ty -= (my - pinch.current.my) / z;
            camera.current.manualUntil = Infinity;
            pinch.current.mx = mx;
            pinch.current.my = my;
            return;
          }
          const pr = press.current;
          if (pr && pr.id === e.pointerId) {
            const dx = e.clientX - pr.x;
            const dy = e.clientY - pr.y;
            if (!pr.moved && Math.hypot(dx, dy) > 8) {
              pr.moved = true;
              cv.current?.setPointerCapture(e.pointerId);
              if (pr.mode === "grab") pr.mode = pr.tile && onGrab?.(pr.tile[0], pr.tile[1]) ? "drop" : "cam";
              if (pr.mode === "paint" && pr.tile) {
                onStroke?.();
                pr.done = new Set();
                pr.last = pr.tile;
                pr.done.add(pr.tile.join());
                onPaint?.(pr.tile[0], pr.tile[1]);
              }
              if (pr.mode === "cam") camera.current.drag = true;
            }
            if (pr.moved && pr.mode === "paint") {
              // Pinta cada casilla por la que pasa (también las que se salta si mueves rápido)
              const t = toTile(e);
              hover.current = t;
              if (t && pr.last && pr.done) {
                let [x0, y0] = pr.last;
                const [x1, y1] = t;
                const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
                for (let k = 1; k <= steps; k++) {
                  const x = Math.round(x0 + ((x1 - x0) * k) / steps);
                  const y = Math.round(y0 + ((y1 - y0) * k) / steps);
                  if (pr.done.has(`${x},${y}`)) continue;
                  pr.done.add(`${x},${y}`);
                  onPaint?.(x, y);
                }
                pr.last = t;
              }
              return;
            }
            if (pr.moved && pr.mode === "rect" && pr.tile) {
              // Shift: un rectángulo de la esquina donde empezaste a donde estás
              const t = toTile(e) ?? pr.last ?? pr.tile;
              pr.last = t;
              hover.current = t;
              const out: Array<[number, number]> = [];
              for (let x = Math.min(pr.tile[0], t[0]); x <= Math.max(pr.tile[0], t[0]); x++) for (let y = Math.min(pr.tile[1], t[1]); y <= Math.max(pr.tile[1], t[1]); y++) out.push([x, y]);
              rect.current = out;
              return;
            }
            if (pr.moved && pr.mode === "drop") {
              hover.current = toTile(e);
              return;
            }
            if (pr.moved) {
              const z = view.current.zoom;
              camera.current.tx -= dx / z;
              camera.current.ty -= dy / z;
              pr.x = e.clientX;
              pr.y = e.clientY;
              return;
            }
          }
          hover.current = toTile(e);
          if (hoverRef) hoverRef.current = hover.current;
        }}
        onPointerUp={(e) => {
          pointers.current.delete(e.pointerId);
          if (performance.now() < tapBlockUntil) {
            press.current = null;
            return;
          }
          if (pinch.current) {
            if (pointers.current.size < 2) pinch.current = null;
            press.current = null;
            return;
          }
          const pr = press.current;
          press.current = null;
          if (camera.current.drag) {
            camera.current.drag = false;
            camera.current.manualUntil = Infinity; // hasta que vuelvas a caminar
            return;
          }
          if (pr && pr.moved && pr.mode === "rect") {
            const tiles = rect.current;
            rect.current = null;
            if (tiles?.length) onPaintMany?.(tiles);
            return;
          }
          if (pr && pr.moved && pr.mode === "drop") {
            const t = toTile(e);
            if (t) onDrop?.(t[0], t[1]);
            return;
          }
          if (!pr || pr.moved) return;
          // Clic derecho sin arrastrar: girar / menú (construyendo); la rueda: cuentagotas
          if (e.pointerType === "mouse" && e.button !== 0) {
            const t = toTile(e);
            if (edit && t && e.button === 2) onRight?.(t[0], t[1], e.clientX, e.clientY);
            if (edit && t && e.button === 1) onEyedrop?.(t[0], t[1]);
            return;
          }
          // Mina: ¿le diste a un monstruo?
          if (!edit && onPick) {
            const r = cv.current!.getBoundingClientRect();
            const { zoom, ox, oy } = view.current;
            if (onPick((e.clientX - r.left - ox) / zoom, (e.clientY - r.top - oy) / zoom)) return;
          }
          // ¿Tocó a alguien? Se abre su tarjeta (no se camina)
          if (!edit) {
            const r = cv.current!.getBoundingClientRect();
            const { zoom, ox, oy } = view.current;
            // (a ti mismo no: así se puede tocar lo que tienes enfrente o donde estás parado)
            const hit = avatarAt(
              Object.values(s.avatars).filter((a) => a.login !== me),
              (e.clientX - r.left - ox) / zoom,
              (e.clientY - r.top - oy) / zoom,
              performance.now(),
            );
            const under = toTile(e);
            // En tu granja, tocar a alguien parado en la tierra trabaja la tierra (no abre su tarjeta)
            if (hit && !(under && passThrough?.(under[0], under[1]))) return onAvatar(hit.login);
          }
          let t = toTile(e);
          // Lo alto se toca por su dibujo (estatuas, cofres, edificios…): cuenta como su casilla
          if (!edit && s.room && !isFarm(s.room.owner)) {
            const r = cv.current!.getBoundingClientRect();
            const { zoom, ox, oy } = view.current;
            const it = itemAtPoint(s.room, (e.clientX - r.left - ox) / zoom, (e.clientY - r.top - oy) / zoom);
            if (it) t = [it.x, it.y];
          }
          hover.current = t;
          if (t) {
            if (!edit) target.current = { x: t[0], y: t[1], at: performance.now() };
            onTile(t[0], t[1]);
          }
        }}
        onPointerCancel={(e) => {
          rect.current = null;
          pointers.current.delete(e.pointerId);
          pinch.current = null;
          press.current = null;
          camera.current.drag = false;
        }}
        onPointerLeave={() => {
          if (!press.current) hover.current = null;
        }}
      />
    </div>
  );
}

// ════════════════════ tienda ════════════════════

function Thumb({ id, look, size = 88, tint }: { id: string; look: Look; size?: number; tint?: string | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => onSpritesLoaded(bump), []);
  useEffect(() => {
    if (ref.current) drawThumb(ref.current, id, look, tint);
  });
  return <canvas ref={ref} width={size} height={size} className="ht-thumb" />;
}

const SHOP_TABS: Array<{ id: string; label: string; items: () => ItemDef[] }> = [
  { id: "furni", label: "🛋️ Muebles", items: () => FURNI },
  { id: "wear", label: "👕 Ropa", items: () => WEAR.filter((w) => !OPTIONAL_SLOTS.includes(w.slot)) },
  { id: "acc", label: "💍 Accesorios", items: () => WEAR.filter((w) => OPTIONAL_SLOTS.includes(w.slot)) },
  { id: "style", label: "🧱 Pisos y paredes", items: () => [...FLOORS, ...WALLS] },
];

/** Secciones dentro de cada pestaña (la primera siempre es «Todo») */
type Section = { id: string; label: string; test: (i: ItemDef) => boolean };
const FURNI_SECTIONS: Section[] = [
  { id: "sala", label: "🛋️ Sala", test: (i) => i.kind === "furni" && i.cat === "sala" },
  { id: "cuarto", label: "🛏️ Recámara", test: (i) => i.kind === "furni" && i.cat === "cuarto" },
  { id: "cocina", label: "🍳 Cocina", test: (i) => i.kind === "furni" && i.cat === "cocina" },
  { id: "juegos", label: "🎮 Juegos", test: (i) => i.kind === "furni" && i.cat === "juegos" },
  { id: "deco", label: "🪴 Decoración", test: (i) => i.kind === "furni" && i.cat === "deco" },
  { id: "tapetes", label: "🟫 Tapetes", test: (i) => i.kind === "furni" && i.cat === "tapetes" },
  { id: "paredes", label: "🧱 Paredes", test: (i) => i.kind === "furni" && i.cat === "paredes" },
];
/** Colecciones (sets que combinan) */
/** Ropa y accesorios góticos (en las pestañas de ropa) */
const GOTH_WEAR: Section = { id: "gotico-ropa", label: "🦇 Gótico", test: (i) => i.kind === "wear" && /_goth_|^face_(goth|clown|stitches|piercing|tear)/.test(i.id) };
const SETS: Section[] = [
  { id: "gatito", label: "🐱 Set gatito", test: (i) => i.id.startsWith("cat_") },
  { id: "streamer", label: "🎙️ Streamer", test: (i) => /^(neon_live|ring_light|mic_stand|guitar|pc_desk|speaker|chair_gamer)/.test(i.id) },
  { id: "gotico", label: "🦇 Gótico", test: (i) => /^(bed_black|bed_coffin|skull|candelabra|pumpkin_lantern|grandfather_clock)|_goth_/.test(i.id) },
  { id: "plantas", label: "🌿 Plantas", test: (i) => /^(plant|bonsai|cactus_pot|palm_plant)/.test(i.id) },
  { id: "luces", label: "💡 Con luz", test: (i) => i.kind === "furni" && !!i.toggle },
  { id: "asientos", label: "🪑 Para sentarse", test: (i) => i.kind === "furni" && !!i.sit },
  { id: "arcades", label: "🕹️ Maquinitas", test: (i) => i.kind === "furni" && !!i.arcade },
];
const slotSections = (acc: boolean): Section[] =>
  SLOTS.filter((x) => (x.group === "acc") === acc).map((x) => ({ id: x.slot, label: x.label, test: (i: ItemDef) => i.kind === "wear" && i.slot === x.slot }));
const grp = (i: ItemDef) => (i as { group?: string }).group;
const STYLE_SECTIONS: Section[] = [
  { id: "floor", label: "🟫 Pisos", test: (i) => i.kind === "floor" },
  { id: "wall", label: "🧱 Tapices", test: (i) => i.kind === "wall" },
  { id: "pintables", label: "🎨 Pintables", test: (i) => grp(i) === "pintables" },
  { id: "f-madera", label: "🪵 Pisos de madera", test: (i) => i.kind === "floor" && grp(i) === "madera" },
  { id: "f-piedra", label: "🪨 Piedra y mármol", test: (i) => i.kind === "floor" && grp(i) === "piedra" },
  { id: "f-azulejo", label: "🔷 Azulejos", test: (i) => i.kind === "floor" && grp(i) === "azulejo" },
  { id: "f-alfombra", label: "🧶 Alfombras", test: (i) => i.kind === "floor" && grp(i) === "alfombra" },
  { id: "f-fantasia", label: "✨ Pisos de fantasía", test: (i) => i.kind === "floor" && grp(i) === "fantasia" },
  { id: "w-clasico", label: "🏛️ Clásicos", test: (i) => i.kind === "wall" && grp(i) === "clasico" },
  { id: "w-natural", label: "🌿 Naturaleza y murales", test: (i) => i.kind === "wall" && grp(i) === "natural" },
  { id: "w-azulejo", label: "🔷 Azulejo y tablas", test: (i) => i.kind === "wall" && grp(i) === "azulejo" },
  { id: "w-gotico", label: "🦇 Oscuros y neón", test: (i) => i.kind === "wall" && grp(i) === "gotico" },
  { id: "w-tierno", label: "🎀 Tiernos", test: (i) => i.kind === "wall" && grp(i) === "tierno" },
  { id: "w-retro", label: "🕺 Retro", test: (i) => i.kind === "wall" && grp(i) === "retro" },
  { id: "w-rayas", label: "📏 Rayas", test: (i) => i.kind === "wall" && grp(i) === "rayas" },
];

/** Colores que se reconocen en el nombre o el id */
const COLOR_FILTERS: Array<{ id: string; label: string; hex: string; words: RegExp }> = [
  { id: "negro", label: "Negro", hex: "#2e2a34", words: /(negr|g[oó]tic|black|obsidian)/ },
  { id: "blanco", label: "Blanco/crema", hex: "#f2ece0", words: /(blanc|crema|white)/ },
  { id: "gris", label: "Gris", hex: "#8a8e9e", words: /(gris|gray|grey)/ },
  { id: "rosa", label: "Rosa", hex: "#f08ab8", words: /(rosa|pink)/ },
  { id: "rojo", label: "Rojo", hex: "#d8403a", words: /(roj|red|ladrillo)/ },
  { id: "naranja", label: "Naranja", hex: "#f08a3c", words: /(naranj|orange|calabaza)/ },
  { id: "amarillo", label: "Amarillo", hex: "#f6c445", words: /(amarill|yellow|dorad|gold)/ },
  { id: "verde", label: "Verde", hex: "#5aa84f", words: /(verde|green|menta|mint|planta|bons|cactus)/ },
  { id: "azul", label: "Azul", hex: "#4a8ae0", words: /(azul|blue)/ },
  { id: "morado", label: "Morado", hex: "#8a56c8", words: /(morad|purple|lavanda|lila)/ },
  { id: "madera", label: "Madera", hex: "#8a5a35", words: /(madera|wood|librero|mesa)/ },
];
const PRICE_FILTERS: Array<{ id: string; label: string; min: number; max: number }> = [
  { id: "p1", label: "Hasta 300", min: 0, max: 300 },
  { id: "p2", label: "300 – 1,000", min: 300, max: 1000 },
  { id: "p3", label: "1,000 – 3,000", min: 1000, max: 3000 },
  { id: "p4", label: "Más de 3,000", min: 3000, max: Infinity },
];
const fold = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function Shop({
  s,
  onBuy,
  giftTo,
  setGiftTo,
  onCancel,
  onOnline,
}: {
  s: State;
  onBuy: (id: string) => void;
  giftTo: string;
  setGiftTo: (v: string) => void;
  onCancel: (id: number) => void;
  onOnline: () => void;
}) {
  const remembered = (() => {
    try {
      return JSON.parse(localStorage.getItem("ht-shop") ?? "{}") as { tab?: string; sort?: string };
    } catch {
      return {};
    }
  })();
  const [tab, setTab] = useState(remembered.tab && SHOP_TABS.some((t) => t.id === remembered.tab) ? remembered.tab : "furni");
  const [section, setSection] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState(remembered.sort ?? "rec");
  const [color, setColor] = useState<string | null>(null);
  const [price, setPrice] = useState<string | null>(null);
  const [afford, setAfford] = useState(false);
  const [notOwned, setNotOwned] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [gifting, setGifting] = useState(!!giftTo);
  const cur = s.currency.toLowerCase();
  const gift = gifting && giftTo.trim().length >= 2;
  useEffect(() => {
    try {
      localStorage.setItem("ht-shop", JSON.stringify({ tab, sort }));
    } catch {}
  }, [tab, sort]);
  useEffect(() => {
    setSection("all");
    setColor(null);
  }, [tab]);

  const sections: Section[] = tab === "furni" ? [...FURNI_SECTIONS, ...SETS] : tab === "wear" ? [...slotSections(false), GOTH_WEAR] : tab === "acc" ? [...slotSections(true), GOTH_WEAR] : STYLE_SECTIONS;
  const base = SHOP_TABS.find((t) => t.id === tab)!.items().filter((i) => forSale(i.id, s.overrides) && priceOf(i.id, s.overrides) > 0);
  const q = fold(query.trim());
  const colorOf = (i: ItemDef) => fold(`${i.name} ${i.id.replace(/_/g, " ")}`);
  const balance = s.wallet.balance ?? Infinity;
  const pr = PRICE_FILTERS.find((p) => p.id === price);
  const cf = COLOR_FILTERS.find((c) => c.id === color);
  const sec = sections.find((x) => x.id === section);
  let items = base.filter((i) => {
    if (sec && !sec.test(i)) return false;
    if (q && !q.split(/\s+/).every((w) => colorOf(i).includes(w))) return false;
    const p = priceOf(i.id, s.overrides);
    if (pr && (p < pr.min || p >= pr.max)) return false;
    if (afford && p > balance) return false;
    if (notOwned && (s.owned[i.id] ?? 0) > 0) return false;
    if (cf && !cf.words.test(colorOf(i))) return false;
    return true;
  });
  if (sort === "cheap") items = [...items].sort((a, b) => priceOf(a.id, s.overrides) - priceOf(b.id, s.overrides));
  else if (sort === "pricey") items = [...items].sort((a, b) => priceOf(b.id, s.overrides) - priceOf(a.id, s.overrides));
  else if (sort === "name") items = [...items].sort((a, b) => a.name.localeCompare(b.name, "es"));
  else if (sort === "new") items = [...items].reverse();
  // Cuántos hay en cada sección (con la búsqueda aplicada) para no mostrar secciones vacías
  const countIn = (t: Section) => base.filter((i) => t.test(i) && (!q || q.split(/\s+/).every((w) => colorOf(i).includes(w)))).length;
  const colorsHere = COLOR_FILTERS.filter((c) => base.some((i) => c.words.test(colorOf(i))));
  const activeFilters = (color ? 1 : 0) + (price ? 1 : 0) + (afford ? 1 : 0) + (notOwned ? 1 : 0);
  const clearAll = () => (setQuery(""), setColor(null), setPrice(null), setAfford(false), setNotOwned(false), setSection("all"));

  const pendingOf = (id: string) => s.orders.filter((o) => o.item === id && o.kind !== "gift").length;
  useEffect(() => {
    if (gifting) onOnline();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gifting]);
  return (
    <div className="ht-shop">
      <p className="ht-shop__wallet">
        Tienes <b>{s.wallet.balance === null ? "—" : s.wallet.balance.toLocaleString("es-MX")}</b> {cur}
        {!s.hostOnline && " · la app del streamer está cerrada: lo que compres se cobra al abrirla"}
      </p>
      {s.orders.length > 0 && (
        <div className="ht-pending">
          <span className="ht-label">Por cobrar</span>
          {s.orders.map((o) => (
            <div key={o.id} className="ht-pending__row">
              <span>{orderLabel(o, cur)}</span>
              {o.kind !== "daily" && <b>{o.price.toLocaleString("es-MX")}</b>}
              {!s.hostOnline && (
                <button type="button" onClick={() => onCancel(o.id)}>
                  Cancelar
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="ht-giftbar">
        <label className="ht-check">
          <input type="checkbox" checked={gifting} onChange={(e) => (setGifting(e.target.checked), !e.target.checked && setGiftTo(""))} />
          🎁 Es un regalo
        </label>
        {gifting && (
          <>
            <input className="ht-input" list="ht-online" value={giftTo} onChange={(e) => setGiftTo(e.target.value.replace(/^@/, ""))} placeholder="Usuario de quien lo recibe" />
            <datalist id="ht-online">
              {s.online.filter((o) => o.login !== s.me?.login).map((o) => (
                <option key={o.login} value={o.login}>
                  {o.name}
                </option>
              ))}
            </datalist>
          </>
        )}
      </div>
      <div className="ht-tabs" role="tablist">
        {SHOP_TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "is-on" : ""} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Buscar, ordenar y filtrar */}
      <div className="sh-tools">
        <label className="sh-search">
          <span aria-hidden>🔍</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar: cama, rosa, gatito…" />
          {query && (
            <button type="button" aria-label="Borrar búsqueda" onClick={() => setQuery("")}>
              ✕
            </button>
          )}
        </label>
        <select className="sh-sort" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Ordenar">
          <option value="rec">Recomendado</option>
          <option value="new">Lo más nuevo</option>
          <option value="cheap">Más barato</option>
          <option value="pricey">Más caro</option>
          <option value="name">Nombre (A–Z)</option>
        </select>
        <button type="button" className={`sh-filterbtn ${showFilters || activeFilters ? "is-on" : ""}`} onClick={() => setShowFilters((v) => !v)}>
          ⚙️ Filtros{activeFilters ? ` (${activeFilters})` : ""}
        </button>
      </div>

      {showFilters && (
        <div className="sh-filters">
          <div className="sh-frow">
            <span className="ht-label">Precio</span>
            {PRICE_FILTERS.map((p) => (
              <button key={p.id} type="button" className={`sh-chip ${price === p.id ? "is-on" : ""}`} onClick={() => setPrice((v) => (v === p.id ? null : p.id))}>
                {p.label}
              </button>
            ))}
          </div>
          {colorsHere.length > 1 && (
            <div className="sh-frow">
              <span className="ht-label">Color</span>
              {colorsHere.map((c) => (
                <button key={c.id} type="button" title={c.label} className={`sh-color ${color === c.id ? "is-on" : ""}`} style={{ background: c.hex }} aria-label={c.label} onClick={() => setColor((v) => (v === c.id ? null : c.id))} />
              ))}
            </div>
          )}
          <div className="sh-frow">
            <label className="ht-check">
              <input type="checkbox" checked={afford} onChange={(e) => setAfford(e.target.checked)} /> Me alcanza
            </label>
            <label className="ht-check">
              <input type="checkbox" checked={notOwned} onChange={(e) => setNotOwned(e.target.checked)} /> Aún no lo tengo
            </label>
            {activeFilters > 0 && (
              <button type="button" className="sh-clear" onClick={clearAll}>
                Quitar filtros
              </button>
            )}
          </div>
        </div>
      )}

      {/* Secciones */}
      <div className="sh-sections">
        <button type="button" className={`sh-chip ${section === "all" ? "is-on" : ""}`} onClick={() => setSection("all")}>
          Todo <small>{countIn({ id: "all", label: "", test: () => true })}</small>
        </button>
        {sections.map((x) => {
          const n = countIn(x);
          if (!n) return null;
          const isSet = SETS.includes(x);
          return (
            <button key={x.id} type="button" className={`sh-chip ${isSet ? "is-set" : ""} ${section === x.id ? "is-on" : ""}`} onClick={() => setSection((v) => (v === x.id ? "all" : x.id))}>
              {x.label} <small>{n}</small>
            </button>
          );
        })}
      </div>

      <p className="sh-count">
        {items.length === 0 ? "No encontré nada con eso." : `${items.length} ${items.length === 1 ? "cosa" : "cosas"}`}
        {(items.length === 0 || activeFilters > 0 || query || section !== "all") && (
          <button type="button" className="sh-clear" onClick={clearAll}>
            Ver todo
          </button>
        )}
      </p>
      <div className="ht-grid">
        {items.map((it) => {
          const price = priceOf(it.id, s.overrides);
          const have = gift ? 0 : s.owned[it.id] ?? 0;
          const once = it.kind !== "furni";
          const pend = gift ? 0 : pendingOf(it.id);
          const disabled = (gifting && !gift) || (once && (have > 0 || pend > 0)) || s.orders.length >= 5;
          const cant = s.wallet.balance !== null && price > s.wallet.balance;
          return (
            <div key={it.id} className={`ht-item ${cant ? "is-cant" : ""}`}>
              {it.kind === "furni" && (it.toggle || it.sit) && (
                <span className="sh-tags">
                  {it.toggle && <i title="Se prende">💡</i>}
                  {it.sit && <i title="Te puedes sentar">🪑</i>}
                </span>
              )}
              <Thumb id={it.id} look={s.look} />
              <b>{it.name}</b>
              <span className="ht-item__price">
                <Ico name="coin" size={13} /> {price.toLocaleString("es-MX")}
              </span>
              {have > 0 && <span className="ht-item__have">{once ? "Ya lo tienes" : `Tienes ${have}`}</span>}
              {pend > 0 && <span className="ht-item__pend">{pend} por cobrar</span>}
              {confirm === it.id ? (
                <span className="ht-item__confirm">
                  <button type="button" className="is-main" onClick={() => (onBuy(it.id), setConfirm(null))}>
                    {gift ? "Regalar" : "Comprar"}
                  </button>
                  <button type="button" onClick={() => setConfirm(null)}>
                    No
                  </button>
                </span>
              ) : (
                <button type="button" disabled={disabled} onClick={() => setConfirm(it.id)}>
                  {gift ? "Regalar" : once && have > 0 ? "Comprado" : cant ? "No te alcanza" : "Comprar"}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ════════════════════ armario ════════════════════

const SLOTS: Array<{ slot: WearSlot; label: string; color: keyof Look; group: "ropa" | "acc" }> = [
  { slot: "hair", label: "Pelo", color: "hairColor", group: "ropa" },
  { slot: "top", label: "Torso", color: "topColor", group: "ropa" },
  { slot: "bottom", label: "Piernas", color: "bottomColor", group: "ropa" },
  { slot: "shoes", label: "Pies", color: "shoesColor", group: "ropa" },
  { slot: "hat", label: "Gorros", color: "hatColor", group: "acc" },
  { slot: "headacc", label: "Cabeza", color: "headaccColor", group: "acc" },
  { slot: "face", label: "Cara", color: "faceColor", group: "acc" },
  { slot: "ear", label: "Orejas", color: "earColor", group: "acc" },
  { slot: "neck", label: "Cuello", color: "neckColor", group: "acc" },
  { slot: "wrist", label: "Muñecas", color: "wristColor", group: "acc" },
  { slot: "hand", label: "Manos", color: "handColor", group: "acc" },
];

/** Carita del avatar con un rostro (para elegirlo en el armario) */
function FaceThumb({ look, style }: { look: Look; style: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => onSpritesLoaded(bump), []);
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, c.width, c.height);
    g.save();
    g.scale(2, 2);
    drawAvatar(g, { ...look, faceStyle: style === "normal" ? undefined : style, hat: null, headacc: null, face: null }, 16, 50, 3, 0);
    g.restore();
  });
  return <canvas ref={ref} width={64} height={64} className="ht-thumb" />;
}

/** Íconos de cada ranura del armario */
const SLOT_ICON: Record<string, string> = { body: "🙂", hair: "💇", top: "👕", bottom: "👖", shoes: "👟", hat: "🎩", headacc: "🎀", face: "💄", ear: "💎", neck: "🧣", wrist: "⌚", hand: "✋" };
const SPIN = [3, 4, 0, 6];

function Wardrobe({ s, onSave, onShop }: { s: State; onSave: (l: Look) => void; onShop: () => void }) {
  const start = useMemo<Look>(() => ({ ...DEFAULT_LOOK, ...s.look }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [look, setLook] = useState<Look>(start);
  /** «body» = piel y ojos; si no, una ranura de ropa o accesorio */
  const [slot, setSlot] = useState<WearSlot | "body">("hair");
  const owns = (id: string) => isFree(id) || (s.owned[id] ?? 0) > 0;
  const info = slot === "body" ? null : SLOTS.find((x) => x.slot === slot)!;
  const options = slot === "body" ? [] : WEAR.filter((w) => w.slot === slot && owns(w.id));
  const preview = useRef<HTMLCanvasElement>(null);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => onSpritesLoaded(bump), []);
  const [spin, setSpin] = useState(3);
  const turn = (d: 1 | -1) => setSpin((v) => SPIN[(SPIN.indexOf(v) + d + 4) % 4]);
  /** Qué color se está eligiendo libre (el selector abierto) */
  const [picking, setPicking] = useState<null | "skin" | "eyes" | "c1" | "c2" | "c3">(null);
  useEffect(() => setPicking(null), [slot]);
  const dirty = JSON.stringify(look) !== JSON.stringify(start);
  /** Botón del color libre: muestra el color si ya es uno libre */
  const freeSwatch = (key: "skin" | "eyes" | "c1" | "c2" | "c3", v: Hue | null | undefined) => (
    <button
      type="button"
      className={`ht-swatch ht-swatch--free ${isHex(v) ? "is-on" : ""} ${picking === key ? "is-open" : ""}`}
      style={isHex(v) ? { background: v } : undefined}
      title="Cualquier color"
      aria-label="Elegir cualquier color"
      onClick={() => setPicking((p) => (p === key ? null : key))}
    />
  );
  useEffect(() => {
    const c = preview.current;
    if (!c) return;
    const g = c.getContext("2d")!;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, c.width, c.height);
    g.save();
    g.scale(3, 3);
    drawAvatar(g, look, c.width / 6, c.height / 3 - 4, spin, 0);
    g.restore();
  });
  const cur = slot === "body" ? null : look[slot] ?? null;
  const curDef = cur ? ITEM_BY_ID[cur] : null;
  const optional = slot !== "body" && OPTIONAL_SLOTS.includes(slot);
  const tintable = !!curDef && curDef.kind === "wear" && curDef.tint;
  // Prendas de dos colores: el segundo (con el que empieza si no se ha elegido)
  const second = slot !== "body" && curDef && curDef.kind === "wear" && curDef.tint2 !== undefined ? (look.c2?.[slot] ?? curDef.tint2) : null;
  const third = slot !== "body" && curDef && curDef.kind === "wear" && curDef.tint3 !== undefined ? (look.c3?.[slot] ?? curDef.tint3) : null;
  const nameOf = (id: string | null | undefined) => (id ? ITEM_BY_ID[id]?.name ?? id : null);
  const groups: Array<{ title: string; slots: Array<WearSlot | "body"> }> = [
    { title: "Cuerpo", slots: ["body"] },
    { title: "Ropa", slots: SLOTS.filter((x) => x.group === "ropa").map((x) => x.slot) },
    { title: "Accesorios", slots: SLOTS.filter((x) => x.group === "acc").map((x) => x.slot) },
  ];
  const labelOf = (sl: WearSlot | "body") => (sl === "body" ? "Piel, ojos y rostro" : SLOTS.find((x) => x.slot === sl)!.label);
  const worn = SLOTS.filter((x) => look[x.slot]);
  return (
    <div className="wd">
      <aside className="wd-left">
        <div className="ht-wardrobe__preview wd-stage">
          <canvas ref={preview} width={150} height={230} />
          <div className="wd-turn">
            <button type="button" onClick={() => turn(-1)} aria-label="Girar a la izquierda">
              ↶
            </button>
            <span>Girar</span>
            <button type="button" onClick={() => turn(1)} aria-label="Girar a la derecha">
              ↷
            </button>
          </div>
        </div>
        <div className="wd-summary">
          <span className="ht-label">Lo que llevas puesto</span>
          {worn.map((x) => (
            <button key={x.slot} type="button" className={`wd-worn ${slot === x.slot ? "is-on" : ""}`} onClick={() => setSlot(x.slot)}>
              <span className="wd-worn__ico">{SLOT_ICON[x.slot]}</span>
              <span className="wd-worn__txt">
                <small>{x.label}</small>
                {nameOf(look[x.slot])}
              </span>
            </button>
          ))}
        </div>
      </aside>

      <section className="wd-main">
        <nav className="wd-cats" aria-label="Partes del look">
          {groups.map((grp) => (
            <div key={grp.title} className="wd-group">
              <span className="ht-label">{grp.title}</span>
              <div className="ht-tabs">
                {grp.slots.map((sl) => (
                  <button key={sl} type="button" className={`${slot === sl ? "is-on" : ""} ${sl !== "body" && OPTIONAL_SLOTS.includes(sl) && look[sl] ? "has-item" : ""}`} onClick={() => setSlot(sl)}>
                    {SLOT_ICON[sl]} {labelOf(sl)}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="wd-panel">
          <header className="wd-head">
            <b>
              {SLOT_ICON[slot]} {labelOf(slot)}
            </b>
            {slot !== "body" && <span>{cur ? <>Puesto: <i>{nameOf(cur)}</i></> : "No llevas nada aquí"}</span>}
            {optional && cur && (
              <button type="button" className="sh-chip" onClick={() => setLook({ ...look, [slot]: null })}>
                Quitar
              </button>
            )}
          </header>

          {slot === "body" ? (
            <>
              <div className="ht-row ht-row--wrap">
                <span className="ht-label">Piel</span>
                {SKINS.map((c, k) => (
                  <button key={c} type="button" className={`ht-swatch ${look.skin === k ? "is-on" : ""}`} style={{ background: c }} aria-label={`Tono ${k + 1}`} onClick={() => setLook({ ...look, skin: k })} />
                ))}
                {freeSwatch("skin", look.skin)}
              </div>
              {picking === "skin" && <ColorPicker value={hueHex(look.skin, SKINS)} onChange={(hex) => setLook((l) => ({ ...l, skin: hex }))} onClose={() => setPicking(null)} />}
              <div className="ht-row ht-row--wrap">
                <span className="ht-label">Ojos</span>
                {EYES.map((c, k) => (
                  <button key={c} type="button" className={`ht-swatch ${(look.eyeColor ?? 0) === k ? "is-on" : ""}`} style={{ background: c }} aria-label={`Ojos ${k + 1}`} onClick={() => setLook({ ...look, eyeColor: k })} />
                ))}
                {freeSwatch("eyes", look.eyeColor)}
              </div>
              {picking === "eyes" && <ColorPicker value={hueHex(look.eyeColor, EYES)} onChange={(hex) => setLook((l) => ({ ...l, eyeColor: hex }))} onClose={() => setPicking(null)} />}
              <span className="ht-label">Rostro</span>
              <div className="wd-grid">
                {FACE_STYLES.map((f) => (
                  <button key={f.id} type="button" className={`ht-wear__opt wd-item ${(look.faceStyle ?? "normal") === f.id ? "is-on" : ""}`} onClick={() => setLook({ ...look, faceStyle: f.id === "normal" ? undefined : f.id })}>
                    <FaceThumb look={look} style={f.id} />
                    <span className="wd-item__name">{f.name}</span>
                  </button>
                ))}
              </div>
              <p className="rs-hint">Las expresiones (feliz, triste, enojado…) se ponen un ratito desde el botón de gestos.</p>
            </>
          ) : (
            <>
              <div className="wd-grid">
                {optional && (
                  <button type="button" className={`ht-wear__opt wd-item ${cur === null ? "is-on" : ""}`} onClick={() => setLook({ ...look, [slot]: null })}>
                    <span className="wd-item__none">✕</span>
                    <span className="wd-item__name">Nada</span>
                  </button>
                )}
                {options.map((w) => (
                  <button key={w.id} type="button" className={`ht-wear__opt wd-item ${cur === w.id ? "is-on" : ""}`} title={w.name} onClick={() => setLook({ ...look, [slot]: w.id })}>
                    <Thumb id={w.id} look={look} size={64} />
                    <span className="wd-item__name">{w.name}</span>
                  </button>
                ))}
                <button type="button" className="ht-wear__opt wd-item wd-item--shop" onClick={onShop}>
                  <span className="wd-item__none">🛒</span>
                  <span className="wd-item__name">Conseguir más</span>
                </button>
              </div>
              {!options.length && <p className="rs-hint">Todavía no tienes nada de «{labelOf(slot)}». Búscalo en la tienda.</p>}

              {cur && (
                <div className="wd-colors">
                  {tintable ? (
                    <>
                      <div className="ht-row ht-row--wrap">
                        <span className="ht-label">{second !== null ? "Color principal" : "Color"}</span>
                        {PALETTE.map((c, k) => (
                          <button key={c} type="button" className={`ht-swatch ${look[info!.color] === k ? "is-on" : ""}`} style={{ background: c }} aria-label={`Color ${k + 1}`} onClick={() => setLook({ ...look, [info!.color]: k })} />
                        ))}
                        {freeSwatch("c1", look[info!.color] as Hue)}
                      </div>
                      {picking === "c1" && <ColorPicker value={hueHex(look[info!.color] as Hue, PALETTE)} onChange={(hex) => setLook((l) => ({ ...l, [info!.color]: hex }))} onClose={() => setPicking(null)} />}
                      {second !== null && (
                        <div className="ht-row ht-row--wrap">
                          <span className="ht-label">Segundo color</span>
                          {PALETTE.map((c, k) => (
                            <button key={c} type="button" className={`ht-swatch ${second === k ? "is-on" : ""}`} style={{ background: c }} aria-label={`Segundo color ${k + 1}`} onClick={() => setLook({ ...look, c2: { ...look.c2, [slot]: k } })} />
                          ))}
                          {freeSwatch("c2", second)}
                        </div>
                      )}
                      {second !== null && picking === "c2" && <ColorPicker value={hueHex(second, PALETTE, 4)} onChange={(hex) => setLook((l) => ({ ...l, c2: { ...l.c2, [slot]: hex } }))} onClose={() => setPicking(null)} />}
                      {third !== null && (
                        <div className="ht-row ht-row--wrap">
                          <span className="ht-label">Tercer color</span>
                          {PALETTE.map((c, k) => (
                            <button key={c} type="button" className={`ht-swatch ${third === k ? "is-on" : ""}`} style={{ background: c }} aria-label={`Tercer color ${k + 1}`} onClick={() => setLook({ ...look, c3: { ...look.c3, [slot]: k } })} />
                          ))}
                          {freeSwatch("c3", third)}
                        </div>
                      )}
                      {third !== null && picking === "c3" && <ColorPicker value={hueHex(third, PALETTE, 4)} onChange={(hex) => setLook((l) => ({ ...l, c3: { ...l.c3, [slot]: hex } }))} onClose={() => setPicking(null)} />}
                    </>
                  ) : (
                    <p className="rs-hint">Esta prenda tiene sus propios colores (no se pinta).</p>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <footer className="wd-foot">
          <span className={`wd-status ${dirty ? "is-dirty" : ""}`}>{dirty ? "Tienes cambios sin guardar" : "Así te ven los demás"}</span>
          <button type="button" className="sh-chip" disabled={!dirty} onClick={() => setLook(start)}>
            Deshacer cambios
          </button>
          <button type="button" className="ht-primary is-main" disabled={!dirty} onClick={() => onSave(look)}>
            Guardar look
          </button>
        </footer>
      </section>
    </div>
  );
}

// ════════════════════ cuartos, inventario, ajustes ════════════════════

function Rooms({ s, me, onJoin, onOnline, onMap, start = "people" }: { s: State; me: string; onJoin: (owner: string) => void; onOnline: () => void; onMap: () => void; start?: "people" | "top" | "online" | "farms" }) {
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"people" | "top" | "online" | "farms">(start);
  const n = q.toLowerCase();
  const farms = s.farms.filter((f) => !n || f.name.toLowerCase().includes(n) || f.login.includes(n));
  const rooms = s.rooms
    .filter((r) => !n || r.ownerName.toLowerCase().includes(n) || r.name.toLowerCase().includes(n))
    .slice()
    .sort((a, b) => (tab === "top" ? (b.likes ?? 0) - (a.likes ?? 0) || b.users - a.users : b.users - a.users || (b.likes ?? 0) - (a.likes ?? 0)));
  const top = s.rooms.reduce<State["rooms"][number] | null>((best, r) => ((r.likes ?? 0) > (best?.likes ?? 0) ? r : best), null);
  const people = s.online.filter((o) => !n || o.name.toLowerCase().includes(n) || o.login.includes(n));
  return (
    <div className="ht-rooms">
      {streetOf(s.room?.owner) > 0 ? (
        <button type="button" className="ht-primary" onClick={() => onJoin(me)}>
          Ir a mi casa
        </button>
      ) : (
        <p className="wd-note">
          🏘️ Para visitar casas ve al <b>Barrio</b> (usa su directorio). Las granjas de otros se visitan desde el <b>Valle de las Granjas</b>.{" "}
          <button type="button" className="wd-link" onClick={onMap}>
            Ver el mapa
          </button>
        </p>
      )}
      <div className="ht-zones">
        <small className="ht-zones__title">Lugares del mundo (se llega caminando)</small>
        {(s.zones.length ? s.zones : [{ id: CASINO_ROOM, name: "🎰 Casino", desc: "Ruleta española y blackjack", users: 0 }]).map((z) => (
          <button key={z.id} type="button" className="ht-roomrow ht-roomrow--zone" onClick={onMap}>
            <span className="ht-roomrow__users">
              <Ico name="users" size={14} /> {z.users}
            </span>
            <span className="ht-roomrow__name">
              <b>{z.name}</b>
              <small>{z.desc}</small>
            </span>
            <span className="ht-roomrow__lock">Mapa</span>
          </button>
        ))}
      </div>
      {top && (top.likes ?? 0) > 0 && (
        <button type="button" className="ht-roomrow ht-roomrow--top" disabled={top.locked && top.owner !== me} onClick={() => onJoin(top.owner)}>
          <span className="ht-roomrow__users">⭐</span>
          <span className="ht-roomrow__name">
            <b>{top.name}</b>
            <small>
              Cuarto destacado · de {top.ownerName} · ❤ {top.likes}
            </small>
          </span>
        </button>
      )}
      <div className="ht-tabs" role="tablist">
        <button type="button" className={tab === "people" ? "is-on" : ""} onClick={() => setTab("people")}>
          Con gente
        </button>
        <button type="button" className={tab === "top" ? "is-on" : ""} onClick={() => setTab("top")}>
          Populares
        </button>
        <button type="button" className={tab === "online" ? "is-on" : ""} onClick={() => (setTab("online"), onOnline())}>
          Conectados
        </button>
        <button type="button" className={tab === "farms" ? "is-on" : ""} onClick={() => setTab("farms")}>
          🌾 Granjas
        </button>
      </div>
      <input className="ht-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre…" />
      {tab === "farms" ? (
        <>
          {farms.length === 0 && <p className="ht-empty">Todavía nadie tiene granja. ¡Compra tu primer terreno y sé el primero!</p>}
          {farms.map((f) => (
            <button key={f.login} type="button" className="ht-roomrow" onClick={() => onJoin(farmId(f.login))}>
              <span className="ht-roomrow__users">
                <Ico name="users" size={14} /> {f.users}
              </span>
              <span className="ht-roomrow__name">
                <b>
                  🌾 Granja de {f.name}
                  {f.login === me ? " (tú)" : ""}
                </b>
                <small>
                  Nivel {f.level} · {f.plots} {f.plots === 1 ? "terreno" : "terrenos"}
                  {f.crops ? ` · 🌱 ${f.crops}` : ""}
                  {f.animals ? ` · 🐔 ${f.animals}` : ""}
                </small>
              </span>
              <span className="ht-roomrow__lock">{f.login === me ? "Ir" : "Visitar"}</span>
            </button>
          ))}
          <p className="ht-empty">De visita puedes ayudar a regar sus cultivos y dejarle regalos, aunque no esté conectado.</p>
        </>
      ) : tab === "online" ? (
        <>
          {people.length === 0 && <p className="ht-empty">No hay nadie más conectado ahorita.</p>}
          {people.map((o) => (
            <button key={o.login} type="button" className="ht-roomrow" disabled={!o.room} onClick={() => o.room && onJoin(o.room)}>
              <span className="ht-roomrow__users">
                <Ico name="user" size={14} />
              </span>
              <span className="ht-roomrow__name">
                <b>
                  {o.name}
                  {o.login === me ? " (tú)" : ""}
                </b>
                <small>{o.room ? `En: ${o.roomName ?? o.room}` : "En el pasillo"}</small>
              </span>
              {o.room && o.login !== me && <span className="ht-roomrow__lock">Ir</span>}
            </button>
          ))}
        </>
      ) : (
        <>
          {rooms.length === 0 && <p className="ht-empty">Todavía no hay cuartos. ¡Arma el tuyo y sé el primero!</p>}
          {rooms.map((r) => (
            <button key={r.owner} type="button" className="ht-roomrow" disabled={r.locked && r.owner !== me} onClick={() => onJoin(r.owner)}>
              <span className="ht-roomrow__users">
                <Ico name="users" size={14} /> {r.users}
              </span>
              <span className="ht-roomrow__name">
                <b>{r.name}</b>
                <small>
                  de {r.ownerName}
                  {(r.likes ?? 0) > 0 ? ` · ❤ ${r.likes}` : ""}
                </small>
              </span>
              {r.locked && <span className="ht-roomrow__lock">Cerrado</span>}
            </button>
          ))}
        </>
      )}
    </div>
  );
}

function ChatLog({ s, onClose }: { s: State; onClose: () => void }) {
  // Baja al último mensaje moviendo SOLO la lista (antes se usaba scrollIntoView,
  // que también movía la página y el cuarto, y al cerrar quedaba todo corrido)
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [s.log.length]);
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <div className="ht-log" role="log" aria-label="Historial del chat" onPointerDown={stop} onPointerUp={stop} onClick={stop} onWheel={stop}>
      <div className="ht-log__head">
        <b>Chat del cuarto</b>
        <button
          type="button"
          className="ht-log__x"
          onClick={(e) => {
            e.preventDefault();
            onClose();
          }}
          aria-label="Cerrar historial"
        >
          ✕
        </button>
      </div>
      <div className="ht-log__list" ref={list}>
        {s.log.length === 0 && <p className="ht-empty">Aún nadie ha dicho nada.</p>}
        {s.log.map((l, i) => (
          <p key={`${l.at}-${i}`} className={`${l.sys ? "is-sys" : ""} ${l.kind ? `is-${l.kind}` : ""}`}>
            <span className="ht-log__time">{new Date(l.at).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}</span>
            <b>{l.who}</b> {l.text}
          </p>
        ))}
      </div>
    </div>
  );
}

function PlayerCard({
  av,
  login,
  mine,
  canKick,
  onWave,
  onEmote,
  onVisit,
  onFarm,
  onGift,
  onKick,
  mod,
  party,
  me,
  onParty,
  onTrade,
  onFriend,
  onSocial,
}: {
  /** Abrazar, besar, chocar las cinco (se acerca si hace falta) */
  onSocial?: (kind: string) => void;
  /** Botones del equipo (moderación) */
  mod?: ReactNode;
  party?: { lead: string; members: Array<{ login: string }> } | null;
  me?: string;
  onParty?: () => void;
  onTrade?: () => void;
  onFriend?: () => void;
  av: AvState | null;
  login: string;
  mine: boolean;
  canKick: boolean;
  onWave: () => void;
  onEmote: (kind: string) => void;
  onVisit: () => void;
  onFarm: () => void;
  onGift: () => void;
  onKick: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => onSpritesLoaded(bump), []);
  useEffect(() => {
    const c = ref.current;
    if (!c || !av) return;
    const g = c.getContext("2d")!;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, c.width, c.height);
    g.save();
    g.scale(3, 3);
    drawAvatar(g, { ...DEFAULT_LOOK, ...av.look }, c.width / 6, c.height / 3 - 6, 3, 0);
    g.restore();
  });
  const [sure, setSure] = useState(false);
  return (
    <div className="ht-card">
      <canvas ref={ref} width={150} height={170} />
      <div className="ht-card__side">
        <small className="ht-card__login">@{login}</small>
        {mine ? (
          <>
            <span className="ht-label">Gestos</span>
            <div className="ht-card__acts">
              {GESTURES.map((g) => (
                <button key={g.kind} type="button" onClick={() => onEmote(g.kind)}>
                  {g.icon} {g.label}
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="ht-card__acts">
            <button type="button" onClick={onWave}>
              👋 Saludar
            </button>
            {onSocial &&
              GESTURES.filter((g) => g.pair).map((g) => (
                <button key={g.kind} type="button" onClick={() => onSocial(g.kind)}>
                  {g.icon} {g.label}
                </button>
              ))}
            <button type="button" onClick={onVisit}>
              🏠 Visitar su cuarto
            </button>
            <button type="button" onClick={onFarm}>
              🌾 Ver su granja
            </button>
            <button type="button" onClick={onGift}>
              🎁 Regalarle algo
            </button>
            {onTrade && (
              <button type="button" onClick={onTrade}>
                🤝 Intercambiar
              </button>
            )}
            {onFriend && (
              <button type="button" onClick={onFriend}>
                🏰 Agregar amigo
              </button>
            )}
            {onParty &&
              (party?.members.some((x) => x.login === login) ? (
                <button type="button" disabled>
                  👥 Está en tu grupo
                </button>
              ) : !party || party.lead === me ? (
                <button type="button" onClick={onParty}>
                  👥 Invitar al grupo
                </button>
              ) : null)}
            {canKick &&
              (sure ? (
                <button type="button" className="is-danger" onClick={onKick}>
                  ¿Seguro? Sacar 10 min
                </button>
              ) : (
                <button type="button" onClick={() => setSure(true)}>
                  🚪 Sacar de mi cuarto
                </button>
              ))}
          </div>
        )}
        {mod}
      </div>
    </div>
  );
}

/** Lo que el jugador tiene puesto aquí (en la granja no cuentan los muebles fijos) */
function myPlaced(room: Room): Record<string, number> {
  return placedCounts(isFarm(room.owner) ? { ...room, items: room.items.filter((i) => i.uid >= FIXED_UID) } : room);
}

/** Rareza según lo que vale (borde de la casilla, como en los MMORPG) */
const RARITY: Array<{ max: number; id: string; label: string }> = [
  { max: 300, id: "common", label: "Común" },
  { max: 1500, id: "uncommon", label: "Poco común" },
  { max: 5000, id: "rare", label: "Raro" },
  { max: 15000, id: "epic", label: "Épico" },
  { max: Infinity, id: "legend", label: "Legendario" },
];
const rarityOf = (price: number) => RARITY.find((r) => price <= r.max) ?? RARITY[0];

const INV_TABS: Array<{ id: string; icon: string; label: string }> = [
  { id: "all", icon: "📦", label: "Todo" },
  { id: "sala", icon: "🛋️", label: "Sala" },
  { id: "cuarto", icon: "🛏️", label: "Cuarto" },
  { id: "cocina", icon: "🍳", label: "Cocina" },
  { id: "deco", icon: "🖼️", label: "Decoración" },
  { id: "juegos", icon: "🎲", label: "Juegos" },
  { id: "tapetes", icon: "🧶", label: "Tapetes" },
  { id: "paredes", icon: "🧱", label: "Paredes" },
  { id: "granja", icon: "🌾", label: "Granja" },
];
/** Casillas de la mochila (se ve llena hasta aquí; si tienes más, crece) */
const INV_SLOTS = 48;

/** Almacén de muebles (en el modo construir): lo que tienes guardado y lo que está puesto */
function Storage({ s, room, onPick, onShop }: { s: State; room: Room; onPick: (id: string) => void; onShop: () => void }) {
  const placed = myPlaced(room);
  const farm = isFarm(room.owner);
  const [tab, setTab] = useState(farm ? "granja" : "all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"cat" | "rare" | "name" | "count">("cat");
  const [sel, setSel] = useState<string | null>(null);
  const leftOf = (id: string) => (s.owned[id] ?? 0) - (placed[id] ?? 0) - (s.elsewhere[id] ?? 0);
  const furni = [...(farm ? FARM_FURNI : []), ...FURNI, ...(farm ? [] : FARM_FURNI)].filter((f, k, all) => (s.owned[f.id] ?? 0) > 0 && all.findIndex((g) => g.id === f.id) === k);
  const every: ItemDef[] = [...furni];
  const inTab = (it: ItemDef) => (tab === "all" ? true : tab === "wear" ? it.kind === "wear" : it.kind === "furni" && it.cat === tab);
  const needle = q.trim().toLowerCase();
  const list = every
    .filter(inTab)
    .filter((it) => !needle || it.name.toLowerCase().includes(needle))
    .sort((a, b) => {
      if (sort === "rare") return priceOf(b.id, s.overrides) - priceOf(a.id, s.overrides);
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "count") return (s.owned[b.id] ?? 0) - (s.owned[a.id] ?? 0);
      return 0;
    });
  const count = (id: string) => every.filter((it) => (id === "all" ? true : id === "wear" ? it.kind === "wear" : it.kind === "furni" && it.cat === id)).length;
  const cur = sel ? ITEM_BY_ID[sel] : null;
  const slots = Math.max(INV_SLOTS, Math.ceil(list.length / 8) * 8);
  return (
    <div className="iv">
      {/* pestañas de categoría */}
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
      {/* la mochila */}
      <section className="iv-bag">
        <div className="iv-bar">
          <input className="iv-search" type="search" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar en el inventario" />
          <select className="iv-sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Ordenar">
            <option value="cat">Orden: categoría</option>
            <option value="rare">Orden: rareza</option>
            <option value="name">Orden: nombre</option>
            <option value="count">Orden: cantidad</option>
          </select>
        </div>
        <div className="iv-grid" role="grid" aria-label="Objetos">
          {Array.from({ length: slots }, (_, k) => {
            const it = list[k];
            if (!it) return <div key={`e${k}`} className="iv-slot is-empty" aria-hidden />;
            const have = s.owned[it.id] ?? 0;
            const left = it.kind === "furni" ? leftOf(it.id) : have;
            const rr = rarityOf(priceOf(it.id, s.overrides));
            return (
              <button
                key={it.id}
                type="button"
                className={`iv-slot is-${rr.id} ${sel === it.id ? "is-sel" : ""} ${it.kind === "furni" && left <= 0 ? "is-used" : ""}`}
                onClick={() => setSel(sel === it.id ? null : it.id)}
                onDoubleClick={() => it.kind === "furni" && left > 0 && onPick(it.id)}
                title={it.name}
                aria-label={`${it.name}: ${have}`}
              >
                <Thumb id={it.id} look={s.look} size={44} />
                {have > 1 && <b className="iv-slot__n">{have}</b>}
                {it.kind === "furni" && left <= 0 && <i className="iv-slot__tag">Puesto</i>}
              </button>
            );
          })}
        </div>
        <div className="iv-foot">
          <span>
            📦 {list.length} / {slots} casillas
          </span>
          {s.wallet.balance !== null && <span className="iv-foot__coins">💰 {s.wallet.balance.toLocaleString("es-MX")}</span>}
        </div>
      </section>
      {/* detalle del objeto elegido */}
      <aside className={`iv-info ${cur ? "is-open" : ""}`}>
        {cur ? (
          (() => {
            const have = s.owned[cur.id] ?? 0;
            const left = cur.kind === "furni" ? leftOf(cur.id) : have;
            const rr = rarityOf(priceOf(cur.id, s.overrides));
            return (
              <>
                <div className={`iv-info__pic is-${rr.id}`}>
                  <Thumb id={cur.id} look={s.look} size={96} />
                </div>
                <b className="iv-info__name">{cur.name}</b>
                <span className={`iv-rar is-${rr.id}`}>{rr.label}</span>
                <dl className="iv-stats">
                  <dt>Tipo</dt>
                  <dd>{cur.kind === "wear" ? "Ropa" : (INV_TABS.find((t) => cur.kind === "furni" && t.id === cur.cat)?.label ?? "Mueble")}</dd>
                  <dt>Tienes</dt>
                  <dd>{have}</dd>
                  {cur.kind === "furni" && (
                    <>
                      <dt>Puestos</dt>
                      <dd>{(placed[cur.id] ?? 0) + (s.elsewhere[cur.id] ?? 0)}</dd>
                      <dt>Guardados</dt>
                      <dd>{Math.max(0, left)}</dd>
                    </>
                  )}
                  {priceOf(cur.id, s.overrides) > 0 && (
                    <>
                      <dt>Valor</dt>
                      <dd>💰 {priceOf(cur.id, s.overrides).toLocaleString("es-MX")}</dd>
                    </>
                  )}
                </dl>
                <button type="button" className="iv-act" disabled={left <= 0} onClick={() => onPick(cur.id)}>
                  {left > 0 ? "Poner en el cuarto" : "Todos están puestos"}
                </button>
              </>
            );
          })()
        ) : (
          <p className="iv-info__hint">
            {every.length === 0 ? (
              <>
                Tu almacén está vacío.{" "}
                <button type="button" className="ht-link" onClick={onShop}>
                  Ve a la tienda
                </button>
              </>
            ) : (
              "Toca un objeto para ver sus detalles. Doble clic en un mueble para ponerlo."
            )}
          </p>
        )}
      </aside>
    </div>
  );
}

/** Colores rápidos para lo pintable */
const PAINT_SWATCHES = ["#ffffff", "#efe6d6", "#f6d3dc", "#f0a8b0", "#e8735a", "#f8d070", "#c8e08a", "#9ad0c0", "#90c8e8", "#7a9ac0", "#b8a0e0", "#8a6ab0", "#6a8a5a", "#b07a5a", "#5a5a6a", "#2e2a34"];

type RoomTab = "walls" | "floor" | "trim" | "paint" | "wpaint";
type WallSide = "both" | "l" | "r";

/** Fila de colores para un diseño pintable */
function TintRow({ value, base, onPick }: { value: string | undefined; base: string; onPick: (hex: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const cur = value ?? base;
  return (
    <div className="rs-tint">
      <span className="ht-label">Color</span>
      <div className="rs-tint__row">
        {PAINT_SWATCHES.map((c) => (
          <button key={c} type="button" className={`ht-swatch ${cur.toLowerCase() === c ? "is-on" : ""}`} style={{ background: c }} title={c} onClick={() => onPick(c)} />
        ))}
        <button type="button" className={`ht-swatch ht-swatch--free ${open ? "is-open" : ""}`} title="Cualquier color" aria-label="Elegir cualquier color" onClick={() => setOpen((o) => !o)} />
        <button type="button" className="sh-chip" onClick={() => onPick(null)} disabled={!value}>
          De fábrica
        </button>
      </div>
      {open && <ColorPicker value={cur} onChange={(hex) => onPick(hex)} onClose={() => setOpen(false)} />}
    </div>
  );
}

function TrimThumb({ id, tint }: { id: string | null; tint?: string | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => onSpritesLoaded(bump), []);
  useEffect(() => {
    if (ref.current) drawTrimThumb(ref.current, id, tint);
  });
  return <canvas ref={ref} width={64} height={64} className="ht-thumb" />;
}

/** El piso del cuarto en chiquito: tocar o arrastrar pinta casillas */
function FloorPainter({ room, brush, onPaint }: { room: Room; brush: { mode: "paint" | "fill" | "erase"; floor: string; tint?: string }; onPaint: (cells: Array<[number, number]>) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [RW, RD] = roomSize(room);
  const [hover, setHover] = useState<[number, number] | null>(null);
  // Lo pintado que todavía no confirma el servidor (para que se vea al instante)
  const pending = useRef(new Map<string, string | null>());
  const queue = useRef<Array<[number, number]>>([]);
  const timer = useRef<number | null>(null);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => onSpritesLoaded(bump), []);
  useEffect(() => {
    pending.current.clear();
    bump();
  }, [room]);
  const W = (RW + RD) * 32;
  const H = (RW + RD) * 16;
  const tileVal = (x: number, y: number): string | null => {
    const k = `${x},${y}`;
    if (pending.current.has(k)) return pending.current.get(k) ?? null;
    return room.tiles?.[k] ?? null;
  };
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, c.width, c.height);
    const ox = RD * 32;
    for (let x = 0; x < RW; x++)
      for (let y = 0; y < RD; y++) {
        const v = tileVal(x, y);
        let im: CanvasImageSource | null;
        if (v) {
          const cut = v.indexOf("#");
          im = cut > 0 ? floorTile(v.slice(0, cut), x, y, v.slice(cut)) : floorTile(v, x, y);
        } else im = floorTile(room.floor, x, y, room.floorTint);
        const sx = ox + (x - y) * 32;
        const sy = (x + y) * 16;
        if (im) g.drawImage(im, sx - 32, sy);
        if (hover && hover[0] === x && hover[1] === y) {
          g.beginPath();
          g.moveTo(sx, sy);
          g.lineTo(sx + 32, sy + 16);
          g.lineTo(sx, sy + 32);
          g.lineTo(sx - 32, sy + 16);
          g.closePath();
          g.strokeStyle = "#ffffff";
          g.lineWidth = 2;
          g.stroke();
        }
      }
  });
  const cellAt = (e: { clientX: number; clientY: number }): [number, number] | null => {
    const c = ref.current;
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W - RD * 32;
    const py = ((e.clientY - r.top) / r.height) * H;
    const x = Math.floor((px / 32 + py / 16) / 2);
    const y = Math.floor((py / 16 - px / 32) / 2);
    return x >= 0 && y >= 0 && x < RW && y < RD ? [x, y] : null;
  };
  const value = (): string | null => {
    if (brush.mode === "erase") return null;
    const def = ITEM_BY_ID[brush.floor] as { tint?: string } | undefined;
    const v = brush.floor + (def?.tint && brush.tint ? brush.tint : "");
    return brush.floor === room.floor && !(def?.tint && brush.tint && brush.tint !== room.floorTint) ? null : v;
  };
  const flush = () => {
    timer.current = null;
    if (queue.current.length) onPaint(queue.current.splice(0));
  };
  const put = (cells: Array<[number, number]>) => {
    const v = value();
    for (const [x, y] of cells) {
      const k = `${x},${y}`;
      if (pending.current.has(k) ? pending.current.get(k) === v : (room.tiles?.[k] ?? null) === v) continue;
      pending.current.set(k, v);
      queue.current.push([x, y]);
    }
    bump();
    if (timer.current === null) timer.current = window.setTimeout(flush, 120);
  };
  /** Cubeta: todas las casillas pegadas que se ven igual */
  const fill = (x0: number, y0: number) => {
    const same = tileVal(x0, y0);
    const seen = new Set<string>();
    const out: Array<[number, number]> = [];
    const st: Array<[number, number]> = [[x0, y0]];
    while (st.length && out.length < 400) {
      const [x, y] = st.pop()!;
      const k = `${x},${y}`;
      if (seen.has(k) || x < 0 || y < 0 || x >= RW || y >= RD || tileVal(x, y) !== same) continue;
      seen.add(k);
      out.push([x, y]);
      st.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    put(out);
  };
  return (
    <canvas
      ref={ref}
      width={W}
      height={H}
      className="rs-painter"
      style={{ aspectRatio: `${W} / ${H}` }}
      onPointerDown={(e) => {
        const cell = cellAt(e);
        if (!cell) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        if (brush.mode === "fill") fill(cell[0], cell[1]);
        else put([cell]);
      }}
      onPointerMove={(e) => {
        const cell = cellAt(e);
        setHover(cell);
        if (cell && brush.mode !== "fill" && e.currentTarget.hasPointerCapture(e.pointerId)) put([cell]);
      }}
      onPointerLeave={() => setHover(null)}
      onPointerUp={flush}
    />
  );
}

type WallBrush = { mode: "paint" | "fill" | "erase"; wall: string; tint?: string };
/** Las paredes del cuarto en chiquito: tocar o arrastrar pinta casillas de pared */
function WallPainter({ room, brush, onPaint }: { room: Room; brush: WallBrush; onPaint: (cells: Array<["l" | "r", number]>) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [RW, RD] = roomSize(room);
  const [hover, setHover] = useState<["l" | "r", number] | null>(null);
  const pending = useRef(new Map<string, string | null>());
  const queue = useRef<Array<["l" | "r", number]>>([]);
  const timer = useRef<number | null>(null);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => onSpritesLoaded(bump), []);
  useEffect(() => {
    pending.current.clear();
    bump();
  }, [room]);
  const W = (RW + RD) * 32;
  const OY = WALL_H + 4;
  const H = OY + (RW + RD) * 16;
  const OX = RD * 32;
  const wallR = room.wallR ?? room.wall;
  const tintR = room.wallRTint ?? (wallR === room.wall ? room.wallTint : undefined);
  const valOf = (side: "l" | "r", i: number): string | null => {
    const k = `${side}${i}`;
    if (pending.current.has(k)) return pending.current.get(k) ?? null;
    return room.wallTiles?.[k] ?? null;
  };
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, c.width, c.height);
    for (let x = 0; x < RW; x++)
      for (let y = 0; y < RD; y++) {
        const im = floorTile(room.floor, x, y, room.floorTint);
        if (im) g.drawImage(im, OX + (x - y) * 32 - 32, OY + (x + y) * 16);
      }
    const outline = (pts: Array<[number, number]>) => {
      g.beginPath();
      pts.forEach(([a, b], k) => (k ? g.lineTo(a, b) : g.moveTo(a, b)));
      g.closePath();
      g.strokeStyle = "#ffffff";
      g.lineWidth = 2;
      g.stroke();
    };
    for (let y = 0; y < RD; y++) {
      const v = valOf("l", y);
      const im = v ? paintedWall(v, "l", y) : wallTile(room.wall, "l", y, room.wallTint);
      const sx = OX - y * 32;
      const sy = OY + y * 16;
      if (im) g.drawImage(im, sx - 32, sy + 16 - (im as HTMLCanvasElement).height);
      const tr = room.trim ? trimTile(room.trim, "l", room.trimTint) : null;
      if (tr) g.drawImage(tr, sx - 32, sy + 16 - (tr as HTMLCanvasElement).height);
      if (hover && hover[0] === "l" && hover[1] === y) outline([[sx, sy - WALL_H], [sx, sy], [sx - 32, sy + 16], [sx - 32, sy + 16 - WALL_H]]);
    }
    for (let x = 0; x < RW; x++) {
      const v = valOf("r", x);
      const im = v ? paintedWall(v, "r", x) : wallTile(wallR, "r", x, tintR);
      const sx = OX + x * 32;
      const sy = OY + x * 16;
      if (im) g.drawImage(im, sx, sy - WALL_H);
      const tr = room.trim ? trimTile(room.trim, "r", room.trimTint) : null;
      if (tr) g.drawImage(tr, sx, sy - WALL_H);
      if (hover && hover[0] === "r" && hover[1] === x) outline([[sx, sy - WALL_H], [sx, sy], [sx + 32, sy + 16], [sx + 32, sy + 16 - WALL_H]]);
    }
  });
  const cellAt = (e: { clientX: number; clientY: number }): ["l" | "r", number] | null => {
    const c = ref.current;
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W - OX;
    const py = ((e.clientY - r.top) / r.height) * H - OY;
    // La orilla de abajo de cada pared es la línea del piso: y = |x| / 2
    const line = Math.abs(px) / 2;
    if (py > line + 2 || py < line - WALL_H - 2) return null;
    if (px < 0) {
      const i = Math.floor(-px / 32);
      return i < RD ? ["l", i] : null;
    }
    const i = Math.floor(px / 32);
    return i < RW ? ["r", i] : null;
  };
  const value = (side: "l" | "r"): string | null => {
    if (brush.mode === "erase") return null;
    const def = ITEM_BY_ID[brush.wall] as { tint?: string } | undefined;
    const t = def?.tint && brush.tint ? brush.tint : "";
    const baseId = side === "l" ? room.wall : wallR;
    const baseTint = side === "l" ? room.wallTint : tintR;
    return brush.wall === baseId && (t || undefined) === baseTint ? null : brush.wall + t;
  };
  const flush = () => {
    timer.current = null;
    if (queue.current.length) onPaint(queue.current.splice(0));
  };
  const put = (cells: Array<["l" | "r", number]>) => {
    for (const [side, i] of cells) {
      const v = value(side);
      const k = `${side}${i}`;
      if (valOf(side, i) === v) continue;
      pending.current.set(k, v);
      queue.current.push([side, i]);
    }
    bump();
    if (timer.current === null) timer.current = window.setTimeout(flush, 120);
  };
  /** Cubeta: las casillas seguidas de ese lado que se ven igual */
  const fill = (side: "l" | "r", i0: number) => {
    const n = side === "l" ? RD : RW;
    const same = valOf(side, i0);
    const out: Array<["l" | "r", number]> = [];
    for (let i = i0; i >= 0 && valOf(side, i) === same; i--) out.push([side, i]);
    for (let i = i0 + 1; i < n && valOf(side, i) === same; i++) out.push([side, i]);
    put(out);
  };
  return (
    <canvas
      ref={ref}
      width={W}
      height={H}
      className="rs-painter"
      style={{ aspectRatio: `${W} / ${H}` }}
      onPointerDown={(e) => {
        const cell = cellAt(e);
        if (!cell) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        if (brush.mode === "fill") fill(cell[0], cell[1]);
        else put([cell]);
      }}
      onPointerMove={(e) => {
        const cell = cellAt(e);
        setHover(cell);
        if (cell && brush.mode !== "fill" && e.currentTarget.hasPointerCapture(e.pointerId)) put([cell]);
      }}
      onPointerLeave={() => setHover(null)}
      onPointerUp={flush}
    />
  );
}

function RoomSettings({ s, room, onSet, onShop }: { s: State; room: Room; onSet: (p: Record<string, unknown>) => void; onShop: () => void }) {
  const [name, setName] = useState(room.name);
  const [tab, setTab] = useState<RoomTab>("walls");
  const [side, setSide] = useState<WallSide>(room.wallR && room.wallR !== room.wall ? "l" : "both");
  const owns = (id: string) => isFree(id) || (s.owned[id] ?? 0) > 0;
  const styles = useMemo(() => ({ floor: FLOORS.filter((f) => owns(f.id)), wall: WALLS.filter((w) => owns(w.id)) }), [s.owned, s.catalogV]); // eslint-disable-line react-hooks/exhaustive-deps
  const [brush, setBrush] = useState<{ mode: "paint" | "fill" | "erase"; floor: string; tint?: string }>({ mode: "paint", floor: room.floor });
  // Los colores se mandan cuando se deja de arrastrar el selector (no a cada pixel)
  const tintTimer = useRef<number | null>(null);
  const [draft, setDraft] = useState<Record<string, string | null>>({});
  useEffect(() => setDraft({}), [room]);
  const setTint = (p: Record<string, string | null>) => {
    setDraft((d) => ({ ...d, ...p }));
    if (tintTimer.current !== null) window.clearTimeout(tintTimer.current);
    tintTimer.current = window.setTimeout(() => {
      tintTimer.current = null;
      onSet(p);
    }, 220);
  };
  const tintOf = (k: "floorTint" | "wallTint" | "wallRTint" | "trimTint"): string | undefined => (k in draft ? draft[k] ?? undefined : room[k]);
  const styleTint = (id: string) => (ITEM_BY_ID[id] as { tint?: string } | undefined)?.tint;
  const wallR = room.wallR ?? room.wall;
  // Pared y color del lado que se está editando
  const curWall = side === "r" ? wallR : room.wall;
  const curTint = side === "r" ? tintOf("wallRTint") ?? (wallR === room.wall ? tintOf("wallTint") : undefined) : tintOf("wallTint");
  /** Separa los dos lados (antes de cambiar uno) para que el otro no cambie */
  const split = (): Record<string, unknown> => (room.wallR ? {} : { wallR: room.wall, wallRTint: room.wallTint ?? null });
  const pickWall = (id: string) => {
    if (side === "both") onSet({ wall: id, wallR: null, wallRTint: null });
    else if (side === "l") onSet({ ...split(), wall: id, wallTint: null });
    else onSet({ ...split(), wallR: id, wallRTint: null });
  };
  const pickWallTint = (hex: string | null) => {
    if (side === "both") setTint({ wallTint: hex, wallRTint: null });
    else if (side === "r") {
      if (!room.wallR) onSet(split());
      setTint({ wallRTint: hex });
    } else {
      if (!room.wallR) onSet(split());
      setTint({ wallTint: hex });
    }
  };
  const trimDef = room.trim ? TRIMS.find((t) => t.id === room.trim) : undefined;
  const brushDef = ITEM_BY_ID[brush.floor] as { tint?: string } | undefined;
  const painted = Object.keys(room.tiles ?? {}).length;
  const [wbrush, setWbrush] = useState<WallBrush>({ mode: "paint", wall: room.wall });
  const wbrushDef = ITEM_BY_ID[wbrush.wall] as { tint?: string } | undefined;
  const wpainted = Object.keys(room.wallTiles ?? {}).length;
  const TABS: Array<[RoomTab, string]> = [
    ["walls", "🧱 Paredes"],
    ["floor", "🟫 Piso"],
    ["trim", "🖼️ Molduras"],
    ["paint", "🖌️ Pintar piso"],
    ["wpaint", "🖌️ Pintar paredes"],
  ];
  return (
    <div className="ht-settings">
      <label className="ht-field">
        <span className="ht-label">Nombre</span>
        <input className="ht-input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== room.name && onSet({ name })} />
      </label>
      <div className="ht-tabs" role="tablist">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : ""} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {tab === "walls" && (
        <>
          <div className="sh-frow">
            <span className="ht-label">Lado</span>
            {(
              [
                ["both", "Las dos"],
                ["l", "Izquierda"],
                ["r", "Derecha"],
              ] as Array<[WallSide, string]>
            ).map(([id, label]) => (
              <button key={id} type="button" className={`sh-chip ${side === id ? "is-on" : ""}`} onClick={() => setSide(id)}>
                {label}
              </button>
            ))}
          </div>
          <div className="ht-wear">
            {styles.wall.map((st) => (
              <button key={st.id} type="button" title={st.name} className={`ht-wear__opt ${curWall === st.id ? "is-on" : ""}`} onClick={() => pickWall(st.id)}>
                <Thumb id={st.id} look={s.look} size={64} tint={curWall === st.id ? curTint : undefined} />
              </button>
            ))}
            <button type="button" className="ht-wear__opt ht-wear__more" onClick={onShop}>
              + Tienda
            </button>
          </div>
          {styleTint(curWall) && <TintRow value={curTint} base={styleTint(curWall)!} onPick={pickWallTint} />}
          {!styleTint(curWall) && <p className="rs-hint">Los tapices «pintables» de la tienda se pueden pintar del color que quieras.</p>}
        </>
      )}

      {tab === "floor" && (
        <>
          <div className="ht-wear">
            {styles.floor.map((st) => (
              <button key={st.id} type="button" title={st.name} className={`ht-wear__opt ${room.floor === st.id ? "is-on" : ""}`} onClick={() => onSet({ floor: st.id, floorTint: null })}>
                <Thumb id={st.id} look={s.look} size={64} tint={room.floor === st.id ? tintOf("floorTint") : undefined} />
              </button>
            ))}
            <button type="button" className="ht-wear__opt ht-wear__more" onClick={onShop}>
              + Tienda
            </button>
          </div>
          {styleTint(room.floor) && <TintRow value={tintOf("floorTint")} base={styleTint(room.floor)!} onPick={(hex) => setTint({ floorTint: hex })} />}
          {painted > 0 && <p className="rs-hint">Tienes {painted} casillas pintadas encima de este piso (en «Pintar piso» las puedes borrar).</p>}
        </>
      )}

      {tab === "trim" && (
        <>
          <div className="ht-wear">
            <button type="button" title="Sin moldura" className={`ht-wear__opt ${!room.trim ? "is-on" : ""}`} onClick={() => onSet({ trim: null })}>
              <TrimThumb id={null} />
            </button>
            {TRIMS.map((t) => (
              <button key={t.id} type="button" title={t.name} className={`ht-wear__opt ${room.trim === t.id ? "is-on" : ""}`} onClick={() => onSet({ trim: t.id, trimTint: null })}>
                <TrimThumb id={t.id} tint={room.trim === t.id ? tintOf("trimTint") : undefined} />
              </button>
            ))}
          </div>
          {trimDef?.tint && <TintRow value={tintOf("trimTint")} base={trimDef.tint} onPick={(hex) => setTint({ trimTint: hex })} />}
          <p className="rs-hint">Las molduras son gratis y van encima de cualquier tapiz.</p>
        </>
      )}

      {tab === "paint" && (
        <>
          <div className="sh-frow">
            <span className="ht-label">Herramienta</span>
            {(
              [
                ["paint", "🖌️ Pincel"],
                ["fill", "🪣 Cubeta"],
                ["erase", "🧽 Borrar"],
              ] as Array<["paint" | "fill" | "erase", string]>
            ).map(([id, label]) => (
              <button key={id} type="button" className={`sh-chip ${brush.mode === id ? "is-on" : ""}`} onClick={() => setBrush((b) => ({ ...b, mode: id }))}>
                {label}
              </button>
            ))}
          </div>
          <FloorPainter room={room} brush={brush} onPaint={(cells) => onSet({ __paint: cells, floor: brush.mode === "erase" ? null : brush.floor, tint: brushDef?.tint ? brush.tint : undefined })} />
          {brush.mode !== "erase" && (
            <>
              <span className="ht-label">Piso del pincel</span>
              <div className="ht-wear">
                {styles.floor.map((st) => (
                  <button key={st.id} type="button" title={st.name} className={`ht-wear__opt ${brush.floor === st.id ? "is-on" : ""}`} onClick={() => setBrush((b) => ({ ...b, floor: st.id, tint: undefined }))}>
                    <Thumb id={st.id} look={s.look} size={64} tint={brush.floor === st.id ? brush.tint : undefined} />
                  </button>
                ))}
              </div>
              {brushDef?.tint && <TintRow value={brush.tint} base={brushDef.tint} onPick={(hex) => setBrush((b) => ({ ...b, tint: hex ?? undefined }))} />}
            </>
          )}
          <div className="sh-frow">
            <button type="button" className="sh-chip" disabled={!painted} onClick={() => onSet({ __paint: "clear" })}>
              Borrar todo lo pintado
            </button>
          </div>
          <p className="rs-hint">Toca o arrastra sobre el cuarto chiquito para pintar casillas con tus pisos. Con los pisos pintables puedes usar varios colores y hacer dibujos.</p>
        </>
      )}

      {tab === "wpaint" && (
        <>
          <div className="sh-frow">
            <span className="ht-label">Herramienta</span>
            {(
              [
                ["paint", "🖌️ Pincel"],
                ["fill", "🪣 Cubeta"],
                ["erase", "🧽 Borrar"],
              ] as Array<["paint" | "fill" | "erase", string]>
            ).map(([id, label]) => (
              <button key={id} type="button" className={`sh-chip ${wbrush.mode === id ? "is-on" : ""}`} onClick={() => setWbrush((b) => ({ ...b, mode: id }))}>
                {label}
              </button>
            ))}
          </div>
          <WallPainter room={room} brush={wbrush} onPaint={(cells) => onSet({ __wpaint: cells, wall: wbrush.mode === "erase" ? null : wbrush.wall, tint: wbrushDef?.tint ? wbrush.tint : undefined })} />
          {wbrush.mode !== "erase" && (
            <>
              <span className="ht-label">Tapiz del pincel</span>
              <div className="ht-wear">
                {styles.wall.map((st) => (
                  <button key={st.id} type="button" title={st.name} className={`ht-wear__opt ${wbrush.wall === st.id ? "is-on" : ""}`} onClick={() => setWbrush((b) => ({ ...b, wall: st.id, tint: undefined }))}>
                    <Thumb id={st.id} look={s.look} size={64} tint={wbrush.wall === st.id ? wbrush.tint : undefined} />
                  </button>
                ))}
              </div>
              {wbrushDef?.tint && <TintRow value={wbrush.tint} base={wbrushDef.tint} onPick={(hex) => setWbrush((b) => ({ ...b, tint: hex ?? undefined }))} />}
            </>
          )}
          <div className="sh-frow">
            <button type="button" className="sh-chip" disabled={!wpainted} onClick={() => onSet({ __wpaint: "clear" })}>
              Borrar todo lo pintado
            </button>
          </div>
          <p className="rs-hint">Toca o arrastra sobre las paredes del cuarto chiquito para ponerle a cada casilla otro tapiz o color. La cubeta pinta todas las casillas seguidas iguales de ese lado.</p>
        </>
      )}

      <label className="ht-check">
        <input type="checkbox" checked={room.locked} onChange={(e) => onSet({ locked: e.target.checked })} />
        Cerrar mi cuarto (nadie más puede entrar)
      </label>
    </div>
  );
}



/** El lugar del mundo donde estás (los interiores cuentan como la zona de afuera) */
function zoneOf(o: string | null | undefined): string | null {
  if (!o) return null;
  if (WORLD_BY_ID[worldZoneOf(o)]) return worldZoneOf(o);
  if (o === CASINO_ROOM || o === KARAOKE_ROOM) return PLAZA;
  if (isMine(o)) return MONTES;
  if (isFarm(o)) return VALLE;
  return "@barrio";
}

/** Mapa del mundo: dónde estás, qué hay en cada zona y viaje rápido desde una piedra */
/** Color de cada zona en el mapa del mundo (como se ve su terreno) */
const WM_COLOR: Record<string, [string, string]> = {
  "@plaza": ["#b8a48a", "#8a765e"],
  "@barrio": ["#c89a6a", "#9a6e48"],
  "@muelle": ["#7ab8d8", "#4a88b0"],
  "@valle": ["#b8d070", "#88a848"],
  "@montes": ["#5a8a4a", "#3e6a36"],
  "@bosque": ["#3e7a3e", "#2a5a2e"],
  "@ruinas": ["#9a9488", "#6e6a60"],
  "@picos": ["#e4f0f8", "#a8c8e0"],
  "@pantano": ["#5e7a4a", "#3e5434"],
  "@llanuras": ["#d8c868", "#b0a040"],
  "@desierto": ["#e8cc8a", "#c4a060"],
  "@colinas": ["#c8945a", "#9a6a3e"],
  "@costa": ["#e8d8a0", "#6aa8d0"],
};

/** Mapa del mundo: las zonas como un mapa de verdad (con sus caminos), la ficha de la elegida y el viaje rápido */
function WorldMap({ s, me, ex, tmap, onTravel }: { s: State; me: string; ex: { zv: string[]; disc: string[] } | null; tmap: { z: string; hint: string } | null; onTravel: (to: string) => void }) {
  const here = zoneOf(s.room?.owner);
  const inside = s.room && worldZoneOf(s.room.owner) !== s.room.owner && !streetOf(s.room.owner) ? s.room.name : s.room && !WORLD_BY_ID[worldZoneOf(s.room.owner)] ? s.room.name : null;
  // ¿Está junto a una piedra de viaje?
  const av = s.avatars[me];
  const pos = av ? avPos(av, performance.now()) : null;
  const stone = !!pos && !!s.room?.items.some((i) => i.id === "wd_stone" && Math.max(Math.abs(i.x - Math.round(pos.x)), Math.abs(i.y - Math.round(pos.y))) <= 2);
  const [sel, setSel] = useState<string>(here ?? PLAZA);
  const xs = WORLD.map((z) => z.at[0]);
  const ys = WORLD.map((z) => z.at[1]);
  const c0 = Math.min(...xs);
  const r0 = Math.min(...ys);
  const cols = Math.max(...xs) - c0 + 1;
  const rows = Math.max(...ys) - r0 + 1;
  const known = (id: string) => TOWN_ZONES.has(id) || !!ex?.zv.includes(id) || id === here;
  const disc = new Set(ex?.disc ?? []);
  const total = POIS.length;
  const got = POIS.filter((p) => disc.has(p.id)).length;
  const center = (id: string): [number, number] => {
    const z = WORLD_BY_ID[id];
    return [(z.at[0] - c0) * 100 + 50, (z.at[1] - r0) * 100 + 50];
  };
  const z = WORLD_BY_ID[sel] ?? WORLD_BY_ID[PLAZA];
  const zKnown = known(z.id);
  const pl = poisOf(z.id);
  const mine = pl.filter((p) => disc.has(p.id));
  const wild = WILD[z.id];
  const caves = Object.entries(WILD).filter(([id]) => id !== z.id && pl.some((p) => p.zone === id));
  const near = WORLD_LINKS.filter(([a, b]) => a === z.id || b === z.id).map(([a, b]) => (a === z.id ? b : a));
  const go = (id: string) => known(id) && stone && id !== here && onTravel(id);
  let goLabel: string;
  if (z.id === here) goLabel = "📍 Estás aquí";
  else if (!zKnown) goLabel = "Aún no la conoces";
  else if (!stone) goLabel = "Ve a una piedra de viaje";
  else goLabel = `🗿 Viajar a ${z.name}`;
  return (
    <div className="wm">
      <div className="wm-top">
        <span>
          📍 <b>{inside ?? (here ? WORLD_BY_ID[here]?.name : "—")}</b>
          {inside && here ? <small> ({WORLD_BY_ID[here]?.name})</small> : null}
        </span>
        <span className="wm-top__prog" title="Lugares con nombre que ya descubriste en todo el mundo">
          🗺️ {got}/{total}
          <i>
            <b style={{ width: `${Math.round((got / Math.max(1, total)) * 100)}%` }} />
          </i>
        </span>
        <span className={`wm-top__stone ${stone ? "is-on" : ""}`}>{stone ? "🗿 Junto a una piedra: puedes viajar" : "🗿 Para viajar, párate junto a una piedra de viaje"}</span>
      </div>
      {tmap && (
        <button type="button" className="wm-tmap" onClick={() => setSel(tmap.z)}>
          📜 Tu mapa del tesoro señala: <b>{tmap.hint}</b>
        </button>
      )}
      <div className="wm-body">
        <div className="wm-map" style={{ ["--ar" as string]: `${cols * 1.3} / ${rows}`, ["--arm" as string]: `${cols * 0.95} / ${rows}` }}>
          <svg className="wm-roads" viewBox={`0 0 ${cols * 100} ${rows * 100}`} preserveAspectRatio="none" aria-hidden>
            {WORLD_LINKS.map(([a, b]) => {
              const [x1, y1] = center(a);
              const [x2, y2] = center(b);
              const open = known(a) && known(b);
              return <line key={`${a}-${b}`} x1={x1} y1={y1} x2={x2} y2={y2} className={open ? "" : "is-fog"} />;
            })}
          </svg>
          {WORLD.map((w) => {
            const k = known(w.id);
            const zp = poisOf(w.id);
            const zm = zp.filter((p) => disc.has(p.id)).length;
            const [bg, bd] = WM_COLOR[w.id] ?? ["#c8b898", "#988868"];
            const ww = WILD[w.id];
            return (
              <button
                key={w.id}
                type="button"
                className={`wm-cell ${k ? "" : "is-fog"} ${w.id === here ? "is-here" : ""} ${w.id === sel ? "is-sel" : ""} ${zp.length && zm === zp.length ? "is-done" : ""} ${k && stone && w.id !== here ? "can-go" : ""}`}
                style={{ left: `${((w.at[0] - c0) / cols) * 100}%`, top: `${((w.at[1] - r0) / rows) * 100}%`, width: `${100 / cols}%`, height: `${100 / rows}%`, ["--bg" as string]: bg, ["--bd" as string]: bd }}
                onClick={() => (play("click"), setSel(w.id))}
                onDoubleClick={() => go(w.id)}
                title={k ? `${w.name}${ww ? ` · monstruos de nivel ${ww.lv[0]} a ${ww.lv[1]}` : ""}` : "Sin explorar"}
              >
                <span className="wm-cell__in">
                  <span className="wm-cell__emo">{k ? w.emoji : "❓"}</span>
                  <b>{k ? w.name : "¿?"}</b>
                  {k && zp.length ? (
                    <small className="wm-cell__n">
                      {zm}/{zp.length}
                    </small>
                  ) : null}
                  {k && ww ? <small className="wm-cell__lv">Nv {ww.lv[0]}+</small> : null}
                  {w.id === here && <i className="wm-cell__pin">📍</i>}
                  {tmap?.z === w.id && <i className="wm-cell__x">✖️</i>}
                </span>
              </button>
            );
          })}
        </div>
        <aside className="wm-info">
          <div className="wm-info__head" style={{ ["--bg" as string]: zKnown ? WM_COLOR[z.id]?.[0] ?? "#c8b898" : "#5a5462" }}>
            <span className="wm-info__emo">{zKnown ? z.emoji : "❓"}</span>
            <span>
              <b>{zKnown ? z.name : "Zona sin explorar"}</b>
              <small>{zKnown ? (wild ? `⚔️ Monstruos de nivel ${wild.lv[0]} a ${wild.lv[1]}` : "🕊️ Zona tranquila") : "Llega caminando para descubrirla"}</small>
            </span>
          </div>
          {zKnown && <p className="wm-info__desc">{z.desc}</p>}
          {zKnown && pl.length > 0 && (
            <div className="wm-info__places">
              <div className="wm-info__ph">
                <b>Lugares</b>
                <span>
                  {mine.length} de {pl.length}
                </span>
              </div>
              <i className="wm-info__bar">
                <b style={{ width: `${Math.round((mine.length / pl.length) * 100)}%` }} />
              </i>
              <ul>
                {pl.map((p) => (
                  <li key={p.id} className={disc.has(p.id) ? "" : "is-unk"} title={disc.has(p.id) ? p.desc : "Todavía no lo encuentras"}>
                    <span>{disc.has(p.id) ? POI_KIND[p.kind].emoji : p.kind === "secreto" || p.kind === "tesoro" ? "🗝️" : "❓"}</span>
                    {disc.has(p.id) ? p.name : p.kind === "secreto" ? "Un secreto escondido" : p.kind === "tesoro" ? "Un tesoro en una cueva" : p.kind === "cueva" ? "Una cueva" : p.kind === "vista" ? "Un mirador" : "Un lugar por descubrir"}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {zKnown && pl.length === 0 && (
            <ul className="wm-info__plain">
              {z.inside.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
          {zKnown && caves.length > 0 && <p className="wm-info__note">⛏️ Cueva aquí: {caves.map(([, w]) => `${w.name} (Nv ${w.lv[0]}–${w.lv[1]})`).join(", ")}</p>}
          {tmap?.z === z.id && <p className="wm-info__note is-red">✖️ Tu tesoro: {tmap.hint}</p>}
          <p className="wm-info__note">
            🧭 Conecta con:{" "}
            {near.map((n, i) => (
              <span key={n}>
                {i ? ", " : ""}
                <button type="button" className="wd-link" onClick={() => setSel(n)}>
                  {known(n) ? WORLD_BY_ID[n]?.name : "¿?"}
                </button>
              </span>
            ))}
          </p>
          <button type="button" className="wm-go" disabled={z.id === here || !zKnown || !stone} onClick={() => go(z.id)}>
            {goLabel}
          </button>
        </aside>
      </div>
      {/* Tus lugares: viajar directo a tu habitación, tu granja o frente a tu casa */}
      <div className="wm-mine">
        <b>Tus lugares</b>
        {(
          [
            ["~casa", "🛏️", "Habitación", s.room?.owner === me],
            ["~granja", "🌾", "Granja", s.room?.owner === farmId(me)],
            ["~calle", "🏘️", "Tu calle", false],
          ] as Array<[string, string, string, boolean]>
        ).map(([to, icon, label, isHere]) => (
          <button key={to} type="button" className="wm-mine__go" disabled={!stone || isHere} onClick={() => onTravel(to)}>
            <span aria-hidden>{icon}</span> {label}
          </button>
        ))}
      </div>
    </div>
  );
}


/** Pisos para pintar el terreno de las zonas (los de la tienda, los del mundo y los de los biomas) */
const TERRAIN: string[] = (() => {
  const all = Object.values(ITEM_BY_ID)
    .filter((i) => i.kind === "floor")
    .map((i) => i.id);
  const world = ["floor_grass", "floor_meadow", "floor_wild", "floor_moss", "floor_path", "floor_cobble", "floor_flagstone", "floor_sand", "floor_dunes", "floor_snow", "floor_soil", "floor_plot", "floor_dock", "floor_water", "floor_pond", "floor_ruins", "floor_jungle", "floor_swamp", "floor_myco", "floor_crys", "floor_abyss", "floor_ice", "floor_lava", "floor_cave"];
  return [...world, ...all.filter((id) => !world.includes(id))];
})();

type ZoneBrush = {
  mode: "paint" | "fill" | "erase" | "up" | "down" | "level" | "stairs" | "unstairs";
  floor: string;
  tint?: string;
  size: number;
  /** Relieve: a qué nivel se empareja; estilo, largo, ancho y dirección de la escalera (−1: sola) */
  level?: number;
  style?: string;
  long?: boolean;
  wide?: number;
  dir?: number;
};
const RELIEF_MODES = new Set<ZoneBrush["mode"]>(["up", "down", "level", "stairs", "unstairs"]);
/** Flechas en pantalla de cada dirección de escalera (0: −x ↖, 1: −y ↗, 2: +x ↘, 3: +y ↙) */
const STAIR_ARROWS = ["↖", "↗", "↘", "↙"];

/** Hacia dónde sube sola una escalera puesta en (x, y): hacia lo que esté justo un nivel arriba */
function autoStairDir(room: Room, x: number, y: number, long: boolean): number {
  const h = (a: number, b: number) => room.heights?.[`${a},${b}`] ?? 0;
  const n = long ? 2 : 1;
  const here = h(x, y);
  // Prefiere hacia atrás (la escalera se ve de frente)
  for (const d of [0, 1, 2, 3]) {
    const [dx, dy] = RAMP_DIRS[d];
    if (h(x + dx * n, y + dy * n) === here + 1 && (!long || h(x + dx, y + dy) === here)) return d;
  }
  for (const d of [0, 1, 2, 3]) {
    const [dx, dy] = RAMP_DIRS[d];
    if (h(x + dx * n, y + dy * n) > here) return d;
  }
  return -1;
}

/** Casillas pegadas que se ven igual (para la cubeta del terreno) */
function floodTiles(room: Room, x0: number, y0: number, max: number): Array<[number, number]> {
  const [RW, RD] = roomSize(room);
  const val = (x: number, y: number) => room.tiles?.[`${x},${y}`] ?? room.floor;
  const same = val(x0, y0);
  const seen = new Set<string>();
  const out: Array<[number, number]> = [];
  const st: Array<[number, number]> = [[x0, y0]];
  while (st.length && out.length < max) {
    const [x, y] = st.pop()!;
    const k = `${x},${y}`;
    if (seen.has(k) || x < 0 || y < 0 || x >= RW || y >= RD || val(x, y) !== same) continue;
    seen.add(k);
    out.push([x, y]);
    st.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return out;
}

/** Administradores: pinceles para el terreno de la zona (igual que en los cuartos) */
function TerrainBar({ brush, look, onBrush }: { brush: ZoneBrush; look: Look; onBrush: (b: ZoneBrush | undefined) => void }) {
  const cur = brush;
  const set = (p: Partial<ZoneBrush>) => onBrush({ ...cur, ...p });
  const def = ITEM_BY_ID[cur.floor] as { tint?: string; name?: string } | undefined;
  const relief = RELIEF_MODES.has(cur.mode);
  const style = STAIR_STYLES.find((q) => q.id === (cur.style ?? "piedra")) ?? STAIR_STYLES[0];
  return (
    <FloatWin
      id="terrain"
      icon="🖌️"
      title={relief ? "Relieve: montes y escaleras" : "Pintar el piso"}
      className="wd-terrain"
      min={{ w: 280, h: 200 }}
      def={(vw, vh) => {
        const w = Math.min(380, vw - 24);
        return { x: vw - w - 12, y: 250, w, h: Math.min(500, vh - 300) };
      }}
      onClose={() => onBrush(undefined)}
    >
      <div className="wd-terrain__pal">
        <div className="wd-terrain__row wd-terrain__tabs">
          <button type="button" className={`sh-chip ${!relief ? "is-on" : ""}`} onClick={() => set({ mode: "paint" })}>
            🎨 Piso
          </button>
          <button type="button" className={`sh-chip ${relief ? "is-on" : ""}`} onClick={() => set({ mode: "up" })}>
            ⛰️ Relieve
          </button>
        </div>
        {!relief ? (
          <>
            <div className="wd-terrain__row">
              {(
                [
                  ["paint", "🖌️ Pincel"],
                  ["fill", "🪣 Cubeta"],
                  ["erase", "🧽 Borrar"],
                ] as Array<[ZoneBrush["mode"], string]>
              ).map(([id, txt]) => (
                <button key={id} type="button" className={`sh-chip ${cur.mode === id ? "is-on" : ""}`} onClick={() => set({ mode: id })}>
                  {txt}
                </button>
              ))}
            </div>
            {cur.mode !== "fill" && (
              <div className="wd-terrain__row">
                <span className="ht-label">Tamaño</span>
                {[1, 2, 3, 5].map((n) => (
                  <button key={n} type="button" className={`sh-chip ${cur.size === n ? "is-on" : ""}`} onClick={() => set({ size: n })}>
                    {n === 1 ? "1 casilla" : `${n}×${n}`}
                  </button>
                ))}
              </div>
            )}
            {cur.mode !== "erase" && (
              <>
                <div className="wd-terrain__tiles">
                  {TERRAIN.map((id) => (
                    <button key={id} type="button" className={`wd-terrain__opt ${cur.floor === id ? "is-on" : ""}`} title={ITEM_BY_ID[id]?.name ?? id} onClick={() => set({ floor: id, tint: undefined })}>
                      <Thumb id={id} look={look} size={44} tint={cur.floor === id ? cur.tint : undefined} />
                    </button>
                  ))}
                </div>
                {def?.tint && <TintRow value={cur.tint} base={def.tint} onPick={(hex) => set({ tint: hex ?? undefined })} />}
              </>
            )}
            <small>
              {cur.mode === "fill"
                ? "Toca una casilla: se pintan todas las que estén pegadas y se vean igual."
                : cur.mode === "erase"
                  ? "Toca o arrastra: la casilla regresa al terreno de fábrica de la zona."
                  : "Toca para pintar casilla por casilla, o arrastra para pintar seguido."}{" "}
              El agua y la lava no se pueden pisar.
            </small>
          </>
        ) : (
          <>
            <div className="wd-terrain__row">
              {(
                [
                  ["up", "⛰️ Subir"],
                  ["down", "⬇️ Bajar"],
                  ["level", "📏 Nivelar"],
                  ["stairs", "🪜 Escalera"],
                  ["unstairs", "✖️ Quitar escalera"],
                ] as Array<[ZoneBrush["mode"], string]>
              ).map(([id, txt]) => (
                <button key={id} type="button" className={`sh-chip ${cur.mode === id ? "is-on" : ""}`} onClick={() => set({ mode: id })}>
                  {txt}
                </button>
              ))}
            </div>
            {cur.mode === "level" && (
              <div className="wd-terrain__row">
                <span className="ht-label">Nivel</span>
                {Array.from({ length: MAX_LEVEL + 1 }, (_, n) => (
                  <button key={n} type="button" className={`sh-chip ${(cur.level ?? 0) === n ? "is-on" : ""}`} onClick={() => set({ level: n })}>
                    {n === 0 ? "Suelo" : `Nivel ${n}`}
                  </button>
                ))}
              </div>
            )}
            {cur.mode !== "stairs" && (
              <div className="wd-terrain__row">
                <span className="ht-label">Tamaño</span>
                {[1, 2, 3, 5].map((n) => (
                  <button key={n} type="button" className={`sh-chip ${cur.size === n ? "is-on" : ""}`} onClick={() => set({ size: n })}>
                    {n === 1 ? "1 casilla" : `${n}×${n}`}
                  </button>
                ))}
              </div>
            )}
            {cur.mode === "stairs" && (
              <>
                <div className="wd-terrain__tiles">
                  {STAIR_STYLES.map((q) => (
                    <button key={q.id} type="button" className={`wd-terrain__opt wd-terrain__stair ${style.id === q.id ? "is-on" : ""}`} title={q.name} onClick={() => set({ style: q.id })}>
                      <img src={artUrl(`ramp_${q.id}_0`)} alt={q.name} />
                    </button>
                  ))}
                </div>
                <div className="wd-terrain__row">
                  <b className="wd-terrain__name">{style.name}</b>
                </div>
                <div className="wd-terrain__row">
                  <span className="ht-label">Largo</span>
                  <button type="button" className={`sh-chip ${!cur.long || !style.long ? "is-on" : ""}`} onClick={() => set({ long: false })}>
                    Corta (1)
                  </button>
                  <button type="button" disabled={!style.long} className={`sh-chip ${cur.long && style.long ? "is-on" : ""}`} onClick={() => set({ long: true })}>
                    Larga (2)
                  </button>
                </div>
                <div className="wd-terrain__row">
                  <span className="ht-label">Ancho</span>
                  {[1, 2, 3].map((n) => (
                    <button key={n} type="button" className={`sh-chip ${(cur.wide ?? 1) === n ? "is-on" : ""}`} onClick={() => set({ wide: n })}>
                      {n}
                    </button>
                  ))}
                </div>
                <div className="wd-terrain__row">
                  <span className="ht-label">Sube hacia</span>
                  <button type="button" className={`sh-chip ${(cur.dir ?? -1) < 0 ? "is-on" : ""}`} onClick={() => set({ dir: -1 })}>
                    Sola
                  </button>
                  {STAIR_ARROWS.map((a, d) => (
                    <button key={d} type="button" className={`sh-chip ${cur.dir === d ? "is-on" : ""}`} onClick={() => set({ dir: d })}>
                      {a}
                    </button>
                  ))}
                </div>
              </>
            )}
            <small>
              {cur.mode === "up"
                ? "Toca o arrastra: sube el terreno un nivel (hasta 3). Las orillas salen como acantilado."
                : cur.mode === "down"
                  ? "Toca o arrastra: baja el terreno un nivel."
                  : cur.mode === "level"
                    ? "Arrastra: todo queda al nivel que elegiste (para aplanar o hacer mesetas parejas)."
                    : cur.mode === "stairs"
                      ? "Toca la casilla de abajo, pegada al acantilado: la escalera sube hacia lo alto. La larga usa dos casillas y es más tendida; con ancho 2 o 3 se unen en una sola."
                      : "Toca una escalera para quitarla."}{" "}
              A los acantilados solo se sube por escaleras. La entrada y las salidas se quedan abajo.
            </small>
          </>
        )}
      </div>
    </FloatWin>
  );
}


/** Las misiones del día: avance, premio y cobrar (con la Capitana Ilse) */
const BIOME_NAME: Record<string, string> = { tierra: "las galerías de tierra", hielo: "las cuevas de hielo", lava: "los pisos de lava", desierto: "el desierto", jungla: "la jungla", pantano: "el pantano", hongos: "el bosque de hongos", cristal: "las cuevas de cristal", abismo: "el abismo", ruinas: "las ruinas" };
function QuestPanel({ q, near, onClaim, wboss }: { q: QuestView | null; near: boolean; onClaim: (id: string) => void; wboss?: { name: string; title: string; biome: string; done: boolean } }) {
  if (!q) return <p className="wd-note">Cargando misiones…</p>;
  const done = q.list.filter((x) => x.claimed).length;
  const row = (x: QuestRow) => {
    const pct = Math.min(100, Math.round((Math.min(x.n, x.goal) / x.goal) * 100));
    const ready = x.n >= x.goal && !x.claimed;
    return (
      <div key={x.id} className={`qs-row ${x.claimed ? "is-claimed" : ready ? "is-done" : ""}`}>
        <span className="qs-row__icon">{x.icon}</span>
        <div className="qs-row__body">
          <b>{x.title}</b>
          <small>{x.desc}</small>
          <div className="qs-row__bar">
            <i style={{ width: `${pct}%` }} />
            <em>
              {Math.min(x.n, x.goal)}/{x.goal}
            </em>
          </div>
        </div>
        {x.claimed ? (
          <span className="qs-row__paid">Cobrada</span>
        ) : (
          <button type="button" className="qs-row__claim" disabled={!ready || !near} onClick={() => onClaim(x.id)} title={!near ? "Ve con la Capitana Ilse (junto a la fuente de Zedria)" : ""}>
            Cobrar {x.pay.toLocaleString("es-MX")}
          </button>
        )}
      </div>
    );
  };
  const wk = q.week;
  return (
    <div className="qs-panel">
      <p className="qs-panel__intro">
        «Tres encargos al día, aventurero. Termínalos donde quieras y vuelve conmigo a cobrar.» — <b>Capitana Ilse</b>
      </p>
      <div className="qs-streak" title="Días seguidos cobrando las tres diarias. El premio extra crece hasta el día 7, y cada 7 días te llevas una gema.">
        <span className="qs-streak__n">🔥 {q.streak ?? 0}</span>
        <span>
          <b>Racha de {q.streak ?? 0} día{q.streak === 1 ? "" : "s"}</b>
          <small>
            Récord: {q.best ?? 0} · cada 7 días seguidos, una gema de premio
          </small>
        </span>
        <span className="qs-streak__days">
          {Array.from({ length: 7 }, (_, i) => (
            <i key={i} className={i < (q.streak ?? 0) % 7 || ((q.streak ?? 0) > 0 && (q.streak ?? 0) % 7 === 0) ? "is-on" : ""} />
          ))}
        </span>
      </div>
      {wboss && (
        <div className={`qs-wboss ${wboss.done ? "is-done" : ""}`}>
          <span className="qs-row__icon">👑</span>
          <span>
            <b>Jefe de la semana: {wboss.name}</b>
            <small>
              {wboss.done ? "✔ Ya lo venciste esta semana. Vuelve el lunes por otro." : `«${wboss.title}». Búscalo en la arena (pisos 5, 15, 25…) cuando toque ${BIOME_NAME[wboss.biome] ?? "su bioma"}. Vencerlo da un cofre con equipo de rareza alta y Rupias extra.`}
            </small>
          </span>
        </div>
      )}
      <h4 className="qs-h">Diarias</h4>
      {q.list.map(row)}
      <p className="qs-panel__bonus">
        {q.bonus ? "✔ Ya cobraste el premio extra de hoy." : `Cobra las tres y te llevas ${q.bonusPay.toLocaleString("es-MX")} extra (${done}/3).`}
        {!near && " Para cobrar, ve con la Capitana Ilse, junto a la fuente de Zedria."} Las misiones cambian cada día.
      </p>
      {wk && (
        <>
          <h4 className="qs-h">
            Semanales <small>· quedan {wk.left} día{wk.left === 1 ? "" : "s"}</small>
          </h4>
          {wk.list.map(row)}
          <p className="qs-panel__bonus">
            {wk.bonus ? "✔ Ya cobraste el premio de la semana." : `Cobra las tres de la semana: ${wk.bonusPay.toLocaleString("es-MX")} extra y una pieza de equipo con buena rareza (${wk.list.filter((x) => x.claimed).length}/3).`}
          </p>
        </>
      )}
    </div>
  );
}


/** Color de cada piso en el minimapa */
function miniColor(id: string | undefined, base: string): string {
  const t = id ?? base;
  if (/water|pond|pit/.test(t)) return "#3a78c0";
  if (/lava|magma/.test(t)) return "#d0582a";
  if (/dock/.test(t)) return "#8a5a35";
  if (/sand|dunes/.test(t)) return "#d8c088";
  if (/path/.test(t)) return "#c09a62";
  if (/cobble|flagstone|ruins|slate/.test(t)) return "#9a948a";
  if (/soil|plot/.test(t)) return "#7a5a3a";
  if (/moss|jungle/.test(t)) return "#4a7a42";
  if (/meadow/.test(t)) return "#78a858";
  if (/wild|swamp/.test(t)) return "#6a8a4a";
  if (/snow|ice/.test(t)) return "#e0ecf4";
  return "#5a9a4a";
}
const MINI_TREE = /^(tree|pine|bush|hedge|dc_tree|dc_pine|dc_cherry|dc_appletree|dc_bush|ft_|mn_fern|mn_shroom)/;

/** Minimapa de la zona: terreno, edificios, salidas y la gente (clic para ir) */
function Minimap({
  room,
  avatars,
  me,
  onGo,
  fog,
  pois,
  tmap,
}: {
  room: Room;
  avatars: State["avatars"];
  me: string;
  onGo: (x: number, y: number) => void;
  /** Tierras salvajes: niebla de lo que no se ha recorrido («all»: un mirador ya la quitó) */
  fog: { all: boolean } | null;
  /** Lugares ya descubiertos de este cuarto */
  pois: Poi[];
  /** Mapa del tesoro de este cuarto (círculo) */
  tmap: { cx: number; cy: number; r: number } | null;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [RW, RD] = roomSize(room);
  const SIZE = 176;
  const u = SIZE / (RW + RD);
  const H = Math.ceil(((RW + RD) * u) / 2) + 2;
  const ox = RD * u;
  const diamond = (g: CanvasRenderingContext2D, x: number, y: number, k = 1) => {
    const sx = (x - y) * u + ox;
    const sy = ((x + y) * u) / 2;
    const h = (u * k) / 2;
    g.beginPath();
    g.moveTo(sx, sy + (1 - k) * u * 0.5);
    g.lineTo(sx + u * k, sy + u * 0.5);
    g.lineTo(sx, sy + u * 0.5 + h * 1);
    g.lineTo(sx - u * k, sy + u * 0.5);
    g.closePath();
  };
  // El terreno se dibuja una vez por cuarto (y cuando cambia)
  const terrain = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = SIZE;
    c.height = H;
    const g = c.getContext("2d")!;
    const cell = (x: number, y: number, col: string, k = 1) => {
      g.fillStyle = col;
      diamond(g, x, y, k);
      g.fill();
    };
    for (let y = 0; y < RD; y++) for (let x = 0; x < RW; x++) cell(x, y, miniColor(room.tiles?.[`${x},${y}`], room.floor));
    for (const it of room.items) {
      const def = furniDef(it.id);
      if (!def || def.rug) continue;
      const [w, d] = rotSize(def, it.r);
      const col = it.id.startsWith("wd_") ? "#6a3a2a" : MINI_TREE.test(it.id) ? "#2a5a2a" : "#7a7068";
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) cell(it.x + i, it.y + j, col, MINI_TREE.test(it.id) ? 0.8 : 1);
    }
    for (const e of room.exits ?? []) for (let i = 0; i < (e.w ?? 1); i++) for (let j = 0; j < (e.d ?? 1); j++) cell(e.x + i, e.y + j, "#ffd84a");
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, RW, RD, u, H, ox]);
  // Niebla: una capa oscura a la que se le «borra» lo que ya se vio
  const fogOn = !!fog;
  const fogAll = !!fog?.all;
  const fogCv = useMemo(() => {
    if (!fogOn) return null;
    if (fogAll) fogRevealAll(me, room.owner, RW, RD);
    const c = document.createElement("canvas");
    c.width = SIZE;
    c.height = H;
    const g = c.getContext("2d")!;
    g.fillStyle = "#16121e";
    g.fillRect(0, 0, SIZE, H);
    g.globalCompositeOperation = "destination-out";
    const seen = fogSeen(me, room.owner, RW, RD);
    for (let i = 0; i < seen.length; i++) {
      if (!seen[i]) continue;
      diamond(g, i % RW, Math.floor(i / RW), 1.15);
      g.fill();
    }
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fogOn, fogAll, room.owner, RW, RD, me, H]);
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (t - last < 200) return;
      last = t;
      const c = ref.current;
      if (!c) return;
      const g = c.getContext("2d")!;
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(terrain, 0, 0);
      const now = performance.now();
      // Lo que tienes alrededor se destapa
      const mine = avatars[me];
      if (fogCv && mine) {
        const p = avPos(mine, now);
        const fresh = fogReveal(me, room.owner, RW, RD, p.x, p.y, 7);
        if (fresh.length) {
          const fg = fogCv.getContext("2d")!;
          fg.globalCompositeOperation = "destination-out";
          for (const i of fresh) {
            diamond(fg, i % RW, Math.floor(i / RW), 1.15);
            fg.fill();
          }
        }
      }
      if (fogCv) {
        g.globalAlpha = 0.92;
        g.drawImage(fogCv, 0, 0);
        g.globalAlpha = 1;
      }
      // Lugares descubiertos
      for (const p of pois) {
        const sx = Math.round((p.x - p.y) * u + ox);
        const sy = Math.round(((p.x + p.y) * u) / 2 + u / 2);
        g.fillStyle = "#1a1420";
        g.fillRect(sx - 3, sy - 3, 6, 6);
        g.fillStyle = p.kind === "cueva" ? "#c87ae0" : p.kind === "vista" ? "#8ac8ff" : p.kind === "lugar" ? "#ffd84a" : "#7ae07a";
        g.fillRect(sx - 2, sy - 2, 4, 4);
      }
      // Mapa del tesoro: círculo rojo con una X
      if (tmap) {
        const sx = (tmap.cx - tmap.cy) * u + ox;
        const sy = ((tmap.cx + tmap.cy) * u) / 2 + u / 2;
        const blink = Math.floor(now / 500) % 2 === 0;
        g.strokeStyle = blink ? "#e8503a" : "#ff8a6a";
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(sx, sy, tmap.r * u * 1.4, tmap.r * u * 0.7, 0, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = "#e8503a";
        g.fillRect(Math.round(sx) - 3, Math.round(sy) - 1, 7, 2);
        g.fillRect(Math.round(sx) - 1, Math.round(sy) - 3, 2, 7);
      }
      for (const a of Object.values(avatars)) {
        const p = avPos(a, now);
        const sx = (p.x - p.y) * u + ox;
        const sy = ((p.x + p.y) * u) / 2 + u / 2;
        const isMe = a.login === me;
        g.fillStyle = "#1a1420";
        g.fillRect(Math.round(sx) - (isMe ? 3 : 2), Math.round(sy) - (isMe ? 3 : 2), isMe ? 6 : 4, isMe ? 6 : 4);
        g.fillStyle = isMe ? "#ffffff" : "#8ac8ff";
        g.fillRect(Math.round(sx) - (isMe ? 2 : 1), Math.round(sy) - (isMe ? 2 : 1), isMe ? 4 : 2, isMe ? 4 : 2);
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terrain, fogCv, avatars, me, u, ox, pois, tmap]);
  return (
    <canvas
      ref={ref}
      className="wd-mini"
      width={SIZE}
      height={H}
      title={tmap ? "Minimapa: el círculo rojo es donde está enterrado el tesoro. Clic para caminar ahí" : "Minimapa: clic para caminar ahí"}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const px = ((e.clientX - r.left) / r.width) * SIZE;
        const py = ((e.clientY - r.top) / r.height) * H;
        const a = (px - ox) / u;
        const b = (2 * py) / u - 1;
        const x = Math.round((a + b) / 2);
        const y = Math.round((b - a) / 2);
        if (x >= 0 && y >= 0 && x < RW && y < RD) onGo(x, y);
      }}
    />
  );
}


/** Ícono de pantalla completa en pixel art (esquinas hacia afuera o hacia adentro) */
function FullIcon({ on }: { on: boolean }) {
  const c = "currentColor";
  // Esquinas de 3×3 en una cuadrícula de 12
  const out = [
    [0, 0, 4, 1], [0, 0, 1, 4], [8, 0, 4, 1], [11, 0, 1, 4], [0, 11, 4, 1], [0, 8, 1, 4], [8, 11, 4, 1], [11, 8, 1, 4],
  ];
  const inn = [
    [0, 3, 4, 1], [3, 0, 1, 4], [8, 3, 4, 1], [8, 0, 1, 4], [0, 8, 4, 1], [3, 8, 1, 4], [8, 8, 4, 1], [8, 8, 1, 4],
  ];
  return (
    <svg width="18" height="18" viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true">
      {(on ? inn : out).map(([x, y, w, h], i) => (
        <rect key={i} x={x} y={y} width={w} height={h} fill={c} />
      ))}
    </svg>
  );
}
