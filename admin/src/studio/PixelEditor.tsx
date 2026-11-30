// Editor de pixel art del Estudio del club: lápiz, borrador, cubeta, gotero,
// espejo, «doble pixel», deshacer, importar un PNG y vista previa con color.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Brush, Droplet, Eraser, FlipHorizontal2, Grid3x3, PaintBucket, Redo2, Undo2, Upload, X, ZoomIn, ZoomOut } from "lucide-react";
import { PALETTE } from "@/hotel/catalog";
import { ART_MAX_CHARS } from "../studio";

type Tool = "pen" | "eraser" | "fill" | "picker";

export interface PixelEditorProps {
  title: string;
  width: number;
  height: number;
  /** Imagen de inicio (data URL o dirección); null = en blanco */
  initial: string | null;
  /** Dibujo de guía debajo (no se guarda): silueta, rombo del piso… */
  guide?: (g: CanvasRenderingContext2D, w: number, h: number) => void;
  /** Hoja de cuadros (ropa): líneas cada cuadro y el espejo es por cuadro */
  cells?: { w: number; h: number };
  /** La imagen se pinta del color que elija el jugador (se trabaja en grises) */
  tintable?: boolean;
  /** Muebles: se puede cambiar el alto (crece hacia arriba) */
  heightRange?: { min: number; max: number };
  /** Empezar con «doble pixel» (el avatar se dibuja así) */
  doublePixel?: boolean;
  onSave: (dataUrl: string) => void;
  onClose: () => void;
}

const GRAYS = ["#ffffff", "#e2e2e2", "#b4b4b4", "#8a8a8a", "#3a3440"];
const BASICS = [
  "#000000", "#2b2b2b", "#5f574f", "#8a8a8a", "#c2c3c7", "#fff1e8",
  "#7e2553", "#be4a2f", "#d64545", "#e8833a", "#f2d16b", "#ffec27",
  "#3fa34d", "#2a7a4b", "#33c3c3", "#3a7bd5", "#29366f", "#7d4cdb",
  "#e86fb0", "#f6d5b8", "#e0ac83", "#b97a4f", "#7a4a2c", "#6b4226",
];

const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
const rgb = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, fail) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => fail(new Error("No se pudo abrir la imagen"));
    i.src = src;
  });
}

/** Pixeles de una imagen en un lienzo de w×h (pegada abajo al centro si es de otro tamaño) */
function pixelsOf(im: HTMLImageElement, w: number, h: number): Uint8ClampedArray {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  if (im.naturalWidth === w && im.naturalHeight === h) g.drawImage(im, 0, 0);
  else {
    let s = Math.min(w / im.naturalWidth, h / im.naturalHeight);
    if (s >= 1) s = Math.floor(s);
    const dw = Math.round(im.naturalWidth * s);
    const dh = Math.round(im.naturalHeight * s);
    g.drawImage(im, Math.floor((w - dw) / 2), h - dh, dw, dh);
  }
  return g.getImageData(0, 0, w, h).data;
}

export default function PixelEditor(p: PixelEditorProps) {
  const [w] = useState(p.width);
  const [h, setH] = useState(p.height);
  const px = useRef<Uint8ClampedArray>(new Uint8ClampedArray(p.width * p.height * 4));
  const undo = useRef<Uint8ClampedArray[]>([]);
  const redo = useRef<Uint8ClampedArray[]>([]);
  const [ver, setVer] = useState(0);
  const bump = () => setVer((v) => v + 1);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState(p.tintable ? GRAYS[1] : "#3a7bd5");
  const [big, setBig] = useState(!!p.doublePixel);
  const [mirror, setMirror] = useState(false);
  const [grid, setGrid] = useState(true);
  const [showGuide, setShowGuide] = useState(true);
  const [tint, setTint] = useState(8);
  const [err, setErr] = useState("");
  const fit = Math.max(2, Math.min(32, Math.floor(Math.min(620 / w, 500 / p.height))));
  const [zoom, setZoom] = useState(fit);
  const view = useRef<HTMLCanvasElement>(null);
  const prev = useRef<HTMLCanvasElement>(null);
  const last = useRef<[number, number] | null>(null);

  // Imagen de inicio
  useEffect(() => {
    if (!p.initial) return;
    let alive = true;
    loadImage(p.initial)
      .then((im) => {
        if (!alive) return;
        px.current = pixelsOf(im, w, p.height);
        bump();
      })
      .catch(() => setErr("No se pudo abrir la imagen de inicio: empiezas en blanco."));
    return () => {
      alive = false;
    };
  }, [p.initial, w, p.height]);

  const snapshot = () => {
    undo.current.push(px.current.slice());
    if (undo.current.length > 60) undo.current.shift();
    redo.current = [];
  };

  // ── pintar ──
  const set = (x: number, y: number, c: [number, number, number, number]) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 4;
    px.current[i] = c[0];
    px.current[i + 1] = c[1];
    px.current[i + 2] = c[2];
    px.current[i + 3] = c[3];
  };
  const mirrorX = (x: number) => {
    if (p.cells) {
      const x0 = Math.floor(x / p.cells.w) * p.cells.w;
      return x0 + p.cells.w - 1 - (x - x0);
    }
    return w - 1 - x;
  };
  const dab = (x: number, y: number) => {
    const c: [number, number, number, number] = tool === "eraser" ? [0, 0, 0, 0] : [...rgb(color), 255];
    const pts: Array<[number, number]> = [];
    if (big) {
      const bx = x & ~1;
      const by = y & ~1;
      pts.push([bx, by], [bx + 1, by], [bx, by + 1], [bx + 1, by + 1]);
    } else pts.push([x, y]);
    for (const [a, b] of pts) {
      set(a, b, c);
      if (mirror) set(mirrorX(a), b, c);
    }
  };
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (;;) {
      dab(x0, y0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * e;
      if (e2 >= dy) {
        e += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        e += dx;
        y0 += sy;
      }
    }
  };
  const fill = (x: number, y: number) => {
    const d = px.current;
    const at = (xx: number, yy: number) => (yy * w + xx) * 4;
    const i0 = at(x, y);
    const target = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]];
    const c = tool === "fill" ? [...rgb(color), 255] : [0, 0, 0, 0];
    if (target.every((v, k) => v === c[k])) return;
    const same = (i: number) => d[i] === target[0] && d[i + 1] === target[1] && d[i + 2] === target[2] && d[i + 3] === target[3];
    const stack: Array<[number, number]> = [[x, y]];
    while (stack.length) {
      const [a, b] = stack.pop()!;
      if (a < 0 || b < 0 || a >= w || b >= h) continue;
      const i = at(a, b);
      if (!same(i)) continue;
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = c[3];
      stack.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]);
    }
  };
  const pick = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    if (px.current[i + 3] === 0) return setTool("eraser");
    setColor(hex(px.current[i], px.current[i + 1], px.current[i + 2]));
    setTool("pen");
  };

  const toPixel = (e: React.PointerEvent): [number, number] => {
    const r = view.current!.getBoundingClientRect();
    return [Math.floor((e.clientX - r.left) / zoom), Math.floor((e.clientY - r.top) / zoom)];
  };

  // ── dibujar en pantalla ──
  const guideCanvas = useMemo(() => {
    if (!p.guide) return null;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d")!;
    g.imageSmoothingEnabled = false;
    p.guide(g, w, h);
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.guide, w, h, ver === 0]);

  const art = useCallback(() => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d")!.putImageData(new ImageData(px.current.slice(), w, h), 0, 0);
    return c;
  }, [w, h]);

  useEffect(() => {
    const c = view.current;
    if (!c) return;
    c.width = w * zoom;
    c.height = h * zoom;
    const g = c.getContext("2d")!;
    g.imageSmoothingEnabled = false;
    // cuadritos de fondo (transparente)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        g.fillStyle = (x + y) % 2 ? "#e9e7f2" : "#f7f6fb";
        g.fillRect(x * zoom, y * zoom, zoom, zoom);
      }
    if (guideCanvas && showGuide) {
      g.globalAlpha = 0.3;
      g.drawImage(guideCanvas, 0, 0, w * zoom, h * zoom);
      g.globalAlpha = 1;
    }
    g.drawImage(art(), 0, 0, w * zoom, h * zoom);
    if (grid && zoom >= 6) {
      g.strokeStyle = "rgba(60, 50, 90, 0.12)";
      g.lineWidth = 1;
      g.beginPath();
      for (let x = 0; x <= w; x++) {
        g.moveTo(x * zoom + 0.5, 0);
        g.lineTo(x * zoom + 0.5, h * zoom);
      }
      for (let y = 0; y <= h; y++) {
        g.moveTo(0, y * zoom + 0.5);
        g.lineTo(w * zoom, y * zoom + 0.5);
      }
      g.stroke();
    }
    if (p.cells) {
      g.strokeStyle = "rgba(125, 104, 214, 0.7)";
      g.lineWidth = 2;
      g.beginPath();
      for (let x = p.cells.w; x < w; x += p.cells.w) {
        g.moveTo(x * zoom, 0);
        g.lineTo(x * zoom, h * zoom);
      }
      for (let y = p.cells.h; y < h; y += p.cells.h) {
        g.moveTo(0, y * zoom);
        g.lineTo(w * zoom, y * zoom);
      }
      g.stroke();
    }
    // vista previa (tamaño real ×2, con color si se pinta)
    const pc = prev.current;
    if (pc) {
      pc.width = w * 2;
      pc.height = h * 2;
      const q = pc.getContext("2d")!;
      q.imageSmoothingEnabled = false;
      const a = art();
      if (p.tintable) {
        const t = document.createElement("canvas");
        t.width = w;
        t.height = h;
        const tg = t.getContext("2d")!;
        tg.drawImage(a, 0, 0);
        // Igual que la página: solo los grises toman el color
        const d = tg.getImageData(0, 0, w, h);
        const [cr, cg, cb] = rgb(PALETTE[tint]);
        for (let i = 0; i < d.data.length; i += 4) {
          const r = d.data[i];
          const gg = d.data[i + 1];
          const b = d.data[i + 2];
          if (!d.data[i + 3] || Math.abs(r - gg) > 3 || Math.abs(gg - b) > 3) continue;
          d.data[i] = (r * cr) / 255;
          d.data[i + 1] = (gg * cg) / 255;
          d.data[i + 2] = (b * cb) / 255;
        }
        tg.putImageData(d, 0, 0);
        q.drawImage(t, 0, 0, w * 2, h * 2);
      } else q.drawImage(a, 0, 0, w * 2, h * 2);
    }
  }, [ver, zoom, grid, showGuide, guideCanvas, w, h, p.cells, p.tintable, tint, art]);

  const doUndo = () => {
    const s = undo.current.pop();
    if (!s) return;
    redo.current.push(px.current);
    px.current = s;
    bump();
  };
  const doRedo = () => {
    const s = redo.current.pop();
    if (!s) return;
    undo.current.push(px.current);
    px.current = s;
    bump();
  };

  // Atajos
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === "z") {
        e.preventDefault();
        if (e.shiftKey) doRedo();
        else doUndo();
      } else if ((e.ctrlKey || e.metaKey) && k === "y") {
        e.preventDefault();
        doRedo();
      } else if (k === "b") setTool("pen");
      else if (k === "e") setTool("eraser");
      else if (k === "g") setTool("fill");
      else if (k === "i") setTool("picker");
      else if (k === "x") setMirror((v) => !v);
      else if (k === "escape") p.onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Colores que ya tiene el dibujo
  const used = useMemo(() => {
    const out = new Map<string, number>();
    const d = px.current;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const k = hex(d[i], d[i + 1], d[i + 2]);
      out.set(k, (out.get(k) ?? 0) + 1);
      if (out.size > 200) break;
    }
    return [...out.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([k]) => k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ver]);

  const importFile = async (f: File) => {
    try {
      const url = URL.createObjectURL(f);
      const im = await loadImage(url);
      URL.revokeObjectURL(url);
      snapshot();
      px.current = pixelsOf(im, w, h);
      setErr(im.naturalWidth === w && im.naturalHeight === h ? "" : `La imagen medía ${im.naturalWidth}×${im.naturalHeight}: se acomodó a ${w}×${h} (abajo al centro).`);
      bump();
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    }
  };

  const changeHeight = (nh: number) => {
    if (!p.heightRange) return;
    nh = Math.max(p.heightRange.min, Math.min(p.heightRange.max, Math.round(nh)));
    if (nh === h) return;
    snapshot();
    const out = new Uint8ClampedArray(w * nh * 4);
    // Se conserva lo de abajo (el mueble crece o se recorta por arriba)
    for (let y = 0; y < Math.min(h, nh); y++) {
      const src = (h - 1 - y) * w * 4;
      const dst = (nh - 1 - y) * w * 4;
      out.set(px.current.subarray(src, src + w * 4), dst);
    }
    px.current = out;
    undo.current = [];
    setH(nh);
    bump();
  };

  const save = () => {
    const url = art().toDataURL("image/png");
    if (url.length > ART_MAX_CHARS) return setErr("La imagen pesa demasiado (usa menos colores o menos detalle).");
    p.onSave(url);
  };

  const btn = (on: boolean) =>
    `flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${on ? "border-primary bg-primary/15 text-primary" : "border-border bg-bg text-text-muted hover:text-text"}`;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-3" onMouseDown={p.onClose}>
      <div className="scrap-card scrap-paper w-full max-w-[1100px] max-h-[95vh] overflow-auto p-5" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 mb-3">
          <h2 className="text-xl font-hand font-bold text-text flex-1 min-w-0 truncate">{p.title}</h2>
          <span className="text-xs text-text-muted font-mono">
            {w}×{h}
          </span>
          <button type="button" onClick={p.onClose} className="p-1.5 rounded-lg text-text-muted hover:text-text hover:bg-surface-hover" aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 mb-3">
          <button type="button" className={btn(tool === "pen")} onClick={() => setTool("pen")} title="Lápiz (B)">
            <Brush size={14} /> Lápiz
          </button>
          <button type="button" className={btn(tool === "eraser")} onClick={() => setTool("eraser")} title="Borrador (E)">
            <Eraser size={14} /> Borrador
          </button>
          <button type="button" className={btn(tool === "fill")} onClick={() => setTool("fill")} title="Cubeta (G)">
            <PaintBucket size={14} /> Cubeta
          </button>
          <button type="button" className={btn(tool === "picker")} onClick={() => setTool("picker")} title="Gotero (I)">
            <Droplet size={14} /> Gotero
          </button>
          <span className="w-px bg-border mx-1" />
          <button type="button" className={btn(big)} onClick={() => setBig((v) => !v)} title="Pinta de 2×2 (como el avatar)">
            ▣ Doble pixel
          </button>
          <button type="button" className={btn(mirror)} onClick={() => setMirror((v) => !v)} title="Espejo (X)">
            <FlipHorizontal2 size={14} /> Espejo
          </button>
          <button type="button" className={btn(grid)} onClick={() => setGrid((v) => !v)}>
            <Grid3x3 size={14} /> Cuadrícula
          </button>
          {p.guide && (
            <button type="button" className={btn(showGuide)} onClick={() => setShowGuide((v) => !v)}>
              Guía
            </button>
          )}
          <span className="w-px bg-border mx-1" />
          <button type="button" className={btn(false)} onClick={doUndo} title="Deshacer (Ctrl+Z)">
            <Undo2 size={14} />
          </button>
          <button type="button" className={btn(false)} onClick={doRedo} title="Rehacer (Ctrl+Y)">
            <Redo2 size={14} />
          </button>
          <button type="button" className={btn(false)} onClick={() => setZoom((z) => Math.max(1, z - 1))}>
            <ZoomOut size={14} />
          </button>
          <button type="button" className={btn(false)} onClick={() => setZoom((z) => Math.min(40, z + 1))}>
            <ZoomIn size={14} />
          </button>
          <label className={btn(false) + " cursor-pointer"}>
            <Upload size={14} /> Importar PNG
            <input type="file" accept="image/png,image/*" className="hidden" onChange={(e) => e.target.files?.[0] && void importFile(e.target.files[0])} />
          </label>
        </div>

        <div className="flex flex-wrap gap-4 items-start">
          <div className="overflow-auto max-w-full max-h-[64vh] rounded-xl border border-border bg-surface p-2">
            <canvas
              ref={view}
              className="block touch-none"
              style={{ cursor: tool === "picker" ? "copy" : "crosshair", imageRendering: "pixelated" }}
              onPointerDown={(e) => {
                const [x, y] = toPixel(e);
                if (x < 0 || y < 0 || x >= w || y >= h) return;
                if (tool === "picker") return pick(x, y);
                snapshot();
                if (tool === "fill") {
                  fill(x, y);
                  return bump();
                }
                (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
                dab(x, y);
                last.current = [x, y];
                bump();
              }}
              onPointerMove={(e) => {
                if (!last.current || (tool !== "pen" && tool !== "eraser")) return;
                const [x, y] = toPixel(e);
                line(last.current[0], last.current[1], x, y);
                last.current = [x, y];
                bump();
              }}
              onPointerUp={() => (last.current = null)}
              onPointerCancel={() => (last.current = null)}
            />
          </div>

          <div className="w-[260px] shrink-0 space-y-4">
            <div>
              <p className="text-xs font-semibold text-text-muted mb-1.5">Color</p>
              <div className="flex items-center gap-2">
                <input type="color" value={color} onChange={(e) => (setColor(e.target.value), setTool("pen"))} className="w-10 h-10 rounded-lg border border-border bg-bg" />
                <span className="font-mono text-xs text-text">{color}</span>
              </div>
            </div>
            {p.tintable && (
              <div>
                <p className="text-xs font-semibold text-text-muted mb-1">Grises para pintar</p>
                <p className="text-[11px] text-text-muted mb-1.5">El jugador elige el color: blanco = su color, gris = sombra. Lo que tenga color se queda igual.</p>
                <Swatches list={GRAYS} value={color} onPick={(c) => (setColor(c), setTool("pen"))} />
              </div>
            )}
            <div>
              <p className="text-xs font-semibold text-text-muted mb-1.5">Paleta</p>
              <Swatches list={BASICS} value={color} onPick={(c) => (setColor(c), setTool("pen"))} />
            </div>
            {used.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-text-muted mb-1.5">En el dibujo</p>
                <Swatches list={used} value={color} onPick={(c) => (setColor(c), setTool("pen"))} />
              </div>
            )}
            {p.heightRange && (
              <label className="block">
                <span className="text-xs font-semibold text-text-muted">Alto (crece hacia arriba)</span>
                <input
                  type="number"
                  value={h}
                  min={p.heightRange.min}
                  max={p.heightRange.max}
                  step={4}
                  onChange={(e) => changeHeight(Number(e.target.value))}
                  className="scrap-input mt-1 w-24 border border-border bg-bg px-2 py-1.5 text-text text-sm"
                />
              </label>
            )}
            <div>
              <p className="text-xs font-semibold text-text-muted mb-1.5">Vista previa</p>
              <div className="rounded-xl border border-border bg-[#dcd3f5] p-2 overflow-auto max-h-56">
                <canvas ref={prev} style={{ imageRendering: "pixelated" }} className="block" />
              </div>
              {p.tintable && (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {PALETTE.map((c, k) => (
                    <button key={c} type="button" onClick={() => setTint(k)} className={`w-5 h-5 rounded-full border-2 ${tint === k ? "border-primary" : "border-white"}`} style={{ background: c }} aria-label={`Probar color ${k + 1}`} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {err && <p className="text-xs text-warning mt-3">{err}</p>}
        <div className="flex flex-wrap items-center gap-2 mt-4">
          <span className="text-[11px] text-text-muted flex-1 min-w-[200px]">Atajos: B lápiz · E borrador · G cubeta · I gotero · X espejo · Ctrl+Z deshacer</span>
          <button
            type="button"
            onClick={() => {
              snapshot();
              px.current = new Uint8ClampedArray(w * h * 4);
              bump();
            }}
            className="px-3 py-2 rounded-xl border border-border bg-bg text-xs font-semibold text-text-muted hover:text-text"
          >
            Borrar todo
          </button>
          <button type="button" onClick={p.onClose} className="px-3 py-2 rounded-xl border border-border bg-bg text-xs font-semibold text-text-muted hover:text-text">
            Cancelar
          </button>
          <button type="button" onClick={save} className="px-4 py-2 rounded-xl bg-primary text-white text-sm font-semibold hover:opacity-90">
            Guardar dibujo
          </button>
        </div>
      </div>
    </div>
  );
}

function Swatches({ list, value, onPick }: { list: string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {list.map((c) => (
        <button
          key={c}
          type="button"
          title={c}
          onClick={() => onPick(c)}
          className={`w-6 h-6 rounded-md border-2 ${value.toLowerCase() === c.toLowerCase() ? "border-primary" : "border-border"}`}
          style={{ background: c }}
        />
      ))}
    </div>
  );
}
