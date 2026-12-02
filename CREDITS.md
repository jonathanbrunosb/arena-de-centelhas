# Créditos e licenças

## Recursos distribuídos no site (pasta `dist/`)

| Recurso | Arquivo(s) | Autoria | Licença |
|---|---|---|---|
| Código do jogo | `src/**` | Contribuidores da Arena de Centelhas | MIT (`LICENSE`) |
| Lutadores Lume, Tório, Nix e Jandaia | `public/assets/fighters/*.png` | Originais deste projeto, gerados por `scripts/build-art.mjs` a partir de `art/fighters.mjs`. Seguem arquétipos gerais de jogos de luta (artista marcial, guerreiro de armadura, brutamontes, alienígena com cauda) sem reproduzir personagens de terceiros | MIT |
| Tilesets Jardim Orbital, Terraço Celeste, Pátio das Lanternas e Arquipélago das Marés | `public/assets/arenas/*.png` | Originais deste projeto (`art/tiles.mjs`) | MIT |
| Esfera, raio, sombra, marca de atingido | `public/assets/fx.png` | Originais deste projeto (`art/tiles.mjs`) | MIT |
| Ícones | `public/favicon.png`, `public/apple-touch-icon.png` | Originais deste projeto | MIT |
| Efeitos sonoros | nenhum arquivo: sintetizados em tempo real (`src/app/audio.ts`) | Originais deste projeto | MIT |
| Mapas | `src/content/maps/*.txt` | Originais deste projeto. A disposição de Jardim Orbital e Terraço Celeste foi adaptada de estudos de layout do autor; nenhum elemento visual desses estudos é distribuído | MIT |
| Phaser 4.2.1 | incluído no JavaScript publicado | Richard Davey, Phaser Studio Inc. | MIT — aviso em `public/THIRD_PARTY_NOTICES.txt` |

Nenhuma fonte, imagem ou som externo é carregado em tempo de execução: tudo sai da própria publicação.

## Ferramentas de desenvolvimento (não distribuídas)

- Estrutura inicial: [phaserjs/template-vite-ts](https://github.com/phaserjs/template-vite-ts), commit `d1d7d58acfcf47f97642bcb8b4967071b85f8db9` (MIT, Phaser Studio Inc.). Aviso preservado em `docs/LICENSE-template-vite-ts.txt` e `public/THIRD_PARTY_NOTICES.txt`. O script `log.js` do template, que enviava um aviso de uso para um servidor externo, foi removido.
- Vite, TypeScript, Vitest e Terser (MIT / Apache-2.0), usados só para desenvolvimento, testes e build.

## Referências e estudos visuais

- O projeto visual prevê oito lutadores e doze ambientes estudados a partir de uma coleção conceitual inspirada em uma franquia de anime. **Essa coleção não é distribuída**: não está no Git, no histórico, em `public/` nem no build. Use a pasta `referencias/` (ignorada pelo Git) para guardar estudos locais.
- Personagens, nomes, roupas, silhuetas, mapas e arte da versão pública são próprios. Arte, personagens ou marcas reconhecíveis de terceiros só entram com autorização expressa do titular, registrada nesta tabela.
- [MattSkala/html5-bombergirl](https://github.com/MattSkala/html5-bombergirl) foi indicado como referência de modalidades (solo e local). Nenhum código, regra, mapa ou arte foi copiado dele.
