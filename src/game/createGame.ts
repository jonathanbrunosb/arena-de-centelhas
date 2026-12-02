import Phaser from 'phaser';
import { RULES } from '../core/rules';
import { TILE, ZOOM } from './assets';
import { ArenaScene } from './ArenaScene';
import { BootScene } from './BootScene';

/** Densidade máxima do canvas (acima disso o ganho visual não compensa o custo). */
const MAX_DPR = 2;

/**
 * Phaser só desenha a arena; menus, placar e controles de toque são HTML.
 * O canvas ocupa toda a área reservada à arena (sem faixas) e acompanha o tamanho
 * dela; a cena decide o enquadramento (ArenaScene.fitCamera).
 */
export function createGame (parent: HTMLElement): Phaser.Game
{
    const game = new Phaser.Game({
        type: Phaser.AUTO,
        parent,
        width: RULES.cols * TILE * ZOOM,
        height: RULES.rows * TILE * ZOOM,
        backgroundColor: '#140d24',
        pixelArt: true,
        roundPixels: true,
        banner: false,
        audio: { noAudio: true },
        input: { keyboard: false, mouse: false, touch: false, gamepad: false },
        scale: { mode: Phaser.Scale.NONE },
        scene: [BootScene, ArenaScene],
    });
    fitCanvas(game, parent);
    return game;
}

/** Ajusta a resolução interna do canvas ao tamanho atual da área (× densidade da tela). */
export function fitCanvas (game: Phaser.Game, parent: HTMLElement): void
{
    const r = parent.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    const w = Math.round(r.width * dpr);
    const h = Math.round(r.height * dpr);
    if (game.scale.width !== w || game.scale.height !== h) game.scale.resize(w, h);
}
