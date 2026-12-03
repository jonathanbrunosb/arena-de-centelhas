import { describe, expect, it } from 'vitest';
import { blastCells } from '../core/blast';
import { DIFFICULTIES, type Difficulty } from '../core/bot';
import { idx, isWalkable, tileAt, type ArenaGrid } from '../core/grid';
import { RULES, msPerTile } from '../core/rules';
import { createRunner } from '../core/runner';
import { DIRS, DIR_VEC, type Cell } from '../core/types';
import { ARENAS, arenaGrid, chooseLayout, prefersVertical } from './arenas';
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

describe.each(ARENAS.flatMap((a) => [[a.id, false, 15], [a.id, true, 15], [a.id, false, 19], [a.id, false, 23]] as const))('arena %s (em pé: %s, colunas: %i)', (id, vertical, cols) =>
{
    const g = arenaGrid(id, vertical, cols);

    it('tem o tamanho certo, moldura fechada e quatro inícios em piso', () =>
    {
        expect(g.cols).toBe(vertical ? RULES.rows : cols);
        expect(g.rows).toBe(vertical ? RULES.cols : RULES.rows);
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
        const r = createRunner(arenaGrid('ilha'), [
            { characterId: 'ivo', name: 'Você', kind: 'human' },
            { characterId: 'nacre', name: 'Bot', kind: 'bot' },
        ], { seed: 3 });
        while (!r.state.over) r.step(RULES.stepMs, []);
        expect(['win', 'draw']).toContain(r.state.result?.kind);
    });
});

describe('identidade das arenas', () =>
{
    it('Ilha da Lagoa: lagoa central de água cercada de rochas; o raio cruza a lagoa', () =>
    {
        const g = arenaGrid('ilha');
        for (let y = 4; y <= 6; y++) for (let x = 6; x <= 8; x++) expect(tileAt(g, x, y), `${x},${y}`).toBe('water');
        for (let y = 4; y <= 6; y++) for (const x of [5, 9]) expect(tileAt(g, x, y)).toBe('wall');
        const cells = blastCells(g, { id: 0, x: 7, y: 3, range: 2 }).cells;
        expect(cells.some((c) => c.x === 7 && c.y === 5)).toBe(true);
    });

    it('Platôs Esmeralda: três platôs separados por canais e ligados só pelas pontes', () =>
    {
        const g = arenaGrid('platos');
        for (const x of [5, 9])
        {
            for (let y = 1; y <= 9; y++) expect(tileAt(g, x, y), `${x},${y}`).toBe([2, 5, 8].includes(y) ? 'floor' : 'water');
            for (const y of [2, 5, 8]) expect(g.glyphs[idx(g, x, y)]).toBe('=');
        }
    });

    it('Templo Violeta: núcleo 3 × 3 fechado no centro', () =>
    {
        const g = arenaGrid('templo');
        for (let y = 4; y <= 6; y++) for (let x = 6; x <= 8; x++) expect(tileAt(g, x, y)).toBe('wall');
    });

    it('Templo Violeta: nenhum muro separa as alas (só vasos, que caem)', () =>
    {
        const g = arenaGrid('templo');
        // Eixo vertical (x = 7) fora do núcleo e eixo horizontal (y = 5) fora do núcleo.
        for (const y of [1, 2, 3, 7, 8, 9]) expect(tileAt(g, 7, y), `7,${y}`).not.toBe('wall');
        for (const x of [1, 2, 3, 4, 5, 9, 10, 11, 12, 13]) expect(tileAt(g, x, 5), `${x},5`).not.toBe('wall');
    });

    it('Arena do Torneio: ringue com dois pilares nos lados do centro', () =>
    {
        const g = arenaGrid('coliseu');
        for (const [x, y] of [[6, 5], [8, 5]]) expect(tileAt(g, x, y), `${x},${y}`).toBe('wall');
        for (const [x, y] of [[6, 4], [7, 4], [8, 4], [7, 5], [6, 6], [7, 6], [8, 6]])
        {
            expect(tileAt(g, x, y)).toBe('floor');
            expect(g.glyphs[idx(g, x, y)]).toBe('=');
        }
    });

    it('Platôs Esmeralda: cada início tem um bolsão com volta (dá para contornar a rocha)', () =>
    {
        const g = arenaGrid('platos');
        // Do início 1, sem abrir caixotes, alcança-se a casa do outro lado da rocha (2,2) por dois caminhos.
        const free = (c: Cell) => tileAt(g, c.x, c.y) === 'floor';
        const dist = bfs(g, g.spawns[0], free);
        expect(dist.size).toBeGreaterThanOrEqual(10);
        for (const [x, y] of [[1, 3], [2, 3], [3, 3], [3, 2]]) expect(dist.has(idx(g, x, y)), `${x},${y}`).toBe(true);
    });

    it('cada arena tem um perfil diferente de obstáculos', () =>
    {
        const profile = (id: string) =>
        {
            const t = arenaGrid(id).tiles;
            return ['wall', 'block', 'water'].map((k) => t.filter((v) => v === k).length).join('/');
        };
        const ids = ['ilha', 'platos', 'templo', 'coliseu'];
        expect(new Set(ids.map(profile)).size).toBe(ids.length);
    });
});

describe('arena em pé', () =>
{
    it('é o mesmo mapa girado 90°: mesma quantidade de cada tipo de casa', () =>
    {
        for (const a of ARENAS)
        {
            const count = (vertical: boolean) => ['floor', 'wall', 'block', 'water']
                .map((k) => arenaGrid(a.id, vertical).tiles.filter((t) => t === k).length).join('/');
            expect(count(true)).toBe(count(false));
            const h = arenaGrid(a.id);
            const v = arenaGrid(a.id, true);
            // Casa (x, y) da horizontal vai para (rows - 1 - y, x) na vertical.
            for (let y = 0; y < h.rows; y++)
            {
                for (let x = 0; x < h.cols; x++) expect(tileAt(v, h.rows - 1 - y, x)).toBe(tileAt(h, x, y));
            }
        }
    });

    it('escolhe a vertical só quando ela dá casas maiores', () =>
    {
        expect(prefersVertical(390, 530)).toBe(true);   // celular em pé
        expect(prefersVertical(688, 852)).toBe(true);   // tablet em pé
        expect(prefersVertical(798, 652)).toBe(false);  // tablet deitado
        expect(prefersVertical(1366, 571)).toBe(false); // notebook
        expect(prefersVertical(366, 356)).toBe(false);  // área quase quadrada
    });
});

describe('arena alargada para telas largas', () =>
{
    it('19 e 23 colunas: mesmos inícios nos cantos, mesmo centro e simetria preservada', () =>
    {
        for (const a of ARENAS)
        {
            const base = arenaGrid(a.id);
            for (const cols of [19, 23])
            {
                const g = arenaGrid(a.id, false, cols);
                const extra = (cols - 15) / 2;
                expect(g.spawns.map((c) => `${c.x},${c.y}`)).toEqual([`1,1`, `${cols - 2},1`, `1,9`, `${cols - 2},9`]);
                // O centro (coluna 7 do mapa original) vira a coluna 7 + extra.
                for (let y = 0; y < g.rows; y++) expect(tileAt(g, 7 + extra, y), `${a.id} ${cols} centro y=${y}`).toBe(tileAt(base, 7, y));
                const count = (t: string) => g.tiles.filter((v) => v === t).length;
                expect(count('wall') + count('block') + count('floor') + count('water')).toBe(cols * 11);
            }
        }
    });

    it('escolhe a largura pela proporção da tela', () =>
    {
        expect(chooseLayout(1902, 880)).toEqual({ vertical: false, cols: 23 }); // monitor largo
        expect(chooseLayout(1366, 571)).toEqual({ vertical: false, cols: 23 }); // notebook
        expect(chooseLayout(1920, 970).cols).toBeGreaterThanOrEqual(19);        // Full HD
        expect(chooseLayout(798, 652)).toEqual({ vertical: false, cols: 15 });  // tablet deitado
        expect(chooseLayout(550, 352)).toEqual({ vertical: false, cols: 15 });  // celular deitado (casas não encolhem)
        expect(chooseLayout(390, 530).vertical).toBe(true);                     // celular em pé
    });
});
