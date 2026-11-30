// Granja (estilo Stardew Valley): la barra de herramientas, la semillería, el
// taller, la caja de envíos, la compra de terrenos y la libreta del granjero.
// Todo lo que vale dinero lo decide el servidor; aquí solo se dibuja y se
// manda lo que hace el jugador.

import { useEffect, useReducer, useRef, useState } from "react";
import { drawThumb, onSpritesLoaded } from "./render";
import {
  CROPS,
  CROP_BY_ID,
  FERTS,
  LEVEL_XP,
  MAX_LEVEL,
  MAX_PLOTS,
  PLOT_PRICES,
  BUILDS,
  BUILD_BY_ID,
  BUILD_GROUPS,
  type BuildGroup,
  QUALITIES,
  SEASON_INFO,
  TOOLS,
  inSeason,
  qualityChances,
  sellPrice,
  type FertId,
  type Season,
  type ToolId,
} from "@/hotel/farming";
import {
  ANIMALS,
  ANIMAL_KINDS,
  BUNDLES,
  FESTS,
  FEST_PRIZES,
  HAY_PRICE,
  HOUSES,
  MACHINES,
  MATS,
  RECIPES,
  barnThing,
  festScore,
  machineOut,
  reqLabel,
  reqMatches,
  thingOf,
  type AnimalKind,
  type Mat,
} from "@/hotel/farm-extra";
import { Shell, useBanner } from "./Casino";
import { play } from "./sounds";

const fmt = (n: number) => n.toLocaleString("es-MX");

export interface FarmStateMsg {
  now: number;
  day: number;
  season: Season;
  seasonDay: number;
  rain: boolean;
  rainTomorrow: boolean;
  cfg: { on: boolean; mult: number };
  online: boolean;
  owed?: number;
  plots: number;
  tools: Record<ToolId, number>;
  seeds: Record<string, number>;
  fert: Record<FertId, number>;
  /** Tiene invernadero (ahí todo crece solo) */
  greenhouse: boolean;
  /** Colmenas con miel lista */
  hivesReady: number;
  /** Cultivos sembrados ahora */
  crops: number;
  /** Lo que tiene (si compró construcción) */
  owned?: Record<string, number>;
  barn: Record<string, number>;
  barnMax: number;
  xp: number;
  level: number;
  harvested: number;
  earned: number;
  dex: Record<string, number>;
  news: Array<{ at: number; text: string }>;
  did?: { text: string; kind: string };
  sold?: { n: number; total: number; text: string; later?: boolean };
  bought?: { item: string; text: string };
  /** Lo que pasó mientras no estaba (al llegar) */
  fresh?: string[];
  /** Cuándo llegó (para saber que es nuevo) */
  at: number;
  mat: Record<Mat, number>;
  hay: number;
  /** ¿Hoy los animales comen pasto solos? */
  graze: boolean;
  animals: Array<{ id: number; kind: AnimalKind; name: string; h: number; ready: string | null; petted: boolean; home: number }>;
  houses: { coop: number[]; barn_a: number[] };
  pet: { kind: "perro" | "gato"; name: string; h: number; petted: boolean; bowl: boolean } | null;
  bundles: Record<string, number[]>;
  bundlesDone: string[];
  fest: {
    today: boolean;
    season: Season;
    top: Array<{ name: string; item: string; score: number }>;
    mine: { item: string; score: number } | null;
    count: number;
    last: { season: Season; top: Array<{ name: string; item: string; score: number }> } | null;
  };
}

export type FarmPanelId = "seeds" | "shed" | "ship" | "plot" | "book" | "animals" | "bundles" | "fest" | "visit";
export type FarmTool = "walk" | "auto" | "hoe" | "plant" | "water" | "fert" | "harvest" | "dig";
export const FARM_TOOLS: Array<{ id: FarmTool; icon: string; label: string; tip: string }> = [
  { id: "walk", icon: "🚶", label: "Libre", tip: "Caminas libremente y al tocar un cultivo te dice cuánto le falta (no labra ni siembra)" },
  { id: "auto", icon: "✋", label: "Auto", tip: "Hace lo que toca: labra, siembra la semilla elegida, riega o cosecha" },
  { id: "hoe", icon: "⛏️", label: "Labrar", tip: "Prepara la tierra para sembrar" },
  { id: "plant", icon: "🌱", label: "Sembrar", tip: "Siembra la semilla elegida" },
  { id: "water", icon: "💧", label: "Regar", tip: "Lo regado crece al empezar el día siguiente" },
  { id: "fert", icon: "🧪", label: "Abonar", tip: "El abono va antes de sembrar o recién sembrado" },
  { id: "harvest", icon: "🌾", label: "Cosechar", tip: "Lo que brilla ya está listo" },
  { id: "dig", icon: "🧹", label: "Quitar", tip: "Quita una planta (se pierde) o deja la tierra labrada como pasto otra vez" },
];
/** Qué herramienta mejora el área de cada acción */
export const TOOL_LEVEL: Record<FarmTool, ToolId | null> = { walk: null, auto: null, hoe: "hoe", plant: "hoe", water: "can", fert: "hoe", harvest: "sickle", dig: "hoe" };

const barnCount = (s: FarmStateMsg) => Object.values(s.barn).reduce((a, b) => a + b, 0);
const priceWithMult = (n: number, s: FarmStateMsg) => Math.max(1, Math.round((n * s.cfg.mult) / 100));
const Stars = ({ q }: { q: number }) => (q ? <span className="fs-stars" style={{ color: ["", "#b8c4cf", "#e7b766", "#b39ce8"][q] }}>{QUALITIES[q].star}</span> : null);

// ════════════════════ interfaz de la granja (estilo MMO) ════════════════════
//
// Tres piezas fijas, como en la mina:
//  · panel de estado arriba a la izquierda (estación, nivel, terrenos, granero, avisos)
//  · barra de herramientas abajo al centro (teclas 1-8) con las semillas/abonos arriba
//  · columna de edificios a la derecha (semillería, taller, envíos…) con avisos

/** Cuánta experiencia va del nivel actual al siguiente (0-1) */
function levelProgress(xp: number, level: number): { pct: number; left: number | null } {
  if (level >= MAX_LEVEL) return { pct: 1, left: null };
  const a = LEVEL_XP[level - 1] ?? 0;
  const b = LEVEL_XP[level] ?? a + 1;
  return { pct: Math.max(0, Math.min(1, (xp - a) / Math.max(1, b - a))), left: Math.max(0, b - xp) };
}

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI"];

export function FarmBar({
  s,
  inGreenhouse,
  onExit,
  tool,
  setTool,
  seed,
  setSeed,
  fert,
  setFert,
  onOpen,
}: {
  s: FarmStateMsg | null;
  inGreenhouse: boolean;
  onExit: () => void;
  tool: FarmTool;
  setTool: (t: FarmTool) => void;
  seed: string;
  setSeed: (id: string) => void;
  fert: FertId | null;
  setFert: (id: FertId) => void;
  onOpen: (p: FarmPanelId) => void;
}) {
  const seeds = s ? Object.entries(s.seeds).filter(([, n]) => n > 0) : [];
  const ferts = s ? FERTS.filter((f) => (s.fert[f.id] ?? 0) > 0) : [];
  const showSeeds = tool === "auto" || tool === "plant";
  const stored = s ? barnCount(s) : 0;
  const ready = s?.animals?.filter((a) => a.ready).length ?? 0;
  const cur = FARM_TOOLS.find((t) => t.id === tool) ?? FARM_TOOLS[0];
  const lv = s ? levelProgress(s.xp, s.level) : null;
  const seedDef = CROP_BY_ID[seed];
  // En celular el estado y los edificios van guardados: se abren con su botón
  const [info, setInfo] = useState(false);
  const [menu, setMenu] = useState(false);
  const dockBadge = (ready > 0 ? 1 : 0) + (stored > 0 ? 1 : 0);
  const pick = (t: FarmTool) => {
    if (t === tool) return;
    play("click");
    setTool(t);
  };
  type Dock = { id: string; icon: string; label: string; badge?: string; hot?: boolean; onClick: () => void };
  const dock: Dock[] = [
    ...(inGreenhouse ? [{ id: "exit", icon: "🚪", label: "Salir a la granja", hot: true, onClick: onExit }] : []),
    { id: "seeds", icon: "🛒", label: "Semillería", onClick: () => onOpen("seeds") },
    { id: "shed", icon: "🔨", label: "Taller", onClick: () => onOpen("shed") },
    { id: "ship", icon: "📦", label: "Envíos", badge: stored ? String(stored) : undefined, onClick: () => onOpen("ship") },
    { id: "animals", icon: "🐔", label: "Animales", badge: ready ? "!" : undefined, hot: ready > 0, onClick: () => onOpen("animals") },
    { id: "bundles", icon: "📜", label: "Colecciones", onClick: () => onOpen("bundles") },
    { id: "book", icon: "📖", label: "Tu granja", onClick: () => onOpen("book") },
    ...(inGreenhouse ? [] : [{ id: "visit", icon: "🧭", label: "Visitar granjas", onClick: () => onOpen("visit") }]),
  ];
  return (
    <>
      {/* ── estado ── */}
      <div className={`mn-hud fm2-hud ${info ? "is-open" : ""} ${s && !inGreenhouse && s.plots === 0 ? "is-new" : ""}`}>
        <button type="button" className="mn-hud__title fm2-hud__tog" onClick={() => (play("click"), setInfo((v) => !v))} aria-expanded={info} aria-label="Estado de la granja">
          <b>{inGreenhouse ? "🪴 Invernadero" : "🌾 Tu granja"}</b>
          <small>{s ? farmDayText(s) : "Cargando…"}</small>
          {s && <em className="fm2-hud__lv">Nv {s.level}</em>}
        </button>
        {s && lv && (
          <div className="fm2-lv" title={lv.left === null ? "Nivel máximo" : `Te faltan ${fmt(lv.left)} de experiencia para el nivel ${s.level + 1}`}>
            <span>Granjero nv {s.level}</span>
            <i className="fm2-lv__bar">
              <i style={{ width: `${Math.round(lv.pct * 100)}%` }} />
            </i>
          </div>
        )}
        {s && (
          <div className="fm2-chips">
            {!inGreenhouse && (
              <span title="Terrenos que tienes">
                🪧 {s.plots}/{MAX_PLOTS}
              </span>
            )}
            <span title="Lo que hay en tu granero" className={stored >= s.barnMax ? "is-warn" : ""}>
              📦 {stored}/{s.barnMax}
            </span>
            <span title="Cultivos sembrados">🌱 {s.crops}</span>
            {s.rainTomorrow && <span title="Mañana llueve: se riega solo">{s.season === "invierno" ? "🌨️" : "🌧️"} mañana</span>}
          </div>
        )}
        {s && (s.fest?.today || (!inGreenhouse && s.plots < MAX_PLOTS)) && (
          <div className="fm2-cta">
            {s.fest?.today && (
              <button type="button" className="cas-btn is-main" onClick={() => onOpen("fest")}>
                {FESTS[s.fest.season].emoji} ¡Hoy es el festival!
              </button>
            )}
            {!inGreenhouse && s.plots < MAX_PLOTS && (
              <button type="button" className={`cas-btn ${s.plots === 0 ? "is-main" : ""}`} onClick={() => onOpen("plot")}>
                🪧 {s.plots === 0 ? "Compra tu primer terreno" : `Comprar terreno ${s.plots + 1}`}
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── edificios ── */}
      {menu && <div className="fm2-dock__bg" onClick={() => setMenu(false)} />}
      <div className={`fm2-dock ${menu ? "is-open" : ""}`} role="toolbar" aria-label="Edificios de la granja">
        <button type="button" className={`mn-act fm2-dock__b fm2-dock__tog ${menu ? "is-on" : ""} ${ready > 0 ? "is-hot" : ""}`} aria-label="Menú de la granja" aria-expanded={menu} onClick={() => (play("click"), setMenu((v) => !v))}>
          <span aria-hidden>🛖</span>
          {dockBadge > 0 && !menu && <b className="mn-act__badge">!</b>}
        </button>
        {dock.map((d) => (
          <button
            key={d.id}
            type="button"
            className={`mn-act fm2-dock__b ${d.hot ? "is-hot" : ""}`}
            data-label={d.label}
            aria-label={d.label}
            title={d.label}
            onClick={() => (play("click"), setMenu(false), d.onClick())}
          >
            <span aria-hidden>{d.icon}</span>
            <small className="fm2-dock__l">{d.label}</small>
            {d.badge && <b className="mn-act__badge">{d.badge}</b>}
          </button>
        ))}
      </div>

      {/* ── herramientas ── */}
      <div className="fm2-hot">
        <div className="fm2-tip" aria-live="polite">
          <b>
            {cur.label}
            {showSeeds && seedDef && seeds.some(([id]) => id === seed) ? <span> · {seedDef.name}</span> : null}
            {tool === "fert" && fert && ferts.some((f) => f.id === fert) ? <span> · {FERTS.find((f) => f.id === fert)?.name}</span> : null}
          </b>
          <small>{cur.tip}</small>
        </div>
        {showSeeds && (
          <div className="fm2-pick" role="radiogroup" aria-label="Semilla">
            {seeds.length ? (
              seeds.map(([id, n]) => {
                const c = CROP_BY_ID[id];
                if (!c) return null;
                return (
                  <button key={id} type="button" role="radio" aria-checked={seed === id} className={`fm2-slot is-sm ${seed === id ? "is-on" : ""}`} onClick={() => (play("click"), setSeed(id))} title={`${c.name}: ${c.days} días${c.regrow ? `, luego cada ${c.regrow}` : ""}`}>
                    <span className="fm2-slot__i" aria-hidden>
                      {c.emoji}
                    </span>
                    <b className="fm2-slot__n">{n}</b>
                  </button>
                );
              })
            ) : (
              <button type="button" className="cas-btn fm2-pick__empty" onClick={() => onOpen("seeds")}>
                🛒 No tienes semillas · ir a la semillería
              </button>
            )}
          </div>
        )}
        {tool === "fert" && (
          <div className="fm2-pick" role="radiogroup" aria-label="Abono">
            {ferts.length ? (
              ferts.map((f) => (
                <button key={f.id} type="button" role="radio" aria-checked={fert === f.id} className={`fm2-slot is-sm ${fert === f.id ? "is-on" : ""}`} onClick={() => (play("click"), setFert(f.id))} title={`${f.name}: ${f.desc}`}>
                  <span className="fm2-slot__i" aria-hidden>
                    {f.emoji}
                  </span>
                  <b className="fm2-slot__n">{s?.fert[f.id] ?? 0}</b>
                </button>
              ))
            ) : (
              <button type="button" className="cas-btn fm2-pick__empty" onClick={() => onOpen("seeds")}>
                🛒 No tienes abono · ir a la semillería
              </button>
            )}
          </div>
        )}
        <div className="fm2-bar" role="toolbar" aria-label="Herramientas de la granja">
          {FARM_TOOLS.map((t, i) => {
            const tl = TOOL_LEVEL[t.id];
            const lvl = tl && s ? s.tools[tl] ?? 0 : 0;
            return (
              <button key={t.id} type="button" className={`fm2-slot ${tool === t.id ? "is-on" : ""}`} aria-pressed={tool === t.id} aria-label={t.label} title={`${t.label} (tecla ${i + 1}): ${t.tip}`} onClick={() => pick(t.id)}>
                <span className="fm2-slot__i" aria-hidden>
                  {t.icon}
                </span>
                <i className="fm2-slot__k">{i + 1}</i>
                {lvl > 0 && <em className="fm2-slot__lv">{ROMAN[lvl] ?? lvl}</em>}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

/** «Primavera · día 3 · 🌧️» */
export function farmDayText(s: FarmStateMsg | null): string {
  if (!s) return "";
  const se = SEASON_INFO[s.season];
  return `${se.icon} ${se.name} · día ${s.seasonDay}${s.rain ? (s.season === "invierno" ? " · 🌨️ nieve" : " · 🌧️ lluvia") : ""}${s.fest?.today ? ` · ${FESTS[s.season].emoji} festival` : ""}`;
}

/** Avisos de compra (un cartel en la ventana) */
function useBought(s: FarmStateMsg | null): ReturnType<typeof useBanner> {
  const [banner, showBanner] = useBanner();
  const last = useRef(s?.at ?? 0);
  useEffect(() => {
    if (!s || s.at <= last.current) return;
    last.current = s.at;
    if (s.bought) {
      play("gift");
      showBanner({ kind: "win", text: "¡Comprado!", sub: s.bought.text.replace(/^\S+ /, "") });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.at]);
  return [banner, showBanner];
}

/** Selector de cantidad (×1, ×10…) */
function Qty({ opts, n, set, label }: { opts: number[]; n: number; set: (k: number) => void; label?: (k: number) => string }) {
  return (
    <div className="fm-qty" role="group" aria-label="Cantidad">
      {opts.map((k) => (
        <button key={k} type="button" className={n === k ? "is-on" : ""} onClick={() => set(k)}>
          {label ? label(k) : `×${k}`}
        </button>
      ))}
    </div>
  );
}

// ════════════════════ semillería ════════════════════

export function SeedShopPanel({ s, cur, balance, buying, owned, send, onClose }: { s: FarmStateMsg | null; cur: string; balance: number | null; buying: string | null; owned?: Record<string, number>; send: (m: Record<string, unknown>) => void; onClose: () => void }) {
  const [tab, setTab] = useState<"seeds" | "more" | "build">("seeds");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [group, setGroup] = useState<BuildGroup>("deco");
  const [banner] = useBought(s);
  const buy = (item: string) => {
    play("click");
    send({ t: "fm-buy", item });
  };
  const season = s ? SEASON_INFO[s.season] : null;
  const list = s ? CROPS.filter((c) => inSeason(c, s.day, s.greenhouse)) : [];
  return (
    <Shell title="🛒 Semillería" sub={s ? `Saldo: ${balance === null ? "—" : fmt(balance)} ${cur}` : "Cargando…"} onClose={onClose} fixed banner={banner}>
      <div className="fs-tabs" role="tablist">
        {(
          [
            ["seeds", "🌱 Semillas"],
            ["more", "🧪 Abono y más"],
            ["build", "🏗️ Construir"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : ""} onClick={() => (play("click"), setTab(id))}>
            {label}
          </button>
        ))}
      </div>
      {s && tab === "seeds" && (
        <>
          <p className="fs-day fm-note">
            {season?.icon} Temporada de <b>{season?.name.toLowerCase()}</b> (día {s.seasonDay} de 7): cada temporada se venden otras semillas. Lo que ya sembraste no se seca al cambiar.
            {s.greenhouse ? " 🏡 Como tienes invernadero, aquí te venden semillas de todas las temporadas." : ""}
          </p>
          <div className="fs-shop">
            {list.map((c) => {
              const n = qty[c.id] ?? 10;
              const id = `seed:${c.id}:${n}`;
              const profit = sellPrice(c, 0) - c.seed;
              return (
                <div key={c.id} className="fs-item">
                  <div>
                    <b>
                      {c.emoji} {c.name} <small className="fm-own">tienes {s.seeds[c.id] ?? 0}</small>
                    </b>
                    <small>
                      {c.days} días{c.regrow ? ` · vuelve a dar cada ${c.regrow}` : ""} · se vende en {fmt(priceWithMult(sellPrice(c, 0), s))}
                    </small>
                    <small className="fs-next">{c.desc}{profit > 0 && !c.regrow ? ` Ganancia: ${fmt(priceWithMult(profit, s))} por planta.` : ""}</small>
                  </div>
                  <div className="fm-buyrow">
                    <Qty opts={[1, 10, 50, 121]} n={n} set={(k) => setQty({ ...qty, [c.id]: k })} />
                    <button type="button" className="cas-btn is-main" disabled={!s.online || buying !== null} onClick={() => buy(id)}>
                      {buying === id ? "Cobrando…" : fmt(c.seed * n)}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="cas-help">Tip: un terreno tiene 11×11 = 121 casillas. Los cultivos solo crecen los días que están regados (a mano, por la lluvia o con aspersores).</p>
        </>
      )}
      {s && tab === "more" && (
        <div className="fs-shop">
          {[
            { id: "hay", name: "Heno", emoji: "🌾", price: HAY_PRICE, have: s.hay ?? 0, desc: "Comida de tus animales en invierno y en días de lluvia (1 por animal al día)" },
            { id: "madera", name: MATS.madera.name, emoji: MATS.madera.emoji, price: MATS.madera.price, have: s.mat?.madera ?? 0, desc: "Para fabricar en el taller (también sale de las ramas)" },
            { id: "piedra", name: MATS.piedra.name, emoji: MATS.piedra.emoji, price: MATS.piedra.price, have: s.mat?.piedra ?? 0, desc: "Para fabricar en el taller (también sale de las piedras)" },
          ].map((m) => {
            const n = qty[`m:${m.id}`] ?? 10;
            const id = m.id === "hay" ? `hay:${n}` : `mat:${m.id}:${n}`;
            return (
              <div key={m.id} className="fs-item">
                <div>
                  <b>
                    {m.emoji} {m.name} <small className="fm-own">tienes {fmt(m.have)}</small>
                  </b>
                  <small>{m.desc}</small>
                </div>
                <div className="fm-buyrow">
                  <Qty opts={[10, 50, 100]} n={n} set={(k) => setQty({ ...qty, [`m:${m.id}`]: k })} />
                  <button type="button" className="cas-btn is-main" disabled={!s.online || buying !== null} onClick={() => buy(id)}>
                    {buying === id ? "Cobrando…" : fmt(m.price * n)}
                  </button>
                </div>
              </div>
            );
          })}
          {FERTS.map((f) => {
            const n = qty[`f:${f.id}`] ?? 1;
            const id = `fert:${f.id}:${n}`;
            return (
              <div key={f.id} className="fs-item">
                <div>
                  <b>
                    {f.emoji} {f.name} <small className="fm-own">tienes {s.fert[f.id] ?? 0}</small>
                  </b>
                  <small>{f.desc}</small>
                </div>
                <div className="fm-buyrow">
                  <Qty opts={[1, 5, 20]} n={n} label={(k) => `×${k * f.qty}`} set={(k) => setQty({ ...qty, [`f:${f.id}`]: k })} />
                  <button type="button" className="cas-btn is-main" disabled={!s.online || buying !== null} onClick={() => buy(id)}>
                    {buying === id ? "Cobrando…" : fmt(f.price * n)}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {s && tab === "build" && (
        <>
          <p className="fs-day fm-note">🏗️ Lo que compres aquí se guarda en tus cosas: ponlo con el botón <b>Construir</b> de abajo dentro de tus terrenos <b>o afuera de ellos</b> (en el pasto, alrededor de tu casa…), y muévelo o quítalo cuando quieras.</p>
          <div className="fm-groups" role="tablist">
            {BUILD_GROUPS.map((g) => (
              <button key={g.id} type="button" role="tab" aria-selected={group === g.id} className={group === g.id ? "is-on" : ""} onClick={() => (play("click"), setGroup(g.id))}>
                {g.emoji} {g.name}
              </button>
            ))}
          </div>
          <div className="fs-shop">
            {BUILDS.filter((b) => b.group === group).map((b) => {
              const opts = b.bulk ? [1, 10, 50, 100] : [1, 2, 5];
              const n = b.one ? 1 : qty[`b:${b.id}`] ?? (b.bulk ? 10 : 1);
              const id = `build:${b.id}:${n}`;
              const have = s.owned?.[b.id] ?? owned?.[b.id] ?? 0;
              const done = b.one && have > 0;
              return (
                <div key={b.id} className="fs-item fm-build">
                  <BuildThumb id={b.id} />
                  <div>
                    <b>
                      {b.name} <small className="fm-own">tienes {have}</small>
                    </b>
                    <small>{b.desc}</small>
                    {done ? (
                      <span className="fs-max">Ya lo tienes</span>
                    ) : (
                      <div className="fm-buyrow">
                        {!b.one && <Qty opts={opts} n={n} set={(k) => setQty({ ...qty, [`b:${b.id}`]: k })} />}
                        <button type="button" className="cas-btn is-main" disabled={!s.online || buying !== null} onClick={() => buy(id)}>
                          {buying === id ? "Cobrando…" : fmt(b.price * n)}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="cas-help">Ideas: rodea tu granja con setos o muros, pon caminos de lajas hasta tu casa, un estanque con bancas, faroles para la noche y un molino para que tu granja se vea desde lejos.</p>
        </>
      )}
      {s && !s.online && <p className="cas-closed">La semillería abre cuando el streamer tiene la app abierta.</p>}
    </Shell>
  );
}

// ════════════════════ taller (mejoras y aspersores) ════════════════════

export function ShedPanel({ s, cur, balance, buying, send, onClose }: { s: FarmStateMsg | null; cur: string; balance: number | null; buying: string | null; send: (m: Record<string, unknown>) => void; onClose: () => void }) {
  const [banner] = useBought(s);
  const [tab, setTab] = useState<"up" | "craft">("up");
  return (
    <Shell title="🔨 Taller" sub={s ? `Saldo: ${balance === null ? "—" : fmt(balance)} ${cur}` : "Cargando…"} onClose={onClose} fixed banner={banner}>
      <div className="fs-tabs" role="tablist">
        {(
          [
            ["up", "⬆️ Mejoras"],
            ["craft", "🧰 Fabricar"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : ""} onClick={() => (play("click"), setTab(id))}>
            {label}
          </button>
        ))}
      </div>
      {s && tab === "craft" && <CraftTab s={s} send={send} />}
      {s && tab === "up" && (
        <>
          <div className="fs-shop">
            {TOOLS.map((g) => {
              const lvl = s.tools[g.id] ?? 0;
              const max = lvl >= g.prices.length - 1;
              const price = max ? 0 : g.prices[lvl + 1];
              return (
                <div key={g.id} className="fs-item">
                  <div>
                    <b>
                      {g.emoji} {g.levels[lvl]}
                    </b>
                    <small>{g.effect(lvl)}</small>
                    {!max && <small className="fs-next">Siguiente: {g.effect(lvl + 1)}</small>}
                    <div className="fs-levels">
                      {g.levels.map((_, i) => (
                        <i key={i} className={i <= lvl ? "is-on" : ""} />
                      ))}
                    </div>
                  </div>
                  {max ? (
                    <span className="fs-max">Máximo</span>
                  ) : (
                    <button type="button" className="cas-btn is-main" disabled={!s.online || buying !== null} onClick={() => (play("click"), send({ t: "fm-buy", item: `tool:${g.id}` }))}>
                      {buying === `tool:${g.id}` ? "Cobrando…" : `${g.levels[lvl + 1]} · ${fmt(price)}`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {!s.online && <p className="cas-closed">El taller abre cuando el streamer tiene la app abierta.</p>}
        </>
      )}
    </Shell>
  );
}

// ════════════════════ caja de envíos (vender) ════════════════════

export function ShipPanel({ s, cur, send, onClose }: { s: FarmStateMsg | null; cur: string; send: (m: Record<string, unknown>) => void; onClose: () => void }) {
  const [banner, showBanner] = useBanner();
  const lastSold = useRef(s?.at ?? 0);
  useEffect(() => {
    if (!s?.sold || s.at <= lastSold.current) return;
    lastSold.current = s.at;
    play("coin");
    showBanner({ kind: "win", text: `+${fmt(s.sold.total)} ${cur}`, sub: s.sold.later ? "Por cobrar: llega cuando el streamer abra la app" : s.sold.text.replace(/^📦 /, "") });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.at]);
  const rows = s
    ? Object.entries(s.barn)
        .filter(([, n]) => n > 0)
        .map(([k, n]) => {
          const c = barnThing(k);
          return c ? { k, c, q: c.q, n, price: priceWithMult(sellPrice(c, c.q) * n, s) } : null;
        })
        .filter((x): x is NonNullable<typeof x> => !!x)
        .sort((a, b) => b.price - a.price)
    : [];
  const total = rows.reduce((t, r) => t + r.price, 0);
  return (
    <Shell title="📦 Caja de envíos" sub={s ? `Tu granero: ${barnCount(s)}/${s.barnMax}` : "Cargando…"} onClose={onClose} fixed banner={banner}>
      {s && (
        <>
          {rows.length ? (
            <div className="fs-bag">
              {rows.map((r) => (
                <div key={r.k} className="fs-bagrow" style={{ ["--rar" as string]: ["#8fb7a0", "#b8c4cf", "#e7b766", "#b39ce8"][r.q] }}>
                  <span className="fm-emoji" aria-hidden>
                    {r.c.emoji}
                  </span>
                  <span>
                    <b>
                      {r.c.name} <Stars q={r.q} />
                    </b>
                    <small>
                      ×{r.n} · {QUALITIES[r.q].name} · {fmt(priceWithMult(sellPrice(r.c, r.q), s))} c/u
                    </small>
                  </span>
                  <button type="button" className="cas-btn" onClick={() => send({ t: "fm-sell", key: r.k })}>
                    {fmt(r.price)}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="cas-help">Tu granero está vacío. Cosecha lo que brilla en tus terrenos y tráelo aquí.</p>
          )}
          <div className="cas-actions">
            <span className="cas-bal">
              Ganado en la granja: <b>{fmt(s.earned)}</b> {cur}
            </span>
            <button type="button" className="cas-btn is-main" disabled={!rows.length} onClick={() => send({ t: "fm-sell", all: true })}>
              Enviar todo · {fmt(total)}
            </button>
          </div>
          {(s.owed ?? 0) > 0 && (
            <p className="fs-owed">
              ⏳ Por cobrar: <b>+{fmt(s.owed ?? 0)}</b> {cur} · se suma a tu saldo en cuanto el streamer abra la app
            </p>
          )}
          {!s.online && !(s.owed ?? 0) && <p className="cas-help">La app del streamer está cerrada: igual puedes enviar, lo que ganes se suma a tu saldo cuando la abra.</p>}
        </>
      )}
    </Shell>
  );
}

// ════════════════════ comprar terreno ════════════════════

export function PlotPanel({ s, cur, balance, buying, send, onClose }: { s: FarmStateMsg | null; cur: string; balance: number | null; buying: string | null; send: (m: Record<string, unknown>) => void; onClose: () => void }) {
  const [banner] = useBought(s);
  const k = s?.plots ?? 0;
  const id = `plot:${k}`;
  return (
    <Shell title="🪧 Terrenos" sub={s ? `Tienes ${s.plots} de ${MAX_PLOTS}` : "Cargando…"} onClose={onClose} fixed banner={banner}>
      {s && (
        <>
          <div className="fm-plotmap" aria-hidden>
            {Array.from({ length: MAX_PLOTS }, (_, i) => (
              <i key={i} className={i < s.plots ? "is-own" : i === s.plots ? "is-next" : ""}>
                {i < s.plots ? "🌱" : i === s.plots ? "🪧" : ""}
              </i>
            ))}
          </div>
          {k < MAX_PLOTS ? (
            <>
              <p className="cas-help">
                {k === 0 ? (
                  <>
                    Para empezar a sembrar necesitas tu primer terreno: <b>11×11 casillas</b> (121) para hacer lo que quieras: un plantío enorme de una sola cosa, dividirlo con caminos y cercas, poner aspersores, colmenas o tu invernadero. Ya te regalamos <b>15 semillas de rábano</b> 🔴 para estrenarlo.
                  </>
                ) : (
                  <>Cada terreno nuevo son 121 casillas más (11×11) para sembrar y construir. Se compran en orden.</>
                )}
              </p>
              <div className="cas-actions">
                <span className="cas-bal">
                  Saldo: <b>{balance === null ? "—" : fmt(balance)}</b> {cur}
                </span>
                <button type="button" className="cas-btn is-main" disabled={!s.online || buying !== null} onClick={() => (play("click"), send({ t: "fm-buy", item: id }))}>
                  {buying === id ? "Cobrando…" : `Comprar terreno ${k + 1} · ${fmt(PLOT_PRICES[k])}`}
                </button>
              </div>
            </>
          ) : (
            <p className="cas-help">¡Ya tienes todos los terrenos! Eres el mero mero de la granja.</p>
          )}
          {!s.online && <p className="cas-closed">Los terrenos se venden cuando el streamer tiene la app abierta.</p>}
        </>
      )}
    </Shell>
  );
}

// ════════════════════ libreta del granjero ════════════════════

export function FarmBookPanel({ s, cur, send, onClose }: { s: FarmStateMsg | null; cur: string; send: (m: Record<string, unknown>) => void; onClose: () => void }) {
  const lvl = s?.level ?? 1;
  const next = lvl < MAX_LEVEL ? LEVEL_XP[lvl] : null;
  const prev = LEVEL_XP[lvl - 1] ?? 0;
  const qc = qualityChances(lvl);
  const seen = s ? Object.keys(s.dex).length : 0;
  return (
    <Shell title="📖 Tu granja" sub={s ? `Granjero nivel ${lvl}` : "Cargando…"} onClose={onClose} fixed>
      {s && (
        <>
          <div className="fm-xp">
            <span>
              Nivel <b>{lvl}</b>
            </span>
            <div className="fm-xp__bar">
              <i style={{ width: `${next ? Math.min(100, ((s.xp - prev) / (next - prev)) * 100) : 100}%` }} />
            </div>
            <small>{next ? `${fmt(s.xp - prev)} / ${fmt(next - prev)} exp` : "Nivel máximo"}</small>
          </div>
          <PetBox s={s} send={send} />
          <p className="fs-day fm-note">
            🌱 Sembrado: <b>{fmt(s.crops)}</b> · 🪧 Terrenos: <b>{s.plots}</b>/{MAX_PLOTS}
            {s.greenhouse ? " · 🏡 con invernadero" : ""}
            {s.hivesReady ? ` · 🍯 ${s.hivesReady} ${s.hivesReady === 1 ? "colmena lista" : "colmenas listas"}` : ""}
          </p>
          <p className="cas-help">
            Cada nivel sube la calidad de tus cosechas: ★ plata {Math.round(qc.silver * 100)}% · ★★ oro {Math.round(qc.gold * 100)}% (sin abono).
            {s.rainTomorrow ? " 🌧️ Mañana va a llover." : ""}
          </p>
          {s.news.length > 0 && (
            <div className="fs-top">
              <b>📰 Lo último</b>
              {[...s.news].reverse().slice(0, 5).map((n, i) => (
                <span key={i}>{n.text}</span>
              ))}
            </div>
          )}
          <p className="fs-day fm-note">
            Colección: <b>{seen}</b> de {CROPS.length} cultivos
          </p>
          <div className="fs-dex">
            {CROPS.map((c) => {
              const n = s.dex[c.id];
              return (
                <div key={c.id} className={`fs-dexcell ${n ? "" : "is-unknown"}`} style={{ ["--rar" as string]: "#8fb7a0" }} title={n ? c.desc : "Aún no lo cosechas"}>
                  <span className="fm-emoji" aria-hidden>
                    {n ? c.emoji : "❔"}
                  </span>
                  <b>{n ? c.name : "???"}</b>
                  <small>{n ? `×${fmt(n)}` : c.season === "todo" ? "todo el año" : SEASON_INFO[c.season].name}</small>
                </div>
              );
            })}
          </div>
          {(() => {
            const other = Object.entries(s.dex).filter(([id]) => !CROPS.some((c) => c.id === id));
            if (!other.length) return null;
            return (
              <>
                <p className="fs-day fm-note">
                  Otras cosas: <b>{other.length}</b> (del corral, los árboles, lo silvestre y las máquinas)
                </p>
                <div className="fs-dex">
                  {other.map(([id, n]) => {
                    const t = thingOf(id);
                    return (
                      <div key={id} className="fs-dexcell" style={{ ["--rar" as string]: "#e7b766" }} title={t?.desc ?? ""}>
                        <span className="fm-emoji" aria-hidden>
                          {t?.emoji ?? "❔"}
                        </span>
                        <b>{t?.name ?? id}</b>
                        <small>×{fmt(n)}</small>
                      </div>
                    );
                  })}
                </div>
              </>
            );
          })()}
          <p className="cas-help">
            Has cosechado {fmt(s.harvested)} y ganado {fmt(s.earned)} {cur} en la granja.
          </p>
        </>
      )}
    </Shell>
  );
}

/** Dibujito de una construcción (su imagen de frente) */
function BuildThumb({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => onSpritesLoaded(bump), []);
  useEffect(() => {
    if (ref.current) drawThumb(ref.current, id, {} as Parameters<typeof drawThumb>[2]);
  });
  return <canvas ref={ref} width={64} height={64} className="fm-thumb" />;
}

const heartsText = (h: number) => `${"❤".repeat(Math.floor(h))}${h % 1 ? "♥" : ""}${"♡".repeat(Math.max(0, 5 - Math.ceil(h)))}`;

// ════════════════════ mascota (en la libreta) ════════════════════

function PetBox({ s, send }: { s: FarmStateMsg; send: (m: Record<string, unknown>) => void }) {
  const [kind, setKind] = useState<"perro" | "gato">("perro");
  const [name, setName] = useState("");
  if (s.pet)
    return (
      <div className="fs-top fm-pet">
        <b>
          {s.pet.kind === "perro" ? "🐶" : "🐱"} {s.pet.name} <span className="fm-hearts">{heartsText(s.pet.h)}</span>
        </b>
        <span>
          {s.pet.petted ? "Hoy ya lo acariciaste ✓" : "Tócalo en la granja para acariciarlo"} · {s.pet.bowl ? "plato con agua ✓" : "llénale el plato de agua (junto a la casa)"}
        </span>
        <span>Si te quiere mucho, a veces te trae algo que encontró.</span>
      </div>
    );
  return (
    <div className="fs-top fm-pet">
      <b>🐾 Adopta una mascota (gratis)</b>
      <div className="fm-qty" role="radiogroup">
        {(["perro", "gato"] as const).map((k) => (
          <button key={k} type="button" className={kind === k ? "is-on" : ""} onClick={() => setKind(k)}>
            {k === "perro" ? "🐶 Perro" : "🐱 Gato"}
          </button>
        ))}
      </div>
      <div className="fm-buyrow">
        <input className="fm-input" value={name} maxLength={16} placeholder={kind === "perro" ? "Firulais" : "Michi"} onChange={(e) => setName(e.target.value)} />
        <button type="button" className="cas-btn is-main" onClick={() => (play("gift"), send({ t: "fm-adopt", kind, name }))}>
          Adoptar
        </button>
      </div>
    </div>
  );
}

// ════════════════════ taller: fabricar con materiales ════════════════════

function recipeOut(out: string): { name: string; emoji: string } {
  const [kind, id] = out.split(":");
  if (kind === "build") return { name: BUILD_BY_ID[id]?.name ?? id, emoji: BUILD_BY_ID[id]?.emoji ?? "🔨" };
  if (kind === "fert") return { name: FERTS.find((f) => f.id === id)?.name ?? id, emoji: FERTS.find((f) => f.id === id)?.emoji ?? "🧪" };
  return { name: "Heno", emoji: "🌾" };
}

function CraftTab({ s, send }: { s: FarmStateMsg; send: (m: Record<string, unknown>) => void }) {
  const mat = s.mat ?? { madera: 0, piedra: 0, fibra: 0 };
  return (
    <>
      <p className="fs-day fm-note">
        {(Object.keys(MATS) as Mat[]).map((m) => (
          <span key={m} className="fm-mat">
            {MATS[m].emoji} {MATS[m].name}: <b>{fmt(mat[m] ?? 0)}</b>
          </span>
        ))}
      </p>
      <div className="fs-shop">
        {RECIPES.map((r, i) => {
          const o = recipeOut(r.out);
          const can = (Object.entries(r.cost) as Array<[Mat, number]>).every(([m, n]) => (mat[m] ?? 0) >= n);
          return (
            <div key={i} className="fs-item">
              <div>
                <b>
                  {o.emoji} {o.name}
                  {r.qty > 1 ? ` ×${r.qty}` : ""}
                </b>
                <small>
                  {(Object.entries(r.cost) as Array<[Mat, number]>).map(([m, n]) => (
                    <span key={m} className={(mat[m] ?? 0) >= n ? "" : "fm-short"}>
                      {MATS[m].emoji} {n}{" "}
                    </span>
                  ))}
                </small>
              </div>
              <button type="button" className="cas-btn is-main" disabled={!can} onClick={() => (play("click"), send({ t: "fm-craft", i }))}>
                Fabricar
              </button>
            </div>
          );
        })}
      </div>
      <p className="cas-help">Los materiales salen de quitar la hierba (🌿 fibra), las piedras (🪨) y las ramas (🪵) que aparecen en tus terrenos. La madera y la piedra también se venden en la semillería.</p>
    </>
  );
}

// ════════════════════ animales ════════════════════

export function AnimalsPanel({ s, cur, balance, buying, send, onClose }: { s: FarmStateMsg | null; cur: string; balance: number | null; buying: string | null; send: (m: Record<string, unknown>) => void; onClose: () => void }) {
  const [banner] = useBought(s);
  const [qty, setQty] = useState(10);
  const room = (kind: AnimalKind) => {
    if (!s) return 0;
    const h = ANIMALS[kind].house;
    const homes = s.houses?.[h] ?? [];
    return homes.length * HOUSES[h].cap - (s.animals ?? []).filter((a) => homes.includes(a.home)).length;
  };
  return (
    <Shell title="🐔 Animales" sub={s ? `Saldo: ${balance === null ? "—" : fmt(balance)} ${cur}` : "Cargando…"} onClose={onClose} fixed banner={banner}>
      {s && (
        <>
          <PetBox s={s} send={send} />
          <p className="fs-day fm-note">
            {s.graze ? "☀️ Hoy salen a comer pasto solos." : `🌾 Hoy no salen a pastar (${s.season === "invierno" ? "invierno" : "lluvia"}): comen 1 de heno cada uno.`} Tienes <b>{fmt(s.hay ?? 0)}</b> de heno.
          </p>
          {(s.animals ?? []).length > 0 ? (
            <div className="fs-bag">
              {s.animals.map((a) => (
                <div key={a.id} className="fs-bagrow" style={{ ["--rar" as string]: a.ready ? "#e7b766" : "#8fb7a0" }}>
                  <span className="fm-emoji" aria-hidden>
                    {ANIMALS[a.kind].emoji}
                  </span>
                  <span>
                    <b>
                      {a.name} <span className="fm-hearts">{heartsText(a.h)}</span>
                    </b>
                    <small>
                      {ANIMALS[a.kind].name} · {a.petted ? "hoy ya lo acariciaste ✓" : "¡acarícialo hoy!"}
                      {a.ready ? ` · tiene ${thingOf(a.ready.split(":")[0])?.emoji} listo` : ""}
                    </small>
                  </span>
                  <button
                    type="button"
                    className="cas-btn"
                    title="Cambiarle el nombre"
                    onClick={() => {
                      const n = window.prompt("Nuevo nombre", a.name);
                      if (n) send({ t: "fm-rename", id: a.id, name: n });
                    }}
                  >
                    ✏️
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="cas-help">Todavía no tienes animales. Primero construye un gallinero o un establo (semillería → Construir → Corrales) y luego cómpralos aquí.</p>
          )}
          <div className="fs-shop">
            {ANIMAL_KINDS.map((k) => {
              const an = ANIMALS[k];
              const free = room(k);
              const id = `animal:${k}`;
              const prod = thingOf(an.product);
              return (
                <div key={k} className="fs-item">
                  <div>
                    <b>
                      {an.emoji} {an.name}
                    </b>
                    <small>
                      Da {prod?.emoji} {prod?.name.toLowerCase()} {an.every === 1 ? "cada día" : `cada ${an.every} días`} · vive en {an.house === "coop" ? "el gallinero" : "el establo"}
                    </small>
                    <small className="fs-next">{free > 0 ? `Tienes lugar para ${free}` : `Necesitas ${an.house === "coop" ? "un gallinero" : "un establo"} con lugar (caben ${HOUSES[an.house].cap})`}</small>
                  </div>
                  <button type="button" className="cas-btn is-main" disabled={!s.online || buying !== null || free <= 0} onClick={() => (play("click"), send({ t: "fm-buy", item: id }))}>
                    {buying === id ? "Cobrando…" : fmt(an.price)}
                  </button>
                </div>
              );
            })}
            <div className="fs-item">
              <div>
                <b>
                  🌾 Heno <small className="fm-own">tienes {fmt(s.hay ?? 0)}</small>
                </b>
                <small>Para el invierno y los días de lluvia (sin comer no dan nada y se ponen tristes)</small>
              </div>
              <div className="fm-buyrow">
                <Qty opts={[10, 50, 100]} n={qty} set={setQty} />
                <button type="button" className="cas-btn is-main" disabled={!s.online || buying !== null} onClick={() => (play("click"), send({ t: "fm-buy", item: `hay:${qty}` }))}>
                  {buying === `hay:${qty}` ? "Cobrando…" : fmt(HAY_PRICE * qty)}
                </button>
              </div>
            </div>
          </div>
          <p className="cas-help">Toca a cada animal en tu granja para acariciarlo (una vez al día) y recoger lo que da. Mientras más te quieren, mejor calidad. De noche se meten a dormir.</p>
        </>
      )}
    </Shell>
  );
}

// ════════════════════ máquina: qué meterle ════════════════════

export function MachinePanel({ s, machine, send, onClose }: { s: FarmStateMsg | null; machine: { uid: number; id: string }; send: (m: Record<string, unknown>) => void; onClose: () => void }) {
  const md = MACHINES[machine.id];
  const rows = s
    ? Object.entries(s.barn)
        .filter(([, n]) => n > 0)
        .map(([k, n]) => {
          const th = barnThing(k);
          const out = th ? machineOut(machine.id, th.id) : null;
          const ot = out ? thingOf(out.out) : null;
          return th && out && ot ? { k, n, th, out, ot } : null;
        })
        .filter((x): x is NonNullable<typeof x> => !!x)
        .sort((a, b) => b.ot.sell - a.ot.sell)
    : [];
  return (
    <Shell title={`${md?.emoji ?? "⚙️"} ${md?.name ?? "Máquina"}`} sub={md?.desc ?? ""} onClose={onClose} fixed>
      {rows.length ? (
        <div className="fs-bag">
          {rows.map((r) => (
            <div key={r.k} className="fs-bagrow" style={{ ["--rar" as string]: "#e7b766" }}>
              <span className="fm-emoji" aria-hidden>
                {r.th.emoji}
              </span>
              <span>
                <b>
                  {r.th.name} ×{r.n}
                </b>
                <small>
                  → {r.ot.emoji} {r.ot.name} ({fmt(r.ot.sell)}) en {Math.round(r.out.ms / 60000)} min
                </small>
              </span>
              <button type="button" className="cas-btn is-main" onClick={() => (play("place"), send({ t: "fm-machine", uid: machine.uid, key: r.k }), onClose())}>
                Meter
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="cas-help">No tienes nada en tu granero que le entre a esta máquina. {md?.desc}</p>
      )}
    </Shell>
  );
}

// ════════════════════ colecciones ════════════════════

export function BundlesPanel({ s, send, onClose }: { s: FarmStateMsg | null; send: (m: Record<string, unknown>) => void; onClose: () => void }) {
  const have = (r: (typeof BUNDLES)[number]["reqs"][number]) =>
    s
      ? Object.entries(s.barn).reduce((t, [k, n]) => {
          const th = barnThing(k);
          return th && reqMatches(r, th.id, th.q) ? t + n : t;
        }, 0)
      : 0;
  const done = s?.bundlesDone?.length ?? 0;
  return (
    <Shell title="📜 Colecciones" sub={`${done} de ${BUNDLES.length} completas`} onClose={onClose} fixed>
      {s && (
        <>
          <p className="fs-day fm-note">Junta lo que pide cada colección y entrégalo para ganar su premio. Si las completas todas: 🏆 la estatua de oro y 20,000.</p>
          <div className="fm-bundles">
            {BUNDLES.map((b) => {
              const got = s.bundles?.[b.id] ?? [];
              const ok = s.bundlesDone?.includes(b.id);
              const can = !ok && b.reqs.some((r, i) => (got[i] ?? 0) < r.n && have(r) > 0);
              return (
                <div key={b.id} className={`fm-bundle ${ok ? "is-done" : ""}`}>
                  <b>
                    {b.emoji} {b.name} {ok ? "✓" : ""}
                  </b>
                  <div className="fm-reqs">
                    {b.reqs.map((r, i) => {
                      const l = reqLabel(r);
                      const g = Math.min(r.n, got[i] ?? 0);
                      return (
                        <span key={i} className={g >= r.n ? "is-ok" : ""} title={`Tienes ${have(r)} en tu granero`}>
                          {l.emoji} {l.name} {g}/{r.n}
                        </span>
                      );
                    })}
                  </div>
                  <small>🎁 {b.rewardText}</small>
                  {!ok && (
                    <button type="button" className="cas-btn is-main" disabled={!can} onClick={() => (play("gift"), send({ t: "fm-bundle", id: b.id }))}>
                      Entregar lo que tengo
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </Shell>
  );
}

// ════════════════════ festival ════════════════════

export function FestPanel({ s, cur, send, onClose }: { s: FarmStateMsg | null; cur: string; send: (m: Record<string, unknown>) => void; onClose: () => void }) {
  const fe = s ? FESTS[s.fest?.season ?? s.season] : null;
  const rows = s
    ? Object.entries(s.barn)
        .filter(([, n]) => n > 0)
        .map(([k]) => ({ k, th: barnThing(k), score: festScore(k) }))
        .filter((r) => r.th)
        .sort((a, b) => b.score - a.score)
        .slice(0, 12)
    : [];
  const nameOf = (k: string) => {
    const th = barnThing(k);
    return th ? `${th.emoji} ${th.name}${th.q ? ` ${QUALITIES[th.q].star}` : ""}` : k;
  };
  const left = s ? 7 - s.seasonDay : 0;
  return (
    <Shell title={fe ? `${fe.emoji} ${fe.name}` : "🎪 Festival"} sub={s?.fest?.today ? "¡Hoy es el festival!" : "El último día de cada temporada"} onClose={onClose} fixed>
      {s && fe && (
        <>
          {s.fest.today ? (
            <>
              <p className="fs-day fm-note">
                {fe.desc}: escoge lo mejor de tu granero para exhibirlo (no se gasta). Al terminar el día ganan los mejores: 🥇 {fmt(FEST_PRIZES[0])} · 🥈 {fmt(FEST_PRIZES[1])} · 🥉 {fmt(FEST_PRIZES[2])} {cur}, y todos los que participen se llevan algo.
              </p>
              {s.fest.mine && (
                <p className="fs-owed">
                  Tu exhibición: <b>{nameOf(s.fest.mine.item)}</b> · {fmt(s.fest.mine.score)} puntos
                </p>
              )}
              {s.fest.top.length > 0 && (
                <div className="fs-top">
                  <b>🏆 Así van ({s.fest.count})</b>
                  {s.fest.top.map((e, i) => (
                    <span key={i}>
                      {["🥇", "🥈", "🥉"][i] ?? `${i + 1}.`} {e.name}: {nameOf(e.item)} · {fmt(e.score)}
                    </span>
                  ))}
                </div>
              )}
              {rows.length ? (
                <div className="fs-bag">
                  {rows.map((r) => (
                    <div key={r.k} className="fs-bagrow" style={{ ["--rar" as string]: ["#8fb7a0", "#b8c4cf", "#e7b766", "#b39ce8"][r.th!.q] }}>
                      <span className="fm-emoji" aria-hidden>
                        {r.th!.emoji}
                      </span>
                      <span>
                        <b>{nameOf(r.k)}</b>
                        <small>{fmt(r.score)} puntos</small>
                      </span>
                      <button type="button" className="cas-btn is-main" onClick={() => (play("gift"), send({ t: "fm-fest", key: r.k }))}>
                        Exhibir
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="cas-help">Tu granero está vacío: cosecha algo para exhibirlo.</p>
              )}
            </>
          ) : (
            <p className="cas-help">
              El próximo festival es el día 7 de la temporada ({left <= 0 ? "hoy" : left === 1 ? "mañana" : `en ${left} días`}). Ese día, toca el botón del festival y exhibe lo mejor de tu granero.
            </p>
          )}
          {s.fest.last && s.fest.last.top.length > 0 && (
            <div className="fs-top">
              <b>
                {FESTS[s.fest.last.season].emoji} Ganadores del último festival
              </b>
              {s.fest.last.top.map((e, i) => (
                <span key={i}>
                  {["🥇", "🥈", "🥉"][i] ?? `${i + 1}.`} {e.name}: {nameOf(e.item)}
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </Shell>
  );
}

// ════════════════════ de visita: regalar ════════════════════

export function GiftPanel({ s, to, send, onClose }: { s: FarmStateMsg | null; to: string; send: (m: Record<string, unknown>) => void; onClose: () => void }) {
  const [n, setN] = useState(1);
  const rows = s
    ? Object.entries(s.barn)
        .filter(([, k]) => k > 0)
        .map(([k, c]) => ({ k, c, th: barnThing(k) }))
        .filter((r) => r.th)
    : [];
  return (
    <Shell title="🎁 Regalar" sub={`a ${to}`} onClose={onClose} fixed>
      <Qty opts={[1, 5, 10]} n={n} set={setN} />
      {rows.length ? (
        <div className="fs-bag">
          {rows.map((r) => (
            <div key={r.k} className="fs-bagrow" style={{ ["--rar" as string]: ["#8fb7a0", "#b8c4cf", "#e7b766", "#b39ce8"][r.th!.q] }}>
              <span className="fm-emoji" aria-hidden>
                {r.th!.emoji}
              </span>
              <span>
                <b>
                  {r.th!.name} <Stars q={r.th!.q} />
                </b>
                <small>tienes {r.c}</small>
              </span>
              <button type="button" className="cas-btn is-main" onClick={() => (play("gift"), send({ t: "fm-gift", key: r.k, n }))}>
                Regalar {Math.min(n, r.c)}
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="cas-help">Tu granero está vacío: cosecha algo en tu granja para poder regalar.</p>
      )}
      <p className="cas-help">También puedes ayudarle a regar: toca sus cultivos (con tu propia regadera).</p>
    </Shell>
  );
}
