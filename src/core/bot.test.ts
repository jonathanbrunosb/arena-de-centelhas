import { describe, expect, it } from 'vitest';
import { blastCells } from './blast';
import { DIFFICULTIES, type Difficulty } from './bot';
import { createRunner } from './runner';
import { addBomb, grid, run } from './test-helpers';

const OPEN = grid(
    '#########',
    '#1......#',
    '#.#.#.#.#',
    '#....2..#',
    '#.#.#.#.#',
    '#3.....4#',
    '#########',
);

const levels = Object.keys(DIFFICULTIES) as Difficulty[];

describe('bot', () =>
{
    for (const difficulty of levels)
    {
        it(`foge da zona de explosão prevista (${difficulty})`, () =>
        {
            for (let seed = 1; seed <= 5; seed++)
            {
                const r = createRunner(OPEN, [
                    { characterId: 'lume', name: 'Humano', kind: 'human' },
                    { characterId: 'nix', name: 'Bot', kind: 'bot' },
                ], { seed, difficulty });
                const bot = r.state.fighters[1]; // começa em (7,1) -> movido para o centro
                bot.x = bot.tx = 5;
                bot.y = bot.ty = 3;
                const bomb = addBomb(r.state, { x: 5, y: 3, owner: 0, passers: [1] });
                const danger = blastCells(r.state.grid, bomb).cells;

                run({ step: (dt) => r.step(dt, []) }, 2400);
                expect(bot.alive, `seed ${seed}`).toBe(true);
                expect(danger.some((c) => c.x === bot.x && c.y === bot.y)).toBe(false);
            }
        });
    }

    it('não solta a esfera quando não existe rota de fuga', () =>
    {
        const trap = grid(
            '#########',
            '#1+######',
            '#########',
            '#2.3..4.#',
            '#########',
        );
        const r = createRunner(trap, [
            { characterId: 'lume', name: 'Bot', kind: 'bot' },
            { characterId: 'nix', name: 'Humano', kind: 'human' },
        ], { difficulty: 'afiado' });
        let placed = 0;
        for (let t = 0; t < 4000; t += 16) placed += r.step(16, []).filter((e) => e.type === 'bomb-placed').length;
        expect(placed).toBe(0);
        expect(r.state.fighters[0].alive).toBe(true);
    });

    it('solta a esfera perto de um bloco quando há rota de fuga', () =>
    {
        const g = grid(
            '#########',
            '#1+.....#',
            '#.#######',
            '#..2.3.4#',
            '#########',
        );
        const r = createRunner(g, [
            { characterId: 'lume', name: 'Bot', kind: 'bot' },
            { characterId: 'nix', name: 'Humano', kind: 'human' },
        ], { difficulty: 'atento' });
        const events = [];
        for (let t = 0; t < 4000; t += 16) events.push(...r.step(16, []));
        expect(events.some((e) => e.type === 'bomb-placed')).toBe(true);
        expect(events.some((e) => e.type === 'block-destroyed')).toBe(true);
        expect(r.state.fighters[0].alive).toBe(true);
    });
});

describe('dica de fuga para humanos', () =>
{
    it('aponta uma casa fora do alcance quando o jogador está dentro dele', async () =>
    {
        const { escapeHint } = await import('./bot');
        const { createMatch } = await import('./match');
        const s = createMatch(OPEN, [
            { characterId: 'ivo', name: 'Você', kind: 'human' },
            { characterId: 'nacre', name: 'Bot', kind: 'bot' },
        ]);
        const me = s.fighters[0];
        me.x = me.tx = 3; me.y = me.ty = 3;
        const bomb = addBomb(s, { x: 3, y: 3, owner: 0, passers: [0] });
        const path = escapeHint(s, me)!;
        expect(path.length).toBeGreaterThan(0);
        const end = path[path.length - 1];
        const danger = blastCells(s.grid, bomb).cells;
        expect(danger.some((c) => c.x === end.x && c.y === end.y)).toBe(false);
    });

    it('não mostra nada quando o jogador já está seguro', async () =>
    {
        const { escapeHint } = await import('./bot');
        const { createMatch } = await import('./match');
        const s = createMatch(OPEN, [
            { characterId: 'ivo', name: 'Você', kind: 'human' },
            { characterId: 'nacre', name: 'Bot', kind: 'bot' },
        ]);
        addBomb(s, { x: 7, y: 5, owner: 1 });
        expect(escapeHint(s, s.fighters[0])).toBeNull();
    });
});

describe('dica de fuga evita adversários', () =>
{
    it('não manda para a saída mais curta quando ela fica colada num adversário', async () =>
    {
        const { escapeHint } = await import('./bot');
        const { createMatch } = await import('./match');
        // Esfera em (3,1), alcance 2: raio cobre (1..5,1) e (3,2),(3,3).
        // Saída mais curta: (2,2) — 2 passos, ao lado do bot em (1,2).
        // Saída livre: (6,1) — 3 passos, longe do bot.
        const g = grid(
            '#########',
            '#1......#',
            '#..#.####',
            '#2.#3#4##',
            '#########',
        );
        const s = createMatch(g, [
            { characterId: 'ivo', name: 'Você', kind: 'human' },
            { characterId: 'nacre', name: 'Bot', kind: 'bot' },
        ]);
        const me = s.fighters[0];
        me.x = me.tx = 3; me.y = me.ty = 1;
        const bot = s.fighters[1];
        bot.x = bot.tx = 1; bot.y = bot.ty = 2;
        addBomb(s, { x: 3, y: 1, owner: 0, passers: [0], range: 2 });
        const path = escapeHint(s, me)!;
        const end = path[path.length - 1];
        expect(Math.abs(end.x - bot.x) + Math.abs(end.y - bot.y), `destino ${end.x},${end.y}`).toBeGreaterThan(2);
    });
});
