# Falas do séquito

As companions comentam o que acontece: abrem a cena, sugerem uma saída, comemoram ou lamentam o
resultado, falam antes e depois da luta, reagem quando alguém cai, conversam com o contractor e entre
si. O motor é `fonte/dialogos.js` (puro) e as falas moram em `dados/dialogos.json`. A ponte com a
Aventura (quem fala em cada entrada da conversa) é `fonte/narrativa.js`.

## O que decide a fala

1. **Momento:** `abertura`, `sugestao`, `sucesso`, `falha`, `antesDaLuta`, `depoisDaVitoria`,
   `depoisDaDerrota`, `aliadoCaiu`, `ferida`, `conversa`, `reencontro` e `lembranca`. Alguns têm
   subchave: a categoria da cena (abertura), o tipo de teste (sugestao, sucesso, falha), o tipo de
   reencontro ou de lembrança. `_todas` vale para qualquer subchave; `geral` é a reserva.
2. **Traço** da personalidade (`dados/personalidades.json`); `padrao` para quem não tem.
3. **Humor:** `ferida` (menos de 40% da vida), `distante` (média de amizade e confiança abaixo de 25, ou
   rivalidade 60+), `proxima` (média 65+), e `geral` para o resto.
4. **Quem está junto e o que o grupo viveu:** os marcadores `{outra}` (a outra companion presente),
   `{fato}` (a frase de um fato da [memória](memoria.md)), `{alvo}`, `{lugar}`, `{mundo}`,
   `{contractor}`. Fala com marcador sem valor não é escolhida, então uma fala de lembrança só sai quando
   há o que lembrar.

Quem comenta é escolhido por `quemComenta`: o traço que combina com o momento e com o teste
(`TRACOS_DO_MOMENTO`, `TRACOS_QUE_SUGEREM`: a competitiva antes da luta, a gentil depois da derrota),
sem repetir a mesma voz duas vezes seguidas. As últimas
falas ficam em `jogo.falasRecentes`, para não repetir a frase.

A variação vem de uma sorte derivada da sorte da partida, sem gastar a sequência principal: uma fala a
mais não muda o sorteio das lutas e das cenas.

## Conversas entre companions

`conversaEntreDuas` tem diálogos curtos por tipo de laço (`amigas`, `rivais`, `neutras`). Saem na abertura de
cenas calmas (calmaria ou de companion) quando há duas no grupo, e mexem pouco no laço (`laco`).

## Arcos

Cada traço tem três etapas (`arcos`), destravadas nas conversas com o contractor quando a média de
amizade e confiança chega a 25, 50 e 75. Cada etapa aparece uma vez, conta um pedaço da história da
companion em falas e mexe pouco na relação. Nunca em romance.

## Como escrever

- Fala em pt-BR, curta, no jeito da personagem, com palavras suas (nada copiado das obras).
- Sem romance e sem nada explícito. Humor `proxima` é carinho de amiga, não declaração.
- Escreva sem gênero para quem fala e para `{outra}`: o banco não diz se é ele ou ela.
- Depois de escrever: `npm test` (`testes/dialogos.test.mjs` confere momentos, traços, humores, marcadores e falas repetidas).
