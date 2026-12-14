# Mundos: mapa, personagens e campanha

Cada obra com conteúdo próprio tem um arquivo em `dados/mundos/<id>.json`. Ele diz **onde** as coisas acontecem (os lugares), **quem** do banco é pessoa ou criatura e a que grupo pertence, como os inimigos genéricos se chamam ali, e qual é a **linha da história** (a campanha). Mundos sem arquivo usam `dados/mundos/generico.json` (cidade, estrada, ermos).

O arquivo de situações da mesma obra tem o mesmo nome: `dados/situacoes/obras/<id>.json` usa o mapa `dados/mundos/<id>.json`. É assim que o validador confere os lugares e os grupos citados.

```json
{
  "_sobre": "Para que serve este mapa, e de que época da obra.",
  "id": "touhou",
  "obra": "Touhou",
  "condicao": "opcional: só vale quando a condição do mundo contém este texto",
  "lugares": [ … ],
  "personagens": { … },
  "inimigos": { … },
  "campanhas": [ … ]
}
```

- `obra`: o nome do mundo na lista oficial (ou da obra no banco). O mapa vale para todas as condições desse mundo, a menos que traga `condicao` (para eras diferentes, como "Boruto" ou "Post-Fall of Beacon", crie outro arquivo com `condicao`).
- `foraDaLista` (opcional): para obra que **não** está na lista oficial de mundos (Nekopara): `{ "dr": 2, "condicao": "", "fonte": "…" }`. O DR vem da tabela não oficial (`tiers-e-dr-nao-oficiais.md` na referência), com a fonte dita. O mundo entra no sorteio do portal como os da lista (`mundosForaDaLista`, em `fonte/viagem.js`) e pode ser o mundo inicial da build (o Builder aceita qualquer nome com DR). O validador recusa `foraDaLista` em obra que está na lista.

## Mundos com mapa

28 mundos têm mapa, facções e campanha próprios; o resto usa o genérico. Os 18 da etapa 43 (v0.50.0) seguem o mesmo molde: 7 ou 8 lugares (um escondido), facções e antagonistas, uma campanha de 6 capítulos, missões e situações próprias. Tudo vem do banco: personagem ou DR que o banco não tem fica de fora, e a limitação está dita abaixo.

| Mundo (condição) | Limitações |
|---|---|
| One Piece (Four Seas) | Paradise e New World usam o mapa genérico. |
| Bleach (Standard) | Hueco Mundo usa o genérico; elenco até a Soul Society; o Hollow do começo fica sem nome. |
| Kimetsu no Yaiba (Taishou-era Japan) | Tamayo não está no banco; elenco até o Trem Infinito; a moeda é o sen. |
| Chainsaw Man (Earth) | Parte 2 fora; Hell usa o genérico. |
| Frieren (present day) | Demon King Wars usa o genérico; Lange fora. |
| Genshin Impact (Mondstadt) | Só Mondstadt. |
| Honkai: Star Rail (Belobog) | Welt, Oleg e Natalia não estão no banco. |
| Re:Zero | Elenco até o arco 3. |
| Overlord (Canon Start) | Nigun, Lizzie e os goblins sem nome; Ainz só no texto. |
| Sword Art Online (Aincrad) | As outras condições usam o genérico; Diabel e Kibaou sem nome. |
| Pokémon (canon storyline) | Só Kanto; Jessie, Erika e Pikachu, entre outros, não estão no banco. |
| Fullmetal Alchemist | Rose só existe na versão de 2003. |
| Black Clover | Secre fora. |
| Danganronpa (Fall of Hope's Peak) | Jin e Juzo não estão no banco. |
| League of Legends | Só Piltover e Zaun. |
| The Witcher (Games continuity) | Uma rota de final depende da reputação com Skellige. |
| Danmachi (Canon Era) | Sem Falna. |
| Evangelion (main series) | O grupo nunca pilota EVA; Toji e SEELE não estão no banco. |

Os dez anteriores (Fairy Tail, Touhou, Dragonball, My Hero Academia, High School DxD, RWBY, Naruto, KonoSuba, Nekopara e The Walking Dead) estão no roteiro de [`design.md`](design.md#roteiro).

---

## Moeda

`"moeda": { "formato": "{v} jewels", "porDolar": 150 }`: o dinheiro do mundo. O salário da Company fica guardado em dólares e o Smart Device mostra no dinheiro de onde o grupo está (`{v}` é o valor já convertido). Gensokyo usa ienes, Fiore jewels, Vale lien, as Nações Elementais ryō, Dragon Ball zeni, Axel eris; Japão de MHA e DxD, ienes. O validador avisa quando um mapa de obra não tem moeda. Taxas são aproximações do RPG, a partir do que as obras dão a entender (1 jewel, 1 eris ou 1 zeni ≈ 1 iene).

## Tema

`"tema": { "destaque": "#d4a24c", "segunda": "#3c7bbf", "clima": "Mar aberto, sal e bandeiras de piratas." }`: a identidade do mundo na tela. `destaque` é a cor dos botões, títulos e bordas enquanto o grupo está neste mundo; `segunda`, a cor de apoio (fundo dos cartões e do painel); `clima`, uma frase que aparece no topo do painel do mundo. Escolha cores que leiam bem sobre fundo escuro. Sem tema, o jogo deriva uma cor do nome do mundo.

## Lugares

```json
{ "id": "vila-humana", "nome": "Vila Humana", "descricao": "Uma frase que situa quem chega.", "tags": ["povoado", "mercado", "seguro"], "inicio": true, "calmo": "Texto de quando nada acontece {periodo}." }
```

- `inicio`: onde o grupo chega ao mundo (um por mapa; sem nenhum, vale o primeiro).
- `escondido`: `true` deixa o lugar fora do mapa até o grupo descobrir (efeito `descobrir`, em trilhas e rumores de `geral/exploracao`). Um por mapa basta: um lugar da obra que pouca gente conhece.
- `calmo` (opcional): o texto de "Sem novidades", quando nenhuma situação serve ali.
- `quando` (opcional): o lugar só aparece no mapa (e só dá para ir até lá) quando a condição vale. É assim que a história abre caminho: Hakugyokurou, acima das nuvens, só existe para o grupo depois que a Primavera Roubada chega à fronteira (`{ "flag": { "nome": "primavera", "min": 3 } }`). Antes disso, "Ir para" recusa com "Ainda não há caminho para lá."
- Ir de um lugar a outro gasta um período do dia.

### Tags de lugar

As situações gerais escolhem onde podem acontecer pelas tags do lugar. Use só estas (o validador recusa outras):

| Tag | O lugar tem… |
|---|---|
| `cidade` | ruas, comércio, gente desconhecida, autoridade por perto |
| `povoado` | uma vila pequena, onde todo mundo se conhece |
| `mercado` | feira, lojas, gente vendendo e comprando |
| `taverna` | bar, estalagem, lugar de ouvir conversa |
| `lei` | polícia, guarda, autoridade que pede documentos |
| `tecnologia` | máquinas modernas (para cenas de conserto, sabotagem, eletricidade) |
| `seguro` | proteção: nada de emboscada, monstro ou assalto aqui |
| `estrada` | caminho entre lugares |
| `ermo` | longe de qualquer ajuda |
| `floresta`, `montanha`, `agua`, `ruinas`, `subterraneo` | o terreno |
| `ceu-aberto` | o céu em cima (tempestade, voo, sol) |
| `academia`, `treino`, `guilda`, `templo` | instituições |
| `sobrenatural` | magia, espíritos, energia no ar |
| `grimm` | (RWBY) território dos Grimm |

Precisa de uma tag nova? Acrescente aqui, em `TAGS_DE_LUGAR` (`ferramentas/validar.mjs`) e nos lugares que a têm.

---

## Personagens

O banco não diz quem é pessoa e quem é bicho, nem quem é herói ou vilão. O mapa diz:

```json
"personagens": {
  "criaturas": ["Beowolf", "Ursa", "Nevermore"],
  "subsDeCriaturas": ["Biju"],
  "padroesDeCriaturas": ["Shenron"],
  "foraDosEncontros": ["Salem", "Summer Rose"],
  "subsForaDosEncontros": ["Boruto"],
  "grupos": { "huntsmen": ["Ruby Rose", "Weiss Schnee"], "viloes": ["Roman Torchwick"] }
}
```

- **Criaturas** (por nome, por sub-grupo do banco ou por trecho do nome) nunca são sorteadas quando a cena pede uma pessoa. Situação que quer um bicho pede `"tipo": "criatura"` no alvo.
- **Fora dos encontros**: quem não pode cruzar o caminho do grupo nesta época (mortos no começo do cânone, deuses, versões de outras eras, crianças pequenas). Continua comprável na loja.
- **Grupos**: papéis do mundo. Uma cena que supõe um papel (uma Huntress limpando a arma depois de caçar Grimm) pede `"grupo": "huntsmen"` no alvo, e só sorteia quem é do grupo. Onde o banco já traz o papel no sub-grupo (My Hero Academia tem "Pro Heroes", "Villains"), use `"sub"`.

**Regra:** toda cena com alvo sorteado do banco supõe alguma coisa sobre quem aparece. Se supõe um papel, use `grupo` ou `sub`; se supõe uma pessoa, o padrão já garante.

### Elenco da época

Num mundo com várias épocas no banco (Dragonball traz da Classic Adventure ao Super, e outros universos), a lista do que **não** aparece ficaria enorme. O elenco diz o contrário: quem **pode** aparecer, naquela condição do mundo.

```json
"elencoDaEpoca": [
  { "condicao": "Classic", "nomes": ["Bulma", "Muten Rōshi", "Krillin", "Tambourine"] }
]
```

- Vale o primeiro item cuja `condicao` está contida na condição do mundo (sem `condicao`, vale sempre). Fora dele, só `foraDosEncontros` e companhia.
- Só quem está no elenco é sorteado (encontros, lutas com gente do banco, recompensa de missão). A cena que pede alguém pelo nome passa.
- O validador confere os nomes no banco.

### Rotinas

Quem mora no mundo tem lugar certo a cada hora. A rotina diz onde a pessoa costuma estar de manhã, à tarde e à noite:

```json
"rotinas": {
  "Hakurei Reimu": { "manha": "santuario-hakurei", "tarde": "vila-humana", "noite": "santuario-hakurei" },
  "Cirno": { "manha": "lago-da-nevoa", "tarde": "lago-da-nevoa" }
}
```

- Quem a rotina põe em **outro** lugar agora não é sorteado aqui. Período que a rotina não diz (Cirno à noite) deixa a pessoa solta, como quem não tem rotina nenhuma.
- Vale para toda cena sorteada, também a que pede a pessoa pelo nome ou alguém que o grupo já conhece (`relacao`). Só o capítulo da campanha acha a pessoa fora da rotina: é a história indo atrás dela. A recompensa de missão também não olha a rotina.
- `"banco": { "rotina": true }` sorteia só quem a rotina põe **aqui, agora**: o encontro de todo dia (`geral/encontros/na-rotina`).
- A base mostra "Costuma estar aqui a esta hora", com quem não está na build.
- Os nomes são do banco e os lugares, do mapa; o validador confere os dois.

---

## Inimigos locais

Os inimigos genéricos (`dados/inimigos.json`) ganham nome e jeito do mundo:

```json
"inimigos": { "soldado": { "nome": "Youkai", "tags": ["mt"] }, "guarda": { "nome": "Policial de Vale" } }
```

A emboscada genérica em Gensokyo traz youkai, em Vale traz o White Fang, em Axel traz goblins. A chave tem de existir em `inimigos.json`. Quando o nome local troca gente comum por bicho ou monstro, ponha `"figurante": false`: o goblin de Axel não entra no séquito como figurante.

---

## Campanha

A linha da história do mundo, em capítulos, seguindo os arcos da obra. A pessoa avança quando escolhe **Seguir a história** no lugar do capítulo; entre um capítulo e outro, vive o mundo pelo mapa.

```json
"campanhas": [
  {
    "id": "nevoa-escarlate",
    "titulo": "O Incidente da Névoa Escarlate",
    "quando": { "condicaoDoMundo": "Classic" },
    "capitulos": [
      {
        "titulo": "O portão",
        "objetivo": "Passe pelo portão da Mansão Scarlet, e por quem o guarda.",
        "lugar": "mansao-scarlet",
        "periodo": "noite",
        "situacoes": ["obras/touhou/portao"],
        "concluido": { "flag": { "nome": "nevoa-escarlate", "min": 3 } }
      }
    ],
    "fim": "O texto de quando a história termina."
  }
]
```

- Um mundo pode ter **vários arcos**, em ordem. O arco em andamento continua; acabado um, vale o próximo da lista ainda não feito cuja condição vale, e só `depoisDeDias` dias depois do fim do anterior (o tempo que a obra deixa entre um incidente e outro). Até lá, a tela mostra o fim do arco acabado.
- `quando` (opcional): o arco só vale se a condição for verdadeira (a era do mundo, ou o arco anterior: `{ "flag": { "nome": "nevoa-escarlate", "min": 6 } }`).
- `lugar`: um id, uma lista de ids, ou `"qualquer"`. `periodo` (opcional): o capítulo só começa nesse período.
- `situacoes`: as cenas que contam o capítulo; começa a primeira cuja condição vale. Marque essas situações com `"capitulo": true` para não serem sorteadas fora da história (uma situação pode servir aos dois, sem a marca, como o quadro de missões de Konoha).
- `concluido`: a condição que fecha o capítulo, conferida ao fim de cada cena. Use uma flag da história do mundo com valores crescentes (1, 2, 3…), e faça **toda** saída de sucesso da cena marcar a flag. Saída de falha deixa o capítulo aberto, para tentar de novo.
- Capítulos são conferidos em ordem: se uma cena fecha dois de uma vez, os dois avançam. Isso faz desvio: no Rating Game, a vitória marca a flag do último capítulo (o arco acaba ali) e a derrota marca a do capítulo seguinte (a festa de noivado, onde ainda dá para virar).
- **A pessoa do capítulo já está na build** (comprada no começo, capturada antes da hora): a cena dela não pode acontecer, e a campanha travaria. O motor conta o capítulo por outro caminho, com a pessoa como `{alvo}`: `geral/campanha/do-lado-do-grupo` se ela está no séquito, `geral/campanha/fora-da-historia` se foi vendida ou morreu (essa pede um teste). O efeito `concluirCapitulo` dessas cenas cumpre o `concluido`, por isso o validador exige `concluido` de flag em capítulo cuja cena pede alguém pelo nome.
- As flags são **do mundo**: a história de Gensokyo fica em Gensokyo quando o grupo viaja, e está lá quando ele volta.
- **Rotas.** Capítulo com `quando` (uma condição) só acontece se ela vale na hora em que a história chega nele; se não vale, fica para trás e a história segue para o próximo. Assim, dois capítulos seguidos com condições opostas (`{ "flag": { "nome": "humanidade", "min": 1 } }` e `{ "flag": { "nome": "humanidade", "max": 0 } }`) são duas rotas, e o jeito do contractor decide qual ele vive. O último capítulo não pode ter `quando`.
- **Finais.** `"fins": [ { "id": "comunidade", "titulo": "…", "quando": { … }, "texto": "…" } ]`, em ordem: ao fim do último capítulo, vale o primeiro cujo `quando` vale; sem nenhum, vale `fim`. Use flags que as escolhas somam ao longo do arco (`{ "flag": { "nome": "humanidade", "somar": 1 } }`), a reputação e quem está no séquito. O final escolhido fica gravado e aparece na tela e no diário.

### Escrevendo uma campanha

1. Siga os arcos do começo da obra, na ordem do cânone, e só com o que a obra estabelece.
2. Cada capítulo num lugar que faça sentido, e o objetivo dizendo **onde** ir. A tela mostra o botão "Ir para…".
3. Cada cena de capítulo com pelo menos duas saídas, e pelo menos uma que use a build (`quando: { tem: … }` com `dica`).
4. Lute quando a obra luta, converse quando a obra conversa. Capturar quem importa para a história é sempre uma saída possível (ramo `captura`), e a história segue.
5. Depois do fim, o mundo continua: escreva situações livres que lembrem o que aconteceu (parágrafos condicionais com a flag da campanha).
6. Arco que gira em torno de alguém que pode estar na build (a Torre do Paraíso e a Erza) tem três versões de cada parágrafo que fala dessa pessoa: com o grupo (`{ "companion": { "nome": "Erza Scarlet" } }`), ainda no mundo (`{ "nao": { "naBuild": "Erza Scarlet" } }`) e fora da história, vendida ou morta (`{ "todas": [{ "naBuild": "Erza Scarlet" }, { "nao": { "companion": { "nome": "Erza Scarlet" } } }] }`). Escolha própria para quem está no séquito, com `quando` e `dica`. Não ponha essa condição no `quando` da situação do capítulo: o capítulo travaria se ela mudasse no meio do arco.

## Facções e eventos

```json
"faccoes": {
  "huntsmen": { "nome": "Huntsmen de Vale", "grupo": "huntsmen", "rivais": ["viloes"] },
  "anjos-caidos": { "nome": "Anjos caídos de Kuoh", "sub": "Fallen" },
  "mansao-scarlet": { "nome": "Mansão Scarlet", "nomes": ["Remilia Scarlet", "Izayoi Sakuya"] }
},
"eventos": [
  { "id": "festa-na-guilda", "nome": "Festa na guilda", "descricao": "…", "dias": { "semana": 6 }, "lugar": "guilda" },
  { "id": "festival-da-vila", "nome": "Festival na Vila Humana", "descricao": "…", "dias": { "cada": 30, "deslocamento": 10, "duracao": 1 }, "lugar": "vila-humana" }
]
```

- Membro de facção: quem está no `grupo` do mapa, quem tem o `sub` do banco (um ou uma lista) ou quem está em `nomes`. Rivais têm de ser facções do mesmo mapa. O validador confere os nomes no banco.
- Evento: `semana` de 1 (segunda) a 7 (domingo), ou `cada` N dias a partir de `deslocamento`, por `duracao` dias. `lugar` é o id de um lugar do mapa ou `{ tags }`; serve para a base dizer onde é. A cena do evento usa `"quando": { "obra": "…", "evento": "id" }` e o lugar dela.
- `quando` (opcional) no evento: ele só acontece se a condição vale. O hanami de Gensokyo só volta depois que a primavera é devolvida (`{ "flag": { "nome": "primavera", "min": 5 } }`).
- Luta de treino, duelo ou torneio leva `"amistoso": true` no `combate`: não mexe na reputação. Luta amistosa nunca é letal.
