# Levantamento do TDQS no Glama

Roteiro para repetir, a cada release, a revisão das notas do [Glama](https://glama.ai) nos quatro conectores: `mcp-superlogica-imobiliarias`, `mcp-whatsapp`, `mcp-google-contatos` e `mcp-scaza`.

## Fontes

| Fonte | Login | O que traz | Automação |
| --- | --- | --- | --- |
| `https://glama.ai/mcp/servers/danielsdian/<repo>/score` | não | nota e quatro dimensões do servidor, links das ferramentas | leitura sob demanda |
| `.../<repo>/tools/<nome>` | não | seis dimensões da ferramenta, cada uma com comentário | leitura sob demanda |
| `.../<repo>/admin/tdqs` | sim | todas as ferramentas numa tela, com a média | leitura sob demanda |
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
2. Abra cada ferramenta e leia o comentário de toda dimensão com nota abaixo de 5.
   Só a nota ou o resumo da ferramenta não basta. Diga quantos comentários leu e quais
   não abriram.
3. Compare com a tabela "Rodadas" de docs/tdqs-glama.md.
4. Para cada recomendação, confira no código ou numa leitura real (nunca escrita) antes
   de mudar a descrição. Não invente comportamento. Prefira descrições detalhadas, com o
   essencial primeiro: não corte informação para subir Conciseness. Descarte o que o conector não sabe
   (autenticação, limite de taxa). Em Parameters, só acrescente o que o schema não traz
   (ver "O que mexe na nota").
5. Rode os checks da stack (npm run check; pytest e Ruff no WhatsApp) e abra um PR em
   rascunho por repositório, só onde houver mudança.
6. Acrescente a rodada na tabela "Rodadas" e relate antes e depois por servidor.
```

## O que mexe na nota

Aprendizados das rodadas de 28 e 29/12/2026. O Glama não publica o critério completo nas páginas
lidas: o que está em "Observado" foi visto nas telas e nos comentários; o que está em "Inferido" é
leitura nossa e pode estar errado.

### Observado na ficha da ferramenta

São seis dimensões: Behavior, Conciseness, Completeness, Parameters, Purpose e Usage Guidelines. O
resumo da ferramenta não basta: o motivo de cada nota só aparece no comentário da linha expandida.

- **Behavior:** 5 quando a descrição diz como paginar e quando parar, o que é cortado, o que vem sem
  total ou sem ordem e o que a API ignora. Comentários com 4 citam autenticação, limite de taxa,
  comportamento em erro ou volume do resultado; autenticação e limite o conector não sabe.
- **Conciseness:** descrições longas tiraram 5 quando cada frase traz um fato e o essencial vem
  primeiro. Um comentário com 4 apontou frases telegráficas.
- **Completeness:** 5 quando há o critério de parada da paginação e a indicação da ferramenta vizinha.
- **Parameters:** com o schema 100% descrito, o comentário parte de 3. Chegou a 4 e a 5 quando a
  descrição acrescentou o que o schema não diz (efeito de um parâmetro sobre outro, padrão aplicado,
  parâmetro que a API ignora). Ferramenta sem parâmetros parte de 4.
- **Purpose:** 5 com verbo, recurso, escopo e o que a diferencia das vizinhas.
- **Usage Guidelines:** 5 quando nomeia a alternativa e quando não usar; 4 quando só diz para que
  serve.

### Observado na nota do servidor

- São desambiguação, nomes, quantidade de ferramentas e completude, além da letra e da nota. Ela anda
  separada da média das ferramentas: no ERP, a média foi de 4,6 para 4,7 e a nota ficou em A 4,1.
- **Tool Count:** o comentário cita as 33 ferramentas do ERP, com pares parecidos separados por rota.
- **Completeness:** o comentário cita a superfície só de leitura, sem criar, alterar ou excluir.
- A nota pode variar sem mudança nas ferramentas: de 28 para 29/12, com os mesmos 33 nomes, Naming
  foi de 5 para 4 e Tool Count de 3 para 2.

### Observado sobre a releitura

- `/admin/tdqs` mostra a release avaliada e a data de publicação dela; `/admin/releases`, a lista, com
  hora, e a opção Auto-Release. A página pública mostra "Scored <data e hora>", que precisa ser
  posterior à publicação da release.
- A numeração do Glama pode não ser a da tag: no ERP, `superlogica-erp-v0.19.4` apareceu como 0.1.19.
  Nos outros três, o número é o da tag.
- A demora varia: o ERP foi avaliado cerca de 20 minutos depois da release de 29/12; WhatsApp, Google
  Contatos e Scaza ainda não apareciam cerca de 45 minutos depois, com o Auto-Release ligado no
  WhatsApp. Se a release não estiver lá, anote isso e releia depois, sem comparar a nota antiga.
- A tela diz que definições iguais compartilham a mesma avaliação.

### Inferido

- Tool Count e Completeness do servidor não mudam só com texto: pedem menos ferramentas ou a escrita
  exposta. A escrita vem desligada por padrão, o que provavelmente explica o comentário de somente
  leitura. Nenhuma das duas mudanças se justifica só pela nota.
- Um ponto de diferença numa dimensão do servidor, sem mudança nas ferramentas, pode ser variação do
  avaliador.

## Rodadas

Notas do Glama. Dimensões do servidor na ordem: desambiguação, nomes, quantidade de ferramentas, completude.

| Data | Servidor | Release | Média das ferramentas | Servidor | Dimensões | Comentários abaixo de 5 |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-28 | Superlógica ERP | 0.1.18 | 4,6 | A 4,1 | 4 / 5 / 3 / 3 | 84 |
| 2026-12-28 | WhatsApp | 0.12.2 | 4,8 | A 4,6 | 4 / 5 / 5 / 4 | 16 |
| 2026-12-28 | Google Contatos | 3.0.2 | 4,8 | A 4,6 | 5 / 4 / 4 / 4 | 8 |
| 2026-12-28 | Scaza | 3.0.2 | 4,6 | A 4,4 | 4 / 5 / 4 / 3 | 17 |
| 2026-12-29 | Superlógica ERP | Glama 0.1.19 (erp 0.19.4) | 4,7 | A 4,1 | 4 / 4 / 2 / 3 | 66 |

Em 29/12/2026, o Glama ainda avaliava a release anterior do WhatsApp (0.12.2), do Google Contatos
(3.0.2) e do Scaza (3.0.2), por isso eles não têm linha nesta rodada.
