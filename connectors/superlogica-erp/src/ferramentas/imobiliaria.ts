// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/** Ferramentas da API Superlógica Imobiliárias. */

import { z } from "zod";
import { lerVistorias, mesesDoPeriodo, RespostaIlegivel } from "../vistorias.js";
import {
  CAMPOS_DE_PAGAMENTO,
  CAMPOS_PRINCIPAIS_MANUTENCAO,
  CAMPOS_PRINCIPAIS_PESSOA,
  LEGENDA_SITUACAO_MANUTENCAO,
  SITUACOES_MANUTENCAO,
} from "./campos.js";
import {
  colunasPrincipais,
  completo,
  date,
  filtrarPor,
  flag,
  id,
  naLista,
  ocultarCampos,
  paginaImobiliaria,
  paginarLocalmente,
  pagination,
  principais,
  removerCampos,
  SAIDA_PAGINADA_LOCAL,
  type SuperlogicaToolSpec,
  saidaImobiliaria,
  saidaImobiliariaOuPaginada,
  selecionarCampos,
  toSuperlogicaDate,
} from "./comum.js";

/** O imóvel da vistoria vem em id_imovel_vis (às vezes em id_imovel_imo). */
function vistoriasDoImovel(data: unknown, idImovel: unknown): unknown {
  return naLista(data, (lista) =>
    lista.filter((v) => {
      if (v === null || typeof v !== "object") return false;
      const r = v as Record<string, unknown>;
      return String(r.id_imovel_vis ?? r.id_imovel_imo) === String(idImovel);
    }),
  );
}

const CAMPOS_DO_EVENTO = [
  "id_historico_hco",
  "id_contrato_con",
  "dt_historico_hco",
  "st_texto_hco",
  "fl_manual_hco",
  "id_usuario_usu",
  "st_apelido_usu",
] as const;

const tamanho = (resposta: unknown): number => {
  const lista = Array.isArray(resposta) ? resposta : (resposta as { data?: unknown } | null)?.data;
  return Array.isArray(lista) ? lista.length : 0;
};

/** A API ignora id_imovel_imo em /imoveis/encargos (conferido em 28/12/2026). */
function encargosDoImovel(resposta: unknown, idImovel: unknown): unknown {
  const filtrada = filtrarPor(resposta, "id_imovel_imo", idImovel);
  if (tamanho(filtrada) > 0 || tamanho(resposta) === 0) return filtrada;
  const aviso = `Nenhum dos ${tamanho(resposta)} encargos que a API devolveu é deste imóvel. Ela não informa o total: confira no ERP antes de concluir que não há.`;
  const envelope = Array.isArray(filtrada) ? { data: filtrada } : (filtrada as object);
  return { ...envelope, avisoPaginacao: aviso };
}

const semAcento = (v: unknown) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

/**
 * A API ignora fl_tipo_vis e devolve o tipo como número não documentado: o nome vem no fim de
 * pesquisa_vistoria ("AP0038/1 - Entrada").
 */
function vistoriasDoTipo(data: unknown, tipo: unknown): unknown {
  if (tipo === undefined) return data;
  const prefixo = tipo === "periodica" ? "periodic" : String(tipo);
  return naLista(data, (lista) =>
    lista.filter((v) => {
      const r = v as Record<string, unknown> | null;
      const nomes = [
        r?.fl_tipo_vis,
        String(r?.pesquisa_vistoria ?? "")
          .split(" - ")
          .pop(),
      ];
      return nomes.some((nome) => semAcento(nome).startsWith(prefixo));
    }),
  );
}

/** Filtros que a API das vistorias não aplica: o conector filtra depois de ler o período. */
function filtrarVistorias(data: unknown, a: Record<string, unknown>): unknown {
  const doImovel = a.idImovel === undefined ? data : vistoriasDoImovel(data, a.idImovel);
  return vistoriasDoTipo(filtrarPor(doImovel, "id_contrato_con", a.idContrato), a.tipo);
}

/** Rotas de cadastro de pessoas: mesmos filtros (ID, busca textual e paginação). */
type PessoaPath = "/pessoas" | "/proprietarios" | "/locatarios" | "/fiadores" | "/corretores";

/** Rota de cada papel no cadastro de pessoas. */
const ROTA_PAPEL: Record<string, PessoaPath> = {
  todos: "/pessoas",
  proprietarios: "/proprietarios",
  inquilinos: "/locatarios",
  fiadores: "/fiadores",
  corretores: "/corretores",
};

const PESSOAS: SuperlogicaToolSpec = {
  name: "listar_pessoas",
  title: "Listar pessoas do cadastro",
  description:
    "Lista o cadastro de pessoas do ERP. papel escolhe a rota da API (proprietários, inquilinos etc.) e id e pesquisa filtram dentro dela, sem total nem ordem garantida. Para achar alguém pelo nome, prefira-a a listar_clientes_financeiro: traz o id_pessoa_pes (contratos e imóveis) e o id_sacado_sac (financeiro). Resumo de uma pessoa: consultar_situacao_pessoa.",
  outputShape: saidaImobiliaria(
    "Pessoas: id_pessoa_pes, id_sacado_sac, st_nome_pes, telefones, st_email_pes, documento mascarado, cidade.",
  ),
  path: "/pessoas",
  pathFor: (a) => ROTA_PAPEL[(a.papel as string | undefined) ?? "todos"] ?? "/pessoas",
  inputShape: {
    papel: z
      .enum(["todos", "proprietarios", "inquilinos", "fiadores", "corretores"])
      .optional()
      .describe("Padrão: todos."),
    id: id("id_pessoa_pes.").optional(),
    pesquisa: z.string().min(1).max(200).optional().describe("Nome, e-mail ou telefone."),
    ...completo,
    ...pagination,
  },
  toQuery: (a) => ({
    id: a.id as number | undefined,
    pesquisa: a.pesquisa as string | undefined,
    ...paginaImobiliaria(a),
  }),
  transform: (data, a) => (a.completo === true ? data : selecionarCampos(data, CAMPOS_PRINCIPAIS_PESSOA)),
};

export const FERRAMENTAS_IMOBILIARIA: SuperlogicaToolSpec[] = [
  {
    name: "listar_contratos",
    title: "Listar contratos de locação",
    description:
      'Lista contratos de locação, sem total e sem ordem garantida. status, inquilinos e proprietarios (id_pessoa_pes de listar_pessoas) e imoveis vão juntos à API. Cada contrato tem mais de 160 campos, e os incluir* somam pessoas e imóveis: acima do limite, a resposta corta em contratos inteiros com o aviso "n de m registros"; repita com itensPorPagina até n e avance pagina. Eventos: listar_historico_contrato; um imóvel: consultar_situacao_imovel.',
    outputShape: saidaImobiliaria(
      "Contratos: id_contrato_con, codigo_contrato, id_imovel_imo, dt_inicio_con, dt_fim_con, vl_aluguel_con, fl_status_con; inquilinos e proprietarios_beneficiarios se pedidos.",
    ),
    path: "/contratos",
    inputShape: {
      id: id("ID do contrato.").optional(),
      status: z
        .enum(["ativos", "finalizados", "todos", "pendentes", "andamento"])
        .optional()
        .describe("Padrão: todos."),
      incluirProprietarios: z.boolean().optional().describe("Incluir proprietários e beneficiários."),
      incluirInquilinos: z.boolean().optional().describe("Incluir inquilinos."),
      incluirImoveis: z.boolean().optional().describe("Incluir imóveis e encargos."),
      inquilinos: z.array(z.number().int().positive()).optional().describe("id_pessoa_pes dos inquilinos."),
      proprietarios: z.array(z.number().int().positive()).optional().describe("id_pessoa_pes dos proprietários."),
      imoveis: z.array(z.number().int().positive()).optional().describe("IDs de imóveis."),
      ...pagination,
    },
    toQuery: (a) => ({
      id: a.id as number | undefined,
      comStatus: a.status as string | undefined,
      comDadosDosProprietarios: flag(a.incluirProprietarios),
      comDadosDosInquilinos: flag(a.incluirInquilinos),
      comDadosDosImoveis: flag(a.incluirImoveis),
      INQUILINOS: (a.inquilinos as number[] | undefined)?.join(","),
      PROPRIETARIOS: (a.proprietarios as number[] | undefined)?.join(","),
      idImoveis: a.imoveis as number[] | undefined,
      ...paginaImobiliaria(a),
    }),
  },
  {
    name: "listar_historico_contrato",
    title: "Histórico de um contrato",
    description:
      "Lista os eventos registrados num contrato (reajustes, observações e alterações), todos numa resposta, sem paginação e sem ordem garantida. id é o id_contrato_con de listar_contratos. Os dados atuais do contrato vêm de listar_contratos com esse id.",
    outputShape: saidaImobiliaria("Eventos: data, texto e autor."),
    path: "/contratos/historico",
    inputShape: { id: id("ID do contrato.") },
    // A API repete o contrato inteiro e as permissões do usuário em cada evento.
    transform: (data) => selecionarCampos(data, CAMPOS_DO_EVENTO),
  },
  {
    name: "listar_imoveis",
    title: "Listar imóveis",
    description:
      "Lista imóveis da carteira com o cadastro completo, sem ordem garantida. pesquisa busca pelo endereço ou pelo código (ex.: AP0038); proprietarios (id_pessoa_pes de listar_pessoas), status e id vão juntos à API. pagina e itensPorPagina também vão à API, que não informa o total: avance até a página vir vazia. Para um imóvel com contrato e pendências, use consultar_situacao_imovel; para encargos, listar_encargos_imovel.",
    outputShape: saidaImobiliaria(
      "Imóveis: id_imovel_imo, st_identificador_imo, endereço, vl_aluguel_imo, fl_status_imo, proprietarios_beneficiarios e o resto do cadastro.",
    ),
    path: "/imoveis",
    inputShape: {
      id: id("ID do imóvel.").optional(),
      pesquisa: z.string().min(1).max(200).optional().describe("Endereço ou código."),
      proprietarios: z.array(z.number().int().positive()).optional().describe("IDs de proprietários (id_pessoa_pes)."),
      status: z.enum(["ativos", "inativos", "todos"]).optional().describe("Status do imóvel."),
      ...pagination,
    },
    toQuery: (a) => ({
      id: a.id as number | undefined,
      pesquisa: a.pesquisa as string | undefined,
      PROPRIETARIOS: (a.proprietarios as number[] | undefined)?.join(","),
      comStatus: a.status as string | undefined,
      ...paginaImobiliaria(a),
    }),
  },
  {
    name: "listar_cidades_bairros",
    title: "Listar cidades ou bairros",
    description:
      "Lista as cidades (tipo=cidades) ou os bairros (tipo=bairros) que têm imóveis cadastrados, numa só resposta, sem paginação nem ordem. Use só para filtros geográficos; para os imóveis, listar_imoveis.",
    outputShape: { data: z.array(z.unknown()).optional().describe("Cidades ou bairros.") },
    path: "/imoveis/cidades",
    pathFor: (a) => (a.tipo === "bairros" ? "/imoveis/bairros" : "/imoveis/cidades"),
    inputShape: { tipo: z.enum(["cidades", "bairros"]).describe("Cidades ou bairros com imóvel cadastrado.") },
    toQuery: () => ({}),
  },
  {
    name: "listar_encargos_imovel",
    title: "Listar encargos de um imóvel",
    description:
      "Lista os encargos configurados num imóvel (IPTU, condomínio, seguros), numa resposta e sem paginação. idImovel é o id_imovel_imo de listar_imoveis. A API ignora idImovel: o conector filtra. Mostra a configuração, não os lançamentos: para os lançamentos de IPTU da imobiliária, use listar_lancamentos_iptu.",
    outputShape: saidaImobiliaria("Encargos do imóvel."),
    path: "/imoveis/encargos",
    inputShape: { idImovel: id("ID do imóvel.") },
    toQuery: (a) => ({ id_imovel_imo: a.idImovel as number }),
    transform: (data, a) => encargosDoImovel(data, a.idImovel),
  },
  {
    name: "listar_lancamentos_iptu",
    title: "Listar lançamentos de IPTU",
    description:
      "Lista os lançamentos de IPTU de toda a imobiliária, sem total e sem ordem garantida. pagina e itensPorPagina vão à API: avance pagina até vir uma página vazia, que chega sem a chave data. A API não filtra por imóvel, então cada página mistura imóveis. Para um imóvel, use listar_encargos_imovel (configuração do encargo).",
    outputShape: saidaImobiliaria("Lançamentos de IPTU."),
    path: "/imoveis/lancamentosiptu",
    inputShape: { ...pagination },
  },
  {
    name: "listar_manutencoes",
    title: "Listar manutenções",
    description:
      "Lista chamados de manutenção. O conector lê todas as páginas, filtra por id, imóvel, contrato e status e pagina (20, com total). Eventos, prestadores e orçamentos: detalhar_manutencao; vistorias: listar_vistorias.",
    path: "/manutencoes",
    outputShape: SAIDA_PAGINADA_LOCAL,
    inputShape: {
      id: id("ID da manutenção.").optional(),
      idImovel: id("ID do imóvel.").optional(),
      idContrato: id("ID do contrato.").optional(),
      status: z
        .enum(Object.keys(SITUACOES_MANUTENCAO) as [string, ...string[]])
        .optional()
        .describe(`${LEGENDA_SITUACAO_MANUTENCAO}; negativos: reprovada ou cancelada.`),
      completo: z.boolean().optional().describe("Todos os campos (padrão: só os principais)."),
      pagina: z.number().int().min(1).optional().describe("Página (desde 1)."),
      itensPorPagina: z.number().int().min(1).max(100).optional().describe("Itens por página (padrão: 20)."),
    },
    // A API ignora os filtros de imóvel, contrato e status: tudo é filtrado e paginado no conector.
    toQuery: (a) => ({ id: a.id as number | undefined }),
    todasPaginas: () => ({ idCampo: "id_manutencao_man" }),
    transform: (data, a) => {
      let out = filtrarPor(data, "id_manutencao_man", a.id);
      out = filtrarPor(out, "id_imovel_imo", a.idImovel);
      out = filtrarPor(out, "id_contrato_con", a.idContrato);
      out = filtrarPor(out, "fl_situacao_man", a.status);
      if (a.completo !== true) out = selecionarCampos(out, CAMPOS_PRINCIPAIS_MANUTENCAO);
      return paginarLocalmente(out, a, 20);
    },
  },
  {
    name: "listar_vistorias",
    title: "Listar vistorias",
    description:
      "Lista vistorias pendentes e finalizadas, recentes primeiro (20, com total). Período por mês; padrão: 12 atrás a 2 à frente. fl_status_vis: 0 aguardando liberação, 1 pendente, 2 finalizada, 3 sincronizada, 4 pendente finalização, 5 recebendo, -1 excluída, -2 invalidada.",
    outputShape: saidaImobiliariaOuPaginada(
      "Vistorias: id_vistoria_vis, id_imovel_vis, dt_vistoria_vis, fl_tipo_vis, fl_status_vis.",
    ),
    path: "/vistorias",
    inputShape: {
      id: id("ID da vistoria.").optional(),
      idImovel: id("ID do imóvel.").optional(),
      idContrato: id("ID do contrato.").optional(),
      tipo: z.enum(["entrada", "saida", "periodica"]).optional().describe("Tipo de vistoria."),
      dataInicio: date("Início.").optional(),
      dataFim: date("Fim.").optional(),
      ...pagination,
    },
    ler: async (client, a) => {
      if (a.id !== undefined) return client.get("/vistorias", { id: a.id as number });
      try {
        const { vistorias, aviso } = await lerVistorias(client, mesesDoPeriodo(a.dataInicio, a.dataFim));
        return { data: vistorias, ...(aviso ? { avisoPaginacao: aviso } : {}) };
      } catch (erro) {
        // Sem a lista, para o filtro e a paginação não transformarem a falha em "total: 0".
        if (erro instanceof RespostaIlegivel) {
          const corpo = erro.resposta !== null && typeof erro.resposta === "object" ? erro.resposta : {};
          const { data: _ilegivel, ...resto } = corpo as Record<string, unknown>;
          return { ...resto, avisoPaginacao: erro.message };
        }
        throw erro;
      }
    },
    transform: (data, a) => {
      if (a.id !== undefined) return filtrarVistorias(data, a);
      return paginarLocalmente(filtrarVistorias(data, a), a, 20);
    },
  },
  {
    name: "detalhar_manutencao",
    title: "Detalhes de manutenções",
    description:
      "Consulta os eventos (dado=historico), os prestadores (dado=fornecedores) ou os orçamentos (dado=orcamentos) das manutenções. Com idManutencao, de listar_manutencoes, vêm só os daquele chamado; sem ele, os de todos. A API devolve tudo de uma vez e o conector divide em páginas de 50 por padrão, com total e totalDePaginas: avance pagina até totalDePaginas. Os dados gerais do chamado ficam em listar_manutencoes; as vistorias, em detalhar_vistoria.",
    path: "/manutencoes/historico",
    outputShape: SAIDA_PAGINADA_LOCAL,
    inputShape: {
      dado: z.enum(["historico", "fornecedores", "orcamentos"]).describe("O que consultar."),
      idManutencao: id("ID da manutenção.").optional(),
      pagina: pagination.pagina,
      itensPorPagina: z.number().int().min(1).max(500).optional().describe("Itens por página (padrão: 50)."),
    },
    pathFor: (a) =>
      a.dado === "fornecedores"
        ? "/manutencoes/fornecedores"
        : a.dado === "orcamentos"
          ? "/manutencoes/orcamentos"
          : "/manutencoes/historico",
    toQuery: (a) => ({ id: a.idManutencao as number | undefined }),
    transform: (data, a) => paginarLocalmente(filtrarPor(data, "id_manutencao_man", a.idManutencao), a, 50),
  },
  {
    name: "detalhar_vistoria",
    title: "Detalhes de vistorias",
    description:
      "Consulta o histórico de eventos das vistorias (dado=historico) ou os modelos reutilizáveis (dado=modelos). idVistoria, de listar_vistorias, restringe o histórico; nos dois modos ele, pagina e itensPorPagina vão à API, sem total. Não lista vistorias: para elas, use listar_vistorias; manutenções: detalhar_manutencao.",
    outputShape: saidaImobiliaria("Eventos do histórico ou modelos."),
    path: "/vistorias/historico",
    inputShape: {
      dado: z.enum(["historico", "modelos"]).describe("O que consultar."),
      idVistoria: id("ID da vistoria (para o histórico).").optional(),
      ...pagination,
    },
    pathFor: (a) => (a.dado === "modelos" ? "/vistorias/modelos" : "/vistorias/historico"),
    toQuery: (a) => ({
      id: a.idVistoria as number | undefined,
      ...paginaImobiliaria(a),
    }),
  },
  {
    name: "listar_despesas_contrato",
    title: "Listar despesas de contrato",
    description:
      "Lista despesas de contratos de locação. Com idContrato, o conector lê todas as páginas do contrato e pagina (50, com total). Nos testes, a API ignorou o período. Imóveis vagos: listar_despesas_imoveis_vagos; fornecedores: listar_contas_a_pagar.",
    outputShape: saidaImobiliariaOuPaginada("Despesas dos contratos."),
    path: "/despesas",
    inputShape: {
      id: id("ID da despesa.").optional(),
      idContrato: id("id_contrato_con (listar_contratos).").optional(),
      dataInicio: date("Início.").optional(),
      dataFim: date("Fim.").optional(),
      ...pagination,
    },
    toQuery: (a) => ({
      id: a.id as number | undefined,
      idContrato: a.idContrato as number | undefined,
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      ...(a.idContrato === undefined ? paginaImobiliaria(a) : {}),
    }),
    // A API filtra por idContrato, não por id_contrato_con. Aceitou 200 por página no teste, daí os 100.
    todasPaginas: (a) => (a.idContrato === undefined ? undefined : { idCampo: "id_despesa", itensPorPagina: 100 }),
    transform: (data, a) =>
      a.idContrato === undefined ? data : paginarLocalmente(filtrarPor(data, "id_contrato_con", a.idContrato), a, 50),
  },
  {
    name: "listar_despesas_imoveis_vagos",
    title: "Listar despesas de imóveis vagos",
    description:
      "Lista despesas lançadas em imóveis desocupados, sem total. idImovel, id, período (competência) e página vão à API. Com detalhado=true, a consulta usa outra rota, que traz mais campos por lançamento e não aceita id. Os nomes de proprietários vêm ocultos. Para despesas lançadas em contratos, use listar_despesas_contrato; para as contas da própria imobiliária, listar_contas_a_pagar.",
    outputShape: saidaImobiliaria("Despesas dos imóveis vagos."),
    path: "/imoveisdespesa",
    pathFor: (a) => (a.detalhado === true ? "/imoveisdespesa/listar" : "/imoveisdespesa"),
    inputShape: {
      id: id("ID da despesa (ignorado com detalhado).").optional(),
      idImovel: id("ID do imóvel.").optional(),
      dataInicio: date("Competência de.").optional(),
      dataFim: date("Competência até.").optional(),
      detalhado: z.boolean().optional().describe("Mais campos por lançamento."),
      ...pagination,
    },
    transform: (data, a) =>
      ocultarCampos(filtrarPor(data, "id_imovel_imo", a.idImovel), /^nome_proprietario(credito|debito)/),
    // Os nomes em snake_case são ignorados por esta rota: valem os mesmos de listar_repasses.
    toQuery: (a) => ({
      idLancamento: a.detalhado === true ? undefined : (a.id as number | undefined),
      ID_IMOVEL_IMO: a.idImovel as number | undefined,
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      ...paginaImobiliaria(a),
    }),
  },
  {
    name: "listar_cobrancas",
    title: "Listar cobranças (boletos) de aluguel",
    description:
      "Lista os boletos de aluguel dos inquilinos, com a composição, sem total. O período é o vencimento (sem datas nem idContrato, mês atual); idCliente (id_sacado_sac) traz todas as cobranças dele, de qualquer contrato. Prefira itensPorPagina pequeno. Liquidação no financeiro: listar_cobrancas_financeiro; atrasos de hoje: listar_inadimplencia.",
    outputShape: saidaImobiliaria("Boletos, cada um com a composição aninhada."),
    path: "/cobrancas",
    inputShape: {
      status: z
        .enum(["pendentes", "liquidadas", "canceladas", "todos"])
        .optional()
        .describe("Sem ele, vêm liquidados também."),
      dataInicio: date("Vencimento de.").optional(),
      dataFim: date("Vencimento até.").optional(),
      idContrato: id("ID do contrato.").optional(),
      idCliente: id("id_sacado_sac: todas as cobranças dele.").optional(),
      ...colunasPrincipais,
      pagina: pagination.pagina,
      itensPorPagina: z
        .number()
        .int()
        .min(1)
        .max(500)
        .optional()
        .describe("Itens por página (cada boleto traz a composição: prefira até 10)."),
    },
    toQuery: (a) => ({
      status: a.status as string | undefined,
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      idLabel: a.idContrato as number | undefined,
      todasDoClienteComId: a.idCliente as number | undefined,
      apenasColunasPrincipais: principais(a),
      ...paginaImobiliaria(a),
    }),
    transform: (data) => removerCampos(data, CAMPOS_DE_PAGAMENTO),
  },
  PESSOAS,
  {
    name: "listar_repasses",
    title: "Listar repasses aos proprietários",
    description:
      "Lista lançamentos de repasse aos proprietários (aluguel, descontos e créditos), sem total e sem ordem garantida. id_repasse_rep preenchido indica item já repassado, e fl_status_imod 0 é pendente e 2 é faturado. O período é a competência, e nomes de proprietários vêm ocultos. Não serve para boletos do inquilino: para eles, use listar_cobrancas.",
    outputShape: saidaImobiliaria(
      "Lançamentos: id_imovel_imo, id_repasse_rep, fl_status_imod, id_proprietariocredito_imod, id_proprietariodebito_imod.",
    ),
    path: "/imoveisdespesa",
    inputShape: {
      apenasNaoRepassados: z.boolean().optional().describe("Só os ainda não repassados."),
      status: z.enum(["pendentes", "faturados", "ativos"]).optional().describe("Status do lançamento, como na API."),
      semBoleto: z.boolean().optional().describe("Só sem boleto emitido."),
      idImovel: id("ID do imóvel.").optional(),
      idContrato: id("ID do contrato.").optional(),
      idImovelSemContrato: id("Imóvel sem contrato ativo.").optional(),
      idLancamento: id("ID do lançamento.").optional(),
      proprietariosSemContrato: z
        .array(z.number().int().positive())
        .max(50)
        .optional()
        .describe("Proprietários de imóveis sem contrato."),
      dataInicio: date("Competência de.").optional(),
      dataFim: date("Competência até.").optional(),
      pagina: z.number().int().min(1).optional().describe("Página (desde 1)."),
      itensPorPagina: z.number().int().min(1).max(100).optional().describe("Itens por página."),
    },
    toQuery: (a) => ({
      apenasNaoRepassadas: a.apenasNaoRepassados === true ? 1 : undefined,
      status: a.status as string | undefined,
      SOMENTE_SEM_BOLETO: a.semBoleto === true ? 1 : undefined,
      ID_IMOVEL_IMO: a.idImovel as number | undefined,
      ID_CONTRATO_CON: a.idContrato as number | undefined,
      ID_IMOVEL_SEM_CONTRATO: a.idImovelSemContrato as number | undefined,
      idLancamento: a.idLancamento as number | undefined,
      IDS_PROPRIETARIOS_SEM_CONTRATO: (a.proprietariosSemContrato as number[] | undefined)?.join(","),
      dtInicio: toSuperlogicaDate(a.dataInicio),
      dtFim: toSuperlogicaDate(a.dataFim),
      ...paginaImobiliaria(a),
    }),
    transform: (data) => ocultarCampos(data, /^nome_proprietario(credito|debito)/),
  },
];
