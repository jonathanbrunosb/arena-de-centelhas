# Relatório de testes — versão 0.7.2 (02/12/2026)

Correção da tela "trêmula" no celular e joystick de bolinha.

- **Causa (vídeo do iPhone):** a barra do Safari aparecendo e sumindo mudava a altura útil a cada toque;
  a área da arena mudava de tamanho, o canvas era esticado por CSS (100%) até a resolução ser refeita e o
  enquadramento era recalculado a cada evento. A dica e o placar também mudavam de altura.
- **Correção:** altura estável (`100svh`), canvas com tamanho em px definido junto com a resolução (nunca
  esticado), redimensionamento com espera de 150 ms e limite de 2 px, dica de uma linha com altura fixa no
  toque e placar compacto sem atributos que mudem a largura.
- **Joystick:** base circular com bolinha que segue o polegar; zona morta de 22% do raio e histerese de
  35% perto da diagonal (a direção não fica alternando); vibração curta ao trocar de direção (Android).
- **Automatizados (Vitest): 127/127** — +3 do joystick (zona morta, eixo dominante, histerese).
- **Navegador: 129/129** — +6 no perfil *celular sem tremor* (440 × 860, 3×): segurando o joystick, arena e
  zoom idênticos em 30 amostras; rajada de 12 mudanças de altura com distorção 0,00% e nenhum
  reenquadramento no meio; canvas na área certa depois; bolinha segue o polegar e volta ao soltar; 0 erros.
- **Pendente:** conferir no iPhone real (Safari) e Android real.

---

# Relatório de testes — versão 0.7.1 (02/12/2026)

Remoção do tremor e dos clarões de tela.

- Removidos: tremor da câmera a cada explosão, a cada casa fechada na morte súbita e na queda da
  esfera da vingança; clarão vermelho no início da morte súbita; clarão branco na última queda. O zoom
  lento da última queda continua (sem clarão).
- **Navegador: 123/123** — nova verificação *tela estável*: dupla com 2 bots Afiados, 40 s de partida
  com explosões e morte súbita, amostras a cada 25 ms; nenhuma com tremor ou clarão ativo (698/698).
  Rodada contra o código anterior, a mesma verificação **falha** (tremor em 23 de 111 amostras, ~20% do
  tempo), o que confirma que ela detecta o problema.
- **Automatizados (Vitest): 124/124** (sem mudança de regra).

---

# Relatório de testes — versão 0.7.0 (02/12/2026)

Escada de dificuldade.

- **Automatizados (Vitest): 124/124** — +5: nove degraus em dificuldade crescente e todas as arenas;
  vencer o degrau mais alto libera o seguinte e perder não muda nada; repetir degrau antigo não pula
  degraus e melhora o tempo; último degrau completa a escada uma vez só; progresso salvo inválido é corrigido.
- **Navegador: 121/121** — +6 no perfil *escada* (degrau 1 e barra na tela inicial, degrau 1 contra 1 bot
  Calmo, resultado com o degrau e "Tentar de novo", botão joga o degrau certo, progresso salvo mostra o
  degrau 9, 0 erros). Tela inicial com os três botões cabe sem rolagem no iPhone 13 e em 320 × 568.
- **Limite:** o navegador automatizado não consegue vencer uma rodada como humano; o caminho de vitória
  ("Próximo degrau", degrau liberado) está coberto pelos testes automatizados da escada.

---

# Relatório de testes — versão 0.6.0 (02/12/2026)

Série melhor de 3/5.

- **Automatizados (Vitest): 119/119** — +5: vitórias necessárias (1/2/3), campeão da melhor de 3, empate
  sem ponto, série decidida não muda e não altera o original, bolinhas do placar.
- **Navegador: 115/115** — +8 no perfil *melhor de 3* (formato no resumo, faixa "Rodada 1 · melhor de 3"
  e bolinhas no placar, rodada continua e acelera 3× depois que você cai, resultado com "Rodada 1" e
  "Próxima rodada", mesmos adversários nas rodadas, série decidida com "Nova série", nova série zera o
  placar, 0 erros).

---

# Relatório de testes — versão 0.5.0 (02/12/2026)

Suporte a controle (gamepad).

- **Automatizados (Vitest): 114/114** — +6: direcional nas quatro direções, analógico com zona morta e
  eixo dominante, botões (A/X, B, Start), aperto contado uma vez, botão segurado ao começar não conta,
  ordem dos controles (Jogador 1/2) e desconexão.
- **Navegador: 107/107** — +12 com controle simulado (o Chromium de teste não tem controle físico):
  aviso ao conectar, A confirma, direcional move o foco, B volta, mover, soltar esfera, Start pausa e
  continua, desconectar pausa, dupla com dois controles (controle 2 move só o Jogador 2), dupla liberada
  no celular com dois controles, 0 erros.
- **Pendente:** controles físicos (Xbox, DualSense, Switch Pro; USB e Bluetooth) e Safari/Firefox.

---

# Relatório de testes — versão 0.4.0 (02/12/2026)

Vingança dos eliminados na dupla.

- **Automatizados (Vitest): 108/108** — +5: volta da moldura contínua e sem cantos; humano eliminado vira
  espírito na borda mais próxima (bot não; sem a opção, ninguém); andar pela borda e virar nas quinas;
  arremesso só depois da espera, intervalo respeitado e derrubada creditada como vingança; sem casa livre
  na linha, não arremessa nem gasta a vez.
- **Navegador: 95/95** — +5 no perfil *dupla: vingança* (espírito na borda, placar e faixa avisam, anda
  com as teclas do jogador, arremessa e recarrega, 0 erros no console).

---

# Relatório de testes — versão 0.3.0 integrada à `main` (02/12/2026)

Integração com as novas arenas (Ilha da Lagoa, Platôs Esmeralda, Templo Violeta, Arena do Torneio),
os novos lutadores em alta definição e a arena em pé:

- **Automatizados (Vitest): 103/103**, incluindo o pavio mais curto na morte súbita e o índice de
  empates por tempo abaixo de 35% nas quatro arenas novas.
- **Navegador: 90/90** (todos os perfis da `main`, inclusive Android estreito e tablet, mais o perfil
  *retenção* e *movimento reduzido*), 0 erros no console. O zoom da câmera lenta passou a ser medido em
  relação ao enquadramento da partida (ex.: 3,6 → 7,7).

Desafio do dia, compartilhar resultado, modo atração e câmera lenta final (antes da integração):

- **Automatizados (Vitest): 78/78** — os 72 anteriores + desafio do dia (data → chave, mesma data =
  mesmo desafio, variedade em 30 dias, mesma semente reproduz a partida, registro de tentativas) e
  texto de compartilhamento (vitória no desafio, derrota com ✔ para quem ficou de pé).
- **Navegador: 53/53** — os 42 anteriores + perfil *retenção 1280×720* (modo atração anima na tela
  inicial e para na partida, desafio com 3 bots e faixa do dia, zoom > 1,2× na última queda, resultado
  com a tentativa, compartilhar copia texto com `?desafio=`, revanche repete o desafio, situação na
  tela inicial, 0 erros) e *movimento reduzido* (modo atração parado).

---

# Relatório de testes — versão 0.2.0 (02/12/2026)

Itens, morte súbita, autoria das eliminações e sequência de vitórias (detalhes e métricas em
`docs/INSPECAO-JOGABILIDADE.md`).

- **Automatizados (Vitest): 72/72** — os 57 anteriores + itens (revelar, queimar, coletar, limites,
  atributos na esfera, mesma semente = mesmos itens), morte súbita (espiral, anúncio, fechamento,
  meio passo, rodadas curtas sem morte súbita), autoria do raio, sequência/recorde e índice de
  empates por tempo abaixo de 35% em rodadas só com bots.
- **Navegador: 42/42** com `dist/` em `/arena-de-centelhas/` (notebook, dupla, iPhone 13 e Pixel 7
  emulados), 0 erros no console. A verificação "resultado lista as casas atingidas" passou a contar o
  marcador ✖ (o texto agora diz quem derrubou).
- Capturas manuais (Chromium): itens no chão, aviso vermelho e muros caindo na morte súbita, placar com
  atributos, resultado com autoria.

---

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
| Platôs Esmeralda | 70 / 7 em 80 rodadas (com bolsão aberto nos inícios; antes 72 / 7) | 68 s | 32 s |
| Templo Violeta | 39 / 40 em 80 rodadas (versão com alas abertas; antes 35 / 40) | 74 s | 26 s |
| Arena do Torneio | 61 / 16 em 80 rodadas (com 2 pilares no ringue; antes 60 / 18) | 74 s | 25 s |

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

## Arena alargada para telas largas

As quatro arenas também são validadas com 19 e 23 colunas (inícios, saídas livres, fuga,
conexão e rodadas só com bots no tempo). Em 100 rodadas só com bots (4 arenas × 25):
15 colunas — 64 vitórias / 30 empates por tempo, 1ª queda em 25 s; 23 colunas — 74 / 23,
1ª queda em 32 s.
