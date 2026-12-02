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
        id: 'lume',
        palette: {
            h: '#f5c542', H: '#c98f1c', s: '#f2c9a0', S: '#d9a07a', m: '#b5523b',
            a: '#ff7a2f', A: '#c94f12', c: '#2fb5a8', C: '#1f7f78', p: '#2b3550', b: '#5a3a22', ...EYE,
        },
        legW: 3,
        face: { rows: [6, 10], base: 's', features: 'ewm', back: { s: 'h', S: 'H', e: 'h', w: 'h', m: 'h' } },
        rows: [
            'hh',
            'hHhh',
            'hhhh',
            'hhhhhhhh',
            'hhhhhhhhhh',
            'hhhhhhhhhhhh',
            'hhssssssssHh',
            'hssewssewssh',
            'hsseesseessh',
            'hssssmmssssh',
            'SssssssS',
            'aaaaaaaaaa',
            'ccccaAAacccc',
            'cCccccAcccCc',
            'sCccccAcccCs',
            'CCCCCCCC',
        ],
    },
    {
        id: 'torio',
        palette: {
            h: '#9aa3b5', H: '#6b7385', g: '#efe6cf', G: '#c9bd9b', s: '#e8b48a', S: '#c98a62', m: '#5a1f12',
            a: '#c4622d', A: '#8e3f17', c: '#b8343f', C: '#7a1f2a', y: '#e0b23a', p: '#3a2a2a', b: '#2a2a33', ...EYE,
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
            'ccccAaaaaAcccc',
            'cCccccccccccCc',
            'sCccccccccccCs',
            'syyyyyyyyyyyys',
            'CCCCCCCCCC',
        ],
    },
    {
        id: 'nix',
        palette: {
            h: '#3b4a9c', H: '#26306b', v: '#3fe0ff', V: '#e8ffff', q: '#151a33',
            c: '#2a2f55', C: '#1a1d38', a: '#b04de0', s: '#d8a07a', p: '#1a1d38', b: '#0e0f1f',
        },
        legW: 3,
        face: { rows: [6, 9], base: 'q', features: 'vV', back: { q: 'H', v: 'H', V: 'H' } },
        rows: [
            'hh',
            'hhhh',
            'hhhhhh',
            'hhhhhhhh',
            'hhhhhhhhhh',
            'hhHHHHHHHHhh',
            'hHqqqqqqqqHh',
            'hHqVvqqVvqHh',
            'hHqqqqqqqqHh',
            'hhHqqqqqqHhh',
            'hhhhhhhhhhhh',
            'ccccccaacccc',
            'cCcccaacccCc',
            'sCccaaccccCs',
            'CCaaCCCCCCCC',
            'CCCCCCCC',
        ],
    },
    {
        id: 'jandaia',
        palette: {
            h: '#3fa34d', H: '#2a7a37', r: '#e8412f', y: '#ffd23f', g: '#7fd35a',
            s: '#c98a5a', S: '#a86b40', m: '#5a2a1a', c: '#e8a33f', C: '#b57a25', a: '#c0392b',
            p: '#6b4a2b', b: '#3a2a1a', ...EYE,
        },
        legW: 3,
        face: { rows: [6, 10], base: 's', features: 'ewm', back: { s: 'h', S: 'H', e: 'h', w: 'h', m: 'h' } },
        rows: [
            'r..y',
            'yrrg',
            'hgyrgh',
            'hhhhhhhh',
            'hhhhhhhhhh',
            'hhhhhhhhhhhh',
            'hhssssssssHh',
            'hssewssewssh',
            'hsseesseessh',
            'hssssmmssssh',
            'SssssssS',
            'cccccccccccc',
            'caccaccaccac',
            'cccccccccccc',
            'sCCCCCCCCCCs',
            'CCCCCCCC',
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
