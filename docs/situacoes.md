# Como escrever situações e missões

Situação é a unidade de conteúdo do jogo: um texto, algumas escolhas e o que cada escolha faz. Esta página é o formato completo e o guia de escrita. Para o porquê das regras, veja [`design.md`](design.md).

**Antes de commitar conteúdo:** `npm run validar`, `npm run simular` e `npm test`. O validador pega id repetido, opção que não existe, marcador errado, expressão quebrada e escolha impossível; o simulador joga partidas inteiras escolhendo ao acaso e pega o que quebra em jogo.

---

## Onde ficam

```
dados/situacoes/
├── geral/       → qualquer build, qualquer mundo (o fundo do jogo)
├── build/       → dependem de uma opção da build (Talent, Defense, origem, perk…)
├── sequito/     → movidas por quem está no séquito
└── obras/       → de um mundo específico (um arquivo por obra)
```

Cada arquivo é um JSON assim:

```json
{
  "_sobre": "Para que serve este arquivo.",
  "comum": { "quando": { "obra": "RWBY" } },
  "situacoes": [ { … }, { … } ]
}
```

- `comum.quando` vale para todas as situações do arquivo (somado ao `quando` de cada uma). É o jeito de dizer "tudo aqui é de RWBY" uma vez só.
- **O id final** é o caminho do arquivo mais o id local: `"id": "emboscada"` em `geral/estrada.json` vira `geral/estrada/emboscada`. O id local usa só minúsculas, números e hífen.
- Arquivo que começa com `_` é ignorado (rascunho).

## A situação

```json
{
  "id": "fera-na-trilha",
  "titulo": "Fera na trilha",
  "quando": { "dr": { "min": 2 } },
  "peso": 10,
  "intervalo": 2,
  "texto": ["Primeiro parágrafo.", "Segundo parágrafo."],
  "escolhas": [ … ]
}
```

| Campo | Obrigatório | O que faz |
|---|---|---|
| `id` | sim | Id local, único no arquivo. |
| `titulo` | sim | Aparece no alto da cena e no diário. Aceita marcadores. |
| `texto` | sim | Lista de parágrafos (ou um texto só). Aceita marcadores. |
| `escolhas` | sim | Pelo menos uma, e pelo menos uma **sem** `quando` (para nunca travar). |
| `quando` | não | Condição para a situação poder ser sorteada ([Condições](#condições)). Não aceita `alvo` nem `afinidade`: o alvo ainda não existe na hora do sorteio. |
| `lugar` | sim | **Onde a cena faz sentido.** `"qualquer"`, um id do mapa da obra (`"mansao-scarlet"`), uma lista de ids, ou tags: `{ "tags": ["mercado"], "semTags": ["seguro"] }` (pelo menos uma das tags, nenhuma das semTags). Tags em [`mundos.md`](mundos.md#tags-de-lugar). O validador recusa situação sem `lugar`. |
| `periodo` | não | `"manha"`, `"tarde"`, `"noite"` ou uma lista. Sem ele, qualquer hora. |
| `capitulo` | não | `true`: a cena é de um capítulo de campanha e só aparece por "Seguir a história" ([`mundos.md`](mundos.md#campanha)). |
| `peso` | não | Chance relativa no sorteio. Padrão 10. Situação cujo `quando` depende da build (opção, origem, companion, tag, obra) tem o peso **triplicado** sozinha. |
| `intervalo` | não | Dias até poder repetir. Padrão 2; 0 deixa repetir no mesmo dia. |
| `unica` | não | `true`: acontece uma vez por partida. |
| `encadeada` | não | `true`: nunca é sorteada; só aparece por `seguir`. |
| `alvo` | não | Um personagem do banco para a cena ([Alvo](#alvo)). |
| `companion` | não | Escolhe uma companion ativa para a cena ([Companion da cena](#companion-da-cena)). |

## Escolhas

```json
{
  "texto": "Dar a volta pelo terreno difícil",
  "quando": { "tem": "talents/exploration-talent" },
  "dica": "Exploration Talent: você conhece esse tipo de terreno.",
  "teste": { "tipo": "exploracao", "dificuldade": "dr" },
  "sucesso": { "texto": ["…"], "efeitos": [ … ] },
  "falha": { "texto": ["…"], "efeitos": [ … ] }
}
```

- **Sem teste:** use `resultado` (um ramo só).
- **Com teste:** use `sucesso` e `falha`. A tela mostra o tipo, a chance e quem tenta antes de a pessoa escolher.
- `quando` na escolha: ela só aparece se a condição valer. É **o principal jeito de personalizar**: a mesma situação ganha uma saída a mais para quem tem a Defense, o Talent ou a companion certa.
- `dica`: uma linha em verde embaixo da escolha, dizendo por que ela apareceu. Use sempre que a escolha vem de uma opção da build.

### Ramos

Um ramo (`resultado`, `sucesso`, `falha` e os ramos de combate) é:

```json
{ "texto": ["…"], "efeitos": [ { "xp": 5 }, { "creditos": "dr" } ], "seguir": "outra-situacao" }
```

- **Parágrafo condicional:** em qualquer `texto`, um item pode ser `{ "quando": {…}, "texto": "…" }`, e só aparece se a condição valer. É o jeito de o mundo lembrar o que já aconteceu: `{ "quando": { "flag": { "nome": "nevoa-escarlate", "min": 6 } }, "texto": "Desde que a névoa sumiu, a vila trata o grupo de outro jeito." }`.
- `seguir`: depois do "Continuar", começa outra situação. Sem barra, é do mesmo arquivo; com barra, é o id completo (`geral/encontros/reencontro`). A situação seguinte herda o alvo, a menos que tenha um `alvo` próprio (com `banco` ou `nome`).

## Testes

| Tipo | Quem tenta | Base |
|---|---|---|
| `fisico`, `combate`, `mistico`, `exploracao` | o melhor membro ativo | o tier dele |
| `furtivo`, `tecnico`, `mental` | o melhor membro ativo | 3 |
| `social`, `administrativo` | o contractor | 3 |

Valor = base + bônus (Talents, opções, tags). Chance = 50% + 15% × (valor − dificuldade), entre 5% e 95%.

**Dificuldades de referência:**

- Testes de base 3: **3** fácil, **4** normal, **5** difícil, **6** muito difícil. Sem Talent, 4 dá 35%; com o Talent certo (+2), 65%.
- Testes de base tier: **`dr - 1`** fácil, **`dr`** normal, **`dr + 1`** difícil. Um séquito de tier igual ao DR passa em `dr` metade das vezes. Físico, combate, místico e exploração são de base tier: a dificuldade é sempre uma expressão com `dr` ou `alvo.tier`, nunca um número fixo (o validador recusa), porque o mesmo número é fácil demais num mundo de DR 9 e impossível num de DR 2.
- Contra um personagem: `alvo.tier`, ou uma fração (`2 + alvo.tier/3`) em testes sociais.

### Persuasão

Num teste social contra o alvo, `"abordagem": "charme" | "logica" | "pressao" | "troca"` soma ao valor o que cada traço do alvo acha daquela abordagem (`abordagens` em `dados/personalidades.json`): a gentil e a alegre gostam de charme, a séria e a calculista de lógica, a competitiva aceita pressão, a tímida e a orgulhosa não, e a calculista adora uma troca. Sem traço conhecido, nada muda. O botão mostra a abordagem e a chance já com o bônus. Só em situação com `alvo` (o validador cobra).

## Efeitos

Cada efeito é um objeto de **uma chave**. Números aceitam [expressões](#expressões).

| Efeito | Exemplo | O que faz |
|---|---|---|
| `creditos` | `{ "creditos": "dr*2" }` | Ganha (ou perde, se negativo) créditos. Vira uma linha `RPG: título` em Specific credit modifiers na build. |
| `xp` | `{ "xp": 8 }` | Experiência para os membros ativos. |
| `curar` | `{ "curar": 40 }` | Cura essa porcentagem da vida máxima de todos. |
| `dano` | `{ "dano": 15 }` | Fere os ativos nessa porcentagem. Fora de combate ninguém cai (fica com 1 PV). |
| `afinidade` | `{ "afinidade": 20 }` | Afinidade com o alvo (o total fica entre 0 e 100). Ganho positivo soma o bônus de Lures e Talents. **Em 100, o alvo faz a confissão sincera e entra no séquito.** Para outra pessoa: `{ "afinidade": { "valor": 10, "nome": "Erza Scarlet", "obra": "Fairy Tail" } }`. |
| `capturar` | `{ "capturar": "alvo" }` | Captura direta (o motor do Builder paga a captura). Use quando o texto justifica, como num vínculo aceito. |
| `combate` | ver [Combate](#combate) | Depois do texto, o botão vira "Lutar!". |
| `flag` | `"nome"`, `{ "nome": "x", "valor": 3 }`, `{ "nome": "x", "somar": 1 }` | Marca da história, para condições e cadeias. |
| `tirarFlag` | `"nome"` ou lista | Apaga flags. |
| `missao` | `{ "missao": "limpeza-da-area" }` | Dá uma missão da Company, já aceita. |
| `tempo` | `{ "tempo": 1 }` | Passa dias a mais ao fim da cena. |
| `portal` | `{ "portal": true }` | Abre um caminho para outro mundo. |
| `diario` | `{ "diario": "Texto" }` | Uma linha a mais no diário. |
| `reputacao` | `{ "reputacao": { "faccao": "vila-humana", "valor": 6 } }` | Muda a reputação com uma facção do mundo ([`mundos.md`](mundos.md#facções-e-eventos)); os rivais sentem o contrário, pela metade. |
| `relacao` | `{ "relacao": { "quem": "companion", "amizade": 3, "confianca": -1 } }` | Muda o que companions sentem pelo contractor. `quem`: `companion`, `companion2` (só com `dupla`) ou `sequito` (todas as ativas). Dimensões: amizade, confianca, respeito, lealdade, rivalidade. |
| `descobrir` | `{ "descobrir": "qualquer" }` ou o id | Revela um lugar escondido do mapa (`escondido: true`, [`mundos.md`](mundos.md)): o primeiro que falta, ou o do id. |
| `laco` | `{ "laco": { "amizade": 5, "rivalidade": -3 } }` | Só com `dupla`: muda o laço entre `{companion}` e `{companion2}`. |
| `concluirCapitulo` | `{ "concluirCapitulo": true }` | Só nas cenas de atalho da campanha (`geral/campanha/…`): cumpre o `concluido` do capítulo cuja pessoa já está na build ([`mundos.md`](mundos.md#campanha)). |
| `lembrar` | `{ "lembrar": { "tipo": "ajuda", "texto": "…", "pessoa": "alvo", "chave": "x", "eco": "…" } }` | Um fato para a memória de longo prazo; `eco` é o que o narrador diz quando o grupo volta ao lugar ([`memoria.md`](memoria.md#efeitos-novos)). |
| `consequencia` | `{ "consequencia": { "situacao": "obras/x/volta", "dias": { "min": 2, "max": 4 }, "motivo": "…" } }` | Marca uma situação `encadeada` para voltar dias depois, com o mesmo alvo ([`memoria.md`](memoria.md#efeitos-novos)). |
| `promessa`, `cumprirPromessa` | `{ "promessa": { "chave": "x", "texto": "…", "prazo": 5, "pessoa": "alvo" } }` | Promessa com prazo; vencida, vira abandono e a pessoa perde afinidade ([`memoria.md`](memoria.md#efeitos-novos)). |

### Valores de referência (por situação, num mundo de DR 5)

- **Créditos:** de `dr` a `dr*2` (5 a 10). Créditos vêm sobretudo de missões e capturas; o validador avisa acima de 60. Créditos de situação sempre têm um motivo no texto: a Company paga um bônus, um pagamento local que o app converte.
- **Experiência:** 3 a 6 numa cena comum, 8 a 12 numa cena trabalhosa, até 20 num clímax.
- **Afinidade:** 5 a 10 por um gesto, 15 a 25 por uma boa conversa ou um favor, 30 a 35 por salvar a pessoa. Negativa quando a pessoa se ofende (−5 a −10).
- **Cura e dano:** 10 a 25 é sentido; 40 ou mais é muito.

## Combate

```json
{
  "combate": {
    "inimigos": [ { "inimigo": "capanga", "quantidade": "2-3" } ],
    "podeFugir": true,
    "vitoria": { "texto": ["…"], "efeitos": [ … ] },
    "derrota": { "texto": ["…"] },
    "fuga": { "texto": ["…"] },
    "captura": { "texto": ["…"] }
  }
}
```

Formas de inimigo, que podem se misturar na lista:

| Forma | Exemplo |
|---|---|
| O alvo da situação | `"alvo"`, ou `{ "alvo": true, "acoes": ["encanto"] }` para dar a ele habilidades a mais (o Quirk, a técnica da obra) |
| Genérico de `dados/inimigos.json` | `{ "inimigo": "soldado", "quantidade": 2 }`, com `"tier"` para trocar o tier |
| Escrito na hora | `{ "nome": "Beowolf", "tier": "dr-2", "tags": ["mt"], "acoes": ["furia-selvagem"], "quantidade": "1-3" }` |
| Sorteado do banco | `{ "banco": { "tierMin": "dr-1", "tierMax": "dr" } }` (capturáveis) |

- `captura` (opcional): o ramo usado quando o contractor captura o alvo da situação durante a luta. Sem ele, vale o da vitória.
- Ramo que falta usa um texto padrão. **Derrota** custa um dia e deixa todo mundo com 1 PV.
- **Risco de morte.** Toda luta que não é `amistoso` pode matar (20% para cada um que caiu, numa derrota). `letal: true` marca a luta em que o inimigo quer matar de verdade (um assassino, um chefe que mata) e sobe para 35%; use pouco. `letal: false` tira o risco de uma luta que não é amistosa mas não mata: duelo de spell cards em Gensokyo, briga de guilda, polícia que prende (a reputação continua contando, ao contrário de `amistoso`). Luta sem fuga (`podeFugir: false`) nunca mata, e o validador recusa `letal: true` sem fuga. A tag Fatality (`id`) sozinha não muda nada. Regras em [`design.md`](design.md#morte-e-garantia).
- **Texto de captura.** Cada luta com alvo que tem ramo `captura` precisa de texto próprio, que fale daquela pessoa e daquela cena; o validador recusa um texto igual ao de outra situação.
- Afinidade com quem já entrou no séquito não muda nada (o efeito é ignorado).
- Só personagens do banco e figurantes são capturáveis. Figurante é o inimigo genérico marcado `figurante: true` em `dados/inimigos.json` (gente comum, não bicho nem monstro); inimigos escritos na hora não são.

## Alvo

O personagem da cena: aparece num cartão com tier, poderes e afinidade, e serve para `{alvo}`, combate e afinidade.

| Forma | O que sorteia |
|---|---|
| `{ "banco": { "tierMin": "dr-3", "tierMax": "dr+1", "tag": "ps" } }` | Uma **pessoa** da obra do mundo atual, nessa faixa de tier (e com a tag, se pedir). Criaturas e quem está fora dos encontros ficam de fora ([`mundos.md`](mundos.md#personagens)); num mapa com [elenco da época](mundos.md#elenco-da-época), só o elenco. |
| `{ "banco": { …, "grupo": "huntsmen" } }` | Só quem é do grupo, no mapa do mundo. Use quando a cena supõe um papel. |
| `{ "banco": { …, "sub": "Pro Heroes" } }` | Só quem tem esse sub-grupo no banco. |
| `{ "banco": { …, "tipo": "criatura" } }` | Só criaturas (Grimm, bijuus, dragões). `"qualquer"` mistura os dois. |
| `{ "banco": { "rotina": true } }` | Só quem a [rotina](mundos.md#rotinas) do mapa põe neste lugar agora. Sem a chave, quem a rotina põe em outro lugar fica de fora. |
| `{ "nome": "Erza Scarlet", "obra": "Fairy Tail" }` | Essa pessoa (a situação some se ela já está na build). |
| `{ "relacao": true }` | Alguém do mundo atual que o grupo já conhece (afinidade acima de 0). |

Quem já está na build nunca é sorteado como alvo. Se não houver ninguém, a situação não é sorteada.

## Companion da cena

`"companion": { "tag": ["ps", "sc"] }` escolhe uma companion ativa que combine, e `{companion}` passa a ser ela. Filtros: `nome`, `obra`, `tierMin`, `tierMax`, `tag`, `papel`, `emCasa` (a companion é da obra deste mundo), `foraDeCasa` (não é), `traco` (traço de `dados/personalidades.json`, um ou lista), `interesse` (idem, para os interesses), `aniversario` (`true`: hoje é o aniversário da pessoa) e `relacao` (o que sente pelo contractor, em faixas: `{ "amizade": { "min": 45 }, "confianca": { "max": 30 } }`); pedir `romance` na faixa pede também o romance ligado e a idade adulta da pessoa agora, pela regra de [`design.md#idade-e-romance`](design.md#idade-e-romance)). `"companion": {}` serve qualquer uma. Sem ninguém que combine, a situação não é sorteada.

### Dupla

`"dupla": { "outra": { …filtro… }, "laco": { "amizade": { "min": 35 }, "rivalidade": { "max": 20 } } }` escolhe duas companions ativas: a primeira segue o `companion` (se houver) e vira `{companion}`; a segunda segue `outra` e vira `{companion2}` (também `{companion2.obra}` e `fala: "companion2"`). O laço entre as duas tem de ficar nas faixas de `laco`. `"dupla": {}` serve qualquer par. O efeito `laco` mexe no laço entre as duas, e `relacao` no que cada uma sente pelo contractor. Cena de dupla não supõe gênero: escreva os dois nomes em vez de "as duas" ou "ela". `{companion2}` sem `dupla` é erro.

**Regra:** cena que fala da casa da companion (`{companion.obra}`, saudade, "lembra o mundo dela") tem de dizer `emCasa` ou `foraDeCasa`. O validador cobra.

## Condições

Várias chaves no mesmo objeto valem todas juntas. Lista de valores numa chave como `tem` exige todos; em `obra`, `origem` e `tag`, basta um.

| Condição | Exemplo | Vale quando |
|---|---|---|
| `tem` | `"talents/martial-talent"` ou lista | A build tem a opção (ids do Builder, como em `vendor/builder/dados/`). |
| `temAlguma` | `["defenses/mind-defense", "defenses/trace-defense"]` | Tem pelo menos uma. |
| `quantidade` | `{ "id": "defenses/mind-defense", "min": 2 }` | Comprou ao menos tantas vezes (2 numa Defense é imunidade). |
| `categoria` | `{ "id": "bindings" }` | Tem alguma opção da categoria (Empty Hand não conta). |
| `origem` | `"possess"` ou `["possess", "substitute"]` | A origem é uma dessas. |
| `obra` | `"Touhou"` | O mundo atual é dessa obra. |
| `condicaoDoMundo` | `"Tenrou"` | A condição do mundo contém esse texto. |
| `dr` | `{ "min": 3, "max": 7 }` ou `5` (mínimo) | DR do mundo atual. |
| `intensity` | `{ "min": 5 }` | Intensity da build. |
| `creditos` | `{ "min": 50 }` | Saldo atual. |
| `dia` | `{ "min": 10 }` | Dia da partida. |
| `flag` | `"nome"` ou `{ "nome": "x", "min": 2, "max": 2 }` | Valor da flag **do mundo atual** (cada mundo tem as suas). |
| `semFlag` | `"nome"` ou lista | A flag não está marcada. |
| `missaoAtiva`, `missaoConcluida` | `"caca-de-prestigio"` | Missão desse modelo em andamento ou concluída. |
| `companion` | `{ "tag": "ps", "tierMin": 6, "min": 1 }` | Há companions no séquito com o filtro (o contractor fica de fora). |
| `membros` | `{ "min": 3 }` | Tamanho do séquito, com o contractor. |
| `naBuild` | `"Erza Scarlet"` ou lista | A pessoa está na build, em qualquer estado (no séquito, vendida, morta). Com `companion`, separa quem viaja com o grupo de quem saiu da história. |
| `tag` | `"dg"` | Alguém do séquito tem a tag. |
| `tierContractor` | `{ "min": 5 }` | Tier do contractor. |
| `corpoDaObra` | `true` | O contractor está num corpo (Possess, Substitute) que é da obra deste mundo. Toda cena para Possess ou Substitute tem de dizer isso (o validador cobra): ninguém em Gensokyo reconhece um corpo de outra obra. |
| `lugar` | `"vila-humana"` ou `{ "tags": ["mercado"] }` | O lugar atual. |
| `periodo` | `"noite"` | O período atual. |
| `evento` | `"hanami"` | Um evento do mapa acontece hoje ([`mundos.md`](mundos.md#facções-e-eventos)). |
| `reputacao` | `{ "faccao": "vila-humana", "min": 20 }` | Reputação com a facção do mundo atual nessa faixa. |
| `lugarEscondido` | `true` | O mapa do mundo atual ainda tem lugar escondido por descobrir. |
| `estatistica` | `{ "vitorias": { "min": 5 } }` | Contadores da partida (lutas, vitorias, derrotas, capturas, situacoes) nessas faixas. |
| `campanhaEmAberto` | `true` | A campanha do mundo tem capítulo por fazer. |
| `lembra` | `"incendio-do-mercado"` ou `{ "chave": "x", "qualquerMundo": true, "min": 2 }` | A memória tem um fato com essa chave ([`memoria.md`](memoria.md#condições-novas)). |
| `promessa` | `"x"` ou `{ "chave": "x", "estado": "quebrada" }` | Uma promessa nesse estado (aberta por padrão). |
| `fato` | `{ "tipo": "resgate", "dias": 10 }` | Há fatos desse tipo no mundo atual (nos últimos `dias`). |
| `tensao` | `{ "min": 60 }` | A tensão do Diretor de Aventura (0 a 100). |
| `memoriaDoAlvo` | `{ "ofensas": { "min": 1 } }` | Só em escolha e texto: a ficha do alvo da cena (ajudas, ofensas, promessas). |
| `alvo` | `{ "tierMin": 7, "tag": "ps" }` ou `true` | Só em escolha: o alvo da cena combina. |
| `afinidade` | `{ "min": 60 }` | Só em escolha: afinidade com o alvo. |
| `todas`, `alguma`, `nao` | `{ "nao": { "tem": "outros-perks/paper-trail" } }` | Combinações. |

Siglas de tag: `st` Body, `hr` Wild, `hz` Environmental, `mt` Creature, `cl` Stress, `ml` Addiction, `ps` Mind, `bj` Possession, `dr` Drain, `id` Fatality, `pl` Polymorph, `ur` Wyldscape, `cr` Corruption, `sc` Information, `di` Trace, `fm` Destiny, `tm` Paradox, `dg` Dragon, `lu` Lunarian, `mc` Machina, `th` Theos.

Situação também aceita `categoria` (o tipo de cena, para o ritmo do Diretor de Aventura) e `raro: true` (aparece muito menos); veja [`memoria.md`](memoria.md#campos-novos-da-situação). O que o séquito diz em volta da cena vem de [`dialogos.md`](dialogos.md), sem precisar escrever na situação.

## Marcadores

`{contractor}`, `{mundo}`, `{condicao}`, `{dr}`, `{dia}`, `{lugar}` (o nome do lugar atual), `{periodo}` ("de manhã", "à tarde", "à noite"), `{alvo}`, `{alvo.obra}`, `{alvo.tier}`, `{companion}`, `{companion.obra}`, `{companion2}`, `{companion2.obra}` (só com `dupla`), `{membro}` (quem fez o teste; só nos ramos de teste).

Escreva sem gênero quando o texto fala de `{alvo}` ou `{companion}` sorteados: "fica em silêncio", e não "fica quieta". Situação com personagem fixo pode usar o gênero dele.

## Expressões

Números em efeitos, dificuldades e tiers aceitam contas com `+ - * /` e parênteses, sem nada além disso: `"dr*2"`, `"2 + alvo.tier/3"`, `"dr - 1"`. Variáveis: `dr`, `intensity`, `dia`, `tier` e `alvo.tier` (o do alvo, ou o DR se não houver), `nivel` (do contractor). Tier de inimigo fica entre 1 e 10.

---

## Falas (cenas no estilo visual novel)

Num `texto` de situação ou de ramo, um item `{ "fala": "alvo", "texto": "Ninguém passa!" }` vira um balão com o nome de quem fala. `fala` pode ser `alvo`, `companion`, `companion2`, `contractor` ou um nome escrito (com marcadores, se precisar: `"Makarov"`). O texto vai sem aspas e sem travessão: a tela põe o nome em cima. Fala do alvo numa situação sem alvo é erro; fala sem nome resolvido some, em vez de aparecer sem dono. Fora das cenas (diário, escolhas), a fala vira `Nome: “texto”`. Aceita `quando`, como qualquer parágrafo condicional.

Use fala quando a pessoa diz algo que importa para a cena; narração continua sendo narração. Escreva a fala no jeito da personagem, mas com palavras suas: nada de copiar falas da obra.

## Missões

Modelos em `dados/missoes/*.json`, em `{ "missoes": [ … ] }`:

```json
{
  "id": "caca-de-prestigio",
  "titulo": "Caça de prestígio",
  "escopo": "standard",
  "categoria": "Incursions",
  "descricao": ["Texto com {mundo}."],
  "quando": { "dr": { "min": 2 } },
  "objetivos": [
    { "tipo": "capturar", "quantidade": 1, "filtro": { "tierMin": 4 }, "descricao": "Capturar alguém de tier 4 ou mais" },
    { "tipo": "vencer", "quantidade": 3, "descricao": "Vencer lutas" }
  ],
  "recompensa": "40 + dr*30",
  "prazoDias": 12,
  "unica": false
}
```

- `escopo`: `quick` (teto de 100 créditos), `standard` (500) ou `grand` (sem teto, uma por vez). Standard e grand concluídas abrem um mundo novo.
- `categoria`: uma das do documento (Interventions, Diversions, Retrievals, Incursions, Mantling, Challenge Runs, Contractor Requests, Other).
- Objetivos: `vencer` (filtro `tierMin` do inimigo mais forte), `capturar` (filtros `tierMin`, `obra`), `teste` (filtro `tipo`, só os que passaram), `explorar`, `situacao` (filtro `id`: situação vista), `flag` (`"flag": "nome"`, com `quantidade` como valor mínimo), `treinar` (períodos de treino) e `capitulo` (capítulos da história fechados).
- Só contam eventos no mundo da missão.
- `condicoes`: lista fixa entre `semRastro`, `sozinho`, `semEnvolvimento`, `nerf` e `forage` (textos em `CONDICOES_DE_MISSAO`, `fonte/regras.js`). O validador recusa `semRastro` com objetivo de capturar e `sozinho` com `semEnvolvimento`. `"condicaoSorteada": false` impede a condição sorteada.
- `item`: `{ "tipo": "perk", "id": "<opção do Builder>" }` ou `{ "tipo": "companion", "banco": { filtro de alvo } }` (o filtro aceita `tierMax` com expressão, como `"dr + 1"`). Missão Diversions que pede capítulo usa `"quando": { "campanhaEmAberto": true }`.

---

## Guia de escrita

0. **Coerência antes de tudo.** Antes de escrever, responda: *onde* isto acontece (que lugar, com que tags)? *Quando* (de dia, à noite)? *Quem* aparece, e o que a cena supõe sobre essa pessoa (é gente? é herói? é de outra obra? está em casa?)? Cada suposição vira um campo: `lugar`, `periodo`, `grupo`/`sub`/`tipo` no alvo, `emCasa`/`foraDeCasa` na companion, `corpoDaObra` na origem. Texto genérico de mundo ("uma cidade pequena", "um oficial pede documentos") só onde o lugar tem a tag que garante isso.
1. **Comece pela pergunta: em que build isso aparece?** Uma situação de `geral/` serve todo mundo e por isso é mais genérica. A personalização vem das escolhas com `quando` e das situações de `build/`, `sequito/` e `obras/`.
2. **A build tem de ser vista.** Quando uma opção muda a cena, diga no texto: "A Body Defense faz o trabalho em silêncio." A pessoa comprou aquilo; o jogo reconhece.
3. **Toda escolha tem custo ou risco**, menos a de sair. A saída sem teste ("Seguir em frente", "Recusar") quase sempre existe.
4. **O mundo, só o que a obra estabelece.** Em `obras/`, nada de inventar fatos do cânone; use lugares e pessoas conhecidos e deixe o resto vago.
5. **Curto.** Dois a quatro parágrafos curtos no texto, um a três nos ramos. A tela é de celular.
6. **Cadeias com flags.** Uma história em partes usa uma flag com valor (1, 2, 3…), cada parte com `quando: { flag: { nome, min: N, max: N } }` e `unica` ou `intervalo` curto. Veja `obras/touhou.json`.
7. **Tom:** sem cenas sexuais e sem romance explícito; vínculo é afinidade, confiança e lealdade ([design.md#tom-do-conteúdo](design.md#tom-do-conteúdo)).

### Modelo para copiar

```json
{
  "id": "nome-da-situacao",
  "titulo": "Título",
  "lugar": { "tags": ["ermo", "floresta"], "semTags": ["seguro"] },
  "quando": { },
  "texto": ["O que acontece."],
  "escolhas": [
    {
      "texto": "Uma saída que usa a build",
      "quando": { "tem": "id/da-opcao" },
      "dica": "Nome da opção: por que ajuda.",
      "resultado": { "texto": ["…"], "efeitos": [{ "xp": 5 }] }
    },
    {
      "texto": "Uma saída arriscada",
      "teste": { "tipo": "fisico", "dificuldade": "dr" },
      "sucesso": { "texto": ["…"], "efeitos": [{ "xp": 6 }] },
      "falha": { "texto": ["…"], "efeitos": [{ "dano": 15 }] }
    },
    { "texto": "Ir embora", "resultado": { "texto": ["…"] } }
  ]
}
```
