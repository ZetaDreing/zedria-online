/**
 * Lo que comparten el karaoke (Karaoke.tsx) y el dibujo del cuarto (render.ts):
 * qué tan fuerte suena, el golpe del ritmo y quién está hablando. Se actualiza
 * en cada cuadro sin pasar por React.
 */
export const KARA = {
  /** Hay un video sonando */
  playing: false,
  /** Volumen general (0…1, suavizado) */
  level: 0,
  /** Graves (0…1) */
  bass: 0,
  /** Golpe del ritmo: 1 justo en el golpe y baja a 0 */
  beat: 0,
  /** Cuántos golpes van (cambia el dibujo de la pista y los colores) */
  beatN: 0,
  /** Gente hablando o cantando ahora en el chat de voz (login) */
  speaking: new Set<string>(),
};
