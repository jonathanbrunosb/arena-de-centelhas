// Efeitos (raio, sombra, marca de atingido), desenhados proceduralmente (16×16).
// Os tilesets das arenas vêm de scripts/import_arenas.py.
import { Raster } from './raster.mjs';

export const TILE = 16;

/**
 * Ordem dos quadros de cada tileset de arena (mantenha ao trocar a arte):
 * 0 piso A · 1 piso B · 2 parede · 3 bloco · 4 água A · 5 água B · 6 piso especial
 * (ponte ou caminho, conforme a arena; casas '=' do mapa)
 */
function tile () { return new Raster(TILE, TILE); }

/**
 * Efeitos (16×16): 0 esfera A · 1 esfera B · 2 raio centro · 3 raio braço (horizontal)
 * 4 raio ponta (aponta para a direita) · 5 sombra · 6 marca de atingido (branca, recebe cor) · 7 faísca
 */
export function fxSheet ()
{
    const orb = (glow) =>
    {
        const r = tile();
        if (glow) r.ellipse(8, 8.5, 7.5, 7.5, '#ff8a2f66');
        r.ellipse(8, 8.5, 6, 6, '#7a2fd0');
        r.ellipse(8, 8.5, 5, 5, '#b04de0');
        r.ellipse(7.5, 8, 3.5, 3.5, '#ff9de8');
        r.ellipse(7, 7, 1.8, 1.8, '#ffffff');
        r.rect(8, 1, 1, 2, '#ffd23f').set(9, 0, '#fff6c2');
        return r.outline('#1a0f2e');
    };
    const center = tile();
    center.ellipse(8, 8, 8, 8, '#e8412f').ellipse(8, 8, 6.5, 6.5, '#ff7a2f').ellipse(8, 8, 4.5, 4.5, '#ffd23f').ellipse(8, 8, 2.5, 2.5, '#fff6c2');
    const arm = tile();
    arm.rect(0, 2, 16, 12, '#e8412f').rect(0, 4, 16, 8, '#ff7a2f').rect(0, 5, 16, 6, '#ffd23f').rect(0, 7, 16, 2, '#fff6c2');
    const tip = tile();
    tip.rect(0, 2, 8, 12, '#e8412f').ellipse(8, 8, 7, 6, '#e8412f');
    tip.rect(0, 4, 8, 8, '#ff7a2f').ellipse(8, 8, 5, 4, '#ff7a2f');
    tip.rect(0, 5, 8, 6, '#ffd23f').ellipse(7, 8, 4, 3, '#ffd23f');
    tip.rect(0, 7, 9, 2, '#fff6c2');
    const shadow = tile().ellipse(8, 8, 6.5, 2.5, '#00000055');
    const mark = tile();
    for (let i = 0; i < 10; i++)
    {
        mark.rect(3 + i, 3 + i, 2, 1, '#ffffff');
        mark.rect(11 - i, 3 + i, 2, 1, '#ffffff');
    }
    mark.outline('#14101e');
    const spark = tile().rect(7, 3, 2, 10, '#fff6c2').rect(3, 7, 10, 2, '#fff6c2').rect(6, 6, 4, 4, '#ffd23f');
    return Raster.strip([orb(false), orb(true), center, arm, tip, shadow, mark, spark]);
}
