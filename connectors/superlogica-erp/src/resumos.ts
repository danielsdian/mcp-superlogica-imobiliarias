// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Ferramentas de resumo: juntam várias rotas GET numa resposta só, para perguntas do dia a dia
 * ("como está o AP0038?", "o que há em aberto com a Fulana?"). Só chamam rotas da lista
 * READ_ONLY_PATHS, com parâmetros fixos; nenhuma rota ou caminho vem do modelo.
 *
 * Cada parte é consultada de forma independente: se uma falhar, o resumo traz o erro dela
 * no lugar e o resto continua.
 */

import type { ToolDefinition } from "@mcp-imobiliarias/core/tool.js";
import { z } from "zod";
import type { QueryParams, ReadOnlyPath, SuperlogicaClient } from "./client.js";
import { buscarTodasPaginas, legivel } from "./paginas.js";
import { somarMeses } from "./relatorios/datas.js";
import {
  CAMPOS_DE_PAGAMENTO,
  CAMPOS_PRINCIPAIS_MANUTENCAO,
  ocultarCampos,
  removerCampos,
  SITUACOES_MANUTENCAO,
} from "./tools.js";
import { hojeDia, lerVistorias, mesesDoPeriodo } from "./vistorias.js";

type Registro = Record<string, unknown>;

/** Extrai a lista de uma resposta nos dois formatos da Superlógica (lista direta ou { data: [...] }). */
export function lista(data: unknown): Registro[] {
  const bruto = Array.isArray(data)
    ? data
    : data !== null && typeof data === "object" && Array.isArray((data as { data?: unknown }).data)
      ? (data as { data: unknown[] }).data
      : [];
  return bruto.filter((item): item is Registro => item !== null && typeof item === "object" && !Array.isArray(item));
}

/** Copia só os campos pedidos que existem e não estão vazios. */
export function campos(item: Registro, nomes: readonly string[]): Registro {
  const out: Registro = {};
  for (const nome of nomes) {
    const v = item[nome];
    if (v !== undefined && v !== null && v !== "") out[nome] = v;
  }
  return out;
}

/** Só os campos simples (sem listas e objetos aninhados, como a composição de uma cobrança). */
export function escalares(item: Registro): Registro {
  const out: Registro = {};
  for (const [k, v] of Object.entries(item)) {
    if (v !== null && typeof v === "object") continue;
    // Campos *_formatado da Superlógica trazem HTML: o resto do registro já tem a informação.
    if (k.endsWith("_formatado")) continue;
    out[k] = v;
  }
  return out;
}

/**
 * Links para as telas do ERP (só abrem para quem está logado no Superlógica). Montados aqui, sem
 * chamar a API: a rota /contratos/imprimir gera o link, mas registra uma impressão no ERP.
 */
export function linkErp(baseUrl: string, tela: "imoveis" | "contratos" | "pessoas", id: unknown): string | undefined {
  if (id === undefined || id === null || !/^\d+$/u.test(String(id))) return undefined;
  return `${baseUrl.replace(/\/api\/?$/u, "")}/${tela}/id/${id}`;
}

const mesmo = (a: unknown, b: unknown) => a !== undefined && a !== null && String(a) === String(b);

/** Datas da Superlógica (MM/DD/AAAA, às vezes com hora) em número comparável. */
export function ordemData(valor: unknown): number {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})/u.exec(String(valor ?? ""));
  return m ? Number(`${m[3]}${m[1]}${m[2]}`) : 0;
}

function resumirTexto(valor: unknown, max = 300): unknown {
  return typeof valor === "string" && valor.length > max ? `${valor.slice(0, max)}…` : valor;
}

/** Resultado de uma parte do resumo: os dados, ou o erro dela sem derrubar as outras. */
async function parte<T>(fn: () => Promise<T>): Promise<T | { erro: string }> {
  try {
    return await fn();
  } catch (err) {
    return { erro: (err as Error).message };
  }
}

const CAMPOS_IMOVEL = [
  "id_imovel_imo",
  "st_identificador_imo",
  "endereco_formatado",
  "st_endereco_imo",
  "st_numero_imo",
  "st_complemento_imo",
  "st_bairro_imo",
  "st_cidade_imo",
  "st_estado_imo",
  "vl_aluguel_imo",
  "vl_condominio_imo",
  "fl_status_imo",
];

const CAMPOS_CONTATO = [
  "id_pessoa_pes",
  "id_sacado_sac",
  "st_nome_pes",
  "st_fantasia_pes",
  "st_celular_pes",
  "st_telefone_pes",
  "st_email_pes",
];
const CAMPOS_PROPRIETARIO = [...CAMPOS_CONTATO, "fl_principal_prb", "nm_fracao_prb"];
const CAMPOS_INQUILINO = [...CAMPOS_CONTATO, "st_nomeinquilino", "fl_principal_inq", "nm_fracao_inq"];

const CAMPOS_CONTRATO = [
  "id_contrato_con",
  "codigo_contrato",
  "id_imovel_imo",
  "dt_inicio_con",
  "dt_fim_con",
  "vl_aluguel_con",
  "nm_diavencimento_con",
  "tx_adm_con",
  "dt_ultimoreajuste_con",
  "nm_mesreajuste_con",
  "fl_garantia_con",
  "fl_status_con",
  "fl_ativo_con",
  "nome_proprietario",
];

const CAMPOS_VISTORIA = [
  "id_vistoria_vis",
  "dt_vistoria_vis",
  "fl_tipo_vis",
  "fl_status_vis",
  "codigo_contrato",
  "st_vistoriador",
  "st_observacao_vis",
];

const CAMPOS_PESSOA = [...CAMPOS_CONTATO, "st_cidade_pes", "st_estado_pes"];

/** Repasses: nomes de proprietários de crédito e débito ocultos, como em listar_repasses. */
const OCULTAR_REPASSE = /^nome_proprietario(credito|debito)/u;

function resumoContrato(c: Registro): Registro {
  const out = campos(c, CAMPOS_CONTRATO);
  const inquilinos = Array.isArray(c.inquilinos) ? (c.inquilinos as Registro[]) : [];
  if (inquilinos.length) out.inquilinos = inquilinos.map((i) => campos(i, CAMPOS_INQUILINO));
  return out;
}

/** Concluída (6), reprovada e canceladas (negativos) estão encerradas; as demais, em aberto. */
const encerrada = (situacao: string) => situacao === "6" || situacao.startsWith("-");

function resumoManutencoes(todas: Registro[], max: number) {
  const ativas = todas.filter((m) => String(m.fl_desativada_man ?? "0") !== "1");
  ativas.sort((a, b) => ordemData(b.dt_criacao_man) - ordemData(a.dt_criacao_man));
  const resumir = (m: Registro) => ({
    ...campos(m, CAMPOS_PRINCIPAIS_MANUTENCAO),
    situacao: SITUACOES_MANUTENCAO[String(m.fl_situacao_man)],
    st_descricao_man: resumirTexto(m.st_descricao_man),
  });
  const emAberto = ativas.filter((m) => !encerrada(String(m.fl_situacao_man ?? "")));
  return {
    total: ativas.length,
    emAberto: { total: emAberto.length, itens: emAberto.slice(0, max).map(resumir) },
    recentes: ativas.slice(0, max).map(resumir),
  };
}

/** Todos os registros de uma listagem. Falha em vez de resumir uma lista pela metade ou ilegível. */
async function todos(
  client: SuperlogicaClient,
  rota: ReadOnlyPath,
  params: QueryParams,
  idCampo: string,
  itensPorPagina?: number,
): Promise<Registro[]> {
  const resposta = await buscarTodasPaginas((pagina, n) => client.get(rota, { ...params, pagina, itensPorPagina: n }), {
    idCampo,
    itensPorPagina,
  });
  const aviso = (resposta as { avisoPaginacao?: string } | null)?.avisoPaginacao;
  if (aviso) throw new Error(aviso);
  if (!legivel(resposta))
    throw new Error(
      `A API respondeu ${rota} num formato que o conector não lê: não dá para afirmar que não há registros. Confira no ERP.`,
    );
  return lista(resposta);
}

/** Campos escalares, sem token, chave de acesso, cartão ou Pix. */
const semPagamento = (r: Registro) => escalares(removerCampos(r, CAMPOS_DE_PAGAMENTO) as Registro);

function resumoRepasses(itens: Registro[], max: number) {
  const pendentes = itens.filter(
    (r) =>
      r.id_repasse_rep === undefined ||
      r.id_repasse_rep === null ||
      r.id_repasse_rep === "" ||
      r.id_repasse_rep === "0",
  );
  return {
    total: pendentes.length,
    itens: pendentes.slice(0, max).map((r) => ocultarCampos(semPagamento(r), OCULTAR_REPASSE)),
  };
}

async function cobrancasPendentes(client: SuperlogicaClient, filtro: QueryParams, max: number) {
  const itens = await todos(
    client,
    "/cobrancas",
    { status: "pendentes", apenasColunasPrincipais: 1, ...filtro },
    "id_recebimento_recb",
  );
  return { total: itens.length, itens: itens.slice(0, max).map(semPagamento) };
}

/** Busca o imóvel pelo ID ou pelo código da imobiliária (st_identificador_imo). */
async function acharImovel(
  client: SuperlogicaClient,
  args: Registro,
): Promise<{ imovel?: Registro; candidatos?: Registro[] }> {
  if (args.id !== undefined) {
    const [imovel] = lista(await client.get("/imoveis", { id: args.id as number })).filter((i) =>
      mesmo(i.id_imovel_imo, args.id),
    );
    return { imovel };
  }
  const codigo = String(args.codigo).trim();
  const achados = lista(await client.get("/imoveis", { pesquisa: codigo, comStatus: "todos", itensPorPagina: 50 }));
  const exato = achados.find((i) => String(i.st_identificador_imo ?? "").toUpperCase() === codigo.toUpperCase());
  return exato ? { imovel: exato } : { candidatos: achados.slice(0, 5).map((i) => campos(i, CAMPOS_IMOVEL)) };
}

/** Anos que o resumo recua, um de cada vez, atrás da última vistoria do imóvel. */
const ANOS_DE_VISTORIAS = 5;

/** A API não filtra vistorias por imóvel: o conector lê o período e procura em id_imovel_vis. */
async function ultimaVistoria(client: SuperlogicaClient, idImovel: string | number) {
  const hoje = hojeDia();
  for (let ano = 0; ano < ANOS_DE_VISTORIAS; ano++) {
    const fim = somarMeses(hoje, ano === 0 ? 2 : -12 * ano);
    // A janela mais antiga leva também o mês de cinco anos atrás.
    const recuo = -12 * (ano + 1) + (ano === ANOS_DE_VISTORIAS - 1 ? 0 : 1);
    const meses = mesesDoPeriodo(somarMeses(hoje, recuo), fim, hoje);
    const { vistorias, aviso } = await lerVistorias(client, meses);
    const doImovel = vistorias.find((v) => mesmo(v.id_imovel_vis ?? v.id_imovel_imo, idImovel));
    // Com a lista cortada, a achada segue valendo, com o aviso: pode haver outra mais recente.
    if (doImovel) return { ...campos(doImovel, CAMPOS_VISTORIA), ...(aviso ? { aviso } : {}) };
    if (aviso) throw new Error(aviso);
  }
  return `nenhuma vistoria nos últimos ${ANOS_DE_VISTORIAS} anos`;
}

async function situacaoImovel(client: SuperlogicaClient, baseUrl: string, args: Registro): Promise<unknown> {
  if (args.id === undefined && args.codigo === undefined)
    throw new Error("Informe o código do imóvel (ex.: AP0038) ou o ID.");
  const { imovel, candidatos } = await acharImovel(client, args);
  if (!imovel) {
    return {
      erro: "Imóvel não encontrado com esse código ou ID.",
      ...(candidatos?.length ? { parecidos: candidatos, dica: "Repita com o id_imovel_imo de um destes." } : {}),
    };
  }
  const idImovel = imovel.id_imovel_imo as string | number;
  const max = (args.maxItens as number | undefined) ?? 10;

  const [contratos, repasses, manutencoes, vistoria] = await Promise.all([
    parte(async () =>
      lista(
        await client.get("/contratos", {
          idImoveis: [idImovel],
          comStatus: "ativos",
          comDadosDosInquilinos: 1,
          comDadosDosProprietarios: 0,
          comDadosDosImoveis: 0,
        }),
      ).filter((c) => mesmo(c.id_imovel_imo, idImovel)),
    ),
    parte(async () =>
      resumoRepasses(
        (
          await todos(
            client,
            "/imoveisdespesa",
            { apenasNaoRepassadas: 1, ID_IMOVEL_IMO: idImovel },
            "id_lancamento_imod",
            100,
          )
        ).filter((r) => r.id_imovel_imo === undefined || mesmo(r.id_imovel_imo, idImovel)),
        max,
      ),
    ),
    // A API ignora o filtro de imóvel: filtra aqui, depois de ler todas as páginas.
    parte(async () =>
      resumoManutencoes(
        (await todos(client, "/manutencoes", {}, "id_manutencao_man")).filter((m) => mesmo(m.id_imovel_imo, idImovel)),
        5,
      ),
    ),
    parte(() => ultimaVistoria(client, idImovel)),
  ]);

  const contratoAtivo = Array.isArray(contratos) ? contratos[0] : undefined;
  const cobrancas = contratoAtivo
    ? await parte(() => cobrancasPendentes(client, { idLabel: contratoAtivo.id_contrato_con as string }, max))
    : { total: 0 };
  const proprietarios = Array.isArray(imovel.proprietarios_beneficiarios)
    ? (imovel.proprietarios_beneficiarios as Registro[]).map((p) => campos(p, CAMPOS_PROPRIETARIO))
    : undefined;

  return {
    imovel: { ...campos(imovel, CAMPOS_IMOVEL), link_erp: linkErp(baseUrl, "imoveis", idImovel) },
    proprietarios,
    contratoAtivo: Array.isArray(contratos)
      ? contratoAtivo
        ? { ...resumoContrato(contratoAtivo), link_erp: linkErp(baseUrl, "contratos", contratoAtivo.id_contrato_con) }
        : "nenhum contrato ativo"
      : contratos,
    ...(Array.isArray(contratos) && contratos.length > 1
      ? { outrosContratosAtivos: contratos.slice(1).map(resumoContrato) }
      : {}),
    cobrancasPendentes: cobrancas,
    repassesPendentes: repasses,
    manutencoes,
    ultimaVistoria: vistoria,
  };
}

const soDigitos = (v: unknown) => String(v ?? "").replaceAll(/\D/gu, "");

/** Busca a pessoa pelo ID, pelo CPF/CNPJ (comparado só com os dígitos) ou pelo nome. */
async function acharPessoa(
  client: SuperlogicaClient,
  args: Registro,
): Promise<{ pessoa?: Registro; candidatos?: Registro[] }> {
  if (args.id !== undefined) {
    const [pessoa] = lista(await client.get("/pessoas", { id: args.id as number })).filter((p) =>
      mesmo(p.id_pessoa_pes, args.id),
    );
    return { pessoa };
  }
  if (args.cpfCnpj !== undefined) {
    const doc = soDigitos(args.cpfCnpj);
    const achados = lista(await client.get("/pessoas", { pesquisa: doc, itensPorPagina: 50 }));
    const pessoa = achados.find((p) => [p.st_cnpj_pes, p.st_cpf_pes].some((v) => soDigitos(v) === doc));
    return { pessoa };
  }
  const achados = lista(await client.get("/pessoas", { pesquisa: String(args.nome).trim(), itensPorPagina: 50 }));
  if (achados.length === 1) return { pessoa: achados[0] };
  const nome = String(args.nome).trim().toLowerCase();
  const exatos = achados.filter(
    (p) =>
      String(p.st_nome_pes ?? "")
        .trim()
        .toLowerCase() === nome,
  );
  if (exatos.length === 1) return { pessoa: exatos[0] };
  return { candidatos: achados.slice(0, 10).map((p) => campos(p, CAMPOS_PESSOA)) };
}

async function contratosDa(
  client: SuperlogicaClient,
  filtro: QueryParams,
  idPessoa: unknown,
  chave: "inquilinos" | "proprietarios_beneficiarios",
  status: string,
) {
  const contratos = await todos(
    client,
    "/contratos",
    {
      ...filtro,
      comStatus: status,
      comDadosDosInquilinos: chave === "inquilinos" ? 1 : 0,
      comDadosDosProprietarios: chave === "proprietarios_beneficiarios" ? 1 : 0,
      comDadosDosImoveis: 0,
    },
    "id_contrato_con",
  );
  // Confere no conector que a pessoa está mesmo no contrato (caso a API ignore o filtro).
  const itens = contratos
    .filter((c) => !Array.isArray(c[chave]) || (c[chave] as Registro[]).some((p) => mesmo(p.id_pessoa_pes, idPessoa)))
    .map((c) => campos(c, CAMPOS_CONTRATO));
  return { total: itens.length, itens };
}

async function situacaoPessoa(client: SuperlogicaClient, baseUrl: string, args: Registro): Promise<unknown> {
  if (args.id === undefined && args.cpfCnpj === undefined && args.nome === undefined) {
    throw new Error("Informe o nome, o CPF/CNPJ ou o ID da pessoa (id_pessoa_pes).");
  }
  const { pessoa, candidatos } = await acharPessoa(client, args);
  if (!pessoa) {
    return candidatos?.length
      ? { erro: "Mais de uma pessoa encontrada.", candidatos, dica: "Repita com o id_pessoa_pes da pessoa certa." }
      : { erro: "Pessoa não encontrada." };
  }
  const idPessoa = pessoa.id_pessoa_pes as string | number;
  const idSacado = pessoa.id_sacado_sac as string | number | undefined;
  const status = args.incluirEncerrados === true ? "todos" : "ativos";
  const max = (args.maxItens as number | undefined) ?? 10;

  const [comoInquilino, comoProprietario, imoveis, cobrancas, repasses] = await Promise.all([
    parte(() => contratosDa(client, { INQUILINOS: String(idPessoa) }, idPessoa, "inquilinos", status)),
    parte(() =>
      contratosDa(client, { PROPRIETARIOS: String(idPessoa) }, idPessoa, "proprietarios_beneficiarios", status),
    ),
    parte(async () => {
      const itens = (
        await todos(client, "/imoveis", { PROPRIETARIOS: String(idPessoa), comStatus: "todos" }, "id_imovel_imo")
      )
        .filter(
          (i) =>
            !Array.isArray(i.proprietarios_beneficiarios) ||
            (i.proprietarios_beneficiarios as Registro[]).some((p) => mesmo(p.id_pessoa_pes, idPessoa)),
        )
        .map((i) => campos(i, CAMPOS_IMOVEL));
      return { total: itens.length, itens };
    }),
    idSacado !== undefined && idSacado !== "" && idSacado !== "0"
      ? parte(() => cobrancasPendentes(client, { todasDoClienteComId: idSacado }, max))
      : Promise.resolve({ total: 0, aviso: "pessoa sem cadastro de cliente (id_sacado_sac) no ERP" }),
    // A rota de repasses não filtra por proprietário com contrato: filtra aqui pelos IDs de crédito e débito.
    parte(async () =>
      resumoRepasses(
        (await todos(client, "/imoveisdespesa", { apenasNaoRepassadas: 1 }, "id_lancamento_imod", 100)).filter(
          (r) => mesmo(r.id_proprietariocredito_imod, idPessoa) || mesmo(r.id_proprietariodebito_imod, idPessoa),
        ),
        max,
      ),
    ),
  ]);

  return {
    pessoa: { ...campos(pessoa, CAMPOS_PESSOA), link_erp: linkErp(baseUrl, "pessoas", idPessoa) },
    contratosComoInquilino: comoInquilino,
    contratosComoProprietario: comoProprietario,
    imoveisComoProprietario: imoveis,
    cobrancasPendentes: cobrancas,
    repassesPendentes: repasses,
  };
}

const maxItens = z
  .number()
  .int()
  .min(1)
  .max(50)
  .optional()
  .describe("Itens listados por parte (padrão: 10); o total vem sempre.");

const registro = z.record(z.string(), z.unknown());

/** Rotas usadas pelos resumos (todas GET e todas em READ_ONLY_PATHS); serve de documentação e para testes. */
export const ROTAS_RESUMOS: readonly ReadOnlyPath[] = [
  "/imoveis",
  "/pessoas",
  "/contratos",
  "/cobrancas",
  "/imoveisdespesa",
  "/manutencoes",
  "/vistorias",
];

export function resumoTools(client: SuperlogicaClient, baseUrl: string): ToolDefinition[] {
  return [
    {
      name: "consultar_situacao_imovel",
      title: "Situação de um imóvel",
      description:
        "Resume um imóvel numa só chamada: proprietários, contrato ativo, inquilinos, cobranças e repasses pendentes, manutenções e última vistoria, com links do ERP. Comece por aqui quando a pergunta for sobre um imóvel; as ferramentas listar_* servem para filtrar ou ver mais. Informe codigo ou id (com os dois, vale o id); sem código exato, devolve erro com até 5 parecidos, e uma parte que falha traz o próprio erro. Para vários imóveis, use listar_imoveis.",
      inputShape: {
        codigo: z
          .string()
          .regex(/^[A-Za-z0-9._/-]{1,30}$/u, "Use o código do imóvel, como AP0038")
          .optional()
          .describe("Código do imóvel, ex.: AP0038."),
        id: z.number().int().positive().optional().describe("id_imovel_imo."),
        maxItens,
      },
      outputShape: {
        imovel: registro.optional(),
        proprietarios: z.array(registro).optional(),
        contratoAtivo: z.union([registro, z.string()]).optional(),
        outrosContratosAtivos: z.array(registro).optional(),
        cobrancasPendentes: registro.optional(),
        repassesPendentes: registro.optional(),
        manutencoes: registro.optional(),
        ultimaVistoria: z.union([registro, z.string()]).optional(),
        erro: z.string().optional(),
        parecidos: z.array(registro).optional(),
        dica: z.string().optional(),
      },
      run: (args) => situacaoImovel(client, baseUrl, args),
    },
    {
      name: "consultar_situacao_pessoa",
      title: "Situação de uma pessoa",
      description:
        "Resume uma pessoa numa chamada: contatos, contratos como inquilino e como proprietário, imóveis, cobranças e repasses pendentes.\n\nA busca usa o id; sem ele, o cpfCnpj; sem os dois, o nome. Se houver vários com o mesmo nome, devolve até 10 candidatos, para repetir a chamada com o id. Se ninguém for achado, devolve erro de pessoa não encontrada.\n\nO parâmetro maxItens limita cada lista, mas o total de cada parte vem sempre. Com incluirEncerrados, entram também os contratos encerrados.\n\nPara buscas amplas, use listar_pessoas.",
      inputShape: {
        nome: z.string().min(2).max(200).optional().describe("Nome ou parte."),
        cpfCnpj: z
          .string()
          .regex(/^[\d.\-/ ]{11,20}$/u, "CPF ou CNPJ, com ou sem pontuação")
          .optional()
          .describe("CPF ou CNPJ (só para a busca)."),
        id: z.number().int().positive().optional().describe("id_pessoa_pes."),
        incluirEncerrados: z.boolean().optional().describe("Incluir contratos encerrados."),
        maxItens,
      },
      outputShape: {
        pessoa: registro.optional(),
        contratosComoInquilino: registro.optional(),
        contratosComoProprietario: registro.optional(),
        imoveisComoProprietario: registro.optional(),
        cobrancasPendentes: registro.optional(),
        repassesPendentes: registro.optional(),
        erro: z.string().optional(),
        candidatos: z.array(registro).optional(),
        dica: z.string().optional(),
      },
      run: (args) => situacaoPessoa(client, baseUrl, args),
    },
  ];
}
