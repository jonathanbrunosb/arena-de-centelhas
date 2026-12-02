import type { Difficulty } from '../core/bot';
import type { MatchEvent } from '../core/match';
import { RULES } from '../core/rules';
import { createRng } from '../core/rng';
import { createRunner, type Runner } from '../core/runner';
import type { FighterInput } from '../core/types';
import { arenaGrid } from '../content/arenas';
import { CHARACTERS, characterById } from '../content/characters';
import type { InputHub } from './input';

export type Mode = 'solo' | 'local';

export interface MatchConfig {
    mode: Mode;
    p1: string;
    p2: string;
    arena: string;
    bots: Difficulty;
}

/**
 * Uma rodada em andamento: estado da simulação + quem controla cada lutador.
 * A cena do Phaser apenas avança o tempo (passo fixo) e desenha.
 */
export class Session
{
    readonly runner: Runner;
    readonly humans: number;
    running = false;
    speed = 1;
    onEvents: ((events: MatchEvent[]) => void) | null = null;

    constructor (readonly config: MatchConfig, private readonly input: InputHub, seed: number)
    {
        this.humans = config.mode === 'local' ? 2 : 1;
        const picked = config.mode === 'local' ? [config.p1, config.p2] : [config.p1];
        // Bots sorteiam entre os lutadores não escolhidos.
        const rng = createRng(seed);
        const rest = CHARACTERS.map((c) => c.id).filter((id) => !picked.includes(id));
        for (let i = rest.length - 1; i > 0; i--)
        {
            const j = Math.floor(rng() * (i + 1));
            [rest[i], rest[j]] = [rest[j], rest[i]];
        }
        while (rest.length < 4 - picked.length) rest.push(...CHARACTERS.map((c) => c.id));
        const ids = [...picked, ...rest].slice(0, 4);

        const participants = ids.map((id, i) =>
        {
            const human = i < this.humans;
            const base = characterById(id).name;
            return {
                characterId: id,
                name: human ? (this.humans === 1 ? 'Você' : `Jogador ${i + 1}`) : base,
                kind: human ? ('human' as const) : ('bot' as const),
            };
        });

        this.runner = createRunner(arenaGrid(config.arena), participants, {
            seed,
            difficulty: config.bots,
            endWhenNoHumans: config.mode === 'solo',
        });
    }

    get state () { return this.runner.state; }

    step (dtMs: number): MatchEvent[]
    {
        const inputs: FighterInput[] = [];
        for (let i = 0; i < this.humans; i++) inputs[i] = this.input.sample(i);
        const events = this.runner.step(dtMs, inputs);
        if (events.length > 0) this.onEvents?.(events);
        return events;
    }

    static readonly stepMs = RULES.stepMs;
}
