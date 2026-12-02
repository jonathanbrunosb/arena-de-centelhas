import { describe, expect, it } from 'vitest';
import { blastCells, resolveDetonations } from './blast';
import { tileAt } from './grid';
import { createMatch, stepMatch, type MatchEvent, type MatchState, type ParticipantSpec } from './match';
import { addBomb, grid } from './test-helpers';
import type { FighterInput } from './types';

const P = (n: number, kind: 'human' | 'bot' = 'human'): ParticipantSpec[] =>
    Array.from({ length: n }, (_, i) => ({ characterId: 'lume', name: `J${i + 1}`, kind }));

const OPEN = grid(
    '#########',
    '#1..#..2#',
    '#.......#',
    '#3.....4#',
    '#########',
);

const key = (c: { x: number; y: number }) => `${c.x},${c.y}`;

function stepFor (s: MatchState, ms: number, inputs: (FighterInput | undefined)[] = []): MatchEvent[]
{
    const all: MatchEvent[] = [];
    const dt = 1000 / 60;
    for (let t = 0; t < ms - 1e-6 && !s.over; t += dt) all.push(...stepMatch(s, dt, inputs));
    return all;
}

describe('raio da esfera', () =>
{
    it('para antes de parede fixa', () =>
    {
        const { cells } = blastCells(OPEN, { id: 1, x: 3, y: 1, range: 2 });
        expect(cells.map(key).sort()).toEqual(['1,1', '2,1', '3,1', '3,2', '3,3'].sort());
        expect(cells.map(key)).not.toContain('4,1');
        expect(cells.map(key)).not.toContain('5,1');
    });

    it('destrói somente o primeiro bloco frágil de cada raio', () =>
    {
        const g = grid(
            '#########',
            '#1.++..2#',
            '#.......#',
            '#3.....4#',
            '#########',
        );
        const s = createMatch(g, P(2), { rules: { range: 3 } });
        s.fighters[0].x = s.fighters[0].tx = 1;
        s.fighters[0].y = s.fighters[0].ty = 3;
        addBomb(s, { x: 2, y: 1, fuseMs: 0, range: 3 });
        const events = stepMatch(s, 16, []);
        const destroyed = events.filter((e) => e.type === 'block-destroyed');
        expect(destroyed).toEqual([{ type: 'block-destroyed', x: 3, y: 1 }]);
        expect(tileAt(s.grid, 3, 1)).toBe('floor');
        expect(tileAt(s.grid, 4, 1)).toBe('block');
        expect([...s.flames.values()].map(key)).not.toContain('4,1');
    });

    it('bloco atingido por dois raios na mesma atualização conta uma vez e segura os dois', () =>
    {
        const g = grid(
            '#########',
            '#1..+..2#',
            '#.......#',
            '#3.....4#',
            '#########',
        );
        const bombs = [{ id: 1, x: 3, y: 1, range: 3 }, { id: 2, x: 5, y: 1, range: 3 }];
        const res = resolveDetonations(g, bombs, bombs);
        expect(res.blocks).toEqual([{ x: 4, y: 1 }]);
        // O raio da esfera 1 não atravessa o bloco: (6,1) só vem da esfera 2.
        const fromLeftOnly = resolveDetonations(g, [bombs[0]], [bombs[0]]);
        expect(fromLeftOnly.cells.map(key)).not.toContain('5,1');
    });
});

describe('reação em cadeia', () =>
{
    it('detona na mesma atualização e cada esfera detona uma única vez, mesmo quando o raio volta à origem', () =>
    {
        const s = createMatch(OPEN, P(2));
        s.fighters.forEach((f) => { f.x = f.tx = 7; f.y = f.ty = 3; });
        const a = addBomb(s, { x: 2, y: 2, fuseMs: 0 });
        const b = addBomb(s, { x: 4, y: 2, fuseMs: 1500 });
        const c = addBomb(s, { x: 6, y: 2, fuseMs: 1800 });

        const events = stepMatch(s, 16, []);
        const explosions = events.filter((e) => e.type === 'explosion');
        expect(explosions).toHaveLength(1);
        const ids = explosions[0].type === 'explosion' ? explosions[0].bombIds : [];
        expect(ids).toEqual([a.id, b.id, c.id]);
        expect(new Set(ids).size).toBe(ids.length);
        expect(s.bombs).toHaveLength(0);

        // Nada mais explode depois.
        const later = stepFor(s, 3000);
        expect(later.filter((e) => e.type === 'explosion')).toHaveLength(0);
    });

    it('resolveDetonations não reenfileira a esfera de origem', () =>
    {
        const bombs = [{ id: 1, x: 2, y: 2, range: 2 }, { id: 2, x: 4, y: 2, range: 2 }];
        const res = resolveDetonations(OPEN, bombs, [bombs[0], bombs[0]]);
        expect(res.detonated.map((b) => b.id)).toEqual([1, 2]);
    });
});

describe('dano e resultado', () =>
{
    it('elimina simultaneamente todos os atingidos e declara empate se ninguém sobra', () =>
    {
        const s = createMatch(OPEN, P(2));
        const [f0, f1] = s.fighters;
        f0.x = f0.tx = 2; f0.y = f0.ty = 2;
        f1.x = f1.tx = 3; f1.y = f1.ty = 2;
        addBomb(s, { x: 2, y: 2, fuseMs: 100, owner: 0, passers: [0] });

        const events = stepFor(s, 200);
        const elim = events.filter((e) => e.type === 'eliminated');
        expect(elim).toHaveLength(2);
        expect(f0.eliminatedAtMs).toBe(f1.eliminatedAtMs);
        expect(f0.hitCell).toEqual({ x: 2, y: 2 });
        expect(f1.hitCell).toEqual({ x: 3, y: 2 });
        expect(s.result).toEqual({ kind: 'draw', reason: 'all-out' });
    });

    it('com dois atingidos ao mesmo tempo e um fora do raio, o sobrevivente vence', () =>
    {
        const s = createMatch(OPEN, P(3));
        const [f0, f1, f2] = s.fighters;
        f0.x = f0.tx = 2; f0.y = f0.ty = 2;
        f1.x = f1.tx = 2; f1.y = f1.ty = 3;
        f2.x = f2.tx = 7; f2.y = f2.ty = 3;
        addBomb(s, { x: 2, y: 2, fuseMs: 50, owner: 2 });
        stepFor(s, 100);
        expect(s.result).toEqual({ kind: 'win', winnerId: 2 });
    });

    it('fim do tempo com vários sobreviventes é empate', () =>
    {
        const s = createMatch(OPEN, P(4), { rules: { matchMs: 1000 } });
        const events = stepFor(s, 1100);
        expect(s.over).toBe(true);
        expect(s.result).toEqual({ kind: 'draw', reason: 'timeout' });
        expect(events.filter((e) => e.type === 'match-over')).toHaveLength(1);
    });

    it('a partida pode encerrar quando todos os humanos caem (solo)', () =>
    {
        const s = createMatch(OPEN, [
            { characterId: 'lume', name: 'Você', kind: 'human' },
            { characterId: 'nix', name: 'Bot', kind: 'bot' },
            { characterId: 'torio', name: 'Bot', kind: 'bot' },
        ], { endWhenNoHumans: true });
        s.fighters[0].x = s.fighters[0].tx = 2;
        s.fighters[0].y = s.fighters[0].ty = 2;
        addBomb(s, { x: 2, y: 2, fuseMs: 10 });
        stepFor(s, 50);
        expect(s.result).toEqual({ kind: 'humans-out', survivors: [1, 2] });
    });
});

describe('casa inicial da esfera', () =>
{
    it('quem soltou a esfera pode sair; depois de sair, a casa fica bloqueada', () =>
    {
        const s = createMatch(OPEN, P(2));
        const f = s.fighters[0]; // começa em (1,1)
        stepMatch(s, 16, [{ dir: null, bomb: true }]);
        expect(s.bombs).toHaveLength(1);
        expect(s.bombs[0].passers).toEqual([0]);

        stepFor(s, 300, [{ dir: 'down', bomb: false }]);
        expect({ x: f.x, y: f.y }).toEqual({ x: 1, y: 2 });
        expect(s.bombs[0].passers).toEqual([]);

        stepFor(s, 400, [{ dir: 'up', bomb: false }]);
        expect({ x: f.x, y: f.y }).toEqual({ x: 1, y: 2 });
    });

    it('pode voltar para a casa da esfera enquanto ainda não saiu completamente', () =>
    {
        const s = createMatch(OPEN, P(2));
        const f = s.fighters[0];
        stepMatch(s, 16, [{ dir: null, bomb: true }]);
        stepFor(s, 100, [{ dir: 'down', bomb: false }]);
        expect(f.progress).toBeGreaterThan(0);
        stepFor(s, 200, [{ dir: 'up', bomb: false }]);
        expect({ x: f.x, y: f.y }).toEqual({ x: 1, y: 1 });
    });

    it('outro lutador não entra na casa de uma esfera', () =>
    {
        const s = createMatch(OPEN, P(2));
        const f1 = s.fighters[1];
        f1.x = f1.tx = 3; f1.y = f1.ty = 2;
        addBomb(s, { x: 2, y: 2, fuseMs: 5000 });
        stepFor(s, 500, [undefined, { dir: 'left', bomb: false }]);
        expect({ x: f1.x, y: f1.y }).toEqual({ x: 3, y: 2 });
    });

    it('respeita uma esfera ativa por lutador', () =>
    {
        const s = createMatch(OPEN, P(2));
        stepMatch(s, 16, [{ dir: null, bomb: true }]);
        stepFor(s, 300, [{ dir: 'right', bomb: false }]);
        stepMatch(s, 16, [{ dir: null, bomb: true }]);
        expect(s.bombs).toHaveLength(1);
    });
});

describe('movimento', () =>
{
    it('anda uma casa a cada 1/velocidade segundos e para em parede', () =>
    {
        const s = createMatch(OPEN, P(2));
        const f = s.fighters[0];
        stepFor(s, 250 + 1, [{ dir: 'right', bomb: false }]);
        expect(f.x).toBe(2);
        stepFor(s, 2000, [{ dir: 'right', bomb: false }]);
        expect(f.x).toBe(3); // (4,1) é parede
    });
});

describe('depois do fim', () =>
{
    it('os raios continuam se dissipando para revelar a casa atingida', async () =>
    {
        const { settleAfterEnd } = await import('./match');
        const s = createMatch(OPEN, P(2));
        s.fighters[0].x = s.fighters[0].tx = 2;
        s.fighters[0].y = s.fighters[0].ty = 2;
        addBomb(s, { x: 2, y: 2, fuseMs: 10 });
        stepFor(s, 50);
        expect(s.over).toBe(true);
        expect(s.flames.size).toBeGreaterThan(0);
        settleAfterEnd(s, s.rules.flameMs + 1);
        expect(s.flames.size).toBe(0);
    });
});

describe('número de participantes', () =>
{
    it('com 2 usa cantos opostos; com 3 acrescenta um canto; com 4 usa todos', async () =>
    {
        const { spawnOrder } = await import('./match');
        expect(spawnOrder(2)).toEqual([0, 3]);
        expect(spawnOrder(3)).toEqual([0, 3, 1]);
        expect(spawnOrder(4)).toEqual([0, 1, 2, 3]);
        const s = createMatch(OPEN, P(2));
        expect(s.fighters.map((f) => key(f))).toEqual([key(OPEN.spawns[0]), key(OPEN.spawns[3])]);
    });
});
