# A tela

Uma página só (`dist/index.html`), sem framework e sem nada de fora: funciona no GitHub Pages e
offline. O motor não sabe da tela; `fonte/interface.js` desenha a partir do que `fonte/jogo.js` devolve
(`painelDaAventura`, `mapaDaPartida`, `cronicaDaPartida`, `contextoParaInterpretar`) e manda as ações de
volta para o motor.

## Estrutura

```
#app
  header#topo     contractor, créditos, mundo, lugar, dia e período, botão do painel
  #corpo
    nav#abas      trilho lateral (desktop) ou barra inferior (celular)
    main#tela     a aba aberta
    aside#painel  mundo, agora, história, fios soltos, grupo, missões, clima
  #veu            fundo escuro atrás da gaveta e da folha
  #folha          folha "Mais" do celular
```

| Largura | Navegação | Painel |
|---|---|---|
| até 899 px (celular) | barra inferior com Aventura, Mapa, Séquito, Missões e **Mais** (folha com o resto) | gaveta pelo botão do topo |
| 900 a 1199 px (tablet) | trilho lateral com as nove abas | gaveta pelo botão do topo |
| 1200 px ou mais | trilho lateral | coluna fixa à direita |

Abas: Aventura, Mapa, Séquito, Missões, Histórico, Diário (crônica, diário de bordo, conquistas), Inventário
(loja), Enciclopédia, Saves e ajustes.

## A Aventura

O que acontece vira uma conversa (`jogo.conversa`, em `fonte/narrativa.js`, até 160 entradas, gravada
na partida): cada cena, escolha, resultado, luta e fala do séquito vira uma entrada, com marcos de dia e
período. A Aventura mostra **só a vez atual**: as entradas que o último toque trouxe (a cena que abriu,
o resultado da escolha, as falas), e embaixo o **palco** (as escolhas, a luta ou a base). Um toque que
não traz nada novo deixa a tela como está. Ao abrir uma partida, a vez é a cena em andamento ou a
última entrada. Tudo se faz pelos botões; a caixa de texto livre saiu na 0.51.0.

O que veio antes fica na aba **Histórico**: a conversa inteira, do período mais recente para o mais
antigo (dentro de cada período, na ordem em que aconteceu), sem efeito de digitar. A Aventura tem um
atalho para lá.

- **Efeito de digitar:** só nas entradas novas, opcional (Saves e ajustes) e pulável (botão "Pular" ou
  um toque na conversa). Desligado quando o sistema pede menos movimento.
- A **sugestão** do séquito destaca a escolha que a companion indicou.
- **Nome do contractor** (Saves e ajustes): um nome escrito à mão, o nome do corpo e como mostrar (só o
  nome, só o corpo, ou o nome com o corpo entre parênteses). Vale no topo, na lista de partidas, no grupo,
  nas falas e no diário; a build não muda. Um nome sem letra nem número ("●●●●●") nunca aparece.
- **Modo administrador** (Saves e ajustes): liga e desliga sem confirmação e sem marca na partida;
  desligar mantém tudo o que mudou. O diário das mudanças é opcional.

## Tema por mundo

`tema` no mapa do mundo ([`mundos.md`](mundos.md#tema)) muda `--destaque` e `--segunda`. Sem tema, a cor
vem do nome do mundo. O fundo é sempre escuro.

## Testar

`testes/interface.test.mjs` roda a interface com um DOM de mentira: desenha cada aba, joga pela tela,
luta, viaja pelo mapa e compra uma defense na loja em dois toques, conferindo que nada quebra (sem `undefined`, `NaN` ou cartão
vazio). Ele não vê layout: antes de publicar, abra `dist/index.html` num navegador e olhe em largura de
celular, de tablet e de desktop.
