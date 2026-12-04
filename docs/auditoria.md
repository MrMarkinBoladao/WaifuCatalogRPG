# Levantamento: o Waifu Catalog oficial no RPG

Este levantamento compara o Main Sourcebook (resumido em `coletania-fanfics-markin/waifu-catalog-oficial/referencia/`), o motor do Waifu Catalog Builder (`vendor/builder/`) e o que o RPG faz com cada parte. Feito na versão 0.3.0, em dezembro de 2026, e atualizado a cada etapa (última: 0.19.0) do [roteiro](design.md#roteiro).

**Como ler.** Em cada linha:

- **Builder** diz se o motor do Builder já conta a regra (preço, crédito, aviso). O que o Builder conta, o RPG nunca recalcula.
- **RPG** diz o que acontece no jogo: **feito** (a regra muda o que se joga), **parcial** (muda alguma coisa, mas falta parte importante), **ausente** (a opção só existe na build, sem efeito no jogo) ou **fora** (não cabe no jogo, por tom ou por ser regra de mesa entre jogadores).
- **Etapa** aponta a etapa do roteiro que cuida do que falta (10: economia; 11 a 14: sistemas universais da fase 3; 15 a 19: campanhas principais da fase 4; 20 em diante: fase 5).

Números de partida (v0.3.0): 52 das 330 opções do catálogo têm efeito de jogo em `dados/efeitos/opcoes.json`.

| Categoria | Opções | Com efeito | Situação |
|---|---|---|---|
| Talents | 14 | 14 | feito (testes, atributos, afinidade, exploração) |
| Defenses | 15 | 15 | feito: bloqueiam tags, seguem Resistance Only e No Defenses (0.4.0); Fatality Defense segura a alma (0.5.0) |
| Bindings | 62 | 17 | parcial: cada raiz prende do seu jeito e 11 expansões têm efeito (0.6.0); o resto é narrativo |
| Lures | 36 | 16 | feito (0.7.0): cada Lure com gatilho; as sexuais, as de idade e Space Truckin' ficam só na build |
| Other Controls | 2 | 2 | feito |
| Heritages | 48 | 45 | feito (0.8.0): raízes e expansões com efeito; as três sexuais ficam fora; formas trocáveis em combate ainda não |
| Sanctuaries & Strongholds | 43 | 25 | parcial (0.8.0 a 0.36.0): a casa, os cômodos, o Stronghold, Commander, Bastions, Tunnels, temas, Corruption e Laws; Shipwright (0.23.0); planetas ainda não |
| Other Perks | 34 | 10 | parcial |
| Intensity | 67 | 19 | parcial: 19 cláusulas mudam o jogo (0.4.0 e 0.5.0); o Builder conta preço e pagamento |
| Origens | 5 | 0 | parcial: Possess e Substitute definem o corpo |
| Serviços (Eye Orbs) | 4 | 4 | feito (0.24.0): clube, duelo, invasão com contra-invasão, chamados e Gold |

---

## 1. Regras básicas

| Regra | Referência | Builder | RPG | Etapa |
|---|---|---|---|---|
| Budget inicial por Intensity e DR | regras-basicas.md | conta | feito (lido da build) | — |
| Preço por tier, arredondamento, teto de desconto | regras-basicas.md | conta | feito (a loja usa `calcular`) | — |
| Captura por Binding, Other Control ou confissão | regras-basicas.md#captura | — | feito: captura em combate (Binding/Control) e confissão com afinidade 100 | — |
| Pagamento da captura (tier no passo 1a, Intensity, Payment) | regras-basicas.md#captura | conta | feito (linha `entrada: 'captura'`) | — |
| Captura cedo e base de habilidades (skill framework) | regras-basicas.md#captura | — | feito no que o banco permite (0.6.0): a base de habilidades é o treino (Demoted, No Skill Framework); o banco dá um tier só por pessoa, então não há versão "antes do potencial" para capturar | — |
| Figurantes (Capturing Extras, 5% do preço) | regras-basicas.md#figurantes | conta | feito (0.34.0): genéricos de gente comum capturáveis, papel figurante | — |
| Venda (tier no passo 3) | regras-basicas.md#venda | conta | feito (linha `vendida`) | — |
| Tier efetivo (passos 1 a 5) | regras-basicas.md#tier-efetivo | parcial | parcial: tier do catálogo, nível, Shroud, Demoted e Nerf (0.6.0 e 0.9.0) | 20 |
| Followers e familiars (sem romance de binding) | regras-basicas.md#followers | papel na linha | feito (0.11.0): follower na linha; romance só com a opção ligada e idade adulta (0.39.0, docs/design.md#idade-e-romance) | — |
| Minions e summons (50% de desconto, captura junto) | regras-basicas.md#followers | conta o desconto | feito (0.33.0): na loja, quem é da obra de alguém do séquito e de tier menor vem como follower pela metade | — |
| Tiers imaginários e IMG | regras-basicas.md#tiers-imaginários | conta (Builder 1.1.0: IMG nos ajustes e troca) | feito (0.38.0): X/Y/Z capturáveis, pagos em IMG pelo motor; saldo de IMG no topo; troca de IMG por 1.000 créditos na Loja | — |
| Fraquezas categóricas (Intact Weaknesses) | regras-basicas.md#compras | — | fora: o banco de personagens não traz fraquezas | dado |

## 2. Serviços da Company

| Regra | Referência | Builder | RPG | Etapa |
|---|---|---|---|---|
| Empréstimo depois do chargen, limite +100 por mundo, teto 5.000 | servicos-e-missoes.md#empréstimo | conta (`emprestimos`, `limiteEmprestimoAtual`) | feito (0.4.0) | — |
| Juros de 12,5% a cada 30 dias, aviso 7 dias antes, isenção | servicos-e-missoes.md#empréstimo | — (o RPG lança a linha) | feito (0.4.0) | — |
| Dívida: sem compras, perks desligados, missão obrigatória | servicos-e-missoes.md#dívida | marca `divida` | feito (0.4.0): Bindings, Lures e Other Controls desligados; castigo de 10% é escolha do RPG | — |
| Devolução: perks a 80%, subjects a 100% em 14 dias, depois 80% | servicos-e-missoes.md#reembolso | — (o RPG lança a linha) | feito (0.4.0); aluguel (60%) e Waifu Perks ficam de fora | — |
| Salário de 10.000 dólares por mês | servicos-e-missoes.md#salário | — | feito (0.10.0): dinheiro do mundo, com bônus pelas capturas; paga os serviços dos lugares | — |
| Help Desk Hotline | servicos-e-missoes.md#suporte | — | feito (0.37.0): ligação grátis que sugere saídas (história, dívida, feridos, lugares escondidos) | — |
| Clientes que compram clones | servicos-e-missoes.md#clientes | — | feito (0.37.0): com alguém vendido, 2% por dia de cruzar com um cliente e o clone | — |

## 3. Missões

| Regra | Referência | Builder | RPG | Etapa |
|---|---|---|---|---|
| Ofertas, aceitar até 3, renovar | servicos-e-missoes.md#missões | — | feito (0.9.0): até 9 ofertas, 3 aceitas, renovar 3 vezes por dia | — |
| Escopo e teto de recompensa | servicos-e-missoes.md#escopo | linha `missoes` | feito (`TETO_DE_MISSAO`) | — |
| Categorias (Interventions, Diversions, Retrievals...) | servicos-e-missoes.md#categorias | lista | feito (0.9.0): modelos para as oito, com objetivos de treino e de capítulo | — |
| Condições (Leave no trace, Nerf, Time Limit...) | servicos-e-missoes.md#condições | — | feito (0.9.0): prazo, Leave no trace, sozinho, sem envolvimento, Nerf, Forage; Inside Context e Surprise ainda não | 20 |
| Recompensa em item (perk, companion) ou 80% em crédito | servicos-e-missoes.md#recompensas | conta (`itens`, `recusado`) | feito (0.9.0) | — |
| Missão padrão ou grande concluída abre mundo novo | servicos-e-missoes.md#recompensas | — | feito | — |
| Missão obrigatória da dívida | servicos-e-missoes.md#dívida | — | feito (0.4.0) | — |

## 4. Intensity

O Builder já conta o valor de cada opção, o budget, o pagamento de captura e venda (Payment), os rebates (Defense Rebates Disabled) e as exclusões. Falta o que cada opção muda no jogo.

| Opção | O que muda no jogo | RPG | Etapa |
|---|---|---|---|
| Team Play (Couple’s Account, co-op) | parceiro contractor | fora (jogo de um jogador); Couple’s Account pode virar personagem do séquito | 20 |
| Delivery Speed: Same-Day / Neither Rain (1 dia) / Snail Mail (1 semana) | compra chega depois | feito (0.4.0); Snail Mail usa Yeet até haver Dominion | 13 |
| Intensity Buybacks (180 dias, 500 por ponto em escada) | a cláusula deixa de valer | feito (0.4.0) para as cláusulas que o RPG aplica | — |
| Payment (100/0 ... 0/100) | divisão captura/venda | feito pelo Builder | — |
| Contractor Encounters | outros contractors no mundo | feito (0.25.0): encontros por acaso e, com Nah, I’d Win, hostis e invasões sem aviso | — |
| New Worlds: Open / Delayed / Limited Exploration | como se destrava mundo novo | feito (0.4.0) | — |
| General Binding Rules: Only Followers / No Loyalty / No Bindings | captura vira follower; sem lealdade; sem binding | feito (0.4.0 e 0.11.0): follower, sem binding, e a lealdade que se conquista | — |
| Heritages (Open, Ancestral, Only One, Banned) | o que se pode comprar | feito pelo Builder (requisitos) | — |
| Demiplane (Nomad, Lawless) | o que se pode comprar | feito pelo Builder | — |
| Defenses: Resistance Only / No Defenses | imunidade e resistência | feito (0.4.0) | — |
| World Variance | mundos diferentes do cânone | feito (0.22.0): diferenças por mundo (reputação, preços, inimigos, versões locais de outras obras) | — |
| Dimensional Resonance | mundos ligados, portais ao acaso | feito (0.22.0): voltar a mundos visitados, portais ao acaso com invasão, mundo novo explorando | — |
| Template Stacking (One Each, No Templates) | compra | feito pelo Builder | — |
| Warranty Plan (Brick and Mortar ... Disabled) | renascimento de subjects | feito (0.5.0); À la carte e Expiring valem como o padrão (o Builder não vende por pessoa) | — |
| Death: R.I.P. / Hustle / Peril / Hardcore | prazo para reviver o contractor | feito (0.5.0) | — |
| Global Leveling Systems | sistema de nível do mundo | fora por enquanto | 20 |
| Interesting Times / Calming Up | DR de mundo novo = maior DR visitado | feito (0.4.0); Calming Up é só narrativo | — |
| Cash Still Rules | budget inicial vira empréstimo, juros de 20% | feito (0.4.0) | — |
| Intact Weaknesses | fraquezas categóricas valem | fora: o banco não traz fraquezas | dado |
| No Skill Framework / Demoted | capturas fracas que treinam | feito (0.6.0) | — |
| Interest Enforced | juros sem isenção | feito (0.4.0) | — |
| Twilight Zone, What You See..., Power Swap Banned | compra | feito pelo Builder | — |
| Defense Rebates Disabled | preço | feito pelo Builder | — |
| Dialogue Randomizer | língua local vira absurdo | feito (0.4.0): −2 no teste social | — |
| Submissive and Yeetable | subject comprado chega por Yeet | feito (0.4.0) | — |

## 5. Bindings

Regras gerais (`bindings/regras-gerais.md`): toda binding dá lealdade e amizade, a obediência segue o espírito da ordem, uma binding por vez (trocar devolve as expansões a 80%), Seal of Approval em todo subject comprado. No RPG, cada raiz é um meio de captura em combate com bônus; nenhuma expansão tem efeito.

| Árvore | Mecânica oficial | RPG | Etapa |
|---|---|---|---|
| Mystic Tattoo (13 opções) | tatuagens que dão efeitos de tier 4 a 10, temporárias, palavras | feito (0.6.0): selo em 72 horas, tatuagens de +10% a +25%; temporárias e palavras ficam narrativas | — |
| Shroud of Power (9) | capa de poder, partes separadas, elementos | feito (0.6.0): captura na hora, tier das shroud-bound, Elemental Shroud, Three-Piece Suit | — |
| Tormentor’s Toolbox (14) | Blackmail, Compliance, Hypno App, EVE Chip | feito (0.6.0): vigiar, chantagear, 5 Compliances; All Seeing Eye e Hypno App | — |
| Tempest Jewelry (14) | uma joia por dia, estoque, escudos, runas | feito (0.6.0): estoque diário, captura em 3 dias, Additional Stock, Luxury Goods, Designer Set; runas ficam narrativas | — |
| Tantric Arts (9) | Ressonância e Artes (Awareness, Summoning, Warding...) | feito (0.6.0): Ressonância, amarração pela estrela, Magic Focus; as outras Artes ficam para depois | 20 |
| Harmonic Union | em construção no documento | fora | — |
| Troca de binding com devolução a 80% | regras-gerais.md#uma-binding-por-vez | feito (0.6.0) | — |

## 6. Lures e Other Controls

| Grupo | Mecânica oficial | RPG | Etapa |
|---|---|---|---|
| Sensory Lures (5) e expansões | gatilhos por toque, comida, cheiro, voz, olhar | feito (0.7.0); expansões sexuais ficam fora | — |
| Other Lures (Bad Medicine, Don’t Stand So Close...) | gatilho por cuidar, ensinar, segredo, derrota | feito (0.7.0); Arlo e Stacy's Dad ficam fora (idade) | — |
| Space Truckin’ (14) | captura por atropelamento e isekai | fora (tom e escala); fica só na build | — |
| Apportation, Conjunction | — | feito | — |

## 7. Heritages

Regras gerais: raiz que se ativa, árvores Dragon, Lunarian, Machina e Theos, desconto por arquétipo, capstone em IMG. No RPG, as quatro raízes dão atributo e uma ação; as 44 expansões não fazem nada.

| Árvore | Mecânica oficial | RPG | Etapa |
|---|---|---|---|
| Dragon (11) | forma de dragão, Primal Element, Dragon Mark, Dragon Thrall | feito (0.8.0); a forma trocável em combate fica para depois | 12 |
| Lunarian (12) | Glamour, formas Maiden/Mother/Crone, Coven, ilusões | feito (0.8.0); as formas trocáveis ficam para depois | 12 |
| Machina (12) | Spark, Material, Mechashift, Root Control | feito (0.8.0) | — |
| Theos (12) | Domain, Sacred Beast, Holy Symbol, avatares, fé | feito (0.8.0); Family Bonds, Not Blood-Related e Head of the Pantheon ficam fora (sexuais) | — |

## 8. Sanctuaries & Strongholds

| Parte | Mecânica oficial | RPG | Etapa |
|---|---|---|---|
| Demiplane (Pocket Space ... Grand Manor, Rainbow Bridge) | casa, treino, oficina, portais para mundos visitados | feito (0.8.0); Warehouse District e os planetas ainda não | 20 |
| Shipwright (7) | Rides | feito (0.23.0): pedir Ride pelo app, prazos por grade, instalações próprias, forjas, tripulação, Ride inicial; o molde icônico de cada subject ainda não (o banco não tem veículos) | — |
| Sanctuary e Laws | Jurisdiction, Consequences | feito (0.35.0): invasor em casa perde um tier; seis Laws por tag de defesa, Tax Laws com multa, Reality acelera o treino; Rewards and Lobbying e Persistent Corruption ficam só na build | — |
| Stronghold (Citadel, Bastions, Devotion Points, temas) | base que cresce com a devoção do séquito | feito (0.14.0 e 0.36.0): Devotion, Commander, Layers, Gateways, Bastions, Tunnels, temas, Dungeon Core e as salas de Corruption; Size Increase fica só na build | — |

## 9. Outros perks

| Perk | RPG | Etapa |
|---|---|---|
| Exit Stage Left, We Will Meet Again, Pursued by a Bear | feito (viagem) | — |
| Body Tune-up, Everlasting Tune-up, Inexhaustible, Talent Sharing | feito | — |
| Mapper, Heart’s Compass, Bounty Tracker | feito (testes e exploração) | — |
| Warranty Plan, Express Delivery | feito (0.5.0) | — |
| Yeet, Yoink, Slightly Used | Yeet feito (0.4.0); Yoink é só de chargen; Slightly Used feito (0.33.0): 30% a menos, relação começa fria | — |
| Template Stacking I e II, Power Swap, Added Potential | feito (0.37.0): tier mínimo 4 e 5 no contractor; Power Swap no Séquito, com o preço pelo motor; habilidade local desperta com 5 treinos | — |
| Universal Calibration, Meta Shift, Blank Slate | feito (0.37.0): mais mundos no portal e primeiro encontro melhor; sacrifício semanal que desfaz a pior diferença do cânone; paralelo intocado de mundo visitado | — |
| Target Tracker, Paper Trail, Memoria, Bifurcation, Pattern Collection | feito (0.37.0): rastreio dos conhecidos com rotina, +1 em testes sociais e administrativos, Duas formas para Dragon e Polymorph; Memoria não se descreve; Pattern Collection fica na build (o banco não tem veículos icônicos) | — |
| Calibrations de sexo e fertilidade, Pregnant Pause, Eugenic, Adoption | fora (tom) | — |

## 10. Regras adicionais

| Regra | RPG | Etapa |
|---|---|---|
| R.I.P. (72 horas para reviver o contractor) | feito (0.5.0): prazo, lista de quem ressuscita, ressurreição automática; o Executor de Only Followers fica de fora | — |
| Filhos (Offspring) | fora (tom) | — |
| Sistema elemental (12 elementos) | feito (0.36.0): opostos na luta (Elemental e Prismatic Shroud, inimigos com elemento) e temas do Stronghold | — |
| PvP e Eye Orbs | feito (0.24.0): outros contractors gerados, com séquito do banco e valor dentro da margem; sem trocas de séquito nem partidas combinadas | — |

---

## O que o RPG já tem e não vem do catálogo

Mapas, períodos do dia, campanhas por mundo, combate por turnos com tags e Defenses, afinidade por pessoa, missões geradas, portal, diário e saves. Esses sistemas são a base em que as etapas acima se apoiam.
