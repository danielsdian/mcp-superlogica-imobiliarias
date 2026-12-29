# Regras do conector `superlogica-erp`

Valem para todos os arquivos desta pasta. As regras gerais (leitura e escrita separadas, máscara, sem segredos) estão no [`AGENTS.md`](../../AGENTS.md) da raiz.

## Onde está

| Caminho em `src/` | O que tem |
| :---- | :---- |
| `tools.ts`, `ferramentas/` | ferramentas de leitura (`imobiliaria.ts`, `financeiro.ts`; comuns em `comum.ts`, campos em `campos.ts`) |
| `client.ts` | rotas permitidas e cliente só de leitura |
| `relatorios/` | DRE e fluxo de caixa |
| `resumos.ts` | situação de imóvel e de pessoa |
| `escrita/` | escrita (`ferramentas.ts`, `catalogo.ts`) |

## APIs

- Duas APIs, os mesmos tokens (`app_token` e `access_token` no header): **Imobiliárias** (`https://apps.superlogica.net/imobiliaria/api`) e **Financeiro** (`https://api.superlogica.net/v2/financeiro`).
- Toda rota precisa estar em `READ_ONLY_PATHS` (Imobiliárias) ou `FINANCEIRO_PATHS` (Financeiro), em `src/client.ts`. O cliente só tem `get()` e `getFinanceiro()`; nunca acrescente outro verbo.
- Consulte a [especificação no SwaggerHub](https://portal.swaggerhub.com/apis/superlogicaimobi/superlogica-imobiliarias-api/1.0.0) antes de criar ou mudar parâmetros. Rotas fora dela (pessoas, cobranças) devem dizer isso no README do conector até serem conferidas com a API real.

## Armadilhas conhecidas

- **Datas:** a API só aceita **MM/DD/AAAA**; DD/MM dá erro 500. As ferramentas recebem DD/MM/AAAA ou AAAA-MM-DD e convertem com `toSuperlogicaDate()`.
- **Decimais:** a API usa ponto (`1850.00`). A escrita converte valores `VL_*`/`VALOR` com vírgula (`1.850,00`) com `decimalDaApi()`; a leitura aceita os dois com `valorNumerico()`.
- **Limite de requisições:** sem limite fixo por rota, mas o Cloudflare/WAF da Superlógica responde 429 ou 403 em rajadas, e o suporte recomenda de 5 a 10 chamadas simultâneas com 200 a 500 ms entre elas (22/12/2026). O cliente de leitura passa tudo pelo `Limitador` (`RITMO_PADRAO`: 4 simultâneas, 250 ms) e repete o GET barrado (`RETRY_SUPERLOGICA`, respeita `Retry-After`). Rotina em lote nova não precisa de pausa própria; não troque o cliente por `fetch` direto. A escrita não repete sozinha.
- **Formato:** a API Imobiliárias embrulha as listas em `{ status, session, data: [...] }`; a Financeiro devolve a lista direto. Todo `transform` deve usar `naLista()` para funcionar nos dois.
- **Paginação:** `pagina` e `itensPorPagina` não estão na spec. A API Imobiliárias não informa o total e corta `itensPorPagina` entre 50 e 100, conforme a rota (pedir 500 em `/manutencoes` devolve 50): para filtrar ou somar, use `todasPaginas` na ferramenta ou `buscarTodasPaginas()` (`src/paginas.ts`), que avança até a página incompleta. Algumas rotas ignoram a paginação (ex.: `/caixa`): pagine no conector com `transform: paginarLocalmente`. As rotas de detalhes de manutenção ignoram o `id` e devolvem tudo: filtre com `filtrarPor()`.
- **Filtros ignorados (API real, 28/12/2026):** `/manutencoes` ignora `id_imovel_imo`, `id_contrato_con` e `comStatus`; `/vistorias` ignora `id_contrato_con` e `fl_tipo_vis` (o nome do tipo vem em `pesquisa_vistoria`) e, sem `id`, não trouxe as finalizadas; `/despesas` ignora `id_contrato_con`, `dtInicio` e `dtFim` (o `id` funciona), embora o suporte diga que o período filtra pelo caixa; `/imoveisdespesa` ignora `id_imovel_imo` e `id` (use `ID_IMOVEL_IMO` e `idLancamento`).
- **Tamanho:** cada contrato tem mais de 160 campos. Mantenha `comDadosDos*=0` por padrão e `apenasColunasPrincipais=1` onde a rota aceitar.
- **Repasses (`/imoveisdespesa`):** filtros conferidos com a API real: `apenasNaoRepassadas=1`, `status` (pendentes, faturados, ativos), `SOMENTE_SEM_BOLETO=1`, `ID_IMOVEL_IMO`, `ID_CONTRATO_CON`, `ID_IMOVEL_SEM_CONTRATO` e `idLancamento`. `dtInicio`/`dtFim` filtram pela competência. `SOMENTE_PENDENTE_REPASSAR` não tem efeito: não use.
- **API Financeiro:** respeita `pagina` e `itensPorPagina`, mas só pagina se `pagina` vier (sem ela devolve tudo): envie sempre, como `paginaQuery()`. `/despesas` filtra por `flstatus` (0 todas, 1 liquidadas, 2 pendentes) e ignora `status`. Também: `apenasColunasPrincipais` não reduz `/cobranca` (182 campos por item): recorte com `selecionarCampos()` e remova tokens, cartão, Pix e XML com `removerCampos()`. `/caixa` com `contasCategorias` ignora a paginação; para despesas use `/despesas`. O relatório DRE (`/relatorios?id=111A`) volta vazio; o suporte indica `/relatorios/id/111A?render=json`, ainda não testado. `st_cgc_sac` guarda CPF ou CNPJ.
- **Relatórios calculados:** o DRE e o fluxo de caixa ficam em `src/relatorios.ts` (só reexporta) e `src/relatorios/` (`datas`, `coleta`, `fluxo`, `dre`, `ferramentas`), fora de `SUPERLOGICA_TOOLS`, porque cada ferramenta faz várias chamadas (o `/caixa` mês a mês, `/cobranca` e `/despesas` página a página, `/planocontas`). As datas das respostas também vêm em MM/DD/AAAA (`diaDaApi()`). O formato das apropriações (`comApropriacoes=1`) ainda não foi conferido com a API real.
- **Vistorias:** `/vistorias` ignora `id_imovel_imo`. Com `idImovel`, `listar_vistorias` lê todas as páginas, filtra no conector (`id_imovel_vis`, ou `id_imovel_imo` quando vier) e pagina, como `/manutencoes`; `consultar_situacao_imovel` faz o mesmo filtro. `fl_status_vis`: -2 invalidada, -1 excluída, 0 aguardando liberação, 1 pendente, 2 finalizada, 3 sincronizada, 4 pendente finalização, 5 recebendo dados.
- **Campos:** convenção `<tipo>_<nome>_<tabela>` (`st_` texto, `id_` identificador, `fl_` flag, `dt_` data, `vl_` valor). O código do imóvel na imobiliária é `st_identificador_imo`; a pessoa é `id_pessoa_pes`. CPF/CNPJ pode vir em `st_cnpj_pes`, e a máscara cobre isso pelo conteúdo.

## Escrita

- Fica em `src/escrita/` e é **desligada por padrão**. Não mova código de escrita para `client.ts` nem `tools.ts`: o cliente de leitura continua só com `get()` e `getFinanceiro()`.
- Operações com campos amigáveis ficam em `OPERACOES` (`escrita/ferramentas.ts`); as demais, em `CATALOGO` (`escrita/catalogo.ts`), com rota, método, risco e, quando a spec documenta, os campos aceitos e obrigatórios. `ROTAS_ESCRITA` e `OPERACOES_ESCRITA` derivam delas. Nada de `DELETE`.
- Toda operação que mexa com dinheiro ou desfaça lançamento é `risco: "financeiro"`: exige `SUPERLOGICA_ESCRITA_FINANCEIRA=1`, passa pelo teto de valor e é destrutiva.
- Toda ferramenta de escrita passa pelo fluxo prévia → `confirmar: true` + `idPrevia`, tem `annotations` corretas e audita cada etapa. Atualizações (`PUT`) leem o registro e enviam todos os campos, mudando só os pedidos.
- **Economia de contexto:** só as operações ligadas são registradas. Descrições detalhadas, cada frase com informação útil (critério em `.gitar/rules/descricoes-de-ferramentas.md`); o fluxo de prévia e confirmação e o formato das datas ficam uma vez só nas instruções do servidor (`server.ts`). A validação detalhada de `campos` fica no código, fora do esquema publicado.
- Teste em `test/escrita.test.ts`: prévia sem envio, confirmação, recusa com argumentos trocados, corpo enviado e auditoria.

## Ferramentas

- Cada ferramenta é uma entrada de `FERRAMENTAS_IMOBILIARIA` (`src/ferramentas/imobiliaria.ts`) ou `FERRAMENTAS_FINANCEIRO` (`src/ferramentas/financeiro.ts`), que `src/tools.ts` junta em `SUPERLOGICA_TOOLS`. Esquemas e recortes comuns ficam em `ferramentas/comum.ts`; colunas principais, em `ferramentas/campos.ts`. Nome em português (`verbo_objeto`), descrição que diz o que volta e quando usar, esquema zod com limites e `describe()`, e `toQuery` que traduz para os nomes da API. Listagens declaram `outputShape` com os helpers de `ferramentas/comum.ts` (`saidaImobiliaria`, `saidaImobiliariaOuPaginada` quando o conector pagina, `saidaFinanceiro`), com os campos usuais só no `describe()`, nunca fixos no esquema; sem formato conhecido, fique sem `outputShape`.
- Exceção: as ferramentas de resumo (`consultar_situacao_imovel`, `consultar_situacao_pessoa`) ficam em `src/resumos.ts`, porque chamam várias rotas. Elas só usam rotas de `READ_ONLY_PATHS` (lista `ROTAS_RESUMOS`), filtram no conector o que a API ignora e devolvem cada parte de forma independente (`parte()`), para um erro não derrubar o resumo. Teste em `test/resumos.test.ts` com `routeFetch`.
- Testes dos relatórios: `test/relatorios.test.ts` (funções puras e ferramentas pelo servidor) e `test/relatorios-modulos.test.ts` (módulos de `src/relatorios/` com cliente falso).
- Teste em `test/server.test.ts` com `mockFetch`: caminho, parâmetros enviados, máscara da resposta e rejeição de entrada inválida.
- Atualize a tabela do [README](README.md) e a contagem no [catálogo](../../README.md). O [CHANGELOG](CHANGELOG.md) é gerado pelo release-please a partir do título do PR (`feat(erp): ...`).

## Validação

```bash
npm run typecheck && npx vitest run connectors/superlogica-erp && npm run build
```

## Nova ferramenta

Além do que está em [Ferramentas](#ferramentas): nome `verbo_objeto[_fonte]`, teste também de autenticação, e contagem no [README](../../README.md) da raiz. Variável nova vai em `.env.example`, [DOCKER.md](../../DOCKER.md) e, se o usuário configura, no `user_config` do `manifest.json` do conector (extensão `.mcpb`).
