# Zedria Online

Un mundo medieval en pixel art para jugar con el chat en vivo: plaza, casas,
mina con jefes, tierras salvajes, pesca, granja, casino, gremios y más.

## Partes del proyecto

| Carpeta | Qué es |
|---|---|
| `src/game/` | El juego en la página (React + canvas) |
| `src/hotel/` | La lógica del mundo (la usan el juego y el servidor) y el arte (`src/hotel/art`) |
| `server/` | El servidor (Cloudflare Workers + Durable Object): inicio de sesión y el mundo |
| `tools/` | Generadores de pixel art (`python tools/hotel-art.py`), `px-fix`, `px-audit` |
| `admin/` | La app de escritorio para configurar Zedria (ver admin/README.md) |

## Desarrollo

```powershell
npm install
copy .env.example .env      # y pon la dirección de tu servidor
npm run dev                 # la página en http://localhost:5173
```

Servidor local: `cd server; npm install; npx wrangler dev`.

## Publicar

- Servidor: `cd server; npx wrangler deploy`
- Página: `powershell -ExecutionPolicy Bypass -File publicar.ps1` (compila y
  sube `dist/` a la rama `gh-pages` en un solo push)

## Arte

El arte se genera con `python tools/hotel-art.py` (necesita `pip install
pillow numpy scipy opencv-python-headless`). Las reglas de estilo están en
`src/hotel/art/ARTE.md`. Para importar arte hecho con IA: `python
tools/px-fix.py entrada.png salida.png --preview`.

## Traspaso desde la Super App

Ver [TRASPASO.md](TRASPASO.md).
