/**
 * Valores iniciais ajustáveis das regras. Todas as unidades de tempo estão em
 * milissegundos e a velocidade em casas por segundo. Os quatro lutadores usam
 * exatamente os mesmos valores (alcance, velocidade e área de colisão).
 */
export interface Rules {
    /** Colunas da grade (inclui a moldura de paredes). */
    cols: number;
    /** Linhas da grade (inclui a moldura de paredes). */
    rows: number;
    /** Duração da rodada. */
    matchMs: number;
    /** Pavio da esfera. */
    fuseMs: number;
    /** Alcance do raio, em casas, para cada direção. */
    range: number;
    /** Esferas ativas simultâneas por lutador. */
    maxBombs: number;
    /** Quanto tempo o raio permanece ativo na casa. */
    flameMs: number;
    /** Velocidade de deslocamento em casas por segundo. */
    tilesPerSecond: number;
    /** Passo fixo da simulação. */
    stepMs: number;
    /**
     * Fração inicial de uma travessia em que ainda é possível virar para uma
     * direção perpendicular (ajuda a fazer curvas sem precisar parar).
     */
    cornerAssist: number;
}

export const RULES: Readonly<Rules> = Object.freeze({
    cols: 15,
    rows: 11,
    matchMs: 90_000,
    fuseMs: 2_000,
    range: 2,
    maxBombs: 1,
    flameMs: 500,
    tilesPerSecond: 4,
    stepMs: 1000 / 60,
    cornerAssist: 0.25,
});

export function msPerTile (rules: Rules): number
{
    return 1000 / rules.tilesPerSecond;
}
