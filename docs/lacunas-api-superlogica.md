<!-- markdownlint-disable-file MD043 -->

# O que falta na documentação da API da Superlógica

Pedido de atualização da documentação da API do Superlógica Imobiliárias
(rotas Imobiliárias e Financeiro). Reúne o que descobrimos ao construir o
[conector](../connectors/superlogica-erp/README.md), com testes somente de
leitura na API e nas telas do ERP e com respostas do suporte, de 28 a
31/12/2026. A referência é a especificação publicada no SwaggerHub, v1.0.0,
como lida na construção do conector.

## Como ler a situação

- **Confirmado pelo suporte:** o suporte da Superlógica respondeu.
- **Confirmado em teste:** observamos na API ou na tela do ERP, numa conta.
- **Em aberto:** ainda não sabemos a resposta.
- **Não testado:** há indicação, mas não verificamos.

## Regras gerais

### Paginação

- **Falta documentar:** o teto de `itensPorPagina` por rota, quais rotas o
  ignoram e como saber o total de registros.
- **Observado:** o teto fica entre 50 e 100, conforme o controller, e a maioria
  das rotas não devolve um total confiável. `/corretores`, `/fiadores`,
  `/imoveis` e, com certos filtros, `/contratos` ignoram `itensPorPagina`.
  `/v2/financeiro/caixa` também ignorou o parâmetro. Na API Financeiro, sem
  `pagina`, `itensPorPagina` é ignorado.
- **Situação:** teto, falta de total e rotas sem paginação confirmados pelo
  suporte. Os casos de `/v2/financeiro/caixa` e de `pagina` foram confirmados em
  teste; se são esperados, segue em aberto.

### Ordem entre páginas

- **Falta documentar:** o parâmetro `ordenacao` e os valores aceitos por rota.
- **Observado:** o suporte orienta enviar `ordenacao` (exemplo:
  `ID_CONTRATO_CON ASC`) para manter a ordem entre páginas.
- **Situação:** parâmetro confirmado pelo suporte, não testado. Valores por rota
  em aberto.

### Respostas e datas

- **Falta documentar:** o retorno para um ID inexistente e o formato das datas.
- **Observado:** nas rotas que filtram por ID, um ID inexistente devolve HTTP
  200 com array vazio, e não 404. Rotas que ignoram o parâmetro, como
  `/imoveis/encargos`, devolvem registros mesmo assim. As datas vêm em
  `MM/DD/AAAA`, às vezes com hora.
- **Situação:** ID inexistente confirmado pelo suporte; datas confirmadas em
  teste.

## Imóveis

### `GET /imoveis/encargos`

- **Falta documentar:** que a rota não filtra por imóvel nem pagina, e se há um
  máximo de registros.
- **Observado:** `id`, `id_imovel_imo`, `ID_IMOVEL_IMO`, `idImovel` e
  `idContrato` são ignorados, e `pesquisa` também não filtra por imóvel. A
  resposta trouxe exatamente 400 registros e `pagina=2` veio vazia.
- **Situação:** ausência de filtro e de paginação confirmada pelo suporte, que
  orienta filtrar no cliente. Se 400 é um teto e como ler o restante: em aberto.

### `GET /imoveis/lancamentosiptu`

- **Falta documentar:** os parâmetros padrão, como consultar outros períodos e
  que não há filtro por imóvel.
- **Observado:** a resposta é HTTP 200 sem `data`. A lista não filtra por imóvel.
- **Situação:** o suporte confirmou que isso significa não haver lançamentos
  para os parâmetros padrão. Quais são esses parâmetros: em aberto.

## Vistorias e manutenções

### `GET /vistorias`: filtros

- **Falta documentar:** `status`, `dtInicioMensal`, `dtFimMensal`
  (`MM/DD/AAAA`) e o comportamento sem filtro.
- **Observado:** sem filtro, vêm só as pendentes do mês atual. As finalizadas
  pedem `status=finalizada`.
- **Situação:** parâmetros confirmados pelo suporte como utilizáveis em
  integrações; o comportamento sem filtro foi confirmado em teste.

### `GET /vistorias`: limite de registros

- **Falta documentar:** o limite por consulta e como ler além dele.
- **Observado:** a resposta para em 50 registros, `itensPorPagina` é ignorado e
  `pagina=2` vem vazia.
- **Situação:** limite confirmado em teste. Como ler do 51º registro em diante,
  num mesmo período e status: em aberto.

### Filtro por imóvel em vistorias e manutenções

- **Falta documentar:** o parâmetro `pesquisa` como forma de filtrar por imóvel.
- **Observado:** `id_imovel_imo` e `id_contrato_con` não filtram. `pesquisa` com
  o código do imóvel filtra `/vistorias` e `/manutencoes`; com o ID do
  contrato, não.
- **Situação:** confirmado pelo suporte e em teste.

### Códigos de situação

- **Falta documentar:** os códigos de vistorias e de manutenções.
- **Vistorias:** `-2` invalidada, `-1` excluída, `0` aguardando liberação, `1`
  pendente, `2` finalizada, `3` sincronizada, `4` pendente finalização, `5`
  recebendo dados.
- **Manutenções (`FL_SITUACAO_MAN`):** `1` aberta, `2` em análise, `3` aprovada,
  `4` orçando, `5` em execução, `6` concluída, `7` enviado a terceiro, `-1`
  reprovada, `-2` cancelada pelo locatário, `-3` cancelada pela imobiliária,
  `-4` cancelada.
- **Situação:** confirmado pelo suporte.

### Tipo, categoria e prioridade

- **Falta documentar:** os códigos de tipo de vistoria e de categoria,
  prioridade e solicitante de manutenção, e o filtro `comSituacao` de
  `/manutencoes`.
- **Observado:** `/vistorias` ignora `fl_tipo_vis` e devolve o tipo como número.
  Na tela do ERP, a lista de manutenções usa `comSituacao`.
- **Situação:** `fl_tipo_vis` confirmado em teste. Os códigos estão em aberto, e
  `comSituacao` não foi testado pela API.

### Campos do imóvel em vistorias

- **Falta documentar:** qual campo identifica o imóvel.
- **Observado:** o imóvel vem em `id_imovel_vis`, com `id_imovel_imo` vazio.
- **Situação:** confirmado em teste.

### Vistorias de parceiros

- **Falta documentar:** como vistorias feitas por parceiros externos
  (empresas de vistoria integradas ao ERP) chegam à API.
- **Observado:** a integração usa a API Key das configurações de vistorias; os
  registros são gravados com `ST_CODIGOEXTERNO_VIS` e aparecem em
  `GET /vistorias`.
- **Situação:** confirmado pelo suporte, não testado.

## Despesas

### `GET /despesas`: período e contrato

- **Falta documentar:** o nome do filtro de posição ou vencimento, seus valores
  e a diferença entre a rota da API Imobiliárias e a do Financeiro.
- **Observado:** em `/imobiliaria/api/despesas`, `idContrato` filtra, mas
  `dtInicio`/`dtFim` e `dtInicioMensal`/`dtFimMensal` não filtraram. A tela do
  ERP filtra o período com `dtInicioMensal`, `dtFimMensal` e `tipo=periodo`.
- **Situação:** o suporte informou que, no Financeiro, o período depende de
  `dtInicio`, `dtFim` e de um filtro de posição ou vencimento, e que
  `idContrato` não é filtro nativo ali. A combinação com `tipo=periodo` não foi
  testada pela API. Nome do parâmetro em aberto.

### `GET /imoveisdespesa`

Traz as despesas de imóveis e contratos, inclusive de imóveis vagos, e os
repasses aos proprietários.

- **Falta documentar:** que `dtInicio`/`dtFim` filtram pela competência; os
  filtros `apenasNaoRepassadas`, `status`, `SOMENTE_SEM_BOLETO`,
  `ID_IMOVEL_IMO`, `ID_CONTRATO_CON`, `ID_IMOVEL_SEM_CONTRATO` e
  `idLancamento`; o significado dos campos de situação; e a grafia
  `apenasPedenteNoCaixa` (sem o primeiro "n" de "pendente").
- **Observado:** `ID_IMOVEL_IMO` filtra por imóvel, e `id_imovel_imo` e `id`
  são ignorados. `id_repasse_rep` preenchido indica item repassado;
  `fl_status_imod` é `0` para pendente e `2` para faturado.
  `SOMENTE_PENDENTE_REPASSAR` não tem efeito.
- **Situação:** filtros confirmados em teste. Competência confirmada pelo
  suporte e em teste. A grafia `apenasPedenteNoCaixa`, confirmada pelo suporte,
  não foi testada.

### `GET /imoveisdespesa/listar`

- **Falta documentar:** que a rota é restrita à equipe da Superlógica.
- **Observado:** responde 403 para tokens de clientes.
- **Situação:** confirmado pelo suporte e em teste.

### `GET /cobrancas`

- **Falta documentar:** o formato da resposta e o período padrão.
- **Observado:** os boletos vêm num array dentro de outro
  (`{ "data": [[...]] }`). Sem `dtInicio`/`dtFim` nem `idLabel`, vem só o mês
  atual.
- **Situação:** confirmado em teste.

## Financeiro

### `GET /v2/financeiro/caixa/saldo`

- **Falta documentar:** que o saldo vai até a véspera ou o último fechamento, e
  como calcular o saldo do momento.
- **Observado:** o saldo do momento é o valor desta rota mais os lançamentos
  liquidados do dia seguinte à data de corte (`dt_ordenacao`) até hoje, lidos
  em `GET /v2/financeiro/caixa`.
- **Situação:** confirmado pelo suporte; a data de corte também em teste.

### `GET /v2/financeiro/caixa`

- **Falta documentar:** que o período vem inteiro numa resposta e como os
  recebimentos são agrupados.
- **Observado:** um mês pode passar de 500 lançamentos. Recebimentos podem vir
  agrupados, com a conta bancária num objeto interno.
- **Situação:** confirmado em teste.

### Demonstrativo 111A e contas transitórias

- **Falta documentar:** que o 111A não tem saída em JSON e como identificar
  valores de terceiros.
- **Observado:** o relatório é do módulo Financeiro e sai só em HTML ou PDF. O
  plano de contas consultado tem um grupo "Transitórias", cujas contas
  compartilham o prefixo de `st_ordenacao_cont`.
- **Situação:** ausência de JSON confirmada pelo suporte, que sugere separar os
  valores por plano de contas. `/relatorios/id/111A?render=json`, indicado antes
  pelo próprio suporte, não devolveu JSON em teste pela sessão do ERP; com o
  token da API não foi testado. Se há um campo oficial para contas
  transitórias: em aberto.

## Rotas de escrita sem corpo documentado

- **Falta documentar:** o corpo da requisição (campos, obrigatórios e formatos)
  das rotas abaixo.
- **Situação:** verificado na especificação ao construir o conector; o
  comportamento dessas rotas não foi testado.

Contratos:

- `PUT /contratos/historico`
- `POST /contratos/historico`
- `POST /contratos/reajustar`
- `POST /contratos/adiarreajuste`

Imóveis:

- `POST /imoveis/invalidar`
- `POST /imoveis/reativar`
- `POST /imoveis/invalidarlancamentoencargo`

Manutenções:

- `PUT /manutencoes/historico`
- `PUT /manutencoes/fornecedores`
- `PUT /manutencoes/orcamentos`
- `POST /manutencoes/aprovarmanutencao`
- `POST /manutencoes/lancardespesas`

Vistorias:

- `POST /vistorias/item`
- `PUT /vistorias/item`
- `POST /vistorias/modelos`
- `PUT /vistorias/modelos`
- `POST /vistorias/gerarlaudo`
- `PUT /vistorias/historico`

Despesas:

- `POST /despesas/invalidar`
- `POST /despesas/liquidar`
- `POST /despesas/estornar`
- `PUT /despesas/putdespesa`
- `POST /despesas/postdespesa`
- `POST /despesas/liquidardespesa`
- `POST /despesas/lancardespesaprincipal`
- `POST /despesas/converterrecorrentes`
- `POST /imoveisdespesa/invalidar`
- `POST /imoveisdespesa/pagar`
- `POST /imoveisdespesa/removersplit`
