# Créditos e licenças

## Recursos distribuídos no site (pasta `dist/`)

| Recurso | Arquivo(s) | Autoria | Licença |
|---|---|---|---|
| Código do jogo | `src/**` | Contribuidores da Arena de Centelhas | MIT (`LICENSE`) |
| Lutadores Ivo, Nacre, Vesper e Momo e a esfera | `public/assets/fighters/*.png`, `public/assets/bomb.png`, ícones; fontes em `art/source/` | Ilustrações fornecidas pelo autor do projeto; recorte e sprites gerados por `scripts/import_art.py` | MIT (mesma licença do repositório; o autor pode definir outra e registrar aqui) |
| Tilesets Ilha da Lagoa, Platôs Esmeralda, Templo Violeta e Arena do Torneio | `public/assets/arenas/*.png` | Recortes de uma casa (piso, rocha, caixote, água, ponte, ringue) das ilustrações de cenário fornecidas pelo autor, gerados por `scripts/import_arenas.py`. As ilustrações completas **não são distribuídas** (ficam em `referencias/`, fora do Git) porque trazem elementos de terceiros | MIT |
| Esfera, raio, sombra, marca de atingido | `public/assets/fx.png` | Originais deste projeto (`art/tiles.mjs`) | MIT |
| Efeitos sonoros | nenhum arquivo: sintetizados em tempo real (`src/app/audio.ts`) | Originais deste projeto | MIT |
| Mapas | `src/content/maps/*.txt` | Originais deste projeto, com rotas adaptadas das vistas de cima das ilustrações do autor | MIT |
| Phaser 4.2.1 | incluído no JavaScript publicado | Richard Davey, Phaser Studio Inc. | MIT — aviso em `public/THIRD_PARTY_NOTICES.txt` |

Nenhuma fonte, imagem ou som externo é carregado em tempo de execução: tudo sai da própria publicação.

## Ferramentas de desenvolvimento (não distribuídas)

- Estrutura inicial: [phaserjs/template-vite-ts](https://github.com/phaserjs/template-vite-ts), commit `d1d7d58acfcf47f97642bcb8b4967071b85f8db9` (MIT, Phaser Studio Inc.). Aviso preservado em `docs/LICENSE-template-vite-ts.txt` e `public/THIRD_PARTY_NOTICES.txt`. O script `log.js` do template, que enviava um aviso de uso para um servidor externo, foi removido.
- Vite, TypeScript, Vitest e Terser (MIT / Apache-2.0), usados só para desenvolvimento, testes e build.

## Referências e estudos visuais

- O projeto visual prevê oito lutadores e doze ambientes estudados a partir de uma coleção conceitual inspirada em uma franquia de anime. **Essa coleção não é distribuída**: não está no Git, no histórico, em `public/` nem no build. Use a pasta `referencias/` (ignorada pelo Git) para guardar estudos locais.
- Personagens, nomes, roupas, silhuetas, mapas e arte da versão pública são próprios. Arte, personagens ou marcas reconhecíveis de terceiros só entram com autorização expressa do titular, registrada nesta tabela.
- [MattSkala/html5-bombergirl](https://github.com/MattSkala/html5-bombergirl) foi indicado como referência de modalidades (solo e local). Nenhum código, regra, mapa ou arte foi copiado dele.
