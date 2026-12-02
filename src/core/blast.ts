import { idx, inBounds, tileAt, type ArenaGrid } from './grid';
import { DIRS, DIR_VEC, type Cell } from './types';

export type BlastAxis = 'center' | 'h' | 'v';

export interface BlastCell extends Cell { axis: BlastAxis; tip: boolean; /** Primeira esfera cujo raio chegou à casa. */ bombId?: number }

export interface BombLike extends Cell { id: number; range: number }

/**
 * Casas atingidas por uma esfera, considerando a grade atual.
 * - Parede fixa: o raio para antes dela.
 * - Bloco destrutível: o raio inclui a casa do bloco e para (só o primeiro bloco cai).
 * - Piso e água: o raio segue.
 */
export function blastCells (g: ArenaGrid, bomb: BombLike): { cells: BlastCell[]; blocks: Cell[] }
{
    const cells: BlastCell[] = [{ x: bomb.x, y: bomb.y, axis: 'center', tip: false }];
    const blocks: Cell[] = [];

    for (const dir of DIRS)
    {
        const v = DIR_VEC[dir];
        const axis: BlastAxis = v.x !== 0 ? 'h' : 'v';
        for (let i = 1; i <= bomb.range; i++)
        {
            const x = bomb.x + v.x * i;
            const y = bomb.y + v.y * i;
            if (!inBounds(g, x, y)) break;
            const t = tileAt(g, x, y);
            if (t === 'wall') break;
            const cell: BlastCell = { x, y, axis, tip: i === bomb.range };
            cells.push(cell);
            if (t === 'block')
            {
                cell.tip = true;
                blocks.push({ x, y });
                break;
            }
        }
    }

    return { cells, blocks };
}

export interface DetonationResult<B extends BombLike> {
    /** Esferas na ordem em que detonaram (cada uma aparece uma única vez). */
    detonated: B[];
    /** União das casas atingidas, sem repetição. */
    cells: BlastCell[];
    /** Blocos destruídos, sem repetição. */
    blocks: Cell[];
}

/**
 * Resolve na mesma atualização todas as detonações disparadas e as reações em
 * cadeia. A grade não é alterada aqui: os blocos atingidos por raios de várias
 * esferas contam uma única vez e todos os raios enxergam o estado anterior.
 */
export function resolveDetonations<B extends BombLike> (g: ArenaGrid, bombs: readonly B[], triggered: readonly B[]): DetonationResult<B>
{
    const byCell = new Map<number, B>();
    for (const b of bombs) byCell.set(idx(g, b.x, b.y), b);

    const done = new Set<number>();
    const queue: B[] = [...triggered];
    const detonated: B[] = [];
    const cellMap = new Map<number, BlastCell>();
    const blockMap = new Map<number, Cell>();

    while (queue.length > 0)
    {
        const bomb = queue.shift()!;
        if (done.has(bomb.id)) continue;
        done.add(bomb.id);
        detonated.push(bomb);

        const { cells, blocks } = blastCells(g, bomb);
        for (const c of cells)
        {
            const k = idx(g, c.x, c.y);
            const prev = cellMap.get(k);
            if (!prev) cellMap.set(k, { ...c, bombId: bomb.id });
            else if (prev.axis !== c.axis) cellMap.set(k, { x: c.x, y: c.y, axis: 'center', tip: false, bombId: prev.bombId });
            else if (prev.tip && !c.tip) prev.tip = false;

            const hit = byCell.get(k);
            if (hit && !done.has(hit.id)) queue.push(hit);
        }
        for (const b of blocks) blockMap.set(idx(g, b.x, b.y), b);
    }

    return { detonated, cells: [...cellMap.values()], blocks: [...blockMap.values()] };
}
