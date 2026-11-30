# Arte del hotel (pixel art)

Todo el arte es **provisional**. Puedes cambiar cualquier imagen por tu propio
arte: guarda tu PNG **con el mismo nombre y las mismas medidas** en esta carpeta
y vuelve a compilar la app. No hace falta tocar código.

Las imágenes de ejemplo las genera `tools/hotel-art.py`. Si vuelves a correr ese
script, **reemplaza** las de esta carpeta, así que no lo uses después de poner tu arte.

Consejos:
- Usa fondo **transparente**.
- No uses suavizado/antialias: se dibuja pixel por pixel y se agranda ×2 en la página.
- La luz viene de arriba a la izquierda (cara izquierda más clara, derecha más oscura).

### Reglas de estilo (para que todo se vea nítido y del mismo juego)

1. **Una sola densidad de pixel.** Cada pixel del PNG es un pixel del juego.
   Nada dibujado a la mitad y ampliado con bloques de 2×2 (se ve «gordo» junto a
   lo demás). La excepción son los avatares y lo que se hace con su molde
   (zombies), que el juego dibuja al doble. Si algo se dibujó a la mitad, se
   amplía con `pxkit.scale2x` (diagonales de 1 px), nunca con NEAREST.
2. **Nunca escalar por factores no enteros** con NEAREST (salen líneas dobles o
   cortadas): usar `pxkit.rescale`, que toma el color que domina cada celda.
3. **Alfa duro.** Un pixel es transparente o sólido. Las sombras en el piso son
   todas del mismo color y la misma opacidad (`pxkit.SHADOW`, `SHADOW_A`). Solo
   los brillos/resplandores de color pueden ser semitransparentes.
4. **Pocos colores, en rampas.** Rampas de 4 a 6 tonos con cambio de matiz
   (sombras hacia el frío/morado, luces hacia el cálido/amarillo). Sin colores
   gemelos que el ojo no distingue. La paleta maestra está en
   `tools/palette.hex`.
5. **Manchas limpias, no ruido.** La textura se hace con grupos de pixeles,
   no con pixeles sueltos de tono casi igual («sal y pimienta»). Tramado solo
   en las transiciones y con moderación.
6. **Contorno** oscuro de 1 px por fuera, teñido del color de al lado (no negro
   parejo).

Todo lo que guarda `tools/hotel-art.py` pasa solo por el acabado común
(`tools/pxkit.py` → `finish`): alfa duro y sombra estándar, une colores gemelos
y limpia ruido. Para revisar todo: `python tools/px-audit.py`.

### Arte hecho con IA (o capturas, o reescalados borrosos)

Las imágenes «tipo pixel art» de una IA no son pixel art: los «pixeles» son
bloques de tamaño irregular, borrosos y con colores de más. Para volverlas
pixel art de verdad:

    python tools/px-fix.py entrada.png salida.png --preview
    python tools/px-fix.py entrada.png salida.png --pal --outline --fit 64x64

Detecta la cuadrícula de pixeles falsos y reconstruye la imagen a su tamaño
real (pixel-art-fixer de Retro Diffusion, licencia MIT en
`tools/pixelfixer/LICENSE`), quita el fondo liso y le da el acabado del club.
`--pal` pega los colores a la paleta maestra para que combine con lo demás;
`--outline` le pone el contorno; `--fit` lo ajusta a un tamaño sin pixeles
falsos. Necesita `pip install numpy pillow scipy opencv-python-headless`.

---

## Pisos — `floor_<nombre>.png` · 64 × 32

Un solo rombo (una casilla). Se repite en todo el cuarto.
El rombo toca los cuatro bordes: arriba al centro, derecha al centro, abajo al centro e izquierda al centro.

## Paredes — `wall_<nombre>_l.png` y `wall_<nombre>_r.png` · 32 × 128

Un tramo de pared por casilla, ya inclinado:
- `_l` va sobre el borde **izquierdo** del cuarto: su borde de abajo baja hacia la izquierda (1 px abajo por cada 2 px).
- `_r` va sobre el borde **derecho**: su borde de abajo baja hacia la derecha.

El alto de la pared es 112 px más 16 px de la inclinación.

## Muebles — `<id>_0.png` … `<id>_3.png` (las 4 vistas)

- **Ancho** = (ancho + fondo del mueble en casillas) × 32.
  Un mueble de 1×1 mide 64 de ancho; uno de 2×1 mide 96.
- **Alto** = (ancho + fondo) × 16 + lo alto que sea el mueble (lo que quieras).
- La **parte de abajo** de la imagen es el rombo que ocupa en el piso. La página
  alinea la orilla de abajo y la orilla izquierda de la imagen con ese rombo.
- Cada mueble tiene **4 vistas**, una por cada vez que lo giran:
  - `_0` de frente, mirando hacia abajo-izquierda
  - `_1` de frente, mirando hacia abajo-derecha
  - `_2` de espaldas, mirando hacia arriba-derecha (es `_0` con media vuelta)
  - `_3` de espaldas, mirando hacia arriba-izquierda (es `_1` con media vuelta)
- Los que se prenden (`toggle: true`: lámpara, tele, maquinita, PC, bocina)
  traen además `<id>_0_on.png` … `<id>_3_on.png`: las mismas 4 vistas, prendidos.
- En `_1` y `_3` el ancho y el fondo se intercambian.
  Por ejemplo, el sofá (2×1) en `_0`/`_2` ocupa 2×1 y en `_1`/`_3` ocupa 1×2,
  así que `_0` y `_2` miden lo mismo, y `_1` y `_3` también.

Tamaño en casillas de cada mueble: ver `src/hotel/catalog.ts` (`size`).

## Avatar — `body.png`, `head.png`, `face.png` y una imagen por prenda · 128 × 64

Cada imagen es una hoja de **cuadros de 32 × 32**: 4 columnas × 2 filas.

| | col 1 | col 2 | col 3 | col 4 |
|---|---|---|---|---|
| fila 1: de frente (mira abajo-derecha) | parado | paso 1 | paso 2 | sentado |
| fila 2: de espaldas (mira arriba-derecha) | parado | paso 1 | paso 2 | sentado |

- Los **pies** van en el pixel **(16, 26)** de cada cuadro (abajo al centro,
  dejando 5 filas libres abajo y 5 arriba para gorros y accesorios).
- El cuerpo base es el diseño del streamer: cabeza en x 10–22, y 5–15;
  cuerpo y 16–21; piernas y 22–26 (el diseño original mira a la izquierda;
  en la hoja va volteado, mirando a la derecha).
- En la página se ve **al doble** (64 × 64 a zoom 1), así cada pixel de tu
  dibujo se ve como un cuadrito: dibuja a 32 × 32 tal cual, sin ampliar.
- ¿Más pasos al caminar? Agrega columnas de 32: parado, paso 1…N, sentado
  (ej. 6 columnas = 192 × 64 → 4 pasos). Todas las partes deben tener las
  mismas columnas.
- Las direcciones hacia la izquierda se dibujan volteando la imagen.
- Capas, de atrás hacia adelante: `body` (cuerpo), pies (`shoes`), piernas
  (`bottom`), torso (`top`), muñecas (`wrist`), cuello (`neck`), `head`
  (cabeza), `face` (ojos y boca), pelo (`hair`), orejas (`ear`), gorro
  (`hat`), adorno de cabeza (`headacc`) y lo que va en la mano (`hand`).
- Lo de la mano se dibuja en la mano de adelante (la derecha del cuadro).
  La cabeza va encima de la ropa (estilo chibi).
- `face` NO se pinta: se ve con sus colores tal cual (ojos, boca, chapitas).
- Si quieres tu personaje con todo junto (sin piezas intercambiables), dibuja
  todo en `body.png` con sus colores y deja `head.png` y `face.png`
  transparentes (lo que tenga color no se pinta con la piel).

### Plantillas (carpeta `plantillas/`)

- `guia_avatar_32.png` — la hoja ampliada con los cuadros, la cuadrícula, la
  silueta base y el punto de los pies. Para tenerla a la vista mientras dibujas.
- `plantilla_avatar_32.png` — hoja vacía de 128 × 64 (el tamaño exacto).
- `base_avatar_32.png` — cuerpo + cabeza + cara actuales, para dibujar encima
  (en una capa aparte de tu programa).

### Colores elegibles (prendas «para pintar»)

El cuerpo, el pelo y casi toda la ropa se dibujan en **grises**: la página les
pone el color de piel o el color que elija el jugador (multiplicando). Blanco =
el color tal cual; gris = más oscuro; negro = negro.

Solo se pintan los pixeles **grises**: los que tienen color se quedan tal cual.
Así puedes mezclar: una playera en grises (se pinta) con un logo rojo (se queda
rojo), o un cuerpo con ojos verdes. Un personaje dibujado todo a color no se
pinta nada.

Las prendas con `tint: false` en `catalog.ts` (por ejemplo `hat_crown`) se ven
con sus colores originales.

## Cambiar el arte sin tocar archivos (Estudio del club)

En la Super App: Juegos → Dreingerz Club → **Estudio del club**. Ahí puedes
dibujar encima de cualquier imagen (editor de pixel art), subir un PNG,
renombrar, poner precios y crear muebles, ropa, pisos y paredes nuevos. Se
guarda en la app y, con el club encendido, se sube al Worker y la página lo usa
al momento. Las imágenes de esta carpeta son las «originales» (botón Restaurar).

## Agregar cosas nuevas (en el código)

1. Dibuja el PNG con las medidas de arriba.
2. Agrégalo a `src/hotel/catalog.ts` con su id (= nombre del archivo), nombre,
   precio y, si es mueble, su tamaño.

## Casino (zona común)

Los muebles del casino (`roulette_table`, `bj_table`, `casino_stool`, `slot_machine`,
`bar_counter`, `casino_sign`, `velvet_rope`, `palm_plant`, `cashier`) y el piso/pared
`floor_casino` / `wall_casino` siguen las mismas medidas que los demás muebles, pero
no salen en la tienda: solo se usan en el casino. `slot_machine` y `casino_sign`
también tienen vistas `_on` (prendidas).
