# Memória, consequências e o Diretor de Aventura

O jogo lembra o que o grupo fez e devolve isso na história. Três peças trabalham juntas:

- **Memória de longo prazo** (`fonte/memoria.js`): fatos datados (quem, onde, o quê), a ficha de cada
  pessoa que o grupo marcou (ajudas, ofensas, promessas), promessas com prazo e consequências marcadas
  para voltar dias depois.
- **Diretor de Aventura** (`fonte/diretor.js`): escolhe a próxima cena da exploração olhando o ritmo
  (categorias recentes, tensão, vida do grupo), as missões ativas, as consequências prontas e as cenas
  escritas para responder ao passado.
- **Ecos e fios**: o narrador comenta, em cidades e nos lugares onde algo aconteceu, o que o grupo fez
  ali; o painel mostra os fios em aberto (promessas, pendências, missões, gente ferida, desafetos).

Tudo fica na partida (`jogo.memoria`, `jogo.diretor`) e vai junto no save. Partida antiga (formato 8 ou
anterior) abre no formato 9 com a memória começando pelo que o diário conta (capturas e capítulos).

## Fatos

Um fato é `{ dia, periodo, mundo, lugar, tipo, texto, pessoas, chave, peso, eco }`.

| Tipo | Quando | Efeito na ficha da pessoa |
|---|---|---|
| `ajuda`, `resgate`, `alianca` | o grupo ajudou, salvou, fechou aliança | +1 ajuda |
| `ofensa`, `traicao`, `inimizade` | o grupo ofendeu, traiu, virou inimigo | +1 ofensa |
| `promessa` | uma promessa foi feita (efeito `promessa`) | — |
| `encontro`, `conversa`, `segredo`, `descoberta` | o que o grupo viu e soube | — |
| `missao`, `abandono` | missão feita; missão, promessa ou problema deixado para trás | — |
| `captura`, `capitulo`, `final`, `chegada`, `mudanca` | marcos da jornada e do mundo | — |
| `vitoria`, `derrota`, `ferimento` | lutas e quem caiu nelas | — |

`peso` vai de 1 a 3: a crônica do Diário mostra os de peso 2 e 3; os de peso 1 servem às condições e
saem primeiro quando a memória enche (300 fatos).

O jogo lembra sozinho: chegada a um mundo, captura, capítulo e final da campanha, missão concluída ou
falhada, lugar descoberto, afinidade que passa de 60 (aliança) ou cai a 10 (inimizade), reputação que
passa de 50 ou de -50, derrota, vitória sobre o alvo da cena e companion que cai em luta.

## Efeitos novos

```json
{ "lembrar": { "tipo": "ajuda", "texto": "O grupo tirou {alvo} do incêndio do mercado.", "pessoa": "alvo", "chave": "incendio-do-mercado", "peso": 2,
               "eco": "Em {lugar}, a padeira ainda conta do incêndio que o grupo apagou." } }
{ "consequencia": { "situacao": "obras/one-piece/cobrador-volta", "dias": { "min": 2, "max": 4 }, "validade": 6,
                    "motivo": "O cobrador da Marinha prometeu voltar com reforços.", "alvo": true } }
{ "promessa": { "chave": "remedio-da-vila", "texto": "Levar o remédio para a vila de Syrup", "prazo": 5, "pessoa": "alvo" } }
{ "cumprirPromessa": "remedio-da-vila" }
```

- `lembrar` aceita também só o texto (`"lembrar": "..."`, tipo `encontro`). `pessoa` é `alvo`,
  `companion`, `companion2` ou `{ nome, obra }`. `chave` (minúsculas, números, `-` e `:`) é o que as
  condições procuram. `unico: true` não repete o fato com a mesma chave no mesmo mundo. `eco` é a frase
  que o narrador usa quando o grupo volta ao lugar.
- `consequencia` marca uma situação para voltar entre `dias` e `dias + validade`. A situação apontada tem
  de ser `encadeada` (assim ela só aparece pela consequência). O alvo da cena atual vai junto (a não ser
  com `"alvo": false`), então "o cobrador volta" volta com o mesmo cobrador. O `motivo` aparece nos fios
  da história e, se ninguém resolver a tempo, vira um fato de `abandono` ("Ficou sem resposta: …").
- `promessa` tem prazo em dias. Vencida sem `cumprirPromessa`, vira fato de `abandono` e quem recebeu a
  promessa perde 10 de afinidade.

## Condições novas

```json
{ "lembra": "incendio-do-mercado" }
{ "lembra": { "chave": "chegada", "qualquerMundo": true, "min": 2 } }
{ "promessa": "remedio-da-vila" }
{ "promessa": { "chave": "remedio-da-vila", "estado": "quebrada" } }
{ "memoriaDoAlvo": { "conhecido": true, "ajudas": 1 } }
{ "memoriaDoAlvo": { "ofensas": { "min": 1 } } }
{ "fato": { "tipo": "resgate", "dias": 10 } }
{ "tensao": { "min": 60 } }
{ "companion": { "ferida": true } }
```

`memoriaDoAlvo` olha a ficha do alvo da cena (por isso serve na escolha e no texto, não no `quando` da
situação, que é avaliado antes de o alvo ser sorteado; na situação use `alvo` com `relacao`, ou ponha a
condição nas escolhas e nos parágrafos). `fato` conta fatos de um tipo no mundo atual (`dias`: só os
recentes). `ferida` vale para quem está com menos de 40% da vida.

Texto condicional usa as mesmas condições, e é o jeito mais simples de a cena lembrar o passado:

```json
"texto": [
  "Um velho pescador olha o grupo de cima a baixo.",
  { "quando": { "lembra": "incendio-do-mercado" }, "texto": "— Vocês são os do incêndio. Aqui ninguém paga a primeira bebida de vocês." }
]
```

## Campos novos da situação

- `categoria`: `campanha`, `consequencia`, `missao`, `exploracao`, `encontro`, `conversa`, `companion`,
  `faccao`, `conflito`, `calmaria`, `investigacao`, `build` ou `evento`. Sem o campo, o diretor deduz
  pelo conteúdo (luta em todas as escolhas é `conflito`, reputação é `faccao`, alvo com teste social é
  `conversa`...).
- `raro: true`: aparece muito menos (peso × 0,2). Junte com `unica` para acontecimentos de uma vez só.

## Diretor

A cada exploração o diretor:

1. Olha as consequências prontas do mundo atual. Uma que cabe no lugar e no período acontece com 70% de
   chance (100% no último dia da validade), com o alvo de antes.
2. Senão, sorteia entre as situações elegíveis com o peso normal (`peso`, build, Talents) vezes o peso
   do diretor:
   - mesma categoria nas últimas quatro cenas: × 0,55 por repetição; mesma situação nas últimas doze: × 0,35;
   - situação nunca vista: × 1,4;
   - tensão alta (65+) ou vida média abaixo de 45%: calmaria, séquito e conversa × 2,2; conflito × 0,4
     (× 0,15 com vida abaixo de 30%); tensão baixa (20 ou menos): conflito e facções × 1,6, calmaria × 0,6;
   - missão ativa: `vencer` puxa conflito (× 1,5), `capturar` puxa cena com alvo (× 1,3), `situacao`
     puxa a situação pedida (× 4), `teste` puxa cena com aquele teste (× 1,25);
   - cena escrita com condições de memória que passou no `quando`: × 2,5;
   - `raro`: × 0,2.
3. Guarda a categoria em `jogo.diretor.recentes` e mexe na tensão (conflito +18, campanha +15, calmaria
   -18, séquito -10, conversa -8; luta vencida +10, perdida +25; cada noite -8; descansar -25).

Depois da cena escolhida, em cidade (ou no lugar onde algo marcante aconteceu), o narrador pode lembrar
um fato antigo (`eco`), no máximo uma vez por dia.
