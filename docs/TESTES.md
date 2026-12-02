# Relatório de testes — versão 0.1.0 (02/12/2026)

Legenda do tipo: **A** = teste automatizado (Node/Vitest) · **N** = navegador real
automatizado (Chromium headless via Playwright) · **E** = celular **emulado** no Chromium
(viewport, toque e multitoque via CDP) · **R** = aparelho real.

## Automatizados (Vitest) — 81/81 aprovados

Inclui as quatro arenas também na versão em pé (11 × 15), a equivalência casa a casa entre as
duas orientações e a escolha automática da orientação.

Versão com os lutadores Ivo, Nacre, Vesper e Momo e a nova esfera: arena em zoom 4, sprites em
alta definição; todas as baterias abaixo foram repetidas sem falhas e sem arte ausente.

`npm test`: bloqueio por parede · primeiro bloco destrutível · bloco atingido por dois raios ·
reação em cadeia que volta à origem (cada esfera detona uma vez) · dano simultâneo e empate
sem sobreviventes · sobrevivente vence quando dois caem juntos · empate por tempo · fim no solo
quando o humano cai · liberação da casa inicial da esfera (sai, não volta; pode voltar antes de
sair) · outro lutador não entra na esfera · uma esfera ativa · velocidade e parede · fuga do bot
nos três níveis · bot não solta esfera sem rota de fuga · bot solta esfera quando há fuga ·
validade dos inícios, saídas livres, fuga a partir do início e conectividade dos dois mapas ·
rodadas só com bots terminando no tempo (2 arenas × 3 níveis × 4 sementes) · 1 humano × 1 bot ·
raios se dissipam após o fim · os mesmos testes de mapa para as quatro arenas · identidade do
as quatro arenas (lagoa da Ilha que o raio atravessa, canais e pontes dos Platôs, núcleo
fechado do Templo, ringue livre do Torneio; perfis de obstáculos distintos) · inícios em cantos
opostos com 2 lutadores · humano contra 1, 2 e 3 bots nas quatro arenas.

Simulação de 30 rodadas só com bots (nível Atentos) por arena:

| Arena | Vitórias / empates por tempo | Duração média | 1ª queda média |
|---|---|---|---|
| Ilha da Lagoa | 10 / 19 (1 empate sem sobreviventes) | 81 s | 30 s |
| Platôs Esmeralda | 14 / 16 | 79 s | 38 s |
| Templo Violeta | 4 / 26 | 84 s | 35 s |
| Arena do Torneio | 11 / 19 | 80 s | 27 s |

Também: `npm ci`, `npm run typecheck` e `npm run build` sem erros.

## Navegador — `dist/` servido em `/arena-de-centelhas/` — 79/79 aprovados (inclui tablet Android e Android de 320 px emulados, retrato e paisagem, a verificação de que a arena ocupa toda a área e de que placar e cronômetro ficam numa linha só no celular)

| Perfil | Navegador | Tela (CSS px) | Tipo | Resultado |
|---|---|---|---|---|
| Notebook | Chromium headless (Playwright 1.63) | 1366 × 657 (1366 × 768 com barra do navegador) | N | Fluxo só por teclado (Jogar → Começar → partida → Esc pausa → Enter retoma → resultado → Enter revanche); WASD move; Espaço solta; arena, placar e ações cabem; perder o foco pausa; recarregar funciona; imagens carregadas do subcaminho; 0 erros no console |
| PC, dois jogadores | Chromium headless | 1920 × 969 | N | Modo local escolhido pelas setas; J1 (WASD/Espaço) e J2 (setas/Enter) movem e soltam esferas ao mesmo tempo; rodada completa; revanche por clique |
| iPhone 13 | Chromium emulando iPhone 13 | 390 × 664 retrato → 664 × 390 paisagem | E | Solo por toque; direcional e esfera abaixo da arena em retrato e nas laterais em paisagem; alvos ≥ 48 px; sem rolagem; dois dedos (segura direção + toca esfera); soltar um dedo mantém o outro; rotação durante o jogo preserva tempo/placar/posições; troca de app pausa e limpa toques; revanche por toque |
| Pixel 7 | Chromium emulando Pixel 7 | 412 × 839 → 839 × 412 | E | Mesmos itens do iPhone 13: todos aprovados |
| Movimento reduzido | Chromium (`prefers-reduced-motion: reduce`) | 1280 × 720 | N | Rodada completa sem erros |
| Som | Chromium | 1280 × 720 | N | AudioContext criado após interação e em estado `running`; botão/tecla M silencia e a preferência persiste ao recarregar. Não houve audição humana. |

## Endereço publicado — https://jonathanbrunosb.github.io/arena-de-centelhas/ — 42/42 aprovados

A mesma bateria do navegador foi repetida contra o site publicado pelo GitHub Pages
(notebook, PC com dois jogadores, iPhone 13 e Pixel 7 emulados): imagens servidas do
subcaminho, rodadas completas, pausa, rotação e revanche por teclado, clique e toque, sem
erros no console. Rodadas solo completas nas quatro arenas, sem erros e sem arte ausente.

## Pendentes (não executados nesta entrega)

- **Aparelho real (R):** Safari no iPhone e Chrome no Android — não havia aparelho disponível.
  Itens a conferir: barra de gestos/recorte, multitoque real, desbloqueio de áudio no iOS,
  desempenho em aparelho de entrada.
- **Safari/WebKit e Firefox de desktop:** só o Chromium estava instalado.

Para repetir: `npm run build` com `BASE_PATH=/arena-de-centelhas`, `npm run preview` e
`node e2e/smoke.cjs http://localhost:4173/arena-de-centelhas/` (as capturas vão para `e2e/shots/`).
