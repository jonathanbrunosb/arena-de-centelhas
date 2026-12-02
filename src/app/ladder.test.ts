import { describe, expect, it } from 'vitest';
import { ARENAS } from '../content/arenas';
import { LADDER, currentStep, emptyLadder, normalizeLadder, recordLadder } from './ladder';

const RANK = { calmo: 0, atento: 1, afiado: 2 } as const;

describe('escada de dificuldade', () =>
{
    it('nove degraus, do mais fácil ao mais difícil, passando por todas as arenas', () =>
    {
        expect(LADDER).toHaveLength(9);
        expect(LADDER[0]).toMatchObject({ n: 1, bots: 'calmo', botCount: 1 });
        expect(LADDER[8]).toMatchObject({ n: 9, bots: 'afiado', botCount: 3 });
        for (let i = 1; i < LADDER.length; i++)
        {
            const a = LADDER[i - 1];
            const b = LADDER[i];
            expect(RANK[b.bots] * 10 + b.botCount).toBeGreaterThan(RANK[a.bots] * 10 + a.botCount);
        }
        expect(new Set(LADDER.map((s) => s.arena))).toEqual(new Set(ARENAS.map((a) => a.id)));
    });

    it('vencer o degrau mais alto libera o seguinte; perder não muda nada', () =>
    {
        let p = emptyLadder();
        expect(recordLadder(p, 0, false, 30_000).progress.unlocked).toBe(0);
        const r = recordLadder(p, 0, true, 40_000);
        expect(r.advanced).toBe(true);
        p = r.progress;
        expect(p.unlocked).toBe(1);
        expect(currentStep(p)).toBe(1);
    });

    it('repetir um degrau antigo não pula degraus, mas melhora o tempo', () =>
    {
        let p = recordLadder(recordLadder(emptyLadder(), 0, true, 50_000).progress, 1, true, 60_000).progress;
        const again = recordLadder(p, 0, true, 30_000);
        expect(again.advanced).toBe(false);
        expect(again.newBest).toBe(true);
        p = again.progress;
        expect(p.unlocked).toBe(2);
        expect(p.best.slice(0, 3)).toEqual([30_000, 60_000, null]);
    });

    it('vencer o último degrau completa a escada uma vez só', () =>
    {
        let p = { ...emptyLadder(), unlocked: 8 };
        const r = recordLadder(p, 8, true, 70_000);
        expect(r.justCompleted).toBe(true);
        expect(r.progress.unlocked).toBe(8);
        p = r.progress;
        expect(recordLadder(p, 8, true, 60_000).justCompleted).toBe(false);
    });

    it('progresso salvo inválido ou antigo vira um progresso válido', () =>
    {
        expect(normalizeLadder(null)).toEqual(emptyLadder());
        expect(normalizeLadder({ unlocked: 99, best: [1000] as (number | null)[] })).toMatchObject({ unlocked: 8, completed: false });
        expect(normalizeLadder({ unlocked: -3 }).unlocked).toBe(0);
        expect(normalizeLadder({ best: [1000] }).best).toHaveLength(9);
    });
});
