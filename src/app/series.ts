/**
 * Série "melhor de N": quem vence primeiro ⌈N/2⌉ rodadas leva. Empates (por tempo
 * ou sem sobreviventes) não dão ponto a ninguém e a série segue. A identidade de
 * cada participante é a posição na partida (cor + símbolo), igual em todas as rodadas.
 */
export type BestOf = 1 | 3 | 5;

export interface Series {
    bestOf: BestOf;
    /** Vitórias por posição (0..3). */
    wins: number[];
    /** Rodadas jogadas, contando empates. */
    played: number;
    /** Vencedor de cada rodada (null = empate). */
    history: (number | null)[];
    /** Quem fechou a série (null enquanto ninguém chegou lá). */
    champion: number | null;
    /** Semente fixa da escalação: os mesmos bots em todas as rodadas. */
    rosterSeed: number;
}

export function winsNeeded (bestOf: BestOf): number
{
    return Math.ceil(bestOf / 2);
}

export function createSeries (bestOf: BestOf, participants: number, rosterSeed: number): Series
{
    return { bestOf, wins: Array(participants).fill(0), played: 0, history: [], champion: null, rosterSeed };
}

export function recordSeriesRound (prev: Series, winner: number | null): Series
{
    if (prev.champion !== null) return prev;
    const s: Series = { ...prev, wins: prev.wins.slice(), played: prev.played + 1, history: [...prev.history, winner] };
    if (winner !== null)
    {
        s.wins[winner]++;
        if (s.wins[winner] >= winsNeeded(s.bestOf)) s.champion = winner;
    }
    return s;
}

/** Placar curto, do líder para o último: "2–1–0". */
export function scoreLine (s: Series): string
{
    return [...s.wins].sort((a, b) => b - a).join('–');
}

/** Bolinhas de vitória de uma posição: ●● ○ (cheias = vencidas, vazias = faltam). */
export function pips (s: Series, slot: number): string
{
    const need = winsNeeded(s.bestOf);
    const w = Math.min(need, s.wins[slot] ?? 0);
    return '●'.repeat(w) + '○'.repeat(need - w);
}
