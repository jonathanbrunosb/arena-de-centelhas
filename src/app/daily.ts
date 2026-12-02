import type { Difficulty } from '../core/bot';
import { createRng } from '../core/rng';
import { ARENAS } from '../content/arenas';
import type { MatchConfig } from './session';

/**
 * Desafio do dia: a mesma partida para todos no mesmo dia (data local).
 * A semente define arena, nível, sorteio de itens e decisões dos bots; como a
 * simulação é determinística, só as escolhas do jogador mudam o resultado.
 */
export interface DailyChallenge {
    /** Data no formato AAAA-MM-DD. */
    key: string;
    seed: number;
    arena: string;
    bots: Difficulty;
    botCount: number;
}

export interface DailyRecord {
    key: string;
    attempts: number;
    /** Tempo da melhor vitória (ms de partida); null se ainda não venceu. */
    bestMs: number | null;
    /** Tentativa em que venceu pela primeira vez. */
    wonOn: number | null;
}

export function dayKey (d: Date): string
{
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${m}-${day}`;
}

/** Data curta para exibir e compartilhar: 02/12/2026. */
export function dayLabel (key: string): string
{
    const [y, m, d] = key.split('-');
    return `${d}/${m}/${y}`;
}

/** FNV-1a de 32 bits: semente estável a partir da data. */
export function hashKey (key: string): number
{
    let h = 0x811c9dc5;
    for (let i = 0; i < key.length; i++)
    {
        h ^= key.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
}

export function dailyChallenge (key: string): DailyChallenge
{
    const seed = hashKey(`centelhas:${key}`);
    const rng = createRng(seed);
    const arena = ARENAS[Math.floor(rng() * ARENAS.length)].id;
    // Desafio de verdade: Atentos na maioria dos dias, Afiados em um terço deles.
    const bots: Difficulty = rng() < 0.34 ? 'afiado' : 'atento';
    return { key, seed, arena, bots, botCount: 3 };
}

export function dailyConfig (c: DailyChallenge, p1: string): MatchConfig
{
    return { mode: 'solo', p1, p2: p1, arena: c.arena, bots: c.bots, botCount: c.botCount };
}

export function emptyRecord (key: string): DailyRecord
{
    return { key, attempts: 0, bestMs: null, wonOn: null };
}

/** Registra uma tentativa; o recorde do dia anterior é descartado. */
export function recordDaily (prev: DailyRecord | null, key: string, won: boolean, elapsedMs: number): DailyRecord
{
    const r: DailyRecord = prev && prev.key === key ? { ...prev } : emptyRecord(key);
    r.attempts++;
    if (won)
    {
        if (r.wonOn === null) r.wonOn = r.attempts;
        if (r.bestMs === null || elapsedMs < r.bestMs) r.bestMs = elapsedMs;
    }
    return r;
}
