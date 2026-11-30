import { useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { cleanUrl, loadSettings } from "../host";
import { Card } from "./ui";

export default function Backup() {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async () => {
    const { url, key } = loadSettings();
    if (!url || !key) return setMsg("Falta la dirección del servidor o la clave (pestaña Conexión).");
    setBusy(true);
    setMsg("Descargando…");
    try {
      const r = await fetch(`${cleanUrl(url)}/hotel/backup?key=${encodeURIComponent(key)}`);
      if (!r.ok) throw new Error(r.status === 403 ? "La clave no coincide con la del servidor." : `El servidor contestó ${r.status}.`);
      const text = await r.text();
      const keys = (JSON.parse(text) as { keys?: number }).keys ?? 0;
      const path = await save({ defaultPath: `zedria-respaldo-${new Date().toISOString().slice(0, 10)}.json`, filters: [{ name: "Respaldo", extensions: ["json"] }] });
      if (!path) return setMsg("Cancelado.");
      await writeTextFile(path, text);
      setMsg(`Listo: ${keys.toLocaleString("es-MX")} registros guardados en ${path}`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="Respaldo" sub="Todo lo guardado en el servidor (jugadores, casas, niveles, objetos, Rupias, arte) en un solo archivo. Hazlo de vez en cuando y antes de cambios grandes.">
      <button type="button" className="zo-btn bg-primary text-white" disabled={busy} onClick={() => void run()}>
        Descargar respaldo
      </button>
      {msg && <p className="text-xs text-text-muted mt-3">{msg}</p>}
    </Card>
  );
}
