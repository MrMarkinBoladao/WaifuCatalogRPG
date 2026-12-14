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
| 900 a 1199 px (tablet) | trilho lateral com as oito abas | gaveta pelo botão do topo |
| 1200 px ou mais | trilho lateral | coluna fixa à direita |

Abas: Aventura, Mapa, Séquito, Missões, Diário (crônica, diário de bordo, conquistas), Inventário
(loja), Enciclopédia, Saves e ajustes.

## A Aventura

A Aventura é uma conversa (`jogo.conversa`, em `fonte/narrativa.js`, até 160 entradas, gravada na
partida): cada cena, escolha, resultado, luta e fala do séquito vira uma entrada, com marcos de dia e
período. Embaixo fica o **palco** (a cena atual com as escolhas, ou a luta, ou a base) e a caixa de
**texto livre**.

- **Efeito de digitar:** só nas entradas novas, opcional (Saves e ajustes) e pulável (botão "Pular" ou
  um toque na conversa). Desligado quando o sistema pede menos movimento.
- **Texto livre:** passa pelo [interpretador](interpretador.md). Roda direto só o que é claro, comum e
  reversível (explorar, ir, conversar, abrir uma tela…); o resto mostra as leituras com a confiança, o
  que vai acontecer (teste, chance, quem tenta, período gasto) e um aviso quando é irreversível, e
  espera o toque em "Fazer isso".
- A **sugestão** do séquito destaca a escolha que a companion indicou.

## Tema por mundo

`tema` no mapa do mundo ([`mundos.md`](mundos.md#tema)) muda `--destaque` e `--segunda`. Sem tema, a cor
vem do nome do mundo. O fundo é sempre escuro.

## Testar

`testes/interface.test.mjs` roda a interface com um DOM de mentira: desenha cada aba, joga pela tela,
usa o texto livre, luta, viaja pelo mapa e compra uma defense na loja em dois toques, conferindo que nada quebra (sem `undefined`, `NaN` ou cartão
vazio). Ele não vê layout: antes de publicar, abra `dist/index.html` num navegador e olhe em largura de
celular, de tablet e de desktop.
