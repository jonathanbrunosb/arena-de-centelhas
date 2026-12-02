import { describe, expect, it } from 'vitest';
import { EMPTY_STATS, recordRound, streakLine, type Outcome, type RoundRecord } from './stats';

function play (...outcomes: Outcome[])
{
    let stats = { ...EMPTY_STATS };
    let last: RoundRecord | undefined;
    for (const o of outcomes)
    {
        last = recordRound(stats, o);
        stats = last.stats;
    }
    return last!;
}

describe('sequência de vitórias (solo)', () =>
{
    it('vitórias somam, derrota zera e guarda o recorde', () =>
    {
        const r = play('win', 'win', 'win', 'loss', 'win');
        expect(r.stats).toEqual({ played: 5, wins: 4, streak: 1, best: 3 });
    });

    it('empate não soma nem zera a sequência', () =>
    {
        expect(play('win', 'win', 'draw').stats.streak).toBe(2);
    });

    it('avisa novo recorde e sequência encerrada', () =>
    {
        const rec = play('win', 'win');
        expect(rec.newBest).toBe(true);
        expect(streakLine(rec, 'win')).toBe('Novo recorde: 2 vitórias seguidas!');

        const ended = play('win', 'win', 'win', 'loss');
        expect(ended.endedStreak).toBe(3);
        expect(streakLine(ended, 'loss')).toBe('Sequência de 3 vitórias encerrada · recorde 3');
    });

    it('não anuncia recorde na primeira vitória de todas', () =>
    {
        const first = play('win');
        expect(first.newBest).toBe(false);
        expect(streakLine(first, 'win')).toBe('Primeira vitória da sequência');
    });
});
