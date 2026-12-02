#!/usr/bin/env python3
"""
Importa a arte dos lutadores e da esfera para o jogo.

Fluxo:
  1. (opcional) --raw id=arquivo.png ...  remove o fundo da ilustração original,
     recorta o personagem e salva a fonte limpa em art/source/<id>.png.
  2. Gera, a partir de art/source/, os arquivos publicados:
       public/assets/fighters/<id>.png         10 quadros de 112×88 (folha de sprites)
       public/assets/fighters/<id>-retrato.png retrato para menus (altura 240)
       public/assets/bomb.png                  2 quadros de 64×64 (esfera e brilho)
       public/favicon.png, public/apple-touch-icon.png

Uso:
  python3 scripts/import_art.py                         # só regenera a partir de art/source
  python3 scripts/import_art.py --raw ivo=ilustracao.png # importa uma ilustração nova (frente)
  python3 scripts/import_art.py --sheet ivo=prancha.png  # prancha 2×2: costas, lado, passo 1, passo 2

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
FRAME_W = 112       # quadro do lutador (px); no jogo vale 28 × 22 unidades (escala 0,25)
FRAME_H = 88
# Vistas de cada lutador em art/source/: <id>.png (frente) e, se existirem,
# <id>-costas.png, <id>-lado.png, <id>-passo1.png, <id>-passo2.png.
VIEWS = ['costas', 'lado', 'passo1', 'passo2']
# Posição de cada vista numa prancha 2 × 2 (--sheet).
SHEET_LAYOUT = {'costas': (0, 0), 'lado': (1, 0), 'passo1': (0, 1), 'passo2': (1, 1)}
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
    'ivo-costas': {'pockets': True},
    'ivo-passo1': {'pockets': True},
    'vesper-costas': {'pockets': True},
    'vesper-passo1': {'pockets': True},
    'momo-costas': {'pockets': True},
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
    lum = rgb.mean(axis=2)
    for comp in (components(pocket) if pockets else []):
        if len(comp) < 120:
            continue
        # Fundo preso é cercado pelo contorno escuro do desenho; tecido claro
        # (calça creme, pelagem) é cercado por mais tecido. Mede o anel em volta.
        m = np.zeros_like(bg)
        ys, xs = zip(*comp)
        m[list(ys), list(xs)] = True
        ring = np.zeros_like(m)
        for dy in range(-2, 3):
            for dx in range(-2, 3):
                ring |= np.roll(np.roll(m, dy, 0), dx, 1)
        ring &= ~m
        if (lum[ring] < 110).mean() >= 0.25:
            out |= m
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


def foot_anchor(img: Image.Image, band: float = 0.08) -> float:
    """Centro horizontal dos pés (média ponderada pelo alfa nas linhas de baixo).
    Alinhar por aqui evita que cauda, capa ou espada desloquem o corpo no quadro."""
    a = np.asarray(img.getchannel('A')).astype(float)
    h = a.shape[0]
    rows = a[int(h * (1 - band)):]
    xs = np.arange(a.shape[1])
    total = rows.sum()
    return float((rows.sum(axis=0) * xs).sum() / total) if total else img.width / 2


def place(img: Image.Image, k: float, anchor: float) -> Image.Image:
    """Escala por k e posiciona com os pés no centro e na base do quadro."""
    size = (max(1, round(img.width * k)), max(1, round(img.height * k)))
    small = img.convert('RGBa').resize(size, Image.Resampling.LANCZOS).convert('RGBA')
    frame = Image.new('RGBA', (FRAME_W, FRAME_H))
    frame.alpha_composite(small, (round(FRAME_W / 2 - anchor * k), FRAME_H - 1 - size[1]))
    return frame


def fighter_sheet(ident: str) -> Image.Image:
    """10 quadros: frente×3, costas×3, lado×3 (parado, passo 1, passo 2), atingido.
    Todas as vistas usam a mesma escala (a altura em pé da frente vale a do lado)
    e ficam alinhadas pelos pés. Sem uma vista, usa a frente; frente e costas
    andam com um leve estica/achata."""
    front = Image.open(SOURCE / f'{ident}.png').convert('RGBA')
    views = {'frente': front}
    for v in VIEWS:
        f = SOURCE / f'{ident}-{v}.png'
        if f.exists():
            views[v] = Image.open(f).convert('RGBA')

    # Unidades comuns: tudo convertido para a escala da prancha de vistas.
    ref = views['lado'] if 'lado' in views else views.get('costas')
    unit = {name: (ref.height / front.height if name == 'frente' and ref is not None else 1.0) for name in views}
    k = float('inf')
    for name, im in views.items():
        u = unit[name]
        ax = foot_anchor(im)
        k = min(k, (FRAME_H - 1) / (im.height * u), (FRAME_W / 2) / max(ax * u, 1), (FRAME_W / 2) / max((im.width - ax) * u, 1))

    def frame(name: str) -> Image.Image:
        im = views.get(name, front)
        return place(im, k * unit.get(name, unit['frente']), foot_anchor(im))

    f_front = frame('frente')
    f_back = frame('costas')
    f_side = frame('lado')
    side_walk = [frame('passo1'), frame('passo2')] if 'passo1' in views and 'passo2' in views else [squash(f_side, 1.04), squash(f_side, 0.95)]
    return strip([
        f_front, squash(f_front, 1.04), squash(f_front, 0.95),
        f_back, squash(f_back, 1.04), squash(f_back, 0.95),
        f_side, *side_walk,
        silhouette(f_front),
    ])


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
    ap.add_argument('--sheet', nargs='*', default=[], metavar='id=arquivo',
                    help='prancha 2×2 com costas, lado, passo 1 e passo 2 de um lutador')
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

    for item in args.sheet:
        ident, path = item.split('=', 1)
        sheet = Image.open(path).convert('RGB')
        hw, hh = sheet.width // 2, sheet.height // 2
        inset = 6  # descarta a emenda entre os quadrantes
        for view, (cx, cy) in SHEET_LAYOUT.items():
            quad = sheet.crop((cx * hw + inset, cy * hh + inset, (cx + 1) * hw - inset, (cy + 1) * hh - inset))
            name = f'{ident}-{view}'
            clean = crop(remove_background(quad, **CLEANUP.get(name, CLEANUP.get(ident + '-*', {}))))
            clean.save(SOURCE / f'{name}.png', optimize=True)
            print('fonte', (SOURCE / f'{name}.png').relative_to(ROOT), clean.size)

    out = PUBLIC / 'assets' / 'fighters'
    out.mkdir(parents=True, exist_ok=True)
    for ident in FIGHTERS:
        src = Image.open(SOURCE / f'{ident}.png').convert('RGBA')
        fighter_sheet(ident).save(out / f'{ident}.png', optimize=True)
        portrait(src).save(out / f'{ident}-retrato.png', optimize=True)
        print('gerado', (out / f'{ident}.png').relative_to(ROOT), '+ retrato')

    bomb = Image.open(SOURCE / 'esfera.png').convert('RGBA')
    bomb_sheet(bomb).save(PUBLIC / 'assets' / 'bomb.png', optimize=True)
    print('gerado', (PUBLIC / 'assets' / 'bomb.png').relative_to(ROOT))
    icons(bomb)


if __name__ == '__main__':
    main()
