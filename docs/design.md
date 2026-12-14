# Design do Waifu Catalog RPG

Este documento é a referência do projeto: o que o jogo é, como a build vira mecânica e como o conteúdo cresce sem o código virar um caos. Antes de mudar uma regra, leia a seção dela aqui; depois de mudar, atualize esta página no mesmo commit.

---

## A ideia

Um RPG de texto, jogado no navegador, em que **a build do Waifu Catalog é o personagem**. A pessoa cola o texto exportado pelo [Waifu Catalog Builder](https://github.com/MrMarkinBoladao/WaifuCatalogBuilder) e joga com aquele contractor, aquele séquito, naquele mundo: explora, enfrenta situações, luta, captura, cumpre missões da Company e compra perks novos. Tudo o que acontece volta para a build: no fim, o jogo exporta o texto atualizado para abrir de novo no Builder.

## Princípios

1. **Sem LLM.** Nada no jogo depende de um modelo de linguagem para funcionar. Toda situação, todo texto e toda regra estão nos arquivos do repositório.
2. **A build é a fonte da verdade.** O jogo guarda a build no mesmo formato do Builder (o `estado` do motor dele). Créditos, séquito, compras, missões e mundos visitados são linhas da build, e não números paralelos.
3. **O motor do Builder faz a economia.** Preço de opção, requisito, desconto, valor de captura e de venda, empréstimo e saldo saem do `motor.js` do Builder, copiado em `vendor/builder/`. O jogo nunca recalcula preço por conta própria.
4. **Situação vira dado.** O código é o motor; o conteúdo (situações, missões, inimigos, efeitos das opções) mora em `dados/`, em JSON, e é conferido pelo validador. Escrever situação nova nunca exige mexer em `fonte/`.
5. **Personalização por condição.** Duas builds veem jogos diferentes porque cada situação e cada escolha diz em que build ela aparece: opção comprada, companion presente, obra do mundo, DR, tag, flag da história.
6. **Tudo testado.** O motor tem testes; o conteúdo tem o validador; o simulador joga partidas inteiras sozinho para achar becos sem saída.
7. **Uma página só, offline.** Como o Builder: um `index.html` sem servidor, sem conta e sem dependências.

## Tom do conteúdo

- O jogo não tem cenas sexuais nem romance explícito. Vínculo de captura aparece como afinidade, confiança e lealdade.
- Os bancos de personagens não trazem idade. Por isso nenhuma situação genérica (que sorteia alguém do banco) pode supor romance, e situação escrita para um personagem específico segue o que a obra estabelece.
- Violência no nível de um shonen: derrota é desmaio ou fuga, e morte de companion é um evento raro, avisado e ligado às cláusulas de Intensity.

---

## O ciclo do jogo

```
Colar a build → Ler e conferir (motor do Builder) → Montar o séquito
      ↓
 ┌─ Base: lugar atual, dia e período, capítulo da história ───────────┐
 │  Seguir a história → o capítulo da campanha, no lugar dele         │
 │  Explorar o lugar → sorteia uma situação que faz sentido ali, agora│
 │  Ir a outro lugar do mapa                                          │
 │  Dormir até amanhã → cura tudo                                     │
 │  Missões da Company · Séquito · Loja · Diário                      │
 │  Viajar → quando a build ou uma missão abre um mundo novo          │
 │  Exportar → texto wcb/1 atualizado para o Builder                  │
 └────────────────────────────────────────────────────────────────────┘
```

## Coerência: lugar, tempo e história

O jogo só é bom se o que acontece faz sentido onde e quando acontece. Quatro peças cuidam disso:

1. **Mapa.** Cada mundo tem lugares ([`mundos.md`](mundos.md)), cada um com tags que dizem o que existe ali (mercado, polícia, máquinas, ermo, sobrenatural). Toda situação diz onde pode acontecer; a feira só acontece onde há mercado, a patrulha só onde há polícia, a emboscada nunca num lugar seguro. Mundos sem mapa usam o genérico (cidade, estrada, ermos).
2. **Tempo.** O dia tem manhã, tarde e noite. Explorar, seguir a história e ir a outro lugar gastam um período; depois da noite vem um dia novo (com o descanso natural). Situações e capítulos podem exigir um período (a dona da Mansão Scarlet só recebe à noite).
3. **Campanha.** Cada mundo com mapa tem uma linha da história em capítulos, seguindo os arcos da obra; um mundo pode ter vários arcos, um depois do outro, com dias de folga entre eles. A base mostra o capítulo, o objetivo e onde ele acontece. Entre os capítulos, o grupo vive o mundo pelo mapa. Parágrafos condicionais fazem o mundo lembrar o que aconteceu, lugares e eventos podem só existir depois de um ponto da história (Hakugyokurou, o hanami). Se a pessoa de um capítulo já está na build, comprada no começo ou capturada antes da hora, o capítulo se resolve por outro caminho, em vez de travar.
4. **Quem aparece.** O mapa separa pessoas de criaturas e define grupos (huntsmen, vilões, shinobi da Folha); cenas que supõem um papel pedem o grupo. Rotinas dizem onde cada um costuma estar a cada hora: Reimu não aparece no lago de manhã, porque está no santuário. Companions sabem se estão em casa; quem está num corpo possuído só é reconhecido no mundo daquele corpo. Flags são de cada mundo.

O validador cobra essas regras (situação sem `lugar`, lugar ou grupo que não existe, `{companion.obra}` sem dizer se ela está em casa, cena de Possess sem `corpoDaObra`, capítulo que nunca fecha) e mostra quantas situações podem acontecer em cada lugar.

## Ler a build

- Entra o **texto completo `wcb/1`** do Builder, o **texto curto** de "Copiar build" (lido por `fonte/build-curta.js`, porque o importador do Builder não lê esse formato), o **código `WCB1.`** (o mesmo que o Builder usa para levar a build a outro aparelho) ou uma build do **Waifu Catalog Interactive**, que o importador do Builder converte. Em todos os casos o motor do Builder recalcula tudo; número do texto que não bate vira aviso.
- A leitura usa `importarEConferir` do Builder. Avisos `[ERRO]` aparecem na tela de início, mas não impedem o jogo.
- Ao começar, o jogo marca `chargenEncerrado`: o que vier depois é vida de contractor, como no Caderno do Builder.
- O mundo atual é o último de `mundosVisitados`, ou o mundo inicial.

## O séquito

- Membros: o contractor e cada companion, follower ou familiar com estado `no séquito`.
- **Tier do contractor:** o da origem quando ela traz um (`Possess [Nome, tier 6]`), senão `tierContractor` do Resumo, senão **2** (uma pessoa comum com uma habilidade útil). Efeitos de opção podem subir esse piso (Shroud of Power põe o contractor em tier 5).
- Tier imaginário (X, Y, Z) conta como 11, 12 e 13 nos atributos.
- Até **4 membros ativos** lutam; o contractor está sempre entre eles.

### Atributos

Todos crescem 1,5× por tier (`p = 1,5^(tier−1)`), porque a distância entre tiers no Catalog é enorme: um tier acima é cerca de três vezes mais forte numa luta, dois tiers acima quase sempre vencem.

| Atributo | Fórmula base | Para quê |
|---|---|---|
| Vida (PV) | 30 × p | aguentar dano |
| Ataque | 8 × p | dano causado |
| Defesa | 4 × p | dano recebido |
| Velocidade | 10 + 2 × tier | ordem dos turnos, fuga |
| Vontade | 10 + 3 × tier | resistir a captura e a efeitos mentais |

- **Variação pessoal:** cada personagem tem ±15% em ataque, defesa e velocidade, decidido pelo nome (sempre o mesmo para a mesma pessoa).
- **Nível:** treino (o passo 2 do tier efetivo). Cada membro ganha experiência em lutas e testes; cada nível dá +5% em todos os atributos, até o nível 10.
- **Dano:** `ataque × ataque / (ataque + defesa) × sorte(0,85 a 1,15)`. Defender reduz o dano à metade até a próxima vez.

## Como as opções viram mecânica

O arquivo [`dados/efeitos/opcoes.json`](../dados/efeitos/opcoes.json) liga o id de uma opção do Builder a efeitos de jogo. Opção sem entrada nesse arquivo continua valendo para as **condições** das situações (é por elas que um perk narrativo ganha peso), mas não muda números. A tela do séquito mostra, para cada opção, o que ela faz no jogo ou "sem efeito de jogo ainda".

Tipos de efeito (detalhes em [`efeitos.md`](efeitos.md)):

| Tipo | Exemplo |
|---|---|
| `atributo` | Martial Talent: +15% de ataque no contractor |
| `teste` | Communication Talent: +2 nos testes sociais |
| `tierMinimo` | Shroud of Power: contractor em tier 5 |
| `captura` | uma Binding: captura em combate, com bônus de chance |
| `afinidade` | um Lure: +N de afinidade a cada conversa |
| `acao` | uma raiz de Heritage: libera uma ação de combate |
| `exploracao` | Exploration Talent, Mapper, Heart's Compass: mudam o sorteio |
| `viagem` | Exit Stage Left e companhia: abrem mundos novos |
| `cura` | Body Tune-Up: cura completa uma vez por membro |

- **Alcance:** Talents valem para o contractor (com Talent Sharing do mesmo Talent, para todo o séquito). Defenses valem para todo o séquito, como no documento.
- **Defenses:** uma compra é resistência (o efeito hostil vale pela metade), duas são imunidade (não vale).

### Tags de personagem viram poderes

Os bancos trazem, para muitos personagens, as tags de Defense do Interactive (as mesmas que decidem o Defense Rebate): Body, Mind, Polymorph, Drain e as outras. O jogo usa essas tags como **o tipo de poder** da pessoa: quem tem a tag Mind sabe controlar mentes, quem tem Body usa venenos e doenças, e assim por diante. Cada tag dá uma habilidade de combate ([`dados/efeitos/tags.json`](../dados/efeitos/tags.json)).

A consequência é a que o Catalog promete: **a Defense certa anula o poder certo**. Um séquito com Mind Defense x2 não cai no encanto de uma inimiga com a tag Mind.

## Situações

A unidade de conteúdo. Uma situação tem texto, escolhas e efeitos, e diz onde e quando pode aparecer. O formato completo, com exemplos, está em [`situacoes.md`](situacoes.md).

- **Onde:** qualquer mundo, só mundos de certas obras, ou só um mundo e condição.
- **Quando:** condições sobre a build e sobre a partida (ver abaixo).
- **Alvo:** a situação pode sortear um personagem do banco (da obra do mundo atual, num intervalo de tier) e usá-lo no texto, em combate e para captura.
- **Escolhas:** cada uma pode ter condição própria (só aparece para quem tem tal perk), um **teste** (com a chance mostrada antes de escolher) e efeitos de sucesso e de falha.
- **Efeitos:** créditos, combate, cura, dano, flags, afinidade, captura, experiência, missão, encadear outra situação.
- **Sorteio:** entre as situações elegíveis, por peso. As específicas da build (que exigem opção, companion ou obra) recebem peso extra por padrão, para a build aparecer no jogo.

### Condições

As mesmas condições servem para situações, escolhas e missões. Exemplos: `tem` (opção comprada), `quantidade` (x2 de uma Defense), `origem`, `obra`, `mundo`, `dr`, `intensity`, `companion` (por nome, obra, tier ou tag), `tag` (alguém do séquito tem a tag), `flag`, `dia`, `creditos`, `afinidade`, combinadas com `todas`, `alguma` e `nao`. Lista completa em [`situacoes.md`](situacoes.md#condições).

### Testes

- Tipos: `fisico`, `combate`, `social`, `furtivo`, `tecnico`, `mental`, `mistico`, `exploracao`, `administrativo`.
- Valor: base + bônus. Nos tipos físicos e de poder (`fisico`, `combate`, `mistico`, `exploracao`), a base é o tier do melhor membro ativo; nos outros, a base é 3 (uma pessoa competente) e quem decide é o bônus.
- Bônus vêm de Talents, de outras opções e de tags.
- Chance: `50% + 15% × (valor − dificuldade)`, entre 5% e 95%. A tela mostra a chance e quem vai tentar antes de a pessoa escolher.

## Exploração

- **Lugares escondidos.** Sete mapas têm um lugar fora do mapa (o Jardim do Sol, a Ilha Galuna, o Vale do Fim, a Masmorra de Keele, o Monte Paozu, o santuário no alto da colina em Kuoh e Forever Fall). Uma trilha em lugar ermo (teste de exploração) ou um rumor de taverna (teste social, ou pagar uma rodada) revela o lugar; daí em diante ele entra no mapa, no "Ir para" e na enciclopédia.
- **Achados** (`geral/exploracao`): uma caixa enterrada em ruínas, ervas raras na floresta, um brilho no fundo da água, uma bolsa perdida na cidade (devolver ou ficar, e o séquito repara). Rendem créditos ou cura; falhar machuca.
- **Persuasão.** Testes sociais contra alguém podem ter abordagem (charme, lógica, pressão, troca), que pesa conforme os traços da pessoa ([`situacoes.md`](situacoes.md#persuasão)). A cena "Convencer {alvo}" usa as quatro.

## Combate

- Por turnos, em ordem de velocidade. Na vez de um membro do séquito, a pessoa escolhe a ação; o botão **Automático** resolve o resto da luta com a IA simples.
- Ações: **Atacar**, **Defender**, **Habilidade** (das tags e das opções, com recarga), **Capturar** (só o contractor, se a build tem um meio) e **Fugir** (velocidade contra velocidade).
- Inimigos usam a habilidade da tag quando ela está pronta, e atacam o mais fraco ou alguém ao acaso.
- Fim: vitória (experiência, e quem estava inconsciente volta com 1 PV), fuga ou derrota.
- **Derrota:** o séquito acorda na base com 1 PV, o dia passa e a situação conta como falha. Com uma cláusula de Intensity de morte permanente, a regra muda; isso fica para quando as cláusulas forem mapeadas.

### Combate em equipe

Código em `fonte/equipe.js`. Vale em toda luta, para quem está lutando.

- **Formação** (Séquito → Formação e equipe): *Equilibrada* (padrão), *Ofensiva* (+15% de ataque, -15% de defesa), *Defensiva* (o contrário) e *Escolta* (+40% de defesa para o contractor, -10% de defesa para o resto).
- **Sinergia.** Duas companions que lutam juntas com laço de amizade 60+ são uma dupla afinada: +10% de ataque para cada. Rivais de verdade (rivalidade 60+) se empurram: +5%. No máximo +20% por pessoa.
- **Ataque conjunto.** Com laço de amizade 40+, uma companion pode atacar junto com a outra (ação nas habilidades), uma vez por luta para cada dupla: cada uma bate com 125% e sem errar. O automático usa o ataque conjunto quando pode, no inimigo com mais vida.
- A tela da luta mostra a formação e as sinergias ativas. Os números são escolha do RPG.

## Captura

O documento dá três meios: uma Binding, alguns Other Controls, ou uma confissão sincera do alvo. O jogo tem os três caminhos:

1. **Em combate**, com Binding ou Other Control que capture: o contractor usa *Capturar* num alvo nomeado. Chance: `bônus do meio + 60% × (1 − PV atual / PV máximo) − 5% × (tier do alvo − tier do contractor) − vontade do alvo / 4`, entre 0% e 95%. A chance aparece no botão.
2. **Por afinidade:** conversar, ajudar e impressionar sobem a afinidade com um personagem (0 a 100). Em 100, ele faz a confissão sincera e entra no séquito. Lures e Talents sociais aceleram.
3. **Por situação:** uma situação pode capturar direto (`capturar`), quando o texto justifica.

Quem é capturado entra na build como companion com `entrada captura`, e **o motor do Builder paga o valor de captura** pela Intensity da build. Vender é marcar o estado `vendida`, e o motor paga a venda. Personagens genéricos (sem nome no banco) só são capturáveis quando o inimigo é marcado `figurante` (gente comum: bandido, capanga, soldado, guarda, cultista...). Figurante entra com o papel `figurante`, um nome próprio (o genérico e um número) e a obra do mundo; o motor paga 5% do preço do tier na captura e nada na venda (Capturing Extras).

## Missões da Company

Regras em `servicos-e-missoes.md#missões`; código em `fonte/missoes.js`.

- O app mostra até nove ofertas, sorteadas dos modelos em [`dados/missoes/`](../dados/missoes/) (com as mesmas condições das situações). Aceitam-se até três ao mesmo tempo (a obrigatória da dívida não conta). A lista muda sozinha a cada 3 dias, e com uma vaga livre pode ser renovada até três vezes por dia.
- Objetivos contam eventos da partida no mundo da missão: vencer lutas, capturar alguém, passar em testes, explorar, ver uma situação, marcar uma flag, treinar, fechar um capítulo da história.
- Escopo e recompensa seguem o documento: **quick** até 100 créditos, **standard** até 500, **grand** sem teto e uma por vez. A recompensa cresce com o DR.
- **Condições.** Toda missão tem prazo (Time Limit, hard). O modelo pode fixar outras, e 35% das ofertas ganham uma sorteada, que soma 20% à recompensa, só se a missão continuar possível: *Leave no trace* (captura no mundo da missão derruba a missão), *If you want it done right, do it yourself* (o contractor luta sozinho), *No personal involvement* (o séquito luta sem ele), *Nerf* (todo o séquito em tier 4 no mundo da missão; só em DR até 6) e *Forage* (só lutam o contractor e quem é daquele mundo). Inside Context e Surprise ficam para depois.
- **Recompensa em item.** O modelo pode oferecer uma opção do catálogo ou uma pessoa do banco; standard e grand sem item têm 40% de chance de trazer alguém do mundo da missão. Concluída a missão, o item entra de graça (o Builder já sabe: `itens` na linha da missão), e em Missões dá para trocá-lo por 80% do preço em créditos.
- **Categorias.** Há modelos para as oito: Interventions, Diversions (fechar um capítulo da história, só onde ela está em aberto), Retrievals (buscar uma pessoa), Incursions, Mantling (lutar sozinho e ser reconhecido; o pedaço do manto vem como item), Challenge Runs, Contractor Requests (treinar com outro contractor, sem capturas) e Other.
- Concluída, a missão vira uma linha de `Mission Rewards` na build, e o motor do Builder soma o ganho. Missão standard ou grand concluída abre um mundo novo, como no documento.

## Viagem

- Sem perk de viagem, troca-se de mundo concluindo uma missão standard ou grand, ou enchendo a barra do mundo de partida (Delayed Exploration, abaixo).
- **Exit Stage Left:** uma barra de progresso por mundo, que enche com a exploração; cheia, abre um portal para um mundo sorteado com DR a até 1 ponto do atual.
- **Pursued by a Bear:** o portal oferece sete mundos para escolher. **We Will Meet Again:** permite voltar a mundos já visitados.
- O mundo novo entra em `mundosVisitados` da build (e o limite de empréstimo sobe, pelo motor do Builder).

## O contrato

As cláusulas de Intensity e os serviços da Company (`fonte/contrato.js`; regras em `servicos-e-missoes.md` e `negociacoes-intensity.md` da referência). O Builder já conta o preço, o budget, o pagamento de captura e venda e as exclusões; o RPG aplica o resto. Tudo o que mexe em crédito vira linha da build: empréstimo e pagamento em `emprestimos`, juros, castigo, devolução e recompra em `ajustes` (prefixo `RPG: `).

**Empréstimo.** Pega-se e paga-se na Loja (Serviços da Company → Empréstimo), até o limite que o Builder calcula (o da Intensity, mais 100 por mundo novo, até 5.000). Juros de 12,5% (20% com Cash Still Rules), cobrados nos dias 31, 61, 91…, com aviso 7 dias antes, arredondados para cima. O mês sai sem juros se os juros forem menos da metade do que se pagou do principal desde a última cobrança, menos com Interest Enforced. Sem crédito, os juros entram no empréstimo; passando do limite, o excesso vira dívida.

**Dívida** (saldo abaixo de zero). A Company não vende nada, desliga Bindings, Lures e Other Controls (sem captura por binding, sem bônus de Lure) e manda a missão obrigatória *Cobrança da Company* (standard, 10 dias), que não se abandona. Se falhar, cobra mais 10% da dívida (no mínimo 10 créditos): o documento fala em "castigo extra" sem dar o valor. Enquanto a dívida durar, vem outra cobrança.

**Devolução.** Bindings, Lures, Other Controls, Sanctuaries & Strongholds, Talents, Defenses e Other Perks voltam por 80% do que o Builder diz que foi pago (arredondado para baixo); a opção sai da build, e o que fica retido entra em `ajustes`. Origem, Heritage e Intensity não se devolvem. Se tirar a compra quebra um requisito (a raiz de uma binding com expansões), o Builder acusa e a devolução não acontece. Pessoa comprada se devolve pelo Séquito: preço cheio até 14 dias depois da compra (o chargen conta como dia 1), 80% depois. Captura não se devolve; vende-se.

**Recompra de Intensity.** Depois de 180 dias, cada ponto custa 500, mais 500 por ponto já recomprado. A opção fica na build (os valores de captura e venda não mudam), e a cláusula deixa de valer no jogo. Só se recompram aqui as cláusulas que o RPG aplica; as que só mudam o que se pode comprar continuam com o Builder.

**Cláusulas no jogo:**

- *Delivery Speed.* Com Neither Rain, nor Sleet, nor Snow, a compra feita na partida chega no dia seguinte; com Snail Mail, em 7 dias. Até lá, a opção não tem efeito e a pessoa não está no séquito (mas já está na build, paga).
- *Yeet.* Com Snail Mail (o RPG ainda não tem Dominion) ou Submissive and Yeetable, toda pessoa comprada vem por Yeet; sem essas cláusulas, o Yeet é opcional na compra. A linha leva o perk de compra `yeet` (o Builder dá o desconto de 40%), e a pessoa aparece num lugar sorteado do mundo, a partir do dia seguinte. Ir até lá a traz para o séquito.
- *New Worlds.* Delayed Exploration (o padrão): no mundo de partida, a barra de progresso enche mesmo sem Exit Stage Left. Limited Exploration: a barra vale em todo mundo. Open Exploration com Exit Stage Left: o portal abre quando quiser.
- *General Binding Rules.* Only Followers e as mais restritas: captura e compra entram como follower. No Bindings: nenhuma Binding captura. A parte de lealdade de No Loyalty entra com as relações (etapa 7).
- *Defenses.* Resistance Only: Defense em dobro só resiste. No Defenses: nenhuma Defense vale.
- *Interesting Times.* O mundo novo oferecido pelo portal vem com o maior DR que o séquito já visitou.
- *Cash Still Rules.* No começo da partida, o que se gastou do budget inicial vira empréstimo (a sobra fica como crédito comum: o crédito não guarda de onde veio).
- *Dialogue Randomizer.* Teste social de quem não é da obra do mundo sofre −2, até a barra de progresso daquele mundo encher uma vez.

## Variância e ressonância

Regras em `negociacoes-intensity.md#world-variance` e `#dimensional-resonance`; código em `fonte/variancia.js`.

**World Variance.** Na primeira vez que o grupo chega a um mundo (e no mundo de partida), o jogo sorteia as diferenças dele em relação ao cânone, com uma sorte própria daquele mundo naquela partida: a mesma partida sempre gera as mesmas diferenças. Pinpoint Lock: nenhuma. Close Enough (o padrão): uma, pequena, que não mexe na força do mundo. Wild Shot: duas, e pode entrar *versões locais* de gente de outras obras. Spray and Pray: três e mais fortes. Tipos: reputação inicial com uma facção (±15; ±30), preço dos serviços pagos com salário (×1,25 ou ×0,8; ×1,5 ou ×0,6), inimigos comuns (±10%; +25%) e residentes de outras obras (3; 6), que só aparecem em encontros que aceitam qualquer pessoa do mundo, nunca em cena que pede obra, nome, grupo ou sub. A tela do jogo mostra as diferenças em "Como este mundo difere do cânone", e a cena avisa quando alguém é versão local.

**Dimensional Resonance.** So Far Away (o padrão) não muda nada. Closer Than They Appear: todo portal também oferece voltar a qualquer mundo visitado. Brave New Worlds: além disso, explorar um lugar remoto (sem a tag `seguro`) tem 4% de chance de abrir sozinho um portal para um mundo visitado, e 30% desses trazem uma invasão (`geral/ressonancia/invasao-dimensional`). Not in Kansas Anymore: além disso, 3% de chance de achar a passagem para um mundo novo. Os números são escolha do RPG.

## Shipwright e Rides

Regras em `sanctuaries-e-strongholds.md#shipwright`; código em `fonte/rides.js`, modelos em `dados/rides.json` (genéricos: terra, ar, água e espaço, Grade 0 a 5; o molde icônico de cada subject fica para quando o banco tiver veículos).

**Pedir.** Com Shipwright Access, o Séquito mostra a Garagem: escolhe-se um modelo e pede-se. Uma Ride por vez (a nova substitui a antiga quando chega), 12 horas (2 períodos) entre pedidos. Grade 3 para baixo chega em 12 horas; High-Level Access libera Grade 4 (30 dias) e 5 (180 dias). Personal Shipwright constrói na hora o tipo das suas instalações (Garage terra, Hangar ar, Drydock água, Spaceport espaço) até Grade 3; com Orbital Forge, Grade 4 em 2 dias e 5 em 9. Ring Forge faz tudo na hora. Na partida nova, a primeira Ride (até Grade 3, ou 4 com High-Level Access) chega na hora, e One-Time Access traz uma moto.

**No jogo.** Com uma Ride de Grade 1 para cima, ir de um lugar a outro do mapa não gasta período (barco, só entre lugares com a tag `agua`; nada anda em lugar `subterraneo`). Fugir fica 4% mais fácil por grade (o dobro com a tripulação do Roger Roger). De Grade 2 para cima, +1 nos testes de exploração. Os números são escolha do RPG.

## PvP e Eye Orbs

Regras em `servicos-e-missoes.md#eye-orbs`; código em `fonte/pvp.js`, codinomes e textos em `dados/pvp.json`. O jogo é offline, então os outros contractors são gerados: um codinome e um séquito de 2 a 4 pessoas do banco, de obras ao acaso, cujo valor (soma do preço de tier, o "PvP Asset Value") fica dentro de 25% do valor de quem luta no grupo. As ações ficam em Mais.

- **Green Eye Orb:** ir ao clube, uma vez por dia (gasta um período). Até três do grupo vão junto (amizade +4, confiança +2), e o grupo conhece um contractor (até 10 guardados).
- **Blue Eye Orb:** duelo amistoso com um contractor conhecido. Rende experiência; ninguém morre.
- **Red Eye Orb:** invadir o mundo de outro contractor, uma vez a cada 7 dias. Luta de verdade (risco de morte comum). Vencer rende 15% do valor do séquito invadido em créditos. Nos 7 dias seguintes, 25% por dia de contra-invasão, que aparece na próxima exploração; perder custa 5% do valor do invasor.
- **White Eye Orb:** a cada dia, 15% de chance de um chamado de ajuda, que some no dia seguinte. Atender é uma luta de verdade e paga 10% do valor do invasor. Com 20 chamados e 90% de vitórias, o séquito vira Gold e não pode mais recusar.

Não se captura gente do séquito de outro contractor, e as trocas e as partidas combinadas ficam de fora. Os números são escolha do RPG.

**Contractor Encounters** (cláusula `encontros` do contrato; sem escolha, vale So You’re Telling Me):

- **Is There Anybody Out There?** (`protegido`): ninguém cai por acaso nos mundos do grupo.
- **So You’re Telling Me There’s A Chance!** (`chance`): cada exploração fora de lugar seguro tem 2% de chance de cruzar com outro contractor de poder parecido. Ele não chega hostil: conversa e vira contato (o mesmo dos Eye Orbs).
- **Nah, I’d Win.** (`nah`): metade desses encontros é hostil, uma luta de verdade (risco de morte comum; perder custa 5% do valor do rival). E o mundo do grupo é sempre alvo de PvP: 2% por dia de uma invasão sem aviso de Red Eye Orb, que aparece na próxima exploração, como a contra-invasão.

## Morte e garantia

Regras em `regras-adicionais.md#rip`, `negociacoes-intensity.md#death`, `outros-perks.md#warranty-plan` e `defenses.md#fatality-defense`; código em `fonte/morte.js`.

**Risco de morte na luta** (`chanceDeMorteNaLuta`). Toda luta de verdade (emboscada, monstro, vilão) pode matar: se o grupo perder, cada um que caiu morre com 20% de chance. As marcadas no dado com `letal: true` (o demônio renegado de Kuoh, o general do Rei Demônio em Axel, o ninja renegado da Folha) sobem para 35%. Não matam: luta amistosa (treino, duelo, torneio), luta com `letal: false` (duelos de spell cards em Gensokyo, briga de guilda, polícia que prende) e luta sem fuga (o jogo nunca mata sem deixar fugir). A tag Fatality sozinha não muda nada; imunidade a Fatality (a Defense comprada duas vezes) tira o risco. A tela avisa no começo da luta. Os números são escolha do RPG; o documento não fala de combate. Quem não morre fica com 1 PV, e a derrota custa um dia.

**Ordem de quem salva.** Para cada um que morre: alguém do séquito que ressuscita (`dados/ressurreicao.json`) e não morreu junto traz de volta na hora; senão, Fatality Defense; senão, a garantia (Warranty Plan, encurtada por Express Delivery). O contractor sem nada disso entra em R.I.P., e no fim do prazo o contrato acaba: é o fim de jogo.

**Companion que morre.** A linha da build vira `morta` e ela sai do séquito. Com Warranty Plan, renasce num corpo novo em 90 dias (Express Delivery: 3 dias), com todas as memórias; a linha volta a `no séquito`. O RPG não sabe quem é amazona, então só Brick and Mortar reduz o prazo (1 dia por subject do séquito, até 60, e cada vez menos depois de 30). Disabled Warranty desliga a garantia. À la carte e Expiring Warranty ainda valem como a garantia padrão, porque o Builder não vende a garantia por pessoa.

**Fatality Defense.** Quem morreria fica como espírito sem corpo e se força de volta à vida depois de 7 dias (o documento diz "depois de um tempo"). Vale para o contractor também: ele não entra em R.I.P., e o séquito espera os 7 dias.

**R.I.P.** Se o contractor morre, o séquito tem 72 horas (9 períodos; Hustle, 24 horas ou 3 períodos; Peril, 1 hora: nenhum período) para trazê-lo de volta. Explorar e seguir a história param; o séquito usa o Smart Device (loja e empréstimo), anda pelo mapa e espera. O app mostra quem, no banco, ressuscita (`dados/ressurreicao.json`, com Aqua, Rias Gremory, Chiyo e Mercy); comprar uma delas, e ela chegar ao séquito no prazo, traz o contractor de volta com 1 PV. Ter alguém da lista no séquito é ressurreição automática: o R.I.P. nem começa. Acabou o prazo, o contrato se encerra: a partida fica só para ler o diário e exportar a build. Com Hardcore, não há R.I.P.

## Bindings

Cada árvore prende do seu jeito (bindings/*.md da referência; código em `fonte/vinculos.js`). A confissão de amor (afinidade 100) captura com qualquer binding, ou sem nenhuma.

- **Seal of Approval e Mystic Tattoo** (`selo`): o pincel marca o alvo cedido na luta, e a captura se completa 72 horas (9 períodos) depois. Enquanto isso, a pessoa não aparece como alvo novo. Mystic Tattoo dá uma tatuagem por membro, +10% num atributo; Slave to Art, Elemental Inkarnation e The World Your Ink dão mais uma cada e sobem o efeito para 15%, 20% e 25% (o tier do encantamento).
- **Shroud of Power** (`manto`): prende na hora. Quem o Shroud prendeu sobe de tier no passo 4: azul vai a 4, cobre sobe 1. O contractor fica no mínimo em tier 5. Elemental Shroud dá Fúria elemental; Three-Piece Suit, +10% de defesa nas companions.
- **Tempest Jewelry** (`joia`): uma joia por dia, até 5 guardadas (mais uma por companion que já usa). Na luta, a joia se fecha no alvo vencido, e a captura se completa em 3 dias (o alvo perdeu a vontade de resistir; uma semana seria o normal). Sem joia, a Tempest não prende. Additional Stock e Luxury Goods dão mais joias; Designer Set, +15% de defesa nas companions.
- **Tormentor's Toolbox**: não prende na luta. Em Conhecidos, quem vive no mundo atual pode ser vigiado (teste furtivo contra o tier; dá registros de chantagem) e chantageado (teste social com +1 por registro; se ceder, os registros se gastam e a pessoa entra em Compliance). Na quinta Compliance, a captura acontece. All Seeing Eye rende mais um registro; Hypno App dá +2 na chantagem.
- **Tantric Arts**: não prende na luta. Preparar o ritual (um período) rende 2 de Ressonância (Magic Focus, +1), até 12. A Arte da amarração captura um conhecido deste mundo (a ligação arcana) e gasta 3, 5, 7, 9 ou 11, pela estrela do alvo.
- **Uma binding por vez.** Comprar outra raiz devolve a árvore antiga (expansões a 80%), e os efeitos dela somem; a loja mostra a troca antes.
- **Demoted e treino.** Com Demoted, quem é capturado acima de tier 4 entra em tier 4 e volta um tier a cada 2 níveis (3 com No Skill Framework). *Treinar* gasta um período e dá experiência a quem luta (5 + DR; o dobro em lugar de treino, academia ou guilda).

## Lures

Cada Lure tem o seu gatilho (lures-e-outros-controles.md; código em `fonte/lures.js` e `dados/efeitos/opcoes.json`). Não há mais bônus genérico para a categoria.

- **Convívio:** Faerie Feast (cozinhar, +10), Bad Medicine (cuidar, +8) e Don't Stand So Close to Me (ensinar, +8, e o contractor ganha 5 de experiência) viram ações em Conhecidos, com quem vive no mundo atual, uma de cada por dia, gastando um período. Master Chef e The Secret Ingredient somam +5 cada a cozinhar.
- **Primeiro encontro:** Love Spot (+10; Your Wings Are Beautiful, +5) dá afinidade a quem o grupo encontra pela primeira vez.
- **Testes sociais:** Alluring Whisper (+2; Siren's Song, +2) e Potpourri (+1; Smells Like Teen Spirit, +1).
- **Toda afinidade:** Sticky Fingers (+3), Open Secret (+2), Other People's Prize (+2).
- **Derrota:** Zenryoku Zenkai (+15) e Tsundere Service (+5) para quem perde para o grupo.
- **Fora do jogo:** as expansões sexuais (Brown Sugar, Under My Thumb, Dirty Minds, Private Affairs), as que dependem de idade ou aparência de idade (Arlo, Stacy's Dad Has Me Down Bad: o banco não traz idade, e o jogo não supõe) e Space Truckin' ficam só na build.

## A casa

O demiplane do contractor (sanctuaries-e-strongholds/demiplane.md e sanctuary.md; código em `fonte/casa.js`). Com Pocket Apartment, todo mundo ganha um lugar a mais, a casa, que se alcança com *Ir para* (gasta um período, como qualquer lugar: o portal abre perto de onde o grupo está). Em casa, só acontecem situações escritas para a casa (`lugar` com a tag `casa`); explorar ali é passar o tempo.

- **Sweet Home** vira dojo, e **Grand Manor** tem áreas de treino: treinar em casa vale o dobro. As oficinas do Grand Manor dão +1 nos testes técnicos.
- **Life's A Beach:** a noite em casa cura 20% a mais. **Sanctuary:** a noite em casa cura tudo.
- **Rainbow Bridge:** em casa, a *Sala de portais* abre para o mundo de partida e todo mundo já visitado, sem Exit Stage Left.
- **Melhorias** (`dados/casa.json`, compradas com créditos no card da casa): quartos individuais (cada noite em casa, amizade e confiança +1 com todo o séquito), cozinha equipada (+10% de cura e amizade +1), sala de convivência (laços de amizade do séquito +1) e área de lazer, que pede Sweet Home (+20% de cura e rivalidades -1). Valem na noite passada em casa e no "Dormir até amanhã" em casa.
- **Sanctuary e Laws** (0.35.0): toda luta não amistosa dentro de casa (em geral, uma contra-invasão que pega o grupo lá) é Infraction. O Sanctuary tira um tier de força de quem ataca. Cada Law soma a sua Consequence a quem cai na Jurisdiction, lida pelas tags de defesa do inimigo: Laws of Man (todos, -15% de ataque, a dor), of the Jungle (Creature e Wild, -30% em vida, ataque e defesa), of Science (Information e Machina, -25% em ataque e defesa), of Magic (Drain, Corruption, Theos, Wyldscape, Environmental, Destiny, -25% de ataque), of Cognition (Mind, Possession, Addiction, Stress, -25% em ataque e vontade), of Reality (todos, -10% em tudo, e treino em casa em dobro pelo tempo acelerado). Tax Laws cobram multa de quem invadiu e perdeu (5 créditos por DR). Rewards and Lobbying e Persistent Corruption ficam só na build: dar perks a terceiros e tornar mudanças permanentes não têm peça no jogo.
- Ficam para depois: os planetas.

## Other Perks

Código em `fonte/perks.js`; efeitos simples em `dados/efeitos/opcoes.json`.

- **Template Stacking I** (cada cópia): o contractor luta pelo menos como tier 4 e ganha +5% de ataque. **II:** pelo menos tier 5.
- **Power Swap:** no Séquito, cada membro (e o contractor) tem *Power Swap*: escolhe o tier do dono do poder novo; a compra vai para a build com o tier antigo e o novo, e o motor do Builder cobra a diferença (em quem já está no séquito, mais 20% do tier antigo; pode devolver crédito). O tier novo fica guardado no estado do membro.
- **Added Potential:** cada compra é uma habilidade local adormecida; 5 treinos a despertam (+5% de ataque no contractor por habilidade desperta).
- **Universal Calibration I e II:** cada um põe mais um mundo nas escolhas do portal e +2 de afinidade no primeiro encontro (os alvos mais no gosto dele).
- **Meta Shift:** uma vez por semana em cada mundo, *Sacrificar material* desfaz a diferença do cânone que mais atrapalha (preço alto, inimigos fortes, reputação negativa, que volta); sem nenhuma, os preços ficam 10% menores.
- **Blank Slate:** *Paralelo novo* abre o app com os mundos visitados; o escolhido volta intocado (história, flags, diferenças, lugares descobertos e reputação do zero, com diferenças novas sorteadas).
- **Target Tracker:** um quadro mostra onde estão agora os conhecidos do mundo que têm rotina no mapa.
- **Paper Trail:** +1 nos testes sociais e administrativos.
- **Bifurcation:** membros com forma alternativa (tags Dragon ou Polymorph) ganham *Duas formas* (meio golpe em todos os inimigos); uma pessoa por compra, dez compras valem para todas.
- **Help Desk Hotline:** *Ligar para o suporte*, de graça e sem gastar período: o atendente sugere saídas (o próximo passo da história, a dívida, quem está ferido, lugares escondidos que faltam).
- **Clientes da Company:** com alguém vendido, 2% por dia de cruzar com um cliente e o clone dela, com as tatuagens da Company.
- **IMG:** o saldo de IMG aparece no topo quando há algum. Na Loja, *Trocar IMG por créditos* lança a troca nos ajustes da build (1 IMG = 1.000 créditos, sem volta); o motor do Builder (1.1.0) confere o câmbio e o saldo.
- Fica só na build: Pattern Collection (o banco não tem veículos icônicos).

## Heritages

As 44 expansões das quatro árvores viraram efeitos com os tipos que já existem (`dados/efeitos/opcoes.json`): atributos e habilidades do contractor, bônus nas companions (os campeões da Lunarian, os vasos do Holy Symbol), captura (Dragon Thrall, pela mordida, na hora), viagem (Dragon Break e Hexennacht enchem a barra do portal em qualquer mundo; Need Faith, Will Travel volta a mundos visitados), descanso, missões e afinidade. Family Bonds, "Not" Blood-Related e Head of the Pantheon ficam só na build (são sexuais). Formas que se trocam no meio da luta (a forma de dragão, Mechashift, as formas Maiden/Mother/Crone) ficam para um refinamento do combate.

## Economia

O motor do Builder continua dono de todo preço e de todo saldo em créditos; o RPG só decide quanto as situações e as missões pagam, e o que mais há para gastar (`fonte/servicos.js`, `dados/servicos.json`).

**Medida.** `node ferramentas/economia.mjs [--dias 60] [--partidas 3]` joga cada build de exemplo com o simulador (que aceita missões que dá para cumprir, não sai do mundo no meio de uma e captura quem está fraco) e lê os blocos da build com o motor do Builder: quanto entrou por semana com missões, capturas e vendas, e situações. A régua é o preço oficial de uma pessoa do tier igual ao DR do mundo.

**Faixa combinada.** Por semana de jogo, um jogador que faz missões ganha de 1,5 a 6 vezes esse preço (num DR 5, de 30 a 120 créditos; num DR 7, de 150 a 600). O teste `economia: o ganho semanal fica na faixa combinada` segura a faixa. Para chegar nela, a recompensa das missões passou a acompanhar, pela raiz quadrada, o preço do tier do mundo contra o de DR 5 (de 0,5 a 3 vezes): mundo caro paga mais. As capturas quase não pagam com Intensity baixa, como manda a tabela oficial.

**Salário** (servicos-e-missoes.md#salário). 10.000 dólares no dia 1 e a cada 30 dias, mais o bônus das capturas do mês (preço de lista, 1 crédito = 100 dólares). É dinheiro do mundo, não crédito: paga os serviços do dia a dia.

**Serviços dos lugares**, uma vez por dia cada, conforme as tags do lugar:

| Serviço | Onde | Paga com | O que faz |
|---|---|---|---|
| Curandeiro | cidade, povoado, templo | salário | cura tudo (um período) |
| Refeição quente | taverna, mercado, povoado | salário | cura 25% |
| Presente | mercado, cidade | salário | +6 de afinidade com um conhecido deste mundo |
| Transporte | cidade, estrada, povoado, água | salário | a próxima ida a outro lugar no dia não gasta período |
| Informante | taverna, cidade, guilda | salário | +15 na barra do portal na próxima exploração (um período) |
| Aula com um mestre | treino, academia, guilda, templo | créditos | o triplo da experiência de um treino (um período) |
| Equipamento sob medida | mercado, tecnologia, cidade | créditos | +8% num atributo de um membro, até duas peças |

Os pagos em créditos viram linha de ajuste na build (`RPG: serviço: …`).

## Relações

O que cada companion sente pelo contractor, em dimensões de 0 a 100, e o laço entre duas companions (`fonte/relacoes.js`). A afinidade com quem ainda não é do séquito continua sendo a de antes (a da confissão).

- **Começo.** Toda binding dá lealdade e amizade (bindings/regras-gerais.md): lealdade 100, amizade 30, confiança 40, respeito 30. Com No Loyalty (ou No Bindings), a lealdade começa na afinidade que a pessoa tinha, e quem tem menos de 40 recusa lutar até confiar mais.
- **O que mexe.** Vitória: +2 de respeito, +1 de confiança e de lealdade para quem lutou, e +1 de amizade entre as companions que lutaram juntas. Treino: +2 de amizade e +1 de respeito. *Conversar* (uma vez por dia, no Séquito): +3 de amizade e +2 de confiança (e +3 de lealdade com No Loyalty). Uma semana na reserva: a pessoa sente falta, e amizade e confiança caem 1 por dia.
- **Venda.** Quem fica perde confiança (5, mais 1 a cada 10 de amizade com a vendida) e lealdade; amiga próxima (amizade 40+) fica sem falar com o contractor; rival quase não se abala.
- **Laços.** Duas companions da mesma obra começam com amizade 30; de obras diferentes, 10. A tela mostra os laços fortes.
- **Convívio** (`dados/situacoes/sequito/convivio.json`, campo `dupla`). Cenas entre duas companions, escolhidas pelo laço: conversa na fogueira (amizade 35+), briga sobre o caminho (amizade até 45), ciúme de atenção quando o contractor passa o dia com outra (as duas com amizade 45+ pelo contractor), uma defende a outra na cidade, fazer as pazes (rivalidade 25+), treino em dupla e o pedido de atenção de quem ainda se sente de fora (amizade até 50). As escolhas mexem no laço e no que cada uma sente pelo contractor: deixar o ciúme passar cria rivalidade; mediar a briga desfaz.
- **Fim da luta.** Uma companion que lutou comenta o resultado do jeito do traço dela (`reacoes` em `dados/personalidades.json`; quem fala gira pelo dia, sem sorteio). Na derrota, quem lutou perde 1 de confiança, menos quem é leal.
- **Romance.** Opcional, desligado por padrão (Mais → Romance), consensual e nunca explícito. Mesmo ligado, só existe para quem é adulta pela regra de idade (ver [Idade e romance](#idade-e-romance)). Com amizade 50+, conversar faz o romance crescer devagar; com romance 15+, a cena do fim de tarde; com romance e confiança 50+, a pergunta sobre o que um é para o outro (`dados/situacoes/sequito/romance.json`). Condição que pede romance pede também, na hora, o romance ligado e a idade adulta: valor guardado de quem não pode não abre cena. O efeito `relacao` só mexe em romance em cena cuja companion já pede romance mínimo.

## Idade e romance

O banco do Builder não traz idade nem época de ninguém (só nome, obra, subgrupo, tier e tags). Por isso a idade vem de fatos da obra, com fonte, em `dados/idades/<obra>.json` (formato em [`docs/idades.md`](idades.md)), e a elegibilidade é uma regra só, igual para toda obra, em `fonte/idades.js`:

- **Época (versão).** Cada obra lista as épocas dela, cada uma ligada às condições da lista oficial de mundos ("Canon Start (X777 to Tenrou Arc)" é X784; "Boruto era (no active crisis)" é a era Boruto). Quando a companion entra no séquito, o jogo marca o dia e, se ela entrou no mundo da própria obra, a condição de lá: aquela é a versão dela. Viajar depois não muda a versão.
- **Idade agora.** A idade da obra naquela época (dada, ou contada pelo ano de nascimento ou pela época mais próxima), mais os anos que passaram no jogo desde que ela entrou: um ano a cada 120 dias, no aniversário dela quando a obra dá a data.
- **Quatro estados.** *Adulta*: 18 anos ou mais (19 para quem a obra mostra no colegial, já formada). *Menor*: a versão é conhecida e é mais nova, ou a obra a mostra com corpo de criança. *Desconhecida*: a obra não tem dados, ou não dá a idade dela naquela época. *Depende da versão*: não dá para saber de que época ela veio (comprada fora do mundo dela, ou o mundo está numa condição que a obra não fixa) e alguma versão possível é mais nova. Só *adulta* libera romance; na dúvida, não libera.
- **Crescer.** A conta roda todo dia. Quem tinha 16 segue sem romance aos 17; aos 18 passa a poder, com uma nota no diário ("Temari completou 18 anos."); aos 20 continua podendo. A pessoa é a versão adulta dela: a idade de agora é a que vale, em cena e na tela.
- **O que fica.** Amizade, confiança, respeito, lealdade, rivalidade e o histórico nunca mudam por causa da idade. O valor de romance guardado também não se perde: fica sem efeito enquanto a pessoa não pode.
- **Dado novo.** Quem é *desconhecida* hoje é reavaliada assim que a obra ganha dados, pela versão marcada quando entrou. Partida antiga sem versão marcada marca na primeira vez que abre.
- **Na tela.** O Séquito e o perfil mostram a idade e o estado ("17 anos · menor de idade", "17 a 18 anos · depende da versão", "adulta"), com o motivo e a fonte; Mais → Romance explica a regra e conta o séquito por estado.

Obras com idade registrada: Fairy Tail, KonoSuba, Naruto, My Hero Academia, RWBY, Dragon Ball, High School DxD, Touhou e Nekopara (estas duas sem ninguém: a obra não dá idade). Toda outra obra fica com idade desconhecida até ganhar dados.

## Modo administrador

Ferramentas para o jogador ajustar a própria partida, em Saves e ajustes → Modo administrador, e **só da partida aberta**: tudo fica em `jogo.homebrew` (nome antigo do campo, mantido para os saves), então as outras partidas do navegador não veem nada. Código em `fonte/administrador.js`.

- **Sem marca.** Usar o modo é um jeito normal de jogar: ligar não pede confirmação e não marca a partida, e desligar só esconde as ferramentas, sem perder nada do que foi mudado. Partidas gravadas antes da 0.53.0 perdem a marca antiga ("homebrew" no topo, no diário e nas linhas de ajuste) ao abrir (`limparMarcasAntigasDoAdministrador`), e os ajustes continuam valendo.
- **Diário opcional.** Por padrão, cada mudança vai para o diário em texto neutro ("Ajuste: +100 créditos (motivo)."). Uma opção no cartão desliga essas notas.
- **Créditos e IMG.** Viram uma linha de ajuste do Builder com a descrição "RPG: <motivo>". A build continua a fonte da verdade.
- **Build.** O texto completo do Builder da partida, editável: opções, Intensity, companions, mundos, missões, ajustes. Aplicar passa pelo importador do Builder (`importarEConferir`), que recalcula tudo; o chargen fica encerrado. O estado do jogo (dia, relações, diário, versão de cada companion) não muda.
- **Idade.** O limite não se desliga. Quem a obra registra em `dados/idades` não ganha idade à mão: menor, colegial abaixo dos 19 e corpo de criança continuam bloqueados. Quem *depende da versão* pode ganhar a época de que veio, e a idade sai do dado com fonte daquela época. Quem não tem registro (obra sem dados, ou pessoa fora do arquivo) pode ganhar uma idade, com a fonte que o jogador conferiu (obrigatória) e a marca de colegial; a idade avança com os dias. Uma idade à mão gravada para quem tem registro é ignorada.


## Personalidade

Traços e interesses de quem a obra define com clareza, em `dados/personalidades.json` (58 personagens dos oito mundos): leal, competitiva, gentil, tímida, orgulhosa, alegre, séria, calculista. Ninguém ganha traço por sorteio: quem não está na lista reage do jeito padrão. Cada traço mexe um pouco na relação: a competitiva ganha mais respeito na vitória, a séria no treino; a gentil abre mais na conversa, a tímida demora mais para fazer amizade mas confia antes; a orgulhosa sente falta de lutar em 4 dias, a alegre não se ressente da reserva; a leal sente mais a venda de uma amiga e nunca fica com lealdade abaixo de 60; a calculista quase não sente venda nenhuma. Os traços aparecem no Séquito.

**Interesses** (leitura, treino, comida, compras, natureza, música, festa, magia, tecnologia, descanso). Cada interesse abre uma cena do dia a dia no lugar certo (`dados/situacoes/sequito/cotidiano.json`): quem gosta de treino chama para treinar em lugar de treino, quem gosta de comida para na taverna. Ir junto dá amizade e confiança e um ganho pequeno do tipo da cena; recusar custa 1 de amizade. O **presente** (serviço de mercado) agora serve também para o séquito (amizade +3, confiança +1); para quem tem interesse conhecido, o presente certo (um livro raro, equipamento de treino…) vale mais: +6 de amizade no séquito, +4 de afinidade num conhecido. Depois de cinco vitórias, a cena de **comemoração** pode acontecer na taverna ou em casa (a cada 10 dias no máximo).

As cenas podem ter **falas** com o nome de quem fala (formato em [`situacoes.md`](situacoes.md#falas-cenas-no-estilo-visual-novel)); as cenas de campanha com fala no fim do parágrafo já foram convertidas.

## Reputação e calendário

Código em `fonte/reputacao.js`; formato das facções e dos eventos em [`mundos.md`](mundos.md#facções-e-eventos).

- **Calendário.** O dia 1 é uma segunda-feira, no começo da primavera; cada estação tem 30 dias. A base mostra o dia da semana e a estação.
- **Aniversários.** Quem a obra dá data (`aniversario` em `dados/personalidades.json`, 16 personagens) faz aniversário no calendário do jogo, que comprime o ano: março a maio é primavera, junho a agosto verão, setembro a novembro outono, dezembro a fevereiro inverno, e a data cai no dia proporcional da estação. No dia, a base avisa, e a cena de aniversário (filtro `aniversario`) pode acontecer.
- **Eventos.** Cada mapa pode ter eventos semanais (a festa da Fairy Tail aos sábados, o banquete de Axel às sextas) ou a cada tantos dias (o festival da Vila Humana a cada 30, os preparativos de Vytal por 3 dias a cada 30). No dia, a base avisa, e as cenas com `quando: { evento }` podem acontecer no lugar do evento.
- **Facções.** Cada mundo tem as suas (8 mundos, 17 facções), com membros pelo grupo do mapa, pelo `sub` do banco ou por nome, e rivais. A reputação vai de -100 a 100 e começa em 0. Vencer alguém de uma facção: -3; capturar à força: -8; os rivais sentem o contrário, pela metade. Confissão não pesa, e luta marcada `amistoso` (treino, duelo, torneio) também não. Cenas mudam a reputação com o efeito `reputacao` e podem pedir uma faixa com a condição `reputacao`.
- **Efeito.** No teste social contra alguém de uma facção, cada 25 de reputação vale +1 (de -4 a +4).

## Stronghold

Regras em `sanctuaries-e-strongholds/stronghold.md`; código em `fonte/stronghold.js`. Pede Stronghold (que pede Sweet Home); a casa vira a Citadel.

- **Devotion.** No Séquito, *Dedicar à Citadel* manda uma companion para casa: ela sai das lutas e, a partir do dia seguinte (a mudança leva 24 horas), dá Devotion Points iguais ao preço oficial do tier dela (o motor do Builder dá o preço). *Voltar ao séquito* desfaz.
- **Stronghold Commander.** Uma dedicada nomeada Commander triplica o próprio DP, e o fundo inteiro se multiplica pelo tier dela (4 a 6: x2; 7 a 9: x3; 10 ou imaginário: x4).
- **Layers** (10 DP cada) viram cômodos, porque o documento deixa o uso do espaço com o contractor: salão de treino (treinar em casa rende o triplo), enfermaria (a noite em casa cura 30% a mais), biblioteca (+1 nos testes místicos e mentais), oficina (+1 nos técnicos).
- **Gateway** (5 DP): leva uma semana para se formar; pronto, da Citadel se atravessa para uma seleção de três mundos novos, como no documento.
- **Bastion** (5 DP, uma semana; 0.36.0): o Stronghold cresce para dentro do lugar onde o grupo está, em qualquer mundo. Pronto, é Dominion como a casa: a noite lá cura como em casa, e o Sanctuary, as Laws, o tema e as Spawning Pits valem nas lutas lá dentro.
- **Tunnel** (5 DP): liga a Citadel a um Bastion pronto. De casa se sai no Bastion, mesmo em outro mundo, e do Bastion se volta para casa, sem gastar período.
- **Fundo.** O DP não se gasta: fica alocado. Se ele cai (alguém volta ao séquito, é vendida ou morre), no dia seguinte o que passou do fundo desaba: o Gateway em formação, os Tunnels, os Bastions e, por último, as Layers, sempre o mais novo primeiro.
- **Stronghold Themes** e **Additional Themes:** o elemento escolhido (ver *Elementos*) mexe na noite em casa e vira perigo para quem invade um Dominion: 10% da vida com 10 DP, 20% com 100, 30% com 1.000. Quem é do elemento do tema não sente; quem é do oposto sente em dobro. Os Talents e Defenses grátis do tema ficam com o motor do Builder.
- **Dungeon Core** dobra o DP dos dedicados. **Spawning Pits** (com 10 DP ou mais): os minions cercam os invasores de um Dominion (-10% de vida e de ataque). **Commerce Room:** a cada 7 dias, o comércio rende 10% do DP total (mínimo 5 créditos). **Icon of Corruption** (pede tema): a cada 7 dias, Loot de 5 créditos por Bastion pronto. **My Precious Temptation:** num mundo com Bastion, quem o grupo conhece já chega com 5 de afinidade. **Broadcast Room** (pede Dungeon Core): a vidência mostra os lugares escondidos dos mundos com Bastion.
- Ficam só na build: Size Increase (o tamanho não tem peça no jogo) e as partes sexuais das salas.

## Elementos

Os doze Catalog Elements (`dados/elementos.json`, código em `fonte/elementos.js`): Luminal, Umbral, Volcanic, Boreal, Xeric, Pelagic, Storm, Bestial, Jungle, Burial, Cyber e Astral. Cada um tem um oposto: o documento só diz que Volcanic e Boreal, e Bestial e Burial, são opostos; Luminal e Umbral são pelo nome; os outros três pares (Xeric e Pelagic, Jungle e Cyber, Storm e Astral) são leitura do RPG.

- **Na luta:** ação marcada `elemental` (Fúria elemental, sopro de dragão) usa o elemento de quem ataca. Contra o elemento oposto, +50%; contra o mesmo, metade. O contractor tem o elemento do Elemental Shroud e os do Prismatic Shroud (o melhor contra cada alvo). Inimigos genéricos podem ter `elemento` (`dados/inimigos.json`): fera e fera grande são Bestial, espectro é Burial, autômato é Cyber, e assim por diante.
- **No Stronghold:** ver *Stronghold Themes* acima.

## Registro

Código em `fonte/registro.js` e, para o perfil, em `fonte/relacoes.js`.

- **Perfil da companion** (Séquito → Perfil): jeito (traços), gostos (interesses), o que sente pelo contractor em barras, o laço com cada uma do séquito e o **histórico** do relacionamento: conversas, presentes, cenas com efeito na relação ou no laço e a venda de uma amiga ficam anotados com o dia (as 40 mais recentes).
- **Enciclopédia** (Diário → Enciclopédia): cada mundo por onde o grupo passou, com os lugares (os visitados com descrição; os outros só pelo nome, para dar vontade de ir), as histórias (concluída, em andamento, ainda não começou), as facções com a reputação e quem o grupo conhece de lá. Os lugares visitados ficam em `jogo.lugaresVistos`.
- **Conquistas** (Diário → Conquistas): `dados/conquistas.json`, cada uma com faixas sobre o placar da partida (vitórias, capturas, mundos, lugares, histórias concluídas, laços, reputação, dias, contatos de PvP…). São conferidas a cada período e a cada dia, entram no diário e ficam com o dia em que vieram.

## Memória e Diretor de Aventura

O jogo lembra o que o grupo fez (fatos datados, quem ajudou e quem foi ofendido, promessas, problemas deixados para trás) e devolve isso na história: o narrador comenta ao voltar a um lugar, NPCs reagem pela ficha, consequências voltam dias depois com o mesmo alvo, e o Diretor de Aventura escolhe a próxima cena pelo ritmo e pela tensão. O painel mostra os fios em aberto; o Diário, a crônica e o resumo da aventura. Detalhes em [`memoria.md`](memoria.md).

## Falas do séquito

As companions abrem as cenas, sugerem a escolha que combina com a habilidade delas, reagem ao resultado, falam antes e depois da luta e conversam entre si, pelo traço, pelo humor e pelo que o grupo viveu. Cada uma tem um arco pessoal de três etapas. Detalhes em [`dialogos.md`](dialogos.md).

## A tela

A Aventura mostra só a cena atual e o que o último toque trouxe, e o que veio antes fica na aba Histórico; painel lateral com mundo, lugar, história, fios soltos, grupo e missões; nove abas, com barra inferior no celular e trilho no desktop; tema escuro com a cor de cada mundo. Detalhes em [`interface.md`](interface.md).

## Gravação e exportação

- A partida grava sozinha no navegador depois de cada ação (`localStorage`), com várias partidas lado a lado.
- **Código da partida:** um texto para levar a partida a outro aparelho.
- **Exportar a build:** o texto `wcb/1` atualizado, para colar no Builder, que passa a ver as capturas, vendas, missões, compras e mundos novos no Caderno.

---

## Organização do código

| Pasta | O que tem |
|---|---|
| `fonte/` | O jogo. Módulos puros (sem DOM) e a interface (`interface.js`), mais `pagina.html` e `estilo.css`. |
| `dados/` | O conteúdo: mapas e campanhas dos mundos, situações, missões, inimigos genéricos, efeitos das opções e das tags, apelidos de obras. |
| `vendor/builder/` | Cópia do Builder (motor, texto, código, dados e bancos). Só se atualiza com `npm run atualizar-builder`. |
| `ferramentas/` | Montagem da página, validador do conteúdo, simulador de partidas, atualização do Builder. |
| `testes/` | Testes do motor do jogo e do conteúdo. |
| `docs/` | Este design e os guias de formato. |

Módulos de `fonte/` (cada um só usa os anteriores):

| Módulo | Faz |
|---|---|
| `sorte.js` | Gerador de números aleatórios com semente, guardado na partida. |
| `regras.js` | Constantes: atributos por tier, testes, níveis, limites. |
| `leitura.js` | Lê a build e os bancos: mundo atual, obra, personagens, tags. |
| `mundo.js` | Mapa do mundo, lugar atual, períodos, flags por mundo, inimigos locais. |
| `condicoes.js` | Avalia condições sobre a build e a partida. |
| `grupo.js` | Monta os membros do séquito com atributos, efeitos, tags e habilidades. |
| `textos.js` | Troca os marcadores (`{contractor}`, `{alvo}`…) no texto. |
| `combate.js` | O combate, puro: ordem, ações, IA, captura, fim. |
| `escrita.js` | Tudo o que o jogo escreve na build: créditos, capturas, vendas, compras, mundos. |
| `inimigos.js` | Alvos e inimigos: do banco, genéricos ou escritos na situação. |
| `viagem.js` | Portal do Exit Stage Left e mundos novos. |
| `build-curta.js` | Leitura do texto curto do Builder ("Copiar build"). |
| `situacoes.js` | Sorteio, testes e efeitos das situações. |
| `campanha.js` | A linha da história de cada mundo: capítulos, onde acontecem, quando fecham. |
| `contrato.js` | O contrato com a Company: empréstimo, juros, dívida, devolução, recompra de Intensity, entregas e Yeet. |
| `morte.js` | Luta letal, morte de companion, garantia, Fatality Defense, R.I.P. e fim do contrato. |
| `vinculos.js` | As Bindings em jogo: selo, joia e Shroud na luta, chantagem e ritual fora dela, tatuagens, joias e Ressonância. |
| `lures.js` | As Lures de convívio (cozinhar, cuidar, ensinar) com conhecidos do mundo atual. |
| `casa.js` | A casa (demiplane): o lugar a mais em todo mundo e os cômodos. |
| `servicos.js` | O salário da Company e os serviços dos lugares. |
| `stronghold.js` | Stronghold: Devotion, Commander, Layers como cômodos, Gateways. |
| `reputacao.js` | Calendário (dia da semana, estação, eventos) e reputação por facção. |
| `relacoes.js` | Relações do séquito: dimensões com o contractor, laços entre companions, reações a venda e ausência, romance opcional. |
| `missoes.js` | Ofertas, progresso e conclusão das missões. |
| `memoria.js` | Memória de longo prazo: fatos, fichas de pessoas, promessas, consequências, crônica e resumo. |
| `diretor.js` | Diretor de Aventura: ritmo, tensão e escolha da próxima cena; fios da história. |
| `dialogos.js` | Falas do séquito por traço, humor, relação e memória; conversas entre companions e arcos. |
| `narrativa.js` | A conversa da Aventura: entradas de cena, resultado, luta e fala, e as vozes do séquito em cada uma. |
| `jogo.js` | A partida: criar a partir da build, ações da base, loja, viagem, exportar. |
| `gravacao.js` | Gravar, listar e levar partidas. |
| `interface.js` | A página. |

## Roteiro

**Etapa 1 (feita, v0.1.0):** motor completo, leitura da build (os quatro formatos), séquito com atributos e níveis, efeitos dos 14 Talents, das 15 Defenses, das Bindings raiz, dos Other Controls, dos Lures, das raízes de Heritage e de 12 Other Perks; tags em combate; combate com captura; afinidade até a confissão; 8 modelos de missão (quick e standard); loja de opções e de pessoas; viagem; gravação e código da partida; exportação para o Builder; 43 situações (gerais, por opção da build, por companion, Fairy Tail e Touhou com uma cadeia do Scarlet Mist Incident); validador, simulador e 33 testes.

**Etapa 2 (feita, v0.2.0):** seis mundos com situações próprias — RWBY, Naruto, Dragonball, My Hero Academia, High School DxD e KonoSuba —, cada um com 6 ou 7 situações, uma cadeia curta com flags (os roubos de Dust, a ponte da Terra das Ondas, as sete Esferas do Dragão, a licença de herói, a igreja abandonada, o general do Rei Demônio) e missões próprias; alvo com habilidades a mais em combate (`{ "alvo": true, "acoes": [...] }`) e ramo `captura`; uma build de teste por mundo (`ferramentas/gerar-builds-de-teste.mjs`), também oferecidas como exemplo na tela inicial; 80 situações e 49 testes no total.

**Etapa 3 (feita, v0.3.0):** coerência. Mapa por mundo (lugares com tags, inimigos com nome local, pessoas e criaturas, grupos), manhã, tarde e noite, campanha em capítulos nos oito mundos com mapa (Fairy Tail, Touhou, RWBY, Naruto, Dragonball, My Hero Academia, High School DxD, KonoSuba), parágrafos condicionais, flags por mundo, regras de coerência no validador, revisão de todas as situações; partidas antigas abrem na versão nova.

**Etapa 4 (feita, v0.4.0):** o contrato. Serviços da Company na Loja (empréstimo com juros a cada 30 dias, devolução a 80%, recompra de Intensity depois de 180 dias), dívida com Bindings, Lures e Other Controls desligados e missão obrigatória com castigo, devolução de pessoa comprada pelo Séquito, e as cláusulas de Intensity que mudam o jogo: Delivery Speed, Yeet (e Submissive and Yeetable), New Worlds (a barra do mundo de partida vale sem Exit Stage Left), Only Followers e No Bindings, Resistance Only e No Defenses, Interesting Times, Cash Still Rules, Interest Enforced e Dialogue Randomizer. Formato de partida 3. Intact Weaknesses ficou para a fase 3: o banco de personagens não traz fraquezas.

**Etapa 5 (feita, v0.5.0):** morte e garantia. Luta letal (marcada no dado, em três lutas de obra) com aviso e fuga sempre possível; companion morta (`morta` na build) e renascimento pela garantia (Warranty Plan, Express Delivery, Brick and Mortar, Disabled Warranty); Fatality Defense como espírito por 7 dias; R.I.P. com prazo (Standard, Hustle, Peril), lista de quem ressuscita no app de compras e ressurreição automática; Hardcore e fim do contrato. Formato de partida 4. Todo módulo de `fonte/` agora tem de entrar na página (teste).

**Etapa 6 (feita, v0.6.0):** bindings e treino. Cada árvore prende do seu jeito: selo em 72 horas, Shroud na hora (e puxa o tier), joia em 3 dias com estoque diário, chantagem com 5 Compliances, amarração com Ressonância; tatuagens da Mystic Tattoo; troca de binding com devolução; Demoted com volta pelo treino; ação *Treinar*. Template Stacking e Added Potential passaram para a etapa 9. Formato de partida 5.

**Etapa 7 (feita, v0.7.0):** Lures com gatilho próprio: convívio em Conhecidos (cozinhar, cuidar, ensinar), primeiro encontro (Love Spot), testes sociais (Alluring Whisper, Potpourri), afinidade geral e derrota; as Lures sexuais, as que dependem de idade e Space Truckin' ficam só na build. As dimensões da relação (confiança, respeito, lealdade, rivalidade) e a lealdade de No Loyalty passaram para a fase 3, junto com as relações.

**Etapa 8 (feita, v0.8.0):** a casa e as Heritages. Pocket Apartment põe a casa em todo mundo (só situações da casa acontecem lá); Sweet Home e Grand Manor dobram o treino; Life's A Beach e Sanctuary curam mais à noite; Rainbow Bridge abre a sala de portais. As 44 expansões de Heritage têm efeito (menos as três sexuais). O Stronghold passou para a fase 3, junto com as relações (Devotion Points).

**Etapa 9 (feita, v0.9.0):** missões oficiais. Até nove ofertas e três aceitas, renovar a lista três vezes por dia, condições (Leave no trace, sozinho, sem envolvimento, Nerf, Forage), recompensa em item (opção ou pessoa) com troca por 80%, objetivos de treino e de capítulo, modelos para as oito categorias. Figurantes, Template Stacking, Added Potential, Inside Context e Surprise passaram para a fase 5. **Com isso, a fase 1 está fechada**: o que falta do catálogo está em [`auditoria.md`](auditoria.md), com o motivo e a fase em que entra.

**Etapa 10 (feita, v0.10.0) — fase 2, economia:** medidor (`ferramentas/economia.mjs`) e faixa combinada com teste; recompensa de missão escalada pelo preço do tier do mundo; salário da Company em dinheiro do mundo; serviços nos lugares (curandeiro, refeição, presente, transporte, informante, aula com mestre, equipamento). O simulador passou a jogar missões como um jogador. Formato de partida 6. Melhorias da base pagas ficam com o Stronghold (fase 3).

**Etapa 11 (feita, v0.11.0) — fase 3, relações:** dimensões (amizade, confiança, respeito, lealdade, rivalidade e romance opcional), laços entre companions, reações a venda e a ausência, *Conversar*, lealdade de No Loyalty (quem não confia não luta), romance só com lista de elegíveis. Formato de partida 7. Próximas da fase 3: cenas com fala por personagem e personalidade (etapa 12), reputação por facção e calendário (13), Stronghold com Devotion Points (14).

**Etapa 12 (feita, v0.12.0) — fase 3, falas e personalidade:** falas por personagem nas cenas (balão com o nome), 18 cenas convertidas, traços de personalidade de 25 personagens com efeito nas relações. Próximas: reputação por facção e calendário (13), Stronghold com Devotion Points (14).

**Etapa 13 (feita, v0.13.0) — fase 3, reputação e calendário:** facções nos 8 mundos de campanha, reputação que muda com vitórias, capturas e cenas, bônus social pela reputação, calendário com dia da semana e estação, eventos por mundo com cenas próprias (festa da Fairy Tail, festival da Vila Humana, banquete de Axel, preparativos de Vytal), lutas amistosas. Próxima: Stronghold com Devotion Points (14).

**Etapa 14 (feita, v0.14.0) — fecha a fase 3:** Stronghold com Devotion Points (dedicadas na Citadel, preço do tier como DP, Commander), Layers como cômodos com efeito, Gateways para mundos novos, fundo que desaba quando falta Devotion. Formato de partida 8. **Fase 3 fechada**; a próxima é a fase 4, campanhas principais mais fundas (Touhou, Fairy Tail, Dragon Ball, My Hero Academia, High School DxD).

**Etapa 15 (feita, v0.15.0) — fase 4, Touhou:** mundos vivos no motor (rotinas por período no mapa, lugares e eventos com condição, vários arcos por mundo com dias entre eles, atalho para o capítulo cuja pessoa já está na build, nos oito mundos de campanha) e Gensokyo mais fundo: segundo arco, *A Primavera Roubada* (Letty, Chen, Alice, Youmu e Yuyuko, em cinco capítulos, com Mayohiga e Hakugyokurou no mapa), rotinas de 20 personagens, facções novas (Hakugyokurou, os Yakumo, Eientei, Mokou), o hanami depois do incidente e cenas que lembram o que aconteceu. Próxima: Fairy Tail (16).

**Etapa 16 (feita, v0.16.0) — fase 4, Fairy Tail:** segundo arco, *A Torre do Paraíso* (o cassino de Akane, a travessia, os portões, o Etherion e o Jellal, numa luta letal com saídas sem luta), escrito para os três casos da Erza: no séquito (com falas e saída própria), ainda em Fiore, ou fora da história; Akane e a Torre do Paraíso no mapa; rotinas da guilda (a Mirajane no balcão, a Erza à noite em Magnolia); o Fantasia no outono; Lisanna, Edolas, Alvarez e os espíritos celestiais fora dos encontros do começo do cânone; condição `naBuild`. Próxima: Dragon Ball (17).

**Etapa 17 (feita, v0.17.0) — fase 4, Dragon Ball:** elenco da época no mapa (na Classic Adventure, só quem é daquela época cruza o caminho do grupo, e não mais o Raditz ou a Videl), segundo arco, *O Rei Demônio Piccolo* (Tambourine na Ilha Papaya, a Terra Sagrada de Karin, a Água Sagrada de Korin, o castelo da Capital Central e o trono, com o Mafuba como saída sem luta), a Capital Central no mapa, facções (escolas da Tartaruga e do Grou, rivais; Corporação Cápsula; o reino e o Exército do Rei Demônio), rotinas, a feira de cápsulas aos domingos, o treino da tartaruga e a audiência com o rei. Testes de base tier passam a exigir dificuldade com `dr` ou `alvo.tier` (nove cenas antigas corrigidas). Próxima: My Hero Academia (18).

**Etapa 18 (feita, v0.18.0) — fase 4, My Hero Academia:** segundo arco, *A Liga dos Vilões* (o vídeo de Hosu e o Spinner, o Muscular no campo de treinamento, o fogo azul e o Mr. Compress, o bar do Kurogiri e Kamino, com o All For One), escrito para os três casos do All Might (no Japão, no séquito, fora da história), com duas saídas sem luta no fim; o campo de treinamento e Kamino abrem no mapa quando a história chega lá; facção da Liga; rotinas das Wild Wild Pussycats e do detetive; o Festival Esportivo nos telões. Próxima: High School DxD (19).

**Etapa 19 (feita, v0.19.0) — fecha a fase 4, High School DxD:** segundo arco, *O noivado de Rias* (Riser no clube, dez dias na casa de campo, o Rating Game contra a rainha e contra Riser, e a festa de noivado no Submundo), com desvio: vencer o jogo encerra o arco ali; perder leva à festa. Escrito para Rias em Kuoh ou no séquito (fora da história, o arco não começa). Casa de campo, campo do jogo e salão da Casa Phenex no mapa; facção da Casa Phenex; rotinas do clube e do conselho; o festival da Academia Kuoh. **Fase 4 fechada**: os cinco mundos principais têm dois arcos cada, rotinas, facções e eventos. A próxima é a fase 5 (etapa 20 em diante).

**Etapa 20 (feita, v0.20.0) — pedidos de quem joga:** a luta e o Séquito dizem quem do grupo ativo fica de fora no mundo atual, e por quê (condições de missão como No personal involvement, No Loyalty); botões fixos na luta (Atacar, Defender, Capturar e Fugir sempre no mesmo lugar, desligados quando não valem; as habilidades vêm embaixo, separadas); Séquito com o grupo ativo em 4 vagas no topo, seções "No grupo" e "Na reserva" e troca direta ("Trocar com…"); Defense Rebates automáticos pelas tags (`preencherRebates`, respeita `rebatesTirados`); Talent Sharing escolhido numa lista dos Talents da build; risco de morte em toda luta de verdade (20%; 35% nas marcadas `letal`) e fim de jogo quando o contractor morre sem volta; quem ressuscita no séquito também traz companions de volta antes da garantia; textos de captura próprios na campanha da primavera de Touhou, e o validador recusa texto de captura copiado de outra cena.

**Etapa 21 (feita, v0.21.0) — fase 5, revisão de texto e interface (primeira parte):** dinheiro de cada mundo (`moeda` no mapa: ienes em Gensokyo, jewels em Fiore, lien em Vale, ryō, zeni, eris; dólares só no mapa genérico); estados de combate e avisos sem gênero (o banco não diz se é ele ou ela: "entra em concentração", "fica sem reação"); a loja esconde "Ver preço" quando a escolha é uma lista de tocar. Próximas da fase 5: World Variance e Dimensional Resonance (22), Shipwright e Rides (23), PvP e Eye Orbs (24), mundos novos (25 em diante).

**Etapa 22 (feita, v0.22.0) — fase 5, World Variance e Dimensional Resonance:** diferenças do cânone por mundo, sorteadas por partida e por mundo (reputação, preços, inimigos, versões locais de outras obras), mostradas na tela do jogo; portais de volta (Closer Than They Appear), portais ao acaso com invasão (Brave New Worlds) e mundo novo explorando (Not in Kansas Anymore). Próximas: Shipwright e Rides (23), PvP e Eye Orbs (24), polimento geral. Depois disso, os mundos um por vez, na ordem que o Marcos escolher.

**Etapa 23 (feita, v0.23.0) — fase 5, Shipwright e Rides:** Garagem no Séquito, pedido pelo app com prazo por grade, instalações do Personal Shipwright, Orbital e Ring Forge, Roger Roger, Ride inicial e One-Time Access; a Ride deixa andar pelo mapa sem gastar período, ajuda a fugir e a explorar. Próximas: PvP e Eye Orbs (24), polimento geral.

**Etapa 24 (feita, v0.24.0) — fase 5, PvP e Eye Orbs:** outros contractors gerados; clube (Green), duelo (Blue), invasão com contra-invasão (Red) e chamados de ajuda com Gold (White), em Mais. Próxima: polimento geral dos sistemas. Depois, os mundos um por vez, na ordem que o Marcos escolher.

**Etapa 25 (feita, v0.25.0) — polimento, Contractor Encounters:** as três opções de Intensity viram a cláusula `encontros`: encontros por acaso explorando (amigáveis ou, com Nah, I’d Win, hostis) e invasões sem aviso.

**Etapa 26 (feita, v0.26.0) — lacunas do plano, convívio entre companions:** o motor ganhou `dupla` (duas companions por laço), os filtros `traco` e `relacao`, os efeitos `relacao` e `laco` e `{companion2}`; sete cenas de convívio (fogueira, ciúme, briga, pazes, defesa, treino em dupla, pedido de atenção) e a fala de fim de luta pelo traço. 

**Etapa 27 (feita, v0.27.0) — vida cotidiana:** interesses em `dados/personalidades.json` (agora 58 personagens com traços), o filtro `interesse`, a condição `estatistica`, dez cenas do dia a dia pelo interesse, a comemoração depois de cinco vitórias e o presente para o séquito, que vale mais quando acerta o gosto. 

**Etapa 28 (feita, v0.28.0) — romance:** a lista branca de adultas conferidas ganhou 27 nomes com fonte (o validador confere o banco), duas cenas de romance não explícito e a lista em Mais. 

**Etapa 29 (feita, v0.29.0) — combate em equipe:** formações (equilibrada, ofensiva, defensiva, escolta), sinergia de duplas afinadas e de rivais, e o ataque conjunto pelo laço, uma vez por luta.

**Etapa 30 (feita, v0.30.0) — registro:** perfil da companion com o histórico do relacionamento, enciclopédia dos mundos visitados e 17 conquistas em dados. 

**Etapa 31 (feita, v0.31.0) — base e calendário:** quatro melhorias da casa compradas com créditos (quartos, cozinha, convivência, lazer), que valem na noite em casa; aniversários de 16 personagens no calendário comprimido, com aviso na base e cena própria. 

**Etapa 32 (feita, v0.32.0) — exploração e social:** lugares escondidos em sete mapas, revelados por trilhas e rumores (efeito `descobrir`, condição `lugarEscondido`); quatro achados; persuasão com abordagens que pesam pelo jeito do alvo. Próximas: as regras do catálogo ainda ausentes. Só depois, mundos novos.

**Etapa 33 (feita, v0.33.0) — compras de pessoa:** na loja, Slightly Used (30% a menos; a pessoa chega mais desconfiada) e follower de alguém do séquito (mesma obra, tier menor, metade do preço, pelo motor do Builder). Próximas: figurantes e o resto das regras do catálogo.

**Etapa 34 (feita, v0.34.0) — figurantes:** inimigos genéricos de gente comum (`figurante: true` em `dados/inimigos.json`) podem ser capturados com o meio do grupo; entram como figurantes (5% do preço, sem venda). Próximas: Sanctuary Laws e o resto das regras do catálogo.

**Etapa 35 (feita, v0.35.0) — Sanctuary e Laws:** quem ataca o grupo dentro de casa perde um tier; seis Laws enfraquecem invasores pela Jurisdiction (tags de defesa), Tax Laws cobram multa e Laws of Reality aceleram o treino em casa; card do Sanctuary na casa. Próximas: Stronghold (Bastions, Tunnels, temas, Corruption) e o sistema elemental.

**Etapa 36 (feita, v0.36.0) — Stronghold e elementos:** Bastions em qualquer mundo, Tunnels sem gastar período, Dungeon Core, temas elementais com perigo para invasores, Spawning Pits, Commerce Room, Icon of Corruption, My Precious Temptation e Broadcast Room; os doze Catalog Elements com opostos na luta. Próximas: Template Stacking, Power Swap, Added Potential e o resto das Other Perks.

**Etapa 37 (feita, v0.37.0) — Other Perks e serviços:** Template Stacking I e II, Power Swap, Added Potential, Universal Calibration, Meta Shift, Blank Slate, Target Tracker, Paper Trail, Bifurcation, Help Desk Hotline e os clientes da Company. Com isso, o plano de evolução está fechado: o que sobra depende de dado que o banco não tem (fraquezas, veículos icônicos) ou de mudança no Builder (IMG nos ajustes). Próximo: mundos novos, na ordem que o Marcos escolher.

**Etapa 38 (feita, v0.38.0) — IMG:** o Builder (1.1.0) passou a aceitar IMG nos ajustes e a troca de IMG por créditos; o RPG mostra o saldo de IMG no topo e troca IMG na Loja.

**Etapa 39 (feita, v0.39.0) — Idade e romance:** a lista manual de elegíveis (`dados/elegibilidade.json`) saiu. A elegibilidade virou regra de idade (`fonte/idades.js`) com quatro estados (adulta, menor, desconhecida, depende da versão), sobre fatos com fonte por obra e época em `dados/idades/`; a versão de cada companion fica marcada quando ela entra, e a idade avança com o calendário (aniversário quando a obra dá a data). Relações e histórico ficam intactos. O validador confere obra, épocas contra a lista oficial de mundos, nomes no banco e fonte. Próximo: idades das obras dos mundos novos junto com cada mundo.

**Etapa 40 (feita, v0.40.0) — Modo administrador:** em Mais, só para a partida aberta (fica no save): créditos e IMG por linha de ajuste, a build inteira editável pelo importador do Builder, e idade à mão para quem a obra não registra (com fonte) ou versão escolhida para quem depende da versão. Quem a obra registra como menor, colegial ou corpo de criança continua bloqueado. (Desde a 0.53.0, sem marca na partida.)

**Etapa 41 (feita, v0.41.0) — Nekopara:** o primeiro mundo fora da lista oficial (`foraDaLista`, DR 2 pela tabela não oficial), que o portal sorteia e que pode ser o mundo inicial. Só o material para todas as idades: a La Soleil, a casa Minaduki, a beira do rio, o Centro de licenças e as vielas atrás da estação; a campanha "La Soleil abre as portas" (a mudança, a inauguração, o reforço da casa Minaduki e a prova do sino) e cenas do dia a dia. Sem romance: a obra não dá a idade de ninguém, e `dados/idades/nekopara.json` registra isso. O desafio de rua genérico passou a pedir DR 3 ou mais. **Etapa 42 (feita, v0.42.0) — The Walking Dead (Telltale Games) e campanhas com finais:** o motor de campanha ganhou rotas (capítulo com `quando`, que fica para trás quando a condição não vale) e vários finais (`fins`, o primeiro cujo `quando` vale, gravado e mostrado na tela e no diário). O primeiro mundo a usar: The Walking Dead na condição Telltale Games, fora da lista oficial com o DR 4 que o Marcos deu, nos primeiros dias do surto. Campanha original "Os primeiros dias", em que a flag `humanidade` soma o jeito do contractor (ajudar, dividir e dizer a verdade sobem; tomar, largar e mentir descem): ela escolhe a rota do quarto capítulo (remédios no hospital ou a despensa do posto) e, com a reputação no ginásio, um de cinco finais (Comunidade, Os que restaram, O lobo, Sozinho e o padrão). Não repete os episódios do jogo; gente do banco aparece nos encontros (elenco do começo do surto), e Clementine fica fora dos encontros. Próximo: o próximo mundo que o Marcos escolher.

**Etapa 43 (feita, v0.50.0) — diretor narrativo, mundos novos e tela nova:** memória de longo prazo (fatos datados, ficha de cada pessoa marcante, promessas com prazo, consequências que voltam dias depois, crônica e resumo da aventura; formato de partida 9, com migração) e o Diretor de Aventura, que escolhe a próxima cena pelo ritmo, pela tensão, pelas missões, pelas consequências e pelo que o grupo viveu ([`memoria.md`](memoria.md)); 18 mundos novos jogáveis, cada um com mapa, lugar secreto, facções, antagonistas, campanha de 4 a 6 capítulos, missões e situações próprias (One Piece, Bleach, Kimetsu no Yaiba, Chainsaw Man, Frieren, Genshin Impact, Honkai: Star Rail, Re:Zero, Overlord, Sword Art Online, Pokémon, Fullmetal Alchemist, Black Clover, Danganronpa, League of Legends, The Witcher, Danmachi e Evangelion; [`mundos.md`](mundos.md)); falas do séquito por traço, humor, relação, memória e quem está junto, conversas entre companions e arcos pessoais ([`dialogos.md`](dialogos.md)); interpretador local de texto livre, sem LLM, que mostra as leituras e só age depois de confirmar ([`interpretador.md`](interpretador.md)), com ações improvisadas que usam as habilidades da build fora da luta; tela nova: Aventura em forma de conversa com efeito de digitar opcional, painel lateral, mapa desenhado, crônica, navegação de celular e tema por mundo ([`interface.md`](interface.md)).

**Correção 0.50.1:** o botão Continuar das cenas voltou a ter fundo claro (o texto escuro sumia no fundo escuro), e o painel e o trilho passaram a grudar na altura real do topo, medida pela página, em vez de um número fixo que deixava o começo do painel escondido.

**Correção 0.50.2:** comprar na loja ficou mais curto. Tocar na linha de um item abre o item com o preço já calculado pelo motor (sem o botão "Ver preço"), e o botão mostra "Comprar por N". Uma defense sai em dois toques: o item e o Comprar. Opções que pedem escolha mostram o preço assim que se escolhe na lista; com campo de texto, o Comprar lê o campo, confere o preço e compra de uma vez, ou mostra o motivo se não couber.

**Etapa 44 (feita, v0.51.0) — sem texto livre:** a caixa de texto da Aventura ("O que você faz?") saiu, a pedido: lia mal as frases e não acrescentava nada aos botões. Saíram junto o interpretador (`interpretador.js`, `dados/interpretador.json`), as ações improvisadas que só ele abria e os testes deles. Partidas antigas continuam abrindo; as frases que estavam na conversa ainda aparecem.

**Etapa 45 (feita, v0.52.0) — Aventura só com a vez atual:** a Aventura deixou de acumular a conversa, que empurrava as escolhas para baixo. Agora mostra só o que o último toque trouxe (a cena, o resultado, as falas) e o palco. A conversa inteira foi para a aba nova **Histórico**, do período mais recente para o mais antigo, com um atalho na Aventura.

**Etapa 46 (feita, v0.53.0) — Nome do contractor e modo administrador sem culpa:** em Saves e ajustes, um cartão novo escolhe como o jogo chama o contractor (`fonte/nome.js`): um nome escrito à mão, o nome do corpo (vem da origem em Possess e Substitute; nas outras origens, como Walk-in, Extra e Dropout, se escreve à mão) e se mostra só o nome, só o corpo ou o nome com o corpo entre parênteses. A build não muda. Um nome que não se lê (sem letra nem número, como "●●●●●") nunca aparece: no lugar vem o nome escolhido, o do corpo ou "Contractor". O modo administrador deixou de marcar a partida: sem "homebrew" no topo, no diário ou nas linhas de ajuste, sem confirmação para ligar, desligar sem perder nada, e o diário das mudanças virou opcional.

**Plano, da etapa 4 em diante:** o plano abaixo segue o pedido "Evolução e expansão do Waifu Catalog RPG" (dezembro de 2026), em cinco fases. O ponto de partida está em [`auditoria.md`](auditoria.md), que diz, regra por regra, o que já funciona e o que falta. Cada etapa só começa quando a anterior passou em todos os critérios: testes novos, `npm test`, `npm run validar`, simulação, `npm run montar`, partida de verdade no navegador em largura de celular, documentação e versão atualizadas.

### Fase 1 — Completar o Waifu Catalog oficial

| Etapa | Versão | Conteúdo | Depende de | Pronta quando |
|---|---|---|---|---|
| 4. O contrato | 0.4.0 | Serviços da Company (empréstimo, juros a cada 30 dias, dívida com castigo e missão obrigatória, devolução a 80%); cláusulas de Intensity que mudam o jogo: Delivery Speed, New Worlds, General Binding Rules (followers), Defenses (Resistance Only, No Defenses), Interesting Times, Cash Still Rules, Interest Enforced, Dialogue Randomizer, Submissive and Yeetable | — | **feita** |
| 5. Morte e garantia | 0.5.0 | combate letal, membro caído e morto (`morta` na build), R.I.P. com prazo (Standard, Hustle, Peril, Hardcore), Warranty Plan e Express Delivery (renascimento), ressurreição | 4 | **feita** |
| 6. Bindings e treino | 0.6.0 | a mecânica de cada árvore (tatuagens, Shroud, Blackmail e Compliance, joias por dia, Ressonância), troca de binding, treino, Demoted e No Skill Framework | 4 | **feita** |
| 7. Lures e afinidade | 0.7.0 | gatilho próprio de cada Lure (cuidar, ensinar, comer, primeiro encontro, social, derrota) | 6 | **feita** |
| 8. Heritages e base | 0.8.0 | as expansões das quatro árvores; a casa com cômodos (descanso, treino, oficina, portais do Rainbow Bridge) | 6 | **feita** |
| 9. Missões oficiais | 0.9.0 | categorias com objetivos próprios, condições, recompensa em item ou 80% em crédito, renovar ofertas | 4 | **feita** |

### Fase 2 — Economia (etapa 10, 0.10.0) — feita

Medir com o simulador quanto crédito entra e sai por semana de jogo em cada mundo e ajustar só o que é do RPG (frequência e recompensa das situações e missões), nunca o preço do catálogo. Novos gastos, todos como linhas da build: treino de companion, melhorias da base, serviços de NPC, recuperação, equipamento e presentes. Depende das etapas 4, 6 e 8. Pronta quando a simulação de 60 dias em cada mundo fecha numa faixa combinada e cada gasto novo tem teste.

### Fase 3 — Sistemas universais (etapas 11 a 14) — feita

Relações com dimensões (amizade, confiança, respeito, lealdade, rivalidade e, só com quem é adulta pela regra de idade, romance opcional e não explícito), relações entre companions, reações do séquito presente (venda, ausência, decisões), personalidade, cenas com fala por personagem, memória de NPC, rotinas, reputação por facção, calendário com eventos, combate em equipe com papéis, geradores de exploração e de missão. Depende das fases 1 e 2.

### Fase 4 — Campanhas principais (etapas 15 a 19) — feita

Aprofundar Touhou, Fairy Tail, Dragon Ball, My Hero Academia e High School DxD: arcos longos, facções, personagens com rotina e falas, escolhas com consequência. Os outros mundos ficam com os sistemas universais da fase 3. Depende da fase 3.

| Etapa | Versão | Mundo | Situação |
|---|---|---|---|
| 15 | 0.15.0 | Touhou: A Primavera Roubada; rotinas, arcos em sequência, lugares e eventos com condição, atalho de capítulo | **feita** |
| 16 | 0.16.0 | Fairy Tail: A Torre do Paraíso; Akane, rotinas da guilda, Fantasia, quem fica fora dos encontros | **feita** |
| 17 | 0.17.0 | Dragon Ball: O Rei Demônio Piccolo; elenco da época, Capital Central, escolas de luta, feira de cápsulas | **feita** |
| 18 | 0.18.0 | My Hero Academia: A Liga dos Vilões; campo de treinamento, Kamino, Festival Esportivo | **feita** |
| 19 | 0.19.0 | High School DxD: O noivado de Rias; casa de campo, Rating Game, Submundo, festival da Academia Kuoh | **feita** |

### Fase 5 — Expansão e refinamento (etapa 20 em diante)

Mais mundos, PvP e Eye Orbs, World Variance e Dimensional Resonance, Shipwright e Rides, revisão de texto e de interface. Ordem: 20 pedidos de quem joga (feita), 21 revisão de texto e interface (feita), 22 World Variance e Dimensional Resonance, 23 Shipwright e Rides, 24 PvP e Eye Orbs, 25 em diante mundos novos.
