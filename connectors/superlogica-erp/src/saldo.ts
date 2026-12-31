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
import { legivel } from "./paginas.js";
import { ehLiquidado, ehSaldoAnterior } from "./relatorios/coleta.js";
import { type Dia, diaDaApi, diaParaApi, somarDias, valorNumerico } from "./relatorios/datas.js";
import { hojeDia } from "./vistorias.js";

type Registro = Record<string, unknown>;

const centavos = (v: unknown) => Math.round(valorNumerico(v) * 100);
const lista = (resposta: unknown): Registro[] => {
  const data = Array.isArray(resposta) ? resposta : (resposta as { readonly data?: unknown }).data;
  return Array.isArray(data) ? (data as Registro[]) : [];
};

type Momento = { saldo_do_momento: string; lancamentos_somados: number } | { avisoSaldo: string };

async function somarDesde(
  client: SuperlogicaClient,
  idConta: number | undefined,
  fechado: number,
  de: Dia,
  hoje: Dia,
): Promise<Momento> {
  const semSoma = (motivo: string) => ({
    avisoSaldo: `${motivo} O saldo vai só até dt_ordenacao: confira os lançamentos seguintes em consultar_extrato_caixa.`,
  });
  let itens: Registro[] = [];
  if (de <= hoje) {
    let resposta: unknown;
    try {
      resposta = await client.getFinanceiro("/caixa", {
        dtInicio: diaParaApi(de),
        dtFim: diaParaApi(hoje),
        idConta,
        flcreditodebito: 0,
      });
    } catch {
      return semSoma("Não foi possível ler o extrato.");
    }
    if (!legivel(resposta)) return semSoma("A API respondeu o extrato num formato que o conector não lê.");
    itens = lista(resposta);
    // Sem a linha de abertura não há como saber se o extrato parte do mesmo saldo.
    const abertura = itens.find(ehSaldoAnterior);
    if (abertura?.saldo === undefined || centavos(abertura.saldo) !== fechado)
      return semSoma("O extrato não abre com o mesmo saldo consultado.");
  }
  const liquidados = itens.filter((item) => ehLiquidado(item) && !ehSaldoAnterior(item));
  // Um lançamento de antes do corte já está no saldo fechado: somá-lo o contaria duas vezes.
  const foraDoPeriodo = liquidados.some((item) => {
    const dia = diaDaApi(item.dt_ordenacao);
    return dia !== undefined && (dia < de || dia > hoje);
  });
  if (foraDoPeriodo) return semSoma("O extrato trouxe lançamento de fora do período pedido.");
  const total = liquidados.reduce((soma, item) => soma + centavos(item.vl_valor_mov), fechado);
  return { saldo_do_momento: (total / 100).toFixed(2), lancamentos_somados: liquidados.length };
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
  const [linha] = lista(resposta);
  const dia = diaDaApi(linha?.dt_ordenacao);
  if (!linha || !dia || linha.saldo === undefined) return resposta;
  const momento = await somarDesde(client, idConta, centavos(linha.saldo), somarDias(dia, 1), hoje);
  return naLista(resposta, (itens) => [{ ...(linha as object), ...momento }, ...itens.slice(1)]);
}
