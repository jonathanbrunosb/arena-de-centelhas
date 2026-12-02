import { describe, expect, it } from 'vitest';
import { blastCells } from '../core/blast';
import { DIFFICULTIES, type Difficulty } from '../core/bot';
import { idx, isWalkable, tileAt, type ArenaGrid } from '../core/grid';
import { RULES, msPerTile } from '../core/rules';
import { createRunner } from '../core/runner';
import { DIRS, DIR_VEC, type Cell } from '../core/types';
import { ARENAS, arenaGrid } from './arenas';
import { CHARACTERS } from './characters';

function neighbors (c: Cell): Cell[]
{
    return DIRS.map((d) => ({ x: c.x + DIR_VEC[d].x, y: c.y + DIR_VEC[d].y }));
}

/** Busca em largura; `passable` decide quais casas podem ser atravessadas. */
function bfs (g: ArenaGrid, from: Cell, passable: (c: Cell) => boolean): Map<number, number>
{
    const dist = new Map<number, number>([[idx(g, from.x, from.y), 0]]);
    const queue = [from];
    while (queue.length)
    {
        const c = queue.shift()!;
        const d = dist.get(idx(g, c.x, c.y))!;
        for (const n of neighbors(c))
        {
            const k = idx(g, n.x, n.y);
            if (dist.has(k) || !passable(n)) continue;
            dist.set(k, d + 1);
            queue.push(n);
        }
    }
    return dist;
}

describe.each(ARENAS.map((a) => [a.id]))('arena %s', (id) =>
{
    const g = arenaGrid(id);

    it(`tem ${RULES.cols}×${RULES.rows}, moldura fechada e quatro inícios em piso`, () =>
    {
        expect(g.cols).toBe(RULES.cols);
        expect(g.rows).toBe(RULES.rows);
        for (let x = 0; x < g.cols; x++)
        {
            expect(tileAt(g, x, 0)).toBe('wall');
            expect(tileAt(g, x, g.rows - 1)).toBe('wall');
        }
        for (let y = 0; y < g.rows; y++)
        {
            expect(tileAt(g, 0, y)).toBe('wall');
            expect(tileAt(g, g.cols - 1, y)).toBe('wall');
        }
        expect(g.spawns).toHaveLength(4);
        for (const s of g.spawns) expect(tileAt(g, s.x, s.y)).toBe('floor');
    });

    it('cada início tem duas saídas livres', () =>
    {
        for (const s of g.spawns)
        {
            const free = neighbors(s).filter((n) => isWalkable(tileAt(g, n.x, n.y)));
            expect(free.length, `início ${s.x},${s.y}`).toBeGreaterThanOrEqual(2);
        }
    });

    it('de cada início dá para soltar a esfera e escapar antes da detonação', () =>
    {
        const limit = Math.floor(RULES.fuseMs / msPerTile(RULES)) - 1; // folga de uma casa
        for (const s of g.spawns)
        {
            const danger = new Set(blastCells(g, { id: 0, ...s, range: RULES.range }).cells.map((c) => idx(g, c.x, c.y)));
            const dist = bfs(g, s, (c) => isWalkable(tileAt(g, c.x, c.y)));
            const safe = [...dist].filter(([k, d]) => !danger.has(k) && d <= limit);
            expect(safe.length, `início ${s.x},${s.y}`).toBeGreaterThan(0);
        }
    });

    it('todas as áreas se conectam depois de abrir os blocos', () =>
    {
        const open = (c: Cell) => ['floor', 'block'].includes(tileAt(g, c.x, c.y));
        const dist = bfs(g, g.spawns[0], open);
        for (let y = 0; y < g.rows; y++)
        {
            for (let x = 0; x < g.cols; x++)
            {
                if (open({ x, y })) expect(dist.has(idx(g, x, y)), `casa ${x},${y}`).toBe(true);
            }
        }
    });

    it('rodadas só com bots terminam dentro do tempo, sem erros', () =>
    {
        for (const difficulty of Object.keys(DIFFICULTIES) as Difficulty[])
        {
            for (let seed = 1; seed <= 4; seed++)
            {
                const r = createRunner(g, CHARACTERS.map((c) => ({ characterId: c.id, name: c.name, kind: 'bot' as const })), { seed, difficulty });
                let blocks = 0;
                let guard = 0;
                while (!r.state.over && guard++ < 10_000) blocks += r.step(RULES.stepMs, []).filter((e) => e.type === 'block-destroyed').length;
                expect(r.state.over).toBe(true);
                expect(r.state.elapsedMs).toBeLessThanOrEqual(RULES.matchMs + RULES.stepMs);
                expect(blocks).toBeGreaterThan(0);
            }
        }
    });
});

describe('morte súbita e itens mantêm as rodadas decisivas', () =>
{
    it('rodadas só com bots raramente acabam empatadas por tempo', () =>
    {
        // Antes da morte súbita e dos itens, 55% das rodadas acabavam por tempo (ver docs/INSPECAO-JOGABILIDADE.md).
        let timeouts = 0;
        let total = 0;
        let items = 0;
        for (const a of ARENAS)
        {
            for (let seed = 1; seed <= 6; seed++)
            {
                const r = createRunner(arenaGrid(a.id), CHARACTERS.map((c) => ({ characterId: c.id, name: c.name, kind: 'bot' as const })), { seed, difficulty: 'atento' });
                while (!r.state.over) items += r.step(RULES.stepMs, []).filter((e) => e.type === 'item-picked').length;
                total++;
                if (r.state.result?.kind === 'draw' && r.state.result.reason === 'timeout') timeouts++;
            }
        }
        expect(items).toBeGreaterThan(0);
        expect(timeouts / total).toBeLessThan(0.35);
    });
});

describe('humano contra 1, 2 ou 3 bots', () =>
{
    it.each(ARENAS.flatMap((a) => [1, 2, 3].map((n) => [a.id, n] as const)))('%s com %i bot(s) termina com resultado válido', (id, bots) =>
    {
        const r = createRunner(arenaGrid(id), [
            { characterId: 'lume', name: 'Você', kind: 'human' },
            ...CHARACTERS.slice(1, 1 + bots).map((c) => ({ characterId: c.id, name: c.name, kind: 'bot' as const })),
        ], { seed: 5, endWhenNoHumans: true });
        expect(r.state.fighters).toHaveLength(1 + bots);
        while (!r.state.over) r.step(RULES.stepMs, []);
        expect(['win', 'draw', 'humans-out']).toContain(r.state.result?.kind);
    });
});

describe('primeira rodada: um humano e um bot', () =>
{
    it('termina com resultado válido', () =>
    {
        const r = createRunner(arenaGrid('patio'), [
            { characterId: 'lume', name: 'Você', kind: 'human' },
            { characterId: 'nix', name: 'Bot', kind: 'bot' },
        ], { seed: 3 });
        while (!r.state.over) r.step(RULES.stepMs, []);
        expect(['win', 'draw']).toContain(r.state.result?.kind);
    });
});

describe('arenas jogam de forma diferente', () =>
{
    it('arquipélago tem água (raio atravessa, passagem não) e pátio não', () =>
    {
        const water = (id: string) => arenaGrid(id).tiles.filter((t) => t === 'water').length;
        expect(water('arquipelago')).toBeGreaterThan(10);
        expect(water('patio')).toBe(0);
        const g = arenaGrid('arquipelago');
        const cells = blastCells(g, { id: 0, x: 4, y: 3, range: 2 }).cells;
        expect(cells.some((c) => c.x === 6 && c.y === 3)).toBe(true); // cruzou o canal em (5,3)
    });
});

describe('identidade dos mapas novos', () =>
{
    it('Jardim Orbital: pista em anel totalmente livre ligando os quatro inícios', () =>
    {
        const g = arenaGrid('jardim');
        const ring: Cell[] = [];
        for (let x = 1; x <= 13; x++) ring.push({ x, y: 1 }, { x, y: 9 });
        for (let y = 2; y <= 8; y++) ring.push({ x: 1, y }, { x: 13, y });
        for (const c of ring) expect(tileAt(g, c.x, c.y), `${c.x},${c.y}`).toBe('floor');
        const dist = bfs(g, g.spawns[0], (c) => tileAt(g, c.x, c.y) === 'floor');
        for (const s of g.spawns) expect(dist.has(idx(g, s.x, s.y))).toBe(true);
        expect(tileAt(g, 7, 5)).toBe('wall'); // pedra central
    });

    it('Terraço Celeste: dois anéis de muros com portões em cruz e centro protegido', () =>
    {
        const g = arenaGrid('terraco');
        // Anel externo (colunas 2–12, linhas 2–8) e interno (colunas 4–10, linhas 4–6) com portões no meio.
        const ringOk = (x0: number, x1: number, y0: number, y1: number) =>
        {
            for (let x = x0; x <= x1; x++)
            {
                for (const y of [y0, y1]) expect(tileAt(g, x, y), `${x},${y}`).toBe(x === 7 ? 'floor' : 'wall');
            }
            for (let y = y0 + 1; y < y1; y++)
            {
                for (const x of [x0, x1]) expect(tileAt(g, x, y), `${x},${y}`).toBe(y === 5 ? 'floor' : 'wall');
            }
        };
        ringOk(2, 12, 2, 8);
        ringOk(4, 10, 4, 6);
        expect(tileAt(g, 7, 5)).toBe('wall'); // centro
        // Do lado de fora não se entra no miolo sem abrir vasos.
        const open = bfs(g, g.spawns[0], (c) => tileAt(g, c.x, c.y) === 'floor');
        expect(open.has(idx(g, 6, 5))).toBe(false);
    });
});
