// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 danielsdian e colaboradores do mcp-imobiliarias
/**
 * Saldo do momento. /caixa/saldo traz o saldo fechado até dt_ordenacao (a véspera): o conector soma a ele
 * os lançamentos liquidados (fl_status_mov 1) do /caixa entre o dia seguinte e hoje, como orientou o
 * suporte da Superlógica. Conferido com a API real em 31/12/2026: o saldo de um dia é o "Saldo anterior"
 * mais os liquidados dele, sem os lançamentos em aberto, no caixa geral e por conta. A janela do /caixa vai
 * por dt_ordenacao, não pelo vencimento.
 */

import type { SuperlogicaClient } from "./client.js";
import { naLista } from "./ferramentas/comum.js";
import { itensDe, legivel } from "./paginas.js";
import { ehLiquidado, ehSaldoAnterior } from "./relatorios/coleta.js";
import { type Dia, diaDaApi, diaParaApi, somarDias, valorNumerico } from "./relatorios/datas.js";
import { hojeDia } from "./vistorias.js";

type Registro = Record<string, unknown>;

const centavos = (v: unknown) => Math.round(valorNumerico(v) * 100);

type Momento = { saldo_do_momento: string; lancamentos_somados: number } | { avisoSaldo: string };
type Periodo = { idConta: number | undefined; de: Dia; hoje: Dia };

const semSoma = (motivo: string) => ({
  avisoSaldo: `${motivo} O saldo vai só até dt_ordenacao: confira os lançamentos seguintes em consultar_extrato_caixa.`,
});

/** As linhas do /caixa no período, ou o motivo de não dar para usá-las. */
async function lerExtrato(client: SuperlogicaClient, { idConta, de, hoje }: Periodo): Promise<Registro[] | string> {
  let resposta: unknown;
  try {
    resposta = await client.getFinanceiro("/caixa", {
      dtInicio: diaParaApi(de),
      dtFim: diaParaApi(hoje),
      idConta,
      flcreditodebito: 0,
    });
  } catch {
    return "Não foi possível ler o extrato.";
  }
  if (!legivel(resposta)) return "A API respondeu o extrato num formato que o conector não lê.";
  return (itensDe(resposta) ?? []) as Registro[];
}

/** Sem data, ou de fora do período, não há como saber se o lançamento já está no saldo fechado. */
function foraDoPeriodo(item: Registro, { de, hoje }: Periodo): boolean {
  const dia = diaDaApi(item.dt_ordenacao);
  return !dia || dia < de || dia > hoje;
}

async function somarDesde(client: SuperlogicaClient, fechado: number, periodo: Periodo): Promise<Momento> {
  const itens = await lerExtrato(client, periodo);
  if (typeof itens === "string") return semSoma(itens);
  // Sem a linha de abertura não há como saber se o extrato parte do mesmo saldo.
  const abertura = itens.find((item) => ehSaldoAnterior(item));
  if (abertura?.saldo === undefined || centavos(abertura.saldo) !== fechado)
    return semSoma("O extrato não abre com o mesmo saldo consultado.");
  const liquidados = itens.filter((item) => ehLiquidado(item) && !ehSaldoAnterior(item));
  if (liquidados.some((item) => foraDoPeriodo(item, periodo)))
    return semSoma("O extrato trouxe lançamento sem data ou de fora do período pedido.");
  return somar(fechado, liquidados);
}

function somar(fechado: number, liquidados: Registro[]): Momento {
  const total = liquidados.reduce((soma, item) => soma + centavos(item.vl_valor_mov), fechado);
  return { saldo_do_momento: (total / 100).toFixed(2), lancamentos_somados: liquidados.length };
}

/** Saldo fechado num dia posterior a hoje não é o saldo do momento; fechado hoje, não há o que somar. */
function momentoDe(client: SuperlogicaClient, fechado: number, periodo: Periodo): Momento | Promise<Momento> {
  if (periodo.de <= periodo.hoje) return somarDesde(client, fechado, periodo);
  if (periodo.de === somarDias(periodo.hoje, 1)) return somar(fechado, []);
  return semSoma("A API respondeu o saldo com data posterior a hoje.");
}

/** A resposta de /caixa/saldo, com saldo_do_momento (ou avisoSaldo) na linha do saldo. */
export async function lerSaldoCaixa(
  client: SuperlogicaClient,
  args: Record<string, unknown>,
  hoje: Dia = hojeDia(),
): Promise<unknown> {
  const idConta = args.idConta as number | undefined;
  const resposta = await client.getFinanceiro("/caixa/saldo", { idConta });
  if (!legivel(resposta)) return resposta;
  const [linha] = (itensDe(resposta) ?? []) as Registro[];
  const dia = diaDaApi(linha?.dt_ordenacao);
  if (!dia || linha?.saldo === undefined) return resposta;
  const momento = await momentoDe(client, centavos(linha.saldo), { idConta, de: somarDias(dia, 1), hoje });
  return naLista(resposta, (itens) => [{ ...(linha as object), ...momento }, ...itens.slice(1)]);
}
