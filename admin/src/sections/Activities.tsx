import { useEffect, useState } from "react";
import { host, type ActivityCfg, type HostState } from "../host";
import { Card, Field, Offline } from "./ui";

const ROWS = [
  ["mining", "Mina", "Herrería y gremio: lo que se paga por minerales y botín."],
  ["fishing", "Pesca", "Lo que se paga por los peces."],
  ["farming", "Granja", "Lo que se paga por las cosechas."],
] as const;

export default function Activities({ s }: { s: HostState }) {
  const online = s.status === "online";
  const c = s.cfg;
  const [act, setAct] = useState<Record<string, ActivityCfg>>({});
  const [cas, setCas] = useState({ on: true, min: 10, max: 20000 });
  useEffect(() => {
    if (!c) return;
    setAct({ mining: c.mining, fishing: c.fishing, farming: c.farming });
    setCas(c.casino);
  }, [c]);
  return (
    <>
      <Offline online={online} />
      <Card title="Actividades" sub="Abrir o cerrar cada actividad y ajustar cuánto se paga (100% = normal).">
        <div className="divide-y divide-border">
          {ROWS.map(([id, name, sub]) => {
            const v = act[id] ?? { on: true, mult: 100 };
            return (
              <div key={id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="flex-1 min-w-[180px]">
                  <b className="block">{name}</b>
                  <span className="text-xs text-text-muted">{sub}</span>
                </span>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={v.on} onChange={(e) => setAct({ ...act, [id]: { ...v, on: e.target.checked } })} /> Abierta
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input className="zo-field w-20 text-right" type="number" min={10} max={500} value={v.mult} onChange={(e) => setAct({ ...act, [id]: { ...v, mult: Math.max(10, Math.min(500, Math.round(Number(e.target.value) || 100))) } })} />%
                </label>
                <button type="button" className="zo-btn bg-primary text-white" disabled={!online} onClick={() => host.hello({ [id]: v })}>
                  Guardar
                </button>
              </div>
            );
          })}
        </div>
      </Card>
      <Card title="Casino" sub="Ruleta y blackjack: si está abierto y los límites de apuesta.">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={cas.on} onChange={(e) => setCas({ ...cas, on: e.target.checked })} /> Abierto
          </label>
          <Field label="Apuesta mínima">
            <input className="zo-field w-28" type="number" min={1} value={cas.min} onChange={(e) => setCas({ ...cas, min: Math.max(1, Math.floor(Number(e.target.value) || 1)) })} />
          </Field>
          <Field label="Apuesta máxima">
            <input className="zo-field w-32" type="number" min={1} value={cas.max} onChange={(e) => setCas({ ...cas, max: Math.max(1, Math.floor(Number(e.target.value) || 1)) })} />
          </Field>
          <button type="button" className="zo-btn bg-primary text-white" disabled={!online} onClick={() => host.hello({ casino: cas })}>
            Guardar
          </button>
        </div>
      </Card>
    </>
  );
}
