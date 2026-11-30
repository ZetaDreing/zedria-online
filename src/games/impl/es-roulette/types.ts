export type EsColor = "rojo" | "negro" | "verde";

export type EsBetSource = "chat";

export interface EsBetTarget {
  kind: "color" | "pleno";
  color?: EsColor;
  number?: number;
}

export interface EsBet {
  username: string;
  source: EsBetSource;
  target: EsBetTarget;
  /** Divisa de la app apostada */
  wager: number;
}

export interface EsWinner {
  username: string;
  source: EsBetSource;
  label: string;
  wager: number;
  /** Retorno total cobrado */
  payout: number;
  /** Ganancia neta (payout - wager) */
  profit: number;
}

export interface EsHistoryEntry {
  number: number;
  color: EsColor;
  ts: number;
}

export type EsRouletteStatus = "betting" | "spinning" | "result" | "paused";

export interface EsTotals {
  rojo: number;
  negro: number;
  verde: number;
  plenos: number;
  plenosWager: number;
}

export interface EsRoulettePayload {
  status: EsRouletteStatus;
  resultNumber: number | null;
  resultIndex: number | null;
  resultColor: EsColor | null;
  spinDuration: number;
  bettingSecs: number;
  soundEnabled: boolean;
  wheelSize: number;
  posX: number;
  posY: number;
  history: EsHistoryEntry[];
  bets: EsBet[];
  totals: EsTotals;
  winners: EsWinner[];
  roundCount: number;
  /** True si el streamer pausó las rondas automáticas (el overlay lo indica) */
  roundsPaused?: boolean;
}
