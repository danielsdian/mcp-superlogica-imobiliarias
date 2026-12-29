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

Detalhar vale mais que encurtar. Não corte informação que muda o uso (paginação, erros, precedência entre parâmetros, o que volta) para ganhar nota em Conciseness ou para caber num limite; se o teste de tamanho estourar, aumente o limite no mesmo PR e diga por quê. Só entra fato conferido no código ou numa leitura real.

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
   de mudar a descrição. Não invente comportamento. Prefira descrições detalhadas: não
   corte informação por tamanho nem para subir Conciseness. Descarte o que o conector não sabe
   (autenticação, limite de taxa) e o que é teto da régua (Parameters com o schema já
   100% descrito).
5. Rode os checks da stack (npm run check; pytest e Ruff no WhatsApp) e abra um PR em
   rascunho por repositório, só onde houver mudança.
6. Acrescente a rodada na tabela "Rodadas" e relate antes e depois por servidor.
```

## Rodadas

Notas do Glama. Dimensões do servidor na ordem: desambiguação, nomes, quantidade de ferramentas, completude.

| Data | Servidor | Release | Média das ferramentas | Servidor | Dimensões | Comentários abaixo de 5 |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-28 | Superlógica ERP | 0.1.18 | 4,6 | A 4,1 | 4 / 5 / 3 / 3 | 84 |
| 2026-12-28 | WhatsApp | 0.12.2 | 4,8 | A 4,6 | 4 / 5 / 5 / 4 | 16 |
| 2026-12-28 | Google Contatos | 3.0.2 | 4,8 | A 4,6 | 5 / 4 / 4 / 4 | 8 |
| 2026-12-28 | Scaza | 3.0.2 | 4,6 | A 4,4 | 4 / 5 / 4 / 3 | 17 |
