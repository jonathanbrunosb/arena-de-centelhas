import { parseArena, rotateMapText, widenMapText, type ArenaGrid } from '../core/grid';
import { RULES } from '../core/rules';
import coliseuMap from './maps/coliseu.txt?raw';
import ilhaMap from './maps/ilha.txt?raw';
import platosMap from './maps/platos.txt?raw';
import temploMap from './maps/templo.txt?raw';

/**
 * Catálogo de arenas. O `id` é estável e nomeia o tileset em
 * public/assets/arenas/<id>.png. As matrizes ficam em src/content/maps/*.txt
 * e podem ser editadas diretamente (legenda em src/core/grid.ts e no README).
 */
export interface ArenaDef {
    id: string;
    name: string;
    blurb: string;
    /** Cor de base (substituto de arte e miniaturas). */
    backdrop: string;
    /** Fundo CSS ao redor da arena durante a partida. */
    sky: string;
    /** Cor das casas '=' (ponte/caminho) no minimapa. */
    pathColor: string;
    map: string;
}

export const ARENAS: readonly ArenaDef[] = [
    {
        id: 'ilha',
        name: 'Ilha da Lagoa',
        blurb: 'Anel de areia em volta de uma lagoa; o raio cruza a água.',
        backdrop: '#e9c48f',
        sky: 'radial-gradient(ellipse at 50% 50%, #3fb3e8 0, #1f6fb8 60%, #123f7a 100%)',
        pathColor: '#e9c48f',
        map: ilhaMap,
    },
    {
        id: 'platos',
        name: 'Platôs Esmeralda',
        blurb: 'Três platôs ligados por pontes estreitas sobre canais.',
        backdrop: '#3fcfa8',
        sky: 'radial-gradient(ellipse at 50% 50%, #2f9e4a 0, #1d6b33 65%, #0f3d1f 100%)',
        pathColor: '#c9c9cf',
        map: platosMap,
    },
    {
        id: 'templo',
        name: 'Templo Violeta',
        blurb: 'Quatro alas abertas entre si em volta de um núcleo fechado.',
        backdrop: '#e3b3dc',
        sky: 'radial-gradient(ellipse at 50% 40%, #8a3fb8 0, #4a1f6b 60%, #22102f 100%)',
        pathColor: '#e3b3dc',
        map: temploMap,
    },
    {
        id: 'coliseu',
        name: 'Arena do Torneio',
        blurb: 'Pátio murado com ringue central e dois pilares de cobertura.',
        backdrop: '#f2c58a',
        sky: 'radial-gradient(ellipse at 50% 50%, #6fbf3f 0, #3f8a2a 60%, #1f4a16 100%)',
        pathColor: '#d9d4d4',
        map: coliseuMap,
    },
];

export function arenaById (id: string): ArenaDef
{
    return ARENAS.find((a) => a.id === id) ?? ARENAS[0];
}

const cache = new Map<string, ArenaGrid>();

/** Larguras possíveis da arena deitada (pares de colunas inseridos por ala: 0, 1, 2). */
export const ARENA_WIDTHS: readonly number[] = [15, 19, 23];

/** Como a arena vai ser montada para a tela: em pé (11 × 15) ou deitada com `cols` colunas. */
export interface ArenaLayout { vertical: boolean; cols: number }

/**
 * Grade da arena. `vertical` devolve a versão girada 90° (11 × 15), usada quando a
 * área de jogo é mais alta que larga (celular e tablet em pé). `cols` (19 ou 23)
 * devolve a versão alargada para telas largas (computador), com mais colunas nas alas.
 */
export function arenaGrid (id: string, vertical = false, cols: number = RULES.cols): ArenaGrid
{
    const pairs = vertical ? 0 : Math.max(0, Math.round((cols - RULES.cols) / 4));
    const key = `${id}:${vertical ? 'v' : 'h'}:${pairs}`;
    let g = cache.get(key);
    if (!g)
    {
        const map = arenaById(id).map;
        g = vertical
            ? parseArena(rotateMapText(map), { cols: RULES.rows, rows: RULES.cols })
            : parseArena(widenMapText(map, pairs), { cols: RULES.cols + 4 * pairs, rows: RULES.rows });
        cache.set(key, g);
    }
    return g;
}

/** Escolhe a orientação que dá casas maiores numa área de w × h pixels. */
export function prefersVertical (w: number, h: number): boolean
{
    const across = Math.min(w / RULES.cols, h / RULES.rows);
    const upright = Math.min(w / RULES.rows, h / RULES.cols);
    return upright > across * 1.05;
}

/**
 * Layout da arena para uma área de w × h pixels. Em pé quando dá casas maiores;
 * deitada, usa a largura (15, 19 ou 23 colunas) que preenche mais a área sem
 * encolher as casas mais de 8% em relação ao mapa de 15 colunas.
 */
export function chooseLayout (w: number, h: number): ArenaLayout
{
    if (prefersVertical(w, h)) return { vertical: true, cols: RULES.rows };
    const tile = (cols: number) => Math.min(w / cols, h / RULES.rows);
    const base = tile(RULES.cols);
    let best = RULES.cols;
    let bestCover = (RULES.cols * base * RULES.rows * base) / (w * h);
    for (const cols of ARENA_WIDTHS)
    {
        const t = tile(cols);
        if (t < base * 0.92) continue;
        const cover = (cols * t * RULES.rows * t) / (w * h);
        if (cover > bestCover + 0.05) { best = cols; bestCover = cover; }
    }
    return { vertical: false, cols: best };
}
