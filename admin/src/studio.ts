// Estudio de arte de Zedria (lado de la app de admin): el arte que cambiaste o
// dibujaste y las cosas nuevas que agregaste (muebles, ropa, pisos, paredes).
//
// Todo vive en el SERVIDOR (no en esta compu): al conectarse, el servidor manda
// la lista (custom) y las imágenes se bajan de /hotel/art/<nombre>.png. Al
// cambiar algo, se sube al momento y la página del juego lo usa sin publicar.

import { applyCustom, cleanCustom, cleanFit, isBuiltin, artSlots, ITEM_BY_ID, type CustomCatalog, type ItemDef, type WearFit } from "@/hotel/catalog";
import { setArtSource } from "@/game/render";
import { host, loadSettings, cleanUrl } from "./host";

/** Tope por imagen (en texto base64): ~220 KB de PNG */
export const ART_MAX_CHARS = 300_000;

export interface StudioData {
  items: ItemDef[];
  names: Record<string, string>;
  /** nombre de la imagen → PNG en data URL */
  art: Record<string, string>;
  /** Cómo se acomoda cada prenda o accesorio en el avatar */
  fit: Record<string, WearFit>;
}

/** Huella corta de un texto (para saber si una imagen cambió); igual que la de la Super App */
export function artHash(s: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fail(r.error);
    r.readAsDataURL(b);
  });
}

class Studio {
  private data: StudioData = { items: [], names: {}, art: {}, fit: {} };
  /** Huella de cada imagen tal como está en el servidor */
  private remote: Record<string, string> = {};
  /** Imágenes que todavía se están bajando del servidor */
  loading = 0;
  private loaded = false;
  private waiters: Array<() => void> = [];
  private listeners = new Set<() => void>();
  private sendTimer: ReturnType<typeof setTimeout> | null = null;
  private dirtyArt = new Set<string>();
  private removedArt = false;
  private lastCustom = "";
  version = 0;

  constructor() {
    // Cada vez que el servidor manda sus ajustes, se toma su catálogo (si no hay cambios por subir)
    host.subscribe(() => {
      const c = host.state.cfg?.custom;
      if (!c) return;
      const key = JSON.stringify(c);
      if (key === this.lastCustom) return;
      this.lastCustom = key;
      if (this.sendTimer || this.dirtyArt.size) return;
      void this.loadFrom(c);
    });
  }

  /** Espera a que llegue el catálogo del servidor */
  init(): Promise<void> {
    if (this.loaded) return Promise.resolve();
    return new Promise((ok) => this.waiters.push(ok));
  }

  get(): StudioData {
    return this.data;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private async loadFrom(raw: CustomCatalog): Promise<void> {
    const clean = cleanCustom({ items: raw.items ?? [], names: raw.names ?? {}, art: raw.art ?? {}, fit: raw.fit ?? {} });
    this.remote = { ...(raw.art ?? {}) };
    const art: Record<string, string> = {};
    // Lo que ya se tenía bajado y no cambió se conserva
    for (const [k, h] of Object.entries(this.remote)) if (this.data.art[k] && artHash(this.data.art[k]) === h) art[k] = this.data.art[k];
    this.data = { items: clean.items, names: clean.names, art, fit: clean.fit ?? {} };
    this.loaded = true;
    for (const w of this.waiters.splice(0)) w();
    this.apply();
    this.emit();
    // Las imágenes se bajan del servidor (de a poco)
    const { url } = loadSettings();
    const base = cleanUrl(url);
    const todo = Object.entries(this.remote).filter(([k]) => !art[k]);
    this.loading = todo.length;
    this.emit();
    for (const [name, h] of todo) {
      try {
        const r = await fetch(`${base}/hotel/art/${name}.png?h=${h}`);
        if (r.ok) this.data.art[name] = await blobToDataUrl(await r.blob());
      } catch {
        /* sin imagen: se queda como venía */
      }
      this.loading--;
      if (this.loading % 4 === 0 || !this.loading) {
        this.data = { ...this.data, art: { ...this.data.art } };
        this.apply();
        this.emit();
      }
    }
  }

  /** Lo que viaja al servidor (sin las imágenes: solo sus huellas) */
  custom(): CustomCatalog {
    const art: Record<string, string> = {};
    for (const [k, h] of Object.entries(this.remote)) art[k] = h;
    for (const [k, v] of Object.entries(this.data.art)) art[k] = artHash(v);
    return { items: this.data.items, names: this.data.names, art, fit: this.data.fit };
  }

  // ════════════════════ cambios ════════════════════

  upsertItem(def: ItemDef): void {
    const k = this.data.items.findIndex((i) => i.id === def.id);
    const items = [...this.data.items];
    if (k >= 0) items[k] = def;
    else items.push(def);
    this.data = { ...this.data, items: cleanCustom({ items, names: {}, art: {} }).items };
    this.changed();
  }

  removeItem(id: string): void {
    const def = ITEM_BY_ID[id];
    const art = { ...this.data.art };
    if (def)
      for (const n of artSlots(def)) {
        delete art[n];
        delete this.remote[n];
        this.removedArt = true;
      }
    const fit = { ...this.data.fit };
    delete fit[id];
    this.data = { ...this.data, items: this.data.items.filter((i) => i.id !== id), art, fit };
    this.changed();
  }

  setName(id: string, name: string): void {
    if (!isBuiltin(id)) {
      const it = this.data.items.find((i) => i.id === id);
      if (it) this.upsertItem({ ...it, name });
      return;
    }
    const names = { ...this.data.names };
    if (name.trim()) names[id] = name.trim().slice(0, 40);
    else delete names[id];
    this.data = { ...this.data, names };
    this.changed();
  }

  /** Acomodar una prenda o accesorio (null = como viene) */
  setFit(id: string, f: WearFit | null): void {
    const fit = { ...this.data.fit };
    const c = f ? cleanFit(f) : null;
    if (c) fit[id] = c;
    else delete fit[id];
    this.data = { ...this.data, fit };
    this.changed();
  }

  fitOf(id: string): WearFit {
    return this.data.fit[id] ?? { x: 0, y: 0, s: 1 };
  }

  setArt(name: string, dataUrl: string | null): void {
    const art = { ...this.data.art };
    if (dataUrl) {
      art[name] = dataUrl;
      this.dirtyArt.add(name);
    } else {
      delete art[name];
      delete this.remote[name];
      this.dirtyArt.delete(name);
      this.removedArt = true;
    }
    this.data = { ...this.data, art };
    this.changed();
  }

  // ════════════════════ interno ════════════════════

  private apply(): void {
    applyCustom(this.custom());
    // Las imágenes cambiadas salen de aquí; lo nuevo sin imagen no existe
    const art = this.data.art;
    setArtSource((name) => art[name] ?? (name.startsWith("c_") ? null : undefined));
  }

  private emit(): void {
    this.version++;
    for (const l of this.listeners) l();
  }

  private changed(): void {
    this.apply();
    this.emit();
    if (this.sendTimer) clearTimeout(this.sendTimer);
    this.sendTimer = setTimeout(() => this.upload(), 700);
  }

  /** Sube al servidor: primero las imágenes nuevas, luego la lista (y se borra lo quitado) */
  private upload(): void {
    this.sendTimer = null;
    if (host.state.status !== "online") {
      host.note("Sin conexión: el estudio se sube al reconectar", false);
      this.sendTimer = setTimeout(() => this.upload(), 4000);
      return;
    }
    for (const name of this.dirtyArt) {
      const v = this.data.art[name];
      if (!v) continue;
      const data = v.slice(v.indexOf(",") + 1);
      if (data.length > ART_MAX_CHARS) {
        host.note(`La imagen ${name} es demasiado grande`, false);
        continue;
      }
      const hash = artHash(v);
      host.send({ t: "art-put", name, hash, data });
      this.remote[name] = hash;
    }
    this.dirtyArt.clear();
    const custom = this.custom();
    host.send({ t: "catalog", custom });
    // Quitar imágenes: el servidor borra las que no estén en la lista (la lista es la suya + los cambios)
    if (this.removedArt) host.send({ t: "art-sync", art: custom.art });
    this.removedArt = false;
    this.lastCustom = "";
    host.note("Estudio guardado en el servidor");
  }
}

export const clubStudio = new Studio();
