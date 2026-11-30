# Zedria Admin (app de escritorio)

Configura Zedria Online sin la Super App: ajustes del juego, actividades
(mina, pesca, granja, casino), Rupias de cada jugador, precios de la tienda,
moderación (equipo, sanciones, avisos) y respaldos.

## Correr

```powershell
cd admin
npm install
npm run tauri dev      # abre la app (la primera vez Rust tarda unos minutos)
npm run tauri build    # el instalador queda en src-tauri\target\release\bundle
```

Necesita Rust (el mismo que ya usas para la Super App).

En la pestaña **Conexión** pon la dirección del servidor
(`https://zedria-online.TU-SUBDOMINIO.workers.dev`) y la clave `HOST_KEY`.
