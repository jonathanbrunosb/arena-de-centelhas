import { botInput, createBrain, type BotBrain, type Difficulty } from './bot';
import type { ArenaGrid } from './grid';
import { createMatch, stepMatch, type MatchEvent, type MatchState, type ParticipantSpec } from './match';
import type { Rules } from './rules';
import { NO_INPUT, type FighterInput } from './types';

export interface RunnerOptions {
    seed?: number;
    difficulty?: Difficulty;
    endWhenNoHumans?: boolean;
    rules?: Partial<Rules>;
    revenge?: boolean;
}

/** Junta a partida e os bots locais; humanos entram pelo mesmo formato de comando. */
export interface Runner {
    state: MatchState;
    brains: Map<number, BotBrain>;
    step (dtMs: number, humanInputs: readonly (FighterInput | undefined)[]): MatchEvent[];
}

export function createRunner (grid: ArenaGrid, participants: ParticipantSpec[], options: RunnerOptions = {}): Runner
{
    const seed = options.seed ?? 1;
    const state = createMatch(grid, participants, { rules: options.rules, endWhenNoHumans: options.endWhenNoHumans, seed, revenge: options.revenge });
    const brains = new Map<number, BotBrain>();
    for (const f of state.fighters)
    {
        if (f.kind === 'bot') brains.set(f.id, createBrain(f.id, options.difficulty ?? 'atento', seed * 31 + f.id * 7919));
    }

    return {
        state,
        brains,
        step (dtMs, humanInputs)
        {
            const inputs = state.fighters.map((f) =>
            {
                const brain = brains.get(f.id);
                if (brain) return botInput(state, brain, dtMs);
                return humanInputs[f.id] ?? NO_INPUT;
            });
            return stepMatch(state, dtMs, inputs);
        },
    };
}
