/**
 * Histórico local do modo solo: partidas, vitórias e sequência de vitórias.
 * Funções puras; quem grava e lê é o App (via storage.ts).
 */
export interface Stats {
    played: number;
    wins: number;
    /** Vitórias seguidas na sequência atual. */
    streak: number;
    /** Maior sequência já feita. */
    best: number;
}

export type Outcome = 'win' | 'loss' | 'draw';

export const EMPTY_STATS: Readonly<Stats> = Object.freeze({ played: 0, wins: 0, streak: 0, best: 0 });

export interface RoundRecord {
    stats: Stats;
    /** A sequência passou o recorde anterior nesta rodada. */
    newBest: boolean;
    /** Tamanho da sequência que terminou nesta rodada (0 se não terminou nenhuma). */
    endedStreak: number;
}

/** Vitória soma à sequência; derrota zera; empate não soma nem zera. */
export function recordRound (prev: Stats, outcome: Outcome): RoundRecord
{
    const stats: Stats = { ...prev, played: prev.played + 1 };
    let newBest = false;
    let endedStreak = 0;
    if (outcome === 'win')
    {
        stats.wins++;
        stats.streak++;
        if (stats.streak > prev.best)
        {
            stats.best = stats.streak;
            newBest = prev.best > 0 || stats.streak > 1;
        }
    }
    else if (outcome === 'loss')
    {
        endedStreak = prev.streak;
        stats.streak = 0;
    }
    return { stats, newBest, endedStreak };
}

export function streakLine (r: RoundRecord, outcome: Outcome): string
{
    const { stats } = r;
    if (outcome === 'win')
    {
        if (r.newBest) return `Novo recorde: ${stats.streak} vitórias seguidas!`;
        if (stats.streak > 1) return `${stats.streak} vitórias seguidas · recorde ${stats.best}`;
        return stats.best > 1 ? `Primeira vitória da sequência · recorde ${stats.best}` : 'Primeira vitória da sequência';
    }
    if (outcome === 'loss' && r.endedStreak > 1) return `Sequência de ${r.endedStreak} vitórias encerrada · recorde ${stats.best}`;
    if (stats.streak > 0) return `Sequência mantida: ${stats.streak} · recorde ${stats.best}`;
    return stats.best > 0 ? `Recorde: ${stats.best} vitória${stats.best > 1 ? 's' : ''} seguida${stats.best > 1 ? 's' : ''}` : '';
}
