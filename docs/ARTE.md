# Trocar ou acrescentar arte

Os PNGs em `public/assets` são gerados por `npm run art` a partir de `art/*.mjs`.
Também podem ser substituídos por arte desenhada à mão ou **autorizada pelo titular**,
desde que o layout de quadros abaixo seja mantido. O jogo encontra os arquivos pelos
identificadores estáveis do catálogo (`src/content/characters.ts` e `src/content/arenas.ts`).
Se um arquivo faltar, o jogo usa um substituto colorido e continua jogável.

## Lutador — `public/assets/fighters/<id>.png`

Faixa horizontal com 10 quadros de 16 × 20 px (160 × 20), pés na linha 18:

| Quadro | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|---|
| Uso | frente parado | frente passo A | frente passo B | costas parado | costas A | costas B | lado (olhando à direita) parado | lado A | lado B | silhueta branca (atingido) |

A esquerda usa o quadro de lado espelhado. Todos os lutadores ocupam uma casa (16 × 16)
para colisão, independentemente do desenho.

## Arena — `public/assets/arenas/<id>.png`

7 quadros de 16 × 16 px (112 × 16): `0` piso A · `1` piso B · `2` parede · `3` bloco
destrutível · `4` água A · `5` água B · `6` piso especial (ponte no Pátio/Arquipélago,
caminho de pedras no Jardim, passarela dourada no Terraço — casas `=` do mapa).

## Efeitos — `public/assets/fx.png`

8 quadros de 16 × 16: `0` esfera · `1` esfera brilhando · `2` centro do raio ·
`3` braço do raio (horizontal) · `4` ponta do raio (aponta para a direita) · `5` sombra
de contato · `6` marca de atingido (branca; recebe a cor do jogador) · `7` faísca.

## Prancha de conferência

`node scripts/build-art.mjs --preview /caminho/prancha.png` gera uma prancha ampliada
com todos os quadros (não é publicada).
