# Traspaso del mundo a Zedria Online

Hoy el mundo (perfiles, niveles, objetos, casas, Rupias…) vive en el servidor
viejo de Cloudflare, el Worker **`album-login`** de la Super App, en la clase
`Hotel`. Cloudflare tiene una función oficial para **traspasar** esa clase, con
todo lo guardado, a otro Worker: los datos no se copian, cambian de dueño.

Son 4 publicaciones (`wrangler deploy`), alternando entre los dos proyectos.
El juego sigue funcionando durante todo el traspaso.

> Antes de empezar: en las dos carpetas (`Super-App-twich-Interactive\cloudflare`
> y `Zedria-Online\server`) corre `npx wrangler --version`. Tiene que ser
> **4.167 o más nuevo** (si no: `npm install wrangler@latest`).

---

## Paso 1 · Super App: respaldo (Worker viejo)

Ya está preparado en la Super App (`cloudflare/wrangler.toml` pasó al formato
`exports` y hay una ruta de respaldo). Publica:

```powershell
cd C:\Users\zeta_\Documents\Proyectos-programacion\Super-App-twich-Interactive\cloudflare
npx wrangler deploy
```

Descarga el respaldo completo (cambia `TU-SUBDOMINIO` y `TU_CLAVE`: la clave
de anfitrión que muestra la Super App):

```powershell
Invoke-WebRequest "https://album-login.TU-SUBDOMINIO.workers.dev/hotel/backup?key=TU_CLAVE" -OutFile "$HOME\Documents\zedria-respaldo.json"
```

Revisa que el archivo pese algo (varios MB). **Guárdalo**: si algo saliera
mal, de ahí se recupera todo.

## Paso 2 · Zedria: el servidor nuevo espera el mundo

```powershell
cd C:\Users\zeta_\Documents\Proyectos-programacion\Zedria-Online\server
npm install
npx wrangler secret put SESSION_SECRET
npx wrangler secret put KICK_CLIENT_ID
npx wrangler secret put KICK_CLIENT_SECRET
npx wrangler secret put HOST_KEY
npx wrangler deploy
```

- `SESSION_SECRET`: si pones **el mismo** que tiene `album-login`, nadie tiene
  que volver a iniciar sesión. Si no lo recuerdas, pon uno nuevo (texto largo al
  azar): solo pedirá entrar otra vez.
- `KICK_CLIENT_ID` / `KICK_CLIENT_SECRET`: los de tu app en el portal de
  desarrolladores de Kick.
- `HOST_KEY`: la clave de la app de admin de Zedria (puede ser la misma de la
  Super App por ahora).

Wrangler debe decir **Transfer pending** para `Hotel`.

## Paso 3 · Super App: entrega el mundo

En `Super-App-twich-Interactive\cloudflare\wrangler.toml`, cambia el bloque
`[exports.Hotel]` y el binding `HOTEL` por esto:

```toml
[[durable_objects.bindings]]
name = "HOTEL"
class_name = "Hotel"
script_name = "zedria-online"

[exports.Hotel]
type = "durable-object"
state = "transferred"
transferred_to = "zedria-online"
```

(El `[[durable_objects.bindings]]` de `ARENA` y el `[exports.Arena]` se quedan
igual.) Publica:

```powershell
npx wrangler deploy
```

Wrangler debe decir **Transferred (committed)**. Desde aquí el mundo corre con
el código de Zedria; la dirección vieja sigue funcionando porque ahora apunta
al servidor nuevo.

## Paso 4 · Zedria: recibe el mundo

```powershell
cd C:\Users\zeta_\Documents\Proyectos-programacion\Zedria-Online\server
Copy-Item wrangler.despues-del-traspaso.jsonc wrangler.jsonc -Force
npx wrangler deploy
```

Prueba: abre `https://zedria-online.TU-SUBDOMINIO.workers.dev/club/rankings`
en el navegador: deben salir los rankings con los jugadores de siempre.

## Paso 5 · La página de Zedria

1. En GitHub crea el repositorio **`zedria-online`** (público). En
   *Settings → Pages* elige la rama **`gh-pages`** (aparece después del primer
   `publicar.ps1`).
2. En la carpeta `Zedria-Online` copia `.env.example` como `.env` y pon la
   dirección de tu servidor (`VITE_WORKER_URL=https://zedria-online.TU-SUBDOMINIO.workers.dev`).
3. Publica:

   ```powershell
   cd C:\Users\zeta_\Documents\Proyectos-programacion\Zedria-Online
   npm install
   powershell -ExecutionPolicy Bypass -File publicar.ps1
   ```

4. **Login de Kick:** en el portal de desarrolladores de Kick, en tu app, agrega
   la dirección de regreso `https://zetadreing.github.io/zedria-online/` (si no,
   Kick rechaza el inicio de sesión).

La página queda en `https://zetadreing.github.io/zedria-online/`.

## Después

- La Super App deja de manejar el club (panel, estudio, banco de Rupias) y la
  puerta del portal del álbum pasa a ser un enlace a Zedria.
- Cuando todo funcione con la página nueva, se quita el binding `HOTEL` y el
  `[exports.Hotel]` del `wrangler.toml` de la Super App.
