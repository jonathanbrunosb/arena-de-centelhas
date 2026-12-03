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
    /** Chance (0 a 1) de um bloco destruído revelar um item. 0 desliga os itens. */
    itemChance: number;
    /** Alcance máximo do raio com itens (base 2 + no máximo 2 itens: evita uma esfera que cobre o mapa todo). */
    maxRange: number;
    /** Limite de esferas ativas com itens. */
    maxBombsCap: number;
    /** Quanto cada item de velocidade soma, em casas por segundo. */
    speedStep: number;
    /** Velocidade máxima com itens. */
    maxSpeed: number;
    /**
     * Morte súbita: nos últimos `suddenDeathMs` da rodada a arena se fecha em
     * espiral, de fora para dentro. 0 desliga (e só vale se a rodada for mais longa).
     */
    suddenDeathMs: number;
    /** Quantos anéis (de fora para dentro) a morte súbita fecha. */
    suddenDeathRings: number;
    /** Fração do pavio durante a morte súbita (1 = igual ao normal). */
    suddenDeathFuse: number;
    /** Vingança (dupla): intervalo entre arremessos do eliminado. */
    revengeCooldownMs: number;
    /** Vingança: espera antes do primeiro arremesso. */
    revengeFirstMs: number;
    /** Vingança: distância máxima do arremesso, em casas, da borda para dentro. */
    revengeThrow: number;
    /** Vingança: tempo para andar uma casa pela borda. */
    ghostStepMs: number;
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
    itemChance: 0.3,
    maxRange: 4,
    maxBombsCap: 3,
    speedStep: 0.5,
    maxSpeed: 6,
    suddenDeathMs: 30_000,
    suddenDeathRings: 3,
    suddenDeathFuse: 0.55,
    revengeCooldownMs: 5_000,
    revengeFirstMs: 1_500,
    revengeThrow: 3,
    ghostStepMs: 140,
});

export function msPerTile (rules: Rules): number
{
    return 1000 / rules.tilesPerSecond;
}
