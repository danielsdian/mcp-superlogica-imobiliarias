# Levantamento do TDQS no Glama

Roteiro para repetir, a cada release, a revisão das notas do [Glama](https://glama.ai) nos quatro conectores: `mcp-superlogica-imobiliarias`, `mcp-whatsapp`, `mcp-google-contatos` e `mcp-scaza`.

## Fontes

| Fonte | Login | O que traz | Automação |
| --- | --- | --- | --- |
| `https://glama.ai/mcp/servers/danielsdian/<repo>/score` | não | nota e quatro dimensões do servidor, links das ferramentas | leitura sob demanda |
| `.../<repo>/tools/<nome>` | não | seis dimensões da ferramenta, cada uma com comentário | leitura sob demanda |
| `.../<repo>/admin/tdqs` | sim | todas as ferramentas numa tela, com a média; o seletor **Release** mostra as notas e os comentários de releases anteriores | leitura sob demanda |
| `https://tdqs.dev/spec` e `/dimensions` | não | pesos, fórmulas e parte das âncoras de nota | leitura sob demanda |
| [API do Glama](https://glama.ai/mcp/reference), `GET /v1/servers/{namespace}/{slug}` | chave (`Bearer`) | só o `qualityScore` do servidor, sem dimensões nem notas por ferramenta (conforme o OpenAPI; não testada com chave) | possível |
| [tdqs.dev](https://tdqs.dev), via [`tdqs.yml`](../.github/workflows/tdqs.yml) | `TDQS_API_KEY` | nota por ferramenta e dimensão, com comparação | já automatizada: cada repositório tem o seu `tdqs.yml` |

As notas do tdqs.dev não são as do Glama: não compare uma com a outra.

Não há script que colete as páginas do Glama. Os [termos](https://glama.ai/policies/terms-of-service) proíbem raspagem para obter o que a API controla; use o prompt abaixo, num agente com navegador, sob demanda.

## Como escrever as descrições

Detalhar vale mais que encurtar. Não corte informação que muda o uso (paginação, erros, precedência entre parâmetros, o que volta) para ganhar nota em Conciseness. Só entra fato conferido no código ou numa leitura real.

O TDQS não fixa número de caracteres: Conciseness (10% da nota da ferramenta no tdqs.dev) cobra que cada frase tenha função e que o essencial venha primeiro. O teto dos testes é de 2.000 caracteres por descrição, uma trava de segurança, porque há relatos de que o Claude Code corta a descrição em 2.048. Perto do teto, leve detalhe de parâmetro para o `describe()` do esquema, sem perder informação. O orçamento da listagem no teste conta só os esquemas.

## Prompt

```text
Faça o levantamento do TDQS no Glama dos MCPs danielsdian/mcp-superlogica-imobiliarias,
mcp-whatsapp, mcp-google-contatos e mcp-scaza, para a release que acabei de publicar.

1. Em cada servidor, abra /score (ou /admin/tdqs, se eu já fiz o login no navegador).
   Anote a nota e as dimensões do servidor. Confirme que a avaliação é da release nova;
   se ainda for da anterior, diga isso e pare nesse servidor.
2. Abra cada ferramenta e leia o comentário de toda dimensão, inclusive as com nota 5,
   que mostram o que manter e repetir. Só a nota ou o resumo da ferramenta não basta.
   Diga quantos comentários leu (com 5 e abaixo de 5) e quais não abriram.
3. Compare com a tabela "Rodadas" de docs/tdqs-glama.md e anote a menor nota de ferramenta
   de cada servidor. Se a nota de uma ferramenta caiu, abra a mesma ferramenta na release
   anterior pelo seletor Release do /admin/tdqs e compare os dois comentários.
   Comece a correção pela ferramenta de menor nota.
4. Para cada recomendação, confira no código ou numa leitura real (nunca escrita) antes
   de mudar a descrição. Não invente comportamento. Prefira descrições detalhadas, com o
   essencial primeiro: não corte informação para subir Conciseness. Descarte o que o conector não sabe
   (autenticação, limite de taxa). Em Parameters, só acrescente o que o schema não traz
   (ver "O que mexe na nota").
5. Rode os checks da stack (npm run check; pytest e Ruff no WhatsApp) e abra um PR em
   rascunho por repositório, só onde houver mudança.
6. Acrescente a rodada na tabela "Rodadas", atualize "O que mexe na nota" com o que os
   comentários mostrarem de novo (separando observado de inferido) e relate antes e depois
   por servidor.
```

## Como a nota é calculada

Publicado em [tdqs.dev](https://tdqs.dev/spec), lido em 29/12/2026. Pode mudar: confira o
[changelog](https://tdqs.dev/changelog) se a conta deixar de fechar.

- **Ferramenta:** média ponderada de Purpose (25%), Usage Guidelines (20%), Behavior (20%),
  Parameters (15%), Conciseness (10%) e Completeness (10%), de 1 a 5, com uma casa decimal.
- **Letras:** A a partir de 3,5; B, 3,0; C, 2,0; D, 1,0.
- **Qualidade das definições:** `0,6 × média + 0,4 × menor nota` das ferramentas. Uma ferramenta fraca
  puxa o servidor inteiro.
- **Coerência:** média das quatro dimensões do servidor (desambiguação, nomes, quantidade de
  ferramentas, completude).
- **Nota do servidor:** `0,7 × qualidade + 0,3 × coerência`.

Segundo a especificação, cada nota é arredondada para uma casa, meio para cima, inclusive a
qualidade antes de entrar na nota do servidor, e a média usada é a exata, não a exibida.

As notas de servidor vistas em 29/12 não seguem isso à risca: elas fecham quando a conta usa a média
exibida (uma casa) e arredonda a qualidade (ERP 4,1; WhatsApp 0.12.3 4,6 e 0.12.4 4,8; Google
Contatos 4,8; Scaza 4,5). Com a média exata, Google Contatos e WhatsApp 0.12.4 dariam 4,7.

Regras por dimensão publicadas:

| Dimensão | Regra |
| --- | --- |
| Purpose | 5 pede verbo e recurso específicos e a diferença para as ferramentas vizinhas; sem a diferença, 4; vago, 3; só repetir o nome, 2 |
| Usage Guidelines | 5 pede quando usar, quando não usar e a alternativa pelo nome; contexto claro sem exclusões, 4; uso implícito, 3; sem orientação, 2 |
| Behavior | julgada em relação às anotações; contradizê-las dá 1 |
| Parameters | com mais de 80% do esquema descrito, a base é 3; sem parâmetros, 4; abaixo de 50%, a descrição precisa compensar |
| Conciseness | cada frase com função e o essencial primeiro; repetir o esquema não conta; descrição curta demais também perde |
| Completeness | proporcional à complexidade; com esquema de saída presente e não vazio, a descrição não precisa explicar o retorno; se o esquema não descreve os campos, mantenha o retorno nela |

Descrição vazia dá 1 em tudo. Toda dimensão abaixo de 3 é registrada como *smell*. O tamanho não
tem regra própria: só pesa por Conciseness.

## O que mexe na nota

Aprendizados das rodadas de 28 e 29/12/2026. O que está em "Observado" foi visto nas telas e nos
comentários do Glama; o que está em "Inferido" é leitura nossa e pode estar errado.

### Observado na ficha da ferramenta

São seis dimensões: Behavior, Conciseness, Completeness, Parameters, Purpose e Usage Guidelines. O
resumo da ferramenta não basta: o motivo de cada nota só aparece no comentário da linha expandida.

Em 29/12/2026 foram lidos os 300 comentários das 50 ferramentas dos quatro conectores, 202 deles com
nota 5. A tabela é dessa leitura.

Na tarde do mesmo dia, depois das correções, foram relidos 294 dos 300 comentários das releases ERP
0.1.21, WhatsApp 0.12.5, Scaza 3.0.4 e Google Contatos 3.0.4. A ferramenta com média 5,0 não foi
aberta, e as seis notas dela contam como 5. Ficaram 82 abaixo de 5. Ferramentas com 5 em cada
dimensão: Purpose 50, Usage Guidelines 49, Completeness 49, Conciseness 36, Behavior 30 e
Parameters 4.

| Dimensão | Ferramentas com 5 | O que os comentários com 5 citam | O que os comentários abaixo de 5 citam |
| --- | --- | --- | --- |
| Purpose | 50 de 50 | verbo, recurso e escopo; o que volta; a ferramenta vizinha ou o que ela não faz | (nenhum) |
| Usage Guidelines | 47 de 50 | a alternativa e a condição que leva a ela; quando não usar; de onde vem o id; o passo seguinte | falta dizer quando não usar, mesmo com a alternativa nomeada |
| Completeness | 45 de 50 | o que o esquema e as anotações não dizem: como saber que acabou, filtro não aplicado, ferramenta vizinha | falta de ordem ou de volume numa lista sem paginação; parâmetro opcional ou não em cada modo |
| Conciseness | 33 de 50 | cada frase com um fato; o essencial primeiro, depois o comportamento e as alternativas | tom telegráfico, ";" em cadeia, o que o esquema já diz repetido, frase quebrada no meio da linha |
| Behavior | 23 de 50 | além das anotações: parada da paginação, total e ordem ausentes, corte e o que sobra, padrão aplicado, limite que faz falhar, filtro feito no conector, campo que nunca volta, erro visto | autenticação, limite de taxa, erro para id inexistente, volume do resultado |
| Parameters | 4 de 50 | como o valor é interpretado e como um parâmetro muda o efeito de outro | parâmetro sem nada além do esquema |

Detalhes vistos nos comentários:

- **Behavior:** autenticação e limite de taxa o conector não sabe; não entram na descrição.
- **Conciseness:** descrições longas tiraram 5. Três comentários do WhatsApp descontaram quebras de linha
  no meio da frase. No código, as descrições daquele conector são docstrings quebradas em cerca de 120
  colunas, e a quebra vai junto.
- **Completeness:** vários comentários dizem que, com esquema de saída, o retorno não precisa ser
  descrito.
- **Parameters:** com o esquema 100% descrito, o comentário parte de 3; ferramenta sem parâmetros parte
  de 4. Os quatro 5 explicam a interpretação do valor: com 6 dígitos ou mais o texto é lido como
  telefone, e com menos, como parte do nome; um parâmetro faz o conector ler tudo, filtrar e paginar com
  total; outro é ignorado pela API; o texto vai codificado no link.
- **Behavior, o que não acontece:** `ler_conversa` do WhatsApp perdeu um ponto por não dizer se a
  leitura marca a conversa como lida.
- **Conciseness, repetições:** contaram a restrição dita duas vezes (`preparar_resposta`, grupos), a
  frase que repete o que o resumo já disse (`ler_conversa`, autor), o exemplo que está no esquema
  (`listar_fornecedores`) e o teste narrado em vez da regra (`listar_despesas_imoveis_vagos` e
  `detalhar_vistoria`).
- **Usage Guidelines:** o único desconto foi em `preparar_resposta`, por não dizer com que ferramenta
  ler a conversa antes.

### Observado no histórico das releases

Em 29/12/2026 foram lidas, pelo seletor **Release**, as avaliações de todas as releases avaliadas:
20 do ERP (Glama 0.1.0 a 0.1.19), 13 do WhatsApp, 7 da Scaza e 8 do Google Contatos. Definições
iguais compartilham a avaliação, então cada avaliação diferente foi lida uma vez.

Média das ferramentas, com a menor nota entre parênteses, nas releases em que mudou:

| Conector | Evolução |
| --- | --- |
| Superlógica ERP | 0.1.0: 3,3 (2,1); 0.1.1: 4,3 (3,9); 0.1.4: 4,4 (3,5); 0.1.5: 4,6 (4,3); 0.1.11: 4,7 (4,3); 0.1.17: 4,6 (3,5); 0.1.19: 4,7 (4,3) |
| WhatsApp | 0.1.0: 4,5 (4,1); 0.8.2: 4,7 (4,4); 0.9.1: 4,8 (4,6); 0.12.0: 4,7 (4,5); 0.12.1: 4,8 (4,6); 0.12.4: 4,9 (4,8) |
| Scaza | 0.1.0: 3,6 (3,0); 2.0.0: 4,6 (4,3); 3.0.1: 4,6 (4,5); 3.0.3: 4,6 (4,4) |
| Google Contatos | 0.1.0: 4,6 (4,5); 0.1.1: 4,5 (4,1); 2.4.1: 4,5 (4,2); 3.0.1: 4,8 (4,6); 3.0.3: 4,8 (4,7) |

O que derrubou a nota:

- **Documentar o que não é parâmetro:** `listar_vistorias` citou o filtro `fl_status_vis`, que não
  estava no esquema, e foi a 3,5, com 3 em Behavior, Completeness e Usage Guidelines (ERP 0.1.17).
- **Cortar filtros e limites:** sem a frase sobre o filtro por status e a paginação até 500 por
  página, `listar_imoveis` caiu para 3,5, com Behavior 2 (ERP 0.1.4).
- **Citar um campo sem dizer o que é:** `consultar_saldo_caixa` citou `dt_ordenacao` e perdeu em
  Conciseness e Completeness (ERP 0.1.17). Explicado como a data que volta, virou elogio (0.1.18).
- **Frase nominal, sem verbo:** Purpose 2 ou 3 nas primeiras releases.
- **Texto telegráfico, ";" em cadeia, parênteses encadeados e jargão:** Conciseness 4.
  `listar_pessoas` foi de 4,3 para 4,7 na reescrita que tirou "vão juntos a ela" (ERP 0.1.9).
- **Parágrafo que começa com nome de parâmetro em minúscula** ("dias olha só a data..."): um
  comentário leu como erro de pontuação (WhatsApp 0.12.4).
- **Tirar uma alternativa:** sem a frase "use `atualizar_item_vistoria`", Usage Guidelines de
  `detalhar_vistoria` caiu de 5 para 4 (ERP 0.1.2). A ferramenta citada nem existia e a versão com
  ela tinha tirado 4,6: o Glama não confere os nomes, então confira antes de publicar.

Na releitura do ERP 0.1.20 e do WhatsApp 0.12.4, os descontos de Conciseness citaram parágrafo único
com frases ligadas por ";", parágrafo que mistura regra de parâmetro com instrução de entrega e frase
longa demais. No ERP, o extrato tirou 3 em Parameters porque a descrição quase só repetia o esquema.

O que subiu a nota:

- **Dizer o resultado de cada modo de chamada:** `listar_despesas_contrato` tinha 2,5 na 0.1.0 e 3,6
  na 0.1.18; foi a 5,0 na 0.1.19, ao descrever o que volta em cada combinação de parâmetros, o que a
  API ignora e as ferramentas vizinhas.
- **Exclusão explícita com a alternativa:** "para imóveis use `listar_imoveis_scaza`" levou Usage
  Guidelines de `listar_cadastros_scaza` a 5.
- **Juntar as frases quebradas:** no WhatsApp 0.12.4, com o mesmo texto, os descontos por quebra de
  linha sumiram; a média foi de 4,8 para 4,9 e a menor nota de 4,6 para 4,8.

O avaliador varia, então não conclua de um ponto em uma dimensão:

- `listar_mensagens_recentes` (WhatsApp) foi de 4,9 para 4,5 na 0.12.0, com Parameters e Behavior
  menores, sem mudar descrição nem parâmetros: só o esquema de saída ganhou um campo.
- `listar_conversas` (WhatsApp) perdeu um ponto em Conciseness na 0.12.4, por enumerar os campos de
  retorno, com o mesmo texto que antes tirava 5.
- `listar_inconsistencias_scaza` tinha Behavior 5 na 3.0.1 e, com conteúdo quase igual, 3 na 3.0.3, por
  não falar de ordem nem de paginação.
- O WhatsApp 0.12.5 mudou quase só a divisão em parágrafos e a redação de algumas frases. A média foi
  de 4,9 para 4,8 e a menor nota de 4,8 para 4,6; no servidor, Disambiguation foi de 4 para 5.

### Observado na nota do servidor

- São desambiguação, nomes, quantidade de ferramentas e completude, além da letra e da nota. Ela anda
  separada da média das ferramentas: no ERP, a média foi de 4,6 para 4,7 e a nota ficou em A 4,1.
- **Tool Count:** o comentário cita as 33 ferramentas do ERP, com pares parecidos separados por rota.
  Os conectores com 4, 5 e 8 ferramentas tiraram 5.
- **Completeness:** o comentário cita a superfície só de leitura, sem criar, alterar ou excluir.
- **Ferramenta desligada por padrão não é avaliada:** o Glama avaliou 8 ferramentas no WhatsApp
  (sem `ver_midia` e `transcrever_audios`) e 4 no Google Contatos (sem as de escrita). O comentário
  de Completeness do WhatsApp diz que não há como ver mídia.
- **Frase de finalidade cria expectativa:** na Scaza, `listar_inconsistencias_scaza` diz "para
  corrigir cadastros", e Completeness descontou por não haver ferramenta que corrija.
- A nota pode variar sem mudança nas ferramentas: de 28 para 29/12, com os mesmos 33 nomes, Naming
  foi de 5 para 4 e Tool Count de 3 para 2. No ERP 0.1.20, ainda com os mesmos nomes, Tool Count
  voltou a 3 e Disambiguation caiu de 4 para 3.

### Observado sobre a releitura

- `/admin/tdqs` mostra a release avaliada e a data de publicação dela; `/admin/releases`, a lista, com
  hora, e a opção Auto-Release. A página pública mostra "Scored <data e hora>", que precisa ser
  posterior à publicação da release.
- A numeração do Glama pode não ser a da tag: no ERP, `superlogica-erp-v0.19.4` apareceu como 0.1.19.
  Nos outros três, o número é o da tag. Depois da 0.19.6, a tag do ERP passa a ser `vX.Y.Z`, para o
  Glama usar o mesmo número (inferido: ele só aproveita tags sem prefixo).
- A demora varia: em 29/12, no primeiro levantamento (~04:50 UTC), só o ERP tinha a release nova. A
  página pública dos outros três marcou depois "Scored" às 05:00 (WhatsApp) e 05:10 UTC (Google Contatos
  e Scaza). Se a release não estiver lá, anote isso e releia depois, sem comparar a nota antiga.
- A tela diz que definições iguais compartilham a mesma avaliação.
- Nas releases da tarde de 29/12, publicadas entre 16:00 e 16:17 UTC, a nota saiu entre 16:15 (Google
  Contatos) e 17:40 UTC (Scaza).

### Inferido

- Uma ordem que atende as seis dimensões: o que a ferramenta faz e devolve; como o resultado se comporta
  (parada, corte, ordem, padrão, o que é ignorado); como o valor de cada parâmetro é interpretado; quando
  usar outra. Frases completas, uma por fato, sem quebrar a frase no meio da linha.
- Tool Count e Completeness do servidor não mudam só com texto: pedem menos ferramentas ou a escrita
  exposta. A escrita vem desligada por padrão, o que provavelmente explica o comentário de somente
  leitura. Nenhuma das duas mudanças se justifica só pela nota.
- Um ponto de diferença numa dimensão do servidor, sem mudança nas ferramentas, pode ser variação do
  avaliador.

### O que os comentários ainda apontam

Candidatas vistas na tarde de 29/12, ainda não aplicadas. Tire daqui o que entrar numa release.
Todas estão em PR desde a mesma tarde: danielsdian/mcp-whatsapp#64, danielsdian/mcp-scaza#52 e #299
neste repositório.

| Onde | Ajuste | Conferido em |
| --- | --- | --- |
| WhatsApp, `ler_conversa` | dizer que a leitura não marca a conversa como lida; tirar a repetição sobre o autor | a ponte não chama `MarkRead` (teste `TestSemChamadasDeEnvio`) |
| WhatsApp, `preparar_resposta` | dizer a restrição de grupos uma vez só; indicar `ler_conversa` para ler antes | descrição atual |
| WhatsApp, `listar_conversas_sem_resposta` | separar o parágrafo sobre `dias` e `limite` | descrição atual |
| Scaza, `listar_inconsistencias_scaza` | dizer que o conector não altera cadastros | conector só de leitura |
| ERP, `listar_despesas_imoveis_vagos` e `detalhar_vistoria` | dizer a regra sem narrar o teste | a condição foi vista só em teste: não afirmar além disso |
| ERP, `listar_fornecedores` | tirar o exemplo `nome:Silva` repetido do esquema | esquema do parâmetro `pesquisa` |

No ERP, o que mais pesa na nota do servidor são as dimensões de estrutura (Tool Count 2,
Disambiguation 3, Completeness 3), que o texto não resolve.

## Lições aprendidas

Estas lições vêm do que já foi tentado nas rodadas. São cuidados ao escrever e revisar, não regras do
Glama.

### Ao levantar

- **Leia o comentário, não só a nota.** A linha precisa estar expandida: é nela que está o motivo.
- **Não conclua de um ponto.** O avaliador varia com o mesmo texto e com os mesmos nomes de ferramenta.
- **Não persiga o que texto não resolve:** autenticação e limite de taxa em Behavior, Tool Count e
  Completeness do servidor, e Parameters na base quando o esquema já descreve tudo.

### Ao escrever

- **Confira numa leitura real, além do código.** A leitura do extrato do caixa mostrou a linha "Saldo
  anterior", que conta no total, e o sinal dos valores. Nada disso estava na descrição.
- **Diga a condição de cada afirmação.** "A primeira linha é o saldo anterior" só vale na página 1 e com
  `tipo=todos`; a revisão do PR pegou a falta da página.
- **Confira o que cada modo devolve.** Em `listar_cadastros_scaza`, os tipos de conta trazem `situacao`
  e os grupos, `ativo`; a descrição dizia situação para os dois.
- **Um assunto por parágrafo, em frases inteiras.** Frases ligadas por ";", parágrafo único que mistura
  regra de parâmetro com instrução de entrega e fragmentos telegráficos custaram Conciseness. Um
  parágrafo não começa com nome de parâmetro em minúscula.
- **Repetir o esquema não sobe Parameters.** Acrescente como o valor é interpretado ou o que volta.

### Ao servir a descrição

- **Olhe o texto como o cliente o recebe, não como está no código.** A quebra de linha das docstrings do
  WhatsApp chegava ao cliente (hoje `_descricao()` junta cada parágrafo), e um aviso acrescentado por
  código no Google Contatos ficou colado no último parágrafo.
- **Teste local do SBOM:** falha se o `node_modules` estiver atrás do `package-lock.json`; o CI instala o
  do lock.

## Rodadas

Notas do Glama. Dimensões do servidor na ordem: desambiguação, nomes, quantidade de ferramentas, completude.

| Data | Servidor | Release | Média das ferramentas | Menor nota | Servidor | Dimensões | Comentários abaixo de 5 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-28 | Superlógica ERP | 0.1.18 | 4,6 | 3,6 | A 4,1 | 4 / 5 / 3 / 3 | 84 |
| 2026-12-28 | WhatsApp | 0.12.2 | 4,8 | 4,6 | A 4,6 | 4 / 5 / 5 / 4 | 16 |
| 2026-12-28 | Google Contatos | 3.0.2 | 4,8 | 4,6 | A 4,6 | 5 / 4 / 4 / 4 | 8 |
| 2026-12-28 | Scaza | 3.0.2 | 4,6 | 4,5 | A 4,4 | 4 / 5 / 4 / 3 | 17 |
| 2026-12-29 | Superlógica ERP | Glama 0.1.19 (erp 0.19.4) | 4,7 | 4,3 | A 4,1 | 4 / 4 / 2 / 3 | 66 |
| 2026-12-29 | WhatsApp | 0.12.3 | 4,8 | 4,6 | A 4,6 | 4 / 5 / 5 / 4 | 12 |
| 2026-12-29 | Google Contatos | 3.0.3 | 4,8 | 4,7 | A 4,8 | 5 / 5 / 5 / 4 | 7 |
| 2026-12-29 | Scaza | 3.0.3 | 4,6 | 4,4 | A 4,5 | 4 / 5 / 5 / 4 | 13 |
| 2026-12-29 | WhatsApp | 0.12.4 | 4,9 | 4,8 | A 4,8 | 4 / 5 / 5 / 4 | 11 |
| 2026-12-29 | Superlógica ERP | Glama 0.1.20 (erp 0.19.5) | 4,7 | 4,4 | A 4,2 | 3 / 4 / 3 / 3 | 61 |
| 2026-12-29 | Superlógica ERP | Glama 0.1.21 (erp 0.19.6) | 4,8 | 4,6 | A 4,3 | 3 / 5 / 2 / 3 | 55 |
| 2026-12-29 | Google Contatos | 3.0.4 | 4,8 | 4,7 | A 4,7 | 5 / 4 / 5 / 4 | 6 |
| 2026-12-29 | WhatsApp | 0.12.5 | 4,8 | 4,6 | A 4,7 | 5 / 5 / 5 / 4 | 12 |
| 2026-12-29 | Scaza | 3.0.4 | 4,8 | 4,6 | A 4,6 | 4 / 5 / 5 / 4 | 9 |
