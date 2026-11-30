import { useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { host, loadSettings, saveSettings, cleanUrl, type HostState } from "../host";
import { Card, Field } from "./ui";

export default function Connection({ s }: { s: HostState }) {
  const [v, setV] = useState(loadSettings);
  const [check, setCheck] = useState("");
  const save = () => {
    saveSettings({ ...v, url: cleanUrl(v.url), pages: v.pages.trim() });
    host.connect();
  };
  const test = async () => {
    setCheck("Probando…");
    try {
      const r = await fetch(`${cleanUrl(v.url)}/check`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: v.key }) });
      const d = (await r.json()) as { hostKey?: string };
      setCheck(d.hostKey === "ok" ? "La clave es correcta." : d.hostKey === "missing" ? "El servidor no tiene HOST_KEY (npx wrangler secret put HOST_KEY)." : "La clave no coincide con la del servidor.");
    } catch {
      setCheck("No se pudo llegar al servidor: revisa la dirección.");
    }
  };
  return (
    <>
      <Card title="Servidor" sub="La dirección que te dio «npx wrangler deploy» en la carpeta server, y la clave HOST_KEY que le pusiste.">
        <div className="grid gap-3 max-w-xl">
          <Field label="Dirección del servidor">
            <input className="zo-field w-full" value={v.url} placeholder="https://zedria-online.tu-subdominio.workers.dev" onChange={(e) => setV({ ...v, url: e.target.value })} />
          </Field>
          <Field label="Clave de anfitrión (HOST_KEY)">
            <input className="zo-field w-full" type="password" value={v.key} onChange={(e) => setV({ ...v, key: e.target.value })} />
          </Field>
          <Field label="Página del juego">
            <input className="zo-field w-full" value={v.pages} onChange={(e) => setV({ ...v, pages: e.target.value })} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="zo-btn bg-primary text-white" onClick={save}>
              Guardar y conectar
            </button>
            <button type="button" className="zo-btn bg-bg text-text" onClick={() => void test()} disabled={!v.url || !v.key}>
              Probar clave
            </button>
            <button type="button" className="zo-btn bg-bg text-text" onClick={() => void openUrl(v.pages)} disabled={!v.pages}>
              Abrir la página
            </button>
          </div>
          {check && <p className="text-xs text-text-muted">{check}</p>}
          <p className="text-xs text-text-muted">
            Estado: <b className={s.status === "online" ? "text-success" : "text-warning"}>{s.status === "online" ? "conectado" : s.status === "connecting" ? "conectando" : "sin conexión"}</b>
            {s.cfg && ` · banco ${s.cfg.bank.ready ? "listo" : "sin preparar"}`}
          </p>
        </div>
      </Card>
      <Card title="Registro" sub="Lo que la app hizo en esta sesión.">
        {!s.log.length ? (
          <p className="text-xs text-text-muted">Nada todavía.</p>
        ) : (
          <div className="max-h-72 overflow-y-auto divide-y divide-border text-sm">
            {s.log.map((r, i) => (
              <div key={`${r.at}-${i}`} className="flex gap-3 py-1">
                <span className="w-20 shrink-0 font-mono text-xs text-text-muted">{new Date(r.at).toLocaleTimeString("es-MX")}</span>
                <span className={r.ok ? "text-text" : "text-warning"}>{r.text}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
