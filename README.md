# Arena de Centelhas

Jogo de arena 2D para navegador, em português do Brasil: solte a esfera de energia,
fuja do raio e seja o último de pé. Roda no computador, no notebook e no celular,
sem conta, sem servidor e sem serviços pagos. Os bots são algoritmos locais.

**▶ Jogar agora: https://jonathanbrunosb.github.io/arena-de-centelhas/**

## Como jogar

- Toque/clique em **Jogar**, monte a partida (quem joga, lutadores, bots e arena) e **Começar**.
- Ou toque em **⚡ Desafio do dia**: a mesma partida para todos no dia (arena, nível dos bots, itens e
  decisões dos bots vêm de uma semente da data local). O jogo guarda tentativas e melhor tempo; a revanche
  repete o desafio. O link `?desafio=AAAA-MM-DD` abre o jogo com o desafio em destaque.
- Ou toque em **🪜 Escada de dificuldade**: nove degraus no solo, de 1 bot Calmo até 3 bots Afiados,
  passando pelas quatro arenas. Vencer o degrau mais alto liberado libera o próximo (o botão do resultado
  vira **Próximo degrau**); perder deixa você tentar de novo. Progresso e melhor tempo por degrau ficam
  no aparelho. A montagem livre continua com todos os níveis abertos.
- **Compartilhar resultado** (depois de vencer ou em qualquer tentativa do desafio): usa o compartilhamento
  do celular ou copia um texto curto com tempo, derrubadas, itens, ordem de queda e o link. Não envia nada
  a servidor nenhum.
- Atrás da tela inicial, quatro bots jogam rodadas curtas de verdade (parado com *movimento reduzido*).
- Quando a rodada acaba com uma queda, a câmera desacelera e aproxima da casa da última queda.
- Solte a esfera, saia do alcance do raio (2 casas em cruz) e derrube os adversários.
- O raio para em paredes, atravessa água e quebra só o primeiro bloco de cada direção.
- Arenas: **Ilha da Lagoa** (anel de areia em volta de uma lagoa que o raio atravessa),
  **Platôs Esmeralda** (três platôs ligados por pontes estreitas), **Templo Violeta**
  (quatro alas em volta de um núcleo fechado) e **Arena do Torneio** (pátio murado com
  ringue central aberto).
  Esferas atingidas explodem juntas (reação em cadeia).
- **Itens:** 30% dos blocos quebrados revelam um item — **✦** +1 alcance (até 5), **●** +1 esfera
  simultânea (até 4) ou **»** mais velocidade (até 6 casas/s). Item já exposto queima se outro raio o atingir.
  O placar mostra os atributos de cada lutador.
- **Morte súbita:** nos últimos 30 s a arena se fecha em espiral, de fora para dentro (três anéis).
  As casas que vão fechar piscam em vermelho; quem estiver nelas cai. O duelo final é no centro.
- **Vingança (dupla):** quem cai não fica assistindo. Volta como espírito na borda da arena,
  anda por ela com as próprias teclas (WASD ou setas) e arremessa uma esfera 3 casas para dentro com
  Espaço/Enter, uma a cada 5 s (a primeira 1,5 s depois de cair). As derrubadas valem e aparecem como
  "(vingança)" no resultado. Espíritos não podem ser atingidos e não voltam à arena.
- **Melhor de 3 ou de 5** (etapa *Formato* da montagem): leva a série quem vencer 2 (ou 3) rodadas.
  Os adversários são os mesmos em todas as rodadas; empates não dão ponto. Bolinhas no placar e no
  resultado mostram quem está na frente, e o botão vira **Próxima rodada** e, no fim, **Nova série**.
  Na série a rodada vai até o fim mesmo se você cair (alguém precisa levar o ponto) — os bots terminam
  em velocidade 3×. No solo, a sequência de vitórias passa a contar séries vencidas.
- Último de pé vence. Se ninguém sobrar, ou se o tempo acabar com mais de um de pé, é empate.
- O resultado mostra quem derrubou quem e, no solo, a **sequência de vitórias** e o recorde (guardados
  só no aparelho; a tela inicial mostra o histórico).
- No solo, a rodada termina quando você cai, para a revanche ser imediata.

### Tela

A arena se adapta ao aparelho: o canvas ocupa toda a área de jogo e a grade aparece no
maior tamanho possível. Em telas em pé (celular, tablet na vertical) a arena gira 90° e
vira 11 × 15 (mesmo mapa, mesmas rotas); deitada ou no computador, 15 × 11. O espaço que
sobra é preenchido pelo entorno do cenário (mar, floresta, gramado), nunca por faixas.
Em telas largas (computador, notebook), a arena deitada ganha colunas nas alas:
19 ou 23 em vez de 15, com o mesmo padrão de pilares, os mesmos inícios nos cantos e o
mesmo centro. Assim ela ocupa a largura sem encolher as casas. A orientação é escolhida no início de cada rodada; girar o aparelho no meio da partida
reenquadra a arena sem perder nada.

### Alcance das esferas

Cada esfera ativa marca no chão, em vermelho, as casas que o raio vai atingir. A marca
segue a regra real do raio (para em rochas, quebra o primeiro bloco, atravessa água) e
já conta os itens de alcance de quem soltou; fica mais forte conforme o pavio acaba.

Quando você está dentro do alcance de uma esfera (sua ou de outro), um caminho pontilhado
na sua cor leva até uma casa segura próxima, marcada com um anel. A dica evita casas coladas
em adversários e becos sem saída. Ele some quando você
está a salvo.

Na primeira visita, a partida começa com bots **Calmos**; a escolha fica salva depois.

### Controles

| Dispositivo | Mover | Soltar esfera | Outros |
|---|---|---|---|
| Teclado — Jogador 1 | W A S D | Espaço | Esc pausa · M som |
| Teclado — Jogador 2 | Setas | Enter | |
| Teclado — modo solo | WASD **ou** setas | Espaço **ou** Enter | |
| Celular | Joystick de bolinha (arraste) | Botão da esfera (outro polegar) | ⏸ pausa · 🔊 som |
| Controle (gamepad) | Direcional ou analógico esquerdo | A ou X | Start pausa/continua · B volta · nos menus o direcional navega e A confirma |

Os menus aceitam Tab/setas, Enter para confirmar e clique/toque — e também controle.
**Controles:** qualquer controle com mapeamento padrão (Xbox, PlayStation, Switch Pro e a maioria dos
genéricos, por USB ou Bluetooth). O controle 1 é o Jogador 1 e o controle 2 é o Jogador 2 (no solo,
qualquer controle move você); dá para misturar, por exemplo controle no Jogador 1 e setas + Enter no
Jogador 2. Em celular e tablet a **dupla** aparece quando há dois controles conectados. Desconectar um
controle no meio da partida pausa o jogo; quando o controle tem vibração, ela marca explosões e quedas. Ao trocar de aba ou de
aplicativo, a partida pausa e só volta com **Continuar**.

### Montar a partida

A tela segue quatro etapas, sem repetir informação:

1. **Quem joga:** *Solo* (1 jogador) ou *Dupla* (2 jogadores no mesmo teclado; só em
   dispositivos com teclado — no celular esta etapa não aparece).
2. **Lutadores:** escolha de cada jogador.
3. **Bots:** quantidade (solo: 1 a 3; dupla: nenhum a 2 — a partida sempre tem de 2 a 4
   lutadores) e nível (Calmos, Atentos ou Afiados: muda só o tempo de reação, a margem de
   segurança e a vontade de atacar; as regras físicas são as mesmas para todos).
4. **Arena.**

Uma linha de resumo acima do botão **Começar** mostra a partida montada. Todos jogam
contra todos; em duelos os inícios ficam em cantos opostos.

### Regras (valores iniciais, em `src/core/rules.ts`)

Grade 15 × 11 · rodada de 90 s · pavio de 2 s · alcance inicial 2 · 1 esfera ativa no início ·
velocidade inicial 4 casas/s · itens em 30% dos blocos · morte súbita nos últimos 30 s (3 anéis) ·
mesmo tamanho de colisão e mesmos atributos iniciais para todos.

## Rodar localmente

Requer Node 22 (veja `.nvmrc`; Node só é necessário para desenvolver, testar e gerar o build).

```bash
npm ci
npm run dev          # http://localhost:8080
```

| Comando | O que faz |
|---|---|
| `npm test` | Testes automatizados das regras, do bot e dos mapas (Vitest) |
| `npm run typecheck` | Checagem de tipos (TypeScript) |
| `npm run build` | Gera o site estático em `dist/` |
| `npm run preview` | Serve `dist/` localmente |
| `npm run art` | Regenera os efeitos (`fx.png`) a partir de `art/tiles.mjs` |
| `npm run art:arenas` | Regenera os tilesets das arenas recortando as ilustrações em `referencias/arenas/` (Python + Pillow) |
| `npm run art:import` | Regenera lutadores, esfera e ícones a partir das ilustrações em `art/source/` (Python + Pillow + numpy) |
| `npm run test:e2e` | Teste no navegador (Playwright/Chromium), com `dist/` servido em subcaminho |

Para testar como no GitHub Pages (subcaminho):

```bash
BASE_PATH=/arena-de-centelhas npm run build
BASE_PATH=/arena-de-centelhas npm run preview      # http://localhost:4173/arena-de-centelhas/
node e2e/smoke.cjs http://localhost:4173/arena-de-centelhas/
```

## Publicar no GitHub Pages

O workflow `.github/workflows/pages.yml` testa todo pull request e todo push e, na branch
padrão do repositório (`main`), publica **somente depois** de tipos, testes e build passarem. O artefato publicado é só `dist/`.
A base do Vite vem do `actions/configure-pages` (subcaminho real do site) e é a mesma usada
pelo Phaser para carregar as imagens (`import.meta.env.BASE_URL`).

Passos de conta (uma vez):

1. No GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Leve o código para a branch `main` (merge do pull request).
3. Acompanhe em **Actions → CI e GitHub Pages**. O endereço aparece no job *Publicar*
   (formato `https://<usuário>.github.io/<repositório>/`). Copie-o para o topo deste README.

## Estrutura

```
src/core/      regras puras, sem Phaser: grade, raio, partida, bot (BFS), runner + testes
src/content/   catálogos com ids estáveis (lutadores, arenas) e mapas em texto
src/game/      Phaser: carrega arte e desenha a arena a partir da mesma matriz da simulação
src/app/       telas HTML, placar, entradas de teclado/toque, áudio sintetizado, pausa
art/ scripts/  gerador da pixel art original → public/assets/*.png
e2e/           teste no navegador (desktop, notebook, dois jogadores, celular emulado)
```

## Contribuir com um novo mapa

1. Crie `src/content/maps/<id>.txt` com 15 colunas × 11 linhas (linhas com `;` são comentários):

   | Caractere | Significado |
   |---|---|
   | `#` | parede fixa (bloqueia passagem e raio) |
   | `+` | bloco destrutível |
   | `.` | piso |
   | `~` | água (bloqueia passagem; o raio atravessa) |
   | `=` | piso especial: ponte, ringue ou caminho, conforme o tileset da arena |
   | `1` `2` `3` `4` | inícios dos jogadores |

2. Registre a arena em `src/content/arenas.ts` (`id`, `name`, `blurb`, `backdrop`, `sky`, `pathColor`, `map`).
3. Gere o tileset `public/assets/arenas/<id>.png`: acrescente as caixas de recorte em
   `CROPS` (`scripts/import_arenas.py`) e rode `npm run art:arenas`, ou desenhe à mão
   seguindo `docs/ARTE.md`.
4. Rode `npm test`. Os testes de mapa validam automaticamente: tamanho e moldura, quatro
   inícios em piso, **duas saídas livres por início**, fuga possível depois de soltar a esfera
   no início, conexão de todas as áreas depois de abrir os blocos e rodadas só com bots
   terminando dentro do tempo.

### Terceira arena e quinto lutador

- **Terceira arena:** os passos acima. Nada na lógica muda.
- **Quinto lutador:** coloque a ilustração e rode
  `python3 scripts/import_art.py --raw <id>=ilustracao.png` (remove o fundo e gera sprite e
  retrato), acrescente o `id` em `FIGHTERS` no script e um item em `CHARACTERS`
  (`src/content/characters.ts`). A seleção, o carregamento e os bots já leem o catálogo.
  Com mais de 4 lutadores, os bots sorteiam entre os não escolhidos. Detalhes em `docs/ARTE.md`.

### Edição visual de mapas (Tiled)

Para os 12 mapas previstos, o [Tiled](https://github.com/mapeditor/tiled) é a opção indicada
quando houver arte por camada (decoração, variações de piso). Recomendação: manter os `.txt`
como fonte da regra e, quando necessário, exportar do Tiled em JSON com uma camada `grade`
cujos tiles usem a mesma legenda; um conversor pequeno gera o `.txt`. Assim a simulação e os
testes continuam iguais e o Phaser pode usar o JSON só para decoração.

## Roteiro de expansão

- Lutadores: 4 de 8 prontos — **Ivo** (capitão de casaco carmim), **Nacre** (esgrimista das
  marés), **Vesper** (mestre de kung fu) e **Momo** (leãozinho-guardião). Faltam 4.
- Animação: frente, costas, lado e 2 passos de caminhada lateral por lutador. Próximo passo
  visual: passos de caminhada de frente e de costas.
- Arenas: 4 de 12 prontas (Ilha da Lagoa, Platôs Esmeralda, Templo Violeta, Arena do
  Torneio). Faltam 8. As vistas oblíquas recebidas servem de referência para uma futura
  câmera inclinada; o jogo hoje usa a vista de cima.
- Arte inspirada em franquias só entra com autorização do titular (veja `CREDITS.md`).
- Itens e morte súbita: prontos (0.2.0). Desafio do dia, compartilhar, modo atração e câmera lenta
  final: prontos (0.3.0). Vingança dos eliminados na dupla: pronta (0.4.0). Controle (gamepad): pronto (0.5.0). Melhor de 3/5: pronta (0.6.0). Escada de dificuldade: pronta (0.7.0).
- Próximas oportunidades, priorizadas com dados: `docs/INSPECAO-JOGABILIDADE.md`
  (voltar à arena pela vingança, tutorial na primeira rodada, música).

## Arte, direitos e referências

Toda a arte e os sons distribuídos são originais (detalhes em `CREDITS.md`). Estudos visuais
locais ficam em `referencias/`, que o Git ignora; não os coloque em `public/`.

## Licença

Código e arte próprios: MIT (`LICENSE`). Terceiros: `CREDITS.md` e `public/THIRD_PARTY_NOTICES.txt`.
