/**
 * Karaoke: la pantalla gigante (un video de YouTube encima del mueble, que todos
 * ven en el mismo segundo), la cola de canciones, el chat de voz y lo que mueve
 * las luces (las voces del chat y el ritmo que marque alguien).
 *
 * El sonido del video de YouTube no se puede medir (viene de otra página), así
 * que las luces siguen las voces del chat y el ritmo marcado con el botón 🥁.
 */
import { useEffect, useRef, useState } from "react";
import { KARAOKE_ROOM, KR_SCREEN, KY_PER_USER, VC_MAX, skipNeeded, youtubeId, type KaraokeState } from "@/hotel/karaoke";
import type { Room } from "@/hotel/model";
import { iso, type AvState } from "./render";
import { KARA } from "./kara-fx";
import type { VoiceChat, VoicePeer } from "./voice";
import type { VoiceRoomApi } from "./VoiceRoom";
import { Shell } from "./Casino";
import { play } from "./sounds";

type Msg = Record<string, unknown>;

// ════════════════════ mensajes ════════════════════

const listeners = new Set<(m: Msg) => void>();
/** Los mensajes «ky…» y «vc-…» llegan aquí */
export function karaEmit(m: Msg): void {
  for (const f of listeners) f(m);
}
export const isKaraMsg = (t: string): boolean => t === "ky" || t.startsWith("ky-");

// ════════════════════ YouTube ════════════════════

interface YTPlayer {
  loadVideoById(o: { videoId: string; startSeconds?: number }): void;
  cueVideoById(o: { videoId: string; startSeconds?: number }): void;
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(s: number, allow: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getVideoData(): { video_id?: string; title?: string };
  setVolume(v: number): void;
  mute(): void;
  unMute(): void;
  destroy(): void;
}
interface YTNs {
  Player: new (el: HTMLElement, o: Record<string, unknown>) => YTPlayer;
}
/** La API de YouTube vive en window (sin declararla global: el overlay ya declara la suya) */
const W = window as unknown as { YT?: YTNs; onYouTubeIframeAPIReady?: () => void };
let ytLoading: Promise<YTNs> | null = null;
function loadYT(): Promise<YTNs> {
  if (W.YT?.Player) return Promise.resolve(W.YT);
  ytLoading ??= new Promise((res, rej) => {
    const prev = W.onYouTubeIframeAPIReady;
    W.onYouTubeIframeAPIReady = () => {
      prev?.();
      if (W.YT) res(W.YT);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    s.onerror = () => {
      ytLoading = null;
      rej(new Error("yt"));
    };
    document.head.appendChild(s);
  });
  return ytLoading;
}

/** Tamaño real del reproductor (YouTube pide al menos 200 × 200): se encoge con CSS */
const PW = 640;
const PH = 360;

// ════════════════════ el hook ════════════════════

export interface KaraokeArgs {
  room: Room | null;
  me: string;
  avatars: Record<string, AvState>;
  send: (m: Msg) => void;
  toast: (ok: boolean, text: string) => void;
  /** El chat de voz (es el mismo en todo el club) */
  vr: VoiceRoomApi;
}

export function useKaraoke(a: KaraokeArgs) {
  const inKaraoke = a.room?.owner === KARAOKE_ROOM;
  const [st, setSt] = useState<KaraokeState | null>(null);
  const [panel, setPanel] = useState<null | "songs">(null);
  const [big, setBig] = useState(false);
  const [vol, setVol] = useState(() => {
    try {
      return Number(localStorage.getItem("ky-vol") ?? 80);
    } catch {
      return 80;
    }
  });
  const [blocked, setBlocked] = useState(false);
  const [ytFail, setYtFail] = useState(false);
  const skew = useRef(0);
  const L = useRef(a);
  L.current = a;
  const stRef = useRef(st);
  stRef.current = st;
  const voice = a.vr.voice;
  const player = useRef<YTPlayer | null>(null);
  const playerReady = useRef(false);
  const loadedVid = useRef<string | null>(null);
  const reported = useRef<string | null>(null);
  const host = useRef<HTMLDivElement | null>(null);
  const frame = useRef<HTMLDivElement | null>(null);
  const taps = useRef<number[]>([]);
  const bpmRef = useRef<{ bpm: number; bph: number } | null>(null);

  const serverNow = () => Date.now() + skew.current;
  /** En qué segundo del video debería ir */
  const expected = () => {
    const n = stRef.current?.now;
    return n ? (serverNow() - n.startedAt) / 1000 : 0;
  };

  // ── mensajes ──
  useEffect(() => {
    const f = (m: Msg) => {
      const t = String(m.t);
      if (t === "ky") {
        const sv = Number(m.sv) || 0;
        if (sv) skew.current = sv - Date.now();
        const s = m.st as KaraokeState;
        setSt(s);
        bpmRef.current = s.now?.bpm ? { bpm: s.now.bpm, bph: s.now.bph ?? 0 } : null;
      } else if (t === "ky-bpm") {
        bpmRef.current = { bpm: Number(m.bpm), bph: Number(m.bph) || 0 };
        if (m.by) L.current.toast(true, `🥁 ${m.by} marcó el ritmo: ${m.bpm} por minuto`);
      }
    };
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);

  // Al entrar: pide el estado; al salir: se va del chat de voz y apaga todo
  useEffect(() => {
    if (!inKaraoke) return;
    a.send({ t: "ky-state" });
    return () => {
      setSt(null);
      setPanel(null);
      setBig(false);
      KARA.playing = false;
      KARA.speaking.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inKaraoke]);

  // ── el reproductor de YouTube ──
  useEffect(() => {
    if (!inKaraoke || !host.current) return;
    let dead = false;
    const el = document.createElement("div");
    host.current.appendChild(el);
    loadYT()
      .then((YT) => {
        if (dead) return;
        player.current = new YT.Player(el, {
          width: PW,
          height: PH,
          playerVars: { autoplay: 0, controls: 0, disablekb: 1, rel: 0, playsinline: 1, iv_load_policy: 3, modestbranding: 1, fs: 0 },
          events: {
            onReady: () => {
              playerReady.current = true;
              player.current?.setVolume(vol);
              sync(true);
            },
            onStateChange: (e: { data: number }) => {
              const n = stRef.current?.now;
              if (!n) return;
              if (e.data === 1) {
                setBlocked(false);
                if (reported.current !== n.vid) {
                  reported.current = n.vid;
                  const p = player.current!;
                  const title = p.getVideoData()?.title ?? "";
                  const dur = p.getDuration();
                  if ((title && !n.title) || (dur && !n.dur)) L.current.send({ t: "ky-info", vid: n.vid, title, dur });
                }
              } else if (e.data === 0) L.current.send({ t: "ky-ended", vid: n.vid });
            },
            onError: () => {
              const n = stRef.current?.now;
              if (n) L.current.toast(false, "Ese video no se puede poner aquí (YouTube no deja verlo fuera de su página)");
            },
          },
        });
      })
      .catch(() => setYtFail(true));
    return () => {
      dead = true;
      try {
        player.current?.destroy();
      } catch {
        /* ya no estaba */
      }
      player.current = null;
      playerReady.current = false;
      loadedVid.current = null;
      el.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inKaraoke]);

  /** Pone el video que toca en el segundo que toca */
  const sync = (force = false) => {
    const p = player.current;
    if (!p || !playerReady.current) return;
    const n = stRef.current?.now;
    if (!n) {
      if (loadedVid.current) {
        p.stopVideo();
        loadedVid.current = null;
      }
      return;
    }
    const at = expected();
    if (loadedVid.current !== n.vid) {
      loadedVid.current = n.vid;
      reported.current = null;
      if (at < 0) {
        p.cueVideoById({ videoId: n.vid, startSeconds: 0 });
        window.setTimeout(() => stRef.current?.now?.vid === n.vid && p.playVideo(), -at * 1000);
      } else p.loadVideoById({ videoId: n.vid, startSeconds: at });
      return;
    }
    if (at < 0) return;
    const state = p.getPlayerState();
    if (state !== 1 && state !== 3) {
      if (force || state === 5 || state === 2 || state === -1) p.playVideo();
      return;
    }
    const drift = p.getCurrentTime() - at;
    if (Math.abs(drift) > 2.5) p.seekTo(at, true);
  };

  useEffect(() => {
    sync(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st?.now?.vid, st?.now?.startedAt]);

  // Cada rato se revisa que vaya al mismo segundo que los demás (y si el navegador no dejó sonar)
  useEffect(() => {
    if (!inKaraoke) return;
    const id = window.setInterval(() => {
      sync();
      const p = player.current;
      const n = stRef.current?.now;
      if (p && n && playerReady.current && expected() > 2 && (!n.dur || expected() < n.dur)) {
        const s = p.getPlayerState();
        setBlocked(s !== 1 && s !== 3);
      } else setBlocked(false);
    }, 3000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inKaraoke]);

  useEffect(() => {
    player.current?.setVolume(vol);
    try {
      localStorage.setItem("ky-vol", String(vol));
    } catch {
      /* sin guardar */
    }
  }, [vol]);

  // ── luces: voces del chat + ritmo marcado ──
  useEffect(() => {
    if (!inKaraoke) return;
    let raf = 0;
    let avg = 0.05;
    let lastBeat = 0;
    let lastN = -1;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now();
      const n = stRef.current?.now;
      const playing = !!n && expected() >= 0 && (!n.dur || expected() < n.dur);
      KARA.playing = playing;
      const voiceLvl = Math.max(voice.myLevel, ...voice.list().map((p) => p.level), 0);
      const bass = voice.bass();
      // Golpe por las voces (un pico de graves)
      avg = avg * 0.97 + bass * 0.03;
      if (bass > avg * 1.45 && bass > 0.18 && now - lastBeat > 260) {
        lastBeat = now;
        KARA.beat = 1;
        KARA.beatN++;
      }
      // Golpe por el ritmo de la canción (el que marcaron, o 100 por minuto)
      if (playing && n) {
        const b = bpmRef.current ?? { bpm: 100, bph: 0 };
        const period = 60000 / b.bpm;
        const t = serverNow() - n.startedAt - b.bph;
        const k = Math.floor(t / period);
        if (k !== lastN) {
          lastN = k;
          if (now - lastBeat > 120) {
            KARA.beat = Math.max(KARA.beat, bpmRef.current ? 1 : 0.7);
            KARA.beatN++;
          }
        }
      }
      KARA.beat *= 0.9;
      const target = Math.max(voiceLvl * 1.3, playing ? 0.42 + KARA.beat * 0.3 : 0.08);
      KARA.level += (Math.min(1, target) - KARA.level) * 0.15;
      KARA.bass = Math.min(1, bass * 1.6 + KARA.beat * 0.5);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inKaraoke, voice]);

  // ── la pantalla va pegada al mueble (se llama en cada cuadro del cuarto) ──
  const screenItem = a.room?.items.find((i) => i.id === "kr_screen") ?? null;
  const onFrame = (v: { zoom: number; ox: number; oy: number }) => {
    const el = frame.current;
    if (!el || !screenItem) return;
    if (big) {
      el.style.transform = "";
      return;
    }
    const [wx, wy] = iso(screenItem.x + KR_SCREEN.a0, screenItem.y + KR_SCREEN.y);
    const top = wy - KR_SCREEN.z1;
    const sx = ((KR_SCREEN.a1 - KR_SCREEN.a0) * 32) / PW;
    const sy = (KR_SCREEN.z1 - KR_SCREEN.z0) / PH;
    const z = v.zoom;
    el.style.transform = `matrix(${z * sx}, ${z * sx * 0.5}, 0, ${z * sy}, ${v.ox + z * wx}, ${v.oy + z * top})`;
  };

  // ── acciones ──
  const tap = () => {
    const n = stRef.current?.now;
    if (!n) return;
    const now = serverNow();
    const t = taps.current.filter((x) => now - x < 2500);
    t.push(now);
    taps.current = t;
    play("click");
    if (t.length >= 4) {
      const gaps = t.slice(1).map((x, i) => x - t[i]);
      const per = gaps.reduce((s, g) => s + g, 0) / gaps.length;
      const bpm = Math.round(60000 / per);
      if (bpm >= 50 && bpm <= 220) {
        a.send({ t: "ky-bpm", bpm, phase: now - n.startedAt });
        taps.current = [];
      }
    }
  };
  const joinVoice = a.vr.join;
  const unlock = () => {
    const p = player.current;
    if (!p) return;
    p.unMute();
    p.playVideo();
    window.setTimeout(() => sync(), 600);
  };

  const now = st?.now ?? null;
  const present = Object.keys(a.avatars).length;
  const need = skipNeeded(present);
  const peers = voice.list();

  const screen = inKaraoke ? (
    <div ref={frame} className={`ky-screen ${big ? "is-big" : ""} ${now ? "" : "is-idle"}`} style={{ width: PW, height: PH }} aria-hidden={!now}>
      <div ref={host} className="ky-screen__yt" />
      {!now && (
        <div className="ky-screen__idle">
          <b>TABERNA DEL BARDO</b>
          <span>Toca el arpa para pedir una canción</span>
        </div>
      )}
      {ytFail && (
        <div className="ky-screen__idle">
          <b>Sin video</b>
          <span>No se pudo cargar YouTube</span>
        </div>
      )}
    </div>
  ) : null;

  const hud = inKaraoke ? (
    <div className="ky-bar">
      <div className="ky-bar__now">
        {now ? (
          <>
            <b>{now.title || "Cargando el título…"}</b>
            <small>
              Pedida por {now.name}
              {st && st.queue.length > 0 ? ` · ${st.queue.length} en la cola` : ""}
            </small>
          </>
        ) : (
          <>
            <b>No suena nada</b>
            <small>Pide la primera canción</small>
          </>
        )}
      </div>
      <div className="ky-bar__btns">
        {blocked && (
          <button type="button" className="ky-btn is-main" onClick={unlock}>
            ▶ Toca para escuchar
          </button>
        )}
        <button type="button" className="ky-btn is-main" onClick={() => (play("open"), setPanel("songs"))}>
          🎵 Canciones
        </button>
        {now && (
          <button
            type="button"
            className={`ky-btn ${now.skip.includes(a.me) ? "is-on" : ""}`}
            onClick={() => a.send({ t: "ky-skip" })}
            title={now.login === a.me ? "Saltar tu canción" : `Votar para saltar (${now.skip.length}/${need})`}
          >
            ⏭️ {now.login === a.me ? "Saltar" : `${now.skip.length}/${need}`}
          </button>
        )}
        {now && (
          <button type="button" className="ky-btn" onClick={tap} title="Toca 4 veces al ritmo de la canción: las luces de todos lo siguen">
            🥁 Ritmo
          </button>
        )}
        <button type="button" className={`ky-btn ${big ? "is-on" : ""}`} onClick={() => setBig((v) => !v)} title={big ? "Ver en el tapiz de la taberna" : "Ver el video en grande (para leer la letra)"}>
          {big ? "🗗 Cuarto" : "⛶ Grande"}
        </button>
        {a.vr.buttons("ky-btn")}
        <label className="ky-vol" title="Volumen del video">
          🔊
          <input type="range" min={0} max={100} value={vol} onChange={(e) => setVol(Number(e.target.value))} />
        </label>
      </div>
    </div>
  ) : null;

  const panels =
    inKaraoke && panel === "songs" ? (
      <SongsPanel
        st={st}
        me={a.me}
        send={a.send}
        onClose={() => setPanel(null)}
        peers={peers}
        voice={voice}
        joinVoice={joinVoice}
        present={present}
        openVoice={() => (setPanel(null), a.vr.open("voces"))}
        openMic={() => (setPanel(null), a.vr.open("mic"))}
      />
    ) : null;

  /** Tocar un mueble del karaoke: la rockola abre las canciones; la pantalla, en grande */
  const onItem = (id: string): boolean => {
    if (!inKaraoke) return false;
    if (id === "kr_jukebox") {
      play("open");
      setPanel("songs");
      return true;
    }
    if (id === "kr_screen") {
      setBig((v) => !v);
      return true;
    }
    return false;
  };

  return { inKaraoke, screen, hud, panels, onFrame, onItem, panelOpen: panel !== null, openSongs: () => setPanel("songs") };
}

// ════════════════════ ventana de canciones ════════════════════

function SongsPanel({
  st,
  me,
  send,
  onClose,
  peers,
  voice,
  joinVoice,
  present,
  openVoice,
  openMic,
}: {
  openVoice: () => void;
  openMic: () => void;
  st: KaraokeState | null;
  me: string;
  send: (m: Msg) => void;
  onClose: () => void;
  peers: VoicePeer[];
  voice: VoiceChat;
  joinVoice: (mic: boolean) => Promise<void>;
  present: number;
}) {
  const [q, setQ] = useState("");
  const [title, setTitle] = useState("");
  const vid = youtubeId(q);
  const mine = st?.queue.filter((s) => s.login === me).length ?? 0;
  const add = (query: string, t = "") => {
    play("click");
    send({ t: "ky-add", q: query, title: t });
    setQ("");
    setTitle("");
  };
  return (
    <Shell title="🎵 Canciones del bardo" sub={`${present} en la taberna · cada quien puede tener ${KY_PER_USER} canciones en la cola`} onClose={onClose} wide>
      <div className="ky-add">
        <p className="cas-help">
          Busca la canción en YouTube (mejor si dice «karaoke» o «letra»), copia el enlace y pégalo aquí. Todos la ven y la oyen al mismo tiempo.
        </p>
        <form
          className="ky-add__row"
          onSubmit={(e) => {
            e.preventDefault();
            if (vid) add(q, title);
          }}
        >
          <input className="ky-input" placeholder="https://youtu.be/…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Enlace de YouTube" />
          <input className="ky-input is-short" placeholder="Nombre (opcional)" value={title} maxLength={90} onChange={(e) => setTitle(e.target.value)} aria-label="Nombre de la canción" />
          <button type="submit" className="cas-btn is-main" disabled={!vid || mine >= KY_PER_USER}>
            Pedir
          </button>
        </form>
        {q && !vid && <small className="ky-warn">Ese enlace no parece de YouTube</small>}
        <a className="ky-link" href="https://www.youtube.com/results?search_query=karaoke" target="_blank" rel="noreferrer">
          Buscar karaoke en YouTube ↗
        </a>
      </div>

      <h4 className="mn-h">Sonando</h4>
      {st?.now ? (
        <div className="ky-song is-now">
          <img src={`https://i.ytimg.com/vi/${st.now.vid}/default.jpg`} alt="" />
          <div>
            <b>{st.now.title || "Cargando…"}</b>
            <small>Pedida por {st.now.name}</small>
          </div>
        </div>
      ) : (
        <p className="cas-help">Nada todavía.</p>
      )}

      <h4 className="mn-h">Cola ({st?.queue.length ?? 0})</h4>
      {st?.queue.length ? (
        <ol className="ky-queue">
          {st.queue.map((s, i) => (
            <li key={s.vid} className="ky-song">
              <span className="ky-song__n">{i + 1}</span>
              <img src={`https://i.ytimg.com/vi/${s.vid}/default.jpg`} alt="" />
              <div>
                <b>{s.title || "Canción"}</b>
                <small>{s.name}</small>
              </div>
              {s.login === me && (
                <button type="button" className="cas-btn" onClick={() => send({ t: "ky-remove", vid: s.vid })}>
                  Quitar
                </button>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="cas-help">La cola está vacía.</p>
      )}

      {!!st?.recent.length && (
        <>
          <h4 className="mn-h">Sonaron hace poco</h4>
          <div className="ky-recent">
            {st.recent.map((r) => (
              <button key={r.vid} type="button" className="ky-chip" disabled={mine >= KY_PER_USER} onClick={() => add(r.vid, r.title)} title="Pedirla otra vez">
                ↻ {r.title || r.vid}
              </button>
            ))}
          </div>
        </>
      )}

      <h4 className="mn-h">
        Chat de voz ({peers.length + (voice.joined ? 1 : 0)}/{VC_MAX})
      </h4>
      {!voice.joined ? (
        <div className="cas-actions">
          <button type="button" className="cas-btn is-main" onClick={() => void joinVoice(true)}>
            🎙️ Entrar con micrófono
          </button>
          <button type="button" className="cas-btn" onClick={() => void joinVoice(false)}>
            🎧 Solo escuchar
          </button>
          <button type="button" className="cas-btn" onClick={openMic}>
            ⚙️ Probar y ajustar micrófono
          </button>
        </div>
      ) : (
        <div className="cas-actions">
          <button type="button" className="cas-btn is-main" onClick={openVoice}>
            🎚️ Volumen de cada quien
          </button>
          <button type="button" className="cas-btn" onClick={openMic}>
            ⚙️ Ajustes del micrófono
          </button>
        </div>
      )}
      <p className="cas-help">Usa audífonos: así el video no se mete en tu micrófono. Las luces se mueven con las voces y con el ritmo que marquen con 🥁.</p>
    </Shell>
  );
}

