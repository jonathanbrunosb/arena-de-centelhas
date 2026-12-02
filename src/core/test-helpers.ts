import { parseArena, type ArenaGrid } from './grid';
import type { Bomb, MatchState } from './match';

export function grid (...rows: string[]): ArenaGrid
{
    return parseArena(rows.join('\n'));
}

export function addBomb (s: MatchState, b: Partial<Bomb> & { x: number; y: number }): Bomb
{
    const bomb: Bomb = { id: s.nextBombId++, owner: 0, range: s.rules.range, fuseMs: s.rules.fuseMs, passers: [], ...b };
    s.bombs.push(bomb);
    return bomb;
}

export function run (s: { step: (dt: number) => unknown }, ms: number, dt = 1000 / 60): void
{
    for (let t = 0; t < ms; t += dt) s.step(dt);
}
