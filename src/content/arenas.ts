import { parseArena, type ArenaGrid } from '../core/grid';
import { RULES } from '../core/rules';
import arquipelagoMap from './maps/arquipelago.txt?raw';
import jardimMap from './maps/jardim.txt?raw';
import patioMap from './maps/patio.txt?raw';
import terracoMap from './maps/terraco.txt?raw';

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
        id: 'jardim',
        name: 'Jardim Orbital',
        blurb: 'Pista em anel aberta e pedras em V: perseguição desde o início.',
        backdrop: '#1b1240',
        sky: 'radial-gradient(circle at 20% 15%, #ffb34733 0, transparent 30%), radial-gradient(circle at 80% 80%, #6b3fd033 0, transparent 40%), #120c2c',
        pathColor: '#b8aec4',
        map: jardimMap,
    },
    {
        id: 'terraco',
        name: 'Terraço Celeste',
        blurb: 'Anéis de muros com portões em cruz e centro protegido.',
        backdrop: '#5aa0e0',
        sky: 'linear-gradient(180deg, #4f8fe0 0%, #9fd0ff 70%, #e8f4ff 100%)',
        pathColor: '#efe7f7',
        map: terracoMap,
    },
    {
        id: 'patio',
        name: 'Pátio das Lanternas',
        blurb: 'Miolo cheio de jarros e duas rotas laterais livres.',
        backdrop: '#2a1a14',
        sky: 'radial-gradient(ellipse at 50% 0%, #5a2a1a 0, transparent 60%), #1e120c',
        pathColor: '#a8743f',
        map: patioMap,
    },
    {
        id: 'arquipelago',
        name: 'Arquipélago das Marés',
        blurb: 'Ilhas e pontes estreitas; o raio cruza a água.',
        backdrop: '#0b2a3a',
        sky: 'linear-gradient(180deg, #0f4a63, #0b2a3a)',
        pathColor: '#a8743f',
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
