import { resolveDetonations, type BlastAxis, type BlastCell } from './blast';
import { cloneGrid, idx, inBounds, isWalkable, setTile, tileAt, type ArenaGrid } from './grid';
import { createRng, type Rng } from './rng';
import { RULES, type Rules } from './rules';
import { DIR_VEC, OPPOSITE, sameCell, type Cell, type Dir, type FighterInput } from './types';

export type ControllerKind = 'human' | 'bot';

export interface Fighter {
    id: number;
    /** Posição na partida (0..3): define cor, símbolo e ponto de início. */
    slot: number;
    characterId: string;
    name: string;
    kind: ControllerKind;
    alive: boolean;
    /** Casa de origem do deslocamento atual (ou a casa onde está parado). */
    x: number;
    y: number;
    /** Casa de destino (igual à origem quando parado). */
    tx: number;
    ty: number;
    /** Progresso entre origem e destino, de 0 a 1. */
    progress: number;
    facing: Dir;
    /** Casa em que foi atingido, para destacar na arena. */
    hitCell: Cell | null;
    eliminatedAtMs: number | null;
    /** Atributos que crescem com itens (começam iguais para todos). */
    range: number;
    maxBombs: number;
    /** Casas por segundo. */
    speed: number;
    /** Itens coletados na rodada. */
    items: number;
}

/** Itens revelados por blocos: +1 alcance, +1 esfera simultânea, + velocidade. */
export type ItemKind = 'range' | 'bomb' | 'speed';

export interface Item extends Cell { kind: ItemKind }

/** Fim da eliminação: raio da esfera ou arena se fechando (morte súbita). */
export type HitCause = 'blast' | 'closed';

export interface Bomb extends Cell {
    id: number;
    owner: number;
    range: number;
    fuseMs: number;
    /** Lutadores que estavam na casa quando a esfera foi solta e ainda não saíram. */
    passers: number[];
}

export interface Flame extends Cell { ms: number; axis: BlastAxis; tip: boolean; /** Dono da esfera que causou o raio. */ owner: number | null }

export type MatchResult =
    | { kind: 'win'; winnerId: number }
    | { kind: 'draw'; reason: 'all-out' | 'timeout' }
    | { kind: 'humans-out'; survivors: number[] };

export type MatchEvent =
    | { type: 'bomb-placed'; bombId: number; owner: number; x: number; y: number }
    | { type: 'explosion'; bombIds: number[]; cells: BlastCell[] }
    | { type: 'block-destroyed'; x: number; y: number }
    | { type: 'item-dropped'; x: number; y: number; kind: ItemKind }
    | { type: 'item-picked'; fighterId: number; x: number; y: number; kind: ItemKind }
    | { type: 'item-burned'; x: number; y: number }
    | { type: 'sudden-death' }
    | { type: 'cell-closed'; x: number; y: number }
    | { type: 'eliminated'; fighterId: number; x: number; y: number; cause: HitCause; by: number | null }
    | { type: 'match-over'; result: MatchResult };

export interface ParticipantSpec {
    characterId: string;
    name: string;
    kind: ControllerKind;
}

export interface MatchOptions {
    rules?: Partial<Rules>;
    /** Encerra quando todos os humanos caírem (útil no solo para ir direto à revanche). */
    endWhenNoHumans?: boolean;
    /** Semente do sorteio de itens (mesma semente = mesma partida). */
    seed?: number;
}

export interface MatchState {
    rules: Rules;
    grid: ArenaGrid;
    fighters: Fighter[];
    bombs: Bomb[];
    flames: Map<number, Flame>;
    elapsedMs: number;
    timeLeftMs: number;
    nextBombId: number;
    over: boolean;
    result: MatchResult | null;
    endWhenNoHumans: boolean;
    items: Map<number, Item>;
    rng: Rng;
    /** Morte súbita: casas a fechar, em ordem; quantas já fecharam; intervalo entre elas. */
    closeOrder: Cell[];
    closed: number;
    closeEveryMs: number;
    /** Tempo até a próxima casa fechar (só conta depois que a morte súbita começa). */
    nextCloseMs: number;
    suddenDeath: boolean;
}

/**
 * Quais inícios usar conforme o número de participantes: com 2, cantos opostos;
 * com 3, dois cantos opostos e mais um. Mantém distância justa entre todos.
 */
export function spawnOrder (count: number): number[]
{
    if (count === 2) return [0, 3];
    if (count === 3) return [0, 3, 1];
    return [0, 1, 2, 3];
}

export function createMatch (grid: ArenaGrid, participants: ParticipantSpec[], options: MatchOptions = {}): MatchState
{
    if (participants.length < 2 || participants.length > grid.spawns.length)
    {
        throw new Error('Uma partida precisa de 2 a 4 participantes');
    }
    const rules: Rules = { ...RULES, ...options.rules };

    const fighters: Fighter[] = participants.map((p, i) =>
    {
        const s = grid.spawns[spawnOrder(participants.length)[i]];
        return {
            id: i,
            slot: i,
            characterId: p.characterId,
            name: p.name,
            kind: p.kind,
            alive: true,
            x: s.x, y: s.y, tx: s.x, ty: s.y,
            progress: 0,
            facing: 'down',
            hitCell: null,
            eliminatedAtMs: null,
            range: rules.range,
            maxBombs: rules.maxBombs,
            speed: rules.tilesPerSecond,
            items: 0,
        };
    });

    const closeOrder = suddenDeathActive(rules) ? spiralOrder(grid, rules.suddenDeathRings) : [];
    // Fecha tudo antes do fim: os últimos segundos são um duelo no centro.
    const closeEveryMs = closeOrder.length > 0 ? (rules.suddenDeathMs * SUDDEN_CLOSE_FRACTION - SUDDEN_GRACE_MS) / closeOrder.length : Infinity;

    return {
        rules,
        grid: cloneGrid(grid),
        fighters,
        bombs: [],
        flames: new Map(),
        elapsedMs: 0,
        timeLeftMs: rules.matchMs,
        nextBombId: 1,
        over: false,
        result: null,
        endWhenNoHumans: !!options.endWhenNoHumans,
        items: new Map(),
        rng: createRng(options.seed ?? 1),
        closeOrder,
        closed: 0,
        closeEveryMs,
        nextCloseMs: 0,
        suddenDeath: false,
    };
}

/** Na morte súbita o pavio encurta: fugir fica mais difícil e o duelo se resolve. */
export function currentFuseMs (s: MatchState): number
{
    return s.suddenDeath ? s.rules.fuseMs * s.rules.suddenDeathFuse : s.rules.fuseMs;
}

/** Aviso entre o anúncio da morte súbita e a primeira casa fechando. */
export const SUDDEN_GRACE_MS = 1500;
/** Fração da morte súbita gasta fechando a arena (o resto é o duelo final no centro). */
export const SUDDEN_CLOSE_FRACTION = 0.6;

export function suddenDeathActive (rules: Rules): boolean
{
    return rules.suddenDeathMs > 0 && rules.suddenDeathMs < rules.matchMs && rules.suddenDeathRings > 0;
}

/**
 * Casas que a morte súbita fecha, anel por anel, de fora para dentro, em
 * sentido horário a partir do canto superior esquerdo. Paredes ficam de fora.
 */
export function spiralOrder (g: ArenaGrid, rings: number): Cell[]
{
    const out: Cell[] = [];
    for (let r = 1; r <= rings; r++)
    {
        const x0 = r;
        const y0 = r;
        const x1 = g.cols - 1 - r;
        const y1 = g.rows - 1 - r;
        if (x0 > x1 || y0 > y1) break;
        const ring: Cell[] = [];
        for (let x = x0; x <= x1; x++) ring.push({ x, y: y0 });
        for (let y = y0 + 1; y <= y1; y++) ring.push({ x: x1, y });
        if (y1 > y0) for (let x = x1 - 1; x >= x0; x--) ring.push({ x, y: y1 });
        if (x1 > x0) for (let y = y1 - 1; y > y0; y--) ring.push({ x: x0, y });
        for (const c of ring) if (tileAt(g, c.x, c.y) !== 'wall') out.push(c);
    }
    return out;
}

/** Instante (ms a partir de agora) em que a casa `k` fecha; Infinity se não fecha. */
export function closingTimes (s: MatchState, horizonMs: number): Map<number, number>
{
    const out = new Map<number, number>();
    if (s.closeOrder.length === 0) return out;
    const startIn = s.suddenDeath ? s.nextCloseMs : Math.max(0, s.timeLeftMs - s.rules.suddenDeathMs) + SUDDEN_GRACE_MS;
    for (let i = s.closed; i < s.closeOrder.length; i++)
    {
        const t = startIn + (i - s.closed) * s.closeEveryMs;
        if (t > horizonMs) break;
        const c = s.closeOrder[i];
        out.set(idx(s.grid, c.x, c.y), t);
    }
    return out;
}

// ---------------------------------------------------------------------------
// Consultas

export function isMoving (f: Fighter): boolean
{
    return f.x !== f.tx || f.y !== f.ty;
}

/** Casa que conta para colisão, esfera e dano: a mais próxima do corpo. */
export function occupiedCell (f: Fighter): Cell
{
    return f.progress < 0.5 ? { x: f.x, y: f.y } : { x: f.tx, y: f.ty };
}

export function bombAt (s: MatchState, x: number, y: number): Bomb | undefined
{
    return s.bombs.find((b) => b.x === x && b.y === y);
}

export function activeBombs (s: MatchState, ownerId: number): number
{
    let n = 0;
    for (const b of s.bombs) if (b.owner === ownerId) n++;
    return n;
}

export function canEnter (s: MatchState, f: Fighter, x: number, y: number): boolean
{
    if (!inBounds(s.grid, x, y) || !isWalkable(tileAt(s.grid, x, y))) return false;
    const b = bombAt(s, x, y);
    return !b || b.passers.includes(f.id);
}

function touches (f: Fighter, c: Cell): boolean
{
    return (f.x === c.x && f.y === c.y) || (f.tx === c.x && f.ty === c.y);
}

// ---------------------------------------------------------------------------
// Ações

export function tryPlaceBomb (s: MatchState, f: Fighter, events: MatchEvent[]): boolean
{
    if (!f.alive || s.over) return false;
    if (activeBombs(s, f.id) >= f.maxBombs) return false;
    const c = occupiedCell(f);
    if (bombAt(s, c.x, c.y)) return false;
    if (!isWalkable(tileAt(s.grid, c.x, c.y))) return false;

    const bomb: Bomb = {
        id: s.nextBombId++,
        owner: f.id,
        x: c.x,
        y: c.y,
        range: f.range,
        fuseMs: currentFuseMs(s),
        passers: s.fighters.filter((o) => o.alive && touches(o, c)).map((o) => o.id),
    };
    s.bombs.push(bomb);
    events.push({ type: 'bomb-placed', bombId: bomb.id, owner: f.id, x: c.x, y: c.y });
    return true;
}

function isPerpendicular (a: Dir, b: Dir): boolean
{
    return a !== b && OPPOSITE[a] !== b;
}

function moveDir (f: Fighter): Dir | null
{
    if (f.tx > f.x) return 'right';
    if (f.tx < f.x) return 'left';
    if (f.ty > f.y) return 'down';
    if (f.ty < f.y) return 'up';
    return null;
}

/** Deslocamento casa a casa com velocidade fixa, inversão imediata e auxílio de curva. */
export function moveFighter (s: MatchState, f: Fighter, dir: Dir | null, dtMs: number): void
{
    if (!f.alive) return;
    let budget = (f.speed * dtMs) / 1000;

    const current = moveDir(f);
    if (current && dir)
    {
        if (dir === OPPOSITE[current])
        {
            // Inversão: troca origem e destino mantendo a posição visual.
            [f.x, f.tx] = [f.tx, f.x];
            [f.y, f.ty] = [f.ty, f.y];
            f.progress = 1 - f.progress;
            f.facing = dir;
        }
        else if (isPerpendicular(dir, current) && f.progress <= s.rules.cornerAssist)
        {
            const v = DIR_VEC[dir];
            if (canEnter(s, f, f.x + v.x, f.y + v.y))
            {
                // Desiste do passo recém-iniciado e vira na casa de origem.
                f.tx = f.x;
                f.ty = f.y;
                f.progress = 0;
            }
        }
    }

    let guard = 8;
    while (budget > 1e-9 && guard-- > 0)
    {
        if (!isMoving(f))
        {
            if (!dir) break;
            f.facing = dir;
            const v = DIR_VEC[dir];
            if (!canEnter(s, f, f.x + v.x, f.y + v.y)) break;
            f.tx = f.x + v.x;
            f.ty = f.y + v.y;
            f.progress = 0;
        }
        const step = Math.min(budget, 1 - f.progress);
        f.progress += step;
        budget -= step;
        if (f.progress >= 1 - 1e-9)
        {
            f.x = f.tx;
            f.y = f.ty;
            f.progress = 0;
        }
    }
}

// ---------------------------------------------------------------------------
// Passo da simulação

/**
 * Avança a partida em `dtMs`. `inputs[i]` é o comando do lutador de id `i`.
 * Ordem: soltar esferas → mover → liberar casas de saída → raios →
 * pavios e reações em cadeia → blocos → dano simultâneo → vencedor.
 */
export function stepMatch (s: MatchState, dtMs: number, inputs: readonly (FighterInput | undefined)[]): MatchEvent[]
{
    const events: MatchEvent[] = [];
    if (s.over) return events;

    s.elapsedMs += dtMs;
    s.timeLeftMs = Math.max(0, s.timeLeftMs - dtMs);

    for (const f of s.fighters)
    {
        if (f.alive && inputs[f.id]?.bomb) tryPlaceBomb(s, f, events);
    }

    for (const f of s.fighters)
    {
        moveFighter(s, f, inputs[f.id]?.dir ?? null, dtMs);
    }

    // Itens: quem chega na casa leva.
    if (s.items.size > 0)
    {
        for (const f of s.fighters)
        {
            if (!f.alive) continue;
            const c = occupiedCell(f);
            const k = idx(s.grid, c.x, c.y);
            const item = s.items.get(k);
            if (!item) continue;
            s.items.delete(k);
            applyItem(s, f, item.kind);
            events.push({ type: 'item-picked', fighterId: f.id, x: c.x, y: c.y, kind: item.kind });
        }
    }

    // Quem saiu da casa da esfera não pode mais voltar para ela.
    for (const b of s.bombs)
    {
        if (b.passers.length === 0) continue;
        b.passers = b.passers.filter((id) =>
        {
            const f = s.fighters[id];
            return f.alive && touches(f, b);
        });
    }

    // Raios em andamento.
    for (const [k, fl] of s.flames)
    {
        fl.ms -= dtMs;
        if (fl.ms <= 0) s.flames.delete(k);
    }

    // Pavios.
    const triggered: Bomb[] = [];
    for (const b of s.bombs)
    {
        b.fuseMs -= dtMs;
        if (b.fuseMs <= 0) triggered.push(b);
    }
    // Esfera parada sobre um raio ainda ativo também detona.
    for (const b of s.bombs)
    {
        if (b.fuseMs > 0 && s.flames.has(idx(s.grid, b.x, b.y))) triggered.push(b);
    }

    if (triggered.length > 0)
    {
        const res = resolveDetonations(s.grid, s.bombs, triggered);
        const gone = new Set(res.detonated.map((b) => b.id));
        s.bombs = s.bombs.filter((b) => !gone.has(b.id));

        const ownerOf = new Map(res.detonated.map((b) => [b.id, b.owner]));
        for (const c of res.cells)
        {
            const k = idx(s.grid, c.x, c.y);
            const prev = s.flames.get(k);
            const axis: BlastAxis = prev && prev.axis !== c.axis ? 'center' : c.axis;
            const owner = c.bombId !== undefined ? ownerOf.get(c.bombId) ?? null : null;
            s.flames.set(k, { x: c.x, y: c.y, ms: s.rules.flameMs, axis, tip: c.tip && (!prev || prev.tip), owner });
        }
        events.push({ type: 'explosion', bombIds: res.detonated.map((b) => b.id), cells: res.cells });

        // Itens já expostos queimam; os revelados por esta explosão ficam.
        for (const c of res.cells)
        {
            const k = idx(s.grid, c.x, c.y);
            if (s.items.delete(k)) events.push({ type: 'item-burned', x: c.x, y: c.y });
        }

        for (const b of res.blocks)
        {
            setTile(s.grid, b.x, b.y, 'floor');
            events.push({ type: 'block-destroyed', x: b.x, y: b.y });
            const kind = rollItem(s);
            if (kind)
            {
                s.items.set(idx(s.grid, b.x, b.y), { x: b.x, y: b.y, kind });
                events.push({ type: 'item-dropped', x: b.x, y: b.y, kind });
            }
        }
    }

    // Morte súbita: a arena se fecha em espiral.
    if (s.closeOrder.length > 0)
    {
        if (!s.suddenDeath && s.timeLeftMs <= s.rules.suddenDeathMs)
        {
            s.suddenDeath = true;
            s.nextCloseMs = SUDDEN_GRACE_MS;
            events.push({ type: 'sudden-death' });
        }
        if (s.suddenDeath)
        {
            s.nextCloseMs -= dtMs;
            while (s.nextCloseMs <= 0 && s.closed < s.closeOrder.length)
            {
                closeCell(s, s.closeOrder[s.closed++], events);
                s.nextCloseMs += s.closeEveryMs;
            }
        }
    }

    // Dano simultâneo: todos os atingidos neste passo caem juntos.
    const hit: Fighter[] = [];
    for (const f of s.fighters)
    {
        if (!f.alive) continue;
        const c = occupiedCell(f);
        if (s.flames.has(idx(s.grid, c.x, c.y))) hit.push(f);
    }
    for (const f of hit)
    {
        const c = occupiedCell(f);
        eliminate(s, f, c, 'blast', s.flames.get(idx(s.grid, c.x, c.y))?.owner ?? null, events);
    }

    const result = decideResult(s);
    if (result)
    {
        s.over = true;
        s.result = result;
        events.push({ type: 'match-over', result });
    }

    return events;
}

function eliminate (s: MatchState, f: Fighter, c: Cell, cause: HitCause, by: number | null, events: MatchEvent[]): void
{
    f.alive = false;
    f.hitCell = { x: c.x, y: c.y };
    f.eliminatedAtMs = s.elapsedMs;
    f.x = f.tx = c.x;
    f.y = f.ty = c.y;
    f.progress = 0;
    events.push({ type: 'eliminated', fighterId: f.id, x: c.x, y: c.y, cause, by });
}

const ITEM_WEIGHTS: readonly [ItemKind, number][] = [['range', 0.4], ['bomb', 0.35], ['speed', 0.25]];

function rollItem (s: MatchState): ItemKind | null
{
    if (s.rules.itemChance <= 0 || s.rng() >= s.rules.itemChance) return null;
    let r = s.rng();
    for (const [kind, w] of ITEM_WEIGHTS)
    {
        if (r < w) return kind;
        r -= w;
    }
    return 'range';
}

export function applyItem (s: MatchState, f: Fighter, kind: ItemKind): void
{
    f.items++;
    if (kind === 'range') f.range = Math.min(s.rules.maxRange, f.range + 1);
    else if (kind === 'bomb') f.maxBombs = Math.min(s.rules.maxBombsCap, f.maxBombs + 1);
    else f.speed = Math.min(s.rules.maxSpeed, f.speed + s.rules.speedStep);
}

/** Fecha uma casa: vira parede, apaga esfera/item/raio e derruba quem estiver nela. */
function closeCell (s: MatchState, c: Cell, events: MatchEvent[]): void
{
    const k = idx(s.grid, c.x, c.y);
    setTile(s.grid, c.x, c.y, 'wall');
    s.bombs = s.bombs.filter((b) => b.x !== c.x || b.y !== c.y);
    s.items.delete(k);
    s.flames.delete(k);
    events.push({ type: 'cell-closed', x: c.x, y: c.y });
    for (const f of s.fighters)
    {
        if (!f.alive) continue;
        const occ = occupiedCell(f);
        if (sameCell(occ, c)) eliminate(s, f, c, 'closed', null, events);
        else if (touches(f, c))
        {
            // Estava saindo ou chegando na casa: fica na outra ponta do passo.
            f.x = f.tx = occ.x;
            f.y = f.ty = occ.y;
            f.progress = 0;
        }
    }
}

/** Decide o resultado depois de aplicar todas as eliminações do passo. */
export function decideResult (s: MatchState): MatchResult | null
{
    const alive = s.fighters.filter((f) => f.alive);
    if (alive.length === 0) return { kind: 'draw', reason: 'all-out' };
    if (alive.length === 1) return { kind: 'win', winnerId: alive[0].id };
    if (s.timeLeftMs <= 0) return { kind: 'draw', reason: 'timeout' };
    const hadHumans = s.fighters.some((f) => f.kind === 'human');
    if (s.endWhenNoHumans && hadHumans && !alive.some((f) => f.kind === 'human'))
    {
        return { kind: 'humans-out', survivors: alive.map((f) => f.id) };
    }
    return null;
}

/** Depois do fim da rodada, apenas deixa os raios se dissiparem (efeito visual). */
export function settleAfterEnd (s: MatchState, dtMs: number): void
{
    if (!s.over) return;
    for (const [k, fl] of s.flames)
    {
        fl.ms -= dtMs;
        if (fl.ms <= 0) s.flames.delete(k);
    }
}

export function fighterAt (s: MatchState, c: Cell): Fighter[]
{
    return s.fighters.filter((f) => f.alive && sameCell(occupiedCell(f), c));
}
