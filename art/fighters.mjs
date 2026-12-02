// Lutadores originais da Arena de Centelhas, desenhados como texto.
// Cada letra é uma cor da paleta do personagem; '.' é transparente.
// O gerador centraliza cada linha, adiciona contorno, pernas e quadros.

import { Raster } from './raster.mjs';

export const FRAME_W = 16;
export const FRAME_H = 20;
const OUTLINE = '#14101e';
const EYE = { e: '#1b1b2f', w: '#ffffff' };

export const FIGHTERS = [
    {
        // Artista marcial de cabelo espetado em brasa e kimono turquesa.
        id: 'lume',
        palette: {
            h: '#c22a35', H: '#7a1424', s: '#f2c9a0', S: '#d9a07a', m: '#8a3b2b',
            c: '#1f9e8f', C: '#14695f', W: '#f4f1ea', a: '#ffcf3f', A: '#c99a1c', p: '#14695f', b: '#3a2a1a', ...EYE,
        },
        legW: 3,
        face: { rows: [6, 9], base: 's', features: 'ewm', back: { s: 'h', S: 'H', e: 'h', w: 'h', m: 'h' } },
        rows: [
            '...h....h...h...',
            '...hh..hhh.hh...',
            '..hhhhhhhhhhhh..',
            '.hhhhHhhhhHhhhh.',
            '.hhhhhhhhhhhhhh.',
            '..hhhhhhhhhhhh..',
            '..hhssssssssHh..',
            '..hssewssewssh..',
            '..hsseesseessh..',
            '...ssssmmssss...',
            'SssssssS',
            'cccccWWccccc',
            'sCccccWcccCs',
            'WaaaaaaaaaaW',
            'cccAaccccccc',
            'CCCCCCCC',
        ],
    },
    {
        // Guerreiro de armadura: elmo de chifres, barba de cobre e peitoral de cobre.
        id: 'torio',
        palette: {
            h: '#9aa3b5', H: '#6b7385', g: '#efe6cf', G: '#c9bd9b', s: '#e8b48a', S: '#c98a62', m: '#5a1f12',
            a: '#c4622d', A: '#8e3f17', c: '#6a1626', C: '#3f0c18', o: '#d0843f', O: '#9a5a26',
            y: '#e0b23a', p: '#4a1020', b: '#6b7385', ...EYE,
        },
        legW: 4,
        face: { rows: [6, 9], base: 's', features: 'ewm', back: { s: 'H', S: 'H', e: 'H', w: 'H', m: 'A', a: 'H' } },
        rows: [
            'g..........g',
            'gg...hh...gg',
            '.GghhhhhhgG.',
            '..hhhhhhhh..',
            'hhhhhhhhhhhh',
            'HHHHHHHHHHHH',
            'hssewssewssh',
            'hsseesseessh',
            'assssssssssa',
            'aaaaammaaaaa',
            'AaaaaaaaaaaA',
            'hhhcAaaaaAchhh',
            'hHcoooooooocHh',
            'sCcoOooooOocCs',
            'syyyyyyyyyyyys',
            'CCCCCCCCCC',
        ],
    },
    {
        // Brutamontes redondo e risonho, de gorro com pompom e capa-cachecol.
        id: 'nix',
        palette: {
            h: '#26306b', H: '#151a40', y: '#ffd23f', s: '#7fd1a8', S: '#55a882', m: '#2f5a44',
            a: '#d8423a', A: '#9a2a25', c: '#2a3a6a', p: '#e8d8b0', b: '#7a4a2a', ...EYE,
        },
        legW: 4,
        face: { rows: [5, 8], base: 's', features: 'ewm', back: { e: 's', w: 's', m: 's' } },
        rows: [
            '',
            'yy',
            'hhhh',
            'hhhhhhhh',
            'hhHHHHHHhh',
            'ssssssssss',
            'ssewssewss',
            'sSsmmmmsSs',
            'ssssssss',
            'aaaaaaaaaaaa',
            'aAccssssssccAa',
            'AsSccssssssccSsA',
            'AsScsssssssscSsA',
            '.sSssssssssssSs.',
            '..pppppppppppp..',
            '..pppppppppppp..',
        ],
    },
    {
        // Alienígena esguio de penas, crista e cauda, com placas vermelhas.
        id: 'jandaia',
        palette: {
            c: '#3fa34d', C: '#2a7a37', r: '#e8412f', R: '#a82a1f', y: '#ffd23f', g: '#7fd35a',
            s: '#f2e6a0', m: '#5a2a1a', t: '#3fa34d', Y: '#ffd23f', p: '#2a7a37', b: '#f2e6a0', ...EYE,
        },
        legW: 3,
        face: { rows: [5, 8], base: 's', features: 'ewm', back: { s: 'c', e: 'c', w: 'c', m: 'c' } },
        rows: [
            'r..y',
            'yrrg',
            'cgyrgc',
            'cccccccc',
            'cccccccccc',
            'ccsssssscc',
            'csewssewsc',
            'cseesseesc',
            'csssmmsssc',
            'CccccC',
            'rrccccccrr',
            'rRccssssccRr',
            '..cCcsssssscCct.',
            '..ccCssssCcc..tt',
            '...CCCCCCCC..tt.',
            '....cccccc..ttY.',
        ],
    },
];

function transformRows (def, kind)
{
    const [r0, r1] = def.face.rows;
    return def.rows.map((row, j) =>
    {
        if (j < r0 || j > r1) return row;
        if (kind === 'back')
        {
            return [...row].map((ch) => def.face.back[ch] ?? ch).join('');
        }
        if (kind === 'side')
        {
            const src = [...row];
            const out = src.map((ch) => (def.face.features.includes(ch) ? def.face.base : ch));
            src.forEach((ch, i) =>
            {
                if (!def.face.features.includes(ch)) return;
                const t = i + 1;
                if (t < out.length && (out[t] === def.face.base || def.face.features.includes(src[t]))) out[t] = ch;
            });
            return out.join('');
        }
        return row;
    });
}

function legs (r, def, step)
{
    const gap = 2;
    const total = def.legW * 2 + gap;
    const x0 = Math.floor((FRAME_W - total) / 2);
    const top = def.rows.length; // logo abaixo do tronco
    const draw = (x, lift) =>
    {
        r.rect(x, top - lift, def.legW, 2, def.palette.p);
        r.rect(x, top + 2 - lift, def.legW, 1, def.palette.b);
    };
    draw(x0, step === 1 ? 1 : 0);
    draw(x0 + def.legW + gap, step === 2 ? 1 : 0);
}

function frame (def, kind, step)
{
    const r = new Raster(FRAME_W, FRAME_H);
    const bob = step === 0 ? 0 : 1;
    r.rows(transformRows(def, kind), def.palette, bob);
    legs(r, def, step);
    return r.outline(OUTLINE);
}

/** 10 quadros: frente×3, costas×3, lado×3 (olhando à direita), atingido. */
export function fighterSheet (def)
{
    const frames = [];
    for (const kind of ['front', 'back', 'side']) for (const step of [0, 1, 2]) frames.push(frame(def, kind, step));
    const hit = frames[0].map((c) => (c && c !== OUTLINE ? '#ffffff' : c));
    frames.push(hit);
    return Raster.strip(frames);
}
