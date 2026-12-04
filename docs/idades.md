# Idades por obra

A regra de quem pode ter romance está em [`design.md#idade-e-romance`](design.md#idade-e-romance) e no código em `fonte/idades.js`. Esta página é o formato dos dados que ela lê: `dados/idades/<obra>.json`, um arquivo por obra.

O banco do Builder não traz idade nem época. Aqui vai **fato da obra, com fonte**: idade dita no mangá, na light novel, no databook, no perfil oficial, ou o ano de nascimento da cronologia oficial. Nunca idade tirada da arte, do jeito de falar ou de palpite. Na dúvida, não escreva: quem não está no arquivo fica com idade desconhecida, e isso nunca libera nada.

## Formato

```json
{
  "_sobre": "De onde vêm os números e o que ficou de fora (e por quê).",
  "obra": "Fairy Tail",
  "eras": [
    { "id": "x784", "nome": "X784 (começo do cânone)", "ano": 784, "condicoes": ["Canon Start (X777 to Tenrou Arc)", "Edolas World"] },
    { "id": "x791", "nome": "X791 (depois de Tenrou)", "ano": 791, "condicoes": ["Post-Tenrou Arc to Second Timeskip"] }
  ],
  "pessoas": [
    { "nome": "Lucy Heartfilia", "idades": { "x784": 17, "x791": 17 }, "fonte": "17 anos em X784; congelada em Tenrou até X791." }
  ]
}
```

- `obra`: o nome da obra no banco do Builder (o validador confere). Um arquivo por obra.
- `eras`: as épocas da obra.
  - `id` e `nome` (o nome aparece na tela: "Versão: X784 (começo do cânone)."; sem artigo na frente).
  - `ano` (opcional): o ano no calendário da obra, ou relativo a uma época de referência. Época sem `ano` não deixa contar idade: só vale a idade dada para ela em `idades`.
  - `condicoes` (opcional): as condições da lista oficial de mundos que são essa época, escritas **iguais** à lista (o validador confere). `""` é a condição única das obras que só têm uma. Uma condição só pode estar numa época. Condição que a obra não fixa num tempo (uma crise que pode ser de várias épocas) fica fora de propósito: o jogo trata a versão como incerta.
- `pessoas`: uma entrada por pessoa, com `nome` (como no banco), `fonte` (obrigatória) e **uma** destas formas:
  - `idade` + `era`: a idade numa época; nas outras, conta pelo `ano`.
  - `idades`: `{ "<era>": idade }`, quando a conta não serve (quem ficou congelado no tempo, timeskip de duração vaga). Épocas que faltam contam pela mais próxima.
  - `nascimento`: o ano de nascimento no calendário das épocas.
  - `adulta: true`: a obra a estabelece adulta em toda a sua existência, sem dar número (profissão, cargo, filha adulta, ser antigo de forma adulta).
  - `formaInfantil: true`: a obra a mostra com corpo de criança, seja qual for a idade real. Nunca libera.
- `escolar` (opcional): lista de épocas em que ela está no colegial. Nelas, só conta como adulta a partir dos 19 (formada).
- `outrosNomes` (opcional): outras grafias da mesma pessoa no banco ("Tsunade Senju", "Hyuga Hinata"). Nome com as mesmas palavras em outra ordem ("Rumi Usagiyama/Mirko") já é reconhecido.

## Conferir

```sh
npm run validar
```

O validador recusa: obra fora do banco, arquivo repetido, condição que não está na lista oficial do mundo da obra, condição em duas épocas, pessoa fora do banco ou repetida, pessoa sem `fonte`, mais de uma forma (ou nenhuma), idade em época que não existe.
