// Tilesets das arenas e efeitos, desenhados proceduralmente (16×16 por casa).
import { Raster, noise } from './raster.mjs';

export const TILE = 16;

/**
 * Ordem dos quadros de cada tileset de arena (mantenha ao trocar a arte):
 * 0 piso A · 1 piso B · 2 parede · 3 bloco · 4 água A · 5 água B · 6 piso especial
 * (ponte ou caminho, conforme a arena; casas '=' do mapa)
 */
export const ARENA_FRAMES = ['floorA', 'floorB', 'wall', 'block', 'waterA', 'waterB', 'bridge'];

function tile () { return new Raster(TILE, TILE); }

function speckle (r, colors, density, seed)
{
    for (let y = 0; y < TILE; y++)
    {
        for (let x = 0; x < TILE; x++)
        {
            const n = noise(x, y, seed);
            if (n < density) r.set(x, y, colors[Math.floor(noise(y, x, seed + 1) * colors.length)]);
        }
    }
    return r;
}

function water (p, phase)
{
    const r = tile().rect(0, 0, TILE, TILE, p.water);
    for (let y = 0; y < TILE; y += 4)
    {
        const off = (y / 4 + phase * 2) % 2 === 0 ? 2 : 9;
        r.rect(off, y + 1, 4, 1, p.waterHi);
        r.rect((off + 7) % 14, y + 3, 3, 1, p.waterDeep);
    }
    return r;
}

function bridge (p)
{
    const r = water(p, 0);
    r.rect(0, 2, TILE, 12, p.plank);
    for (let x = 0; x < TILE; x += 4) r.rect(x, 2, 1, 12, p.plankGap);
    r.rect(0, 2, TILE, 1, p.rope).rect(0, 13, TILE, 1, p.rope);
    return r;
}

const PALETTES = {
    jardim: {
        style: 'garden',
        floor: '#6cc24a', floorB: '#62b843', grout: '#4f9a37', fleck: ['#86d65e', '#579f3c', '#a3e07a'],
        flower: ['#ffffff', '#ffd6f0', '#fff3a8'],
        wallTop: '#b9b4c4', wall: '#7f7a8e', mortar: '#55506a', wallHi: '#e2deea', moss: '#4f9a37',
        bush: '#2f8a3a', bushHi: '#55b84a', bushDark: '#1f5e2a', bloom: '#ff8fd0',
        path: '#b8aec4', pathDark: '#8a809c', pathHi: '#d8d0e2',
        water: '#1f7fae', waterHi: '#6fd0f0', waterDeep: '#165f85',
    },
    terraco: {
        style: 'marble',
        floor: '#f1ecf8', floorB: '#e9e2f3', grout: '#cfc4e0', vein: '#ddd3ec',
        wallTop: '#cdbfe8', wall: '#7d6ca8', mortar: '#4f4275', wallHi: '#f4efff', gold: '#e2b23a',
        jar: '#f2f0fa', jarDark: '#9a8fc0', jarHi: '#ffffff', band: '#3f6fd0',
        path: '#efe7f7', pathDark: '#c4b8d8',
        water: '#4fa8e8', waterHi: '#bfe8ff', waterDeep: '#2f7fc0',
    },
    patio: {
        style: 'patio',
        floor: '#d9b48a', floorB: '#cfa77c', grout: '#b48d66', fleck: ['#e6c79f', '#c49b70'],
        wallTop: '#c2593c', wall: '#8a3b2a', mortar: '#5e2519', wallHi: '#e07a55',
        jar: '#c46b3a', jarDark: '#7a3b1d', jarHi: '#f0a070', band: '#f2d16b',
        water: '#1f6f8e', waterHi: '#7fd0e8', waterDeep: '#155069', plank: '#a8743f', plankGap: '#6b4423', rope: '#d9c08a',
    },
    arquipelago: {
        style: 'island',
        floor: '#5fae5a', floorB: '#58a454', grout: '#4b9448', fleck: ['#7cc46a', '#4a8f45', '#9bd47a'],
        wallTop: '#a5aebb', wall: '#6d7684', mortar: '#4b525e', wallHi: '#c8d0da', moss: '#3f8a46',
        jar: '#c9b24a', jarDark: '#8a6f22', jarHi: '#f0dc7a', band: '#8a5a2b',
        water: '#1f7fae', waterHi: '#6fd0f0', waterDeep: '#165f85', plank: '#a8743f', plankGap: '#6b4423', rope: '#e8d5a0',
    },
};

function floorPatio (p, alt)
{
    const r = tile().rect(0, 0, TILE, TILE, alt ? p.floorB : p.floor);
    speckle(r, p.fleck, 0.08, alt ? 7 : 3);
    // Lajotas 8×8 com rejunte.
    r.rect(0, 7, TILE, 1, p.grout).rect(alt ? 3 : 7, 0, 1, 7, p.grout).rect(alt ? 11 : 12, 8, 1, 8, p.grout);
    return r;
}

function floorIsland (p, alt)
{
    const r = tile().rect(0, 0, TILE, TILE, alt ? p.floorB : p.floor);
    speckle(r, p.fleck, 0.12, alt ? 11 : 5);
    // Tufos de capim.
    const tufts = alt ? [[3, 10], [11, 4]] : [[5, 5], [12, 12]];
    for (const [x, y] of tufts) r.set(x, y, p.grout).set(x + 1, y - 1, p.grout).set(x + 2, y, p.grout);
    return r;
}

function wallPatio (p)
{
    const r = tile().rect(0, 0, TILE, TILE, p.wall);
    r.rect(0, 0, TILE, 5, p.wallTop).rect(0, 0, TILE, 1, p.wallHi).rect(0, 5, TILE, 1, p.mortar);
    // Tijolos.
    for (let y = 6; y < TILE; y += 4)
    {
        r.rect(0, y + 3, TILE, 1, p.mortar);
        const off = ((y - 6) / 4) % 2 === 0 ? 0 : 4;
        for (let x = off; x < TILE; x += 8) r.rect(x, y, 1, 3, p.mortar);
    }
    // Pequena lanterna no topo.
    r.rect(6, 1, 4, 3, p.band).rect(7, 2, 2, 1, '#fff2b0');
    return r;
}

function wallIsland (p)
{
    const r = tile().rect(0, 0, TILE, TILE, p.wall);
    r.ellipse(8, 6, 8, 6, p.wallTop).ellipse(6, 4, 3, 2, p.wallHi);
    speckle(r, [p.mortar], 0.06, 21);
    r.rect(0, 14, TILE, 2, p.mortar);
    r.rect(2, 3, 3, 1, p.moss).rect(10, 1, 4, 1, p.moss).rect(12, 2, 2, 1, p.moss);
    return r;
}

function jar (p, base)
{
    const r = base();
    r.ellipse(8, 9.5, 6, 6, p.jar);
    r.ellipse(9.5, 11, 4, 4, p.jarDark);
    r.ellipse(8, 9, 5, 5, p.jar);
    r.rect(5, 2, 6, 2, p.jarDark).rect(4, 1, 8, 1, p.jar);
    r.rect(3, 8, 10, 2, p.band);
    r.rect(5, 5, 2, 2, p.jarHi);
    return r.outline('#3a1a10');
}

function bamboo (p, base)
{
    const r = base();
    for (let x = 2; x < 14; x += 3)
    {
        r.rect(x, 2, 3, 13, p.jar).rect(x, 2, 1, 13, p.jarHi).rect(x + 2, 2, 1, 13, p.jarDark);
        r.rect(x, 6, 3, 1, p.jarDark).rect(x, 11, 3, 1, p.jarDark);
    }
    r.rect(2, 8, 12, 2, p.band);
    return r.outline('#2f2410');
}

function floorGarden (p, alt)
{
    const r = floorIsland(p, alt);
    const spots = alt ? [[9, 9], [2, 3]] : [[12, 6], [4, 12]];
    spots.forEach(([x, y], i) => r.set(x, y, p.flower[(i + (alt ? 1 : 0)) % p.flower.length]));
    return r;
}

function pathGarden (p)
{
    const r = tile().rect(0, 0, TILE, TILE, p.pathDark);
    // Paralelepípedos irregulares.
    const stones = [[0, 0, 7, 5], [8, 0, 8, 4], [0, 6, 5, 5], [6, 5, 6, 6], [13, 5, 3, 6], [0, 12, 8, 4], [9, 12, 7, 4]];
    for (const [x, y, w, h] of stones)
    {
        r.rect(x, y, w - 1, h - 1, p.path).rect(x, y, w - 1, 1, p.pathHi);
    }
    return r;
}

function bushBlock (p, base)
{
    const r = base();
    r.ellipse(8, 9.5, 7, 6, p.bushDark);
    r.ellipse(7.5, 8.5, 6, 5.5, p.bush);
    r.ellipse(6, 6.5, 3, 2.5, p.bushHi);
    r.set(4, 9, p.bloom).set(10, 6, p.bloom).set(11, 11, p.bloom).set(7, 12, '#ffffff');
    return r.outline('#173f1e');
}

function floorMarble (p, alt)
{
    const r = tile().rect(0, 0, TILE, TILE, alt ? p.floorB : p.floor);
    // Veios suaves e rejunte.
    const veins = alt ? [[2, 12], [3, 11], [4, 11], [5, 10], [6, 9]] : [[9, 3], [10, 4], [11, 4], [12, 5], [13, 7]];
    for (const [x, y] of veins) r.set(x, y, p.vein);
    r.rect(0, 15, TILE, 1, p.grout).rect(15, 0, 1, TILE, p.grout);
    return r;
}

function wallMarble (p)
{
    const r = tile().rect(0, 0, TILE, TILE, p.wall);
    r.rect(0, 0, TILE, 6, p.wallTop).rect(0, 0, TILE, 1, p.wallHi);
    r.rect(0, 6, TILE, 1, p.gold);
    r.rect(0, 14, TILE, 2, p.mortar);
    r.rect(3, 8, 1, 5, p.wallTop).rect(12, 8, 1, 5, p.mortar);
    r.rect(2, 2, 3, 1, p.vein ?? p.wall).rect(9, 3, 4, 1, p.vein ?? p.wall);
    return r;
}

function pathMarble (p)
{
    const r = tile().rect(0, 0, TILE, TILE, p.path);
    r.rect(0, 0, TILE, 1, p.gold).rect(0, 15, TILE, 1, p.gold);
    r.rect(7, 4, 2, 8, p.pathDark).rect(4, 7, 8, 2, p.pathDark);
    return r;
}

/** Identificadores das arenas com tileset gerado (mesmos ids do catálogo). */
export const ARENA_IDS = Object.keys(PALETTES);

export function arenaTileset (id)
{
    const p = PALETTES[id];
    if (!p) throw new Error(`Paleta da arena '${id}' não encontrada`);
    const styles = {
        patio: { floor: floorPatio, wall: wallPatio, block: jar, special: bridge },
        island: { floor: floorIsland, wall: wallIsland, block: bamboo, special: bridge },
        garden: { floor: floorGarden, wall: wallIsland, block: bushBlock, special: pathGarden },
        marble: { floor: floorMarble, wall: wallMarble, block: jar, special: pathMarble },
    };
    const st = styles[p.style];
    const floor = (alt) => st.floor(p, alt);
    const frames = [
        floor(false),
        floor(true),
        st.wall(p),
        st.block(p, () => floor(false)),
        water(p, 0),
        water(p, 1),
        st.special(p),
    ];
    return Raster.strip(frames);
}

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

/** Ícone do jogo (esfera de energia) em qualquer escala inteira. */
export function iconRaster (size)
{
    const base = new Raster(16, 16).rect(0, 0, 16, 16, '#1b1030');
    base.blit(fxSheet().map((c, x) => (x < 16 ? c : null)), 0, 0);
    return base.scaled(Math.max(1, Math.floor(size / 16)));
}
