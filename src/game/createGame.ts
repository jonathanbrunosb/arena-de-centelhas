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

/**
 * Ajusta o canvas ao tamanho atual da área: tamanho na tela (CSS, em px inteiros) e
 * resolução interna (× densidade) mudam juntos, então a imagem nunca é esticada.
 * Variações de até 2 px são ignoradas (arredondamentos e barras do navegador).
 */
export function fitCanvas (game: Phaser.Game, parent: HTMLElement): boolean
{
    const r = parent.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cssW = Math.floor(r.width);
    const cssH = Math.floor(r.height);
    // O canvas só existe depois do boot do Phaser; antes disso, só a resolução é ajustada.
    const canvas = game.canvas as HTMLCanvasElement | undefined;
    const curW = canvas ? parseFloat(canvas.style.width) || 0 : 0;
    const curH = canvas ? parseFloat(canvas.style.height) || 0 : 0;
    if (canvas && Math.abs(curW - cssW) <= 2 && Math.abs(curH - cssH) <= 2) return false;
    const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    game.scale.resize(Math.round(cssW * dpr), Math.round(cssH * dpr));
    if (canvas)
    {
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;
    }
    game.registry.set('fits', (game.registry.get('fits') ?? 0) + 1);
    return true;
}
