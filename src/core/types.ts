export type Tile = 'floor' | 'wall' | 'block' | 'water';

export type Dir = 'up' | 'down' | 'left' | 'right';

export interface Cell { x: number; y: number }

export const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right'];

export const DIR_VEC: Readonly<Record<Dir, Cell>> = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
};

export const OPPOSITE: Readonly<Record<Dir, Dir>> = {
    up: 'down', down: 'up', left: 'right', right: 'left',
};

export function sameCell (a: Cell, b: Cell): boolean
{
    return a.x === b.x && a.y === b.y;
}

export function dirBetween (from: Cell, to: Cell): Dir | null
{
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (dx === 1 && dy === 0) return 'right';
    if (dx === -1 && dy === 0) return 'left';
    if (dx === 0 && dy === 1) return 'down';
    if (dx === 0 && dy === -1) return 'up';
    return null;
}

/** Comando de um lutador para um passo da simulação (humano ou bot). */
export interface FighterInput {
    dir: Dir | null;
    bomb: boolean;
}

export const NO_INPUT: Readonly<FighterInput> = Object.freeze({ dir: null, bomb: false });
