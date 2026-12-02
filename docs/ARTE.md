# Trocar ou acrescentar arte

Há duas origens de arte:

| O quê | Fonte | Gerador | Saída publicada |
|---|---|---|---|
| Lutadores, esfera e ícones | ilustrações em `art/source/<id>.png` (fundo já removido) | `npm run art:import` (`scripts/import_art.py`, Python + Pillow + numpy) | `public/assets/fighters/<id>.png`, `<id>-retrato.png`, `public/assets/bomb.png`, `public/favicon.png`, `public/apple-touch-icon.png` |
| Tilesets das arenas e efeitos | `art/tiles.mjs` | `npm run art` | `public/assets/arenas/<id>.png`, `public/assets/fx.png` |

O jogo encontra os arquivos pelos identificadores estáveis do catálogo
(`src/content/characters.ts` e `src/content/arenas.ts`). Se um arquivo faltar, usa um
substituto colorido e continua jogável. Arte de franquias de terceiros só com autorização
do titular.

## Importar uma ilustração nova

```bash
python3 scripts/import_art.py --raw ivo=Ivo_Full_HD.png esfera=bomba.png
```

1. Remove o fundo por crescimento de região a partir das bordas (o contorno escuro do
   desenho é a barreira) e recorta. Se sobrar fundo preso entre partes do corpo ou resto
   de sombra, ligue `pockets`/`shadow` só para aquela ilustração em `CLEANUP` no script —
   tecidos creme/pêssego têm a mesma cor do fundo e seriam apagados se a limpeza fosse geral.
2. Salva a fonte limpa em `art/source/<id>.png` (versionada; sem ela não há como regenerar).
3. Gera os arquivos publicados. Sem `--raw`, só regenera a partir de `art/source/`.

Imagens com fundo transparente (como a esfera) pulam a etapa 1.

## Lutador — `public/assets/fighters/<id>.png`

Faixa com 10 quadros de 88 × 88 px (880 × 88), pés apoiados na base. A arena é desenhada
com zoom 4, então cada quadro aparece com 22 × 22 unidades (1,4 casa de altura); a
colisão continua sendo uma casa de 16 × 16 para todos.

| Quadro | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|---|
| Uso | frente parado | frente passo A | frente passo B | costas parado | costas A | costas B | lado (olhando à direita) parado | lado A | lado B | silhueta branca (atingido) |

Hoje cada lutador tem uma única ilustração: os três grupos usam a mesma pose, o passo é um
leve estica/achata e o lado esquerdo é o direito espelhado. Ao receber ilustrações de costas
e de lado, basta colocá-las nos quadros 3–8.

`<id>-retrato.png` (altura 240) aparece na seleção de lutadores.

## Esfera — `public/assets/bomb.png`

2 quadros de 64 × 64 (`0` normal, `1` brilhando), exibidos com 16 × 16 unidades. O jogo
alterna os quadros e pulsa cada vez mais rápido conforme o pavio acaba.

## Arena — `public/assets/arenas/<id>.png`

7 quadros de 16 × 16 px (112 × 16): `0` piso A · `1` piso B · `2` parede · `3` bloco
destrutível · `4` água A · `5` água B · `6` piso especial (ponte no Pátio/Arquipélago,
caminho de pedras no Jardim, passarela dourada no Terraço — casas `=` do mapa).

## Efeitos — `public/assets/fx.png`

8 quadros de 16 × 16: `0`–`1` esfera antiga (não usada) · `2` centro do raio ·
`3` braço do raio (horizontal) · `4` ponta do raio (aponta para a direita) · `5` sombra
de contato · `6` marca de atingido (branca; recebe a cor do jogador) · `7` faísca.

## Prancha de conferência

`node scripts/build-art.mjs --preview /caminho/prancha.png` gera uma prancha ampliada
com todos os quadros (não é publicada).
