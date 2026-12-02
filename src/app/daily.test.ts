import { describe, expect, it } from 'vitest';
import { RULES } from '../core/rules';
import { createRunner } from '../core/runner';
import { ARENAS, arenaGrid } from '../content/arenas';
import { dailyChallenge, dayKey, dayLabel, recordDaily } from './daily';
import { shareText } from './share';

describe('desafio do dia', () =>
{
    it('a data local vira chave AAAA-MM-DD e rótulo DD/MM/AAAA', () =>
    {
        const key = dayKey(new Date(2026, 11, 2, 23, 59));
        expect(key).toBe('2026-12-02');
        expect(dayLabel(key)).toBe('02/12/2026');
    });

    it('mesma data gera o mesmo desafio; datas diferentes variam', () =>
    {
        expect(dailyChallenge('2026-12-02')).toEqual(dailyChallenge('2026-12-02'));
        const week = Array.from({ length: 30 }, (_, i) => dailyChallenge(dayKey(new Date(2026, 0, 1 + i))));
        expect(new Set(week.map((d) => d.seed)).size).toBe(30);
        expect(new Set(week.map((d) => d.arena)).size).toBeGreaterThan(1);
        for (const d of week) expect(ARENAS.map((a) => a.id)).toContain(d.arena);
        expect(new Set(week.map((d) => d.bots))).toEqual(new Set(['atento', 'afiado']));
    });

    it('a mesma semente reproduz a mesma partida (itens e bots)', () =>
    {
        const d = dailyChallenge('2026-12-02');
        const play = () =>
        {
            const r = createRunner(arenaGrid(d.arena), [
                { characterId: 'lume', name: 'Você', kind: 'human' },
                ...['torio', 'nix', 'jandaia'].map((id) => ({ characterId: id, name: id, kind: 'bot' as const })),
            ], { seed: d.seed, difficulty: d.bots });
            const log: string[] = [];
            for (let i = 0; i < 1800 && !r.state.over; i++)
            {
                for (const e of r.step(RULES.stepMs, [])) if (e.type !== 'explosion') log.push(JSON.stringify(e));
            }
            return log;
        };
        const a = play();
        expect(a.length).toBeGreaterThan(0);
        expect(play()).toEqual(a);
    });

    it('registra tentativas, primeira vitória e melhor tempo; zera no dia seguinte', () =>
    {
        let r = recordDaily(null, '2026-12-02', false, 30_000);
        r = recordDaily(r, '2026-12-02', true, 70_000);
        r = recordDaily(r, '2026-12-02', true, 50_000);
        r = recordDaily(r, '2026-12-02', false, 10_000);
        expect(r).toEqual({ key: '2026-12-02', attempts: 4, bestMs: 50_000, wonOn: 2 });
        expect(recordDaily(r, '2026-12-03', false, 1)).toEqual({ key: '2026-12-03', attempts: 1, bestMs: null, wonOn: null });
    });
});

describe('texto para compartilhar', () =>
{
    const base = {
        won: true, elapsedMs: 48_400, kills: 2, items: 3, arenaName: 'Pátio das Lanternas',
        botCount: 3, botLabel: 'Afiados', streak: 3,
        order: [{ slot: 0, state: 'won' as const }, { slot: 2, state: 'out' as const }, { slot: 1, state: 'out' as const }, { slot: 3, state: 'out' as const }],
        url: 'https://exemplo.github.io/arena/',
    };

    it('vitória no desafio do dia', () =>
    {
        expect(shareText({ ...base, daily: { key: '2026-12-02', attempt: 3 } })).toBe([
            '⚡ Arena de Centelhas · Desafio de 02/12/2026',
            '🏆 Venci 3 bots afiados em 0:48 · Pátio das Lanternas',
            'tentativa 3 · 2 derrubadas · 3 itens · 🔥 3 seguidas',
            '▲🏆 ■✖ ●✖ ◆✖',
            'Consegue fazer melhor? Mesma partida para todos hoje:',
            'https://exemplo.github.io/arena/',
        ].join('\n'));
    });

    it('derrota fora do desafio, sem extras vazios', () =>
    {
        const t = shareText({
            ...base, won: false, kills: 0, items: 0, streak: 0, botCount: 1, botLabel: 'Calmos',
            order: [{ slot: 1, state: 'standing' as const }, { slot: 0, state: 'out' as const }],
        });
        expect(t).toContain('💥 Caí contra 1 bot calmo em 0:48');
        expect(t).toContain('●✔ ▲✖');
        expect(t.split('\n')).toHaveLength(5);
    });
});
