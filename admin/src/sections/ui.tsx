// Piezas comunes de las secciones
import type { ReactNode } from "react";

export function Card({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="zo-card mb-5">
      <h2 className="text-base font-bold mb-1">{title}</h2>
      {sub && <p className="text-xs text-text-muted mb-3">{sub}</p>}
      {children}
    </section>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs text-text-muted mb-1">{label}</span>
      {children}
    </label>
  );
}

export function Offline({ online }: { online: boolean }) {
  return online ? null : <p className="text-xs text-warning mb-3">Sin conexión con el servidor: conéctate en la pestaña Conexión.</p>;
}

export const fmt = (n: number) => n.toLocaleString("es-MX");
