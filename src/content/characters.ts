/**
 * Catálogo de lutadores. O `id` é estável: é usado no nome do arquivo de arte
 * (public/assets/fighters/<id>.png), no armazenamento local e nos testes.
 * Para trocar a arte por uma versão autorizada, basta substituir o PNG
 * mantendo o mesmo layout de quadros (veja docs/ARTE.md).
 *
 * Todos os lutadores têm o mesmo alcance, velocidade e área de colisão: a
 * diferença é apenas visual.
 */
export interface CharacterDef {
    id: string;
    name: string;
    /** Frase curta exibida na seleção. */
    tagline: string;
    /** Cor principal para miniaturas e fallback de arte. */
    color: string;
}

export const CHARACTERS: readonly CharacterDef[] = [
    { id: 'lume', name: 'Lume', tagline: 'Lutadora de cabelo em brasa e kimono turquesa', color: '#1f9e8f' },
    { id: 'torio', name: 'Tório', tagline: 'Guerreiro de elmo de chifres e peitoral de cobre', color: '#6a1626' },
    { id: 'nix', name: 'Nix', tagline: 'Brutamontes risonho de gorro e capa vermelha', color: '#7fd1a8' },
    { id: 'jandaia', name: 'Jandaia', tagline: 'Alienígena de penas, crista e cauda', color: '#3fa34d' },
];

export function characterById (id: string): CharacterDef
{
    return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

/** Identificação de cada posição na partida: cor + símbolo (não depende só de cor). */
export interface SlotStyle {
    color: string;
    colorNum: number;
    symbol: 'triangle' | 'circle' | 'square' | 'diamond';
    glyph: string;
    label: string;
}

export const SLOT_STYLES: readonly SlotStyle[] = [
    { color: '#ffd23f', colorNum: 0xffd23f, symbol: 'triangle', glyph: '▲', label: 'amarelo' },
    { color: '#3fd8ff', colorNum: 0x3fd8ff, symbol: 'circle', glyph: '●', label: 'ciano' },
    { color: '#ff5ec4', colorNum: 0xff5ec4, symbol: 'square', glyph: '■', label: 'magenta' },
    { color: '#a6ff4d', colorNum: 0xa6ff4d, symbol: 'diamond', glyph: '◆', label: 'lima' },
];
