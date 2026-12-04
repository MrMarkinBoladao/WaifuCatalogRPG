# Efeitos: como a build vira mecânica

Três arquivos ligam a build ao combate e aos testes:

- [`dados/efeitos/opcoes.json`](../dados/efeitos/opcoes.json): o que cada opção do Builder faz no jogo.
- [`dados/efeitos/tags.json`](../dados/efeitos/tags.json): o poder que cada tag de personagem dá.
- [`dados/efeitos/acoes.json`](../dados/efeitos/acoes.json): as habilidades de combate.

Toda opção da build vale para as **condições** das situações, tenha ou não entrada aqui. Estes arquivos são para o que muda números. Rode `npm run validar` depois de mexer: ele confere ids, tipos e ações, e mostra quantas opções já têm efeito.

---

## Opções (`opcoes.json`)

```json
"talents/martial-talent": {
  "descricao": "+15% de ataque; +2 em testes de combate e +1 nos físicos.",
  "efeitos": [
    { "tipo": "atributo", "atributo": "ataque", "percentual": 15, "alcance": "talento" },
    { "tipo": "teste", "teste": "combate", "bonus": 2, "alcance": "talento" }
  ]
}
```

- A chave é o id da opção no Builder (`vendor/builder/dados/<categoria>.json`).
- `descricao` aparece na loja e na tela do séquito ("A build no jogo"). Escreva o efeito no jogo, não o texto do documento.
- `categorias` dá um efeito padrão para as opções de uma categoria que não têm entrada própria (hoje: todo Lure dá +3 de afinidade).

### Alcance

| Alcance | Quem recebe |
|---|---|
| `contractor` | Só o contractor. |
| `sequito` (padrão) | Todo mundo, com o contractor. |
| `companions` | Todo mundo menos o contractor. |
| `talento` | O contractor; com Talent Sharing desse Talent, todo o séquito. |

### Tipos de efeito

| Tipo | Campos | Efeito |
|---|---|---|
| `atributo` | `atributo` (`pvMax`, `ataque`, `defesa`, `velocidade`, `vontade`), `percentual` | Soma uma porcentagem ao atributo. |
| `teste` | `teste` (tipo de teste), `bonus` | Soma ao valor do teste. |
| `tierMinimo` | `tier` | O tier do membro sobe até esse valor, se estiver abaixo. |
| `acao` | `acao` (id em `acoes.json`) | Libera a habilidade em combate. |
| `defesa` | `tag` (sigla) | Uma compra protege pela metade, duas compras dão imunidade, para o séquito todo. |
| `captura` | `nome`, `bonus` (pontos percentuais) | O contractor pode usar *Capturar* em combate. Vale o maior bônus entre os meios da build. |
| `afinidade` | `bonus` | Todo ganho positivo de afinidade sobe esse tanto a mais. |
| `derrota` | `afinidade` | Personagem do banco vencido em combate ganha essa afinidade. |
| `fuga` | `bonus` | Pontos percentuais a mais na chance de fugir. |
| `regeneracao` | `percentual` | Recupera essa porcentagem da vida no começo de cada vez, em combate. |
| `recarga` | `turnos` | As habilidades recarregam esse tanto mais rápido. |
| `descanso` | `percentual` | O descanso natural (fim do dia) cura esse tanto a mais. |
| `exploracao` | `portal` (%), `alvos` (%) | A barra do Exit Stage Left enche mais rápido; situações com alvo do banco aparecem mais. |
| `viagem` | `modo`: `portal`, `voltar`, `escolher7` | Exit Stage Left, We Will Meet Again e Pursued by a Bear. |
| `missao` | `percentual` | Recompensa das missões oferecidas sobe essa porcentagem. |
| `clausula` | `chave`, `valor` | Só em opções de Intensity: liga uma cláusula do contrato (lista abaixo). |
| `captura` + `metodo` | `selo`, `manto`, `joia`, `imediato` (padrão) | Como o meio prende: o selo completa em 72 horas, a joia em 3 dias, o Shroud na hora (e puxa o tier de quem prende). |
| `tatuagem` | `vagas`, `percentual` | Mystic Tattoo: cada membro recebe `vagas` tatuagens a mais; cada uma soma o maior `percentual` da build a um atributo escolhido. |
| `joias` | `porDia`, `estoque` | Tempest Jewelry: joias novas por dia e estoque máximo (mais uma por companion). A captura por joia gasta uma. |
| `ressonancia` | `porPreparo`, `maximo` | Tantric Arts: o que cada período de ritual rende, e o teto. |
| `chantagem` | `porVigia`, `bonus` | Tormentor's Toolbox: registros por vigia bem-sucedida e bônus na chantagem. |
| `convivio` | `acao` (`comer`, `cuidar`, `ensinar`), `afinidade` | Lures de convívio: libera a ação com um conhecido do mundo atual (uma vez por dia, um período) e diz quanta afinidade ela dá. |
| `primeiroEncontro` | `afinidade` | Love Spot: quem o grupo encontra pela primeira vez já chega com essa afinidade. |
| `casa` | `comodo`: `apartamento`, `dojo`, `mansao`, `praia`, `portais`, `santuario` | O demiplane: a casa como lugar em todo mundo e o que cada cômodo faz (ver [`design.md`](design.md#a-casa)). |

### Cláusulas do contrato (`clausula`)

As opções de Intensity mudam regras, não números de um membro. Cada uma marca uma cláusula, e o módulo que cuida da regra lê a cláusula (`efeitosDoGrupo(...).contrato`). Valores aceitos em `CHAVES_DE_CLAUSULA` (`fonte/regras.js`); o padrão de cada uma, em `CONTRATO_PADRAO`. Como o jogo aplica cada cláusula está em [`design.md`](design.md#o-contrato).

| Chave | Valores | Opções |
|---|---|---|
| `entrega` | `0`, `1`, `7` (dias) | Neither Rain, nor Sleet, nor Snow (1), Snail Mail (7) |
| `entregaDePessoa` | `normal`, `yeet` | Snail Mail, Submissive and Yeetable |
| `exploracao` | `aberta`, `adiada`, `limitada` | Open Exploration, Limited Exploration (Delayed é o padrão) |
| `vinculo` | `padrao`, `followers`, `sem-lealdade`, `sem-binding` | Only Followers, No Loyalty, No Bindings (cada uma inclui a anterior) |
| `defesas` | `padrao`, `resistencia`, `nenhuma` | Resistance Only, No Defenses |
| `temposInteressantes` | `true` | Interesting Times |
| `dinheiroManda` | `true` | Cash Still Rules |
| `jurosSemIsencao` | `true` | Interest Enforced |
| `dialogo` | `true` | Dialogue Randomizer |
| `morte` | `padrao`, `hustle`, `peril`, `hardcore` | Hustle, Peril, Hardcore (Standard R.I.P. é o padrão) |
| `garantia` | `padrao`, `tijolo`, `desligada` | Brick and Mortar, Disabled Warranty (À la carte e Expiring Warranty ainda valem como o padrão) |

### Como mapear uma opção nova

1. Leia a opção na referência (`coletania-fanfics-markin/waifu-catalog-oficial/referencia/`) ou no `resumo` dos dados do Builder.
2. Pergunte o que ela muda **numa luta, num teste ou na exploração**. Se não muda nada disso, ela fica sem entrada aqui e vira matéria de situação (uma escolha com `quando: { tem: … }`).
3. Prefira efeitos pequenos e claros. Um Talent vale cerca de +2 num tipo de teste ou +10% a +15% num atributo; uma raiz de Heritage vale uma habilidade e um bônus.
4. Escreva a `descricao` com os números.

---

## Tags (`tags.json`)

As tags vêm dos bancos de personagens (as mesmas do Defense Rebate do Interactive). No jogo elas dizem **que tipo de poder** a pessoa tem.

```json
"ps": { "nome": "Mind", "poder": "controle mental", "acao": "encanto", "testes": { "mental": 1, "social": 1 } }
```

- `acao`: a habilidade que a pessoa ganha em combate (inimiga ou do séquito).
- `testes`: bônus que a tag dá em testes.
- A Defense da mesma sigla protege contra as habilidades que têm aquela `tag`. Quem tem a tag também resiste a ela (uma bruxa da mente não cai fácil no encanto de outra).

| Sigla | Tag | Poder | Habilidade |
|---|---|---|---|
| st | Body | venenos e doenças | Veneno |
| hr | Wild | força bruta | Fúria selvagem |
| hz | Environmental | elementos | Fúria elemental |
| mt | Creature | bichos e criaturas | Chamado das feras |
| cl | Stress | calma | Sangue-frio |
| ml | Addiction | vícios | Tentação |
| ps | Mind | controle mental | Encanto |
| bj | Possession | possessão | Possessão |
| dr | Drain | dreno | Drenar |
| id | Fatality | morte instantânea | Golpe fatal |
| pl | Polymorph | transformação | Transformação |
| ur | Wyldscape | distorção | Distorção |
| cr | Corruption | corrupção | Corrupção |
| sc | Information | análise | Análise |
| di | Trace | vidência | Vidência |
| fm | Destiny | destino | Mau agouro |
| tm | Paradox | tempo | Parar o tempo |
| dg | Dragon | dragão | Sopro de dragão |
| lu, mc, th | Lunarian, Machina, Theos | arquétipos de heritage | Glamour, Autorreparo, Besta sagrada |

As tags de uma pessoa podem ser mudadas no Builder (Pessoas e tags); o jogo lê essas mudanças da build.

---

## Ações (`acoes.json`)

```json
"drenar": {
  "nome": "Drenar",
  "descricao": "Tira vida do alvo e recupera metade do dano.",
  "alvo": "inimigo",
  "recarga": 2,
  "dano": 1.0,
  "dreno": 0.5,
  "tag": "dr"
}
```

| Campo | O que faz |
|---|---|
| `alvo` | `inimigo`, `inimigos` (todos), `aliado`, `aliados`, `proprio`. |
| `recarga` | Depois de usar, a ação fica indisponível nas N vezes seguintes de quem usou. |
| `dano` | Múltiplo do dano de um ataque normal. Em área (`inimigos`), não erra. |
| `estado` | `{ "id": …, "turnos": N }`: `veneno`, `atordoado`, `enfraquecido`, `vulneravel`, `azar`, `confuso` (ruins) ou `esquiva`, `concentrado` (bons, para `proprio` e aliados). |
| `dreno` | Fração do dano que volta como cura para quem usou. |
| `fatal` | Chance de derrubar de uma vez um alvo abaixo da metade da vida. |
| `cura` | Fração da vida máxima curada (aliados). |
| `limpar` | `true`: tira os estados ruins (aliados). |
| `tag` | A Defense que protege. Resistência: estado pela metade, dreno e chance fatal pela metade. Imunidade: nada disso pega, e o dano direto cai à metade. |

### Estados

| Estado | Efeito |
|---|---|
| Envenenado | Perde 8% da vida no começo de cada vez. |
| Atordoado | Perde a vez. |
| Enfraquecido | −30% de ataque. |
| Vulnerável | −30% de defesa. |
| Azarado | −30% de acerto. |
| Confuso | Ataca um aliado na própria vez. |
| Esquivo | −30% de acerto de quem o ataca. |
| Concentrado | O próximo ataque não erra e causa 50% a mais. |
