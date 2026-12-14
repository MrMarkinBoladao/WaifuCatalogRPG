# Interpretador de ações em texto livre

O jogador pode escrever o que quer fazer ("vou me esconder atrás das caixas e ouvir a conversa", "pede pra Wiz usar magia na porta", "ir pro mercado", "atacar o maior") em vez de apertar um botão. O interpretador (`fonte/interpretador.js`) lê a frase e devolve **interpretações ordenadas por confiança**. Ele não executa nada: a interface mostra o que vai acontecer e pede confirmação. Quando há dúvida, devolve várias opções para o jogador escolher.

É **local e offline**: sinônimos, gírias, contrações e as regras do jogo, sem LLM. Não existe LLM conectada e o código não finge que existe. Há uma interface de provedor para um provedor futuro (veja [Provedores](#provedores)), sempre opcional.

## API

```js
normalizarTextoLivre(texto) → 'vou para o mercado'
interpretarTexto(texto, contexto, dadosDoInterpretador) → { texto, normalizado, opcoes, ambiguo, entendido }
conferirInterpretacao(resultado, contexto, dadosDoInterpretador) → o mesmo formato, só com o que existe no contexto
validarDadosDoInterpretador(dados, { tagsDeLugar, abordagens }) → [erros]
provedoresDeInterpretacao, registrarProvedor(provedor), removerProvedor(id)
interpretarComProvedores(texto, contexto, dados, { permitidos: [ids] }) → Promise do resultado, com `provedor`
```

`dadosDoInterpretador` é `dados.jogo.interpretador` (o JSON de `dados/interpretador.json`); o objeto de dados inteiro também serve.

### Contexto

Um objeto simples que a interface monta com o estado do jogo (o interpretador nunca lê a build):

```js
{
  tela: 'base' | 'cena' | 'combate',
  lugarAtual: 'axel',
  lugares: [{ id, nome, tags }],
  sequito: [{ chave, nome, ativo, tags, apelidos? }],
  pessoasAqui: ['Luna'],
  escolhas: [{ indice, texto, teste?: { tipo, nome, chance } }],   // escolhasDaCena
  acoesDeCombate: [{ id, nome }],                                    // acoesDoAtor
  alvosDeCombate: [{ indice, nome, pv }],
  podeSeguirHistoria: true,
  missoes: [{ id, titulo }],
  contractor: 'nome'                                                  // opcional, só para as frases
}
```

### Resultado

```js
{
  texto, normalizado,
  opcoes: [{ acao, params, rotulo, explicacao, confianca, irreversivel, indisponivel? }],
  ambiguo,    // a 2ª opção está a 0,08 ou menos de confiança da 1ª
  entendido   // a 1ª opção tem confiança de 0,35 ou mais (e está disponível)
}
```

| `acao` | `params` | Executa com |
|---|---|---|
| `explorar` | — | `explorar` |
| `ir` | `lugar` | `irPara` |
| `descansar` | `ate?` (`amanha`, `manha`, `tarde`, `noite`: só informativo; o descanso vai sempre até a manhã seguinte) | `descansar` |
| `treinar` | — | `treinar` |
| `seguirHistoria` | — (com `indisponivel: true` quando `podeSeguirHistoria` é falso) | `seguirHistoria` |
| `conversar` | `chave`, `assunto?` | `conversarCom` |
| `abrir` | `tela` (`diario`, `mapa`, `sequito`, `missoes`, `inventario`, `enciclopedia`, `configuracoes`, `resumo`), `missao?` | a tela |
| `escolha` | `indice` | `escolherNaCena` |
| `combate` | `acao` (um id de `acoesDeCombate`, ou `automatico`), `alvo?` (o `indice` do alvo) | `acaoNoCombate` / `combateAutomatico` |
| `improvisar` | `tipo`, `modelo`, `companion?`, `pessoa?`, `abordagem?` | a interface ([Improvisos](#improvisos)) |
| `resumo` | — | o resumo |
| `ajuda` | — | a ajuda |

`irreversivel` é verdadeiro quando a ação decide algo que não volta atrás além de passar o tempo: escolha de cena, capturar e fugir no combate. `explicacao` diz em uma frase o que vai acontecer: `Escolha: “Esconder-se e ouvir” — teste Furtivo, 64% de chance.`

## Como funciona

1. **Normaliza** o texto: minúsculas, sem acento, sem pontuação, contrações expandidas (`pra` → `para`, `pro` → `para o`, `vc` → `voce`).
2. **Pontua classes** do léxico: cada intenção da base, cada tipo de teste, cada ação de combate, cada abordagem de persuasão, as palavras de tempo, as tags de lugar ("mercado", "taverna"), "o maior"/"o mais fraco", posições ("opção 2", "a terceira").
3. **Acha nomes**: lugares (nome ou id, tolerante a acento, artigo e erro pequeno de digitação), pessoas do séquito (nome, apelido, começo do nome: "yun" acha Yunyun), pessoas do lugar, alvos do combate, habilidades do combate, títulos de missão.
4. **Monta as opções conforme a tela:**
   - **Base:** intenções conhecidas. Lugar sem verbo também vale ("o castelo"), lugar por tag acha o lugar com a tag ("ir pro mercado"). Se o destino é onde o grupo já está, propõe explorar aqui. Sem intenção conhecida, propõe `improvisar` com o tipo de teste mais provável e o modelo de improviso que combina com as tags do lugar atual. Quem é citado com um pedido ("pede pra Wiz…") vira `companion` do improviso.
   - **Cena:** compara a frase com **cada escolha que existe**: palavras em comum (com radical e erro pequeno), conceitos em comum (os sinônimos do tipo de teste, de combate, de abordagem), o tipo de teste da escolha, a abordagem no nome do teste ("Social · Charme"), a companion citada, a posição, e a negação ("não pagar" não é "pagar"). Se nenhuma serve bem, `entendido` é falso e as opções são as escolhas mais parecidas. Nunca inventa escolha.
   - **Combate:** ação (só as de `acoesDeCombate`, mais `automatico`) e alvo por nome, "o maior"/"o mais fraco" (pelos PV), posição ou o único vivo. Alvo com 0 PV não é alvo.
   - Em qualquer tela: abrir telas, resumo e ajuda.
5. **Ordena** pela nota, converte a nota em confiança (`1 − 0,5^nota`), marca `ambiguo` e `entendido`. Sem entendimento, acrescenta a ajuda.

## O léxico (`dados/interpretador.json`)

| Campo | O que é |
|---|---|
| `contracoes` | Formas curtas e gírias que viram a forma longa antes de tudo. |
| `vazias` | Palavras que não contam na comparação de nomes e escolhas (artigos, "vou", "quero", "tentar"). |
| `intencoes` | Uma entrada por intenção da base e por tela: `{ acao, tela?, palavras }`. |
| `verbosDeAbrir` | "abre", "mostra", "quero ver": reforçam as intenções de abrir tela. |
| `pedidos` | "pede pra", "manda", "deixa": quem é citado vira quem tenta, e não com quem conversar. |
| `assunto` | "sobre", "a respeito de": o resto da frase vira `params.assunto`. |
| `testes` | Sinônimos por tipo de teste (os nove de `TIPOS_DE_TESTE`). |
| `combate` | Sinônimos por ação de combate (`atacar`, `defender`, `fugir`, `capturar`, `conjunto`, `automatico`, `habilidade`). |
| `abordagens` | `charme`, `logica`, `pressao`, `troca`, como em `dados/personalidades.json`. |
| `tempo` | `amanha`, `noite`, `tarde`, `manha` (nessa ordem de prioridade). |
| `alvos` | `maior` e `menor`. |
| `ordinais`, `marcadoresDeOpcao` | "segunda", "opção 2"; `-1` é o último. |
| `lugaresPorTag` | Palavras que apontam para uma tag de lugar ([`mundos.md`](mundos.md#tags-de-lugar)). |
| `improvisos` | Modelos de ação livre ([Improvisos](#improvisos)). |

Cada entrada de uma lista é:

- uma palavra (`"dormir"`), comparada com cada palavra da frase; palavras de 6 letras ou mais aceitam uma letra trocada ou invertida (8 ou mais, também uma a mais ou a menos);
- um radical terminado em `*` (`"escond*"` casa esconder, escondo, escondido);
- uma expressão com espaço (`"ouvir a conversa"`), que casa a sequência inteira e vale um pouco mais;
- qualquer uma com `^peso` no fim (`"grupo^0.5"`), para palavras de sentido fraco ou ambíguo.

Escreva com acento à vontade: tudo é normalizado. Prefira radicais para verbos (pegam todas as conjugações) e expressões para o que só faz sentido junto ("de fininho", "na surdina").

### Improvisos

Ação livre na base quando nenhuma intenção conhecida serve:

```json
{
  "id": "furtivo-ouvir-conversas",
  "tipo": "furtivo",
  "tags": ["taverna", "cidade", "mercado", "guilda"],
  "nome": "Ouvir conversas escondido",
  "palavras": ["ouvir", "escutar", "conversa"],
  "dificuldade": 4,
  "texto": "{companion} se esconde num canto de {lugar} para ouvir as conversas ao redor.",
  "sucesso": "Ninguém nota {companion}, e uma das conversas era exatamente a que importava.",
  "falha": "Alguém repara em {companion} e muda de assunto na hora.",
  "efeito": { "pista": true }
}
```

- `tags`: o modelo só serve em lugar com uma dessas tags; vazio = qualquer lugar. Todo tipo de teste tem um modelo de tags vazias (o validador cobra).
- `palavras`: puxam este modelo entre os do mesmo tipo e lugar.
- `dificuldade`: como nas situações ([`situacoes.md`](situacoes.md#testes)): número de 3 a 6 nos testes de base 3, expressão com `dr` nos de base tier.
- Marcadores: só `{companion}`, `{contractor}` e `{lugar}`.
- `efeito`: um só, aplicado no **sucesso**; a falha não tem efeito. Só estes, todos pequenos e nenhum irreversível (`EFEITOS_DE_IMPROVISO`):

| Efeito | Valores | O que faz |
|---|---|---|
| `xp` | inteiro de 1 a 10 | Experiência para quem tentou. |
| `creditos` | `"dr"`, `"dr/2"` ou inteiro de 1 a 10 | Créditos, como o efeito `creditos` das situações (o texto dá o motivo). |
| `curar` | inteiro de 5 a 25 | Cura essa porcentagem da vida máxima de todos. |
| `afinidadeLocal` | inteiro de 1 a 3 | Boa vontade do lugar: por exemplo, reputação com a facção do lugar; sem facção, nada. |
| `relacao` | `{ "quem": "companion", "amizade" \| "confianca" \| "respeito": 1 a 3 }` | Como o efeito `relacao` das situações, para quem tentou. |
| `pista` | `true` | Uma linha no diário com a descoberta (o texto do sucesso); o jogo pode usá-la como dica do lugar. |

## Provedores

O interpretador local é o padrão e **o único que vem no jogo**. Nenhum provedor remoto vem no jogo, o módulo não tem código de rede, e nenhuma chave de API vai no código ou na página.

Um provedor futuro se encaixa assim:

```js
registrarProvedor({
  id: 'meu-provedor',
  nome: 'Nome que o jogador vê',
  local: false,
  async interpretar(texto, contexto) { return { entendido, opcoes: [...] }; }, // mesmo formato
});
interpretarComProvedores(texto, contexto, dados, { permitidos: ['meu-provedor'] });
```

- **Opcional e com consentimento.** Um provedor só é consultado se o id estiver em `permitidos`, que a interface preenche quando o jogador liga o provedor de forma explícita (e pode desligar). Sem isso, é sempre o local. O jogo funciona inteiro sem provedor nenhum.
- **Sem chave no código.** Um provedor remoto traria a própria configuração, digitada pelo jogador e guardada só no aparelho dele; nada disso entra neste repositório nem na página montada.
- **Só o necessário sai.** O provedor recebe o texto e uma cópia dos campos documentados do contexto (lugares, séquito, escolhas…), nunca a build nem a partida.
- **Conferido antes da tela.** O que o provedor devolve passa por `conferirInterpretacao`: some qualquer opção com ação desconhecida, escolha, lugar, pessoa, alvo, ação de combate, tela ou modelo de improviso que não existe no contexto.
- **Falhou, vale o local.** Erro ou "não entendi" do provedor devolvem o resultado local.

## Limitações conhecidas

- É léxico, não compreensão: frases longas com várias ações ("me escondo e depois ataco") viram a ação de maior peso; o interpretador não encadeia ações.
- A negação é simples: só "não" pesa, e só na comparação com escolhas de cena.
- Na base, "conversar" sem nome propõe as companions ativas (ambíguo) e uma tentativa social; pessoas do lugar (`pessoasAqui`) só aparecem como alvo de improviso social, não de `conversar` (que pede uma chave do séquito).
- "O maior"/"o mais fraco" usa os PV atuais do contexto, não o tier.
- Erro de digitação é tolerado em nomes de lugar e pessoa e em palavras longas do léxico; palavras curtas precisam vir certas.
- Português só. Nomes das opções do Waifu Catalog e de habilidades em inglês funcionam se estiverem no contexto (`acoesDeCombate`, `lugares`), mas o léxico de verbos é em português.
