// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Leitura de /vistorias. Sem filtro, a API só traz as pendentes do mês atual. As finalizadas pedem
 * status=finalizada, e o período vai em dtInicioMensal e dtFimMensal (meses inteiros, como na tela do
 * ERP). Cada consulta para em 50 registros, itensPorPagina não muda isso e a página 2 vem vazia
 * (conferido em 28/12/2026): ao bater no teto, o conector divide o período ao meio.
 */

import type { SuperlogicaClient } from "./client.js";
import { legivel } from "./paginas.js";
import { type Dia, diaDaApi, diaDaEntrada, diaParaApi, fatiasMensais, somarMeses } from "./relatorios/datas.js";

type Registro = Record<string, unknown>;

export const TETO_VISTORIAS = 50;
export const MAX_MESES_VISTORIAS = 120;
/** Sem status vêm as pendentes; as finalizadas são outra consulta. */
const CONSULTAS = [undefined, "finalizada"] as const;

/** Corpo que não dá para contar: a ferramenta repassa como veio e o resumo vira erro. */
export class RespostaIlegivel extends Error {
  constructor(readonly resposta: unknown) {
    super("A API respondeu /vistorias num formato que o conector não lê. Confira no ERP.");
  }
}

/** Hoje no fuso do ERP. Em UTC, das 21h à meia-noite de Brasília o dia já seria o seguinte. */
export const hojeDia = (agora: Date = new Date()): Dia =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(agora);

/** Meses inteiros do período. Sem datas: de 12 meses atrás até 2 à frente, para pegar as agendadas. */
export function mesesDoPeriodo(dataInicio?: unknown, dataFim?: unknown, hoje: Dia = hojeDia()): Array<[Dia, Dia]> {
  const primeiro = (dia: Dia) => `${dia.slice(0, 7)}-01`;
  const informado = (v: unknown) => (typeof v === "string" ? diaDaEntrada(v) : undefined);
  const de = informado(dataInicio);
  const ate = informado(dataFim);
  if (de && ate && de > ate) throw new Error("dataInicio é posterior a dataFim.");
  const fimPadrao = somarMeses(hoje, 2);
  const fim = ate ?? (de && de > fimPadrao ? de : fimPadrao);
  const inicio = primeiro(de ?? somarMeses(primeiro(ate ?? hoje), -12));
  const fimDoUltimoMes = somarMeses(primeiro(fim), 1);
  const meses = fatiasMensais(inicio, fimDoUltimoMes).slice(0, -1);
  if (meses.length > MAX_MESES_VISTORIAS)
    throw new Error(`Período grande demais: peça no máximo ${MAX_MESES_VISTORIAS} meses por vez.`);
  return meses;
}

async function lerSituacao(
  client: SuperlogicaClient,
  status: (typeof CONSULTAS)[number],
  meses: Array<[Dia, Dia]>,
  cheios: Set<string>,
): Promise<Registro[]> {
  const inicio = meses[0][0];
  const resposta = await client.get("/vistorias", {
    status,
    dtInicioMensal: diaParaApi(inicio),
    dtFimMensal: diaParaApi(meses[meses.length - 1][1]),
  });
  if (!legivel(resposta)) throw new RespostaIlegivel(resposta);
  const data = Array.isArray(resposta) ? resposta : (resposta as { data?: unknown }).data;
  const itens = Array.isArray(data) ? (data as Registro[]) : [];
  if (itens.length < TETO_VISTORIAS) return itens;
  if (meses.length === 1) {
    cheios.add(`${inicio.slice(5, 7)}/${inicio.slice(0, 4)}`);
    return itens;
  }
  const meio = Math.ceil(meses.length / 2);
  const antes = await lerSituacao(client, status, meses.slice(0, meio), cheios);
  return [...antes, ...(await lerSituacao(client, status, meses.slice(meio), cheios))];
}

const diaDaVistoria = (v: Registro) => diaDaApi(v.dt_vistoria_vis) ?? "";

/** Vistorias do período, da mais recente à mais antiga; aviso quando um mês passa do teto da API. */
export async function lerVistorias(
  client: SuperlogicaClient,
  meses: Array<[Dia, Dia]>,
): Promise<{ vistorias: Registro[]; aviso?: string }> {
  const cheios = new Set<string>();
  // Registro sem id entra por ele mesmo, para não sumir na deduplicação.
  const porId = new Map<unknown, Registro>();
  for (const status of CONSULTAS) {
    for (const v of await lerSituacao(client, status, meses, cheios))
      porId.set(v.id_vistoria_vis ? String(v.id_vistoria_vis) : v, v);
  }
  const vistorias = [...porId.values()].sort((a, b) => diaDaVistoria(b).localeCompare(diaDaVistoria(a)));
  if (cheios.size === 0) return { vistorias };
  return {
    vistorias,
    aviso: `Lista incompleta: a API para em ${TETO_VISTORIAS} registros por consulta, atingidos em ${[...cheios].join(", ")}.`,
  };
}
