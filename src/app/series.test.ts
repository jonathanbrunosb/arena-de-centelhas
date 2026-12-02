import { describe, expect, it } from 'vitest';
import { createSeries, pips, recordSeriesRound, scoreLine, winsNeeded } from './series';

describe('série melhor de N', () =>
{
    it('melhor de 3 precisa de 2 vitórias; melhor de 5, de 3', () =>
    {
        expect(winsNeeded(1)).toBe(1);
        expect(winsNeeded(3)).toBe(2);
        expect(winsNeeded(5)).toBe(3);
    });

    it('quem chega a 2 vitórias leva a melhor de 3', () =>
    {
        let s = createSeries(3, 4, 7);
        s = recordSeriesRound(s, 2);
        expect(s.champion).toBeNull();
        s = recordSeriesRound(s, 0);
        s = recordSeriesRound(s, 2);
        expect(s.champion).toBe(2);
        expect(s.wins).toEqual([1, 0, 2, 0]);
        expect(s.played).toBe(3);
        expect(scoreLine(s)).toBe('2–1–0–0');
    });

    it('empate não dá ponto e a série continua', () =>
    {
        let s = createSeries(3, 2, 1);
        s = recordSeriesRound(s, null);
        s = recordSeriesRound(s, 1);
        s = recordSeriesRound(s, null);
        expect(s.wins).toEqual([0, 1]);
        expect(s.history).toEqual([null, 1, null]);
        expect(s.champion).toBeNull();
    });

    it('depois de decidida, novas rodadas não mudam o resultado; não altera o original', () =>
    {
        const a = recordSeriesRound(recordSeriesRound(createSeries(3, 2, 1), 0), 0);
        const b = recordSeriesRound(a, 1);
        expect(b).toBe(a);
        expect(createSeries(3, 2, 1).wins).toEqual([0, 0]);
    });

    it('bolinhas mostram vitórias e o que falta', () =>
    {
        const s = recordSeriesRound(createSeries(5, 2, 1), 1);
        expect(pips(s, 1)).toBe('●○○');
        expect(pips(s, 0)).toBe('○○○');
    });
});
