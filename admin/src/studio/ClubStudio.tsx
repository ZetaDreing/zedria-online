// Estudio de arte de Zedria: cambiar el arte de todo (muebles, ropa, pisos,
// paredes y el avatar base), renombrar, poner precios y crear cosas nuevas.
// Todo se guarda solo en el servidor de Zedria y el juego lo usa al momento.

import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, Download, Pencil, Plus, RotateCcw, Search, Trash2, Upload, X } from "lucide-react";
import {
  ALL_ITEMS,
  AVATAR_SHEET,
  BASE_ART,
  FLOORS,
  FURNI,
  ITEM_BY_ID,
  PALETTE,
  WALLS,
  WEAR,
  FIT_LIMITS,
  artSize,
  artSlots,
  isBuiltin,
  type FurniDef,
  type ItemDef,
  type WearDef,
  type WearSlot,
} from "@/hotel/catalog";
import { DEFAULT_LOOK, newRoom, type Look, type Rot } from "@/hotel/model";
import { bundledArtUrl, drawAvatar, drawRoom, drawThumb, img, onSpritesLoaded, roomBounds } from "@/game/render";
import { ART_MAX_CHARS, clubStudio } from "../studio";
import { host } from "../host";
import PixelEditor, { type PixelEditorProps } from "./PixelEditor";
import { SCENE_ZONES, frontSlots, sceneArtSize, sceneEntries, type SceneEntry, type SceneZone } from "@/hotel/scenery";

type Tab = "furni" | "wear" | "floor" | "wall" | "scene" | "base";
/** Guía del avatar 32×32 (cuadros, pies, zona segura) para dibujar fuera de la app */
const AVATAR_GUIDE = new URL("../../../src/hotel/art/plantillas/guia_avatar_32.png", import.meta.url).href;
const TABS: Array<{ id: Tab; label: string }> = [
  { id: "furni", label: "Muebles" },
  { id: "wear", label: "Ropa y accesorios" },
  { id: "floor", label: "Pisos" },
  { id: "wall", label: "Paredes" },
  { id: "scene", label: "Escenarios" },
  { id: "base", label: "Avatar base" },
];
const SLOT_LABEL: Record<WearSlot, string> = {
  hair: "Pelo",
  top: "Torso",
  bottom: "Piernas",
  shoes: "Pies",
  hat: "Gorro (cabeza)",
  headacc: "Adorno de cabeza",
  face: "Cara (maquillaje)",
  ear: "Orejas",
  neck: "Cuello",
  wrist: "Muñecas",
  hand: "Manos",
};
const CAT_LABEL: Record<FurniDef["cat"], string> = { sala: "Sala", cuarto: "Cuarto", cocina: "Cocina", deco: "Decoración", juegos: "Juegos", tapetes: "Tapetes", paredes: "Paredes", granja: "Granja" };
const BASE_LABEL: Record<string, string> = { body: "Cuerpo", head: "Cabeza", face: "Cara (ojos y boca)", eyes: "Pupilas (se pintan del color de ojos)" };
const VIEW_LABEL = ["Vista 1 · de frente ↙", "Vista 2 · de frente ↘", "Vista 3 · de espaldas ↗", "Vista 4 · de espaldas ↖"];
const VIEW_FALLBACK = ["", "Sin dibujo: usa la vista 1 en espejo", "Sin dibujo: usa la vista 1", "Sin dibujo: usa la vista 2 o la 3 en espejo"];

/** Medidas de cualquier imagen (muebles, ropa, pisos, paredes, escenarios) */
const sizeOf = (name: string) => artSize(name) ?? sceneArtSize(name);

const input = "scrap-input border border-border bg-bg px-2.5 py-1.5 text-text text-sm outline-none focus:border-primary transition-colors";

function useStudio(): number {
  const [v, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    void clubStudio.init().then(bump);
    const a = clubStudio.subscribe(bump);
    const b = onSpritesLoaded(bump);
    return () => {
      a();
      b();
    };
  }, []);
  return v;
}

/** La imagen actual de una ranura: la del estudio, la que viene con la app, o ninguna */
function currentArt(name: string): string | null {
  const own = clubStudio.get().art[name];
  if (own) return own;
  if (name.startsWith("c_")) return null;
  return bundledArtUrl(name);
}

function toDataUrl(src: string): Promise<string> {
  return new Promise((ok, fail) => {
    const i = new Image();
    i.onload = () => {
      const c = document.createElement("canvas");
      c.width = i.naturalWidth;
      c.height = i.naturalHeight;
      c.getContext("2d")!.drawImage(i, 0, 0);
      ok(c.toDataURL("image/png"));
    };
    i.onerror = () => fail(new Error("No se pudo leer la imagen"));
    i.src = src;
  });
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 24) || "cosa";
const newId = (name: string) => `c_${slug(name)}_${Math.random().toString(36).slice(2, 6)}`;

// ════════════════════ guías para el editor ════════════════════

function furniGuide(def: FurniDef, r: number) {
  return (g: CanvasRenderingContext2D, w: number, h: number) => {
    const [a, b] = r % 2 ? [def.size[1], def.size[0]] : def.size;
    const base = (a + b) * 16;
    const P = (x: number, y: number): [number, number] => [(x - y) * 32 + b * 32, (x + y) * 16 + (h - base)];
    g.fillStyle = "rgba(125, 104, 214, 0.35)";
    g.strokeStyle = "rgba(60, 40, 140, 0.9)";
    for (let i = 0; i < a; i++)
      for (let j = 0; j < b; j++) {
        g.beginPath();
        g.moveTo(...P(i, j));
        g.lineTo(...P(i + 1, j));
        g.lineTo(...P(i + 1, j + 1));
        g.lineTo(...P(i, j + 1));
        g.closePath();
        g.fill();
        g.stroke();
      }
    void w;
  };
}

function floorGuide(g: CanvasRenderingContext2D) {
  g.fillStyle = "rgba(125, 104, 214, 0.45)";
  g.beginPath();
  g.moveTo(32, 0);
  g.lineTo(64, 16);
  g.lineTo(32, 32);
  g.lineTo(0, 16);
  g.closePath();
  g.fill();
}

/** Casilla (rombo) abajo: donde se para la planta */
function cropGuide(g: CanvasRenderingContext2D, _w: number, h: number) {
  g.fillStyle = "rgba(125, 104, 214, 0.35)";
  g.beginPath();
  g.moveTo(32, h - 32);
  g.lineTo(64, h - 16);
  g.lineTo(32, h);
  g.lineTo(0, h - 16);
  g.closePath();
  g.fill();
}

/** Silueta del avatar en cada cuadro (cuerpo y cabeza) para dibujar ropa encima */
function avatarGuide(g: CanvasRenderingContext2D) {
  for (const n of ["body", "head"]) {
    const im = img(n);
    if (im) g.drawImage(im, 0, 0);
  }
}

// ════════════════════ vistas previas ════════════════════

function Thumb({ id, size = 72 }: { id: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useStudio();
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    if ((BASE_ART as readonly string[]).includes(id)) {
      const g = c.getContext("2d")!;
      g.clearRect(0, 0, c.width, c.height);
      g.imageSmoothingEnabled = false;
      const im = img(id);
      // Primer cuadro (parado, de frente), al doble
      const cell = im ? im.naturalHeight / 2 : 0;
      if (im) g.drawImage(im, 0, 0, cell, cell, (size - 64) / 2, (size - 64) / 2, 64, 64);
      return;
    }
    drawThumb(c, id, DEFAULT_LOOK);
  });
  return <canvas ref={ref} width={size} height={size} className="rounded-lg bg-[#ece7fb]" style={{ imageRendering: "pixelated", width: size, height: size }} />;
}

/** Un cuarto chico con el mueble en sus 4 vistas, o con el piso / la pared */
function RoomPreview({ def }: { def: ItemDef }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const v = useStudio();
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext("2d")!;
    const room = newRoom("x", "x");
    if (def.kind === "floor") room.floor = def.id;
    if (def.kind === "wall") room.wall = def.id;
    if (def.kind === "furni") {
      const spots: Array<[number, number]> = [
        [1, 1],
        [6, 1],
        [1, 6],
        [6, 6],
      ];
      // Si se prende: dos vistas apagadas y dos prendidas
      room.items = spots.map(([x, y], r) => ({ uid: r + 1, id: def.id, x, y, r: r as Rot, on: !!def.toggle && r >= 2 }));
    }
    const rb = roomBounds();
    const z = Math.min(c.width / rb.width, c.height / rb.height);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.imageSmoothingEnabled = false;
    g.setTransform(z, 0, 0, z, (c.width - rb.width * z) / 2 - rb.left * z, (c.height - rb.height * z) / 2 - rb.top * z);
    drawRoom(g, { room, avatars: [], now: 0, me: "", hover: null, ghost: null, selected: null, moving: null });
  }, [def, v]);
  return <canvas ref={ref} width={520} height={360} className="w-full max-w-[520px] rounded-xl bg-[#dcd3f5]" style={{ imageRendering: "pixelated" }} />;
}

/** El avatar con la prenda puesta: parado, caminando, sentado, de frente y de espaldas */
function AvatarPreview({ def }: { def: ItemDef | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const v = useStudio();
  const [color, setColor] = useState(8);
  const [skin, setSkin] = useState(0);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext("2d")!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.imageSmoothingEnabled = false;
    const look: Look = { ...DEFAULT_LOOK, skin };
    if (def?.kind === "wear") {
      const w = def as WearDef;
      (look as unknown as Record<string, unknown>)[w.slot] = w.id;
      (look as unknown as Record<string, unknown>)[`${w.slot}Color`] = color;
    }
    g.scale(2, 2);
    const shots: Array<[number, number]> = [
      [3, 0],
      [3, 1],
      [3, 2],
      [3, 3],
      [0, 0],
      [5, 0],
      [7, 1],
    ];
    shots.forEach(([dir, frame], k) => drawAvatar(g, look, 22 + k * 42, 72, dir, frame));
  }, [def, v, color, skin]);
  return (
    <div className="space-y-2">
      <canvas ref={ref} width={600} height={160} className="w-full max-w-[600px] rounded-xl bg-[#dcd3f5]" style={{ imageRendering: "pixelated" }} />
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-text-muted mr-1">Probar color:</span>
        {PALETTE.map((c, k) => (
          <button key={c} type="button" onClick={() => setColor(k)} className={`w-5 h-5 rounded-full border-2 ${color === k ? "border-primary" : "border-white"}`} style={{ background: c }} aria-label={`Color ${k + 1}`} />
        ))}
        <span className="text-[11px] text-text-muted ml-3 mr-1">Piel:</span>
        {["#f6d5b8", "#e0ac83", "#b97a4f", "#7a4a2c"].map((c, k) => (
          <button key={c} type="button" onClick={() => setSkin(k)} className={`w-5 h-5 rounded-full border-2 ${skin === k ? "border-primary" : "border-white"}`} style={{ background: c }} aria-label={`Piel ${k + 1}`} />
        ))}
      </div>
    </div>
  );
}

/** Miniatura de algo de los escenarios (cultivo listo, pez, mueble, piso o pared) */
function SceneThumb({ entry, size = 72 }: { entry: SceneEntry | undefined; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useStudio();
  useEffect(() => {
    const c = ref.current;
    if (!c || !entry) return;
    if (entry.kind === "furni" || entry.kind === "floor" || entry.kind === "wall") {
      drawThumb(c, entry.id, DEFAULT_LOOK);
      return;
    }
    const g = c.getContext("2d")!;
    g.clearRect(0, 0, c.width, c.height);
    g.imageSmoothingEnabled = false;
    const im = img(entry.slots[entry.slots.length - 1].name);
    if (!im) return;
    const k = Math.min((size - 8) / im.naturalWidth, (size - 8) / im.naturalHeight);
    const z = k >= 1 ? Math.floor(k) : k;
    const w = im.naturalWidth * z;
    const h = im.naturalHeight * z;
    g.drawImage(im, Math.round((size - w) / 2), Math.round((size - h) / 2), w, h);
  });
  return <canvas ref={ref} width={size} height={size} className="rounded-lg bg-[#ece7fb]" style={{ imageRendering: "pixelated", width: size, height: size }} />;
}

/** Cultivo: semilla y sus 4 etapas sobre tierra regada; pez: en grande sobre agua */
function StripPreview({ entry }: { entry: SceneEntry }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const v = useStudio();
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext("2d")!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.imageSmoothingEnabled = false;
    if (entry.kind === "fish" || entry.kind === "sprite") {
      g.fillStyle = entry.kind === "sprite" ? "#6aa84f" : "#5aa0c8";
      g.fillRect(0, 0, c.width, c.height);
      entry.slots.forEach((sl, k) => {
        const im = img(sl.name);
        const z = entry.kind === "sprite" ? 4 : 5;
        if (im) g.drawImage(im, 30 + k * 190, (c.height - im.naturalHeight * z) / 2, im.naturalWidth * z, im.naturalHeight * z);
      });
      return;
    }
    const names = entry.id.startsWith("crop:") && entry.id !== "crop:seed" ? ["crop_seed", ...entry.slots.map((sl) => sl.name)] : entry.slots.map((sl) => sl.name);
    const soil = img("floor_soil_wet");
    g.scale(2, 2);
    names.forEach((n, k) => {
      const x = 4 + k * 70;
      const base = 150;
      if (soil) g.drawImage(soil, x, base - 32);
      const im = img(n);
      if (im) g.drawImage(im, x, base - im.naturalHeight);
    });
  }, [entry, v]);
  return <canvas ref={ref} width={entry.kind === "fish" || entry.kind === "sprite" ? 400 : 720} height={entry.kind === "fish" || entry.kind === "sprite" ? 160 : 320} className="w-full max-w-[600px] rounded-xl bg-[#dcd3f5]" style={{ imageRendering: "pixelated" }} />;
}

function SceneDetail({ entry, onEdit, onUpload }: { entry: SceneEntry; onEdit: (name: string, title: string) => void; onUpload: (name: string, title: string, f: File) => void }) {
  const zoneLabel = SCENE_ZONES.find((z) => z.id === entry.zone)?.label ?? "";
  const def = entry.kind === "furni" || entry.kind === "floor" || entry.kind === "wall" ? ITEM_BY_ID[entry.id] : null;
  return (
    <Detail title={entry.name} sub={`${zoneLabel} · ${entry.slots.map((x) => `${x.name}.png`).join(", ")}`}>
      <p className="text-[11px] text-text-muted -mt-2">
        Esto no se vende: es parte del escenario. Lo que dibujes aquí reemplaza al original en la página (con «↺» vuelves al de siempre).
        {entry.kind === "crop" && " Las plantas pueden ser tan altas como quieras: se paran sobre la casilla de abajo."}
      </p>
      <div>
        <p className="text-sm font-semibold text-text mb-2">Dibujos</p>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-2">
          {entry.slots.map((sl) => (
            <ArtSlot key={sl.name} name={sl.name} label={sl.label} fallback={sl.fallback} onEdit={onEdit} onUpload={onUpload} title={`${entry.name}: ${sl.label.toLowerCase()}`} />
          ))}
        </div>
      </div>
      <div>
        <p className="text-sm font-semibold text-text mb-2">Así se ve</p>
        {def ? <RoomPreview def={def} /> : <StripPreview entry={entry} />}
      </div>
    </Detail>
  );
}

// ════════════════════ estudio ════════════════════

export default function ClubStudio({ pricesJson, disabledJson, onChange }: { pricesJson: unknown; disabledJson: unknown; onChange: (prices: string, disabled: string) => void }) {
  const v = useStudio();
  const cur = host.state.cfg?.currency ?? "Rupias";
  const prices = useMemo<Record<string, number>>(() => {
    try {
      return typeof pricesJson === "string" && pricesJson ? JSON.parse(pricesJson) : {};
    } catch {
      return {};
    }
  }, [pricesJson]);
  const disabled = useMemo<string[]>(() => {
    try {
      return typeof disabledJson === "string" && disabledJson ? JSON.parse(disabledJson) : [];
    } catch {
      return [];
    }
  }, [disabledJson]);
  const saveOverrides = (p: Record<string, number>, d: string[]) => onChange(JSON.stringify(p), JSON.stringify(d));

  const [tab, setTab] = useState<Tab>("furni");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [slotFilter, setSlotFilter] = useState<WearSlot | "all">("all");
  const [zone, setZone] = useState<SceneZone>("casino");
  const [editor, setEditor] = useState<PixelEditorProps | null>(null);

  const list: Array<{ id: string; name: string }> = useMemo(() => {
    if (tab === "base") return BASE_ART.map((id) => ({ id, name: BASE_LABEL[id] }));
    const n = q.trim().toLowerCase();
    if (tab === "scene")
      return sceneEntries()
        .filter((e) => (n ? true : e.zone === zone))
        .filter((e) => !n || e.name.toLowerCase().includes(n) || e.id.includes(n))
        .map((e) => ({ id: e.id, name: e.name }));
    const src: ItemDef[] = tab === "furni" ? FURNI : tab === "wear" ? WEAR : tab === "floor" ? FLOORS : WALLS;
    return src
      .filter((i) => tab !== "wear" || slotFilter === "all" || (i as WearDef).slot === slotFilter)
      .filter((i) => !n || i.name.toLowerCase().includes(n) || i.id.includes(n))
      .map((i) => ({ id: i.id, name: i.name }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, q, v, slotFilter, zone]);
  const scenes = useMemo(() => new Map(sceneEntries().map((e) => [e.id, e])), [v]);

  useEffect(() => {
    if (!sel || !list.some((i) => i.id === sel)) setSel(list[0]?.id ?? null);
  }, [list, sel]);

  const art = clubStudio.get().art;
  const changedArt = (id: string) => {
    const sc = tab === "scene" ? scenes.get(id) : undefined;
    if (sc) return sc.slots.some((x) => art[x.name]);
    const def = ITEM_BY_ID[id];
    const names = def ? artSlots(def) : [id];
    return isBuiltin(id) || (BASE_ART as readonly string[]).includes(id) ? names.some((n) => art[n]) : false;
  };

  const openEditor = (name: string, title: string, start?: string) => {
    const size = sizeOf(name);
    if (!size) return;
    // «<id>_<vista>», «<id>_<vista>_on» o el respaldo «<id>_<vista>_front»
    const m = /^(.*)_([0-3])(_on|_front)?$/.exec(name);
    const def = m ? ITEM_BY_ID[m[1]] : ITEM_BY_ID[name];
    const furni = def?.kind === "furni" ? def : null;
    const front = !!m && m[3] === "_front";
    const crop = name.startsWith("crop_") || name.startsWith("deb_") || name.startsWith("fg_");
    // Imágenes de alto libre (muebles y plantas)
    const tall = !!size.maxH;
    const isSheet = size.w === AVATAR_SHEET.w && size.h === AVATAR_SHEET.h;
    const wear = def?.kind === "wear" ? def : null;
    // Una vista sin dibujo empieza con la vista 1 (para no partir de cero)
    // Prendido sin dibujo: empieza con la misma vista apagada
    const initial =
      start ??
      currentArt(name) ??
      (furni && m && m[3] ? currentArt(`${furni.id}_${m[2]}`) : null) ??
      (furni && m && m[2] !== "0" && !front ? currentArt(`${furni.id}_0`) : null) ??
      (crop && name !== "crop_seed" ? currentArt(name.replace(/_[1-4]$/, "_4")) : null);
    // Alto de la imagen: el de la actual (los muebles pueden ser más altos)
    const startEditor = (h: number) =>
      setEditor({
        title,
        width: size.w,
        height: h,
        initial,
        guide: furni && m ? furniGuide(furni, Number(m[2])) : def?.kind === "floor" || name === "floor_water2" ? floorGuide : wear ? avatarGuide : crop ? cropGuide : undefined,
        cells: isSheet ? { w: AVATAR_SHEET.cell, h: AVATAR_SHEET.cell } : undefined,
        tintable: (wear ? wear.tint : false) || name === "body" || name === "head",
        heightRange: tall ? { min: size.h, max: size.maxH ?? 320 } : undefined,
        doublePixel: false,
        onSave: (url) => {
          clubStudio.setArt(name, url);
          setEditor(null);
        },
        onClose: () => setEditor(null),
      });
    if (tall && initial) {
      const i = new Image();
      i.onload = () => startEditor(Math.max(size.h, Math.min(size.maxH ?? 320, i.naturalHeight)));
      i.onerror = () => startEditor(size.h + 64);
      i.src = initial;
    } else startEditor(tall ? size.h + 64 : size.h);
  };

  const upload = (name: string, title: string, file: File) => {
    const size = sizeOf(name);
    if (!size) return;
    const url = URL.createObjectURL(file);
    const i = new Image();
    i.onload = () => {
      // Las hojas del avatar pueden traer más pasos (más columnas de 32)
      const sheet = size.w === AVATAR_SHEET.w && size.h === AVATAR_SHEET.h;
      const okW = sheet ? i.naturalWidth >= size.w && i.naturalWidth <= 512 && i.naturalWidth % AVATAR_SHEET.cell === 0 : i.naturalWidth === size.w;
      const okH = size.maxH ? i.naturalHeight >= size.h && i.naturalHeight <= size.maxH : i.naturalHeight === size.h;
      if (okW && okH) {
        void toDataUrl(url).then((d) => {
          URL.revokeObjectURL(url);
          if (d.length > ART_MAX_CHARS) return alert("Esa imagen pesa demasiado (máx. ~220 KB).");
          clubStudio.setArt(name, d);
        });
        return;
      }
      // De otra medida: se abre el editor con la imagen acomodada
      void toDataUrl(url).then((d) => {
        URL.revokeObjectURL(url);
        openEditorWith(name, title, d);
      });
    };
    i.src = url;
  };

  const openEditorWith = (name: string, title: string, initial: string) => openEditor(name, title, initial);

  const duplicate = async (def: ItemDef) => {
    const id = newId(def.name);
    const copy = { ...def, id, name: `${def.name} (copia)`.slice(0, 40) } as ItemDef;
    clubStudio.upsertItem(copy);
    const from = artSlots(def);
    const to = artSlots(copy);
    for (let k = 0; k < from.length; k++) {
      const src = currentArt(from[k]);
      if (!src) continue;
      try {
        clubStudio.setArt(to[k], await toDataUrl(src));
      } catch {
        /* sin esa vista */
      }
    }
    // También cómo estaba acomodado en el avatar
    if (def.kind === "wear") clubStudio.setFit(id, clubStudio.fitOf(def.id));
    setSel(id);
  };

  const scene = tab === "scene" && sel ? scenes.get(sel) ?? null : null;
  const def = sel && !scene ? ITEM_BY_ID[sel] ?? null : null;
  const isBase = !!sel && (BASE_ART as readonly string[]).includes(sel);

  return (
    <div className="space-y-4">

      <div className="flex flex-wrap items-center gap-1.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => (setTab(t.id), setSel(null))}
            className={`scrap-input px-3 py-1.5 text-xs font-semibold border ${tab === t.id ? "bg-primary text-white border-primary" : "bg-surface text-text-muted border-border hover:text-text"}`}
          >
            {t.label}
          </button>
        ))}
        <span className="flex-1" />
        {tab !== "base" && (
          <label className="flex items-center gap-1.5 scrap-input border border-border bg-bg px-2 py-1">
            <Search size={14} className="text-text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" className="bg-transparent outline-none text-sm text-text w-36" />
          </label>
        )}
        {tab !== "base" && tab !== "scene" && (
          <button type="button" onClick={() => setCreating(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:opacity-90">
            <Plus size={14} /> Nuevo
          </button>
        )}
      </div>

      {tab === "wear" && (
        <div className="flex flex-wrap items-center gap-1">
          {(["all", ...Object.keys(SLOT_LABEL)] as Array<WearSlot | "all">).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => (setSlotFilter(k), setSel(null))}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${slotFilter === k ? "border-primary bg-primary/15 text-primary" : "border-border text-text-muted hover:text-text"}`}
            >
              {k === "all" ? "Todo" : SLOT_LABEL[k]}
            </button>
          ))}
        </div>
      )}

      {tab === "scene" && (
        <div className="flex flex-wrap items-center gap-1">
          {SCENE_ZONES.map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => (setZone(z.id), setQ(""), setSel(null))}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${zone === z.id && !q.trim() ? "border-primary bg-primary/15 text-primary" : "border-border text-text-muted hover:text-text"}`}
            >
              {z.label}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(260px,380px)_1fr] gap-4">
        {/* Lista */}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2 content-start max-h-[70vh] overflow-y-auto pr-1">
          {list.map((it) => {
            const off = disabled.includes(it.id);
            return (
              <button
                key={it.id}
                type="button"
                onClick={() => setSel(it.id)}
                className={`relative flex flex-col items-center gap-1 p-2 rounded-xl border text-center transition-colors ${sel === it.id ? "border-primary bg-primary/10" : "border-border bg-surface hover:border-primary/40"} ${off ? "opacity-50" : ""}`}
              >
                {tab === "scene" ? <SceneThumb entry={scenes.get(it.id)} /> : <Thumb id={it.id} />}
                <span className="text-[11px] font-semibold text-text leading-tight line-clamp-2">{it.name}</span>
                {tab !== "scene" && !isBuiltin(it.id) && !(BASE_ART as readonly string[]).includes(it.id) && <span className="absolute top-1 left-1 px-1.5 rounded bg-primary text-white text-[9px] font-bold">NUEVO</span>}
                {changedArt(it.id) && <span className="absolute top-1 right-1 px-1.5 rounded bg-warning/80 text-white text-[9px] font-bold">ARTE</span>}
              </button>
            );
          })}
        </div>

        {/* Detalle */}
        <div className="min-w-0">
          {scene ? (
            <SceneDetail key={scene.id} entry={scene} onEdit={openEditor} onUpload={upload} />
          ) : isBase && sel ? (
            <Detail title={BASE_LABEL[sel]} sub={`${sel}.png · avatar base`}>
              <ArtSlot name={sel} label="Hoja de 4 × 2 cuadros de 32×32" onEdit={openEditor} onUpload={upload} />
              <AvatarPreview def={null} />
            </Detail>
          ) : def ? (
            <ItemDetail
              key={def.id}
              def={def}
              cur={cur}
              price={prices[def.id]}
              off={disabled.includes(def.id)}
              onPrice={(val) => {
                const next = { ...prices };
                if (val === null) delete next[def.id];
                else next[def.id] = val;
                saveOverrides(next, disabled);
              }}
              onToggle={() => saveOverrides(prices, disabled.includes(def.id) ? disabled.filter((x) => x !== def.id) : [...disabled, def.id])}
              onEdit={openEditor}
              onUpload={upload}
              onDuplicate={() => void duplicate(def)}
              onDelete={() => {
                clubStudio.removeItem(def.id);
                setSel(null);
              }}
            />
          ) : (
            <p className="text-sm text-text-muted py-8 text-center">Elige algo de la lista.</p>
          )}
        </div>
      </div>

      {creating && (
        <NewItem
          tab={tab === "base" || tab === "scene" ? "furni" : tab}
          slot={slotFilter === "all" ? "top" : slotFilter}
          onClose={() => setCreating(false)}
          onCreate={async (d, copyFrom) => {
            clubStudio.upsertItem(d);
            if (copyFrom) {
              const src = ITEM_BY_ID[copyFrom];
              if (src) {
                const from = artSlots(src);
                const to = artSlots(d);
                for (let k = 0; k < Math.min(from.length, to.length); k++) {
                  const s = currentArt(from[k]);
                  if (s) clubStudio.setArt(to[k], await toDataUrl(s).catch(() => ""));
                }
              }
            }
            setCreating(false);
            setTab(d.kind === "furni" ? "furni" : d.kind === "wear" ? "wear" : d.kind);
            setSel(d.id);
            if (!copyFrom) setTimeout(() => openEditor(artSlots(d)[0], `${d.name}: ${artSlots(d).length > 1 ? (d.kind === "wall" ? "pared izquierda" : VIEW_LABEL[0].toLowerCase()) : "dibujo"}`), 50);
          }}
        />
      )}
      {editor && <PixelEditor {...editor} />}
    </div>
  );
}

function Detail({ title, sub, children, actions }: { title: string; sub: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="space-y-4 rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <h3 className="text-lg font-bold text-text truncate">{title}</h3>
          <p className="text-[11px] text-text-muted font-mono truncate">{sub}</p>
        </div>
        {actions}
      </div>
      {children}
    </div>
  );
}

function ItemDetail({
  def,
  cur,
  price,
  off,
  onPrice,
  onToggle,
  onEdit,
  onUpload,
  onDuplicate,
  onDelete,
}: {
  def: ItemDef;
  cur: string;
  price: number | undefined;
  off: boolean;
  onPrice: (v: number | null) => void;
  onToggle: () => void;
  onEdit: (name: string, title: string) => void;
  onUpload: (name: string, title: string, f: File) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const custom = !isBuiltin(def.id);
  const [name, setName] = useState(def.name);
  const [sure, setSure] = useState(false);
  const views = artSlots(def);
  const slots = [...views, ...frontSlots(def)];
  const labels = def.kind === "furni" ? [...VIEW_LABEL, ...(def.toggle ? VIEW_LABEL.map((l) => `${l} · prendido`) : []), `${VIEW_LABEL[2]} · respaldo`, `${VIEW_LABEL[3]} · respaldo`] : def.kind === "wall" ? ["Pared izquierda", "Pared derecha"] : def.kind === "floor" ? ["Casilla del piso"] : ["Hoja de 4 × 2 cuadros de 32×32", "Segundo color (en grises, va encima)"];
  const fallbacks = def.kind === "furni" ? [...VIEW_FALLBACK, ...(def.toggle ? VIEW_LABEL.map(() => "Sin dibujo: se ve igual que apagado") : []), ...["", ""].map(() => "Sin dibujo: sin respaldo (va encima del avatar sentado)")] : def.kind === "wall" ? ["", "Sin dibujo: usa la izquierda en espejo"] : ["", "Sin dibujo: todo de un solo color"];
  const upd = (p: Partial<ItemDef>) => clubStudio.upsertItem({ ...def, ...p } as ItemDef);

  return (
    <Detail
      title={def.name}
      sub={`${def.id}${custom ? " · nuevo" : ""}`}
      actions={
        <div className="flex gap-1.5">
          <button type="button" onClick={onDuplicate} title="Duplicar (crea uno nuevo con el mismo arte)" className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-bg text-xs font-semibold text-text-muted hover:text-text">
            <Copy size={13} /> Duplicar
          </button>
          {custom &&
            (sure ? (
              <button type="button" onClick={onDelete} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-danger/40 bg-danger/10 text-xs font-semibold text-danger">
                <Trash2 size={13} /> ¿Seguro? Quien lo tenga lo pierde
              </button>
            ) : (
              <button type="button" onClick={() => setSure(true)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-bg text-xs font-semibold text-text-muted hover:text-danger">
                <Trash2 size={13} /> Borrar
              </button>
            ))}
        </div>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block">
          <span className="text-xs text-text-muted">Nombre en la tienda</span>
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() !== def.name && clubStudio.setName(def.id, name)} className={`${input} mt-1 w-full`} />
        </label>
        <div className="flex items-end gap-2">
          <label className="block">
            <span className="text-xs text-text-muted">Precio ({cur})</span>
            <input
              type="number"
              min={0}
              placeholder={String(def.price)}
              value={price ?? ""}
              onChange={(e) => onPrice(e.target.value === "" ? null : Math.max(0, Math.round(Number(e.target.value) || 0)))}
              className={`${input} mt-1 w-28 text-right`}
            />
          </label>
          <button
            type="button"
            onClick={onToggle}
            className={`px-3 py-2 rounded-lg border text-xs font-semibold ${off ? "border-border text-text-muted" : "border-success/40 text-success bg-success/10"}`}
          >
            {off ? "Quitado de la tienda" : "En venta"}
          </button>
        </div>
      </div>
      <p className="text-[11px] text-text-muted -mt-2">Precio vacío = {def.price === 0 ? "gratis para todos" : `el normal (${def.price.toLocaleString("es-MX")})`}. Con precio 0 en lo nuevo, todos lo tienen gratis.</p>

      {custom && def.kind === "furni" && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="text-xs text-text-muted">Ancho × fondo (casillas)</span>
            <div className="flex items-center gap-1 mt-1">
              {[0, 1].map((k) => (
                <select
                  key={k}
                  value={def.size[k]}
                  onChange={(e) => {
                    const size: [number, number] = [...def.size] as [number, number];
                    size[k] = Number(e.target.value);
                    upd({ size } as Partial<FurniDef>);
                  }}
                  className={input}
                >
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              ))}
            </div>
          </label>
          <label className="block">
            <span className="text-xs text-text-muted">Sección de la tienda</span>
            <select value={def.cat} onChange={(e) => upd({ cat: e.target.value } as Partial<FurniDef>)} className={`${input} mt-1`}>
              {Object.entries(CAT_LABEL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-text pb-1.5">
            <input type="checkbox" checked={!!def.sit} onChange={(e) => upd({ sit: e.target.checked || undefined } as Partial<FurniDef>)} /> Se puede sentar
          </label>
          <label className="flex items-center gap-2 text-sm text-text pb-1.5">
            <input type="checkbox" checked={!!def.rug} onChange={(e) => upd({ rug: e.target.checked || undefined } as Partial<FurniDef>)} /> Es tapete (se pisa)
          </label>
          <label className="flex items-center gap-2 text-sm text-text pb-1.5">
            <input type="checkbox" checked={!!def.toggle} onChange={(e) => upd({ toggle: e.target.checked || undefined } as Partial<FurniDef>)} /> Se prende y apaga (al tocarlo)
          </label>
        </div>
      )}
      {custom && def.kind === "wear" && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="text-xs text-text-muted">Va en</span>
            <select value={def.slot} onChange={(e) => upd({ slot: e.target.value } as Partial<WearDef>)} className={`${input} mt-1`}>
              {Object.entries(SLOT_LABEL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-text pb-1.5">
            <input type="checkbox" checked={def.tint} onChange={(e) => upd({ tint: e.target.checked } as Partial<WearDef>)} /> El jugador elige el color (dibujo en grises)
          </label>
          <label className="flex items-center gap-2 text-sm text-text pb-1.5" title="Otra hoja en grises que se pinta de un segundo color y va encima (por ejemplo, la playera de una sudadera abierta)">
            <input type="checkbox" checked={def.tint2 !== undefined} onChange={(e) => upd({ tint2: e.target.checked ? 4 : undefined } as Partial<WearDef>)} /> Tiene segundo color
          </label>
        </div>
      )}

      <div>
        <p className="text-sm font-semibold text-text mb-2">Dibujos</p>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-2">
          {slots.map((n, k) => (
            <ArtSlot key={n} name={n} label={labels[k] ?? n} fallback={custom || k > 0 ? fallbacks[k] : ""} onEdit={onEdit} onUpload={onUpload} title={`${def.name}: ${(labels[k] ?? n).toLowerCase()}`} />
          ))}
        </div>
      </div>

      {def.kind === "wear" && <FitEditor def={def} />}

      <div>
        <p className="text-sm font-semibold text-text mb-2">Así se ve</p>
        {def.kind === "wear" ? <AvatarPreview def={def} /> : <RoomPreview def={def} />}
      </div>
    </Detail>
  );
}

/**
 * Acomodar la prenda o el accesorio en el avatar: moverlo y cambiarle el tamaño
 * (por ejemplo, algo en la mano que quedó chueco o muy grande). Se ve al momento
 * en la vista grande de abajo y en la página del club.
 */
function FitEditor({ def }: { def: WearDef }) {
  useStudio();
  const f = clubStudio.fitOf(def.id);
  const set = (p: Partial<typeof f>) => clubStudio.setFit(def.id, { ...f, ...p });
  const nudge = (dx: number, dy: number) => set({ x: Math.max(-FIT_LIMITS.x, Math.min(FIT_LIMITS.x, f.x + dx)), y: Math.max(-FIT_LIMITS.y, Math.min(FIT_LIMITS.y, f.y + dy)) });
  const changed = f.x !== 0 || f.y !== 0 || f.s !== 1 || !!f.f || !!f.b;
  const btn = "w-8 h-8 grid place-items-center rounded-lg border border-border bg-bg text-text-muted hover:text-text";
  return (
    <div className="rounded-xl border border-border p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-text">Acomodar en el avatar</p>
          <p className="text-[11px] text-text-muted">Muévelo, cámbiale el tamaño y elige si va delante o detrás del personaje (alas, capa, mochila; o cuernos y orejas vistos de espaldas). Volteado se acomoda solo.</p>
        </div>
        <button type="button" disabled={!changed} onClick={() => clubStudio.setFit(def.id, null)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-bg text-xs font-semibold text-text-muted hover:text-text disabled:opacity-40">
          <RotateCcw size={13} /> Como viene
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-5">
        <FitLarge def={def} />
        <div className="grid grid-cols-3 gap-1" aria-label="Mover">
          <span />
          <button type="button" className={btn} onClick={() => nudge(0, -0.5)} title="Arriba (medio píxel)">
            <ArrowUp size={15} />
          </button>
          <span />
          <button type="button" className={btn} onClick={() => nudge(-0.5, 0)} title="Izquierda">
            <ArrowLeft size={15} />
          </button>
          <span className="w-8 h-8 grid place-items-center text-[10px] text-text-muted">½ px</span>
          <button type="button" className={btn} onClick={() => nudge(0.5, 0)} title="Derecha">
            <ArrowRight size={15} />
          </button>
          <span />
          <button type="button" className={btn} onClick={() => nudge(0, 0.5)} title="Abajo">
            <ArrowDown size={15} />
          </button>
          <span />
        </div>
        <div className="flex-1 min-w-[220px] space-y-2">
          {(
            [
              ["f", "De frente", [["front", "Delante"], ["back", "Detrás del personaje"]]],
              ["b", "De espaldas", [["front", "Delante"], ["back", "Detrás del personaje"], ["hide", "No se ve"]]],
            ] as const
          ).map(([k, label, opts]) => (
            <div key={k}>
              <span className="text-xs text-text-muted">{label}</span>
              <div className="flex flex-wrap gap-1 mt-1">
                {opts.map(([v, l]) => {
                  const on = (f[k] ?? "front") === v;
                  return (
                    <button key={v} type="button" onClick={() => set({ [k]: v === "front" ? undefined : v })} className={`px-2.5 py-1 rounded-lg border text-xs font-semibold ${on ? "border-primary bg-primary/15 text-text" : "border-border bg-bg text-text-muted hover:text-text"}`}>
                      {l}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {(
            [
              ["x", "Izquierda ↔ derecha", -FIT_LIMITS.x, FIT_LIMITS.x, 0.5, `${f.x > 0 ? "+" : ""}${f.x} px`],
              ["y", "Arriba ↕ abajo", -FIT_LIMITS.y, FIT_LIMITS.y, 0.5, `${f.y > 0 ? "+" : ""}${f.y} px`],
              ["s", "Tamaño", FIT_LIMITS.sMin, FIT_LIMITS.sMax, 0.05, `${Math.round(f.s * 100)}%`],
            ] as const
          ).map(([k, label, lo, hi, step, txt]) => (
            <label key={k} className="block">
              <span className="flex justify-between text-xs text-text-muted">
                {label} <b className="text-text font-mono">{txt}</b>
              </span>
              <input type="range" min={lo} max={hi} step={step} value={f[k]} onChange={(e) => set({ [k]: Number(e.target.value) })} className="w-full accent-[rgb(var(--color-primary))]" />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

/** El avatar grande con la prenda puesta (de frente, volteado y de espaldas), con cuadrícula */
function FitLarge({ def }: { def: WearDef }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const v = useStudio();
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext("2d")!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.imageSmoothingEnabled = false;
    const look: Look = { ...DEFAULT_LOOK };
    (look as unknown as Record<string, unknown>)[def.slot] = def.id;
    (look as unknown as Record<string, unknown>)[`${def.slot}Color`] = 8;
    const k = 4;
    // cuadrícula de píxeles del avatar
    g.strokeStyle = "rgba(61,53,84,0.08)";
    for (let x = 0; x <= c.width; x += k) {
      g.beginPath();
      g.moveTo(x + 0.5, 0);
      g.lineTo(x + 0.5, c.height);
      g.stroke();
    }
    for (let y = 0; y <= c.height; y += k) {
      g.beginPath();
      g.moveTo(0, y + 0.5);
      g.lineTo(c.width, y + 0.5);
      g.stroke();
    }
    g.scale(k / 2, k / 2);
    // (drawAvatar dibuja a 2× del pixel del avatar)
    const shots: Array<[number, number]> = [
      [3, 0],
      [5, 0],
      [7, 0],
    ];
    shots.forEach(([dir, frame], i) => drawAvatar(g, look, 32 + i * 64, 80, dir, frame));
  }, [def, v]);
  return <canvas ref={ref} width={384} height={184} className="rounded-xl bg-[#dcd3f5] max-w-full" style={{ imageRendering: "pixelated" }} />;
}

function ArtSlot({
  name,
  label,
  fallback,
  title,
  onEdit,
  onUpload,
}: {
  name: string;
  label: string;
  fallback?: string;
  title?: string;
  onEdit: (name: string, title: string) => void;
  onUpload: (name: string, title: string, f: File) => void;
}) {
  useStudio();
  const own = clubStudio.get().art[name];
  const src = currentArt(name);
  const size = sizeOf(name);
  const builtinName = !name.startsWith("c_");
  const t = title ?? label;
  return (
    <div className="rounded-xl border border-border bg-bg p-2 space-y-1.5">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] font-semibold text-text truncate">{label}</span>
        {own && builtinName && <span className="text-[9px] font-bold text-warning">CAMBIADO</span>}
      </div>
      <div className="h-28 rounded-lg bg-[#ece7fb] flex items-center justify-center overflow-hidden">
        {src ? <img src={src} alt="" className="max-h-full max-w-full" style={{ imageRendering: "pixelated" }} /> : <span className="text-[10px] text-text-muted px-2 text-center">{fallback || "Sin dibujo"}</span>}
      </div>
      <p className="text-[10px] text-text-muted font-mono">
        {size ? `${size.w}×${size.h}${size.maxH ? "+" : ""}` : ""}
      </p>
      <div className="flex flex-wrap gap-1">
        <button type="button" onClick={() => onEdit(name, t)} className="flex items-center gap-1 px-2 py-1 rounded-md bg-primary/15 text-primary text-[11px] font-semibold hover:bg-primary/25">
          <Pencil size={11} /> {src ? "Editar" : "Dibujar"}
        </button>
        <label className="flex items-center gap-1 px-2 py-1 rounded-md border border-border text-[11px] font-semibold text-text-muted hover:text-text cursor-pointer">
          <Upload size={11} /> Subir
          <input type="file" accept="image/png,image/*" className="hidden" onChange={(e) => e.target.files?.[0] && onUpload(name, t, e.target.files[0])} />
        </label>
        {size && size.w === AVATAR_SHEET.w && size.h === AVATAR_SHEET.h && (
          <a href={AVATAR_GUIDE} download="guia_avatar_32.png" title="Guía para dibujar en tu programa (Aseprite, Piskel…)" className="flex items-center gap-1 px-2 py-1 rounded-md border border-border text-[11px] font-semibold text-text-muted hover:text-text">
            Guía
          </a>
        )}
        {src && (
          <a href={src} download={`${name}.png`} className="flex items-center gap-1 px-2 py-1 rounded-md border border-border text-[11px] font-semibold text-text-muted hover:text-text">
            <Download size={11} />
          </a>
        )}
        {own && (
          <button
            type="button"
            onClick={() => clubStudio.setArt(name, null)}
            title={builtinName ? "Volver al dibujo original" : "Quitar este dibujo"}
            className="flex items-center gap-1 px-2 py-1 rounded-md border border-border text-[11px] font-semibold text-text-muted hover:text-danger"
          >
            {builtinName ? <RotateCcw size={11} /> : <X size={11} />}
          </button>
        )}
      </div>
    </div>
  );
}

// ════════════════════ nuevo ════════════════════

function NewItem({ tab, slot: slot0, onClose, onCreate }: { tab: Exclude<Tab, "base" | "scene">; slot: WearSlot; onClose: () => void; onCreate: (d: ItemDef, copyFrom: string | null) => void }) {
  const [kind, setKind] = useState<ItemDef["kind"]>(tab);
  const [name, setName] = useState("");
  const [price, setPrice] = useState(500);
  const [w, setW] = useState(1);
  const [d, setD] = useState(1);
  const [cat, setCat] = useState<FurniDef["cat"]>("deco");
  const [sit, setSit] = useState(false);
  const [rug, setRug] = useState(false);
  const [toggle, setToggle] = useState(false);
  const [slot, setSlot] = useState<WearSlot>(slot0);
  const [tint, setTint] = useState(true);
  const [copy, setCopy] = useState("");
  const sources = ALL_ITEMS.filter((i) => i.kind === kind && (kind !== "furni" || ((i as FurniDef).size[0] === w && (i as FurniDef).size[1] === d)) && (kind !== "wear" || (i as WearDef).slot === slot));
  const create = () => {
    const nm = name.trim() || "Nuevo";
    const id = newId(nm);
    const def: ItemDef =
      kind === "furni"
        ? { kind, id, name: nm, price, size: [w, d], cat, ...(sit ? { sit: true } : {}), ...(rug ? { rug: true } : {}), ...(toggle ? { toggle: true } : {}) }
        : kind === "wear"
          ? { kind, id, name: nm, price, slot, tint }
          : { kind, id, name: nm, price };
    onCreate(def, copy || null);
  };
  const K: Array<[ItemDef["kind"], string]> = [
    ["furni", "Mueble"],
    ["wear", "Ropa / accesorio"],
    ["floor", "Piso"],
    ["wall", "Pared"],
  ];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={onClose}>
      <div className="scrap-card scrap-paper w-full max-w-lg p-6 space-y-4" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-hand font-bold text-text">Algo nuevo para el club</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-text-muted hover:text-text hover:bg-surface-hover" aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {K.map(([k, l]) => (
            <button key={k} type="button" onClick={() => (setKind(k), setCopy(""))} className={`px-2 py-2 rounded-xl border text-xs font-semibold ${kind === k ? "border-primary bg-primary/15 text-primary" : "border-border bg-bg text-text-muted"}`}>
              {l}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-[1fr_110px] gap-3">
          <label className="block">
            <span className="text-xs text-text-muted">Nombre</span>
            <input autoFocus value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Ej: Lámpara de lava" className={`${input} mt-1 w-full`} />
          </label>
          <label className="block">
            <span className="text-xs text-text-muted">Precio</span>
            <input type="number" min={0} value={price} onChange={(e) => setPrice(Math.max(0, Math.round(Number(e.target.value) || 0)))} className={`${input} mt-1 w-full text-right`} />
          </label>
        </div>
        {kind === "furni" && (
          <div className="flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="text-xs text-text-muted">Ancho × fondo</span>
              <div className="flex gap-1 mt-1">
                <select value={w} onChange={(e) => (setW(Number(e.target.value)), setCopy(""))} className={input}>
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
                <select value={d} onChange={(e) => (setD(Number(e.target.value)), setCopy(""))} className={input}>
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </div>
            </label>
            <label className="block">
              <span className="text-xs text-text-muted">Sección</span>
              <select value={cat} onChange={(e) => setCat(e.target.value as FurniDef["cat"])} className={`${input} mt-1`}>
                {Object.entries(CAT_LABEL).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-text pb-1.5">
              <input type="checkbox" checked={sit} onChange={(e) => setSit(e.target.checked)} /> Asiento
            </label>
            <label className="flex items-center gap-2 text-sm text-text pb-1.5">
              <input type="checkbox" checked={rug} onChange={(e) => setRug(e.target.checked)} /> Tapete
            </label>
            <label className="flex items-center gap-2 text-sm text-text pb-1.5">
              <input type="checkbox" checked={toggle} onChange={(e) => setToggle(e.target.checked)} /> Se prende
            </label>
          </div>
        )}
        {kind === "wear" && (
          <div className="flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="text-xs text-text-muted">Va en</span>
              <select value={slot} onChange={(e) => (setSlot(e.target.value as WearSlot), setCopy(""))} className={`${input} mt-1`}>
                {Object.entries(SLOT_LABEL).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-text pb-1.5">
              <input type="checkbox" checked={tint} onChange={(e) => setTint(e.target.checked)} /> El jugador elige el color
            </label>
          </div>
        )}
        <label className="block">
          <span className="text-xs text-text-muted">Empezar desde</span>
          <select value={copy} onChange={(e) => setCopy(e.target.value)} className={`${input} mt-1 w-full`}>
            <option value="">En blanco (lo dibujo yo)</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                Copia del dibujo de: {s.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-2 rounded-xl border border-border bg-bg text-xs font-semibold text-text-muted hover:text-text">
            Cancelar
          </button>
          <button type="button" onClick={create} className="px-4 py-2 rounded-xl bg-primary text-white text-sm font-semibold hover:opacity-90">
            Crear
          </button>
        </div>
      </div>
    </div>
  );
}
