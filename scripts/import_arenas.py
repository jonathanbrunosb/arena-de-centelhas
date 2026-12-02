#!/usr/bin/env python3
"""
Gera os tilesets das arenas recortando texturas genéricas das ilustrações de cenário.

As ilustrações completas ficam em referencias/arenas/ (ignorado pelo Git: elas trazem
elementos de terceiros que não são distribuídos). Daqui só saem recortes de uma casa:
piso, rocha, caixote, água e piso especial. Nada de construções, emblemas ou objetos
reconhecíveis.

Uso: python3 scripts/import_arenas.py [pasta-das-ilustrações]
(Arenas sem água repetem o piso nos quadros de água: o mapa delas não tem '~'.)
Saída: public/assets/arenas/<id>.png, 7 quadros de 64 × 64 (ordem em docs/ARTE.md).
Requer Pillow.
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
REF = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'referencias' / 'arenas'
OUT = ROOT / 'public' / 'assets' / 'arenas'
TILE = 64
ORDER = ['floorA', 'floorB', 'wall', 'block', 'waterA', 'waterB', 'special']

# Caixas (x0, y0, x1, y1) na vista de cima (Zenital.webp, 1920 × 1080). Pisos vão de
# uma linha do rejunte à seguinte, para emendar sem costura; a grade das ilustrações
# nem sempre é quadrada (Torneio: 49 × 45 px por casa).
CROPS: dict[str, dict] = {
    'ilha': {
        'src': 'Kame_House/Zenital.webp',
        'floorA': (598, 291, 655, 346),
        'floorB': (940, 291, 997, 346),
        'wall': (438, 222, 502, 286),
        'block': (708, 286, 772, 350),
        'waterA': (870, 600, 930, 660),
        'waterB': (930, 640, 990, 700),
        'special': (598, 291, 655, 346),
    },
    'platos': {
        'src': 'Namekusei/Zenital.webp',
        'floorA': (299, 226, 355, 289),
        'floorB': (355, 226, 413, 289),
        'wall': (237, 292, 297, 352),
        'block': (407, 347, 467, 407),
        'waterA': (640, 440, 700, 500),
        'waterB': (1210, 440, 1270, 500),
        'special': (640, 305, 700, 365),
    },
    'templo': {
        'src': 'Planeta_de_Bills/Zenital.webp',
        'floorA': (475, 453, 516, 494),
        'floorB': (475, 453, 516, 494),
        'wall': (388, 203, 432, 247),
        'block': (590, 243, 634, 287),
        'waterA': (475, 453, 516, 494),
        'waterB': (475, 453, 516, 494),
        'special': (940, 860, 982, 902),
    },
    'coliseu': {
        'src': 'Torneio/Zenital.webp',
        'floorA': (466, 492, 515, 536),
        'floorB': (564, 536, 614, 580),
        'wall': (703, 265, 777, 345),
        'block': (513, 315, 567, 369),
        'waterA': (466, 492, 515, 536),
        'waterB': (466, 492, 515, 536),
        'special': (925, 495, 975, 545),
    },
}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for ident, spec in CROPS.items():
        src = Image.open(REF / spec['src']).convert('RGB')
        sheet = Image.new('RGB', (TILE * len(ORDER), TILE))
        for i, name in enumerate(ORDER):
            tile = src.crop(spec[name]).resize((TILE, TILE), Image.Resampling.LANCZOS)
            sheet.paste(tile, (i * TILE, 0))
        sheet.save(OUT / f'{ident}.png', optimize=True)
        print('gerado', (OUT / f'{ident}.png').relative_to(ROOT))


if __name__ == '__main__':
    main()
