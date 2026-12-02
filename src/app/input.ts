import type { Dir, FighterInput } from '../core/types';

/**
 * Entradas humanas (teclado, toque e controle) convertidas no mesmo formato de comando
 * usado pelos bots. O ritmo da simulação é o mesmo para qualquer dispositivo.
 *
 * Teclado (pelo código físico da tecla, funciona em qualquer layout):
 *   Jogador 1: W A S D + Espaço     Jogador 2: setas + Enter
 * No modo solo, as duas combinações controlam o jogador 1.
 */
interface SlotState {
    held: Dir[];
    touchDir: Dir | null;
    /** Direção do controle (gamepad), atualizada a cada quadro pelo App. */
    padDir: Dir | null;
    bombQueued: boolean;
}

const P1_KEYS: Record<string, Dir | 'bomb'> = {
    KeyW: 'up', KeyA: 'left', KeyS: 'down', KeyD: 'right', Space: 'bomb',
};
const P2_KEYS: Record<string, Dir | 'bomb'> = {
    ArrowUp: 'up', ArrowLeft: 'left', ArrowDown: 'down', ArrowRight: 'right', Enter: 'bomb', NumpadEnter: 'bomb',
};

/** Quanto a bolinha anda, em fração do raio da base. */
const STICK_TRAVEL = 0.42;
/** Zona morta, em fração do raio: toques leves no meio não movem. */
const STICK_DEAD = 0.22;
/** Histerese: para trocar de eixo, o outro eixo precisa ser este tanto maior. */
const STICK_HYSTERESIS = 1.35;

/**
 * Direção do joystick a partir do deslocamento do polegar. Fora da zona morta, vale o
 * eixo dominante; perto da diagonal, mantém o eixo anterior (sem ficar alternando).
 */
export function stickDir (dx: number, dy: number, radius: number, prev: Dir | null): Dir | null
{
    if (Math.hypot(dx, dy) < radius * STICK_DEAD) return null;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    const horizontal = (prev === 'left' || prev === 'right')
        ? ay < ax * STICK_HYSTERESIS
        : (prev === 'up' || prev === 'down') ? ax >= ay * STICK_HYSTERESIS : ax > ay;
    return horizontal ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
}

export class InputHub
{
    readonly slots: SlotState[] = [0, 1].map(() => ({ held: [], touchDir: null, padDir: null, bombQueued: false }));
    /** Só repassa comandos enquanto a partida está rodando. */
    enabled = false;
    twoPlayers = false;
    private padPointer: number | null = null;
    private bombPointer: number | null = null;
    private padEl: HTMLElement | null = null;
    private bombEl: HTMLElement | null = null;

    constructor ()
    {
        window.addEventListener('keydown', (e) => this.onKey(e, true));
        window.addEventListener('keyup', (e) => this.onKey(e, false));
    }

    /** Retorna a ação mapeada para a tecla, ou null. */
    private mapKey (code: string): { slot: number; action: Dir | 'bomb' } | null
    {
        if (P1_KEYS[code]) return { slot: 0, action: P1_KEYS[code] };
        if (P2_KEYS[code]) return { slot: this.twoPlayers ? 1 : 0, action: P2_KEYS[code] };
        return null;
    }

    private onKey (e: KeyboardEvent, down: boolean): void
    {
        if (!this.enabled) return;
        const m = this.mapKey(e.code);
        if (!m) return;
        e.preventDefault();
        const s = this.slots[m.slot];
        if (m.action === 'bomb')
        {
            if (down && !e.repeat) s.bombQueued = true;
            return;
        }
        s.held = s.held.filter((d) => d !== m.action);
        if (down) s.held.push(m.action);
    }

    sample (slot: number): FighterInput
    {
        const s = this.slots[slot];
        const dir = s.touchDir ?? s.held[s.held.length - 1] ?? s.padDir ?? null;
        const bomb = s.bombQueued;
        s.bombQueued = false;
        return { dir, bomb };
    }

    /** Controle: direção atual e aperto do botão da esfera neste quadro. */
    setPad (slot: number, dir: Dir | null, bomb: boolean): void
    {
        const s = this.slots[slot];
        if (!s) return;
        s.padDir = this.enabled ? dir : null;
        if (this.enabled && bomb) s.bombQueued = true;
    }

    /** Limpa teclas e toques pendentes (perda de foco, troca de app, pausa). */
    clear (): void
    {
        for (const s of this.slots)
        {
            s.held = [];
            s.touchDir = null;
            s.padDir = null;
            s.bombQueued = false;
        }
        this.padPointer = null;
        this.bombPointer = null;
        this.renderPad(null);
        this.bombEl?.classList.remove('on');
    }

    // -- Toque -------------------------------------------------------------

    attachTouch (pad: HTMLElement, bomb: HTMLElement): void
    {
        this.padEl = pad;
        this.bombEl = bomb;

        // Joystick de bolinha: a bola segue o polegar (até a borda) e a direção vem do vetor.
        const knob = pad.querySelector<HTMLElement>('.stick-knob');
        let center = { x: 0, y: 0, radius: 1 };
        const padMove = (e: PointerEvent) =>
        {
            if (e.pointerId !== this.padPointer) return;
            e.preventDefault();
            const dx = e.clientX - center.x;
            const dy = e.clientY - center.y;
            const prev = this.slots[0].touchDir;
            const dir = stickDir(dx, dy, center.radius, prev);
            const k = Math.min(1, (center.radius * STICK_TRAVEL) / Math.max(1, Math.hypot(dx, dy)));
            if (knob) knob.style.transform = `translate(${(dx * k).toFixed(1)}px, ${(dy * k).toFixed(1)}px)`;
            this.slots[0].touchDir = this.enabled ? dir : null;
            if (this.slots[0].touchDir !== prev && this.slots[0].touchDir) navigator.vibrate?.(6);
            this.renderPad(this.slots[0].touchDir);
        };
        const padEnd = (e: PointerEvent) =>
        {
            if (e.pointerId !== this.padPointer) return;
            this.padPointer = null;
            this.slots[0].touchDir = null;
            this.renderPad(null);
        };

        pad.addEventListener('pointerdown', (e) =>
        {
            e.preventDefault();
            this.padPointer = e.pointerId;
            try { pad.setPointerCapture(e.pointerId); } catch { /* sem captura */ }
            // Centro medido uma vez por toque: o layout não muda durante o arraste.
            const r = pad.getBoundingClientRect();
            center = { x: r.left + r.width / 2, y: r.top + r.height / 2, radius: r.width / 2 };
            pad.classList.add('held');
            padMove(e);
        });
        pad.addEventListener('pointermove', padMove);
        pad.addEventListener('pointerup', padEnd);
        pad.addEventListener('pointercancel', padEnd);
        pad.addEventListener('lostpointercapture', padEnd);

        const bombEnd = (e: PointerEvent) =>
        {
            if (e.pointerId !== this.bombPointer) return;
            this.bombPointer = null;
            bomb.classList.remove('on');
        };
        bomb.addEventListener('pointerdown', (e) =>
        {
            e.preventDefault();
            this.bombPointer = e.pointerId;
            try { bomb.setPointerCapture(e.pointerId); } catch { /* sem captura */ }
            bomb.classList.add('on');
            if (this.enabled) this.slots[0].bombQueued = true;
        });
        bomb.addEventListener('pointerup', bombEnd);
        bomb.addEventListener('pointercancel', bombEnd);
        bomb.addEventListener('lostpointercapture', bombEnd);
        // Teclado/leitor de tela acionando o botão.
        bomb.addEventListener('click', (e) =>
        {
            if (e.detail === 0 && this.enabled) this.slots[0].bombQueued = true;
        });

        for (const el of [pad, bomb]) el.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    private renderPad (dir: Dir | null): void
    {
        const pad = this.padEl;
        if (!pad) return;
        pad.dataset.dir = dir ?? '';
        if (this.padPointer === null)
        {
            pad.classList.remove('held');
            const knob = pad.querySelector<HTMLElement>('.stick-knob');
            if (knob) knob.style.transform = '';
        }
    }
}
