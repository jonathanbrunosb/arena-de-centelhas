# Inspeção de jogabilidade e retenção — Arena de Centelhas

Data: 02/12/2026 · Versão inspecionada: 0.1.0 · Entregas: 0.2.0 e 0.3.0 (seção 2b)

Objetivo: achar o que faz o jogador largar a partida (ou não voltar) e corrigir primeiro o que
tem maior impacto por esforço. As conclusões vêm de leitura do código inteiro e de **480 rodadas
simuladas** (4 bots × 4 arenas × 3 níveis × 40 sementes, a mesma simulação antes e depois).

## 1. Diagnóstico da versão 0.1.0

| Achado | Evidência | Efeito no jogador |
|---|---|---|
| **A maioria das rodadas termina em empate por tempo** | 55% das rodadas (265/480); 70–83% no Jardim e no Pátio com bots Calmos | Final sem clímax: 90 s de jogo para "Empate!" |
| **Longos trechos sem acontecer nada** | Maior trecho sem eliminação: 50–60 s em 3 das 4 arenas | Atenção cai no meio da rodada |
| **Quebrar blocos não dá recompensa** | ~90% dos blocos são destruídos e o jogador continua igual (alcance 2, 1 esfera) | Sem progressão dentro da rodada nem decisão de risco ("vou buscar o item?") |
| **Nenhum motivo para "só mais uma"** | Nada é guardado além das preferências | Sem meta, sem recorde, sem sequência |
| **O resultado não conta a história** | Lista só "Atingido em C3 · 0:42" | Revanche sem rival: não se sabe quem derrubou quem |
| Bots espelhados ficam colados | Nos empates restantes, 2 bots na **mesma casa** fogem pelo mesmo caminho (BFS determinístico) | Rodadas só de bots não se resolvem |

Pontos fortes que foram preservados: simulação pura e determinística (testável e pronta para
replays/online), controles por toque bem resolvidos, acessibilidade (símbolo + cor, movimento
reduzido), mapas validados por teste, revanche imediata no solo.

## 2. O que foi implementado (0.2.0)

1. **Itens nos blocos** (`src/core/match.ts`, `rules.ts`): 30% dos blocos revelam ✦ alcance (+1, até 5),
   ● esfera (+1 simultânea, até 4) ou » velocidade (+0,5 casa/s, até 6). Item exposto queima em outra
   explosão (o revelado pela própria explosão fica). Sorteio por semente: mesma semente, mesma partida.
2. **Morte súbita em espiral**: nos últimos 30 s, três anéis se fecham de fora para dentro; aviso de 1,5 s,
   casas a fechar piscando em vermelho, muro caindo, som e faixa "Morte súbita!". Quem está a meio passo
   volta para a outra ponta; quem está na casa cai ("Esmagado pela arena").
3. **Bots** usam os itens (atração por casa com item, atributos próprios), evitam casas que vão fechar e
   sorteiam entre rotas de fuga empatadas (fim do espelhamento).
4. **Autoria das eliminações**: o resultado mostra "Por Tório", "Pela própria esfera" e as derrubadas de cada um.
5. **Sequência de vitórias e recorde** no solo (`src/app/stats.ts`), com aviso de novo recorde e histórico
   na tela inicial. Empate não quebra a sequência.
6. Placar com atributos de cada lutador (✦3 ●2 »1) e dica dos itens durante a partida.

### Impacto medido (mesmas 480 rodadas)

| Indicador | 0.1.0 | 0.2.0 | Variação |
|---|---|---|---|
| Rodadas com vencedor | 44% | **69%** | +25 p.p. |
| Empate por tempo | 55% | **26%** | −29 p.p. |
| Empate sem sobreviventes | 1% | 5% | +4 p.p. (choques finais no centro) |
| Duração média | 73 s | 67 s | −6 s |
| Esferas soltas por minuto | ~51 | ~60 | +18% (mais ação) |

Por arena, os empates por tempo caíram mais no Arquipélago (65% → 10%) e no Pátio (74% → 25%).
**Lacuna aberta:** no Jardim Orbital ainda ~45% das rodadas *só de bots* acabam por tempo (bots
se esquivam bem no centro aberto). Com humano o efeito é menor, porque o humano força o confronto.
Um teste de regressão (`src/content/arenas.test.ts`) trava o índice de empates abaixo de 35%.

Verificação: 72 testes automatizados, typecheck, build e 42/42 verificações de navegador
(notebook, dupla, iPhone 13 e Pixel 7 emulados) sem erros no console.

## 2b. Segunda entrega (0.3.0): o laço "ver → jogar → momento marcante → compartilhar → voltar"

| Item do backlog | Implementação | Onde |
|---|---|---|
| 1. Desafio do dia | Semente da data local (FNV-1a) define arena, nível (Atentos ou Afiados) e toda a partida; tentativas, 1ª vitória e melhor tempo guardados no aparelho; revanche repete o desafio | `src/app/daily.ts` |
| 2. Compartilhar resultado | Web Share no celular, cópia no computador; texto com tempo, derrubadas, itens, ordem de queda (▲🏆 ■✔ ●✖) e link `?desafio=` | `src/app/share.ts` |
| 3. Modo atração | Quatro bots Afiados jogam rodadas de 50 s com a arte real atrás da tela inicial, em canvas 2D (o Phaser continua carregando só ao jogar); para fora da tela inicial, com aba oculta e fica parado com movimento reduzido | `src/app/attract.ts` |
| 8. Clímax da última queda | Câmera lenta (30%), clarão e zoom de 2,2× na casa da última queda, limitado à arena; o resultado espera 1,7 s | `src/game/ArenaScene.ts` |

Verificação: 78 testes automatizados (inclui reprodutibilidade do desafio pela semente) e 53/53
verificações de navegador (11 novas: modo atração anima e para, desafio começa, registra tentativa,
revanche repete, compartilhar copia texto com link, zoom final, movimento reduzido).

O que medir quando houver jogadores: % que abre o desafio, tentativas por dia, cliques em
Compartilhar ÷ resultados e visitas com `?desafio=` (indicador direto do efeito do compartilhamento).

## 2c. Integração com as arenas novas da `main`

A `main` trocou as quatro arenas (Ilha da Lagoa, Platôs Esmeralda, Templo Violeta, Arena do Torneio).
Medição refeita (4 bots Atentos, 30 sementes por arena):

| Arena | Empate por tempo sem itens/morte súbita | Com itens + morte súbita | + pavio 55% na morte súbita (entregue) |
|---|---|---|---|
| Ilha da Lagoa | 63% | 57% | 43% |
| Platôs Esmeralda | 83% | 23% | 17% |
| Templo Violeta | 87% | 60% | 40% |
| Arena do Torneio | 70% | 60% | 10% |
| **Média** | **76%** | **50%** | **28%** |

Nas arenas novas o centro tem água ou muros, e os bots se esquivam bem no espaço que sobra. Por isso
a morte súbita agora também encurta o pavio das esferas soltas nela (`suddenDeathFuse`, 55%): fugir fica
mais difícil e o duelo final se resolve. O aviso "A arena se fecha e o pavio encurta" aparece na faixa.
Lacuna: Ilha e Templo ainda empatam em ~40% das rodadas só de bots (bots separados pelo centro).

## 2d. Vingança dos eliminados (0.4.0)

Item 4 do backlog. Na dupla, o humano eliminado vira espírito na moldura da arena (volta completa,
sem os cantos), anda com as próprias teclas e arremessa uma esfera de alcance base para a casa livre
mais distante até 3 casas para dentro. Intervalo de 5 s, primeira vez 1,5 s após cair. Espíritos são
intocáveis e não voltam; derrubadas contam e saem como "(vingança)". Tudo na simulação
(`stepGhosts` em `src/core/match.ts`), então é determinístico e testado; bots já desviam dessas
esferas porque entram no mesmo mapa de perigo. Parâmetros em `src/core/rules.ts` (`revenge*`, `ghostStepMs`).

Por que importa: na dupla com bots, um jogador costumava cair nos primeiros 10–20 s e ficar o resto
da rodada parado. Agora ele continua influenciando a partida (e pode decidir quem vence).

Próximo passo possível, deixado de fora de propósito: **voltar à arena** ao derrubar alguém com a
esfera da vingança. Aumenta a emoção, mas muda o resultado da rodada e pede teste com jogadores reais.

## 2e. Controle (gamepad) (0.5.0)

Item 7 do backlog. API Gamepad com mapeamento padrão: direcional ou analógico (zona morta 0,45, eixo
dominante) move; A/X solta a esfera; Start pausa e continua; nos menus o direcional move o foco, A
confirma e B volta. Controle 1 → Jogador 1, controle 2 → Jogador 2 (no solo, qualquer um). A leitura é
pura (`src/app/gamepad.ts`, com detecção de aperto por borda) e entra no mesmo `InputHub` do teclado e
do toque, então a simulação não muda. Extras: aviso ao conectar, pausa ao desconectar, vibração em
explosões e quedas, e **dupla liberada em celular/tablet com dois controles** (antes só com teclado),
o que abre o uso em TV/tablet no sofá.

Limite: testado com controle simulado no Chromium; falta conferir com controles físicos (Xbox e
DualSense, por USB e Bluetooth) e no Safari, que só expõe o controle depois do primeiro botão.

## 2f. Melhor de 3/5 (0.6.0)

Item 5 do backlog. Nova etapa *Formato* (rodada única, melhor de 3, melhor de 5). A série é uma camada
pura acima da rodada (`src/app/series.ts`): vitórias por posição, empates sem ponto, campeão ao chegar
a ⌈N/2⌉. A escalação dos bots usa uma semente fixa da série (mesmos adversários em todas as rodadas).
Como a rodada precisa de um vencedor, numa série o solo não termina quando você cai: os bots decidem o
ponto em 3× (sem acelerar se houver espírito da vingança em jogo). No solo, a sequência de vitórias
conta séries vencidas; o texto compartilhado inclui o placar da série.

Por que importa: transforma a revanche avulsa em um objetivo de sessão (2–5 rodadas seguidas) e dá
virada e rivalidade ao modo dupla. Indicador a acompanhar: rodadas por sessão.

## 2g. Escada de dificuldade (0.7.0)

Item 6 do backlog, com uma mudança deliberada: em vez de **travar** Atentos e Afiados na montagem livre
(tiraria uma escolha que os jogadores já têm e conflita com o desafio do dia, que usa esses níveis), a
escada é um **modo guiado** na tela inicial. Nove degraus (Calmos 1→3 bots, Atentos 1→3, Afiados 1→3),
cada um numa arena, em ordem crescente de dificuldade. Vencer o degrau mais alto liberado libera o
seguinte; repetir degraus antigos só melhora o tempo. Progresso, melhor tempo por degrau e "escada
completa" ficam no aparelho (`src/app/ladder.ts`, puro e testado; progresso salvo inválido é corrigido).

Por que importa: dá ao jogador solo um objetivo de médio prazo e uma curva de aprendizado guiada,
sem tirar liberdade de quem já joga. Indicadores: % de jogadores que chegam ao degrau 4 (primeiro
Atento) e ao 9, e taxa de abandono por degrau (onde a curva está íngreme demais).

Desbloqueio de lutadores 5–8 continua no backlog: depende de arte nova.

## 2h. Correção: sem tremor nem clarão de tela (0.7.1)

Retorno de jogador: a "piscada" da tela a cada explosão atrapalhava a jogabilidade. Causa: a câmera
tremia 120 ms em toda explosão (com várias esferas, a arena ficava sacudindo ~20% do tempo), e havia
outros efeitos de tela inteira acrescentados nas versões 0.2–0.4 (tremor ao fechar casas e na esfera da
vingança, clarões vermelho e branco). Todos removidos. Regra adotada: **a câmera só muda no
enquadramento e no zoom lento final**; o impacto da explosão é comunicado pelas chamas, som e vibração
do controle. Um teste de navegador garante que nenhum tremor ou clarão volte.

## 3. Backlog priorizado (o que ainda falta)

Itens 1, 2, 3 e 8 entregues na 0.3.0 (seção 2b) o item 4 na 0.4.0 (seção 2d) o item 7 na 0.5.0 (seção 2e), o item 5 na 0.6.0 (seção 2f) e o item 6 na 0.7.0 (seção 2g); a tabela fica como registro da priorização.

Pontuação ICE: Impacto × Confiança ÷ Esforço (1 a 5 cada). Esforço considera a base atual.

| # | Oportunidade | Por que retém | I | C | E | ICE |
|---|---|---|---|---|---|---|
| 1 | **Desafio diário com semente fixa** (mesma arena, bots e itens para todos no dia) | Hábito diário + comparação; a simulação já é determinística por semente | 5 | 4 | 2 | 10 |
| 2 | **Compartilhar resultado** (Web Share/copiar: "Venci o desafio 02/12 em 0:48 🔥3") | Aquisição orgânica, custo zero de servidor | 4 | 4 | 1 | 16 |
| 3 | **Modo atração**: bots jogando atrás da tela inicial | Prende o olhar nos primeiros 3 s; mostra o jogo antes do clique | 4 | 4 | 2 | 8 |
| 4 | **Vingança dos eliminados (dupla)**: quem cai joga da borda e arremessa 1 esfera a cada X s | Ninguém fica 60 s olhando; maior dor do multijogador local | 5 | 3 | 3 | 5 |
| 5 | **Melhor de 3/5** com placar de série | Sessões mais longas, rivalidade | 3 | 4 | 2 | 6 |
| 6 | **Escada de dificuldade** (vencer Calmos → Atentos → Afiados libera o próximo) e desbloqueio dos lutadores 5–8 | Meta de médio prazo, usa o roteiro de 8 lutadores | 4 | 3 | 3 | 4 |
| 7 | **Gamepad** (API Gamepad) | PC/TV no sofá — principal contexto do gênero | 3 | 5 | 2 | 7,5 |
| 8 | **Clímax da última eliminação**: câmera lenta + zoom de 0,6 s | Momento memorável e "clipável" | 3 | 4 | 1 | 12 |
| 9 | Vibração no celular (explosão perto, eliminação) | Retorno tátil, barato | 2 | 4 | 1 | 8 |
| 10 | Música sintetizada que acelera na morte súbita | Tensão crescente | 3 | 3 | 2 | 4,5 |
| 11 | Item raro de **chutar esfera** | Profundidade tática para quem já domina | 3 | 3 | 3 | 3 |
| 12 | Tutorial de 30 s na primeira rodada (1 bot Calmo + dicas no contexto) | Reduz abandono no 1º minuto | 3 | 3 | 2 | 4,5 |
| 13 | Online P2P (WebRTC, lockstep determinístico) | Alcance muito maior | 5 | 2 | 5 | 2 |

**Recomendação para o próximo ciclo (≈ 2–3 dias):** itens 2, 8, 1 e 3, nessa ordem. Formam o laço
completo *ver o jogo → jogar → ter um momento marcante → compartilhar → voltar amanhã*, sem servidor.
Online (13) só depois de medir retenção: é o item mais caro e o de menor confiança.

## 4. Como medir (hoje não há telemetria)

Indicadores para acompanhar: % de rodadas decisivas, taxa de revanche (cliques em Revanche ÷ resultados),
rodadas por sessão (meta ≥ 3), retorno D1/D7. Sem servidor, a opção mais leve é um contador agregado
sem cookies (ex.: GoatCounter ou Plausible) **com aviso de privacidade** (LGPD); até lá, os contadores
locais de `stats.ts` servem para testes com jogadores reais.

## 5. Riscos e observações

- **Equilíbrio dos itens**: no Pátio (muitos blocos) quem limpa o miolo primeiro pode acumular itens
  e disparar na frente. Limites (alcance 5, 4 esferas, 6 casas/s) contêm o efeito; ajuste fino em
  `src/core/rules.ts` (`itemChance`, limites) sem mexer na lógica.
- **Lutadores se sobrepõem** (não há colisão entre eles). É decisão de projeto do gênero, mas causa os
  empates "colados" entre bots; mantido.
- **Aparelho real** (Safari/iOS, Android de entrada) segue pendente, como em `docs/TESTES.md`.
- **Marca**: o nome do repositório contém uma marca registrada de terceiros. O jogo público usa
  "Arena de Centelhas" e arte original; evite a marca em páginas, lojas e divulgação.
