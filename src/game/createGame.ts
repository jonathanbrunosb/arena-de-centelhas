import Phaser from 'phaser';
import { RULES } from '../core/rules';
import { TILE, ZOOM } from './assets';
import { ArenaScene } from './ArenaScene';
import { BootScene } from './BootScene';

/** Phaser só desenha a arena; menus, placar e controles de toque são HTML. */
export function createGame (parent: HTMLElement): Phaser.Game
{
    return new Phaser.Game({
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
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
        scene: [BootScene, ArenaScene],
    });
}
