// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/** Ferramentas da API Financeiro (mesmos tokens). */

import { z } from "zod";
import { comIdConta } from "../relatorios/coleta.js";
import { lerSaldoCaixa } from "../saldo.js";
import {
  CAMPOS_DE_PAGAMENTO,
  CAMPOS_PRINCIPAIS_CLIENTE,
  CAMPOS_PRINCIPAIS_COBRANCA_FINANCEIRO,
  CAMPOS_PRINCIPAIS_COMPOSICAO,
  CAMPOS_PRINCIPAIS_CONTA_A_PAGAR,
  CAMPOS_PRINCIPAIS_FORNECEDOR,
  CAMPOS_PRINCIPAIS_NOTA_FISCAL,
} from "./campos.js";
import {
  clientesSacados,
  colunasPrincipais,
  date,
  id,
  idPesquisaQuery,
  listagemFinanceiro,
  naLista,
  paginacaoFinanceiro,
  paginaQuery,
  paginarLocalmente,
  principais,
  recortar,
  removerCampos,
  SAIDA_PAGINADA_LOCAL,
  type SuperlogicaToolSpec,
  saidaFinanceiro,
  selecionarCampos,
  statusTexto,
  toSuperlogicaDate,
} from "./comum.js";

/** Inadimplentes: colunas principais do cliente e de cada cobrança em aberto (campo recebimento). */
function recortarInadimplentes(data: unknown, a: Record<string, unknown>): unknown {
  const semPagamento = removerCampos(data, CAMPOS_DE_PAGAMENTO);
  if (a.completo === true) return semPagamento;
  return naLista(semPagamento, (lista) =>
    lista.map((item) => {
      if (item === null || typeof item !== "object") return item;
      const cliente = (selecionarCampos([item], CAMPOS_PRINCIPAIS_CLIENTE) as Record<string, unknown>[])[0];
      const recebimento = (item as Record<string, unknown>).recebimento;
      return Array.isArray(recebimento)
        ? { ...cliente, recebimento: selecionarCampos(recebimento, CAMPOS_PRINCIPAIS_COBRANCA_FINANCEIRO) }
        : cliente;
    }),
  );
}

/**
 * /notafiscal filtra o status por número (0 emitidas, -1 canceladas), segundo a coleção Postman da
 * Superlógica. Os nomes viram o número; outro texto vai como veio, para não quebrar chamadas antigas.
 */
export function statusDaNota(status: unknown): string | number | undefined {
  if (status === "emitidas") return 0;
  if (status === "canceladas") return -1;
  return status as string | undefined;
}

const CLIENTES_POR_SITUACAO: SuperlogicaToolSpec = {
  name: "listar_clientes_por_situacao",
  title: "Listar clientes inadimplentes ou em dia numa data",
  description:
    "Lista os clientes do financeiro inadimplentes ou em dia na data posicaoEm (padrão: hoje), sem total e com 50 por página por padrão. Inadimplentes vêm com as cobranças em aberto em recebimento; adimplentes, só com o cadastro. clientes restringe aos id_sacado_sac de listar_clientes_financeiro. Para só os atrasos de hoje, de todos, use listar_inadimplencia.",
  outputShape: saidaFinanceiro(
    "Clientes: id_sacado_sac, st_nome_sac e contatos; inadimplentes com as cobranças em recebimento.",
  ),
  api: "financeiro",
  path: "/clientes/inadimplencia",
  pathFor: (a) => (a.situacao === "adimplentes" ? "/clientes/adimplentes" : "/clientes/inadimplencia"),
  inputShape: {
    situacao: z.enum(["inadimplentes", "adimplentes"]).describe("Inadimplentes ou em dia."),
    posicaoEm: date("Data de referência.").optional(),
    clientes: clientesSacados,
    ...listagemFinanceiro,
  },
  toQuery: (a) => ({
    posicaoEm: toSuperlogicaDate(a.posicaoEm),
    ...(a.situacao === "adimplentes"
      ? { ids: (a.clientes as number[] | undefined)?.join(",") }
      : { CLIENTES: a.clientes as number[] | undefined }),
    ...paginaQuery(a),
  }),
  transform: (data, a) =>
    a.situacao === "adimplentes" ? recortar(CAMPOS_PRINCIPAIS_CLIENTE)(data, a) : recortarInadimplentes(data, a),
};

export const FERRAMENTAS_FINANCEIRO: SuperlogicaToolSpec[] = [
  {
    name: "listar_inadimplencia",
    title: "Listar inadimplência",
    description:
      "Lista os devedores na data de hoje do ERP, cada um com as cobranças em atraso em recebimento, só nas colunas principais; apenasColunasPrincipais=false traz todas. Não aceita data nem filtro de cliente e não informa total: avance pagina até vir vazia. Para outra data, clientes em dia ou só alguns clientes, use listar_clientes_por_situacao; para achar um cliente, listar_clientes_financeiro.",
    outputShape: saidaFinanceiro("Devedores, com as cobranças em atraso em recebimento."),
    api: "financeiro",
    path: "/inadimplencia",
    inputShape: {
      ...colunasPrincipais,
      ...paginacaoFinanceiro,
    },
    toQuery: (a) => ({
      apenasColunasPrincipais: principais(a),
      // Sem pagina, a API Financeiro devolve a lista inteira: vai sempre, padrão 1 com 50.
      ...paginaQuery(a),
    }),
    transform: (data) => removerCampos(data, CAMPOS_DE_PAGAMENTO),
  },
  {
    name: "consultar_extrato_caixa",
    title: "Consultar extrato do caixa",
    description:
      'Lista os lançamentos do caixa entre dataInicio e dataFim, liquidados ou não, de todas as contas ou só da idConta informada (de listar_contas_bancarias).\n\nEm cada item, vl_valor_mov é positivo nos créditos e negativo nos débitos, e fl_status_mov vale 1 (liquidado) ou 0 (em aberto). Os boletos de um mesmo dia vêm somados numa linha. Com tipo=todos (padrão), a primeira linha da página 1 é o "Saldo anterior" (fl_status_mov -1, com o campo saldo), que também conta no total. O filtro por creditos ou debitos é feito pela API.\n\nA API devolve o período inteiro a cada chamada e o conector pagina (padrão 100, com total e totalDePaginas), então prefira períodos curtos.\n\nPara o saldo, use consultar_saldo_caixa; para totais por mês, calcular_fluxo_caixa; por categoria, calcular_dre.',
    api: "financeiro",
    path: "/caixa",
    outputShape: SAIDA_PAGINADA_LOCAL,
    inputShape: {
      dataInicio: date("Início."),
      dataFim: date("Fim."),
      idConta: id("ID da conta (listar_contas_bancarias).").optional(),
      tipo: z.enum(["todos", "creditos", "debitos"]).optional().describe("Padrão: todos."),
      pagina: z.number().int().min(1).optional().describe("Página (desde 1)."),
      itensPorPagina: z
        .number()
        .int()
        .min(1)
        .max(300)
        .optional()
        .describe("Itens por página no conector (padrão: 100)."),
    },
    toQuery: (a) => ({
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      idConta: a.idConta as number | undefined,
      flcreditodebito: a.tipo === "creditos" ? 1 : a.tipo === "debitos" ? 2 : 0,
    }),
    transform: (data, a) =>
      paginarLocalmente(
        naLista(data, (lista) => (lista as Record<string, unknown>[]).map(comIdConta)),
        a,
      ),
  },
  {
    name: "consultar_saldo_caixa",
    title: "Consultar saldo do caixa",
    description:
      "Consulta o saldo do caixa geral ou de uma conta (idConta, de listar_contas_bancarias).\n\nsaldo vai até a data em dt_ordenacao (em geral a véspera). saldo_do_momento soma a ele os lançamentos liquidados depois disso, até hoje, lidos do extrato numa segunda consulta; lancamentos_somados diz quantas linhas entraram. Lançamentos em aberto não entram.\n\nSe o extrato não puder ser lido ou não abrir com o mesmo saldo, ou trouxer lançamento de fora do período pedido, avisoSaldo explica e saldo_do_momento não vem.\n\nPara ver os lançamentos, use consultar_extrato_caixa; para um período, calcular_fluxo_caixa.",
    api: "financeiro",
    path: "/caixa/saldo",
    outputShape: saidaFinanceiro("Saldo: saldo, saldo_do_momento, id_conta_cb e dt_ordenacao (data da posição)."),
    inputShape: {
      idConta: id("ID da conta (padrão: geral).").optional(),
    },
    ler: lerSaldoCaixa,
  },
  {
    name: "listar_contas_bancarias",
    title: "Listar contas bancárias",
    description:
      "Lista as contas bancárias e de caixa numa só resposta, sem parâmetros, paginação nem ordem garantida. Cada uma traz id_conta_cb, st_descricao_cb, banco, agência, conta e os marcadores fl_principal_cb e fl_desativar_cb.\n\nUse o id_conta_cb para filtrar por conta no caixa e nas cobranças.\n\nPara o saldo de uma conta, use consultar_saldo_caixa; para os lançamentos, consultar_extrato_caixa; para categorias, listar_plano_de_contas.",
    outputShape: saidaFinanceiro("Contas bancárias e de caixa."),
    api: "financeiro",
    path: "/contabancos",
    inputShape: {},
  },
  {
    name: "listar_cobrancas_financeiro",
    title: "Listar cobranças do financeiro",
    description:
      "Lista as cobranças do financeiro, com liquidação, crédito e link de segunda via.\n\nNão há total, e vêm 50 por página por padrão. Com completo=true vêm também os demais campos, nunca tokens, cartão ou Pix. Cada cobrança completa tem cerca de 6,5 KB, então peça poucas por página.\n\nO período filtra o vencimento, ou o crédito com porDataDeCredito=true; sem datas, vale o mês atual. Os filtros status, clientes (id_sacado_sac) e idConta são aplicados pela API.\n\nPara boletos de aluguel, use listar_cobrancas; para receitas avulsas, listar_receitas_avulsas.",
    outputShape: saidaFinanceiro(
      "Cobranças: id_recebimento_recb, id_sacado_sac, dt_vencimento_recb, vl_total_recb, fl_status_recb, link_2via.",
    ),
    api: "financeiro",
    path: "/cobranca",
    inputShape: {
      status: z.enum(["pendentes", "liquidadas", "canceladas"]).optional().describe("Status das cobranças."),
      dataInicio: date("Início.").optional(),
      dataFim: date("Fim.").optional(),
      porDataDeCredito: z.boolean().optional().describe("Período pela data de crédito (padrão: vencimento)."),
      clientes: clientesSacados,
      idConta: id("ID da conta (listar_contas_bancarias).").optional(),
      ...listagemFinanceiro,
    },
    toQuery: (a) => ({
      status: a.status as string | undefined,
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      filtrarpor: a.porDataDeCredito === true ? "credito" : undefined,
      CLIENTES: (a.clientes as number[] | undefined)?.join(","),
      idConta: a.idConta as number | undefined,
      ...paginaQuery(a),
    }),
    transform: (data, a) =>
      recortar(CAMPOS_PRINCIPAIS_COBRANCA_FINANCEIRO)(removerCampos(data, CAMPOS_DE_PAGAMENTO), a),
  },
  {
    name: "listar_contas_a_pagar",
    title: "Listar contas a pagar",
    description:
      "Lista as contas a pagar da própria imobiliária a fornecedores, com as colunas principais; completo=true traz as demais, nunca tokens, cartão ou Pix. status vira o flstatus que a rota de fato lê (todas é o padrão). A API não diz qual data dataInicio e dataFim filtram: confira dt_vencimento_mov. Não há total nem ordem. Para despesas lançadas em contratos, use listar_despesas_contrato; em imóveis vagos, listar_despesas_imoveis_vagos.",
    outputShape: saidaFinanceiro(
      "Contas: id_favorecido_fav, fornecedor_formatado, dt_vencimento_mov, vl_valor_mov, fl_status_mov, st_forma_pag.",
    ),
    api: "financeiro",
    path: "/despesas",
    inputShape: {
      status: z.enum(["pendentes", "liquidadas", "todas"]).optional().describe("Padrão: todas."),
      dataInicio: date("Início.").optional(),
      dataFim: date("Fim.").optional(),
      ...listagemFinanceiro,
    },
    // A rota ignora "status" e filtra por flstatus (0 todas, 1 liquidadas, 2 pendentes).
    toQuery: (a) => ({
      flstatus: a.status === "liquidadas" ? 1 : a.status === "pendentes" ? 2 : a.status === "todas" ? 0 : undefined,
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      ...paginaQuery(a),
    }),
    transform: (data, a) => recortar(CAMPOS_PRINCIPAIS_CONTA_A_PAGAR)(removerCampos(data, CAMPOS_DE_PAGAMENTO), a),
  },
  {
    name: "listar_plano_de_contas",
    title: "Listar plano de contas",
    description:
      "Sem id, lista os planos de contas; com id, as contas de receita e despesa do plano (st_conta_cont e descrição), todas numa só resposta, sem paginação. Um id que não existe devolve lista vazia, sem erro. Para centros de custo, use listar_centros_custo; para o DRE já calculado, calcular_dre.",
    outputShape: saidaFinanceiro(
      "Planos (id_planoconta_plc, st_nome_plc) ou contas (st_conta_cont, st_descricao_cont).",
    ),
    api: "financeiro",
    path: "/planocontas",
    inputShape: { id: id("id_planoconta_plc; sem ele, vêm os planos.").optional() },
    toQuery: (a) => ({ id: a.id as number | undefined }),
  },
  {
    name: "listar_centros_custo",
    title: "Listar centros de custo",
    description:
      "Lista os centros de custo numa só resposta, sem paginação: sem filtro, vêm todos; pesquisa casa um trecho de st_descricao_cc e id traz só um. A descrição pode repetir entre fl_tipo_cc: confira o id. Para contas contábeis, use listar_plano_de_contas.",
    outputShape: saidaFinanceiro("Centros de custo."),
    api: "financeiro",
    path: "/centrocustos",
    inputShape: {
      id: id("ID de um centro de custo.").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("Trecho da descrição."),
    },
    toQuery: (a) => ({ id: a.id as number | undefined, pesquisa: a.pesquisa as string | undefined }),
  },
  {
    name: "listar_fornecedores",
    title: "Listar fornecedores",
    description:
      "Lista os fornecedores do financeiro, sem total nem ordem garantida. Vêm 50 por página por padrão, só com as colunas principais; completo=true traz todas.\n\nPara um fornecedor pelo id_favorecido_fav (o de listar_contas_a_pagar), use id. Para buscar por nome, use pesquisa no formato campo:valor (nome, fantasia, razao ou email). Os dois filtros são aplicados pela API, antes da paginação.\n\nPara inquilinos e proprietários, use listar_pessoas. Para o que a imobiliária tem a pagar, listar_contas_a_pagar.",
    outputShape: saidaFinanceiro(
      "Fornecedores: id_favorecido_fav, st_nome_fav, st_fantasia_fav, st_telefone_fav, st_email_fav, id_forma_pag.",
    ),
    api: "financeiro",
    path: "/fornecedores",
    inputShape: {
      id: id("ID do fornecedor (id_favorecido_fav).").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("Busca, ex.: nome:Silva."),
      ...listagemFinanceiro,
    },
    toQuery: idPesquisaQuery,
    transform: recortar(CAMPOS_PRINCIPAIS_FORNECEDOR),
  },
  {
    name: "listar_clientes_financeiro",
    title: "Listar clientes do financeiro",
    description:
      "Lista os clientes do financeiro (sacados) com as colunas principais; completo=true traz o resto. id_sacado_sac é o ID dos filtros clientes do financeiro. A API documenta pesquisa como busca por CPF/CNPJ; pelo nome, listar_pessoas traz o id_sacado_sac. Sem total nem ordem garantida. Situação de pagamento: listar_clientes_por_situacao.",
    outputShape: saidaFinanceiro(
      "Clientes: id_sacado_sac, st_nome_sac, st_telefone_sac, st_email_sac, st_diavencimento_sac, st_nomestatus_sac.",
    ),
    api: "financeiro",
    path: "/clientes",
    inputShape: {
      id: id("ID do cliente (id_sacado_sac).").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("CPF/CNPJ só com números."),
      ...listagemFinanceiro,
    },
    toQuery: idPesquisaQuery,
    transform: recortar(CAMPOS_PRINCIPAIS_CLIENTE),
  },
  CLIENTES_POR_SITUACAO,
  {
    name: "listar_receitas_avulsas",
    title: "Listar receitas avulsas (composições)",
    description:
      "Lista as receitas avulsas (composições), como taxas e serviços. Cada uma traz produto, valor, mês, vencimento e status.\n\nNão há total, e vêm 50 por página por padrão. O parâmetro clientes restringe aos id_sacado_sac informados; sem ele, vêm todos. Com apenasForaDeCobranca=true, vêm só as que ainda não viraram cobrança.\n\nPara boletos, use listar_cobrancas_financeiro; para os de aluguel, listar_cobrancas.",
    outputShape: saidaFinanceiro(
      "Composições: id_composicao_comp, id_sacado_sac, st_descricao_prd, st_valor_comp, st_mesano_comp, fl_status_comp.",
    ),
    api: "financeiro",
    path: "/composicao",
    inputShape: {
      apenasForaDeCobranca: z.boolean().optional().describe("Só as fora de cobrança."),
      clientes: clientesSacados,
      ...listagemFinanceiro,
    },
    toQuery: (a) => ({
      // Grafia da própria API ("Pertecentes").
      apenasNaoPertecentesACobrancas: a.apenasForaDeCobranca === true ? 1 : undefined,
      CLIENTES: a.clientes as number[] | undefined,
      ...paginaQuery(a),
    }),
    transform: recortar(CAMPOS_PRINCIPAIS_COMPOSICAO),
  },
  {
    name: "listar_notas_fiscais",
    title: "Listar notas fiscais",
    description:
      "Lista as NFS-e pela data de emissão, sem total (50 por página por padrão; ajuste com pagina e itensPorPagina). Sem completo, vêm as colunas principais; completo=true traz as demais, mas o XML nunca sai. status separa emitidas de canceladas, e clientes aceita id_sacado_sac de listar_clientes_financeiro (sem ele, vêm todos). É só consulta: não emite nota. Para a cobrança da nota, use listar_cobrancas_financeiro; para receitas sem cobrança, listar_receitas_avulsas.",
    outputShape: saidaFinanceiro(
      "Notas: id_nota_not, st_numero_not, dt_emissao_not, vl_valor_not, fl_status_not, st_urlnfse_not, id_recebimento_recb.",
    ),
    api: "financeiro",
    path: "/notafiscal",
    inputShape: {
      dataInicio: date("Emissão de.").optional(),
      dataFim: date("Emissão até.").optional(),
      status: statusTexto("emitidas ou canceladas."),
      clientes: clientesSacados,
      ...listagemFinanceiro,
    },
    toQuery: (a) => ({
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      status: statusDaNota(a.status),
      CLIENTES: (a.clientes as number[] | undefined)?.join(","),
      ...paginaQuery(a),
    }),
    transform: (data, a) => recortar(CAMPOS_PRINCIPAIS_NOTA_FISCAL)(removerCampos(data, /xml/iu), a),
  },
  {
    name: "listar_formas_pagamento",
    title: "Listar formas de pagamento",
    description:
      "Lista as formas de pagamento numa só resposta, com o nome em st_forma_pag; id 0 é forma válida, não campo vazio. Use para traduzir o id_forma_pag de contas a pagar, cobranças e fornecedores; não traz contas bancárias, que vêm de listar_contas_bancarias.",
    outputShape: saidaFinanceiro("Formas: id_forma_pag e st_forma_pag."),
    api: "financeiro",
    path: "/formasdepagamento",
    inputShape: {},
  },
];
