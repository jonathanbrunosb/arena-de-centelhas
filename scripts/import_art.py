#!/usr/bin/env python3
"""
Importa a arte dos lutadores e da esfera para o jogo.

Fluxo:
  1. (opcional) --raw id=arquivo.png ...  remove o fundo da ilustração original,
     recorta o personagem e salva a fonte limpa em art/source/<id>.png.
  2. Gera, a partir de art/source/, os arquivos publicados:
       public/assets/fighters/<id>.png         10 quadros de 88×88 (folha de sprites)
       public/assets/fighters/<id>-retrato.png retrato para menus (altura 240)
       public/assets/bomb.png                  2 quadros de 64×64 (esfera e brilho)
       public/favicon.png, public/apple-touch-icon.png

Uso:
  python3 scripts/import_art.py                         # só regenera a partir de art/source
  python3 scripts/import_art.py --raw ivo=ilustracao.png # importa uma ilustração nova

Requer Pillow e numpy (somente para quem edita a arte; o jogo não depende disso).
"""
from __future__ import annotations

import argparse
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'art' / 'source'
PUBLIC = ROOT / 'public'

FIGHTERS = ['ivo', 'nacre', 'vesper', 'momo']
FRAME = 88          # quadro do lutador (px); no jogo vale 22 unidades (escala 0,25)
BOMB_FRAME = 64     # quadro da esfera; no jogo vale 16 unidades
PORTRAIT_H = 240


# ---------------------------------------------------------------------------
# Remoção de fundo


# Limpeza extra por ilustração, só onde o recorte automático deixou resíduo.
# pockets: fundo preso entre partes do desenho · shadow: resto da sombra de contato.
# Ligar só quando necessário: tecidos creme/pêssego têm a mesma cor do fundo.
CLEANUP = {
    'ivo': {'pockets': True, 'shadow': False},
    'momo': {'pockets': False, 'shadow': True},
}


def remove_background(img: Image.Image, step: int = 26, dark: int = 70, pockets: bool = False, shadow: bool = False) -> Image.Image:
    """Crescimento de região a partir das bordas: avança enquanto a cor muda pouco
    de um pixel para o vizinho e o pixel não é escuro (o contorno preto do desenho
    funciona como barreira). Pega gradiente, grade do piso e sombra de contato."""
    rgb = np.asarray(img.convert('RGB')).astype(np.int16)
    h, w, _ = rgb.shape
    lum = rgb.mean(axis=2)
    bg = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if not bg[y, x]:
                bg[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if not bg[y, x]:
                bg[y, x] = True
                q.append((y, x))
    while q:
        y, x = q.popleft()
        c = rgb[y, x]
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < h and 0 <= nx < w and not bg[ny, nx] and lum[ny, nx] > dark:
                if int(np.abs(rgb[ny, nx] - c).max()) < step:
                    bg[ny, nx] = True
                    q.append((ny, nx))

    if pockets or shadow:
        bg |= background_pockets(rgb, bg, pockets, shadow)
    alpha = np.where(bg, 0, 255).astype(np.uint8)
    out = img.convert('RGBA')
    a = Image.fromarray(alpha).filter(ImageFilter.MinFilter(3))  # tira a franja bege
    out.putalpha(a)
    return keep_main(out)


def components(mask: np.ndarray) -> list[list[tuple[int, int]]]:
    h, w = mask.shape
    seen = np.zeros_like(mask)
    comps = []
    ys, xs = np.nonzero(mask)
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if seen[y0, x0]:
            continue
        seen[y0, x0] = True
        comp = [(y0, x0)]
        q = deque(comp)
        while q:
            y, x = q.popleft()
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    comp.append((ny, nx))
                    q.append((ny, nx))
        comps.append(comp)
    return comps


def background_pockets(rgb: np.ndarray, bg: np.ndarray, pockets: bool, shadows: bool) -> np.ndarray:
    """Fundo que ficou preso dentro do desenho (entre pernas, braços) e resto de
    sombra de contato. Compara cada pixel com a cor do fundo na mesma linha (o
    fundo é um degradê): bolsão = quase a mesma cor; sombra = o mesmo tom
    escurecido por igual nos três canais."""
    h = rgb.shape[0]
    row_bg = np.zeros((h, 3))
    last = None
    for y in range(h):
        px = rgb[y][bg[y]]
        if len(px) > 20:
            last = np.median(px, axis=0)
        row_bg[y] = last if last is not None else rgb[y].mean(axis=0)
    ref = row_bg[:, None, :]
    diff = np.abs(rgb - ref).max(axis=2)
    pocket = (~bg) & (diff < 12)
    ratio = rgb / np.maximum(ref, 1)
    spread = ratio.max(axis=2) - ratio.min(axis=2)
    shade = ratio.mean(axis=2)
    shadow = (~bg) & (spread < 0.09) & (shade > 0.45) & (shade < 0.95)

    near_bg = np.zeros_like(bg)
    near_bg[1:, :] |= bg[:-1, :]
    near_bg[:-1, :] |= bg[1:, :]
    near_bg[:, 1:] |= bg[:, :-1]
    near_bg[:, :-1] |= bg[:, 1:]

    out = np.zeros_like(bg)
    for comp in (components(pocket) if pockets else []):
        if len(comp) >= 250:
            for y, x in comp:
                out[y, x] = True
    for comp in (components(shadow) if shadows else []):
        touching = sum(near_bg[y, x] for y, x in comp)
        if len(comp) >= 40 and touching > len(comp) * 0.04:
            for y, x in comp:
                out[y, x] = True
    return out


def keep_main(img: Image.Image, min_ratio: float = 0.02) -> Image.Image:
    """Mantém só os pedaços grandes (descarta poeira de fundo que sobrou)."""
    a = np.asarray(img.getchannel('A')) > 0
    h, w = a.shape
    label = np.zeros((h, w), dtype=np.int32)
    sizes = [0]
    cur = 0
    for y in range(h):
        for x in range(w):
            if a[y, x] and not label[y, x]:
                cur += 1
                n = 0
                q = deque([(y, x)])
                label[y, x] = cur
                while q:
                    cy, cx = q.popleft()
                    n += 1
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < h and 0 <= nx < w and a[ny, nx] and not label[ny, nx]:
                            label[ny, nx] = cur
                            q.append((ny, nx))
                sizes.append(n)
    biggest = max(sizes)
    keep = {i for i, s in enumerate(sizes) if i and s >= biggest * min_ratio}
    mask = np.isin(label, list(keep))
    arr = np.asarray(img).copy()
    arr[..., 3] = np.where(mask, arr[..., 3], 0)
    return Image.fromarray(arr)


def crop(img: Image.Image, pad: int = 4) -> Image.Image:
    box = img.getchannel('A').getbbox()
    if not box:
        raise SystemExit('imagem vazia depois da remoção de fundo')
    x0, y0, x1, y1 = box
    return img.crop((max(0, x0 - pad), max(0, y0 - pad), min(img.width, x1 + pad), min(img.height, y1 + pad)))


# ---------------------------------------------------------------------------
# Redimensionamento e quadros


def fit(img: Image.Image, w: int, h: int, bottom_pad: int = 1) -> Image.Image:
    """Encaixa mantendo proporção, centralizado e apoiado na base (pés no chão)."""
    k = min(w / img.width, (h - bottom_pad) / img.height)
    size = (max(1, round(img.width * k)), max(1, round(img.height * k)))
    small = img.convert('RGBa').resize(size, Image.Resampling.LANCZOS).convert('RGBA')
    frame = Image.new('RGBA', (w, h))
    frame.alpha_composite(small, ((w - size[0]) // 2, h - bottom_pad - size[1]))
    return frame


def squash(frame: Image.Image, sy: float) -> Image.Image:
    """Achata/estica levemente mantendo os pés na base (passo de caminhada)."""
    nh = round(frame.height * sy)
    s = frame.convert('RGBa').resize((frame.width, nh), Image.Resampling.LANCZOS).convert('RGBA')
    out = Image.new('RGBA', frame.size)
    out.alpha_composite(s, (0, frame.height - nh))
    return out


def silhouette(frame: Image.Image) -> Image.Image:
    white = Image.new('RGBA', frame.size, (255, 255, 255, 255))
    white.putalpha(frame.getchannel('A'))
    return white


def strip(frames: list[Image.Image]) -> Image.Image:
    out = Image.new('RGBA', (frames[0].width * len(frames), frames[0].height))
    for i, f in enumerate(frames):
        out.alpha_composite(f, (i * f.width, 0))
    return out


def fighter_sheet(src: Image.Image) -> Image.Image:
    """10 quadros no layout do jogo: frente×3, costas×3, lado×3, atingido.
    Com uma única ilustração, os três grupos usam a mesma pose; o passo é um
    pequeno balanço (estica/achata) e o lado esquerdo é espelhado pelo jogo."""
    base = fit(src, FRAME, FRAME)
    step_a = squash(base, 1.04)
    step_b = squash(base, 0.95)
    walk = [base, step_a, step_b]
    return strip(walk * 3 + [silhouette(base)])


def portrait(src: Image.Image) -> Image.Image:
    k = PORTRAIT_H / src.height
    return src.convert('RGBa').resize((round(src.width * k), PORTRAIT_H), Image.Resampling.LANCZOS).convert('RGBA')


def bomb_sheet(src: Image.Image) -> Image.Image:
    inner = BOMB_FRAME - 6
    a = fit(src, inner, inner, bottom_pad=0)
    f0 = Image.new('RGBA', (BOMB_FRAME, BOMB_FRAME))
    f0.alpha_composite(a, (3, 3))
    bright = ImageEnhance.Brightness(a).enhance(1.35)
    glow = Image.new('RGBA', (BOMB_FRAME, BOMB_FRAME))
    halo = Image.new('RGBA', a.size, (255, 200, 80, 0))
    halo.putalpha(a.getchannel('A').point(lambda v: v * 0.8))
    halo = halo.filter(ImageFilter.GaussianBlur(3))
    glow.alpha_composite(halo, (3, 3))
    glow.alpha_composite(bright, (3, 3))
    return strip([f0, glow])


def icons(src: Image.Image) -> None:
    for size, name, bg in ((32, 'favicon.png', None), (180, 'apple-touch-icon.png', (27, 16, 48, 255))):
        canvas = Image.new('RGBA', (size, size), bg or (0, 0, 0, 0))
        pad = 0 if size < 64 else size // 10
        canvas.alpha_composite(fit(src, size - 2 * pad, size - 2 * pad, bottom_pad=0), (pad, pad))
        canvas.save(PUBLIC / name, optimize=True)
        print('gerado', (PUBLIC / name).relative_to(ROOT))


# ---------------------------------------------------------------------------


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--raw', nargs='*', default=[], metavar='id=arquivo', help='ilustrações originais para importar')
    args = ap.parse_args()

    SOURCE.mkdir(parents=True, exist_ok=True)
    for item in args.raw:
        ident, path = item.split('=', 1)
        img = Image.open(path)
        if img.mode == 'RGBA' and img.getchannel('A').getextrema()[0] == 0:
            clean = crop(img)  # já tem transparência
        else:
            clean = crop(remove_background(img, **CLEANUP.get(ident, {})))
        clean.save(SOURCE / f'{ident}.png', optimize=True)
        print('fonte', (SOURCE / f'{ident}.png').relative_to(ROOT), clean.size)

    out = PUBLIC / 'assets' / 'fighters'
    out.mkdir(parents=True, exist_ok=True)
    for ident in FIGHTERS:
        src = Image.open(SOURCE / f'{ident}.png').convert('RGBA')
        fighter_sheet(src).save(out / f'{ident}.png', optimize=True)
        portrait(src).save(out / f'{ident}-retrato.png', optimize=True)
        print('gerado', (out / f'{ident}.png').relative_to(ROOT), '+ retrato')

    bomb = Image.open(SOURCE / 'esfera.png').convert('RGBA')
    bomb_sheet(bomb).save(PUBLIC / 'assets' / 'bomb.png', optimize=True)
    print('gerado', (PUBLIC / 'assets' / 'bomb.png').relative_to(ROOT))
    icons(bomb)


if __name__ == '__main__':
    main()
