import type { Difficulty } from '../core/bot';
import type { MatchEvent } from '../core/match';
import { RULES } from '../core/rules';
import { createRng } from '../core/rng';
import { createRunner, type Runner } from '../core/runner';
import type { FighterInput } from '../core/types';
import { arenaGrid } from '../content/arenas';
import { CHARACTERS, characterById } from '../content/characters';
import type { InputHub } from './input';
import type { BestOf } from './series';

export type Mode = 'solo' | 'local';

export interface MatchConfig {
    mode: Mode;
    p1: string;
    p2: string;
    arena: string;
    bots: Difficulty;
    /** Quantidade de bots: 1 a 3 no solo, 0 a 2 com dois jogadores. */
    botCount: number;
    /** Rodada única (1) ou série melhor de 3/5. */
    bestOf?: BestOf;
}

export function botRange (mode: Mode): { min: number; max: number }
{
    return mode === 'local' ? { min: 0, max: 2 } : { min: 1, max: 3 };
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

    /**
     * `rosterSeed` fixa o sorteio dos bots (numa série, os mesmos adversários em
     * todas as rodadas); sem ele, a escalação usa a semente da rodada.
     */
    constructor (readonly config: MatchConfig, private readonly input: InputHub, seed: number, readonly vertical = false, rosterSeed?: number, readonly cols?: number)
    {
        this.humans = config.mode === 'local' ? 2 : 1;
        const picked = config.mode === 'local' ? [config.p1, config.p2] : [config.p1];
        // Bots sorteiam entre os lutadores não escolhidos.
        const rng = createRng(rosterSeed ?? seed);
        const rest = CHARACTERS.map((c) => c.id).filter((id) => !picked.includes(id));
        for (let i = rest.length - 1; i > 0; i--)
        {
            const j = Math.floor(rng() * (i + 1));
            [rest[i], rest[j]] = [rest[j], rest[i]];
        }
        while (rest.length < 4 - picked.length) rest.push(...CHARACTERS.map((c) => c.id));
        const { min, max } = botRange(config.mode);
        const bots = Math.min(max, Math.max(min, Math.round(config.botCount ?? max)));
        const ids = [...picked, ...rest].slice(0, this.humans + bots);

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

        this.runner = createRunner(arenaGrid(config.arena, vertical, cols), participants, {
            seed,
            difficulty: config.bots,
            // Numa série a rodada vai até o fim: alguém precisa levar o ponto.
            endWhenNoHumans: config.mode === 'solo' && (config.bestOf ?? 1) === 1,
            // Dupla: quem cai continua jogando como espírito na borda.
            revenge: config.mode === 'local',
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
