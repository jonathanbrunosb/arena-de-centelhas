import { describe, expect, it } from 'vitest';
import { blastCells, resolveDetonations } from './blast';
import { tileAt } from './grid';
import { SUDDEN_GRACE_MS, applyItem, borderTrack, createMatch, spiralOrder, stepMatch, type MatchEvent, type MatchState, type ParticipantSpec } from './match';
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

describe('itens', () =>
{
    const BLOCKY = grid(
        '#########',
        '#1.+...2#',
        '#.......#',
        '#3.....4#',
        '#########',
    );

    it('bloco destruído revela item (chance 1) e a mesma explosão não o queima', () =>
    {
        const s = createMatch(BLOCKY, P(2), { rules: { itemChance: 1 }, seed: 7 });
        s.fighters[0].x = s.fighters[0].tx = 1;
        s.fighters[0].y = s.fighters[0].ty = 3;
        addBomb(s, { x: 2, y: 1, fuseMs: 0, range: 2 });
        const events = stepMatch(s, 16, []);
        expect(events.some((e) => e.type === 'item-dropped' && e.x === 3 && e.y === 1)).toBe(true);
        expect(s.items.has(3 + 1 * s.grid.cols)).toBe(true);
    });

    it('item já exposto queima em outra explosão', () =>
    {
        const s = createMatch(OPEN, P(2), { rules: { itemChance: 0 } });
        s.items.set(2 + 2 * s.grid.cols, { x: 2, y: 2, kind: 'range' });
        addBomb(s, { x: 3, y: 2, fuseMs: 0, range: 2 });
        const events = stepMatch(s, 16, []);
        expect(events).toContainEqual({ type: 'item-burned', x: 2, y: 2 });
        expect(s.items.size).toBe(0);
    });

    it('coletar itens aumenta alcance, esferas e velocidade até o limite', () =>
    {
        const s = createMatch(OPEN, P(2), { rules: { itemChance: 0 } });
        const f = s.fighters[0];
        const k = (x: number, y: number) => x + y * s.grid.cols;
        s.items.set(k(2, 1), { x: 2, y: 1, kind: 'range' });
        s.items.set(k(3, 1), { x: 3, y: 1, kind: 'bomb' });
        const events = stepFor(s, 600, [{ dir: 'right', bomb: false }]);
        const picked = events.filter((e) => e.type === 'item-picked').map((e) => e.type === 'item-picked' && e.kind);
        expect(picked).toEqual(['range', 'bomb']);
        expect(f.range).toBe(s.rules.range + 1);
        expect(f.maxBombs).toBe(s.rules.maxBombs + 1);

        for (let i = 0; i < 20; i++) applyItem(s, f, 'speed');
        expect(f.speed).toBe(s.rules.maxSpeed);
    });

    it('com mais esferas e alcance, a esfera solta usa os atributos do lutador', () =>
    {
        const s = createMatch(OPEN, P(2), { rules: { itemChance: 0 } });
        const f = s.fighters[0];
        f.maxBombs = 2;
        f.range = 4;
        stepMatch(s, 16, [{ dir: null, bomb: true }]);
        stepFor(s, 300, [{ dir: 'down', bomb: false }]);
        stepMatch(s, 16, [{ dir: null, bomb: true }]);
        expect(s.bombs).toHaveLength(2);
        expect(s.bombs.every((b) => b.range === 4)).toBe(true);
    });

    it('mesma semente sorteia os mesmos itens', () =>
    {
        const roll = (seed: number) =>
        {
            const g = grid(
                '#########',
                '#1+++++2#',
                '#.......#',
                '#3.....4#',
                '#########',
            );
            const s = createMatch(g, P(2), { rules: { itemChance: 0.5, range: 1 }, seed });
            for (let x = 2; x <= 6; x++) addBomb(s, { x, y: 2, fuseMs: 0, range: 1 });
            return stepMatch(s, 16, []).filter((e) => e.type === 'item-dropped');
        };
        expect(roll(42)).toEqual(roll(42));
    });
});

describe('morte súbita', () =>
{
    const rules = { matchMs: 10_000, suddenDeathMs: 6_000, suddenDeathRings: 1, itemChance: 0 };

    it('a espiral fecha o anel externo de fora para dentro, sem repetir paredes', () =>
    {
        const order = spiralOrder(OPEN, 1);
        expect(order[0]).toEqual({ x: 1, y: 1 });
        expect(order.some((c) => c.x === 4 && c.y === 1)).toBe(false); // parede
        expect(new Set(order.map(key)).size).toBe(order.length);
    });

    it('anuncia, fecha casas e derruba quem fica nelas', () =>
    {
        const s = createMatch(OPEN, P(2), { rules });
        const events = stepFor(s, 10_000, []);
        expect(events.filter((e) => e.type === 'sudden-death')).toHaveLength(1);
        const closed = events.filter((e) => e.type === 'cell-closed');
        expect(closed.length).toBeGreaterThan(0);
        const out = events.filter((e) => e.type === 'eliminated');
        expect(out.length).toBeGreaterThan(0);
        expect(out.every((e) => e.type === 'eliminated' && e.cause === 'closed')).toBe(true);
        expect(s.over).toBe(true);
    });

    it('não começa em rodadas mais curtas que a morte súbita', () =>
    {
        const s = createMatch(OPEN, P(2), { rules: { matchMs: 1000 } });
        expect(s.closeOrder).toHaveLength(0);
    });

    it('quem está a meio passo de uma casa que fecha volta para a outra ponta', () =>
    {
        const s = createMatch(OPEN, P(2), { rules });
        const f = s.fighters[0];
        // Caminhando de (1,2) para (1,1); (1,1) é a primeira casa a fechar.
        f.x = 1; f.y = 2; f.tx = 1; f.ty = 1; f.progress = 0.3; f.facing = 'up';
        s.timeLeftMs = s.rules.suddenDeathMs - SUDDEN_GRACE_MS;
        s.suddenDeath = true;
        s.nextCloseMs = 1;
        const events = stepMatch(s, 16, []);
        expect(events).toContainEqual({ type: 'cell-closed', x: 1, y: 1 });
        expect(f.alive).toBe(true);
        expect({ x: f.x, y: f.y }).toEqual({ x: 1, y: 2 });
    });

    it('elimina com autoria: o raio credita o dono da esfera', () =>
    {
        const s = createMatch(OPEN, P(2), { rules: { itemChance: 0 } });
        addBomb(s, { x: 1, y: 1, fuseMs: 0, owner: 1 });
        const events = stepMatch(s, 16, []);
        expect(events).toContainEqual({ type: 'eliminated', fighterId: 0, x: 1, y: 1, cause: 'blast', by: 1 });
    });
});

describe('pavio na morte súbita', () =>
{
    it('esfera solta durante a morte súbita tem pavio mais curto', () =>
    {
        const s = createMatch(OPEN, P(2), { rules: { matchMs: 10_000, suddenDeathMs: 6_000, suddenDeathRings: 1, itemChance: 0 } });
        stepMatch(s, 16, [{ dir: null, bomb: true }]);
        expect(s.bombs[0].fuseMs).toBeCloseTo(s.rules.fuseMs - 16, 0);
        s.bombs = [];
        s.suddenDeath = true;
        s.nextCloseMs = 10_000; // nenhuma casa fecha neste passo
        stepMatch(s, 16, [{ dir: null, bomb: true }]);
        expect(s.bombs[0].fuseMs).toBeCloseTo(s.rules.fuseMs * s.rules.suddenDeathFuse - 16, 0);
    });
});

describe('vingança dos eliminados (dupla)', () =>
{
    const ARENA = grid(
        '#########',
        '#1.....2#',
        '#.......#',
        '#.......#',
        '#3.....4#',
        '#########',
    );
    const H2B2: ParticipantSpec[] = [
        { characterId: 'lume', name: 'J1', kind: 'human' },
        { characterId: 'nix', name: 'J2', kind: 'human' },
        { characterId: 'torio', name: 'B1', kind: 'bot' },
        { characterId: 'jandaia', name: 'B2', kind: 'bot' },
    ];
    const opts = { revenge: true, rules: { itemChance: 0, suddenDeathMs: 0 } };

    it('a volta da moldura é contínua e não inclui os cantos', () =>
    {
        const t = borderTrack(ARENA);
        expect(t).toHaveLength(2 * 7 + 2 * 4);
        t.forEach((c, i) =>
        {
            const n = t[(i + 1) % t.length];
            expect(Math.abs(n.x - c.x) + Math.abs(n.y - c.y), `${key(c)}→${key(n)}`).toBeLessThanOrEqual(2);
            expect([0, 8].includes(c.x) && [0, 5].includes(c.y)).toBe(false);
        });
    });

    it('humano eliminado vira espírito na borda mais próxima; bot não; sem a opção, ninguém', () =>
    {
        const s = createMatch(ARENA, H2B2, opts);
        addBomb(s, { x: 1, y: 1, fuseMs: 0, owner: 2 });
        addBomb(s, { x: 7, y: 4, fuseMs: 0, owner: 0 });
        const events = stepMatch(s, 16, []);
        expect(events.filter((e) => e.type === 'ghost-joined')).toEqual([{ type: 'ghost-joined', fighterId: 0 }]);
        const g = s.ghosts.get(0)!;
        const c = s.track[g.k];
        expect(Math.abs(c.x - 1) + Math.abs(c.y - 1)).toBe(1);
        expect(s.ghosts.has(3)).toBe(false);

        const plain = createMatch(ARENA, H2B2, { rules: opts.rules });
        addBomb(plain, { x: 1, y: 1, fuseMs: 0, owner: 2 });
        stepMatch(plain, 16, []);
        expect(plain.ghosts.size).toBe(0);
    });

    it('espírito anda pela borda e vira nas quinas', () =>
    {
        const s = createMatch(ARENA, H2B2, opts);
        s.fighters[0].alive = false;
        const k = s.track.findIndex((c) => c.x === 6 && c.y === 0);
        s.ghosts.set(0, { fighterId: 0, k, moveMs: 0, cooldownMs: 9999 });
        stepFor(s, 140 * 1 + 10, [{ dir: 'right', bomb: false }]);
        expect(s.track[s.ghosts.get(0)!.k]).toEqual({ x: 7, y: 0 });
        stepFor(s, 140 * 2, [{ dir: 'down', bomb: false }]);
        expect(s.track[s.ghosts.get(0)!.k]).toEqual({ x: 8, y: 2 });
        stepFor(s, 140 * 1, [{ dir: 'up', bomb: false }]);
        expect(s.track[s.ghosts.get(0)!.k]).toEqual({ x: 8, y: 1 });
    });

    it('arremessa para dentro só depois da espera, respeita o intervalo e credita a derrubada como vingança', () =>
    {
        const s = createMatch(ARENA, H2B2, opts);
        s.fighters[0].alive = false;
        const k = s.track.findIndex((c) => c.x === 4 && c.y === 0);
        s.ghosts.set(0, { fighterId: 0, k, moveMs: 0, cooldownMs: s.rules.revengeFirstMs });
        // Ainda esperando: não arremessa.
        expect(stepMatch(s, 16, [{ dir: null, bomb: true }]).some((e) => e.type === 'revenge-throw')).toBe(false);
        s.ghosts.get(0)!.cooldownMs = 0;
        const ev = stepMatch(s, 16, [{ dir: null, bomb: true }]);
        expect(ev).toContainEqual({ type: 'revenge-throw', fighterId: 0, bombId: expect.any(Number), fromX: 4, fromY: 0, x: 4, y: 3 });
        expect(s.bombs[0]).toMatchObject({ x: 4, y: 3, owner: 0, thrown: true, range: s.rules.range });
        expect(stepMatch(s, 16, [{ dir: null, bomb: true }]).some((e) => e.type === 'revenge-throw')).toBe(false);

        // Um bot parado na linha do raio cai, e a derrubada é do espírito.
        const bot = s.fighters[2];
        bot.x = bot.tx = 4; bot.y = bot.ty = 1;
        const all = stepFor(s, s.rules.fuseMs + 50, []);
        expect(all).toContainEqual(expect.objectContaining({ type: 'eliminated', fighterId: 2, by: 0, revenge: true }));
    });

    it('sem casa livre na linha, não arremessa (e não gasta a vez)', () =>
    {
        const s = createMatch(ARENA, H2B2, opts);
        s.fighters[0].alive = false;
        const k = s.track.findIndex((c) => c.x === 4 && c.y === 0);
        s.ghosts.set(0, { fighterId: 0, k, moveMs: 0, cooldownMs: 0 });
        for (let y = 1; y <= 3; y++) addBomb(s, { x: 4, y, fuseMs: 99_999 });
        expect(stepMatch(s, 16, [{ dir: null, bomb: true }]).some((e) => e.type === 'revenge-throw')).toBe(false);
        expect(s.ghosts.get(0)!.cooldownMs).toBeLessThanOrEqual(0);
    });
});

describe('atribuição em reação em cadeia', () =>
{
    it('a queda registra o tamanho da cadeia e os donos de todas as esferas', () =>
    {
        const s = createMatch(OPEN, P(3));
        const [f0, f1, f2] = s.fighters;
        f0.x = f0.tx = 2; f0.y = f0.ty = 2;
        f1.x = f1.tx = 7; f1.y = f1.ty = 1;
        f2.x = f2.tx = 7; f2.y = f2.ty = 3;
        addBomb(s, { x: 3, y: 2, fuseMs: 10, owner: 0 });
        addBomb(s, { x: 5, y: 2, fuseMs: 1500, owner: 1 });
        const events = stepFor(s, 50);
        const out = events.find((e) => e.type === 'eliminated' && e.fighterId === 0);
        expect(out && out.type === 'eliminated' ? out.chain : null).toBe(2);
        expect(out && out.type === 'eliminated' ? [...(out.chainOwners ?? [])].sort() : null).toEqual([0, 1]);
    });

    it('sem cadeia, o evento não traz cadeia', () =>
    {
        const s = createMatch(OPEN, P(2));
        s.fighters[0].x = s.fighters[0].tx = 2;
        s.fighters[0].y = s.fighters[0].ty = 2;
        addBomb(s, { x: 2, y: 2, fuseMs: 10, owner: 0 });
        const out = stepFor(s, 50).find((e) => e.type === 'eliminated');
        expect(out && out.type === 'eliminated' ? out.chain : 'x').toBeUndefined();
    });
});
