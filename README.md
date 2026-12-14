# Waifu Catalog RPG

Um RPG de texto jogado no navegador em que **a sua build do Waifu Catalog é o personagem**. Cole a build do [Waifu Catalog Builder](https://github.com/MrMarkinBoladao/WaifuCatalogBuilder) e jogue com aquele contractor, aquele séquito, naquele mundo: explore, enfrente situações, lute, capture, cumpra missões da Company e compre perks novos. Tudo o que acontece volta para a build, e o jogo exporta o texto atualizado para abrir de novo no Builder.

Não depende de LLM: toda situação, regra e texto está neste repositório.

**Jogue online:** <https://mrmarkinboladao.github.io/WaifuCatalogRPG/>

## Como jogar

1. Abra o site acima (ou rode `npm run montar` e abra `dist/index.html`). Funciona no celular e, depois de aberto, offline.
2. Cole a build: o texto completo do Builder (`WAIFU CATALOG BUILD`), o texto curto de "Copiar build" ou o código `WCB1.`. Ou use uma das builds de exemplo (Fairy Tail, Touhou, One Piece, Frieren, Kimetsu no Yaiba, Pokémon, The Witcher, RWBY, Naruto, Dragonball, My Hero Academia, High School DxD e KonoSuba).
3. Jogue pela **Aventura**: a história corre como uma conversa, com as escolhas embaixo. Dá também para escrever o que quer fazer ("ir para o mercado", "a Nami tenta escalar o muro"); o jogo mostra como entendeu e só age depois de você confirmar. Tudo é local, sem LLM e sem rede.
4. A partida grava sozinha no navegador; em **Saves e ajustes** dá para gerar o código da partida (para outro aparelho), o texto da build atualizada (para o Builder) e desligar o efeito de digitar.

## O que o jogo faz com a build

- **Tier** do contractor e de cada companion vira atributos (vida, ataque, defesa, velocidade, vontade), 1,5× por tier.
- **Talents** dão bônus em testes e atributos; **Defenses** protegem o séquito dos poderes da tag certa; **Bindings** liberam a captura em combate; **Lures** aceleram a afinidade; raízes de **Heritage** dão habilidades.
- As **tags** dos personagens (Mind, Body, Drain…) viram poderes em combate, para inimigos e para o séquito.
- **Capturas, vendas, compras, missões e mundos novos** viram linhas da build, e o motor do Builder faz a conta: o jogo nunca recalcula preço por conta própria.
- **Situações** são dados (`dados/situacoes/`), com condições sobre a build: duas builds veem jogos diferentes. Além das gerais, 28 mundos têm mapa, facções, campanha e situações próprias (de Fairy Tail e Touhou a One Piece, Frieren, Bleach, The Witcher e Evangelion; lista em [`docs/mundos.md`](docs/mundos.md)).
- **O jogo lembra:** quem o grupo ajudou ou ofendeu, promessas, problemas deixados para trás. Isso volta nas cenas, nas falas do séquito e no Diário ([`docs/memoria.md`](docs/memoria.md)).

Detalhes em [`docs/design.md`](docs/design.md).

## Publicação

Todo push na `main` roda o workflow **Site**: testes, validador, montagem e publicação da página na branch `gh-pages`, que o GitHub Pages serve. Se os testes falharem, o site continua na versão anterior.

## Desenvolvimento

Precisa de Node.js 22 ou mais novo. Não há nada para instalar.

```sh
npm test            # testes do motor, do combate, da partida, do conteúdo e da página
npm run validar     # confere situações, missões, inimigos e efeitos
npm run simular     # joga partidas inteiras ao acaso com as builds de testes/builds/
npm run montar      # gera dist/index.html
npm run atualizar-builder -- ../WaifuCatalogBuilder   # copia de novo o motor e os dados do Builder
```

| Pasta | O que tem |
|---|---|
| [`fonte/`](fonte/) | O jogo: motor puro (sem DOM) e a interface. |
| [`dados/`](dados/) | O conteúdo: situações, missões, inimigos, efeitos das opções e das tags. |
| [`docs/`](docs/) | [Design](docs/design.md), [como escrever situações](docs/situacoes.md), [mundos](docs/mundos.md), [memória e diretor](docs/memoria.md), [falas do séquito](docs/dialogos.md), [texto livre](docs/interpretador.md), [a tela](docs/interface.md), [efeitos](docs/efeitos.md). |
| [`vendor/builder/`](vendor/builder/) | Cópia do Builder (motor, texto da build, dados, bancos). Não edite à mão. |
| [`ferramentas/`](ferramentas/) | Montagem, validador, simulador, atualização do Builder. |
| [`testes/`](testes/) | Testes e builds de exemplo. |

## Escrever conteúdo

O jeito de o jogo crescer é escrever situações. O formato, os valores de referência e um modelo para copiar estão em [`docs/situacoes.md`](docs/situacoes.md). Depois de escrever: `npm run validar`, `npm run simular` e `npm test`.

## Aviso

Projeto de fã, sem ligação oficial com o Waifu Catalog. As regras são do Main Sourcebook (SwiftRosenthal e equipe); os dados de opções, mundos e personagens vêm do Waifu Catalog Builder, que os tira da planilha oficial e do Waifu Catalog Interactive.
