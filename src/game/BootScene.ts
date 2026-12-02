import Phaser from 'phaser';
import { ensureFallbacks, loadAll } from './assets';

export class BootScene extends Phaser.Scene
{
    constructor ()
    {
        super('boot');
    }

    preload (): void
    {
        loadAll(this);
    }

    create (): void
    {
        const missing = ensureFallbacks(this);
        if (missing.length > 0) console.warn('Arte ausente, usando substitutos:', missing.join(', '));
        this.game.registry.set('missing-art', missing);
        this.game.registry.set('assets-ready', true);
        this.game.events.emit('assets-ready');
    }
}
