# Trocar ou acrescentar arte

Há duas origens de arte:

| O quê | Fonte | Gerador | Saída publicada |
|---|---|---|---|
| Lutadores, esfera e ícones | ilustrações em `art/source/<id>.png` (fundo já removido) | `npm run art:import` (`scripts/import_art.py`, Python + Pillow + numpy) | `public/assets/fighters/<id>.png`, `<id>-retrato.png`, `public/assets/bomb.png`, `public/favicon.png`, `public/apple-touch-icon.png` |
| Tilesets das arenas | vistas de cima em `referencias/arenas/<pasta>/Zenital.webp` (fora do Git) | `npm run art:arenas` (`scripts/import_arenas.py`, Python + Pillow) | `public/assets/arenas/<id>.png` |
| Efeitos | `art/tiles.mjs` | `npm run art` | `public/assets/fx.png` |

O jogo encontra os arquivos pelos identificadores estáveis do catálogo
(`src/content/characters.ts` e `src/content/arenas.ts`). Se um arquivo faltar, usa um
substituto colorido e continua jogável. Arte de franquias de terceiros só com autorização
do titular.

## Importar uma ilustração nova

```bash
# Frente (ilustração única) e esfera
python3 scripts/import_art.py --raw ivo=Ivo_Full_HD.png esfera=bomba.png
# Prancha 2 × 2 com as outras vistas: costas | lado parado / passo 1 | passo 2
python3 scripts/import_art.py --sheet ivo=Ivo_vistas.png
```

1. Remove o fundo por crescimento de região a partir das bordas (o contorno escuro do
   desenho é a barreira) e recorta. Na prancha, cada quadrante é tratado separadamente.
2. Fundo preso entre partes do corpo (entre as pernas, entre braço e tronco): ligue
   `pockets` para aquela vista em `CLEANUP` no script (ex.: `'ivo-costas'`). Só é removido
   o trecho da cor do fundo cercado pelo contorno escuro, o que preserva tecidos claros.
   Resto de sombra de contato: `shadow`.
3. Salva as fontes limpas em `art/source/<id>.png` (frente) e
   `<id>-costas.png`, `<id>-lado.png`, `<id>-passo1.png`, `<id>-passo2.png` (versionadas).
4. Gera os arquivos publicados. Sem `--raw`/`--sheet`, só regenera a partir de `art/source/`.

Imagens com fundo transparente (como a esfera) pulam a etapa 1.

## Lutador — `public/assets/fighters/<id>.png`

Faixa com 10 quadros de 128 × 88 px (1280 × 88). A arena é desenhada com zoom 4, então
cada quadro aparece com 32 × 22 unidades; a colisão continua sendo uma casa de 16 × 16.

| Quadro | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|---|
| Uso | frente | frente balanço A | frente balanço B | costas | costas balanço A | costas balanço B | lado (olhando à direita) | passo 1 | passo 2 | silhueta branca (atingido) |

- Todas as vistas do mesmo lutador usam **uma única escala** (a altura em pé da frente é
  igualada à do lado) e ficam **alinhadas pelos pés**, medidos nas linhas de baixo do
  desenho — cauda, capa ou espada não deslocam o corpo entre quadros.
- Andando para os lados, o jogo alterna passo 1 e passo 2; para a esquerda, espelha.
  Para frente e para trás, usa um leve balanço (não há ilustrações de caminhada de frente
  e de costas; se vierem, basta colocá-las nos quadros 1–2 e 4–5).
- Faltando uma vista, o quadro usa a frente.

`<id>-retrato.png` (altura 240) aparece na seleção de lutadores.

## Esfera — `public/assets/bomb.png`

2 quadros de 64 × 64 (`0` normal, `1` brilhando), exibidos com 16 × 16 unidades. O jogo
alterna os quadros e pulsa cada vez mais rápido conforme o pavio acaba.

## Arena — `public/assets/arenas/<id>.png`

8 quadros de 64 × 64 px (512 × 64), exibidos em 16 unidades por casa: `0` piso A ·
`1` piso B · `2` parede (rocha/coluna) · `3` bloco destrutível (caixote) · `4` água A ·
`5` água B · `6` piso especial (casas `=`: ponte nos Platôs, ringue no Torneio) ·
`7` entorno (mar, floresta, gramado), repetido de forma espelhada em volta da arena para
preencher a tela.

Os quadros são recortes de uma casa das vistas de cima. Para o piso emendar sem costura,
a caixa vai de uma linha do rejunte à seguinte (a grade das ilustrações nem sempre é
quadrada). Recorte só texturas genéricas: nada de construções, emblemas ou objetos
reconhecíveis. As caixas ficam em `CROPS`, em `scripts/import_arenas.py`.

## Efeitos — `public/assets/fx.png`

8 quadros de 16 × 16: `0`–`1` esfera antiga (não usada) · `2` centro do raio ·
`3` braço do raio (horizontal) · `4` ponta do raio (aponta para a direita) · `5` sombra
de contato · `6` marca de atingido (branca; recebe a cor do jogador) · `7` faísca.

## Prancha de conferência

`node scripts/build-art.mjs --preview /caminho/prancha.png` gera uma prancha ampliada
com todos os quadros (não é publicada).
