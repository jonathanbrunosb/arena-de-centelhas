import type { Dir } from '../core/types';

/**
 * Controles (API Gamepad, mapeamento "standard": Xbox, PlayStation, Switch Pro e
 * a maioria dos genéricos). Leitura pura — o App consulta a cada quadro e repassa
 * para o InputHub (partida) ou para a navegação dos menus.
 *
 *   Direcional ou analógico esquerdo  move / navega
 *   A (Cruz)  ou  X (Quadrado)        solta a esfera / confirma
 *   B (Círculo)                       voltar
 *   Start (Options)                   pausa / continua
 */
export type PadButton = 'a' | 'b' | 'start' | 'up' | 'down' | 'left' | 'right';

export interface PadSnapshot {
    dir: Dir | null;
    /** Botões apertados agora. */
    held: Set<PadButton>;
}

/** Forma mínima de um Gamepad (facilita testes sem navegador). */
export interface PadLike {
    index: number;
    connected: boolean;
    mapping?: string;
    axes: readonly number[];
    buttons: readonly { pressed: boolean; value?: number }[];
}

/** Zona morta do analógico: abaixo disso o controle está "solto". */
export const DEAD_ZONE = 0.45;

const pressed = (p: PadLike, i: number) => !!p.buttons[i] && (p.buttons[i].pressed || (p.buttons[i].value ?? 0) > 0.5);

export function readPad (p: PadLike): PadSnapshot
{
    const held = new Set<PadButton>();
    if (pressed(p, 0) || pressed(p, 2)) held.add('a');
    if (pressed(p, 1)) held.add('b');
    if (pressed(p, 9)) held.add('start');

    // Direcional digital tem prioridade; senão, o eixo dominante do analógico.
    let dir: Dir | null = null;
    if (pressed(p, 12)) dir = 'up';
    else if (pressed(p, 13)) dir = 'down';
    else if (pressed(p, 14)) dir = 'left';
    else if (pressed(p, 15)) dir = 'right';
    else
    {
        const x = p.axes[0] ?? 0;
        const y = p.axes[1] ?? 0;
        if (Math.max(Math.abs(x), Math.abs(y)) >= DEAD_ZONE)
        {
            if (Math.abs(x) > Math.abs(y)) dir = x > 0 ? 'right' : 'left';
            else dir = y > 0 ? 'down' : 'up';
        }
    }
    if (dir) held.add(dir);
    return { dir, held };
}

export interface PadFrame {
    /** Ordem do controle entre os conectados (0 = primeiro → Jogador 1). */
    order: number;
    index: number;
    snap: PadSnapshot;
    /** Botões que acabaram de ser apertados neste quadro. */
    down: Set<PadButton>;
}

/** Guarda o quadro anterior de cada controle para detectar o aperto (borda de subida). */
export class PadReader
{
    private prev = new Map<number, Set<PadButton>>();

    constructor (private readonly source: () => readonly (PadLike | null)[] = defaultSource) {}

    read (): PadFrame[]
    {
        const pads = this.source().filter((p): p is PadLike => !!p && p.connected).sort((a, b) => a.index - b.index);
        const seen = new Set<number>();
        const out = pads.map((p, order) =>
        {
            seen.add(p.index);
            const snap = readPad(p);
            const before = this.prev.get(p.index) ?? new Set<PadButton>();
            const down = new Set([...snap.held].filter((b) => !before.has(b)));
            this.prev.set(p.index, snap.held);
            return { order, index: p.index, snap, down };
        });
        for (const k of [...this.prev.keys()]) if (!seen.has(k)) this.prev.delete(k);
        return out;
    }

    /** Esquece o estado anterior: um botão já segurado não conta como novo aperto. */
    settle (): void
    {
        for (const f of this.read()) this.prev.set(f.index, f.snap.held);
    }
}

function defaultSource (): readonly (PadLike | null)[]
{
    try
    {
        return typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    }
    catch
    {
        return [];
    }
}

/** Vibração curta, se o controle tiver (ignorado em silêncio quando não há suporte). */
export function rumble (index: number, strong: number, weak: number, ms: number): void
{
    try
    {
        const p = navigator.getGamepads?.()[index] as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } }) | null;
        void p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch(() => undefined);
    }
    catch
    {
        // Sem vibração: sem problema.
    }
}
