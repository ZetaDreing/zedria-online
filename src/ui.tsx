// Piezas de interfaz comunes: íconos de línea, capas (Escape cierra la de
// arriba) y la hoja que sube desde abajo.
import { useEffect, useRef, type ReactNode } from "react";
import { sfx } from "./sfx";

const PATHS: Record<string, ReactNode> = {
  home: (
    <>
      <path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-5.5H9v5.5H5.5A1.5 1.5 0 0 1 4 19z" />
    </>
  ),
  cards: (
    <>
      <rect x="6.5" y="3.5" width="11" height="17" rx="2" />
      <rect x="9" y="6.5" width="6" height="6" rx="1" />
    </>
  ),
  binder: (
    <>
      <rect x="4.5" y="3.5" width="15" height="17" rx="2" />
      <path d="M8.5 3.5v17M11.5 8h5M11.5 11.5h5" />
    </>
  ),
  deck: (
    <>
      <rect x="7.5" y="5.5" width="11" height="15" rx="2" />
      <path d="M5.5 17.5V5a1.5 1.5 0 0 1 1.5-1.5h9" />
    </>
  ),
  swords: (
    <>
      <path d="M3.5 3.5 6 4.3l8.4 8.4-1.7 1.7L4.3 6z" />
      <path d="M20.5 3.5 18 4.3l-8.4 8.4 1.7 1.7L19.7 6z" />
      <path d="m11.6 15.9 4.3-4.3M8.1 11.6l4.3 4.3M14.6 14.6l3 3M9.4 14.6l-3 3" />
      <circle cx="18.4" cy="18.4" r="1.2" />
      <circle cx="5.6" cy="18.4" r="1.2" />
    </>
  ),
  trophy: (
    <>
      <path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0z" />
      <path d="M7.5 6H4.5a3 3 0 0 0 3 4M16.5 6h3a3 3 0 0 1-3 4M12 13.5v3.5M8.5 20.5h7M9.5 17h5v3.5h-5z" />
    </>
  ),
  menu: <path d="M4.5 7h15M4.5 12h15M4.5 17h15" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="m15.5 15.5 4 4" />
    </>
  ),
  share: (
    <>
      <path d="M12 15V4M8 7.5 12 3.5l4 4" />
      <path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v6A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H16" />
    </>
  ),
  close: <path d="m6 6 12 12M18 6 6 18" />,
  chevron: <path d="m9.5 5.5 6.5 6.5-6.5 6.5" />,
  back: <path d="M14.5 5.5 8 12l6.5 6.5" />,
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      <path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6M12 16.8v.2" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </>
  ),
  logout: (
    <>
      <path d="M14 4.5H7A1.5 1.5 0 0 0 5.5 6v12A1.5 1.5 0 0 0 7 19.5h7M10.5 12H20M16.5 8.5 20 12l-3.5 3.5" />
    </>
  ),
  pack: (
    <>
      <path d="M6 3.5h12l-1 2 1 2v13H6v-13l1-2z" />
      <path d="M9 11.5h6M9 14.5h4" />
    </>
  ),
  layers: (
    <>
      <path d="m12 4 8.5 4.5L12 13 3.5 8.5z" />
      <path d="m3.5 12.5 8.5 4.5 8.5-4.5M3.5 16.5 12 21l8.5-4.5" />
    </>
  ),
  sort: (
    <>
      <path d="M7 4.5v15M4 16.5l3 3 3-3M17 19.5v-15M14 7.5l3-3 3 3" />
    </>
  ),
  bolt: <path d="M13.5 3 6 13.5h5.5L10.5 21 18 10.5h-5.5z" />,
  flag: (
    <>
      <path d="M6 21V4M6 4.5h11l-2 4 2 4H6" />
    </>
  ),
  robot: (
    <>
      <rect x="5" y="8" width="14" height="11" rx="3" />
      <path d="M12 8V4.5M9.5 13h.01M14.5 13h.01M9.5 16h5" />
      <circle cx="12" cy="4" r="1" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="9" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0M15 6.2a3 3 0 0 1 0 5.6M17 14a5.5 5.5 0 0 1 3.5 5" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  zoom: (
    <>
      <path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  volume: (
    <>
      <path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    </>
  ),
  mute: (
    <>
      <path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z" />
      <path d="m16 9.5 5 5M21 9.5l-5 5" />
    </>
  ),
  swap: (
    <>
      <path d="M4.5 8.5h13l-3.5-3.5" />
      <path d="M19.5 15.5h-13l3.5 3.5" />
    </>
  ),
  shop: (
    <>
      <path d="M4 9.5 5.5 4.5h13L20 9.5" />
      <path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" />
      <path d="M5.5 11.5v8h13v-8M10 19.5v-4.5h4v4.5" />
    </>
  ),
  coin: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M14.5 9.2c-.6-.8-1.5-1.2-2.5-1.2-1.5 0-2.6.8-2.6 2s1.1 1.6 2.6 2 2.6.8 2.6 2-1.1 2-2.6 2c-1 0-2-.4-2.6-1.2M12 6.5V8M12 16v1.5" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  fish: (
    <>
      <path d="M3 12c3-4.5 7.5-6 11.5-4.5L21 5v14l-6.5-2.5C10.5 18 6 16.5 3 12z" />
      <circle cx="8" cy="11" r="0.8" />
    </>
  ),
  sprout: (
    <>
      <path d="M12 21v-9" />
      <path d="M12 12c0-4 -3-6.5-7-6.5 0 4 3 6.5 7 6.5z" />
      <path d="M12 14c0-3.5 2.6-6 6.5-6 0 3.5-2.6 6-6.5 6z" />
      <path d="M7 21h10" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6L12 3z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
    </>
  ),
  pick: (
    <>
      <path d="M4 7.5C8 3.5 14 3 19.5 5.5 15.5 5 11 5.8 8.2 8.6" />
      <path d="M11 6.5 19 20" />
    </>
  ),
  map: (
    <>
      <path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20V6.5z" />
      <path d="M9 4v13.5M15 6.5V20" />
    </>
  ),
};

export function Ico({ name, size = 24, className = "", stroke = 1.8 }: { name: keyof typeof PATHS | string; size?: number; className?: string; stroke?: number }) {
  return (
    <svg
      className={`ui-ico ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {PATHS[name] ?? PATHS.cards}
    </svg>
  );
}

// ════════════════════ Hoja y capa ════════════════════

/** Capa a pantalla completa con Escape para cerrar y sin scroll de fondo */
/** Capas abiertas, de la de abajo a la de arriba (Escape cierra solo la de arriba) */
const layerStack: Array<{ id: number; close: () => void }> = [];
let layerSeq = 0;
/** Overflow del body antes de abrir la primera capa */
let bodyOverflow = "";

/** Sonido al abrir una capa: hoja normal, ficha de carta, carta en grande o nada */
export type LayerSound = "open" | "card" | "zoom" | "none";

export function Layer({ children, onClose, className = "", sound = "open" }: { children: ReactNode; onClose: () => void; className?: string; sound?: LayerSound }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const id = ++layerSeq;
    if (!layerStack.length) {
      bodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    layerStack.push({ id, close: () => closeRef.current() });
    if (sound === "open") sfx.open();
    else if (sound === "card") sfx.cardOpen();
    else if (sound === "zoom") sfx.zoom();
    ref.current?.focus();
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Solo la capa de arriba responde, y una sola vez por tecla
      if (layerStack[layerStack.length - 1]?.id !== id) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      closeRef.current();
    };
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("keydown", esc);
      const k = layerStack.findIndex((l) => l.id === id);
      if (k >= 0) layerStack.splice(k, 1);
      // Al cerrar la última capa, la página vuelve a poder moverse
      if (!layerStack.length) document.body.style.overflow = bodyOverflow;
      if (sound !== "none") sfx.close();
    };
  }, []);
  return (
    <div ref={ref} className={`ui-layer ${className}`} role="dialog" aria-modal tabIndex={-1}>
      {children}
    </div>
  );
}

/** Hoja que sube desde abajo, con fondo que cierra al tocarlo */
export function Sheet({ title, children, onClose }: { title?: string; children: ReactNode; onClose: () => void }) {
  return (
    <Layer onClose={onClose} className="ui-sheet-layer">
      <button type="button" className="ui-scrim" aria-label="Cerrar" onClick={onClose} />
      <div className="ui-sheet">
        <span className="ui-sheet__grip" aria-hidden />
        {title && <h2 className="ui-sheet__title">{title}</h2>}
        <div className="ui-sheet__body">{children}</div>
      </div>
    </Layer>
  );
}

/** Botón redondo de cerrar, flotando abajo al centro */
export function CloseFab({ onClose, label = "Cerrar" }: { onClose: () => void; label?: string }) {
  return (
    <button type="button" className="ui-close-fab" onClick={onClose} aria-label={label}>
      <Ico name="close" size={30} stroke={1.6} />
    </button>
  );
}

