// Modo construir / decorar: una barra fija abajo con todo lo tuyo a la mano
// (por categorías, con búsqueda), lo que estás haciendo, y los botones de
// siempre: girar, mover, guardar, deshacer y listo. Funciona igual en el
// cuarto, en la granja y en las zonas comunes (ahí la usan los administradores
// para acomodarlas: tienen todo, gratis y sin límite).

import { FloatWin } from "./Hud";
import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { FARM_FURNI, FURNI, ITEM_BY_ID, ZONE_ITEMS, type FurniDef } from "@/hotel/catalog";
import { BUILD_BY_ID, BUILD_GROUPS, type BuildGroup } from "@/hotel/farming";
import type { Look, Placed } from "@/hotel/model";

const ROOM_CATS: Array<{ id: FurniDef["cat"]; name: string; emoji: string }> = [
  { id: "sala", name: "Sala", emoji: "🛋️" },
  { id: "cuarto", name: "Recámara", emoji: "🛏️" },
  { id: "cocina", name: "Cocina", emoji: "🍳" },
  { id: "juegos", name: "Juegos", emoji: "🎮" },
  { id: "deco", name: "Decoración", emoji: "🪴" },
  { id: "tapetes", name: "Tapetes", emoji: "🟫" },
  { id: "paredes", name: "Paredes", emoji: "🧱" },
];

export interface BuildBarProps {
  look: Look;
  inFarm: boolean;
  /** Acomodando una zona común (administradores) */
  zone?: boolean;
  /** Zona: dejarla como venía de fábrica */
  onReset?: () => void;
  /** Zona: pintar el piso con pinceles (abre/cierra) */
  onPaint?: () => void;
  painting?: boolean;
  owned: Record<string, number>;
  /** Cuántos te quedan sin poner de cada cosa */
  left: (id: string) => number;
  placing: { id: string; r: number; uid?: number } | null;
  sel: Placed | null;
  /** ¿Lo elegido se puede guardar? (la casa y los puestos de la granja no) */
  canStore: boolean;
  canUndo: boolean;
  canRedo: boolean;
  /** ¿Se ve la rejilla? */
  grid: boolean;
  /** Celular: ya escogiste dónde (falta confirmar) */
  pending: boolean;
  Thumb: ComponentType<{ id: string; look: Look; size?: number }>;
  onPick: (id: string) => void;
  onRotate: () => void;
  onCancel: () => void;
  onMove: () => void;
  onStore: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onGrid: () => void;
  onDone: () => void;
  onShop: () => void;
  /** Abrir el almacén de muebles */
  onStorage?: () => void;
  onConfirm: () => void;
}

/** Las piezas de las zonas, por tipo (para el menú de acomodar) */
const ZONE_CATS = [
  { id: "z_npc", name: "Gente", emoji: "🧑" },
  { id: "z_mundo", name: "Edificios y viaje", emoji: "🏰" },
  { id: "z_mercado", name: "Mercado", emoji: "🏪" },
  { id: "z_magia", name: "Magia", emoji: "🔮" },
  { id: "z_natur", name: "Naturaleza", emoji: "🌲" },
  { id: "z_taberna", name: "Taberna", emoji: "🍺" },
  { id: "z_casino", name: "Casino", emoji: "🎲" },
  { id: "z_puerto", name: "Puerto y playa", emoji: "⚓" },
  { id: "z_granja", name: "Granja", emoji: "🚜" },
  { id: "z_mina", name: "Mina", emoji: "⛏️" },
  { id: "z_otros", name: "Otras de zonas", emoji: "🏛️" },
];
function zoneCatOf(id: string): string {
  if (/^npc_|^wd_npc_/.test(id)) return "z_npc";
  if (/^(wd_mage_tower|wd_crystal|wd_runestone|wd_magic_lamp|wd_cauldron|wd_portal|wd_fairy_ring|tv_potions|tv_crystal_ball|tv_candles)$/.test(id)) return "z_magia";
  // Puestos del mercado (fruta, pan, pescado, pesca, semillas, mercader, sastre, pociones, armería, flores)
  if (/^(wd_stall_|fish_stall$|tackle_stall$|seed_stall$)/.test(id)) return "z_mercado";
  if (/^wd_/.test(id)) return "z_mundo";
  if (/^(tv_|kr_)/.test(id)) return "z_taberna";
  if (/^mn_/.test(id)) return "z_mina";
  if (/^(tree|pine|bush|rock|flowers)$/.test(id)) return "z_natur";
  if (/^(roulette|bj_|slot|casino|bar_counter|velvet|palm_plant|cashier)/.test(id)) return "z_casino";
  if (/^(fish_stall|tackle_stall|lifebuoy|lamp_post|palm|umbrella|towel|boat|barrel|bench|campfire)$/.test(id)) return "z_puerto";
  if (/^(farmhouse|shipping_bin|seed_stall|tool_shed|sale_sign|sale_sign_off|well|haybale)$/.test(id)) return "z_granja";
  return "z_otros";
}

export function BuildBar(p: BuildBarProps) {
  const [cat, setCat] = useState<string>("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(true);
  const [help, setHelp] = useState(false);
  const coarse = useMemo(() => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches, []);
  // Lo tuyo (en la granja primero lo de la granja); lo que te queda va primero
  const items = useMemo(() => {
    // Zonas: lo de las zonas, los muebles y (para el mundo abierto) la decoración de exterior
    if (p.zone) return [...(ZONE_ITEMS.filter((f) => f.kind === "furni") as FurniDef[]), ...FURNI.filter((f) => !f.farm), ...FARM_FURNI];
    const list = [...(p.inFarm ? FARM_FURNI : []), ...FURNI].filter((f) => (p.owned[f.id] ?? 0) > 0 && (p.inFarm || !f.farm));
    return list;
  }, [p.inFarm, p.owned, p.zone]);
  const cats = useMemo(() => {
    if (p.inFarm) {
      const groups = BUILD_GROUPS.filter((g) => items.some((f) => BUILD_BY_ID[f.id]?.group === g.id));
      const other = items.some((f) => !BUILD_BY_ID[f.id]);
      return [...groups.map((g) => ({ id: g.id as string, name: g.name, emoji: g.emoji })), ...(other ? [{ id: "otros", name: "Otros", emoji: "📦" }] : [])];
    }
    // Zonas: las piezas de las zonas por tipo y lo de exterior por grupo (como en la granja)
    const zoneCat = p.zone
      ? [
          ...ZONE_CATS.filter((c) => items.some((f) => f.zone && zoneCatOf(f.id) === c.id)),
          ...BUILD_GROUPS.filter((g) => items.some((f) => !f.zone && f.farm && (BUILD_BY_ID[f.id]?.group ?? "deco") === g.id)).map((g) => ({ id: `x_${g.id}`, name: g.name, emoji: g.emoji })),
        ]
      : [];
    return [...zoneCat, ...ROOM_CATS.filter((c) => items.some((f) => !f.zone && f.cat === c.id)).map((c) => ({ id: c.id as string, name: c.name, emoji: c.emoji }))];
  }, [items, p.inFarm, p.zone]);
  const catOf = (f: FurniDef): string => (p.inFarm ? ((BUILD_BY_ID[f.id]?.group as BuildGroup | undefined) ?? "otros") : f.zone ? zoneCatOf(f.id) : f.farm ? `x_${BUILD_BY_ID[f.id]?.group ?? "deco"}` : f.cat);
  const n = q.trim().toLowerCase();
  const shown = items
    .filter((f) => (cat === "all" || catOf(f) === cat) && (!n || f.name.toLowerCase().includes(n)))
    .sort((a, b) => Number(p.left(b.id) > 0) - Number(p.left(a.id) > 0));

  const name = (id: string) => ITEM_BY_ID[id]?.name ?? id;

  // Teclado, como en un juego: 1-9 toma la cosa de ese lugar, Tab cambia de categoría,
  // H esconde la barra y «?» muestra los controles
  const live = useRef({ shown, cats, cat, p });
  live.current = { shown, cats, cat, p };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const { shown, cats, cat, p } = live.current;
      if (/^[1-9]$/.test(e.key)) {
        const f = shown.filter((f) => p.left(f.id) > 0)[Number(e.key) - 1];
        if (f) p.onPick(f.id);
      } else if (e.key === "Tab") {
        e.preventDefault();
        const ids = ["all", ...cats.map((c) => c.id)];
        const i = ids.indexOf(cat);
        setCat(ids[(i + (e.shiftKey ? ids.length - 1 : 1)) % ids.length]);
        setOpen(true);
      } else if (e.key.toLowerCase() === "h") setOpen((v) => !v);
      else if (e.key === "?" || e.key === "F1") {
        e.preventDefault();
        setHelp((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const hotbar = shown.filter((f) => p.left(f.id) > 0).slice(0, 9).map((f) => f.id);
  let status: string;
  if (p.placing) {
    const moving = p.placing.uid !== undefined;
    const one = (ITEM_BY_ID[p.placing.id] as FurniDef | undefined)?.size?.join("x") === "1x1";
    const keys = coarse ? "" : " · clic der. o R: girar · Esc: soltar";
    status = p.pending
      ? `¿Aquí? Toca otra vez el mismo lugar o «✓ Poner» · ${name(p.placing.id)}`
      : moving
        ? `Moviendo ${name(p.placing.id)}: ${coarse ? "toca" : "clic"} donde dejarlo${keys}`
        : `Poniendo ${name(p.placing.id)}${p.zone ? "" : ` (${p.left(p.placing.id)})`}${one ? (coarse ? " · arrastra para poner varios" : " · arrastra: varios · Shift+arrastrar: rectángulo") : ""}${keys}`;
  } else if (p.sel) status = `${name(p.sel.id)}: gíralo, muévelo (o arrástralo) o ${p.zone ? "quítalo" : "guárdalo"}`;
  else if (p.zone) status = coarse ? "Acomodando la zona: toca (o arrastra) lo que quieras mover, o escoge algo de abajo para ponerlo" : "Acomodando la zona: arrastra lo que quieras mover · escoge algo de abajo para ponerlo · lo que cambies lo ven todos";
  else status = coarse ? "Escoge algo de abajo, o toca (o arrastra) lo que ya está puesto para moverlo" : "Escoge algo (teclas 1-9) · arrastra lo puesto para moverlo · clic der. sobre algo: su menú · «?» controles";

  return (
    <FloatWin
      id={p.zone ? "build-zone" : p.inFarm ? "build-farm" : "build"}
      icon="🔨"
      title={p.zone ? "Acomodar la zona" : p.inFarm ? "Construir la granja" : "Decorar tu cuarto"}
      label="Construir"
      className="bd-win"
      min={{ w: 320, h: 170 }}
      def={(vw, vh) => {
        const w = Math.min(700, vw - 24);
        const h = Math.min(330, Math.round(vh * 0.42));
        return { x: 12, y: Math.max(70, vh - h - 84), w, h };
      }}
      onClose={p.onDone}
    >
    <div className={`bd ${open ? "" : "is-min"}`}>
      <div className="bd-top">
        <span className="bd-status">{status}</span>
        <div className="bd-actions">
          {p.placing && p.pending && (
            <button type="button" className="is-main" onClick={p.onConfirm}>
              ✓ Poner
            </button>
          )}
          {(p.placing || p.sel) && (
            <button type="button" onClick={p.onRotate} title="Girar (tecla R)">
              ⟳ Girar
            </button>
          )}
          {p.sel && !p.placing && (
            <button type="button" onClick={p.onMove} title="Mover (tecla M)">
              ✥ Mover
            </button>
          )}
          {p.sel && !p.placing && p.canStore && (
            <button type="button" onClick={p.onStore} title={p.zone ? "Quitar de la zona (tecla Supr)" : "Guardar en tus cosas (tecla Supr)"}>
              {p.zone ? "🗑️ Quitar" : "📦 Guardar"}
            </button>
          )}
          {p.zone && p.onPaint && !p.placing && !p.sel && (
            <button type="button" className={p.painting ? "is-on" : ""} onClick={p.onPaint} title="Pintar el piso y hacer montes, acantilados y escaleras">
              🖌️ Piso y relieve
            </button>
          )}
          {p.zone && p.onReset && !p.placing && !p.sel && (
            <button type="button" className="is-danger" onClick={p.onReset} title="Dejar la zona como venía de fábrica">
              ↺ De fábrica
            </button>
          )}
          {(p.placing || p.sel) && (
            <button type="button" onClick={p.onCancel} title="Soltar (tecla Esc)">
              ✕
            </button>
          )}
          <button type="button" onClick={p.onUndo} disabled={!p.canUndo} title="Deshacer (Ctrl+Z)">
            ↶
          </button>
          <button type="button" onClick={p.onRedo} disabled={!p.canRedo} title="Rehacer (Ctrl+Y)">
            ↷
          </button>
          <button type="button" className={p.grid ? "is-on" : ""} onClick={p.onGrid} title="Rejilla (tecla G)">
            #
          </button>
          {!coarse && (
            <button type="button" className={help ? "is-on" : ""} onClick={() => setHelp((v) => !v)} title="Controles (tecla ?)">
              ⌨️
            </button>
          )}
          {p.onStorage && (
            <button type="button" onClick={p.onStorage} title="Almacén: todos tus muebles (puestos y guardados)">
              📦
            </button>
          )}
          <button type="button" onClick={() => setOpen((v) => !v)} title={open ? "Esconder tus cosas" : "Ver tus cosas"}>
            {open ? "▾" : "▴"}
          </button>
          <button type="button" className="bd-done" onClick={p.onDone}>
            Listo
          </button>
        </div>
      </div>
      {help && (
        <div className="bd-help">
          <div>
            <b>Ratón</b>
            <span><kbd>Clic</kbd> poner / elegir</span>
            <span><kbd>Arrastrar</kbd> caminos y cercas seguidos, o mover lo que ya está puesto</span>
            <span><kbd>Shift</kbd>+<kbd>arrastrar</kbd> llenar un rectángulo de camino</span>
            <span><kbd>Clic der.</kbd> girar lo que traes · menú de lo que tocas</span>
            <span><kbd>Arrastrar clic der.</kbd> mover la cámara · <kbd>Rueda</kbd> zoom</span>
            <span><kbd>Clic de la rueda</kbd> cuentagotas: otro igual</span>
          </div>
          <div>
            <b>Teclado</b>
            <span><kbd>R</kbd> <kbd>E</kbd> <kbd>.</kbd> girar a la derecha · <kbd>Q</kbd> <kbd>,</kbd> a la izquierda</span>
            <span><kbd>M</kbd> mover · <kbd>Supr</kbd> guardar · <kbd>C</kbd> otro igual</span>
            <span><kbd>Ctrl</kbd>+<kbd>Z</kbd> deshacer · <kbd>Ctrl</kbd>+<kbd>Y</kbd> rehacer</span>
            <span><kbd>1</kbd>–<kbd>9</kbd> tomar de la barra · <kbd>Tab</kbd> categoría</span>
            <span><kbd>WASD</kbd> / flechas cámara · <kbd>+</kbd> <kbd>−</kbd> zoom · <kbd>F</kbd> a tu avatar</span>
            <span><kbd>G</kbd> rejilla · <kbd>H</kbd> esconder barra · <kbd>Esc</kbd> soltar / salir · <kbd>B</kbd> construir</span>
          </div>
        </div>
      )}
      {open && (
        <>
          <div className="bd-cats">
            <button type="button" className={cat === "all" ? "is-on" : ""} onClick={() => setCat("all")}>
              Todo
            </button>
            {cats.map((c) => (
              <button key={c.id} type="button" className={cat === c.id ? "is-on" : ""} onClick={() => setCat(c.id)}>
                {c.emoji} {c.name}
              </button>
            ))}
            {items.length > 12 && <input className="bd-search" value={q} placeholder="Buscar…" onChange={(e) => setQ(e.target.value)} />}
          </div>
          <div className="bd-items">
            {shown.map((f) => {
              const left = p.left(f.id);
              const on = p.placing?.id === f.id && p.placing.uid === undefined;
              return (
                <button key={f.id} type="button" className={`bd-item ${on ? "is-on" : ""} ${left <= 0 ? "is-off" : ""}`} disabled={left <= 0} onClick={() => p.onPick(f.id)} title={p.zone ? f.name : left > 0 ? `${f.name}: te quedan ${left}` : `${f.name}: ya pusiste todos`}>
                  <p.Thumb id={f.id} look={p.look} size={56} />
                  {!coarse && hotbar.indexOf(f.id) >= 0 && <i className="bd-key">{hotbar.indexOf(f.id) + 1}</i>}
                  <b>{f.name}</b>
                  <small>{p.zone ? "" : left > 0 ? `×${left}` : "puestos"}</small>
                </button>
              );
            })}
            {shown.length === 0 && (
              <p className="bd-empty">
                {items.length ? "Nada con ese nombre." : p.inFarm ? "Todavía no tienes nada para construir." : "Todavía no tienes muebles."}{" "}
                <button type="button" className="ht-link" onClick={p.onShop}>
                  {p.inFarm ? "Ve a la semillería" : "Ve a la tienda"}
                </button>
              </p>
            )}
          </div>
        </>
      )}
    </div>
    </FloatWin>
  );
}
