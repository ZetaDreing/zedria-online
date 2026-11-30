import { useState } from "react";
import { host, type HostState } from "../host";
import { Card, Field, Offline, fmt } from "./ui";

const LOGIN = /^[a-z0-9_]{2,25}$/;

export default function Rupias({ s }: { s: HostState }) {
  const online = s.status === "online";
  const [who, setWho] = useState("");
  const [n, setN] = useState(100);
  const login = who.trim().toLowerCase().replace(/^@/, "");
  const ok = online && LOGIN.test(login) && !!s.cfg?.bank.ready;
  const bal = s.bal[login];
  const cur = s.cfg?.currency ?? "Rupias";
  return (
    <>
      <Offline online={online} />
      <Card title={cur} sub="Las Rupias viven en el servidor de Zedria. Aquí puedes ver, dar, quitar o poner el saldo de alguien.">
        <div className="flex flex-wrap items-end gap-2 mb-3">
          <Field label="Usuario">
            <input className="zo-field w-52" value={who} placeholder="usuario" onChange={(e) => setWho(e.target.value)} onKeyDown={(e) => e.key === "Enter" && ok && host.balance(login)} />
          </Field>
          <button type="button" className="zo-btn bg-bg text-text" disabled={!ok} onClick={() => host.balance(login)}>
            Ver saldo
          </button>
        </div>
        {bal !== undefined && (
          <p className="text-sm mb-3">
            @{login} tiene <b>{fmt(bal)}</b> {cur}
          </p>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Cantidad">
            <input className="zo-field w-36" type="number" min={0} value={n} onChange={(e) => setN(Math.max(0, Math.floor(Number(e.target.value) || 0)))} />
          </Field>
          <button type="button" className="zo-btn bg-success text-white" disabled={!ok || !n} onClick={() => host.bank({ k: "d", u: login, n })}>
            Dar
          </button>
          <button type="button" className="zo-btn bg-danger text-white" disabled={!ok || !n} onClick={() => host.bank({ k: "d", u: login, n: -n })}>
            Quitar
          </button>
          <button type="button" className="zo-btn bg-primary text-white" disabled={!ok} onClick={() => host.bank({ k: "s", u: login, v: n })}>
            Poner exacto
          </button>
        </div>
        {s.cfg && !s.cfg.bank.ready && <p className="text-xs text-warning mt-3">El banco del servidor todavía no está listo.</p>}
      </Card>
    </>
  );
}
