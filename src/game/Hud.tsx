// Interfaz de juego (estilo MMO) de Zedria Online: marco del jugador arriba a la
// izquierda, minimapa y misiones arriba a la derecha, chat flotante abajo a la
// izquierda, barra de acciones con teclas (1…9) y el menú del juego (I, C, L, M…).
// Las ventanas son de pergamino, no tapan el juego, se arrastran del título y se
// cierran con Esc. En celular todo se acomoda: menú en un botón y ventanas grandes.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Layer } from "../ui";

// ════════════════════ ventanas que se mueven y cambian de tamaño ════════════════════

/** Lugar y tamaño de una ventana (h = null: tan alta como su contenido) */
export interface FRect {
  x: number;
  y: number;
  w: number;
  h: number | null;
}
/** Celular parado (angosto) o acostado (chaparro): las ventanas van centradas, sin arrastrar. Igual que el CSS */
export const PHONE_MQ = "(max-width: 700px), (max-height: 500px) and (orientation: landscape)";
const isMobile = () => typeof window !== "undefined" && typeof matchMedia === "function" && matchMedia(PHONE_MQ).matches;
/** ¿Es celular? (se actualiza si giras el teléfono) */
export function usePhone(): boolean {
  const [on, setOn] = useState(isMobile);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia(PHONE_MQ);
    const f = () => setOn(mq.matches);
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  return on;
}
/** La de hasta arriba (la última que tocaste) */
let zTop = 40;

function clampRect(r: FRect, min: { w: number; h: number }): FRect {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.max(min.w, Math.min(r.w, vw - 8));
  const h = r.h === null ? null : Math.max(min.h, Math.min(r.h, vh - 8));
  // Siempre queda a la vista al menos el título
  const x = Math.max(-(w - 90), Math.min(r.x, vw - 90));
  const y = Math.max(0, Math.min(r.y, vh - 44));
  return { x, y, w, h };
}

function loadRect(id: string): FRect | null {
  try {
    const v = JSON.parse(localStorage.getItem(`fw:${id}`) ?? "null");
    if (v && typeof v.x === "number" && typeof v.y === "number" && typeof v.w === "number") return { x: v.x, y: v.y, w: v.w, h: typeof v.h === "number" ? v.h : null };
  } catch {
    /* nada */
  }
  return null;
}

/**
 * Lo de mover y estirar una ventana: arrástrala del título, estírala de la esquina
 * de abajo a la derecha. Se acuerda de dónde la dejaste (en este navegador).
 */
export function useFloat(id: string, def: (vw: number, vh: number) => FRect, min = { w: 260, h: 140 }, ext?: React.RefObject<HTMLElement>) {
  const own = useRef<HTMLElement>(null);
  const ref = (ext ?? own) as React.RefObject<HTMLElement>;
  const [r, setR] = useState<FRect>(() => clampRect(loadRect(id) ?? def(window.innerWidth, window.innerHeight), min));
  const rr = useRef(r);
  rr.current = r;
  const [z, setZ] = useState(() => ++zTop);
  const [mini, setMini] = useState(false);
  const op = useRef<{ kind: "move" | "size"; x: number; y: number; r: FRect } | null>(null);
  useEffect(() => {
    const on = () => setR((v) => clampRect(v, min));
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const save = () => {
    try {
      localStorage.setItem(`fw:${id}`, JSON.stringify(rr.current));
    } catch {
      /* nada */
    }
  };
  const front = () => {
    if (z !== zTop) setZ(++zTop);
  };
  const begin = (kind: "move" | "size") => (e: React.PointerEvent) => {
    if (isMobile() || e.button > 0) return;
    if (kind === "move" && (e.target as HTMLElement).closest("button, input, select, textarea, a")) return;
    e.preventDefault();
    e.stopPropagation();
    const el = ref.current;
    const cur = { ...rr.current, h: rr.current.h ?? (el ? el.offsetHeight : 300) };
    op.current = { kind, x: e.clientX, y: e.clientY, r: kind === "size" ? cur : rr.current };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const o = op.current;
    if (!o) return;
    const dx = e.clientX - o.x;
    const dy = e.clientY - o.y;
    if (o.kind === "move") setR(clampRect({ ...o.r, x: o.r.x + dx, y: o.r.y + dy }, min));
    else setR(clampRect({ ...o.r, w: o.r.w + dx, h: (o.r.h ?? 300) + dy }, min));
  };
  const end = () => {
    if (op.current) save();
    op.current = null;
  };
  const reset = () => {
    try {
      localStorage.removeItem(`fw:${id}`);
    } catch {
      /* nada */
    }
    setR(clampRect(def(window.innerWidth, window.innerHeight), min));
  };
  const style: React.CSSProperties = isMobile()
    ? { zIndex: z }
    : { left: r.x, top: r.y, width: r.w, height: mini ? undefined : (r.h ?? undefined), maxHeight: `calc(100dvh - ${Math.max(0, r.y) + 8}px)`, zIndex: z };
  const handlers = (kind: "move" | "size") => ({ onPointerDown: begin(kind), onPointerMove: move, onPointerUp: end, onPointerCancel: end });
  return { ref, style, mini, setMini, front, reset, head: handlers("move"), grip: handlers("size") };
}

/** Para que los toques en una ventana no le lleguen al juego de abajo */
const swallow = {
  onPointerDown: (e: React.SyntheticEvent) => e.stopPropagation(),
  onPointerUp: (e: React.SyntheticEvent) => e.stopPropagation(),
  onClick: (e: React.SyntheticEvent) => e.stopPropagation(),
  onWheel: (e: React.SyntheticEvent) => e.stopPropagation(),
  onContextMenu: (e: React.SyntheticEvent) => e.stopPropagation(),
};

/**
 * Ventana flotante de herramientas (construir, pintar el piso, las mesas del
 * casino, la mochila de la mina…): se mueve, se estira, se dobla y no tapa el juego.
 * En celular se pega abajo y se puede doblar.
 */
export function FloatWin({
  id,
  title,
  sub,
  icon,
  def,
  min,
  onClose,
  actions,
  className = "",
  boxRef,
  label,
  children,
}: {
  id: string;
  title: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  def: (vw: number, vh: number) => FRect;
  min?: { w: number; h: number };
  onClose?: () => void;
  actions?: ReactNode;
  className?: string;
  boxRef?: React.RefObject<HTMLElement>;
  label?: string;
  children: ReactNode;
}) {
  const f = useFloat(id, def, min, boxRef);
  return (
    <section ref={f.ref as React.RefObject<HTMLElement>} className={`fw ${f.mini ? "is-min" : ""} ${className}`} style={f.style} aria-label={label} onPointerDownCapture={f.front} {...swallow}>
      <header className="fw-head" {...f.head} onDoubleClick={() => f.setMini((v) => !v)} title="Arrástrala para moverla · doble clic: doblar">
        {icon ? <span className="fw-icon">{icon}</span> : null}
        <div className="fw-title">
          <b>{title}</b>
          {sub ? <small>{sub}</small> : null}
        </div>
        {actions}
        <button type="button" className="fw-btn" onClick={() => f.setMini((v) => !v)} title={f.mini ? "Desdoblar" : "Doblar"} aria-label={f.mini ? "Desdoblar" : "Doblar"}>
          {f.mini ? "▢" : "–"}
        </button>
        {onClose && (
          <button type="button" className="fw-btn is-x" onClick={onClose} title="Cerrar" aria-label="Cerrar">
            ✕
          </button>
        )}
      </header>
      {!f.mini && <div className="fw-body">{children}</div>}
      {!f.mini && <span className="fw-grip" {...f.grip} title="Estirar" aria-hidden />}
    </section>
  );
}

// ════════════════════ ventanas del juego (menús) ════════════════════

const GW_W = { sm: 440, md: 620, lg: 900, xl: 1180 };

export function GameWindow({
  id,
  title,
  icon,
  hotkey,
  size = "md",
  onClose,
  children,
}: {
  id: string;
  title: string;
  icon?: string;
  hotkey?: string;
  size?: "sm" | "md" | "lg" | "xl";
  onClose: () => void;
  children: ReactNode;
}) {
  const f = useFloat(
    `gw:${id}`,
    (vw, vh) => {
      const w = Math.min(GW_W[size], vw - 24);
      const h = Math.min(Math.round(vh * 0.84), size === "sm" ? 560 : 820);
      return { x: Math.round((vw - w) / 2), y: Math.max(8, Math.round((vh - h) / 2)), w, h: size === "sm" ? null : h };
    },
    { w: 300, h: 200 },
  );
  return (
    <Layer onClose={onClose} className="ui-sheet-layer gw-layer">
      <div ref={f.ref as React.RefObject<HTMLDivElement>} className={`ui-sheet gw is-${size}`} style={f.style} onPointerDownCapture={f.front}>
        <div className="gw-head" {...f.head} title="Arrástrala para moverla">
          <h2 className="ui-sheet__title gw-title">
            {icon && <span className="gw-title__i">{icon}</span>}
            {title}
          </h2>
          {hotkey && <kbd className="gw-key">{hotkey}</kbd>}
          <button type="button" className="gw-x" onClick={onClose} aria-label="Cerrar" title="Cerrar (Esc)">
            ✕
          </button>
        </div>
        <div className="ui-sheet__body gw-body">{children}</div>
        <span className="fw-grip gw-grip" {...f.grip} title="Estirar" aria-hidden />
      </div>
    </Layer>
  );
}

// ════════════════════ marco del jugador ════════════════════

export function PlayerFrame({
  portrait,
  name,
  place,
  sub,
  coins,
  cur,
  pending,
  daily,
  onDaily,
  onPortrait,
  extra,
  stamina,
  running,
  vitals,
}: {
  portrait: ReactNode;
  name: string;
  place: string;
  sub: ReactNode;
  coins: number | null;
  cur: string;
  pending?: string | null;
  daily?: number | null;
  onDaily?: () => void;
  onPortrait: () => void;
  extra?: ReactNode;
  /** Aguante (0…100) para correr */
  stamina?: number;
  running?: boolean;
  /** Barras de vida y estamina del aventurero */
  vitals?: ReactNode;
}) {
  return (
    <div className="hud-me" onPointerDown={stop} onPointerUp={stop} onClick={stop}>
      <button type="button" className="hud-me__face" onClick={onPortrait} title="Tu personaje (C)">
        {portrait}
      </button>
      <div className="hud-me__info">
        <b className="hud-me__name">{name}</b>
        <span className="hud-me__coins" title={pending ?? ""}>
          <i aria-hidden>🪙</i> {coins === null ? "—" : coins.toLocaleString("es-MX")} <small>{cur}</small>
          {pending ? <em>{pending}</em> : null}
        </span>
        <span className="hud-me__place">
          <b>{place}</b>
          <small>{sub}</small>
        </span>
        {vitals}
        {stamina !== undefined && stamina < 100 && (
          <span className={`hud-me__stam ${running ? "is-run" : ""} ${stamina < 35 ? "is-low" : ""}`} title="Aguante para correr (Shift)">
            <i style={{ width: `${stamina}%` }} />
          </span>
        )}
      </div>
      {daily ? (
        <button type="button" className="hud-me__daily" onClick={onDaily} title="Recompensa de hoy">
          🎁 <small>+{daily.toLocaleString("es-MX")}</small>
        </button>
      ) : null}
      {extra}
    </div>
  );
}

// ════════════════════ arriba a la derecha: botones, minimapa y misiones ════════════════════

export interface HudTool {
  id: string;
  icon: ReactNode;
  label: string;
  key?: string;
  on?: boolean;
  onClick: () => void;
}

export function HudTools({ tools }: { tools: HudTool[] }) {
  // En celular van guardados en un solo botón
  const [open, setOpen] = useState(false);
  return (
    <div className={`hud-tools ${open ? "is-open" : ""}`} onPointerDown={stop} onPointerUp={stop} onClick={stop}>
      <button type="button" className={`hud-tool hud-tools__tog ${open ? "is-on" : ""}`} onClick={() => setOpen((v) => !v)} aria-label="Opciones" aria-expanded={open}>
        ⚙️
      </button>
      {tools.map((t) => (
        <button key={t.id} type="button" className={`hud-tool ${t.on ? "is-on" : ""}`} onClick={t.onClick} title={t.key ? `${t.label} (${t.key})` : t.label} aria-label={t.label}>
          {t.icon}
        </button>
      ))}
    </div>
  );
}

export interface TrackQuest {
  id: string;
  icon: string;
  title: string;
  desc: string;
  n: number;
  goal: number;
  claimed: boolean;
}

export function QuestTracker({ list, onOpen }: { list: TrackQuest[]; onOpen: () => void }) {
  const [open, setOpen] = useState(() => {
    try {
      const v = localStorage.getItem("hud-qt");
      // En celular empieza doblado (ocupa mucho); en PC, abierto
      return v === null ? !matchMedia(PHONE_MQ).matches : v !== "0";
    } catch {
      return true;
    }
  });
  const toggle = () => {
    setOpen((v) => {
      try {
        localStorage.setItem("hud-qt", v ? "0" : "1");
      } catch {
        /* nada */
      }
      return !v;
    });
  };
  const done = list.filter((q) => !q.claimed && q.n >= q.goal).length;
  return (
    <div className={`hud-qt ${open ? "is-open" : ""}`} onPointerDown={stop} onPointerUp={stop} onClick={stop}>
      <div className="hud-qt__head">
        <button type="button" className="hud-qt__title" onClick={onOpen} title="Diario de misiones (L)">
          📜 Misiones {done > 0 ? <i className="hud-badge">{done}</i> : null}
        </button>
        <button type="button" className="hud-qt__fold" onClick={toggle} aria-label={open ? "Ocultar misiones" : "Ver misiones"}>
          {open ? "–" : "+"}
        </button>
      </div>
      {open &&
        list.map((q) => {
          const ok = q.n >= q.goal;
          return (
            <button key={q.id} type="button" className={`hud-qt__q ${q.claimed ? "is-claimed" : ok ? "is-done" : ""}`} onClick={onOpen}>
              <b>
                <i>{q.icon}</i> {q.title}
              </b>
              <small>{q.claimed ? "Cobrada" : ok ? "¡Lista! Cóbrala con la Capitana Ilse" : q.desc}</small>
              {!q.claimed && (
                <span className="hud-qt__bar">
                  <i style={{ width: `${Math.min(100, (q.n / Math.max(1, q.goal)) * 100)}%` }} />
                  <em>
                    {Math.min(q.n, q.goal)}/{q.goal}
                  </em>
                </span>
              )}
            </button>
          );
        })}
    </div>
  );
}

// ════════════════════ chat flotante ════════════════════

export function ChatFeed({ log, onOpen }: { log: Array<{ who: string; text: string; at: number; sys?: boolean; kind?: string }>; onOpen: () => void }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((x) => x + 1), 2000);
    return () => window.clearInterval(id);
  }, []);
  const now = Date.now();
  const last = log.slice(-6).filter((l) => now - l.at < 45_000);
  if (!last.length) return null;
  return (
    <button type="button" className="hud-feed" onClick={onOpen} onPointerDown={stop} onPointerUp={stop} title="Ver todo el chat (Enter para escribir)">
      {last.map((l, i) => (
        <p key={`${l.at}-${i}`} className={`${l.sys ? "is-sys" : ""} ${l.kind ? `is-${l.kind}` : ""}`} style={{ opacity: Math.max(0.25, 1 - Math.max(0, now - l.at - 25_000) / 20_000) }}>
          {l.sys ? null : <b>{l.who}:</b>} {l.text}
        </p>
      ))}
    </button>
  );
}

// ════════════════════ barra de abajo: chat, acciones y menú ════════════════════

export interface HudAction {
  id: string;
  icon: ReactNode;
  label: string;
  on?: boolean;
  badge?: string | number | null;
  disabled?: boolean;
  /** «gesture»: en celular se juntan en un solo botón */
  group?: "gesture";
  onClick: () => void;
}

export interface HudMenuItem {
  id: string;
  icon: string;
  label: string;
  key?: string;
  on?: boolean;
  badge?: number | string | null;
  onClick: () => void;
}

export function HudBar({ chat, actions, menu, actionsTitle }: { chat: ReactNode; actions: HudAction[]; menu: HudMenuItem[]; actionsTitle?: string }) {
  const [more, setMore] = useState(false);
  // Celular: el chat y los gestos se abren con su botón (si no, no estorban)
  const [talk, setTalk] = useState(false);
  const [ges, setGes] = useState(false);
  const chatBox = useRef<HTMLDivElement>(null);
  const badge = menu.some((m) => m.badge);
  const gestures = actions.filter((a) => a.group === "gesture");
  useEffect(() => {
    if (talk) chatBox.current?.querySelector("input")?.focus();
  }, [talk]);
  return (
    <div className={`hud-bar ${talk ? "is-chat" : ""}`}>
      <div
        className="hud-bar__chat"
        ref={chatBox}
        onBlur={(e) => {
          // Al salir del chat sin nada escrito, se vuelve a guardar
          const box = e.currentTarget;
          if (box.contains(e.relatedTarget as Node | null)) return;
          setTimeout(() => {
            if (!box.contains(document.activeElement) && !box.querySelector("input")?.value) setTalk(false);
          }, 120);
        }}
      >
        {chat}
      </div>
      <button type="button" className={`hud-mb hud-mb--chat ${talk ? "is-on" : ""}`} onClick={() => (setGes(false), setTalk((v) => !v))} aria-label="Chat">
        💬
      </button>
      {gestures.length > 0 && (
        <button type="button" className={`hud-mb hud-mb--ges ${ges ? "is-on" : ""}`} onClick={() => (setTalk(false), setGes((v) => !v))} aria-label="Gestos">
          👋
        </button>
      )}
      {ges && (
        <>
          <div className="hud-more__bg hud-ges__bg" onClick={() => setGes(false)} />
          <div className="hud-ges" role="toolbar" aria-label="Gestos">
            {gestures.map((a) => (
              <button key={a.id} type="button" className={a.on ? "is-on" : ""} onClick={() => (setGes(false), a.onClick())}>
                <span>{a.icon}</span>
                <small>{a.label}</small>
              </button>
            ))}
          </div>
        </>
      )}
      <div className="hud-acts" role="toolbar" aria-label={actionsTitle ?? "Acciones"}>
        {actions.map((a, i) => (
          <button key={a.id} type="button" className={`hud-act ${a.on ? "is-on" : ""} ${a.group === "gesture" ? "is-gesture" : ""}`} disabled={a.disabled} onClick={a.onClick} title={i < 9 ? `${a.label} (${i + 1})` : a.label}>
            <span className="hud-act__i">{a.icon}</span>
            <span className="hud-act__l">{a.label}</span>
            {i < 9 && <kbd>{i + 1}</kbd>}
            {a.badge ? <i className="hud-badge">{a.badge}</i> : null}
          </button>
        ))}
      </div>
      <nav className="hud-menu" aria-label="Menú del juego">
        {menu.map((m) => (
          <button key={m.id} type="button" className={`hud-menu__b ${m.on ? "is-on" : ""}`} onClick={m.onClick} title={m.key ? `${m.label} (${m.key})` : m.label}>
            <span className="hud-menu__i">{m.icon}</span>
            <span className="hud-menu__l">{m.label}</span>
            {m.key && <kbd>{m.key}</kbd>}
            {m.badge ? <i className="hud-badge">{m.badge}</i> : null}
          </button>
        ))}
      </nav>
      {/* Celular: el menú cabe en un botón */}
      <button type="button" className={`hud-more ${more ? "is-on" : ""}`} onClick={() => setMore((v) => !v)} aria-label="Menú">
        ☰{badge ? <i className="hud-badge">!</i> : null}
      </button>
      {more && (
        <>
          <div className="hud-more__bg" onClick={() => setMore(false)} />
          <div className="hud-more__grid">
            {menu.map((m) => (
              <button
                key={m.id}
                type="button"
                className={m.on ? "is-on" : ""}
                onClick={() => {
                  setMore(false);
                  m.onClick();
                }}
              >
                <span>{m.icon}</span>
                <small>{m.label}</small>
                {m.badge ? <i className="hud-badge">{m.badge}</i> : null}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ════════════════════ menú del juego (Esc) ════════════════════

export function GameMenu({
  rows,
  keys,
}: {
  rows: Array<{ icon: string; label: string; sub?: string; on?: boolean; onClick: () => void; danger?: boolean }>;
  keys: Array<[string, string]>;
}) {
  return (
    <div className="gm">
      <div className="gm-rows">
        {rows.map((r) => (
          <button key={r.label} type="button" className={`gm-row ${r.on ? "is-on" : ""} ${r.danger ? "is-danger" : ""}`} onClick={r.onClick}>
            <span className="gm-row__i">{r.icon}</span>
            <span className="gm-row__t">
              <b>{r.label}</b>
              {r.sub && <small>{r.sub}</small>}
            </span>
          </button>
        ))}
      </div>
      <h3 className="gm-h">Teclas</h3>
      <div className="gm-keys">
        {keys.map(([k, what]) => (
          <span key={k + what}>
            <kbd>{k}</kbd> {what}
          </span>
        ))}
      </div>
    </div>
  );
}

const stop = (e: React.SyntheticEvent) => e.stopPropagation();

// ════════════════════ joystick (celular) ════════════════════

/** Joystick para caminar con el dedo; empujado hasta la orilla, corre */
export function Joystick({ onDir }: { onDir: (d: [number, number] | null, run: boolean) => void }) {
  const [knob, setKnob] = useState<[number, number] | null>(null);
  const base = useRef<HTMLDivElement>(null);
  const last = useRef("");
  const R = 46;
  const move = (e: React.PointerEvent) => {
    const el = base.current;
    if (!el) return;
    const b = el.getBoundingClientRect();
    let x = e.clientX - (b.left + b.width / 2);
    let y = e.clientY - (b.top + b.height / 2);
    const d = Math.hypot(x, y);
    if (d > R) (x = (x / d) * R), (y = (y / d) * R);
    setKnob([x, y]);
    if (d < 12) {
      if (last.current) (last.current = ""), onDir(null, false);
      return;
    }
    // 8 direcciones de la pantalla → casillas (arriba = [-1,-1], derecha = [1,-1]…)
    const sec = Math.round(Math.atan2(y, x) / (Math.PI / 4));
    const MAP: Record<string, [number, number]> = { "0": [1, -1], "1": [1, 0], "2": [1, 1], "3": [0, 1], "4": [-1, 1], "-4": [-1, 1], "-3": [-1, 0], "-2": [-1, -1], "-1": [0, -1] };
    const dir = MAP[String(sec)] ?? [1, -1];
    const run = d >= R * 0.85;
    const key = `${dir}|${run}`;
    if (key !== last.current) {
      last.current = key;
      onDir(dir, run);
    }
  };
  const end = () => {
    setKnob(null);
    last.current = "";
    onDir(null, false);
  };
  return (
    <div
      ref={base}
      className={`hud-joy ${knob ? "is-on" : ""}`}
      onPointerDown={(e) => {
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={(e) => knob && move(e)}
      onPointerUp={(e) => (e.stopPropagation(), end())}
      onPointerCancel={end}
      onClick={(e) => e.stopPropagation()}
      aria-label="Joystick para caminar"
    >
      <span className="hud-joy__knob" style={knob ? { transform: `translate(${knob[0]}px, ${knob[1]}px)` } : undefined} />
    </div>
  );
}

// ════════════════════ aviso: gira el teléfono ════════════════════

/**
 * Ícono en pixel art: un teléfono acostado y la flecha de girar. Cada letra es
 * un pixel: o = contorno, s = pantalla, h = brillo, a = flecha.
 */
const ROTATE_ART = [
  "....aaaa..........",
  "...a....a.........",
  "..a......a........",
  "..a.....aaa.......",
  "..a......a........",
  "..................",
  "oooooooooooooooo..",
  "osssssssssssssso..",
  "oshhssssssssssso.o",
  "oshsssssssssssso.o",
  "osssssssssssssso.o",
  "osssssssssssssso..",
  "oooooooooooooooo..",
];
const ROTATE_COL: Record<string, string> = { o: "#120c07", s: "#5a7a8a", h: "#a8d8e8", a: "#ffd76a" };

function RotateIcon() {
  const w = ROTATE_ART[0].length;
  const h = ROTATE_ART.length;
  return (
    <svg className="rot-hint__art" viewBox={`0 0 ${w} ${h}`} width={w * 6} height={h * 6} shapeRendering="crispEdges" aria-hidden>
      {ROTATE_ART.flatMap((row, y) =>
        [...row].map((c, x) => (ROTATE_COL[c] ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={ROTATE_COL[c]} /> : null)),
      )}
    </svg>
  );
}

/** ¿Teléfono parado? (pantalla táctil, angosta y más alta que ancha) */
const PORTRAIT_MQ = "(orientation: portrait) and (max-width: 700px) and (pointer: coarse)";

/**
 * Pide girar el teléfono cuando el lugar se juega mejor acostado (la mina).
 * Se puede seguir así: no vuelve a salir en esta visita.
 */
export function RotateHint({ need, place }: { need: boolean; place: string }) {
  const [portrait, setPortrait] = useState(() => typeof matchMedia === "function" && matchMedia(PORTRAIT_MQ).matches);
  const [skip, setSkip] = useState(() => {
    try {
      return sessionStorage.getItem("rot-hint-skip") === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia(PORTRAIT_MQ);
    const on = () => setPortrait(mq.matches);
    mq.addEventListener("change", on);
    window.addEventListener("resize", on);
    return () => {
      mq.removeEventListener("change", on);
      window.removeEventListener("resize", on);
    };
  }, []);
  if (!need || !portrait || skip) return null;
  const orient = (screen as Screen & { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
  const canLock = !!orient?.lock && !!document.documentElement.requestFullscreen;
  const lockNow = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      await orient?.lock?.("landscape");
    } catch {
      /* el navegador no deja: que la gire a mano */
    }
  };
  const keep = () => {
    setSkip(true);
    try {
      sessionStorage.setItem("rot-hint-skip", "1");
    } catch {
      /* sin almacenamiento: solo por ahora */
    }
  };
  return (
    <div className="rot-hint" role="dialog" aria-label="Gira tu teléfono" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      <div className="rot-hint__card">
        <RotateIcon />
        <b>Gira tu teléfono</b>
        <p>{place} se juega mejor acostado: ves más del mapa y los botones no tapan la pelea.</p>
        <small>¿No gira? Quita el bloqueo de rotación de tu teléfono.</small>
        <div className="rot-hint__btns">
          {canLock && (
            <button type="button" className="cas-btn is-main" onClick={() => void lockNow()}>
              Girar a pantalla completa
            </button>
          )}
          <button type="button" className="cas-btn" onClick={keep}>
            Seguir en vertical
          </button>
        </div>
      </div>
    </div>
  );
}
