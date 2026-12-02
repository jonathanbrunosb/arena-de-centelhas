import type { Difficulty } from '../core/bot';
import { ARENAS } from '../content/arenas';
import type { MatchConfig } from './session';

/**
 * Escada de dificuldade: nove degraus no solo, de 1 bot Calmo até 3 bots Afiados.
 * Vencer o degrau mais alto liberado libera o seguinte. Não bloqueia nada na
 * montagem livre: é um caminho guiado, com progresso guardado no aparelho.
 */
export interface LadderStep {
    /** Número do degrau, a partir de 1. */
    n: number;
    bots: Difficulty;
    botCount: number;
    arena: string;
}

const LEVELS: readonly Difficulty[] = ['calmo', 'atento', 'afiado'];

export const LADDER: readonly LadderStep[] = LEVELS.flatMap((bots, li) =>
    [1, 2, 3].map((botCount, ci) =>
    {
        const i = li * 3 + ci;
        return { n: i + 1, bots, botCount, arena: ARENAS[i % ARENAS.length].id };
    }));

export interface LadderProgress {
    /** Índice do degrau mais alto liberado (0 = só o primeiro). */
    unlocked: number;
    /** Melhor tempo de vitória por degrau (ms), null se ainda não venceu. */
    best: (number | null)[];
    /** A escada inteira já foi vencida alguma vez. */
    completed: boolean;
}

export function emptyLadder (): LadderProgress
{
    return { unlocked: 0, best: LADDER.map(() => null), completed: false };
}

/** Aceita progresso salvo por versões anteriores (ou corrompido) sem quebrar. */
export function normalizeLadder (p: Partial<LadderProgress> | null | undefined): LadderProgress
{
    const base = emptyLadder();
    if (!p) return base;
    const unlocked = Number.isInteger(p.unlocked) ? Math.min(LADDER.length - 1, Math.max(0, p.unlocked!)) : 0;
    const best = LADDER.map((_, i) => (typeof p.best?.[i] === 'number' ? p.best![i] : null));
    return { unlocked, best, completed: !!p.completed };
}

export interface LadderRecord {
    progress: LadderProgress;
    /** Esta vitória liberou um degrau novo. */
    advanced: boolean;
    /** Esta vitória completou a escada pela primeira vez. */
    justCompleted: boolean;
    newBest: boolean;
}

export function recordLadder (prev: LadderProgress, index: number, won: boolean, elapsedMs: number): LadderRecord
{
    const progress: LadderProgress = { ...prev, best: prev.best.slice() };
    let advanced = false;
    let justCompleted = false;
    let newBest = false;
    if (won)
    {
        const old = progress.best[index];
        if (old === null || elapsedMs < old)
        {
            progress.best[index] = elapsedMs;
            newBest = old !== null;
        }
        if (index === progress.unlocked && index < LADDER.length - 1)
        {
            progress.unlocked = index + 1;
            advanced = true;
        }
        if (index === LADDER.length - 1 && !progress.completed)
        {
            progress.completed = true;
            justCompleted = true;
        }
    }
    return { progress, advanced, justCompleted, newBest };
}

/** Degrau que o botão da escada joga agora: o mais alto liberado. */
export function currentStep (p: LadderProgress): number
{
    return Math.min(p.unlocked, LADDER.length - 1);
}

export function ladderConfig (step: LadderStep, p1: string): MatchConfig
{
    return { mode: 'solo', p1, p2: p1, arena: step.arena, bots: step.bots, botCount: step.botCount, bestOf: 1 };
}
