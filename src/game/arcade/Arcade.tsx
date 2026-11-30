/**
 * La maquinita vista de frente, como si estuvieras parado delante de ella:
 * letrero arriba, la pantalla (con rayitas de tele vieja) y el tablero con la
 * palanca y los botones (se pueden usar con el mouse, el dedo o el teclado).
 * La pantalla de inicio y la de «fin del juego» se dibujan en la misma
 * pantalla con letras de pixeles, con los récords de todos.
 */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from "react";
import { ARCADE_BY_ID, ARCADE_GAMES, type ArcadeScore } from "@/hotel/arcade";
import { soundOn } from "../sounds";
import { GAME_IMPL } from "./games";
import { pixelText, textWidth, type ArcadeGame, type ArcadeSound, type Dir } from "./types";

type Msg = Record<string, unknown> & { t: string };
const listeners = new Set<(m: Msg) => void>();
/** Lo que manda el servidor de las maquinitas (ar-top) */
export function arcadeEmit(m: Msg): void {
  for (const f of listeners) f(m);
}

// ── sonidos de maquinita (bips sintetizados) ──
let ac: AudioContext | null = null;
function beep(notes: Array<[number, number]>, type: OscillatorType = "square", vol = 0.05): void {
  if (!soundOn()) return;
  try {
    ac ??= new AudioContext();
    let t = ac.currentTime;
    for (const [f, d] of notes) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + d);
      t += d * 0.9;
    }
  } catch {
    // sin audio
  }
}
let lastEat = 0;
const SOUNDS: Record<ArcadeSound, () => void> = {
  start: () => beep([[523, 0.12], [659, 0.12], [784, 0.12], [1046, 0.22]]),
  eat: () => {
    const now = performance.now();
    if (now - lastEat < 90) return;
    lastEat = now;
    beep([[Math.round(now / 90) % 2 ? 620 : 520, 0.05]], "triangle", 0.06);
  },
  power: () => beep([[300, 0.08], [450, 0.08], [600, 0.12]], "sawtooth", 0.04),
  ghost: () => beep([[880, 0.06], [1320, 0.1]], "square", 0.05),
  die: () => beep([[620, 0.12], [520, 0.12], [420, 0.14], [300, 0.3]], "triangle", 0.07),
  level: () => beep([[784, 0.1], [988, 0.1], [1175, 0.1], [1568, 0.25]]),
  bonus: () => beep([[1046, 0.08], [1318, 0.12]], "triangle", 0.07),
  life: () => beep([[1046, 0.1], [1318, 0.1], [1568, 0.2]]),
  over: () => beep([[392, 0.2], [330, 0.2], [262, 0.4]], "triangle", 0.07),
};
const click = () => beep([[880, 0.03]], "square", 0.03);

const KEYS: Record<string, Dir> = { arrowup: "up", w: "up", arrowdown: "down", s: "down", arrowleft: "left", a: "left", arrowright: "right", d: "right" };
const shortName = (n: string) =>
  n
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9_ ]/g, "")
    .slice(0, 14);
const fmt = (n: number) => String(n);

interface Shown {
  top: ArcadeScore[];
  best: number;
  me: string;
  last: { score: number; rank: number } | null;
}

/** Ancho (en pixeles del juego) de cada costado de la pantalla */
const SIDE = 64;

/** Costado derecho: los 5 mejores y los controles */
function drawSide(g: CanvasRenderingContext2D, w: number, h: number, t: number, s: Shown, playing: boolean, controls: string[] = ["FLECHAS MOVER"]): void {
  g.imageSmoothingEnabled = false;
  g.fillStyle = "#0a0614";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#2a1a4a";
  g.fillRect(0, 0, 1, h);
  let y = 8;
  // los controles van abajo; los mejores, los que quepan arriba
  const cy = h - 30 - controls.length * 8;
  const fitN = Math.max(1, Math.min(5, Math.floor((cy - 24 - 18) / 17)));
  pixelText(g, `TOP ${fitN}`, 4, y, "#d88cff");
  y += 10;
  s.top.slice(0, fitN).forEach((r, k) => {
    const c = r.login === s.me ? "#ffd34a" : k === 0 ? "#ffb04a" : "#b8b0d8";
    pixelText(g, `${k + 1} ${shortName(r.name).slice(0, 12)}`, 4, y, c);
    pixelText(g, fmt(r.score), w - 4 - textWidth(fmt(r.score)), y + 7, c);
    y += 17;
  });
  if (!s.top.length) {
    pixelText(g, "SIN RECORDS", 4, y, "#7a70a0");
    y += 10;
  }
  y = cy - 22;
  pixelText(g, "TU MEJOR", 4, y, "#9af0ff");
  pixelText(g, fmt(s.best), 4, y + 8, "#ffffff");
  y = cy;
  const blink = Math.floor(t * 2) % 2 === 0;
  pixelText(g, "CONTROLES", 4, y, "#d88cff");
  controls.forEach((c, k) => pixelText(g, c, 4, y + 10 + k * 8, "#ffffff"));
  y += 10 + controls.length * 8;
  pixelText(g, playing ? "A PAUSA" : "A JUGAR", 4, y, blink || playing ? "#3a8cff" : "#ffffff");
  pixelText(g, "B SALIR", 4, y + 8, "#3fbf5a");
}

/** Pantalla de inicio / fin del juego, dibujada con letras de pixeles */
function drawAttract(g: CanvasRenderingContext2D, w: number, h: number, t: number, name: string, mode: "title" | "over", s: Shown, parade?: (g: CanvasRenderingContext2D, t: number, y: number, w: number) => void): void {
  g.fillStyle = "#0c0618";
  g.fillRect(0, 0, w, h);
  // estrellitas
  for (let k = 0; k < 40; k++) {
    const x = (k * 37) % w;
    const y = (k * 53 + Math.floor(t * 6)) % h;
    g.fillStyle = k % 3 ? "#2a2050" : "#4a3a80";
    g.fillRect(x, y, 1, 1);
  }
  const center = (txt: string, y: number, c: string, scale = 1) => {
    g.save();
    g.translate(Math.round((w - textWidth(txt) * scale) / 2), y);
    g.scale(scale, scale);
    pixelText(g, txt, 0, 0, c, "#000000");
    g.restore();
  };
  const blink = Math.floor(t * 2.5) % 2 === 0;
  let y = 8;
  if (mode === "title") {
    center(name, y, "#f39a3c", 2);
    y += 16;
    if (blink) center("PRESIONA A PARA JUGAR", y, "#ffffff");
  } else {
    center("FIN DEL JUEGO", y, "#ff6a8a", 2);
    y += 16;
    const sc = s.last?.score ?? 0;
    center(`${fmt(sc)} PUNTOS`, y, "#ffd34a");
    y += 8;
    const r = s.last?.rank ?? 0;
    const msg = r === 1 ? "PRIMER LUGAR DEL CLUB!" : r > 0 ? `ENTRASTE EN EL LUGAR ${r}` : sc > 0 && sc >= s.best ? "TU MEJOR PUNTAJE!" : "SIGUE INTENTANDO";
    if (blink || r === 0) center(msg, y, r > 0 ? "#9af0ff" : "#d88cff");
  }
  y += 12;
  parade?.(g, t, y, w);
  y += 16;
  center("RECORDS DEL CLUB", y, "#d88cff");
  y += 9;
  if (!s.top.length) {
    center("NADIE HA JUGADO", y + 8, "#a8a0c8");
    center("SE EL PRIMERO!", y + 16, "#a8a0c8");
  }
  s.top.slice(0, 10).forEach((r, k) => {
    const mine = r.login === s.me;
    const c = mine ? "#ffd34a" : k === 0 ? "#ffb04a" : k < 3 ? "#f4e0c0" : "#b8b0d8";
    const left = `${String(k + 1).padStart(2, " ")}. ${shortName(r.name)}`;
    const right = fmt(r.score);
    pixelText(g, left, 8, y, c);
    pixelText(g, right, w - 8 - textWidth(right), y, c);
    // puntitos entre el nombre y los puntos
    g.fillStyle = "#3a3060";
    for (let x = 8 + textWidth(left) + 3; x < w - 8 - textWidth(right) - 3; x += 3) g.fillRect(x, y + 4, 1, 1);
    y += 8;
  });
  const foot = `TU MEJOR ${fmt(s.best)}`;
  pixelText(g, foot, 8, h - 18, "#9af0ff");
  pixelText(g, mode === "title" ? "A JUGAR  B SALIR" : "A OTRA VEZ  B SALIR", 8, h - 9, "#ffffff");
}

export function ArcadePanel({ game: initial, me, send, onClose }: { game: string | null; me: string; send: (m: Record<string, unknown>) => void; onClose: () => void }) {
  const [game, setGame] = useState<string | null>(initial ?? (ARCADE_GAMES.length === 1 ? ARCADE_GAMES[0].id : null));
  const info = game ? ARCADE_BY_ID[game] : null;
  const impl = game ? GAME_IMPL[game] : null;
  const [screen, setScreen] = useState<"title" | "play" | "over">("title");
  const shown = useRef<Shown>({ top: [], best: 0, me, last: null });
  const [best, setBest] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const marquee = useRef<HTMLCanvasElement>(null);
  const running = useRef<ArcadeGame | null>(null);
  const [scale, setScale] = useState(3);
  const [wide, setWide] = useState(true);
  /** Celular acostado: palanca a la izquierda, pantalla al centro y botones a la derecha */
  const [lay, setLay] = useState(false);
  const sideL = useRef<HTMLCanvasElement>(null);
  const sideR = useRef<HTMLCanvasElement>(null);
  const [stick, setStick] = useState<Dir | null>(null);
  const [lit, setLit] = useState<number | null>(null);

  // Récords de este juego
  useEffect(() => {
    if (!game) return;
    const f = (m: Msg) => {
      if (m.t !== "ar-top" || m.game !== game) return;
      shown.current.top = Array.isArray(m.top) ? (m.top as ArcadeScore[]) : [];
      shown.current.best = Number(m.best) || 0;
      setBest(shown.current.best);
      if (typeof m.rank === "number" && shown.current.last) shown.current.last.rank = m.rank as number;
    };
    listeners.add(f);
    send({ t: "ar-top", game });
    return () => {
      listeners.delete(f);
    };
  }, [game]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tamaño: lo más grande que quepa con el letrero y el tablero
  useEffect(() => {
    if (!impl) return;
    const fit = () => {
      // pantalla ancha: el juego al centro y un panel a cada lado (si cabe)
      const lay = window.innerHeight <= 500 && window.innerWidth > window.innerHeight;
      setLay(lay);
      // acostado: los paneles de los lados solo si sobra ancho junto a la palanca y los botones
      const wide = lay ? window.innerWidth - 360 >= (impl.w + SIDE * 2) * ((window.innerHeight - 56) / impl.h) : window.innerWidth >= 700;
      setWide(wide);
      const k = lay
        ? Math.min(4, (window.innerWidth - 360) / (impl.w + (wide ? SIDE * 2 : 0)), (window.innerHeight - 56) / impl.h)
        : Math.min(4, (window.innerWidth - 90) / (impl.w + (wide ? SIDE * 2 : 0)), (window.innerHeight - 330) / impl.h);
      // en grande: veces enteras (pixeles parejos); en chico, lo que quepa
      setScale(k >= 2 ? Math.floor(k) : Math.max(1, Math.floor(k * 4) / 4));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [impl]);

  // Letrero animado
  useEffect(() => {
    const c = marquee.current;
    if (!c || !impl?.marquee) return;
    const g = c.getContext("2d")!;
    let raf = 0;
    const loop = (now: number) => {
      impl.marquee!(g, now / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [impl]);

  // Los costados de la pantalla: arte del juego a la izquierda; récords y controles a la derecha
  useEffect(() => {
    if (!impl || !wide) return;
    let raf = 0;
    const loop = (now: number) => {
      const t = now / 1000;
      const l = sideL.current?.getContext("2d");
      const r = sideR.current?.getContext("2d");
      if (l) {
        l.imageSmoothingEnabled = false;
        l.fillStyle = "#0a0614";
        l.fillRect(0, 0, SIDE, impl.h);
        if (impl.side) impl.side(l, t, SIDE, impl.h);
      }
      if (r) drawSide(r, SIDE, impl.h, t, shown.current, screen === "play", impl.controls);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [impl, wide, screen]);

  // Pantalla de inicio / fin (mientras no se juega)
  useEffect(() => {
    if (screen === "play" || !impl || !info || !canvas.current) return;
    const c = canvas.current;
    c.width = impl.w;
    c.height = impl.h;
    const g = c.getContext("2d")!;
    g.imageSmoothingEnabled = false;
    let raf = 0;
    const loop = (now: number) => {
      drawAttract(g, impl.w, impl.h, now / 1000, info.name.toUpperCase(), screen, shown.current, impl.parade);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [screen, impl, info]);

  // El juego corriendo
  useEffect(() => {
    if (screen !== "play" || !impl || !canvas.current || !game) return;
    send({ t: "ar-start", game });
    const g = impl.create(
      canvas.current,
      {
        onOver: (score) => {
          send({ t: "ar-score", game, score });
          shown.current.last = { score, rank: 0 };
          window.setTimeout(() => setScreen("over"), 1600);
        },
        sound: (s) => SOUNDS[s](),
      },
      best,
    );
    running.current = g;
    const blur = () => g.pause(true);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("blur", blur);
      g.destroy();
      running.current = null;
    };
  }, [screen, impl, game]); // eslint-disable-line react-hooks/exhaustive-deps

  const pressA = () => {
    setLit(0);
    window.setTimeout(() => setLit(null), 140);
    if (screen === "play") running.current?.action();
    else if (impl) setScreen("play");
  };
  const pressB = () => {
    click();
    onClose();
  };
  const move = (d: Dir | null) => {
    setStick(d);
    running.current?.setDir(d);
  };

  // Teclado: flechas/WASD mueven la palanca; Enter o espacio = A
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      const k = e.key.toLowerCase();
      if (KEYS[k]) {
        move(KEYS[k]);
        e.preventDefault();
        e.stopPropagation();
      } else if (screen === "play" && running.current?.press && (k === " " || k === "x" || k === "z" || k === "c")) {
        // teclas de los otros botones (si el juego los usa)
        if (e.repeat) return;
        const b = k === " " ? 3 : k === "x" ? 2 : k === "c" ? 4 : 5;
        running.current.press(b);
        setLit(b);
        window.setTimeout(() => setLit(null), 120);
        e.preventDefault();
        e.stopPropagation();
      } else if (k === "enter" || k === " " || (k === "p" && screen === "play")) {
        if (e.repeat) return;
        pressA();
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (KEYS[e.key.toLowerCase()]) move(null);
    };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
    };
  });

  // La palanca con el mouse o el dedo
  const stickRef = useRef<HTMLDivElement>(null);
  const stickAt = (e: RPointerEvent) => {
    const r = stickRef.current?.getBoundingClientRect();
    if (!r) return;
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    if (Math.hypot(dx, dy) < 8) return;
    move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  };
  // Deslizar sobre la pantalla también mueve
  const swipe = useRef<{ x: number; y: number } | null>(null);

  const cab = impl?.cab ?? { side1: "#ff6aa8", side2: "#3a8cff", body: "#1c1626", buttons: ["#3a8cff", "#3fbf5a", "#ff6aa8", "#3a8cff", "#ffc83a", "#ff6aa8"] };
  const vars = { "--cab-1": cab.side1, "--cab-2": cab.side2, "--cab-body": cab.body } as CSSProperties;
  const W = (impl?.w ?? 168) * scale;
  const H = (impl?.h ?? 190) * scale;

  return (
    <div className="ar-layer" onContextMenu={(e) => e.preventDefault()}>
      <div className="ar-room" onClick={onClose} />
      <button type="button" className="ar-leave" onClick={onClose}>
        ✕ Salir
      </button>
      <div className={`ar-cabinet ar-cabinet--${game ?? "x"} ${lay ? "is-lay" : ""}`} style={vars}>
        <div className="ar-marquee2">
          {impl?.marquee ? <canvas ref={marquee} width={168} height={30} style={{ width: Math.min(W * 0.8, 168 * 2), height: Math.min(W * 0.8, 168 * 2) * (30 / 168) }} /> : <b>{info?.name ?? "Maquinita"}</b>}
        </div>
        <div className="ar-face">
          <div className="ar-bezel">
            {!info ? (
              <div className="ar-pick">
                <p>¿A qué quieres jugar?</p>
                {ARCADE_GAMES.map((g) => (
                  <button key={g.id} type="button" className="ar-btn" onClick={() => setGame(g.id)}>
                    {g.name}
                  </button>
                ))}
              </div>
            ) : (
              <div className="ar-crt" style={{ width: W + (wide ? SIDE * 2 * scale : 0), height: H }}>
                {wide && <canvas ref={sideL} className="ar-side" width={SIDE} height={impl?.h ?? 190} style={{ width: SIDE * scale, height: H }} />}
                <canvas
                  key={screen === "play" ? "play" : "attract"}
                  ref={canvas}
                  className="ar-screen2"
                  style={{ width: W, height: H }}
                  onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
                  onPointerUp={(e) => {
                    const s0 = swipe.current;
                    swipe.current = null;
                    if (!s0) return;
                    const dx = e.clientX - s0.x;
                    const dy = e.clientY - s0.y;
                    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) {
                      if (screen !== "play") pressA();
                      return;
                    }
                    move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
                    window.setTimeout(() => move(null), 150);
                  }}
                />
                {wide && <canvas ref={sideR} className="ar-side" width={SIDE} height={impl?.h ?? 190} style={{ width: SIDE * scale, height: H }} />}
              </div>
            )}
          </div>
        </div>
        <div className="ar-deck">
          <div
            ref={stickRef}
            className={`ar-stick ${stick ? `is-${stick}` : ""}`}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              stickAt(e);
            }}
            onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && stickAt(e)}
            onPointerUp={() => move(null)}
            onPointerCancel={() => move(null)}
            role="group"
            aria-label="Palanca"
          >
            <span className="ar-stick__base" />
            <span className="ar-stick__rod">
              <span className="ar-stick__ball" />
            </span>
          </div>
          <div className="ar-buttons">
            {cab.buttons.map((c, k) => (
              <button
                key={k}
                type="button"
                className={`ar-push ${lit === k ? "is-lit" : ""} ${k > 1 && impl?.labels?.[k - 2] ? "has-label" : ""}`}
                style={{ "--b": c } as CSSProperties}
                aria-label={k === 0 ? "A" : k === 1 ? "B" : `Botón ${k + 1}`}
                onPointerDown={() => {
                  if (k === 0) pressA();
                  else if (k === 1) pressB();
                  else {
                    if (screen === "play" && running.current?.press) running.current.press(k);
                    else click();
                    setLit(k);
                    window.setTimeout(() => setLit(null), 140);
                  }
                }}
              >
                {k === 0 ? "A" : k === 1 ? "B" : impl?.labels?.[k - 2] ?? ""}
              </button>
            ))}
          </div>
        </div>
        <p className="ar-hint">⌨️ Flechas o WASD · Enter = A · Esc = salir</p>
      </div>
    </div>
  );
}
