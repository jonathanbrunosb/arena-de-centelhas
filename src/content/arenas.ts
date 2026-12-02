import { parseArena, type ArenaGrid } from '../core/grid';
import { RULES } from '../core/rules';
import arquipelagoMap from './maps/arquipelago.txt?raw';
import patioMap from './maps/patio.txt?raw';

/**
 * Catálogo de arenas. O `id` é estável e nomeia o tileset em
 * public/assets/arenas/<id>.png. As matrizes ficam em src/content/maps/*.txt
 * e podem ser editadas diretamente (legenda em src/core/grid.ts e no README).
 */
export interface ArenaDef {
    id: string;
    name: string;
    blurb: string;
    /** Cor de fundo da página atrás da arena. */
    backdrop: string;
    map: string;
}

export const ARENAS: readonly ArenaDef[] = [
    {
        id: 'patio',
        name: 'Pátio das Lanternas',
        blurb: 'Miolo cheio de jarros e duas rotas laterais livres.',
        backdrop: '#2a1a14',
        map: patioMap,
    },
    {
        id: 'arquipelago',
        name: 'Arquipélago das Marés',
        blurb: 'Ilhas e pontes estreitas; o raio cruza a água.',
        backdrop: '#0b2a3a',
        map: arquipelagoMap,
    },
];

export function arenaById (id: string): ArenaDef
{
    return ARENAS.find((a) => a.id === id) ?? ARENAS[0];
}

const cache = new Map<string, ArenaGrid>();

export function arenaGrid (id: string): ArenaGrid
{
    let g = cache.get(id);
    if (!g)
    {
        g = parseArena(arenaById(id).map, { cols: RULES.cols, rows: RULES.rows });
        cache.set(id, g);
    }
    return g;
}
