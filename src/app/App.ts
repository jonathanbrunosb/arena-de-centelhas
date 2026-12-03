import type Phaser from 'phaser';
import { DIFFICULTIES, type Difficulty } from '../core/bot';
import type { Dir } from '../core/types';
import type { Fighter, HitCause, MatchEvent, MatchResult } from '../core/match';
import { ARENAS, arenaById, arenaGrid, chooseLayout } from '../content/arenas';
import { CHARACTERS, SLOT_STYLES, characterById } from '../content/characters';
import { BASE_URL } from '../game/assets';
import { Attract } from './attract';
import { Sfx } from './audio';
import { PadReader, rumble, type PadFrame } from './gamepad';
import { LADDER, currentStep, ladderConfig, normalizeLadder, recordLadder, type LadderProgress, type LadderStep } from './ladder';
import { createSeries, pips, recordSeriesRound, scoreLine, winsNeeded, type BestOf, type Series } from './series';
import { InputHub } from './input';
import { Session, botRange, type MatchConfig, type Mode } from './session';
import { dailyChallenge, dailyConfig, dayKey, dayLabel, recordDaily, type DailyChallenge, type DailyRecord } from './daily';
import { mmss, shareOrCopy, shareText } from './share';
import { EMPTY_STATS, recordRound, streakLine, type Outcome, type Stats } from './stats';
import { load, save } from './storage';

type Screen = 'title' | 'setup' | 'game';
type Phase = 'idle' | 'countdown' | 'playing' | 'paused' | 'over';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

/** Configuração de quem joga pela primeira vez: bots Calmos para a estreia não ser frustrante. */
const DEFAULT_CONFIG: MatchConfig = { mode: 'solo', p1: 'ivo', p2: 'nacre', arena: 'ilha', bots: 'calmo', botCount: 3, bestOf: 1 };

const REDUCED_MOTION = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const TILE_COLORS: Record<string, string> = { wall: '#5e4a6e', block: '#c46b3a', water: '#1f7fae', floor: '#d9c7a0' };

function cellName (x: number, y: number): string
{
    return `${String.fromCharCode(64 + x)}${y}`;
}

function clock (ms: number): string
{
    const s = Math.ceil(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class App
{
    private screen: Screen = 'title';
    private phase: Phase = 'idle';
    private readonly input = new InputHub();
    private readonly sfx = new Sfx();
    private game: Phaser.Game | null = null;
    private fitCanvas: ((game: Phaser.Game, parent: HTMLElement) => void) | null = null;
    private gameReady: Promise<void> | null = null;
    private session: Session | null = null;
    private config: MatchConfig = load('config', DEFAULT_CONFIG);
    private lastSecond = -1;
    /** Derrubadas por lutador na rodada atual (para o resultado). */
    private kills: number[] = [];
    private lastHits = new Map<number, { cause: HitCause; by: number | null; revenge: boolean; chain: number; chainOwners: number[] }>();
    private stats: Stats = load('stats', { ...EMPTY_STATS });
    /** Desafio do dia em andamento (null = partida montada pelo jogador). */
    private daily: DailyChallenge | null = null;
    private dailyRec: DailyRecord | null = load<DailyRecord | null>('daily', null);
    /** Configuração da rodada atual (a do desafio ou a do formulário). */
    private active: MatchConfig = this.config;
    private lastShare = '';
    private readonly attract = new Attract($<HTMLCanvasElement>('#attract'));
    /** Controles conectados (API Gamepad). */
    private readonly pads = new PadReader();
    /** Série melhor de 3/5 em andamento (null = rodada única ou desafio do dia). */
    private series: Series | null = null;
    /** Escada: degrau em jogo (índice) e o próximo, se a última vitória liberou/permitiu avançar. */
    private ladderAt: number | null = null;
    private ladderNext: number | null = null;
    private ladder: LadderProgress = normalizeLadder(load<Partial<LadderProgress> | null>('ladder', null));
    private fastForwarded = false;
    private padIndexes: number[] = [];
    private padRaf = 0;
    private navRepeat = { dir: '', at: 0 };
    private timers: number[] = [];
    private readonly speed = Math.min(10, Math.max(1, Number(new URLSearchParams(location.search).get('vel')) || 1));
    private readonly touch: boolean;

    constructor ()
    {
        const coarse = matchMedia('(pointer: coarse)').matches;
        const anyFine = matchMedia('(any-pointer: fine)').matches;
        this.touch = coarse || ('ontouchstart' in window && !anyFine);
        document.documentElement.classList.toggle('touch', this.touch);
        document.documentElement.classList.toggle('coarse-only', this.touch && !anyFine);
        this.sfx.setMuted(load('prefs', { muted: false }).muted);

        this.buildSetup();
        this.bind();
        this.renderMute();
        this.renderTitleStats();
        this.show('title');
        if (new URLSearchParams(location.search).has('desafio')) $('#btn-daily').focus();
        this.bindGamepads();
        this.exposeDebug();
    }

    // ------------------------------------------------------------------
    // Telas

    private show (screen: Screen): void
    {
        this.screen = screen;
        $('#scr-title').hidden = screen !== 'title';
        $('#scr-setup').hidden = screen !== 'setup';
        $('#scr-game').hidden = screen !== 'game';
        if (screen === 'title' && !document.hidden) this.attract.start();
        else this.attract.stop();
        if (screen === 'title')
        {
            this.renderTitleStats();
            this.renderDaily();
            this.renderLadder();
            $('#btn-play').focus();
        }
        if (screen === 'setup')
        {
            const checked = document.querySelector<HTMLInputElement>('#setup-form input[name="mode"]:checked');
            checked?.focus();
        }
    }

    private buildSetup (): void
    {
        const charCard = (name: string, id: string, label: string, tagline: string) =>
            `<label class="opt"><input type="radio" name="${name}" value="${id}" />` +
            `<span><img class="portrait" src="${BASE_URL}assets/fighters/${id}-retrato.png" alt="" loading="lazy" /><b>${label}</b><small>${tagline}</small></span></label>`;

        for (const group of ['p1', 'p2'])
        {
            $(`.chars[data-name="${group}"]`).innerHTML = CHARACTERS.map((c) => charCard(group, c.id, c.name, c.tagline)).join('');
        }

        $('.arenas').innerHTML = ARENAS.map((a) =>
            `<label class="opt"><input type="radio" name="arena" value="${a.id}" />` +
            `<span><canvas class="minimap" data-arena="${a.id}" width="15" height="11" aria-hidden="true"></canvas><b>${a.name}</b><small>${a.blurb}</small></span></label>`).join('');
        document.querySelectorAll<HTMLCanvasElement>('canvas.minimap').forEach((cv) =>
        {
            const g = arenaGrid(cv.dataset.arena!);
            const ctx = cv.getContext('2d');
            if (!ctx) return;
            g.tiles.forEach((t, i) =>
            {
                ctx.fillStyle = g.glyphs[i] === '=' ? arenaById(cv.dataset.arena!).pathColor : TILE_COLORS[t];
                ctx.fillRect(i % g.cols, Math.floor(i / g.cols), 1, 1);
            });
            g.spawns.forEach((s, i) =>
            {
                ctx.fillStyle = SLOT_STYLES[i].color;
                ctx.fillRect(s.x, s.y, 1, 1);
            });
        });

        $('.bots').innerHTML = (Object.keys(DIFFICULTIES) as Difficulty[]).map((d) =>
            `<label class="opt"><input type="radio" name="bots" value="${d}" /><span><b>${DIFFICULTIES[d].label}</b>` +
            `<small>${d === 'calmo' ? 'Reagem devagar' : d === 'atento' ? 'Equilibrados' : 'Rápidos e ousados'}</small></span></label>`).join('');

        document.querySelectorAll<HTMLElement>('.slot-tag').forEach((el) =>
        {
            el.style.setProperty('--c', SLOT_STYLES[Number(el.dataset.slot)].color);
        });

        if (document.documentElement.classList.contains('coarse-only'))
        {
            // No celular só existe o solo: a escolha de modo nem aparece.
            $('#fs-mode').hidden = true;
            if (this.config.mode === 'local') this.config.mode = 'solo';
        }
        this.applyConfigToForm();
    }

    private applyConfigToForm (): void
    {
        const c = this.config;
        const set = (name: string, value: string) =>
        {
            const el = document.querySelector<HTMLInputElement>(`#setup-form input[name="${name}"][value="${value}"]`)
                ?? document.querySelector<HTMLInputElement>(`#setup-form input[name="${name}"]`);
            if (el) el.checked = true;
        };
        set('mode', c.mode);
        set('p1', c.p1);
        set('p2', c.p2);
        set('arena', c.arena);
        set('bots', c.bots);
        set('botCount', String(c.botCount));
        set('bestOf', String(c.bestOf ?? 1));
        this.syncModeFields();
    }

    private readForm (): MatchConfig
    {
        const v = (name: string) => document.querySelector<HTMLInputElement>(`#setup-form input[name="${name}"]:checked`)?.value;
        return {
            mode: (v('mode') as Mode) ?? 'solo',
            p1: v('p1') ?? CHARACTERS[0].id,
            p2: v('p2') ?? CHARACTERS[1].id,
            arena: v('arena') ?? ARENAS[0].id,
            bots: (v('bots') as Difficulty) ?? 'calmo',
            botCount: Number(v('botCount') ?? 3),
            bestOf: (Number(v('bestOf') ?? 1) as BestOf),
        };
    }

    private syncModeFields (): void
    {
        const form = this.readForm();
        $('#grp-p2').hidden = form.mode !== 'local';

        // Quantidade de bots válida para o modo: solo 1–3, dupla 0–2 (sempre 2 a 4 lutadores).
        const { min, max } = botRange(form.mode);
        const radios = [...document.querySelectorAll<HTMLInputElement>('#setup-form input[name="botCount"]')];
        for (const r of radios)
        {
            const n = Number(r.value);
            r.disabled = n < min || n > max;
            (r.closest('label') as HTMLElement).hidden = r.disabled;
        }
        const wanted = Math.min(max, Math.max(min, form.botCount));
        const target = radios.find((r) => Number(r.value) === wanted);
        if (target && !target.checked) target.checked = true;
        $('#grp-level').hidden = wanted === 0;
        $('#setup-summary').textContent = this.summary({ ...form, botCount: wanted });
    }

    /** Uma linha que descreve a partida montada (sem repetir as opções). */
    private summary (c: MatchConfig): string
    {
        const people = c.mode === 'local'
            ? `${characterById(c.p1).name} (J1) e ${characterById(c.p2).name} (J2)`
            : `Você com ${characterById(c.p1).name}`;
        const bots = c.botCount === 0 ? '' : ` + ${c.botCount} ${c.botCount === 1 ? 'bot' : 'bots'} ${DIFFICULTIES[c.bots].label.toLowerCase()}`;
        const format = (c.bestOf ?? 1) > 1 ? ` · melhor de ${c.bestOf}` : '';
        return `${people}${bots}, todos contra todos · ${arenaById(c.arena).name}${format}`;
    }

    // ------------------------------------------------------------------
    // Eventos

    private bind (): void
    {
        // Áudio só depois de uma interação (Safari/Chrome móveis).
        const unlock = () => this.sfx.unlock();
        // Mudanças de tamanho chegam em rajadas (barra do navegador animando, rotação):
        // espera a tela assentar e refaz o enquadramento uma vez só.
        let fitTimer = 0;
        const refreshArena = () =>
        {
            window.clearTimeout(fitTimer);
            fitTimer = window.setTimeout(() => { if (this.game && this.fitCanvas) this.fitCanvas(this.game, $('#arena-host')); }, 150);
        };
        window.addEventListener('pointerdown', unlock, { capture: true });
        // Notebook com tela sensível ao toque: mostra os controles no primeiro toque.
        window.addEventListener('pointerdown', (e) =>
        {
            if (e.pointerType !== 'touch' || document.documentElement.classList.contains('touch')) return;
            document.documentElement.classList.add('touch');
            this.renderHint();
            refreshArena();
        }, { capture: true });
        window.addEventListener('keydown', unlock, { capture: true });

        $('#btn-play').addEventListener('click', () => { this.sfx.play('click'); this.show('setup'); });
        $('#btn-daily').addEventListener('click', () =>
        {
            this.sfx.play('click');
            this.daily = dailyChallenge(dayKey(new Date()));
            this.series = null;
            this.ladderAt = null;
            void this.startMatch();
        });
        $('#btn-share').addEventListener('click', () => void this.share());
        $('#btn-ladder').addEventListener('click', () =>
        {
            this.sfx.play('click');
            this.daily = null;
            this.series = null;
            this.ladderAt = currentStep(this.ladder);
            void this.startMatch();
        });
        $('#btn-back').addEventListener('click', () => this.show('title'));

        const form = $<HTMLFormElement>('#setup-form');
        form.addEventListener('change', () => this.syncModeFields());
        form.addEventListener('submit', (e) =>
        {
            e.preventDefault();
            this.config = this.readForm();
            this.daily = null;
            this.series = null;
            this.ladderAt = null;
            save('config', this.config);
            this.sfx.play('click');
            void this.startMatch();
        });
        form.addEventListener('keydown', (e) =>
        {
            if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT')
            {
                e.preventDefault();
                form.requestSubmit();
            }
        });

        $('#btn-pause').addEventListener('click', () => this.pause('Partida pausada.'));
        $('#btn-mute').addEventListener('click', () => this.toggleMute());
        $('#btn-resume').addEventListener('click', () => this.resume());
        $('#btn-restart').addEventListener('click', () => void this.startMatch());
        $('#btn-quit').addEventListener('click', () => this.quitToMenu('title'));
        $('#btn-rematch').addEventListener('click', () =>
        {
            // Série decidida: "Nova série" zera o placar (e sorteia outros bots).
            if (this.series?.champion != null) this.series = null;
            if (this.ladderAt !== null && this.ladderNext !== null) this.ladderAt = this.ladderNext;
            void this.startMatch();
        });
        $('#btn-change').addEventListener('click', () => this.quitToMenu('setup'));
        $('#btn-menu').addEventListener('click', () => this.quitToMenu('title'));

        this.input.attachTouch($('#pad'), $('#bomb-btn'));

        window.addEventListener('keydown', (e) =>
        {
            // Enter segurado (bomba do jogador 2) não deve acionar botões de menu.
            if (e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return; }
            if (e.key === 'Escape')
            {
                if (this.screen === 'setup') { e.preventDefault(); this.show('title'); return; }
                if (this.screen === 'game')
                {
                    e.preventDefault();
                    if (this.phase === 'playing' || this.phase === 'countdown') this.pause('Partida pausada.');
                    else if (this.phase === 'paused') this.resume();
                }
                return;
            }
            if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !e.altKey)
            {
                const t = e.target as HTMLElement;
                if (t.tagName !== 'INPUT' || (t as HTMLInputElement).type === 'radio') this.toggleMute();
            }
        });

        // Perda de foco: limpa entradas; troca de aba ou de app: pausa (retomar é ação explícita).
        window.addEventListener('blur', () =>
        {
            this.input.clear();
            this.pause('A janela perdeu o foco.');
        });
        document.addEventListener('visibilitychange', () =>
        {
            if (!document.hidden && this.screen === 'title') this.attract.start();
            if (document.hidden)
            {
                this.attract.stop();
                this.input.clear();
                this.pause('Você saiu da aba.');
            }
        });
        window.addEventListener('pagehide', () => this.pause('Você saiu da página.'));

        const refresh = refreshArena;
        window.addEventListener('resize', refresh);
        window.addEventListener('orientationchange', () => { this.input.clear(); setTimeout(refresh, 250); });
        if ('ResizeObserver' in window) new ResizeObserver(refresh).observe($('#arena-wrap'));
    }

    // ------------------------------------------------------------------
    // Controles (gamepad)

    private bindGamepads (): void
    {
        window.addEventListener('gamepadconnected', () => this.startPadLoop());
        window.addEventListener('gamepaddisconnected', () => this.startPadLoop());
        // Alguns navegadores só anunciam o controle depois do primeiro botão; checa logo de cara também.
        this.startPadLoop();
    }

    private startPadLoop (): void
    {
        if (this.padRaf) return;
        const loop = () =>
        {
            this.padRaf = 0;
            const frames = this.pads.read();
            this.onPadsChanged(frames);
            if (frames.length > 0)
            {
                this.handlePads(frames);
                this.padRaf = requestAnimationFrame(loop);
            }
        };
        loop();
    }

    private onPadsChanged (frames: PadFrame[]): void
    {
        const now = frames.map((f) => f.index);
        const before = this.padIndexes;
        if (now.length === before.length && now.every((v, i) => v === before[i])) return;
        this.padIndexes = now;
        document.documentElement.classList.toggle('has-pad', now.length > 0);
        if (now.length > before.length)
        {
            const n = now.length;
            const who = n === 1 ? 'Jogador 1' : n === 2 ? 'Jogador 2' : 'sem lugar (até 2 controles)';
            this.toast(`🎮 Controle ${n} conectado · ${who}`);
            this.sfx.play('click');
            this.pads.settle();
        }
        else
        {
            this.toast('🎮 Controle desconectado');
            if (this.phase === 'playing') this.pause('Um controle foi desconectado.');
        }
        this.updateModeAvailability();
        this.renderHint();
        $('#keys-hint').textContent = now.length > 0
            ? '🎮 Direcional navega · A confirma · B volta · Start pausa'
            : 'Enter confirma · Tab navega · Esc pausa';
    }

    /** Em aparelhos sem teclado, a dupla aparece quando há dois controles. */
    private updateModeAvailability (): void
    {
        if (!document.documentElement.classList.contains('coarse-only')) return;
        const can = this.padIndexes.length >= 2;
        $('#fs-mode').hidden = !can;
        if (!can && this.config.mode === 'local')
        {
            this.config.mode = 'solo';
            if (this.screen === 'setup') this.applyConfigToForm();
        }
        this.syncModeFields();
    }

    private handlePads (frames: PadFrame[]): void
    {
        const inMatch = this.screen === 'game' && (this.phase === 'playing' || this.phase === 'countdown');
        if (inMatch)
        {
            // Partida: controle 1 → Jogador 1 e controle 2 → Jogador 2 (no solo, qualquer controle move o jogador).
            const two = this.active.mode === 'local';
            const slots: { dir: Dir | null; bomb: boolean }[] = [{ dir: null, bomb: false }, { dir: null, bomb: false }];
            for (const f of frames)
            {
                const slot = two ? f.order : 0;
                if (slot > 1) continue;
                slots[slot].dir ??= f.snap.dir;
                slots[slot].bomb ||= f.down.has('a');
                if (f.down.has('start'))
                {
                    this.pause('Partida pausada.');
                    return;
                }
            }
            slots.forEach((v, i) => this.input.setPad(i, v.dir, v.bomb));
            return;
        }

        // Menus e janelas: navegação pelo foco.
        for (const f of frames)
        {
            if (f.down.size === 0 && !f.snap.dir) continue;
            document.documentElement.classList.add('pad-nav');
            if (f.down.has('start') || (f.down.has('b') && this.phase === 'paused'))
            {
                if (this.phase === 'paused') { this.resume(); return; }
            }
            if (f.down.has('b'))
            {
                if (this.screen === 'setup') this.show('title');
                return;
            }
            if (f.down.has('a') || f.down.has('start'))
            {
                const el = document.activeElement as HTMLElement | null;
                if (el && el !== document.body) el.click();
                return;
            }
            const dir = f.snap.dir;
            const t = performance.now();
            if (!dir) { this.navRepeat.dir = ''; continue; }
            const fresh = this.navRepeat.dir !== dir;
            if (fresh || t >= this.navRepeat.at)
            {
                this.navRepeat = { dir, at: t + (fresh ? 380 : 140) };
                this.moveFocus(dir === 'up' || dir === 'left' ? -1 : 1);
            }
            return;
        }
    }

    /** Foco para o próximo/anterior elemento clicável da tela ou janela visível. */
    private moveFocus (step: number): void
    {
        const overlay = ['#ov-result', '#ov-pause'].map((q) => $(q)).find((el) => !el.hidden);
        const scope = overlay ?? $(`#scr-${this.screen}`);
        const items = [...scope.querySelectorAll<HTMLElement>('button, input, a[href]')]
            .filter((el) => !(el as HTMLButtonElement).disabled && el.offsetParent !== null && !el.closest('[hidden]'));
        if (items.length === 0) return;
        const i = items.indexOf(document.activeElement as HTMLElement);
        const next = items[(i === -1 ? 0 : (i + step + items.length) % items.length)];
        next.focus();
        next.scrollIntoView({ block: 'nearest' });
    }

    private toast (text: string): void
    {
        const el = $('#toast');
        el.textContent = text;
        el.hidden = false;
        window.clearTimeout(Number(el.dataset.t || 0));
        el.dataset.t = String(window.setTimeout(() => { el.hidden = true; }, 2600));
    }

    /** Vibra o controle do jogador (solo: todos os controles). */
    private rumbleFor (fighterId: number | null, strong: number, weak: number, ms: number): void
    {
        if (this.padIndexes.length === 0) return;
        const two = this.active.mode === 'local';
        this.padIndexes.forEach((index, order) =>
        {
            if (fighterId === null || (two ? order === fighterId : fighterId === 0)) rumble(index, strong, weak, ms);
        });
    }

    private toggleMute (): void
    {
        this.sfx.setMuted(!this.sfx.muted);
        save('prefs', { muted: this.sfx.muted });
        this.renderMute();
    }

    private renderMute (): void
    {
        const b = $('#btn-mute');
        b.textContent = this.sfx.muted ? '🔇' : '🔊';
        b.setAttribute('aria-pressed', String(this.sfx.muted));
        b.setAttribute('aria-label', this.sfx.muted ? 'Ativar som' : 'Silenciar');
    }

    // ------------------------------------------------------------------
    // Partida

    private async ensureGame (): Promise<Phaser.Game>
    {
        if (!this.game)
        {
            const { createGame, fitCanvas } = await import('../game/createGame');
            this.fitCanvas = fitCanvas;
            this.game = createGame($('#arena-host'));
            const game = this.game;
            this.gameReady = new Promise((resolve) =>
            {
                if (game.registry.get('assets-ready')) resolve();
                else game.events.once('assets-ready', () => resolve());
            });
        }
        await this.gameReady;
        return this.game;
    }

    private clearTimers (): void
    {
        this.timers.forEach((t) => clearTimeout(t));
        this.timers = [];
    }

    private later (ms: number, fn: () => void): void
    {
        this.timers.push(window.setTimeout(fn, ms));
    }

    async startMatch (): Promise<void>
    {
        this.clearTimers();
        this.input.clear();
        this.input.enabled = false;
        const step = this.ladderAt !== null ? LADDER[this.ladderAt] : null;
        const config = this.daily ? dailyConfig(this.daily, this.config.p1) : step ? ladderConfig(step, this.config.p1) : this.config;
        this.ladderNext = null;
        this.active = config;
        this.input.twoPlayers = config.mode === 'local';
        $('#ov-pause').hidden = true;
        $('#ov-result').hidden = true;
        this.show('game');
        this.phase = 'countdown';

        const seed = this.daily ? this.daily.seed : (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
        // Arena em pé (11 × 15) quando a área de jogo é mais alta que larga.
        const area = $('#arena-wrap').getBoundingClientRect();
        const bestOf = this.daily ? 1 : (config.bestOf ?? 1);
        if (bestOf === 1) this.series = null;
        const rosterSeed = bestOf > 1 ? this.series?.rosterSeed ?? ((Math.random() * 2 ** 32) >>> 0) : undefined;
        const layout = chooseLayout(area.width, area.height);
        const session = new Session(config, this.input, seed, layout.vertical, rosterSeed, layout.cols);
        if (bestOf > 1 && !this.series) this.series = createSeries(bestOf as BestOf, session.state.fighters.length, rosterSeed!);
        session.speed = this.speed;
        session.onEvents = (ev) => this.onEvents(ev);
        this.session = session;
        this.lastSecond = -1;
        this.kills = session.state.fighters.map(() => 0);
        this.fastForwarded = false;
        this.lastHits.clear();
        this.renderHud();
        this.renderHint();
        $('#arena-wrap').style.background = arenaById(config.arena).sky;
        $('#arena-host').focus({ preventScroll: true });

        const game = await this.ensureGame();
        if (this.session !== session) return;
        game.scene.stop('arena');
        game.scene.start('arena', { session });
        game.resume();
        requestAnimationFrame(() => this.fitCanvas?.(game, $('#arena-host')));

        if (this.daily) this.banner(`Desafio de ${dayLabel(this.daily.key)}`, `${arenaById(config.arena).name} · 3 bots ${DIFFICULTIES[config.bots].label.toLowerCase()}`);
        else if (step) this.banner(`Degrau ${step.n} de ${LADDER.length}`, this.stepText(step));
        else if (this.series) this.banner(`Rodada ${this.series.played + 1} · melhor de ${this.series.bestOf}`, this.series.played === 0 ? `Vence quem levar ${winsNeeded(this.series.bestOf)} rodadas` : `Placar ${scoreLine(this.series)}`);
        else this.banner('Prepare-se!', this.touch ? 'Direcional move · botão da esfera solta' : 'Solte a esfera e fuja do raio');
        this.later(1100, () =>
        {
            if (this.session !== session || this.phase !== 'countdown') return;
            this.banner('Já!');
            this.sfx.play('go');
            this.run();
            this.later(500, () => this.banner(null));
        });
    }

    private run (): void
    {
        if (!this.session) return;
        this.phase = 'playing';
        this.pads.settle();
        this.session.running = true;
        this.input.enabled = true;
        this.tickHud();
    }

    pause (why: string): void
    {
        if (this.screen !== 'game' || !this.session) return;
        if (this.phase !== 'playing' && this.phase !== 'countdown') return;
        this.clearTimers();
        this.banner(null);
        this.phase = 'paused';
        this.session.running = false;
        this.input.enabled = false;
        this.input.clear();
        $('#pause-why').textContent = why;
        $('#ov-pause').hidden = false;
        $('#btn-resume').focus();
    }

    resume (): void
    {
        if (this.phase !== 'paused' || !this.session) return;
        $('#ov-pause').hidden = true;
        $('#arena-host').focus({ preventScroll: true });
        this.input.clear();
        this.run();
    }

    private quitToMenu (to: 'title' | 'setup'): void
    {
        this.clearTimers();
        this.daily = null;
        this.series = null;
        this.ladderAt = null;
        this.phase = 'idle';
        this.input.enabled = false;
        this.input.clear();
        if (this.session) this.session.running = false;
        this.session = null;
        this.banner(null);
        $('#ov-pause').hidden = true;
        $('#ov-result').hidden = true;
        if (this.game)
        {
            this.game.scene.stop('arena');
            this.game.pause();
        }
        if (to === 'setup') this.applyConfigToForm();
        this.show(to);
    }

    private onEvents (events: MatchEvent[]): void
    {
        for (const e of events)
        {
            switch (e.type)
            {
                case 'bomb-placed': this.sfx.play('drop'); break;
                case 'explosion':
                    this.sfx.play('boom');
                    this.rumbleFor(null, 0.2, 0.5, 90);
                    break;
                case 'eliminated':
                    this.sfx.play('out');
                    this.lastHits.set(e.fighterId, { cause: e.cause, by: e.by, revenge: !!e.revenge, chain: e.chain ?? 1, chainOwners: e.chainOwners ?? [] });
                    if (this.session?.state.fighters[e.fighterId]?.kind === 'human') this.rumbleFor(e.fighterId, 1, 1, 380);
                    this.fastForwardIfSpectating();
                    if (e.by !== null && e.by !== e.fighterId) this.kills[e.by] = (this.kills[e.by] ?? 0) + 1;
                    this.renderHud();
                    break;
                case 'item-picked':
                    this.sfx.play('pick');
                    this.renderHud();
                    break;
                case 'sudden-death':
                    this.sfx.play('alarm');
                    this.banner('Morte súbita!', 'A arena se fecha e o pavio encurta: vá para o centro');
                    this.later(1800, () => { if (this.phase === 'playing') this.banner(null); });
                    break;
                case 'cell-closed': this.sfx.play('thud'); break;
                case 'ghost-joined':
                {
                    const f = this.session?.state.fighters[e.fighterId];
                    if (!f || this.session?.state.over) break;
                    this.sfx.play('ghost');
                    const keys = e.fighterId === 0 ? 'WASD anda pela borda · Espaço arremessa' : 'Setas andam pela borda · Enter arremessa';
                    this.banner(`${f.name}: vingança!`, keys);
                    this.later(2200, () => { if (this.phase === 'playing') this.banner(null); });
                    this.renderHud();
                    break;
                }
                case 'revenge-throw': this.sfx.play('whoosh'); break;
                case 'match-over': this.finish(e.result); break;
                default: break;
            }
        }
    }

    /**
     * Série: se não sobrou humano em jogo (nem espírito da vingança), os bots
     * decidem a rodada em velocidade 3× para ninguém ficar esperando.
     */
    private fastForwardIfSpectating (): void
    {
        const s = this.session?.state;
        if (!this.series || !s || s.over) return;
        if (s.fighters.some((f) => f.kind === 'human' && f.alive) || s.ghosts.size > 0) return;
        if (this.fastForwarded) return;
        this.fastForwarded = true;
        this.session!.speed *= 3;
        this.banner('Você caiu', 'Acelerando até alguém levar o ponto');
        this.later(1600, () => { if (this.phase === 'playing') this.banner(null); });
    }

    private finish (result: MatchResult): void
    {
        this.phase = 'over';
        this.input.enabled = false;
        this.input.clear();
        if (this.session) this.session.running = false;
        this.renderHud();
        const session = this.session;
        // Espera o fim da câmera lenta da última queda (ver ArenaScene.climax).
        const climax = !REDUCED_MOTION && !(result.kind === 'draw' && result.reason === 'timeout');
        this.later(climax ? 1700 : 900, () =>
        {
            if (this.session !== session || !session) return;
            this.showResult(result, session);
        });
    }

    private showResult (result: MatchResult, session: Session): void
    {
        const s = session.state;
        const humans = s.fighters.filter((f) => f.kind === 'human');
        let title = 'Empate!';
        let sub = '';
        let sound: 'win' | 'lose' | 'draw' = 'draw';

        if (result.kind === 'win')
        {
            const w = s.fighters[result.winnerId];
            if (w.kind === 'human')
            {
                title = humans.length > 1 ? `${w.name} venceu!` : 'Vitória!';
                sound = 'win';
            }
            else
            {
                title = humans.length > 1 ? `${characterById(w.characterId).name} venceu` : 'Derrota';
                sound = humans.length > 1 ? 'draw' : 'lose';
            }
            sub = `${SLOT_STYLES[w.slot].glyph} ${w.name} foi o último de pé.`;
        }
        else if (result.kind === 'draw')
        {
            sub = result.reason === 'timeout' ? 'O tempo acabou com mais de um lutador de pé.' : 'Ninguém ficou de pé.';
        }
        else
        {
            title = humans.length > 1 ? 'Vocês caíram!' : 'Você caiu!';
            sub = `De pé: ${result.survivors.map((id) => s.fighters[id].name).join(', ')}.`;
            sound = 'lose';
        }
        if (this.series)
        {
            this.series = recordSeriesRound(this.series, result.kind === 'win' ? result.winnerId : null);
            const ser = this.series;
            const nameOf = (id: number) => (s.fighters[id].kind === 'human' ? s.fighters[id].name : characterById(s.fighters[id].characterId).name);
            if (ser.champion !== null)
            {
                const champ = s.fighters[ser.champion];
                const human = champ.kind === 'human';
                title = humans.length === 1 ? (human ? 'Você venceu a série!' : 'Série perdida') : `${nameOf(ser.champion)} vence a série!`;
                sound = human ? 'win' : humans.length === 1 ? 'lose' : 'draw';
                sub = `Melhor de ${ser.bestOf} decidida em ${ser.played} rodada${ser.played > 1 ? 's' : ''} · ${scoreLine(ser)}`;
            }
            else
            {
                title = `Rodada ${ser.played}: ${title.replace(/!$/, '')}`;
            }
        }
        this.renderSeries(session);
        this.sfx.play(sound);
        if (this.daily) this.renderDailyResult(result, session);
        else if (this.ladderAt !== null) this.renderLadderResult(result, session);
        else this.renderStreak(result, session);
        this.prepareShare(result, session);

        const order = [...s.fighters].sort((a, b) =>
        {
            if (a.alive !== b.alive) return a.alive ? -1 : 1;
            return (b.eliminatedAtMs ?? 0) - (a.eliminatedAtMs ?? 0);
        });
        $('#result-list').innerHTML = order.map((f) =>
        {
            const st = SLOT_STYLES[f.slot];
            const who = f.kind === 'human' ? characterById(f.characterId).name : 'bot';
            const k = this.kills[f.id] ?? 0;
            const ko = k > 0 ? ` · ${k} derrubada${k > 1 ? 's' : ''}` : '';
            const where = f.alive
                ? (result.kind === 'win' && result.winnerId === f.id ? 'Venceu' : 'De pé') + ko
                : `✖ ${this.causeText(session, f.id)} em ${cellName(f.hitCell!.x, f.hitCell!.y)} · ${clock(f.eliminatedAtMs ?? 0)}${ko}`;
            return `<li style="--c:${st.color}"><span class="sym" aria-label="${st.label}">${st.glyph}</span><b>${f.name}</b><small>${who}</small><span class="where">${where}</span></li>`;
        }).join('');

        this.drawResultMap(session);
        $('#result-h').textContent = title;
        $('#result-sub').textContent = sub;
        $('#ov-result').hidden = false;
        $('#result-h').focus();
        // Pequena espera antes de focar a revanche: evita que Enter/Espaço segurados disparem o botão.
        this.later(600, () => { if (!$('#ov-result').hidden) $('#btn-rematch').focus(); });
    }

    /** Quem derrubou quem: dá história à rodada (e à revanche). */
    private causeText (session: Session, id: number): string
    {
        const ev = this.lastHits.get(id);
        if (!ev) return 'Atingido';
        if (ev.cause === 'closed') return 'Esmagado pela arena';
        if (ev.by === null) return 'Atingido';
        // Reação em cadeia com esferas de mais de um lutador: a culpa é compartilhada.
        const others = ev.chainOwners.filter((o) => o !== id);
        if (ev.chain > 1 && others.length > 0)
        {
            const mine = ev.chainOwners.includes(id) ? ', a sua incluída' : '';
            return `Na cadeia de ${ev.chain} esferas${mine}`;
        }
        if (ev.by === id) return ev.chain > 1 ? `Pelas próprias esferas (cadeia de ${ev.chain})` : 'Pela própria esfera';
        const o = session.state.fighters[ev.by];
        return `Por ${o.kind === 'human' ? o.name : characterById(o.characterId).name}${ev.revenge ? ' (vingança)' : ''}`;
    }

    /** Solo: sequência de vitórias e recorde (guardados no aparelho). */
    private stepText (st: LadderStep): string
    {
        const lvl = DIFFICULTIES[st.bots].label.toLowerCase();
        return `${st.botCount} ${st.botCount === 1 ? `bot ${lvl.replace(/s$/, '')}` : `bots ${lvl}`} · ${arenaById(st.arena).name}`;
    }

    /** Escada: registra a tentativa, avisa o que foi liberado e ajusta o botão principal. */
    private renderLadderResult (result: MatchResult, session: Session): void
    {
        const i = this.ladderAt!;
        const st = LADDER[i];
        const won = this.humanWon(result, session);
        const rec = recordLadder(this.ladder, i, won, session.state.elapsedMs);
        this.ladder = rec.progress;
        save('ladder', this.ladder);
        const el = $('#result-streak');
        const best = this.ladder.best[i];
        let line: string;
        if (rec.justCompleted) line = `Escada completa! Você venceu os ${LADDER.length} degraus`;
        else if (rec.advanced) line = `Degrau ${st.n} vencido! Liberado o degrau ${st.n + 1}: ${this.stepText(LADDER[i + 1])}`;
        else if (won) line = `Degrau ${st.n} vencido em ${mmss(session.state.elapsedMs)}${best !== null && best < session.state.elapsedMs ? ` · melhor ${mmss(best)}` : ''}`;
        else line = `Degrau ${st.n} de ${LADDER.length} · ${this.stepText(st)} · tente de novo`;
        el.textContent = line;
        el.classList.toggle('best', rec.advanced || rec.justCompleted);
        el.hidden = false;
        if (rec.justCompleted) this.sfx.play('record');
        this.ladderNext = won && i < LADDER.length - 1 ? i + 1 : null;
        $('#btn-rematch').textContent = this.ladderNext !== null ? 'Próximo degrau' : won ? 'Jogar de novo' : 'Tentar de novo';
    }

    /** Botão da escada na tela inicial: degrau atual e progresso. */
    private renderLadder (): void
    {
        const i = currentStep(this.ladder);
        const st = LADDER[i];
        const done = this.ladder.best.filter((b) => b !== null).length;
        const bar = LADDER.map((_, k) => (this.ladder.best[k] !== null ? '▰' : '▱')).join('');
        $('#ladder-info').textContent = `Degrau ${st.n} de ${LADDER.length} · ${this.stepText(st)}`;
        $('#ladder-status').textContent = this.ladder.completed ? `${bar} · 🏆 escada completa` : `${bar} · ${done} de ${LADDER.length} vencidos`;
        $('#btn-ladder').setAttribute('aria-label', `Escada de dificuldade: degrau ${st.n} de ${LADDER.length}, ${this.stepText(st)}, ${done} vencidos`);
    }

    /** Placar da série no resultado e texto do botão principal. */
    private renderSeries (session: Session): void
    {
        const el = $('#result-series');
        const btn = $('#btn-rematch');
        const ser = this.series;
        el.hidden = !ser;
        btn.textContent = !ser ? 'Revanche' : ser.champion !== null ? 'Nova série' : 'Próxima rodada';
        if (!ser) return;
        el.innerHTML = session.state.fighters.map((f) =>
        {
            const st = SLOT_STYLES[f.slot];
            const name = f.kind === 'human' ? f.name : characterById(f.characterId).name;
            const champ = ser.champion === f.id ? ' champ' : '';
            return `<span class="sp${champ}" style="--c:${st.color}"><b>${st.glyph} ${name}</b> <i aria-label="${ser.wins[f.id]} de ${winsNeeded(ser.bestOf)} vitórias">${pips(ser, f.id)}</i></span>`;
        }).join('');
    }

    private renderStreak (result: MatchResult, session: Session): void
    {
        const el = $('#result-streak');
        el.hidden = true;
        el.classList.remove('best');
        if (session.config.mode !== 'solo') return;
        // Numa série, a sequência conta séries vencidas (só quando a série termina).
        if (this.series && this.series.champion === null) return;
        const me = session.state.fighters.find((f) => f.kind === 'human');
        let outcome: Outcome = 'draw';
        if (this.series) outcome = this.series.champion === me?.id ? 'win' : 'loss';
        else if (result.kind === 'win') outcome = result.winnerId === me?.id ? 'win' : 'loss';
        else if (result.kind === 'humans-out') outcome = 'loss';
        const rec = recordRound(this.stats, outcome);
        this.stats = rec.stats;
        save('stats', this.stats);
        const line = streakLine(rec, outcome);
        if (!line) return;
        el.textContent = line;
        el.classList.toggle('best', rec.newBest);
        el.hidden = false;
        if (rec.newBest) this.sfx.play('record');
    }

    private humanWon (result: MatchResult, session: Session): boolean
    {
        return result.kind === 'win' && session.state.fighters[result.winnerId].kind === 'human';
    }

    private renderDailyResult (result: MatchResult, session: Session): void
    {
        const d = this.daily!;
        const won = this.humanWon(result, session);
        this.dailyRec = recordDaily(this.dailyRec, d.key, won, session.state.elapsedMs);
        save('daily', this.dailyRec);
        const r = this.dailyRec;
        const el = $('#result-streak');
        el.classList.toggle('best', won && r.bestMs === session.state.elapsedMs);
        el.textContent = won
            ? `Desafio de ${dayLabel(d.key)}: vitória em ${mmss(session.state.elapsedMs)} na tentativa ${r.attempts}` +
              (r.bestMs !== null && r.bestMs < session.state.elapsedMs ? ` · melhor ${mmss(r.bestMs)}` : '')
            : `Desafio de ${dayLabel(d.key)}: tentativa ${r.attempts}` +
              (r.bestMs !== null ? ` · melhor vitória ${mmss(r.bestMs)}` : ' · ainda sem vitória');
        el.hidden = false;
    }

    /** Texto para compartilhar: vitória de um humano ou qualquer resultado do desafio do dia. */
    private prepareShare (result: MatchResult, session: Session): void
    {
        const s = session.state;
        const won = this.humanWon(result, session);
        const btn = $<HTMLButtonElement>('#btn-share');
        $('#share-msg').textContent = '';
        btn.hidden = !won && !this.daily;
        if (btn.hidden) return;
        const me = won ? s.fighters[(result as { winnerId: number }).winnerId] : s.fighters.find((f) => f.kind === 'human')!;
        const order = [...s.fighters].sort((a, b) =>
        {
            if (a.alive !== b.alive) return a.alive ? -1 : 1;
            return (b.eliminatedAtMs ?? 0) - (a.eliminatedAtMs ?? 0);
        });
        const url = new URL(location.pathname, location.origin);
        if (this.daily) url.searchParams.set('desafio', this.daily.key);
        this.lastShare = shareText({
            won,
            elapsedMs: s.elapsedMs,
            kills: this.kills[me.id] ?? 0,
            items: me.items,
            arenaName: arenaById(session.config.arena).name,
            botCount: s.fighters.filter((f) => f.kind === 'bot').length,
            botLabel: DIFFICULTIES[session.config.bots].label,
            daily: this.daily && this.dailyRec ? { key: this.daily.key, attempt: this.dailyRec.attempts } : null,
            streak: !this.daily && session.config.mode === 'solo' ? this.stats.streak : 0,
            series: this.series?.champion != null ? `Série melhor de ${this.series.bestOf} · ${scoreLine(this.series)}` : null,
            ladder: this.ladderAt !== null ? `Escada: degrau ${LADDER[this.ladderAt].n} de ${LADDER.length}` : null,
            order: order.map((f) => ({
                slot: f.slot,
                state: !f.alive ? 'out' as const : result.kind === 'win' && result.winnerId === f.id ? 'won' as const : 'standing' as const,
            })),
            url: url.toString(),
        });
    }

    private async share (): Promise<void>
    {
        if (!this.lastShare) return;
        const how = await shareOrCopy(this.lastShare);
        const msg = how === 'copied' ? 'Texto copiado: cole onde quiser.' : how === 'shared' ? 'Compartilhado!' : 'Não deu para compartilhar aqui.';
        $('#share-msg').textContent = msg;
    }

    /** Botão do desafio do dia na tela inicial: arena, nível e situação de hoje. */
    private renderDaily (): void
    {
        const d = dailyChallenge(dayKey(new Date()));
        const r = this.dailyRec && this.dailyRec.key === d.key ? this.dailyRec : null;
        let status = 'Mesma partida para todos hoje';
        if (r?.bestMs != null) status = `✔ Vencido em ${mmss(r.bestMs)} · ${r.attempts} tentativa${r.attempts > 1 ? 's' : ''}`;
        else if (r) status = `${r.attempts} tentativa${r.attempts > 1 ? 's' : ''} · ainda sem vitória`;
        $('#daily-info').textContent = `${arenaById(d.arena).name} · 3 bots ${DIFFICULTIES[d.bots].label.toLowerCase()}`;
        $('#daily-status').textContent = status;
    }

    private renderTitleStats (): void
    {
        const el = $('#title-stats');
        const st = this.stats;
        el.hidden = st.played === 0;
        if (st.played === 0) return;
        const parts = [`${st.wins} vitória${st.wins === 1 ? '' : 's'} em ${st.played} rodada${st.played === 1 ? '' : 's'}`];
        if (st.best > 0) parts.push(`recorde ${st.best} seguida${st.best === 1 ? '' : 's'}`);
        if (st.streak > 0) parts.push(`sequência atual ${st.streak}`);
        el.textContent = parts.join(' · ');
    }

    /** Minimapa do resultado: estado final da grade + ✖ na cor de quem caiu. */
    private drawResultMap (session: Session): void
    {
        const cv = $<HTMLCanvasElement>('#result-map');
        const ctx = cv.getContext('2d');
        if (!ctx) return;
        const g = session.state.grid;
        const k = 10;
        cv.width = g.cols * k;
        cv.height = g.rows * k;
        g.tiles.forEach((t, i) =>
        {
            ctx.fillStyle = g.glyphs[i] === '=' ? arenaById(session.config.arena).pathColor : TILE_COLORS[t];
            ctx.fillRect((i % g.cols) * k, Math.floor(i / g.cols) * k, k, k);
        });
        for (const f of session.state.fighters)
        {
            const st = SLOT_STYLES[f.slot];
            const c = f.hitCell ?? { x: f.x, y: f.y };
            const x = c.x * k;
            const y = c.y * k;
            if (f.hitCell)
            {
                ctx.lineWidth = 4;
                ctx.strokeStyle = '#14101e';
                ctx.beginPath(); ctx.moveTo(x + 1, y + 1); ctx.lineTo(x + k - 1, y + k - 1); ctx.moveTo(x + k - 1, y + 1); ctx.lineTo(x + 1, y + k - 1); ctx.stroke();
                ctx.lineWidth = 2;
                ctx.strokeStyle = st.color;
                ctx.stroke();
            }
            else
            {
                ctx.fillStyle = '#14101e';
                ctx.beginPath(); ctx.arc(x + k / 2, y + k / 2, k / 2, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = st.color;
                ctx.beginPath(); ctx.arc(x + k / 2, y + k / 2, k / 2 - 1.5, 0, Math.PI * 2); ctx.fill();
            }
        }
    }

    // ------------------------------------------------------------------
    // HUD

    private renderHud (): void
    {
        const s = this.session?.state;
        if (!s) return;
        $('#hud-players').innerHTML = s.fighters.map((f) =>
        {
            const st = SLOT_STYLES[f.slot];
            const who = f.kind === 'human' ? '' : ` <span class="who">bot</span>`;
            const name = f.kind === 'human' ? f.name : characterById(f.characterId).name;
            const pw = f.alive ? this.powerText(f) : null;
            const ghost = !f.alive && s.ghosts.has(f.id);
            // Em telas estreitas só o rosto (retrato + cor + símbolo) aparece; o nome fica no aria-label.
            return `<li class="chip${f.alive ? '' : ' out'}${ghost ? ' ghost' : ''}" style="--c:${st.color}" aria-label="${name}, ${st.label}${f.alive ? '' : ghost ? ', na vingança' : ', fora'}${pw ? `, ${pw.label}` : ''}">` +
                `<span class="face" aria-hidden="true"><img src="${BASE_URL}assets/fighters/${f.characterId}-retrato.png" alt="" /></span>` +
                `<span class="sym" aria-hidden="true">${st.glyph}</span><span class="nm">${name}</span>${who}${pw ? pw.html : ''}${ghost ? ' <span class="gh" aria-hidden="true">👻</span>' : ''}` +
                `${this.series ? ` <span class="pips" aria-label="${this.series.wins[f.id]} vitórias na série">${pips(this.series, f.id)}</span>` : ''}</li>`;
        }).join('');
        this.renderTimer();
    }

    /** Atributos acima do inicial (só aparecem depois do primeiro item). */
    private powerText (f: Fighter): { html: string; label: string } | null
    {
        const r = this.session!.state.rules;
        const parts: [string, string, string][] = [];
        if (f.range > r.range) parts.push(['rng', `✦${f.range}`, `alcance ${f.range}`]);
        if (f.maxBombs > r.maxBombs) parts.push(['bmb', `●${f.maxBombs}`, `${f.maxBombs} esferas`]);
        const sp = Math.round((f.speed - r.tilesPerSecond) / r.speedStep);
        if (sp > 0) parts.push(['spd', `»${sp}`, `velocidade +${sp}`]);
        if (parts.length === 0) return null;
        return {
            html: ` <span class="pw" aria-hidden="true">${parts.map(([c, t]) => `<i class="${c}">${t}</i>`).join('')}</span>`,
            label: parts.map((p) => p[2]).join(', '),
        };
    }

    private renderTimer (): void
    {
        const s = this.session?.state;
        if (!s) return;
        const sec = Math.ceil(s.timeLeftMs / 1000);
        if (sec === this.lastSecond) return;
        if (this.lastSecond !== -1 && sec <= 5 && sec > 0 && this.phase === 'playing') this.sfx.play('tick');
        this.lastSecond = sec;
        const t = $('#hud-timer');
        t.textContent = clock(s.timeLeftMs);
        t.classList.toggle('low', sec <= 10);
    }

    private tickHud = (): void =>
    {
        if (this.phase !== 'playing') return;
        this.renderTimer();
        requestAnimationFrame(this.tickHud);
    };

    private renderHint (): void
    {
        let hint: string;
        const items = 'Itens dos blocos: ✦ alcance · ● +1 esfera · » velocidade';
        if (document.documentElement.classList.contains('coarse-only')) hint = 'Arraste a bolinha para mover · toque na esfera';
        else if (this.active.mode === 'local') hint = `J1: WASD + Espaço · J2: Setas + Enter · quem cai volta na borda e arremessa esferas · ${items}`;
        else hint = `WASD ou setas movem · Espaço ou Enter solta a esfera · Esc pausa · ${items}`;
        if (this.padIndexes.length > 0) hint = `🎮 Direcional ou analógico move · A solta a esfera · Start pausa · ${items}`;
        $('#hint').textContent = hint;
    }

    private banner (text: string | null, small?: string): void
    {
        const b = $('#banner');
        if (!text) { b.hidden = true; return; }
        b.innerHTML = small ? `${text}<small>${small}</small>` : text;
        b.hidden = false;
        // Reinicia a animação de entrada.
        b.style.animation = 'none';
        void b.offsetWidth;
        b.style.animation = '';
    }

    // ------------------------------------------------------------------
    // Apoio a testes automatizados (somente leitura + velocidade).

    private exposeDebug (): void
    {
        const w = window as unknown as Record<string, unknown>;
        w.__arena = {
            snapshot: () =>
            {
                const s = this.session?.state;
                return {
                    screen: this.screen,
                    phase: this.phase,
                    timeLeftMs: s?.timeLeftMs,
                    result: s?.result ?? null,
                    bombs: s?.bombs.length ?? 0,
                    fighters: s?.fighters.map((f) => ({ id: f.id, characterId: f.characterId, kind: f.kind, alive: f.alive, x: f.x, y: f.y, tx: f.tx, ty: f.ty, hitCell: f.hitCell })) ?? [],
                    missingArt: this.game?.registry.get('missing-art') ?? null,
                    cameraZoom: this.game?.scene.getScene('arena')?.cameras?.main?.zoom ?? null,
                    fits: this.game?.registry.get('fits') ?? 0,
                    hint: (this.game?.scene.getScene('arena') as unknown as { hintPath?: { x: number; y: number }[] } | undefined)?.hintPath ?? [],
                    hintCells: (this.game?.scene.getScene('arena') as unknown as { hintCells?: number } | undefined)?.hintCells ?? 0,
                    reachCells: (this.game?.scene.getScene('arena') as unknown as { reachCells?: number } | undefined)?.reachCells ?? 0,
                    cameraFx: ((c) => !!c && (c.shakeEffect.isRunning || c.flashEffect.isRunning))(this.game?.scene.getScene('arena')?.cameras?.main),
                    daily: this.daily?.key ?? null,
                    series: this.series ? { bestOf: this.series.bestOf, wins: this.series.wins, played: this.series.played, champion: this.series.champion } : null,
                    speed: this.session?.speed ?? null,
                    ladder: this.ladderAt !== null ? { at: this.ladderAt, unlocked: this.ladder.unlocked, completed: this.ladder.completed } : null,
                    ghosts: s ? [...s.ghosts.values()].map((g) => ({ id: g.fighterId, cell: s.track[g.k], cooldownMs: g.cooldownMs })) : [],
                };
            },
            setSpeed: (n: number) => { if (this.session) this.session.speed = Math.min(20, Math.max(0.25, n)); },
        };
    }
}
