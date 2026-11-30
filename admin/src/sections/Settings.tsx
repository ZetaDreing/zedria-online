import { useEffect, useState } from "react";
import { host, type HostState } from "../host";
import { Card, Field, Offline } from "./ui";

export default function Settings({ s }: { s: HostState }) {
  const online = s.status === "online";
  const c = s.cfg;
  const [currency, setCurrency] = useState("");
  const [daily, setDaily] = useState(0);
  const [platform, setPlatform] = useState("kick");
  const [start, setStart] = useState(0);
  useEffect(() => {
    if (!c) return;
    setCurrency(c.currency);
    setDaily(c.daily);
    setPlatform(c.platform ?? "kick");
    setStart(c.bank.start);
  }, [c]);
  return (
    <>
      <Offline online={online} />
      <Card title="El juego" sub="Se guardan en el servidor: valen aunque esta app esté cerrada.">
        <div className="grid gap-3 max-w-md">
          <Field label="Nombre de la moneda">
            <input className="zo-field w-full" maxLength={24} value={currency} onChange={(e) => setCurrency(e.target.value)} />
          </Field>
          <Field label="Recompensa diaria (0 = apagada)">
            <input className="zo-field w-40" type="number" min={0} value={daily} onChange={(e) => setDaily(Math.max(0, Math.floor(Number(e.target.value) || 0)))} />
          </Field>
          <Field label="Con qué cuenta se entra">
            <select className="zo-field w-40" value={platform} onChange={(e) => setPlatform(e.target.value)}>
              <option value="kick">Kick</option>
              <option value="twitch">Twitch</option>
            </select>
          </Field>
          <p className="text-xs text-text-muted">Solo se acepta una plataforma: las Rupias y el progreso van por nombre de usuario.</p>
          <div>
            <button type="button" className="zo-btn bg-primary text-white" disabled={!online || !currency.trim()} onClick={() => host.hello({ currency: currency.trim(), daily, platform })}>
              Guardar
            </button>
          </div>
        </div>
      </Card>
      <Card title="Saldo inicial" sub="Las Rupias con las que empieza quien entra por primera vez.">
        <div className="flex items-end gap-2">
          <Field label="Rupias">
            <input className="zo-field w-40" type="number" min={0} value={start} onChange={(e) => setStart(Math.max(0, Math.floor(Number(e.target.value) || 0)))} />
          </Field>
          <button type="button" className="zo-btn bg-primary text-white" disabled={!online || !c?.bank.ready} onClick={() => host.bank({ k: "start", v: start })}>
            Guardar
          </button>
        </div>
      </Card>
    </>
  );
}
