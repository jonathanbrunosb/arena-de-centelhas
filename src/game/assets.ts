import Phaser from 'phaser';
import { ARENAS } from '../content/arenas';
import { CHARACTERS } from '../content/characters';

export const TILE = 16;
/**
 * A arena é desenhada com zoom 4: os cenários continuam em pixel art de 16 px por
 * casa e os lutadores/esfera usam texturas de alta definição exibidas em escala 1/4
 * (cada texel vira um pixel da tela interna).
 */
export const ZOOM = 4;
/** Quadro do lutador na textura (px) e tamanho exibido no mundo (unidades de casa). */
export const FIGHTER_FRAME_W = 128;
export const FIGHTER_FRAME_H = 88;
/** Altura exibida do quadro no mundo (22 unidades ≈ 1,4 casa). */
export const FIGHTER_WORLD = FIGHTER_FRAME_H / ZOOM;
export const BOMB_FRAME = 64;
export const BOMB_KEY = 'bomb';

/** Base pública calculada pelo Vite (ex.: "/nome-do-repo/"); vale também para o Phaser. */
export const BASE_URL = import.meta.env.BASE_URL;

export const fighterKey = (id: string) => `fighter:${id}`;
export const arenaKey = (id: string) => `arena:${id}`;
export const FX_KEY = 'fx';

export const FX = { orbA: 0, orbB: 1, flameCenter: 2, flameArm: 3, flameTip: 4, shadow: 5, mark: 6, spark: 7 } as const;
export const ARENA_FRAME = { floorA: 0, floorB: 1, wall: 2, block: 3, waterA: 4, waterB: 5, bridge: 6, outside: 7 } as const;
/** Tiles das arenas em alta definição: 64 px por casa, exibidos em 16 unidades (1/ZOOM). */
export const ARENA_TILE_PX = TILE * ZOOM;

interface SheetSpec { key: string; url: string; w: number; h: number; frames: number; color: string }

export function sheetSpecs (): SheetSpec[]
{
    return [
        ...CHARACTERS.map((c) => ({ key: fighterKey(c.id), url: `fighters/${c.id}.png`, w: FIGHTER_FRAME_W, h: FIGHTER_FRAME_H, frames: 10, color: c.color })),
        { key: BOMB_KEY, url: 'bomb.png', w: BOMB_FRAME, h: BOMB_FRAME, frames: 2, color: '#ff8a1f' },
        ...ARENAS.map((a) => ({ key: arenaKey(a.id), url: `arenas/${a.id}.png`, w: ARENA_TILE_PX, h: ARENA_TILE_PX, frames: 8, color: a.backdrop })),
        { key: FX_KEY, url: 'fx.png', w: TILE, h: TILE, frames: 8, color: '#ffd23f' },
    ];
}

export function loadAll (scene: Phaser.Scene): void
{
    scene.load.setPath(`${BASE_URL}assets/`);
    for (const s of sheetSpecs()) scene.load.spritesheet(s.key, s.url, { frameWidth: s.w, frameHeight: s.h });
}

/**
 * Se algum PNG não carregar (rede instável, arquivo removido), gera uma
 * textura simples para o jogo continuar jogável.
 */
export function ensureFallbacks (scene: Phaser.Scene): string[]
{
    const missing: string[] = [];
    for (const s of sheetSpecs())
    {
        if (scene.textures.exists(s.key)) continue;
        missing.push(s.key);
        const canvas = document.createElement('canvas');
        canvas.width = s.w * s.frames;
        canvas.height = s.h;
        const ctx = canvas.getContext('2d')!;
        const shades = ['#d9b48a', '#cfa77c', '#5e4a6e', '#c46b3a', '#1f6f8e', '#1f7fae', '#a8743f'];
        for (let i = 0; i < s.frames; i++)
        {
            ctx.fillStyle = s.key.startsWith('arena:') ? shades[i % shades.length] : s.color;
            ctx.fillRect(i * s.w + 2, 2, s.w - 4, s.h - 4);
        }
        const tex = scene.textures.addCanvas(s.key, canvas);
        if (tex) for (let i = 0; i < s.frames; i++) tex.add(i, 0, i * s.w, 0, s.w, s.h);
    }
    return missing;
}
