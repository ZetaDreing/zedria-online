// Zedria Online: inicio de sesión y el juego.
import { Suspense, lazy, useEffect, useState } from "react";
import { AUTH } from "./config";
import { handleRedirect, loadSession, logout, startKick, startTwitch, SESSION_CLOSED_EVENT, type AlbumSession } from "./auth";

const Game = lazy(() => import("./game/HotelApp"));

function LoginButtons({ onError }: { onError: (msg: string) => void }) {
  return (
    <div className="lg">
      {AUTH.platform === "twitch" && AUTH.twitchClientId && (
        <button type="button" className="lg-btn lg-btn--twitch" onClick={() => startTwitch(AUTH, null)}>
          Entrar con Twitch
        </button>
      )}
      {AUTH.platform === "kick" && AUTH.workerUrl && (
        <button type="button" className="lg-btn lg-btn--kick" onClick={() => startKick(AUTH, null).catch((e: unknown) => onError(e instanceof Error ? e.message : String(e)))}>
          Entrar con Kick
        </button>
      )}
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState<AlbumSession | null>(() => loadSession());
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // De vuelta de Kick o Twitch: termina el inicio de sesión
  useEffect(() => {
    void handleRedirect(AUTH).then((r) => {
      if (r?.session) setSession(r.session);
      if (r?.error) setError(r.error);
      setReady(true);
    });
  }, []);

  // El servidor dice que la sesión ya no vale: se pide entrar otra vez
  useEffect(() => {
    const out = () => {
      logout();
      setSession(null);
    };
    window.addEventListener(SESSION_CLOSED_EVENT, out);
    return () => window.removeEventListener(SESSION_CLOSED_EVENT, out);
  }, []);

  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(() => setError(null), 6000);
    return () => window.clearTimeout(t);
  }, [error]);

  if (!ready) return null;
  return (
    <>
      {error && (
        <div className="zo-toast" role="alert">
          {error}
        </div>
      )}
      <Suspense fallback={<div className="zo-loading">Cargando Zedria…</div>}>
        <Game
          workerUrl={AUTH.workerUrl}
          session={session}
          login={<LoginButtons onError={setError} />}
          onLogout={() => {
            logout();
            setSession(null);
          }}
        />
      </Suspense>
    </>
  );
}
