/** Los juegos de las maquinitas que ya están hechos (id → cómo se crea y cómo se ve su maquinita) */
import type { ArcadeFactory } from "./types";
import { BLOQUIS_H, BLOQUIS_W, bloquisMarquee, bloquisParade, bloquisSide, createBloquis } from "./bloquis";
import { GATOMAN_H, GATOMAN_W, createGatoman, gatomanMarquee, gatomanParade, gatomanSide } from "./gatoman";

export interface GameImpl {
  create: ArcadeFactory;
  /** Tamaño del lienzo del juego (pixeles del juego) */
  w: number;
  h: number;
  /** Letrero de arriba (lienzo de 168 × 30) */
  marquee?: (g: CanvasRenderingContext2D, t: number) => void;
  /** Animación de la pantalla de inicio (una franja de ~12 px de alto) */
  parade?: (g: CanvasRenderingContext2D, t: number, y: number, w: number) => void;
  /** Arte del costado izquierdo de la pantalla (lienzo de 64 × h) */
  side?: (g: CanvasRenderingContext2D, t: number, w: number, h: number) => void;
  /** Controles que se muestran en el costado (cortitos: caben ~15 letras) */
  controls?: string[];
  /** Letreros de los botones 3 a 6 del tablero */
  labels?: string[];
  /** Colores del mueble visto de frente */
  cab: { side1: string; side2: string; body: string; buttons: string[] };
}

export const GAME_IMPL: Record<string, GameImpl> = {
  gatoman: {
    create: createGatoman,
    w: GATOMAN_W,
    h: GATOMAN_H,
    marquee: gatomanMarquee,
    parade: gatomanParade,
    side: gatomanSide,
    cab: { side1: "#ff6aa8", side2: "#3a8cff", body: "#1c1626", buttons: ["#3a8cff", "#3fbf5a", "#ff6aa8", "#3a8cff", "#ffc83a", "#ff6aa8"] },
  },
  bloquis: {
    create: createBloquis,
    w: BLOQUIS_W,
    h: BLOQUIS_H,
    marquee: bloquisMarquee,
    parade: bloquisParade,
    side: bloquisSide,
    controls: ["IZQ DER MOVER", "ARRIBA GIRAR", "ABAJO BAJAR", "ESPACIO CAER", "C GUARDAR"],
    labels: ["GIRA", "CAE", "GUARDA", "GIRA"],
    cab: { side1: "#4a7ae0", side2: "#f6c93c", body: "#181a2a", buttons: ["#3a8cff", "#3fbf5a", "#a86ae0", "#e04848", "#f6c93c", "#5ac84a"] },
  },
};
