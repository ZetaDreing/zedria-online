import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";

// Selector de color libre (como en los programas de dibujo): cuadro de
// saturación/brillo, barra de tono, código hexadecimal y los últimos usados.

type HSV = { h: number; s: number; v: number };

const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));

export function hexToHsv(hex: string): HSV {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max ? d / max : 0, v: max };
}

export function hsvToHex({ h, s, v }: HSV): string {
  const f = (k: number) => {
    const t = (k + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(t, 4 - t, 1));
  };
  return `#${[f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("")}`;
}

const RECENT_KEY = "ht-colors-recent";
function loadRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x)).slice(0, 10) : [];
  } catch {
    return [];
  }
}
function saveRecent(hex: string) {
  try {
    const list = [hex, ...loadRecent().filter((x) => x !== hex)].slice(0, 10);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* sin almacenamiento: no pasa nada */
  }
}

/** Arrastre con el puntero sobre un elemento: da la posición 0–1 */
function useDrag(onPos: (x: number, y: number) => void, onEnd: () => void) {
  const el = useRef<HTMLDivElement>(null);
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const r = el.current!.getBoundingClientRect();
    onPos(clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height));
  };
  return {
    ref: el,
    onPointerDown: (e: RPointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      move(e);
    },
    onPointerMove: (e: RPointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
    },
    onPointerUp: onEnd,
    onPointerCancel: onEnd,
  };
}

export function ColorPicker({ value, onChange, onClose }: { value: string; onChange: (hex: string) => void; onClose: () => void }) {
  const [hsv, setHsv] = useState<HSV>(() => hexToHsv(value));
  const [text, setText] = useState(value);
  const [recent, setRecent] = useState(loadRecent);
  // Si el color cambia desde afuera (otra sugerencia), el selector lo sigue
  const last = useRef(value);
  useEffect(() => {
    if (value.toLowerCase() !== last.current.toLowerCase()) {
      last.current = value;
      setHsv(hexToHsv(value));
      setText(value);
    }
  }, [value]);

  const emit = (next: HSV) => {
    setHsv(next);
    const hex = hsvToHex(next);
    last.current = hex;
    setText(hex);
    onChange(hex);
  };
  const remember = () => {
    saveRecent(last.current);
    setRecent(loadRecent());
  };
  const sv = useDrag((x, y) => emit({ ...hsv, s: x, v: 1 - y }), remember);
  const hue = useDrag((x) => emit({ ...hsv, h: Math.min(359.9, x * 360) }), remember);

  const typed = (t: string) => {
    const v = t.trim().startsWith("#") ? t.trim() : `#${t.trim()}`;
    setText(t);
    if (/^#[0-9a-fA-F]{6}$/.test(v)) {
      const hex = v.toLowerCase();
      last.current = hex;
      setHsv(hexToHsv(hex));
      onChange(hex);
      saveRecent(hex);
      setRecent(loadRecent());
    }
  };
  const pick = (hex: string) => {
    last.current = hex;
    setHsv(hexToHsv(hex));
    setText(hex);
    onChange(hex);
  };

  const pure = hsvToHex({ h: hsv.h, s: 1, v: 1 });
  const cur = hsvToHex(hsv);
  return (
    <div className="ht-picker">
      <div className="ht-picker__sv" style={{ background: pure }} {...sv}>
        <div className="ht-picker__knob" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: cur }} />
      </div>
      <div className="ht-picker__hue" {...hue}>
        <div className="ht-picker__bar" style={{ left: `${(hsv.h / 360) * 100}%` }} />
      </div>
      <div className="ht-picker__row">
        <span className="ht-picker__now" style={{ background: cur }} />
        <input
          className="ht-picker__hex"
          value={text}
          maxLength={7}
          spellCheck={false}
          aria-label="Código del color"
          onChange={(e) => typed(e.target.value)}
          onBlur={() => setText(cur)}
        />
        <button type="button" className="ht-picker__ok" onClick={onClose}>
          Listo
        </button>
      </div>
      {recent.length > 0 && (
        <div className="ht-picker__recent">
          {recent.map((c) => (
            <button key={c} type="button" className="ht-picker__dot" style={{ background: c }} aria-label={`Usar ${c}`} onClick={() => pick(c)} />
          ))}
        </div>
      )}
    </div>
  );
}
