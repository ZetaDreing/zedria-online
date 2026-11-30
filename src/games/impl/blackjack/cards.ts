// Cartas, mazo (zapato de varias barajas) y valor de manos de Blackjack.

export type Suit = "♠" | "♥" | "♦" | "♣";
export type Rank = "A" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "J" | "Q" | "K";

export interface Card {
  rank: Rank;
  suit: Suit;
}

const SUITS: Suit[] = ["♠", "♥", "♦", "♣"];
const RANKS: Rank[] = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

/** Entero aleatorio uniforme en [0, max) usando crypto si está disponible. */
function randomInt(max: number): number {
  const c = globalThis.crypto;
  if (c && typeof c.getRandomValues === "function") {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x1_0000_0000 / max) * max; // evita sesgo de módulo
    let x: number;
    do {
      c.getRandomValues(buf);
      x = buf[0];
    } while (x >= limit);
    return x % max;
  }
  return Math.floor(Math.random() * max);
}

export class Shoe {
  private cards: Card[] = [];
  private total = 0;

  constructor(private decks = 6) {
    this.shuffle();
  }

  setDecks(decks: number): void {
    const d = Math.max(1, Math.min(8, Math.floor(decks)));
    if (d !== this.decks) {
      this.decks = d;
      this.shuffle();
    }
  }

  shuffle(): void {
    const cards: Card[] = [];
    for (let d = 0; d < this.decks; d++) {
      for (const suit of SUITS) for (const rank of RANKS) cards.push({ rank, suit });
    }
    for (let i = cards.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    this.cards = cards;
    this.total = cards.length;
  }

  /** Rebaraja si queda menos del 25% del zapato (se llama entre rondas). */
  reshuffleIfLow(): boolean {
    if (this.cards.length < this.total * 0.25) {
      this.shuffle();
      return true;
    }
    return false;
  }

  draw(): Card {
    if (this.cards.length === 0) this.shuffle();
    return this.cards.pop()!;
  }
}

export interface HandValue {
  total: number;
  /** true si un As cuenta como 11 */
  soft: boolean;
}

export function cardPoints(rank: Rank): number {
  if (rank === "A") return 1;
  if (rank === "J" || rank === "Q" || rank === "K") return 10;
  return Number(rank);
}

export function handValue(cards: Card[]): HandValue {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    total += cardPoints(c.rank);
    if (c.rank === "A") aces++;
  }
  const soft = aces > 0 && total + 10 <= 21;
  return { total: soft ? total + 10 : total, soft };
}

export function isBlackjack(cards: Card[]): boolean {
  return cards.length === 2 && handValue(cards).total === 21;
}

export function isTenValue(rank: Rank): boolean {
  return cardPoints(rank) === 10;
}
