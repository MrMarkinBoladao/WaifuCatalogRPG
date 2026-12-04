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
3. **Campanha.** Cada mundo com mapa tem uma linha da história em capítulos, seguindo os arcos do começo da obra. A base mostra o capítulo, o objetivo e onde ele acontece. Entre os capítulos, o grupo vive o mundo pelo mapa. Parágrafos condicionais fazem o mundo lembrar o que aconteceu.
4. **Quem aparece.** O mapa separa pessoas de criaturas e define grupos (huntsmen, vilões, shinobi da Folha); cenas que supõem um papel pedem o grupo. Companions sabem se estão em casa; quem está num corpo possuído só é reconhecido no mundo daquele corpo. Flags são de cada mundo.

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

## Combate

- Por turnos, em ordem de velocidade. Na vez de um membro do séquito, a pessoa escolhe a ação; o botão **Automático** resolve o resto da luta com a IA simples.
- Ações: **Atacar**, **Defender**, **Habilidade** (das tags e das opções, com recarga), **Capturar** (só o contractor, se a build tem um meio) e **Fugir** (velocidade contra velocidade).
- Inimigos usam a habilidade da tag quando ela está pronta, e atacam o mais fraco ou alguém ao acaso.
- Fim: vitória (experiência, e quem estava inconsciente volta com 1 PV), fuga ou derrota.
- **Derrota:** o séquito acorda na base com 1 PV, o dia passa e a situação conta como falha. Com uma cláusula de Intensity de morte permanente, a regra muda; isso fica para quando as cláusulas forem mapeadas.

## Captura

O documento dá três meios: uma Binding, alguns Other Controls, ou uma confissão sincera do alvo. O jogo tem os três caminhos:

1. **Em combate**, com Binding ou Other Control que capture: o contractor usa *Capturar* num alvo nomeado. Chance: `bônus do meio + 60% × (1 − PV atual / PV máximo) − 5% × (tier do alvo − tier do contractor) − vontade do alvo / 4`, entre 0% e 95%. A chance aparece no botão.
2. **Por afinidade:** conversar, ajudar e impressionar sobem a afinidade com um personagem (0 a 100). Em 100, ele faz a confissão sincera e entra no séquito. Lures e Talents sociais aceleram.
3. **Por situação:** uma situação pode capturar direto (`capturar`), quando o texto justifica.

Quem é capturado entra na build como companion com `entrada captura`, e **o motor do Builder paga o valor de captura** pela Intensity da build. Vender é marcar o estado `vendida`, e o motor paga a venda. Personagens genéricos (sem nome no banco) não são capturáveis.

## Missões da Company

- O app oferece até três missões por vez, sorteadas dos modelos em [`dados/missoes/`](../dados/missoes/), que usam as mesmas condições das situações.
- Objetivos contam eventos da partida: vencer lutas, capturar alguém (com filtro de tier ou obra), passar em testes de um tipo, marcar uma flag.
- Escopo e recompensa seguem o documento: **quick** até 100 créditos, **standard** até 500, **grand** sem teto e uma por vez. A recompensa cresce com o DR.
- Concluída, a missão vira uma linha de `Mission Rewards` na build, e o motor do Builder soma o ganho. Missão standard ou grand concluída abre um mundo novo, como no documento.

## Viagem

- Sem perk de viagem, só se troca de mundo concluindo uma missão standard ou grand.
- **Exit Stage Left:** uma barra de progresso por mundo, que enche com a exploração; cheia, abre um portal para um mundo sorteado com DR a até 1 ponto do atual.
- **Pursued by a Bear:** o portal oferece sete mundos para escolher. **We Will Meet Again:** permite voltar a mundos já visitados.
- O mundo novo entra em `mundosVisitados` da build (e o limite de empréstimo sobe, pelo motor do Builder).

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
| `missoes.js` | Ofertas, progresso e conclusão das missões. |
| `jogo.js` | A partida: criar a partir da build, ações da base, loja, viagem, exportar. |
| `gravacao.js` | Gravar, listar e levar partidas. |
| `interface.js` | A página. |

## Roteiro

**Etapa 1 (feita, v0.1.0):** motor completo, leitura da build (os quatro formatos), séquito com atributos e níveis, efeitos dos 14 Talents, das 15 Defenses, das Bindings raiz, dos Other Controls, dos Lures, das raízes de Heritage e de 12 Other Perks; tags em combate; combate com captura; afinidade até a confissão; 8 modelos de missão (quick e standard); loja de opções e de pessoas; viagem; gravação e código da partida; exportação para o Builder; 43 situações (gerais, por opção da build, por companion, Fairy Tail e Touhou com uma cadeia do Scarlet Mist Incident); validador, simulador e 33 testes.

**Etapa 2 (feita, v0.2.0):** seis mundos com situações próprias — RWBY, Naruto, Dragonball, My Hero Academia, High School DxD e KonoSuba —, cada um com 6 ou 7 situações, uma cadeia curta com flags (os roubos de Dust, a ponte da Terra das Ondas, as sete Esferas do Dragão, a licença de herói, a igreja abandonada, o general do Rei Demônio) e missões próprias; alvo com habilidades a mais em combate (`{ "alvo": true, "acoes": [...] }`) e ramo `captura`; uma build de teste por mundo (`ferramentas/gerar-builds-de-teste.mjs`), também oferecidas como exemplo na tela inicial; 80 situações e 49 testes no total.

**Etapa 3 (feita, v0.3.0):** coerência. Mapa por mundo (lugares com tags, inimigos com nome local, pessoas e criaturas, grupos), manhã, tarde e noite, campanha em capítulos nos oito mundos com mapa (Fairy Tail, Touhou, RWBY, Naruto, Dragonball, My Hero Academia, High School DxD, KonoSuba), parágrafos condicionais, flags por mundo, regras de coerência no validador, revisão de todas as situações; partidas antigas abrem na versão nova.

**Próximas etapas, em ordem sugerida:**

1. Mapear as cláusulas de Intensity que mudam o jogo (morte permanente, entregas, exploração limitada).
2. Mecânica própria de cada Binding (a tatuagem que leva 72 horas do Seal of Approval, a Compliance do Tormentor's Toolbox, as joias da Tempest Jewelry).
3. Heritages: formas, ações e progressão de cada árvore.
4. Sanctuaries e Strongholds como base melhorável.
5. Mais situações por obra: aprofundar os seis mundos da etapa 2 (eras diferentes de cada um, como Boruto ou a queda de Beacon) e abrir outros.
6. Situações por personagem do séquito (a companion fala, pede, reage).
7. Cadeias de situações (arcos de várias partes, com flags).
8. Missões grand e PvP com outros contractors.
