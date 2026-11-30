// Sonidos de la interfaz (abrir/cerrar ventanas).
// El navegador solo deja sonar después de que la persona toca algo: unlock()
// se llama en el primer toque. El silencio se recuerda en este navegador.

import { TcgSound } from "@/tcg/tcg-sound";

export const sfx = new TcgSound("arena-muted", 0.55);
