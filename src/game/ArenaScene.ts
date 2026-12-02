import Phaser from 'phaser';
import type { BlastAxis } from '../core/blast';
import { idx, tileAt } from '../core/grid';
import { isMoving, settleAfterEnd, type Fighter, type MatchEvent } from '../core/match';
import { SLOT_STYLES, type SlotStyle } from '../content/characters';
import type { Session } from '../app/session';
import { ARENA_FRAME, BOMB_KEY, FIGHTER_WORLD, FX, FX_KEY, TILE, ZOOM, arenaKey, fighterKey } from './assets';

const REDUCED_MOTION = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Profundidade por linha da grade, para personagens altos sobreporem a fileira de cima. */
const depthFor = (rowPx: number, layer: number) => rowPx * 10 + layer;

interface FighterView {
    sprite: Phaser.GameObjects.Sprite;
    shadow: Phaser.GameObjects.Image;
    badge: Phaser.GameObjects.Graphics;
    gone: boolean;
}

interface BombView { orb: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image; phase: number }

export function drawSymbol (g: Phaser.GameObjects.Graphics, style: SlotStyle, size: number): void
{
    const h = size / 2;
    g.clear();
    g.lineStyle(1, 0x14101e, 1);
    g.fillStyle(style.colorNum, 1);
    switch (style.symbol)
    {
        case 'triangle':
            g.fillTriangle(0, -h, h, h, -h, h);
            g.strokeTriangle(0, -h, h, h, -h, h);
            break;
        case 'circle':
            g.fillCircle(0, 0, h);
            g.strokeCircle(0, 0, h);
            break;
        case 'square':
            g.fillRect(-h, -h, size, size);
            g.strokeRect(-h, -h, size, size);
            break;
        case 'diamond':
        {
            const d = h + 1;
            g.fillTriangle(0, -d, d, 0, -d, 0);
            g.fillTriangle(0, d, d, 0, -d, 0);
            g.beginPath();
            g.moveTo(0, -d);
            g.lineTo(d, 0);
            g.lineTo(0, d);
            g.lineTo(-d, 0);
            g.closePath();
            g.strokePath();
            break;
        }
    }
}

export class ArenaScene extends Phaser.Scene
{
    private session!: Session;
    private acc = 0;
    private waters: Phaser.GameObjects.Image[] = [];
    private blocks = new Map<number, Phaser.GameObjects.Image>();
    private bombs = new Map<number, BombView>();
    private flames = new Map<number, Phaser.GameObjects.Image>();
    private views: FighterView[] = [];
    private clock = 0;

    constructor ()
    {
        super('arena');
    }

    init (data: { session: Session }): void
    {
        this.session = data.session;
        this.acc = 0;
        this.clock = 0;
        this.waters = [];
        this.blocks = new Map();
        this.bombs = new Map();
        this.flames = new Map();
        this.views = [];
    }

    create (): void
    {
        const s = this.session.state;
        const g = s.grid;
        const tiles = arenaKey(this.session.config.arena);
        // Entorno do cenário cobrindo toda a tela em volta da arena (sem faixas vazias).
        this.addSurroundings(tiles, g.cols, g.rows);
        // Enquadramento: maior tamanho inteiro de casa que cabe na área; refeito a cada redimensionamento.
        this.fitCamera();
        this.scale.on(Phaser.Scale.Events.RESIZE, this.fitCamera, this);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.fitCamera, this));

        for (let y = 0; y < g.rows; y++)
        {
            for (let x = 0; x < g.cols; x++)
            {
                const px = x * TILE;
                const py = y * TILE;
                const t = tileAt(g, x, y);
                const glyph = g.glyphs[idx(g, x, y)];
                if (t === 'water')
                {
                    const w = this.add.image(px, py, tiles, (x + y) % 2 ? ARENA_FRAME.waterA : ARENA_FRAME.waterB).setOrigin(0).setScale(1 / ZOOM).setDepth(0);
                    this.waters.push(w);
                    continue;
                }
                // Caminho/ponte; o início sobre o caminho também é desenhado como caminho.
                const nearPath = /[1-4]/.test(glyph) && [[1, 0], [-1, 0], [0, 1], [0, -1]]
                    .some(([dx, dy]) => g.glyphs[idx(g, x + dx, y + dy)] === '=' && tileAt(g, x + dx, y + dy) === 'floor');
                if (glyph === '=' || nearPath)
                {
                    // Na arena em pé, a ponte/passarela gira junto com o mapa.
                    this.add.image(px + TILE / 2, py + TILE / 2, tiles, ARENA_FRAME.bridge).setScale(1 / ZOOM)
                        .setAngle(this.session.vertical ? 90 : 0).setDepth(0);
                    continue;
                }
                const alt = (x * 7 + y * 13) % 5 === 0;
                this.add.image(px, py, tiles, alt ? ARENA_FRAME.floorB : ARENA_FRAME.floorA).setOrigin(0).setScale(1 / ZOOM).setDepth(0);
                if (t === 'wall') this.add.image(px, py, tiles, ARENA_FRAME.wall).setOrigin(0).setScale(1 / ZOOM).setDepth(depthFor(y, 1));
                if (t === 'block')
                {
                    const b = this.add.image(px + TILE / 2, py + TILE / 2, tiles, ARENA_FRAME.block).setScale(1 / ZOOM).setDepth(depthFor(y, 1));
                    this.blocks.set(idx(g, x, y), b);
                }
            }
        }

        // Marca discreta dos pontos de início em uso, na cor de cada lutador.
        s.fighters.forEach((f) =>
        {
            const sp = { x: f.x, y: f.y };
            const style = SLOT_STYLES[f.slot];
            const ring = this.add.graphics().setDepth(1);
            ring.lineStyle(1, style.colorNum, 0.55);
            ring.strokeRect(sp.x * TILE + 1.5, sp.y * TILE + 1.5, TILE - 3, TILE - 3);
        });

        for (const f of s.fighters)
        {
            const style = SLOT_STYLES[f.slot];
            const shadow = this.add.image(0, 0, FX_KEY, FX.shadow).setDepth(2);
            const sprite = this.add.sprite(0, 0, fighterKey(f.characterId), 0).setOrigin(0.5, 1).setScale(1 / ZOOM);
            const badge = this.add.graphics();
            drawSymbol(badge, style, 5);
            this.views.push({ sprite, shadow, badge, gone: false });
        }

        this.syncAll();
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.session.onEvents = null; });
    }

    /**
     * Câmera: casa com tamanho inteiro de pixels (sem frestas entre tiles), o maior que
     * caiba na área; a grade 15 × 11 fica centralizada e o entorno preenche o resto.
     */
    fitCamera (): void
    {
        const g = this.session.state.grid;
        const cam = this.cameras.main;
        const w = this.scale.width;
        const h = this.scale.height;
        cam.setSize(w, h);
        const tilePx = Math.max(4, Math.floor(Math.min(w / g.cols, h / g.rows)));
        cam.setZoom(tilePx / TILE).centerOn((g.cols * TILE) / 2, (g.rows * TILE) / 2);
    }

    /** Textura do entorno espelhada 2 × 2 (emenda sem costura) repetida em volta da arena. */
    private addSurroundings (tiles: string, cols: number, rows: number): void
    {
        const key = `${tiles}:entorno`;
        if (!this.textures.exists(key))
        {
            const frame = this.textures.getFrame(tiles, ARENA_FRAME.outside);
            const src = frame?.source.image as CanvasImageSource | undefined;
            const n = frame ? frame.cutWidth : TILE * ZOOM;
            const canvas = document.createElement('canvas');
            canvas.width = n * 2;
            canvas.height = n * 2;
            const ctx = canvas.getContext('2d')!;
            for (const [fx, fy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]])
            {
                ctx.save();
                ctx.translate(fx < 0 ? n * 2 : 0, fy < 0 ? n * 2 : 0);
                ctx.scale(fx, fy);
                if (src && frame) ctx.drawImage(src, frame.cutX, frame.cutY, n, n, 0, 0, n, n);
                else { ctx.fillStyle = '#1f3a5a'; ctx.fillRect(0, 0, n, n); }
                ctx.restore();
            }
            this.textures.addCanvas(key, canvas);
        }
        // Margem par de casas (o padrão espelhado repete a cada 2 casas e casa com a grade).
        const m = 40;
        this.add.tileSprite(-m * TILE, -m * TILE, (cols + 2 * m) * TILE * ZOOM, (rows + 2 * m) * TILE * ZOOM, key)
            .setOrigin(0).setScale(1 / ZOOM).setDepth(-1);
    }

    update (_time: number, delta: number): void
    {
        const dt = Math.min(delta, 100);
        this.clock += dt;
        const session = this.session;
        if (session.running && !session.state.over)
        {
            this.acc += dt * session.speed;
            const step = session.state.rules.stepMs;
            let guard = 60;
            while (this.acc >= step && guard-- > 0 && !session.state.over)
            {
                this.handle(session.step(step));
                this.acc -= step;
            }
        }
        if (session.state.over) settleAfterEnd(session.state, dt);
        this.syncAll();
    }

    // ---------------------------------------------------------------------

    private handle (events: MatchEvent[]): void
    {
        for (const e of events)
        {
            switch (e.type)
            {
                case 'block-destroyed': this.breakBlock(e.x, e.y); break;
                case 'eliminated': this.eliminate(e.fighterId, e.x, e.y); break;
                case 'explosion':
                    if (!REDUCED_MOTION) this.cameras.main.shake(120, 0.006);
                    break;
                default: break;
            }
        }
    }

    private breakBlock (x: number, y: number): void
    {
        const k = idx(this.session.state.grid, x, y);
        const b = this.blocks.get(k);
        if (!b) return;
        this.blocks.delete(k);
        if (REDUCED_MOTION)
        {
            b.destroy();
            return;
        }
        this.tweens.add({ targets: b, scale: 1.25 / ZOOM, alpha: 0, duration: 260, onComplete: () => b.destroy() });
        for (let i = 0; i < 6; i++)
        {
            const d = this.add.rectangle(b.x, b.y, 2, 2, i % 2 ? 0x6b4423 : 0xf0a070).setDepth(depthFor(y, 6));
            const a = (Math.PI * 2 * i) / 6;
            this.tweens.add({ targets: d, x: b.x + Math.cos(a) * 10, y: b.y + Math.sin(a) * 8 - 4, alpha: 0, duration: 380, onComplete: () => d.destroy() });
        }
    }

    private eliminate (id: number, x: number, y: number): void
    {
        const v = this.views[id];
        const f = this.session.state.fighters[id];
        if (!v || v.gone) return;
        v.gone = true;
        const style = SLOT_STYLES[f.slot];

        // Casa onde foi atingido: X na cor do jogador + símbolo, até o fim da rodada.
        const cx = x * TILE + TILE / 2;
        const cy = y * TILE + TILE / 2;
        const mark = this.add.image(cx, cy, FX_KEY, FX.mark).setTint(style.colorNum).setDepth(depthFor(y, 9));
        const sym = this.add.graphics().setPosition(cx + 5, cy - 5).setDepth(depthFor(y, 9));
        drawSymbol(sym, style, 4);
        if (!REDUCED_MOTION) this.tweens.add({ targets: mark, alpha: 0.55, duration: 450, yoyo: true, repeat: -1 });

        v.sprite.setFrame(9);
        v.badge.setVisible(false);
        v.shadow.setVisible(false);
        this.tweens.add({
            targets: v.sprite,
            alpha: 0,
            y: v.sprite.y - (REDUCED_MOTION ? 0 : 8),
            duration: 600,
            onComplete: () => v.sprite.setVisible(false),
        });
    }

    // ---------------------------------------------------------------------

    private syncAll (): void
    {
        const s = this.session.state;

        // Água anima trocando dois quadros.
        const wf = Math.floor(this.clock / 600) % 2;
        this.waters.forEach((w, i) => w.setFrame((i + wf) % 2 ? ARENA_FRAME.waterA : ARENA_FRAME.waterB));

        s.fighters.forEach((f, i) => this.syncFighter(f, this.views[i]));
        this.syncBombs();
        this.syncFlames();
    }

    private syncFighter (f: Fighter, v: FighterView | undefined): void
    {
        if (!v || v.gone) return;
        const px = (f.x + (f.tx - f.x) * f.progress) * TILE + TILE / 2;
        const py = (f.y + (f.ty - f.y) * f.progress) * TILE + TILE / 2;
        const feet = py + 6;
        v.shadow.setPosition(px, feet).setDepth(depthFor(py / TILE, 2));
        v.sprite.setPosition(px, feet + 1).setDepth(depthFor(py / TILE, 5));
        v.badge.setPosition(px, feet - FIGHTER_WORLD - 2).setDepth(depthFor(py / TILE, 7));

        const moving = isMoving(f) && this.session.running;
        // Dois quadros de passo alternados (lado: ilustrações de caminhada; frente/costas: balanço).
        const step = moving ? 1 + (Math.floor(this.clock / 130) % 2) : 0;
        let base = 0;
        let flip = false;
        if (f.facing === 'up') base = 3;
        else if (f.facing === 'right') base = 6;
        else if (f.facing === 'left') { base = 6; flip = true; }
        v.sprite.setFrame(base + step).setFlipX(flip);
    }

    private syncBombs (): void
    {
        const s = this.session.state;
        const fuse = s.rules.fuseMs;
        const alive = new Set<number>();
        for (const b of s.bombs)
        {
            alive.add(b.id);
            let view = this.bombs.get(b.id);
            const cx = b.x * TILE + TILE / 2;
            const cy = b.y * TILE + TILE / 2;
            if (!view)
            {
                const shadow = this.add.image(cx, cy + 6, FX_KEY, FX.shadow).setDepth(depthFor(b.y, 2));
                const orb = this.add.image(cx, cy, BOMB_KEY, 0).setDepth(depthFor(b.y, 4)).setScale(1 / ZOOM);
                view = { orb, shadow, phase: 0 };
                this.bombs.set(b.id, view);
            }
            // Pulsa cada vez mais rápido conforme o pavio acaba.
            const left = Math.max(0, b.fuseMs) / fuse;
            const freq = 3 + (1 - left) * 14;
            view.phase += (freq * Math.PI * 2 * Math.min(this.game.loop.delta, 100)) / 1000 * (this.session.running ? 1 : 0);
            const pulse = Math.sin(view.phase);
            view.orb.setFrame(pulse > 0 || left < 0.15 ? 1 : 0);
            view.orb.setScale((REDUCED_MOTION ? 1 : 1 + 0.12 * pulse * (1.4 - left)) / ZOOM);
            if (left < 0.25 && Math.floor(this.clock / 70) % 2 === 0) view.orb.setTint(0xffffff);
            else view.orb.clearTint();
        }
        for (const [id, view] of this.bombs)
        {
            if (alive.has(id)) continue;
            view.orb.destroy();
            view.shadow.destroy();
            this.bombs.delete(id);
        }
    }

    private syncFlames (): void
    {
        const s = this.session.state;
        for (const [k, fl] of s.flames)
        {
            let img = this.flames.get(k);
            if (!img)
            {
                img = this.add.image(fl.x * TILE + TILE / 2, fl.y * TILE + TILE / 2, FX_KEY, FX.flameCenter).setDepth(depthFor(fl.y, 8));
                this.flames.set(k, img);
            }
            const { frame, angle } = this.flameLook(fl.x, fl.y, fl.axis, fl.tip);
            img.setFrame(frame).setAngle(angle);
            img.setAlpha(Math.min(1, fl.ms / (s.rules.flameMs * 0.5)));
            if (!REDUCED_MOTION)
            {
                const flick = 0.92 + 0.08 * Math.sin((this.clock + k * 37) / 30);
                if (fl.axis === 'center') img.setScale(flick);
                else img.setScale(1, flick);
            }
        }
        for (const [k, img] of this.flames)
        {
            if (s.flames.has(k)) continue;
            img.destroy();
            this.flames.delete(k);
        }
    }

    private flameLook (x: number, y: number, axis: BlastAxis, tip: boolean): { frame: number; angle: number }
    {
        if (axis === 'center') return { frame: FX.flameCenter, angle: 0 };
        const fl = this.session.state.flames;
        const g = this.session.state.grid;
        const has = (cx: number, cy: number) => fl.has(idx(g, cx, cy));
        if (!tip) return { frame: FX.flameArm, angle: axis === 'h' ? 0 : 90 };
        if (axis === 'h') return { frame: FX.flameTip, angle: has(x - 1, y) ? 0 : 180 };
        return { frame: FX.flameTip, angle: has(x, y - 1) ? 90 : -90 };
    }
}
