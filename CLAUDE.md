# Instruções para o Claude neste repositório

Waifu Catalog RPG: um RPG de texto, sem LLM, jogado com uma build do Waifu Catalog Builder. Leia [`docs/design.md`](docs/design.md) antes de mexer em regra, e [`docs/situacoes.md`](docs/situacoes.md) e [`docs/mundos.md`](docs/mundos.md) antes de escrever conteúdo.

## Regras do projeto

- **Português do Brasil** em tudo: código (nomes de funções e variáveis), comentários, textos do jogo, documentação e mensagens de commit. Os nomes das opções do Waifu Catalog ficam em inglês, como no documento.
- **Sem dependências.** Node 22 puro nos testes e nas ferramentas; a página é um HTML só, offline.
- **Módulos de `fonte/` são puros** (sem DOM), menos `interface.js`. Toda regra mora nos módulos puros e tem teste.
- **Nome de topo único entre módulos.** A página junta todos os módulos (os do Builder também) num escopo só; `npm run montar` recusa nome repetido. Antes de criar uma função de topo, confira que o nome não existe em `vendor/builder/fonte/` nem em `fonte/`.
- **A build é a fonte da verdade.** Créditos, séquito, compras, missões e mundos são linhas do `estado` do Builder (`jogo.build`), escritas por `fonte/escrita.js`. Nunca guarde créditos à parte e nunca recalcule preço: use o motor do Builder (`calcular`).
- **`vendor/builder/` não se edita à mão.** Se algo do Builder precisa mudar, mude no repositório do Builder e rode `npm run atualizar-builder -- <pasta do Builder>`.
- **Situação vira dado.** Conteúdo novo vai em `dados/`, nunca em código. Se o formato não dá conta de algo, primeiro estenda o motor (com teste e com a documentação em `docs/situacoes.md` ou `docs/efeitos.md`), depois escreva o conteúdo.
- **Coerência é regra, não estilo.** Toda situação diz onde (`lugar`) e, se importa, quando (`periodo`); toda suposição sobre quem aparece vira campo (`grupo`, `sub`, `tipo`, `emCasa`/`foraDeCasa`, `corpoDaObra`). Releia o guia de escrita em `docs/situacoes.md` e o formato dos mapas em `docs/mundos.md` antes de escrever conteúdo. O validador pega parte disso; o resto é você conferindo a cena contra o lugar, a hora e a pessoa sorteada.
- **Tom:** sem cenas sexuais e sem romance explícito. Os bancos de personagens não trazem idade: situação que sorteia alguém do banco nunca supõe romance.
- **Fonte das regras:** o Main Sourcebook, resumido em `coletania-fanfics-markin/waifu-catalog-oficial/referencia/` (repositório privado do mesmo autor). Não descreva opção de memória.

## Antes de commitar

```sh
npm test && npm run validar && node ferramentas/simular.mjs --partidas 2 --acoes 200 && npm run montar
```

Mudou a interface? Monte a página e jogue de verdade num navegador (o Chrome do ambiente serve: `/usr/bin/google-chrome` com Playwright), em largura de celular, antes de dizer que funciona.

## Site

O site (<https://mrmarkinboladao.github.io/WaifuCatalogRPG/>) se publica sozinho a cada push na `main`, pelo workflow `.github/workflows/site.yml`, na branch `gh-pages`. Não edite a `gh-pages` à mão.

## Ao terminar uma etapa

Atualize o "Roteiro" de `docs/design.md` (o que foi feito e o que vem depois) e o número da versão em `package.json` e `fonte/regras.js` (`VERSAO_JOGO`) quando a mudança for visível para quem joga.
