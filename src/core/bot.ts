import { blastCells, type BombLike } from './blast';
import { idx, inBounds, isWalkable, tileAt } from './grid';
import { activeBombs, bombAt, closingTimes, currentFuseMs, isMoving, occupiedCell, type Fighter, type MatchState } from './match';
import { createRng, type Rng } from './rng';
import { DIRS, DIR_VEC, NO_INPUT, dirBetween, sameCell, type Cell, type FighterInput } from './types';

/**
 * Bot local, sem IA externa. Três prioridades, nesta ordem:
 *   1. sair de uma zona de explosão prevista;
 *   2. soltar a esfera só quando houver rota de fuga antes da detonação;
 *   3. procurar uma posição de ataque (blocos ou adversários no alcance).
 * Usa busca em largura na grade e decide em intervalos curtos. A dificuldade vem
 * do tempo de reação, da margem de segurança e da preferência por atacar.
 */

export type Difficulty = 'calmo' | 'atento' | 'afiado';

export interface DifficultyProfile {
    label: string;
    reactionMs: number;
    safetyMarginMs: number;
    aggression: number;
}

export const DIFFICULTIES: Readonly<Record<Difficulty, DifficultyProfile>> = {
    calmo: { label: 'Calmos', reactionMs: 450, safetyMarginMs: 220, aggression: 0.5 },
    atento: { label: 'Atentos', reactionMs: 280, safetyMarginMs: 160, aggression: 1 },
    afiado: { label: 'Afiados', reactionMs: 160, safetyMarginMs: 110, aggression: 1.8 },
};

export interface BotBrain {
    fighterId: number;
    profile: DifficultyProfile;
    cooldownMs: number;
    plan: Cell[];
    bombAt: Cell | null;
    rng: Rng;
}

export function createBrain (fighterId: number, difficulty: Difficulty, seed: number): BotBrain
{
    const rng = createRng(seed);
    const profile = DIFFICULTIES[difficulty];
    return { fighterId, profile, cooldownMs: profile.reactionMs * (0.5 + rng()), plan: [], bombAt: null, rng };
}

// ---------------------------------------------------------------------------
// Mapa de perigo

export interface DangerMap {
    /** Instante (ms a partir de agora) em que a casa passa a ter raio; Infinity = segura. */
    start: Float64Array;
    /** Instante em que o último raio previsto na casa termina. */
    end: Float64Array;
}

interface TimedBomb extends BombLike { fuseMs: number }

/** Com quanta antecedência o bot passa a evitar casas que a morte súbita vai fechar. */
const CLOSING_HORIZON_MS = 6000;

const msPerTileOf = (f: Fighter) => 1000 / f.speed;

export function dangerMap (s: MatchState, extra: TimedBomb[] = []): DangerMap
{
    const g = s.grid;
    const n = g.cols * g.rows;
    const start = new Float64Array(n).fill(Infinity);
    const end = new Float64Array(n).fill(-Infinity);

    const bombs: TimedBomb[] = [...s.bombs, ...extra];
    const eff = bombs.map((b) => Math.max(0, b.fuseMs));
    const blasts = bombs.map((b) => blastCells(g, b).cells);
    const bombIndex = new Map<number, number>();
    bombs.forEach((b, i) => bombIndex.set(idx(g, b.x, b.y), i));

    // Reação em cadeia: uma esfera atingida detona junto com a primeira.
    let changed = true;
    while (changed)
    {
        changed = false;
        blasts.forEach((cells, i) =>
        {
            for (const c of cells)
            {
                const j = bombIndex.get(idx(g, c.x, c.y));
                if (j !== undefined && eff[j] > eff[i])
                {
                    eff[j] = eff[i];
                    changed = true;
                }
            }
        });
    }

    blasts.forEach((cells, i) =>
    {
        for (const c of cells)
        {
            const k = idx(g, c.x, c.y);
            start[k] = Math.min(start[k], eff[i]);
            end[k] = Math.max(end[k], eff[i] + s.rules.flameMs);
        }
    });
    for (const [k, fl] of s.flames)
    {
        start[k] = 0;
        end[k] = Math.max(end[k], fl.ms);
    }
    // Morte súbita: casas que vão virar parede em breve nunca mais são seguras.
    for (const [k, t] of closingTimes(s, CLOSING_HORIZON_MS))
    {
        start[k] = Math.min(start[k], t);
        end[k] = Infinity;
    }
    return { start, end };
}

// ---------------------------------------------------------------------------
// Busca em largura com tempo de chegada

interface Reach {
    origin: Cell;
    dist: Int32Array;
    prev: Int32Array;
    order: number[];
}

function originOf (f: Fighter, _s: MatchState): { cell: Cell; t0: number }
{
    if (isMoving(f)) return { cell: { x: f.tx, y: f.ty }, t0: (1 - f.progress) * msPerTileOf(f) };
    return { cell: { x: f.x, y: f.y }, t0: 0 };
}

function explore (s: MatchState, f: Fighter, danger: DangerMap, marginMs: number, maxDepth = 14): Reach
{
    const g = s.grid;
    const n = g.cols * g.rows;
    const dist = new Int32Array(n).fill(-1);
    const prev = new Int32Array(n).fill(-1);
    const { cell: origin, t0 } = originOf(f, s);
    const mpt = msPerTileOf(f);
    const k0 = idx(g, origin.x, origin.y);
    dist[k0] = 0;
    const order = [k0];
    const queue = [k0];

    while (queue.length > 0)
    {
        const k = queue.shift()!;
        const d = dist[k];
        if (d >= maxDepth) continue;
        const x = k % g.cols;
        const y = (k - x) / g.cols;
        for (const dir of DIRS)
        {
            const v = DIR_VEC[dir];
            const nx = x + v.x;
            const ny = y + v.y;
            if (!inBounds(g, nx, ny) || !isWalkable(tileAt(g, nx, ny))) continue;
            const nk = idx(g, nx, ny);
            if (dist[nk] !== -1) continue;
            if (bombAt(s, nx, ny)) continue;
            const t = t0 + (d + 1) * mpt;
            const enter = t - mpt * 0.6;
            const leave = t + mpt * 0.6;
            if (leave >= danger.start[nk] - marginMs && enter <= danger.end[nk] + marginMs) continue;
            dist[nk] = d + 1;
            prev[nk] = k;
            order.push(nk);
            queue.push(nk);
        }
    }
    return { origin, dist, prev, order };
}

function pathTo (s: MatchState, r: Reach, k: number): Cell[]
{
    const path: Cell[] = [];
    let cur = k;
    const k0 = idx(s.grid, r.origin.x, r.origin.y);
    while (cur !== -1 && cur !== k0)
    {
        const x = cur % s.grid.cols;
        path.push({ x, y: (cur - x) / s.grid.cols });
        cur = r.prev[cur];
    }
    return path.reverse();
}

function isSafe (d: DangerMap, k: number): boolean
{
    return d.start[k] === Infinity;
}

/**
 * Casa segura mais próxima. Com `rng`, sorteia entre as empatadas na menor
 * distância: dois bots na mesma casa deixam de fugir sempre pelo mesmo caminho
 * (e de terminar a rodada colados, sem conseguir se atingir).
 */
function nearestSafe (r: Reach, d: DangerMap, rng?: Rng): number | undefined
{
    const first = r.order.find((k) => isSafe(d, k));
    if (first === undefined || !rng) return first;
    const best = r.dist[first];
    const tied = r.order.filter((k) => r.dist[k] === best && isSafe(d, k));
    return tied[Math.floor(rng() * tied.length)];
}

// ---------------------------------------------------------------------------
// Avaliação de posições de ataque

function enemiesOf (s: MatchState, me: Fighter): Fighter[]
{
    return s.fighters.filter((o) => o.alive && o.id !== me.id);
}

/** Atração de uma casa com item (comparável a ~2 blocos no raio). */
const ITEM_VALUE = 2.5;

/** Quanto vale soltar a esfera em `c`: blocos no raio e adversários atingíveis. */
export function attackValue (s: MatchState, me: Fighter, c: Cell, aggression: number): number
{
    const { cells, blocks } = blastCells(s.grid, { id: -1, x: c.x, y: c.y, range: me.range });
    let value = blocks.length;
    for (const e of enemiesOf(s, me))
    {
        const ec = occupiedCell(e);
        if (cells.some((bc) => sameCell(bc, ec))) value += 3 * aggression;
    }
    return value;
}

// ---------------------------------------------------------------------------
// Decisão

export function botThink (s: MatchState, brain: BotBrain): void
{
    const me = s.fighters[brain.fighterId];
    brain.bombAt = null;
    brain.plan = [];
    if (!me || !me.alive || s.over) return;

    const margin = brain.profile.safetyMarginMs;
    const aggression = brain.profile.aggression;
    const danger = dangerMap(s);
    const reach = explore(s, me, danger, margin);
    const k0 = idx(s.grid, reach.origin.x, reach.origin.y);

    // 1. Fugir de zona de explosão prevista.
    if (!isSafe(danger, k0))
    {
        const target = nearestSafe(reach, danger, brain.rng);
        if (target !== undefined)
        {
            brain.plan = pathTo(s, reach, target);
            return;
        }
        // Sem casa totalmente segura: vai para a que fica perigosa mais tarde.
        let best = k0;
        for (const k of reach.order) if (danger.start[k] > danger.start[best]) best = k;
        brain.plan = pathTo(s, reach, best);
        return;
    }

    // 2. Soltar a esfera só com rota de fuga garantida.
    if (activeBombs(s, me.id) < me.maxBombs && attackValue(s, me, reach.origin, aggression) > 0)
    {
        const escape = findEscapeAfterBomb(s, me, margin, brain.rng);
        if (escape)
        {
            brain.bombAt = { ...reach.origin };
            brain.plan = escape;
            return;
        }
    }

    // 3. Ir para uma posição de ataque segura.
    const mine = activeBombs(s, me.id) >= me.maxBombs;
    let bestK = -1;
    let bestScore = 0;
    for (const k of reach.order)
    {
        if (!isSafe(danger, k)) continue;
        const x = k % s.grid.cols;
        const c = { x, y: (k - x) / s.grid.cols };
        const v = (mine ? 0 : attackValue(s, me, c, aggression)) + (s.items.has(k) ? ITEM_VALUE : 0);
        if (v <= 0) continue;
        const score = v / (reach.dist[k] + 1.5) + brain.rng() * 0.05;
        if (score > bestScore)
        {
            bestScore = score;
            bestK = k;
        }
    }
    if (bestK !== -1 && bestK !== k0)
    {
        brain.plan = pathTo(s, reach, bestK);
        return;
    }

    // Sem alvo: aproxima-se do adversário mais próximo ou passeia por casas seguras.
    if (!mine)
    {
        const enemies = enemiesOf(s, me).map(occupiedCell);
        let nearK = -1;
        let nearD = Infinity;
        for (const k of reach.order)
        {
            if (!isSafe(danger, k)) continue;
            const x = k % s.grid.cols;
            const y = (k - x) / s.grid.cols;
            for (const e of enemies)
            {
                const d = Math.abs(e.x - x) + Math.abs(e.y - y);
                if (d < nearD)
                {
                    nearD = d;
                    nearK = k;
                }
            }
        }
        if (nearK !== -1 && nearK !== k0)
        {
            brain.plan = pathTo(s, reach, nearK).slice(0, 3);
            return;
        }
    }

    const nearby = reach.order.filter((k) => k !== k0 && isSafe(danger, k) && reach.dist[k] <= 3);
    if (nearby.length > 0 && brain.rng() < 0.5)
    {
        brain.plan = pathTo(s, reach, nearby[Math.floor(brain.rng() * nearby.length)]);
    }
}

/**
 * Rota até a casa segura mais próxima para quem está dentro do alcance de alguma
 * esfera agora (dica de fuga para humanos). Usa a mesma conta de perigo dos bots.
 * Devolve null se a casa atual já é segura ou se não há fuga possível.
 */
export function escapeHint (s: MatchState, f: Fighter): Cell[] | null
{
    if (!f.alive || s.over || s.bombs.length === 0) return null;
    const danger = dangerMap(s);
    const reach = explore(s, f, danger, 0);
    const k0 = idx(s.grid, reach.origin.x, reach.origin.y);
    if (isSafe(danger, k0)) return null;
    const target = safestRefuge(s, f, reach, danger);
    return target === undefined || target === k0 ? null : pathTo(s, reach, target);
}

/**
 * Melhor casa segura para um humano fugir: perto, mas longe dos adversários (que
 * podem soltar uma esfera nova ali) e com saídas (não um beco). Custo = distância
 * + penalidade por adversário a até 2 casas + penalidade por beco.
 */
function safestRefuge (s: MatchState, f: Fighter, reach: Reach, danger: DangerMap): number | undefined
{
    const g = s.grid;
    const foes = s.fighters.filter((o) => o.alive && o.id !== f.id).map(occupiedCell);
    let best: number | undefined;
    let bestCost = Infinity;
    for (const k of reach.order)
    {
        if (!isSafe(danger, k)) continue;
        const d = reach.dist[k];
        if (d > 8) break; // reach.order é por distância: além disso não compensa
        const x = k % g.cols;
        const y = (k - x) / g.cols;
        let cost = d;
        for (const e of foes)
        {
            const m = Math.abs(e.x - x) + Math.abs(e.y - y);
            if (m <= 2) cost += (3 - m) * 2.5;
        }
        let exits = 0;
        for (const dir of DIRS)
        {
            const v = DIR_VEC[dir];
            const nx = x + v.x;
            const ny = y + v.y;
            if (inBounds(g, nx, ny) && isWalkable(tileAt(g, nx, ny)) && !bombAt(s, nx, ny)) exits++;
        }
        if (exits <= 1) cost += 2;
        if (cost < bestCost) { bestCost = cost; best = k; }
    }
    return best;
}

/** Rota até uma casa segura supondo uma esfera solta agora na casa atual. */
export function findEscapeAfterBomb (s: MatchState, me: Fighter, marginMs: number, rng?: Rng): Cell[] | null
{
    const { cell, t0 } = originOf(me, s);
    if (bombAt(s, cell.x, cell.y)) return null;
    const hypothetical: TimedBomb = { id: -1, x: cell.x, y: cell.y, range: me.range, fuseMs: currentFuseMs(s) + t0 };
    const danger = dangerMap(s, [hypothetical]);
    const reach = explore(s, me, danger, marginMs);
    const target = nearestSafe(reach, danger, rng);
    return target === undefined ? null : pathTo(s, reach, target);
}

/** Converte o plano atual em comando, com as mesmas regras de movimento dos humanos. */
export function botInput (s: MatchState, brain: BotBrain, dtMs: number): FighterInput
{
    const me = s.fighters[brain.fighterId];
    if (!me || !me.alive || s.over) return NO_INPUT;

    brain.cooldownMs -= dtMs;
    if (brain.cooldownMs <= 0)
    {
        botThink(s, brain);
        brain.cooldownMs = brain.profile.reactionMs * (0.8 + 0.4 * brain.rng());
    }

    if (isMoving(me))
    {
        // Só interfere no meio do passo para voltar atrás.
        const next = brain.plan[0];
        if (next && next.x === me.x && next.y === me.y)
        {
            return { dir: dirBetween({ x: me.tx, y: me.ty }, next), bomb: false };
        }
        return NO_INPUT;
    }

    let bomb = false;
    if (brain.bombAt && sameCell(brain.bombAt, me))
    {
        bomb = true;
        brain.bombAt = null;
    }
    while (brain.plan.length > 0 && sameCell(brain.plan[0], me)) brain.plan.shift();
    const next = brain.plan[0];
    if (!next) return { dir: null, bomb };
    const dir = dirBetween(me, next);
    if (!dir) brain.plan = [];
    return { dir, bomb };
}
