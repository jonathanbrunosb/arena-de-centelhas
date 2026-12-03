import Phaser from 'phaser';
import { blastCells, type BlastAxis } from '../core/blast';
import { escapeHint } from '../core/bot';
import { idx, tileAt } from '../core/grid';
import { closingTimes, isMoving, settleAfterEnd, type Fighter, type ItemKind, type MatchEvent } from '../core/match';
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

/** Cor de cada item: a mesma usada no placar (alcance, esfera, velocidade). */
export const ITEM_COLORS: Readonly<Record<ItemKind, number>> = { range: 0xff8a3d, bomb: 0x3fd8ff, speed: 0xa6ff4d };

/** Ícone do item desenhado com primitivas (cabe numa casa de 16 px, nítido no pixel art). */
function drawItem (g: Phaser.GameObjects.Graphics, kind: ItemKind): void
{
    const c = ITEM_COLORS[kind];
    g.clear();
    g.fillStyle(0x14101e, 0.9);
    g.fillRoundedRect(-6, -6, 12, 12, 3);
    g.lineStyle(1, c, 1);
    g.strokeRoundedRect(-6, -6, 12, 12, 3);
    g.fillStyle(c, 1);
    if (kind === 'range')
    {
        // Cruz: o raio cresce nas quatro direções.
        g.fillRect(-1, -4, 2, 8);
        g.fillRect(-4, -1, 8, 2);
    }
    else if (kind === 'bomb')
    {
        g.fillCircle(0, 1, 3);
        g.fillStyle(0xffffff, 0.9);
        g.fillRect(-1, -1, 1, 1);
        g.fillStyle(c, 1);
        g.fillRect(1, -4, 1, 2);
    }
    else
    {
        // Dupla seta: mais velocidade.
        g.fillTriangle(-4, -3, -1, 0, -4, 3);
        g.fillTriangle(0, -3, 3, 0, 0, 3);
    }
}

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
    private items = new Map<number, Phaser.GameObjects.Graphics>();
    private warn!: Phaser.GameObjects.Graphics;
    /** Casas que cada esfera ativa vai atingir (alcance visível, inclusive com itens). */
    private reach!: Phaser.GameObjects.Graphics;
    /** Quantas casas o alcance está marcando agora (lido pelos testes). */
    reachCells = 0;
    /** Rota de fuga sugerida aos humanos que estão dentro de um alcance. */
    private hint!: Phaser.GameObjects.Graphics;
    /** Casas da dica de fuga desenhada agora (lido pelos testes). */
    hintCells = 0;
    /** Caminho da dica do jogador 1 (lido pelos testes). */
    hintPath: { x: number; y: number }[] = [];
    private hintAt = -1;
    private clock = 0;
    /** Câmera lenta da última queda: fração da velocidade visual (1 = normal). */
    private slow = 1;
    private lastHit: { x: number; y: number } | null = null;
    /** Espíritos da vingança (dupla), por id do lutador. */
    private ghosts = new Map<number, { sprite: Phaser.GameObjects.Sprite; ring: Phaser.GameObjects.Graphics; badge: Phaser.GameObjects.Graphics; px: number; py: number }>();
    /** Esferas arremessadas que ainda estão no ar: id → origem do arco. */
    private throws = new Map<number, { x: number; y: number }>();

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
        this.items = new Map();
        this.views = [];
        this.slow = 1;
        this.lastHit = null;
        this.ghosts = new Map();
        this.throws = new Map();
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

        this.warn = this.add.graphics().setDepth(depthFor(g.rows, 0));
        // Abaixo de blocos, lutadores e esferas; acima do piso.
        this.reach = this.add.graphics().setDepth(0.5);
        // Acima do piso e do alcance, abaixo de blocos e lutadores.
        this.hint = this.add.graphics().setDepth(0.6);
        // A câmera lenta da rodada anterior não pode vazar para esta (o zoom vem de fitCamera).
        this.tweens.timeScale = 1;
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
        if (session.state.over) settleAfterEnd(session.state, dt * this.slow);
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
                case 'eliminated':
                    this.eliminate(e.fighterId, e.x, e.y);
                    this.lastHit = { x: e.x, y: e.y };
                    break;
                case 'match-over':
                    if (this.lastHit && !(e.result.kind === 'draw' && e.result.reason === 'timeout')) this.climax(this.lastHit);
                    break;
                case 'item-picked': this.burst(e.x, e.y, ITEM_COLORS[e.kind], 'up'); break;
                case 'item-burned': this.burst(e.x, e.y, 0x8a7a99, 'out'); break;
                case 'cell-closed': this.closeCell(e.x, e.y); break;
                case 'ghost-joined': this.addGhost(e.fighterId); break;
                case 'revenge-throw': this.throws.set(e.bombId, { x: e.fromX, y: e.fromY }); break;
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

    /**
     * Fim da rodada por eliminação: câmera lenta e zoom na casa da última queda.
     * Sem clarão nem tremor: efeitos de tela inteira atrapalham a leitura da arena
     * (regra do jogo: a câmera só se move no enquadramento e neste zoom final).
     * O resultado aparece depois (App espera ~1,7 s).
     */
    private climax (c: { x: number; y: number }): void
    {
        if (REDUCED_MOTION) return;
        const cam = this.cameras.main;
        const cx = c.x * TILE + TILE / 2;
        const cy = c.y * TILE + TILE / 2;
        this.slow = 0.3;
        this.tweens.timeScale = 0.3;
        cam.zoomTo(cam.zoom * 2.2, 650, 'Sine.easeOut');
        cam.pan(cx, cy, 650, 'Sine.easeOut');
        // Anel de impacto que se expande devagar.
        const ring = this.add.circle(cx, cy, 4).setStrokeStyle(1, 0xffffff, 1).setDepth(depthFor(c.y, 9));
        this.tweens.add({ targets: ring, scale: 4, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
    }

    /** Vingança: o eliminado reaparece translúcido na moldura, com o símbolo da sua cor. */
    private addGhost (id: number): void
    {
        const f = this.session.state.fighters[id];
        const style = SLOT_STYLES[f.slot];
        const sprite = this.add.sprite(0, 0, fighterKey(f.characterId), 0).setOrigin(0.5, 1).setScale(1 / ZOOM)
            .setAlpha(0).setTint(0xbfe6ff).setDepth(depthFor(this.session.state.grid.rows, 1));
        const ring = this.add.graphics().setDepth(depthFor(this.session.state.grid.rows, 0));
        const badge = this.add.graphics().setDepth(depthFor(this.session.state.grid.rows, 2));
        drawSymbol(badge, style, 5);
        const g = this.session.state.ghosts.get(id);
        const c = g ? this.session.state.track[g.k] : { x: f.x, y: f.y };
        const px = c.x * TILE + TILE / 2;
        const py = c.y * TILE + TILE / 2;
        this.ghosts.set(id, { sprite, ring, badge, px, py });
        this.tweens.add({ targets: sprite, alpha: 0.85, duration: REDUCED_MOTION ? 0 : 500, delay: REDUCED_MOTION ? 0 : 500 });
    }

    private syncGhosts (): void
    {
        const s = this.session.state;
        for (const [id, v] of this.ghosts)
        {
            const g = s.ghosts.get(id);
            if (!g) continue;
            const c = s.track[g.k];
            const tx = c.x * TILE + TILE / 2;
            const ty = c.y * TILE + TILE / 2;
            // Desliza até a casa da borda (o estado anda casa a casa).
            const a = REDUCED_MOTION ? 1 : 0.35;
            v.px += (tx - v.px) * a;
            v.py += (ty - v.py) * a;
            const bob = REDUCED_MOTION ? 0 : Math.sin(this.clock / 260 + id) * 1.5;
            const feet = v.py + 6 + bob;
            v.sprite.setPosition(v.px, feet);
            // Na borda de cima o símbolo iria para fora da tela: fica abaixo dos pés.
            v.badge.setPosition(v.px, c.y === 0 ? feet + 5 : feet - FIGHTER_WORLD - 2);
            const ready = g.cooldownMs <= 0 && !s.over;
            const fv = { x: Math.sign(c.x === 0 ? 1 : c.x === s.grid.cols - 1 ? -1 : 0), y: Math.sign(c.y === 0 ? 1 : c.y === s.grid.rows - 1 ? -1 : 0) };
            v.ring.clear();
            if (ready)
            {
                // Vez pronta: seta pulsando para dentro da arena.
                const pulse = REDUCED_MOTION ? 1 : 0.6 + 0.4 * Math.sin(this.clock / 120);
                const color = SLOT_STYLES[s.fighters[id].slot].colorNum;
                v.ring.lineStyle(1.5, color, pulse);
                v.ring.strokeCircle(v.px, v.py, 7);
                const ax = v.px + fv.x * 10;
                const ay = v.py + fv.y * 10;
                v.ring.fillStyle(color, pulse);
                v.ring.fillTriangle(ax + fv.x * 3, ay + fv.y * 3, ax - fv.y * 3, ay + fv.x * 3, ax + fv.y * 3, ay - fv.x * 3);
            }
            else if (!s.over)
            {
                // Recarregando: arco que se completa até a próxima vez.
                const frac = 1 - Math.max(0, g.cooldownMs) / s.rules.revengeCooldownMs;
                v.ring.lineStyle(1, 0xffffff, 0.45);
                v.ring.beginPath();
                v.ring.arc(v.px, v.py, 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, frac));
                v.ring.strokePath();
            }
        }
    }

    /** Esfera de vingança voando da borda até onde cai, em arco. */
    private arc (orb: Phaser.GameObjects.Image, shadow: Phaser.GameObjects.Image, x0: number, y0: number, x1: number, y1: number): void
    {
        const depth = orb.depth;
        orb.setPosition(x0, y0).setDepth(depthFor(this.session.state.grid.rows, 3));
        shadow.setAlpha(0);
        const t = { p: 0 };
        this.tweens.add({
            targets: t,
            p: 1,
            duration: 280,
            ease: 'Sine.easeIn',
            onUpdate: () =>
            {
                const lift = Math.sin(Math.PI * t.p) * 14;
                orb.setPosition(x0 + (x1 - x0) * t.p, y0 + (y1 - y0) * t.p - lift);
                shadow.setPosition(x0 + (x1 - x0) * t.p, y0 + (y1 - y0) * t.p + 6).setAlpha(t.p);
            },
            onComplete: () =>
            {
                orb.setPosition(x1, y1).setDepth(depth);
                shadow.setPosition(x1, y1 + 6).setAlpha(1);
            },
        });
    }

    /** Brilho curto: item coletado (sobe) ou queimado (espalha). */
    private burst (x: number, y: number, color: number, how: 'up' | 'out'): void
    {
        const cx = x * TILE + TILE / 2;
        const cy = y * TILE + TILE / 2;
        if (REDUCED_MOTION) return;
        if (how === 'up')
        {
            const ring = this.add.circle(cx, cy, 6).setStrokeStyle(1, color, 1).setDepth(depthFor(y, 9));
            this.tweens.add({ targets: ring, scale: 2, alpha: 0, duration: 320, onComplete: () => ring.destroy() });
        }
        for (let i = 0; i < 5; i++)
        {
            const d = this.add.rectangle(cx, cy, 2, 2, color).setDepth(depthFor(y, 9));
            const a = (Math.PI * 2 * i) / 5;
            const ty = how === 'up' ? cy - 10 - (i % 2) * 3 : cy + Math.sin(a) * 7;
            this.tweens.add({ targets: d, x: cx + Math.cos(a) * (how === 'up' ? 4 : 8), y: ty, alpha: 0, duration: 360, onComplete: () => d.destroy() });
        }
    }

    /** Morte súbita: a casa vira parede, que cai de cima. */
    private closeCell (x: number, y: number): void
    {
        const g = this.session.state.grid;
        const k = idx(g, x, y);
        this.blocks.get(k)?.destroy();
        this.blocks.delete(k);
        const tiles = arenaKey(this.session.config.arena);
        const wall = this.add.image(x * TILE, y * TILE, tiles, ARENA_FRAME.wall).setOrigin(0).setScale(1 / ZOOM).setDepth(depthFor(y, 1));
        if (REDUCED_MOTION) return;
        wall.setY(y * TILE - 10).setAlpha(0.2);
        this.tweens.add({
            targets: wall,
            y: y * TILE,
            alpha: 1,
            duration: 140,
            ease: 'Quad.easeIn',
        });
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
        this.syncReach();
        this.syncHint();
        this.syncFlames();
        this.syncItems();
        this.syncWarning();
        this.syncGhosts();
    }

    private syncItems (): void
    {
        const s = this.session.state;
        for (const [k, it] of s.items)
        {
            let g = this.items.get(k);
            if (!g)
            {
                g = this.add.graphics().setDepth(depthFor(it.y, 3));
                drawItem(g, it.kind);
                this.items.set(k, g);
            }
            const bob = REDUCED_MOTION ? 0 : Math.round(Math.sin((this.clock + k * 53) / 220));
            g.setPosition(it.x * TILE + TILE / 2, it.y * TILE + TILE / 2 + bob);
        }
        for (const [k, g] of this.items)
        {
            if (s.items.has(k)) continue;
            g.destroy();
            this.items.delete(k);
        }
    }

    /** Casas que fecham no próximo segundo e meio piscam em vermelho. */
    private syncWarning (): void
    {
        const s = this.session.state;
        this.warn.clear();
        if (!s.suddenDeath || s.over) return;
        const blink = REDUCED_MOTION || Math.floor(this.clock / 120) % 2 === 0;
        for (const [k, t] of closingTimes(s, 1500))
        {
            const x = k % s.grid.cols;
            const y = (k - x) / s.grid.cols;
            const a = 0.2 + 0.5 * (1 - t / 1500);
            this.warn.fillStyle(0xff3b3b, blink ? a : a * 0.5);
            this.warn.fillRect(x * TILE, y * TILE, TILE, TILE);
        }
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

    /**
     * Alcance de cada esfera desenhado no chão: um véu fraco nas casas atingidas,
     * que fica mais forte conforme o pavio acaba. Usa a mesma regra do raio
     * (blastCells), então já conta itens de alcance, paredes, blocos e água.
     */
    /**
     * Dica de fuga: quando um humano está dentro do alcance de alguma esfera,
     * pontilha o caminho até a casa segura mais próxima e marca o destino.
     * Recalcula a cada 100 ms (barato: busca em largura na grade).
     */
    private syncHint (): void
    {
        const s = this.session.state;
        if (this.clock - this.hintAt < 100 && this.hintAt >= 0) return;
        this.hintAt = this.clock;
        const g = this.hint;
        g.clear();
        this.hintCells = 0;
        this.hintPath = [];
        if (s.over || s.bombs.length === 0) return;
        for (const f of s.fighters)
        {
            if (f.kind !== 'human' || !f.alive) continue;
            const path = escapeHint(s, f);
            if (!path || path.length === 0) continue;
            this.hintCells += path.length;
            if (f.id === 0) this.hintPath = path;
            const color = SLOT_STYLES[f.slot].colorNum;
            const pts = [{ x: (f.tx + 0.5) * TILE, y: (f.ty + 0.5) * TILE }, ...path.map((c) => ({ x: (c.x + 0.5) * TILE, y: (c.y + 0.5) * TILE }))];
            // Pontos pequenos ao longo do caminho.
            for (let i = 1; i < pts.length; i++)
            {
                const a = pts[i - 1];
                const b = pts[i];
                for (let t = 0.25; t <= 1; t += 0.25)
                {
                    g.fillStyle(0x14101e, 0.9);
                    g.fillCircle(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 1.9);
                    g.fillStyle(color, 1);
                    g.fillCircle(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 1.2);
                }
            }
            // Destino: anel na cor do jogador.
            const end = pts[pts.length - 1];
            g.lineStyle(2, 0x14101e, 0.9);
            g.strokeCircle(end.x, end.y, 5.5);
            g.lineStyle(1.5, color, 1);
            g.strokeCircle(end.x, end.y, 5.5);
        }
    }

    private syncReach (): void
    {
        const s = this.session.state;
        const g = this.reach;
        g.clear();
        this.reachCells = 0;
        if (s.over || s.bombs.length === 0) return;
        const fuse = s.rules.fuseMs;
        const strength = new Map<number, { x: number; y: number; a: number }>();
        for (const b of s.bombs)
        {
            const left = Math.max(0, b.fuseMs) / fuse;
            const a = 0.3 + 0.3 * (1 - left);
            for (const c of blastCells(s.grid, b).cells)
            {
                const k = idx(s.grid, c.x, c.y);
                const prev = strength.get(k);
                if (!prev || prev.a < a) strength.set(k, { x: c.x, y: c.y, a });
            }
        }
        this.reachCells = strength.size;
        for (const { x, y, a } of strength.values())
        {
            // Vermelho com moldura escura + borda clara: contrasta com areia, grama, mármore e água.
            g.fillStyle(0xe0282e, a);
            g.fillRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
            g.lineStyle(1, 0x2a0a10, 0.85);
            g.strokeRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
            g.lineStyle(1, 0xffe08a, 0.95);
            g.strokeRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
        }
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
                const from = this.throws.get(b.id);
                if (from)
                {
                    this.throws.delete(b.id);
                    if (!REDUCED_MOTION) this.arc(orb, shadow, from.x * TILE + TILE / 2, from.y * TILE + TILE / 2, cx, cy);
                }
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
