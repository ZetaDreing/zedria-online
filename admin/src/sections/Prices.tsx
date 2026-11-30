import { useEffect, useState } from "react";
import { FLOORS, FURNI, WALLS, WEAR, type CatalogOverrides, type ItemDef } from "@/hotel/catalog";
import { host, type HostState } from "../host";
import { Card, Offline } from "./ui";

const GROUPS: Array<{ title: string; items: ItemDef[] }> = [
  { title: "Muebles", items: FURNI },
  { title: "Ropa y pelo", items: WEAR },
  { title: "Pisos", items: FLOORS },
  { title: "Paredes", items: WALLS },
];

/** Precios de la tienda: vacío = el de siempre; también se puede quitar de la venta */
export default function Prices({ s }: { s: HostState }) {
  const online = s.status === "online";
  const [o, setO] = useState<CatalogOverrides>({});
  const [dirty, setDirty] = useState(false);
  const [open, setOpen] = useState(0);
  const [q, setQ] = useState("");
  useEffect(() => {
    if (s.cfg && !dirty) setO(s.cfg.overrides ?? {});
  }, [s.cfg, dirty]);
  const prices = o.prices ?? {};
  const disabled = o.disabled ?? [];
  const edit = (next: CatalogOverrides) => (setO(next), setDirty(true));
  const t = q.trim().toLowerCase();
  const items = GROUPS[open].items.filter((it) => !t || it.name.toLowerCase().includes(t) || it.id.includes(t));
  return (
    <>
      <Offline online={online} />
      <Card title="Precios de la tienda" sub="Vacío = el precio normal. «Quitado» lo saca de la venta (quien ya lo tiene lo conserva).">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          {GROUPS.map((g, k) => (
            <button key={g.title} type="button" onClick={() => setOpen(k)} className={`zo-btn ${open === k ? "bg-primary text-white" : "bg-bg text-text-muted"}`}>
              {g.title} ({g.items.length})
            </button>
          ))}
          <input className="zo-field w-52 ml-auto" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button type="button" className="zo-btn bg-success text-white" disabled={!online || !dirty} onClick={() => (host.hello({ overrides: o }), setDirty(false))}>
            Guardar cambios
          </button>
        </div>
        <div className="divide-y divide-border">
          {items.map((it) => {
            const on = !disabled.includes(it.id);
            return (
              <div key={it.id} className={`flex items-center gap-3 py-1.5 ${on ? "" : "opacity-50"}`}>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm truncate">{it.name}</span>
                  <span className="block text-[11px] text-text-muted font-mono">{it.id}</span>
                </span>
                <span className="text-[11px] text-text-muted w-28 text-right">normal: {it.price === 0 ? "gratis" : it.price.toLocaleString("es-MX")}</span>
                <input
                  className="zo-field w-24 text-right"
                  type="number"
                  min={0}
                  placeholder={String(it.price)}
                  disabled={it.price === 0}
                  value={prices[it.id] ?? ""}
                  onChange={(e) => {
                    const next = { ...prices };
                    if (e.target.value === "") delete next[it.id];
                    else next[it.id] = Math.max(0, Math.round(Number(e.target.value) || 0));
                    edit({ ...o, prices: next });
                  }}
                />
                <button
                  type="button"
                  disabled={it.price === 0}
                  onClick={() => edit({ ...o, disabled: on ? [...disabled, it.id] : disabled.filter((x) => x !== it.id) })}
                  className={`zo-btn w-24 ${on ? "bg-success/20 text-success" : "bg-bg text-text-muted"}`}
                >
                  {on ? "En venta" : "Quitado"}
                </button>
              </div>
            );
          })}
        </div>
      </Card>
    </>
  );
}
