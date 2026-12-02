import { idx, tileAt } from '../core/grid';
import { isMoving, type MatchState } from '../core/match';
import { RULES } from '../core/rules';
import { createRunner, type Runner } from '../core/runner';
import { ARENAS, arenaGrid } from '../content/arenas';
import { CHARACTERS } from '../content/characters';

/**
 * Modo atração: quatro bots jogam uma rodada de verdade atrás da tela inicial.
 * Usa a mesma simulação do jogo e desenha com canvas 2D (sem carregar o Phaser),
 * com a arte dos PNGs. Para sozinho quando a tela inicial some ou a aba fica oculta.
 */
/** Mesmas medidas de src/game/assets.ts: casa de 16 unidades, arte em alta definição × 4. */
const Z = 4;
const T = 16 * Z;
const FX_PX = 16;
const FIGHTER_W = 128;
const FIGHTER_H = 88;
const BOMB_PX = 64;
const ARENA_FRAME = { floorA: 0, floorB: 1, wall: 2, block: 3, waterA: 4, waterB: 5, bridge: 6 };
const FX = { flameCenter: 2, shadow: 5 };
const ITEM_COLORS = { range: '#ff8a3d', bomb: '#3fd8ff', speed: '#a6ff4d' } as const;
const TILE_COLORS: Record<string, string> = { wall: '#5e4a6e', block: '#c46b3a', water: '#1f7fae', floor: '#d9c7a0' };

const base = import.meta.env.BASE_URL;
const images = new Map<string, HTMLImageElement>();

function img (path: string): HTMLImageElement | null
{
    let im = images.get(path);
    if (!im)
    {
        im = new Image();
        im.src = `${base}assets/${path}`;
        images.set(path, im);
    }
    return im.complete && im.naturalWidth > 0 ? im : null;
}

export class Attract
{
    private runner: Runner | null = null;
    private raf = 0;
    private last = 0;
    private acc = 0;
    private restartIn = 0;
    private round = 0;
    private readonly ctx: CanvasRenderingContext2D | null;
    private readonly still: boolean;

    constructor (private readonly canvas: HTMLCanvasElement)
    {
        canvas.width = RULES.cols * T;
        canvas.height = RULES.rows * T;
        this.ctx = canvas.getContext('2d');
        this.still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    get running (): boolean { return this.raf !== 0; }

    start (): void
    {
        if (this.raf || !this.ctx) return;
        if (!this.runner) this.newRound();
        if (this.still)
        {
            // Movimento reduzido: só uma imagem parada de uma rodada em andamento.
            for (let i = 0; i < 900 && !this.runner!.state.over; i++) this.runner!.step(RULES.stepMs, []);
            const draw = () => { this.draw(); this.raf = 0; };
            this.raf = requestAnimationFrame(draw);
            // Redesenha quando a arte terminar de carregar.
            setTimeout(() => { if (!document.hidden) requestAnimationFrame(() => this.draw()); }, 600);
            return;
        }
        this.last = performance.now();
        const loop = (now: number) =>
        {
            this.tick(Math.min(100, now - this.last));
            this.last = now;
            this.draw();
            this.raf = requestAnimationFrame(loop);
        };
        this.raf = requestAnimationFrame(loop);
    }

    stop (): void
    {
        if (this.raf) cancelAnimationFrame(this.raf);
        this.raf = 0;
    }

    private newRound (): void
    {
        const arena = ARENAS[this.round++ % ARENAS.length];
        const seed = (Date.now() ^ (this.round * 7919)) >>> 0;
        this.runner = createRunner(arenaGrid(arena.id), CHARACTERS.slice(0, 4).map((c) => ({ characterId: c.id, name: c.name, kind: 'bot' as const })), {
            seed,
            difficulty: 'afiado',
            // Rodadas curtas: a morte súbita começa logo e a vitrine sempre tem final.
            rules: { matchMs: 50_000, suddenDeathMs: 22_000 },
        });
        this.canvas.dataset.arena = arena.id;
        this.restartIn = 0;
    }

    private tick (dt: number): void
    {
        const r = this.runner!;
        if (r.state.over)
        {
            this.restartIn += dt;
            if (this.restartIn > 2500) this.newRound();
            return;
        }
        this.acc += dt;
        let guard = 10;
        while (this.acc >= RULES.stepMs && guard-- > 0 && !r.state.over)
        {
            r.step(RULES.stepMs, []);
            this.acc -= RULES.stepMs;
        }
    }

    private draw (): void
    {
        const ctx = this.ctx;
        const s = this.runner?.state;
        if (!ctx || !s) return;
        ctx.imageSmoothingEnabled = false;
        const tiles = img(`arenas/${this.canvas.dataset.arena}.png`);
        const fx = img('fx.png');
        const bomb = img('bomb.png');
        const g = s.grid;
        const now = performance.now();

        for (let y = 0; y < g.rows; y++)
        {
            for (let x = 0; x < g.cols; x++)
            {
                const t = tileAt(g, x, y);
                const glyph = g.glyphs[idx(g, x, y)];
                let frame: number = (x * 7 + y * 13) % 5 === 0 ? ARENA_FRAME.floorB : ARENA_FRAME.floorA;
                if (t === 'water') frame = (x + y + Math.floor(now / 600)) % 2 ? ARENA_FRAME.waterA : ARENA_FRAME.waterB;
                else if (glyph === '=' && t === 'floor') frame = ARENA_FRAME.bridge;
                if (tiles)
                {
                    ctx.drawImage(tiles, frame * T, 0, T, T, x * T, y * T, T, T);
                    if (t === 'wall' || t === 'block') ctx.drawImage(tiles, (t === 'wall' ? ARENA_FRAME.wall : ARENA_FRAME.block) * T, 0, T, T, x * T, y * T, T, T);
                }
                else
                {
                    ctx.fillStyle = TILE_COLORS[t];
                    ctx.fillRect(x * T, y * T, T, T);
                }
            }
        }

        for (const it of s.items.values())
        {
            ctx.fillStyle = '#14101e';
            ctx.fillRect(it.x * T + 3 * Z, it.y * T + 3 * Z, 10 * Z, 10 * Z);
            ctx.fillStyle = ITEM_COLORS[it.kind];
            ctx.fillRect(it.x * T + 5 * Z, it.y * T + 5 * Z, 6 * Z, 6 * Z);
        }
        for (const b of s.bombs)
        {
            const pulse = Math.floor(now / (b.fuseMs < 600 ? 80 : 200)) % 2;
            if (bomb) ctx.drawImage(bomb, pulse * BOMB_PX, 0, BOMB_PX, BOMB_PX, b.x * T, b.y * T, T, T);
            else { ctx.fillStyle = '#ff8a1f'; ctx.beginPath(); ctx.arc(b.x * T + T / 2, b.y * T + T / 2, T / 3, 0, Math.PI * 2); ctx.fill(); }
        }
        this.drawFighters(ctx, s, fx, now);
        for (const fl of s.flames.values())
        {
            ctx.globalAlpha = Math.min(1, fl.ms / (s.rules.flameMs * 0.5));
            if (fx) ctx.drawImage(fx, FX.flameCenter * FX_PX, 0, FX_PX, FX_PX, fl.x * T, fl.y * T, T, T);
            else { ctx.fillStyle = '#ffb347'; ctx.fillRect(fl.x * T, fl.y * T, T, T); }
            ctx.globalAlpha = 1;
        }
    }

    private drawFighters (ctx: CanvasRenderingContext2D, s: MatchState, fx: HTMLImageElement | null, now: number): void
    {
        const order = s.fighters.filter((f) => f.alive).sort((a, b) => (a.y + (a.ty - a.y) * a.progress) - (b.y + (b.ty - b.y) * b.progress));
        for (const f of order)
        {
            // Mesmo enquadramento de ArenaScene.syncFighter, em unidades × Z.
            const cx = ((f.x + (f.tx - f.x) * f.progress) * 16 + 8) * Z;
            const feet = ((f.y + (f.ty - f.y) * f.progress) * 16 + 8 + 6) * Z;
            if (fx) ctx.drawImage(fx, FX.shadow * FX_PX, 0, FX_PX, FX_PX, cx - T / 2, feet - T / 2, T, T);
            const sheet = img(`fighters/${f.characterId}.png`);
            const step = isMoving(f) ? 1 + (Math.floor(now / 130) % 2) : 0;
            const frame = (f.facing === 'up' ? 3 : f.facing === 'down' ? 0 : 6) + step;
            const top = feet + Z - FIGHTER_H;
            if (!sheet)
            {
                ctx.fillStyle = CHARACTERS.find((c) => c.id === f.characterId)?.color ?? '#fff';
                ctx.fillRect(cx - 5 * Z, feet - 16 * Z, 10 * Z, 15 * Z);
                continue;
            }
            ctx.save();
            ctx.translate(cx, 0);
            if (f.facing === 'left') ctx.scale(-1, 1);
            ctx.drawImage(sheet, frame * FIGHTER_W, 0, FIGHTER_W, FIGHTER_H, -FIGHTER_W / 2, top, FIGHTER_W, FIGHTER_H);
            ctx.restore();
        }
    }
}
