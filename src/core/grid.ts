import type { Cell, Tile } from './types';

/**
 * Legenda das matrizes de arena (arquivos em src/content/maps/*.txt):
 *
 *   #  parede fixa           (bloqueia passagem e raio)
 *   +  bloco destrutível     (bloqueia passagem; o raio destrói o primeiro)
 *   .  piso
 *   ~  água                  (bloqueia passagem; o raio atravessa)
 *   =  ponte                 (piso, desenhado como ponte)
 *   1..4  início do jogador  (piso)
 *
 * Linhas vazias e linhas iniciadas por ';' são ignoradas (comentários).
 */
export const LEGEND: Readonly<Record<string, Tile>> = {
    '#': 'wall',
    '+': 'block',
    '.': 'floor',
    '~': 'water',
    '=': 'floor',
    '1': 'floor',
    '2': 'floor',
    '3': 'floor',
    '4': 'floor',
};

export interface ArenaGrid {
    cols: number;
    rows: number;
    /** Linha a linha (índice = y * cols + x). */
    tiles: Tile[];
    /** Caractere original de cada casa, usado apenas para desenhar variações. */
    glyphs: string[];
    /** Pontos de início na ordem 1, 2, 3, 4. */
    spawns: Cell[];
}

export function parseArena (text: string, expected?: { cols: number; rows: number }): ArenaGrid
{
    const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !l.startsWith(';'));

    if (lines.length === 0) throw new Error('Mapa vazio');

    const cols = lines[0].length;
    const rows = lines.length;

    if (expected && (cols !== expected.cols || rows !== expected.rows))
    {
        throw new Error(`Mapa deve ter ${expected.cols}×${expected.rows}, recebido ${cols}×${rows}`);
    }

    const tiles: Tile[] = [];
    const glyphs: string[] = [];
    const spawnSlots: (Cell | undefined)[] = [];

    lines.forEach((line, y) =>
    {
        if (line.length !== cols) throw new Error(`Linha ${y + 1} tem ${line.length} colunas; esperado ${cols}`);

        [...line].forEach((ch, x) =>
        {
            const tile = LEGEND[ch];
            if (!tile) throw new Error(`Caractere desconhecido '${ch}' na linha ${y + 1}, coluna ${x + 1}`);
            tiles.push(tile);
            glyphs.push(ch);
            if (ch >= '1' && ch <= '4')
            {
                const slot = Number(ch) - 1;
                if (spawnSlots[slot]) throw new Error(`Início ${ch} repetido`);
                spawnSlots[slot] = { x, y };
            }
        });
    });

    const spawns = spawnSlots.filter((c): c is Cell => !!c);
    if (spawns.length !== 4 || spawnSlots.length !== 4) throw new Error('O mapa precisa dos inícios 1, 2, 3 e 4');

    return { cols, rows, tiles, glyphs, spawns };
}

export function cloneGrid (g: ArenaGrid): ArenaGrid
{
    return { ...g, tiles: g.tiles.slice(), glyphs: g.glyphs.slice(), spawns: g.spawns.map((c) => ({ ...c })) };
}

export function inBounds (g: ArenaGrid, x: number, y: number): boolean
{
    return x >= 0 && y >= 0 && x < g.cols && y < g.rows;
}

export function idx (g: ArenaGrid, x: number, y: number): number
{
    return y * g.cols + x;
}

export function tileAt (g: ArenaGrid, x: number, y: number): Tile
{
    return inBounds(g, x, y) ? g.tiles[idx(g, x, y)] : 'wall';
}

export function setTile (g: ArenaGrid, x: number, y: number, t: Tile): void
{
    if (inBounds(g, x, y)) g.tiles[idx(g, x, y)] = t;
}

/** Só piso pode ser ocupado por lutadores e esferas. */
export function isWalkable (t: Tile): boolean
{
    return t === 'floor';
}
